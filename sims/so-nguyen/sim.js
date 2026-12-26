import { mount, clamp } from "../../kit/v1/kit.js";
import {
  MIN, MAX, MAX_GRAB, KINDS, MISSIONS, GOALS, LOOKS, CASES, CASE_IDS, TREASURE, GULL, STAR,
  initialState, sanitize, height, run, current, compute, asked, plain, term, caseOf, explain, loadText, refusal, counters, arrows,
  putOn, takeOff, addPairs, dropPairs, inStock, goHome, setHome, atHome, newQuestion, setUpQuestion, orderText, otherWay,
  isOpen, closeQuestion, plantFlag, guessChoices, whyWrong, startMission, noteWay, missionMet,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const INK = "#1f2a44";
const PLUS = "#d63a2f"; // up, balloons
const MINUS = "#2b4c96"; // down, weights
const GREEN = "#12805a";
const AMBER = "#a8480a";
const VIOLET = "#7a3fd0"; // the learner's own guess
const TAU = Math.PI * 2;
const ACTIONS = ["quiz", ...GOALS, "none"]; // badges, in the order they are shown
const dirColor = d => (d > 0 ? PLUS : d < 0 ? MINUS : "#5d6b86");
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const nb = t => t.replace(/ /g, "\u00a0"); // a calculation is never broken over two lines

// ---------- small drawing helpers ----------
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const oval = (c, x, y, a, b = a, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); c.fill(); };
const poly = (c, ...p) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); };
const line = (c, color, width, ...p) => { c.strokeStyle = color; c.lineWidth = width; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
const vert = (c, y0, y1, ...stops) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };
const fontOf = (size, weight) => `${weight} ${size}px ${FONT}`;

function txt(c, text, x, y, { size = 14, weight = 500, color = INK, align = "left", halo } = {}) {
  c.font = fontOf(size, weight); c.textAlign = align; c.textBaseline = "middle";
  if (halo) { c.strokeStyle = halo; c.lineWidth = size * 0.28; c.lineJoin = "round"; c.strokeText(text, x, y); }
  c.fillStyle = color; c.fillText(text, x, y);
}
function fitted(c, text, maxW, size, min, weight) {
  for (; size > min; size -= 0.5) { c.font = fontOf(size, weight); if (c.measureText(text).width <= maxW) break; }
  return size;
}
const one = (c, text, x, y, maxW, o) => txt(c, text, x, y, { ...o, size: fitted(c, text, maxW, o.size, o.min ?? 8, o.weight ?? 500) });

function wrap(c, text, maxW) {
  const out = [];
  let row = "";
  for (const word of text.split(" ")) {
    const next = row ? `${row} ${word}` : word;
    if (row && c.measureText(next).width > maxW) { out.push(row); row = word; } else row = next;
  }
  return row ? [...out, row] : out;
}
/** Text over at most `rows` lines, shrunk to fit. y is the top; returns the height used. */
function block(c, text, x, y, maxW, { size, min = 9, rows = 2, weight = 500, lead = 1.28, ...o }) {
  let lines;
  for (; ; size -= 0.5) {
    c.font = fontOf(size, weight);
    lines = wrap(c, text, maxW);
    if (lines.length <= rows || size <= min) break;
  }
  lines.forEach((l, i) => txt(c, l, x, y + size * lead * (i + 0.5), { ...o, size, weight }));
  return lines.length * size * lead;
}

// ---------- layout ----------
function geo(view) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const k = small ? clamp(Math.min(w / 360, h / 385), 0.8, 1.5) : clamp(Math.min(w / 880, h / 750), 0.72, 1.4);
  const q = small
    ? { cliff: 62, rule: 30, lane: 15, half: 45, gap: 7, R: 19, bw: 17.6, rope: 5, top: 69, bottom: 60, deck: 17, m: 5, foot: 13 }
    : { cliff: 142, rule: 58, lane: 44, half: 96, gap: 78, R: 43, bw: 37, rope: 11, top: 131, bottom: 134, deck: 32, m: 14, foot: 24 };
  for (const key of Object.keys(q)) q[key] *= k;
  const u = (h - q.top - q.bottom) / (MAX - MIN); // px per step
  const y0 = q.top + MAX * u;
  const rx = w - q.cliff;
  const cx = rx - q.lane - q.half;
  const col = cx - q.half - q.gap - q.m; // the free column on the left
  const deckY = y0 - q.deck - (small ? 3 : 7) * k; // the pier stands just clear of the waves
  const stand = small ? 47 * k : 100 * k; // height of the goods on the pier
  const bh = q.bw * 1.2;
  return { ...q, small, w, h, k, u, y0, rx, cx, col, deckY, stand, bh, ww: q.bw * 0.94, wh: q.bw * 0.9, y: v => y0 - v * u };
}

/** Where thing i of n sits, measured from the middle of the boat. */
function hookAt(g, kind, i, n) {
  const row = Math.floor(i / 5);
  const inRow = Math.min(5, n - row * 5);
  const x = (i % 5) - (inRow - 1) / 2;
  if (kind === "balloon") return { x: x * g.bw * 0.98, y: -(g.R + g.rope + g.bh * 0.5 + row * g.bh * 0.72) + x * x * g.bh * 0.05 };
  return { x: x * g.ww * 1.05, y: g.R + g.rope + g.wh * 0.6 + row * g.wh * 1.12 - x * x * g.wh * 0.03 };
}
const reach = (g, kind, n) => (n ? Math.abs(hookAt(g, kind, n > 5 ? 5 : 0, n > 5 ? 6 : 1).y) + (kind === "balloon" ? g.bh : g.wh) * 0.6 : g.R + g.rope);
const boatY = (s, g) => g.y(s._y ?? height(s));

/** The four stands on the pier. */
const STANDS = ["balloon", "pair", "weight", "grab"];
const standAt = (g, id) => {
  const wide = (g.col + g.m) / STANDS.length;
  const i = STANDS.indexOf(id);
  return { x: g.m * 0.5 + i * wide, w: wide, cx: g.m * 0.5 + (i + 0.5) * wide, cy: g.deckY - g.stand * 0.46 };
};

const cardBox = g => { // on a tall stage it stays its own size, just above the pier
  const low = g.deckY - g.stand - g.m * (g.small ? 0.6 : 0.4), h = Math.min(low - g.m, (g.small ? 150 : 262) * g.k);
  return { x: g.m, y: low - h, w: g.col, h };
};
const taskBox = g => {
  const y = g.y0 + (g.small ? 6 : 16) * g.k;
  return { x: g.m, y, w: g.col, h: Math.min((g.small ? 190 : 254) * g.k, g.h - g.foot - (g.small ? 1 : 26 * g.k) - y) };
};

/** Buttons drawn in the scene. Each of them also exists in the panel. */
function buttons(s, g) {
  const out = [];
  const b = taskBox(g);
  const pad = (g.small ? 7 : 16) * g.k;
  const wide = (b.w - 2 * pad) / ACTIONS.length;
  const r = Math.min(wide * 0.43, (g.small ? 12.5 : 19) * g.k);
  ACTIONS.forEach((id, i) => out.push({ id: `go-${id}`, kind: "badge", mission: id, x: b.x + pad + (i + 0.5) * wide, y: b.y + pad * 0.7 + r, r }));
  const h = (g.small ? 25 : 40) * g.k;
  const low = b.y + b.h - pad * 0.8 - h;
  if (isOpen(s)) {
    const list = guessChoices(s);
    const gap = (g.small ? 5 : 10) * g.k;
    const bw = (b.w - 2 * pad - gap * (list.length - 1)) / list.length;
    list.forEach((value, i) => out.push({ id: `guess-${value}`, kind: "guess", value, x: b.x + pad + i * (bw + gap), y: low, w: bw, h }));
  } else {
    const next = nextStep(s);
    const both = next && !atHome(s);
    const bw = both ? (b.w - 2 * pad - 6 * g.k) / 2 : Math.min(b.w - 2 * pad, 210 * g.k);
    if (!atHome(s)) out.push({ id: "home", kind: "pill", text: `Về lại ${plain(s.home)}`, x: b.x + pad, y: low, w: bw, h });
    if (next) out.push({ id: "next", kind: "pill", main: true, text: next.text, go: next.go, x: b.x + pad + (both ? bw + 6 * g.k : 0), y: low, w: bw, h });
  }
  if (isOpen(s) && !atHome(s)) {
    const rw = (g.small ? 56 : 104) * g.k, rh = (g.small ? 22 : 34) * g.k;
    out.push({ id: "home", kind: "pill", text: `Về ${plain(s.home)}`, x: b.x + b.w - pad - rw, y: low - rh - (g.small ? 4 : 10) * g.k, w: rw, h: rh });
  }
  return out;
}
const inButton = (b, p, pad = 0) =>
  b.kind === "badge" ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 3 : p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

/** What a round offers when it is over. */
function nextStep(s) {
  if (s.mission === "quiz") return isOpen(s) ? null : { text: "Câu khác", go: "question" };
  if (!GOALS.includes(s.mission) || !missionMet(s) || !s._rest) return null;
  const left = GOALS.filter(id => !s.won.includes(id));
  return left.length ? { text: `Nhiệm vụ ${GOALS.indexOf(left[0]) + 1}`, go: left[0] } : { text: "Đoán câu mới", go: "question" };
}

/** What is under the finger: a stand, the balloons or weights on board, the hull, the gauge. */
function spotAt(s, g, p) {
  const y = boatY(s, g);
  const pad = g.small ? 8 : 6;
  if (p.x > g.rx - 4) return isOpen(s) && p.y > g.y(MAX) - g.u && p.y < g.y(MIN) + g.u ? { at: "gauge" } : null;
  if (p.x > g.cx - g.half - pad && p.x < g.rx) {
    const dy = p.y - y, dx = Math.abs(p.x - g.cx), empty = g.R + (g.small ? 26 : 48) * g.k; // bare hooks answer too
    const wide = n => Math.max((Math.min(5, n) / 2) * g.bw + pad, 26);
    if (Math.abs(dy) <= g.R * 0.92 && dx < g.R * 1.5) return { at: "hull" };
    if (dy < 0 && -dy < Math.max(reach(g, "balloon", s.balloons), empty) + pad && dx < wide(s.balloons)) return { at: "boat", kind: "balloon" };
    if (dy > 0 && dy < Math.max(reach(g, "weight", s.weights), empty) + pad && dx < wide(s.weights)) return { at: "boat", kind: "weight" };
    return null;
  }
  if (p.y > g.deckY - g.stand - 4 && p.y < g.deckY + g.deck + 3) {
    const kind = STANDS.find(id => { const q = standAt(g, id); return p.x >= q.x && p.x < q.x + q.w; });
    if (kind) return { at: "stand", kind };
  }
  return null;
}
/** Close enough to the boat to be hung on it (or put back). */
function nearBoat(s, g, p) {
  const y = boatY(s, g), pad = (g.small ? 16 : 26) * g.k;
  return p.x > g.cx - g.half - pad * 0.6 && p.x < g.rx + 4 && p.y > y - reach(g, "balloon", s.balloons) - pad && p.y < y + reach(g, "weight", s.weights) + pad;
}

// ---------- what the learner does ----------
/** A state that arrives from the host shows its end position at once and reports nothing. */
function wake(s) {
  if (s._y != null) return;
  s._y = height(s);
  s._vy = 0;
  s._rest = true;
  s._clock = 0;
  s._fx = [];
  s._slots = { balloon: [], weight: [] };
}
const shown = (s, kind) => s[KINDS[kind].key] - (s._drag?.at === "boat" && s._drag.moved && s._drag.kind === kind ? s._drag.n : 0);

/** Each thing on board has its own offset from its hook, which eases to nothing. */
function reslot(s, g, kind, n, from) {
  const old = s._slots[kind];
  s._slots[kind] = Array.from({ length: n }, (_, i) => {
    const to = hookAt(g, kind, i, n);
    if (i < old.length) { const was = hookAt(g, kind, i, old.length); return { x: old[i].x + was.x - to.x, y: old[i].y + was.y - to.y }; }
    if (!from) return { x: 0, y: 0 };
    const spread = groupAt(g, kind, i - old.length, n - old.length);
    return { x: from.x + spread.x - g.cx - to.x, y: from.y + spread.y - boatY(s, g) - to.y };
  });
}
const settleSlots = (s, g) => { for (const kind of ["balloon", "weight"]) if (s._slots[kind].length !== shown(s, kind)) reslot(s, g, kind, shown(s, kind)); };

const note = (s, text, tone = "warn") => { s._note = text ? { text, tone, t: 6 } : null; };

/** Something changed by the learner's hand: let the boat move, then judge where it stops. */
function disturb(s) {
  s._rest = false;
  s._pending = true;
  s._wait = 0.6; // s, so that five quick pulls count as one calculation
}
const standPoint = (s, kind) => (s._g ? { x: standAt(s._g, kind).cx, y: standAt(s._g, kind).cy } : null);

function put(s, api, kind, from = standPoint(s, kind)) {
  wake(s);
  const r = kind === "pair" ? addPairs(s, s.grab) : putOn(s, kind, s.grab);
  note(s, refusal(s, "put", kind, r));
  if (r.moved) {
    if (s._g) for (const k of kind === "pair" ? ["balloon", "weight"] : [kind]) reslot(s, s._g, k, s[KINDS[k].key], from && { x: from.x, y: from.y + (kind === "pair" ? (k === "balloon" ? -1 : 1) * s._g.bh * 0.6 : 0) });
    disturb(s);
    if (kind === "pair") s._nudge = null;
    if (kind === "pair") api.emit("pair-added", { count: r.moved, height: height(s) }, "action");
    else api.emit("put-on", { thing: KINDS[kind].unit, count: r.moved, height: height(s) }, "action");
  } else api.emit("move-refused", { move: kind === "pair" ? 3 : kind === "balloon" ? 1 : 2, height: height(s) }, "action");
  api.sync();
}

function take(s, api, kind, from) {
  wake(s);
  const g = s._g;
  const n = s[KINDS[kind].key];
  const start = from ?? (g && n ? { x: g.cx + hookAt(g, kind, n - 1, n).x, y: boatY(s, g) + hookAt(g, kind, n - 1, n).y } : null);
  const r = takeOff(s, kind, s.grab);
  note(s, refusal(s, "take", kind, r));
  if (r.why === "none" && inStock(s, "balloon")) s._nudge = 4; // the zero pair on the pier waves
  if (r.moved) {
    if (g) {
      reslot(s, g, kind, s[KINDS[kind].key]);
      for (let i = 0; i < r.moved; i++) { const q = groupAt(g, kind, i, r.moved); s._fx.push({ what: kind, x: start.x + q.x, y: start.y + q.y, vx: (rnd(i, s._clock) - 0.5) * 40, vy: 0, t: 0, life: 6 }); }
    }
    disturb(s);
    api.emit("taken-off", { thing: KINDS[kind].unit, count: r.moved, height: height(s) }, "action");
  } else api.emit("move-refused", { move: kind === "balloon" ? 4 : 5, height: height(s) }, "action");
  api.sync();
}

function dropPair(s, api) {
  wake(s);
  const g = s._g;
  const r = dropPairs(s, s.grab);
  note(s, r.moved ? `Gỡ ${r.moved} cặp 0: bớt ${r.moved} bóng và ${r.moved} vật nặng, tàu vẫn đứng yên.` : refusal(s, "drop", "pair", r), r.moved ? "info" : "warn");
  if (r.moved) {
    if (g) for (const kind of ["balloon", "weight"]) {
      const p = hookAt(g, kind, 0, 1);
      reslot(s, g, kind, s[KINDS[kind].key]);
      for (let i = 0; i < r.moved; i++) s._fx.push({ what: kind, x: g.cx + p.x + (i - r.moved / 2) * g.bw, y: boatY(s, g) + p.y, vx: 0, vy: 0, t: 0, life: 6 });
    }
    api.emit("pair-removed", { count: r.moved, height: height(s) }, "action");
  } else api.emit("move-refused", { move: 6, height: height(s) }, "action");
  api.sync();
}

function clearRound(s) {
  s._pending = false;
  s._rest = false;
  s._note = null;
  s._party = null;
  s._last = "";
  s._nudge = null;
}
function restart(s, api) {
  wake(s);
  goHome(s);
  if (missionMet(s, "twoways")) s.wayAdd = s.wayTake = false; // both ways done: play it again; one done: keep it
  clearRound(s);
  api.sync();
  api.emit("restarted", { height: s.home }, "action");
}
function ask(s, api) {
  wake(s);
  s.mission = "quiz";
  newQuestion(s);
  setUpQuestion(s);
  clearRound(s);
  api.sync();
  api.emit("new-question", { a: s.qa, b: s.qb, operation: s.qop }, "action");
}
function choose(s, id) {
  wake(s);
  const over = id === "quiz" && ["right", "wrong", "seen"].includes(s.status);
  startMission(s, id);
  if (over) { newQuestion(s); setUpQuestion(s); }
  clearRound(s);
}
function guess(s, api, value) {
  if (!plantFlag(s, value)) return;
  s._flag = 0; // the flag drops in
  s._note = null;
  api.sync();
  api.emit("guessed", { answer: s.answer }, "action");
}

/** The boat has stopped after a change: name the calculation, check the flag, the mission. */
function judge(s, api) {
  s._pending = false;
  const r = run(s);
  if (r) {
    const sig = `${r.a} ${r.sign} ${r.b}`;
    if (s._last !== sig) api.emit("calculation", { a: r.a, b: r.b, operation: r.sign, result: r.result }, "result");
    s._last = sig;
    const kind = caseOf(r);
    if (!s.cases.includes(kind)) {
      s.cases = CASE_IDS.filter(id => id === kind || s.cases.includes(id));
      s._stamp = { kind, t: 0 };
      api.emit("case-found", { case: CASE_IDS.indexOf(kind) + 1, a: r.a, b: r.b, result: r.result }, "goal");
    }
  }
  if (closeQuestion(s)) {
    const c = compute(s.qa, s.qb, s.qop);
    if (s.status === "right") {
      s.solved += 1;
      s._party = { t: 0 };
      api.emit("answered-correctly", { a: c.a, b: c.b, operation: c.sign, result: c.result, solved: s.solved }, "goal");
    } else if (s.status === "wrong") {
      api.emit("wrong-answer", { a: c.a, b: c.b, operation: c.sign, answer: s.answer }, "action");
    }
  }
  noteWay(s);
  if (GOALS.includes(s.mission) && missionMet(s) && !s.won.includes(s.mission)) {
    s.won = GOALS.filter(id => id === s.mission || s.won.includes(id));
    s._party = { t: 0 };
    api.emit("mission-done", { mission: GOALS.indexOf(s.mission) + 1 }, "goal");
  }
  api.sync();
}

function press(s, api, b) {
  if (b.kind === "badge") {
    s.mission = b.mission;
    choose(s, b.mission);
    api.sync();
    api.emit("param", { key: "mission", value: s.mission }, "param");
  } else if (b.kind === "guess") guess(s, api, b.value);
  else if (b.id === "home") restart(s, api);
  else if (b.go === "question") ask(s, api);
  else if (b.go) press(s, api, { kind: "badge", mission: b.go });
}

// ---------- the words in the task panel ----------
function task(s) {
  const done = missionMet(s) && s._rest;
  const r = run(s);
  if (s.mission === "quiz") {
    const c = current(s);
    const ask1 = asked(c.a, c.b, c.sign);
    const big = `${ask1} = ${isOpen(s) ? "?" : plain(c.result)}`;
    if (s.status === "right") return { big, tone: "good", text: `Đúng rồi! Tàu dừng ngay chỗ cờ em cắm.` };
    if (s.status === "wrong") return { big, tone: "warn", text: `Cờ ở ${plain(s.answer)}, tàu dừng ở ${plain(c.result)}. ${whyWrong(s)}` };
    if (s.status === "seen") return { big, tone: "info", text: "Làm xong rồi! Câu sau, em thử cắm cờ đoán trước nhé." };
    const same = r && r.a === c.a && r.sign === c.sign && Math.sign(r.b) === Math.sign(c.b);
    const meaning = `Tàu ở ${plain(c.a)}, ${orderText(s)}.`;
    let text = s.status === "set" ? `Cờ đã cắm ở ${plain(s.answer)}. Giờ làm thử: ${orderText(s)}!` : `${meaning} Em đoán tàu tới số mấy? Chọn để cắm cờ.`;
    const thing = KINDS[c.b > 0 ? "balloon" : "weight"], need = Math.abs(c.b);
    if (c.sign < 0 && s.act === "zero" && r.a === c.a) text = `Tàu vẫn ở ${plain(c.a)}, đã có ${s[thing.key]} ${thing.name}. ${s[thing.key] < need ? `Cần bỏ ${need}.` : `Giờ bỏ ${need} ra xem!`}`;
    else if (same && Math.abs(r.b) < Math.abs(c.b)) text = `Đang làm: ${c.sign > 0 ? "thêm" : "bỏ"} được ${Math.abs(r.b)}/${Math.abs(c.b)}. Tiếp đi!`;
    else if (same && r.b === c.b) text = "Đủ rồi! Xem tàu dừng ở đâu nào…";
    else if (otherWay(s)) text = `Cùng tới ${plain(c.result)}, nhưng bằng ${nb(asked(r.a, r.b, r.sign))}. Giờ quay về, thử ${orderText(s)}.`;
    else if (r && r.a === c.a && r.sign === -c.sign && r.b * c.b < 0 && Math.abs(r.b) < Math.abs(c.b)) text = `Cũng đúng chiều đấy! Nhưng phép tính này bảo ${orderText(s)}. Về ${plain(c.a)} thử nhé.`;
    else if (r && s.act !== "zero" && !same) text = `Đây là phép tính khác. Quay về ${plain(c.a)} rồi ${orderText(s)} nhé.`;
    else if (same) text = `Quá ${Math.abs(c.b)} rồi! Quay về ${plain(c.a)} và làm lại.`;
    return { big, text };
  }
  if (s.mission === "deeper") {
    if (done) return { tone: "good", big: "−7 < −3", text: "Vàng đây rồi! Càng xuống sâu, số càng nhỏ." };
    if (s._rest && height(s) === TREASURE.decoy) return { big: "−3 > −7", text: "Rương này chỉ có sao biển. −3 ở cao hơn nên lớn hơn. Xuống nữa!" };
    return { big: "−3 hay −7 nhỏ hơn?", text: "Vàng ở trong rương có số nhỏ hơn. Cho tàu xuống lấy!" };
  }
  if (s.mission === "opposite") {
    if (done) return { tone: "good", big: "−5 và 5 đối nhau", text: "Gặp rồi! Hai số cùng cách mặt nước 5 bậc, ở hai phía." };
    return { big: "Số đối của −5?", text: s._rest && r ? `${height(s) ? `Số ${plain(height(s))} cách mặt nước ${Math.abs(height(s))} bậc.` : "Tàu đang ở ngay mặt nước."} Số đối của −5 cũng cách 5 bậc, nhưng ở phía bên kia.` : "Hải âu đợi ở đó. Đưa tàu tới gặp bạn ấy nhé!" };
  }
  if (s.mission === "nobuoy") {
    if (done) return { tone: "good", big: "(−4) − (−5) = 1", text: "Không thêm quả bóng nào mà vẫn lên 5 bậc: bỏ vật nặng thì tàu nổi lên!" };
    if (!s.balloons) return { big: "Từ −4 lên 1", text: "Bóng bay mất rồi, tàu không lên tới 1 được nữa. Quay về làm lại nhé." };
    return { big: "Từ −4 lên 1", text: "Kệ hết bóng bay rồi! Làm sao cho tàu nổi lên chỗ ngôi sao?" };
  }
  if (s.mission === "twoways") {
    const rows = [`${s.wayAdd ? "✓" : "1."} Chỉ buộc thêm bóng: ${nb(s.wayAdd ? "2 + 4 = 6" : "2 + ? = 6")}`, `${s.wayTake ? "✓" : "2."} Chỉ bỏ vật nặng: ${nb(s.wayTake ? "2 − (−4) = 6" : "2 − (?) = 6")}`];
    if (done) return { tone: "good", big: "2 − (−4) = 2 + 4", rows, text: "Cùng một chỗ! Bỏ 4 vật nặng cũng như thêm 4 bóng." };
    if (s.wayAdd !== s.wayTake && s._rest && height(s) === STAR.twoways) return { big: "Từ 2 tới 6, hai cách", rows, text: `Được một cách! Về lại 2, thử ${s.wayAdd ? "chỉ bỏ vật nặng" : "chỉ buộc thêm bóng"}.` };
    let text = "Tàu đang ở 2. Ngôi sao ở 6.";
    if (r && s._rest && (r.a !== 2 || r.sign * r.b < 0)) text = "Phải đi thẳng từ 2 lên 6. Về lại 2 rồi thử nhé.";
    else if (s.act === "zero" && s.weights) text = `Có ${s.weights} vật nặng rồi mà tàu vẫn ở 2. Giờ bỏ ra xem!`;
    else if (s.wayAdd && !s.weights) text = "Nhưng trên tàu chưa có vật nặng nào! Làm sao đây?";
    return { big: "Từ 2 tới 6, hai cách", rows, text };
  }
  return { big: "Chơi tự do", text: "Kéo thân tàu để chọn chỗ xuất phát, rồi thêm hoặc bỏ đồ. Tìm đủ 6 kiểu phép tính nhé!" };
}

// ---------- the world ----------
const SKIES = {
  day: { sky: ["#6fbdf2", "#b9e4fb", "#fdf3d9"], sea: ["#3fb9cf", "#1b80b1", "#0d4a80", "#0a2f5c"], sun: "#fff1a8", glow: "rgba(255,240,170,", hill: ["#8fc6c9", "#6fb0a6"], cloud: "rgba(255,255,255,.92)", shade: "rgba(10,60,110,.36)" },
  sunset: { sky: ["#4b4a94", "#e0787f", "#ffcf8f"], sea: ["#4f9db0", "#2f6595", "#263f7c", "#1a2354"], sun: "#ffe0a0", glow: "rgba(255,190,120,", hill: ["#a9668c", "#7c4f82"], cloud: "rgba(255,214,200,.85)", shade: "rgba(40,30,90,.42)" },
  night: { sky: ["#0b1433", "#1f3566", "#51719f"], sea: ["#2b7894", "#15527f", "#0c2f5b", "#081c3f"], sun: "#f6f1d6", glow: "rgba(220,230,255,", hill: ["#33507a", "#24395f"], cloud: "rgba(150,175,215,.5)", shade: "rgba(5,15,50,.5)" },
};
const waveAt = (x, t, a) => Math.sin(x * 0.028 + t * 1.3) * a + Math.sin(x * 0.011 - t * 0.9) * a * 0.7;

let backdrop = null; // sky, sea, cliff: redrawn only when the size or the hour changes
function drawBackdrop(ctx, g, sky) {
  const dpr = ctx.getTransform().a || 1;
  const id = `${g.w}x${g.h}@${dpr}${sky}`;
  if (backdrop?.id !== id) {
    const cv = document.createElement("canvas");
    cv.width = Math.ceil(g.w * dpr); cv.height = Math.ceil(g.h * dpr);
    const c = cv.getContext("2d");
    c.scale(dpr, dpr);
    paintWorld(c, g, SKIES[sky], sky);
    backdrop = { id, cv };
  }
  ctx.drawImage(backdrop.cv, 0, 0, g.w, g.h);
}

function paintWorld(c, g, t, sky) {
  const { w, h, y0, k, small, rx, cx } = g;
  const z = small ? 0.5 : 1;
  c.fillStyle = vert(c, 0, y0, ...t.sky); c.fillRect(0, 0, w, y0 + 2);
  if (sky === "night") for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + rnd(i, 3) * 0.6})`; oval(c, rnd(i, 1) * w, rnd(i, 2) * y0 * 0.8, 0.6 + rnd(i, 4)); }
  const sx = cx - g.half - 14 * k * z, sy = sky === "sunset" ? y0 - 46 * z * k : 62 * z * k;
  const halo = c.createRadialGradient(sx, sy, 4, sx, sy, 170 * z * k);
  halo.addColorStop(0, `${t.glow}.75)`); halo.addColorStop(1, `${t.glow}0)`);
  c.fillStyle = halo; c.fillRect(0, 0, w, y0);
  c.fillStyle = t.sun; oval(c, sx, sy, 27 * z * k);
  if (sky === "night") { c.fillStyle = "rgba(190,195,190,.5)"; oval(c, sx - 8 * z, sy - 5 * z, 5 * z); oval(c, sx + 9 * z, sy + 6 * z, 7 * z); }
  // islands on the horizon
  t.hill.forEach((color, i) => {
    c.fillStyle = color; c.beginPath(); c.moveTo(0, y0);
    for (let x = 0; x <= w; x += 6) c.lineTo(x, y0 - 7 * z * k - Math.max(0, Math.sin(x * 0.012 / z + i * 1.9) * 24 + Math.sin(x * 0.031 / z + i) * 7) * z * k * (1 - i * 0.35));
    c.lineTo(w, y0); c.fill();
  });
  c.fillStyle = vert(c, y0 - 9 * z * k, y0, "rgba(255,255,255,.55)", t.sea[0]); c.fillRect(0, y0 - 9 * z * k, w, 10 * z * k);
  // the sea, cut open
  c.fillStyle = vert(c, y0, h, ...t.sea); c.fillRect(0, y0, w, h - y0);
  c.fillStyle = "rgba(8,40,80,.28)"; // rocks far away
  c.beginPath(); c.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) c.lineTo(x, h - (44 + 30 * Math.sin(x * 0.013 / z) + 14 * Math.sin(x * 0.041 / z)) * z * k);
  c.lineTo(w, h); c.fill();
  // seabed
  const bed = x => h - (26 + 7 * Math.sin(x * 0.02 / z + 1)) * z * k;
  c.fillStyle = vert(c, h - 34 * z * k, h, "#d9c48f", "#a88d5c");
  c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w + 8; x += 8) c.lineTo(x, bed(x)); c.lineTo(w, h); c.fill();
  c.fillStyle = "rgba(20,70,110,.30)"; c.fillRect(0, h - 40 * z * k, w, 40 * z * k);
  c.fillStyle = "rgba(90,70,35,.35)"; for (let i = 0; i < 90; i++) { const x = rnd(i, 8) * w; c.fillRect(x, bed(x) + 5 + rnd(i, 9) * 20 * z, 1.6, 1.2); }
  // coral gardens
  const coral = (x, size, color) => {
    c.strokeStyle = color; c.lineCap = "round";
    const grow = (px, py, a, len, depth) => {
      const qx = px + Math.cos(a) * len, qy = py + Math.sin(a) * len;
      c.lineWidth = depth * 1.9 * size; c.beginPath(); c.moveTo(px, py); c.lineTo(qx, qy); c.stroke();
      if (depth > 1) for (const d of [-0.5, 0.05, 0.55]) grow(qx, qy, a + d, len * 0.72, depth - 1);
    };
    grow(x, bed(x) + 4, -Math.PI / 2, 15 * size, 3);
  };
  const s1 = z * k;
  for (const [f, size, color] of [[0.05, 1.15, "#e8736c"], [0.17, 0.8, "#f0a25a"], [0.33, 1.05, "#c96aa8"], [0.47, 0.75, "#e8736c"], [0.62, 0.9, "#f0a25a"]]) coral(f * w, size * s1, color);
  for (const [f, r, color] of [[0.1, 13, "#7fb58a"], [0.41, 16, "#b58ac0"], [0.55, 11, "#7fb58a"]]) {
    c.fillStyle = color; c.beginPath(); c.arc(f * w, bed(f * w) + 5, r * s1, Math.PI, 0); c.fill();
    c.strokeStyle = "rgba(255,255,255,.3)"; c.lineWidth = 1.2; for (let i = 1; i < 4; i++) { c.beginPath(); c.arc(f * w, bed(f * w) + 5, (r * i * s1) / 4, Math.PI * 1.08, Math.PI * 1.92); c.stroke(); }
  }
  c.fillStyle = "#f3b04a"; c.save(); c.translate(w * 0.255, bed(w * 0.255) + 9 * s1); c.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - 0.4, q = (i % 2 ? 4 : 9.5) * s1; c.lineTo(q * Math.cos(a), q * 0.7 * Math.sin(a)); }
  c.closePath(); c.fill(); c.restore();
  paintCliff(c, g, t, sky);
}

function paintCliff(c, g, t, sky) {
  const { w, h, y0, k, small, rx } = g;
  const z = (small ? 0.5 : 1) * k;
  const top = g.top - (small ? 30 : 56) * k;
  // lighthouse on the top
  const lx = rx + (w - rx) * 0.66, lh = top - 4 * k, lw = lh * 0.22;
  const ray = c.createLinearGradient(lx, 0, lx - 300 * z, 0); ray.addColorStop(0, "rgba(255,240,180,.45)"); ray.addColorStop(1, "rgba(255,240,180,0)");
  c.fillStyle = ray; if (sky !== "day") { poly(c, lx, top - lh * 0.8, lx - 300 * z, top - lh * 1.4, lx - 300 * z, top - lh * 0.2); c.fill(); }
  c.fillStyle = "#fdf8ef"; poly(c, lx - lw, top + 3, lx - lw * 0.66, top - lh * 0.68, lx + lw * 0.66, top - lh * 0.68, lx + lw, top + 3); c.fill();
  c.fillStyle = "#d9483c"; for (const [a, b] of [[0.1, 0.27], [0.44, 0.6]]) { const e = q => lw * (1 - 0.34 * (q / 0.68)); poly(c, lx - e(a), top - lh * a, lx - e(b), top - lh * b, lx + e(b), top - lh * b, lx + e(a), top - lh * a); c.fill(); }
  c.fillStyle = "#33415f"; c.fillRect(lx - lw * 0.85, top - lh * 0.71, lw * 1.7, lh * 0.05);
  c.fillStyle = "#ffe58a"; c.fillRect(lx - lw * 0.5, top - lh * 0.87, lw, lh * 0.17);
  c.fillStyle = "#d9483c"; poly(c, lx - lw * 0.75, top - lh * 0.86, lx, top - lh * 1.02, lx + lw * 0.75, top - lh * 0.86); c.fill();
  // the rock
  const edge = y => rx - (small ? 5 : 11) * k + Math.sin(y * 0.05 / z) * 3 * z + Math.sin(y * 0.017 / z + 2) * 5 * z;
  c.beginPath(); c.moveTo(w + 2, top + 6 * z); c.quadraticCurveTo((rx + w) / 2, top - 6 * z, edge(top) + 8 * z, top + 4 * z);
  for (let y = top + 8 * z; y <= h; y += 6) c.lineTo(edge(y), y);
  c.lineTo(w + 2, h); c.closePath();
  const rock = c.createLinearGradient(rx - 10, 0, w, 0);
  const tones = { day: ["#e0bd92", "#c39a70", "#a27a56"], sunset: ["#dc9d80", "#b0725f", "#80505a"], night: ["#7f86a0", "#62698a", "#474f73"] }[sky];
  tones.forEach((q, i) => rock.addColorStop(i / 2, q));
  c.fillStyle = rock; c.fill();
  c.save(); c.clip();
  for (let i = 0; i < 54; i++) { // facets
    const x = rx - 10 + rnd(i, 11) * (w - rx + 20), y = top + rnd(i, 12) * (h - top), a = (14 + rnd(i, 13) * 34) * z;
    c.fillStyle = rnd(i, 14) > 0.5 ? "rgba(255,240,215,.17)" : "rgba(70,40,30,.13)";
    poly(c, x, y, x + a, y + a * (rnd(i, 15) - 0.35), x + a * 0.75, y + a * 0.8, x - a * 0.2, y + a * 0.55); c.fill();
  }
  for (let y = top + 40 * z; y < h; y += 46 * z) { // layers
    c.strokeStyle = "rgba(80,50,35,.2)"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(rx - 14, y);
    for (let x = rx - 14; x <= w; x += 9) c.lineTo(x, y + Math.sin(x * 0.08 + y) * 3 * z); c.stroke();
  }
  c.fillStyle = vert(c, y0, h, "rgba(24,120,150,.42)", "rgba(8,45,90,.72)"); c.fillRect(rx - 40, y0, w, h - y0);
  c.fillStyle = "rgba(40,95,60,.55)"; for (let x = rx - 12; x < w; x += 5 * z + 2) oval(c, x, y0 + 2, 4 * z + 1, (3 + rnd(x, 5) * 8) * z); // weed at the tide line
  c.restore();
  // grass on the edge
  c.strokeStyle = sky === "night" ? "#4d7a62" : "#6aa644"; c.lineWidth = 2.4 * z + 0.4; c.lineCap = "round";
  for (let x = edge(top) + 6 * z; x < w; x += 5 * z + 1) { c.beginPath(); c.moveTo(x, top + 7 * z); c.quadraticCurveTo(x, top, x + (rnd(x, 2) - 0.5) * 9 * z, top - (4 + rnd(x, 3) * 8) * z); c.stroke(); }
}

/** Everything alive behind the boat: clouds, a gull, fish, light under water. */
function drawLife(ctx, g, t, sky) {
  const { w, h, y0, k, small } = g;
  const z = (small ? 0.5 : 1) * k, p = SKIES[sky];
  ctx.fillStyle = p.cloud;
  for (const [i, y, size] of [[0, 0.16, 1], [1, 0.46, 0.72], [2, 0.74, 0.55]]) {
    const span = w + 200, x = ((rnd(i, 1) * span + t * (5 + i * 2)) % span) - 100, q = size * z * 1.1, cy = y * y0;
    oval(ctx, x, cy, 34 * q, 13 * q); oval(ctx, x - 15 * q, cy - 9 * q, 16 * q, 13 * q); oval(ctx, x + 8 * q, cy - 13 * q, 19 * q, 16 * q);
  }
  const bx = g.cx - g.half * 0.6 + Math.sin(t * 0.35) * 34 * z, by = y0 * 0.5 + Math.sin(t * 0.6) * 10 * z, flap = Math.sin(t * 6) * 5;
  ctx.strokeStyle = sky === "night" ? "#dfe8fa" : "#ffffff"; ctx.lineWidth = 2.6 * z + 0.4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(bx - 14 * z, by - flap * z); ctx.quadraticCurveTo(bx - 5 * z, by - 7 * z, bx, by); ctx.quadraticCurveTo(bx + 5 * z, by - 7 * z, bx + 14 * z, by - flap * z); ctx.stroke();
  // rays of light
  ctx.save(); ctx.beginPath(); ctx.rect(0, y0, g.rx, h - y0); ctx.clip();
  for (let i = 0; i < 6; i++) {
    const x = (0.08 + i * 0.17) * w + Math.sin(t * 0.3 + i) * 14 * z, a = 0.055 + 0.035 * Math.sin(t * 0.7 + i * 1.7);
    const beam = ctx.createLinearGradient(0, y0, 0, y0 + 300 * z); beam.addColorStop(0, `rgba(255,255,235,${a * 2})`); beam.addColorStop(1, "rgba(255,255,235,0)");
    ctx.fillStyle = beam; poly(ctx, x, y0, x + 30 * z, y0, x - 40 * z, y0 + 300 * z, x - 118 * z, y0 + 300 * z); ctx.fill();
  }
  // seaweed sways, fish wander
  for (const f of [0.02, 0.24, 0.385, 0.52, 0.7]) for (let j = 0; j < 3; j++) {
    const x = f * w + j * 8 * z, len = (46 + 22 * rnd(f * 90, j)) * z, sway = Math.sin(t * 0.9 + j + f * 20) * 10 * z;
    ctx.strokeStyle = j % 2 ? "#2f8f6b" : "#46ab74"; ctx.lineWidth = 4 * z; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x, h - 20 * z); ctx.bezierCurveTo(x - 7 * z, h - 20 * z - len * 0.35, x + 9 * z, h - 20 * z - len * 0.65, x + sway, h - 20 * z - len); ctx.stroke();
  }
  const shoal = [["#9fd8f0", "#e8f8ff", 0.22, 17, 0.55], ["#ff7f6e", "#ffe1d4", 0.7, -13, 0.85], ["#7ee0d0", "#e2fff8", 0.84, 11, 0.7], ["#ffb03a", "#fff3d2", 0.92, 20, 0.65]];
  shoal.forEach(([body, belly, depth, speed, size], i) => {
    const span = g.rx + 80, x = ((((rnd(i, 21) * span + t * speed * (small ? 0.5 : 1)) % span) + span) % span) - 40, y = y0 + depth * (h - y0) + Math.sin(t * 1.1 + i) * 6 * z;
    ctx.save(); ctx.translate(x, y); ctx.scale(Math.sign(speed) * size * z * 1.25, size * z * 1.25);
    const tail = Math.sin(t * 7 + i) * 4;
    ctx.fillStyle = body; poly(ctx, -13, 0, -24, -8 + tail, -24, 8 + tail); ctx.fill(); oval(ctx, 0, 0, 16, 10);
    ctx.fillStyle = belly; oval(ctx, 1, 4, 11, 4.6);
    ctx.fillStyle = body; poly(ctx, -4, -8, 3, -15, 6, -8); ctx.fill();
    ctx.fillStyle = "#fff"; oval(ctx, 9, -2.5, 3.4); ctx.fillStyle = INK; oval(ctx, 10, -2.5, 1.7);
    ctx.restore();
  });
  ctx.restore();
}

function drawSurface(ctx, g, t, sky) {
  const { y0, h, k, small, rx, w } = g;
  const a = (small ? 1.3 : 2.6) * k;
  const path = dy => { ctx.beginPath(); ctx.moveTo(-4, y0 + dy + waveAt(0, t, a)); for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, y0 + dy + waveAt(x, t, a)); };
  path(0); ctx.lineTo(w + 4, h); ctx.lineTo(-4, h); ctx.closePath();
  ctx.fillStyle = vert(ctx, y0, h, "rgba(120,225,240,.20)", SKIES[sky].shade); ctx.fill();
  path(0); ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = small ? 1.6 : 2.6; ctx.lineJoin = "round"; ctx.stroke();
  path((small ? 3 : 6) * k); ctx.strokeStyle = "rgba(255,255,255,.28)"; ctx.lineWidth = small ? 1.2 : 2; ctx.stroke();
}

// ---------- things ----------
function drawBalloon(ctx, g, x, y, size = 1, tilt = 0) {
  const a = g.bw * 0.47 * size, b = g.bh * 0.47 * size;
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
  ctx.fillStyle = "#b02a22"; poly(ctx, -a * 0.2, b * 1.14, a * 0.2, b * 1.14, 0, b * 0.9); ctx.fill();
  const f = ctx.createRadialGradient(-a * 0.35, -b * 0.4, a * 0.1, 0, 0, b * 1.15);
  f.addColorStop(0, "#ff9d86"); f.addColorStop(0.45, "#f0564a"); f.addColorStop(1, "#c52f29");
  ctx.fillStyle = f; oval(ctx, 0, 0, a, b);
  ctx.fillStyle = "rgba(255,255,255,.55)"; oval(ctx, -a * 0.42, -b * 0.48, a * 0.16, b * 0.26, 0.5);
  const small = a < 11;
  txt(ctx, small ? "+" : "+1", 0, b * 0.06, { size: a * (small ? 1.5 : 0.95), weight: 800, color: "#fff", align: "center" });
  ctx.restore();
}
function drawWeight(ctx, g, x, y, size = 1, tilt = 0) {
  const a = g.ww * 0.5 * size, b = g.wh * 0.5 * size;
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
  ctx.strokeStyle = "#3a5795"; ctx.lineWidth = a * 0.24; ctx.beginPath(); ctx.arc(0, -b * 0.88, a * 0.32, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-a * 0.6, -b * 0.85); ctx.lineTo(a * 0.6, -b * 0.85); ctx.lineTo(a * 0.94, b * 0.8); ctx.quadraticCurveTo(a * 0.94, b, a * 0.78, b); ctx.lineTo(-a * 0.78, b); ctx.quadraticCurveTo(-a * 0.94, b, -a * 0.94, b * 0.8); ctx.closePath();
  ctx.fillStyle = vert(ctx, -b, b, "#6f8ecb", "#34549a", "#223a72"); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.28)"; poly(ctx, -a * 0.46, -b * 0.7, -a * 0.2, -b * 0.7, -a * 0.42, b * 0.8, -a * 0.72, b * 0.8); ctx.fill();
  const small = a < 11;
  txt(ctx, small ? "−" : "−1", 0, b * 0.12, { size: a * (small ? 1.5 : 0.95), weight: 800, color: "#fff", align: "center" });
  ctx.restore();
}
/** A handful: thing i of n, around the hand. */
function groupAt(g, kind, i, n) {
  const x = (i - (n - 1) / 2) * (n > 3 ? 0.62 : 0.86);
  return kind === "balloon" ? { x: x * g.bw, y: x * x * g.bh * 0.16 - (i % 2) * g.bh * 0.3 * (n > 3) } : { x: x * g.ww, y: -(i % 2) * g.wh * 0.7 * (n > 3) };
}
function drawGroup(ctx, g, kind, n, x, y, size = 1, sway = 0) {
  if (kind === "pair") {
    for (let i = 0; i < n; i++) {
      const px = x + (i - (n - 1) / 2) * g.bw * 0.86 * size * (n > 3 ? 0.75 : 1);
      line(ctx, "#8a6a4a", g.small ? 1 : 1.8, px, y - g.bh * 0.2 * size, px, y + g.wh * 0.4 * size);
      drawWeight(ctx, g, px, y + g.wh * 0.78 * size, 0.92 * size); drawBalloon(ctx, g, px, y - g.bh * 0.56 * size, 0.92 * size, sway);
    }
    return;
  }
  for (let i = n - 1; i >= 0; i--) {
    const q = groupAt(g, kind, i, n);
    if (kind === "balloon") { line(ctx, "rgba(110,80,60,.8)", g.small ? 0.9 : 1.6, x + q.x * size, y + (q.y + g.bh * 0.5) * size, x, y + g.bh * 1.2 * size); drawBalloon(ctx, g, x + q.x * size, y + q.y * size, size, sway + q.x * 0.004); }
    else drawWeight(ctx, g, x + q.x * size, y + q.y * size, size);
  }
}

// heads, drawn in a circle of radius 20
function eyes(ctx, x, y, r, mood, blink) {
  ctx.fillStyle = ctx.strokeStyle = "#2a2233"; ctx.lineCap = "round"; ctx.lineWidth = r * 0.8;
  for (const q of [-x, x]) {
    if (mood === "win") { ctx.beginPath(); ctx.arc(q, y + r * 0.6, r * 1.3, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else if (blink) { ctx.beginPath(); ctx.moveTo(q - r, y); ctx.lineTo(q + r, y); ctx.stroke(); }
    else { oval(ctx, q, y, r, r * (mood === "calm" ? 1.2 : 1.45)); ctx.fillStyle = "#fff"; oval(ctx, q + r * 0.35, y - r * 0.5, r * 0.4); ctx.fillStyle = "#2a2233"; }
  }
}
function mouth(ctx, y, r, mood) {
  if (mood === "up" || mood === "down") { ctx.fillStyle = "#a03044"; oval(ctx, 0, y, r * (mood === "up" ? 1.7 : 1), r * (mood === "up" ? 1.5 : 1.2)); }
  else { ctx.strokeStyle = "#5a3428"; ctx.lineWidth = r * 0.7; ctx.beginPath(); ctx.arc(0, y - r * 1.6, r * 2.2, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke(); }
}
const HEADS = {
  otter(ctx, mood, blink) {
    ctx.fillStyle = "#7a4f33"; oval(ctx, -14, -5, 4.6); oval(ctx, 14, -5, 4.6);
    ctx.fillStyle = vert(ctx, -16, 18, "#a87450", "#83553a"); oval(ctx, 0, 3, 17, 15.5);
    ctx.fillStyle = "#f3dfc4"; oval(ctx, 0, 9.5, 11, 8);
    eyes(ctx, 7.4, 1, 2, mood, blink);
    ctx.fillStyle = "#2a2233"; oval(ctx, 0, 5, 3.4, 2.4);
    mouth(ctx, 11.6, 2, mood);
    ctx.lineCap = "round"; for (const q of [-1, 1]) { line(ctx, "rgba(70,45,30,.6)", 0.9, q * 7, 8, q * 17, 6.5); line(ctx, "rgba(70,45,30,.6)", 0.9, q * 7, 10, q * 16.5, 11.5); }
  },
  cat(ctx, mood, blink) {
    for (const q of [-1, 1]) { ctx.fillStyle = "#e99433"; poly(ctx, q * 16, 0, q * 15, -15, q * 4, -9); ctx.fill(); ctx.fillStyle = "#ffd0c4"; poly(ctx, q * 13.4, -3, q * 13, -11, q * 7.5, -8); ctx.fill(); }
    ctx.fillStyle = vert(ctx, -14, 18, "#fbc062", "#ee9b36"); oval(ctx, 0, 3, 17, 14.5);
    for (const q of [-4, 0, 4]) line(ctx, "#cc7420", 2, q, -10, q * 0.9, -4.5);
    ctx.fillStyle = "#fff1d8"; oval(ctx, 0, 9, 7.6, 5.8);
    eyes(ctx, 7.4, 1.5, 2, mood, blink);
    ctx.fillStyle = "#d8615f"; oval(ctx, 0, 6, 2.3, 1.6);
    mouth(ctx, 11.2, 1.9, mood);
  },
  penguin(ctx, mood, blink) {
    ctx.fillStyle = vert(ctx, -16, 18, "#41506f", "#26314a"); oval(ctx, 0, 3, 17, 16);
    ctx.fillStyle = "#fff"; oval(ctx, -6, 4, 8, 9.5); oval(ctx, 6, 4, 8, 9.5); oval(ctx, 0, 10, 10, 7);
    ctx.fillStyle = "rgba(240,120,110,.4)"; oval(ctx, -10, 8, 2.8, 2); oval(ctx, 10, 8, 2.8, 2);
    eyes(ctx, 6.4, 2, 2, mood, blink);
    ctx.fillStyle = "#f5a623"; poly(ctx, -4, 6, 4, 6, 0, mood === "up" ? 12.5 : 10.5); ctx.fill();
    if (mood === "up") { ctx.fillStyle = "#a03044"; poly(ctx, -2.4, 7, 2.4, 7, 0, 10.6); ctx.fill(); }
  },
};
const HULLS = { yellow: ["#ffe27a", "#f7b81f", "#c98306", "#e8553d"], mint: ["#a8f0dc", "#38bfa0", "#178069", "#f08c2e"], pink: ["#ffc9dc", "#f27aa6", "#bf4275", "#5a6fd6"] };

function drawBoat(ctx, s, g, y) {
  const t = s._clock, z = g.R / 35;
  const [light, mid, dark, trim] = HULLS[s.hull];
  ctx.save(); ctx.translate(g.cx, y); ctx.rotate(clamp(-s._vy * 0.006, -0.09, 0.09) + Math.sin(t * 1.3) * 0.014); ctx.scale(z, z);
  // propeller and fins
  const spin = Math.sin(t * (6 + Math.abs(s._vy) * 5));
  ctx.fillStyle = "#8d99b3"; ctx.fillRect(-62, -3, 14, 6);
  ctx.fillStyle = "#c3ccdd"; oval(ctx, -61, -10 * spin, 4, 11 * Math.abs(spin) + 2); oval(ctx, -61, 10 * spin, 4, 11 * Math.abs(spin) + 2);
  ctx.fillStyle = dark; poly(ctx, -36, -18, -56, -27, -50, 0, -56, 27, -36, 18); ctx.fill();
  // rings that carry balloons and weights
  ctx.strokeStyle = "#5a657c"; ctx.lineWidth = 4; for (const q of [-1, 1]) { ctx.beginPath(); ctx.arc(0, q * 36, 5, 0, TAU); ctx.stroke(); }
  // hull
  ctx.fillStyle = vert(ctx, -34, 34, light, mid, mid, dark); oval(ctx, 0, 0, 50, 34);
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 50, 34, 0, 0, TAU); ctx.clip();
  ctx.fillStyle = trim; ctx.fillRect(-50, 17, 100, 7); ctx.fillStyle = "rgba(255,255,255,.35)"; oval(ctx, -8, -29, 32, 8);
  ctx.restore();
  ctx.fillStyle = "rgba(90,60,10,.45)"; for (const q of [-40, -34, 36, 41]) oval(ctx, q, -4, 1.7);
  // the pointer that reads the gauge
  const tip = (g.rx - g.cx) / z - 3;
  ctx.fillStyle = "#5a657c"; ctx.fillRect(47, -2.2, tip - 58, 4.4);
  ctx.fillStyle = "#33415f"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; poly(ctx, tip - 14, -8, tip, 0, tip - 14, 8); ctx.fill(); ctx.stroke();
  // porthole with the captain
  ctx.fillStyle = "#b07a14"; oval(ctx, 2, 0, 27.5); ctx.fillStyle = "#ffe9a8"; oval(ctx, 2, -1, 25.5); ctx.fillStyle = "#8f620c"; oval(ctx, 2, 0, 23.5);
  ctx.save(); ctx.beginPath(); ctx.arc(2, 0, 22.5, 0, TAU); ctx.clip();
  ctx.fillStyle = vert(ctx, -22, 22, "#d9f4ff", "#8fd0ea"); ctx.fillRect(-22, -23, 48, 46);
  const mood = s._party ? "win" : s._vy > 1.2 ? "up" : s._vy < -1.2 ? "down" : "calm";
  ctx.translate(2, 4.5 - clamp(s._vy * 0.35, -4, 4)); ctx.scale(1.02, 1.02);
  HEADS[s.captain](ctx, mood, t % 4.2 < 0.12);
  // captain's cap
  ctx.fillStyle = "#fff"; oval(ctx, 0, -14.5, 11.5, 6); ctx.fillStyle = "#2b4c96"; ctx.fillRect(-10.5, -13.5, 21, 4.4); ctx.fillStyle = "#1c2f60"; oval(ctx, 0, -9, 9, 2); ctx.fillStyle = "#ffd54a"; oval(ctx, 0, -12, 2);
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,.65)"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(2, 0, 18.5, Math.PI * 1.12, Math.PI * 1.42); ctx.stroke();
  ctx.restore();
}

/** Balloons above, weights below, each on its own string. */
function drawLoad(ctx, s, g, y) {
  const t = s._clock, lean = clamp(-s._vy * 0.7, -7, 7) * (g.small ? 0.5 : 1);
  for (const kind of ["weight", "balloon"]) {
    const up = kind === "balloon";
    const slots = s._slots[kind], n = slots.length;
    const lift = up && s._hot === "balloon" ? 1.06 : !up && s._hot === "weight" ? 1.06 : 1;
    const at = slots.map((o, i) => {
      const q = hookAt(g, kind, i, n);
      return { x: g.cx + q.x + o.x + (up ? Math.sin(t * 1.4 + i * 0.9) * g.bw * 0.05 : lean * 0.4), y: y + q.y + o.y + (up ? lean * 0.6 : 0), far: Math.hypot(o.x, o.y) > g.half };
    });
    const ring = { x: g.cx, y: y + (up ? -1 : 1) * (g.R + 2) };
    for (const p of at) if (!p.far) line(ctx, up ? "rgba(255,255,255,.85)" : "rgba(50,40,60,.7)", g.small ? 0.9 : 1.6, p.x, p.y + (up ? g.bh * 0.52 : -g.wh * 0.62), ring.x, ring.y);
    for (let i = n - 1; i >= 0; i--) (up ? drawBalloon : drawWeight)(ctx, g, at[i].x, at[i].y, lift, up ? (at[i].x - g.cx) * 0.003 : 0);
  }
}

/** Tags beside the load: +2 and −5, the two numbers whose sum is where the boat is. */
function drawTags(ctx, s, g, y) {
  if (g.small) return;
  const tag = (n, kind, color) => {
    const cy = y + (kind === "balloon" ? -1 : 1) * (g.R + g.rope + g.bh * 0.5);
    const x = g.cx - (Math.min(5, n) / 2) * g.bw - 24 * g.k;
    ctx.fillStyle = "rgba(255,255,255,.94)"; rr(ctx, x - 19 * g.k, cy - 13 * g.k, 38 * g.k, 26 * g.k, 9 * g.k); ctx.fill();
    txt(ctx, kind === "balloon" ? `+${n}` : `−${n}`, x, cy + 0.5, { size: 16 * g.k, weight: 800, color, align: "center" });
  };
  const [p, n] = [s._slots.balloon.length, s._slots.weight.length];
  if (p) tag(p, "balloon", PLUS);
  if (n) tag(n, "weight", MINUS);
}

// ---------- the pier ----------
function drawPier(ctx, s, g) {
  const { deckY, k, small, y0 } = g;
  const right = g.col + g.m * (small ? 1.4 : 1.3);
  // posts go down into the water
  for (const f of [0.08, 0.5, 0.92]) {
    const x = right * f, pw = (small ? 6 : 13) * k;
    ctx.fillStyle = vert(ctx, deckY, y0 + 90 * k, "#8a5f3b", "rgba(60,60,80,.75)"); ctx.fillRect(x - pw / 2, deckY, pw, (small ? 44 : 100) * k);
  }
  ctx.fillStyle = vert(ctx, deckY - 6 * k, deckY + 2, "#e2b480", "#c8935c"); poly(ctx, -4, deckY, 6 * k, deckY - (small ? 5 : 10) * k, right - 6 * k, deckY - (small ? 5 : 10) * k, right, deckY); ctx.fill();
  ctx.fillStyle = vert(ctx, deckY, deckY + g.deck, "#b57d49", "#8d5a30"); rr(ctx, -6, deckY, right + 6, g.deck, [0, 3, 5 * k, 0]); ctx.fill();
  ctx.strokeStyle = "rgba(70,40,15,.35)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, deckY + g.deck * 0.5); ctx.lineTo(right, deckY + g.deck * 0.5); ctx.stroke();
  for (const id of STANDS) {
    const q = standAt(g, id);
    const drag = s._drag?.at === "stand" && s._drag.kind === id && s._drag.moved;
    const hot = s._hot === `stand-${id}` && !s._drag;
    const wave = id === "pair" && s._nudge ? Math.abs(Math.sin(s._clock * 5)) : 0;
    const empty = id !== "grab" && !inStock(s, id === "pair" ? "balloon" : id);
    const base = deckY - (small ? 3 : 5) * k;
    if (wave) { ctx.fillStyle = `rgba(255,225,90,${0.35 + 0.4 * wave})`; oval(ctx, q.cx, q.cy, q.w * 0.44, g.stand * 0.5); }
    ctx.fillStyle = "rgba(60,30,10,.25)"; if (!empty) oval(ctx, q.cx, base, q.w * 0.3, (small ? 2 : 4) * k);
    const wide = (id === "weight" ? g.ww : g.bw) * (1 + (s.grab - 1) * (id === "pair" ? (s.grab > 3 ? 0.645 : 0.86) : s.grab > 3 ? 0.62 : 0.86)); // of a handful at size 1
    const size = Math.min((small ? 1.32 : 1.2), (q.w - 4 * k) / wide) * (hot ? 1.06 : 1);
    const lift = (hot ? 3 : 0) * k + wave * (small ? 1.5 : 5) * k;
    if (empty) txt(ctx, "hết", q.cx, base - (small ? 9 : 16) * k, { size: (small ? 11 : 16) * k, weight: 700, color: "#7c2f1f", align: "center", halo: "rgba(255,255,255,.8)" });
    else if (!drag) {
      const sway = Math.sin(s._clock * 1.5 + q.cx) * 0.05;
      if (id === "balloon") drawGroup(ctx, g, "balloon", s.grab, q.cx, base - g.bh * 1.2 * size - lift, size, sway);
      if (id === "weight") drawGroup(ctx, g, "weight", s.grab, q.cx, base - g.wh * 0.5 * size - lift, size);
      if (id === "pair") drawGroup(ctx, g, "pair", s.grab, q.cx, base - g.wh * 1.28 * size * 0.86 - lift, size * 0.86, sway);
    }
    if (id === "grab") { // a sign that says how many go in one hand
      const sw = Math.min(q.w * 0.8, (small ? 40 : 82) * k), sh = (small ? 33 : 62) * k, x = q.cx - sw / 2, y = base - sh - (small ? 6 : 12) * k;
      ctx.fillStyle = "#8a5f3b"; ctx.fillRect(q.cx - 2 * k, y + sh, 4 * k, base - y - sh);
      ctx.fillStyle = hot ? "#fff" : "#fff6e4"; rr(ctx, x, y, sw, sh, 6 * k); ctx.fill(); ctx.strokeStyle = "#a06a38"; ctx.lineWidth = small ? 1.5 : 3; ctx.stroke();
      txt(ctx, small ? "mỗi lần" : "Mỗi lần lấy", q.cx, y + sh * 0.24, { size: (small ? 8.5 : 12.5) * k, weight: 600, color: "#6a4520", align: "center" });
      txt(ctx, String(s.grab), q.cx, y + sh * 0.6, { size: (small ? 15 : 26) * k, weight: 800, color: "#6a4520", align: "center" });
      for (let i = 0; i < MAX_GRAB; i++) { ctx.fillStyle = i < s.grab ? "#c4722a" : "#e4cfae"; oval(ctx, q.cx + (i - 2) * (small ? 5.5 : 11) * k, y + sh * 0.89, (small ? 1.5 : 2.8) * k); }
    }
    const name = { balloon: `Bóng +${s.grab}`, pair: small ? "Cặp 0" : `Cặp 0`, weight: small ? `Nặng −${s.grab}` : `Vật nặng −${s.grab}`, grab: small ? "đổi số" : "chạm để đổi" }[id];
    one(ctx, name, q.cx, deckY + g.deck * 0.52, q.w - 3, { size: (small ? 10.5 : 15) * k, weight: 700, color: empty ? "#e6c7a4" : "#fff", align: "center" });
  }
}

// ---------- the gauge on the cliff ----------
function drawGauge(ctx, s, g) {
  const { rx, rule, u, k, small, y } = g;
  const pad = (small ? 10 : 17) * k;
  const y1 = y(MAX) - pad, y2 = y(MIN) + pad;
  ctx.save(); ctx.shadowColor = "rgba(20,20,50,.4)"; ctx.shadowBlur = 8 * k; ctx.shadowOffsetX = -2;
  ctx.fillStyle = "#fbfaf4"; rr(ctx, rx, y1, rule, y2 - y1, 6 * k); ctx.fill(); ctx.restore();
  ctx.save(); rr(ctx, rx, y1, rule, y2 - y1, 6 * k); ctx.clip();
  for (let v = MIN; v <= MAX; v++) { ctx.fillStyle = v === 0 ? "#ffe07a" : v > 0 ? (v % 2 ? "#ffe9e2" : "#fff6f2") : v % 2 ? "#dde8fa" : "#eef4fd"; ctx.fillRect(rx, y(v) - u / 2, rule, u + 0.5); }
  ctx.restore();
  ctx.strokeStyle = "#5a657c"; ctx.lineWidth = small ? 1.4 : 2.4; rr(ctx, rx, y1, rule, y2 - y1, 6 * k); ctx.stroke();
  for (let v = MIN; v <= MAX; v++) {
    ctx.strokeStyle = v === 0 ? INK : dirColor(v); ctx.lineWidth = v === 0 ? 2.4 : 1.3;
    ctx.beginPath(); ctx.moveTo(rx, y(v)); ctx.lineTo(rx + rule * (v % 5 ? 0.16 : 0.26), y(v)); ctx.stroke();
    const size = Math.min(u * 0.86, (small ? 11 : 16.5) * k);
    txt(ctx, plain(v), rx + rule * 0.6, y(v) + 0.5, { size: v === 0 ? size * 1.15 : size, weight: v % 5 ? 600 : 800, color: v === 0 ? INK : dirColor(v), align: "center" });
  }
  const mid = small ? g.w - 1 : rx + rule / 2, halo = "rgba(255,255,255,.85)", o = { size: (small ? 9.5 : 13.5) * k, weight: 700, align: small ? "right" : "center", halo };
  txt(ctx, "▲ lớn hơn", mid, y1 - (small ? 7 : 12) * k, { ...o, color: PLUS });
  txt(ctx, "▼ nhỏ hơn", mid, y2 + (small ? 8 : 13) * k, { ...o, color: MINUS });
  const sx = (rx + rule + g.w) / 2 + 1;
  if (small) { // in mission 3 the star stands just above the surface
    const at = g.y0 + (s.mission === "nobuoy" ? 9 : -10) * k, o2 = { size: 9 * k, weight: 700, align: "center", halo };
    txt(ctx, "mặt", sx, at, o2); txt(ctx, "nước", sx, at + 10 * k, o2);
  }
  else txt(ctx, "mặt nước", sx, g.y0 + (s.mission === "nobuoy" ? 15 : -13) * k, { size: 14 * k, weight: 700, align: "center", halo });
}

/** The move itself: from where the calculation began to where the boat is now, step by step. */
function drawMove(ctx, s, g) {
  const r = run(s);
  const { rx, rule, lane, small, k, y } = g;
  const now = s._y, v = Math.round(now);
  if (r && r.move) {
    const x = rx - lane * (small ? 0.5 : 0.75), ya = y(r.a), yb = y(now), d = Math.sign(r.move), head = (small ? 7 : 14) * k;
    if (Math.abs(ya - yb) > 2) {
      line(ctx, "rgba(255,255,255,.95)", (small ? 7 : 12) * k, x, ya, x, yb + d * head * 0.8);
      line(ctx, dirColor(d), (small ? 4 : 7) * k, x, ya, x, yb + d * head * 0.8);
      ctx.fillStyle = dirColor(d); ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 1.2 : 2; poly(ctx, x, yb, x - head * 0.72, yb + d * head, x + head * 0.72, yb + d * head); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff"; for (let i = 1; i < Math.abs(now - r.a) - 0.6; i++) oval(ctx, x, y(r.a + d * i), (small ? 1.2 : 2.2) * k);
    }
    ctx.fillStyle = "#fff"; ctx.strokeStyle = INK; ctx.lineWidth = small ? 1.6 : 2.6; ctx.beginPath(); ctx.arc(x, ya, (small ? 3.4 : 6) * k, 0, TAU); ctx.fill(); ctx.stroke();
    if (!small && Math.abs(r.move) > 1 && Math.abs(ya - yb) > 44 * k) {
      const ym = (ya + yb) / 2, tw = 34 * k; ctx.fillStyle = dirColor(d); rr(ctx, x - tw / 2, ym - 12 * k, tw, 24 * k, 8 * k); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
      txt(ctx, `${d > 0 ? "+" : "−"}${Math.abs(r.move)}`, x, ym + 0.5, { size: 15 * k, weight: 800, color: "#fff", align: "center" });
    }
  }
  // the number the pointer reads
  const th = Math.max(g.u * 1.12, (small ? 19 : 33) * k), tw = rule + (small ? 4 : 10) * k, ty = y(now);
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 6; ctx.fillStyle = v === 0 ? GREEN : dirColor(v); rr(ctx, rx - 1, ty - th / 2, tw, th, th * 0.3); ctx.fill(); ctx.restore();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 1.4 : 2.4; rr(ctx, rx - 1, ty - th / 2, tw, th, th * 0.3); ctx.stroke();
  txt(ctx, plain(v), rx - 1 + tw / 2, ty + 1, { size: (small ? 14.5 : 25) * k, weight: 800, color: "#fff", align: "center" });
}

/** Distance from 0, and the number mirrored in the surface. */
function drawDistance(ctx, s, g) {
  const v = height(s);
  if (!s.showDist || g.small || !v || Math.abs(s._y) < 0.6) return;
  const x = g.cx - g.half - 37 * g.k, ya = g.y0, yb = g.y(s._y), c = "#ffffff";
  line(ctx, c, 2, x - 7, ya, x + 7, ya); line(ctx, c, 2, x - 7, yb, x + 7, yb);
  ctx.setLineDash([6, 5]); line(ctx, c, 2, x, ya, x, yb); line(ctx, "rgba(255,255,255,.55)", 1.5, x, yb, g.cx - g.R * 1.9, yb); ctx.setLineDash([]);
  if (!s._rest) return;
  const w = 62 * g.k, h = 38 * g.k, cy = (ya + yb) / 2;
  ctx.fillStyle = "rgba(255,255,255,.95)"; rr(ctx, x - w / 2, cy - h / 2, w, h, 9 * g.k); ctx.fill();
  txt(ctx, `${Math.abs(v)} bậc`, x, cy - 8 * g.k, { size: 13 * g.k, weight: 700, align: "center" });
  txt(ctx, `|${plain(v)}| = ${Math.abs(v)}`, x, cy + 9 * g.k, { size: 12 * g.k, weight: 600, color: "#4a5672", align: "center" });
}

function drawFlag(ctx, s, g) {
  if (s.mission !== "quiz" || s.status === "" || s.status === "seen") return;
  const { rx, rule, k, small } = g;
  const drop = 1 - clamp((s._flag ?? 1) * 4, 0, 1);
  const y = g.y(s.answer) - drop * drop * 40 * k;
  const color = s.status === "right" ? GREEN : s.status === "wrong" ? "#c2590f" : VIOLET;
  const x = rx + rule + (small ? 2 : 5) * k, fw = g.w - x - (small ? 1 : 12) * k, fh = (small ? 17 : 32) * k, wave = Math.sin(s._clock * 3) * 1.5 * k;
  line(ctx, color, small ? 2 : 4, x, y + (small ? 3 : 6) * k, x, y - fh);
  ctx.fillStyle = color; ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 1 : 2;
  ctx.beginPath(); ctx.moveTo(x, y - fh); ctx.quadraticCurveTo(x + fw / 2, y - fh + wave, x + fw, y - fh + 1); ctx.lineTo(x + fw - 5 * k, y - fh / 2); ctx.lineTo(x + fw, y); ctx.quadraticCurveTo(x + fw / 2, y + wave, x, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (small) txt(ctx, plain(s.answer), x + fw / 2 - 1, y - fh / 2 + 0.5, { size: 12.5 * k, weight: 800, color: "#fff", align: "center" });
  else { txt(ctx, "em đoán", x + fw * 0.46, y - fh * 0.73, { size: 11 * k, weight: 600, color: "#fff", align: "center" }); txt(ctx, plain(s.answer), x + fw * 0.46, y - fh * 0.32, { size: 16 * k, weight: 800, color: "#fff", align: "center" }); }
}

/** What waits on the cliff in each mission. */
function drawGoals(ctx, s, g) {
  const z = (g.small ? 0.62 : 1.25) * g.k, x = (g.rx + g.rule + g.w) / 2 + 1, rest = s._rest, v = height(s);
  const ledge = y => { ctx.fillStyle = "#6e5140"; oval(ctx, x, y + 3 * z, 23 * z, 5 * z); ctx.fillStyle = "#94735a"; oval(ctx, x, y + 1 * z, 22 * z, 3.4 * z); };
  if (s.mission === "deeper") for (const level of [TREASURE.decoy, TREASURE.real]) {
    const y = g.y(level) + 8 * z, open = rest && v === level && !s._drag, gold = level === TREASURE.real;
    ledge(y); ctx.save(); ctx.translate(x, y); ctx.scale(z, z);
    if (open && gold) { ctx.fillStyle = "rgba(255,225,100,.45)"; oval(ctx, 0, -14, 30 + Math.sin(s._clock * 4) * 3, 24); }
    if (open) { ctx.fillStyle = "#7a4420"; rr(ctx, -17, -36, 34, 13, [9, 9, 0, 0]); ctx.fill(); ctx.fillStyle = "#3a2010"; ctx.fillRect(-16, -23, 32, 8); }
    if (open && gold) { ctx.fillStyle = "#ffd33d"; for (let i = 0; i < 9; i++) oval(ctx, -12 + (i % 5) * 6, -18 - (i > 4 ? 4 : 0), 4.4); }
    if (open && !gold) { ctx.fillStyle = "#ff9b6a"; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? 4 : 10; ctx.lineTo(q * Math.cos(a), -20 + q * Math.sin(a)); } ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = "#a05f2c"; rr(ctx, -17, -15, 34, 15, 2); ctx.fill();
    if (!open) { ctx.fillStyle = "#8a4e22"; rr(ctx, -17, -25, 34, 12, [9, 9, 0, 0]); ctx.fill(); }
    ctx.fillStyle = "#e8b838"; ctx.fillRect(-12, open ? -15 : -25, 4, open ? 15 : 25); ctx.fillRect(8, open ? -15 : -25, 4, open ? 15 : 25); oval(ctx, 0, -11, 3.6);
    ctx.restore();
  }
  if (s.mission === "opposite" && rest && v === GULL) {
    const y = g.y(GULL) + 9 * z; ledge(y); ctx.save(); ctx.translate(x, y - Math.abs(Math.sin(s._clock * 5)) * 3 * z); ctx.scale(z, z);
    line(ctx, "#f0982e", 2, -3, 0, -3, -6); line(ctx, "#f0982e", 2, 4, 0, 4, -6);
    ctx.fillStyle = "#fff"; oval(ctx, 0, -13, 14, 9, -0.15); oval(ctx, -11, -22, 7.5); ctx.fillStyle = "#9fb0c9"; oval(ctx, 4, -15, 11, 5, 0.25);
    ctx.fillStyle = "#f5a623"; poly(ctx, -17, -23, -26, -20, -17, -19); ctx.fill(); ctx.fillStyle = INK; oval(ctx, -13, -23.5, 1.5);
    ctx.restore();
  }
  if (s.mission in STAR) {
    const y = g.y(STAR[s.mission]), got = rest && missionMet(s), q = (g.small ? 11 : 21) * g.k * (1 + 0.06 * Math.sin(s._clock * 3));
    ctx.fillStyle = `rgba(255,235,130,${got ? 0.6 : 0.35})`; oval(ctx, x, y, q * 1.35);
    ctx.fillStyle = got ? "#ffc400" : "#ffd84d"; ctx.strokeStyle = "#b97f00"; ctx.lineWidth = g.small ? 1 : 2; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, e = i % 2 ? q * 0.46 : q; ctx.lineTo(x + e * Math.cos(a), y + e * Math.sin(a)); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // the mirrored number, once it is no longer the question
  const free = s.mission === "none" || (s.mission === "opposite" && missionMet(s));
  if (s.showDist && free && rest && v) {
    ctx.setLineDash([4, 3]); ctx.strokeStyle = GREEN; ctx.lineWidth = g.small ? 1.6 : 2.4; const e = Math.max(g.u * 0.95, 14 * g.k); rr(ctx, g.rx + g.rule * 0.2, g.y(-v) - e / 2, g.rule * 0.78, e, 6 * g.k); ctx.stroke(); ctx.setLineDash([]);
    if (!g.small) txt(ctx, "số đối", x, g.y(-v), { size: 14 * g.k, weight: 700, color: GREEN, align: "center", halo: "rgba(255,255,255,.85)" });
  }
}

// ---------- the log book: the calculation, its name, why, and the same move on the textbook line ----------
/** What the calculation would be if the thing in the hand were let go here. */
function preview(s, g) {
  const d = s._drag;
  if (!d?.moved || !(d.at === "stand" || d.at === "boat")) return null;
  const near = nearBoat(s, g, d);
  if (near !== (d.at === "stand")) return null;
  const c = { ...s };
  const r = d.kind === "pair" ? addPairs(c, d.n) : d.at === "stand" ? putOn(c, d.kind, d.n) : takeOff(c, d.kind, d.n);
  return r.moved ? run(c) : null;
}

function drawCard(ctx, s, g) {
  const b = cardBox(g), { small, k } = g;
  const pad = (small ? 7 : 18) * k;
  const x = b.x + pad, w = b.w - 2 * pad;
  ctx.save(); ctx.shadowColor = "rgba(20,40,80,.28)"; ctx.shadowBlur = 14 * k; ctx.shadowOffsetY = 4 * k; ctx.fillStyle = "rgba(255,255,255,.97)"; rr(ctx, b.x, b.y, b.w, b.h, (small ? 9 : 16) * k); ctx.fill(); ctx.restore();
  const maybe = preview(s, g);
  const r = maybe ?? run(s);
  const moving = !s._rest && !maybe;
  let y = b.y + (small ? 14 : 31) * k;
  const size = (small ? 18.5 : 36) * k;
  if (r) {
    const parts = [[term(r.a), INK], [` ${r.sign > 0 ? "+" : "−"} ${term(r.b)}`, dirColor(r.move)], [" = ", INK], [maybe || moving ? "?" : plain(r.result), maybe || moving ? VIOLET : INK]];
    const z = fitted(ctx, parts.map(p => p[0]).join(""), w, size, 11, 800);
    let at = x;
    for (const [t, color] of parts) { ctx.font = fontOf(z, 800); const tw = ctx.measureText(t).width; txt(ctx, t, at, y, { size: z, weight: 800, color }); at += tw; }
  } else {
    const n = plain(height(s));
    txt(ctx, "Tàu ở số", x, y, { size: size * 0.62, weight: 700, color: "#4a5672" });
    ctx.font = fontOf(size * 0.62, 700); txt(ctx, n, x + ctx.measureText("Tàu ở số ").width, y, { size, weight: 800, color: height(s) ? dirColor(height(s)) : GREEN });
  }
  y += (small ? 12.5 : 26) * k;
  const stamp = s._stamp && s._stamp.t < 2.4 ? s._stamp : null;
  const o = { size: (small ? 11 : 15.5) * k, min: small ? 9 : 12, rows: small ? 3 : 2, weight: 500, color: "#33415f" };
  if (r) {
    const name = CASES[caseOf(r)];
    const s1 = (small ? 11 : 15) * k;
    txt(ctx, name, x, y + s1 * 0.5, { size: s1, weight: 700, color: GREEN });
    if (stamp && !maybe) { ctx.font = fontOf(s1, 700); const nx = x + ctx.measureText(name).width + 7 * k; ctx.save(); ctx.globalAlpha = clamp(4 - stamp.t * 2, 0, 1); txt(ctx, small ? "★ mới!" : `★ kiểu mới! ${s.cases.length}/6`, nx, y + s1 * 0.5, { size: s1 * 0.9, weight: 800, color: "#b06c00" }); ctx.restore(); }
    y += (small ? 13.5 : 21) * k;
  }
  let text, color = o.color, weight = 500;
  if (s._note && !maybe) { text = s._note.text; color = s._note.tone === "warn" ? AMBER : GREEN; weight = 600; }
  else if (maybe) text = s._drag.at === "boat" ? "Thả ra để bỏ. Tàu sẽ lên hay xuống?" : s._drag.kind === "pair" ? "Thả lên tàu. Thêm cả hai thì tàu đi đâu?" : "Thả lên tàu. Tàu sẽ lên hay xuống?";
  else if (r) text = moving ? "Tàu đang chạy…" : explain(r);
  else {
    const [load, sum] = loadText(s).split(": "), v = height(s);
    text = `${load}: ${nb(sum ?? "")}`;
    if (v && s.showDist) text += small ? `. Cách mặt nước ${Math.abs(v)} bậc: ${nb(`|${plain(v)}| = ${Math.abs(v)}`)}.` : `. Tàu ${v > 0 ? "cao hơn" : "sâu dưới"} mặt nước ${Math.abs(v)} bậc.`;
  }
  block(ctx, text, x, y, w, { ...o, rows: small ? (r ? 3 : 4) : 2, weight, color });
  drawBookLine(ctx, s, g, r, { x, w, y: b.y + b.h - (small ? 16 : 49) * k }, maybe);
  if (!small) one(ctx, "Trục số trong sách: lên là sang phải, xuống là sang trái.", x, b.y + b.h - 15 * k, w, { size: 12.5 * k, color: "#5d6b86" });
}

/** The gauge laid on its side: up becomes right, down becomes left. */
function drawBookLine(ctx, s, g, r, { x, w, y }, maybe) {
  const { small, k } = g;
  const x0 = x + (small ? 5 : 8) * k, unit = (w - (small ? 16 : 26) * k) / (MAX - MIN);
  const X = v => x0 + (v - MIN) * unit;
  const [first, second] = r ? arrows(r.a, r.b, r.sign) : arrows(height(s), 0, 1);
  const a = r || s._rest ? first.to : clamp(s._y, MIN, MAX), end = maybe ? a : s._rest ? second.to : clamp(s._y, MIN, MAX);
  line(ctx, INK, small ? 1.2 : 1.8, x - 2, y, x + w - 2, y); ctx.fillStyle = INK; poly(ctx, x + w + 2, y, x + w - 6 * k, y - 4 * k, x + w - 6 * k, y + 4 * k); ctx.fill();
  const fs = (small ? 9.5 : 12.5) * k;
  const marked = []; // result first, then the start, then 0: a label that would touch an earlier one is left out
  for (const v of [r && !maybe && s._rest ? r.result : Math.round(a), Math.round(a), 0]) if (marked.every(q => q !== v && Math.abs(q - v) * unit > fs * 1.45)) marked.push(v);
  for (let v = MIN; v <= MAX; v++) {
    const m = marked.includes(v);
    ctx.strokeStyle = INK; ctx.lineWidth = v === 0 ? 2.2 : 1; const t = (v % 5 ? 2.5 : 4) * k * (small ? 1 : 1.3); ctx.beginPath(); ctx.moveTo(X(v), y - t); ctx.lineTo(X(v), y + t); ctx.stroke();
    if (m || ((small ? v % 5 === 0 : v % 2 === 0) && !marked.some(q => Math.abs(q - v) * unit < fs * 1.55)))
      txt(ctx, plain(v), X(v) - (v < 0 ? fs * 0.18 : 0), y + (small ? 10 : 16) * k, { size: m ? fs * 1.12 : fs, weight: m ? 800 : 500, color: !m || v === 0 ? "#64718a" : dirColor(v), align: "center" });
  }
  const hop = (from, to, up, color, text) => {
    const h = up * (small ? 8 : 16) * k, d = Math.sign(to - from), head = (small ? 5 : 8) * k;
    if (Math.abs(to - from) * unit < 1.5) return;
    line(ctx, color, (small ? 2.2 : 3.4) * k, X(from), y - h, X(to) - d * head * 0.7, y - h);
    ctx.fillStyle = color; poly(ctx, X(to), y - h, X(to) - d * head, y - h - head * 0.55, X(to) - d * head, y - h + head * 0.55); ctx.fill();
    ctx.setLineDash([2, 3]); line(ctx, "rgba(90,105,140,.6)", 1, X(to), y - h, X(to), y); ctx.setLineDash([]);
    if (!small && Math.abs(to - from) * unit > 26 * k) txt(ctx, text, (X(from) + X(to)) / 2, y - h - 9 * k, { size: 12 * k, weight: 700, color, align: "center", halo: "#fff" });
  };
  hop(first.from, a, 1, "#7b89a6", r ? "" : plain(Math.round(a)));
  if (r && !maybe) hop(a, end, 2, dirColor(r.move), `${r.move > 0 ? "sang phải" : "sang trái"} ${Math.abs(r.move)}`);
  ctx.fillStyle = r ? (Math.round(end) ? dirColor(end) : GREEN) : dirColor(a) ; oval(ctx, X(end), y, (small ? 3 : 5) * k);
}

// ---------- the task panel, under water ----------
function drawTask(ctx, s, g, list) {
  const b = taskBox(g), { small, k } = g;
  const pad = (small ? 7 : 16) * k;
  ctx.fillStyle = "rgba(6,38,78,.80)"; rr(ctx, b.x, b.y, b.w, b.h, (small ? 9 : 16) * k); ctx.fill();
  ctx.strokeStyle = "rgba(160,225,250,.45)"; ctx.lineWidth = 1.4; ctx.stroke();
  const t = task(s);
  const badge = list.find(q => q.kind === "badge");
  let y = badge.y + badge.r + (small ? 5 : 12) * k;
  const tone = { good: "#8df0bd", warn: "#ffd08a", info: "#cfeaff" }[t.tone] ?? "#ffe07a";
  const home = list.find(q => q.id === "home" && q.y < (list.find(o => o.kind === "guess")?.y ?? 0));
  const bs = (small ? 15.5 : 25) * k;
  one(ctx, t.big, b.x + pad, y + bs * 0.6, b.w - 2 * pad, { size: bs, min: 10, weight: 800, color: tone });
  y += bs * 1.28;
  const o = { size: (small ? 11 : 17) * k, min: small ? 9 : 13, weight: 500, color: "#eaf6ff" };
  for (const row of t.rows ?? []) y += block(ctx, row, b.x + pad, y, b.w - 2 * pad, { ...o, rows: 1, weight: 700, color: row.startsWith("✓") ? "#8df0bd" : "#eaf6ff" }) + 1.5 * k;
  if (t.text) block(ctx, t.text, b.x + pad, y, b.w - 2 * pad - (home ? home.w + 5 * k : 0), { ...o, rows: small ? (t.rows ? 2 : 4) : 3 });
  for (const q of list) drawButton(ctx, s, g, q);
}

function drawButton(ctx, s, g, b) {
  const hot = s._hot === b.id, down = s._press === b.id, { k, small } = g;
  ctx.save();
  if (b.kind === "badge") {
    const active = s.mission === b.mission, won = s.won.includes(b.mission), n = GOALS.indexOf(b.mission) + 1;
    ctx.translate(b.x, b.y); if (hot) ctx.scale(1.08, 1.08);
    ctx.fillStyle = active ? "#ffe07a" : won ? "#2f9d73" : "rgba(255,255,255,.16)"; oval(ctx, 0, 0, b.r);
    ctx.strokeStyle = active ? "#fff" : won ? "#8df0bd" : "rgba(255,255,255,.6)"; ctx.lineWidth = active ? 2.4 : 1.4; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.stroke();
    const color = active ? "#4a3000" : "#fff";
    if (n) txt(ctx, String(n), 0, 0.8, { size: b.r * 1.12, weight: 800, color, align: "center" });
    else if (b.mission === "quiz") txt(ctx, "?", 0, 0.8, { size: b.r * 1.2, weight: 800, color, align: "center" });
    else { const q = b.r * 0.5; line(ctx, color, b.r * 0.17, 0, -q, 0, q); line(ctx, color, b.r * 0.17, -q, 0, q, 0); for (const [i, j] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { ctx.fillStyle = color; poly(ctx, i * q * 1.4, j * q * 1.4, i * q * 0.8 + j * q * 0.42, j * q * 0.8 + i * q * 0.42, i * q * 0.8 - j * q * 0.42, j * q * 0.8 - i * q * 0.42); ctx.fill(); } }
    if (won) { const q = b.r * 0.74; ctx.fillStyle = "#1c8a5f"; oval(ctx, q, q, b.r * 0.4); line(ctx, "#fff", b.r * 0.12, q - b.r * 0.18, q, q - b.r * 0.04, q + b.r * 0.15, q + b.r * 0.2, q - b.r * 0.15); }
    ctx.restore();
    return;
  }
  ctx.translate(0, down ? 1.5 : hot ? -1 : 0);
  ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = hot ? 9 : 5; ctx.shadowOffsetY = down ? 1 : 2;
  const chosen = b.kind === "guess" && s.status === "set" && s.answer === b.value;
  ctx.fillStyle = chosen ? VIOLET : b.main ? "#ffd23e" : hot ? "#fff" : "rgba(255,255,255,.95)";
  rr(ctx, b.x, b.y, b.w, b.h, Math.min(b.h / 2, 13 * k)); ctx.fill(); ctx.shadowColor = "transparent";
  if (chosen) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke(); }
  one(ctx, b.kind === "guess" ? plain(b.value) : b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.8, b.w - 8 * k, { size: (b.kind === "guess" ? (small ? 14.5 : 21) : small ? 11.5 : 15.5) * k, weight: b.kind === "guess" ? 800 : 700, color: chosen ? "#fff" : b.kind === "guess" ? VIOLET : INK, align: "center" });
  ctx.restore();
}

/** After the guess, before the first move: a ghost shows what the hand can do. */
function drawHint(ctx, s, g, y) {
  if (s.mission !== "quiz" || s.status !== "set" || !atHome(s) || s._drag || !s._rest) return;
  const c = current(s), kind = c.b > 0 ? "balloon" : "weight", n = s[KINDS[kind].key];
  if (c.sign < 0 && !n) return; // nothing to take off yet: that is for the learner to find out
  const dy = (kind === "balloon" ? -1 : 1) * (g.R + g.rope + g.bh * 0.6);
  const on = { x: g.cx, y: y + dy }, off = { x: g.cx - g.half * 0.95, y: y + dy * 1.3 + (kind === "balloon" ? -1 : 1) * g.R * 1.1 };
  const [from, to] = c.sign > 0 ? [standPoint(s, kind), { x: g.cx, y }] : [on, off];
  const t = (s._clock * 0.6) % 1, q = clamp(t * 1.5, 0, 1), e = q * q * (3 - 2 * q), at = v => ({ x: from.x + (to.x - from.x) * v, y: from.y + (to.y - from.y) * v - Math.sin(Math.PI * v) * 14 * g.k });
  ctx.save();
  ctx.setLineDash([2, 7]); ctx.strokeStyle = "rgba(255,236,130,.95)"; ctx.lineWidth = g.small ? 2 : 3.4; ctx.lineCap = "round"; ctx.beginPath();
  for (let i = 0; i <= 12; i++) { const p = at(i / 12); ctx.lineTo(p.x, p.y); } ctx.stroke(); ctx.setLineDash([]);
  const p = at(e);
  ctx.globalAlpha = 0.85 * Math.min(1, (1 - t) * 5, t * 8);
  (kind === "balloon" ? drawBalloon : drawWeight)(ctx, g, p.x, p.y, 1.1);
  // a fingertip
  const f = (g.small ? 6 : 12) * g.k; ctx.fillStyle = "#fff"; ctx.strokeStyle = INK; ctx.lineWidth = g.small ? 1 : 1.8;
  ctx.beginPath(); ctx.roundRect(p.x - f * 0.42, p.y + f * 0.2, f * 0.84, f * 2, f * 0.42); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// ---------- splashes, bubbles, things let go ----------
function moveFx(s, dt) {
  const g = s._g;
  if (!g) return;
  for (const f of s._fx) {
    f.t += dt;
    const wet = f.y > g.y0;
    if (f.what === "balloon") { f.vy += (-230 * g.k - f.vy) * dt * 2.4; f.x += Math.sin(f.t * 5 + f.vx) * 24 * dt; }
    else if (f.what === "weight") {
      if (wet) { f.vy += (190 * g.k - f.vy) * dt * 3; if (rnd(f.t, f.x) < dt * 14) s._more.push({ what: "bubble", x: f.x, y: f.y, vx: 0, vy: 0, t: 0, life: 1.6 }); } else f.vy += 900 * g.k * dt;
      if (wet && !f.wet) splash(s, f.x, 0.5);
      f.wet = wet;
    } else if (f.what === "drop") { f.vy += 700 * g.k * dt; if (f.y > g.y0 + 6) f.t = f.life; }
    else if (f.what === "bubble") { f.vy += (-90 * g.k - f.vy) * dt * 3; f.x += Math.sin(f.t * 8 + f.y * 0.05) * 14 * dt; if (!wet) f.t = f.life; }
    f.x += f.vx * dt; f.y += f.vy * dt;
  }
  s._fx = [...s._fx, ...s._more.splice(0)].filter(f => f.t < f.life && f.y > -60 && f.y < g.h + 40).slice(-140);
}
function splash(s, x, power) {
  const g = s._g;
  for (let i = 0; i < 16 * power + 4; i++) s._more.push({ what: "drop", x: x + (rnd(i, s._clock) - 0.5) * g.R * 2, y: g.y0 - 2, vx: (rnd(i, s._clock + 1) - 0.5) * 220 * g.k * power, vy: -(110 + rnd(i, s._clock + 2) * 190) * g.k * power, t: 0, life: 1.4 });
  s._ripple = { x, t: 0, power };
}
function drawFx(ctx, s, g) {
  for (const f of s._fx) {
    if (f.what === "balloon") { line(ctx, "rgba(255,255,255,.8)", 1.2, f.x, f.y + g.bh * 0.5, f.x + Math.sin(f.t * 6) * 4, f.y + g.bh * 1.2); drawBalloon(ctx, g, f.x, f.y, 1, Math.sin(f.t * 5) * 0.1); }
    else if (f.what === "weight") drawWeight(ctx, g, f.x, f.y, 1, Math.sin(f.t * 4) * 0.12);
    else if (f.what === "drop") { ctx.fillStyle = "rgba(235,250,255,.9)"; oval(ctx, f.x, f.y, (g.small ? 1.6 : 3) * g.k); }
    else { ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(f.x, f.y, (g.small ? 1.6 : 3.4) * g.k * (0.6 + f.t * 0.5), 0, TAU); ctx.stroke(); }
  }
  const r = s._ripple;
  if (r) { ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - r.t)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(r.x, g.y0, g.R * (1 + r.t * 3) * r.power, g.R * 0.24 * (1 + r.t), 0, 0, TAU); ctx.stroke(); }
}
function drawParty(ctx, s, g) {
  if (!s._party) return;
  const t = s._party.t, y = boatY(s, g), colors = ["#ffd23e", "#ff7a6b", "#7ee0d0", "#b48cff", "#fff"];
  for (let i = 0; i < 46; i++) {
    const a = rnd(i, 31) * TAU, v = (70 + rnd(i, 32) * 190) * g.k * (g.small ? 0.5 : 1), q = Math.min(1, t * 1.6);
    const x = g.cx + Math.cos(a) * v * q, py = y + Math.sin(a) * v * q * 0.8 + 70 * g.k * t * t;
    ctx.save(); ctx.globalAlpha = clamp(2.2 - t, 0, 1); ctx.translate(x, py); ctx.rotate(t * 5 + i); ctx.fillStyle = colors[i % 5]; const e = (g.small ? 2.6 : 5) * g.k; ctx.fillRect(-e, -e * 0.55, e * 2, e * 1.1); ctx.restore();
  }
}

// ---------- the panel ----------
/** The load with its zero pairs set aside: what is left is where the boat is. */
const aboard = s => {
  const c = counters(s.balloons, -s.weights, 1), left = c.leftPositive || c.leftNegative;
  return [c.pairs && `${c.pairs} cặp 0`, left && `${c.pairs ? "còn " : ""}${left} ${c.leftPositive ? "bóng" : "vật nặng"}`].filter(Boolean).join(", ") || "trống";
};
const inQuiz = s => s.mission === "quiz";
const lookPicker = (key, label) => ({ type: "select", key, label, options: Object.entries(LOOKS[key]).map(([value, name]) => ({ value, label: name })) });

mount({
  slug: "so-nguyen",
  version: "1.0.0",
  title: "Cộng trừ số nguyên trên trục số",
  hint: "Kéo bóng (+1) hoặc vật nặng (−1) lên tàu là cộng, kéo ra khỏi tàu là trừ. Đoán số trước, rồi làm thử xem tàu dừng ở đâu. Chạm nhanh cũng được.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._more ??= [];
    s._clock += dt;
    const target = height(s), was = s._y;
    if (!s._rest) {
      s._vy += ((target - s._y) * 34 - s._vy * 8.2) * dt;
      s._y += s._vy * dt;
      if (Math.abs(target - s._y) < 0.02 && Math.abs(s._vy) < 0.08) { s._y = target; s._vy = 0; s._rest = true; }
      if (was * s._y < 0 && Math.abs(s._vy) > 1.2 && s._g) splash(s, s._g.cx, clamp(Math.abs(s._vy) / 9, 0.5, 1.1));
    }
    if (s._g && s._y < -0.8 && rnd(s._clock, 7) < dt * (1 + Math.abs(s._vy))) s._more.push({ what: "bubble", x: s._g.cx - s._g.R * 1.8, y: boatY(s, s._g), vx: -8, vy: 0, t: 0, life: 2.4 });
    const ease = Math.exp(-9 * dt);
    for (const kind of ["balloon", "weight"]) for (const o of s._slots[kind]) { o.x *= ease; o.y *= ease; }
    moveFx(s, dt);
    if (s._ripple && (s._ripple.t += dt * 1.3) >= 1) s._ripple = null;
    if (s._note && (s._note.t -= dt) <= 0) s._note = null;
    if (s._nudge && (s._nudge -= dt) <= 0) s._nudge = null;
    if (s._stamp) s._stamp.t += dt;
    if (s._flag != null) s._flag += dt;
    if (s._party && (s._party.t += dt) > 2.4) s._party = null;
    if (s._wait > 0) s._wait -= dt;
    else if (s._pending && s._rest && !s._drag) judge(s, api);
  },
  controls: [
    { type: "select", key: "mission", label: "Việc của em", options: ACTIONS.map(value => ({ value, label: MISSIONS[value].label })), onChange: s => choose(s, s.mission) },
    {
      type: "slider", key: "answer", label: "Cờ đoán của em", min: MIN, max: MAX, step: 1, visible: isOpen,
      format: (v, s) => (s.status === "" ? "chưa cắm" : plain(v)),
      onChange: s => { plantFlag(s, s.answer); },
      onCommit: (s, api) => api.emit("guessed", { answer: s.answer }, "action"),
    },
    { type: "button", label: "Câu khác", primary: true, visible: inQuiz, action: (s, api) => ask(s, api) },
    { type: "button", label: "Đưa tàu về chỗ xuất phát", disabled: atHome, action: (s, api) => restart(s, api) },
    { type: "heading", label: "Thêm và bỏ đồ" },
    { type: "stepper", key: "grab", label: "Mỗi lần lấy", min: 1, max: MAX_GRAB, step: 1 },
    { type: "button", label: "Buộc thêm bóng (cộng số dương)", action: (s, api) => put(s, api, "balloon") },
    { type: "button", label: "Treo thêm vật nặng (cộng số âm)", action: (s, api) => put(s, api, "weight") },
    { type: "button", label: "Bỏ bóng ra (trừ số dương)", action: (s, api) => take(s, api, "balloon") },
    { type: "button", label: "Bỏ vật nặng ra (trừ số âm)", action: (s, api) => take(s, api, "weight") },
    { type: "button", label: "Mang cặp 0 vào", action: (s, api) => put(s, api, "pair") },
    { type: "button", label: "Gỡ cặp 0 ra", action: (s, api) => dropPair(s, api) },
    { type: "heading", label: "Tùy chỉnh" },
    { type: "slider", key: "home", label: "Tàu xuất phát ở số", min: MIN, max: MAX, step: 1, format: plain, visible: s => s.mission === "none", onChange: s => { wake(s); setHome(s, s.home); clearRound(s); } },
    { type: "stepper", key: "spare", label: "Cặp 0 có sẵn trên tàu", min: 0, max: 6, step: 1, visible: s => s.mission === "none", onChange: s => { wake(s); setHome(s, s.home); clearRound(s); } },
    lookPicker("captain", "Thuyền trưởng"),
    lookPicker("hull", "Màu tàu"),
    lookPicker("sky", "Bầu trời"),
    { type: "checkbox", key: "showDist", label: "Hiện khoảng cách tới 0 (và số đối khi chơi tự do)" },
    { type: "heading", label: "Các kiểu phép tính đã gặp" },
    {
      type: "custom",
      render(box, api) {
        const rows = CASE_IDS.map(id => { const row = document.createElement("div"); row.style.cssText = "font-size:13px;line-height:1.35"; box.append(row); return [id, row]; });
        return () => {
          for (const [id, row] of rows) {
            const met = api.state.cases.includes(id);
            row.textContent = `${met ? "★" : "☆"} ${CASES[id]}`;
            row.style.color = met ? "#12805a" : "#64718a";
            row.style.fontWeight = met ? "700" : "500";
          }
        };
      },
    },
  ],
  readouts: [
    { label: "Tàu ở số", value: s => plain(height(s)) },
    { label: "Trên tàu", value: aboard },
    { label: "Khoảng cách tới 0", value: s => `${Math.abs(height(s))} bậc` },
    { label: "Số đối", value: s => (s.mission === "opposite" && !missionMet(s) ? "?" : plain(-height(s) || 0)) },
    { label: "Đoán đúng", value: s => `${s.solved} câu` },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view);
      const b = buttons(s, g).find(q => inButton(q, p, 3));
      if (b) { s._press = b.id; return true; }
      const spot = spotAt(s, g, p);
      if (!spot) return false;
      const n = spot.at === "boat" ? Math.min(s.grab, s[KINDS[spot.kind].key]) : s.grab;
      s._drag = { ...spot, n, sx: p.x, sy: p.y, x: p.x, y: p.y, moved: false };
      if (spot.at === "gauge") { s._drag.moved = true; plantFlag(s, Math.round((g.y0 - p.y) / g.u)); }
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      const g = geo(view);
      d.x = p.x; d.y = p.y;
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 6) {
        d.moved = true;
        if (d.at === "boat" && d.n) reslot(s, g, d.kind, shown(s, d.kind));
      }
      if (!d.moved) return;
      if (d.at === "gauge") plantFlag(s, Math.round((g.y0 - p.y) / g.u));
      if (d.at === "hull" && s.mission === "none") {
        const v = clamp(Math.round((g.y0 - p.y) / g.u), MIN, MAX);
        if (v !== height(s) || s.act !== "none") { setHome(s, v); clearRound(s); }
      }
    },
    up(p, s, api, view) {
      const g = geo(view);
      if (s._press) {
        const b = buttons(s, g).find(q => q.id === s._press);
        s._press = null;
        if (b && inButton(b, p, 6)) press(s, api, b);
        return;
      }
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      if (d.at === "gauge") return guess(s, api, s.answer);
      if (d.at === "hull") {
        if (s.mission !== "none") note(s, "Tàu chỉ lên xuống khi em thêm hoặc bỏ đồ. Thử kéo bóng hay vật nặng nhé!", "info");
        else if (d.moved) api.emit("start-moved", { height: s.home }, "action");
        else note(s, "Kéo thân tàu lên xuống để chọn chỗ xuất phát.", "info");
        return;
      }
      if (d.kind === "grab") {
        if (d.moved) return;
        s.grab = (s.grab % MAX_GRAB) + 1;
        api.sync();
        api.emit("param", { key: "grab", value: s.grab }, "param");
        return;
      }
      if (d.at === "stand") {
        if (!d.moved) return put(s, api, d.kind);
        if (nearBoat(s, g, p)) return put(s, api, d.kind, p);
        note(s, "Thả lên tàu thì mới tính nhé!", "info");
        return;
      }
      if (!d.moved) return take(s, api, d.kind);
      if (!d.n) return take(s, api, d.kind); // nothing there: say so
      if (!nearBoat(s, g, p)) return take(s, api, d.kind, p);
      reslot(s, g, d.kind, s[KINDS[d.kind].key], p); // let go beside the boat: back on its hook
      note(s, "Kéo ra xa tàu hơn rồi thả thì mới là bỏ ra.", "info");
    },
    hover(p, s, api, view) {
      const g = geo(view);
      const b = buttons(s, g).find(q => inButton(q, p, 3));
      const spot = b ? null : spotAt(s, g, p);
      s._hot = b ? b.id : !spot ? null : spot.at === "stand" ? `stand-${spot.kind}` : spot.kind ?? spot.at;
      document.querySelector("canvas").style.cursor = b || spot?.kind === "grab" ? "pointer" : spot ? "grab" : "";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = (s._g = geo(view));
    settleSlots(s, g);
    const t = s._clock, d = s._drag;
    const y = boatY(s, g) + (s._rest ? Math.sin(t * 1.7) * (g.small ? 0.8 : 1.8) : 0);
    drawBackdrop(ctx, g, s.sky);
    drawLife(ctx, g, t, s.sky);
    if (d?.moved && (d.at === "stand" || d.at === "boat") && d.kind !== "grab") { // where to let go
      const near = nearBoat(s, g, d), on = near === (d.at === "stand");
      ctx.fillStyle = on ? "rgba(255,236,130,.42)" : "rgba(255,255,255,.2)"; ctx.strokeStyle = on ? "#ffd23e" : "rgba(255,255,255,.75)"; ctx.lineWidth = g.small ? 1.6 : 3;
      if (d.at === "stand") { const a = reach(g, "balloon", s.balloons), c = reach(g, "weight", s.weights); ctx.setLineDash([7, 6]); ctx.beginPath(); ctx.ellipse(g.cx, y + (c - a) / 2, g.half * 1.06, (a + c) / 2 + 8 * g.k, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); }
    }
    drawLoad(ctx, s, g, y);
    drawBoat(ctx, s, g, y);
    drawPier(ctx, s, g);
    drawSurface(ctx, g, t, s.sky);
    drawTags(ctx, s, g, y);
    drawFx(ctx, s, g);
    drawDistance(ctx, s, g);
    drawGauge(ctx, s, g);
    drawGoals(ctx, s, g);
    drawFlag(ctx, s, g);
    drawMove(ctx, s, g);
    drawHint(ctx, s, g, y);
    drawCard(ctx, s, g);
    drawTask(ctx, s, g, buttons(s, g));
    drawParty(ctx, s, g);
    if (d?.moved && d.n && (d.at === "stand" || d.at === "boat") && d.kind !== "grab") {
      const size = g.small ? 1.5 : 1.12;
      drawGroup(ctx, g, d.kind, d.n, d.x, d.y - (g.small ? 14 : 0), size, Math.sin(t * 8) * 0.06);
    }
    const foot = g.small ? "Mô hình toán: 1 món đồ = 1 bậc" : "Mô hình để học toán: mỗi món đồ làm tàu đi đúng 1 bậc, không phải lực nổi thật. Hình không theo tỉ lệ.";
    one(ctx, foot, g.m + 2, g.h - g.foot * 0.5, g.cx - g.half - g.m, { size: (g.small ? 9 : 12) * g.k, weight: 600, color: "#fff", halo: "rgba(20,50,80,.75)" });
  },
});
