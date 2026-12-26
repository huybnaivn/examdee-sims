// Balancing chemical equations in an atom workshop.
// The "before" tray holds whole reactant molecules, the "after" tray holds empty moulds of the products.
// Running the reaction takes the molecules apart and puts the very same atoms into the moulds: atoms are
// never made or lost, so whatever does not fit is seen as a left-over atom or an empty place.
//
// Formulas are plain ASCII ("Fe(OH)3"); pretty() adds subscripts for display.
// The coefficient of a substance is simply how many of it lie on its tray, 1…MAX.

export const MAX = 6; // most molecules of one substance a tray holds; every solution below fits
export const KEYS = ["c1", "c2", "c3", "c4"];

// kind: "molecule" = separate molecules; "atom" = written as a single atom (metals, phosphorus);
// "unit" = metal compounds, which do not consist of separate molecules: one formula unit is drawn.
export const SUBSTANCES = {
  H2: { name: "hydrogen", kind: "molecule" },
  O2: { name: "oxygen", kind: "molecule" },
  N2: { name: "nitrogen", kind: "molecule" },
  H2O: { name: "nước", kind: "molecule" },
  NH3: { name: "ammonia", kind: "molecule" },
  CH4: { name: "methane", kind: "molecule" },
  CO: { name: "carbon monoxide", kind: "molecule" },
  CO2: { name: "carbon dioxide", kind: "molecule" },
  HCl: { name: "hydrochloric acid", kind: "molecule" },
  C2H5OH: { name: "ethylic alcohol", kind: "molecule" },
  P2O5: { name: "diphosphorus pentoxide", kind: "molecule" },
  P: { name: "phosphorus", kind: "atom" },
  Fe: { name: "iron (sắt)", kind: "atom" },
  Al: { name: "aluminium (nhôm)", kind: "atom" },
  Zn: { name: "zinc (kẽm)", kind: "atom" },
  Na: { name: "sodium (natri)", kind: "atom" },
  Fe3O4: { name: "iron(II, III) oxide", kind: "unit" },
  Fe2O3: { name: "iron(III) oxide", kind: "unit" },
  "Fe(OH)3": { name: "iron(III) hydroxide", kind: "unit" },
  Al2O3: { name: "aluminium oxide", kind: "unit" },
  AlCl3: { name: "aluminium chloride", kind: "unit" },
  ZnCl2: { name: "zinc chloride", kind: "unit" },
  NaOH: { name: "sodium hydroxide", kind: "unit" },
  KClO3: { name: "potassium chlorate", kind: "unit" },
  KCl: { name: "potassium chloride", kind: "unit" },
};
export const NOUN = { molecule: "phân tử", atom: "nguyên tử", unit: "đơn vị công thức" };

// Easy to hard: ordered by how many molecules the finished equation needs (the sum of the coefficients).
// heat: "t°" is written over the arrow; both: a reversible reaction, written with ⇌.
// tip: the hint for the last element when no single substance settles it.
export const REACTIONS = [
  { id: "h2-o2", left: ["H2", "O2"], right: ["H2O"], solution: [2, 1, 2], title: "Đốt hydrogen", heat: true,
    real: { kind: "pop", text: "Bóng hydrogen gặp lửa: nổ “bụp”, sinh ra hơi nước. Đừng tự thử!" } },
  { id: "zn-hcl", left: ["Zn", "HCl"], right: ["ZnCl2", "H2"], solution: [1, 2, 1, 1], title: "Kẽm trong hydrochloric acid",
    real: { kind: "bubbles", text: "Viên kẽm tan dần, bọt khí hydrogen nổi lên." } },
  { id: "n2-h2", left: ["N2", "H2"], right: ["NH3"], solution: [1, 3, 2], title: "Tổng hợp ammonia", heat: true, both: true,
    real: { kind: "tower", text: "Tháp ammonia: nóng, áp suất cao, có sắt xúc tác. Phản ứng thuận nghịch nên khí chỉ phản ứng một phần." } },
  { id: "ch4-o2", left: ["CH4", "O2"], right: ["CO2", "H2O"], solution: [1, 2, 1, 2], title: "Đốt methane", heat: true,
    real: { kind: "stove", text: "Bếp biogas: methane cháy lửa xanh, tỏa nhiều nhiệt." } },
  { id: "fe-o2", left: ["Fe", "O2"], right: ["Fe3O4"], solution: [3, 2, 1], title: "Đốt sắt trong oxygen", heat: true,
    real: { kind: "wire", text: "Dây sắt nóng đỏ cháy trong bình oxygen, bắn tia sáng." } },
  { id: "feoh3", left: ["Fe(OH)3"], right: ["Fe2O3", "H2O"], solution: [2, 1, 3], title: "Nung iron(III) hydroxide", heat: true,
    real: { kind: "bake", text: "Chất rắn nâu đỏ nung nóng, hơi nước đọng ở miệng ống." } },
  { id: "na-h2o", left: ["Na", "H2O"], right: ["NaOH", "H2"], solution: [2, 2, 2, 1], title: "Natri gặp nước",
    real: { kind: "skitter", text: "Mẩu natri chạy trên mặt nước, NaOH làm phenolphthalein hóa hồng. Đừng tự thử!" } },
  { id: "kclo3", left: ["KClO3"], right: ["KCl", "O2"], solution: [2, 2, 3], title: "Nung potassium chlorate", heat: true,
    real: { kind: "splint", text: "Khí oxygen thoát ra làm que đóm còn tàn đỏ bùng cháy." } },
  { id: "al-o2", left: ["Al", "O2"], right: ["Al2O3"], solution: [4, 3, 2], title: "Đốt bột nhôm", heat: true,
    real: { kind: "powder", text: "Rắc bột nhôm vào lửa đèn cồn: cháy sáng chói. Đừng tự thử!" } },
  { id: "fe2o3-co", left: ["Fe2O3", "CO"], right: ["Fe", "CO2"], solution: [1, 3, 2, 3], title: "Luyện sắt trong lò cao", heat: true,
    tip: "Mỗi CO chỉ lấy thêm 1 O của Fe₂O₃ để thành CO₂: 1 Fe₂O₃ có đủ O cho mấy CO?",
    real: { kind: "furnace", text: "Trong lò cao, CO lấy oxygen của quặng, sắt nóng chảy tuôn ra." } },
  { id: "c2h5oh-o2", left: ["C2H5OH", "O2"], right: ["CO2", "H2O"], solution: [1, 3, 2, 3], title: "Đèn cồn cháy", heat: true,
    real: { kind: "lamp", text: "Đèn cồn: ethylic alcohol cháy, ngọn lửa xanh nhạt." } },
  { id: "p-o2", left: ["P", "O2"], right: ["P2O5"], solution: [4, 5, 2], title: "Đốt phosphorus đỏ", heat: true,
    real: { kind: "smoke", text: "Phosphorus cháy sáng, khói trắng dày đặc là P₂O₅." } },
  { id: "al-hcl", left: ["Al", "HCl"], right: ["AlCl3", "H2"], solution: [2, 6, 2, 3], title: "Nhôm trong hydrochloric acid",
    real: { kind: "fizz", text: "Lá nhôm tan dần, bọt khí hydrogen sủi mạnh." } },
];
export const ALL_SOLVED = 2 ** REACTIONS.length - 1;

export const GUESSES = { none: 0, fit: 1, extra: 2, short: 3 };

export const MISSIONS = {
  none: { label: "Chơi tự do" },
  water: { label: "1. Lắp nước, không thừa oxygen", reaction: "h2-o2", start: [1, 1, 1, 1] },
  biogas: { label: "2. Đốt hết 2 CH₄ rồi rút gọn", reaction: "ch4-o2", start: [2, 1, 1, 1] },
  master: { label: "3. Thợ cả: che bảng đếm", reaction: "al-hcl", start: [1, 1, 1, 1] },
};
export const MISSION_IDS = Object.keys(MISSIONS).filter(id => id !== "none");

export const initialState = () => ({
  reaction: "h2-o2",
  c1: 1, c2: 1, c3: 1, c4: 1, // how many of each substance lie on the trays
  guess: "none", // "fit" | "extra" | "short": what the learner expects of the next run
  ran: false, // the atoms have been moved into the moulds and the result is on show
  hideCount: false, // the learner counts alone: the scales stay covered until the run
  mission: "none",
  missionStep: 0, // biogas: 1 once two CH4 have burnt without a rest
  solved: 0, // one bit per reaction balanced with the smallest whole numbers
  medals: 0, // one bit per mission finished
});

export const reactionById = id => REACTIONS.find(r => r.id === id) ?? REACTIONS[0];
export const species = r => [...r.left, ...r.right];
export const reactionOf = s => reactionById(s.reaction);

const whole = v => (Number.isInteger(v) ? Math.min(MAX, Math.max(1, v)) : 1);
/** The coefficients in use for reaction r, in the order of species(r); always whole numbers 1…MAX. */
export const coefficients = (s, r = reactionOf(s)) => [s.c1, s.c2, s.c3, s.c4].slice(0, species(r).length).map(whole);

const SUB = "₀₁₂₃₄₅₆₇₈₉";
export const pretty = formula => formula.replace(/\d/g, d => SUB[d]);

/** "Fe(OH)3" -> { Fe: 1, O: 3, H: 3 }. Throws on anything that is not a formula. */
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
      for (const [el, n] of Object.entries(group)) add(el, n * Number(m[4] || 1));
    }
  }
  if (!formula || end !== formula.length || stack.length !== 1) throw new Error(`Bad formula: ${formula}`);
  return stack[0];
}

const sideCounts = (formulas, coeffs) => {
  const total = {};
  formulas.forEach((f, i) => {
    for (const [el, n] of Object.entries(parseFormula(f))) total[el] = (total[el] ?? 0) + n * coeffs[i];
  });
  return total;
};

/** Atoms of each element on each side for the given coefficients. */
export const atomCounts = (r, coeffs) => ({
  left: sideCounts(r.left, coeffs),
  right: sideCounts(r.right, coeffs.slice(r.left.length)),
});

/** Elements in order of first appearance. */
export const elements = r => [...new Set(species(r).flatMap(f => Object.keys(parseFormula(f))))];

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
export const gcdAll = coeffs => coeffs.reduce(gcd);

/** "balanced" (smallest whole numbers), "multiple" (balanced but reducible) or "unbalanced". */
export function status(r, coeffs) {
  if (coeffs.length !== species(r).length || !coeffs.every(c => Number.isInteger(c) && c > 0)) return "unbalanced";
  const { left, right } = atomCounts(r, coeffs);
  if (!elements(r).every(el => left[el] === right[el])) return "unbalanced";
  return gcdAll(coeffs) === 1 ? "balanced" : "multiple";
}

// ---------- the picture of one molecule ----------
// Flat, schematic shapes in units of the oxygen radius, in drawing order (back to front). Bond angles
// follow the real ones where they show in a flat picture (water bent, carbon dioxide straight);
// compounds of metals are one formula unit, laid out so that every symbol can be read.
export const RADIUS = { H: 0.8, C: 1, N: 1, O: 1, Cl: 1.15, P: 1.12, Al: 1.15, Zn: 1.2, Fe: 1.2, Na: 1.2, K: 1.3 };
const polar = (el, deg, d, x = 0, y = 0) => [el, x + d * Math.cos((deg * Math.PI) / 180), y + d * Math.sin((deg * Math.PI) / 180)];
const oxide = metal => [["O", 0, 0.45], ["O", -2.75, 0.45], ["O", 2.75, 0.45], [metal, -1.38, -0.4], [metal, 1.38, -0.4]];
const hydroxyl = deg => {
  const o = polar("O", deg, 1.75);
  return [polar("H", deg + 58, 1.4, o[1], o[2]), o];
};
export const SHAPES = {
  H2: [["H", -0.62, 0], ["H", 0.62, 0]],
  O2: [["O", -0.82, 0], ["O", 0.82, 0]],
  N2: [["N", -0.8, 0], ["N", 0.8, 0]],
  H2O: [polar("H", 37.75, 1.42), polar("H", 142.25, 1.42), ["O", 0, 0]],
  NH3: [polar("H", 22, 1.45), polar("H", 158, 1.45), ["N", 0, 0], polar("H", 90, 1.4)],
  CH4: [polar("H", -90, 1.45), polar("H", 20, 1.45), polar("H", 160, 1.45), ["C", 0, 0], polar("H", 90, 1.42)],
  CO: [["O", 0.8, 0], ["C", -0.8, 0]],
  CO2: [["O", -1.6, 0], ["O", 1.6, 0], ["C", 0, 0]],
  HCl: [["H", 1.1, 0], ["Cl", -0.4, 0]],
  C2H5OH: [["H", -2.2, -1.02], ["H", -0.62, -1.68], ["H", 0.68, -1.68], ["O", 1.55, 0.3], ["C", 0, -0.35], ["C", -1.55, 0.2], ["H", 2.72, -0.4], ["H", -2.78, 0.85], ["H", -1.2, 1.52]],
  P2O5: [["O", 0, 0.5], ["O", -1.35, -1.75], ["O", 1.35, -1.75], ["O", -3, 0.4], ["O", 3, 0.4], ["P", -1.48, -0.12], ["P", 1.48, -0.12]],
  P: [["P", 0, 0]],
  Fe: [["Fe", 0, 0]],
  Al: [["Al", 0, 0]],
  Zn: [["Zn", 0, 0]],
  Na: [["Na", 0, 0]],
  Fe3O4: [polar("O", 90, 2.05), polar("O", 210, 2.05), polar("O", 330, 2.05), polar("Fe", 30, 1.8), polar("Fe", 150, 1.8), polar("Fe", 270, 1.8), ["O", 0, 0]],
  Fe2O3: oxide("Fe"),
  "Fe(OH)3": [...hydroxyl(-90), ...hydroxyl(30), ...hydroxyl(150), ["Fe", 0, 0]],
  Al2O3: oxide("Al"),
  AlCl3: [polar("Cl", -90, 1.9), polar("Cl", 30, 1.9), polar("Cl", 150, 1.9), ["Al", 0, 0]],
  ZnCl2: [["Cl", -1.9, 0], ["Cl", 1.9, 0], ["Zn", 0, 0]],
  NaOH: [["H", 1.55, 0], ["O", 0.2, 0], ["Na", -1.65, 0]],
  KClO3: [polar("O", -72, 1.75), polar("O", 72, 1.75), ["O", 1.8, 0], ["Cl", 0, 0], ["K", -2.1, 0]],
  KCl: [["Cl", 1, 0], ["K", -1.05, 0]],
};

// ---------- taking apart and putting together ----------
/**
 * The same atoms, before and after. `atoms` lists every atom of the "before" tray, `slots` every place in
 * the moulds; atoms[k].slot and slots[j].atom point at each other, or are −1 for a left-over atom / an
 * empty place. Moulds are filled one after the other, the products in turn.
 */
export function assemble(r, coeffs) {
  const units = (formulas, first) => {
    const out = [];
    const most = Math.max(...formulas.map((_, i) => coeffs[first + i]));
    for (let unit = 0; unit < most; unit++) {
      formulas.forEach((f, i) => {
        if (unit < coeffs[first + i]) SHAPES[f].forEach(([el], atom) => out.push({ el, sp: first + i, unit, i: atom }));
      });
    }
    return out;
  };
  const atoms = units(r.left, 0).map(a => ({ ...a, slot: -1 }));
  const slots = units(r.right, r.left.length).map(a => ({ ...a, atom: -1 }));
  const queue = {};
  atoms.forEach((a, k) => (queue[a.el] ??= []).push(k));
  slots.forEach((slot, j) => {
    const k = queue[slot.el]?.shift();
    if (k === undefined) return;
    slot.atom = k;
    atoms[k].slot = j;
  });
  const tally = list => list.reduce((sum, { el }) => ({ ...sum, [el]: (sum[el] ?? 0) + 1 }), {});
  return { atoms, slots, extra: tally(atoms.filter(a => a.slot < 0)), missing: tally(slots.filter(q => q.atom < 0)) };
}

const total = counts => Object.values(counts).reduce((a, b) => a + b, 0);
/** What a run gives: numbers of left-over atoms and of empty places. */
export function outcome(r, coeffs) {
  const { extra, missing } = assemble(r, coeffs);
  return { extra: total(extra), missing: total(missing), fits: total(extra) + total(missing) === 0 };
}

export function guessRight(r, coeffs, guess) {
  const o = outcome(r, coeffs);
  return guess === "fit" ? o.fits : guess === "extra" ? o.extra > 0 : guess === "short" ? o.missing > 0 : false;
}

// ---------- words ----------
/** { H: 2, O: 1 } -> "2 H và 1 O" */
export const list = counts => {
  const parts = Object.entries(counts).map(([el, n]) => `${n} ${el}`);
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} và ${parts.at(-1)}`;
};
export const perUnit = (formula, el) => parseFormula(formula)[el] ?? 0;

/**
 * One nudge towards the balance, never the answer. Elements found in the fewest substances come first
 * (the usual advice: leave the one that is everywhere for last).
 */
export function hint(r, coeffs) {
  const { left, right } = atomCounts(r, coeffs);
  const nL = r.left.length;
  const having = (formulas, el) => formulas.filter(f => perUnit(f, el));
  const off = elements(r)
    .filter(el => left[el] !== right[el])
    .sort((a, b) => having(species(r), a).length - having(species(r), b).length);
  if (!off.length) return "";
  // an amount that whole molecules can never reach
  for (const el of off) {
    const [a, b] = [having(r.left, el), having(r.right, el)];
    if (a.length === 1 && right[el] % perUnit(a[0], el)) return `Mỗi ${pretty(a[0])} mang đến ${perUnit(a[0], el)} ${el}, nên số ${el} ở khay Sau phải chia hết cho ${perUnit(a[0], el)}.`;
    if (b.length === 1 && left[el] % perUnit(b[0], el)) return `Mỗi khuôn ${pretty(b[0])} cần ${perUnit(b[0], el)} ${el}, nên số ${el} ở khay Trước phải chia hết cho ${perUnit(b[0], el)}.`;
  }
  const el = off[0];
  const [a, b] = [having(r.left, el), having(r.right, el)];
  // the trays hold MAX of each: beyond that the way out is fewer molecules, not more
  if (left[el] < right[el] && a.length === 1 && right[el] / perUnit(a[0], el) > MAX) return `Khay Sau cần tới ${right[el]} ${el}, ${MAX} ${pretty(a[0])} cũng không đủ: bớt khuôn có ${el}.`;
  if (left[el] > right[el] && b.length === 1 && left[el] / perUnit(b[0], el) > MAX) return `Khay Trước có tới ${left[el]} ${el}, ${MAX} khuôn ${pretty(b[0])} cũng không chứa hết: bớt chất có ${el}.`;
  if (left[el] < right[el] && a.length === 1) return `Khay Sau cần ${right[el]} ${el}, mỗi ${pretty(a[0])} mang đến ${perUnit(a[0], el)} ${el}: cần mấy ${pretty(a[0])}?`;
  if (left[el] > right[el] && b.length === 1) return `Khay Trước có ${left[el]} ${el}, mỗi khuôn ${pretty(b[0])} nhận ${perUnit(b[0], el)} ${el}: cần mấy khuôn ${pretty(b[0])}?`;
  // the element sits in several substances: change the one made of that element alone, it disturbs nothing else
  const pure = f => Object.keys(parseFormula(f)).length === 1;
  const lone = species(r).findIndex(f => pure(f) && perUnit(f, el));
  if (lone < 0) return r.tip;
  const name = pretty(species(r)[lone]);
  const more = lone < nL === left[el] < right[el];
  if (more && coeffs[lone] === MAX) return `Đã đủ ${MAX} ${name} mà vẫn chưa bằng: bớt chất chứa ${el} ở khay bên kia.`;
  return more ? `Thêm ${name}: chất này chỉ có ${el} nên không làm lệch nguyên tố khác.` : `Bớt ${name}: chất này chỉ có ${el} nên không làm lệch nguyên tố khác.`;
}

/** The result of a run in words: { tone: "good" | "warn", text }. */
export function explain(r, coeffs) {
  const { extra, missing } = assemble(r, coeffs);
  if (status(r, coeffs) === "balanced") return { tone: "good", text: `Vừa khít! Không thừa, không thiếu nguyên tử nào, và ${coeffs.join(" : ")} là bộ số nguyên nhỏ nhất.` };
  if (status(r, coeffs) === "multiple") {
    const g = gcdAll(coeffs);
    return { tone: "warn", text: `Vừa khít, nhưng ${coeffs.join(" : ")} là ${g} nhóm giống hệt nhau. Chỉ viết một nhóm thôi: chia mọi hệ số cho ${g}.` };
  }
  const [e, m] = [list(extra), list(missing)];
  const what = e && m ? `Thừa ${e}, lại thiếu ${m}.` : e ? `Thừa ${e}.` : `Thiếu ${m}.`;
  return { tone: "warn", text: `${what} ${hint(r, coeffs)}` };
}

/** "H2O" + "O" -> "H2O2": the formula a learner would make by sticking one more atom on. */
export function altered(formula, el) {
  const m = [...formula.matchAll(/([A-Z][a-z]*)(\d*)/g)].filter(q => q[1] === el).at(-1);
  if (!m || formula.includes("(")) return formula + el;
  return formula.slice(0, m.index) + el + (Number(m[2] || 1) + 1) + formula.slice(m.index + m[0].length);
}
/** Why a left-over atom may not be stuck onto a finished molecule: that would change a subscript. */
export function whyNotAttach(formula, el) {
  const made = altered(formula, el);
  if (made === "H2O2") return "Không được! H₂O gắn thêm O thành H₂O₂, là nước oxy già, chất khác hẳn nước. Chỉ đổi số phân tử, không đổi chỉ số.";
  return `Không được! ${pretty(formula)} gắn thêm ${el} thành ${pretty(made)}, không còn là ${pretty(formula)}. Chỉ đổi số phân tử, không đổi chỉ số.`;
}
/** Why the small number may not be edited, with what it says about this substance. */
export function whyNotSubscript(formula) {
  const { name, kind } = SUBSTANCES[formula];
  const inside = list(parseFormula(formula));
  if (kind === "atom") return `${pretty(formula)} là ${name}, viết bằng một nguyên tử. Muốn nhiều hơn thì tăng hệ số đứng trước.`;
  return `${pretty(formula)} (${name}) luôn gồm ${inside}. Đổi số nhỏ (chỉ số) là thành chất khác. Chỉ đổi hệ số đứng trước.`;
}

// ---------- what the learner changes ----------
/** Put `n` of substance number i on its tray. Returns true when that changed anything. */
export function setCount(s, i, n) {
  if (!Number.isInteger(i) || i < 0 || i >= species(reactionOf(s)).length) return false;
  const next = whole(n);
  if (next === s[KEYS[i]]) return false;
  s[KEYS[i]] = next;
  s.ran = false;
  s.guess = "none"; // a guess belongs to the arrangement it was made for
  return true;
}

export function setReaction(s, id, start = [1, 1, 1, 1]) {
  s.reaction = reactionById(id).id;
  KEYS.forEach((key, i) => (s[key] = start[i]));
  s.ran = false;
  s.guess = "none";
  if (MISSIONS[s.mission]?.reaction !== s.reaction) s.mission = "none";
}

export function startMission(s, id) {
  s.mission = Object.hasOwn(MISSIONS, id) ? id : "none";
  s.missionStep = 0;
  const m = MISSIONS[s.mission];
  if (m.reaction) setReaction(s, m.reaction, m.start);
}

/** The scales are covered: the learner counts the atoms alone until the run shows the result. */
export const covered = s => (s.hideCount || s.mission === "master") && !s.ran;

/**
 * What the arrangement on the trays achieves for the current mission, once it has been run:
 * "done", "step" (biogas: two CH4 burnt, now reduce) or "".
 */
export function missionResult(s) {
  const r = reactionOf(s);
  const c = coefficients(s, r);
  const st = status(r, c);
  if (MISSIONS[s.mission]?.reaction !== r.id) return "";
  if (s.mission === "biogas") {
    if (c[0] === 2 && st === "multiple") return s.missionStep ? "" : "step";
    return s.missionStep === 1 && st === "balanced" ? "done" : "";
  }
  return st === "balanced" ? "done" : "";
}

export const reactionBit = id => 2 ** REACTIONS.findIndex(r => r.id === id);
export const missionBit = id => 2 ** MISSION_IDS.indexOf(id);
export const isSolved = (s, id) => (s.solved & reactionBit(id)) !== 0;
export const hasMedal = (s, id) => (s.medals & missionBit(id)) !== 0;
export const solvedCount = s => REACTIONS.filter(r => isSolved(s, r.id)).length;

/** Host state is untrusted: keep only values the workshop can show. */
export function sanitize(incoming, base = initialState()) {
  const src = incoming && typeof incoming === "object" ? incoming : {};
  const pick = (key, ok) => (ok(src[key]) ? src[key] : base[key]);
  const known = table => v => typeof v === "string" && Object.hasOwn(table, v);
  const bits = max => v => Number.isInteger(v) && v >= 0 && v <= max;
  const bool = v => typeof v === "boolean";
  const out = {
    reaction: pick("reaction", v => typeof v === "string" && REACTIONS.some(r => r.id === v)),
    guess: pick("guess", known(GUESSES)),
    ran: pick("ran", bool),
    hideCount: pick("hideCount", bool),
    mission: pick("mission", known(MISSIONS)),
    missionStep: pick("missionStep", bits(1)),
    solved: pick("solved", bits(ALL_SOLVED)),
    medals: pick("medals", bits(2 ** MISSION_IDS.length - 1)),
  };
  const n = species(reactionById(out.reaction)).length;
  KEYS.forEach((key, i) => (out[key] = i < n ? whole(Number.isFinite(src[key]) ? Math.round(src[key]) : base[key]) : 1));
  if (MISSIONS[out.mission].reaction !== out.reaction) out.mission = "none";
  if (out.mission !== "biogas") out.missionStep = 0;
  return out;
}
