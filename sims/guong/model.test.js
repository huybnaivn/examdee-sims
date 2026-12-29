import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
import {
  initialState, focalLength, imageDistance, magnification, imageHeight, describe, describeText, principalRays, beam, starOf, hits, STARS, TILT, FACETS, LAMP,
  reflect, imageOf, camera, project, onTable, eyeAt, throughGlass, seesPaperDirectly, linedUp, GLASS, FLAME, FRONT, BACK, SIDE, EYE, HEIGHTS,
  bounce, rightSpot, duckOf, seesDirectly, LOOKERS, DUCKS, SPOT, ROOM, SEEK_MARKS, FRIENDS, EDGE, STAND, sight, wallHeight, DIRS, turnsRound, writing, cardAxes, cleanWord, WORD_MAX,
  DISH, POT, POT_SPOTS, sunbeam, caughtCount, BEND, sightLines, seenCount, walkersSeen,
  JOBS, JOB_IDS, startJob, choose, locked, canChange, settle, setEdge, hangAt, freshTries, note, outcome, markDone, doneList, jobDone, sanitize, snap,
} from "./model.js";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const at = (job, part, guess, more = {}) => { const s = startJob(initialState(), job, part); choose(s, guess); return Object.assign(s, more); };
const every = ({ min, max, step }) => Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => snap(min + i * step, { min, max, step }));
let seed = 7;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = list => list[Math.floor(random() * list.length)];

// ---------- the free bench: formulas and tests kept from the first version of this sim ----------
const mirror = (mirrorType, focal, distance, height = 5) => ({ ...initialState(), mirrorType, focal, distance, height });
const DS = [2, 7.5, 10, 24, 30, 45.5, 60];
const cases = [];
for (const type of ["plane", "concave", "convex"])
  for (const f of [5, 12, 15, 25]) for (const d of DS) if (type !== "concave" || d !== f) cases.push(mirror(type, f, d));

test("plane mirror: image the same size, the same distance behind the mirror, upright, virtual", () => {
  for (const d of DS) {
    const s = mirror("plane", 15, d, 4);
    close(imageDistance(s), -d);
    close(magnification(s), 1);
    close(imageHeight(s), 4);
    assert.deepEqual(describe(s), { atInfinity: false, real: false, upright: true, size: "equal" });
  }
});

test("mirror equation 1/f = 1/d + 1/d' (1/f = 0 for the plane mirror)", () => {
  for (const s of cases) close(1 / focalLength(s), 1 / s.distance + 1 / imageDistance(s));
  close(imageDistance(mirror("concave", 15, 40)), 24);
  close(imageDistance(mirror("convex", 15, 30)), -10);
});

test("k = -d'/d and A'B' = k·AB", () => {
  for (const s of cases) {
    close(magnification(s), -imageDistance(s) / s.distance);
    close(imageHeight(s), magnification(s) * s.height);
  }
  close(magnification(mirror("concave", 15, 40)), -0.6);
});

test("concave mirror, object inside the focus: virtual, upright, magnified", () => {
  for (const [f, d] of [[15, 5], [15, 14.5], [25, 2], [10, 9]]) {
    const s = mirror("concave", f, d);
    assert.ok(imageDistance(s) < 0);
    assert.ok(magnification(s) > 1);
    assert.deepEqual(describe(s), { atInfinity: false, real: false, upright: true, size: "larger" });
  }
});

test("concave mirror, object beyond the focus: real, inverted", () => {
  assert.deepEqual(describe(mirror("concave", 15, 25)), { atInfinity: false, real: true, upright: false, size: "larger" });
  assert.deepEqual(describe(mirror("concave", 15, 40)), { atInfinity: false, real: true, upright: false, size: "smaller" });
});

test("convex mirror: always virtual, upright, reduced, between the mirror and F", () => {
  for (const s of cases.filter(c => c.mirrorType === "convex")) {
    assert.deepEqual(describe(s), { atInfinity: false, real: false, upright: true, size: "smaller" });
    assert.ok(imageDistance(s) < 0 && imageDistance(s) > focalLength(s));
  }
});

test("object at the centre of curvature (d = 2f): image at C, same size, inverted", () => {
  for (const f of [5, 10, 15, 25]) {
    const s = mirror("concave", f, 2 * f);
    close(imageDistance(s), 2 * f);
    close(magnification(s), -1);
    assert.deepEqual(describe(s), { atInfinity: false, real: true, upright: false, size: "equal" });
  }
});

test("object on the focus of a concave mirror: image at infinity, reflected rays parallel", () => {
  const s = mirror("concave", 15, 15);
  assert.equal(imageDistance(s), Infinity);
  assert.equal(describe(s).atInfinity, true);
  const rays = principalRays(s);
  assert.equal(rays.length, 2);
  close(rays[0].slope, rays[1].slope);
});

test("every drawn ray starts where the incident ray meets the mirror and passes through the image point", () => {
  for (const s of cases) {
    const x = -imageDistance(s); // image position on the axis
    const rays = principalRays(s);
    assert.equal(rays.length, 3);
    for (const r of rays) close(r.y + r.slope * x, imageHeight(s), 1e-8);
  }
});

test("law of reflection at the mirror for the plane-mirror rays and the vertex ray", () => {
  // incident slope from the tip (-d, h) to (0, y) is (y - h)/d; reflection off a vertical mirror flips its sign
  for (const s of cases) {
    const rays = principalRays(s);
    for (const r of s.mirrorType === "plane" ? rays : [rays[1]]) close(r.slope, -(r.y - s.height) / s.distance);
  }
});

test("the sentence on the free bench agrees with the numbers for every setting", () => {
  for (const type of M.KINDS) for (const f of every(M.FOCAL)) for (const d of every(M.DISTANCE)) {
    const s = mirror(type, f, d), text = describeText(s), di = imageDistance(s), k = magnification(s);
    assert.doesNotMatch(text, /NaN|Infinity|undefined/);
    if (!Number.isFinite(di)) { assert.match(text, /không có ảnh/); assert.equal(type, "concave"); continue; }
    assert.equal(/Ảnh thật/.test(text), di > 0);
    assert.equal(/không hứng được/.test(text), di < 0);
    assert.equal(/cùng chiều/.test(text), k > 0);
    assert.equal(/bằng vật/.test(text), Math.abs(Math.abs(k) - 1) < 1e-9);
    assert.equal(/lớn hơn vật/.test(text), Math.abs(k) > 1 + 1e-9);
  }
});

// ---------- job 1 ----------
test("turning the mirror: i′ = i from the normal, and the reflected ray turns twice as far", () => {
  for (const t of every(TILT)) {
    const b = beam(t), rad = a => (a * Math.PI) / 180;
    assert.equal(b.i, b.r);
    // the same thing with vectors: light comes from −30°, y points up
    const inc = { x: Math.sin(rad(LAMP)), y: -Math.cos(rad(LAMP)) }, n = { x: Math.sin(rad(t)), y: Math.cos(rad(t)) }, out = reflect(inc, n);
    close(Math.atan2(out.x, out.y), rad(b.out), 1e-9);
    close(Math.acos(Math.min(1, -(inc.x * n.x + inc.y * n.y))), rad(b.i), 1e-6);
    assert.equal(b.out - beam(0).out, 2 * t);
    assert.ok(b.i >= 0 && b.i < 90);
  }
});

test("job 1: star B is hit first; every golden star can be hit, and the words agree with the angles", () => {
  assert.equal(beam(0).out, M.FIRST_STARS[JOBS.beam.parts[0].right]);
  assert.equal(outcome(at("beam", 0, "b")).met, false); // lamp still off
  assert.equal(outcome(at("beam", 0, "b", { lamp: true })).met, true);
  for (let n = 1; n <= STARS.length; n++) {
    let won = 0;
    for (const t of every(TILT)) {
      const s = at("beam", 1, "a", { starNo: n, tilt: t }), r = outcome(s), gap = Math.abs(beam(t).out - starOf(s));
      assert.equal(r.met, gap <= 2);
      assert.equal(hits(s), r.met);
      if (r.met) { won++; assert.match(r.text, new RegExp(`Gương quay ${Math.abs(t)}°, tia phản xạ quay ${2 * Math.abs(t)}°`)); assert.equal(/tăng/.test(r.text), t > 0); }
      else {
        assert.match(r.text, new RegExp(`${gap}°`));
        assert.equal(/ theo chiều/.test(r.text), starOf(s) > beam(t).out);
        assert.equal(/ngược chiều/.test(r.text), starOf(s) < beam(t).out);
      }
    }
    assert.ok(won >= 2);
    assert.equal(hits(at("beam", 1, "a", { starNo: n })), false); // never solved at the start
  }
});

test("job 1: on paper every ray still obeys the law, but the rays leave in different directions", () => {
  const out = FACETS.map(lean => LAMP + 2 * lean);
  assert.equal(new Set(out).size, FACETS.length);
  for (const a of out) assert.ok(Math.abs(a) < 90);
  assert.equal(outcome(at("beam", 2, "a")).met, false);
  assert.equal(outcome(at("beam", 2, "a", { surface: "paper" })).met, true);
});

// ---------- job 2 ----------
test("candle 2 at the image place is seen in line with the image from everywhere, and nowhere else is", () => {
  for (const turn of every(EYE)) {
    const cam = camera(eyeAt(turn), { x: 0, y: 5, z: 0 });
    for (const d of [6, 12, 24, 30]) {
      const img = imageOf({ x: FLAME.x, y: 7, z: -d }), a = project(cam, img), b = project(cam, { x: FLAME.x, y: 7, z: d });
      close(a.x, b.x); close(a.y, b.y);
      assert.ok(a.depth > 0);
      assert.ok(a.depth > project(cam, { x: FLAME.x, y: 7, z: -d }).depth); // the image is farther away than candle 1, so it looks smaller
    }
  }
  // light candle → glass → eye obeys the law of reflection and comes from the image
  const eye = eyeAt(20), img = { x: FLAME.x, z: 12 }, t = -eye.z / (img.z - eye.z), hit = eye.x + (img.x - eye.x) * t;
  const out = reflect({ x: hit - FLAME.x, y: 12 }, { x: 0, y: -1 });
  close(out.x / out.y, (eye.x - hit) / eye.z);
  // two viewpoints are enough to unmask a candle that is only lined up from one of them
  for (const x of every(SIDE)) for (const z of every(BACK)) {
    if (x === FLAME.x && z === 12) continue;
    const seen = [-35, 0, 35].filter(e => linedUp({ ...at("ghost", 0, "a"), c2x: x, c2z: z, eye: e }));
    if (Math.abs(z - 12) > 2) assert.ok(seen.length < 3, `${x},${z}`);
  }
});

test("a press on the table finds the point that is drawn there", () => {
  for (const turn of every(EYE)) {
    const cam = camera(eyeAt(turn), { x: 0, y: 5, z: 0 });
    for (const p of [{ x: -11, y: 0, z: 12 }, { x: 20, y: 0, z: 34 }, { x: -20, y: 0, z: -30 }]) { const q = project(cam, p), back = onTable(cam, q.x, q.y); close(back.x, p.x, 1e-6); close(back.z, p.z, 1e-6); }
    assert.equal(onTable(cam, 0, 5), null);
  }
});

test("job 2: solved only at the image place, with the right candle, and the words name the right side", () => {
  for (const d of [6, 12, 30]) for (const x of every(SIDE)) for (const z of every(BACK)) {
    const s = at("ghost", 0, "c", { d1: d, c2x: x, c2z: z }), r = outcome(s);
    assert.equal(r.met, x === FLAME.x && z === d);
    if (r.met) assert.match(r.text, new RegExp(`Nến 1 cách kính ${d} cm, chỗ của ảnh cũng cách kính ${d} cm`));
    else if (z !== d) { assert.equal(/gần kính quá/.test(r.text), z < d); assert.equal(/xa kính quá/.test(r.text), z > d); }
    else assert.equal(/sang phải/.test(r.text), x > FLAME.x);
  }
  for (const h of HEIGHTS) assert.equal(outcome(at("ghost", 1, "b", { c2x: FLAME.x, c2z: 24, c2h: h })).met, h === FLAME.h);
  assert.equal(outcome(at("ghost", 1, "b")).met, false);
});

test("job 2: letting go close to the image makes it fit, far away nothing moves", () => {
  const s = at("ghost", 0, "a", { c2x: FLAME.x + 1, c2z: 13 }); settle(s, "c2z"); assert.equal(outcome(s).met, true);
  const f = at("ghost", 0, "a", { c2x: FLAME.x + 2, c2z: 12 }); settle(f, "c2x"); assert.equal(f.c2x, FLAME.x + 2); assert.equal(outcome(f).met, false);
});

test("job 2: the paper is empty as soon as it is seen past the edge of the pane, where the flame has gone too", () => {
  let first = null;
  for (const e of every(EYE)) {
    const s = at("ghost", 2, "a", { c2x: FLAME.x, c2z: 16, eye: e }), direct = seesPaperDirectly(s), flame = throughGlass(eyeAt(e), { x: FLAME.x, y: 14, z: 16 });
    if (direct) { assert.equal(flame, false); first ??= e; }
    assert.equal(outcome(s).met, direct);
    if (first !== null) assert.equal(direct, true); // walking on does not hide it again
    if (e >= -20 && e <= 40) assert.equal(flame, true);
  }
  assert.ok(first > 45 && first <= EYE.max - 5);
  assert.equal(outcome(at("ghost", 2, "a", { eye: 80 })).met, false); // paper in the wrong place
  assert.equal(throughGlass(eyeAt(0), { x: 0, y: 5, z: -10 }), false);
  assert.ok(FRONT.max < EYE.far && GLASS.half < SIDE.max);
});

// ---------- job 3 ----------
test("hide and seek: light reaches the looker only at the right place, where the image, the place and the eye are in line", () => {
  for (const duck of DUCKS) for (const who of Object.values(LOOKERS)) {
    const m = rightSpot(duck, who), r = bounce(duck, m, who);
    assert.equal(r.hit, true); assert.equal(r.wallIn, null); assert.equal(r.wallOut, null);
    assert.equal(seesDirectly(duck, who), false);
    // image (x, −y), m and the eye on one line
    close((who.x - duck.x) * duck.y, (m - duck.x) * (who.y + duck.y));
    assert.ok(m > ROOM.mirror[0] && m < ROOM.mirror[1]);
    for (const x of every(SPOT)) {
      const q = bounce(duck, x, who);
      if (Math.abs(x - m) > 0.03) assert.equal(q.hit, false);
      if (!q.hit && !q.wallIn) assert.equal(q.miss > 0, x > m); // past Nhím on the right: look farther left
      for (const v of [q.end.x, q.end.y, q.miss]) assert.ok(Number.isFinite(v));
      assert.ok(q.end.x > -1e-9 && q.end.x < ROOM.w + 1e-9 && q.end.y > -1e-9 && q.end.y < ROOM.d + 1e-9);
    }
  }
});

test("job 3: only place A works; the half-way place and straight ahead miss; both lookers find one image", () => {
  const marks = SEEK_MARKS(at("seek", 0, "a"));
  assert.ok(marks.a < marks.b && marks.b < marks.c);
  for (const g of ["a", "b", "c"]) { const s = at("seek", 0, g), r = outcome(s); assert.equal(s.m1, marks[g]); assert.equal(r.met, g === "a"); assert.equal(r.decides, true); }
  for (let n = 1; n <= DUCKS.length; n++) {
    const s = at("seek", 1, "b", { duckNo: n }), d = duckOf(s);
    assert.equal(outcome(s).met, false);
    s.m1 = rightSpot(d, LOOKERS.nhim) + 0.05; settle(s, "m1"); assert.equal(outcome(s).met, false);
    s.m2 = rightSpot(d, LOOKERS.tho) - 0.05; settle(s, "m2"); assert.equal(outcome(s).met, true);
    const back = [[s.m1, LOOKERS.nhim], [s.m2, LOOKERS.tho]].map(([m, w]) => m - bounce(d, m, w).slope * d.y); // prolonged behind the mirror
    close(back[0], d.x, 1e-3); close(back[1], d.x, 1e-3);
    const far = Math.round((s.m1 + 0.3) * 20) / 20; s.m1 = far; settle(s, "m1"); assert.equal(s.m1, far);
  }
});

// ---------- job 4 ----------
test("the point of the wall where light turns to the eye does not depend on the distance", () => {
  for (const f of Object.values(FRIENDS)) for (const d of every(STAND)) for (const y of [0, 40, f.eye, f.H]) {
    const w = wallHeight(y, f.eye), out = reflect({ x: d, y: w - y }, { x: -1, y: 0 });
    close(w + (out.y / -out.x) * d, f.eye); // the reflected ray arrives at the eye
    close((w - y) / d, (y + (f.eye - y) / 2 - y) / d); // and points back to the image, as far behind the wall
  }
});

test("a mirror of half the height, hung at half the eye height, is just enough, and nothing shorter is", () => {
  for (const [id, f] of Object.entries(FRIENDS)) {
    const v = sight(f, f.eye / 2, (f.eye + f.H) / 2);
    assert.equal(v.whole, true); close(v.high - v.low, f.H / 2); assert.equal(v.from, 0); assert.equal(v.to, f.H);
    for (const b of every(EDGE)) {
      const t = b + f.H / 2 - 1;
      if (t <= EDGE.max) assert.equal(sight(f, b, t).whole, false, id);
    }
    const s = at("tall", 1, "a", { friend: id, bottom: v.low, top: v.high });
    for (const stand of every(STAND)) assert.equal(outcome({ ...s, stand }).met, true);
    assert.equal(Number.isInteger(v.low) && Number.isInteger(v.high), true);
    assert.equal(outcome({ ...s, top: v.high - 1 }).met, false);
    assert.equal(outcome({ ...s, top: v.high + 5 }).met, false);
  }
});

test("job 4: the words fit what is seen, for every way to cut and hang the mirror", () => {
  for (const [id, f] of Object.entries(FRIENDS)) for (let b = EDGE.min; b < 200; b += 3) for (let t = b + EDGE.gap; t <= EDGE.max; t += 3) {
    const s = at("tall", 1, "b", { friend: id, bottom: b, top: t }), v = sight(f, b, t), r = outcome(s);
    assert.equal(r.met, v.whole && t - b === f.H / 2);
    assert.equal(/Thấy cả người/.test(r.text), v.whole && !r.met);
    if (!v.whole && v.seen > 0) { assert.equal(/chân lẫn đầu/.test(r.text), v.from > 0 && v.to < f.H); assert.equal(/phần chân/.test(r.text), v.from > 0 && v.to === f.H); assert.equal(/phần đầu/.test(r.text), v.from === 0); }
    assert.ok(v.seen >= 0 && v.from >= 0 && v.to <= f.H);
  }
});

test("job 4: stepping back shows no more of oneself", () => {
  const s = at("tall", 0, "a"), t = freshTries(s), f = FRIENDS.nhim;
  assert.equal(sight(f, s.bottom, s.top).from, 40);
  assert.equal(sight(f, s.bottom, s.top).to, 120);
  assert.equal(outcome(s, note(s, t)).met, false);
  s.stand = 100; assert.equal(outcome(s, note(s, t)).met, false);
  s.stand = 130; const r = outcome(s, note(s, t)); assert.equal(r.met, true);
  assert.match(r.text, /70 cm hay 130 cm/); assert.match(r.text, /từ 40 cm trở lên/);
  assert.ok(sight(f, s.bottom, s.top).low < s.bottom); // "below the edge of the mirror" is true
});

test("job 4: edges snap to the perfect cut only when close, and never pass each other", () => {
  const s = at("tall", 1, "a"); s.bottom = 48; settle(s, "bottom"); assert.equal(s.bottom, 50); s.top = 112; settle(s, "top"); assert.equal(s.top, 110);
  s.top = 114; settle(s, "top"); assert.equal(s.top, 114);
  for (let i = 0; i < 2000; i++) {
    if (random() < 0.3) hangAt(s, random() * 300 - 50); else { const k = pick(["top", "bottom"]), v = random() * 300 - 50; if (random() < 0.5) s[k] = snap(v, EDGE); setEdge(s, k, v); settle(s, k); }
    assert.ok(s.top - s.bottom >= EDGE.gap && s.bottom >= EDGE.min && s.top <= EDGE.max, JSON.stringify([s.bottom, s.top]));
  }
});

// ---------- job 5 ----------
test("a plane mirror turns round only what points at it", () => {
  for (const [id, d] of Object.entries(DIRS)) assert.equal(turnsRound(id), d.z !== 0);
  const s = at("swap", 0, "c"), t = freshTries(s);
  assert.equal(outcome(s, note(s, t)).met, false);
  s.dir = "window"; const w = outcome(s, note(s, t)); assert.equal(w.met, false); assert.match(w.text, /ảnh cũng chỉ sang cửa sổ/); assert.match(w.text, /thử thêm hướng vào gương\.$/);
  s.dir = "back"; assert.equal(outcome(s, note(s, t)).met, true);
  assert.equal(outcome({ ...s, dir: "mirror" }).met, false); // nothing tried yet
});

test("how the writing looks depends on how the card was turned over, not on the mirror", () => {
  assert.equal(writing("front", false), "hidden");
  assert.equal(writing("book", false), "leftright");
  assert.equal(writing("calendar", false), "updown");
  assert.equal(writing("front", true), "normal");
  for (const turn of ["book", "calendar"]) for (let a = 0; a <= 180; a += 15) { // a real turn: the axes stay perpendicular, nothing is mirrored
    const { right: r, up: u, face: f } = cardAxes(turn, a), dot = (p, q) => p.x * q.x + p.y * q.y + p.z * q.z;
    close(dot(r, u), 0); close(dot(r, f), 0); close(dot(u, f), 0); close(dot(r, r), 1); close(dot(u, u), 1);
    close(r.x * (u.y * f.z - u.z * f.y) - r.y * (u.x * f.z - u.z * f.x) + r.z * (u.x * f.y - u.y * f.x), -1);
  }
  const s = at("swap", 1, "b"), t = freshTries(s);
  assert.equal(outcome(s, note(s, t)).decides, false);
  s.turn = "book"; let r = outcome(s, note(s, t)); assert.equal(r.met, false); assert.equal(r.decides, false); assert.match(r.text, /ngược trái phải/);
  s.turn = "front"; outcome(s, note(s, t));
  s.turn = "calendar"; r = outcome(s, note(s, t)); assert.equal(r.met, true); assert.equal(r.decides, true); assert.match(r.text, /lộn trên xuống dưới/);
  const q = at("swap", 1, "b", { turn: "calendar" }), tries = freshTries(q); r = outcome(q, note(q, tries)); assert.equal(r.met, false); assert.equal(r.decides, true);
  const film = at("swap", 1, "b", { film: true }), none = freshTries(film); assert.equal(outcome(film, note(film, none)).met, false); assert.deepEqual(none.turns, []);
});

test("the learner's own word is cleaned", () => {
  assert.equal(cleanWord("XE CỨU THƯƠNG"), "XE CỨU TH");
  assert.equal(cleanWord("<b>é"), "bé");
  for (const v of [null, 3, {}, "", "   ", "\u202e\u0000"]) assert.equal(cleanWord(v), "");
  assert.ok([...cleanWord("ẵ".repeat(50))].length <= WORD_MAX);
});

// ---------- job 6 ----------
test("sunbeams on the hollow mirror: law of reflection, all close to f = R/2, the outer ones a little nearer", () => {
  let last = 0;
  for (const h of [30, 25, 20, 15, 10, 6, 1]) {
    const { at: p, go, cross } = sunbeam(h), n = { x: (DISH.R - p.x) / DISH.R, y: -h / DISH.R };
    close(Math.hypot(p.x - DISH.R, p.y), DISH.R, 1e-9); // on the sphere
    close(n.x, -(go.x * n.x + go.y * n.y) * -1, 1e-9); // same angle to the normal as the beam (−1, 0)
    close(cross, DISH.R - DISH.R / (2 * n.x), 1e-9);
    assert.ok(cross < DISH.R / 2 && cross > DISH.R / 2 - 3 && cross > last); last = cross;
    close(sunbeam(-h).cross, cross);
  }
});

test("job 6: only the place in the middle gathers the light, and the hint points the right way", () => {
  assert.ok(caughtCount(POT_SPOTS.b) >= 10); assert.ok(caughtCount(POT_SPOTS.a) < 3); assert.ok(caughtCount(POT_SPOTS.c) < 3);
  const good = every(POT).filter(x => outcome(at("curved", 0, "a", { pot: x })).met);
  assert.ok(good[0] >= 35 && good.at(-1) <= 60);
  for (const x of every(POT)) {
    const r = outcome(at("curved", 0, "a", { pot: x })), n = caughtCount(x);
    assert.equal(r.met, n >= 10); assert.match(r.text, new RegExp(`${n} trên 12 tia`));
    if (!r.met) { assert.equal(/gần gương hơn/.test(r.text), x > good.at(-1)); assert.equal(/xa gương hơn/.test(r.text), x < good[0]); }
  }
  assert.equal(outcome(at("curved", 0, "b")).met, true); // answer B hangs the pot there
});

test("the convex mirror shows more of the lane, everything smaller", () => {
  const flat = walkersSeen("plane"), round = walkersSeen("convex");
  assert.ok(seenCount("convex") > seenCount("plane") && seenCount("plane") > 0);
  flat.forEach((w, i) => { if (w.seen) { assert.equal(round[i].seen, true); assert.ok(round[i].size > 0 && round[i].size < w.size); } });
  for (const kind of M.POSTS) for (const r of sightLines(kind)) {
    close(Math.hypot(r.go.x, r.go.y), 1, 1e-9);
    assert.ok(r.end.x >= -BEND.lane - 1e-6 && r.end.x <= BEND.right + 1e-6 && r.end.y <= BEND.lane + 1e-6 && r.end.y >= BEND.bottom - 1e-6);
  }
  for (const p of BEND.walkers) { // hidden from Nhím by the house at the bend
    const y = BEND.eye.y + ((BEND.lane - BEND.eye.x) / (p.x - BEND.eye.x)) * (p.y - BEND.eye.y); assert.ok(y < -BEND.lane, `${p.x}`);
  }
  assert.equal(outcome(at("curved", 1, "b")).met, false);
  assert.equal(outcome(at("curved", 1, "b", { post: "convex" })).met, true);
});

// ---------- the course of the game ----------
test("nothing is judged, changed or given away before the guess; no question starts solved", () => {
  for (const id of JOB_IDS) JOBS[id].parts.forEach((p, i) => {
    const s = startJob(initialState(), id, i);
    assert.equal(locked(s), true); assert.deepEqual(outcome(s), { met: false, decides: false, text: "" });
    for (const key of p.open) assert.equal(canChange(s, key), false);
    assert.equal(p.options.length, 3); assert.ok("abc".includes(p.right));
    for (const g of ["a", "b", "c"]) { const q = at(id, i, g), r = outcome(q, note(q, freshTries(q))), place = (id === "seek" || id === "curved") && i === 0; assert.equal(r.met, place && g === p.right, `${id}${i}${g}`); assert.ok(r.text.length > 20); }
  });
  assert.equal(locked(startJob(initialState(), "free")), false);
});

test("a finished job is counted once, after its last open question", () => {
  const s = initialState();
  for (const i of [2, 0]) { startJob(s, "beam", i); assert.equal(markDone(s), false); assert.equal(markDone(s), false); }
  startJob(s, "beam", 1); assert.equal(jobDone(s, "beam"), false); assert.equal(markDone(s), true); assert.equal(markDone(s), false); assert.equal(jobDone(s, "beam"), true);
  assert.deepEqual(doneList(s), ["beam0", "beam1", "beam2"]);
  startJob(s, "free"); assert.equal(markDone(s), false);
});

test("state from outside: a reachable state survives, a forged one becomes harmless", () => {
  const bad = [null, 7, "x", [], {}, { job: "__proto__" }, { job: "constructor", part: 9 }, { job: "ghost", part: 2, guess: "z", c2x: 1e9 }, { job: "tall", part: 1, guess: "a", top: 10, bottom: 200 }, { job: "seek", part: 1, guess: "a", m1: NaN, m2: Infinity, duckNo: -4 }, { job: "free", mirrorType: "x", focal: "9", distance: -5, height: 1e6 }, { word: 5, done: ["beam0"], guess: {} }];
  for (const v of bad) check(sanitize(v));
  const s = at("tall", 1, "c", { friend: "huou", bottom: 60, top: 160, stand: 85, word: "MÈO", done: "beam0 tall1" });
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s);
  assert.equal(sanitize({ job: "beam", part: 1, tilt: 20 }).tilt, 0); // no guess, no turned mirror
  assert.equal(sanitize({ done: "beam0 hack beam0 seek1" }).done, "beam0 seek1");
});

function check(s) {
  const clean = initialState();
  for (const key of Object.keys(clean)) assert.equal(typeof s[key], typeof clean[key], key);
  assert.deepEqual(Object.keys(s).sort(), Object.keys(clean).sort());
  const r = outcome(s, note(s, freshTries(s)));
  assert.doesNotMatch(r.text, /NaN|undefined|Infinity|null/);
  for (const v of [beam(s.tilt).out, bounce(duckOf(s), s.m1, LOOKERS.nhim).miss, sight(M.friendOf(s), s.bottom, s.top).seen, caughtCount(s.pot), seenCount(s.post)]) assert.ok(Number.isFinite(v));
  principalRays(s).forEach(q => assert.ok(Number.isFinite(q.y) && Number.isFinite(q.slope)));
  assert.ok(s.top - s.bottom >= EDGE.gap);
}

test("fuzz: thousands of random plays through every public function, no crash, no NaN, saved states come back the same", () => {
  const RANGE = { tilt: TILT, d1: FRONT, c2x: SIDE, c2z: BACK, eye: EYE, stand: STAND, pot: POT, m1: SPOT, m2: SPOT, focal: M.FOCAL, distance: M.DISTANCE, height: M.HEIGHT };
  const LIST = { surface: ["mirror", "paper"], c2h: HEIGHTS, friend: Object.keys(FRIENDS), dir: Object.keys(DIRS), turn: M.TURNS, post: M.POSTS, mirrorType: M.KINDS, lamp: [true, false], film: [true, false], starNo: [1, 2, 3, 4], duckNo: [1, 2, 3] };
  for (let i = 0; i < 1500; i++) {
    const id = pick([...JOB_IDS, "free"]), s = startJob(initialState(), id, Math.floor(random() * JOBS[id].parts.length));
    choose(s, pick(["a", "b", "c", "none"]));
    let tries = note(s, freshTries(s));
    for (let k = 0; k < 6; k++) {
      const key = pick(M.partOf(s).open);
      if (!canChange(s, key)) continue;
      if (key === "top" || key === "bottom") setEdge(s, key, random() * 260 - 20); else if (RANGE[key]) s[key] = snap(RANGE[key].min + random() * (RANGE[key].max - RANGE[key].min), RANGE[key]); else s[key] = pick(LIST[key]);
      if (random() < 0.7) settle(s, key);
      tries = note(s, tries);
      const r = outcome(s, tries); assert.ok(r.text !== undefined); if (r.met) { markDone(s); assert.equal(r.decides, true); }
    }
    check(s);
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s);
  }
});
