import test from "node:test";
import assert from "node:assert/strict";
import {
  SIZES, KINDS, MISSIONS, TASKS, PACKETS, MAX_OFFSPRING, MAX_HARVESTS, LIMIT, PAIRS,
  rng, nextSeed, gametes, fuse, phenotype, phenotypeName, traitName, look, ratio, punnett, chanceOf, offspring, tally,
  initialState, sanitize, startMission, setKind, nextPair, isLocked, plantAt, lookAt, pollinate, canHarvest, totalOf,
  lastCrop, nextCrop, countLast, countAll, history, tolerance, harvest, setBatch, setGuess, sow, setBed,
  chanceIfHet, judge, setVerdict, bookReady, isWritten, cycleHypothesis, setHypothesis, clash, tokensOf, placeGamete,
  squareDone, squareOf, theory, compare, explainsNow, missionMet, finish, chanceText, shareText, countWords, resultWords, headline,
} from "./model.js";

const genotypeRatio = (m, f) => { const g = punnett(m, f).genotypes; return Object.fromEntries(g.map((x, i) => [x.genotype, ratio(g.map(y => y.count))[i]])); };
const phenotypeRatio = (m, f, inc = false) => { const p = punnett(m, f, inc).phenotypes; return Object.fromEntries(p.map((x, i) => [x.key, ratio(p.map(y => y.count))[i]])); };
const words = x => `${x.title} ${x.sub}`;

/** A state where the given cross has just been made in the free garden. */
function crossed(kind, m, f, self = false) {
  const s = initialState();
  startMission(s, "free");
  setKind(s, kind);
  s.plants = [m, f, null].map(g => g && { g, from: "con", kids: 0, test: 0, self: 0, hit: 0, verdict: "" });
  pollinate(s, self ? 1 : 2, 1);
  return s;
}

// ---------- genetics ----------
test("gametes of each genotype", () => {
  assert.deepEqual(gametes("AA"), ["A"]);
  assert.deepEqual(gametes("Aa"), ["A", "a"]);
  assert.deepEqual(gametes("aa"), ["a"]);
  assert.deepEqual(gametes("AaBb"), ["AB", "Ab", "aB", "ab"]);
  assert.deepEqual(gametes("AABb"), ["AB", "Ab"]);
  assert.deepEqual(gametes("aaBb"), ["aB", "ab"]);
  assert.deepEqual(gametes("AaBB"), ["AB", "aB"]);
  assert.deepEqual(gametes("Aabb"), ["Ab", "ab"]);
  assert.deepEqual(gametes("AAbb"), ["Ab"]);
  assert.deepEqual(gametes("aabb"), ["ab"]);
});

test("zygotes are written with the dominant allele first", () => {
  assert.equal(fuse("a", "A"), "Aa");
  assert.equal(fuse("aB", "Ab"), "AaBb");
  assert.equal(fuse("ab", "ab"), "aabb");
});

test("phenotypes: complete and incomplete dominance", () => {
  assert.deepEqual(["AA", "Aa", "aa"].map(g => phenotype(g)), ["d", "d", "r"]);
  assert.deepEqual(["AA", "Aa", "aa"].map(g => phenotype(g, true)), ["d", "h", "r"]);
  // incomplete dominance applies to gene A only
  assert.equal(phenotype("AaBb", true), "hd");
  assert.equal(phenotype("aabb", true), "rr");
  assert.equal(traitName(look("Aa", "color"), "color"), "hạt vàng");
  assert.equal(phenotypeName(look("aaBb", "two"), "two"), "xanh, trơn");
  assert.equal(traitName(look("Aa", "flower"), "flower"), "hoa hồng");
});

test("monohybrid Aa × Aa: 1 AA : 2 Aa : 1 aa and 3 dominant : 1 recessive", () => {
  assert.deepEqual(genotypeRatio("Aa", "Aa"), { AA: 1, Aa: 2, aa: 1 });
  assert.deepEqual(phenotypeRatio("Aa", "Aa"), { d: 3, r: 1 });
  assert.equal(chanceOf("Aa", "Aa", "d"), 0.75);
  assert.deepEqual(punnett("Aa", "Aa").grid, [["AA", "Aa"], ["Aa", "aa"]]);
});

test("test cross Aa × aa: 1 Aa : 1 aa, and AA × aa is uniform", () => {
  assert.deepEqual(genotypeRatio("Aa", "aa"), { Aa: 1, aa: 1 });
  assert.deepEqual(phenotypeRatio("Aa", "aa"), { d: 1, r: 1 });
  assert.deepEqual(genotypeRatio("AA", "aa"), { Aa: 1 });
  assert.equal(chanceOf("AA", "aa", "d"), 1);
  assert.equal(chanceOf("aa", "aa", "d"), 0);
});

test("dihybrid AaBb × AaBb: 9 : 3 : 3 : 1, out of the gametes", () => {
  assert.deepEqual(phenotypeRatio("AaBb", "AaBb"), { dd: 9, dr: 3, rd: 3, rr: 1 });
  assert.deepEqual(genotypeRatio("AaBb", "AaBb"), { AABB: 1, AABb: 2, AAbb: 1, AaBB: 2, AaBb: 4, Aabb: 2, aaBB: 1, aaBb: 2, aabb: 1 });
  assert.equal(punnett("AaBb", "AaBb").total, 16);
  assert.equal(chanceOf("AaBb", "AaBb", "dd"), 9 / 16);
  assert.deepEqual(phenotypeRatio("AaBb", "aabb"), { dd: 1, dr: 1, rd: 1, rr: 1 });
  // independent assortment: every two-gene class is the product of the one-gene chances
  for (const m of ["AABb", "AaBb", "Aabb"]) for (const f of ["AaBb", "aaBB", "aabb"]) for (const a of "dr") for (const b of "dr") {
    const pb = chanceOf(m.slice(2).replace(/b/g, "a").replace(/B/g, "A"), f.slice(2).replace(/b/g, "a").replace(/B/g, "A"), b);
    assert.ok(Math.abs(chanceOf(m, f, a + b) - chanceOf(m.slice(0, 2), f.slice(0, 2), a) * pb) < 1e-12);
  }
});

test("incomplete dominance: Aa × Aa gives 1 : 2 : 1, red × white gives only pink", () => {
  assert.deepEqual(phenotypeRatio("Aa", "Aa", true), { d: 1, h: 2, r: 1 });
  assert.equal(chanceOf("Aa", "Aa", "d", true), 0.25);
  assert.equal(chanceOf("AA", "aa", "h", true), 1);
  // with a second, completely dominant gene: (1 : 2 : 1)(3 : 1)
  assert.deepEqual(phenotypeRatio("AaBb", "AaBb", true), { dd: 3, dr: 1, hd: 6, hr: 2, rd: 3, rr: 1 });
});

// ---------- chance ----------
test("the same seed gives the same crop, and batches add up", () => {
  const all = offspring(7, "AaBb", "AaBb", 0, 300);
  assert.equal(all.length, 300);
  assert.deepEqual(offspring(7, "AaBb", "AaBb", 0, 300), all);
  assert.deepEqual([...offspring(7, "AaBb", "AaBb", 0, 100), ...offspring(7, "AaBb", "AaBb", 100, 300)], all);
  assert.notDeepEqual(offspring(8, "AaBb", "AaBb", 0, 300), all);
  const possible = punnett("AaBb", "AaBb").genotypes.map(g => g.genotype);
  for (const g of all) assert.ok(possible.includes(g));
  const s = crossed("color", "Aa", "Aa", true);
  for (const n of [40, 4, 400, 4]) { setBatch(s, n); const next = nextCrop(s); harvest(s); assert.deepEqual(lastCrop(s), next); assert.equal(lastCrop(s).length, n); }
  assert.equal(totalOf(s), 448);
  assert.equal(countAll(s).d + countAll(s).r, 448);
  assert.deepEqual(history(s).map(h => h.n), [40, 4, 400, 4]);
  assert.equal(history(s).reduce((a, h) => a + h.left, 0), countAll(s).d);
  // the crop survives a save and reload
  const again = sanitize(JSON.parse(JSON.stringify(s)), initialState());
  assert.deepEqual(countAll(again), countAll(s));
});

test("the generator is fair over many seeds: each combination of gametes is equally likely", () => {
  const cells = {};
  const first = {};
  let seed = 1865;
  for (let i = 0; i < 4000; i++) {
    seed = nextSeed(seed);
    const kids = offspring(seed, "AaBb", "AaBb", 0, 10);
    first[kids[0]] = (first[kids[0]] ?? 0) + 1;
    for (const g of kids) cells[g] = (cells[g] ?? 0) + 1;
  }
  for (const [counts, n] of [[cells, 40000], [first, 4000]]) for (const { genotype, count } of punnett("AaBb", "AaBb").genotypes) {
    const p = count / 16;
    assert.ok(Math.abs(counts[genotype] / n - p) < 4 * Math.sqrt((p * (1 - p)) / n), `${genotype}: ${counts[genotype]}/${n}, expected ${p}`);
  }
  // neighbouring seeds are independent too
  let d = 0;
  for (let k = 0; k < 20000; k++) d += rng(k)() < 0.5 ? 1 : 0;
  assert.ok(Math.abs(d / 20000 - 0.5) < 0.015);
});

test("small samples wander, large ones come close; 3 : 1 is never forced on a group of four", () => {
  const spread = n => { let sum = 0; let seed = 5; for (let i = 0; i < 400; i++) { seed = nextSeed(seed); const t = tally(offspring(seed, "Aa", "Aa", 0, n)); sum += ((t.d ?? 0) / n - 0.75) ** 2; } return Math.sqrt(sum / 400); };
  const [a, b, c] = SIZES.map(spread);
  SIZES.forEach((n, i) => assert.ok(Math.abs([a, b, c][i] / Math.sqrt(0.1875 / n) - 1) < 0.15, `n = ${n}`)); // √(pq/n)
  // groups of four follow the binomial distribution: exactly 3 : 1 in 27/64 of them
  const groups = [0, 0, 0, 0, 0];
  let seed = 11;
  for (let i = 0; i < 6000; i++) { seed = nextSeed(seed); groups[tally(offspring(seed, "Aa", "Aa", 0, 4)).d ?? 0]++; }
  [1, 12, 54, 108, 81].forEach((q, k) => assert.ok(Math.abs(groups[k] / 6000 - q / 256) < 0.02, `${k} yellow: ${groups[k]}`));
});

test("a guess is close within chance, and must be exact when chance plays no part", () => {
  assert.equal(tolerance(40, 1), 0);
  assert.equal(tolerance(40, 0), 0);
  assert.equal(tolerance(4, 0.75), 1);
  assert.equal(tolerance(40, 0.75), 4);
  assert.equal(tolerance(400, 0.75), 12);
  const s = initialState();
  pollinate(s, 1, 2);
  setGuess(s, 39);
  assert.equal(harvest(s).close, false); // 40 yellow
  setGuess(s, 40);
  assert.equal(harvest(s).close, true);
  s.guess = -1;
  assert.equal(harvest(s).close, false);
});

// ---------- the garden ----------
test("yellow × green: green vanishes in F1 and comes back in F2", () => {
  for (const [f, m] of [[1, 2], [2, 1]]) { // reciprocal crosses agree
    const s = initialState();
    assert.equal(missionMet(s), false);
    assert.equal(finish(s), false);
    pollinate(s, f, m);
    assert.equal(s.cross.gen, "F1");
    assert.deepEqual(harvest(s).counts, { d: 40, r: 0 });
    assert.equal(missionMet(s), false);
    assert.equal(finish(s), false);
    const p = sow(s, 3, 7);
    assert.deepEqual([p.g, p.from], ["Aa", "F1"]);
    pollinate(s, 3, 3);
    assert.equal(s.cross.gen, "F2");
    setBatch(s, 400);
    const r = harvest(s);
    assert.ok(r.counts.r > 60 && r.counts.r < 140);
    assert.equal(finish(s), true);
    assert.equal(finish(s), false, "a finished job is reported once");
    assert.deepEqual(s.done, ["green"]);
  }
});

test("job 1 is not met by green seeds that have a green parent, nor by a harvest without green", () => {
  const s = initialState();
  pollinate(s, 2, 2);
  assert.equal(harvest(s).counts.r, 40);
  assert.equal(missionMet(s), false);
  pollinate(s, 1, 2); harvest(s); sow(s, 3, 0);
  pollinate(s, 3, 2); // F1 × green: half green, but one parent is green
  harvest(s);
  assert.ok(countLast(s).r > 0);
  assert.equal(missionMet(s), false);
  pollinate(s, 1, 3); // true yellow × F1: all yellow
  harvest(s);
  assert.equal(countLast(s).r, 0);
  assert.equal(missionMet(s), false);
});

test("a true-breeding plant keeps breeding true, and a sown seed keeps its own genotype", () => {
  const s = initialState();
  pollinate(s, 1, 1);
  assert.equal(s.cross.gen, "P");
  harvest(s);
  assert.equal(countLast(s).r, 0);
  assert.equal(sow(s, 3, 0).from, "P");
  const f2 = crossed("color", "Aa", "Aa", true);
  harvest(f2);
  const kids = lastCrop(f2);
  for (const i of [0, 5, 17, 39]) { assert.equal(sow(f2, 3, i).g, kids[i]); }
  assert.equal(sow(f2, 3, 40), null);
  assert.equal(sow(f2, 0, 1), null);
  assert.equal(sow(f2, 4, 1), null);
});

test("digging up the mother ends her harvest; the seeds in the tray stay", () => {
  const s = initialState();
  pollinate(s, 1, 2);
  harvest(s);
  assert.equal(canHarvest(s), true);
  sow(s, 1, 0); // the father is no longer needed
  assert.equal(canHarvest(s), true);
  sow(s, 2, 0);
  assert.equal(canHarvest(s), false);
  assert.equal(harvest(s), null);
  assert.equal(countLast(s).d, 40);
});

test("harvests of one cross are capped", () => {
  const s = crossed("color", "Aa", "Aa", true);
  setBatch(s, 400);
  for (let i = 0; i < MAX_HARVESTS; i++) assert.ok(harvest(s));
  assert.equal(harvest(s), null);
  assert.ok(totalOf(s) <= MAX_OFFSPRING);
  assert.ok(Math.abs(countAll(s).d / totalOf(s) - 0.75) < 4 * Math.sqrt(0.1875 / totalOf(s)));
});

// ---------- AA or Aa? ----------
test("chance that an Aa plant shows only yellow: (1/2)ⁿ in a test cross, (3/4)ⁿ when selfed", () => {
  assert.equal(chanceIfHet({ test: 4, self: 0 }), 1 / 16);
  assert.equal(chanceIfHet({ test: 0, self: 2 }), 9 / 16);
  assert.equal(chanceIfHet({ test: 1, self: 1 }), 3 / 8);
  // and it is what the generator does
  let all = 0, selfed = 0, seed = 3;
  for (let i = 0; i < 8000; i++) {
    seed = nextSeed(seed);
    all += offspring(seed, "Aa", "aa", 0, 4).every(g => g === "Aa") ? 1 : 0;
    selfed += offspring(seed, "Aa", "Aa", 0, 4).every(g => g !== "aa") ? 1 : 0;
  }
  assert.ok(Math.abs(all / 8000 - 1 / 16) < 0.012, String(all));
  assert.ok(Math.abs(selfed / 8000 - 81 / 256) < 0.022, String(selfed));
});

test("one green seed proves Aa; only-yellow seeds make AA likely but are never called certain", () => {
  const s = initialState();
  startMission(s, "mystery");
  assert.deepEqual(s.plants.map(p => p.g), ["Aa", "aa", "AA"]);
  for (const v of ["AA", "Aa"]) assert.equal(judge(s, 1, v).ok, false, "no evidence yet");
  // plant 3 is AA: four yellow seeds are not enough, and Aa is not proven either
  setBatch(s, 4);
  pollinate(s, 2, 3);
  harvest(s);
  assert.equal(plantAt(s, 3).test, 4);
  assert.equal(judge(s, 3, "AA").ok, false);
  assert.match(judge(s, 3, "AA").sub, /6,25 %/);
  assert.equal(judge(s, 3, "Aa").ok, false);
  harvest(s); // eight in all: 1/256
  const r = setVerdict(s, 3, "AA");
  assert.equal(r.ok, true);
  assert.match(words(r), /rất có thể/);
  assert.match(words(r), /không phải chắc chắn/);
  assert.equal(finish(s), false, "the other plant is still open");
  // plant 1 is Aa
  setBatch(s, 40);
  pollinate(s, 1, 2);
  harvest(s);
  assert.ok(plantAt(s, 1).hit > 0);
  assert.equal(judge(s, 1, "AA").ok, false);
  assert.equal(setVerdict(s, 1, "Aa").ok, true);
  assert.equal(finish(s), true);
});

test("the verdict rests on the evidence alone, whatever the hidden genotype is", () => {
  const s = initialState();
  startMission(s, "mystery");
  for (const g of ["AA", "Aa"]) for (const n of [0, 3, 6, 7, 40]) {
    Object.assign(s.plants[0], { g, test: n, self: 0, hit: 0, verdict: "" });
    assert.equal(judge(s, 1, "AA").ok, n >= 7, `${g}, ${n}`); // (1/2)⁷ < 1 % < (1/2)⁶
    assert.equal(judge(s, 1, "Aa").ok, false);
    Object.assign(s.plants[0], { test: 0, self: n });
    assert.equal(judge(s, 1, "AA").ok, n >= 17);
    assert.equal(chanceIfHet({ test: 0, self: n }) < LIMIT, n >= 17);
  }
  // an unlucky "AA" is taken back as soon as a green seed turns up
  Object.assign(s.plants[0], { g: "Aa", test: 7, self: 0, hit: 0, verdict: "AA" });
  setBatch(s, 40);
  pollinate(s, 2, 1);
  harvest(s);
  assert.equal(s.plants[0].verdict, "");
});

test("a cross that says nothing about the plant is not counted as evidence", () => {
  const s = initialState();
  startMission(s, "mystery");
  pollinate(s, 3, 1); // AA × Aa: all yellow whatever plant 1 is
  harvest(s);
  assert.deepEqual([1, 3].map(b => plantAt(s, b).test + plantAt(s, b).self), [0, 0]);
  assert.equal(judge(s, 1, "AA").ok, false);
  assert.match(judge(s, 1, "AA").title, /chưa nói được gì/);
});

test("mystery pairs: every combination occurs, so one plant tells nothing about the other", () => {
  const s = initialState();
  startMission(s, "mystery");
  const seen = new Set();
  for (let i = 0; i < 4; i++) { seen.add(s.plants[0].g + s.plants[2].g); assert.equal(s.plants[1].g, "aa"); nextPair(s); }
  assert.equal(seen.size, 4);
  assert.equal(sow(Object.assign(s, { shown: true }), 1, 0), null);
  assert.equal(isLocked(s), true);
});

// ---------- the other jobs ----------
test("job 3: green round seeds appear in F2 although neither line has them", () => {
  const s = initialState();
  startMission(s, "combo");
  assert.deepEqual([1, 2].map(b => lookAt(s, b)), ["dd", "rr"]);
  pollinate(s, 2, 1);
  assert.deepEqual(harvest(s).counts, { rd: 0, dd: 40, dr: 0, rr: 0 });
  assert.equal(missionMet(s), false);
  sow(s, 3, 0);
  assert.equal(plantAt(s, 3).g, "AaBb");
  pollinate(s, 3, 3);
  setBatch(s, 400);
  const r = harvest(s);
  for (const [key, p] of [["dd", 9], ["dr", 3], ["rd", 3], ["rr", 1]]) assert.ok(Math.abs(r.counts[key] - 25 * p) < 4 * Math.sqrt(25 * p * (1 - p / 16)), key);
  assert.equal(r.got, r.counts.rd);
  assert.equal(finish(s), true);
});

test("job 4: only red × white gives a bed of pink, and four plants are not a bed", () => {
  const s = initialState();
  startMission(s, "pink");
  assert.deepEqual([1, 2, 3].map(b => lookAt(s, b)), ["d", "h", "r"]);
  for (const [f, m] of [[2, 2], [1, 2], [2, 3], [1, 1], [3, 3]]) { pollinate(s, f, m); harvest(s); assert.equal(missionMet(s), false, `${f} × ${m}`); }
  pollinate(s, 3, 1);
  setBatch(s, 4);
  harvest(s);
  assert.equal(missionMet(s), false);
  setBatch(s, 40);
  assert.equal(harvest(s).counts.h, 40);
  assert.equal(finish(s), true);
});

test("free garden: packets hold what they say, and the jobs cannot be changed from there", () => {
  const s = initialState();
  assert.equal(setBed(s, 3, "Aa"), false);
  startMission(s, "free");
  for (const kind of Object.keys(KINDS)) {
    setKind(s, kind);
    for (const [id, [g, from]] of Object.entries(PACKETS[kind])) {
      assert.equal(setBed(s, 3, id), true);
      assert.equal(plantAt(s, 3).g, g);
      assert.equal(from === "P", gametes(g).length === 1);
    }
    assert.equal(setBed(s, 3, "zz"), false);
    assert.equal(setBed(s, 3, ""), true);
    assert.equal(plantAt(s, 3), null);
    assert.equal(pollinate(s, 3, 1), false);
  }
  assert.equal(missionMet(s), false);
});

// ---------- the notebook ----------
const write = s => { for (const t of tokensOf(s)) for (let i = 0; i < 2; i++) placeGamete(s, t); };

test("gametes are written by the learner and wrong ones are refused with a reason", () => {
  const s = initialState();
  assert.equal(bookReady(s), false);
  pollinate(s, 1, 2);
  assert.equal(bookReady(s), false, "first look at the seeds");
  harvest(s);
  assert.equal(bookReady(s), true);
  assert.equal(squareOf(s), null);
  assert.equal(placeGamete(s, "A").ok, false);
  cycleHypothesis(s, "m", 0); // green mother: AA cannot be
  assert.match(clash(s, "m"), /hạt xanh/);
  setHypothesis(s, "m", 0, "aa");
  assert.equal(clash(s, "m"), "");
  setHypothesis(s, "f", 0, "Aa");
  assert.match(clash(s, "f"), /thuần chủng/);
  setHypothesis(s, "f", 0, "AA");
  assert.equal(placeGamete(s, "Aa").ok, false);
  assert.match(placeGamete(s, "Aa").title, /chưa phải là giao tử/);
  assert.equal(placeGamete(s, "A", "row", 0).ok, false, "aa makes no A");
  assert.equal(placeGamete(s, "a", "row", 0).ok, true);
  assert.equal(squareDone(s), false);
  assert.equal(theory(s), null);
  assert.deepEqual(placeGamete(s, "A"), { ok: true, side: "col", index: 0 });
  assert.deepEqual(squareOf(s).grid, [["Aa"]]);
  assert.equal(theory(s), 1);
  assert.equal(compare(s).status, "fits");
  assert.equal(explainsNow(s), true);
  assert.equal(explainsNow(s), false, "once per cross");
});

test("the square is judged by the harvest: impossible, unlikely, too few, fits", () => {
  const mk = (g, h, n, m = "Aa") => {
    const s = crossed("color", g, m);
    s.cross.harvests = n;
    setHypothesis(s, "m", 0, h);
    setHypothesis(s, "f", 0, m);
    write(s);
    return compare(s);
  };
  assert.equal(mk("Aa", "AA", [400]).status, "impossible");
  assert.equal(mk("AA", "Aa", [400]).status, "unlikely");
  assert.equal(mk("Aa", "Aa", [400]).status, "fits");
  assert.equal(mk("Aa", "Aa", [4]).status, "few");
  assert.equal(mk("Aa", "Aa", []).status, "untested");
  assert.equal(mk("Aa", "aa", [400]).status, "clash");
  // four yellow seeds cannot rule out Aa × aa
  const s = crossed("color", "AA", "aa");
  s.cross.harvests = [4];
  setHypothesis(s, "m", 0, "Aa"); setHypothesis(s, "f", 0, "aa"); write(s);
  assert.equal(compare(s).status, "few");
});

test("the true genotypes are almost never rejected", () => {
  let bad = 0, runs = 0;
  for (const [kind, m, f] of [["color", "Aa", "Aa"], ["color", "Aa", "aa"], ["two", "AaBb", "AaBb"], ["flower", "Aa", "Aa"]]) {
    let seed = 99;
    for (let i = 0; i < 150; i++) {
      seed = nextSeed(seed);
      const s = crossed(kind, m, f);
      s.cross.seed = seed;
      s.cross.harvests = [SIZES[i % 3]];
      for (let gene = 0; gene < KINDS[kind].genes; gene++) { setHypothesis(s, "m", gene, m.slice(gene * 2, gene * 2 + 2)); setHypothesis(s, "f", gene, f.slice(gene * 2, gene * 2 + 2)); }
      write(s);
      runs++;
      if (!["fits", "few"].includes(compare(s).status)) bad++;
    }
  }
  assert.ok(bad <= 2, `${bad} of ${runs}`);
});

test("one selfed plant is both parents in the notebook, and two genes need four gametes each", () => {
  const s = crossed("two", "AaBb", "AaBb", true);
  harvest(s);
  setHypothesis(s, "m", 0, "Aa");
  assert.equal(isWritten(s.hm), false);
  setHypothesis(s, "m", 1, "Bb");
  assert.equal(s.hf, "AaBb");
  assert.deepEqual([s.rows.length, s.cols.length], [4, 4]);
  write(s);
  assert.equal(squareOf(s).total, 16);
  assert.equal(theory(s), 3 / 16);
});

// ---------- words ----------
test("percentages and chances stay true after rounding", () => {
  assert.equal(shareText(33, 40), "82,5 %");
  assert.equal(shareText(7, 40), "17,5 %");
  for (const n of SIZES) for (let k = 0; k <= n; k++) assert.ok(Math.abs(parseFloat(shareText(k, n).replace(",", ".")) - (100 * k) / n) < 1e-9);
  assert.equal(chanceText(1 / 16), "6,25 %");
  assert.equal(chanceText(0.5 ** 40), "chưa tới 0,1 %");
  for (let n = 1; n < 60; n++) { const t = chanceText(0.5 ** n); if (t.startsWith("chưa")) assert.ok(0.5 ** n < 0.001); else assert.notEqual(t, "0 %"); }
});

/** Checks that hold for every sentence about a harvest. */
function checkWords(s) {
  const seen = countLast(s), n = s.cross.harvests.at(-1), { title, sub } = resultWords(s), text = `${title} ${sub}`;
  assert.ok(!/undefined|NaN|null|\bvàng 0\b/.test(text), text);
  const present = KINDS[s.kind].order.filter(k => seen[k] > 0);
  if (/đều|Cả \d+ cây/.test(title)) assert.equal(present.length, 1, text);
  if (/Hạt xanh trở lại/.test(title)) assert.ok(seen.r > 0 && look(s.cross.gm, "color") === "d", text);
  if (/đúng 3 : 1/.test(sub)) assert.deepEqual([seen.d, seen.r], [3, 1]);
  if (/Không phải 3 : 1/.test(sub)) assert.ok(n === 4 && seen.r !== 1, text);
  if (/nó là Aa/.test(sub)) assert.ok([s.cross.gm, s.cross.gf].includes("Aa"), text);
  if (/hai màu/.test(sub)) assert.equal(present.length, 2, text);
  if (/Đỏ lai trắng/.test(sub)) assert.deepEqual([s.cross.gm, s.cross.gf].sort(), ["AA", "aa"]);
  if (/Bố và mẹ đều không có kiểu này/.test(sub)) assert.ok(look(s.cross.gm, "two") !== "rd" && look(s.cross.gf, "two") !== "rd");
  if (/hoa \S+ chỉ có một loại allele/.test(sub)) assert.ok(gametes(s.cross.gm).length === 1 && gametes(s.cross.gf).length === 1, text);
  if (/không có nghĩa là nhiều hơn/.test(sub)) assert.ok(seen.r >= seen.d);
  if (/cả hai cây hạt vàng đều giữ allele a/.test(sub)) assert.ok(s.cross.gm === "Aa" && s.cross.gf === "Aa");
  for (const m of title.matchAll(/(\d+) vàng, (\d+) xanh\./g)) assert.deepEqual([+m[1], +m[2]], [seen.d, seen.r]);
}

test("every sentence about a harvest is true for every cross, size and many seeds", () => {
  for (const kind of Object.keys(KINDS)) {
    const all = KINDS[kind].genes === 2 ? PAIRS[0].flatMap(a => PAIRS[1].map(b => a + b)) : PAIRS[0];
    for (const m of all) for (const f of all) for (const n of SIZES) for (let k = 0; k < (n === 400 ? 2 : 12); k++) {
      const s = crossed(kind, m, f, m === f && k % 2 === 1);
      s.cross.seed = nextSeed(k * 7919 + n);
      if (k % 3 === 0) { s.cross.pm = gametes(m).length === 1; s.cross.pf = gametes(f).length === 1; }
      setBatch(s, n);
      harvest(s);
      checkWords(s);
      assert.ok(countWords(countLast(s), kind).length > 0);
    }
  }
});

// ---------- anything reachable, anything forged ----------
function checkState(s) {
  assert.ok(Object.hasOwn(KINDS, s.kind) && Object.hasOwn(MISSIONS, s.mission));
  assert.equal(s.plants.length, 3);
  const genes = KINDS[s.kind].genes;
  for (const p of s.plants) if (p) { assert.equal(p.g.length, genes * 2); assert.ok(p.hit >= 0 && p.hit <= p.kids && p.test + p.self <= p.kids); assert.ok(chanceIfHet(p) >= 0 && chanceIfHet(p) <= 1); if (p.hit) assert.equal(p.g, "Aa"); }
  const n = totalOf(s);
  assert.ok(n <= MAX_OFFSPRING);
  assert.equal(Object.values(countAll(s)).reduce((a, b) => a + b, 0), n);
  if (s.shown) { assert.ok(n > 0); checkWords(s); }
  assert.ok(s.guess >= -1 && s.guess <= s.batch);
  for (const h of history(s)) assert.ok(h.left >= 0 && h.left <= h.n);
  const { title, sub } = headline(s);
  assert.ok(title && title.length < 90 && sub.length < 150, `${title} | ${sub}`);
  assert.ok(!/undefined|NaN|null/.test(title + sub), title + sub);
  if (s.cross) {
    for (const [h, slots] of [[s.hm, s.rows], [s.hf, s.cols]]) if (isWritten(h)) assert.equal(slots.length, gametes(h).length); else assert.equal(slots.length, 0);
    const c = compare(s);
    assert.ok(!/undefined|NaN/.test(JSON.stringify(c)));
    if (c.status === "impossible") assert.notEqual([s.hm, s.hf].join(), [s.cross.gm, s.cross.gf].join());
    if (c.status === "clash") assert.notEqual([s.hm, s.hf].join(), [s.cross.gm, s.cross.gf].join());
    const t = theory(s);
    assert.ok(t === null || (t >= 0 && t <= 1));
  } else assert.equal(s.shown, false);
  for (const id of s.done) assert.ok(TASKS.includes(id));
}

test("fuzz: random play never breaks the garden, and a save can always be reopened", () => {
  const random = rng(20260101);
  const pick = list => list[Math.floor(random() * list.length)];
  let s = initialState();
  let goals = 0;
  for (let i = 0; i < 6000; i++) {
    const move = Math.floor(random() * 15);
    const bed = pick([1, 2, 3]);
    if (move < 3) pollinate(s, bed, pick([1, 2, 3]));
    else if (move < 6) { harvest(s); if (finish(s)) goals++; }
    else if (move === 6) setBatch(s, pick(SIZES));
    else if (move === 7) setGuess(s, random() * 500 - 20);
    else if (move === 8) sow(s, bed, Math.floor(random() * s.batch));
    else if (move === 9) { if (random() < 0.12) startMission(s, pick(Object.keys(MISSIONS))); }
    else if (move === 10) { if (s.mission === "free") random() < 0.1 ? setKind(s, pick(Object.keys(KINDS))) : setBed(s, bed, pick(["", ...Object.keys(PACKETS[s.kind])])); }
    else if (move === 11) { setVerdict(s, bed, pick(["AA", "Aa"])); if (finish(s)) goals++; }
    else if (move === 12) cycleHypothesis(s, pick(["m", "f"]), pick([0, 1]));
    else if (move === 13) { placeGamete(s, pick([...tokensOf(s), "x"]), pick([undefined, "row", "col"]), pick([undefined, 0, 1, 3, 9])); explainsNow(s); }
    else {
      const again = sanitize(JSON.parse(JSON.stringify(s)), initialState());
      assert.deepEqual(countAll(again), countAll(s));
      assert.deepEqual(again.plants, s.plants);
      assert.equal(again.won, s.won);
      assert.deepEqual(again.cross, s.cross);
      s = again;
    }
    checkState(s);
  }
  assert.ok(goals > 5, String(goals));
});

test("a forged state is cut down to something safe", () => {
  const random = rng(77);
  const junk = [null, undefined, NaN, Infinity, -1, 0, 1, 2, 3, 1e12, 1.5, "", "AA", "Aa", "aa", "AaBb", "zz", "__proto__", "P", "F1", "F2", "?", true, false, [], {}, [4, 40, "x", -4, 400], ["A", "A"], ["A", "a"], [1, 2, 3], ["green", "green", "x"]];
  const pick = () => junk[Math.floor(random() * junk.length)];
  for (let i = 0; i < 6000; i++) {
    const x = JSON.parse(JSON.stringify(initialState()));
    x.mission = random() < 0.8 ? ["green", "mystery", "combo", "pink", "free"][i % 5] : pick();
    x.kind = random() < 0.8 ? ["color", "two", "flower"][i % 3] : pick();
    for (const key of Object.keys(x)) if (random() < 0.3 && key !== "mission" && key !== "kind") x[key] = pick();
    if (random() < 0.6) x.plants = [0, 1, 2].map(() => (random() < 0.2 ? pick() : { g: pick(), from: pick(), kids: pick(), test: pick(), self: pick(), hit: pick(), verdict: pick() }));
    if (random() < 0.7) { x.cross = {}; for (const key of ["mother", "father", "gm", "gf", "self", "pm", "pf", "gen", "seed", "harvests", "explained"]) x.cross[key] = pick(); if (random() < 0.7) x.cross.gm = x.cross.gf = x.kind === "two" ? "AaBb" : "Aa"; }
    const s = sanitize(x, initialState());
    checkState(s);
    pollinate(s, 1, 2); harvest(s); finish(s);
    checkState(s);
  }
  // restoring a state never counts as an achievement: finish() needs won = false and a real condition
  assert.equal(finish(sanitize({ mission: "green", won: true, done: ["green"] }, initialState())), false);
  assert.equal(sanitize({ mission: "green", won: true }, initialState()).won, false);
});

test("job 3: more seeds are advised only when they could help; the free garden has no customer", () => {
  const all = ["AABB", "AAbb", "aaBB", "aabb", "AaBb"];
  for (const mission of ["combo", "free"]) for (const mother of all) for (const father of all) {
    const s = { ...initialState(), kind: "two" };
    startMission(s, mission);
    s.plants = [mother, father].map(g => ({ g, from: g === "AaBb" ? "F1" : "P", kids: 0, test: 0, self: 0, hit: 0, verdict: "" })).concat(null);
    pollinate(s, 2, mother === father ? 2 : 1);
    harvest(s);
    const { sub } = resultWords(s);
    const possible = chanceOf(mother, father, "rd") > 0;
    if (/Hái thêm/.test(sub)) assert.ok(possible, `${mother} × ${father}: ${sub}`);
    if (/không thể/.test(sub)) assert.ok(!possible, `${mother} × ${father}: ${sub}`);
    if (mission === "free") assert.doesNotMatch(sub, /khách|Hái thêm/);
  }
});
