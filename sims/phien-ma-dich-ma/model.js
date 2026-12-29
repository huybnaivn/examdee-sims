// From gene to protein, done by hand: copy the gene, read the copy, change one letter.
//
// One sequence drives everything. The template strand is written 3'→5' from left to right, so the coding strand
// (5'→3'), the mRNA (5'→3') and the codons line up with it letter for letter, and an anticodon (3'→5') lines up
// under its codon. Nothing on screen is typed in twice: it all comes from the functions below.

export const MIN_LEN = 3;
export const MAX_LEN = 36;
export const MIN_OWN = 12; // letters of a gene typed by the learner

// Standard genetic code. Index = 16·i + 4·j + k for the bases U, C, A, G at codon positions 1, 2, 3.
export const BASES = "UCAG";
const CODE = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG";
const THREE = {
  F: "Phe", L: "Leu", S: "Ser", Y: "Tyr", C: "Cys", W: "Trp", P: "Pro", H: "His", Q: "Gln", R: "Arg",
  I: "Ile", M: "Met", T: "Thr", N: "Asn", K: "Lys", V: "Val", A: "Ala", D: "Asp", E: "Glu", G: "Gly", "*": "KT",
};
export const STOP = "KT"; // bộ ba kết thúc

/** Every codon → three-letter amino acid ("KT" for a stop codon). 64 entries. */
export const CODON_TABLE = {};
for (let i = 0; i < 64; i++) {
  CODON_TABLE[BASES[i >> 4] + BASES[(i >> 2) & 3] + BASES[i & 3]] = THREE[CODE[i]];
}
export const CODONS = Object.keys(CODON_TABLE);
export const STOPS = CODONS.filter(c => CODON_TABLE[c] === STOP);
/** The 20 amino acids in a fixed order; the order gives each one its flag. */
export const AMINO = [...new Set(CODONS.map(c => CODON_TABLE[c]))].filter(a => a !== STOP);
export const codonsOf = aa => CODONS.filter(c => CODON_TABLE[c] === aa);

const PAIR = { A: "U", T: "A", G: "C", C: "G" }; // template DNA → mRNA
const BACK = { A: "T", U: "A", G: "C", C: "G" }; // mRNA → template DNA
const ANTI = { A: "U", U: "A", G: "C", C: "G" }; // codon → anticodon
const DNA = { A: "T", T: "A", G: "C", C: "G" }; // one DNA strand → the other

const swap = (text, map) => [...text].map(b => map[b]).join("");
export const transcribe = template => swap(template, PAIR);
export const templateOf = mrna => swap(mrna, BACK);
/** Anticodon of the tRNA that reads `codon`, written 3'→5' so it lines up under the codon. */
export const anticodon = codon => swap(codon, ANTI);
/** The coding strand, written 5'→3' above a template written 3'→5'. */
export const codingOf = template => swap(template, DNA);
export const dnaPair = base => DNA[base];
export const rnaFor = base => PAIR[base];
const reverse = text => [...text].reverse().join("");

/** Translate from the first AUG, codon by codon, until a stop codon (included in `codons`) or the end. */
export function translate(mrna) {
  const start = mrna.indexOf("AUG");
  const codons = [];
  const aminoAcids = [];
  let stopped = false;
  if (start >= 0) {
    for (let i = start; i + 3 <= mrna.length; i += 3) {
      const codon = mrna.slice(i, i + 3);
      codons.push(codon);
      if (CODON_TABLE[codon] === STOP) {
        stopped = true;
        break;
      }
      aminoAcids.push(CODON_TABLE[codon]);
    }
  }
  return { start, codons, aminoAcids, stopped };
}

export const PRESETS = [
  { value: "p1", label: "Gene ngắn (5 amino acid)", mrna: "CAAUGGCUUCAAAGUGGUAACU" },
  { value: "p2", label: "Đoạn đầu gene β-globin (rút gọn)", mrna: "ACAUGGUGCACCUGACUCCUGAGGAGAAGUAAGC" },
  { value: "p3", label: "Có hai bộ ba AUG lệch khung", mrna: "UUACAUGCAUGGGAUAGCCUGAUU" },
].map(p => ({ ...p, template: templateOf(p.mrna) }));

export const MUTATIONS = { sub: "thay thế", ins: "thêm", del: "mất" };
export const MUT_CODE = { sub: 0, ins: 1, del: 2 };
// Effect of a mutation on the polypeptide.
export const EFFECTS = [
  "Đột biến câm (đồng nghĩa): chuỗi polypeptide không đổi",
  "Đột biến sai nghĩa: một amino acid bị thay bằng amino acid khác",
  "Đột biến vô nghĩa: xuất hiện bộ ba kết thúc sớm",
  "Đột biến dịch khung: khung đọc thay đổi từ điểm đột biến",
  "Đổi bộ ba mở đầu hoặc mất bộ ba kết thúc: chuỗi polypeptide thay đổi",
  "Khung đọc trở lại đúng ở phía sau",
];
export const EFFECT_SHORT = ["câm", "sai nghĩa", "vô nghĩa", "dịch khung", "đổi mã mở đầu/kết thúc", "cứu khung"];

/** Template after a mutation at 1-based position `pos`. Insertion puts `base` after nucleotide `pos`; pos 0 = before the first. */
export function mutate(template, type, pos, base) {
  const i = pos - 1;
  if (type === "sub") return template.slice(0, i) + base + template.slice(i + 1);
  if (type === "ins") return template.slice(0, i + 1) + base + template.slice(i + 1);
  return template.slice(0, i) + template.slice(i + 1);
}

/** Effect code (index into EFFECTS) of turning template `before` into `after` with one mutation of `type`. */
export function classify(before, after, type) {
  const a = translate(transcribe(before));
  const b = translate(transcribe(after));
  const same = a.start === -1 ? b.start === -1 : a.aminoAcids.join() === b.aminoAcids.join() && a.stopped === b.stopped;
  if (same) return 0;
  if (a.start < 0 || b.start < 0) return 4;
  if (type !== "sub") {
    // the same AUG must still open the message; one letter before it only moves it along
    const moved = b.start - a.start;
    return moved === 0 || moved === (type === "ins" ? 1 : -1) ? 3 : 4;
  }
  if (b.start !== a.start) return 4;
  const n = a.aminoAcids.length;
  const m = b.aminoAcids.length;
  if (m < n && b.stopped && a.aminoAcids.slice(0, m).join() === b.aminoAcids.join()) return 2;
  if (m === n && a.stopped === b.stopped && a.aminoAcids.filter((x, k) => x !== b.aminoAcids[k]).length === 1) return 1;
  return 4;
}

/** How many letters are left after the last codon that was read: tells whether two genes stop at the same place. */
const tail = (mrna, t) => mrna.length - t.start - 3 * t.codons.length;
/** Letters gained or lost after the start codon: the frame is kept when this is a multiple of 3. */
export function frameNet(before, after) {
  const [m, k] = [transcribe(before), transcribe(after)];
  return k.length - translate(k).start - (m.length - translate(m).start);
}
/** After several changes: does the ribosome again read the end of the gene in the old frame, up to the old last codon? */
export function rescued(before, after) {
  const [m, k] = [transcribe(before), transcribe(after)];
  const [a, b] = [translate(m), translate(k)];
  return a.start >= 0 && b.start >= 0 && frameNet(before, after) % 3 === 0 && a.stopped === b.stopped && tail(m, a) === tail(k, b);
}

/** Every statement of the guess list (codes 0 to 4) that is true of the new chain. The main one is always in it. */
export function truths(before, after, type) {
  const main = classify(before, after, type);
  const [a, b] = [translate(transcribe(before)), translate(transcribe(after))];
  const out = [main];
  if (main === 3) { // a shifted frame may also look like one of the others
    if (b.stopped && b.aminoAcids.length < a.aminoAcids.length) out.push(2);
    if (a.stopped === b.stopped && a.aminoAcids.length === b.aminoAcids.length && a.aminoAcids.filter((x, k) => x !== b.aminoAcids[k]).length === 1) out.push(1);
  }
  return out;
}

const seen = new Map();
/** Which of the five stamps can be earned with this gene: for each of STAMPS true or false. */
export function possible(template) {
  if (seen.has(template)) return seen.get(template);
  const out = [false, false, false, false, false], note = (type, pos, base) => {
    const e = classify(template, mutate(template, type, pos, base), type), i = STAMPS.indexOf(e);
    if (i > 0 || (i === 0 && type === "sub" && codonHit(template, 0, pos) >= 0)) out[i] = true;
  };
  for (let pos = 1; pos <= template.length; pos++) {
    for (const b of "ATGC") if (template[pos - 1] !== b) note("sub", pos, b);
    if (template.length > MIN_LEN) note("del", pos);
  }
  if (template.length < MAX_LEN) for (let pos = 0; pos <= template.length; pos++) for (const b of "ATGC") note("ins", pos, b);
  out[4] = out[3]; // a shifted frame can always be mended by undoing the change
  if (seen.size > 200) seen.clear();
  seen.set(template, out);
  return out;
}

/** Number of the codon (0 = AUG) that one change falls into, −1 when it lies outside the translated part. */
export function codonHit(before, type, pos) {
  const a = translate(transcribe(before)), at = type === 1 ? pos : pos - 1; // an insertion lands behind letter `pos`
  if (a.start < 0 || at < a.start + (type === 1 ? 1 : 0) || at >= a.start + 3 * a.codons.length) return -1;
  return Math.floor((at - a.start) / 3);
}

/** Which flags of the new chain differ from the old one: matched from the front and, where the old end is read again, from the back. */
export function differences(before, after) {
  const [a, b] = [translate(transcribe(before)).aminoAcids, translate(transcribe(after)).aminoAcids];
  let front = 0;
  while (front < a.length && front < b.length && a[front] === b[front]) front++;
  let back = 0;
  if (rescued(before, after)) while (back < a.length - front && back < b.length - front && a[a.length - 1 - back] === b[b.length - 1 - back]) back++;
  return b.map((_, i) => i >= front && i < b.length - back);
}

// ---------- RNA polymerase on a double strand ----------
/** The DNA of job 2, left to right. Upper strand 5'→3', lower strand 3'→5'. */
export const DUPLEX = { bottom: "AGTCTACGGTAC", top: codingOf("AGTCTACGGTAC") };
/** An enzyme on a strand reads it from its 3' end to its 5' end: +1 = to the right, −1 = to the left. */
export const readingWay = side => (side === "bottom" ? 1 : -1);
/** mRNA made from one of the two strands, written 5'→3'. */
export const messageFrom = side => (side === "bottom" ? transcribe(DUPLEX.bottom) : transcribe(reverse(DUPLEX.top)));
export const RIDE = 4; // letters to copy in the first task
export const RIDE_START = 4; // column where the crab waits in the first task

// ---------- how many letters make a word ----------
export const wordsOf = letters => 4 ** letters;
export const namedBy = letters => Math.min(AMINO.length, wordsOf(letters));

// ---------- tRNA ----------
/** What a tRNA carries, from its anticodon written 3'→5'; null where no ordinary tRNA exists. */
export function cargo(anti) {
  const aa = CODON_TABLE[anticodon(anti)];
  return aa === STOP ? null : aa;
}
/** Index of the first letter of the anticodon that does not pair with the codon, −1 if all three fit. */
export const misfit = (codon, anti) => [...codon].findIndex((b, i) => ANTI[b] !== anti[i]);
/** Three tRNAs that wait at the pier for `codon`, k = its number: the right one, one with the same letters, one turned round… */
export function offers(codon, k = 0) {
  const right = anticodon(codon);
  const list = CODON_TABLE[codon] === STOP ? [] : [right];
  const add = anti => { if (list.length < 3 && cargo(anti) && !list.includes(anti)) list.push(anti); };
  if (list.length) { add(codon); add(reverse(right)); }
  for (const i of [0, 2, 1]) for (const b of BASES) add(right.slice(0, i) + b + right.slice(i + 1));
  const turn = (k * 2 + BASES.indexOf(codon[0]) + BASES.indexOf(codon[1])) % 3;
  return [...list.slice(turn), ...list.slice(0, turn)];
}

// ---------- the last job ----------
/** Start of chain A of human insulin (Gly–Ile–Val–Glu–Gln) with a start and a stop codon added. */
export const INSULIN = "AUGGGCAUUGUGGAACAAUAG";
export const ORDER = 12; // chains
export const PER_NIGHT = 2; // chains that one ribosome finishes in a night: a rule of the game
export const MAX_COPIES = 4;
export const MAX_RIBOSOMES = 3; // on one copy
export const ribosomes = rows => rows.reduce((t, r) => t + r, 0);
export const chainsOf = rows => PER_NIGHT * ribosomes(rows);
/** Three different numbers to choose from, the right one among them. */
export function chainGuesses(rows) {
  const right = chainsOf(rows);
  const list = [right];
  for (const v of [PER_NIGHT * rows.length, ribosomes(rows), right + PER_NIGHT, right + 2 * PER_NIGHT]) if (list.length < 3 && !list.includes(v)) list.push(v);
  return list.sort((a, b) => a - b);
}

// ---------- state ----------
export const JOBS = ["copy", "strand", "word", "read", "typo", "night"];
const GENES = ["p1", "p2", "p3", "own"];
export const OWN = templateOf("GCAUGUUUGGAUGUUAAGG");
export const STAMPS = [0, 1, 2, 3, 5]; // effects to collect in job 5

export const QUESTIONS = {
  // [job, right answer]; the number is the code used in events
  qPair: { code: 1, right: "U" },
  qSame: { code: 2, right: "coding" },
  qWay: { code: 3, right: "right" },
  qStrand: { code: 4, right: "top" },
  qLen: { code: 5, right: "3" },
  qExtra: { code: 6, right: "share" },
  qStart: { code: 7, right: "aug" },
  qStop: { code: 8, right: "stop" },
  qWho: { code: 9, right: "same" },
};

export const initialState = () => ({
  job: "copy",
  gene: "p1",
  own: OWN,
  table: false,
  done: 0, // finished jobs, one bit each
  told: 0, // questions already answered by the experiment, one bit per code: reported once
  hits: 0, // job 5: kinds of effect already foreseen, one bit per code: reported once
  // 1: copy the gene
  made: 3, hand: 0, qPair: "", qSame: "", out: false,
  // 2: which strand
  task: 1, side: "bottom", went: 0, stuck: 0, qWay: "", qStrand: "",
  // 3: letters per word
  rollers: 1, printed: 0, qLen: "", qExtra: "",
  // 4: read the message
  placed: false, read: 0, ended: false, qStart: "", qStop: "",
  // 5: one letter wrong
  cur: PRESETS[0].template, turn: "edit", edits: 0, mutType: "sub", mutPos: 12, mutBase: "U", lastType: -1, lastPos: 0, lastEffect: -1, qEffect: -1, stamps: 0,
  // 6: a foreign ship and a long night
  sent: false, qWho: "", rows: [1], qMany: 0, chains: 0,
});

const int = (v, lo, hi, or = lo) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : or);
const one = (v, list, or) => (list.includes(v) ? v : or);
export const cleanTemplate = text =>
  String(text).toUpperCase().replace(/U/g, "T").replace(/[^ATGC]/g, "").slice(0, MAX_LEN);
const strand = (v, or, least = MIN_LEN) => { const t = typeof v === "string" ? cleanTemplate(v) : ""; return t.length >= least ? t : or; };

export const templateNow = s => PRESETS.find(p => p.value === s.gene)?.template ?? s.own;
export const mrnaNow = s => transcribe(templateNow(s));
export const jobDone = (s, job) => (s.done & (1 << JOBS.indexOf(job))) !== 0;
/** The crab has already copied the letters before the first A of the template: that is where the question waits. */
export const firstCopied = template => Math.max(0, template.indexOf("A"));

/** Start one job again; finished jobs stay finished. */
export function startJob(s, job) {
  s.job = one(job, JOBS, "copy");
  s.table = false;
  if (s.job === "copy") Object.assign(s, { made: firstCopied(templateNow(s)), hand: 0, qPair: "", qSame: "", out: false });
  if (s.job === "strand") Object.assign(s, { task: 1, side: "bottom", went: 0, stuck: 0, qWay: "", qStrand: "" });
  if (s.job === "word") Object.assign(s, { rollers: 1, printed: 0, qLen: "", qExtra: "" });
  if (s.job === "read") Object.assign(s, { placed: false, read: 0, ended: false, qStart: "", qStop: "" });
  if (s.job === "typo") Object.assign(s, { stamps: 0 }, freshGene(s));
  if (s.job === "night") Object.assign(s, { sent: false, qWho: "", rows: [1], qMany: 0, chains: 0 });
}
const freshGene = s => ({ cur: templateNow(s), mutPos: Math.min(s.mutPos, templateNow(s).length), turn: "edit", edits: 0, lastType: -1, lastPos: 0, lastEffect: -1, qEffect: -1 });

/** Another gene: the jobs that use it start again. Stamps already collected in job 5 stay. */
export function setGene(s, gene, own) {
  s.gene = one(gene, GENES, "p1");
  if (own !== undefined) s.own = strand(own, s.own, MIN_OWN);
  const { job, stamps } = s;
  for (const j of ["copy", "read", "typo"]) startJob(s, j);
  Object.assign(s, { job, stamps });
}

/** Host state is untrusted: keep only what fits together. */
export function sanitize(v, base) {
  const s = { ...base };
  const text = (k, list) => { s[k] = one(v[k], list, base[k]); };
  text("job", JOBS); text("gene", GENES);
  s.own = strand(v.own, base.own, MIN_OWN);
  s.table = v.table === true;
  s.done = int(v.done, 0, 63); s.told = int(v.told, 0, 4095); s.hits = int(v.hits, 0, 63);
  const t = templateNow(s), n = t.length;
  s.made = int(v.made, 0, n, firstCopied(t)); s.hand = int(v.hand, 0, n);
  text("qPair", ["", "A", "U", "G", "C", "T"]);
  s.qSame = s.made === n ? one(v.qSame, ["", "coding", "template", "none"], "") : "";
  s.out = v.out === true && s.qSame !== "";
  s.task = int(v.task, 1, 2, 1);
  text("qWay", ["", "left", "right", "both"]);
  if (s.task === 2 && !s.qWay) s.task = 1;
  s.qStrand = s.task === 2 ? one(v.qStrand, ["", "top", "bottom"], "") : "";
  s.side = s.task === 1 || !s.qStrand ? "bottom" : one(v.side, ["top", "bottom"], s.qStrand);
  s.went = !(s.task === 1 ? s.qWay : s.qStrand) || (s.task === 2 && s.side !== "top") ? 0 : int(v.went, 0, s.task === 1 ? DUPLEX.top.length - RIDE_START : DUPLEX.top.length);
  s.stuck = int(v.stuck, 0, 3);
  s.rollers = int(v.rollers, 1, 3, 1);
  text("qLen", ["", "1", "2", "3"]);
  s.printed = s.qLen ? int(v.printed, 0, 7) : 0;
  s.qExtra = (s.printed & 6) === 6 ? one(v.qExtra, ["", "share", "idle", "more"], "") : "";
  const tr = translate(transcribe(t));
  s.placed = v.placed === true && tr.start >= 0;
  s.read = s.placed ? int(v.read, 0, tr.aminoAcids.length) : 0;
  s.ended = v.ended === true && s.placed && s.read === tr.aminoAcids.length;
  text("qStart", ["", "aug", "first", "other"]);
  text("qStop", ["", "stop", "flag"]);
  s.cur = strand(v.cur, t);
  s.edits = int(v.edits, 0, 99);
  s.turn = one(v.turn, ["edit", "guess", "show"], "edit");
  s.mutType = one(v.mutType, ["sub", "ins", "del"], "sub");
  s.mutPos = int(v.mutPos, s.mutType === "ins" ? 0 : 1, s.cur.length, 1);
  s.mutBase = one(v.mutBase, ["A", "U", "G", "C"], "A");
  s.lastType = int(v.lastType, -1, 2, -1);
  s.lastPos = int(v.lastPos, 0, MAX_LEN);
  s.lastEffect = int(v.lastEffect, -1, 5, -1);
  s.qEffect = int(v.qEffect, -1, 6, -1);
  if (s.edits === 0) Object.assign(s, freshGene(s));
  else if (s.lastType < 0) Object.assign(s, { edits: 0 }, freshGene(s));
  else { // what the host says about the effect must be what the gene says
    s.lastEffect = judge(t, s.cur, s.edits, ["sub", "ins", "del"][s.lastType]);
    if (s.turn === "edit" && s.lastEffect !== 3) Object.assign(s, freshGene(s));
    if (s.turn === "show" && s.qEffect < 0) s.turn = "guess";
    if (s.turn !== "show") s.qEffect = -1;
  }
  s.stamps = int(v.stamps, 0, 31);
  s.sent = v.sent === true;
  text("qWho", ["", "same", "other", "none"]);
  if (s.sent && !s.qWho) s.sent = false;
  s.rows = Array.isArray(v.rows) && v.rows.length ? v.rows.slice(0, MAX_COPIES).map(r => int(r, 1, MAX_RIBOSOMES, 1)) : [1];
  s.qMany = int(v.qMany, 0, 99);
  s.chains = s.sent && int(v.chains, 0, 99) === chainsOf(s.rows) ? chainsOf(s.rows) : 0;
  return s;
}

/** The open question that must be answered before anything can be tried, or "". */
export function question(s) {
  if (s.job === "copy") return s.made === templateNow(s).length && !s.qSame ? "qSame" : "";
  if (s.job === "strand") return s.task === 1 ? (s.qWay ? "" : "qWay") : s.qStrand ? "" : "qStrand";
  if (s.job === "word") return !s.qLen ? "qLen" : (s.printed & 6) === 6 && !s.qExtra ? "qExtra" : "";
  if (s.job === "typo") return s.turn === "guess" ? (s.edits > 1 ? "qFrame" : "qEffect") : "";
  if (s.job === "night") return !s.qWho ? "qWho" : "";
  return "";
}

// ---------- job 1 ----------
export const copied = s => s.made === templateNow(s).length;
/** Put an RNA letter (or the DNA letter T) opposite the next letter of the template. */
export function placeLetter(s, letter) {
  if (s.job !== "copy" || copied(s)) return null;
  const base = templateNow(s)[s.made];
  if (base === "A" && !s.qPair) s.qPair = one(letter, ["A", "U", "G", "C", "T"], "A");
  if (letter !== PAIR[base]) return { right: false, base, position: s.made + 1 };
  s.made += 1;
  s.hand += 1;
  return { right: true, base, position: s.made };
}
export const HAND = 5; // letters by hand before the crab goes on by itself
const handNeeded = s => Math.min(HAND, templateNow(s).length - firstCopied(templateNow(s)));
export const canFinish = s => s.job === "copy" && s.hand >= HAND && !copied(s);
/** The crab copies one more letter by itself. */
export function autoLetter(s) {
  if (s.job !== "copy" || copied(s)) return false;
  s.made += 1;
  return true;
}
/** The copy leaves the nucleus; the gene stays and closes again. */
export function sendOut(s) {
  if (s.job !== "copy" || !s.qSame || s.out) return false;
  s.out = true;
  return true;
}

// ---------- job 2 ----------
/** Column of the crab: the next letter that it will copy. */
export const crabColumn = s => (s.task === 1 ? RIDE_START + s.went : DUPLEX.top.length - 1 - s.went);
export const rideLength = s => (s.task === 1 ? DUPLEX.top.length - RIDE_START : DUPLEX.top.length);
/** Pull the crab one column to the right (+1) or to the left (−1). True: a letter was added at the 3' end. */
export function ride(s, way) {
  if (s.job !== "strand" || question(s)) return null;
  if (way !== readingWay(s.side)) { s.stuck |= s.task; return false; }
  if (s.task === 2 && s.side !== "top") return null; // the promoter sends it to the left; to the right there is nothing to read
  if (s.went >= rideLength(s)) return null;
  s.went += 1;
  return true;
}
export const rideDone = s => (s.task === 1 ? s.went >= RIDE && (s.stuck & 1) !== 0 : s.side === "top" && s.went === rideLength(s));
export function changeStrand(s, side) {
  if (s.job !== "strand" || s.task !== 2 || !s.qStrand || s.went > 0 || side === s.side) return false;
  s.side = side;
  return true;
}
export function secondGene(s) {
  if (s.job !== "strand" || s.task !== 1 || !rideDone(s)) return false;
  Object.assign(s, { task: 2, side: "bottom", went: 0, qStrand: "" });
  return true;
}

// ---------- job 3 ----------
export const wasPrinted = (s, letters) => (s.printed & (1 << (letters - 1))) !== 0;
export function printWords(s) {
  if (s.job !== "word" || !s.qLen) return null;
  s.printed |= 1 << (s.rollers - 1);
  return { letters: s.rollers, words: wordsOf(s.rollers), named: namedBy(s.rollers) };
}

// ---------- job 4 ----------
export const readNow = s => translate(mrnaNow(s));
/** Letters over which the small subunit is set down, index from 0. */
export function placeRibosome(s, index) {
  if (s.job !== "read" || s.placed) return null;
  const mrna = mrnaNow(s), start = mrna.indexOf("AUG"), codon = mrna.slice(index, index + 3);
  const right = start >= 0 && index === start;
  if (!s.qStart) s.qStart = right ? "aug" : index === 0 ? "first" : "other";
  if (right) s.placed = true;
  return { right, codon, later: !right && codon === "AUG" };
}
/** The codon that waits in the ribosome; undefined when the message is over. */
export const codonNow = s => (s.placed && !s.ended ? readNow(s).codons[s.read] : undefined);
export function dock(s, anti) {
  const codon = codonNow(s);
  if (s.job !== "read" || !codon) return null;
  if (CODON_TABLE[codon] === STOP) { s.qStop ||= "flag"; return { right: false, codon, stop: true, at: 0 }; }
  const at = misfit(codon, anti);
  if (at >= 0) return { right: false, codon, stop: false, at, turned: misfit(codon, reverse(anti)) < 0 };
  s.read += 1;
  return { right: true, codon, amino: CODON_TABLE[codon] };
}
/** Let the chain go. Only a stop codon, or the end of the message, allows it. */
export function letGo(s) {
  if (s.job !== "read" || !s.placed || s.ended) return null;
  const codon = codonNow(s);
  if (codon && CODON_TABLE[codon] !== STOP) return { right: false, codon };
  if (codon) s.qStop ||= "stop";
  s.ended = true;
  return { right: true, codon };
}
export const LONG_ENOUGH = 3; // amino acids: a chain of one or two flags does not finish the job
export const canReadOn = s => s.job === "read" && s.read >= 4 && codonNow(s) !== undefined && CODON_TABLE[codonNow(s)] !== STOP;

// ---------- job 5 ----------
/** Effect code of the gene on the desk: one change is classified, several are asked only about the frame. */
function judge(original, cur, edits, type) {
  if (edits <= 1) return classify(original, cur, type);
  if (translate(transcribe(cur)).start < 0) return 4;
  return rescued(original, cur) ? 5 : 3;
}
/** Can the chosen change be made? Returns null if so, otherwise the reason. mutBase is the letter of the mRNA (coding strand). */
export function blocked(s) {
  const n = s.cur.length;
  if (s.mutType === "sub" && s.cur[s.mutPos - 1] === BACK[s.mutBase]) return "Chữ mới giống chữ cũ nên gene không đổi.";
  if (s.mutType === "ins" && n >= MAX_LEN) return `Gene ở đây dài tối đa ${MAX_LEN} cặp.`;
  if (s.mutType === "del" && n <= MIN_LEN) return `Gene ở đây cần ít nhất ${MIN_LEN} cặp.`;
  return null;
}
/** Change the gene. Returns { type, position } or null if it is blocked. The effect stays unsaid until the guess. */
export function applyMutation(s) {
  if (s.job !== "typo" || s.turn !== "edit" || s.mutPos < (s.mutType === "ins" ? 0 : 1) || s.mutPos > s.cur.length || blocked(s)) return null;
  s.cur = mutate(s.cur, s.mutType, s.mutPos, BACK[s.mutBase]);
  s.edits += 1;
  s.lastType = MUT_CODE[s.mutType];
  s.lastPos = s.mutPos;
  s.lastEffect = judge(templateNow(s), s.cur, s.edits, s.mutType);
  s.mutPos = Math.min(s.mutPos, s.cur.length);
  s.qEffect = -1;
  s.turn = "guess";
  return { type: s.lastType, position: s.lastPos };
}
export const guessRight = s =>
  s.turn === "show" && (s.edits > 1 ? s.qEffect === (s.lastEffect === 5 ? 5 : 6) : truths(templateNow(s), s.cur, ["sub", "ins", "del"][s.lastType]).includes(s.qEffect));
/** One change: guess 0 to 4. Several changes: 5 = the end is read right again, 6 = still wrong. */
export function guessEffect(s, guess) {
  if (s.job !== "typo" || s.turn !== "guess") return null;
  s.qEffect = int(guess, 0, 6);
  s.turn = "show";
  const right = guessRight(s);
  // "nothing changed" is worth a stamp only for a letter swapped inside a codon that is read: a silent mutation
  const i = s.lastEffect === 0 && (s.lastType !== 0 || codonHit(templateNow(s), 0, s.lastPos) < 0) ? -1 : STAMPS.indexOf(s.lastEffect);
  const fresh = i >= 0 && !(s.stamps & (1 << i));
  if (i >= 0) s.stamps |= 1 << i;
  return { right, effect: s.lastEffect, fresh };
}
export const canKeepFixing = s => s.job === "typo" && s.turn === "show" && s.lastEffect === 3;
export function keepFixing(s) {
  if (!canKeepFixing(s)) return false;
  s.turn = "edit";
  s.qEffect = -1;
  return true;
}
export function restoreGene(s) {
  if (s.job !== "typo" || s.edits === 0) return false;
  Object.assign(s, freshGene(s));
  return true;
}
export const stampCount = s => STAMPS.filter((_, i) => s.stamps & (1 << i)).length;

// ---------- job 6 ----------
export function sendGene(s) {
  if (s.job !== "night" || !s.qWho || s.sent) return false;
  s.sent = true;
  return true;
}
export function addCopy(s) {
  if (s.job !== "night" || !s.sent || s.rows.length >= MAX_COPIES) return false;
  s.rows = [...s.rows, 1];
  s.chains = 0; s.qMany = 0;
  return true;
}
/** One more ribosome on copy `row`; without a row, on the emptiest one. */
export function addRibosome(s, row = s.rows.indexOf(Math.min(...s.rows))) {
  if (s.job !== "night" || !s.sent || !(s.rows[row] < MAX_RIBOSOMES)) return false;
  s.rows = s.rows.map((r, i) => (i === row ? r + 1 : r));
  s.chains = 0; s.qMany = 0;
  return true;
}
export function clearRiver(s) {
  if (s.job !== "night" || !s.sent) return false;
  s.rows = [1]; s.chains = 0; s.qMany = 0;
  return true;
}
/** The night passes: how many chains are ready in the morning. */
export function runNight(s, guess) {
  if (s.job !== "night" || !s.sent || s.chains || !chainGuesses(s.rows).includes(guess)) return null;
  s.qMany = guess;
  s.chains = chainsOf(s.rows);
  return { copies: s.rows.length, ribosomes: ribosomes(s.rows), chains: s.chains, right: guess === s.chains };
}

// ---------- when is a job done ----------
export function jobMet(s, job = s.job) {
  if (job === "copy") return s.out && s.hand >= handNeeded(s);
  if (job === "strand") return s.task === 2 && rideDone(s);
  if (job === "word") return (s.printed & 6) === 6 && s.qExtra !== "";
  if (job === "read") return s.ended && readNow(s).stopped && s.read >= LONG_ENOUGH;
  if (job === "typo") return stampCount(s) === STAMPS.length;
  return s.sent && s.chains >= ORDER;
}

// ---------- words that say why: built from the sequences, so that a test can compare them with the model ----------
/** After placeLetter: `r` is its result. */
export function letterWords(s, letter, r) {
  const next = copied(s) ? "" : ` Tiếp theo là chữ ${templateNow(s)[s.made]} của mạch khuôn.`;
  if (r.right && r.base !== "A") return `${letter} khớp với ${r.base}.${next}`;
  if (r.right) return (s.qPair === "T" && s.made === firstCopied(templateNow(s)) + 1 ? "Đúng rồi, U khớp với A! T cũng khớp A, nhưng chỉ có trong DNA; RNA dùng U thay cho T." : "U khớp với A. RNA dùng U thay cho T.") + next;
  if (letter === "T") return r.base === "A" ? "Trong DNA, T đi với A. Nhưng RNA không có T: hãy tìm chữ thay cho T." : `T không khớp với ${r.base}, mà RNA cũng không có T. Nhìn khía của chữ ${r.base} rồi chọn lại.`;
  return `${letter} không khớp với ${r.base}: hai mép không khít. Nhìn khía của chữ ${r.base} rồi chọn lại.`;
}
/** After placeRibosome at letter `index` (from 0) went wrong. */
export function placeWords(s, index, r) {
  if (r.later) return "Đây cũng là AUG, nhưng ribosome dò từ đầu 5′ nên gặp một AUG khác trước.";
  return `${index === 0 ? "Không phải cứ ở đầu băng. " : ""}${r.codon} không phải bộ ba mở đầu. ${mrnaNow(s).includes("AUG") ? "Dò từ đầu 5′, tìm ba chữ A, U, G đứng liền nhau." : "Băng này lại không có AUG nào: thử gene khác nhé."}`;
}
/** After dock. */
export function dockWords(s, anti, r) {
  if (r.right) {
    const next = codonNow(s);
    return (s.read === 1 ? "Met là amino acid đầu tiên, tiểu phần lớn của ribosome lắp vào." : `${r.amino} nối vào chuỗi, ribosome nhích đúng ba chữ.`) + (next ? ` Tiếp theo là ${next}: kéo tRNA hay thả dây?` : " Băng không còn đủ ba chữ: thả dây cờ thôi.");
  }
  if (r.stop) return `${r.codon} là bộ ba kết thúc: không gọi amino acid nào và không tRNA nào khớp. Thả dây cờ ra thôi.`;
  if (r.turned) return `Đọc ngược thì ${anti} khớp ${r.codon}, nhưng tRNA nằm ngược chiều mRNA: đầu 3′ của nó phải ở phía đầu 5′ của mRNA.`;
  return `Chữ thứ ${r.at + 1} không khớp: theo nguyên tắc bổ sung, ${r.codon[r.at]} của mRNA đi với ${ANTI[r.codon[r.at]]}, còn tRNA này có ${anti[r.at]}.`;
}
/** After a change was tried out: what it did and why. */
export function verdict(s) {
  const old = templateNow(s), [a, b] = [translate(transcribe(old)), translate(transcribe(s.cur))], e = s.lastEffect;
  if (s.edits > 1) {
    const net = frameNet(old, s.cur), n = Math.abs(net);
    if (e === 5) return `${net ? `Sau AUG gene ${net < 0 ? "bớt" : "thêm"} cả thảy ${n} chữ, vừa tròn bộ ba` : "Thêm và bớt vừa bù nhau"}: khung đọc về đúng, phần cuối đọc như cũ.`;
    if (e === 4) return "Không còn AUG nào nên ribosome không bắt đầu được.";
    if (net % 3) return `Sau AUG gene đang ${net < 0 ? "thiếu" : "thừa"} ${n} chữ, không chia hết cho 3: khung đọc vẫn lệch.`;
    return b.stopped ? "Số chữ đã bù tròn bộ ba, nhưng ribosome không dừng ở chỗ cũ: phần cuối vẫn khác." : "Số chữ đã bù tròn bộ ba, nhưng ribosome không gặp bộ ba kết thúc nào.";
  }
  const c = codonHit(old, s.lastType, s.lastPos), from = a.codons[c], to = b.codons[c];
  if (e === 0) {
    if (a.start < 0) return "Gene này không có AUG nên trước hay sau khi sai đều không có dây cờ.";
    if (c < 0) return "Chỗ sai nằm ngoài đoạn được dịch nên dây cờ không đổi.";
    if (s.lastType) return "Chia lại bộ ba rồi mà dây cờ vẫn như cũ: không phải lỗi nào cũng làm đổi protein.";
    return CODON_TABLE[from] === STOP ? `${from} thành ${to}, vẫn là bộ ba kết thúc: dây cờ không đổi.` : `${from} thành ${to}, cả hai đều gọi ${CODON_TABLE[from]}: dây cờ không đổi. Đó là đột biến câm.`;
  }
  if (e === 1) {
    const sickle = s.gene === "p2" && from === "GAG" && to === "GUG" && c === 6;
    return `${from} thành ${to}: ${CODON_TABLE[from]} đổi thành ${CODON_TABLE[to]}. Đột biến sai nghĩa${sickle ? "; chính lỗi này gây bệnh hồng cầu hình liềm." : ", protein có thể hỏng hoặc vẫn làm việc."}`;
  }
  if (e === 2) return `${from} thành ${to}, bộ ba kết thúc: dây đứt sớm, chỉ còn ${b.aminoAcids.length} trên ${a.aminoAcids.length} cờ. Đột biến vô nghĩa.`;
  if (e === 3) return `${s.lastType === 1 ? "Thêm" : "Mất"} một cặp: từ chỗ đó các bộ ba bị chia lại, khung đọc lệch. Đột biến dịch khung.${b.stopped ? "" : " Đọc hết băng mà chưa gặp bộ ba kết thúc."}`;
  if (a.start < 0) return "Lỗi này tạo ra một AUG nên ribosome bắt đầu được: có dây cờ mới.";
  if (b.start < 0) return "Mất AUG mở đầu nên ribosome không bắt đầu được: không có dây cờ.";
  if (s.lastType ? ![0, s.lastType === 1 ? 1 : -1].includes(b.start - a.start) : b.start !== a.start) return "Bộ ba mở đầu đổi chỗ: ribosome bắt đầu từ một AUG khác, dây cờ khác đi.";
  return `${from} thành ${to}, không còn là bộ ba kết thúc: ribosome đọc quá chỗ dừng, dây cờ dài thêm.`;
}
const KINDS = ["không đổi", "đổi một cờ", "đứt sớm", "lệch khung", "cứu khung"];
const HINTS = ["thử thay chữ thứ ba của một bộ ba.", "thử thay một chữ, để ý bảng mã xem nó gọi amino acid nào.", "tìm bộ ba chỉ khác UAA, UAG hoặc UGA một chữ.", "thử thêm hoặc mất một cặp ở giữa gene.", "khi khung đang lệch, bấm Sửa tiếp, thêm hoặc bớt cho tròn 3 chữ."];
/** What to try next in job 5: a kind of mistake that this gene can really show; "" when all five are collected. */
export function hint(s) {
  const open = STAMPS.map((_, i) => i).filter(i => !(s.stamps & (1 << i))), can = possible(templateNow(s));
  if (!open.length) return "";
  const i = open.find(k => can[k]);
  return i === undefined ? `Còn thiếu “${KINDS[open[0]]}”, mà gene này không làm được. Đổi gene khác trong phần Tuỳ chỉnh, dấu đã có vẫn còn.` : `Còn thiếu “${KINDS[i]}”: ${HINTS[i]}`;
}
