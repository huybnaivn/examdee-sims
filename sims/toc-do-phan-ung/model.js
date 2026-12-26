// How fast a reaction runs, and how much it gives in the end: two different questions, one kinetic model.
//
// Reaction 1:  CaCO3(s) + 2 HCl(aq) → CaCl2(aq) + CO2(g) + H2O(l)
//   rate law   v = k · S · C(HCl),  S = area of the solid that is left (cubes of equal size that shrink evenly)
// Reaction 2:  2 H2O2(aq) → 2 H2O(l) + O2(g),  catalyst MnO2(s)
//   rate law   v = (k0 + kcat · m(MnO2)) · C(H2O2)
// Temperature: school rule of van 't Hoff, k grows γ times for every 10 °C (γ = 2 here, 2 to 4 in textbooks).
// Everything on screen (gas, curves, times, particles) is a function of a beaker's settings and of the time.
// Simplified: order 1 in the acid, no CO2 stays dissolved, gas measured at 25 °C and 1 bar, beaker kept at its temperature.

export const MOLAR_ML = 24790; // mL of gas per mol at 25 °C and 1 bar
export const CACO3 = 100; // g/mol
export const DENSITY = 2.71; // g/cm³, calcium carbonate
export const ACID_L = 0.02; // 20 mL of hydrochloric acid in each beaker
export const PEROX_L = 0.01; // 10 mL of hydrogen peroxide solution
export const PEROX_C = 0.5; // mol/L
export const GAMMA = 2;
export const PIECES = [1, 8, 64, 512]; // every strike of the hammer halves the edge of each cube
export const CONCS = [0.1, 0.5, 1, 2]; // the bottles, mol/L
export const RANGE = {
  grain: { min: 0, max: 3, step: 1 },
  temp: { min: 5, max: 55, step: 5 },
  conc: { min: 0.1, max: 2, step: 0.1 },
  mass: { min: 0.1, max: 0.4, step: 0.05 },
  cat: { min: 0, max: 0.4, step: 0.2 },
};
export const FACTORS = Object.keys(RANGE);
export const KEY = { grain: "g", temp: "t", conc: "c", mass: "m", cat: "k" }; // state key = KEY + lane, e.g. "gA"
export const NAMES = { A: "Dê", B: "Voọc" };
export const DAY = 86400;
export const DONE_AT = 0.99; // a reaction counts as finished when 99 % of its gas is out
const LONG = 36000; // s: slower than this is "hardly anything happens" during a race

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const snap = (v, { min, max, step }) => +clamp(min + Math.round((v - min) / step) * step, min, max).toFixed(3);
/** Vietnamese number: at most d decimals, decimal comma. */
export const vn = (n, d = 0) => {
  const s = String(Math.abs(+n.toFixed(d))).split(".");
  s[0] = s[0].replace(/\B(?=(\d{3})+$)/g, ".");
  return (+n.toFixed(d) < 0 ? "−" : "") + s.join(",");
};

// ---------- kinetics ----------
export const heatFactor = temp => GAMMA ** ((temp - 25) / 10);
/** Total surface (cm²) of the fresh stone: N cubes with the volume of m grams between them. */
export const area = (mass, grain) => 6 * Math.cbrt(mass / DENSITY / PIECES[grain]) ** 2 * PIECES[grain];
export const edge = (mass, grain) => Math.cbrt(mass / DENSITY / PIECES[grain]); // cm
const REF = { rxn: "stone", grain: 0, temp: 25, conc: 1, mass: 0.25, cat: 0 };

const cache = new Map();
const keyOf = c => (c.rxn === "perox" ? `p${c.temp}/${c.cat}` : `${c.grain}/${c.temp}/${c.conc}/${c.mass}`);

/** Table of u = (stone left)^(1/3) against τ = ∫ dt·K·S0·γ…/(3 n0): smooth, so plain quadrature is enough. */
function stoneTable(c) {
  const n0 = c.mass / CACO3;
  const beta = (2 * n0) / ACID_L; // fall of C(HCl) if all the stone reacted, mol/L
  const xEnd = Math.min(n0, (c.conc * ACID_L) / 2);
  const uEnd = Math.cbrt(Math.max(0, 1 - xEnd / n0));
  const f = u => 1 / (c.conc - beta * (1 - u ** 3));
  const N = 900, q = 1e-6 ** (1 / N);
  const us = [1], ts = [0];
  for (let i = 1; i <= N; i++) {
    const a = us[i - 1], b = uEnd + (1 - uEnd) * q ** i;
    us.push(b);
    ts.push(ts[i - 1] + ((a - b) / 6) * (f(a) + 4 * f((a + b) / 2) + f(b)));
  }
  return { n0, beta, xEnd, uEnd, us, ts };
}
const lookup = (xs, ys, x) => { // xs ascending
  let lo = 0, hi = xs.length - 1;
  if (x >= xs[hi]) return ys[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
  return ys[lo] + ((ys[hi] - ys[lo]) * (x - xs[lo])) / (xs[hi] - xs[lo] || 1);
};
const tau99 = (tab) => {
  const u = Math.cbrt(1 - (DONE_AT * tab.xEnd) / tab.n0);
  return lookup(tab.us.map(v => -v), tab.ts, -u);
};
const refTab = stoneTable(REF);
/** Rate constant, mol·cm⁻²·s⁻¹ per mol/L at 25 °C: chosen so that one lump in 1 mol/L acid needs 240 s. */
export const K = (tau99(refTab) * 3 * refTab.n0) / (area(REF.mass, 0) * 240);
export const KCAT = Math.log(100) / 120 / 0.2; // s⁻¹ per g of MnO2: 0,2 g needs 120 s at 25 °C
export const K0 = (KCAT * 0.2) / 20000; // without a catalyst, about four weeks: an illustrative number

/** Everything about one beaker. t in seconds, gas in mL, amounts in mol. */
export function run(c) {
  const key = keyOf(c);
  const hit = cache.get(key);
  if (hit) return hit;
  let r;
  if (c.rxn === "perox") {
    const k = (K0 + KCAT * c.cat) * heatFactor(c.temp);
    const xEnd = (PEROX_C * PEROX_L) / 2; // mol O2
    const at = t => ({ x: xEnd * -Math.expm1(-k * Math.max(0, t)), left: Math.exp(-k * Math.max(0, t)) });
    r = {
      final: xEnd * MOLAR_ML, tDone: Math.log(1 / (1 - DONE_AT)) / k, limit: "perox",
      volume: t => at(t).x * MOLAR_ML, solid: () => 1, conc: t => PEROX_C * at(t).left, area: () => 0,
      rate: t => k * xEnd * at(t).left * MOLAR_ML, // mL/s
    };
  } else {
    const tab = stoneTable(c);
    const S0 = area(c.mass, c.grain);
    const speed = (K * heatFactor(c.temp) * S0) / (3 * tab.n0);
    const u = t => (t <= 0 ? 1 : lookup(tab.ts, tab.us, t * speed));
    const x = v => (v - tab.uEnd <= 2e-6 ? tab.xEnd : Math.min(tab.xEnd, tab.n0 * (1 - v ** 3)));
    const conc = t => Math.max(0, c.conc - (2 * x(u(t))) / ACID_L);
    const S = t => S0 * (1 - x(u(t)) / tab.n0) ** (2 / 3);
    const need = 2 * tab.n0, have = c.conc * ACID_L;
    r = {
      final: tab.xEnd * MOLAR_ML, tDone: tau99(tab) / speed,
      limit: Math.abs(need - have) < 1e-9 ? "both" : need < have ? "stone" : "acid",
      volume: t => x(u(t)) * MOLAR_ML, solid: t => 1 - x(u(t)) / tab.n0, conc, area: S,
      rate: t => K * heatFactor(c.temp) * conc(t) * S(t) * MOLAR_ML,
    };
  }
  if (cache.size > 400) cache.clear();
  cache.set(key, r);
  return r;
}
export const firstRate = c => run(c).rate(0); // mL/s at the very start
export const averageRate = (c, t1, t2) => (run(c).volume(t2) - run(c).volume(t1)) / (t2 - t1); // ΔV/Δt, mL/s
export const acidNeeded = mass => (2 * mass) / CACO3; // mol HCl

// ---------- collisions: rate = (number of collisions) × (share of them that work) ----------
export const SHARE0 = 0.05; // share at 25 °C, far larger than in reality so that it can be seen
const warm = temp => Math.sqrt((temp + 273.15) / 298.15); // mean speed of the particles, relative to 25 °C
/** Share of collisions that are strong enough and hit the right way. */
export const share = c => ((c.rxn === "perox" ? (c.cat > 0 ? 1 : K0 / (KCAT * 0.2)) : 1) * SHARE0 * heatFactor(c.temp)) / warm(c.temp);
/** Collisions of H⁺ with the stone per second at time t, as a multiple of beaker `ref` at its start. */
export function hits(c, t, ref = c) {
  if (c.rxn === "perox") return 0;
  const r = run(c);
  return (r.conc(t) * r.area(t) * warm(c.temp)) / (ref.conc * area(ref.mass, ref.grain) * warm(ref.temp));
}
/** Energy of a random collision as a fraction of what is needed: reaches 1 with probability share(c). */
export const energyOf = (u, c) => Math.log(Math.max(1e-12, u)) / Math.log(share(c));

/** mulberry32 on an object with a uint32 `rng` */
export function random(o) {
  o.rng = (o.rng + 0x6d2b79f5) >>> 0;
  let t = o.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const gauss = o => Math.sqrt(-2 * Math.log(1 - random(o))) * Math.cos(2 * Math.PI * random(o));
const flux = o => Math.sqrt(-2 * Math.log(1 - random(o))); // speed towards a surface, of particles that reach it
/** Elastic collision of two equal discs that approach each other. */
export function bounce(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
  const nx = dx / d, ny = dy / d;
  const j = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  a.vx += j * nx; a.vy += j * ny; b.vx -= j * nx; b.vy -= j * ny;
}

const V0 = 0.6; // radii of the lens per second
/** The round window on the particles, radius 1. Same rules as the rate law: count ∝ C, surface ∝ S, share(T). */
export const makeLens = seed => ({ rng: seed >>> 0, balls: [], out: [], marks: [], hits: 0, good: 0, half: 0 });
/** Solid seen in the lens: a slice through the cubes, so 1, 4, 16 or 64 squares. */
export function blocks(c, solid) {
  if (c.rxn === "perox") return [[-0.42, 0.34], [0.36, 0.42], [-0.05, -0.02], [0.45, -0.32], [-0.5, -0.38], [0.02, 0.6]].slice(0, Math.round(c.cat / 0.2) * 3).map(([x, y]) => ({ x, y, e: 0.24 }));
  if (solid <= 0.004) return [];
  const n = 2 ** c.grain, e = (0.86 / n) * Math.cbrt((solid * c.mass) / 0.25), pitch = 1.32 / n;
  const out = [];
  for (let i = 0; i < n * n; i++) out.push({ x: ((i % n) - (n - 1) / 2) * pitch, y: (Math.floor(i / n) - (n - 1) / 2) * pitch, e });
  return out;
}
export const ballCount = (c, t) => {
  const r = run(c);
  const n = c.rxn === "perox" ? (18 * r.conc(t)) / PEROX_C : 16 * r.conc(t);
  return n > 0.25 ? Math.max(1, Math.round(n)) : 0;
};
function enter(o, b, sigma) { // comes in through the rim
  const a = 2 * Math.PI * random(o), vn = flux(o) * sigma, vt = gauss(o) * sigma;
  return Object.assign(b, { x: 0.99 * Math.cos(a), y: 0.99 * Math.sin(a), vx: -vn * Math.cos(a) - vt * Math.sin(a), vy: -vn * Math.sin(a) + vt * Math.cos(a) });
}
export function lensStep(o, c, t, dt, touching) {
  const r = run(c), sigma = V0 * warm(c.temp), p = share(c), solids = touching ? blocks(c, r.solid(t)) : [];
  const want = ballCount(c, t);
  while (o.balls.length < want) {
    const b = { vx: gauss(o) * sigma, vy: gauss(o) * sigma };
    do { b.x = 2 * random(o) - 1; b.y = 2 * random(o) - 1; } while (Math.hypot(b.x, b.y) > 0.98);
    o.balls.push(b);
  }
  if (o.balls.length > want) o.balls.length = want;
  for (const b of o.balls) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (Math.hypot(b.x, b.y) > 1) { enter(o, b, sigma); continue; }
    for (const s of solids) {
      const dx = b.x - s.x, dy = b.y - s.y, h = s.e / 2;
      if (Math.abs(dx) >= h || Math.abs(dy) >= h) continue;
      const side = Math.abs(dx) > Math.abs(dy); // the nearer face
      const n = side ? Math.sign(dx) || 1 : Math.sign(dy) || 1;
      const v = (side ? b.vx : b.vy) * n;
      if (v >= 0) { if (side) b.x = s.x + n * h; else b.y = s.y + n * h; continue; } // the block moved over it
      o.hits++;
      const strong = (v * v) / (2 * sigma * sigma) >= -Math.log(p); // energy along the line of impact
      if (strong) {
        o.good++;
        o.marks.push({ x: b.x, y: b.y, t: 0, good: true });
        // two H⁺ for one CO2, two H2O2 for one O2: gas leaves at every second successful hit
        if ((o.half = 1 - o.half) === 0) o.out.push({ x: b.x, y: b.y, t: 0, w: random(o) * 6 });
        enter(o, b, sigma);
      } else {
        o.marks.push({ x: b.x, y: b.y, t: 0, good: false });
        const vn2 = flux(o) * sigma * n, vt = gauss(o) * sigma;
        if (side) { b.x = s.x + n * h * 1.001; b.vx = vn2; b.vy = vt; } else { b.y = s.y + n * h * 1.001; b.vy = vn2; b.vx = vt; }
      }
      break;
    }
  }
  if (c.rxn === "perox" && !solids.length && touching) for (let i = 0; i < o.balls.length; i++) for (let j = i + 1; j < o.balls.length; j++) {
    const a = o.balls[i], b = o.balls[j], dx = b.x - a.x, dy = b.y - a.y;
    if (dx * dx + dy * dy > 0.0144 || (b.vx - a.vx) * dx + (b.vy - a.vy) * dy >= 0) continue;
    o.hits++;
    o.marks.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, t: 0, good: false });
    bounce(a, b);
  }
  for (const m of o.marks) m.t += dt;
  for (const g of o.out) { g.t += dt; g.y -= dt * 0.42; g.x += Math.sin(g.t * 5 + g.w) * dt * 0.1; }
  o.marks = o.marks.filter(m => m.t < 0.5).slice(-24);
  o.out = o.out.filter(g => Math.hypot(g.x, g.y) < 1.1).slice(-24);
}

// ---------- the races ----------
const stone = (grain, temp, conc = 1, mass = 0.25) => ({ rxn: "stone", grain, temp, conc, mass, cat: 0 });
const perox = (cat, temp = 25) => ({ rxn: "perox", grain: 0, temp, conc: 1, mass: 0.25, cat });
export const CURVES = [ // three beakers M, N, P; order[i] = which beaker drew curve i + 1
  { cups: [stone(0, 25), stone(2, 25), stone(2, 25, 1, 0.1)], order: [2, 0, 1] },
  { cups: [stone(1, 15), stone(1, 35), stone(1, 35, 1, 0.4)], order: [1, 2, 0] },
  { cups: [stone(2, 45), stone(2, 45, 0.1), stone(2, 45, 0.5)], order: [1, 0, 2] },
];
export const CUPS = ["M", "N", "P"];
export const JOB_IDS = ["crush", "heat", "conc", "fair", "cat", "curves", "timer", "free"];
const FASTER = ["Nhanh hơn, nhiều khí hơn", "Nhanh hơn, khí bằng nhau", "Giống hệt Dê"];
/**
 * A step: `a`, `b` the beakers at the start, `vary` what may be changed (`both`: in both beakers), `aim` the
 * beaker the question is about, `ghosts` the three sketched curves: { k: faster, a: higher } than the goat's.
 */
export const JOBS = {
  crush: { tab: "Đập nhỏ", tools: ["hammer", "lump"], steps: [
    { a: stone(0, 25), b: stone(0, 25), aim: stone(2, 25), vary: ["grain"], options: FASTER, answer: 2, ghosts: [{ k: 3, a: 1.45 }, { k: 4, a: 1 }, { k: 1, a: 1 }] },
  ] },
  heat: { tab: "Đun nóng", tools: ["hot", "ice"], steps: [
    { a: stone(1, 25), b: stone(1, 25), aim: stone(1, 45), vary: ["temp"], options: ["Nhanh hơn một chút", "Khoảng 2 lần", "Khoảng 4 lần"], answer: 3, ghosts: [{ k: 1.2, a: 1 }, { k: 2, a: 1 }, { k: 4, a: 1 }] },
    { a: stone(3, 25), b: stone(3, 25), aim: stone(3, 45), vary: ["temp"], options: ["Vô ích, đã nhanh sẵn", "Nhanh thêm chút ít", "Lại nhanh gấp 4 lần"], answer: 3, ghosts: [{ k: 1, a: 1 }, { k: 1.35, a: 1 }, { k: 4, a: 1 }] },
  ] },
  conc: { tab: "Acid đặc", tools: ["c0.1", "c0.5", "c1", "c2"], steps: [
    { a: stone(1, 25), b: stone(1, 25), aim: stone(1, 25, 2), vary: ["conc"], options: ["Nhanh hơn, nhiều khí hơn", "Nhanh hơn, khí bằng nhau", "Giống hệt Dê"], answer: 2, ghosts: [{ k: 1.8, a: 1.45 }, { k: 2.2, a: 1 }, { k: 1, a: 1 }] },
    { a: stone(1, 25), b: stone(1, 25), aim: stone(1, 25, 0.1), vary: ["conc"], options: ["Chậm hơn, vẫn đủ khí", "Chậm hơn, ít khí hơn", "Không có chút khí nào"], answer: 2, ghosts: [{ k: 0.13, a: 1 }, { k: 0.17, a: 0.4 }, { k: 1, a: 0 }] },
  ] },
  fair: { tab: "So công bằng", tools: ["hammer", "lump", "hot", "ice"], steps: [
    { a: stone(0, 25), b: stone(1, 45), vary: ["grain", "temp"], both: true, ran: true, options: ["Nhờ đập nhỏ", "Nhờ nước nóng", "Chưa thể biết"], answer: 3 },
  ] },
  cat: { tab: "Xúc tác", tools: ["mno2", "clean"], steps: [
    { a: perox(0), b: perox(0), aim: perox(0.2), vary: ["cat"], options: ["Đã hết sạch", "Còn khoảng một nửa", "Còn nguyên"], answer: 3 },
    { a: perox(0), b: perox(0.2), vary: [], options: ["Vẫn không có khí", "Ít hơn Voọc nhiều", "Bằng Voọc"], answer: 3 },
  ] },
  curves: { tab: "Đọc đồ thị", tools: [], steps: [
    { match: true, vary: [] },
    { probe: true, vary: [], options: ["Đều đều tới lúc dừng", "Nhanh nhất lúc đầu", "Càng về sau càng nhanh"], answer: 2 },
    { why: true, vary: [], options: ["Đá vôi đã hết", "Acid đã hết", "Cốc đã nguội đi"], answer: 0 },
  ] },
  timer: { tab: "Hãm lại", tools: ["hot", "ice", "c0.1", "c0.5", "c1", "c2"], steps: [
    { a: stone(1, 25), b: stone(3, 25), vary: ["temp", "conc"], options: ["Ngâm nước đá", "Bớt đá vôi đi", "Dùng acid 0,1 mol/L"], answer: 1 },
  ] },
  free: { tab: "Tự do", tools: ["hammer", "lump", "hot", "ice", "strong", "weak", "more", "less"], steps: [
    { a: stone(1, 25), b: stone(2, 25), vary: ["grain", "temp", "conc", "mass"], both: true },
  ] },
};
export const PEROX_TOOLS = ["mno2", "clean", "hot", "ice"];

export const stepOf = s => JOBS[s.job].steps[s.step];
export const isRace = s => s.job !== "curves";
export const toolsOf = s => (s.job === "free" && s.rxn === "perox" ? PEROX_TOOLS : varies(s).length ? JOBS[s.job].tools : []);
export const varies = s => (s.job === "free" ? (s.rxn === "perox" ? ["temp", "cat"] : stepOf(s).vary) : stepOf(s).vary);
export const canChange = (s, lane, f) => isRace(s) && varies(s).includes(f) && (lane === "B" || !!stepOf(s).both);
/** The question is about the beakers as they stand, so nothing changes before the learner has guessed. */
export const mustGuess = s => isRace(s) && !!stepOf(s).options && !s.guess;
export const cup = (s, lane) => ({ rxn: s.rxn, ...Object.fromEntries(FACTORS.map(f => [f, s[KEY[f] + lane]])) });

export function initialState() {
  return begin({ won: 0, pace: 2, lens: "hits", advanced: false, set: 0 }, "crush", 0);
}
/** Set up one step of a job. Settings of the whole visit (won, pace, lens, advanced, set) are kept. */
export function begin(s, job, step) {
  Object.assign(s, { job, step, guess: 0, phase: "ready", look: 0, ok: false, lane: "B", weighed: false, miss: false, grainTest: false, heatTest: false });
  if (step === 0) Object.assign(s, { p1: 0, p2: 0, p3: 0 });
  const d = stepOf(s), a = d.a ?? CURVES[s.set].cups[0], b = d.b ?? CURVES[s.set].cups[1];
  s.rxn = a.rxn;
  for (const f of FACTORS) { s[KEY[f] + "A"] = a[f]; s[KEY[f] + "B"] = b[f]; }
  if (d.ran) Object.assign(s, { phase: "done", look: 1 });
  if (d.probe) Object.assign(s, { phase: "done", look: 0.4 });
  if (d.match || d.why) Object.assign(s, { phase: "done", look: 1 });
  return s;
}
/** Free play only: the other reaction. */
export function setReaction(s, rxn) {
  if (s.job !== "free") return s;
  const [a, b] = rxn === "perox" ? [perox(0.2), perox(0.4)] : [JOBS.free.steps[0].a, JOBS.free.steps[0].b];
  s.rxn = rxn;
  for (const f of FACTORS) { s[KEY[f] + "A"] = a[f]; s[KEY[f] + "B"] = b[f]; }
  return rewind(s);
}
export function rewind(s) {
  if (isRace(s)) Object.assign(s, { phase: "ready", look: 0, weighed: false });
  return s;
}

/** State from outside: known keys, right types, and beakers that fit the job. */
export function sanitize(incoming, base) {
  const get = (k, ok) => (typeof incoming[k] === typeof base[k] && ok(incoming[k]) ? incoming[k] : base[k]);
  const int = (lo, hi) => v => Number.isInteger(v) && v >= lo && v <= hi;
  const s = { ...base };
  s.won = get("won", int(0, 127));
  s.pace = get("pace", v => v === 1 || v === 2 || v === 3);
  s.lens = get("lens", v => v === "hits" || v === "pass");
  s.advanced = get("advanced", () => true);
  s.set = get("set", int(0, CURVES.length - 1));
  const job = get("job", v => Object.hasOwn(JOBS, v));
  begin(s, job, job === incoming.job && int(0, JOBS[job].steps.length - 1)(incoming.step) ? incoming.step : 0);
  if (incoming.rxn === "perox" && job === "free") setReaction(s, "perox");
  const d = stepOf(s), one = (k, ok) => { if (typeof incoming[k] === typeof s[k] && ok(incoming[k])) s[k] = incoming[k]; };
  one("guess", d.options ? int(0, 3) : int(0, 0));
  if (!mustGuess(s)) for (const lane of ["A", "B"]) for (const f of FACTORS) {
    const v = incoming[KEY[f] + lane];
    if (canChange(s, lane, f) && typeof v === "number" && Number.isFinite(v)) s[KEY[f] + lane] = snap(v, RANGE[f]);
  }
  one("lane", v => v === "B" || (v === "A" && d.both));
  for (const k of ["p1", "p2", "p3"]) one(k, int(0, 3));
  dedupe(s);
  if (d.probe || d.why) CURVES[s.set].order.forEach((c, i) => { s[`p${i + 1}`] = c + 1; });
  if (isRace(s) && (s.guess || !d.options || d.ran)) one("phase", v => v === "ready" || v === "run" || v === "done");
  if (s.phase === "ready") s.look = 0;
  else one("look", v => v >= 0 && v <= 1);
  for (const k of ["weighed", "miss", "grainTest", "heatTest"]) one(k, () => true);
  if (s.phase !== "done") s.weighed = false;
  if (!d.probe) s.miss = false;
  if (job !== "fair" || !s.guess) s.grainTest = s.heatTest = false;
  // a matching and a last answer are right or not as they stand; a race stays solved while it is run again with other beakers
  s.ok = d.match || d.why ? stepMet(s) : incoming.ok === true && job !== "free" && (!d.options || s.guess > 0) && (job !== "fair" || (s.grainTest && s.heatTest));
  return s;
}
function dedupe(s) { // a beaker belongs to one curve
  const seen = new Set();
  for (const k of ["p1", "p2", "p3"]) { if (s[k] && seen.has(s[k])) s[k] = 0; seen.add(s[k]); }
}

// ---------- the clock and the axes ----------
const NICE = [1.5, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 40, 60, 80, 100, 150, 200, 300, 400, 600, 800, 1000, 1200, 1500, 2000, 3000, 4000, 6000, 8000, 10000, 15000, 20000, 30000, 40000, 50000];
const never = c => run(c).tDone > LONG;
export const isWide = s => s.job === "cat" && s.step === 1 && s.phase !== "ready";
/** Beakers whose curves share the graph now. */
export const plotted = s => (isRace(s) ? [cup(s, "A"), cup(s, "B")] : CURVES[s.set].cups);
/** Length of the time axis in seconds. */
export function span(s) {
  if (isWide(s)) return 30 * DAY;
  const list = plotted(s);
  const aim = isRace(s) && s.phase === "ready" ? stepOf(s).aim : null;
  if (aim) list.push(aim);
  const ends = list.filter(c => !never(c)).map(c => run(c).tDone);
  return ends.length ? NICE.find(n => n >= 1.12 * Math.max(...ends)) : 300;
}
/** The moment the scene shows: the clock during a race, the middle of the ruler when looking back. */
export const now = s => (s.phase !== "done" || s.look >= 1 ? s.look * span(s) : ruler(s).t1 + span(s) / 20);
/** Gas as it is read off: a finished reaction reads its final volume. */
export const reading = (c, t) => (t >= run(c).tDone ? run(c).final : run(c).volume(t));
export function ticks(s) {
  if (isWide(s)) return [0, 10, 20, 30].map(d => ({ t: d * DAY, text: String(d) }));
  const T = span(s), lead = T / 10 ** Math.floor(Math.log10(T));
  const n = lead < 1.4 ? 5 : lead < 1.9 ? 3 : lead < 2.5 ? 4 : lead < 3.5 ? 3 : lead < 4.5 ? 4 : lead < 5.5 ? 5 : lead < 7 ? 3 : 4;
  return Array.from({ length: n + 1 }, (_, i) => ({ t: (T * i) / n, text: vn((T * i) / n, 1) }));
}
export const secs = t => (t >= 2 * DAY ? `${vn(t / DAY)} ngày` : `${vn(t, t < 9.95 ? 1 : 0)} s`);
export const ml = v => `${vn(v)} mL`;
/** "×2" for a number of collisions; never reads as none, or as unchanged, when it is not. */
export const foldWords = v => (v < 0.01 ? "dưới ×0,01" : `×${vn(v, v < 1.095 ? 2 : v < 9.5 ? 1 : 0)}`);
/** The share of collisions that work, in %. */
export const shareWords = c => `${vn(share(c) * 100, share(c) < 0.095 ? 1 : 0)} %`;
export const RACE_SECONDS = 9; // of screen time, at normal pace
export const clockSpeed = s => (span(s) / RACE_SECONDS) * [0.4, 1, 2.5][s.pace - 1];

/** One of the three sketched curves of a question, in mL. */
export const ghost = (s, i, t) => {
  const g = stepOf(s).ghosts[i];
  return g.a * run(stepOf(s).a).volume(t * g.k);
};

// ---------- what the learner does ----------
export const TOOLS = {
  hammer: { f: "grain", name: "Búa", sub: "đập nhỏ" }, lump: { f: "grain", name: "Đá mới", sub: "1 viên" },
  hot: { f: "temp", name: "Nước nóng", sub: "+10 °C" }, ice: { f: "temp", name: "Nước đá", sub: "−10 °C" },
  "c0.1": { f: "conc", name: "0,1 mol/L", sub: "acid" }, "c0.5": { f: "conc", name: "0,5 mol/L", sub: "acid" },
  c1: { f: "conc", name: "1 mol/L", sub: "acid" }, c2: { f: "conc", name: "2 mol/L", sub: "acid" },
  strong: { f: "conc", name: "Acid", sub: "đặc hơn" }, weak: { f: "conc", name: "Acid", sub: "loãng hơn" },
  more: { f: "mass", name: "Thêm đá", sub: "+0,05 g" }, less: { f: "mass", name: "Bớt đá", sub: "−0,05 g" },
  mno2: { f: "cat", name: "MnO₂", sub: "+0,2 g" }, clean: { f: "cat", name: "Cốc mới", sub: "không MnO₂" },
};
/** What a tool makes of a setting. */
export function toolValue(tool, v) {
  if (tool === "hammer") return Math.min(3, v + 1);
  if (tool === "lump" || tool === "clean") return 0;
  if (tool === "hot") return Math.min(RANGE.temp.max, v + 10);
  if (tool === "ice") return Math.max(RANGE.temp.min, v - 10);
  if (tool === "strong") return CONCS.find(c => c > v + 1e-9) ?? RANGE.conc.max;
  if (tool === "weak") return CONCS.findLast(c => c < v - 1e-9) ?? RANGE.conc.min;
  if (tool === "more" || tool === "less") return snap(v + (tool === "more" ? 0.05 : -0.05), RANGE.mass);
  if (tool === "mno2") return snap(v + 0.2, RANGE.cat);
  return Number(tool.slice(1));
}
/** Use a tool on a beaker. Returns "ok", "locked" (the reference beaker) or "same" (nothing to change). */
export function useTool(s, tool, lane) {
  const { f } = TOOLS[tool];
  if (!canChange(s, lane, f)) return "locked";
  if (mustGuess(s)) return "guess";
  const k = KEY[f] + lane, v = toolValue(tool, s[k]);
  if (Math.abs(v - s[k]) < 1e-9) return "same";
  s[k] = v;
  rewind(s);
  return "ok";
}
export const limitWords = (s, tool, lane) => ({
  hammer: "Đá đã vụn như bột, không đập nhỏ hơn được nữa.", lump: "Vẫn đang là 1 viên nguyên.",
  hot: "55 °C là nóng nhất ở đây: đun nóng hơn, hơi acid bay ra nhiều, rất nguy hiểm.", ice: "Đã 5 °C, lạnh như ngăn mát tủ lạnh rồi.",
  strong: "2 mol/L là đặc nhất ở đây.", weak: "0,1 mol/L là loãng nhất ở đây.", more: "0,4 g là nhiều nhất: thêm nữa thì khí đầy ống.", less: "0,1 g là ít nhất ở đây.",
  mno2: "0,4 g MnO₂ là nhiều nhất ở đây.", clean: "Cốc này vốn không có MnO₂.",
})[tool] ?? `Cốc ${NAMES[lane]} đang dùng đúng loại acid này rồi.`;

export const differs = (a, b) => (a.rxn === "perox" ? ["temp", "cat"] : ["grain", "temp", "conc", "mass"]).filter(f => Math.abs(a[f] - b[f]) > 1e-9);

/** The buttons under the message; the scene and the panel show the same ones. */
export function actions(s) {
  const d = stepOf(s), next = s.step + 1 < JOBS[s.job].steps.length;
  const go = next ? { id: "next", label: "Câu tiếp", main: true } : JOB_IDS.indexOf(s.job) < 7 ? { id: "job", label: "Việc tiếp theo", main: true } : null;
  if (d.options && !s.guess) return d.options.map((label, i) => ({ id: `g${i + 1}`, label, guess: i + 1 }));
  if (s.job === "curves") {
    if (s.ok || (d.match && stepMet(s))) return next ? [go] : [go, { id: "set", label: "Bộ đường khác" }];
    if (d.match) return s.p1 && s.p2 && s.p3 ? [{ id: "clear", label: "Xếp lại", main: true }] : [];
    return d.probe ? [{ id: "lock", label: "Chốt chỗ này", main: true }] : [];
  }
  if (s.phase === "run") return [{ id: "skip", label: "Tới lúc kết thúc" }];
  const again = { id: "start", label: s.phase === "ready" ? "Xuất phát!" : "Đua lại", main: true };
  if (s.job === "cat" && s.step === 1) return s.ok ? [go] : [{ id: "start", label: "Đợi 30 ngày", main: true }];
  if (s.phase === "done" && s.job === "cat" && !s.weighed && s.kB > 0) return [{ id: "weigh", label: "Lọc, sấy, cân MnO₂", main: true }];
  if (s.ok && s.phase === "done") return [go, { ...again, main: false }];
  return [again];
}
export function guess(s, n) {
  if (s.guess || !stepOf(s).options || !(n >= 1 && n <= 3)) return false;
  s.guess = n;
  return true;
}
export function start(s) {
  if (!isRace(s) || (stepOf(s).options && !s.guess)) return false;
  Object.assign(s, { phase: "run", look: 0, weighed: false });
  return true;
}
/** Curve i (1 to 3) gets beaker c (1 to 3, 0 = none). */
export function assign(s, i, c) {
  if (!stepOf(s).match || s.ok) return false;
  for (const k of ["p1", "p2", "p3"]) if (c && s[k] === c) s[k] = 0;
  s[`p${i}`] = c;
  return true;
}
export const matchedRight = s => CURVES[s.set].order.filter((c, i) => s[`p${i + 1}`] === c + 1).length;
/** The curve the reading questions are about: the slowest of the three, 1 to 3. */
export const readCurve = s => {
  const { cups, order } = CURVES[s.set];
  const slow = cups.reduce((m, c, i) => (run(c).tDone > run(cups[m]).tDone ? i : m), 0);
  return order.indexOf(slow) + 1;
};
export const readCup = s => CURVES[s.set].cups[CURVES[s.set].order[readCurve(s) - 1]];
export const rightAnswer = s => (stepOf(s).why ? (run(readCup(s)).limit === "acid" ? 2 : 1) : stepOf(s).answer);
/** The ruler laid on the curves: a slice of a tenth of the time axis. */
export function ruler(s) {
  const T = span(s), t1 = s.look * T * 0.9;
  return { t1, t2: t1 + T / 10 };
}
const steepest = s => { const r = ruler(s), c = readCup(s); return averageRate(c, r.t1, r.t2) >= 0.95 * averageRate(c, 0, span(s) / 10); };
export const inTime = s => { const a = run(cup(s, "A")), b = run(cup(s, "B")); return Math.abs(a.final - b.final) < 0.5 && Math.abs(b.tDone - a.tDone) <= 0.1 * a.tDone; };

/** Has this step been achieved, going by the state alone? */
export function stepMet(s) {
  const d = stepOf(s);
  if (d.options && !s.guess) return false;
  if (d.match) return matchedRight(s) === 3;
  if (d.probe) return steepest(s);
  if (d.why) return true;
  if (s.phase !== "done") return false;
  const a = cup(s, "A"), b = cup(s, "B"), only = f => { const x = differs(a, b); return x.length === 1 && x[0] === f; };
  if (s.job === "crush") return only("grain");
  if (s.job === "heat") return only("temp") && s.tB - s.tA === 20;
  if (s.job === "conc") return only("conc") && (s.step === 0 ? s.cB > s.cA : s.cB === 0.1);
  if (s.job === "fair") return s.grainTest && s.heatTest;
  if (s.job === "cat") return s.step === 1 || (s.weighed && s.kB > 0);
  if (s.job === "timer") return inTime(s);
  return false;
}
/** Do the beakers differ in one thing only, at the two levels of the first race? "grain", "heat" or null. */
function fairPair(s) {
  const x = differs(cup(s, "A"), cup(s, "B")), pair = (k, lo, hi) => Math.min(s[k + "A"], s[k + "B"]) === lo && Math.max(s[k + "A"], s[k + "B"]) === hi;
  return x.length !== 1 ? null : x[0] === "grain" && pair("g", 0, 1) ? "grain" : x[0] === "temp" && pair("t", 25, 45) ? "heat" : null;
}
/** A race has reached the end of the time axis: write down a fair test, and mark the step when it is achieved. */
export function settle(s) {
  const f = s.job === "fair" && s.guess && s.phase === "done" && fairPair(s);
  if (f) s[`${f}Test`] = true;
  if (s.ok || !stepMet(s)) return false;
  s.ok = true;
  return true;
}
/** Bit of the job in `won`; finishing the last step finishes the job. */
export const jobBit = s => 1 << JOB_IDS.indexOf(s.job);
export const jobDone = s => s.ok && s.step === JOBS[s.job].steps.length - 1;

// ---------- words: every number in them comes from the functions above ----------
export const grainWords = g => ["1 viên", "8 mảnh", "64 mảnh", "512 mảnh vụn"][g];
export const FACTOR_NAMES = { grain: "độ nhỏ của đá", temp: "nhiệt độ", conc: "nồng độ acid", mass: "lượng đá", cat: "lượng MnO₂" };
export const show = (f, v) => ({ grain: () => grainWords(v), temp: () => `${vn(v)} °C`, conc: () => `${vn(v, 1)} mol/L`, mass: () => `${vn(v, 2)} g`, cat: () => (v ? `${vn(v, 1)} g MnO₂` : "không MnO₂") })[f]();
const times = r => vn(r, r < 9.5 ? 1 : 0);
const mark = n => "①②③"[n - 1];
const cap = t => t[0].toUpperCase() + t.slice(1);

/** What a finished race shows, for any two beakers. */
export function raceWords(s) {
  const a = cup(s, "A"), b = cup(s, "B"), ra = run(a), rb = run(b), x = differs(a, b);
  const va = firstRate(a), vb = firstRate(b), ratio = Math.max(va, vb) / Math.min(va, vb);
  const fast = vb >= va ? "B" : "A", slow = fast === "B" ? "A" : "B", F = cup(s, fast), S = cup(s, slow), rf = run(F), rs = run(S);
  const same = Math.abs(ra.final - rb.final) < 0.5;
  if (!x.length) return never(a) ? "Cả hai cốc đều không có MnO₂ nên gần như không thấy khí." : `Hai cốc giống hệt nhau nên hai đường trùng nhau: cùng ${secs(ra.tDone)}, cùng ${ml(ra.final)}. Hãy đổi một thứ ở một cốc rồi đua lại.`;
  if (x.length > 1) {
    const lead = ratio < 1.05 ? "Lúc đầu hai cốc nhanh ngang nhau" : `${NAMES[fast]} lúc đầu nhanh hơn`;
    return `${lead}, nhưng hai cốc khác nhau tới ${x.length} thứ: ${x.map(f => FACTOR_NAMES[f]).join(", ")}. Không biết được là nhờ cái nào. Mỗi lần chỉ đổi một thứ thôi!`;
  }
  const f = x[0], only = `Chỉ khác ${FACTOR_NAMES[f]}: ${NAMES.A} ${show(f, a[f])}, ${NAMES.B} ${show(f, b[f])}.`;
  if (f === "cat" && !S.cat) return `${only} ${NAMES[fast]} có đủ ${ml(rf.final)} sau ${secs(rf.tDone)}, còn ${NAMES[slow]} gần như chưa có khí.`;
  if (f === "cat") return `${only} Nhiều MnO₂ hơn thì nhanh hơn, gấp ${times(ratio)} lần, nhưng khí cuối vẫn bằng nhau: ${ml(ra.final)}.`;
  if (f === "mass") {
    const [M, L] = a.mass > b.mass ? ["A", "B"] : ["B", "A"], rm = run(cup(s, M)), rl = run(cup(s, L));
    return same ? `${only} Nhưng ở cả hai cốc acid đều hết trước, nên khí cuối bằng nhau: ${ml(ra.final)}.`
      : `${only} Nhiều đá hơn nên nhiều khí hơn: ${ml(rm.final)} so với ${ml(rl.final)}.${rm.limit === "acid" ? ` Cốc ${NAMES[M]} còn thừa đá vì acid hết trước.` : ""}`;
  }
  if (f === "conc" && !same) {
    const both = rf.limit === "acid";
    return `${only} ${both ? "Ở cả hai cốc acid đều hết trước khi hết đá" : `Cốc ${NAMES[slow]} hết acid trong khi đá vẫn còn`}, nên ${both ? "acid đặc hơn cho nhiều khí hơn" : `${NAMES[slow]} vừa chậm vừa ít khí hơn`}: ${ml(rs.final)} so với ${ml(rf.final)}.`;
  }
  const why = { grain: "bề mặt rộng hơn, acid chạm được nhiều chỗ hơn", temp: "nhiều va chạm đủ mạnh hơn", conc: "nhiều hạt H⁺ hơn, va chạm dày hơn" }[f];
  return `${only} ${NAMES[fast]} lúc đầu nhanh gấp ${times(ratio)} lần (${why}). Khí cuối vẫn bằng nhau: ${ml(ra.final)}.`;
}

function askWords(s) {
  const a = cup(s, "A"), b = cup(s, "B"), ra = run(a), rb = run(b), g = `${vn(s.mA, 2)} g`;
  switch (s.job + s.step) {
    case "crush0": return `Dê thả ${grainWords(s.gA)} đá vôi ${g} vào acid: ${secs(ra.tDone)} thì hết sủi bọt, được ${ml(ra.final)} khí. Voọc cũng có ${g} nhưng sẽ đập vụn. Đường của Voọc là đường nào?`;
    case "heat0": return `Hai cốc như nhau: ${grainWords(s.gA)} đá, ${show("temp", s.tA)}. Nếu nước của Voọc nóng hơn 20 °C thì phản ứng nhanh gấp mấy lần?`;
    case "heat1": return `Giờ cả hai đều dùng đá vụn như bột, vốn đã rất nhanh: ${secs(ra.tDone)} là xong. Nước của Voọc nóng thêm 20 °C thì sao?`;
    case "conc0": return `Voọc sẽ dùng acid đặc gấp đôi, 2 mol/L, vẫn ${vn(ACID_L * 1000)} mL. Lượng đá không đổi: ${g}. Đường của Voọc là đường nào?`;
    case "conc1": return `Lần này Voọc chỉ có acid rất loãng, 0,1 mol/L, vẫn ${vn(ACID_L * 1000)} mL. Lượng đá không đổi: ${g}. Đường của Voọc sẽ ra sao?`;
    case "fair0": return `Voọc xong sau ${secs(rb.tDone)}, Dê mất ${secs(ra.tDone)}: nhanh gấp ${times(firstRate(b) / firstRate(a))}. Đá của Voọc nhỏ hơn VÀ nước nóng hơn. Nhanh như vậy là nhờ cái nào nhiều hơn?`;
    case "cat0": return "Hai cốc H₂O₂ như nhau, nằm im. Voọc sẽ rắc 0,2 g bột đen MnO₂ vào cốc mình. Khi hết sủi bọt, MnO₂ còn lại bao nhiêu?";
    case "cat1": return "Cốc Dê không có MnO₂ nên chưa thấy khí. Giả sử bình thật kín và ta đợi cả tháng: cốc Dê cho được bao nhiêu khí?";
    case "curves0": return "Ba cốc M, N, P đã vẽ ra ba đường cong. Kéo từng cốc vào đúng đường của nó.";
    case "curves1": return `Xem riêng đường ${mark(readCurve(s))} của cốc ${CUPS[CURVES[s.set].order[readCurve(s) - 1]]}. Từ lúc đầu tới lúc dừng, phản ứng chạy nhanh chậm thế nào?`;
    case "curves2": { const c = readCup(s); return `Từ khoảng ${secs(run(c).tDone)}, đường ${mark(readCurve(s))} nằm ngang: không có thêm khí. Cốc này có ${vn(c.mass, 2)} g đá và ${vn(ACID_L * 1000)} mL acid ${vn(c.conc, 1)} mol/L. Vì sao dừng?`; }
    case "timer0": return `Hẹn lên tới nơi cùng lúc! Dê cần ${secs(ra.tDone)}. Đá của Voọc lỡ nghiền thành bột nên ${secs(run(stepOf(s).b).tDone)} đã xong. Làm sao cho Voọc chậm lại mà vẫn đủ ${ml(ra.final)}?`;
    default: return s.rxn === "perox" ? "Phòng tự do: 10 mL H₂O₂ 0,5 mol/L mỗi cốc. Chạm vào một cốc để chọn, kéo đồ vào, rồi bấm Xuất phát." : "Phòng tự do: đổi gì cũng được, ở cả hai cốc. Đoán trong đầu trước: ai nhanh hơn, ai nhiều khí hơn?";
  }
}
function todoWords(s) {
  switch (s.job + s.step) {
    case "crush0": return s.gB ? `Đá của Voọc đã thành ${grainWords(s.gB)}. ${s.gB < RANGE.grain.max ? "Đập tiếp cũng được, hoặc bấm" : "Bấm"} Xuất phát!` : "Ghi lại rồi! Kéo búa vào cốc Voọc: mỗi lần đập, mọi cạnh đá gãy đôi. Sau đó bấm Xuất phát.";
    case "heat0": case "heat1": return s.tB === 45 ? "Nước của Voọc đã 45 °C, nóng hơn 20 °C. Bấm Xuất phát!" : `Ghi lại rồi! Kéo nước nóng vào cốc Voọc cho tới 45 °C (đang ${vn(s.tB)} °C), rồi bấm Xuất phát.`;
    case "conc0": return s.cB > 1 ? `Cốc Voọc đã là acid ${vn(s.cB, 1)} mol/L. Bấm Xuất phát!` : "Ghi lại rồi! Kéo lọ acid 2 mol/L vào cốc Voọc, rồi bấm Xuất phát.";
    case "conc1": return s.cB === 0.1 ? "Cốc Voọc đã là acid 0,1 mol/L. Bấm Xuất phát!" : "Ghi lại rồi! Kéo lọ acid 0,1 mol/L vào cốc Voọc, rồi bấm Xuất phát.";
    case "fair0": {
      const x = differs(cup(s, "A"), cup(s, "B")), want = fairPair(s);
      if (want && !s[`${want}Test`]) return `Chỉ khác ${want === "grain" ? "đá: 1 viên với 8 mảnh" : "nhiệt độ: 25 °C với 45 °C"}. Công bằng rồi, bấm Xuất phát!`;
      const left = !s.grainTest && !s.heatTest ? "Đua hai lần nữa: một lần chỉ khác đá (1 viên, 8 mảnh), một lần chỉ khác nhiệt độ (25 °C, 45 °C)." : s.grainTest ? "Còn lần đua chỉ khác nhiệt độ: 25 °C với 45 °C." : "Còn lần đua chỉ khác đá: 1 viên với 8 mảnh.";
      return `${x.length === 1 ? `Đang chỉ khác ${FACTOR_NAMES[x[0]]}: công bằng.` : x.length ? "Đang khác cả hai thứ: chưa công bằng." : "Hai cốc đang giống hệt nhau."} ${left}`;
    }
    case "cat0": return s.kB ? `Cốc Voọc đã có ${vn(s.kB, 1)} g MnO₂. Bấm Xuất phát!` : "Ghi lại rồi! Kéo thìa MnO₂ vào cốc Voọc, rồi bấm Xuất phát.";
    case "cat1": return "Ghi lại rồi! Bấm Đợi 30 ngày để tua thời gian.";
    case "timer0": return `Kéo nước đá hoặc lọ acid vào cốc Voọc rồi đua thử. Đạt khi hai bạn xong lệch nhau không quá ${vn(run(cup(s, "A")).tDone * 0.1)} s và Voọc đủ ${ml(run(cup(s, "A")).final)}.`;
    default: return askWords(s);
  }
}
/** Why the finished step came out as it did. */
function whyWords(s) {
  const a = cup(s, "A"), b = cup(s, "B"), ra = run(a), rb = run(b), V = ml(ra.final);
  switch (s.job + s.step) {
    case "crush0": return `${cap(grainWords(s.gB))} xong sau ${secs(rb.tDone)}, 1 viên mất ${secs(ra.tDone)}, nhưng cùng dừng ở ${V}. Đập nhỏ làm bề mặt rộng gấp ${vn(2 ** (s.gB - s.gA))} lần nên nhanh hơn; lượng đá vẫn vậy nên khí vẫn vậy.`;
    case "heat0": return `${secs(rb.tDone)} so với ${secs(ra.tDone)}: nhanh gấp ${times(ra.tDone / rb.tDone)} lần, cứ thêm 10 °C thì khoảng gấp đôi. Số va chạm tăng rất ít, nhưng số va chạm đủ mạnh tăng vọt. Khí cuối vẫn ${V}.`;
    case "heat1": return `Từ ${secs(ra.tDone)} còn ${secs(rb.tDone)}: vẫn nhanh gấp ${times(ra.tDone / rb.tDone)} lần. Phản ứng vốn chậm hay vốn nhanh, đun nóng đều làm nhanh thêm. Khí cuối vẫn ${V}.`;
    case "conc0": return `Acid ${vn(s.cB, 1)} mol/L có nhiều hạt H⁺ hơn nên va chạm dày hơn: xong sau ${secs(rb.tDone)}, Dê mất ${secs(ra.tDone)}. Cả hai cốc đều thừa acid, hết đá là dừng, nên cùng ${V}.`;
    case "conc1": return `Cả cốc chỉ có ${vn(0.1 * ACID_L, 4)} mol HCl, đủ cho ${vn((0.1 * ACID_L / 2) * CACO3, 2)} g đá. Acid hết trước nên khí dừng ở ${ml(rb.final)}, đá còn thừa ${vn(s.mB * run(b).solid(1e9), 2)} g. Chất nào hết trước thì quyết định lượng khí.`;
    case "fair0": return "Đập 1 viên thành 8 mảnh: gấp 2. Nóng hơn 20 °C: gấp 4. Cả hai: 2 × 4 = 8. Vậy nước nóng góp nhiều hơn. Phải đổi từng thứ một mới biết được.";
    case "cat0": return `Cân lại vẫn đủ ${vn(s.kB, 1)} g! MnO₂ là chất xúc tác: làm phản ứng nhanh hơn nhưng không bị hao đi. Khí oxygen là do H₂O₂ phân hủy, không phải từ MnO₂.`;
    case "cat1": return `Sau khoảng ${secs(ra.tDone)}, Dê cũng được ${V}, bằng Voọc. Chất xúc tác chỉ làm nhanh hơn; lượng khí do lượng H₂O₂ quyết định.`;
    case "curves0": return "Khớp cả ba! Đường dốc hơn là nhanh hơn. Đường dừng cao hơn là nhiều khí hơn. Đó là hai chuyện khác nhau.";
    case "curves1": { const c = readCup(s), T = span(s); return `Dốc nhất ngay lúc đầu: ${vn(averageRate(c, 0, T / 10), 2)} mL/s, rồi thoải dần vì chất phản ứng vơi đi, va chạm thưa hơn. Tốc độ phản ứng không đều từ đầu tới cuối.`; }
    case "curves2": {
      const c = readCup(s), need = vn(acidNeeded(c.mass), 4), have = vn(c.conc * ACID_L, 4);
      return run(c).limit === "acid" ? `Hết acid! ${vn(c.mass, 2)} g đá cần ${need} mol HCl, cốc chỉ có ${have} mol. Đá vẫn còn nhưng không còn acid để va chạm.` : `Hết đá! ${vn(c.mass, 2)} g đá chỉ cần ${need} mol HCl, cốc có tới ${have} mol. Acid vẫn còn nhưng không còn đá để va chạm.`;
    }
    case "timer0": {
      const how = [s.tB < s.tA ? "nước lạnh nên ít va chạm đủ mạnh" : "", s.cB < s.cA ? "acid loãng nên va chạm thưa" : ""].filter(Boolean).join(", ");
      return `Dê ${secs(ra.tDone)}, Voọc ${secs(rb.tDone)}, cùng ${V}: ${how || "vừa khớp"}. Tủ lạnh cũng hãm phản ứng như vậy, nên thức ăn để lạnh lâu hỏng hơn.`;
    }
    default: return raceWords(s);
  }
}
function missWords(s) { // the race is over but it was not the one the question needs
  const a = cup(s, "A"), b = cup(s, "B"), ra = run(a), rb = run(b), x = differs(a, b);
  if (s.job === "timer") {
    if (rb.final < ra.final - 0.5) return `Voọc dừng ở ${ml(rb.final)}: acid hết trước khi hết đá nên thiếu khí. Cần acid đặc hơn, và hãm bằng cách khác.`;
    const early = rb.tDone < ra.tDone;
    return `Voọc xong sau ${secs(rb.tDone)}, Dê ${secs(ra.tDone)}: ${early ? "vẫn sớm quá. Làm Voọc chậm hơn nữa" : "lại muộn quá. Làm Voọc nhanh lên một chút"} rồi đua lại.`;
  }
  if (s.job === "heat" && x.length) return `Voọc ${show("temp", s.tB)}: nhanh gấp ${times(firstRate(b) / firstRate(a))} lần so với Dê. Câu hỏi là nóng hơn đúng 20 °C: đưa nước lên 45 °C rồi đua lại.`.replace(/nhanh gấp 0,\d lần so với Dê/, "chậm hơn Dê");
  if (s.job === "conc" && x.length) return `${raceWords(s)} Còn câu hỏi là acid ${s.step ? "0,1" : "2"} mol/L.`;
  if (s.job === "cat" && s.step === 0) return s.kB ? `Voọc đủ ${ml(rb.final)} sau ${secs(rb.tDone)}, Dê gần như chưa có khí. MnO₂ còn lại bao nhiêu? Lọc ra, sấy khô rồi cân xem.` : raceWords(s);
  if (s.job === "fair" && x.length === 1) {
    const f = x[0], good = f === "grain" ? Math.min(s.gA, s.gB) === 0 && Math.max(s.gA, s.gB) === 1 : Math.min(s.tA, s.tB) === 25 && Math.max(s.tA, s.tB) === 45;
    const r = times(Math.max(firstRate(a), firstRate(b)) / Math.min(firstRate(a), firstRate(b)));
    return good ? `So sánh công bằng! ${f === "grain" ? "1 viên thành 8 mảnh" : "25 °C lên 45 °C"}: nhanh gấp ${r} lần. ${f === "grain" ? "Giờ để đá giống nhau, chỉ cho nhiệt độ khác: 25 °C với 45 °C." : "Giờ để nhiệt độ giống nhau, chỉ cho đá khác: 1 viên với 8 mảnh."}`
      : `Công bằng: chỉ khác ${FACTOR_NAMES[f]}, nhanh gấp ${r} lần. Nhưng lần đua đầu là ${f === "grain" ? "1 viên với 8 mảnh" : "25 °C với 45 °C"}: thử đúng hai mức đó.`;
  }
  return raceWords(s);
}
function runWords(s) {
  const t = now(s), a = run(cup(s, "A")), b = run(cup(s, "B")), da = t >= a.tDone, db = t >= b.tDone;
  if (isWide(s)) return da ? "Dê cũng lên tới nơi rồi!" : `Ngày thứ ${vn(Math.floor(t / DAY) + 1)}: cốc Dê vẫn ra khí từng chút một.`;
  if (da !== db) {
    const [f, o, c] = da ? ["A", "B", cup(s, "B")] : ["B", "A", cup(s, "A")];
    return never(c) ? `${NAMES[f]} đã dừng: hết H₂O₂. ${NAMES[o]} vẫn gần như chưa có khí.` : `${NAMES[f]} đã dừng ở ${ml(run(cup(s, f)).final)}, ${NAMES[o]} vẫn đang ra khí. ${NAMES[o]} sẽ dừng ở đâu?`;
  }
  return da ? "Cả hai đã dừng: đường cong nằm ngang." : "Đang phản ứng! Khí đẩy pít-tông lên, bút vẽ đường cong cao bằng đúng mức pít-tông.";
}
function matchWords(s) {
  const { cups, order } = CURVES[s.set];
  if (!(s.p1 && s.p2 && s.p3)) return askWords(s);
  const i = order.findIndex((c, j) => s[`p${j + 1}`] !== c + 1), put = s[`p${i + 1}`] - 1, c = cups[put], d = cups[order[i]], n = matchedRight(s);
  const lead = n ? `Đúng ${n}, còn sai. ` : "Chưa khớp. ";
  if (Math.abs(run(c).final - run(d).final) > 0.5) return `${lead}Đường ${mark(i + 1)} dừng ở ${ml(run(d).final)}, nhưng cốc ${CUPS[put]} (${vn(c.mass, 2)} g đá, acid ${vn(c.conc, 1)} mol/L) chỉ có thể cho ${ml(run(c).final)}.`.replace("chỉ có thể cho", run(c).final < run(d).final ? "nhiều nhất chỉ cho" : "phải cho tới");
  return `${lead}Đường của cốc ${CUPS[put]} phải ${firstRate(c) > firstRate(d) ? "dốc" : "thoải"} hơn đường ${mark(i + 1)}: so độ nhỏ của đá, nhiệt độ và nồng độ acid.`;
}
/** The line in the speech bubble: { lead, text, tone }. A function of the state alone. */
export function message(s) {
  const d = stepOf(s), plain = text => ({ lead: "", text, tone: "ink" });
  const verdict = d.options && s.guess ? (s.guess === rightAnswer(s) ? "Đúng như em đoán! " : "Khác với em đoán! ") : "";
  if (d.options && !s.guess) return plain(askWords(s));
  if ((s.ok || d.match) && (s.phase === "done" || !isRace(s)) && stepMet(s)) return { lead: verdict, text: whyWords(s), tone: verdict.startsWith("Khác") ? "warn" : "good" };
  if (d.match) return { ...plain(matchWords(s)), tone: s.p1 && s.p2 && s.p3 ? "warn" : "ink" };
  if (d.probe) {
    const r = ruler(s), c = readCup(s), dv = run(c).volume(r.t2) - run(c).volume(r.t1);
    return { lead: s.miss ? "Chưa phải chỗ nhanh nhất. " : "", text: `Kéo khung đo tới chỗ dốc nhất rồi chốt. Từ ${secs(r.t1)} đến ${secs(r.t2)}: ${dv < 0.05 ? "gần như không thêm khí" : `thêm ${vn(dv, 1)} mL`}, tức ${dv / (r.t2 - r.t1) < 0.005 ? "chưa tới 0,01" : vn(dv / (r.t2 - r.t1), 2)} mL/s.`, tone: s.miss ? "warn" : "ink" };
  }
  if (s.phase === "run") return plain(runWords(s));
  if (s.job === "fair" && s.phase === "done" && s.gA === 0 && s.gB === 1 && s.tA === 25 && s.tB === 45) return { lead: verdict, text: "Hai thứ đổi cùng lúc nên lần đua này không cho biết nhờ cái nào. Hãy đua lại, mỗi lần chỉ để hai cốc khác nhau MỘT thứ.", tone: s.guess === 3 ? "good" : "warn" };
  if (s.phase === "done") return { lead: "", text: missWords(s), tone: s.job === "free" ? "ink" : "warn" };
  return plain(todoWords(s));
}
/** Formulas with the numbers of the two beakers, for grade 10. */
export function formulaWords(s) {
  if (s.rxn === "perox") return `v = k·C(H₂O₂), MnO₂ làm k lớn hơn. Đổi nhiệt độ: v₂/v₁ = γ^((T₂ − T₁)/10), γ = ${GAMMA}`;
  const c = isRace(s) ? [s.tA, s.tB] : CURVES[s.set].cups.map(q => q.temp).sort((x, y) => x - y).filter((_, i) => i !== 1);
  const [t1, t2] = [Math.min(...c), Math.max(...c)];
  return `v = k·S·C(HCl)   ·   v₂/v₁ = γ^((T₂ − T₁)/10) = ${GAMMA}^((${t2} − ${t1})/10) = ${vn(GAMMA ** ((t2 - t1) / 10), 1)}   ·   v trung bình = ΔV/Δt`;
}
export const EQUATIONS = { stone: "CaCO₃(s) + 2HCl(aq) → CaCl₂(aq) + CO₂(g) + H₂O(l)", perox: "2H₂O₂(aq) → 2H₂O(l) + O₂(g)" };
export const SAFETY = "Làm thật: chỉ ở phòng thí nghiệm, có giáo viên, đeo kính và găng tay.";
