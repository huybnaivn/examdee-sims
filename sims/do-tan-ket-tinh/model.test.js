import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TEMPS, SOLUTES, GAS, AIR_SHARE, STATUS, BENCH, TANK, SPOONS, HANGS, MISSIONS, ORDERS, WANT, JARS, MIX_COUNT, QUESTIONS, DOMES, LIMITS, MIN_CRYSTAL,
  initialState, sanitize, solubility, gasSolubility, airOxygen, capacity, analyse, hydrateMass, soluteKey, saltName, traceKey,
  solidOf, looseOf, capOf, strength, nowSolubility, isSettled, isStill, isWaiting, hasNucleus, statusOf, dissolveRate, advance, settle, speed,
  addTrace, isTraced, isKnown, addSalt, changeWater, setTarget, setTank, canSwapHang, hangUp, dropSeed, freshBeaker, pickSalt, canHarvest, harvest,
  startMission, advanceTank, fishMood, missionMet, questionText, answerShown, setGuess, jarsCompared, judge, num, grams, verdictText, explain, tip,
  harvestText, safety, clock,
} from "./model.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
// the paper experiment: 100 g of KNO3 in 100 g of water, 60 °C then 20 °C, with a seed
const make = over => ({ solute: "KNO3", water: 100, added: 100, t1: 60, t2: 20, seed: true, ...over });
const beaker = over => Object.assign(initialState(), { added: 0, dissolved: 0, grown: 0, traced: sanitize({ traced: {} }).traced }, over);
const heat = (s, t, stir = 1) => (setTarget(s, t), settle(s, stir));
const PRINTABLE = /undefined|NaN|Infinity|null|\[object/;

// ---------- the data and the paper sums ----------
test("each curve passes through its table points and is linear between them", () => {
  for (const [key, o] of Object.entries(SOLUTES)) {
    assert.equal(o.table.length, TEMPS.length);
    TEMPS.forEach((t, i) => near(solubility(key, t), o.table[i]));
    for (let i = 0; i < TEMPS.length - 1; i++) {
      near(solubility(key, TEMPS[i] + 5), (o.table[i] + o.table[i + 1]) / 2);
      near(solubility(key, TEMPS[i] + 2.5), o.table[i] + 0.25 * (o.table[i + 1] - o.table[i]));
    }
  }
  TEMPS.forEach((t, i) => near(gasSolubility(t), GAS.table[i]));
  near(gasSolubility(25), (4.34 + 3.59) / 2);
});

test("textbook values: KNO3 at 20 °C and 60 °C, NaCl at 25 °C", () => {
  near(solubility("KNO3", 20), 31.6);
  near(solubility("KNO3", 60), 110);
  near(solubility("NaCl", 25), 36.15);
});

test("temperature outside 0–100 °C is clamped, unknown solute falls back", () => {
  near(solubility("KNO3", -40), 13.3);
  near(solubility("KNO3", 500), 246);
  near(solubility("nope", 20), 31.6);
  near(solubility("toString", 20), 31.6);
  assert.ok(Number.isFinite(solubility("KCl", NaN)));
});

test("solids dissolve better when hot; the gas dissolves worse", () => {
  for (const key of Object.keys(SOLUTES)) {
    for (let t = 0; t < 100; t += 1) assert.ok(solubility(key, t + 1) > solubility(key, t), `${key} at ${t}`);
  }
  for (let t = 0; t < 100; t += 1) assert.ok(gasSolubility(t + 1) < gasSolubility(t), `O2 at ${t}`);
  assert.ok(gasSolubility(100) >= 0);
});

test("NaCl changes little with temperature, KNO3 changes a lot", () => {
  const span = key => solubility(key, 100) - solubility(key, 0);
  assert.ok(span("NaCl") < 5);
  assert.ok(span("NaCl") / solubility("NaCl", 0) < 0.12);
  assert.ok(span("KNO3") > 200);
  assert.ok(span("KNO3") > 50 * span("NaCl"));
});

test("capacity scales with the mass of water", () => {
  near(capacity("KNO3", 100, 20), 31.6);
  near(capacity("KNO3", 200, 20), 63.2);
  near(capacity("KCl", 50, 40), 20);
});

test("cooling: crystallised = dissolved − S(t2)·m_water/100", () => {
  const a = analyse(make({ solute: "KNO3", water: 100, added: 100, t1: 60, t2: 20 }));
  near(a.dissolved1, 100);
  near(a.crystallised, 100 - 31.6);
  near(a.dissolved, 31.6);
  assert.equal(a.status, STATUS.saturated);
  // saturated at 60 °C in 200 g of water, cooled to 10 °C
  const b = analyse(make({ solute: "KNO3", water: 200, added: 220, t1: 60, t2: 10 }));
  near(b.dissolved1, 220);
  near(b.crystallised, 220 - 2 * 20.9);
  // for every solute, over a grid
  for (const solute of Object.keys(SOLUTES)) {
    for (const water of [50, 100, 150, 200]) {
      for (const added of [10, 60, 130, 250]) {
        for (const [t1, t2] of [[80, 20], [100, 0], [45, 35], [20, 20], [10, 70]]) {
          const r = analyse(make({ solute, water, added, t1, t2 }));
          const d1 = Math.min(added, capacity(solute, water, t1));
          near(r.dissolved1, d1);
          near(r.crystallised, Math.max(0, d1 - capacity(solute, water, t2)));
          near(r.dissolved + r.solid, added); // mass of solute is conserved
          assert.ok(r.crystallised >= 0 && r.solid >= 0 && r.dissolved >= 0);
          assert.ok(r.dissolved <= capacity(solute, water, t2) + 1e-9);
        }
      }
    }
  }
});

test("the excess that never dissolved at t1 is not counted as crystallised", () => {
  const a = analyse(make({ solute: "KCl", water: 100, added: 80, t1: 80, t2: 20 }));
  near(a.dissolved1, 51.1);
  near(a.undissolved1, 28.9);
  near(a.crystallised, 51.1 - 34);
  near(a.solid, 80 - 34);
});

test("NaCl gives almost no crystals on cooling, KNO3 gives many", () => {
  const nacl = analyse(make({ solute: "NaCl", added: 38, t1: 80, t2: 20 }));
  const kno3 = analyse(make({ solute: "KNO3", added: 160, t1: 80, t2: 20 }));
  near(nacl.crystallised, 2);
  near(kno3.crystallised, 128.4);
});

test("classification: unsaturated, saturated, supersaturated", () => {
  assert.equal(analyse(make({ added: 20, t1: 60, t2: 20 })).status, STATUS.unsaturated);
  assert.equal(analyse(make({ added: 31.6, t1: 60, t2: 20 })).status, STATUS.saturated);
  assert.equal(analyse(make({ added: 100, t1: 60, t2: 20 })).status, STATUS.saturated);
  // no seed crystal: everything stays dissolved above the curve
  const sup = analyse(make({ added: 100, t1: 60, t2: 20, seed: false }));
  assert.equal(sup.status, STATUS.supersaturated);
  near(sup.crystallised, 0);
  near(sup.dissolved, 100);
  assert.ok(sup.dissolved > sup.cap2);
  // undissolved solid left from t1 is a seed: no supersaturation possible
  const seeded = analyse(make({ added: 150, t1: 60, t2: 20, seed: false }));
  assert.equal(seeded.status, STATUS.saturated);
  near(seeded.crystallised, 110 - 31.6);
  // not below the curve: plain unsaturated even without seed
  assert.equal(analyse(make({ added: 20, t1: 60, t2: 20, seed: false })).status, STATUS.unsaturated);
});

test("heating instead of cooling crystallises nothing and may dissolve the rest", () => {
  const a = analyse(make({ solute: "KNO3", added: 100, t1: 20, t2: 60 }));
  near(a.dissolved1, 31.6);
  near(a.crystallised, 0);
  near(a.dissolved, 100);
  near(a.solid, 0);
});

test("forged state is clamped", () => {
  const a = analyse({ solute: "x", water: -5, added: 1e9, t1: 1e9, t2: -1e9, seed: true });
  assert.equal(a.key, "KNO3");
  assert.equal(a.water, 50);
  assert.equal(a.added, 250);
  for (const v of Object.values(a)) if (typeof v === "number") assert.ok(Number.isFinite(v) && v >= 0);
});

test("CuSO4·5H2O takes water with it: the balance of solute and water closes", () => {
  for (const water of [50, 100, 200]) for (const t of [0, 20, 40]) for (const added of [20, 40, 60, 110]) {
    const m = hydrateMass(added, water, t);
    if (added <= capacity("CuSO4", water, t)) { near(m, 0); continue; }
    const salt = (m * 159.6) / 249.7, bound = m - salt; // g of CuSO4 and of water inside the crystals
    assert.ok(salt <= added + 1e-9 && bound <= water + 1e-9);
    if (water - bound > 1e-6) near((added - salt) / (water - bound), solubility("CuSO4", t) / 100, 1e-9);
    assert.ok(m > added - capacity("CuSO4", water, t)); // heavier than the anhydrous sum on screen
  }
  near(hydrateMass(55, 100, 20), 60.76, 0.01); // 55 g dissolved at 80 °C, cooled to 20 °C
});

test("oxygen from air: 0,21 of the pure-gas value, close to the known values for fresh water", () => {
  // mg per litre of air-saturated fresh water at 1 atm; 100 g of water is 0,1 L
  for (const [t, mgPerLitre] of [[0, 14.6], [10, 11.3], [20, 9.1], [30, 7.6], [40, 6.4]]) {
    near(airOxygen(t), AIR_SHARE * gasSolubility(t));
    near(airOxygen(t) * 10, mgPerLitre, 0.15);
  }
});

// ---------- the live beaker ----------
test("the live beaker ends at the numbers of the paper sum", () => {
  for (const solute of Object.keys(SOLUTES)) for (const water of [50, 100, 200]) for (const added of [10, 40, 90, 200]) for (const [t1, t2] of [[80, 20], [60, 10], [50, 30], [20, 0], [20, 60]]) {
    const s = beaker({ solute, water, temp: t1, target: t1 });
    addSalt(s, added);
    settle(s);
    const paper = analyse({ solute, water, added, t1, t2, seed: true });
    near(s.dissolved, paper.dissolved1, 0.006);
    heat(s, t2);
    assert.ok(isSettled(s));
    near(s.dissolved, paper.dissolved, 0.006);
    near(solidOf(s), paper.solid, 0.006);
    if (paper.undissolved1 === 0 && t2 < t1) near(s.grown, paper.crystallised, 0.006); // all of it on the star
  }
});

test("stirring and grinding change how fast, not how much; heat changes both", () => {
  const run = ({ stir = 0, crushed = false, t = 20 }) => {
    const s = beaker({ crushed, temp: t, target: t });
    addSalt(s, 50);
    let clockTime = 0, time = 0; // time until 25 g have gone in
    while (!isSettled(s) && clockTime < 600) { advance(s, 1 / 60, stir); clockTime += 1 / 60; if (s.dissolved < 25) time = clockTime; }
    return { time, dissolved: s.dissolved };
  };
  const plain = run({}), stirred = run({ stir: 1 }), ground = run({ crushed: true }), hot = run({ t: 40 });
  assert.ok(stirred.time < plain.time / 2 && ground.time < plain.time && hot.time < plain.time);
  near(plain.dissolved, 31.6); near(stirred.dissolved, 31.6); near(ground.dissolved, 31.6);
  near(hot.dissolved, 50);
  // at saturation no amount of stirring takes in more
  const s = beaker({ added: 60, dissolved: 31.6, grown: 28.4 });
  for (let i = 0; i < 6000; i++) advance(s, 1 / 60, 1);
  near(s.dissolved, 31.6);
  near(s.grown, 28.4);
  assert.equal(dissolveRate(s, 1), 0);
});

test("a clean solution cooled slowly may stay clear until a seed, a stir or grains start it", () => {
  const start = () => { const s = beaker({ hang: "none", temp: 60, target: 60 }); addSalt(s, 100); settle(s); setTarget(s, 20); settle(s, 0); return s; };
  const s = start();
  assert.ok(isWaiting(s) && statusOf(s) === STATUS.supersaturated);
  near(s.dissolved, 100);
  near(solidOf(s), 0);
  const wake = [s => dropSeed(s), s => { for (let i = 0; i < 30; i++) advance(s, 1 / 60, 1); }, s => addSalt(s, 5), s => hangUp(s, "star")];
  for (const how of wake) {
    const q = start();
    how(q);
    settle(q, 0);
    near(q.dissolved, 31.6, 1e-9);
    near(solidOf(q), q.added - 31.6, 1e-9);
  }
  // cooled in ice it does not wait
  const f = beaker({ hang: "none", temp: 60, target: 60, cooling: "fast" });
  addSalt(f, 100); settle(f); heat(f, 20, 0);
  near(f.dissolved, 31.6);
  // in a solution that is not full the seed itself dissolves
  const u = beaker({ hang: "none" });
  addSalt(u, 10); settle(u);
  assert.equal(dropSeed(u), false);
  assert.equal(u.seed, false);
  near(u.dissolved, 10);
});

test("slow cooling feeds the hanging crystal, an ice bath makes small grains, the total is the same", () => {
  const run = cooling => { const s = beaker({ cooling, temp: 60, target: 60 }); addSalt(s, 100); settle(s); return heat(s, 20, 0); };
  const slow = run("slow"), fast = run("fast");
  near(slow.grown, 68.4, 0.006);
  near(looseOf(fast), 68.4, 0.2);
  near(solidOf(slow), solidOf(fast), 0.006);
  assert.ok(fast.fine > 0.9);
  // grains left on the bottom take their share of the crystal
  const dirty = beaker({ temp: 40, target: 40 }); addSalt(dirty, 100); settle(dirty); heat(dirty, 20, 0);
  assert.ok(dirty.grown < 10 && looseOf(dirty) > 50);
});

test("evaporation gives salt crystals that cooling cannot", () => {
  const s = beaker({ solute: "NaCl" });
  addSalt(s, 36); settle(s);
  assert.equal(changeWater(s, -50), -50);
  settle(s, 0);
  near(s.dissolved, 18);
  near(s.grown, 18);
  assert.equal(changeWater(s, -10), 0); // never below 50 g
  const c = beaker({ solute: "NaCl", temp: 80, target: 80 });
  addSalt(c, 38); settle(c); heat(c, 20);
  near(solidOf(c), 2, 0.006);
});

test("the time shown is speeded up and only runs while something happens", () => {
  const s = beaker({ temp: 60, target: 60 }); addSalt(s, 70); settle(s); s.minutes = 0;
  setTarget(s, 20);
  assert.equal(speed(s), 30);
  settle(s, 0);
  near(s.minutes, 240, 12); // 40 °C in about 4 hours
  const m = s.minutes;
  for (let i = 0; i < 300; i++) advance(s, 1 / 60);
  near(s.minutes, m);
  assert.equal(clock(59.9), "59 phút");
  assert.equal(clock(60), "1 giờ");
  assert.equal(clock(251), "4 giờ 11 phút");
});

test("the graph dot: grams for every 100 g of water, on the curve whenever solid lies under a settled solution", () => {
  for (const water of [50, 100, 200]) {
    const s = beaker({ water }); addSalt(s, 200); settle(s);
    near(strength(s), 31.6, 1e-9);
    near(strength(s), nowSolubility(s), 1e-9);
  }
});

test("the curve is found only where the solution was saturated", () => {
  const s = beaker({});
  addSalt(s, 20); settle(s); heat(s, 80); // never full
  assert.deepEqual(s.traced.KNO3, []);
  assert.equal(isKnown(s), false);
  addSalt(s, 100); addSalt(s, 80); settle(s); // 200 g in 100 g of water: full at 80 °C
  assert.ok(isTraced(s, "KNO3", 80) && isKnown(s));
  heat(s, 20, 0);
  assert.equal(s.traced.KNO3.length, 1);
  near(s.traced.KNO3[0][0], 20, 0.5); near(s.traced.KNO3[0][1], 80, 0.01);
  assert.ok(!isTraced(s, "KNO3", 10));
  // merging
  assert.deepEqual(addTrace([[10, 20], [40, 50]], 60, 70), [[10, 20], [40, 50], [60, 70]]);
  assert.deepEqual(addTrace([[10, 20], [40, 50]], 45, 15), [[10, 50]]);
  assert.deepEqual(addTrace([], 30, 30), [[30, 30]]);
});

// ---------- a long random life ----------
function rng(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; }; }
test("fuzz: the masses add up and every text stays printable, whatever the learner does", () => {
  for (let run = 0; run < 60; run++) {
    const r = rng(run + 1);
    const s = initialState();
    startMission(s, Object.keys(MISSIONS)[run % 5]);
    let put = s.added, taken = 0;
    for (let n = 0; n < 120; n++) {
      const k = Math.floor(r() * 15);
      const list = Object.keys(HANGS);
      if (k < 3) { s.spoon = SPOONS[Math.floor(r() * 3)]; put += addSalt(s, s.spoon); }
      else if (k < 6) setTarget(s, r() * 100 - 10);
      else if (k === 6) changeWater(s, 50);
      else if (k === 7) changeWater(s, -10);
      else if (k === 8) { const had = s.grown; const c = harvest(s); if (c) { taken += c.mass; near(c.mass, had); assert.ok(!PRINTABLE.test(harvestText(s, c))); } }
      else if (k === 9) hangUp(s, list[Math.floor(r() * list.length)]);
      else if (k === 10) dropSeed(s);
      else if (k === 11) s.cooling = r() < 0.5 ? "slow" : "fast";
      else if (k === 12) s.crushed = r() < 0.5;
      else if (k === 13 && r() < 0.2) { if (pickSalt(s, s.mission === "jars" ? JARS[Math.floor(r() * 3)] : Object.keys(SOLUTES)[Math.floor(r() * 4)])) put = taken = 0; }
      else if (k === 14) { setTank(s, r() * 60 - 5); for (let i = 0; i < 40; i++) advanceTank(s, 0.05); }
      const stir = r() < 0.3 ? r() : 0, steps = Math.floor(r() * 90);
      for (let i = 0; i < steps; i++) {
        const before = s.dissolved;
        advance(s, 1 / 60, stir);
        // crystals never take the solution below the limit
        if (s.dissolved < before - 1e-9) assert.ok(s.dissolved >= capOf(s) - 1e-6, `${s.dissolved} < ${capOf(s)}`);
        assert.ok(s.dissolved >= 0 && s.grown >= 0 && s.added - s.dissolved - s.grown >= -1e-6);
      }
      near(s.dissolved + s.grown + looseOf(s), s.added, 1e-6);
      near(s.added + taken, put, 1e-6);
      assert.ok(s.water >= 50 && s.water <= 200 && s.temp >= 0 && s.temp <= 80 && s.fine >= 0 && s.fine <= 1 + 1e-9 && s.shelf.length <= DOMES);
      if (s.hang === "none") near(s.grown, 0);
      for (const text of [explain(s), explain(s, 1), tip(s), questionText(s) ?? "", safety(s), saltName(s), verdictText(s), clock(s.minutes), grams(s, s.added)]) assert.ok(!PRINTABLE.test(text), text);
      // and what is saved can be opened again unchanged
      if (n % 20 === 0) { const back = sanitize(JSON.parse(JSON.stringify(s))); for (const key of ["added", "dissolved", "grown", "water", "temp", "target"]) near(back[key], s[key], 1e-6); }
    }
    settle(s, 1);
    near(s.dissolved, Math.min(s.added, capOf(s)), 0.006);
  }
});

// ---------- missions ----------
test("order 1: the limit is 37 to 43 g, judged as printed", () => {
  const s = initialState(); startMission(s, "star");
  const c = mass => ({ solute: "KNO3", jar: "", shape: "star", mass, regrown: false });
  for (const [mass, ok] of [[36.99, false], [37, true], [36.996, true], [40, true], [43, true], [43.004, true], [43.01, false], [8.4, false], [68.4, false]]) assert.equal(missionMet(s, c(mass)), ok, `${mass}`);
  assert.equal(missionMet(s, null), false);
  const grow = (g, t = 20) => { startMission(s, "star"); assert.equal(s.added, 0); addSalt(s, g); heat(s, 60); heat(s, t, 0); return harvest(s); };
  const good = grow(70);
  near(good.mass, 38.4, 1e-9);
  assert.ok(missionMet(s, good));
  assert.match(harvestText(s, good), /38,4 g: đúng đơn/);
  const small = grow(40);
  near(small.mass, 8.4, 1e-9);
  assert.ok(!missionMet(s, small));
  assert.match(harvestText(s, small), /Ở 20 °C nước còn giữ lại 31,6 g/);
  assert.ok(missionMet(s, grow(60, 10))); // 60 − 20,9 = 39,1
  // powder on the bottom is not a crystal
  startMission(s, "star"); addSalt(s, 80); settle(s);
  assert.equal(canHarvest(s), false);
  assert.equal(harvest(s), null);
});

test("order 2: 60 g of KNO3 arrive at 20 °C without a grain only with at least 190 g of water", () => {
  const ride = (water, prep = () => {}) => { const s = initialState(); startMission(s, "clear"); near(s.dissolved, 60); assert.ok(!missionMet(s)); changeWater(s, water - 100); prep(s); setTarget(s, 20); settle(s, 0); return s; };
  assert.ok(missionMet(ride(200)) && missionMet(ride(190)));
  for (const water of [100, 150, 180]) {
    const s = ride(water);
    assert.ok(isWaiting(s) && !missionMet(s), `${water}`); // clear for now, but over the limit
    dropSeed(s); settle(s, 0);
    assert.ok(s.fell && !missionMet(s));
    // dissolving the grains again at 20 °C does not undo it
    changeWater(s, 200); settle(s);
    near(solidOf(s), 0, 0.006);
    assert.ok(!missionMet(s));
    heat(s, 60); heat(s, 20, 0);
    assert.ok(missionMet(s)); // back to 60 °C and down again with 200 g
  }
  assert.ok(!missionMet(ride(200, s => { s.added = s.dissolved = 50; })));
  assert.ok(!missionMet(ride(200, s => { s.solute = "KCl"; })));
});

test("order 3: whatever the jars hold, only KNO3 gives 50 g in one cooling", () => {
  for (let mixNo = 1; mixNo <= MIX_COUNT; mixNo++) {
    assert.deepEqual(JARS.map(jar => soluteKey({ ...initialState(), mission: "jars", mixNo, jar })).sort(), ["KCl", "KNO3", "NaCl"]);
    for (const jar of JARS) for (const [top, low] of [[60, 20], [80, 0]]) {
      const s = initialState(); s.mixNo = mixNo; startMission(s, "jars"); s.jar = jar;
      assert.equal(changeWater(s, 50), 0);
      assert.ok(!Object.values(SOLUTES).some(o => saltName(s).includes(o.formula))); // the name stays secret
      s.temp = s.target = top;
      const cap = Math.floor(capOf(s) / 5) * 5;
      addSalt(s, cap); settle(s); heat(s, low, 0);
      const c = harvest(s);
      assert.equal(missionMet(s, c), soluteKey(s) === "KNO3", `${jar} ${mixNo}`);
      if (soluteKey(s) !== "KNO3" && c) assert.match(harvestText(s, c), /đơn cần 50 g/);
    }
  }
  // KCl can be brought past 50 g by many reheatings: said so, and not accepted
  const s = initialState(); startMission(s, "jars"); s.jar = "C";
  for (const g of [50, 20, 20, 20]) { addSalt(s, g); heat(s, 80); heat(s, 0, 0); }
  assert.ok(s.grown >= 50, `${s.grown}`);
  const c = harvest(s);
  assert.ok(c.regrown && !missionMet(s, c));
  assert.match(harvestText(s, c), /nhiều lần/);
  assert.ok(!missionMet(s, { solute: "KCl", mass: 60, regrown: true }));
  // grains left on the bottom took their share: the ticket names that, not a lack of heat or salt
  for (const id of ["star", "jars"]) {
    const d = initialState(); startMission(d, id); d.jar = "B";
    d.temp = d.target = 40;
    addSalt(d, 95); settle(d); heat(d, 0, 0);
    const c = harvest(d);
    assert.ok(c && looseOf(d) > 1 && !missionMet(d, c));
    assert.match(harvestText(d, c), new RegExp(`Còn ${num(looseOf(d), 2)} g nằm vụn dưới đáy`));
  }
  // a new round shuffles the jars
  const n = initialState(); startMission(n, "jars"); n.done.jars = true; startMission(n, "jars");
  assert.equal(n.mixNo, 2); assert.equal(n.done.jars, false);
});

test("order 4: the tank needs 0,9 mg of O2 without freezing the fish", () => {
  const s = initialState(); startMission(s, "fish");
  assert.equal(s.tank, 35); assert.ok(!missionMet(s)); assert.equal(fishMood(s.tank), 2);
  const met = [];
  for (let t = TANK.min; t <= TANK.max; t += TANK.step) { setTank(s, t); for (let i = 0; i < 1000; i++) advanceTank(s, 1 / 60); assert.equal(s.tank, t); if (missionMet(s)) met.push(t); }
  assert.deepEqual(met, [15, 20]);
  assert.equal(fishMood(20), 0);
  setTank(s, 40);
  assert.ok(!missionMet(s)); // still on its way
});

test("the right answers are what the model does", () => {
  // stirring a full solution
  let s = initialState();
  assert.ok(questionText(s).includes("28,4 g"));
  for (let i = 0; i < 600; i++) advance(s, 1 / 60, 1);
  near(solidOf(s), 28.4);
  assert.equal(QUESTIONS.free.right, "same");
  // 40 g of any salt in 100 g of water never comes back whole
  for (const solute of Object.keys(SOLUTES)) for (let t = 0; t <= 80; t += 10) assert.ok(40 - capacity(solute, 100, t) < 40);
  assert.equal(QUESTIONS.star.right, "less");
  assert.ok(analyse(make({ added: 60 })).crystallised > 0);
  assert.equal(QUESTIONS.clear.right, "falls");
  const gain = key => solubility(key, 60) - solubility(key, 20);
  assert.ok(gain("KNO3") > 6 * gain("KCl") && gain("KCl") > 6 * gain("NaCl"));
  assert.equal(QUESTIONS.jars.right, "differ");
  assert.ok(airOxygen(20) > airOxygen(35));
  assert.equal(QUESTIONS.fish.right, "more");
  // WHY texts quote the table
  assert.ok(verdictText({ mission: "clear", verdict: "right" }).includes(num(solubility("KNO3", 20))));
});

test("a guess counts once, and not after the answer has been seen", () => {
  const s = initialState();
  setGuess(s, "nonsense"); assert.equal(s.guess, "none"); assert.equal(judge(s), "");
  setGuess(s, "all"); assert.equal(judge(s), "wrong"); setGuess(s, "same"); assert.equal(s.guess, "all"); assert.equal(judge(s), "");
  startMission(s, "star");
  assert.equal(answerShown(s), false);
  addSalt(s, 70); heat(s, 60); heat(s, 20);
  assert.equal(answerShown(s), true); assert.equal(questionText(s), null);
  setGuess(s, "less"); assert.equal(s.guess, "none");
  startMission(s, "jars");
  assert.equal(jarsCompared(s), false);
  s.traced.A = [[20, 60]]; assert.equal(jarsCompared(s), false);
  s.traced.B = [[60, 60]]; assert.equal(jarsCompared(s), false); // one point shows no change
  s.traced.B = [[20, 20], [60, 60]]; assert.equal(jarsCompared(s), true);
});

// ---------- the words agree with the model at every setting ----------
test("what the ticket says is true for every salt, water, amount and temperature at rest", () => {
  const value = text => Number(text.replace(",", "."));
  for (const hang of ["star", "none"]) for (const solute of Object.keys(SOLUTES)) for (const water of [50, 70, 100, 150, 200]) for (let added = 0; added <= 250; added += 5) for (let t = 0; t <= 80; t += 20) {
    const cap = capacity(solute, water, t);
    const s = beaker({ solute, water, added, temp: t, target: t, hang, dissolved: Math.min(added, cap), showCurve: added % 2 === 0 });
    if (hang === "star") s.grown = added - s.dissolved;
    const text = explain(s), solid = solidOf(s);
    assert.ok(isSettled(s) && !PRINTABLE.test(text) && !/−|(^|\s)0 g (ở dạng )?rắn|được 0 g/.test(text), text);
    if (!added) assert.match(text, /Cốc chỉ có/);
    else if (added > cap + 0.005) {
      if (/^Bão hòa/.test(text)) {
        near(value(text.match(/Còn ([\d.,]+) g/)[1]), solid, 0.0051);
        const S = text.match(water === 100 ? /chỉ giữ được ([\d.,]+) g/ : /mỗi 100 g nước giữ ([\d.,]+) g/)[1];
        near(value(S), solubility(solute, t), 0.0051);
      } else assert.ok(solute === "NaCl" && /bay hơi/.test(text), text);
      if (water !== 100 && /^Bão hòa/.test(text)) near(value(text.match(/nước giữ ([\d.,]+) g\. Còn/)[1]), cap, 0.0051);
      assert.match(tip(s), new RegExp(`${num(water, 0)} g nước và ${num(s.dissolved, 2)} g muối`));
    } else if (added >= cap - 0.005) assert.match(text, /Vừa tròn bão hòa/);
    else { assert.match(text, /chưa bão hòa|Chưa bão hòa/); const room = text.match(/thêm được ([\d.,]+) g/); if (room) near(value(room[1]), cap - added, 0.0051); }
  }
});

test("the full sum on the bench adds up as printed", () => {
  const value = text => Math.round(Number(text.replace(",", ".")) * 100);
  for (const solute of Object.keys(SOLUTES)) for (let water = 50; water <= 200; water += 10) for (let added = 5; added <= 250; added += 15) for (let t = 0; t <= 80; t += 10) {
    const s = beaker({ solute, water, added, temp: t, target: t, dissolved: Math.min(added, capacity(solute, water, t)) });
    assert.ok(Math.abs(value(grams(s, s.dissolved)) + value(grams(s, solidOf(s))) - added * 100) <= 0, `${solute} ${water} ${added} ${t}`);
  }
});

test("safety lines: hot glass, CuSO4, and no tasting", () => {
  const s = initialState();
  assert.match(safety(s), /không nếm/);
  assert.match(safety({ ...s, target: 60 }), /kẹp/);
  assert.match(safety({ ...s, solute: "CuSO4" }), /có hại/);
  assert.match(safety({ ...s, mission: "jars" }), /Không bao giờ nếm/);
});

// ---------- untrusted state ----------
test("sanitize keeps a good state and repairs a forged one", () => {
  const good = initialState();
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(good))), good);
  const junk = [null, 7, "x", [], {}, { mission: "constructor", solute: "__proto__", hang: "toString", guess: "valueOf", jar: 9, mixNo: 1e9, water: -1, added: Infinity, dissolved: 1e9, grown: -5, temp: "hot", target: NaN, tank: 1e9, traced: { KNO3: [[-1e9, 1e9], ["a", 2], 5], A: "x" }, shelf: [null, { solute: "x" }, { solute: "KCl", shape: "star", mass: 1e9 }], done: 5, told: [], fine: 9, minutes: -4, verdict: "right" },
    { mission: "jars", mixNo: 0, water: 200, added: 250, dissolved: 250, grown: 250 }, { mission: "star", hang: "none", added: 100, dissolved: 10, grown: 90 }, { mission: "fish", tank: -3, tankTarget: 1000, guess: "more", verdict: "wrong" }];
  for (const j of junk) {
    const s = sanitize(j);
    assert.deepEqual(Object.keys(s).sort(), Object.keys(good).sort());
    assert.ok(Object.hasOwn(SOLUTES, soluteKey(s)) && Object.hasOwn(HANGS, s.hang) && Object.hasOwn(MISSIONS, s.mission));
    assert.ok(s.water >= 50 && s.water <= 200 && s.added >= 0 && s.added <= LIMITS.added[1] && s.dissolved >= 0 && s.dissolved <= s.added + 1e-9 && s.grown >= 0);
    assert.ok(s.added - s.dissolved - s.grown >= -1e-9);
    assert.ok(s.temp >= BENCH.min && s.temp <= BENCH.max && s.tank >= TANK.min && s.tank <= TANK.max);
    for (const t of [explain(s), questionText(s) ?? "", tip(s), safety(s), verdictText(s)]) assert.ok(!PRINTABLE.test(t), t);
    settle(s); for (let i = 0; i < 100; i++) advanceTank(s, 0.1);
    near(s.dissolved, Math.min(s.added, capOf(s)), 0.006);
    if (s.verdict !== "none") assert.equal(s.verdict, s.guess === QUESTIONS[s.mission].right ? "right" : "wrong");
  }
  assert.equal(sanitize({ mission: "jars", water: 200 }).water, 100);
  assert.equal(sanitize({ shelf: Array(9).fill({ solute: "KCl", shape: "leaf", mass: 3 }) }).shelf.length, DOMES);
});

test("the opening beaker is a settled, textbook-true picture and wins nothing by itself", () => {
  const s = initialState();
  assert.ok(isSettled(s) && hasNucleus(s) && isStill(s) && isKnown(s));
  near(s.dissolved + s.grown, s.added);
  near(s.dissolved, solubility("KNO3", 20));
  assert.equal(traceKey(s), "KNO3");
  assert.equal(missionMet(s), false);
  for (const id of ORDERS) { const q = initialState(); startMission(q, id); assert.equal(missionMet(q), false); assert.equal(answerShown(q), false); assert.ok(questionText(q)); }
  assert.ok(MIN_CRYSTAL > 0 && WANT.jars === 50 && canSwapHang(beaker({})));
});
