// A farm yard of 12 × 8 squares, each 1 m × 1 m. A pen is a set of squares; everything is measured
// from the pen itself: the area is the number of squares, the perimeter is the number of 1 m fence
// pieces found by walking once round its edge.
//
// A pen is always one piece (squares joined along a side) and has no hole, so one closed fence
// goes round it. Edits that would break this are refused, with a reason the learner can read.
//
// state.pen is 8 strings of 12 characters, "#" = inside, "." = outside, first string = far side.

export const COLS = 12;
export const ROWS = 8;
export const MAX_A = COLS; // longest horizontal side, m
export const MAX_B = ROWS; // longest vertical side, m

// ---------- rectangles: the textbook formulas ----------
export const area = (a, b) => a * b;
export const perimeter = (a, b) => 2 * (a + b);

// ---------- pens ----------
export const has = (pen, x, y) => pen[y]?.[x] === "#";

const make = fn => Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (_, x) => (fn(x, y) ? "#" : ".")).join(""));
const inside = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** A rectangle a wide and b deep, near the middle of the yard unless a place is given. */
export function rectPen(a, b, x = Math.floor((COLS - a) / 2), y = Math.floor((ROWS - b) / 2)) {
  return make((i, j) => inside({ x, y, w: a, h: b }, i, j));
}

/** Put squares in (on = true) or take them out, over a whole rectangle r. */
export const setRect = (pen, r, on) => make((x, y) => (inside(r, x, y) ? on : has(pen, x, y)));

export function cellsOf(pen) {
  const out = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (has(pen, x, y)) out.push([x, y]);
  return out;
}

export function bounds(pen) {
  const cells = cellsOf(pen);
  if (!cells.length) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = cells.map(c => c[0]);
  const ys = cells.map(c => c[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 };
}

/** What is wrong with a pen: "" (fine), "empty", "split" (two or more parts) or "hole". */
export function problem(pen) {
  const cells = cellsOf(pen);
  if (!cells.length) return "empty";
  // spread from one square to its neighbours; the frame around the yard is always outside
  const reach = (start, ok) => {
    const seen = new Set([start.join()]);
    const todo = [start];
    while (todo.length) {
      const [x, y] = todo.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const next = [x + dx, y + dy];
        if (next[0] < -1 || next[0] > COLS || next[1] < -1 || next[1] > ROWS) continue;
        if (!ok(...next) || seen.has(next.join())) continue;
        seen.add(next.join());
        todo.push(next);
      }
    }
    return seen.size;
  };
  if (reach(cells[0], (x, y) => has(pen, x, y)) < cells.length) return "split";
  const outside = (COLS + 2) * (ROWS + 2) - cells.length;
  return reach([-1, -1], (x, y) => !has(pen, x, y)) < outside ? "hole" : "";
}

export const REASONS = {
  empty: "Phải chừa lại ít nhất một ô chứ!",
  split: "Các ô phải dính nhau theo một cạnh, chuồng không được đứt rời.",
  hole: "Không khoét lỗ ở giữa nhé: hàng rào của mình chỉ là một vòng.",
  edge: "Hết sân rồi, không kéo thêm được.",
};

/**
 * The fence as 1 m pieces in walking order, clockwise, starting at the near left corner of the pen.
 * Piece = { x, y, dx, dy }: it starts at grid point (x, y) and goes one step; outside is on its left.
 */
export function pieces(pen) {
  const from = new Map();
  const cells = cellsOf(pen);
  if (!cells.length) return [];
  const add = (x, y, dx, dy) => from.set(`${x},${y}`, { x, y, dx, dy });
  for (const [x, y] of cells) {
    if (!has(pen, x, y - 1)) add(x, y, 1, 0);
    if (!has(pen, x + 1, y)) add(x + 1, y, 0, 1);
    if (!has(pen, x, y + 1)) add(x + 1, y + 1, -1, 0);
    if (!has(pen, x - 1, y)) add(x, y + 1, 0, -1);
  }
  const low = Math.max(...cells.map(c => c[1]));
  const first = cells.find(c => c[1] === low);
  const out = [];
  let at = from.get(`${first[0]},${low + 1}`);
  while (at && out.length < from.size) {
    out.push(at);
    at = from.get(`${at.x + at.dx},${at.y + at.dy}`);
  }
  return out;
}

/** The straight sides, in walking order: { x, y } start, direction, len (m), outward normal (nx, ny). */
export function sides(pen) {
  const out = [];
  for (const p of pieces(pen)) {
    const last = out[out.length - 1];
    if (last && last.dx === p.dx && last.dy === p.dy) last.len++;
    else out.push({ ...p, len: 1, nx: p.dy, ny: -p.dx || 0 });
  }
  return out;
}

export function measure(pen) {
  const box = bounds(pen);
  const S = cellsOf(pen).length;
  return { area: S, perimeter: pieces(pen).length, w: box.w, h: box.h, rect: S > 0 && S === box.w * box.h };
}

/** Name of a fence piece, whichever way it is walked. */
export const pieceKey = p => (p.dy ? `v${p.x},${Math.min(p.y, p.y + p.dy)}` : `h${Math.min(p.x, p.x + p.dx)},${p.y}`);

/** Cut the pen into rectangles (rows that share the same ends, or columns, whichever needs fewer). */
export function splitRects(pen) {
  const scan = (n, m, at) => {
    const done = [];
    let open = [];
    for (let j = 0; j < n; j++) {
      const runs = [];
      for (let i = 0; i < m; i++) {
        if (!at(i, j)) continue;
        const run = runs[runs.length - 1];
        if (run && run.i + run.len === i) run.len++;
        else runs.push({ i, len: 1, j, deep: 1 });
      }
      open = runs.map(run => {
        const above = open.find(o => o.i === run.i && o.len === run.len);
        if (above) { above.deep++; return above; }
        done.push(run);
        return run;
      });
    }
    return done;
  };
  const byRows = scan(ROWS, COLS, (i, j) => has(pen, i, j)).map(r => ({ x: r.i, y: r.j, w: r.len, h: r.deep }));
  const byCols = scan(COLS, ROWS, (i, j) => has(pen, j, i)).map(r => ({ x: r.j, y: r.i, w: r.deep, h: r.len }));
  return byCols.length < byRows.length ? byCols : byRows;
}

// ---------- changing a pen ----------
/** Move a pen as a whole, as far as the yard allows. */
export function shiftPen(pen, dx, dy) {
  const b = bounds(pen);
  const x = Math.min(COLS - b.w - b.x, Math.max(-b.x, dx));
  const y = Math.min(ROWS - b.h - b.y, Math.max(-b.y, dy));
  return make((i, j) => has(pen, i - x, j - y));
}

/**
 * Push one side k metres outwards (k > 0) or inwards (k < 0), one metre at a time.
 * Stops at the last pen that is still allowed. → { pen, moved, why }
 */
export function moveSide(pen, side, k) {
  const out = Math.sign(k);
  let now = pen;
  for (let n = 0; n < Math.abs(k); n++) {
    const strip = side.dx
      ? { x: Math.min(side.x, side.x + side.dx * side.len), w: side.len, h: 1, y: side.y + side.ny * (out > 0 ? n : -n - 1) + (side.ny < 0 ? -1 : 0) }
      : { y: Math.min(side.y, side.y + side.dy * side.len), h: side.len, w: 1, x: side.x + side.nx * (out > 0 ? n : -n - 1) + (side.nx < 0 ? -1 : 0) };
    if (strip.x < 0 || strip.y < 0 || strip.x + strip.w > COLS || strip.y + strip.h > ROWS) return { pen: now, moved: out * n || 0, why: "edge" };
    const next = setRect(now, strip, out > 0);
    const why = problem(next);
    if (why) return { pen: now, moved: out * n || 0, why };
    now = next;
  }
  return { pen: now, moved: k || 0, why: "" };
}

/** Drag the corner where side i starts by (dx, dy) metres: both sides that meet there move. */
export function moveCorner(pen, i, dx, dy) {
  const all = sides(pen);
  const here = all[i];
  const before = all[(i + all.length - 1) % all.length];
  const [vert, flat] = here.dy ? [here, before] : [before, here];
  const first = moveSide(pen, vert, dx * vert.nx);
  const x = here.x + first.moved * vert.nx;
  const now = sides(first.pen).find(w => w.dx && w.ny === flat.ny && w.y === here.y && (w.x === x || w.x + w.dx * w.len === x));
  if (!now || !dy) return first;
  const second = moveSide(first.pen, now, dy * now.ny);
  return { pen: second.pen, moved: Math.abs(first.moved) + Math.abs(second.moved), why: first.why || second.why };
}

/** Make the pen a wide and b deep: the last column or row is repeated or taken away. */
export function resizeTo(pen, a, b) {
  let now = pen;
  let why = "";
  const grow = (size, want, room, side, back) => {
    while (size(now) !== want && !why) {
      const box = bounds(now);
      if (size(now) < want) {
        if (room(box) < 1) now = shiftPen(now, ...back);
        const r = bounds(now);
        now = make((x, y) => has(now, x, y) || (side === "x" ? x === r.x + r.w && has(now, x - 1, y) : y === r.y + r.h && has(now, x, y - 1)));
      } else {
        const strip = side === "x" ? { x: box.x + box.w - 1, y: 0, w: 1, h: ROWS } : { x: 0, y: box.y + box.h - 1, w: COLS, h: 1 };
        const next = setRect(now, strip, false);
        why = problem(next);
        if (!why) now = next;
      }
    }
  };
  grow(p => bounds(p).w, Math.min(COLS, Math.max(1, a)), r => COLS - r.x - r.w, "x", [-1, 0]);
  grow(p => bounds(p).h, Math.min(ROWS, Math.max(1, b)), r => ROWS - r.y - r.h, "y", [0, -1]);
  return { pen: now, why };
}

/** Put in or take out a block of squares. → { pen, why }; the old pen comes back when refused. */
export function editBlock(pen, r, on) {
  const next = setRect(pen, r, on);
  const why = problem(next);
  return why ? { pen, why } : { pen: next, why: "" };
}

/**
 * What happens to the fence when the block r is taken out of a pen or put in: every piece on the
 * edge of the block changes. In each column and each row of the block the two end pieces either
 *   slide – one goes, its partner opposite appears: the same piece, only moved (0 m)
 *   go    – both go (−2 m)       come  – both appear (+2 m)
 */
export function fenceMoves(before, after, r) {
  const was = new Set(pieces(before).map(pieceKey));
  const is = new Set(pieces(after).map(pieceKey));
  const out = { slide: [], gone: [], come: [] };
  const pair = (one, two) => {
    const [a, b] = [pieceKey(one), pieceKey(two)];
    const [goA, goB, inA, inB] = [was.has(a) && !is.has(a), was.has(b) && !is.has(b), !was.has(a) && is.has(a), !was.has(b) && is.has(b)];
    if (goA && inB) out.slide.push({ from: one, to: two });
    else if (goB && inA) out.slide.push({ from: two, to: one });
    else {
      if (goA) out.gone.push(one);
      if (goB) out.gone.push(two);
      if (inA) out.come.push(one);
      if (inB) out.come.push(two);
    }
  };
  for (let x = r.x; x < r.x + r.w; x++) pair({ x, y: r.y, dx: 1, dy: 0 }, { x, y: r.y + r.h, dx: 1, dy: 0 });
  for (let y = r.y; y < r.y + r.h; y++) pair({ x: r.x, y, dx: 0, dy: 1 }, { x: r.x + r.w, y, dx: 0, dy: 1 });
  return out;
}

// ---------- what the learner reads ----------
/** "(6 + 4) × 2 = 20 m", or the sum of all sides for any other shape. */
export function fenceSum(pen) {
  const m = measure(pen);
  if (m.rect) return `(${m.w} + ${m.h}) × 2 = ${m.perimeter} m`;
  return `${sides(pen).map(s => s.len).join(" + ")} = ${m.perimeter} m`;
}

/** "6 × 4 = 24 m²", or the sum over the rectangles the pen is cut into. */
export function areaSum(pen) {
  return `${splitRects(pen).map(r => `${r.w} × ${r.h}`).join(" + ")} = ${measure(pen).area} m²`;
}

const WORD = { grass: "Cỏ", water: "Mặt ao", brick: "Nền gạch" };

/** What one edit did to the inside and to the fence, side by side. "" when nothing changed. */
export function changeText(before, after, ground = "grass") {
  const [p, q] = [measure(before), measure(after)];
  const [dS, dP] = [q.area - p.area, q.perimeter - p.perimeter];
  if (!dS && !dP) return "";
  const inner = dS > 0 ? `thêm ${dS} m²` : dS < 0 ? `bớt ${-dS} m²` : `vẫn ${q.area} m²`;
  const fence = dP > 0 ? `dài thêm ${dP} m` : dP < 0 ? `ngắn đi ${-dP} m` : `vẫn ${q.perimeter} m`;
  const odd = dS * dP <= 0 && dS !== dP;
  return `${WORD[ground] ?? WORD.grass} ${inner}, ${odd ? "mà " : ""}rào ${fence}${odd ? "!" : "."}`;
}

// ---------- 1. guess first ----------
// Five times four squares are cut off or put back. The fence answers differently each time.
const YARD = rectPen(6, 4, 2, 2);
const CORNER = { x: 6, y: 2, w: 2, h: 2 };
const MIDDLE = { x: 4, y: 2, w: 2, h: 2 };
const END = { x: 7, y: 2, w: 1, h: 4 };
export const ROUNDS = [
  { block: CORNER, on: false, ask: "Cắt bỏ mảnh cỏ ở góc này. Hàng rào sẽ thế nào?", why: "Hai đoạn rào xanh chỉ dời vào trong, không mất đoạn nào." },
  { block: MIDDLE, on: false, ask: "Bây giờ cắt mảnh cỏ ở giữa cạnh. Hàng rào sẽ thế nào?", why: "Chỗ lõm cần thêm rào ở hai bên (màu đỏ)." },
  { block: END, on: false, ask: "Cắt bỏ cả cột cỏ ở cuối. Hàng rào sẽ thế nào?", why: "Cạnh cuối chỉ dời vào (xanh). Cạnh trên và cạnh dưới mỗi cạnh bớt 1 m." },
  { block: CORNER, on: true, ask: "Lắp thêm mảnh cỏ vào góc lõm. Hàng rào sẽ thế nào?", why: "Hai đoạn rào xanh chỉ dời ra ngoài, không phải mua thêm." },
  { block: MIDDLE, on: true, ask: "Lấp đầy chỗ lõm ở giữa. Hàng rào sẽ thế nào?", why: "Lấp chỗ lõm thì không cần rào ở hai bên nữa." },
];
export const GUESSES = { none: null, shorter: -1, same: 0, longer: 1 };
export const GUESS_TEXT = { shorter: "Ngắn đi", same: "Như cũ", longer: "Dài ra" };
export const STARS = 3; // right guesses, or finished orders, that complete the game

const roundOf = n => ROUNDS[whole(n, 1, ROUNDS.length) - 1];
export const roundBefore = n => (roundOf(n).on ? setRect(YARD, roundOf(n).block, false) : YARD);
export const roundAfter = n => setRect(roundBefore(n), roundOf(n).block, roundOf(n).on);
/** −1 shorter, 0 the same, 1 longer: read off the two pens, not written down. */
export const roundAnswer = n => Math.sign(measure(roundAfter(n)).perimeter - measure(roundBefore(n)).perimeter);

export function roundText(n, guess) {
  const [p, q] = [measure(roundBefore(n)), measure(roundAfter(n))];
  const right = GUESSES[guess] === roundAnswer(n);
  const fence = p.perimeter === q.perimeter ? `Rào vẫn ${q.perimeter} m` : `Rào ${p.perimeter} m thành ${q.perimeter} m`;
  const grass = `cỏ ${q.area < p.area ? "bớt" : "thêm"} ${Math.abs(q.area - p.area)} m²`;
  return { right, text: `${right ? "Đúng rồi!" : "Bất ngờ chưa!"} ${fence}, ${grass}. ${roundOf(n).why}` };
}

// ---------- 2. animals with a wish ----------
// A wish fixes the area and/or the perimeter and may ask for the best of the other one.
export const CHALLENGES = {
  free: {},
  p16: { perimeter: 16, optimize: "maxArea" },
  p20: { perimeter: 20, optimize: "maxArea" },
  p22: { perimeter: 22, optimize: "maxArea" },
  a12: { area: 12, optimize: "minPerimeter" },
  a24: { area: 24, optimize: "minPerimeter" },
  a36: { area: 36, optimize: "minPerimeter" },
  a12p16: { area: 12, perimeter: 16 },
  a12p18: { area: 12, perimeter: 18 },
  a12p22: { area: 12, perimeter: 22 },
};
const START = { p16: [7, 1], p20: [9, 1], p22: [10, 1], a12: [12, 1], a24: [12, 2], a36: [12, 3], a12p16: [4, 3], a12p18: [4, 3], a12p22: [4, 3] };
export const TARGETS = { rabbit: ["p16", "p20", "p22"], duck: ["a12", "a24", "a36"], chick: ["a12p18", "a12p16", "a12p22"] };

const fits = (c, a, b) =>
  (c.area == null || area(a, b) === c.area) && (c.perimeter == null || perimeter(a, b) === c.perimeter);

const objective = (c, a, b) =>
  c.optimize === "minPerimeter" ? -perimeter(a, b) : c.optimize === "maxArea" ? area(a, b) : 0;

/** Every rectangle on the grid that satisfies the fixed part of a challenge. */
export function candidates(c, maxA = MAX_A, maxB = MAX_B) {
  const list = [];
  for (let a = 1; a <= maxA; a++) for (let b = 1; b <= maxB; b++) if (fits(c, a, b)) list.push([a, b]);
  return list;
}

/** The best rectangles (by the challenge's objective) among the candidates. */
export function best(c, maxA = MAX_A, maxB = MAX_B) {
  const list = candidates(c, maxA, maxB);
  const top = Math.max(...list.map(([a, b]) => objective(c, a, b)));
  return list.filter(([a, b]) => objective(c, a, b) === top);
}

/** fixed: the required area/perimeter is right. optimal: nothing on the grid does better. ok: target met. */
export function check(id, a, b) {
  const c = CHALLENGES[id] ?? {};
  const fixed = fits(c, a, b);
  const optimal = fixed && best(c).some(([x, y]) => x === a && y === b);
  return { fixed, optimal, ok: id !== "free" && id in CHALLENGES && optimal };
}

// Over all pens made of squares, not only rectangles (checked by exhaustive search in the tests):
/** Most squares that P metres of fence can go round. */
export const mostArea = P => Math.floor((P * P) / 16);
/** Shortest fence round S squares. */
export const leastFence = S => 2 * Math.ceil(2 * Math.sqrt(S) - 1e-9);

/** Judge any pen against an animal's wish. → { ok, code, text } */
export function judge(id, pen) {
  const c = CHALLENGES[id] ?? {};
  const m = measure(pen);
  const no = (code, text) => ({ ok: false, code, text });
  const nearer = m.rect && Math.abs(m.w - m.h) > 1;
  if (c.optimize === "maxArea") {
    if (m.perimeter > c.perimeter) return no("over", `Thiếu ${m.perimeter - c.perimeter} m rào! Chuồng bị hở, thỏ chạy mất.`);
    if (m.area < mostArea(c.perimeter)) {
      if (m.perimeter < c.perimeter) return no("spare", `Còn thừa ${c.perimeter - m.perimeter} m rào. Dùng hết để có thêm cỏ nhé!`);
      const tip = nearer ? "Thử cho hai cạnh gần bằng nhau hơn." : "Lấp chỗ lõm thì thêm cỏ mà không tốn thêm rào.";
      return no("less", `Mới có ${m.area} m² cỏ, vẫn còn cách nhiều hơn. ${tip}`);
    }
    const trap = m.area === m.perimeter
      ? `Cùng số ${m.area} mà khác nhau: mét (m) đo độ dài rào, mét vuông (m²) đo mặt cỏ.`
      : `${m.w === m.h ? "Hình vuông" : "Hình gần vuông nhất"} là hình có nhiều cỏ nhất.`;
    return { ok: true, code: "best", text: `${m.area} m² cỏ là nhiều nhất! ${trap}` };
  }
  if (c.optimize === "minPerimeter") {
    if (m.area !== c.area) return no("area", `Ao đang rộng ${m.area} m². Vịt cần đúng ${c.area} m².`);
    if (m.perimeter > leastFence(c.area)) return no("long", `Đúng ${m.area} m² rồi. Nhưng rào dài ${m.perimeter} m, vẫn còn cách ngắn hơn!`);
    return { ok: true, code: "best", text: `Rào ${m.perimeter} m là ngắn nhất! Cùng ${m.area} m², hình chữ nhật càng gần vuông thì rào càng ngắn.` };
  }
  if (c.area == null) return no("free", "");
  if (m.area !== c.area) return no("area", `Cỏ đang là ${m.area} m². Phải giữ đúng ${c.area} m².`);
  const tip = m.rect && !candidates(c).length ? " Cắt bớt ở góc, lắp ô ra chỗ khác xem!" : "";
  if (m.perimeter < c.perimeter) return no("short", `Rào dài ${m.perimeter} m: còn ${c.perimeter - m.perimeter} chú chưa có chỗ đậu.${tip}`);
  if (m.perimeter > c.perimeter) return no("over", `Rào dài ${m.perimeter} m: thừa ${m.perimeter - c.perimeter} chỗ. Phải vừa đủ nhé.`);
  const least = leastFence(c.area);
  return { ok: true, code: "best", text: `Đủ chỗ rồi! Cỏ vẫn ${m.area} m² mà rào dài thêm ${m.perimeter - least} m so với chuồng 4 × 3.` };
}

export const wishText = id => {
  const c = CHALLENGES[id] ?? {};
  if (c.optimize === "maxArea") return `Thỏ có ${c.perimeter} m rào. Làm chuồng nhiều cỏ nhất nhé!`;
  if (c.optimize === "minPerimeter") return `Vịt cần ao ${c.area} m². Làm hàng rào ngắn nhất nhé!`;
  return `${c.perimeter} chú gà, mỗi chú đậu 1 m rào. Cỏ giữ đúng ${c.area} m²!`;
};

// ---------- 3. measuring a given pen ----------
// hide: the sides without a number (walking order). At most one across and one along, so the
// learner can always work them out from the others.
const art = (...rows) => make((x, y) => rows[y - 2]?.[x - 3] === "#");
export const ORDERS = [
  { name: "hình chữ nhật", pen: art("#####", "#####", "#####"), hide: [0, 3] },
  { name: "hình chữ L", pen: art("###...", "###...", "######", "######"), hide: [2, 3] },
  { name: "hình chữ T", pen: art("#######", "#######", "..###..", "..###.."), hide: [0, 1] },
  { name: "hình chữ U", pen: art("##...##", "##...##", "#######", "#######"), hide: [2, 3] },
  { name: "hình bậc thang", pen: art("##.....", "####...", "#######"), hide: [2, 3] },
];
const orderOf = n => ORDERS[whole(n, 1, ORDERS.length) - 1];
export const orderPen = n => orderOf(n).pen;

/** Four answers for one order: the right one and three classic slips. what = "fence" | "grass". */
export function orderChoices(n, what) {
  const { pen, hide } = orderOf(n);
  const m = measure(pen);
  const all = sides(pen);
  const hidden = hide.reduce((sum, i) => sum + all[i].len, 0);
  const touching = cellsOf(pen).filter(([x, y]) => !(has(pen, x - 1, y) && has(pen, x + 1, y) && has(pen, x, y - 1) && has(pen, x, y + 1))).length;
  const list = what === "fence"
    ? [
        { id: "right", value: m.perimeter, unit: "m", text: `Đúng! ${all.map(s => s.len).join(" + ")} = ${m.perimeter} m rào.` },
        { id: "unit", value: m.perimeter, unit: "m²", text: "Đúng số, nhưng sai đơn vị: rào dài bao nhiêu thì đo bằng mét (m)." },
        { id: "hidden", value: m.perimeter - hidden, unit: "m", text: "Em mới cộng các cạnh có ghi số. Còn hai cạnh ghi dấu ? nữa!" },
        { id: "border", value: touching, unit: "m", text: `${touching} là số ô nằm sát rào. Phải đếm đoạn rào: ô ở góc có tới 2 đoạn.` },
        { id: "area", value: m.area, unit: "m", text: `${m.area} là số ô cỏ, không phải số mét rào.` },
      ]
    : [
        { id: "right", value: m.area, unit: "m²", text: `Đúng! ${areaSum(pen)} cỏ.` },
        { id: "unit", value: m.area, unit: "m", text: "Đúng số, nhưng sai đơn vị: cỏ phủ mặt đất nên đo bằng mét vuông (m²)." },
        { id: "box", value: m.w * m.h, unit: "m²", text: "Em tính cả chỗ đất không có cỏ rồi!" },
        { id: "fence", value: m.perimeter, unit: "m²", text: `${m.perimeter} là số mét rào. Cỏ thì phải đếm ô.` },
        { id: "plus", value: m.w + m.h, unit: "m²", text: `Em lấy ${m.w} + ${m.h}. Đếm theo hàng thử xem: ${m.h} hàng, mỗi hàng ${m.w} ô.` },
      ];
  const out = [];
  for (const o of list) {
    if (out.length === 4 || out.some(q => q.value === o.value && q.unit === o.unit)) continue;
    if (o.id === "plus" && !m.rect) continue;
    out.push(o);
  }
  return out.sort((p, q) => p.value - q.value || p.unit.length - q.unit.length);
}

// ---------- the state ----------
export const MODES = ["guess", "rabbit", "duck", "chick", "order", "free"];
export const ANIMALS = { sheep: "Cừu", rabbit: "Thỏ", duck: "Vịt", chick: "Gà con", pig: "Heo" };
export const GROUNDS = { grass: "Cỏ", water: "Nước", brick: "Gạch" };
export const FENCES = { wood: "Gỗ nâu", white: "Sơn trắng", candy: "Nhiều màu" };
const ANSWERS = ["none", "right", "unit", "hidden", "border", "area", "box", "fence", "plus"];
const CHOICES = {
  mode: MODES, guess: Object.keys(GUESSES), tool: ["pull", "tiles"], animal: Object.keys(ANIMALS), ground: Object.keys(GROUNDS), fence: Object.keys(FENCES),
  rabbitWish: TARGETS.rabbit, duckWish: TARGETS.duck, chickWish: TARGETS.chick,
};

export const initialState = () => ({
  mode: "guess",
  pen: roundBefore(1),
  a: 6, // m across, always read off the pen
  b: 4, // m along
  round: 1,
  guess: "none",
  cut: false, // the block of this round has been taken out (or put in)
  rabbitWish: "p16",
  duckWish: "a12",
  chickWish: "a12p18",
  orderNo: 1,
  fenceAnswer: "none", // what was chosen last: "right" or the slip
  grassAnswer: "none",
  tool: "pull", // "pull" the fence, or put in and take out "tiles"
  col: 3, // the square picked in the panel
  row: 3,
  animal: "sheep", // free play
  ground: "grass",
  fence: "wood",
  showSides: true,
  showCount: false,
  showSplit: false,
  showMath: false,
});

function whole(v, lo, hi) {
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : lo;
}

export const wishOf = s => ({ rabbit: s.rabbitWish, duck: s.duckWish, chick: s.chickWish })[s.mode] ?? "free";
export const groundOf = s => (s.mode === "free" ? s.ground : s.mode === "duck" ? "water" : "grass");
export const canEdit = s => ["rabbit", "duck", "chick", "free"].includes(s.mode);
/** Squares one by one only where a pen may be something else than a rectangle. */
export const canTile = s => s.mode === "chick" || s.mode === "free";

/** Give the state a new pen and keep a, b in step with it. */
export function setPen(s, pen) {
  const box = bounds(pen);
  s.pen = pen;
  s.a = box.w;
  s.b = box.h;
}

/** Lay out the yard for a game. */
export function startMode(s, mode) {
  s.mode = MODES.includes(mode) ? mode : "guess";
  s.guess = "none";
  s.cut = false;
  s.fenceAnswer = s.grassAnswer = "none";
  s.tool = s.mode === "chick" ? "tiles" : "pull";
  if (s.mode === "guess") setPen(s, roundBefore(s.round));
  else if (s.mode === "order") setPen(s, orderPen(s.orderNo));
  else if (s.mode === "free") setPen(s, rectPen(5, 3));
  else setPen(s, rectPen(...START[wishOf(s)]));
}

/** Keep only known keys with usable values; a pen that is not allowed is replaced. */
export function sanitize(incoming, base = initialState()) {
  const from = incoming && typeof incoming === "object" ? incoming : {};
  const out = { ...base };
  for (const [key, list] of Object.entries(CHOICES)) if (list.includes(from[key])) out[key] = from[key];
  for (const key of ["cut", "showSides", "showCount", "showSplit", "showMath"]) if (typeof from[key] === "boolean") out[key] = from[key];
  const num = (key, hi) => { if (Number.isFinite(from[key])) out[key] = whole(from[key], 1, hi); };
  num("round", ROUNDS.length);
  num("orderNo", ORDERS.length);
  num("col", COLS);
  num("row", ROWS);
  if (out.guess === "none" || out.mode !== "guess") out.cut = false;
  if (!canTile(out)) out.tool = "pull";
  else if (out.mode === "chick" && from.tool === undefined) out.tool = "tiles";
  if (out.mode === "guess") setPen(out, out.cut ? roundAfter(out.round) : roundBefore(out.round));
  else if (out.mode === "order") setPen(out, orderPen(out.orderNo));
  else {
    const rows = Array.isArray(from.pen) ? from.pen : [];
    const pen = make((x, y) => typeof rows[y] === "string" && rows[y][x] === "#");
    const box = [from.a, from.b].every(Number.isFinite) ? rectPen(whole(from.a, 1, COLS), whole(from.b, 1, ROWS)) : rectPen(...(START[wishOf(out)] ?? [5, 3]));
    setPen(out, problem(pen) ? box : pen);
  }
  out.fenceAnswer = out.grassAnswer = "none";
  if (out.mode === "order") {
    const known = (what, v) => orderChoices(out.orderNo, what).some(o => o.id === v);
    if (ANSWERS.includes(from.fenceAnswer) && known("fence", from.fenceAnswer)) out.fenceAnswer = from.fenceAnswer;
    if (out.fenceAnswer === "right" && known("grass", from.grassAnswer)) out.grassAnswer = from.grassAnswer;
  }
  return out;
}
