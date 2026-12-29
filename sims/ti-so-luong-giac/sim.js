import { mount, clamp } from "../../kit/v1/kit.js";
import {
  JOBS, WORK, JOB_NAMES, ROUNDS, KITES, COLORS_OF, FN, DEF, SIDE_KEY, EXACT, TASKS, LEN, ANGLE, RISE, TILT, SET, RUN, MAST, PARTNER, SLOPE, PAPER, TILES, TAGS, ROWS,
  initialState, sanitize, rad, deg, ratios, num, about, exact, eq, plain, inRound, isWon, wonCount, jobDone, setAngle, setLen, setRise, setTilt, setNumber, panelNumber, maxSet, startRound, nextOf, triangle,
  SIDES, tagsFull, tagGoal, placeTag, reel, hits, placeTile, choices, pickRight, proved, startTask, isSolved, canPick, choose, canTry, drop, dropWords, book, card, verdict, footnote, marks, taskMet,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#2f1d14", LAC = "#a3271d", DEEP = "#6f1712", GOLD = "#f3bd45", PAPER_C = "#fdf4de", GREEN = "#1f7d4c", BAD = "#b8450f", CREAM = "#fff8e6";
const OPP = "#cf3020", ADJ = "#1c4fa8", HYP = "#6d2b8c";
const ROLE = { "đối": OPP, "kề": ADJ, "huyền": HYP };
const TINT = { son: ["#e2402e", "#9c1f16", "#ffd45e", "Đỏ son"], cham: ["#2f66c4", "#1b3f86", "#ffe07a", "Xanh chàm"], nghe: ["#f6a821", "#c56f0d", "#fff1b8", "Vàng nghệ"], la: ["#35a566", "#1b6b41", "#ffe07a", "Xanh lá"] };
const KITE_NAMES = { sao: "Diều sáo", thoi: "Diều hình thoi", ca: "Diều cá chép", buom: "Diều bướm" };
const TAB_S = { size: "Thả dây", sides: "Đối, kề", reel: "Mấy mét", slope: "Dốc", double: "Gấp đôi", paper: "Gấp giấy", free: "Tự do" };
const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
const mix = (a, b, t) => a + (b - a) * t;
const mixP = (p, q, t) => [mix(p[0], q[0], t), mix(p[1], q[1], t)];
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const cap = t => t[0].toUpperCase() + t.slice(1);

// ---------- drawing basics ----------
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const box = (c, x, y, w, h, r, fill, edge, lw = 1.2) => { rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill(); if (edge) { c.strokeStyle = edge; c.lineWidth = lw; c.stroke(); } };
const oval = (c, x, y, a, b = a, rot = 0) => { c.beginPath(); c.ellipse(x, y, a, b, rot, 0, TAU); c.fill(); };
const path = (c, pts, close = true) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); if (close) c.closePath(); };
const poly = (c, pts, fill) => { path(c, pts); c.fillStyle = fill; c.fill(); };
const line = (c, pts, color, width, dash = [], cap = "round") => { c.save(); c.strokeStyle = color; c.lineWidth = width; c.lineCap = cap; c.lineJoin = "round"; c.setLineDash(dash); path(c, pts, false); c.stroke(); c.restore(); };
/** curve(c, color, width, x0, y0, cx, cy, x, y, …): quadratic pieces */
const curve = (c, color, width, x0, y0, ...q) => { c.strokeStyle = color; c.lineWidth = width; c.lineCap = "round"; c.beginPath(); c.moveTo(x0, y0); for (let i = 0; i < q.length; i += 4) c.quadraticCurveTo(q[i], q[i + 1], q[i + 2], q[i + 3]); c.stroke(); };
const blob = (c, fill, x0, y0, ...q) => { c.fillStyle = fill; c.beginPath(); c.moveTo(x0, y0); for (let i = 0; i < q.length; i += 4) c.quadraticCurveTo(q[i], q[i + 1], q[i + 2], q[i + 3]); c.closePath(); c.fill(); };
const grad = (c, y0, y1, ...cols) => { const g = c.createLinearGradient(0, y0, 0, y1); cols.forEach((k, i) => g.addColorStop(i / (cols.length - 1), k)); return g; };
const at = (c, x, y, k, fn, rot = 0, flip = 1) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(k * flip, k); fn(c); c.restore(); };
const setFont = (c, size, bold) => { c.font = `${bold ? "700 " : "500 "}${size}px ${FONT}`; };
const widthOf = (c, text, size, bold) => { setFont(c, size, bold); return c.measureText(text).width; };
function T(c, text, x, y, { size = 13, color = INK, align = "left", bold = false, halo } = {}) {
  setFont(c, size, bold);
  c.textAlign = align; c.textBaseline = "middle";
  if (halo) { c.strokeStyle = halo; c.lineWidth = size * 0.34; c.lineJoin = "round"; c.strokeText(text, x, y); }
  c.fillStyle = color; c.fillText(text, x, y);
}

/** One line of mixed text; "{đối|huyền}" is a stacked fraction (inline when flat). Returns its width; draws when x is given. */
function mathLine(c, text, x, y, size, { color = INK, bold = false, align = "left", flat = false, dry = false } = {}) {
  const parts = (flat ? plain(text) : text).split(/(\{[^}]*\}|đối(?!\s?diện)|kề|huyền)/).filter(Boolean).map(t => {
    if (t[0] === "{") { const [a, b] = t.slice(1, -1).split("|"); const f = size * 0.9; return { a, b, f, w: Math.max(widthOf(c, a, f, true), widthOf(c, b, f, true)) + 6 }; }
    return { t, role: ROLE[t], w: widthOf(c, t, size, bold || !!ROLE[t]) };
  });
  const w = parts.reduce((s, p) => s + p.w, 0);
  if (dry) return w;
  let px = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  for (const p of parts) {
    if (p.a !== undefined) {
      const m = px + p.w / 2, paint = q => (color === "#fff" ? color : ROLE[q] ?? color);
      T(c, p.a, m, y - size * 0.62, { size: p.f, bold: true, align: "center", color: paint(p.a) });
      T(c, p.b, m, y + size * 0.66, { size: p.f, bold: true, align: "center", color: paint(p.b) });
      line(c, [[px + 2, y], [px + p.w - 2, y]], color, Math.max(1, size * 0.09));
    } else T(c, p.t, px, y, { size, bold: bold || !!p.role, color: color === "#fff" ? color : p.role ?? color });
    px += p.w;
  }
  return w;
}
const wraps = new Map();
function wrap(c, text, size, bold, w, flat) {
  const key = `${text}|${size}|${bold}|${Math.round(w)}|${flat}`;
  if (wraps.has(key)) return wraps.get(key);
  const glued = (flat ? plain(text) : text).replace(/(\d) (m|cm|lần)(?![\p{L}])/gu, "$1\u00a0$2").replace(/đối diện/g, "đối\u00a0diện").replace(/(sin|cos|tan|cot|góc|cạnh|dây) (α|\d|đối|kề|huyền|[ABCDEF](?![\p{L}]))/gu, "$1\u00a0$2").replace(/ ([=:]) /g, "\u00a0$1 ").replace(/ ([≈·]) /g, "\u00a0$1\u00a0");
  const out = [];
  let row = "";
  for (const word of glued.split(" ")) {
    const next = row ? `${row} ${word}` : word;
    if (row && mathLine(c, next, 0, 0, size, { bold, dry: true }) > w) { out.push(row); row = word; } else row = next;
  }
  out.push(row);
  if (wraps.size > 300) wraps.clear();
  wraps.set(key, out);
  return out;
}
/** Wrapped text in a box: shrinks until it fits. */
function block(c, text, x, y, w, h, { size, min = 9, bold = false, color = INK, flat = false, center = false } = {}) {
  let rows, lh, total;
  for (; ; size -= 0.5) {
    rows = wrap(c, text, size, bold, w, flat);
    lh = rows.map(r => size * (r.includes("{") ? 2.15 : 1.28));
    total = lh.reduce((a, b) => a + b, 0);
    if (total <= h || size <= min) break;
  }
  let py = y + Math.max(0, (h - total) / 2);
  rows.forEach((r, i) => { mathLine(c, r, center ? x + w / 2 : x, py + lh[i] / 2, size, { bold, color, align: center ? "center" : "left" }); py += lh[i]; });
}
const layers = new Map();
/** Heavy static drawing goes to an offscreen canvas once per size. */
function layer(c, key, g, paint) {
  const dpr = window.devicePixelRatio || 1;
  const id = `${key}|${g.w}|${g.h}|${dpr}`;
  let cv = layers.get(id);
  if (!cv) {
    if (layers.size > 8) layers.clear();
    cv = document.createElement("canvas");
    cv.width = Math.round(g.w * dpr); cv.height = Math.round(g.h * dpr);
    const k = cv.getContext("2d");
    k.scale(dpr, dpr);
    paint(k);
    layers.set(id, cv);
  }
  c.drawImage(cv, 0, 0, g.w, g.h);
}
function pill(c, text, x, y, size, { color = INK, bg = "rgba(255,249,232,.95)", edge, align = "center", rot = 0 } = {}) {
  const w = widthOf(c, text, size, true) + size, h = size * 1.55;
  c.save(); c.translate(x, y); c.rotate(rot);
  const x0 = align === "center" ? -w / 2 : align === "right" ? -w : 0;
  box(c, x0, -h / 2, w, h, h * 0.36, bg, edge ?? color, 1.3);
  T(c, text, x0 + w / 2, 0.5, { size, bold: true, align: "center", color });
  c.restore();
  return w;
}
/** A named corner: the letter sits inside, so it can never collide with a length. */
function knob(c, [x, y], r, text, color, { hot = false, on = false } = {}) {
  c.save(); c.shadowColor = "rgba(30,15,5,.4)"; c.shadowBlur = 4; c.shadowOffsetY = 1.5;
  c.fillStyle = on ? color : CREAM; oval(c, x, y, r + (hot ? 1.5 : 0)); c.restore();
  c.strokeStyle = color; c.lineWidth = r > 10 ? 2.6 : 1.8; c.beginPath(); c.arc(x, y, r + (hot ? 1.5 : 0), 0, TAU); c.stroke();
  T(c, text, x, y + 0.5, { size: r * 1.2, bold: true, align: "center", color: on ? "#fff" : color });
}
function pulse(c, [x, y], r, clock, color = "#fff3b0") {
  const k = (clock * 0.8) % 1;
  c.save(); c.globalAlpha = 0.9 * (1 - k); c.strokeStyle = color; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r * (0.8 + 0.5 * k), 0, TAU); c.stroke(); c.restore();
}
function headArrow(c, x, y, a, size, color) { at(c, x, y, size, q => { poly(q, [[1, 0], [-0.4, -0.8], [-0.4, 0.8]], color); }, a); }

// ---------- the three sides: each has its own pattern as well as its colour ----------
function sideLine(c, p, q, role, w) {
  if (role === "huyền") { line(c, [p, q], "rgba(255,248,226,.9)", w + 2.6); line(c, [p, q], HYP, w); line(c, [p, q], "#f1d8ff", w * 0.34, [w * 2.2, w * 1.5], "butt"); } // a twisted cord
  else if (role === "đối") { line(c, [p, q], "rgba(255,248,226,.9)", w + 2.6); line(c, [p, q], OPP, w); line(c, [p, q], "#fff", w, [w * 0.7, w * 1.6], "butt"); line(c, [p, q], OPP, w * 0.34); } // a striped pole
  else if (role === "kề") { line(c, [p, q], "rgba(255,248,226,.9)", w + 2.6); line(c, [p, q], ADJ, w); line(c, [p, q], "#fff", w * 0.5, [0.01, w * 1.9]); } // beads
  else { line(c, [p, q], "rgba(255,248,226,.9)", w + 2.6); line(c, [p, q], "#5b4632", w); }
}
/** Filled angle between two rays, given by the points they pass through. */
function wedge(c, V, P, Q, r, color) {
  const a = Math.atan2(P[1] - V[1], P[0] - V[0]), b = Math.atan2(Q[1] - V[1], Q[0] - V[0]);
  const back = ((b - a + TAU) % TAU) > Math.PI;
  c.beginPath(); c.moveTo(...V); c.arc(...V, r, a, b, back); c.closePath(); c.fillStyle = "rgba(255,206,84,.55)"; c.fill();
  c.beginPath(); c.arc(...V, r, a, b, back); c.strokeStyle = color; c.lineWidth = Math.max(2, r * 0.07); c.stroke();
}
function square(c, V, P, Q, r) { // right angle
  const u = mixP(V, P, r / (Math.hypot(P[0] - V[0], P[1] - V[1]) || 1)), v = mixP(V, Q, r / (Math.hypot(Q[0] - V[0], Q[1] - V[1]) || 1));
  line(c, [u, [u[0] + v[0] - V[0], u[1] + v[1] - V[1]], v], INK, 1.6);
}

// ---------- figures; feet at the origin, about 100 units tall ----------
function person(c, clock, { shirt, dark, hat = "non", joy = false, pose = "reel", trousers = "#3b3a52" }) {
  const bob = Math.sin(clock * 2.2) * 0.7, arm = joy ? -92 + Math.sin(clock * 9) * 4 : -52;
  c.fillStyle = "rgba(20,40,10,.25)"; oval(c, 0, 0, 20, 4);
  line(c, [[-6, -30], [-8, -4]], trousers, 9); line(c, [[6, -30], [8, -4]], trousers, 9);
  c.fillStyle = "#7a4a2a"; oval(c, -9, -2, 7, 3.4); oval(c, 10, -2, 7, 3.4);
  blob(c, shirt, -13, -62, -17, -40, -14, -26, 0, -22, 14, -26, 17, -40, 13, -62, 0, -68, -13, -62);
  curve(c, dark, 1.6, 0, -64, 1, -46, 0, -25);
  curve(c, shirt, 7, -11, -58, -22, -50, joy ? -24 : -10, joy ? arm : -44); curve(c, shirt, 7, 11, -58, 24, -52, joy ? 26 : 24, arm);
  c.fillStyle = "#f0bf95"; oval(c, joy ? -24 : -9, joy ? arm - 3 : -43, 4.2); oval(c, joy ? 26 : 25, arm - 2, 4.2);
  if (pose === "reel" && !joy) { c.fillStyle = "#8a5426"; rr(c, 15, -52, 18, 11, 4); c.fill(); line(c, [[20, -52], [20, -41]], GOLD, 2); line(c, [[24, -52], [24, -41]], GOLD, 2); line(c, [[28, -52], [28, -41]], GOLD, 2); }
  if (pose === "basket" && !joy) { blob(c, "#b9772f", 6, -52, 8, -34, 22, -34, 36, -34, 38, -52); curve(c, "#7b4a17", 1.6, 6, -52, 22, -47, 38, -52); }
  const hy = -80 + bob;
  c.fillStyle = "#2a1a16"; oval(c, 0, hy - 1, 14.5, 14); if (hat === "non") { oval(c, -12, hy + 10, 4, 9); oval(c, 12, hy + 10, 4, 9); }
  c.fillStyle = "#f6cda4"; oval(c, 0, hy + 2, 12.5, 12);
  c.fillStyle = "#2a1a16"; const blink = clock % 3.7 > 3.55 ? 0.3 : 2; oval(c, -4, hy + 1, 1.7, blink); oval(c, 6, hy + 1, 1.7, blink);
  c.fillStyle = "rgba(230,90,70,.35)"; oval(c, -7.5, hy + 6, 2.8, 2); oval(c, 9, hy + 6, 2.8, 2);
  if (joy) blob(c, "#a33", -3, hy + 6, 1, hy + 13, 6, hy + 6); else curve(c, "#a34a34", 1.5, -2, hy + 7, 1, hy + 9.4, 4.4, hy + 7);
  if (hat === "non") { poly(c, [[-25, hy - 3], [0, hy - 26], [25, hy - 3]], "#f1dca4"); blob(c, "#dcbf78", -25, hy - 3, 0, hy + 4, 25, hy - 3, 0, hy - 5, -25, hy - 3); curve(c, "rgba(150,110,40,.5)", 1, -14, hy - 8, 0, hy - 3, 14, hy - 8); curve(c, "rgba(150,110,40,.5)", 1, -8, hy - 16, 0, hy - 12, 8, hy - 16); }
  else { c.fillStyle = "#2a1a16"; c.beginPath(); c.arc(0, hy - 1, 14.5, Math.PI * 1.03, Math.PI * 1.97); c.quadraticCurveTo(2, hy - 9, -14, hy - 1); c.fill(); }
}
function buffalo(c, clock, walk) { // facing right, about 80 tall
  const a = walk ? Math.sin(clock * 7) * 6 : 0;
  c.fillStyle = "rgba(20,40,10,.25)"; oval(c, 0, 0, 46, 5);
  for (const [x, d] of [[-30, a], [-20, -a], [20, a], [30, -a]]) line(c, [[x, -28], [x + d, -2]], x % 20 ? "#4d4a55" : "#5e5b68", 9);
  blob(c, grad(c, -64, -18, "#7d7a88", "#55525f"), -42, -44, -44, -66, -10, -62, 20, -70, 40, -54, 50, -36, 34, -24, 0, -14, -36, -22, -46, -28, -42, -44);
  curve(c, "#4d4a55", 3, -42, -46, -54, -34, -50 + a * 0.4, -20);
  blob(c, "#6d6a78", 34, -60, 50, -70, 62, -56, 74, -46, 68, -38, 56, -32, 46, -40, 38, -46, 34, -60);
  curve(c, "#efe6cf", 5, 42, -62, 26, -82, 12, -76); curve(c, "#efe6cf", 5, 50, -62, 50, -84, 34, -86);
  c.fillStyle = "#fff"; oval(c, 55, -53, 3, 3); c.fillStyle = "#1a1216"; oval(c, 56, -53, 1.6, 2); c.fillStyle = "#3b3843"; oval(c, 69, -42, 2, 1.6);
  poly(c, [[44, -58], [34, -54], [42, -50]], "#5e5b68");
}
/** The kite, about 100 wide, middle at the origin, nose up. */
function kite(c, kind, tint, clock) {
  const [main, dark, trim] = TINT[tint];
  const wag = i => Math.sin(clock * 3 - i * 0.9) * (3 + i * 1.6);
  const tail = (x, y, n, col) => { for (let i = 0; i < n; i++) { const [p, q] = [[x + wag(i), y + i * 11], [x + wag(i + 1), y + (i + 1) * 11]]; line(c, [p, q], col, 3.2 - i * 0.2); if (i % 2) poly(c, [[q[0], q[1]], [q[0] - 6, q[1] - 4], [q[0] - 6, q[1] + 4]], trim), poly(c, [[q[0], q[1]], [q[0] + 6, q[1] - 4], [q[0] + 6, q[1] + 4]], trim); } };
  c.lineJoin = "round";
  if (kind === "sao") { // the flute kite of the Red River: a crescent wing with bamboo flutes on top
    tail(-14, 14, 5, dark); tail(14, 14, 5, dark);
    blob(c, main, -56, 10, -40, -30, 0, -34, 40, -30, 56, 10, 30, -8, 0, 4, -30, -8, -56, 10);
    c.strokeStyle = dark; c.lineWidth = 2.6; c.stroke();
    blob(c, trim, -40, -6, -24, -24, 0, -25, 24, -24, 40, -6, 20, -14, 0, -8, -20, -14, -40, -6);
    blob(c, dark, 0, -36, 10, -10, 0, 20, -10, -10, 0, -36); c.fillStyle = trim; oval(c, 0, -10, 4.6);
    for (const [y, w] of [[-40, 34], [-47, 25], [-53, 17]]) { box(c, -w / 2, y - 3, w, 6, 3, "#c98f3e", "#7b4a17", 1.2); c.fillStyle = "#53300d"; oval(c, -w / 2 + 3, y, 1.8); oval(c, w / 2 - 3, y, 1.8); }
  } else if (kind === "thoi") {
    tail(0, 38, 6, dark);
    poly(c, [[0, -44], [34, -8], [0, 40], [-34, -8]], main); poly(c, [[0, -44], [34, -8], [0, -8]], trim); poly(c, [[0, 40], [-34, -8], [0, -8]], trim);
    path(c, [[0, -44], [34, -8], [0, 40], [-34, -8]]); c.strokeStyle = dark; c.lineWidth = 3; c.stroke(); line(c, [[0, -44], [0, 40]], "#8a5a22", 2.4); line(c, [[-34, -8], [34, -8]], "#8a5a22", 2.4);
  } else if (kind === "ca") { // a carp swimming upwards
    const s = Math.sin(clock * 3.4) * 6;
    blob(c, dark, 0, 22, -14 + s, 34, -20 + s, 52, -4 + s, 46, s, 40, 4 + s, 46, 20 + s, 52, 14 + s, 34, 0, 22);
    poly(c, [[-18, -14], [-40, 6], [-17, 6]], trim); poly(c, [[18, -14], [40, 6], [17, 6]], trim);
    blob(c, main, 0, -50, 26, -34, 21, 0, 14, 22, 0, 28, -14, 22, -21, 0, -26, -34, 0, -50); c.strokeStyle = dark; c.lineWidth = 2.4; c.stroke();
    for (let j = 0; j < 4; j++) for (let i = -1; i <= 1; i++) { c.strokeStyle = trim; c.lineWidth = 2; c.beginPath(); c.arc(i * 10 + (j % 2) * 5 - 2.5, -14 + j * 9, 5, 0.1, Math.PI - 0.1); c.stroke(); }
    c.fillStyle = "#fff"; oval(c, -9, -31, 5); oval(c, 9, -31, 5); c.fillStyle = "#1d1210"; oval(c, -8, -32, 2.4); oval(c, 8, -32, 2.4);
  } else {
    tail(-7, 26, 5, dark); tail(7, 26, 5, dark);
    const f = 1 + Math.sin(clock * 4) * 0.04;
    for (const m of [-1, 1]) at(c, 0, 0, 1, q => { blob(q, main, 2, -8, 14 * f, -50, 48 * f, -42, 60 * f, -14, 30, 2, 14, 6, 2, -4); q.strokeStyle = dark; q.lineWidth = 2.4; q.stroke(); blob(q, dark, 2, 0, 34 * f, 4, 40 * f, 22, 26, 38, 10, 20, 2, 12, 2, 0); q.fillStyle = trim; oval(q, 34 * f, -24, 9, 8); q.fillStyle = main; oval(q, 34 * f, -24, 4); q.fillStyle = trim; oval(q, 22 * f, 17, 5); }, 0, m);
    line(c, [[0, -24], [0, 26]], "#4a2a12", 7); c.fillStyle = "#4a2a12"; oval(c, 0, -28, 6); curve(c, "#4a2a12", 1.8, -2, -32, -6, -42, -13, -44); curve(c, "#4a2a12", 1.8, 2, -32, 6, -42, 13, -44);
  }
}
function cloud(c, x, y, k, a = 1) { // folk-print cloud with curls
  at(c, x, y, k, q => {
    q.globalAlpha = a;
    q.fillStyle = "rgba(20,90,100,.16)"; oval(q, 0, 21, 62, 9);
    q.fillStyle = CREAM; oval(q, -34, 4, 26, 17); oval(q, 0, -8, 32, 25); oval(q, 34, 4, 27, 18); box(q, -58, 2, 118, 19, 9, CREAM);
    for (const [cx, cy, r, m] of [[-36, 5, 10, 1], [0, -7, 15, -1], [36, 5, 10, -1]]) { q.strokeStyle = "#e39a5b"; q.lineWidth = 2.6; q.lineCap = "round"; q.beginPath(); for (let i = 0; i <= 30; i++) { const t = i / 30, u = m * (t * 9.6 + 0.6), rr0 = r * (1 - t * 0.86); q.lineTo(cx + rr0 * Math.cos(u), cy + rr0 * Math.sin(u) * 0.86); } q.stroke(); }
  });
}
function bamboo(c, x, y, h, seed, lean = 0) { // one culm with leaves
  const n = 9, p = i => [x + lean * h * (i / n) ** 2, y - (h * i) / n];
  for (let i = 0; i < n; i++) { line(c, [p(i), p(i + 1)], i % 2 ? "#7da23f" : "#6b9136", Math.max(1.4, h * 0.022 * (1 - i / n * 0.6)), [], "butt"); line(c, [[p(i)[0] - h * 0.012, p(i)[1]], [p(i)[0] + h * 0.012, p(i)[1]]], "#4f6e22", Math.max(1, h * 0.007)); }
  for (let i = 3; i <= n; i++) for (const m of [-1, 1]) for (let j = 0; j < 3; j++) { const [a, b] = p(i), l = h * (0.09 + 0.06 * rnd(seed + i, j)), u = m * (0.15 + 0.35 * j) + (m < 0 ? Math.PI : 0) + 0.45 * m; c.fillStyle = ["#4d8a34", "#6aa63f", "#88bb4e"][j]; oval(c, a + Math.cos(u) * l * 0.7, b + Math.sin(u) * l * 0.55, l * 0.62, l * 0.13, u); }
}

// ---------- layout ----------
function geo(view) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const tabs = small ? 27 : 46;
  const cardY = tabs + (small ? 3 : 9), cardH = small ? 68 : 98;
  const foot = small ? 13 : 24, rowH = small ? 37 : 54;
  const rowY = h - foot - rowH - (small ? 2 : 4);
  return { w, h, small, tabs, cardY, cardH, foot, rowH, rowY, y0: cardY + cardH + (small ? 3 : 8), gy: rowY - (small ? 31 : 56), f: small ? 10.5 : 15, r: small ? 8.5 : 13, lw: small ? 3.6 : 6, kid: small ? 0.42 : 0.92 };
}
/** Metres → pixels for the triangle in this round. */
function world(s, g) {
  const m = g.small;
  let W = 24, H = 18, L = m ? 68 : 150, R = m ? 68 : 130, top = m ? 41 : 92, lean = 0.4;
  if (inRound(s, "size", 1) || inRound(s, "sides", 3) || inRound(s, "double", 0, 2)) { W = H = 19.32; lean = 0.15; }
  if (inRound(s, "size", 2)) { W = H = 9.66; lean = 0.15; }
  if (inRound(s, "sides", 0, 1)) { W = 16.4; H = 11.5; }
  if (inRound(s, "sides", 2)) { W = 20; H = 9.4; L = m ? 40 : 150; R = m ? 40 : 150; top = m ? 40 : 60; }
  if (inRound(s, "reel", 0)) { W = 31.2; H = 18; R = m ? 24 : 60; }
  if (inRound(s, "reel", 1)) { W = 26; H = 16.1; R = m ? 22 : 60; }
  if (inRound(s, "reel", 2)) { W = 15; H = 26; top = m ? 8 : 20; }
  if (inRound(s, "slope", 0)) { W = 100; H = 40; L = m ? 58 : 120; R = m ? 78 : 140; top = m ? 14 : 30; }
  if (inRound(s, "slope", 1)) { W = 100; H = 120; L = m ? 70 : 170; top = m ? 12 : 24; }
  if (inRound(s, "slope", 2)) { W = 10; H = 7.1; L = m ? 40 : 110; R = m ? 88 : 180; top = m ? 14 : 30; }
  if (inRound(s, "double", 1)) { W = MAST; H = 22.6; top = m ? 18 : 44; if (m) lean = 0.08; }
  if (s.job === "free") { W = H = 29; lean = 0.2; }
  const S = Math.min((g.w - L - R) / W, (g.gy - g.y0 - top) / H);
  const bx = L + (g.w - L - R - W * S) * lean;
  return { S, bx, P: (x, y) => [bx + x * S, g.gy - y * S], inv: p => [(p.x - bx) / S, (g.gy - p.y) / S] };
}
/** The triangle as drawn: it glides to its new shape, the numbers beside it never do. */
function shown(s) {
  const q = { ...s, alpha: s._alpha ?? s.alpha, len: s._len ?? s.len, rise: s._rise ?? s.rise, tilt: s._tilt ?? s.tilt };
  return triangle(q);
}
const kiteK = g => (g.small ? 0.5 : 1.02);
/** Middle of the kite for a string end at C; `lead` puts its nose, not its tail, at the end of the string. */
const kiteAt = (g, C, a, lead) => { const d = (g.small ? 14 : 30) * (lead ? -1 : 1); return [C[0] + Math.cos(a) * d, C[1] - Math.sin(a) * d]; };

function tabs(g) {
  const w = g.w / JOBS.length;
  return JOBS.map((job, i) => ({ kind: "tab", job, x: i * w, y: 0, w, h: g.tabs }));
}
/** Everything that can be pressed below the scene. */
function buttons(s, g) {
  const out = tabs(g), y = g.rowY, h = g.rowH, m = g.small, pad = m ? 5 : 14, gap = m ? 5 : 12;
  const rowOf = (items, x0 = pad, x1 = g.w - pad) => { const total = items.reduce((a, b) => a + (b.f ?? 1), 0), room = x1 - x0 - gap * (items.length - 1); let x = x0; for (const b of items) { b.w = (room * (b.f ?? 1)) / total; b.x = x; b.y ??= y; b.h ??= h; x += b.w + gap; } return items; };
  const dots = Array.from({ length: ROUNDS[s.job] }, (_, i) => ({ kind: "dot", i, x: g.w - (m ? 9 : 26) - (ROUNDS[s.job] - i) * (m ? 17 : 30), y: g.cardY + (m ? 2 : 8), w: m ? 16 : 26, h: m ? 16 : 26 }));
  if (s.job !== "free") out.push(...dots);
  if (s.job === "free") return [...out, { kind: "task", text: s.task ? "Thử thách khác" : m ? "Thử thách" : "Thử thách tìm góc", x: m ? 5 : 18, y: g.y0 + (m ? 2 : 6), w: m ? 88 : 196, h: m ? 27 : 46 }, ...rowOf(["sin", "cos", "tan", "cot"].map(fn => ({ kind: "ratio", fn, dead: true })))];
  if (isSolved(s)) return [...out, ...rowOf([{ kind: "again", text: "Làm lại", f: 0.32 }, { kind: "next", text: nextOf(s)[1] ? "Bài tiếp theo" : `Sang việc: ${JOB_NAMES[nextOf(s)[0]]}`, f: 1 }])];
  const c = choices(s);
  if (s.job === "reel" && pickRight(s)) return [...out, ...rowOf([{ kind: "minus", text: "−", f: m ? 0.12 : 0.09 }, { kind: "tape", f: 0.55 }, { kind: "plus", text: "+", f: m ? 0.12 : 0.09 }, { kind: "throw", text: ["Thả diều", "Thả quà", "Dựng sào"][s.round], f: 0.3 }])];
  if (c) return [...out, ...rowOf(c.labels.map((text, i) => ({ kind: "pick", i, text, off: !canPick(s) && i !== s.pick })))];
  if (s.job === "paper") {
    if (!s.folded) return [...out, ...rowOf([{ kind: "fold", text: "Gấp giấy lại" }], g.w * 0.28, g.w * 0.72)];
    return [...out, ...rowOf(TILES[s.round].map((t, i) => ({ kind: "tile", i, text: `${t.side} = ${t.text}`, out: s.slots.includes(i) })))];
  }
  return [...out, ...rowOf([...TAGS.map((text, i) => ({ kind: "tag", i, text, out: s.tags[i] >= 0 })), { kind: "lamp", text: "Bật đèn", off: !tagsFull(s) || s.lit, f: 1.15 }])];
}
const inBox = (b, p, k = 0) => p.x >= b.x - k && p.x <= b.x + b.w + k && p.y >= b.y - k && p.y <= b.y + b.h + k;

/** Corners of the triangle on screen, and where the label of each side goes (AC or DF, AB or DE, BC or EF). */
function corners(s, g, t = shown(s)) {
  const q = world(s, g), m = g.small;
  let B = q.P(0, 0), A = q.P(t.ab, 0), C = q.P(t.ab, t.ac), names = ["A", "B", "C"];
  if (inRound(s, "sides", 2)) { // right angle on top, hypotenuse on the grass
    const c = Math.cos(rad(35)), z = Math.sin(rad(35));
    A = q.P(20 * c * c, 20 * c * z); C = q.P(20, 0); names = ["D", "E", "F"];
  }
  const a = Math.atan2(B[1] - C[1], C[0] - B[0]);
  const off = m ? 16 : 26, mid = mixP(B, C, 0.5);
  let spot = [[A[0] + (m ? 8 : 14), (A[1] + C[1]) / 2], [Math.max((A[0] + B[0]) / 2, B[0] + (m ? 18 : 30)), g.gy + (m ? 16 : 28)], [mid[0] - Math.sin(a) * off, mid[1] - Math.cos(a) * off]];
  if (s.job === "slope") spot[0][0] += m ? 7 : 12; // room for the handle
  if (inRound(s, "sides", 2)) spot = [[(A[0] + C[0]) / 2 + (m ? 34 : 56), (A[1] + C[1]) / 2 - (m ? 12 : 18)], [(A[0] + B[0]) / 2 - (m ? 34 : 56), (A[1] + B[1]) / 2 - (m ? 12 : 18)], [(B[0] + C[0]) / 2, g.gy + (m ? 16 : 28)]];
  else if (s.job === "sides") { spot[0][0] += m ? 28 : 48; spot[2] = [mid[0] - Math.sin(a) * off * 1.9 - (m ? 6 : 14), mid[1] - Math.cos(a) * off * 1.9]; }
  return { ...q, t, A, B, C, a, names, spot };
}
/** Paper: corner positions, the flap that is folded over, and the box on the right. */
function sheetGeo(s, g) {
  const m = g.small, H = g.rowY - g.y0 - (m ? 8 : 20), eqTri = s.round > 0;
  const U = eqTri ? Math.min((g.w * 0.44) / 2, (H - (m ? 34 : 80)) / Math.sqrt(3)) : Math.min(g.w * (m ? 0.36 : 0.4), H - (m ? 34 : 84));
  const x0 = m ? 24 : 70, base = g.rowY - (m ? 24 : 56);
  const P = (x, y) => [x0 + x * U, base - y * U];
  const [B, A, C, from] = eqTri ? [P(0, 0), P(1, 0), P(1, Math.sqrt(3)), P(2, 0)] : [P(0, 0), P(1, 0), P(1, 1), P(0, 1)];
  const to = eqTri ? B : A;
  const bx = eqTri ? P(2, 0)[0] : P(1, 0)[0];
  const rx = Math.max(bx + (eqTri ? (m ? 18 : 50) : m ? 48 : 98), g.w * (m ? 0.52 : 0.56));
  return { U, A, B, C, from, to, eqTri, right: { x: rx, y: g.y0 + (m ? 3 : 10), w: g.w - rx - (m ? 6 : 18), h: H } };
}
const slotBox = (s, g, i) => { const r = sheetGeo(s, g).right, m = g.small, w = m ? 48 : 92, h = m ? 25 : 46; return { x: r.x + r.w - w - (m ? 14 : 40), y: r.y + (m ? 6 : 14) + i * (h + (m ? 7 : 14)), w, h }; };

// ---------- backgrounds ----------
function drawSky(c, g) {
  layer(c, "sky", g, k => {
    const { w, h, gy, small } = g, u = small ? 0.45 : 1;
    k.fillStyle = grad(k, 0, gy, "#137285", "#2f9aa3", "#8fcdb8", "#ffe2a4"); k.fillRect(0, 0, w, gy + 2);
    const sun = k.createRadialGradient(w * 0.8, gy - 70 * u, 4, w * 0.8, gy - 70 * u, 230 * u); sun.addColorStop(0, "rgba(255,236,170,.95)"); sun.addColorStop(1, "rgba(255,226,150,0)"); k.fillStyle = sun; k.fillRect(0, 0, w, gy);
    k.fillStyle = "#fff0c0"; oval(k, w * 0.8, gy - 70 * u, 26 * u);
    const ridge = (base, amp, col, sd) => { k.fillStyle = col; k.beginPath(); k.moveTo(0, gy); for (let x = 0; x <= w + 8; x += 8) k.lineTo(x, gy - base * u - amp * u * (0.55 * Math.sin(x / (118 * u) + sd) + 0.35 * Math.sin(x / (47 * u) + sd * 2.3) + 0.5)); k.lineTo(w + 8, gy); k.fill(); };
    ridge(58, 40, "#7dbcae", 1.2); ridge(44, 26, "#589f8f", 3.9);
    k.fillStyle = grad(k, gy - 46 * u, gy - 26 * u, "#bfe6d6", "#7cc3c4"); k.fillRect(0, gy - 46 * u, w, 22 * u); // the river
    for (let i = 0; i < 26; i++) line(k, [[rnd(i, 1) * w, gy - (42 - rnd(i, 2) * 14) * u], [rnd(i, 1) * w + 22 * u, gy - (42 - rnd(i, 2) * 14) * u]], "rgba(255,255,255,.55)", 1);
    for (const [x, s] of [[0.36, 1], [0.62, 0.7]]) at(k, w * x, gy - 33 * u, u * s, q => { blob(q, "#6b3a1c", -18, -4, 0, 8, 18, -4, 0, 0, -18, -4); poly(q, [[-2, -5], [-2, -32], [13, -7]], "#d9623a"); });
    for (let j = 0; j < 3; j++) for (let x = -20; x < w + 40; x += 74 * u) { k.fillStyle = ["#a9c553", "#c9cf5b", "#8fb94a"][(j + Math.round(x / (74 * u))) % 3 < 0 ? 0 : (j + Math.round(x / (74 * u))) % 3]; path(k, [[x + j * 20 * u, gy - (25 - j * 9) * u], [x + (76 + j * 20) * u, gy - (25 - j * 9) * u], [x + (62 + j * 20) * u, gy - (15 - j * 9) * u], [x - (14 - j * 20) * u, gy - (15 - j * 9) * u]]); k.fill(); }
    at(k, w * 0.5, gy - 21 * u, u, q => { for (const x of [-30, 14]) { q.fillStyle = "#f2dfb4"; q.fillRect(x, -13, 30, 14); poly(q, [[x - 6, -12], [x + 2, -25], [x + 28, -25], [x + 36, -12]], "#b2432c"); q.fillStyle = "#6b3a1c"; q.fillRect(x + 11, -9, 7, 10); } });
    for (let i = 0; i < 6; i++) bamboo(k, w * (0.94 + 0.012 * i), gy - 6 * u, (100 + 34 * rnd(i, 4)) * u, i * 7, -0.12 + 0.05 * i);
    for (let i = 0; i < 4; i++) bamboo(k, w * 0.012 * i, gy - 6 * u, (86 + 40 * rnd(i, 9)) * u, i * 5 + 40, 0.05 + 0.04 * i);
    if (!small) { cloud(k, w * 0.63, g.y0 + 58, 0.9, 0.9); cloud(k, w * 0.9, g.y0 + 128, 0.62, 0.8); cloud(k, w * 0.12, g.y0 + 206, 0.5, 0.7); } else cloud(k, w * 0.56, g.y0 + 24, 0.4, 0.8);
    // the dyke
    k.fillStyle = grad(k, gy - 6 * u, h, "#74b24c", "#4a8d3d", "#2f6a37"); k.fillRect(0, gy - 3 * u, w, h - gy + 3 * u);
    k.fillStyle = "#96cc5e"; k.fillRect(0, gy - 3 * u, w, 4 * u);
    for (let i = 0; i < 150; i++) { const x = rnd(i, 11) * w, y = gy + rnd(i, 12) ** 1.3 * (h - gy), l = (4 + 6 * rnd(i, 13)) * u; line(k, [[x - l * 0.4, y - l * 0.7], [x, y], [x + l * 0.4, y - l]], i % 3 ? "rgba(40,95,40,.5)" : "rgba(175,220,110,.6)", 1.2 * u + 0.3); }
    for (let i = 0; i < 22; i++) { k.fillStyle = ["#fff3c9", "#ffd05c", "#f3a6a0"][i % 3]; oval(k, rnd(i, 21) * w, gy + 8 * u + rnd(i, 22) * (h - gy), 2.4 * u + 0.5); }
  });
}
function drawMat(c, g) { // a woven sedge mat to fold paper on
  layer(c, "mat", g, k => {
    const { w, h, small } = g, q = small ? 9 : 17;
    k.fillStyle = "#e6cf93"; k.fillRect(0, 0, w, h);
    for (let y = 0, j = 0; y < h; y += q, j++) for (let x = (j % 2) * q; x < w; x += q * 2) { k.fillStyle = (Math.floor(x / (q * 8)) + Math.floor(y / (q * 8))) % 2 ? "#dcc07b" : "#efdca6"; k.fillRect(x, y, q, q); line(k, [[x + q * 0.2, y + q * 0.5], [x + q * 0.8, y + q * 0.5]], "rgba(140,100,40,.25)", 1); }
    k.fillStyle = "rgba(170,45,30,.5)"; k.fillRect(0, g.rowY - (small ? 6 : 14), w, small ? 2 : 5); k.fillRect(0, g.rowY - (small ? 2 : 5), w, small ? 1 : 2);
  });
}

// ---------- the frame around the scene ----------
function drawFrame(c, s, g) {
  const m = g.small;
  c.fillStyle = grad(c, 0, g.tabs, "#b12c20", DEEP); c.fillRect(0, 0, g.w, g.tabs); c.fillStyle = GOLD; c.fillRect(0, g.tabs - (m ? 1.5 : 2.5), g.w, m ? 1.5 : 2.5);
  tabs(g).forEach((b, i) => {
    const on = s.job === b.job, hot = s._hot === `tab${b.job}`, done = jobDone(s, b.job);
    if (on || hot) box(c, b.x + (m ? 1.5 : 5), b.y + (m ? 3 : 6), b.w - (m ? 3 : 10), b.h - (m ? 7 : 14), m ? 6 : 10, on ? GOLD : "rgba(255,220,150,.2)");
    const text = m ? TAB_S[b.job] : JOB_NAMES[b.job];
    let size = m ? 10 : 14.5; while (widthOf(c, text, size, true) > b.w - (m ? 5 : done ? 40 : 18)) size -= 0.5;
    T(c, text, b.x + b.w / 2 + (done && !m ? 9 : 0), b.y + b.h / 2 - (m ? 0.5 : 0.5), { size, bold: true, align: "center", color: on ? DEEP : "#ffe9bd" });
    if (done) { const [x, y] = m ? [b.x + b.w - 6, 5.5] : [b.x + 15, b.h / 2 - 1]; c.fillStyle = GREEN; oval(c, x, y, m ? 4.4 : 7.5); tick(c, x, y, m ? 4.4 : 7.5, "#fff"); }
    if (i && !m) line(c, [[b.x, 12], [b.x, g.tabs - 14]], "rgba(255,220,150,.25)", 1);
  });
  // the scroll with the question
  const v = verdict(s), x = m ? 5 : 16, w = g.w - 2 * x, y = g.cardY, h = g.cardH, rod = m ? 5 : 11;
  c.save(); c.shadowColor = "rgba(20,30,20,.35)"; c.shadowBlur = m ? 4 : 10; c.shadowOffsetY = m ? 1.5 : 4; box(c, x + rod / 2, y, w - rod, h, 3, PAPER_C); c.restore();
  if (v.tone === "good" || v.tone === "bad") { c.fillStyle = v.tone === "good" ? "rgba(40,150,90,.13)" : "rgba(235,120,30,.14)"; c.fillRect(x + rod, y, w - rod * 2, h); }
  for (const rx of [x, x + w - rod]) { box(c, rx, y - (m ? 2 : 5), rod, h + (m ? 4 : 10), rod / 2, grad(c, y, y + h, "#c8412f", DEEP)); c.fillStyle = GOLD; c.fillRect(rx, y + 2, rod, m ? 1.5 : 3); c.fillRect(rx, y + h - (m ? 3.5 : 5), rod, m ? 1.5 : 3); }
  const icon = m ? 0 : 58, tx = x + rod + (m ? 5 : 16) + icon, tw = w - 2 * rod - (m ? 9 : 30) - icon;
  if (!m) toneIcon(c, x + rod + 40, y + h / 2, 21, v.tone);
  const dots = s.job === "free" ? 0 : ROUNDS[s.job] * (m ? 17 : 30) + 6;
  const title = v.tone === "ask" || !m ? card(s)[0] : { go: "Thử xem", good: "Đúng rồi", bad: "Chưa đúng" }[v.tone];
  T(c, title, tx, y + (m ? 9.5 : 20), { size: m ? 12 : 18.5, bold: true, color: v.tone === "good" ? GREEN : v.tone === "bad" ? BAD : LAC });
  block(c, v.text, tx, y + (m ? 17 : 32), tw, h - (m ? 19 : 38), { size: m ? 11.5 : 16, min: m ? 9.5 : 12, flat: m });
  if (dots) for (const b of buttons(s, g).filter(q => q.kind === "dot")) {
    const won = isWon(s, s.job, b.i), on = b.i === s.round, [cx, cy, r] = [b.x + b.w / 2, b.y + b.h / 2, m ? 6.2 : 10.5];
    at(c, cx, cy, r, q => { path(q, [[0, -1.25], [1, 0], [0, 1.25], [-1, 0]]); q.fillStyle = won ? GREEN : on ? GOLD : "#f0dfb4"; q.fill(); q.strokeStyle = on ? DEEP : "#c79a55"; q.lineWidth = on ? 0.22 : 0.13; q.stroke(); });
    if (won) tick(c, cx, cy, r * 0.8, "#fff"); else T(c, String(b.i + 1), cx, cy + 0.5, { size: r * 1.15, bold: true, align: "center", color: on ? DEEP : "#8a6a35" });
  }
}
function tick(c, x, y, r, color) { line(c, [[x - r * 0.45, y + r * 0.02], [x - r * 0.1, y + r * 0.4], [x + r * 0.5, y - r * 0.38]], color, r * 0.28); }
const hand = (c, x, y, k) => at(c, x - k, y + k, k, q => { box(q, -5, -13, 5.4, 18, 2.7, DEEP); box(q, -5, -2, 15, 13, 5, DEEP); box(q, -10, -1, 6, 10, 3, DEEP); });
function toneIcon(c, x, y, r, tone) {
  c.fillStyle = { ask: GOLD, go: "#f3bd45", good: GREEN, bad: "#e07a22" }[tone]; oval(c, x, y, r);
  if (tone === "good") tick(c, x, y, r, "#fff");
  else if (tone === "go") hand(c, x, y, r / 20);
  else T(c, tone === "bad" ? "!" : "?", x, y + 1, { size: r * 1.35, bold: true, align: "center", color: tone === "bad" ? "#fff" : DEEP });
}
function drawRow(c, s, g) {
  const m = g.small;
  c.fillStyle = "rgba(35,22,10,.72)"; c.fillRect(0, g.h - g.foot, g.w, g.foot);
  let fs = m ? 9 : 12.5; const ft = footnote(s); while (widthOf(c, ft, fs) > g.w - 8 && fs > 7) fs -= 0.25;
  T(c, ft, g.w / 2, g.h - g.foot / 2 + 0.5, { size: fs, align: "center", color: "#fff3d6" });
  const list = buttons(s, g).filter(b => b.kind !== "tab" && b.kind !== "dot");
  for (const b of list) {
    const hot = s._hot === b.kind + (b.i ?? ""), pressed = s._press === b.kind + (b.i ?? "");
    if (b.kind === "ratio") { drawRatio(c, s, g, b); continue; }
    if (b.kind === "tape") { drawTape(c, s, g, b); continue; }
    if ((b.kind === "tag" || b.kind === "tile") && (b.out || (s._drag?.kind === b.kind && s._drag.i === b.i))) { c.save(); c.setLineDash([5, 4]); box(c, b.x, b.y + 2, b.w, b.h - 4, 9, "rgba(255,248,226,.3)", "rgba(255,248,226,.8)", 1.5); c.restore(); if (b.out) T(c, b.text, b.x + b.w / 2, b.y + b.h / 2, { size: m ? 10.5 : 15, align: "center", bold: true, color: "rgba(60,30,10,.45)" }); continue; }
    if (b.kind === "tag" || b.kind === "tile") { const lift = s._carry?.kind === b.kind && s._carry.i === b.i; if (lift) pulse(c, [b.x + b.w / 2, b.y + b.h / 2], b.h * 0.9, s._clock); chip(c, b.kind, b.i, b.text, b.x + b.w / 2, b.y + b.h / 2 - (hot || lift ? 2 : 0), b.w, b.h - (m ? 4 : 8), m); continue; }
    const strong = ["next", "task", "lamp", "throw", "fold"].includes(b.kind) && !b.off, mine = b.kind === "pick" && b.i === s.pick;
    const good = mine && pickRight(s) && (proved(s) || choices(s).method), bad = mine && !pickRight(s) && (proved(s) || choices(s).method);
    c.save(); c.globalAlpha = b.off ? 0.5 : 1; c.translate(0, pressed ? 1.5 : hot && !b.off ? -1 : 0);
    c.save(); c.shadowColor = "rgba(20,25,10,.4)"; c.shadowBlur = m ? 3 : 7; c.shadowOffsetY = m ? 1.5 : 3;
    box(c, b.x, b.y + 1, b.w, b.h - 2, m ? 8 : 13, good ? "#d9f1df" : bad ? "#ffe2c4" : strong || mine ? grad(c, b.y, b.y + b.h, "#ffd876", "#eda92f") : grad(c, b.y, b.y + b.h, "#fffaf0", "#f7e6c0")); c.restore();
    rr(c, b.x, b.y + 1, b.w, b.h - 2, m ? 8 : 13); c.strokeStyle = good ? GREEN : bad ? BAD : LAC; c.lineWidth = mine || strong ? (m ? 1.8 : 2.6) : m ? 1 : 1.5; c.stroke();
    const text = b.text + (b.kind === "next" ? "  ▸" : "") + (good ? " ✓" : bad ? " ✗" : "");
    block(c, text, b.x + (m ? 4 : 10), b.y + 3, b.w - (m ? 8 : 20), b.h - 6, { size: b.kind === "minus" || b.kind === "plus" ? (m ? 18 : 28) : m ? 12 : 17, min: 8.5, bold: true, center: true, color: good ? GREEN : bad ? BAD : DEEP });
    c.restore();
    if (b.kind === "next") { c.save(); c.globalAlpha = 0.35 + 0.35 * Math.sin(s._clock * 4); rr(c, b.x - 2, b.y - 1, b.w + 4, b.h + 2, m ? 9 : 15); c.strokeStyle = "#fff6c8"; c.lineWidth = 2.5; c.stroke(); c.restore(); }
  }
}
/** A wooden name tag or a number tile. */
function chip(c, kind, i, text, x, y, w, h, m, { state } = {}) {
  const color = kind === "tag" ? ROLE[TAGS[i]] : DEEP;
  c.save(); c.shadowColor = "rgba(20,15,5,.45)"; c.shadowBlur = m ? 3 : 7; c.shadowOffsetY = m ? 1.5 : 3;
  box(c, x - w / 2, y - h / 2, w, h, m ? 6 : 10, grad(c, y - h / 2, y + h / 2, "#fff4d6", "#eed29a")); c.restore();
  rr(c, x - w / 2, y - h / 2, w, h, m ? 6 : 10); c.strokeStyle = state === "good" ? GREEN : state === "bad" ? BAD : color; c.lineWidth = m ? 1.8 : 2.8; c.stroke();
  let size = m ? 12 : 18; while (widthOf(c, text, size, true) > w - (kind === "tag" && w > 60 ? 28 : 8) && size > 8) size -= 0.5;
  if (kind === "tag" && w > (m ? 70 : 130)) { sideLine(c, [x - w / 2 + (m ? 7 : 14), y], [x - w / 2 + (m ? 22 : 42), y], TAGS[i], m ? 3 : 5); T(c, text, x + (m ? 9 : 17), y + 0.5, { size, bold: true, align: "center", color }); } else T(c, text, x, y + 0.5, { size, bold: true, align: "center", color });
  if (state) { c.fillStyle = state === "good" ? GREEN : BAD; oval(c, x + w / 2 - 1, y - h / 2 + 1, m ? 6 : 9); if (state === "good") tick(c, x + w / 2 - 1, y - h / 2 + 1, m ? 6 : 9, "#fff"); else T(c, "✗", x + w / 2 - 1, y - h / 2 + 1.5, { size: m ? 8 : 12, bold: true, align: "center", color: "#fff" }); }
}
const PPM = g => (g.small ? 11 : 20); // px of tape for a metre
function drawTape(c, s, g, b) {
  const m = g.small, v = s._set ?? s.set, mid = b.x + b.w / 2, k = PPM(g);
  c.save(); rr(c, b.x, b.y + 1, b.w, b.h - 2, m ? 7 : 11); c.fillStyle = grad(c, b.y, b.y + b.h, "#fff3a8", "#f5d24a"); c.fill(); c.strokeStyle = "#8a5a10"; c.lineWidth = m ? 1.4 : 2; c.stroke(); c.clip();
  for (let i = Math.max(0, Math.floor(v - b.w / 2 / k) - 1); i <= Math.min(maxSet(s), v + b.w / 2 / k + 1); i++) {
    const x = mid + (i - v) * k, big = i % 5 === 0;
    line(c, [[x, b.y + b.h], [x, b.y + b.h - (big ? b.h * 0.36 : b.h * 0.2)]], "#6b4208", big ? 1.8 : 1);
    if (big && Math.abs(x - mid) > (m ? 24 : 44)) T(c, String(i), x, b.y + b.h * 0.42, { size: m ? 9.5 : 14, align: "center", color: "#6b4208", bold: true });
  }
  c.restore();
  box(c, mid - (m ? 23 : 42), b.y - (m ? 2 : 4), m ? 46 : 84, b.h * 0.66, m ? 6 : 10, LAC, GOLD, m ? 1.4 : 2);
  T(c, `${s.set} m`, mid, b.y - (m ? 2 : 4) + b.h * 0.34, { size: m ? 14 : 22, bold: true, align: "center", color: "#fff" });
  poly(c, [[mid - 5, b.y + b.h * 0.6], [mid + 5, b.y + b.h * 0.6], [mid, b.y + b.h * 0.8]], LAC);
  for (const d of [-1, 1]) headArrow(c, b.x + (d < 0 ? (m ? 7 : 14) : b.w - (m ? 7 : 14)), b.y + b.h * 0.3, d < 0 ? Math.PI : 0, m ? 4 : 7, "rgba(107,66,8,.6)");
}
function drawRatio(c, s, g, b) {
  const t = triangle(s), m = g.small, [a, d] = DEF[b.fn], v = t[b.fn], name = `${b.fn} ${s.atC ? "C" : "α"}`;
  box(c, b.x, b.y + 1, b.w, b.h - 2, m ? 7 : 12, "rgba(255,249,232,.96)", LAC, m ? 1.2 : 1.8);
  if (m) { T(c, name, b.x + b.w / 2, b.y + 11, { size: 11, bold: true, align: "center", color: LAC }); mathLine(c, `${a}/${d} ${eq(v, 2)}`, b.x + b.w / 2, b.y + 26, widthOf(c, `${a}/${d} ${eq(v, 2)}`, 9.5, true) > b.w - 4 ? 8.4 : 9.5, { bold: true, align: "center" }); return; }
  let size = 14.5; const text = `${name} = {${a}|${d}} ${exact(t[SIDE_KEY[a]], 2) && exact(t[SIDE_KEY[d]], 2) ? "=" : "≈"} {${num(t[SIDE_KEY[a]], 2)}|${num(t[SIDE_KEY[d]], 2)}} ${eq(v, 2)}`;
  while (mathLine(c, text, 0, 0, size, { bold: true, dry: true }) > b.w - 12) size -= 0.5;
  mathLine(c, text, b.x + b.w / 2, b.y + b.h / 2, size, { bold: true, align: "center" });
}
function note(c, x, y, w, h, m) { // a leaf from the notebook
  c.save(); c.shadowColor = "rgba(20,30,20,.35)"; c.shadowBlur = m ? 3 : 8; c.shadowOffsetY = m ? 1.5 : 3; box(c, x, y, w, h, m ? 5 : 9, "rgba(255,250,236,.97)"); c.restore();
  rr(c, x, y, w, h, m ? 5 : 9); c.strokeStyle = "#d3a95a"; c.lineWidth = 1.3; c.stroke();
}
function table(c, g, x, y, widths, rows, { size, rowH, hot = -1, head = 0 }) { // head: extra height for a first row with fractions
  const w = widths.reduce((a, b) => a + b, 0), h = rowH * rows.length + head;
  note(c, x, y, w, h, g.small);
  y += head;
  if (hot >= 0) { c.fillStyle = "rgba(243,189,69,.4)"; c.fillRect(x + 1, y + hot * rowH, w - 2, rowH); }
  rows.forEach((r, j) => {
    if (j) line(c, [[x + 3, y + j * rowH], [x + w - 3, y + j * rowH]], j === 1 ? "#b98534" : "rgba(185,133,52,.35)", j === 1 ? 1.4 : 1);
    let px = x;
    r.forEach((t, i) => { let z = size; const o = { bold: j === 0 || j === hot, align: "center", flat: g.small, color: t === "?" || t === "·" ? "#b09468" : INK }; while (mathLine(c, t, 0, 0, z, { ...o, dry: true }) > widths[i] - 4 && z > 7) z -= 0.5; mathLine(c, t, px + widths[i] / 2, y + (j + 0.5) * rowH + 0.5 - (j ? 0 : head / 2), z, o); px += widths[i]; });
  });
  return { w, h };
}

// ---------- scenes ----------
function drawKite(c, s, g, C, a, { lead = false, held = false, k = 1 } = {}) {
  const [x, y] = kiteAt(g, C, a, lead), sway = Math.sin(s._clock * 1.7) * 0.05;
  at(c, x, y, kiteK(g) * k * (held ? 1.1 : 1), q => kite(q, s.kite, s.color, s._clock), sway + (Math.PI / 2 - a) * 0.35 * (lead ? 1 : 0.6));
}
function handleHint(c, s, g, C, a, kind) { // what can be dragged, and which way
  if (s._drag || !canTry(s) || proved(s)) return;
  const [x, y] = kind === "knob" ? C : kiteAt(g, C, a), r = kind === "knob" ? g.r * 1.7 : g.small ? 26 : 56, z = g.small ? 6 : 11;
  pulse(c, [x, y], r, s._clock);
  const beat = 1 + 0.1 * Math.sin(s._clock * 4);
  const dirs = { ray: [-a, Math.PI - a], arc: [-a - Math.PI / 2, -a + Math.PI / 2], up: [-Math.PI / 2, Math.PI / 2], knob: [-Math.PI / 2, Math.PI / 2] }[kind];
  for (const d of dirs) { const [hx, hy] = [x + Math.cos(d) * r * 1.15 * beat, y + Math.sin(d) * r * 1.15 * beat]; if (hy > g.y0 + 4 && hy < g.gy - 2) { c.save(); c.shadowColor = "rgba(20,30,20,.5)"; c.shadowBlur = 4; headArrow(c, hx, hy, d, z, "#fff3b0"); c.restore(); } }
}
/** Sides, right angle, studied angle and names for the triangle of the kite. */
function drawTriangle(c, s, g, q, { text = {}, angle, fly = true, roles } = {}) {
  const { A, B, C, a, t } = q, m = g.small;
  const role = roles ?? (t.atC ? ["kề", "đối", "huyền"] : ["đối", "kề", "huyền"]); // of AC, AB, BC
  c.fillStyle = "rgba(255,246,214,.22)"; path(c, [A, B, C]); c.fill();
  if (t.atC) wedge(c, C, B, A, m ? 26 : 50, DEEP); else wedge(c, B, A, C, m ? 26 : 50, DEEP);
  if (Math.abs(A[1] - C[1]) > (m ? 18 : 28) && Math.abs(A[0] - B[0]) > (m ? 18 : 28)) square(c, A, B, C, m ? 9 : 16);
  sideLine(c, B, A, role[1], g.lw); sideLine(c, A, C, role[0], g.lw); sideLine(c, B, C, role[2], g.lw);
  if (text.opp) pill(c, text.opp, ...q.spot[0], g.f, { color: ROLE[role[0]], align: "left" });
  if (text.adj) { // never under the angle's own label
    const free = angle ? tagEnd(c, g, B, angle) + 3 + (widthOf(c, text.adj, g.f, true) + g.f) / 2 : 0;
    pill(c, text.adj, Math.max(free, q.spot[1][0]), q.spot[1][1], g.f, { color: ROLE[role[1]] });
  }
  if (text.hyp) pill(c, text.hyp, ...q.spot[2], g.f, { color: ROLE[role[2]], rot: -a });
  if (angle) angleTag(c, g, B, angle);
  if (!t.atC && t.alpha > 27 && t.ab * q.S > (m ? 50 : 100)) T(c, "α", B[0] + Math.cos(a / 2) * (m ? 35 : 66), B[1] - Math.sin(a / 2) * (m ? 35 : 66), { size: m ? 12 : 21, bold: true, align: "center", color: DEEP, halo: "rgba(255,248,226,.8)" });
}
const tagEnd = (c, g, B, text) => Math.max(3 + widthOf(c, text, g.f, true) + g.f, B[0] - g.r - 3);
const angleTag = (c, g, B, text) => { const z = g.f, w = widthOf(c, text, z, true) + z; pill(c, text, tagEnd(c, g, B, text) - w / 2, g.gy + (g.small ? 16 : 28), z, { color: DEEP, bg: "#ffe39a" }); };
function drawCorners(c, s, g, q, hot) { for (const [i, p] of [q.A, q.B, q.C].entries()) knob(c, p, g.r, q.names[i], i === (q.t.atC ? 2 : 1) ? LAC : "#5b4632", { hot: hot === i, on: i === (q.t.atC ? 2 : 1) }); }
const degText = a => `α ${eq(a, 1)}°`;
const lens = (t, keys, digits = 1) => Object.fromEntries(Object.entries(keys).map(([k, role]) => [k, `${role} ${about({ opp: t.ac, adj: t.ab, hyp: t.bc }[k], digits)} m`]));
function child(c, s, g, B, joy) { at(c, B[0] - (g.small ? 27 : 62), g.gy + (g.small ? 3 : 8), g.kid, q => person(q, s._clock, { shirt: "#e8577a", dark: "#b0304f", joy })); }

function sceneSize(c, s, g) {
  const q = corners(s, g), now = triangle(s), m = g.small, { B } = q, hold = !!s._drag;
  child(c, s, g, B, isSolved(s));
  if (s.round === 0) { // the triangles measured so far stay behind: the same shape, other sizes
    const far = q.P(...[24, 18]); line(c, [q.C, far], "rgba(255,250,230,.75)", m ? 1.6 : 2.4, m ? [3, 5] : [5, 8]);
    if (!proved(s) && s.len < 25) { c.save(); c.globalAlpha = 0.42; drawKite(c, s, g, far, q.a); c.restore(); pill(c, "dây 30 m: ?", far[0] - (m ? 6 : 10), far[1] + (m ? 17 : 34), g.f, { color: HYP }); }
    for (const l of s.rows) if (l !== s.len) { const [X, Y] = [q.P(l * 0.8, 0), q.P(l * 0.8, l * 0.6)]; line(c, [X, Y], "rgba(207,48,32,.6)", m ? 1.8 : 3, m ? [4, 3] : [8, 5]); c.fillStyle = HYP; oval(c, ...Y, m ? 3 : 5); }
  } else { // the string swings: its end stays on a circle around B
    const R = triangle(s).bc * q.S; c.save(); c.setLineDash(m ? [3, 5] : [5, 8]); c.strokeStyle = "rgba(255,250,230,.75)"; c.lineWidth = m ? 1.6 : 2.4; c.beginPath(); c.arc(...B, R, -rad(75), -rad(15)); c.stroke(); c.restore();
    if (s.round === 1) for (const a of s.rows) if (a !== s.alpha) { const Y = [B[0] + R * Math.cos(rad(a)), B[1] - R * Math.sin(rad(a))]; line(c, [B, Y], "rgba(109,43,140,.4)", m ? 1.4 : 2.4); line(c, [Y, [Y[0], g.gy]], "rgba(207,48,32,.5)", m ? 1.4 : 2.4, m ? [4, 3] : [8, 5]); c.fillStyle = HYP; oval(c, ...Y, m ? 3 : 5); }
  }
  drawKite(c, s, g, q.C, q.a, { held: hold });
  handleHint(c, s, g, q.C, q.a, s.round ? "arc" : "ray");
  drawTriangle(c, s, g, q, { text: lens(now, { opp: "đối", adj: "kề", hyp: "huyền" }), angle: degText(now.alpha) });
  drawCorners(c, s, g, q);
  if (s.round < 2) {
    const blank = Array(Math.max(0, ROWS - s.rows.length)).fill(["·", "·", "·"]);
    const rows = s.round === 0 ? [["đối", "huyền", "{đối|huyền}"], ...s.rows.map(l => [`${num(l * 0.6)} m`, `${l} m`, num((l * 0.6) / l, 2)]), ...blank] : [["α", "sin α", "cos α"], ...s.rows.map(a => [`${a}°`, ...["sin", "cos"].map(f => eq(ratios(a)[f], 2).replace("= ", ""))]), ...blank];
    const widths = m ? (s.round ? [30, 42, 42] : [38, 38, 54]) : s.round ? [66, 90, 90] : [80, 80, 96], w = widths.reduce((a, b) => a + b, 0);
    const size = m ? 10.5 : 16, rowH = m ? 15 : 34;
    if (s.round) table(c, g, g.w - w - (m ? 5 : 18), g.y0 + (m ? 2 : 6), widths, rows, { size, rowH });
    else {
      const x = m ? 5 : 18, y = g.y0 + (m ? 2 : 6), hot = s.rows.indexOf(s.len) + 1 || -1;
      table(c, g, x, y, widths, rows, { size, rowH, hot, head: m ? 0 : 12 });
    }
  } else gauges(c, s, g);
}
/** Three columns against the mark 1. */
function gauges(c, s, g) {
  const m = g.small, w = m ? 120 : 250, h = m ? 92 : 224, x = g.w - w - (m ? 5 : 18), y = g.y0 + (m ? 2 : 6), base = y + h - (m ? 26 : 56), unit = (base - y - (m ? 8 : 16)) / 3.8;
  note(c, x, y, w, h, m);
  const t = ratios(s._alpha ?? s.alpha), now = ratios(s.alpha);
  FN.forEach((fn, i) => {
    const cx = x + (w * (i + 0.5)) / 3 + (m ? 4 : 6), bw = m ? 17 : 36, v = t[fn] * unit, over = now[fn] > 1 + 1e-9;
    box(c, cx - bw / 2, base - v, bw, v, [m ? 3 : 6, m ? 3 : 6, 0, 0], over ? "#e0892a" : "#8fb9b2", over ? BAD : "#3f7a72", m ? 1.2 : 2);
    T(c, `${fn} α`, cx, base + (m ? 7 : 15), { size: m ? 9.5 : 15, bold: true, align: "center" });
    T(c, eq(now[fn], 2), cx, base + (m ? 18 : 37), { size: m ? 9.5 : 15, bold: true, align: "center", color: over ? BAD : INK });
  });
  line(c, [[x + (m ? 13 : 24), base], [x + w - 6, base]], INK, 1.4);
  line(c, [[x + (m ? 13 : 24), base - unit], [x + w - 5, base - unit]], LAC, m ? 1.4 : 2.4, m ? [4, 3] : [8, 5], "butt");
  T(c, "1", x + (m ? 7 : 14), base - unit, { size: m ? 11 : 18, bold: true, align: "center", color: LAC });
}

function lampAt(c, V, a, k) { // an electric torch pointing along a
  at(c, ...V, k, q => { box(q, -42, -7, 30, 14, 4, "#3a4d63", "#1f2c3b", 1.5); poly(q, [[-14, -7], [-2, -11], [-2, 11], [-14, 7]], "#f0b83c"); q.fillStyle = "#fff8cf"; oval(q, -1, 0, 3.4, 10); q.fillStyle = "#d0402e"; q.fillRect(-32, -9, 7, 3); }, a);
}
function sceneSides(c, s, g) {
  const m = g.small;
  if (s.round === 3) return scenePartner(c, s, g);
  const q = corners(s, g), { A, B, C, spot } = q, at3 = [[A, C], [A, B], [B, C]], V = s.round === 1 ? C : B, lit = s.lit ? ease(s._lamp ?? 1) : 0, goal = tagGoal(s);
  if (s.round < 2) { child(c, s, g, B, isSolved(s)); drawKite(c, s, g, C, q.a); }
  c.fillStyle = "rgba(255,246,214,.4)"; path(c, [A, B, C]); c.fill();
  if (s.round === 2) { c.fillStyle = "rgba(246,168,33,.35)"; path(c, [A, B, C]); c.fill(); for (const f of [0.3, 0.6]) line(c, [mixP(B, C, f), mixP(A, C, f * 0.3)], "rgba(138,90,34,.5)", m ? 2 : 4); }
  const far = goal[0] === 0 ? [A, C] : [A, B];
  if (lit) { // the beam: everything between the two arms of the angle, up to the opposite side
    const [p, r] = far.map(e => mixP(V, e, lit)); const gr = c.createRadialGradient(...V, 4, ...V, Math.hypot(C[0] - B[0], C[1] - B[1]));
    gr.addColorStop(0, "rgba(255,240,130,.95)"); gr.addColorStop(1, "rgba(255,225,80,.45)"); path(c, [V, p, r]); c.fillStyle = gr; c.fill();
    if (lit > 0.95) line(c, far, "rgba(255,238,120,.95)", g.lw * 3.4);
  }
  wedge(c, V, ...(s.round === 1 ? [B, A] : [A, C]), m ? 24 : 46, DEEP);
  square(c, A, B, C, m ? 10 : 18);
  const over = s._drag?.kind === "tag" ? nearSide(s, g, s._drag) : -1;
  at3.forEach(([p, r], i) => { const tag = s.tags.indexOf(i); if (over === i) line(c, [p, r], "rgba(255,243,176,.95)", g.lw * 3); sideLine(c, p, r, TAGS[tag], g.lw); });
  drawCorners(c, s, g, { ...q, t: { atC: s.round === 1 } });
  const mid = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3], aim = Math.atan2(mid[1] - V[1], mid[0] - V[0]);
  lampAt(c, [V[0] - Math.cos(aim) * g.r, V[1] - Math.sin(aim) * g.r], aim, m ? 0.55 : 1.05);
  spot.forEach(([x, y], i) => {
    const tag = s.tags.indexOf(i), [w, h] = m ? [54, 23] : [94, 40];
    if (tag >= 0) chip(c, "tag", tag, TAGS[tag], x, y, w, h, m, { state: s.lit ? (goal[tag] === i ? "good" : "bad") : undefined });
    else { c.save(); c.setLineDash([5, 4]); box(c, x - w / 2, y - h / 2, w, h, m ? 6 : 10, over === i ? "rgba(255,243,176,.95)" : "rgba(255,249,232,.75)", "#7b5a2c", m ? 1.4 : 2); c.restore(); T(c, `${SIDES(s)[i]} ?`, x, y + 0.5, { size: m ? 10.5 : 16, align: "center", bold: true, color: "#7b5a2c" }); }
  });
}
function nearSide(s, g, p) {
  const { A, B, C, spot } = corners(s, g), list = [[A, C], [A, B], [B, C]], reach = g.small ? 26 : 48;
  let best = -1, bd = reach;
  list.forEach(([u, v], i) => {
    const L = (v[0] - u[0]) ** 2 + (v[1] - u[1]) ** 2, f = clamp(((p.x - u[0]) * (v[0] - u[0]) + (p.y - u[1]) * (v[1] - u[1])) / L, 0, 1);
    const d = Math.min(Math.hypot(p.x - mix(u[0], v[0], f), p.y - mix(u[1], v[1], f)), Math.hypot(p.x - spot[i][0], p.y - spot[i][1]) * 0.8);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}
function scenePartner(c, s, g) {
  const q = corners(s, g), now = triangle(s), m = g.small, { B, S } = q, target = ratios(PARTNER).sin, v = ratios(s.alpha).cos, open = canTry(s);
  child(c, s, g, B, isSolved(s));
  const R = 20 * S; c.save(); c.setLineDash(m ? [3, 5] : [5, 8]); c.strokeStyle = "rgba(255,250,230,.75)"; c.lineWidth = m ? 1.6 : 2.4; c.beginPath(); c.arc(...B, R, -rad(75), -rad(15)); c.stroke(); c.restore();
  const Y = [B[0] + R * Math.cos(rad(PARTNER)), B[1] - R * Math.sin(rad(PARTNER))];
  if (s.alpha !== PARTNER) { path(c, [B, [Y[0], g.gy], Y]); c.fillStyle = "rgba(255,246,214,.16)"; c.fill(); line(c, [B, Y], "rgba(109,43,140,.45)", m ? 1.6 : 2.6); line(c, [Y, [Y[0], g.gy]], OPP, m ? 2.4 : 4, m ? [4, 3] : [8, 5]); }
  drawKite(c, s, g, q.C, q.a, { held: !!s._drag });
  handleHint(c, s, g, q.C, q.a, "arc");
  drawTriangle(c, s, g, q, { text: { ...lens(now, s.found && s.alpha !== PARTNER ? { adj: "kề" } : { opp: "đối", adj: "kề" }), hyp: "huyền 20 m" }, angle: degText(s.alpha) });
  if (s.found && s.alpha !== PARTNER) { pill(c, `đối ${about(20 * target)} m`, Y[0] + (m ? 7 : 12), (Y[1] + g.gy) / 2, g.f, { color: OPP, align: "left" }); T(c, "35°", B[0] + (m ? 50 : 96), g.gy - (m ? 11 : 19), { size: m ? 10 : 15, bold: true, align: "center", color: DEEP, halo: "rgba(255,248,226,.85)" }); }
  drawCorners(c, s, g, q);
  // the two lengths side by side: opposite of 35° and adjacent of the angle now
  const w = m ? 128 : 270, h = m ? 66 : 142, x = g.w - w - (m ? 5 : 18), y = g.y0 + (m ? 2 : 6), full = w - (m ? 14 : 32), x0 = x + (m ? 7 : 16);
  note(c, x, y, w, h, m);
  const row = (yy, text, role, val) => { T(c, text, x0, yy, { size: m ? 10.5 : 16.5, bold: true }); box(c, x0, yy + (m ? 7 : 13), full, m ? 7 : 14, 3, "#f1e3c0"); sideLine(c, [x0 + 2, yy + (m ? 10.5 : 20)], [x0 + full * val, yy + (m ? 10.5 : 20)], role, m ? 5 : 10); };
  row(y + (m ? 11 : 24), `sin 35° ${eq(target, 3)}`, "đối", target);
  if (open) row(y + (m ? 39 : 84), `cos ${s.alpha}° ${eq(v, 3)}`, "kề", ratios(s._alpha ?? s.alpha).cos); else T(c, "cos ? = 0,574…", x0, y + (m ? 43 : 94), { size: m ? 10.5 : 16.5, bold: true, color: "#8a6a35" });
}

function sceneReel(c, s, g) {
  const q = corners(s, g), m = g.small, { B, A, C, P, S } = q, r = reel(s), fly = s._throw ? ease(s._throw.t) : s.thrown ? 1 : 0, n = s.set, won = isSolved(s), done = s.thrown;
  const kid = s.round === 1 ? 0 : g.kid;
  const u = a => [Math.cos(rad(a)), Math.sin(rad(a))];
  const [cx, sy] = u(r.angle);
  const val = (k, name) => `${name} ${k === r.known ? r.value : won ? about(r[k]) : "?"} m`;
  const roles = { opp: "đối", adj: "kề", hyp: "huyền" };
  const text = Object.fromEntries(Object.entries(roles).filter(([k]) => k === r.known || k === r.ask || won).map(([k, name]) => [k, val(k, name)]));
  const calc = () => { const w = m ? 106 : 210, h = m ? 48 : 108, x = m ? 5 : 18, y = g.y0 + (m ? 2 : 6); note(c, x, y, w, h, m); FN.forEach((fn, i) => T(c, `${fn} ${r.angle}° ${eq(ratios(r.angle)[fn], 3)}`, x + (m ? 8 : 18), y + (m ? 9.5 : 22) + i * (m ? 14.5 : 32), { size: m ? 11 : 18, bold: true, color: s.pick === i && pickRight(s) ? GREEN : INK })); };
  if (s.round === 0) {
    child(c, s, g, B, won);
    const px = C[0] + (m ? 26 : 70), bell = C[1] - g.r - (m ? 15 : 34), top = bell - (m ? 6 : 14);
    bamboo(c, px, g.gy + 2, (g.gy - top) * 1.04, 3); line(c, [[px, top], [C[0], top], [C[0], bell]], "#7da23f", m ? 2.2 : 4.5);
    line(c, [B, C], "rgba(109,43,140,.55)", m ? 1.8 : 3, m ? [4, 4] : [8, 7]);
    drawTriangle(c, s, g, { ...q }, { text, angle: "α = 30°" });
    line(c, [B, C], "rgba(255,248,226,.95)", g.lw + 3); line(c, [B, C], "rgba(109,43,140,.5)", m ? 1.8 : 3, m ? [4, 4] : [8, 7]);
    const E = P(n * fly * cx, n * fly * sy), rest = [B[0] - (m ? 27 : 62), g.gy - (m ? 56 : 128)]; // before the throw it waits above the girl
    if (fly) sideLine(c, B, E, "huyền", g.lw);
    const hit = done && won, swing = hit ? Math.sin(s._clock * 9) * 0.25 * Math.exp(-(s._ping ?? 9) * 0.8) : 0;
    drawKite(c, s, g, mixP(rest, E, clamp(fly * 2.5, 0, 1)), rad(30), { lead: true, k: 0.8 });
    drawCorners(c, s, g, q);
    at(c, C[0], bell, m ? 0.45 : 1.05, z => { blob(z, grad(z, 0, 26, "#ffe07a", "#c98718"), -5, 0, -16, 6, -17, 26, 0, 31, 17, 26, 16, 6, 5, 0); z.strokeStyle = "#7b4a08"; z.lineWidth = 2; z.stroke(); z.fillStyle = "#7b4a08"; oval(z, 0, 30, 4); }, swing);
    if (hit) for (let i = 1; i < 4; i++) { c.globalAlpha = clamp(1.4 - (s._ping ?? 9) * 0.4, 0, 1); c.strokeStyle = GOLD; c.lineWidth = m ? 2 : 4; c.beginPath(); c.arc(...C, (m ? 12 : 26) * i * (0.7 + 0.1 * Math.sin(s._clock * 8)), -2.5, -0.6); c.stroke(); c.globalAlpha = 1; }
    if (done && !won) gap(c, g, E, C);
    pill(c, text.opp, ...q.spot[0], g.f, { color: OPP, align: "left" }); // over the bamboo pole
  } else if (s.round === 1) {
    child(c, s, g, B, won);
    const target = P(r.adj, 0), drops = s._throw || done;
    line(c, [B, C], HYP, g.lw);
    if (won) drawTriangle(c, s, g, q, { text: { ...text }, angle: "α = 40°" });
    else {
      const E = mixP(B, C, 0.6); wedge(c, B, [B[0] + 50, B[1]], C, m ? 26 : 50, DEEP); sideLine(c, B, E, "huyền", g.lw); sideLine(c, B, P(s._set ?? n, 0), "kề", g.lw);
      pill(c, "huyền 25 m", ...q.spot[2], g.f, { color: HYP, rot: -q.a }); angleTag(c, g, B, "α = 40°");
      const F = P(s._set ?? n, 0); pill(c, pickRight(s) ? `kề ${n} m` : "kề ? m", Math.max((B[0] + F[0]) / 2, B[0] + (m ? 26 : 44)), g.gy + (m ? 16 : 28), g.f, { color: ADJ });
    }
    if (won) drawKite(c, s, g, C, q.a);
    else for (const [dx, dy, k] of [[0, 0, 1], [-0.8, 0.35, 0.6], [0.8, 0.3, 0.66]]) cloud(c, C[0] + dx * (m ? 34 : 84), C[1] + dy * (m ? 20 : 46) - (m ? 4 : 8), (m ? 0.52 : 1.25) * k);
    const F = won ? target : P(s._set ?? n, 0);
    c.strokeStyle = LAC; c.lineWidth = m ? 1.8 : 3; c.fillStyle = "rgba(255,226,120,.75)"; c.beginPath(); c.ellipse(F[0], F[1] + 1, S * 0.5, m ? 3 : 6, 0, 0, TAU); c.fill(); c.stroke(); // the ring is 1 m wide: ±0,5 m
    at(c, F[0] - (m ? 15 : 36), g.gy + (m ? 4 : 10), g.kid, z => person(z, s._clock, { shirt: "#3f8fd0", dark: "#235f94", hat: "none", pose: "basket", joy: won }));
    if (drops) {
      const y = mix(C[1] + (m ? 14 : 34), g.gy, done ? 1 : s._throw.t ** 1.6), k = m ? 0.42 : 1;
      if (!won) line(c, [[target[0], C[1] + (m ? 12 : 30)], [target[0], y]], OPP, m ? 1.6 : 3, m ? [4, 3] : [8, 6]);
      at(c, target[0] - (won ? (m ? 15 : 36) : 0), y - (won ? (m ? 41 : 91) : 0), k, z => { if (!done) { blob(z, "#fff4d0", -22, -34, 0, -64, 22, -34, 0, -42, -22, -34); line(z, [[-20, -35], [0, -18], [20, -35]], "#8a5a22", 1.6); } box(z, -10, -19, 20, 19, 3, "#e2402e", "#8c1a12", 1.6); line(z, [[0, -19], [0, 0]], GOLD, 4); line(z, [[-10, -10], [10, -10]], GOLD, 4); });
      if (done && !won) gap(c, g, [F[0], g.gy - (m ? 5 : 10)], [target[0], g.gy - (m ? 5 : 10)]);
    }
    knob(c, B, g.r, "B", LAC, { on: true });
    if (won) { knob(c, C, g.r, "C", "#5b4632"); knob(c, A, g.r, "A", "#5b4632"); }
    if (!won && pickRight(s) && !s._throw && !s._drag) for (const d of [-1, 1]) headArrow(c, F[0] + d * (m ? 13 : 26) * (1 + 0.1 * Math.sin(s._clock * 4)), g.gy - (m ? 8 : 16), d < 0 ? Math.PI : 0, m ? 5 : 9, "#fff3b0");
  } else {
    const h = g.gy - C[1];
    bamboo(c, A[0] + (m ? 5 : 11), g.gy + 3, h * 1.02, 12, 0.02); bamboo(c, A[0] + (m ? 14 : 34), g.gy + 3, h * 0.9, 31, 0.1); bamboo(c, A[0] + (m ? 9 : 22), g.gy + 3, h * 0.72, 57, -0.03);
    at(c, B[0] - (m ? 27 : 62), g.gy + (m ? 3 : 8), kid, z => person(z, s._clock, { shirt: "#e8577a", dark: "#b0304f", joy: won, pose: "none" }));
    drawTriangle(c, s, g, q, { text: { ...text, hyp: won ? text.hyp : undefined, opp: undefined }, angle: "α = 50°", roles: ["đối", "kề", won ? "huyền" : undefined] });
    if (!won) line(c, [B, C], "rgba(255,240,150,.9)", m ? 2 : 3.4, m ? [5, 4] : [10, 7]);
    drawKite(c, s, g, C, rad(80), { k: 0.8 });
    const l = s._throw || done ? mix(0, n, fly) : 0;
    if (l) { const x = A[0] - (m ? 5 : 9), top = P(0, l)[1]; if (top > -40) { line(c, [[x, g.gy], [x, top]], "#fff8e2", g.lw + 4); line(c, [[x, g.gy], [x, top]], "#b9772f", g.lw + 1); curve(c, "#7b4a17", m ? 2.4 : 4, x, top, x + (m ? 6 : 13), top - (m ? 7 : 15), x + (m ? 8 : 17), top + (m ? 1 : 3)); } if (done && !won) gap(c, g, [x, top], [x, C[1]]); }
    pill(c, text.opp ?? "", ...q.spot[0], g.f, { color: OPP, align: "left" });
    drawCorners(c, s, g, q);
  }
  calc();
}
/** Show a miss: how far the end is from where it should be. */
function gap(c, g, p, q) {
  const m = g.small; line(c, [p, q], "#fff", m ? 5 : 9); line(c, [p, q], BAD, m ? 2.4 : 4.4, m ? [4, 3] : [8, 5], "butt");
  c.fillStyle = BAD; oval(c, ...p, m ? 6 : 11); T(c, "✗", p[0], p[1] + 0.5, { size: m ? 8.5 : 15, bold: true, align: "center", color: "#fff" });
}

function protractor(c, V, r, m) {
  c.save(); c.beginPath(); c.moveTo(...V); c.arc(...V, r, -Math.PI / 2, 0); c.closePath(); c.fillStyle = "rgba(255,240,150,.42)"; c.fill(); c.strokeStyle = "#8a5a10"; c.lineWidth = m ? 1.2 : 2; c.stroke();
  for (let a = 0; a <= 90; a += m ? 10 : 5) { const big = a % 10 === 0, k = big ? 0.88 : 0.94, u = [Math.cos(rad(a)), -Math.sin(rad(a))]; line(c, [[V[0] + u[0] * r * k, V[1] + u[1] * r * k], [V[0] + u[0] * r, V[1] + u[1] * r]], "#6b4208", big ? 1.5 : 0.9); if (a % 30 === 0 || (!m && a === 45)) T(c, String(a), V[0] + u[0] * r * (m ? 0.72 : 0.79), V[1] + u[1] * r * (m ? 0.72 : 0.79) - (a ? 0 : m ? 5 : 8), { size: m ? 8.5 : 10.5, align: "center", bold: true, color: "#6b4208" }); }
  c.restore();
}
function sign(c, x, y, k, text) {
  at(c, x, y, k, q => { box(q, -3, -62, 6, 62, 2, "#d9dde2", "#7d858e", 1.2); q.lineJoin = "round"; path(q, [[0, -128], [40, -60], [-40, -60]]); q.fillStyle = "#ffd42e"; q.fill(); q.strokeStyle = "#d3281c"; q.lineWidth = 8; q.stroke(); T(q, text, 0, -76, { size: text.length > 3 ? 18 : 21, bold: true, align: "center", color: "#1d1210" }); });
}
function sceneSlope(c, s, g) {
  const q = corners(s, g), m = g.small, { A, B, C, P, S } = q, won = isSolved(s), open = canTry(s);
  const R = m ? 58 : 118;
  if (s.round < 2) {
    poly(c, [B, [B[0], g.gy + 2], [A[0], g.gy + 2], A, C], grad(c, C[1], g.gy, "#8a9f4a", "#a8763c")); // the earth of the ramp
    poly(c, [C, A, [A[0] + (m ? 200 : 400), A[1]], [A[0] + (m ? 200 : 400), C[1]]], grad(c, C[1], g.gy, "#7fb551", "#4f9140")); // the dyke behind it
    for (let i = 1; i < 6; i++) { const y = mix(C[1], A[1], i / 6); line(c, [[A[0] + 6, y], [g.w, y]], "rgba(40,95,40,.22)", 1); }
    if (open) protractor(c, B, R, m);
    sign(c, B[0] - (m ? 32 : 66), g.gy + (m ? 2 : 6), m ? 0.5 : 0.95, s.round ? "100%" : "10%");
    drawTriangle(c, s, g, q, { text: { opp: `đối ${s.rise} m`, adj: `kề ${RUN} m` }, angle: open ? degText(triangle(s).alpha) : "α = ?" });
    // the buffalo tries the road once it is built
    const w = won ? clamp((s._ping ?? 9) / (s.round ? 2.2 : 3), 0, 1) : 0, f = s.round ? 0.5 + 0.12 * Math.sin(Math.min(1, w * 3) * Math.PI / 2) - 0.42 * clamp(w * 1.5 - 0.5, 0, 1) ** 2 : 0.5 + 0.34 * ease(w);
    at(c, ...mixP(B, C, f), m ? 0.36 : 0.78, z => buffalo(z, s._clock, won && w < 1), -q.a);
    drawCorners(c, s, g, q, s._hot === "road" ? 2 : -1);
    handleHint(c, s, g, C, q.a, "knob");
    if (won && s.round && w >= 1) pill(c, m ? "Trâu tuột mất!" : "Dốc quá, trâu tuột xuống mất!", B[0] + (m ? 48 : 118), g.gy - (m ? 14 : 34), m ? 9.5 : 14, { color: DEEP, align: "left" });
    return;
  }
  // a road whose height and length are measured; a board turns until its sine fits
  const tilt = Math.asin(SLOPE[2].height / SLOPE[2].road), top = P(10 * Math.cos(tilt), 10 * Math.sin(tilt)), foot = [top[0], g.gy];
  poly(c, [B, foot, top], grad(c, top[1], g.gy, "#93a94e", "#a8763c"));
  poly(c, [top, foot, [g.w + 9, g.gy], [g.w + 9, top[1]]], grad(c, top[1], g.gy, "#7fb551", "#4f9140"));
  at(c, B[0] - (m ? 14 : 48), g.gy + (m ? 3 : 8), m ? 0.36 : 0.78, z => person(z, s._clock, { shirt: "#e8577a", dark: "#b0304f", joy: won, pose: "none" }));
  sideLine(c, foot, top, "đối", g.lw); sideLine(c, B, top, "huyền", g.lw); sideLine(c, B, foot, "kề", g.lw * 0.7);
  square(c, foot, B, top, m ? 9 : 16);
  if (won) wedge(c, B, foot, top, m ? 40 : 90, DEEP);
  pill(c, "đối 3,4 m", foot[0] + (m ? 29 : 52), (top[1] + foot[1]) / 2, g.f, { color: OPP, align: "left" });
  const mid = mixP(B, top, 0.66); pill(c, "huyền 10 m", mid[0] + Math.sin(tilt) * (m ? 14 : 24), mid[1] + Math.cos(tilt) * (m ? 14 : 24), g.f, { color: HYP, rot: -tilt });
  if (open) {
    const E = C; line(c, [B, E], "rgba(60,30,10,.35)", g.lw * 2.6); line(c, [B, E], "#e7c27a", g.lw * 2.1); line(c, [B, E], "#8a5a22", 1.4, m ? [6, 5] : [12, 9]);
    knob(c, E, g.r * 1.15, "↕", LAC, { hot: s._hot === "road" }); handleHint(c, s, g, E, q.a, "knob");
    const lo = clamp(s.tilt - 2, TILT.min, TILT.max - 4), rows = [["α", "sin α"], ...Array.from({ length: 5 }, (_, i) => [`${lo + i}°`, about(ratios(lo + i).sin, 3)])];
    const w = m ? [40, 56] : [80, 110]; table(c, g, m ? 5 : 18, g.y0 + (m ? 2 : 6), w, rows, { size: m ? 10.5 : 17, rowH: m ? 14.5 : 31, hot: s.tilt - lo + 1 });
  }
  knob(c, B, g.r, "B", LAC, { on: true });
  pill(c, open ? `α = ${s.tilt}°` : "α = ?", B[0] + (m ? 34 : 76), g.gy + (m ? 16 : 28), g.f, { color: DEEP, bg: "#ffe39a" });
}

function sceneDouble(c, s, g) {
  const q = corners(s, g), now = triangle(s), m = g.small, { B, P, S, A, C } = q, all = marks(s), seen = s.found, r = s.round, won = isSolved(s);
  const fade = seen ? ease(s._marks ?? 1) : 0, halo = "rgba(255,250,236,.92)", lab = m ? 10 : 14.5;
  if (r !== 1) {
    child(c, s, g, B, won);
    c.save(); c.setLineDash(m ? [3, 5] : [5, 8]); c.strokeStyle = "rgba(255,250,230,.8)"; c.lineWidth = m ? 1.6 : 2.4; c.beginPath(); c.arc(...B, 20 * S, -rad(75), 0); c.stroke(); c.restore();
    c.globalAlpha = fade;
    const rx = P(20, 0)[0] + (m ? 9 : 22);
    if (seen) for (const k of all) {
      const e = P(20 * Math.cos(rad(k.a)), 20 * Math.sin(rad(k.a)));
      if (k.a) line(c, [B, e], "rgba(109,43,140,.35)", m ? 1.2 : 2);
      if (r === 0) { line(c, [e, [rx, e[1]]], "rgba(207,48,32,.55)", m ? 1.2 : 2, m ? [3, 3] : [6, 5]); T(c, `${about(k.v)} m`, rx + (m ? 6 : 12), e[1] - (k.a ? 0 : m ? 5 : 8), { size: lab, bold: true, color: OPP, halo }); }
      else { line(c, [e, [e[0], g.gy]], "rgba(28,79,168,.55)", m ? 1.2 : 2, m ? [3, 3] : [6, 5]); if ((!m || k.a >= 30) && k.a !== s.alpha) T(c, num(k.v), e[0] + (k.a ? 0 : m ? 0 : 14), g.gy - (m ? 8 : 14) - (!m && k.a === 0 ? 20 : 0), { size: lab, bold: true, align: "center", color: ADJ, halo }); }
      if (k.a && k.a !== s.alpha && (!m || k.a > 15 || r === 0)) T(c, `${k.a}°`, e[0] - (m ? 2 : 4), e[1] - (m ? 9 : 16), { size: lab * 0.92, bold: true, align: "center", color: DEEP, halo });
      if (r === 0 && k.a) { const y1 = P(0, k.v)[1], y0 = P(0, k.v - k.step)[1], bx = rx + (m ? 50 : 92); line(c, [[bx, y0 - 2], [bx, y1 + 2]], GOLD, m ? 3 : 6, [], "butt"); T(c, `+${num(k.step)}`, bx + (m ? 5 : 10), (y0 + y1) / 2, { size: lab, bold: true, color: INK, halo }); }
    }
    if (seen && r === 0) { const y = P(0, 20)[1]; line(c, [[B[0], y], [rx, y]], "rgba(163,39,29,.7)", m ? 1.2 : 2, m ? [2, 4] : [4, 7]); T(c, "20 m", rx + (m ? 6 : 12), y, { size: lab, bold: true, color: DEEP, halo }); }
    c.globalAlpha = 1;
    drawKite(c, s, g, C, q.a, { held: !!s._drag });
    handleHint(c, s, g, C, q.a, "arc");
    drawTriangle(c, s, g, q, { text: { ...lens(now, r === 0 ? { opp: "đối" } : { adj: "kề" }), hyp: "huyền 20 m" }, angle: degText(s.alpha) });
    drawCorners(c, s, g, q);
    return;
  }
  // the festival pole with a lantern
  at(c, B[0] - (m ? 27 : 62), g.gy + (m ? 3 : 8), g.kid, z => person(z, s._clock, { shirt: "#e8577a", dark: "#b0304f", joy: won, pose: "none" }));
  const top = P(MAST, 23.4), x = A[0];
  line(c, [[x, g.gy], top], "#6b4a1c", g.lw + 2.4); line(c, [[x, g.gy], top], "#c79a4a", g.lw);
  at(c, ...top, m ? 0.45 : 1, z => { blob(z, "#6aa63f", 0, 0, 10, -22, 28, -20, 14, -12, 0, 0); blob(z, "#4d8a34", 0, 0, -8, -26, -26, -22, -14, -10, 0, 0); blob(z, "#e2402e", 0, 4, 18, 2 + Math.sin(s._clock * 4) * 3, 42, 6, 26, 12, 40, 20, 18, 16, 0, 16); });
  c.globalAlpha = fade;
  if (seen) for (const k of all) {
    const e = P(MAST, k.v); line(c, [[e[0] - (m ? 5 : 10), e[1]], [e[0] + (m ? 5 : 10), e[1]]], INK, m ? 1.4 : 2.4);
    if (k.a) line(c, [B, e], "rgba(109,43,140,.35)", m ? 1.2 : 2);
    const lx = e[0] + (m ? 66 : 122);
    T(c, `${about(k.v)} m`, lx, e[1] - (k.a ? 0 : m ? 5 : 8), { size: lab, bold: true, color: OPP, halo }); if (k.a) line(c, [[e[0] + (m ? 6 : 12), e[1]], [lx - 4, e[1]]], "rgba(207,48,32,.4)", 1, [3, 3]);
    if (k.a) { const y1 = e[1], y0 = P(0, k.v - k.step)[1], bx = lx + (m ? 50 : 92); line(c, [[bx, y0 - 2], [bx, y1 + 2]], GOLD, m ? 3 : 6, [], "butt"); T(c, `+${num(k.step)}`, bx + (m ? 5 : 10), (y0 + y1) / 2, { size: lab, bold: true, color: INK, halo }); T(c, `${k.a}°`, bx + (m ? 30 : 62), y1 + (m ? 1 : 0), { size: lab * 0.92, bold: true, color: DEEP, halo }); }
  }
  c.globalAlpha = 1;
  drawTriangle(c, s, g, q, { text: lens(now, { adj: "kề", ...(seen ? {} : { opp: "đối" }) }), angle: degText(s.alpha) });
  if (seen) pill(c, `đối ${about(now.ac)} m`, q.spot[0][0] - (m ? 1 : 0), q.spot[0][1], g.f, { color: OPP, align: "left" });
  const glow = c.createRadialGradient(...C, 2, ...C, m ? 26 : 56); glow.addColorStop(0, "rgba(255,220,110,.9)"); glow.addColorStop(1, "rgba(255,200,80,0)"); c.fillStyle = glow; oval(c, ...C, m ? 26 : 56);
  at(c, ...C, (m ? 0.46 : 1) * (s._drag ? 1.12 : 1), z => { z.fillStyle = TINT[s.color][1]; box(z, -13, -27, 26, 7, 2, TINT[s.color][1]); z.fillStyle = TINT[s.color][0]; oval(z, 0, 0, 25, 22); z.strokeStyle = TINT[s.color][2]; z.lineWidth = 2; for (const k of [0.35, 0.75]) { z.beginPath(); z.ellipse(0, 0, 25 * k, 22, 0, 0, TAU); z.stroke(); } box(z, -13, 20, 26, 6, 2, TINT[s.color][1]); for (const i of [-6, 0, 6]) line(z, [[i, 26], [i + Math.sin(s._clock * 3 + i) * 2, 42]], GOLD, 2.4); });
  drawCorners(c, s, g, q);
  handleHint(c, s, g, C, Math.PI / 2, "knob");
}

function tools(c, x, y) { // bamboo sticks, scissors and a reel, left on the mat
  at(c, x - 110, y, 1, q => { for (const [a, o] of [[-0.16, -9], [0.04, 0], [-0.05, 9]]) { q.save(); q.rotate(a); line(q, [[-62, o], [62, o]], "#8a6a2c", 7); line(q, [[-62, o], [62, o]], "#cfa94f", 4.6); for (const n of [-30, 5, 38]) line(q, [[n, o - 3], [n, o + 3]], "#8a6a2c", 1.6); q.restore(); } });
  at(c, x + 22, y, 1, q => { for (const f of [-1, 1]) { line(q, [[-6, 0], [44, f * 11]], "#7d8a99", 6); line(q, [[-6, 0], [44, f * 11]], "#d6dee6", 3); q.strokeStyle = LAC; q.lineWidth = 6; q.beginPath(); q.ellipse(-24, -f * 12, 14, 9, -f * -0.5, 0, TAU); q.stroke(); } q.fillStyle = "#4a5664"; oval(q, -4, 0, 3.4); });
  at(c, x + 126, y, 1, q => { box(q, -24, -20, 48, 40, 6, HYP); for (let i = -16; i <= 16; i += 5) line(q, [[-22, i], [22, i - 3]], "#c9a2dd", 1.4); box(q, -32, -26, 64, 8, 3, "#b9772f", "#7b4a17"); box(q, -32, 18, 64, 8, 3, "#b9772f", "#7b4a17"); curve(q, HYP, 2.4, 22, 10, 50, 18, 46, -8, 44, -26, 62, -22); });
}
const TILE_POS = { AB: ["A", "B"], AC: ["A", "C"], BC: ["B", "C"] };
function scenePaper(c, s, g) {
  const m = g.small, z = sheetGeo(s, g), f = s.folded ? ease(s._fold ?? 1) : s._drag?.kind === "flap" ? s._drag.f : 0, { A, B, C, from, to } = z;
  const [main, dark, trim] = TINT[s.color], P = PAPER[s.round], solved = isSolved(s);
  const flap = mixP(from, to, f), shadow = () => { c.shadowColor = "rgba(70,40,5,.4)"; c.shadowBlur = m ? 5 : 12; c.shadowOffsetY = m ? 2 : 5; };
  if (f > 0) { c.save(); c.setLineDash([5, 4]); path(c, z.eqTri ? [A, from, C] : [B, from, C]); c.strokeStyle = "rgba(90,50,10,.45)"; c.lineWidth = 1.4; c.stroke(); c.restore(); }
  c.save(); shadow(); poly(c, [A, B, C], main); c.restore();
  c.save(); path(c, [A, B, C]); c.clip(); c.globalAlpha = 0.3; for (let i = -9; i < 22; i++) line(c, [[B[0] + i * (m ? 12 : 24), B[1]], [B[0] + (i + 9) * (m ? 12 : 24), B[1] - (m ? 108 : 216) * 1.6]], trim, m ? 1.2 : 2.4); c.restore();
  c.save(); shadow(); if (f > 0.5) { c.globalAlpha = 0.93; poly(c, z.eqTri ? [A, flap, C] : [B, flap, C], dark); } else poly(c, z.eqTri ? [A, flap, C] : [B, flap, C], main); c.restore();
  path(c, z.eqTri ? [A, flap, C] : [B, flap, C]); c.strokeStyle = CREAM; c.lineWidth = 1.2; c.stroke();
  if (!s.folded) { line(c, z.eqTri ? [A, C] : [B, C], CREAM, m ? 1.6 : 2.6, m ? [5, 4] : [9, 7]);
    if (z.eqTri) { pill(c, "2", ...mixP(B, C, 0.5).map((v, i) => v - (i ? 6 : m ? 13 : 24)), g.f); pill(c, "2", (B[0] + from[0]) / 2, B[1] + (m ? 13 : 28), g.f); } else { pill(c, "1", (B[0] + A[0]) / 2, B[1] + (m ? 13 : 28), g.f); pill(c, "1", B[0] - (m ? 13 : 26), (B[1] + from[1]) / 2, g.f); }
    if (s._drag?.kind !== "flap") pulse(c, flap, m ? 15 : 28, s._clock, "#fff8e0"); knob(c, flap, m ? 9.5 : 16, "", LAC, { hot: s._hot === "flap" }); hand(c, ...flap, m ? 0.5 : 0.85);
    if (s._drag?.kind !== "flap") { const n = (s._clock * 0.6) % 1, h = mixP(from, to, 0.12 + n * 0.55), a = Math.atan2(to[1] - from[1], to[0] - from[0]); c.globalAlpha = 1 - n; headArrow(c, ...h, a, m ? 7 : 13, CREAM); c.globalAlpha = 1; }
  } else {
    const V = P.at === "B" ? B : C, ends = P.at === "B" ? [A, C] : [B, A];
    wedge(c, V, ...ends, m ? 26 : 56, DEEP); square(c, A, B, C, m ? 9 : 17);
    const roles = P.at === "B" ? { AC: "đối", AB: "kề", BC: "huyền" } : { AB: "đối", AC: "kề", BC: "huyền" };
    for (const [n, [p, q]] of Object.entries(TILE_POS)) sideLine(c, z[p], z[q], solved ? roles[n] : undefined, g.lw * 0.8);
    const spot = { AB: [(A[0] + B[0]) / 2, B[1] + (m ? 13 : 28)], AC: [A[0] + (m ? 14 : 30), (A[1] + C[1]) / 2], BC: [(B[0] + C[0]) / 2 - (m ? 13 : 26), (B[1] + C[1]) / 2 - (m ? 9 : 17)] };
    TILES[s.round].forEach(t => { if (solved) spot.AC[0] = A[0] + (m ? 24 : 48); pill(c, solved ? `${roles[t.side]} ${t.text}` : t.text, spot[t.side][0] - (solved && t.side === "BC" ? (m ? 13 : 24) : 0), spot[t.side][1], g.f, solved ? { color: ROLE[roles[t.side]] } : {}); });
    const mid = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3], u = Math.hypot(mid[0] - V[0], mid[1] - V[1]); T(c, `${P.angle}°`, V[0] + ((mid[0] - V[0]) / u) * (m ? 38 : 80), V[1] + ((mid[1] - V[1]) / u) * (m ? 38 : 80), { size: m ? 12 : 21, bold: true, align: "center", color: "#fff", halo: DEEP });
    for (const [n, p] of [["A", A], ["B", B], ["C", C]]) knob(c, p, g.r, n, p === V ? LAC : "#5b4632", { on: p === V });
  }
  // the fraction to build
  const r = z.right, [a, b] = [slotBox(s, g, 0), slotBox(s, g, 1)], boxH = b.y + b.h + (m ? 7 : 14) - r.y, ly = (a.y + a.h + b.y) / 2;
  note(c, r.x, r.y, r.w, boxH, m);
  T(c, `${P.fn} ${P.angle}° =`, a.x - (m ? 9 : 20), ly, { size: m ? 16 : 30, bold: true, align: "right", color: DEEP });
  line(c, [[a.x - (m ? 4 : 8), ly], [a.x + a.w + (m ? 4 : 8), ly]], INK, m ? 2 : 3.6);
  [a, b].forEach((q, i) => {
    const t = s.slots[i], over = s._drag?.kind === "tile" && inBox(q, s._drag, 8), full = s.slots.every(k => k >= 0);
    if (t >= 0 && !(s._drag?.kind === "tile" && s._drag.i === t)) chip(c, "tile", t, TILES[s.round][t].text, q.x + q.w / 2, q.y + q.h / 2, q.w, q.h, m, { state: full ? (solved ? "good" : "bad") : undefined });
    else { c.save(); c.setLineDash([5, 4]); box(c, q.x, q.y, q.w, q.h, m ? 6 : 10, over ? "#ffe39a" : "rgba(243,189,69,.16)", "#a8762c", m ? 1.4 : 2.2); c.restore(); T(c, s.folded ? "?" : "", q.x + q.w / 2, q.y + q.h / 2, { size: m ? 13 : 24, bold: true, align: "center", color: "#b58c4a" }); }
  });
  // the table of special angles fills up as the papers are solved
  const got = { 45: isWon(s, "paper", 0), 60: isWon(s, "paper", 1), 30: isWon(s, "paper", 2) };
  const frac = t => (t.includes("/") ? `{${t.replace("/", "|")}}` : t), cell = (a0, fn) => (got[a0] ? frac(EXACT[a0][fn]) : "?");
  const rows = [["", "30°", "45°", "60°"], ...["sin", "cos", "tan", "cot"].map(fn => [fn, ...[30, 45, 60].map(k => cell(k, fn))])];
  const ty = r.y + boxH + (m ? 6 : 14), rowH = Math.min(m ? 21 : 46, (g.rowY - (m ? 5 : 18) - ty) / 5), w = r.w / 4.3;
  table(c, g, r.x, ty, [w, w * 1.1, w * 1.1, w * 1.1], rows, { size: m ? 11 : 16, rowH });
  if (!m && g.rowY - ty - rowH * 5 > 96) tools(c, r.x + r.w / 2 - 22, ty + rowH * 5 + 62);
}

function sceneFree(c, s, g) {
  const q = corners(s, g), now = triangle(s), m = g.small, { B, C, A } = q;
  child(c, s, g, B, !!s.task && taskMet(s.alpha, s.task));
  drawKite(c, s, g, C, q.a, { held: !!s._drag });
  const [o, a] = s.atC ? ["kề", "đối"] : ["đối", "kề"];
  drawTriangle(c, s, g, q, { text: lens(now, { opp: o, adj: a, hyp: "huyền" }, m ? 1 : 2), angle: `α = ${s.alpha}°` });
  drawCorners(c, s, g, q, s._hot === "B" ? 1 : s._hot === "C" ? 2 : -1);
  if (!s._drag) { const [x, y] = kiteAt(g, C, q.a); if (s._clock < 6) pulse(c, [x, y], m ? 26 : 56, s._clock); }
  // which angle is being looked at
  const w = m ? 118 : 224, h = m ? 34 : 66, x = g.w - w - (m ? 5 : 18), y = g.y0 + (m ? 2 : 6);
  note(c, x, y, w, h, m);
  T(c, s.atC ? `Đang xét góc C = ${90 - s.alpha}°` : `Đang xét góc B = ${s.alpha}°`, x + w / 2, y + h * 0.3, { size: m ? 9.5 : 16, bold: true, align: "center", color: LAC });
  T(c, `Chạm ${s.atC ? "B" : "C"} để xét góc ${s.atC ? "B" : "C"}`, x + w / 2, y + h * 0.7, { size: m ? 9 : 14, align: "center" });
}
const SCENE = { size: sceneSize, sides: sceneSides, reel: sceneReel, slope: sceneSlope, double: sceneDouble, paper: scenePaper, free: sceneFree };

function drawParty(c, s, g) {
  if (!s._party) return;
  const t = s._party, k = g.small ? 0.6 : 1;
  for (let i = 0; i < 60; i++) { c.save(); c.globalAlpha = clamp(2.6 - t, 0, 1); c.translate(rnd(i, 1) * g.w + Math.sin(t * 3 + i) * 14, g.y0 - 20 + (t * (0.3 + 0.4 * rnd(i, 2)) - 0.2 * rnd(i, 3)) * g.h); c.rotate(t * 5 + i); c.fillStyle = [LAC, GOLD, "#35a566", "#2f66c4", "#fff3c9"][i % 5]; if (rnd(i, 3) * 0.2 < t * 0.3) c.fillRect(-5 * k, -3 * k, 10 * k, 6 * k); c.restore(); }
}
function draw(c, s, view) {
  wake(s);
  const g = geo(view);
  s._geo = g;
  if (s.job === "paper") drawMat(c, g); else drawSky(c, g);
  if (s.job !== "paper") { // two small kites far away, only for life
    for (const [i, x, y, k] of [[0, 0.34, 0.2, 0.15], [1, 0.72, 0.42, 0.11]]) if (!g.small || i) at(c, g.w * x + Math.sin(s._clock * 0.5 + i * 2) * 8, g.y0 + (g.gy - g.y0) * y + Math.sin(s._clock * 0.8 + i) * 4, k * (g.small ? 1 : 2.2), q => { q.globalAlpha = 0.45; kite(q, i ? "thoi" : "buom", i ? "nghe" : "cham", s._clock); });
  }
  c.save(); c.beginPath(); c.rect(0, g.tabs, g.w, g.h); c.clip();
  SCENE[s.job](c, s, g);
  c.restore();
  drawFrame(c, s, g);
  drawRow(c, s, g);
  const d = s._drag;
  if (d && (d.kind === "tag" || d.kind === "tile") && d.moved) chip(c, d.kind, d.i, d.kind === "tag" ? TAGS[d.i] : TILES[s.round][d.i].text, d.x, d.y - (g.small ? 14 : 8), g.small ? 58 : 104, g.small ? 26 : 44, g.small);
  if (s._say) { const z = g.small ? 11 : 16, w = widthOf(c, s._say.text, z, true) + z * 1.4; c.globalAlpha = clamp(s._say.t * 3, 0, 1); pill(c, s._say.text, clamp(s._say.x, w / 2 + 4, g.w - w / 2 - 4), clamp(s._say.y, g.y0 + 12, g.gy), z, { color: "#fff", bg: DEEP, edge: GOLD }); c.globalAlpha = 1; }
  drawParty(c, s, g);
}

// ---------- what happens ----------
/** Transient fields of a fresh or restored state. */
function wake(s) {
  if (s._clock !== undefined) return;
  Object.assign(s, { _clock: 0, _alpha: s.alpha, _len: s.len, _rise: s.rise, _tilt: s.tilt, _set: s.set, _lamp: 1, _fold: 1, _marks: 1, _ping: 9, _told: judged(s) });
  if (isSolved(s)) { book(s); s._cheered = true; } // solved before it was opened: no party, no goal event
  if (s.job === "free" && taskMet(s.alpha, s.task)) s._foundTask = s.task;
}
/** A text that changes whenever a new answer has been judged by the scene, "" while nothing is judged. */
function judged(s) {
  const c = choices(s);
  const ready = inRound(s, "sides", 0, 1, 2) ? s.lit : s.job === "paper" ? s.folded && s.slots.every(t => t >= 0) : s.job === "reel" ? pickRight(s) && s.thrown : c ? s.pick >= 0 && proved(s) : false;
  return ready ? JSON.stringify([s.job, s.round, s.pick, s.tags, s.slots, s.set]) : "";
}
const where = s => ({ job: JOBS.indexOf(s.job) + 1, round: s.round + 1 });
const tidy = v => Math.round(v * 1e4) / 1e4;
const shape = t => ({ angle: tidy(t.alpha), hypotenuse: tidy(t.bc) });
/** After every action of the learner: report a verdict, a solved round, a finished job. */
function settle(s, api) {
  const now = judged(s);
  if (now && now !== s._told) api.emit("answered", { ...where(s), correct: isSolved(s) ? 1 : 0 }, "result");
  s._told = now;
  if (isSolved(s) && s._ping > 8 && !s._cheered) { s._cheered = true; s._ping = 0; }
  if (book(s)) {
    s._party = 0.01;
    api.emit("solved", where(s), "goal");
    if (jobDone(s)) api.emit("job-done", { job: where(s).job }, "goal");
  }
  api.sync();
}
function begin(s, api, job, round = 0) {
  startRound(s, job, round);
  for (const key of ["_clock", "_drag", "_carry", "_throw", "_party", "_cheered", "_say", "_foundTask"]) delete s[key];
  wake(s);
  api.emit("round-started", where(s), "action");
  api.sync();
}
const say = (s, text, x, y) => { s._say = { text, x, y, t: 2.4 }; };
function pick(s, api, i) {
  wake(s);
  if (!choose(s, i)) return;
  s._say = undefined;
  api.emit("guess-made", { ...where(s), choice: i + 1 }, "action");
  settle(s, api);
}
/** The kite, the lantern, the road or the board has been let go. */
function letGo(s, api) {
  wake(s);
  const had = s.found;
  if (drop(s)) {
    const t = triangle(s);
    if (s.found && !had) s._marks = 0;
    const v = ratios(t.alpha);
    api.emit("ratio-measured", { ...shape(t), sin: tidy(v.sin), cos: tidy(v.cos), tan: tidy(v.tan) }, "result");
  } else if (s._geo && dropWords(s)) { const C = corners(s, s._geo).C; say(s, dropWords(s), C[0], C[1] - (s._geo.small ? 48 : 104)); }
  if (s.job === "free" && s.task) {
    const met = taskMet(s.alpha, s.task);
    if (met && s._foundTask !== s.task) { s._foundTask = s.task; s._party = 0.01; api.emit("angle-found", { angle: s.alpha, task: s.task }, "goal"); }
  }
  settle(s, api);
}
function challenge(s, api, task) { wake(s); startTask(s, task); s._foundTask = undefined; api.sync(); }
function lay(s, api, tag, side) {
  if (!placeTag(s, tag, side)) return;
  s._carry = s._say = undefined;
  api.emit("tag-placed", { tag: tag + 1, side: side + 1 }, "action");
  settle(s, api);
}
function lamp(s, api) { if (!tagsFull(s) || s.lit) return; wake(s); s.lit = true; s._lamp = 0; settle(s, api); }
function fold(s, api, from = 0) { if (s.job !== "paper" || s.folded) return; wake(s); s.folded = true; s._fold = 1 - Math.cbrt(1 - clamp(from, 0, 0.98)); api.emit("paper-folded", {}, "action"); settle(s, api); }
function lay2(s, api, tile, slot) { if (!placeTile(s, tile, slot)) return; s._carry = s._say = undefined; api.emit("tile-placed", { tile: tile + 1, slot: slot + 1 }, "action"); settle(s, api); }
function toss(s) { wake(s); if (s.job !== "reel" || !canTry(s) || isSolved(s) || s._throw || s.thrown) return; s._throw = { t: 0 }; }
const adjust = (s, n) => { if (s._throw) return; setNumber(s, n); };

function press(s, api, b) {
  if (b.off || b.dead) return;
  s._press = b.kind + (b.i ?? "");
  if (b.kind === "tab") begin(s, api, b.job, b.job === s.job ? s.round : firstOpen(s, b.job));
  else if (b.kind === "dot") begin(s, api, s.job, b.i);
  else if (b.kind === "next") begin(s, api, ...nextOf(s));
  else if (b.kind === "again") begin(s, api, s.job, s.round);
  else if (b.kind === "pick") pick(s, api, b.i);
  else if (b.kind === "lamp") lamp(s, api);
  else if (b.kind === "fold") fold(s, api);
  else if (b.kind === "task") { challenge(s, api, (s.task % (TASKS.length - 1)) + 1); api.emit("param", { key: "task", value: s.task }, "param"); }
  else if (b.kind === "throw") { if (s.thrown) say(s, "Đổi số khác rồi thử lại nhé", b.x, b.y - 16); toss(s); }
  else if (b.kind === "minus" || b.kind === "plus") { const v = s.set; adjust(s, s.set + (b.kind === "plus" ? 1 : -1)); if (v !== s.set) api.emit("param", { key: "set", value: s.set }, "param"); api.sync(); }
}
const firstOpen = (s, job) => { for (let i = 0; i < ROUNDS[job]; i++) if (!isWon(s, job, i)) return i; return 0; };

/** What lies under the pointer in the scene. */
function grab(s, g, p) {
  const m = g.small, near = (q, r) => Math.hypot(p.x - q[0], p.y - q[1]) < r;
  const b = buttons(s, g).find(k => ["tag", "tile", "tape"].includes(k.kind) && inBox(k, p, 2) && !k.out);
  if (b) return { kind: b.kind, i: b.i };
  if (s.job === "paper") {
    if (!s.folded) return near(sheetGeo(s, g).from, m ? 30 : 46) ? { kind: "flap", f: 0 } : null;
    const i = [0, 1].find(k => s.slots[k] >= 0 && inBox(slotBox(s, g, k), p, 3));
    return i !== undefined && !isSolved(s) ? { kind: "tile", i: s.slots[i] } : null;
  }
  const q = corners(s, g);
  if (inRound(s, "sides", 0, 1, 2)) {
    if (isSolved(s)) return null;
    const i = q.spot.findIndex(([x, y]) => Math.abs(p.x - x) < (m ? 30 : 52) && Math.abs(p.y - y) < (m ? 15 : 24));
    return i >= 0 && s.tags.includes(i) ? { kind: "tag", i: s.tags.indexOf(i) } : null;
  }
  if (inRound(s, "reel", 1) && pickRight(s) && !isSolved(s)) { const F = q.P(s.set, 0); if (Math.abs(p.x - F[0] + (m ? 8 : 18)) < (m ? 26 : 48) && p.y > g.gy - (m ? 48 : 100) && p.y < g.gy + (m ? 14 : 24)) return { kind: "friend" }; }
  if (s.job === "reel") return null;
  if (s.job === "slope") return near(q.C, m ? 26 : 38) && (s.round < 2 || canTry(s)) ? { kind: "road" } : null;
  if (s.job === "double" && s.found) return null;
  if (inRound(s, "double", 1)) return near(q.C, m ? 26 : 42) ? { kind: "lantern" } : null;
  if (s.job === "free") { if (near(q.B, m ? 14 : 20)) return { kind: "B" }; if (near(q.C, m ? 10 : 15)) return { kind: "C" }; }
  return near(kiteAt(g, q.C, q.a), m ? 32 : 62) || near(q.C, m ? 20 : 30) ? { kind: "kite" } : null;
}
function drag(s, g, p) {
  const d = s._drag;
  d.x = p.x; d.y = p.y;
  if (!d.moved && Math.hypot(p.x - d.x0, p.y - d.y0) > 4) d.moved = true;
  if (!d.moved) return;
  if (d.kind === "C") d.kind = "kite"; // pulled, not tapped
  const w = s.job === "paper" ? null : world(s, g);
  if (d.kind === "tape") { adjust(s, d.v0 - (p.x - d.x0) / PPM(g)); return; }
  if (d.kind === "friend") { adjust(s, w.inv({ x: p.x + d.ox, y: p.y })[0]); return; }
  if (d.kind === "flap") { const z = sheetGeo(s, g), L = (z.to[0] - z.from[0]) ** 2 + (z.to[1] - z.from[1]) ** 2; d.f = clamp(((p.x - z.from[0]) * (z.to[0] - z.from[0]) + (p.y - z.from[1]) * (z.to[1] - z.from[1])) / L, 0, 1); return; }
  if (!["kite", "road", "lantern"].includes(d.kind)) return;
  const [x, y] = w.inv({ x: p.x + d.ox, y: p.y + d.oy });
  if (d.kind === "lantern") setAngle(s, deg(Math.atan2(Math.max(0, y), MAST)));
  else if (d.kind === "road") { if (s.round === 2) setTilt(s, deg(Math.atan2(Math.max(0, y), Math.max(0.1, x)))); else setRise(s, y); }
  else if (inRound(s, "size", 0)) setLen(s, x * 0.8 + y * 0.6);
  else { setAngle(s, deg(Math.atan2(Math.max(0, y), Math.max(0.01, x)))); if (s.job === "free") setLen(s, Math.hypot(x, y)); }
}
function release(s, api, g) {
  const d = s._drag;
  s._drag = undefined;
  if (!d) return;
  if (d.kind === "tag" || d.kind === "tile") {
    if (!d.moved) { s._carry = s._carry?.kind === d.kind && s._carry.i === d.i ? undefined : { kind: d.kind, i: d.i }; if (s._carry) say(s, d.kind === "tag" ? "Giờ chạm vào cạnh muốn đặt" : "Giờ chạm vào ô muốn đặt", g.w * (d.kind === "tag" ? 0.4 : 0.3), g.y0 + (g.small ? 14 : 34)); if (d.kind === "tile" && s._carry && s.slots.includes(d.i)) { s._carry = undefined; lay2(s, api, d.i, -1); } return; }
    if (d.kind === "tag") lay(s, api, d.i, nearSide(s, g, d)); else { const i = [0, 1].find(k => inBox(slotBox(s, g, k), d, g.small ? 12 : 18)); lay2(s, api, d.i, i ?? -1); }
  } else if (d.kind === "flap") { if (d.f > 0.45 || !d.moved) fold(s, api, d.f); }
  else if (d.kind === "tape" || d.kind === "friend") { if (s.set !== d.v0) api.emit("param", { key: "set", value: s.set }, "param"); api.sync(); }
  else if (d.kind === "B" || d.kind === "C") look(s, api, d.kind === "C");
  else if (d.moved) { api.emit("shape-dragged", shape(triangle(s)), "action"); letGo(s, api); }
  else if (s.job === "free") { s.kite = KITES[(KITES.indexOf(s.kite) + 1) % KITES.length]; api.emit("param", { key: "kite", value: s.kite }, "param"); api.sync(); } // a tap: another kite
}
function look(s, api, atC) { if (s.atC === atC) return; s.atC = atC; api.emit("param", { key: "atC", value: atC }, "param"); api.sync(); }

function step(s, dt, api) {
  wake(s);
  s._clock += dt;
  const go = (key, to, rate = 16) => { s[key] += (to - s[key]) * (1 - Math.exp(-rate * dt)); if (Math.abs(to - s[key]) < 1e-4) s[key] = to; };
  go("_alpha", s.alpha); go("_len", s.len); go("_rise", s.rise); go("_tilt", s.tilt); go("_set", s.set);
  s._lamp = Math.min(1, s._lamp + dt * 1.8); s._fold = Math.min(1, s._fold + dt * 1.4); s._marks = Math.min(1, s._marks + dt * 1.2);
  if (s._ping < 9) s._ping += dt;
  if (s._party && (s._party += dt) > 2.8) s._party = 0;
  if (s._say && (s._say.t -= dt) <= 0) s._say = undefined;
  if (s._throw && (s._throw.t += dt / 1.1) >= 1) {
    s._throw = undefined;
    s.thrown = true;
    api.emit("length-tried", { ...where(s), length: s.set, hit: hits(s) ? 1 : 0 }, "result");
    settle(s, api);
  }
}

// ---------- panel ----------
/** The question, the answers and the buttons of the moment: everything the scene offers, for keyboard use. */
function ask(box0, api) {
  const title = document.createElement("strong"), text = document.createElement("p"), grid = document.createElement("div");
  Object.assign(text.style, { margin: "0", lineHeight: "1.45", fontSize: "13.5px" });
  Object.assign(grid.style, { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" });
  text.setAttribute("aria-live", "polite");
  box0.append(title, text, grid);
  let sig = null;
  const button = (label, fn, { primary, off, wide, on } = {}) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.className = primary ? "primary" : ""; b.disabled = !!off; if (wide) b.style.gridColumn = "1 / -1"; if (on !== undefined) b.setAttribute("aria-pressed", String(on)); if (on) b.style.borderColor = LAC; b.addEventListener("click", () => fn(api.state)); grid.append(b); };
  const select = (label, options, value, fn) => { const l = document.createElement("label"); l.style.gridColumn = "1 / -1"; l.append(`${label} `); const e = document.createElement("select"); options.forEach((t, i) => { const o = document.createElement("option"); o.textContent = t; o.selected = i === value; e.append(o); }); e.addEventListener("change", () => fn(api.state, e.selectedIndex)); l.append(e); grid.append(l); };
  return () => {
    const s = api.state, v = verdict(s);
    title.textContent = card(s)[0]; text.textContent = plain(v.text); text.style.color = v.tone === "good" ? GREEN : v.tone === "bad" ? BAD : "";
    const next = JSON.stringify([s.job, s.round, s.pick, s.tags, s.slots, s.lit, s.folded, s.thrown, !!s._throw, isSolved(s), proved(s)]);
    if (next === sig) return;
    sig = next;
    const kept = grid.contains(document.activeElement) ? [...grid.querySelectorAll("button, select")].indexOf(document.activeElement) : -1;
    grid.replaceChildren();
    if (s.job === "free") return;
    const c = choices(s);
    if (isSolved(s)) { button("Làm lại", q => begin(q, api, q.job, q.round)); button("Tiếp theo", q => begin(q, api, ...nextOf(q)), { primary: true }); }
    else if (c && !(s.job === "reel" && pickRight(s))) c.labels.forEach((t, i) => button(t, q => pick(q, api, i), { off: !canPick(s) || i === s.pick, on: i === s.pick }));
    else if (s.job === "reel") button(["Thả diều", "Thả quà", "Dựng sào"][s.round], q => { toss(q); api.sync(); }, { primary: true, wide: true, off: s.thrown || !!s._throw });
    else if (s.job === "paper" && !s.folded) button("Gấp giấy lại", q => fold(q, api), { primary: true, wide: true });
    else if (s.job === "paper") ["Tử số", "Mẫu số"].forEach((n, k) => select(n, ["(chưa đặt)", ...TILES[s.round].map(t => `${t.side} = ${t.text}`)], s.slots[k] + 1, (q, i) => (i ? lay2(q, api, i - 1, k) : lay2(q, api, q.slots[k], -1))));
    else { TAGS.forEach((n, k) => select(`Thẻ ${n}`, ["(chưa đặt)", ...SIDES(s).map(t => `cạnh ${t}`)], s.tags[k] + 1, (q, i) => lay(q, api, k, i - 1))); button("Bật đèn kiểm tra", q => lamp(q, api), { primary: true, wide: true, off: !tagsFull(s) || s.lit }); }
    if (kept >= 0) grid.querySelectorAll("button, select")[Math.min(kept, grid.childElementCount - 1)]?.focus();
  };
}
const swings = s => s.job === "double" || inRound(s, "size", 1, 2) || inRound(s, "sides", 3);
const locked = s => !canTry(s);

mount({
  slug: "ti-so-luong-giac",
  version: "1.0.0",
  title: "Tỉ số lượng giác của góc nhọn",
  hint: "Đoán trước, rồi kéo diều, kéo thẻ, kéo dốc ngay trong hình để thử. Biết một góc nhọn là biết tỉ số các cạnh của tam giác vuông.",
  initialState,
  sanitize,
  transport: false,
  step,
  draw,
  controls: [
    { type: "custom", render: ask },
    { type: "select", key: "job", label: "Việc của em", options: JOBS.map((job, i) => ({ value: job, label: `${i + 1}. ${JOB_NAMES[job]}` })), onChange: (s, api) => begin(s, api, s.job, 0) },
    { type: "stepper", key: "round", label: "Bài số", min: 0, max: 3, step: 1, visible: s => s.job !== "free", format: (v, s) => `${v + 1}/${ROUNDS[s.job]}`, onChange: (s, api) => { if (s.round < ROUNDS[s.job]) begin(s, api, s.job, s.round); else { s.round = ROUNDS[s.job] - 1; api.sync(); } } }, // + at the last round stays there
    { type: "slider", key: "len", label: "Độ dài dây (cạnh huyền)", ...LEN, unit: "m", digits: 0, visible: s => inRound(s, "size", 0) || s.job === "free", disabled: locked, onChange: s => setLen(s, s.len), onCommit: (s, api) => letGo(s, api) },
    { type: "stepper", key: "alpha", label: "Góc α (độ)", min: ANGLE.min, max: ANGLE.max, step: ANGLE.step, visible: swings, disabled: locked, format: v => `${v}°`, onChange: s => setAngle(s, s.alpha), onCommit: (s, api) => letGo(s, api) },
    { type: "slider", key: "alpha", label: "Góc α", min: ANGLE.min, max: ANGLE.max, step: 1, unit: "°", digits: 0, visible: s => s.job === "free", onCommit: (s, api) => letGo(s, api) },
    { type: "slider", key: "set", label: "Số mét em đặt", ...SET, unit: "m", digits: 0, visible: s => s.job === "reel" && pickRight(s), disabled: s => isSolved(s) || !!s._throw, onChange: panelNumber },
    { type: "slider", key: "rise", label: "Dốc lên cao (đi ngang 100 m)", ...RISE, unit: "m", digits: 0, visible: s => inRound(s, "slope", 0, 1), disabled: locked, onChange: s => setRise(s, s.rise), onCommit: (s, api) => letGo(s, api) },
    { type: "slider", key: "tilt", label: "Nghiêng cây thước", ...TILT, unit: "°", digits: 0, visible: s => inRound(s, "slope", 2), disabled: locked, onChange: s => setTilt(s, s.tilt), onCommit: (s, api) => letGo(s, api) },
    { type: "checkbox", key: "atC", label: "Xét góc C ở diều (góc phụ với α)", visible: s => s.job === "free" },
    { type: "select", key: "task", label: "Thử thách: tìm góc α có", options: TASKS.map((t, i) => ({ value: i, label: t ? t.text : "(không chọn)" })), visible: s => s.job === "free", onChange: (s, api) => challenge(s, api, s.task) },
    { type: "heading", label: "Diều của em" },
    { type: "select", key: "kite", label: "Kiểu diều", options: KITES.map(value => ({ value, label: KITE_NAMES[value] })) },
    { type: "select", key: "color", label: "Màu", options: COLORS_OF.map(value => ({ value, label: TINT[value][3] })) },
  ],
  readouts: [
    { label: "Bài đã xong ở việc này", value: s => (s.job === "free" ? "–" : `${wonCount(s)} trong ${ROUNDS[s.job]}`) },
    { label: "Việc đã xong", value: s => `${WORK.filter(j => jobDone(s, j)).length} trong ${WORK.length}` },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view);
      const b = buttons(s, g).find(q => !["tag", "tile", "tape", "ratio"].includes(q.kind) && inBox(q, p, q.kind === "dot" ? 1 : 2));
      if (b) { press(s, api, b); return true; }
      if (s._carry) { // tapped a tag or tile before: this tap says where it goes
        const { kind, i } = s._carry, to = kind === "tag" ? nearSide(s, g, p) : [0, 1].find(k => inBox(slotBox(s, g, k), p, 8)) ?? -1;
        if (to >= 0) { if (kind === "tag") lay(s, api, i, to); else lay2(s, api, i, to); return false; }
      }
      const hit = grab(s, g, p);
      if (!hit) return false;
      if (["kite", "road", "lantern"].includes(hit.kind) && !canTry(s)) { say(s, "Đoán trước đã nhé: chọn một câu trả lời ở dưới", p.x, p.y - 40); return false; }
      if (hit.kind === "tape" && s._throw) return false;
      s._drag = { ...hit, x: p.x, y: p.y, x0: p.x, y0: p.y, v0: s.set, ox: 0, oy: 0, moved: false };
      if (["kite", "road", "lantern", "C"].includes(hit.kind)) { const C = corners(s, g).C; s._drag.ox = C[0] - p.x; s._drag.oy = C[1] - p.y; }
      if (hit.kind === "friend") s._drag.ox = world(s, g).P(s.set, 0)[0] - p.x;
      cursor("grabbing");
      return true;
    },
    move(p, s, api, view) { if (s._drag) drag(s, geo(view), p); },
    up(p, s, api, view) { cursor(""); s._press = undefined; if (s._drag) { drag(s, geo(view), p); release(s, api, geo(view)); } },
    hover(p, s, api, view) {
      wake(s);
      const g = geo(view), b = buttons(s, g).find(q => !q.dead && inBox(q, p, 1)), hit = b ? null : grab(s, g, p);
      s._hot = b ? (b.kind === "tab" ? `tab${b.job}` : b.kind + (b.i ?? "")) : hit?.kind ?? "";
      cursor(b ? (b.off ? "" : ["tag", "tile", "tape"].includes(b.kind) ? "grab" : "pointer") : hit ? (hit.kind === "B" || hit.kind === "C" ? "pointer" : "grab") : "");
    },
  },
});
function cursor(value) { const cv = document.querySelector("canvas"); if (cv && cv.style.cursor !== value) cv.style.cursor = value; }
