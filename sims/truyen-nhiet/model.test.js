import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
const {
  MATERIALS, material, AIR, WATER, SIGMA, G, num, deg, duration, diffusivity, erfc, longBar, lineStep, stored, SPOON, spoonLine, handleTemperature, steadyHandle, soaked,
  PAW, touchLine, skinTemperature, heatIntoPlate, contactTemperature, waterDensity, waterLift, airLift, makeFluid, fluidLimit, flow, velocityAt, fluidHeat, topSpeed,
  TUBE, flameGap, iceLeft, tubeTemperature, ROOM, spots, radiated, SURFACES, SUN, YARD, DISC, airExchange, discStep, BAG, bagStep, reflected, ICE, iceExchange, iceStep,
  FLASK, PIECES, flaskFlows, JOBS, PART_KEYS, LETTERS, ASK, SPOONS_HELD, RANGE, snap, initialState, partKey, isDone, markDone, locked, guessRight, nextPart, startPart, canSet,
  asked, spoonIds, setPiece, sanitize, speedOf, newRun, advance, finish, verdict, touch, plateIds, touchReady, touchVerdict, offerSpoon,
} = M;

const near = (a, b, rel = 1e-6, abs = 1e-12) => assert.ok(Math.abs(a - b) <= Math.max(abs, rel * Math.abs(b)), `${a} ≠ ${b}`);
const at = (key, more = {}) => ({ ...startPart(initialState(), JOBS[Number(key[0]) - 1].id, Number(key[2])), ...more });
const rooms = new Map(); // the rooms take the longest to work out, so each is worked out once
const played = s => { if (s.job !== "room") return finish(newRun(s)); const k = `${s.part} ${s.device}`; if (!rooms.has(k)) rooms.set(k, finish(newRun(s))); return rooms.get(k); };
const play = s => { const run = played(s); assert.ok(run.over); return { run, ...verdict(s, run) }; };
const sum = list => list.reduce((a, b) => a + b, 0);
/** Every combination of the four flask pieces that can be built. */
const BUILDS = Array.from({ length: 16 }, (_, n) => Object.fromEntries(PIECES.map((p, i) => [p, !!(n & (1 << i))]))).filter(p => p.shell || (!p.vacuum && !p.silver));
const all = p => PIECES.every(k => p[k]);
const memo = new Map();
const tube = (lamp, ice) => { const k = lamp + ice; if (!memo.has(k)) memo.set(k, finish(newRun(at("3.2", { lamp, ice })))); return memo.get(k); };

// ---------- words ----------
test("numbers are written the Vietnamese way", () => {
  assert.equal(num(12.34, 1), "12,3");
  assert.equal(num(0.5, 1), "0,5");
  assert.equal(num(-3), "−3");
  assert.equal(num(-0.2), "0"); // no "−0"
  assert.equal(deg(19.96, 1), "20,0 °C");
  assert.equal(duration(59.4), "59 giây");
  assert.equal(duration(59.6), "1 phút");
  assert.equal(duration(249), "4 phút 9 giây");
  assert.equal(duration(7200), "2 giờ");
  assert.equal(duration(14213), "3 giờ 57 phút");
  assert.equal(duration(3599.7), "1 giờ");
});

// ---------- conduction ----------
test("erfc matches known values", () => {
  near(erfc(0), 1, 1e-6);
  near(erfc(0.5), 0.4795001, 1e-5);
  near(erfc(1), 0.1572992, 1e-5);
  near(erfc(2), 0.0046777, 1e-3);
});

test("materials: the same order by k as by diffusivity; metals conduct best", () => {
  const byK = [...MATERIALS].sort((a, b) => b.k - a.k).map(m => m.id), byAlpha = [...MATERIALS].sort((a, b) => diffusivity(b) - diffusivity(a)).map(m => m.id);
  assert.deepEqual(byK, ["copper", "aluminium", "steel", "glass", "wood"]);
  assert.deepEqual(byAlpha, byK);
  near(diffusivity(material("copper")), 400 / (8960 * 385));
  for (const m of MATERIALS) assert.equal(m.metal, m.k > 10);
  assert.ok(MATERIALS.every(m => m.k > AIR.k && (m.id === "wood" || m.k > WATER.k)));
  assert.equal(material("no such thing").id, "copper");
});

test("the row of cells agrees with the textbook solution for a long bar without losses", () => {
  const m = material("copper"), n = 200, dx = 0.0025, A = 1e-4, g = (m.k * A) / dx;
  const line = { T: Array(n).fill(20), C: Array(n).fill(m.rho * m.c * A * dx), link: Array(n).fill(g), side: Array(n).fill(0), feed: 2 * g, source: 100, air: 20, in: 0, out: 0 };
  for (let i = 0; i < 300; i++) lineStep(line, 0.1);
  for (const x of [0.01, 0.03, 0.06, 0.1]) {
    const c = x / dx - 0.5, i = Math.floor(c), T = line.T[i] + (c - i) * (line.T[i + 1] - line.T[i]);
    assert.ok(Math.abs(T - longBar(m, x, 30, 100, 20)) < 0.2, `${x}: ${T}`);
  }
  assert.equal(longBar(m, 0.05, 0, 100, 20), 20);
  near(longBar(m, 0, 10, 100, 20), 100);
});

test("spoon: heat only runs from hot to cold, no cell leaves the range, and the books close", () => {
  for (const m of MATERIALS) for (const dt of [1 / 120, 0.5, 7, 60]) {
    const line = spoonLine(m.id);
    for (let i = 0; i < 40; i++) {
      lineStep(line, dt);
      line.T.forEach((T, k) => {
        assert.ok(T >= SPOON.air - 1e-9 && T <= SPOON.soup + 1e-9);
        if (k) assert.ok(T <= line.T[k - 1] + 1e-9, `${m.id}: hotter further from the soup`);
      });
    }
    near(stored(line, SPOON.air), line.in - line.out, 1e-9, 1e-9);
  }
});

test("spoon: after a long time the cells reach the textbook fin, and better conductors are hotter at the end", () => {
  let before = Infinity;
  for (const m of MATERIALS) {
    const line = spoonLine(m.id);
    for (let i = 0; i < 3000; i++) lineStep(line, 60);
    for (const x of [2, 5, 8, 11]) assert.ok(Math.abs(handleTemperature(line, x) - steadyHandle(m.id, x)) < 0.6, `${m.id} at ${x}: ${handleTemperature(line, x)} vs ${steadyHandle(m.id, x)}`);
    const end = steadyHandle(m.id, 12);
    assert.ok(end < before + 1e-6 && end >= SPOON.air); before = end;
    near(steadyHandle(m.id, 0), SPOON.soup);
  }
  assert.ok(Math.abs(soaked(["wood"])[0].end - SPOON.air) < 0.5);
});

test("butter: copper before aluminium before steel at every distance; glass and wood never let go beyond 3 cm", () => {
  for (let bead = RANGE.bead.min; bead <= RANGE.bead.max; bead++) {
    const run = finish(newRun(at("1.1", { done: "1.1", bead, spoonA: "copper", spoonB: "aluminium", spoonC: "steel" })));
    const [a, b, c] = run.fell;
    assert.ok(a > 0 && a < b, `${bead}: ${run.fell}`);
    if (c) assert.ok(b < c); else assert.ok(steadyHandle("steel", bead) < SPOON.melt + 0.7);
    for (const [i, id] of run.ids.entries()) if (run.fell[i]) assert.ok(steadyHandle(id, bead) > SPOON.melt - 0.7);
    const poor = finish(newRun(at("1.1", { done: "1.1", bead, spoonA: "glass", spoonB: "wood", spoonC: "copper" })));
    assert.ok(poor.fell[2] > 0);
    if (bead > 3) assert.equal(poor.fell[1], 0);
  }
});

test("falling time does not depend on how finely the time is cut", () => {
  const fell = dt => { const r = newRun(at("1.1")); while (!advance(r, dt)); return r.fell; };
  const a = fell(25 / 120), b = fell(1);
  near(a[0], b[0], 0.01); near(a[1], b[1], 0.01);
});

// ---------- touching ----------
test("a touch: paw and plate exchange the same heat, nothing leaves the range, contact near the textbook value", () => {
  for (const m of MATERIALS) for (const plate of [0, 10, 25, 33, 50, 60]) {
    const line = touchLine(m.id, plate), from = [...line.T];
    lineStep(line, PAW.hold);
    const lo = Math.min(plate, PAW.warm) - 1e-9, hi = Math.max(plate, PAW.warm) + 1e-9;
    assert.ok(line.T.every(T => T >= lo && T <= hi));
    near(stored(line, from), line.in - line.out, 1e-9, 1e-9);
    assert.equal(line.out, 0);
    const skin = skinTemperature(line), q = heatIntoPlate(line);
    assert.ok(Math.sign(Math.round(q * 1e6)) === Math.sign(PAW.warm - plate), "heat goes from the hotter to the colder");
    assert.ok(Math.abs(skin - contactTemperature(m.id, plate)) < 0.09 * Math.abs(PAW.warm - plate) + 1e-9, `${m.id} ${plate}: ${skin} vs ${contactTemperature(m.id, plate)}`);
  }
});

test("equal temperatures, unequal feelings: the better conductor moves more heat and the skin ends closer to the plate", () => {
  for (const plate of [0, 10, 20, 45, 60]) {
    const heat = id => Math.abs(touch(id, plate).heat), off = id => Math.abs(touch(id, plate).skin - plate);
    for (const metal of ["copper", "aluminium", "steel"]) assert.ok(heat(metal) > 1.5 * heat("glass") && off(metal) < 0.7 * off("glass"));
    assert.ok(heat("glass") > 1.5 * heat("wood") && off("glass") < 0.7 * off("wood"));
    // Among thick metal plates copper is first and steel last. These plates are only 10 mm thick and warm through
    // during the touch, so the three metals feel the same within one degree, and that is what the words must say.
    const thick = ["copper", "aluminium", "steel"].map(id => Math.abs(contactTemperature(id, plate) - plate));
    assert.ok(thick[0] < thick[1] && thick[1] < thick[2]);
    const s = at("2.1", { done: "2.1", plate, plateA: "aluminium", plateB: "steel" });
    assert.match(touchVerdict(s, { skin: [touch("aluminium", plate), touch("steel", plate)], read: [] }).text, /gần như nhau/);
  }
  assert.ok(Math.abs(touch("steel", 33).heat) < 1e-9);
});

// ---------- convection ----------
test("warm fluid is lighter and rises, cold fluid sinks; water is densest at 4 °C", () => {
  near(waterDensity(20), 998.2, 1e-4);
  near(waterDensity(90), 965.3, 2e-3);
  for (let t = 5; t < 100; t++) assert.ok(waterDensity(t + 1) < waterDensity(t));
  assert.ok(waterDensity(4) > waterDensity(0) && waterDensity(4) > waterDensity(8));
  assert.ok(waterLift(60) > 0 && waterLift(10) < 0 && waterLift(20) === 0);
  near(airLift(30), (G * 10) / 293.15);
  assert.ok(airLift(10) < 0);
});

const cell = lift => makeFluid({ nx: 12, ny: 12, d: 0.01, depth: 0.1, fluid: WATER, nu: 1e-5, start: 20, lift, dtMax: 0.05 });
test("the flow: carries all its heat along, keeps to the box, invents no new extremes", () => {
  const f = cell(waterLift);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) f.T[j * 12 + i] = 80;
  const heat = fluidHeat(f);
  for (let k = 0; k < 600; k++) { flow(f, fluidLimit(f)); assert.ok(f.T.every(T => T >= 20 - 1e-9 && T <= 80 + 1e-9)); }
  near(fluidHeat(f), heat, 1e-9);
  assert.ok(topSpeed(f) > 0);
  const e = 1e-6, L = 0.12;
  for (const u of [0.013, 0.052, 0.095]) {
    assert.ok(Math.abs(velocityAt(f, 0, u).u) < 1e-12 && Math.abs(velocityAt(f, L, u).u) < 1e-12, "no flow through the side walls");
    assert.ok(Math.abs(velocityAt(f, u, 0).v) < 1e-12 && Math.abs(velocityAt(f, u, L).v) < 1e-12, "no flow through floor and ceiling");
    for (const y of [0.013, 0.052, 0.095]) {
      const div = (velocityAt(f, u + e, y).u - velocityAt(f, u - e, y).u + velocityAt(f, u, y + e).v - velocityAt(f, u, y - e).v) / (2 * e);
      assert.ok(Math.abs(div) < 1e-4 * (topSpeed(f) / 0.01) + 1e-9, `div ${div}`);
    }
  }
});

test("warm water rises above the heater and comes down on the far side; hotter water turns faster; warm on top stays still", () => {
  const stir = (T, low) => { const f = cell(waterLift); for (let k = 0; k < 200; k++) { for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) f.T[(low ? j : 11 - j) * 12 + i] = T; flow(f, 0.02); } return f; };
  const mild = stir(30, true), hot = stir(70, true);
  assert.ok(velocityAt(hot, 0.012, 0.06).v > 0);
  assert.ok(velocityAt(hot, 0.08, 0.06).v < 0);
  assert.ok(topSpeed(hot) > 1.5 * topSpeed(mild));
  const top = cell(waterLift);
  for (let j = 8; j < 12; j++) for (let i = 0; i < 12; i++) top.T[j * 12 + i] = 80;
  for (let k = 0; k < 200; k++) flow(top, 0.02);
  assert.ok(topSpeed(top) < 1e-9, "light water on top does not move");
  const upside = cell(waterLift);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) upside.T[j * 12 + i] = 80;
  upside.T[3] = 81;
  for (let k = 0; k < 400; k++) flow(upside, 0.02);
  assert.ok(topSpeed(upside) > 1e-3, "light water below does");
});

const tubeBooks = run => run.in - run.out - run.steam - (TUBE.ice - run.ice) * 334 - (fluidHeat(run.f) - run.f.cap * run.f.T.length * TUBE.start);
test("tube: the heat of the flame is all accounted for: water, ice, steam, air", () => {
  for (const [lamp, ice] of [[12, "bottom"], [2, "bottom"], [4, "top"], [12, "top"]]) {
    const run = tube(lamp, ice);
    near(run.in, TUBE.power * run.t, 1e-6);
    assert.ok(Math.abs(tubeBooks(run)) < 1e-6 * run.in, `${lamp} ${ice}: ${tubeBooks(run)}`);
    assert.ok(run.f.T.every(T => T >= -1e-9 && T <= 100));
  }
});

test("tube: from the top the water boils and the ice stays; from below it all turns over", () => {
  const top = tube(12, "bottom");
  assert.ok(top.boiled > 0 && iceLeft(top) > 0.9);
  assert.ok(tubeTemperature(top, 13) > 97 && tubeTemperature(top, 3) < 12);
  const low = tube(1, "bottom");
  assert.equal(low.ice, 0);
  // the same flame, the same ice, the same distance: below the ice it melts, above it does not
  const under = tube(4, "top"), over = tube(10, "bottom");
  assert.equal(flameGap({ lamp: 4, ice: "top" }), 8); assert.equal(flameGap({ lamp: 10, ice: "bottom" }), 8);
  assert.equal(under.ice, 0); assert.ok(iceLeft(over) > 0.8);
});

test("room: heater low and cooler high reach everyone; the other way round they do not", () => {
  for (const [key, good, bad] of [["4.1", [0.2, 0.4], [0.8, 1.3, 1.8, 2.1, 2.4]], ["4.2", [1.8, 2.1, 2.4], [0.2, 0.4, 0.8, 1.3]]]) {
    for (const device of good) assert.ok(play(at(key, { device })).met, `${key} at ${device}`);
    for (const device of bad) {
      const { run, met } = play(at(key, { device })), [cat, , owl] = spots(run);
      assert.ok(!met, `${key} at ${device}`);
      assert.ok(owl.t > cat.t, "the warm air is at the top");
      near(fluidHeat(run.f) - run.f.cap * run.f.T.length * ROOM[run.season].start, run.in - run.out, 1e-6, 1e-3);
      const { out, start, device: hot } = ROOM[run.season], ends = [out, start, hot];
      assert.ok(run.f.T.every(T => T >= Math.min(...ends) - 1e-6 && T <= Math.max(...ends) + 1e-6));
    }
  }
});

// ---------- radiation ----------
test("radiation goes as T⁴, needs no air, and is nothing between equal temperatures", () => {
  near(radiated(1, 27, -273.15), SIGMA * 300.15 ** 4);
  assert.equal(radiated(0.9, 20, 20), 0);
  assert.ok(radiated(0.9, 10, 20) < 0);
  assert.equal(airExchange(0), 0);
  for (let p = 5; p <= 100; p += 5) assert.ok(airExchange(p / 100) > airExchange((p - 5) / 100));
});

test("black absorbs most; absorbed + reflected = incident; good absorbers of warm radiation are good emitters", () => {
  const s = SURFACES;
  assert.ok(s.black.a > s.white.a && s.white.a > s.shiny.a);
  assert.ok(s.black.eps > s.shiny.eps && s.white.eps > s.shiny.eps);
  for (const id of Object.keys(s)) near(reflected(id, SUN) + s[id].a * SUN, SUN);
});

test("discs and bags: heat in − heat out = heat stored, and a disc settles where they are equal", () => {
  for (const share of [0, 0.3, 1]) {
    const d = { T: YARD, in: 0, out: 0 };
    for (let i = 0; i < 20000; i++) discStep(d, share, SUN, 0.5);
    near(DISC.cap * (d.T - YARD), d.in - d.out, 1e-6, 1e-3);
    near(2 * (airExchange(share) * (d.T - YARD) + radiated(0.95, d.T, YARD)), 0.95 * SUN, 1e-6);
  }
  const dark = { T: YARD, in: 0, out: 0 };
  for (let i = 0; i < 100; i++) discStep(dark, 1, 0, 1);
  assert.equal(dark.T, YARD);
  for (const key of ["5.2", "5.3"]) for (const b of play(at(key)).run.bags) near(BAG.cap * (b.T - (key === "5.3" ? BAG.hot : YARD)), b.in - b.out, 1e-9);
});

test("the disc in the vacuum gets at least as hot as the other for every amount of air", () => {
  let before = Infinity;
  for (let air = 0; air <= 100; air += 5) {
    const { run, met } = play(at("5.1", { air })), [a, b] = run.discs;
    assert.ok(b.T >= a.T - 1e-9 && b.T <= before); before = b.T;
    assert.equal(met, air === 0);
  }
});

// ---------- keeping heat ----------
test("a blanket only slows heat: less heat through in both directions, and the books of the ice close", () => {
  assert.ok(iceExchange(true) < iceExchange(false) / 5);
  const { run } = play(at("6.1", { wrap: 1 }));
  const [wrapped, bare] = run.blocks;
  assert.ok(wrapped.wrapped && !bare.wrapped && bare.mass === 0 && wrapped.mass > 0.6 * ICE.mass);
  near(wrapped.in, (ICE.mass - wrapped.mass) * 334, 1e-9);
  near(bare.in, ICE.mass * 334, 1e-3);
  const b = { wrapped: false, mass: ICE.mass, in: 0 };
  assert.ok(iceStep(b, 1) > 0);
});

test("flask: the three ways add up, the walls settle, and heat always runs from warm to cold", () => {
  for (const p of BUILDS) for (const t of [0, 10, 19.9, 20.1, 45, 70, 90]) {
    const f = flaskFlows(p, t);
    near(f.total, f.cond + f.conv + f.rad, 1e-12);
    for (const q of [f.cond, f.rad]) assert.ok(q * (t - FLASK.room) >= -1e-9);
    assert.ok(f.outer >= Math.min(t, FLASK.room) - 1e-6 && f.outer <= Math.max(t, FLASK.room) + 1e-6);
    if (p.vacuum) assert.equal(f.conv === 0, p.stopper, "no convection through a vacuum");
  }
  const full = { stopper: true, shell: true, vacuum: true, silver: true };
  assert.ok(flaskFlows({ ...full, silver: false }, 90).rad > 10 * flaskFlows(full, 90).rad, "silver stops radiation");
  assert.ok(flaskFlows({ ...full, silver: false }, 90).rad > flaskFlows({ ...full, silver: false }, 90).cond, "through the vacuum it is radiation that crosses");
});

test("flask: every piece helps, only all four keep the tea at 70 °C, and the lost heat is the heat the tea gave", () => {
  const end = p => play(at("6.2", p)).run;
  for (const p of BUILDS) {
    const run = end(p);
    assert.equal(run.T >= FLASK.want, all(p), JSON.stringify(p) + run.T);
    near(run.lost, FLASK.water * WATER.c * (FLASK.tea - run.T), 1e-9);
    for (const key of PIECES) if (!p[key] && (key === "stopper" || key === "shell" || p.shell)) assert.ok(end({ ...p, [key]: true }).T >= run.T - 0.01, `${key} makes it worse`);
    const cold = play(at("6.2", { ...p, done: "6.2", filling: "ice" })).run;
    near(-cold.lost, (FLASK.ice - cold.ice) * 334 + (cold.ice ? 0 : FLASK.ice * 4.18 * cold.T), 1e-6);
    if (all(p)) assert.ok(cold.ice > 0.9 * FLASK.ice, "the same flask keeps ice cold");
  }
});

// ---------- jobs ----------
test("the answer to every question is what the model does", () => {
  const right = key => LETTERS.indexOf(ASK[key].right);
  assert.deepEqual(PART_KEYS.filter(k => !ASK[k]), ["1.2", "3.2"]);
  for (const k of Object.keys(ASK)) { assert.equal(ASK[k].options.length, 3); assert.equal(new Set(ASK[k].options).size, 3); assert.ok(LETTERS.includes(ASK[k].right)); }
  const first = play(at("1.1")).run.fell;
  assert.equal(right("1.1"), first.indexOf(Math.min(...first.filter(Boolean))));
  assert.equal(right("2.1"), 2); // both plates are the same plate temperature: one number in the model
  const hot = plateIds(at("2.2")).map(id => touch(id, 50).skin);
  assert.equal(right("2.2"), hot[0] > hot[1] ? 0 : 1);
  assert.equal(at("2.2").plate, 50);
  assert.equal(right("3.1"), iceLeft(tube(12, "bottom")) > 0.9 ? 2 : 1);
  const best = key => [0.2, 1.3, 2.4].map(device => play(at(key, { device })).met);
  assert.deepEqual(best("4.1").map((m, i) => m === (i === right("4.1"))), [true, true, true]);
  assert.deepEqual(best("4.2").map((m, i) => m === (i === right("4.2"))), [true, true, true]);
  const [a, b] = play(at("5.1", { air: 0 })).run.discs;
  assert.equal(right("5.1"), b.T >= a.T ? 2 : 1);
  for (const key of ["5.2", "5.3"]) { const T = play(at(key)).run.bags.map(q => q.T); assert.equal(right(key), T.indexOf(Math.max(...T))); }
  assert.equal(right("6.1"), play(at("6.1", { wrap: 2 })).run.blocks[0].mass === 0 ? 1 : 0);
  const gap = flaskFlows({ stopper: true, shell: true, vacuum: true, silver: false }, 90);
  assert.equal(right("6.2"), gap.rad > gap.cond && gap.conv === 0 ? 2 : 0);
});

test("each job can be done and can be missed", () => {
  assert.ok(play(at("1.1")).met);
  for (const id of SPOONS_HELD) assert.equal(offerSpoon(id).met, id === "glass");
  const seen = (s, read) => ({ skin: plateIds(s).map(id => touch(id, s.plate)), read });
  const cold = at("2.1");
  assert.ok(!touchReady(cold, { skin: [], read: [10, 10] }) && !touchReady(cold, seen(cold, [])) && !touchReady(cold, seen(cold, [undefined, 10])));
  assert.ok(touchReady(cold, seen(cold, [10, 10])) && touchVerdict(cold, seen(cold, [10, 10])).met);
  const hot = at("2.2");
  assert.ok(touchReady(hot, seen(hot, [])) && touchVerdict(hot, seen(hot, [])).met);
  assert.ok(play(at("3.1")).met);
  for (const ice of ["top", "bottom"]) for (let lamp = 1; lamp <= 13; lamp++) {
    const s = at("3.2", { lamp, ice }), v = verdict(s, tube(lamp, ice)), gap = flameGap(s);
    assert.equal(v.met, ice === "top" && lamp <= 4, `${ice} ${lamp}: ${v.text}`);
    if (v.met) assert.ok(gap >= TUBE.away);
    if (/sôi rồi/.test(v.text)) assert.ok(tube(lamp, ice).boiled > 0);
    if (/chỉ cách đá/.test(v.text)) assert.ok(gap > 0 && gap < TUBE.away && v.text.includes(`${gap} cm`));
  }
  assert.ok(play(at("5.2")).met && play(at("5.3")).met && play(at("6.1", { wrap: 1 })).met && play(at("6.1", { wrap: 2 })).met);
  assert.ok(play(at("6.2", { stopper: true, shell: true, vacuum: true, silver: true })).met);
  assert.ok(!play(at("6.2", {})).met);
  assert.ok(!play(at("6.2", { stopper: true, shell: true, vacuum: true, silver: true, filling: "ice" })).met);
});

test("words agree with numbers: every pair and trio of spoons, every distance", () => {
  const ids = MATERIALS.map(m => m.id);
  for (let bead = 3; bead <= 10; bead++) for (const a of ids) for (const b of ids) {
    const s = at("1.1", { done: "1.1", bead, spoonA: a, spoonB: b, spoonC: ids[(ids.indexOf(a) + bead) % 5] }), { run, text } = play(s);
    const times = [...text.matchAll(/([a-zđủồôéỗ ]+?) sau ([^,.]*(?:,\d giây)?)/g)].map(m => m[2]);
    const different = new Set(run.fell.filter(Boolean).map(t => t.toFixed(6)));
    assert.equal(new Set(times).size, different.size, `${bead} ${run.ids}: ${text}`);
    if (!run.fell.some(Boolean)) assert.match(text, /Không cục bơ nào rơi/);
    for (const m of MATERIALS) assert.equal(text.toLowerCase().includes(m.name), run.ids.includes(m.id), text);
    assert.equal(/Kim loại dẫn nhiệt tốt/.test(text), run.ids.some(id => material(id).metal));
    const kept = Math.max(...run.ids.map((_, i) => (run.fell[i] ? 0 : handleTemperature(run.lines[i], bead))));
    assert.ok(kept < SPOON.melt);
    assert.ok(!text.includes(`chỉ ${SPOON.melt} °C`) || kept < SPOON.melt);
  }
});

test("words agree with numbers: every pair of plates at every temperature", () => {
  for (const a of MATERIALS) for (const b of MATERIALS) for (let plate = 0; plate <= 60; plate++) {
    const s = at("2.1", { done: "2.1", plate, plateA: a.id, plateB: b.id }), seen = { skin: [touch(a.id, plate), touch(b.id, plate)], read: [plate, plate] }, { text, met } = touchVerdict(s, seen);
    assert.ok(text.includes(deg(plate)));
    if (met) {
      const better = a.k > b.k ? a : b;
      assert.ok(a.id !== b.id && text.toLowerCase().includes(`${better.name} dẫn nhiệt tốt hơn`), text);
      assert.equal(/lạnh hơn/.test(text), plate < PAW.warm);
      const nums = [...text.matchAll(/da lên ([\d,−]+) °C.*chỉ ([\d,−]+) °C/g)][0];
      if (nums) assert.notEqual(nums[1], nums[2]);
    }
    assert.equal(/bỏng/.test(text), met && plate >= 45);
  }
});

test("words agree with numbers: rooms, bells, bags, ice and flasks", () => {
  for (const key of ["4.1", "4.2"]) for (const device of [0.2, 0.4, 0.8, 1.3, 1.8, 2.1, 2.4]) {
    const { run, met, text } = play(at(key, { device })), q = spots(run), want = ROOM[run.season].want;
    if (met) for (const o of q) assert.ok(key === "4.1" ? Number(num(o.t)) >= want : Number(num(o.t)) <= want);
    else { assert.ok(text.includes(deg(q[0].t)) && text.includes(deg(q[2].t)) && deg(q[0].t) !== deg(q[2].t)); assert.ok(key === "4.1" ? q[2].t > q[0].t : q[0].t < q[2].t); }
  }
  for (const key of ["5.2", "5.3"]) assert.equal(new Set(play(at(key)).run.bags.map(b => deg(b.T))).size, 3);
  for (const p of BUILDS) {
    const { run, text, met } = play(at("6.2", p));
    assert.ok(text.includes(deg(run.T)));
    assert.ok(met || Number(num(run.T)) < FLASK.want);
    if (/bay đi/.test(text)) assert.ok(!p.stopper);
    if (/chỉ có một lớp/.test(text)) assert.ok(!p.shell);
    if (/bức xạ nhiệt đi thẳng/.test(text)) assert.ok(p.shell && !p.silver && run.first.rad > run.first.cond);
    if (/Không khí trong khe vẫn/.test(text)) assert.ok(p.shell && !p.vacuum);
    const cold = play(at("6.2", { ...p, done: "6.2", filling: "ice" }));
    assert.equal(/đã tan hết/.test(cold.text), cold.run.ice === 0);
  }
});

test("job order, marking and what may be changed when", () => {
  const s = initialState();
  assert.equal(partKey(s), "1.1");
  assert.ok(locked(s) && !canSet(s, "bead"));
  s.guess = "a";
  assert.ok(!locked(s) && guessRight(s) && !canSet(s, "bead"));
  assert.ok(markDone(s) && !markDone(s));
  assert.ok(canSet(s, "bead") && !canSet(s, "lamp"));
  let n = 1; for (let q = nextPart(s); q; q = nextPart(s)) { startPart(s, q.job, q.part); n++; assert.equal(s.guess, "none"); }
  assert.equal(n, PART_KEYS.length);
  assert.equal(partKey(s), "6.2");
  s.guess = "c"; assert.ok(canSet(s, "vacuum") && !canSet(s, "filling"));
  setPiece(s, "vacuum", true); assert.ok(s.shell && s.vacuum);
  setPiece(s, "silver", true); setPiece(s, "shell", false); assert.ok(!s.vacuum && !s.silver);
  for (const [r, v, want] of [[RANGE.device, 1.34, 1.3], [RANGE.device, 99, 2.4], [RANGE.air, 12, 10], [RANGE.lamp, -4, 1], [RANGE.lamp, 4.6, 5]]) assert.equal(snap(v, r), want);
  for (const k of PART_KEYS) assert.ok(asked(at(k)));
  assert.ok(asked(at("4.1", { device: 2 })) && asked(at("5.1", { air: 0 })) && asked(at("6.2", { shell: true })), "what the task lets you move");
  assert.ok(!asked(at("1.1", { spoonA: "glass" })) && !asked(at("2.2", { plate: 20 })) && !asked(at("3.1", { lamp: 2 })) && !asked(at("6.2", { filling: "ice" })), "other things, other question");
  assert.ok(speedOf(at("2.1")) === 1 && PART_KEYS.every(k => speedOf(at(k)) >= 1));
});

test("sanitize: forged host state never gets through", () => {
  const base = initialState();
  for (const bad of [null, undefined, 7, "x", [], { job: "__proto__", part: 99, guess: "right", done: {}, spoonA: "gold", bead: NaN, plate: "50", lamp: Infinity, ice: 1, device: null, air: -5, stopper: "yes", filling: "soup" }]) assert.deepEqual(sanitize(bad, base), base);
  const s = sanitize({ job: "keep", part: 2, done: "6.1 9.9 1.1 6.1 <b>", guess: "b", vacuum: true, silver: true, shade: false, wrap: 2, _run: { over: true }, extra: 1 }, base);
  assert.equal(s.done, "1.1 6.1");
  assert.ok(!s.vacuum && !s.silver, "no vacuum without a second wall");
  assert.equal(s.shade, true); assert.equal(s.wrap, 0);
  assert.deepEqual(Object.keys(s), Object.keys(base));
  assert.equal(sanitize({ job: "spoons", part: 2, guess: "a" }, base).guess, "none");
  assert.equal(sanitize({ job: "touch", part: 2 }, base).plate, 50);
  assert.equal(sanitize({ job: "touch", part: 1, plate: 40 }, base).plate, 10, "a fair test keeps its settings until it is solved");
  assert.equal(sanitize({ job: "touch", part: 1, plate: 40, done: "2.1" }, base).plate, 40);
  assert.equal(sanitize({ done: "1.1 ".repeat(1e5) }, base).done, "1.1");
});

test("fuzz: random reachable states through every public function: no throw, no NaN, the books close", () => {
  let seed = 20240817;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, one = list => list[Math.floor(rnd() * list.length)];
  const ids = MATERIALS.map(m => m.id), finite = o => { for (const v of Object.values(o)) if (typeof v === "number") assert.ok(Number.isFinite(v), JSON.stringify(o).slice(0, 200)); };
  for (let n = 0; n < 160; n++) {
    const incoming = {
      job: one([...JOBS.map(j => j.id), "zzz"]), part: one([1, 2, 3, 0, 1.5]), guess: one(["none", ...LETTERS, 5]), done: PART_KEYS.filter(() => rnd() < 0.5).join(" "),
      spoonA: one(ids), spoonB: one(ids), spoonC: one([...ids, ""]), bead: rnd() * 14, plateA: one(ids), plateB: one(ids), plate: rnd() * 90 - 10, lamp: rnd() * 16, ice: one(["top", "bottom", 0]),
      device: rnd() * 3, air: rnd() * 130 - 10, shade: rnd() < 0.5, wrap: one([0, 1, 2]), stopper: rnd() < 0.5, shell: rnd() < 0.5, vacuum: rnd() < 0.5, silver: rnd() < 0.5, filling: one(["tea", "ice"]),
    };
    const s = sanitize(incoming, initialState());
    assert.deepEqual(sanitize(s, initialState()), s, "a clean state stays as it is");
    if (partKey(s) === "6.1") s.wrap = one([1, 2]);
    const run = newRun(s);
    if (!run) { assert.equal(s.job, "touch"); const seen = { skin: plateIds(s).map(id => touch(id, s.plate)), read: [s.plate, s.plate] }; assert.ok(touchReady(s, seen)); assert.match(touchVerdict(s, seen).text, /°C/); continue; }
    const cuts = one([0.02, 0.3, 1]) * run.speed;
    for (let i = 0; i < (run.f ? 6 : 25) && !advance(run, cuts * (0.2 + rnd())); i++) finite(run);
    if (run.f) { assert.ok(run.f.T.every(Number.isFinite)); if (run.kind === "tube") assert.ok(Math.abs(tubeBooks(run)) < 1e-5 * run.in + 1e-6); else near(fluidHeat(run.f) - run.f.cap * run.f.T.length * ROOM[run.season].start, run.in - run.out, 1e-6, 1e-3); const v = velocityAt(run.f, rnd() * 4, rnd() * 3); finite(v); }
    if (run.lines) for (const l of run.lines) near(stored(l, SPOON.air), l.in - l.out, 1e-8, 1e-8);
    if (run.kind !== "room" && run.kind !== "tube") finish(run);
    const v = verdict(s, run);
    assert.equal(typeof v.met, "boolean"); assert.ok(["good", "try"].includes(v.tone));
    assert.ok(!/NaN|undefined|Infinity|\d\.\d/.test(v.text), v.text);
    assert.equal(advance({ ...run, over: true }, 1), false);
    assert.ok(sum(Object.values(RANGE).map(r => r.max)) > 0);
  }
});
