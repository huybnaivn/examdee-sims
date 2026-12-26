// A monastery garden: three beds, a pollen brush, a paper bag. The learner crosses plants, opens the crop,
// and works out the hidden alleles from what can be seen.
//
// Genotypes are written gene by gene, dominant allele first: "Aa", "AaBb".
//   color : pea seed colour, A yellow, a green (complete dominance)
//   two   : pea seed colour and seed shape, B round, b wrinkled; the two pairs assort independently
//   flower: four-o'clock flower colour, A red, a white, incomplete dominance (Aa is pink)
// Seed colour and shape belong to the embryo, so they are already visible in the pod on the mother plant;
// flower colour is visible only on the plant grown from the seed.
//
// A crop is a pure function of (seed, parents): offspring number i always comes from the same two draws of
// the generator, one gamete per parent, so a saved state replays exactly. No ratio is ever forced.

export const SIZES = [4, 40, 400]; // seeds in one harvest
export const MAX_OFFSPRING = 10000; // of one cross
export const MAX_HARVESTS = 24; // 24 × 400 < MAX_OFFSPRING
const BEDS = 3;
const SEED = 1865;

export const KINDS = {
  color: { genes: 1, incomplete: false, left: "d", order: ["d", "r"], noun: "hạt" },
  two: { genes: 2, incomplete: false, left: "rd", order: ["rd", "dd", "dr", "rr"], noun: "hạt" },
  flower: { genes: 1, incomplete: true, left: "h", order: ["h", "d", "r"], noun: "cây" },
};
const NAMES = {
  color: { d: "vàng", r: "xanh" },
  two: { dd: "vàng, trơn", dr: "vàng, nhăn", rd: "xanh, trơn", rr: "xanh, nhăn" },
  flower: { d: "đỏ", h: "hồng", r: "trắng" },
};
/** What a phenotype key is called: "xanh, trơn", "hồng". */
export const phenotypeName = (key, kind) => NAMES[kind][key];
/** With its noun: "hạt vàng", "hoa hồng". */
export const traitName = (key, kind) => (kind === "flower" ? "hoa " : "hạt ") + NAMES[kind][key];

// ---------- the science ----------
/** Seedable generator (mulberry32): returns a function giving numbers in [0, 1). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** The seed of the next cross, so that repeating a cross gives a new sample. */
export const nextSeed = seed => (Math.imul(seed >>> 0, 1664525) + 1013904223) >>> 0;

/** Distinct gametes of a genotype; they are equally likely. "Aa" → ["A", "a"], "AaBB" → ["AB", "aB"]. */
export function gametes(genotype) {
  let out = [""];
  for (let i = 0; i < genotype.length; i += 2) {
    const alleles = [...new Set(genotype.slice(i, i + 2))];
    out = out.flatMap(g => alleles.map(a => g + a));
  }
  return out;
}

/** Zygote of two gametes, dominant allele written first: "aB" + "Ab" → "AaBb". */
export const fuse = (g1, g2) => [...g1].map((a, i) => (a <= g2[i] ? a + g2[i] : g2[i] + a)).join("");

/**
 * Phenotype key, one letter per gene: "d" dominant, "r" recessive,
 * "h" intermediate (heterozygote of gene A under incomplete dominance).
 */
export function phenotype(genotype, incomplete = false) {
  let key = "";
  for (let i = 0; i < genotype.length; i += 2) {
    const [x, y] = genotype.slice(i, i + 2);
    key += y === y.toUpperCase() ? "d" : x === x.toLowerCase() ? "r" : i === 0 && incomplete ? "h" : "d";
  }
  return key;
}
export const look = (genotype, kind) => phenotype(genotype, KINDS[kind].incomplete);

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
/** Reduce counts to the smallest whole-number ratio: [4, 8, 4] → [1, 2, 1]. */
export const ratio = counts => counts.map(c => c / counts.reduce(gcd));

const ORDER = "dhr";
const byPhenotype = (a, b) => [...a.key].map((ch, i) => ORDER.indexOf(ch) - ORDER.indexOf(b.key[i])).find(d => d) ?? 0;

/**
 * The Punnett square of two genotypes. `genotypes` and `phenotypes` list each class with `count` cells of
 * the square out of `total`. grid[row = mother's gamete][column = father's gamete].
 */
export function punnett(mother, father, incomplete = false, gm = gametes(mother), gf = gametes(father)) {
  const grid = gm.map(a => gf.map(b => fuse(a, b)));
  const genotypes = new Map();
  const phenotypes = new Map();
  for (const g of grid.flat()) {
    genotypes.set(g, (genotypes.get(g) ?? 0) + 1);
    const key = phenotype(g, incomplete);
    phenotypes.set(key, (phenotypes.get(key) ?? 0) + 1);
  }
  return {
    motherGametes: gm,
    fatherGametes: gf,
    grid,
    total: gm.length * gf.length,
    genotypes: [...genotypes].map(([genotype, count]) => ({ genotype, count })).sort((a, b) => (a.genotype < b.genotype ? -1 : 1)),
    phenotypes: [...phenotypes].map(([key, count]) => ({ key, count })).sort(byPhenotype),
  };
}

/** Chance that one offspring shows phenotype `key`. */
export function chanceOf(mother, father, key, incomplete = false) {
  const p = punnett(mother, father, incomplete);
  return (p.phenotypes.find(x => x.key === key)?.count ?? 0) / p.total;
}

/** Genotypes of offspring number `from` (inclusive) to `to` (exclusive), in the order they are harvested. */
export function offspring(seed, mother, father, from, to) {
  const gm = gametes(mother);
  const gf = gametes(father);
  const random = rng(seed);
  const out = [];
  for (let i = 0; i < Math.min(to, MAX_OFFSPRING); i++) {
    const child = fuse(gm[Math.floor(random() * gm.length)], gf[Math.floor(random() * gf.length)]);
    if (i >= from) out.push(child);
  }
  return out;
}

export function tally(genotypes, incomplete = false) {
  const counts = {};
  for (const g of genotypes) {
    const key = phenotype(g, incomplete);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

// ---------- state ----------
export const MISSIONS = {
  green: { label: "1. Đem hạt xanh trở lại", kind: "color" },
  mystery: { label: "2. Cây hạt vàng: AA hay Aa?", kind: "color" },
  combo: { label: "3. Tìm hạt vừa xanh vừa trơn", kind: "two" },
  pink: { label: "4. Luống toàn hoa hồng", kind: "flower" },
  free: { label: "Vườn tự do", kind: "color" },
};
export const TASKS = ["green", "mystery", "combo", "pink"];

// Every pair can occur, so one plant never tells anything about the other.
const ROUNDS = [["Aa", "AA"], ["AA", "Aa"], ["AA", "AA"], ["Aa", "Aa"]];

// What the garden has seen of a yellow-seeded plant's offspring: all of them, those of test crosses (with aa),
// those of self-pollination, and how many were green.
const plant = (g, from) => ({ g, from, kids: 0, test: 0, self: 0, hit: 0, verdict: "" });

/** Seed packets of the free garden. `from`: P = true-breeding line, F1 = child of two such lines. */
export const PACKETS = {
  color: { AA: ["AA", "P"], Aa: ["Aa", "F1"], aa: ["aa", "P"] },
  two: { AABB: ["AABB", "P"], AAbb: ["AAbb", "P"], aaBB: ["aaBB", "P"], aabb: ["aabb", "P"], AaBb: ["AaBb", "F1"] },
  flower: { AA: ["AA", "P"], Aa: ["Aa", "F1"], aa: ["aa", "P"] },
};
export function packetName(kind, id) {
  const [g, from] = PACKETS[kind][id];
  return `${traitName(look(g, kind), kind)}${from === "P" ? ", thuần chủng" : kind === "flower" ? " (đỏ × trắng)" : " F1"}`;
}
const fromPacket = (kind, id) => plant(...PACKETS[kind][id]);

function startPlants(mission, kind, round) {
  if (mission === "mystery") {
    const [a, b] = ROUNDS[round % ROUNDS.length];
    return [plant(a, "?"), plant("aa", "P"), plant(b, "?")];
  }
  if (kind === "two") return [fromPacket(kind, "AABB"), fromPacket(kind, "aabb"), null];
  if (kind === "flower") return [fromPacket(kind, "AA"), fromPacket(kind, "Aa"), fromPacket(kind, "aa")];
  return [fromPacket(kind, "AA"), fromPacket(kind, "aa"), null];
}

const noNotes = genes => ({ hm: "??".repeat(genes), hf: "??".repeat(genes), rows: [], cols: [] });

export const initialState = () => ({
  mission: "green",
  kind: "color",
  round: 0, // which pair of mystery plants
  plants: startPlants("green", "color", 0), // beds 1…3, null = empty
  father: 1, // beds picked in the panel
  mother: 2,
  cross: null, // see pollinate()
  batch: 40, // seeds of the next harvest
  guess: -1, // of these, how many will be of the left-hand class (yellow); -1 = no guess yet
  shown: false, // the tray shows the last harvest (true) or the unopened one (false)
  opened: false, // has ever opened a crop
  seed: SEED,
  book: false,
  page: "square", // "square" | "plot", the page shown on a narrow stage
  ...noNotes(1), // hypothesis and gametes the learner wrote in the notebook
  won: false, // the current job is finished
  done: [], // jobs finished so far
});

export function startMission(s, id) {
  if (!Object.hasOwn(MISSIONS, id)) return;
  if (id === "mystery" && s.mission === "mystery" && s.won) s.round = (s.round + 1) % ROUNDS.length;
  s.mission = id;
  setKind(s, id === "free" ? s.kind : MISSIONS[id].kind);
}

/** Two other plants to find out about. */
export function nextPair(s) {
  if (s.mission !== "mystery") return;
  s.round = (s.round + 1) % ROUNDS.length;
  setKind(s, "color");
}

/** A fresh garden for this kind of plant. */
export function setKind(s, kind) {
  if (!Object.hasOwn(KINDS, kind)) return;
  s.kind = kind;
  s.plants = startPlants(s.mission, kind, s.round);
  s.father = 1;
  s.mother = 2;
  s.won = false;
  dropCross(s);
}

function dropCross(s) {
  s.cross = null;
  s.guess = -1;
  s.shown = false;
  s.book = false;
  Object.assign(s, noNotes(KINDS[s.kind].genes));
}

/** In these jobs the plants are the question, so they may not be dug up. */
export const isLocked = s => s.mission === "mystery" || s.mission === "pink";

const bedOk = (s, bed) => Number.isInteger(bed) && bed >= 1 && bed <= BEDS && !!s.plants[bed - 1];
export const plantAt = (s, bed) => (bedOk(s, bed) ? s.plants[bed - 1] : null);
export const lookAt = (s, bed) => look(plantAt(s, bed).g, s.kind);

/** The name of the next generation: only true lines give F1, only like F1 plants give F2. */
function generation(a, b) {
  if (a.from === "P" && b.from === "P") return a.g === b.g ? "P" : "F1";
  if (a.from === "F1" && b.from === "F1" && a.g === b.g) return "F2";
  return "con";
}

/** Put pollen of bed `father` on the flower of bed `mother`; the same bed twice is self-pollination. */
export function pollinate(s, father, mother) {
  if (!bedOk(s, father) || !bedOk(s, mother)) return false;
  const m = plantAt(s, mother);
  const f = plantAt(s, father);
  s.father = father;
  s.mother = mother;
  dropCross(s);
  s.seed = nextSeed(s.seed);
  s.cross = {
    mother, father, // beds; 0 once that plant has been dug up
    gm: m.g, gf: f.g,
    self: mother === father,
    pm: m.from === "P", pf: f.from === "P", // true-breeding parents
    gen: generation(m, f),
    seed: s.seed,
    harvests: [], // sizes, in order
    explained: false,
  };
  return true;
}

export const totalOf = s => (s.cross ? s.cross.harvests.reduce((a, b) => a + b, 0) : 0);
/** There are pods left: the mother still stands and the cap is not reached. */
export const canHarvest = s => !!s.cross && s.cross.mother > 0 && s.cross.harvests.length < MAX_HARVESTS;

let memo = { key: "", all: [] };
/** Every offspring of the current cross harvested so far, plus the next `extra` ones. */
function crop(s, extra = 0) {
  const c = s.cross;
  if (!c) return [];
  const to = totalOf(s) + extra;
  const key = `${c.seed}|${c.gm}|${c.gf}`;
  if (memo.key !== key || memo.all.length < to) memo = { key, all: offspring(c.seed, c.gm, c.gf, 0, Math.max(to, totalOf(s) + 400)) };
  return memo.all.slice(0, to);
}
/** The seeds of the last harvest, in order. */
export const lastCrop = s => (totalOf(s) ? crop(s).slice(-s.cross.harvests.at(-1)) : []);
/** The seeds the next harvest will bring; only for drawing the opening. */
export const nextCrop = s => (s.cross ? crop(s, s.batch).slice(-s.batch) : []);

const zero = kind => Object.fromEntries(KINDS[kind].order.map(k => [k, 0]));
export const countLast = s => ({ ...zero(s.kind), ...tally(lastCrop(s), KINDS[s.kind].incomplete) });
export const countAll = s => ({ ...zero(s.kind), ...tally(crop(s), KINDS[s.kind].incomplete) });

/** Every harvest of this cross: its size and how many were of the left-hand class. */
export function history(s) {
  const all = crop(s);
  const { left, incomplete } = KINDS[s.kind];
  let at = 0;
  return (s.cross?.harvests ?? []).map(n => ({ n, left: tally(all.slice(at, (at += n)), incomplete)[left] ?? 0 }));
}

/** How far a guess may be off and still count as close: exact when nothing is left to chance. */
export function tolerance(n, p) {
  return p <= 0 || p >= 1 ? 0 : Math.max(1, Math.floor(1.5 * Math.sqrt(n * p * (1 - p))));
}

/** Open `s.batch` more seeds of this cross. */
export function harvest(s) {
  if (!canHarvest(s)) return null;
  const c = s.cross;
  const { left, incomplete } = KINDS[s.kind];
  const count = s.batch;
  c.harvests.push(count);
  s.shown = true;
  s.opened = true;
  const counts = countLast(s);
  if (s.kind === "color") note(s, counts, count);
  const p = chanceOf(c.gm, c.gf, left, incomplete);
  const got = counts[left];
  return {
    count, counts, got, total: totalOf(s),
    guess: s.guess,
    close: s.guess >= 0 && Math.abs(s.guess - got) <= tolerance(count, p),
  };
}

/** Write the harvest down for each yellow-seeded parent: it is evidence about its hidden allele. */
function note(s, counts, n) {
  const c = s.cross;
  const parents = c.self ? [[c.mother, "self"]] : [[c.mother, c.gf], [c.father, c.gm]];
  for (const [bed, partner] of parents) {
    const p = plantAt(s, bed);
    if (!p || look(p.g, s.kind) !== "d") continue;
    p.kids += n;
    p.hit += counts.r;
    if (partner === "self") p.self += n;
    else if (partner === "aa") p.test += n;
    if (p.hit > 0 && p.verdict === "AA") p.verdict = "";
  }
}

/** Change the size of the next harvest; a guess keeps its share. */
export function setBatch(s, n) {
  if (!SIZES.includes(n)) return;
  if (s.guess >= 0) s.guess = Math.round((s.guess / s.batch) * n);
  s.batch = n;
  s.shown = false;
}
export function setGuess(s, v) {
  s.guess = Math.min(s.batch, Math.max(0, Math.round(Number.isFinite(v) ? v : 0)));
}

/** Plant seed number `index` of the last harvest in a bed. Returns the new plant, or null. */
export function sow(s, bed, index) {
  const g = lastCrop(s)[index];
  if (!g || !s.shown || isLocked(s) || !Number.isInteger(bed) || bed < 1 || bed > BEDS) return null;
  const c = s.cross;
  // a true line stays a true line: its offspring are again homozygous
  s.plants[bed - 1] = plant(g, c.gen);
  if (c.mother === bed) c.mother = 0;
  if (c.father === bed) c.father = 0;
  return s.plants[bed - 1];
}

/** Free garden: put a seed packet in a bed, or clear the bed with "". */
export function setBed(s, bed, id) {
  if (s.mission !== "free" || !Number.isInteger(bed) || bed < 1 || bed > BEDS) return false;
  if (id !== "" && !Object.hasOwn(PACKETS[s.kind], id)) return false;
  s.plants[bed - 1] = id === "" ? null : fromPacket(s.kind, id);
  if (s.cross && (s.cross.mother === bed || s.cross.father === bed)) dropCross(s);
  return true;
}

// ---------- is this plant AA or Aa? ----------
export const LIMIT = 0.01; // the garden accepts "very likely AA" only below this
/**
 * If the plant were Aa, the chance that all seeds seen so far came out yellow:
 * 1/2 for each seed of a cross with a green (aa) plant, 3/4 for each seed of a self-pollination.
 */
export const chanceIfHet = p => 0.5 ** p.test * 0.75 ** p.self;

/** Weigh the learner's answer against the evidence only; the hidden genotype is never consulted. */
export function judge(s, bed, verdict) {
  const p = plantAt(s, bed);
  if (!p || p.from !== "?") return { ok: false, title: "Cây này không cần xét.", sub: "" };
  const n = p.test + p.self;
  const blank = p.kids ? { ok: false, title: `Phép lai đó chưa nói được gì về cây ${bed}.`, sub: "Hạt vàng có thể nhờ allele A của cây kia. Lai cây này với cây hạt xanh mới rõ." } : { ok: false, title: `Chưa thử cây ${bed} mà.`, sub: "Lai nó với cây hạt xanh rồi xem hạt con." };
  if (verdict === "Aa") {
    if (p.hit > 0) return { ok: true, title: `Đúng: cây ${bed} là Aa.`, sub: "Nó đã sinh hạt xanh (aa), nên chắc chắn nó mang một allele a. Bác Tư không nhận cây này làm giống." };
    if (!n) return blank;
    return { ok: false, title: "Chưa có bằng chứng cho Aa.", sub: `${n} hạt con của cây ${bed} đều vàng. Phải thấy một hạt xanh mới nói chắc là Aa.` };
  }
  if (p.hit > 0) return { ok: false, title: `Không phải AA: cây ${bed} đã sinh hạt xanh.`, sub: "Hạt xanh aa phải nhận một allele a từ cây này." };
  if (!n) return blank;
  const q = chanceIfHet(p);
  if (q >= LIMIT) return { ok: false, title: `Mới thử ${n} hạt, chưa đủ tin.`, sub: `Nếu cây là Aa thì vẫn có ${chanceText(q)} khả năng cả ${n} hạt đều vàng. Hái thêm nhé.` };
  return { ok: true, title: `Hợp lí: cây ${bed} rất có thể là AA.`, sub: `${n} hạt đều vàng; nếu là Aa, khả năng đó ${q < 0.001 ? "" : "chỉ "}${chanceText(q)}. Vẫn không phải chắc chắn 100 %.` };
}

export function setVerdict(s, bed, verdict) {
  const r = judge(s, bed, verdict);
  if (r.ok) plantAt(s, bed).verdict = verdict;
  return r;
}

// ---------- the notebook ----------
export const PAIRS = [["AA", "Aa", "aa"], ["BB", "Bb", "bb"]];
export const bookReady = s => !!s.cross && s.opened;
const genesOf = s => KINDS[s.kind].genes;
export const isWritten = h => !h.includes("?");

/** Next hypothesis for one gene of one parent ("m" or "f"); a selfed plant is both parents. */
export function cycleHypothesis(s, who, gene) {
  const h = who === "m" ? s.hm : s.hf;
  const now = PAIRS[gene].indexOf(h.slice(gene * 2, gene * 2 + 2));
  setHypothesis(s, who, gene, PAIRS[gene][(now + 1) % 3]);
}
export function setHypothesis(s, who, gene, pair) {
  if (!s.cross || gene >= genesOf(s) || !(pair === "??" || PAIRS[gene].includes(pair))) return;
  for (const w of s.cross.self ? ["m", "f"] : [who]) {
    const key = w === "m" ? "hm" : "hf";
    s[key] = s[key].slice(0, gene * 2) + pair + s[key].slice(gene * 2 + 2);
    s[w === "m" ? "rows" : "cols"] = isWritten(s[key]) ? gametes(s[key]).map(() => "") : [];
  }
}

/** Why a written hypothesis cannot be true, from what is known about the parent; "" if it can. */
export function clash(s, who) {
  const c = s.cross;
  const h = who === "m" ? s.hm : s.hf;
  if (!c || !isWritten(h)) return "";
  const real = look(who === "m" ? c.gm : c.gf, s.kind);
  const name = c.self ? "Cây này" : who === "m" ? "Cây mẹ" : "Cây bố";
  const trait = key => (s.kind === "flower" ? "có " : "mọc từ ") + traitName(key, s.kind);
  if (look(h, s.kind) !== real) return `${name} ${trait(real)}, còn ${h} là ${traitName(look(h, s.kind), s.kind)}.`;
  if ((who === "m" ? c.pm : c.pf) && gametes(h).length > 1) return `${name} thuần chủng nên hai allele của mỗi cặp phải giống nhau.`;
  return "";
}

/** The tokens in the notebook's box: every gamete, and one that is not a gamete at all. */
export const tokensOf = s => (genesOf(s) === 2 ? ["AB", "Ab", "aB", "ab", "Aa"] : ["A", "a", "Aa"]);

/** Write a gamete in a header slot (side "row" = mother, "col" = father), or in the first free slot that fits. */
export function placeGamete(s, token, side, index) {
  if (!s.cross) return { ok: false, title: "Chưa có phép lai nào.", sub: "" };
  if (!s.rows.length && !s.cols.length) return { ok: false, title: "Em đoán kiểu gene của bố mẹ đã nhé.", sub: "Chạm vào ô ?? cạnh mỗi cây." };
  if (!tokensOf(s).includes(token)) return { ok: false, title: "", sub: "" };
  if (token === "Aa") return { ok: false, title: "Aa chưa phải là giao tử.", sub: genesOf(s) === 2 ? "Mỗi giao tử chỉ mang một allele của mỗi cặp: một A hoặc a, và một B hoặc b." : "Giao tử chỉ mang một allele của mỗi cặp: A hoặc a." };
  const sides = side ? [side] : ["row", "col"];
  let why = null;
  for (const sd of sides) {
    const slots = sd === "row" ? s.rows : s.cols;
    const h = sd === "row" ? s.hm : s.hf;
    const name = s.cross.self ? `Cây ${h}` : `Cây ${sd === "row" ? "mẹ" : "bố"} ${h}`;
    if (!slots.length) { why ??= { ok: false, title: `Chưa đoán kiểu gene của cây ${sd === "row" ? "mẹ" : "bố"}.`, sub: "Chạm vào ô ?? cạnh cây đó." }; continue; }
    if (!gametes(h).includes(token)) { why ??= { ok: false, title: `${name} không tạo được giao tử ${token}.`, sub: "Nhìn lại các allele nó có." }; continue; }
    if (slots.includes(token)) { why ??= { ok: false, title: `Giao tử ${token} ghi rồi.`, sub: "Mỗi loại giao tử của một cây ghi một lần." }; continue; }
    const at = side && Number.isInteger(index) && index >= 0 && index < slots.length ? index : slots.indexOf("");
    slots[at] = token;
    return { ok: true, side: sd, index: at };
  }
  return why;
}

const isFull = slots => slots.length > 0 && !slots.includes("");
export const squareDone = s => !!s.cross && isFull(s.rows) && isFull(s.cols);
/** The learner's own square, in the order they wrote it; null until every gamete is written. */
export const squareOf = s => (squareDone(s) ? punnett(s.hm, s.hf, KINDS[s.kind].incomplete, s.rows, s.cols) : null);

/** Share of the left-hand class according to the learner's square, or null. */
export function theory(s) {
  const q = squareOf(s);
  if (!q || clash(s, "m") || clash(s, "f")) return null;
  return (q.phenotypes.find(x => x.key === KINDS[s.kind].left)?.count ?? 0) / q.total;
}

const FEW = 40; // below this a match says little
/** Does the learner's square agree with everything harvested from this cross? */
export function compare(s) {
  const q = squareOf(s);
  if (!q) return { status: "open" };
  const bad = clash(s, "m") || clash(s, "f");
  if (bad) return { status: "clash", title: "Kiểu gene em đoán không hợp.", sub: bad };
  const n = totalOf(s);
  if (!n) return { status: "untested", title: "Sơ đồ xong rồi, giờ thử với hạt thật.", sub: "Đóng sổ, mở quả rồi so." };
  const seen = countAll(s);
  const noun = KINDS[s.kind].noun;
  for (const strict of [true, false]) for (const key of KINDS[s.kind].order) {
    const p = (q.phenotypes.find(x => x.key === key)?.count ?? 0) / q.total;
    const name = s.kind === "flower" ? `cây hoa ${phenotypeName(key, s.kind)}` : `hạt ${phenotypeName(key, s.kind)}`;
    if (p === 0 && seen[key] > 0) return { status: "impossible", title: "Sơ đồ này không khớp.", sub: `Theo nó thì không thể có ${name}, mà đã có ${num(seen[key])}. Đoán lại kiểu gene nhé.` };
    if (!strict && Math.abs(seen[key] - n * p) > 4 * Math.sqrt(n * p * (1 - p)) + 1e-9)
      return { status: "unlikely", title: "Sơ đồ này khó tin.", sub: `Theo nó thì ${num(n)} ${noun} có chừng ${num(Math.round(n * p))} ${name}, mà thật ra có ${num(seen[key])}. Đoán lại kiểu gene nhé.` };
  }
  if (n < FEW) return { status: "few", title: `Khớp, nhưng mới có ${n} ${noun}.`, sub: "Ít quá, chưa loại được các cách đoán khác. Hái thêm để thử." };
  return { status: "fits", title: `Sơ đồ khớp với ${num(n)} ${noun} em đã hái!`, sub: whySquare(q, s.kind) };
}

/** One sentence the square teaches. True for the square it is given. */
function whySquare(q, kind) {
  const names = q.phenotypes.map(p => phenotypeName(p.key, kind));
  if (kind === "flower") {
    if (q.genotypes.length === 1 && q.genotypes[0].genotype === "Aa") return "Con nào cũng Aa. Một allele A chưa đủ cho hoa đỏ nên hoa hồng: trội không hoàn toàn.";
    return names.length === 1 ? `Con nào cũng nhận allele giống nhau nên toàn hoa ${names[0]}.` : `Mỗi hạt tự bốc một ô: ${q.phenotypes.map(p => `${phenotypeName(p.key, kind)} ${p.count}/${q.total}`).join(", ")}.`;
  }
  if (names.length === 1) return kind === "color" && q.genotypes.some(g => g.genotype === "Aa") ? "Hạt Aa vẫn vàng: có một allele A là đủ. Allele a còn đó nhưng không lộ ra." : `Ô nào cũng cho hạt ${names[0]}.`;
  if (kind === "two") return `Tỉ lệ ${ratio(q.phenotypes.map(p => p.count)).join(" : ")}: màu hạt và hình hạt chia về giao tử độc lập với nhau.`;
  return `Hạt xanh là ô aa: ${q.phenotypes.at(-1).count}/${q.total} số ô. Đó là khả năng của mỗi hạt, không phải số hạt chắc chắn có.`;
}

/** True once per cross: the square agrees with at least 40 seeds. */
export function explainsNow(s) {
  if (!s.cross || s.cross.explained || compare(s).status !== "fits") return false;
  return (s.cross.explained = true);
}

// ---------- the jobs ----------
/** Met by the harvest on the tray, or by the verdicts. */
export function missionMet(s) {
  if (s.mission === "mystery") return [1, 3].every(bed => plantAt(s, bed)?.verdict);
  if (!s.cross || !totalOf(s)) return false;
  const c = s.cross;
  const seen = countLast(s);
  if (s.mission === "green") return seen.r > 0 && look(c.gm, "color") === "d" && look(c.gf, "color") === "d";
  if (s.mission === "combo") return seen.rd > 0;
  if (s.mission === "pink") return seen.h >= 40 && seen.d + seen.r === 0;
  return false;
}
/** Close the job if its condition holds now. True only at that moment. */
export function finish(s) {
  if (s.won || !missionMet(s)) return false;
  s.won = true;
  if (!s.done.includes(s.mission)) s.done.push(s.mission);
  return true;
}

// ---------- words ----------
const num = (n, digits = 0) => n.toLocaleString("vi-VN", { maximumFractionDigits: digits });
const cap = t => t[0].toUpperCase() + t.slice(1);
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const sup = n => [...String(n)].map(d => SUP[d]).join("");
/** A probability in words that stay true after rounding. */
export function chanceText(q) {
  if (q < 0.001) return "chưa tới 0,1 %";
  return `${num(q * 100, q < 0.1 ? 2 : 0)} %`;
}
/** The working behind chanceIfHet, e.g. "(1/2)⁴". */
export const chanceWork = p => [p.test && `(1/2)${sup(p.test)}`, p.self && `(3/4)${sup(p.self)}`].filter(Boolean).join(" × ");
export const shareText = (k, n) => `${num((k / n) * 100, 2)} %`; // exact for every size of harvest

/** "31 hạt vàng, 9 hạt xanh" */
export function countWords(counts, kind) {
  const list = KINDS[kind].order.filter(k => counts[k] > 0);
  return list.map(k => `${num(counts[k])} ${phenotypeName(k, kind).replace(",", "")}`).join(", ");
}

/** Why these parents can never give a green round seed, from what the learner knows of them; "" if they might. */
function neverGreenRound(c, m, f) {
  if ((c.pm && m[0] === "d") || (c.pf && f[0] === "d")) return "Cây thuần chủng hạt vàng luôn truyền allele A, nên con không thể xanh. Thử cặp bố mẹ khác.";
  if (m[1] === "r" && f[1] === "r") return `${c.self ? "Cây" : "Hai cây đều"} hạt nhăn thì không có allele B để truyền, nên con không thể trơn. Thử cặp bố mẹ khác.`;
  return "";
}

/** What the last harvest shows and why. Speaks only of what the learner can know. */
export function resultWords(s) {
  const c = s.cross;
  const kind = s.kind;
  const n = c.harvests.at(-1);
  const seen = countLast(s);
  const noun = KINDS[kind].noun;
  const present = KINDS[kind].order.filter(k => seen[k] > 0);
  const m = look(c.gm, kind);
  const f = look(c.gf, kind);
  const only = present.length === 1 ? present[0] : null;
  const plain = countWords(seen, kind);

  if (kind === "flower") {
    if (only === "h" && n < 40) return { title: `${n} cây đều hoa hồng.`, sub: `Mới có ${n} cây. Trồng cả luống xem còn toàn hồng không.` };
    if (m !== f && m !== "h" && f !== "h") return { title: `Cả ${num(n)} cây đều hoa hồng!`, sub: "Đỏ lai trắng: cây con nào cũng nhận một A và một a, và Aa cho hoa hồng. Đây là trội không hoàn toàn." };
    if (m === "h" && f === "h") return { title: `${cap(plain)}.`, sub: "Mỗi cây hồng mang cả A lẫn a, nên con có thể là AA đỏ, Aa hồng hoặc aa trắng." };
    if (only) return { title: `${num(n)} cây đều hoa ${phenotypeName(only, kind)}.`, sub: m === f ? `Hai bên bố mẹ hoa ${phenotypeName(only, kind)} chỉ có một loại allele để truyền.` : `Lần này toàn hoa ${phenotypeName(only, kind)}. Trồng thêm xem sao.` };
    return { title: `${cap(plain)}.`, sub: `Cây hồng truyền A hoặc a, cây ${phenotypeName(m === "h" ? f : m, kind)} chỉ truyền một loại, nên đời con có hai màu.` };
  }

  if (kind === "two") {
    if (seen.rd > 0 && m !== "rd" && f !== "rd") return { title: `Có ${num(seen.rd)} hạt vừa xanh vừa trơn!`, sub: "Bố và mẹ đều không có kiểu này. Màu và hình hạt truyền độc lập nên ghép ra loại mới: biến dị tổ hợp." };
    if (only === "dd" && c.gen === "F1") return { title: `${num(n)} hạt F1 đều vàng, trơn.`, sub: "Xanh và nhăn đều ẩn đi. Kéo một hạt F1 lên luống, gieo rồi cho nó tự thụ phấn xem." };
    const title = only ? `${num(n)} hạt đều ${phenotypeName(only, kind)}.` : `${plain}.`;
    if (s.mission !== "combo") return { title, sub: only ? "Mở sổ lai để tìm vì sao." : `Có ${present.length} kiểu hạt. Mở sổ lai để tìm vì sao.` };
    if (seen.rd) return { title, sub: only ? "Đúng loại khách cần." : "Có hạt vừa xanh vừa trơn rồi." };
    return { title, sub: neverGreenRound(c, m, f) || "Chưa có hạt vừa xanh vừa trơn. Hái thêm hoặc thử cặp bố mẹ khác." };
  }

  // seed colour
  if (m === "r" && f === "r") return { title: `${num(n)} hạt đều xanh.`, sub: "Cây hạt xanh không có allele A để truyền, nên con nào cũng xanh." };
  if (m !== f) {
    const bed = m === "d" ? c.mother : c.father;
    const p = plantAt(s, bed);
    if (seen.r > 0 && p?.from === "?" && !p.verdict) return { title: `${num(seen.d)} vàng, ${num(seen.r)} xanh.`, sub: `Mỗi hạt xanh aa nhận một a từ mẹ và một a từ bố. Vậy cây ${bed} là AA hay Aa? Chạm biển tên để trả lời.` };
    if (seen.r > 0) return { title: `${num(seen.d)} vàng, ${num(seen.r)} xanh.`, sub: seen.r >= seen.d ? "Cây hạt vàng này mang allele a ẩn. Và nhìn xem: trội không có nghĩa là nhiều hơn." : "Hạt xanh nhận một a từ mỗi bên, nên cây hạt vàng này chắc chắn mang a: nó là Aa." };
    if (c.gen === "F1") return { title: `${num(n)} hạt F1 đều vàng. Hạt xanh biến đâu mất?`, sub: "Màu hiện ra ở F1 gọi là trội, màu ẩn đi gọi là lặn." };
    if (p?.hit) return { title: `${num(n)} hạt lần này đều vàng.`, sub: "Nhưng cây hạt vàng này từng sinh hạt xanh, nên nó vẫn là Aa." };
    if (p?.test) return { title: `${num(n)} hạt đều vàng.`, sub: `Nếu cây hạt vàng là Aa, khả năng để ${num(p.test + p.self)} hạt đều vàng là ${chanceWork(p)}, tức ${chanceText(chanceIfHet(p))}.${p.from === "?" && !p.verdict ? ` Đủ tin chưa? Chạm biển cây ${bed}.` : ""}` };
    return { title: `${num(n)} hạt đều vàng.`, sub: "Chưa thấy hạt xanh nào." };
  }
  if (seen.r > 0) {
    const title = c.gen === "F2" ? `Hạt xanh trở lại: ${num(seen.r)} trong ${num(n)} hạt F2!` : `${num(seen.d)} vàng, ${num(seen.r)} xanh.`;
    if (n === 4) return { title, sub: seen.r === 1 ? "Lần này đúng 3 : 1, nhưng nhóm 4 hạt khác có thể khác. Hái lại vài lần xem." : "Không phải 3 : 1? Đó là khả năng của từng hạt, không phải lời hứa cho mỗi nhóm 4 hạt." };
    return { title, sub: c.self ? "Màu xanh không mất: cây hạt vàng này vẫn giữ allele a bên trong. Mở sổ lai để tìm vì sao." : "Màu xanh không mất: cả hai cây hạt vàng đều giữ allele a bên trong. Mở sổ lai để tìm vì sao." };
  }
  if (c.pm || c.pf) return { title: `${num(n)} hạt đều vàng.`, sub: "Có bên thuần chủng hạt vàng luôn truyền allele A, nên hạt con nào cũng vàng." };
  return { title: `${num(n)} hạt đều vàng.`, sub: "Lần này chưa gặp hạt xanh. Hái thêm nhiều hạt nữa xem." };
}

/** The customer's line for the current moment: { title, sub }. */
export function headline(s) {
  const c = s.cross;
  const flower = s.kind === "flower";
  if (s.won && s.mission === "mystery" && (!c || s.shown) && missionMet(s)) {
    const good = [1, 3].filter(bed => plantAt(s, bed)?.verdict === "AA");
    return { title: "Xét xong cả hai cây, cảm ơn em!", sub: good.length ? `Bác Tư lấy giống ở cây ${good.join(" và cây ")}: rất có thể AA. Cây sinh hạt xanh thì chắc chắn Aa.` : "Cả hai cây đều sinh hạt xanh nên đều là Aa. Bác Tư chờ cặp cây khác." };
  }
  // a plant grown from F1 waits in its bed: the next step of both breeding jobs
  const fresh = s.plants.findIndex(p => p?.from === "F1") + 1;
  const next = { title: `Cây ${fresh} mọc từ hạt F1.`, sub: "Kéo túi giấy trùm lên hoa để nó tự thụ phấn, phấn cây khác không lọt vào." };
  const breeding = !s.won && (s.mission === "green" || s.mission === "combo");
  if (c && s.shown) {
    if (breeding && fresh && c.gen === "F1") return next;
    const r = resultWords(s);
    if (s.mission === "green" && c.gen === "F1" && !s.won) return { title: r.title, sub: "Vàng là trội, xanh là lặn: màu lặn ẩn đi. Kéo một hạt F1 lên luống, gieo tiếp xem hạt xanh có về không." };
    return r;
  }
  if (c) {
    const what = flower ? `Trồng ${num(s.batch)} hạt: em đoán mấy cây hoa hồng?` : s.kind === "two" ? `Trong ${num(s.batch)} hạt, em đoán mấy hạt vừa xanh vừa trơn?` : `Trong ${num(s.batch)} hạt${c.gen === "F1" || c.gen === "F2" ? " " + c.gen : ""}, em đoán mấy hạt vàng, mấy hạt xanh?`;
    return { title: what, sub: flower ? "Kéo chốt gỗ để đoán, rồi chạm vào khay ươm cho hoa nở." : "Kéo chốt gỗ để đoán, rồi chạm vào quả để mở." };
  }
  if (s.mission === "mystery") {
    const left = [1, 3].filter(bed => !plantAt(s, bed)?.verdict);
    if (left.length === 1) return { title: `Còn cây ${left[0]}: AA hay Aa?`, sub: "Lai nó với cây hạt xanh, xem hạt con, rồi chạm vào biển tên để trả lời." };
    return { title: "Tôi cần cây giống chỉ sinh toàn hạt vàng.", sub: "Cây 1 và cây 3 là AA hay Aa? Lai từng cây với cây hạt xanh để biết." };
  }
  if (s.mission === "pink") return { title: "Đám cưới cần một luống toàn hoa hồng!", sub: "Chọn hai cây nào để lai? Kéo cọ từ hoa cây này sang hoa cây kia." };
  if (breeding && fresh) return next;
  if (s.mission === "combo") return { title: "Tôi muốn hạt vừa xanh vừa trơn!", sub: "Vườn chỉ có giống vàng, trơn và giống xanh, nhăn. Kéo cọ từ hoa này sang hoa kia." };
  if (s.mission === "green") return { title: "Hạt vàng lai hạt xanh: hạt con màu gì?", sub: "Kéo cọ lấy phấn hoa cây này, chấm sang hoa cây kia." };
  return { title: "Vườn của em: lai cây nào cũng được.", sub: "Chạm vào biển tên để đổi cây trong luống. Kéo cọ để lai, trùm túi để tự thụ phấn." };
}

// ---------- untrusted state ----------
const int = (v, lo, hi, or) => (Number.isInteger(v) && v >= lo && v <= hi ? v : or);
const okGenotype = (g, genes) => typeof g === "string" && g.length === genes * 2 && PAIRS.slice(0, genes).every((p, i) => p.includes(g.slice(i * 2, i * 2 + 2)));
const homozygous = g => gametes(g).length === 1;

export function sanitize(x, base) {
  const s = { ...base };
  if (Object.hasOwn(MISSIONS, x.mission)) s.mission = x.mission;
  s.kind = s.mission === "free" ? (Object.hasOwn(KINDS, x.kind) ? x.kind : "color") : MISSIONS[s.mission].kind;
  const { genes } = KINDS[s.kind];
  s.round = int(x.round, 0, ROUNDS.length - 1, 0);
  s.plants = startPlants(s.mission, s.kind, s.round);
  if (Array.isArray(x.plants) && x.plants.length === BEDS) {
    const list = x.plants.map(p => {
      if (!p || !okGenotype(p.g, genes)) return null;
      const from = ["P", "F1", "F2", "con", "?"].includes(p.from) ? p.from : "con";
      const q = plant(p.g, (from === "P" && !homozygous(p.g)) || (from === "F1" && homozygous(p.g)) || (from === "?" && s.mission !== "mystery") ? "con" : from);
      if (s.kind === "color" && look(q.g, "color") === "d") {
        q.test = int(p.test, 0, 1e6, 0);
        q.self = int(p.self, 0, 1e6, 0);
        q.kids = Math.max(q.test + q.self, int(p.kids, 0, 1e7, 0));
        if (q.g === "Aa") q.hit = int(p.hit, 0, q.kids, 0);
      }
      return q;
    });
    // the questions of these jobs must keep their plants
    const same = list.every((p, i) => p?.g === s.plants[i]?.g && p?.from === s.plants[i]?.from);
    if (!isLocked(s) || same) s.plants = list;
  }
  s.father = int(x.father, 1, BEDS, 1);
  s.mother = int(x.mother, 1, BEDS, 2);
  s.seed = int(x.seed, 0, 4294967295, SEED);
  s.batch = SIZES.includes(x.batch) ? x.batch : 40;
  s.opened = x.opened === true;
  s.page = x.page === "plot" ? "plot" : "square";
  s.cross = null;
  const c = x.cross;
  if (c && typeof c === "object" && okGenotype(c.gm, genes) && okGenotype(c.gf, genes)) {
    const bed = (v, g) => (int(v, 1, BEDS, 0) && s.plants[v - 1]?.g === g ? v : 0);
    const self = c.self === true && c.gm === c.gf;
    const mother = bed(c.mother, c.gm);
    s.cross = {
      mother, father: self ? mother : bed(c.father, c.gf) === mother ? 0 : bed(c.father, c.gf),
      gm: c.gm, gf: c.gf, self,
      pm: c.pm === true && homozygous(c.gm), pf: c.pf === true && homozygous(c.gf),
      gen: ["P", "F1", "F2", "con"].includes(c.gen) ? c.gen : "con",
      seed: int(c.seed, 0, 4294967295, SEED),
      harvests: Array.isArray(c.harvests) ? c.harvests.filter(n => SIZES.includes(n)).slice(0, MAX_HARVESTS) : [],
      explained: c.explained === true,
    };
    // generation names must fit the parents
    const k = s.cross;
    const pure = k.pm && k.pf;
    if ((k.gen === "P" && !(pure && k.gm === k.gf)) || (k.gen === "F1" && !(pure && k.gm !== k.gf)) || (k.gen === "F2" && (k.gm !== k.gf || homozygous(k.gm)))) k.gen = "con";
  }
  if (totalOf(s)) s.opened = true;
  s.shown = x.shown === true && totalOf(s) > 0;
  s.guess = s.cross ? int(x.guess, -1, s.batch, -1) : -1;
  s.book = x.book === true && bookReady(s);
  Object.assign(s, noNotes(genes));
  if (s.cross) for (const [h, slots] of [["hm", "rows"], ["hf", "cols"]]) {
    const v = x[h];
    if (typeof v !== "string" || v.length !== genes * 2) continue;
    const parts = Array.from({ length: genes }, (_, i) => v.slice(i * 2, i * 2 + 2));
    if (!parts.every((p, i) => p === "??" || PAIRS[i].includes(p))) continue;
    s[h] = v;
    if (!isWritten(v)) continue;
    const all = gametes(v);
    const list = Array.isArray(x[slots]) && x[slots].length === all.length ? x[slots] : [];
    s[slots] = all.map((_, i) => (all.includes(list[i]) && list.indexOf(list[i]) === i ? list[i] : ""));
  }
  if (s.cross?.self && s.hm !== s.hf) { s.hf = s.hm; s.cols = isWritten(s.hm) ? gametes(s.hm).map(() => "") : []; }
  s.done = TASKS.filter(id => Array.isArray(x.done) && x.done.includes(id));
  // a verdict stands only on its evidence
  if (Array.isArray(x.plants)) s.plants.forEach((p, i) => {
    const v = x.plants[i]?.verdict;
    if (p && (v === "AA" || v === "Aa") && judge(s, i + 1, v).ok) p.verdict = v;
  });
  s.won = x.won === true && s.mission !== "free" && (missionMet(s) || s.done.includes(s.mission));
  return s;
}
