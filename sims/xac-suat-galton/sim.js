import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  RANGE, TASKS, SHAPES, QUIZ, STALL_GUESSES, MARKS, MAX_BALLS, TICKET, TRIES, FAIR, FAIR_PRIZE, FAIR_BALLS, GAP_GOAL, GAP_BALLS,
  initialState, sanitize, advance, dropByHand, pour, empty, busy, landed, newBoard, pickSlot, startTask, setPrize,
  choose, binomial, distribution, theory, stats, maxGap, readTry, hits, noteTry, quizOpen,
  slotOf, turns, spell, foundIn, newTrace, turn, targetDone, allFound, fillPaths, averagePrize, till, stallOutcome, missionMet,
  percent, points, isBell, slotStory, speech,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#2d1b33";
const PAPER = "#fff6e2";
const PEARL = "#f8ecd2"; // balls that have fallen: what is observed
const THEORY = "#ffd23f";
const MINE = "#2fd9c4"; // everything the learner chose or dropped by hand
const GOLD = "#e3b25c";
const RED = "#c2293a";
const GOOD = "#14795a";
const WARN = "#b3400f";
const RIBBONS = ["#2fd9c4", "#ffd23f", "#ff8a5c", "#c79bff", "#8fe36b", "#ff7fae", "#7cc7ff", "#ffb347", "#b9f0df", "#f5f06a"];
const TICKETS = [
  ["Đoán một viên", "Một viên"],
  ["Đổ nghìn viên", "Nghìn viên"],
  ["Dò đường đi", "Dò đường"],
  ["Làm chủ quầy", "Chủ quầy"],
];
const LOADS = [["ball", 1], ["cup", 100], ["bucket", 1000]];
const QUIZ_TEXT = { hot: ["Dễ vào ô ấy hơn", "đang quen đường"], due: ["Khó vào ô ấy hơn", "vừa vào xong rồi"], same: ["Vẫn như mọi lần", "bi không nhớ gì"] };
const SHAPE_TEXT = { flat: "Bằng nhau hết", bell: "Như quả chuông", random: "Mỗi lần một kiểu" };
const STALL_TEXT = { gain: ["Quầy lãi", "khách mất điểm"], even: ["Hòa vốn", "không ai lợi"], loss: ["Quầy lỗ", "khách thêm điểm"] };

const pct = (x, d = 1) => percent(x, fmt, d);
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const easeOut = t => 1 - (1 - t) ** 3;
const lerp = (a, b, t) => a + (b - a) * t;
const sum = a => a.reduce((x, y) => x + y, 0);
const SUB = "₀₁₂₃₄₅₆₇₈₉", SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const digits = (n, set) => String(n).split("").map(d => set[d]).join("");
/** C₈⁴, written as in the textbook: n below, k above. */
const cnk = (n, k) => `C${digits(n, SUB)}${digits(k, SUP)}`;

// ---------- layout ----------
/** The scene is laid out for a phone (360 × 385) or a desktop (880 × 750) stage and scaled to the real one. */
function stageOf(view) {
  const small = view.w < 620 || view.h < 470;
  const z = small ? clamp(Math.min(view.w / 360, view.h / 385), 0.8, 1.5) : clamp(Math.min(view.w / 880, view.h / 750), 0.8, 1.8);
  return { w: view.w / z, h: view.h / z, small, z };
}
const onStage = (p, view) => ({ x: p.x / view.z, y: p.y / view.z });

function geo(view, s) {
  const { w, h, small } = view;
  const tracing = s.task === "paths";
  const n = tracing ? s.traceRows : s.rows;
  const col = small ? 0 : clamp(w * 0.245, 165, 222);
  const tickets = { x: small ? 4 : 14, y: small ? 4 : 10, w: w - (small ? 8 : 28), h: small ? 23 : 40 };
  const bubble = small ? { x: 4, y: 31, w: w - 8, h: 43 } : { x: 14, y: 58, w: w - 28, h: 70 };
  const foot = small ? 22 : 17;
  const slack = small ? 4 : 13; // room for the corners of a tilted board
  const bx = small ? 8 : col + 16;
  const bw = w - bx - (small ? 8 : 26);
  const by = bubble.y + bubble.h + (small ? 4 : 15);
  const bh = h - foot - slack - by;
  const fr = small ? 7 : 14;
  const header = small ? 19 : 44;
  const plate = small ? 17 : 28;
  const tag = s.task === "stall" ? (small ? 18 : 29) : 0;
  const pegTop = by + fr + header + (small ? 11 : 24) + (tracing ? (small ? 9 : 22) : 0);
  const slotBase = by + bh - fr - plate - tag - 2;
  const avail = slotBase - pegTop;
  const inner = bw - 2 * fr - (small ? 2 : 10);
  const dx = inner / (n + 1);
  const dy = (avail * (tracing ? 0.53 : 0.46)) / n;
  const br = tracing ? Math.min(dx * 0.15, small ? 8 : 15) : Math.min(dx * 0.17, dy * 0.42, small ? 5 : 10.5);
  const pr = tracing ? (small ? 4 : 7) : Math.max(1.5, Math.min(dx * 0.1, dy * 0.24, small ? 2.9 : 6.2));
  const cx = bx + bw / 2, cy = by + bh / 2;
  const angle = tracing ? 0 : ((s._tilt ?? s.p) - 0.5) * (small ? 0.07 : 0.13);
  const x = (i, k) => cx + (k - i / 2) * dx; // after i rows with k turns to the right
  const y = i => pegTop + i * dy;
  const counterY = h - foot - 158;
  return {
    small, tracing, w, h, n, col, tickets, bubble, foot, bx, by, bw, bh, fr, header, plate, tag, pegTop, slotBase, inner, dx, dy, br, pr, cx, cy, angle, x, y,
    left: cx - inner / 2, slotTop: y(n) + (small ? 3 : 6), slotW: dx - (small ? 2.5 : 5), counterY,
    funnel: { x: cx, y: by + fr + header * (small ? 0.3 : 0.42), spout: by + fr + header + (small ? 3 : 7), r: small ? 17 : 34 },
    card: { w: small ? Math.min(112, inner * 0.33) : Math.min(168, inner * 0.27), h: small ? 37 : 113, y: by + fr + header + (small ? 3 : 8) },
  };
}
/** Canvas ↔ board coordinates: the whole board turns about its middle. */
const spin = (g, p, a) => { const dx = p.x - g.cx, dy = p.y - g.cy, c = Math.cos(a), q = Math.sin(a); return { x: g.cx + dx * c - dy * q, y: g.cy + dx * q + dy * c }; };
const toBoard = (g, p) => spin(g, p, -g.angle);
const fromBoard = (g, p) => spin(g, p, g.angle);

/** Where the ball, the cup and the bucket wait. */
const shelf = (g, i) => g.small
  ? { x: g.left + 19 + i * 37, y: g.card.y + 32, u: 0.5, w: 36 }
  : { x: 14 + g.col * [0.17, 0.46, 0.8][i], y: g.counterY + 3, u: g.col / 215, w: g.col / 3 };

/** The answers offered for the question the host is asking right now. */
function options(s) {
  if (s._carry) return [];
  if (s.task === "luck" && quizOpen(s) && s.quiz !== "same" && !busy(s)) return ["hot", "due", "same"].map(v => ({ key: "quiz", value: v, text: QUIZ_TEXT[v][0], sub: QUIZ_TEXT[v][1], bad: s.quiz === v }));
  if (s.task === "law" && s.shapeGuess === "none" && !busy(s) && !sum(s.bins) && !s.prev.length) return ["flat", "bell", "random"].map(v => ({ key: "shapeGuess", value: v, text: SHAPE_TEXT[v], shape: v }));
  if (s.task === "stall" && s.stallGuess === "none" && !s.revealed && !busy(s) && !sum(s.bins)) return ["gain", "even", "loss"].map(v => ({ key: "stallGuess", value: v, text: STALL_TEXT[v][0], sub: STALL_TEXT[v][1] }));
  if (s.task === "paths") {
    if (!s.pathGuess && !s.found.length) {
      const c = choose(s.traceRows, s.target);
      const set = { 1: [1, 2, 3, 4], 2: [1, 2, 3, 4], 3: [2, 3, 4, 6], 4: [2, 4, 5, 6], 5: [3, 5, 6, 8], 6: [2, 4, 6, 8] }[c] ?? [5, 8, 10, 12];
      return set.map(v => ({ key: "pathGuess", value: v, text: `${v} đường` }));
    }
    if (targetDone(s) && !allFound(s) && !s.trace.length) return [{ key: "fill", value: 1, text: "Điền nốt mọi đường" }];
  }
  return [];
}

/** Everything that can be pressed. `board: true` lives in the turned coordinates of the board. */
function buttons(s, g) {
  const out = [];
  const { small } = g;
  const tw = (g.tickets.w - (small ? 9 : 24)) / 4;
  TASKS.forEach((id, i) => out.push({ id: `task-${id}`, kind: "ticket", task: id, i, x: g.tickets.x + i * (tw + (small ? 3 : 8)), y: g.tickets.y, w: tw, h: g.tickets.h }));
  const opts = options(s);
  const gap = small ? 4 : 12;
  const only = opts.length === 1;
  const ow = only ? (small ? 118 : 200) : Math.min((g.inner - 8 - gap * (opts.length - 1)) / (opts.length || 1), 190);
  const oh = only ? (small ? 26 : 38) : opts[0]?.shape ? (small ? 62 : 118) : opts[0]?.sub ? (small ? 46 : 68) : small ? 32 : 50;
  opts.forEach((o, i) => out.push({ id: `opt-${o.value}`, kind: "option", board: true, ...o, x: only ? g.left + (small ? 2 : 6) : g.cx + (i - (opts.length - 1) / 2) * (ow + gap) - ow / 2, y: g.slotTop + (small ? 5 : only ? 6 : 18), w: ow, h: oh }));
  // rows of pegs
  const rows = small ? { x: g.left + g.inner - 84, y: g.card.y + g.card.h + 3, w: 82, h: 20 } : { x: 20, y: g.counterY + 58, w: g.col - 12, h: 36 };
  const rq = small ? 20 : 32;
  const key = g.tracing ? "traceRows" : "rows";
  out.push({ id: "rows-", kind: "round", text: "−", step: -1, key, x: rows.x, y: rows.y + (rows.h - rq) / 2, w: rq, h: rq, off: s[key] <= RANGE[key].min });
  out.push({ id: "rows+", kind: "round", text: "+", step: 1, key, x: rows.x + rows.w - rq, y: rows.y + (rows.h - rq) / 2, w: rq, h: rq, off: s[key] >= RANGE[key].max });
  if (g.tracing) {
    [["T", 0, "Rẽ trái"], ["P", 1, "Rẽ phải"], ["↶", -1, "Lùi lại"]].forEach(([mark, value, text], i) => {
      const at = shelf(g, i);
      out.push(small
        ? { id: `turn${value}`, kind: "turn", mark, value, text, x: at.x - 17, y: g.card.y, w: 34, h: 34 }
        : { id: `turn${value}`, kind: "turn", mark, value, text, x: 20 + i * ((g.col - 12) / 3), y: g.counterY + 100, w: (g.col - 12) / 3 - 5, h: 46 });
    });
  } else {
    const off = !sum(s.bins) || busy(s);
    out.push(small
      ? { id: "empty", kind: "small", text: "Dốc ra", x: g.left + 2, y: g.card.y + 45, w: 52, h: 20, off }
      : { id: "empty", kind: "small", text: "Dốc bi ra", x: 20, y: g.counterY + 106, w: (g.col - 20) / 2, h: 36, off });
    if (!small) out.push({ id: "theory", kind: "small", text: "Lí thuyết", on: s.showTheory, x: 28 + (g.col - 20) / 2, y: g.counterY + 106, w: (g.col - 20) / 2, h: 36 });
  }
  if (s.task === "stall" && s.pick >= 0 && !opts.length) {
    const q = small ? 26 : 32, cx = clamp(g.x(g.n, s.pick), g.left + q * 1.7, g.left + g.inner - q * 1.7), y = g.slotBase - q - (small ? 16 : 24);
    out.push({ id: "prize-", kind: "round", board: true, text: "−", prize: -1, x: cx - q * 1.6, y, w: q, h: q, off: s.prizes[s.pick] <= 0 });
    out.push({ id: "prize+", kind: "round", board: true, text: "+", prize: 1, x: cx + q * 0.6, y, w: q, h: q, off: s.prizes[s.pick] >= RANGE.prize.max });
  }
  return out;
}
const rowsPlaque = (s, g) => { const a = buttons(s, g).filter(b => b.key === "rows" || b.key === "traceRows"); return { x: a[0].x, y: Math.min(a[0].y, a[1].y), w: a[1].x + a[1].w - a[0].x, h: a[0].h }; };
const over = (g, b, p, pad = 0) => { const q = b.board ? toBoard(g, p) : p; return q.x >= b.x - pad && q.x <= b.x + b.w + pad && q.y >= b.y - pad && q.y <= b.y + b.h + pad; };
const handles = g => (g.tracing ? [] : [-1, 1].map(side => ({ side, ...fromBoard(g, { x: g.cx + side * (g.bw / 2 + (g.small ? -1 : 2)), y: g.cy + (g.small ? 6 : 20) }) })));
function slotAt(g, p) {
  const q = toBoard(g, p);
  const k = Math.round((q.x - g.cx) / g.dx + g.n / 2);
  return q.y > g.slotTop - 4 && q.y < g.by + g.bh && k >= 0 && k <= g.n ? k : -1;
}

/** What lies under the pointer, in the order it is drawn on top. */
function hit(s, g, p) {
  const pad = g.small ? 4 : 2;
  const b = buttons(s, g).findLast(q => !q.off && over(g, q, p, pad));
  if (b) return { type: "button", id: b.id, b };
  if (g.tracing) {
    const at = tracer(s, g);
    if (Math.hypot(p.x - at.x, p.y - at.y) < g.br + 18) return { type: "tracer", id: "tracer" };
    if (p.y > g.pegTop - g.dy * 0.6 && p.y < g.y(g.n) - g.dy * 0.2 && p.x > g.left && p.x < g.left + g.inner) return { type: "side", id: "side", right: p.x > at.x };
  } else {
    for (let i = 0; i < 3; i++) {
      const at = shelf(g, i);
      if (Math.abs(p.x - at.x) < at.w / 2 && p.y > at.y - (g.small ? 32 : 78) && p.y < at.y + (g.small ? 16 : 34)) return { type: "load", id: LOADS[i][0], i };
    }
    const grip = handles(g).find(q => Math.hypot(p.x - q.x, p.y - q.y) < (g.small ? 21 : 26));
    if (grip) return { type: "grip", id: "grip", side: grip.side };
  }
  const k = slotAt(g, p);
  if (k < 0) return null;
  if (s.task === "stall" && toBoard(g, p).y > g.slotBase + g.plate) return { type: "tag", id: `slot${k}`, k };
  return { type: "slot", id: `slot${k}`, k };
}

// ---------- what the learner does ----------
/** A state that arrives from the host is at rest; what it has already achieved is not reported again. */
function wake(s) {
  if (s._clock != null) return;
  s._clock = 0;
  s._tilt = s._p = s.p;
  if (missionMet(s, s.task)) s.done[TASKS.indexOf(s.task)] = true;
  s._judged = { law: sum(s.bins) >= 300 || s.prev.length > 0, stall: s.revealed, paths: targetDone(s) };
}

function say(s, text, tone = "") { s._msg = text; s._tone = tone; }

/** A right guess is reported once for each job. */
function guessedRight(s, api, task) {
  const i = TASKS.indexOf(task);
  if (s.right[i]) return;
  s.right[i] = true;
  api.emit("prediction-correct", { task: i + 1 }, "goal");
}

function win(s, api, task) {
  const i = TASKS.indexOf(task);
  if (s.done[i] || !missionMet(s, task)) return false;
  s.done[i] = true;
  s._party = 0;
  s._stamp = { i, t: 0 };
  api.emit("mission-done", { mission: i + 1 }, "goal");
  return true;
}

function chooseTask(s, id) {
  wake(s);
  startTask(s, id);
  s._judged = { law: false, stall: false, paths: false };
  Object.assign(s, { _carry: null, _pourer: null, _trail: null, _mine: null, _batch: false, _drag: null, _traced: null, _trace: null, _verdict: "" });
  say(s, "");
}

function boardChanged(s) {
  newBoard(s, s._p);
  s._p = s.p;
  Object.assign(s, { _carry: null, _pourer: null, _trail: null, _mine: null, _batch: false, _verdict: "" });
  say(s, "");
}

/** The ball, the cup or the bucket goes to the funnel by itself (tap, or a button of the panel). */
function send(s, api, kind) {
  wake(s);
  if (s.task === "paths" || s._carry) return;
  s._carry = { kind, t: 0 };
}

function release(s, api, kind) {
  const count = Object.fromEntries(LOADS)[kind];
  say(s, "");
  s._verdict = "";
  if (kind === "ball") {
    const ball = dropByHand(s);
    if (!ball) return say(s, `Các ô chứa được ${fmt(MAX_BALLS, 0)} viên, đầy rồi. Dốc bi ra rồi chơi tiếp nhé.`, "warn");
    ball.pick = s.pick; // the guess is fixed when the ball leaves the hand
    s._trail = ball;
    s._mine = null;
    api.emit("drop", { count: 1, pick: s.pick }, "action");
    return;
  }
  const fits = pour(s, count);
  if (!fits) return say(s, `Các ô chứa được ${fmt(MAX_BALLS, 0)} viên, đầy rồi. Dốc bi ra rồi đổ mẻ mới nhé.`, "warn");
  s._pourer = { kind, count: fits, out: null };
  s._batch = true;
  s._trail = s._mine = null;
  api.emit("drop", { count: fits, pick: s.pick }, "action");
}

function tipOut(s, api) {
  wake(s);
  if (!sum(s.bins) || busy(s)) return;
  if (s._pile?.canvas) s._pile.falling = 0.001;
  empty(s);
  Object.assign(s, { _trail: null, _mine: null, _verdict: "" });
  say(s, "");
  api.emit("emptied", {}, "action");
}

function landedByHand(s, api, ball) {
  const { slot, pick } = ball;
  s._mine = { slot, index: s.bins[slot] - 1 };
  const counted = noteTry(s, slot, pick);
  api.emit("landed", { slot, pick, hit: pick === slot ? 1 : 0 }, "result");
  const why = `Bi rẽ phải ${slot} lần nên vào ô ${slot}`;
  if (pick === slot) { s._cheer = 0; s._spark = { slot, t: 0 }; }
  if (s.task === "luck" && counted && s.tries.length < TRIES) {
    const left = `Còn ${TRIES - s.tries.length} lượt, em đổi ô hay giữ nguyên cũng được.`;
    say(s, pick === slot ? `Trúng rồi! ${why}. ${left}` : `Trượt mất. ${why}, không phải ô ${pick}. ${left}`, pick === slot ? "good" : "");
  } else if (!quizOpen(s) || s.quiz === "same") say(s, pick === slot ? `Trúng! ${why}.` : pick < 0 ? `${why}. Lần sau em chọn trước một ô nhé.` : `${why}.`);
  if (s.task !== "luck" && !busy(s)) win(s, api, s.task);
  api.sync();
}

/** The whole pour is in the slots: report it, then look at the guess and the job. */
function pourDone(s, api) {
  s._batch = false;
  const r = stats(s.bins), t = theory(s.rows, s.p), g = maxGap(s.bins, s.p);
  api.emit("batch-done", { balls: r.n, mean: r.mean, sd: r.sd, expectedMean: t.mean, expectedSd: t.sd, maxGap: g.share * 100 }, "result");
  if (s.task === "law" && !s._judged.law && r.n >= 300) {
    const guess = s.shapeGuess;
    if (guess === "random" && (!s.prev.length || s.prevP !== s.p)) s._verdict = "Chưa biết có phải mỗi lần một kiểu không. "; // one pour cannot tell
    else if (guess === "bell" && !isBell(s.rows, s.p)) s._verdict = "Nghiêng mạnh nên bi dồn vào mép, chưa ra quả chuông. ";
    else {
      s._judged.law = true;
      if (guess === "bell") { s._verdict = "Em đoán đúng! "; guessedRight(s, api, "law"); }
      else if (guess !== "none") s._verdict = guess === "random" ? "Không phải mỗi lần một kiểu đâu! " : "Khác với em đoán! ";
    }
  }
  if (s.task === "stall") {
    const m = till(s);
    api.emit("stall-result", { guests: m.guests, profit: m.profit, averagePaid: m.average, expectedPaid: averagePrize(s) }, "result");
    if (m.guests >= 100) s.revealed = true;
    if (!s._judged.stall && m.guests >= 1000) { // the question was about a thousand guests
      s._judged.stall = true;
      const right = s.stallGuess === stallOutcome(s);
      if (s.stallGuess !== "none") s._verdict = right ? "Em đoán đúng! " : "Khác với em đoán! ";
      if (right) guessedRight(s, api, "stall");
    }
  }
  win(s, api, s.task);
  api.sync();
}

/** The learner answers a question; shared by the cards in the scene and the lists in the panel. */
function answered(s, api, key) {
  wake(s);
  say(s, "");
  if (key === "quiz" && quizOpen(s) && s.quiz !== "none") {
    api.emit("quiz-answered", { correct: s.quiz === "same" ? 1 : 0 }, "result");
    if (s.quiz === "same") win(s, api, "luck");
  }
}

function turnBall(s, api, right) {
  wake(s);
  say(s, "");
  const before = targetDone(s);
  const r = turn(s, right);
  s._trace = null;
  if (!r) return api.redraw();
  s._traced = { ...r, t: 0 };
  const have = foundIn(s, r.slot).length;
  api.emit("path-traced", { slot: r.slot, fresh: r.fresh ? 1 : 0, foundInSlot: have }, "action");
  const name = spell(turns(r.code, s.traceRows)).split("").join(" ");
  const done = !before && targetDone(s);
  if (done) {
    if (!s._judged.paths) {
      s._judged.paths = true;
      const right = s.pathGuess === have;
      if (s.pathGuess) s._verdict = right ? "Em đoán đúng! " : `Em đoán ${s.pathGuess}, thật ra là ${have}. `;
      if (right) guessedRight(s, api, "paths");
    }
    s.showPascal = true;
    win(s, api, "paths");
  } else if (allFound(s)) say(s, ""); // the host sums up all the paths
  else if (!r.fresh) say(s, `Đường ${name} em đi rồi. ${before ? `Ô ${s.target} đã đủ đường, chạm vào ô khác để tìm tiếp.` : `Đổi thứ tự rẽ xem, vẫn cần đúng ${s.target} lần phải để tới ô ${s.target}.`}`, "warn");
  else if (r.slot !== s.target) say(s, `Đường mới: ${name}, rẽ phải ${r.slot} lần nên tới ô ${r.slot}.${before ? "" : ` Muốn tới ô ${s.target} thì rẽ phải đúng ${s.target} lần.`}`);
  else say(s, `Đường mới tới ô ${s.target}: ${name}. Đã có ${have} đường, còn nữa đấy!`, "good");
  api.sync();
}

function press(s, api, b) {
  if (b.task) {
    chooseTask(s, b.task);
    api.sync();
    api.emit("param", { key: "task", value: s.task }, "param");
  } else if (b.key === "fill") fill(s, api);
  else if (b.kind === "option") {
    s[b.key] = b.value;
    answered(s, api, b.key);
    api.sync();
    api.emit("param", { key: b.key, value: b.value }, "param");
  } else if (b.key) {
    s[b.key] = clamp(s[b.key] + b.step, RANGE[b.key].min, RANGE[b.key].max);
    if (b.key === "rows") boardChanged(s); else retrace(s);
    api.sync();
    api.emit("param", { key: b.key, value: s[b.key] }, "param");
  } else if (b.kind === "turn") b.value < 0 ? undo(s, api) : turnBall(s, api, b.value);
  else if (b.id === "empty") { tipOut(s, api); api.sync(); }
  else if (b.id === "theory") {
    s.showTheory = !s.showTheory;
    api.sync();
    api.emit("param", { key: "showTheory", value: s.showTheory }, "param");
  } else if (b.prize) changePrize(s, api, s.pick, s.prizes[s.pick] + b.prize * RANGE.prize.step, true);
}

function changePrize(s, api, k, value, report) {
  if (s._pile?.canvas && sum(s.bins)) s._pile.falling = 0.001;
  setPrize(s, k, value);
  Object.assign(s, { _carry: null, _pourer: null, _batch: false, _trail: null, _mine: null, _verdict: "" });
  say(s, "");
  if (!report) return;
  api.sync();
  api.emit("param", { key: "prize", value: s.prizes[k] }, "param");
}

function point(s, api, k) {
  say(s, "");
  if (s.task === "paths") {
    s.target = k;
    s.pathGuess = 0;
    s._judged.paths = targetDone(s) || s.found.length > 0;
    s._verdict = "";
  } else {
    pickSlot(s, s.pick === k && s.task !== "luck" ? -1 : k);
    if (s.task === "law" && sum(s.bins) >= 100 && !busy(s) && s.pick >= 0) say(s, slotStory(s, k, fmt));
  }
  api.sync();
  api.emit("param", s.task === "paths" ? { key: "target", value: k } : { key: "pick", value: s.pick }, "param");
}

function retrace(s) {
  newTrace(s);
  Object.assign(s, { _traced: null, _trace: null, _verdict: "" });
  s._judged.paths = false;
  s.showPascal = false;
  say(s, "");
}
function undo(s, api) { s.trace.pop(); s._trace = null; api.sync(); }
function fill(s, api) {
  if (!targetDone(s)) return;
  fillPaths(s);
  s._traced = null;
  s._verdict = "";
  say(s, "");
  s._fill = 0;
  api.sync();
  api.emit("paths-filled", { paths: s.found.length }, "action");
}

// ---------- what the host says ----------
const jobs = {
  luck: "Vé 1: chọn ô rồi thả bi, đủ 5 lượt thì trả lời một câu.",
  law: `Vé 2: đổ từ ${GAP_BALLS} viên trở lên, đến khi mọi ô lệch lí thuyết không quá ${fmt(GAP_GOAL * 100, 0)} điểm phần trăm.`,
  stall: `Vé 4: đặt giải để trung bình trả ${fmt(TICKET - FAIR)} đến ${fmt(TICKET + FAIR)} điểm một lượt, có ô từ ${FAIR_PRIZE} điểm, rồi mời ${FAIR_BALLS} khách.`,
};
const job = s => s.task !== "paths" ? jobs[s.task]
  : choose(s.traceRows, s.target) >= 6 ? `Vé 3: tìm đủ mọi đường đi từ trên xuống ô ${s.target}.` : "Vé 3: chọn ô giữa của bảng 4 hoặc 5 hàng đinh rồi tìm đủ đường tới ô đó.";

const talk = s => (s._msg ? { text: s._msg, tone: s._tone } : speech(s, fmt));

// ---------- drawing tools ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, rot, 0, TAU); ctx.fill(); };
const shade = (ctx, y0, y1, ...stops) => { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
const line = (ctx, color, width, ...pts) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  if (pts.length === 6) ctx.quadraticCurveTo(...pts.slice(2)); else for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
};
function txt(ctx, text, x, y, { size = 14, weight = 600, color = INK, align = "left", halo } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = size * 0.28; ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
/** Text on one line, made smaller until it fits. */
function fit(ctx, text, x, y, width, o) {
  let size = o.size;
  do { ctx.font = `${o.weight ?? 600} ${size}px ${FONT}`; } while (ctx.measureText(text).width > width && (size -= 0.5) > 6.5);
  txt(ctx, text, x, y, { ...o, size });
}
/** Wrapped text centred on y, made smaller until it fits in `max` lines. */
function block(ctx, text, x, y, width, max, o) {
  let size = o.size, lines;
  for (;; size -= 0.5) {
    ctx.font = `${o.weight ?? 600} ${size}px ${FONT}`;
    lines = [""];
    for (const word of text.split(" ")) {
      const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (ctx.measureText(next).width > width && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
    }
    if ((lines.length <= max && lines.length * size * (o.lead ?? 1.28) <= (o.room ?? Infinity)) || size <= (o.min ?? 9)) break;
  }
  const lh = size * (o.lead ?? 1.28);
  lines.forEach((l, i) => txt(ctx, l, x, y + (i - (lines.length - 1) / 2) * lh, { ...o, size }));
}

let density = 1; // device pixels per unit of the stage
const layers = new Map();
/** A drawing that seldom changes, kept in an off-screen canvas until its key changes. */
function layer(name, key, w, h, paint) {
  let q = layers.get(name);
  if (!q || q.key !== `${key}|${density}|${w}x${h}`) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(w * density)); canvas.height = Math.max(1, Math.ceil(h * density));
    const c = canvas.getContext("2d");
    c.scale(density, density);
    paint(c);
    q = { key: `${key}|${density}|${w}x${h}`, canvas, w, h };
    layers.set(name, q);
  }
  return q;
}
const put = (ctx, q, x, y) => ctx.drawImage(q.canvas, x, y, q.w, q.h);

/** A ball of radius r as a small picture: pearl (fallen or poured) or jade (dropped by the learner). */
function marble(ctx, x, y, r, mine = false) {
  const name = `${mine ? "jade" : "pearl"}${Math.round(r * 2)}`;
  const q = layer(name, r > 3 ? 1 : 0, r * 2 + 2, r * 2 + 2, c => {
    const m = r + 1;
    const g = c.createRadialGradient(m - r * 0.35, m - r * 0.4, r * 0.08, m, m, r);
    for (const [at, color] of mine ? [[0, "#eafffb"], [0.3, "#5ff0dc"], [0.78, "#16a894"], [1, "#0a6b60"]] : [[0, "#ffffff"], [0.35, "#fbf1da"], [0.8, "#d9b98a"], [1, "#8f6a48"]]) g.addColorStop(at, color);
    c.fillStyle = g; oval(c, m, m, r);
  });
  ctx.drawImage(q.canvas, x - r - 1, y - r - 1, q.w, q.h);
}

// ---------- the fair at dusk ----------
function drawFair(ctx, s, g) {
  const { w, h, small, col } = g;
  const t = s._clock;
  put(ctx, layer("fair", small, w, h, c => {
    c.fillStyle = shade(c, 0, h, "#130f33", "#2c1850", "#6d2a63", "#c8554b", "#f0955a"); c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(255,240,210,${0.2 + rnd(i, 3) * 0.6})`; oval(c, rnd(i, 1) * w, rnd(i, 2) * h * 0.5, 0.5 + rnd(i, 4) * 0.8); }
    // tents behind the stall
    const base = h * 0.8;
    for (let i = 0; i < 9; i++) {
      const x = (i / 8) * w * 1.05 - 20, tw = w * (0.07 + rnd(i, 7) * 0.05), th = h * (0.09 + rnd(i, 8) * 0.08);
      c.fillStyle = i % 2 ? "#4a1d4c" : "#3a1746";
      c.beginPath(); c.moveTo(x - tw, base); c.lineTo(x - tw * 0.8, base - th * 0.55); c.quadraticCurveTo(x - tw * 0.2, base - th * 0.7, x, base - th * 1.25); c.quadraticCurveTo(x + tw * 0.2, base - th * 0.7, x + tw * 0.8, base - th * 0.55); c.lineTo(x + tw, base); c.fill();
      line(c, "#3a1746", 1.5, x, base - th * 1.25, x, base - th * 1.5);
      c.fillStyle = "#ffcf6b"; oval(c, x, base - th * 0.25, 2.2);
    }
    c.fillStyle = shade(c, base, h, "#5b2340", "#2a1030"); c.fillRect(0, base, w, h - base);
  }), 0, 0);
  if (small) return;
  // big wheel, turning slowly
  const R = col * 0.5, wx = 14 + col * 0.42, wy = g.by + R * 0.95;
  ctx.save(); ctx.globalAlpha = 0.6;
  ctx.strokeStyle = "#8f6bd0"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(wx, wy, R, 0, TAU); ctx.stroke();
  ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(wx, wy, R * 0.84, 0, TAU);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + t * 0.06; ctx.moveTo(wx, wy); ctx.lineTo(wx + R * Math.cos(a), wy + R * Math.sin(a)); }
  ctx.stroke();
  line(ctx, "#5c3f94", 4, wx - R * 0.5, wy + R * 1.7, wx, wy); line(ctx, "#5c3f94", 4, wx + R * 0.5, wy + R * 1.7, wx, wy);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + t * 0.06, x = wx + R * Math.cos(a), y = wy + R * Math.sin(a);
    ctx.fillStyle = ["#ff7d6b", "#ffd23f", "#57d9c6", "#c79bff"][i % 4]; rr(ctx, x - 6, y, 12, 10, 4); ctx.fill();
    ctx.fillStyle = "#fff1c4"; oval(ctx, x, y - 1, 1.8);
  }
  ctx.restore();
  // paper lanterns on a string
  const y0 = g.by - 4;
  line(ctx, "rgba(20,10,30,.7)", 1.5, -4, y0 + 2, col * 0.5, y0 + 34, col + 18, y0 - 2);
  [[0.13, 0.72, "#e8443f"], [0.93, 0.62, "#f0a02f"]].forEach(([at, k, color], i) => {
    const x = at * col + 6, y = y0 + 9 + (i ? 5 : 8), a = Math.sin(t * 1.1 + i * 2) * 0.07;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(k, k);
    const glow = ctx.createRadialGradient(0, 30, 4, 0, 30, 58); glow.addColorStop(0, "rgba(255,190,90,.5)"); glow.addColorStop(1, "rgba(255,190,90,0)");
    ctx.fillStyle = glow; oval(ctx, 0, 30, 58);
    const body = ctx.createRadialGradient(-4, 26, 3, 0, 30, 28); body.addColorStop(0, "#fff0b8"); body.addColorStop(0.45, color); body.addColorStop(1, "#8c1d24");
    line(ctx, "#2a1030", 2, 0, -6, 0, 8);
    ctx.fillStyle = body; oval(ctx, 0, 30, 27, 21);
    ctx.strokeStyle = "rgba(90,10,20,.45)"; ctx.lineWidth = 1.2;
    for (const q of [9, 19]) { ctx.beginPath(); ctx.ellipse(0, 30, q, 21, 0, 0, TAU); ctx.stroke(); }
    ctx.fillStyle = GOLD; rr(ctx, -10, 6, 20, 5, 2); ctx.fill(); rr(ctx, -10, 49, 20, 5, 2); ctx.fill();
    for (const q of [-4, 0, 4]) line(ctx, "#ffc65c", 1.6, q, 54, q + Math.sin(t * 2 + q) * 2, 72);
    ctx.restore();
  });
}

/** Chú Tễu, the merry host of village water puppetry. Origin between the eyes, one unit = 1 px at full size. */
function drawHost(ctx, t, mood, point) {
  const skin = ctx.createRadialGradient(-14, -16, 6, 0, 0, 62); skin.addColorStop(0, "#ffd9b0"); skin.addColorStop(0.6, "#f3b07f"); skin.addColorStop(1, "#d98455");
  const flat = "#efa873", dark = "#c9764a", black = "#241420";
  const bob = Math.sin(t * 2.1) * 1.5;
  ctx.lineCap = ctx.lineJoin = "round";
  // body, open vest, sash
  ctx.fillStyle = shade(ctx, 40, 250, "#f6b888", "#dc8c5c");
  ctx.beginPath(); ctx.moveTo(-17, 34); ctx.bezierCurveTo(-70, 56, -78, 110, -66, 290); ctx.lineTo(66, 290); ctx.bezierCurveTo(78, 110, 70, 56, 17, 34); ctx.fill();
  line(ctx, dark, 2.2, -22, 118, 0, 126, 22, 118); line(ctx, dark, 2, 0, 74, 0, 104);
  ctx.fillStyle = dark; oval(ctx, 0, 164, 4, 3.4);
  for (const q of [-1, 1]) {
    ctx.fillStyle = shade(ctx, 40, 250, "#e23c42", "#9c1828");
    ctx.beginPath(); ctx.moveTo(q * 17, 40); ctx.bezierCurveTo(q * 62, 52, q * 80, 80, q * 76, 120); ctx.lineTo(q * 72, 290); ctx.lineTo(q * 38, 290); ctx.bezierCurveTo(q * 48, 170, q * 44, 90, q * 17, 40); ctx.fill();
    ctx.strokeStyle = "#ffc74f"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(q * 38, 290); ctx.bezierCurveTo(q * 48, 170, q * 44, 90, q * 19, 42); ctx.stroke();
    ctx.fillStyle = "#ffc74f"; for (const y of [110, 150, 190]) oval(ctx, q * 60, y, 3);
  }
  ctx.fillStyle = "#1f7f86"; rr(ctx, -52, 206, 104, 60, 8); ctx.fill(); ctx.fillStyle = "#ffc74f"; ctx.fillRect(-52, 214, 104, 4); ctx.fillRect(-52, 226, 104, 2);
  ctx.fillStyle = "#28a0a6"; ctx.beginPath(); ctx.moveTo(-9, 212); ctx.lineTo(13, 212); ctx.lineTo(18, 270); ctx.lineTo(-4, 270); ctx.fill();
  // arm on the hip, and the arm that shows the way
  line(ctx, dark, 27, -66, 84, -98, 130, -64, 176); line(ctx, flat, 23, -66, 84, -98, 130, -64, 176);
  ctx.fillStyle = "#c22b35"; oval(ctx, -66, 82, 19, 17, -0.5);
  const lift = point * 24 + Math.sin(t * 2.6) * 2.5;
  const hx = 108, hy = 62 - lift;
  line(ctx, dark, 26, 64, 86, 96, 116, hx, hy); line(ctx, flat, 22, 64, 86, 96, 116, hx, hy);
  ctx.fillStyle = "#c22b35"; oval(ctx, 65, 83, 19, 17, 0.5);
  ctx.fillStyle = flat; oval(ctx, hx + 1, hy - 5, 14, 13);
  line(ctx, dark, 9, hx + 4, hy - 9, hx + 25, hy - 18); line(ctx, flat, 6.5, hx + 4, hy - 9, hx + 25, hy - 18);
  // head
  ctx.save(); ctx.translate(0, bob); ctx.rotate(Math.sin(t * 1.3) * 0.03);
  ctx.fillStyle = flat; rr(ctx, -17, 26, 34, 24, 10); ctx.fill();
  for (const q of [-1, 1]) { ctx.fillStyle = "#e79a68"; oval(ctx, q * 50, 4, 10, 14); ctx.fillStyle = dark; oval(ctx, q * 51, 5, 5, 8); }
  ctx.fillStyle = skin; ctx.beginPath(); ctx.moveTo(-49, -8); ctx.bezierCurveTo(-50, -64, 50, -64, 49, -8); ctx.bezierCurveTo(52, 34, 26, 47, 0, 47); ctx.bezierCurveTo(-26, 47, -52, 34, -49, -8); ctx.fill();
  // three tufts of hair and a red ribbon
  ctx.fillStyle = black;
  for (const q of [-1, 1]) { ctx.beginPath(); ctx.moveTo(q * 47, -8); ctx.bezierCurveTo(q * 60, -22, q * 54, -44, q * 34, -42); ctx.bezierCurveTo(q * 40, -30, q * 42, -20, q * 47, -8); ctx.fill(); }
  ctx.beginPath(); ctx.ellipse(0, -47, 21, 9, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-9, -50); ctx.bezierCurveTo(-22, -76, 22, -76, 9, -50); ctx.fill();
  ctx.fillStyle = "#e23c42"; rr(ctx, -10, -55, 20, 6, 3); ctx.fill(); oval(ctx, -13, -55, 6, 4, 0.4); oval(ctx, 13, -55, 6, 4, -0.4);
  // face
  ctx.fillStyle = "rgba(226,72,60,.42)"; oval(ctx, -31, 15, 11, 8); oval(ctx, 31, 15, 11, 8);
  const up = mood === "good" ? 4 : mood === "warn" ? -1 : 1;
  for (const q of [-1, 1]) line(ctx, black, 4.2, q * 31, -17 - up * 0.4, q * 21, -26 - up, q * 9, -18 - up * 0.3);
  const blink = t % 4.1 > 3.96;
  for (const q of [-1, 1]) {
    if (blink || mood === "good") line(ctx, black, 3.4, q * 28, -3, q * 19, -11, q * 10, -3);
    else { ctx.fillStyle = "#fff"; oval(ctx, q * 19, -5, 9.5, 7.5); ctx.fillStyle = black; oval(ctx, q * 19 + 2.5, -5, 4.6, 5); ctx.fillStyle = "#fff"; oval(ctx, q * 19 + 4, -7, 1.6); }
  }
  line(ctx, dark, 3, -5, 9, 0, 14, 6, 9);
  ctx.fillStyle = "#8f1c26"; ctx.beginPath(); ctx.moveTo(-23, 19); ctx.quadraticCurveTo(0, 27, 23, 19); ctx.bezierCurveTo(20, 45, -20, 45, -23, 19); ctx.fill();
  ctx.fillStyle = "#fff8ea"; ctx.beginPath(); ctx.moveTo(-20, 21.5); ctx.quadraticCurveTo(0, 28, 20, 21.5); ctx.quadraticCurveTo(17, 31, 0, 32); ctx.quadraticCurveTo(-17, 31, -20, 21.5); ctx.fill();
  ctx.restore();
}

/** One of the three loads, standing on (0, 0); `level` 0…1 is how full it is. */
function drawLoad(ctx, kind, level = 1) {
  const heap = (w, y, rows) => {
    for (let r = 0; r < rows; r++) for (let i = 0; i < w - r; i++) marble(ctx, (i - (w - r - 1) / 2) * 9, y - r * 6.5, 5.4);
  };
  if (kind === "ball") {
    ctx.fillStyle = "#2d5f8f"; ctx.beginPath(); ctx.ellipse(0, -5, 23, 6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "#e8f3fa"; ctx.beginPath(); ctx.moveTo(-23, -10); ctx.quadraticCurveTo(-14, 0, -8, 0); ctx.lineTo(8, 0); ctx.quadraticCurveTo(14, 0, 23, -10); ctx.fill();
    ctx.fillStyle = "#bcd7e8"; ctx.beginPath(); ctx.ellipse(0, -10, 23, 5, 0, 0, TAU); ctx.fill();
    if (level) marble(ctx, 0, -20, 12, true);
  } else if (kind === "cup") {
    if (level > 0.05) heap(4, -36 + (1 - level) * 16, 2);
    ctx.fillStyle = shade(ctx, -40, 0, "#e9f4f8", "#a9c9da"); ctx.beginPath(); ctx.moveTo(-23, -38); ctx.lineTo(23, -38); ctx.bezierCurveTo(23, -12, 14, 0, 9, 0); ctx.lineTo(-9, 0); ctx.bezierCurveTo(-14, 0, -23, -12, -23, -38); ctx.fill();
    line(ctx, "#2d5f8f", 2.4, -22, -32, 0, -28, 22, -32); line(ctx, "#2d5f8f", 1.6, -16, -14, 0, -10, 16, -14);
    ctx.fillStyle = "#2d5f8f"; for (const x of [-11, 0, 11]) oval(ctx, x, -21, 2.6);
  } else {
    if (level > 0.05) heap(6, -58 + (1 - level) * 26, 3);
    ctx.strokeStyle = "#8c5a2a"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, -56, 30, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = shade(ctx, -62, 0, "#d89a4e", "#9c5f28"); ctx.beginPath(); ctx.moveTo(-34, -60); ctx.lineTo(34, -60); ctx.lineTo(26, 0); ctx.lineTo(-26, 0); ctx.fill();
    for (const x of [-20, -7, 7, 20]) line(ctx, "rgba(80,40,10,.45)", 1.5, x * 1.15, -58, x * 0.9, -2);
    ctx.strokeStyle = "#6d6a7c"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-32.5, -47); ctx.lineTo(32.5, -47); ctx.moveTo(-28, -12); ctx.lineTo(28, -12); ctx.stroke();
  }
}

function drawCounter(ctx, s, g) {
  const { col, counterY: y, h, foot } = g;
  const w = col + 8;
  put(ctx, layer("counter", 1, w + 20, h - foot - y + 30, c => {
    const H = h - foot - y;
    c.fillStyle = "rgba(20,6,24,.5)"; oval(c, w / 2 + 4, H + 13, w * 0.52, 8);
    c.fillStyle = shade(c, 14, H + 12, "#8f1f2c", "#5a0f20"); rr(c, 6, 14, w - 4, H, 8); c.fill();
    c.strokeStyle = "rgba(255,199,79,.55)"; c.lineWidth = 1.5; rr(c, 12, 53, w - 16, H - 48, 6); c.stroke();
    c.fillStyle = shade(c, 6, 24, "#e6a75c", "#a8662c"); rr(c, 0, 4, w + 8, 17, 6); c.fill();
    c.fillStyle = "rgba(255,240,200,.35)"; rr(c, 3, 5, w + 2, 3, 2); c.fill();
  }), 6, y - 10);
}

function plaque(ctx, x, y, w, h, small) {
  ctx.fillStyle = "rgba(24,6,12,.72)"; rr(ctx, x, y, w, h, small ? 5 : 9); ctx.fill();
  ctx.strokeStyle = "rgba(227,178,92,.5)"; ctx.lineWidth = 1; ctx.stroke();
}

// ---------- the peg board ----------
function paintBoard(c, g, ox, oy) { // lacquer, frame, pegs, slots: everything that never moves on the board
  const { small, bx, by, bw, bh, fr, header, n, dx, dy, pr, x, y, slotBase, plate, tag, cx } = g;
  c.translate(-ox, -oy);
  const R = small ? 12 : 26;
  c.save(); c.shadowColor = "rgba(10,2,16,.6)"; c.shadowBlur = small ? 8 : 26; c.shadowOffsetY = small ? 3 : 10;
  c.fillStyle = shade(c, by, by + bh, "#d8353f", "#a01b2a", "#7a1020"); rr(c, bx, by, bw, bh, [R, R, 8, 8]); c.fill(); c.restore();
  c.strokeStyle = "#f3c569"; c.lineWidth = small ? 1.2 : 2.2; rr(c, bx + 2, by + 2, bw - 4, bh - 4, [R - 2, R - 2, 7, 7]); c.stroke();
  const ix = bx + fr, iy = by + fr, iw = bw - 2 * fr, ih = bh - 2 * fr;
  c.save();
  rr(c, ix, iy, iw, ih, [R * 0.6, R * 0.6, 4, 4]);
  const field = c.createRadialGradient(cx, iy + ih * 0.4, 10, cx, iy + ih * 0.45, Math.max(iw, ih) * 0.72);
  field.addColorStop(0, "#5f1722"); field.addColorStop(0.55, "#3d0d18"); field.addColorStop(1, "#1c0610");
  c.fillStyle = field; c.fill(); c.clip();
  // gold leaf in the lacquer, and the sun of a bronze drum behind the pegs
  for (let i = 0; i < (small ? 90 : 320); i++) { c.fillStyle = `rgba(255,205,110,${0.05 + rnd(i, 21) * 0.2})`; const q = 0.5 + rnd(i, 22) * (small ? 0.8 : 1.6); c.fillRect(ix + rnd(i, 23) * iw, iy + rnd(i, 24) * ih, q * 1.6, q); }
  const my = (y(0) + y(n)) / 2, D = Math.min((y(n) - y(0)) * 0.72, iw * 0.4);
  c.strokeStyle = "rgba(255,200,110,.13)"; c.lineWidth = small ? 1 : 1.5;
  for (const q of [0.34, 0.4, 0.62, 0.68, 0.94, 1]) { c.beginPath(); c.arc(cx, my, D * q, 0, TAU); c.stroke(); }
  c.fillStyle = "rgba(255,200,110,.1)"; c.beginPath();
  for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU - Math.PI / 2, q = D * (i % 2 ? 0.1 : 0.32); c.lineTo(cx + q * Math.cos(a), my + q * Math.sin(a)); }
  c.fill();
  for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; c.beginPath(); c.arc(cx + D * 0.51 * Math.cos(a), my + D * 0.51 * Math.sin(a), D * 0.035, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(cx + D * 0.7 * Math.cos(a), my + D * 0.7 * Math.sin(a)); c.lineTo(cx + D * 0.92 * Math.cos(a + 0.09), my + D * 0.92 * Math.sin(a + 0.09)); c.stroke(); }
  // header band
  c.fillStyle = "rgba(16,3,10,.55)"; c.fillRect(ix, iy, iw, header);
  c.fillStyle = "rgba(243,197,105,.7)"; c.fillRect(ix, iy + header, iw, small ? 1 : 1.5);
  // slots
  const top = y(n) - dy * 0.42;
  for (let k = 0; k <= n; k++) { c.fillStyle = k % 2 ? "rgba(255,220,170,.035)" : "rgba(0,0,0,.16)"; c.fillRect(x(n, k) - dx / 2, top, dx, slotBase - top); }
  for (let k = 0; k <= n + 1; k++) {
    const px = x(n, k) - dx / 2, q = small ? 1.6 : 3.4;
    const post = c.createLinearGradient(px - q / 2, 0, px + q / 2, 0); post.addColorStop(0, "#fbe0a0"); post.addColorStop(0.5, "#cf963f"); post.addColorStop(1, "#7a4d18");
    c.fillStyle = post; rr(c, px - q / 2, k && k <= n ? top + pr : iy + header, q, slotBase - top + 40, q / 2);
    if (k && k <= n) c.fill();
  }
  c.fillStyle = shade(c, slotBase, slotBase + 5, "#ffe2a0", "#a86d28"); c.fillRect(ix, slotBase, iw, small ? 2 : 3.5);
  c.fillStyle = "#2a0812"; c.fillRect(ix, slotBase + (small ? 2 : 3.5), iw, plate + tag + 20);
  c.restore();
  c.strokeStyle = "rgba(255,214,130,.65)"; c.lineWidth = small ? 1 : 1.6; rr(c, ix, iy, iw, ih, [R * 0.6, R * 0.6, 4, 4]); c.stroke();
  // pegs: brass, with a soft shadow on the lacquer
  for (let i = 0; i < n; i++) for (let k = 0; k <= i; k++) {
    const px = x(i, k), py = y(i);
    c.fillStyle = "rgba(0,0,0,.38)"; oval(c, px + pr * 0.5, py + pr * 0.9, pr * 1.1, pr);
    const b = c.createRadialGradient(px - pr * 0.35, py - pr * 0.4, pr * 0.1, px, py, pr);
    b.addColorStop(0, "#fff8d8"); b.addColorStop(0.45, "#f0bd58"); b.addColorStop(1, "#8a5518");
    c.fillStyle = b; oval(c, px, py, pr);
  }
}

function drawBulbs(ctx, g, t, fast) {
  const { bx, by, bw, bh, fr, small } = g;
  const step = small ? 24 : 36, q = small ? 1.7 : 3.4, inset = fr / 2;
  const at = [];
  const nx = Math.round((bw - fr * 3) / step), ny = Math.round((bh - fr * 3) / step);
  for (let i = 0; i <= nx; i++) at.push([bx + fr * 1.5 + ((bw - fr * 3) * i) / nx, by + inset]);
  for (let i = 1; i <= ny; i++) { const y = by + fr * 1.5 + ((bh - fr * 3) * i) / ny; at.push([bx + bw - inset, y], [bx + inset, y]); }
  at.forEach(([x, y], i) => {
    const on = (Math.sin(t * (fast ? 9 : 2.2) + (i % 2) * Math.PI) + 1) / 2;
    ctx.fillStyle = `rgba(255,214,110,${0.1 + 0.3 * on})`; oval(ctx, x, y, q * 2.1);
    ctx.fillStyle = on > 0.5 ? "#fff6cf" : "#ffd98a"; oval(ctx, x, y, q);
  });
}

function drawFunnel(ctx, s, g) {
  const { funnel: f, small } = g;
  const near = s._drag?.type === "load" && s._drag.moved;
  const glow = near ? 0.5 + 0.5 * Math.sin(s._clock * 7) : 0;
  const top = f.y - (small ? 3 : 8), neck = small ? 4.5 : 10;
  if (near || (s._drag?.type !== "load" && wantsBall(s))) {
    ctx.strokeStyle = `rgba(47,217,196,${near ? 0.5 + 0.5 * glow : 0.55})`; ctx.lineWidth = small ? 2 : 3; ctx.setLineDash(small ? [4, 4] : [7, 6]); ctx.lineDashOffset = -s._clock * 14;
    ctx.beginPath(); ctx.ellipse(f.x, top, f.r * (1.28 + glow * 0.12), f.r * 0.5, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  }
  const b = ctx.createLinearGradient(f.x - f.r, 0, f.x + f.r, 0);
  b.addColorStop(0, "#8a5518"); b.addColorStop(0.3, "#ffe3a0"); b.addColorStop(0.6, "#dba045"); b.addColorStop(1, "#6d4012");
  ctx.fillStyle = "#3a1c08"; ctx.beginPath(); ctx.ellipse(f.x, top, f.r, f.r * 0.26, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(f.x - f.r, top); ctx.quadraticCurveTo(f.x, top + f.r * 0.52, f.x + f.r, top); ctx.lineTo(f.x + neck, f.spout - (small ? 3 : 9)); ctx.lineTo(f.x + neck, f.spout); ctx.lineTo(f.x - neck, f.spout); ctx.lineTo(f.x - neck, f.spout - (small ? 3 : 9)); ctx.fill();
  ctx.strokeStyle = "#fff0c0"; ctx.lineWidth = small ? 1 : 2; ctx.beginPath(); ctx.ellipse(f.x, top, f.r, f.r * 0.26, 0, 0, TAU); ctx.stroke();
}
const wantsBall = s => s.task !== "paths" && !s._carry && !busy(s) && !options(s).length && (s.task === "luck" ? s.pick >= 0 && s.tries.length < TRIES : !sum(s.bins));

// ---------- balls in the slots ----------
/** Balls lie in rows of c and c − 1. How high does a heap of `count` stand, when a slot is `width` wide? */
function heapHeight(count, c, width) {
  const d = width / c, rows = (2 * count) / (2 * c - 1);
  return rows <= 1 ? d * rows : d + (rows - 1) * 0.866 * d;
}
/** Where the top of a real heap is: whole rows only. */
function heapTop(count, c, width) {
  const d = width / c, pairs = Math.floor(count / (2 * c - 1)), rest = count % (2 * c - 1);
  const rows = 2 * pairs + (rest ? 1 : 0) + (rest > c ? 1 : 0);
  return rows ? d + (rows - 1) * 0.866 * d : 0;
}
function ballSpot(j, c, width) {
  const d = width / c, pair = Math.floor(j / (2 * c - 1)), r = j % (2 * c - 1);
  const odd = r >= c, m = odd ? c - 1 : c, q = odd ? r - c : r;
  const place = (m - 1) / 2 + (q % 2 ? 1 : -1) * (m % 2 ? Math.ceil(q / 2) : Math.floor(q / 2) + 0.5); // from the middle outwards
  return { x: (odd ? d : d / 2) + place * d - width / 2, y: d / 2 + (2 * pair + (odd ? 1 : 0)) * 0.866 * d };
}

function heap(s, g, bins) {
  const probs = distribution(s.rows, s.p);
  const n = sum(bins);
  const room = g.slotBase - g.slotTop - (g.small ? 13 : 24);
  const most = Math.max(...bins, s.showTheory ? n * Math.max(...probs) : 0, 1);
  const first = Math.max(3, Math.ceil(g.slotW / (g.small ? 11 : 21)));
  let c = first;
  while (heapHeight(most, c, g.slotW) > room) c = Math.max(c + 1, Math.ceil(c * 1.15));
  const key = `${g.w}x${g.h}|${s.rows}|${s.task === "stall"}|${density}`;
  let q = s._pile;
  if (!q || q.key !== key) q = s._pile = { key, c: 0, squash: 1, drawn: [], at: s._clock };
  const dt = clamp(s._clock - q.at, 0, 0.1);
  q.at = s._clock;
  q.squash = 1 + (q.squash - 1) * Math.exp(-7 * dt);
  if (q.falling) { // tipped out: the old heap slides away
    q.falling += dt * 2.6;
    if (q.falling >= 1) { q.falling = 0; q.c = 0; }
    q.unit = c;
    return q;
  }
  const W = Math.ceil(g.inner + 4), H = Math.ceil(g.slotBase - g.slotTop + 4);
  const same = q.c === c && q.canvas && bins.every((b, k) => b >= (q.drawn[k] ?? 0));
  if (!same) {
    if (q.c && q.c < c) q.squash *= heapHeight(most, q.c, g.slotW) / heapHeight(most, c, g.slotW); // keep the tops where they were, then let them settle
    if (q.squash > 3) q.squash = 3;
    q.c = c;
    q.canvas ??= document.createElement("canvas");
    q.canvas.width = Math.ceil(W * density); q.canvas.height = Math.ceil(H * density);
    q.ctx = q.canvas.getContext("2d");
    q.ctx.scale(density, density);
    q.W = W; q.H = H;
    q.drawn = bins.map(() => 0);
  }
  const d = g.slotW / c;
  bins.forEach((b, k) => {
    for (let j = q.drawn[k]; j < b; j++) { const at = ballSpot(j, c, g.slotW); marble(q.ctx, g.x(g.n, k) - g.left + 2 + at.x, H - 1 - at.y, d / 2); }
    q.drawn[k] = b;
  });
  q.unit = c;
  return q;
}
/** Height in px on screen of `count` balls in one slot. */
const tall = (s, g, count) => heapHeight(count, s._pile.unit, g.slotW) * s._pile.squash;

function drawSlots(ctx, s, g, bins) {
  const { small, dx, n, slotBase, slotTop, x } = g;
  const q = heap(s, g, bins);
  const total = sum(bins);
  const probs = distribution(n, s.p);
  if (s.pick >= 0) { // the learner's slot
    const px = x(n, s.pick) - dx / 2;
    ctx.fillStyle = shade(ctx, slotTop, slotBase, "rgba(47,217,196,.05)", "rgba(47,217,196,.24)"); ctx.fillRect(px, g.y(n) - g.dy * 0.4, dx, slotBase - g.y(n) + g.dy * 0.4);
  }
  if (q.canvas) {
    ctx.save();
    rr(ctx, g.left - 2, slotTop - 4, g.inner + 4, slotBase - slotTop + 4, 0); ctx.clip();
    if (q.falling) { ctx.globalAlpha = 1 - q.falling; ctx.drawImage(q.canvas, g.left - 2, slotBase - q.H + 1 + easeOut(q.falling) * q.H * 0.8, q.W, q.H); }
    else ctx.drawImage(q.canvas, g.left - 2, slotBase + 1 - q.H * q.squash, q.W, q.H * q.squash);
    ctx.restore();
  }
  if (s._mine && !q.falling) {
    const at = ballSpot(s._mine.index, q.unit, g.slotW);
    marble(ctx, x(n, s._mine.slot) + at.x, slotBase - at.y * q.squash, Math.max(g.slotW / q.unit / 2, small ? 2.4 : 4), true);
  }
  // the pour before this one, scaled to the same number of balls
  if (s.prev.length && total >= 100) {
    const all = sum(s.prev);
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = small ? 1.2 : 1.8; ctx.setLineDash(small ? [3, 3] : [6, 4]); ctx.beginPath();
    s.prev.forEach((c, k) => { const y = slotBase - tall(s, g, (c / all) * total); ctx.lineTo(x(n, k) - dx / 2, y); ctx.lineTo(x(n, k) + dx / 2, y); });
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (s.showTheory && total) {
    const ys = probs.map(p => slotBase - tall(s, g, p * total));
    ctx.strokeStyle = "rgba(255,210,63,.4)"; ctx.lineWidth = small ? 1.2 : 2; ctx.beginPath(); ys.forEach((y, k) => ctx.lineTo(x(n, k), y)); ctx.stroke();
    ys.forEach((y, k) => {
      const w = dx * 0.43, t = small ? 2 : 3.4;
      ctx.fillStyle = "rgba(40,5,10,.55)"; ctx.fillRect(x(n, k) - w, y - t / 2 - 1, 2 * w, t + 2);
      ctx.fillStyle = THEORY; ctx.fillRect(x(n, k) - w, y - t / 2, 2 * w, t);
    });
  }
  if (!q.falling) bins.forEach((c, k) => {
    if (!c) return;
    const top = slotBase - Math.max(heapTop(c, q.unit, g.slotW) * q.squash, s.showTheory ? tall(s, g, probs[k] * total) + 2 : 0) - (small ? 7 : 12);
    const text = s.task === "luck" || total < 100 ? fmt(c, 0) : pct(c / total, small ? 0 : 1).replace("dưới ", "<");
    fit(ctx, text, x(n, k), top, dx - 2, { size: small ? 10 : 14, weight: 700, color: s._mine?.slot === k ? "#8ff5e6" : PEARL, align: "center", halo: "rgba(35,5,12,.85)" });
  });
}

function drawPlates(ctx, s, g) {
  const { small, dx, n, slotBase, plate, x } = g;
  const chosen = g.tracing ? s.target : s.pick;
  const invite = !g.tracing && s.pick < 0 && s.task === "luck" && !busy(s) && !quizOpen(s);
  const y = slotBase + (small ? 3 : 6), h = plate - (small ? 4 : 7);
  if (invite && !small && sum(s.bins) < 40) for (let k = 0; k <= n; k++) { // an empty flag in every slot asks for a guess
    const a = Math.max(0, Math.sin(s._clock * 2.4 - k * 0.55)) ** 3, fx = x(n, k), fy = lerp(g.slotTop, slotBase, 0.34) - a * 7;
    ctx.strokeStyle = `rgba(47,217,196,${0.4 + 0.5 * a})`; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(fx - 15, fy + 62); ctx.lineTo(fx - 15, fy); ctx.lineTo(fx + 19, fy + 15); ctx.lineTo(fx - 15, fy + 31); ctx.stroke(); ctx.setLineDash([]);
    txt(ctx, "?", fx - 5, fy + 16, { size: 17, weight: 800, color: `rgba(143,245,230,${0.55 + 0.45 * a})`, align: "center" });
  }
  for (let k = 0; k <= n; k++) {
    const on = k === chosen, hot = s._hover === `slot${k}`;
    const beat = invite ? Math.max(0, Math.sin(s._clock * 2.4 - k * 0.55)) ** 6 : 0;
    const w = Math.min(dx - (small ? 3 : 8), 54), lift = beat * (small ? 2 : 4) + (hot ? 1.5 : 0);
    ctx.fillStyle = on ? MINE : hot || beat > 0.3 ? "#fff" : "#f4d9a4";
    rr(ctx, x(n, k) - w / 2, y - lift, w, h, small ? 4 : 7); ctx.fill();
    txt(ctx, String(k), x(n, k), y - lift + h / 2 + 0.5, { size: small ? 11.5 : 16, weight: 800, color: on ? "#053a34" : "#4a1518", align: "center" });
    if (on) { // a pennant marks the guess
      const fx = x(n, k), fy = g.y(n) - g.dy * 0.1, u = small ? 0.62 : 1;
      if (g.tracing ? !s.found.length : sum(s.bins) < 100) {
        line(ctx, "#fff3cf", 2 * u, fx - 9 * u, fy + 24 * u, fx - 9 * u, fy);
        ctx.fillStyle = MINE; ctx.beginPath(); ctx.moveTo(fx - 8 * u, fy); ctx.quadraticCurveTo(fx + 4 * u, fy + 2 * u + Math.sin(s._clock * 4) * 2 * u, fx + 14 * u, fy + 7 * u); ctx.lineTo(fx - 8 * u, fy + 14 * u); ctx.fill();
      }
    }
    if (s.task !== "stall") continue;
    const z = s.prizes[k], ty = slotBase + plate, th = g.tag - (small ? 3 : 5), tw = Math.min(dx - (small ? 2 : 7), 58);
    const drag = s._drag?.type === "tag" && s._drag.k === k;
    ctx.fillStyle = z >= FAIR_PRIZE ? "#ffcf4d" : z > 0 ? "#fbe9c0" : "#9c8478"; rr(ctx, x(n, k) - tw / 2, ty, tw, th, small ? 3 : 6); ctx.fill();
    if (on || drag || hot) { ctx.strokeStyle = MINE; ctx.lineWidth = small ? 1.6 : 2.6; ctx.stroke(); }
    ctx.fillStyle = "rgba(60,15,20,.6)"; oval(ctx, x(n, k), ty + (small ? 2 : 3.5), small ? 1 : 1.8);
    fit(ctx, fmt(z, 0), x(n, k), ty + th / 2 + (small ? 1.5 : 2.5), tw - 3, { size: small ? 10.5 : 15, weight: 800, color: z ? "#5a1210" : "#3a2622", align: "center" });
  }
}

// ---------- balls in the air ----------
const contact = (g, path, i) => {
  let k = 0;
  for (let j = 0; j < i; j++) k += path[j];
  if (i === g.n) return { x: g.x(i, k), y: g.y(i) - g.dy * 0.1 };
  return { x: g.x(i, k) + (path[i] ? 1 : -1) * g.br * 0.4, y: g.y(i) - (g.pr + g.br) * 0.93 }; // it meets the peg a little to the side it will leave on
};
/** Where a ball is at time t (in rows): off one peg, up a little, and down onto the next one of its path. */
function ballAt(g, path, t, rest) {
  if (t < 0) { const f = 1 + t / 0.8, c = contact(g, path, 0); return { x: lerp(g.cx, c.x, f), y: lerp(g.funnel.spout, c.y, f * f) }; }
  const i = Math.min(Math.floor(t), g.n), f = Math.min(1, t - i);
  const a = contact(g, path, i);
  if (i === g.n) return { x: lerp(a.x, rest.x, Math.min(1, f * 1.6)), y: lerp(a.y, rest.y, f * f) };
  const b = contact(g, path, i + 1);
  return { x: lerp(a.x, b.x, f), y: a.y + (b.y - a.y) * (1.5 * f * f - 0.5 * f) };
}

function drawFlight(ctx, s, g, bins) {
  const c = s._pile.unit, d = g.slotW / c;
  const next = [...bins];
  for (const b of s._balls ?? []) {
    const spot = ballSpot(next[b.slot]++, c, g.slotW);
    const rest = { x: g.x(g.n, b.slot) + spot.x, y: g.slotBase - spot.y * s._pile.squash };
    const at = ballAt(g, b.path, b.t, rest);
    b.j ??= rnd(s._clock * 97, b.slot + next[b.slot]) - 0.5;
    if (b.hand) {
      const row = Math.floor(b.t);
      if (row >= 0 && row < g.n && row !== b.row) { b.row = row; b.flash = s._clock; }
      if (b.row >= 0 && b.t < g.n) {
        const k = sum(b.path.slice(0, b.row)), q = clamp(1 - (s._clock - b.flash) * 4, 0, 1);
        ctx.fillStyle = `rgba(255,240,170,${0.55 * q})`; oval(ctx, g.x(b.row, k), g.y(b.row), g.pr * 2.6);
      }
      marble(ctx, at.x, at.y, lerp(g.br, Math.max(d / 2, g.small ? 2.4 : 4), clamp(b.t - g.n, 0, 1)), true);
    } else marble(ctx, at.x + (b.t < g.n ? b.j * g.dx * 0.12 : 0), at.y, clamp(d * 0.62, g.small ? 2 : 3, g.br * 0.85));
  }
}

/** The way the learner's own ball went, with every turn spelled out. */
function drawTrail(ctx, s, g) {
  const b = s._trail;
  if (!b || b.path.length !== g.n || g.tracing) return;
  const end = Math.min(b.t, g.n + 0.001);
  if (end <= 0) return;
  ctx.strokeStyle = "rgba(47,217,196,.8)"; ctx.lineWidth = g.small ? 1.6 : 2.6; ctx.lineCap = ctx.lineJoin = "round"; ctx.setLineDash(g.small ? [1, 4] : [1, 6]);
  ctx.beginPath();
  for (let t = 0; t <= end; t += 0.1) { const at = ballAt(g, b.path, t, { x: 0, y: 0 }); ctx.lineTo(at.x, at.y); }
  ctx.stroke(); ctx.setLineDash([]);
  const r = g.small ? 0 : Math.min(8.5, g.dy * 0.36);
  if (r > 5) for (let i = 0; i < g.n && i < b.t - 0.5; i++) {
    const at = ballAt(g, b.path, i + 0.62, { x: 0, y: 0 });
    ctx.fillStyle = b.path[i] ? MINE : "#f1e3c8"; oval(ctx, at.x, at.y, r);
    txt(ctx, b.path[i] ? "P" : "T", at.x, at.y + 0.5, { size: r * 1.35, weight: 800, color: "#062f2a", align: "center" });
  }
}

function drawPascal(ctx, g, upTo, only) {
  const { small, n } = g;
  for (let i = 0; i <= Math.min(upTo, n); i++) for (let k = 0; k <= i; k++) {
    const slot = i === n, c = choose(i, k);
    if (slot && only) continue;
    const text = fmt(c, 0), size = small ? (n > 8 ? 7.5 : 9) : n > 9 ? 11 : 12.5;
    const x = g.x(i, k), y = slot ? g.y(n) + (small ? 1 : 2) : g.y(i);
    ctx.font = `800 ${size}px ${FONT}`;
    const w = Math.max(ctx.measureText(text).width + (small ? 4 : 8), size * 1.5), h = size * 1.5;
    ctx.fillStyle = slot ? "#fff3cf" : "#f0bd58"; rr(ctx, x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
    txt(ctx, text, x, y + 0.5, { size, weight: 800, color: "#43110f", align: "center" });
  }
}

// ---------- tracing paths ----------
/** The ball being led by hand: on top of the next peg, or under the finger. */
function tracer(s, g) {
  const i = s.trace.length, k = sum(s.trace);
  const home = { x: g.x(i, k), y: g.y(i) - (g.pr + g.br) * 0.95 };
  const d = s._drag;
  if (d?.type !== "tracer") { const f = s._trace; return f ? { x: lerp(f.x, home.x, easeOut(f.t)), y: lerp(f.y, home.y, easeOut(f.t)) } : home; }
  const reach = (g.pr + g.br) * 1.05, x = clamp(d.x, home.x - g.dx * 0.6, home.x + g.dx * 0.6);
  const beside = Math.abs(x - home.x) >= reach * 0.9;
  return { x, y: clamp(d.y, home.y - g.dy * 0.3, beside ? g.y(i) + g.dy * 0.6 : home.y) };
}
/** The finger has moved: pass pegs on the way down, take turns back on the way up. */
function lead(s, api, g, d) {
  for (let guard = 0; guard < 12 && s._drag === d; guard++) {
    const i = s.trace.length, x = g.x(i, sum(s.trace));
    if (i && d.y < g.y(i - 1) - g.dy * 0.15) { s.trace.pop(); continue; }
    if (d.y > g.y(i) + g.dy * 0.28 && Math.abs(d.x - x) > g.dx * 0.1) {
      const last = i === s.traceRows - 1;
      if (last) s._drag = null;
      turnBall(s, api, d.x > x);
      continue;
    }
    break;
  }
}

function pathLine(ctx, g, code, shift, color, width, upTo = g.n) {
  const path = turns(code, g.n);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  let k = 0;
  ctx.moveTo(g.cx + shift, g.y(0) - g.pr - g.br * 0.6);
  for (let i = 0; i < upTo; i++) {
    const x0 = g.x(i, k) + shift, y0 = g.y(i) - g.pr - g.br * 0.6;
    k += path[i];
    const x1 = g.x(i + 1, k) + shift, y1 = (i + 1 === g.n ? g.y(g.n) : g.y(i + 1) - g.pr - g.br * 0.6);
    ctx.bezierCurveTo(x0 + (x1 - x0) * 0.75, y0 - g.dy * 0.06, x1, y0 + (y1 - y0) * 0.35, x1, y1);
  }
  ctx.stroke();
}

function drawPaths(ctx, s, g) {
  const { small, dx, n, slotBase, slotTop, x } = g;
  const mine = foundIn(s, s.target);
  const f = s._traced;
  const colorOf = code => { const all = foundIn(s, slotOf(code)); return RIBBONS[all.indexOf(code) % RIBBONS.length]; };
  s.found.filter(c => slotOf(c) !== s.target).forEach((code, i) => pathLine(ctx, g, code, ((i % 5) - 2) * (small ? 1.2 : 2.4), "rgba(240,215,170,.16)", small ? 1.2 : 2));
  mine.forEach((code, i) => pathLine(ctx, g, code, (i - (mine.length - 1) / 2) * (small ? 2 : 4), colorOf(code), small ? 1.6 : 3));
  if (f && f.t < 1.4) pathLine(ctx, g, f.code, 0, f.fresh ? "#fff" : "#ff8a5c", (small ? 2.4 : 5) * (1 - f.t / 1.6));
  if (s.showPascal) drawPascal(ctx, g, s._fill != null ? s._fill * 6 : n, true);
  // each slot collects the names of the paths that end in it
  const H = Math.min(small ? 14 : 25, (slotBase - slotTop - (small ? 14 : 24)) / Math.max(...Array.from({ length: n + 1 }, (_, k) => choose(n, k))));
  for (let k = 0; k <= n; k++) {
    const list = foundIn(s, k), all = list.length === choose(n, k), w = Math.min(dx - (small ? 5 : 14), small ? 52 : 104);
    list.forEach((code, i) => {
      const born = s._fill != null ? clamp(s._fill * 9 - i * 0.5 - k * 0.4, 0, 1) : 1;
      if (born <= 0) return;
      const pop = f && f.code === code && f.t < 0.4 ? 1 + 0.25 * Math.sin((f.t / 0.4) * Math.PI) : 1;
      const cx = x(n, k), cy = slotBase - (i + 0.5) * H - 1;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(pop, pop); ctx.globalAlpha = born;
      ctx.fillStyle = k === s.target ? RIBBONS[i % RIBBONS.length] : "#cdb48c"; rr(ctx, -w / 2, -H / 2 + 0.8, w, H - 1.6, Math.min(5, H * 0.3)); ctx.fill();
      txt(ctx, spell(turns(code, n)).split("").join(small ? "" : " "), 0, 0.5, { size: Math.min(small ? 9 : 14, H * 0.74), weight: 800, color: "#2c1016", align: "center" });
      ctx.restore();
    });
    if (list.length) txt(ctx, all ? (small ? `${list.length} ✓` : `đủ ${list.length} đường`) : small ? `${list.length}…` : `${list.length} đường, còn nữa`, x(n, k), slotBase - list.length * H - (small ? 7 : 12), { size: small ? 9.5 : 13, weight: 700, color: all ? "#aef5d2" : PEARL, align: "center", halo: "rgba(35,5,12,.85)" });
  }
  const at = tracer(s, g);
  if (s.trace.length) pathLine(ctx, g, s.trace.reduce((a, t, i) => a + (t << i), 0), 0, "rgba(255,255,255,.85)", small ? 1.6 : 2.6, s.trace.length);
  const idle = !s._drag && !s.trace.length && !(f && f.t < 1);
  if (idle || s._hover === "tracer") { ctx.strokeStyle = `rgba(47,217,196,${0.45 + 0.35 * Math.sin(s._clock * 4)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(at.x, at.y, g.br + 5 + Math.sin(s._clock * 4) * 1.5, 0, TAU); ctx.stroke(); }
  if (s._drag?.type === "tracer" || s.trace.length || idle) { // the two ways past the next peg
    const i = s.trace.length, k = sum(s.trace);
    for (const q of [0, 1]) txt(ctx, q ? "P" : "T", g.x(i, k) + (q ? 1 : -1) * g.dx * 0.36, g.y(i) - g.pr, { size: small ? 11 : 17, weight: 800, color: q ? "#8ff5e6" : "#f1e3c8", align: "center", halo: "rgba(35,5,12,.8)" });
  }
  marble(ctx, at.x, at.y, g.br, true);
}

// ---------- the two notes in the upper corners ----------
function drawNotes(ctx, s, g, bins) {
  const { small, card } = g;
  const L = { x: g.left + (small ? 2 : 6), y: card.y, w: card.w, h: card.h };
  const R = { ...L, x: g.left + g.inner - (small ? 2 : 6) - card.w };
  const total = sum(bins);
  const cream = "#ffedc9", soft = "#d9b78e";
  const pad = small ? 6 : 11;
  if (!small) plaque(ctx, L.x, L.y, L.w, L.h);
  plaque(ctx, R.x, R.y, R.w, R.h, small);
  const title = (c, text) => fit(ctx, text, c.x + pad, c.y + (small ? 9 : 16), c.w - 2 * pad, { size: small ? 9.5 : 13.5, weight: 800, color: "#ffcf6b" });
  const row = (c, i, text, color = cream, weight = 600) => fit(ctx, text, c.x + pad, c.y + (small ? 20 + i * 10.5 : 39 + i * 20), c.w - 2 * pad, { size: small ? 9.5 : 13, weight, color });

  if (s.task === "luck") {
    const flying = (s._balls ?? []).some(b => b.hand);
    const chips = (c, y) => {
      for (let i = 0; i < TRIES; i++) {
        const q = (c.w - 2 * pad) / TRIES, cx = c.x + pad + (i + 0.5) * q, r = Math.min(q * 0.43, small ? 8 : 13), t = s.tries[i];
        const hit = t != null && readTry(t).pick === readTry(t).slot;
        ctx.fillStyle = t == null ? "rgba(255,237,201,.1)" : hit ? MINE : "#7d2b35"; oval(ctx, cx, y, r);
        if (t == null) { ctx.strokeStyle = i === s.tries.length && flying ? MINE : "rgba(255,237,201,.4)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, y, r, 0, TAU); ctx.stroke(); }
        else txt(ctx, String(readTry(t).slot), cx, y + 0.5, { size: r * 1.15, weight: 800, color: hit ? "#053a34" : cream, align: "center" });
      }
    };
    if (small) { title(R, s.tries.length ? `Em trúng ${hits(s)}/${s.tries.length} lượt` : "Năm lượt của em"); chips(R, R.y + 25); }
    else {
      title(L, "Năm lượt của em"); chips(L, L.y + 48);
      row(L, 2, s.tries.length ? `Trúng ${hits(s)} trong ${s.tries.length} lượt` : "Chưa thả viên nào", cream, 700);
      row(L, 3, s.tries.length ? "số trong vòng: ô bi rơi" : "chọn ô, rồi thả bi", soft, 500);
      const b = s._trail;
      const seen = b ? clamp(Math.floor(b.t + 0.5), 0, g.n) : 0;
      title(R, b ? "Viên bi của em" : "Số trên ô là gì?");
      if (b) {
        row(R, 0, b.path.slice(0, seen).map(t => (t ? "P" : "T")).join(" ") || "…", "#8ff5e6", 800);
        const k = sum(b.path.slice(0, seen));
        row(R, 1, `rẽ phải (P): ${k} lần`); row(R, 2, `rẽ trái (T): ${seen - k} lần`);
        row(R, 3, b.t > g.n ? `→ vào ô ${b.slot}` : "→ vào ô …", "#ffcf6b", 800);
      } else { row(R, 0, "Số lần bi rẽ phải."); row(R, 1, "Rẽ phải 0 lần: ô 0.", soft, 500); row(R, 2, `Rẽ phải cả ${g.n} lần:`, soft, 500); row(R, 3, `ô ${g.n}.`, soft, 500); }
    }
  } else if (s.task === "law") {
    const gap = maxGap(bins, s.p);
    if (small) {
      title(R, total ? `${fmt(total, 0)} viên` : "Chưa có bi");
      row(R, 0, total ? `Lệch nhất: ${fmt(gap.count, 0)} viên` : "Ô lệch nhiều nhất"); row(R, 1, total ? `= ${points(gap.share, fmt)} điểm %` : "sẽ hiện ở đây", total ? (gap.share <= GAP_GOAL ? "#aef5d2" : "#ffb08a") : soft, 700);
      return;
    }
    if (s.pick >= 0) {
      const p = binomial(g.n, s.pick, s.p), o = total ? bins[s.pick] / total : 0, top = Math.max(p, o, 0.02), k = s.pick;
      title(L, `Riêng ô ${k}`);
      [[o, PEARL, total ? `Đã rơi ${pct(o)}` : "Đã rơi: chưa có"], [p, THEORY, `Lí thuyết ${pct(p)}`]].forEach(([v, color, text], i) => {
        row(L, i * 1.15 - 0.1, text, color, 700);
        ctx.fillStyle = color; rr(ctx, L.x + pad, L.y + 45 + i * 23, Math.max(2, (v / top) * (L.w - 2 * pad)), 3.5, 2); ctx.fill();
      });
      row(L, 2.25, `= ${cnk(g.n, k)}·${fmt(s.p)}${digits(k, SUP)}·${fmt(1 - s.p)}${digits(g.n - k, SUP)}`, soft, 600);
      row(L, 3.2, `${cnk(g.n, k)} = ${choose(g.n, k)} đường tới đây`, "#8ff5e6", 600);
    } else { title(L, "Xem riêng một ô"); row(L, 0, "Chạm vào một ô để so"); row(L, 1, "phần bi đã rơi (trắng)", PEARL); row(L, 2, "với xác suất (vàng)", THEORY); row(L, 3, "của ô đó.", cream); }
    title(R, "Ô lệch nhiều nhất");
    const cols = [0.32, 0.6, 1].map(a => R.x + pad + a * (R.w - 2 * pad));
    ["Số bi", "viên", "điểm %"].forEach((t, i) => fit(ctx, t, cols[i], R.y + 36, 46, { size: 11.5, weight: 600, color: soft, align: "right" }));
    const at = MARKS.map((m, i) => (s.marks[i] && total >= m ? { n: m, ...maxGap(s.marks[i], s.p) } : null)).filter(Boolean);
    if (total && !MARKS.includes(total)) at.push({ ...gap, now: true });
    at.slice(-4).forEach((r, i) => {
      const y = R.y + 53 + i * 16.3, color = r.share <= GAP_GOAL ? "#aef5d2" : cream;
      [fmt(r.n, 0), fmt(r.count, 1), points(r.share, fmt)].forEach((t, j) => fit(ctx, t, cols[j], y, 50, { size: 13, weight: j === 2 ? 800 : 600, color: j === 2 ? color : cream, align: "right" }));
    });
    if (!at.length) { row(R, 1, "Đổ bi vào để xem", soft, 500); row(R, 2, "độ lệch thay đổi.", soft, 500); }
  } else if (s.task === "paths") {
    const c = choose(s.traceRows, s.target), have = foundIn(s, s.target).length;
    const guess = s.pathGuess ? `Em đoán: ${s.pathGuess} đường` : "Em chưa đoán";
    if (small) { title(R, `Tới ô ${s.target}: ${have} đường`); row(R, 0, guess); row(R, 1, have === c ? "đã đủ mọi đường" : "còn đường khác", have === c ? "#aef5d2" : soft, 700); return; }
    title(L, "Đường đang đi");
    const i = s.trace.length;
    row(L, 0, Array.from({ length: s.traceRows }, (_, j) => (j < i ? (s.trace[j] ? "P" : "T") : "–")).join("  "), "#8ff5e6", 800);
    row(L, 1, `rẽ phải (P): ${sum(s.trace)} lần`); row(L, 2, `rẽ trái (T): ${i - sum(s.trace)} lần`); row(L, 3, "số lần P = số của ô", soft, 500);
    title(R, `Đường tới ô ${s.target}`);
    row(R, 0, guess); row(R, 1, `Đã tìm: ${have} đường`, cream, 700);
    row(R, 2, have === c ? "Đủ cả rồi!" : "Còn đường khác", have === c ? "#aef5d2" : soft, 700);
    if (s.showPascal) row(R, 3, "số ở đinh: số đường tới", soft, 500);
  } else {
    const avg = averagePrize(s), m = till(s, bins), shown = s.revealed;
    if (small) {
      title(R, shown ? `Trả TB ${fmt(avg)} / vé ${TICKET}` : `Vé ${TICKET} điểm`);
      row(R, 0, m.guests ? `${fmt(m.guests, 0)} khách` : "Chưa có khách"); row(R, 1, m.guests ? `Quầy ${m.profit < 0 ? "lỗ" : "lãi"} ${fmt(Math.abs(m.profit), 0)}` : "mỗi viên là 1 khách", m.guests ? (m.profit < 0 ? "#ffb08a" : "#aef5d2") : soft, 700);
      return;
    }
    title(L, "Trung bình trả mỗi lượt");
    const x0 = L.x + pad, w = L.w - 2 * pad, top = Math.max(14, avg * 1.08), by = L.y + 56;
    ctx.fillStyle = "rgba(255,237,201,.14)"; rr(ctx, x0, by, w, 16, 4); ctx.fill();
    if (shown) {
      let at = 0;
      s.prizes.forEach((z, k) => {
        const len = ((z * binomial(g.n, k, s.p)) / top) * w;
        ctx.fillStyle = k === s.pick ? MINE : k % 2 ? "#ffcf6b" : "#e08a3c"; ctx.fillRect(x0 + at, by, Math.max(0, len - 0.7), 16);
        at += len;
      });
    } else txt(ctx, "?", x0 + w / 2, by + 8.5, { size: 13, weight: 800, color: cream, align: "center" });
    const tx = x0 + (TICKET / top) * w;
    line(ctx, "#fff", 2, tx, by - 5, tx, by + 21);
    txt(ctx, `vé ${TICKET}`, tx, by - 13, { size: 11.5, weight: 700, color: "#fff", align: "center" });
    row(L, 2.35, shown ? `Σ giải × xác suất = ${fmt(avg)}` : "Mời khách xong sẽ hiện", shown ? cream : soft, 700);
    row(L, 3.3, s.pick >= 0 && shown ? `Ô ${s.pick}: ${s.prizes[s.pick]} × ${pct(binomial(g.n, s.pick, s.p), 2)} = ${fmt(s.prizes[s.pick] * binomial(g.n, s.pick, s.p))}` : shown ? "mỗi khúc màu là một ô" : `giá vé: ${TICKET} điểm`, s.pick >= 0 && shown ? "#8ff5e6" : soft, 600);
    title(R, m.guests ? `${fmt(m.guests, 0)} khách đã chơi` : "Sổ của quầy");
    row(R, 0, `Thu vé: ${fmt(m.taken, 0)}`); row(R, 1, `Trả giải: ${fmt(m.paid, 0)}`);
    row(R, 2, `${m.profit < 0 ? "Lỗ" : "Lãi"}: ${fmt(Math.abs(m.profit), 0)} điểm`, !m.guests ? soft : m.profit < 0 ? "#ffb08a" : "#aef5d2", 800);
    row(R, 3, m.guests ? `trả thật: ${fmt(m.average)} mỗi lượt` : "mỗi viên bi là một khách", soft, 500);
  }
}

// ---------- buttons, tickets, speech ----------
function drawButton(ctx, s, g, b) {
  const { small } = g;
  const hot = s._hover === b.id && !b.off, down = s._press === b.id;
  ctx.save();
  if (b.off) ctx.globalAlpha = 0.45;
  ctx.translate(0, down ? 1.5 : hot ? -1 : 0);
  if (b.kind === "ticket") {
    const on = s.task === b.task, r = small ? 3 : 6;
    ctx.shadowColor = "rgba(10,2,20,.5)"; ctx.shadowBlur = on ? 10 : 4; ctx.shadowOffsetY = 2;
    ctx.fillStyle = on ? shade(ctx, b.y, b.y + b.h, "#ffe08a", "#f7b93e") : hot ? "#fff" : "#f3e3c6";
    ctx.beginPath(); // a paper ticket: a bite out of each short side
    ctx.moveTo(b.x + r, b.y); ctx.lineTo(b.x + b.w - r, b.y); ctx.lineTo(b.x + b.w, b.y + r); ctx.lineTo(b.x + b.w, b.y + b.h / 2 - r); ctx.arc(b.x + b.w, b.y + b.h / 2, r, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(b.x + b.w, b.y + b.h - r); ctx.lineTo(b.x + b.w - r, b.y + b.h); ctx.lineTo(b.x + r, b.y + b.h); ctx.lineTo(b.x, b.y + b.h - r); ctx.lineTo(b.x, b.y + b.h / 2 + r); ctx.arc(b.x, b.y + b.h / 2, r, Math.PI / 2, -Math.PI / 2, true); ctx.lineTo(b.x, b.y + r); ctx.closePath(); ctx.fill();
    ctx.shadowColor = "transparent";
    const q = small ? 17 : 38;
    ctx.strokeStyle = "rgba(90,30,30,.4)"; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(b.x + q, b.y + 3); ctx.lineTo(b.x + q, b.y + b.h - 3); ctx.stroke(); ctx.setLineDash([]);
    txt(ctx, String(b.i + 1), b.x + q / 2 + (small ? 1 : 2), b.y + b.h / 2 + 0.5, { size: small ? 11.5 : 21, weight: 800, color: RED, align: "center" });
    const done = s.done[b.i];
    fit(ctx, TICKETS[b.i][small ? 1 : 0], b.x + q + (small ? 3 : 9), b.y + b.h / 2 + 0.5, b.w - q - (small ? 5 : done ? 42 : 14), { size: small ? 10.5 : 15.5, weight: 700, color: "#3b1420" });
    if (done) { // stamped when its job is finished
      const st = s._stamp?.i === b.i ? clamp(s._stamp.t * 3, 0, 1) : 1, k = 2.4 - 1.4 * easeOut(st), cx = b.x + b.w - (small ? 6 : 25), cy = small ? b.y + 4 : b.y + b.h / 2;
      ctx.translate(cx, cy); ctx.rotate(-0.2); ctx.scale(k, k); ctx.globalAlpha = st;
      ctx.strokeStyle = ctx.fillStyle = GOOD; ctx.lineWidth = small ? 1.3 : 2;
      ctx.beginPath(); ctx.arc(0, 0, small ? 5.5 : 13.5, 0, TAU); if (small) ctx.fill(); else ctx.stroke();
      if (small) line(ctx, "#fff", 1.8, -2.6, 0, -0.6, 2.2, 3, -2.4); else txt(ctx, "XONG", 0, 0.5, { size: 8.2, weight: 800, color: GOOD, align: "center" });
    }
  } else if (b.kind === "option") {
    ctx.shadowColor = "rgba(10,2,16,.6)"; ctx.shadowBlur = hot ? 16 : 9; ctx.shadowOffsetY = 3;
    ctx.fillStyle = b.bad ? "#e8c9bb" : hot ? "#fff" : PAPER; rr(ctx, b.x, b.y, b.w, b.h, small ? 7 : 12); ctx.fill();
    ctx.shadowColor = "transparent"; ctx.strokeStyle = hot ? MINE : GOLD; ctx.lineWidth = hot ? 3 : 1.6; ctx.stroke();
    const cx = b.x + b.w / 2;
    if (b.shape) {
      const n = 7, w = b.w * 0.72, H = b.h * 0.5, y = b.y + b.h * 0.66;
      for (let i = 0; i < n; i++) {
        const v = b.shape === "flat" ? 0.55 : b.shape === "bell" ? [0.06, 0.28, 0.72, 1, 0.72, 0.28, 0.06][i] : 0.5 + 0.42 * Math.sin(Math.floor(s._clock * 1.6) * 2.1 + i * 2.7);
        ctx.fillStyle = i % 2 ? "#c98a4a" : "#dba35f"; rr(ctx, b.x + (b.w - w) / 2 + (i * w) / n + 1, y - H * v, w / n - 2, H * v, 2); ctx.fill();
      }
      ctx.fillStyle = "#7a3b2a"; ctx.fillRect(b.x + (b.w - w) / 2 - 3, y, w + 6, small ? 1.2 : 2);
      fit(ctx, b.text, cx, b.y + b.h * 0.84, b.w - 8, { size: small ? 11 : 15.5, weight: 700, color: INK, align: "center" });
    } else {
      fit(ctx, b.text, cx, b.y + b.h * (b.sub ? 0.36 : 0.52), b.w - 10, { size: small ? 11.5 : 17, weight: 800, color: INK, align: "center" });
      if (b.sub) fit(ctx, b.sub, cx, b.y + b.h * 0.71, b.w - 10, { size: small ? 10 : 13.5, weight: 500, color: "#75505a", align: "center" });
    }
  } else if (b.kind === "round") {
    ctx.shadowColor = "rgba(10,2,16,.5)"; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2;
    ctx.fillStyle = b.off ? "#cdb79a" : hot ? "#fff" : shade(ctx, b.y, b.y + b.h, "#ffe3a0", "#eaa941"); oval(ctx, b.x + b.w / 2, b.y + b.h / 2, b.w / 2);
    ctx.shadowColor = "transparent";
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, q = b.w * 0.22;
    line(ctx, "#5a1518", small ? 2 : 3, cx - q, cy, cx + q, cy);
    if (b.text === "+") line(ctx, "#5a1518", small ? 2 : 3, cx, cy - q, cx, cy + q);
  } else if (b.kind === "turn") {
    ctx.fillStyle = b.value === 1 ? MINE : b.value === 0 ? "#f4e5c9" : "#d8b98c"; rr(ctx, b.x, b.y, b.w, b.h, small ? 7 : 10); ctx.fill();
    ctx.strokeStyle = hot ? "#fff" : "rgba(60,10,20,.4)"; ctx.lineWidth = hot ? 2.5 : 1; ctx.stroke();
    txt(ctx, b.mark, b.x + b.w / 2, b.y + b.h * (small ? 0.38 : 0.36), { size: small ? 14 : 19, weight: 800, color: "#2c1016", align: "center" });
    fit(ctx, b.text, b.x + b.w / 2, b.y + b.h * 0.78, b.w - 3, { size: small ? 8.5 : 12, weight: 600, color: "#2c1016", align: "center" });
  } else {
    ctx.fillStyle = b.on ? THEORY : hot ? "#fff" : "#f4e5c9"; rr(ctx, b.x, b.y, b.w, b.h, small ? 6 : 10); ctx.fill();
    fit(ctx, b.id === "theory" ? `${b.on ? "✓ " : ""}${b.text}` : b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.5, b.w - 6, { size: small ? 10.5 : 14, weight: 700, color: "#3b1420", align: "center" });
  }
  ctx.restore();
}

function drawSpeech(ctx, s, g) {
  const { bubble: b, small } = g;
  const now = talk(s);
  ctx.save(); ctx.shadowColor = "rgba(10,2,20,.45)"; ctx.shadowBlur = small ? 5 : 12; ctx.shadowOffsetY = 2;
  ctx.fillStyle = PAPER; rr(ctx, b.x, b.y, b.w, b.h, small ? 9 : 16); ctx.fill();
  if (!small) { const x = 14 + g.col * 0.5; ctx.beginPath(); ctx.moveTo(x - 4, b.y + b.h - 1); ctx.lineTo(x + 22, b.y + b.h - 1); ctx.lineTo(x, b.y + b.h + 17); ctx.fill(); }
  ctx.restore();
  const color = now.tone === "good" ? GOOD : now.tone === "warn" ? WARN : INK;
  if (small) {
    ctx.save(); rr(ctx, b.x + 3, b.y + 3, 37, b.h - 6, 7); ctx.fillStyle = "#6d2a63"; ctx.fill(); ctx.clip();
    ctx.translate(b.x + 21.5, b.y + 25); ctx.scale(0.33, 0.33); drawHost(ctx, s._clock, now.tone, 0); ctx.restore();
    return block(ctx, now.text, b.x + 45, b.y + b.h / 2 + 0.5, b.w - 50, 3, { size: 12.5, min: 9, weight: 700, color, lead: 1.18, room: b.h - 2 });
  }
  fit(ctx, job(s), b.x + 18, b.y + 14, b.w - 36, { size: 13, weight: 700, color: RED });
  block(ctx, now.text, b.x + 18, b.y + 45, b.w - 36, 2, { size: 17, min: 12, weight: 700, color, lead: 1.2 });
}

function drawFireworks(ctx, g, t) {
  for (let i = 0; i < 6; i++) {
    const f = t - i * 0.28;
    if (f < 0 || f > 1.5) continue;
    const x = g.w * (0.12 + 0.78 * rnd(i, 51)), y = g.h * (0.14 + 0.3 * rnd(i, 52)), R = (g.small ? 46 : 100) * (0.7 + 0.5 * rnd(i, 53)) * easeOut(Math.min(1, f));
    const color = ["#ffd23f", "#2fd9c4", "#ff7d6b", "#ffe9a8", "#c79bff", "#8fe36b"][i];
    ctx.save(); ctx.globalAlpha = clamp(1.5 - f, 0, 1); ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = g.small ? 1.4 : 2.4; ctx.lineCap = "round";
    for (let j = 0; j < 22; j++) {
      const a = (j / 22) * TAU + i, q = R * (0.75 + 0.25 * rnd(j, i)), drop = f * f * (g.small ? 12 : 30);
      ctx.beginPath(); ctx.moveTo(x + q * 0.78 * Math.cos(a), y + q * 0.78 * Math.sin(a) + drop); ctx.lineTo(x + q * Math.cos(a), y + q * Math.sin(a) + drop); ctx.stroke();
      oval(ctx, x + q * Math.cos(a), y + q * Math.sin(a) + drop, g.small ? 1.3 : 2.2);
    }
    ctx.restore();
  }
}

/** The three loads on the counter, on their way to the funnel, tipped over it, or in the learner's hand. */
function drawLoads(ctx, s, g) {
  if (g.tracing) return;
  const over = fromBoard(g, { x: g.funnel.x, y: g.funnel.y });
  const d = s._drag?.type === "load" && s._drag.moved ? s._drag : null;
  LOADS.forEach(([kind, count], i) => {
    const at = shelf(g, i), u = at.u * (g.small && kind === "ball" ? 1.15 : 1);
    const away = (d && LOADS[d.i][0] === kind) || s._carry?.kind === kind || (s._pourer?.kind === kind && !s._pourer.back);
    const hot = s._hover === kind && !s._drag;
    ctx.save(); ctx.translate(at.x, at.y - (hot ? 3 : 0));
    if (!g.small) { ctx.fillStyle = "rgba(40,10,10,.35)"; oval(ctx, 0, 1, 26 * u, 4); }
    ctx.scale(u, u);
    if (kind === "ball") drawLoad(ctx, kind, away ? 0 : 1);
    else if (away) { ctx.globalAlpha = 0.18; drawLoad(ctx, kind, 0); }
    else drawLoad(ctx, kind);
    ctx.restore();
    const text = g.small ? fmt(count, 0) : count === 1 ? "1 viên" : fmt(count, 0);
    txt(ctx, text, at.x, at.y + (g.small ? 7 : 28), { size: g.small ? 9.5 : 14.5, weight: 800, color: "#ffe7b3", align: "center", halo: g.small ? "rgba(30,5,12,.8)" : undefined });
  });
  const draw = (kind, x, y, tip, level, k = kind === "bucket" ? 0.86 : 1) => {
    ctx.save(); ctx.translate(x, y); ctx.scale((g.small ? 0.55 : 1.05) * k, (g.small ? 0.55 : 1.05) * k); ctx.rotate(tip);
    if (kind === "ball") marble(ctx, 0, 0, 12.5, true); else { ctx.translate(0, kind === "cup" ? 20 : 32); drawLoad(ctx, kind, level); }
    ctx.restore();
  };
  if (d) draw(LOADS[d.i][0], d.x, d.y, Math.sin(s._clock * 8) * 0.05, 1);
  const c = s._carry;
  if (c) {
    const from = c.from ?? shelf(g, LOADS.findIndex(l => l[0] === c.kind));
    const f = easeOut(clamp(c.t, 0, 1)), y1 = over.y - (c.kind === "ball" ? 8 : g.small ? 14 : 40);
    draw(c.kind, lerp(from.x, c.back ? shelf(g, c.i).x : over.x, f), lerp(from.y - (c.from ? 0 : 20), c.back ? shelf(g, c.i).y - 20 : y1, f) - Math.sin(Math.PI * f) * (g.small ? 10 : 46), 0, 1);
  }
  const q = s._pourer;
  if (q) {
    const level = clamp(s.pending / q.count, 0, 1), out = q.back ?? 0, i = LOADS.findIndex(l => l[0] === q.kind), home = shelf(g, i);
    const shake = s.pending ? Math.sin(s._clock * 40) * 0.03 : 0;
    const f = easeOut(clamp(out, 0, 1)), side = g.small ? 25 : 62, up = g.small ? 0 : 6;
    const x = lerp(over.x - side, home.x, f), y = lerp(over.y - up, home.y - 20, f);
    if (s.pending) for (let j = 0; j < 7; j++) { const a = (s._clock * 3.2 + j / 7) % 1; marble(ctx, lerp(over.x - side * 0.42, over.x, a) + (rnd(j, Math.floor(s._clock * 3.2 + j / 7)) - 0.5) * 6, lerp(over.y - up - (g.small ? 6 : 14), over.y - 6, a * a), g.small ? 2 : 4); }
    draw(q.kind, x, y, lerp(1.25, 0, f) + shake, level);
  }
}

// ---------- the sim ----------
const isBoard = s => s.task !== "paths";
const guessOf = (key, label, list, names, more) => ({ type: "select", key, label, options: list.map((v, i) => ({ value: v, label: i ? names(v) : "(chưa chọn)" })), onChange: (s, api) => answered(s, api, key), ...more });

mount({
  slug: "xac-suat-galton",
  version: "1.0.0",
  title: "Bảng Galton và phân phối nhị thức",
  hint: "Chạm vào một ô để đoán, kéo viên bi, bát hoặc xô thả vào phễu. Kéo tay nắm bên cạnh bảng để nghiêng bảng. Bốn tấm vé là bốn trò.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    s._tilt += (s.p - s._tilt) * (1 - Math.exp(-10 * dt));
    const c = s._carry;
    if (c && (c.t += dt / (c.back ? 0.28 : 0.42)) >= 1) { s._carry = null; if (!c.back) release(s, api, c.kind); }
    for (const b of advance(s, dt)) if (b.hand) landedByHand(s, api, b);
    const q = s._pourer;
    if (q && !s.pending) { q.back = (q.back ?? 0) + dt / 0.45; if (q.back >= 1) s._pourer = null; }
    if (s._batch && !busy(s)) pourDone(s, api);
    if (s._party != null && (s._party += dt) > 3.4) s._party = null;
    if (s._cheer != null && (s._cheer += dt) > 1.6) s._cheer = null;
    if (s._stamp && (s._stamp.t += dt) > 1) s._stamp = null;
    if (s._spark && (s._spark.t += dt) > 1) s._spark = null;
    if (s._traced && (s._traced.t += dt) > 2) s._traced = null;
    if (s._trace && (s._trace.t += dt / 0.18) >= 1) s._trace = null;
    if (s._fill != null && (s._fill += dt) > 2) s._fill = null;
  },
  controls: [
    { type: "select", key: "task", label: "Chọn vé", options: TASKS.map((value, i) => ({ value, label: `Vé ${i + 1}: ${TICKETS[i][0].toLowerCase()}` })), onChange: s => chooseTask(s, s.task) },
    { type: "stepper", key: "pick", label: "Ô em chọn", min: -1, max: RANGE.rows.max, visible: isBoard, format: v => (v < 0 ? "chưa" : fmt(v, 0)), onChange(s) { say(s, ""); pickSlot(s, s.pick); } },
    guessOf("quiz", "Viên tiếp theo dễ hay khó vào lại ô vừa rồi?", QUIZ, v => `${QUIZ_TEXT[v][0]}, ${QUIZ_TEXT[v][1]}`, { visible: quizOpen, disabled: s => s.quiz === "same" }),
    guessOf("shapeGuess", "Em đoán: đống bi có hình gì?", SHAPES, v => SHAPE_TEXT[v], { visible: s => s.task === "law", disabled: s => sum(s.bins) > 0 || busy(s) || s.prev.length > 0 }),
    guessOf("stallGuess", "Em đoán: đông khách thì quầy lãi hay lỗ?", STALL_GUESSES, v => STALL_TEXT[v].join(", "), { visible: s => s.task === "stall", disabled: s => s.revealed || busy(s) || sum(s.bins) > 0 }),
    { type: "button", label: "Thả 1 viên bi", primary: true, visible: isBoard, action: (s, api) => send(s, api, "ball") },
    { type: "button", label: "Đổ 100 viên", visible: isBoard, action: (s, api) => send(s, api, "cup") },
    { type: "button", label: "Đổ 1.000 viên", visible: isBoard, action: (s, api) => send(s, api, "bucket") },
    { type: "button", label: "Dốc bi ra", visible: isBoard, disabled: s => !sum(s.bins) || busy(s), action: tipOut },
    { type: "slider", key: "prize", label: "Giải của ô em chọn", ...RANGE.prize, unit: "điểm", digits: 0, visible: s => s.task === "stall", disabled: s => s.pick < 0, onChange: (s, api) => changePrize(s, api, s.pick, s.prize) },
    { type: "stepper", key: "target", label: "Tìm đường tới ô", min: 0, max: RANGE.traceRows.max, visible: s => s.task === "paths", onChange(s) { s.target = Math.min(s.target, s.traceRows); s.pathGuess = 0; s._judged.paths = targetDone(s) || s.found.length > 0; s._verdict = ""; say(s, ""); } },
    { type: "stepper", key: "pathGuess", label: "Em đoán có mấy đường", min: 0, max: 20, visible: s => s.task === "paths", disabled: s => s.found.length > 0, format: v => (v ? fmt(v, 0) : "?"), onChange: s => say(s, "") },
    { type: "button", label: "Rẽ trái (T)", visible: s => s.task === "paths", action: (s, api) => turnBall(s, api, 0) },
    { type: "button", label: "Rẽ phải (P)", primary: true, visible: s => s.task === "paths", action: (s, api) => turnBall(s, api, 1) },
    { type: "button", label: "Lùi lại một hàng", visible: s => s.task === "paths", disabled: s => !s.trace.length, action: undo },
    { type: "button", label: "Điền nốt mọi đường", visible: s => s.task === "paths" && targetDone(s) && !allFound(s), action: fill },
    { type: "heading", label: "Chỉnh bảng" },
    { type: "stepper", key: "rows", label: "Số hàng đinh n", ...RANGE.rows, visible: isBoard, onChange: boardChanged },
    { type: "slider", key: "p", label: "Nghiêng bảng: xác suất rẽ phải p", ...RANGE.p, visible: isBoard, onChange: s => boardChanged(s) },
    { type: "stepper", key: "traceRows", label: "Số hàng đinh để dò", ...RANGE.traceRows, visible: s => s.task === "paths", onChange: retrace },
    { type: "checkbox", key: "showTheory", label: "Hiện xác suất lí thuyết (vạch vàng)", visible: isBoard },
    { type: "checkbox", key: "showPascal", label: "Hiện số đường tới mỗi đinh" },
  ],
  readouts: [
    { label: "Số viên bi N", value: s => (isBoard(s) ? fmt(sum(landed(s)), 0) : "–") },
    { label: "Trung bình | np", value: s => { const r = stats(landed(s)); return isBoard(s) ? `${r.n ? fmt(r.mean) : "–"} | ${fmt(theory(s.rows, s.p).mean)}` : "–"; } },
    { label: "Độ lệch chuẩn | √(np(1 − p))", value: s => { const r = stats(landed(s)); return isBoard(s) ? `${r.n ? fmt(r.sd) : "–"} | ${fmt(theory(s.rows, s.p).sd)}` : "–"; } },
    { label: "Ô lệch nhiều nhất", value: s => { const g = maxGap(landed(s), s.p); return isBoard(s) && g.n ? `ô ${g.slot}: ${points(g.share, fmt)} điểm %` : "–"; } },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const stage = stageOf(view), g = geo(stage, s);
      p = onStage(p, stage);
      const h = hit(s, g, p);
      if (!h) return false;
      s._hover = null;
      if (h.type === "button") { s._press = h.id; return true; }
      s._drag = { ...h, x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false, p: s.p, prize: h.type === "tag" ? s.prizes[h.k] : 0 };
      if (h.type === "tracer") say(s, "");
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag, stage = stageOf(view);
      if (!d) return;
      p = onStage(p, stage);
      d.x = p.x; d.y = p.y;
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 5) d.moved = true;
      if (!d.moved) return;
      const g = geo(stage, s);
      if (d.type === "grip") {
        const { min, max, step } = RANGE.p;
        const now = clamp(Math.round((d.p + (d.side * (p.y - d.sy)) / (g.small ? 130 : 220)) / step) / (1 / step), min, max);
        if (Math.abs(now - s.p) > 1e-9) { s.p = Math.round(now * 100) / 100; boardChanged(s); api.sync(); }
      } else if (d.type === "tag") {
        const now = clamp(d.prize + Math.round((d.sy - p.y) / (g.small ? 5 : 7)) * RANGE.prize.step, RANGE.prize.min, RANGE.prize.max);
        if (s.pick !== d.k) pickSlot(s, d.k);
        if (now !== s.prizes[d.k]) { changePrize(s, api, d.k, now, false); api.sync(); }
      } else if (d.type === "tracer") lead(s, api, g, d);
    },
    up(p, s, api, view) {
      const stage = stageOf(view), g = geo(stage, s);
      p = onStage(p, stage);
      if (s._press) {
        const b = buttons(s, g).find(q => q.id === s._press);
        s._press = null;
        if (b && !b.off && over(g, b, p, 6)) press(s, api, b);
        return;
      }
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      if (d.type === "load") {
        const kind = LOADS[d.i][0];
        if (!d.moved) return send(s, api, kind);
        const f = fromBoard(g, g.funnel);
        if (Math.hypot(p.x - f.x, p.y - f.y) < (g.small ? 46 : 92) || (p.y < f.y && Math.abs(p.x - f.x) < (g.small ? 60 : 120))) release(s, api, kind);
        else { s._carry = { kind, i: d.i, t: 0, back: true, from: { x: p.x, y: p.y } }; say(s, "Rơi ra ngoài rồi! Thả vào chiếc phễu đồng ở trên đỉnh bảng nhé.", "warn"); }
      } else if (d.type === "grip") { if (s.p !== d.p) api.emit("param", { key: "p", value: s.p }, "param"); }
      else if (d.type === "tag") {
        if (!d.moved) point(s, api, d.k);
        else if (s.prizes[d.k] !== d.prize) api.emit("param", { key: "prize", value: s.prizes[d.k] }, "param");
      }
      else if (d.type === "slot") { if (slotAt(g, p) === d.k) point(s, api, d.k); }
      else if (d.type === "side") { if (!d.moved) turnBall(s, api, d.right); }
      else if (d.type === "tracer") {
        const at = { x: clamp(d.x, g.left, g.left + g.inner), y: d.y };
        s._trace = { x: at.x, y: clamp(at.y, g.pegTop - 30, g.slotTop), t: 0 };
      }
    },
    hover(p, s, api, view) {
      const stage = stageOf(view), h = s._clock == null ? null : hit(s, geo(stage, s), onStage(p, stage));
      s._hover = h?.id ?? null;
      document.querySelector("canvas").style.cursor = !h ? "" : ["load", "tracer"].includes(h.type) ? "grab" : ["grip", "tag"].includes(h.type) ? "ns-resize" : "pointer";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const stage = stageOf(view), g = geo(stage, s);
    density = (window.devicePixelRatio || 1) * stage.z;
    ctx.save();
    ctx.scale(stage.z, stage.z);
    const { small, w, h } = g;
    const t = s._clock, bins = landed(s), now = talk(s);
    drawFair(ctx, s, g);
    if (!small) {
      const u = g.col / 235, pouring = s.pending > 0;
      ctx.save(); ctx.translate(14 + g.col * 0.42, g.counterY - 262 * u + (s._cheer != null ? -Math.abs(Math.sin(s._cheer * 9)) * 12 * (1 - s._cheer / 1.6) : 0)); ctx.scale(u, u);
      drawHost(ctx, t, s._party != null || s._cheer != null ? "good" : now.tone, pouring || wantsBall(s) ? 1 : 0.2); ctx.restore();
      drawCounter(ctx, s, g);
    }

    // everything on the board turns with it
    ctx.save();
    ctx.translate(g.cx, g.cy); ctx.rotate(g.angle); ctx.translate(-g.cx, -g.cy);
    const m = small ? 14 : 40;
    put(ctx, layer("board", `${g.n}|${s.task === "stall"}|${g.tracing}`, g.bw + 2 * m, g.bh + 2 * m, c => paintBoard(c, g, g.bx - m, g.by - m)), g.bx - m, g.by - m);
    drawBulbs(ctx, g, t, s._party != null);
    const hy = g.by + g.fr + g.header / 2, q = small ? 10 : 15;
    if (!g.tracing) {
      const room = g.bw / 2 - g.fr - g.funnel.r - (small ? 12 : 26);
      fit(ctx, small ? `◀ trái ${fmt(1 - s.p)}` : `◀  rẽ trái: 1 − p = ${fmt(1 - s.p)}`, g.left + (small ? 5 : 12), hy, room, { size: q, weight: 700, color: s.p < 0.499 ? "#fff" : "#f0cf94" });
      fit(ctx, small ? `phải p = ${fmt(s.p)} ▶` : `rẽ phải: p = ${fmt(s.p)}  ▶`, g.left + g.inner - (small ? 5 : 12), hy, room, { size: q, weight: 700, color: s.p > 0.501 ? "#fff" : "#f0cf94", align: "right" });
    } else {
      fit(ctx, "T = rẽ trái", g.left + 12, hy, 160, { size: q, weight: 700, color: "#f1e3c8" });
      fit(ctx, "P = rẽ phải", g.left + g.inner - 12, hy, 160, { size: q, weight: 700, color: "#8ff5e6", align: "right" });
    }
    if (g.tracing) drawPaths(ctx, s, g);
    else {
      drawSlots(ctx, s, g, bins);
      if (s.showPascal) drawPascal(ctx, g, g.n, false);
      drawTrail(ctx, s, g);
      drawFlight(ctx, s, g, bins);
    }
    drawPlates(ctx, s, g);
    drawFunnel(ctx, s, g);
    drawNotes(ctx, s, g, bins);
    if (s._spark) {
      const f = s._spark.t, x = g.x(g.n, s._spark.slot), y = g.slotBase - (small ? 20 : 50);
      ctx.globalAlpha = 1 - f;
      for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, r = easeOut(f) * (small ? 28 : 70); ctx.fillStyle = i % 2 ? MINE : THEORY; oval(ctx, x + r * Math.cos(a), y + r * Math.sin(a) * 0.8, small ? 1.6 : 3.4); }
      ctx.globalAlpha = 1;
    }
    const all = buttons(s, g);
    for (const b of all) if (b.board) drawButton(ctx, s, g, b);
    ctx.restore();

    for (const grip of handles(g)) {
      const on = s._hover === "grip" || s._drag?.type === "grip", r = small ? 10 : 16;
      ctx.save(); ctx.translate(grip.x, grip.y); ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
      const k = ctx.createRadialGradient(-r * 0.3, -r * 0.4, 1, 0, 0, r); k.addColorStop(0, "#fff6d0"); k.addColorStop(0.5, "#f0bd58"); k.addColorStop(1, "#9a611e");
      ctx.fillStyle = k; oval(ctx, 0, 0, on ? r * 1.12 : r); ctx.shadowColor = "transparent";
      for (const v of [-1, 1]) { ctx.fillStyle = "#5a1518"; ctx.beginPath(); ctx.moveTo(-r * 0.34, v * r * 0.2); ctx.lineTo(r * 0.34, v * r * 0.2); ctx.lineTo(0, v * r * 0.68); ctx.fill(); }
      ctx.restore();
    }

    const plaq = rowsPlaque(s, g), rowsNow = g.n;
    plaque(ctx, plaq.x - (small ? 1 : 3), plaq.y - (small ? 1 : 3), plaq.w + (small ? 2 : 6), plaq.h + (small ? 2 : 6), small);
    fit(ctx, small ? `${rowsNow} hàng` : `${rowsNow} hàng đinh`, plaq.x + plaq.w / 2, plaq.y + plaq.h / 2 + 0.5, plaq.w - plaq.h * 2 - 4, { size: small ? 10.5 : 15, weight: 800, color: "#ffe7b3", align: "center" });
    for (const b of all) if (!b.board) drawButton(ctx, s, g, b);
    if (s._party != null) drawFireworks(ctx, g, s._party);
    drawSpeech(ctx, s, g);
    drawLoads(ctx, s, g);

    // show where the waiting ball should go
    if (wantsBall(s) && !s._drag && !small) {
      const i = s.task === "luck" ? 0 : 2, a = shelf(g, i), f = fromBoard(g, g.funnel), at = (t * 0.55) % 1.5;
      if (at < 1) { const e = at * at * (3 - 2 * at), x = lerp(a.x, f.x, e), y = lerp(a.y - 30, f.y - 26, e) - Math.sin(Math.PI * e) * 60; ctx.globalAlpha = 0.75 * Math.sin(Math.PI * at); marble(ctx, x, y, 9, i === 0); ctx.globalAlpha = 1; }
    }

    ctx.fillStyle = "rgba(18,6,26,.78)"; ctx.fillRect(0, h - g.foot, w, g.foot);
    const note = g.tracing ? "Đường vẽ minh họa: mỗi hàng đinh, bi rẽ trái (T) hoặc phải (P) đúng một lần."
      : small ? "Mỗi hạt trong ô là một viên bi, vẽ nhỏ dần. Độ nghiêng chỉ minh họa." : "Mô hình: mỗi đinh là một lần rẽ độc lập, xác suất rẽ phải p. Mỗi hạt trong ô là một viên bi, vẽ nhỏ dần cho vừa. Độ nghiêng của bảng và nhịp rơi chỉ để minh họa.";
    if (small) fit(ctx, job(s), w / 2, h - 15.5, w - 10, { size: 10, weight: 700, color: "#ffcf6b", align: "center" });
    fit(ctx, note, w / 2, small ? h - 5 : h - g.foot / 2 + 0.5, w - 10, { size: small ? 8.5 : 11.5, weight: 500, color: "#e9d3bd", align: "center" });
    ctx.restore();
  },
});
