// Refraction at a flat water surface, as five small jobs in a pond at night plus a free lab.
// All angles are in degrees and measured from the normal. World lengths are metres, x to the right,
// y up, the water surface is y = 0.
//
// Worth knowing before changing the fish mission: light is reversible. A lamp held at the eye and
// aimed straight at the IMAGE of the fish does hit the real fish, because the beam bends exactly
// like the light that came from the fish. Only something that travels straight (the net on its pole)
// misses when it is aimed at the image.

const rad = deg => (deg * Math.PI) / 180;
const deg = r => (r * 180) / Math.PI;

export const AIR = 1;
export const WATER = 1.33;
export const MEDIA = [
  { value: "air", label: "Không khí", n: 1 },
  { value: "ice", label: "Nước đá", n: 1.31 },
  { value: "water", label: "Nước", n: 1.33 },
  { value: "oil", label: "Dầu ăn", n: 1.47 },
  { value: "glass", label: "Thủy tinh", n: 1.5 },
  { value: "diamond", label: "Kim cương", n: 2.42 },
];
/** Bottles the mystery liquid may have come from. */
export const LIQUIDS = [
  { value: "ethanol", label: "Cồn", n: 1.36 },
  { value: "brine", label: "Nước muối bão hòa", short: "Nước muối", n: 1.38 },
  { value: "syrup", label: "Nước đường đậm đặc", short: "Nước đường", n: 1.42 },
  { value: "oil", label: "Dầu ăn", n: 1.47 },
  { value: "cinnamon", label: "Tinh dầu quế", short: "Dầu quế", n: 1.6 },
];
export const MYSTERIES = ["oil", "ethanol", "cinnamon", "syrup", "brine"]; // in the order they are handed out

/** Preset whose index matches n, or "custom". */
export const mediumOf = n => MEDIA.find(m => Math.abs(m.n - n) < 1e-9)?.value ?? "custom";
export const mediumName = n => MEDIA.find(m => Math.abs(m.n - n) < 1e-9)?.label ?? "Chất tự chọn";

// ---------- the law ----------
/** Law of reflection. */
export const reflectionAngle = i => i;

/** Snell: n1·sin i = n2·sin r. Returns r in degrees, or null on total internal reflection. */
export function refractionAngle(n1, n2, i) {
  const sinR = (n1 * Math.sin(rad(i))) / n2;
  if (sinR > 1 + 1e-12) return null;
  return deg(Math.asin(Math.min(sinR, 1)));
}

/** Critical angle asin(n2/n1) in degrees; null when n1 <= n2 (no total internal reflection). */
export const criticalAngle = (n1, n2) => (n1 > n2 ? deg(Math.asin(n2 / n1)) : null);

/** Fraction of unpolarised light that is reflected (Fresnel). 1 on total internal reflection. */
export function reflectance(n1, n2, i) {
  const r = refractionAngle(n1, n2, i);
  if (r === null) return 1;
  const ci = Math.cos(rad(i));
  const ct = Math.cos(rad(r));
  const rs = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct);
  const rp = (n1 * ct - n2 * ci) / (n1 * ct + n2 * ci);
  return (rs * rs + rp * rp) / 2;
}

/** Everything about one ray at one boundary. */
export function bend(n1, n2, i) {
  const r = refractionAngle(n1, n2, i);
  return { n1, n2, i, r, critical: criticalAngle(n1, n2), reflected: reflectance(n1, n2, i), total: r === null };
}

// ---------- the pond ----------
export const TORCH = { x: 0.12, y: 1.08 }; // the hand that holds the torch
export const EYE = { x: -0.28, y: 1.42 }; // Na's eyes, and the lamp on her forehead
export const BED = 1.9; // m, usual depth of the pond
export const CHEST = { w: 0.42, h: 0.3 };
export const CHESTS = [2.8, 2.2, 3.5, 2.5]; // m, where the chests lie
export const FISH = [{ x: 2.3, y: -1.35 }, { x: 1.75, y: -1.5 }, { x: 2.9, y: -1.2 }, { x: 2.05, y: -1.1 }];
export const NET = 0.16; // m, radius of the hoop
export const CATCH = 0.21; // m, how near the middle of the hoop must pass to scoop the fish up
const GRAZE = 0.3; // m, up to here the hoop still brushes against it
export const LAMP_SPOT = 0.12; // m, how near the beam must pass to light the fish up
export const DIVER = { x: 0.55, y: -0.95 }; // the diver's torch
export const PEARL = { x: 3.75, y: -1.34, reach: 0.17 }; // reach: size of the shell that holds it
// what stands in the way in the diver's scene: a pillar, the overhang that hides the pearl, and its ledge
export const ROCKS = [
  [[2.28, -2.3], [2.24, -1.3], [2.3, -0.86], [2.38, -0.72], [2.54, -0.74], [2.62, -0.95], [2.68, -1.5], [2.74, -2.3]],
  [[3.2, -0.72], [3.42, -0.55], [4.6, -0.42], [4.6, -1.1], [3.95, -1.06], [3.6, -0.94], [3.3, -0.86]],
  [[3.42, -1.92], [3.5, -1.62], [3.64, -1.51], [3.95, -1.51], [4.06, -1.64], [4.12, -1.92]],
];
export const FIBRE = { from: { x: 0.3, y: 0.85 }, to: { x: 3.35, y: -1.42 }, half: 0.09, rock: { x: 1.9, y: -1.3, r: 0.86 }, enough: 0.9 };
export const CORES = { glass: { label: "Thủy tinh", n: 1.5 }, diamond: { label: "Kim cương", n: 2.42 }, ice: { label: "Nước đá", n: 1.31 } };

export const RANGE = {
  aimChest: { min: 0, max: 72, step: 0.5 },
  depth: { min: 1.6, max: 2, step: 0.1 },
  aimFish: { min: 15, max: 72, step: 0.5 },
  aimDive: { min: 0, max: 72, step: 0.5 },
  angle: { min: 0, max: 89, step: 0.5 },
  n1: { min: 1, max: 2.5, step: 0.01 },
  n2: { min: 1, max: 2.5, step: 0.01 },
  aimFibre: { min: -70, max: 70, step: 1 },
  bendX: { min: 1.2, max: 3, step: 0.05 },
  bendY: { min: -1.1, max: 0.9, step: 0.05 },
};

export const MISSIONS = {
  chest: { label: "1. Rọi trúng rương báu", short: "Rương báu" },
  fish: { label: "2. Vợt con cá nằm sai chỗ", short: "Vợt cá" },
  liquid: { label: "3. Gọi tên chất lỏng bí ẩn", short: "Chất lỏng bí ẩn" },
  diver: { label: "4. Biến mặt nước thành gương", short: "Gương nước" },
  fibre: { label: "5. Dẫn ánh sáng tới rùa con", short: "Sợi quang" },
  none: { label: "Tự do: bàn đo khúc xạ", short: "Tự do" },
};
export const MISSION_IDS = Object.keys(MISSIONS).filter(id => id !== "none");
/** What the learner may guess before seeing; the first of each list is what most people expect. */
export const GUESSES = { guess: ["straight", "toward", "away"], guessDive: ["always", "vanish"] };
export const TRUE_GUESS = { guess: "toward", guessDive: "vanish" };

export const within = (v, { min, max, step }) => {
  const n = Number.isFinite(v) ? v : min;
  return Number(Math.min(max, Math.max(min, min + Math.round((n - min) / step) * step)).toFixed(4));
};
const pick = (list, no) => list[within(no, { min: 1, max: list.length, step: 1 }) - 1];

/** Tilt of the torch that points straight at the middle of the chest. */
export const straightAtChest = s =>
  deg(Math.atan2(pick(CHESTS, s.chestNo) - TORCH.x, TORCH.y + within(s.depth, RANGE.depth) - CHEST.h / 2));

export const initialState = () => {
  const s = {
    mission: "chest",
    guess: "none",
    // 1: the chest
    aimChest: 0,
    chestNo: 1,
    depth: BED,
    // 2: the fish
    aimFish: 0,
    fishNo: 1,
    tool: "net", // "net" goes straight, "lamp" bends
    struck: false, // the net (or the lamp) has been used at the present aim
    // 3 and free: the lab
    angle: 45, // angle of incidence, degrees
    n1: 1, // refractive index of the medium the ray comes from
    n2: 1.33, // refractive index of the medium it enters
    medium1: "air",
    medium2: "water",
    below: false, // the torch is under the surface
    liquidNo: 1,
    liquidAnswer: "none",
    liquidSolved: false,
    measured: [], // angles of incidence written down; negative = taken from below
    // 4: the diver
    aimDive: 25,
    guessDive: "none",
    // 5: the glass fibre
    aimFibre: 55,
    bendX: 2,
    bendY: -0.35,
    core: "glass",
  };
  s.aimChest = within(straightAtChest(s), RANGE.aimChest);
  s.aimFish = within(sightLine(s).air, RANGE.aimFish);
  return s;
};

// ---------- 1: the chest ----------
/** Where the beam enters the water, where it lands, and by how much it misses the chest (m, < 0 = short). */
export function chestShot(s) {
  const i = within(s.aimChest, RANGE.aimChest);
  const depth = within(s.depth, RANGE.depth);
  const chest = pick(CHESTS, s.chestNo);
  const b = bend(AIR, WATER, i);
  const entry = TORCH.x + TORCH.y * Math.tan(rad(i));
  const along = (y, angle) => entry + y * Math.tan(rad(angle));
  const [top, floor] = [along(depth - CHEST.h, b.r), along(depth, b.r)];
  const [left, right] = [chest - CHEST.w / 2, chest + CHEST.w / 2];
  const miss = floor < left ? floor - left : top > right ? top - right : 0;
  // the beam ends on whatever it meets first: the chest's front or lid, or the sand
  let end = { x: floor, y: -depth };
  if (miss === 0) end = top >= left ? { x: top, y: CHEST.h - depth } : { x: left, y: -(left - entry) / Math.tan(rad(b.r)) };
  const straight = along(depth, i); // where it would land if it did not bend
  const straightHits = along(depth, i) >= left && along(depth - CHEST.h, i) <= right;
  return { ...b, depth, chest, entry, floor, end, miss, hit: miss === 0, straight, straightHits };
}

// ---------- 2: the fish ----------
/**
 * The ray that really travels from an object under water to an eye in the air: it crosses the surface
 * at x, with angles `water` (the angle of incidence, for the light goes up) and `air` (the angle of
 * refraction), n·sin(water) = sin(air). Found by bisection.
 *
 * The image: both eyes are held level, side by side, so the two lines of sight meet on the vertical
 * line through the object (by symmetry around that line, and at every slant). Hence
 *   image depth = depth · tan(water) / tan(air),   and only when looking straight down is it depth / n.
 */
export function seen(eye, object, n = WATER) {
  const [reach, h, d] = [Math.abs(object.x - eye.x), eye.y, -object.y];
  let [lo, hi] = [0, 90];
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (h * Math.tan(rad(mid)) + d * Math.tan(rad(refractionAngle(AIR, n, mid))) > reach) hi = mid;
    else lo = mid;
  }
  const air = (lo + hi) / 2;
  const water = refractionAngle(AIR, n, air);
  const ratio = air < 1e-4 ? 1 / n : Math.tan(rad(water)) / Math.tan(rad(air));
  return { air, water, x: eye.x + Math.sign(object.x - eye.x) * h * Math.tan(rad(air)), image: { x: object.x, y: -d * ratio }, depth: d, seenDepth: d * ratio };
}
export const fishAt = s => pick(FISH, s.fishNo);
export function sightLine(s) {
  return seen(EYE, fishAt(s));
}

/** The net or the lamp, sent off at the present aim. `off` > 0: it passes above the fish (m). */
export function strike(s) {
  const fish = fishAt(s);
  const i = within(s.aimFish, RANGE.aimFish);
  const lamp = s.tool === "lamp";
  const entry = EYE.x + EYE.y * Math.tan(rad(i));
  const under = lamp ? refractionAngle(AIR, WATER, i) : i;
  const dir = { x: Math.sin(rad(under)), y: -Math.cos(rad(under)) };
  const rel = { x: fish.x - entry, y: fish.y };
  const run = Math.max(0, rel.x * dir.x + rel.y * dir.y); // m under water to the nearest point
  const off = dir.x * -rel.y + dir.y * rel.x; // signed distance from the path to the fish
  const hit = Math.abs(off) <= (lamp ? LAMP_SPOT : CATCH);
  return { i, under, entry, run, off, hit, lamp, nearest: { x: entry + run * dir.x, y: run * dir.y } };
}

export function nextChest(s) {
  s.chestNo = (within(s.chestNo, { min: 1, max: CHESTS.length, step: 1 }) % CHESTS.length) + 1;
  s.aimChest = within(straightAtChest(s), RANGE.aimChest);
}

export function nextFish(s) {
  s.fishNo = (within(s.fishNo, { min: 1, max: FISH.length, step: 1 }) % FISH.length) + 1;
  s.struck = false;
  s.aimFish = within(sightLine(s).air, RANGE.aimFish);
}

// ---------- 3 and free: the lab ----------
export const secretLiquid = s => LIQUIDS.find(l => l.value === pick(MYSTERIES, s.liquidNo));

/** The two media the ray meets. In the mystery mission one of them is air and the other is hidden. */
export function labBend(s) {
  const i = within(s.angle, RANGE.angle);
  if (s.mission === "liquid") {
    const n = secretLiquid(s).n;
    return s.below ? bend(n, AIR, i) : bend(AIR, n, i);
  }
  return bend(within(s.n1, RANGE.n1), within(s.n2, RANGE.n2), i);
}

/** Carry the torch to the other side of the surface: the media stay, their roles swap. */
export function flip(s) {
  s.below = !s.below;
  swapRoles(s);
}
export function swapRoles(s) {
  [s.n1, s.n2] = [s.n2, s.n1];
  [s.medium1, s.medium2] = [s.medium2, s.medium1];
}

export const ROWS = 3;
const tenth = v => Math.round(v * 10) / 10;
/** What the learner can read off for one written-down angle; the angles are rounded as on the dial. */
export function reading(s, signed) {
  const n = secretLiquid(s).n;
  const [i, below] = [Math.abs(signed), signed < 0];
  const r = below ? refractionAngle(n, AIR, i) : refractionAngle(AIR, n, i);
  if (r === null || i === 0) return null;
  const [air, liquid] = below ? [tenth(r), i] : [i, tenth(r)];
  return { i, r: tenth(r), below, n: Math.sin(rad(air)) / Math.sin(rad(liquid)) };
}
/** Write the present angles down. False when there is nothing to read (no refracted ray, or i = 0). */
export function measure(s) {
  const i = within(s.angle, RANGE.angle);
  const signed = s.below ? -i : i;
  if (s.liquidSolved || s.measured.includes(signed) || !reading(s, signed)) return false;
  s.measured = [...s.measured, signed].slice(-ROWS);
  return true;
}
/** The angle of refraction the last reading would have shown, had the liquid been `value`. */
export function wouldShow(s, value) {
  const liquid = LIQUIDS.find(l => l.value === value);
  const last = s.measured[s.measured.length - 1];
  if (!liquid || !last) return null;
  return last < 0 ? refractionAngle(liquid.n, AIR, -last) : refractionAngle(AIR, liquid.n, last);
}
/** An answer counts once something has been measured. */
export const canAnswer = s => s.mission === "liquid" && !s.liquidSolved && s.measured.length > 0;
export function answerLiquid(s, value) {
  if (!canAnswer(s) || !LIQUIDS.some(l => l.value === value)) return false;
  s.liquidAnswer = value;
  s.liquidSolved = value === secretLiquid(s).value;
  return s.liquidSolved;
}
export function nextLiquid(s) {
  s.liquidNo = (within(s.liquidNo, { min: 1, max: MYSTERIES.length, step: 1 }) % MYSTERIES.length) + 1;
  s.liquidSolved = false;
  s.liquidAnswer = "none";
  s.measured = [];
}

// ---------- 4: the diver ----------
/** From the diver's torch up to the surface; past the critical angle the surface is a perfect mirror. */
export function diveShot(s) {
  const b = bend(WATER, AIR, within(s.aimDive, RANGE.aimDive));
  const t = Math.tan(rad(b.i));
  const entry = DIVER.x - DIVER.y * t;
  const off = entry - PEARL.y * t - PEARL.x; // the reflected ray at the depth of the pearl, m past it
  // the reflected ray goes on until it meets a rock, the pearl or the bed
  let end = { x: entry + BED * t, y: -BED, on: "bed" };
  const until = (x, y, on) => { if (y > end.y + 1e-9) end = { x, y, on }; };
  for (const rock of ROCKS) rock.forEach(([x1, y1], k) => {
    const [x2, y2] = rock[(k + 1) % rock.length];
    // the ray is x = entry - t·y; along the edge x = x1 + q·(x2 - x1), y = y1 + q·(y2 - y1)
    const slope = x2 - x1 + t * (y2 - y1);
    if (Math.abs(slope) < 1e-9) return;
    const q = (entry - t * y1 - x1) / slope;
    if (q >= 0 && q <= 1 && y1 + q * (y2 - y1) < -1e-6) until(x1 + q * (x2 - x1), y1 + q * (y2 - y1), "rock");
  });
  // the shell is a disc: the ray meets it when it passes close enough to its middle
  const [sin, cos] = [Math.sin(rad(b.i)), Math.cos(rad(b.i))];
  const gap = off * cos; // distance from the middle of the shell to the ray, m
  if (Math.abs(gap) <= PEARL.reach) {
    const run = (PEARL.x - entry) * sin - PEARL.y * cos - Math.sqrt(PEARL.reach ** 2 - gap ** 2);
    until(entry + run * sin, -run * cos, "pearl");
  }
  return { ...b, entry, off, gap, end, hit: b.total && end.on === "pearl" };
}

// ---------- 5: the fibre ----------
/** The fibre's middle line: a parabola from the torch to the turtle through the point the learner drags. */
export function fibreLine(s) {
  const { from: a, to: b } = FIBRE;
  const m = { x: within(s.bendX, RANGE.bendX), y: within(s.bendY, RANGE.bendY) };
  const c = { x: 2 * m.x - (a.x + b.x) / 2, y: 2 * m.y - (a.y + b.y) / 2 };
  const at = t => ({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y });
  const slope = t => ({ x: 2 * (1 - t) * (c.x - a.x) + 2 * t * (b.x - c.x), y: 2 * (1 - t) * (c.y - a.y) + 2 * t * (b.y - c.y) });
  const curve = { x: 2 * (a.x - 2 * c.x + b.x), y: 2 * (a.y - 2 * c.y + b.y) };
  const frame = t => {
    const v = slope(t);
    const len = Math.hypot(v.x, v.y) || 1;
    return { p: at(t), t: { x: v.x / len, y: v.y / len }, n: { x: -v.y / len, y: v.x / len } };
  };
  return { m, at, slope, curve, frame };
}
const dot = (a, b) => a.x * b.x + a.y * b.y;

/** The fibre may not run through the boulder. */
export function fibreBlocked(s) {
  const { at } = fibreLine(s);
  const { rock, half } = FIBRE;
  for (let k = 0; k <= 80; k++) {
    const p = at(k / 80);
    if (Math.hypot(p.x - rock.x, p.y - rock.y) < rock.r + half) return true;
  }
  return false;
}

/**
 * Follow a few parallel rays through the fibre in small straight steps. At the wall each one is
 * reflected with the Fresnel fraction for its own angle, the rest leaves into the air or the water.
 * through = part of the light inside the fibre that arrives at its far end (absorption is left out).
 */
let lastTrace = { key: "" }; // the view asks for the same trace many times per frame
export function traceFibre(s, rays = 5) {
  const key = [s.core, s.aimFibre, s.bendX, s.bendY, rays].join("|");
  if (lastTrace.key !== key) lastTrace = { key, value: follow(s, rays) };
  return lastTrace.value;
}
function follow(s, rays) {
  const line = fibreLine(s);
  const n = (CORES[s.core] ?? CORES.glass).n;
  const { half } = FIBRE;
  const tilt = within(s.aimFibre, RANGE.aimFibre);
  const inside = Math.sign(tilt) * refractionAngle(AIR, n, Math.abs(tilt));
  const start = line.frame(0);
  const end = line.frame(1);
  const STEP = 0.012;
  const out = [];
  for (let k = 0; k < rays; k++) {
    const y0 = rays === 1 ? 0 : half * 0.7 * ((2 * k) / (rays - 1) - 1);
    let p = { x: start.p.x + y0 * start.n.x, y: start.p.y + y0 * start.n.y };
    const [c, q] = [Math.cos(rad(inside)), Math.sin(rad(inside))];
    let d = { x: c * start.t.x + q * start.n.x, y: c * start.t.y + q * start.n.y };
    let u = 0;
    let power = 1;
    let arrived = false;
    const path = [{ ...p, power }];
    const hits = [];
    const place = (pt, guess) => {
      let t = guess;
      for (let j = 0; j < 4; j++) { // Newton: the foot of the perpendicular on the middle line
        const [c0, v] = [line.at(t), line.slope(t)];
        const w = { x: pt.x - c0.x, y: pt.y - c0.y };
        const slope = dot(v, v) - dot(w, line.curve);
        t += dot(w, v) / (slope > 1e-6 ? slope : dot(v, v) || 1);
      }
      t = Math.min(1.2, Math.max(-0.2, t));
      const f = line.frame(t);
      return { t, f, y: (pt.x - f.p.x) * f.n.x + (pt.y - f.p.y) * f.n.y };
    };
    for (let j = 0; j < 1600 && power > 0.004; j++) {
      const go = len => ({ x: p.x + d.x * len, y: p.y + d.y * len });
      let next = go(STEP);
      let spot = place(next, u);
      const wall = Math.abs(spot.y) > half;
      if (wall) {
        let [lo, hi] = [0, STEP];
        for (let q2 = 0; q2 < 24; q2++) {
          const mid = (lo + hi) / 2;
          if (Math.abs(place(go(mid), u).y) > half) hi = mid;
          else lo = mid;
        }
        next = go(lo);
        spot = place(next, u);
      }
      if (spot.t < 0) break; // a sharp bend has sent it back out of the end it came in by
      // the end is reached where the middle line ends; the plane through the end alone is not enough,
      // for a strongly bent fibre starts on the far side of it
      if (spot.t >= 1) {
        const past = (next.x - end.p.x) * end.t.x + (next.y - end.p.y) * end.t.y;
        const back = Math.min(STEP, Math.max(0, past / Math.max(1e-6, dot(d, end.t))));
        p = { x: next.x - d.x * back, y: next.y - d.y * back };
        arrived = true;
        break;
      }
      p = next;
      u = spot.t;
      if (!wall) continue;
      const side = Math.sign(spot.y) || 1;
      const normal = { x: side * spot.f.n.x, y: side * spot.f.n.y }; // points out of the fibre
      const against = dot(d, normal);
      if (against <= 1e-9) { p = { x: p.x - normal.x * 1e-6, y: p.y - normal.y * 1e-6 }; continue; }
      const i = deg(Math.acos(Math.min(1, against)));
      const outside = p.y > 0 ? AIR : WATER;
      const b = bend(n, outside, i);
      const lost = power * (1 - b.reflected);
      let away = null;
      if (b.r !== null) {
        const tangent = { x: d.x - against * normal.x, y: d.y - against * normal.y };
        const len = Math.hypot(tangent.x, tangent.y) || 1;
        away = { x: Math.cos(rad(b.r)) * normal.x + (Math.sin(rad(b.r)) * tangent.x) / len, y: Math.cos(rad(b.r)) * normal.y + (Math.sin(rad(b.r)) * tangent.y) / len };
      }
      hits.push({ ...p, i, outside, critical: b.critical, total: b.total, lost, away });
      power -= lost;
      path.push({ ...p, power });
      d = { x: d.x - 2 * against * normal.x, y: d.y - 2 * against * normal.y };
      const size = Math.hypot(d.x, d.y);
      d = { x: d.x / size, y: d.y / size };
    }
    if (arrived) path.push({ ...p, power });
    out.push({ path, hits, power: arrived ? power : 0, d });
  }
  const through = out.reduce((sum, r) => sum + r.power, 0) / out.length;
  const hits = out.flatMap(r => r.hits);
  const leak = hits.filter(h => h.lost > 0.02).sort((a, b) => b.lost - a.lost)[0] ?? null;
  return { n, tilt, inside, rays: out, through, leak, bounces: Math.max(0, ...out.map(r => r.hits.length)) };
}

// ---------- missions ----------
/** Open a scene, set up afresh. A new mystery liquid is handed out once the last one is named. */
export function startMission(s, id) {
  s.mission = Object.hasOwn(MISSIONS, id) ? id : "none";
  const fresh = initialState();
  const reset = keys => { for (const key of keys) s[key] = fresh[key]; };
  if (id === "chest") { s.guess = "none"; s.aimChest = within(straightAtChest(s), RANGE.aimChest); }
  if (id === "fish") { s.struck = false; s.tool = "net"; s.aimFish = within(sightLine(s).air, RANGE.aimFish); }
  if (id === "liquid") {
    if (s.liquidSolved) nextLiquid(s);
    s.angle = fresh.angle;
    s.below = false;
  }
  if (id === "none") reset(["angle", "n1", "n2", "medium1", "medium2", "below"]);
  if (id === "diver") reset(["aimDive", "guessDive"]);
  if (id === "fibre") reset(["aimFibre", "bendX", "bendY", "core"]);
}

export function missionMet(s, id) {
  if (id === "chest") return s.guess !== "none" && chestShot(s).hit;
  if (id === "fish") return s.struck === true && s.tool === "net" && strike(s).hit;
  if (id === "liquid") return s.liquidSolved === true;
  if (id === "diver") return diveShot(s).hit;
  if (id === "fibre") return !fibreBlocked(s) && traceFibre(s).through >= FIBRE.enough;
  return false;
}

// ---------- words ----------
const num = (v, digits = 1) => v.toLocaleString("vi-VN", { maximumFractionDigits: digits });
/** A length that never reads "0 m" when it is not zero. */
const metres = v => (Math.abs(v) < 0.095 ? `${num(Math.max(1, Math.abs(v) * 100), 0)} cm` : `${num(Math.abs(v))} m`);
/** Two angles that differ, written with enough digits to show which is larger. */
export const apart = (a, b, digits) => {
  let d = digits;
  while (d < 4 && a !== b && num(a, d) === num(b, d)) d++;
  return [num(a, d), num(b, d)];
};
const percent = v => `${num(v * 100, v > 0 && v < 0.1 ? 1 : 0)}\u00a0%`;

const TELL = {
  chest(s) {
    const c = chestShot(s);
    if (s.guess === "none" && c.i < 15) return ["Rọi gần như vuông góc với mặt nước thì khó thấy gì lạ.", "Kéo đèn nghiêng ra xa rồi hãy đoán đường đi của tia sáng."];
    if (s.guess === "none") return [
      c.straightHits ? "Đèn đang ngắm thẳng vào rương báu. Vào nước, tia sáng đi đường nào?" : "Tới mặt nước rồi, tia sáng sẽ đi đường nào?",
      "Chạm A, B hoặc C để đoán, đèn sẽ bật.",
    ];
    if (c.hit) return ["Trúng rồi! Rương báu mở ra.", c.straightHits
      ? "Vào nước, tia sáng gập lại gần pháp tuyến. Lần này nó vẫn vừa chạm mép rương; thử ngắm xa hơn xem có trúng giữa không."
      : "Đường nét đứt chỉ ra xa rương, nhưng vào nước tia sáng gập lại gần pháp tuyến nên trúng. Ngắm thẳng vào giữa rương thì trượt."];
    if (c.miss < 0) return [
      `Tia sáng rơi trước rương ${metres(c.miss)}.`,
      c.i === 0 ? "Rọi vuông góc với mặt nước thì tia đi thẳng, không gập. Hãy ngắm xa ra." : "Nước chiết quang hơn không khí nên tia gập lại gần pháp tuyến (r < i). Hãy ngắm xa hơn rương.",
    ];
    return [`Quá xa: tia sáng rơi sau rương ${metres(c.miss)}.`, "Ngắm gần lại một chút. Tia vẫn gập về phía pháp tuyến, nhưng em đã ngắm dư."];
  },
  fish(s) {
    const v = sightLine(s);
    const k = strike(s);
    const real = `cá thật sâu ${num(v.depth, 2)} m, còn ảnh chỉ sâu ${num(v.seenDepth, 2)} m`;
    if (!s.struck) return s.tool === "lamp"
      ? ["Đèn đội đầu ở ngay cạnh mắt. Ngắm vào đâu thì rọi trúng cá?", "Kéo để ngắm rồi bấm Rọi. Nhớ rằng tia sáng gập ở mặt nước."]
      : ["Na thấy cá ở chỗ mờ mờ kia. Ngắm vợt vào đâu thì trúng?", "Kéo vợt để ngắm rồi bấm Vợt. Cán vợt đi thẳng, không gập như ánh sáng."];
    if (k.lamp) return k.hit
      ? ["Rọi trúng cá thật!", "Đèn ở cạnh mắt cứ ngắm thẳng vào ảnh là trúng: tia đi xuống gập y hệt tia từ cá đi lên mắt, chỉ ngược chiều."]
      : [`Đèn rọi trượt, tia đi ${k.off > 0 ? "phía trên" : "phía dưới"} cá ${metres(k.off)}.`, "Với ánh sáng, cứ ngắm thẳng vào ảnh: tia sẽ tự gập tới chỗ cá thật."];
    if (k.hit) return ["Vợt được cá rồi!", `Ngắm thấp hơn ảnh mới trúng: ${real}.`];
    if (Math.abs(k.off) < GRAZE) return ["Suýt trúng! Vợt chỉ sượt qua con cá.", `${k.off > 0 ? "Ngắm thấp thêm chút nữa" : "Nâng lên một chút"}: ${real}.`];
    return k.off > 0
      ? [`Trượt! Vợt lướt qua phía trên cá ${metres(k.off)}.`, `Tia từ cá gập ở mặt nước, mắt lại tưởng nó đi thẳng: ${real}. Hãy ngắm thấp hơn ảnh.`]
      : [`Trượt! Vợt chui dưới bụng cá ${metres(k.off)}.`, `Ngắm thấp hơn ảnh là đúng, nhưng em ngắm thấp quá: ${real}.`];
  },
  liquid(s) {
    const secret = secretLiquid(s);
    // from below the liquid is on the side of i, so the quotient turns over
    const quotient = s.measured.every(v => v > 0) ? "sin i / sin r" : s.measured.every(v => v < 0) ? "sin r / sin i" : "sin góc trong không khí / sin góc trong chất lỏng";
    if (s.liquidSolved) return [`Đúng rồi, đó là ${secret.label.toLowerCase()}!`, `Dù đo ở góc nào, ${quotient} cũng ra khoảng ${num(secret.n, 2)}: đó là chiết suất của ${secret.label.toLowerCase()}.`];
    if (labBend(s).total) return ["Phản xạ toàn phần: không có tia khúc xạ để đo.", "Kéo đèn về gần pháp tuyến hơn, hoặc đưa đèn lên phía trên mặt chất lỏng."];
    if (s.liquidAnswer !== "none" && s.measured.length) {
      const said = LIQUIDS.find(l => l.value === s.liquidAnswer);
      const last = s.measured[s.measured.length - 1];
      const r = wouldShow(s, s.liquidAnswer);
      return [`Không phải ${said.label.toLowerCase()}.`, `Nếu là ${said.label.toLowerCase()} thì với i = ${num(Math.abs(last))}°, ${r === null ? "đã phản xạ toàn phần" : `r phải là ${num(r)}°`}, còn em đo được ${num(reading(s, last).r)}°.`];
    }
    if (!s.measured.length) return [`Chất lỏng bí ẩn số ${s.liquidNo} là chất nào?`, "Kéo đèn tới một góc lớn rồi bấm Ghi số đo."];
    return [`Tính n = ${quotient} rồi chọn đúng chai.`, "Đo thêm vài góc nữa: tỉ số ấy không đổi. Góc càng lớn, kết quả càng chắc."];
  },
  diver(s) {
    const d = diveShot(s);
    if (d.hit) return ["Viên ngọc sáng lên nhờ tấm gương nước!", `i = ${num(d.i)}° lớn hơn góc giới hạn ${num(d.critical)}° nên mặt nước phản xạ hết ánh sáng xuống hang.`];
    if (d.total) return ["Phản xạ toàn phần: không còn tia nào ra khỏi nước!", `Góc tới đã vượt góc giới hạn ${num(d.critical)}°. ${d.off < 0 ? "Nghiêng đèn thêm một chút" : "Nghiêng đèn bớt lại"} để rọi vào viên ngọc trong hang.`];
    if (d.critical - d.i < 5) return ["Tia ló gần như nằm sát mặt nước!", `Tia phản xạ đang sáng lên: ${percent(d.reflected)}. Nghiêng đèn thêm chút nữa xem sao.`];
    if (s.guessDive === "none") return ["Nghiêng đèn thêm nữa thì tia ló ra khỏi nước sẽ thế nào?", "Đoán trước, rồi kéo đèn của chú thợ lặn để kiểm tra."];
    if (d.i === 0) return ["Rọi thẳng lên: tia ló đi thẳng, không gập.", "Hãy nghiêng đèn từ từ và nhìn tia ló."];
    return ["Ra không khí, tia ló gập ra xa pháp tuyến.", `Không khí chiết quang kém hơn nước nên r > i. Có ${percent(d.reflected)} ánh sáng phản xạ lại. Nghiêng thêm nữa đi!`];
  },
  fibre(s) {
    if (fibreBlocked(s)) return ["Rùa con sợ tối, mà sợi quang đang vướng tảng đá.", "Kéo nút tròn ở giữa sợi để vòng qua phía trên tảng đá."];
    const f = traceFibre(s);
    if (f.through >= FIBRE.enough) return ["Rùa con hết sợ tối rồi!", `${f.rays.every(r => r.hits.every(h => h.total)) ? "Mỗi lần chạm thành sợi, tia sáng đều phản xạ toàn phần" : "Gần như lần nào chạm thành sợi, tia sáng cũng phản xạ toàn phần"} nên ${percent(f.through)} ánh sáng tới nơi. Cáp quang internet cũng dẫn sáng như vậy.`];
    const got = f.through < 0.005 ? "Ánh sáng lọt hết ra ngoài, rùa con vẫn ở trong tối." : `Chỉ ${percent(f.through)} ánh sáng tới nơi, rùa con vẫn thấy tối.`;
    if (!f.leak || f.leak.critical === null) return [got, `Lõi ${(CORES[s.core] ?? CORES.glass).label.toLowerCase()} (n = ${num(f.n, 2)}) chiết quang kém hơn nước (1,33) nên ở đoạn dưới nước không có phản xạ toàn phần.`];
    const [hit, limit] = apart(f.leak.i, f.leak.critical, 0);
    const why = `Tia chạm thành sợi với góc tới ${hit}°, nhỏ hơn góc giới hạn ${limit}°, nên lọt ra.`;
    return [got, `${why} ${Math.abs(f.tilt) > 20 ? "Hãy rọi đèn dọc theo sợi." : "Hãy uốn sợi thoải hơn."}`];
  },
  none(s) {
    const b = labBend(s);
    const [from, to] = [mediumName(b.n1).toLowerCase(), mediumName(b.n2).toLowerCase()];
    const [hit, limit] = b.total ? apart(b.i, b.critical, 1) : [];
    if (b.total) return ["Phản xạ toàn phần: không có tia khúc xạ.", `Góc tới ${hit}° lớn hơn góc giới hạn ${limit}°. Chỉ xảy ra khi đi từ chất chiết quang hơn sang chất chiết quang kém hơn.`];
    if (b.n1 === b.n2) return ["Hai chất có chiết suất bằng nhau: tia đi thẳng.", "Không gập, cũng không phản xạ, như thể không có mặt phân cách."];
    if (b.i === 0) return ["Rọi vuông góc với mặt phân cách: tia đi thẳng.", "Kéo đèn quanh vòng đo, có thể kéo xuống cả phía dưới."];
    if (b.critical !== null && b.critical - b.i < 1) return ["Tia khúc xạ nằm sát mặt phân cách.", `Đây là góc giới hạn: sin i = n₂/n₁, i khoảng ${num(b.critical)}°.`];
    return b.n2 > b.n1
      ? ["Tia gập lại gần pháp tuyến: r < i.", `Từ ${from} sang ${to} là sang chất chiết quang hơn. Thử kéo chất khác vào xem.`]
      : ["Tia gập ra xa pháp tuyến: r > i.", `Từ ${from} sang ${to} là sang chất chiết quang kém hơn. Nghiêng thêm nữa xem sao.`];
  },
};
/** What to tell the learner now: [one sentence, the reason]. */
export const tell = s => TELL[Object.hasOwn(TELL, s.mission) ? s.mission : "none"](s);

// ---------- untrusted state ----------
export function sanitize(incoming, base = initialState()) {
  const out = {};
  const known = (list, v, other) => (typeof v === "string" && list.includes(v) ? v : other);
  for (const key of Object.keys(RANGE)) out[key] = within(typeof incoming[key] === "number" && Number.isFinite(incoming[key]) ? incoming[key] : base[key], RANGE[key]);
  for (const [key, list] of [["chestNo", CHESTS], ["fishNo", FISH], ["liquidNo", MYSTERIES]]) {
    out[key] = within(typeof incoming[key] === "number" && Number.isFinite(incoming[key]) ? incoming[key] : base[key], { min: 1, max: list.length, step: 1 });
  }
  for (const key of ["struck", "below", "liquidSolved"]) out[key] = typeof incoming[key] === "boolean" ? incoming[key] : base[key];
  out.mission = known(Object.keys(MISSIONS), incoming.mission, base.mission);
  for (const [key, list] of Object.entries(GUESSES)) out[key] = known(list, incoming[key], "none");
  out.tool = known(["net", "lamp"], incoming.tool, base.tool);
  out.core = known(Object.keys(CORES), incoming.core, base.core);
  out.liquidAnswer = known(LIQUIDS.map(l => l.value), incoming.liquidAnswer, "none");
  // the names always follow the indices, so host state can never make them disagree
  out.medium1 = mediumOf(out.n1);
  out.medium2 = mediumOf(out.n2);
  out.measured = [];
  if (Array.isArray(incoming.measured)) {
    for (const v of incoming.measured.slice(-ROWS)) {
      if (typeof v !== "number" || !Number.isFinite(v)) continue;
      const signed = Math.sign(v) * within(Math.abs(v), RANGE.angle);
      if (reading(out, signed) && !out.measured.includes(signed)) out.measured.push(signed);
    }
  }
  // solved only with the right bottle in hand
  if (out.liquidSolved) out.liquidAnswer = secretLiquid(out).value;
  else if (out.liquidAnswer === secretLiquid(out).value) out.liquidAnswer = "none";
  return out;
}
