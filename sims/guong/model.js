// The hall of mirrors at a fun fair: plane mirrors (jobs 1–5) and spherical mirrors (job 6 and the free bench).
// Jobs 1–5 use nothing but the law of reflection: i′ = i, both measured from the normal.
// Everything the learner reads on screen as a number or as a sentence of feedback is worked out here.

const RAD = Math.PI / 180;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** Vietnamese number, at most `digits` decimals, never "-0". */
export const nice = (n, digits = 1) => {
  if (!Number.isFinite(n)) return "–";
  const v = Number(n.toFixed(digits));
  return String(v === 0 ? 0 : v).replace(".", ",").replace("-", "−");
};

/** Mirror a direction d at a surface with normal n (unit vector). The one law behind all the plane mirrors. */
export const reflect = (d, n) => { const k = 2 * (d.x * n.x + d.y * n.y); return { x: d.x - k * n.x, y: d.y - k * n.y }; };

// ---------- job 1: a lamp, a mirror that turns, stars on an arc ----------
// All directions are angles from the vertical, clockwise positive. The lamp shines from 30° on the left.
export const LAMP = 30;
export const TILT = { min: -30, max: 30, step: 1 };
export const FIRST_STARS = { a: 0, b: 30, c: 60 };
export const STARS = [70, 10, 50, -10]; // where the golden star hangs in the second half
/** The mirror turned by `tilt`: its normal turns with it. */
export const beam = tilt => ({ normal: tilt, i: LAMP + tilt, r: LAMP + tilt, out: LAMP + 2 * tilt });
export const starOf = s => STARS[(s.starNo - 1) % STARS.length] ?? STARS[0];
/** The golden star is some 3° across, seen from the mirror: 2° beside its middle still lights it. */
export const hits = s => Math.abs(beam(s.tilt).out - starOf(s)) <= 2;
/** The rough face of paper, much enlarged: how far each little facet leans (degrees). */
export const FACETS = [-22, 14, -9, 24, 3, -15, 19];

// ---------- jobs 2 and 5: a small camera, so that image and object are seen in true perspective ----------
// Space in cm: x to the right, y up, z away from us. The mirror is the plane z = 0, we are at z < 0.
const V = {
  sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
  dot: (a, b) => a.x * b.x + a.y * b.y + a.z * b.z,
  cross: (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }),
  unit: a => { const n = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / n, y: a.y / n, z: a.z / n }; },
};
/** The image of a point in the mirror z = 0: as far behind as the point is in front. */
export const imageOf = p => ({ ...p, z: -p.z });
export function camera(eye, target) {
  const f = V.unit(V.sub(target, eye));
  const r = V.unit(V.cross({ x: 0, y: 1, z: 0 }, f));
  return { eye, f, r, u: V.cross(f, r) };
}
/** Where a point is seen: x to the right, y up, both per unit of depth. */
export function project(cam, p) {
  const d = V.sub(p, cam.eye);
  const depth = V.dot(d, cam.f);
  const safe = Math.max(depth, 1e-3);
  return { x: V.dot(d, cam.r) / safe, y: V.dot(d, cam.u) / safe, depth };
}
/** The point of the table (y = 0) that is seen at (x, y); null above the horizon. */
export function onTable(cam, x, y) {
  const d = { x: cam.f.x + cam.r.x * x + cam.u.x * y, y: cam.f.y + cam.r.y * x + cam.u.y * y, z: cam.f.z + cam.r.z * x + cam.u.z * y };
  if (d.y > -1e-3) return null;
  const t = -cam.eye.y / d.y;
  return { x: cam.eye.x + d.x * t, y: 0, z: cam.eye.z + d.z * t };
}

export const GLASS = { half: 18, height: 26 }; // the pane, cm
export const FLAME = { x: -11, h: 14 }; // candle 1: place along the glass and height, cm
export const FRONT = { min: 6, max: 30, step: 1 }; // candle 1, cm in front of the glass
export const BACK = { min: 2, max: 34, step: 1 }; // candle 2 or the paper, cm behind the glass
export const SIDE = { min: -20, max: 20, step: 1 }; // along the glass
export const HEIGHTS = [10, 14, 18]; // the three candles to choose from
export const EYE = { min: -35, max: 85, step: 5, far: 62, height: 34 };
const MAGNET = 1.5;
/** Nhím's head on its walk around the table; `turn` is the angle from "straight in front of the glass". */
export const eyeAt = turn => ({ x: EYE.far * Math.sin(turn * RAD), y: EYE.height, z: -EYE.far * Math.cos(turn * RAD) });
export const flameImage = s => ({ x: FLAME.x, z: s.d1 }); // cm behind the glass
/** The straight line from the eye to p: does it go through the pane? */
export function throughGlass(eye, p) {
  if (eye.z * p.z >= 0) return false;
  const t = eye.z / (eye.z - p.z);
  const x = eye.x + (p.x - eye.x) * t, y = eye.y + (p.y - eye.y) * t;
  return Math.abs(x) <= GLASS.half && y >= 0 && y <= GLASS.height;
}
export const PAPER = { w: 14, h: 20 };
export const seesPaperDirectly = s => { // both upper corners and the middle, past the edge of the pane
  const eye = eyeAt(s.eye);
  return [-1, 0, 1].every(k => !throughGlass(eye, { x: s.c2x + (k * PAPER.w) / 2, y: PAPER.h * 0.6, z: s.c2z }));
};
export const offImage = s => ({ dx: s.c2x - FLAME.x, dz: s.c2z - s.d1 });
export const onImage = s => { const { dx, dz } = offImage(s); return dx === 0 && dz === 0; };
/** Candle 2 looks as if it stood in line with the image, from where Nhím is now. */
export function linedUp(s) {
  const cam = camera(eyeAt(s.eye), { x: 0, y: 6, z: 0 });
  const at = (x, z) => project(cam, { x, y: 7, z }).x;
  return Math.abs(at(s.c2x, s.c2z) - at(FLAME.x, s.d1)) < 0.014;
}

// ---------- job 3: hide and seek, seen from above ----------
// Metres. The mirror is the line y = 0, the room is y > 0, the world behind the mirror y < 0.
export const ROOM = { w: 6, d: 3.6, mirror: [0.3, 5.7] };
export const SPOT = { min: 0.4, max: 5.6, step: 0.05 };
export const LOOKERS = { nhim: { name: "Nhím", x: 5.2, y: 3 }, tho: { name: "Thỏ", x: 0.7, y: 2.2 } };
// Vịt hides between two folding screens; screens are upright segments [x, y from, y to]
export const DUCKS = [
  { x: 2, y: 1, screens: [[1.45, 1, 1.95], [2.75, 1.05, 2.2]] },
  { x: 2.6, y: 1.4, screens: [[1.9, 1.35, 2.3], [3.5, 1.2, 2.5]] },
  { x: 3, y: 0.8, screens: [[2.3, 0.9, 1.9], [3.7, 0.85, 2]] },
];
export const duckOf = s => DUCKS[(s.duckNo - 1) % DUCKS.length] ?? DUCKS[0];
/** Where on the mirror the light from `duck` must land to go on to `who`. */
export const rightSpot = (duck, who) => duck.x + ((who.x - duck.x) * duck.y) / (duck.y + who.y);
const crosses = (p, q, [x, y0, y1]) => {
  if ((p.x - x) * (q.x - x) > 0 || p.x === q.x) return null;
  const t = (x - p.x) / (q.x - p.x), y = p.y + (q.y - p.y) * t;
  return y >= y0 && y <= y1 ? { x, y, t } : null;
};
const firstScreen = (p, q, screens) => screens.map(w => crosses(p, q, w)).filter(Boolean).sort((a, b) => a.t - b.t)[0] ?? null;
/** Light from the duck to the point m of the mirror and on into the room, as far as it gets. */
export function bounce(duck, m, who) {
  const from = { x: duck.x, y: duck.y }, at = { x: m, y: 0 };
  const go = reflect({ x: m - duck.x, y: -duck.y }, { x: 0, y: 1 });
  const slope = go.x / go.y; // metres sideways per metre into the room
  const xAt = y => m + slope * y;
  const passes = xAt(who.y); // where the light crosses the looker's distance from the mirror
  const stops = [ROOM.d];
  if (slope > 0) stops.push((ROOM.w - m) / slope);
  if (slope < 0) stops.push(-m / slope);
  let end = { x: xAt(Math.min(...stops)), y: Math.min(...stops) };
  const wallIn = firstScreen(from, at, duck.screens);
  const wallOut = wallIn ? null : firstScreen(at, end, duck.screens);
  if (wallOut) end = { x: wallOut.x, y: wallOut.y };
  const miss = passes - who.x;
  const hit = !wallIn && Math.abs(miss) <= 0.02 && !(wallOut && wallOut.y < who.y);
  return { from, at, end: hit ? { x: who.x, y: who.y } : end, slope, miss, hit, wallIn, wallOut };
}
export const seesDirectly = (duck, who) => !firstScreen(who, duck, duck.screens);

// ---------- job 4: how tall must the mirror be ----------
// Centimetres. H: feet to the top of the quills, ears or horns; eye: height of the eyes.
export const FRIENDS = {
  nhim: { name: "Nhím", H: 120, eye: 100 },
  tho: { name: "Thỏ", H: 100, eye: 64 },
  huou: { name: "Hươu", H: 200, eye: 184 },
};
export const EDGE = { min: 5, max: 205, step: 1, gap: 10 };
export const STAND = { min: 40, max: 140, step: 5 };
export const friendOf = s => FRIENDS[s.friend] ?? FRIENDS.nhim;
/** Height on the wall where light from the point y of the body bounces into the eye: law of reflection, the distance drops out. */
export const wallHeight = (y, eye) => (y + eye) / 2;
/** The stretch of the body that is seen in a mirror from `bottom` to `top`. */
export function sight({ eye, H }, bottom, top) {
  const from = clamp(2 * bottom - eye, 0, H), to = clamp(2 * top - eye, 0, H);
  const low = wallHeight(0, eye), high = wallHeight(H, eye);
  return { from, to, seen: Math.max(0, to - from), whole: bottom <= low && top >= high, low, high, sizeNeeded: H / 2, spareLow: Math.max(0, Math.min(low, top) - bottom), spareHigh: Math.max(0, top - Math.max(high, bottom)) };
}
export const MOVED = 60; // cm Nhím has to walk before the answer counts

// ---------- job 5: which way does the mirror turn things ----------
export const DIRS = {
  up: { x: 0, y: 1, z: 0, name: "lên trên", axis: "y" },
  down: { x: 0, y: -1, z: 0, name: "xuống dưới", axis: "y" },
  window: { x: 1, y: 0, z: 0, name: "sang cửa sổ", axis: "x" },
  door: { x: -1, y: 0, z: 0, name: "sang cửa ra vào", axis: "x" },
  mirror: { x: 0, y: 0, z: 1, name: "vào gương", axis: "z" },
  back: { x: 0, y: 0, z: -1, name: "ra xa gương", axis: "z" },
};
export const turnsRound = dir => { const d = DIRS[dir], m = imageOf(d); return m.x === -d.x && m.y === -d.y && m.z === -d.z; };
export const TURNS = ["front", "book", "calendar"];
/** The card after being turned over by `deg` like a page of a book or like a sheet of a wall calendar. */
export function cardAxes(turn, deg = 180) {
  const c = Math.cos(deg * RAD), k = Math.sin(deg * RAD);
  if (turn === "book") return { right: { x: c, y: 0, z: k }, up: { x: 0, y: 1, z: 0 }, face: { x: k, y: 0, z: -c } };
  if (turn === "calendar") return { right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: c, z: k }, face: { x: 0, y: k, z: -c } };
  return { right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, face: { x: 0, y: 0, z: -1 } };
}
/** How the writing reads in the mirror: "hidden", "normal", "leftright", "updown". */
export function writing(turn, film) {
  const a = cardAxes(turn);
  if (a.face.z < 0.5 && !film) return "hidden"; // the written side looks away from the mirror
  const r = imageOf(a.right), u = imageOf(a.up);
  return r.x > 0.5 ? (u.y > 0.5 ? "normal" : "updown") : u.y > 0.5 ? "leftright" : "rotated";
}
export const WORD_MAX = 9;
export const cleanWord = v => (typeof v === "string" ? [...v.normalize("NFC").replace(/[^\p{L}\p{N} !?.,]/gu, "")].slice(0, WORD_MAX).join("").trim() : "");

// ---------- job 6, first half: a hollow mirror in the sun ----------
// Centimetres. Part of a sphere with centre C on the axis; x is the distance in front of the vertex O.
export const DISH = { R: 100, rays: [-30, -25, -20, -15, -10, -6, 6, 10, 15, 20, 25, 30], pot: 4.5 };
export const POT = { min: 6, max: 110, step: 1 };
export const POT_SPOTS = { a: 12, b: 49, c: 100 };
/** A sunbeam parallel to the axis at height h, reflected exactly on the sphere. */
export function sunbeam(h) {
  const { R } = DISH;
  const at = { x: R - Math.sqrt(R * R - h * h), y: h };
  const n = { x: (R - at.x) / R, y: -h / R };
  const go = reflect({ x: -1, y: 0 }, n);
  return { at, go, cross: at.x - (at.y * go.x) / go.y }; // cross: where it meets the axis
}
/** Which of the drawn sunbeams meet the pot when it hangs at `x`. */
export const caught = x => DISH.rays.map(h => {
  const { at, go } = sunbeam(h);
  const t = (x - at.x) * go.x - at.y * go.y;
  const off = Math.hypot(at.x + go.x * t - x, at.y + go.y * t);
  return { h, at, go, t, hit: t > 0 && off <= DISH.pot, stop: t - Math.sqrt(Math.max(0, DISH.pot ** 2 - off * off)) };
});
export const caughtCount = x => caught(x).filter(r => r.hit).length;

// ---------- job 6, second half: the mirror at the bend ----------
// Metres, seen from above. Nhím drives up the lane x ≈ 0; the other lane runs to the right along y ≈ 0.
export const BEND = {
  eye: { x: -0.6, y: -6.5 }, mirror: { x: -1.55, y: 1.55 }, look: { x: 9, y: 0 }, width: 1.1, R: 4,
  lane: 2, right: 12.6, bottom: -7.4,
  walkers: [{ x: 4.6, y: 1.3 }, { x: 5.4, y: -0.9 }, { x: 6.5, y: 0.45 }, { x: 7.6, y: -1.35 }, { x: 8.6, y: 1.1 }, { x: 9.6, y: -0.2 }, { x: 10.7, y: 1.4 }, { x: 11.6, y: -1.2 }],
};
const unit2 = v => { const n = Math.hypot(v.x, v.y) || 1; return { x: v.x / n, y: v.y / n }; };
/** The lines of sight from Nhím's eye over the mirror, followed until they meet a wall. */
export function sightLines(kind, count = 61) {
  const { eye, mirror, look, width, R } = BEND;
  const a = unit2({ x: eye.x - mirror.x, y: eye.y - mirror.y }), b = unit2({ x: look.x - mirror.x, y: look.y - mirror.y });
  const n = unit2({ x: a.x + b.x, y: a.y + b.y }), t = { x: -n.y, y: n.x };
  return Array.from({ length: count }, (_, i) => {
    const u = (i / (count - 1)) * 2 - 1, k = (u * width) / 2;
    const bow = kind === "convex" ? Math.sqrt(R * R - k * k) - R : 0; // the edges lie farther back
    const at = { x: mirror.x + t.x * k + n.x * bow, y: mirror.y + t.y * k + n.y * bow };
    const nn = kind === "convex" ? unit2({ x: at.x - (mirror.x - n.x * R), y: at.y - (mirror.y - n.y * R) }) : n;
    const go = reflect(unit2({ x: at.x - eye.x, y: at.y - eye.y }), nn);
    return { u, at, go, end: untilWall(at, go) };
  });
}
/** Two lanes in the shape of an L: walls at y = 2 on top, x = −2 on the left, and the house on the inside of the bend. */
function untilWall(p, d) {
  const { lane, right, bottom } = BEND;
  let best = 60;
  const take = t => { if (t > 1e-6 && t < best) best = t; };
  if (d.y > 0) take((lane - p.y) / d.y);
  if (d.x < 0) take((-lane - p.x) / d.x);
  if (d.x > 0) take((right - p.x) / d.x);
  if (d.y < 0) {
    take((bottom - p.y) / d.y);
    const t = (-lane - p.y) / d.y; // the house wall along the lane
    if (t > 0 && p.x + d.x * t >= lane) take(t);
  }
  if (d.x > 0) { const t = (lane - p.x) / d.x; if (t > 0 && p.y + d.y * t <= -lane) take(t); }
  return { x: p.x + d.x * best, y: p.y + d.y * best };
}
const sideOf = (p, a, d) => d.x * (p.y - a.y) - d.y * (p.x - a.x);
/** Which walkers are seen in the mirror, how far across it (−1 … 1) and how much of its width they fill. */
export function walkersSeen(kind) {
  const rays = sightLines(kind, 241);
  const place = p => { // the ray that goes through p
    for (let i = 1; i < rays.length; i++) {
      const s0 = sideOf(p, rays[i - 1].at, rays[i - 1].go), s1 = sideOf(p, rays[i].at, rays[i].go);
      if (s0 * s1 > 0) continue;
      const w = s0 / (s0 - s1 || 1), r = rays[i];
      const far = Math.hypot(p.x - r.at.x, p.y - r.at.y), wall = Math.hypot(r.end.x - r.at.x, r.end.y - r.at.y);
      if ((p.x - r.at.x) * r.go.x + (p.y - r.at.y) * r.go.y > 0 && far <= wall + 0.05) return rays[i - 1].u * (1 - w) + r.u * w;
    }
    return null;
  };
  return BEND.walkers.map((p, i) => {
    const u = place(p);
    if (u === null) return { i, seen: false, u: 0, size: 0 };
    const near = rays.reduce((a, r) => (Math.abs(r.u - u) < Math.abs(a.u - u) ? r : a));
    // a walker is 0.5 m wide; measured on a sliver, so that one at the rim still gets its size
    const sliver = 0.02, edge = k => place({ x: p.x - near.go.y * sliver * k, y: p.y + near.go.x * sliver * k });
    const l = edge(-1), r = edge(1), steps = (l !== null) + (r !== null);
    return { i, seen: true, u, size: steps ? (Math.abs((r ?? u) - (l ?? u)) / (steps * sliver)) * 0.25 : 0 }; // share of the mirror's width
  });
}
export const POSTS = ["plane", "convex"];
export const seenCount = kind => walkersSeen(kind).filter(w => w.seen).length;

// ---------- the free bench: plane and spherical mirrors, paraxial (Gaussian) approximation ----------
// Lengths in cm. Sign convention: f > 0 hollow (concave) mirror, f < 0 convex mirror, plane mirror f = ∞;
// d > 0 real object in front; d′ > 0 real image (in front), d′ < 0 virtual image (behind). 1/f = 1/d + 1/d′, k = −d′/d.
export const KINDS = ["plane", "concave", "convex"];
export const FOCAL = { min: 5, max: 25, step: 1 };
export const DISTANCE = { min: 2, max: 60, step: 0.5 };
export const HEIGHT = { min: 1, max: 10, step: 0.5 };

/** Signed focal length f = R/2; Infinity for the plane mirror. */
export const focalLength = s => (s.mirrorType === "plane" ? Infinity : s.mirrorType === "convex" ? -s.focal : s.focal);

/** d′ from 1/f = 1/d + 1/d′. Infinity when the object sits on the focal point of a concave mirror. */
export function imageDistance(s) {
  const f = focalLength(s);
  if (f === Infinity) return -s.distance;
  return s.distance === f ? Infinity : (s.distance * f) / (s.distance - f);
}

/** k = −d′/d = f/(f − d). Positive: upright image. */
export function magnification(s) {
  const f = focalLength(s);
  if (f === Infinity) return 1;
  return s.distance === f ? -Infinity : f / (f - s.distance);
}

/** Signed image height A′B′ = k·AB (negative: inverted). */
export const imageHeight = s => magnification(s) * s.height;

export function describe(s) {
  const k = magnification(s);
  if (!Number.isFinite(k)) return { atInfinity: true };
  const size = Math.abs(Math.abs(k) - 1) < 1e-9 ? "equal" : Math.abs(k) > 1 ? "larger" : "smaller";
  return { atInfinity: false, real: imageDistance(s) > 0, upright: k > 0, size };
}

/**
 * Rays from the object tip (−d, h). Mirror vertex at x = 0, object on the side x < 0,
 * so a point at distance d′ in front of the mirror is at x = −d′ (a virtual image has x > 0).
 * Each ray is { y, slope }: the height where it meets the mirror and the line y + slope·x it
 * follows after reflection (x < 0 is the real reflected ray, x > 0 its extension behind the mirror).
 * Spherical mirror:
 *  1. parallel to the axis, reflected through (or away from) the focus F(−f, 0)
 *  2. to the vertex O, reflected symmetrically about the axis
 *  3. through (or towards) F, reflected parallel to the axis; missing when the object is on F
 * Plane mirror: three rays obeying the law of reflection, meeting the mirror at heights h, 0 and h/2.
 */
export function principalRays(s) {
  const f = focalLength(s);
  const { distance: d, height: h } = s;
  if (f === Infinity) return [h, 0, h / 2].map(y => ({ y, slope: (h - y) / d }));
  const rays = [
    { y: h, slope: h / f },
    { y: 0, slope: h / d },
  ];
  if (d !== f) rays.push({ y: (h * f) / (f - d), slope: 0 });
  return rays;
}

export function describeText(s) {
  const d = describe(s);
  if (d.atInfinity) return "Vật ở đúng tiêu điểm F: các tia phản xạ song song nên không gặp nhau, không có ảnh ở khoảng cách hữu hạn.";
  const size = { larger: "lớn hơn vật", smaller: "nhỏ hơn vật", equal: "bằng vật" }[d.size];
  return `Ảnh ${d.real ? "thật" : "ảo"}, ${d.upright ? "cùng chiều" : "ngược chiều"}, ${size}. ${d.real ? "Ảnh ở trước gương, hứng được trên màn chắn." : "Ảnh ở sau gương, không hứng được trên màn chắn."}`;
}

// ---------- the jobs ----------
export const JOBS = {
  beam: {
    n: 1, title: "Rọi trúng sao",
    parts: [
      { ask: "Bật đèn rọi xuống gương phẳng thì tia phản xạ đi tới ngôi sao nào?", options: ["Sao A", "Sao B", "Sao C"], right: "b", open: ["lamp"], set: {} },
      { ask: "Quay gương đi 10° thì tia phản xạ quay đi bao nhiêu độ?", options: ["5°", "10°", "20°"], right: "c", open: ["tilt", "starNo"], set: { lamp: true } },
      { ask: "Thay gương bằng tờ giấy trắng thì các tia phản xạ thế nào?", options: ["Vẫn song song, như ở gương", "Toả ra nhiều hướng", "Không có tia nào phản xạ"], right: "b", open: ["surface"], set: { lamp: true } },
    ],
  },
  ghost: {
    n: 2, title: "Ngọn nến ma",
    parts: [
      { ask: "Nến 1 cháy trước tấm kính. Ảnh của nó mà Nhím thấy nằm ở đâu?", options: ["Ngay trên mặt kính", "Sau kính, gần kính hơn nến 1", "Sau kính, cách kính bằng nến 1"], right: "c", open: ["c2x", "c2z", "d1", "eye"], set: {} },
      { ask: "Nến 1 đã lùi ra xa kính, ảnh của nó trông bé đi. Thật ra ảnh cao bao nhiêu?", options: ["Thấp hơn nến 1", "Cao bằng nến 1", "Cao hơn nến 1"], right: "b", open: ["c2h", "c2x", "c2z", "d1", "eye"], set: { d1: 24, c2h: 10 } },
      { ask: "Đặt tờ giấy trắng đúng chỗ của ảnh, rồi nhìn thẳng vào giấy, không qua kính. Trên giấy có gì?", options: ["Một ngọn nến đang cháy", "Một ngọn nến lộn ngược", "Không có gì"], right: "c", open: ["c2x", "c2z", "eye"], set: { d1: 16, c2x: 14, c2z: 24 } },
    ],
  },
  seek: {
    n: 3, title: "Trốn tìm qua gương",
    parts: [
      { ask: "Vịt trốn sau bình phong. Nhím phải nhìn vào chỗ nào trên gương thì thấy Vịt?", options: ["Chỗ A", "Chỗ B", "Chỗ C"], right: "a", open: ["m1", "duckNo"], set: {} },
      { ask: "Thỏ đứng chỗ khác, cũng nhìn vào gương. Thỏ thấy ảnh của Vịt ở đâu?", options: ["Ở chỗ khác, vì Thỏ đứng chỗ khác", "Đúng chỗ Nhím thấy", "Trên mặt gương, trước mặt Thỏ"], right: "b", open: ["m2", "m1", "duckNo"], set: { m1: 2.8, m2: 0.7 } },
    ],
  },
  tall: {
    n: 4, title: "Gương soi cả người",
    parts: [
      { ask: "Soi gương này, Nhím không thấy chân mình. Nếu lùi ra xa gương thì sao?", options: ["Thấy thêm, tới cả bàn chân", "Vẫn chỉ thấy chừng ấy", "Thấy ít đi"], right: "b", open: ["stand"], set: { bottom: 70, top: 112, stand: 70 } },
      { ask: "Nhím cao 120 cm. Muốn thấy cả người thì gương phải cao ít nhất bao nhiêu?", options: ["120 cm, bằng cả người", "60 cm, bằng nửa người", "40 cm, bằng một phần ba người"], right: "b", open: ["top", "bottom", "stand", "friend"], set: { bottom: 20, top: 130, stand: 100 } },
    ],
  },
  swap: {
    n: 5, title: "Gương đổi bên nào?",
    parts: [
      { ask: "Mũi tên đồ chơi đứng trước gương. Khi mũi tên chỉ hướng nào thì ảnh của nó chỉ ngược lại?", options: ["Chỉ lên trên", "Chỉ sang cửa sổ", "Chỉ vào gương"], right: "c", open: ["dir"], set: {} },
      { ask: "Lật tấm bìa kiểu lật lịch treo tường (dưới lên trên) cho mặt chữ hướng vào gương. Trong gương, chữ trông thế nào?", options: ["Ngược trái phải", "Lộn trên xuống dưới", "Đọc được bình thường"], right: "b", open: ["turn", "film"], set: {} },
    ],
  },
  curved: {
    n: 6, title: "Gương cong", extra: true,
    parts: [
      { ask: "Gương cầu lõm hứng nắng. Treo nồi ngô ở A, B hay C thì nồi nhận được nhiều nắng phản xạ nhất?", options: ["Chỗ A, sát gương", "Chỗ B, lưng chừng", "Chỗ C, đúng tâm mặt cầu"], right: "b", open: ["pot"], set: {} },
      { ask: "Khúc cua khuất tầm nhìn. Hai gương rộng như nhau, gương nào cho Nhím thấy nhiều bạn trong ngõ hơn?", options: ["Gương phẳng", "Gương cầu lồi", "Hai gương như nhau"], right: "b", open: ["post"], set: {} },
    ],
  },
  free: { n: 0, title: "Bàn dựng ảnh", extra: true, parts: [{ ask: "", options: [], right: "", open: ["mirrorType", "focal", "distance", "height"], set: {} }] },
};
export const JOB_IDS = Object.keys(JOBS).filter(id => id !== "free");
const GUESSES = ["none", "a", "b", "c"];
const COMMON = {
  lamp: false, tilt: 0, starNo: 1, surface: "mirror",
  d1: 12, c2x: 12, c2z: 26, c2h: 14, eye: 10,
  m1: 4.2, m2: 0.7, duckNo: 1,
  friend: "nhim", bottom: 70, top: 112, stand: 70,
  dir: "up", turn: "front", film: false,
  pot: 78, post: "plane",
  mirrorType: "concave", focal: 15, distance: 40, height: 5,
};
export const initialState = () => ({ job: "beam", part: 0, guess: "none", ...COMMON, ...JOBS.beam.parts[0].set, word: "LỚP 7", done: "" });

const has = (table, key) => typeof key === "string" && Object.hasOwn(table, key);
const jobOf = s => (has(JOBS, s.job) ? JOBS[s.job] : JOBS.free);
export const partOf = s => jobOf(s).parts[s.part] ?? jobOf(s).parts[0];
export const snap = (v, { min, max, step }) => clamp(Number((min + Math.round(((Number.isFinite(v) ? v : min) - min) / step) * step).toFixed(4)), min, max);

export function startJob(s, id, part = 0) {
  s.job = has(JOBS, id) ? id : "free";
  s.part = jobOf(s).parts[part] ? part : 0;
  Object.assign(s, COMMON, partOf(s).set, { guess: "none" });
  return s;
}
export const locked = s => s.job !== "free" && s.guess === "none";
export const canChange = (s, key) => partOf(s).open.includes(key) && !locked(s);

/** Take an answer. Where the answer is a place, the stage is set up exactly that way, to be tried out. */
export function choose(s, letter) {
  if (!GUESSES.includes(letter) || s.job === "free") return;
  s.guess = letter;
  if (letter === "none") return;
  if (s.job === "seek" && s.part === 0) s.m1 = SEEK_MARKS(s)[letter];
  if (s.job === "curved" && s.part === 0) s.pot = POT_SPOTS[letter];
}
/** The three places offered in job 3: the right one, half-way between the two, straight in front of Nhím. */
export const SEEK_MARKS = s => { const d = duckOf(s), n = LOOKERS.nhim; return { a: snap(rightSpot(d, n), SPOT), b: snap((d.x + n.x) / 2, SPOT), c: n.x }; };

/** Dropping something close to a perfect fit makes it fit. Called when the learner lets go, never while moving. */
export function settle(s, key) {
  if (["c2x", "c2z"].includes(key)) {
    const { dx, dz } = offImage(s), reach = s.part === 2 ? 3 : MAGNET;
    if (Math.abs(dx) <= reach && Math.abs(dz) <= reach) { s.c2x = FLAME.x; s.c2z = s.d1; }
  }
  if (key === "m1" || key === "m2") {
    const best = rightSpot(duckOf(s), LOOKERS[key === "m1" ? "nhim" : "tho"]);
    if (Math.abs(s[key] - best) <= 0.075) s[key] = Number(best.toFixed(4));
  }
  if (key === "top" || key === "bottom") {
    const { low, high } = sight(friendOf(s), s.bottom, s.top);
    if (key === "bottom" && Math.abs(s.bottom - low) <= 2 && s.top - low >= EDGE.gap) s.bottom = low;
    if (key === "top" && Math.abs(s.top - high) <= 2 && high - s.bottom >= EDGE.gap) s.top = high;
  }
}
/** Move one edge of the mirror in job 4; it stays at least 10 cm tall. */
export function setEdge(s, key, v) {
  const n = snap(v, EDGE);
  s[key] = key === "top" ? Math.max(n, s.bottom + EDGE.gap) : Math.min(n, s.top - EDGE.gap);
  s[key] = clamp(s[key], EDGE.min, EDGE.max);
}
/** Slide the whole mirror up or down without changing its size. */
export function hangAt(s, bottom) {
  const size = s.top - s.bottom, b = clamp(Math.round(bottom), EDGE.min, EDGE.max - size);
  s.bottom = b; s.top = b + size;
}

/** What the learner has tried since the guess; kept by the view, never saved. */
export const freshTries = s => ({ dirs: [], turns: [], near: s.stand, far: s.stand });
export function note(s, tries) {
  if (s.job === "swap" && s.part === 0 && !tries.dirs.includes(DIRS[s.dir].axis)) tries.dirs.push(DIRS[s.dir].axis);
  if (s.job === "swap" && s.part === 1 && !s.film && s.turn !== "front" && !tries.turns.includes(s.turn)) tries.turns.push(s.turn);
  if (s.job === "tall") { tries.near = Math.min(tries.near, s.stand); tries.far = Math.max(tries.far, s.stand); }
  return tries;
}

// ---------- what happened, and why ----------
const yes = (text, more) => ({ met: true, decides: true, text, ...more });
const no = (text, more) => ({ met: false, decides: false, text, ...more });

/** Judge what is on the stage now. met: the job is solved; decides: the guess can be compared with what was seen. */
export function outcome(s, tries = freshTries(s)) {
  if (locked(s)) return no("");
  const run = JUDGE[`${s.job}${s.part}`];
  return run ? run(s, tries) : no("");
}

const JUDGE = {
  beam0(s) {
    if (!s.lamp) return no("Đèn còn tắt. Bật đèn lên để xem tia phản xạ đi đâu.");
    const { i, r } = beam(s.tilt);
    const why = s.guess === "a" ? " Tia sáng chỉ bật thẳng lên khi nó rọi vuông góc với gương." : s.guess === "c" ? ` Số ${90 - r}° là góc giữa tia sáng và mặt gương, còn góc tới và góc phản xạ thì đo từ pháp tuyến.` : "";
    return yes(`Tia phản xạ trúng sao B. Góc tới i = ${i}°, góc phản xạ i′ = ${r}°: bằng nhau, đo từ pháp tuyến.${why}`);
  },
  beam1(s) {
    const { out } = beam(s.tilt), star = starOf(s), t = Math.abs(s.tilt);
    const way = v => (v > 0 ? "theo chiều kim đồng hồ" : "ngược chiều kim đồng hồ");
    if (hits(s)) return yes(`Trúng sao! Gương quay ${t}°, tia phản xạ quay ${2 * t}°: gấp đôi. Góc tới ${s.tilt > 0 ? "tăng" : "giảm"} ${t}° thì góc phản xạ cũng ${s.tilt > 0 ? "tăng" : "giảm"} ${t}°.`);
    const left = star - out;
    if (!s.tilt) return no(`Gương đang nằm ngang. Sao vàng còn cách tia phản xạ ${Math.abs(left)}°. Kéo tay cầm để quay gương ${way(left)}.`);
    return no(`Gương quay ${t}°, tia phản xạ quay ${2 * t}°. Sao vàng còn cách tia ${Math.abs(left)}°: quay gương thêm bao nhiêu, ${way(left)}?`);
  },
  beam2(s) {
    if (s.surface !== "paper") return no("Đang là mặt gương nhẵn: các tia tới song song thì các tia phản xạ cũng song song. Đặt tờ giấy lên thay gương xem sao.");
    return yes("Mặt giấy gồ ghề. Mỗi tia vẫn có i′ = i, nhưng pháp tuyến mỗi chỗ một hướng nên các tia toả ra: đó là phản xạ khuếch tán. Vì thế soi vào giấy không thấy ảnh.");
  },
  ghost0(s) { return search(s); },
  ghost1(s) {
    const r = search(s);
    if (!r.met) return r;
    if (s.c2h < FLAME.h) return no(`Nến 2 đứng đúng chỗ, nhưng cao ${s.c2h} cm thì còn thấp: ngọn lửa của ảnh lơ lửng phía trên bấc. Đổi cây nến khác.`);
    if (s.c2h > FLAME.h) return no(`Nến 2 đứng đúng chỗ, nhưng cao ${s.c2h} cm thì thừa: ngọn lửa của ảnh nằm lọt trong thân nến. Đổi cây nến khác.`);
    return yes(`Nến 2 cao ${s.c2h} cm khớp với ảnh từ chân tới bấc: ảnh cao bằng nến 1. Ảnh trông bé vì ở xa mắt hơn nến 1, chứ không hề thấp đi.`);
  },
  ghost2(s) {
    if (!onImage(s)) return no(`Giấy cách kính ${s.c2z} cm, nến 1 cách kính ${s.d1} cm. Đưa giấy tới đúng chỗ của ảnh trước đã.`);
    if (!seesPaperDirectly(s)) return no("Giấy đã đúng chỗ của ảnh. Nhìn qua kính thì ngọn lửa như nằm trên giấy. Giờ kéo Nhím vòng sang phải, tới khi nhìn thẳng vào giấy mà không qua kính.");
    return yes("Giấy trắng trơn! Không có ánh sáng nào đi từ chỗ của ảnh ra: ánh sáng vào mắt Nhím là từ kính hắt lại. Ảnh không hứng được trên màn chắn như thế gọi là ảnh ảo.");
  },
  seek0(s) {
    const r = bounce(duckOf(s), s.m1, LOOKERS.nhim);
    if (!r.hit) return no(missed(r, "Nhím"), { decides: s.guess !== "a" });
    return yes(`Trúng mắt Nhím! Nhím thấy Vịt như ở sau gương, trên đường kéo dài của tia phản xạ (nét đứt). Ảnh cách gương ${nice(duckOf(s).y)} m, bằng Vịt.`);
  },
  seek1(s) {
    const d = duckOf(s), a = bounce(d, s.m1, LOOKERS.nhim), b = bounce(d, s.m2, LOOKERS.tho);
    if (!b.hit) return no(missed(b, "Thỏ"));
    if (!a.hit) return no(`Thỏ thấy Vịt rồi. ${missed(a, "Nhím")}`);
    return yes(`Hai đường kéo dài gặp nhau ở một điểm. Nhím và Thỏ thấy ảnh Vịt ở cùng một chỗ: sau gương ${nice(d.y)} m, đối xứng với Vịt qua gương.`);
  },
  tall0(s, t) {
    const f = friendOf(s), v = sight(f, s.bottom, s.top), walked = t.far - t.near;
    if (!walked) return no(`Kéo ${f.name} lại gần rồi lùi thật xa. Đường tô vàng trên người là phần thấy được trong gương.`);
    if (walked < MOVED) return no(`Mới đi ${walked} cm mà vẫn thấy từ ${nice(v.from)} cm trở lên. Lùi hẳn ra xa xem sao.`);
    return yes(`Cách gương ${t.near} cm hay ${t.far} cm, ${f.name} vẫn chỉ thấy mình từ ${nice(v.from)} cm trở lên. Tia từ chân tới mắt luôn chạm tường ở độ cao ${nice(v.low)} cm, dưới mép gương.`);
  },
  tall1(s) {
    const f = friendOf(s), v = sight(f, s.bottom, s.top), L = s.top - s.bottom;
    if (v.seen <= 0) return no(`Gương treo lệch hẳn: ${f.name} chẳng thấy phần nào của mình. Tia từ chân chạm tường ở ${nice(v.low)} cm, tia từ đỉnh đầu ở ${nice(v.high)} cm.`);
    if (!v.whole) {
      const feet = v.from > 0, head = v.to < f.H;
      return no(`${feet && head ? `Khuất cả chân lẫn đầu, chỉ thấy từ ${nice(v.from)} tới ${nice(v.to)} cm` : feet ? `Còn khuất phần chân, dưới ${nice(v.from)} cm` : `Còn khuất phần đầu, trên ${nice(v.to)} cm`}. Gương phải tới được chỗ tia từ ${feet ? "chân" : "đỉnh đầu"} chạm tường.`);
    }
    if (L > v.sizeNeeded) return no(`Thấy cả người rồi. Nhưng gương cao ${nice(L)} cm vẫn thừa: phần gạch chéo không có tia nào từ ${f.name} đi qua để tới mắt. Cắt bớt đi.`);
    return yes(`Gương cao ${nice(L)} cm, đúng bằng nửa người (${f.H} cm). Mép dưới ở ${nice(s.bottom)} cm, bằng nửa độ cao của mắt. Lại gần hay lùi xa vẫn thấy cả người!`);
  },
  swap0(s, t) {
    const d = DIRS[s.dir], flips = turnsRound(s.dir);
    const now = flips ? `Mũi tên chỉ ${d.name} thì ảnh chỉ ngược lại!` : `Mũi tên chỉ ${d.name}, ảnh cũng chỉ ${d.name}.`;
    const left = [["y", "lên trên"], ["x", "sang cửa sổ"], ["z", "vào gương"]].filter(([a]) => !t.dirs.includes(a)).map(([, n]) => n);
    if (left.length) return no(`${now} Kéo đầu mũi tên, thử thêm hướng ${left.join(" và ")}.`);
    return yes("Chỉ hướng “vào gương” là bị đảo. Gương không đổi trên với dưới, cũng không đổi bên cửa sổ với bên cửa ra vào: gương đổi trước với sau.");
  },
  swap1(s, t) {
    const how = writing(s.turn, s.film);
    if (s.film) return no(how === "normal" ? "Bìa trong suốt, không cần lật: gương cho thấy chữ đọc được bình thường. Gương không đổi trái phải!" : `Bìa trong suốt đã lật: chính em cũng thấy chữ ${how === "updown" ? "lộn trên xuống dưới" : "ngược trái phải"}, và gương cho thấy y như thế.`);
    const both = t.turns.length === 2, seen = t.turns.includes("calendar");
    if (s.turn === "front" && !both) return no("Mặt chữ đang hướng về phía em nên gương chỉ thấy mặt sau. Kéo lên để lật kiểu lật lịch, kéo ngang để lật kiểu mở sách.");
    const now = s.turn === "calendar" ? "Lật kiểu lật lịch thì chữ trong gương lộn trên xuống dưới." : s.turn === "book" ? "Lật kiểu mở sách thì chữ trong gương ngược trái phải." : "";
    if (!both) return { met: false, decides: seen, text: `${now} Giờ lật kiểu ${seen ? "mở sách (kéo ngang)" : "lật lịch (kéo lên)"} mà so sánh.` };
    return yes(`${now ? `${now} ` : ""}Lật chiều nào thì chữ ngược chiều ấy: tay em lật tấm bìa, gương không đổi trái phải. Chữ ở đầu xe cứu thương hay được in ngược sẵn để đọc qua gương chiếu hậu.`);
  },
  curved0(s) {
    const n = caughtCount(s.pot), all = DISH.rays.length;
    if (n >= 10) return yes(`${n} trên ${all} tia trúng nồi! Gương cầu lõm gom các tia sáng song song về gần một điểm F, lưng chừng giữa gương và tâm mặt cầu. Bếp Mặt Trời dùng cách này.`);
    return no(`${n ? "Mới có " : ""}${n} trên ${all} tia phản xạ trúng nồi. Các tia chụm lại ở ${s.pot > DISH.R / 2 ? "gần gương hơn" : "xa gương hơn"}: kéo nồi tới đó.`, { decides: s.guess !== "b" });
  },
  curved1(s) {
    const flat = seenCount("plane"), round = seenCount("convex"), all = BEND.walkers.length;
    if (s.post === "plane") return no(`Qua gương phẳng, Nhím thấy ${flat} trên ${all} bạn trong ngõ. Thay gương cầu lồi vào cột rồi so sánh.`);
    return yes(`Gương cầu lồi cho thấy ${round} bạn, gương phẳng rộng bằng thế chỉ ${flat} bạn. Vùng nhìn rộng hơn, nhưng ảnh nhỏ hơn. Vì thế nó được đặt ở khúc cua và trong cửa hàng.`);
  },
};

function search(s) {
  const { dx, dz } = offImage(s);
  if (!dx && !dz) return yes(`Nến 2 trùng với ảnh, trông như cũng đang cháy! Nến 1 cách kính ${s.d1} cm, chỗ của ảnh cũng cách kính ${s.c2z} cm. Dịch đầu sang bên, hai thứ vẫn trùng nhau.`);
  if (dz && linedUp(s)) return no(`Từ chỗ này trông như thẳng hàng, nhưng nến 2 còn ${dz < 0 ? "gần" : "xa"} kính quá (${s.c2z} cm). Kéo Nhím sang bên mà xem: ảnh và nến 2 tách nhau ra.`);
  if (!dz) return no(`Nến 2 cách kính ${s.c2z} cm là vừa, nhưng còn lệch sang ${dx > 0 ? "phải" : "trái"}.`);
  return no(`Nến 2 cách kính ${s.c2z} cm: còn ${dz < 0 ? "gần" : "xa"} kính quá, chưa trùng với ảnh. ${dz < 0 ? "Ảnh ở sâu hơn phía sau kính." : "Ảnh ở gần kính hơn."}`);
}
function missed(r, name) {
  if (r.wallIn) return `Ánh sáng từ Vịt bị bình phong chắn, không tới được chỗ này của gương.`;
  if (r.wallOut && r.wallOut.y < LOOKERS[name === "Thỏ" ? "tho" : "nhim"].y) return `Ánh sáng từ Vịt tới chỗ này thì phản xạ vào bình phong. Dời chỗ nhìn sang ${r.miss > 0 ? "trái" : "phải"}.`;
  return `Ánh sáng từ Vịt tới chỗ này thì phản xạ lệch sang ${r.miss > 0 ? "phải" : "trái"} ${name}. Dời chỗ nhìn sang ${r.miss > 0 ? "trái" : "phải"}.`;
}

// ---------- state from outside ----------
export const doneList = s => (typeof s.done === "string" ? s.done.split(" ").filter(Boolean) : []);
const ALL_PARTS = JOB_IDS.flatMap(id => JOBS[id].parts.map((_, i) => `${id}${i}`));
export const jobDone = (s, id) => JOBS[id].parts.every((_, i) => doneList(s).includes(`${id}${i}`));
/** Remember a solved question; true when that finishes the whole job for the first time. */
export function markDone(s) {
  const key = `${s.job}${s.part}`, list = doneList(s);
  if (!ALL_PARTS.includes(key) || list.includes(key)) return false;
  s.done = ALL_PARTS.filter(k => k === key || list.includes(k)).join(" ");
  return jobDone(s, s.job);
}

const NUMBERS = { tilt: TILT, d1: FRONT, c2x: SIDE, c2z: BACK, eye: EYE, stand: STAND, pot: POT, focal: FOCAL, distance: DISTANCE, height: HEIGHT, starNo: { min: 1, max: STARS.length, step: 1 }, duckNo: { min: 1, max: DUCKS.length, step: 1 } };
const CHOICES = { surface: ["mirror", "paper"], c2h: HEIGHTS, friend: Object.keys(FRIENDS), dir: Object.keys(DIRS), turn: TURNS, post: POSTS, mirrorType: KINDS };

/** Only what a learner could have reached: known job and question, and only the things that question lets one change. */
export function sanitize(incoming, base = initialState()) {
  const src = incoming && typeof incoming === "object" ? incoming : {};
  const out = { ...base };
  const word = cleanWord(src.word);
  if (word) out.word = word;
  if (typeof src.done === "string") { const list = src.done.split(" "); out.done = ALL_PARTS.filter(k => list.includes(k)).join(" "); }
  startJob(out, has(JOBS, src.job) ? src.job : "beam", src.part === 1 || src.part === 2 ? src.part : 0);
  if (GUESSES.includes(src.guess)) choose(out, src.guess);
  if (locked(out)) return out;
  for (const [key, range] of Object.entries(NUMBERS)) if (canChange(out, key) && Number.isFinite(src[key])) out[key] = snap(src[key], range);
  for (const [key, list] of Object.entries(CHOICES)) if (canChange(out, key) && list.includes(src[key])) out[key] = src[key];
  for (const key of ["lamp", "film"]) if (canChange(out, key) && typeof src[key] === "boolean") out[key] = src[key];
  for (const key of ["m1", "m2"]) if (canChange(out, key) && Number.isFinite(src[key])) out[key] = clamp(Number(src[key].toFixed(4)), SPOT.min, SPOT.max);
  if (canChange(out, "top") && Number.isFinite(src.top) && Number.isFinite(src.bottom)) {
    const edge = v => clamp(Math.round(v), EDGE.min, EDGE.max);
    const [b, t] = [edge(src.bottom), edge(src.top)];
    if (t - b >= EDGE.gap) { out.bottom = b; out.top = t; }
  }
  return out;
}
