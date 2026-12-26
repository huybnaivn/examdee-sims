// A Ferris wheel of radius 1 (one unit = the radius, 30 to 50 m). The golden cabin sits on the rim at
// the angle α, counted from A(1; 0), anticlockwise positive, any number of turns. Parallel light from
// above throws its shadow on the ground: cos α. Parallel light from the side throws it on the tower: sin α.
//
// Angles are kept in degrees. By hand they are whole degrees, so special angles are exact; the only
// other values are lengths of rope: 1 rad = 180°/π, and 180 rad brought back to one turn.

// ---------- the circle ----------
export const toRad = deg => (deg * Math.PI) / 180;
export const toDeg = rad => (rad * 180) / Math.PI;

/** Whole degrees in [0, 360]. */
export const normDeg = deg => (Number.isFinite(deg) ? Math.min(360, Math.max(0, Math.round(deg))) : 0);

export const mod360 = deg => { const d = ((deg % 360) + 360) % 360; return d === 0 ? 0 : d; };
const AXIS = [0, 1, 0, -1]; // sin at 0°, 90°, 180°, 270°

/** sin, cos, tan of an angle in degrees. Exact 0 and ±1 on the axes; tan is null where undefined. */
export function trig(deg) {
  const d = mod360(deg);
  const onAxis = d % 90 === 0;
  const sin = onAxis ? AXIS[d / 90] : Math.sin(toRad(d));
  const cos = onAxis ? AXIS[(d / 90 + 1) % 4] : Math.cos(toRad(d));
  return { sin, cos, tan: cos === 0 ? null : sin === 0 ? 0 : sin / cos };
}

/** cot = cos / sin; null where sin is 0. */
export function cotOf(deg) {
  const { sin, cos } = trig(deg);
  return sin === 0 ? null : cos === 0 ? 0 : cos / sin;
}

/** Quadrant 1..4, or 0 when the point lies on an axis. */
export const quadrant = deg => {
  const d = mod360(deg);
  return d % 90 === 0 ? 0 : Math.floor(d / 90) + 1;
};

/** Signs (-1, 0, 1) of sin, cos, tan; tan is null where undefined. */
export const signs = deg => {
  const { sin, cos, tan } = trig(deg);
  return { sin: Math.sign(sin), cos: Math.sign(cos), tan: tan === null ? null : Math.sign(tan) };
};

/** Special angles: multiples of 30° and 45°. */
export const isSpecial = deg => {
  const d = mod360(deg);
  return d % 30 === 0 || d % 45 === 0;
};
export const SPECIAL = Array.from({ length: 24 }, (_, i) => i * 15).filter(isSpecial);

// reference angle -> [sin, cos, tan]
const TABLE = {
  0: ["0", "1", "0"],
  30: ["1/2", "√3/2", "√3/3"],
  45: ["√2/2", "√2/2", "1"],
  60: ["√3/2", "1/2", "√3"],
  90: ["1", "0", null],
};
const COT = { null: "0", 0: null, "√3/3": "√3", 1: "1", "√3": "√3/3" };

/** Exact values as text at a special angle (e.g. "−√3/2"), else null. tan is null where undefined. */
export function exact(deg) {
  if (!isSpecial(deg)) return null;
  const d = mod360(deg);
  const ref = d <= 90 ? d : d <= 180 ? 180 - d : d <= 270 ? d - 180 : 360 - d;
  const [sin, cos, tan] = TABLE[ref];
  const sign = signs(deg);
  const signed = (text, sg) => (text === null ? null : sg < 0 ? "−" + text : text);
  return { sin: signed(sin, sign.sin), cos: signed(cos, sign.cos), tan: signed(tan, sign.tan) };
}

/** Exact cot as text at a special angle; null where cot is undefined or the angle is not special. */
export function exactCot(deg) {
  const e = exact(deg);
  if (!e) return null;
  const text = COT[String(e.tan).replace("−", "")];
  return text === null ? null : (e.tan ?? "").startsWith("−") ? "−" + text : text;
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/** A whole number of degrees as a multiple of π: 60 -> "π/3", 270 -> "3π/2", 0 -> "0". */
export function piFraction(deg) {
  if (deg === 0) return "0";
  const g = gcd(Math.abs(deg), 180);
  const p = deg / g;
  const q = 180 / g;
  return `${p === 1 ? "" : p === -1 ? "−" : String(p).replace("-", "−")}π${q === 1 ? "" : "/" + q}`;
}

/** Whole degrees for a dragged angle, pulled to a special angle when within `tol` degrees. */
export function snap(deg, tol = 3) {
  const d = mod360(deg);
  const near = [Math.round(d / 30) * 30, Math.round(d / 45) * 45].sort((p, q) => Math.abs(p - d) - Math.abs(q - d))[0];
  return normDeg(Math.abs(near - d) <= tol ? near : d);
}

/** α = base + k·360° with 0° ≤ base < 360°. */
export function reduce(deg) {
  const base = mod360(deg);
  return { base, k: Math.round((deg - base) / 360) };
}

/** Whole turns actually made (never more than the angle), and what is left, both with the sign of α. */
export function turns(deg) {
  const full = Math.trunc(deg / 360) + 0;
  return { full, rest: deg - full * 360 };
}

/** Shortest way from one place on the rim to another, degrees in (−180, 180]. */
export function gap(from, to) {
  const d = mod360(to - from);
  return d > 180 ? d - 360 : d;
}

/** Length of the arc the cabin has travelled, metres: l = R·α with α in radians. */
export const arcLength = (radius, deg) => radius * Math.abs(toRad(deg));

/** Snap an angle of any size without losing its turns; `on` false only rounds to a whole degree. */
export function settle(deg, on = true) {
  if (!on) return Math.round(deg) + 0;
  const place = snap(deg);
  return Math.round(deg + gap(deg, place)) + 0;
}

// ---------- numbers as text ----------
/** Keep a formula on one line. */
const tied = text => text.replaceAll(" ", "\u00a0");
const vi = (n, digits) => n.toLocaleString("vi-VN", { maximumFractionDigits: digits }).replace("-", "−");
/** Rounded number, never "−0", and never rounded all the way to 0 or ±1 when it is not that. */
export function num(v, digits = 2) {
  for (let d = digits; ; d++) {
    const r = Math.round(v * 10 ** d) / 10 ** d + 0;
    if (d > 8 || Math.abs(r - v) < 1e-9 || (r !== 0 && Math.abs(r) !== 1)) return vi(r, d);
  }
}
/** Two different numbers with as many decimals as it takes to look different. */
export function pair(a, b, digits = 2) {
  for (let d = digits; d < 9; d++) if (num(a, d) !== num(b, d)) return [num(a, d), num(b, d)];
  return [num(a), num(b)];
}

export const degText = deg => (Number.isInteger(deg) ? `${vi(deg, 0)}°` : `${num(deg, 1)}°`);
const wholeRad = deg => { const r = Math.round(toRad(deg)); return r !== 0 && Math.abs(toRad(deg) - r) < 1e-9 ? r : null; };
/** The same angle in radians: "= π/6 rad", "≈ 0,87 rad", "= 1 rad". */
export const radText = deg =>
  isSpecial(deg) ? `= ${piFraction(deg)}${deg === 0 ? "" : " rad"}` : wholeRad(deg) !== null ? `= ${vi(wholeRad(deg), 0)} rad` : `≈ ${num(toRad(deg))} rad`;
/** "= 30°", "≈ 57,3°". */
export const degEq = deg => `${Number.isInteger(deg) ? "=" : "≈"} ${degText(deg)}`;
/** An angle on its own in the chosen unit: "30°" or "π/6". */
export const angle = (deg, unit) => (unit === "rad" ? radText(deg).replace(/^= /, "") : degText(deg));
/** The same with its sign, to follow a name: "= 30°", "= π/6 rad", "≈ 0,87 rad" (never "= ≈"). */
export const angleEq = (deg, unit) => (unit === "rad" ? radText(deg) : degEq(deg));

/** "= √3/2 ≈ 0,87", "= 1/2", "≈ 0,64" or "không xác định". */
export function valueText(deg, fn, digits = 2) {
  const v = fn === "cot" ? cotOf(deg) : trig(deg)[fn];
  if (v === null) return "không xác định";
  const e = fn === "cot" ? exactCot(deg) : exact(deg)?.[fn];
  if (!e) return `≈ ${num(v, digits)}`;
  return e.includes("√") ? `= ${e} ≈ ${num(v, digits)}` : `= ${e}`;
}
/** Only the value: "√3/2", "≈ 0,64". */
export const bareValue = (deg, fn) => exact(deg)?.[fn] ?? `≈ ${num(trig(deg)[fn])}`;

// ---------- related angles ----------
/** Four symmetries. `of` turns α into β; each is its own inverse. sin β and cos β in terms of α. */
export const RELATIONS = {
  bu: { n: 1, name: "bù nhau", of: a => 180 - a, deg: "180° − α", rad: "π − α", sin: ["sin", 1], cos: ["cos", -1], tan: -1, mirror: "trục đứng Oy" },
  doi: { n: 2, name: "đối nhau", of: a => -a, deg: "−α", rad: "−α", sin: ["sin", -1], cos: ["cos", 1], tan: -1, mirror: "trục ngang Ox" },
  pi: { n: 3, name: "hơn kém nhau π", of: a => 180 + a, deg: "180° + α", rad: "π + α", sin: ["sin", -1], cos: ["cos", -1], tan: 1, mirror: "tâm O" },
  phu: { n: 4, name: "phụ nhau", of: a => 90 - a, deg: "90° − α", rad: "π/2 − α", sin: ["cos", 1], cos: ["sin", 1], tan: 0, mirror: "đường chéo y = x" },
};
const REL_IDS = Object.keys(RELATIONS);
/** "sin(180° − α) = sin α". tan of phụ nhau becomes cot. */
export function identity(rel, fn, unit = "deg") {
  const r = RELATIONS[rel];
  const other = { tan: "cot", cot: "tan" };
  const [g, sg] = fn === "sin" || fn === "cos" ? r[fn] : r.tan === 0 ? [other[fn], 1] : [fn, r.tan];
  return tied(`${fn}(${r[unit]}) = ${sg < 0 ? "−" : ""}${g} α`);
}
/** Which symmetry, if any, takes place a to place b within `tol` degrees. */
export const relationOf = (a, b, tol) => REL_IDS.find(id => Math.abs(gap(b, RELATIONS[id].of(a))) <= tol) ?? null;

// ---------- the five jobs ----------
export const TOL = 5; // degrees: how far off still counts, in every job
export const MAX_DEG = 1080; // three turns each way by hand
export const RADIUS = { min: 30, max: 50, step: 5 }; // metres
export const ONE_RAD = toDeg(1);

export const JOBS = {
  shadow: { n: 1, label: "Hai bóng", steps: 4 },
  rope: { n: 2, label: "Sợi dây", steps: 4 },
  turn: { n: 3, label: "Nhiều vòng", steps: 4 },
  mirror: { n: 4, label: "Soi gương", steps: 4 },
  photo: { n: 5, label: "Ảnh bí ẩn", steps: 3 },
  free: { n: 6, label: "Tự do", steps: 1 },
};
export const JOB_IDS = Object.keys(JOBS);

// job 1: the places where one shadow has a given value
export const ORDERS = {
  2: { fn: "sin", at: [30, 150], v: "1/2" },
  3: { fn: "cos", at: [135, 225], v: "−√2/2" },
  4: { fn: "sin", at: [270], v: "−1" },
};
// job 3: three questions of the same kind for every step, a new one after a wrong guess
export const SPINS = [[750, 780, 765], [-60, -120, -150], [-405, -480, -390], [495, 390, 600]];
// job 4: where the golden cabin waits
export const GOLD = [30, 50, 120, 20];
// job 5: first the well-known angles, then one that needs the rulers
export const PHOTOS = [[150, 120, 135], [240, 300, 210], [200, 340, 110]];

/** Questions with ready answers. `ok` is the right one. */
const count = [["one", "1 chỗ"], ["two", "2 chỗ"], ["four", "4 chỗ"]];
export const QUESTIONS = {
  "shadow-1": { ok: "less", options: [["double", "Lên tới 1, gấp đôi"], ["less", "Chưa tới 1"], ["over", "Vượt quá 1"]] },
  "shadow-2": { ok: "two", options: count },
  "shadow-3": { ok: "two", options: count },
  "shadow-4": { ok: "one", options: count },
  "rope-1": { ok: "under", options: [["d45", "45°"], ["under", "Hơi kém 60°"], ["d60", "Đúng 60°"], ["d90", "90°"]] },
  "rope-2": { ok: "same", options: [["small", "Nhỏ hơn"], ["same", "Vẫn góc đó"], ["big", "Lớn hơn"]] },
  "rope-3": { ok: "bit", options: [["three", "Đúng 3 sợi"], ["bit", "Hơn 3 sợi một chút"], ["half", "3 sợi rưỡi"]] },
  "rope-4": { ok: "differ", options: [["same", "Cùng chỗ"], ["differ", "Khác chỗ"]] },
};
const question = s => QUESTIONS[`${s.job}-${s.step}`] ?? null;
const OPTION_IDS = [...new Set(Object.values(QUESTIONS).flatMap(q => q.options.map(o => o[0])))];

export const initialState = () => ({
  job: "shadow",
  step: 1,
  variant: 0, // which of the similar questions (jobs turn and photo)
  phase: "ask", // ask a guess | try it on the wheel | place the green marker | run (wheel spinning) | told
  guess: "none",
  found: 0, // job 1: bit i = place i of the order has been found
  deg: 30, // α of the golden cabin, degrees, turns included
  twin: 0, // green marker: the learner's flag or the second cabin, a place 0…359.99°
  placed: false, // the learner has put the marker somewhere
  radius: 50, // metres; one unit of length on both rulers
  unit: "deg", // "deg" | "rad"
  topLamp: true, // light from above: shadow on the ground, cos
  sideLamp: true, // light from the side: shadow on the tower, sin
  snap: true, // the wheel clicks into special angles
  extra: "none", // "tan" | "cot": draw that axis too
  glow: "gold", // colour of the lights on the wheel
  done: 0, // bit n−1 = job n finished
});

export const GLOWS = { gold: "Vàng ấm", mint: "Xanh ngọc", rose: "Hồng" };
export const spinOf = s => SPINS[s.step - 1]?.[s.variant] ?? 0;
export const photoOf = s => PHOTOS[s.step - 1]?.[s.variant] ?? 150;
export const relOf = s => REL_IDS[s.step - 1] ?? "bu";
/** How far the golden cabin may go in this step, degrees. */
export const limits = s => (s.job === "rope" && s.step < 4 ? [0, s.step === 3 ? 180 : ONE_RAD] : [-MAX_DEG, MAX_DEG]);

/** What the hand turns now: "gold", "twin", or null when the wheel is locked. */
export function handle(s) {
  if (s.phase === "run") return null;
  if (s.phase === "place") return "twin";
  if (s.job === "rope") return s.phase === "ask" ? null : "gold";
  if (s.job === "turn" || s.job === "photo") return null;
  if (s.job === "mirror") return s.phase === "told" ? "gold" : null;
  return "gold";
}
/** Does the green cabin throw shadows? A photo keeps them back until the lamps are on, and so does a first guess. */
export const twinLit = s => (s.job === "mirror" && (s.placed || s.phase !== "place")) || (s.job === "photo" && s.phase === "told");
/** The golden cabin is out of sight: only its two shadows are known. */
export const hidden = s => s.job === "photo" && s.phase === "place";

/** Put everything where step `step` begins. */
function begin(s, step, variant = 0) {
  Object.assign(s, { step, variant, guess: "none", found: 0, twin: START[s.job] ?? 0, placed: false, _judged: false });
  const asks = question(s) !== null;
  s.phase = s.job === "free" ? "try" : asks ? "ask" : "place";
  if (s.job === "shadow") s.deg = step === 1 ? 30 : 0;
  if (s.job === "rope") { s.deg = 0; s.radius = step === 2 ? 30 : 50; }
  if (s.job === "turn") s.deg = 0;
  if (s.job === "mirror") s.deg = GOLD[step - 1];
  if (s.job === "photo") s.deg = photoOf(s);
}

export function startJob(s, id) {
  const from = s.deg;
  s.job = JOB_IDS.includes(id) ? id : "free";
  s.topLamp = s.sideLamp = true;
  if (s.job !== "free") s.extra = "none";
  begin(s, 1);
  if (s.job === "free") s.deg = mod360(from);
}

/** Where the green marker waits before it is used: never the answer, never on the golden cabin. */
export const START = { turn: 90, mirror: 270, photo: 270 };
const goal = (name, data) => ({ name, kind: "goal", data });
const result = (name, data) => ({ name, kind: "result", data });
function finishStep(s) {
  s.phase = "told";
  const { n, steps } = JOBS[s.job];
  if (s.step < steps || s.done & (1 << (n - 1))) return [];
  s.done |= 1 << (n - 1);
  return [goal("mission-done", { mission: n })];
}

/** Turn the golden cabin (total angle, turns included), inside what the step allows. */
export function turnTo(s, deg) {
  if (handle(s) !== "gold" || !Number.isFinite(deg)) return false;
  const [lo, hi] = limits(s);
  s.deg = Math.min(hi, Math.max(lo, deg)) + 0;
  s._judged = false; // the hint about the last place no longer applies
  if (s.job === "mirror") s.twin = mod360(RELATIONS[relOf(s)].of(s.deg));
  return true;
}
/** Put the green marker at a place on the rim. */
export function markAt(s, deg) {
  if (handle(s) !== "twin" || !Number.isFinite(deg)) return false;
  s.twin = mod360(deg);
  return true;
}

/** The learner lets go of what was turned: judge it. Returns what is worth telling the host. */
export function letGo(s) {
  const what = handle(s);
  if (what === "twin") {
    s.placed = true;
    if (s.job !== "mirror") return [];
    const goalAt = mod360(RELATIONS[relOf(s)].of(s.deg));
    if (Math.abs(gap(s.twin, goalAt)) > TOL) return [];
    s.twin = goalAt;
    s.phase = "ask";
    return [];
  }
  if (what !== "gold" || s.phase !== "try") return [];
  if (s.job === "shadow" && s.step === 1) {
    if (Math.abs(gap(s.deg, 60)) > TOL) return [];
    s.deg += gap(s.deg, 60);
    return finishStep(s);
  }
  if (s.job === "shadow") {
    const { at } = ORDERS[s.step];
    const i = at.findIndex((d, j) => !(s.found & (1 << j)) && Math.abs(gap(s.deg, d)) <= TOL);
    s._judged = i < 0;
    if (i < 0) return [];
    s.deg += gap(s.deg, at[i]);
    s.found |= 1 << i;
    const out = [goal("place-found", { deg: at[i], order: s.step - 1 })];
    return s.found === (1 << at.length) - 1 ? [...out, ...finishStep(s)] : out;
  }
  if (s.job === "rope" && s.step < 4) {
    const [, hi] = limits(s);
    if (hi - s.deg > 2) return []; // pulled (almost) tight: take up the slack
    s.deg = hi;
    return [result("rope-measured", { radius: s.radius, arc: arcLength(s.radius, hi), deg: hi }), ...finishStep(s)];
  }
  return [];
}

/** Buttons of the card. The same ids work in the scene and in the panel. */
export function act(s, id) {
  if (id === "unit") { s.unit = s.unit === "deg" ? "rad" : "deg"; return []; } // the unit button is always there
  if (!card(s).actions.some(a => a.id === id && !a.off)) return [];
  if (id === "next") {
    if (s.step < JOBS[s.job].steps) begin(s, s.step + 1);
    else startJob(s, JOB_IDS[JOB_IDS.indexOf(s.job) + 1]);
    return [];
  }
  if (id === "again") { begin(s, s.step, (s.variant + 1) % 3); return []; }
  if (id === "tan" || id === "cot") { s.extra = s.extra === id ? "none" : id; return []; }
  if (id === "size") { s.radius = s.radius >= RADIUS.max ? RADIUS.min : Math.min(RADIUS.max, s.radius + 10); return []; }
  if (id === "go") {
    if (s.job === "turn") { s.phase = "run"; return []; }
    const right = isRight(s);
    const out = [result("photo-checked", { deg: photoOf(s), guess: s.twin, correct: right ? 1 : 0 })];
    if (right) return [...out, ...finishStep(s)];
    s.phase = "told";
    return out;
  }
  const [kind, value] = id.split(":");
  if (kind === "guess") {
    s.guess = value;
    const q = question(s);
    const out = [result("guessed", { question: (JOBS[s.job].n - 1) * 4 + s.step, choice: q.options.findIndex(o => o[0] === value) + 1, correct: value === q.ok ? 1 : 0 })];
    s.phase = s.job === "rope" && s.step === 4 ? "run" : "try";
    if (s.job === "shadow") { s.deg = s.step === 1 ? 30 : 0; s._judged = false; }
    return out;
  }
  if (kind === "formula") {
    s.guess = value;
    if (value !== relOf(s)) return [];
    return [goal("relation-found", { relation: RELATIONS[value].n, alpha: s.deg, beta: s.twin }), ...finishStep(s)];
  }
  return [];
}

/** Total angle the wheel makes while it runs by itself. */
export const runAngle = s => (s.job === "rope" ? toDeg(180) : spinOf(s));

/** The wheel has stopped after a run. */
export function land(s) {
  if (s.phase !== "run") return [];
  const total = runAngle(s);
  if (s.job === "rope") { s.deg = mod360(total); return finishStep(s); }
  s.deg = total;
  const right = isRight(s);
  const out = [result("spin-ended", { deg: total, place: mod360(total), guess: s.twin, correct: right ? 1 : 0 })];
  if (right) return [...out, ...finishStep(s)];
  s.phase = "told";
  return out;
}

/** Was the learner's guess right? null when there is nothing to judge. */
export function isRight(s) {
  if (s.job === "turn") return Math.abs(gap(s.twin, spinOf(s))) <= TOL;
  if (s.job === "photo") return Math.abs(gap(s.twin, photoOf(s))) <= TOL;
  const q = question(s);
  return q && s.guess !== "none" ? s.guess === q.ok : null;
}

// ---------- words ----------
const ROMAN = ["", "I", "II", "III", "IV"];
export const quadrantName = deg => {
  const q = quadrant(deg);
  return q ? `Góc phần tư ${ROMAN[q]}` : `Trên trục ${mod360(deg) % 180 === 0 ? "Ox" : "Oy"}`;
};
/** "Bên phải trục Oy, phía trên trục Ox: cos > 0, sin > 0." */
export function placeText(deg) {
  const g = signs(deg);
  const sg = v => (v > 0 ? "> 0" : v < 0 ? "< 0" : "= 0");
  if (!quadrant(deg)) return `Cabin nằm ${quadrantName(deg).replace("Trên", "trên")} nên không thuộc góc phần tư nào: cos α ${sg(g.cos)}, sin α ${sg(g.sin)}.`;
  return `${quadrantName(deg)}: cabin ở bên ${g.cos > 0 ? "phải" : "trái"}, ${g.sin > 0 ? "cao" : "thấp"} hơn tâm O. cos α ${sg(g.cos)}, sin α ${sg(g.sin)}.`;
}
/** "750° = 30° + 2 · 360°", in degrees or in radians. */
export function reduceText(deg, unit = "deg") {
  const { base, k } = reduce(deg);
  const n = k < 0 ? `(${vi(k, 0)})` : vi(k, 0);
  return tied(unit === "rad" ? `${piFraction(deg)} = ${piFraction(base)} + ${n} · 2π` : `${degText(deg)} = ${degText(base)} + ${n} · 360°`);
}
/** How a turn is made, in words. */
export function turnText(deg) {
  const { full, rest } = turns(deg);
  const n = Math.abs(full), r = degText(Math.abs(rest));
  if (deg >= 0) return n === 0 ? `Quay ${r}.` : rest === 0 ? `Quay đủ ${n} vòng thì về đúng A.` : `Quay ${n} vòng thì về lại A, rồi thêm ${r}.`;
  if (n === 0) return `Góc âm: quay ${r} cùng chiều kim đồng hồ, tới chỗ của ${degText(mod360(deg))}.`;
  return rest === 0 ? `Góc âm: ${n} vòng cùng chiều kim đồng hồ, về đúng A.` : `Góc âm: ${n} vòng cùng chiều kim đồng hồ về A, rồi thêm ${r} nữa, tới chỗ của ${degText(mod360(deg))}.`;
}
const spinName = s => (s.step === 4 ? `${piFraction(spinOf(s))} rad` : degText(spinOf(s)));

/** Released, but not where the order wants it: say what to change. */
export function searchHint(s) {
  const { fn, at, v } = ORDERS[s.step];
  if (at.some((d, i) => s.found & (1 << i) && Math.abs(gap(s.deg, d)) <= TOL)) return "";
  const now = trig(s.deg);
  const want = trig(at[0])[fn];
  const other = fn === "sin" ? "cos" : "sin";
  if (Math.abs(now[other] - want) < 1e-9 && Math.abs(now[fn] - want) > 1e-9)
    return fn === "cos" ? `Ở đây bóng trên tháp là ${v}, đó là sin. Việc này cần cos: bóng trên mặt đất.` : `Ở đây bóng trên mặt đất là ${v}, đó là cos. Việc này cần sin: bóng trên tháp.`;
  const [a, b] = pair(now[fn], want);
  const sign = isSpecial(s.deg) ? "=" : "≈"; // whole degrees: exact only at the special angles
  const way = fn === "sin" ? (now.sin > want ? "Cần thấp hơn" : "Cần cao hơn") : now.cos > want ? "Bóng cần sang trái" : "Bóng cần sang phải";
  return `${fn} α ${sign} ${exact(s.deg)?.[fn] ?? a}, chưa phải ${v}${v.includes("√") ? ` ≈ ${b}` : ""}. ${way}.`;
}

/** Green cabin put down in the wrong place. */
export function mirrorHint(s) {
  const rel = relOf(s);
  if (Math.abs(gap(s.twin, s.deg)) <= TOL && rel !== "phu") return "Đặt trùng cabin vàng thì bóng nào cũng trùng. Tìm một chỗ khác.";
  const a = trig(s.deg), b = trig(s.twin);
  const same = (x, y) => Math.abs(x - y) < 1e-9;
  /** "sin β ≈ 0,77, còn sin α = 1/2", with enough decimals to tell the two apart. */
  const both = fn => {
    let d = 2;
    while (d < 8 && num(a[fn], d) === num(b[fn], d)) d++;
    return `${fn} β ${valueText(s.twin, fn, d)}, còn ${fn} α ${valueText(s.deg, fn, d)}`;
  };
  if (rel === "bu") return `Cabin xanh đang ${b.sin > a.sin ? "cao" : "thấp"} hơn: ${both("sin")}.`;
  if (rel === "doi") return `Bóng xanh đang ở bên ${b.cos > a.cos ? "phải" : "trái"} bóng vàng: ${both("cos")}.`;
  if (rel === "pi") {
    if (same(b.sin, -a.sin)) return "Trên tháp, hai bóng đã đối nhau. Trên mặt đất thì chưa.";
    if (same(b.cos, -a.cos)) return "Trên mặt đất, hai bóng đã đối nhau. Trên tháp thì chưa.";
    return `Cần cos β ${valueText(180 + s.deg, "cos")} và sin β ${valueText(180 + s.deg, "sin")}. Bóng xanh chưa tới đó.`;
  }
  return `Cần sin β = cos α ${valueText(s.deg, "cos")} và cos β = sin α ${valueText(s.deg, "sin")}.`;
}

/** The learner's place in a photo job was wrong: which shadow does not fit? */
export function photoHint(s) {
  const t = photoOf(s);
  const rel = relationOf(t, s.twin, TOL);
  const at = `Cabin thật ở ${angle(t, s.unit)}.`;
  const side = trig(t).cos > 0 ? "phải" : "trái";
  const level = trig(t).sin > 0 ? "cao" : "thấp";
  if (rel === "doi") return `${at} Bóng trên đất của em khớp, bóng trên tháp thì ngược dấu: cabin phải ${level} hơn tâm O.`;
  if (rel === "bu") return `${at} Bóng trên tháp của em khớp, bóng trên đất thì ngược dấu: cabin phải ở bên ${side}.`;
  if (rel === "pi") return `${at} Cả hai bóng của em đều ngược dấu. Xem lại dấu của cos và sin.`;
  if (rel === "phu") return `${at} Em đã đổi vai hai bóng: trên đất là cos, trên tháp là sin.`;
  return `${at} cos α ${signs(t).cos > 0 ? "> 0" : "< 0"} nên ở bên ${side}; sin α ${signs(t).sin > 0 ? "> 0" : "< 0"} nên ${level} hơn tâm O.`;
}

const NEXT = { id: "next", label: "Tiếp", primary: true };
const conditions = {
  bu: ["Hai cabin cao bằng nhau", "Đặt cabin xanh ở một chỗ khác cabin vàng mà vẫn cao bằng nó."],
  doi: ["Hai bóng trên đất trùng nhau", "Đặt cabin xanh ở một chỗ khác, sao cho hai bóng trên mặt đất trùng nhau."],
  pi: ["Cả hai cặp bóng đều đối nhau", "Đặt cabin xanh sao cho sin β = −sin α và cos β = −cos α."],
  phu: ["Hai bóng đổi vai", "Đặt cabin xanh sao cho sin β = cos α và cos β = sin α."],
};

/** Title, text and buttons of the card for the state as it is. tone: "" | "good" | "warn". */
export function card(s) {
  const q = question(s);
  const steps = JOBS[s.job].steps;
  const last = s.step >= steps;
  const nextLabel = !last ? "Tiếp" : s.job === "photo" ? "Quay tự do" : `Sang việc ${JOBS[s.job].n + 1}`;
  const next = { ...NEXT, label: nextLabel };
  const guesses = () => q.options.map(([id, label]) => ({ id: `guess:${id}`, label }));
  const right = isRight(s);
  const lead = right === null ? "" : right ? "Đúng! " : "Khác với em đoán. ";
  const told = text => ({ text: lead + text, actions: [next], tone: right === false ? "warn" : "good" });
  const mine = q && s.guess !== "none" ? q.options.find(o => o[0] === s.guess)?.[1] : "";
  let c;

  if (s.job === "shadow") {
    const title = ["Góc gấp đôi, cao gấp đôi?", "Độ cao 1/2: mấy chỗ?", "cos α = −√2/2: mấy chỗ?", "sin α = −1: mấy chỗ?"][s.step - 1];
    if (s.step === 1) {
      if (s.phase === "ask") c = { text: "Ở 30°, bóng cabin trên tháp ở vạch 1/2: đó là sin 30°. Quay tới 60°, góc gấp đôi, thì bóng lên tới đâu?", actions: guesses() };
      else if (s.phase === "try") c = { text: `Em đoán: ${mine.toLowerCase()}. Giờ kéo cabin vàng tới 60° rồi thả ra.`, actions: [] };
      else c = told("sin 60° = √3/2 ≈ 0,87, chưa gấp đôi 1/2. Càng gần đỉnh, cabin càng đi ngang nhiều, lên cao ít.");
    } else {
      const { at } = ORDERS[s.step];
      const n = at.filter((_, i) => s.found & (1 << i)).length;
      const ask = {
        2: "Độ cao đo từ tâm O, lấy bán kính làm đơn vị: đó là sin α. Trên cả vòng, có mấy chỗ sin α = 1/2?",
        3: "cos α là bóng trên mặt đất: bên phải O là dương, bên trái là âm. Có mấy chỗ cos α = −√2/2?",
        4: "Tới đó, bóng trên tháp chạm vạch −1. Trên cả vòng có mấy chỗ như vậy?",
      }[s.step];
      if (s.phase === "ask") c = { text: ask, actions: guesses() };
      else if (s.phase === "try") {
        const hint = s._judged ? searchHint(s) : "";
        c = {
          text: hint || (n ? `Đã thấy ${n} chỗ. Vẫn còn chỗ nữa, tìm tiếp nhé.` : `Em đoán ${mine}. Quay cabin tới chỗ có ${ORDERS[s.step].fn} α = ${ORDERS[s.step].v} rồi thả ra (lệch tới ${TOL}° vẫn tính).`),
          actions: [], tone: hint ? "warn" : n ? "good" : "",
        };
      } else c = told({
        2: "Có 2 chỗ: 30° và 150°. Hai chỗ đối xứng qua trục đứng Oy, nên sin 150° = sin 30°.",
        3: "Có 2 chỗ: 135° và 225°, đối xứng qua trục ngang Ox. cos là số đo ngang, không phải độ cao.",
        4: "Chỉ 1 chỗ: 270°, cũng là −90°. Bán kính là 1 nên sin và cos luôn nằm từ −1 đến 1.",
      }[s.step]);
    }
    c.title = title;
  } else if (s.job === "rope") {
    c = { title: ["Dây dài đúng một bán kính", "Vòng quay cỡ khác", "Nửa vòng dài mấy sợi?", "Có phải π = 180?"][s.step - 1] };
    const r = `${s.radius} m`;
    if (s.phase === "ask") Object.assign(c, {
      text: [
        `Dây dài ${r}, nằm dọc OA, một đầu buộc vào cabin. Kéo cabin đi, dây rời OA nằm lên vành. Hết dây thì cabin ở góc nào?`,
        `Vòng này bán kính ${r}, dây cũng ${r}: vẫn đúng một bán kính. Hết dây ở góc nào so với góc ≈ 57,3° lúc nãy?`,
        "Mỗi sợi dài đúng một bán kính. Nối các sợi dọc theo vành, từ A tới 180°, thì cần mấy sợi?",
        "Bình viết: π = 180. Nếu đúng, quay 180 rad phải dừng cùng chỗ với quay 180°. Em nghĩ sao?",
      ][s.step - 1], actions: guesses(),
    });
    else if (s.phase === "try") Object.assign(c, {
      text: s.step === 3 ? "Kéo cabin từ A tới 180°, đếm số sợi dây nằm trên vành." : `Em đoán: ${mine.toLowerCase()}. Kéo cabin ngược chiều kim đồng hồ cho tới khi hết dây.`, actions: [],
    });
    else if (s.phase === "run") Object.assign(c, { text: "Vòng quay đang quay 180 rad…", actions: [] });
    else Object.assign(c, told([
      "Hết dây ở ≈ 57,3°. Cung dài đúng một bán kính: góc đó là 1 rađian. Ở 60°, đoạn thẳng nối tới A mới bằng bán kính; cung thì dài hơn.",
      `Vẫn ≈ 57,3°. Bán kính và dây dài ngắn theo cùng tỉ lệ, nên 1 rađian không phụ thuộc cỡ vòng quay. Bấm Đổi cỡ vòng để thử.`,
      "Cần π ≈ 3,14 sợi. Vậy 180° = π rad. Đổi độ ra rađian: nhân với π/180.",
      "180 rad ≈ 28 vòng và 233,2°, khác hẳn 180°. Số π chỉ khoảng 3,14. Viết đúng: 180° = π rad, có đơn vị.",
    ][s.step - 1]));
    if (s.step === 2 && s.phase === "told") c.actions = [{ id: "size", label: "Đổi cỡ vòng" }, next];
  } else if (s.job === "turn") {
    const d = spinOf(s);
    c = { title: `Quay ${spinName(s)}, dừng ở đâu?` };
    if (s.phase === "place") Object.assign(c, {
      text: `Cabin xuất phát từ A. ${s.placed ? "Cờ xanh là chỗ em đoán. Bấm nút để vòng quay chạy." : `${d < 0 ? "Góc âm là quay cùng chiều kim đồng hồ. " : ""}Kéo cờ xanh tới chỗ em đoán nó dừng (lệch tới ${TOL}° vẫn đúng).`}`,
      actions: [{ id: "go", label: s.placed ? `Quay ${spinName(s)}` : "Đặt cờ trước đã", primary: true, off: !s.placed }],
    });
    else if (s.phase === "run") Object.assign(c, { text: `Vòng quay đang quay ${spinName(s)}…`, actions: [] });
    else {
      const where = right ? "Đúng chỗ! " : `Cờ ở ${degText(s.twin)}, cabin dừng ở ${degText(mod360(d))}. `;
      Object.assign(c, {
        text: `${where}${s.step === 4 ? `${piFraction(d)} rad = ${degText(d)}. ` : ""}${turnText(d)} ${s.step === 4 ? `${reduceText(d, "rad")}.` : `${reduceText(d)}.`}`,
        actions: [right ? next : { id: "again", label: "Thử câu tương tự", primary: true }], tone: right ? "good" : "warn",
      });
    }
  } else if (s.job === "mirror") {
    const rel = relOf(s), r = RELATIONS[rel];
    c = { title: conditions[rel][0] };
    const forms = () => REL_IDS.map(id => ({ id: `formula:${id}`, label: `β = ${RELATIONS[id][s.unit]}` }));
    if (s.phase === "place") Object.assign(c, { text: s.placed ? `${mirrorHint(s)}` : `${conditions[rel][1]} Đoán trước, thả ra mới thấy bóng của nó.`, tone: s.placed ? "warn" : "", actions: [] });
    else if (s.phase === "ask") {
      const wrong = s.guess in RELATIONS && s.guess !== rel;
      const w = wrong ? RELATIONS[s.guess] : null;
      Object.assign(c, {
        text: wrong ? `${w[s.unit]} ${angleEq(w.of(s.deg), s.unit)}${sameNote(w.of(s.deg), s.unit)}, nhưng cabin xanh ở ${angle(s.twin, s.unit)}. Thử công thức khác.`
          : `Khớp rồi! α ${angleEq(s.deg, s.unit)}, cabin xanh ở β ${angleEq(s.twin, s.unit)}${rel === "doi" ? ` (cũng là ${angle(s.twin - 360, s.unit)})` : ""}. Tính β từ α bằng cách nào?`,
        tone: wrong ? "warn" : "good", actions: forms(),
      });
    } else Object.assign(c, {
      text: `${rel === "pi" ? "Hai cabin đối xứng qua tâm O" : `Gương là ${r.mirror}`}: ${identity(rel, "sin", s.unit)}, ${identity(rel, "cos", s.unit)}. Quay cabin vàng xem có góc nào sai không.`,
      tone: "good", actions: [next],
    });
  } else if (s.job === "photo") {
    const t = photoOf(s);
    c = { title: `Ảnh ${s.step}: cabin ở đâu?` };
    if (s.phase === "place") Object.assign(c, {
      text: s.placed ? `Em đặt cabin ở ${angle(s.twin, s.unit)}. Bật đèn để so hai bóng.` : `Mất điện! Ảnh chỉ còn hai bóng: cos α ${valueText(t, "cos")}, sin α ${valueText(t, "sin")}. Kéo cabin xanh tới chỗ của nó.`,
      actions: [{ id: "go", label: s.placed ? "Bật đèn" : "Đặt cabin trước đã", primary: true, off: !s.placed }],
    });
    else Object.assign(c, {
      text: right ? `Đúng! α ${angleEq(t, s.unit)}, thêm bớt cả vòng cũng được. Chỉ biết một bóng thì còn hai chỗ; biết cả hai thì chỉ còn một chỗ.` : photoHint(s),
      actions: [right ? next : { id: "again", label: "Thử ảnh khác", primary: true }], tone: right ? "good" : "warn",
    });
  } else {
    const { base, k } = reduce(s.deg);
    const far = k !== 0 ? ` α cùng chỗ với ${angle(base, s.unit)}.` : "";
    let more = "";
    if (s.extra !== "none") {
      const v = valueText(s.deg, s.extra);
      const [zero, axis] = s.extra === "tan" ? ["cos α", "trục tang"] : ["sin α", "trục côtang"];
      more = v === "không xác định" ? ` ${s.extra} α không xác định: ${zero} = 0, tia song song với ${axis}.` : ` ${s.extra} α ${v}.`;
    }
    c = {
      title: "Quay tùy ý",
      text: placeText(s.deg) + far + more,
      actions: [{ id: "unit", label: s.unit === "deg" ? "Đổi sang rad" : "Đổi sang độ" }, { id: "tan", label: "tan", on: s.extra === "tan" }, { id: "cot", label: "cot", on: s.extra === "cot" }],
    };
  }
  const tie = q => q.replace(/ (=|≈|<|>|\+|−|·) /g, "\u00a0$1\u00a0").replace(/(sin|cos|tan|cot) (?=[α-ω\d])/g, "$1\u00a0");
  return { tone: "", ...c, text: tie(c.text), title: tie(c.title), step: s.step, steps };
}
/** "−30° (cùng chỗ với 330°)" when an answer leaves the first turn. */
function sameNote(deg, unit) {
  return deg < 0 || deg >= 360 ? ` (cùng chỗ với ${angle(mod360(deg), unit)})` : "";
}

// ---------- untrusted state ----------
const whole = (v, lo, hi, or) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : or);
const oneOf = (list, v, or) => (typeof v === "string" && list.includes(v) ? v : or);

/** Keep only known keys, and only a combination the learner could really have reached. */
export function sanitize(incoming, base = initialState()) {
  const s = { ...base };
  const from = incoming && typeof incoming === "object" ? incoming : {};
  s.job = oneOf(JOB_IDS, from.job, base.job);
  begin(s, whole(from.step, 1, JOBS[s.job].steps, 1), whole(from.variant, 0, 2, 0));
  if (s.job !== "turn" && s.job !== "photo") s.variant = 0;
  for (const key of ["topLamp", "sideLamp", "snap"]) if (typeof from[key] === "boolean") s[key] = from[key];
  s.unit = oneOf(["deg", "rad"], from.unit, base.unit);
  s.glow = oneOf(Object.keys(GLOWS), from.glow, base.glow);
  s.extra = s.job === "free" ? oneOf(["none", "tan", "cot"], from.extra, "none") : "none";
  if (typeof from.radius === "number") s.radius = Math.round(whole(from.radius, RADIUS.min, RADIUS.max, s.radius) / RADIUS.step) * RADIUS.step;
  s.done = whole(from.done, 0, 31, 0);
  const deg = typeof from.deg === "number" && Number.isFinite(from.deg) ? Math.min(MAX_DEG, Math.max(-MAX_DEG, from.deg)) : null;
  const twin = typeof from.twin === "number" && Number.isFinite(from.twin) ? Math.round(mod360(from.twin)) % 360 : null;
  const q = question(s);
  const guess = oneOf(q ? q.options.map(o => o[0]) : REL_IDS, from.guess, "none");
  const phase = oneOf(["ask", "try", "place", "told"], from.phase, s.phase);
  const near = (v, exactOnes) => exactOnes.find(x => Math.abs(x - v) < 0.01) ?? Math.round(v) + 0;

  if (s.job === "free") s.deg = deg === null ? 30 : near(deg, []);
  else if (q) {
    if ((phase === "try" || phase === "told") && guess !== "none") { s.guess = guess; s.phase = phase; }
    if (s.job === "rope" && s.step === 4 && s.phase === "try") { s.phase = "ask"; s.guess = "none"; }
    const all = s.job === "shadow" && s.step > 1 ? (1 << ORDERS[s.step].at.length) - 1 : 0;
    if (s.phase === "told") s.found = all;
    else if (s.phase === "try" && all) { s.found = whole(from.found, 0, 3, 0) & all; if (s.found === all) s.found = 0; }
    if (s.job === "shadow" && deg !== null) s.deg = near(deg, []);
    if (s.job === "rope") s.deg = s.phase === "ask" ? 0 : s.step === 4 ? mod360(toDeg(180)) : s.phase === "told" ? limits(s)[1] : Math.min(limits(s)[1], Math.max(0, near(deg ?? 0, [ONE_RAD])));
    if (s.job === "rope" && s.phase === "try" && limits(s)[1] - s.deg <= 2) s.deg = 0; // tight but not judged: start again
  } else if (s.job === "mirror") {
    const rel = RELATIONS[relOf(s)];
    if (phase === "told" && guess === relOf(s)) { s.phase = "told"; s.guess = guess; if (deg !== null) s.deg = near(deg, []); }
    else if (phase === "ask") { s.phase = "ask"; s.guess = guess === relOf(s) ? "none" : guess; }
    if (s.phase !== "place") { s.placed = true; s.twin = mod360(rel.of(s.deg)); }
    else if (from.placed === true && twin !== null && Math.abs(gap(twin, rel.of(s.deg))) > TOL) { s.placed = true; s.twin = twin; }
  } else {
    if (from.placed === true && twin !== null) { s.placed = true; s.twin = twin; }
    if (phase === "told" && s.placed) { s.phase = "told"; s.deg = s.job === "turn" ? spinOf(s) : photoOf(s); }
  }
  return s;
}
