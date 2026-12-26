import test from "node:test";
import assert from "node:assert/strict";
import { MIN, MAX, initialState, compute, arrows, counters, current, isCorrect, newQuestion, expression } from "./model.js";
import {
  HOOKS, MAX_GRAB, ACTS, MISSIONS, GOALS, CASES, CASE_IDS, LOOKS, TREASURE, GULL, STAR, asked, plain, height, run, putOn, takeOff, addPairs, dropPairs,
  loadFor, goHome, setHome, atHome, caseOf, explain, loadText, refusal, setUpQuestion, orderText, questionDone, closeQuestion, otherWay, isOpen, plantFlag,
  guessChoices, whyWrong, startMission, noteWay, missionMet, sanitize,
} from "./model.js";

const range = [];
for (let n = MIN; n <= MAX; n++) range.push(n);

test("sums and differences over the whole range", () => {
  for (const a of range) {
    for (const b of range) {
      assert.equal(compute(a, b, "add").result, a + b);
      assert.equal(compute(a, b, "sub").result, a - b);
      assert.equal(compute(a, b, 1).result, a + b);
      assert.equal(compute(a, b, -1).result, a - b);
    }
  }
});

test("a − b = a + (−b)", () => {
  for (const a of range) {
    for (const b of range) {
      assert.equal(compute(a, b, "sub").result, compute(a, -b, "add").result);
      assert.equal(compute(a, b, "sub").move, compute(a, -b, "add").move);
    }
  }
});

test("the arrows start at 0, pass through a and end at the result", () => {
  for (const a of range) {
    for (const b of range) {
      for (const op of ["add", "sub"]) {
        const [first, second] = arrows(a, b, op);
        assert.equal(first.from, 0);
        assert.equal(first.to, a);
        assert.equal(second.from, a);
        assert.equal(second.to, compute(a, b, op).result);
        assert.equal(Math.abs(second.to - second.from), Math.abs(b));
      }
    }
  }
});

test("counters cancel in pairs and what is left is the result", () => {
  for (const a of range) {
    for (const b of range) {
      for (const op of ["add", "sub"]) {
        const c = counters(a, b, op);
        const { result } = compute(a, b, op);
        assert.equal(c.leftPositive - c.leftNegative, result);
        assert.ok(c.leftPositive === 0 || c.leftNegative === 0); // only one colour is left
        assert.equal(c.positive + c.negative, Math.abs(a) + Math.abs(b));
        assert.equal(c.positive - c.pairs, c.leftPositive);
      }
    }
  }
  assert.deepEqual(counters(4, 7, "sub"), { positive: 4, negative: 7, pairs: 4, leftPositive: 0, leftNegative: 3 });
  assert.deepEqual(counters(-3, -5, "sub"), { positive: 5, negative: 3, pairs: 3, leftPositive: 2, leftNegative: 0 });
  assert.equal(counters(3, 5, "add").pairs, 0);
});

test("practice accepts only the right answer", () => {
  const s = { ...initialState(), practice: true, qa: -3, qb: 5, qop: -1 };
  for (let answer = -20; answer <= 20; answer++) {
    assert.equal(isCorrect({ ...s, answer }), answer === -8);
  }
  assert.equal(isCorrect({ ...s, answer: -8.5 }), false);
  assert.equal(isCorrect({ ...s, answer: "-8" }), false);
});

test("new questions stay in range and are reproducible from the random source", () => {
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 500; i++) {
    const s = newQuestion({ ...initialState(), practice: true, status: "right", answer: 9 }, rnd);
    assert.ok(Number.isInteger(s.qa) && s.qa >= MIN && s.qa <= MAX);
    assert.ok(Number.isInteger(s.qb) && s.qb >= MIN && s.qb <= MAX && s.qb !== 0);
    assert.ok(s.qop === 1 || s.qop === -1);
    assert.equal(s.status, "");
    assert.equal(s.answer, 0);
    assert.equal(current(s).result, s.qop === 1 ? s.qa + s.qb : s.qa - s.qb);
  }
});

test("forged values are rounded and clamped", () => {
  assert.deepEqual(compute(99, -99, "add"), { a: 10, b: -10, sign: 1, move: -10, result: 0 });
  assert.equal(compute(2.4, NaN, "sub").result, 2);
  assert.equal(current({ ...initialState(), practice: true, qa: 1e9, qb: 0.2, qop: 7 }).result, 10);
});

test("negative numbers are written in brackets", () => {
  assert.equal(expression(3, -5, "add"), "3 + (−5)");
  assert.equal(expression(-3, 5, "sub"), "(−3) − 5 = (−3) + (−5)");
  assert.equal(expression(4, -7, "sub"), "4 − (−7) = 4 + 7");
});

// ---------- the boat ----------
const seeded = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
/** A boat in free play, at a height in simplest form plus some zero pairs. */
const boat = (home, spare = 0) => { const s = startAnd("none"); setHome(s, home, spare); return s; };
const startAnd = id => { const s = initialState(); startMission(s, id); return s; };
const times = (n, f) => { for (let i = 0; i < n; i++) f(); };
/** Read "(−3) − (−5)" back into a number, independently of the code that wrote it. */
const evaluate = text => {
  const m = text.match(/^(\(−\d+\)|\d+) ([+−]) (\(−\d+\)|\d+)$/);
  assert.ok(m, `not written as a calculation: ${text}`);
  const num = t => Number(t.replace(/[()]/g, "").replace("−", "-"));
  return m[2] === "+" ? num(m[1]) + num(m[3]) : num(m[1]) - num(m[3]);
};

test("the boat stands at balloons − weights, and one thing is one step", () => {
  for (let p = 0; p <= HOOKS; p++)
    for (let w = 0; w <= HOOKS; w++) {
      const at = () => ({ ...initialState(), mission: "none", balloons: p, weights: w });
      const v = p - w;
      assert.equal(height(at()), v);
      assert.ok(v >= MIN && v <= MAX);
      for (const [act, kind, by] of [[putOn, "balloon", 1], [putOn, "weight", -1], [takeOff, "balloon", -1], [takeOff, "weight", 1]]) {
        const s = at();
        const { moved } = act(s, kind);
        assert.equal(height(s), v + by * moved);
      }
      const s = at();
      addPairs(s);
      assert.equal(height(s), v); // a zero pair never moves it
      dropPairs(s);
      assert.equal(height(s), v);
    }
});

test("putting on adds, taking off subtracts: every a ± b on the gauge can be done by hand", () => {
  for (const a of range)
    for (const b of range)
      for (const op of [1, -1]) {
        const { result } = compute(a, b, op);
        if (b === 0 || Math.abs(result) > MAX) continue;
        const s = boat(a);
        const kind = b > 0 ? "balloon" : "weight";
        const n = Math.abs(b);
        times(n, () => {
          if (op === 1) return assert.equal(putOn(s, kind).moved, 1);
          if (takeOff(s, kind).moved) return;
          // nothing to take off: fetch a zero pair first, exactly as 2 − (−4) needs
          assert.equal(addPairs(s).moved, 1);
          assert.equal(takeOff(s, kind).moved, 1);
        });
        const r = run(s);
        assert.deepEqual([r.a, r.b, r.sign, r.result], [a, b, op, result]);
        assert.equal(height(s), result);
        assert.equal(evaluate(asked(r.a, r.b, r.sign)), result);
      }
});

test("a − (−b) and a + b end in the same place with the same things on board", () => {
  for (let a = 0; a <= 8; a++)
    for (let b = 1; a + b <= MAX; b++) {
      const take = boat(a), add = boat(a);
      times(b, () => addPairs(take));
      times(b, () => takeOff(take, "weight"));
      times(b, () => putOn(add, "balloon"));
      assert.deepEqual([take.balloons, take.weights], [add.balloons, add.weights]);
      assert.equal(asked(run(take).a, run(take).b, run(take).sign), `${a} − (−${b})`);
      assert.equal(asked(run(add).a, run(add).b, run(add).sign), `${a} + ${b}`);
    }
});

test("the examples of the brief", () => {
  const s = boat(-3);
  times(5, () => putOn(s, "balloon"));
  assert.equal(`${asked(run(s).a, run(s).b, run(s).sign)} = ${plain(height(s))}`, "(−3) + 5 = 2");
  setHome(s, 2, 0);
  assert.equal(takeOff(s, "weight").why, "none");
  addPairs(s, 4);
  assert.equal(height(s), 2);
  takeOff(s, "weight", 4);
  assert.equal(`${asked(run(s).a, run(s).b, run(s).sign)} = ${plain(height(s))}`, "2 − (−4) = 6");
});

test("the same move grows one calculation, another move starts a new one", () => {
  const s = boat(-3, 2);
  putOn(s, "balloon"); putOn(s, "balloon");
  assert.deepEqual([run(s).a, run(s).b], [-3, 2]);
  takeOff(s, "weight");
  assert.deepEqual([run(s).a, run(s).b, run(s).sign, run(s).result], [-1, -1, -1, 0]);
  addPairs(s); // fetching a pair does not break a subtraction
  takeOff(s, "weight");
  assert.deepEqual([run(s).a, run(s).b, run(s).result], [-1, -2, 1]);
  putOn(s, "balloon");
  addPairs(s); // after an addition it is a calculation of its own: + 0
  assert.deepEqual([run(s).a, run(s).b, run(s).sign, run(s).result], [2, 0, 1, 2]);
  goHome(s);
  assert.equal(run(s), null);
  assert.ok(atHome(s));
});

test("both ends of the gauge are friendly: nothing breaks, and the words say what to do", () => {
  const top = boat(10);
  const r = putOn(top, "balloon");
  assert.deepEqual(r, { moved: 0, why: "full" });
  assert.match(refusal(top, "put", "balloon", r), /cao nhất/);
  const low = boat(-10);
  assert.match(refusal(low, "put", "weight", putOn(low, "weight")), /đáy/);
  const full = boat(3, 7); // all ten hooks for balloons are taken, yet the boat is not at the top
  assert.match(refusal(full, "put", "balloon", putOn(full, "balloon")), /Gỡ bớt cặp 0/);
  assert.equal(dropPairs(full, 5).moved, 5);
  assert.equal(putOn(full, "balloon", 5).moved, 5);
  const part = boat(-2);
  assert.deepEqual(takeOff(part, "weight", 5), { moved: 2, why: "none" });
  assert.match(refusal(part, "take", "weight", { moved: 2, why: "none" }), /chỉ có 2 vật nặng/);
  assert.match(refusal(part, "take", "weight", takeOff(part, "weight")), /Mang cặp 0 vào/);
  assert.match(refusal(part, "drop", "pair", dropPairs(part)), /không có đủ/);
});

// ---------- the kinds of calculation ----------
test("each calculation gets the right name, and all six can be met", () => {
  const met = new Set();
  for (const a of range)
    for (const b of range)
      for (const op of [1, -1]) {
        const r = compute(a, b, op);
        const kind = caseOf(r);
        met.add(kind);
        if (op === -1 && b) assert.equal(kind, b < 0 ? "takeNeg" : "takePos");
        else if (a === 0 || b === 0) assert.equal(kind, "zero");
        else if (r.result === 0) assert.equal(kind, "opposite");
        else assert.equal(kind, a * b > 0 ? "same" : "mixed");
      }
  assert.deepEqual([...met].sort(), [...CASE_IDS].sort());
  assert.equal(Object.keys(CASES).length, 6);
});

test("the reason agrees with the numbers", () => {
  assert.match(explain(compute(-3, 5, 1)), /Lên 5 bậc: 3 bậc đầu mới tới mặt nước, còn 2 bậc vượt lên trên/);
  assert.match(explain(compute(-5, 3, 1)), /chưa tới mặt nước: vẫn sâu 2 bậc nên kết quả âm/);
  assert.match(explain(compute(3, -5, 1)), /3 bậc đầu mới tới mặt nước, còn 2 bậc chìm/);
  assert.match(explain(compute(5, -3, 1)), /vẫn cao 2 bậc nên kết quả dương/);
  assert.match(explain(compute(2, -4, -1)), /Bỏ 4 vật nặng, tàu nhẹ đi nên nổi lên 4 bậc\. Giống như buộc thêm 4 bóng/);
  assert.match(explain(compute(2, 5, -1)), /Bỏ 5 bóng.*xuống 5 bậc\. Giống như treo thêm 5 vật nặng/);
  assert.match(explain(compute(-4, 4, 1)), /về đúng mặt nước/);
  assert.match(explain(compute(-4, -2, 1)), /càng sâu/);
  assert.match(explain(compute(0, -7, 1)), /xuống 7 bậc thì tới đúng số −7/);
  // steps to the surface and beyond add up to the whole move, whatever the numbers
  for (const a of range)
    for (const b of range) {
      if (caseOf(compute(a, b, 1)) !== "mixed") continue;
      const said = explain(compute(a, b, 1)).match(/\d+/g).map(Number);
      assert.equal(said[0], Math.abs(b));
      assert.equal(said.at(-1), Math.abs(a + b));
      if (said.length === 3) assert.equal(said[1] + said[2], said[0]);
    }
  assert.equal(loadText(initialState()), "2 bóng, 5 vật nặng: 2 + (−5) = −3");
  assert.match(loadText(boat(4)), /4 \+ 0 = 4/);
});

// ---------- guess, then try ----------
test("every question can be done by hand from where the boat is put, and is recognised", () => {
  const rnd = seeded(11);
  for (let i = 0; i < 400; i++) {
    const s = initialState();
    newQuestion(s, rnd);
    setUpQuestion(s);
    const c = current(s);
    assert.equal(height(s), s.qa);
    assert.ok(Math.abs(c.result) <= MAX);
    assert.ok(!questionDone(s));
    const n = Math.abs(s.qb), kind = s.qb > 0 ? "balloon" : "weight";
    assert.match(orderText(s), new RegExp(`${s.qop === 1 ? "thêm" : "bỏ"} ${n} `));
    times(n, () => { if (s.qop === 1) return putOn(s, kind); if (!takeOff(s, kind).moved) { addPairs(s); takeOff(s, kind); } });
    assert.ok(questionDone(s), JSON.stringify(s));
    assert.equal(height(s), c.result);
    // the other way round ends in the same place but is not what was asked
    const t = { ...s };
    setHome(t, s.qa, 0);
    const other = s.qb > 0 ? "weight" : "balloon";
    times(n, () => { if (s.qop === -1) return putOn(t, other); if (!takeOff(t, other).moved) { addPairs(t); takeOff(t, other); } });
    assert.equal(height(t), c.result);
    assert.ok(otherWay(t) && !questionDone(t));
  }
});

test("some take-off questions are ready to do, some need a zero pair first", () => {
  const need = (qa, qb, qop) => { const s = { ...initialState(), qa, qb, qop }; setUpQuestion(s); return Math.max(0, Math.abs(qb) - (qb > 0 ? s.balloons : s.weights)); };
  assert.equal(need(-3, -5, -1), 0);
  assert.equal(need(2, -5, -1), 5);
  assert.equal(need(-1, 4, -1), 4);
  const first = initialState();
  assert.ok(atHome(first)); // the picture the sim opens with is where its question starts
  const again = { ...first };
  setUpQuestion(again);
  assert.deepEqual(again, first);
});

test("the four answers hold the right one and are whole numbers on the gauge", () => {
  for (const a of range)
    for (const b of range)
      for (const qop of [1, -1]) {
        const { result } = compute(a, b, qop);
        if (!b || Math.abs(result) > MAX) continue;
        const list = guessChoices({ qa: a, qb: b, qop });
        assert.equal(list.length, 4);
        assert.equal(new Set(list).size, 4);
        assert.ok(list.includes(result));
        assert.ok(list.every((v, i) => Number.isInteger(v) && Math.abs(v) <= MAX && (!i || v > list[i - 1])));
      }
  assert.deepEqual(guessChoices(initialState()), [-8, -2, 2, 8]);
});

test("the flag: planted while the question is open, and explained when it was wrong", () => {
  const s = initialState();
  assert.ok(isOpen(s));
  assert.ok(plantFlag(s, 99));
  assert.equal(s.answer, 10);
  assert.ok(plantFlag(s, 2));
  assert.equal(s.status, "set");
  assert.ok(isCorrect(s));
  s.status = "right";
  assert.equal(plantFlag(s, 5), false);
  assert.equal(s.answer, 2);
  assert.match(whyWrong({ ...s, answer: -8 }), /nổi lên, không phải chìm xuống/); // −3 − (−5) = 2
  assert.match(whyWrong({ ...s, answer: -2 }), /nhầm phía/);
  assert.match(whyWrong({ ...s, answer: 4 }), /đếm đủ 5 bậc/);
  assert.match(whyWrong({ ...s, answer: -3 }), /không phải đứng yên/);
});

test("doing the question closes it once, with or without a guess", () => {
  const play = flag => {
    const s = initialState();
    if (flag != null) plantFlag(s, flag);
    takeOff(s, "weight", 4);
    assert.equal(closeQuestion(s), false); // 4 of 5
    takeOff(s, "weight");
    const saved = { ...s };
    assert.equal(closeQuestion(s), true);
    assert.equal(closeQuestion(s), false);
    assert.equal(sanitize(saved).status, s.status);
    return s.status;
  };
  assert.equal(play(2), "right");
  assert.equal(play(-8), "wrong");
  assert.equal(play(null), "seen");
  const other = initialState();
  putOn(other, "balloon", 5); // 2 as well, but (−3) + 5
  assert.equal(height(other), 2);
  assert.equal(closeQuestion(other), false);
});

test("a constant random source still gives a new question each time", () => {
  for (const v of [0, 0.5, 0.999999, 1, NaN]) {
    const s = initialState();
    for (let i = 0; i < 5; i++) { const was = [s.qa, s.qb, s.qop].join(); newQuestion(s, () => v); assert.notEqual([s.qa, s.qb, s.qop].join(), was); assert.ok(s.qb !== 0); }
  }
});

// ---------- missions ----------
test("mission 1: the smaller number is the deeper one", () => {
  assert.ok(TREASURE.real < TREASURE.decoy);
  const s = startAnd("deeper");
  assert.equal(height(s), 0);
  assert.ok(!missionMet(s));
  putOn(s, "weight", 3);
  assert.equal(height(s), TREASURE.decoy);
  assert.ok(!missionMet(s));
  putOn(s, "weight", 4);
  assert.ok(missionMet(s));
});

test("mission 2: the opposite is just as far from 0 on the other side", () => {
  const s = startAnd("opposite");
  assert.equal(height(s), -GULL);
  assert.ok(!missionMet(s));
  putOn(s, "balloon", 5);
  assert.ok(!missionMet(s));
  putOn(s, "balloon", 5);
  assert.ok(missionMet(s));
  assert.equal(height(s) + MISSIONS.opposite.home, 0);
  assert.equal(Math.abs(height(s)), Math.abs(MISSIONS.opposite.home));
});

test("mission 3: with no balloons left, only taking weights off gets there", () => {
  const s = startAnd("nobuoy");
  assert.equal(height(s), -4);
  assert.deepEqual(putOn(s, "balloon"), { moved: 0, why: "stock" });
  assert.deepEqual(addPairs(s), { moved: 0, why: "stock" });
  takeOff(s, "weight", 4);
  assert.ok(!missionMet(s));
  takeOff(s, "weight");
  assert.ok(missionMet(s));
  assert.equal(height(s), STAR.nobuoy);
  assert.equal(asked(run(s).a, run(s).b, run(s).sign), "(−4) − (−5)");
  goHome(s);
  takeOff(s, "balloon"); // throwing the only balloon away: no way back up to 1
  takeOff(s, "weight", 5);
  assert.equal(height(s), 0);
  assert.ok(!missionMet(s));
});

test("mission 4 wants both ways from 2 to 6", () => {
  const s = startAnd("twoways");
  putOn(s, "balloon", 3);
  assert.equal(noteWay(s), false);
  putOn(s, "balloon");
  assert.equal(height(s), STAR.twoways);
  assert.equal(noteWay(s), true);
  assert.equal(noteWay(s), false); // once
  assert.ok(!missionMet(s));
  goHome(s);
  addPairs(s, 4);
  assert.equal(noteWay(s), false);
  takeOff(s, "weight", 4);
  assert.equal(noteWay(s), true);
  assert.ok(missionMet(s));
  // reaching 6 from somewhere else does not count
  const t = startAnd("twoways");
  putOn(t, "weight"); putOn(t, "balloon", 5);
  assert.equal(height(t), 6);
  assert.equal(noteWay(t), false);
  startMission(t, "deeper");
  assert.ok(!t.wayAdd && !t.wayTake);
});

test("free play and the questions have no finish", () => {
  for (const id of ["none", "quiz"]) for (const v of range) assert.equal(missionMet({ ...boat(v), mission: id }), false);
  assert.deepEqual([...GOALS, "none", "quiz"].sort(), Object.keys(MISSIONS).sort());
});

// ---------- anything a learner can do, in any order ----------
const sound = s => {
  for (const key of ["balloons", "weights"]) assert.ok(Number.isInteger(s[key]) && s[key] >= 0 && s[key] <= HOOKS, key);
  assert.ok(Math.abs(height(s)) <= MAX);
  const r = run(s);
  if (r) {
    assert.equal(r.result, height(s)); // the calculation always ends where the boat is
    assert.ok(Math.abs(r.a) <= MAX && Math.abs(r.b) <= MAX);
    assert.equal(evaluate(asked(r.a, r.b, r.sign)), height(s));
    assert.ok(CASES[caseOf(r)]);
    assert.doesNotMatch(explain(r), /NaN|undefined|-\d/);
    const [first, second] = arrows(r.a, r.b, r.sign);
    assert.deepEqual([first.from, first.to, second.from, second.to], [0, r.a, r.a, height(s)]);
  }
  const c = counters(s.balloons, -s.weights, 1);
  assert.equal(c.leftPositive - c.leftNegative, height(s));
  assert.doesNotMatch(loadText(s) + orderText(s) + whyWrong(s), /NaN|undefined/);
  assert.equal(guessChoices(s).length, 4);
};

test("fuzz: long random play keeps load, height and calculation in agreement", () => {
  const rnd = seeded(2024);
  const pick = list => list[Math.floor(rnd() * list.length)];
  const moves = [
    s => putOn(s, "balloon", 1 + Math.floor(rnd() * MAX_GRAB)), s => putOn(s, "weight", 1 + Math.floor(rnd() * MAX_GRAB)),
    s => takeOff(s, "balloon", 1 + Math.floor(rnd() * MAX_GRAB)), s => takeOff(s, "weight", 1 + Math.floor(rnd() * MAX_GRAB)),
    s => addPairs(s, 1 + Math.floor(rnd() * MAX_GRAB)), s => dropPairs(s, 1 + Math.floor(rnd() * MAX_GRAB)),
  ];
  const rare = [goHome, s => startMission(s, pick(Object.keys(MISSIONS))), s => { newQuestion(s, rnd); setUpQuestion(s); }, s => plantFlag(s, Math.round(rnd() * 24 - 12)), s => setHome(s, Math.round(rnd() * 24 - 12), Math.round(rnd() * 8))];
  const s = initialState();
  for (let i = 0; i < 20000; i++) {
    if (rnd() < 0.06) pick(rare)(s);
    else {
      const before = { v: height(s), p: s.balloons, w: s.weights };
      const k = Math.floor(rnd() * moves.length);
      const { moved } = moves[k](s);
      assert.ok(Number.isInteger(moved) && moved >= 0 && moved <= MAX_GRAB);
      assert.equal(height(s), before.v + [1, -1, -1, 1, 0, 0][k] * moved);
      assert.equal(s.balloons, before.p + [1, 0, -1, 0, 1, -1][k] * moved);
      assert.equal(s.weights, before.w + [0, 1, 0, -1, 1, -1][k] * moved);
    }
    noteWay(s);
    closeQuestion(s);
    sound(s);
    if (i % 20 === 0) { // a saved state comes back as it was (missions met are ticked off)
      const back = sanitize(JSON.parse(JSON.stringify(s)));
      assert.deepEqual({ ...back, won: [], spare: 0 }, { ...s, won: [], spare: 0 });
    }
  }
});

// ---------- forged state ----------
test("forged state comes out safe and playable", () => {
  const bad = [undefined, null, "x", "toString", "__proto__", {}, [], ["x", "deeper", "deeper"], NaN, Infinity, -Infinity, -7, 0, 0.5, 3, 1e9, true];
  const base = initialState();
  const keys = Object.keys(base).sort();
  const check = incoming => {
    const s = sanitize(incoming);
    assert.deepEqual(Object.keys(s).sort(), keys);
    sound(s);
    assert.ok(s.mission in MISSIONS && Object.hasOwn(ACTS, s.act) && s.grab >= 1 && s.grab <= MAX_GRAB);
    assert.ok(s.qb !== 0 && Math.abs(s.qa + s.qop * s.qb) <= MAX);
    for (const [key, table] of Object.entries(LOOKS)) assert.ok(Object.hasOwn(table, s[key]));
    assert.ok(s.won.every(id => GOALS.includes(id)) && new Set(s.won).size === s.won.length);
    assert.ok(s.cases.every(id => CASE_IDS.includes(id)));
    if (missionMet(s)) assert.ok(s.won.includes(s.mission)); // a mission given as finished is not reported again
    assert.deepEqual(sanitize(s), s);
    goHome(s); sound(s);
    for (const f of [putOn, takeOff]) for (const kind of ["balloon", "weight"]) { f(s, kind, 3); sound(s); }
  };
  for (const v of [null, undefined, "x", 5, []]) check(v);
  for (const key of keys) for (const value of bad) check({ ...base, [key]: value });
  const rnd = seeded(5);
  for (let i = 0; i < 3000; i++) check(Object.fromEntries(keys.map(key => [key, rnd() < 0.5 ? base[key] : bad[Math.floor(rnd() * bad.length)]])));
});

test("forged play that contradicts itself is put right", () => {
  const base = initialState();
  assert.equal(sanitize({ ...base, balloons: 10, weights: 0, act: "weight-on", n: 9 }).act, "none"); // it would have started at 19
  assert.equal(sanitize({ ...base, act: "zero", n: 4 }).act, "none");
  assert.equal(sanitize({ ...base, act: "balloon-on", n: 0 }).act, "none");
  assert.equal(sanitize({ ...base, status: "right", answer: 7 }).status, "wrong");
  assert.equal(sanitize({ ...base, status: "wrong", answer: 2 }).status, "right");
  assert.deepEqual(sanitize({ ...base, mission: "deeper", balloons: 0, weights: 7 }).won, ["deeper"]);
  assert.equal(sanitize({ ...base, mission: "deeper", wayAdd: true, wayTake: true }).wayAdd, false);
  assert.equal(sanitize({ ...base, extra: 1 }).extra, undefined);
  assert.deepEqual(loadFor(99, 99), { balloons: 10, weights: 0 });
  assert.deepEqual(loadFor(NaN, NaN), { balloons: 0, weights: 0 });
});
