import test from "node:test";
import assert from "node:assert/strict";
import {
  PIECES, KINDS, ORGANS, ENZYMES, TOTAL, JOBS, BITE, WET_CHEWS, CHEW_MAX, RING, CHYME, MIX, PEPSIN_CUTS, FAT, SQUEEZES, TUBES, FOLD, SENT, DOOR,
  DISHES, DISH_IDS, PLATE_MAX, GLASS, TROUBLES, LEFT_OPTIONS, STOPS, MESSAGES,
  initialState, sanitize, beads, worksAt, guess, guessOf, started, evidence, verdict, missionMet, talk, jobOf,
  biteNow, crumbs, tasted, isSweet, pour, chew, newBite, squeeze, newBolus, flip, closeLid,
  stomachNow, addToStomach, churn, tryStomachWall, newChyme,
  surface, droplets, fatCut, tubeKind, tubeDone, tubeResult, tubesSeen, addToTube, squeezeTube, newTube, tryDuct,
  area, absorbedOf, isFlat, isFull, pull, pulledAll, sendWave,
  plateOf, togglePlate, mealOf, hidden, trip, leftKinds, answerOf, eat, finishMeal, newMeal, caption, mealWhy,
} from "./model.js";

const organ = id => ORGANS.find(o => o.id === id);
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const with_ = more => ({ ...initialState(), ...more });
const times = (n, f) => { for (let i = 0; i < n; i++) f(i); };
const whole = c => KINDS.every(k => Number.isInteger(c[k]) && c[k] >= 0);
/** Every tray the learner can lay. */
const PLATES = (() => {
  const out = [];
  const go = (from, ids) => { if (ids.length) out.push(ids); if (ids.length < PLATE_MAX) for (let i = from; i < DISH_IDS.length; i++) go(i + 1, [...ids, DISH_IDS[i]]); };
  go(0, []);
  return out;
})();
const TROUBLE_IDS = Object.keys(TROUBLES);

// ---------- the science table ----------
test("enzyme, organ, substrate and product table", () => {
  const table = Object.fromEntries(ENZYMES.map(e => [e.id, `${e.organ}: ${e.from} -> ${Object.entries(e.into).map(([k, n]) => n + k).join("+")}`]));
  assert.deepEqual(table, {
    "amylase-nuoc-bot": "mieng: T -> 2M", // starch -> maltose
    pepsin: "da-day: P -> 2K", // protein -> short chains
    "amylase-tuy": "ruot-non: T -> 2M",
    trypsin: "ruot-non: P -> 2K",
    lipase: "ruot-non: L -> 1Y+3F", // fat -> glycerol + fatty acids
    maltase: "ruot-non: M -> 2G",
    peptidase: "ruot-non: K -> 2A",
    lactase: "ruot-non: S -> 2G",
  });
  for (const e of ENZYMES) assert.equal(PIECES[e.from].beads, Object.entries(e.into).reduce((n, [k, m]) => n + m * PIECES[k].beads, 0), `${e.id} keeps every bead`);
  assert.equal(ENZYMES.some(e => e.organ === "ruot-gia"), false); // no digestive enzyme in the large intestine
  assert.equal(ENZYMES.some(e => /mật|gan/i.test(`${e.name} ${e.gland}`)), false); // bile is no enzyme, the liver makes none here
});

test("pH of each organ, and every enzyme works at the pH of its own organ", () => {
  assert.deepEqual(ORGANS.map(o => [o.id, o.pH]), [["mieng", 7.2], ["da-day", 2], ["ruot-non", 8], ["ruot-gia", 6.5]]);
  for (const e of ENZYMES) assert.ok(worksAt(e, organ(e.organ)), e.id);
  assert.equal(worksAt(ENZYMES.find(e => e.id === "pepsin"), organ("ruot-non")), false); // acid enzyme, alkaline organ
  for (const e of ENZYMES.filter(e => e.organ === "ruot-non")) assert.equal(worksAt(e, organ("da-day")), false);
});

test("typical time in each organ", () => {
  assert.deepEqual(ORGANS.map(o => o.hours), [1 / 60, 4, 4, 15]);
  near(TOTAL, 23 + 1 / 60);
  for (const o of ORGANS) assert.match(o.time, /^khoảng/);
  for (const j of [1, 2, 3, 5]) assert.match(JOBS[j - 1].time, /^khoảng/);
});

// ---------- 1. mouth ----------
test("chewing alone never makes sugar; saliva turns part of the starch into maltose", () => {
  for (const liquid of ["water", "saliva"]) {
    const s = with_({ g1: 1 });
    assert.equal(pour(s, liquid), true);
    assert.equal(pour(s, "saliva"), false); // one liquid per bite
    times(WET_CHEWS, i => { assert.equal(tasted(s), false, `chew ${i}`); assert.equal(chew(s), true); assert.equal(beads(biteNow(s)), beads(BITE)); });
    assert.equal(tasted(s), true);
    assert.equal(chew(s), false);
    assert.equal(isSweet(s), liquid === "saliva");
    assert.deepEqual([biteNow(s).T, biteNow(s).M], liquid === "saliva" ? [4, 4] : [6, 0]);
    assert.deepEqual([s.sawWater, s.sawSaliva], [liquid === "water", liquid === "saliva"]);
    assert.equal(biteNow(s).G, 0); // maltose, not glucose yet
  }
});

test("dry chewing breaks the bread into more lumps but is never tasted", () => {
  const s = with_({ g1: 2 });
  let last = crumbs(s);
  times(WET_CHEWS, () => { assert.ok(chew(s)); assert.ok(crumbs(s) > last); last = crumbs(s); });
  assert.equal(chew(s), false); // it needs a liquid now
  assert.equal(tasted(s), false);
  assert.equal(isSweet(s), false);
  pour(s, "saliva");
  times(WET_CHEWS, () => chew(s));
  assert.ok(isSweet(s) && s.chews <= CHEW_MAX);
  newBite(s);
  assert.deepEqual([s.liquid, s.chews, s.wet, s.sawSaliva], ["none", 0, 0, true]);
});

// ---------- 2. oesophagus ----------
test("a squeeze behind the bite pushes it on, in front pushes it back, elsewhere does nothing", () => {
  const s = with_({ g2: 1, lid: true });
  assert.equal(squeeze(s, 0, 0.4), "push");
  near(s.bolus, 0.4 + RING);
  assert.equal(squeeze(s, 0.4, 0.2), ""); // the ring goes back behind it: the bite stays where it is
  near(s.bolus, 0.4 + RING);
  assert.equal(squeeze(s, 0.9, 0.95), ""); // in front, moving away
  assert.equal(squeeze(s, 0.9, 0.3), "back");
  near(s.bolus, 0.3 - RING);
  assert.equal(squeeze(s, 0, 1), "arrived");
  assert.equal(s.bolus, 1);
  assert.equal(squeeze(s, 1, 0), "");
});

test("the bite travels just as well upside down, and never moves without a squeeze", () => {
  const roads = [false, true].map(upside => {
    const s = with_({ g2: 2, upside, lid: true });
    const road = [];
    for (let r = 0; s.bolus < 1; r += 0.1) { squeeze(s, r, r + 0.1); road.push(s.bolus); assert.ok(road.length < 20); }
    assert.deepEqual([s.sawUp, s.sawFlip], [!upside, upside]);
    return road;
  });
  assert.deepEqual(roads[0], roads[1]);
});

test("swallowing with the airway open makes the child cough; turning over starts a fresh bite", () => {
  const s = with_({ g2: 1 });
  assert.equal(squeeze(s, 0, 0.3), "cough");
  assert.deepEqual([s.bolus, s.coughs], [0, 1]);
  assert.equal(closeLid(s), true);
  assert.equal(closeLid(s), false);
  assert.equal(squeeze(s, 0, 0.8), "push");
  assert.equal(flip(s), true);
  assert.deepEqual([s.upside, s.bolus, s.lid], [true, 0, false]);
  newBolus(s);
  assert.equal(s.upside, true);
});

// ---------- 3. stomach ----------
test("the stomach cuts part of the protein, into short chains, and only with HCl and pepsin together", () => {
  assert.ok(PEPSIN_CUTS > 0 && PEPSIN_CUTS < CHYME.P); // a part, not all
  for (const [acid, pepsin, says] of [[false, false, "noJuice"], [true, false, "noPepsin"], [false, true, "noAcid"]]) {
    const s = with_({ g3: 1, acid, pepsin });
    times(20, () => assert.equal(churn(s), says));
    assert.deepEqual(stomachNow(s), CHYME);
    assert.equal(s.sawMix, false);
  }
  const s = with_({ g3: 1 });
  addToStomach(s, "acid"); addToStomach(s, "pepsin");
  assert.equal(addToStomach(s, "acid"), false);
  times(MIX - 1, () => { assert.equal(churn(s), "churned"); assert.equal(beads(stomachNow(s)), beads(CHYME)); });
  assert.equal(churn(s), "mixed");
  assert.equal(churn(s), "");
  const c = stomachNow(s);
  assert.deepEqual([c.P, c.K, c.A], [CHYME.P - PEPSIN_CUTS, 2 * PEPSIN_CUTS, 0]);
  for (const k of ["T", "M", "L", "X", "N", "V"]) assert.equal(c[k], CHYME[k], `${k} is untouched`);
  newChyme(s);
  assert.deepEqual(stomachNow(s), CHYME);
});

// ---------- 4. duodenum ----------
test("bile cuts nothing, it halves the droplets: same volume, twice the surface each time", () => {
  for (let n = 0; n <= SQUEEZES; n++) {
    const s = { bile: true, lipase: false, squeezes: n };
    assert.equal(fatCut(s), 0);
    near(surface(s), 2 ** n);
    // n droplets of diameter d: volume ∝ N·d³ stays, surface ∝ N·d²
    const d = 1 / 2 ** n;
    near(droplets(s) * d ** 3, 1);
    near(droplets(s) * d ** 2, surface(s));
    assert.equal(surface({ ...s, bile: false }), 1);
  }
});

test("lipase works at the surface: little on one big drop, most of the fat once bile has split it", () => {
  assert.deepEqual(TUBES.map(t => tubeResult(t.id)), [0, 1, 7]);
  let last = 0;
  for (let n = 0; n <= SQUEEZES; n++) {
    const both = fatCut({ bile: true, lipase: true, squeezes: n }), alone = fatCut({ bile: false, lipase: true, squeezes: n });
    assert.ok(both >= alone && both >= last && both <= FAT);
    last = both;
  }
  // the count agrees with the formula: share = 1 − e^(−0,07·Σ surface)
  near(FAT * (1 - Math.exp(-0.07 * (2 + 4 + 8 + 16))), 7.02, 0.01);
  near(FAT * (1 - Math.exp(-0.07 * 4)), 1.95, 0.01);
});

test("each tube is recorded once it has been squeezed four times; a new juice means fresh fat", () => {
  const s = with_({ g4: 2 });
  assert.equal(addToTube(s, "bile"), "added");
  times(SQUEEZES, () => assert.equal(squeezeTube(s), true));
  assert.equal(squeezeTube(s), false);
  assert.deepEqual([s.sawBile, s.sawLipase, s.sawBoth, tubeDone(s)], [true, false, false, true]);
  assert.equal(addToTube(s, "lipase"), "fresh");
  assert.deepEqual([s.squeezes, tubeKind(s)], [0, "both"]);
  times(SQUEEZES, () => squeezeTube(s));
  assert.deepEqual([s.sawLipase, s.sawBoth], [false, true]);
  newTube(s);
  times(SQUEEZES, () => squeezeTube(s)); // plain squeezing proves nothing
  assert.equal(s.sawLipase, false);
  assert.equal(addToTube(s, "water"), "");
});

// ---------- 5. villi ----------
test("folds × 3, villi × 10, microvilli × 20 make about 600 times the surface of a smooth tube", () => {
  assert.equal(FOLD.folds * FOLD.villi * FOLD.micro, 600);
  assert.equal(area(100), 600);
  assert.equal(area(0), FOLD.micro); // pressed flat, the cells still carry their microvilli
  assert.equal(area(-50), area(0));
  assert.equal(area(1e9), area(100));
});

test("absorption rises with the surface: nearly all with villi up, a small part when flat", () => {
  let last = 0;
  for (let f = 0; f <= 100; f++) { const n = absorbedOf(f); assert.ok(Number.isInteger(n) && n >= last && n <= SENT); last = n; }
  assert.deepEqual([absorbedOf(0), absorbedOf(100)], [2, 23]);
  assert.ok(absorbedOf(0) / SENT < 0.25 && absorbedOf(100) / SENT > 0.9); // "chỉ một ít", "gần hết"
});

test("sugar and amino acids go to the blood, fatty acids to the lymph, starch and fibre nowhere", () => {
  assert.deepEqual(DOOR, { G: "blood", A: "blood", F: "lymph" });
  const s = with_({ g5: 1 });
  assert.equal(pull(s, "G", "lymph"), "notLymph");
  assert.equal(pull(s, "F", "blood"), "fatNotBlood");
  assert.equal(pull(s, "T", "blood"), "tooBig");
  assert.equal(pull(s, "X", "lymph"), "fibre");
  assert.equal(pulledAll(s), false);
  assert.deepEqual([pull(s, "G", "blood"), pull(s, "A", "blood"), pull(s, "F", "lymph")], ["in", "in", "in"]);
  assert.equal(pulledAll(s), true);
});

// ---------- 6. the whole meal ----------
test("every bead of every meal is somewhere at every stop, for every trouble", () => {
  for (const ids of PLATES) for (const trouble of TROUBLE_IDS) {
    const { steps, total, end } = trip(ids, trouble);
    assert.deepEqual(steps.map(q => q.id), STOPS);
    for (const q of steps) {
      for (const place of ["gut", "blood", "lymph", "out"]) assert.ok(whole(q[place]), `${ids} ${trouble} ${q.id} ${place}`);
      assert.equal(beads(q.gut) + beads(q.blood) + beads(q.lymph) + beads(q.out), total, `${ids} ${trouble} ${q.id}`);
    }
    assert.equal(beads(end.gut), 0);
    assert.equal(end.out.X, mealOf(ids).X); // all the fibre, and never any in the blood
  }
});

test("nothing is absorbed before the small intestine; there, nutrients; water mostly there, the rest in the large", () => {
  for (const ids of PLATES) for (const trouble of TROUBLE_IDS) {
    const { steps, waterLarge } = trip(ids, trouble), at = id => steps[STOPS.indexOf(id)];
    for (const id of ["an", "mieng", "thuc-quan", "da-day", "ta-trang"]) assert.equal(beads(at(id).blood) + beads(at(id).lymph), 0);
    const small = at("ruot-non"), large = at("ruot-gia");
    assert.ok(small.blood.N > 5 * waterLarge && waterLarge >= 1 && large.gut.N >= 1);
    assert.equal(large.blood.N - small.blood.N, waterLarge);
    for (const k of KINDS) if (k !== "N") assert.equal(large.blood[k], small.blood[k]); // only water is taken up in the large intestine
    assert.deepEqual(large.lymph, small.lymph);
    for (const k of KINDS) if (!["G", "A", "Y", "V", "N"].includes(k)) assert.equal(large.blood[k], 0, `${k} in the blood`);
    for (const k of KINDS) if (k !== "F") assert.equal(large.lymph[k], 0, `${k} in the lymph`);
    if (small.lymph.F) assert.ok(small.lymph.F > small.blood.Y); // most of what fat becomes takes the lymph
    // the large intestine cuts nothing
    for (const k of ["T", "M", "S", "P", "K", "L"]) assert.equal(large.gut[k], small.gut[k]);
  }
});

test("mouth and stomach only start the job", () => {
  for (const ids of PLATES) {
    const { steps } = trip(ids), m = steps[1].gut, d = steps[3].gut, start = steps[0].gut;
    assert.equal(m.G, start.G); assert.equal(d.G, start.G); assert.equal(d.A, 0); assert.equal(d.F, 0);
    assert.equal(m.P, start.P); assert.equal(d.L, start.L); assert.equal(d.T, m.T);
    if (start.T) assert.ok(m.T > 0 && m.T < start.T, "a part of the starch");
    if (start.P) assert.ok(d.P > 0 && d.P < start.P, "a part of the protein");
  }
});

test("a healthy tract leaves only fibre, a little water; without a stomach the result is the same", () => {
  for (const ids of PLATES) for (const trouble of ["none", "stomach"]) {
    const { left, end } = trip(ids, trouble);
    assert.deepEqual(left, { T: 0, P: 0, L: 0, S: 0 });
    assert.deepEqual(KINDS.filter(k => end.out[k] > 0 && !["N", "X"].includes(k)), []);
    assert.equal(answerOf(ids, trouble), "none");
  }
});

test("each missing worker leaves exactly what depends on it", () => {
  for (const ids of PLATES) {
    const m = mealOf(ids);
    assert.deepEqual(leftKinds(trip(ids, "bile").left), m.L ? ["L"] : []);
    assert.deepEqual(leftKinds(trip(ids, "lactase").left), m.S ? ["S"] : []);
    assert.deepEqual(leftKinds(trip(ids, "pancreas").left), ["T", "P", "L"].filter(k => m[k]));
    const h = hidden(ids), g = trip(ids, "gulp").left;
    assert.deepEqual([g.T, g.P, g.L, g.S], [h.T, h.P, h.L, 0]);
  }
  assert.equal(answerOf(["sua"], "lactase"), "S");
  assert.equal(answerOf(["com"], "pancreas"), "T");
  assert.equal(answerOf(["banhmi", "trung", "rau"], "pancreas"), "many");
  assert.equal(answerOf(["rau", "dua"], "pancreas"), "none");
  assert.equal(LEFT_OPTIONS.length, new Set(LEFT_OPTIONS.map(o => o.value)).size);
  for (const ids of PLATES) for (const t of TROUBLE_IDS) assert.ok(LEFT_OPTIONS.some(o => o.value === answerOf(ids, t)));
});

test("the sentences about a meal say what the model did, for every meal and every trouble", () => {
  for (const ids of PLATES) for (const trouble of TROUBLE_IDS) {
    const { steps, left, waterLarge, end } = trip(ids, trouble), start = steps[0].gut, cap = i => caption(ids, trouble, i);
    const all = [...STOPS.map((_, i) => cap(i)), mealWhy(ids, trouble)];
    for (const text of all) { assert.doesNotMatch(text, /undefined|NaN|null|\b0\/|enzim/); assert.ok(text.length <= 160, `${text.length}: ${text}`); }
    const mouth = cap(1);
    if (trouble !== "gulp") { if (start.T) assert.match(mouth, new RegExp(`${start.T - steps[1].gut.T}/${start.T} chuỗi tinh bột`)); else assert.match(mouth, /không có tinh bột/); }
    const stomach = cap(3);
    if (trouble === "stomach") assert.match(stomach, /Không có dạ dày/);
    else if (start.P && steps[2].gut.P === steps[3].gut.P) assert.ok(trouble === "gulp" && /chưa cắt được chuỗi nào/.test(stomach), stomach);
    else if (start.P) assert.match(stomach, new RegExp(`${steps[2].gut.P - steps[3].gut.P}/${start.P} chuỗi protein`));
    else assert.match(stomach, /không có protein/);
    const stuck = leftKinds(steps[4].gut);
    if (stuck.length) for (const k of stuck) assert.ok(cap(4).includes(PIECES[k].name)); else assert.match(cap(4), /Mọi chuỗi enzyme cắt được/);
    assert.equal(/bạch huyết/.test(cap(5)), steps[5].lymph.F > 0);
    assert.match(cap(6), new RegExp(`thêm ${waterLarge} giọt`));
    const why = mealWhy(ids, trouble), kinds = leftKinds(left);
    for (const k of kinds) assert.ok(why.includes(`${left[k]}/${start[k]} ${PIECES[k].name}`), why);
    if (!kinds.length) assert.match(why, /không gì lọt|Không gì lọt|không lọt gì|cũng không sao/);
    if (/chất xơ/.test(why)) assert.ok(end.out.X > 0, why);
  }
});

test("the tray holds one to three different dishes and is closed while eating", () => {
  const s = initialState();
  assert.equal(plateOf(s).length, 3);
  assert.equal(togglePlate(s, "sua"), "full");
  assert.equal(togglePlate(s, "trung"), "off");
  assert.equal(togglePlate(s, "sua", true), "on");
  assert.equal(togglePlate(s, "sua", true), "");
  assert.equal(togglePlate(s, "toString"), "");
  assert.deepEqual(plateOf(s), ["banhmi", "rau", "sua"]);
  assert.equal(eat(s), false); // no guess yet
  s.g6 = "none";
  assert.equal(eat(s), true);
  assert.equal(togglePlate(s, "sua"), "");
  assert.ok(finishMeal(s));
  assert.equal(finishMeal(s), null);
  assert.deepEqual([s.sawNormal, s.sawNoStomach, s.sawOther, s.phase], [true, false, false, "end"]);
  newMeal(s);
  assert.deepEqual([s.phase, s.g6], ["set", "?"]);
  assert.equal(eat(with_({ plate: "", g6: "none" })), false);
  assert.equal(mealOf([]).N, GLASS);
});

// ---------- guesses, missions, words ----------
const DONE = {
  1: { sawWater: true, sawSaliva: true }, 2: { sawUp: true, sawFlip: true }, 3: { sawMix: true, sawWall: true },
  4: { sawBile: true, sawLipase: true, sawBoth: true, sawDuct: true }, 5: { inG: true, inA: true, inF: true, sawFull: true, sawFlat: true },
  6: { sawNormal: true, sawNoStomach: true, sawOther: true },
};
test("each mission needs every one of its experiments", () => {
  for (const [j, all] of Object.entries(DONE)) {
    assert.equal(missionMet(initialState(), +j), false);
    assert.equal(missionMet(with_(all), +j), true);
    for (const k of Object.keys(all)) assert.equal(missionMet(with_({ ...all, [k]: false }), +j), false, `${j} without ${k}`);
    for (const other of Object.keys(DONE)) if (other !== j) assert.equal(missionMet(with_(all), +other), false);
  }
});

test("no organ works before a guess, and the guess locks once the experiment has begun", () => {
  const s = initialState();
  const before = JSON.stringify(s);
  pour(s, "saliva"); chew(s); squeeze(s, 0, 1); flip(s); closeLid(s); addToStomach(s, "acid"); churn(s); tryStomachWall(s); addToTube(s, "bile"); squeezeTube(s); tryDuct(s); pull(s, "G", "blood"); sendWave(s);
  assert.equal(JSON.stringify(s), before);
  for (let j = 1; j <= 5; j++) { assert.equal(guess(s, j, 4), false); assert.equal(guess(s, j, 1), true); assert.equal(guess(s, j, 2), true); assert.equal(guessOf(s, j), 2); }
  chew(s);
  assert.equal(started(s, 1), true);
  assert.equal(guess(s, 1, 3), false);
  assert.equal(guess(s, 6, 1), false);
});

test("a guess is judged only by the experiment that settles it", () => {
  const key = { 1: DONE[1], 2: { sawFlip: true }, 3: { sawMix: true }, 4: { sawBile: true }, 5: { sawFlat: true } };
  for (let j = 1; j <= 5; j++) for (let n = 1; n <= 3; n++) {
    assert.equal(verdict(with_({ [`g${j}`]: n }), j), 0);
    assert.equal(verdict(with_({ [`g${j}`]: n, ...key[j] }), j), n === JOBS[j - 1].right ? 1 : -1);
    assert.equal(JOBS[j - 1].options.length, 3);
  }
  assert.equal(evidence(initialState(), 6), false);
});

test("before the guess the banner only asks: it gives no answer away", () => {
  for (let j = 1; j <= 5; j++) {
    const t = talk(with_({ job: j }));
    assert.equal(t.tone, "ask");
    assert.equal(t.text, JOBS[j - 1].ask);
    assert.match(t.text, /\?$/);
  }
  const ask = talk(with_({ job: 6, phase: "ask" }));
  assert.equal(ask.text, JOBS[5].ask);
});

// ---------- a learner who presses everything ----------
const seeded = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const FLAGS = Object.keys(initialState()).filter(k => /^(saw|in)/.test(k));
test("thousands of random actions: no throw, no lost bead, no flag ever forgotten, every sentence fits", () => {
  const rand = seeded(20), pick = list => list[Math.floor(rand() * list.length)];
  const words = new Set();
  for (let run = 0; run < 150; run++) {
    const s = initialState();
    for (let i = 0; i < 160; i++) {
      const kept = FLAGS.filter(k => s[k]);
      if (rand() < 0.12) s.job = 1 + Math.floor(rand() * 6);
      if (rand() < 0.2) guess(s, s.job, 1 + Math.floor(rand() * 3));
      pick([
        () => pour(s, pick(["water", "saliva"])), () => chew(s), () => rand() < 0.2 && newBite(s),
        () => closeLid(s), () => squeeze(s, rand(), rand()), () => rand() < 0.2 && flip(s), () => rand() < 0.1 && newBolus(s),
        () => addToStomach(s, pick(["acid", "pepsin"])), () => churn(s), () => tryStomachWall(s), () => rand() < 0.1 && newChyme(s),
        () => addToTube(s, pick(["bile", "lipase"])), () => squeezeTube(s), () => rand() < 0.2 && newTube(s), () => rand() < 0.1 && tryDuct(s),
        () => { if (s.g5) s.fold = pick([0, 0, 100, 100, Math.floor(rand() * 101)]); }, () => sendWave(s), () => pull(s, pick(["G", "A", "F", "T", "X"]), pick(["blood", "lymph"])),
        () => togglePlate(s, pick(DISH_IDS)), () => { if (s.phase === "set") s.trouble = pick(TROUBLE_IDS); }, () => { if (s.phase === "set" && s.plate) s.phase = "ask"; },
        () => { if (["set", "ask"].includes(s.phase)) s.g6 = pick(LEFT_OPTIONS).value; eat(s); }, () => finishMeal(s), () => rand() < 0.3 && newMeal(s),
      ])();
      for (const k of kept) assert.equal(s[k], true, `${k} was forgotten`);
      assert.equal(beads(biteNow(s)), beads(BITE));
      assert.equal(beads(stomachNow(s)), beads(CHYME));
      assert.ok(whole(biteNow(s)) && whole(stomachNow(s)));
      assert.ok(s.bolus >= 0 && s.bolus <= 1 && fatCut(s) >= 0 && fatCut(s) <= FAT);
      assert.ok(plateOf(s).length <= PLATE_MAX);
      for (let j = 1; j <= 6; j++) {
        const said = talk({ ...s, job: j }).text;
        words.add(said);
        assert.doesNotMatch(said, /undefined|NaN|null|enzim/);
        assert.ok(said.length > 8 && said.length <= 168, `${said.length}: ${said}`);
        if (/đoán đúng/.test(said) && j <= 5) assert.equal(verdict(s, j), 1);
        if (/Khác với em đoán/.test(said) && j <= 5) assert.equal(verdict(s, j), -1);
      }
      // what the host would store is what sanitize gives back
      if (s.phase !== "run" && !(s.phase === "ask" && s.g6 !== "?")) assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s);
    }
  }
  assert.ok(words.size > 60);
});

test("what the banner reports is what the model holds", () => {
  let s = with_({ job: 1, g1: 1, liquid: "saliva", wet: WET_CHEWS, chews: 6, sawSaliva: true });
  assert.match(talk(s).text, new RegExp(`${BITE.T - biteNow(s).T} trong ${BITE.T} chuỗi`));
  s = with_({ job: 1, g1: 1, liquid: "water", wet: WET_CHEWS, chews: 6, sawWater: true });
  assert.match(talk(s).text, new RegExp(`cả ${biteNow(s).T} chuỗi`));
  s = with_({ job: 3, g3: 1, acid: true, pepsin: true, mix: MIX, sawMix: true });
  assert.match(talk(s).text, new RegExp(`${CHYME.P - stomachNow(s).P} trong ${CHYME.P} chuỗi`));
  for (const fold of [0, 5, 50, 95, 100]) {
    s = with_({ job: 5, g5: 1, fold, waveFold: fold, sawFlat: isFlat(fold), sawFull: isFull(fold) });
    assert.match(talk(s).text, new RegExp(`${absorbedOf(fold)}/${SENT} mảnh`));
  }
  for (const key of Object.keys(MESSAGES)) assert.equal(talk({ ...initialState(), _msg: key }).text, MESSAGES[key]);
  assert.equal(talk({ ...initialState(), _msg: "toString" }).text, JOBS[0].ask);
});

// ---------- forged state ----------
test("forged state is cut down to something playable", () => {
  const s = sanitize({
    job: 99, g1: 2.4, g2: -7, g3: "2", g4: Infinity, g5: 3, liquid: "beer", chews: 1e9, wet: 5, sawWater: 1, sawFlip: true, bolus: -3, mix: 6, acid: true,
    fold: 1e6, waveFold: NaN, plate: "trung,trung,ca,constructor,sua,rau", trouble: "__proto__", g6: ["T"], phase: "run", sawNormal: "yes", _won: { none: true }, evil: 1,
  });
  assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort());
  assert.deepEqual([s.job, s.g1, s.g2, s.g3, s.g4, s.g5], [6, 2, 0, 0, 0, 3]);
  assert.deepEqual([s.liquid, s.chews, s.wet, s.sawWater], ["none", WET_CHEWS, 0, false]);
  assert.equal(s.sawFlip, false); // no result without a guess
  assert.deepEqual([s.mix, s.acid, s.fold, s.waveFold], [0, false, 100, -1]);
  assert.deepEqual([s.plate, s.trouble, s.g6, s.phase, s.sawNormal], ["trung,ca,sua", "none", "?", "set", false]);
  assert.deepEqual(sanitize(initialState()), initialState());
  for (const junk of [null, 5, "x", [], undefined]) assert.deepEqual(sanitize(junk), initialState());
  assert.equal(sanitize({ phase: "end" }).phase, "set"); // no result without a guess
  assert.equal(sanitize({ plate: "", phase: "ask" }).phase, "set");
  assert.equal(jobOf({ job: 77 }), JOBS[0]);
});

test("random junk never crashes a public function", () => {
  const rand = seeded(7), junk = [null, undefined, NaN, Infinity, -1, 0, 1, 2.5, 1e9, "", "T", "banhmi", "none", true, false, [], {}, "sua,lac"];
  for (let i = 0; i < 4000; i++) {
    const raw = {};
    for (const k of Object.keys(initialState())) if (rand() < 0.6) raw[k] = junk[Math.floor(rand() * junk.length)];
    const s = sanitize(raw);
    assert.deepEqual(sanitize(s), s); // stable
    for (let j = 1; j <= 6; j++) { assert.ok(talk({ ...s, job: j }).text); missionMet(s, j); }
    assert.equal(beads(biteNow(s)), beads(BITE));
    assert.equal(beads(stomachNow(s)), beads(CHYME));
    trip(plateOf(s), s.trouble);
    for (const v of Object.values(s)) assert.ok(typeof v !== "number" || Number.isFinite(v));
  }
});
