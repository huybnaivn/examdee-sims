// Growing crystals: how much salt water can hold, and what happens to the rest.
// Solubility S = grams of solute that saturate 100 g of WATER (not of solution) at a given temperature.
//
// The beaker on the bench is a live model with three pools of solute, in grams:
//   dissolved            in the solution
//   grown                crystal on the thing hung in the beaker
//   loose (derived)      grains lying on the bottom = added − dissolved − grown
// so the solute always adds up by construction. Everything that crystallises is assumed to end up in
// `grown` or `loose`; in a real beaker some also sticks to the glass.

export const TEMPS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]; // °C

// Rounded handbook values, g of anhydrous solute per 100 g of water, at the temperatures in TEMPS.
// Between table points the curve is a straight line (linear interpolation).
export const SOLUTES = {
  KNO3: { formula: "KNO₃", name: "potassium nitrate", table: [13.3, 20.9, 31.6, 45.8, 63.9, 85.5, 110, 138, 169, 202, 246] },
  NaCl: { formula: "NaCl", name: "sodium chloride", table: [35.7, 35.8, 36.0, 36.3, 36.6, 37.0, 37.3, 37.8, 38.4, 39.0, 39.8] },
  KCl: { formula: "KCl", name: "potassium chloride", table: [27.6, 31.0, 34.0, 37.0, 40.0, 42.6, 45.5, 48.3, 51.1, 54.0, 56.7] },
  CuSO4: { formula: "CuSO₄", name: "copper(II) sulfate", table: [14.3, 17.4, 20.7, 25.0, 28.5, 33.3, 40.0, 47.1, 55.0, 64.2, 75.4] },
};

// Oxygen under a total pressure of 1 atm, in mg of O₂ per 100 g of water (note: milligrams).
export const GAS = { formula: "O₂", name: "khí oxygen", table: [6.94, 5.37, 4.34, 3.59, 3.08, 2.66, 2.27, 1.86, 1.38, 0.79, 0] };
export const AIR_SHARE = 0.21; // share of O₂ in air; water under air takes up that share of the value above

export const LIMITS = { water: [50, 200], added: [0, 250], temp: [0, 100] };
export const BENCH = { min: 0, max: 80, step: 10 }; // °C the lamp and the ice can reach here
export const TANK = { min: 10, max: 40, step: 5, start: 35 }; // °C, the fish tank
export const SPOONS = [5, 10, 20]; // g
export const JUG = 50; // g of water per pour
export const FAN = 10; // g of water that evaporates per go
export const HANGS = {
  star: { name: "ngôi sao giấy", on: "lên ngôi sao", short: "sao" },
  leaf: { name: "chiếc lá", on: "lên chiếc lá", short: "lá" },
  thread: { name: "sợi chỉ", on: "vào sợi chỉ", short: "sợi chỉ" },
  none: { name: "không treo gì", on: "", short: "trống" },
};
const EPS = 0.005; // g, below this two masses count as equal
export const MIN_CRYSTAL = 0.5; // g, the smallest crystal worth lifting out

const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const own = (table, key) => typeof key === "string" && Object.hasOwn(table, key);

function interpolate(table, t) {
  const x = clamp(t, LIMITS.temp) / 10;
  const i = Math.min(TEMPS.length - 2, Math.floor(x));
  return table[i] + (table[i + 1] - table[i]) * (x - i);
}

/** Solubility of a solid (g / 100 g water) at t °C. */
export const solubility = (key, t) => interpolate((own(SOLUTES, key) ? SOLUTES[key] : SOLUTES.KNO3).table, t);
/** Solubility of O₂ (mg / 100 g water) at t °C with nothing but O₂ and water vapour above it, 1 atm. */
export const gasSolubility = t => interpolate(GAS.table, t);
/** O₂ held by water that stands in ordinary air (mg / 100 g water). */
export const airOxygen = t => AIR_SHARE * gasSolubility(t);
/** Largest mass (g) that `water` g of water keeps dissolved at t °C. */
export const capacity = (key, water, t) => (solubility(key, t) * water) / 100;

export const STATUS = { unsaturated: 0, saturated: 1, supersaturated: 2 };

/**
 * The textbook experiment on paper: dissolve `added` g in `water` g at t1, then bring the solution to t2.
 * Masses in g. `crystallised` is what leaves the solution between t1 and t2. The live beaker below must
 * end up at the same numbers.
 */
export function analyse(s) {
  const key = own(SOLUTES, s.solute) ? s.solute : "KNO3";
  const water = clamp(s.water, LIMITS.water);
  const added = clamp(s.added, LIMITS.added);
  const s1 = solubility(key, s.t1);
  const s2 = solubility(key, s.t2);
  const cap1 = (s1 * water) / 100;
  const cap2 = (s2 * water) / 100;
  const dissolved1 = Math.min(added, cap1);
  const undissolved1 = added - dissolved1; // never dissolved at t1; it also acts as seed crystal
  // Without any crystal to start on, a solution cooled below saturation can stay supersaturated.
  const supersaturated = !s.seed && undissolved1 === 0 && dissolved1 > cap2;
  const dissolved = supersaturated ? dissolved1 : Math.min(added, cap2);
  const crystallised = Math.max(0, dissolved1 - dissolved);
  const status = supersaturated ? STATUS.supersaturated : added >= cap2 ? STATUS.saturated : STATUS.unsaturated;
  return { key, water, added, s1, s2, cap1, cap2, dissolved1, undissolved1, dissolved, solid: added - dissolved, crystallised, status };
}

const HYDRATE_WATER = 90.1 / 159.6; // g of water that 1 g of CuSO₄ takes along in CuSO₄·5H₂O
/**
 * Real mass (g) of the blue crystals CuSO₄·5H₂O at equilibrium. x g of CuSO₄ leave with 0,565·x g of
 * water, and what stays behind is still saturated: (added − x) / (water − 0,565·x) = S / 100.
 */
export function hydrateMass(added, water, t) {
  const S = solubility("CuSO4", t) / 100;
  const x = (added - S * water) / (1 - HYDRATE_WATER * S);
  return Math.min(Math.max(0, x), added, water / HYDRATE_WATER) * (1 + HYDRATE_WATER);
}

// ---------- state ----------
export const MISSIONS = {
  free: { n: 0, label: "Tự do trồng tinh thể", short: "" },
  star: { n: 1, label: "Đơn 1. Tinh thể 40 g cho tủ kính", short: "Tinh thể 40 g cho tủ kính, lệch tối đa 3 g" },
  clear: { n: 2, label: "Đơn 2. Chai 60 g KNO₃, giao ở 20 °C, không rơi hạt nào", short: "Chai 60 g KNO₃, giao ở 20 °C, không rơi hạt nào" },
  jars: { n: 3, label: "Đơn 3. Ba lọ mất nhãn, lọ nào cho tinh thể to?", short: "Từ lọ mất nhãn, tinh thể 50 g sau một lần làm nguội" },
  fish: { n: 4, label: "Đơn 4. Bể cá ngày nắng nóng", short: "Bể cá cần 0,9 mg O₂ trong 100 g nước" },
};
export const ORDERS = ["star", "clear", "jars", "fish"];
export const WANT = { star: 40, starOff: 3, clear: 60, clearTemp: 20, jars: 50, oxygen: 0.9, tankMin: 15 };

export const JARS = ["A", "B", "C"];
const MIXES = [
  ["NaCl", "KNO3", "KCl"], ["KCl", "NaCl", "KNO3"], ["KNO3", "KCl", "NaCl"],
  ["NaCl", "KCl", "KNO3"], ["KNO3", "NaCl", "KCl"], ["KCl", "KNO3", "NaCl"],
];
export const MIX_COUNT = MIXES.length;
const TRACES = [...Object.keys(SOLUTES), ...JARS, "O2"];
const noTraces = () => Object.fromEntries(TRACES.map(k => [k, []]));

export const initialState = () => ({
  mission: "free",
  solute: "KNO3",
  jar: "A", // order 3: which unlabelled jar is in use
  mixNo: 1, // order 3: which salt sits in which jar
  water: 100, // g
  added: 60, // g of solute in the beaker, in whatever form
  dissolved: 31.6, // g
  grown: 28.4, // g of crystal on the hanging thing
  fine: 0, // 0–1, share of the loose grains that is ground fine
  temp: 20, // °C now
  target: 20, // °C the learner asked for
  cooling: "slow", // "slow": big crystals on the hanging thing; "fast": ice bath, small ones on the bottom
  hang: "star",
  seed: false, // a seed crystal was dropped into a clear solution
  spoon: 10, // g
  crushed: false, // grind the next spoonfuls
  regrown: false, // the hanging crystal has been through a reheating
  fell: false, // order 2: grains have fallen out since the solution was last hot and clear
  minutes: 0, // time in the experiment
  traced: { ...noTraces(), KNO3: [[20, 37.8]] }, // stretches of each curve the learner has reached, °C
  showCurve: false,
  tank: TANK.start, // °C, the fish tank now
  tankTarget: TANK.start,
  guess: "none",
  verdict: "none", // "right" | "wrong" once the guess has been put to the test
  shelf: [{ solute: "CuSO4", jar: "", shape: "thread", mass: 20 }], // crystals on display, oldest first; one sample to begin with
  done: { star: false, clear: false, jars: false, fish: false },
  told: { free: false, star: false, clear: false, jars: false, fish: false }, // questions guessed right
});

export const DOMES = 3;
export const soluteKey = s => {
  if (s.mission === "jars") return MIXES[(s.mixNo ?? 1) - 1]?.[JARS.indexOf(s.jar)] ?? "NaCl";
  return own(SOLUTES, s.solute) ? s.solute : "KNO3";
};
/** Name to print: an unlabelled jar keeps its secret until order 3 is done. */
export const saltName = s => (s.mission === "jars" ? (s.done.jars ? `${SOLUTES[soluteKey(s)].formula} (lọ ${s.jar})` : `muối lọ ${s.jar}`) : SOLUTES[soluteKey(s)].formula);
export const traceKey = s => (s.mission === "fish" ? "O2" : s.mission === "jars" ? s.jar : soluteKey(s));

export const solidOf = s => Math.max(0, s.added - s.dissolved);
export const looseOf = s => Math.max(0, s.added - s.dissolved - s.grown);
export const capOf = s => capacity(soluteKey(s), s.water, s.temp);
export const nowSolubility = s => solubility(soluteKey(s), s.temp);
/** g of dissolved solute for every 100 g of water: the height of the dot on the graph. */
export const strength = s => (100 * s.dissolved) / s.water;
export const isStill = s => s.temp === s.target;
/** Nothing left to happen: at temperature, and solid and solution have stopped exchanging. */
export function isSettled(s) {
  if (!isStill(s)) return false;
  const gap = s.dissolved - capOf(s);
  if (solidOf(s) > EPS) return Math.abs(gap) <= EPS;
  return gap <= EPS || !hasNucleus(s);
}
export function statusOf(s) {
  const gap = s.dissolved - capOf(s);
  if (gap > EPS) return STATUS.supersaturated;
  return gap >= -EPS ? STATUS.saturated : STATUS.unsaturated;
}
/** Something for crystals to start on: the hanging thing, grains, a seed, a stirred or shocked solution. */
export const hasNucleus = (s, stir = 0) => s.hang !== "none" || s.seed || solidOf(s) > EPS || stir > 0.05 || (s.cooling === "fast" && s.temp > s.target);
/** Clear, but holding more than it should: waits for a seed. */
export const isWaiting = s => statusOf(s) === STATUS.supersaturated && !hasNucleus(s);

// ---------- the live beaker ----------
export const RATE = { heat: 8, slow: 5, fast: 12, tank: 6 }; // °C per second of screen time
const BURST = 45; // g/s, the fastest crystals can appear
const LAG = 0.12; // s, how closely crystallising follows the falling limit

/** Minutes of the real experiment that pass in one second on screen. */
export const speed = s => (s.temp > s.target && s.cooling === "slow" ? 30 : 1);

/**
 * How fast solid goes into solution, g per second on screen. Stirring, grinding and heat speed it up;
 * only heat changes where it stops. Surface goes with mass^(2/3); the nearer to saturation, the slower.
 */
export function dissolveRate(s, stir = 0) {
  const cap = capOf(s);
  const solid = solidOf(s);
  if (solid <= 0 || s.dissolved >= cap) return 0;
  const loose = looseOf(s);
  const surface = (Math.max(loose > EPS ? loose : s.grown, 3) / 10) ** (2 / 3) * (loose > EPS ? 1 + 1.5 * s.fine : 0.8);
  const warmth = 1 + Math.max(-15, s.temp - 20) / 30;
  return 2.6 * surface * warmth * (0.25 + 0.75 * (1 - s.dissolved / cap)) * (1 + 5 * clamp(stir, [0, 1]));
}

/** Join the stretch a…b to the ones already traced; touching stretches merge. */
export function addTrace(list, a, b) {
  let [lo, hi] = a <= b ? [a, b] : [b, a];
  const rest = [];
  for (const [p, q] of list) {
    if (q < lo - 0.6 || p > hi + 0.6) rest.push([p, q]);
    else { lo = Math.min(lo, p); hi = Math.max(hi, q); }
  }
  return [...rest, [lo, hi]].sort((x, y) => x[0] - y[0]);
}
export const isTraced = (s, key, t) => (s.traced[key] ?? []).some(([a, b]) => t >= a - 0.3 && t <= b + 0.3);
/** The learner has found this stretch of the curve, or asked to see it all. */
export const isKnown = s => s.showCurve || isTraced(s, traceKey(s), s.temp);

/** Let `dt` seconds of screen time pass. `stir` is 0 (still) to 1 (stirred hard). */
export function advance(s, dt, stir = 0) {
  const before = s.temp;
  const fast = s.cooling === "fast" && s.temp > s.target;
  s.minutes = Math.min(1e6, s.minutes + (isSettled(s) && !stir ? 0 : dt * speed(s)));
  const gap = s.target - s.temp;
  if (gap !== 0) {
    const v = (gap > 0 ? RATE.heat : fast ? RATE.fast : RATE.slow) * dt;
    s.temp = Math.abs(gap) <= v ? s.target : s.temp + Math.sign(gap) * v;
    if (gap > 0 && s.grown > EPS) s.regrown = true;
  }
  const cap = capOf(s);
  const excess = s.dissolved - cap;
  if (excess > EPS && hasNucleus(s, stir)) {
    const m = Math.min(excess, Math.min(BURST, Math.max(1, excess / LAG)) * dt);
    const loose = looseOf(s);
    // Grains on the bottom are crystals too, and take their share. Cooled in ice, everything snows down.
    const share = s.hang === "none" || fast ? 0 : (s.grown + 2) / (s.grown + 2 + loose);
    s.dissolved -= m;
    s.grown += m * share;
    const rest = m * (1 - share);
    if (rest > 0) s.fine = (s.fine * loose + rest) / (loose + rest);
  } else if (excess < 0 && solidOf(s) > 0) {
    const m = Math.min(-excess, solidOf(s), dissolveRate(s, stir) * dt);
    s.dissolved += m;
    s.grown = Math.min(s.grown, Math.max(0, s.added - s.dissolved)); // loose grains go first
  }
  tidy(s, cap);
  // While crystals grow the solution runs a little behind the falling limit; that still counts as on the curve.
  if (solidOf(s) > EPS && s.dissolved - cap <= 0.12 * cap && cap - s.dissolved <= 0.03 * cap + 0.05) {
    const k = traceKey(s);
    if (!s.traced[k].some(([a, b]) => a <= Math.min(before, s.temp) && b >= Math.max(before, s.temp))) s.traced[k] = addTrace(s.traced[k], before, s.temp);
  }
  if (s.mission === "clear") {
    if (solidOf(s) > 0.05) s.fell = true;
    else if (s.temp >= 60) s.fell = false;
  }
}

/** Remove rounding dust so that masses at rest are the exact textbook numbers. */
function tidy(s, cap = capOf(s)) {
  if (solidOf(s) <= EPS && s.dissolved <= cap + EPS) {
    s.dissolved = s.added;
    s.grown = 0;
    s.fine = 0;
    s.regrown = false;
    if (s.dissolved < cap - EPS) s.seed = false; // a seed crystal dissolves too
  } else if (solidOf(s) > 0 && Math.abs(s.dissolved - cap) <= EPS) s.dissolved = Math.min(s.added, cap);
  if (looseOf(s) <= EPS) s.grown = Math.max(0, s.added - s.dissolved) * (s.grown > 0 ? 1 : 0);
}

/** Run until nothing changes any more (used by tests, and to check the live beaker against the paper sum). */
export function settle(s, stir = 1) {
  for (let i = 0; i < 40000 && !(isSettled(s) || (isStill(s) && isWaiting(s) && !stir)); i++) advance(s, 1 / 60, stir);
  return s;
}

// ---------- what the learner can do ----------
/** Fair comparison in order 3: always 100 g of water. */
export const waterLocked = s => s.mission === "jars" || s.mission === "fish";

/** Put in g grams of solute. Returns what really went in. */
export function addSalt(s, g) {
  const m = Math.max(0, Math.min(g, LIMITS.added[1] - s.added));
  if (!(m > 0)) return 0;
  const loose = looseOf(s);
  s.fine = (s.fine * loose + (s.crushed ? m : 0)) / (loose + m);
  s.added += m;
  return m;
}
/** Change the mass of water by g grams (+ pour, − evaporate). Returns the real change. */
export function changeWater(s, g) {
  if (waterLocked(s)) return 0;
  const next = clamp(s.water + g, LIMITS.water);
  const real = next - s.water;
  s.water = next;
  return real;
}
export const setTarget = (s, t) => { s.target = clamp(Math.round(t / BENCH.step) * BENCH.step, [BENCH.min, BENCH.max]); };
export const setTank = (s, t) => { s.tankTarget = clamp(Math.round(t / TANK.step) * TANK.step, [TANK.min, TANK.max]); };

export const canSwapHang = s => s.grown < MIN_CRYSTAL;
export function hangUp(s, kind) {
  if (!own(HANGS, kind) || !canSwapHang(s)) return false;
  s.hang = kind;
  s.grown = 0; // a speck too small to lift stays behind as a loose grain
  return true;
}
export function dropSeed(s) {
  s.seed = true;
  if (statusOf(s) === STATUS.unsaturated && solidOf(s) <= EPS) { s.seed = false; return false; } // it dissolves
  return true;
}
/** Empty the beaker: 100 g of plain water at room temperature, the same thing hanging in it. */
export function freshBeaker(s) {
  Object.assign(s, { water: 100, added: 0, dissolved: 0, grown: 0, fine: 0, temp: 20, target: 20, seed: false, regrown: false, fell: false, minutes: 0 });
}
/** One salt per beaker: another one means a clean beaker. */
export function pickSalt(s, key) {
  if (s.mission === "jars" ? !JARS.includes(key) || key === s.jar : !own(SOLUTES, key) || key === s.solute) return false;
  if (s.mission === "jars") s.jar = key; else s.solute = key;
  freshBeaker(s);
  return true;
}
export const canHarvest = s => s.mission !== "fish" && s.hang !== "none" && s.grown >= MIN_CRYSTAL;
/** Lift the crystal out and put it on display. Returns it, or null. */
export function harvest(s) {
  if (!canHarvest(s)) return null;
  const crystal = { solute: soluteKey(s), jar: s.mission === "jars" ? s.jar : "", shape: s.hang, mass: s.grown, regrown: s.regrown };
  s.added = Math.max(s.dissolved, s.added - s.grown);
  s.grown = 0;
  s.regrown = false;
  s.shelf = [...s.shelf, { solute: crystal.solute, jar: crystal.jar, shape: crystal.shape, mass: crystal.mass }].slice(-DOMES);
  return crystal;
}

export function startMission(s, id) {
  s.mission = own(MISSIONS, id) ? id : "free";
  s.guess = "none";
  s.verdict = "none";
  if (s.mission === "free") {
    // the beaker of the first screen: a star that already carries a crystal
    freshBeaker(s);
    const { solute, added, dissolved, grown, hang } = initialState();
    Object.assign(s, { solute, added, dissolved, grown, hang });
    return;
  }
  if (s.mission === "fish") {
    s.tank = s.tankTarget = TANK.start;
    s.traced.O2 = [];
    return;
  }
  freshBeaker(s);
  s.cooling = "slow";
  s.crushed = false;
  s.hang = s.mission === "clear" ? "none" : s.hang === "none" ? "star" : s.hang;
  if (s.mission !== "jars") s.solute = "KNO3";
  if (s.mission === "clear") Object.assign(s, { added: WANT.clear, dissolved: WANT.clear, temp: 60, target: 60 });
  if (s.mission === "jars") {
    if (s.done.jars) { s.mixNo = (s.mixNo % MIX_COUNT) + 1; s.done.jars = false; }
    s.jar = "A";
    for (const j of JARS) s.traced[j] = [];
  }
}

// ---------- the fish tank ----------
export function advanceTank(s, dt) {
  const before = s.tank;
  const gap = s.tankTarget - s.tank;
  const v = RATE.tank * dt;
  s.tank = Math.abs(gap) <= v ? s.tankTarget : s.tank + Math.sign(gap) * v;
  s.traced.O2 = addTrace(s.traced.O2, before, s.tank);
}
/** 0 calm, 1 uneasy, 2 gulping at the surface. The two temperatures are illustrative. */
export const fishMood = t => (t > 29 ? 2 : t > 24 ? 1 : 0);

// ---------- missions ----------
/** Orders 2 and 4 are met by the scene itself; orders 1 and 3 by the crystal that was lifted out. */
export function missionMet(s, crystal = null) {
  const mass = crystal ? Math.round(crystal.mass * 100) / 100 : 0; // judged as printed, to 0,01 g
  if (s.mission === "star") return !!crystal && Math.abs(mass - WANT.star) <= WANT.starOff + 1e-9;
  if (s.mission === "jars") return mass >= WANT.jars && !crystal.regrown;
  if (s.mission === "clear") {
    return soluteKey(s) === "KNO3" && isStill(s) && s.temp <= WANT.clearTemp && !s.fell && solidOf(s) <= EPS
      && s.dissolved >= WANT.clear - EPS && statusOf(s) !== STATUS.supersaturated;
  }
  if (s.mission === "fish") return s.tank === s.tankTarget && s.tank >= WANT.tankMin && airOxygen(s.tank) >= WANT.oxygen;
  return false;
}

// ---------- guess before you see ----------
export const QUESTIONS = {
  free: { n: 0, right: "same", options: { all: "Tan hết", some: "Tan thêm một ít", same: "Không tan thêm" } },
  star: { n: 1, right: "less", options: { full: "Được đủ 40 g", less: "Được ít hơn 40 g" } },
  clear: { n: 2, right: "falls", options: { stays: "Vẫn trong suốt", falls: "Có hạt rơi ra" } },
  jars: { n: 3, right: "differ", options: { alike: "Thêm như nhau", differ: "Thêm khác nhau" } },
  fish: { n: 4, right: "more", options: { more: "Nhiều hơn", same: "Như cũ", less: "Ít hơn" } },
};
/** The scene already gives the answer away, so it is too late to guess. */
export function answerShown(s) {
  if (s.mission === "star") return s.grown >= MIN_CRYSTAL || s.done.star;
  if (s.mission === "clear") return s.fell || s.temp < 38 || s.done.clear;
  if (s.mission === "jars") return jarsCompared(s) || s.done.jars;
  if (s.mission === "fish") return s.tank !== TANK.start || s.done.fish;
  return false;
}
/** The question that fits the scene right now, or null. */
export function questionText(s) {
  if (s.verdict !== "none" || answerShown(s)) return null;
  if (s.mission === "free") {
    if (!isSettled(s) || solidOf(s) < 1) return null;
    return `Trong cốc còn ${num(solidOf(s), 2)} g ${saltName(s)} rắn. Khuấy thật mạnh thì sao?`;
  }
  if (s.mission === "star") return "Cho 40 g muối vào, đun tan hết rồi để nguội: có được tinh thể 40 g không?";
  if (s.mission === "clear") return "60 g KNO₃ đã tan hết trong 100 g nước 60 °C. Cứ thế để nguội đến 20 °C thì sao?";
  if (s.mission === "jars") return "Đun nước từ 20 °C lên 60 °C: ba loại muối này tan thêm được như nhau không?";
  return "Nước nóng, cá ngoi lên mặt nước ngáp. Làm mát nước thì O₂ tan được nhiều hơn hay ít hơn?";
}
export const setGuess = (s, g) => { if (s.verdict === "none" && questionText(s)) s.guess = own(QUESTIONS[s.mission].options, g) ? g : "none"; };
/** The three jars have shown the learner their answer once two of them were followed up to 60 °C. */
export const jarsCompared = s => JARS.filter(j => isTraced(s, j, 60) && (s.traced[j].length > 1 || s.traced[j][0][0] <= 40)).length >= 2;

/** Settle the guess once the scene has shown the answer. Returns "right", "wrong" or "" if there was none. */
export function judge(s) {
  if (s.verdict !== "none") return "";
  if (s.guess === "none") return "";
  s.verdict = s.guess === QUESTIONS[s.mission].right ? "right" : "wrong";
  return s.verdict;
}

// ---------- words ----------
export function num(n, digits = 1) {
  if (Math.abs(n) < 0.5 * 10 ** -digits) n = 0;
  return n.toLocaleString("vi-VN", { maximumFractionDigits: digits }).replace("-", "−");
}
/** Masses at rest are exact to 2 decimals; while they run, one decimal is enough. */
export const grams = (s, n) => num(n, isSettled(s) ? 2 : 1);

const WHY = {
  free: "Nước đã giữ hết mức. Khuấy chỉ làm tan nhanh hơn, không làm tan nhiều hơn.",
  star: "Nước nguội vẫn giữ lại một phần muối, nên tinh thể luôn nhẹ hơn chỗ muối đã cho vào.",
  clear: "100 g nước ở 20 °C chỉ giữ được 31,6 g KNO₃. Phần thừa phải rơi ra, trừ khi thêm nước.",
  jars: "Nóng lên thì muối nào cũng tan thêm, nhưng có loại thêm rất nhiều, có loại gần như không.",
  fish: "Chất khí ngược với các muối này: nước càng mát càng giữ được nhiều O₂.",
};
export const verdictText = s => (s.verdict === "right" ? "Em đoán đúng! " : s.verdict === "wrong" ? "Chưa đúng. " : "") + WHY[s.mission];

/** One or two short sentences: what the beaker is doing and why. Numbers appear only once they are found. */
export function explain(s, stir = 0) {
  if (s.mission === "fish") return explainFish(s);
  const S = nowSolubility(s);
  const t = `${num(s.temp, 0)} °C`;
  const name = saltName(s);
  const solid = solidOf(s);
  const loose = looseOf(s);
  const g = n => grams(s, n);
  if (s.added <= EPS) return `Cốc chỉ có ${num(s.water, 0)} g nước ở ${t}. Kéo một thìa muối thả vào cốc.`;
  const status = statusOf(s);
  if (s.mission === "clear" && s.fell && isStill(s) && isSettled(s)) {
    if (solid > EPS) return `Có hạt rơi ra dọc đường: ${g(solid)} g. Đun lại đến 60 °C cho tan hết, thêm nước rồi mới để nguội.`;
    return "Hạt đã tan lại, nhưng dọc đường có hạt rơi ra nên chưa đạt. Đun đến 60 °C rồi làm nguội lại từ đầu.";
  }
  if (isWaiting(s) && s.mission === "clear" && isStill(s)) return `Trong veo mà đang giữ thừa ${g(s.dissolved - capOf(s))} g: quá bão hòa! Xe giao hàng chỉ cần xóc nhẹ là rơi ra.`;
  if (isWaiting(s) && !isStill(s)) return "Nguội chậm và sạch bụi: đã vượt mức bão hòa mà vẫn trong veo, vì chưa có mầm tinh thể nào.";
  if (isWaiting(s)) return `Trong veo mà đang giữ thừa ${g(s.dissolved - capOf(s))} g: quá bão hòa! Chưa có mầm nên chưa kết tinh. Thả hạt mầm xem.`;
  const falling = s.temp > s.target;
  if (status === STATUS.supersaturated) {
    if (falling && s.cooling === "fast") return "Nguội quá nhanh: phần thừa rơi xuống thành hạt vụn. Khối lượng vẫn vậy, chỉ khác cỡ hạt.";
    if (s.hang === "none") return "Phần muối nước không giữ nổi đang tách ra thành hạt rắn.";
    return `${falling ? "Nước nguội giữ được ít muối hơn" : "Nước không giữ nổi chừng ấy muối"}: phần thừa bám ${HANGS[s.hang].on}${loose > 0.05 ? " và cả vào hạt dưới đáy" : ""}.`;
  }
  if (solid <= EPS) {
    if (status === STATUS.saturated) return `Vừa tròn bão hòa: thêm một hạt nữa ở ${t} cũng không tan.`;
    if (falling) return "Đang nguội, nước vẫn còn giữ hết được muối. Chưa có gì kết tinh.";
    const room = capOf(s) - s.dissolved;
    if (isKnown(s)) return `Tan hết: chưa bão hòa. Ở ${t} cốc này còn hòa tan thêm được ${g(room)} g.`;
    return `Tan hết, muối vẫn ở trong nước (cốc nặng thêm ${num(s.added, 2)} g). Chưa bão hòa: vẫn còn hòa tan thêm được.`;
  }
  if (status === STATUS.unsaturated) {
    if (s.temp < s.target) return "Nước nóng lên giữ được nhiều muối hơn, nên muối rắn tan tiếp.";
    return stir > 0.05 ? "Khuấy làm muối tan nhanh hơn." : "Muối đang tan. Khuấy, đun nóng hoặc nghiền mịn thì tan nhanh hơn.";
  }
  if (!isStill(s)) return falling ? "Nước nguội dần, phần thừa tiếp tục kết tinh." : "Nước nóng lên, muối rắn tan tiếp.";
  if (s.added > 0 && s.grown >= MIN_CRYSTAL && s.grown < 5 && soluteKey(s) === "NaCl" && s.mission !== "jars") {
    return "NaCl nóng hay lạnh cũng tan gần như nhau, nên làm nguội chỉ được rất ít. Muốn nhiều, phải cho nước bay hơi như ở ruộng muối.";
  }
  if (Math.abs(s.water - 100) < 0.5) return `Bão hòa: ở ${t}, 100 g nước chỉ giữ được ${num(S, 2)} g ${name}. Còn ${g(solid)} g ở dạng rắn.`;
  return `Bão hòa: mỗi 100 g nước giữ ${num(S, 2)} g, vậy ${num(s.water, 0)} g nước giữ ${g(s.dissolved)} g. Còn ${g(solid)} g rắn.`;
}

/** A second thing to say about a full solution at rest: what the number is counted for. */
export function tip(s) {
  if (s.mission === "fish" || !isSettled(s) || statusOf(s) !== STATUS.saturated || s.dissolved <= EPS) return "";
  return `Độ tan tính cho 100 g nước, không phải 100 g dung dịch: ở đây ${num(s.water, 0)} g nước và ${num(s.dissolved, 2)} g muối là ${num(s.water + s.dissolved, 2)} g dung dịch.`;
}

function explainFish(s) {
  const o = num(airOxygen(s.tank), 2);
  if (s.tank !== s.tankTarget) return s.tankTarget < s.tank ? `Nước mát dần: 100 g nước giữ được ${o} mg O₂ và đang tăng.` : `Nước ấm lên: O₂ thoát ra, 100 g nước chỉ còn giữ được ${o} mg.`;
  if (s.tank < WANT.tankMin) return `Nhiều O₂ (${o} mg) nhưng ${num(s.tank, 0)} °C thì cá bị rét. Đừng làm lạnh dưới ${WANT.tankMin} °C.`;
  if (airOxygen(s.tank) >= WANT.oxygen) return `Ở ${num(s.tank, 0)} °C, 100 g nước giữ được ${o} mg O₂. Cá bơi khắp bể.`;
  return `Ở ${num(s.tank, 0)} °C, 100 g nước chỉ giữ được ${o} mg O₂, còn thiếu so với ${num(WANT.oxygen, 1)} mg. Kéo nhiệt kế xuống.`;
}

/** What the shop says about a crystal that was just lifted out. */
export function harvestText(s, crystal) {
  const m = `${num(crystal.mass, 2)} g`;
  if (s.mission === "star") {
    if (missionMet(s, crystal)) return `Tinh thể ${m}: đúng đơn rồi! Số còn lại vẫn tan trong nước.`;
    if (crystal.mass < WANT.star && looseOf(s) > 1) return `Mới được ${m}. Còn ${num(looseOf(s), 2)} g nằm vụn dưới đáy: phải đun cho tan hết rồi mới để nguội chậm.`;
    const kept = `Ở ${num(s.temp, 0)} °C nước còn giữ lại ${num(s.dissolved, 2)} g`;
    return crystal.mass < WANT.star ? `Mới được ${m}, đơn cần 40 g. ${kept}, nên phải cho nhiều muối hơn.` : `Được ${m}, nặng quá đơn 40 g. ${kept}, tính lại lượng muối nhé.`;
  }
  if (s.mission === "jars") {
    if (missionMet(s, crystal)) return `Tinh thể ${m} chỉ sau một lần nguội! Lọ ${crystal.jar} là ${SOLUTES[crystal.solute].formula}: càng nóng tan càng nhiều hơn hẳn.`;
    if (crystal.regrown && Math.round(crystal.mass * 100) / 100 >= WANT.jars) return `${m}, nhưng qua nhiều lần đun rồi nguội. Đơn này cần 50 g chỉ sau một lần làm nguội.`;
    if (looseOf(s) > 1) return `Lọ ${crystal.jar} cho ${m}, đơn cần 50 g. Còn ${num(looseOf(s), 2)} g nằm vụn dưới đáy: đun cho tan hết rồi mới để nguội.`;
    return `Lọ ${crystal.jar} cho ${m}, đơn cần 50 g. Đun nóng hơn, cho nhiều muối hơn, hay thử lọ khác?`;
  }
  return `Tinh thể ${SOLUTES[crystal.solute].formula} nặng ${m} đã lên tủ kính. Trong cốc còn ${num(s.dissolved, 2)} g đang tan.`;
}

/** Safety line for what is on the bench now; "" when nothing special applies. */
export function safety(s) {
  if (s.mission === "fish") return "";
  if (s.mission === "jars" && !s.done.jars) return "Không bao giờ nếm hóa chất để đoán tên. Hãy làm thí nghiệm.";
  if (Math.max(s.temp, s.target) >= 50) return "Cốc nóng: dùng kẹp gỗ, không cầm bằng tay.";
  if (soluteKey(s) === "CuSO4") return "CuSO₄ có hại: đeo găng và kính, không chạm tay, không nếm.";
  return "Trong phòng thí nghiệm, không nếm bất cứ thứ gì.";
}

export const clock = minutes => {
  const m = Math.floor(minutes + 1e-6);
  return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ""}`;
};

// ---------- untrusted state ----------
/** Keep only known keys with usable values, and make the masses add up again. */
export function sanitize(incoming, base = initialState()) {
  const src = incoming && typeof incoming === "object" ? incoming : {};
  const out = {};
  const pick = (key, table) => { out[key] = own(table, src[key]) ? src[key] : base[key]; };
  const number = (key, range, whole = false) => {
    const v = clamp(typeof src[key] === "number" && Number.isFinite(src[key]) ? src[key] : base[key], range);
    out[key] = whole ? Math.round(v) : v;
  };
  const flag = key => { out[key] = typeof src[key] === "boolean" ? src[key] : base[key]; };
  pick("mission", MISSIONS);
  pick("solute", SOLUTES);
  pick("hang", HANGS);
  out.jar = JARS.includes(src.jar) ? src.jar : base.jar;
  out.cooling = src.cooling === "fast" || src.cooling === "slow" ? src.cooling : base.cooling;
  out.spoon = SPOONS.includes(src.spoon) ? src.spoon : base.spoon;
  number("mixNo", [1, MIX_COUNT], true);
  number("water", LIMITS.water);
  number("added", LIMITS.added);
  number("temp", [BENCH.min, BENCH.max]);
  number("target", [BENCH.min, BENCH.max]);
  out.target = Math.round(out.target / BENCH.step) * BENCH.step;
  number("tank", [TANK.min, TANK.max]);
  number("tankTarget", [TANK.min, TANK.max]);
  out.tankTarget = Math.round(out.tankTarget / TANK.step) * TANK.step;
  number("minutes", [0, 1e6]);
  number("fine", [0, 1]);
  for (const key of ["seed", "crushed", "regrown", "fell", "showCurve"]) flag(key);
  if (out.mission === "jars") out.water = 100;
  // No solution can hold more than it could at the hottest the bench allows.
  number("dissolved", [0, Math.min(out.added, capacity(soluteKey(out), out.water, BENCH.max))]);
  number("grown", [0, out.hang === "none" ? 0 : out.added - out.dissolved]);
  const flags = v => (v && typeof v === "object" ? v : {});
  out.done = Object.fromEntries(ORDERS.map(id => [id, flags(src.done)[id] === true]));
  out.told = Object.fromEntries(Object.keys(QUESTIONS).map(id => [id, flags(src.told)[id] === true]));
  out.traced = noTraces();
  const given = src.traced === undefined ? base.traced : flags(src.traced);
  for (const k of TRACES) {
    if (!Array.isArray(given[k])) continue;
    for (const r of given[k].slice(0, 20)) {
      if (Array.isArray(r) && Number.isFinite(r[0]) && Number.isFinite(r[1])) out.traced[k] = addTrace(out.traced[k], clamp(r[0], [0, 80]), clamp(r[1], [0, 80]));
    }
  }
  out.shelf = (Array.isArray(src.shelf) ? src.shelf : base.shelf).slice(-DOMES).filter(c => c && own(SOLUTES, c.solute) && own(HANGS, c.shape) && c.shape !== "none" && Number.isFinite(c.mass))
    .map(c => ({ solute: c.solute, jar: JARS.includes(c.jar) ? c.jar : "", shape: c.shape, mass: clamp(c.mass, [MIN_CRYSTAL, LIMITS.added[1]]) }));
  out.guess = own(QUESTIONS[out.mission].options, src.guess) ? src.guess : "none";
  out.verdict = out.guess !== "none" && (src.verdict === "right" || src.verdict === "wrong") ? (out.guess === QUESTIONS[out.mission].right ? "right" : "wrong") : "none";
  return out;
}
