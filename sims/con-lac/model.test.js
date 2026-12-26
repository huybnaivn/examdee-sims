import test from "node:test";
import assert from "node:assert/strict";
import {
  DEG, WORLDS, G, MYSTERY, ANGLE, LENGTH, MASSES, NUT, COUNTS, GUESSES, JOBS, JOB_IDS, CLOCKS, CLOCK_OK, CLOCK_LENGTH, DAY, THREAD_LIMIT, THUMB,
  initialState, pendulum, step, release, smallAnglePeriod, exactPeriod, energy, tension, startJob, choose, locked, canChange, angleRange,
  gravityOf, rig, newRun, stepRun, meanPeriod, breakingAngle, judgeTiming, watchReading, truePeriod, gFrom, gEstimate, bestTiming, clockLength, dayError,
  question, rightGuess, outcome, timingWords, timingOutcome, clockOutcome, planetOutcome, sanitize, fx, snap, periodText,
} from "./model.js";

const DT = 1 / 120;
const run = (b, seconds, dt = DT) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) step(b, dt);
  return b;
};
const setUp = (job, more = {}, guess = "a") => Object.assign(startJob(initialState(), job), { guess }, more);
const finish = (s, max = 400) => {
  const r = newRun(s);
  for (let i = 0; i < max / DT && !stepRun(r, DT); i++);
  assert.ok(r.done, `${s.job} run never finished`);
  return r;
};
const range = r => Array.from({ length: Math.round((r.max - r.min) / r.step) + 1 }, (_, i) => snap(r.min + i * r.step, r));
const clean = text => {
  assert.equal(typeof text, "string");
  assert.ok(text.length > 8 && !/NaN|undefined|Infinity|null|\d\.\d{1,2}\b(?!\d)/.test(text), text);
  return text;
};

// ---------- the motion ----------
test("measured period matches 2π√(l/g) at small angles", () => {
  for (const [length, gravity] of [[1, 9.81], [0.5, 9.81], [2, 1.62], [0.1, 24.79]]) {
    const b = release(pendulum({ length, gravity }), 0.05);
    run(b, 4 * smallAnglePeriod(b));
    assert.ok(Math.abs(b.measuredPeriod - smallAnglePeriod(b)) / smallAnglePeriod(b) < 0.005);
  }
});

test("period does not depend on mass, and grows with amplitude", () => {
  const light = run(release(pendulum({ mass: 0.2 }), 0.3), 10);
  const heavy = run(release(pendulum({ mass: 5 }), 0.3), 10);
  assert.equal(light.measuredPeriod, heavy.measuredPeriod);
  assert.equal(light.angle, heavy.angle); // the whole motion is the same, not only the period
  const wide = run(release(pendulum(), 1.4), 10);
  assert.ok(wide.measuredPeriod > light.measuredPeriod * 1.05);
});

test("energy is conserved without air and lost with it, faster by the light bob", () => {
  for (const [length, gravity, angle] of [[1, G, 1], [0.1, 24.79, 80 * DEG], [1.2, 1.62, 80 * DEG], [0.25, G, 0.1]]) {
    const b = release(pendulum({ length, gravity }), angle);
    const before = energy(b).total;
    run(b, 60);
    assert.ok(Math.abs(energy(b).total - before) / before < 1e-4);
  }
  const left = mass => { const b = release(pendulum({ mass, air: true }), 0.5); const e = energy(b).total; run(b, 20); return energy(b).total / e; };
  assert.ok(left(0.05) < left(0.4) && left(0.4) < 1);
  assert.ok(left(0.05) < 0.6 && left(0.8) > 0.9);
});

test("the integrator gives the exact elliptic period within 0,1 % at every amplitude, length and world", () => {
  assert.ok(Math.abs(exactPeriod(1, G, 1e-6) / (2 * Math.PI * Math.sqrt(1 / G)) - 1) < 1e-9);
  // series check, independent of the AGM: 1 + θ²/16 + 11θ⁴/3072 + 173θ⁶/737280
  for (const a of [0.1, 0.3, 0.6]) assert.ok(Math.abs(exactPeriod(1, G, a) / exactPeriod(1, G, 0) - (1 + a ** 2 / 16 + (11 * a ** 4) / 3072 + (173 * a ** 6) / 737280)) < 2e-6);
  assert.ok(Math.abs(exactPeriod(1, G, Math.PI / 2) / exactPeriod(1, G, 0) - 1.18034) < 1e-5); // known value at 90°
  for (const { g } of Object.values(WORLDS)) for (const length of [0.1, 0.25, 0.6, 1.2]) for (const deg of [5, 20, 45, 60, 80]) {
    const b = release(pendulum({ length, gravity: g }), -deg * DEG);
    const T = exactPeriod(length, g, deg * DEG);
    run(b, 5.2 * T);
    assert.equal(b.marks.length, 5);
    assert.ok(Math.abs(b.marks[0] / T - 1) < 1e-3 && Math.abs(b.marks[4] / 5 / T - 1) < 1e-3, `${g} ${length} ${deg}`);
    assert.ok(Math.abs(b.halves[0] / T - 0.5) < 1e-3); // the far side is only half a swing
  }
});

test("a string stays taut at every angle offered, and pulls hardest at the bottom", () => {
  for (const deg of [5, 30, 57, 80]) {
    const b = release(pendulum({ mass: 0.4 }), deg * DEG);
    const P = 0.4 * G;
    assert.ok(Math.abs(tension(b) - P * Math.cos(deg * DEG)) < 1e-9); // at the end: less than the weight
    let [max, at, min] = [0, 9, 99];
    for (let i = 0; i < 600; i++) { step(b, DT); const f = tension(b); if (f > max) [max, at] = [f, b.angle]; min = Math.min(min, f); }
    assert.ok(min > 0);
    assert.ok(Math.abs(at) < 0.06, "the largest pull is at the lowest point");
    assert.ok(Math.abs(max / (P * (3 - 2 * Math.cos(deg * DEG))) - 1) < 3e-3);
  }
  assert.ok(ANGLE.max < 90);
});

// ---------- each job, met and not met ----------
test("job 1: the heavy bob keeps the beat; equal bobs prove nothing", () => {
  for (const massA of MASSES) for (const massB of MASSES) for (const angleA of [5, 30, 40]) {
    const s = setUp("mass", { massA, massB, angleA });
    const r = finish(s);
    assert.equal(meanPeriod(r, 0), meanPeriod(r, 1));
    const o = outcome(s, r);
    clean(o.text);
    assert.equal(o.met, massA !== massB);
  }
  // with air the light one dies out faster but is no quicker; both still print the same words
  for (const [massA, massB] of [[0.05, 0.8], [0.8, 0.05]]) {
    const s = setUp("mass", { massA, massB, angleA: 40, air: true });
    const r = finish(s);
    assert.ok(Math.abs(meanPeriod(r, 0) / meanPeriod(r, 1) - 1) < 0.01);
    assert.match(outcome(s, r).text, massA < massB ? /quả A nhẹ hơn/ : /quả B nhẹ hơn/);
    const [a, b] = r.bodies.map(x => energy(x).total / (x.mass * G * x.length * (1 - Math.cos(x.start))));
    assert.ok(massA < massB ? a < b : b < a);
  }
});

test("job 2: hardly later at 20°, clearly later from 60°; finished only after both", () => {
  const at = angleB => { const s = setUp("amp", { angleB }); return [s, finish(s)]; };
  const seen = {};
  assert.equal(outcome(...at(20), seen).met, false);
  assert.equal(outcome(...at(40), seen).met, false);
  assert.equal(outcome(...at(60), seen).met, true);
  assert.equal(outcome(...at(70), {}).met, false);
  for (const angleB of range(angleRange(setUp("amp"), "angleB"))) for (const before of [{}, { near: true }, { far: true }]) {
    const [s, r] = at(angleB);
    const ratio = meanPeriod(r, 1) / meanPeriod(r, 0);
    const { text } = outcome(s, r, { ...before });
    clean(text);
    assert.ok(ratio > 1 && !/trễ (hẳn )?0,00 s|\(0,0%\)/.test(text), text); // "later" must be visible in the number
    if (/gần như cùng nhịp/.test(text)) assert.ok(ratio < 1.012);
    if (/trễ hẳn/.test(text)) assert.ok(ratio > 1.07);
  }
  // the question itself: twice the angle is twice the arc, and the right answer is "nearly the same"
  const s = setUp("amp");
  assert.equal(s.angleB, 2 * s.angleA);
  assert.equal(rightGuess(s), "c");
});

test("job 3: twice the period needs four times the string", () => {
  for (const lenB of range(LENGTH)) for (const angleA of [5, 30]) {
    const s = setUp("length", { lenB, angleA });
    const r = finish(s);
    const k = meanPeriod(r, 1) / meanPeriod(r, 0);
    assert.ok(Math.abs(k - Math.sqrt(lenB / 0.25)) < 2e-3);
    const o = outcome(s, r);
    clean(o.text);
    assert.equal(o.met, lenB >= 0.98 && lenB <= 1.02, `${lenB}`);
    if (/chưa đủ/.test(o.text)) assert.ok(lenB > 0.25 && lenB < 1);
    if (/quá mức/.test(o.text)) assert.ok(lenB > 1);
    if (/lắc nhanh hơn/.test(o.text)) assert.ok(lenB < 0.25);
    if (!o.met) assert.ok(!/chậm gấp 2:/.test(o.text), o.text);
  }
  assert.ok(Math.abs(2 * Math.PI * Math.sqrt(0.25 / G) - 1) < 0.01); // "A takes 1 second"
  const s = startJob(initialState(), "length");
  for (const [letter, lenB] of [["a", 0.5], ["b", 0.75], ["c", 1]]) { choose(s, letter); assert.equal(s.lenB, lenB); }
});

test("job 4: the stopwatch knows a half swing, a miscount and a slip from a real count", () => {
  const T = 1.68;
  assert.deepEqual(judgeTiming(1.02 * T, 1, T), { ok: true, kind: "ok", swings: 1 });
  assert.equal(judgeTiming(0.5 * T, 1, T).kind, "half");
  assert.equal(judgeTiming(0.1 * T, 1, T).kind, "short");
  assert.equal(judgeTiming(1.5 * T, 1, T).kind, "offbeat");
  assert.equal(judgeTiming(2 * T, 1, T).kind, "miscount");
  assert.equal(judgeTiming(10.1 * T, 10, T).ok, true);
  assert.equal(judgeTiming(5.05 * T, 10, T).kind, "half");
  assert.deepEqual(judgeTiming(9 * T, 10, T), { ok: false, kind: "miscount", swings: 9 });
  assert.match(timingWords(judgeTiming(9 * T, 10, T), 10), /“không”/);
  for (const count of COUNTS) for (let t = 0.005; t < 16 * T; t += 0.02) {
    const j = judgeTiming(t, count, T);
    if (j.ok) assert.ok(Math.abs(t / count / T - 1) <= 0.251 / count + 1e-9);
    else { assert.ok(!new RegExp(`sau ${count} dao`).test(clean(timingWords(j, count)))); }
  }
});

test("job 4: finished after two single timings and one of ten; the words fit the learner's numbers", () => {
  const s = setUp("timing");
  const T = truePeriod(s);
  assert.equal(timingOutcome(s, [T]).met, false);
  assert.equal(timingOutcome(s, [T + 0.1, T - 0.05]).met, false);
  s.time10 = 10 * T + 0.1;
  assert.equal(timingOutcome(s, [T]).met, false);
  assert.equal(timingOutcome(s, [T + 0.1, T - 0.05]).met, true);
  assert.match(timingOutcome(s, [T + 0.1, T - 0.05]).text, /chia cho 10/);
  assert.match(timingOutcome(s, [T, T]).text, /nhờ may/); // lucky singles must not be called worse
  s.time10 = 0;
  assert.match(timingOutcome(s, [T, T]).text, /trùng nhau/);
  // every number printed can be recomputed from the readings and the printed period
  for (const lenA of [0.1, 0.33, 0.7, 1]) for (const slip of [-0.12, -0.03, 0.04, 0.1]) {
    const q = setUp("timing", { lenA });
    const reading = watchReading(truePeriod(q) + slip);
    if (!judgeTiming(reading, 1, truePeriod(q)).ok) continue;
    q.time10 = watchReading(10 * truePeriod(q) + slip);
    const [real, e1, e10] = clean(timingOutcome(q, [reading, reading]).text).match(/\d+,\d{3}/g).map(x => Number(x.replace(",", ".")));
    assert.ok(Math.abs(Math.abs(reading - real) - e1) < 1.1e-3 && Math.abs(Math.abs(q.time10 / 10 - real) - e10) < 1.1e-3);
  }
});

test("job 5: ΔT/T = Δl/2l, and 86 400 s turn millimetres into minutes", () => {
  assert.ok(Math.abs(2 * Math.PI * Math.sqrt(CLOCK_LENGTH / G) - 2) < 1e-12);
  assert.ok(Math.abs(dayError(CLOCK_LENGTH)) < 1e-9);
  for (const dl of [-0.004, -0.001, 0.001, 0.004]) {
    const linear = (-DAY * dl) / (2 * CLOCK_LENGTH);
    assert.ok(Math.abs(dayError(CLOCK_LENGTH + dl) / linear - 1) < 0.005);
  }
  assert.ok(Math.abs(dayError(CLOCK_LENGTH - 0.001) - 43.5) < 0.1); // about 43,5 s a day for each millimetre
  CLOCKS.forEach((e, i) => assert.ok(Math.abs(dayError(clockLength({ clockNo: i + 1, nut: 0 })) - e) < 1e-6));
  // the first clock, 120 s slow, needs its bob raised by 2,8 mm
  assert.ok(Math.abs((clockLength({ clockNo: 1, nut: 0 }) - CLOCK_LENGTH) * 1000 - 2.76) < 0.01);
});

test("job 5: every clock can be mended inside the nut's travel, and the words follow the numbers", () => {
  for (let clockNo = 1; clockNo <= CLOCKS.length; clockNo++) {
    let mended = 0;
    for (const nut of range(NUT)) {
      const s = setUp("clock", { clockNo, nut });
      const o = clockOutcome(s);
      clean(o.text);
      clean(question(s));
      assert.equal(o.met, Math.abs(o.error) <= CLOCK_OK && nut !== 0);
      mended += o.met;
      if (nut === 0) assert.match(o.text, /chưa vặn/);
      if (/còn sai hơn/.test(o.text)) assert.ok(Math.abs(o.error) >= Math.abs(CLOCKS[clockNo - 1]));
      if (/nhanh thêm/.test(o.text)) assert.ok(nut > 0);
      if (/chậm thêm/.test(o.text)) assert.ok(nut < 0);
      const sum = o.text.match(/(nhanh|chậm) thêm (\d+) s.*(nhanh|chậm) (\d+) s:/); // start + change = now, in the printed seconds
      if (sum) assert.equal(CLOCKS[clockNo - 1] + (sum[1] === "nhanh" ? 1 : -1) * sum[2], (sum[3] === "nhanh" ? 1 : -1) * sum[4]);
    }
    assert.ok(mended >= 3 && mended <= 6);
    const fix = snap((clockLength({ clockNo, nut: 0 }) - CLOCK_LENGTH) * 1000, NUT);
    assert.equal(rightGuess(setUp("clock", { clockNo })), fix > 0 ? "a" : "b");
  }
});

test("job 6: g comes out of l and T; ten swings tell Venus from Earth, one does not", () => {
  assert.ok(Math.abs(gFrom(1, 2 * Math.PI / Math.sqrt(9.8)) - 9.8) < 1e-9);
  MYSTERY.forEach((id, i) => {
    const s = setUp("planet", { planetNo: i + 1, count: 10 });
    assert.equal(gravityOf(s), WORLDS[id].g);
    assert.equal(gEstimate(s), null);
    assert.equal(planetOutcome(s, id).met, false); // no naming before measuring
    s.time10 = 10 * truePeriod(s) + THUMB;
    const m = gEstimate(s);
    assert.ok(Math.abs(m.g - WORLDS[id].g) <= m.spread + 0.012 * m.g, id);
    for (const other of Object.keys(WORLDS)) {
      const o = planetOutcome(s, other);
      clean(o.text);
      assert.equal(o.met, other === id);
      const t = o.text.match(/mất ([\d,]+) s, còn em đo được ([\d,]+) s/);
      if (t) assert.notEqual(t[1], t[2]); // two different periods must also read differently
      if (other !== id) assert.ok(Math.abs(WORLDS[other].g - m.g) > m.spread, `${other} still fits ${id}`);
    }
    clean(question(s));
  });
  const venus = setUp("planet", { planetNo: MYSTERY.indexOf("venus") + 1 });
  venus.time1 = truePeriod(venus);
  assert.ok(Math.abs(G - gEstimate(venus).g) < gEstimate(venus).spread); // Earth fits as well: one swing is not enough
  const guesses = MYSTERY.map((_, i) => rightGuess(setUp("planet", { planetNo: i + 1 })));
  assert.deepEqual(guesses, ["a", "b", "a", "c"]);
  // a wide swing makes g come out too small, and the sim says so
  const wide = setUp("planet", { angleA: 70 });
  wide.time10 = 10 * truePeriod(wide);
  assert.ok(gEstimate(wide).g < 0.85 * WORLDS.mars.g);
  assert.match(planetOutcome(wide, "mars").text, /góc thả lớn/);
});

test("job 7: the thread breaks near the bottom, only from a wide enough angle", () => {
  const P = JOBS.thread.set.massA * G;
  const need = breakingAngle(JOBS.thread.set.massA);
  assert.ok(Math.abs(P * (3 - 2 * Math.cos(need * DEG)) - THREAD_LIMIT) < 1e-9);
  assert.ok(P < THREAD_LIMIT); // it holds the bob at rest
  for (const angleA of range(angleRange(setUp("thread"), "angleA"))) for (const side of [-1, 1]) {
    const s = setUp("thread", { angleA, side });
    const r = finish(s);
    const o = outcome(s, r);
    clean(o.text);
    assert.equal(o.met, angleA > need, `${angleA}`);
    if (!r.broken) { const [end, low] = o.text.match(/[\d,]+(?= N)/g).map(x => Number(x.replace(",", "."))); assert.ok(end < low, o.text); continue; }
    assert.ok(Math.abs(r.broken.angle) < 45 * DEG && Math.abs(r.broken.angle) < angleA * DEG - 0.1); // never at the end
    const f = r.broken;
    assert.ok(f.pull >= THREAD_LIMIT && f.pull < THREAD_LIMIT + 0.02);
    assert.ok(Math.abs(f.speed - Math.sqrt(2 * G * 0.6 * (Math.cos(f.angle) - Math.cos(angleA * DEG)))) < 0.01); // energy up to the break
    const y0 = f.y;
    const top = 0.5 * f.vy ** 2 + G * y0;
    for (let i = 0; i < 30; i++) stepRun(r, DT);
    assert.ok(Math.abs(0.5 * f.vy ** 2 + G * f.y - top) < 0.05 && f.y < y0 + 0.05); // then it is simply thrown
  }
});

// ---------- the state ----------
test("the first picture gives nothing away and is a fair question", () => {
  const s = initialState();
  assert.equal(s.guess, "none");
  assert.ok(locked(s));
  assert.equal(canChange(s, "massB"), false);
  assert.equal(s.massB, 4 * s.massA);
  assert.deepEqual(sanitize(s), s);
  for (const id of JOB_IDS) {
    startJob(s, id);
    clean(question(s));
    assert.equal(JOBS[id].options.length, 3);
    assert.ok(["a", "b", "c"].includes(rightGuess(s)));
    assert.deepEqual(sanitize(s), s);
  }
  assert.deepEqual(JOB_IDS.map(id => JOBS[id].n), [1, 2, 3, 4, 5, 6, 7]);
});

test("forged state is cut down to what the job allows", () => {
  for (const bad of [null, 7, "x", [], { job: "__proto__" }, { job: "constructor", guess: {} }, { lenA: NaN, massA: "9" }]) assert.deepEqual(sanitize(bad), initialState());
  const s = sanitize({ job: "length", guess: "c", lenA: 1.2, lenB: 99, angleA: 80, angleB: -5, massA: 1e9, world: "moon", air: true, running: true, time10: 5 });
  assert.equal(s.lenA, 0.25); // the reference string is not the learner's to change
  assert.equal(s.lenB, LENGTH.max);
  assert.equal(s.angleA, 30);
  assert.equal(s.world, "earth");
  assert.equal(s.air, false);
  assert.equal(s.running, false);
  assert.equal(s.time10, 0);
  assert.equal(sanitize({ job: "length", guess: "a", lenB: 0.01 }).lenB, LENGTH.min);
  assert.equal(sanitize({ job: "amp", guess: "none", angleB: 70 }).angleB, 20); // nothing moves before the guess
  assert.equal(sanitize({ job: "planet", guess: "none", planetSolved: true }).planetSolved, false); // solved without ever answering
  assert.equal(sanitize({ job: "planet", guess: "a", time10: 1e6 }).time10, 0);
  const planet = setUp("planet");
  planet.time10 = 10 * truePeriod(planet);
  assert.equal(sanitize(planet).time10, planet.time10);
});

test("fuzz: thousands of random set-ups never crash, never give NaN, and keep the laws", () => {
  let seed = 20261226;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const pick = a => a[Math.floor(rnd() * a.length)];
  const wild = () => pick([rnd() * 100 - 20, NaN, Infinity, "3", null, {}, -1, 0, 1, 2.5, true]);
  const jobs = Object.keys(JOBS);
  for (let i = 0; i < 3000; i++) {
    const tame = rnd() < 0.7;
    const s = sanitize({
      job: pick(tame ? jobs : [...jobs, "x", 5]), guess: pick(tame ? ["a", "b", "c"] : [...GUESSES, 4]),
      lenA: tame ? 0.1 + rnd() * 1.1 : wild(), lenB: tame ? 0.1 + rnd() * 1.1 : wild(), massA: pick([...MASSES, 3]), massB: pick([...MASSES, "0.4"]),
      angleA: tame ? 5 + rnd() * 75 : wild(), angleB: tame ? 5 + rnd() * 75 : wild(), side: pick([1, -1, 0]), world: pick([...Object.keys(WORLDS), "sun"]),
      two: rnd() < 0.5, air: rnd() < 0.5, nut: tame ? rnd() * 12 - 6 : wild(), clockNo: pick([1, 2, 3, 4, 9, "1"]), planetNo: pick([1, 2, 3, 4, 0, -3]),
      count: pick([1, 10, 3]), time1: rnd() * 8, time10: rnd() * 80, planetSolved: rnd() < 0.5, energy: rnd() < 0.5, junk: 1,
    });
    assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort());
    assert.deepEqual(sanitize(s), s); // cleaning twice changes nothing
    if (s.job !== "free") clean(question(s));
    const r = newRun(s);
    for (let k = 0; k < 90; k++) stepRun(r, DT);
    for (const b of r.bodies) {
      assert.ok([b.angle, b.omega, tension(b)].every(Number.isFinite));
      assert.ok(Math.abs(b.angle) <= Math.abs(b.start) + 1e-6);
      const e0 = b.mass * b.gravity * b.length * (1 - Math.cos(b.start));
      assert.ok(b.air ? energy(b).total <= e0 * (1 + 1e-6) : Math.abs(energy(b).total / e0 - 1) < 1e-5);
    }
    if (i % 12 === 0 && r.need) clean(outcome(s, finish(s)).text);
    if (s.job === "clock") clean(clockOutcome(s).text);
    if (s.job === "planet") for (const id of Object.keys(WORLDS)) clean(planetOutcome(s, id).text);
    if (s.job === "timing") clean(timingOutcome(s, bestTiming(s) && s.time1 ? [s.time1, s.time1 + 0.1] : []).text);
  }
});

test("a period from ten swings is printed as the learner divides it", () => {
  const s = Object.assign(startJob(initialState(), "planet"), { guess: "a", time10: 23.15 });
  assert.equal(periodText(gEstimate(s)), "2,315");
  assert.ok(planetOutcome(s, "moon").text.includes("em đo được 2,315 s"));
  assert.equal(periodText({ count: 1, period: 1.7 }), "1,70");
});

test("air drag is that of the Earth, so no other world offers it", () => {
  for (const world of Object.keys(WORLDS)) {
    const s = sanitize({ job: "free", world, air: true });
    assert.equal(s.world, world);
    assert.equal(s.air, world === "earth");
    assert.ok(rig({ ...s, air: true }).every(b => b.air === (world === "earth")));
  }
});

test("free workshop: the printed formula value is 2π√(l/g), and a wide swing is called wide", () => {
  for (const world of Object.keys(WORLDS)) for (const lenA of [0.1, 0.5, 1.2]) for (const angleA of [5, 25, 80]) {
    const s = setUp("free", { world, lenA, angleA, two: false }, "none");
    const { text, met } = outcome(s, finish(s));
    clean(text);
    assert.equal(met, false);
    assert.ok(text.includes(`công thức cho ${fx(2 * Math.PI * Math.sqrt(lenA / WORLDS[world].g))} s`), text);
    const [m, f] = text.match(/[\d,]+(?= s)/g);
    if (/dài hơn/.test(text)) assert.notEqual(m, f);
    if (angleA === 80) assert.match(text, /dài hơn/);
  }
  assert.equal(fx(-0.001), "0,00");
  assert.equal(fx(-1.5, 1), "−1,5");
});
