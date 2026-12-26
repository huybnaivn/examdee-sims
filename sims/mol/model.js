// Counting by weighing, at a stall on a floating market. One chain ties everything together:
//   n = N / N_A = m / M,  and for a GAS at 25 °C and 1 bar also  n = V / 24,79 L.
// Atomic masses are the rounded school values (Cl = 35,5), so every molar mass is a school number too.
// Six jobs plus a shop with orders. Every number and every sentence on screen is made here.

export const NA = 6.022e23; // mol⁻¹, Avogadro constant as printed in the textbooks
export const VM = 24.79; // L/mol, molar volume of a gas at 25 °C and 1 bar (điều kiện chuẩn)
export const AIR = 29; // g/mol, average for air
export const DOT = 1e23; // particles that one drawn dot stands for

export const ATOMIC_MASS = { H: 1, He: 4, C: 12, N: 14, O: 16, Na: 23, Mg: 24, Al: 27, S: 32, Cl: 35.5, Ar: 40, Ca: 40, Fe: 56, Cu: 64, Ag: 108 };

// gas: a gas at 25 °C and 1 bar. particle: what one "hạt" of the substance is. density in g/cm³ (solids and liquids).
export const SUBSTANCES = [
  { id: "H2O", name: "Nước", gas: false, particle: "phân tử", density: 1 },
  { id: "CO2", name: "Carbon dioxide", gas: true, particle: "phân tử" },
  { id: "NaCl", name: "Sodium chloride", gas: false, particle: "cặp ion", density: 2.17 },
  { id: "O2", name: "Oxygen", gas: true, particle: "phân tử" },
  { id: "Fe", name: "Sắt", gas: false, particle: "nguyên tử", density: 7.87 },
  { id: "C12H22O11", name: "Đường", gas: false, particle: "phân tử", density: 1.59 },
  { id: "N2", name: "Nitrogen", gas: true, particle: "phân tử" },
  { id: "H2", name: "Hydrogen", gas: true, particle: "phân tử" },
  { id: "CH4", name: "Methane", gas: true, particle: "phân tử" },
  { id: "Ca(OH)2", name: "Calcium hydroxide", gas: false, particle: "đơn vị Ca(OH)₂", density: 2.21 },
  { id: "He", name: "Helium", gas: true, particle: "nguyên tử" },
  { id: "Ar", name: "Argon", gas: true, particle: "nguyên tử" },
  { id: "Al", name: "Nhôm", gas: false, particle: "nguyên tử", density: 2.7 },
  { id: "Cu", name: "Đồng", gas: false, particle: "nguyên tử", density: 8.96 },
  { id: "S", name: "Lưu huỳnh", gas: false, particle: "nguyên tử", density: 2.07 },
  { id: "Mg", name: "Magnesium", gas: false, particle: "nguyên tử", density: 1.74 },
  { id: "C", name: "Than chì", gas: false, particle: "nguyên tử", density: 2.26 },
  { id: "Ag", name: "Bạc", gas: false, particle: "nguyên tử", density: 10.49 },
];
export const substanceById = id => SUBSTANCES.find(x => x.id === id) ?? SUBSTANCES[0];

const SUB = "₀₁₂₃₄₅₆₇₈₉";
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
export const pretty = formula => formula.replace(/\d/g, d => SUB[d]);

/** "Ca(OH)2" -> { Ca: 1, O: 2, H: 2 }. Throws on anything that is not a formula. */
export function parseFormula(formula) {
  const stack = [{}];
  const add = (el, n) => {
    const top = stack[stack.length - 1];
    top[el] = (top[el] ?? 0) + n;
  };
  const token = /([A-Z][a-z]*)(\d*)|(\()|\)(\d*)/y;
  let m;
  let end = 0;
  while ((m = token.exec(formula))) {
    end = token.lastIndex;
    if (m[1]) add(m[1], Number(m[2] || 1));
    else if (m[3]) stack.push({});
    else {
      if (stack.length < 2) throw new Error(`Unbalanced ")" in ${formula}`);
      const group = stack.pop();
      if (!Object.keys(group).length) throw new Error(`Empty group in ${formula}`);
      for (const [el, n] of Object.entries(group)) add(el, n * Number(m[4] || 1));
    }
  }
  if (!formula || end !== formula.length || stack.length !== 1) throw new Error(`Bad formula: ${formula}`);
  return stack[0];
}

/** M in g/mol from the formula and the school atomic masses. */
export function molarMass(formula) {
  let M = 0;
  for (const [el, n] of Object.entries(parseFormula(formula))) {
    if (!(el in ATOMIC_MASS)) throw new Error(`No atomic mass for ${el}`);
    M += ATOMIC_MASS[el] * n;
  }
  return M;
}

/** Amount n (mol) from one known quantity, or null when it cannot be done (a gas volume for something that is no gas). */
export function molFrom(sub, given, value) {
  if (!Number.isFinite(value) || value < 0) return null;
  if (given === "mass") return value / molarMass(sub.id);
  if (given === "mol") return value;
  if (given === "particles") return value / NA; // a plain count
  if (given === "volume") return sub.gas ? value / VM : null;
  return null;
}

/** All four quantities from n. volume is null for a substance that is not a gas at 25 °C and 1 bar. */
export const fromMol = (sub, n) => ({ mol: n, mass: n * molarMass(sub.id), particles: n * NA, volume: sub.gas ? n * VM : null });

/** d(A/B) = M_A / M_B, and d(A/không khí) = M_A / 29. */
export const relativeDensity = (a, b) => molarMass(a) / (b === undefined ? AIR : molarMass(b));
/** Volume of a solid or a liquid from its density, cm³ = mL. */
export const solidVolume = (sub, mass) => (sub.density ? mass / sub.density : null);
/** Side of the cube (cm) and diameter of the ball (cm) with a given volume in cm³. */
export const cubeSide = v => Math.cbrt(v);
export const ballWidth = v => Math.cbrt((6 * v) / Math.PI);
/** Dots drawn for an amount: one dot stands for 10²³ particles, so 1 mol is 6 dots (6,022 rounded). */
export const dotsOf = n => Math.round((Math.max(0, n) * NA) / DOT);

// ---------- numbers as text ----------
/** [mantissa, exponent] with the mantissa rounded to `digits` significant figures, 1 ≤ mantissa < 10. */
export function sci(x, digits = 4) {
  if (!(x > 0) || !Number.isFinite(x)) return [0, 0];
  let e = Math.floor(Math.log10(x));
  let m = Number(((x / 10 ** e) * (1 + 1e-12)).toPrecision(digits)); // 0,25 · 6,022 must round up to 1,506
  if (m >= 10) [m, e] = [m / 10, e + 1];
  if (m < 1) [m, e] = [m * 10, e - 1];
  return [Number(m.toPrecision(digits)), e];
}
const formats = {}; // building a formatter is slow, using one is not
/** Decimal comma, at most `digits` decimals, thousands apart from 10 000 on. */
export function num(n, digits = 1) {
  const group = Math.abs(n) >= 1e4;
  const f = (formats[`${digits}${group}`] ??= new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits, useGrouping: group }));
  return f.format(Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n).replace("-", "−");
}
export const power = e => `10${String(e).replace("-", "⁻").replace(/\d/g, d => SUP[d])}`;
export const sciText = (x, digits = 4) => {
  const [m, e] = sci(x, digits);
  return e >= 0 && e < 4 ? num(x, Math.max(0, digits - 1 - e)) : m === 1 ? power(e) : `${num(m, digits - 1)}·${power(e)}`;
};
const same = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
/** "= 28" when the printed number is exact, "≈ 0,36" when it was rounded. */
export const eq = (x, digits = 2) => `${same(x, Number(x.toFixed(digits))) ? "=" : "≈"} ${num(x, digits)}`;
export const eqSci = (x, digits = 4) => {
  const [m, e] = sci(x, digits);
  return `${same(x / 10 ** e, m) ? "=" : "≈"} ${sciText(x, digits)}`;
};
/** The same for a value that stands alone: "28" or "≈ 0,36". */
const plain = text => text.replace(/^= /, "");
export const massText = g => (g >= 1000 ? `${num(g / 1000, 3)} kg` : g >= 0.0995 ? `${num(g, 2)} g` : g >= 0.0000995 ? `${num(g * 1000, 3)} mg` : `${sciText(g, 2)} g`);
const cap = t => t[0].toUpperCase() + t.slice(1);

const YEAR = 365.25 * 86400;
/** A long time in words, two significant figures. */
export function duration(sec) {
  const two = x => num(Number(x.toPrecision(2)), 1);
  const y = sec / YEAR;
  if (y >= 1e6) return `${two(y / 1e6)} triệu năm`;
  if (y >= 1e3) return `${two(y / 1e3)} nghìn năm`;
  if (y >= 1) return `${two(y)} năm`;
  if (sec >= 86400) return `${two(sec / 86400)} ngày`;
  if (sec >= 3600) return `${two(sec / 3600)} giờ`;
  if (sec >= 60) return `${two(sec / 60)} phút`;
  return sec >= 1 ? `${two(sec)} giây` : "chưa tới 1 giây";
}

// ---------- the jobs ----------
export const JOBS = {
  seeds: { no: 1, tab: "Hạt sen", label: "1. Đếm 1000 hạt mà không đếm" },
  gulp: { no: 2, tab: "Ngụm nước", label: "2. Một ngụm nước có bao nhiêu phân tử?" },
  mole: { no: 3, tab: "Cùng mol", label: "3. Bốn gói 1 mol, gói nào nặng nhất?" },
  mass: { no: 4, tab: "Cùng gam", label: "4. Nặng bằng nhau, bên nào nhiều nguyên tử hơn?" },
  balloon: { no: 5, tab: "Bóng bay", label: "5. Ba quả bóng, mỗi quả 1 mol khí" },
  flask: { no: 6, tab: "Bình lạ", label: "6. Khí gì trong bình không nhãn?" },
  shop: { no: 7, tab: "Soạn đơn", label: "Mở sạp: cân theo đơn của khách" },
};
export const JOB_IDS = Object.keys(JOBS);

// 1. Counting by weighing. `one` is the average mass of one seed, g.
export const SEEDS = {
  sen: { name: "hạt sen", one: 0.8, digits: 1, options: [80, 800, 8000] },
  gao: { name: "hạt gạo", one: 0.02, digits: 2, options: [20, 200, 2000] },
  lac: { name: "hạt đậu phộng", one: 0.5, digits: 1, options: [5, 50, 500] },
};
export const SEED_ORDER = 1000;
export const SEED_SLACK = 10; // 1 %: real seeds are not all alike
export const SEED_MAX = 2000; // what the pan holds
export const LADLE = 10;

// 2. One gulp of water: 18 g, exactly 1 mol. Marks on the rope of powers of ten.
export const ROPE = 27; // the rope runs from 10⁰ to 10²⁷
export const SAND = 7.5e18; // grains of sand on all beaches: a rough estimate, good to a factor of ten at best
export const MARKS = [
  { id: "seeds", value: 1000, text: ["1000", "hạt sen"] },
  { id: "people", value: 8.2e9, text: ["người trên", "Trái Đất"] },
  { id: "sand", value: SAND, text: ["cát của mọi", "bãi biển"] },
];
export const TENTHS = { goal: 5, max: 23 }; // how often nine tenths are poured away
export const COUNT_RATE = 1e9; // particles per second

// 3. Four parcels of 1 mol each.
export const PACKS = ["Al", "Fe", "H2O", "C12H22O11"];
const PACK_NAME = { Al: "nhôm", Fe: "sắt", H2O: "nước", C12H22O11: "đường" };

// 4. Equal masses. a has the heavier atoms; `bar` is one more piece of a, g.
export const PAIRS = [
  { a: "Cu", b: "S", mass: 64, bar: 32 },
  { a: "Ag", b: "Al", mass: 108, bar: 108 },
  { a: "Mg", b: "C", mass: 48, bar: 24 },
];
export const BARS = 5;

// 5. Gases to pump. The middle balloon is always O₂.
export const LIGHT = ["H2", "He", "CH4"];
export const HEAVY = ["CO2", "Ar"];
export const STROKE = 0.25; // mol per stroke, into each balloon
export const STROKES = 4;
export const WATER_ML = 18; // 1 mol of liquid water: 18 g, about 18 mL

// 6. Rigid flasks: weighed pumped empty, then full. Being rigid, both displace the same air, so the
// difference of the two weighings is the mass of the gas, buoyancy or not.
export const FLASKS = [
  { gas: "CO2", V: 2.479, shell: 512 },
  { gas: "CH4", V: 4.958, shell: 846.5 },
  { gas: "O2", V: 1.2395, shell: 305.2 },
  { gas: "N2", V: 4.958, shell: 851.3 },
  { gas: "H2", V: 2.479, shell: 509.6 },
];
export const LABELS = ["H2", "CH4", "N2", "O2", "CO2"];

// 7. The shop. Jars, and what customers ask for: n is the amount of the substance itself.
export const JARS = ["Fe", "Al", "NaCl", "C12H22O11", "H2O"];
const JAR_NAME = { Fe: "sắt", Al: "nhôm", NaCl: "muối ăn", C12H22O11: "đường", H2O: "nước" };
export const ORDERS = [
  { item: "Fe", n: 0.5, ask: "0,5 mol sắt" },
  { item: "H2O", n: 2, ask: "2 mol nước" },
  { item: "Al", n: 0.5, ask: "3,011·10²³ nguyên tử nhôm", by: "N" },
  { item: "NaCl", n: 0.2, ask: "0,2 mol muối ăn NaCl" },
  { item: "H2O", n: 0.5, ask: "lượng nước có 1 mol nguyên tử H", by: "H" },
  { item: "C12H22O11", n: 0.25, ask: "0,25 mol đường" },
  { item: "H2O", n: 1, ask: "1 mol nước lỏng, tức là 24,79 L đúng không", by: "V" },
];
export const SHOP_MAX = 200; // g on the pan
export const SHOP_SLACK = 0.02;
export const orderMass = o => o.n * molarMass(o.item);

export const initialState = () => ({
  job: "seeds",
  g1: "none", g2: "none", g3: "none", // answers to the questions of the current job
  done: "", // jobs finished, as digits: "13"
  // 1
  seed: "sen", count: 0, pure: true, sample: 0, sent: 0,
  // 2
  buoy: 6, anchored: false, tenths: 0,
  // 3
  opened: "",
  // 4
  pair: 1, boxedA: false, boxedB: false, bars: 0, checked: -1,
  // 5
  light: "H2", heavy: "CO2", strokes: 0, cut: false, water: false,
  // 6
  flask: 1, sawEmpty: false, sawFull: false, label: "none",
  // 7
  order: 1, jar: "Fe", grams: 0, given: 0,
});

const seedOf = s => SEEDS[s.seed] ?? SEEDS.sen;
export const pairOf = s => PAIRS[s.pair - 1] ?? PAIRS[0];
export const flaskOf = s => FLASKS[s.flask - 1] ?? FLASKS[0];
export const orderOf = s => ORDERS[s.order - 1] ?? null; // null: weighing without a customer
export const gasesOf = s => [s.light, "O2", s.heavy];
export const packName = id => PACK_NAME[id];
export const jarName = id => JAR_NAME[id];
const low = id => ({ H2: "hydrogen", O2: "oxygen", CO2: "carbon dioxide" })[id] ?? substanceById(id).name.toLowerCase();

/** Start a job afresh. Finished jobs stay finished; the chosen seed, pair, gases, flask and order stay too. */
export function startJob(s, id) {
  const base = initialState();
  const keep = ["done", "seed", "pair", "light", "heavy", "flask", "order"];
  for (const key of Object.keys(base)) if (!keep.includes(key)) s[key] = base[key];
  s.job = JOB_IDS.includes(id) ? id : "seeds";
  if (s.job === "shop") s.jar = JARS[0];
}

// ---------- 1. seeds ----------
export const seedMass = (s, count = s.count) => count * seedOf(s).one;
export const seedOk = s => s.sent > 0 && Math.abs(s.sent - SEED_ORDER) <= SEED_SLACK;
/** k ladles of ten counted seeds onto the pan (or off it, k < 0). */
export function ladle(s, k) {
  const next = Math.min(SEED_MAX, Math.max(0, s.count + k * LADLE));
  if (next === s.count) return false;
  s.count = next;
  if (!next) s.pure = true;
  if (s.pure && next) s.sample = next; // counted by hand and weighed: worth a note
  return true;
}
/** Seeds straight from the sack: nobody has counted these. */
export function pour(s, seeds) {
  const before = s.count;
  s.count = Math.min(SEED_MAX, s.count + Math.max(0, Math.round(seeds)));
  if (s.count > before) s.pure = false;
  return s.count - before;
}
export function emptyPan(s) { s.count = 0; s.pure = true; }
export function sendSeeds(s) {
  if (s.g1 === "none" || !s.count) return null;
  s.sent = s.count;
  return seedOk(s);
}

// ---------- 2. gulp ----------
export const gulpMol = s => 10 ** -s.tenths;
export const gulpMass = s => 18 * gulpMol(s);
export const gulpCount = s => NA * gulpMol(s);
/** Width of the water as a round drop, mm, and the same as text. */
export const dropWidth = s => 10 * ballWidth(gulpMass(s));
export const widthText = mm => (mm >= 0.1 ? `${num(Number(mm.toPrecision(2)), 2)} mm` : mm >= 1e-4 ? `${num(Number((mm * 1e3).toPrecision(2)), 2)} µm` : `${num(Number((mm * 1e6).toPrecision(2)), 2)} nm`);
export function anchor(s) {
  if (s.anchored) return null;
  s.anchored = true;
  return Math.abs(s.buoy - Math.log10(NA)) <= 1;
}
export function keepTenth(s) {
  if (!s.anchored || s.tenths >= TENTHS.max) return false;
  s.tenths++;
  return true;
}

// ---------- 3. parcels ----------
export const isOpen = (s, id) => s.opened.includes(PACKS.indexOf(id));
export function weighPack(s, id) {
  const k = PACKS.indexOf(id);
  if (k < 0 || s.g1 === "none") return false;
  if (!isOpen(s, id)) s.opened = [...s.opened, k].map(Number).sort().join("");
  return true;
}
const allOpen = s => s.opened.length === PACKS.length;
const heaviest = PACKS.reduce((a, b) => (molarMass(b) > molarMass(a) ? b : a));

// ---------- 4. equal masses ----------
export const massA = s => pairOf(s).mass + s.bars * pairOf(s).bar;
export const molA = s => massA(s) / molarMass(pairOf(s).a);
export const molB = s => pairOf(s).mass / molarMass(pairOf(s).b);
export const boxed = s => s.boxedA && s.boxedB;
export function box(s, side) {
  if (s.g1 === "none") return false;
  const key = side === "a" ? "boxedA" : "boxedB";
  if (s[key]) return false;
  s[key] = true;
  return true;
}
export function addBar(s, k) {
  if (!boxed(s)) return false;
  const next = Math.min(BARS, Math.max(0, s.bars + k));
  if (next === s.bars) return false;
  s.bars = next;
  return true;
}
export function checkMatch(s) {
  if (!boxed(s)) return null;
  s.checked = s.bars;
  return same(molA(s), molB(s));
}
const matched = s => s.checked === s.bars && same(molA(s), molB(s));

// ---------- 5. balloons ----------
export const pumpedMol = s => s.strokes * STROKE;
export const full = s => s.strokes === STROKES;
export function pump(s) {
  if (s.g1 === "none" || full(s)) return false;
  s.strokes++;
  return true;
}
export function cutStrings(s) {
  if (s.g2 === "none" || s.cut || !full(s)) return false;
  s.cut = true;
  return true;
}
export function pourWater(s) {
  if (s.g3 === "none" || s.water || !s.cut) return false;
  s.water = true;
  return true;
}
/** What the air does to n mol of a gas (the rubber is left out): > 0 rises, < 0 sinks. Grams. */
export const lift = (gas, n) => (AIR - molarMass(gas)) * n;

// ---------- 6. flask ----------
export const flaskMol = s => flaskOf(s).V / VM;
export const flaskGas = s => flaskMol(s) * molarMass(flaskOf(s).gas); // g
export const flaskReading = (s, isFull) => flaskOf(s).shell + (isFull ? flaskGas(s) : 0);
export function weighFlask(s, isFull) {
  if (s.g1 === "none") return false;
  s[isFull ? "sawFull" : "sawEmpty"] = true;
  return true;
}
export const canLabel = s => s.sawEmpty && s.sawFull;
export function stick(s, gas) {
  if (!canLabel(s) || !LABELS.includes(gas) || s.label === flaskOf(s).gas) return null;
  s.label = gas;
  return gas === flaskOf(s).gas;
}

// ---------- 7. shop ----------
const tenth = x => Math.round(x * 10) / 10;
export function setGrams(s, g) { s.grams = tenth(Math.min(SHOP_MAX, Math.max(0, Number.isFinite(g) ? g : 0))); }
export function takeJar(s, id) {
  if (!JARS.includes(id) || id === s.jar) return false;
  s.jar = id;
  s.grams = 0;
  s.given = 0; // what was handed over came from the other jar
  return true;
}
export const shopOk = s => {
  const o = orderOf(s);
  return !!o && s.jar === o.item && s.given > 0 && Math.abs(s.given - orderMass(o)) <= SHOP_SLACK * orderMass(o) + 1e-9;
};
export function deliver(s) {
  if (!orderOf(s) || !s.grams) return null;
  s.given = s.grams;
  return shopOk(s);
}
export function takeOrder(s, no) {
  s.order = Math.min(ORDERS.length, Math.max(0, Math.round(no) || 0));
  s.grams = 0;
  s.given = 0;
}
export const shopMol = s => s.grams / molarMass(s.jar);

// ---------- where the learner stands ----------
/** ask, ask2, ask3: a question is open. won: the job is finished. Anything else: hands-on work. */
export function phase(s) {
  if (s.job === "gulp") return !s.anchored ? "ask" : s.tenths >= TENTHS.goal ? "won" : "work";
  if (s.job === "shop") return !orderOf(s) ? "free" : s.given === s.grams && shopOk(s) ? "won" : "work";
  if (s.g1 === "none") return "ask";
  if (s.job === "seeds") return s.count === s.sent && seedOk(s) ? "won" : "work";
  if (s.job === "mole") return !allOpen(s) ? "work" : s.g2 === "same" ? "won" : "ask2";
  if (s.job === "mass") return !boxed(s) ? "work" : matched(s) ? "won" : "match";
  if (s.job === "balloon") return !full(s) ? "work" : s.g2 === "none" ? "ask2" : !s.cut ? "cut" : s.g3 === "none" ? "ask3" : s.water ? "won" : "water";
  if (s.job === "flask") return !canLabel(s) ? "work" : s.label === flaskOf(s).gas ? "won" : "label";
  return "work";
}
export const isWon = s => phase(s) === "won";

/** The open question: which key it fills and the answers to pick from. */
export function question(s) {
  const p = phase(s);
  if (!p.startsWith("ask")) return null;
  const options = (list, name = id => id) => list.map(value => ({ value, label: name(value) }));
  if (s.job === "seeds") return { key: "g1", options: seedOf(s).options.map(g => ({ value: String(g), label: `cỡ ${massText(g)}` })) };
  if (s.job === "mole" && p === "ask") return { key: "g1", options: options(PACKS, id => cap(PACK_NAME[id])) };
  if (s.job === "mole") return { key: "g2", options: [{ value: "sugar", label: "Đường" }, { value: "iron", label: "Sắt" }, { value: "same", label: "Bằng nhau" }] };
  if (s.job === "mass") return { key: "g1", options: [{ value: "a", label: substanceById(pairOf(s).a).name }, { value: "b", label: substanceById(pairOf(s).b).name }, { value: "same", label: "Bằng nhau" }] };
  if (s.job === "balloon" && p === "ask") return { key: "g1", options: [{ value: "light", label: `Quả ${pretty(s.light)}` }, { value: "heavy", label: `Quả ${pretty(s.heavy)}` }, { value: "same", label: "Bằng nhau" }] };
  if (s.job === "balloon" && p === "ask2") return { key: "g2", options: [{ value: "light", label: `Chỉ ${pretty(s.light)}` }, { value: "heavy", label: `Chỉ ${pretty(s.heavy)}` }, { value: "all", label: "Cả ba quả" }] };
  if (s.job === "balloon") return { key: "g3", options: [{ value: "gas", label: "Cũng 24,79 L" }, { value: "small", label: "Vài thìa thôi" }] };
  if (s.job === "flask") return { key: "g1", options: [{ value: "full", label: "Bình có khí" }, { value: "same", label: "Bằng nhau" }, { value: "empty", label: "Bình hút hết khí" }] };
  return null;
}
export function answer(s, value) {
  const q = question(s);
  if (!q || !q.options.some(o => o.value === value)) return null;
  s[q.key] = value;
  return q.key;
}
const RIGHT = {
  mole: { g1: () => heaviest }, mass: { g1: () => "b" },
  balloon: { g1: () => "same", g2: () => "light", g3: () => "small" }, flask: { g1: () => "full" },
  seeds: { g1: s => String(SEED_ORDER * seedOf(s).one) },
};
/** Predictions whose outcome is now visible: [{ q: 1, right: true }]. The follow-up check of job 3 is no prediction. */
export function revealed(s) {
  const p = phase(s);
  const seen = {
    seeds: p === "won" ? ["g1"] : [], mole: allOpen(s) ? ["g1"] : [], mass: boxed(s) ? ["g1"] : [],
    balloon: [full(s) && "g1", s.cut && "g2", s.water && "g3"].filter(Boolean), flask: canLabel(s) ? ["g1"] : [],
  }[s.job] ?? [];
  if (s.job === "gulp" && s.anchored) return [{ q: 1, right: Math.abs(s.buoy - Math.log10(NA)) <= 1 }];
  return seen.filter(key => s[key] !== "none").map(key => ({ q: Number(key[1]), right: s[key] === RIGHT[s.job][key](s) }));
}

// ---------- what the stallholder says ----------
const times = x => num(Number(x.toPrecision(1)), 0); // the sand itself is only an estimate
const missOf = (s, key) => s[key] === RIGHT[s.job][key](s);

function talkSeeds(s, p) {
  const { name, one } = seedOf(s);
  if (p === "ask") return { text: `Khách mua ${SEED_ORDER} ${name}. Đếm từng hạt thì hết buổi chợ! Đoán xem ${SEED_ORDER} hạt nặng cỡ nào?` };
  if (p === "won") {
    const off = Math.abs(s.sent - SEED_ORDER);
    const said = missOf(s, "g1") ? "" : ` (em đoán ${massText(Number(s.g1))})`;
    return { tone: "good", text: `Đếm lại được ${s.sent} hạt, ${off ? `chỉ lệch ${off} hạt` : "không lệch hạt nào"}! 1 hạt nặng ${num(one, 2)} g nên ${SEED_ORDER} hạt nặng ${num(one * SEED_ORDER, 1)} g${said}. Em vừa đếm bằng cân.` };
  }
  const note = s.sample ? `${s.sample} hạt nặng ${num(seedMass(s, s.sample), 2)} g` : "";
  if (s.sent && s.sent === s.count) {
    const off = s.sent - SEED_ORDER;
    const tip = note ? `${note}, vậy 1 hạt nặng ${num(one, 2)} g. Tính lại xem ${SEED_ORDER} hạt nặng mấy gam?` : "Đổ hết ra, đong thử một gáo 10 hạt xem nặng bao nhiêu đã.";
    return { tone: "warn", text: `Khách đếm được ${s.sent} hạt, ${off < 0 ? "thiếu" : "thừa"} ${Math.abs(off)} hạt. ${tip}` };
  }
  if (note) return { text: `${note}. Vậy ${SEED_ORDER} hạt nặng mấy gam? Nghiêng bao đổ tới số đó rồi giao khách.` };
  if (s.count) return { text: "Trên cân có bao nhiêu hạt? Chưa biết được. Đổ hết ra, đong thử một gáo 10 hạt đã." };
  return { text: "Kéo gáo 10 hạt lên cân. Biết 10 hạt nặng bao nhiêu thì tính được 1000 hạt." };
}

function talkGulp(s, p) {
  if (p === "ask") return { text: "Một ngụm nước 18 g có bao nhiêu phân tử nước? Kéo phao dọc dây tới chỗ em đoán rồi thả neo." };
  const N = gulpCount(s);
  if (s.tenths === 0) {
    const gap = Math.log10(NA) - s.buoy;
    const said = Math.abs(gap) <= 1 ? "Em đoán rất gần!" : `Em đoán ${power(s.buoy)}, ${gap > 0 ? "còn thiếu" : "quá tay"} cỡ ${Math.abs(gap) < 1.5 ? "10" : power(Math.round(Math.abs(gap)))} lần.`;
    return { tone: Math.abs(gap) <= 1 ? "good" : "", text: `6,022·10²³ phân tử, gọi là 1 mol! ${said} Đổ bớt, mỗi lần chỉ giữ 1/10, tới khi chỉ còn ngang số hạt cát.` };
  }
  if (p === "work") return { text: `Còn ${massText(gulpMass(s))} nước mà vẫn có ${sciText(N, 2)} phân tử, gấp khoảng ${times(N / SAND)} lần số hạt cát. Đổ tiếp!` };
  if (s.tenths === TENTHS.goal) return { tone: "good", text: `Chỉ còn ${massText(gulpMass(s))} nước, một chấm chưa tới 1 mm, mà đã ngang số hạt cát của mọi bãi biển! Đếm không xuể nên nhà hóa học phải cân.` };
  if (s.tenths < TENTHS.max) return { tone: "good", text: `Còn ${massText(gulpMass(s))} nước, vẫn có ${sciText(N, 2)} phân tử. Đổ mãi tới đâu thì hết nước?` };
  return { tone: "good", text: `Đổ ${TENTHS.max} lần, chỉ còn khoảng ${num(N, 0)} phân tử nước. Chẻ một phân tử ra nữa thì không còn là nước.` };
}

function talkMole(s, p) {
  if (p === "ask") return { text: "Ghe này bán chất theo mol, như chợ bán trứng theo tá. Bốn gói, mỗi gói đúng 1 mol. Gói nào nặng nhất?" };
  if (p === "work") {
    const left = PACKS.length - s.opened.length;
    return { text: left === PACKS.length ? `Em đoán ${PACK_NAME[s.g1]}. Kéo từng gói lên cân để kiểm tra.` : `Cùng 1 mol mà số cân ra khác nhau. Còn ${left} gói nữa.` };
  }
  const M = id => `${num(molarMass(id))} g`;
  if (p === "won") return { tone: "good", text: `Đúng! Gói nào cũng 6,022·10²³ hạt. Khối lượng khác nhau vì từng hạt nặng khác nhau: phân tử đường ${num(molarMass("C12H22O11"))} amu, nguyên tử sắt ${num(molarMass("Fe"))} amu.` };
  if (s.g2 !== "none") return { tone: "warn", text: "Chưa đúng. Mol là cách đếm, giống như tá: 1 tá trứng và 1 tá dưa đều có 12 quả. Bốn gói đều ghi 1 mol. Gói nào nhiều hạt nhất?" };
  const said = missOf(s, "g1") ? "Em đoán đúng, đường" : `Em đoán ${PACK_NAME[s.g1]} (${M(s.g1)}), nhưng đường`;
  return { text: `${said} nặng nhất: ${M("C12H22O11")}. Thế gói nào có nhiều hạt (nguyên tử hoặc phân tử) nhất?` };
}

function talkMass(s, p) {
  const { a, b, mass, bar } = pairOf(s);
  const [A, B] = [low(a), low(b)], [MA, MB] = [molarMass(a), molarMass(b)];
  if (p === "ask") return { text: `Cân thăng bằng: ${mass} g ${A} bên trái, ${mass} g ${B} bên phải. Bên nào nhiều nguyên tử hơn?` };
  if (p === "work") return { text: `Chia thành từng hộp 1 mol: kéo hộp lên đĩa cân. 1 mol ${A} cần ${MA} g, 1 mol ${B} chỉ cần ${MB} g.` };
  const [nA, nB] = [molA(s), molB(s)];
  if (p === "won") return { tone: "good", text: `Cùng ${num(nB)} mol nên cùng số nguyên tử, mà cân lệch hẳn: ${massA(s)} g ${A}, ${mass} g ${B}. Bằng số hạt không có nghĩa là bằng khối lượng.` };
  if (s.checked >= 0 && s.checked === s.bars) {
    return { tone: "warn", text: `${cap(A)}: ${massA(s)} : ${MA} = ${num(nA, 2)} mol. ${cap(B)}: ${mass} : ${MB} = ${num(nB, 2)} mol. ${nA < nB ? `Còn thiếu ${A}, thêm nữa.` : `Thừa ${A} rồi, bớt ra.`}` };
  }
  if (s.bars === 0) {
    const said = s.g1 === "b" ? "Em đoán đúng! " : "";
    return { text: `${said}${cap(B)} có ${num(nB)} mol, ${A} chỉ ${num(mass / MA)} mol: nguyên tử nhẹ hơn nên cùng số gam lại nhiều hơn. Thêm thanh ${A} (${bar} g) cho hai bên bằng số nguyên tử.` };
  }
  return { text: `Đang có ${massA(s)} g ${A}. Số nguyên tử hai bên đã bằng nhau chưa? Nhớ: 1 mol ${A} nặng ${MA} g.` };
}

function talkBalloon(s, p) {
  const [L, , H] = gasesOf(s).map(pretty);
  const names = gasesOf(s).map(pretty);
  const ml = molarMass(s.light), mh = molarMass(s.heavy);
  if (p === "ask") return { text: `Bơm mỗi quả 1 mol khí: ${names.join(", ")}, cùng 25 °C và 1 bar. Bơm xong, quả nào to nhất?` };
  if (p === "work") return { text: s.strokes ? `Mỗi quả đã có ${num(pumpedMol(s))} mol khí. Bơm tiếp tới 1 mol.` : `Kéo cần bơm xuống. Mỗi nhát thêm ${num(STROKE)} mol khí vào từng quả.` };
  if (p === "ask2") return { text: `${missOf(s, "g1") ? "Em đoán đúng: ba" : "Bất ngờ chưa: ba"} quả to như nhau, 24,79 L! Các hạt khí ở rất xa nhau nên hạt to hay nhỏ không đáng kể. Cắt dây thì quả nào bay lên?` };
  if (p === "cut") return { text: "Đưa chiếc kéo tới mấy sợi dây để cắt." };
  if (p === "ask3") return { text: `${missOf(s, "g2") ? "Em đoán đúng! " : ""}24,79 L không khí nặng 29 g. ${L} chỉ ${ml} g nên bay lên; O₂ 32 g, ${H} ${mh} g nên rơi. Thế 1 mol nước lỏng chiếm bao nhiêu?` };
  if (p === "water") return { text: "Kéo cốc 1 mol nước lỏng đổ vào quả bóng còn trống." };
  return { tone: "good", text: `Chỉ khoảng ${WATER_ML} mL! 24,79 L/mol là của chất khí. Trong nước lỏng các phân tử nằm sát nhau nên 1 mol gói gọn trong một ngụm.` };
}

function talkFlask(s, p) {
  const { gas } = flaskOf(s);
  const [n, m] = [flaskMol(s), flaskGas(s)];
  if (p === "ask") return { text: "Hai vỏ bình giống hệt nhau. Một bình đã hút hết khí, một bình chứa khí lạ không màu. Bình nào nặng hơn?" };
  if (p === "work") {
    const one = s.sawEmpty || s.sawFull;
    return { text: one ? "Cân nốt bình kia để so sánh." : "Kéo từng bình lên cân." };
  }
  if (p === "won") return { tone: "good", text: `Đúng là ${pretty(gas)}! ${num(m)} g : ${num(n, 2)} mol = ${num(m / n)} g/mol. Cùng thể tích, nó nặng bằng khoảng ${num(relativeDensity(gas), 2)} lần không khí (${num(molarMass(gas))} : 29).` };
  if (s.label !== "none") {
    const want = n * molarMass(s.label);
    return { tone: "warn", text: `Nếu là ${pretty(s.label)} thì ${num(n, 2)} mol phải nặng ${num(want, 2)} g, mà khí trong bình ${m < want ? "chỉ" : "tới"} ${num(m, 2)} g. Tìm số gam của 1 mol.` };
  }
  return { text: `${missOf(s, "g1") ? "Đúng, khí" : "Bình có khí nặng hơn: khí"} cũng có khối lượng! Khí nặng mấy gam? Bao nhiêu mol? Vậy 1 mol nặng mấy gam? Kéo nhãn đúng vào bình.` };
}

function talkShop(s, p) {
  const o = orderOf(s);
  const M = molarMass(s.jar);
  const name = JAR_NAME[s.jar];
  if (!o) return { text: s.grams ? `${num(s.grams)} g ${name}: số mol n = m : M = ${num(s.grams)} : ${num(M)} ${eq(shopMol(s), 3)} mol. Rót thêm hay đổi lọ tùy em.` : "Không có khách, tự do cân. Chọn một lọ, nghiêng lọ rót lên cân rồi xem số mol và số hạt." };
  const want = JAR_NAME[o.item], Mo = molarMass(o.item), unit = substanceById(o.item).particle;
  if (p === "won") {
    const exact = same(s.given, orderMass(o));
    const extra = o.by === "V" ? " Nước lỏng không dùng 24,79 L/mol." : o.by === "H" ? " Mỗi phân tử H₂O có 2 nguyên tử H nên chỉ cần 0,5 mol nước." : ` Trong đó có ${exact && eqSci(o.n * NA).startsWith("=") ? "" : "khoảng "}${sciText(o.n * NA)} ${unit}.`;
    return { tone: "good", text: `Đúng rồi! ${num(o.n, 2)} mol × ${num(Mo)} g/mol = ${num(orderMass(o), 2)} g${exact ? "" : `, em cân ${num(s.given)} g là đạt`}.${extra}` };
  }
  if (s.given && s.given === s.grams) {
    if (s.jar !== o.item) return { tone: "warn", text: `Khách cần ${want} mà trên cân là ${name}. Đổi lọ rồi cân lại.` };
    if (o.by === "V" && s.grams > 2 * orderMass(o)) return { tone: "warn", text: `Quá nhiều! 24,79 L chỉ đúng với chất khí. Nước lỏng thì tính theo khối lượng: 1 mol nặng bao nhiêu?` };
    if (o.by === "H" && same(s.grams, Mo)) return { tone: "warn", text: "18 g là 1 mol phân tử nước. Mỗi phân tử có 2 nguyên tử H, nên số mol H đang là 2, nhiều gấp đôi rồi." };
    const n = shopMol(s);
    const goal = o.by === "N" ? "3,011·10²³ nguyên tử là 0,5 mol" : o.by === "H" ? "Cần 1 mol H, mà mỗi phân tử nước có 2 nguyên tử H" : `Khách cần ${num(o.n, 2)} mol`;
    return { tone: "warn", text: `${num(s.grams)} g là ${num(s.grams)} : ${num(Mo)} ${eq(n, 3)} mol. ${goal}. ${n < o.n ? "Rót thêm." : "Bớt ra."}` };
  }
  return { text: `Khách: "Cho tôi ${o.ask}${o.by === "V" ? "?" : "."}" Chọn lọ, nghiêng lọ rót cho đủ gam rồi giao hàng.` };
}

const TALK = { seeds: talkSeeds, gulp: talkGulp, mole: talkMole, mass: talkMass, balloon: talkBalloon, flask: talkFlask, shop: talkShop };

/** What can be pressed besides the answers: ids understood by the view, one label for scene and panel. */
export function actions(s) {
  const p = phase(s);
  const next = { id: "next", label: s.job === "flask" ? "Mở sạp" : "Việc tiếp theo", main: true };
  if (s.job === "shop") {
    if (p === "free") return [{ id: "order", label: "Nhận đơn", main: true }, ...(s.grams ? [{ id: "clear", label: "Đổ hết ra" }] : [])];
    if (p === "won") return [{ id: "order", label: "Đơn tiếp theo", main: true }];
    return s.grams ? [{ id: "deliver", label: "Giao hàng", main: true }, { id: "clear", label: "Đổ hết ra" }] : [];
  }
  if (p === "won") {
    const again = { seeds: "Đổi loại hạt", mass: "Đổi cặp khác", balloon: "Đổi khí khác", flask: "Bình khác" }[s.job];
    if (s.job === "gulp") return [next, ...(s.tenths < TENTHS.max ? [{ id: "tenth", label: "Giữ lại 1/10" }] : [{ id: "refill", label: "Rót lại 18 g" }])];
    return again ? [next, { id: "again", label: again }] : [next];
  }
  if (s.job === "seeds" && p === "work" && s.count) return [{ id: "send", label: "Giao khách", main: true }, { id: "clear", label: "Đổ hết ra" }];
  if (s.job === "gulp") return p === "ask" ? [{ id: "anchor", label: `Thả neo ở ${power(s.buoy)}`, main: true }] : [{ id: "tenth", label: "Giữ lại 1/10", main: true }];
  if (p === "match") return [{ id: "check", label: "Chốt: đã bằng nhau", main: true }, ...(s.bars ? [{ id: "bar-off", label: "Bớt 1 thanh" }] : [])];
  return [];
}

/** { text, tone: "" | "good" | "warn" } */
export const talk = s => ({ tone: "", ...TALK[s.job](s, phase(s)) });

/** Three price tags above the stall. "?" stands for what the learner has not found out yet. */
export function cards(s) {
  const p = phase(s);
  if (s.job === "seeds") return [
    { label: "Khách cần", value: `${SEED_ORDER} hạt` },
    { label: "Đong thử", value: s.sample ? `${s.sample} hạt = ${num(seedMass(s, s.sample), 2)} g` : "? g" },
    { label: "Số hạt trên cân", value: s.sent && s.sent === s.count ? `${s.sent} hạt` : s.pure && s.count ? `${s.count} hạt` : s.count ? "? hạt" : "0 hạt" },
  ];
  if (s.job === "gulp") return [
    { label: "Nước trong cốc", value: massText(gulpMass(s)) },
    { label: "Số phân tử nước", value: s.anchored ? `${s.tenths === TENTHS.max ? "≈ " : ""}${sciText(gulpCount(s), s.tenths === TENTHS.max ? 1 : 4)}` : "?" },
    { label: "Đếm 1 tỉ hạt mỗi giây", value: s.anchored ? (gulpCount(s) < COUNT_RATE ? "chưa tới 1 giây" : `≈ ${duration(gulpCount(s) / COUNT_RATE)}`) : "? năm" },
  ];
  if (s.job === "mole") return [
    { label: "Mỗi gói", value: "1 mol" },
    { label: "Nặng nhất", value: allOpen(s) ? "đường, 342 g" : "?" },
    { label: "Số hạt mỗi gói", value: p === "won" ? "6,022·10²³" : "?" },
  ];
  if (s.job === "mass") {
    const { a, b, mass } = pairOf(s);
    const show = s.bars === 0 || s.checked === s.bars;
    return [
      { label: `${substanceById(a).name} (M = ${molarMass(a)})`, value: !s.boxedA ? `${mass} g = ? mol` : `${massA(s)} g = ${show ? num(molA(s), 2) : "?"} mol` },
      { label: `${substanceById(b).name} (M = ${molarMass(b)})`, value: `${mass} g = ${s.boxedB ? num(molB(s), 2) : "?"} mol` },
      { label: "Kim cân", value: s.bars ? `lệch về ${low(a)}` : "thăng bằng" },
    ];
  }
  if (s.job === "balloon") return gasesOf(s).map(g => {
    const q = fromMol(substanceById(g), pumpedMol(s));
    return {
      label: s.cut ? `d so với không khí` : `${pretty(g)} (M = ${molarMass(g)})`,
      value: s.cut ? `${pretty(g)}: ${molarMass(g)} : 29 ${eq(relativeDensity(g))}` : !s.strokes ? "0 mol" : full(s) ? `${num(q.volume, 2)} L, ${num(q.mass)} g` : `${num(q.mol)} mol = ${num(q.mass)} g`,
    };
  });
  if (s.job === "flask") return [
    { label: "Bình hút hết khí", value: s.sawEmpty ? `${num(flaskReading(s, false))} g` : "? g" },
    { label: "Bình có khí lạ", value: s.sawFull ? `${num(flaskReading(s, true))} g` : "? g" },
    { label: "Thể tích mỗi bình", value: `${num(flaskOf(s).V, 4)} L` },
  ];
  const o = orderOf(s), unit = substanceById(s.jar).particle;
  if (!o) return [
    { label: "Khối lượng m", value: `${num(s.grams)} g` },
    { label: `n = m : ${num(molarMass(s.jar))}`, value: s.grams ? `${plain(eq(shopMol(s), 3))} mol` : "0 mol" },
    { label: `Số ${unit}`, value: s.grams ? plain(eqSci(shopMol(s) * NA)) : "0" },
  ];
  const open = s.given > 0 && s.given === s.grams;
  return [
    { label: `Đơn ${s.order}`, value: o.by === "N" ? "3,011·10²³ Al" : o.by === "H" ? "1 mol H" : `${num(o.n, 2)} mol ${pretty(o.item)}` },
    { label: "Nguyên tử khối", value: Object.keys(parseFormula(o.item)).map(e => `${e} ${num(ATOMIC_MASS[e])}`).join(", ") },
    { label: "Số mol trên cân", value: open ? `${plain(eq(shopMol(s), 3))} mol` : s.grams ? "? mol" : "0 mol" },
  ];
}

/** One line under the scene: what is drawn to scale, and the conditions. */
export function footnote(s) {
  return {
    seeds: "Khối lượng mỗi hạt là số trung bình, hạt thật to nhỏ khác nhau. Hình không theo tỉ lệ.",
    gulp: "Số hạt cát và số người là ước tính thô. Dây lũy thừa: mỗi phao gấp 10 lần phao trước.",
    mole: "Các khối vẽ cùng tỉ lệ, tính từ khối lượng riêng. 1 chấm = 10²³ hạt (6,022 làm tròn 6).",
    mass: "1 chấm = 10²³ nguyên tử (6,022 làm tròn 6). Kích thước không theo tỉ lệ.",
    balloon: "25 °C, 1 bar; bỏ qua vỏ bóng. Sách cũ dùng 22,4 L/mol ở 0 °C, 1 atm. H₂, CH₄ dễ cháy: tránh xa lửa.",
    flask: "Nguyên tử khối: H 1, C 12, N 14, O 16. Khí ở 25 °C, 1 bar: 24,79 L/mol. Bình cứng, không đổi thể tích.",
    shop: "Chấp nhận lệch 2%. Muối ăn gồm các ion, không có phân tử NaCl: đếm theo cặp ion Na⁺, Cl⁻.",
  }[s.job];
}

/** The four quantities for the panel, only as far as the learner has found them out. */
export function facts(s) {
  const p = phase(s);
  const none = { m: "–", n: "–", N: "–", V: "–" };
  if (s.job === "seeds") return { ...none, m: `${num(seedMass(s), 2)} g`, N: s.sent && s.sent === s.count ? `${s.sent} hạt` : s.count && !s.pure ? "?" : `${s.count} hạt` };
  if (s.job === "gulp") return { ...none, m: massText(gulpMass(s)), n: s.anchored ? `${sciText(gulpMol(s))} mol` : "?", N: s.anchored ? sciText(gulpCount(s)) : "?" };
  if (s.job === "mole") return { ...none, n: "1 mol mỗi gói", N: p === "won" ? "6,022·10²³ mỗi gói" : "?" };
  if (s.job === "mass") {
    const show = boxed(s) && (s.bars === 0 || s.checked === s.bars);
    return { ...none, m: `${massA(s)} g và ${pairOf(s).mass} g`, n: show ? `${num(molA(s), 2)} và ${num(molB(s), 2)} mol` : "?", N: show ? `${sciText(molA(s) * NA)} và ${sciText(molB(s) * NA)}` : "?" };
  }
  if (s.job === "balloon") return { m: s.strokes ? gasesOf(s).map(g => num(molarMass(g) * pumpedMol(s))).join("; ") + " g" : "0 g", n: `${num(pumpedMol(s))} mol mỗi quả`, N: s.strokes ? sciText(pumpedMol(s) * NA) : "0", V: full(s) ? "24,79 L mỗi quả" : s.strokes ? "?" : "0 L" };
  if (s.job === "flask") return p === "won" ? { m: `${num(flaskGas(s))} g khí`, n: `${num(flaskMol(s), 2)} mol`, N: sciText(flaskMol(s) * NA), V: `${num(flaskOf(s).V, 4)} L` } : { m: "?", n: "?", N: "?", V: `${num(flaskOf(s).V, 4)} L` };
  const open = !orderOf(s) || (s.given > 0 && s.given === s.grams);
  return { ...none, m: `${num(s.grams)} g`, n: !s.grams ? "0 mol" : open ? `${num(shopMol(s), 3)} mol` : "?", N: !s.grams ? "0" : open ? sciText(shopMol(s) * NA) : "?", V: "chỉ tính cho chất khí" };
}

// ---------- progress and untrusted state ----------
/** Write the current job down as finished. True only the first time. */
export function markDone(s) {
  const d = String(JOBS[s.job].no);
  if (!isWon(s) || s.done.includes(d)) return false;
  s.done = [...s.done, d].sort().join("");
  return true;
}

const whole = (v, lo, hi, base) => (Number.isFinite(v) && typeof v === "number" ? Math.min(hi, Math.max(lo, Math.round(v))) : base);

/** Keep only usable values, and only progress that can be reached by hand: no result without its question. */
export function sanitize(incoming, base = initialState()) {
  const s = { ...base };
  const i = incoming && typeof incoming === "object" ? incoming : {};
  const pick = (key, list) => { if (typeof i[key] === "string" && list.includes(i[key])) s[key] = i[key]; };
  const flag = key => { if (typeof i[key] === "boolean") s[key] = i[key]; };
  const digits = (v, lo, hi) => (typeof v === "string" ? [...new Set(v.slice(0, 40))].filter(c => c >= lo && c <= hi).sort().join("") : "");
  pick("job", JOB_IDS);
  pick("seed", Object.keys(SEEDS));
  pick("light", LIGHT);
  pick("heavy", HEAVY);
  s.pair = whole(i.pair, 1, PAIRS.length, base.pair);
  s.flask = whole(i.flask, 1, FLASKS.length, base.flask);
  s.order = whole(i.order, 0, ORDERS.length, base.order);
  s.done = digits(i.done, "1", "7");
  const job = s.job;
  if (job === "gulp") {
    s.buoy = whole(i.buoy, 0, ROPE, base.buoy);
    flag("anchored");
    s.tenths = s.anchored ? whole(i.tenths, 0, TENTHS.max, 0) : 0;
    return s;
  }
  if (job === "shop") {
    pick("jar", JARS);
    setGrams(s, typeof i.grams === "number" ? i.grams : 0);
    s.given = s.order && typeof i.given === "number" && Number.isFinite(i.given) ? tenth(Math.min(SHOP_MAX, Math.max(0, i.given))) : 0;
    return s;
  }
  const take = key => { const q = question(s); if (q?.key === key && q.options.some(o => o.value === i[key])) s[key] = i[key]; };
  take("g1");
  if (s.g1 === "none") return s;
  if (job === "seeds") {
    s.count = whole(i.count, 0, SEED_MAX, 0);
    s.sample = LADLE * Math.floor(whole(i.sample, 0, SEED_MAX, 0) / LADLE);
    s.pure = s.count === 0 || (i.pure === true && s.count % LADLE === 0);
    if (s.pure && s.count) s.sample = s.count;
    s.sent = whole(i.sent, 0, SEED_MAX, 0);
  } else if (job === "mole") {
    s.opened = digits(i.opened, "0", String(PACKS.length - 1));
    take("g2");
  } else if (job === "mass") {
    flag("boxedA");
    flag("boxedB");
    if (boxed(s)) { s.bars = whole(i.bars, 0, BARS, 0); s.checked = whole(i.checked, -1, BARS, -1); }
  } else if (job === "balloon") {
    s.strokes = whole(i.strokes, 0, STROKES, 0);
    take("g2");
    if (s.g2 !== "none") flag("cut");
    take("g3");
    if (s.g3 !== "none") flag("water");
  } else if (job === "flask") {
    flag("sawEmpty");
    flag("sawFull");
    if (canLabel(s)) pick("label", LABELS);
  }
  return s;
}
