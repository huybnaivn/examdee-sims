// How atoms reach a full outer shell, by handing electrons over or by sharing them, and what the substance is like then.
// Part 1 (tables, Δχ, formulas, Lewis structures) is the chemistry; part 2 is the six jobs at the jeweller's bench.
// Every number and every sentence on screen is made in this file. No DOM.

// Bond type from the Pauling electronegativity difference Δχ, with the textbook thresholds:
//   Δχ < 0,4: cộng hóa trị không phân cực; 0,4 ≤ Δχ < 1,7: cộng hóa trị phân cực; Δχ ≥ 1,7: ion.

// valenceE: electrons in the outer shell. valence: hóa trị (ionic charge for metals, bonds for non-metals).
// shells: electrons per shell. noble: the noble gas with the same outer shell after the bond.
export const ELEMENTS = {
  H: { name: "Hydrogen", chi: 2.2, metal: false, valenceE: 1, valence: 1, shells: [1], noble: "He" },
  C: { name: "Carbon", chi: 2.55, metal: false, valenceE: 4, valence: 4, shells: [2, 4], noble: "Ne" },
  N: { name: "Nitrogen", chi: 3.04, metal: false, valenceE: 5, valence: 3, shells: [2, 5], noble: "Ne" },
  O: { name: "Oxygen", chi: 3.44, metal: false, valenceE: 6, valence: 2, shells: [2, 6], noble: "Ne" },
  F: { name: "Fluorine", chi: 3.98, metal: false, valenceE: 7, valence: 1, shells: [2, 7], noble: "Ne" },
  Na: { name: "Sodium", chi: 0.93, metal: true, valenceE: 1, valence: 1, shells: [2, 8, 1], noble: "Ne" },
  Mg: { name: "Magnesium", chi: 1.31, metal: true, valenceE: 2, valence: 2, shells: [2, 8, 2], noble: "Ne" },
  Cl: { name: "Chlorine", chi: 3.16, metal: false, valenceE: 7, valence: 1, shells: [2, 8, 7], noble: "Ar" },
  K: { name: "Potassium", chi: 0.82, metal: true, valenceE: 1, valence: 1, shells: [2, 8, 8, 1], noble: "Ar" },
  Ca: { name: "Calcium", chi: 1.0, metal: true, valenceE: 2, valence: 2, shells: [2, 8, 8, 2], noble: "Ar" },
  Al: { name: "Aluminium", chi: 1.61, metal: true, valenceE: 3, valence: 3, shells: [2, 8, 3], noble: "Ne" }, // only on the bench of job 1, not in SYMBOLS
};
export const SYMBOLS = ["H", "C", "N", "O", "F", "Na", "Mg", "Cl", "K", "Ca"];

export const THRESHOLDS = { polar: 0.4, ionic: 1.7 };
// Codes used in events: 0 non-polar covalent, 1 polar covalent, 2 ionic.
export const TYPES = ["nonpolar", "polar", "ionic"];
export const TYPE_NAMES = { nonpolar: "Liên kết cộng hóa trị không phân cực", polar: "Liên kết cộng hóa trị phân cực", ionic: "Liên kết ion" };

/** |χA − χB|, rounded to 2 decimals as in the textbook tables (so 3,16 − 2,20 is 0,96, not 0,9600000000000002). */
export const deltaChi = (a, b) => Math.round(Math.abs(ELEMENTS[a].chi - ELEMENTS[b].chi) * 100) / 100;

/** Bond type from Δχ alone, by the textbook thresholds. */
export const classify = d => (d < THRESHOLDS.polar ? "nonpolar" : d < THRESHOLDS.ionic ? "polar" : "ionic");

// The compounds this sim draws, one per supported pair, with their names.
export const COMPOUNDS = [
  ["H2", "Hydrogen"], ["N2", "Nitrogen"], ["O2", "Oxygen"], ["F2", "Fluorine"], ["Cl2", "Chlorine"],
  ["CH4", "Methane"], ["NH3", "Ammonia"], ["H2O", "Nước"], ["HF", "Hydrogen fluoride"], ["HCl", "Hydrogen chloride"],
  ["CO2", "Carbon dioxide"], ["CF4", "Carbon tetrafluoride"], ["CCl4", "Carbon tetrachloride"],
  ["NF3", "Nitrogen trifluoride"], ["NCl3", "Nitrogen trichloride"], ["OF2", "Oxygen difluoride"], ["Cl2O", "Dichlorine oxide"], ["ClF", "Chlorine monofluoride"],
  ["NaF", "Sodium fluoride"], ["NaCl", "Sodium chloride"], ["Na2O", "Sodium oxide"],
  ["MgF2", "Magnesium fluoride"], ["MgCl2", "Magnesium chloride"], ["MgO", "Magnesium oxide"],
  ["KF", "Potassium fluoride"], ["KCl", "Potassium chloride"], ["K2O", "Potassium oxide"],
  ["CaF2", "Calcium fluoride"], ["CaCl2", "Calcium chloride"], ["CaO", "Calcium oxide"],
].map(([id, name]) => ({ id, name }));

// HF: Δχ = 1,78 reaches the ionic threshold, yet H–F is a polar covalent bond (the thresholds are only a guide).
export const EXCEPTIONS = { HF: "polar" };

/**
 * Why a pair is not drawn, or null when it is supported.
 * "metallic": two metals; "hydride": metal + H; "other": a pair without a simple compound that obeys the octet rule here.
 */
export function unsupported(a, b) {
  const A = ELEMENTS[a];
  const B = ELEMENTS[b];
  if (!A || !B) return "unknown";
  if (A.metal && B.metal) return "metallic";
  if (A.metal || B.metal) {
    const other = A.metal ? b : a;
    if (other === "H") return "hydride";
    return ["F", "Cl", "O"].includes(other) ? null : "other";
  }
  if (a === b) return ["H", "N", "O", "F", "Cl"].includes(a) ? null : "other";
  const pair = [a, b].sort().join("-");
  return ["C-N", "N-O"].includes(pair) ? "other" : null;
}

const gcd = (x, y) => (y ? gcd(y, x % y) : x);

/**
 * Formula from valences (hóa trị) by the cross rule: AxBy with x·a = y·b.
 * Order: metal first; otherwise the less electronegative element first, except that C and N are
 * written before H (CH4, NH3). Returns { id, parts: [[symbol, count], …] } or null for an unsupported pair.
 */
export function formulaOf(a, b) {
  if (unsupported(a, b)) return null;
  if (a === b) return { id: `${a}2`, parts: [[a, 2]] };
  let [p, q] = [a, b];
  const A = ELEMENTS[a];
  const B = ELEMENTS[b];
  const firstIsA = A.metal || (!B.metal && (b === "H" ? ["C", "N"].includes(a) : a === "H" ? !["C", "N"].includes(b) : A.chi < B.chi));
  if (!firstIsA) [p, q] = [b, a];
  const vp = ELEMENTS[p].valence;
  const vq = ELEMENTS[q].valence;
  const g = gcd(vp, vq);
  const parts = [[p, vq / g], [q, vp / g]];
  return { id: parts.map(([s, n]) => (n > 1 ? s + n : s)).join(""), parts };
}

/**
 * The bond for a pair: { a, b, deltaChi, rule, type, exception, formula, compound, reason }.
 * `rule` is the type by Δχ; `type` is the bond the sim draws (differs only for HF).
 */
export function bondFor(a, b) {
  const d = ELEMENTS[a] && ELEMENTS[b] ? deltaChi(a, b) : NaN;
  const rule = Number.isFinite(d) ? classify(d) : null;
  const reason = unsupported(a, b);
  if (reason) return { a, b, deltaChi: d, rule, type: null, exception: false, formula: null, compound: null, reason };
  const formula = formulaOf(a, b);
  const compound = COMPOUNDS.find(c => c.id === formula.id);
  const type = EXCEPTIONS[formula.id] ?? rule;
  return { a, b, deltaChi: d, rule, type, exception: type !== rule, formula, compound, reason: null };
}

/**
 * Lewis structure of a supported compound.
 * Covalent: { kind: "covalent", atoms: [{ el, lone, around }], bonds: [{ i, j, order }] }; atom 0 is central
 *   when there are more than two atoms. shared = bonding pairs the atom takes part in, lone = its lone pairs,
 *   around = electrons in its outer shell for the octet count (2 per shared pair + 2 per lone pair).
 * Ionic: { kind: "ionic", ions: [{ el, charge, given, around }] } where `given` is how many electrons moved
 *   (lost for a cation, gained for an anion) and `around` is the outer shell after the transfer.
 */
export function structure(bond) {
  const [[p, x], [q, y] = [null, 0]] = bond.formula.parts;
  if (bond.type === "ionic") {
    const ions = [];
    const metal = ELEMENTS[p];
    const anion = ELEMENTS[q];
    for (let k = 0; k < x; k++) ions.push({ el: p, charge: metal.valence, given: metal.valenceE, around: metal.shells.at(-2) });
    for (let k = 0; k < y; k++) ions.push({ el: q, charge: -anion.valence, given: anion.valence, around: anion.valenceE + anion.valence });
    // anions in the middle for AB2, cations in the middle for A2B, so charges alternate
    if (y === 2 && x === 1) ions.splice(1, 0, ions.splice(0, 1)[0]);
    if (x === 2 && y === 1) ions.splice(1, 0, ions.splice(2, 1)[0]);
    return { kind: "ionic", ions };
  }
  let atoms;
  let bonds;
  if (!q) {
    // homonuclear diatomic: bond order = valence
    atoms = [p, p];
    bonds = [{ i: 0, j: 1, order: ELEMENTS[p].valence }];
  } else if (x === 1 && y === 1) {
    atoms = [p, q];
    bonds = [{ i: 0, j: 1, order: Math.min(ELEMENTS[p].valence, ELEMENTS[q].valence) }];
  } else {
    // one central atom (subscript 1), the others terminal; each terminal uses all its valence on its one bond
    const [centre, term, n] = x === 1 ? [p, q, y] : [q, p, x];
    atoms = [centre, ...Array(n).fill(term)];
    bonds = atoms.slice(1).map((_, k) => ({ i: 0, j: k + 1, order: ELEMENTS[term].valence }));
  }
  return {
    kind: "covalent",
    bonds,
    atoms: atoms.map((el, i) => {
      const shared = bonds.reduce((sum, b) => sum + (b.i === i || b.j === i ? b.order : 0), 0);
      const lone = (ELEMENTS[el].valenceE - shared) / 2;
      // electrons around the atom: its lone pairs plus every shared pair it takes part in
      return { el, shared, lone, around: 2 * lone + 2 * shared };
    }),
  };
}

/** Octet (duet for H) check: [{ el, around, target, ok }] for every atom or ion. */
export function octet(st) {
  const list = st.kind === "ionic" ? st.ions : st.atoms;
  return list.map(({ el, around }) => {
    const target = el === "H" ? 2 : 8;
    return { el, around, target, ok: around === target };
  });
}

/** Electron configuration as shells, e.g. "2, 8, 1". */
export const shellText = el => ELEMENTS[el].shells.join(", ");

// ===================================================================================================
// Part 2. The bench. One pearl = one electron of the outermost shell.
// ===================================================================================================
const SUB = "₀₁₂₃₄₅₆₇₈₉";
export const pretty = id => id.replace(/\d/g, d => SUB[d]);
/** Decimal comma, exactly two decimals: electronegativities are printed the way the textbook table prints them. */
export const two = x => x.toFixed(2).replace(".", ",");
/** Charge of an ion as the textbook writes it: +, 2+, −, 2−; "" for a neutral atom. */
export const chargeText = q => (q === 0 ? "" : `${Math.abs(q) > 1 ? Math.abs(q) : ""}${q > 0 ? "+" : "−"}`);
const SUPER = { "+": "⁺", "−": "⁻", 2: "²", 3: "³" };
/** "Mg²⁺", "Cl⁻", "Na". */
export const ionText = (el, q) => el + [...chargeText(q)].map(c => SUPER[c]).join("");
export const target = el => (el === "H" ? 2 : 8);
const EXTRA_NAMES = { Al2O3: "Aluminium oxide" };
export const nameOf = id => COMPOUNDS.find(c => c.id === id)?.name ?? EXTRA_NAMES[id] ?? id;

export const JOBS = {
  give: { no: 1, tab: "Cho hẳn", label: "1. Cho hẳn: liên kết ion" },
  share: { no: 2, tab: "Góp chung", label: "2. Góp chung: liên kết cộng hóa trị" },
  ruler: { no: 3, tab: "Thước Δχ", label: "3. Thước Δχ: cặp chung lệch tới đâu?" },
  salt: { no: 4, tab: "Hạt muối", label: "4. Hạt muối: có phân tử NaCl không?" },
  melt: { no: 5, tab: "Nung chảy", label: "5. Nung chảy: muối hay nước đá?" },
  lamp: { no: 6, tab: "Đèn thử", label: "6. Đèn thử: chất nào dẫn điện?" },
};
export const JOB_IDS = Object.keys(JOBS);

// ---------- job 1: pieces made by handing electrons over ----------
export const GIVE_ORDERS = [
  { id: "NaCl", m: "Na", x: "Cl", right: "give",
    q: "Mỗi viên ngọc là 1 electron lớp ngoài cùng: Na có 1, Cl có 7. Làm sao để cả hai có lớp ngoài cùng đủ 8?",
    options: [["give", "Na đưa 1 cho Cl"], ["back", "Cl đưa 1 cho Na"], ["share", "Góp chung 1 cặp"]] },
  { id: "MgCl2", m: "Mg", x: "Cl", right: "two",
    q: "Mg có 2 electron ngoài cùng, mỗi Cl chỉ còn 1 chỗ trống. Một Mg cần mấy Cl để không ai thừa, không ai thiếu?",
    options: [["one", "1 Cl"], ["two", "2 Cl"], ["three", "3 Cl"]] },
  { id: "Na2O", m: "Na", x: "O", right: "two",
    q: "O còn 2 chỗ trống, mỗi Na chỉ có 1 electron ngoài cùng. Món này sẽ có công thức nào?",
    options: [["one", "NaO"], ["two", "Na₂O"], ["three", "NaO₂"]] },
  { id: "MgO", m: "Mg", x: "O", right: "one",
    q: "Mg có 2 electron ngoài cùng, O còn 2 chỗ trống. Món này sẽ có công thức nào?",
    options: [["one", "MgO"], ["two", "Mg₂O₂"], ["three", "MgO₂"]] },
  { id: "Al2O3", m: "Al", x: "O", right: "three",
    q: "Món khó: Al có 3 electron ngoài cùng, O còn 2 chỗ trống. Cần mấy Al, mấy O để không ai thừa, không ai thiếu?",
    options: [["one", "1 Al, 1 O"], ["two", "3 Al, 2 O"], ["three", "2 Al, 3 O"]] },
];
export const MAX_IONS = 3; // of each kind on the velvet

// ---------- job 2: pieces made by sharing ----------
// c: atom in the middle, p: its partners; max: partners that fit on the velvet (fixed: exactly two atoms, none to add).
export const SHARE_ORDERS = [
  { id: "Cl2", c: "Cl", p: "Cl", max: 1, right: "share",
    q: "Hai nguyên tử Cl, bên nào cũng có 7 electron ngoài cùng. Làm sao để cả hai đủ 8?",
    options: [["give", "Bên này cho bên kia 1"], ["share", "Mỗi bên góp 1 làm chung"], ["none", "Không có cách nào"]],
    end: "Cặp ngọc ở giữa được cả hai bên cùng đếm: bên nào cũng 8. Không ai cho hẳn ai. Đó là liên kết cộng hóa trị." },
  { id: "H2", c: "H", p: "H", max: 1, right: "both",
    q: "Hai H, mỗi bên có 1 electron. Góp chung xong, cặp electron đó tính cho ai?",
    options: [["one", "Chỉ một H được cả 2"], ["half", "Mỗi H được 1"], ["both", "H nào cũng đếm đủ 2"]],
    end: "Cặp chung thuộc về cả hai, nên H nào cũng đếm được 2 electron, giống khí hiếm He. Riêng H chỉ cần 2, không cần 8." },
  { id: "O2", c: "O", p: "O", max: 1, right: "two",
    q: "Hai O, bên nào cũng có 6 electron ngoài cùng, thiếu 2. Cần mấy cặp electron chung?",
    options: [["one", "1 cặp"], ["two", "2 cặp"], ["three", "3 cặp"]],
    end: "Một cặp chung mới được 7 và 7, hai cặp thì cả hai đủ 8: liên kết đôi. “Đôi” là đếm số cặp electron chung." },
  { id: "H2O", c: "O", p: "H", max: 3, right: "two",
    q: "O thiếu 2 electron, mỗi H thiếu 1. Một O liên kết với mấy H?",
    options: [["one", "1 H"], ["two", "2 H"], ["three", "3 H"]],
    end: "O góp chung với mỗi H một cặp: hai liên kết đơn. O đủ 8, mỗi H đủ 2. O còn 2 cặp electron riêng." },
  { id: "N2", c: "N", p: "N", max: 1, right: "three",
    q: "Hai N, bên nào cũng có 5 electron ngoài cùng. Cần mấy cặp electron chung?",
    options: [["one", "1 cặp"], ["two", "2 cặp"], ["three", "3 cặp"]],
    end: "Ba cặp chung thì cả hai mới đủ 8: liên kết ba. Vẫn chỉ có 2 nguyên tử, vậy “ba” là đếm số cặp electron." },
  { id: "HCl", c: "Cl", p: "H", max: 2, right: "two",
    q: "H và Cl góp chung 1 cặp. Lúc đó H đếm được mấy electron quanh mình?",
    options: [["one", "1"], ["two", "2"], ["eight", "8"]],
    end: "H đếm được 2, giống He. Cl đếm được 8, giống Ar. Một cặp chung là vừa đủ cho cả hai." },
  { id: "NH3", c: "N", p: "H", max: 4, right: "three",
    q: "N có 5 electron ngoài cùng, thiếu 3. Một N góp chung được với mấy H?",
    options: [["three", "3 H"], ["four", "4 H"], ["five", "5 H"]],
    end: "N góp chung với 3 H: ba liên kết đơn, N đã đủ 8 và còn 1 cặp electron riêng." },
  { id: "CH4", c: "C", p: "H", max: 4, right: "four",
    q: "C có 4 electron ngoài cùng, thiếu 4. Một C góp chung với mấy H?",
    options: [["two", "2 H"], ["three", "3 H"], ["four", "4 H"]],
    end: "C góp cả 4 electron với 4 H: bốn liên kết đơn. C đủ 8 và không còn cặp electron riêng nào." },
  { id: "CO2", c: "C", p: "O", max: 3, right: "two",
    q: "C thiếu 4 electron, mỗi O thiếu 2. Giữa C và mỗi O có mấy cặp electron chung?",
    options: [["one", "1 cặp"], ["two", "2 cặp"], ["three", "3 cặp"]],
    end: "Giữa C và mỗi O có 2 cặp chung: hai liên kết đôi, O=C=O. Cả ba nguyên tử đều đếm được 8." },
];
export const BOND_NAMES = ["", "liên kết đơn", "liên kết đôi", "liên kết ba"];

// ---------- job 3: the Δχ ruler ----------
export const MEDALS = [["Cl", "Cl"], ["H", "Cl"], ["C", "H"], ["Na", "Cl"], ["O", "H"], ["H", "F"]];
export const OWN = MEDALS.length; // the medal whose two elements the learner chooses
export const RULER_MAX = 3.3;

// ---------- job 4: the grain of salt ----------
export const NEIGHBOURS = 6; // Cl⁻ that touch one Na⁺ in solid NaCl
const NACL = { M: 58.5, density: 2.17, NA: 6.022e23 }; // g/mol, g/cm³, mol⁻¹
export const GRAIN = 0.3; // mm, edge of a small grain of table salt
/** Na⁺ ions (and as many Cl⁻) in a cube of salt with the given edge in mm. */
export const ionsInGrain = edge => (((edge / 10) ** 3 * NACL.density) / NACL.M) * NACL.NA;
/** The same as text with one significant digit: "6·10¹⁷". */
export function grainText(edge = GRAIN) {
  const n = ionsInGrain(edge), e = Math.floor(Math.log10(n));
  return `${Math.round(n / 10 ** e)}·10${[...String(e)].map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]).join("")}`;
}
/** Charge of the ion in row r, column c of a flat layer: + and − alternate both ways. */
export const latticeCharge = (r, c) => ((((r + c) % 2) + 2) % 2 ? -1 : 1);
/** Ions that face each other across the slip plane when the upper part has moved `shift` ions: how many like and unlike pairs. */
export function facing(shift, cols) {
  let like = 0;
  for (let c = 0; c < cols; c++) if (latticeCharge(0, c - shift) === latticeCharge(1, c)) like++;
  return { like, unlike: cols - like };
}

// ---------- job 5: heating ----------
export const HEAT = { min: -20, max: 900, ice: 0, boil: 100, salt: 801 }; // °C, at atmospheric pressure
export const WATERS = 12; // molecules drawn in the magnifier
/** What the water dish holds at a temperature it has settled at. */
export const waterPhase = s => (s.ice < 1 ? "ice" : s.temp >= HEAT.boil ? "steam" : "water");
export const saltPhase = s => (s.salt < 1 ? "solid" : "melt");
/** Bonds inside the drawn water molecules: melting and boiling do not change this number. */
export const waterBonds = () => ({ molecules: WATERS, OH: WATERS * structure(bondFor("O", "H")).bonds.length });
/**
 * The temperature follows the lever. A dish melts at its melting point and freezes there again on the way down; meanwhile
 * the thermometer waits. `ice` and `salt` are the melted shares (0 … 1). dt in seconds.
 */
export function warm(s, dt) {
  const gap = s.lever - s.temp, rate = s.temp < 16 && s.temp > -8 ? 14 : s.temp < 100 ? 22 : 190; // °C per second: slow where the ice melts
  let next = s.temp + Math.sign(gap) * Math.min(Math.abs(gap), rate * dt);
  for (const key of ["ice", "salt"]) {
    const at = HEAT[key];
    if ((gap > 0 && s.temp <= at && next >= at && s[key] < 1) || (gap < 0 && s.temp >= at && next <= at && s[key] > 0)) next = at;
  }
  s.temp = next;
  for (const key of ["ice", "salt"]) s[key] = Math.min(1, Math.max(0, s[key] + ((s.temp > HEAT[key] || (s.temp === HEAT[key] && gap >= 0) ? dt : -dt) / 1.4)));
  if (s.salt >= 1) s.seen = 2; else if (s.ice >= 1) s.seen = Math.max(1, s.seen);
}

// ---------- job 6: what conducts ----------
// charged: are there ions; free: can the particles move about. A liquid or solution conducts when it has ions that move.
export const SAMPLES = [
  { id: "salt", tab: "muối rắn", name: "Muối ăn rắn, khô", charged: true, free: false, ask: "Muối ăn rắn, khô: bên trong toàn là ion Na⁺ và Cl⁻. Đóng mạch thì đèn sáng hay tối?",
    why: "Đèn tối. Có ion nhưng ion nào cũng bị giữ chặt tại chỗ, không đi đâu được nên không dẫn điện." },
  { id: "melt", tab: "muối chảy", name: "Muối ăn nóng chảy", charged: true, free: true, ask: "Vẫn là muối ăn, nhưng đã đun nóng chảy thành chất lỏng. Đèn sáng hay tối?",
    why: "Đèn sáng! Tinh thể đã chảy, ion rời chỗ: Na⁺ chạy về cực âm, Cl⁻ chạy về cực dương." },
  { id: "brine", tab: "nước muối", name: "Dung dịch muối ăn", charged: true, free: true, ask: "Muối ăn hòa tan trong nước. Đèn sáng hay tối?",
    why: "Đèn sáng! Trong nước, Na⁺ và Cl⁻ tách rời nhau và chạy được. Có ion chạy là có dòng điện." },
  { id: "sugar", tab: "nước đường", name: "Dung dịch đường", charged: false, free: true, ask: "Đường hòa tan trong nước, trong veo như nước muối. Đèn sáng hay tối?",
    why: "Đèn tối. Đường tan ra thành từng phân tử nguyên vẹn, không mang điện: hạt có chạy nhưng không có ion." },
  { id: "hcl", tab: "nước HCl", name: "Dung dịch HCl", charged: true, free: true, ask: "Khí HCl gồm các phân tử cộng hóa trị. Cho khí này tan vào nước rồi đo: đèn sáng hay tối?",
    why: "Đèn sáng! HCl là phân tử, nhưng gặp nước thì tách thành ion H⁺ (bám vào phân tử nước) và Cl⁻." },
];
export const conducts = x => x.charged && x.free;

// ---------- state ----------
export const initialState = () => ({
  job: "give",
  g1: "none", g2: "none", // answers to the questions of the current job
  done: "", // finished jobs as digits: "13"
  made: "", // finished pieces, by id: "NaCl MgCl2 O2"
  // 1: `given` has one character per outer electron of every metal atom: "-" at home, a digit = the non-metal atom that has it
  give: "NaCl", nM: 1, nX: 1, given: "-",
  // 2: `pairs` has one digit per partner atom: how many pairs it shares with the atom in the middle
  share: "Cl2", pairs: "0",
  // 3: `hung` has one character per medal: "-" or the box the learner chose (0, 1, 2)
  medal: 0, hung: "-------", a: "Na", b: "Cl",
  // 4
  slots: "000000", split: false,
  // 5
  lever: HEAT.min, temp: HEAT.min, ice: 0, salt: 0, seen: 0, // seen: 1 the ice has melted once, 2 the salt too
  // 6: `lamp` has one character per sample: "-" not tested, else the guess (1 lights, 0 stays dark)
  cup: -1, lamp: "-----",
});

const KEEP = ["done", "made", "give", "share", "a", "b"];
/** Start a job afresh. Finished jobs and pieces stay, and so do the chosen order and the chosen pair. */
export function startJob(s, id) {
  const base = initialState();
  for (const key of Object.keys(base)) if (!KEEP.includes(key)) s[key] = base[key];
  s.job = JOB_IDS.includes(id) ? id : "give";
  s.given = blank(s, 1);
  s._note = null;
}
export const giveOrder = s => GIVE_ORDERS.find(o => o.id === s.give) ?? GIVE_ORDERS[0];
export const shareOrder = s => SHARE_ORDERS.find(o => o.id === s.share) ?? SHARE_ORDERS[0];
const vE = el => ELEMENTS[el].valenceE;
const blank = (s, n) => "-".repeat(n * vE(giveOrder(s).m));

// ---------- job 1 ----------
/** Everything about the velvet of job 1. `outer` is what a pupil counts in the outermost shell that is left. */
export function giveTable(s) {
  const o = giveOrder(s), v = vE(o.m);
  const metals = Array.from({ length: s.nM }, (_, i) => {
    const to = [...s.given.slice(i * v, i * v + v)];
    const left = to.filter(c => c === "-").length;
    return { el: o.m, to, left, lost: v - left, charge: v - left, outer: left || ELEMENTS[o.m].shells.at(-2) };
  });
  const nons = Array.from({ length: s.nX }, (_, j) => {
    const got = [...s.given].filter(c => c === String(j)).length;
    return { el: o.x, own: vE(o.x), got, charge: -got, outer: vE(o.x) + got, lack: 8 - vE(o.x) - got };
  });
  const spare = metals.reduce((n, a) => n + a.left, 0), lack = nons.reduce((n, a) => n + a.lack, 0);
  return { o, metals, nons, spare, lack, full: metals.filter(a => !a.left).length + nons.filter(a => !a.lack).length, complete: spare === 0 && lack === 0,
    electrons: spare + nons.reduce((n, a) => n + a.outer, 0), charge: [...metals, ...nons].reduce((n, a) => n + a.charge, 0) };
}
/** Metal atom i hands one electron to non-metal atom j. */
export function give(s, i, j) {
  const t = giveTable(s), m = t.metals[i], x = t.nons[j];
  s._note = null;
  if (s.g1 === "none" || !m || !x || !m.left) return false;
  if (!x.lack) { s._note = { kind: "full", el: x.el }; return false; }
  const at = i * m.to.length + m.to.indexOf("-");
  s.given = s.given.slice(0, at) + j + s.given.slice(at + 1);
  return true;
}
/** Metal atom i takes back one electron that non-metal atom j had received. */
export function takeBack(s, i, j) {
  const t = giveTable(s), m = t.metals[i];
  s._note = null;
  if (!m || !t.nons[j] || !m.to.includes(String(j))) return false;
  const at = i * m.to.length + m.to.lastIndexOf(String(j));
  s.given = `${s.given.slice(0, at)}-${s.given.slice(at + 1)}`;
  return true;
}
/** A received electron goes on from non-metal atom j to non-metal atom k. */
export function passOn(s, j, k) {
  const t = giveTable(s);
  s._note = null;
  if (j === k || !t.nons[j]?.got || !t.nons[k]) return false;
  if (!t.nons[k].lack) { s._note = { kind: "full", el: t.o.x }; return false; }
  const at = s.given.lastIndexOf(String(j));
  s.given = s.given.slice(0, at) + k + s.given.slice(at + 1);
  return true;
}
/** Another atom from the tray: kind "m" or "x". */
export function addIon(s, kind) {
  const key = kind === "m" ? "nM" : "nX";
  s._note = null;
  if (s.g1 === "none") return false;
  if (s[key] >= MAX_IONS) { s._note = { kind: "room" }; return false; }
  s[key]++;
  if (kind === "m") s.given += blank(s, 1);
  return true;
}
/** Atom i goes back to the tray; electrons return to the atoms they came from. */
export function removeIon(s, kind, i = (kind === "m" ? s.nM : s.nX) - 1) {
  const key = kind === "m" ? "nM" : "nX", v = vE(giveOrder(s).m);
  s._note = null;
  if (s[key] <= 1 || i < 0 || i >= s[key]) return false;
  if (kind === "m") s.given = s.given.slice(0, i * v) + s.given.slice(i * v + v);
  else s.given = [...s.given].map(c => (c === "-" || Number(c) === i ? "-" : String(Number(c) - (Number(c) > i ? 1 : 0)))).join("");
  s[key]--;
  return true;
}
/** Tries that cannot work are shown for a moment with their real electron counts, then undone. Returns the note, or false. */
export function tryShare(s, i, j) {
  const t = giveTable(s), m = t.metals[i], x = t.nons[j];
  s._note = null;
  if (s.g1 === "none" || !m?.left || !x) return false;
  if (!x.lack) { s._note = { kind: "full", el: x.el }; return false; }
  return (s._note = { kind: "share", i, j, el: m.el, to: x.el, m: m.left + 1, x: x.outer + 1 });
}
export function tryBack(s, j, i) {
  const t = giveTable(s), m = t.metals[i], x = t.nons[j];
  s._note = null;
  if (s.g1 === "none" || !m || !x) return false;
  return (s._note = { kind: "back", i, j, el: x.el, to: m.el, x: x.outer - 1, m: m.left + 1, before: x.outer, had: m.left });
}

// ---------- job 2 ----------
/** Everything about the velvet of job 2. Atom 0 is in the middle. around = own electrons + the shared ones of the partners. */
export function shareTable(s) {
  const o = shareOrder(s), orders = [...s.pairs].map(Number);
  const atom = (el, shared) => {
    const { valence, valenceE } = ELEMENTS[el], single = valence - shared;
    return { el, shared, single, lone: (valenceE - valence) / 2, around: valenceE + shared, target: target(el), full: valenceE + shared === target(el) };
  };
  const total = orders.reduce((n, k) => n + k, 0);
  const atoms = [atom(o.c, total), ...orders.map(k => atom(o.p, k))];
  return { o, orders, atoms, pairs: total, complete: atoms.every(a => a.full), electrons: atoms.reduce((n, a) => n + 2 * a.lone + a.single, 0) + 2 * total };
}
/** The middle atom and partner k each put in one single electron: one shared pair. */
export function share(s, k) {
  const t = shareTable(s), [c, p] = [t.atoms[0], t.atoms[k + 1]];
  s._note = null;
  if (s.g1 === "none" || !p) return false;
  if (!c.single || !p.single) { s._note = { kind: "none", el: c.single ? p.el : c.el, same: c.el === p.el }; return false; }
  s.pairs = s.pairs.slice(0, k) + (t.orders[k] + 1) + s.pairs.slice(k + 1);
  return true;
}
export function unshare(s, k) {
  const n = Number(s.pairs[k]);
  s._note = null;
  if (!n) return false;
  s.pairs = s.pairs.slice(0, k) + (n - 1) + s.pairs.slice(k + 1);
  return true;
}
export function addPartner(s) {
  s._note = null;
  if (s.g1 === "none") return false;
  if (s.pairs.length >= shareOrder(s).max) { s._note = { kind: shareOrder(s).max === 1 ? "two" : "room" }; return false; }
  s.pairs += "0";
  return true;
}
export function removePartner(s, k = s.pairs.length - 1) {
  s._note = null;
  if (s.pairs.length <= 1 || k < 0 || k >= s.pairs.length) return false;
  s.pairs = s.pairs.slice(0, k) + s.pairs.slice(k + 1);
  return true;
}
/** Handing one electron over for good, between the middle atom and partner k; dir 1: the partner gives, -1: the middle atom gives. */
export function tryGive(s, k, dir) {
  const t = shareTable(s), p = t.atoms[k + 1];
  s._note = null;
  if (s.g1 === "none" || !p) return false;
  const [from, to] = dir > 0 ? [p, t.atoms[0]] : [t.atoms[0], p];
  if (!from.single) { s._note = { kind: "none", el: from.el, same: from.el === to.el }; return false; }
  if (!to.single) { s._note = { kind: "full", el: to.el }; return false; }
  return (s._note = { kind: "gift", k, dir, el: from.el, to: to.el, from: from.around - 1, got: to.around + 1, goal: target(from.el) });
}

/** What the finished piece of the current job is, or null: { id, count, type }. */
export function piece(s) {
  if (s.job === "give") {
    const t = giveTable(s);
    if (!t.complete) return null;
    const f = formulaOf(t.o.m, t.o.x), times = s.nM / f.parts[0][1];
    return { id: f.id, parts: f.parts, times, type: bondFor(t.o.m, t.o.x).type };
  }
  if (s.job === "share") {
    const t = shareTable(s);
    if (!t.complete) return null;
    const f = formulaOf(t.o.c, t.o.p);
    return { id: f.id, parts: f.parts, times: 1, type: bondFor(t.o.c, t.o.p).type };
  }
  return null;
}
const madeList = s => s.made.split(" ").filter(Boolean);
export const isMade = (s, id) => madeList(s).includes(id);
/** Note a finished piece. Returns true the first time. */
export function markMade(s, id) {
  if (isMade(s, id)) return false;
  s.made = [...madeList(s), id].join(" ");
  return true;
}
const listOf = job => (job === "give" ? GIVE_ORDERS : SHARE_ORDERS);
export const madeIn = (s, job) => listOf(job).filter(o => isMade(s, o.id)).length;
export const PIECES_NEEDED = 2; // different pieces that finish job 1 or job 2
/** The next order that has not been made yet, else simply the next one. */
export function nextOrder(s, job = s.job) {
  const list = listOf(job), i = list.findIndex(o => o.id === s[job]);
  for (let k = 1; k <= list.length; k++) { const o = list[(i + k) % list.length]; if (!isMade(s, o.id)) return o.id; }
  return list[(i + 1) % list.length].id;
}

// ---------- job 3 ----------
export const medalOf = (s, i = s.medal) => MEDALS[i] ?? [s.a, s.b];
export const hungAs = (s, i = s.medal) => (s.hung[i] === "-" ? null : Number(s.hung[i]));
/** Hang medal i in box 0, 1 or 2. Returns null when nothing happens, else { bond, choice, right }. */
export function hang(s, i, choice) {
  s._note = null;
  if (!(i >= 0 && i <= OWN) || hungAs(s, i) !== null || ![0, 1, 2].includes(choice)) return null;
  s.medal = i;
  const bond = bondFor(...medalOf(s, i));
  if (bond.reason) { s._note = { kind: bond.reason }; return null; }
  s.hung = s.hung.slice(0, i) + choice + s.hung.slice(i + 1);
  return { bond, choice, right: hangRight(bond, choice) };
}
/** For HF both answers are fair: the ruler says ionic, the substance is made of molecules. */
export const hangRight = (bond, choice) => TYPES[choice] === bond.type || TYPES[choice] === bond.rule;
export const hungCount = s => [...s.hung].slice(0, OWN).filter(c => c !== "-").length;
/** Choose an element for the medal of one's own; it comes off its hook. */
export function setOwn(s, side, el) {
  if (!SYMBOLS.includes(el)) return false;
  s[side] = el;
  s.hung = `${s.hung.slice(0, OWN)}-`;
  s.medal = OWN;
  s._note = null;
  return true;
}
/** Where the shared pair is drawn between the two atoms, -1 … 1 (sign: towards the first or the second element). Illustrative. */
export function pairShift(a, b) {
  const bond = bondFor(a, b), d = ELEMENTS[b].chi - ELEMENTS[a].chi;
  if (bond.type === "ionic") return Math.sign(d);
  return Math.sign(d) * Math.min(0.62, 0.62 * (Math.abs(d) / 1.78));
}
/** "Δχ = |2,20 − 3,16| = 0,96". */
export const deltaText = (a, b) => `Δχ = |${two(ELEMENTS[a].chi)} − ${two(ELEMENTS[b].chi)}| = ${two(deltaChi(a, b))}`;

// ---------- job 4 ----------
export const placed = s => [...s.slots].filter(c => c === "1").length;
/** Put an ion in one of the six places around the Na⁺ in the middle. */
export function putIon(s, ion, k) {
  s._note = null;
  if (s.g1 === "none" || !(k >= 0 && k < NEIGHBOURS) || s.slots[k] === "1") return false;
  if (ion !== "Cl") { s._note = { kind: "repel" }; return false; }
  s.slots = `${s.slots.slice(0, k)}1${s.slots.slice(k + 1)}`;
  return true;
}
export function hitGrain(s) {
  if (s.g2 === "none" || placed(s) < NEIGHBOURS || s.split) return false;
  return (s.split = true);
}

// ---------- job 6 ----------
export const sampleOf = s => SAMPLES[s.cup] ?? null;
export const tested = (s, i = s.cup) => (i >= 0 && s.lamp[i] !== "-" ? Number(s.lamp[i]) : null);
export function takeCup(s, i) {
  if (!SAMPLES[i] || i === s.cup) return false;
  s.cup = i;
  return true;
}
/** Close the switch with a guess. Returns { sample, on, right } or null. */
export function testLamp(s, guess) {
  const x = sampleOf(s);
  if (!x || tested(s) !== null) return null;
  s.lamp = s.lamp.slice(0, s.cup) + (guess ? 1 : 0) + s.lamp.slice(s.cup + 1);
  return { sample: x, on: conducts(x), right: conducts(x) === !!guess };
}
export const testedCount = s => [...s.lamp].filter(c => c !== "-").length;
export const lampScore = s => [...s.lamp].filter((c, i) => c !== "-" && (c === "1") === conducts(SAMPLES[i])).length;

// ---------- questions ----------
const LAMP_OPTIONS = [["1", "Đèn sáng"], ["0", "Đèn tối"]];
const opts = list => list.map(([value, label]) => ({ value, label }));
/** The open question: { n, text, options } or null. */
export function question(s) {
  switch (s.job) {
    case "give": case "share": {
      const o = s.job === "give" ? giveOrder(s) : shareOrder(s);
      return s.g1 === "none" ? { n: 1, text: o.q, options: opts(o.options) } : null;
    }
    case "salt":
      if (s.g1 === "none") return { n: 1, text: "Người ta viết NaCl. Vậy bên trong hạt muối, một Na⁺ nằm sát với mấy Cl⁻?", options: opts([["one", "Chỉ 1 Cl⁻"], ["four", "4 Cl⁻"], ["six", "6 Cl⁻"]]) };
      if (placed(s) === NEIGHBOURS && s.g2 === "none") return { n: 2, text: "Cả 6 Cl⁻ sát Na⁺ như nhau, không Cl⁻ nào là của riêng nó: trong hạt muối không có phân tử NaCl! Gõ búa cho một lớp trượt đi thì hạt muối…", options: opts([["flat", "Dẹt ra"], ["split", "Vỡ ra"], ["same", "Không sao"]]) };
      return null;
    case "melt":
      if (s.g1 === "none") return { n: 1, text: "Một chén nước đá và một chén muối ăn, cùng ở −20 °C. Đun cả hai nóng dần lên. Chén nào chảy trước?", options: opts([["ice", "Nước đá"], ["salt", "Muối ăn"], ["both", "Cùng lúc"]]) };
      if (s.g2 === "none") return { n: 2, text: "Khi nước đá chảy thành nước lỏng, cái gì bị phá vỡ?", options: opts([["OH", "Liên kết O–H"], ["between", "Lực giữa các phân tử"], ["all", "Cả hai"]]) };
      return null;
    case "lamp":
      return sampleOf(s) && tested(s) === null ? { n: s.cup + 1, text: sampleOf(s).ask, options: opts(LAMP_OPTIONS) } : null;
    default: return null;
  }
}
/** Give an answer to the open question. Returns the question or null. */
export function answer(s, value) {
  const q = question(s);
  if (!q || !q.options.some(o => o.value === value)) return null;
  s._note = null;
  if (s.job === "lamp") testLamp(s, value === "1");
  else s[`g${q.n}`] = value;
  return q;
}
/** Predictions that the scene has settled: [{ q, right }]. */
export function revealed(s) {
  const out = [];
  if ((s.job === "give" || s.job === "share") && s.g1 !== "none" && piece(s)) out.push({ q: 1, right: s.g1 === (s.job === "give" ? giveOrder(s) : shareOrder(s)).right });
  if (s.job === "salt") {
    if (s.g1 !== "none" && placed(s) === NEIGHBOURS) out.push({ q: 1, right: s.g1 === "six" });
    if (s.g2 !== "none" && s.split) out.push({ q: 2, right: s.g2 === "split" });
  }
  if (s.job === "melt" && s.g1 !== "none" && s.g2 !== "none" && s.seen >= 1) out.push({ q: 1, right: s.g1 === "ice" }, { q: 2, right: s.g2 === "between" });
  if (s.job === "lamp") SAMPLES.forEach((x, i) => { if (tested(s, i) !== null) out.push({ q: i + 1, right: (tested(s, i) === 1) === conducts(x) }); });
  return out;
}
/** Is the task on the bench finished? */
export function isWon(s) {
  switch (s.job) {
    case "give": case "share": return s.g1 !== "none" && !!piece(s);
    case "ruler": return hungCount(s) === OWN;
    case "salt": return s.split;
    case "melt": return s.g2 !== "none" && s.seen >= 2;
    case "lamp": return testedCount(s) === SAMPLES.length;
  }
  return false;
}
/** Is the whole job finished (jobs 1 and 2 ask for two different pieces)? */
export const jobWon = s => isWon(s) && (s.job === "give" || s.job === "share" ? madeIn(s, s.job) >= PIECES_NEEDED : true);
export function markDone(s) {
  const no = String(JOBS[s.job].no);
  if (!jobWon(s) || s.done.includes(no)) return false;
  s.done = [...s.done, no].sort().join("");
  return true;
}

// ---------- what is said ----------
const say = (text, mood = "") => ({ text, mood });
/** "2 Mg, 3 Cl" style count with the ratio when more than one formula unit lies on the velvet. */
function giveTalk(s) {
  const t = giveTable(s), { o, metals, nons } = t, M = o.m, X = o.x, n = s._note;
  if (n?.kind === "share") return say(`Góp chung thử: ${X} đếm được ${n.x}, còn ${M} chỉ đếm được ${n.m}. ${M} chưa đủ 8 nên cách này không xong. Viên ngọc trở về.`, "warn");
  if (n?.kind === "back") return say(`Đưa ngược thử: ${X} từ ${n.before} còn ${n.x}, thiếu thêm. ${M} ${n.had ? `đang dư ${n.had} thành dư ${n.m}` : "đã đủ lại thành dư 1"}. Đi ngược đường rồi, viên ngọc trở về.`, "warn");
  if (n?.kind === "metal") return say(`${M} kia cũng đang dư electron, không có chỗ trống phù hợp. Tìm một ${X} còn thiếu.`, "warn");
  if (t.complete) {
    const f = formulaOf(M, X).parts, times = s.nM / f[0][1];
    if (o.id === "NaCl" && times === 1) return say("Na mất viên ngoài cùng, lộ ra lớp bên trong đã đủ 8. Cl nhận vào cũng đủ 8. Thành ion Na⁺ và Cl⁻, trái dấu nên hút nhau: liên kết ion.", "good");
    const sum = `${s.nM} × (${Math.abs(metals[0].charge)}+) + ${s.nX} × (${Math.abs(nons[0].charge)}−) = 0`;
    if (times > 1) return say(`Vẫn vừa khít: ${s.nM} ${M} và ${s.nX} ${X} là cùng tỉ lệ ${f[0][1]} : ${f[1][1]}, nên công thức vẫn là ${pretty(o.id)}. Điện tích: ${sum}.`, "good");
    return say(`Vừa khít! ${s.nM} ${M} cho ${s.given.length} electron, ${s.nX} ${X} nhận đủ ${s.given.length}. Điện tích cộng lại: ${sum}. Công thức: ${pretty(o.id)}.`, "good");
  }
  if (n?.kind === "full") return say(`${X} này đã đủ 8, không còn chỗ trống. Tìm ${X} khác, hoặc kéo thêm ${X} từ khay.`, "warn");
  if (n?.kind === "room") return say("Tấm nhung chỉ đủ chỗ cho 3 nguyên tử mỗi loại. Kéo bớt nguyên tử thừa về khay.", "warn");
  if (n?.kind === "miss") return say(`Thả vào nguyên tử kia là cho hẳn, thả vào khoảng giữa là góp chung.`, "warn");
  if (!t.lack) return say(`${nons.length > 1 ? `Cả ${nons.length} ${X}` : X} đã đủ 8 mà vẫn còn ${t.spare} electron của ${M} chưa ai nhận. ${s.nX < MAX_IONS ? `Kéo thêm ${X} từ khay vào` : `Kéo bớt ${M} về khay`}.`);
  if (!t.spare) return say(`${M} đã cho hết mà ${X} còn thiếu ${t.lack} electron. ${s.nM < MAX_IONS ? `Kéo thêm ${M} từ khay vào` : `Kéo bớt ${X} về khay`}.`);
  if (s.given.replace(/-/g, "")) return say(`Còn ${t.spare} electron để cho và ${t.lack} chỗ trống. Kéo tiếp đi.`);
  return say(o.id === "NaCl" ? "Thử xem! Kéo một viên ngọc: thả vào nguyên tử kia là cho hẳn, thả vào khoảng giữa là góp chung." : `Kéo từng viên ngọc của ${M} sang chỗ trống của ${X}. Cần thêm nguyên tử thì kéo từ hai khay bên dưới.`);
}
function shareTalk(s) {
  const t = shareTable(s), { o, atoms } = t, n = s._note, C = o.c, P = o.p;
  if (n?.kind === "gift") return say(`Cho hẳn thử: ${n.el === n.to ? "bên cho" : n.el} còn ${n.from}, ${n.el === n.to ? "bên nhận" : n.to} có ${n.got}. ${n.el === n.to ? "Bên cho" : n.el} chưa đủ ${n.goal}. Thả vào khoảng giữa để góp chung.`, "warn");
  if (t.complete) return say(o.end, "good");
  if (n?.kind === "none") return say(`${n.el} đã góp hết electron lẻ của mình rồi, không còn viên nào để góp thêm.`, "warn");
  if (n?.kind === "full") return say(`${n.el} đã đủ ${target(n.el)}, không nhận thêm electron nữa.`, "warn");
  if (n?.kind === "two") return say(`Món này chỉ có hai nguyên tử ${C}. Muốn đủ thì góp thêm cặp chung.`, "warn");
  if (n?.kind === "room") return say("Quanh nguyên tử giữa đã hết chỗ. Kéo bớt nguyên tử thừa về khay.", "warn");
  if (n?.kind === "miss") return say("Thả vào khoảng giữa hai nguyên tử là góp chung 1 cặp, thả hẳn vào nguyên tử kia là cho hẳn.", "warn");
  const mid = atoms[0], idle = atoms.slice(1).filter(a => a.single).length;
  if (!t.pairs) return say(o.id === "Cl2" ? "Thử đi! Kéo một viên ngọc lẻ: thả vào Cl kia là cho hẳn, thả vào khoảng giữa thì mỗi bên góp 1." : `Kéo một viên ngọc lẻ vào khoảng giữa ${C} và ${P}: mỗi bên góp 1 electron thành một cặp chung.`);
  if (mid.full) return say(`${C} đã đủ ${mid.target} rồi. ${idle > 1 ? `Còn ${idle} ${P} chưa` : `Một ${P} chưa`} đủ ${target(P)} và không ai góp chung được nữa: kéo bớt về khay.`);
  if (!idle) return say(`${P} nào cũng đủ ${target(P)}, nhưng ${C} mới có ${mid.around}. Kéo thêm ${P} từ khay vào.`);
  if (o.max === 1) return say(`Có ${t.pairs} cặp chung, mỗi bên đếm được ${mid.around}. Chưa đủ ${mid.target}: góp thêm một cặp nữa.`);
  return say(`${C} đếm được ${mid.around}, cần ${mid.target}. Còn viên ngọc lẻ thì còn góp chung được.`);
}
const RULE_WORDS = { nonpolar: "không phân cực", polar: "phân cực", ionic: "liên kết ion" };
function rulerTalk(s) {
  const [a, b] = medalOf(s), bond = bondFor(a, b), d = bond.deltaChi, more = ELEMENTS[a].chi > ELEMENTS[b].chi ? a : b;
  const why = { metallic: `${a} và ${b} đều là kim loại, chúng gắn với nhau bằng liên kết kim loại. Thước này không dùng ở đây. Đổi nguyên tố khác nhé.`, hydride: "Hợp chất của kim loại với hydrogen không theo đúng thước này, sim không xét. Đổi nguyên tố khác nhé.", other: "Hai nguyên tố này không tạo chất đơn giản nào có đủ 8 electron như trong bài, sim không xét. Đổi nguyên tố khác nhé." }[s._note?.kind];
  if (why) return say(why, "warn");
  if (hungAs(s) === null) {
    if (!hungCount(s) && s.hung[OWN] === "-") return say("Độ âm điện χ cho biết nguyên tử hút electron liên kết mạnh tới đâu. Tính hiệu Δχ của từng món rồi kéo món đó vào hộp em đoán.");
    return say(s.medal === OWN ? `Món tự chọn: ${a} với ${b}. Đoán xem thuộc hộp nào?` : `Món ${a}–${b}: lấy χ lớn trừ χ nhỏ, rồi kéo vào hộp em đoán.`);
  }
  if (bond.exception) return say(`Thước chỉ ${two(d)}, rơi vào vùng ion. Nhưng HF là chất gồm các phân tử: H và F vẫn góp chung một cặp, lệch nhiều về F. Thước chỉ gần đúng!`, "warn");
  if (bond.type === "ionic") return say(`Δχ = ${two(d)}, từ 1,7 trở lên: coi như electron sang hẳn ${more}. Đó là liên kết ion.`, "good");
  if (bond.type === "polar") return say(`Δχ = ${two(d)}, nằm từ 0,4 tới dưới 1,7: vẫn góp chung, nhưng cặp chung lệch về ${more}. Cộng hóa trị phân cực.`, "good");
  if (d === 0) return say(`Δχ = 0: hai bên hút như nhau, cặp chung nằm chính giữa. Cộng hóa trị không phân cực.`, "good");
  return say(`Δχ = ${two(d)}, nhỏ hơn 0,4: cặp chung chỉ lệch rất ít về ${more}, coi như không phân cực.`, "good");
}
export const typeWords = type => RULE_WORDS[type];
function saltTalk(s) {
  const k = placed(s);
  if (s.split) return say("Lớp trên trượt đi một ion: + gặp +, − gặp −, đẩy nhau nên tách ra theo mặt phẳng. Vì thế muối cứng mà giòn.", "good");
  if (k === NEIGHBOURS) return say("Kéo búa gõ vào hạt muối.");
  if (s._note?.kind === "repel") return say("Na⁺ đặt cạnh Na⁺: cùng dấu nên đẩy nhau, bật ra ngay. Thử loại ion kia.", "warn");
  if (s._note?.kind === "miss") return say("Thả ion vào một chỗ trống có viền nét đứt quanh Na⁺.", "warn");
  if (!k) return say("Ở giữa là một Na⁺. Kéo ion trong hai bát vào các chỗ trống sát quanh nó: trái, phải, trên, dưới, trước, sau.");
  return say(`Cl⁻ bị hút vào ngay. Đã có ${k} Cl⁻ sát quanh Na⁺, Na⁺ vẫn còn chỗ. Đặt tiếp.`);
}
function meltTalk(s) {
  if (s.salt >= 1) return say("801 °C muối mới chảy! Trong muối, ion trái dấu hút nhau rất mạnh ở mọi phía. Giữa các phân tử nước chỉ có lực hút yếu hơn nhiều.", "good");
  if (s.seen === 2) return say(s.ice < 1 ? "Lạnh đi thì muối rồi tới nước lần lượt rắn lại, đúng ở nhiệt độ mà chúng đã chảy." : "Nguội xuống tới 801 °C là các ion lại xếp vào hàng: muối rắn trở lại.");
  if (s.ice < 1 && s.seen) return say("Xuống tới 0 °C, các phân tử H₂O lại xếp vào hàng: nước đông thành đá. Đun lên lại để xem muối.");
  if (s.ice >= 1 && s.temp >= HEAT.boil) return say("Đá chảy ở 0 °C, nước sôi ở 100 °C mà H₂O vẫn là H₂O: liên kết O–H chưa hề đứt. Muối vẫn rắn. Đun tiếp!", "good");
  if (s.ice >= 1) return say("Đá chảy ở 0 °C. Các phân tử H₂O rời chỗ, trượt qua nhau, nhưng phân tử nào cũng còn đủ 2 H gắn với O. Đun tiếp xem muối.", "good");
  if (s.lever > s.temp) return say("Nhiệt độ đang tăng. Nhìn hai kính lúp: hạt nào rời chỗ trước?");
  if (s.lever > HEAT.min) return say(`Ở ${`${Math.round(s.temp)}`.replace("-", "−")} °C chưa có gì chảy. Kéo tay nắm lên cao hơn.`);
  return say("Kéo tay nắm đỏ trên nhiệt kế lên để đun. Nhìn kĩ hai kính lúp.");
}
function lampTalk(s) {
  const x = sampleOf(s), left = SAMPLES.length - testedCount(s);
  if (!x) return say("Kéo từng cốc lên giá đo. Đoán đèn sáng hay tối rồi mới đóng mạch.");
  if (tested(s) !== null) return say(`${x.why}${left ? "" : " Vậy muốn dẫn điện phải có ion, và ion phải chạy được."}`, conducts(x) ? "good" : "");
  return say(x.ask);
}
const TALKS = { give: giveTalk, share: shareTalk, ruler: rulerTalk, salt: saltTalk, melt: meltTalk, lamp: lampTalk };
/** { text, mood } of the speech bubble. An open question comes first. */
export function talk(s) {
  const q = question(s);
  return q ? say(q.text, "ask") : TALKS[s.job](s);
}
/** Did the learner's guesses hold, for what is on the bench now? null while nothing is settled, else { right, of }. */
export function verdict(s) {
  const one = ok => ({ right: ok ? 1 : 0, of: 1 });
  if (s.job === "ruler") return hungAs(s) === null ? null : one(hangRight(bondFor(...medalOf(s)), hungAs(s)));
  if (s.job === "lamp") return tested(s) === null ? null : one((tested(s) === 1) === conducts(sampleOf(s)));
  const r = revealed(s);
  if (!r.length) return null;
  return s.job === "melt" ? { right: r.filter(x => x.right).length, of: r.length } : one(r.at(-1).right);
}

/** Buttons of the speech bubble when no question is open. */
export function actions(s) {
  const last = s.job === JOB_IDS.at(-1), next = { id: "next", label: last ? "Về việc đầu" : "Việc tiếp theo" };
  if (s.job === "give" || s.job === "share") {
    if (!isWon(s)) return [];
    const more = { id: "order", label: `Món nữa: ${madeIn(s, s.job) < listOf(s.job).length ? orderLabel(s, nextOrder(s)) : "làm lại"}` };
    return jobWon(s) ? [more, next] : [more];
  }
  if (!isWon(s)) {
    if (s.job === "ruler" && hungAs(s) !== null) return [{ id: "medal", label: "Món tiếp theo" }];
    if (s.job === "lamp" && tested(s) !== null) return [{ id: `cup-${[...s.lamp].indexOf("-")}`, label: "Cốc tiếp theo" }];
    return [];
  }
  if (s.job === "ruler") return s.medal === OWN && hungAs(s) === null ? [next] : [{ id: "own", label: s.medal === OWN ? "Xếp lại cặp này" : "Tự chọn cặp" }, next];
  return [next, { id: "again", label: "Làm lại" }];
}
export function orderLabel(s, id, job = s.job) {
  const o = listOf(job).find(x => x.id === id);
  if (job === "give") return `${o.m} với ${o.x}`;
  return o.c === o.p ? `${o.c} với ${o.c}` : `${o.c} với ${o.p}`;
}

export function footnote(s, small) {
  const T = {
    give: ["Nguyên tử không “muốn” gì cả: đủ 8 là cách nói cho trạng thái năng lượng thấp, bền hơn. Mô hình lớp vỏ, không theo tỉ lệ; quy tắc octet có ngoại lệ.", "Nguyên tử không “muốn” gì: đủ 8 là năng lượng thấp, bền. Hình không theo tỉ lệ."],
    share: ["Electron không phải viên ngọc của riêng ai: chúng giống hệt nhau và luôn chuyển động. Phân tử vẽ phẳng, không đúng góc thật. Quy tắc octet có ngoại lệ.", "Electron giống hệt nhau, không của riêng ai. Vẽ phẳng, không đúng góc thật."],
    ruler: ["Độ âm điện Pauling. Mốc 0,4 và 1,7 chỉ gần đúng, có ngoại lệ. “Phân cực” ở đây là của liên kết; cả phân tử còn tùy hình dạng.", "Mốc 0,4 và 1,7 chỉ gần đúng. Phân cực của liên kết, chưa phải của cả phân tử."],
    salt: ["Hình vẽ thưa và không theo tỉ lệ cho dễ nhìn. Thật ra các ion nằm sát nhau và luôn rung nhẹ tại chỗ.", "Vẽ thưa cho dễ nhìn. Thật ra các ion nằm sát nhau, luôn rung nhẹ."],
    melt: ["Ở áp suất khí quyển. Hạt trong kính lúp phóng to rất nhiều, số hạt chỉ minh họa. Thời gian đun được rút ngắn.", "Áp suất khí quyển. Hạt phóng to rất nhiều, số hạt chỉ minh họa."],
    lamp: ["Kính lúp chỉ minh họa; ion về tới điện cực còn phản ứng ở đó, hình không vẽ. Nước máy có sẵn một ít ion nên khác nước cất.", "Kính lúp chỉ minh họa. Nước máy có sẵn ít ion nên khác nước cất."],
  }[s.job];
  return T[small ? 1 : 0];
}

/** Four readouts for the panel. */
export function facts(s) {
  const p = piece(s), none = "–";
  if (s.job === "give") {
    const t = giveTable(s);
    return { made: p ? pretty(p.id) : "chưa xong", electrons: `${t.electrons}`, charge: t.charge === 0 ? "0" : chargeText(t.charge), type: p ? "ion" : "chưa rõ" };
  }
  if (s.job === "share") {
    const t = shareTable(s);
    return { made: p ? pretty(p.id) : "chưa xong", electrons: `${t.electrons}`, charge: "0", type: p ? "cộng hóa trị" : "chưa rõ" };
  }
  if (s.job === "ruler") {
    const bond = bondFor(...medalOf(s)), known = hungAs(s) !== null;
    return { made: known ? pretty(bond.formula.id) : medalOf(s).join("–"), electrons: none, charge: "0", type: known ? (bond.type === "ionic" ? "ion" : "cộng hóa trị") : "chưa rõ" };
  }
  if (s.job === "lamp") {
    const x = sampleOf(s);
    return { made: x ? x.tab : none, electrons: none, charge: "0", type: x && tested(s) !== null ? (conducts(x) ? "dẫn điện" : "không dẫn điện") : "chưa rõ" };
  }
  return { made: s.job === "salt" ? "NaCl" : "H₂O, NaCl", electrons: none, charge: "0", type: s.job === "salt" ? "ion" : "cộng hóa trị, ion" };
}

// ---------- untrusted state ----------
const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
const real = (v, lo, hi, d) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const chars = (v, rx, d) => (typeof v === "string" && rx.test(v) ? v : d);
/** A saved state comes back through the browser and may be forged: rebuild it so that every rule of the bench holds. */
export function sanitize(incoming) {
  const s = initialState(), q = incoming && typeof incoming === "object" ? incoming : {};
  if (JOB_IDS.includes(q.job)) s.job = q.job;
  s.done = [...new Set(typeof q.done === "string" ? q.done : "")].filter(c => c >= "1" && c <= "6").sort().join("");
  const all = [...GIVE_ORDERS, ...SHARE_ORDERS].map(o => o.id);
  s.made = [...new Set(typeof q.made === "string" ? q.made.slice(0, 400).split(" ") : [])].filter(id => all.includes(id)).join(" ");
  if (GIVE_ORDERS.some(o => o.id === q.give)) s.give = q.give;
  if (SHARE_ORDERS.some(o => o.id === q.share)) s.share = q.share;
  for (const side of ["a", "b"]) if (SYMBOLS.includes(q[side])) s[side] = q[side];
  s.given = blank(s, 1);
  // answers count only for the job they belong to
  const said = (key, n) => { const probe = question({ ...s, [key]: "none" }); if (probe?.n === n && probe.options.some(o => o.value === q[key])) s[key] = q[key]; };
  if (s.job === "give") {
    said("g1", 1);
    if (s.g1 !== "none") {
      s.nM = int(q.nM, 1, MAX_IONS, 1); s.nX = int(q.nX, 1, MAX_IONS, 1);
      s.given = blank(s, s.nM);
      const v = vE(giveOrder(s).m);
      if (typeof q.given === "string") [...q.given.slice(0, s.given.length)].forEach((c, at) => { if (/^[0-2]$/.test(c) && Number(c) < s.nX && giveTable(s).nons[Number(c)].lack > 0) s.given = s.given.slice(0, at) + c + s.given.slice(at + 1); });
      if (s.given.length !== v * s.nM) s.given = blank(s, s.nM);
    }
  } else if (s.job === "share") {
    said("g1", 1);
    if (s.g1 !== "none" && typeof q.pairs === "string") {
      const want = [...q.pairs.slice(0, shareOrder(s).max)].map(c => int(Number(c), 0, 3, 0));
      s.pairs = "0".repeat(Math.max(1, want.length));
      want.forEach((n, k) => { for (let i = 0; i < n; i++) share(s, k); });
      delete s._note;
    }
  } else if (s.job === "ruler") {
    s.medal = int(q.medal, 0, OWN, 0);
    s.hung = [...chars(q.hung, /^[-012]{7}$/, s.hung)].map((c, i) => (c !== "-" && bondFor(...medalOf(s, i)).reason ? "-" : c)).join("");
  } else if (s.job === "salt") {
    said("g1", 1);
    if (s.g1 !== "none") s.slots = chars(q.slots, /^[01]{6}$/, s.slots);
    said("g2", 2);
    s.split = s.g2 !== "none" && placed(s) === NEIGHBOURS && q.split === true;
  } else if (s.job === "melt") {
    said("g1", 1);
    if (s.g1 !== "none") said("g2", 2);
    if (s.g2 !== "none") {
      // the flame is not carried over: a dish caught half-way starts just below its melting point again, so nothing is achieved by loading
      s.temp = real(q.temp, HEAT.min, HEAT.max, HEAT.min);
      s.ice = s.temp > HEAT.ice || (s.temp === HEAT.ice && q.ice === 1) ? 1 : 0;
      s.salt = s.temp > HEAT.salt || (s.temp === HEAT.salt && q.salt === 1) ? 1 : 0;
      if (s.temp === HEAT.ice && !s.ice) s.temp = -10;
      if (s.temp === HEAT.salt && !s.salt) s.temp = 800;
      s.lever = (s.salt ? Math.ceil(s.temp / 10) : Math.floor(s.temp / 10)) * 10;
      s.seen = Math.max(int(q.seen, 0, 2, 0), s.salt ? 2 : s.ice ? 1 : 0);
    }
  } else {
    s.cup = int(q.cup, -1, SAMPLES.length - 1, -1);
    s.lamp = chars(q.lamp, /^[-01]{5}$/, s.lamp);
  }
  // what already lies finished on the bench counts as finished, so that loading a state never announces it as new
  const p = isWon(s) ? piece(s) : null;
  if (p) markMade(s, p.id);
  markDone(s);
  return s;
}
