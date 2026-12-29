import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
import {
  W, H, initialState, freeTriangle, measure, specialType, describe, roundedAngles, shownAngles, anglesOf, equilateralApexes, sideSquares, points, coords,
  JOBS, WORK, ROUNDS, GRADE, TURNS, KNOTS, SPLITS, SIDE_NAMES, NAMES, DEG, LEN, POLE, BOOM, APEX, TILT, DOOR, FRAME, sanitize, startRound, again, nextOf,
  choices, choose, canPick, isSolved, isWon, proved, book, jobDone, words, title, question, footnote, num, about, exact,
} from "./model.js";

const tri = (ax, ay, bx, by, cx, cy) => ({ ...initialState(), ax, ay, bx, by, cx, cy });
const near = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) < eps, `${x} ≠ ${y}`);
const sum = list => list.reduce((p, q) => p + q, 0);
const at = (job, round = 0, turn = 0, more = {}) => { const s = initialState(); startRound(s, job, round, turn); return Object.assign(s, more); };
/** The degree and number texts in a sentence, as numbers. */
const degrees = text => [...text.matchAll(/(\d+(?:,\d+)?)°/g)].map(m => Number(m[1].replace(",", ".")));
const seeded = (n = 1) => () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };

// ---------- the triangle itself (kept from the first version of this sim) ----------
// A spread of ordinary triangles on the half-unit grid the sim snaps to.
const samples = [];
for (let k = 0; k < 400; k++) {
  const r = n => ((k * 7919 + n * 104729) % 29) / 2;
  const s = tri(r(1) % (W + 0.5), r(2) % (H + 0.5), r(3) % (W + 0.5), r(4) % (H + 0.5), r(5) % (W + 0.5), r(6) % (H + 0.5));
  if (!measure(s).degenerate) samples.push(s);
}

test("the three angles add up to 180°", () => {
  assert.ok(samples.length > 100);
  for (const s of samples) near(sum(measure(s).angles), 180, 1e-9);
});

test("angles rounded to a tenth also add up to exactly 180", () => {
  for (const s of samples) {
    const m = measure(s);
    const shown = roundedAngles(m.angles);
    assert.equal(Math.round(sum(shown) * 10), 1800);
    shown.forEach((a, i) => assert.ok(Math.abs(a - m.angles[i]) <= 0.1 + 1e-9));
  }
  assert.deepEqual(roundedAngles(measure(freeTriangle()).angles), [90, 36.9, 53.1]);
  assert.deepEqual(roundedAngles([60, 60, 60]), [60, 60, 60]);
});

test("shoelace area equals ½ · base · height for each of the three sides", () => {
  for (const s of samples) {
    const m = measure(s);
    for (let i = 0; i < 3; i++) {
      near(m.area, (m.sides[i] * m.heights[i]) / 2, 1e-9);
      // the height is really the distance from the vertex to the foot of its altitude
      near(Math.hypot(m.points[i][0] - m.feet[i][0], m.points[i][1] - m.feet[i][1]), m.heights[i], 1e-9);
    }
    // Heron's formula as an independent check
    const p = m.perimeter / 2;
    near(m.area, Math.sqrt(Math.max(0, p * (p - m.sides[0]) * (p - m.sides[1]) * (p - m.sides[2]))), 1e-6);
  }
  assert.equal(measure(tri(0, 0, 4, 0, 0, 3)).area, 6);
});

test("3-4-5: Pythagoras holds exactly and the triangle is called vuông", () => {
  const m = measure(freeTriangle());
  assert.deepEqual(m.sides, [5, 3, 4]);
  assert.equal(m.sq[1] + m.sq[2], m.sq[0]); // 9 + 16 = 25, exactly
  assert.equal(m.byAngles, "right");
  assert.equal(m.bySides, "scalene");
  assert.equal(m.big, 0);
  assert.equal(m.angles[0], 90);
  assert.equal(m.perimeter, 12);
  assert.equal(m.area, 6);
  assert.equal(describe(m), "Tam giác vuông tại A");
  assert.equal(specialType(m), "right");
  const r = measure(tri(2, 2, 6, 4, 1, 4)); // tilted: AB = (4,2), AC = (−1,2) are perpendicular
  assert.equal(r.byAngles, "right");
  assert.equal(r.big, 0);
});

test("classification by sides and by angles", () => {
  const [apexUp] = equilateralApexes([2, 1], [8, 1]);
  const eq = measure(tri(2, 1, 8, 1, ...apexUp));
  assert.equal(eq.bySides, "equilateral");
  assert.equal(eq.byAngles, "acute");
  eq.angles.forEach(a => near(a, 60, 1e-9));
  eq.sides.forEach(side => near(side, 6, 1e-12));
  assert.equal(describe(eq), "Tam giác đều");
  assert.equal(specialType(eq), "equilateral");

  const iso = measure(tri(2, 1, 8, 1, 5, 9)); // CA = CB, acute
  assert.equal(iso.bySides, "isosceles");
  assert.equal(iso.apex, 2);
  assert.equal(iso.byAngles, "acute");
  near(iso.angles[0], iso.angles[1]);
  assert.equal(describe(iso), "Tam giác cân tại C (tam giác nhọn)");
  assert.equal(specialType(iso), "isosceles");

  const flatIso = measure(tri(2, 1, 12, 1, 7, 2)); // isosceles and obtuse at C
  assert.equal(flatIso.bySides, "isosceles");
  assert.equal(flatIso.byAngles, "obtuse");
  assert.equal(describe(flatIso), "Tam giác cân tại C (tam giác tù)");

  const rightIso = measure(tri(3, 3, 7, 3, 3, 7));
  assert.equal(rightIso.bySides, "isosceles");
  assert.equal(rightIso.byAngles, "right");
  assert.equal(describe(rightIso), "Tam giác vuông cân tại A");
  assert.equal(specialType(rightIso), "right-isosceles");

  const obtuse = measure(tri(1, 1, 6, 1, 9, 4)); // obtuse at B
  assert.equal(obtuse.byAngles, "obtuse");
  assert.equal(obtuse.bySides, "scalene");
  assert.equal(obtuse.big, 1);
  assert.ok(obtuse.angles[1] > 90);
  assert.equal(describe(obtuse), "Tam giác tù");
  assert.equal(specialType(obtuse), "");

  const acute = measure(tri(1, 1, 8, 2, 5, 8));
  assert.equal(acute.byAngles, "acute");
  assert.equal(acute.bySides, "scalene");
  assert.ok(Math.max(...acute.angles) < 90);
  assert.equal(describe(acute), "Tam giác nhọn");

  // almost right (89.4°) is not called right
  assert.equal(measure(tri(0, 0, 10, 0, 0.1, 10)).byAngles, "acute");
});

test("the classifier agrees with the angles for every sample", () => {
  for (const s of samples) {
    const m = measure(s);
    const top = Math.max(...m.angles);
    assert.equal(m.byAngles, Math.abs(top - 90) < 1e-6 ? "right" : top < 90 ? "acute" : "obtuse");
    assert.equal(m.angles[m.big], top);
  }
});

test("collinear and coincident points are degenerate, with no NaN anywhere", () => {
  const cases = [
    [tri(1, 1, 3, 3, 6, 6), "Ba điểm thẳng hàng: không tạo thành tam giác"],
    [tri(2, 5, 2, 5, 9, 1), "Hai đỉnh A và B trùng nhau: không tạo thành tam giác"],
    [tri(2, 5, 9, 1, 9, 1), "Hai đỉnh B và C trùng nhau: không tạo thành tam giác"],
    [tri(2, 5, 9, 1, 2, 5), "Hai đỉnh C và A trùng nhau: không tạo thành tam giác"],
    [tri(4, 4, 4, 4, 4, 4), "Ba đỉnh trùng nhau: không tạo thành tam giác"],
    [tri(0, 3, 14, 3, 7, 3), "Ba điểm thẳng hàng: không tạo thành tam giác"],
  ];
  for (const [s, text] of cases) {
    const m = measure(s);
    assert.equal(m.degenerate, true);
    assert.equal(m.area, 0);
    assert.equal(m.bySides, null);
    assert.equal(m.byAngles, null);
    assert.equal(specialType(m), "");
    assert.equal(describe(m), text);
    const numbers = [...m.sides, ...m.angles, ...m.heights, m.area, m.perimeter, ...m.centroid, ...m.feet.flat(), ...m.midpoints.flat()];
    for (const v of numbers) assert.ok(Number.isFinite(v), `not finite: ${v}`);
    assert.equal(m.orthocenter, null);
    const said = words({ ...at("free"), ...coords(s) });
    assert.ok(said.text.startsWith(text) && !/NaN|undefined|°/.test(said.text), said.text);
  }
});

test("medians meet at the centroid, 2/3 of the way; altitudes are perpendicular and meet at the orthocentre", () => {
  for (const s of samples) {
    const m = measure(s);
    for (let i = 0; i < 3; i++) {
      const [p, mid, foot] = [m.points[i], m.midpoints[i], m.feet[i]];
      near(p[0] + (2 / 3) * (mid[0] - p[0]), m.centroid[0]);
      near(p[1] + (2 / 3) * (mid[1] - p[1]), m.centroid[1]);
      const q = m.points[(i + 1) % 3];
      const r = m.points[(i + 2) % 3];
      near((p[0] - foot[0]) * (r[0] - q[0]) + (p[1] - foot[1]) * (r[1] - q[1]), 0, 1e-7);
      // H lies on the altitude from vertex i
      const h = m.orthocenter;
      near((h[0] - p[0]) * (r[0] - q[0]) + (h[1] - p[1]) * (r[1] - q[1]), 0, 1e-6);
    }
  }
  const h = measure(freeTriangle()).orthocenter; // right triangle: H is the right-angle vertex
  near(h[0], 5);
  near(h[1], 4);
});

test("the triangle free play starts with and its three squares fit on the grid", () => {
  for (const [x, y] of sideSquares(measure(freeTriangle())).flat()) assert.ok(x >= 0 && x <= W && y >= 0 && y <= H);
  assert.deepEqual(coords(at("free")), freeTriangle());
});

test("each side square has area side², right angles, and lies away from the opposite vertex", () => {
  for (const s of samples) {
    const m = measure(s);
    sideSquares(m).forEach(([q, r, r2, q2], i) => {
      const e = [r[0] - q[0], r[1] - q[1]];
      const n = [q2[0] - q[0], q2[1] - q[1]];
      near(e[0] * n[0] + e[1] * n[1], 0); // perpendicular
      near(n[0] ** 2 + n[1] ** 2, m.sq[i]); // area = side²
      near(r2[0] - r[0], n[0]);
      near(r2[1] - r[1], n[1]);
      const p = m.points[i];
      assert.ok(n[0] * (p[0] - q[0]) + n[1] * (p[1] - q[1]) < 0); // outward
    });
  }
});

// ---------- numbers on screen ----------
/** What a printed triple of angles must satisfy. */
function honest(shown, m) {
  assert.equal(Math.round(sum(shown) * 1e4), 1800000, `${shown}`);
  shown.forEach((v, i) => {
    assert.ok(v > 0 && Math.abs(v - m.angles[i]) < 1, `${shown} for ${m.angles}`);
    assert.equal(v === 90, m.byAngles === "right" && m.big === i, `90 printed for ${m.angles[i]}`);
    const j = (i + 1) % 3;
    assert.equal(shown[i] === shown[j], Math.abs(m.angles[i] - m.angles[j]) < 1e-7, `${shown} for ${m.angles}`);
  });
}
test("printed angles: sum exactly 180, equal ones look equal, different ones different, 90 only for a right angle", () => {
  for (const s of samples) honest(anglesOf(measure(s)), measure(s));
  const rnd = seeded(7);
  for (let k = 0; k < 20000; k++) {
    const g = n => Math.round(rnd() * 2 * n) / 2, s = tri(g(W), g(H), g(W), g(H), g(W), g(H)), m = measure(s);
    if (!m.degenerate) honest(anglesOf(m), m);
  }
  assert.deepEqual(shownAngles([45.5, 45.5, 89]), [45.5, 45.5, 89]);
  assert.deepEqual(anglesOf(measure(freeTriangle())), [90, 37, 53]);
  assert.ok(anglesOf(measure(tri(0, 0, 14, 0, 0.5, 11)))[0] < 90); // 87,4°
});

test("free play: the printed perimeter is the sum of the printed sides, and the sentence compares truly", () => {
  const read = t => Number(t.replace("≈ ", "").replace(",", "."));
  for (const s of samples) {
    const m = measure(s), n = M.freeNumbers(m);
    near(sum(n.sides.map(read)), read(n.perimeter), 1e-6);
    n.sides.forEach((t, i) => assert.equal(t.startsWith("≈"), !exact(m.sides[i], 2)));
    near(read(n.area), m.area, 1e-3);
    const w = words({ ...at("free"), ...coords(s) }).text, [, x, y] = w.match(/² [=≈] (\d+(?:,\d+)?), \w\w² [=≈] (\d+(?:,\d+)?):/);
    assert.equal(Math.sign(read(x) - read(y)), m.byAngles === "right" ? 0 : m.byAngles === "acute" ? 1 : -1, w);
    assert.ok(w.includes(m.byAngles === "right" ? "vuông" : m.byAngles === "acute" ? "nhọn" : "tù"));
    assert.ok(w.includes("= 180°"));
  }
});

// ---------- rounds in general ----------
/** Every round of every set of numbers. */
const every = fn => { for (const job of WORK) for (let r = 0; r < ROUNDS[job]; r++) for (let t = 0; t < TURNS; t++) fn(at(job, r, t), job, r, t); };

test("the initial state is an unsolved first question of grade 7, and grades are 7 and 8", () => {
  const s = initialState();
  assert.equal(isSolved(s), false);
  assert.equal(book(s), false);
  assert.ok(M.cuttable(s));
  assert.deepEqual([...new Set(WORK.flatMap(j => GRADE[j]))].sort(), [7, 8]);
  const fresh = initialState();
  startRound(fresh, "tear", 0);
  assert.deepEqual(fresh, s);
});

test("no round starts solved, whatever numbers it has, and none can be booked by asking", () => {
  every(s => { assert.equal(isSolved(s), false); assert.equal(book(s), false); assert.deepEqual(s.won, [0, 0, 0, 0, 0, 0]); });
});

test("the question never contains the answer: neither numbers that must be found nor the word for it", () => {
  every((s, job, r) => {
    const text = `${title(s)} ${words(s).text} ${footnote(s)}`;
    assert.equal(words(s).text, r === 2 && job === "tear" ? words(s).text : question(s));
    if (job === "patch" && r !== 1) assert.ok(!degrees(text).includes(M.patchOf(s).need), text);
    if (job === "stay" && r < 2) assert.ok(!new RegExp(`(^|\\D)${M.stayOf(s).need} m`).test(text), text);
    if (job === "tear" && r === 0) assert.ok(!text.includes("180"), text);
    if (job === "pour" && r === 0) assert.ok(!/25|vừa đầy/.test(text), text);
    if (job === "rope" && r) assert.ok(!/3, 4, 5|5, 12, 13|169/.test(text), text);
    const c = choices(s);
    if (c) { assert.ok(c.labels.length === 3 && new Set(c.labels).size === 3 && c.labels[c.right]); assert.ok(!text.includes(c.labels[c.right]), `${text} / ${c.labels[c.right]}`); }
  });
  const rights = [];
  every((s, job, r, t) => { if (!t && choices(s)) rights.push(choices(s).right); });
  assert.ok(new Set(rights).size === 3, "the right answer is not always in the same place");
});

test("a guess stands until the experiment is done; only then may it be changed", () => {
  every((s, job, r) => {
    const c = choices(s);
    if (!c) { assert.equal(choose(s, 0), false); return; }
    const wrong = (c.right + 1) % 3;
    assert.equal(choose(s, 7), false);
    assert.equal(choose(s, wrong), true);
    assert.equal(canPick(s), false);
    assert.equal(choose(s, c.right), false, `${job} ${r}`);
    assert.equal(isSolved(s), false);
  });
});

test("next goes through all rounds and ends in free play; again changes the numbers", () => {
  const s = initialState(), seen = [];
  for (let k = 0; k < 19; k++) { seen.push(`${s.job}${s.round}`); startRound(s, ...nextOf(s)); }
  assert.equal(new Set(seen).size, 19);
  assert.equal(seen.at(-1), "free0");
  assert.equal(s.job, "tear");
  const p = at("patch"), first = M.patchOf(p).need;
  again(p);
  assert.notEqual(M.patchOf(p).need, first);
  again(p); again(p);
  assert.equal(M.patchOf(p).need, first);
});

// ---------- job 1 ----------
const BIG = { ax: 1, ay: 11, bx: 0, by: 0, cx: 14, cy: 2 }, FLAT = { ax: 7, ay: 5.5, bx: 0.5, by: 4, cx: 13, cy: 4 };
test("tear: three corners of any sail the learner can shape are one straight angle", () => {
  const s = at("tear", 0);
  assert.equal(M.cut(s), false, "guess first");
  choose(s, 1);
  assert.equal(M.moveVertex(s, 0, 7.2, 8.9), true);
  assert.deepEqual([s.ax, s.ay], [7, 9]);
  assert.equal(M.tear(s, 0), false, "scissors first");
  assert.equal(M.cut(s), true);
  assert.equal(M.moveVertex(s, 0, 3, 3), false, "the shape is fixed while tearing");
  assert.equal(M.tear(s, 2), true);
  assert.equal(M.tear(s, 2), false);
  assert.equal(M.tear(s, 0), true);
  assert.equal(isSolved(s), false);
  assert.equal(M.tear(s, 1), true);
  assert.equal(isSolved(s), true);
  assert.equal(book(s), true);
  assert.equal(book(s), false);
  // now the corners can be pulled on: it stays solved, and the printed sum stays 180
  for (const [i, x, y] of [[0, 1, 11], [1, 0, 0], [2, 14, 0], [0, 7, 1.5]]) {
    M.moveVertex(s, i, x, y);
    assert.ok(isSolved(s) && M.cuttable(s));
    near(sum(degrees(words(s).text).slice(0, 3)), 180);
  }
  const wrong = at("tear", 0); choose(wrong, 0); M.cut(wrong); [0, 1, 2].forEach(i => M.tear(wrong, i));
  assert.equal(isSolved(wrong), false);
  assert.equal(choose(wrong, 1), true);
  assert.equal(isSolved(wrong), true);
});

test("tear: a sail that is a sliver, a line or a point is refused and the last good one stays", () => {
  assert.equal(M.cuttable(tri(0, 5, 14, 5, 7, 5.5)), false); // corners of about 4°
  assert.equal(M.cuttable(tri(0, 5, 14, 5, 7, 6)), true); // about 8,1°
  assert.equal(M.cuttable(tri(0, 0, 2.5, 0, 0, 3)), false); // a side too short to hold
  const s = at("tear", 0), old = coords(s);
  for (const [x, y] of [[1, 2], [13, 3], [7, 2.5], [1.5, 2.5], [NaN, NaN]]) { const before = coords(s); M.moveVertex(s, 0, x, y); assert.ok(M.cuttable(s), `${x} ${y}`); assert.deepEqual(coords(s), before); }
  assert.deepEqual(coords(s), old);
  Object.assign(s, { ax: 13, ay: 3 }); // written by the panel
  assert.equal(M.panelVertex(s, old), false);
  assert.deepEqual(coords(s), old);
  Object.assign(s, { ax: 13, ay: 3 });
  M.panelVertex(s, undefined);
  assert.ok(M.cuttable(s));
});

test("big and flat sails: both must be tried, no sail is both, and the sum does not change", () => {
  const s = at("tear", 1);
  choose(s, 1); // "big: larger sum"
  assert.equal(M.canCut(s), false, "still the small sail");
  Object.assign(s, BIG);
  assert.equal(M.tearKind(measure(s)), "big");
  assert.equal(M.cut(s), true);
  assert.equal(M.glue(s), false);
  [0, 1, 2].forEach(i => M.tear(s, i));
  assert.deepEqual(s.seen, ["big"]);
  assert.equal(proved(s), false);
  assert.equal(canPick(s), false);
  assert.equal(M.glue(s), true);
  assert.equal(M.canCut(s), false, "big has been done");
  Object.assign(s, FLAT);
  assert.equal(M.tearKind(measure(s)), "flat");
  M.cut(s); [0, 1, 2].forEach(i => M.tear(s, i));
  assert.equal(proved(s), true);
  assert.equal(isSolved(s), false);
  assert.equal(choose(s, 0), true);
  assert.equal(isSolved(s), true);
  let big = 0, flat = 0;
  const rnd = seeded(3), g = n => Math.round(rnd() * 2 * n) / 2;
  for (let k = 0; k < 30000; k++) { const m = measure(tri(g(W), g(H), g(W), g(H), g(W), g(H))); const b = m.area >= M.BIG_AREA, f = Math.max(...m.angles) >= M.FLAT_ANGLE; assert.ok(!(b && f)); big += b; flat += f; }
  assert.ok(big > 20 && flat > 20);
});

test("why: B fits left of A and C fits right, because alternate angles at a parallel are equal", () => {
  const s = at("tear", 2);
  assert.equal(M.layAngle(s, 1, 0), false, "first the parallel");
  assert.equal(M.raise(s), true);
  assert.equal(M.raise(s), false);
  M.layAngle(s, 2, 0);
  assert.equal(M.fits(s, 0), false);
  assert.equal(words(s).tone, "bad");
  assert.equal(M.layAngle(s, 2, 1), true);
  assert.deepEqual(s.slots, [-1, 2]);
  assert.equal(M.layAngle(s, 1, 0), true);
  assert.equal(isSolved(s), true);
  assert.equal(M.layAngle(s, 1, -1), false);
  // the geometry behind it: directions from A along the parallel and along the two sides
  const { b, c } = M.PROOF, a = 180 - b - c;
  assert.ok(Math.abs(b - c) >= 20, "a wrong place must be seen at once");
  const A = [0, 0], B = [-1 / Math.tan(M.rad(b)), -1], C = [1 / Math.tan(M.rad(c)), -1];
  const ang = (u, v) => M.deg(Math.acos((u[0] * v[0] + u[1] * v[1]) / Math.hypot(...u) / Math.hypot(...v)));
  near(ang([-1, 0], B), b, 1e-9); near(ang(B, C), a, 1e-9); near(ang([1, 0], C), c, 1e-9);
});

// ---------- job 2 ----------
test("patch: the third angle and the exterior angle, with every slip named truthfully", () => {
  for (let t = 0; t < TURNS; t++) for (const r of [0, 2]) {
    const q = M.patchOf(at("patch", r, t));
    assert.equal(q.a + q.b + q.c, 180);
    assert.equal(q.need, r ? 180 - q.c : q.a);
    if (r) assert.equal(q.need, q.a + q.b); // exterior angle = the two far ones together
    assert.ok(q.need >= DEG.min && q.need <= DEG.max && q.need !== initialState().deg);
    for (let v = DEG.min; v <= DEG.max; v++) {
      const s = at("patch", r, t); M.setDeg(s, v);
      assert.equal(M.test(s), true); assert.equal(M.test(s), false);
      const w = words(s);
      assert.equal(isSolved(s), v === q.need);
      assert.equal(w.tone, v === q.need ? "good" : "bad");
      if (/hở/.test(w.text)) assert.ok(v < q.need); if (/chờm/.test(w.text)) assert.ok(v > q.need);
      if (/tổng hai góc/.test(w.text)) assert.equal(v, q.b + q.c);
      if (/ở trong buồm/.test(w.text)) assert.equal(v, q.c);
      if (v !== q.need) assert.ok(!degrees(w.text).includes(q.need), `gives the answer away: ${w.text}`);
      if (v !== q.need) { M.setDeg(s, v === DEG.max ? v - 1 : v + 1); assert.equal(s.tried, false); }
    }
  }
});

test("the panel writes the number first: an old try never counts for a new number", () => {
  const s = at("patch", 0); M.setDeg(s, 40); M.test(s);
  s.deg = M.patchOf(s).need; M.panelDeg(s); // what the kit does with a slider
  assert.equal(isSolved(s), false);
  M.test(s); assert.equal(isSolved(s), true);
  const l = at("stay", 0); M.setLen(l, 14); M.test(l);
  l.len = 10; M.panelLen(l);
  assert.equal(isSolved(l), false);
  M.test(l); assert.equal(isSolved(l), true);
  const p = at("rope", 1); M.pull(p); p.p = 3; M.panelPeg(p, 0); p.q = 7; M.panelPeg(p, 1);
  assert.equal(p.pulled || isSolved(p), false);
  M.pull(p); assert.equal(isSolved(p), true);
});

test("two right or obtuse angles leave nothing for the third: the words follow the poles", () => {
  for (const pickIt of [2, 0]) for (let b = POLE.min; b <= POLE.max; b += POLE.step) for (let c = POLE.min; c <= POLE.max; c += POLE.step) {
    const s = at("patch", 1); choose(s, pickIt);
    M.turn(s, "beta", b); M.turn(s, "gamma", c); M.drop(s);
    assert.equal(s.found, b >= 90 && c >= 90);
    assert.equal(isSolved(s), s.found && pickIt === 2);
    const w = words(s).text;
    if (/gặp nhau\./.test(w) && !/không (bao giờ )?gặp/.test(w)) assert.ok(b + c < 180);
    if (/song song/.test(w)) assert.equal(b + c, 180);
    if (/xòe/.test(w)) assert.ok(b + c > 180);
    if (/góc A còn/.test(w)) assert.ok(w.includes(`góc A còn ${180 - b - c}°`));
  }
  const s = at("patch", 1);
  assert.equal(M.turn(s, "beta", 90), false, "guess first");
});

// ---------- job 3 ----------
test("crane: longest side and largest angle change places together, and the prints agree", () => {
  let changed = 0, last = null;
  for (let v = BOOM.min; v <= BOOM.max; v++) {
    const s = at("rank", 0); choose(s, 1); s.boom = v;
    const t = M.crane(s), i = M.longestOf(t);
    near(sum(t.angles), 180, 1e-9);
    near(t.sides[0] ** 2, 25 + 16 - 40 * Math.cos(M.rad(v)), 1e-9);
    assert.equal(i, M.largestOf(t));
    assert.notEqual(i, 1, "AC = 4 is never the longest");
    if (last !== null && last !== i) changed++;
    last = i;
    const shown = shownAngles(t.angles, v === 90 ? 0 : -1), top = Math.max(...shown);
    assert.equal(shown.indexOf(top), i); assert.equal(shown.filter(a => a === top).length, 1); assert.equal(shown[0], v);
    const bc = Number(about(t.sides[0], 2).replace("≈ ", "").replace(",", "."));
    assert.equal(bc > 5, i === 0); assert.notEqual(bc, 5);
    M.drop(s);
    assert.equal(s.found, i === 0);
    assert.ok(words(s).text.includes(`cạnh dài nhất là ${SIDE_NAMES[i]}`) && words(s).text.includes(`góc lớn nhất là góc ${NAMES[i]}`));
  }
  assert.equal(changed, 1);
  assert.equal(M.longestOf(M.crane(at("rank", 0))), 2, "starts with AB longest, so the change can be seen");
});

const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
test("sides and opposite angles have the same order; only that order is right", () => {
  for (const r of [1, 2]) for (let t = 0; t < TURNS; t++) {
    const T0 = M.ranked(at("rank", r, t));
    near(sum(T0.angles), 180, 1e-9);
    const order = l => [0, 1, 2].sort((i, j) => l[j] - l[i]);
    assert.deepEqual(order(T0.angles), order(T0.sides));
    assert.equal(new Set(T0.sides.map(v => num(v))).size, 3); assert.equal(new Set(shownAngles(T0.angles)).size, 3);
    near(T0.sides[0] / Math.sin(M.rad(T0.angles[0])), T0.sides[1] / Math.sin(M.rad(T0.angles[1])), 1e-9);
    assert.equal(M.closing(T0.sides), "triangle");
    for (const o of orders) {
      const s = at("rank", r, t);
      assert.equal(M.check(s), false);
      o.forEach(i => assert.equal(M.tapRank(s, i), true));
      assert.equal(isSolved(s), false, "not before measuring");
      M.check(s);
      const right = o.every((v, i) => v === order(T0.sides)[i]), w = words(s);
      assert.equal(isSolved(s), right); assert.equal(w.tone, right ? "good" : "bad");
      if (!right) { assert.equal(/Chỗ đầu đúng/.test(w.text), o[0] === order(T0.sides)[0]); M.tapRank(s, 1); assert.deepEqual([s.order, s.checked], [[1], false]); }
      else assert.equal(M.tapRank(s, 0), false);
    }
  }
  const s = at("rank", 1); M.tapRank(s, 2); M.tapRank(s, 2); assert.deepEqual(s.order, []);
});

// ---------- job 4 ----------
test("rope of 12: exactly three shapes close, and only 3-4-5 has a right angle", () => {
  const shapes = new Set(), right = new Set();
  for (let p = 1; p < KNOTS - 1; p++) for (let q = p + 1; q < KNOTS; q++) {
    const s = at("rope", 1); M.setPeg(s, 1, KNOTS - 1); M.setPeg(s, 0, p); M.setPeg(s, 1, q);
    const k = M.parts(s), kind = M.closing(k), key = [...k].sort((a, b) => a - b).join("-"), ang = M.ropeAngles(k);
    assert.deepEqual([s.p, s.q, sum(k)], [p, q, KNOTS]);
    near(sum(ang), 180, 1e-9);
    M.pull(s);
    const w = words(s);
    if (kind === "triangle") { shapes.add(key); assert.ok(ang.every(a => a > 0)); }
    if (M.isRight(k)) right.add(key);
    assert.equal(isSolved(s), M.isRight(k)); assert.equal(ang.includes(90), M.isRight(k));
    if (!isSolved(s)) { assert.equal(w.tone, "bad"); assert.equal(/không với tới/.test(w.text), kind === "gap"); assert.equal(/nằm bẹp/.test(w.text), kind === "flat"); assert.ok(!degrees(w.text).includes(90), w.text); }
    // the loose ends are where the lengths put them
    const [b, d] = ang.map(M.rad), E = [k[0] * Math.cos(b), k[0] * Math.sin(b)], F = [k[1] - k[2] * Math.cos(d), k[2] * Math.sin(d)], gap = Math.hypot(E[0] - F[0], E[1] - F[1]);
    near(gap, kind === "gap" ? 2 * Math.max(...k) - KNOTS : 0, 1e-6);
  }
  assert.deepEqual([...shapes].sort(), ["2-5-5", "3-4-5", "4-4-4"]);
  assert.deepEqual([...right], ["3-4-5"]);
});

test("which split does not close: 2, 7, 3 (and the other two do)", () => {
  assert.deepEqual(SPLITS[0].map(k => M.closing(k)), ["gap", "triangle", "triangle"]);
  SPLITS[0].forEach(k => assert.equal(sum(k), KNOTS));
  const s = at("rope", 0);
  assert.equal(M.pull(s), false, "guess first");
  choose(s, 1);
  assert.deepEqual(M.parts(s), [4, 4, 4]);
  assert.equal(M.canPeg(s), false);
  M.pull(s);
  assert.equal(isSolved(s), false);
  choose(s, 0);
  assert.equal(s.pulled, false);
  assert.deepEqual(M.parts(s), [2, 7, 3]);
  assert.equal(isSolved(s), false, "picking is not enough, the rope must be pulled");
  M.pull(s);
  assert.equal(isSolved(s), true);
  // afterwards every split may be tried, and it stays solved
  for (let p = 1; p < KNOTS - 1; p++) for (let q = p + 1; q < KNOTS; q++) { M.setPeg(s, 1, KNOTS - 1); M.setPeg(s, 0, p); M.setPeg(s, 1, q); M.pull(s); const k = M.parts(s), w = words(s).text; assert.ok(isSolved(s)); assert.equal(/khép được/.test(w), M.closing(k) === "triangle", w); }
});

test("three ropes: 5-12-13 is right, 8-9-12 only looks right", () => {
  assert.deepEqual(SPLITS[2].map(k => M.isRight(k)), [false, true, false]);
  const near90 = Math.max(...M.ropeAngles([8, 9, 12]));
  assert.ok(near90 > 89.5 && near90 < 90);
  [0, 1, 2].forEach(i => {
    const s = at("rope", 2); choose(s, i); M.pull(s);
    assert.equal(isSolved(s), i === 1);
    assert.ok(i === 1 || !degrees(words(s).text).includes(90), words(s).text);
  });
  assert.ok(words({ ...at("rope", 2), pick: 0, pulled: true }).text.includes("89,6°"));
  assert.equal(M.isRight([4, 5, 3]), true);
  assert.equal(M.isRight([3, 4, 6]), false);
});

// ---------- job 5 ----------
test("tanks: at 90° the two small ones fill the big one exactly, and water is never lost", () => {
  const s = at("pour", 0);
  assert.equal(M.pour(s, 1), false, "guess first");
  choose(s, 1);
  assert.equal(M.water(s).given, 0);
  M.pour(s, 2); assert.equal(M.water(s).given, 16); assert.equal(M.pour(s, 2), false);
  M.pour(s, 1);
  assert.deepEqual(M.water(s), { small: 25, given: 25, room: 25, inside: 25, over: 0 });
  assert.equal(isSolved(s), true);
  for (let v = APEX.min; v <= APEX.max; v++) {
    const q = at("pour", 1); choose(q, 2); q.apex = v;
    const w = M.water(q), t = words(q).text;
    near(w.room, 25 - 24 * Math.cos(M.rad(v)), 1e-9);
    near(w.inside + w.over, 25, 1e-9);
    assert.equal(Math.sign(25 - w.room), Math.sign(90 - v), `${v}`);
    if (v === 90) assert.equal(w.room, 25);
    if (v !== 90 && /BC²/.test(t)) { const r = Number(t.match(/BC² [=≈] (\d+(?:,\d+)?)/)[1].replace(",", ".")); assert.equal(Math.sign(r - 25), Math.sign(v - 90), t); assert.equal(/không đầy/.test(t), v > 90); assert.equal(/tràn/.test(t), v < 90); assert.equal(t.includes("BC² ="), exact(w.room), t); }
  }
});

test("tanks: both an obtuse and an acute angle must be shown", () => {
  const s = at("pour", 1);
  assert.equal(M.turn(s, "apex", 120), false);
  choose(s, 0);
  M.turn(s, "apex", 95); assert.equal(M.drop(s), false);
  M.turn(s, "apex", 130); assert.equal(s.apex, APEX.max); assert.equal(M.drop(s), true); assert.equal(M.drop(s), false);
  assert.equal(proved(s), false);
  M.turn(s, "apex", 70); M.drop(s);
  assert.equal(proved(s), true); assert.equal(isSolved(s), false);
  choose(s, 2); assert.equal(isSolved(s), true);
});

test("the four triangles: same frame, nothing overlaps, c² becomes a² + b²", () => {
  const areaOf = p => Math.abs(p.reduce((t, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return t + x * v - u * y; }, 0)) / 2;
  const inside = (p, [x, y]) => { const d = p.map(([a, b], i) => { const [u, v] = p[(i + 1) % p.length]; return (u - a) * (y - b) - (v - b) * (x - a); }); return d.every(v => v > 1e-9) || d.every(v => v < -1e-9); };
  for (const { a, b } of [FRAME, { a: 5, b: 2 }, { a: 3.5, b: 3.5 }]) {
    const list = M.frameTriangles({ a, b }), n = a + b, after = list.map(t => t.pts.map(([x, y]) => [x + t.slide[0], y + t.slide[1]]));
    for (const set of [list.map(t => t.pts), after]) {
      set.forEach(p => { near(areaOf(p), (a * b) / 2); p.flat().forEach(v => assert.ok(v >= -1e-9 && v <= n + 1e-9)); });
      let free = 0, N = 140; // sampled: at most one triangle over each spot
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const hit = set.filter(p => inside(p, [((i + 0.503) * n) / N, ((j + 0.497) * n) / N])).length; assert.ok(hit <= 1); free += hit ? 0 : 1; }
      near((free * n * n) / (N * N), a * a + b * b, 0.35);
    }
    const free = [[a + b / 2, b / 2], [a / 2, b + a / 2]]; // middles of the squares b² and a²
    free.forEach(p => assert.ok(!after.some(t => inside(t, p))));
    for (const p of [[a + 0.01, 0.01], [n - 0.01, b - 0.01], [0.01, b + 0.01], [a - 0.01, n - 0.01]]) assert.ok(!after.some(t => inside(t, p)));
  }
  const s = at("pour", 2);
  assert.equal(M.moveTriangle(s, 1), false);
  choose(s, 2);
  assert.equal(M.moveTriangle(s, 0), false);
  [3, 1].forEach(i => M.moveTriangle(s, i));
  assert.equal(isSolved(s), false);
  M.moveTriangle(s, 2);
  assert.equal(isSolved(s), true);
});

// ---------- job 6 ----------
test("stay and ladder: whole-number right triangles, and every wrong length gets a true reason", () => {
  for (const r of [0, 1]) for (let t = 0; t < TURNS; t++) {
    const q = M.stayOf(at("stay", r, t)), top = M.maxLen(at("stay", r, t));
    assert.ok(Number.isInteger(q.need) && q.need < top && top <= LEN.max);
    assert.ok(M.isRight(r ? [q.hyp, q.foot, q.need] : [q.mast, q.foot, q.need]));
    assert.notEqual(q.need, initialState().len);
    for (let v = LEN.min; v <= top; v++) {
      const s = at("stay", r, t); M.setLen(s, v); assert.equal(s.len, v); M.test(s);
      const w = words(s);
      assert.equal(isSolved(s), v === q.need); assert.equal(w.tone, v === q.need ? "good" : "bad");
      if (/thừa|đi vòng/.test(w.text)) assert.ok(v > q.need, w.text);
      if (/hụt|chưa tới đỉnh/.test(w.text)) assert.ok(v < q.need, w.text);
      if (/chỗ cao/.test(w.text)) assert.ok(v < q.need); if (/chỗ thấp|không thể tới/.test(w.text)) assert.ok(v > q.need);
      if (v !== q.need) assert.ok(!new RegExp(`(^|\\D)${q.need} m`).test(w.text), `gives the answer away: ${w.text}`);
    }
    const s = at("stay", r, t); M.setLen(s, 99); assert.equal(s.len, top);
  }
});

test("the board goes through the door only when tilted, and the words match the drawing", () => {
  const ok = [];
  for (let v = TILT.min; v <= TILT.max; v++) {
    const b = M.board(v), s = at("stay", 2); choose(s, 2); s.tilt = v;
    near(Math.hypot(b.w, b.h), DOOR.board, 1e-9);
    if (b.fits) ok.push(v);
    assert.equal(b.wide && b.high, false, "one reason at a time");
    const p = x => Number(num(x, 2).replace(",", "."));
    assert.equal(p(b.w) > DOOR.w, b.wide); assert.equal(p(b.h) > DOOR.h, b.high);
    M.drop(s); assert.equal(isSolved(s), b.fits);
    if (v !== initialState().tilt) assert.equal(/ván lọt/.test(words(s).text), b.fits);
  }
  assert.deepEqual(ok, [63, 64, 65]);
  for (let v = 0; v <= 90; v += 0.25) { // the drag catches near the fit, and nowhere else
    const c = M.catchTilt(v), n = Math.round(v);
    assert.equal(ok.includes(c), n >= 60 && n <= 68, `${v} → ${c}`);
    if (!ok.includes(c)) assert.equal(c, v);
  }
  assert.ok(M.board(0).wide && M.board(90).high);
  assert.ok(Math.hypot(DOOR.w, DOOR.h) > DOOR.board && Math.hypot(DOOR.w, DOOR.h) < 2.24);
  assert.equal(num(Math.sqrt(5), 2), "2,24");
});

// ---------- untrusted state ----------
test("a saved state comes back as it was", () => {
  const rnd = seeded(11);
  for (let k = 0; k < 400; k++) {
    const s = play(rnd, 40), back = sanitize(JSON.parse(JSON.stringify(s)));
    const again = sanitize(JSON.parse(JSON.stringify(back)));
    assert.deepEqual(again, back);
    assert.equal(isSolved(back), isSolved(s), JSON.stringify(s));
    assert.deepEqual([back.job, back.round, back.turn, back.pick, back.won], [s.job, s.round, s.turn, s.pick, s.won]);
    assert.equal(words(back).text, words(s).text, JSON.stringify(s));
  }
});

/** A random but reachable game: what a learner could do, legal or not. */
function play(rnd, moves) {
  const s = initialState(), int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  startRound(s, JOBS[int(0, 6)], int(0, 2), int(0, 2));
  for (let k = 0; k < moves; k++) {
    const solvedBefore = isSolved(s), jobBefore = `${s.job}${s.round}`;
    [
      () => choose(s, int(-1, 3)), () => M.moveVertex(s, int(0, 2), rnd() * 16 - 1, rnd() * 13 - 1), () => M.cut(s), () => M.tear(s, int(0, 2)), () => M.glue(s), () => M.raise(s), () => M.layAngle(s, int(0, 3), int(-2, 2)),
      () => M.setDeg(s, rnd() < 0.3 ? M.patchOf(at("patch", s.round === 2 ? 2 : 0, s.turn)).need : rnd() * 200 - 10), () => M.test(s), () => { M.turn(s, ["beta", "gamma", "boom", "apex", "tilt"][int(0, 4)], rnd() * 180 - 10); M.drop(s); },
      () => M.tapRank(s, int(0, 3)), () => M.check(s), () => M.setPeg(s, int(0, 1), rnd() * 14 - 1), () => M.pull(s), () => M.pour(s, int(0, 3)), () => M.moveTriangle(s, int(0, 4)), () => M.setLen(s, rnd() < 0.3 ? M.stayOf(s).need : rnd() * 30 - 2),
      () => { if (rnd() < 0.15) startRound(s, ...nextOf(s)); }, () => { if (rnd() < 0.1) again(s); },
    ][int(0, 18)]();
    // Playing on never undoes a win; only a fresh start of the round (nothing done yet) may.
    const fresh = !s.torn.length && !s.pours.length && !s.moved.length && !s.order.length && !s.found && !s.tried;
    if (solvedBefore && jobBefore === `${s.job}${s.round}` && s.job !== "free" && (s.pick >= 0 || !choices(s)) && !isSolved(s)) assert.ok(fresh, `lost a win: ${JSON.stringify(s)}`);
    book(s);
  }
  return s;
}
/** Everything the view asks the model, for any state. */
function probe(s) {
  const w = words(s), text = `${title(s)}|${w.text}|${footnote(s)}|${question(s)}`;
  assert.ok(!/NaN|undefined|null|Infinity|\[object/.test(text), text);
  assert.ok(["", "good", "bad"].includes(w.tone));
  assert.ok(w.text.length < 260, `${w.text.length}: ${w.text}`);
  assert.equal(w.tone === "good", isSolved(s), `${JSON.stringify(s)} ${w.text}`);
  const m = measure(s), nums = [...m.sides, ...m.angles, m.area, ...M.water(s).given === undefined ? [] : [M.water(s).inside, M.water(s).over], ...M.crane(s).sides, ...M.crane(s).angles, ...M.ropeAngles(M.parts(s)), ...M.ranked(s).sides, ...M.ranked(s).angles, M.board(s.tilt).w, M.stayOf(s).need, M.maxLen(s), M.twinTop(s), M.patchOf(s).need];
  nums.forEach(v => assert.ok(Number.isFinite(v), JSON.stringify(s)));
  if (!m.degenerate) near(sum(anglesOf(m)), 180, 1e-6);
  assert.ok(M.closing(M.parts(s)) && m && typeof M.canCut(s) === "boolean" && typeof canPick(s) === "boolean");
}

test("fuzz: thousands of reachable states say something true and finite, and a win is booked once", () => {
  const rnd = seeded(5);
  for (let k = 0; k < 2500; k++) { const s = play(rnd, 30); probe(s); assert.equal(book(s), false); }
});

test("forged states are repaired: never NaN, never a crash, never an impossible combination", () => {
  const rnd = seeded(23), junk = [null, undefined, NaN, Infinity, -1, 0, 1, 2, 3, 7.5, 1e9, -1e9, "", "tear", "big", "none", true, false, [], [0, 1, 2], [2, 2], [1, 2], ["big", "flat"], ["acute", "obtuse"], [NaN], {}, { a: 1 }];
  const base = initialState(), keys = Object.keys(base);
  for (let k = 0; k < 6000; k++) {
    const f = {};
    for (const key of keys) if (rnd() < 0.7) f[key] = junk[Math.floor(rnd() * junk.length)];
    if (rnd() < 0.8) f.job = JOBS[Math.floor(rnd() * 7)];
    if (rnd() < 0.8) f.round = Math.floor(rnd() * 3);
    if (rnd() < 0.5) f.pick = Math.floor(rnd() * 3);
    f.evil = "x"; f.__proto__x = 1;
    const s = sanitize(f);
    assert.deepEqual(Object.keys(s).sort(), [...keys].sort());
    for (const key of keys) assert.equal(typeof s[key], typeof base[key], key);
    probe(s);
    assert.equal(book(s), false, "a restored win is not a new one");
    assert.ok(s.won.length === 6 && s.won.every(v => Number.isInteger(v) && v >= 0 && v <= 7));
    assert.ok(s.p >= 1 && s.q > s.p && s.q < KNOTS);
    if (s.job === "tear") assert.ok(M.cuttable(s));
    if (choices(s) && s.pick < 0) assert.ok(!s.found && !s.pulled && !s.torn.length && !s.moved.length && (s.round === 1 || !s.pours.length), JSON.stringify(s));
  }
  for (const f of [null, 5, "x", [], { won: "7" }]) assert.equal(sanitize(f).job, "tear");
});

test("a job is done when its three rounds are", () => {
  const s = initialState();
  s.won = [3, 0, 0, 0, 0, 7];
  assert.equal(jobDone(s, "tear"), false); assert.equal(jobDone(s, "stay"), true); assert.equal(jobDone(s, "free"), false);
  assert.equal(M.jobsDone(s), 1); assert.equal(isWon(s, "tear", 1), true); assert.equal(isWon(s, "tear", 2), false);
});
