import test from "node:test";
import assert from "node:assert/strict";
import {
  AIR, WATER, MEDIA, LIQUIDS, MYSTERIES, TORCH, EYE, BED, CHEST, CHESTS, FISH, CATCH, LAMP_SPOT, DIVER, PEARL, FIBRE, CORES, RANGE, MISSIONS, MISSION_IDS, ROWS, TRUE_GUESS,
  mediumOf, initialState, reflectionAngle, refractionAngle, criticalAngle, reflectance, bend, within, straightAtChest,
  chestShot, nextChest, seen, sightLine, strike, nextFish, labBend, flip, measure, reading, canAnswer, answerLiquid, nextLiquid, secretLiquid, wouldShow,
  diveShot, fibreLine, fibreBlocked, traceFibre, startMission, missionMet, tell, sanitize,
} from "./model.js";

const sin = d => Math.sin((d * Math.PI) / 180);
const tan = d => Math.tan((d * Math.PI) / 180);
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const steps = ({ min, max, step }) => Array.from({ length: Math.round((max - min) / step) + 1 }, (_, k) => within(min + k * step, { min, max, step }));
const at = (mission, more = {}) => { const s = initialState(); startMission(s, mission); return { ...s, ...more }; };

test("n1·sin i = n2·sin r", () => {
  for (const [n1, n2] of [[1, 1.33], [1, 1.5], [1.33, 1], [1.5, 1.33], [1, 2.42], [2.42, 1]]) {
    for (let i = 0; i <= 89; i += 0.5) {
      const r = refractionAngle(n1, n2, i);
      if (r !== null) close(n1 * sin(i), n2 * sin(r));
    }
  }
  close(refractionAngle(1, 1.33, 45), 32.1176, 1e-3); // textbook value for air -> water
});

test("angle of reflection equals angle of incidence", () => {
  for (let i = 0; i <= 89; i += 1) assert.equal(reflectionAngle(i), i);
});

test("critical angle is asin(n2/n1), with no refracted ray beyond it", () => {
  close(criticalAngle(1.33, 1), 48.7535, 1e-3);
  close(criticalAngle(1.5, 1), 41.8103, 1e-3);
  close(sin(criticalAngle(2.42, 1.33)), 1.33 / 2.42);
  for (const [n1, n2] of [[1.33, 1], [1.5, 1], [2.42, 1], [1.5, 1.33]]) {
    const c = criticalAngle(n1, n2);
    close(refractionAngle(n1, n2, c), 90, 1e-5);
    assert.notEqual(refractionAngle(n1, n2, c - 0.01), null);
    assert.equal(refractionAngle(n1, n2, c + 0.01), null);
    assert.equal(refractionAngle(n1, n2, 89), null);
    assert.equal(reflectance(n1, n2, c + 0.01), 1);
  }
  // going into a denser (or equal) medium there is never total internal reflection
  assert.equal(criticalAngle(1, 1.33), null);
  assert.equal(criticalAngle(1.5, 1.5), null);
  for (let i = 0; i <= 89; i += 1) assert.notEqual(refractionAngle(1, 1.33, i), null);
});

test("no bending and no reflection when n1 = n2", () => {
  for (const n of [1, 1.33, 2.42]) {
    for (let i = 0; i <= 89; i += 1) {
      close(refractionAngle(n, n, i), i, 1e-9);
      close(reflectance(n, n, i), 0, 1e-12);
    }
  }
});

test("reflected fraction: ((n1-n2)/(n1+n2))² at normal incidence, within 0..1 elsewhere", () => {
  close(reflectance(1, 1.5, 0), 0.04);
  close(reflectance(1.5, 1, 0), 0.04);
  for (let i = 0; i <= 89; i += 1) {
    const R = reflectance(1, 1.33, i);
    assert.ok(R >= 0 && R <= 1);
  }
});

test("presets", () => {
  const s = initialState();
  assert.equal(mediumOf(s.n1), s.medium1);
  assert.equal(mediumOf(s.n2), s.medium2);
  assert.equal(mediumOf(1.7), "custom");
  for (const m of MEDIA) assert.equal(mediumOf(m.n), m.value);
});

test("into the denser medium the ray bends towards the normal, out of it away from the normal", () => {
  for (let i = 1; i <= 89; i++) {
    assert.ok(refractionAngle(AIR, WATER, i) < i);
    const out = refractionAngle(WATER, AIR, i);
    assert.ok(out === null || out > i);
  }
  assert.equal(refractionAngle(AIR, WATER, 0), 0);
});

test("the reflected part grows all the way up to the critical angle and is then everything", () => {
  let last = -1;
  for (let i = 0; i < criticalAngle(WATER, AIR); i += 0.25) {
    const { reflected } = bend(WATER, AIR, i);
    assert.ok(reflected >= last - 2e-4, `at ${i}`); // near 0° the curve is flat
    last = Math.max(last, reflected);
  }
  assert.ok(bend(WATER, AIR, 0).reflected > 0.01); // there is always some
  assert.ok(bend(WATER, AIR, 48.5).reflected > 0.5);
  assert.deepEqual([bend(WATER, AIR, 49).reflected, bend(WATER, AIR, 49).total], [1, true]);
});

test("light is reversible: r back into the first medium gives i again, with the same reflected part", () => {
  for (let i = 0; i <= 85; i += 2.5) {
    const r = refractionAngle(AIR, 1.5, i);
    close(refractionAngle(1.5, AIR, r), i, 1e-6);
    close(reflectance(AIR, 1.5, i), reflectance(1.5, AIR, r), 1e-9);
  }
});

// ---------- 1: the chest ----------
test("chest: the drawn points lie on the rays with the computed angles", () => {
  for (const chestNo of [1, 2, 3, 4]) for (const aimChest of [0, 20, 43.5, 52, 66, 72]) {
    const s = at("chest", { chestNo, aimChest });
    const c = chestShot(s);
    close(tan(c.i), (c.entry - TORCH.x) / TORCH.y);
    close(sin(c.i), WATER * sin(c.r));
    close(tan(c.r), (c.floor - c.entry) / BED);
    close(tan(c.r), (c.end.x - c.entry) / -c.end.y, 1e-9); // where the beam is stopped is on the same line
  }
});

test("chest: aiming straight at it always falls short, aiming further out can always hit", () => {
  for (let chestNo = 1; chestNo <= CHESTS.length; chestNo++) for (const depth of steps(RANGE.depth)) {
    const s = at("chest", { chestNo, depth, guess: "toward" });
    s.aimChest = within(straightAtChest(s), RANGE.aimChest);
    const c = chestShot(s);
    assert.equal(c.straightHits, true);
    assert.equal(c.hit, false);
    assert.ok(c.miss < -0.05, `chest ${chestNo} at ${depth}: ${c.miss}`);
    const wins = steps(RANGE.aimChest).filter(aimChest => chestShot({ ...s, aimChest }).hit);
    assert.ok(wins.length >= 8, "a window of at least 4 degrees");
    assert.ok(Math.min(...wins) > s.aimChest);
  }
});

test("chest: the miss is measured from its nearer edge, with a sign", () => {
  const left = CHESTS[0] - CHEST.w / 2;
  const short = chestShot(at("chest", { aimChest: 30 }));
  close(short.miss, short.floor - left);
  assert.ok(chestShot(at("chest", { aimChest: 70 })).miss > 0);
});

test("mission 1: a hit, and only after the lamp has been switched on by a guess", () => {
  const s = at("chest", { aimChest: 52 });
  assert.equal(chestShot(s).hit, true);
  assert.equal(missionMet(s, "chest"), false);
  assert.equal(missionMet({ ...s, guess: "straight" }, "chest"), true); // a wrong guess is no obstacle
  assert.equal(missionMet({ ...s, guess: "toward", aimChest: 40 }, "chest"), false);
  nextChest(s);
  assert.equal(s.chestNo, 2);
  assert.equal(missionMet({ ...s, guess: "toward" }, "chest"), false); // the next one starts as a miss again
});

// ---------- 2: the fish ----------
test("fish: the light found between fish and eye obeys the law and takes the least time", () => {
  for (const fish of [...FISH, { x: 0.5, y: -0.4 }, { x: 6, y: -1 }]) {
    const v = seen(EYE, fish);
    close(sin(v.air), WATER * sin(v.water), 1e-9);
    close(EYE.x + EYE.y * tan(v.air), v.x, 1e-9);
    close(v.x - fish.y * tan(v.water), fish.x, 1e-6);
    const time = x => Math.hypot(x - EYE.x, EYE.y) + WATER * Math.hypot(fish.x - x, fish.y);
    assert.ok(time(v.x) <= time(v.x + 0.01) && time(v.x) <= time(v.x - 0.01)); // Fermat, found without angles
  }
});

test("fish: two eyes held level meet exactly at the computed image", () => {
  // independent check in three dimensions: extend both lines of sight and find where they cross
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  for (const [k, fish] of FISH.entries()) {
    const target = [fish.x, fish.y, 0]; // x to the right, y up, z towards us
    const [left, right] = [-0.032, 0.032].map(z => {
      const eye = [EYE.x, EYE.y, z];
      const flat = Math.hypot(target[0] - eye[0], target[2] - eye[2]);
      const { air } = seen({ x: 0, y: EYE.y }, { x: flat, y: fish.y });
      return { eye, dir: [((target[0] - eye[0]) / flat) * sin(air), -Math.cos((air * Math.PI) / 180), ((target[2] - eye[2]) / flat) * sin(air)] };
    });
    const across = cross(left.dir, right.dir);
    const gap = right.eye.map((v, j) => v - left.eye[j]);
    close(dot(gap, across) / Math.hypot(...across), 0, 1e-6); // the two lines do cross
    const t = dot(cross(gap, right.dir), across) / dot(across, across);
    const meet = left.eye.map((v, j) => v + t * left.dir[j]);
    const { image } = sightLine({ fishNo: k + 1 });
    close(meet[0], image.x, 1e-5);
    close(meet[1], image.y, 1e-3);
  }
});

test("fish: depth / n only when looking straight down, shallower still at a slant", () => {
  close(seen({ x: 1, y: 1.4 }, { x: 1, y: -1.2 }).seenDepth, 1.2 / WATER, 1e-9);
  close(seen({ x: 1, y: 1.4 }, { x: 1.02, y: -1.2 }).seenDepth, 1.2 / WATER, 1e-3);
  let last = 1.2 / WATER + 1e-9;
  for (let x = 0; x < 6; x += 0.25) {
    const d = seen({ x: 0, y: 1.4 }, { x, y: -1.2 }).seenDepth;
    assert.ok(d <= last && d > 0);
    last = d;
  }
});

test("fish: aimed at the image the straight net misses above, the bending lamp light hits", () => {
  for (let fishNo = 1; fishNo <= FISH.length; fishNo++) {
    const s = at("fish", { fishNo });
    s.aimFish = within(sightLine(s).air, RANGE.aimFish);
    const net = strike(s);
    assert.equal(net.hit, false);
    assert.ok(net.off > CATCH + 0.09, `fish ${fishNo}: ${net.off}`);
    const lamp = strike({ ...s, tool: "lamp" });
    assert.equal(lamp.hit, true);
    assert.ok(Math.abs(lamp.off) < 0.02);
    // the net needs a steeper aim: below the image
    const wins = steps(RANGE.aimFish).filter(aimFish => strike({ ...s, aimFish }).hit);
    assert.ok(wins.length >= 7 && Math.max(...wins) < s.aimFish);
  }
});

test("fish: `off` is the distance between the path and the fish", () => {
  const s = at("fish", { aimFish: 45 });
  const k = strike(s);
  close(Math.hypot(k.nearest.x - FISH[0].x, k.nearest.y - FISH[0].y), Math.abs(k.off), 1e-9);
  assert.equal(k.hit, Math.abs(k.off) <= CATCH);
  assert.ok(LAMP_SPOT < CATCH);
});

test("mission 2: caught with the net, not lit with the lamp, not merely aimed", () => {
  const s = at("fish", { aimFish: 43, struck: true });
  assert.equal(missionMet(s, "fish"), true);
  assert.equal(missionMet({ ...s, struck: false }, "fish"), false);
  assert.equal(missionMet({ ...s, tool: "lamp", aimFish: 49 }, "fish"), false);
  assert.equal(missionMet({ ...s, aimFish: 49 }, "fish"), false);
  nextFish(s);
  assert.deepEqual([s.fishNo, s.struck], [2, false]);
});

// ---------- 3: the liquid ----------
test("liquid: rounded readings still single out the right bottle, from above and from below", () => {
  for (let liquidNo = 1; liquidNo <= MYSTERIES.length; liquidNo++) {
    const s = at("liquid", { liquidNo });
    const n = secretLiquid(s).n;
    const nearest = x => LIQUIDS.reduce((a, b) => (Math.abs(b.n - x) < Math.abs(a.n - x) ? b : a)).n;
    for (let i = 25; i <= 85; i += 0.5) assert.equal(nearest(reading(s, i).n), n, `${liquidNo} at ${i}`);
    for (let i = 20; i < criticalAngle(n, AIR) - 0.5; i += 0.5) assert.equal(nearest(reading(s, -i).n), n, `${liquidNo} from below at ${i}`);
  }
});

test("liquid: what is measured obeys the law with the hidden index", () => {
  const s = at("liquid", { angle: 60 });
  const b = labBend(s);
  assert.equal(b.n1, AIR);
  assert.equal(b.n2, 1.47);
  close(sin(60) / sin(b.r), 1.47);
  s.below = true;
  assert.deepEqual([labBend(s).n1, labBend(s).total], [1.47, true]);
});

test("mission 3: measure first, then name the liquid; a wrong name says what should have been seen", () => {
  const s = at("liquid", { angle: 60 });
  assert.equal(answerLiquid(s, "oil"), false); // nothing measured yet
  assert.equal(s.liquidSolved, false);
  assert.equal(measure({ ...s, angle: 0 }), false);
  assert.equal(measure({ ...s, angle: 60, below: true }), false); // total reflection: nothing to read
  assert.match(tell({ ...s, below: true })[0], /không có tia khúc xạ để đo/);
  assert.equal(measure(s), true);
  assert.equal(measure(s), false); // the same angle twice
  assert.equal(canAnswer(s), true);
  assert.equal(answerLiquid(s, "ethanol"), false);
  close(wouldShow(s, "ethanol"), refractionAngle(1, 1.36, 60));
  assert.match(tell(s)[1], /i = 60°, r phải là 39,6°, còn em đo được 36,1°/);
  assert.equal(missionMet(s, "liquid"), false);
  assert.equal(answerLiquid(s, "nonsense"), false);
  assert.equal(answerLiquid(s, "oil"), true);
  assert.equal(missionMet(s, "liquid"), true);
  assert.match(tell(s)[1], /sin i \/ sin r cũng ra khoảng 1,47/);
  assert.match(tell({ ...s, liquidSolved: false, liquidAnswer: "none", measured: [-30] })[0], /n = sin r \/ sin i/); // measured from below
  assert.equal(measure({ ...s, angle: 30 }), false);
  nextLiquid(s);
  assert.deepEqual([s.liquidNo, s.liquidSolved, s.measured.length], [2, false, 0]);
  for (const angle of [20, 30, 40, 50]) measure(Object.assign(s, { angle }));
  assert.deepEqual(s.measured, [30, 40, 50].slice(-ROWS));
});

test("free lab: carrying the torch across the surface swaps the roles of the media", () => {
  const s = at("none", { angle: 60 });
  assert.equal(labBend(s).total, false);
  flip(s);
  assert.deepEqual([s.n1, s.n2, s.medium1, s.medium2, s.below], [1.33, 1, "water", "air", true]);
  assert.equal(labBend(s).total, true);
  flip(s);
  assert.deepEqual([s.n1, s.medium1, s.below], [1, "air", false]);
});

// ---------- 4: the diver ----------
test("diver: mirror geometry, and the pearl can only be reached by total reflection", () => {
  const wins = [];
  for (const aimDive of steps(RANGE.aimDive)) {
    const d = diveShot(at("diver", { aimDive }));
    close(d.entry, DIVER.x - DIVER.y * tan(d.i));
    close(d.end.x, d.entry - d.end.y * tan(d.i), 1e-9); // reflected under the same angle
    assert.ok(d.end.y < 0 && d.end.y >= -BED);
    if (d.hit) wins.push(aimDive);
    // distance from the shell to the ray, worked out from two points of the ray
    const [ux, uy] = [sin(d.i), -Math.cos((d.i * Math.PI) / 180)];
    close(Math.abs((PEARL.x - d.entry) * uy - PEARL.y * ux), Math.abs(d.gap), 1e-9);
    if (Math.abs(d.gap) <= PEARL.reach) assert.equal(d.hit, true, "no rock in the way of a hit");
  }
  assert.ok(wins.length >= 3);
  assert.ok(Math.min(...wins) > criticalAngle(WATER, AIR) + 2);
});

test("mission 4", () => {
  assert.equal(missionMet(at("diver"), "diver"), false);
  assert.equal(missionMet(at("diver", { aimDive: 50 }), "diver"), false); // total, but past the pearl
  assert.equal(diveShot(at("diver", { aimDive: 50 })).total, true);
  assert.equal(missionMet(at("diver", { aimDive: 54 }), "diver"), true);
  assert.equal(diveShot(at("diver", { aimDive: 48.5 })).total, false);
  assert.equal(diveShot(at("diver", { aimDive: 49 })).total, true);
});

// ---------- 5: the fibre ----------
/** A mid point that makes the middle line exactly straight. */
const straight = { bendX: (FIBRE.from.x + FIBRE.to.x) / 2, bendY: (FIBRE.from.y + FIBRE.to.y) / 2 };

test("fibre: in a straight piece every wall is met at 90° − (angle inside)", () => {
  // a straight line needs a mid point on the grid of the sliders, so allow for the rounding
  const s = at("fibre", { ...straight, aimFibre: 30 });
  const f = traceFibre(s);
  close(f.inside, refractionAngle(AIR, 1.5, 30));
  for (const r of f.rays) for (const h of r.hits) close(h.i, 90 - f.inside, 3);
  assert.ok(f.bounces >= 5);
});

test("fibre: glass guides the light in water up to about 62,5° at the wall, then leaks", () => {
  close(criticalAngle(CORES.glass.n, WATER), 62.457, 1e-2);
  for (const bendY of [0, 0.3, 0.6]) {
    assert.ok(traceFibre(at("fibre", { bendY, aimFibre: 0 })).through > 0.999);
    assert.ok(traceFibre(at("fibre", { bendY, aimFibre: 60 })).through < 0.1);
  }
  assert.ok(traceFibre(at("fibre", { bendY: 0, aimFibre: 60, core: "diamond" })).through > 0.999);
  // ice is less dense than water: no critical angle there, the light is lost
  const ice = traceFibre(at("fibre", { bendY: 0, aimFibre: 10, core: "ice" }));
  assert.equal(criticalAngle(CORES.ice.n, WATER), null);
  assert.ok(ice.through < 0.6 && ice.leak.critical === null);
});

test("fibre: the light stays between the walls, and none is made on the way", () => {
  for (const bendY of [-0.1, 0.4, 0.9]) for (const aimFibre of [-50, -15, 0, 20, 40]) {
    const s = at("fibre", { bendY, aimFibre });
    const line = fibreLine(s);
    for (const r of traceFibre(s).rays) {
      let last = 1;
      for (const p of r.path) {
        assert.ok(p.power <= last + 1e-12);
        last = p.power;
        const d = Math.min(...Array.from({ length: 401 }, (_, k) => { const c = line.at(k / 400); return Math.hypot(c.x - p.x, c.y - p.y); }));
        assert.ok(d < FIBRE.half + 0.006, `${d}`);
      }
      const lost = r.hits.reduce((sum, h) => sum + h.lost, 0);
      close(lost + last, 1, 1e-9); // what leaked plus what is left
      for (const h of r.hits) if (h.total) assert.equal(h.lost, 0);
    }
  }
});

test("fibre: a strongly bent one is followed to its end, and a ray sent back stops at the entrance", () => {
  // these shapes start on the far side of the plane through the end: once counted as arrived at once
  for (const core of Object.keys(CORES)) for (const [bendX, bendY] of [[2.7, -0.7], [2.85, -0.6], [3, 0], [3, -0.4], [3, -0.9]]) for (const aimFibre of [-70, 0, 70]) {
    const s = at("fibre", { bendX, bendY, aimFibre, core });
    const line = fibreLine(s);
    for (const r of traceFibre(s).rays) {
      const last = r.path[r.path.length - 1];
      if (r.power > 0) assert.ok(Math.hypot(last.x - FIBRE.to.x, last.y - FIBRE.to.y) < FIBRE.half * 1.2, `${core} ${bendX} ${bendY} ${aimFibre}`);
      for (const p of r.path) {
        const d = Math.min(...Array.from({ length: 401 }, (_, k) => { const c = line.at(k / 400); return Math.hypot(c.x - p.x, c.y - p.y); }));
        assert.ok(d < FIBRE.half + 0.012, `${core} ${bendX} ${bendY} ${aimFibre}: ${d}`);
      }
    }
  }
  assert.equal(missionMet(at("fibre", { bendX: 3, bendY: -0.4, aimFibre: 70, core: "ice" }), "fibre"), false);
});

test("mission 5: clear of the rock and nearly all the light", () => {
  const s = at("fibre");
  assert.equal(fibreBlocked(s), true);
  assert.equal(missionMet(s, "fibre"), false);
  assert.equal(missionMet({ ...s, aimFibre: 0 }, "fibre"), false); // still through the rock
  assert.equal(missionMet({ ...s, bendY: 0.1 }, "fibre"), false); // clear, but the torch is too oblique
  assert.equal(missionMet({ ...s, bendY: 0.1, aimFibre: 10 }, "fibre"), true);
  assert.equal(missionMet({ ...s, bendY: 0.1, aimFibre: 10, core: "ice" }, "fibre"), false);
});

test("the words stay true at the edges: angles that round alike, a graze, a little lost light", () => {
  const steps = r => Array.from({ length: Math.round((r.max - r.min) / r.step) + 1 }, (_, k) => within(r.min + k * r.step, r));
  const value = text => Number(text.replace(",", "."));
  for (const [n1, n2] of [[1.5, 1.33], [1.33, 1], [2.42, 1.5], [2.42, 1.31]]) for (const angle of steps(RANGE.angle)) {
    const m = tell(at("none", { n1, n2, angle }))[1].match(/Góc tới ([\d,]+)° lớn hơn góc giới hạn ([\d,]+)°/);
    if (m) assert.ok(value(m[1]) > value(m[2]), m[0]);
  }
  for (const aimFibre of steps(RANGE.aimFibre)) {
    const m = tell(at("fibre", { bendY: 0.1, aimFibre }))[1].match(/góc tới ([\d,]+)°, nhỏ hơn góc giới hạn ([\d,]+)°/);
    if (m) assert.ok(value(m[1]) < value(m[2]), m[0]);
  }
  let grazes = 0;
  for (const aimChest of steps(RANGE.aimChest)) {
    const s = at("chest", { chestNo: 2, depth: 1.6, aimChest, guess: "toward" });
    if (!chestShot(s).hit || !chestShot(s).straightHits) continue;
    grazes++;
    assert.doesNotMatch(tell(s)[1], /thẳng vào giữa rương thì trượt/);
  }
  assert.ok(grazes > 0);
  const lossy = at("fibre", { bendX: 1.8, bendY: 0.8, aimFibre: -35 });
  assert.ok(missionMet(lossy, "fibre") && traceFibre(lossy).through < 0.99);
  assert.doesNotMatch(tell(lossy)[1], /đều phản xạ toàn phần/);
});

// ---------- the whole ----------
test("no mission is met when it opens, nor in the initial state", () => {
  for (const id of MISSION_IDS) {
    const s = at(id);
    assert.equal(s.mission, id);
    assert.equal(missionMet(s, id), false);
  }
  assert.equal(missionMet(initialState(), "chest"), false);
  assert.equal(chestShot(initialState()).straightHits, true); // the opening picture: aimed straight at the chest
  assert.deepEqual(TRUE_GUESS, { guess: "toward", guessDive: "vanish" });
});

test("the words name the right reason", () => {
  assert.match(tell(at("chest", { guess: "toward" }))[0], /rơi trước rương 0,3 m/);
  assert.match(tell(at("chest", { guess: "toward" }))[1], /gập lại gần pháp tuyến/);
  assert.match(tell(at("fish", { struck: true }))[1], /cá thật sâu 1,35 m, còn ảnh chỉ sâu 0,81 m.*thấp hơn ảnh/);
  assert.match(tell(at("fish", { struck: true, aimFish: 47 }))[0], /sượt qua/);
  assert.match(tell(at("fish", { struck: true, aimFish: 32 }))[0], /dưới bụng cá/);
  assert.match(tell(at("diver", { aimDive: 47 }))[0], /sát mặt nước/);
  assert.match(tell(at("diver", { aimDive: 50 }))[1], /48,8°.*Nghiêng đèn thêm/);
  assert.match(tell(at("diver", { aimDive: 60 }))[1], /Nghiêng đèn bớt lại/);
  assert.match(tell(at("fibre", { bendY: 0.1, core: "ice", aimFibre: 30 }))[1], /chiết quang kém hơn nước/);
  assert.match(tell(at("none", { n1: 1.5, medium1: "glass" }))[0], /xa pháp tuyến/);
  assert.match(tell(at("none", { n2: 1, medium2: "air" }))[0], /đi thẳng/);
});

test("forged state is cut down to known, usable values", () => {
  const base = initialState();
  const evil = {
    mission: "constructor", guess: "__proto__", guessDive: 7, aimChest: 1e9, chestNo: -3, depth: NaN, aimFish: "50", fishNo: 2.6, tool: "gun", struck: 1,
    angle: Infinity, n1: 0, n2: -4, medium1: "gold", medium2: {}, below: "yes", liquidNo: 99, liquidAnswer: "toString", liquidSolved: "true",
    measured: [NaN, "x", 0, 95, -89, 40, 40, {}, null], aimDive: null, aimFibre: -1e9, bendX: [], bendY: 12, core: "valueOf", extra: 1, _won: { chest: true },
  };
  const s = sanitize(evil, base);
  assert.deepEqual(Object.keys(s).sort(), Object.keys(base).sort());
  assert.deepEqual([s.mission, s.guess, s.guessDive, s.aimChest, s.chestNo, s.depth, s.aimFish, s.fishNo], ["chest", "none", "none", 72, 1, 1.9, base.aimFish, 3]);
  assert.deepEqual([s.tool, s.struck, s.angle, s.n1, s.n2, s.medium1, s.medium2, s.below], ["net", false, 45, 1, 1, "air", "air", false]);
  assert.deepEqual([s.liquidNo, s.liquidAnswer, s.liquidSolved, s.core, s.bendX, s.bendY, s.aimFibre], [5, "none", false, "glass", 2, 0.9, -70]);
  assert.deepEqual(s.measured, [40]);
  // a good state comes through unchanged
  const fine = { ...base, mission: "liquid", measured: [60, -30], liquidAnswer: "ethanol", n2: 1.5, medium2: "glass", guess: "away" };
  assert.deepEqual(sanitize(fine, base), fine);
  // "solved" always shows the right bottle, and the right bottle never without "solved"
  assert.equal(sanitize({ liquidSolved: true, liquidAnswer: "ethanol" }, base).liquidAnswer, "oil");
  assert.equal(sanitize({ liquidSolved: false, liquidAnswer: "oil" }, base).liquidAnswer, "none");
  assert.deepEqual(sanitize({}, base), base);
});

test("thousands of reachable states: nothing throws, nothing is NaN, the laws hold", () => {
  let seed = 20261;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const any = list => list[Math.floor(rnd() * list.length)];
  const finite = (v, path) => {
    if (typeof v === "number") assert.ok(Number.isFinite(v), path);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) finite(x, `${path}.${k}`);
  };
  let traced = 0;
  for (let round = 0; round < 6000; round++) {
    const s = initialState();
    startMission(s, any(Object.keys(MISSIONS)));
    for (const key of Object.keys(RANGE)) if (rnd() < 0.7) s[key] = any(steps(RANGE[key]));
    s.medium1 = mediumOf(s.n1); s.medium2 = mediumOf(s.n2); // as the panel does
    s.chestNo = any([1, 2, 3, 4]); s.fishNo = any([1, 2, 3, 4]); s.liquidNo = any([1, 2, 3, 4, 5]);
    s.guess = any(["none", "straight", "toward", "away"]); s.guessDive = any(["none", "always", "vanish"]);
    s.tool = any(["net", "lamp"]); s.core = any(Object.keys(CORES)); s.struck = rnd() < 0.5;
    if (rnd() < 0.5) flip(s);
    for (let k = 0; k < 3; k++) { s.angle = any(steps(RANGE.angle)); measure(s); }
    if (rnd() < 0.6) answerLiquid(s, any(LIQUIDS).value);
    const fibre = s.mission === "fibre" && traced < 250;
    if (s.mission === "fibre" && !fibre) continue; // following the rays is slow
    traced += fibre ? 1 : 0;
    const [title, why] = tell(s);
    for (const text of [title, why]) { assert.ok(text.length > 5); assert.doesNotMatch(text, /NaN|undefined|null|Infinity|\[object/); }
    assert.equal(typeof missionMet(s, s.mission), "boolean");
    const [c, k, b, d] = [chestShot(s), strike(s), labBend(s), diveShot(s)];
    finite([c.i, c.r, c.entry, c.floor, c.end, c.miss, k, b.i, b.n1, b.n2, b.reflected, d.i, d.entry, d.end, d.off, d.reflected, sightLine(s)], s.mission);
    for (const q of [b, d]) {
      if (q.r === null) assert.ok(q.n1 > q.n2 && q.i > q.critical - 1e-6 && q.reflected === 1);
      else { close(q.n1 * sin(q.i), q.n2 * sin(q.r), 1e-6); assert.ok(q.reflected >= 0 && q.reflected <= 1); }
    }
    if (fibre) { const f = traceFibre(s); finite([f.through, f.rays], "fibre"); assert.ok(f.through >= 0 && f.through <= 1 + 1e-12); }
    assert.deepEqual(sanitize(s, initialState()), { ...s, liquidAnswer: !s.liquidSolved && s.liquidAnswer === secretLiquid(s).value ? "none" : s.liquidAnswer });
  }
  assert.ok(traced >= 200);
});
