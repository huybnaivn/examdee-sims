// Thalès in Egypt: parallel lines cut proportional segments, and that lets you measure what you cannot reach.
// Six jobs share one flat state. Whether a round is solved is always computed from what was done, never stored.
// All lengths are in metres and are chosen to come out exact.

const EPS = 1e-9;
const r6 = v => Math.round(v * 1e6) / 1e6;
const clampTo = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const snapTo = (v, step) => r6(Math.round(v / step) * step);

// ---------- numbers as text ----------
export const exact = (v, d = 3) => Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6;
export const num = (v, d = 3) => {
  const t = (Math.round(v * 10 ** d) / 10 ** d).toFixed(d).replace(/\.?0+$/, "");
  return (t === "-0" ? "0" : t).replace("-", "−").replace(".", ",");
};
/** "= 0,6" when the printed decimals are the whole number, "≈ 0,54" when it had to be rounded. */
export const eq = v => (exact(v) ? `= ${num(v)}` : `≈ ${num(v, 2)}`);

// ---------- triangles ----------
export const AB = 5;
export const AC = 7;
export const BC = 8;
/** Triangle with the given sides: B at the origin, C on the x-axis, A above. */
export function triangle(ab, ac, bc) {
  const x = (ab * ab - ac * ac + bc * bc) / (2 * bc);
  return { A: [x, Math.sqrt(ab * ab - x * x)], B: [0, 0], C: [bc, 0] };
}
export const TRI = triangle(AB, AC, BC);
const clamp01 = v => clampTo(Number.isFinite(v) ? v : 0, 0, 1);
const lerp = (p, q, f) => [p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])];
export const dist = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);

/** The bar MN on triangle ABC: AM = t·AB, AN = u·AC measured from A. u < 0 puts N beyond A, on the other side. */
export function bar(tri, t, u) {
  const { A, B, C } = tri;
  const M = lerp(A, B, t);
  const N = lerp(A, C, u);
  const ab = dist(A, B), ac = dist(A, C), bc = dist(B, C);
  const am = dist(A, M), an = dist(A, N), mn = dist(M, N);
  const mb = dist(M, B), nc = dist(N, C);
  // sine of the angle between MN and BC; 0 means the same direction
  const cross = ((N[0] - M[0]) * (C[1] - B[1]) - (N[1] - M[1]) * (C[0] - B[0])) / (Math.max(mn, EPS) * bc);
  const degenerate = t === 0 || t === 1 || u === 0 || u === 1; // M or N at a vertex: MN no longer cuts both sides
  return {
    A, B, C, M, N, t, u,
    ab, ac, bc, am, an, mn, mb, nc,
    rAB: am / ab, // AM/AB
    rAC: an / ac, // AN/AC
    rBC: mn / bc, // MN/BC
    rMB: mb > EPS ? am / mb : Infinity, // AM/MB
    rNC: nc > EPS ? an / nc : Infinity, // AN/NC
    cross,
    parallel: !degenerate && mn > EPS && Math.abs(cross) < 1e-9,
    degenerate,
  };
}

/** M and N on the two sides; u follows t unless the converse mode unlocks N. */
export function talet(s, tri = TRI) {
  const t = clamp01(s.t);
  return bar(tri, t, s.converse ? clamp01(s.u) : t);
}

const angleAt = (p, q, r) => {
  const ux = q[0] - p[0], uy = q[1] - p[1], vx = r[0] - p[0], vy = r[1] - p[1];
  return (Math.atan2(Math.abs(ux * vy - uy * vx), ux * vx + uy * vy) * 180) / Math.PI;
};

/** Sides a = BC, b = CA, c = AB; angles at A, B, C (degrees); perimeter; area. */
export function measure([A, B, C]) {
  const sides = [dist(B, C), dist(C, A), dist(A, B)];
  return {
    sides,
    angles: [angleAt(A, B, C), angleAt(B, C, A), angleAt(C, A, B)],
    perimeter: sides[0] + sides[1] + sides[2],
    area: Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) / 2,
  };
}

export const K_MIN = 0.5;
export const K_MAX = 2.5;

/** Triangle A'B'C' = ABC scaled by k (a homothety about B, then moved right of ABC). */
export function similar(s, tri = TRI, kMax = K_MAX) {
  const k = clampTo(Number.isFinite(s.k) ? s.k : 1, K_MIN, kMax);
  const P = [tri.A, tri.B, tri.C];
  const shift = Math.max(...P.map(p => p[0])) - k * Math.min(...P.map(p => p[0])) + 3; // starts 3 m right of ABC
  const Q = P.map(p => [shift + k * p[0], k * p[1]]);
  const m = measure(P);
  const m2 = measure(Q);
  return {
    k, P, Q, m, m2,
    sideRatios: m2.sides.map((v, i) => v / m.sides[i]),
    perimeterRatio: m2.perimeter / m.perimeter,
    areaRatio: m2.area / m.area,
  };
}

// ---------- the jobs ----------
export const JOBS = ["pyramid", "sail", "check", "river", "split", "cloth"];
export const JOB_NAMES = { pyramid: "Đo kim tự tháp", sail: "Thanh trên buồm", check: "Có song song?", river: "Đo bề rộng sông", split: "Chia đều không cần số", cloth: "Buồm lớn gấp mấy" };
export const ROUNDS = { pyramid: 4, sail: 3, check: 4, river: 3, split: 3, cloth: 3 };
export const NEED = { pyramid: 2, sail: 2, check: 3, river: 2, split: 2, cloth: 2 }; // rounds to finish a job
export const CLOTHS = ["indigo", "brick", "saffron", "linen"];

// 1. Two shadows. c = shadow length / height: the one number that describes the sun, the same for every object.
export const STICK = 2;
export const SUN_STEP = 0.05;
export const THINGS = [
  // half: forgets the half base; add: differences instead of ratios; flip: multiplies the wrong way; full: takes the whole base
  { id: "pyramid", name: "kim tự tháp", it: "tháp", H: 40, base: 60, c: 1.5, min: 0.5, max: 1.6, gap: 8, mag: 6, choices: [[20, "half"], [40, "ok"], [59, "add"], [90, "flip"]] },
  { id: "palm", name: "cây chà là", it: "cây", H: 8, base: 0, c: 0.75, min: 0.25, max: 1.25, gap: 1.5, mag: 1, choices: [[4.5, "flip"], [6, "same"], [6.5, "add"], [8, "ok"]] },
  { id: "obelisk", name: "cột đá", it: "cột đá", H: 18, base: 0, c: 2, min: 0.5, max: 2, gap: 4, mag: 3, choices: [[18, "ok"], [34, "add"], [36, "same"], [72, "flip"]] },
  { id: "pyramid", name: "kim tự tháp thứ hai", it: "tháp", H: 30, base: 40, c: 2, min: 0.75, max: 2, gap: 7, mag: 6, choices: [[20, "half"], [30, "ok"], [40, "full"], [58, "add"]] },
];
const SHADOW_BITS = { STICK: 1, OUT: 2, BASE: 4 };

export function shadows(s) {
  const q = THINGS[s.round] ?? THINGS[0];
  const c = isSolved(s) ? s.sun : q.c; // the sun stands still while the learner measures
  const total = r6(q.H * c); // HB, from the point H under the top
  const drawn = q.mag * STICK * c; // the stick and its shadow are enlarged together, so the angle is kept
  const nest = total - drawn; // here both shadow tips coincide
  const far = q.H * q.max + q.gap;
  return {
    ...q, c, angle: Math.atan(1 / c), total,
    outside: r6(total - q.base / 2), // EB: what can be seen outside the base; negative when the tip falls on the pyramid
    stick: STICK, stickShadow: r6(STICK * c), times: q.H / STICK,
    foot: nest + s.stick * (far - nest), drawn, nest, far, right: far + q.mag * STICK * q.max,
  };
}
/** Points on the ground the tape can reach. H of a pyramid is inside it, out of reach. */
export function marks(s) {
  const g = shadows(s);
  const big = g.base ? [{ id: "D", x: -g.base / 2 }, { id: "E", x: g.base / 2 }] : [{ id: "H", x: 0 }];
  if (g.outside > EPS) big.push({ id: "B", x: g.total });
  return [...big.map(m => ({ ...m, big: true })), { id: "H'", x: g.foot }, { id: "B'", x: g.foot + g.drawn }];
}
/** Lay the tape from one mark to another: { name, length, bit } or null when it says nothing useful. */
export function tape(s, a, b) {
  const all = marks(s);
  const [p, q] = [all.find(m => m.id === a), all.find(m => m.id === b)];
  if (!p || !q || a === b || !!p.big !== !!q.big) return null;
  const [l, r] = p.x <= q.x ? [p, q] : [q, p];
  const bit = !p.big ? SHADOW_BITS.STICK : r.id === "B" && l.id !== "D" ? SHADOW_BITS.OUT : r.id === "E" ? SHADOW_BITS.BASE : 0;
  return { name: l.id + r.id, length: p.big ? r6(r.x - l.x) : shadows(s).stickShadow, bit };
}
export const TAPES = s => (THINGS[s.round]?.base ? [["H'", "B'"], ["E", "B"], ["D", "E"]] : [["H'", "B'"], ["H", "B"]]);

// 2. The bar that stays parallel. Sails with whole-number sides, so that every length is exact.
export const SAILS = [[5, 7, 8], [8, 5, 7], [6, 6, 7]];
export const T_STEP = 0.05;
export const T_MIN = 0.1;
export const T_MAX = 0.9;
export const STOPS = 3;
export const RATIO = { "AM/MB": "rMB", "AN/NC": "rNC", "AM/AB": "rAB", "AN/AC": "rAC", "MN/BC": "rBC" };
const SAIL_ASK = [
  { left: "MN/BC", choices: [["AM/MB", false], ["AM/AB", true], ["AN/NC", false]] },
  { left: "AM/MB", choices: [["AN/AC", false], ["MN/BC", false], ["AN/NC", true]] },
];
export const SAIL_WANT = 4.8; // round 3: MN must be this long
const SAIL_AM = [[1.8, "add"], [2, "rest"], [3, "ok"], [3.2, "diff"]];
export const sailTri = s => triangle(...SAILS[s.round === 2 ? 0 : s.shape]);
export const sailBar = s => talet({ t: s.t }, sailTri(s));
/** What the learner compares: the asked ratio and the one they chose, at every place the bar stopped. */
export function stopRows(s) {
  const ask = SAIL_ASK[s.round];
  if (s.job !== "sail" || !ask || s.pick < 0) return [];
  const pick = ask.choices[s.pick][0];
  return s.stops.map(t => {
    const r = talet({ t }, sailTri(s));
    const [a, b] = [r[RATIO[ask.left]], r[RATIO[pick]]];
    return { t, a, b, same: Math.abs(a - b) < EPS };
  });
}
export const sailLeft = s => SAIL_ASK[s.round]?.left;
/** The learner let go of the bar. Returns true when this place counts as a new test. */
export function addStop(s) {
  if (s.job !== "sail" || s.round === 2 || s.pick < 0 || s.stops.length >= STOPS || s.stops.some(t => Math.abs(t - s.t) < T_STEP / 2)) return false;
  s.stops = [...s.stops, s.t];
  return true;
}

// 3. Is it really parallel? an = AN, negative when N lies beyond A.
export const CHECKS = [
  { sides: [6, 9, 10], am: 3, an: 4.2, rot: 0 },
  { sides: [6, 9, 10], am: 2, an: 3, rot: -9 },
  { sides: [6, 9, 10], am: 2, an: 6, rot: 0 },
  { sides: [6, 9, 10], am: 2, an: -3, rot: 0 },
];
export const AN_STEP = 0.1;
export function checkBar(s) {
  const q = CHECKS[s.round] ?? CHECKS[0];
  const r = bar(triangle(...q.sides), q.am / q.sides[0], s.an / q.sides[1]);
  const goal = r6((q.am / q.sides[0]) * q.sides[1]); // where N has to be
  return { ...r, rot: q.rot, goal, off: r6(Math.abs(s.an - goal)), given: q.an, wasParallel: Math.abs(q.an - goal) < EPS, probeAt: q.am / q.sides[0] };
}
export const probed = s => s.pick >= 0 && s.probe <= checkBar(s).probeAt + EPS;

// 4. The river: ABC over the water and DEC on this bank share the angle at C (an X, or hourglass).
export const DE_MAX = 45;
export const RIVERS = [
  { w: 60, ac: 40, ad: 60, places: [36, 40, 45, 48, 50], choices: [[15, "flip"], [30, "same"], [50, "add"], [60, "ok"]] },
  { w: 54, ac: 45, ad: 75, places: [45, 50, 60], choices: [[24, "flip"], [36, "same"], [51, "add"], [54, "ok"]] },
  { w: 75, ac: 50, ad: 70, places: [50, 56, 60], choices: [[12, "flip"], [30, "same"], [60, "add"], [75, "ok"]] },
];
export function river(s) {
  const q = RIVERS[s.round] ?? RIVERS[0];
  const ac = isSolved(s) ? s.ac : q.ac;
  const cd = q.ad - ac;
  const need = r6((q.w * cd) / ac); // DE for which E, C, B are in line
  const de = s.seen & 1 ? need : s.de;
  // bearings from E, measured from the direction straight across the river towards A's side
  const toC = Math.atan2(cd, de), toB = Math.atan2(q.ad, de + q.w);
  return { ...q, ac, cd, de, need, toC, toB, aligned: Math.abs(de - need) < EPS, k: ac / cd };
}

// 5. Equal steps along any slanted line. A = (0, 0), B = (PLANK, 0); the last footprint is (px, py).
export const PLANK = 10;
export const PX = [2, 9.5];
export const PY = [1.6, 3.9];
export const N_RANGE = [2, 7];
const cross2 = (a, b) => a[0] * b[1] - a[1] * b[0];
export function split(s) {
  const n = s.n;
  const last = [s.px, s.py];
  const steps = Array.from({ length: n + 1 }, (_, i) => [(s.px * i) / n, (s.py * i) / n]);
  const dir = [PLANK - last[0], -last[1]]; // from the last footprint to B
  // where the parallel through each footprint meets the plank: a real line intersection, not i / n
  const feet = steps.map(p => p[0] + (dir[0] * cross2([-p[0], -p[1]], [1, 0])) / cross2(dir, [1, 0]));
  const parts = feet.slice(1).map((x, i) => x - feet[i]);
  return { n, last, steps, feet, parts, step: Math.hypot(...last) / n, angle: (Math.atan2(s.py, s.px) * 180) / Math.PI };
}
export const allCut = s => s.cut >= s.n - 1;
/** The parallel bar moves to position b (n at B, 0 at A) and notches the plank at every footprint it passes. */
export function moveBar(s, b) {
  s.bar = clampTo(b, 0, s.n);
  const before = s.cut;
  s.cut = clampTo(Math.max(s.cut, s.n - Math.max(1, Math.ceil(s.bar - EPS))), 0, s.n - 1);
  return s.cut - before;
}

// 6. A sail k times as long, patched with copies of the old one.
export const SAIL_K = [
  { k: 2, what: "area", choices: [2, 3, 4, 8] },
  { k: 3, what: "area", choices: [3, 6, 9, 12] },
  { k: 3, what: "rope", choices: [3, 6, 9] },
];
/** The k² places for a copy of ABC inside A'B'C'; points are given on the triangle A'B'C' itself. */
export function patches(tri, k) {
  const e1 = [(tri.B[0] - tri.A[0]) / k, (tri.B[1] - tri.A[1]) / k];
  const e2 = [(tri.C[0] - tri.A[0]) / k, (tri.C[1] - tri.A[1]) / k];
  const p = (r, i) => [tri.A[0] + (r - i) * e1[0] + i * e2[0], tri.A[1] + (r - i) * e1[1] + i * e2[1]];
  const out = [];
  for (let r = 0; r < k; r++) {
    for (let i = 0; i <= r; i++) {
      out.push({ up: true, pts: [p(r, i), p(r + 1, i), p(r + 1, i + 1)] });
      if (i < r) out.push({ up: false, pts: [p(r + 1, i + 1), p(r, i + 1), p(r, i)] }); // the same triangle turned half a circle
    }
  }
  return out;
}
export const bigTri = k => ({ A: [TRI.A[0] * k, TRI.A[1] * k], B: [0, 0], C: [BC * k, 0] });
const bits = m => { let n = 0; for (let v = m; v; v &= v - 1) n++; return n; };
export const clothNeed = s => { const q = SAIL_K[s.round] ?? SAIL_K[0]; return q.what === "area" ? q.k ** 2 : q.k; };
export const laidCount = s => bits(s.laid);
export const clothFull = s => laidCount(s) >= clothNeed(s);
/** Put one piece down at slot i (or the first free one). */
export function lay(s, i = -1) {
  if (s.job !== "cloth" || s.pick < 0 || clothFull(s)) return -1;
  const free = Array.from({ length: clothNeed(s) }, (_, j) => j).filter(j => !(s.laid & (1 << j)));
  const slot = SAIL_K[s.round].what === "area" && free.includes(i) ? i : free[0];
  s.laid |= 1 << slot;
  return slot;
}

// ---------- choices and verdicts ----------
/** The buttons of this round: { text, value, ok, why }. Ratios are written "AM/MB". */
export function options(s) {
  const amount = (list, unit) => list.map(([v, why]) => ({ text: `${num(v)}${unit}`, value: v, ok: why === "ok", why }));
  if (s.job === "pyramid") return amount(THINGS[s.round].choices, " m");
  if (s.job === "river") return amount(RIVERS[s.round].choices, " m");
  if (s.job === "sail") return s.round === 2 ? amount(SAIL_AM, " m") : SAIL_ASK[s.round].choices.map(([text, ok]) => ({ text, ok, value: 0, why: ok ? "ok" : text }));
  if (s.job === "check") {
    const yes = checkBar(s).wasParallel;
    return [{ text: "Song song", ok: yes, value: 1, why: yes ? "ok" : "yes" }, { text: "Không song song", ok: !yes, value: 0, why: yes ? "no" : "ok" }];
  }
  if (s.job === "split") {
    if (s.round === 0) return [["Luôn bằng nhau", "ok"], ["Tùy góc chéo", "angle"], ["Càng xa A càng dài", "grow"]].map(([text, why], value) => ({ text, value, ok: why === "ok", why }));
    if (s.round === 1) return [4, 5, 6].map(v => ({ text: `${v} bước`, value: v, ok: v === 5, why: v === 5 ? "ok" : "count" }));
    return [];
  }
  const q = SAIL_K[s.round];
  return q.choices.map(v => ({ text: `${v} ${q.what === "area" ? "tấm" : "sợi"}`, value: v, ok: v === clothNeed(s), why: v === clothNeed(s) ? "ok" : v < clothNeed(s) ? "less" : "more" }));
}
export const picked = s => (s.pick >= 0 ? options(s)[s.pick] : undefined);

/** "" while the test is still running, then "right" or "wrong". */
export function verdict(s) {
  const o = picked(s);
  const say = done => (!done || !o ? "" : o.ok ? "right" : "wrong");
  if (s.job === "pyramid" || s.job === "river") return say(true);
  if (s.job === "sail") return say(s.round === 2 || s.stops.length >= STOPS);
  if (s.job === "check") return o && probed(s) && !checkBar(s).wasParallel && checkBar(s).parallel ? "right" : say(o && probed(s));
  if (s.job === "split") return s.round === 2 ? (allCut(s) ? "right" : "") : say(allCut(s) && (s.round === 1 || s.turned));
  return say(clothFull(s));
}
/** How the card should look: a bar that has been pulled out of line again is neither right nor wrong. */
export const tone = s => (s.job === "check" && canFix(s) && s.an !== checkBar(s).given && !checkBar(s).parallel ? "" : verdict(s));
export const isSolved = s => verdict(s) === "right";

export function canPick(s) {
  if (s.job === "pyramid") return (s.seen & 3) === 3 && !isSolved(s);
  if (s.job === "river") return !!(s.seen & 1) && !isSolved(s);
  if (s.job === "sail") return !isSolved(s);
  if (s.job === "split") return s.round < 2 && (s.pick < 0 || (s.round === 1 && verdict(s) === "wrong"));
  return s.pick < 0;
}
export const canRetry = s => verdict(s) === "wrong" && (s.job === "check" || s.job === "cloth" || (s.job === "split" && s.round === 0));

export function answer(s, i) {
  if (!canPick(s) || !options(s)[i]) return false;
  s.pick = i;
  if (s.job === "sail") {
    s.stops = [];
    if (s.round === 2) s.t = r6(options(s)[i].value / AB);
  }
  if (s.job === "split" && s.round === 1) { s.n = options(s)[i].value; s.bar = s.n; s.cut = 0; s.turned = false; }
  return true;
}

// ---------- rounds ----------
export function startRound(s, job, round) {
  s.job = JOBS.includes(job) ? job : JOBS[0];
  s.round = Number.isInteger(round) ? clampTo(round, 0, ROUNDS[s.job] - 1) : 0;
  s.pick = -1;
  s.seen = 0;
  s.stops = [];
  s.sun = THINGS[s.job === "pyramid" ? s.round : 0].c;
  s.stick = 1;
  s.t = [0.6, 0.4, 0.8][s.job === "sail" ? s.round : 0];
  s.probe = 1;
  s.an = CHECKS[s.job === "check" ? s.round : 0].an;
  s.de = 12;
  s.ac = RIVERS[s.job === "river" ? s.round : 0].ac;
  s.n = s.job === "split" ? [3, 5, 4][s.round] : 3;
  s.px = 6.5;
  s.py = 3.5;
  s.bar = s.n;
  s.cut = 0;
  s.turned = false;
  s.laid = 0;
  return s;
}
export const initialState = () => startRound({ won: [0, 0, 0, 0, 0, 0], shape: 0, cloth: "indigo" }, "pyramid", 0);

export const wonCount = (s, job = s.job) => bits(s.won[JOBS.indexOf(job)]);
export const jobDone = (s, job) => wonCount(s, job) >= NEED[job];
/** Book a solved round. Returns what is new, so that each goal is reported once. */
export function book(s) {
  const j = JOBS.indexOf(s.job);
  const bit = 1 << s.round;
  if (!isSolved(s) || s.won[j] & bit) return { round: false, job: false };
  const before = jobDone(s, s.job);
  s.won = s.won.map((v, i) => (i === j ? v | bit : v));
  return { round: true, job: !before && jobDone(s, s.job) };
}

export const setSun = (s, c) => { const q = THINGS[s.round]; if (s.job === "pyramid" && isSolved(s)) s.sun = clampTo(snapTo(c, SUN_STEP), q.min, q.max); };
export const setT = (s, t) => { s.t = clampTo(snapTo(t, T_STEP), T_MIN, T_MAX); };
export const setAn = (s, an) => { const q = CHECKS[s.round]; s.an = clampTo(snapTo(an, AN_STEP), -q.sides[1] / 2, q.sides[1] - 0.5); };
export const canFix = s => s.job === "check" && probed(s) && !checkBar(s).wasParallel;
export const setFoot = (s, x, y) => { s.px = clampTo(snapTo(x, 0.1), ...PX); s.py = clampTo(snapTo(y, 0.1), ...PY); };
export const setAc = (s, x) => { if (isSolved(s)) s.ac = RIVERS[s.round].places.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)); };
/** The walker stops: in line, or not yet. */
export function standAt(s, de) {
  if (s.job !== "river" || s.seen & 1) return false;
  s.de = clampTo(Math.round(de), 0, DE_MAX);
  return true;
}
export function lookFrom(s) {
  if (s.job !== "river" || s.seen & 1 || !river(s).aligned) return false;
  s.seen |= 1;
  return true;
}

// ---------- the words on the papyrus ----------
const cap = t => t[0].toUpperCase() + t.slice(1);
function pyramidWords(s) {
  const g = shadows(s);
  const q = g.name === "kim tự tháp thứ hai" ? "Kim tự tháp thứ hai cao bao nhiêu?" : `${cap(g.name)} cao bao nhiêu?`;
  const out = g.base ? "EB" : "HB";
  const [hs, hb] = [s.seen & 1, s.seen & 2];
  if (s.pick < 0) {
    if (!hs && !hb) return [q, `Không ai trèo lên đỉnh thả dây được. Em chỉ có cọc 2 m, thước dây và nắng. Kéo thước từ chấm này sang chấm kia để đo hai cái bóng.`];
    if (!hs) return [q, `Bóng ${g.it}: ${out} = ${num(g.outside)} m. Giờ đo bóng cọc, từ H' tới B'.`];
    if (!hb) return [q, `Bóng cọc: H'B' = ${num(g.stickShadow)} m. Giờ đo bóng ${g.it}, từ ${out[0]} tới đầu bóng B.`];
    return [q, `Cọc 2 m có bóng ${num(g.stickShadow)} m. Từ đó suy ra ${g.it} cao bao nhiêu? Chọn một số, cây sào cao đúng số đó sẽ dựng lên để thử.`];
  }
  const o = picked(s);
  const whole = g.base ? `HB = ${num(g.base / 2)} + ${num(g.outside)} = ${num(g.total)} m` : `HB = ${num(g.total)} m`;
  if (o.ok) {
    if (g.base && g.outside <= EPS) return ["Nắng cao quá, chưa đo được", `Bóng đỉnh ${g.it} chưa ra khỏi chân ${g.it}. Kéo Mặt Trời xuống thấp hơn.`];
    if (s.stick === 0) return ["Đầu hai bóng trùng nhau!", `A'H' // AH và chung góc nắng ở B, nên ΔA'H'B' nằm lọt trong ΔAHB. Hai tam giác đồng dạng: HB : H'B' = ${num(g.times)} = AH : A'H'.`];
    if (g.c !== THINGS[s.round].c) {
      if (Math.abs(g.c - 1) < EPS) return ["Mẹo của Thalès!", `Khi bóng cọc dài đúng bằng cọc (2 m) thì HB cũng đúng bằng chiều cao: ${num(g.total)} m. Khỏi cần chia.`];
      return ["Nắng đổi, tỉ số không đổi", `HB : H'B' = ${num(g.total)} : ${num(g.stickShadow)} = ${num(g.times)}. Bóng dài hay ngắn, ${g.it} vẫn cao gấp ${num(g.times)} lần cọc: ${num(g.H)} m.`];
    }
    return [`Đúng, cao ${num(g.H)} m!`, `Tia nắng song song nên ΔAHB ∽ ΔA'H'B'. ${whole}, gấp ${num(g.times)} lần bóng cọc, vậy AH = ${num(g.times)} × 2 = ${num(g.H)} m. Giờ kéo thử Mặt Trời xem!`];
  }
  const d = Math.abs(g.stickShadow - STICK);
  const longer = g.c > 1;
  const end = o.value < g.H ? `Sào ${num(o.value)} m thấp hơn đỉnh. ` : `Sào ${num(o.value)} m vượt quá đỉnh. `;
  const why = {
    half: `Đỉnh A ở ngay trên tâm đáy H, nên bóng phải tính từ H, không phải từ chân E. Đo cạnh đáy DE rồi lấy một nửa.`,
    full: `Em cộng cả cạnh đáy DE. Đỉnh A ở ngay trên tâm đáy H, nên chỉ cộng một nửa cạnh đáy.`,
    add: `Bóng cọc ${longer ? "dài" : "ngắn"} hơn cọc ${num(d)} m, nhưng vật càng cao thì chênh càng nhiều. Phải so gấp mấy lần: bóng bằng ${num(g.c)} lần vật.`,
    flip: `Bóng cọc ${longer ? "dài" : "ngắn"} hơn cọc, nên bóng ${g.it} cũng ${longer ? "dài" : "ngắn"} hơn ${g.it}. Lấy bóng chia cho ${num(g.c)}, đừng nhân.`,
    same: `Vật chỉ cao bằng bóng khi cọc cũng dài bằng bóng của nó. Ở đây cọc 2 m mà bóng ${num(g.stickShadow)} m.`,
  }[o.why];
  return ["Chưa đúng, thử lại nhé", end + why];
}

function sailWords(s) {
  const r = sailBar(s);
  if (s.round === 2) {
    const q = `Cần thanh MN dài đúng ${num(SAIL_WANT)} m. Buộc M cách A bao nhiêu?`;
    const o = picked(s);
    if (!o) return [q, `MN // BC, AB = ${AB} m, BC = ${BC} m. Chọn một số, thanh sẽ trượt tới đó để đo thử.`];
    if (o.ok) return ["Vừa khít 4,8 m!", `MN/BC = 4,8 : 8 = 0,6 nên AM/AB cũng bằng 0,6. Vậy AM = 0,6 × 5 = 3 m.`];
    const mn = `AM = ${num(o.value)} m thì MN = ${num((o.value / AB) * BC)} m. `;
    return ["Chưa vừa, chọn lại nhé", mn + {
      add: "Em bớt đi 3,2 m ở cả hai cạnh. Thanh ngắn lại theo tỉ số, không bớt số mét như nhau.",
      rest: "2 m là phần MB còn lại. Tỉ số MN/BC đi với AM/AB, tính từ đỉnh A.",
      diff: "3,2 m là hiệu 8 − 4,8, không phải độ dài AM. Hãy so bằng tỉ số.",
    }[o.why]];
  }
  const left = sailLeft(s);
  const o = picked(s);
  if (!o) return [`MN luôn song song với BC. ${left} luôn bằng tỉ số nào?`, "Đoán trước đã, rồi kéo thanh MN lên xuống để thử ở ba chỗ khác nhau."];
  const more = STOPS - s.stops.length;
  if (more > 0) return [`Em đoán: ${left} = ${o.text}`, `Kéo thanh MN rồi thả ở ba chỗ khác nhau, sổ tay sẽ ghi cả hai tỉ số. Còn ${more} chỗ nữa.`];
  if (o.ok) {
    const mid = Math.abs(r.t - 0.5) < EPS ? " M, N đang là trung điểm: MN là đường trung bình, dài bằng nửa BC." : "";
    return ["Khớp cả ba chỗ!", (s.round === 0 ? "MN // BC thì AM/AB = AN/AC = MN/BC. Đó là hệ quả của định lí Thalès." : "MN // BC thì AM/MB = AN/NC. Đó là định lí Thalès.") + (mid || " Đổi kiểu buồm rồi kéo tiếp, vẫn khớp.")];
  }
  return ["Không khớp chỗ nào, đoán lại nhé", {
    "0AM/MB": "MN là cạnh của tam giác nhỏ AMN, BC là cạnh của tam giác lớn ABC. Phải so AM với cả cạnh AB, không phải với phần còn lại MB.",
    "0AN/NC": "MN là cạnh của tam giác nhỏ AMN, BC là cạnh của tam giác lớn ABC. Phải so với cả cạnh, không phải với phần còn lại.",
    "1AN/AC": "AM/MB là phần trên chia phần dưới. Bên cạnh AC cũng phải lấy phần trên chia phần dưới, đừng chia cho cả cạnh AC.",
    "1MN/BC": "AM/MB là phần trên chia phần dưới của một cạnh. MN/BC lại là cạnh nhỏ chia cả cạnh lớn, đi với AM/AB.",
  }[s.round + o.text]];
}

function checkWords(s) {
  const r = checkBar(s);
  const o = picked(s);
  const q = ["Thanh MN trông song song với BC. Có thật không?", "Thuyền nghiêng, thanh MN cũng nghiêng. MN // BC không?", "AM/MB = CN/NA, vậy MN // BC phải không?", "AM/AB = AN/AC nhưng N ở phía trên đỉnh A. MN // BC không?"][s.round];
  if (!o) return [q, ["Đừng tin mắt. Tính tỉ số từ bốn độ dài ghi trên buồm rồi chọn.", "Đừng tin mắt. Tính tỉ số từ bốn độ dài ghi trên buồm rồi chọn.", "Hai tỉ số cùng bằng 0,5. Em có đồng ý với bạn thợ không?", "AM/AB = 2 : 6 và AN/AC = 3 : 9, bằng nhau. Em chọn đi, rồi thử."][s.round]];
  if (!probed(s)) return [`Em chọn: ${o.text.toLowerCase()}`, "Kiểm tra bằng thanh mẫu: nó luôn song song với BC. Kéo nó từ BC lên tới M."];
  const eqs = `AM/MB ${eq(r.rMB)}, AN/NC ${eq(r.rNC)}`;
  if (r.wasParallel) return o.ok
    ? ["Đúng, thanh mẫu trùng khít MN!", `${eqs}: hai tỉ số bằng nhau nên MN // BC. Đó là định lí Thalès đảo.`]
    : ["Thanh mẫu trùng khít: MN // BC", `Con thuyền nghiêng đánh lừa mắt, tỉ số thì không: ${eqs}. Bằng nhau thì song song.`];
  if (r.parallel) return ["Sửa xong, MN // BC!", `Giờ AN = ${num(s.an)} m và ${eqs}. Hai tỉ số bằng nhau nên MN // BC.`];
  if (s.an !== r.given) return ["Chưa song song", `${s.an < 0 ? "N vẫn ở phía trên đỉnh A. " : s.an === 0 ? "N trùng A. " : `${eqs}. `}Kéo N dọc theo AC tới khi hai tỉ số bằng nhau.`];
  const head = o.ok ? "Đúng, không song song" : "Không song song đâu";
  return [head, [
    `Thanh mẫu gặp AC cách N ${num(r.off)} m. ${eqs}: khác nhau. Kéo N để sửa cho song song.`,
    "",
    `Hai tỉ số phải cùng tính từ đỉnh A: ${eqs}, không bằng nhau. Kéo N để sửa cho song song.`,
    `Định lí đảo cần M, N nằm trên hai cạnh AB, AC. Ở đây N nằm phía bên kia đỉnh A. Kéo N xuống để sửa.`,
  ][s.round]];
}

function riverWords(s) {
  const g = river(s);
  const q = "Sông rộng bao nhiêu? Có cá sấu, không ai qua đo được!";
  if (!(s.seen & 1)) {
    const hint = g.aligned ? "E, C, B đã thẳng hàng: dừng ở đây!" : g.toC > g.toB ? "Từ E nhìn sang, cọc C còn ở bên trái cây B: lùi xa bờ thêm." : "Từ E nhìn sang, cọc C ở bên phải cây B: lùi quá rồi, tiến lại bờ.";
    return [q, `Kéo Thalès đi thẳng từ D ra xa bờ, tới khi cọc C che đúng cây B. ${hint}`];
  }
  const o = picked(s);
  const given = `AC = ${num(g.ac)} m, CD = ${num(g.cd)} m, DE = ${num(g.de)} m`;
  if (!o) return ["E, C, B thẳng hàng rồi!", `Đo ngay trên bờ này: ${given}. Vậy AB dài bao nhiêu? Chọn sợi dây dài như thế để căng thử qua sông.`];
  if (o.ok) return g.ac === RIVERS[s.round].ac
    ? [`Đúng, sông rộng ${num(g.w)} m!`, `AB // DE nên ΔABC ∽ ΔDEC: AB/DE = AC/DC = ${num(g.ac)} : ${num(g.cd)} = ${num(g.k)}. Vậy AB = ${num(g.k)} × ${num(g.de)} = ${num(g.w)} m. Dời thử cọc C xem!`]
    : ["Dời cọc C, đáp số vẫn vậy", `${given}. AB = ${num(g.de)} × ${num(g.ac)} : ${num(g.cd)} = ${num(g.w)} m.`];
  return ["Dây chưa tới gốc cây B", `Dây ${num(o.value)} m bị hụt. ` + {
    flip: "Em ghép nhầm cặp cạnh. AB và AC cùng ở tam giác ABC, DE và DC cùng ở tam giác DEC: AB/DE = AC/DC.",
    same: `AB chỉ bằng DE khi C ở chính giữa A và D. Ở đây AC gấp ${num(g.k)} lần CD.`,
    add: `AC hơn CD ${num(g.ac - g.cd)} m, nhưng AB không hơn DE chừng ấy mét. Phải so gấp mấy lần: AC gấp ${num(g.k)} lần CD.`,
  }[o.why]];
}

function splitWords(s) {
  const g = split(s);
  const o = picked(s);
  const v = verdict(s);
  const go = "Kéo thanh kẻ từ B về A. Mỗi lần qua một dấu chân, nó khắc một vạch lên gỗ.";
  if (s.round === 0) {
    if (!o) return ["Chia thanh gỗ AB làm 3 phần bằng nhau, không có thước", "Cò quăm đi chéo tùy ý, 3 bước đều nhau. Từ mỗi dấu chân kẻ xuống gỗ, song song với đường nối tới B. Ba phần trên gỗ sẽ thế nào?"];
    if (!allCut(s)) return ["Thử xem sao", go];
    if (!s.turned) return ["Lần này ba phần bằng nhau. May chăng?", "Kéo dấu chân cuối cùng sang hướng khác, hoặc cho cò bước dài hơn, rồi xem ba khúc gỗ."];
    return v === "right"
      ? ["Vẫn bằng nhau, đúng như em đoán!", "Các đường song song đi qua những bước bằng nhau thì cắt thanh gỗ thành những phần bằng nhau, dù chéo góc nào."]
      : ["Đổi hướng mà vẫn bằng nhau!", "Chéo góc nào, bước dài hay ngắn cũng được. Miễn các bước bằng nhau và các đường kẻ song song thì các phần trên gỗ bằng nhau."];
  }
  if (s.round === 1) {
    if (!o) return ["Muốn 5 phần bằng nhau, cò phải bước mấy bước?", "Chọn số bước, rồi tự kẻ các đường song song để đếm số phần."];
    if (!allCut(s)) return [`Cò đã bước ${s.n} bước đều nhau`, go];
    return v === "right"
      ? ["Đủ 5 phần bằng nhau!", "Mỗi bước cho đúng một phần. Ở nhà, em làm thử với giấy vở: các dòng kẻ cách đều nhau chính là các đường song song."]
      : [`${s.n} bước thì được ${s.n} phần`, "Mỗi bước ứng với đúng một phần trên gỗ. Chọn lại số bước cho đủ 5 phần nhé."];
  }
  if (!allCut(s)) return [`Tự làm: chia thanh gỗ làm ${s.n} phần`, "Đổi số phần bằng nút − và + bên cạnh cò. " + go];
  return [`Xong ${s.n} phần bằng nhau!`, s.n === 2 ? "Đường kẻ qua trung điểm một cạnh và song song với cạnh thứ hai thì đi qua trung điểm cạnh thứ ba. Đoạn nối hai trung điểm ấy là đường trung bình." : "Kéo dấu chân cuối sang hướng khác: các phần vẫn bằng nhau. Hoặc đổi số phần rồi làm lại."];
}

function clothWords(s) {
  const q = SAIL_K[s.round];
  const o = picked(s);
  const rope = q.what === "rope";
  const [need, have] = [clothNeed(s), laidCount(s)];
  const [thing, was] = rope ? ["sợi", "viền"] : ["tấm", "vá"];
  if (!o) return rope
    ? [`Mỗi cạnh dài gấp ${q.k} lần. Viền quanh cần mấy sợi dây?`, "Mỗi sợi dài đúng một vòng quanh buồm cũ ABC. Đoán trước, rồi kéo từng sợi ra viền."]
    : [`Mỗi cạnh dài gấp ${q.k} lần. Cần mấy tấm vải bằng buồm cũ?`, "ΔA'B'C' ∽ ΔABC: góc giữ nguyên, cạnh dài ra. Đoán trước, rồi kéo từng tấm lên vá cho kín."];
  if (have < need) return have < o.value
    ? [`Em lấy ${o.value} ${thing}, còn ${o.value - have} ${thing}`, `Kéo từng ${thing} ${rope ? "dây ra viền quanh" : "vải lên"} buồm lớn A'B'C'.`]
    : [`Hết ${o.value} ${thing} mà chưa ${rope ? "giáp vòng" : "kín"}!`, `Lấy thêm từng ${thing} cho tới khi ${rope ? "giáp vòng" : "kín buồm"}, rồi đếm xem tất cả là mấy.`];
  const rule = rope
    ? `Chu vi mới ${20 * q.k} m = ${q.k} × 20 m. Chu vi gấp k = ${q.k} lần, diện tích mới gấp k² = ${q.k ** 2} lần.`
    : `${q.k} × ${q.k} = ${q.k ** 2}. Tỉ số đồng dạng k = ${q.k} thì diện tích gấp k² = ${q.k ** 2} lần, còn chu vi chỉ gấp ${q.k} lần.`;
  return [o.ok ? `Đúng ${need} ${thing}!` : o.value > need ? `${need} ${thing} là đủ, thừa ${o.value - need} ${thing}` : `Phải ${need} ${thing} mới ${rope ? "giáp vòng" : "kín"}`, rule];
}

/** [title, body] for the papyrus card. */
export const words = s => ({ pyramid: pyramidWords, sail: sailWords, check: checkWords, river: riverWords, split: splitWords, cloth: clothWords })[s.job](s);

export function footnote(s) {
  const own = "Số liệu tự đặt cho tròn. ";
  if (s.job === "pyramid") { const m = THINGS[s.round].mag; return own + (m > 1 ? `Cọc và bóng cọc vẽ to gấp ${m} lần cho dễ nhìn, góc nắng vẽ đúng.` : "Cây, cọc và hai bóng vẽ đúng tỉ lệ."); }
  if (s.job === "river") return own + "Bờ và sông vẽ đúng tỉ lệ, nhìn từ trên xuống; người, cây, cá sấu chỉ minh họa.";
  if (s.job === "split") return "Nhìn từ trên xuống. Không cần số đo nào, chỉ cần các bước dài bằng nhau.";
  return own + "Buồm vẽ đúng tỉ lệ, thuyền chỉ minh họa.";
}

// ---------- state from the host is untrusted ----------
export function sanitize(input, base) {
  const src = input && typeof input === "object" ? input : {};
  const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
  const real = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const s = startRound({ ...base }, typeof src.job === "string" ? src.job : base.job, src.round);
  s.won = JOBS.map((job, i) => int(Array.isArray(src.won) ? src.won[i] : 0, 0, (1 << ROUNDS[job]) - 1, 0));
  s.shape = int(src.shape, 0, SAILS.length - 1, 0);
  s.cloth = CLOTHS.includes(src.cloth) ? src.cloth : base.cloth;
  const pick = int(src.pick, 0, options(s).length - 1, -1);
  if (s.job === "pyramid") {
    s.seen = int(src.seen, 0, 7, 0) & (THINGS[s.round].base ? 7 : 3);
    if ((s.seen & 3) === 3) s.pick = pick;
    setSun(s, real(src.sun, s.sun));
    s.stick = clamp01(real(src.stick, 1));
  } else if (s.job === "sail") {
    s.pick = pick;
    const t = real(src.t, s.t);
    if (s.round === 2 && pick >= 0 && !isSolved(s)) s.t = r6(options(s)[pick].value / AB);
    else setT(s, t);
    if (s.round < 2 && pick >= 0 && Array.isArray(src.stops)) {
      const now = s.t;
      for (const v of src.stops.slice(0, STOPS)) if (typeof v === "number" && Number.isFinite(v)) { setT(s, v); addStop(s); }
      s.t = now;
    }
  } else if (s.job === "check") {
    s.pick = pick;
    if (pick >= 0) s.probe = clampTo(real(src.probe, 1), checkBar(s).probeAt, 1);
    if (canFix(s)) setAn(s, real(src.an, s.an));
  } else if (s.job === "river") {
    standAt(s, real(src.de, s.de));
    if (src.seen === 1 || pick >= 0) { s.de = river(s).need; s.seen = 1; }
    if (s.seen) s.pick = pick;
    setAc(s, real(src.ac, s.ac));
  } else if (s.job === "split") {
    if (s.round < 2 && pick >= 0) answer(s, pick);
    if (s.round === 2) { s.n = int(src.n, ...N_RANGE, s.n); s.bar = s.n; }
    setFoot(s, real(src.px, s.px), real(src.py, s.py));
    if (s.pick >= 0 || s.round === 2) {
      s.cut = int(src.cut, 0, s.n - 1, 0);
      s.bar = clampTo(real(src.bar, s.n), 0, s.n);
      moveBar(s, s.bar);
      s.turned = src.turned === true && allCut(s);
    }
  } else {
    s.pick = pick;
    if (pick >= 0) s.laid = int(src.laid, 0, (1 << clothNeed(s)) - 1, 0);
  }
  return s;
}
