import test from "node:test";
import assert from "node:assert/strict";
import {
  AB, AC, BC, TRI, initialState, talet, similar, measure, dist,
  JOBS, ROUNDS, NEED, THINGS, SAILS, CHECKS, RIVERS, SAIL_K, PLANK, PX, PY, N_RANGE, T_MIN, T_MAX, T_STEP, SUN_STEP, AN_STEP, DE_MAX, STOPS, SAIL_WANT, TAPES, CLOTHS,
  triangle, num, eq, exact, words, footnote, options, verdict, tone, isSolved, canPick, canRetry, canFix, answer, startRound, book, jobDone, wonCount,
  shadows, marks, tape, sailBar, stopRows, addStop, checkBar, probed, river, standAt, lookFrom, split, moveBar, allCut, patches, bigTri, clothNeed, clothFull, laidCount, lay,
  setSun, setT, setAn, setFoot, setAc, sanitize,
} from "./model.js";

const near = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) < eps, `${x} ≠ ${y}`);
const st = o => ({ ...initialState(), ...o });
const other = { A: [1.2, 6.3], B: [-2, 0.5], C: [7.4, -1.1] }; // a scalene triangle in general position

test("the triangle has the stated sides 5, 7, 8 cm (angle B = 60°)", () => {
  near(dist(TRI.A, TRI.B), AB);
  near(dist(TRI.A, TRI.C), AC);
  near(dist(TRI.B, TRI.C), BC);
  near(measure([TRI.A, TRI.B, TRI.C]).angles[1], 60);
});

test("Ta-lét: MN ∥ BC gives AM/AB = AN/AC = MN/BC, and AM/MB = AN/NC", () => {
  for (const tri of [TRI, other]) {
    for (let i = 1; i < 20; i++) {
      const r = talet(st({ t: i / 20 }), tri);
      assert.ok(r.parallel, `t = ${i / 20}`);
      near(r.rAB, i / 20);
      near(r.rAC, r.rAB);
      near(r.rBC, r.rAB);
      near(r.rMB, r.rNC);
      near(r.mb / r.ab, r.nc / r.ac);
    }
  }
  const r = talet(st({ t: 0.6 }));
  near(r.am, 3);
  near(r.an, 4.2);
  near(r.mn, 4.8);
});

test("converse: equal ratios ⇔ parallel; unequal ratios are never parallel", () => {
  for (const tri of [TRI, other]) {
    for (let i = 1; i < 20; i++) {
      for (let j = 1; j < 20; j++) {
        const r = talet(st({ converse: true, t: i / 20, u: j / 20 }), tri);
        assert.equal(r.parallel, i === j, `t = ${i / 20}, u = ${j / 20}`);
      }
    }
  }
  // slider values arrive as parsed strings; equal steps must still count as equal
  assert.ok(talet(st({ converse: true, t: Number("0.35"), u: 7 / 20 })).parallel);
});

test("in the locked mode N follows M whatever u says", () => {
  const r = talet(st({ converse: false, t: 0.3, u: 0.9 }));
  near(r.u, 0.3);
  assert.ok(r.parallel);
});

test("degenerate positions: M at A or at B", () => {
  const atA = talet(st({ t: 0 }));
  assert.equal(atA.degenerate, true);
  assert.equal(atA.parallel, false);
  near(atA.mn, 0);
  near(atA.rAB, 0);
  near(atA.rBC, 0);
  near(atA.rMB, 0);
  const atB = talet(st({ t: 1 }));
  assert.equal(atB.degenerate, true);
  assert.equal(atB.parallel, false); // MN is BC itself
  near(atB.rBC, 1);
  assert.equal(atB.rMB, Infinity); // MB = 0
  for (const r of [atA, atB, talet(st({ converse: true, t: 0, u: 1 }))]) {
    for (const v of [r.rAB, r.rAC, r.rBC, r.mn]) assert.ok(!Number.isNaN(v));
  }
});

test("forged state is clamped", () => {
  const r = talet({ t: 7, u: -3, converse: true });
  assert.equal(r.t, 1);
  assert.equal(r.u, 0);
  assert.equal(talet({ t: NaN }).t, 0);
  assert.equal(similar({ k: 1e9 }).k, 2.5);
  assert.equal(similar({ k: NaN }).k, 1);
});

test("similar triangles: equal angles, sides in ratio k, perimeter ratio k, area ratio k²", () => {
  for (const tri of [TRI, other]) {
    for (let k = 0.5; k <= 2.5 + 1e-9; k += 0.1) {
      const r = similar({ k }, tri);
      r.m.angles.forEach((a, i) => near(r.m2.angles[i], a));
      r.sideRatios.forEach(v => near(v, r.k));
      near(r.perimeterRatio, r.k);
      near(r.areaRatio, r.k * r.k);
    }
  }
  const r = similar({ k: 1.5 });
  near(r.m2.sides[0], 12);
  near(r.areaRatio, 2.25);
  // the two triangles never overlap: A'B'C' starts to the right of ABC
  for (const k of [0.5, 1, 2.5]) {
    const { P, Q } = similar({ k });
    assert.ok(Math.min(...Q.map(p => p[0])) > Math.max(...P.map(p => p[0])));
  }
});

// ---------- helpers for the jobs ----------
const at = (job, round = 0, more = {}) => Object.assign(startRound({ ...initialState() }, job, round), more);
const right = s => options(s).findIndex(o => o.ok);
const wrongs = s => options(s).map((o, i) => (o.ok ? -1 : i)).filter(i => i >= 0);
const value = t => Number(t.replace("−", "-").replace(",", "."));
/** Every "a × b = c", "a : b = c", "a + b = c" and "a − b = c" printed anywhere must be exactly true. */
function honest(text, where) {
  assert.ok(!/NaN|undefined|Infinity|null|\d\.\d/.test(text), `${where}: ${text}`);
  for (const [, a, op, b, c] of text.matchAll(/(?<![×:+−\d,] )(?<![\d,])([\d,]*\d) ([×:+−]) ([\d,]*\d) = ([\d,]*\d)/g)) {
    const [x, y, z] = [a, b, c].map(value);
    near({ "×": x * y, ":": x / y, "+": x + y, "−": x - y }[op], z, 1e-9);
  }
  for (const [, a, b, c, d] of text.matchAll(/([\d,]*\d) × ([\d,]*\d) : ([\d,]*\d) = ([\d,]*\d)/g)) near((value(a) * value(b)) / value(c), value(d), 1e-9);
}
const check = s => { const [title, body] = words(s); honest(title, `${s.job} ${s.round}`); honest(body, `${s.job} ${s.round}`); honest(footnote(s), s.job); return `${title} ${body}`; };
const solve = s => { // play a round to the end with the right choice
  if (s.job === "pyramid") for (const [a, b] of TAPES(s)) s.seen |= tape(s, a, b).bit;
  if (s.job === "river") { standAt(s, river(s).need); lookFrom(s); }
  if (options(s).length) assert.ok(answer(s, right(s)));
  if (s.job === "sail" && s.round < 2) for (const t of [0.2, 0.5, 0.7]) { setT(s, t); addStop(s); }
  if (s.job === "check") s.probe = checkBar(s).probeAt;
  if (s.job === "split") { moveBar(s, 1); if (s.round === 0) s.turned = true; }
  if (s.job === "cloth") while (!clothFull(s)) lay(s);
  return s;
};

test("numbers: decimal comma, and '=' only when nothing was rounded away", () => {
  assert.equal(num(4.8), "4,8");
  assert.equal(num(30), "30");
  assert.equal(num(-1.5), "−1,5");
  assert.equal(num(-0.0001), "0");
  assert.equal(eq(0.875), "= 0,875");
  assert.equal(eq(1 / 3), "≈ 0,33");
  assert.ok(exact(13.5) && !exact(2 / 3));
});

test("every round has exactly one right choice, and all choices look different", () => {
  for (const job of JOBS) {
    for (let r = 0; r < ROUNDS[job]; r++) {
      const list = options(at(job, r));
      if (job === "split" && r === 2) { assert.equal(list.length, 0); continue; }
      assert.equal(list.filter(o => o.ok).length, 1, `${job} ${r}`);
      assert.equal(new Set(list.map(o => o.text)).size, list.length);
    }
  }
});

// ---------- 1. shadows ----------
test("one sun: height / shadow is the same for the object and the stick, at every sun and in the drawing", () => {
  THINGS.forEach((q, round) => {
    const s = solve(at("pyramid", round));
    assert.ok(isSolved(s));
    for (let c = q.min; c <= q.max + 1e-9; c += SUN_STEP) {
      setSun(s, c);
      const g = shadows(s);
      near(g.total / g.stickShadow, q.H / 2);
      near(g.total / q.H, 1 / Math.tan(g.angle), 1e-6);
      near(g.drawn / (q.mag * 2), g.c); // the enlarged stick keeps the angle
      near(g.outside, g.total - q.base / 2);
      for (const v of [g.total, g.outside, g.stickShadow, g.times]) assert.ok(exact(v), `${q.name} c = ${c}: ${v}`);
      assert.ok(g.foot >= g.nest - 1e-9 && g.foot + g.drawn <= g.right + 1e-9);
      check(s);
    }
  });
});

test("the right height follows from the numbers that were measured, and each wrong choice is the mistake it names", () => {
  THINGS.forEach((q, round) => {
    const s = at("pyramid", round);
    const g = shadows(s);
    const half = q.base / 2;
    for (const o of options(s)) {
      const want = { ok: (2 * (half + g.outside)) / g.stickShadow, half: (2 * g.outside) / g.stickShadow, full: (2 * (q.base + g.outside)) / g.stickShadow, add: g.total + (2 - g.stickShadow), flip: g.total * g.c, same: g.total }[o.why];
      near(o.value, want);
    }
    near(options(s)[right(s)].value, q.H);
  });
});

test("the tape reads true lengths, and only useful pairs count", () => {
  const s = at("pyramid", 0);
  assert.deepEqual(tape(s, "E", "B"), { name: "EB", length: 30, bit: 2 });
  assert.deepEqual(tape(s, "B", "E"), { name: "EB", length: 30, bit: 2 });
  assert.deepEqual(tape(s, "D", "E"), { name: "DE", length: 60, bit: 4 });
  assert.deepEqual(tape(s, "H'", "B'"), { name: "H'B'", length: 3, bit: 1 }); // the real 3 m, not the enlarged drawing
  assert.deepEqual(tape(s, "D", "B"), { name: "DB", length: 90, bit: 0 });
  for (const [a, b] of [["E", "H'"], ["E", "E"], ["H", "B"], ["x", "B"]]) assert.equal(tape(s, a, b), null);
  assert.deepEqual(tape(at("pyramid", 1), "H", "B"), { name: "HB", length: 6, bit: 2 });
  assert.ok(marks(s).every(m => Number.isFinite(m.x)));
});

test("no height can be chosen before both shadows are measured, and the sun waits for the answer", () => {
  const s = at("pyramid", 0);
  for (const seen of [0, 1, 2, 4, 5, 6]) { s.seen = seen; assert.equal(canPick(s), false); assert.equal(answer(s, 1), false); }
  setSun(s, 0.5);
  assert.equal(s.sun, 1.5);
  s.seen = 3;
  assert.ok(answer(s, 0));
  assert.equal(verdict(s), "wrong"); // 20 m: forgot half of the base
  assert.match(words(s)[1], /tâm đáy H/);
  assert.ok(canPick(s) && answer(s, 1) && isSolved(s) && !canPick(s));
  setSun(s, 1);
  assert.equal(shadows(s).total, 40); // Thalès' trick: shadow = height when the stick's shadow equals the stick
  assert.match(words(s)[0], /Mẹo/);
  setSun(s, 0.5);
  assert.ok(shadows(s).outside < 0);
  assert.match(words(s)[0], /Nắng cao quá/);
});

// ---------- 2. the sail ----------
test("three stops decide: the right ratio matches everywhere, a wrong one nowhere, and the printed numbers show it", () => {
  for (const round of [0, 1]) {
    for (const shape of SAILS.keys()) {
      options(at("sail", round)).forEach((o, i) => {
        const s = at("sail", round, { shape });
        assert.ok(answer(s, i));
        for (let k = 0; k <= Math.round((T_MAX - T_MIN) / T_STEP); k++) {
          setT(s, T_MIN + k * T_STEP);
          const [row] = stopRows({ ...s, stops: [s.t] });
          assert.equal(row.same, o.ok, `${round} ${o.text} t = ${s.t}`);
          assert.equal(eq(row.a) === eq(row.b), o.ok, `printed: ${eq(row.a)} ${eq(row.b)}`);
          for (const v of ["am", "mb", "an", "nc", "mn"]) assert.ok(exact(sailBar(s)[v], 2), `${v} = ${sailBar(s)[v]}`);
        }
        s.stops = [];
        for (const t of [0.3, 0.3, 0.8]) { setT(s, t); addStop(s); }
        assert.equal(s.stops.length, 2); // the same place twice counts once
        assert.equal(verdict(s), "");
        setT(s, 0.5); addStop(s);
        assert.equal(verdict(s), o.ok ? "right" : "wrong");
        check(s);
        if (!o.ok) { assert.ok(answer(s, right(s))); assert.equal(s.stops.length, 0); }
      });
    }
  }
});

test("a bar of 4,8 m: AM/AB = MN/BC puts M at 3 m, and the other choices give another length", () => {
  options(at("sail", 2)).forEach((o, i) => {
    const s = at("sail", 2);
    answer(s, i);
    near(sailBar(s).am, o.value);
    near(sailBar(s).mn, (o.value / AB) * BC);
    assert.equal(Math.abs(sailBar(s).mn - SAIL_WANT) < 1e-9, o.ok);
    assert.match(words(s).join(" "), new RegExp(num(o.ok ? 4.8 : sailBar(s).mn)));
    check(s);
  });
});

test("the midline: at the midpoint MN is half of BC, and only then the text says so", () => {
  const s = solve(at("sail", 0));
  for (let t = T_MIN; t <= T_MAX + 1e-9; t += T_STEP) {
    setT(s, t);
    assert.equal(/đường trung bình/.test(words(s)[1]), Math.abs(sailBar(s).mn / sailBar(s).bc - 0.5) < 1e-9);
  }
});

// ---------- 3. the converse ----------
test("what each bar really is", () => {
  assert.deepEqual(CHECKS.map((_, r) => checkBar(at("check", r)).wasParallel), [false, true, false, false]);
  const [near0, tilted, swapped, beyond] = CHECKS.map((_, r) => checkBar(at("check", r)));
  near(near0.off, 0.3); near(near0.rMB, 1); near(near0.rNC, 0.875);
  assert.ok(tilted.parallel && tilted.rot !== 0); near(tilted.rMB, tilted.rNC);
  near(swapped.rMB, swapped.nc / swapped.an); // AM/MB = CN/NA, yet not parallel
  assert.equal(swapped.parallel, false);
  near(beyond.rAB, beyond.rAC); near(beyond.rAB, 1 / 3); // AM/AB = AN/AC with N on the other side of A
  assert.equal(beyond.parallel, false);
});

test("parallel exactly when AM/MB = AN/NC with N on side AC, for every position of N", () => {
  CHECKS.forEach((q, round) => {
    const s = solve(at("check", round));
    if (!canFix(s)) return;
    for (let an = -q.sides[1] / 2; an <= q.sides[1] - 0.5 + 1e-9; an += AN_STEP) {
      setAn(s, an);
      const r = checkBar(s);
      assert.equal(r.parallel, Math.abs(s.an - r.goal) < 1e-9);
      if (s.an > 0) assert.equal(r.parallel, Math.abs(r.rMB - r.rNC) < 1e-9);
      const text = check(s);
      assert.equal(/Sửa xong/.test(text), r.parallel);
      assert.equal(tone(s) === "right", r.parallel || s.an === q.an);
      if (s.an > 0 && !r.parallel) assert.notEqual(eq(r.rMB), eq(r.rNC));
    }
  });
});

test("judging: the template decides; a wrong judgement is repaired by dragging N", () => {
  const s = at("check", 0);
  assert.ok(answer(s, 0));
  s.probe = 0.7;
  assert.equal(verdict(s), "");
  s.probe = checkBar(s).probeAt;
  assert.ok(probed(s) && verdict(s) === "wrong" && canRetry(s) && canFix(s));
  setAn(s, 4.5);
  assert.equal(verdict(s), "right");
  const p = at("check", 1);
  answer(p, 1); p.probe = checkBar(p).probeAt;
  assert.ok(verdict(p) === "wrong" && !canFix(p));
  check(p);
});

// ---------- 4. the river ----------
test("E, C, B in line gives AB/DE = AC/DC, for every place of the stake, in exact numbers", () => {
  RIVERS.forEach((q, round) => {
    const s = solve(at("river", round));
    assert.ok(q.places.includes(q.ac));
    for (const ac of q.places) {
      setAc(s, ac);
      const g = river(s);
      assert.equal(g.ac, ac);
      const [B, C, E] = [[0, q.w], [g.ac, 0], [q.ad, -g.de]];
      near((C[0] - B[0]) * (E[1] - B[1]) - (C[1] - B[1]) * (E[0] - B[0]), 0, 1e-6);
      near(q.w / g.de, g.ac / g.cd);
      near(g.toB, g.toC, 1e-9);
      assert.ok(g.de <= DE_MAX && exact(g.de), `${g.de}`);
      check(s);
    }
    for (const o of options(at("river", round))) {
      near(o.value, { ok: (river(at("river", round)).need * q.ac) / (q.ad - q.ac), flip: (river(at("river", round)).need * (q.ad - q.ac)) / q.ac, same: river(at("river", round)).need, add: river(at("river", round)).need + q.ac - (q.ad - q.ac) }[o.why]);
      assert.ok(o.ok || o.value < q.w); // "the rope is too short" is true for every wrong choice
    }
  });
});

test("the hint sends the walker the right way, and nothing is measured before the three points are in line", () => {
  RIVERS.forEach((q, round) => {
    const s = at("river", round);
    for (let de = 0; de <= DE_MAX; de++) {
      s.seen = 0;
      standAt(s, de);
      const text = check(s), g = river(s);
      assert.equal(/lùi xa bờ thêm/.test(text), de < g.need);
      assert.equal(/lùi quá/.test(text), de > g.need);
      assert.equal(/đã thẳng hàng/.test(text), de === g.need);
      assert.equal(canPick(s), false);
      assert.equal(lookFrom(s), de === g.need);
    }
  });
});

// ---------- 5. equal parts ----------
test("equal steps on any slanted line give equal parts", () => {
  for (let n = N_RANGE[0]; n <= N_RANGE[1]; n++) {
    for (let px = PX[0]; px <= PX[1] + 1e-9; px += 0.5) {
      for (let py = PY[0]; py <= PY[1] + 1e-9; py += 0.3) {
        const s = at("split", 2, { n });
        setFoot(s, px, py);
        const q = split(s);
        assert.equal(q.parts.length, n);
        q.parts.forEach(v => near(v, PLANK / n, 1e-9));
        near(q.feet[0], 0); near(q.feet[n], PLANK);
        for (let i = 1; i < n; i++) near(dist(q.steps[i], [q.feet[i], 0]) / dist(q.last, [PLANK, 0]), i / n);
      }
    }
  }
});

test("the ruler notches the plank once at every footprint it passes", () => {
  const s = at("split", 1);
  answer(s, 0); // 4 steps
  assert.equal(s.n, 4);
  const cuts = [3.6, 3, 3.5, 2.2, 1.9, 1.01, 1, 0.2, 4].map(b => { moveBar(s, b); return s.cut; });
  assert.deepEqual(cuts, [0, 1, 1, 1, 2, 2, 3, 3, 3]);
  assert.equal(verdict(s), "wrong"); // 4 steps make 4 parts, not 5
  assert.match(words(s)[0], /4 bước thì được 4 phần/);
  assert.ok(canPick(s) && answer(s, 1));
  assert.deepEqual([s.n, s.cut, s.bar], [5, 0, 5]);
  moveBar(s, 0);
  assert.equal(verdict(s), "right");
});

test("the first plank needs a second direction before the verdict", () => {
  for (const [i, v] of [[0, "right"], [1, "wrong"], [2, "wrong"]]) {
    const s = at("split", 0);
    answer(s, i); moveBar(s, 1);
    assert.ok(allCut(s)); assert.equal(verdict(s), "");
    s.turned = true;
    assert.equal(verdict(s), v); check(s);
  }
});

// ---------- 6. k and k² ----------
test("k² copies of the old sail tile the new one: same sides, no overlap, nothing left", () => {
  for (const k of [2, 3]) {
    const tri = bigTri(k);
    const list = patches(tri, k);
    assert.equal(list.length, k * k);
    const small = measure([TRI.A, TRI.B, TRI.C]);
    let area = 0;
    for (const { pts } of list) {
      const m = measure(pts);
      m.sides.forEach((v, i) => near(v, small.sides[i]));
      area += m.area;
    }
    near(area, measure([tri.A, tri.B, tri.C]).area, 1e-9);
    const mid = list.map(({ pts }) => [0, 1].map(j => (pts[0][j] + pts[1][j] + pts[2][j]) / 3));
    const inside = (p, [a, b, c]) => { const f = (u, v) => (v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]); const w = [f(a, b), f(b, c), f(c, a)]; return w.every(x => x > 1e-9) || w.every(x => x < -1e-9); };
    list.forEach((t, i) => mid.forEach((p, j) => assert.equal(inside(p, t.pts), i === j)));
    const r = similar({ k }, TRI, 3);
    near(r.perimeterRatio, k); near(r.areaRatio, k * k);
  }
  assert.deepEqual(SAIL_K.map((_, r) => clothNeed(at("cloth", r))), [4, 9, 3]);
});

test("patching: a guess that is too small runs out, one that is too big leaves some over", () => {
  SAIL_K.forEach((q, round) => {
    options(at("cloth", round)).forEach((o, i) => {
      const s = at("cloth", round);
      assert.equal(lay(s), -1); // nothing before the guess
      answer(s, i);
      for (let n = 1; n <= clothNeed(s); n++) {
        assert.ok(lay(s, 5) >= 0); assert.equal(laidCount(s), n);
        const text = check(s);
        if (n < clothNeed(s)) { assert.equal(/^Hết/.test(text), n >= o.value); assert.equal(verdict(s), ""); }
      }
      assert.equal(lay(s), -1);
      assert.equal(verdict(s), o.ok ? "right" : "wrong");
      assert.equal(/thừa/.test(words(s)[0]), o.value > clothNeed(s));
      assert.equal(canRetry(s), !o.ok);
    });
  });
});

// ---------- missions ----------
test("each job is finished by its number of right rounds, and every goal is new only once", () => {
  const won = initialState();
  for (const job of JOBS) {
    let rounds = 0, jobs = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (let r = 0; r < ROUNDS[job]; r++) {
        startRound(won, job, r);
        assert.deepEqual(book(won), { round: false, job: false }); // nothing at the start of a round
        solve(won);
        const news = book(won);
        rounds += news.round; jobs += news.job;
        assert.deepEqual(book(won), { round: false, job: false });
        assert.equal(jobDone(won, job), wonCount(won, job) >= NEED[job]);
        check(won);
      }
    }
    assert.deepEqual([rounds, jobs], [ROUNDS[job], 1], job);
  }
  assert.ok(JOBS.every(job => jobDone(won, job)));
});

test("a wrong choice never solves a round", () => {
  for (const job of JOBS) {
    for (let r = 0; r < ROUNDS[job]; r++) {
      for (const i of wrongs(at(job, r))) {
        const s = at(job, r);
        if (job === "pyramid") s.seen = 3;
        if (job === "river") { standAt(s, river(s).need); lookFrom(s); }
        assert.ok(answer(s, i));
        if (job === "sail") for (const t of [0.2, 0.4, 0.6]) { setT(s, t); addStop(s); }
        if (job === "check") s.probe = 0.1;
        if (job === "split") { moveBar(s, 0); s.turned = true; }
        while (job === "cloth" && lay(s) >= 0);
        assert.equal(verdict(s), "wrong", `${job} ${r} ${i}`);
        assert.deepEqual(book(s), { round: false, job: false });
        check(s);
      }
    }
  }
});

// ---------- untrusted state and a seeded walk ----------
const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
test("forged states are repaired, and nothing can be claimed without the work", () => {
  const base = initialState();
  for (const junk of [null, 7, "x", [], {}, { job: "zzz", round: 99, won: "111", stops: "abc" }, { job: ["sail"], round: {}, pick: NaN }]) same(sanitize(junk, base).job, "pyramid");
  assert.equal(sanitize({ job: "pyramid", pick: 1, seen: 0 }, base).pick, -1); // an answer without measuring
  assert.equal(sanitize({ job: "pyramid", sun: 0.5 }, base).sun, 1.5);
  assert.equal(sanitize({ job: "sail", pick: 1, stops: [0.5, 0.5, 0.5, NaN, 9] }, base).stops.length, 1);
  assert.equal(sanitize({ job: "sail", pick: 1, stops: [0.2, 0.4, 1e99] }, base).stops[2], T_MAX);
  assert.equal(sanitize({ job: "check", pick: 1, probe: -5 }, base).probe, 0.5);
  assert.equal(sanitize({ job: "check", an: 4.5 }, base).an, 4.2); // N moves only after the test
  assert.equal(sanitize({ job: "split", round: 2, n: 99, cut: 50 }, base).n, 4);
  assert.equal(sanitize({ job: "split", turned: true }, base).turned, false);
  assert.equal(sanitize({ job: "cloth", laid: 1e9, pick: 0 }, base).laid, 0);
  assert.equal(sanitize({ job: "cloth", laid: 15 }, base).laid, 0);
  assert.deepEqual(sanitize({ won: [255, -1, 7.5, "3", 1, null] }, base).won, [0, 0, 0, 0, 1, 0]);
  assert.equal(sanitize({ cloth: "gold" }, base).cloth, "indigo");
  assert.ok(!("evil" in sanitize({ evil: 1, _clock: 5 }, base)));
});

test("a long random walk: no crash, no false sentence, and every state survives a save and restore", () => {
  let seed = 20261226;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const int = n => Math.floor(rand() * n);
  let s = initialState();
  const solvedJobs = new Set();
  for (let i = 0; i < 12000; i++) {
    const k = int(12);
    if (rand() < 0.06) startRound(s, JOBS[int(6)], int(4));
    else if (k < 3) answer(s, int(5));
    else if (rand() < 0.03) solve(startRound(s, s.job, s.round));
    else if (s.job === "pyramid") { const m = marks(s); const r = tape(s, m[int(m.length)].id, m[int(m.length)].id); if (r) s.seen |= r.bit; setSun(s, rand() * 3); s.stick = int(21) / 20; }
    else if (s.job === "sail") { if (s.round < 2 || isSolved(s)) { setT(s, rand()); addStop(s); } if (s.round < 2 && rand() < 0.05) { s.shape = int(3); if (!isSolved(s)) s.stops = []; } }
    else if (s.job === "check") { if (s.pick >= 0) s.probe = Math.max(checkBar(s).probeAt, s.probe - rand() * 0.5); if (canFix(s)) setAn(s, rand() * 14 - 5); }
    else if (s.job === "river") { standAt(s, rand() * 50); if (rand() < 0.2) standAt(s, river(s).need); lookFrom(s); setAc(s, 20 + rand() * 50); }
    else if (s.job === "split") { if (s.pick >= 0 || s.round === 2) moveBar(s, rand() * s.n); if (rand() < 0.3) { setFoot(s, rand() * 12, rand() * 6); if (allCut(s)) s.turned = true; } }
    else lay(s, int(10));
    s.cloth = CLOTHS[int(4)];
    check(s);
    options(s); shadows(s); sailBar(s); checkBar(s); river(s); split(s); stopRows(s); marks(at(s.job === "pyramid" ? "pyramid" : "sail", s.round));
    book(s);
    if (isSolved(s)) solvedJobs.add(s.job);
    const back = sanitize(JSON.parse(JSON.stringify(s)), initialState());
    same(back, s);
    assert.equal(verdict(back), verdict(s));
    s = back;
  }
  assert.equal(solvedJobs.size, 6);
});
