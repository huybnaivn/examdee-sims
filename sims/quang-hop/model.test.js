import test from "node:test";
import assert from "node:assert/strict";
import {
  initialState, sanitize, rate, ceilings, tempFactor, curve, COLOURS, COLOUR_IDS, T_OPT, T_DAMAGE, DIST, CO2, TEMP, CASES, MISSIONS, TARGET,
  MAX_POINTS, KEYS, lightAt, settingOf, conditions, rateNow, countOf, countedBy, changes, series, record, applyTool, heat, newSprig, canCount,
  startMission, nextCase, caseStart, missionMet, bestTemps, describeChange, explain, axisValue,
} from "./model.js";

// ---------- the law of limiting factors ----------
const at = extra => ({ light: 50, co2: 0.5, temp: 25, colour: "white", ...extra });
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test("rate is the lowest of the three ceilings (law of limiting factors)", () => {
  for (const s of [at({}), at({ light: 100, colour: "red" }), at({ temp: 45 }), at({ co2: 0.1 })]) {
    const c = ceilings(s);
    const r = rate(s);
    close(r.rate, Math.min(...c));
    assert.equal(c[r.limiting], r.rate);
  }
  // white light at 50 % limits, 0,6 × 50 × 0,8 = 24 bubbles/min
  close(rate(at({})).rate, 24);
  assert.equal(rate(at({})).limiting, 0);
});

test("rate rises with light, then plateaus when CO₂ limits", () => {
  const s = at({ co2: 0.5, temp: T_OPT, colour: "red" });
  const pts = curve(s, "light");
  for (let i = 1; i < pts.length; i++) assert.ok(pts[i][1] >= pts[i - 1][1]);
  close(rate({ ...s, light: 20 }).rate, 0.6 * 20); // linear part: light limits
  close(rate({ ...s, light: 100 }).rate, 80 * 0.5); // plateau at the CO₂ ceiling
  close(rate({ ...s, light: 80 }).rate, rate({ ...s, light: 100 }).rate);
  assert.equal(rate({ ...s, light: 100 }).limiting, 1);
});

test("raising the limiting factor raises the rate, raising a non-limiting one does not", () => {
  const s = at({ light: 100, colour: "red", co2: 0.3, temp: T_OPT }); // CO₂ limits: 24 < 60
  assert.equal(rate(s).limiting, 1);
  assert.ok(rate({ ...s, co2: 0.5 }).rate > rate(s).rate);
  close(rate({ ...s, light: 90 }).rate, rate(s).rate);
  close(rate({ ...s, temp: 28 }).rate, rate(s).rate);
  const dim = at({ light: 20, co2: 0.5, temp: T_OPT }); // light limits
  assert.equal(rate(dim).limiting, 0);
  assert.ok(rate({ ...dim, light: 40 }).rate > rate(dim).rate);
  close(rate({ ...dim, co2: 1 }).rate, rate(dim).rate);
});

test("temperature: optimum at 30 °C and a sharper drop-off above it", () => {
  assert.equal(tempFactor(T_OPT), 1);
  const s = at({ light: 100, colour: "red", co2: 1 }); // light and CO₂ high: temperature limits
  const pts = curve(s, "temp", 50);
  for (const [T, r] of pts) assert.ok(r <= rate({ ...s, temp: T_OPT }).rate && tempFactor(T) <= 1);
  const ceil = Array.from({ length: 51 }, (_, T) => [T, ceilings({ ...s, temp: T })[2]]);
  assert.equal(ceil.reduce((a, b) => (b[1] > a[1] ? b : a))[0], T_OPT);
  close(rate({ ...s, temp: 30 }).rate, 60); // light ceiling 60 < temperature ceiling 70 here
  // same distance from the optimum: colder side keeps more activity than the hotter side
  assert.ok(tempFactor(T_OPT - 10) > tempFactor(T_OPT + 10));
  assert.ok(rate({ ...s, temp: 45 }).rate < 1);
  assert.equal(rate({ ...s, temp: 45 }).limiting, 2);
});

test("green light is the least effective colour", () => {
  const effs = Object.values(COLOURS).map(c => c.eff);
  assert.equal(Math.min(...effs), COLOURS.green.eff);
  assert.ok(COLOURS.red.eff > COLOURS.green.eff && COLOURS.blue.eff > COLOURS.green.eff);
  const base = { light: 60, co2: 1, temp: T_OPT };
  const rates = Object.keys(COLOURS).map(colour => rate(at({ ...base, colour })).rate);
  assert.equal(Math.min(...rates), rate(at({ ...base, colour: "green" })).rate);
  close(rate(at({ ...base, colour: "green" })).rate, 0.6 * 60 * 0.25);
});

test("no light, no photosynthesis; forged values are clamped", () => {
  for (const colour of Object.keys(COLOURS)) assert.equal(rate(at({ light: 0, colour })).rate, 0);
  assert.equal(rate(at({ light: 0 })).limiting, 0);
  assert.equal(rate(at({ co2: 0 })).rate, 0);
  assert.ok(rate(at({ light: 1e9 })).rate <= 80);
  assert.ok(rate(at({ light: -5 })).rate === 0);
  for (const colour of ["x", "__proto__", "constructor", null, {}]) close(rate(at({ colour })).rate, rate(at({ colour: "white" })).rate);
});

// ---------- the bench ----------
const P = (d, co2, temp, colour = "white") => ({ d, co2, temp, colour });

test("lamp distance: light follows the inverse-square law, 100 % at 20 cm", () => {
  close(lightAt(20), 100);
  close(lightAt(40), 25); // twice as far, a quarter of the light
  close(lightAt(60), 100 / 9); // three times as far, a ninth
  for (let d = DIST.min; d < DIST.max; d++) {
    assert.ok(lightAt(d + 1) < lightAt(d));
    close(lightAt(d) * d * d, 100 * 20 * 20, 1e-6);
  }
  assert.equal(lightAt(0), 0); // switched off
  assert.equal(lightAt(NaN), 0);
  close(lightAt(1), 100); // never closer than the ruler allows
});

test("the opening story: closer lamp, more bubbles, and then no more", () => {
  const s = initialState();
  assert.deepEqual(s.points.map(countOf), [5, 9, 16]);
  assert.equal(Math.round(rateNow(s).rate), 16);
  const near = P(20, s.co2, s.temp);
  assert.equal(countOf(near), 16); // three times the light, same count
  assert.equal(rate(conditions(near)).limiting, 1); // because CO₂ holds the plant back
  assert.equal(countOf(P(20, 0.3, s.temp)), 24);
});

test("a count is the model's rate in whole bubbles, and always the same for the same setting", () => {
  for (const d of [0, 20, 27, 35, 60]) for (const co2 of [0, 0.3, 1]) for (const temp of [5, 25, 40, 50]) for (const colour of COLOUR_IDS) {
    const p = P(d, co2, temp, colour);
    assert.equal(countOf(p), Math.round(rate(conditions(p)).rate));
    assert.ok(Math.abs(countOf(p) - rate(conditions(p)).rate) <= 0.5);
    assert.ok(countOf(p) >= 0 && countOf(p) <= 60); // the tube and the graph both end at 60
  }
});

test("bubbles leave the stem evenly and exactly n of them in the minute", () => {
  for (const n of [0, 1, 5, 16, 60]) {
    assert.equal(countedBy(n, 0), 0);
    assert.equal(countedBy(n, 60), n);
    let last = 0;
    for (let t = 0; t <= 60; t += 0.05) { const k = countedBy(n, t); assert.ok(k >= last && k <= last + 1); last = k; }
  }
  assert.equal(countedBy(16, 30), 8);
});

test("in the dark nothing bubbles, and the words do not kill the plant", () => {
  const dark = P(0, 1, 30, "red");
  assert.equal(countOf(dark), 0);
  const text = explain(P(20, 1, 30, "red"), dark);
  assert.match(text, /vẫn sống/);
  assert.match(text, /hô hấp, cả ngày lẫn đêm/);
  const s = { ...initialState(), lamp: false };
  assert.equal(settingOf(s).d, 0);
  assert.equal(rateNow(s).rate, 0);
});

// ---------- tools ----------
test("tools: spoon, warm water, ice, boiled water stay inside their ranges", () => {
  const s = initialState();
  assert.ok(applyTool(s, "soda"));
  assert.equal(s.co2, 0.3); // not 0,30000000000000004
  for (let i = 0; i < 20; i++) applyTool(s, "soda");
  assert.equal(s.co2, CO2.max);
  assert.equal(applyTool(s, "soda"), false);
  assert.ok(applyTool(s, "water"));
  assert.equal(s.co2, 0);
  assert.equal(countOf(settingOf(s)), 0); // no CO₂, no photosynthesis
  assert.equal(applyTool(s, "water"), false);
  applyTool(s, "ice");
  assert.equal(s.temp, 20);
  for (let i = 0; i < 20; i++) applyTool(s, "ice");
  assert.equal(s.temp, TEMP.min);
  for (const id of ["none", "__proto__", "toString", undefined]) assert.equal(applyTool(s, id), false);
});

test("40 °C is recovered from, 45 °C is not until the sprig is replaced", () => {
  const s = { ...initialState(), distance: 20, co2: 1, temp: 35 };
  const good = rateNow({ ...s, temp: 30 }).rate;
  applyTool(s, "warm"); // 40
  assert.equal(s.damaged, false);
  applyTool(s, "ice"); applyTool(s, "ice"); // 30
  close(rateNow(s).rate, good);
  for (let i = 0; i < 3; i++) applyTool(s, "warm"); // 45
  assert.equal(s.temp, T_DAMAGE);
  assert.equal(s.damaged, true);
  // while it is still that hot the damaged sprig gives what the model says for 45 °C
  close(rateNow(s).rate, rate(conditions(settingOf(s))).rate);
  assert.equal(canCount(s), true);
  for (let i = 0; i < 3; i++) applyTool(s, "ice"); // 30 again
  assert.ok(rateNow(s).rate < 1, "cooling does not repair it");
  assert.equal(canCount(s), false); // so no point off the curve can get into the notebook
  newSprig(s);
  close(rateNow(s).rate, good);
  assert.equal(canCount(s), true);
  s.temp = 50; newSprig(s);
  assert.equal(s.damaged, true); // a new one put into hot water is damaged as well
});

// ---------- the notebook ----------
test("changes names what differs; two lamps off are the same whatever the distance", () => {
  assert.deepEqual(changes(P(35, 0.2, 25), P(20, 0.2, 25)), ["light"]);
  assert.deepEqual(changes(P(35, 0.2, 25), P(20, 0.3, 30, "red")), KEYS);
  assert.deepEqual(changes(P(35, 0.2, 25), P(35, 0.2, 25)), []);
  const s = { ...initialState(), lamp: false };
  assert.deepEqual(changes(settingOf(s), settingOf({ ...s, distance: 50 })), []);
});

test("record keeps the fair comparison, replaces repeats and turns to the right page", () => {
  const s = initialState();
  applyTool(s, "soda");
  let r = record(s);
  assert.deepEqual(r.changed, ["co2"]);
  assert.equal(r.again, false);
  assert.equal(s.axis, "co2");
  assert.equal(s.points.length, 4);
  r = record(s); // the same again
  assert.deepEqual([r.changed, r.again, s.points.length], [[], true, 4]);
  s.temp = 30; s.distance = 20; s.axis = "colour";
  assert.deepEqual(record(s).changed, ["light", "temp"]);
  assert.equal(s.axis, "colour"); // an unfair comparison has no page of its own
  for (let i = 0; i < 60; i++) { s.distance = 20 + (i % 41); s.co2 = (i % 11) / 10; record(s); }
  assert.ok(s.points.length <= MAX_POINTS);
});

test("a fair series contains only points that differ in the axis quantity", () => {
  const ref = P(20, 0.3, 25);
  const points = [P(60, 0.3, 25), P(20, 0.3, 25), P(20, 0.8, 25), P(35, 0.3, 25), P(35, 0.3, 30)];
  assert.deepEqual(series(points, ref, "light").map(p => p.d), [60, 35, 20]); // dim to bright
  assert.deepEqual(series(points, ref, "co2").map(p => p.co2), [0.3, 0.8]);
  assert.deepEqual(series(points, ref, "temp").length, 1);
  close(axisValue(P(40, 0, 0), "light"), 25);
  // every measured point lies on the theoretical curve to within half a bubble
  for (const p of series(points, ref, "light")) {
    const c = curve(conditions(ref), "light", 1000).reduce((a, b) => (Math.abs(b[0] - lightAt(p.d)) < Math.abs(a[0] - lightAt(p.d)) ? b : a));
    assert.ok(Math.abs(c[1] - countOf(p)) <= 0.55);
  }
});

// ---------- words ----------
test("changing two things at once is pointed out, before and after the count", () => {
  const a = P(35, 0.2, 25), b = P(20, 0.4, 25);
  assert.match(describeChange(a, b), /đổi 2 thứ cùng lúc \(đèn, CO₂\)/);
  assert.match(explain(a, b), /chưa biết nhờ thứ nào/);
  assert.match(describeChange(a, P(20, 0.2, 25)), /mạnh gấp 3,1 lần/);
  assert.match(describeChange(P(20, 0.2, 25), P(40, 0.2, 25)), /yếu đi 4 lần/);
  assert.equal(describeChange(a, a), "");
});

test("explanations agree with the model for every single change", () => {
  const said = { light: 0, co2: 1, temp: 2, colour: 0 };
  const all = [];
  for (const d of [20, 24, 28, 35, 45, 60]) for (const co2 of [0.1, 0.2, 0.4, 0.8]) for (const temp of [10, 20, 25, 30, 35, 40]) for (const c of COLOUR_IDS) all.push(P(d, co2, temp, c));
  let seen = 0;
  for (const a of all) for (const b of all) {
    const list = changes(a, b);
    if (list.length !== 1) continue;
    seen++;
    const [k] = list, text = explain(a, b), n = countOf(b), m = countOf(a);
    const slot = said[k], limA = rate(conditions(a)).limiting, limB = rate(conditions(b)).limiting;
    if (n > m) { assert.equal(limA, slot, text); assert.match(text, /tăng|lên/); }
    if (n < m) { assert.equal(limB, slot, text); assert.match(text, /giảm|còn|tụt/); }
    if (n === m) {
      assert.match(text, new RegExp(`${n}`));
      // "something else holds the plant back" is only said when it is true of at least one of the two
      if (/[Tt]hứ (khác|gì)/.test(text)) assert.ok(limA !== slot || limB !== slot, text);
    }
  }
  assert.ok(seen > 5000);
});

test("green is called the least effective, never useless", () => {
  const text = explain(P(20, 1, 25, "white"), P(20, 1, 25, "green"));
  assert.match(text, /không phải bằng 0/);
  assert.equal(countOf(P(20, 1, 25, "green")), 15);
});

// ---------- missions ----------
test("mission 1: every beaker has its own limiting factor, and raising that one solves it", () => {
  const solve = [s => { s.distance = 20; record(s); assert.equal(missionMet(s, "case"), false, "more light does not help"); applyTool(s, "soda"); }, s => applyTool(s, "warm"), s => { s.colour = "red"; }, s => applyTool(s, "ice")];
  const factor = [1, 2, 0, 2];
  const s = initialState();
  CASES.forEach((c, i) => {
    assert.equal(s.caseNo, i + 1);
    assert.equal(missionMet(s, "case"), false, "not solved by the points it starts with");
    assert.equal(caseStart(s), countOf(c));
    if (i) assert.equal(rate(conditions(c)).limiting, factor[i]);
    // no other single step raises the count (beaker 1 starts light-limited by a hair: 15,67 against 16)
    if (i !== 2) assert.ok(countOf({ ...c, d: 20 }) < caseStart(s) + 3);
    solve[i](s);
    record(s);
    assert.equal(missionMet(s, "case"), true);
    nextCase(s);
    assert.equal(s.damaged, false);
  });
  assert.equal(s.caseNo, 1); // back to the first
});

test("mission 1 is not solved by two changes at once, nor by undoing one's own damage", () => {
  const s = initialState();
  s.distance = 20; s.co2 = 0.4;
  record(s);
  assert.ok(countOf(s.points.at(-1)) > 30);
  assert.equal(missionMet(s, "case"), false);
  startMission(s, "case");
  s.distance = 60; record(s);
  s.distance = 35; record(s); // up from 5 to 16, but only back to the start
  assert.equal(missionMet(s, "case"), false);
});

test("mission 2: the record needs all four: near, red, enough CO₂, warm", () => {
  const s = initialState();
  startMission(s, "record");
  assert.equal(missionMet(s, "record"), false);
  const best = { distance: 20, colour: "red", co2: 0.8, temp: 25 };
  const tryIt = extra => { const t = { ...s, ...best, ...extra, points: [] }; record(t); return missionMet(t, "record"); };
  assert.equal(tryIt({}), true);
  for (const worse of [{ distance: 25 }, { colour: "white" }, { colour: "blue" }, { co2: 0.6 }, { temp: 20 }, { temp: 35 }]) assert.equal(tryIt(worse), false, JSON.stringify(worse));
  assert.ok(countOf(P(20, 1, 30, "red")) >= TARGET);
});

test("mission 3: five fair counts that rise and fall", () => {
  const s = initialState();
  startMission(s, "curve");
  assert.deepEqual(s.points, []);
  assert.equal(missionMet(s, "curve"), false);
  for (const T of [10, 20, 25, 30]) { s.temp = T; record(s); assert.equal(missionMet(s, "curve"), false); }
  const four = structuredClone(s);
  s.temp = 40; record(s);
  assert.equal(missionMet(s, "curve"), true);
  assert.deepEqual(bestTemps(s), [25, 30]);
  four.temp = 40; four.co2 = 0.7; record(four); // the fifth point changes the CO₂ as well
  assert.equal(missionMet(four, "curve"), false);
  // five points that only rise do not show the optimum
  startMission(s, "curve");
  for (const T of [5, 10, 15, 20, 25]) { s.temp = T; record(s); }
  assert.equal(missionMet(s, "curve"), false);
  // starved of CO₂ the curve is cut flat, and no peak shows
  startMission(s, "curve");
  s.co2 = 0.1;
  for (const T of [10, 20, 25, 30, 40]) { s.temp = T; record(s); }
  assert.equal(missionMet(s, "curve"), false);
});

test("free play and unknown missions never count as solved", () => {
  const s = initialState();
  const before = JSON.stringify({ ...s, mission: "none" });
  startMission(s, "none");
  assert.equal(JSON.stringify(s), before); // keeps the bench as it is
  for (const id of ["none", "x", "__proto__"]) assert.equal(missionMet(s, id), false);
  startMission(s, "__proto__");
  assert.equal(s.mission, "none");
  assert.equal(missionMet({ ...s, points: [] }, "record"), false);
});

// ---------- untrusted state ----------
test("a saved state comes back unchanged", () => {
  const s = initialState();
  startMission(s, "record");
  s.distance = 20; record(s);
  s.colour = "red"; record(s);
  s.lamp = false; record(s);
  s.theory = true; s.doneCase = true; s.speed = 20;
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s);
});

test("forged state cannot break the bench or put false counts in the notebook", () => {
  const junk = [NaN, Infinity, -1e9, 1e9, "9", null, {}, [], true, undefined];
  for (const j of junk) {
    const all = Object.fromEntries(Object.keys(initialState()).map(k => [k, j]));
    const s = sanitize({ ...all, extra: 1, _run: { n: 99 } });
    assert.ok(s.distance >= DIST.min && s.distance <= DIST.max);
    assert.ok(s.co2 >= 0 && s.co2 <= 1 && s.temp >= TEMP.min && s.temp <= TEMP.max);
    assert.ok(Object.hasOwn(COLOURS, s.colour) && Object.hasOwn(MISSIONS, s.mission) && KEYS.includes(s.axis));
    assert.ok(Number.isInteger(s.caseNo) && CASES[s.caseNo - 1]);
    assert.ok(!("extra" in s) && !("_run" in s));
    assert.ok(Number.isFinite(rateNow(s).rate));
    nextCase(s);
  }
  const points = [
    { d: 20, co2: 0.2, temp: 25, colour: "white", count: 999 }, null, 7, { d: "20" }, { d: 20, co2: 0.2, temp: 25, colour: "__proto__" },
    { d: 20, co2: 0.2, temp: 25, colour: "white" }, { d: -5, co2: 9, temp: 1e9, colour: "red" }, { d: 33.4, co2: 0.24, temp: 22, colour: "blue" },
  ];
  assert.deepEqual(sanitize({ points }).points, [P(20, 0.2, 25), P(0, 1, 50, "red"), P(33, 0.2, 20, "blue")]);
  assert.equal(sanitize({ points: Array.from({ length: 9999 }, (_, i) => P(20 + (i % 41), (i % 11) / 10, 5, "white")) }).points.length, MAX_POINTS);
  assert.equal(sanitize({ temp: 50, damaged: false }).damaged, true); // a healthy sprig at 50 °C cannot be
});

test("every explanation is true: what it calls short or plenty agrees with the ceilings", () => {
  const values = { d: [0, 20, 25, 28, 35, 45, 50, 60], co2: [0, 0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1], temp: [5, 10, 20, 25, 30, 35, 40], colour: COLOUR_IDS };
  const says = [
    // [words, does it speak of the earlier setting?, which ceiling, must that ceiling be the lowest?]
    [/lúc nãy cây đang thiếu ánh sáng/, true, 0, true],
    [/bây giờ cây thiếu ánh sáng/, false, 0, true],
    [/không thiếu ánh sáng nữa|ánh sáng đang thừa|đang có đủ ánh sáng/, false, 0, false],
    [/ánh sáng bây giờ chỉ vừa đủ/, false, 0, true],
    [/lúc nãy cây đang thiếu CO₂/, true, 1, true],
    [/bây giờ cây thiếu CO₂|CO₂ bây giờ chỉ vừa đủ/, false, 1, true],
    [/CO₂ đang đủ dùng/, false, 1, false],
    [/lúc nãy lạnh quá|lúc nãy nóng quá/, true, 2, true],
    [/^Nóng quá|nhiệt độ này chỉ vừa đủ/, false, 2, true],
    [/nhiệt độ này đang ổn/, false, 2, false],
  ];
  const lowest = p => rate(conditions(p)).limiting;
  const met = says.map(() => 0);
  for (const d of values.d) for (const co2 of values.co2) for (const temp of values.temp) for (const colour of values.colour) {
    const p = { d, co2, temp, colour };
    for (const [key, list] of Object.entries(values)) for (const v of list) {
      const q = { ...p, [key]: v };
      const text = explain(p, q);
      assert.doesNotMatch(text, /undefined|NaN/);
      if (v === p[key] || !q.d || !q.co2) continue;
      says.forEach(([words, earlier, ceiling, isLowest], i) => {
        if (!words.test(text)) return;
        met[i]++;
        if ((lowest(earlier ? p : q) === ceiling) !== isLowest) assert.fail(`${JSON.stringify(p)} -> ${JSON.stringify(q)}: ${text}`);
      });
    }
  }
  met.forEach((n, i) => assert.ok(n > 0, `never said: ${says[i][0]}`));
});
