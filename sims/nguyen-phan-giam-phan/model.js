// How a cell shares out its chromosomes: mitosis and meiosis, done by the learner's hand.
//
// One bookkeeping for everything: each of the 4n chromatids that exist after replication is one strand
//   { id, pair, parent, parts }
//     id      pair·4 + parent·2 + k   (k = 0, 1: the two sister chromatids)
//     pair    0 … n − 1, pair 0 is the longest
//     parent  origin of its centromere: 0 = from the mother, 1 = from the father
//     parts   origin (0 / 1) of every segment from the left tip to the right tip; differs only after crossing over
// A chromosome is { c, pair, parent, strands: [1 or 2 strands], pole }: two strands = kép, one = đơn.
// A cell is { layout, chromosomes }. Everything drawn, counted and written is read from such cells.

export const PAIRS = [
  { segs: 8, cen: 3, size: 1, genes: [{ at: 1, name: "A" }, { at: 5, name: "B" }] },
  { segs: 6, cen: 3, size: 0.8, genes: [{ at: 1, name: "D" }] },
  { segs: 5, cen: 1, size: 0.62, genes: [{ at: 3, name: "E" }] },
  { segs: 4, cen: 2, size: 0.48, genes: [{ at: 3, name: "G" }] },
];
export const FROM = ["từ mẹ", "từ bố"];

export const MITOSIS = ["Kì trung gian (trước khi nhân đôi NST)", "Kì trung gian (sau khi nhân đôi NST)", "Kì đầu", "Kì giữa", "Kì sau", "Kì cuối"];
export const MEIOSIS = [
  "Kì trung gian (trước khi nhân đôi NST)", "Kì trung gian (sau khi nhân đôi NST)",
  "Kì đầu I", "Kì giữa I", "Kì sau I", "Kì cuối I", "Kì đầu II", "Kì giữa II", "Kì sau II", "Kì cuối II",
];

const int = (v, lo, hi, or = lo) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : or);
const one = (v, list, or) => (list.includes(v) ? v : or);
const bit = i => 1 << i;
const range = n => Array.from({ length: n }, (_, i) => i);

// ---------- strands, chromosomes, crossing over ----------
export const strandId = (pair, parent, k) => pair * 4 + parent * 2 + k;
const strand = (pair, parent, k) => ({ id: strandId(pair, parent, k), pair, parent, parts: Array(PAIRS[pair].segs).fill(parent) });
/** Letters carried by one strand, e.g. ["A", "b"]: capital = the allele from the mother, small = from the father. */
export const alleles = st => PAIRS[st.pair].genes.map(g => (st.parts[g.at] ? g.name.toLowerCase() : g.name));

/** Cuts allowed on a pair: between two segments, never at the centromere. */
export const cutsOf = pair => range(PAIRS[pair].segs - 1).map(i => i + 1).filter(at => at !== PAIRS[pair].cen);
/** Is segment q beyond the cut, on the side of the tip? */
export const beyond = (pair, at, q) => (at < PAIRS[pair].cen ? q < at : q >= at);

/** The four strands of a pair after the swaps [[i, j, at], …]; i, j = 0 … 3 count the strands of that pair. */
export function crossed(pair, swaps) {
  const four = [strand(pair, 0, 0), strand(pair, 0, 1), strand(pair, 1, 0), strand(pair, 1, 1)];
  for (const [i, j, at] of swaps) {
    const [a, b] = [four[i].parts, four[j].parts];
    four[i].parts = a.map((v, q) => (beyond(pair, at, q) ? b[q] : v));
    four[j].parts = b.map((v, q) => (beyond(pair, at, q) ? a[q] : v));
  }
  return four;
}
/** The crossover used when the learner only switches crossing over on: two inner chromatids, end with gene B. */
export const DEFAULT_SWAP = [1, 2, 5];

/** The replicated set: 2n chromosomes kép. `swaps` act on pair 0. */
export function doubledSet(n, swaps = []) {
  return range(n).flatMap(pair => {
    const four = crossed(pair, pair === 0 ? swaps : []);
    return [0, 1].map(parent => ({ c: pair * 2 + parent, pair, parent, strands: four.slice(parent * 2, parent * 2 + 2), pole: 0 }));
  });
}
export const singleSet = n => doubledSet(n).map(c => ({ ...c, strands: [c.strands[0]] }));
const at = (c, pole) => ({ ...c, pole });
const alone = (c, st, pole) => ({ c: c.c, pair: c.pair, parent: c.parent, strands: [st], pole });
const split = c => c.strands.map((st, k) => alone(c, st, k ? 1 : -1));
const halvesOf = list => [-1, 1].map(p => list.filter(c => c.pole === p).map(c => at(c, 0)));

// ---------- the textbook course of both divisions, used for the photos and as the yardstick in the tests ----------
const nOf = spec => ([4, 6, 8].includes(spec.n2) ? spec.n2 / 2 : 2);
export const phasesOf = spec => (spec.type === "meiosis" ? MEIOSIS : MITOSIS);
export const phaseOf = spec => Math.min(phasesOf(spec).length - 1, Math.max(0, Math.floor(spec.phase) || 0));
export const orientOf = spec => (Math.floor(spec.orient) || 0) & (bit(nOf(spec)) - 1);

/** Cells at a phase of a faultless division. spec = { type, n2, phase, orient, crossing }. */
export function cells(spec) {
  const n = nOf(spec);
  const ph = phaseOf(spec);
  if (ph === 0) return [{ layout: "inter", chromosomes: singleSet(n) }];
  const doubled = doubledSet(n);
  if (ph === 1) return [{ layout: "inter", chromosomes: doubled }];
  if (spec.type !== "meiosis") {
    if (ph === 2) return [{ layout: "pro", chromosomes: doubled }];
    if (ph === 3) return [{ layout: "row", chromosomes: doubled }];
    const apart = doubled.flatMap(split);
    if (ph === 4) return [{ layout: "poles", chromosomes: apart }];
    return halvesOf(apart).map(chromosomes => ({ layout: "end", chromosomes }));
  }
  const set = spec.crossing ? doubledSet(n, [DEFAULT_SWAP]) : doubled;
  if (ph === 2) return [{ layout: "pairing", chromosomes: set }];
  const orient = orientOf(spec); // bit p = 1: the father's chromosome of pair p faces the upper pole
  const placed = set.map(c => at(c, c.parent === ((orient >> c.pair) & 1) ? -1 : 1));
  if (ph === 3) return [{ layout: "pairs", chromosomes: placed }];
  if (ph === 4) return [{ layout: "poles", chromosomes: placed }];
  const half = halvesOf(placed);
  if (ph <= 7) return half.map(chromosomes => ({ layout: ph === 5 ? "end" : ph === 6 ? "pro" : "row", chromosomes }));
  const second = half.map(h => h.flatMap(split));
  if (ph === 8) return second.map(chromosomes => ({ layout: "poles", chromosomes }));
  return second.flatMap(h => halvesOf(h).map(chromosomes => ({ layout: "end", chromosomes })));
}

// ---------- counting ----------
/** Counts in one cell. One centromere per chromosome; a single (đơn) chromosome is counted as 0 chromatids. */
export function counts(cell) {
  const chromosomes = cell.chromosomes.length;
  const kep = cell.chromosomes.filter(c => c.strands.length === 2).length;
  return {
    chromosomes,
    kind: !chromosomes ? "none" : kep === chromosomes ? "kep" : kep === 0 ? "don" : "mixed",
    chromatids: 2 * kep,
    centromeres: chromosomes,
    dna: cell.chromosomes.reduce((sum, c) => sum + c.strands.length, 0), // DNA molecules, one per strand
  };
}
/** How many of each pair: 1 for n, 2 for 2n, 4 for 4n; 0 when the pairs are not equally represented. */
export function ploidy(cell, n) {
  const per = range(n).map(p => cell.chromosomes.filter(c => c.pair === p).length);
  return per.every(k => k === per[0]) ? per[0] : 0;
}
export const setName = k => (k === 1 ? "n" : `${k}n`);
/** What a cell carries, independent of order and of which sister copy it is. */
export const signature = cell => cell.chromosomes.map(c => `${c.pair}${c.parent}:${c.strands.map(st => st.parts.join("")).sort().join("/")}`).sort().join(" ");

/** All different gametes of a person with n2 chromosomes, over every arrangement of the pairs. */
export function gameteTypes(n2, crossing = false) {
  const types = new Set();
  for (let orient = 0; orient < bit(n2 / 2); orient++) {
    for (const cell of cells({ type: "meiosis", n2, phase: 9, orient, crossing })) types.add(cell.chromosomes.map(c => `${c.pair}:${c.strands[0].parts.join("")}`).sort().join(" "));
  }
  return types;
}
/** Kinds of gametes from n pairs that differ, by independent assortment alone. */
export const kindsOf = n => 2 ** n;

// ---------- state ----------
export const JOBS = ["mitosis", "meiosis", "line", "kinds", "cross", "photo"];
export const YARNS = ["berry", "plum", "coral"];
export const HUMAN_PAIRS = 23;

export const initialState = () => ({
  job: "mitosis",
  level: "overview", // "overview" (grade 9) or "detail" (grade 10: the full ledger of every phase)
  yarn: "berry",
  n: 2, // pairs of chromosomes in the cell on the bench
  own: 2, // pairs chosen by the learner for jobs 1 to 3; job 4 sets its own number
  task: 1,
  phase: 0,
  row: [], // units on the equator from left to right: c (one chromosome) or 100 + p (a homologous pair)
  joined: 0, // bit p: the two homologues of pair p are paired
  orient: 0, // bit p: the father's homologue of pair p faces the upper pole
  hooks: Array(8).fill(0), // per strand id: −1 upper pole, 1 lower pole, 0 no fibre yet
  failed: false, // the learner has seen what the wrong fibre does
  fused: false,
  chosen: 0, // which of the four cells met the partner's gamete
  sex: "", // where the cell of job 2 comes from: "testis" or "ovary"
  tried: 0, // job 3: 1 single file, 2 pairs. Job 5: 1 sisters, 2 non-sisters with a new combination
  crossOn: false,
  bag2: 0, // kinds of gametes collected with 2 pairs, one bit per code
  bag3: 0,
  many: HUMAN_PAIRS,
  swaps: [],
  photo: 0,
  pins: 0,
  answer: "",
  solved: 0,
  qSame: "", qCount: "", qBad: "", qFuse: "", qWhere: "", qAgain: "", qLine: "", qTwo: "", qThree: "", qMany: "", qCross: "",
  told: 0, // questions already answered by an experiment, one bit each: reported once
  done: 0, // finished jobs, one bit each
});

export const doneAll = s => s.done === bit(JOBS.length) - 1;
export const isDone = (s, job) => (s.done & bit(JOBS.indexOf(job))) !== 0;

const clearBench = s => Object.assign(s, { phase: 0, row: [], joined: 0, orient: 0, hooks: Array(4 * s.n).fill(0), failed: false, fused: false, chosen: 0 });

/** Start a job from its beginning; finished jobs stay finished. */
export function startJob(s, job, task = 1) {
  s.job = one(job, JOBS, "mitosis");
  s.task = task;
  s.n = s.job !== "kinds" ? s.own : task === 1 ? 2 : 3;
  if (s.job === "kinds") s.crossOn = false;
  clearBench(s);
  if (task === 1) {
    s.tried = 0;
    if (s.job === "mitosis") s.qSame = s.qCount = s.qBad = "";
    if (s.job === "meiosis") s.qFuse = s.qWhere = s.qAgain = s.sex = "";
    if (s.job === "line") s.qLine = "";
    if (s.job === "kinds") Object.assign(s, { bag2: 0, bag3: 0, qTwo: "", qThree: "", qMany: "", many: HUMAN_PAIRS });
    if (s.job === "cross") Object.assign(s, { swaps: [], qCross: "" });
    if (s.job === "photo") Object.assign(s, { photo: 0, pins: 0, answer: "", solved: 0 });
  }
  if (s.job === "line") s.phase = 2;
  if (s.job === "kinds") ready(s);
}

/** Another number of pairs: the job starts again. */
export function setPairs(s, n) {
  s.own = int(n, 2, 3, 2);
  startJob(s, s.job, 1);
}

/** Pairs on the plate, fibres right: how a cell of job 4 waits for the learner. */
function ready(s) {
  s.phase = 3;
  s.joined = bit(s.n) - 1;
  s.row = range(s.n).map(p => 100 + p);
  hookRight(s);
}

// ---------- the bench: one cell divided by hand ----------
/** "mitosis" or "meiosis"; null in job 3 while the arrangement does not say yet. */
export function modeOf(s) {
  if (s.job === "mitosis") return "mitosis";
  if (s.job !== "line") return "meiosis";
  const pairs = s.joined.toString(2).split("1").length - 1;
  return pairs === s.n ? "meiosis" : pairs === 0 ? "mitosis" : null;
}
export const isPair = code => code >= 100;
export const pairOf = code => (isPair(code) ? code - 100 : code >> 1);
/** Everything that can be grabbed: single chromosomes and paired homologues. */
export const unitsOf = s => range(s.n).flatMap(p => (s.joined & bit(p) ? [100 + p] : [2 * p, 2 * p + 1]));
/** The two halves of a unit that the two poles pull at, the upper one first. */
export function halves(s, code) {
  if (!isPair(code)) return [[2 * code], [2 * code + 1]];
  const p = pairOf(code);
  const up = (s.orient >> p) & 1;
  return [up, 1 - up].map(parent => [strandId(p, parent, 0), strandId(p, parent, 1)]);
}
const hookOf = (s, ids) => s.hooks[ids[0]] ?? 0;
export const hooked = (s, code) => halves(s, code).map(ids => hookOf(s, ids));
export const hooksLeft = s => s.row.reduce((sum, u) => sum + hooked(s, u).filter(h => !h).length, 0);
/** Units with both halves on the same pole. */
export const wrongUnits = s => s.row.filter(u => { const [a, b] = hooked(s, u); return a !== 0 && a === b; });
export const allPlaced = s => s.row.length === unitsOf(s).length;

export const homologous = (a, b) => a !== b && !isPair(a) && !isPair(b) && a >> 1 === b >> 1;

export function duplicate(s) {
  if (s.phase !== 0 || !(s.job === "mitosis" || (s.job === "meiosis" && s.task === 2 && s.sex))) return false;
  s.phase = 1;
  return true;
}
export function condense(s) {
  if (s.phase !== 1) return false;
  s.phase = 2;
  return true;
}
const canPairUp = s => s.phase === 2 && (s.job === "meiosis" || s.job === "line");
/** Bring two chromosomes together. Only homologues pair, and only in meiosis (or in job 3, where the learner decides). */
export function pairUp(s, a, b) {
  if (!canPairUp(s) || !homologous(a, b) || ![a, b].every(c => unitsOf(s).includes(c))) return false;
  const p = a >> 1;
  const spot = s.row.findIndex(u => u === a || u === b);
  s.row = s.row.filter(u => u !== a && u !== b);
  if (spot >= 0) s.row.splice(Math.min(spot, s.row.length), 0, 100 + p);
  s.joined |= bit(p);
  settleRow(s);
  return true;
}
export function unpair(s, p) {
  if (s.job !== "line" || s.phase !== 2 || !(s.joined & bit(p))) return false;
  s.joined &= ~bit(p);
  s.row = s.row.filter(u => u !== 100 + p);
  return true;
}
/** May this unit stand on the equator now? */
export const mayPlace = (s, code) => s.phase === 2 && unitsOf(s).includes(code) && (s.job !== "meiosis" || isPair(code));
export function place(s, code, index = s.row.length) {
  if (!mayPlace(s, code)) return false;
  s.row = s.row.filter(u => u !== code);
  s.row.splice(int(index, 0, s.row.length, s.row.length), 0, code);
  settleRow(s);
  return true;
}
export function takeOff(s, code) {
  if (s.phase !== 2 || !s.row.includes(code)) return false;
  s.row = s.row.filter(u => u !== code);
  return true;
}
/** Everybody on the plate: metaphase. In job 3 the fibres are hooked by the cell itself. */
function settleRow(s) {
  if (!allPlaced(s) || !modeOf(s)) return;
  s.phase = 3;
  if (s.job === "line") hookRight(s);
}
export const mixedUp = s => s.job === "line" && s.phase === 2 && allPlaced(s) && !modeOf(s);

const setHook = (s, ids, pole) => ids.forEach(id => { s.hooks[id] = pole; });
const hookRight = s => s.row.forEach(u => halves(s, u).forEach((ids, k) => setHook(s, ids, k ? 1 : -1)));

/** Hook the upper (0) or lower (1) half of a unit to a pole (−1 upper, 1 lower). */
export function hook(s, code, half, pole) {
  if (s.phase !== 3 || s.job === "line" || s.job === "kinds" || !s.row.includes(code)) return false;
  const h = halves(s, code);
  if (hookOf(s, h[half]) === pole) return false;
  setHook(s, h[half], pole);
  const [a, b] = hooked(s, code);
  if (a === 1 && b === -1) { // crossed fibres turn the unit round
    if (isPair(code)) s.orient ^= bit(pairOf(code));
    else { setHook(s, h[0], -1); setHook(s, h[1], 1); }
  }
  return true;
}
/** Turn a pair over on the plate: its fibres turn with it. */
export function flip(s, p) {
  if (s.phase !== 3 || !(s.joined & bit(p)) || p < 0 || p >= s.n) return false;
  const before = hooked(s, 100 + p);
  s.orient ^= bit(p);
  halves(s, 100 + p).forEach((ids, k) => setHook(s, ids, before[k]));
  return true;
}
export const canPull = s => (s.phase === 3 && hooksLeft(s) === 0) || s.phase === 7;
export function pull(s) {
  if (!canPull(s) || s.job === "kinds") return false;
  s.phase += 1;
  return true;
}
export function cinch(s) {
  if (s.phase !== 4 && s.phase !== 8) return false;
  s.phase += 1;
  if (s.phase === 5 && !fair(s)) s.failed = true;
  if (s.phase === 5 && s.job === "line") s.tried |= modeOf(s) === "mitosis" ? 1 : 2;
  return true;
}
/** Back to the plate with the same fibres, to put the wrong one right. */
export function retry(s) {
  if (s.phase !== 5 || fair(s) || s.job === "line") return false;
  s.phase = 3;
  return true;
}
/** Job 3: the same cell again, to try the other arrangement. */
export function rearrange(s) {
  if (s.job !== "line" || s.phase < 3) return false;
  clearBench(s);
  s.phase = 2;
  return true;
}
/** From the end of meiosis I into meiosis II, without another replication. */
export function secondDivision(s) {
  if (s.job !== "meiosis" || s.phase !== 5 || !fair(s)) return false;
  s.phase = 6;
  return true;
}
export function lineUpAgain(s) {
  if (s.phase !== 6) return false;
  s.phase = 7;
  return true;
}
/** Job 1, second cell: its fibres are hooked already, and one unit has both on the same pole. */
export function secondCell(s, unit = 1, pole = -1) {
  if (s.job !== "mitosis") return false;
  s.task = 2;
  clearBench(s);
  s.qBad = "";
  s.phase = 3;
  s.row = range(2 * s.n);
  hookRight(s);
  setHook(s, [2 * int(unit, 0, 2 * s.n - 1), 2 * int(unit, 0, 2 * s.n - 1) + 1], pole < 0 ? -1 : 1);
  return true;
}

/** Everything in the cell or cells of the bench now. */
export function benchCells(s) {
  const n = s.n;
  const ph = s.phase;
  if (s.job === "meiosis" && s.task === 1) return s.fused ? [{ layout: "end", chromosomes: [...singleSet(n), ...singleSet(n)] }] : [0, 1].map(() => ({ layout: "end", chromosomes: singleSet(n) }));
  if (ph === 0) return [{ layout: "inter", chromosomes: singleSet(n) }];
  const swaps = s.job === "kinds" && s.crossOn ? [DEFAULT_SWAP] : [];
  const doubled = doubledSet(n, swaps);
  if (ph <= 2) return [{ layout: ph === 1 ? "inter" : "pro", chromosomes: doubled }];
  const mode = modeOf(s);
  if (ph === 3) return [{ layout: mode === "mitosis" ? "row" : "pairs", chromosomes: doubled.map(c => at(c, mode === "mitosis" ? 0 : s.hooks[c.strands[0].id])) }];
  const pulled = mode === "mitosis"
    ? doubled.flatMap(c => c.strands.map(st => alone(c, st, s.hooks[st.id]))) // each centromere divides
    : doubled.map(c => at(c, s.hooks[c.strands[0].id])); // whole chromosomes part from their partner
  if (ph === 4) return [{ layout: "poles", chromosomes: pulled }];
  const two = halvesOf(pulled);
  if (ph <= 7 || mode === "mitosis") return two.map(chromosomes => ({ layout: ph === 5 ? "end" : ph === 6 ? "pro" : "row", chromosomes }));
  const second = two.map(h => h.flatMap(split));
  if (ph === 8) return second.map(chromosomes => ({ layout: "poles", chromosomes }));
  return second.flatMap(h => halvesOf(h).map(chromosomes => ({ layout: "end", chromosomes })));
}
/** The child: a gamete of this cell and the partner's gamete, one chromosome of each pair from either. */
export function childCell(s) {
  const mine = benchCells({ ...s, phase: 9 })[s.chosen].chromosomes;
  const other = singleSet(s.n).filter(c => !c.parent).map(c => ({ ...c, c: 100 + c.pair, partner: true }));
  return { layout: "end", chromosomes: [...mine, ...other] };
}

/** Did the first division share out the set as it should? */
export function fair(s) {
  const two = benchCells({ ...s, phase: 5 });
  if (modeOf(s) === "mitosis") { const mother = signature({ chromosomes: singleSet(s.n) }); return two.every(c => signature(c) === mother); }
  return two.every(c => ploidy(c, s.n) === 1);
}
const nameChromosome = c => `NST ${c.pair + 1} ${FROM[c.parent]}`;
/** What a daughter has too many or too few of, against the set it should carry. */
export function amiss(s, cell) {
  const want = modeOf(s) === "mitosis" ? range(2 * s.n) : null;
  const extra = [], missing = [];
  if (want) for (const c of want) {
    const k = cell.chromosomes.filter(q => q.c === c).length;
    const name = nameChromosome({ pair: c >> 1, parent: c & 1 });
    if (k > 1) extra.push(name);
    if (k < 1) missing.push(name);
  } else for (const p of range(s.n)) {
    const k = cell.chromosomes.filter(q => q.pair === p).length;
    if (k > 1) extra.push(`NST ${p + 1}`);
    if (k < 1) missing.push(`NST ${p + 1}`);
  }
  return { extra, missing };
}

// ---------- job 2: meeting the partner ----------
export function fuse(s, which = 0) {
  if (s.job !== "meiosis" || s.fused || (s.task === 3 && s.phase !== 9) || s.task === 2) return false;
  if (s.task === 3 && s.sex === "ovary" && which !== 0) return false; // a polar body cannot be fertilised
  s.fused = true;
  s.chosen = s.task === 3 ? int(which, 0, 3) : 0;
  return true;
}
/** Sets of chromosomes in the child when gametes keep `sets` sets each; children of such children, and so on. */
export const setsAfter = generations => 2 * 2 ** generations;

// ---------- job 4: kinds of gametes ----------
/** 0 AB, 1 ab, 2 Ab, 3 aB for pair 0, plus 4 / 8 when pair 2 / 3 comes from the father. */
export function gameteCode(cell) {
  let code = 0;
  for (const c of cell.chromosomes) {
    const st = c.strands[0];
    if (c.pair === 0) { const [a, b] = PAIRS[0].genes.map(g => st.parts[g.at]); code += a === b ? a : a ? 3 : 2; }
    else code += st.parts[PAIRS[c.pair].genes[0].at] ? bit(c.pair + 1) : 0;
  }
  return code;
}
const swapFor = code => ({ 2: 1, 3: 2 }[code & 3] ?? -1);
/** The strands of a kind of gamete, for its card: one per pair. */
export const gameteStrands = (code, n) => range(n).map(p => {
  const four = crossed(p, p === 0 && swapFor(code) >= 0 ? [DEFAULT_SWAP] : []);
  return p === 0 ? four[swapFor(code) >= 0 ? swapFor(code) : (code & 1) * 2] : four[code & bit(p + 1) ? 2 : 0];
});
export const newCodes = s => [...new Set(benchCells({ ...s, phase: 9 }).map(gameteCode))].sort((a, b) => a - b);
const bagKey = s => (s.n === 2 ? "bag2" : "bag3");
export const bagOf = s => range(16).filter(k => s[bagKey(s)] & bit(k)).sort((a, b) => (a & 2) - (b & 2) || a - b);
/** All kinds this person can make: 2ⁿ, twice as many when the first pair crosses over. */
export const allKinds = s => range(16).filter(k => k >> 2 < bit(s.n - 1) && (s.crossOn || !(k & 2)));
const PLAIN = { bag2: 0b110011, bag3: 0b11001100110011 }; // the 2ⁿ kinds that need no crossing over
export const bagFull = (s, key = bagKey(s)) => (s[key] & PLAIN[key]) === PLAIN[key];
export const missingKinds = s => allKinds(s).filter(k => !(s[bagKey(s)] & bit(k)));
/** Divide this cell and put its gametes into the box. Returns the kinds that were not there yet. */
export function collect(s) {
  if (s.job !== "kinds" || s.task > 2) return null;
  const fresh = newCodes(s).filter(k => !(s[bagKey(s)] & bit(k)));
  for (const k of fresh) s[bagKey(s)] |= bit(k);
  return fresh;
}
/** An arrangement that gives at least one kind still missing. */
export function usefulOrient(s) {
  for (let o = 0; o < bit(s.n); o++) {
    const t = structuredClone({ ...s, orient: 0 });
    ready(t);
    range(s.n).forEach(p => { if (o & bit(p)) flip(t, p); });
    if (newCodes(t).some(k => !(s[bagKey(s)] & bit(k)))) return o;
  }
  return s.orient;
}

// ---------- job 5: crossing over ----------
export const MAX_SWAPS = 8;
export const four = s => crossed(0, s.swaps);
export const genotype = st => alleles(st).join("");
export const isNew = st => { const [a, b] = PAIRS[0].genes.map(g => st.parts[g.at]); return a !== b; };
export const newCount = s => four(s).filter(isNew).length;
export const sisters = (i, j) => i >> 1 === j >> 1;
/** The cut that lifts the piece under a point, measured in segments from the left tip. */
export function cutAt(q) {
  const { segs, cen } = PAIRS[0];
  return q < cen ? int(Math.ceil(q), 1, cen - 1) : int(Math.floor(q), cen + 1, segs - 1);
}
/** Swap the ends beyond a cut. Returns what it did, or null when it is not possible. */
export function swapEnds(s, i, j, cut) {
  if (s.job !== "cross" || ![i, j].every(v => Number.isInteger(v) && v >= 0 && v < 4) || i === j || !cutsOf(0).includes(cut) || s.swaps.length >= MAX_SWAPS) return null;
  const show = f => f.map(st => st.parts.join("")).join("|");
  const before = four(s);
  const had = before.filter(isNew).length;
  s.swaps = [...s.swaps, [i, j, cut]];
  const after = four(s);
  const changed = show(before) !== show(after);
  if (!changed) s.swaps = s.swaps.slice(0, -1);
  const now = after.filter(isNew).length;
  if (sisters(i, j) && !changed) s.tried |= 1;
  if (!sisters(i, j) && now > had) s.tried |= 2;
  return { sisters: sisters(i, j), changed, now, had, between: beyond(0, cut, PAIRS[0].genes[0].at) || beyond(0, cut, PAIRS[0].genes[1].at) };
}
/** What a swap did, in words. */
export function swapNote(r) {
  if (r.sisters) return r.changed ? "Hai chromatid chị em này đã khác nhau từ lần trao đổi trước, nên đổi xong thấy khác." : "Đổi xong vẫn y như cũ: hai chromatid chị em là hai bản sao giống hệt nhau.";
  if (!r.changed) return "Hai đoạn này đang giống hệt nhau nên đổi xong không có gì khác.";
  if (!r.between) return "Có đổi đoạn thật, nhưng chỗ cắt không nằm giữa gene A và B nên tổ hợp của A và B vẫn như cũ.";
  if (r.now > r.had) return `Đổi được rồi! Giờ ${r.now} trong 4 giao tử mang tổ hợp mới: A đi với b, và a đi với B.`;
  return r.now < r.had ? `Đổi thêm lần nữa lại ghép về như cũ: còn ${r.now} giao tử có tổ hợp mới.` : `Có đổi đoạn, nhưng số giao tử có tổ hợp mới vẫn là ${r.now}.`;
}

// ---------- job 6: which phase is this photo? ----------
export const PHOTOS = [
  { type: "mitosis", n2: 6, phase: 3 },
  { type: "meiosis", n2: 6, phase: 4 },
  { type: "meiosis", n2: 6, phase: 7 },
  { type: "mitosis", n2: 4, phase: 4 },
  { type: "meiosis", n2: 4, phase: 8 },
  { type: "meiosis", n2: 6, phase: 3 },
];
export const ANSWERS = [
  { value: "mitosis3", type: "mitosis", phase: 3, text: "Kì giữa (nguyên phân)", short: "Kì giữa" },
  { value: "meiosis3", type: "meiosis", phase: 3, text: "Kì giữa I", short: "Kì giữa I" },
  { value: "meiosis7", type: "meiosis", phase: 7, text: "Kì giữa II", short: "Kì giữa II" },
  { value: "mitosis4", type: "mitosis", phase: 4, text: "Kì sau (nguyên phân)", short: "Kì sau" },
  { value: "meiosis4", type: "meiosis", phase: 4, text: "Kì sau I", short: "Kì sau I" },
  { value: "meiosis8", type: "meiosis", phase: 8, text: "Kì sau II", short: "Kì sau II" },
];
export const photoOf = s => PHOTOS[int(s.photo, 0, PHOTOS.length - 1)];
export const photoCell = s => cells(photoOf(s))[0];
export const rightAnswer = (photo = PHOTOS[0]) => `${photo.type}${photo.phase}`;
export const isSolved = (s, i = s.photo) => (s.solved & bit(i)) !== 0;
export const pinned = s => range(photoCell(s).chromosomes.length).filter(i => s.pins & bit(i));
export function openPhoto(s, i) {
  s.photo = int(i, 0, PHOTOS.length - 1);
  s.pins = 0;
  s.answer = isSolved(s) ? rightAnswer(photoOf(s)) : "";
}
export function togglePin(s, i) {
  if (!Number.isInteger(i) || i < 0 || i >= photoCell(s).chromosomes.length) return false;
  s.pins ^= bit(i);
  return true;
}
/** Marks that decide between the phases, read from the cell itself. */
export function marks(spec) {
  const cell = cells(spec)[0];
  const k = counts(cell);
  return { middle: cell.layout === "row" || cell.layout === "pairs", pairs: cell.layout === "pairs", kep: k.kind === "kep", count: k.chromosomes };
}
export function answerPhoto(s, value) {
  if (s.job !== "photo" || isSolved(s) || !ANSWERS.some(a => a.value === value)) return null;
  s.answer = value;
  const right = value === rightAnswer(photoOf(s));
  if (right) s.solved |= bit(s.photo);
  return right;
}
/** Why the photo is not the phase the learner named: the first mark that does not fit. */
export function whyNot(photo, value) {
  const a = ANSWERS.find(q => q.value === value);
  const [is, would] = [marks(photo), marks({ ...photo, type: a.type, phase: a.phase })];
  const name = a.text;
  if (is.middle !== would.middle) return is.middle ? `Ở ${lower(name)}, NST đang đi về hai cực. Trong ảnh chúng còn xếp ở giữa tế bào.` : `Ở ${lower(name)}, NST xếp ở giữa tế bào. Trong ảnh chúng đang đi về hai cực.`;
  if (is.pairs !== would.pairs) return is.pairs ? `Ở ${lower(name)}, NST xếp một hàng. Trong ảnh chúng xếp thành từng cặp.` : `Ở ${lower(name)}, NST xếp thành từng cặp. Trong ảnh chúng xếp một hàng.`;
  if (is.kep !== would.kep) return is.kep ? `Ở ${lower(name)}, NST đã tách thành NST đơn. Trong ảnh mỗi NST vẫn còn 2 chromatid.` : `Ở ${lower(name)}, NST vẫn kép. Trong ảnh mỗi NST chỉ còn một sợi.`;
  return `Đếm lại nhé: loài này 2n = ${photo.n2}, ở ${lower(name)} mỗi tế bào phải có ${would.count} NST. Trong ảnh có ${is.count}.`;
}
/** The reasons that name the phase of a photo. */
export function whyYes(photo) {
  const m = marks(photo);
  const sets = m.count / (photo.n2 / 2);
  const where = m.middle ? (m.pairs ? "xếp thành từng cặp tương đồng" : "xếp một hàng") : "đang đi về hai cực";
  return `${m.count} NST ${m.kep ? "kép" : "đơn"} (${setName(sets)}), ${where}.`;
}
const lower = t => t[0].toLowerCase() + t.slice(1);

// ---------- questions: a guess first, then the evidence ----------
const twoN = s => 2 * s.n;
export const QUESTIONS = {
  qSame: { ask: "Mỗi tế bào con có mấy NST?", options: s => [["half", `${s.n} NST`], ["same", `${twoN(s)} NST`], ["double", `${2 * twoN(s)} NST`]], right: "same" },
  qCount: { ask: "Nhân đôi xong, tế bào có mấy NST?", options: s => [["knots", `${twoN(s)} NST`], ["strands", `${2 * twoN(s)} NST`]], right: "knots" },
  qBad: { ask: "Nếu kéo ngay, hai tế bào con có mấy NST?", options: s => [["even", `${twoN(s)} và ${twoN(s)}`], ["one", `${twoN(s) + 1} và ${twoN(s) - 1}`], ["two", `${twoN(s) + 2} và ${twoN(s) - 2}`]], right: "one" },
  qFuse: { ask: "Giao tử giữ nguyên 2n thì con có mấy?", options: () => [["2", "2n"], ["3", "3n"], ["4", "4n"]], right: "4" },
  qWhere: { ask: "Giảm phân xảy ra ở tế bào nào?", options: () => [["skin", "Tế bào da"], ["testis", "Ở tinh hoàn"], ["ovary", "Ở buồng trứng"]], right: "" },
  qAgain: { ask: "Trước lần chia thứ hai, NST có nhân đôi nữa không?", options: () => [["yes", "Có, nhân đôi nữa"], ["no", "Không, chia luôn"]], right: "no" },
  qLine: { ask: "Cách xếp nào làm số NST giảm một nửa?", options: () => [["row", "Một hàng"], ["pairs", "Từng cặp"], ["both", "Cả hai"]], right: "pairs" },
  qTwo: { ask: "2 cặp NST cho mấy kiểu giao tử?", options: () => [["1", "1 kiểu"], ["2", "2 kiểu"], ["4", "4 kiểu"]], right: "4" },
  qThree: { ask: "3 cặp NST cho mấy kiểu giao tử?", options: () => [["6", "6 kiểu"], ["8", "8 kiểu"], ["9", "9 kiểu"]], right: "8" },
  qMany: { ask: "Người có 23 cặp NST: mấy kiểu giao tử?", options: () => [["46", "46 kiểu"], ["529", "529 kiểu"], ["8388608", "8 388 608 kiểu"]], right: "8388608" },
  qCross: { ask: "Đổi một đoạn giữa A và B: mấy giao tử có tổ hợp mới?", options: () => [["0", "0"], ["2", "2"], ["4", "4"]], right: "2" },
};
export const QUESTION_IDS = Object.keys(QUESTIONS);
/** The question on the table now, or "" when the learner should act. */
export function question(s) {
  if (s.job === "mitosis") {
    if (s.task === 1 && s.phase === 0 && !s.qSame) return "qSame";
    if (s.task === 1 && s.phase === 1 && s.qCount !== "knots") return s.qCount ? "" : "qCount";
    if (s.task === 2 && s.phase === 3 && !s.failed && !s.qBad && wrongUnits(s).length) return "qBad";
  }
  if (s.job === "meiosis") {
    if (s.task === 1 && !s.fused && !s.qFuse) return "qFuse";
    if (s.task === 2 && !s.sex) return "qWhere";
    if (s.task === 2 && s.phase === 5 && !s.qAgain && fair(s)) return "qAgain";
  }
  if (s.job === "line" && !s.qLine && !s.tried) return "qLine";
  if (s.job === "kinds") {
    if (s.task === 1 && !s.qTwo && !bagFull(s, "bag2")) return "qTwo";
    if (s.task === 2 && !s.qThree && !bagFull(s, "bag3")) return "qThree";
    if (s.task === 3 && s.qMany !== "8388608") return "qMany";
  }
  if (s.job === "cross" && !s.qCross && !(s.tried & 2)) return "qCross";
  return "";
}
/** Answer the question on the table. Returns true when the answer was taken. */
export function reply(s, id, value) {
  const q = QUESTIONS[id];
  if (!q || question(s) !== id || !q.options(s).some(o => o[0] === value)) return false;
  s[id] = value;
  if (id === "qWhere") s.sex = value === "skin" ? "" : value;
  return true;
}
/** Is the learner's answer to this question the right one? Two places make gametes. */
export const guessedRight = (s, id) => (id === "qWhere" ? s.qWhere === "testis" || s.qWhere === "ovary" : s[id] === QUESTIONS[id].right);
/** Guesses that have just been shown to be right; each is reported once. */
export function revealed(s) {
  const open = {
    qSame: s.job === "mitosis" && s.task === 1 && s.phase === 5 && fair(s),
    qCount: s.job === "mitosis" && s.phase >= 1 && s.qCount !== "",
    qBad: s.job === "mitosis" && s.task === 2 && s.failed,
    qFuse: s.job === "meiosis" && s.task === 1 && s.fused,
    qWhere: s.job === "meiosis" && s.qWhere !== "", // the first answer counts
    qAgain: s.job === "meiosis" && s.qAgain !== "",
    qLine: s.job === "line" && s.tried === 3,
    qTwo: bagFull(s, "bag2") && s.task === 1 && s.job === "kinds",
    qThree: bagFull(s, "bag3") && s.task === 2 && s.job === "kinds",
    qMany: s.job === "kinds" && s.task === 3 && s.qMany !== "",
    qCross: s.job === "cross" && (s.tried & 2) !== 0,
  };
  return QUESTION_IDS.map((id, i) => ({ id, i })).filter(({ id, i }) => open[id] && !(s.told & bit(i)));
}
/** Note the revealed guesses; returns the numbers (1 …) of those that were right. */
export function tell(s) {
  return revealed(s).filter(({ id, i }) => { s.told |= bit(i); return guessedRight(s, id); }).map(({ i }) => i + 1);
}

/** Has the job on the table reached its finish? */
export function finished(s) {
  if (s.job === "mitosis") return s.task === 2 && s.phase === 5 && fair(s);
  if (s.job === "meiosis") return s.task === 3 && s.fused;
  if (s.job === "line") return s.tried === 3;
  if (s.job === "kinds") return bagFull(s, "bag2") && bagFull(s, "bag3") && s.qMany === "8388608";
  if (s.job === "cross") return s.tried === 3;
  return s.solved === bit(PHOTOS.length) - 1;
}
/** Marks the job as done; true only the first time. */
export function claim(s) {
  const b = bit(JOBS.indexOf(s.job));
  if (s.done & b || !finished(s)) return false;
  s.done |= b;
  return true;
}

// ---------- the next sensible step, for the helper button ----------
export function nextStep(s) {
  if (question(s)) return "";
  if (s.job === "mitosis" || s.job === "meiosis" || s.job === "line") {
    if (s.job === "meiosis" && s.task === 1) return s.fused ? "to-meiosis" : "fuse";
    if (s.job === "meiosis" && s.task === 3) return s.fused ? "" : "fuse";
    if (s.phase === 0) return "duplicate";
    if (s.phase === 1) return "condense";
    if (s.phase === 2) return "arrange";
    if (s.phase === 3) return hooksLeft(s) || (s.failed && wrongUnits(s).length) ? "hook" : "pull";
    if (s.phase === 4 || s.phase === 8 || s.phase === 7) return s.phase === 7 ? "pull" : "cinch";
    if (s.phase === 5) {
      if (s.job === "line") return s.tried === 3 ? "" : "rearrange";
      if (!fair(s)) return "retry";
      return s.job === "meiosis" ? "second-division" : s.task === 1 ? "second-cell" : "";
    }
    if (s.phase === 6) return "line-up";
    return s.phase === 9 ? "to-partner" : "";
  }
  if (s.job === "kinds") return s.task > 2 ? "" : bagFull(s) ? "next-person" : "collect";
  if (s.job === "photo") return isSolved(s) && s.solved !== bit(PHOTOS.length) - 1 ? "next-photo" : "";
  return "";
}
/** Put the next chromosome (or pair) where it belongs. In job 3: the arrangement not tried yet. */
export function arrangeNext(s, wantPairs = s.job === "meiosis" || (s.job === "line" && (s.tried & 1) !== 0)) {
  if (s.phase !== 2) return "";
  const units = unitsOf(s);
  if (s.job === "line" && !wantPairs) { const p = units.find(isPair); if (p != null) { unpair(s, pairOf(p)); return "unpaired"; } }
  if (wantPairs) {
    const a = units.find(u => !isPair(u));
    if (a != null) return pairUp(s, a, a ^ 1) ? "paired" : "";
  }
  const next = units.find(u => !s.row.includes(u));
  return next != null && place(s, next) ? "placed" : "";
}
/** Hook the next free or wrongly hooked half. */
export function hookNext(s) { // returns the pole of the fibre it hooked, 0 when nothing is left to do
  const put = (u, half, pole) => (hook(s, u, half, pole) ? pole : 0);
  for (const u of s.row) {
    const h = hooked(s, u), k = h.indexOf(0);
    if (k >= 0) return put(u, k, h[1 - k] ? -h[1 - k] : k ? 1 : -1); // always the other pole than its twin
  }
  const bad = wrongUnits(s)[0];
  if (bad == null) return 0;
  const pole = hooked(s, bad)[0];
  return put(bad, pole < 0 ? 1 : 0, -pole);
}
export const toPartner = s => s.job === "meiosis" && s.task === 2 && s.phase === 9 && ((s.task = 3), true);
export const toMeiosis = s => s.job === "meiosis" && s.task === 1 && s.fused && (startJob(s, "meiosis", 2), true);
export function nextPerson(s) {
  if (s.job !== "kinds" || s.task > 2 || !bagFull(s)) return false;
  if (s.task === 1) startJob(s, "kinds", 2);
  else { s.task = 3; }
  return true;
}
export const photoLeft = s => { for (let k = 1; k <= PHOTOS.length; k++) { const i = (s.photo + k) % PHOTOS.length; if (!isSolved(s, i)) return i; } return -1; };

// ---------- words ----------
const KIND = { don: "đơn", kep: "kép", mixed: "", none: "" };
const cap = t => t[0].toUpperCase() + t.slice(1);
const list = a => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} và ${a.at(-1)}`);
export const phaseName = s => {
  if (s.job === "line" && s.phase === 2) return "Đã nhân đôi, chưa xếp";
  const name = (modeOf(s) === "mitosis" ? MITOSIS : MEIOSIS)[s.phase];
  return s.phase < 2 ? (s.phase ? "Kì trung gian: đã nhân đôi" : "Kì trung gian") : name;
};
/** The count on the tag that hangs at the cell. Every number is counted in the first cell on the bench. */
export function ledger(s) {
  const all = benchCells(s);
  const k = counts(all[0]);
  const equal = all.every(c => { const q = counts(c); return q.chromosomes === k.chromosomes && q.kind === k.kind; });
  const sets = ploidy(all[0], s.n);
  return {
    name: phaseName(s), cells: all.length, equal, ...k,
    head: equal ? `${k.chromosomes} NST ${KIND[k.kind]}` : all.map(c => counts(c).chromosomes).join(" và ") + " NST",
    set: equal && sets ? `${setName(sets)} ${KIND[k.kind]}` : "lệch bộ",
    c: equal && sets && k.dna % s.n === 0 ? `${k.dna === s.n ? "" : k.dna / s.n}c` : "", // c: the DNA of one gamete
  };
}
/** A note under a daughter cell. */
export function daughterNote(s, i) {
  const cell = benchCells(s)[i];
  const k = counts(cell);
  const a = amiss(s, cell);
  const ok = !a.extra.length && !a.missing.length;
  const what = [a.extra.length ? `thừa ${list(a.extra)}` : "", a.missing.length ? `thiếu ${list(a.missing)}` : ""].filter(Boolean).join(", ");
  return { ok, count: k.chromosomes, text: `${k.chromosomes} NST ${KIND[k.kind]}`.trim(), what };
}

const say = (text, tone = "do") => ({ text, tone });
/** The sentence on the label: what is going on, what to do, or why it came out like this. */
export function headline(s) {
  const n = s.n, N = 2 * s.n;
  const left = unitsOf(s).length - s.row.length;
  const lead = id => (!s[id] ? "" : guessedRight(s, id) ? "Em đoán đúng! " : "Khác với em đoán. ");
  if (s.job === "mitosis") {
    if (question(s) === "qSame") return say(`Da trầy xước cần tế bào mới. Tế bào da này có ${N} NST. Chia làm hai thì mỗi tế bào con có mấy NST?`, "ask");
    if (s.phase === 0) return say("Ghi nhận rồi, giờ em tự tay chia để kiểm tra. Trước hết chạm vào nhân: NST phải nhân đôi (pha S).");
    if (s.phase === 1) {
      if (!s.qCount) return say("Mỗi NST giờ có 2 chromatid giống hệt nhau, đính chung một khuy là tâm động. Vậy tế bào có mấy NST?", "ask");
      return s.qCount === "knots" ? say(`Đúng, cứ đếm khuy (tâm động): ${N} khuy là ${N} NST kép, dù có ${2 * N} chromatid. Giờ vào kì đầu.`, "good") : say(`${2 * N} là số chromatid. Đếm NST thì đếm khuy (tâm động): ${N} khuy là ${N} NST kép. Giờ vào kì đầu.`, "warn");
    }
    if (s.phase === 2) return say(s.row.length ? `Còn ${left} NST nữa. Trong nguyên phân, mỗi NST đứng riêng một chỗ trên xích đạo.` : "Kì đầu: màng nhân tan, thoi phân bào hiện ra. Kéo từng NST vào đường xích đạo ở giữa tế bào.");
    if (s.phase === 3) {
      if (question(s) === "qBad") return say("Tế bào khác vừa tự móc sợi xong, nhưng có gì đó sai. Nếu kéo ngay, hai tế bào con có mấy NST?", "ask");
      if (hooksLeft(s) === 4 * n) return say("Kì giữa: NST xếp một hàng. Kéo sợi từ ống chỉ, quét qua hàng NST để móc vào khuy.");
      if (hooksLeft(s)) return say(`Còn ${hooksLeft(s)} chromatid chưa có sợi. Tế bào chỉ tách khi mọi NST đã được móc.`);
      const bad = wrongUnits(s).length;
      if (bad && s.failed) return say("Tìm NST có cả hai sợi về cùng một ống chỉ. Kéo sợi từ ống chỉ bên kia móc lại cho nó.", "warn");
      if (bad && s.task === 2) return say("Cứ kéo thử cho biết. Hoặc tìm sợi móc sai, móc lại từ ống chỉ bên kia rồi mới kéo.");
      if (bad) return say(`Đủ sợi rồi, nhưng có ${bad} NST bị cả hai sợi kéo về một phía. Sửa lại, hay cứ kéo thử?`, "warn");
      return say("Hai chromatid của mỗi NST đã nối về hai cực. Nắm một NST rồi kéo lên hoặc xuống để tách!", "good");
    }
    if (s.phase === 4) { const k = counts(benchCells(s)[0]).chromosomes; return say(`Kì sau: mỗi khuy tách đôi, chromatid thành NST đơn. Cả tế bào đang có ${k} NST đơn. Kéo nút ở mép để thắt tế bào.`); }
    if (!fair(s)) return say(`${s.qBad && s.task === 2 ? lead("qBad") : ""}${unfairText(s)}`, "bad");
    if (s.task === 1) return say(`${lead("qSame")}Nhân đôi một lần, chia đều một lần: hai tế bào con đều có ${N} NST, giống hệt tế bào mẹ.`, "good");
    return say(`Xong việc 1! Hai chromatid của mỗi NST phải đi về hai cực, nhờ thế tế bào con đủ ${N} NST như tế bào mẹ.`, "good");
  }
  if (s.job === "meiosis") {
    if (s.task === 1) {
      if (!s.fused) return s.qFuse ? say("Kéo tế bào bên trái sang gặp tế bào bên phải để xem con có mấy NST.") : say(`Bố và mẹ đều có 2n = ${N}. Nếu giao tử giữ nguyên 2n như tế bào da thì con có bộ NST thế nào?`, "ask");
      return say(`${lead("qFuse")}2n + 2n = 4n: con có ${2 * N} NST, gấp đôi bố mẹ, đến đời cháu là 8n. Vậy giao tử chỉ được mang một nửa: n = ${n}.`, "good");
    }
    if (!s.sex) return s.qWhere === "skin" ? say("Tế bào da là tế bào sinh dưỡng, chỉ nguyên phân. Giảm phân ở tế bào sinh dục chín, trong tinh hoàn hoặc buồng trứng.", "warn") : say("Giờ ta làm giao tử bằng giảm phân. Lấy tế bào ở đâu trong cơ thể?", "ask");
    if (s.phase === 0) return say(`Tế bào sinh dục chín ở ${s.sex === "testis" ? "tinh hoàn" : "buồng trứng"} có 2n = ${N}. Chạm vào nhân để NST nhân đôi. Cả giảm phân chỉ nhân đôi lần này thôi.`);
    if (s.phase === 1) return say(`Đã có ${N} NST kép. Tới đây vẫn giống hệt nguyên phân. Khác biệt nằm ở bước tiếp theo!`);
    if (s.phase === 2) {
      const single = unitsOf(s).filter(u => !isPair(u)).length;
      if (single === N) return say("Kì đầu I: kéo mỗi NST tới NST tương đồng với nó, cùng cỡ, cùng chỗ đính khuy, khác sợi len.");
      if (single) return say(`Cặp tương đồng đã áp sát nhau. Còn ${single} NST chưa có bạn: tìm NST cùng số, khác sợi len.`);
      return say(left === n ? "Mọi NST đã bắt cặp. Kéo từng cặp vào đường xích đạo." : `Còn ${left} cặp nữa. Cả cặp cùng vào xích đạo.`);
    }
    if (s.phase === 3) {
      if (hooksLeft(s) === 2 * n) return say("Kì giữa I: các cặp xếp thành hai hàng trên xích đạo. Quét sợi từ ống chỉ, mỗi sợi móc nguyên cả NST kép.");
      if (hooksLeft(s)) return say(`Còn ${hooksLeft(s)} NST kép chưa có sợi. Quét sợi từ ống chỉ còn lại.`);
      const bad = wrongUnits(s).length;
      if (bad) return say(s.failed ? "Tìm cặp có cả hai NST nối về cùng một ống chỉ. Kéo sợi từ ống chỉ bên kia móc lại." : `Có ${bad} cặp bị kéo cả hai NST về một phía. Sửa lại, hay cứ kéo thử?`, "warn");
      return say("Đủ sợi rồi! Chạm một cặp nếu muốn lật nó, rồi nắm NST kéo lên hoặc xuống để tách cặp.", "good");
    }
    if (s.phase === 4) return say("Kì sau I: hai NST tương đồng rời nhau. Khuy không tách, mỗi NST vẫn kép! Kéo nút ở mép để thắt tế bào.");
    if (s.phase === 5) {
      if (!fair(s)) return say(unfairText(s), "bad");
      if (!s.qAgain) return say(`Hết giảm phân I: mỗi tế bào còn ${n} NST kép (n kép). Trước lần chia thứ hai, NST có nhân đôi nữa không?`, "ask");
      return s.qAgain === "no" ? say("Đúng: NST vẫn đang kép, có sẵn 2 chromatid để chia. Nhân đôi nữa thì hết giảm.", "good") : say("Không cần: mỗi NST vẫn kép, có sẵn 2 chromatid để chia. Nhân đôi nữa thì giao tử lại có 2n.", "warn");
    }
    if (s.phase === 6) return say(`Kì đầu II: thoi phân bào hiện ra ở cả hai tế bào. Trong mỗi tế bào chỉ còn ${n} NST kép, không còn cặp nào.`);
    if (s.phase === 7) return say("Kì giữa II: NST kép xếp một hàng, giống nguyên phân. Nắm một NST kéo lên hoặc xuống để tách chromatid.");
    if (s.phase === 8) return say(`Kì sau II: giờ khuy mới tách đôi. Mỗi tế bào đang có ${N} NST đơn. Kéo nút ở mép để thắt tế bào.`);
    if (s.task === 2) return say(s.sex === "testis" ? `4 tế bào, mỗi tế bào ${n} NST đơn (n): cả bốn thành tinh trùng. Nhân đôi một lần, chia hai lần.` : `4 tế bào, mỗi tế bào ${n} NST đơn (n): 1 thành trứng, 3 thể cực nhỏ rồi tiêu biến. Nhân đôi một lần, chia hai lần.`, "good");
    if (!s.fused) return say(s.sex === "testis" ? "Chọn một tinh trùng, kéo tới trứng của người kia." : "Kéo trứng tới tinh trùng của người kia.");
    return say(`Xong việc 2! Thụ tinh: n + n = 2n, con có ${counts(childCell(s)).chromosomes} NST, đúng bằng bố mẹ. Giảm phân chia nửa, thụ tinh ghép lại.`, "good");
  }
  if (s.job === "line") {
    if (question(s)) return say(`Cùng một tế bào ${N} NST đã nhân đôi. Xếp một hàng hay xếp từng cặp thì số NST giảm một nửa?`, "ask");
    if (s.phase === 2) {
      if (mixedUp(s)) return say("Chỗ đứng riêng, chỗ bắt cặp: tế bào không chia kiểu lẫn lộn như vậy. Chạm vào cặp để tách ra, hoặc ghép nốt số còn lại.", "warn");
      if (s.tried === 1) return say("Giờ thử cách kia: kéo NST từ mẹ đè lên NST từ bố cùng cỡ để bắt cặp, rồi đưa từng cặp vào xích đạo.");
      if (s.tried === 2) return say("Giờ thử cách kia: để từng NST đứng riêng, xếp thành một hàng trên xích đạo.");
      return say("Xếp theo ý em: thả từng NST vào xích đạo, hoặc kéo NST lên bạn tương đồng của nó để bắt cặp trước.");
    }
    const pairs = modeOf(s) === "meiosis";
    if (s.phase === 3) return say(pairs ? "Xếp từng cặp, thoi tự móc rồi. Nắm một NST kéo lên hoặc xuống xem cái gì tách ra." : "Xếp một hàng, thoi tự móc rồi. Nắm một NST kéo lên hoặc xuống xem cái gì tách ra.");
    if (s.phase === 4) return say(pairs ? "Hai NST tương đồng rời nhau, khuy còn nguyên: đây là kì sau I. Thắt tế bào để đếm." : "Khuy tách đôi, chromatid chị em rời nhau: đây là kì sau của nguyên phân. Thắt tế bào để đếm.");
    if (s.tried === 3) return say(`Xong việc 3! ${lead("qLine")}Chỉ khác một bước bắt cặp: một hàng thì sao y ${N} NST, từng cặp thì còn ${n}, giảm một nửa.`, "good");
    return pairs ? say(`Từng cặp: mỗi tế bào con chỉ có ${n} NST kép, một chiếc của mỗi cặp. Đây là giảm phân I. Thử cách kia đi!`, "good") : say(`Một hàng: mỗi tế bào con có ${N} NST đơn, giống hệt tế bào mẹ. Đây là nguyên phân. Thử cách kia đi!`, "good");
  }
  if (s.job === "kinds") {
    const have = bagOf(s).length;
    if (s.task === 3) {
      if (s.qMany === "8388608") return say(s.many === HUMAN_PAIRS ? "Xong việc 4! 2²³ = 8 388 608 kiểu, chưa kể trao đổi chéo. Vì thế anh chị em ruột vẫn khác nhau." : `${s.many} cặp NST cho 2${sup(s.many)} = ${spaced(kindsOf(s.many))} kiểu giao tử. Thêm 1 cặp là số kiểu gấp đôi.`, "good");
      if (s.qMany) return say(`Chưa phải. Cứ thêm 1 cặp, số kiểu gấp đôi: 2, 4, 8, 16… Với 23 cặp thì nhân đôi 23 lần từ 1. Chọn lại nhé.`, "warn");
      return say("2 cặp cho 4 kiểu, 3 cặp cho 8 kiểu. Người có 23 cặp NST thì có thể tạo mấy kiểu giao tử?", "ask");
    }
    if (question(s) === "qTwo") return say("Mọi giao tử của một người có giống nhau không? Người này có 2 cặp NST: có thể tạo mấy kiểu giao tử?", "ask");
    if (question(s) === "qThree") return say("Thêm 1 cặp NST nữa thành 3 cặp. Có thể tạo mấy kiểu giao tử?", "ask");
    if (bagFull(s)) return say(`${lead(s.task === 1 ? "qTwo" : "qThree")}${n} cặp cho 2${sup(n)} = ${kindsOf(n)} kiểu, vì mỗi cặp có 2 cách quay và các cặp quay độc lập với nhau.${have > kindsOf(n) ? ` Trao đổi chéo thêm được ${have - kindsOf(n)} kiểu.` : ""}`, "good");
    if (!have) return say("Kì giữa I: chạm một cặp để lật nó, NST từ mẹ và từ bố đổi chỗ. Rồi kéo tách để lấy giao tử.");
    return say(`Đã có ${have} kiểu. Lật một cặp rồi chia tế bào khác, xem còn kiểu nào nữa.`);
  }
  if (s.job === "cross") {
    const k = newCount(s);
    if (question(s)) return say("Kì đầu I, hai NST tương đồng áp sát nhau. Nếu chúng đổi cho nhau một đoạn giữa gene A và B thì mấy giao tử có tổ hợp mới?", "ask");
    if (s.tried === 3) return say(`Xong việc 5! ${lead("qCross")}Chỉ đổi giữa hai NST tương đồng mới ra tổ hợp mới. Bây giờ có ${k} giao tử mới trong 4.`, "good");
    if (s.tried === 2) return say(`${lead("qCross")}${k} trong 4 giao tử mang tổ hợp mới, khác cả NST từ mẹ lẫn NST từ bố. Thử đổi đoạn giữa hai chromatid chị em xem?`, "good");
    if (s.tried === 1) return say("Hai chromatid chị em giống hệt nhau nên đổi cũng như không. Giờ kéo đầu mút sang NST tương đồng, khác màu.");
    return say("Nắm đầu mút của một chromatid, kéo sang chromatid khác để hai bên đổi đoạn cho nhau.");
  }
  const photo = photoOf(s);
  if (s.solved === bit(PHOTOS.length) - 1 && isSolved(s) && s.answer) return say(`Xong việc 6! ${whyYes(photo)} Ba dấu hiệu là đủ: xếp thế nào, đơn hay kép, đếm được mấy.`, "good");
  if (isSolved(s)) return say(`Đúng, ${lower(ANSWERS.find(a => a.value === rightAnswer(photo)).text)}: ${whyYes(photo)}`, "good");
  if (s.answer) return say(whyNot(photo, s.answer), "warn");
  return say(`Ảnh ${s.photo + 1}: một tế bào của loài có 2n = ${photo.n2}. Chạm vào eo (tâm động) để ghim và đếm NST, rồi chọn kì.`, "ask");
}
const sup = k => String(k).replace(/\d/g, d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
export const superscript = sup;
export const spaced = v => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
function unfairText(s) {
  const two = benchCells({ ...s, phase: 5 }).map(c => counts(c).chromosomes);
  const bad = wrongUnits(s);
  const what = modeOf(s) === "mitosis" ? "cả hai chromatid" : "cả hai NST";
  const who = bad.map(u => (isPair(u) ? `cặp ${pairOf(u) + 1}` : nameChromosome({ pair: u >> 1, parent: u & 1 })));
  const why = `${cap(list(who))} có cả hai sợi về một cực nên ${what} đi cùng nhau.`;
  return two[0] === two[1] ? `Đủ ${two[0]} NST mỗi bên nhưng lẫn lộn: chỗ thừa, chỗ thiếu. ${why}` : `Hai tế bào con có ${two[0]} và ${two[1]} NST, sai bộ. ${why}`;
}

// ---------- state from outside is untrusted ----------
export function sanitize(raw, base = initialState()) {
  const s = { ...base };
  const arr = v => (Array.isArray(v) ? v : []);
  s.job = one(raw.job, JOBS, base.job);
  s.level = one(raw.level, ["overview", "detail"], base.level);
  s.yarn = one(raw.yarn, YARNS, base.yarn);
  s.own = int(raw.own, 2, 3, 2);
  s.n = int(raw.n, 2, 3, 2);
  for (const id of QUESTION_IDS) s[id] = one(raw[id], QUESTIONS[id].options(s).map(o => o[0]), "");
  s.told = int(raw.told, 0, bit(QUESTION_IDS.length) - 1, 0);
  s.done = int(raw.done, 0, bit(JOBS.length) - 1, 0);
  s.crossOn = raw.crossOn === true;
  s.bag2 = int(raw.bag2, 0, 255, 0);
  s.bag3 = int(raw.bag3, 0, 65535, 0);
  s.many = int(raw.many, 1, HUMAN_PAIRS, HUMAN_PAIRS);
  const GONADS = ["testis", "ovary"];
  s.sex = one(s.qWhere, GONADS, one(raw.sex, GONADS, "")); // the cell came from where the learner said
  if (s.sex) s.qWhere = s.sex;
  s.photo = int(raw.photo, 0, PHOTOS.length - 1, 0);
  s.solved = int(raw.solved, 0, bit(PHOTOS.length) - 1, 0);
  s.pins = int(raw.pins, 0, 0xffff, 0) & (bit(photoCell(s).chromosomes.length) - 1);
  s.answer = one(raw.answer, ANSWERS.map(a => a.value), "");
  if (isSolved(s)) s.answer = rightAnswer(photoOf(s));
  else if (s.answer === rightAnswer(photoOf(s))) s.answer = "";
  s.swaps = arr(raw.swaps).slice(0, MAX_SWAPS).filter(w => Array.isArray(w) && [0, 1].every(k => Number.isInteger(w[k]) && w[k] >= 0 && w[k] < 4) && w[0] !== w[1] && cutsOf(0).includes(w[2])).map(w => [w[0], w[1], w[2]]);

  const tasks = { mitosis: 2, meiosis: 3, kinds: 3 }[s.job] ?? 1;
  s.task = int(raw.task, 1, tasks, 1);
  s.tried = s.job === "line" || s.job === "cross" ? int(raw.tried, 0, 3, 0) : 0;
  if (s.job === "kinds") s.n = s.task === 1 ? 2 : 3;
  else if (["mitosis", "meiosis", "line"].includes(s.job)) s.own = s.n;
  else s.n = s.own;
  if (s.job === "kinds" && s.task > 1 && !bagFull(s, "bag2")) s.bag2 |= PLAIN.bag2;
  if (s.job === "kinds" && s.task > 2 && !bagFull(s, "bag3")) s.bag3 |= PLAIN.bag3;
  clearBench(s);
  restoreBench(s, raw, arr);
  if (finished(s)) s.done |= bit(JOBS.indexOf(s.job));
  for (const { i } of revealed(s)) s.told |= bit(i);
  return s;
}
function restoreBench(s, raw, arr) {
  const full = bit(s.n) - 1;
  s.orient = int(raw.orient, 0, full, 0);
  if (s.job === "kinds") { ready(s); return; }
  if (s.job === "cross" || s.job === "photo") return;
  let phase = int(raw.phase, 0, 9, 0);
  if (s.job === "mitosis") phase = Math.min(5, s.task === 2 ? Math.max(3, phase) : phase);
  if (s.job === "line") phase = Math.min(5, Math.max(2, phase));
  if (s.job === "meiosis") {
    if (s.task === 1) { s.sex = s.qWhere = ""; s.fused = raw.fused === true; return; }
    if (s.task === 2 && !s.sex) return;
    if (!s.sex) s.sex = s.qWhere = "testis";
    if (s.task === 3) { phase = 9; s.fused = raw.fused === true; s.chosen = s.sex === "ovary" ? 0 : int(raw.chosen, 0, 3, 0); }
  }
  if (phase < 2) { s.phase = phase; return; }
  s.phase = 2;
  s.joined = s.job === "mitosis" ? 0 : int(raw.joined, 0, full, 0);
  if (phase > 2 && s.job === "meiosis") s.joined = full;
  if (phase > 2 && s.job === "line" && s.joined !== full) s.joined = 0;
  const units = unitsOf(s);
  s.row = [...new Set(arr(raw.row))].filter(u => units.includes(u) && mayPlace(s, u));
  if (phase === 2) { settleRow(s); return; }
  s.row.push(...units.filter(u => !s.row.includes(u)));
  s.phase = 3;
  if (s.job === "line") hookRight(s);
  else for (const u of s.row) {
    const ids = halves(s, u);
    const h = ids.map(q => { const v = arr(raw.hooks)[q[0]]; return v === -1 || v === 1 ? v : 0; });
    const crossedOver = h[0] === 1 && h[1] === -1;
    ids.forEach((q, k) => setHook(s, q, crossedOver ? -h[k] : h[k]));
  }
  if (s.job === "mitosis" || s.job === "meiosis") s.failed = raw.failed === true;
  if (phase === 3) return;
  if (hooksLeft(s) || (phase > 5 && !fair(s))) hookRight(s);
  s.phase = phase;
  if (phase >= 5 && !fair(s)) s.failed = true;
  if (phase === 5 && s.job === "line") s.tried |= modeOf(s) === "mitosis" ? 1 : 2;
}
