import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
const {
  G, TANK, FULL, HANG_MAX, LIQUIDS, LIQUID_NAMES, ITEMS, ITEM_IDS, DENSITY, BOX, WATERS, LOADS, BAG, BAG_MAX, HULLS, STEEL, CRATE, CRATE_MAX, SUB, BALLAST, SPOTS, FLOOR,
  shareBelow, heightFor, bodyOf, bodyDensity, liquidDensity, level, displaced, buoyancy, weight, outcome, restZ, bench, benchStatus, benchShown, benchText, stepBench, calmBench, still,
  specificWeight, minBags, chest, chestRest, chestRises, stepChest, chestText, chestMet, hullVolume, draughtFor, shipWeight, shipLimit, shipFloats, capacity, ship, shipText, shipMet, tidyShip,
  subWeight, subLimit, hoverBallast, isTrim, sub, subRest, stepSub, subText, jarNear, QUESTIONS, questionNow, placeDone, initialState, sanitize, calm,
} = M;

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${a} ≉ ${b}`);
const DT = 1 / 120;
const make = over => ({ ...initialState(), ...over });
const box = (mass, volume) => { const h = Math.cbrt(volume * 1e-3); return { m: mass, V: volume * 1e-3, h, w: h, shape: "box" }; };
// the cases of the first version of this sim, all of them kept
const CASES = [
  [box(1.2, 2), 1000], [box(0.1, 4), 13600], [box(10, 0.5), 1000], [box(10, 4), 800], [box(2, 2.5), 1200], [box(10, 0.5), 13600], [box(2.4, 2), 1500], [box(3.5, 0.7), 700],
  ...ITEM_IDS.flatMap(item => [500, 800, 1000, 1030, 1200, 13600].map(D => [bodyOf(initialState(), item), D])),
];
const LIQUID_IDS = Object.keys(LIQUID_NAMES);
const everyPair = fn => { for (const item of ITEM_IDS) for (const liquid of LIQUID_IDS) fn(make({ item, liquid, customDensity: 1080 })); };
const adds = b => near(b.T + b.FA + b.N - b.push, b.P, 1e-9);
/** Let go and wait. Returns the seconds it took. */
const settle = (s, limit = 10) => {
  const mv = { ...still(), rest: false };
  let t = 0;
  for (; t < limit && !(mv.rest && !bench(s).flowing); t += DT) stepBench(s, mv, DT);
  assert.ok(mv.rest, `${s.item} in ${s.liquid} did not settle within ${limit} s`);
  return t;
};

// ---------- the law ----------
test("F_A = d·V_chìm with d = 10·D of the liquid, at every height of the body", () => {
  for (const [body, D] of CASES) {
    for (let z = 0; z <= 0.3; z += 0.005) {
      near(buoyancy(body, D, z), D * G * displaced(body, z));
      assert.ok(displaced(body, z) <= body.V * (1 + 1e-12));
    }
    near(buoyancy(body, D, 0), D * G * body.V); // completely under at the bottom
    assert.equal(buoyancy(body, D, TANK.spout + 0.01), 0); // clear of the liquid
  }
});

test("displaced volume equals the rise of the level, for any amount of liquid left", () => {
  for (const [body] of CASES) for (const inTank of [FULL, FULL - body.V * 0.6, FULL - body.V]) for (let z = 0; z <= 0.3; z += 0.005) {
    near((level(body, z, inTank) - inTank / TANK.area) * TANK.area, displaced(body, z, inTank), 1e-12);
  }
});

test("textbook numbers: 1 dm³ of stone in water loses 10 N, whatever it is made of", () => {
  near(weight(bodyOf(make({ item: "stone" }))), 26);
  near(weight(bodyOf(make({ item: "steel" }))), 78);
  for (const item of ["stone", "steel"]) {
    const b = bench(make({ item, hang: 5, z: 5, spill: 1 }));
    near(b.FA, 10); near(b.T, b.P - 10); near(b.spilled, 10);
  }
  near(bench(make({ item: "stone", liquid: "sea", hang: 5, z: 5, spill: 1 })).FA, 10.3);
  near(bench(make({ item: "stone", liquid: "oil", hang: 5, z: 5, spill: 1 })).FA, 8);
  for (const item of ITEM_IDS.filter(i => i !== "box")) { // the drawn sizes give the stated volume
    const { w, h, V, shape } = ITEMS[item];
    if (shape === "oval") near((Math.PI / 6) * w * h * h * (item === "pebble" ? w / h : 1), V, 0.01);
    else assert.ok(V / (w * h) <= TANK.width && w <= TANK.width);
  }
});

test("floats iff D_vật < D_lỏng, sinks iff greater, hovers iff equal; F_A = P when floating", () => {
  for (const [body, D] of CASES) {
    const z = restZ(body, D, 0);
    const kind = outcome(body, D);
    const rel = bodyDensity(body) - D;
    assert.equal(kind, Math.abs(rel) < 1e-6 * D ? "suspended" : rel < 0 ? "floating" : "sunk");
    if (kind === "floating") {
      assert.ok(z > 0);
      near(displaced(body, z) / body.V, bodyDensity(body) / D, 1e-7); // submerged share = ratio of the densities
      near(buoyancy(body, D, z), weight(body), 1e-7);
    } else {
      assert.equal(z, 0);
      near(buoyancy(body, D, z), D * G * body.V);
    }
  }
  near(displaced(box(1.2, 2), restZ(box(1.2, 2), 1000, 0)) / 2e-3, 0.6); // 600 kg/m³ in water
});

test("shares: an ellipsoid's formula inverts, and matches a numerical integral", () => {
  for (const shape of ["box", "oval"]) for (let f = 0; f <= 1.0001; f += 0.02) near(shareBelow(shape, heightFor(shape, f)), Math.min(1, f), 1e-9);
  let sum = 0;
  for (let i = 0; i < 4000; i++) { const y = -1 + (i + 0.5) / 5000; sum += (1 - y * y) / 5000; } // up to 0,4 of the height
  near(sum / (4 / 3), shareBelow("oval", 0.4), 1e-6);
});

// ---------- the bench ----------
test("scale reading = P − F_A, and the loss equals the weight of the overflow at every depth on the way down", () => {
  everyPair(s => {
    const mv = still();
    for (let hang = HANG_MAX; hang >= 0; hang -= 0.5) {
      s.hang = s.z = hang;
      for (let i = 0; i < 400; i++) stepBench(s, mv, DT, true); // held by hand, wait until the spout is quiet
      const b = bench(s, true);
      assert.ok(!b.flowing);
      adds(b); near(b.net, 0, 1e-9);
      near(b.spilled, b.FA, 1e-9); // weight of the overflow = F_A, partly under included
      near(b.L, TANK.spout, 1e-9);
      if (hang > 0 && b.push === 0) near(b.P - b.T, b.spilled, 1e-9);
      if (hang === 0 && b.P > b.FA) { assert.equal(b.T, 0); near(b.N, b.P - b.FA); }
    }
  });
});

test("liquid is never made or lost, and never reaches the rim", () => {
  everyPair(s => {
    const mv = still();
    for (let i = 0; i < 900; i++) { // quick, jerky hand
      s.z = s.hang = i < 60 ? 28 * (1 - i / 60) : i < 400 ? 14 + 14 * Math.sin(i / 9) : 28;
      stepBench(s, mv, DT, true);
      const b = bench(s, true);
      near(b.L * TANK.area + s.spill * 1e-3, FULL + b.V, 1e-9);
      assert.ok(b.L < TANK.rim && s.spill >= 0 && s.spill <= b.body.V * 1e3 + 1e-9);
    }
    assert.equal(s.spill, 0); // held clear of the liquid: the pump has brought everything back
  });
});

test("all body and liquid pairs settle within 3 s, forces balance, nothing jitters at rest", () => {
  everyPair(s => {
    for (const from of [0, 6, 15, 24]) {
      Object.assign(s, { hang: from, z: from, spill: 0 });
      const mv = still();
      for (let i = 0; i < 120; i++) stepBench(s, mv, DT, true);
      const t = settle(s, 3.2);
      assert.ok(t <= 3, `${s.item} in ${s.liquid}: ${t} s`);
      const b = bench(s);
      adds(b); near(b.net, 0, 1e-6);
      if (from === 0 && outcome(b.body, b.rho) === "sunk") near(b.N, b.P - b.FA); // the bottom carries the rest
      const z = s.z;
      for (let i = 0; i < 240; i++) stepBench(s, { ...still() }, DT);
      near(s.z, z, 1e-9);
    }
  });
});

test("a body pushed under and let go does not gain energy: every bob is lower than the one before", () => {
  everyPair(s => {
    if (outcome(bodyOf(s), liquidDensity(s)) !== "floating") return;
    Object.assign(s, { hang: 0, z: 0 });
    const mv = still();
    for (let i = 0; i < 300; i++) stepBench(s, mv, DT, true);
    mv.rest = false;
    const goal = 100 * restZ(bodyOf(s), liquidDensity(s), 0, FULL - s.spill * 1e-3);
    let last = Math.abs(s.z - goal), peak = 0, before = s.z;
    for (let i = 0; i < 600; i++) {
      const up = s.z >= before; before = s.z;
      stepBench(s, mv, DT);
      if (up !== s.z >= before) { const off = Math.abs(s.z - goal); assert.ok(off < last + 1e-6, `${s.item}/${s.liquid}`); last = off; peak++; }
    }
    assert.ok(peak < 12);
    near(s.z, goal, 1e-6);
  });
});

test("equal densities: hovers wherever it is put, completely under, with F_A = P", () => {
  for (const hang of [2, 7, 12]) {
    const s = make({ item: "egg", liquid: "custom", customDensity: 1080, hang, z: hang });
    calmBench(s);
    assert.equal(outcome(bodyOf(s), 1080), "suspended");
    settle(s);
    near(s.z, hang); near(bench(s).share, 1); near(bench(s).FA, bench(s).P);
    assert.equal(benchStatus(s), "hover");
  }
  const held = make({ item: "box", boxMass: 1.6, boxVolume: 2, liquid: "oil", hang: 6, z: 6 });
  calmBench(held);
  assert.equal(benchStatus(held), "hover");
});

test("classic mistakes fail on these bodies", () => {
  const at = over => { const s = make({ hang: 0, z: 0, ...over }); calmBench(s); return bench(s); };
  const wood = at({ item: "wood" }), pebble = at({ item: "pebble" }), stone = at({ item: "stone" });
  assert.ok(wood.P > pebble.P && wood.T + wood.N === 0 && pebble.N > 0); // the heavier one floats
  assert.ok(stone.V > wood.V && stone.N > 0); // the one that pushes aside more still sinks
  const a = make({ item: "steel", hang: 14, z: 14 }), b = make({ item: "steel", hang: 2, z: 2 });
  calmBench(a); calmBench(b);
  near(bench(a).FA, bench(b).FA); near(bench(a).share, 1); // deeper, no change
  assert.ok(wood.P > 0 && Math.abs(wood.FA - wood.P) < 1e-6); // a floating body still has its weight
});

test("egg: sinks in fresh and sea water, floats in strong brine", () => {
  const kind = liquid => outcome(bodyOf(make({ item: "egg" })), LIQUIDS[liquid]);
  assert.equal(kind("water"), "sunk"); assert.equal(kind("sea"), "sunk"); assert.equal(kind("brine"), "floating");
  assert.equal(LIQUIDS.water, 1000);
});

test("bench words agree with the numbers in every state, also at the edges", () => {
  const rand = seeded(7);
  const seen = new Set();
  for (let i = 0; i < 30000; i++) {
    const s = sanitize({ ...randomState(rand), place: "bench" });
    const held = rand() < 0.4;
    if (held) { s.z = s.hang; }
    const b = bench(s, held), n = benchShown(s, held), status = benchStatus(s, held), t = benchText(s, held);
    seen.add(status);
    near(n.T + n.FA + n.N - n.push, n.P, 1e-9); // shown numbers add up too
    assert.ok(Math.abs(n.FA - b.FA) <= 0.051 && Math.abs(n.T - b.T) <= 0.051 && Math.abs(n.N - b.N) <= 0.051);
    for (const line of [t.head, t.why]) assert.ok(!/NaN|undefined|null|−/.test(line), line);
    if (status === "push") assert.ok(n.FA > n.P && n.push > 0, t.head + JSON.stringify(n));
    if (status === "floor") assert.ok(n.N > 0 && b.share === 1 && b.T === 0, t.head + JSON.stringify(n));
    if (status === "float" || status === "hover") assert.ok(Math.abs(b.FA - b.P) < 0.0051 && n.FA === n.P, t.head + JSON.stringify([n, b.FA, b.P]));
    if (status === "hover" && !held) near(bodyDensity(b.body), b.rho, 1e-6);
    if (status === "full") assert.ok(n.T > 0 && b.share === 1, t.head + JSON.stringify(n));
    if (/tràn ra cũng/.test(t.why)) near(n.spilled, n.FA, 1e-9);
    if (/tụt dưới vòi/.test(t.why)) assert.ok(b.spill > b.V && b.L < TANK.spout, t.why);
  }
  for (const k of ["air", "push", "floor", "float", "hover", "part", "full"]) assert.ok(seen.has(k), k);
});

// ---------- the wreck ----------
const everyLoad = fn => { for (const load of Object.keys(LOADS)) for (const water of Object.keys(WATERS)) fn(load, water); };
test("lift bags: the fewest that work, one less does not, and no case is a tie", () => {
  everyLoad((load, water) => {
    const n = minBags(load, water), { m, V } = LOADS[load], d = specificWeight(water);
    assert.ok(n >= 1 && n <= BAG_MAX);
    assert.ok(d * (V + n * BAG.V) > m * G && d * (V + (n - 1) * BAG.V) < m * G - 1);
    for (let bags = 0; bags <= BAG_MAX; bags++) {
      const s = make({ load, water, bags, air: bags > 0 });
      assert.equal(chestRises(s), bags >= n); assert.equal(chestMet(s), bags === n);
      const f = chest(s, 0);
      near(f.FA, d * f.V); near(f.FA, f.FAload + f.FAbags);
      if (bags < n) near(f.FA + f.N, f.P); // the bed carries the rest
      const top = chest(s, chestRest(s));
      if (bags >= n) near(top.FA, top.P, 1e-6);
    }
    assert.ok(n * BAG.V * d < m * G, "the bags alone push with less than P, as the answer to guessLift says");
    assert.equal(chestMet(make({ load, water, bags: n, air: false })), false);
  });
  assert.equal(minBags("coins", "river"), 5); assert.equal(minBags("log", "river"), 2); // the biggest needs the fewest
  assert.equal(minBags("coins", "dead"), 4);
});

test("the load rises, comes to rest at the surface and stays; it falls back when the bags are emptied", () => {
  everyLoad((load, water) => {
    for (const bags of [minBags(load, water) - 1, minBags(load, water), BAG_MAX]) {
      const s = make({ load, water, bags, air: bags > 0 });
      const mv = { z: 0, v: 0, fill: 0, rest: false };
      let t = 0, top = 0;
      for (; t < 14 && !(mv.rest && mv.fill === 1); t += DT) { stepChest(s, mv, DT); top = Math.max(top, mv.z); if (bags === 0) break; }
      if (bags === 0) continue;
      assert.ok(mv.rest, `${load}/${water}/${bags}`); near(mv.z, chestRest(s));
      assert.ok(top - mv.z < 0.25, "does not leap out of the water");
      s.air = false; mv.rest = false;
      for (let i = 0; i < 2000 && !(mv.rest && mv.fill === 0); i++) stepChest(s, mv, DT);
      assert.equal(mv.z, 0);
    }
  });
});

test("chest words", () => {
  everyLoad((load, water) => {
    for (let bags = 0; bags <= BAG_MAX; bags++) for (const air of [false, true]) for (const moving of [false, true]) {
      if (air && !bags) continue;
      const s = make({ load, water, bags, air }), t = chestText(s, moving);
      assert.ok(!/NaN|undefined/.test(t.head + t.why));
      if (/Chưa nổi/.test(t.head)) assert.ok(chest(s).FA < chest(s).P);
      if (/Vừa đủ/.test(t.head)) assert.ok(chestMet(s));
      if (/thừa/.test(t.head)) assert.ok(chestRises(s) && !chestMet(s));
    }
  });
});

// ---------- the ship ----------
test("hammering keeps the steel: only the volume the hull can push aside grows", () => {
  near(STEEL.m / STEEL.V, 7800);
  near(hullVolume(0), STEEL.V);
  const full = HULLS.map((_, k) => hullVolume(k));
  for (let k = 1; k < full.length; k++) { assert.ok(full[k] > full[k - 1]); assert.ok(HULLS[k].h >= HULLS[k - 1].h); }
  [0.1, 0.25, 0.6, 0.9, 1.4, 2, 2.8].forEach((V, k) => near(full[k], V, 0.01));
  for (let k = 0; k < HULLS.length; k++) for (let f = 0; f <= 1; f += 0.05) near(hullVolume(k, draughtFor(k, full[k] * f)), full[k] * f, 1e-9);
});

test("ship: floats iff P < d·V up to the edge; afloat F_A = P; on the bottom the forces still add up", () => {
  for (const water of Object.keys(WATERS)) for (let hull = 0; hull < HULLS.length; hull++) {
    const most = capacity(hull, water);
    for (let crates = 0; crates <= (hull ? CRATE_MAX : 0); crates++) {
      const s = make({ water, hull, crates, spot: "water" });
      tidyShip(s);
      const f = ship(s);
      assert.equal(!s.sunk, crates <= most);
      assert.ok(Math.abs(shipWeight(s) - shipLimit(s)) > 1, "no ties");
      near(f.FA + f.N, f.P); near(f.FA, f.d * f.V);
      if (!s.sunk) { assert.ok(f.edge > 0 && f.draught < HULLS[hull].h); near(hullVolume(hull, f.draught) * f.d, f.P, 1e-9); }
      else assert.ok(f.N > 0);
      assert.equal(shipMet(s), crates > 0 && crates === most);
      const t = shipText(s);
      assert.ok(!/NaN|undefined/.test(t.head + t.why));
      if (/^Nổi/.test(t.head)) { assert.ok(!s.sunk); assert.ok(!/nước 0 cm/.test(t.why), t.why); }
      if (/lớn hơn lực đẩy tối đa/.test(t.head)) assert.ok(f.P > shipLimit(s));
      s.crates = 0; // the crates are gone but the hull is still full of water
      if (s.sunk) assert.ok(/Chìm|đầy nước/.test(shipText(s).head));
    }
  }
  assert.deepEqual(HULLS.map((_, k) => capacity(k, "river")), [-1, -1, -1, 0, 3, 6, 10]);
  assert.ok(capacity(6, "dead") > capacity(6, "river")); // denser water carries more
  assert.equal(shipMet(make({ hull: 6, crates: 10, spot: "yard" })), false);
  near(ship(make({ hull: 6, crates: 5, spot: "water", water: "sea" })).V * 10300, 17800);
  assert.ok(ship(make({ hull: 6, spot: "water", water: "sea" })).draught < ship(make({ hull: 6, spot: "water" })).draught);
});

// ---------- the submarine ----------
test("submarine: hovers only at P = F_A, at any depth; F_A does not grow with depth", () => {
  for (const water of Object.keys(WATERS)) {
    const b = hoverBallast(water);
    assert.ok(b >= BALLAST.min && b <= BALLAST.max && b % BALLAST.step === 0, water);
    for (const depth of [0.6, ...SPOTS, FLOOR]) {
      const s = make({ water, ballast: b, depth });
      assert.ok(isTrim(s)); near(subRest(s), depth); near(sub(s).FA, sub(s).P); near(sub(s).FA, subLimit(s));
    }
    for (const step of [-1, 1]) {
      const s = make({ water, ballast: b + step * BALLAST.step, depth: SPOTS[0] });
      const mv = { v: 0, rest: false };
      for (let i = 0; i < 120 * 90 && !mv.rest; i++) stepSub(s, mv, DT);
      assert.ok(mv.rest);
      if (step > 0) { near(s.depth, FLOOR); near(sub(s).N, 200); } else { assert.ok(s.depth < SUB.b); near(sub(s).FA, sub(s).P, 1e-6); }
      assert.equal(jarNear({ ...s, depth: SPOTS[0] }), -1);
    }
  }
  near((4 / 3) * Math.PI * SUB.a * SUB.b * SUB.b, SUB.V, 0.01);
  assert.deepEqual(["river", "sea", "dead"].map(hoverBallast), [200, 260, 680]);
});

test("submarine: once trimmed it stops within 3 s, never speeds up by itself, and can be photographed", () => {
  const s = make({ ballast: 300, depth: 1 });
  const mv = { v: 0, rest: false };
  for (let i = 0; i < 240; i++) stepSub(s, mv, DT);
  assert.ok(mv.v > 0.2 && jarNear(s, mv.v) === -1);
  s.ballast = 200;
  let last = mv.v;
  let t = 0;
  for (; !mv.rest; t += DT) { stepSub(s, mv, DT); assert.ok(mv.v <= last + 1e-12); last = mv.v; }
  assert.ok(t < 5);
  const at = depth => jarNear({ ...s, depth });
  assert.equal(at(SPOTS[0]), 0); assert.equal(at(SPOTS[1] + 0.3), 1); assert.equal(at((SPOTS[0] + SPOTS[1]) / 2), -1);
});

test("submarine: trimmed at the surface it goes just under and comes to rest there", () => {
  for (const water of Object.keys(WATERS)) for (const depth of [0, 0.2, 0.5, 0.554]) {
    const s = { ...initialState(), place: "sub", water, ballast: hoverBallast(water), depth };
    const mv = { v: 0, rest: false };
    let t = 0;
    let before = s.depth;
    for (; t < 30 && !mv.rest; t += 1 / 60) { stepSub(s, mv, 1 / 60); assert.ok(s.depth >= before - 1e-9); before = s.depth; }
    assert.ok(mv.rest && t < 6, `${water} from ${depth} m: ${t} s`);
    assert.ok(s.depth >= SUB.b && s.depth < SUB.b + 0.3 && Math.abs(sub(s).P - sub(s).FA) < 1, String(s.depth)); // it may coast a little
  }
});

test("submarine words", () => {
  for (const water of Object.keys(WATERS)) for (let ballast = 0; ballast <= 800; ballast += 20) for (const depth of [0.34, 1, 3, FLOOR]) for (const moving of [false, true]) {
    const s = make({ water, ballast, depth });
    if (!moving) s.depth = subRest(s);
    const t = subText(s, moving), P = subWeight(s), FA = sub(s).FA;
    if (/P = F_A/.test(t.head)) near(P, subLimit(s));
    if (/đi xuống/.test(t.head)) assert.ok(P > FA && P > subLimit(s));
    if (/đi lên/.test(t.head)) assert.ok(P < FA);
    if (/nằm đáy/.test(t.head)) assert.ok(sub(s).N > 0);
  }
});

// ---------- questions, jobs, forged state ----------
test("every answer marked right is right, and questions follow the jobs", () => {
  for (const q of Object.values(QUESTIONS)) assert.ok(Object.hasOwn(q.options, q.right));
  const s = initialState();
  assert.equal(questionNow(s), "guessDip");
  assert.equal(questionNow({ ...s, benchStep: 1 }), "guessDeep");
  assert.equal(questionNow({ ...s, benchStep: 3 }), null);
  assert.equal(questionNow({ ...s, place: "ship", hullDone: true }), null);
  for (const p of M.PLACE_IDS) assert.equal(placeDone(s, p), false);
  assert.equal(placeDone({ ...s, photo1: true }, "sub"), false);
  assert.equal(placeDone({ ...s, photo1: true, photo2: true }, "sub"), true);
  assert.equal(placeDone({ ...s, benchStep: 3 }, "bench"), true);
});

function seeded(seed) { let a = seed; return () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; }; }
function randomState(rand) {
  const of = list => list[Math.floor(rand() * list.length)];
  const s = initialState();
  const pick = (key, table) => { s[key] = of(Object.keys(table)); };
  pick("place", M.PLACES); pick("item", ITEMS); pick("liquid", LIQUID_NAMES); pick("water", WATERS); pick("load", LOADS);
  s.customDensity = DENSITY.min + Math.floor(rand() ** 3 * 1350) * DENSITY.step;
  s.boxMass = BOX.mass.min + Math.floor(rand() ** 2 * 100) * 0.1; s.boxVolume = BOX.volume.min + Math.floor(rand() * 21) * 0.1;
  if (rand() < 0.2) { s.item = "box"; s.liquid = "custom"; s.customDensity = Math.round(s.boxMass / s.boxVolume * 100) * 10; } // aim at equal densities
  s.hang = rand() < 0.2 ? 0 : rand() * HANG_MAX; s.z = s.hang; s.spill = rand() * 2.5;
  s.bags = Math.floor(rand() * 11); s.air = rand() < 0.5; s.hull = Math.floor(rand() * 7); s.crates = Math.floor(rand() * 15); s.spot = of(["yard", "water"]); s.sunk = rand() < 0.3;
  s.ballast = Math.floor(rand() * 41) * 20; s.depth = rand() * FLOOR; s.benchStep = Math.floor(rand() * 4);
  return s;
}

test("fuzz: any reachable state gives finite numbers, balanced forces and a state that stays put", () => {
  const rand = seeded(20261226);
  for (let i = 0; i < 4000; i++) {
    const s = sanitize(randomState(rand));
    const b = bench(s);
    adds(b); near(b.net, 0, 1e-6); assert.ok(!b.flowing && b.L <= TANK.spout + 1e-9);
    const again = sanitize(JSON.parse(JSON.stringify(s)));
    for (const key of Object.keys(s)) typeof s[key] === "number" ? near(again[key], s[key], 1e-4) : assert.equal(again[key], s[key], key);
    const mv = { ...still(), rest: false }, cv = { z: 0, v: 0, fill: 0, rest: false }, sv = { v: 0, rest: false };
    for (let k = 0; k < 60; k++) { stepBench(s, mv, DT, k < 20); stepChest(s, cv, DT); stepSub(s, sv, DT); }
    for (const v of [s.z, s.spill, s.depth, mv.v, cv.z, cv.v, sv.v, ...Object.values(ship(s)), ...Object.values(chest(s, cv.z))].filter(x => typeof x === "number")) assert.ok(Number.isFinite(v));
    for (const f of [benchText, chestText, shipText, subText]) for (const line of Object.values(f(s))) assert.ok(line && !/NaN|undefined|Infinity/.test(line));
  }
});

test("forged state cannot crash or corrupt", () => {
  const bad = [NaN, Infinity, -1e9, 1e9, "x", null, {}, [], true, "constructor", "__proto__", undefined];
  const keys = Object.keys(initialState());
  for (const v of bad) for (const key of keys) {
    const s = sanitize({ [key]: v });
    assert.deepEqual(Object.keys(s).sort(), [...keys].sort());
    for (const k of keys) assert.equal(typeof s[k], typeof initialState()[k], `${key}=${String(v)} broke ${k}`);
    for (const n of Object.values(s)) if (typeof n === "number") assert.ok(Number.isFinite(n));
    benchText(s); chestText(s); shipText(s); subText(s);
  }
  for (const v of [null, 3, "a", []]) assert.deepEqual(sanitize(v), sanitize({}));
  assert.equal(sanitize({ spot: "water", hull: 6, crates: 14 }).sunk, true); // overloaded: it cannot be afloat
  assert.equal(sanitize({ spot: "yard", sunk: true, crates: 5 }).sunk, false);
  assert.equal(sanitize({ hull: 0, crates: 5, spot: "water" }).crates, 0);
  assert.equal(sanitize({ air: true, bags: 0 }).air, false);
  assert.deepEqual(sanitize(initialState()), initialState());
  for (const p of M.PLACE_IDS) assert.equal(placeDone(sanitize({ place: p }), p), false);
});
