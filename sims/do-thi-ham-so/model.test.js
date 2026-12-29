import test from "node:test";
import assert from "node:assert/strict";
import {
  RANGE, initialState, linear, quadratic, analyze, evaluate, L, Q, BASE, fromVertex, monotonic, common, num, precise, val, eq, pt, formula, vertexForm, plug,
  JOBS, NEED, GAME, SKIES, LIGHTS, roundOf, target, targetText, mainFn, beam, refFn, ghost, options, optionText, picked, isRight, heightOk, allRight, allPlaced, canPlace, isGiven, heights, place, check, plotHint,
  canGuess, answer, fly, putLantern, again, vertexWhy, canSteer, knobs, knobValue, setKnob, tilt, setVertex, bend, ringGaps, met, settle, starGraph, starList, newStars, setKind,
  startRound, next, wonCount, jobDone, allDone, book, steerHint, describe, describeSquare, words, tone, sanitize,
} from "./model.js";

const near = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) < eps, `${x} ≠ ${y}`);
const coefficients = [];
for (let v = -RANGE; v <= RANGE; v += 0.5) coefficients.push(v);

test("quadratic roots match the formula in all three Δ cases", () => {
  // Δ > 0
  let r = quadratic(1, -2, -3);
  assert.equal(r.delta, 16);
  assert.deepEqual(r.roots, [-1, 3]);
  // Δ = 0
  r = quadratic(1, -4, 4);
  assert.equal(r.delta, 0);
  assert.deepEqual(r.roots, [2]);
  // Δ < 0
  r = quadratic(1, 0, 1);
  assert.equal(r.delta, -4);
  assert.deepEqual(r.roots, []);
  // negative a keeps the roots in ascending order
  assert.deepEqual(quadratic(-1, 0, 4).roots, [-2, 2]);

  for (const a of coefficients)
    for (const b of coefficients)
      for (const c of coefficients) {
        if (a === 0) continue;
        const q = quadratic(a, b, c);
        const delta = b * b - 4 * a * c;
        assert.equal(q.delta, delta);
        assert.equal(q.roots.length, delta > 0 ? 2 : delta === 0 ? 1 : 0);
        const expected = delta < 0 ? [] : delta === 0 ? [-b / (2 * a)] : [(-b - Math.sqrt(delta)) / (2 * a), (-b + Math.sqrt(delta)) / (2 * a)].sort((p, q) => p - q);
        q.roots.forEach((x, i) => {
          near(x, expected[i]);
          near(evaluate({ kind: "quadratic", a, b, c }, x), 0, 1e-9);
        });
      }
});

test("vertex is (−b/2a, −Δ/4a) and lies on the curve", () => {
  assert.deepEqual(quadratic(1, -2, -3).vertex, { x: 1, y: -4 });
  assert.deepEqual(quadratic(-2, 4, 1).vertex, { x: 1, y: 3 });
  for (const a of coefficients)
    for (const b of coefficients)
      for (const c of coefficients) {
        if (a === 0) continue;
        const { vertex, delta } = quadratic(a, b, c);
        near(vertex.x, -b / (2 * a));
        near(vertex.y, -delta / (4 * a));
        near(evaluate({ kind: "quadratic", a, b, c }, vertex.x), vertex.y);
        // symmetric about x = vertex.x
        near(evaluate({ kind: "quadratic", a, b, c }, vertex.x - 1.5), evaluate({ kind: "quadratic", a, b, c }, vertex.x + 1.5));
      }
});

test("linear root is −b/a; none when a = 0 and b ≠ 0", () => {
  assert.deepEqual(linear(2, -3).roots, [1.5]);
  assert.deepEqual(linear(-0.5, 2).roots, [4]);
  assert.ok(Object.is(linear(2, 0).roots[0], 0), "root is 0, not −0");
  const flat = linear(0, 3);
  assert.deepEqual(flat.roots, []);
  assert.equal(flat.allReal, false);
  assert.equal(flat.type, "constant");
  // y = 0: every x is a root
  assert.equal(linear(0, 0).allReal, true);
  assert.equal(linear(2, -3).yIntercept, -3);
});

test("a = 0 in the quadratic degrades cleanly to a line", () => {
  const r = quadratic(0, 2, -4);
  assert.equal(r.type, "linear");
  assert.equal(r.degenerate, true);
  assert.deepEqual(r.roots, [2]);
  assert.equal(r.slope, 2);
  assert.equal(r.yIntercept, -4);
  assert.equal(r.vertex, null);
  assert.equal(r.delta, null);
  for (const v of Object.values(r)) assert.ok(!Number.isNaN(v) && v !== Infinity && v !== -Infinity);
  // a = b = 0: constant
  assert.deepEqual(quadratic(0, 0, 3).roots, []);
  assert.equal(quadratic(0, 0, 3).type, "constant");
  assert.equal(quadratic(0, 0, 0).allReal, true);
  assert.equal(evaluate({ kind: "quadratic", a: 0, b: 2, c: -4 }, 3), 2);
});

test("analyze follows the selected kind", () => {
  const s = initialState();
  assert.equal(analyze(s).type, "quadratic");
  assert.equal(analyze(s).yIntercept, s.c);
  const line = analyze({ ...s, kind: "linear" }); // y = x − 2, c ignored
  assert.deepEqual(line.roots, [2]);
  assert.equal(line.yIntercept, -2);
  assert.equal(evaluate({ ...s, kind: "linear" }, 5), 3);
});

// ---------- text ----------
const sq = v => v * v;
/** Read a printed formula back and evaluate it, so that the words are compared with the model. */
const readBack = (text, x) => {
  const js = text.replace(/^y = /, "").replaceAll("−", "-").replaceAll(",", ".").replaceAll("·", "*").replace(/\(x ([+-]) ([\d.]+)\)²/g, "sq(x$1$2)").replace(/x²/g, "sq(x)").replace(/\((-?[\d.]+)\)²/g, "sq($1)").replace(/([\d.]+)²/g, "sq($1)").replace(/([\d.])(?=x|sq)/g, "$1*");
  return Function("x", "sq", `return ${js}`)(x, sq);
};
const cleanText = t => {
  assert.doesNotMatch(t, /(^|[^\d,])1x/, t);
  assert.doesNotMatch(t, /(^|[^\d,])0x/, t);
  assert.doesNotMatch(t, /[+−] [+−]/, t);
  assert.doesNotMatch(t, /-/, `ASCII minus in ${t}`);
  assert.doesNotMatch(t, /\d\.\d/, `decimal point in ${t}`);
  assert.doesNotMatch(t, /NaN|undefined|null|−0(?![,\d])/, t);
};
const xs = [-3, -1, 0, 0.5, 2, 4];

test("printed formulas are clean and say exactly what the function does", () => {
  for (const a of coefficients)
    for (const b of coefficients) {
      const line = formula(L(a, b));
      cleanText(line);
      for (const x of xs) near(readBack(line, x), evaluate(L(a, b), x));
      for (const c of coefficients) {
        const t = formula(Q(a, b, c));
        cleanText(t);
        for (const x of xs) near(readBack(t, x), evaluate(Q(a, b, c), x));
      }
    }
  for (const a of [-2, -1, -0.5, 0.5, 1, 2])
    for (let h = -5; h <= 5; h++)
      for (let k = -4; k <= 4; k++) {
        const t = vertexForm(a, h, k), fn = fromVertex(a, h, k);
        cleanText(t);
        for (const x of xs) { near(readBack(t, x), evaluate(fn, x)); near(evaluate(fn, x), a * (x - h) ** 2 + k); }
        const { vertex } = analyze(fn);
        near(vertex.x, h);
        near(vertex.y, k);
      }
  assert.equal(formula(L(1, -3)), "y = x − 3");
  assert.equal(formula(L(0, 0)), "y = 0");
  assert.equal(formula(Q(-1, 1, 0)), "y = −x² + x");
  assert.equal(vertexForm(1, 3, 0), "y = (x − 3)²");
  assert.equal(vertexForm(-1, -2, 3), "y = −(x + 2)² + 3");
});

test("putting x into the rule prints a calculation that gives f(x)", () => {
  for (const job of JOBS)
    for (const r of GAME[job]) {
      if (!r.fn || r.fn.b * r.fn.a && r.fn.kind === "quadratic") continue;
      for (const x of [-3, -2, -1, 0, 1, 2, 3]) near(readBack(plug(r.fn, x), x), evaluate(r.fn, x));
    }
  assert.equal(plug(L(2, -1), -1), "2 · (−1) − 1");
  assert.equal(plug(BASE, -2), "(−2)²");
});

test("'=' stands only before exact numbers, '≈' before rounded ones", () => {
  assert.equal(eq(1.5), "= 1,5");
  assert.equal(eq(-1 / 6), "= −1/6");
  assert.equal(eq(Math.SQRT2), "≈ 1,41");
  assert.equal(pt(2, -3, "I"), "I(2; −3)");
  assert.equal(pt(Math.SQRT2, 0), "≈ (1,41; 0)");
  assert.equal(pt(-0, 0), "(0; 0)");
  assert.equal(num(100), "100");
  assert.equal(num(-0.0001), "0");
  const back = t => { const [p, q] = t.replaceAll("−", "-").replace(",", ".").split("/").map(Number); return q ? p / q : p; };
  // vertex and axis of every free parabola come out exact; roots only when they are rational
  for (let a = -3; a <= 3; a += 0.5)
    for (let b = -6; b <= 6; b += 0.5)
      for (let c = -6; c <= 6; c += 0.5) {
        if (!a) continue;
        const { vertex, roots } = quadratic(a, b, c);
        for (const v of [vertex.x, vertex.y]) { assert.notEqual(precise(v), null, `${v}`); near(back(precise(v)), v); }
        for (const v of roots) if (precise(v) !== null) near(back(precise(v)), v, 1e-7); else assert.match(eq(v), /^≈/);
      }
});

test("where a parabola rises and falls", () => {
  assert.deepEqual(monotonic(Q(1, 2, -3)), { down: "(−∞; −1)", up: "(−1; +∞)" });
  assert.deepEqual(monotonic(Q(-1, 2, 3)), { up: "(−∞; 1)", down: "(1; +∞)" });
  assert.equal(monotonic(Q(0, 2, 1)), null);
  assert.equal(monotonic(L(2, 1)), null);
  for (const a of [-2, -0.5, 1, 3])
    for (const b of coefficients) {
      const fn = Q(a, b, 1), v = analyze(fn).vertex.x;
      assert.equal(evaluate(fn, v + 2) > evaluate(fn, v + 1), a > 0);
      assert.equal(evaluate(fn, v - 1) > evaluate(fn, v - 2), a < 0);
    }
});

test("one true sentence about every graph, and a = 0 is never called a parabola or a first-degree function", () => {
  for (const a of coefficients)
    for (const b of coefficients) {
      const t = describe(L(a, b));
      cleanText(t);
      assert.equal(/đồng biến/.test(t), a > 0);
      assert.equal(/nghịch biến/.test(t), a < 0);
      assert.equal(/không phải hàm số bậc nhất/.test(t), a === 0);
      if (a === 0) assert.equal(/trùng với trục Ox/.test(t), b === 0);
      for (const c of coefficients) {
        const q = describe(Q(a, b, c));
        cleanText(q);
        assert.equal(/không phải hàm số bậc hai/.test(q), a === 0);
        if (a === 0) { assert.doesNotMatch(q.replace("không phải parabol", ""), /parabol|bề lõm|đỉnh/i); assert.equal(/nằm ngang/.test(q), b === 0); continue; }
        assert.equal(/quay lên/.test(q), a > 0);
        assert.equal(/hẹp hơn/.test(q), Math.abs(a) > 1);
        assert.equal(/rộng hơn/.test(q), Math.abs(a) < 1);
      }
    }
  for (let a = -3; a <= 3; a += 0.5) { const t = describeSquare(a); cleanText(t); assert.equal(/phía trên/.test(t), a > 0); assert.equal(/phía dưới/.test(t), a < 0); assert.equal(/không phải parabol/.test(t), a === 0); }
});

// ---------- the rounds ----------
const rounds = JOBS.filter(j => j !== "free").flatMap(job => GAME[job].map((r, n) => ({ job, n, r })));
const at = (job, n, vary = 0) => startRound(initialState(), job, n, vary);
const solvePlot = s => { roundOf(s).cols.forEach((x, i) => place(s, i, evaluate(roundOf(s).fn, x))); return check(s); };
const rightOne = s => options(s).findIndex(o => o.ok);

test("every question has one right answer, different wordings, and it is not always in the same place", () => {
  const places = new Set();
  for (const { job, n, r } of rounds) {
    if (!r.options) continue;
    assert.equal(r.options.filter(o => o.ok).length, 1, `${job} ${n}`);
    assert.equal(new Set(r.options.map(optionText)).size, r.options.length);
    places.add(r.options.findIndex(o => o.ok));
    for (const o of r.options) { cleanText(optionText(o)); cleanText(o.why); assert.ok(o.why.length < 175, `${job} ${n}: ${o.why.length}`); }
    assert.ok([8, 9, 10].includes(r.grade));
  }
  assert.ok(places.size >= 3);
  assert.equal(NEED.length, JOBS.length - 1);
  NEED.forEach((need, i) => assert.ok(need <= GAME[JOBS[i]].length));
});

test("wrong answers are wrong on the picture, right ones fit it", () => {
  for (const o of GAME.points[1].options) assert.equal(evaluate(GAME.points[1].fn, o.at[0]) === o.at[1], !!o.ok, o.text);
  for (const o of GAME.points[1].options) assert.equal(pt(...o.at, o.name), o.text);
  for (const n of [0, 1, 2]) {
    const { fn, options: list, view } = GAME.read[n];
    for (const o of list) {
      const apart = Math.max(...[-3, -2, -1, 0, 1, 2, 3].filter(x => evaluate(fn, x) >= view[0] && evaluate(fn, x) <= view[1]).map(x => Math.abs(evaluate(fn, x) - evaluate(o.fn, x))));
      if (o.ok) near(apart, 0); else assert.ok(apart >= 1, `${optionText(o)} looks the same`);
      if (o.text) for (const x of xs) near(readBack(o.text, x), evaluate(o.fn, x));
    }
  }
  const m = GAME.read[3];
  for (const o of m.options) {
    const [a, b] = o.span.map(v => Math.min(9, Math.max(-9, v)));
    let up = true;
    for (let x = a; x < b - 0.01; x += 0.25) if (evaluate(m.fn, x + 0.25) <= evaluate(m.fn, x)) up = false;
    assert.equal(up, !!o.ok, o.text);
  }
  assert.equal(monotonic(m.fn).up, m.options.find(o => o.ok).text);
});

test("the dashed guess is the graph its wording describes", () => {
  const [r0, r1, r2] = GAME.rings;
  const start = L(...r0.start);
  for (const x of xs) near(evaluate(r0.options[0].ghost, x), evaluate(start, x - 2)); // moved right by 2
  assert.ok(r0.options[1].ghost.a > start.a && r0.options[1].ghost.b === start.b); // steeper
  for (const x of xs) near(evaluate(L(...r0.demo), x), evaluate(start, x) + 2); // the truth: up by 2
  const sign = { "a > 0": 1, "a = 0": 0, "a < 0": -1 };
  for (const o of r1.options) { assert.equal(Math.sign(o.ghost.a), sign[o.text]); near(evaluate(o.ghost, 0), 3); }
  for (const o of r2.options) { assert.equal(`b = ${num(o.ghost.b)}`, o.text); if (!o.ok) near(evaluate(o.ghost, -2), 3); }
  const width = { "Lớn hơn 1": a => a > 1, "Giữa 0 và 1": a => a > 0 && a < 1, "Số âm": a => a < 0 };
  for (const o of GAME.narrow[0].options) assert.ok(width[o.text](o.ghost.a), o.text);
  assert.deepEqual(GAME.narrow[2].options.find(o => o.ok).dot, [-2, -2]);
});

test("job 1: heights are checked, examples stay, the graph appears only after the guess", () => {
  const s = at("points", 0);
  assert.equal(isGiven(s, 1), true);
  assert.equal(place(s, 1, 3), false);
  assert.equal(check(s), null, "nothing to check while a drone is on the barge");
  place(s, 0, 1);
  place(s, 3, 3);
  assert.deepEqual(check(s), { right: 3, total: 4 });
  assert.equal(canGuess(s), false);
  assert.match(words(s)[1], /giữ dấu âm/);
  assert.equal(mainFn(s), null);
  place(s, 0, -3);
  assert.deepEqual(check(s), { right: 4, total: 4 });
  assert.equal(canPlace(s), false);
  assert.equal(mainFn(s), null, "still hidden");
  assert.equal(answer(s, 0), true);
  assert.equal(s.solved, false);
  assert.deepEqual(mainFn(s), L(2, -1));
  const t = at("points", 0);
  solvePlot(t);
  answer(t, 1);
  assert.equal(t.solved, true);
  // every height a learner can choose, in every column, gets a hint that never prints the result
  for (const n of [0, 2]) {
    const q = at("points", n), r = roundOf(q);
    const [lo, hi] = heights(q);
    for (const x of r.cols) {
      assert.ok(evaluate(r.fn, x) >= lo && evaluate(r.fn, x) <= hi, "the right height can be reached");
      for (let y = lo; y <= hi; y++) if (y !== evaluate(r.fn, x)) { const h = plotHint(r.fn, x, y); cleanText(h); assert.ok(h.includes(plug(r.fn, x))); assert.ok(!h.includes(`= ${num(evaluate(r.fn, x))}.`)); }
    }
  }
  assert.match(plotHint(BASE, -2, -4), /số dương/);
  assert.match(plotHint(BASE, 1, 2), /không phải 2 · x/);
  assert.ok(evaluate(BASE, 1.5) < (evaluate(BASE, 1) + evaluate(BASE, 2)) / 2, "1,5² = 2,25 is under the chord at 2,5");
});

test("steering rounds: no win without a guess, a win exactly when the task is met, and it is within reach", () => {
  for (const { job, n, r } of rounds) {
    if (r.type !== "steer") continue;
    const s = at(job, n);
    assert.equal(canSteer(s), false);
    assert.equal(setKnob(s, r.grips[0], 1), false, "locked before the guess");
    assert.equal(settle(s), false);
    answer(s, rightOne(s));
    assert.equal(settle(s), false, `${job} ${n}: the demonstration must not solve it`);
    let wins = 0;
    const ks = knobs(s);
    const walk = (i, t) => {
      if (i === ks.length) {
        const u = structuredClone(t);
        const won = settle(u);
        const want = r.rings ? r.rings.every(([x, y]) => Math.abs(evaluate(mainFn(u), x) - y) < 1e-9) : common(BASE, beam(u)).length === r.want;
        assert.equal(won, want);
        wins += won;
        const [title, body] = words(u);
        cleanText(title); cleanText(body);
        assert.equal(tone(u) === "right", won);
        return;
      }
      for (let v = ks[i].min; v <= ks[i].max; v += 0.5) { setKnob(t, ks[i].key, v); near(t[ks[i].key], v); walk(i + 1, t); }
    };
    walk(0, structuredClone(s));
    assert.ok(r.rings ? wins === 1 : wins >= 1, `${job} ${n}: ${wins} solutions`);
  }
});

test("hints while steering are true for every position of the graph", () => {
  for (const n of [0, 1, 2]) {
    const s = at("rings", n);
    answer(s, rightOne(s));
    for (let a = -3; a <= 3; a += 0.5)
      for (let b = -4; b <= 4; b += 0.5) {
        setKnob(s, "a", a); setKnob(s, "b", b);
        const t = steerHint(s), [p, q] = ringGaps(s);
        cleanText(t);
        for (const [name, v] of [["P", p], ["Q", q]]) {
          const say = t.match(new RegExp(`(cao|thấp) hơn ${name} ([\\d,]+) ô`));
          if (say) { assert.equal(say[1] === "cao", v > 0, t); near(Number(say[2].replace(",", ".")), Math.abs(v)); assert.notEqual(v, 0); } else assert.equal(v, 0, t);
          assert.equal(new RegExp(`Qua ${name} rồi`).test(t), v === 0 && !met(s), t);
        }
        if (/chỉ cần đổi b/.test(t)) { const u = structuredClone(s); u.b -= p; assert.ok(met(u)); }
      }
  }
  for (const n of [0, 1, 2]) {
    const s = at("narrow", n);
    answer(s, rightOne(s));
    const want = roundOf(s).rings[0][1] / roundOf(s).rings[0][0] ** 2;
    for (let a = -3; a <= 3; a += 0.5) {
      setKnob(s, "a", a);
      const t = steerHint(s);
      cleanText(t);
      assert.equal(/hẹp quá/.test(t), a * want > 0 && Math.abs(a) > Math.abs(want), t);
      assert.equal(/rộng quá/.test(t), a * want > 0 && Math.abs(a) < Math.abs(want), t);
    }
  }
});

test("job 4: the vertex, and what a missed lantern is told", () => {
  for (const [n, r] of GAME.vertex.entries())
    r.versions.forEach(([a, h, k], v) => {
      const s = at("vertex", n, v), t = target(s);
      assert.deepEqual([t.a, t.h, t.k], [a, h, k]);
      near(-t.b / (2 * a), h);
      near(-(t.b ** 2 - 4 * a * t.c) / (4 * a), k);
      for (const x of xs) near(readBack(targetText(s), x), evaluate(t, x));
      assert.ok(h || k, "the start position of the lantern is never the answer");
      assert.ok(Math.abs(h) <= 5 && Math.abs(k) <= 4, "the lantern can get there");
      assert.equal(mainFn(s), null);
      for (let x = -5; x <= 5; x++)
        for (let y = -4; y <= 4; y++) {
          const q = at("vertex", n, v);
          putLantern(q, x, y);
          assert.equal(words(q)[0].includes(`(${num(h)}; ${num(k)})`), false);
          const got = fly(q), hit = x === h && y === k;
          assert.equal(got.ok, hit);
          assert.equal(q.solved, hit);
          assert.equal(q.tries, hit ? 0 : 1);
          assert.equal(fly(q), null, "it flies once");
          const w = vertexWhy(q);
          cleanText(w);
          assert.ok(w.length < 175, w);
          assert.ok(w.includes(`x = ${num(h)}`) || w.includes(`x = −b/2a = ${num(h)}`), w);
          if (!hit) assert.ok(w.includes(`y = ${num(k)}`) || x !== h, w);
          if (/đúng rồi/.test(w)) assert.equal(x, h, w);
          if (/Ngược hướng/.test(w)) assert.ok(x === -h && y === k);
          if (/đổi chỗ/.test(w)) assert.ok(x === k && y === h);
          if (/Quên dấu trừ/.test(w)) near(x, t.b / (2 * a));
          if (/không phải a/.test(w)) near(x, -t.b / a);
          if (/sang phải/.test(w) && r.shape === "bracket") assert.ok(h > 0 || /không phải sang phải/.test(w), w);
        }
    });
  const s = at("vertex", 0);
  putLantern(s, -3, 0);
  fly(s);
  assert.equal(again(s), true);
  assert.notEqual(target(s).h, 3, "a second try has new numbers");
  assert.equal(s.tries, 1);
});

test("dragging the vertex or bending keeps the formula exact", () => {
  const s = at("free", 0);
  for (const a of [-3, -1, -0.5, 0.5, 1, 2.5])
    for (let h = -6; h <= 6; h++)
      for (let k = -5; k <= 5; k++) {
        setKnob(s, "a", a);
        setVertex(s, h, k);
        const { vertex } = analyze(s);
        assert.ok(Number.isInteger(Math.round(vertex.x * 1e9) / 1e9));
        near(vertex.y, Math.max(-4, Math.min(4, k)), 1e-7);
        assert.ok(Math.abs(s.b) <= 20 && Math.abs(s.c) <= 40);
        if (Math.abs(a) <= 1 && Math.abs(h) <= 5) near(vertex.x, h);
        const v = analyze(s).vertex;
        if (bend(s, -a)) { near(analyze(s).vertex.x, v.x); near(analyze(s).vertex.y, v.y); assert.equal(s.a, -a); }
      }
  setKnob(s, "a", 0);
  assert.equal(setVertex(s, 1, 1), false, "a line has no vertex");
  assert.equal(formula(mainFn(s)).includes("x²"), false);
  // tilting the line keeps (0; b)
  const t = at("rings", 1);
  answer(t, 0);
  setKnob(t, "b", 3);
  tilt(t, 1.34, 0.32);
  assert.deepEqual([t.a, t.b], [-2, 3]);
  tilt(t, 0, 100);
  assert.equal(t.a, 3);
});

test("a line and y = x²: common points", () => {
  assert.deepEqual(common(BASE, L(1, 2)), [{ x: -1, y: 1 }, { x: 2, y: 4 }]);
  assert.deepEqual(common(BASE, L(2, -1)), [{ x: 1, y: 1 }]);
  assert.deepEqual(common(BASE, L(1, -0.5)), []);
  for (const a of coefficients)
    for (const b of coefficients) {
      const list = common(BASE, L(a, b)), d = a * a + 4 * b;
      assert.equal(list.length, d > 0 ? 2 : d === 0 ? 1 : 0);
      for (const p of list) { near(p.x * p.x, p.y, 1e-7); near(a * p.x + b, p.y, 1e-7); }
    }
  // every common point stays on the stage while the learner lowers the beam
  for (const r of GAME.meet) for (let b = r.range[0]; b <= r.range[1]; b += 0.5) for (const p of common(BASE, L(r.start[0], b))) assert.ok(p.y <= r.view[1], `b = ${b}`);
});

test("star challenges can always be solved, and only by one function", () => {
  for (const kind of ["linear", "quadratic"]) {
    const s = at("free", 0);
    setKind(s, kind);
    for (let i = 0; i < 400; i++) {
      assert.equal(newStars(s), true);
      const { fn } = starGraph(s.stars, kind), list = starList(s);
      assert.equal(list.length, kind === "linear" ? 2 : 3);
      assert.equal(new Set(list.map(q => q.x)).size, list.length);
      assert.equal(s.starsDone, false);
      settle(s);
      assert.equal(s.starsDone, false, "never solved at the start");
      for (const q of list) assert.ok(Math.abs(q.x) <= 4 && Math.abs(q.y) <= 4.5);
      for (const k of knobs(s)) setKnob(s, k.key, fn[k.key]);
      settle(s);
      assert.equal(s.starsDone, true, `${kind} ${s.stars}`);
      cleanText(words(s)[1]);
    }
  }
});

test("nothing gives the answer away before the guess", () => {
  for (const { job, n, r } of rounds) {
    const s = at(job, n);
    assert.equal(ghost(s), null);
    assert.equal(tone(s), "");
    assert.equal(isRight(s), false);
    if (["plot", "which", "vertex"].includes(r.type)) assert.equal(mainFn(s), null);
    if (r.type === "read") { const right = optionText(options(s).find(o => o.ok)); assert.ok(!words(s).join(" ").includes(right)); options(s).forEach((o, i) => { if (!o.ok) { const t = at(job, n); answer(t, i); assert.ok(!words(t).join(" ").includes(right), "a wrong try does not reveal it either"); assert.ok(ghost(t)); } }); }
    if (job === "meet" && r.hidden) assert.equal(beam(s), null);
  }
});

test("progress: each round and each job is reported once, a wrong choice is not a win", () => {
  const s = at("read", 0);
  answer(s, 0);
  assert.equal(s.solved, false);
  assert.deepEqual(book(s), { round: false, job: false });
  answer(s, 2);
  assert.deepEqual(book(s), { round: true, job: false });
  assert.deepEqual(book(s), { round: false, job: false });
  next(s);
  answer(s, 0);
  assert.deepEqual(book(s), { round: true, job: false });
  next(s);
  answer(s, 2);
  assert.deepEqual(book(s), { round: true, job: true });
  next(s);
  answer(s, 1);
  assert.deepEqual(book(s), { round: true, job: false });
  assert.equal(wonCount(s), 4);
  assert.equal(jobDone(s), true);
  assert.equal(allDone(s), false);
  startRound(s, "read", 0);
  answer(s, 2);
  assert.deepEqual(book(s), { round: false, job: false }, "winning it again is not new");
  // the whole show, start to end
  const q = initialState();
  while (q.job !== "free") {
    const r = roundOf(q);
    if (r.type === "plot") solvePlot(q);
    if (r.type === "vertex") { const t = target(q); putLantern(q, t.h, t.k); fly(q); } else answer(q, rightOne(q));
    if (r.type === "steer") { const want = { a: r.rings ? (r.rings.length > 1 && q.job === "rings" ? (r.rings[1][1] - r.rings[0][1]) / (r.rings[1][0] - r.rings[0][0]) : r.rings[0][1] / r.rings[0][0] ** 2) : 0, b: r.rings && q.job === "rings" ? undefined : -1 }; want.b ??= r.rings[0][1] - want.a * r.rings[0][0]; for (const k of r.grips) setKnob(q, k, want[k]); settle(q); }
    assert.equal(q.solved, true, `${q.job} ${q.round}`);
    assert.equal(book(q).round, true);
    next(q);
  }
  assert.equal(allDone(q), true);
  assert.deepEqual(q.won, [7, 7, 7, 7, 15, 3]);
});

// ---------- untrusted state ----------
const inspect = s => {
  for (const f of [mainFn, beam, refFn, ghost, picked, canPlace, canGuess, canSteer, allPlaced, allRight, tone, allDone, ringGaps]) f(s);
  for (const t of words(s)) cleanText(t);
  for (const v of [s.a, s.b, s.c, s.px, s.py, s.round, s.pick, s.tries]) assert.ok(Number.isFinite(v));
  for (const k of knobs(s)) { const v = knobValue(s, k.key); assert.ok(Number.isFinite(v)); if (!["h", "k"].includes(k.key)) assert.ok(v >= k.min && v <= k.max, `${k.key} = ${v}`); }
  const fn = mainFn(s);
  if (fn) { cleanText(formula(fn)); analyze(fn); }
  starList(s);
  assert.equal(s.won.length, NEED.length);
  if (s.solved) assert.ok(s.job !== "free");
};
test("forged or broken state never crashes, wins nothing and is idempotent", () => {
  for (const bad of [null, 5, "x", [], {}, { job: "hack" }, { job: "rings", round: 99, pick: 7 }, { job: "__proto__" }, { ys: "no" }, { won: [1e9, -1, "a"] }, { a: Infinity, b: NaN }]) inspect(sanitize(bad));
  assert.equal(sanitize({ job: "rings", round: 1, solved: true, pick: 0, steered: true, a: 1, b: 0 }).solved, false);
  assert.equal(sanitize({ job: "rings", round: 1, pick: 0, steered: true, a: -2, b: 3 }).solved, true);
  assert.equal(sanitize({ job: "points", round: 0, pick: 1, solved: true }).solved, false, "no drones, no win");
  assert.equal(sanitize({ job: "vertex", round: 0, px: 1, py: 1, flown: true, solved: true }).solved, false);
  assert.equal(sanitize({ job: "read", round: 0, pick: 0, solved: true }).solved, false);
  assert.deepEqual(sanitize({ won: [255, 255, 255, 255, 255, 255] }).won, [7, 7, 7, 7, 15, 3]);
  assert.equal(sanitize({ job: "free", kind: "quadratic", a: 99, b: -99, c: 1e9 }).a, 3);
});

test("fuzz: thousands of random but reachable states", () => {
  let seed = 7;
  const rand = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  const real = () => (rand(4001) - 2000) / 250;
  const junk = () => [null, true, false, "a", NaN, -1, 0, 1, 2.5, 1e12, [], {}, [1, 2, "x"]][rand(13)];
  let s = initialState();
  for (let i = 0; i < 12000; i++) {
    const acts = [
      () => place(s, rand(6), real()), () => check(s), () => { if (roundOf(s).type === "plot") solvePlot(s); }, () => answer(s, rand(5)), () => answer(s, Math.max(0, rightOne(s))), () => putLantern(s, real(), real()), () => fly(s), () => again(s),
      () => setKnob(s, "abchk"[rand(5)], real()), () => tilt(s, real(), real()), () => setVertex(s, real(), real()), () => bend(s, real()), () => settle(s), () => newStars(s), () => setKind(s, ["linear", "quadratic"][rand(2)]), () => next(s), () => startRound(s, JOBS[rand(7)], rand(4), rand(5)),
      () => { s.light = LIGHTS[rand(4)]; s.sky = SKIES[rand(3)]; s.mono = !s.mono; },
    ];
    acts[rand(acts.length)]();
    const before = [...s.won];
    book(s);
    s.won.forEach((v, j) => assert.equal(v & before[j], before[j], "progress is never lost"));
    inspect(s);
    if (i % 3 === 0) {
      const saved = JSON.parse(JSON.stringify(s)), back = sanitize(saved);
      inspect(back);
      assert.deepEqual(sanitize(JSON.parse(JSON.stringify(back))), back, "idempotent");
      for (const k of ["job", "round", "vary", "pick", "ys", "checked", "px", "py", "flown", "kind", "won", "light", "sky", "stars"]) assert.deepEqual(back[k], saved[k], k);
      if (canSteer(s) && s.steered) { const [p, q] = [mainFn(s), mainFn(back)]; for (const k of s.kind === "linear" && s.job === "free" ? ["a", "b"] : ["a", "b", "c"]) near(p[k], q[k], 1e-6); }
      const forged = { ...saved };
      for (const k of Object.keys(forged)) if (rand(4) === 0) forged[k] = junk();
      inspect(sanitize(forged));
      if (i % 90 === 0) s = back;
    }
  }
});
