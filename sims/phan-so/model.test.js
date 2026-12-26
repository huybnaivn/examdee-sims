import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX, MAX_CAKES, PLATES, CAKES, MISSIONS, GOALS, ORDERS,
  initialState, sanitize, setUp, fraction, read, plateOf, gcd, lcm, compare, simplify, isSimplest, split, toMixed, equivalents, mark, markMixed,
  onBoard, setCut, refusal, addPiece, takePiece, movePiece, clearPlate, recut, join, recutBoard,
  orderOf, orderText, equalButDifferent, served, met, moreCake, verdict, canGuess, act, goOn, why, advice, status,
} from "./model.js";

const f = (n, d) => ({ n, d });
const shop = (patch = {}) => Object.assign(setUp(initialState(), "free"), patch);
/** Cut the cake and put n pieces of 1/d on a plate, one learner action at a time. */
const fill = (s, plate, n, d) => {
  setCut(s, d);
  return Array.from({ length: n }, () => act(s, st => addPiece(st, plate)));
};
/** Every fraction written in a message, "{1 1/2}" as 3/2. */
const written = text => [...text.matchAll(/\{(?:(\d+) )?(\d+)\/(\d+)\}/g)].map(m => f(Number(m[1] ?? 0) * Number(m[3]) + Number(m[2]), Number(m[3])));

// ---------- fractions ----------

test("comparison by cross-multiplication, including equal fractions", () => {
  assert.equal(compare(f(2, 4), f(1, 2)), 0);
  assert.equal(compare(f(3, 4), f(5, 6)), -1);
  assert.equal(compare(f(5, 3), f(6, 8)), 1);
  assert.equal(compare(f(0, 7), f(0, 3)), 0);
  for (let n1 = 0; n1 <= MAX; n1++)
    for (let d1 = 1; d1 <= MAX; d1++)
      for (let n2 = 0; n2 <= MAX; n2++)
        for (let d2 = 1; d2 <= MAX; d2++)
          assert.equal(compare(f(n1, d1), f(n2, d2)), Math.sign(n1 / d1 - n2 / d2), `${n1}/${d1} vs ${n2}/${d2}`);
});

test("simplification divides by the gcd", () => {
  assert.equal(gcd(12, 8), 4);
  assert.equal(gcd(7, 5), 1);
  assert.equal(gcd(0, 5), 5);
  assert.equal(lcm(6, 4), 12);
  assert.equal(lcm(5, 8), 40);
  assert.deepEqual(simplify(f(6, 8)), f(3, 4));
  assert.deepEqual(simplify(f(12, 4)), f(3, 1));
  assert.deepEqual(simplify(f(0, 5)), f(0, 1));
  for (let n = 0; n <= MAX_CAKES * MAX; n++)
    for (let d = 1; d <= MAX; d++) {
      const s = simplify(f(n, d));
      assert.equal(gcd(s.n, s.d), 1);
      assert.equal(s.n * gcd(n, d), n);
      assert.equal(s.d * gcd(n, d), d);
      assert.equal(compare(s, f(n, d)), 0);
      assert.equal(isSimplest(f(n, d)), n > 0 && s.n === n);
    }
});

test("mixed-number conversion", () => {
  assert.deepEqual(toMixed(f(7, 4)), { whole: 1, n: 3, d: 4 });
  assert.deepEqual(toMixed(f(10, 4)), { whole: 2, n: 1, d: 2 });
  assert.deepEqual(toMixed(f(8, 4)), { whole: 2, n: 0, d: 1 });
  assert.deepEqual(toMixed(f(3, 4)), { whole: 0, n: 3, d: 4 });
  assert.deepEqual(split(f(6, 4)), { whole: 1, n: 2, d: 4 }); // the pieces as they lie on the plates
  for (let n = 0; n <= MAX_CAKES * MAX; n++)
    for (let d = 1; d <= MAX; d++)
      for (const m of [toMixed(f(n, d)), split(f(n, d))]) {
        assert.ok(m.n >= 0 && m.n < m.d);
        assert.equal(compare(f(m.whole * m.d + m.n, m.d), f(n, d)), 0);
      }
  assert.equal(markMixed(split(f(3, 2))), "{1 1/2}");
  assert.equal(markMixed(split(f(4, 2))), "2");
  assert.equal(markMixed(split(f(1, 2))), "{1/2}");
});

test("denominator can never be 0", () => {
  for (const d of [0, -3, 0.2, NaN, Infinity, "abc", undefined, null]) {
    const { d: safe } = fraction(3, d);
    assert.ok(Number.isInteger(safe) && safe >= 1 && safe <= MAX, `denominator from ${d}`);
  }
  const { a, b } = read({ ...initialState(), dA: 0, dB: -1, nA: -4, nB: 1.6 });
  assert.deepEqual([a.d, b.d, a.n, b.n], [1, 1, 0, 2]);
  const s = shop();
  for (const n of [0, -5, NaN, undefined]) {
    setCut(s, n);
    assert.ok(s.cut >= 1);
  }
});

test("equivalent fractions are equal to the original", () => {
  assert.deepEqual(equivalents(f(2, 4), 3), [f(1, 2), f(2, 4), f(3, 6)]);
  for (const e of equivalents(f(6, 8), 6)) assert.equal(compare(e, f(6, 8)), 0);
});

// ---------- cakes, pieces, plates ----------

test("pieces on a plate make the fraction: denominator = parts of one cake, numerator = pieces", () => {
  for (let d = 1; d <= MAX; d++) {
    const s = shop();
    setCut(s, d);
    for (let n = 1; n <= MAX_CAKES * d; n++) {
      assert.equal(addPiece(s, "A").ok, true);
      assert.deepEqual(plateOf(s, "A"), f(n, d));
      assert.equal(onBoard(s).length, d - (n % d)); // after the last piece a whole new cake comes
    }
    assert.equal(addPiece(s, "A").ok, false); // two whole cakes is all a plate holds
    assert.deepEqual(plateOf(s, "A"), f(MAX_CAKES * d, d));
  }
});

test("the piece that was touched is the one that leaves the board", () => {
  const s = shop();
  setCut(s, 6);
  addPiece(s, "A", 4);
  assert.deepEqual(onBoard(s), [0, 1, 2, 3, 5]);
  assert.equal(addPiece(s, "A", 4).ok, false); // already gone
  assert.equal(addPiece(s, "A", 99).ok, false);
  assert.deepEqual(plateOf(s, "A"), f(1, 6));
});

test("a plate never mixes piece sizes, and says why", () => {
  const s = shop();
  fill(s, "A", 1, 2);
  setCut(s, 4);
  const r = addPiece(s, "A");
  assert.equal(r.ok, false);
  assert.match(r.text, /^Miếng \{1\/4\} nhỏ hơn miếng \{1\/2\}/);
  assert.match(r.text, /Dùng dao/); // 1/2 can be re-cut into quarters
  assert.deepEqual(plateOf(s, "A"), f(1, 2));
  assert.equal(onBoard(s).length, 4); // nothing was lost
  recut(s, "A", 2);
  assert.equal(addPiece(s, "A").ok, true);
  assert.deepEqual(plateOf(s, "A"), f(3, 4)); // 1/2 + 1/4
  setCut(s, 3);
  assert.match(refusal(s, "A", 3), /^Miếng \{1\/3\} to hơn miếng \{1\/4\}.*thành 4 phần/);
  assert.match(refusal(shop({ nA: 1, dA: 1 }), "A", 2), /^Miếng \{1\/2\} nhỏ hơn cái bánh nguyên/);
  assert.match(refusal(s, "A", 1), /^Cái bánh nguyên to hơn/);
  assert.equal(refusal(s, "B", 3), ""); // an empty plate takes any size
});

test("taking, moving and clearing pieces", () => {
  const s = shop();
  fill(s, "A", 3, 5);
  assert.equal(movePiece(s, "A", "B").ok, true);
  assert.deepEqual([plateOf(s, "A"), plateOf(s, "B")], [f(2, 5), f(1, 5)]);
  assert.equal(movePiece(s, "A", "A").ok, false);
  assert.equal(onBoard(s).length, 2);
  assert.ok(takePiece(s, "B").slot >= 0); // same size as the gap on the board: the cake closes again
  assert.equal(onBoard(s).length, 3);
  assert.equal(takePiece(s, "B").ok, false);
  assert.equal(movePiece(s, "B", "A").ok, false);
  setCut(s, 4);
  assert.equal(takePiece(s, "A").slot, -1); // no gap of that size: away to the kitchen
  assert.equal(onBoard(s).length, 4);
  assert.equal(clearPlate(s, "A").ok, true);
  assert.equal(clearPlate(s, "A").ok, false);
  const t = shop({ nA: 1, dA: 3, nB: 1, dB: 2 });
  assert.equal(movePiece(t, "A", "B").ok, false);
  assert.deepEqual([plateOf(t, "A"), plateOf(t, "B")], [f(1, 3), f(1, 2)]);
});

test("the knife multiplies both numbers, the cream divides both; the amount of cake never changes", () => {
  for (let d = 1; d <= MAX; d++)
    for (let n = 1; n <= MAX_CAKES * d; n++)
      for (const k of [2, 3]) {
        const s = shop({ nA: n, dA: d });
        const cut = recut(s, "A", k);
        assert.equal(cut.ok, d * k <= MAX);
        assert.deepEqual(plateOf(s, "A"), cut.ok ? f(n * k, d * k) : f(n, d));
        if (cut.ok) assert.equal(join(s, "A", k).ok, true); // undoes the cut
        assert.deepEqual(plateOf(s, "A"), f(n, d));
        const glued = join(s, "A", k);
        assert.equal(glued.ok, n % k === 0 && d % k === 0);
        assert.equal(compare(plateOf(s, "A"), f(n, d)), 0);
        for (const r of [cut, glued]) if (r.ok) { const [p, q] = written(r.text); assert.equal(compare(p, q), 0); }
      }
  assert.equal(recut(shop(), "A", 2).ok, false);
  assert.equal(join(shop(), "A", 2).ok, false);
  assert.match(join(shop({ nA: 3, dA: 4 }), "A", 2).text, /tối giản/);
  assert.match(join(shop({ nA: 9, dA: 12 }), "A", 2).text, /đổi sang gộp 3/);
});

test("cutting the board cake smaller keeps its gaps", () => {
  const s = shop();
  setCut(s, 4);
  addPiece(s, "A", 1);
  assert.equal(recutBoard(s, 3).ok, true);
  assert.equal(s.cut, 12);
  assert.deepEqual(onBoard(s), [0, 1, 2, 6, 7, 8, 9, 10, 11]);
  assert.equal(recutBoard(s, 2).ok, false);
  assert.equal(s.cut, 12);
});

// ---------- missions ----------

test("the first scene: Thỏ is served, Gấu lacks two pieces, nothing is won yet", () => {
  const s = initialState();
  assert.ok(served(s, "A") && !served(s, "B") && !met(s) && !s.solved);
  assert.equal(s.done, 0);
  assert.equal(status(s, "B").text, "Còn thiếu 2 miếng");
  assert.equal(act(s, st => addPiece(st, "B")).solved, false);
  const r = act(s, st => addPiece(st, "B"));
  assert.ok(r.solved && r.mission === 1 && s.solved);
  assert.equal(r.guess, ""); // no guess was made
});

test("mission orders: any equal fraction serves an order, a near miss does not", () => {
  for (let round = 0; round < ORDERS.length; round++) {
    const s = setUp(initialState(), "orders", round);
    clearPlate(s, "A");
    clearPlate(s, "B");
    let last;
    for (const p of PLATES) {
      const o = orderOf(s, p);
      assert.ok(o.n <= o.d && o.d <= MAX);
      if (o.n > 1) { fill(s, p, o.n - 1, o.d); assert.ok(!served(s, p)); last = act(s, st => addPiece(st, p)); }
      else [last] = fill(s, p, o.n, o.d);
      assert.ok(served(s, p));
      assert.equal(status(s, p).good, true);
    }
    assert.ok(last.solved, `round ${round}`);
  }
  assert.ok(served(Object.assign(setUp(initialState(), "orders", 4), { nB: 6, dB: 8 }), "B")); // 6/8 = 3/4
  assert.ok(!served(Object.assign(setUp(initialState(), "orders", 4), { nB: 7, dB: 8 }), "B"));
});

test("the guess is judged once, against the orders", () => {
  assert.deepEqual(ORDERS.map((_, round) => moreCake(setUp(initialState(), "orders", round))), ["A", "B", "A", "equal", "A", "B"]);
  for (const [guess, result] of [["A", "right"], ["B", "wrong"], ["equal", "wrong"]]) {
    const s = initialState();
    s.guess = guess;
    assert.equal(verdict(s), "");
    addPiece(s, "B");
    assert.equal(act(s, st => addPiece(st, "B")).guess, result);
    assert.equal(verdict(s), result);
    assert.equal(canGuess(s), false);
    act(s, st => takePiece(st, "B"));
    const again = act(s, st => addPiece(st, "B"));
    assert.deepEqual([again.solved, again.mission, again.guess], [false, 0, ""]);
  }
});

test("mission equal: same amount in pieces of another size", () => {
  const s = setUp(initialState(), "equal");
  assert.ok(!met(s));
  fill(s, "B", 1, 2);
  assert.ok(!met(s)); // same amount, same pieces
  assert.equal(status(s, "B").good, false);
  const r = act(s, st => recut(st, "B", 2)); // 1/2 -> 2/4
  assert.ok(r.solved && r.equal && r.mission === 2);
  const t = setUp(initialState(), "equal");
  assert.ok(!fill(t, "B", 2, 6).some(x => x.solved)); // 1/3 is less than 1/2
  assert.ok(act(t, st => addPiece(st, "B")).solved); // 3/6
  assert.ok(!equalButDifferent(shop({ nA: 0, dA: 2, nB: 0, dB: 3 }))); // two empty plates are no discovery
});

test("mission simplest: 6/8 and 9/12 both join into 3/4", () => {
  const s = setUp(initialState(), "simplest");
  assert.ok(!met(s));
  assert.equal(compare(plateOf(s, "A"), plateOf(s, "B")), 0);
  assert.equal(act(s, st => join(st, "A", 2)).solved, false);
  assert.equal(act(s, st => join(st, "B", 2)).ok, false); // nine does not pair up
  const r = act(s, st => join(st, "B", 3));
  assert.ok(r.solved && r.mission === 3);
  assert.deepEqual([plateOf(s, "A"), plateOf(s, "B")], [f(3, 4), f(3, 4)]);
  const t = setUp(initialState(), "simplest"); // fewer pieces of less cake do not count
  act(t, st => clearPlate(st, "A"));
  fill(t, "A", 1, 2);
  assert.ok(!served(t, "A"));
  assert.equal(status(t, "A").text, "Lượng bánh khác lúc đầu");
});

test("mission mixed: more than one cake, 5/4 and 1 1/2", () => {
  const s = setUp(initialState(), "mixed");
  assert.equal(orderText(s, "A"), "{5/4}");
  assert.equal(orderText(s, "B"), "{1 1/2}");
  fill(s, "A", 5, 4);
  assert.ok(served(s, "A"));
  fill(s, "B", 1, 1); // a whole cake, then cut it in two on the plate and add a half
  assert.ok(!met(s));
  act(s, st => recut(st, "B", 2));
  setCut(s, 2);
  const r = act(s, st => addPiece(st, "B"));
  assert.ok(r.solved && r.mission === 4);
  assert.deepEqual(plateOf(s, "B"), f(3, 2));
});

test("each mission reports once, and never from setting up, restoring or an action that changes nothing", () => {
  for (const mission of Object.keys(MISSIONS)) assert.equal(met(setUp(initialState(), mission)), false);
  const s = initialState();
  addPiece(s, "B");
  assert.equal(act(s, st => addPiece(st, "B")).mission, 1);
  setUp(s, "orders", 0);
  addPiece(s, "B");
  const again = act(s, st => addPiece(st, "B"));
  assert.deepEqual([again.solved, again.mission], [true, 0]); // served again, but the star was already won
  // a finished scene comes back finished and silent
  const saved = { ...s, solved: false, done: 0 };
  const back = Object.assign(initialState(), sanitize(saved, initialState()));
  assert.equal(back.solved, true);
  const r = act(back, st => recut(st, "B", 3)); // 3/8 cannot become 24ths: refused
  assert.deepEqual([r.ok, r.solved, r.mission, r.equal], [false, false, 0, false]);
  assert.deepEqual([act(back, st => recut(st, "A", 2)).solved], [false]);
});

test("the way on: unfinished missions first, then new customers for ever", () => {
  const s = initialState();
  const seen = [];
  for (let i = 0; i < 3; i++) { s.done |= 1 << GOALS.indexOf(s.mission); goOn(s); seen.push(s.mission); }
  assert.deepEqual(seen, ["equal", "simplest", "mixed"]);
  s.done = 15;
  const rounds = Array.from({ length: ORDERS.length }, () => { goOn(s); assert.equal(s.mission, "orders"); assert.equal(s.solved, false); return s.round; });
  assert.deepEqual(rounds, [1, 2, 3, 4, 5, 0]);
});

// ---------- words ----------

test("explanations agree with the fractions", () => {
  assert.equal(why(f(1, 2), f(3, 8)), "{1/2} = {4/8}.\n4 miếng nhiều hơn 3 miếng cùng cỡ.");
  assert.equal(why(f(2, 5), f(3, 5)), "Miếng to như nhau, 3 miếng nhiều hơn 2 miếng.");
  assert.equal(why(f(1, 4), f(1, 3)), "Cùng 1 miếng, nhưng miếng {1/3} to hơn miếng {1/4}.");
  assert.match(why(f(2, 3), f(4, 6)), /hai phân số bằng nhau/);
  for (let d1 = 1; d1 <= MAX; d1++)
    for (let d2 = 1; d2 <= MAX; d2++)
      for (let n1 = 1; n1 <= 2 * d1; n1++)
        for (let n2 = 1; n2 <= 2 * d2; n2++) {
          const text = why(f(n1, d1), f(n2, d2));
          if (n1 === n2 || d1 === d2 || compare(f(n1, d1), f(n2, d2)) === 0) continue;
          const pairs = written(text);
          for (let i = 0; i < pairs.length; i += 2) assert.equal(compare(pairs[i], pairs[i + 1]), 0, text);
          const [, more, less] = text.match(/(\d+) miếng nhiều hơn (\d+) miếng/);
          assert.ok(Number(more) > Number(less), text);
          const big = compare(f(n1, d1), f(n2, d2)) > 0 ? f(n1, d1) : f(n2, d2);
          assert.equal(compare(f(Number(more), lcm(d1, d2)), big), 0, text);
        }
});

test("advice and status lead to the order", () => {
  const s = setUp(initialState(), "orders", 1); // 1/4 and 1/3
  assert.match(advice(s, "A"), /Mẫu số 4: cắt bánh thành 4 phần bằng nhau/);
  setCut(s, 4);
  assert.match(advice(s, "A"), /Tử số 1: kéo 1 miếng/);
  fill(s, "A", 2, 4);
  assert.equal(status(s, "A").text, "Thừa 1 miếng");
  fill(s, "B", 1, 2);
  assert.equal(status(s, "B").text, "Nhiều hơn đơn rồi");
  const m = setUp(initialState(), "mixed");
  setCut(m, 2);
  assert.match(advice(m, "B"), /1 cái bánh là 2 miếng, thêm 1 miếng nữa/);
  assert.match(status(shop({ nA: 6, dA: 8 }), "A").text, /Rút gọn: \{3\/4\}/);
  assert.equal(status(shop({ nA: 6, dA: 4 }), "A").text, "{6/4} = {1 2/4}");
  assert.equal(mark(f(6, 4)), "{6/4}");
});

// ---------- forged state ----------

test("forged state comes out safe and playable", () => {
  const bad = [undefined, null, "x", {}, [], NaN, Infinity, -Infinity, -7, 0, 0.5, 1e9, true];
  const keys = Object.keys(initialState());
  for (const key of keys)
    for (const value of bad) {
      const s = Object.assign(initialState(), sanitize({ ...initialState(), [key]: value }, initialState()));
      assert.deepEqual(Object.keys(s).sort(), [...keys].sort());
      assert.ok(Number.isInteger(s.cut) && s.cut >= 1 && s.cut <= MAX);
      assert.ok(Number.isInteger(s.gone) && s.gone >= 0 && s.gone < 2 ** s.cut - 1 || s.gone === 0);
      assert.ok(onBoard(s).length >= 1);
      for (const p of PLATES) {
        assert.ok(Number.isInteger(s["d" + p]) && s["d" + p] >= 1 && s["d" + p] <= MAX);
        assert.ok(Number.isInteger(s["n" + p]) && s["n" + p] >= 0 && s["n" + p] <= MAX_CAKES * s["d" + p]);
      }
      assert.ok(s.mission in MISSIONS && s.cake in CAKES && [1, 2].includes(s.sel) && [2, 3].includes(s.factor));
      assert.ok(s.round >= 0 && s.round < ORDERS.length && s.done >= 0 && s.done < 16 && typeof s.solved === "boolean");
      for (const p of PLATES) { act(s, st => addPiece(st, p)); act(s, st => recut(st, p)); act(s, st => join(st, p)); status(s, p); advice(s, p); }
      goOn(s);
    }
  const junk = sanitize({ cut: 3, gone: 7, extra: 1, __proto__: { cut: 0 }, mission: "constructor", cake: "toString" }, initialState());
  assert.equal(junk.gone, 0); // an empty board gets a new cake
  assert.equal(junk.extra, undefined);
  assert.equal(junk.mission, "orders");
  assert.equal(junk.cake, "strawberry");
  assert.equal(sanitize({ mission: "free", solved: true }, initialState()).solved, false); // free play has no finish
});
