import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
import {
  MOLAR_ML, CACO3, DENSITY, ACID_L, GAMMA, PIECES, CONCS, RANGE, FACTORS, KEY, K, KCAT, K0, DAY, SHARE0, JOBS, JOB_IDS, CURVES, TOOLS, NAMES,
  run, firstRate, averageRate, heatFactor, area, edge, share, hits, energyOf, random, bounce, makeLens, lensStep, blocks, ballCount,
  initialState, begin, sanitize, setReaction, cup, start, guess, settle, stepMet, stepOf, message, actions, useTool, toolValue, assign, matchedRight, readCurve, readCup, rightAnswer,
  span, now, ticks, reading, ruler, ghost, raceWords, differs, inTime, isRace, canChange, vn, secs, foldWords, shareWords, jobDone, formulaWords, toolsOf, plotted, limitWords, acidNeeded, rewind,
} from "./model.js";

const stone = (grain = 0, temp = 25, conc = 1, mass = 0.25) => ({ rxn: "stone", grain, temp, conc, mass, cat: 0 });
const perox = (cat = 0.2, temp = 25) => ({ rxn: "perox", grain: 0, temp, conc: 1, mass: 0.25, cat });
const near = (a, b, rel = 1e-3, why = "") => assert.ok(Math.abs(a - b) <= rel * Math.max(1e-9, Math.abs(b)), `${why} ${a} vs ${b}`);
const rngOf = seed => { const o = { rng: seed }; return () => random(o); };
const pick = (r, list) => list[Math.floor(r() * list.length)];
const steps = ({ min, max, step }) => Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => +(min + i * step).toFixed(3));
const VALUES = Object.fromEntries(FACTORS.map(f => [f, steps(RANGE[f])]));
const anyStone = r => stone(pick(r, VALUES.grain), pick(r, VALUES.temp), pick(r, VALUES.conc), pick(r, VALUES.mass));
/** Put the learner in a step with a finished race. */
const raced = (job, step, over = {}, n = null) => {
  const s = begin(initialState(), job, step);
  if (stepOf(s).options) guess(s, n ?? stepOf(s).answer);
  Object.assign(s, over);
  assert.ok(start(s));
  s.look = 1; s.phase = "done";
  return s;
};

// ---------- amounts ----------
test("CaCO3 + 2 HCl → CO2: the gas follows the limiting reactant, 24,79 L/mol", () => {
  for (const mass of VALUES.mass) for (const conc of VALUES.conc) {
    const r = run(stone(1, 25, conc, mass)), n0 = mass / CACO3, nAcid = conc * ACID_L;
    near(r.final, Math.min(n0, nAcid / 2) * MOLAR_ML, 1e-9);
    assert.equal(r.limit, Math.abs(2 * n0 - nAcid) < 1e-9 ? "both" : 2 * n0 < nAcid ? "stone" : "acid");
    const end = 1e9; // what is left at the end
    near(r.solid(end) * n0 + 1, n0 - r.final / MOLAR_ML + 1, 1e-9);
    near(r.conc(end) + 1, conc - (2 * r.final) / MOLAR_ML / ACID_L + 1, 1e-9);
  }
  near(run(stone()).final, 61.975, 1e-6); // 0,25 g → 0,0025 mol
  near(run(stone(1, 25, 0.1)).final, 24.79, 1e-6); // 0,002 mol HCl → 0,001 mol
  assert.ok(run(stone(0, 25, 1, 0.4)).final < 100); // fits the 100 mL lift
  near(acidNeeded(0.25), 0.005, 1e-12);
});

test("2 H2O2 → O2: 10 mL of 0,5 mol/L gives 0,0025 mol of gas, with any amount of catalyst or none", () => {
  for (const cat of VALUES.cat) for (const temp of VALUES.temp) near(run(perox(cat, temp)).final, 0.0025 * MOLAR_ML, 1e-9);
  assert.equal(run(perox(0.2)).solid(1e9), 1); // the catalyst is all there at the end
});

test("the final amount does not depend on temperature, grain size or catalyst", () => {
  for (const conc of [0.1, 0.2, 0.5, 1, 2]) for (const mass of [0.1, 0.25, 0.4]) {
    const want = run(stone(0, 25, conc, mass)).final;
    for (const g of VALUES.grain) for (const t of VALUES.temp) { near(run(stone(g, t, conc, mass)).final, want, 1e-12); assert.ok(Math.abs(run(stone(g, t, conc, mass)).volume(1e12) - want) < 1e-3); }
  }
});

// ---------- the curve ----------
test("school numbers: one lump 240 s, halved by every strike of the hammer and by every 10 °C", () => {
  for (const g of VALUES.grain) for (const t of VALUES.temp) near(run(stone(g, t)).tDone, 240 / 2 ** g / GAMMA ** ((t - 25) / 10), 1e-6);
  near(run(perox(0.2)).tDone, 120 * (KCAT * 0.2) / (KCAT * 0.2 + K0), 1e-9); // the slow uncatalysed path adds its tiny share
  near(run(perox(0.2)).tDone, 120, 1e-4);
  near(run(perox(0.4)).tDone, 60, 1e-3);
  assert.ok(run(perox(0)).tDone > 25 * DAY && run(perox(0)).tDone < 30 * DAY);
  for (const c of [stone(), stone(2, 45, 0.3), stone(1, 25, 0.1), perox(0.2), perox(0)]) near(run(c).volume(run(c).tDone), 0.99 * run(c).final, 1e-4);
});

test("the curve solves the rate law v = k·S·C(HCl): checked against a separate step-by-step integration", () => {
  for (const c of [stone(), stone(2, 35, 0.5, 0.4), stone(1, 25, 0.1), stone(3, 5, 0.2, 0.2), stone(1, 25, 2, 0.1)]) {
    const r = run(c), n0 = c.mass / CACO3, S0 = area(c.mass, c.grain), k = K * heatFactor(c.temp);
    const f = n => k * S0 * Math.max(0, n / n0) ** (2 / 3) * Math.max(0, c.conc - (2 * (n0 - n)) / ACID_L);
    let n = n0, t = 0;
    const T = r.tDone * 0.97, h = T / 4000;
    for (let i = 1; i <= 4000; i++) {
      const k1 = f(n), k2 = f(n - (h * k1) / 2), k3 = f(n - (h * k2) / 2), k4 = f(n - h * k3);
      n -= (h * (k1 + 2 * k2 + 2 * k3 + k4)) / 6; t += h;
      if (i % 400 === 0) { near(r.volume(t), (n0 - n) * MOLAR_ML, 1e-3, `t=${t}`); near(r.rate(t), f(n) * MOLAR_ML, 4e-3); }
    }
  }
  const p = run(perox(0.2, 35)), kk = (KCAT * 0.2 + K0) * 2;
  for (const t of [0, 5, 30, 90]) { near(p.rate(t), kk * (p.final - p.volume(t)), 1e-9); near((p.volume(t + 1e-3) - p.volume(t)) / 1e-3, p.rate(t), 1e-3); }
});

test("for any beaker: gas only grows, never passes the limit, and the reaction only slows down", () => {
  const r = rngOf(7);
  for (let i = 0; i < 400; i++) {
    const c = i % 5 ? anyStone(r) : perox(pick(r, VALUES.cat), pick(r, VALUES.temp)), q = run(c), T = q.tDone * 1.3;
    let v = -1e-12, rate = Infinity, slow = 0;
    assert.equal(q.volume(0), 0);
    for (let j = 0; j <= 60; j++) {
      const t = (T * j) / 60, w = q.volume(t), s = q.rate(t);
      assert.ok(w >= v && w <= q.final + 1e-9, `${JSON.stringify(c)} t=${t}`);
      assert.ok(s <= rate + 1e-12 && s >= 0);
      if (c.rxn === "stone") near(q.solid(t) * c.mass / CACO3 + w / MOLAR_ML, c.mass / CACO3, 1e-9); // mass balance
      v = w; rate = s; slow = s;
    }
    assert.ok(slow < 0.1 * q.rate(0));
    near(averageRate(c, 0, q.tDone), q.volume(q.tDone) / q.tDone, 1e-12);
    assert.ok(averageRate(c, 0, T / 10) > averageRate(c, T / 10, T / 5)); // the first slice is the steepest
  }
});

test("each factor alone makes the reaction faster at every moment: grain, temperature, acid, stone, catalyst", () => {
  const r = rngOf(11);
  for (let i = 0; i < 500; i++) {
    const a = i % 6 ? anyStone(r) : perox(pick(r, VALUES.cat), pick(r, VALUES.temp)), f = pick(r, a.rxn === "stone" ? ["grain", "temp", "conc", "mass"] : ["temp", "cat"]);
    const list = VALUES[f], j = list.findIndex(v => Math.abs(v - a[f]) < 1e-9);
    if (j === list.length - 1) continue;
    const b = { ...a, [f]: pick(r, list.slice(j + 1)) }, ra = run(a), rb = run(b);
    assert.ok(firstRate(b) > firstRate(a), JSON.stringify([a, b]));
    assert.ok(rb.final >= ra.final - 1e-9);
    if (f !== "mass") assert.ok(rb.tDone < ra.tDone || ra.limit !== rb.limit || ra.final < rb.final, JSON.stringify([a, b]));
    for (const q of [0.05, 0.3, 0.7, 1, 1.5]) assert.ok(rb.volume(ra.tDone * q) >= ra.volume(ra.tDone * q) - 2e-3 * ra.final, `${f} ${JSON.stringify([a, b])} q=${q}`);
  }
});

test("van 't Hoff: hotter by ΔT is the same curve run γ^(ΔT/10) times faster, slow and fast reactions alike", () => {
  for (const g of VALUES.grain) for (const conc of [0.1, 0.5, 2]) for (const [t1, t2] of [[25, 45], [5, 25], [15, 40]]) {
    const f = GAMMA ** ((t2 - t1) / 10), a = run(stone(g, t1, conc)), b = run(stone(g, t2, conc));
    near(firstRate(stone(g, t2, conc)) / firstRate(stone(g, t1, conc)), f, 1e-9);
    near(a.tDone / b.tDone, f, 1e-9);
    for (const q of [0.1, 0.5, 0.9]) near(a.volume(a.tDone * q), b.volume((a.tDone * q) / f), 1e-9);
  }
  near(heatFactor(45) / heatFactor(25), 4, 1e-12);
  assert.ok(GAMMA >= 2 && GAMMA <= 4);
});

test("crushing: same volume, every halving of the edge doubles the surface", () => {
  for (const m of VALUES.mass) VALUES.grain.forEach(g => {
    near(edge(m, g) ** 3 * PIECES[g] * DENSITY, m, 1e-12);
    near(area(m, g), 6 * edge(m, g) ** 2 * PIECES[g], 1e-12);
    if (g) { near(area(m, g) / area(m, g - 1), 2, 1e-12); near(edge(m, g - 1) / edge(m, g), 2, 1e-12); }
  });
});

// ---------- particles ----------
test("rate = collisions × share that works; heating raises the share far more than the number", () => {
  const r = rngOf(3), ref = stone(), unit = firstRate(ref) / share(ref);
  for (let i = 0; i < 300; i++) {
    const c = anyStone(r), t = run(c).tDone * r();
    near(hits(c, t, ref) * share(c) * unit, run(c).rate(t), 1e-9);
    assert.ok(share(c) > 0 && share(c) < 1);
  }
  near(share(ref), SHARE0, 1e-3);
  const more = hits(stone(0, 45), 0, ref), better = share(stone(0, 45)) / share(ref);
  assert.ok(more > 1.03 && more < 1.04, `${more}`); // 3 % more collisions
  assert.ok(better > 3.8 && better < 4);
  near(more * better, 4, 1e-9);
  near(hits(stone(0, 25, 2), 0, ref), 2, 1e-9); // twice the acid, twice the collisions
  near(hits(stone(2), 0, ref), 4, 1e-9);
  assert.ok(share(perox(0.2)) > 1000 * share(perox(0))); // the lower pass
  assert.equal(share(perox(0.2)), share(perox(0.4))); // more catalyst: more places, not a lower pass
  near(share(perox(0)) / share(perox(0.2)) * KCAT * 0.2, K0, 1e-9);
});

test("the energy pass is crossed with probability share(T)", () => {
  const r = rngOf(5);
  for (const c of [stone(0, 5), stone(), stone(0, 55), perox(0.2)]) {
    let n = 0;
    for (let i = 0; i < 40000; i++) { const e = energyOf(r(), c); assert.ok(e >= 0); if (e >= 1) n++; }
    near(n / 40000, share(c), 0.08);
  }
});

test("particles in the lens obey the same law: count, surface and share", () => {
  const measure = (c, seed = 1) => { const o = makeLens(seed); for (let i = 0; i < 120 * 160; i++) lensStep(o, c, 0, 1 / 120, true); return o; };
  const base = measure(stone(1, 25, 1)), rate = o => o.hits;
  assert.equal(base.balls.length, 16);
  near(rate(measure(stone(1, 25, 2), 2)) / rate(base), 2, 0.12, "twice the acid");
  near(rate(measure(stone(2, 25, 1), 3)) / rate(base), 2, 0.15, "twice the surface");
  for (const t of [5, 25, 55]) { const o = measure(stone(2, t, 2), t); near(o.good / o.hits, share(stone(2, t)), t < 25 ? 0.25 : 0.12, `share at ${t} °C`); }
  const cat = measure(perox(0.2), 4);
  near(cat.good / cat.hits, share(perox(0.2)), 0.25);
  const none = measure(perox(0), 5);
  assert.ok(none.hits > 100 && none.good === 0);
  const apart = makeLens(6); for (let i = 0; i < 2000; i++) lensStep(apart, stone(1), 0, 1 / 120, false);
  assert.equal(apart.hits, 0); // stone and acid have not met
  const over = makeLens(7), c = stone(2); for (let i = 0; i < 2000; i++) lensStep(over, c, run(c).tDone * 1.2, 1 / 120, true);
  assert.equal(over.hits, 0); // no stone left
  assert.ok(over.balls.length > 0); // acid left over
  assert.equal(ballCount(stone(1, 25, 0.1), 1e9), 0); // here the acid ran out
  assert.ok(blocks(stone(1, 25, 0.1), run(stone(1, 25, 0.1)).solid(1e9)).length > 0);
  assert.deepEqual([0, 1, 2, 3].map(g => blocks(stone(g), 1).length), [1, 4, 16, 64]);
});

test("lens runs are reproducible from the seed, and a bounce conserves momentum and energy", () => {
  const go = seed => { const o = makeLens(seed); for (let i = 0; i < 600; i++) lensStep(o, stone(1, 35), 0, 1 / 120, true); return JSON.stringify(o); };
  assert.equal(go(7), go(7));
  assert.notEqual(go(7), go(8));
  const a = { x: 0, y: 0, vx: 3, vy: 1 }, b = { x: 2, y: 1, vx: -2, vy: 0.5 }, e = () => a.vx ** 2 + a.vy ** 2 + b.vx ** 2 + b.vy ** 2, was = [a.vx + b.vx, a.vy + b.vy, e()];
  bounce(a, b);
  [a.vx + b.vx, a.vy + b.vy, e()].forEach((v, i) => near(v + 10, was[i] + 10, 1e-12));
  assert.ok((b.vx - a.vx) * 2 + (b.vy - a.vy) * 1 > 0);
});

// ---------- axes ----------
test("the time axis holds every curve that finishes, with even ticks", () => {
  const r = rngOf(13);
  const s = begin(initialState(), "free", 0);
  for (let i = 0; i < 2000; i++) {
    for (const l of ["A", "B"]) for (const f of FACTORS) s[KEY[f] + l] = pick(r, VALUES[f]);
    s.rxn = i % 4 ? "stone" : "perox";
    const T = span(s), ends = plotted(s).map(c => run(c).tDone).filter(t => t <= 36000);
    assert.ok(Number.isFinite(T) && T > 0);
    if (ends.length) { assert.ok(T >= 1.12 * Math.max(...ends)); assert.ok(T <= 1.8 * Math.max(...ends), `${T} ${ends}`); }
    const k = ticks(s);
    assert.ok(k.length >= 4 && k.length <= 6 && k[0].t === 0 && k.at(-1).t === T);
    k.forEach(q => assert.ok(Math.abs(Number(q.text.replaceAll(".", "").replace(",", ".")) - q.t) < 0.051, `${q.text} ${q.t}`));
  }
  const c = raced("cat", 1); assert.equal(span(c), 30 * DAY); assert.equal(ticks(c).at(-1).text, "30");
});

test("numbers are written the Vietnamese way", () => {
  assert.equal(vn(0.25, 2), "0,25"); assert.equal(vn(1004.6), "1.005"); assert.equal(vn(-3.14, 1), "−3,1"); assert.equal(vn(288000), "288.000");
  assert.equal(secs(7.5), "7,5 s"); assert.equal(secs(240), "240 s"); assert.equal(secs(27.8 * DAY), "28 ngày");
});

test("the lens never says zero or unchanged about collisions that still happen or do change", () => {
  const r = rngOf(31);
  for (let i = 0; i < 4000; i++) {
    const a = anyStone(r), b = anyStone(r), q = r(), h = hits(b, run(b).tDone * q, a), text = foldWords(h);
    assert.ok(h > 0 && text !== "×0", text);
    if (text === "×1") assert.ok(Math.abs(h - 1) < 0.0051);
    const n = text.match(/^×([\d.,]+)$/);
    if (n) assert.ok(Math.abs(Number(n[1].replaceAll(".", "").replace(",", ".")) - h) <= (h < 1.1 ? 0.0051 : h < 9.5 ? 0.051 : 0.51), `${text} ${h}`); else assert.ok(h < 0.01);
    assert.notEqual(shareWords(b), "0 %");
  }
  assert.equal(foldWords(hits(stone(0, 45), 0, stone())), "×1,03"); // heating: hardly more collisions
  assert.deepEqual([shareWords(stone()), shareWords(stone(0, 45))], ["5 %", "19 %"]); // but many more that work
});

// ---------- jobs ----------
test("the start shows one question and no result", () => {
  const s = initialState();
  assert.equal(s.job, "crush"); assert.equal(s.phase, "ready"); assert.equal(s.won, 0); assert.equal(s.ok, false);
  assert.equal(actions(s).length, 3);
  assert.ok(!start(s)); // guess first
  assert.ok(!settle(s));
  assert.match(message(s).text, /240 s.*62 mL/);
});

test("the right option of every question is what the model says", () => {
  const T = c => run(c).tDone, F = c => run(c).final;
  for (const job of ["crush", "conc"]) { const { a, aim, answer } = JOBS[job].steps[0]; assert.ok(T(aim) < T(a) && F(aim) === F(a)); assert.equal(answer, 2); }
  for (const { a, aim, answer } of JOBS.heat.steps) { near(T(a) / T(aim), 4, 1e-9); assert.equal(answer, 3); }
  { const { a, aim, answer } = JOBS.conc.steps[1]; assert.ok(T(aim) > T(a) && F(aim) < F(a) && F(aim) > 0); assert.equal(answer, 2); }
  { const { a, b } = JOBS.fair.steps[0]; assert.equal(differs(a, b).length, 2); near(firstRate(b) / firstRate(a), 8, 1e-9); }
  { const { a, b } = JOBS.cat.steps[1]; assert.equal(F(a), F(b)); assert.ok(T(a) < 30 * DAY); assert.ok(run(a).volume(150) < 0.1); }
  { const { a, b } = JOBS.timer.steps[0]; near(T({ ...b, temp: 5 }), T(a), 1e-9); assert.ok(F({ ...b, mass: 0.1 }) < F(a) && F({ ...b, conc: 0.1 }) < F(a)); }
  // the sketched curves: the right one is nearest to the real curve
  for (const id of ["crush", "heat", "conc"]) JOBS[id].steps.forEach((d, i) => {
    const s = begin(initialState(), id, i), real = run(d.aim), T1 = span(s);
    const miss = [0, 1, 2].map(g => { let m = 0; for (let q = 0; q <= 40; q++) m += Math.abs(ghost(s, g, (T1 * q) / 40) - real.volume((T1 * q) / 40)); return m / 41; });
    assert.equal(miss.indexOf(Math.min(...miss)) + 1, d.answer, `${id}${i} ${miss}`);
    for (let g = 0; g < 3; g++) assert.ok(ghost(s, g, T1) <= 100);
  });
});

test("one-change jobs: done with the asked change, not with none or another one", () => {
  const met = (job, step, over) => { const s = raced(job, step, over); const now = settle(s); assert.equal(s.ok, now); assert.ok(!settle(s)); return now; };
  assert.ok(met("crush", 0, { gB: 1 }) && met("crush", 0, { gB: 3 }) && !met("crush", 0, {}));
  for (const k of [0, 1]) { assert.ok(met("heat", k, { tB: 45 })); for (const tB of [5, 25, 35, 55]) assert.ok(!met("heat", k, { tB })); }
  assert.ok(met("conc", 0, { cB: 2 }) && met("conc", 0, { cB: 1.5 }) && !met("conc", 0, { cB: 0.5 }) && !met("conc", 0, {}));
  assert.ok(met("conc", 1, { cB: 0.1 }) && !met("conc", 1, { cB: 0.5 }) && !met("conc", 1, {}));
  assert.ok(met("cat", 1, {}));
  const c = raced("cat", 0, { kB: 0.2 }); assert.ok(!settle(c)); assert.equal(actions(c)[0].id, "weigh"); c.weighed = true; assert.ok(settle(c)); assert.ok(!jobDone(c));
  const none = raced("cat", 0, {}); none.weighed = true; assert.ok(!settle(none));
  const running = raced("crush", 0, { gB: 2 }); running.phase = "run"; assert.ok(!settle(running));
  for (const n of [1, 2, 3]) { const s = raced("crush", 0, { gB: 2 }, n); assert.ok(settle(s)); assert.equal(message(s).lead, n === 2 ? "Đúng như em đoán! " : "Khác với em đoán! "); }
});

test("fair test: two changes prove nothing; one change at a time, at the two levels of the first race", () => {
  const s = begin(initialState(), "fair", 0), race = over => { Object.assign(s, { gA: 0, gB: 0, tA: 25, tB: 25 }, over); start(s); s.look = 1; s.phase = "done"; return settle(s); };
  assert.equal(s.phase, "done"); assert.ok(!settle(s));
  guess(s, 3);
  assert.ok(!settle(s) && !s.grainTest && !s.heatTest);
  assert.ok(!race({ gB: 1, tB: 45 }) && !s.grainTest && !s.heatTest); // the same confounded race again
  assert.match(message(s).text, /MỘT thứ/);
  assert.ok(!race({}) && !race({ gB: 2 }) && !race({ tB: 55 }) && !s.grainTest && !s.heatTest);
  assert.match(message(s).text, /Công bằng.*25 °C với 45 °C/);
  assert.ok(!race({ gA: 1, tA: 35, tB: 35 }) && s.grainTest); // at another common temperature, and the other way round
  assert.match(message(s).text, /nhanh gấp 2 lần/);
  assert.ok(race({ tB: 45, gA: 2, gB: 2 }) && s.heatTest && jobDone(s));
  assert.match(message(s).text, /2 × 4 = 8/);
  near(firstRate(stone(1)) / firstRate(stone(0)), 2, 1e-9); near(firstRate(stone(0, 45)) / firstRate(stone(0)), 4, 1e-9);
});

test("arrive together: every setting on offer is judged by time and amount, and the hint points the right way", () => {
  let wins = 0;
  for (const tB of VALUES.temp) for (const cB of VALUES.conc) {
    const s = raced("timer", 0, { tB, cB }), a = run(cup(s, "A")), b = run(cup(s, "B")), ok = Math.abs(a.final - b.final) < 0.5 && Math.abs(b.tDone - a.tDone) <= 12 + 1e-6;
    assert.equal(settle(s), ok, `${tB} ${cB}`);
    const text = message(s).text;
    if (ok) { wins++; assert.ok(tB < 25 || cB < 1); assert.match(text, /cùng 62 mL/); assert.equal(/nước lạnh/.test(text), tB < 25); assert.equal(/acid loãng/.test(text), cB < 1); }
    else if (b.final < a.final - 0.5) assert.match(text, /acid hết trước/);
    else assert.match(text, b.tDone < a.tDone ? /chậm hơn nữa/ : /nhanh lên/);
  }
  assert.ok(wins >= 3 && wins < 20, `${wins}`);
  assert.ok(inTime(raced("timer", 0, { tB: 5 })) && !inTime(raced("timer", 0, {})) && !inTime(raced("timer", 0, { cB: 0.1 })));
});

test("reading curves: only the true matching passes, and each hint is true", () => {
  const perms = [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]];
  CURVES.forEach((set, i) => {
    let good = 0;
    for (const p of perms) {
      const s = initialState(); s.set = i; begin(s, "curves", 0);
      p.forEach((c, j) => assert.ok(assign(s, j + 1, c)));
      const right = set.order.every((c, j) => p[j] === c + 1);
      assert.equal(matchedRight(s), set.order.filter((c, j) => p[j] === c + 1).length);
      assert.equal(settle(s), right);
      const text = message(s).text;
      if (right) { good++; continue; }
      const m = text.match(/Đường của cốc ([MNP]) phải (dốc|thoải) hơn đường ([①②③])/);
      if (m) { const c = set.cups["MNP".indexOf(m[1])], d = set.cups[set.order["①②③".indexOf(m[3])]]; assert.equal(firstRate(c) > firstRate(d), m[2] === "dốc"); }
      else { const q = text.match(/Đường ([①②③]) dừng ở (\d+) mL, nhưng cốc ([MNP]) .* (nhiều nhất chỉ cho|phải cho tới) (\d+) mL/); assert.ok(q, text); const c = set.cups["MNP".indexOf(q[3])], d = set.cups[set.order["①②③".indexOf(q[1])]]; assert.equal(vn(run(d).final), q[2]); assert.equal(vn(run(c).final), q[5]); assert.equal(run(c).final < run(d).final, q[4] === "nhiều nhất chỉ cho"); }
    }
    assert.equal(good, 1);
    // any two curves can be told apart by eye
    const s = initialState(); s.set = i; begin(s, "curves", 0); const T = span(s);
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) { let gap = 0; for (let q = 0; q <= 100; q++) gap = Math.max(gap, Math.abs(run(set.cups[a]).volume((T * q) / 100) - run(set.cups[b]).volume((T * q) / 100))); assert.ok(gap > 15, `${i} ${a}${b} ${gap}`); }
    // steepest at the start, and why it goes flat
    begin(s, "curves", 1); assert.ok(!settle(s)); guess(s, 1); assert.ok(!settle(s)); s.look = 0; assert.ok(settle(s)); assert.match(message(s).text, /lúc đầu/);
    begin(s, "curves", 2); const c = readCup(s), out = run(c).limit;
    assert.equal(set.cups[set.order[readCurve(s) - 1]], c); assert.ok(set.cups.every(q => run(q).tDone <= run(c).tDone));
    assert.equal(rightAnswer(s), out === "acid" ? 2 : 1);
    guess(s, rightAnswer(s)); assert.ok(settle(s) && jobDone(s)); assert.match(message(s).text, out === "acid" ? /Hết acid!/ : /Hết đá!/);
  });
  const s = begin(initialState(), "curves", 0); assign(s, 1, 2); assign(s, 3, 2); assert.deepEqual([s.p1, s.p2, s.p3], [0, 0, 2]); // a beaker sits on one curve
});

// ---------- words ----------
test("what is said about a race is true for any two beakers", () => {
  const r = rngOf(17), s = begin(initialState(), "free", 0), seen = new Set();
  for (let i = 0; i < 12000; i++) {
    s.rxn = i % 5 ? "stone" : "perox"; s.phase = "done"; s.look = 1;
    for (const l of ["A", "B"]) for (const f of FACTORS) s[KEY[f] + l] = pick(r, VALUES[f]);
    if (i % 3) { const keep = pick(r, s.rxn === "stone" ? ["grain", "temp", "conc", "mass"] : ["temp", "cat"]); for (const f of FACTORS) if (f !== keep) s[KEY[f] + "B"] = s[KEY[f] + "A"]; }
    const a = cup(s, "A"), b = cup(s, "B"), ra = run(a), rb = run(b), x = differs(a, b), text = raceWords(s), va = firstRate(a), vb = firstRate(b);
    seen.add(text.replace(/[\d,.]+/g, "#"));
    assert.ok(text.length <= 215 && !/NaN|undefined|Infinity|gấp 1 lần/.test(text), text);
    if (!x.length) { assert.match(text, /giống hệt|không có MnO₂/); continue; }
    if (x.length > 1) {
      assert.match(text, new RegExp(`khác nhau tới ${x.length} thứ`)); assert.doesNotMatch(text, /nhờ .* nên/);
      if (/ngang nhau/.test(text)) assert.ok(Math.max(va, vb) / Math.min(va, vb) < 1.05); else assert.ok(text.startsWith(vb > va ? "Voọc" : "Dê"));
      continue;
    }
    assert.match(text, /^Chỉ khác/);
    if (/bằng nhau/.test(text)) assert.ok(Math.abs(ra.final - rb.final) < 1e-6, text);
    const two = text.match(/: ([\d,]+) mL so với ([\d,]+) mL/);
    if (two) { assert.notEqual(two[1], two[2], text); const [p, q] = x[0] === "mass" ? (a.mass > b.mass ? [ra, rb] : [rb, ra]) : vb > va ? [ra, rb] : [rb, ra]; assert.equal(two[1], vn(p.final)); assert.equal(two[2], vn(q.final)); }
    const m = text.match(/(Dê|Voọc) lúc đầu nhanh gấp ([\d,]+) lần/);
    if (m) { assert.equal(m[1], vb > va ? "Voọc" : "Dê"); const f = Math.max(va, vb) / Math.min(va, vb); assert.ok(Math.abs(Number(m[2].replace(",", ".")) - f) < (f < 9.5 ? 0.051 : 0.51)); }
    if (/acid đều hết trước/.test(text)) assert.ok(ra.limit === "acid" && rb.limit === "acid" || ra.limit === "both" || rb.limit === "both", text);
    if (/hết acid trong khi đá vẫn còn/.test(text)) assert.equal(run(cup(s, vb > va ? "A" : "B")).limit, "acid");
  }
  assert.ok(seen.size > 25, `${seen.size}`);
});

test("sanitize: a real state comes back unchanged, a forged one cannot break the scene", () => {
  for (const [job, step, over] of [["crush", 0, { gB: 2 }], ["heat", 1, { tB: 45 }], ["timer", 0, { tB: 5, cB: 0.5 }], ["free", 0, { gA: 3, mB: 0.4 }], ["cat", 0, { kB: 0.4 }]]) {
    const s = raced(job, step, over); settle(s);
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s)), initialState()), s);
    s.phase = "run"; s.look = 0.37; s.ok = false;
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s)), initialState()), s);
  }
  { // solved, then raced again with other beakers: still solved after a reload in the middle of that race
    const s = raced("crush", 0, { gB: 2 }); settle(s); useTool(s, "lump", "B"); start(s); s.look = 0.4;
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s)), initialState()), s);
    assert.ok(!sanitize({ job: "free", ok: true, phase: "done" }, initialState()).ok && !sanitize({ job: "fair", guess: 3, ok: true }, initialState()).ok && !sanitize({ job: "crush", ok: true }, initialState()).ok);
  }
  assert.deepEqual(sanitize({}, initialState()), initialState());
  const f = sanitize({ job: "crush", gA: 3, tB: 55, cB: 2, mB: 0.4, gB: 99, guess: 7, phase: "done", ok: true, won: 1e9, rxn: "perox", evil: 1 }, initialState());
  assert.deepEqual([f.gA, f.tB, f.cB, f.mB, f.gB, f.guess, f.phase, f.ok, f.won, f.rxn, f.evil], [0, 25, 1, 0.25, 0, 0, "ready", false, 0, "stone", undefined]);
  assert.deepEqual([sanitize({ job: "crush", gB: 99, guess: 2 }, initialState()).gB, sanitize({ job: "fair", gA: 1 }, initialState()).gA], [3, 0]); // nothing is changed before the guess
  // a finished matching or last answer whose "ok" was lost still offers the way on
  CURVES.forEach((set, i) => { const [p1, p2, p3] = set.order.map(c => c + 1), a = sanitize({ job: "curves", set: i, p1, p2, p3 }, initialState()); assert.ok(a.ok && actions(a)[0].id === "next"); const b = sanitize({ job: "curves", set: i, step: 2, guess: 1 }, initialState()); assert.ok(b.ok && actions(b)[0].id === "job"); });
  const r = rngOf(23), junk = [NaN, Infinity, -1, 1e9, 0, 1, 2, 3, 0.5, "x", "", null, undefined, true, false, {}, [], "free", "cat", "run", "done", "ready", "perox", "A", "__proto__", "constructor"], keys = Object.keys(initialState());
  for (let i = 0; i < 6000; i++) {
    const s = sanitize(Object.fromEntries(keys.map(k => [k, k === "job" && r() < 0.7 ? pick(r, JOB_IDS) : k === "step" ? pick(r, [0, 1, 2, 9]) : pick(r, junk)])), initialState());
    assert.deepEqual(Object.keys(s).sort(), keys.slice().sort());
    checkAll(s);
  }
});

/** Everything the scene and the panel ask of a state. */
function checkAll(s) {
  const m = message(s), T = span(s);
  const all = [m.lead + m.text, formulaWords(s), ...actions(s).map(a => a.label), ...toolsOf(s).map(t => limitWords(s, t, "B"))].join("|");
  assert.ok(m.text.length > 5 && m.lead.length + m.text.length <= 235, `${m.lead}${m.text}`);
  assert.ok(!/NaN|undefined|Infinity|null|\[object/.test(all), all);
  assert.ok(actions(s).length || (stepOf(s).match && !(s.p1 && s.p2 && s.p3)), `nothing to press: ${JSON.stringify(s)}`);
  assert.ok(T > 0 && now(s) >= 0 && now(s) <= T * 1.0001);
  for (const c of plotted(s)) { const v = reading(c, now(s)); assert.ok(v >= 0 && v <= run(c).final + 1e-9 && v < 100); }
  assert.ok(ruler(s).t2 <= T * 1.0001);
  if (isRace(s)) for (const l of ["A", "B"]) for (const f of FACTORS) { const v = s[KEY[f] + l]; assert.ok(v >= RANGE[f].min && v <= RANGE[f].max); if (!canChange(s, l, f) && s.job !== "free") assert.equal(v, stepOf(s)[l.toLowerCase()][f]); }
}

test("a long random walk through every job and tool never breaks, and wins only what is earned", () => {
  const r = rngOf(29);
  let s = initialState(), wins = 0;
  for (let i = 0; i < 9000; i++) {
    const act = r(), list = actions(s);
    if (act < 0.02) begin(s, pick(r, JOB_IDS), 0);
    else if (act < 0.4 && toolsOf(s).length) {
      const tool = pick(r, toolsOf(s)), lane = pick(r, ["A", "B"]), before = JSON.stringify(s), k = KEY[TOOLS[tool].f] + lane, was = s[k], got = useTool(s, tool, lane);
      if (got === "ok") { assert.equal(s.phase, "ready"); assert.notEqual(s[k], was); assert.ok(Math.abs(s[k] - toolValue(tool, was)) < 1e-9); } else assert.equal(JSON.stringify(s), before);
      if (lane === "A" && !stepOf(s).both) assert.equal(got, "locked");
    } else if (act < 0.45 && s.job === "free") setReaction(s, pick(r, ["stone", "perox"]));
    else if (act < 0.55 && stepOf(s).match) assign(s, pick(r, [1, 2, 3]), pick(r, [0, 1, 2, 3]));
    else if (act < 0.6 && s.phase === "done" && stepOf(s).probe) { s.look = r(); s.miss = false; }
    else if (list.length) {
      const b = pick(r, list);
      if (b.guess) guess(s, b.guess);
      if (b.id === "start") { assert.ok(start(s)); s.look = r(); checkAll(s); }
      if (b.id === "skip" || (b.id === "start" && r() < 0.8)) { s.look = 1; s.phase = "done"; }
      if (b.id === "weigh") s.weighed = true;
      if (b.id === "clear") s.p1 = s.p2 = s.p3 = 0;
      if (b.id === "next") begin(s, s.job, s.step + 1);
      if (b.id === "job") begin(s, JOB_IDS[JOB_IDS.indexOf(s.job) + 1], 0);
      if (b.id === "set") { s.set = (s.set + 1) % CURVES.length; begin(s, "curves", 0); }
      if (settle(s)) { assert.ok(stepMet(s)); if (jobDone(s)) wins++; }
    }
    checkAll(s);
  }
  assert.ok(wins > 20, `${wins}`);
});

test("the guess comes first: until then every beaker is as the question says", () => {
  for (const job of JOB_IDS) JOBS[job].steps.forEach((d, i) => {
    const s = begin(initialState(), job, i); if (!isRace(s) || !d.options || !toolsOf(s).length) return;
    const before = JSON.stringify(s);
    for (const tool of toolsOf(s)) for (const lane of ["A", "B"]) assert.equal(useTool(s, tool, lane), lane === "B" || d.both ? "guess" : "locked");
    assert.equal(JSON.stringify(s), before);
    guess(s, 1); assert.ok(toolsOf(s).some(t => useTool(s, t, "B") === "ok"));
  });
});

test("the ruler and the hints never say zero or offer what cannot be done", () => {
  CURVES.forEach((_, set) => { const s = initialState(); s.set = set; begin(s, "curves", 1); guess(s, 1); for (let q = 0; q <= 200; q++) { s.look = q / 200; assert.doesNotMatch(message(s).text, /(thêm|tức) 0 mL/); } });
  const s = begin(initialState(), "crush", 0); guess(s, 1);
  for (const more of [true, true, false]) { useTool(s, "hammer", "B"); assert.equal(/Đập tiếp/.test(message(s).text), more); }
});

test("tools stop at the limits and say so", () => {
  const s = begin(initialState(), "free", 0);
  for (const [tool, n] of [["hammer", 9], ["hot", 9], ["strong", 9], ["more", 9]]) { let last; for (let i = 0; i < n; i++) last = useTool(s, tool, "B"); assert.equal(last, "same"); }
  assert.deepEqual([s.gB, s.tB, s.cB, s.mB], [3, 55, 2, 0.4]);
  for (const tool of ["lump", "ice", "weak", "less"]) for (let i = 0; i < 9; i++) useTool(s, tool, "B");
  assert.deepEqual([s.gB, s.tB, s.cB, s.mB], [0, 5, 0.1, 0.1]);
  s.cB = 0.7; useTool(s, "strong", "B"); assert.equal(s.cB, 1); s.cB = 0.7; useTool(s, "weak", "B"); assert.equal(s.cB, 0.5);
  assert.deepEqual(CONCS.map(c => toolValue(`c${c}`, 1)), CONCS);
  assert.equal(NAMES.A, "Dê");
  assert.equal(rewind(s).phase, "ready");
});
