import test from "node:test";
import assert from "node:assert/strict";
import {
  JOBS, JOB_IDS, HERD, MEAL, NIGHTS, TREE, TREE_ROWS, PEEKS, ROOM, RISK, NOTICE, LITTER, ROUNDS, MAX_ROUNDS, COLONIES, RESISTANT, THROAT, COURSE, WELL, BED, GOAL_SIZE, MAX_SEASONS,
  WILD_SEASONS, DROP, ISLANDS, ISLAND, DRIFT_GENS, REGION_GENS, OWL_EDGE, MIN_ISLES, MAX_ISLES, REGIONS, VILLAGES,
  vn, pct, roll, nextSeed, drawOne, spotted, season, drugDay, restDay, seedling, mean, islandGen, byChance, tilt, stepOf, guessText, begin, reseed, initialState, actions, nextJob, act, message, foot, readout, sanitize,
} from "./model.js";

const rng = seed => ({ r: seed >>> 0 });
const near = (a, b, tol, why) => assert.ok(Math.abs(a - b) <= tol, `${why ?? ""} ${a} should be within ${tol} of ${b}`);
const at = (job, step, seed = 1) => sanitize({ job, step, seed });
const run = (s, ...ids) => ids.flatMap(id => { const e = act(s, id); assert.ok(e, `${s.job}.${s.step}: "${id}" refused, open: ${actions(s).map(a => a.id)}`); return e; });
const names = list => list.map(e => e[0]);
const alive = herd => herd.filter(q => !q.out);
const of = (herd, c) => alive(herd).filter(q => q.c === c).length;
const STEPS = JOB_IDS.flatMap(j => Array.from({ length: JOBS[j].steps }, (_, k) => [j, k]));

// ---------- numbers and chance ----------
test("Vietnamese numbers and whole percentages", () => {
  assert.equal(vn(2.5), "2,5"); assert.equal(vn(-1.25), "−1,2"); assert.equal(vn(8), "8");
  assert.equal(pct(2, 12), 17); assert.equal(pct(0, 0), 0);
});
test("the random stream is even, and the same seed gives the same history", () => {
  const m = rng(5), k = rng(5), bins = Array(10).fill(0);
  for (let i = 0; i < 40000; i++) { const x = roll(m); assert.ok(x >= 0 && x < 1); assert.equal(x, roll(k)); bins[Math.floor(x * 10)]++; }
  for (const b of bins) near(b, 4000, 260);
  assert.notEqual(nextSeed(1), nextSeed(2)); assert.ok(nextSeed(0) > 0);
});
test("drawOne follows the weights and never picks a weight of zero", () => {
  const m = rng(9), got = [0, 0, 0, 0];
  for (let i = 0; i < 40000; i++) got[drawOne(m, [1, 0, 3, 0])]++;
  assert.equal(got[1] + got[3], 0); near(got[2] / 40000, 0.75, 0.01);
});

// ---------- biology ----------
test("the owl notices the coat that stands out more readily, whichever colour that is", () => {
  const herd = [{ c: "L" }, { c: "D" }, { c: "L", out: true }];
  for (const [ground, i] of [["lava", 0], ["sand", 1]]) {
    const m = rng(3); let hit = 0;
    for (let k = 0; k < 20000; k++) { const q = spotted(m, herd, ground); assert.notEqual(q, 2, "a caught mouse cannot be caught again"); hit += q === i; }
    near(hit / 20000, NOTICE.plain / (NOTICE.plain + NOTICE.hidden), 0.012);
  }
});
test("one night: 65 % and 25 % are caught, then two young of the same coat each, never more than the room", () => {
  for (const [ground, plain] of [["lava", "L"], ["sand", "D"]]) {
    const m = rng(11); let out = { L: 0, D: 0 }; const N = 6000;
    for (let k = 0; k < N; k++) {
      const coats = ["L", "L", "L", "L", "D", "D", "D", "D"], gone = [], next = season(m, coats, ground, 99, gone);
      for (const i of gone) out[coats[i]]++;
      for (const c of ["L", "D"]) assert.equal(next.filter(q => q === c).length, 2 * coats.filter((q, i) => q === c && !gone.includes(i)).length, "young come from real survivors");
      assert.ok(season(m, coats, ground).length <= ROOM);
    }
    near(out[plain] / (4 * N), RISK.plain, 0.012); near(out[plain === "L" ? "D" : "L"] / (4 * N), RISK.hidden, 0.012);
  }
});
test("without mutation a lost coat stays lost, and extinction is final", () => {
  const m = rng(4); let herd = Array(8).fill("D");
  for (let g = 0; g < 200; g++) { herd = season(m, herd, "sand"); assert.ok(herd.every(c => c === "D")); }
  assert.deepEqual(season(m, [], "sand"), []);
  assert.equal(islandGen(m, 0, 10, OWL_EDGE), 0); assert.equal(islandGen(m, 10, 10), 10);
});
test("in a mixed herd the matching coat rises on average, on either ground", () => {
  for (const [ground, good] of [["lava", "D"], ["sand", "L"]]) {
    const m = rng(21); let sum = 0, n = 0;
    for (let k = 0; k < 3000; k++) { const h = season(m, ["L", "L", "L", "L", "D", "D", "D", "D"], ground); if (h.length) { sum += h.filter(c => c === good).length / h.length; n++; } }
    near(sum / n, 0.75 / (0.75 + 0.35), 0.05);
  }
});
test("equal mothers: no trend on average; an owl shifts the share to 1.5p / (1.5p + q)", () => {
  const m = rng(8), mid = (d, n, edge) => { let a = 0; for (let k = 0; k < 20000; k++) a += islandGen(m, d, n, edge); return a / 20000 / n; };
  for (const d of [2, 5, 8]) { near(mid(d, 10), d / 10, 0.006); near(mid(d, 10, OWL_EDGE), (1.5 * d) / (1.5 * d + 10 - d), 0.006); }
});
test("chance weighs less in a big herd", () => {
  const spread = n => { const m = rng(6); let v = 0; for (let k = 0; k < 4000; k++) { let d = n / 2; for (let g = 0; g < 10; g++) d = islandGen(m, d, n); v += (d / n - 0.5) ** 2; } return Math.sqrt(v / 4000); };
  assert.ok(spread(10) > 2 * spread(100));
});
test("a seedling is a whole size between 0 and 10, on average like the mean of its parents", () => {
  const m = rng(2), sum = [0, 0, 0], N = 20000;
  for (let k = 0; k < N; k++) seedling(m, [4, 7, 5], [5, 3, 5]).forEach((v, i) => { assert.ok(Number.isInteger(v) && v >= 0 && v <= 10); assert.ok(Math.abs(v - [4.5, 5, 5][i]) <= 2.5); sum[i] += v; });
  sum.forEach((v, i) => near(v / N, [4.5, 5, 5][i], 0.04));
  for (let k = 0; k < 500; k++) for (const v of [...seedling(m, [0, 0, 10], [0, 0, 10])]) assert.ok(v >= 0 && v <= 10);
});
test("the drug takes more of the easy ones, never adds a germ and never turns one kind into the other", () => {
  for (let e = 0; e <= 40; e++) for (let h = 0; h <= 40; h++) for (let d = 1; d <= COURSE; d++) {
    const [a, b] = drugDay(e, h, d); assert.ok(a <= e && b <= h && a >= 0 && b >= 0, `${e},${h}`);
    const [p, q] = restDay(e, h, d); assert.ok(p >= 0 && q >= 0 && p + q <= THROAT && p + q >= 0); if (!e) assert.equal(p, 0); if (!h) assert.equal(q, 0);
  }
});
test("two counts differ by chance only up to about two standard deviations", () => {
  assert.ok(byChance(0, 0) && byChance(15, 15) && byChance(11, 14)); assert.ok(!byChance(5, 25));
});

// ---------- every job, by hand ----------
test("job 1.1: the crowd is counted honestly and the job needs more dark mice than at the start", () => {
  const s = at(1, 0, 77), m = s._m;
  assert.deepEqual([of(m.herd, "L"), of(m.herd, "D"), m.herd.length], [10, 2, HERD]);
  assert.equal(act(s, "owl"), null, "guess first"); run(s, "g2");
  for (let night = 1; night <= NIGHTS; night++) {
    const L0 = of(m.herd, "L"), D0 = of(m.herd, "D"); let last;
    for (let k = 0; k < MEAL; k++) last = run(s, m.herd.some(q => q.c === "L" && !q.out) ? "L" : "D");
    const e = last.find(q => q[0] === "night-over")[1];
    assert.equal(e.caughtLight + e.caughtDark, MEAL); assert.equal(e.caughtLight + e.leftLight, L0); assert.equal(e.caughtDark + e.leftDark, D0);
    const g = run(s, "breed"); assert.equal(of(m.herd, "L"), 2 * e.leftLight); assert.equal(of(m.herd, "D"), 2 * e.leftDark);
    if (s.judged) { assert.ok(names(g).includes("guess-checked")); break; }
  }
  assert.ok(s.judged && s.dark > 2); assert.equal(s.guess, 2); assert.ok(message(s).text.startsWith("Em đoán đúng."));
});
test("job 1.1 not met: hunting the dark ones first loses the variation, one restart keeps the guess", () => {
  const s = at(1, 0, 5); run(s, "g1", "D", "D", "L", "L", "L", "L", "breed");
  assert.equal(s._m.dead, "lost"); assert.ok(!s.judged); assert.equal(s.dark, 0); assert.deepEqual(actions(s).map(a => a.id), ["again"]);
  const old = s.seed; run(s, "again"); assert.equal(s.guess, 1); assert.notEqual(s.seed, old); assert.equal(s.dark, 2); assert.equal(s.finished, "");
});
test("job 1.2: on sand the dark coat is the bad one; equal or fewer dark ones is not a win", () => {
  const w = at(1, 1); run(w, "g3", "D", "D", "D", "D", "L"); assert.ok(!w.judged); const e = run(w, "L");
  assert.ok(w.judged); assert.deepEqual(names(e), ["night-over", "guess-checked", "job-done"]); assert.equal(w.finished, "1");
  const t = at(1, 1); run(t, "g2", "D", "D", "D", "L", "L", "L"); assert.ok(!t.judged && t._m.dead === "same");
});
test("job 2.1: young have their mother's coat, the caught ones have no young, only the share changes", () => {
  let won = 0;
  for (let seed = 1; seed < 200; seed++) {
    const s = at(2, 0, seed); run(s, "g1"); while (!s._m.dead && s._m.rows.length < TREE_ROWS) run(s, "grow");
    const R = s._m.rows;
    for (let r = 1; r < R.length; r++) { assert.equal(R[r].length, TREE); assert.equal(alive(R[r - 1]).length, TREE / 2); for (const q of R[r]) { const mom = R[r - 1][q.mom]; assert.ok(!mom.out); assert.equal(q.c, mom.c); } }
    if (s._m.dead) { assert.ok(of(R.at(-1), "D") <= 2); continue; }
    for (let k = 0; k < PEEKS; k++) { assert.equal(act(s, "k2"), null, "look first"); assert.deepEqual(names(run(s, "peek")), ["mouse-inspected"]); }
    run(s, "k1"); assert.ok(!s.judged && message(s).tone === "warn"); run(s, "k3"); assert.ok(!s.judged);
    run(s, "k2"); assert.ok(s.judged); won++;
    const caught = c => R.slice(0, -1).flat().filter(q => q.out && q.c === c).length; assert.ok(caught("L") > caught("D"), "the sentence 'con sáng bị bắt nhiều hơn'");
    assert.ok(R[0].filter(q => q.c === "D").length === 2 && R[3].filter(q => q.c === "D").length >= 4);
  }
  assert.ok(won > 150);
});
test("job 2.2: charcoal is not inherited", () => {
  const s = at(2, 1); run(s, "g1"); assert.equal(act(s, "nest"), null); const e = run(s, "coal", "night", "nest");
  assert.deepEqual(names(e), ["charcoal-applied", "guess-checked", "job-done"]); assert.match(message(s).text, /^Khác điều em đoán\. Cả 4 chuột con đều lông sáng/);
});
test("job 3.1: the ground changes, no coat does; the mixed herd must come out ahead", () => {
  let won = 0, close = 0;
  for (let seed = 1; seed < 400; seed++) {
    const s = at(3, 0, seed); run(s, "g2", "sand"); assert.deepEqual([s.light, s.dark], [3, 5], "the sand itself changes nobody");
    while (!s.judged && !s._m.dead) { const e = run(s, "gen")[0][1]; assert.ok(s._m.B.every(c => c === "D")); assert.equal(e.light + e.dark, s._m.A.length); assert.ok(s._m.A.length <= ROOM && s._m.B.length <= ROOM); }
    if (s.judged) { won++; assert.ok(s._m.A.length > s._m.B.length && s.light > 3); } else { close++; assert.ok(!s.light || s.light <= 3 || s._m.A.length <= s._m.B.length); }
  }
  assert.ok(won > 330 && close > 5, `${won} ${close}`);
});
test("job 3.2: mutants turn up at the same rate on both grounds; both sides are opened equally often", () => {
  let a = 0, b = 0, n = 0;
  for (let seed = 1; seed < 300; seed++) {
    const s = at(3, 1, seed); run(s, "g1", "nL"); assert.equal(act(s, "nL"), null, "one side cannot run ahead");
    while (!s.judged) run(s, actions(s)[0].id);
    const m = s._m; assert.equal(m.sand.length, m.lava.length); assert.ok(m.sand.length >= ROUNDS && m.sand.length <= MAX_ROUNDS);
    a += m.sand.flat().length; b += m.lava.flat().length; n += m.sand.length * LITTER;
  }
  near(a / n, 0.05, 0.004); near(b / n, 0.05, 0.004);
});
test("job 4.1: both drug plates show the same spots, and those colonies were tough before", () => {
  for (let seed = 1; seed < 60; seed++) {
    const s = at(4, 0, seed), tough = [...s._m.tough]; assert.equal(new Set(tough).size, RESISTANT);
    run(s, "g1"); assert.equal(act(s, `p${tough[0]}`), null, "print first"); run(s, "s2", "s1"); assert.deepEqual(s._m.tough, tough);
    const miss = [...Array(COLONIES).keys()].find(i => !tough.includes(i)), e = run(s, `p${miss}`); assert.equal(e[0][1].resistant, 0); assert.ok(!s.judged); assert.equal(act(s, `p${miss}`), null);
    run(s, "same"); assert.ok(s.judged);
  }
});
test("job 4.2: stopping early leaves mostly hardy germs, the full course leaves none; both must be tried", () => {
  for (const order of [["stop", "full"], ["full", "stop"]]) {
    const s = at(4, 1); run(s, "g3"); assert.equal(act(s, "stop"), null); run(s, "day", "day", "day"); assert.deepEqual(s._m.now, [1, 3]); assert.ok(actions(s).every(a => !a.label.includes("Tua lại")));
    run(s, order[0]); assert.ok(!s.judged); assert.ok(actions(s).every(a => a.label.startsWith("Tua lại ngày 3: "))); assert.equal(act(s, order[0]), null); run(s, order[1]); assert.ok(s.judged);
    assert.deepEqual(s._m.ends, { stop: [13, 27], full: [0, 0] });
    for (const p of Object.values(s._m.paths)) { assert.equal(p.length, COURSE + 1); assert.deepEqual(p.slice(0, WELL + 1), [[34, 6], [10, 5], [3, 4], [1, 3]]); }
  }
});
test("job 4.3: the drug does nothing to the virus", () => {
  const s = at(4, 2); run(s, "g1", "pill"); const e = run(s, "pill"); assert.deepEqual(e[0][1], { day: 2, drug: 1, easy: 2, hardy: 3, virus: 16 }); assert.ok(s.judged); assert.equal(e.at(-1)[0], "job-done");
});
test("job 5.1: keeping the biggest reaches the size, keeping any two does not promise it; all villages share one wild garden", () => {
  for (let seed = 1; seed < 80; seed++) for (const v of [1, 2, 3]) {
    const s = at(5, 0, seed), wild = s._m.beds.map(q => [...q.v]); assert.equal(act(s, "v1"), null); run(s, "g2", `v${v}`); assert.equal(act(s, "show"), null);
    while (!actions(s).some(a => a.id === "show")) { assert.ok(!s._m.dead, "always the two biggest must be enough"); run(s, "best"); }
    assert.ok(mean(s._m.beds, v - 1) >= GOAL_SIZE); assert.deepEqual(s._m.wild, wild); run(s, "show");
    assert.ok(s.judged); s._m.rivals.forEach((bed, p) => assert.ok(mean(bed, p) >= GOAL_SIZE, VILLAGES[p].veg));
  }
  const s = at(5, 0, 3); run(s, "g1", "v1"); // the two smallest, every season
  while (!s._m.dead && !s.judged) { const k = s._m.beds.map((q, i) => [q.v[0], i]).sort((a, b) => a[0] - b[0]); run(s, `t${k[0][1]}`, `t${k[1][1]}`, "sow"); }
  assert.equal(s._m.dead, "slow"); assert.equal(s._m.season, MAX_SEASONS + 1); assert.ok(mean(s._m.beds, 0) < 3);
});
test("job 5.1: picking marks at most two plants and needs two to sow", () => {
  const s = at(5, 0, 3); run(s, "g1", "v1", "t4"); assert.equal(act(s, "sow"), null); run(s, "t4"); assert.equal(s.pick, ""); run(s, "t1", "t2", "t3"); assert.equal(s.pick, "23");
  assert.deepEqual(names(run(s, "sow")), ["parents-chosen"]); assert.equal(s.pick, ""); assert.equal(act(s, "b11"), null);
});
test("job 5.2: the wild field needs a clear drop that the rabbit caused", () => {
  let won = 0, dead = 0;
  for (let seed = 1; seed < 300; seed++) for (const style of ["rabbit", "small"]) {
    const s = at(5, 1, seed); run(s, "g2");
    while (!s.judged && !s._m.dead) { if (actions(s)[0].id === "seed") { const e = run(s, "seed"); assert.equal(e[0][0], "wild-season"); } else run(s, style === "rabbit" ? "rabbit" : `e${s._m.beds.map((q, i) => [q.out ? 99 : q.v[0], i]).sort((a, b) => a[0] - b[0])[0][1]}`); }
    const d = s._m.means[0] - s._m.means.at(-1); assert.equal(s._m.season, WILD_SEASONS + 1); assert.equal(s.judged, d >= DROP && s._m.gap > 0);
    if (style === "small") assert.ok(!s.judged, "eating the small ones never proves the rule"); else if (s.judged) won++; else dead++;
  }
  assert.ok(won > 220 && dead > 5, `${won} ${dead}`);
});
test("job 6.1: five islands without an owl; one-sided runs are played again", () => {
  let won = 0, dead = 0;
  for (let seed = 1; seed < 500; seed++) {
    const s = at(6, 0, seed); run(s, "g2", "run", "run", "run"); const ends = s._m.isles.map(q => q.at(-1)); assert.equal(ends.length, ISLANDS); assert.ok(s._m.isles.every(q => q.length === DRIFT_GENS + 1 && q.every(d => d >= 0 && d <= ISLAND)));
    assert.equal(s.judged, ends.some(d => d > 5) && ends.some(d => d < 5)); if (s.judged) won++; else { dead++; assert.deepEqual(actions(s).map(a => a.id), ["again"]); }
  }
  assert.ok(won > 420 && dead > 5);
});
test("job 6.2: the owl's region leans dark; a wrong region is crossed out; three islands before an answer", () => {
  let lean = 0, other = 0, n = 0;
  for (let seed = 1; seed < 400; seed++) {
    const s = at(6, 1, seed), owl = s._m.owl; assert.equal(act(s, `a${owl + 1}`), null); run(s, "x10", "x100", "x100"); assert.ok(s._m.isles[owl].slice(1).every(([d]) => d.at(-1) >= 65), "with an owl even a herd of 100 leans clearly"); assert.ok(s._m.isles.every(r => r.length === MIN_ISLES && r.every(([d]) => d.length === REGION_GENS + 1)));
    const t = s._m.isles.map(r => tilt(r.slice(1))); lean += t[owl][0]; other += t[(owl + 1) % 3][0]; n += 2;
    const bad = (owl + 1) % 3; run(s, `a${bad + 1}`); assert.ok(!s.judged && message(s).text.startsWith(`Vùng ${REGIONS[bad]}`)); assert.equal(act(s, `a${bad + 1}`), null);
    const e = run(s, `a${owl + 1}`); assert.ok(s.judged); assert.deepEqual(names(e), ["job-done"]);
  }
  assert.ok(lean / n > 0.97, `${lean / n}`); assert.ok(other / n > 0.35 && other / n < 0.6, `${other / n}`);
});

test("job 6.2: a right answer that the islands do not support is called luck, a wrong region that looks right is called chance", () => {
  let luck = 0, trap = 0;
  for (let seed = 1; seed < 3000; seed++) {
    const s = at(6, 1, seed); run(s, "x10", "x10", "x10"); const up = s._m.isles.map(r => tilt(r)[0]), bad = [0, 1, 2].filter(i => i !== s._m.owl).find(i => up[i] >= 2);
    if (bad != null) { run(s, `a${bad + 1}`); assert.match(message(s).text, /chỉ là may rủi/); trap++; }
    run(s, `a${s._m.owl + 1}`); const few = up[s._m.owl] <= 1; luck += few; assert.equal(/nhờ may/.test(message(s).text), few); assert.equal(/^Đúng rồi/.test(message(s).text), !few);
  }
  assert.ok(luck > 20 && trap > 200, `${luck} ${trap}`);
});

// ---------- what is said ----------
/** Every text the learner can see now, with the place it stands in. */
const words = s => [message(s).text, ...foot(s), readout(s), guessText(s), ...actions(s).flatMap(a => [a.label, a.short ?? ""])];
const JUNK = /undefined|NaN|null|Infinity|\[object|\$\{|  |\.\.|^\s|\s$/;
/** Compare the numbers and claims in the sentence with a fresh count of the model. */
function honest(s) {
  const { text, tone } = message(s), m = s._m, key = `${s.job}.${s.step}`, has = q => assert.ok(text.includes(q), `${key} seed ${s.seed} "${s.log}": "${text}" lacks "${q}"`);
  assert.ok(text.length <= 245, `${text.length}: ${text}`);
  if (stepOf(s).guess && !s.guess) { assert.equal(tone, "ask"); return; }
  assert.equal(tone === "good", s.judged);
  if (s.judged && stepOf(s).guess) assert.equal(text.startsWith("Em đoán đúng."), s.guess === stepOf(s).right);
  if (key === "1.0") {
    const n = m.nights.at(-1), L = of(m.herd, "L"), D = of(m.herd, "D");
    if (s.judged) { has(`nay có ${D}`); has(L ? `còn ${L} con` : "không còn con nào"); assert.ok(D > 2 && L < 10); } else if (m.dead === "same") assert.equal(D, 2); else if (m.dead) assert.equal(D, 0);
    else if (m.dawn) { has(`cú bắt ${n.L} sáng, ${n.D} sẫm`); assert.equal(L + D, 6); has(`(${L} sáng, ${D} sẫm)`); } else if (n.L + n.D) has(`được ${n.L + n.D} con rồi, còn ${6 - n.L - n.D} con nữa`); else if (m.night > 1) has(`12 con: ${L} sáng, ${D} sẫm`);
  }
  if (key === "1.1" && s.judged) { has(`${m.nights[0].L} sáng, ${m.nights[0].D} sẫm`); assert.ok(m.nights[0].D > m.nights[0].L); }
  if (key === "2.0" && s.judged) has(`thành ${m.rows[3].filter(q => q.c === "D").length}/8 con sẫm`);
  if (key === "3.0" && s.judged) has(`Đàn A có ${m.A.length} con`);
  if (key === "3.1" && s.judged) { const a = m.sand.flat().length, b = m.lava.flat().length; has(`Trên cát ${a}/`); has(`đá đen ${b}/`); if (a !== b) has(`chênh ${Math.abs(a - b)} con`); }
  if (key === "5.0" && m.means.length > 1 && !s.judged && !m.dead && m.means.at(-1) < GOAL_SIZE) { assert.notEqual(vn(m.means.at(-1)), vn(GOAL_SIZE)); has(`${vn(m.means.at(-1))}/10`); }
  if (key === "5.1" && s.judged) { assert.ok(m.means[0] - m.means.at(-1) >= DROP && m.gap > 0); has(`từ ${vn(m.means[0])} còn ${vn(m.means.at(-1))}`); }
  if (key === "6.0" && s.judged) { const e = m.isles.map(q => q.at(-1)), u = e.filter(d => d > 5).length, w = e.filter(d => d < 5).length; assert.ok(u && w); has(`${u} đảo nhiều con sẫm hơn, ${w} đảo nhiều con sáng hơn`); if (u + w < 5) has(`${5 - u - w} đảo vẫn 5 và 5`); }
  if (key === "6.1" && m.said >= 0) { const r = m.isles[m.said], u = r.filter(([d, n]) => d.at(-1) > n / 2).length; has(s.judged ? `${u}/${r.length} đảo` : `${u} đảo ngả về sẫm`); assert.equal(text.startsWith("Đúng rồi"), s.judged && u * 2 > r.length); if (!s.judged && u * 2 > r.length) has("chỉ là may rủi"); if (!s.judged && m.wrong.length === 2) has("Chỉ còn vùng"); }
}
test("before the guess nothing on screen or in the panel gives the answer away", () => {
  for (const [j, k] of STEPS) {
    const s = at(j, k, 12); if (!stepOf(s).guess) continue;
    assert.equal(guessText(s), "chưa đoán"); { const t = at(j, k, 12); run(t, "g3"); assert.equal(guessText(t), stepOf(t).guess[2]); }
    assert.equal(message(s).text, stepOf(s).ask); assert.deepEqual(actions(s).map(a => a.group), ["guess", "guess", "guess"]);
    assert.ok(foot(s).every(q => /^(Hình vẽ và số liệu|Mô hình) minh hoạ/.test(q)), "the footnote waits for the guess");
    for (const a of ["owl", "grow", "coal", "sand", "nS", "s1", "day", "pill", "v1", "rabbit", "run", "next"]) assert.equal(act(s, a), null);
    assert.ok(![...foot(s), readout(s)].some(q => /kháng thuốc|tổ tiên|cải dại|đột biến|than/i.test(q)));
  }
});
test("no animal wants, tries or decides to change, and the drug never 'makes' resistance, except as a wrong guess", () => {
  for (const [j, k] of STEPS) for (let seed = 1; seed < 6; seed++) {
    const s = at(j, k, seed), wrong = stepOf(s).guess ?? []; const m = rng(seed);
    for (let i = 0; i < 80 && !s.judged; i++) { const a = actions(s); run(s, a[Math.floor(roll(m) * a.length)].id); for (const w of words(s)) if (!wrong.includes(w)) assert.ok(!/(chuột|vi khuẩn|cây)[^.:?]*(cố gắng|muốn (đổi|thích)|quyết định đổi)/i.test(w), w); }
  }
});
test("thousands of random plays: counts add up, sentences agree with the model, events are declared once", () => {
  const m = rng(20261);
  const kinds = {};
  for (let game = 0; game < 900; game++) {
    const [j, k] = STEPS[game % STEPS.length], s = at(j, k, 1 + Math.floor(roll(m) * 4e9)); let done = 0, checked = 0;
    for (let i = 0; i < 90; i++) {
      for (const w of words(s)) assert.ok(typeof w === "string" && !JUNK.test(w), `${s.job}.${s.step}: "${w}"`);
      honest(s); assert.ok(actions(s).length, "never stuck");
      assert.ok(Number.isInteger(s.light) && Number.isInteger(s.dark) && s.light >= 0 && s.dark >= 0 && Number.isInteger(s.generation));
      if (s.judged) break;
      const list = actions(s), a = list[Math.floor(roll(m) * list.length)];
      for (const [name, data, kind] of run(s, a.id)) { assert.equal(kinds[name] ??= kind, kind); done += name === "job-done"; checked += name === "guess-checked"; for (const v of Object.values(data)) assert.ok(Number.isFinite(v), `${name} ${JSON.stringify(data)}`); }
    }
    assert.ok(done <= 1 && checked <= 1);
  }
});

// ---------- saving, restoring, forging ----------
const plain = s => JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(s).filter(([k]) => k[0] !== "_"))));
test("a saved state is played again to the same picture, and goes on in the same way", () => {
  const m = rng(515);
  for (let game = 0; game < 400; game++) {
    const [j, k] = STEPS[game % STEPS.length], s = at(j, k, 1 + Math.floor(roll(m) * 4e9)), stop = Math.floor(roll(m) * 25);
    for (let i = 0; i < stop && !s.judged; i++) { const l = actions(s); run(s, l[Math.floor(roll(m) * l.length)].id); }
    const t = sanitize(plain(s)); assert.deepEqual(plain(t), plain(s)); assert.equal(t._m.r, s._m.r);
    if (!s.judged) { const l = actions(s)[0].id; assert.deepEqual(act(t, l), act(s, l)); assert.deepEqual(plain(t), plain(s)); }
  }
});
test("goals: once per seal, six seals once, never from the initial or a restored state", () => {
  const s = initialState(); let goals = [];
  for (let i = 0; i < 4000 && s.finished.length < 6; i++) {
    const a = actions(s), key = `${s.job}.${s.step}`; let id = a[0].id;
    if (key === "2.0" && a.some(q => q.id === "k2")) id = "k2"; if (key === "4.0" && a.some(q => q.id === "same")) id = "same"; if (key === "5.0" && a.some(q => q.id === "best")) id = "best"; if (key === "6.1" && a[0].group === "answer") id = `a${s._m.owl + 1}`;
    goals.push(...run(s, id).filter(e => e[2] === "goal").map(e => e[0]));
  }
  assert.deepEqual(goals, [...Array(6).fill("job-done"), "all-done"]); assert.equal(s.finished, "123456"); assert.equal(nextJob(s), 0);
  const t = sanitize(plain(s)); assert.equal(t.finished, "123456"); assert.ok(t.judged);
  run(t, "job"); assert.equal(t.job, 1); goals = []; const w = at(2, 1); w.finished = "123456"; goals.push(...run(w, "g1", "coal", "night", "nest").filter(e => e[2] === "goal")); assert.deepEqual(goals, []);
});
test("forged states become states that can really be reached", () => {
  const bad = [undefined, null, 5, "x", [], {}, NaN, -1, 1e99, "123456789", { a: 1 }, true, "g1 g2 g3", "g2 c0 c0 c0", "c99", "g2 next next job", "p00", "\u0000", "g2 b11 b01", "constructor", "__proto__", "g2 v1 b01 b23 show", "x10 x10 x10 a1 a2 a3 a1"], keys = Object.keys(initialState()).filter(k => k[0] !== "_");
  for (const q of bad) { const s = sanitize(q); assert.equal(s.job, 1); assert.equal(s.judged, false); }
  const m = rng(99), any = () => bad[Math.floor(roll(m) * bad.length)];
  for (let i = 0; i < 6000; i++) {
    const inc = { job: 1 + Math.floor(roll(m) * 6), step: Math.floor(roll(m) * 3), seed: Math.floor(roll(m) * 4e9), log: any() };
    for (const k of keys) if (roll(m) < 0.25) inc[k] = any(); if (roll(m) < 0.3) inc._m = any(); if (roll(m) < 0.2) inc.finished = "661x2";
    const s = sanitize(inc); assert.ok(JOBS[s.job] && s.step < JOBS[s.job].steps); assert.ok(/^1?2?3?4?5?6?$/.test(s.finished)); assert.equal(typeof s.timer, "boolean");
    for (const w of words(s)) assert.ok(!JUNK.test(w), w); honest(s); assert.deepEqual(plain(sanitize(plain(s))), plain(s));
    if (roll(m) < 0.3) { assert.equal(act(s, any()) === undefined, false); }
  }
  const jump = sanitize({ job: 2, step: 1, seed: 1, log: "g1 coal night nest job g1" }); assert.deepEqual([jump.job, jump.step, jump.judged, jump.log], [2, 1, true, "g1 coal night nest"], "a log never leaves its own step");
  assert.ok(!sanitize({ job: 1, judged: true, guess: 2, log: "" }).judged, "a finished job cannot be claimed without playing it");
});
test("the summary keys and the initial picture", () => {
  const s = initialState(); assert.deepEqual([s.light, s.dark, s.generation, s.judged, s.finished, s.guess], [10, 2, 1, false, "", 0]);
  begin(s, 3); assert.deepEqual([s.light, s.dark], [3, 5]); begin(s, 5); assert.deepEqual([s.light, s.dark, s.generation], [0, 0, 1]); reseed(s, 42); assert.equal(s.seed, 42);
  assert.ok(MAX_ISLES >= MIN_ISLES && BED === 8);
});
