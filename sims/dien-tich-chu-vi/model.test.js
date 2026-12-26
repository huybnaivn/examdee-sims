import test from "node:test";
import assert from "node:assert/strict";
import {
  initialState, area, perimeter, CHALLENGES, candidates, best, check, MAX_A, MAX_B, COLS, ROWS,
  has, rectPen, setRect, cellsOf, bounds, problem, REASONS, pieces, sides, measure, pieceKey, splitRects,
  shiftPen, moveSide, moveCorner, resizeTo, editBlock, fenceMoves, fenceSum, areaSum, changeText,
  ROUNDS, GUESSES, roundBefore, roundAfter, roundAnswer, roundText, TARGETS, mostArea, leastFence, judge, wishText,
  ORDERS, orderPen, orderChoices, MODES, setPen, startMode, sanitize, canEdit, canTile, wishOf, groundOf,
} from "./model.js";

// ---------- helpers that do not use the model's own counting ----------
const seeded = seed => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const int = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
/** 4 sides for every square, minus 2 for every pair of neighbours. */
function countFence(pen) {
  let n = 0;
  let pairs = 0;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (pen[y][x] !== "#") continue;
    n++;
    if (pen[y][x + 1] === "#") pairs++;
    if (pen[y + 1]?.[x] === "#") pairs++;
  }
  return { area: n, perimeter: 4 * n - 2 * pairs };
}
/** One closed fence without crossings: all edges joined, and two of them at every corner post. */
function oneLoop(pen) {
  const edges = [];
  const at = (x, y) => pen[y]?.[x] === "#";
  for (let y = 0; y <= ROWS; y++) for (let x = 0; x <= COLS; x++) {
    if (at(x, y) !== at(x, y - 1)) edges.push([`${x},${y}`, `${x + 1},${y}`]);
    if (at(x, y) !== at(x - 1, y)) edges.push([`${x},${y}`, `${x},${y + 1}`]);
  }
  if (!edges.length) return false;
  const near = new Map();
  for (const [a, b] of edges) { near.set(a, [...(near.get(a) ?? []), b]); near.set(b, [...(near.get(b) ?? []), a]); }
  if ([...near.values()].some(l => l.length !== 2)) return false;
  const seen = new Set([edges[0][0]]);
  const todo = [edges[0][0]];
  while (todo.length) for (const v of near.get(todo.pop())) if (!seen.has(v)) { seen.add(v); todo.push(v); }
  return seen.size === near.size;
}
const pens = function* (count, seed = 7) { // random pens reached only by moves a learner can make
  const rnd = seeded(seed);
  for (let i = 0; i < count; i++) {
    let pen = rectPen(int(rnd, 1, COLS), int(rnd, 1, ROWS));
    for (let k = int(rnd, 0, 9); k > 0; k--) {
      const before = pen;
      const kind = int(rnd, 0, 4);
      const all = sides(pen);
      const s = int(rnd, 0, all.length - 1);
      if (kind === 0) pen = editBlock(pen, { x: int(rnd, 0, 11), y: int(rnd, 0, 7), w: int(rnd, 1, 4), h: int(rnd, 1, 4) }, rnd() < 0.4).pen;
      else if (kind === 1) pen = moveSide(pen, all[s], int(rnd, -5, 5)).pen;
      else if (kind === 2) pen = moveCorner(pen, s, int(rnd, -5, 5), int(rnd, -5, 5)).pen;
      else if (kind === 3) pen = resizeTo(pen, int(rnd, 1, COLS), int(rnd, 1, ROWS)).pen;
      else pen = shiftPen(pen, int(rnd, -9, 9), int(rnd, -9, 9));
      yield { pen, before };
    }
    yield { pen, before: pen };
  }
};
const clean = text => assert.ok(typeof text === "string" && text.length && !/undefined|NaN|null|Infinity/.test(text), text);

// ---------- rectangles (kept from the first version) ----------
test("area = a·b and perimeter = 2(a + b), and the area is the number of unit squares", () => {
  for (let a = 1; a <= MAX_A; a++) {
    for (let b = 1; b <= MAX_B; b++) {
      let squares = 0;
      for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) squares++;
      assert.equal(area(a, b), squares);
      assert.equal(perimeter(a, b), a + b + a + b);
      const m = measure(rectPen(a, b));
      assert.deepEqual(m, { area: area(a, b), perimeter: perimeter(a, b), w: a, h: b, rect: true });
      assert.equal(areaSum(rectPen(a, b)), `${a} × ${b} = ${a * b} m²`);
      assert.equal(fenceSum(rectPen(a, b)), `(${a} + ${b}) × 2 = ${2 * (a + b)} m`);
    }
  }
  assert.equal(area(8, 3), 24);
  assert.equal(perimeter(8, 3), 22);
});

test("for a fixed area the square, or the nearest whole-number rectangle, has the smallest perimeter", () => {
  for (const S of [12, 16, 24, 36, 48, 60]) {
    const top = best({ area: S, optimize: "minPerimeter" }, 100, 100);
    const others = candidates({ area: S }, 100, 100);
    for (const [a, b] of top) {
      assert.ok(others.every(([x, y]) => perimeter(a, b) <= perimeter(x, y)));
      assert.ok(others.every(([x, y]) => Math.abs(a - b) <= Math.abs(x - y)), "sides as close as possible");
      assert.ok(perimeter(a, b) >= 4 * Math.sqrt(S) - 1e-9, "never below the square's perimeter 4√S");
    }
    // "càng gần vuông thì rào càng ngắn": the fence shortens with every step towards the square
    const ordered = [...others].sort((p, q) => Math.abs(p[0] - p[1]) - Math.abs(q[0] - q[1]));
    for (let i = 1; i < ordered.length; i++) assert.ok(perimeter(...ordered[i - 1]) <= perimeter(...ordered[i]));
  }
  assert.deepEqual(best({ area: 36, optimize: "minPerimeter" }), [[6, 6]]);
  assert.deepEqual(best({ area: 24, optimize: "minPerimeter" }), [[4, 6], [6, 4]]);
});

test("for a fixed perimeter the square has the largest area", () => {
  for (const P of [8, 12, 16, 20, 24]) {
    const side = P / 4;
    assert.deepEqual(best({ perimeter: P, optimize: "maxArea" }, 100, 100), [[side, side]]);
    for (const [a, b] of candidates({ perimeter: P }, 100, 100)) assert.ok(area(a, b) <= side * side);
  }
  // odd half-perimeter: no whole-number square, the nearest rectangle wins
  assert.deepEqual(best({ perimeter: 22, optimize: "maxArea" }), [[5, 6], [6, 5]]);
});

test("target checking", () => {
  assert.deepEqual(check("a24", 8, 3), { fixed: true, optimal: false, ok: false });
  assert.deepEqual(check("a24", 5, 4), { fixed: false, optimal: false, ok: false });
  assert.ok(check("a24", 4, 6).ok && check("a24", 6, 4).ok);
  assert.ok(check("a36", 6, 6).ok && !check("a36", 9, 4).ok);
  assert.ok(check("p20", 5, 5).ok && !check("p20", 6, 4).ok && check("p20", 6, 4).fixed);
  assert.ok(check("p22", 6, 5).ok && !check("p22", 7, 4).ok);
  assert.ok(check("a12p16", 2, 6).ok && check("a12p16", 6, 2).ok);
  assert.ok(!check("a12p16", 3, 4).ok && !check("a12p16", 4, 4).ok);
  assert.equal(check("free", 5, 5).ok, false);
  assert.equal(check("nonsense", 5, 5).ok, false);
});

test("judging a pen agrees with the rectangle check for every rectangle and every wish", () => {
  for (const id of Object.values(TARGETS).flat()) for (let a = 1; a <= MAX_A; a++) for (let b = 1; b <= MAX_B; b++) {
    const r = judge(id, rectPen(a, b));
    assert.equal(r.ok, check(id, a, b).ok, `${id} ${a}×${b}`);
    clean(r.text);
  }
});

// ---------- measuring any pen ----------
test("area and perimeter of random pens agree with independent counts, and the fence is one closed loop", () => {
  let odd = 0;
  for (const { pen, before } of pens(600)) {
    assert.equal(pen.length, ROWS);
    assert.ok(pen.every(r => /^[.#]{12}$/.test(r)));
    assert.equal(problem(pen), "");
    assert.ok(oneLoop(pen), pen.join("\n"));
    const m = measure(pen);
    const n = countFence(pen);
    assert.equal(m.area, n.area);
    assert.equal(m.perimeter, n.perimeter);
    // walking the sides comes back to the start, and the shoelace formula gives the area again
    const all = sides(pen);
    let twice = 0;
    let [x, y] = [all[0].x, all[0].y];
    all.forEach((s, i) => {
      assert.deepEqual([s.x, s.y], [x, y]);
      assert.notEqual(!!s.dx, !!all[(i + 1) % all.length].dx, "sides alternate, so each is as long as it can be");
      const [nx, ny] = [x + s.dx * s.len, y + s.dy * s.len];
      twice += x * ny - nx * y;
      [x, y] = [nx, ny];
    });
    assert.deepEqual([x, y], [all[0].x, all[0].y]);
    assert.equal(twice / 2, m.area);
    assert.equal(all.reduce((sum, s) => sum + s.len, 0), m.perimeter);
    // cutting into rectangles loses nothing and covers nothing twice
    const seen = new Set();
    for (const r of splitRects(pen)) for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) {
      assert.ok(has(pen, r.x + i, r.y + j) && !seen.has(`${r.x + i},${r.y + j}`));
      seen.add(`${r.x + i},${r.y + j}`);
    }
    assert.equal(seen.size, m.area);
    assert.equal(splitRects(pen).length === 1, m.rect);
    // no pen beats the bounds the missions use; filling the box never lengthens the fence
    assert.ok(m.perimeter >= leastFence(m.area) && m.area <= mostArea(m.perimeter));
    assert.ok(perimeter(m.w, m.h) <= m.perimeter && area(m.w, m.h) >= m.area);
    if (!m.rect) odd++;
    // the printed sums are true
    for (const text of [fenceSum(pen), areaSum(pen)]) {
      const [left, right] = text.split(" = ");
      assert.equal(Function(`return ${left.replaceAll("×", "*")}`)(), parseInt(right, 10));
      assert.match(right, text === areaSum(pen) ? /^\d+ m²$/ : /^\d+ m$/);
    }
    const said = changeText(before, pen);
    const [p, q] = [countFence(before), n];
    if (p.area === q.area && p.perimeter === q.perimeter) assert.equal(said, "");
    else {
      assert.ok(said.includes(q.area > p.area ? `thêm ${q.area - p.area} m²` : q.area < p.area ? `bớt ${p.area - q.area} m²` : `vẫn ${q.area} m²`), said);
      assert.ok(said.includes(q.perimeter > p.perimeter ? `dài thêm ${q.perimeter - p.perimeter} m` : q.perimeter < p.perimeter ? `ngắn đi ${p.perimeter - q.perimeter} m` : `rào vẫn ${q.perimeter} m`), said);
    }
  }
  assert.ok(odd > 400, "the sample really holds many shapes that are no rectangles");
});

test("a pen in two parts, with a hole, or empty is refused, exactly when it has no single closed fence", () => {
  const rnd = seeded(99);
  const seen = { "": 0, split: 0, hole: 0 };
  for (let i = 0; i < 6000; i++) {
    const p = 0.55 + rnd() * 0.45;
    const box = { x: int(rnd, 0, 8), y: int(rnd, 0, 4), w: int(rnd, 1, 4), h: int(rnd, 1, 4) };
    const pen = Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (_, x) => (x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h && rnd() < p ? "#" : ".")).join(""));
    const why = problem(pen);
    assert.equal(why === "", oneLoop(pen), `${why}\n${pen.join("\n")}`);
    if (why !== "empty") seen[why]++;
  }
  assert.ok(seen[""] > 500 && seen.split > 500 && seen.hole > 20, JSON.stringify(seen));
  const ring = editBlock(rectPen(3, 3), { x: 5, y: 3, w: 1, h: 1 }, false);
  assert.equal(ring.why, "hole");
  assert.deepEqual(ring.pen, rectPen(3, 3), "a refused edit gives the old pen back");
  assert.equal(editBlock(rectPen(3, 1), { x: 5, y: 3, w: 1, h: 1 }, false).why, "split");
  assert.equal(editBlock(rectPen(1, 1), { x: 0, y: 0, w: 12, h: 8 }, false).why, "empty");
  // touching only at a corner is not joined
  assert.equal(editBlock(rectPen(1, 1, 3, 3), { x: 4, y: 4, w: 1, h: 1 }, true).why, "split");
  for (const why of ["empty", "split", "hole", "edge"]) clean(REASONS[why]);
});

test("pulling sides and corners of a rectangle gives the rectangle the finger asks for", () => {
  const rnd = seeded(5);
  for (let i = 0; i < 500; i++) {
    const [a, b] = [int(rnd, 1, 8), int(rnd, 1, 6)];
    const [x, y] = [int(rnd, 0, COLS - a), int(rnd, 0, ROWS - b)];
    const pen = rectPen(a, b, x, y);
    const all = sides(pen);
    assert.equal(all.length, 4);
    const c = int(rnd, 0, 3);
    const [dx, dy] = [int(rnd, -9, 9), int(rnd, -9, 9)];
    const [cx, cy] = [all[c].x, all[c].y];
    const lim = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const nx = cx === x ? lim(cx + dx, 0, x + a - 1) : lim(cx + dx, x + 1, COLS);
    const ny = cy === y ? lim(cy + dy, 0, y + b - 1) : lim(cy + dy, y + 1, ROWS);
    const [fx, fy] = [cx === x ? x + a : x, cy === y ? y + b : y];
    assert.deepEqual(moveCorner(pen, c, dx, dy).pen, rectPen(Math.abs(fx - nx), Math.abs(fy - ny), Math.min(fx, nx), Math.min(fy, ny)));
    const s = all[int(rnd, 0, 3)];
    const k = int(rnd, -9, 9);
    const room = s.nx > 0 ? COLS - x - a : s.nx < 0 ? x : s.ny > 0 ? ROWS - y - b : y;
    const step = lim(k, s.nx ? 1 - a : 1 - b, room) || 0;
    const r = moveSide(pen, s, k);
    assert.equal(r.moved, step);
    assert.equal(measure(r.pen).area, s.nx ? (a + step) * b : a * (b + step));
    assert.deepEqual(resizeTo(pen, a + 2, b + 1).pen.length && measure(resizeTo(pen, a + 2, b + 1).pen), { area: (a + 2) * (b + 1), perimeter: 2 * (a + b + 3), w: a + 2, h: b + 1, rect: true });
  }
});

test("moving a pen changes neither area nor perimeter", () => {
  for (const { pen } of pens(200, 3)) for (const [dx, dy] of [[-20, -20], [1, 0], [0, 3], [20, 20]]) {
    const moved = shiftPen(pen, dx, dy);
    const [p, q] = [measure(pen), measure(moved)];
    assert.deepEqual(p, q);
    assert.equal(changeText(pen, moved), "");
  }
});

test("a block taken out or put in: pieces slide (0 m), go in pairs (−2 m) or come in pairs (+2 m)", () => {
  const rnd = seeded(21);
  let done = 0;
  for (const { pen } of pens(450, 11)) {
    const r = { x: int(rnd, 0, 10), y: int(rnd, 0, 6), w: int(rnd, 1, 3), h: int(rnd, 1, 3) };
    if (r.x + r.w > COLS || r.y + r.h > ROWS) continue;
    const inside = cellsOf(pen).filter(([x, y]) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h).length;
    if (inside && inside < r.w * r.h) continue;
    const { pen: after, why } = editBlock(pen, r, !inside);
    if (why) continue;
    const m = fenceMoves(pen, after, r);
    const [was, is] = [new Set(pieces(pen).map(pieceKey)), new Set(pieces(after).map(pieceKey))];
    assert.equal(m.come.length - m.gone.length, is.size - was.size);
    assert.equal(m.come.length % 2 + m.gone.length % 2, 0);
    for (const s of m.slide) assert.ok(was.has(pieceKey(s.from)) && !is.has(pieceKey(s.from)) && is.has(pieceKey(s.to)) && !was.has(pieceKey(s.to)));
    const next = new Set(was);
    for (const s of m.slide) { next.delete(pieceKey(s.from)); next.add(pieceKey(s.to)); }
    for (const p of m.gone) next.delete(pieceKey(p));
    for (const p of m.come) next.add(pieceKey(p));
    assert.deepEqual([...next].sort(), [...is].sort(), "the moves turn the old fence into the new one");
    done++;
  }
  assert.ok(done > 100, `${done} blocks`);
});

test("cutting a square off a corner never shortens the fence; a bite in the middle of a side lengthens it by 2 m", () => {
  for (let a = 2; a <= COLS; a++) for (let b = 2; b <= ROWS; b++) {
    const pen = rectPen(a, b, 0, 0);
    const corner = editBlock(pen, { x: a - 1, y: 0, w: 1, h: 1 }, false).pen;
    assert.equal(measure(corner).perimeter, perimeter(a, b));
    assert.equal(measure(corner).area, a * b - 1);
    if (a > 2) assert.equal(measure(editBlock(pen, { x: 1, y: 0, w: 1, h: 1 }, false).pen).perimeter, perimeter(a, b) + 2);
  }
});

// ---------- the guessing game ----------
test("the five rounds: the same four squares, three different answers, and true explanations", () => {
  assert.deepEqual(ROUNDS.map((_, i) => roundAnswer(i + 1)), [0, 1, -1, 0, -1]);
  const expected = [[4, 0, 0], [2, 0, 4], [4, 2, 0], [4, 0, 0], [2, 4, 0]]; // slide, gone, come (metres)
  ROUNDS.forEach((r, i) => {
    const [before, after] = [roundBefore(i + 1), roundAfter(i + 1)];
    assert.equal(problem(before) + problem(after), "");
    assert.equal(Math.abs(measure(before).area - measure(after).area), 4);
    assert.equal(r.block.w * r.block.h, 4);
    const m = fenceMoves(before, after, r.block);
    assert.deepEqual([m.slide.length, m.gone.length, m.come.length], expected[i]);
    for (const guess of ["shorter", "same", "longer"]) {
      const t = roundText(i + 1, guess);
      assert.equal(t.right, GUESSES[guess] === roundAnswer(i + 1));
      assert.ok(t.text.startsWith(t.right ? "Đúng rồi!" : "Bất ngờ chưa!"));
      const [p, q] = [countFence(before), countFence(after)];
      assert.ok(t.text.includes(p.perimeter === q.perimeter ? `Rào vẫn ${q.perimeter} m` : `Rào ${p.perimeter} m thành ${q.perimeter} m`));
      assert.ok(t.text.includes(`cỏ ${q.area < p.area ? "bớt" : "thêm"} 4 m²`));
    }
    assert.equal(roundText(i + 1, "none").right, false);
  });
  assert.deepEqual([1, 2, 3].map(n => measure(roundAfter(n)).area), [20, 20, 20]);
  assert.deepEqual([1, 2, 3].map(n => measure(roundAfter(n)).perimeter), [20, 24, 18]);
});

// ---------- largest and shortest, by exhaustive search ----------
/** Every shape of up to n joined squares, each once: calls visit(cells, perimeter). Holes count as fence too. */
function everyShape(max, visit) {
  const W = 2 * max + 1;
  const mark = new Int8Array(W * (max + 1)); // 0 free, 1 seen, 2 in the shape
  const list = [];
  const ok = q => q >= max; // row 0 only from the start column on, so each shape is met once
  const grow = (todo, fence) => {
    while (todo.length) {
      const q = todo.pop();
      const near = [q + 1, q - 1, q + W, q - W].filter(z => z >= 0 && z < mark.length);
      const touch = near.filter(z => mark[z] === 2).length;
      mark[q] = 2;
      list.push(q);
      const now = fence + 4 - 2 * touch;
      visit(list, now, W);
      if (list.length < max) {
        const fresh = near.filter(z => mark[z] === 0 && ok(z));
        for (const z of fresh) mark[z] = 1;
        grow([...todo, ...fresh], now);
        for (const z of fresh) mark[z] = 0;
      }
      list.pop();
      mark[q] = 1;
    }
  };
  mark[max] = 1;
  grow([max], 0);
}

test("shortest fence: among all shapes of up to 12 squares nothing beats leastFence, and the duck's 12 m² has only 4 × 3 and 3 × 4", () => {
  const N = 12;
  const least = Array(N + 1).fill(Infinity);
  const count = Array(N + 1).fill(0);
  const winners = new Set();
  everyShape(N, (cells, fence, W) => {
    const n = cells.length;
    count[n]++;
    if (fence < least[n]) least[n] = fence;
    if (n === N && fence <= 14) {
      const xs = cells.map(c => c % W);
      const ys = cells.map(c => Math.floor(c / W));
      const [w, h] = [Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1];
      winners.add(`${w}x${h}=${n}/${w * h}`);
    }
  });
  assert.deepEqual(count.slice(1, 9), [1, 2, 6, 19, 63, 216, 760, 2725], "the search really meets every shape once");
  assert.equal(count[12], 505861);
  for (let n = 1; n <= N; n++) assert.equal(least[n], leastFence(n), `${n} squares`);
  assert.deepEqual([...winners].sort(), ["3x4=12/12", "4x3=12/12"]);
  assert.equal(leastFence(12), 14);
});

test("most grass: among all shapes with at most 16 m of fence the 4 × 4 square is the only one with 16 m²", () => {
  // a joined shape needs at least 2(w + h) m, so all of them fit in a box with w + h ≤ 8
  const top = [];
  let most = 0;
  for (const [w, h] of [[4, 4], [5, 3], [3, 5], [6, 2], [2, 6], [7, 1], [1, 7]]) {
    for (let bits = 1; bits < 1 << (w * h); bits++) {
      let n = 0;
      let pairs = 0;
      for (let i = 0; i < w * h; i++) {
        if (!((bits >> i) & 1)) continue;
        n++;
        if (i % w < w - 1 && (bits >> (i + 1)) & 1) pairs++;
        if (i + w < w * h && (bits >> (i + w)) & 1) pairs++;
      }
      if (4 * n - 2 * pairs > 16 || n < most) continue;
      if (n > most) { most = n; top.length = 0; }
      top.push(`${w}x${h}`);
    }
  }
  assert.equal(most, 16);
  assert.deepEqual(top, ["4x4"]);
  // any fence length: the best box, searched through, is what mostArea says
  for (let P = 4; P <= 40; P += 2) {
    let box = 0;
    for (let w = 1; w < P / 2; w++) for (let h = 1; w + h <= P / 2; h++) box = Math.max(box, w * h);
    assert.equal(mostArea(P), box, `${P} m`);
    assert.equal(leastFence(mostArea(P)), P, "that area cannot be fenced with less");
  }
  // and leastFence is the smallest box that holds S squares
  for (let S = 1; S <= 96; S++) {
    let box = Infinity;
    for (let w = 1; w <= S; w++) box = Math.min(box, 2 * (w + Math.ceil(S / w)));
    assert.equal(leastFence(S), box, `${S} m²`);
  }
});

test("a tie counts too: 24 m² inside 20 m can be 6 × 4 or 5 × 5 without a corner", () => {
  const tie = setRect(rectPen(5, 5, 3, 1), { x: 3, y: 1, w: 1, h: 1 }, false);
  assert.deepEqual([measure(tie).area, measure(tie).perimeter], [24, 20]);
  assert.ok(judge("a24", tie).ok && judge("a24", rectPen(6, 4)).ok && judge("a24", rectPen(4, 6)).ok);
});

// ---------- the animals' wishes ----------
test("wishes: start pens are not solved, solutions are, and the replies are true for every pen", () => {
  const cut = (pen, ...cells) => cells.reduce((p, [x, y]) => { const r = editBlock(p, { x, y, w: 1, h: 1 }, !has(p, x, y)); assert.equal(r.why, ""); return r.pen; }, pen);
  const s = initialState();
  for (const mode of ["rabbit", "duck", "chick"]) for (const id of TARGETS[mode]) {
    s[`${mode}Wish`] = id;
    startMode(s, mode);
    assert.equal(judge(id, s.pen).ok, false, id);
    assert.equal(wishOf(s), id);
    const c = CHALLENGES[id];
    const text = wishText(id);
    if (c.area) assert.ok(text.includes(`${c.area} m²`));
    if (c.perimeter) assert.ok(text.includes(`${c.perimeter} `));
  }
  assert.ok(judge("p16", rectPen(4, 4)).ok && judge("a12", rectPen(3, 4)).ok);
  assert.match(judge("p16", rectPen(4, 4)).text, /Cùng số 16 mà khác nhau/);
  assert.match(judge("p20", rectPen(5, 5)).text, /^25 m².*Hình vuông/);
  assert.match(judge("p22", rectPen(6, 5)).text, /^30 m².*gần vuông nhất/);
  // 18 m round 12 m²: no rectangle can, a pen with corners cut can, by the taps the learner makes
  assert.equal(candidates(CHALLENGES.a12p18, 100, 100).length, 0);
  assert.equal(candidates(CHALLENGES.a12p22, 100, 100).length, 0);
  startMode(Object.assign(s, { chickWish: "a12p18" }), "chick");
  const solved = cut(s.pen, [7, 2], [3, 3], [4, 2], [5, 5]);
  assert.deepEqual([measure(solved).area, measure(solved).perimeter], [12, 18]);
  assert.ok(judge("a12p18", solved).ok && !judge("a12p22", solved).ok);
  const flag = setRect(rectPen(9, 1, 1, 2), { x: 1, y: 3, w: 3, h: 1 }, true);
  assert.deepEqual([measure(flag).area, measure(flag).perimeter], [12, 22]);
  assert.ok(judge("a12p22", flag).ok && !judge("a12p18", flag).ok);
  assert.equal(judge("free", rectPen(4, 4)).ok, false);
  assert.equal(judge("nonsense", rectPen(4, 4)).ok, false);

  let better = 0;
  for (const { pen } of pens(250, 13)) for (const id of Object.values(TARGETS).flat()) {
    const c = CHALLENGES[id];
    const r = judge(id, pen);
    const m = countFence(pen);
    clean(r.text);
    if (r.code === "over" && c.optimize) assert.ok(m.perimeter > c.perimeter && r.text.includes(`Thiếu ${m.perimeter - c.perimeter} m`));
    if (r.code === "spare") assert.ok(m.perimeter < c.perimeter && m.area < mostArea(c.perimeter) && r.text.includes(`thừa ${c.perimeter - m.perimeter} m`));
    if (r.code === "less") {
      assert.ok(m.perimeter === c.perimeter && m.area < mostArea(c.perimeter));
      const box = bounds(pen);
      if (/Lấp chỗ lõm/.test(r.text)) assert.ok(box.w * box.h > m.area && 2 * (box.w + box.h) <= m.perimeter);
      else assert.ok(Math.abs(box.w - box.h) > 1);
      better++;
    }
    if (r.code === "area") assert.ok(m.area !== c.area && r.text.includes(`${m.area} m²`));
    if (r.code === "long") assert.ok(m.area === c.area && m.perimeter > leastFence(c.area));
    if (r.code === "short") assert.ok(m.perimeter < c.perimeter && r.text.includes(`còn ${c.perimeter - m.perimeter} chú`));
    if (r.ok) assert.ok((!c.area || m.area === c.area) && (!c.perimeter || m.perimeter === c.perimeter));
  }
  assert.ok(better > 0);
});

// ---------- measuring orders ----------
test("orders: one right answer, three different slips, each explained truthfully", () => {
  assert.equal(ORDERS.length, 5);
  ORDERS.forEach((o, i) => {
    const pen = orderPen(i + 1);
    assert.equal(problem(pen), "");
    const m = countFence(pen);
    const all = sides(pen);
    // at most one side across and one along has no number, so both can be worked out
    assert.equal(o.hide.filter(k => all[k].dx).length, 1);
    assert.equal(o.hide.filter(k => all[k].dy).length, 1);
    for (const k of o.hide) {
      const across = !!all[k].dx;
      const others = all.filter((s, j) => j !== k && !!s.dx === across).reduce((sum, s) => sum + (s.dx + s.dy) * s.len, 0);
      assert.equal(-(all[k].dx + all[k].dy) * all[k].len, others);
    }
    for (const what of ["fence", "grass"]) {
      const list = orderChoices(i + 1, what);
      assert.equal(list.length, 4);
      assert.equal(new Set(list.map(c => `${c.value} ${c.unit}`)).size, 4);
      assert.equal(list.filter(c => c.id === "right").length, 1);
      const right = list.find(c => c.id === "right");
      assert.deepEqual([right.value, right.unit], what === "fence" ? [m.perimeter, "m"] : [m.area, "m²"]);
      for (const c of list) {
        clean(c.text);
        assert.ok(c.value > 0);
        if (c.id === "unit") assert.ok(c.value === right.value && c.unit !== right.unit);
        else if (c.id !== "right") assert.notEqual(c.value, right.value);
        if (c.id === "hidden") assert.equal(c.value, all.filter((_, k) => !o.hide.includes(k)).reduce((sum, s) => sum + s.len, 0));
        if (c.id === "box") assert.equal(c.value, bounds(pen).w * bounds(pen).h);
        if (c.id === "area") assert.equal(c.value, m.area);
        if (c.id === "fence") assert.equal(c.value, m.perimeter);
      }
    }
  });
});

// ---------- the state ----------
test("the initial state is a round waiting for a guess, and every game starts on a usable pen", () => {
  const s = initialState();
  assert.deepEqual([s.mode, s.guess, s.cut, s.round], ["guess", "none", false, 1]);
  assert.deepEqual([s.a, s.b], [measure(s.pen).w, measure(s.pen).h]);
  assert.deepEqual(sanitize(s), s);
  for (const mode of [...MODES, "nonsense", undefined]) {
    startMode(s, mode);
    assert.ok(MODES.includes(s.mode));
    assert.equal(problem(s.pen), "");
    assert.deepEqual([s.a, s.b], [measure(s.pen).w, measure(s.pen).h]);
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s, `${mode} survives being saved`);
  }
});

test("a saved pen comes back as it was", () => {
  for (const { pen } of pens(150, 31)) for (const mode of ["chick", "free", "rabbit"]) {
    const s = { ...initialState() };
    startMode(s, mode);
    setPen(s, pen);
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))).pen, pen);
  }
  // a state of the first version of this sim only had a and b
  assert.deepEqual(measure(sanitize({ mode: "free", a: 8, b: 3 }).pen).area, 24);
});

test("forged state cannot crash the sim or claim an answer", () => {
  const rnd = seeded(77);
  const junk = [null, undefined, NaN, Infinity, -5, 0, 1e9, 3.7, "", "x", "right", "none", true, {}, [], [1, 2], "__proto__", "constructor", "guess", "order", "free", "chick", "tiles",
    ["############", "#..........#", "############"], Array(8).fill("############"), Array(9999).fill("#".repeat(50)), ["#.#"], [{}, null, 5], rectPen(3, 3), roundAfter(2)];
  const keys = [...Object.keys(initialState()), "__proto__", "extra", "_won", "_touched"];
  const base = Object.keys(initialState()).sort();
  for (let i = 0; i < 2500; i++) {
    const bad = {};
    for (const key of keys) if (rnd() < 0.7) bad[key] = junk[int(rnd, 0, junk.length - 1)];
    if (rnd() < 0.8) bad.mode = MODES[int(rnd, 0, MODES.length - 1)];
    const s = sanitize(bad);
    assert.deepEqual(Object.keys(s).sort(), base);
    assert.equal(problem(s.pen), "");
    assert.deepEqual([s.a, s.b], [measure(s.pen).w, measure(s.pen).h]);
    assert.ok(MODES.includes(s.mode) && s.round >= 1 && s.round <= 5 && s.orderNo >= 1 && s.orderNo <= 5);
    assert.ok(s.col >= 1 && s.col <= COLS && s.row >= 1 && s.row <= ROWS);
    if (s.cut) assert.ok(s.mode === "guess" && s.guess !== "none");
    if (s.grassAnswer !== "none") assert.equal(s.fenceAnswer, "right");
    if (s.mode !== "order") assert.equal(s.fenceAnswer, "none");
    if (s.tool === "tiles") assert.ok(canTile(s) && canEdit(s));
    clean(roundText(s.round, s.guess).text);
    clean(changeText(roundBefore(1), s.pen, groundOf(s)) || "same");
    for (const what of ["fence", "grass"]) assert.equal(orderChoices(s.orderNo, what).length, 4);
    judge(wishOf(s), s.pen);
  }
  for (const v of [null, undefined, 5, "x", []]) assert.deepEqual(sanitize(v), initialState());
});
