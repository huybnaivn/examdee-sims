import test from "node:test";
import assert from "node:assert/strict";
import {
  U_MAX, U_STEP, ohmCurrent, power, LAMP, lampR, lampTemp, lampCurrent, LED, ledCurrent, OHMS, PAIRS, BOXES, ORDERS, COARSE, NEED, JOBS, PART_IDS,
  initialState, startJob, fixedR, variantR, currentOf, tray, fullScale, live, drift, FLOW, readI, rangeOfR, reading, readings, meanR, note, levels,
  evidence, phase, RIGHT_GUESS, rightAnswer, guessOptions, answerOptions, options, hidesR, advance, choose, trial, canSwitch, finishTrial,
  knobLocked, traySealed, setVoltage, clip, swapClips, moveMeter, setOhm, tearPaper, hasVariant, nextVariant,
  num, amps, ohms, division, partName, say, against, aside, sanitize,
} from "./model.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);
const VOLTS = Array.from({ length: U_MAX / U_STEP + 1 }, (_, i) => i * U_STEP);
const at = (job, more = {}) => Object.assign(startJob({ ...initialState(), ...(more.pair && { pair: more.pair }), ...(more.order && { order: more.order }), ...(more.box && { box: more.box }) }, job), more);
/** Turn the knob and let go, as the learner does. */
const turn = (s, u) => { setVoltage(s, u); const n = note(s); return { n, ...advance(s) }; };
const put = (s, p, r = 0) => { clip(s, p, r); note(s); return advance(s); };
const parse = t => Number(t.replace(/\./g, "").replace(",", ".").replace("−", "-"));

// ---------- the science ----------
test("I = U / R across the whole range of the controls", () => {
  for (const U of VOLTS) for (let R = 5; R <= 50; R++) {
    near(ohmCurrent(U, R), U / R);
    near(ohmCurrent(U, R) * R, U);
  }
  near(ohmCurrent(6, 10), 0.6);
});

test("current is proportional to U and inversely proportional to R", () => {
  near(ohmCurrent(12, 20), 3 * ohmCurrent(4, 20));
  near(ohmCurrent(4, 40), ohmCurrent(4, 20) / 2);
});

test("P = U·I = U²/R = I²R", () => {
  for (const [U, R] of [[6, 10], [12, 5], [0, 30], [7.5, 47]]) {
    const I = ohmCurrent(U, R);
    near(power(U, I), U * I);
    near(power(U, I), U ** 2 / R);
    near(power(U, I), I ** 2 * R);
  }
  near(power(6, ohmCurrent(6, 10)), 3.6);
});

test("charges drift at a speed proportional to the current, and stop at U = 0", () => {
  near(drift(ohmCurrent(6, 40), 0.6), 3 * drift(ohmCurrent(2, 40), 0.6));
  near(drift(0.6, 0.6), FLOW);
  assert.equal(drift(0, 0.6), 0);
  near(drift(-0.2, 0.6), drift(0.2, 0.6)); // the direction is drawn by the path, the speed has no sign
});

test("R of a resistor is the same at every voltage and either way round", () => {
  const s = at(0);
  for (const { p, r } of [{ p: "r1", r: 0 }, { p: "r24", r: 0 }, ...OHMS.map(r => ({ p: "res", r }))]) for (const u of VOLTS) if (u) {
    near(u / currentOf(s, p, u, r), fixedR(s, p, r));
    near(currentOf(s, p, -u, r), -currentOf(s, p, u, r));
  }
});

test("the lamp: passes its rated point, monotone, its resistance grows with U and is many times lower when cold", () => {
  near(lampCurrent(LAMP.U), LAMP.I, 1e-9);
  near(lampTemp(LAMP.U), LAMP.T, 1e-9);
  assert.equal(lampCurrent(0), 0);
  assert.equal(lampTemp(0), LAMP.T0);
  let last = { I: 0, R: lampR(LAMP.T0), T: LAMP.T0 };
  for (let u = 0.05; u <= U_MAX + 1e-9; u += 0.05) {
    const I = lampCurrent(u), T = lampTemp(u);
    assert.ok(I > last.I && u / I > last.R && T > last.T, `at ${u} V`);
    near(u * I, (LAMP.U * LAMP.I * (T ** 4 - LAMP.T0 ** 4)) / (LAMP.T ** 4 - LAMP.T0 ** 4), 1e-6); // power in = radiation out
    last = { I, R: u / I, T };
  }
  const ratio = lampR(LAMP.T) / lampR(LAMP.T0);
  assert.ok(ratio > 8 && ratio < 16, `hot/cold = ${ratio}`);
  near(lampCurrent(-6), -lampCurrent(6));
  // close to the well-known rule of thumb I ∝ U^0.55 where the lamp glows
  const n = Math.log(lampCurrent(12) / lampCurrent(6)) / Math.log(2);
  assert.ok(n > 0.5 && n < 0.6, `exponent ${n}`);
  // so doubling U gives more current, but less than double
  assert.ok(lampCurrent(12) > lampCurrent(6) && lampCurrent(12) < 2 * lampCurrent(6));
});

test("the LED lets current through one way only and is not ohmic", () => {
  for (const u of VOLTS) assert.equal(ledCurrent(-u), 0);
  assert.equal(ledCurrent(LED.U0), 0);
  near(ledCurrent(12), 0.02);
  assert.ok(12 / ledCurrent(12) < 6 / ledCurrent(6));
});

// ---------- one state behind the needle, the dot and the numbers ----------
const everyPart = visit => {
  for (let job = 0; job < JOBS.length; job++) for (const v of [1, 2, 3, 4]) {
    const s = at(job, { pair: v, order: v, box: v });
    if (job === 4) s.on = true;
    for (const R of job ? [100] : OHMS) {
      s.ohm = R;
      for (const { p, r } of tray(s)) { s.part = p; if (p === "wire") s.wire = r; for (const flip of [false, true]) for (const u of VOLTS) { s.flip = flip; s.voltage = u; visit(s, p, r); } }
    }
    if (![0, 3, 4, 5].includes(job)) break;
  }
};
test("needle, plotted point, table and printed numbers agree for every part, voltage and direction", () => {
  everyPart((s, p, r) => {
    const q = live(s), full = fullScale(s);
    assert.equal(q.open, false);
    near(Math.abs(q.u), s.voltage);
    assert.equal(q.i, currentOf(s, p, q.u, r));
    near(q.P, q.u * q.i);
    assert.ok(q.P >= 0);
    if (s.job !== 4) assert.ok(Math.abs(q.i) <= full + 1e-12, `${p} ${r} at ${s.voltage} V is off the scale ${full}`);
    s.notes = [];
    const n = note(s), d = reading(s, n);
    assert.equal(d.i, q.i);
    assert.equal(d.read, readI(s, q.i));
    assert.equal(note(s), null, "the same point is not marked twice");
    // the printed current is the model's, rounded in its last printed digit only
    const a = amps(Math.abs(q.i), full), scale = a.unit === "mA" ? 1000 : 1;
    assert.ok(Math.abs(parse(a.value) / scale - Math.abs(q.i)) <= 0.5 * 10 ** -(a.unit === "mA" ? 1 : 3) / (a.unit === "mA" ? 1000 : 1) + 1e-12);
    if (a.eq === "=") near(parse(a.value) / scale, Math.abs(q.i), 1e-6);
    const R = fixedR(s, p, r);
    if (R && s.voltage) near(q.R, R);
  });
});

test("units: A and mA, Ω and kΩ", () => {
  assert.equal(amps(0.2).text, "0,2 A");
  assert.equal(amps(0.0255319, 0.03).text, "25,5 mA");
  assert.equal(amps(0.0255319, 0.03).eq, "≈");
  assert.equal(amps(0.012, 0.012).text, "12 mA");
  assert.equal(amps(0.0054545, 0.006).text, "5,45 mA");
  assert.equal(ohms(2200).text, "2,2 kΩ");
  assert.equal(ohms(1000).text, "1 kΩ");
  assert.equal(ohms(470).text, "470 Ω");
  assert.equal(ohms(null).text, "–");
  assert.equal(division(4, 0.2), "4 V : 0,2 A = 20 Ω");
  assert.equal(division(6, lampCurrent(6), 0.8), "6 V : 0,344 A ≈ 17,4 Ω");
  assert.equal(num(-0.001), "0");
  assert.equal(num(-2.5), "−2,5");
});

test("swapping the clips reverses U and I across the part; without a closed circuit there is no current", () => {
  const s = at(1);
  near(live(s).i, 0.2);
  swapClips(s);
  near(live(s).u, -4); near(live(s).i, -0.2); near(live(s).R, 20);
  assert.equal(live(s, true).i, 0);
  clip(s, "none");
  assert.equal(live(s).i, 0);
  assert.equal(note(s), null);
  const led = at(0); clip(led, "led"); setVoltage(led, 12);
  near(live(led).i, 0.02); swapClips(led); assert.equal(live(led).i, 0);
});

test("the ammeter reads the same before and after the part, and zero volts gives zero current", () => {
  for (const u of VOLTS) {
    const s = at(2); setVoltage(s, u);
    const before = live(s).i; moveMeter(s, "after");
    assert.equal(live(s).i, before);
  }
  everyPart(s => { if (!s.voltage) { assert.equal(Math.abs(live(s).i), 0); assert.match(aside(s), /U = 0 thì I = 0/); } });
});

// ---------- the jobs: when each is done, and when not ----------
test("a fresh bench: job 1, 4 V, one point, nothing achieved", () => {
  const s = initialState();
  assert.deepEqual([s.job, s.part, s.voltage, s.guess, s.seen, s.solved], [1, "r1", 4, "none", false, false]);
  assert.deepEqual(s.notes, [{ p: "r1", u: 4, r: 0 }]);
  assert.deepEqual(advance(s), { seen: false, hit: false, solved: false });
  for (let job = 0; job < JOBS.length; job++) { const j = at(job); assert.equal(j.solved, false); assert.equal(advance(j).seen, false); assert.equal(phase(j) === "done", false); }
});

test("job 1: double the voltage, double the current; R stays", () => {
  const s = at(1);
  assert.equal(phase(s), "guess");
  assert.equal(choose(s, "nonsense"), null);
  choose(s, "double");
  assert.equal(phase(s), "do");
  assert.equal(turn(s, 7.5).seen, false);
  assert.deepEqual(turn(s, 8), { n: { p: "r1", u: 8, r: 0 }, seen: true, hit: true, solved: false });
  near(currentOf(s, "r1", 8, 0), 2 * currentOf(s, "r1", 4, 0));
  assert.ok(hidesR(s));
  assert.equal(choose(s, "double").correct, false);
  assert.equal(s.solved, false);
  assert.match(say(s).text, /4 V : 0,2 A = 20 Ω; 8 V : 0,4 A = 20 Ω/);
  assert.equal(choose(s, "same").solved, true);
  assert.deepEqual([s.won, hidesR(s), phase(s)], [[1], false, "done"]);
  // without a guess there is no correct guess, and after the evidence it is too late to make one
  const t = at(1); assert.equal(turn(t, 8).hit, false); choose(t, "same"); assert.equal(t.guess, "none");
  const w = at(1); choose(w, "half"); assert.equal(turn(w, 8).hit, false); assert.match(say(w).text, /^Khác với em đoán/);
});

test("job 2: moving the ammeter shows that no current is used up", () => {
  const s = at(2);
  assert.equal(s.side, "before");
  choose(s, "same"); moveMeter(s, "after");
  assert.deepEqual(advance(s), { seen: true, hit: true, solved: true });
  const w = at(2); choose(w, "less"); moveMeter(w, "after"); assert.deepEqual(advance(w), { seen: true, hit: false, solved: true });
  // no guess: the right answer is still asked for
  const t = at(2); moveMeter(t, "after"); assert.deepEqual(advance(t), { seen: true, hit: false, solved: false });
  assert.equal(choose(t, "less").solved, false); assert.equal(choose(t, "same").solved, true);
  // without a current nothing is shown and nothing is asked
  const z = at(2); choose(z, "same"); setVoltage(z, 0); moveMeter(z, "after"); assert.equal(advance(z).seen, false); assert.deepEqual(options(z), []);
});

test("job 3: the steeper line is the SMALLER resistance, for every pair", () => {
  for (let pair = 1; pair <= PAIRS.length; pair++) {
    const s = at(3, { pair }), [Ra, Rb] = PAIRS[pair - 1];
    assert.equal(turn(s, 3).seen, false);
    put(s, "b");
    assert.equal(evidence(s), false);
    turn(s, 0); assert.equal(evidence(s), false, "a point at 0 V does not count");
    assert.equal(turn(s, 9).seen, true);
    const big = Ra > Rb ? "a" : "b", small = Ra > Rb ? "b" : "a";
    assert.ok(currentOf(s, small, 6, 0) > currentOf(s, big, 6, 0)); // steeper
    assert.match(say(s).text, new RegExp(`Đường ${small.toUpperCase()} dốc hơn đường ${big.toUpperCase()}`));
    assert.equal(choose(s, "equal").correct, false);
    assert.equal(choose(s, small).correct, false);
    assert.match(say(s).text, new RegExp(`Đường ${small.toUpperCase()} dốc hơn`));
    assert.equal(choose(s, big).solved, true);
  }
});

test("job 4: every order has exactly one right setting, and the wire burns only above its stated limit", () => {
  ORDERS.forEach((o, k) => {
    const rights = [];
    for (const wire of o.wires) for (const u of o.U ? [o.U] : VOLTS) {
      const s = at(4, { order: k + 1 });
      put(s, "wire", wire); setVoltage(s, u);
      assert.equal(s.voltage, u);
      assert.equal(canSwitch(s), true);
      const t = finishTrial(s);
      near(t.I, u / wire);
      assert.equal(t.outcome === "burnt", t.I > o.limit + 1e-9);
      assert.equal(s.burnt, t.outcome === "burnt");
      assert.equal(s.solved, t.outcome === "right");
      if (t.outcome === "right") { rights.push([wire, u]); near(t.I, o.I); assert.ok(live(s).i > 0); }
      else { assert.equal(live(s).i, 0, "switched off after a failed try"); assert.equal(s.won.length, 0); }
      if (t.outcome === "hot") assert.ok(t.I > o.I); if (t.outcome === "cold") assert.ok(t.I < o.I);
      assert.equal(s.notes.length, 1);
      if (s.burnt) { assert.equal(canSwitch(s), false); assert.equal(clip(s, "wire", wire), true, "a fresh wire"); assert.equal(canSwitch(s), true); }
    }
    assert.equal(rights.length, 1, `order ${k + 1}: ${JSON.stringify(rights)}`);
  });
  // both a try that is too weak and one that burns exist in every order: there is something to learn from
  for (const o of ORDERS) { const I = o.U ? o.wires.map(R => o.U / R) : VOLTS.map(u => u / o.R); assert.ok(Math.min(...I) < o.I && Math.max(...I) > o.limit); }
  const s = at(4); assert.equal(knobLocked(s), true); assert.equal(setVoltage(s, 3), false); assert.equal(canSwitch(s), false);
});

test("job 5: the reading error, and the true R inside every interval", () => {
  BOXES.forEach((b, k) => {
    assert.ok(b.offer.includes(b.R) && new Set(b.offer).size === 4);
    const s = at(5, { box: k + 1 });
    let width = Infinity, lastRead = 0;
    for (const u of VOLTS.slice(1)) {
      const i = u / b.R, read = readI(s, i);
      assert.ok(Math.abs(read - i) <= COARSE / 2 + 1e-12);
      const [lo, hi] = rangeOfR(u, read);
      assert.ok(lo <= b.R + 1e-9 && b.R <= hi + 1e-9, `${b.R} Ω at ${u} V: ${lo}–${hi}`);
      const rel = (hi - lo) / (u / read);
      if (read > lastRead) { assert.ok(rel < width); width = rel; lastRead = read; }
    }
    // at 12 V the four offers give four different readings, so the box can always be told
    assert.equal(new Set(b.offer.map(R => readI(s, 12 / R).toFixed(2))).size, 4);
    choose(s, "high");
    assert.equal(turn(s, 2).seen, false); assert.equal(turn(s, 7).seen, false); assert.equal(turn(s, 12).seen, true);
    near(meanR(s), readings(s).reduce((a, q) => a + q.R, 0) / 3);
    for (const R of b.offer) if (R !== b.R) { assert.equal(choose(s, String(R)).correct, false); assert.match(say(s).text, /kim phải chỉ/); }
    assert.deepEqual(choose(s, String(b.R)), { kind: "answer", correct: true, solved: true, hit: true });
    assert.equal(levels(s, "box"), NEED.box);
  });
});

test("job 6: the lamp's current less than doubles, its U : I grows", () => {
  const s = at(6);
  choose(s, "double");
  assert.deepEqual(turn(s, 12), { n: { p: "lamp", u: 12, r: 0 }, seen: true, hit: false, solved: false });
  assert.match(say(s).text, /chỉ gấp 1,45 lần/);
  assert.equal(choose(s, "same").solved, false);
  assert.equal(choose(s, "up").solved, true);
  const r = at(6); put(r, "r24"); turn(r, 12); assert.equal(r.seen, false, "the resistor does not answer the question about the lamp");
  const t = at(6); choose(t, "less"); assert.equal(turn(t, 12).hit, true);
});

test("guesses and answers: the right one is on offer and unique labels", () => {
  for (const job of [1, 2, 5, 6]) assert.ok(guessOptions(at(job)).some(o => o.value === RIGHT_GUESS[job]));
  for (const job of [1, 2, 3, 5, 6]) for (const v of [1, 2, 3, 4]) { const s = at(job, { pair: v, box: v }); assert.ok(answerOptions(s).some(o => o.value === rightAnswer(s))); assert.equal(new Set(answerOptions(s).map(o => o.label)).size, answerOptions(s).length); }
});

// ---------- words against the model ----------
const pickOne = (rand, list) => list[Math.floor(rand() * list.length)];
function randomAct(s, rand) {
  const u = rand() < 0.3 && JOBS[s.job].to ? pickOne(rand, [JOBS[s.job].from, JOBS[s.job].to]) : pickOne(rand, VOLTS), t = pickOne(rand, tray(s));
  switch (Math.floor(rand() * 13)) {
    case 0: if (rand() < 0.35) startJob(s, Math.floor(rand() * JOBS.length)); break;
    case 1: case 2: case 3: turn(s, u); break;
    case 4: case 5: put(s, t.p, t.r); break;
    case 6: swapClips(s); note(s); advance(s); break;
    case 7: moveMeter(s, pickOne(rand, ["before", "after"])); advance(s); break;
    case 8: case 9: { const o = options(s); if (o.length) choose(s, pickOne(rand, o).value); advance(s); break; }
    case 10: if (canSwitch(s)) finishTrial(s); break;
    case 11: if (rand() < 0.3) tearPaper(s); else if (rand() < 0.4) clip(s, "none"); else if (!s.job) { setOhm(s, pickOne(rand, OHMS)); note(s); } break;
    default: if (hasVariant(s) && rand() < 0.3) nextVariant(s); else s.curve = !s.curve;
  }
}
const seeded = n => () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; };

test("fuzz: 6000 reachable benches never break the model, and every sentence on the sheet is true", () => {
  const rand = seeded(20260731);
  const seenPhases = new Set();
  let s = initialState();
  for (let k = 0; k < 6000; k++) {
    randomAct(s, rand);
    const q = live(s), text = say(s).text, full = fullScale(s), job = s.job;
    for (const v of [q.u, q.i, q.P, full, drift(q.i, full)]) assert.ok(Number.isFinite(v), JSON.stringify(s));
    near(q.P, q.u * q.i);
    assert.ok(text.length > 20 && text.length <= 175, `${text.length}: ${text}`);
    assert.doesNotMatch(text, /NaN|undefined|null|Infinity|–/);
    assert.ok(["ask", "do", "good", "warn"].includes(say(s).tone));
    seenPhases.add(`${job}${phase(s)}`);
    // every "a V : b A = c Ω" on the sheet is a true division, with = only when it is exact as printed
    for (const [, U, I, unit, sign, R, ru] of text.matchAll(/([\d.,]+) V : ([\d.,]+) (A|mA) ([=≈]) ([\d.,]+) (Ω|kΩ)/g)) {
      const quotient = parse(U) / (parse(I) / (unit === "mA" ? 1000 : 1)), shown = parse(R) * (ru === "kΩ" ? 1000 : 1);
      near(quotient, shown, sign === "=" ? 1e-9 : 0.06);
    }
    for (const [, U, R, sign, I] of text.matchAll(/([\d.,]+) V : ([\d.,]+) Ω ([=≈]) ([\d.,]+) A/g)) near(parse(U) / parse(R), parse(I), sign === "=" ? 1e-9 : 0.02);
    if (job === 4) {
      const t = trial(s);
      const smaller = text.match(/Dòng ([\d.,]+) A nhỏ hơn ([\d.,]+) A/), larger = text.match(/Dòng ([\d.,]+) A lớn hơn ([\d.,]+) A/), over = text.match(/([\d.,]+) A, quá mức ([\d.,]+) A/);
      if (smaller) assert.ok(parse(smaller[1]) < parse(smaller[2]) && t.outcome === "cold", text);
      if (larger) assert.ok(parse(larger[1]) > parse(larger[2]) && t.outcome === "hot", text);
      if (over) assert.ok(parse(over[1]) > parse(over[2]) && t.outcome === "burnt", text);
      if (phase(s) === "done") assert.equal(t.outcome, "right");
      if (s.burnt) assert.equal(q.i, 0);
    }
    if (job === 5 && s.seen && !s.solved && s.answer !== "none") {
      const m = text.match(/ở ([\d.,]+) V kim phải chỉ ([\d.,]+) A, còn em đọc được ([\d.,]+) A/);
      if (m) { assert.notEqual(m[2], m[3], text); assert.ok(readings(s).some(d => Math.abs(d.u) === parse(m[1]) && Math.abs(Math.abs(d.read) - parse(m[3])) < 1e-9)); }
      else assert.match(text, /cũng khớp/);
    }
    if (!job && s.voltage && s.part !== "none" && s.part !== "led") assert.ok(text.includes(ohms(Math.abs(q.R)).text), text);
    if (/Đảo chiều, I vẫn lớn như cũ/.test(aside(s))) near(currentOf(s, s.part, -q.u, variantR(s)), -q.i);
    if (aside(s) === "LED chặn chiều này") assert.equal(q.i, 0);
    if (hidesR(s)) assert.ok(!partName(s).includes("Ω"), "a hidden value is not given away by the label");
    for (const t of tray(s)) assert.ok(partName(s, t.p, t.r).length < 24);
    assert.ok(s.notes.length <= 200 && new Set(s.notes.map(n => `${n.p}/${n.u}/${n.r}`)).size === s.notes.length);
    // what a learner reached survives a trip through the host unchanged
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s, JSON.stringify(s));
  }
  for (const want of ["1guess", "1do", "1answer", "1done", "2guess", "2do", "2done", "3do", "3answer", "3done", "4do", "4done", "5guess", "5do", "5answer", "5done", "6guess", "6do", "6answer", "6done", "0do"]) assert.ok(seenPhases.has(want), `never reached ${want}`);
});

test("against(): a wrong value is only called impossible when a reading rules it out", () => {
  const s = at(5); turn(s, 1); turn(s, 1.5);
  s.notes = [{ p: "box", u: 0.5, r: 0 }];
  assert.match(against(s, 56), /cũng khớp/); // 0,5 V reads 0,01 A for both 47 Ω and 56 Ω
  s.notes.push({ p: "box", u: 12, r: 0 });
  assert.match(against(s, 56), /ở 12 V kim phải chỉ 0,21 A, còn em đọc được 0,26 A/);
});

// ---------- state from outside ----------
test("forged state is cut down to a bench a learner could have reached", () => {
  const base = initialState();
  for (const junk of [null, 5, "x", [], {}]) assert.deepEqual(sanitize(junk), base);
  const s = sanitize({
    job: 99, part: "toString", voltage: -7, flip: "yes", side: "middle", guess: "less", answer: "same", seen: 1, solved: "true", on: true, burnt: true, last: "burnt",
    pair: 1e9, order: -3, box: 2.5, ohm: 33, wire: 7, curve: 1, won: ["1", 7, 0, 3, 3, 2.5], notes: [{ p: "r1", u: 5.3 }, { p: "lamp", u: 6, r: 0 }, null, 4, { p: "r1", u: 99, r: 0 }, { p: "r1", u: NaN }, { p: "r1", u: 6, r: "x", evil: 1 }], _won: {}, evil: 1,
  });
  assert.deepEqual(Object.keys(s).sort(), Object.keys(base).sort());
  assert.deepEqual([s.job, s.part, s.voltage, s.flip, s.side, s.guess, s.answer, s.seen, s.solved, s.on, s.burnt, s.last], [1, "r1", 0, false, "after", "none", "none", false, false, false, false, "none"]);
  assert.deepEqual([s.pair, s.order, s.box, s.ohm, s.wire, s.curve, s.won], [1, 1, 1, 100, 15, false, [3]]);
  assert.deepEqual(s.notes, [{ p: "r1", u: 6, r: 0 }]);
  // a hatched nest needs the right current, a burnt wire a current above the limit
  assert.equal(sanitize({ job: 4, part: "wire", wire: 20, solved: true }).solved, false);
  assert.equal(sanitize({ job: 4, part: "wire", wire: 30, solved: true }).solved, true);
  assert.equal(sanitize({ job: 4, part: "wire", wire: 60, last: "burnt" }).last, "none");
  assert.equal(sanitize({ job: 4, voltage: 3 }).voltage, 12, "the given voltage of the order cannot be changed");
  assert.equal(sanitize({ job: 2, part: "led" }).part, "r1");
  // fuzz with junk: always something that can be drawn, and stable
  const rand = seeded(7), junk = [null, NaN, Infinity, -1, 0, 2, 3.5, 1e12, "a", "wire", "box", "same", "double", true, false, [], {}, [{ p: "wire", u: 12, r: 15 }], [{ p: "res", u: -3, r: 220 }]];
  for (let k = 0; k < 3000; k++) {
    const q = { job: Math.floor(rand() * 8) };
    for (const key of Object.keys(base)) if (rand() < 0.5) q[key] = pickOne(rand, junk);
    const t = sanitize(q);
    assert.ok(Number.isFinite(live(t).i) && Number.isFinite(fullScale(t)) && say(t).text && PART_IDS.includes(t.part) && Array.isArray(options(t)));
    if (t.solved && t.job === 4) assert.equal(trial(t).outcome, "right");
    assert.deepEqual(sanitize(t), t);
  }
});

test("a sealed nest: once the eggs have hatched neither the knob nor the tray changes anything", () => {
  const s = at(4, { order: 2 }); setVoltage(s, 8); finishTrial(s);
  assert.equal(s.solved, true);
  assert.equal(setVoltage(s, 12), false); assert.equal(clip(s, "none"), false); assert.equal(traySealed(s), true);
  nextVariant(s); assert.deepEqual([s.order, s.solved, s.part], [3, false, "none"]);
});
