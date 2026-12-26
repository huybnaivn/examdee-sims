import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
import {
  PAIRS, JOBS, MITOSIS, MEIOSIS, PHOTOS, ANSWERS, QUESTIONS, QUESTION_IDS, initialState, sanitize, cells, counts, ploidy, signature, gameteTypes, kindsOf, phaseOf, orientOf,
  doubledSet, singleSet, crossed, alleles, cutsOf, beyond, benchCells, childCell, fair, halves, hooked, hooksLeft, wrongUnits, unitsOf, isPair, pairOf, modeOf, homologous,
} from "./model.js";

const spec = (type, n2, phase, extra = {}) => ({ type, n2, phase, orient: 0, crossing: false, ...extra });
const range = n => Array.from({ length: n }, (_, i) => i);
const bits = v => v.toString(2).split("1").length - 1;
const idsOf = list => list.flatMap(c => c.chromosomes.flatMap(k => k.strands.map(st => st.id))).sort((a, b) => a - b);
const DO = {
  duplicate: M.duplicate, condense: M.condense, arrange: s => M.arrangeNext(s) !== "", hook: M.hookNext, pull: M.pull, cinch: M.cinch, retry: M.retry, "second-cell": s => M.secondCell(s, 1, -1),
  "to-meiosis": M.toMeiosis, fuse: s => M.fuse(s, 0), "second-division": M.secondDivision, "line-up": M.lineUpAgain, "to-partner": M.toPartner, rearrange: M.rearrange,
  collect: s => { const o = M.usefulOrient(s); range(s.n).forEach(p => { if (((s.orient ^ o) >> p) & 1) M.flip(s, p); }); return M.collect(s) !== null; }, "next-person": M.nextPerson,
};
const job = (name, n = 2) => { const s = initialState(); s.own = n; M.startJob(s, name); return s; };
/** Play a job to its end with the helper; answers: "right" or an index into the options. */
function play(s, answers = "right", watch = () => {}) {
  const seen = { right: [], missions: 0 };
  for (let k = 0; k < 400; k++) {
    watch(s);
    const q = M.question(s);
    if (q) {
      const opts = QUESTIONS[q].options(s).map(o => o[0]);
      let v = q === "qWhere" ? "testis" : QUESTIONS[q].right;
      if (answers !== "right" && !s[q]) v = opts[answers % opts.length];
      assert.ok(M.reply(s, q, v), `${q} takes ${v}`);
    } else {
      const step = M.nextStep(s);
      if (!step) break;
      assert.ok(DO[step](s), `${s.job} phase ${s.phase}: ${step}`);
    }
    seen.right.push(...M.tell(s));
    if (M.claim(s)) seen.missions++;
  }
  return seen;
}

// ---------- the textbook course ----------
// per step: [number of cells, chromosomes per cell, đơn/kép, chromatids per cell, centromeres per cell, DNA in c, sets]
const table = (type, n2) => (type === "meiosis" ? MEIOSIS : MITOSIS).map((_, phase) => {
  const cs = cells(spec(type, n2, phase));
  const c = counts(cs[0]);
  for (const other of cs) assert.deepEqual(counts(other), c, "all cells of a step are alike");
  return [cs.length, c.chromosomes, c.kind, c.chromatids, c.centromeres, c.dna / (n2 / 2), ploidy(cs[0], n2 / 2)];
});

test("mitosis: counts per cell at each phase (textbook table)", () => {
  for (const n2 of [4, 6, 8]) {
    assert.deepEqual(table("mitosis", n2), [
      [1, n2, "don", 0, n2, 2, 2], // kì trung gian, before replication: 2n đơn, 2c
      [1, n2, "kep", 2 * n2, n2, 4, 2], // after replication: 2n kép, 4n chromatids, 4c
      [1, n2, "kep", 2 * n2, n2, 4, 2], // kì đầu
      [1, n2, "kep", 2 * n2, n2, 4, 2], // kì giữa
      [1, 2 * n2, "don", 0, 2 * n2, 4, 4], // kì sau: 4n đơn
      [2, n2, "don", 0, n2, 2, 2], // kì cuối: 2 cells, 2n đơn, 2c each
    ]);
  }
});

test("meiosis: counts per cell at each phase (textbook table)", () => {
  for (const n2 of [4, 6, 8]) {
    const n = n2 / 2;
    assert.deepEqual(table("meiosis", n2), [
      [1, n2, "don", 0, n2, 2, 2],
      [1, n2, "kep", 2 * n2, n2, 4, 2],
      [1, n2, "kep", 2 * n2, n2, 4, 2], // kì đầu I
      [1, n2, "kep", 2 * n2, n2, 4, 2], // kì giữa I
      [1, n2, "kep", 2 * n2, n2, 4, 2], // kì sau I: 2n kép still in one cell
      [2, n, "kep", n2, n, 2, 1], // kì cuối I: n kép, 2c
      [2, n, "kep", n2, n, 2, 1], // kì đầu II: no replication in between
      [2, n, "kep", n2, n, 2, 1], // kì giữa II
      [2, n2, "don", 0, n2, 2, 2], // kì sau II: 2n đơn
      [4, n, "don", 0, n, 1, 1], // kì cuối II: n đơn, c
    ]);
  }
});

test("phase order", () => {
  assert.equal(MITOSIS.length, 6);
  assert.equal(MEIOSIS.length, 10);
  assert.deepEqual(MITOSIS.slice(2), ["Kì đầu", "Kì giữa", "Kì sau", "Kì cuối"]);
  assert.deepEqual(MEIOSIS.slice(2), ["Kì đầu I", "Kì giữa I", "Kì sau I", "Kì cuối I", "Kì đầu II", "Kì giữa II", "Kì sau II", "Kì cuối II"]);
  for (const list of [MITOSIS, MEIOSIS]) {
    assert.match(list[0], /trước khi nhân đôi/);
    assert.match(list[1], /sau khi nhân đôi/);
  }
  assert.deepEqual(MITOSIS.map((_, p) => cells(spec("mitosis", 4, p))[0].layout), ["inter", "inter", "pro", "row", "poles", "end"]);
  assert.deepEqual(MEIOSIS.map((_, p) => cells(spec("meiosis", 4, p))[0].layout), ["inter", "inter", "pairing", "pairs", "poles", "end", "pro", "row", "poles", "end"]);
});

test("2 daughter cells after mitosis, 4 after meiosis", () => {
  for (const n2 of [4, 6, 8]) {
    const mit = cells(spec("mitosis", n2, 5));
    assert.equal(mit.length, 2);
    // mitosis: daughters identical to the mother cell (one of every chromosome)
    assert.equal(signature(mit[0]), signature(mit[1]));
    assert.equal(signature(mit[0]), signature(cells(spec("mitosis", n2, 0))[0]));
    // meiosis: one chromosome of each pair per gamete, for every orientation, with and without crossing over
    for (let orient = 0; orient < 2 ** (n2 / 2); orient++) for (const crossing of [false, true]) {
      const mei = cells(spec("meiosis", n2, 9, { orient, crossing }));
      assert.equal(mei.length, 4);
      for (const g of mei) assert.deepEqual(g.chromosomes.map(c => c.pair).sort(), range(n2 / 2));
    }
  }
});

test("nothing is lost or made: every strand and every allele is there in every phase", () => {
  for (const type of ["mitosis", "meiosis"]) for (const n2 of [4, 6, 8]) for (let orient = 0; orient < 2 ** (n2 / 2); orient++) for (const crossing of [false, true]) {
    for (let phase = 1; phase < (type === "mitosis" ? 6 : 10); phase++) {
      const cs = cells(spec(type, n2, phase, { orient, crossing }));
      assert.deepEqual(idsOf(cs), range(2 * n2));
      for (let p = 0; p < n2 / 2; p++) PAIRS[p].genes.forEach((g, k) => {
        const letters = cs.flatMap(c => c.chromosomes.filter(q => q.pair === p).flatMap(q => q.strands.map(st => alleles(st)[k])));
        assert.equal(letters.filter(l => l === g.name).length, 2, `two ${g.name}`);
        assert.equal(letters.filter(l => l === g.name.toLowerCase()).length, 2);
      });
    }
  }
});

test("meiosis I sends one homologue of every pair to each pole, as arranged", () => {
  const up = cells(spec("meiosis", 6, 4, { orient: 0b101 }))[0].chromosomes.filter(c => c.pole === -1);
  assert.deepEqual(up.map(c => [c.pair, c.parent]).sort(), [[0, 1], [1, 0], [2, 1]]);
});

test("2ⁿ kinds of gametes without crossing over", () => {
  for (const n of [2, 3, 4]) assert.equal(gameteTypes(2 * n).size, kindsOf(n));
  assert.equal(kindsOf(23), 8388608);
  // without crossing over, the two gametes from one secondary cell are identical
  const g = cells(spec("meiosis", 8, 9, { orient: 6 })).map(signature);
  assert.equal(g[0], g[1]); assert.equal(g[2], g[3]); assert.notEqual(g[0], g[2]);
});

test("crossing over on the largest pair gives recombinant chromatids and more gamete kinds", () => {
  const g = cells(spec("meiosis", 4, 9, { crossing: true }));
  assert.equal(new Set(g.map(c => c.chromosomes.map(q => q.strands[0].parts.join("")).join("|"))).size, 4); // all four gametes differ
  const long = g.map(c => c.chromosomes.find(x => x.pair === 0).strands[0]);
  assert.equal(long.filter(st => new Set(st.parts).size > 1).length, 2); // two recombinants
  assert.equal(gameteTypes(4, true).size, 8);
  // crossing over does not change any count
  for (let ph = 0; ph < 10; ph++) assert.deepEqual(cells(spec("meiosis", 6, ph, { crossing: true })).map(counts), cells(spec("meiosis", 6, ph)).map(counts));
  assert.equal(phaseOf(spec("mitosis", 4, 99)), 5);
  assert.equal(phaseOf(spec("mitosis", 4, -2)), 0);
  assert.equal(orientOf(spec("meiosis", 4, 3, { orient: 255 })), 3);
  assert.equal(cells(spec("mitosis", 7, 0))[0].chromosomes.length, 4); // unknown 2n falls back to 4
});

test("sister chromatids are identical until crossing over; homologues have the same genes at the same places", () => {
  for (const c of doubledSet(4)) assert.deepEqual(c.strands[0].parts, c.strands[1].parts);
  for (let p = 0; p < 4; p++) {
    const [m, , f] = crossed(p, []);
    assert.equal(m.parts.length, f.parts.length);
    assert.deepEqual(alleles(m).map(l => l.toLowerCase()), alleles(f));
    assert.ok(PAIRS[p].cen > 0 && PAIRS[p].cen < PAIRS[p].segs);
  }
});

// ---------- the bench ----------
test("the cell divided by hand goes through the textbook table at every phase, for every arrangement", () => {
  for (const n of [2, 3]) {
    const s = job("mitosis", n);
    s.qSame = "same"; s.qCount = "knots";
    const visited = new Set();
    play(s, "right", t => { if (t.task === 1) { visited.add(t.phase); const book = cells(spec("mitosis", 2 * n, t.phase)); assert.deepEqual(benchCells(t).map(counts), book.map(counts)); assert.deepEqual(benchCells(t).map(signature).sort(), book.map(signature).sort()); } });
    assert.deepEqual([...visited].sort(), [0, 1, 2, 3, 4, 5]);
    for (let orient = 0; orient < 2 ** n; orient++) {
      const m = job("meiosis", n);
      m.qFuse = "4"; M.fuse(m); M.toMeiosis(m);
      const seen = new Set();
      let turned = false;
      play(m, "right", t => {
        if (t.task !== 2 || !t.sex) return;
        if (t.phase === 3 && !turned && !hooksLeft(t)) { turned = true; range(n).forEach(p => { if (((t.orient ^ orient) >> p) & 1) M.flip(t, p); }); }
        seen.add(t.phase);
        const book = cells(spec("meiosis", 2 * n, t.phase, { orient: t.orient }));
        assert.deepEqual(benchCells(t).map(counts), book.map(counts));
        assert.deepEqual(benchCells(t).map(signature), book.map(signature));
        if (t.phase > 3) assert.equal(t.orient, orient);
      });
      assert.equal(seen.size, 10);
    }
  }
});

test("order of steps: no fibre before the plate, no pull before every fibre, one replication only", () => {
  const s = job("mitosis");
  assert.equal(M.condense(s), false);
  assert.ok(M.duplicate(s)); assert.equal(M.duplicate(s), false);
  assert.ok(M.condense(s));
  assert.equal(M.hook(s, 0, 0, -1), false);
  assert.equal(M.pull(s), false);
  assert.equal(M.pairUp(s, 0, 1), false, "homologues do not pair in mitosis");
  [2, 0, 3].forEach(c => assert.ok(M.place(s, c)));
  assert.equal(s.phase, 2);
  assert.ok(M.place(s, 1, 1));
  assert.deepEqual(s.row, [2, 1, 0, 3]);
  assert.equal(s.phase, 3);
  assert.equal(hooksLeft(s), 8);
  s.row.forEach((c, i) => { assert.equal(M.canPull(s), false); M.hook(s, c, 0, -1); assert.equal(hooksLeft(s), 7 - i * 2); M.hook(s, c, 1, 1); });
  assert.ok(M.canPull(s));
  assert.equal(M.cinch(s), false);
  assert.ok(M.pull(s)); assert.equal(s.phase, 4);
  assert.ok(M.cinch(s)); assert.ok(fair(s));
  assert.equal(M.retry(s), false);
  assert.equal(M.duplicate(s), false);
});

test("crossed fibres just turn the unit round", () => {
  for (const first of [[0, -1], [0, 1], [1, -1], [1, 1]]) { // the helper never makes a mistake after the learner's first fibre
    const h = sanitize({ job: "mitosis", phase: 3 });
    M.hook(h, 1, ...first);
    for (let k = 7; k > 0; k--) { assert.equal(hooksLeft(h), k); assert.ok([-1, 1].includes(M.hookNext(h))); }
    assert.equal(wrongUnits(h).length, 0); assert.equal(hooksLeft(h), 0); assert.equal(M.hookNext(h), 0);
  }
  const s = job("mitosis"); Object.assign(s, { phase: 3, row: [0, 1, 2, 3] });
  M.hook(s, 2, 0, 1); M.hook(s, 2, 1, -1);
  assert.deepEqual(hooked(s, 2), [-1, 1]);
  const m = sanitize({ job: "meiosis", task: 2, sex: "testis", phase: 3 });
  assert.equal(hooksLeft(m), 4);
  M.hook(m, 100, 0, 1); M.hook(m, 100, 1, -1);
  assert.deepEqual(hooked(m, 100), [-1, 1]);
  assert.equal(m.orient, 1);
});

test("every way to hook the fibres: strands are conserved, and only two poles per unit is fair", () => {
  for (const [name, n] of [["mitosis", 2], ["meiosis", 2], ["meiosis", 3]]) {
    const start = sanitize({ job: name, task: name === "mitosis" ? 1 : 2, sex: "testis", phase: 3, n });
    const units = start.row.length;
    for (let code = 0; code < 4 ** units; code++) {
      const s = structuredClone(start);
      let wrong = 0;
      s.row.forEach((u, i) => { const k = (code >> (2 * i)) & 3; const [a, b] = [k & 1 ? 1 : -1, k & 2 ? 1 : -1]; M.hook(s, u, 0, a); M.hook(s, u, 1, b); if (a === b) wrong++; });
      assert.equal(wrongUnits(s).length, wrong);
      assert.ok(M.pull(s) && M.cinch(s));
      const two = benchCells(s);
      assert.deepEqual(idsOf(two), range(4 * n));
      assert.equal(fair(s), wrong === 0);
      assert.equal(s.failed, wrong > 0);
      const total = name === "mitosis" ? 4 * n : 2 * n;
      assert.equal(two[0].chromosomes.length + two[1].chromosomes.length, total);
      const text = M.headline(s).text;
      two.forEach((c, i) => {
        const d = M.daughterNote(s, i), a = M.amiss(s, c);
        assert.equal(d.count, c.chromosomes.length);
        assert.equal(d.count, total / 2 + a.extra.length - a.missing.length);
        assert.equal(d.ok, wrong === 0);
        if (wrong) assert.ok(text.includes(String(d.count)), text);
      });
      if (wrong) { assert.ok(!/Xong|giống hệt/.test(text)); assert.equal(M.secondDivision(s), false); assert.ok(M.retry(s)); assert.equal(s.phase, 3); assert.equal(wrongUnits(s).length, wrong); while (wrongUnits(s).length) assert.ok(M.hookNext(s)); M.pull(s); M.cinch(s); assert.ok(fair(s)); }
    }
  }
});

test("only homologues pair, and in meiosis nobody goes to the plate alone", () => {
  assert.ok(homologous(0, 1) && homologous(5, 4));
  assert.ok(!homologous(0, 2) && !homologous(1, 2) && !homologous(0, 0) && !homologous(100, 1));
  const s = sanitize({ job: "meiosis", task: 2, sex: "ovary", phase: 2 });
  assert.equal(M.place(s, 0), false);
  assert.equal(M.pairUp(s, 0, 2), false);
  assert.ok(M.pairUp(s, 0, 1));
  assert.deepEqual(unitsOf(s), [100, 2, 3]);
  assert.ok(M.place(s, 100));
  assert.ok(M.pairUp(s, 3, 2) && M.place(s, 101, 0));
  assert.deepEqual(s.row, [101, 100]);
  assert.equal(s.phase, 3);
});

test("what a pole pulls at: a chromatid in mitosis, a whole chromosome in meiosis I", () => {
  const s = sanitize({ job: "mitosis", phase: 3 });
  assert.deepEqual(halves(s, 1), [[2], [3]]);
  const m = sanitize({ job: "meiosis", task: 2, sex: "testis", phase: 3 });
  assert.deepEqual(halves(m, 100), [[0, 1], [2, 3]]);
  M.flip(m, 0);
  assert.deepEqual(halves(m, 100), [[2, 3], [0, 1]]);
});

test("job 2: gametes with 2n double the set, gametes with n keep it", () => {
  for (const n of [2, 3]) {
    const s = job("meiosis", n);
    M.reply(s, "qFuse", "4");
    assert.ok(M.fuse(s));
    assert.equal(counts(benchCells(s)[0]).chromosomes, 4 * n);
    assert.equal(ploidy(benchCells(s)[0], n), 4);
    assert.equal(M.setsAfter(1), 4); assert.equal(M.setsAfter(2), 8);
    M.toMeiosis(s);
    assert.equal(M.duplicate(s), false, "a cell must be chosen first");
    M.reply(s, "qWhere", "skin"); assert.equal(s.sex, ""); assert.equal(M.duplicate(s), false, "no meiosis in skin");
    M.reply(s, "qWhere", "ovary"); assert.equal(s.sex, "ovary");
    while (s.phase < 9) { const q = M.question(s); q ? M.reply(s, q, "no") : DO[M.nextStep(s)](s); }
    assert.equal(M.fuse(s), false);
    M.toPartner(s);
    assert.equal(M.fuse(s, 2), false, "a polar body is not fertilised");
    assert.ok(M.fuse(s, 0));
    const child = childCell(s);
    assert.equal(counts(child).chromosomes, 2 * n);
    assert.equal(ploidy(child, n), 2);
    for (let p = 0; p < n; p++) assert.equal(child.chromosomes.filter(c => c.pair === p && c.partner).length, 1);
    assert.ok(M.finished(s));
  }
});

test("job 3: the same cell, single file or in pairs", () => {
  for (const n of [2, 3]) {
    const s = job("line", n);
    range(2 * n).forEach(c => M.place(s, c));
    assert.equal(modeOf(s), "mitosis");
    M.pull(s); M.cinch(s);
    assert.equal(s.tried, 1);
    assert.deepEqual(benchCells(s).map(c => [counts(c).chromosomes, counts(c).kind]), [[2 * n, "don"], [2 * n, "don"]]);
    assert.equal(M.claim(s), false);
    assert.ok(M.rearrange(s));
    range(n).forEach(p => { M.pairUp(s, 2 * p, 2 * p + 1); M.place(s, 100 + p); });
    assert.equal(modeOf(s), "meiosis");
    M.pull(s); M.cinch(s);
    assert.equal(s.tried, 3);
    assert.deepEqual(benchCells(s).map(c => [counts(c).chromosomes, counts(c).kind]), [[n, "kep"], [n, "kep"]]);
    assert.ok(M.claim(s)); assert.equal(M.claim(s), false);
  }
  const mix = job("line");
  M.pairUp(mix, 0, 1); M.place(mix, 100); M.place(mix, 2); M.place(mix, 3);
  assert.ok(M.mixedUp(mix)); assert.equal(mix.phase, 2);
  assert.ok(M.pairUp(mix, 2, 3)); assert.equal(mix.phase, 3, "pairing the rest on the plate settles it");
  const undo = job("line");
  M.pairUp(undo, 0, 1); M.place(undo, 100); M.place(undo, 2); M.place(undo, 3);
  assert.ok(M.unpair(undo, 0)); M.place(undo, 0); M.place(undo, 1);
  assert.equal(modeOf(undo), "mitosis"); assert.equal(undo.phase, 3);
});

test("job 4: the box fills with 2ⁿ kinds, twice as many after crossing over", () => {
  for (const task of [1, 2]) {
    const s = job("kinds"); if (task === 2) M.startJob(s, "kinds", 2);
    const n = s.n; assert.equal(n, task + 1);
    let turns = 0;
    while (!M.bagFull(s)) { assert.equal(M.nextPerson(s), false); DO.collect(s); turns++; }
    assert.equal(M.bagOf(s).length, kindsOf(n));
    assert.equal(turns, kindsOf(n) / 2, "each cell gives two kinds");
    assert.deepEqual(M.collect(s), []);
    s.crossOn = true;
    while (M.missingKinds(s).length) DO.collect(s);
    assert.equal(M.bagOf(s).length, 2 * kindsOf(n));
    assert.equal(M.bagOf(s).length, gameteTypes(2 * n, true).size);
    assert.equal(new Set(M.bagOf(s)).size, M.allKinds(s).length);
  }
  // the card shows exactly the gamete that was made
  for (const n of [2, 3]) for (let code = 0; code < 4 * 2 ** (n - 1); code++) {
    const list = M.gameteStrands(code, n);
    assert.equal(list.length, n);
    assert.equal(M.gameteCode({ chromosomes: list.map(st => ({ pair: st.pair, strands: [st] })) }), code);
  }
});

test("job 5: swaps between non-sisters shuffle, between sisters do nothing, alleles stay", () => {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const at of cutsOf(0)) {
    const s = job("cross");
    const r = M.swapEnds(s, i, j, at);
    if (i === j) { assert.equal(r, null); continue; }
    const letters = M.four(s).map(M.genotype);
    assert.equal(letters.join("").split("").sort().join(""), "AABBaabb");
    const middle = at > PAIRS[0].genes[0].at && at <= PAIRS[0].genes[1].at;
    assert.equal(r.between, middle);
    if (M.sisters(i, j)) { assert.deepEqual([r.changed, r.now, s.tried], [false, 0, 1]); assert.match(M.swapNote(r), /y như cũ/); }
    else { assert.ok(r.changed); assert.equal(r.now, middle ? 2 : 0); assert.equal(s.tried, middle ? 2 : 0); if (middle) assert.deepEqual([...new Set(letters)].sort(), ["AB", "Ab", "aB", "ab"]); else assert.match(M.swapNote(r), /không nằm giữa/); }
  }
  assert.ok(!cutsOf(0).includes(PAIRS[0].cen), "never at the centromere");
  const s = job("cross");
  for (const bad of [[0, 9, 2], [0, 1.5, 2], [-1, 2, 2], [1, 2, 3], [1, 2, 0], [1, 2, 8], [NaN, 2, 2]]) assert.equal(M.swapEnds(s, ...bad), null);
  // the piece under the finger is the piece that is lifted
  for (let q = 0; q <= 8; q += 0.1) { const at = M.cutAt(q); assert.ok(cutsOf(0).includes(at)); if (q > 0 && q < 2 || q >= 4 && q < 8) assert.ok(beyond(0, at, Math.floor(q)), `${q} -> ${at}`); }
  M.swapEnds(s, 1, 2, 5); assert.equal(M.newCount(s), 2);
  M.swapEnds(s, 1, 2, 5); assert.equal(M.newCount(s), 0, "the same swap again brings the old combination back");
});

test("job 6: the marks tell the six phases apart, and every explanation is true", () => {
  for (const photo of PHOTOS) {
    const right = M.rightAnswer(photo);
    assert.ok(ANSWERS.some(a => a.value === right));
    const key = m => JSON.stringify(m), is = M.marks(photo);
    assert.equal(ANSWERS.filter(a => key(M.marks({ ...photo, type: a.type, phase: a.phase })) === key(is)).length, 1, "only one phase fits");
    assert.ok(M.whyYes(photo).startsWith(`${is.count} NST ${is.kep ? "kép" : "đơn"}`));
    for (const a of ANSWERS.filter(q => q.value !== right)) {
      const text = M.whyNot(photo, a.value), would = M.marks({ ...photo, type: a.type, phase: a.phase });
      if (/đang đi về hai cực\. Trong ảnh/.test(text)) assert.ok(is.middle && !would.middle);
      else if (/ở giữa tế bào\. Trong ảnh/.test(text)) assert.ok(!is.middle && would.middle);
      else if (/một hàng\. Trong ảnh/.test(text)) assert.ok(is.pairs && !would.pairs);
      else if (/từng cặp\. Trong ảnh/.test(text)) assert.ok(!is.pairs && would.pairs);
      else if (/vẫn còn 2 chromatid/.test(text)) assert.ok(is.kep && !would.kep);
      else if (/chỉ còn một sợi/.test(text)) assert.ok(!is.kep && would.kep);
      else { assert.ok(text.includes(`phải có ${would.count} NST`) && text.includes(`Trong ảnh có ${is.count}.`), text); assert.notEqual(would.count, is.count); }
    }
  }
  assert.equal(new Set(PHOTOS.map(p => M.rightAnswer(p))).size, 6);
  const s = job("photo");
  assert.equal(M.answerPhoto(s, "nonsense"), null);
  assert.equal(M.answerPhoto(s, "meiosis3"), false); assert.equal(s.solved, 0);
  assert.equal(M.answerPhoto(s, "mitosis3"), true); assert.equal(M.answerPhoto(s, "mitosis4"), null);
  assert.equal(M.togglePin(s, 6), false); assert.ok(M.togglePin(s, 5)); assert.equal(M.pinned(s).length, 1);
  PHOTOS.forEach((p, i) => { M.openPhoto(s, i); assert.equal(M.claim(s), false || (i === 5 && M.finished(s))); M.answerPhoto(s, M.rightAnswer(p)); });
  assert.ok(M.finished(s) && M.claim(s) && !M.claim(s));
});

test("the right answers of the questions follow from the model", () => {
  for (const n of [2, 3]) {
    const s = sanitize({ job: "mitosis", phase: 5, n });
    const text = (id, v = QUESTIONS[id].right) => QUESTIONS[id].options(s).find(o => o[0] === v)[1];
    assert.equal(text("qSame"), `${counts(benchCells(s)[0]).chromosomes} NST`);
    assert.equal(text("qCount"), `${counts(benchCells({ ...s, phase: 1 })[0]).chromosomes} NST`);
    for (const pole of [-1, 1]) for (let u = 0; u < 2 * n; u++) {
      const t = job("mitosis", n); M.secondCell(t, u, pole);
      assert.equal(wrongUnits(t).length, 1); assert.equal(M.question(t), "qBad");
      M.pull(t); M.cinch(t);
      assert.equal(text("qBad"), benchCells(t).map(c => counts(c).chromosomes).sort((a, b) => b - a).join(" và "));
    }
  }
  assert.equal(QUESTIONS.qFuse.right, String(M.setsAfter(1)));
  assert.equal(QUESTIONS.qTwo.right, String(gameteTypes(4).size));
  assert.equal(QUESTIONS.qThree.right, String(gameteTypes(6).size));
  assert.equal(QUESTIONS.qMany.right, String(2 ** 23));
  assert.equal(M.spaced(8388608), "8 388 608"); assert.equal(M.superscript(23), "²³");
  assert.ok(Math.abs((2 ** 46) / 70e12 - 1) < 0.01, "about 70 nghìn tỉ ways to join two such gametes");
  const c = job("cross"); assert.equal(QUESTIONS.qCross.right, String(M.swapEnds(c, 1, 2, 5).now));
  for (const id of QUESTION_IDS) if (id !== "qWhere") assert.ok(QUESTIONS[id].options(initialState()).some(o => o[0] === QUESTIONS[id].right), id);
});

test("every job can be finished with the helper alone, each goal once, whatever was guessed", () => {
  for (const n of [2, 3]) for (const answers of ["right", 0, 1, 2]) for (const name of JOBS) {
    const s = job(name, n);
    let seen;
    if (name === "cross") { M.reply(s, "qCross", answers === "right" ? "2" : QUESTIONS.qCross.options(s)[answers][0]); M.swapEnds(s, 0, 1, 2); assert.equal(M.claim(s), false); M.swapEnds(s, 0, 3, 4); seen = { right: M.tell(s), missions: M.claim(s) ? 1 : 0 }; }
    else if (name === "photo") { PHOTOS.forEach((p, i) => { M.openPhoto(s, i); M.answerPhoto(s, M.rightAnswer(p)); }); seen = { right: M.tell(s), missions: M.claim(s) ? 1 : 0 }; }
    else seen = play(s, answers);
    assert.equal(seen.missions, 1, `${name} ${answers}`);
    assert.equal(s.done, 1 << JOBS.indexOf(name));
    assert.equal(new Set(seen.right).size, seen.right.length);
    if (answers === "right") assert.equal(seen.right.length, { mitosis: 3, meiosis: 3, line: 1, kinds: 3, cross: 1, photo: 0 }[name], name);
    assert.deepEqual(M.tell(s), []);
  }
});

test("a guess that was wrong first is not reported as right after the second try", () => {
  const s = job("meiosis"); M.fuse(s); M.tell(s); M.toMeiosis(s);
  M.reply(s, "qWhere", "skin"); assert.deepEqual(M.tell(s), []);
  M.reply(s, "qWhere", "ovary"); assert.deepEqual(M.tell(s), []); assert.equal(s.sex, "ovary");
  const k = job("kinds"); M.startJob(k, "kinds", 3);
  M.reply(k, "qMany", "46"); assert.deepEqual(M.tell(k), []);
  M.reply(k, "qMany", "8388608"); assert.deepEqual(M.tell(k), []);
});

test("job 1 is not done by the first cell, nor by a wrong division", () => {
  const s = job("mitosis");
  M.reply(s, "qSame", "same");
  while (!(s.phase === 5)) { const q = M.question(s); q ? M.reply(s, q, QUESTIONS[q].right) : DO[M.nextStep(s)](s); }
  assert.equal(M.claim(s), false);
  M.secondCell(s, 2, 1); M.reply(s, "qBad", "one"); M.pull(s); M.cinch(s);
  assert.equal(fair(s), false); assert.equal(M.claim(s), false);
  M.retry(s); assert.ok(M.hook(s, 2, 0, -1)); M.pull(s); M.cinch(s);
  assert.ok(M.claim(s));
});

// ---------- words, forged states, random play ----------
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clean = s => JSON.parse(JSON.stringify(s));

/** Things that must hold in any state a learner can reach or a host can restore. */
function sound(s) {
  const { text, tone } = M.headline(s);
  assert.ok(text.length > 10 && text.length < 175, `${text.length}: ${text}`);
  assert.ok(!/undefined|NaN|null|\bInfinity/.test(text), text);
  assert.ok(["ask", "do", "good", "warn", "bad"].includes(tone));
  assert.equal(/^Xong việc/.test(text), /^Xong việc/.test(text) && M.finished(s), `finished? ${text}`);
  const open = M.question(s), again = open !== "" && s[open] !== ""; // answered wrongly: asked again, with the reason
  if (again) { assert.notEqual(s[open], QUESTIONS[open].right); assert.ok(["warn", "bad"].includes(tone), text); }
  else assert.equal(tone === "ask", open !== "" || (s.job === "photo" && !M.isSolved(s) && !s.answer), text);
  if (/Em đoán đúng/.test(text)) assert.ok(QUESTION_IDS.some(id => s[id] && s[id] === QUESTIONS[id].right));
  if (["mitosis", "meiosis", "line"].includes(s.job) && !(s.job === "meiosis" && s.task === 1)) {
    const cs = benchCells(s), n = s.n;
    assert.deepEqual(idsOf(cs), s.phase === 0 ? range(4 * n).filter(id => !(id & 1)) : range(4 * n));
    const L = M.ledger(s);
    assert.equal(L.chromosomes, cs[0].chromosomes.length);
    assert.ok(L.head.includes(String(L.chromosomes)));
    // every "k NST đơn/kép" written about the cells is what one of them holds
    const here = new Set(cs.map(c => { const k = counts(c); return `${k.chromosomes} NST ${k.kind === "kep" ? "kép" : "đơn"}`; }));
    if (s.phase >= 4 && s.phase !== 6) for (const m of text.matchAll(/(\d+) NST (đơn|kép)/g)) assert.ok(here.has(m[0]), `${m[0]} in ${text}`);
    if (s.phase >= 4 && (s.job !== "line")) assert.equal(cs.length, s.phase === 4 ? 1 : s.phase === 9 ? 4 : 2);
    if (s.phase > 5) assert.ok(fair(s));
    if (s.phase >= 4) assert.equal(hooksLeft(s), 0);
  }
  if (s.job === "kinds") { assert.equal(modeOf(s), "meiosis"); assert.ok(fair(s)); const m = text.match(/Đã có (\d+) kiểu/); if (m) assert.equal(+m[1], M.bagOf(s).length); }
  if (s.job === "cross") { assert.equal(M.four(s).map(M.genotype).join("").split("").sort().join(""), "AABBaabb"); assert.ok([0, 2, 4].includes(M.newCount(s))); }
  const step = M.nextStep(s);
  if (step && DO[step]) assert.ok(DO[step](structuredClone(s)), `${s.job}/${s.task}/${s.phase}: ${step}`);
}

test("random play: every state is sound, survives a save and restore, and each goal comes once", () => {
  const rnd = mulberry32(20260), pick = list => list[Math.floor(rnd() * list.length)], int = n => Math.floor(rnd() * n);
  const texts = new Set(), phases = new Set();
  for (let game = 0; game < 260; game++) {
    let s = initialState();
    const goals = [];
    for (let k = 0; k < 90; k++) {
      const q = M.question(s), roll = rnd();
      if (roll < 0.02) M.startJob(s, pick(JOBS));
      else if (roll < 0.03) M.setPairs(s, pick([2, 3]));
      else if (q && roll < 0.55) M.reply(s, q, pick(QUESTIONS[q].options(s))[0]);
      else if (roll < 0.62) DO[M.nextStep(s)]?.(s);
      else pick([
        () => M.duplicate(s), () => M.condense(s), () => M.place(s, pick(unitsOf(s)), int(7)), () => M.takeOff(s, pick(unitsOf(s))), () => M.pairUp(s, int(6), int(6)), () => M.unpair(s, int(3)),
        () => s.row.length && M.hook(s, pick(s.row), int(2), pick([-1, 1])), () => M.flip(s, int(3)), () => M.pull(s), () => M.cinch(s), () => M.retry(s), () => M.secondDivision(s), () => M.lineUpAgain(s), () => M.rearrange(s),
        () => M.secondCell(s, int(6), pick([-1, 1])), () => M.fuse(s, int(4)), () => M.toPartner(s), () => M.collect(s), () => M.nextPerson(s), () => { s.crossOn = s.job === "kinds" && rnd() < 0.5; }, () => { s.many = 1 + int(23); },
        () => M.swapEnds(s, int(4), int(4), 1 + int(7)), () => M.togglePin(s, int(9)), () => M.answerPhoto(s, pick(ANSWERS).value), () => M.openPhoto(s, int(6)),
      ])();
      for (const t of M.tell(s)) goals.push(`q${t}`);
      if (M.claim(s)) goals.push(`m${s.job}`);
      sound(s);
      texts.add(M.headline(s).text); phases.add(`${s.job}${s.task}${s.phase}`);
      const back = sanitize(clean(s));
      assert.deepEqual(clean(back), clean(s), "a saved state comes back as it was");
      assert.deepEqual(M.tell(back), []); assert.equal(M.claim(back), false, "a restored state reports nothing");
      if (rnd() < 0.05) s = back;
    }
    assert.equal(new Set(goals).size, goals.length, goals.join(" "));
  }
  assert.ok(texts.size > 150, `${texts.size} different sentences seen`);
  assert.ok(phases.size > 28, `${phases.size} situations seen`);
});

test("forged states are repaired", () => {
  const rnd = mulberry32(77), pick = list => list[Math.floor(rnd() * list.length)];
  const junk = [undefined, null, NaN, Infinity, -1, 0, 1, 2, 3, 5, 7, 9, 23, 1e9, "", "x", "same", "one", "testis", "ovary", "meiosis3", true, false, [], {}, [0, 1, 2, 3], [100, 101], [100, 2, 3], [3, 3, "a", null, 104], [[1, 2, 5]], [[0, 1], [1, 2, 3], "q", [2, 1, 6]], [1, 1, 1, 1, -1, -1, 0, 9], ...JOBS];
  const keys = Object.keys(initialState());
  for (let k = 0; k < 6000; k++) {
    const raw = {};
    for (const key of keys) if (rnd() < 0.7) raw[key] = pick(junk);
    raw.job = rnd() < 0.8 ? pick(JOBS) : raw.job;
    const s = sanitize(raw);
    assert.deepEqual(Object.keys(s).sort(), keys.slice().sort());
    sound(s);
    assert.deepEqual(clean(sanitize(clean(s))), clean(s));
    assert.equal(M.claim(s), false); assert.deepEqual(M.tell(s), []);
  }
  assert.deepEqual(clean(sanitize({})), clean(initialState()));
  assert.deepEqual(clean(sanitize(clean(initialState()))), clean(initialState()));
});
