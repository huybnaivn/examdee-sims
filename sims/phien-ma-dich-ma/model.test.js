import test from "node:test";
import assert from "node:assert/strict";
import {
  AMINO, BASES, CODONS, CODON_TABLE, DUPLEX, EFFECTS, HAND, INSULIN, JOBS, LONG_ENOUGH, MAX_COPIES, MAX_LEN, MAX_RIBOSOMES, MIN_LEN, MUTATIONS, MUT_CODE,
  ORDER, OWN, PER_NIGHT, PRESETS, QUESTIONS, RIDE, STAMPS, STOP, STOPS,
  addCopy, addRibosome, anticodon, applyMutation, autoLetter, blocked, canFinish, canKeepFixing, canReadOn, cargo, chainGuesses, chainsOf, changeStrand,
  classify, cleanTemplate, clearRiver, codingOf, codonHit, codonNow, codonsOf, copied, crabColumn, differences, dnaPair, dock, dockWords, firstCopied,
  frameNet, guessEffect, guessRight, hint, initialState, jobDone, jobMet, keepFixing, letGo, letterWords, messageFrom, misfit, mrnaNow, mutate, namedBy,
  offers, placeLetter, placeRibosome, placeWords, possible, printWords, question, readNow, readingWay, rescued, restoreGene, ribosomes, ride, rideDone,
  rideLength, rnaFor, runNight, sanitize, secondGene, sendGene, sendOut, setGene, stampCount, startJob, templateNow, templateOf, transcribe, translate,
  truths, verdict, wasPrinted, wordsOf,
} from "./model.js";

/** Seeded random numbers (mulberry32). */
const seeded = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const at = (job, more = {}) => { const s = initialState(); startJob(s, job); return Object.assign(s, more); };
const TYPES = ["sub", "ins", "del"];
/** Every single change of a gene, as [type, position, letter of the mRNA]. */
function* changes(template) {
  for (let pos = 1; pos <= template.length; pos++) {
    for (const b of "AUGC") if (rnaFor(template[pos - 1]) !== b) yield ["sub", pos, b];
    if (template.length > MIN_LEN) yield ["del", pos, "A"];
  }
  if (template.length < MAX_LEN) for (let pos = 0; pos <= template.length; pos++) for (const b of "AUGC") yield ["ins", pos, b];
}
/** A plain reader that shares no code with the model: strings in, strings out. */
function readPlain(mrna) {
  const m = /AUG(?:...)*/.exec(mrna);
  if (!m) return { chain: null, stop: null, end: -1 };
  const words = m[0].match(/.../g), k = words.findIndex(w => ["UAA", "UAG", "UGA"].includes(w));
  const read = k < 0 ? words : words.slice(0, k);
  return { chain: read.map(w => CODON_TABLE[w]), stop: k < 0 ? null : words[k], words: k < 0 ? words : words.slice(0, k + 1), end: k < 0 ? -1 : mrna.length - m.index - 3 * (k + 1) };
}
const randomGene = (r, n) => Array.from({ length: n }, () => "ATGC"[Math.floor(r() * 4)]).join("");

test("complementary pairing: A→U, T→A, G→C, C→G", () => {
  assert.equal(transcribe("ATGC"), "UACG");
  assert.equal(transcribe("TACAAACCCATT"), "AUGUUUGGGUAA");
  assert.equal(templateOf(transcribe("GATTACA")), "GATTACA");
  assert.equal(anticodon("AUG"), "UAC");
});

test("codon table: 64 codons, 20 amino acids, start AUG, three stop codons", () => {
  const codons = Object.keys(CODON_TABLE);
  assert.equal(codons.length, 64);
  assert.ok(codons.every(c => /^[UCAG]{3}$/.test(c)));
  assert.deepEqual(codons.filter(c => CODON_TABLE[c] === STOP).sort(), ["UAA", "UAG", "UGA"]);
  assert.equal(new Set(Object.values(CODON_TABLE).filter(a => a !== STOP)).size, 20);
  assert.equal(CODON_TABLE.AUG, "Met");
  assert.deepEqual(codons.filter(c => CODON_TABLE[c] === "Met"), ["AUG"]);
  assert.deepEqual(codons.filter(c => CODON_TABLE[c] === "Trp"), ["UGG"]);
  const count = aa => codons.filter(c => CODON_TABLE[c] === aa).length;
  assert.deepEqual([count("Leu"), count("Ser"), count("Arg"), count("Ile"), count("Gly")], [6, 6, 6, 3, 4]);
  const spot = { UUU: "Phe", GAG: "Glu", GUG: "Val", AAA: "Lys", CAU: "His", UGU: "Cys", GCC: "Ala", CCU: "Pro", ACU: "Thr", AAU: "Asn", GAU: "Asp", CAA: "Gln", UAU: "Tyr" };
  for (const [c, aa] of Object.entries(spot)) assert.equal(CODON_TABLE[c], aa, c);
});

test("reading frame starts at the first AUG and stops at a stop codon", () => {
  const t = translate("GGAUGAAAUAGCCCUGA");
  assert.equal(t.start, 2);
  assert.deepEqual(t.codons, ["AUG", "AAA", "UAG"]);
  assert.deepEqual(t.aminoAcids, ["Met", "Lys"]);
  assert.equal(t.stopped, true);
  // preset 3: a second AUG out of frame is not a start
  const p3 = translate(PRESETS[2].mrna);
  assert.deepEqual(p3.aminoAcids, ["Met", "His", "Gly", "Ile", "Ala"]);
  assert.equal(p3.stopped, true);
  // no stop codon: translation runs off the end, no start: nothing
  assert.deepEqual(translate("AUGUUUCC"), { start: 0, codons: ["AUG", "UUU"], aminoAcids: ["Met", "Phe"], stopped: false });
  assert.deepEqual(translate("CCCGGG").codons, []);
});

test("presets translate as described", () => {
  assert.deepEqual(translate(PRESETS[0].mrna).aminoAcids, ["Met", "Ala", "Ser", "Lys", "Trp"]);
  assert.deepEqual(translate(PRESETS[1].mrna).aminoAcids, ["Met", "Val", "His", "Leu", "Thr", "Pro", "Glu", "Glu", "Lys"]);
  for (const p of PRESETS) assert.equal(transcribe(p.template), p.mrna);
});

test("each mutation type is classified correctly", () => {
  const g = PRESETS[0].template; // mRNA CA AUG GCU UCA AAG UGG UAA CU
  const sub = (pos, base) => classify(g, mutate(g, "sub", pos, base), "sub");
  assert.equal(sub(11, "C"), 0); // UCA → UCG, still Ser: silent
  assert.equal(sub(1, "A"), 0); // before the start codon
  assert.equal(sub(7, "A"), 1); // GCU → GUU, Ala → Val: missense
  assert.equal(sub(12, "A"), 2); // AAG → UAG: nonsense
  assert.equal(sub(17, "T"), 2); // UGG → UGA: nonsense
  assert.equal(sub(4, "T"), 4); // AUG → AAG: start codon lost
  assert.equal(sub(18, "C"), 4); // UAA → GAA: stop codon lost
  assert.equal(sub(20, "C"), 0); // UAA → UAG, still a stop: silent
  assert.equal(classify(g, mutate(g, "ins", 8, "A"), "ins"), 3);
  assert.equal(classify(g, mutate(g, "del", 10, "A"), "del"), 3);
  assert.equal(classify(g, mutate(g, "del", 22, "A"), "del"), 0); // after the stop codon
  // sickle-cell: GAG → GUG, Glu → Val
  const hb = PRESETS[1].template;
  const hbs = mutate(hb, "sub", 22, "A");
  assert.equal(classify(hb, hbs, "sub"), 1);
  assert.equal(translate(transcribe(hbs)).aminoAcids[6], "Val");
});

test("the code agrees with a table written the other way round, and the counts pupils are told are right", () => {
  const by = {
    Ala: "GCU GCC GCA GCG", Arg: "CGU CGC CGA CGG AGA AGG", Asn: "AAU AAC", Asp: "GAU GAC", Cys: "UGU UGC", Gln: "CAA CAG", Glu: "GAA GAG", Gly: "GGU GGC GGA GGG",
    His: "CAU CAC", Ile: "AUU AUC AUA", Leu: "UUA UUG CUU CUC CUA CUG", Lys: "AAA AAG", Met: "AUG", Phe: "UUU UUC", Pro: "CCU CCC CCA CCG",
    Ser: "UCU UCC UCA UCG AGU AGC", Thr: "ACU ACC ACA ACG", Trp: "UGG", Tyr: "UAU UAC", Val: "GUU GUC GUA GUG", [STOP]: "UAA UAG UGA",
  };
  for (const [aa, list] of Object.entries(by)) assert.deepEqual([...codonsOf(aa)].sort(), list.split(" ").sort(), aa);
  assert.equal(AMINO.length, 20);
  assert.equal(CODONS.length - STOPS.length, 61);
  assert.equal(new Set(CODONS).size, 64);
  assert.equal([...BASES].sort().join(""), "ACGU");
});

test("two strands and one copy: mRNA is the coding strand with U for T, and complementary to the template", () => {
  const r = seeded(1);
  for (let i = 0; i < 300; i++) {
    const t = randomGene(r, 3 + Math.floor(r() * 34)), m = transcribe(t), code = codingOf(t);
    assert.equal(m, code.replaceAll("T", "U"));
    assert.equal(templateOf(m), t);
    assert.equal(codingOf(code), t);
    assert.ok(!m.includes("T"));
    [...t].forEach((b, k) => { assert.equal(rnaFor(b), m[k]); assert.equal(dnaPair(b), code[k]); });
  }
});

test("anticodons: antiparallel, never against a stop codon, and the three offers hold exactly one right tRNA", () => {
  for (const codon of CODONS) {
    const right = anticodon(codon), stop = STOPS.includes(codon);
    assert.equal(anticodon(right), codon);
    assert.equal(misfit(codon, right), -1);
    assert.equal(cargo(right), stop ? null : CODON_TABLE[codon]);
    for (let k = 0; k < 6; k++) {
      const list = offers(codon, k);
      assert.equal(new Set(list).size, 3, codon);
      assert.ok(list.every(cargo), `${codon}: every tRNA carries something`);
      assert.equal(list.filter(a => misfit(codon, a) < 0).length, stop ? 0 : 1);
    }
  }
  const places = new Set(CODONS.flatMap(c => [0, 1, 2].map(k => offers(c, k).indexOf(anticodon(c)))));
  assert.deepEqual([...places].sort(), [-1, 0, 1, 2]); // the right one does not always wait in the same place
});

test("mutate edits one nucleotide pair and leaves the rest alone", () => {
  assert.equal(mutate("ATGC", "sub", 2, "C"), "ACGC");
  assert.equal(mutate("ATGC", "ins", 2, "C"), "ATCGC");
  assert.equal(mutate("ATGC", "ins", 0, "C"), "CATGC");
  assert.equal(mutate("ATGC", "del", 2, "C"), "AGC");
  assert.deepEqual(Object.keys(MUTATIONS).map(k => MUT_CODE[k]), [0, 1, 2]);
  assert.equal(EFFECTS.length, 6);
});

test("losing or adding a letter inside AUG is a lost start, not a shifted frame", () => {
  const g = PRESETS[0].template;
  assert.equal(classify(g, mutate(g, "del", 4), "del"), 4); // AUG → AG…
  assert.equal(classify(g, mutate(g, "ins", 4, "A"), "ins"), 4); // AUG → AUUG
  assert.equal(classify(g, mutate(g, "ins", 4, "C"), "ins"), 3); // a G behind AU: AUG is still there, all that follows is shifted
  assert.equal(classify(g, mutate(g, "ins", 1, "C"), "ins"), 0); // in front of AUG: the frame moves along with AUG
  assert.equal(classify(g, mutate(g, "del", 1), "del"), 0);
});

test("effects of every single change agree with a plain reader", () => {
  const r = seeded(7), genes = [...PRESETS.map(p => p.template), OWN];
  for (let i = 0; i < 40; i++) genes.push(templateOf("GC" + "AUG") + randomGene(r, 12 + Math.floor(r() * 15)));
  const met = new Set();
  for (const g of genes) for (const [type, pos, b] of changes(g)) {
    const after = mutate(g, type, pos, templateOf(b)), e = classify(g, after, type), [x, y] = [readPlain(transcribe(g)), readPlain(transcribe(after))];
    met.add(e);
    const same = x.chain?.join() === y.chain?.join() && !x.stop === !y.stop;
    assert.equal(e === 0, same, `${g} ${type} ${pos} ${b}`);
    if (e === 1) assert.equal(x.chain.filter((a, k) => a !== y.chain[k]).length, 1);
    if (e === 1) assert.equal(x.chain.length, y.chain.length);
    if (e === 2) { assert.ok(y.chain.length < x.chain.length && y.stop); assert.equal(type, "sub"); assert.equal(x.chain.slice(0, y.chain.length).join(), y.chain.join()); }
    if (e === 3) { assert.notEqual(type, "sub"); assert.equal(Math.abs(frameNet(g, after)), 1); }
    assert.ok(truths(g, after, type).includes(e));
    if (type === "sub" && e < 3) assert.equal(rescued(g, after), x.chain != null && x.end === y.end && !x.stop === !y.stop);
    const marks = differences(g, after);
    assert.equal(marks.length, y.chain?.length ?? 0);
    if (e === 1) assert.deepEqual(marks.map((m, k) => m && k).filter(k => k !== false), [x.chain.findIndex((a, k) => a !== y.chain[k])]);
    if (e === 0 || e === 2) assert.ok(marks.every(m => !m));
  }
  assert.deepEqual([...met].sort(), [0, 1, 2, 3, 4]);
});

test("a net change of three letters after AUG brings the end back into frame, one or two letters do not", () => {
  const g = PRESETS[0].template, less = n => { let t = g; for (let i = 0; i < n; i++) t = mutate(t, "del", 6); return t; };
  assert.deepEqual([1, 2, 3].map(n => rescued(g, less(n))), [false, false, true]);
  assert.deepEqual(readPlain(transcribe(less(3))).chain, ["Met", "Ser", "Lys", "Trp"]);
  const back = mutate(mutate(g, "ins", 6, "A"), "del", 9);
  assert.equal(frameNet(g, back), 0);
  assert.equal(rescued(g, back), true);
});

test("possible(): the stamps a gene can give are exactly those that trying every change gives", () => {
  const genes = [...PRESETS.map(p => p.template), OWN, "GGGGGGGGGGGG", templateOf("AUGAUGAUGAUG")];
  for (const g of genes) {
    const got = [false, false, false, false];
    for (const [type, pos, b] of changes(g)) {
      const s = at("typo", { gene: "own", own: g, cur: g, mutType: type, mutPos: pos, mutBase: b });
      assert.ok(applyMutation(s));
      guessEffect(s, 0);
      STAMPS.forEach((_, i) => { if (s.stamps & (1 << i)) got[i] = true; });
    }
    assert.deepEqual(possible(g).slice(0, 4), got, g);
    assert.equal(possible(g)[4], got[3]);
  }
  assert.deepEqual(possible(PRESETS[0].template), [true, true, true, true, true]);
  assert.equal(possible(PRESETS[2].template)[2], false); // so the hint must send the learner to another gene
  const s = at("typo"); setGene(s, "p3"); s.stamps = 0b11011;
  assert.match(hint(s), /Đổi gene khác/);
  setGene(s, "p1");
  assert.equal(s.stamps, 0b11011); // and what was collected is kept
  assert.match(hint(s), /đứt sớm/);
  s.stamps = 31;
  assert.equal(hint(s), "");
});

test("job 1: the copy grows letter by letter, T is refused, and the job needs own work, the comparison and the way out", () => {
  const s = at("copy"), m = mrnaNow(s);
  assert.equal(s.made, firstCopied(templateNow(s)));
  assert.equal(templateNow(s)[s.made], "A");
  let r = placeLetter(s, "T");
  assert.equal(r.right, false); assert.equal(s.qPair, "T"); assert.match(letterWords(s, "T", r), /RNA không có T/);
  r = placeLetter(s, "U");
  assert.equal(r.right, true); assert.equal(s.qPair, "T"); // the first guess stays
  while (s.hand < HAND) { assert.equal(canFinish(s), false); for (const b of "AGCT") if (b !== m[s.made]) assert.equal(placeLetter(s, b).right, false); assert.ok(placeLetter(s, m[s.made]).right); }
  assert.ok(canFinish(s));
  assert.equal(question(s), "");
  while (!copied(s)) assert.ok(autoLetter(s));
  assert.equal(autoLetter(s), false);
  assert.equal(question(s), "qSame");
  assert.equal(sendOut(s), false); // answer first
  s.qSame = "none";
  assert.equal(jobMet(s), false);
  assert.ok(sendOut(s)); assert.ok(jobMet(s));
  assert.equal(sendOut(s), false);
  assert.equal(jobMet({ ...s, hand: 2 }), false); // the crab did it alone
});

test("job 2: a strand is read from 3′ to 5′ only, so the way depends on the strand", () => {
  assert.equal(DUPLEX.top, codingOf(DUPLEX.bottom));
  assert.deepEqual([readingWay("bottom"), readingWay("top")], [1, -1]);
  assert.equal(messageFrom("bottom"), DUPLEX.top.replaceAll("T", "U"));
  assert.equal(messageFrom("top"), [...DUPLEX.bottom].reverse().join("").replaceAll("T", "U")); // read from right to left
  const s = at("strand");
  assert.equal(ride(s, 1), null); // guess first
  s.qWay = "left";
  assert.equal(ride(s, -1), false); assert.equal(s.went, 0);
  for (let i = 0; i < RIDE; i++) { assert.equal(rideDone(s), false); assert.equal(ride(s, 1), true); }
  assert.ok(rideDone(s)); assert.equal(rideDone({ ...s, stuck: 0 }), false); // both ways must be tried
  assert.equal(jobMet(s), false);
  while (ride(s, 1)); assert.equal(s.went, rideLength(s)); assert.equal(crabColumn(s), DUPLEX.top.length);
  assert.ok(secondGene(s)); assert.equal(question(s), "qStrand");
  s.qStrand = "bottom";
  assert.equal(ride(s, -1), false); assert.equal(ride(s, 1), null); // the lower strand cannot be read to the left
  assert.ok(changeStrand(s, "top"));
  for (let i = 0; i < DUPLEX.top.length; i++) { assert.equal(jobMet(s), false); assert.equal(ride(s, -1), true); }
  assert.equal(ride(s, -1), null); assert.ok(jobMet(s)); assert.equal(changeStrand(s, "bottom"), false);
});

test("job 3: 4, 16, 64 names; only three letters are enough for 20 amino acids", () => {
  assert.deepEqual([1, 2, 3].map(wordsOf), [4, 16, 64]);
  assert.deepEqual([1, 2, 3].map(namedBy), [4, 16, 20]);
  const s = at("word");
  assert.equal(printWords(s), null);
  s.qLen = "2"; s.rollers = 3;
  assert.deepEqual(printWords(s), { letters: 3, words: 64, named: 20 });
  assert.equal(question(s), ""); // three letters alone do not show that two are too few
  s.rollers = 2; printWords(s);
  assert.ok(wasPrinted(s, 2)); assert.equal(wasPrinted(s, 1), false);
  assert.equal(question(s), "qExtra"); assert.equal(jobMet(s), false);
  s.qExtra = "idle"; assert.ok(jobMet(s));
});

test("job 4: start at the first AUG, one matching tRNA after another, let go only at a stop codon", () => {
  for (const p of PRESETS) {
    const s = at("read"); setGene(s, p.value);
    const m = p.mrna, want = readPlain(m);
    for (let i = 0; i + 3 <= m.length; i++) if (i !== m.indexOf("AUG")) {
      const r = placeRibosome(s, i), say = placeWords(s, i, r);
      assert.equal(r.right, false); assert.equal(s.placed, false);
      assert.equal(/Đây cũng là AUG/.test(say), m.slice(i, i + 3) === "AUG");
      if (!r.later) assert.ok(say.includes(`${m.slice(i, i + 3)} không phải`));
    }
    assert.equal(s.qStart, m.startsWith("AUG") ? "other" : "first");
    assert.equal(dock(s, "UAC"), null);
    assert.ok(placeRibosome(s, m.indexOf("AUG")).right);
    want.chain.forEach((aa, k) => {
      const codon = codonNow(s);
      assert.equal(codon, want.words[k]);
      assert.equal(letGo(s).right, false);
      for (const a of offers(codon, k)) if (misfit(codon, a) >= 0) {
        const r = dock(s, a), say = dockWords(s, a, r);
        assert.equal(r.right, false);
        if (r.turned) assert.equal([...a].reverse().join(""), anticodon(codon)); else assert.ok(say.includes(`Chữ thứ ${r.at + 1}`) && codon[r.at] !== undefined && anticodon(codon)[r.at] !== a[r.at]);
      }
      assert.equal(s.read, k);
      const r = dock(s, anticodon(codon));
      assert.equal(r.amino, aa);
      assert.ok(dockWords(s, anticodon(codon), r).includes(codonNow(s)));
    });
    assert.equal(canReadOn(s), false);
    assert.equal(jobMet(s), false);
    const r = dock(s, offers(want.stop, 0)[0]);
    assert.ok(r.stop); assert.match(dockWords(s, "", r), new RegExp(`^${want.stop} là bộ ba kết thúc`)); assert.equal(s.qStop, "flag");
    assert.ok(letGo(s).right); assert.equal(s.qStop, "flag");
    assert.equal(jobMet(s), want.chain.length >= LONG_ENOUGH);
    assert.equal(letGo(s), null);
  }
  const s = at("read"); setGene(s, "own", templateOf("GGAUGUUUCCCGGGA")); // no stop codon: the message runs out, the job is not done
  placeRibosome(s, 2);
  while (codonNow(s)) dock(s, anticodon(codonNow(s)));
  assert.equal(s.read, 4); assert.ok(letGo(s).right); assert.equal(s.qStop, ""); assert.equal(jobMet(s), false);
});

test("job 5: guess comes before the result, five kinds of stamp, and the job is met only with all five", () => {
  const s = at("typo"), change = (type, pos, base) => { Object.assign(s, { mutType: type, mutPos: pos, mutBase: base }); return applyMutation(s); };
  assert.equal(change("sub", 11, "A"), null); assert.match(blocked(s), /giống chữ cũ/);
  assert.deepEqual(change("sub", 11, "G"), { type: 0, position: 11 }); // UCA → UCG, Ser → Ser
  assert.equal(s.turn, "guess"); assert.equal(stampCount(s), 0); assert.equal(change("sub", 12, "U"), null);
  assert.deepEqual(guessEffect(s, 1), { right: false, effect: 0, fresh: true }); assert.equal(guessEffect(s, 0), null);
  assert.equal(guessRight(s), false);
  restoreGene(s); assert.equal(s.cur, templateNow(s));
  change("sub", 1, "G"); assert.equal(guessEffect(s, 0).fresh, false); restoreGene(s); // outside the translated part: no stamp
  change("sub", 7, "U"); assert.deepEqual(guessEffect(s, 1), { right: true, effect: 1, fresh: true }); assert.equal(canKeepFixing(s), false); restoreGene(s);
  change("sub", 12, "U"); assert.equal(guessEffect(s, 2).effect, 2); restoreGene(s);
  change("del", 7); assert.equal(guessEffect(s, 3).effect, 3); assert.equal(stampCount(s), 4); assert.equal(jobMet(s), false);
  assert.ok(keepFixing(s)); change("del", 7); assert.deepEqual(guessEffect(s, 5), { right: false, effect: 3, fresh: false });
  assert.ok(keepFixing(s)); change("del", 6); assert.deepEqual(guessEffect(s, 5), { right: true, effect: 5, fresh: true });
  assert.ok(jobMet(s));
  const long = at("typo", { gene: "own", own: "A".repeat(MAX_LEN), cur: "A".repeat(MAX_LEN), mutType: "ins" });
  assert.match(blocked(long), /tối đa/);
  assert.match(blocked({ ...long, mutType: "del", cur: "AAA" }), /ít nhất/);
});

test("the sentence after every single change is true, for all presets and many random genes", () => {
  const r = seeded(11), genes = PRESETS.map(p => [p.value, p.template]).concat([["own", OWN], ["own", "GGGGGGGGGGGG"]]);
  for (let i = 0; i < 60; i++) genes.push(["own", randomGene(r, 2) + "TAC" + randomGene(r, 8 + Math.floor(r() * 20))]);
  const kinds = new Set();
  for (const [gene, g] of genes) for (const [type, pos, b] of changes(g)) {
    const s = at("typo", { gene, own: g, cur: g, mutType: type, mutPos: pos, mutBase: b });
    applyMutation(s); guessEffect(s, 0);
    const say = verdict(s), [x, y] = [readPlain(transcribe(g)), readPlain(transcribe(s.cur))], note = `${gene} ${g} ${type} ${pos} ${b}: ${say}`;
    kinds.add(say.replace(/[AUGC]{3}|[A-Z][a-z]{2}\b|\d+/g, "#"));
    assert.ok(!/undefined|NaN|null|KT/.test(say), note);
    const same = x.chain?.join() === y.chain?.join() && !x.stop === !y.stop, lens = [x.chain?.length ?? 0, y.chain?.length ?? 0];
    if (/không đổi|vẫn như cũ|đều không có dây/.test(say)) assert.ok(same, note); else assert.ok(!same, note);
    const swap = /^([AUGC]{3}) thành ([AUGC]{3})/.exec(say);
    if (swap) { const k = codonHit(g, 0, pos); assert.equal(x.words[k], swap[1], note); assert.equal(y.words[k], swap[2], note); assert.equal(type, "sub"); }
    if (/đột biến câm/.test(say)) assert.ok(swap && CODON_TABLE[swap[1]] === CODON_TABLE[swap[2]], note);
    const other = /: (\w{3}) đổi thành (\w{3})\./.exec(say);
    if (other) assert.deepEqual([other[1], other[2]], [CODON_TABLE[swap[1]], CODON_TABLE[swap[2]]], note);
    if (/hồng cầu hình liềm/.test(say)) assert.ok(gene === "p2" && x.chain[6] === "Glu" && y.chain[6] === "Val", note);
    const cut = /còn (\d+) trên (\d+) cờ/.exec(say);
    if (cut) assert.deepEqual([+cut[1], +cut[2]], [lens[1], lens[0]], note);
    if (/chưa gặp bộ ba kết thúc/.test(say)) assert.equal(y.stop, null, note); else if (/dịch khung/.test(say)) assert.ok(y.stop, note);
    if (/dài thêm/.test(say)) assert.ok(lens[1] > lens[0] && STOPS.includes(swap[1]), note);
    if (/tạo ra một AUG/.test(say)) assert.ok(!x.chain && y.chain, note);
    if (/không có dây cờ\.$/.test(say)) assert.equal(y.chain, null, note);
    if (/một AUG khác/.test(say)) assert.ok(x.chain && y.chain, note);
  }
  assert.ok(kinds.size >= 13, [...kinds].join("\n"));
});

test("the sentence after several changes is true", () => {
  const r = seeded(23), seenKinds = new Set();
  for (let i = 0; i < 6000; i++) {
    const p = i % 4 ? PRESETS[i % 3] : { value: "own", template: "GTAC" + randomGene(r, 10 + Math.floor(r() * 20)) };
    const s = at("typo", { gene: p.value, own: p.template, cur: p.template });
    for (let k = 0; k < 6; k++) {
      Object.assign(s, { mutType: TYPES[Math.floor(r() * 3)], mutPos: 1 + Math.floor(r() * s.cur.length), mutBase: "AUGC"[Math.floor(r() * 4)] });
      if (!applyMutation(s)) break;
      guessEffect(s, s.edits > 1 ? 5 : 3);
      if (s.edits > 1) {
        const say = verdict(s), [x, y] = [readPlain(transcribe(p.template)), readPlain(transcribe(s.cur))], n = /cả thảy (\d+) chữ|(?:thiếu|thừa) (\d+) chữ/.exec(say), note = `${p.template} → ${s.cur}: ${say}`;
        const net = y.chain && x.chain ? s.cur.length - transcribe(s.cur).indexOf("AUG") - (p.template.length - transcribe(p.template).indexOf("AUG")) : null;
        seenKinds.add(say.replace(/\d+/, "#"));
        if (n) { assert.equal(Math.abs(net), +(n[1] ?? n[2]), note); assert.equal(/bớt cả|thiếu/.test(say), net < 0, note); }
        if (/bù nhau/.test(say)) assert.equal(net, 0, note);
        if (/đọc về đúng/.test(say)) { assert.ok(net % 3 === 0, note); assert.equal(x.end, y.end, note); assert.equal(x.words.at(-1), x.stop ?? x.words.at(-1)); }
        if (/đọc như cũ/.test(say)) assert.equal(guessRight(s), true, note); else assert.equal(guessRight(s), false, note);
        if (/vẫn lệch/.test(say)) assert.notEqual(net % 3, 0, note);
        if (/không dừng ở chỗ cũ/.test(say)) assert.ok(net % 3 === 0 && y.stop && x.end !== y.end, note);
        if (/không gặp bộ ba kết thúc nào/.test(say)) assert.ok(net % 3 === 0 && !y.stop, note);
        if (/Không còn AUG/.test(say)) assert.equal(y.chain, null, note);
      }
      if (!keepFixing(s)) break;
    }
  }
  assert.ok(seenKinds.size >= 7, [...seenKinds].join("\n"));
});

test("job 6: one gene, more copies and more ribosomes give more chains; twelve finish the order", () => {
  assert.deepEqual(readPlain(INSULIN).chain, ["Met", "Gly", "Ile", "Val", "Glu", "Gln"]);
  assert.ok(translate(INSULIN).stopped);
  const s = at("night");
  assert.equal(sendGene(s), false); s.qWho = "none"; assert.equal(addCopy(s), false); assert.ok(sendGene(s));
  assert.deepEqual(chainGuesses(s.rows).includes(PER_NIGHT), true);
  assert.equal(runNight(s, 99), null);
  assert.deepEqual(runNight(s, PER_NIGHT), { copies: 1, ribosomes: 1, chains: 2, right: true });
  assert.equal(jobMet(s), false); assert.equal(runNight(s, PER_NIGHT), null);
  while (addRibosome(s)); assert.deepEqual(s.rows, [MAX_RIBOSOMES]); assert.equal(s.chains, 0);
  assert.ok(addCopy(s)); assert.ok(addRibosome(s)); assert.deepEqual(s.rows, [3, 2]);
  runNight(s, chainsOf(s.rows)); assert.equal(s.chains, 10); assert.equal(jobMet(s), false);
  assert.ok(addRibosome(s, 1)); const wrong = chainGuesses(s.rows).find(n => n !== 12);
  assert.equal(runNight(s, wrong).right, false); assert.equal(s.chains, ORDER); assert.ok(jobMet(s)); // a wrong guess still fills the order
  assert.ok(clearRiver(s)); assert.equal(jobMet(s), false);
  while (addCopy(s)); while (addRibosome(s)); assert.equal(ribosomes(s.rows), MAX_COPIES * MAX_RIBOSOMES);
  const lists = new Set();
  for (let a = 1; a <= 4; a++) for (let b = 0; b < 3 ** a; b++) { const rows = Array.from({ length: a }, (_, i) => 1 + (Math.floor(b / 3 ** i) % 3)), list = chainGuesses(rows); assert.equal(new Set(list).size, 3); assert.ok(list.includes(PER_NIGHT * ribosomes(rows))); lists.add(list.indexOf(chainsOf(rows))); }
  assert.ok(lists.size > 1); // the right number is not always in the same place
});

test("another gene restarts the jobs that use it; starting a job again keeps finished jobs", () => {
  const s = at("read"); s.done = 0b1001; s.placed = true; s.read = 3;
  setGene(s, "own", "tac-aaa uuu ggg xyz ccc");
  assert.equal(s.own, "TACAAATTTGGGCCC"); assert.equal(s.job, "read"); assert.equal(s.read, 0); assert.equal(s.cur, s.own); assert.equal(s.done, 0b1001);
  setGene(s, "own", "TAC"); assert.equal(s.own, "TACAAATTTGGGCCC"); // too short: the old one stays
  assert.equal(cleanTemplate("a".repeat(99)).length, MAX_LEN);
  startJob(s, "nonsense"); assert.equal(s.job, "copy"); assert.ok(jobDone(s, "copy")); assert.equal(jobDone(s, "word"), false);
});

test("the initial state is clean: nothing is done, nothing is told, no answer is given", () => {
  const s = initialState();
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s)), initialState()), s);
  for (const job of JOBS) assert.equal(jobMet(s, job), false, job);
  for (const q of Object.keys(QUESTIONS)) assert.equal(s[q], "");
  assert.equal(new Set(Object.values(QUESTIONS).map(q => q.code)).size, 9);
});

test("forged states come out whole", () => {
  const base = initialState(), odd = [null, undefined, NaN, Infinity, -7, 1e9, 2.6, "", "p2", "UUU", "typo", "show", true, [], [9, "x", null], {}, { length: 3 }, "constructor", "__proto__"];
  const whole = s => {
    assert.deepEqual(Object.keys(s).sort(), Object.keys(base).sort());
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s)), initialState()), s); // clean stays clean
    for (const [k, v] of Object.entries(s)) assert.equal(typeof v, typeof base[k], k);
    assert.ok(/^[ATGC]+$/.test(s.cur) && s.cur.length >= MIN_LEN && s.cur.length <= MAX_LEN);
    assert.ok(s.made <= templateNow(s).length && s.read <= readNow(s).aminoAcids.length);
    assert.ok(s.rows.length >= 1 && s.rows.length <= MAX_COPIES && s.rows.every(r => r >= 1 && r <= MAX_RIBOSOMES));
    assert.ok(s.chains === 0 || s.chains === chainsOf(s.rows));
    assert.ok(!/undefined|NaN/.test(verdict(s.edits ? s : { ...s, edits: 1, lastType: 0, lastPos: 1, lastEffect: 0 })));
    hint(s); question(s);
  };
  for (const key of Object.keys(base)) for (const v of odd) whole(sanitize({ ...base, [key]: v }, initialState()));
  const r = seeded(5);
  for (let i = 0; i < 4000; i++) { const v = {}; for (const key of Object.keys(base)) if (r() < 0.5) v[key] = odd[Math.floor(r() * odd.length)]; else if (r() < 0.5) v[key] = Math.floor(r() * 30); whole(sanitize(v, initialState())); }
  // a lie about the effect is corrected from the gene itself
  const lie = sanitize({ ...base, job: "typo", cur: mutate(base.cur, "sub", 12, "A"), edits: 1, turn: "show", qEffect: 0, lastType: 0, lastPos: 12, lastEffect: 0 }, initialState());
  assert.equal(lie.lastEffect, 2); assert.equal(guessRight(lie), false);
  assert.equal(sanitize({ ...base, qSame: "coding", out: true }, initialState()).out, false); // not copied yet: it cannot have left
});

test("long random play never breaks anything", () => {
  const r = seeded(2024), pick = list => list[Math.floor(r() * list.length)], met = new Set();
  for (let run = 0; run < 250; run++) {
    const s = initialState();
    for (let i = 0; i < 200; i++) {
      const done = s.done;
      if (r() < 0.02) startJob(s, pick(JOBS));
      if (r() < 0.01) setGene(s, pick(["p1", "p2", "p3", "own"]), r() < 0.5 ? randomGene(r, Math.floor(r() * 50)) : undefined);
      const q = question(s);
      if (q === "qEffect" || q === "qFrame") guessEffect(s, q === "qFrame" ? pick([5, 6]) : Math.floor(r() * 5));
      else if (q) s[q] = pick([QUESTIONS[q].right, { qSame: "none", qWay: "both", qStrand: "bottom", qLen: "1", qExtra: "more", qWho: "other" }[q]]);
      else if (s.job === "copy") { const b = pick("AUGCT"), k = placeLetter(s, b); if (k) letterWords(s, b, k); if (canFinish(s) && r() < 0.5) while (autoLetter(s)); sendOut(s); }
      else if (s.job === "strand") { ride(s, pick([-1, 1])); if (r() < 0.2) secondGene(s); if (r() < 0.2) changeStrand(s, pick(["top", "bottom"])); }
      else if (s.job === "word") { s.rollers = pick([1, 2, 3]); printWords(s); }
      else if (s.job === "read") {
        if (!s.placed) { const k = Math.floor(r() * (mrnaNow(s).length - 2)), p = placeRibosome(s, r() < 0.5 ? Math.max(0, mrnaNow(s).indexOf("AUG")) : k); if (p && !p.right) placeWords(s, k, p); }
        else { const c = codonNow(s); if (c) { const a = pick(offers(c, s.read)); dockWords(s, a, dock(s, a)); } if (r() < 0.2) letGo(s); }
      } else if (s.job === "typo") {
        if (s.turn === "show") { assert.ok(verdict(s).length > 20); r() < 0.6 && canKeepFixing(s) ? keepFixing(s) : restoreGene(s); }
        else { Object.assign(s, { mutType: pick(TYPES), mutPos: Math.floor(r() * (s.cur.length + 1)), mutBase: pick("AUGC") }); if (s.edits && r() < 0.5) Object.assign(s, s.lastType === 1 ? { mutType: "del", mutPos: s.lastPos + 1 } : { mutType: "ins", mutPos: s.lastPos - 1 }); applyMutation(s); }
      } else { sendGene(s); if (r() < 0.5) addCopy(s); if (r() < 0.6) addRibosome(s); if (r() < 0.3) runNight(s, pick(chainGuesses(s.rows))); if (r() < 0.05) clearRiver(s); }
      if (jobMet(s)) { met.add(s.job); s.done |= 1 << JOBS.indexOf(s.job); }
      assert.equal(s.done & done, done);
      assert.ok(s.cur.length >= MIN_LEN && s.cur.length <= MAX_LEN && s.made <= templateNow(s).length && s.stamps < 32);
      if (s.job === "typo" && s.turn === "edit" && s.mutPos < 1) s.mutPos = s.mutType === "ins" ? 0 : 1;
      assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s)), initialState()), s); // a state reached by play survives saving
    }
  }
  assert.deepEqual([...met].sort(), [...JOBS].sort()); // each mission can be reached
});
