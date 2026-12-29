// The periodic table as an ordered thing: why it has rows and columns, and how a place in it tells what an element is like.
// One data table for all 118 elements; every number on screen comes from here. Pure logic, no DOM.

export const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));
/** Decimal comma, at most `digits` decimals. */
export const num = (x, digits = 1) => String(Math.round((x + Number.EPSILON) * 10 ** digits) / 10 ** digits).replace(".", ",").replace("-", "−");
export const fixed = (x, digits) => x.toFixed(digits).replace(".", ",");

// ---------- data ----------
// [symbol, IUPAC name, atomic mass (amu, one decimal), calculated atomic radius (pm, Clementi 1967), Pauling electronegativity,
//  first ionisation energy (kJ/mol, Z ≤ 36 only)]. null = no value in this table. An integer mass of an element in RADIOACTIVE
// without a standard atomic mass is the mass number of a long-lived isotope (HAS_MASS lists the exceptions Th, Pa, U).
// Calculated radii put every element, noble gases included, on one scale; covalent radii are other numbers with the same trend.
const DATA = [
  ["H", "hydrogen", 1, 53, 2.2, 1312], ["He", "helium", 4, 31, null, 2372],
  ["Li", "lithium", 6.9, 167, 0.98, 520], ["Be", "beryllium", 9, 112, 1.57, 900], ["B", "boron", 10.8, 87, 2.04, 801], ["C", "carbon", 12, 67, 2.55, 1086],
  ["N", "nitrogen", 14, 56, 3.04, 1402], ["O", "oxygen", 16, 48, 3.44, 1314], ["F", "fluorine", 19, 42, 3.98, 1681], ["Ne", "neon", 20.2, 38, null, 2081],
  ["Na", "sodium", 23, 190, 0.93, 496], ["Mg", "magnesium", 24.3, 145, 1.31, 738], ["Al", "aluminium", 27, 118, 1.61, 578], ["Si", "silicon", 28.1, 111, 1.9, 787],
  ["P", "phosphorus", 31, 98, 2.19, 1012], ["S", "sulfur", 32.1, 88, 2.58, 1000], ["Cl", "chlorine", 35.5, 79, 3.16, 1251], ["Ar", "argon", 39.9, 71, null, 1521],
  ["K", "potassium", 39.1, 243, 0.82, 419], ["Ca", "calcium", 40.1, 194, 1, 590], ["Sc", "scandium", 45, 184, 1.36, 633], ["Ti", "titanium", 47.9, 176, 1.54, 659],
  ["V", "vanadium", 50.9, 171, 1.63, 651], ["Cr", "chromium", 52, 166, 1.66, 653], ["Mn", "manganese", 54.9, 161, 1.55, 717], ["Fe", "iron", 55.8, 156, 1.83, 763],
  ["Co", "cobalt", 58.9, 152, 1.88, 760], ["Ni", "nickel", 58.7, 149, 1.91, 737], ["Cu", "copper", 63.5, 145, 1.9, 746], ["Zn", "zinc", 65.4, 142, 1.65, 906],
  ["Ga", "gallium", 69.7, 136, 1.81, 579], ["Ge", "germanium", 72.6, 125, 2.01, 762], ["As", "arsenic", 74.9, 114, 2.18, 947], ["Se", "selenium", 79, 103, 2.55, 941],
  ["Br", "bromine", 79.9, 94, 2.96, 1140], ["Kr", "krypton", 83.8, 88, null, 1351],
  ["Rb", "rubidium", 85.5, 265, 0.82], ["Sr", "strontium", 87.6, 219, 0.95], ["Y", "yttrium", 88.9, 212, 1.22], ["Zr", "zirconium", 91.2, 206, 1.33], ["Nb", "niobium", 92.9, 198, 1.6],
  ["Mo", "molybdenum", 96, 190, 2.16], ["Tc", "technetium", 98, 183, 1.9], ["Ru", "ruthenium", 101.1, 178, 2.2], ["Rh", "rhodium", 102.9, 173, 2.28], ["Pd", "palladium", 106.4, 169, 2.2],
  ["Ag", "silver", 107.9, 165, 1.93], ["Cd", "cadmium", 112.4, 161, 1.69], ["In", "indium", 114.8, 156, 1.78], ["Sn", "tin", 118.7, 145, 1.96], ["Sb", "antimony", 121.8, 133, 2.05],
  ["Te", "tellurium", 127.6, 123, 2.1], ["I", "iodine", 126.9, 115, 2.66], ["Xe", "xenon", 131.3, 108, null], ["Cs", "caesium", 132.9, 298, 0.79], ["Ba", "barium", 137.3, 253, 0.89],
  ["La", "lanthanum", 138.9, null, 1.1], ["Ce", "cerium", 140.1], ["Pr", "praseodymium", 140.9], ["Nd", "neodymium", 144.2], ["Pm", "promethium", 145], ["Sm", "samarium", 150.4],
  ["Eu", "europium", 152], ["Gd", "gadolinium", 157.2], ["Tb", "terbium", 158.9], ["Dy", "dysprosium", 162.5], ["Ho", "holmium", 164.9], ["Er", "erbium", 167.3], ["Tm", "thulium", 168.9],
  ["Yb", "ytterbium", 173], ["Lu", "lutetium", 175], ["Hf", "hafnium", 178.5, 208, 1.3], ["Ta", "tantalum", 180.9, 200, 1.5], ["W", "tungsten", 183.8, 193, 2.36], ["Re", "rhenium", 186.2, 188, 1.9],
  ["Os", "osmium", 190.2, 185, 2.2], ["Ir", "iridium", 192.2, 180, 2.2], ["Pt", "platinum", 195.1, 177, 2.28], ["Au", "gold", 197, 174, 2.54], ["Hg", "mercury", 200.6, 171, 2],
  ["Tl", "thallium", 204.4, 156, null], ["Pb", "lead", 207.2, 154, null], ["Bi", "bismuth", 209, 143, 2.02], ["Po", "polonium", 209, 135, 2], ["At", "astatine", 210, 127, 2.2], ["Rn", "radon", 222, 120, null],
  ["Fr", "francium", 223], ["Ra", "radium", 226], ["Ac", "actinium", 227], ["Th", "thorium", 232], ["Pa", "protactinium", 231], ["U", "uranium", 238], ["Np", "neptunium", 237], ["Pu", "plutonium", 244],
  ["Am", "americium", 243], ["Cm", "curium", 247], ["Bk", "berkelium", 247], ["Cf", "californium", 251], ["Es", "einsteinium", 252], ["Fm", "fermium", 257], ["Md", "mendelevium", 258], ["No", "nobelium", 259],
  ["Lr", "lawrencium", 262], ["Rf", "rutherfordium", 267], ["Db", "dubnium", 268], ["Sg", "seaborgium", 269], ["Bh", "bohrium", 270], ["Hs", "hassium", 269], ["Mt", "meitnerium", 278], ["Ds", "darmstadtium", 281],
  ["Rg", "roentgenium", 282], ["Cn", "copernicium", 285], ["Nh", "nihonium", 286], ["Fl", "flerovium", 289], ["Mc", "moscovium", 290], ["Lv", "livermorium", 293], ["Ts", "tennessine", 294], ["Og", "oganesson", 294],
];
/** Common Vietnamese names that the 2018 programme keeps. */
const ALIAS = { Fe: "sắt", Cu: "đồng", Ag: "bạc", Au: "vàng", Al: "nhôm", Zn: "kẽm", Pb: "chì", Sn: "thiếc", Hg: "thủy ngân", S: "lưu huỳnh", Na: "natri", K: "kali", N: "nitơ" };
export const MAX_Z = 36; // the part with every property filled in
export const ALL = DATA.length;

// Metalloids are shown as their own class; everything else is metal, non-metal or noble gas. 109…118: too short-lived to tell.
const METALLOIDS = ["B", "Si", "Ge", "As", "Sb", "Te"];
const NONMETALS = ["H", "C", "N", "O", "F", "P", "S", "Cl", "Se", "Br", "I", "At"];
const NOBLE = ["He", "Ne", "Ar", "Kr", "Xe", "Rn"];
const HAS_MASS = ["Th", "Pa", "U"]; // radioactive, but with a standard atomic mass
export const CATEGORIES = { metal: "kim loại", metalloid: "á kim", nonmetal: "phi kim", noble: "khí hiếm", unknown: "chưa rõ" };
/** The letters printed next to the colour, so that colour is never alone. */
export const CLASS_TAG = { metal: "KL", metalloid: "ÁK", nonmetal: "PK", noble: "KH", unknown: "?" };

export const PROPERTIES = [
  { id: "class", label: "Loại nguyên tố", short: "", unit: "", digits: 0 },
  { id: "radius", label: "Bán kính nguyên tử", short: "r", unit: "pm", digits: 0 },
  { id: "en", label: "Độ âm điện (Pauling)", short: "χ", unit: "", digits: 2 },
  { id: "ie", label: "Năng lượng ion hóa thứ nhất", short: "I₁", unit: "kJ/mol", digits: 0 },
];

// ---------- electrons ----------
// Filling order (Klechkowski)
const ORDER = ["1s", "2s", "2p", "3s", "3p", "4s", "3d", "4p", "5s", "4d", "5p", "6s", "4f", "5d", "6p", "7s", "5f", "6d", "7p"];
const CAP = { s: 2, p: 6, d: 10, f: 14 };
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
const SUP = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
export const sup = n => String(n).replace(/\d/g, d => SUP[d]);

/** Subshells in filling order as [name, electrons] for Z ≤ 36; Cr and Cu take one 4s electron into 3d. */
export function filling(z) {
  const out = [];
  let left = z;
  for (const sub of ORDER) {
    if (!left) break;
    const n = Math.min(CAP[sub[1]], left);
    out.push([sub, n]);
    left -= n;
  }
  if (z === 24 || z === 29) {
    out.find(([s]) => s === "4s")[1] = 1;
    out.find(([s]) => s === "3d")[1] += 1;
  }
  return out;
}

/** Subshells in the order they are written (by shell, then s, p, d, f). */
export const written = z =>
  filling(z).sort(([a], [b]) => a[0] - b[0] || "spdf".indexOf(a[1]) - "spdf".indexOf(b[1]));

const text = subs => subs.map(([s, n]) => s + sup(n)).join("");

/** Full configuration, e.g. Fe → 1s²2s²2p⁶3s²3p⁶3d⁶4s². */
export const configuration = z => text(written(z));

/** Noble-gas shorthand, e.g. Fe → [Ar]3d⁶4s². */
export function shortConfiguration(z) {
  const core = [[18, "Ar"], [10, "Ne"], [2, "He"]].find(([cz]) => z > cz);
  if (!core) return configuration(z);
  const coreSubs = new Set(written(core[0]).map(([s]) => s));
  return `[${core[1]}]` + text(written(z).filter(([s, n]) => !coreSubs.has(s) || n !== CAP[s[1]]));
}

// Heavier atoms whose measured shells differ from the plain filling order.
const SHELL_EXCEPTIONS = {
  41: [2, 8, 18, 12, 1], 42: [2, 8, 18, 13, 1], 44: [2, 8, 18, 15, 1], 45: [2, 8, 18, 16, 1], 46: [2, 8, 18, 18], 47: [2, 8, 18, 18, 1],
  57: [2, 8, 18, 18, 9, 2], 58: [2, 8, 18, 19, 9, 2], 64: [2, 8, 18, 25, 9, 2], 78: [2, 8, 18, 32, 17, 1], 79: [2, 8, 18, 32, 18, 1],
  89: [2, 8, 18, 32, 18, 9, 2], 90: [2, 8, 18, 32, 18, 10, 2], 91: [2, 8, 18, 32, 20, 9, 2], 92: [2, 8, 18, 32, 21, 9, 2], 93: [2, 8, 18, 32, 22, 9, 2], 96: [2, 8, 18, 32, 25, 9, 2],
};
/** Electrons per shell, inside to outside: Na → [2, 8, 1]. */
export function shells(z) {
  if (SHELL_EXCEPTIONS[z]) return [...SHELL_EXCEPTIONS[z]];
  const out = [];
  for (const [s, n] of filling(z)) out[s[0] - 1] = (out[s[0] - 1] ?? 0) + n;
  return out;
}

export const period = z => Math.max(...filling(z).map(([s]) => Number(s[0])));

/** Position in the table: { group "IIA", type "A" | "B", number, column 1–18, block }. Lanthanides and actinides (57–71, 89–103) have column 0: they stand in rows of their own. */
export function position(z) {
  if ((z >= 57 && z <= 71) || (z >= 89 && z <= 103)) return { group: "IIIB", type: "B", number: 3, column: 0, block: "f" };
  const p = period(z);
  const starts = [0, 1, 3, 11, 19, 37, 55, 87]; // first Z of each period
  const i = z - starts[p]; // place in the row, from 0
  if (z === 2) return { group: "VIIIA", type: "A", number: 8, column: 18, block: "s" };
  if (i < 2) return { group: `${ROMAN[i]}A`, type: "A", number: i + 1, column: i + 1, block: "s" };
  const fromEnd = [0, 2, 10, 18, 36, 54, 86, 118][p] - z; // 0 for the noble gas
  if (fromEnd < 6) return { group: `${ROMAN[7 - fromEnd]}A`, type: "A", number: 8 - fromEnd, column: 18 - fromEnd, block: "p" };
  const column = 18 - fromEnd; // 3…12
  return { group: column <= 7 ? `${ROMAN[column - 1]}B` : column <= 10 ? "VIIIB" : `${ROMAN[column - 11]}B`, type: "B", number: column <= 10 ? Math.min(column, 8) : column - 10, column, block: "d" };
}

/** All 118 elements. */
export const TABLE = DATA.map(([symbol, name, mass, radius = null, en = null, ie = null], i) => {
  const z = i + 1;
  const category = z >= 109 ? "unknown" : NOBLE.includes(symbol) ? "noble" : METALLOIDS.includes(symbol) ? "metalloid" : NONMETALS.includes(symbol) ? "nonmetal" : "metal";
  const radioactive = z === 43 || z === 61 || z >= 84;
  return { z, symbol, name, alias: ALIAS[symbol] ?? "", mass, isotope: radioactive && !HAS_MASS.includes(symbol), radioactive, radius, en, ie, category, period: period(z), ...position(z) };
});
export const ELEMENTS = TABLE.slice(0, MAX_Z);
export const element = z => ELEMENTS[Math.min(MAX_Z, Math.max(1, Math.round(Number(z) || 1))) - 1];
export const el = z => TABLE[clampInt(Number(z), 1, ALL) - 1];
export const bySymbol = symbol => TABLE.find(e => e.symbol === symbol);
/** "sắt" where Vietnamese keeps a common name, "carbon" otherwise. */
export const calledVi = e => e.alias && !["Na", "K", "N"].includes(e.symbol) ? e.alias : e.name;
export const fullName = e => (e.alias ? `${e.name} (${e.alias})` : e.name);
export const massText = e => (e.isotope ? `[${e.mass}]` : num(e.mass, 1));

/** The number charted for a property (null where it is not defined). */
export const value = (e, prop) => (prop === "radius" ? e.radius : prop === "ie" ? e.ie : prop === "class" ? null : e.en);

// Lines of the table that can be walked: the first four periods and the eight A groups.
export const LINES = [
  ...[1, 2, 3, 4].map(p => ({ id: `p${p}`, label: `Chu kì ${p}`, period: p, group: 0 })),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map(g => ({ id: `g${g}`, label: `Nhóm ${ROMAN[g - 1]}A`, period: 0, group: g })),
];
export const line = id => LINES.find(l => l.id === id) ?? LINES[2];

/** Elements of a line (Z ≤ 36): a period left to right, or an A group top to bottom. */
export const lineElements = id => {
  const l = line(id);
  return l.period
    ? ELEMENTS.filter(e => e.period === l.period).sort((a, b) => a.column - b.column)
    : ELEMENTS.filter(e => e.type === "A" && e.number === l.group);
};

/** First and last defined value of a property along a line, for the result event. */
export function lineSummary(prop, id) {
  const values = lineElements(id).map(e => value(e, prop)).filter(v => v != null);
  return { first: values[0] ?? 0, last: values.at(-1) ?? 0, count: values.length };
}

export const range = prop => {
  const values = TABLE.map(e => value(e, prop)).filter(v => v != null);
  return { min: Math.min(...values), max: Math.max(...values) };
};

/** How many hydrogen atoms one atom can hold (valence towards H): 1 2 3 4 3 2 1 0 and again. Main groups, Zn and Cd. */
export const hands = z => {
  const e = el(z);
  if (e.type === "B") return e.number === 2 ? 2 : null;
  return e.number <= 4 ? e.number : 8 - e.number;
};
export const metalCount = () => TABLE.filter(e => e.category === "metal").length;

// ---------- lists of atomic numbers kept as text, so that the state stays flat ----------
export const listOf = str => (str ? str.split(",").map(Number) : []);
export const has = (str, z) => listOf(str).includes(z);
const add = (str, z) => (has(str, z) ? str : str ? `${str},${z}` : String(z));

// ---------- jobs ----------
export const JOBS = {
  sort: { no: 1, tab: "Xếp bài", grade: "Lớp 7, 10", label: "1. Xếp bài: bao giờ thì lặp lại?" },
  seat: { no: 2, tab: "Soát vé", grade: "Lớp 7", label: "2. Soát vé: nhìn electron, tìm chỗ" },
  lamp: { no: 3, tab: "Thử điện", grade: "Lớp 7", label: "3. Kẻ ranh giới kim loại, phi kim" },
  gap: { no: 4, tab: "Ô trống", grade: "Lớp 10", label: "4. Đoán nguyên tố chưa ai thấy" },
  size: { no: 5, tab: "To nhỏ", grade: "Lớp 10", label: "5. Nguyên tử nào to hơn?" },
  water: { no: 6, tab: "Sau kính", grade: "Lớp 10", label: "6. Kim loại nào mạnh hơn?" },
  tug: { no: 7, tab: "Kéo co", grade: "Lớp 10", label: "7. Kéo co electron: tìm vô địch" },
  board: { no: 8, tab: "Bảng lớn", grade: "Lớp 7, 10", label: "8. Bảng 118 ô: câu đố và tra cứu" },
};
export const JOB_IDS = Object.keys(JOBS);

// 1. Cards lithium … calcium
export const DECK = Array.from({ length: 18 }, (_, i) => i + 3);
export const ROW_MIN = 6, ROW_MAX = 10, ROW_RIGHT = 8;
const BY_MASS = [...DECK].sort((a, b) => el(a).mass - el(b).mass).join(",");
const BY_Z = DECK.join(",");
// 2. Passengers; Be, N and S already sit there so that the rule can be read off them
export const TRIPS = [[11, 8, 20, 6, 2], [17, 3, 13, 10, 1], [19, 15, 12, 9, 18]];
export const SEATED = [4, 7, 16];
// 3. Samples: electric lamp 2 bright, 1 faint, 0 dark; hammer: flat, break, or null for a gas or a liquid
export const LAMP_COLS = [1, 13, 14, 15, 16, 17, 18], LAMP_ROWS = [2, 3, 4, 5];
const SAMPLE = {
  Li: [2, "flat", "rắn"], B: [0, "break", "rắn"], C: [2, "break", "rắn, than chì"], N: [0, null, "khí"], O: [0, null, "khí"], F: [0, null, "khí"], Ne: [0, null, "khí"],
  Na: [2, "flat", "rắn"], Al: [2, "flat", "rắn"], Si: [1, "break", "rắn"], P: [0, "break", "rắn, phosphorus đỏ"], S: [0, "break", "rắn"], Cl: [0, null, "khí"], Ar: [0, null, "khí"],
  K: [2, "flat", "rắn"], Ga: [2, "flat", "rắn"], Ge: [1, "break", "rắn"], As: [2, "break", "rắn"], Se: [0, "break", "rắn"], Br: [0, null, "lỏng"], Kr: [0, null, "khí"],
  Rb: [2, "flat", "rắn"], In: [2, "flat", "rắn"], Sn: [2, "flat", "rắn"], Sb: [2, "break", "rắn"], Te: [1, "break", "rắn"], I: [0, "break", "rắn"], Xe: [0, null, "khí"],
};
export const SAMPLES = LAMP_ROWS.flatMap(p => LAMP_COLS.map(c => TABLE.find(e => e.period === p && e.column === c).z));
export const sampleOf = z => { const [light, hammer, form] = SAMPLE[el(z).symbol] ?? [0, null, "khí"]; return { light, hammer, form }; };
/** What the two tests say: a metal lights the lamp and is flattened by the hammer. */
export const looksMetal = z => { const q = sampleOf(z); return q.light === 2 && q.hammer === "flat"; };
// 4. The two gaps of 1871 and what came out of them. Mendeleev's own forecasts, and today's values
export const HOLES = {
  Ge: { z: 32, up: 14, down: 50, old: "eka-silicon", year: 1886, finder: "Winkler", said: { mass: 72, dens: 5.5, arms: 4, oxide: "EsO₂" }, real: { mass: 72.6, dens: 5.3, arms: 4, oxide: "GeO₂" }, look: "xám, óng ánh, giòn" },
  Ga: { z: 31, up: 13, down: 49, old: "eka-nhôm", year: 1875, finder: "Lecoq de Boisbaudran", said: { mass: 68, dens: 5.9, arms: 3, oxide: "Ea₂O₃" }, real: { mass: 69.7, dens: 5.9, arms: 3, oxide: "Ga₂O₃" }, look: "sáng bạc, mềm, chảy ra trên tay" },
};
/** Density in g/cm³ of the neighbours, one decimal. */
export const DENSITY = { Al: 2.7, Si: 2.3, Zn: 7.1, As: 5.7, In: 7.3, Sn: 7.3 };
export const GAP_MASS = { min: 20, max: 130 }, GAP_DENS = { min: 1, max: 9 };
export const GAP_ROWS = [[12, 13, 14, 15, 16, 17], [30, 31, 32, 33, 34, 35], [48, 49, 50, 51, 52, 53]];
// 5. Sizes
export const WALK = [11, 12, 13, 14, 15, 16, 17], DOWN = [3, 11, 19];
export const SETS = [[9, 17, 11, 19], [8, 16, 12, 20], [7, 15, 13, 19]];
// 6. Metals and water. force: how lively the drawing is, 0 … 5 (an illustration, not a measurement)
export const BATCHES = {
  IA: { items: [3, 11, 19, 37], label: "Nhóm IA: Li, Na, K" },
  P3: { items: [11, 12, 13, 20], label: "Chu kì 3: Na, Mg, Al" },
};
export const METALS = {
  Li: { force: 2, see: "nổi trên nước, sủi bọt đều", eq: "2Li + 2H₂O → 2LiOH + H₂↑" },
  Na: { force: 3, see: "chảy thành giọt tròn, chạy xèo xèo trên mặt nước", eq: "2Na + 2H₂O → 2NaOH + H₂↑" },
  K: { force: 4, see: "bùng lửa tím nhạt ngay khi chạm nước", eq: "2K + 2H₂O → 2KOH + H₂↑" },
  Rb: { force: 5, see: "nổ tung ngay khi chạm nước", eq: "2Rb + 2H₂O → 2RbOH + H₂↑" },
  Mg: { force: 0.4, see: "chỉ lác đác vài bọt khí rất nhỏ", eq: "Mg + 2H₂O → Mg(OH)₂ + H₂↑ (rất chậm)" },
  Al: { force: 0, see: "không thấy gì, một phần nhờ lớp oxide mỏng che kín", eq: "không thấy phản ứng" },
  Ca: { force: 2, see: "sủi bọt đều, nước đục dần", eq: "Ca + 2H₂O → Ca(OH)₂ + H₂↑" },
};
// 7. Tug of war: main groups of periods 1–4
export const TEAM = ELEMENTS.filter(e => e.type === "A").map(e => e.z);
export const FIRST_TEAM = 14, STRONGEST = 9, WEAKEST = 19;
// 8. Riddles on the full table
export const RIDDLES = [
  { ask: "Ô số 26 là nguyên tố nào? Số hiệu nguyên tử cũng chính là số proton.", ok: e => e.z === 26, why: "Sắt có 26 proton trong hạt nhân nên đứng ở ô 26." },
  { ask: "Tìm khí hiếm của chu kì 3.", ok: e => e.category === "noble" && e.period === 3, why: "Hàng thứ ba, cột cuối VIIIA: argon." },
  { ask: "Nguyên tử có 3 lớp electron, lớp ngoài cùng có 7 electron. Nó ở đâu?", ok: e => shells(e.z).length === 3 && shells(e.z)[2] === 7, why: "3 lớp nên ở chu kì 3; 7 electron lớp ngoài cùng nên ở nhóm VIIA: chlorine." },
  { ask: "Ai đứng ở cột đầu tiên mà lại là phi kim?", ok: e => e.column === 1 && e.category === "nonmetal", why: "Hydrogen có 1 electron nên đứng cột IA, nhưng nó là phi kim." },
  { ask: "Nam châm siêu mạnh có nguyên tố 60 proton. Tìm nó trong hai hàng nằm riêng bên dưới.", ok: e => e.z === 60, why: "Neodymium, họ lanthanide. Hai hàng này tách ra chỉ để bảng khỏi quá dài." },
  { ask: "Kim loại kiềm đứng ngay dưới K là ai?", ok: e => e.column === 1 && e.period === 5, why: "Rubidium: cùng nhóm với K, thêm một lớp electron, phản ứng còn mạnh hơn K." },
  { ask: "Ai nhẹ hơn nguyên tố đứng ngay trước nó, mà không phóng xạ? Có ba đáp án, tìm một.", ok: e => e.z > 1 && !e.radioactive && e.mass < el(e.z - 1).mass, why: "Bảng xếp theo số proton, không theo khối lượng. Ba chỗ ngược: Ar – K, Co – Ni, Te – I." },
  { ask: "Ai có độ âm điện lớn nhất cả bảng?", ok: e => e.en === range("en").max, why: "Fluorine, 3,98: nhìn chung càng lên trên, càng sang phải thì hút electron càng mạnh." },
];

export const initialState = () => ({
  job: "sort", g1: "none", g2: "none", done: "",
  row: 6, order: BY_MASS, cardA: 3, cardB: 4,
  trip: 1, seated: 0, miss: 0, slips: 0, car: 2, chair: 1,
  tested: "", l2: 6, l3: 6, l4: 6, l5: 6, checked: false, probe: 13,
  hole: "Ge", mass: GAP_MASS.min, dens: GAP_DENS.min, arms: 0, opened: false,
  look: 11, seen: "", set: 1, rank: "",
  batch: "IA", dropped: "",
  top: FIRST_TEAM, low: FIRST_TEAM, left: 0, right: 0, pulls: 0, rival: 6,
  riddle: 1, pick: 1, answered: 0, solved: "", layer: "class",
});

// what each job forgets when it is started again (choices such as trip, hole, set, batch, riddle and layer stay)
const FRESH = {
  sort: ["row", "order"], seat: ["seated", "miss", "slips"], lamp: ["tested", "l2", "l3", "l4", "l5", "checked"], gap: ["mass", "dens", "arms", "opened"],
  size: ["look", "seen", "rank"], water: ["dropped"], tug: ["top", "low", "left", "right", "pulls"], board: ["answered"],
};
export function startJob(s, id) {
  s.job = JOB_IDS.includes(id) ? id : "sort";
  s.g1 = s.g2 = "none";
  const base = initialState();
  for (const key of FRESH[s.job]) s[key] = base[key];
}

// ---------- 1. cards ----------
/** The cards of each column when every row holds `row` cards. */
export const columnsOf = (order, row) => { const list = listOf(order); return Array.from({ length: Math.min(row, list.length) }, (_, c) => list.filter((_, i) => i % row === c)); };
/** Columns where every card has as many hands: { tidy, total, odd: indices of untidy columns }. Columns of one card do not count. */
export function tidyColumns(s) {
  const cols = columnsOf(s.order, s.row).map((c, i) => ({ i, c })).filter(q => q.c.length > 1);
  const odd = cols.filter(q => new Set(q.c.map(hands)).size > 1).map(q => q.i);
  return { tidy: cols.length - odd.length, total: cols.length, odd };
}
export const isSorted = s => s.order === BY_Z;
export function setRow(s, n) {
  if (s.job !== "sort" || s.g1 === "none") return false;
  s.row = clampInt(n, ROW_MIN, ROW_MAX);
  return true;
}
/** Two cards change places; only once the row length has been found. */
export function swapCards(s, a, b) {
  if (phase(s) !== "swap" || a === b) return false;
  const list = listOf(s.order), i = list.indexOf(a), j = list.indexOf(b);
  if (i < 0 || j < 0) return false;
  [list[i], list[j]] = [b, a];
  s.order = list.join(",");
  return true;
}
export const isByMass = s => s.order === BY_MASS;
export function dealAgain(s) { if (phase(s) !== "swap" || isByMass(s)) return false; s.order = BY_MASS; return true; }

// ---------- 2. seats ----------
export const tripOf = s => TRIPS[s.trip - 1];
export const passenger = s => (s.seated < 5 ? tripOf(s)[s.seated] : null);
/** null if nobody is waiting, otherwise whether the seat (period, A group) is right. */
export function seatAt(s, car, chair) {
  const z = passenger(s);
  if (s.job !== "seat" || z == null) return null;
  const e = el(z), p = clampInt(car, 1, 4), g = clampInt(chair, 1, 8);
  if (e.period === p && e.number === g) { s.seated += 1; s.miss = 0; return true; }
  s.miss = p * 10 + g;
  s.slips = Math.min(99, s.slips + 1);
  return false;
}
/** Seats that exist in the first period: only two. */
export const seatExists = (car, chair) => car > 1 || chair === 1 || chair === 8;

// ---------- 3. lamp and border ----------
export const borders = s => [s.l2, s.l3, s.l4, s.l5];
export function testSample(s, z) {
  if (s.job !== "lamp" || s.g1 === "none" || !SAMPLES.includes(z)) return false;
  s.tested = add(s.tested, z);
  s.probe = z;
  return true;
}
/** Elements on the wrong side of the line; metalloids may stand on either side. */
export function misplaced(s) {
  return SAMPLES.filter((z, i) => { const c = el(z).category, left = i % 7 < borders(s)[Math.floor(i / 7)]; return c !== "metalloid" && left !== (c === "metal"); });
}
export function checkBorder(s) {
  if (phase(s) !== "test") return null;
  s.checked = true;
  return !misplaced(s).length;
}

// ---------- 4. the gap ----------
export const holeOf = s => HOLES[s.hole];
export const gapFilled = s => s.mass > GAP_MASS.min && s.dens > GAP_DENS.min && s.arms > 0;
/** Which of the three forecasts come close: mass within 5 amu, density within 1 g/cm³, the right number of hands. */
export function gapHits(s) {
  const { real } = holeOf(s);
  return { mass: Math.abs(s.mass - real.mass) <= 5 + 1e-9, dens: Math.abs(s.dens - real.dens) <= 1 + 1e-9, arms: s.arms === real.arms };
}
export const hitCount = s => Object.values(gapHits(s)).filter(Boolean).length;
export function openDrawer(s) {
  if (phase(s) !== "predict" || !gapFilled(s)) return null;
  s.opened = true;
  return hitCount(s) === 3;
}
/** Take a hole to be filled; the slip is blank again. */
export function chooseHole(s, hole) {
  Object.assign(s, { hole: HOLES[hole] ? hole : "Ge", mass: GAP_MASS.min, dens: GAP_DENS.min, arms: 0, opened: false });
}
/** Average of the four neighbours, the way Mendeleev did it. */
export const gapAverage = s => { const h = holeOf(s), four = [h.up, h.down, 30, 33]; return { mass: four.reduce((a, z) => a + el(z).mass, 0) / 4, dens: four.reduce((a, z) => a + DENSITY[el(z).symbol], 0) / 4 }; };

// ---------- 5. sizes ----------
export const setOf = s => SETS[s.set - 1];
export const walkable = s => { const p = phase(s); return p === "walk" ? [...WALK, 18] : p === "walk2" ? DECK : []; };
export function lookAt(s, z) {
  if (s.job !== "size" || !walkable(s).includes(z)) return false;
  s.look = z;
  s.seen = add(s.seen, z);
  return true;
}
const seenAll = (s, list) => list.every(z => has(s.seen, z));
export function rankNext(s, z) {
  if (phase(s) !== "rank" || !setOf(s).includes(z) || has(s.rank, z)) return null;
  s.rank = add(s.rank, z);
  return listOf(s.rank).length === 4 ? !rankSlip(s) : undefined;
}
export function rankOut(s, z) {
  if (!["rank", "misrank"].includes(phase(s)) || !has(s.rank, z)) return false;
  s.rank = listOf(s.rank).filter(q => q !== z).join(",");
  return true;
}
/** First neighbouring pair that is the wrong way round, small to large; null if there is none. */
export function rankSlip(s) {
  const r = listOf(s.rank);
  for (let i = 1; i < r.length; i++) if (el(r[i - 1]).radius > el(r[i]).radius) return [r[i - 1], r[i]];
  return null;
}

// ---------- 6. metals and water ----------
export const batchOf = s => BATCHES[s.batch];
export function dropMetal(s, n) { // n: 1…4, the fourth one is the one to be foretold
  const p = phase(s);
  if (!(p === "drop" && n >= 1 && n <= 3) && !(p === "last" && n === 4)) return false;
  if (has(s.dropped, n)) return false;
  s.dropped = add(s.dropped, n);
  return true;
}
const threeIn = s => [1, 2, 3].every(n => has(s.dropped, n));

// ---------- 7. tug of war ----------
/** The learner sends one against the one who holds the rope. null: refused; otherwise "win" | "lose" | "tie" for the newcomer. */
export function tug(s, z) {
  const p = phase(s);
  if (!["strong", "weak"].includes(p) || !TEAM.includes(z) || el(z).en == null) return null;
  const holder = p === "strong" ? s.top : s.low;
  if (z === holder) return null;
  const a = el(holder).en, b = el(z).en;
  Object.assign(s, { left: holder, right: z, rival: z, pulls: Math.min(999, s.pulls + 1) });
  if (p === "strong" ? b > a : b < a) s[p === "strong" ? "top" : "low"] = z;
  return b > a ? "win" : b < a ? "lose" : "tie";
}
/** Why one of the two pulls harder, from their places in the table. Empty if the places do not decide. */
export function tugWhy(z1, z2) {
  const [w, l] = el(z1).en >= el(z2).en ? [el(z1), el(z2)] : [el(z2), el(z1)];
  if (w.en === l.en) return "";
  if (w.period === l.period) return `Cùng chu kì, ${w.symbol} ở bên phải: hạt nhân nhiều proton hơn, hút mạnh hơn.`;
  if (w.number === l.number) return w.period < l.period ? `Cùng nhóm, ${w.symbol} ở trên: ít lớp electron hơn, hạt nhân ở gần hơn.` : `Chỗ này hơi lệch quy luật: ${w.symbol} ở dưới mà lại thắng.`;
  return "";
}

// ---------- 8. the full table ----------
export const riddleOf = s => (s.riddle ? RIDDLES[s.riddle - 1] : null);
export const cracked = s => !!s.riddle && s.answered > 0 && riddleOf(s).ok(el(s.answered));
export function answerRiddle(s) {
  if (s.job !== "board" || !s.riddle || cracked(s)) return null;
  s.answered = s.pick;
  const ok = cracked(s);
  if (ok) s.solved = listOf(add(s.solved, s.riddle)).sort((a, b) => a - b).join(",");
  return ok;
}
export function pickCell(s, z) {
  if (s.job !== "board" || !(z >= 1 && z <= ALL)) return false;
  if (!cracked(s)) s.answered = 0;
  s.pick = Math.round(z);
  return true;
}
export function takeRiddle(s, n) { s.riddle = clampInt(n, 0, RIDDLES.length); s.answered = 0; }
/** Colouring by a property would give riddles away, so it waits for the free view. */
export const layerOf = s => (s.riddle ? "class" : s.layer);

// ---------- where a job stands ----------
export function phase(s) {
  switch (s.job) {
    case "sort": return s.g1 === "none" ? "ask" : s.row !== ROW_RIGHT ? "wrap" : !isSorted(s) ? "swap" : s.g2 !== "proton" ? "why" : "won";
    case "seat": return s.seated < 5 ? "ride" : "won";
    case "lamp": return s.g1 === "none" ? "ask" : !s.checked || misplaced(s).length ? "test" : s.g2 !== "most" ? "ask2" : "won";
    case "gap": return s.g1 !== "p" ? "place" : !s.opened ? "predict" : hitCount(s) === 3 ? "won" : "off";
    case "size": return s.g1 === "none" ? "ask" : !seenAll(s, WALK) ? "walk" : s.g2 === "none" ? "ask2" : !seenAll(s, DOWN) ? "walk2" : listOf(s.rank).length < 4 ? "rank" : rankSlip(s) ? "misrank" : "won";
    case "water": return s.g1 === "none" ? "ask" : !threeIn(s) ? "drop" : s.g2 === "none" ? "ask2" : !has(s.dropped, 4) ? "last" : "won";
    case "tug": return s.top !== STRONGEST ? "strong" : s.low !== WEAKEST ? "weak" : "won";
    default: return !s.riddle ? "free" : cracked(s) ? "won" : "ask";
  }
}
export const isWon = s => phase(s) === "won";

const opts = (...list) => list.map(([value, label]) => ({ value, label }));
/** The open question of a job, or null. `soft`: a wrong answer is explained and may be corrected. */
export function question(s) {
  const p = phase(s), key = `${s.job}-${p}`;
  if (key === "sort-ask") return { key: "g1", options: opts(["6", "Sau 6 lá"], ["8", "Sau 8 lá"], ["10", "Sau 10 lá"]) };
  if (key === "sort-why") return { key: "g2", options: opts(["neutron", "Số neutron"], ["hands", "Số tay nắm"], ["proton", "Số proton"]) };
  if (key === "lamp-ask") return { key: "g1", options: opts(["left", "Bên trái"], ["right", "Bên phải"], ["mixed", "Rải rác khắp nơi"]) };
  if (key === "lamp-ask2") return { key: "g2", options: opts(["few", "Chưa tới 1/3"], ["half", "Khoảng một nửa"], ["most", "Hơn 2/3"]) };
  if (key === "gap-place") return { key: "g1", options: opts(["al", "Dưới Al"], ["si", "Dưới Si"], ["p", "Dưới P"]) };
  if (key === "size-ask") return { key: "g1", options: opts(["na", "Na to hơn"], ["cl", "Cl to hơn"], ["same", "Bằng nhau"]) };
  if (key === "size-ask2") return { key: "g2", options: opts(["up", "To dần"], ["down", "Nhỏ dần"], ["same", "Vẫn vậy"]) };
  if (key === "water-ask") return { key: "g1", options: batchOf(s).items.slice(0, 3).map(z => ({ value: el(z).symbol, label: el(z).symbol })) };
  if (key === "water-ask2") { const n = el(batchOf(s).items[s.batch === "IA" ? 2 : 1]).symbol; return { key: "g2", options: opts(["less", `Yếu hơn ${n}`], ["same", `Như ${n}`], ["more", `Mạnh hơn ${n}`]) }; }
  return null;
}
const RIGHT = {
  sort: { g1: () => "8", g2: () => "proton" }, lamp: { g1: () => "left", g2: () => "most" }, gap: { g1: () => "p" }, size: { g1: () => "na", g2: () => "up" },
  water: { g1: s => (s.batch === "IA" ? "K" : "Na"), g2: () => "more" },
};
export const rightAnswer = (s, key) => RIGHT[s.job]?.[key]?.(s) ?? null;
/** Take an answer. Returns the key it was stored under, or null if there is no such question now. */
export function answer(s, value) {
  const q = question(s);
  if (!q || !q.options.some(o => o.value === value)) return null;
  s[q.key] = value;
  if (s.job === "size" && q.key === "g1") { s.look = 11; s.seen = "11"; }
  return q.key;
}
/** Guesses whose outcome can be seen by now: [{ q: 1 | 2, right }]. */
export function settled(s) {
  const p = phase(s), out = [], tell = (q, on) => { const key = `g${q}`; if (on && s[key] !== "none") out.push({ q, right: s[key] === rightAnswer(s, key) }); };
  if (s.job === "sort") { tell(1, s.row === ROW_RIGHT); tell(2, p === "won"); }
  if (s.job === "lamp") { tell(1, p === "ask2" || p === "won"); tell(2, p === "won"); }
  if (s.job === "gap") tell(1, true);
  if (s.job === "size") { tell(1, seenAll(s, WALK)); tell(2, seenAll(s, WALK) && seenAll(s, DOWN)); }
  if (s.job === "water") { tell(1, threeIn(s)); tell(2, p === "won"); }
  return out;
}
export function markDone(s) {
  if (!isWon(s) || s.job === "board") return false;
  const d = String(JOBS[s.job].no);
  if (s.done.includes(d)) return false;
  s.done = [...s.done, d].sort().join("");
  return true;
}

/** Buttons of the moment: [{ id, label, main, off }]. */
export function actions(s) {
  const p = phase(s), next = { id: "next", label: "Việc tiếp theo", main: true };
  if (s.job === "sort") return p === "swap" && !isByMass(s) ? [{ id: "deal", label: "Xếp lại theo khối lượng" }] : p === "won" ? [next] : [];
  if (s.job === "seat") return p === "won" ? [next, { id: "again", label: "Đón chuyến khác" }] : [];
  if (s.job === "lamp") return p === "test" ? [{ id: "check", label: "Chốt đường ranh", main: true, off: s.checked }] : p === "won" ? [next] : [];
  if (s.job === "gap") return p === "predict" ? [{ id: "open", label: "Mở ngăn kéo", main: true, off: !gapFilled(s) }] : p === "off" ? [{ id: "again", label: "Đoán ô trống bên cạnh", main: true }] : p === "won" ? [next, { id: "again", label: "Đoán ô bên cạnh" }] : [];
  if (s.job === "size") return p === "won" ? [next, { id: "again", label: "Xếp bộ khác" }] : p === "misrank" ? [{ id: "clear", label: "Lấy ra xếp lại", main: true }] : [];
  if (s.job === "water") return p === "won" ? [next, { id: "again", label: s.batch === "IA" ? "Thử Na, Mg, Al" : "Thử Li, Na, K" }] : [];
  if (s.job === "tug") return p === "won" ? [next, { id: "again", label: "Kéo lại từ đầu" }] : [];
  if (p === "free") return [{ id: "again", label: "Chơi câu đố" }];
  return p === "won" ? [{ id: "again", label: "Câu đố tiếp", main: true }] : [{ id: "answer", label: `Chốt: ${el(s.pick).symbol}`, main: true, off: s.answered === s.pick }];
}

// ---------- what the guide says ----------
const cap = t => t[0].toUpperCase() + t.slice(1);
const seatWord = e => `${e.period} lớp electron nên ở chu kì ${e.period}, ${shells(e.z).at(-1)} electron lớp ngoài cùng nên ở nhóm ${e.group}`;
export const lightWord = z => ["đèn không sáng", "đèn chỉ sáng mờ", "đèn sáng"][sampleOf(z).light];
export const hammerWord = z => ({ flat: "đập thì bẹp", break: "đập thì vỡ vụn" })[sampleOf(z).hammer] ?? `là chất ${sampleOf(z).form}`;
/** { who: "M" (Mendeleev) | "owl" (the conductor), text, tone: "" | "good" | "warn" } */
export function talk(s) {
  const p = phase(s);
  const owl = (text, tone = "") => ({ who: "owl", text, tone }), man = (text, tone = "") => ({ who: "M", text, tone });
  switch (s.job) {
    case "sort": return talkSort(s, p, owl, man);
    case "seat": return talkSeat(s, p, owl);
    case "lamp": return talkLamp(s, p, owl);
    case "gap": return talkGap(s, p, owl, man);
    case "size": return talkSize(s, p, owl);
    case "water": return talkWater(s, p, owl);
    case "tug": return talkTug(s, p, owl);
    default: return talkBoard(s, p, owl);
  }
}
function talkSort(s, p, owl, man) {
  if (p === "ask") return man("18 lá bài, xếp từ nhẹ đến nặng. Tay nắm trên lá cho biết nguyên tử giữ được mấy nguyên tử H. Đoán xem: sau mấy lá thì tính chất lặp lại?");
  if (p === "wrap") { const t = tidyColumns(s); return man(`Mỗi hàng ${s.row} lá: ${t.tidy ? `mới ${t.tidy} trong ${t.total} cột` : "chưa cột nào"} có số tay giống nhau từ trên xuống. Kéo thanh đồng bên phải để đổi số lá mỗi hàng.`); }
  if (p === "swap") {
    const t = tidyColumns(s);
    if (isByMass(s)) return man(`${s.g1 === "8" ? "Em đoán đúng!" : `Không phải ${s.g1} mà là 8!`} 1, 2, 3, 4, 3, 2, 1, 0 rồi lại từ đầu. Nhưng còn hai lá ngồi nhầm cột. Kéo lá này đè lên lá kia để đổi chỗ.`, s.g1 === "8" ? "good" : "");
    if (t.odd.length) return man(`Vẫn còn ${t.odd.length} cột lẫn lộn. Tìm lá có số tay khác các lá cùng cột, rồi kéo nó đổi chỗ.`);
    return man("Cột nào cũng giống nhau rồi, nhưng thứ tự trước sau bị đảo quá nhiều. Bấm xếp lại theo khối lượng rồi chỉ đổi hai lá thôi.", "warn");
  }
  if (p === "why") {
    if (s.g2 === "neutron") return owl("Ar thường có 22 neutron, K chỉ có 20: vẫn không tăng dần. Thử số khác xem!", "warn");
    if (s.g2 === "hands") return owl("Số tay nắm tăng rồi lại giảm, đâu có tăng dần mãi. Thử số khác xem!", "warn");
    return owl("Đẹp rồi! Nhưng lạ chưa: Ar nặng 39,9 lại đứng trước K 39,1. Thứ tự này không theo khối lượng. Vậy số nào mới tăng dần từng lá?");
  }
  return owl("Đúng, số proton! Lật bài: 3, 4, 5… đến 20, không sót số nào. Đó là số hiệu nguyên tử, sáng tỏ nhờ Moseley năm 1913. Hàng là chu kì, cột là nhóm.", "good");
}
function talkSeat(s, p, owl) {
  const last = s.seated ? el(tripOf(s)[s.seated - 1]) : null, z = passenger(s);
  const praise = last && (last.z === 2 ? "Đúng chỗ! Helium có 2 electron ngoài cùng, nhưng lớp 1 chỉ chứa 2 là đầy, nên ngồi cột khí hiếm VIIIA."
    : last.z === 1 ? "Đúng chỗ! Hydrogen có 1 electron nên ngồi cột IA, nhưng nó là phi kim chứ không phải kim loại."
    : `Đúng chỗ! ${cap(fullName(last))}: ${seatWord(last)}.`);
  if (p === "won") return owl(`${praise} Đủ khách, tàu chạy!`, "good");
  if (s.miss) {
    const e = el(z), car = Math.floor(s.miss / 10), chair = s.miss % 10;
    if (z === 2 && car === 1) return owl("Có 2 electron, nhưng lớp thứ nhất chỉ chứa được 2 nên đã đầy. Ai cũng có lớp ngoài cùng đầy như thế, không phản ứng với ai?", "warn");
    if (car === e.period) return owl("Toa đúng rồi, ghế chưa đúng. Đếm lại electron ở vòng ngoài cùng, rồi so với khách đã ngồi.", "warn");
    if (chair === e.number) return owl("Ghế đúng rồi, toa chưa đúng. Đếm lại xem có mấy vòng electron.", "warn");
    return owl("Chưa đúng toa, cũng chưa đúng ghế. Nhìn Be, N, S đã ngồi: số vòng cho biết toa, electron vòng ngoài cho biết ghế.", "warn");
  }
  if (last) return owl(`${praise} Mời khách tiếp theo!`, "good");
  return owl("Vé của khách chỉ vẽ các lớp electron. Nhìn Be, N, S đã ngồi sẵn để tìm ra quy luật, rồi kéo khách vào đúng toa, đúng ghế.");
}
function talkLamp(s, p, owl) {
  if (p === "ask") return owl("Tủ mẫu này là một góc bảng tuần hoàn. Đoán trước: kim loại nằm ở đâu?");
  if (p === "test") {
    const bad = misplaced(s);
    if (s.checked && bad.length) {
      const known = bad.find(z => has(s.tested, z)), e = el(known ?? bad[0]);
      if (known === 6) return owl("C đang ở bên kim loại. Than chì cho đèn sáng thật, nhưng đập thì vỡ vụn: nó vẫn là phi kim.", "warn");
      if (known) return owl(`${e.symbol} đứng nhầm bên: ${lightWord(e.z)}, ${hammerWord(e.z)}. Kéo lại đường ranh ở chu kì ${e.period}.`, "warn");
      return owl(`Chu kì ${e.period} có mẫu đứng nhầm bên. Thử các mẫu nằm sát đường ranh ở hàng đó xem.`, "warn");
    }
    const n = listOf(s.tested).length;
    if (!n) return owl("Kéo từng mẫu sang bàn thử. Kim loại thì đèn sáng và đập thì bẹp. Sau đó kéo các nút đồng để vạch đường ranh.");
    const e = el(s.probe), q = sampleOf(e.z);
    if (!has(s.tested, e.z)) return owl("Thử thêm vài mẫu, rồi kéo các nút đồng để vạch đường ranh: kim loại bên trái, phi kim bên phải.");
    const verdict = looksMetal(e.z) ? "Đó là kim loại." : e.category === "metalloid" ? "Nửa giống kim loại, nửa giống phi kim: á kim, đứng bên nào cũng được." : e.category === "noble" ? "Đó là khí hiếm." : q.light === 2 ? "Dẫn điện mà không dẻo: phi kim đặc biệt." : "Đó là phi kim.";
    return owl(`${e.symbol} (${calledVi(e)}): ${lightWord(e.z)}, ${hammerWord(e.z)}. ${verdict}`);
  }
  const line1 = s.g1 === "left" ? "Em đoán đúng: kim loại dồn về bên trái." : "Hóa ra kim loại dồn về bên trái.";
  if (p === "ask2") {
    if (s.g2 !== "none") return owl(`Chưa đúng. Nhớ rằng nhóm IIA và mọi nhóm B ở giữa cũng toàn kim loại. Đoán lại xem?`, "warn");
    return owl(`${line1} Đường ranh đi bậc thang. Giờ đoán cho cả bảng 118 ô: kim loại chiếm bao nhiêu?`, s.g1 === "left" ? "good" : "");
  }
  return owl(`Hơn 2/3! Ít nhất ${metalCount()} trong 118 ô là kim loại. Phi kim nép ở góc trên bên phải (trừ H), khí hiếm đứng riêng cột cuối.`, "good");
}
function talkGap(s, p, owl, man) {
  if (p === "place") {
    if (s.g1 === "al") return man("As giữ được 3 H như Al thật, nhưng As là chất giòn, tạo khí AsH₃ giống PH₃ của P. Nó không cùng họ với Al.", "warn");
    if (s.g1 === "si") return man("Si có 4 tay, As chỉ có 3 tay. Không cùng họ rồi. Thử cột khác!", "warn");
    return man("Năm 1871. Sau Zn (65,4) thì lá nhẹ nhất tôi có là As (74,9): giữ 3 H, tạo khí AsH₃ như P tạo PH₃. Đặt As vào cột nào?");
  }
  const h = holeOf(s), e = el(h.z), up = el(h.up), down = el(h.down);
  if (p === "predict") {
    if (gapFilled(s)) return man("Đủ ba dự đoán. Muốn sửa thì sửa đi, rồi kéo tay nắm mở ngăn kéo!");
    const left = [s.mass > GAP_MASS.min ? "" : "khối lượng nguyên tử", s.dens > GAP_DENS.min ? "" : "khối lượng riêng", s.arms ? "" : "số tay nắm"].filter(Boolean);
    return man(`Tôi để trống hai ô: chưa ai tìm ra thôi! Đoán ô giữa ${up.symbol} và ${down.symbol} từ các ô quanh nó. Còn thiếu: ${left.join(", ")}.`);
  }
  if (p === "won") return owl(`${cap(e.name)}, tìm ra năm ${h.year}! Em đoán ${num(s.mass)} và ${num(s.dens)}; đo được ${num(h.real.mass)} và ${num(h.real.dens)}. Tính chất lặp lại đều đặn nên ô trống cũng đoán được.`, "good");
  const hit = gapHits(s), av = gapAverage(s);
  const off = [hit.mass ? "" : "khối lượng nguyên tử", hit.dens ? "" : "khối lượng riêng", hit.arms ? "" : "số tay nắm"].filter(Boolean).join(", ");
  return owl(`${cap(e.name)} đây! Em còn lệch ở ${off}. Mẹo: lấy trung bình bốn ô quanh nó (${num(av.mass)} và ${num(av.dens)}), số tay thì theo cột.`, "warn");
}
function talkSize(s, p, owl) {
  const e = el(s.look);
  if (p === "ask") return owl("Na có 11 proton, Cl có 17 proton, cả hai đều có 3 lớp electron. Nguyên tử nào to hơn?");
  if (p === "walk") return owl(`${e.symbol}: ${e.z} proton, bán kính ${e.radius} pm. Kéo kính ngắm dọc chu kì 3, từ Na đến Cl, xem nguyên tử thay đổi thế nào.`);
  if (p === "ask2") return owl(`${s.g1 === "na" ? "Đúng, Na to hơn!" : "Bất ngờ: Na to hơn!"} Vẫn 3 lớp, nhưng thêm proton thì hạt nhân kéo electron vào chặt hơn, nguyên tử co lại. Còn đi xuống nhóm IA: Li, Na, K thì sao?`, s.g1 === "na" ? "good" : "");
  if (p === "walk2") return owl(`${e.symbol}: ${shells(e.z).length} lớp electron, bán kính ${e.radius} pm. Đo đủ Li, Na, K ở cột IA nhé.`);
  if (p === "misrank") {
    const [a, b] = rankSlip(s).map(el);
    const why = a.period === b.period ? "cùng chu kì, càng sang phải càng nhỏ" : a.number === b.number ? "cùng nhóm, càng xuống dưới càng to" : "nhìn số lớp electron trước, rồi mới nhìn trái hay phải";
    return owl(`${a.symbol} không nhỏ hơn ${b.symbol} đâu: ${why}.`, "warn");
  }
  if (p === "won") return owl(`Chuẩn! ${listOf(s.rank).map(z => `${el(z).symbol} ${el(z).radius}`).join(" < ")} pm. Nhìn chung: sang phải thì nhỏ dần, xuống dưới thì to dần.`, "good");
  return owl(`${s.g2 === "up" ? "Đúng, to dần!" : "Thật ra là to dần!"} Mỗi bước xuống là thêm một lớp electron. Giờ không đo nữa: xếp bốn nguyên tử, bắt đầu từ nhỏ nhất.`, s.g2 === "up" && !s.rank ? "good" : "");
}
function talkWater(s, p, owl) {
  const list = batchOf(s).items.map(el), names = list.slice(0, 3).map(e => e.symbol).join(", "), ia = s.batch === "IA";
  if (p === "ask") return owl(`${names} ${ia ? "cùng nhóm IA, từ trên xuống" : "cùng chu kì 3, từ trái sang"}. Thả vào nước, kim loại nào phản ứng mạnh nhất?`);
  if (p === "drop") {
    const n = listOf(s.dropped).at(-1), e = n && list[n - 1];
    return owl(e ? `${e.symbol}: ${METALS[e.symbol].see}. Thả nốt các mẫu còn lại!` : "Kính đã đóng. Kéo từng mẩu kim loại thả vào bể của nó.");
  }
  const strongest = ia ? "K" : "Na", head = s.g1 === strongest ? `Đúng, ${strongest} mạnh nhất!` : `${strongest} mới mạnh nhất!`;
  if (p === "ask2") return owl(ia
    ? `${head} Càng xuống dưới, electron ngoài cùng càng xa hạt nhân, càng dễ mất. Rb đứng ngay dưới K. Đoán xem Rb thế nào?`
    : `${head} Càng sang phải, hạt nhân giữ electron càng chặt, tính kim loại giảm. Ca đứng ngay dưới Mg. Đoán xem Ca thế nào?`, s.g1 === strongest ? "good" : "");
  if (p === "last") return owl(`Kiểm tra thôi: thả ${list[3].symbol} vào bể thứ tư!`);
  return owl(ia
    ? `Rb ${METALS.Rb.see}! ${s.g2 === "more" ? "Em đoán đúng: biết" : "Mạnh hơn K: biết"} chỗ trong bảng là biết trước tính chất. Xuống nhóm IA, tính kim loại tăng dần.`
    : `Ca ${METALS.Ca.see}, ${s.g2 === "more" ? "đúng là" : "hóa ra"} mạnh hơn Mg. Sang phải tính kim loại giảm, xuống dưới tính kim loại tăng.`, "good");
}
function talkTug(s, p, owl) {
  const a = s.left ? el(s.left) : null, b = s.right ? el(s.right) : null;
  let score = "";
  if (a && b) {
    const [w, l] = a.en >= b.en ? [a, b] : [b, a];
    score = a.en === b.en ? `${a.symbol} và ${b.symbol} cùng ${fixed(a.en, 2)}: hòa! ` : `${w.symbol} (${fixed(w.en, 2)}) kéo thắng ${l.symbol} (${fixed(l.en, 2)}). `;
  }
  const why = a && b ? tugWhy(a.z, b.z) : "";
  if (p === "strong") return owl(score ? `${score}${why ? `${why} ` : ""}Ai kéo thắng được ${el(s.top).symbol}?` : "Hai nguyên tử tranh nhau đôi electron chung. Si đang giữ dây. Chọn một nguyên tố em tin là kéo thắng Si, tìm cho ra nhà vô địch!");
  if (p === "weak") return s.low === FIRST_TEAM && s.right === STRONGEST
    ? owl(`${score}F là vô địch, không ai kéo lại! Giờ ngược lại: ai thua mọi trận, dễ mất electron nhất? Chọn người thua được Si.`, "good")
    : owl(`${score}${why ? `${why} ` : ""}Ai còn kéo yếu hơn ${el(s.low).symbol}?`);
  return owl("F góc trên bên phải: tính phi kim mạnh nhất. K góc dưới bên trái: tính kim loại mạnh nhất bảng nhỏ này. Xuống tới Cs còn dễ mất electron hơn nữa.", "good");
}
function talkBoard(s, p, owl) {
  const e = el(s.pick);
  if (p === "free") return owl(`${cap(fullName(e))}: ô ${e.z}, chu kì ${e.period}, ${e.column ? `nhóm ${e.group}` : e.period === 6 ? "họ lanthanide" : "họ actinide"}, ${e.category === "unknown" ? "chưa rõ là loại nào vì mỗi lần chỉ tạo được vài nguyên tử" : CATEGORIES[e.category]}.`);
  const r = riddleOf(s);
  if (p === "won") return owl(`${el(s.answered).symbol}, đúng rồi! ${r.why}`, "good");
  if (s.answered) return owl(`Chưa phải ${el(s.answered).symbol}. ${r.ask}`, "warn");
  return owl(`Câu đố ${s.riddle}: ${r.ask}`);
}

export function footnote(s) {
  switch (s.job) {
    case "sort": return "Tay nắm = số nguyên tử H giữ được (hóa trị với H). Chuyện Mendeleev chơi bài trên tàu là giai thoại; lời thoại là hư cấu.";
    case "seat": return "Quy tắc ghế = số electron lớp ngoài cùng chỉ dùng cho nhóm A (trừ He). Hình vẽ là mô hình, không theo tỉ lệ.";
    case "lamp": return "Mẫu vẽ minh họa, nhiều chất ở đây độc hoặc dễ cháy. Sách phổ thông thường xếp á kim vào phi kim.";
    case "gap": return "Một góc bảng kiểu 1871. Khối lượng ghi theo số đo ngày nay, làm tròn. Khối lượng riêng tính bằng g/cm³.";
    case "size": return "Bán kính tính toán (Clementi, 1967), vẽ đúng tỉ lệ với nhau. Bán kính cộng hóa trị có số khác, cùng xu hướng.";
    case "water": return "Rất nguy hiểm: chỉ xem hình vẽ sau kính, tuyệt đối không tự thử. Mức độ mạnh yếu là vẽ minh họa.";
    case "tug": return "Độ âm điện theo thang Pauling. Khí hiếm: bảng này không ghi số. Nhìn chung mới đúng, có vài chỗ lệch.";
    default: return "Khối lượng trong ngoặc vuông là số khối của một đồng vị sống lâu. Ô trống số liệu nghĩa là bảng này không ghi.";
  }
}

/** Numbers for the panel. Nothing here gives an open question away. */
export function facts(s) {
  const p = phase(s), stars = `${s.done.length} trong 7`;
  const out = (a, b) => ({ place: a, value: b, done: stars });
  if (s.job === "sort") { const t = tidyColumns(s); return out(`mỗi hàng ${s.row} lá`, s.g1 === "none" ? "đoán trước đã" : `${t.tidy} trong ${t.total} cột giống nhau`); }
  if (s.job === "seat") return out(p === "won" ? "đủ 5 khách" : `khách thứ ${s.seated + 1} trong 5`, s.slips ? `${s.slips} lần sai chỗ` : "chưa sai lần nào");
  if (s.job === "lamp") return out(`đã thử ${listOf(s.tested).length} mẫu`, has(s.tested, s.probe) ? `${el(s.probe).symbol}: ${lightWord(s.probe)}` : "chưa thử");
  if (s.job === "gap") { const h = holeOf(s); return out(p === "place" ? "tìm cột cho As" : `giữa ${el(h.up).symbol} và ${el(h.down).symbol}`, s.opened ? `${el(h.z).symbol}: ${num(h.real.mass)} amu, ${num(h.real.dens)} g/cm³` : "chưa mở ngăn kéo"); }
  if (s.job === "size") return p === "ask" ? out("Na và Cl", "chưa đo") : out(`${el(s.look).symbol}, ${el(s.look).z} proton`, `${el(s.look).radius} pm`);
  if (s.job === "water") { const n = listOf(s.dropped).at(-1); return n ? out(el(batchOf(s).items[n - 1]).symbol, METALS[el(batchOf(s).items[n - 1]).symbol].eq) : out(batchOf(s).label, "chưa thả mẫu nào"); }
  if (s.job === "tug") return s.right ? out(`${el(s.left).symbol} và ${el(s.right).symbol}`, `${fixed(el(s.left).en, 2)} và ${fixed(el(s.right).en, 2)}`) : out("Si đang giữ dây", "chưa kéo trận nào");
  const e = el(s.pick);
  return out(`${e.symbol}, ô ${e.z}`, `${massText(e)} amu`);
}

// ---------- untrusted state ----------
export function sanitize(incoming, base = initialState()) {
  const q = incoming && typeof incoming === "object" ? incoming : {}, out = { ...base };
  const one = (key, list) => { if (list.includes(q[key])) out[key] = q[key]; };
  const int = (key, lo, hi) => { if (typeof q[key] === "number" && Number.isFinite(q[key])) out[key] = clampInt(q[key], lo, hi); };
  const list = (key, allowed) => { if (typeof q[key] === "string" && q[key].length < 200) out[key] = [...new Set(listOf(q[key]).filter(z => allowed.includes(z)))].join(","); };
  const flag = key => { if (typeof q[key] === "boolean") out[key] = q[key]; };
  one("job", JOB_IDS); one("hole", Object.keys(HOLES)); one("batch", Object.keys(BATCHES)); one("layer", PROPERTIES.map(x => x.id));
  if (typeof q.done === "string") out.done = [..."1234567"].filter(d => q.done.includes(d)).join("");
  int("row", ROW_MIN, ROW_MAX); int("trip", 1, 3); int("seated", 0, 5); int("slips", 0, 99); int("car", 1, 4); int("chair", 1, 8);
  one("cardA", DECK); one("cardB", DECK);
  if (typeof q.order === "string" && q.order.length < 60 && [...new Set(listOf(q.order))].sort((a, b) => a - b).join(",") === BY_Z && listOf(q.order).length === 18) out.order = listOf(q.order).join(",");
  if (typeof q.miss === "number" && Math.floor(q.miss / 10) >= 1 && Math.floor(q.miss / 10) <= 4 && q.miss % 10 >= 1 && q.miss % 10 <= 8 && Number.isInteger(q.miss)) out.miss = q.miss;
  if (out.seated === 5) out.miss = 0;
  list("tested", SAMPLES); for (const key of ["l2", "l3", "l4", "l5"]) int(key, 0, 7);
  flag("checked"); one("probe", SAMPLES);
  if (typeof q.mass === "number" && Number.isFinite(q.mass)) out.mass = Math.min(GAP_MASS.max, Math.max(GAP_MASS.min, Math.round(q.mass)));
  if (typeof q.dens === "number" && Number.isFinite(q.dens)) out.dens = Math.min(GAP_DENS.max, Math.max(GAP_DENS.min, Math.round(q.dens * 10) / 10));
  one("arms", [0, 2, 3, 4]); flag("opened");
  one("look", DECK); list("seen", DECK); int("set", 1, SETS.length);
  if (typeof q.rank === "string") list("rank", SETS[out.set - 1]);
  list("dropped", [1, 2, 3, 4]);
  one("top", TEAM); one("low", TEAM); one("rival", TEAM); int("pulls", 0, 999);
  if (TEAM.includes(q.left) && TEAM.includes(q.right) && q.left !== q.right && el(q.left).en != null && el(q.right).en != null) { out.left = q.left; out.right = q.right; }
  for (const key of ["top", "low", "rival"]) if (el(out[key]).en == null) out[key] = base[key];
  int("riddle", 0, RIDDLES.length); int("pick", 1, ALL); int("answered", 0, ALL); list("solved", RIDDLES.map((_, i) => i + 1));
  // guesses only count if the job knows them; what cannot have happened yet is dropped
  out.g1 = out.g2 = "none";
  const known = { sort: [["6", "8", "10"], ["neutron", "hands", "proton"]], lamp: [["left", "right", "mixed"], ["few", "half", "most"]], gap: [["al", "si", "p"], []], size: [["na", "cl", "same"], ["up", "down", "same"]], water: [BATCHES[out.batch].items.slice(0, 3).map(z => el(z).symbol), ["less", "same", "more"]] }[out.job] ?? [[], []];
  if (known[0].includes(q.g1)) out.g1 = q.g1;
  if (known[1].includes(q.g2) && out.g1 !== "none") out.g2 = q.g2;
  const fresh = initialState();
  if (out.job === "sort" && out.g1 === "none") { out.row = fresh.row; out.order = fresh.order; }
  if (out.job === "lamp" && out.g1 === "none") for (const key of FRESH.lamp) out[key] = fresh[key];
  if (out.job === "gap" && (out.g1 !== "p" || !gapFilled(out))) out.opened = false;
  if (out.job === "size") { if (out.g1 === "none") { out.seen = out.rank = ""; out.look = 11; } else { if (!out.seen) out.seen = "11"; if (!has(out.seen, out.look)) out.look = listOf(out.seen)[0]; } if (!seenAll(out, WALK)) out.g2 = "none"; if (out.g2 === "none" || !seenAll(out, DOWN)) out.rank = ""; }
  if (out.job === "water") { if (out.g1 === "none") out.dropped = ""; if (!threeIn(out)) out.g2 = "none"; if (out.g2 === "none") out.dropped = listOf(out.dropped).filter(n => n < 4).join(","); }
  if (out.job === "tug" && out.top !== STRONGEST) out.low = FIRST_TEAM;
  return out;
}
