import test from "node:test";
import assert from "node:assert/strict";
import {
  JOBS, ROUNDS, DYES, MOTIFS, KEEPS, THINGS, MONEY_STEP, PULL,
  percentOf, wholeFrom, percentRatio, increase, decrease, simplify, toDecimal, percentText, said, tagText, divisionText,
  puzzle, choices, choiceOf, initialState, openRound, makeGuess, handles, range, drag, setKeep, settle, met, useCoupon, couponLeft, prices,
  freeFacts, reading, story, mathOf, board, sanitize, answerValue,
} from "./model.js";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
const seeded = seed => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const int = (rnd, a, b) => a + Math.floor(rnd() * (b - a + 1));
const copy = s => JSON.parse(JSON.stringify(s));
const GUIDED = JOBS.filter(j => j !== "free");
const rounds = f => { for (const job of GUIDED) for (let n = 1; n <= ROUNDS; n++) f(job, n, puzzle(job, n)); };
const start = (job, n = 1, guess = "right") => {
  const s = openRound(initialState(), job, n);
  if (guess) assert.ok(makeGuess(s, guess === "right" ? choices(job, n).find(c => c.right).id : guess));
  return s;
};
const num = t => Number(t.replace(/\./g, "").replace(",", "."));

/** No sentence may hold a leftover, and every "a là b% của c", "b% của c là a" and "a × b : 100 = c" in it must be true. */
const N = "([\\d.]+(?:,\\d+)?)", U = "(?: (?:m|đồng|bông))?";
const CLAIMS = [`${N}${U}(?:,)? là (khoảng )?${N}% của ${N}`, `${N}% của ${N}${U} (?:cũng )?là ${N}`, `${N} × ${N} : ${N} = ${N}`].map(r => new RegExp(r, "g"));
const known = new Map(); // a sentence is checked once
function truth(text) {
  if (!known.has(text)) known.set(text, claimsIn(text));
  return known.get(text);
}
function claimsIn(text) {
  assert.equal(typeof text, "string");
  assert.ok(!/undefined|NaN|null|Infinity|\[object|  | [.,]|\d\.\d{1,2}\b(?!\d)/.test(text), text);
  let found = 0;
  const check = (part, p, whole, about) => {
    found++;
    const [a, b, c] = [num(part), num(p), num(whole)];
    if (about) assert.ok(Math.abs((a / c) * 100 - b) <= 0.005 + 1e-9 && Math.abs((a / c) * 100 - b) > 1e-9, `${text}: "khoảng" for an exact or a wrong number`);
    else assert.ok(Math.abs(a * 100 - b * c) < 1e-6 * Math.max(1, a * 100), text);
  };
  for (const m of text.matchAll(CLAIMS[0])) check(m[1], m[3], m[4], m[2]);
  for (const m of text.matchAll(CLAIMS[1])) check(m[3], m[1], m[2]);
  for (const m of text.matchAll(CLAIMS[2])) { found++; near((num(m[1]) * num(m[2])) / num(m[3]), num(m[4])); }
  return found;
}

// ---------- the arithmetic (the tests of the first version; what they asked of its solve() is asked of the jobs below) ----------
test("p % of a", () => {
  assert.equal(percentOf(80, 25), 20);
  assert.equal(percentOf(200, 12), 24);
  assert.equal(percentOf(50, 0), 0);
  assert.equal(percentOf(0, 40), 0);
  assert.equal(percentOf(37, 100), 37);
  near(percentOf(30, 15), 4.5);
});

test("a number from p % and its value", () => {
  assert.equal(wholeFrom(20, 25), 80);
  assert.equal(wholeFrom(24, 12), 200);
  assert.equal(wholeFrom(0, 40), 0);
  near(wholeFrom(9, 30), 30);
  for (const [a, p] of [[80, 25], [120, 35], [7, 1], [199, 99]]) near(wholeFrom(percentOf(a, p), p), a);
});

test("percentage of two numbers", () => {
  assert.equal(percentRatio(20, 80), 25);
  assert.equal(percentRatio(30, 20), 150); // may exceed 100 %
  assert.equal(percentRatio(0, 5), 0);
  near(percentRatio(1, 3), 100 / 3);
  for (const [a, p] of [[80, 25], [120, 35], [7, 1]]) near(percentRatio(percentOf(a, p), a), p);
});

test("division by zero gives no answer instead of Infinity or NaN", () => {
  assert.equal(wholeFrom(20, 0), null);
  assert.equal(wholeFrom(0, 0), null);
  assert.equal(percentRatio(20, 0), null);
  assert.equal(percentRatio(0, 0), null);
  assert.equal(simplify(3, 0), null);
  assert.deepEqual(percentText(3, 0), { text: "–", exact: false });
});

test("increase then decrease by the same percentage does not return to the start", () => {
  near(increase(100, 10), 110);
  near(decrease(100, 10), 90);
  near(decrease(increase(100, 10), 10), 99);
  for (const a of [40, 100, 175]) {
    for (const p of [5, 10, 25, 50, 100]) {
      const back = decrease(increase(a, p), p);
      assert.ok(back < a);
      near(back, a * (1 - (p / 100) ** 2));
      near(increase(decrease(a, p), p), back); // the order makes no difference
    }
  }
  near(decrease(increase(100, 0), 0), 100); // only 0 % changes nothing
});

test("fractions are reduced to lowest terms", () => {
  assert.deepEqual(simplify(25, 100), [1, 4]);
  assert.deepEqual(simplify(50, 100), [1, 2]);
  assert.deepEqual(simplify(35, 100), [7, 20]);
  assert.deepEqual(simplify(7, 100), [7, 100]);
  assert.deepEqual(simplify(100, 100), [1, 1]);
  assert.deepEqual(simplify(0, 100), [0, 1]);
  assert.deepEqual(simplify(30, 20), [3, 2]);
  assert.deepEqual(simplify(6, -8), [-3, 4]);
  assert.equal(simplify(2.5, 10), null);
});

test("decimal conversion", () => {
  assert.equal(toDecimal(25), 0.25);
  assert.equal(toDecimal(7), 0.07);
  assert.equal(toDecimal(100), 1);
  assert.equal(toDecimal(150), 1.5);
  assert.equal(toDecimal(0), 0);
});

// ---------- how numbers are written ----------
test("a percentage that does not come out even is rounded to two decimals and says so", () => {
  assert.deepEqual(percentText(10, 30), { text: "33,33%", exact: false });
  assert.deepEqual(percentText(20, 30), { text: "66,67%", exact: false });
  assert.deepEqual(percentText(27, 31), { text: "87,10%", exact: false });
  assert.deepEqual(percentText(1, 8), { text: "12,5%", exact: true });
  assert.deepEqual(percentText(14, 40), { text: "35%", exact: true });
  assert.deepEqual(percentText(120, 100), { text: "120%", exact: true });
  assert.equal(said(10, 30), "khoảng 33,33%");
  assert.equal(tagText(10, 30), "≈ 33,33%");
  assert.equal(divisionText(14, 40), "14 : 40 = 0,35 = 35%");
  assert.equal(divisionText(10, 30), "10 : 30 = 0,3333… ≈ 33,33%");
  assert.equal(divisionText(20, 30), "20 : 30 = 0,6666… ≈ 66,67%");
  for (let whole = 1; whole <= 170; whole++) for (let part = 0; part <= whole; part++) {
    const { text, exact } = percentText(part, whole), shown = num(text.slice(0, -1));
    assert.ok(Math.abs(shown - (part / whole) * 100) <= 0.005 + 1e-9);
    assert.equal(exact, Math.abs(shown * whole - part * 100) < 1e-7, `${part} : ${whole}`);
    if (!exact) assert.match(text, /^\d+,\d\d%$/);
    // a rounded number never passes for a whole percentage nobody reached
    if (!exact) assert.ok(!/,00%$/.test(text), `${part} : ${whole} prints ${text}`);
  }
});

// ---------- the questions ----------
test("the questions are always the same, and the same question gives the same picture", () => {
  rounds((job, n, q) => assert.equal(puzzle(job, n), q));
  assert.equal(puzzle("free", 1), null);
  assert.equal(puzzle("constructor", 1), null);
});

test("job 1: both pieces reach exactly 100 flowers in whole groups, and the better one wins", () => {
  const seen = new Set();
  for (let n = 1; n <= ROUNDS; n++) {
    const q = puzzle("skill", n);
    for (const c of [q.a, q.b]) {
      assert.ok(c.good > 0 && c.good < c.all && c.all < 100);
      assert.equal(100 % c.d, 0);
      assert.equal(c.all % c.d, 0);
      assert.equal(c.per * c.all, c.good * 100); // the percentage is exact
      for (let k = c.all; k <= 100; k += c.d) assert.ok(Number.isInteger((k * c.g) / c.d));
    }
    assert.notEqual(q.a.all, q.b.all);
    assert.equal(q.answer, q.a.good * q.b.all > q.b.good * q.a.all ? "a" : q.a.good * q.b.all < q.b.good * q.a.all ? "b" : "same");
    seen.add(q.answer);
  }
  assert.equal(seen.size, 3);
  assert.deepEqual([puzzle("skill", 1).a.per, puzzle("skill", 1).b.per], [75, 60]);
  // fewer spoilt flowers is no sign of skill either
  const two = puzzle("skill", 2);
  assert.ok(two.a.all - two.a.good < two.b.all - two.b.good && two.answer === "b");
});

test("job 2: the answer compares p × whole, and the length to reach exists", () => {
  const seen = new Set();
  for (let n = 1; n <= ROUNDS; n++) {
    const q = puzzle("same", n);
    const a = percentOf(q.a.whole, q.a.p), b = percentOf(q.b.whole, q.b.p);
    assert.equal(q.answer, a > b ? "a" : a < b ? "b" : "same");
    assert.ok(Number.isInteger(q.goal) && q.goal >= PULL.min && q.goal <= PULL.max && q.goal !== q.b.whole);
    near(percentOf(q.goal, q.b.p), q.k * a);
    assert.equal(q.k, q.answer === "same" ? 2 : 1);
    seen.add(q.answer);
  }
  assert.equal(seen.size, 3);
  assert.deepEqual([percentOf(80, 20), percentOf(20, 50), puzzle("same", 1).goal], [16, 10, 32]);
});

test("job 3: part = whole × p : 100 for every order, and both kinds of question come up", () => {
  const kinds = {};
  for (let n = 1; n <= ROUNDS; n++) {
    const q = puzzle("order", n);
    kinds[q.kind] = (kinds[q.kind] ?? 0) + 1;
    assert.ok(Number.isInteger(q.part) && q.part > 0 && q.part < q.whole && q.whole < q.axis);
    if (q.p !== null) assert.equal(q.part * 100, q.whole * q.p);
    else { assert.equal(q.kind, "percent"); kinds.rounded = (kinds.rounded ?? 0) + 1; }
    assert.notEqual(q.start, q.whole); // the clip never lies right from the start
  }
  assert.ok(kinds.percent > 8 && kinds.part > 8 && kinds.rounded >= 2, JSON.stringify(kinds));
});

test("job 4: the whole is part × 100 : p and lies on the ruler", () => {
  for (let n = 1; n <= ROUNDS; n++) {
    const q = puzzle("roll", n);
    assert.equal(q.whole * q.p, q.part * 100);
    assert.ok(Number.isInteger(q.whole) && q.whole > q.part && q.whole <= q.axis - 5 && q.start !== q.whole);
    near(wholeFrom(q.part, q.p), q.whole);
  }
});

test("job 5: the second change is taken of the new length", () => {
  const seen = new Set();
  for (let n = 1; n <= ROUNDS; n++) {
    const { base, change: [a, b], len, axis, answer } = puzzle("wash", n);
    assert.ok(a * b < 0, "one goes up, the other down");
    near(len[1], increase(base, a));
    near(len[2], increase(len[1], b));
    assert.ok(len.every(l => Number.isInteger(l) && l >= 5 && l < axis) && len[0] === base);
    assert.equal(answer, len[2] < base ? "shorter" : len[2] > base ? "longer" : "same");
    if (a === -b) assert.equal(answer, "shorter"); // +p % and −p % never cancel
    seen.add(answer);
  }
  assert.equal(seen.size, 3);
  assert.deepEqual(puzzle("wash", 1).len, [100, 120, 96]);
  assert.deepEqual(puzzle("wash", 2).len, [80, 100, 80]); // what undoes +25 % is −20 %
});

test("job 6: two vouchers never add up, their order does not matter, prices are whole thousands", () => {
  for (let n = 1; n <= ROUNDS; n++) {
    const q = puzzle("sale", n), [a, b] = q.off;
    near(q.total, a + b - (a * b) / 100);
    assert.ok(q.total < a + b && q.total > Math.max(a, b));
    near(q.pay, decrease(decrease(q.price, a), b));
    near(decrease(decrease(q.price, a), b), decrease(decrease(q.price, b), a));
    near(percentRatio(q.pay, q.price), 100 - q.total);
    for (const first of [0, 1]) {
      const p = prices({ ...start("sale", n), first });
      assert.equal(p.price[2], q.pay);
      for (const v of p.price) assert.ok(Number.isInteger(v / 1000), `${v} đồng`);
    }
  }
  assert.deepEqual([puzzle("sale", 1).total, puzzle("sale", 1).pay], [60, 80000]);
  assert.equal(puzzle("sale", 2).total, 75); // 50 % and 50 % is not free of charge
});

test("choices: one right, the others different, positive, never right by accident, and explained truthfully", () => {
  rounds((job, n, q) => {
    const list = choices(job, n);
    assert.equal(list.length, ["skill", "same", "wash"].includes(job) ? 3 : 4, `${job} ${n}`);
    assert.equal(list.filter(c => c.right).length, 1);
    assert.equal(new Set(list.map(c => c.text)).size, list.length);
    assert.equal(new Set(list.map(c => c.id)).size, list.length);
    for (const c of list) {
      truth(c.text);
      truth(c.why);
      if (list.length < 4) continue;
      const right = { order: q.kind === "percent" ? (q.part / q.whole) * 100 : q.part, roll: q.whole, sale: q.total }[job];
      assert.equal(c.right, Math.abs(c.value - right) < 1e-9, `${job} ${n}: ${c.text}`);
      if (!c.right) assert.ok(c.value > 0 && c.why, `${job} ${n} ${c.id}`);
      const shown = num(c.text.replace(/[^\d.,]/g, ""));
      assert.ok(Math.abs(shown - c.value) <= 0.005 + 1e-9);
      assert.equal(c.text.startsWith("≈"), Math.abs(shown - c.value) > 1e-9);
      // the numbers in the explanation are those of the slip
      if (c.id === "unit" && job === "order") assert.equal(c.value, q.kind === "percent" ? q.part : q.p);
      if (c.id === "of-part") near(c.value, percentOf(q.part, q.p));
      if (c.id === "sum") assert.equal(c.value, q.off[0] + q.off[1]);
      if (c.id === "left") near(c.value, 100 - q.total);
      if (c.id === "tenth") { near(c.value, (q.whole * q.p) / 10); assert.ok(q.p < 10); }
      if (c.id === "inverse") near(c.value, (q.whole / q.part) * 100);
      if (c.id === "divide") near(c.value, q.whole / q.p);
    }
    for (const c of list) if (job === "skill" && /nhiều hơn/.test(c.why)) assert.ok((c.id === "a" ? q.a.good - q.b.good : q.b.good - q.a.good) > 0);
  });
  const ids = new Set();
  rounds((job, n) => choices(job, n).forEach(c => ids.add(c.id)));
  for (const id of ["unit", "inverse", "rest", "tenth", "of-part", "plus", "sum", "left"]) assert.ok(ids.has(id), id);
});

// ---------- playing ----------
test("nothing moves before the guess or after the answer", () => {
  rounds((job, n) => {
    const s = start(job, n, "");
    const before = copy(s);
    assert.deepEqual(handles(s), []);
    for (const h of ["left", "right", "tape", "whole", "part"]) assert.equal(drag(s, h, 33), false);
    assert.equal(settle(s), "");
    assert.equal(useCoupon(s, 0), "");
    assert.equal(met(s), false);
    assert.equal(makeGuess(s, "nonsense"), false);
    assert.deepEqual(copy(s), before);
    assert.ok(makeGuess(s, choices(job, n)[0].id));
    assert.equal(makeGuess(s, choices(job, n)[1].id), false); // one guess per question
  });
});

/** Do what the bubble asks for, letting go after every move; returns the outcomes. */
function play(s) {
  const q = puzzle(s.job, s.round), out = [];
  const move = (h, v) => { drag(s, h, v); assert.equal(s[h], v, `${s.job} ${s.round} ${h}`); out.push(settle(s)); };
  if (s.job === "skill") { move("left", 100); move("right", 100); }
  if (s.job === "same") move("right", q.goal);
  if (s.job === "order") { move("tape", q.whole); if (q.kind === "part") move("part", q.part); }
  if (s.job === "roll") move("tape", q.whole);
  if (s.job === "wash") { move("whole", q.len[1]); move("tape", q.len[1]); if (q.len[2] !== q.len[1]) move("whole", q.len[2]); }
  if (s.job === "sale") { out.push(useCoupon(s, 0)); out.push(useCoupon(s, 1)); }
  return out;
}

test("every question can be solved by hand, whatever was guessed, and only at the end", () => {
  rounds((job, n) => {
    for (const c of choices(job, n)) {
      const s = start(job, n, c.id);
      const out = play(s);
      assert.equal(out.at(-1), "solved", `${job} ${n}`);
      assert.equal(out.filter(o => o === "solved").length, 1);
      assert.ok(s.solved && s.done === 1 << JOBS.indexOf(job));
      assert.deepEqual(handles(s), []);
      const told = story(s);
      assert.equal(told.tone, "good");
      if (job !== "same") assert.equal(told.text.startsWith("Em đoán đúng!"), c.right);
      if (!c.right && c.why) assert.ok(job === "same" || told.text.includes(c.why));
      truth(told.text);
      const math = mathOf(s);
      truth(math.rule);
      math.lines.forEach(truth);
      assert.ok(Number.isFinite(answerValue(s)));
    }
  });
});

test("near misses do not count", () => {
  const near1 = (job, n, h, v) => { const s = start(job, n); drag(s, h, v); assert.equal(settle(s), ""); assert.equal(s.solved, false); return s; };
  near1("same", 1, "right", 31);
  near1("same", 1, "right", 33);
  near1("order", 1, "tape", 39);
  near1("roll", 1, "tape", 41);
  // 15 % of the wrong whole: the mark is right, the length is not
  const s = start("order", 2);
  drag(s, "tape", 40); settle(s); drag(s, "part", 6);
  assert.equal(settle(s), "");
  assert.match(story(s).text, /Đúng vạch 15%, nhưng đó là 15% của 40 m/);
  // one piece at 100 flowers is not enough
  const t = start("skill", 1);
  drag(t, "left", 100);
  assert.equal(settle(t), "");
  // the classic slip of job 5: taking 20 % of the first length again
  const w = start("wash", 1);
  drag(w, "whole", 120);
  assert.equal(settle(w), "stage");
  drag(w, "whole", 100);
  assert.equal(settle(w), "");
  assert.match(story(w).text, /là 20% của 100 m lúc đầu\. Nhưng 20% phải tính trên 120 m/);
  // "up 20 %" is not "20 % of"
  const v = start("wash", 1);
  drag(v, "whole", 20);
  settle(v);
  assert.match(story(v).text, /Đó là bằng 20% lúc đầu\. Dãn thêm 20% thì phải bằng 120%/);
  // one voucher twice
  const c = start("sale", 1);
  assert.equal(useCoupon(c, 0), "used");
  assert.equal(useCoupon(c, 0), "");
  assert.equal(useCoupon(c, 7), "");
  assert.deepEqual([couponLeft(c, 0), couponLeft(c, 1)], [false, true]);
});

test("a stop catches a finger that is close, and only then", () => {
  const s = start("roll", 1);
  drag(s, "tape", 41.9, 2);
  assert.equal(s.tape, 40);
  drag(s, "tape", 42.4, 2);
  assert.equal(s.tape, 42);
  drag(s, "tape", 1e9, 2);
  assert.equal(s.tape, 100);
  drag(s, "tape", -50);
  assert.equal(s.tape, 5);
  assert.equal(drag(s, "tape", NaN), false);
  // the brush is caught only once the tape measures the real whole
  const o = start("order", 2);
  assert.deepEqual(range(o, "part").stops, []);
  drag(o, "tape", 60);
  assert.deepEqual(range(o, "part").stops, [9]);
});

test("every sentence is true wherever the handles stand", () => {
  let claims = 0, pulls = 0;
  const look = s => {
    const t = story(s);
    claims += truth(t.text) + truth(reading(s));
    assert.ok(t.text.length <= 190, `${t.text.length}: ${t.text}`);
    assert.ok(["ask", "do", "warn", "good"].includes(t.tone));
    for (const x of board(s)) assert.ok(!/undefined|NaN|null/.test(x));
    // nobody is told to do what is already done, nor to pull the wrong way
    const q = puzzle(s.job, s.round), clip = t.text.match(/[Kk]éo kẹp 100% tới (\d+) m|dài (\d+) m: kéo kẹp tới đó|dài (\d+) m: kẹp 100% phải ở đó/);
    if (clip) assert.notEqual(s.tape, +(clip[1] ?? clip[2] ?? clip[3]), t.text);
    if (/tới chỗ hết tấm lụa/.test(t.text)) assert.notEqual(s.tape, q.whole, t.text);
    if (/Kéo thước dãn thêm/.test(t.text)) assert.ok(s.tape < q.whole, t.text);
    if (/Thu thước/.test(t.text)) assert.ok(s.tape > q.whole, t.text);
    if (/dài thêm\.$/.test(t.text)) assert.ok(s.right < q.goal, t.text);
    if (/ngắn lại\.$/.test(t.text)) assert.ok(s.right > q.goal, t.text);
    const roll = t.text.match(/phải là (\d+)%: kéo cuộn tới đó/);
    if (roll) assert.ok(s.tape === q.len[1] && s.whole * 100 !== +roll[1] * s.tape && +roll[1] * s.tape === q.len[2] * 100, t.text);
    if (/phải tính trên/.test(t.text)) pulls++;
    return t.text;
  };
  rounds((job, n, q) => {
    look(start(job, n, ""));
    for (const c of choices(job, n)) look(start(job, n, c.id));
    const s = start(job, n);
    if (job === "skill") for (let a = q.a.all; a <= 100; a += q.a.d) for (let b = q.b.all; b <= 100; b += q.b.d) {
      if (a === 100 && b === 100) continue;
      s.left = a; s.right = b;
      const m = look(s).match(/cứ (\d+) bông thì đẹp (\d+), nên (\d+) bông thì đẹp (\d+)/);
      if (m) assert.equal(m[2] * m[3], m[1] * m[4]);
      const full = story(s).text.match(/^(\S+) đủ 100 bông rồi/);
      if (full) assert.equal(full[1] === "Nhện" ? a : b, 100);
    }
    if (job === "same") for (let b = PULL.min; b <= PULL.max; b++) {
      if (b === q.goal) continue;
      s.right = b;
      const t = look(s), aim = q.k * percentOf(q.a.whole, q.a.p);
      if (/còn ngắn hơn/.test(t)) assert.ok(percentOf(b, q.b.p) < aim);
      if (/còn dài hơn/.test(t)) assert.ok(percentOf(b, q.b.p) > aim);
    }
    if (job === "order") for (let tape = 5; tape <= q.axis; tape++) for (let part = 0; part <= q.whole; part++) {
      if (q.kind === "percent" && part !== q.part) continue;
      Object.assign(s, { tape, part });
      if (met(s)) continue;
      const t = look(s);
      if (/chưa tới/.test(t)) assert.ok(part * 100 < q.p * q.whole);
      if (/quá/.test(t)) assert.ok(part * 100 > q.p * q.whole);
      if (/Đúng vạch/.test(t)) assert.ok(part * 100 === q.p * tape && tape !== q.whole);
    }
    if (job === "roll") for (let tape = 5; tape <= 100; tape++) {
      if (tape === q.whole) continue;
      s.tape = tape;
      const t = look(s), now = percentOf(tape, q.p);
      if (/ngắn hơn/.test(t)) assert.ok(now < q.part);
      if (/dài hơn/.test(t)) assert.ok(now > q.part);
    }
    if (job === "wash") for (const stage of [0, 1]) for (let whole = 5; whole <= q.axis; whole++) for (const tape of stage ? [5, q.len[0], q.len[1], q.axis, 33] : [q.base]) {
      if (whole === q.len[stage + 1]) continue;
      Object.assign(s, { stage, whole, tape });
      const t = look(s);
      const m = t.match(/Em vừa (thêm|bớt) (\d+) m, là (\d+)% của (\d+) m lúc đầu/);
      if (m) assert.deepEqual([m[1] === "thêm" ? +m[2] : -m[2], m[2] * 100, +m[4]], [whole - q.len[1], m[3] * m[4], q.base]);
      const b = t.match(/Lụa đang dài bằng (?:khoảng )?([\d.,]+)% lúc đầu/);
      if (b) assert.ok(Math.abs(num(b[1]) - (whole / q.base) * 100) <= 0.005 + 1e-9);
      if (/^Đó là bằng/.test(t)) assert.equal(whole * 100, Math.abs(q.change[0]) * q.base);
    }
  });
  assert.ok(claims > 20000, `${claims} claims checked`);
  assert.ok(pulls > 0);
});

test("the end of job 5 and job 6 is told with the right words", () => {
  for (let n = 1; n <= ROUNDS; n++) {
    const w = start("wash", n);
    play(w);
    const { len, change } = puzzle("wash", n), t = story(w).text;
    const m = t.match(/Lần đầu (thêm|bớt) (\d+) m \((\d+)% của (\d+) m\)\. Lần sau (thêm|bớt) (\d+) m \((\d+)% của (\d+) m\)\. (Còn|Thành) (\d+) m, (ngắn hơn|đúng bằng|dài hơn) lúc đầu/);
    assert.ok(m, t);
    near(+m[2], percentOf(+m[4], +m[3]));
    near(+m[6], percentOf(+m[8], +m[7]));
    assert.deepEqual([+m[4], +m[8], +m[10]], len);
    assert.equal(m[1] === "thêm", change[0] > 0);
    assert.equal(m[11], len[2] < len[0] ? "ngắn hơn" : len[2] > len[0] ? "dài hơn" : "đúng bằng");
    assert.equal(w.tape, len[0]); // back on the first length, to read "96 %"
    for (const order of [[0, 1], [1, 0]]) {
      const s = start("sale", n);
      const { off } = puzzle("sale", n);
      assert.equal(useCoupon(s, order[0]), "used");
      const a = story(s).text.match(/Phiếu (\d+)% cắt đi ([\d.]+) đồng\. Bây giờ ([\d.]+) đồng mới là 100%\. Dán tiếp phiếu (\d+)%/);
      assert.deepEqual([+a[1], +a[4]], [off[order[0]], off[order[1]]]);
      assert.equal(num(a[2]) + num(a[3]), puzzle("sale", n).price);
      assert.equal(useCoupon(s, order[1]), "solved");
      const b = story(s).text.match(/Phiếu (\d+)% chỉ tính trên ([\d.]+) đồng\. Còn ([\d.]+) đồng, là (\d+)% giá đầu: giảm (\d+)%/);
      assert.equal(+b[4] + +b[5], 100);
      near(num(b[3]), percentOf(puzzle("sale", n).price, +b[4]));
      near(num(b[3]), decrease(num(b[2]), +b[1]));
    }
  }
});

// ---------- free play ----------
test("free play: the number that stays really stays, the other follows exactly", () => {
  const s = openRound(initialState(), "free");
  assert.deepEqual([freeFacts(s).part, reading(s)], [20, "20 m là 25% của 80 m"]);
  assert.deepEqual(mathOf(s).lines, ["25% = 25/100 = 1/4 = 0,25"]);
  for (let w = 5; w <= 100; w++) {
    drag(s, "whole", w);
    assert.equal(s.percent, 25);
    near(freeFacts(s).part, w / 4);
    truth(reading(s)); truth(story(s).text); truth(mathOf(s).rule);
  }
  drag(s, "whole", 80);
  setKeep(s, "amount");
  assert.equal(freeFacts(s).part, 20);
  drag(s, "whole", 50);
  assert.equal(reading(s), "20 m là 40% của 50 m");
  drag(s, "whole", 7); // the part cannot be longer than the whole
  assert.deepEqual([s.whole, reading(s)], [20, "20 m là 100% của 20 m"]);
  drag(s, "whole", 60);
  assert.equal(reading(s), "20 m là khoảng 33,33% của 60 m");
  assert.deepEqual(mathOf(s).lines, ["1/3 ≈ 33,33%"]);
  drag(s, "part", 0);
  assert.deepEqual(mathOf(s).lines, ["0% = 0"]);
  s.thing = "money";
  drag(s, "part", 15);
  assert.equal(reading(s), "150.000 đồng là 25% của 600.000 đồng");
  assert.equal(freeFacts(s).whole, 60 * MONEY_STEP);
  assert.equal(setKeep(s, "nonsense"), false);
  assert.equal(settle(s), "");
  for (const keep of KEEPS) for (const thing of THINGS) for (let whole = 5; whole <= 100; whole += 1) for (let x = 0; x <= 100; x += 3) {
    const t = { ...s, keep, thing, whole, part: Math.min(x, whole), percent: x };
    truth(reading(t)); truth(story(t).text); truth(mathOf(t).rule);
    near(freeFacts(t).part * 100, Math.round(freeFacts(t).part * 100)); // whole centimetres, whole đồng
    for (const v of board(t)) assert.ok(!/undefined|NaN/.test(v));
  }
});

// ---------- the state ----------
test("the initial state is a question waiting for a guess", () => {
  const s = initialState();
  assert.deepEqual([s.job, s.round, s.guess, s.solved, s.done], ["skill", 1, "none", false, 0]);
  assert.deepEqual(sanitize(copy(s)), s);
  assert.match(story(s).text, /24 bông.*18 bông.*50 bông.*30 bông.*Ai khéo tay hơn\?/);
  assert.deepEqual(board(s), ["?", "?", "?", "?"]); // nothing given away
  assert.equal(mathOf(s), null);
  assert.deepEqual(openRound(initialState(), "nonsense", -4).job, "skill");
  assert.equal(openRound(initialState(), "order", 1e9).round, ROUNDS);
});

test("a reachable state survives being saved, at every moment of random play", () => {
  const rnd = seeded(5);
  for (let i = 0; i < 1500; i++) {
    const job = JOBS[int(rnd, 0, 6)], n = int(rnd, 1, ROUNDS);
    const s = openRound(Object.assign(initialState(), { done: int(rnd, 0, 63), dye: DYES[int(rnd, 0, 3)], motif: MOTIFS[int(rnd, 0, 3)] }), job, n);
    if (job !== "free") makeGuess(s, choices(job, n)[int(rnd, 0, 2)].id);
    for (let k = 0; k < 8; k++) {
      const on = handles(s);
      if (job === "sale") useCoupon(s, int(rnd, 0, 1));
      else if (job === "free" && rnd() < 0.2) setKeep(s, KEEPS[int(rnd, 0, 1)]);
      else if (on.length) {
        const h = on[int(rnd, 0, on.length - 1)], r = range(s, h);
        drag(s, h, rnd() < 0.4 && r.stops.length ? r.stops[int(rnd, 0, r.stops.length - 1)] : r.min + rnd() * (r.max - r.min));
      }
      const done = s.done;
      const outcome = settle(s);
      if (outcome === "solved") assert.equal(s.done, done | (1 << JOBS.indexOf(job)));
      if (s.solved && job !== "free") assert.ok(met({ ...s, tape: job === "wash" ? s.tape : s.tape }));
      truth(story(s).text);
      truth(reading(s));
      assert.deepEqual(sanitize(copy(s)), s, `${job} ${n}`);
    }
  }
});

test("a state saved while a handle was still held over the answer is asked again, not given away", () => {
  const s = start("roll", 1);
  drag(s, "tape", 40); // not let go
  const back = sanitize(copy(s));
  assert.deepEqual([back.solved, back.tape, back.guess, back.done], [false, 20, "right", 0]);
});

test("forged state cannot crash the sim or lie about an answer", () => {
  const rnd = seeded(77);
  const junk = [null, undefined, NaN, Infinity, -Infinity, -5, 0, 1, 2, 1e9, 3.7, 33, 100, "", "x", "right", "a", "sum", "shorter", "none", true, false, {}, [], [1, 2], "__proto__", "constructor", "order", "free", "sale", "amount", "money"];
  const keys = [...Object.keys(initialState()), "__proto__", "extra", "_v", "_right"];
  const base = Object.keys(initialState()).sort();
  for (let i = 0; i < 4000; i++) {
    const bad = {};
    for (const key of keys) if (rnd() < 0.7) bad[key] = junk[int(rnd, 0, junk.length - 1)];
    if (rnd() < 0.8) bad.job = JOBS[int(rnd, 0, 6)];
    if (rnd() < 0.6 && GUIDED.includes(bad.job)) { bad.round = int(rnd, 1, ROUNDS); const c = choices(bad.job, bad.round); bad.guess = c[int(rnd, 0, c.length - 1)].id; }
    const s = sanitize(bad);
    assert.deepEqual(Object.keys(s).sort(), base);
    assert.ok(JOBS.includes(s.job) && s.round >= 1 && s.round <= ROUNDS && Number.isInteger(s.done) && s.done >= 0 && s.done <= 63);
    assert.ok(DYES.includes(s.dye) && MOTIFS.includes(s.motif) && KEEPS.includes(s.keep) && THINGS.includes(s.thing));
    for (const key of ["left", "right", "tape", "whole", "part", "percent", "stage", "used", "first"]) assert.ok(Number.isInteger(s[key]) && s[key] >= 0 && s[key] <= 200, `${key} ${s[key]}`);
    if (s.solved) { assert.notEqual(s.guess, "none"); assert.ok(met(s)); } else if (s.job !== "free") assert.equal(met(s), false);
    truth(story(s).text);
    truth(reading(s));
    choiceOf(s); board(s); mathOf(s);
    assert.deepEqual(sanitize(copy(s)), s);
  }
  for (const v of [null, undefined, 5, "x", []]) assert.deepEqual(sanitize(v), initialState());
  // a state of the first version of this sim: unknown keys are dropped, nothing breaks
  assert.equal(sanitize({ type: "change", whole: 80, percent: 25, part: 20, change: "updown" }).job, "skill");
});
