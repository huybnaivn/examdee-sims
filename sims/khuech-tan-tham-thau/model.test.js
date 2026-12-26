import test from "node:test";
import assert from "node:assert/strict";
import {
  C_NORMAL, ISO_TOL, KC, WALL, BURST, DRY, DRY_TIME, V_MIN, MIX, POOL, DROP, TRAFFIC, FREE, BAG_DROPS, CRISP, LIQUIDS, WHYS,
  initialState, sanitize, sample, wiltedLeaf, inside, wallPush, drive, netFlow, traffic, tonicity, restVolume, firmness, look, strength,
  outside, gasOutside, gasEven, labFlow, totals, addDrop, stepLab, labStill, labMet, flowNow,
  basinStrength, leafFlow, stepKitchen, leafStill, droop, kitchenMet,
  hangBag, stepWard, trial, bagRunning, goodBag, wardMet, resultOf, learn, explain,
} from "./model.js";

const DT = 1 / 120;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} ${a} vs ${b}`);
const lab = (kind, more) => ({ ...initialState(), ...sample(kind), ...more });
/** Same salt outside for the whole run: a cell in a very large bath of strength c. */
const inBath = (c, more) => lab("healthy", { water: 1e7, salt: 1e7 * c, ...more });
const run = (s, seconds, step = stepLab) => {
  const news = [];
  for (let i = 0; i < seconds / DT; i++) { const n = step(s, DT); if (n) news.push(n); }
  return news;
};

test("inside concentration follows the water: solutes stay, 0,9 / V", () => {
  assert.equal(inside(1), C_NORMAL);
  assert.equal(inside(0.5), 1.8);
  near(inside(BURST), 0.5, 1e-12, "a red blood cell bursts near 0,5 %");
});

test("water moves toward the stronger solution, and stops when both sides pull equally", () => {
  for (const kind of ["rbc", "plant"]) {
    assert.ok(netFlow(kind, 1, 0) > 0, `${kind}: fresh water outside, water goes in`);
    assert.ok(netFlow(kind, 1, 3) < 0, `${kind}: salt water outside, water goes out`);
    near(netFlow(kind, 1, C_NORMAL), 0, 1e-12, `${kind}: 0,9 % outside, no net flow`);
    assert.equal(netFlow(kind, 1, 0.2), KC * drive(kind, 1, 0.2));
  }
  // what counts is the cell as it is now: 1,2 % is fresher than a cell that is already at 1,8 %
  assert.ok(netFlow("rbc", 0.5, 1.2) > 0);
});

test("water crosses both ways all the time; the difference is the net flow", () => {
  for (const kind of ["rbc", "plant"]) for (let v = V_MIN; v <= BURST; v += 0.05) for (let c = 0; c <= MIX.max; c += 0.1) {
    const t = traffic(kind, v, c);
    assert.ok(t.in > 0 && t.out > 0, `${kind} V=${v} c=${c}: ${t.in} / ${t.out}`);
    near(t.in - t.out, (netFlow(kind, v, c) * TRAFFIC * FREE) / KC, 1e-9, "proportional to the net flow");
  }
  const still = traffic("rbc", 1, C_NORMAL);
  near(still.in, still.out, 1e-12, "balance is equal traffic, not no traffic");
  assert.ok(still.in > 5);
});

test("tonicity describes the outside solution compared with a healthy cell", () => {
  assert.equal(tonicity(C_NORMAL), "iso");
  assert.equal(tonicity(C_NORMAL + ISO_TOL), "iso");
  assert.equal(tonicity(0), "hypo");
  assert.equal(tonicity(0.8), "hypo");
  assert.equal(tonicity(1), "hyper");
  assert.equal(tonicity(2), "hyper");
});

test("outcome of each cell in each solution", () => {
  const cases = [
    [0.9, "ok", 1], [0, "burst", null], [0.4, "burst", null], [0.7, "swell", null], [2, "shrink", null], [3, "shrink", null],
  ];
  for (const [c, want] of cases) {
    const s = inBath(c);
    const news = run(s, 40);
    assert.equal(look(s.rbc, s.rbcBurst), want, `red blood cell in ${c} %`);
    assert.equal(news.includes("burst"), want === "burst");
    if (want !== "burst") near(inside(s.rbc), c, 0.01, "inside equals outside at the end");
    if (c < 2.25) near(s.plant, restVolume("plant", c), 0.005, `plant cell in ${c} %`);
    if (c < C_NORMAL - ISO_TOL) assert.ok(s.plant > 1 && s.plant < 1.2 && !s.plantDead, "the wall holds the plant cell");
    if (c > C_NORMAL + ISO_TOL) assert.ok(s.plant < 1, "plasmolysis");
  }
});

test("just above 0,5 % the red blood cell holds, just below it bursts", () => {
  const holds = inBath(0.52), bursts = inBath(0.48);
  run(holds, 90); run(bursts, 90);
  assert.equal(holds.rbcBurst, false);
  assert.equal(bursts.rbcBurst, true);
});

test("the wall pushes back only when the cell fills it; in pure water it balances the pull", () => {
  assert.equal(wallPush("plant", 0.8), 0);
  assert.equal(wallPush("plant", 1), 0);
  near(wallPush("plant", 1.1), WALL * 0.1, 1e-12);
  assert.equal(wallPush("rbc", 1.5), 0);
  for (const c of [0, 0.3, 0.6, 0.89]) near(inside(restVolume("plant", c)) - c, wallPush("plant", restVolume("plant", c)), 1e-9, `c=${c}`);
  near(firmness(restVolume("plant", 0)), 1, 1e-12);
  assert.equal(firmness(0.9), 0);
});

test("a burst cannot be undone, whatever is added afterwards", () => {
  const s = lab("healthy");
  for (let i = 0; i < 14; i++) addDrop(s, "fresh");
  assert.ok(run(s, 30).includes("burst"));
  for (let i = 0; i < 60; i++) addDrop(s, "iso");
  run(s, 30);
  assert.equal(s.rbcBurst, true);
  assert.equal(labFlow(s, "rbc"), 0);
  assert.equal(labMet(s), false);
});

test("plasmolysis is undone by water in time, not after DRY_TIME", () => {
  const dry = seconds => {
    const s = inBath(3);
    run(s, seconds);
    assert.ok(s.plant < DRY, `very dry: ${s.plant}`);
    s.salt = 0;
    run(s, 30);
    return s;
  };
  const saved = dry(DRY_TIME * 0.6);
  assert.equal(saved.plantDead, false);
  assert.ok(saved.plant > 1, `back against its wall: ${saved.plant}`);
  assert.equal(saved.plantDry, 0);
  const lost = dry(DRY_TIME + 5);
  assert.equal(lost.plantDead, true);
  assert.ok(lost.plant < DRY);
  // the spilled-salt slide the learner starts with is dry, but in no danger while they read
  const start = initialState();
  run(start, 300);
  assert.equal(start.plantDead, false);
  assert.equal(start.plantDry, 0);
});

test("the start is at rest: cells at half their water, equal traffic both ways", () => {
  const s = initialState();
  near(outside(s), 1.8, 1e-12); near(s.rbc, 0.5, 1e-12); near(s.plant, 0.5, 1e-12);
  near(labFlow(s, "rbc"), 0, 1e-12);
  assert.ok(labStill(s) && flowNow(s) === "stay");
  assert.equal(labMet(s), false);
});

test("a drop mixes in: water and salt add up, the paper takes the excess with its share of salt", () => {
  const s = lab("healthy", { water: 8, salt: 8 * 0.9 });
  assert.deepEqual(addDrop(s, "fresh"), { water: 0, salt: 0, gas: 0 });
  near(outside(s), 7.2 / 9, 1e-12, "diluted by one drop in nine");
  addDrop(s, "iso");
  const before = totals(s), c = (s.salt + 3 * DROP) / (s.water + DROP);
  const gone = addDrop(s, "mix"); // 3 %
  near(s.water, POOL, 1e-12);
  near(outside(s), c, 1e-12, "the paper removes liquid of the same strength");
  near(totals(s).water + gone.water, before.water + DROP, 1e-9);
  near(totals(s).salt + gone.salt, before.salt + 3 * DROP, 1e-9);
  assert.equal(strength(s, "fresh"), 0);
  assert.equal(strength(s, "gas"), C_NORMAL);
});

test("what leaves the cells appears outside, also when a cell bursts", () => {
  const s = lab("healthy");
  const t0 = totals(s), w0 = s.water;
  s.salt += 5; // some salt falls in
  run(s, 20);
  assert.ok(s.rbc < 1 && s.plant < 1 && s.water > w0, "the liquid outside has grown");
  near(s.water - w0, 2 - s.rbc - s.plant, 1e-9);
  near(totals(s).water, t0.water, 1e-9);
  near(totals(s).salt, t0.salt + 5, 1e-9);
  const b = lab("healthy", { salt: 3 }), t1 = totals(b);
  assert.ok(run(b, 30).includes("burst"));
  near(totals(b).water, t1.water, 1e-9);
  near(totals(b).salt, t1.salt, 1e-9);
});

test("oxygen crosses the membrane: it evens out and does not change the size of the cells", () => {
  const s = lab("healthy");
  for (let i = 0; i < 6; i++) addDrop(s, "gas");
  const all = totals(s).gas, first = gasOutside(s);
  assert.ok(first > 0.3 && s.rbcGas === 0 && !gasEven(s) && !gasEven(lab("healthy")));
  run(s, 3);
  assert.ok(s.rbcGas > 0 && gasOutside(s) < first && s.rbcGas / s.rbc < gasOutside(s), "from more to less");
  run(s, 40);
  near(s.rbcGas / s.rbc, gasOutside(s), 0.002, "even at the end");
  near(s.plantGas / s.plant, gasOutside(s), 0.002);
  assert.ok(gasEven(s));
  near(totals(s).gas, all, 1e-9);
  near(s.rbc, 1, 1e-6); near(s.plant, 1, 1e-6);
});

test("mission 1 can be reached with water alone, with 0,9 % alone, and is not met before, nor after a burst", () => {
  const s = initialState();
  let drops = 0;
  while (!labMet(s) && drops < 14) { addDrop(s, "fresh"); drops++; run(s, 12); }
  assert.ok(labMet(s) && drops >= 6, `${drops} drops of water`);
  const slow = initialState();
  for (drops = 0; !labMet(slow) && drops < 80; drops++) { addDrop(slow, "iso"); run(slow, 6); }
  assert.ok(labMet(slow) && drops > 20, `${drops} drops of 0,9 %`);
  assert.equal(labMet(lab("healthy", { rbc: 1.3 })), false, "not while the cell is swollen");
  assert.equal(labMet(lab("healthy", { plantDead: true })), false);
  assert.equal(labMet(lab("healthy", { salt: 8.3, rbc: 1.04, plant: 1.005 })), false, "not in a liquid that will go on swelling the cell");
  assert.ok(labMet(s) && tonicity(outside(s)) === "iso");
  const far = initialState();
  for (let i = 0; i < 25; i++) addDrop(far, "fresh");
  run(far, 30);
  assert.ok(far.rbcBurst && !labMet(far), "too much water bursts the cell");
});

test("flowNow tells the direction the learner guesses", () => {
  const s = initialState();
  addDrop(s, "fresh");
  assert.equal(flowNow(s), "in");
  const t = lab("healthy");
  addDrop(t, "mix");
  assert.equal(flowNow(t), "out");
});

test("mission 2: fresh water makes the vegetable firm, 0,9 % does not, salt water wilts it for good", () => {
  const veg = (basin, more) => ({ ...initialState(), ...wiltedLeaf(), place: "kitchen", basin, ...more });
  const board = veg("board");
  run(board, 60, stepKitchen);
  assert.equal(board.leaf, wiltedLeaf().leaf);
  assert.equal(basinStrength(board), null);
  assert.equal(kitchenMet(board), false);
  const fresh = veg("fresh");
  run(fresh, 20, stepKitchen);
  assert.ok(kitchenMet(fresh) && leafStill(fresh) && droop(fresh.leaf) < 0.05);
  const iso = veg("iso");
  run(iso, 40, stepKitchen);
  near(iso.leaf, 1, 0.01, "full but not firm");
  assert.equal(kitchenMet(iso), false);
  assert.ok(firmness(iso.leaf) < CRISP);
  const salty = veg("mix");
  run(salty, 15, stepKitchen);
  assert.ok(salty.leaf < DRY && !salty.leafDead && droop(salty.leaf) === 1 && leafFlow(salty) <= 0);
  assert.ok(run(salty, 40, stepKitchen).includes("dead"));
  salty.basin = "fresh";
  run(salty, 40, stepKitchen);
  assert.equal(kitchenMet(salty), false, "too late");
  // a mixture that is weak enough also works
  const weak = veg("mix", { mix: 0.2 });
  run(weak, 20, stepKitchen);
  assert.ok(kitchenMet(weak));
  for (let v = V_MIN; v < 1.11; v += 0.01) assert.ok(droop(v) >= droop(v + 0.01) - 1e-12 && droop(v) >= 0 && droop(v) <= 1);
});

test("mission 3: test bags on a blood sample, then say why pure water must never be used", () => {
  const s = { ...initialState(), place: "ward" };
  const trial = (bag, mix) => {
    if (mix != null) s.mix = mix;
    hangBag(s, bag);
    assert.ok(bagRunning(s) && s.blood === 1 && !s.bloodBurst, "a fresh sample each time");
    const news = run(s, 40, stepWard);
    assert.ok(news.includes("done") && s.bagDrops === BAG_DROPS);
    assert.equal(news.includes("burst"), s.bloodBurst);
    return resultOf(s, bag);
  };
  assert.equal(trial("fresh"), "burst");
  assert.equal(trial("mix", 3), "shrink");
  assert.equal(trial("mix", 0.6), "swell");
  assert.equal(goodBag(s), null);
  s.why = "burst";
  assert.equal(wardMet(s), false, "the reason alone is not enough");
  assert.equal(trial("mix", 0.9), "ok");
  assert.equal(goodBag(s), "mix");
  assert.equal(trial("iso"), "ok");
  assert.equal(goodBag(s), "iso");
  for (const why of WHYS) { s.why = why; assert.equal(wardMet(s), why === "burst"); }
});

test("words come after the effect", () => {
  const s = lab("healthy");
  assert.ok(!/đẳng trương/.test(explain(s)));
  assert.equal(learn(s, "iso"), true);
  assert.equal(learn(s, "iso"), false);
  assert.match(explain(s), /đẳng trương/);
  const salty = initialState();
  learn(salty, "hyper");
  assert.match(explain(salty), /co nguyên sinh.*ưu trương/);
});

test("a stored bag result is worked out again, so a forged one cannot teach something false", () => {
  for (const claim of ["ok", "burst", "shrink", "swell"]) for (const bag of ["fresh", "iso", "mix"]) for (const mix of [0, 0.2, 0.8, 0.9, 1.5, 3.5]) {
    const s = sanitize({ place: "ward", bag, mix, resFresh: claim, resIso: claim, resMix: claim, blood: 1.8, bloodBurst: claim === "ok" });
    assert.equal(s.resFresh, "burst");
    assert.equal(s.resIso, "ok");
    assert.equal(s.resMix, mix < 0.5 ? "burst" : mix < 0.9 ? "swell" : mix === 0.9 ? "ok" : "shrink");
    assert.equal(look(s.blood, s.bloodBurst), resultOf(s, bag));
    if (bag === "iso") assert.match(explain(s), /giữ nguyên/);
  }
  const real = { ...trial({ ...initialState(), mix: 1.5 }, "mix"), place: "ward" }; // a true one comes back untouched
  assert.deepEqual(sanitize(real), real);
});

test("the words name the true cause: weaker, saltier, or the wall pushing", () => {
  const check = (text, v, c, kind) => {
    if (/nhạt hơn trong/.test(text)) assert.ok(c < inside(v), `${kind} ${v} ${c}: ${text}`);
    if (/mặn hơn trong/.test(text)) assert.ok(c > inside(v), `${kind} ${v} ${c}: ${text}`);
    if (/mặn gần bằng/.test(text)) assert.ok(Math.abs(c - 0.9) <= 0.15, `${c}: ${text}`);
  };
  let walls = 0;
  for (let c = 0; c <= 35; c++) for (let v = 26; v <= 112; v += 2) {
    const kitchen = { ...initialState(), place: "kitchen", basin: "mix", mix: c / 10, leaf: v / 100 };
    check(explain(kitchen), v / 100, c / 10, "leaf");
    walls += /thành cứng của tế bào đẩy/.test(explain(kitchen));
    const rest = Math.min(1.79, 0.9 / Math.max(c / 10, 0.01)); // the blood cell is settled, so the words are about the plant cell
    const slide = { ...initialState(), water: 10, salt: c, rbc: rest, plant: v / 100 };
    if (Math.abs(labFlow(slide, "rbc")) < 0.02) check(explain(slide), v / 100, c / 10, "plant");
  }
  assert.ok(walls > 5);
});

test("a forged state is cleaned", () => {
  const bad = {
    place: "moon", liquid: 7, mix: 1e9, lens: null, faces: "yes", guessFlow: "toString", guessBurst: {}, water: -5, salt: 1e9, gas: NaN,
    rbc: 99, rbcBurst: 1, rbcGas: Infinity, plant: -3, plantDry: 1e9, plantDead: "x", basin: "constructor", leaf: "a", bag: "gas",
    bagDrops: 2.7, bagClock: -1, bloodWater: 0, bloodSalt: -4, blood: 0, resIso: "great", why: [], knowIso: "1", hack: 1, __proto__: { x: 1 },
  };
  const s = sanitize(bad);
  assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort());
  assert.equal(s.place, "lab"); assert.equal(s.mix, MIX.max); assert.equal(s.faces, true); assert.equal(s.basin, "board"); assert.equal(s.bag, "none");
  assert.equal(s.rbc, BURST); assert.equal(s.plant, V_MIN); assert.equal(s.bagDrops, 2); assert.equal(s.resIso, "none"); assert.equal(s.why, "none");
  assert.ok(s.water > 0 && s.salt <= MIX.max * s.water && s.bloodWater > 0 && s.bloodSalt >= 0);
  assert.deepEqual(sanitize(initialState()), initialState());
  for (const junk of [null, undefined, 3, "x", []]) assert.deepEqual(sanitize(junk), initialState());
});

test("fuzz: random but reachable play keeps every law and never throws", () => {
  let seed = 20261226;
  const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = list => list[Math.floor(rnd() * list.length)];
  for (let game = 0; game < 60; game++) {
    let s = rnd() < 0.5 ? initialState() : { ...initialState(), ...sample("healthy") };
    if (rnd() < 0.3) s = sanitize({ ...s, water: rnd() * 20, salt: rnd() * 60, rbc: rnd() * 2, plant: rnd() * 2, gas: rnd() * 9, blood: rnd() * 2, leaf: rnd() * 2, rbcBurst: rnd() < 0.2 });
    let sum = totals(s);
    for (let move = 0; move < 25; move++) {
      s.mix = Math.round(rnd() * 35) / 10;
      const wasBurst = s.rbcBurst, wasDead = s.plantDead || s.leafDead;
      if (rnd() < 0.8) for (let n = Math.ceil(rnd() * 6); n > 0; n--) {
        const liquid = pick(LIQUIDS), gone = addDrop(s, liquid);
        sum = { water: sum.water + DROP - gone.water, salt: sum.salt + strength(s, liquid) * DROP - gone.salt, gas: sum.gas + (liquid === "gas" ? 1 : 0) - gone.gas };
      }
      s.basin = pick(["board", "fresh", "iso", "mix"]);
      if (rnd() < 0.3) hangBag(s, pick(["none", "fresh", "iso", "mix"]));
      for (let i = rnd() * 600; i > 0; i--) { stepLab(s, DT); stepKitchen(s, DT); stepWard(s, DT); }
      const now = totals(s);
      for (const key of ["water", "salt", "gas"]) near(now[key], sum[key], 1e-6, `${key}, game ${game}`);
      for (const [key, v] of Object.entries(s)) if (typeof v === "number") assert.ok(Number.isFinite(v) && v >= 0, `${key} = ${v}`);
      assert.ok(s.rbc >= V_MIN && s.rbc <= BURST && s.blood <= BURST && s.water > 5 && outside(s) <= 3.61);
      assert.ok(!(wasBurst && !s.rbcBurst) && !(wasDead && !s.plantDead && !s.leafDead), "neither a burst nor death is undone");
      for (const kind of ["rbc", "plant"]) { const t = traffic(kind, s[kind], outside(s)); assert.ok(t.in > 0 && t.out > 0); }
      for (const place of ["lab", "kitchen", "ward"]) { const text = explain({ ...s, place }); assert.ok(text.length > 20 && !/NaN|undefined/.test(text), text); }
      gasEven(s); labMet(s); kitchenMet(s); wardMet(s); flowNow(s);
    }
    assert.deepEqual(sanitize(s, initialState()).rbc, s.rbc);
  }
});
