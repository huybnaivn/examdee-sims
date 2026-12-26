import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
import {
  KW, KA_ACETIC, KA_CARBONIC, WATER, JARS, TOOLS, TOOL_IDS, SIDES, SOURCES, WATER_GLASS, MAX_DIL, POND, POND_SIZES, RAINS, GARDENS, PLANTS, PLANT_IDS, QUESTIONS, QUESTION_IDS, JOBS, JOB_IDS, DONE_WORDS, EXAMPLES,
  initialState, sanitize, hydronium, ions, mix, dilute, classify, colorAt, reading, evidence, sideOf, evidenceText, jarPH, jarSide, testJar, jarEvidence, jarSettled, firstRight, testWords,
  glass, filled, diluteNext, dilutions, rinse, stepWords, times, lens, compareWords, scaleWords, pondPH, newPond, addLime, swapWater, pondZone, pondWords,
  soils, plantIn, suits, bloom, plantAt, newGarden, testSoil, soilEvidence, soilWords, plantWords, question, answered, guessKey, startJob, missionMet, sci, formula,
} from "./model.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const strong = c => ions({ net: -c }).pH; // mol/L of strong acid; negative for a strong base
const num = text => Number(text.replace(/\./g, "").replace(",", "."));
const clean = text => { assert.ok(typeof text === "string" && text.length > 3 && !/NaN|undefined|null|Infinity|\[object/.test(text), text); return text; };
const with_ = more => Object.assign(initialState(), more);

// ---------- the one computation ----------
test("pH = −lg[H⁺] and [H⁺]·[OH⁻] = 10⁻¹⁴ in every kind of solution", () => {
  for (const sol of [WATER, { net: -0.01 }, { net: 0.01 }, { net: -1e-8 }, { acetic: 0.5 }, { net: 0.1, carbonate: 0.1 }, { net: 0.8e-3, carbonate: 1e-3 }]) {
    for (const k of [1, 10, 1e4]) {
      const i = ions(dilute(sol, k));
      near(i.pH, -Math.log10(i.h), 1e-9);
      near((i.h * i.oh) / KW, 1, 1e-9);
    }
  }
  near(ions(WATER).pH, 7, 1e-9);
  near(ions(WATER).h, ions(WATER).oh, 1e-20); // neutral means equal, not "no H⁺"
});

test("strong acid and base: the quadratic with water's own ions agrees with the general charge balance", () => {
  for (let e = -1; e >= -10; e -= 0.5) {
    for (const sign of [-1, 1]) {
      const net = sign * 10 ** e;
      const h = hydronium(-net);
      near((h + net - KW / h) / (Math.abs(net) + 1e-7), 0, 1e-9); // the balance itself
      near(ions({ net }).pH, ions({ net, carbonate: 1e-30 }).pH, 1e-7); // solved the other way
    }
  }
});

test("textbook values: 0,01 M HCl is 2, 0,01 M NaOH is 12, 10⁻⁸ M acid is about 6,98 and not 8", () => {
  near(strong(0.01), 2, 1e-6);
  near(strong(0.001), 3, 1e-6);
  near(strong(-0.01), 12, 1e-6);
  near(strong(1e-8), 6.978, 1e-3);
  near(strong(1e-7), 6.791, 1e-3);
  assert.ok(strong(1e-8) < 7);
});

test("diluting a strong acid tenfold raises pH by 1 until water takes over, and never past 7", () => {
  for (const c of [0.1, 0.03, 0.01, 0.001]) near(strong(c / 10) - strong(c), 1, 1e-3);
  for (const c of [0.1, 0.01, 1e-6]) {
    let last = strong(c);
    for (const k of [2, 10, 100, 1e5, 1e8, 1e14]) {
      const pH = ions(dilute({ net: -c }, k)).pH;
      assert.ok(pH >= last && pH <= 7, `${c} M diluted ${k}: ${pH}`);
      last = pH;
    }
    near(last, 7, 1e-3);
  }
});

test("diluting a base lowers pH toward 7, by 1 per tenfold when strong, never below 7", () => {
  near(strong(-0.1) - strong(-0.01), 1, 1e-3);
  let last = strong(-0.01);
  for (const k of [10, 100, 1e5, 1e8, 1e14]) {
    const pH = ions(dilute({ net: 0.01 }, k)).pH;
    assert.ok(pH <= last && pH >= 7);
    last = pH;
  }
  near(last, 7, 1e-3);
});

test("acetic acid follows Ka: h² / (C − h) = Ka, and a tenfold dilution moves pH by about half a step", () => {
  for (const c of [0.5, 0.05, 0.005]) {
    const { h, pH } = ions({ acetic: c });
    near((h * h) / (c - h) / KA_ACETIC, 1, 1e-3);
    near(ions({ acetic: c / 10 }).pH - pH, 0.5, 0.05);
  }
  near(ions({ acetic: 0.5 }).pH, 2.53, 0.005);
  for (let k = 1; k < 1e12; k *= 10) assert.ok(ions(dilute({ acetic: 0.5 }, k)).pH <= 7 + 1e-9);
});

test("carbonate: hydrogencarbonate solution sits at (pK₁ + pK₂) / 2, and the ions balance", () => {
  near(ions({ net: 0.1, carbonate: 0.1 }).pH, (6.35 + 10.33) / 2, 0.01);
  const [k1, k2] = KA_CARBONIC;
  for (const net of [-5e-5, 1e-4, 9e-4, 1.4e-3]) {
    const { h, oh } = ions({ net, carbonate: 1e-3 });
    const d = h * h + k1 * h + k1 * k2;
    near((h + net - oh - (1e-3 * k1 * h) / d - (2e-3 * k1 * k2) / d) / 1e-3, 0, 1e-9);
  }
});

test("mixing adds amounts of substance and volumes", () => {
  near(ions(mix([[{ net: -0.01 }, 100], [{ net: 0.01 }, 100]])).pH, 7, 1e-9);
  near(ions(mix([[{ net: -0.01 }, 100], [{ net: 0.01 }, 50]])).h, 0.5 / 150, 1e-9);
  near(ions(mix([[{ net: -0.01 }, 40], [{ net: 0.02 }, 60]])).oh, 0.8 / 100, 1e-9);
  const [a, b] = [mix([[{ acetic: 0.5 }, 1], [WATER, 9]]), dilute({ acetic: 0.5 }, 10)];
  near(a.acetic, 0.05, 1e-12);
  assert.deepEqual(a, b);
  // pH 3 and pH 5 mixed half and half is nowhere near 4
  near(ions(mix([[{ net: -1e-3 }, 1], [{ net: -1e-5 }, 1]])).pH, 3.297, 1e-3);
});

test("classify: below 7 acid, 7 neutral, above 7 base", () => {
  assert.equal(classify(6.6), "acid");
  assert.equal(classify(7), "neutral");
  assert.equal(classify(strong(1e-8)), "acid");
  assert.equal(classify(7.4), "base");
});

// ---------- indicators ----------
test("whatever a tool says is true for every pH, and tools never contradict each other", () => {
  for (let n = 0; n <= 1400; n++) {
    const pH = n / 100;
    for (const tool of TOOL_IDS) {
      const r = reading(tool, pH);
      assert.ok(r.lo <= r.hi && r.lo >= 0 && r.hi <= 14);
      assert.ok(pH >= r.lo - 0.0501 && pH <= r.hi + 0.0501, `${tool} at ${pH}`);
      if (!r.exact) assert.ok(pH >= r.lo - 1e-9 && pH <= r.hi + 1e-9 && r.colour);
      const c = colorAt(tool, pH);
      assert.ok(c.length === 3 && c.every(v => Number.isInteger(v) && v >= 0 && v <= 255));
    }
    for (let mask = 1; mask < 32; mask++) {
      const e = evidence(mask, pH);
      assert.ok(e.lo <= e.hi);
      const side = sideOf(e);
      if (side === "acid") assert.ok(pH <= 7);
      if (side === "base") assert.ok(pH >= 7);
      if (side === "neutral") near(pH, 7, 0.051);
      clean(evidenceText(e));
    }
  }
  assert.equal(evidence(0, 5), null);
  assert.equal(sideOf(null), null);
});

test("indicators change where they really do", () => {
  assert.equal(reading("litmus", 4).colour, "đỏ");
  assert.equal(reading("litmus", 7).colour, "tím");
  assert.equal(reading("litmus", 9).colour, "xanh");
  assert.equal(reading("phenol", 3).colour, "không màu");
  assert.equal(reading("phenol", 7).colour, "không màu"); // no colour does not mean neutral
  assert.equal(sideOf(reading("phenol", 7)), null);
  assert.equal(reading("phenol", 12).colour, "hồng đậm");
  assert.deepEqual(["đỏ", "tím", "xanh lam", "xanh lục", "vàng"], [2, 7, 8, 12.4, 13.6].map(p => reading("cabbage", p).colour));
  const [r, , b] = colorAt("cabbage", 1);
  assert.ok(r > b);
  const [r2, , b2] = colorAt("cabbage", 8);
  assert.ok(b2 > r2);
});

// ---------- the kitchen ----------
test("each jar stands in its typical range and on its true side; water is the only neutral one", () => {
  const sides = JARS.map((_, i) => jarSide(i));
  assert.deepEqual(sides, ["acid", "acid", "acid", "acid", "neutral", "base", "base", "base"]);
  for (const [i, j] of JARS.entries()) {
    const [lo, hi = lo] = j.range.replace("khoảng ", "").split("–").map(num);
    assert.ok(jarPH(i) >= lo - 0.05 && jarPH(i) <= hi + 0.05, `${j.id}: ${jarPH(i)} vs ${j.range}`);
  }
});

test("the words after a test agree with the tray, the reading and the chemistry", () => {
  for (const i of JARS.keys()) for (const tool of TOOL_IDS) for (const before of [0, 1, 2, 16]) for (let tray = 0; tray <= 3; tray++) {
    const s = initialState();
    s.trays[i] = tray; s.tests[i] = before;
    testJar(s, i, tool);
    const text = clean(testWords(s, i, tool));
    const side = sideOf(jarEvidence(s, i));
    assert.equal(/chưa kết luận/.test(text), side === null, text);
    if (/nhỏ hơn 7: acid/.test(text)) assert.ok(jarPH(i) < 7);
    if (/lớn hơn 7: base/.test(text)) assert.ok(jarPH(i) > 7);
    if (/đúng bằng 7/.test(text)) near(jarPH(i), 7, 1e-6);
    if (side) assert.equal(/kéo sang khay|Kéo vào khay/.test(text), SIDES[tray - 1] !== side, text);
  }
});

test("a jar counts only with evidence and in the right tray; colour alone cannot settle milk or water", () => {
  const s = initialState();
  assert.equal(jarSettled(s, 0), true); // the worked example
  s.trays[3] = 1; // milk among the acids: right, but nothing shows it yet
  assert.equal(jarSettled(s, 3), false);
  testJar(s, 3, "cabbage"); testJar(s, 3, "paper"); testJar(s, 3, "litmus");
  assert.equal(jarSettled(s, 3), false);
  testJar(s, 3, "meter");
  assert.equal(jarSettled(s, 3), true);
  s.trays[3] = 2;
  assert.equal(jarSettled(s, 3), false);
  assert.equal(s.firsts[3], 1); // the guess stays what it was before the first test
});

test("mission 1 is met when all eight jars are proven and in place, not before", () => {
  const s = initialState();
  assert.equal(missionMet(s, "shelf"), false);
  for (const i of JARS.keys()) s.trays[i] = SIDES.indexOf(jarSide(i)) + 1;
  assert.equal(missionMet(s, "shelf"), false); // guessed, not tested
  for (const i of JARS.keys()) testJar(s, i, "meter");
  assert.equal(missionMet(s, "shelf"), true);
  assert.equal(firstRight(s), JARS.length - EXAMPLES.length);
  s.trays[4] = 1;
  assert.equal(missionMet(s, "shelf"), false);
});

// ---------- the bench ----------
test("the row of glasses: HCl 2, 3, 4, 5, 6, 6,79, 6,98; vinegar in half steps; NaOH from above", () => {
  const row = id => Array.from({ length: MAX_DIL + 1 }, (_, k) => glass(id, k).pH);
  row("hcl").forEach((v, k) => near(v, [2, 3, 4, 5, 6, 6.79, 6.98][k], 0.005));
  row("naoh").forEach((v, k) => near(v, 14 - row("hcl")[k], 1e-9));
  row("vinegar").forEach((v, k) => near(v, [2.53, 3.03, 3.54, 4.07, 4.66, 5.39, 6.3][k], 0.006));
  near(glass("hcl", WATER_GLASS).pH, 7, 1e-12);
});

test("the words after a dilution match the numbers printed in them", () => {
  for (const id of Object.keys(SOURCES)) for (let k = 1; k <= MAX_DIL; k++) {
    const text = clean(stepWords(id, k));
    const [a, b] = text.match(/\d,\d\d|\d\d,\d\d/g).map(num);
    near(a, glass(id, k - 1).pH, 0.0051); near(b, glass(id, k).pH, 0.0051);
    assert.equal(/lên/.test(text), b > a);
    const d = Math.abs(b - a);
    if (/đúng 1 nấc/.test(text)) near(d, 1, 0.0051);
    if (/nửa nấc/.test(text)) assert.ok(d > 0.45 && d < 0.65, text);
    const said = text.match(/(\d,\d) nấc/);
    if (said) near(num(said[1]), d, 0.06);
  }
});

test("comparing two glasses: the ratio is that of the ions, and 10 × 10 is only shown when it is true", () => {
  for (const id of Object.keys(SOURCES)) for (let a = 0; a <= WATER_GLASS; a++) for (let b = 0; b <= WATER_GLASS; b++) {
    const s = with_({ source: id, dilHcl: 6, dilVinegar: 6, dilNaoh: 6, lensA: a, lensB: b });
    const text = clean(compareWords(s));
    if (a === b) { assert.match(text, /cùng một cốc/); continue; }
    const key = id === "naoh" ? "oh" : "h";
    const [x, y] = [glass(id, a)[key], glass(id, b)[key]];
    const ratio = Math.max(x, y) / Math.min(x, y);
    const said = text.match(/gấp ([\d.,]+) lần/);
    if (said) near(num(said[1]) / ratio, 1, 0.06);
    const shown = text.match(/cốc pH (\d+,\d\d).*?cốc pH (\d+,\d\d)/i).slice(1).map(num);
    assert.notEqual(shown[0], shown[1]);
    const steps = text.match(/Cách nhau (\d) nấc: ([10 ×]+)/);
    if (steps) { near(10 ** Number(steps[1]) / ratio, 1, 0.01); near(Math.abs(shown[0] - shown[1]), Number(steps[1]), 0.006); }
  }
  assert.match(compareWords(with_({ dilHcl: 3, lensA: 1, lensB: 3 })), /pH 3,00 có nhiều H⁺ gấp 100 lần cốc pH 5,00/);
});

test("dots in the lenses keep the true ratio; pure water shows equal H⁺ and OH⁻", () => {
  assert.deepEqual(lens([glass("hcl", 1), glass("hcl", 3)]).map(d => [d.h, d.oh]), [[100, 0], [1, 0]]);
  const [last, water] = lens([glass("hcl", 6), glass("hcl", WATER_GLASS)]);
  assert.deepEqual([water.h, water.oh], [10, 10]);
  assert.ok(last.h > last.oh);
  for (const id of Object.keys(SOURCES)) for (let a = 0; a <= 7; a++) for (let b = 0; b <= 7; b++) {
    const list = [glass(id, a), glass(id, b)];
    lens(list).forEach((d, i) => {
      assert.ok(d.h + d.oh >= 1);
      near(d.h, list[i].h / d.unit, 0.5 + 1e-6);
      near(d.oh, list[i].oh / d.unit, 0.5 + 1e-6);
    });
  }
});

test("diluting, rinsing and the glasses that can be looked at", () => {
  const s = with_({ job: "endless" });
  for (let k = 1; k <= MAX_DIL; k++) assert.equal(diluteNext(s), k);
  assert.equal(diluteNext(s), 0);
  assert.equal(dilutions(s), MAX_DIL);
  assert.equal(filled(s, 6) && filled(s, WATER_GLASS), true);
  s.lensA = 5; s.lensB = WATER_GLASS;
  rinse(s);
  assert.deepEqual([dilutions(s), s.lensA, s.lensB, filled(s, 1)], [0, 0, WATER_GLASS, false]);
});

test("missions 2 to 4: met and not met", () => {
  const s = initialState();
  startJob(s, "tenfold");
  assert.equal(missionMet(s, "tenfold"), false);
  diluteNext(s);
  assert.equal(missionMet(s, "tenfold"), false);
  s.source = "naoh"; diluteNext(s);
  assert.equal(missionMet(s, "tenfold"), false); // NaOH does not replace the vinegar
  s.source = "vinegar"; diluteNext(s);
  assert.equal(missionMet(s, "tenfold"), true);

  startJob(s, "hundred");
  assert.equal(missionMet(s, "hundred"), false);
  s.dilHcl = 3; s.lensA = 1; s.lensB = 3;
  assert.equal(missionMet(s, "hundred"), true);
  [s.lensA, s.lensB] = [3, 1];
  assert.equal(missionMet(s, "hundred"), true);
  s.lensB = 0;
  assert.equal(missionMet(s, "hundred"), false);
  assert.equal(missionMet(with_({ source: "vinegar", dilVinegar: 6, dilHcl: 3, lensA: 1, lensB: 3 }), "hundred"), false);

  startJob(s, "endless");
  assert.equal(missionMet(s, "endless"), false);
  while (diluteNext(s)) assert.equal(missionMet(s, "endless"), s.dilHcl === MAX_DIL);
  assert.ok(glass("hcl", MAX_DIL).pH < 7);
  assert.match(DONE_WORDS.endless, new RegExp(glass("hcl", MAX_DIL).pH.toFixed(2).replace(".", ",")));
});

test("no job is solved when it opens", () => {
  for (const id of JOB_IDS) {
    const s = initialState();
    assert.equal(missionMet(s, id), false, id);
    startJob(s, id);
    assert.equal(s.job, id);
    assert.equal(missionMet(s, id), false, id);
  }
});

test("a number on the scale: ten times per step, equal at 7, and pH 0 is not 'no acid'", () => {
  for (let n = 0; n <= 14; n++) {
    const text = clean(scaleWords(n));
    assert.equal(/, acid:|acid rất mạnh/.test(text), n < 7);
    assert.equal(/, base:/.test(text), n > 7);
  }
  assert.match(scaleWords(5), /gấp 100 lần/);
  assert.match(scaleWords(10), /gấp 1\.000 lần/);
  assert.match(scaleWords(0), /10 triệu/);
  assert.match(scaleWords(7), /bằng nhau/);
  assert.deepEqual([times(1.05), times(3.18), times(99.99), times(9999), times(1e6), times(1e7)], ["1,1", "3,2", "100", "10.000", "1 triệu", "10 triệu"]);
});

// ---------- the pond ----------
test("lime: two OH⁻ per Ca(OH)₂, scaled by the volume of the pond", () => {
  for (const pond of POND_SIZES) {
    const s = with_({ pond });
    newPond(s);
    assert.equal(addLime(s, 10), 10);
    near(s.alk - RAINS.medium.alk, (10000 / 74.1) * 2 / pond, 1e-12);
    assert.equal(s.lime, 10);
  }
  const s = initialState();
  assert.equal(addLime(s, 0), 0);
  assert.equal(addLime(s, -5), 0);
  assert.equal(addLime(s, 1e9), 0); // the cap refuses the whole dose
  assert.equal(s.lime, 0);
});

test("the pond after rain is acidic, more lime always means a higher pH, and 7 is no barrier", () => {
  for (const rain of Object.keys(RAINS)) {
    let last = pondPH(RAINS[rain].alk);
    assert.ok(last < 5.6 && last > 4, `${rain}: ${last}`);
    for (let alk = RAINS[rain].alk + 0.01; alk <= POND.maxAlk; alk += 0.01) { const p = pondPH(alk); assert.ok(p > last); last = p; }
    assert.ok(last > 10 && last < 13);
  }
  // near the target each kilogram moves the pH further than between 6 and 7
  const slope = p => { let a = 0; while (pondPH(a) < p) a += 1e-4; return (pondPH(a + 0.01) - pondPH(a - 0.01)) / 0.02; };
  assert.ok(slope(7.5) > 2 * slope(6.5) && slope(8.2) > slope(7.5));
});

test("every pond can be rescued by the kilogram, and overshot", () => {
  for (const rain of Object.keys(RAINS)) for (const pond of POND_SIZES) {
    const s = with_({ job: "pond", rain, pond });
    newPond(s);
    assert.equal(missionMet(s, "pond"), false);
    let good = 0;
    for (let kg = 0; kg < 90; kg++) { addLime(s, 1); if (missionMet(s, "pond")) good++; }
    assert.ok(good >= 1, `${rain} ${pond}`);
    assert.equal(pondZone(s.alk), "high");
    assert.equal(missionMet(s, "pond"), false);
    for (let i = 0; i < 12 && pondZone(s.alk) === "high"; i++) swapWater(s); // river water brings it back
    assert.equal(pondZone(s.alk), "good");
  }
});

test("river water alone creeps toward its own pH 7,3 and does not reach the shrimp's range", () => {
  const s = initialState();
  let last = pondPH(s.alk);
  for (let i = 0; i < 40; i++) { swapWater(s); const p = pondPH(s.alk); assert.ok(p >= last - 1e-9 && p < POND.lo); last = p; }
  near(last, 7.3, 0.01);
  assert.equal(missionMet(s, "pond"), false);
});

test("the words about the pond match the number printed in them", () => {
  for (let alk = -0.05; alk <= 4; alk += 0.0007) for (const lime of [0, 20]) {
    const text = clean(pondWords(with_({ alk, lime })));
    const p = num(text.match(/pH (\d+,\d\d)/)[1]);
    near(p, pondPH(alk), 0.0051);
    assert.equal(/khỏe lại/.test(text), p >= 7.5 && p <= 8.5, text);
    assert.equal(/Quá tay/.test(text), p > 8.5, text);
    assert.equal(/đã qua 7/.test(text), p > 7 && p < 7.5, text);
  }
});

// ---------- the garden ----------
test("every garden has exactly one right way to plant, found by measuring", () => {
  for (let garden = 1; garden <= GARDENS.length; garden++) {
    const s = with_({ garden });
    assert.equal(new Set(soils(s)).size, 3);
    for (const plant of PLANT_IDS) assert.equal(soils(s).filter(p => suits(plant, p)).length, 1, `${garden} ${plant}`);
    for (const plant of PLANT_IDS) plantAt(s, plant, soils(s).findIndex(p => suits(plant, p)));
    assert.equal(missionMet(s, "garden"), false); // lucky, but nothing was measured
    for (const bed of [0, 1, 2]) testSoil(s, bed, "paper");
    assert.equal(missionMet(s, "garden"), true);
    s.beds = [s.beds[1], s.beds[0], s.beds[2]];
    assert.equal(missionMet(s, "garden"), false);
    // paper alone tells the three soils apart
    assert.equal(new Set([0, 1, 2].map(b => evidenceText(soilEvidence(s, b)))).size, 3);
  }
});

test("hydrangea: blue in acidic soil, pink near neutral, the opposite of litmus", () => {
  assert.deepEqual([4.8, 6.2, 7.2].map(bloom), ["xanh", "tím", "hồng"]);
  assert.equal(reading("litmus", 4.8).colour, "đỏ");
  for (const garden of GARDENS) assert.deepEqual([...garden].sort().map(bloom), ["xanh", "tím", "hồng"]);
});

test("the words in the garden never claim more than was measured", () => {
  for (let garden = 1; garden <= GARDENS.length; garden++) for (const bed of [0, 1, 2]) for (let mask = 0; mask < 32; mask++) {
    const s = with_({ garden });
    s.soilTests[bed] = mask;
    const pH = soils(s)[bed], e = soilEvidence(s, bed);
    for (const plant of PLANT_IDS) {
      plantAt(s, plant, bed);
      const text = clean(plantWords(s, bed));
      if (!mask) assert.match(text, /chưa đo/);
      if (plant !== "hydrangea") {
        assert.equal(/xanh tốt/.test(text), suits(plant, pH));
        if (/quá chua/.test(text)) assert.ok(e.hi < PLANTS[plant].lo);
        if (/không đủ chua/.test(text)) assert.ok(e.lo > PLANTS[plant].hi);
      } else assert.ok(text.includes(bloom(pH).toUpperCase()));
    }
    if (mask) for (const tool of TOOL_IDS) {
      if (!(mask & TOOLS[tool].bit)) continue;
      const text = clean(soilWords(s, bed, tool));
      if (/đất chua/.test(text)) assert.ok(pH < 7);
      if (/đất kiềm/.test(text)) assert.ok(pH > 7);
    }
  }
});

test("a purple hydrangea leaves the question open, a blue or pink one answers it", () => {
  for (let garden = 1; garden <= GARDENS.length; garden++) for (let bed = 0; bed < 3; bed++) {
    const s = initialState();
    s.job = "garden"; newGarden(s, garden);
    plantAt(s, "hydrangea", bed);
    const told = bloom(GARDENS[garden - 1][bed]) !== "tím";
    assert.equal(s.bloomed, told, `${garden} ${bed}`);
    assert.equal(question(s), told ? null : "garden");
    assert.equal(sanitize(JSON.parse(JSON.stringify(s))).bloomed, told);
    plantAt(s, "tea", bed); // once seen, it stays seen
    assert.equal(s.bloomed, told);
  }
});

test("each plant exists once; a new garden starts empty", () => {
  const s = initialState();
  plantAt(s, "tea", 0); plantAt(s, "tea", 2);
  assert.deepEqual(s.beds, [0, 0, 1]);
  plantAt(s, "hydrangea", 2);
  assert.deepEqual([s.beds, s.bloomed, plantIn(s, 2), plantIn(s, 0)], [[0, 0, 3], true, "hydrangea", null]);
  newGarden(s);
  assert.deepEqual([s.garden, s.beds, s.soilTests, s.bloomed], [2, [0, 0, 0], [0, 0, 0], false]);
  for (let i = 0; i < 5; i++) newGarden(s);
  assert.equal(s.garden, 1);
});

// ---------- questions ----------
test("a question stays open until its scene has shown the answer, and the answers are right", () => {
  const s = initialState();
  assert.equal(question(s), null); // on the shelf the tray is the guess
  startJob(s, "tenfold");
  assert.equal(question(s), "strong");
  diluteNext(s);
  assert.equal(question(s), "weak");
  s.source = "vinegar"; diluteNext(s);
  assert.equal(question(s), null);
  startJob(s, "hundred"); assert.equal(question(s), "hundred");
  startJob(s, "endless"); assert.equal(question(s), "endless");
  startJob(s, "pond"); assert.equal(question(s), "pond");
  while (!s.crossed) addLime(s, 1);
  assert.ok(pondPH(s.alk) > 7);
  assert.equal(question(s), null);
  startJob(s, "garden"); assert.equal(question(s), "garden");
  plantAt(s, "hydrangea", 0); assert.equal(question(s), "garden"); // purple at pH 6,3 settles nothing
  plantAt(s, "hydrangea", 2); assert.equal(question(s), null);
  // the marked options against the model
  const right = q => QUESTIONS[q].options[QUESTIONS[q].right - 1];
  near(num(right("strong").replace("pH ", "")), glass("hcl", 1).pH, 1e-3);
  assert.match(right("weak"), /nửa/); near(glass("vinegar", 1).pH - glass("vinegar", 0).pH, 0.5, 0.05);
  near(num(right("hundred").replace(" lần", "")), glass("hcl", 1).h / glass("hcl", 3).h, 0.02);
  assert.match(right("endless"), /^Không/); assert.match(right("pond"), /vượt qua 7/); assert.match(right("garden"), /Xanh/);
  for (const q of QUESTION_IDS) assert.equal(typeof answered(s, q), "boolean");
});

// ---------- the grade 11 layer ----------
test("the formula line can be checked by hand from the numbers printed in it", () => {
  assert.equal(sci(0.00295), "2,95·10⁻³");
  assert.equal(sci(1e-7), "1,00·10⁻⁷");
  assert.equal(sci(9.999e-4), "1,00·10⁻³");
  for (const id of Object.keys(SOURCES)) for (let k = 0; k <= WATER_GLASS; k++) {
    const i = glass(id, k), text = clean(formula(i));
    const parse = t => { const [m, e] = t.split("·10"); return num(m) * 10 ** -Number([...e.replace("⁻", "")].map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)).join("")); };
    const [h, oh] = text.match(/\d,\d\d·10⁻[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g).map(parse);
    near(-Math.log10(h), num(text.match(/≈ (\d+,\d\d)/)[1]), 0.0075);
    near((h * oh) / KW, 1, 0.011);
  }
});

// ---------- untrusted state ----------
const FORGED = [
  {}, { job: "constructor", tool: "__proto__", source: 7, rain: null, trays: "11111111", tests: [99, -1, 1.5, NaN, "2", {}, [], 31], beds: [3, 3, 3], soilTests: [1e9, 0, 2] },
  { trays: [9, 1], firsts: {}, dilHcl: 1e9, dilVinegar: -3, dilNaoh: 2.5, lensA: 6, lensB: -1, alk: Infinity, lime: "x", pond: 1, garden: 99, bed: 7, jar: 8, probe: 200 },
  { alk: 1e308, lime: -5, lensA: 7, lensB: 7, dilHcl: 6, guessPond: 9, guessStrong: 2, advanced: "yes", crossed: 1, beds: [1, 2, 3] },
  { alk: -1e308, job: null, trays: null, tests: undefined, garden: "2" }, { __proto__: { job: "pond" } },
];
test("forged state is reduced to known keys with safe values", () => {
  for (const f of FORGED) {
    const s = sanitize(f);
    assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort());
    checkState(s);
  }
  assert.deepEqual(sanitize(FORGED[1]).beds, [3, 0, 0]);
  assert.equal(sanitize(FORGED[2]).lensA, 0); // that glass is still empty
  assert.equal(sanitize(FORGED[3]).alk, POND.maxAlk);
  assert.equal(sanitize({ alk: 2 }).crossed, true);
  const saved = with_({ job: "pond", trays: [1, 2, 3, 0, 1, 2, 3, 0], alk: 0.8, lime: 30.5, garden: 4, beds: [0, 1, 3], bloomed: true });
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(saved))), saved);
});

/** Everything the view reads, in any state: no throw, no NaN, no impossible number. */
function checkState(s) {
  const pH = pondPH(s.alk);
  assert.ok(pH > 3 && pH < 13);
  assert.ok(s.lime >= 0 && s.alk <= POND.maxAlk && s.alk >= RAINS.heavy.alk - 1e-9);
  clean(pondWords(s));
  for (const i of JARS.keys()) { const e = jarEvidence(s, i); if (e) { clean(evidenceText(e)); assert.ok(e.lo <= e.hi); } for (const tool of TOOL_IDS) if (s.tests[i] & TOOLS[tool].bit) clean(testWords(s, i, tool)); }
  assert.ok(filled(s, s.lensA) && filled(s, s.lensB));
  clean(compareWords(s));
  for (const d of lens([glass(s.source, s.lensA), glass(s.source, s.lensB)])) assert.ok(d.h + d.oh >= 1);
  for (const b of [0, 1, 2]) if (plantIn(s, b)) clean(plantWords(s, b));
  assert.equal(s.beds.filter(Boolean).length, new Set(s.beds.filter(Boolean)).size);
  for (const id of JOB_IDS) assert.equal(typeof missionMet(s, id), "boolean");
  const q = question(s);
  assert.ok(q === null || (QUESTIONS[q] && s[guessKey(q)] >= 0 && s[guessKey(q)] <= QUESTIONS[q].options.length));
}

test("fuzz: thousands of random actions keep the state sound and saving it changes nothing", () => {
  let seed = 20261226;
  const rand = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  const pick = list => list[rand(list.length)];
  let s = initialState();
  for (let i = 0; i < 6000; i++) {
    const act = rand(13);
    if (act === 0) startJob(s, pick(JOB_IDS));
    if (act === 1) s.trays[rand(8)] = rand(4);
    if (act === 2) testJar(s, rand(8), pick(TOOL_IDS));
    if (act === 3) { s.source = pick(Object.keys(SOURCES)); for (const k of ["lensA", "lensB"]) if (!filled(s, s[k])) s[k] = 0; }
    if (act === 4) diluteNext(s);
    if (act === 5) { const k = rand(8); if (filled(s, k)) s[pick(["lensA", "lensB"])] = k; }
    if (act === 6) rinse(s);
    if (act === 7) addLime(s, pick([0.5, 1, 5, 10]));
    if (act === 8) swapWater(s);
    if (act === 9) { s.rain = pick(Object.keys(RAINS)); s.pond = pick(POND_SIZES); newPond(s); }
    if (act === 10) testSoil(s, rand(3), pick(TOOL_IDS));
    if (act === 11) plantAt(s, pick(PLANT_IDS), rand(3));
    if (act === 12 && !rand(5)) newGarden(s);
    checkState(s);
    if (i % 40 === 0) { const copy = JSON.parse(JSON.stringify(s)); s = sanitize(copy); assert.deepEqual(s, copy); }
  }
});

test("every job, question and jar has its words", () => {
  for (const id of JOB_IDS) { clean(JOBS[id].name); clean(JOBS[id].goal); assert.ok(JOBS[id].brief.length <= 8); }
  for (const q of QUESTION_IDS) { clean(QUESTIONS[q].text); assert.ok(QUESTIONS[q].right >= 1 && QUESTIONS[q].right <= QUESTIONS[q].options.length); }
  for (const j of JARS) clean(j.why);
  assert.ok(Object.hasOwn(M, "hydronium"));
});
