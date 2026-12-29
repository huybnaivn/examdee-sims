import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_A, MAX_B, MAX_BIG, MAX_BIG_B, MAX_BOATS, LOST_MAX, MODES, JOBS, KINDS, ITEMS, SEASONS, ROUNDS,
  whole, divide, divisible, longDivision, check, sentence, choices, newQuestion, newLong,
  initialState, open, setFree, sanitize, act, moves, picks, rightAnswer, guessRight, guessText, talk, board, boardText, lettersText,
  heaps, place, leftOf, openBox, nextFor, problem, workOf, roundOf, target, boatsFor, bundles, sayStep,
} from "./model.js";

const rng = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const sum = list => list.reduce((a, b) => a + b, 0);
const names = events => events.map(e => e.name);
const go = (s, ...ids) => ids.flatMap(id => { const e = act(s, id); assert.ok(e.length, `"${id}" did nothing in ${s.mode} ${s.round} ${s.step}`); return e; });
const at = (mode, round = 1) => { const s = initialState(); open(s, mode, round); return s; };

/** Work a round out by the panel's buttons, the way a careful pupil would. */
function solveAct(s) {
  const out = [];
  for (let i = 0; i < 200 && s.step === "act"; i++) {
    const work = workOf(s);
    let id = "finish";
    if (work === "share" && leftOf(s) >= s.d) id = "each";
    if (work === "pack" && leftOf(s) >= s.d) id = "each";
    if (work === "boat") id = leftOf(s) ? (nextFor(s) < 0 ? "boat+" : "each") : s.got.includes(0) ? "boat-" : "finish";
    if (work === "ring") id = moves(s)[0].id;
    if (work === "lost") { const r = roundOf(s); id = s.n + s.d <= r.q * s.d ? "box+" : s.n < target(r) ? "nut+" : "finish"; }
    if (work === "column") id = `digit:${longDivision(s.n, s.d).steps[s.digits.length].q}`;
    out.push(...go(s, id));
  }
  return out;
}
const solveRound = (s, pick = 0) => {
  const out = [];
  if (s.step === "guess") out.push(...go(s, `pick:${picks(s)[pick % picks(s).length].value}`));
  out.push(...solveAct(s));
  if (s.step === "ask") out.push(...go(s, `pick:${rightAnswer(s)}`));
  return out;
};

// ---------- division (kept from the first version) ----------

test("quotient and remainder of known divisions", () => {
  assert.deepEqual(divide(17, 5), { quotient: 3, remainder: 2 });
  assert.deepEqual(divide(15, 5), { quotient: 3, remainder: 0 });
  assert.deepEqual(divide(0, 7), { quotient: 0, remainder: 0 });
  assert.deepEqual(divide(3, 7), { quotient: 0, remainder: 3 });
  assert.deepEqual(divide(60, 1), { quotient: 60, remainder: 0 });
  assert.deepEqual(divide(765, 4), { quotient: 191, remainder: 1 });
  assert.deepEqual(divide(9999, 99), { quotient: 101, remainder: 0 });
});

test("a = b × q + r and 0 ≤ r < b for every pair", () => {
  for (let a = 0; a <= 400; a++)
    for (let b = 1; b <= 40; b++) {
      const { quotient, remainder } = divide(a, b);
      assert.equal(b * quotient + remainder, a);
      assert.ok(remainder >= 0 && remainder < b, `${a} : ${b}`);
      assert.ok(Number.isInteger(quotient) && quotient >= 0);
    }
});

test("division by zero and non-natural operands are rejected", () => {
  assert.equal(divide(5, 0), null);
  assert.equal(divide(0, 0), null);
  assert.equal(divide(5, -2), null);
  assert.equal(divide(-5, 2), null);
  assert.equal(divide(5.5, 2), null);
  assert.equal(divide(NaN, 2), null);
  assert.equal(longDivision(12, 0), null);
  assert.equal(divisible(12, 0), false);
  assert.equal(check(12, 0, 0, 12), "wrong");
});

test("divisibility", () => {
  assert.ok(divisible(12, 3));
  assert.ok(divisible(0, 9));
  assert.ok(!divisible(13, 3));
  for (let a = 0; a <= 200; a++) for (let b = 1; b <= 20; b++) assert.equal(divisible(a, b), a % b === 0);
});

test("long division of 765 : 4 goes 7, 36, 5 as on paper", () => {
  const { steps, quotient, remainder } = longDivision(765, 4);
  assert.deepEqual(
    steps.map(s => [s.col, s.partial, s.q, s.product, s.remainder]),
    [
      [0, 7, 1, 4, 3],
      [1, 36, 9, 36, 0],
      [2, 5, 1, 4, 1],
    ]
  );
  assert.equal(quotient, 191);
  assert.equal(remainder, 1);
});

test("long division starts with enough digits and keeps zeros inside the quotient", () => {
  // 7 < 9, so the first step uses 76
  assert.deepEqual(longDivision(765, 9).steps[0], { col: 1, digit: 6, partial: 76, q: 8, product: 72, remainder: 4 });
  // 824 : 4 = 206: the middle quotient digit is 0
  assert.deepEqual(longDivision(824, 4).steps.map(s => s.q), [2, 0, 6]);
  // dividend smaller than the divisor: one step, quotient 0
  const small = longDivision(3, 7);
  assert.equal(small.steps.length, 1);
  assert.deepEqual([small.quotient, small.remainder], [0, 3]);
  assert.deepEqual(longDivision(0, 5).steps.map(s => s.q), [0]);
  // two-digit divisor
  assert.deepEqual(longDivision(1000, 25).steps.map(s => s.q), [4, 0]);
});

test("long-division digits, products and remainders agree with the division for many pairs", () => {
  for (let a = 0; a <= 9999; a += 7)
    for (const b of [2, 3, 4, 7, 9, 11, 12, 25, 47, 99]) {
      const { steps, quotient, remainder } = longDivision(a, b);
      const d = divide(a, b);
      assert.equal(quotient, d.quotient, `${a} : ${b}`);
      assert.equal(remainder, d.remainder);
      assert.equal(steps.at(-1).col, String(a).length - 1);
      assert.ok(steps.length <= 4);
      for (const s of steps) {
        assert.ok(s.q >= 0 && s.q <= 9, "one digit per step");
        assert.equal(s.product, s.q * b);
        assert.equal(s.remainder, s.partial - s.product);
        assert.ok(s.remainder >= 0 && s.remainder < b);
      }
      // each next partial is the previous remainder with the next digit brought down
      for (let i = 1; i < steps.length; i++) assert.equal(steps[i].partial, steps[i - 1].remainder * 10 + steps[i].digit);
    }
});

test("written answers are judged, and a too-large remainder gets its own verdict", () => {
  assert.equal(check(23, 4, 5, 3), "correct");
  assert.equal(check(23, 4, 4, 7), "remainder-too-big"); // 4 × 4 + 7 = 23 but 7 ≥ 4
  assert.equal(check(23, 4, 5, 2), "wrong");
  assert.equal(check(23, 4, 6, 0), "wrong");
  assert.equal(check(20, 4, 5, 0), "correct");
  assert.equal(check(20, 4, 4, 4), "remainder-too-big");
});

test("new numbers fit the free part and differ from the ones on show", () => {
  const rand = rng(7);
  let cur = { a: 23, b: 4 };
  for (let i = 0; i < 500; i++) {
    const q = newQuestion(rand, cur);
    assert.ok(q.a !== cur.a || q.b !== cur.b);
    assert.ok(q.b >= 2 && q.b <= 9 && q.a <= MAX_A);
    assert.ok(divide(q.a, q.b).quotient >= 1 && divide(q.a, q.b).quotient <= 10, "inside the tables");
    cur = q;
    const big = newLong(rand);
    assert.ok(big.bigA >= 100 && big.bigA <= MAX_BIG && big.bigB >= 2 && big.bigB <= MAX_BIG_B);
  }
});

test("whole() clamps and never lets a forged value through", () => {
  assert.equal(whole(NaN, 1, 5), 1);
  assert.equal(whole(1e9, 0, 60), 60);
  assert.equal(whole("x", 0, 60), 0);
  assert.equal(whole([3], 0, 60), 0);
  assert.equal(whole(3.6, 0, 60), 4);
});

// ---------- the written sentence ----------

test("the sentence is written as in the textbook, without a remainder of 0", () => {
  assert.equal(sentence(13, 4, 3, 1), "13 : 4 = 3 (dư 1)");
  assert.equal(sentence(12, 4, 3, 0), "12 : 4 = 3");
});

test("three different answers, exactly one of them right, for every pair", () => {
  const places = [0, 0, 0];
  for (let n = 0; n <= MAX_A; n++) for (let d = 1; d <= MAX_B; d++) {
    const list = choices(n, d);
    assert.equal(list.length, 3);
    assert.equal(new Set(list.map(([q, r]) => sentence(n, d, q, r))).size, 3, `${n} : ${d}`);
    const right = list.map(([q, r]) => check(n, d, q, r) === "correct");
    assert.equal(right.filter(Boolean).length, 1);
    places[right.indexOf(true)]++;
    const { quotient, remainder } = divide(n, d);
    if (remainder) assert.ok(list.some(([q, r]) => q === quotient && r === 0), "forgetting the remainder is on offer");
    if (quotient) assert.ok(list.some(([q, r]) => check(n, d, q, r) === "remainder-too-big"), "a remainder that is too big is on offer");
  }
  assert.ok(places.every(k => k > 100), "the right answer has no fixed place");
});

// ---------- nothing is lost ----------

test("place() puts every thing somewhere, once, and keeps the others where they are", () => {
  const rand = rng(11);
  for (let i = 0; i < 3000; i++) {
    const n = Math.floor(rand() * 40);
    const cells = Math.floor(rand() * 7);
    let free = n;
    const got = Array.from({ length: cells }, () => { const k = Math.floor(rand() * (free + 1) * 0.6); free -= k; return k; });
    const loc = Array.from({ length: Math.floor(rand() * 45) }, () => Math.floor(rand() * 9) - 1);
    const hand = Math.floor(rand() * 45) - 1;
    const out = place(loc, n, got, hand);
    assert.equal(out.length, n);
    got.forEach((k, c) => assert.equal(out.filter(v => v === c).length, k));
    assert.equal(out.filter(v => v === -1).length, n - sum(got));
    assert.deepEqual(place(out, n, got, hand), out, "nothing moves when nothing changed");
  }
  // the thing in the hand is the one that moves
  assert.deepEqual(place([-1, -1, -1], 3, [1, 0], 1), [-1, 0, -1]);
  assert.deepEqual(place([0, 0, 0], 3, [2, 1], 0), [1, 0, 0]);
});

const whereabouts = s => { const { got, left } = heaps(s); return sum(got) + left; };

test("what is drawn always adds up to the dividend, whatever the learner does", () => {
  const rand = rng(5);
  for (let run = 0; run < 250; run++) {
    const s = initialState();
    s.item = Object.keys(ITEMS)[run % 3];
    s.kind = KINDS[Math.floor(rand() * 3)];
    Object.assign(s, { a: Math.floor(rand() * 61), b: Math.floor(rand() * 11), bigA: Math.floor(rand() * 10000), bigB: 2 + Math.floor(rand() * 98) });
    open(s, MODES[run % MODES.length], 1 + Math.floor(rand() * 3));
    for (let i = 0; i < 90; i++) {
      const list = moves(s).filter(m => !m.off);
      if (list.length && rand() < 0.97) act(s, list[Math.floor(rand() * list.length)].id);
      else act(s, `mode:${MODES[Math.floor(rand() * MODES.length)]}`);
      const work = workOf(s);
      if (work === "column") {
        if (!s.letters && s.d <= 9) { const { each, pile } = bundles(s); const worth = l => sum(l.map(e => e.size * e.count)); assert.equal(worth(each) * s.d + worth(pile), s.n, "sacks and crates keep their worth"); }
      } else {
        assert.equal(whereabouts(s), s.n, `${s.mode} ${s.round}`);
        const { got, left } = heaps(s);
        assert.ok(left >= 0 && got.every(k => Number.isInteger(k) && k >= 0));
        if (work === "pack") assert.ok(got.slice(0, -1).every(k => k === s.d) && got.every(k => k >= 1 && k <= s.d), "only the last box may be open");
        if (work === "boat") assert.ok(got.every(k => k <= s.d) && got.length <= MAX_BOATS);
        if (work === "ring" && s.step !== "guess") assert.ok(s.n % s.d < s.stones || s.told === "splash", "Sóc has a stone, or is in the water");
      }
      const t = talk(s);
      for (const text of [t.say, t.sub, boardText(board(s)), ...moves(s).map(m => m.text)]) assert.ok(!/undefined|NaN|null|Infinity/.test(text), `${s.mode} ${s.round} ${s.step}: ${text}`);
      assert.ok(t.say.length > 0 && t.say.length < 110 && t.sub.length < 115, t.say + " | " + t.sub);
      for (const m of t.say.matchAll(/(\d+) : (\d+) = (\d+)(?: \(dư (\d+)\))?/g)) if (s.mode !== "fix") assert.equal(check(+m[1], +m[2], +m[3], +(m[4] ?? 0)), "correct");
      assert.ok(["share", "pack"].includes(work) && s.d === 0 ? moves(s).every(m => m.quiet) : moves(s).some(m => !m.off), "there is always something to do");
      // a saved state comes back as it was
      const back = sanitize(JSON.parse(JSON.stringify(s)));
      if (s.step !== "act" || !["short"].includes(s.told)) assert.deepEqual(back, s, `${s.mode} ${s.round} ${s.step}`);
    }
  }
});

// ---------- the jobs ----------

test("every round of every job can be done with each guess, and each job reports its goal once", () => {
  for (let pick = 0; pick < 3; pick++) {
    const s = initialState();
    const goals = [];
    for (const job of JOBS) for (let round = 1; round <= ROUNDS[job]; round++) {
      assert.deepEqual([s.mode, s.round], [job, round]);
      const events = solveRound(s, pick);
      assert.equal(s.step, "done", `${job} ${round}`);
      const done = events.filter(e => e.name === "divided");
      assert.equal(done.length, 1);
      const { dividend, divisor, quotient, remainder } = done[0].data;
      assert.ok(divisor * quotient + remainder === dividend && remainder < divisor && remainder >= 0);
      goals.push(...events.filter(e => e.name === "job-done").map(e => e.data.job));
      assert.equal(goals.length, JOBS.indexOf(job) + (round === ROUNDS[job] ? 1 : 0), "only the last round finishes the job");
      go(s, "next");
    }
    assert.deepEqual(goals, [1, 2, 3, 4, 5, 6, 7]);
    assert.equal(s.lamps, "1111111");
    assert.equal(s.mode, "free");
    act(s, "mode:pack");
    s.round = 3;
    open(s, "pack", 3);
    assert.ok(!names(solveRound(s)).includes("job-done"), "not twice");
  }
});

test("the answer is on show nowhere before the learner has guessed", () => {
  for (const mode of JOBS.filter(m => m !== "column")) for (let round = 1; round <= ROUNDS[mode]; round++) {
    const s = at(mode, round);
    assert.equal(s.step, "guess");
    assert.ok(moves(s).every(m => m.id.startsWith("pick:")), "only guessing is possible");
    assert.deepEqual(act(s, "finish"), []);
    assert.deepEqual(act(s, "each"), []);
    const b = board(s);
    if (["share", "pack", "boat"].includes(mode)) assert.ok(b.q === "?" && b.r === null);
    if (mode === "lost") assert.equal(b.n, "?");
    if (mode === "lost" && round === 2) assert.equal(b.r, "?");
    const { quotient, remainder } = divide(s.n, s.d);
    if (["share", "pack", "boat"].includes(mode)) assert.ok(!`${talk(s).say} ${talk(s).sub}`.includes(sentence(s.n, s.d, quotient, remainder)));
    assert.equal(picks(s).filter(o => guessRight({ ...s, guess: o.value })).length, 1, "one guess is right");
  }
  // the free part and the columns: a question mark until the work is done
  for (const kind of KINDS) { const s = at("free"); s.kind = kind; setFree(s); assert.equal(board(s).q, "?"); assert.equal(board(s).r, null); }
  for (let round = 1; round <= 3; round++) assert.equal(board(at("column", round)).q, "?");
});

test("sharing: unequal, too early and not enough are told apart", () => {
  const s = at("share");
  go(s, "pick:even");
  assert.equal(guessRight(s), false);
  go(s, "each", "each");
  assert.deepEqual(s.got, [2, 2, 2, 2]);
  assert.equal(go(s, "finish")[0].data.right, 0);
  assert.equal(s.told, "more"); // 5 left for 4 friends
  assert.match(talk(s).say, /Còn 5 hạt/);
  go(s, "each");
  assert.equal(go(s, "each")[0].data.given, 0);
  assert.equal(s.told, "short"); // 1 left for 4 friends
  assert.match(talk(s).say, /Còn 1 hạt mà có 4 bạn/);
  go(s, "give:2"); // getting rid of the leftover is not fair
  assert.equal(leftOf(s), 0);
  go(s, "finish");
  assert.equal(s.told, "uneven");
  assert.match(talk(s).say, /4 hạt, có bạn 3 hạt/);
  go(s, "take:2", "finish");
  assert.equal(s.step, "ask");
  const wrong = picks(s).filter(o => o.value !== rightAnswer(s));
  for (const o of wrong) { const [e] = go(s, `pick:${o.value}`); assert.equal(e.data.right, 0); assert.ok(moves(s).find(m => m.id === `pick:${o.value}`).off); }
  assert.deepEqual(act(s, `pick:${wrong[0].value}`), [], "a wrong answer cannot be pressed twice");
  assert.deepEqual(names(go(s, "pick:3,1")), ["answer-checked", "divided"]);
  assert.match(talk(s).say, /Mỗi bạn 3 hạt, dư 1 hạt/);
});

test("one at a time, the next friend is the one with the fewest", () => {
  const s = at("share");
  go(s, "pick:rest", "one", "one", "give:0", "one", "one", "one");
  assert.deepEqual(s.got, [2, 2, 1, 1]);
});

test("grouping: a box is full at d things, and the open one does not count", () => {
  const s = at("pack");
  go(s, "pick:4", "each", "one");
  assert.deepEqual(s.got, [4, 1]);
  assert.equal(openBox(s), 1);
  go(s, "finish");
  assert.equal(s.told, "more"); // 9 not yet in a full box
  assert.match(talk(s).say, /Còn 9 hạt/);
  go(s, "each", "each", "one", "finish"); // the last nut sits in a fourth box
  assert.equal(s.step, "ask");
  assert.deepEqual(s.got, [4, 4, 4]);
  assert.equal(leftOf(s), 1);
  assert.match(talk(s).say, /Số 3 ở đây là gì/);
  go(s, "pick:thing");
  assert.match(talk(s).say, /Mỗi hộp có 4 hạt/);
  go(s, "pick:box");
  assert.match(talk(s).say, /3 hộp đầy, dư 1 hạt/); // the units: boxes and nuts
});

test("Sóc Con's sheets: 7 and 3 can still be shared out, the third sheet is right", () => {
  const s = at("fix");
  assert.equal(boardText(board(s)), "17 : 5 = 2 (dư 7)");
  assert.deepEqual(s.got, [2, 2, 2, 2, 2]);
  assert.equal(leftOf(s), 7);
  go(s, "pick:yes", "finish");
  assert.equal(s.told, "more");
  go(s, "each", "finish", "pick:3,2");
  assert.equal(boardText(board(s)), "17 : 5 = 3 (dư 2)");
  go(s, "next", "pick:no");
  assert.equal(leftOf(s), s.d); // as big as the divisor: still one round
  go(s, "finish");
  assert.equal(s.told, "more");
  go(s, "each", "finish");
  assert.equal(boardText(board(s)), "12 : 3 = 4"); // the sheet is put right before the next question
  go(s, "pick:3");
  assert.match(talk(s).say, /Dư 3 hạt thì vẫn đủ cho 3 bạn/);
  go(s, "pick:1");
  assert.match(talk(s).say, /Thử 11 hạt/);
  assert.equal(11 % 3, 2);
  go(s, "pick:2", "next");
  assert.equal(guessRight({ ...s, guess: "yes" }), true);
  go(s, "pick:no", "each");
  assert.equal(s.told, "short");
  go(s, "finish");
  assert.equal(s.step, "done");
  assert.match(talk(s).say, /viết đúng/);
});

test("boats: one more when somebody is left, none when it comes out even, none empty", () => {
  for (let n = 1; n <= 60; n++) for (let d = 1; d <= 10; d++) {
    const { quotient, remainder } = divide(n, d);
    assert.equal(boatsFor(n, d), quotient + (remainder ? 1 : 0));
  }
  let s = at("boat");
  go(s, "pick:3", "each", "each", "each", "finish");
  assert.equal(s.told, "bank");
  assert.match(talk(s).say, /Còn 2 bạn trên bờ/);
  go(s, "each");
  assert.equal(s.told, "full");
  go(s, "boat+", "each", "finish");
  assert.equal(s.step, "done");
  assert.match(talk(s).say, /Cần 4 thuyền/);
  s = at("boat", 2);
  go(s, "pick:4", "each", "each", "each", "finish");
  assert.equal(s.told, "empty");
  go(s, "boat-", "finish");
  assert.match(talk(s).say, /Cần 3 thuyền, vừa đủ/);
  // everybody has a seat, but one boat too many
  s = at("boat");
  go(s, "pick:5", "each", "each", "each", "each", "take:0", "give:4", "finish");
  assert.equal(s.told, "spare");
  // any way of sitting in four boats will do
  s = at("boat");
  go(s, "pick:4", ...[0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3].map(i => `give:${i}`), "finish");
  assert.equal(s.step, "done");
  assert.deepEqual(sanitize(s).got, [4, 4, 4, 5]);
  // the same numbers, sold in full boxes: the rest is left out
  s = at("boat", 3);
  solveRound(s, 1);
  assert.match(talk(s).say, /Bán được 3 hộp. Dư 2 hạt/);
});

test("the ring: the remainder goes 0, 1, … d − 1 and round again, never d", () => {
  const s = at("ring");
  go(s, "pick:4");
  const seen = [];
  while (s.step === "act") { go(s, "add"); seen.push(divide(s.n, s.d).remainder); }
  assert.deepEqual(seen, [0, 1, 2, 3, 0]);
  go(s, "pick:from1", "pick:both", "pick:right");
  const few = at("ring", 2);
  go(few, "pick:4", "add", "add", "add", "add");
  assert.equal(few.told, "splash"); // remainder 4 has no stone
  assert.deepEqual(act(few, "add"), []);
  go(few, "stone+", "add");
  assert.equal(few.step, "done");
  const many = at("ring", 2);
  go(many, "pick:6", "add", "add", "add", "add", "add");
  assert.equal(many.told, "idle"); // nobody ever stood on stone 5
  assert.match(talk(many).say, /số 5/);
  go(many, "stone-");
  assert.equal(many.step, "done");
  const lap = at("ring", 3);
  const before = lap.n % lap.d;
  go(lap, "pick:9");
  solveAct(lap);
  assert.equal(lap.n % lap.d, before);
  assert.equal(guessRight(lap), false);
  for (let n = 0; n <= 100; n++) for (let d = 1; d <= 10; d++) assert.equal(divide(n + d, d).remainder, divide(n, d).remainder);
});

test("the lost number is rebuilt from boxes and loose things, and d loose ones make a box", () => {
  const s = at("lost");
  go(s, "pick:12", "box+", "box+", "box+", "nut+", "nut+", "nut+", "nut+", "nut+"); // 3 boxes and 5 loose: swapped
  assert.deepEqual(heaps(s), { got: [4, 4, 4, 4], left: 1 });
  go(s, "finish");
  assert.equal(s.told, "mismatch");
  assert.match(talk(s).say, /4 hộp và 1 hạt lẻ/);
  go(s, "box+", "nut+", "nut+", "finish", "pick:sum", "pick:swap", "pick:right");
  assert.equal(s.n, 23);
  assert.equal(boardText(board(s)), "23 : 4 = 5 (dư 3)");
  const most = at("lost", 2);
  go(most, "pick:20", "box+", "box+", "box+", "nut+", "nut+", "finish");
  assert.match(talk(most).say, /Chưa phải nhiều nhất/);
  go(most, "nut+", "nut+", "nut+", "finish"); // the fifth one fills a box
  assert.match(talk(most).say, /4 hộp và 0 hạt lẻ/);
  go(most, "nut-", "finish");
  assert.equal(most.n, 19);
  assert.equal(most.step, "done");
  assert.ok(target(roundOf(most)) + 1 === 4 * 5);
});

test("the column: a digit too big and one too small are explained, the zero is kept", () => {
  const s = at("column", 3);
  go(s, "digit:1");
  assert.match(talk(s).say, /Hạ 1, được 1/);
  go(s, "digit:1");
  assert.match(talk(s).say, /1 × 6 = 6, lớn hơn 1/);
  assert.ok(moves(s).find(m => m.id === "digit:1").off);
  go(s, "digit:0", "digit:1");
  assert.match(talk(s).say, /1 × 6 = 6, còn 7. Vẫn đủ chia cho 6/);
  assert.ok(names(go(s, "digit:2")).includes("divided"));
  assert.deepEqual(s.digits, [1, 0, 2]);
  assert.match(talk(s).sub, /6 × 102 \+ 1 = 613/);
  for (let n = 0; n <= 999; n += 13) for (let d = 2; d <= 9; d++) { // every wrong digit is called too big or too small rightly
    const { steps } = longDivision(n, d);
    for (let v = 0; v <= 9; v++) if (v !== steps[0].q) { const q = { ...at("column"), n, d, tried: [String(v)] }; const text = talk(q).say; assert.ok(v > steps[0].q ? text.includes("số bé hơn") : text.includes("số lớn hơn"), `${n} : ${d} with ${v}`); }
  }
  assert.equal(sayStep(longDivision(97, 4).steps, 1, 4), "9 chia 4 được 2, viết 2. 2 nhân 4 bằng 8; 9 trừ 8 bằng 1.");
});

test("sacks of ten and crates of a hundred: the leftover sack is opened", () => {
  const s = at("column", 2); // 97 : 4
  assert.deepEqual(bundles(s), { each: [], pile: [{ size: 10, count: 9 }, { size: 1, count: 7 }] });
  go(s, "digit:2");
  assert.deepEqual(bundles(s), { each: [{ size: 10, count: 2 }], pile: [{ size: 1, count: 17 }] });
  go(s, "digit:4");
  assert.deepEqual(bundles(s), { each: [{ size: 10, count: 2 }, { size: 1, count: 4 }], pile: [{ size: 1, count: 1 }] });
});

// ---------- the free part ----------

test("free part: every pair can be shared and packed, and the words agree with the numbers", () => {
  for (const kind of ["share", "pack"]) for (let a = 0; a <= MAX_A; a++) for (let b = 1; b <= MAX_B; b++) {
    const s = initialState();
    Object.assign(s, { mode: "free", kind, a, b });
    setFree(s);
    const events = solveRound(s);
    assert.equal(s.step, "done");
    const { quotient: q, remainder: r } = divide(a, b);
    assert.deepEqual(events.at(-1).data, { job: 8, round: 1, dividend: a, divisor: b, quotient: q, remainder: r, guessRight: -1 });
    const text = `${talk(s).say} ${talk(s).sub}`;
    assert.equal(/không thừa/.test(text), r === 0, text);
    assert.equal(text.includes("phép chia hết"), r === 0);
    assert.equal(boardText(board(s)), sentence(a, b, q, r));
    assert.equal(lettersText(s), `${a} = ${b} × ${q} + ${r}, 0 ≤ ${r} < ${b}`);
    assert.ok(!names(events).includes("job-done"), "playing freely is no goal");
  }
});

test("no division by 0", () => {
  for (const kind of ["share", "pack"]) {
    const s = initialState();
    Object.assign(s, { mode: "free", kind, a: 12, b: 0 });
    setFree(s);
    assert.match(talk(s).say, /Không có phép chia cho số 0/);
    assert.deepEqual(moves(s).map(m => m.id), ["random"]);
    for (const id of ["each", "finish", "one", "give:0", "back"]) assert.deepEqual(act(s, id), []);
    assert.equal(boardText(board(s)), "12 : 0 = ?");
    assert.deepEqual(sanitize(s), s);
  }
});

test("why a written answer is wrong is true for every pair", () => {
  for (let a = 0; a <= MAX_A; a++) for (let b = 1; b <= MAX_B; b++) for (const kind of ["share", "pack"]) {
    const s = initialState();
    Object.assign(s, { mode: "free", kind, a, b });
    setFree(s);
    solveAct(s);
    assert.equal(s.step, "ask");
    const { remainder } = divide(a, b);
    for (const o of picks(s)) {
      if (o.value === rightAnswer(s)) continue;
      const [q, r] = o.value.split(",").map(Number);
      const text = talk({ ...s, tried: [o.value] }).say;
      if (/không bé hơn số chia/.test(text)) assert.ok(r >= b && b * q + r === a);
      else if (/Em quên/.test(text)) assert.ok(remainder > 0 && r === 0 && text.includes(`${remainder} hạt`));
      else if (/không phải/.test(text)) { const m = /= (\d+), không phải (\d+)/.exec(text); assert.equal(Number(m[1]), b * q + r); assert.notEqual(Number(m[1]), Number(m[2])); }
      else assert.match(text, /Viết số/);
    }
  }
});

// ---------- untrusted state ----------

test("a restored state never reports a goal by itself, and finished rounds come back finished", () => {
  for (const mode of JOBS) for (let round = 1; round <= ROUNDS[mode]; round++) {
    const s = at(mode, round);
    solveRound(s, 1);
    const back = sanitize(JSON.parse(JSON.stringify(s)));
    assert.deepEqual(back, s, `${mode} ${round}`);
    assert.ok(moves(back).some(m => m.id === "next"));
  }
});

test("forged states neither crash nor break the counts", () => {
  const rand = rng(23);
  const junk = [null, undefined, NaN, Infinity, -5, 1e9, 2.5, "x", "", [], {}, [1, 2, 3], [9, 9, 9, 9, 9, 9, 9, 9], [NaN, "3", -1], true, "3", "rest", "act", "done", "ask", "short", "splash", "idle", 3, 4, 13, "3,1", ["3,1", "0"], ["5"], "1111111"];
  const base = initialState();
  const good = { mode: MODES, step: ["guess", "act", "ask", "done"], kind: KINDS, item: Object.keys(ITEMS), season: SEASONS, round: [1, 2, 3], guess: ["even", "rest", "3", "4", "5", "0", "yes", "no", "20", "19"] };
  for (let i = 0; i < 12000; i++) {
    const v = {};
    for (const key of Object.keys(base)) { const u = rand(); if (u < 0.45 && good[key]) v[key] = good[key][Math.floor(rand() * good[key].length)]; else if (u < 0.8) v[key] = junk[Math.floor(rand() * junk.length)]; }
    const s = sanitize(v);
    assert.deepEqual(Object.keys(s).sort(), Object.keys(base).sort());
    if (workOf(s) !== "column") assert.equal(whereabouts(s), s.n);
    assert.ok(s.n >= 0 && s.n <= MAX_BIG && s.d >= 0 && s.d <= MAX_BIG_B);
    assert.ok(s.mode !== "lost" || s.n <= LOST_MAX);
    assert.match(s.lamps, /^[01]{7}$/);
    assert.ok(!/undefined|NaN|null/.test(`${talk(s).say}${talk(s).sub}${boardText(board(s))}${guessText(s)}`));
    if (s.step === "done") assert.equal(s.d > 0 && ["share", "pack", "boat"].includes(workOf(s)) ? problem(s) : "", "");
    assert.deepEqual(sanitize(s), s, "cleaning twice changes nothing");
    const list = moves(s).filter(m => !m.off);
    if (list.length) act(s, list[Math.floor(rand() * list.length)].id);
    talk(s);
  }
  for (const v of [null, 7, "x", [], undefined]) assert.deepEqual(sanitize(v), base);
});

test("the three kinds of things have their own counting word", () => {
  for (const [item, { unit }] of Object.entries(ITEMS)) {
    const s = { ...initialState(), item };
    solveRound(s);
    assert.ok(talk(s).say.includes(`Mỗi bạn 3 ${unit}, dư 1 ${unit}`));
  }
});
