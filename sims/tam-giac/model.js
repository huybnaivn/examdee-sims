// The pier workshop of a sail-making crab. Every sail is a triangle ABC, and two surprises run
// through the jobs: the three angles of any triangle make a straight line (180°), and only a right
// angle makes the two smaller squares on the sides equal to the big one.
//
// Vertex i is A, B, C; side i is the side opposite vertex i (a = BC, b = CA, c = AB).
// "Right-angled" is only ever decided from squared lengths, never from a rounded angle.

export const rad = d => (d * Math.PI) / 180;
export const deg = r => (r * 180) / Math.PI;

// ---------- the triangle on the grid ----------
export const W = 14; // grid width, units
export const H = 11; // grid height, units

/** The 3-4-5 right triangle free play starts from: its three squares fit on the grid. */
export const freeTriangle = () => ({ ax: 5, ay: 4, bx: 9, by: 4, cx: 5, cy: 7 });

export const points = s => [[s.ax, s.ay], [s.bx, s.by], [s.cx, s.cy]];

const REL = 1e-9; // relative tolerance on squared lengths: absorbs rounding, far below one grid step
const same = (x, y) => Math.abs(x - y) <= REL * Math.max(x, y);

/** Everything measurable about the triangle. Never returns NaN, also for collinear or coincident points. */
export function measure(s) {
  const P = points(s);
  const [A, B, C] = P;
  const d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
  const sq = [d2(B, C), d2(C, A), d2(A, B)];
  const sides = sq.map(Math.sqrt);
  const cross = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
  const area = Math.abs(cross) / 2; // shoelace formula
  const longest = Math.max(...sq);
  const degenerate = !(area > REL * Math.max(longest, 1));

  // Angle at each vertex from the two edge vectors (atan2 is safe for 0°, 180° and zero-length edges).
  const angles = P.map((p, i) => {
    const q = P[(i + 1) % 3];
    const r = P[(i + 2) % 3];
    const ux = q[0] - p[0], uy = q[1] - p[1], vx = r[0] - p[0], vy = r[1] - p[1];
    return (Math.atan2(Math.abs(ux * vy - uy * vx), ux * vx + uy * vy) * 180) / Math.PI;
  });

  let bySides = null; // "equilateral" | "isosceles" | "scalene"
  let byAngles = null; // "right" | "acute" | "obtuse"
  let apex = -1; // isosceles: the vertex where the two equal sides meet
  let big = -1; // vertex of the largest angle (the right or obtuse one)
  if (!degenerate) {
    const equal = [same(sq[1], sq[2]), same(sq[2], sq[0]), same(sq[0], sq[1])]; // equal[i]: the two sides meeting at vertex i
    bySides = equal.every(Boolean) ? "equilateral" : equal.some(Boolean) ? "isosceles" : "scalene";
    if (bySides === "isosceles") apex = equal.indexOf(true);
    big = sq.indexOf(longest);
    const rest = sq[0] + sq[1] + sq[2] - longest;
    byAngles = same(rest, longest) ? "right" : rest > longest ? "acute" : "obtuse"; // Pythagoras and its converse
  }

  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  // Foot of the altitude from vertex i onto the line through the other two.
  const feet = P.map((p, i) => {
    const q = P[(i + 1) % 3];
    const r = P[(i + 2) % 3];
    const len2 = d2(q, r);
    if (len2 === 0) return [...q];
    const t = ((p[0] - q[0]) * (r[0] - q[0]) + (p[1] - q[1]) * (r[1] - q[1])) / len2;
    return [q[0] + t * (r[0] - q[0]), q[1] + t * (r[1] - q[1])];
  });

  let orthocenter = null;
  if (!degenerate) {
    // circumcentre O, then H = A + B + C − 2·O
    const n = P.map(p => p[0] * p[0] + p[1] * p[1]);
    const ox = (n[0] * (B[1] - C[1]) + n[1] * (C[1] - A[1]) + n[2] * (A[1] - B[1])) / (2 * cross);
    const oy = (n[0] * (C[0] - B[0]) + n[1] * (A[0] - C[0]) + n[2] * (B[0] - A[0])) / (2 * cross);
    orthocenter = [A[0] + B[0] + C[0] - 2 * ox, A[1] + B[1] + C[1] - 2 * oy];
  }

  return {
    points: P,
    sq, // squared side lengths
    sides,
    angles, // degrees
    area,
    perimeter: sides[0] + sides[1] + sides[2],
    heights: sides.map(side => (side > 0 ? (2 * area) / side : 0)), // heights[i] drops from vertex i onto side i
    degenerate,
    bySides,
    byAngles,
    apex,
    big,
    centroid: [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3],
    midpoints: [mid(B, C), mid(C, A), mid(A, B)],
    feet,
    orthocenter,
  };
}

/** The noteworthy shape the learner may be aiming for, "" if none. */
export function specialType(m) {
  if (m.bySides === "equilateral") return "equilateral";
  if (m.byAngles === "right") return m.bySides === "isosceles" ? "right-isosceles" : "right";
  return m.bySides === "isosceles" ? "isosceles" : "";
}

export const NAMES = ["A", "B", "C"];
export const SIDE_NAMES = ["BC", "AC", "AB"]; // SIDE_NAMES[i] is opposite vertex i

/** The classification in words, as a Vietnamese textbook would say it. */
export function describe(m) {
  const zero = m.sq.map(v => v === 0); // zero[i]: the two vertices other than i coincide
  if (zero.every(Boolean)) return "Ba đỉnh trùng nhau: không tạo thành tam giác";
  const i = zero.indexOf(true);
  if (i >= 0) return `Hai đỉnh ${NAMES[(i + 1) % 3]} và ${NAMES[(i + 2) % 3]} trùng nhau: không tạo thành tam giác`;
  if (m.degenerate) return "Ba điểm thẳng hàng: không tạo thành tam giác";
  if (m.bySides === "equilateral") return "Tam giác đều";
  if (m.byAngles === "right") return `Tam giác vuông ${m.bySides === "isosceles" ? "cân " : ""}tại ${NAMES[m.big]}`;
  const angle = m.byAngles === "acute" ? "nhọn" : "tù";
  return m.bySides === "isosceles" ? `Tam giác cân tại ${NAMES[m.apex]} (tam giác ${angle})` : `Tam giác ${angle}`;
}

/**
 * The square drawn outward on each side, in grid units: squares[i] = [q, r, r + n, q + n] for side i
 * (from vertex q to vertex r), where n is perpendicular to the side, as long as it, and points away
 * from vertex i. Its area is side² (Pythagoras' figure).
 */
export function sideSquares(m) {
  return m.points.map((p, i) => {
    const q = m.points[(i + 1) % 3];
    const r = m.points[(i + 2) % 3];
    let n = [r[1] - q[1], q[0] - r[0]];
    if (n[0] * (p[0] - q[0]) + n[1] * (p[1] - q[1]) > 0) n = [-n[0], -n[1]];
    return [q, r, [r[0] + n[0], r[1] + n[1]], [q[0] + n[0], q[1] + n[1]]];
  });
}

/**
 * The three angles rounded to `digits` decimals so that the rounded values still add up to exactly 180
 * (largest-remainder rounding). Only meaningful for a real triangle.
 */
export function roundedAngles(angles, digits = 1) {
  const k = 10 ** digits;
  const parts = angles.map(a => Math.floor(a * k + 1e-7));
  const order = [0, 1, 2].sort((i, j) => angles[j] * k - parts[j] - (angles[i] * k - parts[i]));
  const missing = 180 * k - parts[0] - parts[1] - parts[2];
  for (let n = 0; n < missing; n++) parts[order[n % 3]]++;
  return parts.map(t => t / k);
}

/**
 * The three angles as they are printed: whole degrees when that tells the truth, otherwise with as
 * many decimals as it takes. They always add up to 180, equal angles print the same, different ones
 * do not, and nothing but a true right angle prints as 90.
 */
export function shownAngles(angles, right = -1) {
  const near = (x, y) => Math.abs(x - y) < 1e-7;
  let out = null;
  for (let d = 0; d <= 4; d++) {
    const k = 10 ** d;
    const v = roundedAngles(angles, d);
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3, l = (i + 2) % 3;
      if (near(angles[i], angles[j]) && v[i] !== v[j] && !near(angles[i], angles[l])) {
        v[i] = v[j] = Math.round(angles[i] * k) / k;
        v[l] = Math.round((180 - 2 * v[i]) * k) / k;
      }
    }
    out = v;
    const honest = [0, 1, 2].every(i => {
      const j = (i + 1) % 3;
      return near(angles[i], angles[j]) === (v[i] === v[j]) && (v[i] === 90) === (i === right) && v[i] > 0 && Math.abs(v[i] - angles[i]) < 1 / k - 1e-9;
    });
    if (honest) break;
  }
  return out;
}
export const anglesOf = m => shownAngles(m.angles, m.byAngles === "right" ? m.big : -1);

/** The two points that make an equilateral triangle with p and q. */
export function equilateralApexes(p, q) {
  const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
  const hx = (-(q[1] - p[1]) * Math.sqrt(3)) / 2, hy = ((q[0] - p[0]) * Math.sqrt(3)) / 2;
  return [[mx + hx, my + hy], [mx - hx, my - hy]];
}

// ---------- numbers as text ----------
export const num = (n, digits = 1) => {
  const r = Math.round(n * 10 ** digits) / 10 ** digits;
  return (Object.is(r, -0) ? 0 : r).toLocaleString("vi-VN", { maximumFractionDigits: digits }).replace("-", "−");
};
/** Does n end after `digits` decimals? Then it may be written without "≈". */
export const exact = (n, digits = 1) => Math.abs(n * 10 ** digits - Math.round(n * 10 ** digits)) < 1e-6;
export const about = (n, digits = 1) => `${exact(n, digits) ? "" : "≈ "}${num(n, digits)}`;
const eq = (n, digits = 1) => `${exact(n, digits) ? "=" : "≈"} ${num(n, digits)}`;

// ---------- jobs ----------
export const JOBS = ["tear", "patch", "rank", "rope", "pour", "stay", "free"];
export const WORK = JOBS.slice(0, 6); // the ones with rounds to solve
export const JOB_NAMES = { tear: "Xé ba góc", patch: "Góc còn thiếu", rank: "Ai dài nhất?", rope: "Dây 12 đoạn", pour: "Đổ bể vuông", stay: "Dây néo, thang", free: "Tự do" };
export const ROUNDS = { tear: 3, patch: 3, rank: 3, rope: 3, pour: 3, stay: 3, free: 1 };
export const GRADE = { tear: [7, 7, 7], patch: [7, 7, 7], rank: [7, 7, 7], rope: [7, 8, 8], pour: [8, 8, 8], stay: [8, 8, 8], free: [0] };
export const CLOTHS = ["kem", "gach", "cham", "nghe"];
export const PATTERNS = ["may", "soc", "cham-bi", "song"];
export const HATS = ["thuy-thu", "non-la", "khan"];
export const SHOWS = ["none", "squares", "medians", "altitudes"];
export const TURNS = 3; // sets of numbers a round can be repeated with

export const DEG = { min: 5, max: 175, step: 1 }; // how far the patch opens
export const POLE = { min: 40, max: 110, step: 5 }; // the two poles of the sail with two right angles
export const BOOM = { min: 20, max: 150, step: 1 }; // the crane
export const APEX = { min: 60, max: 120, step: 1 }; // angle A among the tanks
export const TILT = { min: 0, max: 90, step: 1 }; // the board in the doorway
export const LEN = { min: 1, max: 25, step: 1 }; // m, rope or height that the learner sets
export const KNOTS = 12;

const PATCH = [ // [the two known angles], round 0: B and C; round 2: A and B
  [[65, 48], [37, 92], [28, 34]],
  null,
  [[72, 55], [48, 90], [35, 30]],
];
const RANK_ANGLES = [[50, 60, 70], [95, 50, 35], [62, 41, 77]]; // A, B, C
const RANK_SIDES = [[8, 5, 6], [7, 9, 4], [10, 11, 13]]; // BC, CA, AB
export const CRANE = { ab: 5, ac: 4 }; // m
export const SPLITS = [ // first part, part between the pegs, last part
  [[2, 7, 3], [4, 4, 4], [5, 2, 5]],
  null,
  [[8, 9, 12], [5, 12, 13], [6, 7, 10]],
];
export const TANK = { ab: 4, ac: 3 };
export const STAY = [ // round 0: mast and distance on deck; round 1: ladder and distance of its foot
  [[8, 6], [12, 5], [15, 8]],
  [[10, 6], [13, 5], [17, 15]],
];
export const DOOR = { w: 1, h: 2, board: 2.2 }; // m
export const PROOF = { b: 38, c: 64 }; // degrees at B and C in the round that asks why
export const BIG_AREA = 40; // grid squares
export const FLAT_ANGLE = 140; // degrees

const TEAR_START = [{ ax: 5, ay: 10, bx: 1, by: 2, cx: 13, cy: 3 }, { ax: 6.5, ay: 7.5, bx: 4, by: 3.5, cx: 9.5, cy: 4.5 }];

export const initialState = () => ({
  job: "tear",
  round: 0,
  turn: 0, // which set of numbers
  pick: -1, // the learner's answer, -1 = none yet
  ...TEAR_START[0], // the sail in job 1 and in free play, grid units
  tearing: false, // job 1: the scissors are out, the shape is fixed
  torn: [], // job 1: corners lying at the peg, in the order they were put there
  seen: [], // what has been tried: "big", "flat" (job 1), "acute", "obtuse" (job 5)
  lineUp: false, // job 1, why: the rope parallel to BC passes through A
  slots: [-1, -1], // job 1, why: the angle (1 = B, 2 = C) lying left and right of angle A
  deg: 30, // job 2: how far the patch is open, degrees
  tried: false, // jobs 2 and 6: tried with this number
  beta: 60, // job 2: the pole at B
  gamma: 60, // job 2: the pole at C
  boom: 40, // job 3: angle A of the crane
  order: [], // job 3: sides (or angles) from the longest (largest) down
  checked: false, // job 3: measured
  p: 1, // job 4: knot of the first peg
  q: 10, // job 4: knot of the second peg
  pulled: false, // job 4: the rope has been pulled tight
  pours: [], // job 5: small tanks emptied into the big one (1 = on CA, 2 = on AB)
  apex: 90, // job 5: angle A
  moved: [], // job 5, why: triangles that have been moved
  len: 3, // job 6: metres the learner sets
  tilt: 20, // job 6: the board, degrees from the horizontal
  found: false, // the experiment has shown what it is meant to show
  show: "squares", // free: what is drawn besides the triangle
  won: [0, 0, 0, 0, 0, 0], // one bit for each solved round
  cloth: "kem",
  pattern: "may",
  hat: "thuy-thu",
});

const within = (v, { min, max, step }) => {
  const n = Number.isFinite(v) ? v : min;
  return Math.min(max, Math.max(min, min + Math.round((n - min) / step) * step));
};
const has = (list, v, other) => (list.includes(v) ? v : other);
const jobNo = job => WORK.indexOf(job);

export const inRound = (s, job, ...rounds) => s.job === job && (!rounds.length || rounds.includes(s.round));
export const isWon = (s, job = s.job, round = s.round) => jobNo(job) >= 0 && !!(s.won[jobNo(job)] & (1 << round));
export const wonCount = (s, job = s.job) => Array.from({ length: ROUNDS[job] }, (_, i) => isWon(s, job, i)).filter(Boolean).length;
export const jobDone = (s, job = s.job) => jobNo(job) >= 0 && wonCount(s, job) === ROUNDS[job];
export const jobsDone = s => WORK.filter(job => jobDone(s, job)).length;

const FRESH = ["pick", "tearing", "torn", "seen", "lineUp", "slots", "deg", "tried", "beta", "gamma", "boom", "order", "checked", "p", "q", "pulled", "pours", "apex", "moved", "len", "tilt", "found", "show"];

export function startRound(s, job, round = 0, turn = 0) {
  const base = initialState();
  s.job = has(JOBS, job, "tear");
  s.round = within(round, { min: 0, max: ROUNDS[s.job] - 1, step: 1 });
  s.turn = within(turn, { min: 0, max: TURNS - 1, step: 1 });
  for (const key of FRESH) s[key] = base[key];
  Object.assign(s, s.job === "free" ? freeTriangle() : TEAR_START[inRound(s, "tear", 1) ? 1 : 0]);
  if (inRound(s, "pour", 1)) s.pours = [1, 2]; // the water of the round before is already in the big tank
}
/** The same round once more, with other numbers where there are any. */
export const again = s => startRound(s, s.job, s.round, (s.turn + 1) % TURNS);

/** The round after this one, or the first of the next job. */
export function nextOf(s) {
  if (s.round + 1 < ROUNDS[s.job]) return [s.job, s.round + 1];
  return [JOBS[(JOBS.indexOf(s.job) + 1) % JOBS.length], 0];
}

// ---------- job 1: tear off the corners ----------
export const MIN_SIDE = 3, MIN_ANGLE = 8;
/** Can this sail be cut and torn? Slivers and points on one line cannot. */
export const cuttable = s => {
  const m = measure(s);
  return !m.degenerate && Math.min(...m.sides) >= MIN_SIDE - 1e-9 && Math.min(...m.angles) >= MIN_ANGLE;
};
const KEYS = ["ax", "ay", "bx", "by", "cx", "cy"];
export const coords = s => Object.fromEntries(KEYS.map(k => [k, s[k]]));
const snap = (v, max) => Math.min(max, Math.max(0, Math.round((Number.isFinite(v) ? v : 0) * 2) / 2));
/** May the corners of the sail be pulled now? */
export const canShape = s => s.job === "free" || (inRound(s, "tear", 0, 1) && (!s.tearing || isSolved(s)));
/** Put a vertex on the nearest half grid step. A sail that could not be cut is refused. */
export function moveVertex(s, i, x, y) {
  if (!canShape(s) || !NAMES[i]) return false;
  const old = coords(s);
  s[KEYS[2 * i]] = snap(x, W);
  s[KEYS[2 * i + 1]] = snap(y, H);
  if (s.job !== "free" && !cuttable(s)) { Object.assign(s, old); return false; }
  return KEYS.some(k => s[k] !== old[k]);
}
/** The panel has already written a coordinate: go back to the last good sail when it cannot be cut. */
export function panelVertex(s, last) {
  for (const k of KEYS) s[k] = snap(s[k], k[1] === "x" ? W : H);
  if (s.job === "free" || (canShape(s) && cuttable(s))) return true;
  Object.assign(s, last && cuttable({ ...s, ...last }) ? last : TEAR_START[inRound(s, "tear", 1) ? 1 : 0]);
  return false;
}
/** "big", "flat" or "": the kinds of sail round 2 asks for. No sail on the grid is both. */
export const tearKind = m => (m.area >= BIG_AREA ? "big" : Math.max(...m.angles) >= FLAT_ANGLE ? "flat" : "");
const KIND = { big: "thật to", flat: "thật dẹt" };

export const canCut = s => inRound(s, "tear", 0, 1) && s.pick >= 0 && !s.tearing && !isSolved(s) && (s.round === 0 || (tearKind(measure(s)) !== "" && !s.seen.includes(tearKind(measure(s)))));
export function cut(s) {
  if (!canCut(s)) return false;
  s.tearing = true;
  s.torn = [];
  return true;
}
/** Lay corner i beside the others at the peg. True when that was a new one. */
export function tear(s, i) {
  if (!inRound(s, "tear", 0, 1) || !s.tearing || !NAMES[i] || s.torn.includes(i)) return false;
  s.torn = [...s.torn, i];
  if (s.torn.length === 3) {
    const kind = tearKind(measure(s));
    if (s.round === 1 && kind && !s.seen.includes(kind)) s.seen = [...s.seen, kind];
    if (s.round === 0) s.found = true;
  }
  return true;
}
/** Glue the sail together again, to cut another one. */
export const canGlue = s => inRound(s, "tear", 1) && s.tearing && s.torn.length === 3 && !isSolved(s) && s.seen.length < 2;
export function glue(s) {
  if (!canGlue(s)) return false;
  s.tearing = false;
  s.torn = [];
  return true;
}
/** Pull the parallel rope up to A (round 3). */
export function raise(s) {
  if (!inRound(s, "tear", 2) || s.lineUp) return false;
  return (s.lineUp = true);
}
/** Put a copy of angle B (1) or C (2) left (0) or right (1) of angle A, or take it away (-1). */
export function layAngle(s, who, slot) {
  if (!inRound(s, "tear", 2) || !s.lineUp || isSolved(s) || (who !== 1 && who !== 2) || slot < -1 || slot > 1) return false;
  const was = s.slots.indexOf(who);
  if (was === slot) return false;
  const next = [...s.slots];
  if (was >= 0) next[was] = -1;
  if (slot >= 0) next[slot] = who;
  s.slots = next;
  return true;
}
export const fits = (s, slot) => s.slots[slot] === slot + 1; // alternate angles: B belongs left, C right

// ---------- job 2: the missing angle ----------
/** Known angles and the wanted one. Round 0 asks for A, round 2 for the exterior angle at C. */
export function patchOf(s) {
  const k = (PATCH[s.round] ?? PATCH[0])[s.turn];
  if (s.round === 2) return { a: k[0], b: k[1], c: 180 - k[0] - k[1], need: k[0] + k[1], known: k };
  return { a: 180 - k[0] - k[1], b: k[0], c: k[1], need: 180 - k[0] - k[1], known: k };
}
const patching = s => inRound(s, "patch", 0, 2);
export function setDeg(s, v) {
  if (!patching(s) || isSolved(s)) return s.deg;
  const n = within(v, DEG);
  if (n !== s.deg) { s.deg = n; s.tried = false; }
  return s.deg;
}
/** The panel writes the number by itself, so an old try no longer belongs to it. */
export function panelDeg(s) { if (patching(s)) s.tried = false; s.deg = within(s.deg, DEG); }
export function panelLen(s) { if (inRound(s, "stay", 0, 1)) s.tried = false; s.len = within(s.len, { ...LEN, max: maxLen(s) }); }
const setsNumber = s => patching(s) || inRound(s, "stay", 0, 1);
export const canTest = s => setsNumber(s) && !s.tried;
export function test(s) {
  if (!canTest(s)) return false;
  return (s.tried = true);
}
/** Angle A of the two poles: what 180° leaves, below zero when they lean apart. */
export const twinTop = s => 180 - s.beta - s.gamma;

// ---------- job 3: longest side, largest angle ----------
/** A triangle from two sides and the angle between them; ab and ac are kept exactly. */
export function hinge(ab, ac, angle) {
  const cos = angle === 90 ? 0 : Math.cos(rad(angle));
  const sq = [ab * ab + ac * ac - 2 * ab * ac * cos, ac * ac, ab * ab];
  const sides = sq.map(Math.sqrt);
  const b = deg(Math.acos(Math.min(1, Math.max(-1, (sq[0] + sq[2] - sq[1]) / (2 * sides[0] * sides[2])))));
  return { sq, sides, angles: [angle, b, 180 - angle - b] };
}
export const crane = s => hinge(CRANE.ab, CRANE.ac, s.boom);
/** The triangle of rounds 2 and 3: angles, sides (longest = 10 m when only the angles are given). */
export function ranked(s) {
  if (s.round === 2) {
    const sides = RANK_SIDES[s.turn], sq = sides.map(v => v * v);
    const angles = [0, 1, 2].map(i => { const j = (i + 1) % 3, l = (i + 2) % 3; return deg(Math.acos((sq[j] + sq[l] - sq[i]) / (2 * sides[j] * sides[l]))); });
    return { sides, angles };
  }
  const angles = RANK_ANGLES[s.turn], sines = angles.map(a => Math.sin(rad(a))), top = Math.max(...sines);
  return { angles, sides: sines.map(v => (10 * v) / top) };
}
const downwards = list => [0, 1, 2].sort((i, j) => list[j] - list[i]);
/** The right order. Longest side and largest angle carry the same number, because they are opposite. */
export const rankGoal = s => downwards(ranked(s).angles);
export const orderRight = s => s.order.length === 3 && rankGoal(s).every((v, i) => s.order[i] === v);
/** Tap a side (or angle): it gets the next place, or gives its place back. After a wrong try it starts over. */
export function tapRank(s, i) {
  if (!inRound(s, "rank", 1, 2) || !NAMES[i] || isSolved(s)) return false;
  if (s.checked) { s.checked = false; s.order = []; }
  s.order = s.order.includes(i) ? s.order.filter(v => v !== i) : [...s.order, i];
  return true;
}
export function check(s) {
  if (!inRound(s, "rank", 1, 2) || s.order.length < 3 || s.checked) return false;
  return (s.checked = true);
}

// ---------- job 4: the rope ----------
/** The three parts of the rope: first, between the pegs, last. */
export function parts(s) {
  if (inRound(s, "rope", 2)) return SPLITS[2][s.pick] ?? SPLITS[2][0];
  return [s.p, s.q - s.p, KNOTS - s.q];
}
/** What three lengths make: "gap" (the ends cannot meet), "flat" (they just touch) or "triangle". */
export function closing(list) {
  const longest = Math.max(...list), rest = list.reduce((x, y) => x + y, 0) - longest;
  return rest > longest ? "triangle" : rest === longest ? "flat" : "gap";
}
/** Whole-number test: do the two shorter squares add up to the longest one? */
export const isRight = list => { const [x, y, z] = [...list].sort((p, q) => p - q); return x * x + y * y === z * z; };
/** Angles at the first peg, the second peg and where the ends meet. A rope that does not close lies flat. */
export function ropeAngles([x, base, z]) {
  if (closing([x, base, z]) === "triangle") {
    const at = (p, q, opp) => (p * p + q * q === opp * opp ? 90 : deg(Math.acos((p * p + q * q - opp * opp) / (2 * p * q))));
    return [at(x, base, z), at(base, z, x), at(x, z, base)];
  }
  if (x > base + z) return [0, 180, 0];
  if (z > base + x) return [180, 0, 0];
  if (base >= x + z) return [0, 0, 180];
  return x === base + z ? [0, 180, 0] : [180, 0, 0];
}
const ropeFree = s => inRound(s, "rope", 1) ? !isSolved(s) : inRound(s, "rope", 0) && isSolved(s);
export const canPeg = ropeFree;
export function setPeg(s, which, v) {
  if (!ropeFree(s)) return false;
  const old = [s.p, s.q];
  if (which === 0) s.p = within(v, { min: 1, max: s.q - 1, step: 1 });
  else s.q = within(v, { min: s.p + 1, max: KNOTS - 1, step: 1 });
  if (s.p === old[0] && s.q === old[1]) return false;
  s.pulled = false;
  return true;
}
/** The panel has moved a peg already: keep the pegs in order and slacken the rope. */
export function panelPeg(s, which) {
  s.p = within(s.p, { min: 1, max: KNOTS - 2, step: 1 });
  s.q = within(s.q, { min: 2, max: KNOTS - 1, step: 1 });
  if (s.p >= s.q) { if (which === 0) s.p = s.q - 1; else s.q = s.p + 1; }
  s.pulled = false;
}
export const canPull = s => s.job === "rope" && !s.pulled && (s.round === 1 || s.pick >= 0);
export function pull(s) {
  if (!canPull(s)) return false;
  s.pulled = true;
  if (s.round === 1 ? isRight(parts(s)) : pickRight(s)) s.found = true;
  return true;
}

// ---------- job 5: the tanks ----------
export const tanks = s => hinge(TANK.ab, TANK.ac, inRound(s, "pour", 1) ? s.apex : 90);
/** Water in the big tank, its room and what runs over; in unit squares, all tanks being equally deep. */
export function water(s) {
  const { sq } = tanks(s);
  const given = s.pours.reduce((sum, i) => sum + sq[i], 0);
  return { small: sq[1] + sq[2], given, room: sq[0], inside: Math.min(given, sq[0]), over: Math.max(0, given - sq[0]) };
}
export function pour(s, i) {
  if (!inRound(s, "pour", 0) || s.pick < 0 || (i !== 1 && i !== 2) || s.pours.includes(i)) return false;
  s.pours = [...s.pours, i];
  if (s.pours.length === 2) s.found = true;
  return true;
}
/** Four equal right triangles in a frame of side a + b; three of them slide. Units: a = 4, b = 3. */
export const FRAME = { a: 4, b: 3 };
export function frameTriangles({ a, b } = FRAME) {
  const n = a + b;
  return [
    { pts: [[0, 0], [a, 0], [0, b]], slide: [0, 0] },
    { pts: [[n, 0], [a, 0], [n, a]], slide: [0, b] },
    { pts: [[n, n], [b, n], [n, a]], slide: [-b, -a] },
    { pts: [[0, n], [b, n], [0, b]], slide: [a, 0] },
  ];
}
export function moveTriangle(s, i) {
  if (!inRound(s, "pour", 2) || s.pick < 0 || ![1, 2, 3].includes(i) || s.moved.includes(i)) return false;
  s.moved = [...s.moved, i];
  if (s.moved.length === 3) s.found = true;
  return true;
}

// ---------- job 6: use it ----------
export function stayOf(s) {
  const [x, y] = (STAY[s.round] ?? STAY[0])[s.turn];
  return s.round === 1 ? { hyp: x, foot: y, need: Math.sqrt(x * x - y * y) } : { mast: x, foot: y, need: Math.sqrt(x * x + y * y) };
}
/** Longest rope on the ruler, or the highest the flag can go. */
export const maxLen = s => { const q = stayOf(s); return s.round === 1 ? q.hyp + 1 : q.mast + q.foot + 2; };
export function setLen(s, v) {
  if (!inRound(s, "stay", 0, 1) || isSolved(s)) return s.len;
  const n = within(v, { ...LEN, max: maxLen(s) });
  if (n !== s.len) { s.len = n; s.tried = false; }
  return s.len;
}
/** A finger is too coarse for the last degrees: a tilt within 3° of one that fits catches in the frame. */
export function catchTilt(v) {
  const n = Math.round(v);
  for (let d = 0; d <= 3; d++) for (const w of [n - d, n + d]) if (board(w).fits) return w;
  return v;
}
/** How the board stands in the doorway: its width and height, and what it knocks against. */
export function board(tilt) {
  const w = DOOR.board * Math.cos(rad(tilt)), h = DOOR.board * Math.sin(rad(tilt));
  const wide = w > DOOR.w + 1e-9, high = h > DOOR.h + 1e-9;
  return { w, h, wide, high, fits: !wide && !high };
}

// ---------- parts that are turned by hand ----------
export const HANDLES = { beta: POLE, gamma: POLE, boom: BOOM, apex: APEX, tilt: TILT };
export const canTurn = (s, key) => s.pick >= 0 && (key === "beta" || key === "gamma" ? inRound(s, "patch", 1) : key === "boom" ? inRound(s, "rank", 0) : key === "apex" ? inRound(s, "pour", 1) : key === "tilt" && inRound(s, "stay", 2));
export function turn(s, key, v) {
  if (!canTurn(s, key)) return false;
  const n = within(v, HANDLES[key]);
  if (n === s[key]) return false;
  s[key] = n;
  return true;
}
/** The handle has been let go here. True when that showed something new. */
export function drop(s) {
  if (s.pick < 0 || s.found) return false;
  if (inRound(s, "patch", 1)) s.found = s.beta >= 90 && s.gamma >= 90;
  if (inRound(s, "rank", 0)) s.found = longestOf(crane(s)) === 0;
  if (inRound(s, "stay", 2)) s.found = board(s.tilt).fits;
  if (inRound(s, "pour", 1)) {
    const kind = s.apex >= 100 ? "obtuse" : s.apex <= 80 ? "acute" : "";
    if (!kind || s.seen.includes(kind)) return false;
    s.seen = [...s.seen, kind];
    s.found = s.seen.length === 2;
    return true;
  }
  return s.found;
}
export const longestOf = t => t.sides.indexOf(Math.max(...t.sides));
export const largestOf = t => t.angles.indexOf(Math.max(...t.angles));

// ---------- answers ----------
const three = k => k.join(", ");
const CHOICES = {
  tear: [
    { labels: ["Nhỏ hơn 180°", "Đúng 180°", "Lớn hơn 180°"], right: 1 },
    { labels: ["Vẫn 180°", "Buồm to: tổng lớn hơn", "Buồm dẹt: tổng nhỏ hơn"], right: 0 },
    null,
  ],
  patch: [null, { labels: ["Cắt được", "Được, nếu thật to", "Không cắt được"], right: 2 }, null],
  rank: [{ labels: ["Luôn là AB", "Lúc đầu AB, sau là BC", "Luôn là BC"], right: 1 }, null, null],
  rope: [{ labels: SPLITS[0].map(three), right: 0 }, null, { labels: SPLITS[2].map(three), right: 1 }],
  pour: [
    { labels: ["Còn thiếu", "Vừa đầy", "Tràn ra"], right: 1 },
    { labels: ["Vẫn vừa đầy", "Tràn ra", "Không đầy"], right: 2 },
    { labels: ["Nhỏ đi", "To ra", "Không đổi"], right: 2 },
  ],
  stay: [null, null, { labels: ["Không lọt", "Lọt khi dựng đứng", "Lọt khi nghiêng ván"], right: 2 }],
  free: [null],
};
/** The answers of this round, or null when it is solved by setting, tapping or laying something. */
export const choices = s => CHOICES[s.job]?.[s.round] ?? null;
export const pickRight = s => !!choices(s) && s.pick === choices(s).right;

/** The experiment has been done: only now is a guess judged. */
export function proved(s) {
  if (inRound(s, "tear", 1)) return s.seen.length === 2;
  if (inRound(s, "rope", 0, 2)) return s.pulled || s.found;
  return s.found;
}
export function isSolved(s) {
  if (s.job === "free") return false;
  if (choices(s)) return pickRight(s) && (s.job === "rope" ? s.found : proved(s));
  if (inRound(s, "tear", 2)) return s.lineUp && fits(s, 0) && fits(s, 1);
  if (s.job === "patch") return s.tried && s.deg === patchOf(s).need;
  if (s.job === "stay") return s.tried && s.len === stayOf(s).need;
  if (s.job === "rank") return s.checked && orderRight(s);
  return s.found; // rope, round 2
}
/** May an answer be given now? A guess stands until the experiment has been done. */
export const canPick = s => !!choices(s) && !isSolved(s) && (s.pick < 0 || (proved(s) && !pickRight(s)));
export function choose(s, i) {
  if (!canPick(s) || !choices(s).labels[i] || i === s.pick) return false;
  s.pick = i;
  if (s.job === "rope") { s.pulled = false; if (s.round === 0) { const k = SPLITS[0][i]; s.p = k[0]; s.q = k[0] + k[1]; } }
  return true;
}
/** Write the win down. Returns true the first time only. */
export function book(s) {
  if (!isSolved(s) || isWon(s)) return false;
  s.won = s.won.map((m, i) => (i === jobNo(s.job) ? m | (1 << s.round) : m));
  return true;
}

// ---------- words ----------
const sum = list => `${list.map(v => `${num(v, 4)}°`).join(" + ")} = 180°`;
const pow = n => `${n}²`;
const TITLES = {
  tear: ["Ghép ba góc lại được gì?", "Buồm to, buồm dẹt", "Vì sao luôn như vậy?"],
  patch: ["Vá góc bị rách", "Buồm có hai góc vuông?", "Góc ngoài của buồm"],
  rank: ["Mở rộng cần trục", "Xếp cạnh, chỉ biết góc", "Xếp góc, chỉ biết cạnh"],
  rope: ["Căng dây thành tam giác", "Góc vuông không cần êke", "Tin mắt hay tin phép tính?"],
  pour: ["Hai bể nhỏ, một bể to", "Nếu góc A không vuông?", "3, 4, 5 có phải may mắn?"],
  stay: ["Cắt dây néo cột buồm", "Thang tựa tới đâu?", "Ván có lọt cửa kho?"],
  free: ["Cánh buồm của em"],
};
export const title = s => TITLES[s.job][s.round];

/** The question of the round, always free of the answer. */
export function question(s) {
  const q = s.job === "patch" ? patchOf(s) : null, y = s.job === "stay" ? stayOf(s) : null, r = s.job === "rank" ? ranked(s) : null;
  return {
    tear: [
      "Xé ba góc của cánh buồm rồi ghép khít nhau quanh cọc O. Tổng ba góc là bao nhiêu? Đoán trước nhé.",
      "Cánh buồm nhỏ này có tổng ba góc bằng 180°. Kéo nó thật to, hoặc thật dẹt, thì tổng ba góc thế nào?",
      "Xé giấy mới là thử, chưa phải chứng minh. Kéo sợi dây song song với BC lên tới đỉnh A để tìm lí do.",
    ],
    patch: q && [
      `Hải âu rỉa rách góc A. Biết góc B = ${q.b}°, góc C = ${q.c}°. Mở miếng vá cho đúng số độ rồi vá thử.`,
      "Khách đặt một cánh buồm tam giác có hai góc vuông. Bác Cua có cắt được không?",
      `Kéo dài BC về phía C thành tia Cx. Góc ACx là góc ngoài tại C. Biết góc A = ${q.a}°, góc B = ${q.b}°. Mở miếng vá đúng bằng góc ACx.`,
    ],
    rank: r && [
      "Sàn AB dài 5 m, cần AC dài 4 m, không đổi. Mở góc A từ hẹp tới thật rộng thì cạnh nào của tam giác ABC dài nhất?",
      `Góc A = ${num(r.angles[0], 0)}°, góc B = ${num(r.angles[1], 0)}°, góc C = ${num(r.angles[2], 0)}°. Đừng đo: chạm ba cạnh theo thứ tự từ dài nhất đến ngắn nhất.`,
      `AB = ${num(r.sides[2])} m, BC = ${num(r.sides[0])} m, AC = ${num(r.sides[1])} m. Đừng đo: chạm ba góc theo thứ tự từ lớn nhất đến nhỏ nhất.`,
    ],
    rope: [
      "Dây thắt nút thành 12 đoạn bằng nhau, hai cọc chia dây làm ba phần. Cách chia nào KHÔNG căng được thành tam giác?",
      "Kéo hai cọc để chia 12 đoạn thành ba phần, rồi căng dây. Chia thế nào thì được một góc vuông?",
      "Ba sợi dây chia sẵn như dưới đây. Sợi nào căng lên có góc vuông thật?",
    ],
    pour: [
      "Buồm vuông tại A, hai cạnh góc vuông 3 và 4. Mỗi cạnh có một bể vuông, các bể dày như nhau. Đổ hai bể nhỏ vào bể to thì sao?",
      "Nước của hai bể nhỏ đã nằm trong bể to. Giữ nguyên AB, AC, kéo cho góc A thành góc tù thì bể to thế nào?",
      "Bốn tam giác vuông bằng nhau nằm trong khung, chừa ô vuông trống cạnh c. Dời chúng sang chỗ khác trong khung thì diện tích phần trống thế nào?",
    ],
    stay: y && [
      `Cột buồm cao ${y.mast} m, vòng neo cách chân cột ${y.foot} m. Dây căng thẳng từ vòng neo lên đỉnh cột dài mấy mét? Kéo bác Cua tới chỗ cần cắt.`,
      `Thang dài ${y.hyp} m, chân thang cách cột ${y.foot} m. Đầu thang tựa vào cột ở độ cao mấy mét? Kéo lá cờ tới đó rồi dựng thang.`,
      "Tấm ván mỏng rộng 2,2 m, cửa kho rộng 1 m, cao 2 m. Đưa ván qua cửa được không? (Trong hình ta nhìn thẳng vào cửa.)",
    ],
    free: ["Kéo A, B, C tùy ý. Hình nào cũng có tổng ba góc 180°, nhưng chỉ tam giác vuông mới có hai ô vuông nhỏ cộng lại bằng ô to."],
  }[s.job][s.round];
}

const say = (text, tone = "") => ({ text, tone });
const REPICK = " Em chọn lại nhé.";
/** What is still missing in the tank round with angle A, given where the learner holds A now. */
const tankHint = s => {
  const now = s.apex >= 100 ? "obtuse" : s.apex <= 80 ? "acute" : "";
  if (now && !s.seen.includes(now)) return "Thả tay ra để ghi lại góc này.";
  return s.seen.includes("obtuse") ? "Giờ kéo A lên cho góc A nhọn (từ 80° trở xuống)." : "Kéo A xuống cho góc A tù (từ 100° trở lên).";
};

/** What the crab says now: the question, then what to do, then why. tone: "", "good" or "bad". */
export function words(s) {
  const done = isSolved(s);
  if (choices(s) && s.pick < 0) return say(question(s));
  const judge = (good, bad = good) => (done ? say(good, "good") : say(bad + REPICK, "bad"));

  if (inRound(s, "tear", 0)) {
    if (!s.tearing) return say("Kéo A, B, C để cắt cánh buồm theo ý em. Xong thì bấm Xé góc.");
    if (s.torn.length < 3) return say(s.torn.length ? `Còn ${3 - s.torn.length} góc nữa. Kéo sang cọc O, đặt sát góc vừa ghép.` : "Kéo từng góc sang cọc O. Góc đầu tiên nằm sát mép dây.");
    const t = sum(anglesOf(measure(s)));
    return judge(`${t}, đúng một góc bẹt. Đây mới là thử, chưa phải chứng minh. Cứ kéo tiếp A, B, C: từng góc đổi, tổng không đổi.`, `Mép ghép thẳng băng: ${t}.`);
  }
  if (inRound(s, "tear", 1)) {
    const m = measure(s), kind = tearKind(m), left = ["big", "flat"].filter(k => !s.seen.includes(k));
    if (proved(s)) return judge(`To hay dẹt, tổng vẫn vậy: ${sum(anglesOf(m))}. Góc này lớn thêm bao nhiêu thì hai góc kia bớt đi bấy nhiêu.`, "Cả hai lần đều ra 180°.");
    if (!s.tearing) {
      if (kind && left.includes(kind)) return say(`Cánh buồm này ${KIND[kind]} rồi. Bấm Xé góc xem tổng.`);
      return say(`Kéo A, B, C cho buồm ${left.map(k => KIND[k]).join(", rồi một cánh ")} để xé thử.`);
    }
    if (s.torn.length < 3) return say(`Còn ${3 - s.torn.length} góc. Kéo sang cọc O, hoặc nhờ bác Cua xé.`);
    return say(`Buồm ${KIND[s.seen[0]]}: ${sum(anglesOf(m))}. Bấm Dán lại, rồi làm một cánh ${KIND[left[0]]}.`);
  }
  if (inRound(s, "tear", 2)) {
    if (!s.lineUp) return say(question(s));
    if (done) return say("Dây xy song song với BC nên hai góc so le trong bằng nhau. Ba góc ở A làm thành góc bẹt: góc A + góc B + góc C = 180°. Tam giác nào cũng căng được dây này, nên tam giác nào cũng vậy.", "good");
    const wrong = [0, 1].find(k => s.slots[k] >= 0 && !fits(s, k)), right = [0, 1].find(k => fits(s, k));
    if (wrong !== undefined) return say(`Góc ${NAMES[s.slots[wrong]]} không khít chỗ này. Góc so le trong với nó nằm ở phía bên kia góc A.`, "bad");
    if (right !== undefined) return say(`Khít rồi: góc ${NAMES[right + 1]} và góc ở A này là hai góc so le trong, dây lại song song với BC nên chúng bằng nhau. Còn góc ${NAMES[2 - right]}.`);
    return say("Dây xy qua A và song song với BC. Cạnh góc A có hai góc trống. Kéo góc B và góc C vào chỗ khít với chúng.");
  }

  if (inRound(s, "patch", 0)) {
    const q = patchOf(s), known = q.b + q.c;
    if (!s.tried) return say(question(s));
    if (done) return say(`180° − ${q.b}° − ${q.c}° = ${q.need}°. Miếng vá khít góc A.`, "good");
    if (s.deg === known) return say(`${q.b}° + ${q.c}° = ${known}° mới là tổng hai góc đã biết. Góc A là phần còn lại của 180°.`, "bad");
    if (s.deg < q.need) return say(`Mở ${s.deg}° còn hở một khe. Nhớ rằng ba góc cộng lại phải đủ 180°.`, "bad");
    return say(`Mở ${s.deg}° thì vải chờm ra ngoài. Nhớ rằng ba góc cộng lại chỉ được 180°.`, "bad");
  }
  if (inRound(s, "patch", 1)) {
    const total = s.beta + s.gamma, top = twinTop(s);
    const now = top > 0 ? `Góc B + góc C = ${total}° nên góc A còn ${top}°: hai cột gặp nhau.` : top === 0 ? "Góc B + góc C = 180° nên góc A không còn độ nào. Hai cột song song, không bao giờ gặp nhau." : `Góc B + góc C = ${total}°, quá 180°: hai cột xòe ra, không gặp nhau.`;
    if (proved(s)) return judge(`${now} Mỗi tam giác có nhiều nhất một góc vuông hoặc một góc tù.`, now);
    return say(s.beta === 60 && s.gamma === 60 ? "Kéo đầu hai cột để xoay. Dựng cả góc B và góc C từ 90° trở lên xem hai cột có gặp nhau không." : `${now} Hãy dựng cả góc B và góc C từ 90° trở lên.`);
  }
  if (inRound(s, "patch", 2)) {
    const q = patchOf(s);
    if (!s.tried) return say(question(s));
    if (done) return say(`Góc ngoài tại C = góc A + góc B = ${q.a}° + ${q.b}° = ${q.need}°. Vì góc C cộng với góc ACx, hay cộng với góc A và góc B, đều được 180°.`, "good");
    if (s.deg === q.c) return say(`${q.c}° là góc C ở trong buồm. Góc ngoài ACx kề bù với nó.`, "bad");
    return say(`Mở ${s.deg}° thì ${s.deg < q.need ? "còn hở một khe" : "vải chờm ra ngoài"}. Tìm góc C trước, rồi lấy 180° trừ đi: góc C và góc ACx kề bù.`, "bad");
  }

  if (inRound(s, "rank", 0)) {
    const t = crane(s), i = longestOf(t);
    const now = `Góc A = ${s.boom}°: góc lớn nhất là góc ${NAMES[i]}, cạnh dài nhất là ${SIDE_NAMES[i]}, nằm đối diện.`;
    if (!proved(s)) return say(`${now} Kéo đầu cần C để mở góc A rộng thêm.`);
    return judge(`${now} Vương miện của góc và của cạnh luôn đối diện nhau: đối diện góc lớn hơn là cạnh dài hơn.`, now);
  }
  if (inRound(s, "rank", 1, 2)) {
    const bySide = s.round === 1, goal = rankGoal(s), name = i => (bySide ? SIDE_NAMES[i] : `góc ${NAMES[i]}`);
    if (!s.checked) return say(s.order.length === 3 ? "Xếp xong rồi. Bấm Đo thử để kiểm tra." : question(s));
    if (done) return say(bySide
      ? `Góc ${NAMES[goal[0]]} lớn nhất nên cạnh đối diện ${SIDE_NAMES[goal[0]]} dài nhất. Góc ${NAMES[goal[2]]} nhỏ nhất nên ${SIDE_NAMES[goal[2]]} ngắn nhất.`
      : `Cạnh ${SIDE_NAMES[goal[0]]} dài nhất nên góc đối diện là góc ${NAMES[goal[0]]} lớn nhất. Cạnh ${SIDE_NAMES[goal[2]]} ngắn nhất nên góc ${NAMES[goal[2]]} nhỏ nhất.`, "good");
    const k = goal.findIndex((v, i) => s.order[i] !== v);
    return say(`${["Chưa đúng từ chỗ đầu tiên", "Chỗ đầu đúng, hai chỗ sau đổi cho nhau"][k ? 1 : 0]}. ${bySide ? "Mỗi góc trông sang cạnh đối diện, là cạnh không đi qua đỉnh của nó" : "Mỗi cạnh trông sang góc đối diện, là góc ở đỉnh nằm ngoài cạnh đó"}. Xếp lại nhé.`, "bad");
  }

  if (s.job === "rope") {
    const k = parts(s), kind = closing(k), [x, y, z] = [...k].sort((p, q) => p - q);
    const why = kind === "triangle" ? `${x} + ${y} = ${x + y}, lớn hơn ${z}: khép được thành tam giác.` : kind === "flat" ? `${x} + ${y} = ${z}: hai phần ngắn nằm bẹp lên phần dài, không thành tam giác.` : `${x} + ${y} = ${x + y}, nhỏ hơn ${z}: hai đầu dây không với tới nhau.`;
    if (s.round === 0) {
      if (done) return say(s.pulled ? `${why} Muốn có tam giác, tổng hai cạnh bất kì phải lớn hơn cạnh còn lại.${kind === "gap" ? " Kéo cọc thử 3, 6, 3 xem." : ""}` : `Đang chia ${three(k)}. Căng dây xem có thành tam giác không.`, "good");
      return s.pulled ? say(why + REPICK, "bad") : say(`Thử với ${three(k)}: kéo một đầu dây lên, hoặc bấm Căng dây.`);
    }
    if (s.round === 1) {
      if (done) return say("3² + 4² = 9 + 16 = 25 = 5² nên đây là góc vuông thật. Đó là định lí Pythagore đảo. Có dây 12 đoạn là dựng được góc vuông, không cần êke.", "good");
      if (!s.pulled) return say(s.p === 1 && s.q === 10 ? question(s) : `Đang chia ${three(k)}. Kéo một đầu dây lên, hoặc bấm Căng dây.`);
      if (kind !== "triangle") return say(`${why} Dời cọc rồi thử lại.`, "bad");
      return say(x === z ? "Ba cạnh bằng nhau thì ba góc đều 60°. Chưa có góc vuông, chia cách khác nhé." : `Góc lớn nhất mới khoảng ${num(Math.max(...ropeAngles(k)), 0)}°. Chưa vuông, chia cách khác nhé.`, "bad");
    }
    if (!s.pulled) return say(`Căng sợi ${three(k)} lên. Rồi so tổng bình phương hai cạnh ngắn với bình phương cạnh dài nhất.`);
    const l = x * x + y * y, calc = `${pow(x)} + ${pow(y)} = ${x * x} + ${y * y} = ${l}`;
    if (done) return say(`${calc} = ${pow(z)}: vuông thật, theo định lí Pythagore đảo. Phép tính chắc hơn mắt nhìn.`, "good");
    return say(`${x === 8 ? "Trông như vuông, nhưng " : ""}${calc}, còn ${pow(z)} = ${z * z}. Góc lớn nhất khoảng ${num(Math.max(...ropeAngles(k)))}°, không vuông.${REPICK}`, "bad");
  }

  if (inRound(s, "pour", 0)) {
    if (s.pours.length < 2) return say(s.pours.length ? `Bể to đang có ${tanks(s).sq[s.pours[0]]} phần nước. Đổ nốt bể kia.` : "Kéo từng bể nhỏ thả vào bể to để đổ nước.");
    return judge("9 + 16 = 25: vừa đầy! Đó là định lí Pythagore: AB² + AC² = BC². Vì 25 = 5² nên BC = 5, chứ không phải 3 + 4 = 7.", "9 + 16 = 25: vừa đầy, không thiếu cũng không tràn.");
  }
  if (inRound(s, "pour", 1)) {
    const big = tanks(s).sq[0], b = `BC² ${eq(big)}`;
    const now = s.apex === 90 ? "Góc A = 90°: 9 + 16 = 25 = BC², vừa đầy." : s.apex > 90 ? `Góc A = ${s.apex}° (tù): ${b}, lớn hơn 9 + 16 = 25. Bể to không đầy.` : `Góc A = ${s.apex}° (nhọn): ${b}, nhỏ hơn 9 + 16 = 25. Nước tràn ra.`;
    if (!proved(s)) return say(!s.seen.length && s.apex === 90 ? "Kéo đỉnh A xuống cho góc A tù. Xong kéo lên cho góc A nhọn." : `${now} ${tankHint(s)}`);
    return judge(`${now} Chỉ khi góc A vuông thì hai bể nhỏ mới vừa đầy bể to.`, `${now} Em nhớ lại lúc góc A tù.`);
  }
  if (inRound(s, "pour", 2)) {
    if (!proved(s)) return say(`Kéo ba tam giác có mũi tên vào chỗ nét đứt${s.moved.length ? `. Còn ${3 - s.moved.length}` : ""}.`);
    return judge("Khung không đổi, bốn tam giác không đổi nên phần trống không đổi: c² = a² + b². Tam giác vuông nào cũng xếp được như thế, nên 3² + 4² = 5² không phải may mắn.", "Vẫn khung ấy, vẫn bốn tam giác ấy, không cái nào chồng lên nhau.");
  }

  if (inRound(s, "stay", 0)) {
    const { mast: m, foot: f, need } = stayOf(s);
    if (!s.tried) return say(question(s));
    if (done) return say(`${pow(m)} + ${pow(f)} = ${m * m} + ${f * f} = ${need * need} = ${pow(need)} nên dây dài ${need} m. Dây néo là cạnh huyền, đối diện góc vuông.`, "good");
    if (s.len === m + f) return say(`${m} + ${f} = ${m + f} m là đi vòng dọc sàn rồi leo cột. Dây căng thẳng ngắn hơn. Cộng hai bình phương trước đã.`, "bad");
    if (s.len > need) return say(`Dây ${s.len} m thừa nên võng xuống. Tính ${pow(m)} + ${pow(f)}, rồi tìm số có bình phương bằng tổng ấy.`, "bad");
    if (s.len <= m) return say(`Dây ${s.len} m chưa tới đỉnh. Dây néo là cạnh huyền nên phải dài hơn cả cột ${m} m.`, "bad");
    return say(`Dây ${s.len} m còn hụt một chút. Tính ${pow(m)} + ${pow(f)}, rồi tìm số có bình phương bằng tổng ấy.`, "bad");
  }
  if (inRound(s, "stay", 1)) {
    const { hyp: h, foot: f, need } = stayOf(s);
    if (!s.tried) return say(question(s));
    if (done) return say(`${pow(h)} − ${pow(f)} = ${h * h} − ${f * f} = ${need * need} = ${pow(need)} nên đầu thang ở độ cao ${need} m. Thang là cạnh huyền nên ta trừ, không cộng.`, "good");
    if (s.len === h - f) return say(`${h} − ${f} = ${h - f}: trừ độ dài thì chưa đúng. Phải trừ bình phương: ${pow(h)} − ${pow(f)}.`, "bad");
    if (s.len >= h) return say(`Độ cao ${s.len} m không thể tới: thang là cạnh huyền nên dài hơn độ cao.`, "bad");
    return say(`Thang tựa vào chỗ ${s.len < need ? "cao" : "thấp"} hơn lá cờ. Tính ${pow(h)} − ${pow(f)}, rồi tìm số có bình phương bằng hiệu ấy.`, "bad");
  }
  if (inRound(s, "stay", 2)) {
    const b = board(s.tilt);
    const now = b.fits ? `Nghiêng ${s.tilt}°: ván lọt.` : `Nghiêng ${s.tilt}°: ván vướng ${b.wide ? "hai bên cửa" : "mép trên cửa"}.`;
    if (!proved(s)) return say(s.tilt === initialState().tilt ? "Kéo đầu ván để xoay, tìm cách cho ván lọt vào khung cửa." : `${now} Xoay tiếp xem.`);
    return judge(`${now} Đường chéo cửa: 1² + 2² = 5, mà √5 ≈ 2,24 m dài hơn 2,2 m. Nghiêng theo đường chéo thì ván lọt.`, `${now} Có lúc ván đã lọt.`);
  }
  return freeWords(s);
}

/** Two numbers that differ must not be printed alike. */
function pairText(x, y) {
  for (let d = 2; d < 7; d++) if (same(x, y) || num(x, d) !== num(y, d)) return [num(x, d), num(y, d)];
  return [num(x, 7), num(y, 7)];
}
function freeWords(s) {
  const m = measure(s);
  if (m.degenerate) return say(`${describe(m)}. Kéo một đỉnh ra chỗ khác nhé.`, "bad");
  const v = anglesOf(m), i = m.big, two = [(i + 1) % 3, (i + 2) % 3];
  const [x, y] = pairText(m.sq[two[0]] + m.sq[two[1]], m.sq[i]);
  const cmp = m.byAngles === "right" ? `bằng nhau nên góc ${NAMES[i]} vuông` : m.byAngles === "acute" ? "tổng lớn hơn nên tam giác nhọn" : "tổng nhỏ hơn nên tam giác tù";
  return say(`${describe(m)}. ${sum(v)}. ${two.map(k => `${SIDE_NAMES[k]}²`).sort().join(" + ")} ${exact(m.sq[two[0]] + m.sq[two[1]], 2) ? "=" : "≈"} ${x}, ${SIDE_NAMES[i]}² ${exact(m.sq[i], 2) ? "=" : "≈"} ${y}: ${cmp}.`);
}

/** Lengths, perimeter and area in free play. The printed perimeter is the sum of the printed sides. */
export function freeNumbers(m) {
  const sides = m.sides.map(v => Math.round(v * 100) / 100);
  const all = m.sides.every(v => exact(v, 2));
  const p = sides[0] + sides[1] + sides[2];
  return { sides: m.sides.map(v => about(v, 2)), perimeter: `${all ? "" : "≈ "}${num(p, 2)}`, area: about(m.area, 3) };
}

/** One small line: what is a model, rounded or not to scale. */
export function footnote(s) {
  return {
    tear: s.round === 2 ? "Hình vẽ đúng số đo góc. Dây xy song song với BC." : s.torn.length === 3 ? "Số đo từng góc hiện ra đã làm tròn. Các góc vẽ trong hình thì đúng số đo." : "Các góc vẽ trong hình đúng số đo.",
    patch: "Góc trong hình vẽ đúng số đo.",
    rank: s.round === 0 ? "Hình vẽ đúng tỉ lệ. Độ dài BC và hai góc B, C đã làm tròn." : "Hình vẽ đúng tỉ lệ. Số đo hiện sau khi em xếp xong.",
    rope: "Dây coi như không dãn, không tính độ dày của nút và cọc.",
    pour: s.round === 2 ? "Bốn tam giác vuông bằng nhau, cạnh góc vuông a và b, cạnh huyền c." : "Các bể dày như nhau nên lượng nước tỉ lệ với diện tích mặt bể.",
    stay: s.round === 2 ? "Bỏ qua bề dày của ván." : "Hình vẽ đúng tỉ lệ. Cột vuông góc với sàn thuyền.",
    free: "Mỗi ô lưới cạnh 1 đơn vị. Số có dấu ≈ là đã làm tròn.",
  }[s.job];
}

// ---------- untrusted state ----------
const subset = (v, allowed) => (Array.isArray(v) ? v.filter((x, i) => allowed.includes(x) && v.indexOf(x) === i) : []);

/** Keep only known keys with usable values that fit together. */
export function sanitize(incoming, base = initialState()) {
  const out = { ...base };
  const from = incoming && typeof incoming === "object" ? incoming : {};
  startRound(out, has(JOBS, from.job, base.job), typeof from.round === "number" ? from.round : 0, typeof from.turn === "number" ? from.turn : 0);
  const n = (key, range) => { if (typeof from[key] === "number" && Number.isFinite(from[key])) out[key] = within(from[key], range); };
  const flag = key => { if (typeof from[key] === "boolean") out[key] = from[key]; };

  out.won = WORK.map((_, i) => { const v = Array.isArray(from.won) ? from.won[i] : 0; return Number.isInteger(v) && v >= 0 && v < 8 ? v : 0; });
  out.cloth = has(CLOTHS, from.cloth, base.cloth);
  out.pattern = has(PATTERNS, from.pattern, base.pattern);
  out.hat = has(HATS, from.hat, base.hat);
  out.show = has(SHOWS, from.show, out.show);

  const old = coords(out);
  for (const k of KEYS) if (typeof from[k] === "number" && Number.isFinite(from[k])) {
    // an equilateral apex is off the grid on purpose; everything else sits on half steps
    out[k] = out.job === "free" ? Math.min(k[1] === "x" ? W : H, Math.max(0, from[k])) : snap(from[k], k[1] === "x" ? W : H);
  }
  if (out.job !== "free" && !cuttable(out)) Object.assign(out, old);

  const c = choices(out);
  if (c && Number.isInteger(from.pick) && c.labels[from.pick]) out.pick = from.pick;
  const guessed = !c || out.pick >= 0;
  n("deg", DEG); n("beta", POLE); n("gamma", POLE); n("boom", BOOM); n("apex", APEX); n("tilt", TILT);
  n("len", LEN);
  if (inRound(out, "stay", 0, 1)) out.len = Math.min(out.len, maxLen(out));
  for (const key of ["beta", "gamma", "boom", "apex", "tilt"]) if (!canTurn(out, key)) out[key] = base[key];
  if (inRound(out, "rope", 0, 1)) { n("p", { min: 1, max: KNOTS - 2, step: 1 }); n("q", { min: 2, max: KNOTS - 1, step: 1 }); if (out.q <= out.p) out.q = out.p + 1; }

  if (inRound(out, "tear", 0, 1) && guessed) {
    flag("tearing");
    if (out.round === 1) { out.seen = subset(from.seen, ["big", "flat"]); if (!tearKind(measure(out))) out.tearing = out.tearing && out.seen.length === 2; }
    out.torn = out.tearing ? subset(from.torn, [0, 1, 2]) : [];
    if (out.round === 1 && out.torn.length === 3 && tearKind(measure(out)) && !out.seen.includes(tearKind(measure(out)))) out.seen.push(tearKind(measure(out)));
    if (out.round === 1 && out.seen.length === 2 && out.torn.length < 3) { out.tearing = true; out.torn = [0, 1, 2]; }
    if (out.round === 0) out.found = out.torn.length === 3;
  }
  if (inRound(out, "tear", 2)) {
    flag("lineUp");
    const v = Array.isArray(from.slots) ? from.slots : [];
    if (out.lineUp) out.slots = [0, 1].map(i => (v[i] === 1 || v[i] === 2 ? v[i] : -1));
    if (out.slots[0] === out.slots[1]) out.slots = [out.slots[0], -1];
  }
  if (setsNumber(out)) flag("tried");
  if (inRound(out, "rank", 1, 2)) { out.order = subset(from.order, [0, 1, 2]); out.checked = from.checked === true && out.order.length === 3; }
  if (out.job === "rope" && guessed) {
    flag("pulled");
    if (out.round === 0) {
      out.found = from.found === true && pickRight(out);
      if (!out.found) { const k = SPLITS[0][out.pick]; out.p = k[0]; out.q = k[0] + k[1]; out.found = out.pulled && pickRight(out); }
    } else out.found = out.pulled && (out.round === 1 ? isRight(parts(out)) : pickRight(out));
  } else if (out.job === "rope") { out.p = base.p; out.q = base.q; }
  if (inRound(out, "pour", 0) && guessed) { out.pours = subset(from.pours, [1, 2]); out.found = out.pours.length === 2; }
  if (inRound(out, "pour", 1) && guessed) { out.seen = subset(from.seen, ["obtuse", "acute"]); out.found = out.seen.length === 2; }
  if (inRound(out, "pour", 2) && guessed) { out.moved = subset(from.moved, [1, 2, 3]); out.found = out.moved.length === 3; }
  if ((inRound(out, "patch", 1) || inRound(out, "rank", 0) || inRound(out, "stay", 2)) && guessed) out.found = from.found === true;
  if (isSolved(out)) book(out); // a restored win is never reported as a new one
  return out;
}
