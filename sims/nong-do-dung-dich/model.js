// How strong is a solution, and what changes it? The solution room of a sea turtle hospital, run by Dr Octopus.
//   C% = m_ct / m_dd · 100 %   with m_dd = m_ct + m_nước        C_M = n / V, V = volume of the solution
//
// Two conventions, both named on screen where they are used:
//  - job "free" (at 25 °C): water has 1 g/mL and the volume of the solution is taken to be the volume of the water;
//  - job "flask": the solute does take up room, so there V is the real final volume and nothing is assumed about it.
// Every number and every sentence on screen is made here.

// ---------- a solid in water at 25 °C (job "free", and the sea water of job "sun") ----------
// molarMass in g/mol; solubility in g of (anhydrous) solute per 100 g of water at 25 °C, rounded.
// tint: how strongly one mol/L colours the solution (0 = colourless).
export const SOLUTES = {
  nacl: { formula: "NaCl", name: "muối ăn", molarMass: 58.5, solubility: 36, rgb: [150, 170, 190], tint: 0, solid: "#ffffff" },
  saccharose: { formula: "C₁₂H₂₂O₁₁", name: "đường saccharose", molarMass: 342, solubility: 207, rgb: [150, 170, 190], tint: 0, solid: "#fffdf2" },
  cuso4: { formula: "CuSO₄", name: "copper(II) sulfate", molarMass: 160, solubility: 22, rgb: [23, 111, 224], tint: 1.1, solid: "#2a62c9" },
  kmno4: { formula: "KMnO₄", name: "thuốc tím", molarMass: 158, solubility: 7.6, rgb: [122, 16, 128], tint: 9, solid: "#3a123f" },
  naoh: { formula: "NaOH", name: "sodium hydroxide", molarMass: 40, solubility: 100, rgb: [150, 170, 190], tint: 0, solid: "#ffffff" },
};
export const LIMITS = { added: [0, 300], water: [20, 500] };
export const WATER_STEP = 20; // mL per press of the evaporate / add-water buttons
export const SCOOP = 10; // g of solute per scoop

const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
const own = (table, key) => typeof key === "string" && Object.hasOwn(table, key);
export const soluteOf = s => (own(SOLUTES, s.solute) ? SOLUTES[s.solute] : SOLUTES.cuso4);

/** Largest mass of solute (g) that `water` mL of water dissolves at 25 °C. */
export const maxDissolved = (solute, water) => (solute.solubility * water) / 100;

/** All amounts in the beaker. Masses in g, volume in L, cM in mol/L, cPercent in %. */
export function solution(s) {
  const solute = soluteOf(s);
  const added = Math.max(0, s.added);
  const water = Math.max(0, s.water);
  const cap = maxDissolved(solute, water);
  const dissolved = Math.min(added, cap);
  const solid = added - dissolved; // undissolved excess at the bottom
  const mass = dissolved + water; // the solid at the bottom is not part of the solution
  const mol = dissolved / solute.molarMass;
  const volume = water / 1000;
  return {
    solute,
    cap,
    dissolved,
    solid,
    mass,
    mol,
    volume,
    cPercent: mass > 0 ? (dissolved / mass) * 100 : 0, // C% = m_ct / m_dd · 100%
    cM: volume > 0 ? mol / volume : 0, // C_M = n / V
    saturated: added > 0 && added >= cap - 1e-9,
  };
}

/** 0 (colourless) … 1 (deepest): the colour deepens with concentration and levels off. */
export const colorDepth = s => 1 - Math.exp(-soluteOf(s).tint * solution(s).cM);

export function addWater(s, mL = WATER_STEP) {
  s.water = clamp(s.water + mL, LIMITS.water);
  return s;
}
export const evaporate = (s, mL = WATER_STEP) => addWater(s, -mL);
export function addSolute(s, g = SCOOP) {
  s.added = clamp(s.added + g, LIMITS.added);
  return s;
}
export const canHalve = s => s.water / 2 >= LIMITS.water[0];
/** Pour half of the solution away: half of the water and half of the dissolved solute go; solid at the bottom stays. */
export function halve(s) {
  if (!canHalve(s)) return null;
  const c = solution(s);
  const out = { solute: c.dissolved / 2, water: s.water / 2 };
  s.water -= out.water;
  s.added = c.dissolved - out.solute + c.solid;
  return out;
}

/**
 * Call when the amounts have settled. Returns true the first time the solution is saturated in this
 * session (until reset), so the goal is reported once, not on every crossing.
 */
export function crossedIntoSaturation(s) {
  if (s.saturationReported || !solution(s).saturated) return false;
  s.saturationReported = true;
  return true;
}

// The notebook of job "free": which way did a change move the strength?
export const FINDS = { d: "Đặc hơn", l: "Loãng đi", k: "Không đổi" };
/** "d" stronger, "l" weaker, "k" unchanged; null when nothing was changed or one of the two is only water. */
export function compare(before, after) {
  if (before.solute !== after.solute || (before.added === after.added && before.water === after.water)) return null;
  const a = solution(before).cPercent, b = solution(after).cPercent;
  if (!(a > 0) || !(b > 0)) return null;
  return Math.abs(a - b) < 1e-9 * Math.max(a, b) ? "k" : b > a ? "d" : "l";
}
export function note(s, kind) {
  if (!own(FINDS, kind) || s.found.includes(kind)) return false;
  s.found = [...s.found, kind].sort().join("");
  return true;
}

// ---------- numbers as text ----------
const formats = {}; // building a formatter is slow, using one is not
/** Decimal comma, at most `digits` decimals. */
export function num(n, digits = 1) {
  const f = (formats[digits] ??= new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits, useGrouping: false }));
  return f.format(Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n + Math.sign(n) * 1e-9).replace("-", "−");
}
const same = (a, b) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
/** "= 5" when the printed number is exact, "≈ 9,1" when it was rounded. */
const eq = (x, digits = 1) => `${same(x, Number(x.toFixed(digits))) ? "=" : "≈"} ${num(x, digits)}`;
export const pct = (x, digits = 1) => `${num(x, digits)}\u00a0%`;
export const eqPct = (x, digits = 1) => `${eq(x, digits)}\u00a0%`;
/** Fewest decimals (from `digits` on) that keep two different values apart when printed. */
export function apart(a, b, digits = 1, most = 5) {
  while (digits < most && !same(a, b) && num(a, digits) === num(b, digits)) digits++;
  return digits;
}

// ---------- the jobs ----------
export const JOBS = {
  same: { no: 1, tab: "Mặn hơn?", label: "1. Bình nào mặn hơn?" },
  ten: { no: 2, tab: "Đúng 10\u00a0%", label: "2. Pha đúng 10\u00a0%" },
  dilute: { no: 3, tab: "Pha loãng", label: "3. Pha loãng nước cho rùa" },
  mix: { no: 4, tab: "Trộn", label: "4. Trộn hai xô nước muối" },
  sun: { no: 5, tab: "Phơi nắng", label: "5. Phơi nắng nước biển" },
  flask: { no: 6, tab: "Đúng vạch", label: "6. Nồng độ mol: đúng vạch" },
  free: { no: 7, tab: "Tự pha", label: "7. Tự pha và sổ tay" },
};
export const JOB_IDS = Object.keys(JOBS);

// 1. Two jugs, [g salt, g water]. The big one is then drained to exactly one half.
export const PAIRS = [
  { a: [10, 190], b: [20, 380] },
  { a: [30, 170], b: [40, 360] },
  { a: [10, 190], b: [32, 368] },
];
export const BIG = 400; // g, the big jug
export const HALF = BIG / 2;
const pairOf = s => PAIRS[s.pair - 1] ?? PAIRS[0];
export const strength = (solute, water) => (solute + water > 0 ? (100 * solute) / (solute + water) : 0);
/** What is in a jug now: [g salt, g water]. Draining takes salt and water in the same proportion. */
export function jug(s, id) {
  const p = pairOf(s);
  return id === "a" ? p.a : p.b.map(m => (m * s.left) / BIG);
}
export const jugStrength = (s, id) => strength(...jug(s, id));
export function dip(s, id) { // put the float into a jug
  if (s.g1 === "none" || !["a", "b"].includes(id) || s.tested.includes(id)) return false;
  s.tested = [...s.tested, id].sort().join("");
  return true;
}
export function drain(s, g) {
  if (s.g2 === "none" || s.left <= HALF) return 0;
  const before = s.left;
  s.left = Math.max(HALF, Math.round((s.left - g) / 5) * 5);
  return before - s.left;
}

// 2. Order 0 is the demonstration (10 g into 100 g of water); the others are made by the learner.
export const ORDERS = [
  { mass: 200, percent: 10, use: "để rửa dụng cụ" },
  { mass: 500, percent: 0.9, use: "loại gọi là nước muối sinh lí" },
  { mass: 300, percent: 5, use: "để cọ bể" },
  { mass: 200, percent: 15, use: "để thử phao" },
];
export const SPOONS = { big: 10, mid: 1, tiny: 0.5 }; // g
export const CUP = { salt: [0, 60], poured: [0, 600] };
export const SLACK = 0.02; // orders and tanks accept 2 % of the wanted value
export const orderOf = s => ORDERS[s.order - 1] ?? null; // null: the demonstration
export const orderSalt = o => (o.mass * o.percent) / 100;
export const cupMass = s => s.salt + s.poured;
/** What is in the cup: salt that finds no room in the water stays solid and is not part of the solution. */
export const cup = s => solution({ solute: "nacl", added: s.salt, water: s.poured });
export const cupStrength = s => cup(s).cPercent;
const within = (x, goal) => Math.abs(x - goal) <= SLACK * goal + 1e-9;
export function spoon(s, size) {
  const g = SPOONS[size];
  if (!g) return false;
  if (!s.order) {
    if (s.g1 === "none" || s.salt || size !== "big") return false;
    s.salt = 10;
    return true;
  }
  if (tenOk(s) || s.salt + g > CUP.salt[1]) return false;
  s.salt = Math.round((s.salt + g) * 2) / 2;
  s.checked = false;
  return true;
}
export function runWater(s, g) { // the tap over the cup
  if (!s.order || tenOk(s)) return 0;
  const before = s.poured;
  s.poured = clamp(Math.round(s.poured + g), CUP.poured);
  if (s.poured !== before) s.checked = false;
  return s.poured - before;
}
export const tenOk = s => {
  const o = orderOf(s);
  return !!o && s.checked && within(cupMass(s), o.mass) && within(cupStrength(s), o.percent);
};
export function handIn(s) {
  if (!s.order || !cupMass(s) || s.checked) return null; // the same cup is not judged twice
  s.checked = true;
  return tenOk(s);
}

// 3. Tanks, in kg. `ways` are the answers of the guess: kg of water to add.
export const TANKS = [
  { who: "Rùa Na", low: "rùa Na", home: "nước biển", salt: 14, water: 186, goal: 3.5, times: 2, ways: [186, 200, 400] },
  { who: "Cá ngựa Tí", low: "cá ngựa Tí", home: "cửa vịnh", salt: 12, water: 88, goal: 3, times: 4, ways: [264, 300, 400] },
  { who: "Cua Càng", low: "cua Càng", home: "nước lợ cửa sông", salt: 9, water: 191, goal: 1.5, times: 3, ways: [382, 400, 600] },
];
export const EXTRA = [0, 700]; // kg of water that can be added
export const tankOf = s => TANKS[s.tank - 1] ?? TANKS[0];
export const tankStart = t => t.salt + t.water;
export const tankMass = s => tankStart(tankOf(s)) + s.extra;
export const tankStrength = (s, extra = s.extra) => strength(tankOf(s).salt, tankOf(s).water + extra);
export const comfort = t => [t.goal * (1 - SLACK), t.goal * (1 + SLACK)];
/** Decimals for the strength of a tank: enough to tell it from the wanted value and from the edges of its range. */
const tankDigits = s => { const t = tankOf(s), C = tankStrength(s); return same(C, t.goal) ? 1 : Math.max(2, ...[t.goal, ...comfort(t)].map(x => apart(C, x, 2))); };
export const tankOk = s => s.checked && within(tankStrength(s), tankOf(s).goal);
export function runTank(s, kg) {
  if (s.g1 === "none" || tankOk(s)) return 0;
  const before = s.extra;
  s.extra = clamp(Math.round(s.extra + kg), EXTRA);
  if (s.extra !== before) s.checked = false;
  return s.extra - before;
}
export function invite(s) {
  if (s.g1 === "none" || s.checked) return null;
  s.checked = true;
  return tankOk(s);
}

// 4. Two buckets of m grams at c %. The beam is exact, not a picture: with the support at p %, bucket i pulls with
//    m·(c − p), which is 100 times the salt it has too much (or too little) of compared with a p % solution.
export const BUCKETS = [
  { a: [200, 5], b: [200, 15] },
  { a: [300, 5], b: [100, 15] },
  { a: [150, 0], b: [50, 20] },
  { a: [100, 4], b: [400, 14] },
];
export const RULER = [0, 25]; // %, the marks under the beam
export const bucketsOf = s => BUCKETS[s.buckets - 1] ?? BUCKETS[0];
export const saltIn = ([m, c]) => (m * c) / 100;
export const mixed = ({ a, b }) => (100 * (saltIn(a) + saltIn(b))) / (a[0] + b[0]);
/** g of salt a bucket has more than a p % solution of the same mass would have (negative: less). */
export const surplus = ([m, c], p) => (m * (c - p)) / 100;
export const beamNet = s => { const q = bucketsOf(s); return surplus(q.a, s.pivot) + surplus(q.b, s.pivot); }; // > 0: tips to the salty side
export const beamLevel = s => Math.abs(beamNet(s)) < 1e-9;
export const mixOk = s => s.checked && beamLevel(s);
export function setPivot(s, p) {
  if (mixOk(s)) return false;
  const v = clamp(Math.round(p * 2) / 2, RULER);
  if (v !== s.pivot) s.checked = false;
  s.pivot = v;
  return true;
}
export function release(s) {
  if (s.checked) return null;
  s.tries = Math.min(99, s.tries + 1);
  s.checked = true;
  return beamLevel(s);
}

// 5. One kilogram of sea water in the sun. Only water leaves.
export const SEA = { salt: 35, water: 965, half: 465, end: 50, day: 250 }; // g; `day`: water gone in one sunny day (illustrative)
export const EGG = 10; // %, from here on a fresh hen's egg floats (illustrative)
export const CRUMBS = 3; // extra spoons of 10 g
export const seaSalt = s => SEA.salt + 10 * s.crumbs;
export const sea = s => solution({ solute: "nacl", added: seaSalt(s), water: s.sea });
/** How far the sun may dry the tank now: it stops where the next question waits. */
const shore = s => (s.g1 === "none" ? s.sea : s.g2 === "none" ? SEA.half : SEA.end);
export function shine(s, g) {
  const before = s.sea;
  s.sea = Math.max(shore(s), Math.round((s.sea - g) / 5) * 5);
  if (s.sea > before) s.sea = before;
  return before - s.sea;
}
export function crumb(s) {
  if (phase(s) !== "won" || s.crumbs >= CRUMBS) return false;
  s.crumbs++;
  return true;
}

// 6. Molar concentration with cane sugar: big molecules, so the volume they take up is easy to see.
//    212 mL per mol fits solutions of about 1 mol/L (density of a 30 % sugar solution: about 1,13 g/mL).
export const SUGAR = { molarMass: 342, pack: 0.25, room: 212 }; // g/mol, mol per pack, mL per mol
const JUG_WATER = 1000; // mL, the demonstration
export const FLASKS = [
  { volume: 1000, molar: 1 },
  { volume: 500, molar: 1 },
  { volume: 500, molar: 0.5 },
];
export const PACKS_MAX = 5;
export const NECK = 20; // mL that still fit above the mark
export const DRIP = 1; // mL from the dropper: also how exact the mark can be met
export const flaskOf = s => FLASKS[s.flask - 1] ?? null; // null: the demonstration in the jug
export const sugarMol = s => s.packs * SUGAR.pack;
export const packsFor = f => Math.round((f.molar * f.volume) / 1000 / SUGAR.pack);
/** Final volume of the solution, mL: water plus the room the sugar takes. */
export const flaskVolume = s => (s.flask ? s.fill : JUG_WATER) + sugarMol(s) * SUGAR.room;
/** Part (0…1) of the sugar that finds no room in the water yet, at 25 °C. Zero long before the mark is reached. */
export const sugarLeft = s => { const m = sugarMol(s) * SUGAR.molarMass; return m ? Math.max(0, 1 - maxDissolved(SOLUTES.saccharose, s.flask ? s.fill : JUG_WATER) / m) : 0; };
/** mol/L; 0 while sugar lies undissolved at the bottom, because then n is not the amount in the solution. */
export const flaskMolar = s => { const v = flaskVolume(s); return v > 0 && !sugarLeft(s) ? (1000 * sugarMol(s)) / v : 0; };
const atMark = s => Math.abs(flaskVolume(s) - flaskOf(s).volume) <= DRIP + 1e-9;
export const flaskOk = s => !!s.flask && s.checked && atMark(s) && s.packs === packsFor(flaskOf(s));
export function addPack(s) {
  if (!s.flask) {
    if (s.g1 === "none" || s.packs) return false;
    s.packs = 4; // the whole bag of 1 mol
    return true;
  }
  if (flaskOk(s) || s.packs >= PACKS_MAX || flaskVolume(s) + SUGAR.pack * SUGAR.room > flaskOf(s).volume + NECK) return false;
  s.packs++;
  s.checked = false;
  return true;
}
export function runFlask(s, mL) {
  if (!s.flask || flaskOk(s)) return 0;
  const before = s.fill;
  s.fill = clamp(Math.round(s.fill + mL), [0, flaskOf(s).volume + NECK - sugarMol(s) * SUGAR.room]);
  if (s.fill !== before) s.checked = false;
  return s.fill - before;
}
export function cork(s) {
  if (!s.flask || !flaskVolume(s) || s.checked) return null;
  s.checked = true;
  return flaskOk(s);
}

// ---------- state ----------
export const initialState = () => ({
  job: "same",
  g1: "none", g2: "none", // the guesses of the current job
  done: "", // numbers of the finished jobs
  checked: false, // the present mixture, tank, beam or flask has been tested
  pair: 1, tested: "", left: BIG,
  order: 0, salt: 0, poured: 100, // g
  tank: 1, extra: 0, // kg
  buckets: 1, pivot: 20, tries: 0, // %, and how often the beam was let go
  sea: SEA.water, crumbs: 0, // g of water left; extra spoons of salt
  flask: 0, packs: 0, fill: 0, // mL of water in the flask
  solute: "cuso4",
  added: 20, // g of solute put in the beaker (dissolved or not)
  water: 200, // mL of water = g of water
  saturationReported: false, // the saturation goal has fired this session; reset re-arms it
  found: "", // the notebook of job "free"
});

/** Fresh start of a job. Which example is on the bench (pair, order, tank …) and the finished jobs are kept. */
export function startJob(s, id) {
  const { pair, tank, buckets, done, saturationReported, found } = s;
  Object.assign(s, initialState(), { job: own(JOBS, id) ? id : "same", pair, tank, buckets, done, saturationReported, found });
  s.pivot = parked(s);
}
/** Where the support stands before the guess: at the classic wrong answer, the sum of both percentages. */
export const parked = s => { const q = bucketsOf(s); return Math.min(RULER[1], q.a[1] + q.b[1]) === mixed(q) ? RULER[0] : Math.min(RULER[1], q.a[1] + q.b[1]); };
export function takeOrder(s, no) {
  s.order = whole(no, 0, ORDERS.length, 0);
  Object.assign(s, { salt: 0, poured: s.order ? 0 : 100, checked: false });
  if (!s.order) s.g1 = "none";
}
export function takeFlask(s, no) {
  s.flask = whole(no, 0, FLASKS.length, 0);
  Object.assign(s, { packs: 0, fill: 0, checked: false, g2: "none" });
  if (!s.flask) s.g1 = "none";
}

// ---------- questions ----------
export function phase(s) {
  if (s.job === "same") return s.g1 === "none" ? "ask" : s.tested.length < 2 ? "measure" : s.g2 === "none" ? "ask2" : s.left > HALF ? "drain" : "won";
  if (s.job === "ten") return s.order ? (tenOk(s) ? "won" : "work") : s.g1 === "none" ? "ask" : s.salt ? "told" : "add";
  if (s.job === "dilute") return s.g1 === "none" ? "ask" : tankOk(s) ? "won" : "work";
  if (s.job === "mix") return mixOk(s) ? "won" : "work"; // here the place of the support is the guess
  if (s.job === "sun") return s.g1 === "none" ? "ask" : s.sea > SEA.half ? "sun" : s.g2 === "none" ? "ask2" : s.sea > SEA.end ? "dry" : "won";
  if (s.job === "flask") {
    if (!s.flask) return s.g1 === "none" ? "ask" : s.packs ? "told" : "add";
    return !flaskOk(s) ? "work" : s.flask === 1 && s.g2 === "none" ? "ask2" : "won";
  }
  return s.found.length === 3 ? "won" : "free";
}
export const isWon = s => phase(s) === "won";
/** Has the job itself been finished? The equal buckets of the first round are only the warm-up. */
export const earned = s => isWon(s) && !(s.job === "mix" && s.buckets === 1);

const opt = (value, label) => ({ value, label });
/** The answers to question "g1" or "g2" of the current job, and the right one. */
function choices(s, key) {
  if (s.job === "same") {
    if (key === "g2") return { right: "same", options: [opt("half", "Nhạt đi một nửa"), opt("same", "Vẫn mặn như cũ"), opt("more", "Mặn hơn")] };
    const { a, b } = pairOf(s), [x, y] = [strength(...a), strength(...b)];
    return { right: same(x, y) ? "equal" : x > y ? "small" : "big", options: [opt("small", "Bình nhỏ"), opt("big", "Bình to"), opt("equal", "Mặn như nhau")] };
  }
  if (s.job === "ten") return { right: "less", options: [opt("ten", "Đúng 10\u00a0%"), opt("less", "Thấp hơn 10\u00a0%"), opt("more", "Cao hơn 10\u00a0%")] };
  if (s.job === "dilute") {
    const t = tankOf(s);
    return { right: String((t.times - 1) * tankStart(t)), options: t.ways.map(w => opt(String(w), `Thêm ${w} kg`)) };
  }
  if (s.job === "sun") {
    if (key === "g2") return { right: "stop", options: [opt("full", "Tăng mãi, tới 100\u00a0%"), opt("stop", "Tăng rồi dừng lại"), opt("down", "Giảm dần")] };
    return { right: "double", options: [opt("same", "Vẫn 3,5\u00a0%"), opt("double", "Gấp đôi"), opt("half", "Còn một nửa")] };
  }
  if (key === "g2") return { right: "one", options: [opt("tenth", "0,1 M"), opt("one", "1 M"), opt("tenfold", "10 M")] };
  return { right: "less", options: [opt("one", "Đúng 1 M"), opt("less", "Loãng hơn 1 M"), opt("more", "Đặc hơn 1 M")] };
}
/** The open question with its answers, or null. `right` is never shown. */
export function question(s) {
  const p = phase(s), key = p === "ask" ? "g1" : p === "ask2" ? "g2" : null;
  return key && { key, ...choices(s, key) };
}
/** What the learner said last, in the words of the button; "" before the first answer. */
export function guessText(s) {
  if (s.job === "mix" || s.job === "free") return "";
  const key = s.g2 !== "none" ? "g2" : "g1";
  return choices(s, key).options.find(o => o.value === s[key])?.label ?? "";
}
export function answer(s, value) {
  const q = question(s);
  if (!q || !q.options.some(o => o.value === value)) return null;
  s[q.key] = value;
  return q.key;
}
const hit = (s, key) => s[key] === choices(s, key).right;
const right1 = s => hit(s, "g1");
/** Guesses that an experiment has settled: [{ q, right }]. In job "mix" the first try of the support is the guess. */
export function revealed(s) {
  const p = phase(s), out = [], made = s.g1 !== "none";
  if (s.job === "same") {
    if (made && s.tested.length === 2) out.push({ q: 1, right: right1(s) });
    if (p === "won") out.push({ q: 2, right: hit(s, "g2") });
  } else if (s.job === "ten") { if (made && (s.order || s.salt)) out.push({ q: 1, right: right1(s) }); }
  else if (s.job === "dilute") { if (p === "won") out.push({ q: 1, right: right1(s) }); }
  else if (s.job === "mix") { if (p === "won") out.push({ q: 1, right: s.tries === 1 }); }
  else if (s.job === "sun") {
    if (made && s.sea <= SEA.half) out.push({ q: 1, right: right1(s) });
    if (p === "won") out.push({ q: 2, right: hit(s, "g2") });
  } else if (s.job === "flask") {
    if (made && (s.flask || s.packs)) out.push({ q: 1, right: right1(s) });
    if (s.g2 !== "none") out.push({ q: 2, right: hit(s, "g2") });
  }
  return out;
}

// ---------- what Dr Octopus says ----------
const cap = t => t[0].toUpperCase() + t.slice(1);
const hail = ok => (ok ? "Em đoán đúng! " : "Khác với điều em đoán. ");
const JUG = { a: "bình nhỏ", b: "bình to" };

function talkSame(s, p) {
  const { a, b } = pairOf(s), [ca, cb] = [strength(...a), strength(...b)];
  if (p === "ask") return { text: `Bình nhỏ có ${a[0]} g muối và ${a[1]} g nước. Bình to có ${b[0]} g muối và ${b[1]} g nước. Đoán xem bình nào mặn hơn?` };
  if (p === "measure") {
    if (!s.tested) return { text: "Trong phòng pha không ai được nếm. Kéo phao thả vào từng bình: nước càng mặn, phao nổi càng cao." };
    const other = s.tested === "a" ? "b" : "a";
    return { text: `${cap(JUG[s.tested])}: phao nổi tới vạch ${pct(jugStrength(s, s.tested))}. Giờ thả phao vào ${JUG[other]} rồi so hai vạch.` };
  }
  if (p === "ask2") {
    const why = same(ca, cb) ? `Cùng ${pct(ca)}: muối gấp ${num(b[0] / a[0])} lần thì nước cũng gấp ${num(b[1] / a[1])} lần.`
      : `${cap(ca > cb ? JUG.a : JUG.b)} mặn hơn: ${a[0]} : ${a[0] + a[1]} ${eqPct(ca)}, còn ${b[0]} : ${b[0] + b[1]} ${eqPct(cb)}.`;
    return { tone: right1(s) ? "good" : "warn", text: `${hail(right1(s))}${why} Nếu xả bỏ một nửa bình to thì phần còn lại ra sao?` };
  }
  if (p === "drain") return { text: `Kéo cần vòi ở đáy bình to để xả đúng một nửa. Vừa xả vừa nhìn phao.${s.left < BIG ? ` Còn ${s.left} g.` : ""}` };
  const [m, w] = jug(s, "b");
  return { tone: "good", text: `${hail(s.g2 === "same")}Vẫn ${pct(cb)}! Xả đi thì mất cả muối lẫn nước theo cùng tỉ lệ: còn ${num(m)} g muối trong ${num(m + w)} g. Nồng độ không phụ thuộc có nhiều hay ít dung dịch.` };
}

/** Digits so that a strength never prints like the wanted value (or the edge of its range) unless it is the same. */
const clearly = (x, ...refs) => Math.max(...refs.map(r => apart(x, r, 1)));
const cupDigits = s => { const o = orderOf(s), C = cupStrength(s); return !o || same(C, o.percent) ? 1 : clearly(C, o.percent, o.percent * (1 - SLACK), o.percent * (1 + SLACK)); };
function talkTen(s, p) {
  if (p === "ask") return { text: "Cốc trên cân có 100 g nước. Cho vào 10 g muối, khuấy tan hết. Nồng độ phần trăm của dung dịch là bao nhiêu?" };
  if (p === "add") return { text: "Kéo muỗng 10 g thả vào cốc, rồi đọc số trên cân." };
  if (p === "told") return { tone: right1(s) ? "good" : "warn", text: `${hail(right1(s))}Cân chỉ 110 g, vì dung dịch gồm cả muối lẫn nước. Vậy C% = 10 : 110 ${eqPct(strength(10, 100))}, chưa tới 10\u00a0%.` };
  const o = orderOf(s), M = cupMass(s), C = cupStrength(s), need = orderSalt(o);
  const ask = `Đơn ${s.order}: ${o.mass} g dung dịch muối ${pct(o.percent)}, ${o.use}.`;
  if (p === "won") {
    const exact = same(s.salt, need) && same(M, o.mass);
    if (exact) return { tone: "good", text: `Chuẩn! ${num(s.salt)} g muối + ${num(s.poured)} g nước = ${num(M)} g dung dịch, và ${num(s.salt)} : ${num(M)} = ${pct(o.percent)}. Lượng nước bằng ${o.mass} − ${num(need)}.` };
    const tiny = o.percent < 1 && same(s.poured, o.mass) ? " Muối rất ít nên cộng thêm nó vào cũng gần như không đổi." : "";
    const near = same(C, o.percent) ? `đúng nồng độ, chỉ lệch chút ít so với ${o.mass} g` : `rất gần ${pct(o.percent)}`;
    return { tone: "good", text: `Đạt! ${num(s.salt)} : ${num(M)} ${eqPct(C, cupDigits(s))}, ${near}.${tiny} Chuẩn nhất là ${num(need)} g muối với ${num(o.mass - need)} g nước.` };
  }
  if (!s.checked) return { text: `${ask} Cần bao nhiêu muối, bao nhiêu nước? Múc muối, gạt vòi rồi bấm giao.` };
  const d = cupDigits(s);
  if (!s.salt) return { tone: "warn", text: `Trong cốc mới chỉ có nước, chưa có muối. ${ask}` };
  if (!s.poured) return { tone: "warn", text: `Trong cốc mới chỉ có muối, chưa có nước. ${ask}` };
  const rest = cup(s);
  if (rest.solid > 1e-9) return { tone: "warn", text: `Muối chưa tan hết: ở 25 °C, ${num(s.poured)} g nước chỉ hòa tan được ${num(rest.cap, 2)} g muối. Tan hết mới giao được, thêm nước nhé.` };
  const calc = `${num(s.salt)} : ${num(M)} ${eqPct(C, d)}`;
  if (within(s.poured, o.mass) && same(s.salt, need) ) return { tone: "warn", text: `${calc}. Em lấy ${num(s.poured)} g nước rồi mới thêm muối nên cả cốc thành ${num(M)} g. ${o.mass} g là khối lượng dung dịch, đã gồm muối.` };
  if (within(C, o.percent)) return { tone: "warn", text: `${calc}: nồng độ được rồi, nhưng cốc có ${num(M)} g mà đơn cần ${o.mass} g. ${M < o.mass ? "Thêm cả muối lẫn nước theo cùng tỉ lệ." : "Nhiều quá, đổ đi pha lại."}` };
  return { tone: "warn", text: `${calc}, ${C > o.percent ? "đặc" : "loãng"} hơn ${pct(o.percent)}. Tính khối lượng muối trước: ${pct(o.percent)} của ${o.mass} g, còn lại là nước.` };
}

function talkDilute(s, p) {
  const t = tankOf(s), m0 = tankStart(t), c0 = strength(t.salt, t.water), [lo, hi] = comfort(t);
  if (p === "ask") return { text: `${t.who} cần nước mặn ${pct(t.goal)} như ${t.home}. Bể đang có ${m0} kg nước muối ${pct(c0)}, gồm ${t.salt} kg muối và ${t.water} kg nước. Thêm bao nhiêu nước?` };
  const M = tankMass(s), C = tankStrength(s), calc = d => `${t.salt} : ${M} ${eqPct(C, d)}`;
  if (p === "won") {
    const wrong = !right1(s), g = Number(s.g1);
    const tail = wrong ? `Thêm ${g} kg thì ra ${t.salt} : ${m0 + g} ${eqPct(tankStrength(s, g), 2)}.` : `Nồng độ còn 1/${t.times} khi khối lượng dung dịch gấp ${t.times}, không phải khi thêm nước gấp ${t.times}.`;
    return { tone: "good", text: `${hail(!wrong)}${calc(tankDigits(s))}. Muối vẫn ${t.salt} kg, dung dịch từ ${m0} thành ${M} kg. ${tail}` };
  }
  if (!s.checked) return { text: `Gạt vòi cho nước chảy vào, muối trong bể vẫn là ${t.salt} kg. Đã thêm ${s.extra} kg nước. Thấy vừa thì kéo ${t.low} vào bể.` };
  const d = tankDigits(s);
  if (C > t.goal) return { tone: "warn", text: `${calc(d)}: ${t.low} chịu được tới ${pct(hi, 2)}, vẫn còn mặn quá. Thêm nước nữa.` };
  return { tone: "warn", text: `${calc(d)}: ${t.low} cần ít nhất ${pct(lo, 2)}, loãng quá rồi. Xả bể rồi pha lại từ đầu.` };
}

const pail = ([m, c]) => (c ? `${m} g nước muối ${pct(c)}` : `${m} g nước lọc (0\u00a0%)`);
function talkMix(s, p) {
  const { a, b } = bucketsOf(s), v = s.pivot, M = a[0] + b[0], salt = saltIn(a) + saltIn(b);
  if (p === "won") {
    const x = num(surplus(b, v), 2);
    const tail = a[0] === b[0] ? "Hai xô nặng bằng nhau nên kết quả nằm chính giữa." : `Kết quả nằm gần xô nặng hơn, không phải chính giữa (${pct((a[1] + b[1]) / 2)}).`;
    return { tone: "good", text: `${s.tries === 1 ? "Trúng ngay lần đầu! " : "Thăng bằng! "}So với ${pct(v)}, xô nhạt thiếu ${x} g muối, xô mặn thừa đúng ${x} g. Đổ chung: ${num(salt)} : ${M} = ${pct(v)}. ${tail}` };
  }
  if (!s.checked) return { text: `Xô nhạt: ${pail(a)}. Xô mặn: ${pail(b)}. Đổ chung thì được bao nhiêu phần trăm? Kéo chú cua tới số em đoán rồi thả thanh.` };
  if (v > b[1] || v < a[1]) return { tone: "warn", text: `Hai xô nằm cùng một phía nên thanh đổ nhào. Hỗn hợp không thể ${v > b[1] ? "mặn hơn xô mặn" : "nhạt hơn xô nhạt"}: nó luôn nằm giữa ${pct(a[1])} và ${pct(b[1])}. Kéo cua sang chỗ khác.` };
  if (v === b[1] || v === a[1]) return { tone: "warn", text: `Ra ${pct(v)} thì khác nào ${v === b[1] ? "xô nhạt không làm nhạt đi" : "xô mặn không làm mặn thêm"} chút nào. Kéo cua vào khoảng giữa hai xô.` };
  const lack = num(-surplus(a, v), 2), extra = num(surplus(b, v), 2);
  return { tone: "warn", text: `So với ${pct(v)}, xô nhạt thiếu ${lack} g muối mà xô mặn thừa ${extra} g: ${beamNet(s) < 0 ? "không đủ bù. Hỗn hợp phải nhạt hơn" : "bù rồi vẫn dư. Hỗn hợp phải mặn hơn"} ${pct(v)}, kéo cua sang ${beamNet(s) < 0 ? "trái" : "phải"}.` };
}

function talkSun(s, p) {
  const c = sea(s);
  if (p === "ask") return { text: "Có 1000 g nước biển 3,5\u00a0%, trong đó 35 g muối. Phơi nắng cho bay hơi đến khi còn 500 g. Nồng độ khi đó thế nào?" };
  if (p === "sun") return { text: `Kéo mặt trời đi ngang bầu trời: mỗi ngày nắng, bể bay hơi một ít nước.${s.sea < SEA.water ? ` Dung dịch còn ${num(c.mass)} g.` : ""}` };
  if (p === "ask2") return { tone: right1(s) ? "good" : "warn", text: `${hail(right1(s))}Chỉ nước bay hơi, 35 g muối ở lại: 35 : 500 = 7\u00a0%. Phơi tiếp nhiều ngày nữa thì nồng độ dung dịch sẽ thế nào?` };
  if (p === "dry") return { text: c.solid > 0 ? `Muối bắt đầu nằm ở đáy! Phơi thêm chút nữa rồi xem máy đo có tăng không.` : `Kéo mặt trời tiếp. Máy đo chỉ ${pct(c.cPercent)}, quả trứng ${c.cPercent >= EGG ? "đã nổi lên" : "còn nằm ở đáy"}.` };
  const top = pct(strength(36, 100));
  if (s.crumbs) return { tone: "good", text: `Thả thêm ${10 * s.crumbs} g muối mà vẫn ${top}: dung dịch đã bão hòa nên muối mới chỉ nằm ở đáy. Muối chưa tan không tính là chất tan.` };
  return { tone: "good", text: `${hail(s.g2 === "stop")}Dừng ở ${top}. Ở 25 °C, 100 g nước hòa tan tối đa 36 g muối (độ tan S), nên C% cao nhất là 36 : 136 ≈ ${top}. Phần muối dư tách ra thành hạt.` };
}

const litre = mL => `${num(mL / 1000, 3)} L`;
function talkFlask(s, p) {
  if (p === "ask") return { text: "Chim hút mật cần nước đường 1 M, tức 1 mol trong mỗi lít dung dịch. Cho 1 mol đường (342 g) vào 1 L nước thì được đúng 1 M chưa?" };
  if (p === "add") return { text: "Kéo túi đường 1 mol đổ vào ca đang có 1 L nước, rồi đọc vạch nước." };
  if (p === "told") return { tone: right1(s) ? "good" : "warn", text: `${hail(right1(s))}Đường tan cũng chiếm chỗ: dung dịch dâng tới 1,21 L. C = n : V = 1 : 1,21 ≈ ${num(flaskMolar(s), 2)} M. V là thể tích dung dịch, không phải thể tích nước.` };
  const f = flaskOf(s), V = flaskVolume(s), C = flaskMolar(s), n = sugarMol(s), goal = `${num(f.molar)} M`;
  const order = `Pha ${num(f.volume / 1000)} L nước đường ${goal}.`;
  if (p === "ask2") return { tone: "good", text: `Đúng vạch! 1 mol trong 1 L dung dịch là 1 M, chỉ tốn khoảng 0,79 L nước. Rót 100 mL sang cốc nhỏ cho chim: trong cốc là bao nhiêu M?` };
  if (p === "won") {
    if (s.flask === 1) return { tone: "good", text: `${hail(s.g2 === "one")}Vẫn 1 M: cốc nhỏ có 0,1 mol đường trong 0,1 L. Rót bớt ra không làm dung dịch loãng đi.` };
    return { tone: "good", text: `Đúng vạch! ${num(f.molar)} mol/L × ${num(f.volume / 1000)} L = ${num(n, 2)} mol, tức ${s.packs} gói. Đường ít hay nhiều thì V cũng tính tới vạch của bình.` };
  }
  if (!s.checked) return { text: `${order} Mỗi gói 0,25 mol: cần mấy gói? Cho đường vào trước, gạt vòi cho nước lên tới vạch rồi đậy nắp.${s.fill || s.packs ? ` Trong bình: ${num(n, 2)} mol.` : ""}` };
  if (!s.packs) return { tone: "warn", text: `Trong bình chưa có đường. ${order}` };
  if (sugarLeft(s)) return { tone: "warn", text: `Nước còn ít nên đường chưa tan hết, và nước chưa tới vạch. Mở nắp, thêm nước. ${order}` };
  const calc = `${num(n, 2)} mol : ${litre(V)} ${eq(C, apart(C, f.molar, 2))} M`;
  if (!atMark(s)) return V > f.volume
    ? { tone: "warn", text: `Nước quá vạch rồi: ${calc}. Hút bớt ra thì mất luôn cả đường, nên phải đổ đi pha lại.` }
    : { tone: "warn", text: `Nước chưa tới vạch: ${calc}. Mở nắp, thêm nước; gần tới vạch thì nhỏ từng mililit.` };
  return { tone: "warn", text: `Đúng vạch nhưng ${calc}, không phải ${goal}. Số mol cần là C × V: tính lại số gói rồi pha bình khác.` };
}

/** s._note: { what, before, after } of the last change on the free bench; transient, so it may be missing. */
function talkFree(s, p) {
  const o = soluteOf(s), n = s._note, kind = n ? compare(n.before, n.after) : null;
  const missing = Object.keys(FINDS).filter(k => !s.found.includes(k)).map(k => ({ d: "đặc hơn", l: "loãng đi", k: "không đổi" })[k]);
  const todo = missing.length ? `Sổ tay còn thiếu cách làm nồng độ ${missing.join(", ")}.` : "Sổ tay đủ ba cách rồi, đổi chất khác thử tiếp nhé.";
  if (kind) {
    const a = solution(n.before).cPercent, b = solution(n.after).cPercent, d = apart(a, b, 1);
    const line = { d: `${pct(a, d)} thành ${pct(b, d)}, đặc hơn`, l: `${pct(a, d)} thành ${pct(b, d)}, loãng đi`, k: `vẫn ${pct(b, d)}, không đổi` }[kind];
    return { tone: missing.length ? "" : "good", text: `${n.what}: ${line}. ${todo}` };
  }
  return { text: p === "won" ? `Bàn pha tự do với ${o.formula}. ${todo}` : `Tự pha với ${o.formula}: thêm chất tan, thêm nước, cho bay hơi, rót bớt. ${todo}` };
}

const TALK = { same: talkSame, ten: talkTen, dilute: talkDilute, mix: talkMix, sun: talkSun, flask: talkFlask, free: talkFree };
/** { text, tone: "" | "good" | "warn" } */
export const talk = s => ({ tone: "", ...TALK[s.job](s, phase(s)) });

/** What can be pressed besides the answers: ids understood by the view, one label for scene and panel. */
export function actions(s) {
  const p = phase(s), next = { id: "next", label: "Việc tiếp theo", main: true };
  if (p === "won") {
    if (s.job === "same") return [next, { id: "again", label: "Cặp bình khác" }];
    if (s.job === "ten") return [next, { id: "again", label: "Đơn khác" }];
    if (s.job === "dilute") return [next, { id: "again", label: "Khách khác" }];
    if (s.job === "mix") return s.buckets === 1 ? [{ id: "again", label: "Đổi lượng mỗi xô", main: true }] : [next, { id: "again", label: "Cặp xô khác" }];
    if (s.job === "sun") return [next, ...(s.crumbs < CRUMBS ? [{ id: "crumb", label: "Thả thêm 10 g muối" }] : [])];
    if (s.job === "flask") return [next, { id: "again", label: "Bình khác" }];
    return [];
  }
  if (s.job === "ten") {
    if (p === "told") return [{ id: "order", label: "Nhận đơn pha", main: true }];
    if (p === "work" && cupMass(s)) return [{ id: "hand", label: "Giao", main: true }, { id: "clear", label: "Đổ đi, pha lại" }];
  }
  if (s.job === "dilute" && p === "work") return [{ id: "invite", label: `Mời ${tankOf(s).low} vào`, main: true }, ...(s.extra ? [{ id: "clear", label: "Xả bể, pha lại" }] : [])];
  if (s.job === "mix") return s.checked ? [] : [{ id: "release", label: `Thả thanh ở ${pct(s.pivot)}`, main: true }];
  if (s.job === "flask") {
    if (p === "told") return [{ id: "order", label: "Dùng bình có vạch", main: true }];
    if (p === "work" && flaskVolume(s)) return [{ id: "cork", label: "Đậy nắp, lắc đều", main: true }, { id: "clear", label: "Đổ đi, pha lại" }];
  }
  return [];
}

/**
 * The bars under the scene, all to one scale: solute + solvent = solution.
 * [{ name, solute, solvent, total, unit, strength: text or null, what }], `full`: the amount as long as the whole bar.
 */
export function bars(s) {
  const p = phase(s);
  const bar = (name, solute, solvent, known, more) => ({ name, solute, solvent, total: solute + solvent, unit: "g", what: "muối", strength: known ? known : null, ...more });
  if (s.job === "same") return { full: BIG, list: ["a", "b"].map(id => bar(cap(JUG[id]), ...jug(s, id), s.tested.includes(id) && pct(jugStrength(s, id)))) };
  if (s.job === "ten") {
    const o = orderOf(s), c = cup(s);
    const known = s.order ? s.checked && cupMass(s) > 0 : p === "told";
    return { full: o ? o.mass * 1.25 : 125, list: [bar("Cốc", s.poured ? c.dissolved : s.salt, s.poured, known && s.poured > 0 && pct(c.cPercent, c.solid > 1e-9 ? 1 : cupDigits(s)), { solid: s.poured ? c.solid : 0 })] };
  }
  if (s.job === "dilute") {
    const t = tankOf(s), C = tankStrength(s);
    return { full: 800, list: [bar("Bể", t.salt, t.water + s.extra, (s.checked || !s.extra) && pct(C, s.extra ? tankDigits(s) : 1), { unit: "kg" })] };
  }
  if (s.job === "mix") {
    const q = bucketsOf(s), M = q.a[0] + q.b[0];
    if (p === "won") return { full: M, list: [bar("Đổ chung", saltIn(q.a) + saltIn(q.b), M - saltIn(q.a) - saltIn(q.b), pct(mixed(q)))] };
    return { full: M, list: [["Xô nhạt", q.a], ["Xô mặn", q.b]].map(([name, k]) => bar(name, saltIn(k), k[0] - saltIn(k), pct(k[1]))) };
  }
  if (s.job === "sun") { const c = sea(s); return { full: 1000, list: [bar("Bể", c.dissolved, s.sea, pct(c.cPercent), { solid: c.solid })] }; }
  if (s.job === "flask") {
    const room = sugarMol(s) * SUGAR.room, water = s.flask ? s.fill : JUG_WATER, f = flaskOf(s);
    const known = !sugarLeft(s) && (s.flask ? s.checked && flaskVolume(s) > 0 : p === "told");
    const digits = f ? apart(flaskMolar(s), f.molar, 2) : 2;
    const target = flaskOk(s) ? f.molar : flaskMolar(s);
    return { full: f ? f.volume * 1.1 : 1300, mark: f ? f.volume : 1000, list: [bar(s.flask ? "Bình" : "Ca", room, water, known && `${num(target, digits)} M`, { unit: "mL", what: "đường" })] };
  }
  const c = solution(s);
  return { full: Math.max(300, c.mass), list: [bar("Cốc", c.dissolved, s.water, pct(c.cPercent, 2), { solid: c.solid, what: s.solute === "saccharose" ? "đường" : c.solute.formula, molar: s.solute === "saccharose" ? null : `${num(c.cM, 2)} M` })] };
}

/** One line under the scene: what is drawn to scale, conditions and safety. */
export function footnote(s) {
  if (s.job === "ten" && s.order === 2) return "Nước muối tự pha không vô trùng: không dùng cho vết thương, mắt hay để truyền.";
  if (s.job === "ten" && !s.order && !s.salt) return "Không bao giờ nếm trong phòng thí nghiệm. Hình không theo tỉ lệ."; // the sum would answer the question
  if (s.job === "free") {
    if (s.solute === "naoh") return "NaOH ăn da, tỏa nhiệt: thầy cô pha, cho từ từ vào nước. Coi V dung dịch = V nước; 25 °C.";
    if (s.solute === "saccharose") return "Không nếm. Đường chiếm nhiều chỗ nên nồng độ mol xem ở việc 6. Nước 1 g/mL; 25 °C.";
    return `${s.solute === "nacl" ? "Không nếm trong phòng pha." : "Có hại: đeo găng, không nếm, không đổ ra biển."} Coi V dung dịch = V nước; 1 g/mL; 25 °C.`;
  }
  return {
    same: "Không bao giờ nếm trong phòng thí nghiệm. Chấm tròn: hạt muối, minh họa, không theo tỉ lệ.",
    ten: "Khối lượng dung dịch = khối lượng chất tan + khối lượng nước. Hình không theo tỉ lệ.",
    dilute: "Độ mặn mỗi loài cần là số minh họa; trạm cứu hộ thật do bác sĩ thú y quyết định.",
    mix: "Thanh coi như không nặng. Sức kéo của mỗi xô = khối lượng × độ lệch nồng độ.",
    sun: "Tốc độ bay hơi, quả trứng: minh họa. Coi muối biển là NaCl; 25 °C.",
    flask: "1 M = 1 mol/L. 1 mol đường tan chiếm khoảng 0,21 L. Chấm tròn và cổ bình chỉ là minh họa.",
  }[s.job];
}

/** For the panel; "?" for whatever the learner has not found out yet. */
export function facts(s) {
  if (s.job === "free") {
    const c = solution(s);
    const M = s.solute === "saccharose" ? "xem việc 6" : `${c.dissolved ? "≈ " : ""}${num(c.cM, 3)} mol/L`;
    return { solute: `${num(c.dissolved, 2)} g đã tan${c.solid > 1e-9 ? `, ${num(c.solid, 2)} g ở đáy` : ""}`, total: `${num(c.mass, 2)} g`, percent: pct(c.cPercent, 2), molar: M };
  }
  const { list } = bars(s), each = f => list.map(f).join("; ");
  if (s.job === "flask") return { solute: `${num(sugarMol(s), 2)} mol đường`, total: s.flask || s.packs ? litre(flaskVolume(s)) : "1 L nước", percent: "–", molar: list[0].strength ? list[0].strength.replace("M", "mol/L") : "?" };
  return { solute: each(b => `${num(b.solute, 2)} ${b.unit}`), total: each(b => `${num(b.total, 2)} ${b.unit}`), percent: each(b => b.strength ?? "?"), molar: "–" };
}

// ---------- progress and untrusted state ----------
/** Write the current job down as finished. True only the first time. */
export function markDone(s) {
  const d = String(JOBS[s.job].no);
  if (!earned(s) || s.done.includes(d)) return false;
  s.done = [...s.done, d].sort().join("");
  return true;
}

function whole(v, lo, hi, base) {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : base;
}
const letters = (v, allowed) => (typeof v === "string" ? [...new Set(v.slice(0, 60))].filter(c => allowed.includes(c)).sort().join("") : "");

/** Keep only usable values, and only progress that can be reached by hand: no result without its question. */
export function sanitize(incoming, base = initialState()) {
  const i = incoming && typeof incoming === "object" ? incoming : {};
  const s = { ...initialState(), ...base };
  if (own(JOBS, i.job)) s.job = i.job;
  s.pair = whole(i.pair, 1, PAIRS.length, 1);
  s.tank = whole(i.tank, 1, TANKS.length, 1);
  s.buckets = whole(i.buckets, 1, BUCKETS.length, 1);
  s.done = letters(i.done, "1234567");
  s.found = letters(i.found, "dkl");
  s.saturationReported = i.saturationReported === true;
  s.pivot = parked(s);
  const take = key => { const q = question(s); if (q?.key === key && q.options.some(o => o.value === i[key])) s[key] = i[key]; };
  const real = (v, [lo, hi], or) => (typeof v === "number" && Number.isFinite(v) ? clamp(v, [lo, hi]) : or);
  if (s.job === "same") {
    take("g1");
    if (s.g1 !== "none") s.tested = letters(i.tested, "ab");
    take("g2");
    if (s.g2 !== "none") s.left = Math.round(whole(i.left, HALF, BIG, BIG) / 5) * 5;
  } else if (s.job === "ten") {
    take("g1");
    takeOrder2(s, whole(i.order, 0, ORDERS.length, 0));
    if (s.order) {
      s.salt = Math.round(real(i.salt, CUP.salt, 0) * 2) / 2;
      s.poured = whole(i.poured, ...CUP.poured, 0);
      s.checked = i.checked === true && cupMass(s) > 0;
    } else if (s.g1 !== "none" && typeof i.salt === "number" && i.salt > 0) s.salt = 10;
  } else if (s.job === "dilute") {
    take("g1");
    if (s.g1 !== "none") { s.extra = whole(i.extra, ...EXTRA, 0); s.checked = i.checked === true; }
  } else if (s.job === "mix") {
    if (typeof i.pivot === "number") setPivot(s, real(i.pivot, RULER, s.pivot));
    s.tries = whole(i.tries, 0, 99, 0);
    s.checked = i.checked === true;
    if (s.checked) s.tries = Math.max(1, s.tries);
  } else if (s.job === "sun") {
    take("g1");
    if (s.g1 !== "none") {
      const want = Math.round(whole(i.sea, SEA.end, SEA.water, SEA.water) / 5) * 5;
      s.sea = Math.max(SEA.half, want);
      take("g2");
      if (s.g2 !== "none") s.sea = want;
      if (isWon(s)) s.crumbs = whole(i.crumbs, 0, CRUMBS, 0);
    }
  } else if (s.job === "flask") {
    take("g1");
    s.flask = whole(i.flask, 0, FLASKS.length, 0);
    if (!s.flask) { if (s.g1 !== "none" && typeof i.packs === "number" && i.packs > 0) s.packs = 4; } else {
      const room = flaskOf(s).volume + NECK;
      s.packs = Math.min(whole(i.packs, 0, PACKS_MAX, 0), Math.floor(room / (SUGAR.pack * SUGAR.room)));
      s.fill = whole(i.fill, 0, room - sugarMol(s) * SUGAR.room, 0);
      s.checked = i.checked === true && flaskVolume(s) > 0;
      take("g2");
    }
  } else {
    if (own(SOLUTES, i.solute)) s.solute = i.solute;
    s.added = real(i.added, LIMITS.added, s.added);
    s.water = real(i.water, LIMITS.water, s.water);
    if (solution(s).saturated) s.saturationReported = true; // seen before: do not report it again
  }
  markDone(s); // a finished job that is restored was finished earlier
  return s;
}
/** Like takeOrder, but keeps the guess of the demonstration. */
function takeOrder2(s, no) { s.order = no; s.salt = 0; s.poured = no ? 0 : 100; s.checked = false; }
