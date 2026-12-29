import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
import {
  COMPONENTS, PATHS, checkOrder, pathLength, conductionTime, totalTime, centralDelay, signalAt, stageTime,
  rulerDistance, rulerTime, readRuler, stats, classifyTap, initialState, startTrial, tap, timeout, waitFor, RULER, G, MIN_RT,
  STORY, T, runEnd, handAway, socketsOf, place, runArc, noteArc,
  SITES, SITE_INFO, TESTS, TEST_IDS, PATIENTS, works, examine, suspects, accuse, pickPatient, cured, curedCount,
  CUE_IDS, SETS, MAX_RT, HOLD, isDecoy, signal, setCue, versus, compared, busy,
  FOOD_DROPS, TRAINED, READY, dropsOf, dogTrial, bellDrops, bondOf, readLog, CARDS, sortCard,
  LONG, BARE_V, SHORT, longTime, shortTime, fibreWinner, raceText, GIRAFFE, MOUSE_LEN, SPEED, pullTime, inTime, giraffeText, kmh,
  JOBS, QUESTIONS, questionOf, questionKey, guessKey, guessOf, mustGuess, partDone, jobDone, jobsDone, guessLocked, goTo, nextStop, redo,
  verdict, sanitize, PACES, vn, sec, rng,
} from "./model.js";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const at = (job, part = 1, more = {}) => ({ ...initialState(), job, part, ...more });
/** Finish one set of trials with these times. */
function measure(s, mode, times) {
  setCue(s, mode);
  s.setSize = times.length;
  for (const rt of times) { startTrial(s); s.decoy = false; signal(s); assert.equal(tap(s, rt), "valid"); }
}

test("the arc runs receptor → afferent neuron → CNS → efferent neuron → effector", () => {
  assert.deepEqual(COMPONENTS, ["receptor", "afferent", "centre", "efferent", "effector"]);
  assert.ok(checkOrder(["receptor", "afferent", "centre", "efferent", "effector"]));
  assert.ok(!checkOrder(["receptor", "efferent", "centre", "afferent", "effector"]));
  assert.ok(!checkOrder(["receptor", "afferent", "centre", "efferent"]));
  const s = initialState();
  assert.ok(!checkOrder([s.o1, s.o2, s.o3, s.o4, s.o5]), "the starting order must be wrong");
  // both paths pass the components in that order
  for (const kind of Object.keys(PATHS)) {
    const parts = PATHS[kind].map(st => st.part).filter((p, i, a) => p !== a[i - 1]);
    assert.deepEqual(parts, ["afferent", "centre", "efferent"], kind);
  }
});

test("signal time = path length / speed (+ time in the CNS)", () => {
  assert.equal(pathLength("spinal"), 1.5);
  close(pathLength("conscious"), 2.5);
  for (const v of [1, 10, 60, 120]) {
    close(conductionTime("spinal", v), 1.5 / v);
    close(totalTime("spinal", v), 1.5 / v + centralDelay("spinal"));
    close(totalTime("conscious", v), 2.5 / v + 0.15);
  }
  close(totalTime("spinal", 60), 0.027); // 25 ms conduction + 2 ms synapses
  assert.ok(totalTime("spinal", 60) < totalTime("conscious", 60) / 5, "the spinal reflex is much faster");
});

test("the impulse position follows t = s / v", () => {
  const v = 60;
  assert.deepEqual(signalAt("spinal", v, 0), { index: 0, frac: 0, done: false });
  const half = signalAt("spinal", v, 0.45 / v); // half of the 0,9 m afferent fibre
  assert.equal(half.index, 0);
  close(half.frac, 0.5);
  assert.equal(signalAt("spinal", v, 0.9 / v + 0.001).index, 1);
  assert.equal(signalAt("spinal", v, 1).done, true);
  close(stageTime(PATHS.conscious[2], 1), 0.15);
});

test("the hot pot: thin pain fibre in, thick fibre out; the hand moves long before it hurts", () => {
  close(T.cord, 0.9 / 15);
  close(T.pull, 0.9 / 15 + 0.002 + 0.6 / 60);
  close(T.hurt, 0.9 / 15 + 0.5 / 15 + 0.15);
  close(T.asked, T.hurt + 0.5 / 60 + 0.6 / 60);
  assert.ok(T.pull <= 0.1, "a withdrawal reflex takes about 0,1 s or less");
  assert.ok(T.pull < T.hurt / 3 && T.hurt < T.asked);
  assert.equal(handAway("reflex", T.pull), 0);
  assert.ok(handAway("reflex", T.hurt) === 1, "the hand is away before the brain knows");
  assert.equal(handAway("asked", T.hurt), 0);
  assert.equal(handAway("asked", runEnd("asked")), 1);
  assert.ok(runEnd("reflex") > T.hurt);
  // a stage with its own speed ignores the common one
  assert.equal(totalTime(STORY.reflex, 1), totalTime(STORY.reflex, 100));
  assert.equal(signalAt(STORY.reflex, 1, T.cord + 0.001).index, 1);
  // the guess "3 to 4 times" is what the numbers say, as printed too
  assert.ok(T.asked / T.pull > 3 && T.asked / T.pull < 4);
});

test("parts go into the sockets, swap, and come back to the tray", () => {
  const s = at(2);
  assert.ok(place(s, "centre", 1));
  assert.ok(place(s, "receptor", 1), "the old part goes back to the tray");
  assert.deepEqual(socketsOf(s), ["receptor", "", "", "", ""]);
  place(s, "afferent", 3);
  place(s, "receptor", 3); // both are on the line: they swap
  assert.deepEqual(socketsOf(s), ["afferent", "", "receptor", "", ""]);
  assert.equal(place(s, "receptor", 3), false);
  assert.equal(place(s, "tail", 2), false);
  assert.equal(place(s, "receptor", 6), false);
  assert.equal(place(s, "receptor", 1.5), false);
  assert.ok(place(s, "receptor", 0));
  assert.deepEqual(socketsOf(s), ["afferent", "", "", "", ""]);
});

test("every way to wire the line: it works only when all five are right, and it stops at the first fault", () => {
  const all = ["", ...COMPONENTS];
  let seen = 0, good = 0;
  const go = list => {
    if (list.length < 5) return all.forEach(p => { if (!p || !list.includes(p)) go([...list, p]); });
    seen++;
    const s = at(2);
    list.forEach((p, i) => { s[`o${i + 1}`] = p; });
    const r = runArc(s);
    assert.equal(r.ok, checkOrder(list));
    const first = list.findIndex((p, i) => p !== COMPONENTS[i]);
    assert.equal(r.passed, first < 0 ? 5 : first);
    assert.equal(r.stop, first < 0 ? 0 : first + 1);
    if (!r.ok) assert.ok(r.text.startsWith(`Kẹt ở chặng ${first + 1}!`) && !/undefined/.test(r.text));
    else good++;
    const wrong = list.filter((p, i) => p !== COMPONENTS[i]);
    assert.equal(r.gap, wrong.length === 1 && wrong[0] === "" ? COMPONENTS[first] : "");
  };
  go([]);
  assert.equal(good, 1);
  assert.equal(seen, 1546); // partial arrangements of 5 parts in 5 places
});

test("job 2 needs one working line and one line with a part missing, not only the centre", () => {
  const s = at(2);
  COMPONENTS.forEach((c, i) => place(s, c, i + 1));
  assert.equal(noteArc(s, runArc(s)), false);
  place(s, "centre", 0);
  assert.equal(noteArc(s, runArc(s)), false);
  assert.ok(!partDone(s));
  place(s, "centre", 3); place(s, "effector", 0);
  assert.equal(noteArc(s, runArc(s)), true);
  assert.ok(partDone(s) && jobDone(s, 2));
  assert.equal(s.orderAttempts, 3);
});

test("each broken place gives its own pattern of tests", () => {
  const pattern = site => TEST_IDS.map(t => (works(site, t) ? 1 : 0)).join("");
  assert.equal(pattern("afferent"), "0101"); // feels nothing, can move, no reflex
  assert.equal(pattern("efferent"), "1001"); // feels, cannot move, no reflex, muscle fine
  assert.equal(pattern("link"), "0011"); // feels nothing, cannot move, the reflex stays
  assert.equal(pattern("muscle"), "1000");
  assert.equal(new Set(SITES.map(pattern)).size, 4);
  assert.deepEqual([...new Set(PATIENTS.map(p => p.site))].sort(), [...SITES].sort());
});

test("a conclusion is accepted exactly when the tests leave one suspect", () => {
  for (let n = 1; n <= 4; n++) for (let mask = 0; mask < 16; mask++) for (const site of SITES) {
    const s = at(3); pickPatient(s, n);
    TEST_IDS.forEach((t, i) => { if (mask & (1 << i)) assert.equal(examine(s, t), works(PATIENTS[n - 1].site, t)); });
    const left = suspects(s), truth = PATIENTS[n - 1].site;
    assert.ok(left.includes(truth));
    const r = accuse(s, site);
    const want = !mask ? "early" : !left.includes(site) ? "clash" : left.length > 1 ? "unsure" : "solved";
    assert.equal(r.verdict, want);
    assert.equal(cured(s), want === "solved");
    if (want === "solved") assert.equal(site, truth);
    if (want === "unsure") for (const q of left) assert.ok(r.text.includes(SITE_INFO[q].tag));
    assert.ok(!/undefined|NaN/.test(r.text));
  }
});

test("job 3 is done after three patients; the fourth is extra", () => {
  const s = at(3);
  for (const n of [4, 1, 2]) { pickPatient(s, n); TEST_IDS.forEach(t => examine(s, t)); accuse(s, PATIENTS[n - 1].site); }
  assert.equal(curedCount(s), 2);
  assert.ok(!partDone(s));
  pickPatient(s, 3); TEST_IDS.forEach(t => examine(s, t)); accuse(s, "afferent");
  assert.ok(partDone(s));
  pickPatient(s, 1);
  assert.equal(M.tested(s).length, 4, "a solved patient keeps the results");
});

test("ruler drop: d = g t² / 2 and t = √(2d/g)", () => {
  assert.equal(G, 9.8);
  close(rulerDistance(0.2), (G * 0.04) / 2);
  close(rulerTime(0.2), Math.sqrt(0.4 / G));
  for (const t of [0.1, 0.17, 0.25, 0.3]) close(rulerTime(rulerDistance(t)), t);
  close(rulerTime(0.196), 0.2, 1e-4); // 19,6 cm ↔ 0,2 s with g = 9,8 m/s²
  assert.equal(readRuler(0.19637), 0.196);
  assert.equal(rulerTime(-1), 0);
  close(rulerTime(RULER), 0.45175, 1e-5); // a 1 m ruler leaves 0,45 s
});

test("mean and sample standard deviation of trials", () => {
  assert.deepEqual(stats([]), { n: 0, mean: 0, sd: 0 });
  assert.deepEqual(stats([250]), { n: 1, mean: 250, sd: 0 });
  const r = stats([200, 220, 240, 260, 280]);
  assert.equal(r.mean, 240);
  close(r.sd, Math.sqrt(4000 / 4));
  close(stats([2, 4, 4, 4, 5, 5, 7, 9]).sd, Math.sqrt(32 / 7));
});

test("early taps are rejected as false starts", () => {
  assert.equal(classifyTap("waiting", 0), "false-start");
  assert.equal(classifyTap("go", MIN_RT - 1), "false-start");
  assert.equal(classifyTap("go", 250), "valid");
  assert.equal(classifyTap("idle", 250), "ignore");
  const s = at(4);
  startTrial(s);
  assert.equal(s.phase, "waiting");
  assert.equal(tap(s, 0), "false-start");
  assert.equal(s.falseStarts, 1);
  assert.deepEqual(s.trials, []);
});

test("a set of trials", () => {
  const s = { ...at(4), mode: "light", setSize: 3 };
  for (const rt of [210, 250, 290]) {
    startTrial(s);
    assert.ok(s.waitUntil >= 1.5 && s.waitUntil <= 4);
    s.phase = "go";
    assert.equal(tap(s, rt), "valid");
  }
  assert.equal(s.phase, "set");
  assert.deepEqual(s.trials, [210, 250, 290]);
  startTrial(s); // a new set starts empty
  assert.deepEqual(s.trials, []);
  assert.equal(waitFor(5), waitFor(5));
});

test("ruler mode records the time computed from the reading, and misses past the end", () => {
  const s = { ...at(4), mode: "ruler" };
  startTrial(s);
  s.phase = "go";
  tap(s, 200);
  assert.equal(s.lastDistance, readRuler(rulerDistance(0.2)));
  close(s.lastRt, rulerTime(s.lastDistance) * 1000);
  assert.ok(Math.abs(s.lastRt - 200) < 1); // rounding the reading to 1 mm changes t by < 1 ms here
  startTrial(s);
  s.phase = "go";
  assert.equal(timeout(s, rulerTime(RULER) * 1000 - 1), false);
  assert.equal(timeout(s, rulerTime(RULER) * 1000 + 1), true);
  assert.equal(s.phase, "missed");
});

test("a late tap, a slow lamp and the square are not counted", () => {
  const s = { ...at(4), mode: "ruler" };
  startTrial(s); signal(s);
  assert.equal(tap(s, 600), "missed");
  assert.deepEqual(s.trials, []);
  setCue(s, "light"); startTrial(s); signal(s);
  assert.equal(timeout(s, MAX_RT), false);
  assert.equal(timeout(s, MAX_RT + 1), true);
  assert.equal(s.phase, "slow");
  setCue(s, "choice"); startTrial(s); s.decoy = true; signal(s);
  assert.equal(s.phase, "hold");
  assert.equal(timeout(s, HOLD), false);
  assert.equal(tap(s, 300), "fooled");
  startTrial(s); s.decoy = true; signal(s);
  assert.equal(timeout(s, HOLD + 1), true);
  assert.equal(s.phase, "kept");
  assert.deepEqual(s.trials, []);
});

test("waits are spread over 1,5–4 s and squares come up about one time in three", () => {
  const waits = Array.from({ length: 3000 }, (_, i) => waitFor(i));
  assert.ok(Math.min(...waits) < 1.6 && Math.max(...waits) > 3.9 && waits.every(w => w >= 1.5 && w < 4));
  close(stats(waits).mean, 2.75, 0.05);
  const squares = Array.from({ length: 3000 }, (_, i) => isDecoy(i)).filter(Boolean).length / 3000;
  assert.ok(squares > 0.3 && squares < 0.38);
  const s = { ...at(4), mode: "light" };
  for (let i = 0; i < 50; i++) { startTrial(s); assert.equal(s.decoy, false); }
});

test("job 4: the first set is the base, a set with another signal is compared with it", () => {
  const s = at(4, 1, { g41: 3 });
  measure(s, "ruler", [300, 300, 300]);
  assert.equal(s.base, "ruler");
  assert.ok(partDone(s) && !jobDone(s, 4));
  goTo(s, 4, 2);
  assert.notEqual(s.mode, "ruler", "a new signal is ready");
  assert.equal(questionOf(s).right, 0, "nothing decides before the second set");
  measure(s, "ruler", [280, 290, 300]);
  assert.equal(s.other, "", "the same signal again is no comparison");
  measure(s, "light", [250, 260, 270]);
  assert.equal(s.other, "light");
  assert.ok(jobDone(s, 4) && compared(s));
  assert.equal(questionOf(s).right, 1);
  setCue(s, "sound");
  assert.equal(compared(s), false);
  assert.equal(verdict(s), "");
  // without a first set there is no part 2
  const t = initialState(); goTo(t, 4, 2);
  assert.equal(t.part, 1);
});

test("two sets are called different only when the gap is larger than the spread, in the numbers shown", () => {
  assert.equal(versus([300, 310, 290], [250, 255, 245]).way, "faster");
  assert.equal(versus([250, 255, 245], [300, 310, 290]).way, "slower");
  assert.equal(versus([200, 300, 250], [260, 262, 264]).way, "same");
  const next = rng(3), draw = () => Array.from({ length: 3 + Math.floor(next() * 5) }, () => 150 + next() * 280);
  const num = text => Number(text.replace(",", "."));
  for (let i = 0; i < 4000; i++) {
    const pair = [...CUE_IDS].sort(() => next() - 0.5).slice(0, 2);
    const s = at(4, 2, { base: pair[0], other: pair[1], mode: pair[1], sets: { [pair[0]]: draw(), [pair[1]]: draw() }, g41: 3, g42: 1 + Math.floor(next() * 3) });
    const text = verdict(s), [b, a, diff, spread] = [...text.matchAll(/(\d,\d{3}) s/g)].map(m => num(m[1]));
    close(Math.abs(b - a), diff, 1e-9);
    if (/Chậm hơn/.test(text)) assert.ok(b > a && diff > spread, text);
    else if (/Nhanh hơn/.test(text)) assert.ok(b < a && diff > spread, text);
    else assert.ok(/chưa thể nói/.test(text) && diff <= spread, text);
    assert.equal(/Đoán đúng/.test(text), s.g42 === questionOf(s).right);
  }
});

test("a valid reaction is always slower than Na's reflex, so the answer to 4a never fails", () => {
  assert.ok(MIN_RT > T.pull * 1000 + 1);
  for (const id of ["ruler", "light", "sound"]) for (const rt of [MIN_RT, 180, 440]) {
    const s = at(4, 1, { g41: 3 });
    measure(s, id, [rt, rt, rt]);
    assert.match(verdict(s), id === "sound" ? /Tai phải/ : /Mắt phải/);
    assert.ok(stats(s.sets[id]).mean > T.pull * 1000);
  }
});

test("the dog learns by pairing, and forgets when the food stops", () => {
  const s = at(5, 1, { g51: 2 });
  assert.equal(bellDrops(s), 0);
  dogTrial(s, "bell");
  assert.ok(s.sawQuiet && !s.sawTrained);
  const drops = [];
  for (let i = 0; i < 8; i++) drops.push(dogTrial(s, "pair").bell);
  for (let i = 1; i < drops.length; i++) assert.ok(drops[i] >= drops[i - 1]);
  assert.ok(!s.sawTrained, "only the bell alone proves it");
  const r = dogTrial(s, "bell");
  assert.ok(r.bell >= TRAINED && r.food === 0);
  assert.ok(partDone(s));
  const t = at(5, 2);
  assert.ok(bellDrops(t) >= TRAINED, "part b starts with a trained dog");
  let n = 0; while (!partDone(t)) { dogTrial(t, "bell"); assert.ok(++n < 10); }
  assert.equal(bellDrops(t), 0);
  assert.ok(n >= 4, "it fades, it does not vanish at once");
  const before = bondOf(t); assert.equal(dogTrial(t, "food").food, FOOD_DROPS); assert.equal(bondOf(t), before);
});

test("bell without food never trains, and the log tells fed from not fed", () => {
  const s = at(5);
  for (let i = 0; i < 30; i++) dogTrial(s, "bell");
  assert.ok(s.sawQuiet && !s.sawTrained);
  assert.ok(s.logA.length <= 12);
  for (let d = 0; d <= 10; d++) { assert.deepEqual(readLog(d), { drops: d, fed: true }); assert.deepEqual(readLog(-1 - d), { drops: d, fed: false }); }
  assert.equal(dropsOf(2), 10); assert.equal(dropsOf(-1), 0); assert.ok(dropsOf(READY) >= TRAINED);
});

test("six cards: three born with, three learned; a wrong basket sends the card back", () => {
  assert.equal(CARDS.filter(c => c.inborn).length, 3);
  const s = at(5, 3);
  for (const c of CARDS) { assert.equal(sortCard(s, !c.inborn).right, false); assert.ok(!partDone(s)); assert.equal(sortCard(s, c.inborn).right, true); }
  assert.ok(partDone(s));
  assert.equal(sortCard(s, true), null);
});

test("two fibres: t = L / v, and the bare one wins only when it is really short", () => {
  const s = at(6);
  close(longTime(), LONG.len / LONG.v); close(longTime(), 0.025);
  close(shortTime(s), 0.15);
  for (let i = 1; i <= 30; i++) {
    s.shortLen = i / 100;
    for (s.g61 = 1; s.g61 <= 3; s.g61++) {
      const text = raceText(s), short = i / 100 / BARE_V < 1.5 / 60;
      assert.equal(fibreWinner(s), short ? "short" : "long");
      assert.equal(/sợi trần thắng/.test(text), short);
      const [a, b] = [...text.matchAll(/= (\d+) ms/g)].map(m => Number(m[1]));
      assert.ok(short ? b < a : b > a, text); // also as printed
    }
  }
  assert.ok(Math.round((SHORT.max - SHORT.min) / SHORT.step) === 29);
});

test("the giraffe: every speed, words against numbers", () => {
  close(pullTime(4, 40), 0.102);
  assert.equal(inTime(40), false, "40 m/s forgets the spinal cord");
  assert.equal(inTime(41), true);
  assert.equal(pullTime(MOUSE_LEN, 1) > GIRAFFE.limit, true);
  for (let v = SPEED.min; v <= SPEED.max; v++) {
    const s = at(6, 2, { g62: 2, speedV: v }), text = giraffeText(s);
    const total = Number(text.match(/= (\d+,\d{3}) s/)[1].replace(",", "."));
    close(total, 4 / v + 0.002, 0.00051);
    assert.equal(/Kịp!/.test(text), inTime(v));
    if (inTime(v)) assert.ok(total <= 0.1); else { assert.ok(total > 0.1, text); const late = Number(text.match(/Trễ (\d+,\d{3})/)[1].replace(",", ".")); assert.ok(late > 0); close(late, total - 0.1, 1e-9); }
  }
  assert.equal(kmh(120), 432);
});

test("the guess comes first, and it is fixed once the answer has begun to show", () => {
  for (const [key, q] of Object.entries(QUESTIONS)) {
    const s = at(Number(key[0]), Number(key[1]));
    assert.ok(mustGuess(s), key);
    assert.ok(q.options.length === 3 && q.right >= 1 && q.right <= 3);
    assert.ok(!partDone(s));
    s[guessKey(s)] = 1;
    assert.ok(!mustGuess(s) && !guessLocked(s) && guessOf(s) === 1, key);
  }
  assert.equal(questionOf(at(5, 3)), null);
  assert.ok(!mustGuess(at(5, 3)));
  assert.ok(guessLocked(at(2, 1, { orderAttempts: 1 })) && guessLocked(at(3, 1, { tFeel: true })) && guessLocked(at(5, 1, { logA: [0] })) && guessLocked(at(6, 2, { tried: 1 })) && guessLocked(at(1, 1, { sawReal: true })));
});

test("the road through the six jobs, and doing one part again", () => {
  const s = initialState(), seen = [];
  s.sets = { ruler: [300, 300, 300] }; s.base = "ruler";
  for (let stop = [1, 1]; stop; stop = nextStop(s)) { goTo(s, ...stop); seen.push(questionKey(s)); }
  assert.deepEqual(seen, ["11", "12", "21", "31", "41", "42", "51", "52", "53", "61", "62"]);
  assert.equal(Object.values(JOBS).reduce((a, j) => a + j.parts, 0), 11);
  assert.equal(jobsDone(initialState()), 0);
  const t = at(6, 2, { g62: 1, tried: 4, sawInTime: true, speedV: 90, sawRace: true, g61: 1 });
  redo(t);
  assert.deepEqual([t.g62, t.tried, t.sawInTime, t.speedV, t.sawRace, t.g61], [0, 0, false, 20, true, 1]);
  const u = at(4, 1, { g41: 2, g42: 1 }); measure(u, "light", [200, 210, 220]); redo(u);
  assert.deepEqual([u.sets, u.base, u.g41, u.g42, u.phase, u.mode], [{}, "", 0, 0, "idle", "ruler"]);
});

test("forged state from the host cannot corrupt the sim", () => {
  const load = q => ({ ...initialState(), ...sanitize(q) });
  assert.deepEqual(load({}), initialState());
  const bad = [NaN, Infinity, -1, 99, "x", null, undefined, {}, [], [1], true, "constructor", "__proto__", 1e300, { length: 3 }];
  const fresh = initialState();
  for (const key of Object.keys(fresh)) for (const v of bad) {
    const s = load({ g11: 1, g12: 1, g21: 1, g31: 1, g41: 1, g42: 1, g51: 1, g52: 1, g61: 1, g62: 1, [key]: v });
    for (const q of Object.keys(fresh)) assert.equal(Array.isArray(s[q]), Array.isArray(fresh[q]), `${key} ${q}`), assert.equal(typeof s[q], typeof fresh[q], `${key} ${q}`);
    assert.ok(s.job >= 1 && s.job <= 6 && s.part >= 1 && s.part <= JOBS[s.job].parts);
    assert.ok(PACES.includes(s.slow) && CUE_IDS.includes(s.mode) && !busy(s));
    speak(s);
  }
  // evidence without a guess is dropped, so no answer is shown before it was asked
  const s = load({ job: 1, part: 1, sawReal: true, sawRace: true, base: "ruler", sets: { ruler: [300, 300, 300] } });
  assert.ok(!s.sawReal && !s.sawRace && s.base === "" && !Object.keys(s.sets).length);
  // the same part twice, trials that no learner can reach, a comparison with itself
  const t = load({ job: 4, g41: 1, o1: "centre", g21: 1, o2: "centre", trials: [5, 200], mode: "light", sets: { light: [1, 2, 3], sound: [200, 210], ruler: [300, 310, 9999] }, base: "light", other: "light" });
  assert.deepEqual([t.o1, t.o2, t.trials, t.sets, t.base, t.other], ["centre", "", [], {}, "", ""]);
  // an honest state survives the round trip
  const u = at(4, 1, { g41: 3 }); measure(u, "ruler", [250, 260, 300]); goTo(u, 4, 2); u.g42 = 1; measure(u, "sound", [180, 200, 220]);
  const back = load(JSON.parse(JSON.stringify(u)));
  assert.deepEqual(back.sets, u.sets);
  assert.deepEqual([back.base, back.other, back.phase, back.part], ["ruler", "sound", "set", 2]);
  assert.equal(verdict(back), verdict(u));
  assert.equal(load({ job: 4, part: 2, g42: 1 }).part, 1);
});

/** Everything the sim can say about this state must be real words. */
function speak(s) {
  const text = [verdict(s), questionOf(s)?.ask ?? "", ...(questionOf(s)?.options ?? []), raceText(s), giraffeText({ ...s, job: 6, part: 2 })].join(" ");
  assert.ok(!/undefined|NaN|Infinity|null/.test(text), text);
}

test("fuzz: thousands of random but reachable steps", () => {
  const next = rng(20), int = n => Math.floor(next() * n);
  for (let run = 0; run < 60; run++) {
    let s = initialState();
    for (let i = 0; i < 150; i++) {
      const was = jobsDone(s);
      if (mustGuess(s) && next() < 0.8) s[guessKey(s)] = 1 + int(3);
      const act = int(12);
      if (act === 0) goTo(s, 1 + int(6), 1 + int(3));
      else if (act === 1 && nextStop(s)) goTo(s, ...nextStop(s));
      else if (act === 2 && next() < 0.2) redo(s);
      else if (act === 3) s = { ...initialState(), ...sanitize(JSON.parse(JSON.stringify(s))) };
      else if (!mustGuess(s)) switch (s.job) {
        case 1: if (s.part === 1) s.sawReal = true; else s.sawAsked = true; break;
        case 2: if (next() < 0.7) place(s, COMPONENTS[int(5)], int(6)); else noteArc(s, runArc(s)); break;
        case 3: { const k = int(6); if (k < 4) examine(s, TEST_IDS[k]); else if (k === 4) accuse(s, SITES[int(4)]); else pickPatient(s, 1 + int(4)); break; }
        case 4: if (!busy(s)) { if (next() < 0.1) setCue(s, CUE_IDS[int(4)]); startTrial(s); if (next() < 0.9) signal(s); } if (next() < 0.8) tap(s, next() * 700); else timeout(s, next() * 6000); break;
        case 5: if (s.part === 3) sortCard(s, next() < 0.5); else dogTrial(s, ["pair", "bell", "food"][int(3)]); break;
        default: if (s.part === 1) { s.shortLen = (1 + int(30)) / 100; s.sawRace = true; } else { s.speedV = 1 + int(120); s.tried++; if (inTime(s.speedV)) s.sawInTime = true; }
      }
      const parts = socketsOf(s).filter(Boolean);
      assert.equal(new Set(parts).size, parts.length);
      assert.ok(s.trials.length <= s.setSize && s.trials.every(t => t >= MIN_RT - 1 && t <= MAX_RT));
      assert.ok(s.bondA >= 0 && s.bondA <= 1 && s.bondB >= 0 && s.bondB <= 1);
      assert.ok(!s.other || (s.other !== s.base && s.sets[s.other] && s.sets[s.base]));
      assert.ok(s.setSize >= SETS.min && jobsDone(s) >= 0 && jobsDone(s) <= 6 && was <= 6);
      for (const v of Object.values(s)) if (typeof v === "number") assert.ok(Number.isFinite(v));
      speak(s);
    }
  }
});

test("Vietnamese numbers", () => {
  assert.equal(vn(1.5, 1), "1,5"); assert.equal(vn(-0.25), "−0,25"); assert.equal(sec(72), "0,072 s");
});
