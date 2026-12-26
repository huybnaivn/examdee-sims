import test from "node:test";
import assert from "node:assert/strict";
import {
  initialState, random, dropBall, dropByHand, pour, finishPour, advance, clear, empty, busy, landed, newBoard, pickSlot, startTask,
  choose, binomial, distribution, theory, stats, maxGap, afterSame, noteTry, readTry, hits, quizOpen,
  slotOf, turns, spell, foundIn, allPaths, newTrace, turn, targetDone, allFound, fillPaths,
  defaultPrizes, averagePrize, till, isFair, setPrize, stallOutcome, missionMet, sanitize,
  percent, points, apart, isBell, slotStory, speech,
  MAX_ROWS, MAX_BALLS, MARKS, TICKET, TRIES, FRIENDS, RANGE, TASKS, GAP_GOAL, GAP_BALLS, FAIR, FAIR_PRIZE, FLY,
} from "./model.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const sum = a => a.reduce((x, y) => x + y, 0);
const fresh = (rows, p, seed = 1) => {
  const s = { ...initialState(), rows, p, seed };
  clear(s);
  return s;
};
const drop = (s, n) => {
  for (let i = 0; i < n; i++) dropBall(s);
  return s;
};
const copy = s => JSON.parse(JSON.stringify(s, (k, v) => (k.startsWith("_") ? undefined : v)));

// ---------- probability ----------
test("binomial probabilities match C(n,k)·p^k·(1−p)^(n−k) and sum to 1", () => {
  assert.equal(choose(8, 4), 70);
  assert.equal(choose(12, 6), 924);
  assert.equal(choose(5, 0), 1);
  near(binomial(8, 4, 0.5), 70 / 256);
  near(binomial(3, 2, 0.3), 3 * 0.09 * 0.7);
  near(binomial(4, 0, 0.25), 0.75 ** 4);
  const fact = n => (n <= 1 ? 1 : n * fact(n - 1));
  for (let n = 1; n <= MAX_ROWS; n++) {
    for (const p of [0, 0.05, 0.3, 0.5, 0.85, 1]) {
      let total = 0;
      for (let k = 0; k <= n; k++) {
        near(binomial(n, k, p), (fact(n) / fact(k) / fact(n - k)) * p ** k * (1 - p) ** (n - k), 1e-12);
        total += binomial(n, k, p);
      }
      near(total, 1, 1e-12);
      near(sum(distribution(n, p)), 1, 1e-12);
    }
  }
});

test("the distribution has mean np and variance np(1−p)", () => {
  for (let n = 1; n <= MAX_ROWS; n++) {
    for (const p of [0, 0.2, 0.5, 0.75, 1]) {
      let mean = 0;
      for (let k = 0; k <= n; k++) mean += k * binomial(n, k, p);
      let variance = 0;
      for (let k = 0; k <= n; k++) variance += (k - mean) ** 2 * binomial(n, k, p);
      near(mean, n * p, 1e-10);
      near(variance, n * p * (1 - p), 1e-10);
      near(theory(n, p).mean, n * p);
      near(theory(n, p).sd ** 2, n * p * (1 - p));
    }
  }
});

test("sample statistics: mean and standard deviation (dividing by N)", () => {
  const r = stats([1, 0, 2, 1]); // values 0, 2, 2, 3
  assert.equal(r.n, 4);
  near(r.mean, 1.75);
  near(r.sd, Math.sqrt((1.75 ** 2 + 2 * 0.25 ** 2 + 1.25 ** 2) / 4));
  assert.deepEqual(stats([0, 0, 0]), { n: 0, mean: 0, sd: 0 });
});

test("the seeded generator is deterministic and uniform enough", () => {
  const a = { seed: 42 };
  const b = { seed: 42 };
  const c = { seed: 43 };
  const xs = Array.from({ length: 1000 }, () => random(a));
  assert.deepEqual(xs, Array.from({ length: 1000 }, () => random(b)));
  assert.notDeepEqual(xs, Array.from({ length: 1000 }, () => random(c)));
  assert.ok(xs.every(x => x >= 0 && x < 1));
  near(xs.reduce((s, x) => s + x, 0) / 1000, 0.5, 0.03);
  assert.ok(Number.isInteger(a.seed) && a.seed >= 0 && a.seed <= 0xffffffff);
});

// ---------- balls ----------
test("a ball's slot is the number of right turns on the very path it is drawn on", () => {
  const s = fresh(9, 0.35, 5);
  for (let i = 0; i < 300; i++) {
    const before = [...s.bins];
    const b = dropByHand(s);
    assert.equal(b.path.length, 9);
    assert.ok(b.path.every(t => t === 0 || t === 1));
    assert.equal(b.slot, sum(b.path));
    s.bins.forEach((c, k) => assert.equal(c - before[k], k === b.slot ? 1 : 0));
  }
  s.pending = 200;
  s._balls = [];
  for (let i = 0; i < 1200 && busy(s); i++) for (const b of advance(s, 1 / 120)) assert.equal(b.slot, sum(b.path));
});

test("every peg is an independent turn with probability p", () => {
  const s = fresh(6, 0.7, 99), N = 30000;
  const right = Array(6).fill(0);
  let both = 0, first = 0;
  for (let i = 0; i < N; i++) {
    const path = dropBall(s);
    path.forEach((t, j) => (right[j] += t));
    first += path[0];
    both += path[0] & path[1];
  }
  for (const r of right) near(r / N, 0.7, 0.012);
  near(both / first, 0.7, 0.012); // after a right turn the next peg is no more and no less likely to send it right
});

test("a saved state replays identically", () => {
  assert.deepEqual(initialState(), initialState());
  const s = drop(fresh(10, 0.35, 7), 37);
  const saved = sanitize(copy(s), initialState());
  drop(s, 500);
  drop(saved, 500);
  assert.deepEqual(saved.bins, s.bins);
  assert.equal(saved.seed, s.seed);
  // the animated route drops the same balls as dropping them directly
  const anim = fresh(10, 0.35, 7);
  anim.pending = 37;
  while (busy(anim)) advance(anim, 1 / 120);
  assert.deepEqual(anim.bins, drop(fresh(10, 0.35, 7), 37).bins);
});

test("a state saved in the middle of a pour comes back with exactly the balls the learner would have seen", () => {
  const s = fresh(8, 0.5, 11);
  pour(s, 1000);
  for (let i = 0; i < 200; i++) advance(s, 1 / 120);
  assert.ok(s.pending > 0 && s._balls.length > 0);
  const back = sanitize(copy(s), initialState());
  while (busy(s)) advance(s, 1 / 120);
  assert.equal(back.pending, 0);
  assert.deepEqual([back.bins, back.seed, back.again, back.last], [s.bins, s.seed, s.again, s.last]);
});

test("with p = 0 or p = 1 every ball lands in the end slot", () => {
  for (const rows of [1, 5, MAX_ROWS]) {
    const left = drop(fresh(rows, 0), 300);
    assert.equal(left.bins[0], 300);
    const right = drop(fresh(rows, 1), 300);
    assert.equal(right.bins[rows], 300);
    assert.deepEqual([stats(right.bins).mean, stats(right.bins).sd], [rows, 0]);
  }
});

test("a large sample is close to the theory", () => {
  for (const [rows, p] of [[8, 0.5], [12, 0.3], [5, 0.8]]) {
    const N = 40000;
    const s = drop(fresh(rows, p, 123), N);
    assert.equal(stats(s.bins).n, N);
    for (let k = 0; k <= rows; k++) near(s.bins[k] / N, binomial(rows, k, p), 0.01);
    near(stats(s.bins).mean, theory(rows, p).mean, 0.03);
    near(stats(s.bins).sd, theory(rows, p).sd, 0.03);
    assert.ok(maxGap(s.bins, p).share < 0.01);
  }
});

test("a pour leaves the funnel steadily and ends idle; the slots show only balls that have landed", () => {
  const s = fresh(6, 0.5);
  assert.equal(busy(s), false);
  assert.equal(pour(s, 10), 10);
  let t = 0;
  while (busy(s)) {
    advance(s, 1 / 120);
    t += 1 / 120;
    assert.equal(sum(landed(s)) + s._balls.length + s.pending, 10);
    assert.ok(landed(s).every(c => c >= 0));
  }
  assert.equal(stats(s.bins).n, 10);
  assert.ok(t > 6 * FLY && t < 2.5, `10 balls took ${t} s`);
  pour(s, 1000);
  t = 0;
  while (busy(s)) { advance(s, 1 / 120); t += 1 / 120; }
  assert.equal(stats(s.bins).n, 1010);
  assert.ok(t > 4 && t < 12, `1000 balls took ${t} s`);
  s.pending = 5;
  clear(s);
  assert.deepEqual([stats(s.bins).n, s.bins.length, busy(s)], [0, 7, false]);
});

test("the slots hold a limited number of balls", () => {
  const s = fresh(8, 0.5);
  assert.equal(pour(s, MAX_BALLS - 3), MAX_BALLS - 3);
  assert.equal(pour(s, 1000), 3);
  finishPour(s);
  assert.equal(sum(s.bins), MAX_BALLS);
  assert.equal(dropByHand(s), null);
  assert.equal(sum(s.bins), MAX_BALLS);
});

// ---------- observed against expected ----------
test("maxGap finds the slot furthest from N·P, in balls and as a share of N", () => {
  const g = maxGap([1, 1, 2, 0], 0.5); // N·P = 0.5, 1.5, 1.5, 0.5
  assert.equal(g.n, 4);
  near(g.count, 0.5);
  near(g.share, 0.125);
  const h = maxGap([0, 40, 20, 4], 0.5); // N·P = 8, 24, 24, 8
  assert.deepEqual(h, { n: 64, slot: 1, count: 16, share: 0.25 });
  assert.deepEqual(maxGap([0, 0, 0], 0.5), { n: 0, slot: 0, count: 0, share: 0 });
});

test("with more balls the gap grows in balls but shrinks as a share", () => {
  const at = { 10: [0, 0], 100: [0, 0], 1000: [0, 0] };
  for (let seed = 1; seed <= 200; seed++) {
    const s = drop(fresh(8, 0.5, seed * 7919), 1000);
    MARKS.forEach((n, i) => {
      assert.equal(sum(s.marks[i]), n);
      const g = maxGap(s.marks[i], 0.5);
      near(g.share, g.count / n);
      at[n][0] += g.count / 200;
      at[n][1] += g.share / 200;
    });
  }
  assert.ok(at[10][0] < at[100][0] && at[100][0] < at[1000][0], JSON.stringify(at));
  assert.ok(at[10][1] > 2 * at[100][1] && at[100][1] > 2 * at[1000][1], JSON.stringify(at));
});

test("balls have no memory: after a ball in slot k, the next one goes to k as often as any ball", () => {
  const s = drop(fresh(6, 0.5, 77), 10000);
  const k = 3, m = afterSame(s, k);
  assert.equal(m.followed, s.bins[k] - (s.last === k ? 1 : 0));
  near(m.share, binomial(6, k, 0.5), 0.03);
  // counted by hand on a short run
  const t = fresh(4, 0.5, 3), seq = [];
  for (let i = 0; i < 60; i++) { dropBall(t); seq.push(t.last); }
  for (let q = 0; q <= 4; q++) assert.equal(t.again[q], seq.filter((v, i) => i && v === q && seq[i - 1] === q).length);
  assert.equal(afterSame(fresh(4, 0.5), 2), null);
});

// ---------- the opening scene and the board ----------
test("the learner arrives after nine friends, with nothing achieved", () => {
  const s = initialState();
  assert.equal(sum(s.bins), FRIENDS);
  assert.equal(s.pick, -1);
  for (const task of TASKS) assert.equal(missionMet(s, task), false);
  assert.deepEqual(s.done, [false, false, false, false]);
});

test("changing the board empties it; a tilt keeps the outline of a big pour, new rows do not", () => {
  const s = drop(fresh(8, 0.5), 400);
  const old = [...s.bins];
  s.p = 0.7;
  newBoard(s, 0.5);
  assert.deepEqual([sum(s.bins), s.prev, s.prevP], [0, old, 0.5]);
  s.pick = 8;
  s.rows = 5;
  newBoard(s);
  assert.deepEqual([s.bins.length, s.prev, s.pick, s.prizes.length], [6, [], -1, 6]);
});

test("tipping the balls out keeps the last big pour to compare with, and new balls are new", () => {
  const s = drop(fresh(8, 0.5), 500);
  const old = [...s.bins];
  empty(s);
  assert.deepEqual([sum(s.bins), s.prev], [0, old]);
  drop(s, 500);
  assert.notDeepEqual(s.bins, old);
});

// ---------- job 1 ----------
test("job 1: five guessed balls, then the question about memory", () => {
  const s = initialState();
  assert.equal(noteTry(s, 4), false); // no slot chosen: not a guess
  pickSlot(s, 3);
  for (const slot of [3, 4, 3, 5]) assert.equal(noteTry(s, slot), true);
  assert.equal(quizOpen(s), false);
  s.quiz = "same";
  assert.equal(missionMet(s, "luck"), false); // four are not five
  assert.equal(noteTry(s, 6, 6), true);
  assert.equal(noteTry(s, 3), false); // the card is full
  assert.equal(s.tries.length, TRIES);
  assert.equal(hits(s), 3);
  assert.deepEqual(readTry(s.tries[1]), { pick: 3, slot: 4 });
  assert.equal(missionMet(s, "luck"), true);
  for (const q of ["none", "hot", "due"]) assert.equal(missionMet({ ...s, quiz: q }, "luck"), false);
});

// ---------- job 2 ----------
test("job 2: enough balls and every slot within two percentage points", () => {
  const exact = n => distribution(8, 0.5).map(q => q * n);
  const s = fresh(8, 0.5);
  assert.equal(missionMet(s, "law"), false);
  s.bins = exact(256);
  assert.equal(missionMet(s, "law"), false); // perfect, but too few balls
  s.bins = exact(512);
  assert.equal(missionMet(s, "law"), true);
  s.bins[4] += 40; s.bins[0] += 1;
  assert.ok(maxGap(s.bins, 0.5).share > GAP_GOAL);
  assert.equal(missionMet(s, "law"), false);
});

// ---------- job 3 ----------
test("paths: C(n, k) of them reach slot k, and Pascal's rule adds the two pegs above", () => {
  for (let n = 1; n <= 5; n++) {
    const all = allPaths(n);
    assert.equal(all.length, 2 ** n);
    assert.equal(new Set(all.map(c => spell(turns(c, n)))).size, 2 ** n);
    for (let k = 0; k <= n; k++) {
      assert.equal(all.filter(c => slotOf(c) === k).length, choose(n, k));
      if (k && k < n) assert.equal(choose(n, k), choose(n - 1, k - 1) + choose(n - 1, k));
    }
  }
  // every single path to slot k has probability p^k·(1−p)^(n−k), so together they make the binomial formula
  for (const p of [0.5, 0.3]) for (let k = 0; k <= 4; k++) {
    const total = allPaths(4).filter(c => slotOf(c) === k).reduce((a, c) => a + turns(c, 4).reduce((q, t) => q * (t ? p : 1 - p), 1), 0);
    near(total, binomial(4, k, p));
  }
});

test("job 3: tracing by hand counts each path once and ends when all six are found", () => {
  const s = initialState();
  startTask(s, "paths");
  const walk = word => [...word].map(c => turn(s, c === "P")).at(-1);
  assert.deepEqual(walk("TTPP"), { slot: 2, code: 0b1100, fresh: true });
  assert.equal(walk("TTPP").fresh, false);
  assert.equal(walk("TPPP").slot, 3);
  for (const w of ["TPTP", "TPPT", "PTTP", "PTPT"]) assert.equal(walk(w).fresh, true);
  assert.equal(foundIn(s, 2).length, 5);
  assert.equal(missionMet(s, "paths"), false);
  walk("PPTT");
  assert.equal(targetDone(s), true);
  assert.equal(missionMet(s, "paths"), true);
  assert.equal(missionMet({ ...s, target: 3 }, "paths"), false);
  assert.equal(allFound(s), false);
  fillPaths(s);
  assert.equal(allFound(s), true);
  assert.deepEqual([0, 1, 2, 3, 4].map(k => foundIn(s, k).length), [1, 4, 6, 4, 1]);
  assert.equal(missionMet({ ...s, target: 1 }, "paths"), false); // four paths are too few for the job
  s.traceRows = 2;
  newTrace(s);
  assert.deepEqual([s.found, s.target], [[], 1]);
});

// ---------- job 4 ----------
test("the average payout is Σ P(X = k)·prize, checked by hand for the opening prizes", () => {
  const s = initialState();
  assert.deepEqual(s.prizes, [100, 40, 15, 5, 0, 5, 15, 40, 100]);
  near(averagePrize(s), (2 * (100 * 1 + 40 * 8 + 15 * 28 + 5 * 56)) / 256);
  near(averagePrize(s), 8.75);
  near(averagePrize({ ...s, prizes: Array(9).fill(7) }), 7);
});

test("every opening table looks generous, yet the stall wins on a level board", () => {
  for (let n = RANGE.rows.min; n <= MAX_ROWS; n++) {
    const prizes = defaultPrizes(n);
    assert.equal(prizes.length, n + 1);
    assert.deepEqual(prizes, [...prizes].reverse());
    assert.ok(prizes.every(z => z % RANGE.prize.step === 0 && z <= RANGE.prize.max));
    const e = averagePrize({ rows: n, p: 0.5, prizes });
    assert.ok(e > 8 && e < TICKET - 2 * FAIR, `n = ${n}: ${e}`);
  }
});

test("the till: points taken and paid, against the long-run average", () => {
  const s = initialState();
  s.bins = [1, 0, 0, 0, 5, 2, 0, 0, 0];
  assert.deepEqual(till(s), { guests: 8, taken: 80, paid: 110, profit: -30, average: 13.75 });
  assert.equal(stallOutcome(s), "loss");
  const many = drop(fresh(8, 0.5, 4), 9000);
  near(till(many).average, averagePrize(many), 0.5);
  assert.equal(stallOutcome(many), "gain");
  assert.equal(stallOutcome(fresh(8, 0.5)), "none");
  assert.equal(stallOutcome({ ...many, prizes: Array(9).fill(TICKET) }), "even");
});

test("job 4: fair on average, one prize of 50 or more, and at least 300 guests", () => {
  const s = drop(fresh(8, 0.5, 4), 300);
  assert.equal(missionMet(s, "stall"), false); // the opening prizes pay 8.75
  setPrize(s, 4, 5);
  assert.equal(sum(s.bins), 0); // new prizes, new guests
  near(averagePrize(s), 8.75 + (5 * 70) / 256);
  assert.equal(isFair(s), true);
  drop(s, 299);
  assert.equal(missionMet(s, "stall"), false);
  drop(s, 1);
  assert.equal(missionMet(s, "stall"), true);
  assert.equal(missionMet({ ...s, prizes: Array(9).fill(10) }, "stall"), false); // fair but dull
  assert.equal(missionMet({ ...s, p: 0.7 }, "stall"), false); // the same prizes on a tilted board are not fair
});

test("job 4 can be finished on every board, level or tilted", () => {
  for (let n = RANGE.rows.min; n <= MAX_ROWS; n++) for (let p = 0.1; p < 0.95; p += 0.05) {
    // one prize of 50 in the rarest slot, then fill the others greedily with steps of 5
    const q = distribution(n, p);
    const s = { rows: n, p, prizes: Array(n + 1).fill(0) };
    s.prizes[q.indexOf(Math.min(...q))] = 50;
    for (const k of q.map((_, i) => i).sort((a, b) => q[b] - q[a])) while (s.prizes[k] < 200 && averagePrize(s) + 5 * q[k] <= TICKET + FAIR) s.prizes[k] += 5;
    assert.ok(isFair(s), `n = ${n}, p = ${p.toFixed(2)}: ${averagePrize(s)}`);
  }
});

test("prizes stay in range and only real slots can be changed", () => {
  const s = initialState();
  pickSlot(s, 2);
  setPrize(s, 2, 999);
  assert.deepEqual([s.prizes[2], s.prize], [200, 200]);
  setPrize(s, 2, -7);
  assert.equal(s.prizes[2], 0);
  const before = [...s.prizes];
  setPrize(s, -1, 50); setPrize(s, 9, 50); setPrize(s, NaN, 50);
  assert.deepEqual(s.prizes, before);
});

// ---------- saved states ----------
test("sanitize keeps a good state as it is", () => {
  const base = initialState();
  assert.deepEqual(sanitize(copy(base), base), base);
  const s = drop(fresh(7, 0.65, 8), 1500);
  Object.assign(s, { task: "stall", pick: 2, tries: [203, 404], shapeGuess: "bell", done: [true, false, true, false], found: [12, 3], trace: [1, 0], revealed: true, prev: [0, 10, 20, 40, 20, 10, 5, 0], prevP: 0.5 });
  s.prizes = defaultPrizes(7);
  s.prize = s.prizes[2];
  assert.deepEqual(sanitize(copy(s), base), copy(s));
});

test("sanitize rejects malformed saved states", () => {
  const base = initialState();
  const bad = sanitize({ rows: 99, p: -3, seed: "x", bins: [1, 2], pending: "9", pick: 77, tries: [9999], found: [1, 99], trace: [2], prizes: [1, 2], done: "yes", marks: [[1]], task: "__proto__", quiz: "same", again: [9] }, base);
  assert.equal(bad.rows, MAX_ROWS);
  assert.equal(bad.p, RANGE.p.min);
  assert.equal(bad.seed, base.seed);
  assert.deepEqual(bad.bins, Array(MAX_ROWS + 1).fill(0));
  assert.deepEqual([bad.pending, bad.pick, bad.tries, bad.found, bad.trace, bad.marks, bad.task, bad.quiz], [0, 12, [], [], [], [], "luck", "none"]);
  assert.deepEqual(bad.done, [false, false, false, false]);
  assert.deepEqual(bad.prizes, defaultPrizes(12));
  assert.deepEqual(sanitize({ rows: 3, bins: [1, -1, 0, 0] }, base).bins, [0, 0, 0, 0]);
  assert.deepEqual(sanitize({ rows: 3, bins: [1, 5, 0, 2] }, base).bins, [1, 5, 0, 2]);
  assert.deepEqual(sanitize({ rows: 3, bins: [MAX_BALLS, MAX_BALLS, 0, 0] }, base).bins, [0, 0, 0, 0]);
  assert.equal(sum(sanitize({ pending: 1e12 }, base).bins), MAX_BALLS); // a forged queue cannot hang or overfill the board
});

test("fuzz: random play and forged states never break the counts, the probabilities or the ranges", () => {
  const r = { seed: 2024 };
  const pickOne = a => a[Math.floor(random(r) * a.length)];
  const junk = () => pickOne([undefined, null, NaN, -1, 0, 1, 2.5, 7, 1e9, -1e9, "x", true, [], {}, [1, 2, 3], Array(9).fill(3), Array(9).fill("a"), [[1], [2]], Array(200).fill(0)]);
  const check = s => {
    assert.equal(s.bins.length, s.rows + 1);
    assert.equal(s.again.length, s.rows + 1);
    assert.equal(s.prizes.length, s.rows + 1);
    assert.ok(s.prev.length === 0 || s.prev.length === s.rows + 1);
    assert.ok(s.bins.every(c => Number.isInteger(c) && c >= 0) && sum(s.bins) + s.pending <= MAX_BALLS);
    assert.ok(landed(s).every(c => c >= 0));
    assert.ok(s.pick >= -1 && s.pick <= s.rows && s.tries.length <= TRIES);
    assert.ok(s.trace.length < s.traceRows && s.target <= s.traceRows && new Set(s.found).size === s.found.length && s.found.length <= 2 ** s.traceRows);
    near(sum(distribution(s.rows, s.p)), 1, 1e-12);
    for (const v of [averagePrize(s), till(s).profit, till(s).average, stats(s.bins).mean, stats(s.bins).sd, maxGap(s.bins, s.p).share]) assert.ok(Number.isFinite(v));
    for (let k = 0; k <= s.rows; k++) { const m = afterSame(s, k); assert.ok(m === null || (m.share >= 0 && m.share <= 1)); }
    for (const t of TASKS) assert.equal(typeof missionMet(s, t), "boolean");
  };
  let s = initialState();
  const keys = Object.keys(s);
  for (let i = 0; i < 4000; i++) {
    const n = Math.floor(random(r) * 14);
    if (n === 0) { s.rows = RANGE.rows.min + Math.floor(random(r) * 10); newBoard(s); }
    else if (n === 1) { const p = s.p; s.p = Math.round((0.1 + random(r) * 0.8) * 20) / 20; newBoard(s, p); }
    else if (n === 2) pour(s, pickOne([1, 100, 400]));
    else if (n === 3) dropByHand(s);
    else if (n === 4) pickSlot(s, Math.floor(random(r) * 15) - 1);
    else if (n === 5) noteTry(s, Math.floor(random(r) * (s.rows + 1)));
    else if (n === 6) turn(s, random(r) < 0.5);
    else if (n === 7) { s.traceRows = 2 + Math.floor(random(r) * 4); newTrace(s); }
    else if (n === 8) setPrize(s, Math.floor(random(r) * 14), random(r) * 260 - 30);
    else if (n === 9 && random(r) < 0.3) startTask(s, pickOne([...TASKS, "nope"]));
    else if (n === 10 && random(r) < 0.3) empty(s);
    else if (n === 11 && random(r) < 0.3) fillPaths(s);
    else if (n === 12) for (let j = 0; j < 40; j++) advance(s, 1 / 60);
    else { // a round trip through the host, sometimes with some keys replaced by rubbish
      const saved = copy(s);
      if (random(r) < 0.6) for (let j = 0; j < 4; j++) saved[pickOne(keys)] = junk();
      s = sanitize(saved, initialState());
    }
    check(s);
  }
});

// ---------- words ----------
const vi = (x, d = 2) => String(Number(x.toFixed(d))).replace(".", ",").replace("-0", "0");
const read = w => Number(w.replace(",", "."));

test("a rare share never reads as 0%, and a gap above the goal never reads as the goal", () => {
  assert.deepEqual([percent(0, vi), percent(0.0001, vi), percent(0.2734, vi), percent(0.004, vi, 0)], ["0%", "dưới 0,1%", "27,3%", "dưới 1%"]);
  assert.deepEqual([points(0.02, vi), points(0.020001, vi), points(0.0204, vi), points(0.0161, vi), points(0.031, vi)], ["2", "2,01", "2,04", "1,6", "3,1"]);
  assert.deepEqual([points(0, vi), points(0.0003, vi)], ["0", "dưới 0,1"]);
  for (let v = 0.0005; v < 0.05; v += 0.00007) assert.equal(read(points(v, vi)) > GAP_GOAL * 100, v > GAP_GOAL, String(v));
});

test("apart and isBell", () => {
  const d = apart([10, 80, 10], [30, 50, 20]);
  assert.equal(d.slot, 1);
  near(d.before, 0.8); near(d.now, 0.5); near(d.share, 0.3);
  assert.equal(isBell(8, 0.5), true);
  assert.equal(isBell(3, 0.9), false); // 0.1%, 2.7%, 24.3%, 72.9%: it only climbs
  assert.equal(isBell(3, 0.25), false); // the first two slots are equal
  assert.equal(isBell(12, 0.8), true);
});

test("what the host says agrees with the numbers on every board", () => {
  const seen = new Set();
  const has = (text, part) => { if (!text.includes(part)) return false; seen.add(part); return true; };
  const look = s => {
    const { text } = speech(s, vi), n = sum(s.bins);
    assert.ok(!/NaN|undefined|null|Infinity/.test(text) && !/(^|[^\d,])0%/.test(text) && !/(lãi|lỗ|thiếu|thừa|đổi) 0 điểm/.test(text), text);
    if (s.task === "law" && n) {
      const g = maxGap(s.bins, s.p), told = text.match(/lệch(?: lí thuyết| nhiều nhất chỉ)? ([\d,]+) điểm %/i);
      if (told) assert.equal(read(told[1]) > 2, g.share > GAP_GOAL, text);
      if (has(text, "chồng khít") || has(text, "giống nét đứt")) assert.ok(apart(s.prev, s.bins).share <= 0.03, text);
      const side = text.match(/sang (phải|trái): .*là ([\d,]+), .*là ([\d,]+)\./);
      if (side) { seen.add("sang " + side[1]); assert.equal(side[1] === "phải", read(side[3]) > read(side[2]), text); }
      if (has(text, "quả chuông")) assert.ok(isBell(s.rows, s.p), text);
      if (has(text, "Đổ cho đủ")) assert.ok(n < GAP_BALLS && g.share <= GAP_GOAL, text);
    }
    if (s.task === "stall") {
      const m = till(s), avg = averagePrize(s);
      if (has(text, "sát giá vé")) assert.ok(isFair(s), text);
      if (has(text, "hơn giá vé,") || has(text, "hơn giá vé.")) assert.ok(avg > TICKET, text);
      if (has(text, "kém giá vé")) assert.ok(avg < TICKET, text);
      if (has(text, "chê kém vui")) assert.ok(!s.prizes.some(z => z >= FAIR_PRIZE), text);
      if (has(text, "Giải đã công bằng")) assert.equal(missionMet(s, "stall"), true);
      if (has(text, "còn thiếu")) assert.ok(avg < TICKET - FAIR, text);
      const rare = text.match(/chỉ có xác suất ([\d,]+)%/);
      if (rare) { seen.add("rare"); near(read(rare[1]) / 100, distribution(s.rows, s.p).reduce((a, q, k) => a + (s.prizes[k] > TICKET ? q : 0), 0), 0.0006); }
      const got = text.match(/(?:khách, |thật ra )quầy (lãi|lỗ|hòa vốn)(?: ([\d,]+) điểm)?/);
      if (got) assert.equal(m.profit, got[1] === "hòa vốn" ? 0 : (got[1] === "lãi" ? 1 : -1) * read(got[2]), text);
      if (has(text, "khách gặp may")) assert.ok(m.profit < 0 && avg < TICKET, text);
      if (has(text, "quầy gặp may")) assert.ok(m.profit > 0 && avg > TICKET, text);
    }
  };
  const r = { seed: 5 };
  for (let rows = RANGE.rows.min; rows <= MAX_ROWS; rows += 3) for (const p of [0.1, 0.25, 0.5, 0.55, 0.9]) for (let i = 0; i < 12; i++) {
    const s = { ...initialState(), rows: 8, p: 0.5, seed: Math.floor(random(r) * 2 ** 32), shapeGuess: "bell" };
    s.rows = rows; s.p = [p, Math.max(0.1, p - 0.05), Math.min(0.9, p + 0.3), p][i % 4];
    newBoard(s);
    startTask(s, "law");
    drop(s, [0, 100, 600, 1500][Math.floor(random(r) * 4)]);
    if (s.p !== p) { const old = s.p; s.p = p; newBoard(s, old); } else empty(s);
    for (const more of [5, 95, 100, 300, 500, 2000]) {
      drop(s, more);
      look(s);
      if (sum(s.bins) >= 100) for (let k = 0; k <= rows; k++) {
        const t = slotStory(s, k, vi), same = t.match(/tức (?:dưới )?([\d,]+)%.*: (?:dưới )?([\d,]+)% lại vào/);
        assert.ok(!/NaN|undefined/.test(t) && !/tức 0%/.test(t) === s.bins[k] > 0 && !/Lí thuyết là 0%/.test(t), t);
        if (same) { const x = s.bins[k] / sum(s.bins); assert.equal(t.includes("cũng cỡ ấy"), Math.abs(afterSame(s, k).share - x) <= Math.min(0.05, x / 3), t); seen.add(t.includes("cũng cỡ ấy") ? "cỡ ấy" : "ít viên"); }
      }
    }
    startTask(s, "stall");
    for (const prizes of [defaultPrizes(rows), Array(rows + 1).fill(5), Array(rows + 1).fill(10), Array(rows + 1).fill(15), defaultPrizes(rows).map(z => z + 5), defaultPrizes(rows).map(z => (z ? z : 5))]) {
      s.prizes = prizes;
      for (const n of [0, 1, 40, 60, 199, 700]) {
        if (n) drop(s, n); else clear(s);
        for (const pick of [-1, 0, rows >> 1]) for (const revealed of [false, true]) look({ ...s, pick, revealed });
      }
    }
  }
  for (const part of ["chồng khít", "giống nét đứt", "sang phải", "sang trái", "quả chuông", "Đổ cho đủ", "sát giá vé", "kém giá vé", "chê kém vui", "Giải đã công bằng", "còn thiếu", "rare", "khách gặp may", "quầy gặp may", "cỡ ấy", "ít viên"]) assert.ok(seen.has(part), `never said: ${part}`);
});

test("what the host says about paths agrees with the counts, for every slot of every small board", () => {
  for (let n = RANGE.traceRows.min; n <= RANGE.traceRows.max; n++) for (let k = 0; k <= n; k++) {
    const s = { ...initialState(), task: "paths", traceRows: n, target: k, found: [], trace: [], pathGuess: 0 };
    const c = choose(n, k), ask = speech(s, vi).text;
    assert.ok(ask.includes(`Đoán xem ô ${k} có mấy đường`), ask);
    if (c === 1) assert.ok(ask.includes(k ? "rẽ phải" : "rẽ trái"), ask);
    s.found = allPaths(n).filter(q => slotOf(q) === k);
    const done = speech(s, vi).text;
    if (c === 1) assert.ok(done.includes(k ? "rẽ phải" : "rẽ trái"), done);
    else { assert.ok(done.includes(`Ô ${k} có ${c} đường`) && done.includes(`gấp ${c} lần`), done); near(binomial(n, k, 0.5) / binomial(n, 0, 0.5), c); }
    s.found = allPaths(n);
    const all = speech(s, vi).text.match(/xác suất (\d+)\/(\d+) = ([\d,]+)%/);
    assert.equal(Number(all[1]) / Number(all[2]), read(all[3]) / 100); // exact, not rounded
    near(read(all[3]) / 100, binomial(n, k, 0.5));
  }
});
