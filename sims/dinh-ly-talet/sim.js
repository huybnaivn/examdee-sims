import { mount, clamp } from "../../kit/v1/kit.js";
import {
  JOBS, JOB_NAMES, ROUNDS, NEED, THINGS, SAILS, CHECKS, RIVERS, CLOTHS, SAIL_K, STOPS, TAPES, T_MIN, T_MAX, T_STEP, SUN_STEP, AN_STEP, DE_MAX, PLANK, PX, PY, N_RANGE, TRI,
  initialState, sanitize, num, eq, exact, words, footnote, options, picked, verdict, tone, isSolved, canPick, canRetry, canFix, answer, startRound, book, jobDone, wonCount,
  shadows, marks, tape, sailBar, sailLeft, stopRows, addStop, checkBar, probed, river, standAt, lookFrom, split, moveBar, allCut, patches, bigTri, clothNeed, clothFull, laidCount, lay, similar,
  setSun, setT, setAn, setFoot, setAc,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#37261a", LAPIS = "#1d4f86", NIGHT = "#12314f", GOLD = "#e7ae35", CLAY = "#b8451f", TEAL = "#16807a", PAPER = "#fbf1d6", GREEN = "#1f7a4d";
const CLOTH = { indigo: ["#3f74b5", "#274f87", "Xanh chàm"], brick: ["#cf6242", "#9c3f27", "Đỏ gạch"], saffron: ["#f0b64a", "#cc8422", "Vàng nghệ"], linen: ["#f7ecd2", "#d9c193", "Trắng vải lanh"] };
const TAB = { pyramid: ["Kim tự tháp", "Tháp"], sail: ["Cánh buồm", "Buồm"], check: ["Song song?", "Song song?"], river: ["Qua sông", "Sông"], split: ["Chia đều", "Chia đều"], cloth: ["Buồm lớn", "Buồm lớn"] };
const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
const mix = (a, b, t) => a + (b - a) * t;
const mixP = (p, q, t) => [mix(p[0], q[0], t), mix(p[1], q[1], t)];
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const tidy = v => Math.round(v * 1e6) / 1e6;
const near = (p, x, y) => Math.hypot(p.x - x, p.y - y);

// ---------- drawing basics ----------
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const oval = (c, x, y, a, b, rot = 0) => { c.beginPath(); c.ellipse(x, y, a, b, rot, 0, TAU); c.fill(); };
const path = (c, pts, close = true) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); if (close) c.closePath(); };
const poly = (c, pts, fill) => { path(c, pts); c.fillStyle = fill; c.fill(); };
const line = (c, pts, color, width, dash = []) => { c.save(); c.strokeStyle = color; c.lineWidth = width; c.lineCap = dash.length ? "butt" : "round"; c.lineJoin = "round"; c.setLineDash(dash); path(c, pts, false); c.stroke(); c.restore(); };
const curve = (c, color, width, x0, y0, ...q) => { c.strokeStyle = color; c.lineWidth = width; c.lineCap = "round"; c.beginPath(); c.moveTo(x0, y0); for (let i = 0; i < q.length; i += 4) c.quadraticCurveTo(q[i], q[i + 1], q[i + 2], q[i + 3]); c.stroke(); };
const grad = (c, y0, y1, ...cols) => { const g = c.createLinearGradient(0, y0, 0, y1); cols.forEach((k, i) => g.addColorStop(i / (cols.length - 1), k)); return g; };
const setFont = (c, size, bold) => { c.font = `${bold ? "700 " : "500 "}${size}px ${FONT}`; };
const widthOf = (c, text, size, bold) => { setFont(c, size, bold); return c.measureText(text).width; };
function T(c, text, x, y, { size = 13, color = INK, align = "left", bold = false, halo } = {}) {
  setFont(c, size, bold);
  c.textAlign = align; c.textBaseline = "middle";
  if (halo) { c.strokeStyle = halo; c.lineWidth = size * 0.32; c.lineJoin = "round"; c.strokeText(text, x, y); }
  c.fillStyle = color; c.fillText(text, x, y);
}
const wraps = new Map();
function wrap(c, text, size, bold, w) {
  const key = `${text}|${size}|${bold}|${Math.round(w)}`;
  if (wraps.has(key)) return wraps.get(key);
  const out = [];
  let row = "";
  // formulas and "40 m" stay on one line
  const glued = text.replace(/ ([=≈×:+−∽]) /g, "\u00a0$1\u00a0").replace(/(\d) (m|lần|bước|phần|tấm|sợi|chỗ)(?![\p{L}])/gu, "$1\u00a0$2");
  for (const word of glued.split(" ")) {
    const next = row ? `${row} ${word}` : word;
    if (row && widthOf(c, next, size, bold) > w) { out.push(row); row = word; } else row = next;
  }
  out.push(row);
  if (wraps.size > 300) wraps.clear();
  wraps.set(key, out);
  return out;
}
/** Text where "AM/MB" is a stacked fraction. Centred on x. */
function math(c, text, x, y, size, color = INK) {
  const parts = text.split(/([A-Z]{2}'?\/[A-Z]{2}'?)/).filter(Boolean);
  const isF = t => /^[A-Z]{2}'?\/[A-Z]{2}'?$/.test(t);
  const w = parts.map(t => (isF(t) ? Math.max(...t.split("/").map(q => widthOf(c, q, size * 0.92, true))) + 6 : widthOf(c, t, size, true)));
  let at = x - w.reduce((a, b) => a + b, 0) / 2;
  parts.forEach((t, i) => {
    if (isF(t)) {
      const [a, b] = t.split("/");
      T(c, a, at + w[i] / 2, y - size * 0.6, { size: size * 0.92, bold: true, align: "center", color });
      T(c, b, at + w[i] / 2, y + size * 0.64, { size: size * 0.92, bold: true, align: "center", color });
      line(c, [[at + 1.5, y], [at + w[i] - 1.5, y]], color, Math.max(1, size * 0.1));
    } else T(c, t, at, y, { size, bold: true, color });
    at += w[i];
  });
}
const layers = new Map();
/** Heavy static drawing goes to an offscreen canvas once per size. */
function layer(c, key, g, paint) {
  const dpr = window.devicePixelRatio || 1;
  const id = `${key}|${g.w}|${g.h}|${dpr}`;
  let cv = layers.get(id);
  if (!cv) {
    if (layers.size > 14) layers.clear();
    cv = document.createElement("canvas");
    cv.width = Math.round(g.w * dpr); cv.height = Math.round(g.h * dpr);
    const k = cv.getContext("2d");
    k.scale(dpr, dpr);
    paint(k);
    layers.set(id, cv);
  }
  c.drawImage(cv, 0, 0, g.w, g.h);
}
/** A named point. The letter sits inside, so it can never collide with a length. */
function knob(c, x, y, r, text, color, { grab, on, clock = 0 } = {}) {
  if (grab) { c.strokeStyle = color; c.globalAlpha = 0.28 + 0.2 * Math.sin(clock * 3.4); c.lineWidth = 3; c.beginPath(); c.arc(x, y, r + 4 + 1.6 * Math.sin(clock * 3.4), 0, TAU); c.stroke(); c.globalAlpha = 1; }
  c.save();
  c.shadowColor = "rgba(40,20,5,.35)"; c.shadowBlur = on ? 10 : 4; c.shadowOffsetY = on ? 4 : 1.5;
  c.fillStyle = on ? color : "#fffaf0"; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.restore();
  c.strokeStyle = color; c.lineWidth = r > 11 ? 2.6 : 1.8; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  T(c, text, x, y + 0.5, { size: r * (text.length > 1 ? 1.02 : 1.2), bold: true, align: "center", color: on ? "#fff" : color });
}
function tag(c, text, x, y, size, { color = INK, bg = "rgba(255,250,236,.93)", align = "center", edge = "rgba(120,80,30,.35)" } = {}) {
  const w = widthOf(c, text, size, true) + size * 0.8, h = size * 1.5;
  const x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  c.fillStyle = bg; rr(c, x0, y - h / 2, w, h, h * 0.32); c.fill(); c.strokeStyle = edge; c.lineWidth = 1; c.stroke();
  T(c, text, x0 + w / 2, y + 0.5, { size, bold: true, align: "center", color });
}
/** Tick marks: 1, 2 or 3 strokes tell which sides correspond, without colour. */
function ticks(c, p, q, n, color, size) {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const [ux, uy] = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
  const [mx, my] = mixP(p, q, 0.5);
  for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * size * 0.7; line(c, [[mx + ux * o - uy * size, my + uy * o + ux * size], [mx + ux * o + uy * size, my + uy * o - ux * size]], color, Math.max(1.6, size * 0.3)); }
}
function arrows(c, p, q, color, size) { // ">" the textbook sign for parallel lines
  const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
  for (const f of [0.3, 0.33]) { const [x, y] = mixP(p, q, f); line(c, [[x - size * Math.cos(a - 0.6), y - size * Math.sin(a - 0.6)], [x, y], [x - size * Math.cos(a + 0.6), y - size * Math.sin(a + 0.6)]], color, Math.max(1.6, size * 0.28)); }
}
function sheet(c, x, y, w, h, small) { // papyrus
  c.save(); c.shadowColor = "rgba(50,25,5,.35)"; c.shadowBlur = small ? 5 : 12; c.shadowOffsetY = small ? 2 : 4;
  c.fillStyle = grad(c, y, y + h, "#fdf4dc", "#f3e2b8"); rr(c, x, y, w, h, small ? 5 : 8); c.fill(); c.restore();
  c.save(); rr(c, x, y, w, h, small ? 5 : 8); c.clip();
  c.globalAlpha = 0.16; c.strokeStyle = "#a9782f"; c.lineWidth = 1;
  for (let i = y + 4; i < y + h; i += 6) { c.beginPath(); c.moveTo(x, i + rnd(i, 1) * 2); c.lineTo(x + w, i + rnd(i, 2) * 2); c.stroke(); }
  c.globalAlpha = 0.08; for (let i = x + 5; i < x + w; i += 9) { c.beginPath(); c.moveTo(i, y); c.lineTo(i + rnd(i, 3) * 3, y + h); c.stroke(); }
  c.restore();
  c.strokeStyle = "#c79a4e"; c.lineWidth = 1.2; rr(c, x, y, w, h, small ? 5 : 8); c.stroke();
}

// ---------- figures; feet at the origin, about 100 units tall ----------
function at(c, x, y, k, fn, flip = 1, rot = 0) { c.save(); c.translate(x, y); c.rotate(rot); c.scale(k * flip, k); fn(c); c.restore(); }
function thales(c, clock, joy) {
  const bob = Math.sin(clock * 2) * 0.6;
  c.fillStyle = "rgba(60,30,5,.22)"; oval(c, 0, 0, 20, 4);
  c.fillStyle = "#e0a878"; oval(c, -7, -2, 6, 3); oval(c, 8, -2, 6, 3);
  c.fillStyle = grad(c, -72, 0, "#fffdf5", "#e6dcc4"); // chiton
  c.beginPath(); c.moveTo(-13, -66); c.quadraticCurveTo(-20, -30, -18, -4); c.quadraticCurveTo(0, 1, 18, -4); c.quadraticCurveTo(19, -34, 13, -66); c.closePath(); c.fill();
  for (const x of [-9, -2, 6]) curve(c, "rgba(150,125,85,.5)", 1.2, x * 0.8, -40, x * 1.2, -20, x * 1.3, -5);
  c.fillStyle = grad(c, -72, -10, "#2f6fae", "#1d4a7c"); // himation over one shoulder
  c.beginPath(); c.moveTo(-14, -68); c.quadraticCurveTo(4, -52, 17, -30); c.quadraticCurveTo(20, -18, 18, -9); c.quadraticCurveTo(2, -22, -17, -32); c.quadraticCurveTo(-18, -52, -14, -68); c.fill();
  curve(c, GOLD, 1.8, -14, -67, 4, -51, 17, -30);
  const up = joy ? -96 : -60 + bob;
  c.strokeStyle = "#e0a878"; c.lineWidth = 6; c.lineCap = "round"; // the pointing arm is on the left
  c.beginPath(); c.moveTo(-12, -60); c.quadraticCurveTo(-24, -54, -30, up); c.stroke();
  c.beginPath(); c.moveTo(12, -60); c.quadraticCurveTo(22, -50, joy ? 28 : 16, joy ? -92 : -36); c.stroke();
  c.fillStyle = "#eab98a"; c.fillRect(-5, -73, 10, 8); // head
  oval(c, 0, -84 + bob * 0.4, 13, 14);
  c.fillStyle = "#d9d5cd";
  c.beginPath(); c.ellipse(0, -76 + bob * 0.4, 12.5, 13, 0, 0.1, Math.PI - 0.1); c.quadraticCurveTo(-6, -81, 0, -80); c.quadraticCurveTo(6, -81, 12.4, -75); c.fill(); // beard
  oval(c, -12, -88, 4.4, 7); oval(c, 12, -88, 4.4, 7);
  c.beginPath(); c.arc(0, -88, 13, Math.PI * 1.02, Math.PI * 1.98); c.quadraticCurveTo(0, -93, -13, -88); c.fill();
  c.fillStyle = "#2c2119"; const blink = clock % 4 > 3.85 ? 0.2 : 1.9;
  oval(c, -5, -85, 1.6, blink); oval(c, 5, -85, 1.6, blink);
  curve(c, "#c9c4ba", 2, -8, -90, -5, -91.5, -2.5, -90); curve(c, "#c9c4ba", 2, 2.5, -90, 5, -91.5, 8, -90);
  curve(c, "#a5553d", 1.6, -3.4, -76, 0, -73, 3.4, -76);
}
function ibis(c, clock, walk) { // facing right
  const a = walk ? Math.sin(clock * 12) * 7 : 0;
  c.fillStyle = "rgba(60,30,5,.2)"; oval(c, 0, 0, 18, 3.5);
  line(c, [[-3, -36], [-5 + a, -18], [-3 + a, 0], [4 + a, 0]], "#5b4634", 3); line(c, [[5, -36], [5 - a, -18], [6 - a, 0], [13 - a, 0]], "#3f2f22", 3);
  c.fillStyle = "#2b2b35"; c.beginPath(); c.moveTo(-18, -52); c.quadraticCurveTo(-34, -40, -30, -30); c.quadraticCurveTo(-18, -34, -10, -42); c.fill();
  c.fillStyle = grad(c, -66, -32, "#ffffff", "#dcd8ce"); oval(c, -1, -47, 21, 14, -0.25);
  curve(c, "rgba(120,110,95,.6)", 1.4, -16, -46, -2, -34, 14, -44);
  curve(c, "#2b2b35", 7, 14, -54, 26, -64, 17, -80); c.fillStyle = "#2b2b35"; oval(c, 18, -84, 8, 7);
  curve(c, "#40404d", 4, 24, -84, 40, -82, 43, -66);
  c.fillStyle = "#fff"; oval(c, 20, -86, 2.2, 2.2); c.fillStyle = "#c33"; oval(c, 20.6, -86, 1.1, 1.1);
}
function croc(c, clock) { // swimming, seen from the side above the water; length about 100
  const s = Math.sin(clock * 1.6) * 2;
  c.fillStyle = "#4f7f45"; c.beginPath(); c.moveTo(-52, 2 + s); c.quadraticCurveTo(-30, -11, 2, -10); c.quadraticCurveTo(16, -17, 26, -9); c.quadraticCurveTo(48, -7, 54, 0); c.lineTo(50, 5); c.lineTo(-20, 7); c.quadraticCurveTo(-40, 7, -52, 2 + s); c.fill();
  c.fillStyle = "#3c6635"; for (let i = 0; i < 7; i++) { const x = -38 + i * 7; c.beginPath(); c.moveTo(x - 4, -6 - i * 0.6); c.lineTo(x, -13 - i * 0.7); c.lineTo(x + 4, -7 - i * 0.6); c.fill(); }
  c.fillStyle = "#f5e36b"; oval(c, 19, -13, 3.6, 3.6); c.fillStyle = "#201a10"; oval(c, 20, -13, 1.3, 2.6);
  c.fillStyle = "#fff"; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(29 + i * 4.6, 0); c.lineTo(31 + i * 4.6, 4.5); c.lineTo(33 + i * 4.6, 0); c.fill(); }
  curve(c, "rgba(255,255,255,.55)", 2, -56, 9, 0, 15, 58, 8);
}
function palm(c, h = 100, clock = 0) {
  const sway = Math.sin(clock * 0.9) * 1.6;
  c.fillStyle = grad(c, -h, 0, "#a5713c", "#7c4d24"); c.beginPath(); c.moveTo(-4.6, 0); c.quadraticCurveTo(-1, -h * 0.5, -2.4, -h * 0.86); c.lineTo(2.4, -h * 0.86); c.quadraticCurveTo(3, -h * 0.5, 4.6, 0); c.fill();
  for (let i = 1; i < 11; i++) curve(c, "rgba(70,38,12,.55)", 1.1, -3.4, -h * 0.078 * i, 0, -h * 0.078 * i + 2.4, 3.4, -h * 0.078 * i);
  const top = -h * 0.86;
  for (const [a, l, col] of [[-2.9, 34, "#3f7d3a"], [-0.24, 34, "#3f7d3a"], [-2.45, 32, "#57984a"], [-0.7, 32, "#57984a"], [-2.0, 20, "#6cae57"], [-1.14, 20, "#6cae57"], [2.75, 26, "#336b32"], [0.4, 26, "#336b32"]]) {
    const [x, y] = [Math.cos(a) * l + sway, top + Math.sin(a) * l * 0.62 + (Math.abs(Math.cos(a)) > 0.8 ? 7 : 0)];
    c.fillStyle = col; c.beginPath(); c.moveTo(0, top); c.quadraticCurveTo(x * 0.45, y - 12, x, y); c.quadraticCurveTo(x * 0.5, y - 1, 0, top); c.fill();
  }
  line(c, [[0, top], [0, -h]], "#6cae57", 2.4);
  c.fillStyle = "#c06a1c"; for (const [x, y] of [[-4, 3], [0, 5], [4, 3]]) oval(c, x, top + y, 2.6, 3.4);
}
function boat(c, half, deck, col) { // reed boat; the deck line is y = 0
  c.fillStyle = grad(c, 0, deck, "#d9a44a", "#9c6322");
  c.beginPath(); c.moveTo(-half * 1.16, -deck * 1.15); c.quadraticCurveTo(-half * 1.02, 0, -half * 0.82, 0); c.lineTo(half * 0.82, 0); c.quadraticCurveTo(half * 1.02, 0, half * 1.16, -deck * 1.15);
  c.quadraticCurveTo(half * 1.12, deck * 0.86, half * 0.62, deck); c.lineTo(-half * 0.62, deck); c.quadraticCurveTo(-half * 1.12, deck * 0.86, -half * 1.16, -deck * 1.15); c.fill();
  c.save(); c.clip(); c.strokeStyle = "rgba(110,62,15,.45)"; c.lineWidth = Math.max(1, deck * 0.05);
  for (let i = -8; i <= 8; i++) { c.beginPath(); c.moveTo((i / 8) * half * 1.05, -deck); c.lineTo((i / 8) * half * 0.8, deck); c.stroke(); }
  c.fillStyle = col; c.fillRect(-half * 1.3, deck * 0.24, half * 2.6, deck * 0.2); c.fillStyle = "rgba(255,240,200,.75)"; for (let i = -14; i <= 14; i++) { c.beginPath(); c.moveTo((i / 14) * half * 1.1, deck * 0.25); c.lineTo((i / 14 + 0.03) * half * 1.1, deck * 0.43); c.lineTo((i / 14 - 0.03) * half * 1.1, deck * 0.43); c.fill(); }
  c.restore();
  c.fillStyle = "#fff"; oval(c, half * 0.86, deck * 0.12, deck * 0.24, deck * 0.13); c.fillStyle = "#1c2f45"; oval(c, half * 0.87, deck * 0.12, deck * 0.1, deck * 0.11);
}
function sunDisc(c, x, y, r, clock) {
  const g = c.createRadialGradient(x, y, r * 0.4, x, y, r * 3); g.addColorStop(0, "rgba(255,226,120,.75)"); g.addColorStop(1, "rgba(255,210,100,0)"); c.fillStyle = g; oval(c, x, y, r * 3, r * 3);
  c.save(); c.translate(x, y); c.rotate(clock * 0.12); c.fillStyle = "#f5a623"; for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); c.beginPath(); c.moveTo(-r * 0.2, -r * 1.06); c.lineTo(0, -r * 1.42); c.lineTo(r * 0.2, -r * 1.06); c.fill(); } c.restore();
  c.fillStyle = "#ffc93c"; oval(c, x, y, r, r); c.fillStyle = "#ffdd75"; oval(c, x - r * 0.2, y - r * 0.22, r * 0.62, r * 0.62);
}

// ---------- layout ----------
function geo(view) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const head = small ? 29 : 56;
  const cardY = head + (small ? 4 : 12), cardH = small ? 78 : 98;
  const rowH = small ? 33 : 50;
  const rowY = h - (small ? 14 : 26) - rowH;
  return { w, h, small, head, cardY, cardH, rowH, rowY, y0: cardY + cardH + (small ? 4 : 10), y1: rowY - (small ? 4 : 8) };
}
const R = g => (g.small ? 9.5 : 14); // knob radius

function pyrGeo(s, g) {
  const q = shadows(s);
  const gy = g.y1 - (g.small ? 48 : 92);
  const left = (q.base ? q.base * 0.62 : q.H * 0.55) + (g.small ? 0 : 3);
  const world = left + q.right + (q.right * (g.small ? 0.03 : 0.12));
  const S = Math.min((g.w - (g.small ? 8 : 30)) / world, (gy - g.y0 - (g.small ? 34 : 62)) / q.H);
  const ox = (g.w - world * S) / 2 + left * S;
  const A = [ox, gy - q.H * S];
  const [dx, dy] = [q.c, 1].map(v => v / Math.hypot(q.c, 1)); // sunlight travels right and down
  const r = g.small ? 11 : 24;
  const reach = Math.max(r * 1.6, Math.min((A[0] - r * 1.5) / dx, (A[1] - g.y0 - r * 1.3) / dy));
  return { q, gy, S, ox, A, X: x => ox + x * S, d: [dx, dy], r, sun: [A[0] - dx * reach, A[1] - dy * reach], hs: q.mag * 2 * S };
}
/** The stick stands inside the big shadow: its letters move down one row so that nothing is printed over anything. */
const crowded = (g, p) => p.X(p.q.foot) < p.X(p.q.total) + 2 * R(g) + 3;
const groundMarks = (s, g, p = pyrGeo(s, g)) => marks(s).map(m => ({ ...m, px: p.X(m.x), py: p.gy + (g.small ? 13 : 24) + (!m.big && crowded(g, p) ? (g.small ? 16 : 32) : 0) }));

/** A sail of the given shape on its boat; returns pixel positions of model points. */
function sailGeo(g, tri, { rot = 0, top = 0, side = 0 } = {}) {
  const by = g.y1 - (g.small ? 54 : 112);
  const H = Math.max(tri.A[1], top);
  const S = Math.min((g.w - (g.small ? 124 : 360) - side) / tri.C[0], (by - g.y0 - (g.small ? 22 : 44)) / H);
  const W = tri.C[0] * S;
  const cx = g.w / 2 - side / 2 + (g.small ? (tri.A[0] > tri.C[0] * 0.6 ? 1 : -1) * clamp((g.w - W) / 2 - 56, 0, 26) : 0); // make room for the notebook
  const a = (rot * Math.PI) / 180;
  const P = p => { const [x, y] = [p[0] * S - W / 2, -p[1] * S]; return [cx + x * Math.cos(a) - y * Math.sin(a), by + x * Math.sin(a) + y * Math.cos(a)]; };
  const inv = p => { const [x, y] = [p.x - cx, p.y - by]; return [(x * Math.cos(a) + y * Math.sin(a) + W / 2) / S, (x * Math.sin(a) - y * Math.cos(a)) / S]; };
  return { S, W, cx, by, a, P, inv, tri };
}
const along = ([x, y], P, Q) => ((x - P[0]) * (Q[0] - P[0]) + (y - P[1]) * (Q[1] - P[1])) / ((Q[0] - P[0]) ** 2 + (Q[1] - P[1]) ** 2);
const jobSail = (s, g) => sailGeo(g, sailBar(s));
const checkSail = (s, g) => { const r = checkBar(s); return sailGeo(g, r, { rot: r.rot, top: s.round === 3 ? r.A[1] * 1.36 : 0 }); };
const probeEnds = r => [mixP(r.A, r.B, 1), mixP(r.A, r.C, 1)];

function riverGeo(s, g) {
  const q = river(s);
  const top = g.y0 + (g.small ? 32 : 84);
  const S = (g.y1 - top - (g.small ? 12 : 30)) / (q.w + DE_MAX);
  const x0 = g.small ? 42 : g.w * 0.2;
  const bank = top + q.w * S;
  return { q, S, top, bank, P: (x, y) => [x0 + x * S, bank - y * S], x0, view: g.small ? { x: g.w - 46, y: g.y0 + 44, r: 38 } : { x: g.w - 132, y: g.y0 + 122, r: 100 } };
}
function splitGeo(s, g) {
  const xL = g.small ? 32 : 100;
  const U = (g.w - 2 * xL) / PLANK;
  const y = g.y1 - (g.small ? 62 : 126);
  return { U, y, xL, thick: g.small ? 11 : 22, P: (px, py) => [xL + px * U, y - py * U], inv: p => [(p.x - xL) / U, (y - p.y) / U] };
}
function clothGeo(s, g) {
  const { k } = SAIL_K[s.round];
  const big = bigTri(k);
  const gap = g.small ? 56 : 130;
  const by = g.y1 - (g.small ? 50 : 108);
  const W = Math.min((g.w - gap) / (1 + 1 / k), ((by - g.y0 - (g.small ? 20 : 40)) / big.A[1]) * big.C[0]);
  const S = W / big.C[0];
  const bx = (g.w - gap - W - W / k) / 2 + (g.small ? 16 : 46);
  const sx = bx + W + (g.small ? 26 : 48);
  const at0 = (x0, y0) => p => [x0 + p[0] * S, y0 - p[1] * S];
  const pileY = g.y0 + (g.small ? 24 : 54) + (TRI.A[1] * S);
  return { k, S, W, big, by, P: at0(bx, by), Q: at0(sx, by), pile: at0(sx, pileY), pileY, sx, sw: W / k, slots: patches(big, k) };
}

/** Everything that is tapped rather than dragged. Each one is also a button in the panel. */
function buttons(s, g) {
  const out = [];
  const gap = g.small ? 3 : 7;
  const tw = (g.w - (g.small ? 6 : 24) - gap * 5) / 6;
  JOBS.forEach((job, i) => out.push({ kind: "tab", job, x: (g.small ? 3 : 12) + i * (tw + gap), y: g.small ? 3 : 7, w: tw, h: g.head - (g.small ? 6 : 14) }));
  const row = list => {
    const sp = g.small ? 5 : 12;
    const most = g.small ? 172 : 250;
    const w = Math.min(most, (g.w - (g.small ? 12 : 40) - sp * (list.length - 1)) / list.length);
    list.forEach((b, i) => out.push({ x: g.w / 2 - (w * list.length + sp * (list.length - 1)) / 2 + i * (w + sp), y: g.rowY, w, h: g.rowH, ...b }));
  };
  const v = shown(s);
  const list = options(s);
  if (v === "right") row([{ kind: "next", text: "Bài khác ▸", main: true }]);
  else if (canRetry(s)) row([{ kind: "retry", text: "Làm lại", main: true }, { kind: "next", text: "Bài khác ▸" }]);
  else if (canPick(s) || (s.pick < 0 && list.length)) row(list.map((o, i) => ({ kind: "choice", i, text: o.text, locked: !canPick(s), state: i === s.pick ? (v || "picked") : "" })));
  else if (s.pick >= 0) row([{ kind: "chip", text: `Em đoán: ${picked(s).text.toLowerCase()}` }]);
  if (s.job === "split" && s.round === 2) {
    const r = g.small ? 14 : 20;
    const y = g.y1 - (g.small ? 17 : 36);
    const x = g.w - (g.small ? 88 : 170);
    out.push({ kind: "n", d: -1, text: "−", x: x - r, y: y - r, w: r * 2, h: r * 2 }, { kind: "n", d: 1, text: "+", x: x + (g.small ? 68 : 124) - r, y: y - r, w: r * 2, h: r * 2, label: `${s.n} phần`, lx: x + (g.small ? 34 : 62), ly: y });
  }
  return out;
}
const inBox = (b, p, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
/** The verdict waits until the scene has finished its test (the pole has grown, the rope has flown...). */
const shown = s => (s._test > 0 ? "" : verdict(s));

// ---------- what the learner does ----------
// A state that arrives from the host shows its end position at once and reports nothing.
function wake(s) {
  if (s._clock != null) return;
  s._clock = 0;
  book(s);
  s._told = verdict(s);
  s._fixed = s.job === "check" && isSolved(s);
  s._full = s.job === "cloth" && clothFull(s);
  s._cut = s.job === "split" && allCut(s);
  s._equal = s.job === "pyramid" && s.sun === 1;
  s._at = [s.px, s.py];
  s._lastT = s.t;
  s._pole = s._zoom = s._rope = s._stack = s._walk = 1;
  s._test = 0;
  s._drawT = s.t;
}
function begin(s, api, job, round) {
  startRound(s, job, round);
  s._clock = null;
  wake(s);
  s._walk = s.job === "split" ? 0 : 1;
  s._stack = 0;
  for (const k of ["_tape", "_drag", "_say", "_fly", "_party"]) s[k] = undefined;
  api.sync();
}
const say = (s, text, x, y) => { s._say = { text, x, y, t: 3.4 }; };
function setKey(s, api, key) { api.emit("param", { key, value: typeof s[key] === "number" ? tidy(s[key]) : s[key] }, "param"); }

/** After every action: has a verdict just been reached, a round been solved, a job been finished? */
function settle(s, api) {
  wake(s);
  const job = JOBS.indexOf(s.job) + 1, round = s.round + 1;
  const v = verdict(s);
  if (v && v !== s._told && s.pick >= 0 && !(s.job === "check" && s._told)) api.emit("answered", { job, round, correct: v === "right" ? 1 : 0 }, "result");
  if (v === "right" && v !== s._told) s._party = { t: s._test > 0 ? -s._test : 0 };
  s._told = v;
  if (s.job === "check") {
    const r = checkBar(s);
    if (!s._fixed && canFix(s) && r.parallel) { s._fixed = true; api.emit("parallel-restored", { ratio: tidy(r.rAB) }, "goal"); }
  }
  if (s.job === "cloth" && clothFull(s) && !s._full) {
    s._full = true;
    const r = similar({ k: SAIL_K[s.round].k }, TRI, 3);
    api.emit("similar-measured", { k: r.k, perimeterRatio: tidy(r.perimeterRatio), areaRatio: tidy(r.areaRatio) }, "result");
  }
  if (s.job === "split" && allCut(s) && !s._cut) {
    s._cut = true; s._stack = 0;
    api.emit("plank-split", { parts: s.n, partRatio: tidy(1 / s.n) }, "result");
  }
  if (s.job === "split" && !allCut(s)) s._cut = false;
  const news = book(s);
  if (news.round) api.emit("solved", { job, round }, "goal");
  if (news.job) api.emit("job-done", { job }, "goal");
  api.sync();
}
function choose(s, api, i) {
  wake(s);
  if (!canPick(s)) {
    if (s.pick < 0) say(s, s.job === "river" ? "Ngắm cho E, C, B thẳng hàng trước đã" : "Đo hai cái bóng trước đã nhé", undefined, undefined);
    return;
  }
  if (!answer(s, i)) return;
  s._told = "";
  if (s.job === "pyramid") { s._pole = 0; s._zoom = 0; s._test = isSolved(s) ? 2.6 : 1.1; }
  if (s.job === "river") { s._rope = 0; s._test = 1.2; }
  if (s.job === "sail" && s.round === 2) s._test = 0.9;
  if (s.job === "split" && s.round === 1) s._walk = 0;
  s._tape = undefined;
  api.emit("guess-made", { job: JOBS.indexOf(s.job) + 1, round: s.round + 1, choice: i + 1 }, "action");
  settle(s, api);
}
function another(s, api) {
  begin(s, api, s.job, (s.round + 1) % ROUNDS[s.job]);
  api.emit("round-started", { job: JOBS.indexOf(s.job) + 1, round: s.round + 1 }, "action");
}
function again(s, api) {
  begin(s, api, s.job, s.round);
  api.emit("round-started", { job: JOBS.indexOf(s.job) + 1, round: s.round + 1 }, "action");
}
function goTo(s, api, job) {
  begin(s, api, job, 0);
  setKey(s, api, "job");
}
function measureWith(s, api, a, b) {
  wake(s);
  const r = tape(s, a, b);
  if (!r) return say(s, "Đo như thế không giúp gì. Đo bóng của vật, hoặc bóng của cọc.");
  s._tape = { a, b, t: 0 };
  s.seen |= r.bit;
  if (!r.bit) say(s, `${r.name} = ${num(r.length)} m, chưa cần tới`);
  api.emit("tape-read", { length: r.length }, "result");
  settle(s, api);
}
function dropBar(s, api) { // sail
  if (Math.abs(s.t - s._lastT) < T_STEP / 2 && s.stops.length) return settle(s, api);
  s._lastT = s.t;
  addStop(s);
  const r = sailBar(s);
  api.emit("ratio-measured", { ratio: tidy(r.rAB), ratioN: tidy(r.rAC), parallel: r.parallel ? 1 : 0 }, "result");
  settle(s, api);
}
function dropProbe(s, api) {
  const r = checkBar(s);
  if (s.pick < 0) { s.probe = 1; return; }
  if (s.probe < r.probeAt + 0.06) s.probe = r.probeAt;
  settle(s, api);
}
function dropWalker(s, api) {
  if (lookFrom(s)) api.emit("tape-read", { length: river(s).need }, "result");
  settle(s, api);
}
function dropFoot(s, api) {
  if (allCut(s) && Math.hypot(s.px - s._at[0], s.py - s._at[1]) > 0.25) s.turned = true;
  s._at = [s.px, s.py];
  settle(s, api);
}
function layPiece(s, api, slot, from) {
  if (s.pick < 0) return say(s, "Đoán số lượng trước đã nhé");
  const i = lay(s, slot);
  if (i < 0) return;
  s._fly = { i, t: from ? 0.55 : 0, from };
  api.emit("piece-laid", { count: laidCount(s) }, "action");
  settle(s, api);
}
function setParts(s, api, d) {
  s.n = clamp(s.n + d, ...N_RANGE);
  s.bar = s.n; s.cut = 0; s.turned = false; s._walk = 0; s._told = "";
  settle(s, api);
  setKey(s, api, "n");
}
function press(s, api, b) {
  if (b.kind === "tab") goTo(s, api, b.job);
  else if (b.kind === "choice") choose(s, api, b.i);
  else if (b.kind === "next") another(s, api);
  else if (b.kind === "retry") again(s, api);
  else if (b.kind === "n") setParts(s, api, b.d);
}

/** What lies under the finger: { kind, ... } or null. */
function grab(s, g, p) {
  const reach = g.small ? 22 : 26;
  if (s.job === "pyramid") {
    const q = pyrGeo(s, g);
    if (near(p, ...q.sun) < Math.max(26, q.r * 1.5)) return { kind: "sun" };
    const foot = q.X(q.q.foot);
    if (Math.abs(p.x - foot) < (g.small ? 15 : 20) && p.y < q.gy + 2 && p.y > q.gy - q.hs - 16) return { kind: "stick", dx: p.x - foot };
    const d2 = m => Math.hypot(p.x - m.px, (p.y - m.py) * 0.8);
    const list = groundMarks(s, g, q).filter(m => Math.abs(p.y - m.py) < (g.small ? 24 : 34)).sort((a, b) => d2(a) - d2(b));
    if (list[0] && Math.abs(p.x - list[0].px) < reach) return { kind: "tape", from: list[0].id };
    if (near(p, ...q.A) < 26) return { kind: "apex" };
  } else if (s.job === "sail") {
    if (s.round === 2 && !isSolved(s)) return null;
    const v = jobSail(s, g);
    const r = sailBar(s);
    const [M, N] = [v.P(r.M), v.P(r.N)];
    const f = clamp(along([p.x, p.y], M, N), 0, 1);
    if (near(p, ...mixP(M, N, f)) < (g.small ? 20 : 24)) { const m = v.inv(p); return { kind: "bar", off: r.t - (r.A[1] - m[1]) / r.A[1] }; }
  } else if (s.job === "check") {
    const v = checkSail(s, g);
    const r = checkBar(s);
    if (canFix(s) && near(p, ...v.P(r.N)) < reach + 4) return { kind: "nail" };
    if (s.probe > r.probeAt || !probed(s)) {
      const [a, b] = [r.B, r.C].map(q => v.P(mixP(r.A, q, s.probe)));
      const f = clamp(along([p.x, p.y], a, b), 0, 1);
      if (near(p, ...mixP(a, b, f)) < (g.small ? 22 : 26)) return { kind: "probe" };
    }
  } else if (s.job === "river") {
    const v = riverGeo(s, g);
    const E = v.P(v.q.ad, -v.q.de);
    if (!(s.seen & 1) && (near(p, ...E) < reach + 8 || (Math.abs(p.x - E[0]) < reach && p.y < E[1] && p.y > E[1] - (g.small ? 40 : 90)))) return { kind: "walker", dy: p.y - E[1] };
    if (isSolved(s) && near(p, ...v.P(v.q.ac, 0)) < reach) return { kind: "stake" };
  } else if (s.job === "split") {
    const v = splitGeo(s, g);
    const q = split(s);
    if (near(p, ...v.P(...q.last)) < reach + 2) return { kind: "foot" };
    if (s.pick >= 0 || s.round === 2) {
      const [a, b] = barEnds(s, v, q);
      const f = clamp(along([p.x, p.y], a, b), -0.15, 1.15);
      if (near(p, ...mixP(a, b, f)) < reach) return { kind: "ruler" };
    }
  } else {
    const v = clothGeo(s, g);
    if (!clothFull(s) && p.x > v.sx - 12 && p.x < v.sx + v.sw + 12 && p.y > g.y0 && p.y < v.pileY + (g.small ? 16 : 30)) return { kind: "piece" };
  }
  return null;
}
function barEnds(s, v, q = split(s)) {
  const f = s.bar / s.n;
  return [v.P(q.last[0] * f, q.last[1] * f), v.P(PLANK * f, 0)];
}
function drag(s, g, p) {
  const d = s._drag;
  d.x = p.x; d.y = p.y;
  if (d.kind === "sun") {
    const q = pyrGeo(s, g);
    setSun(s, Math.max(0.01, q.A[0] - p.x) / Math.max(1, q.A[1] - p.y));
  } else if (d.kind === "stick") {
    const q = pyrGeo(s, g);
    const f = ((p.x - d.dx - q.ox) / q.S - q.q.nest) / (q.q.far - q.q.nest);
    s.stick = f < 0.09 ? 0 : clamp(Math.round(f * 100) / 100, 0, 1);
  } else if (d.kind === "bar") {
    const v = jobSail(s, g);
    setT(s, (v.tri.A[1] - v.inv(p)[1]) / v.tri.A[1] + d.off);
  } else if (d.kind === "nail") {
    const v = checkSail(s, g);
    const r = checkBar(s);
    setAn(s, along(v.inv(p), r.A, r.C) * r.ac);
    if (Math.abs(s.an - r.goal) < 0.16) s.an = r.goal;
  } else if (d.kind === "probe") {
    const v = checkSail(s, g);
    const r = checkBar(s);
    s.probe = clamp(Math.round((1 - v.inv(p)[1] / r.A[1]) * 500) / 500, r.probeAt, 1);
    if (s.probe < r.probeAt + 0.025) s.probe = r.probeAt;
  } else if (d.kind === "walker") {
    const v = riverGeo(s, g);
    standAt(s, (p.y - d.dy - v.bank) / v.S);
    if (Math.abs(s.de - v.q.need) <= (g.small ? 1.6 : 1)) s.de = v.q.need;
  } else if (d.kind === "stake") setAc(s, (p.x - riverGeo(s, g).x0) / riverGeo(s, g).S);
  else if (d.kind === "foot") setFoot(s, ...splitGeo(s, g).inv(p));
  else if (d.kind === "ruler") {
    const q = split(s);
    const [x, y] = splitGeo(s, g).inv(p);
    const b = (x + ((PLANK - q.last[0]) * y) / q.last[1]) / PLANK * s.n;
    const near1 = Math.round(b);
    const cut = moveBar(s, Math.abs(b - near1) < 0.07 ? near1 : b);
    if (cut) s._chip = { t: 0 };
  }
}
function drop(s, api, g) {
  const d = s._drag;
  s._drag = undefined;
  const moved = k => s[k] !== d.was[k] && setKey(s, api, k); // a drag that changed nothing is not news
  if (d.kind === "sun") {
    moved("sun");
    if (s.sun === 1 && !s._equal) { s._equal = true; api.emit("equal-shadow", { height: shadows(s).total }, "goal"); }
    settle(s, api);
  } else if (d.kind === "stick") moved("stick");
  else if (d.kind === "tape") {
    const [to] = groundMarks(s, g).filter(m => m.id !== d.from).map(m => ({ ...m, d: Math.hypot(d.x - m.px, (d.y - m.py) * (crowded(g, pyrGeo(s, g)) ? 0.8 : 0.1)) })).sort((a, b) => a.d - b.d);
    if (Math.abs(d.x - d.x0) < 8) say(s, "Kéo thước từ đây sang một chấm khác");
    else if (to.d < (g.small ? 20 : 34)) measureWith(s, api, d.from, to.id);
    else say(s, "Kéo thước tới đúng một chấm nhé", d.x, d.y - 30);
  } else if (d.kind === "bar") { moved("t"); dropBar(s, api); }
  else if (d.kind === "nail") { moved("an"); settle(s, api); }
  else if (d.kind === "probe") { moved("probe"); dropProbe(s, api); }
  else if (d.kind === "walker") { moved("de"); dropWalker(s, api); }
  else if (d.kind === "stake") { moved("ac"); settle(s, api); }
  else if (d.kind === "foot") { moved("px"); moved("py"); dropFoot(s, api); }
  else if (d.kind === "ruler") { moved("bar"); settle(s, api); }
  else if (d.kind === "piece") {
    const v = clothGeo(s, g);
    if (Math.hypot(d.x - d.x0, d.y - d.y0) < 8) return layPiece(s, api, -1);
    const [A, B, C] = [v.big.A, v.big.B, v.big.C].map(v.P);
    if (d.x < B[0] - 24 || d.x > C[0] + 14 || d.y < A[1] - 30 || d.y > B[1] + 40) return say(s, "Đặt lên buồm lớn A'B'C' nhé", d.x, d.y - 20);
    const c = v.slots.map((t, i) => ({ i, d: near(d, ...centre(t.pts.map(v.P))) })).filter(t => !(s.laid & (1 << t.i))).sort((a, b) => a.d - b.d);
    layPiece(s, api, c[0]?.i, [d.x, d.y]);
  }
}
const centre = pts => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];

function step(s, dt, api) {
  wake(s);
  s._clock += dt;
  if (s._test > 0) { s._test -= dt; if (s._test <= 0) { s._test = 0; api.sync(); } }
  s._pole = Math.min(1, s._pole + dt / 0.9);
  if (s._pole >= 1) s._zoom = Math.min(1, s._zoom + dt / 1.5);
  s._rope = Math.min(1, s._rope + dt / 1.1);
  s._walk = Math.min(1, s._walk + dt / 1.6);
  if (s.job === "split" && allCut(s)) s._stack = Math.min(1, s._stack + dt / 0.9);
  s._drawT += (s.t - s._drawT) * (1 - Math.exp(-dt * (s._drag ? 40 : 7)));
  if (s._tape) s._tape.t = Math.min(1, s._tape.t + dt * 4);
  if (s._chip && (s._chip.t += dt * 3) > 1) s._chip = undefined;
  if (s._fly && (s._fly.t += dt / 0.55) >= 1) s._fly = undefined;
  if (s._say && (s._say.t -= dt) <= 0) s._say = undefined;
  if (s._party && (s._party.t += dt) > 2.6) s._party = undefined;
}

// ---------- backgrounds ----------
function dunes(c, w, y, h, col, seed) { c.fillStyle = col; c.beginPath(); c.moveTo(0, y + h * 2); for (let i = 0; i <= 8; i++) { const x = (i / 8) * w; c.quadraticCurveTo(x - w / 16, y - h * (0.3 + rnd(i, seed)), x, y - h * rnd(i, seed + 3) * 0.5); } c.lineTo(w, y + h * 2); c.fill(); }
function farBank(c, w, y, small) { // tiny skyline on the horizon
  const k = small ? 0.5 : 1;
  c.fillStyle = "#dcb67c"; for (const [x, b] of [[0.8, 74], [0.9, 48], [0.72, 34]]) { c.beginPath(); c.moveTo(w * x - b * k, y); c.lineTo(w * x, y - b * 0.95 * k); c.lineTo(w * x + b * k, y); c.fill(); }
  c.fillStyle = "rgba(160,110,60,.35)"; for (const [x, b] of [[0.8, 74], [0.9, 48], [0.72, 34]]) { c.beginPath(); c.moveTo(w * x, y - b * 0.95 * k); c.lineTo(w * x + b * k, y); c.lineTo(w * x + b * 0.15 * k, y); c.fill(); }
  c.fillStyle = "#7fa65a"; c.fillRect(0, y - 3 * k, w, 7 * k);
  for (let i = 0; i < 9; i++) { const x = w * (0.03 + rnd(i, 7) * 0.6); at(c, x, y, (0.26 + rnd(i, 9) * 0.16) * k, k2 => palm(k2, 100)); }
}
function desert(c, g, gy) {
  const hz = gy - (g.small ? 14 : 30);
  c.fillStyle = grad(c, g.y0 - 60, hz, "#6db9c9", "#b9dcc9", "#fbe3ae"); c.fillRect(0, 0, g.w, hz + 2);
  dunes(c, g.w, hz, g.small ? 9 : 22, "#e9c98f", 4); dunes(c, g.w, hz + 4, g.small ? 6 : 14, "#e2b974", 8);
  c.fillStyle = grad(c, hz, g.h, "#efcb8b", "#e0ae64", "#c98d46"); c.fillRect(0, hz + 3, g.w, g.h);
  c.strokeStyle = "rgba(150,95,35,.2)"; c.lineWidth = 1.2;
  for (let i = 0; i < 26; i++) { const y = hz + 12 + rnd(i, 1) * (g.h - hz), x = rnd(i, 2) * g.w, l = 20 + rnd(i, 3) * 60; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - 4, x + l, y); c.stroke(); }
}
function nile(c, g, water) {
  const hz = water - (g.small ? 12 : 30);
  c.fillStyle = grad(c, g.y0 - 60, hz, "#58aecb", "#a9dcd9", "#fdebc0"); c.fillRect(0, 0, g.w, hz);
  c.fillStyle = "rgba(255,255,255,.75)"; for (const [x, y, k] of [[0.12, 0.2, 1], [0.62, 0.08, 0.8]]) for (const [dx, dy, r] of [[0, 0, 16], [16, -6, 20], [36, 0, 15], [18, 6, 24]]) oval(c, g.w * x + dx * k * (g.small ? 0.5 : 1), g.y0 + (hz - g.y0) * y + 14 + dy * k * (g.small ? 0.5 : 1), r * k * (g.small ? 0.6 : 1.2), r * k * (g.small ? 0.3 : 0.55));
  farBank(c, g.w, hz, g.small);
  c.fillStyle = grad(c, hz, g.h, "#5fb9b8", "#23808c", "#145466"); c.fillRect(0, hz + 2, g.w, g.h);
}
function waves(c, g, y, clock) {
  c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = g.small ? 1.2 : 2; c.lineCap = "round";
  for (let i = 0; i < 15; i++) { const wy = y + rnd(i, 5) * (g.h - y - 8), l = (g.small ? 14 : 30) * (0.6 + rnd(i, 6)), x = ((rnd(i, 8) * g.w + clock * (6 + 6 * rnd(i, 9))) % (g.w + 80)) - 40; c.beginPath(); c.moveTo(x, wy); c.quadraticCurveTo(x + l / 2, wy - 4, x + l, wy); c.stroke(); }
}

// ---------- 1. the pyramid ----------
function paintPyramid(c, A, D, E, small) {
  const b = E[0] - D[0], h = D[1] - A[1];
  const D2 = [D[0] - b * 0.09, D[1] - b * 0.045];
  c.fillStyle = "rgba(120,70,20,.25)"; oval(c, (D[0] + E[0]) / 2, D[1], b * 0.56, small ? 4 : 9);
  const n = Math.max(8, Math.round(h / (small ? 7 : 15)));
  const face = (l0, r0, tone, seed) => {
    for (let i = 0; i < n; i++) {
      const [f0, f1] = [i / n, (i + 1) / n];
      const [a0, a1, b0, b1] = [mixP(l0, A, f0), mixP(l0, A, f1), mixP(r0, A, f0), mixP(r0, A, f1)];
      const blocks = Math.max(1, Math.round((b0[0] - a0[0]) / (small ? 13 : 28)));
      for (let j = 0; j < blocks; j++) {
        const o = j && i % 2 ? 0.4 : 0;
        const [u0, u1] = [clamp((j - o) / blocks, 0, 1), clamp((j + 1 - (i % 2 && j + 1 < blocks ? 0.4 : 0)) / blocks, 0, 1)];
        const k = tone + rnd(i * 13 + j, seed) * 0.1;
        poly(c, [mixP(a0, b0, u0), mixP(a0, b0, u1), mixP(a1, b1, u1), mixP(a1, b1, u0)], `rgb(${Math.round(232 * k)},${Math.round(186 * k)},${Math.round(116 * k)})`);
      }
      line(c, [a0, b0], "rgba(110,66,24,.35)", small ? 0.7 : 1.1);
    }
  };
  face(D2, D, 1.02, 2); face(D, E, 0.86, 5);
  const cap = 0.86; // the last smooth casing stones
  poly(c, [mixP(D2, A, cap), mixP(D, A, cap), A], "#fff0cd"); poly(c, [mixP(D, A, cap), mixP(E, A, cap), A], "#ecd3a0");
  line(c, [D2, A, E], "rgba(110,66,24,.5)", 1.2); line(c, [D, A], "rgba(110,66,24,.45)", 1);
}
function obelisk(c, x, gy, h) {
  const w = h * 0.055;
  poly(c, [[x - w * 1.9, gy], [x - w * 1.9, gy - h * 0.045], [x + w * 1.9, gy - h * 0.045], [x + w * 1.9, gy]], "#a4573a");
  poly(c, [[x - w * 1.25, gy - h * 0.045], [x - w * 0.8, gy - h * 0.9], [x + w * 0.8, gy - h * 0.9], [x + w * 1.25, gy - h * 0.045]], "#c9744f");
  poly(c, [[x + w * 0.3, gy - h * 0.045], [x + w * 0.2, gy - h * 0.9], [x + w * 0.8, gy - h * 0.9], [x + w * 1.25, gy - h * 0.045]], "#a85a3b");
  poly(c, [[x - w * 0.8, gy - h * 0.9], [x, gy - h], [x + w * 0.8, gy - h * 0.9]], "#f1c24a");
  c.strokeStyle = "rgba(80,30,10,.55)"; c.lineWidth = Math.max(0.8, w * 0.12);
  for (let i = 0; i < 9; i++) { const y = gy - h * (0.13 + i * 0.083), r = w * 0.36; c.beginPath(); if (i % 3 === 0) c.arc(x - w * 0.1, y, r, 0, TAU); else if (i % 3 === 1) { c.moveTo(x - r * 1.6, y); c.quadraticCurveTo(x - r * 0.8, y - r, x, y); c.quadraticCurveTo(x + r * 0.6, y + r, x + r * 1.2, y); } else { c.moveTo(x - r * 1.3, y + r); c.lineTo(x - w * 0.1, y - r); c.lineTo(x + r, y + r); c.closePath(); } c.stroke(); }
}
function dim(c, x1, x2, y, name, value, color, small, known = true) {
  const h = small ? 3 : 6;
  line(c, [[x1, y], [x2, y]], color, small ? 1.3 : 2, known ? [] : [4, 4]);
  for (const x of [x1, x2]) line(c, [[x, y - h], [x, y + h]], color, small ? 1.3 : 2);
  tag(c, known ? `${name} ${value}` : `${name} ?`, (x1 + x2) / 2, y, small ? 9.5 : 14, { color });
}
function note(c, x, y, w, title, rows, small) {
  const [fs, lh] = small ? [10, 13.5] : [14.5, 23];
  const h = (small ? 19 : 34) + rows.length * lh + (small ? 2 : 5);
  sheet(c, x, y, w, h, small);
  T(c, title, x + (small ? 7 : 14), y + (small ? 10 : 18), { size: small ? 10 : 14, bold: true, color: CLAY });
  rows.forEach(([a, b, strong], i) => {
    const yy = y + (small ? 24 : 44) + i * lh;
    T(c, a, x + (small ? 7 : 14), yy, { size: fs, bold: !!strong, color: strong ? GREEN : INK });
    if (b != null) T(c, b, x + w - (small ? 7 : 14), yy, { size: fs, bold: true, align: "right", color: strong ? GREEN : b === "?" ? CLAY : INK });
  });
  return h;
}
function drawPyramid(c, s, g) {
  const p = pyrGeo(s, g);
  const { q, gy, S, X, A, d } = p;
  const small = g.small;
  const foot = X(q.foot), tip = X(q.foot + q.drawn), B = X(q.total);
  const pyr = q.base > 0;
  const [D, E] = [X(-q.base / 2), X(q.base / 2)];
  layer(c, `desert${s.round}`, g, k => desert(k, g, gy));
  c.save(); c.beginPath(); c.rect(0, g.y0 - 30, g.w, g.h); c.clip();
  // sunlight: one direction for everything
  c.strokeStyle = "rgba(255,240,180,.3)"; c.lineWidth = small ? 5 : 11;
  for (let i = -2; i < 7; i++) { const x = i * g.w * 0.17 - 40; c.beginPath(); c.moveTo(x, g.y0 - 30); c.lineTo(x + ((gy - g.y0 + 30) * d[0]) / d[1], gy); c.stroke(); }
  sunDisc(c, ...p.sun, p.r, s._clock);
  // shadows on the sand
  c.fillStyle = "rgba(74,38,28,.42)";
  if (pyr) { if (q.outside > 0) poly(c, [[E - (E - A[0]) * 0.4, gy], [E - 6, gy - q.base * S * 0.05], [B, gy], [E, gy + (small ? 2 : 4)]], c.fillStyle); }
  else if (q.id === "palm") { const l = B - A[0]; line(c, [[A[0], gy], [A[0] + l * 0.86, gy]], "rgba(74,38,28,.42)", small ? 3 : 6); oval(c, A[0] + l * 0.84, gy, l * 0.16, small ? 5 : 10); }
  else { const h = small ? 3 : 6; poly(c, [[A[0], gy - h], [B - h * 2, gy - h * 0.7], [B, gy], [B - h * 2, gy + h * 0.7], [A[0], gy + h]], c.fillStyle); }
  layer(c, `thing${s.round}|${s.job}`, g, k => {
    if (pyr) paintPyramid(k, A, [D, gy], [E, gy], small);
    else if (q.id === "obelisk") obelisk(k, A[0], gy, q.H * S);
    else at(k, A[0], gy, (q.H * S) / 100, z => palm(z, 100));
  });
  // two parallel rays
  const ray = (from, to) => { line(c, [from, to], "rgba(120,60,0,.35)", small ? 3 : 4.5); line(c, [from, to], "#ffcf3f", small ? 1.7 : 2.8, small ? [6, 4] : [11, 7]); arrows(c, from, to, "#c27a00", small ? 4.5 : 8); };
  const top = [foot, gy - p.hs];
  ray(p.sun, q.outside > 0 || !pyr ? [B, gy] : A);
  const back = small ? 46 : 130;
  ray([top[0] - d[0] * back, top[1] - d[1] * back], [tip, gy]);
  // the measured man, the stick and its shadow
  at(c, Math.min(X(q.right) + (small ? -4 : 46), g.w - (small ? 15 : 40)), gy - (small ? 6 : 12), small ? 0.42 : 1.22, k => thales(k, s._clock, shown(s) === "right"));
  c.strokeStyle = "rgba(74,38,28,.5)"; c.lineWidth = small ? 3.5 : 7; c.lineCap = "butt"; c.beginPath(); c.moveTo(foot, gy); c.lineTo(tip, gy); c.stroke();
  poly(c, [top, [foot, gy], [tip, gy]], "rgba(29,79,134,.2)");
  line(c, [[foot, gy + 2], top], "#5b3415", small ? 4.5 : 9); line(c, [[foot, gy], top], s._drag?.kind === "stick" ? "#ffb347" : "#b97a3c", small ? 2.6 : 5.4);
  for (let i = 1; i < 4; i++) line(c, [[foot - (small ? 2 : 4), gy - (p.hs * i) / 4], [foot + (small ? 2 : 4), gy - (p.hs * i) / 4]], "#5b3415", 1.2);
  const v = shown(s);
  // the pole of the height that was chosen, set up under the top
  const o = picked(s);
  if (o && !(v === "right" && s._zoom > 0.6)) {
    const h = o.value * S * ease(s._pole), y = Math.max(g.y0 + 4, gy - h), over = gy - h < g.y0 + 4, w = small ? 5 : 9;
    for (let i = 0, yy = gy; yy > y; i++, yy -= small ? 9 : 18) { c.fillStyle = i % 2 ? "#fff6e0" : "#c5341d"; c.fillRect(A[0] - w / 2, Math.max(y, yy - (small ? 9 : 18)), w, Math.min(small ? 9 : 18, yy - y)); }
    c.strokeStyle = "rgba(60,20,10,.7)"; c.lineWidth = 1; c.strokeRect(A[0] - w / 2, y, w, gy - y);
    if (!(v === "right" && s._zoom > 0.5)) tag(c, `${num(o.value)} m${over ? " ↑" : ""}`, A[0] + (small ? 8 : 14), y + (small ? 8 : 14), small ? 10.5 : 16, { align: "left", color: "#fff", bg: "#c5341d", edge: "#7d1c0c" });
  }
  // the small triangle grows into the big one: similar triangles
  const smallT = [top, [foot, gy], [tip, gy]], bigT = [A, [A[0], gy], [B, gy]];
  if (isSolved(s) && s._pole >= 1) {
    const e = s._zoom * s._zoom * (3 - 2 * s._zoom);
    const t = smallT.map((q1, i) => mixP(q1, bigT[i], e));
    if (q.outside > 0 || !pyr) { poly(c, t, "rgba(184,69,31,.26)"); line(c, [...t, t[0]], CLAY, small ? 2 : 3.4); }
    if (e > 0.95 && (q.outside > 0 || !pyr)) {
      for (const [tri, col] of [[bigT, CLAY], [smallT, LAPIS]]) { ticks(c, tri[1], tri[0], 2, col, small ? 3.5 : 6); }
      tag(c, `AH = ${num(q.H)} m`, A[0], mix(A[1], gy, 0.42), small ? 10.5 : 17, { color: "#fff", bg: CLAY, edge: "#6d230b" });
    }
  } else if (!o) tag(c, "cao ? m", A[0] + (small ? 14 : 24), A[1] - (small ? 9 : 16), small ? 10.5 : 16, { align: "left", color: CLAY });
  c.restore();
  // marks, tape and lengths
  tag(c, "2 m", foot + (small ? 6 : 12), gy - p.hs * 0.5, small ? 9 : 13, { color: LAPIS, align: "left" });
  const r = small ? 8.5 : 13;
  const list = groundMarks(s, g, p);
  const pos = Object.fromEntries(list.map(m => [m.id, m.px]));
  const my = gy + (small ? 13 : 24), dy1 = gy + (small ? 30 : 56), dy2 = gy + (small ? 42 : 80);
  const out = pyr ? "EB" : "HB";
  const tight = crowded(g, p), knowOut = !!(s.seen & 2) || isSolved(s), knowStick = !!(s.seen & 1) || isSolved(s);
  if (tight) {
    const y2 = list.find(m => m.id === "H'").py;
    line(c, [[pos["H'"], y2], [pos["B'"], y2]], LAPIS, small ? 1.3 : 2, knowStick ? [] : [4, 4]);
    tag(c, `H'B' ${knowStick ? `${num(q.stickShadow)} m` : "?"}`, pos["H'"] - r - (small ? 3 : 6), y2, small ? 9.5 : 14, { color: LAPIS, align: "right" });
    if (q.outside > 0) dim(c, isSolved(s) ? A[0] : pos[out[0]], pos.B, dy2 + (small ? 3.5 : 8), isSolved(s) ? "HB" : out, `${num(isSolved(s) ? q.total : q.outside)} m`, CLAY, small, knowOut);
  } else {
    if (q.outside > 0 && (!pyr || pos.B - pos.E > (small ? 44 : 76))) dim(c, pos[out[0]], pos.B, dy1, out, `${num(q.outside)} m`, CLAY, small, knowOut);
    dim(c, pos["H'"], pos["B'"], dy1, "H'B'", `${num(q.stickShadow)} m`, LAPIS, small, knowStick);
    if (pyr && (s.seen & 4 || o)) dim(c, pos.D, pos.E, dy1, "DE", `${num(q.base)} m`, TEAL, small, !!(s.seen & 4) || isSolved(s));
    if (v === "right" && pyr && q.outside > 0 && s._zoom >= 1) dim(c, A[0], pos.B, dy2, "HB", `${num(q.total)} m`, CLAY, small);
  }
  const tp = s._drag?.kind === "tape" ? s._drag : s._tape;
  if (tp) {
    const x1 = pos[tp.from ?? tp.a], x2 = tp.from ? clamp(tp.x, 6, g.w - 6) : pos[tp.b];
    if (x1 != null && x2 != null) {
      const e = tp.from ? 1 : ease(tp.t), xe = mix(x1, x2, e), h = small ? 5 : 9;
      c.fillStyle = "#ffdf4d"; c.strokeStyle = "#7a5200"; c.lineWidth = 1; c.beginPath(); c.rect(Math.min(x1, xe), gy - h / 2, Math.abs(xe - x1), h); c.fill(); c.stroke();
      for (let x = 6; x < Math.abs(xe - x1); x += small ? 6 : 10) line(c, [[Math.min(x1, xe) + x, gy - h / 2], [Math.min(x1, xe) + x, gy]], "#7a5200", 1);
      if (tp.from) { c.fillStyle = "#c5341d"; oval(c, xe, gy, small ? 6 : 11, small ? 6 : 11); c.fillStyle = "#ffdf4d"; oval(c, xe, gy, small ? 2.5 : 5, small ? 2.5 : 5); }
    }
  }
  const idle = s.pick < 0 && !s._drag;
  const need = !(s.seen & 1) && s.seen & 2 ? ["H'", "B'"] : !(s.seen & 2) ? [out[0], "B"] : [];
  // E and B nearly at the same place: the letter E steps aside so that both can be read
  const beside = m => (pyr && m.id === "E" && Math.abs(pos.B - m.px) < r * 2 ? pos.B + (pos.B < m.px ? 2 : -2) * r : m.px);
  for (const m of list) knob(c, beside(m), m.py, r, m.id, m.big ? (m.id === "D" || (m.id === "E" && pyr) ? TEAL : CLAY) : LAPIS, { grab: idle && need.includes(m.id), on: s._drag?.from === m.id, clock: s._clock });
  if (pyr && o) knob(c, A[0], my, r, "H", CLAY, {});
  knob(c, A[0], A[1], r * 0.95, "A", CLAY, {}); knob(c, top[0], top[1] - r * 0.7, r * 0.95, "A'", LAPIS, {});
  if (idle && need.length) { // show the gesture: pull the tape from one mark to the next
    const f = clamp((s._clock % 3) / 1.6, 0, 1), e = f * f * (3 - 2 * f);
    hand(c, mix(pos[need[0]], pos[need[1]], e), my + r * 0.2, small ? 0.62 : 1.05, 0);
  }
  if (isSolved(s) && !s._drag && s._zoom >= 1) hand(c, p.sun[0] + p.r * 0.7, p.sun[1] + p.r * 0.7, small ? 0.6 : 1, s._clock);
  // notebook
  const w = small ? 128 : 236;
  const rows = [["Cọc A'H'", "2 m"], ["Bóng H'B'", s.seen & 1 || isSolved(s) ? `${num(q.stickShadow)} m` : "?"], [`Bóng ${out}`, s.seen & 2 || isSolved(s) ? (q.outside > 0 ? `${num(q.outside)} m` : "–") : "?"]];
  if (pyr && (s.seen & 4 || o)) rows.push(["Đáy DE", s.seen & 4 || isSolved(s) ? `${num(q.base)} m` : "?"]);
  if (v === "right" && s._zoom >= 1 && (q.outside > 0 || !pyr)) rows.push(["HB : H'B'", `= ${num(q.times)}`, true]);
  note(c, g.w - w - (small ? 5 : 16), g.y0 + (small ? 0 : 6), w, "Sổ đo", rows, small);
}
function hand(c, x, y, k, clock) { // "you can drag this"
  at(c, x + Math.sin(clock * 3) * 3 * k, y, k, z => { z.fillStyle = "#fff"; z.strokeStyle = "#4b3015"; z.lineWidth = 1.6; z.beginPath(); z.moveTo(0, 0); z.lineTo(4, 0); z.lineTo(5, 9); z.lineTo(15, 12); z.quadraticCurveTo(17, 20, 12, 27); z.lineTo(2, 27); z.lineTo(-6, 17); z.lineTo(-3, 14); z.lineTo(1, 17); z.closePath(); z.fill(); z.stroke(); });
}

// ---------- 2 and 3. the sail ----------
function cloth(c, pts, key, small) {
  const [a, b] = CLOTH[key];
  const ys = pts.map(p => p[1]);
  c.save(); c.shadowColor = "rgba(20,30,40,.35)"; c.shadowBlur = small ? 5 : 12; c.shadowOffsetY = 3; poly(c, pts, grad(c, Math.min(...ys), Math.max(...ys), a, b)); c.restore();
  c.save(); path(c, pts); c.clip();
  const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0]));
  c.strokeStyle = "rgba(255,255,255,.2)"; c.lineWidth = 1.2; // seams run down the sail, not along the bar
  for (let x = x0; x < x1; x += small ? 13 : 30) { c.beginPath(); c.moveTo(x, Math.min(...ys)); c.quadraticCurveTo(x + (small ? 6 : 15), (ys[0] + ys[1]) / 2, x, Math.max(...ys)); c.stroke(); }
  c.restore();
  line(c, [...pts, pts[0]], "#5b3415", small ? 2 : 3.6);
}
function rod(c, p, q, w, color, ext = 0) {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const [ux, uy] = [((q[0] - p[0]) / len) * ext, ((q[1] - p[1]) / len) * ext];
  const [a, b] = [[p[0] - ux, p[1] - uy], [q[0] + ux, q[1] + uy]];
  line(c, [a, b], "#4a2a10", w); line(c, [a, b], color, w * 0.62);
}
const away = (p, q, from, gap) => { // a point beside the middle of pq, on the side away from `from`
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const m = mixP(p, q, 0.5);
  let n = [(q[1] - p[1]) / len, (p[0] - q[0]) / len];
  if (n[0] * (from[0] - m[0]) + n[1] * (from[1] - m[1]) > 0) n = [-n[0], -n[1]];
  return [m[0] + n[0] * gap, m[1] + n[1] * gap, n];
};
function sideTag(c, p, q, from, text, g, color) {
  // beside a short piece the knobs are close: step further out
  const tightSpot = Math.hypot(q[0] - p[0], q[1] - p[1]) < R(g) * 5;
  const [x, y, n] = away(p, q, from, tightSpot ? R(g) * 2.2 : g.small ? 9 : 15);
  const fs = g.small ? 9.5 : 14.5, w = widthOf(c, text, fs, true) + fs * 0.8;
  const align = n[0] < -0.35 ? "right" : n[0] > 0.35 ? "left" : "center";
  tag(c, text, align === "right" ? Math.max(x, w + 2) : align === "left" ? Math.min(x, g.w - w - 2) : x, y, fs, { color, align });
}
function drawBoat(c, s, g, v, mastTop) {
  const water = v.by + (g.small ? 30 : 64);
  layer(c, `nile${Math.round(water)}`, g, k => nile(k, g, water));
  c.save(); c.translate(v.cx, v.by); c.rotate(v.a + Math.sin(s._clock * 0.9) * 0.004);
  c.translate(0, g.small ? 11 : 24); boat(c, Math.max(v.W / 2, g.small ? 60 : 150) * 1.04, g.small ? 25 : 54, CLOTH[s.cloth][1]); c.restore();
  const deck = [mastTop[0] - Math.sin(v.a) * (v.by - mastTop[1] + 12), v.by + (g.small ? 12 : 26)];
  line(c, [mastTop, deck], "#4a2a10", g.small ? 5 : 10); line(c, [mastTop, deck], "#a86d35", g.small ? 3 : 6);
}
function waterFront(c, s, g, v) {
  const y = v.by + (g.small ? 32 : 68);
  c.fillStyle = "rgba(24,110,122,.72)"; c.beginPath(); c.moveTo(0, g.h);
  for (let x = 0; x <= g.w + 8; x += 8) c.lineTo(x, y + Math.sin(x * (g.small ? 0.07 : 0.035) + s._clock * 1.4) * (g.small ? 1.6 : 3.4));
  c.lineTo(g.w, g.h); c.fill();
  waves(c, g, y + 8, s._clock);
}
function drawSail(c, s, g) {
  const v = jobSail(s, g);
  const moving = s._drag?.kind === "bar";
  const r = moving ? sailBar(s) : sailBar({ ...s, t: clamp(s._drawT, 0.02, 0.98) });
  const now = sailBar(s);
  const [A, B, C, M, N] = [r.A, r.B, r.C, r.M, r.N].map(v.P);
  drawBoat(c, s, g, v, A);
  cloth(c, [A, B, C], s.cloth, g.small);
  poly(c, [A, M, N], "rgba(255,248,215,.34)");
  const w = g.small ? 6 : 11;
  rod(c, B, C, w, "#c98a45", g.small ? 7 : 16);
  waterFront(c, s, g, v);
  const free = !(s.round === 2 && !isSolved(s));
  rod(c, M, N, w, moving ? "#ffd27a" : "#e9a84c", g.small ? 13 : 24);
  arrows(c, M, N, "#fff", g.small ? 4 : 7); arrows(c, B, C, "#fff", g.small ? 4 : 7);
  const u = x => `${num(x, 2)} m`;
  const seen = s.round === 2 ? s.pick >= 0 : s.pick >= 0;
  const big = g.small ? 9.5 : 14.5;
  if (seen) {
    sideTag(c, A, M, C, `AM ${u(now.am)}`, g, CLAY); sideTag(c, M, B, C, `MB ${u(now.mb)}`, g, LAPIS);
    if (s.round < 2) { sideTag(c, A, N, B, `AN ${u(now.an)}`, g, CLAY); sideTag(c, N, C, B, `NC ${u(now.nc)}`, g, LAPIS); }
    const m = mixP(M, N, 0.5);
    tag(c, `MN ${u(now.mn)}`, m[0], m[1] + (r.t > 0.72 ? -1 : 1) * (N[0] - M[0] < R(g) * 8 ? R(g) + (g.small ? 11 : 16) : g.small ? 14 : 25), big + (s.round === 2 ? 1.5 : 0), { color: s.round === 2 && !isSolved(s) && s._test <= 0 ? "#fff" : TEAL, bg: s.round === 2 && !isSolved(s) && s._test <= 0 ? "#c5341d" : undefined });
  } else if (s.round === 2) sideTag(c, A, B, C, "AB 5 m", g, CLAY);
  tag(c, `BC ${u(now.bc)}`, mix(B[0], C[0], 0.5), B[1] + (g.small ? 15 : 28), big, {});
  const rad = R(g);
  knob(c, A[0], A[1] - rad * 0.8, rad, "A", INK); knob(c, B[0] - (g.small ? 9 : 17), B[1] + rad * 0.7, rad, "B", INK); knob(c, C[0] + (g.small ? 9 : 17), C[1] + rad * 0.7, rad, "C", INK);
  for (const [p, t, k] of [[M, "M", -1], [N, "N", 1]]) knob(c, p[0] + k * (g.small ? 5 : 8), p[1], rad, t, CLAY, { grab: free && !moving, on: moving, clock: s._clock });
  // notebook: the two ratios side by side, only for places the learner tried
  const left = sailLeft(s);
  if (!left || s.pick < 0) return;
  const pick = picked(s).text;
  const [tw, lh, hh] = g.small ? [112, 13.5, 29] : [240, 27, 58];
  const extra = isSolved(s) ? 1 : 0;
  const x = v.tri.A[0] > v.tri.C[0] * 0.6 ? (g.small ? 5 : 16) : g.w - tw - (g.small ? 5 : 16), y = g.y0 + (g.small ? 0 : 6);
  sheet(c, x, y, tw, hh + lh * (STOPS + extra) + (g.small ? 2 : 6), g.small);
  const cx = [0.24, 0.66].map(f => x + tw * f);
  math(c, left, cx[0], y + hh * 0.5, g.small ? 9.5 : 16, TEAL); math(c, pick, cx[1], y + hh * 0.5, g.small ? 9.5 : 16, CLAY);
  const rows = stopRows(s);
  for (let i = 0; i < STOPS; i++) {
    const yy = y + hh + lh * (i + 0.5), row = rows[i];
    if (i % 2 === 0) { c.fillStyle = "rgba(190,140,60,.16)"; c.fillRect(x + 2, yy - lh / 2, tw - 4, lh); }
    const fs = g.small ? 10 : 15;
    T(c, row ? eq(row.a).replace("= ", "") : "?", cx[0], yy, { size: fs, bold: true, align: "center" });
    T(c, row ? eq(row.b).replace("= ", "") : "?", cx[1], yy, { size: fs, bold: true, align: "center" });
    if (row) mark(c, x + tw - (g.small ? 11 : 24), yy, g.small ? 4 : 7, row.same);
  }
  if (extra) {
    const [a, b] = stopRows({ ...s, stops: [s.t] }).map(q => [q.a, q.b])[0];
    const yy = y + hh + lh * (STOPS + 0.5);
    T(c, eq(a).replace("= ", ""), cx[0], yy, { size: g.small ? 10 : 15, bold: true, align: "center", color: GREEN }); T(c, eq(b).replace("= ", ""), cx[1], yy, { size: g.small ? 10 : 15, bold: true, align: "center", color: GREEN });
    mark(c, x + tw - (g.small ? 11 : 24), yy, g.small ? 4 : 7, true);
  }
}
function mark(c, x, y, r, ok) {
  if (ok) line(c, [[x - r, y], [x - r * 0.25, y + r * 0.8], [x + r, y - r * 0.8]], GREEN, Math.max(2, r * 0.42));
  else { line(c, [[x - r * 0.8, y - r * 0.8], [x + r * 0.8, y + r * 0.8]], "#c5341d", Math.max(2, r * 0.42)); line(c, [[x - r * 0.8, y + r * 0.8], [x + r * 0.8, y - r * 0.8]], "#c5341d", Math.max(2, r * 0.42)); }
}
function drawCheck(c, s, g) {
  const v = checkSail(s, g);
  const r = checkBar(s);
  const small = g.small;
  const [A, B, C, M, N] = [r.A, r.B, r.C, r.M, r.N].map(v.P);
  const top = r.an && s.an < 0 ? N : A;
  drawBoat(c, s, g, v, A);
  if (s.round === 3) rod(c, A, v.P(mixP(r.A, r.C, -0.42)), small ? 4 : 7, "#c98a45", 0); // the spar goes on beyond A
  cloth(c, [A, B, C], s.cloth, small);
  const w = small ? 6 : 11;
  rod(c, B, C, w, "#c98a45", small ? 7 : 16);
  waterFront(c, s, g, v);
  rod(c, M, N, w, "#e9a84c", small ? 10 : 20);
  const u = x => `${num(x, 2)} m`;
  if (s.an < 0) tag(c, `AM ${u(r.am)}`, mixP(N, M, 0.62)[0] - (small ? 9 : 16), mixP(N, M, 0.62)[1], small ? 9.5 : 14, { color: CLAY, align: "right" }); // the rod is in the way: step past it
  else sideTag(c, A, M, C, `AM ${u(r.am)}`, g, CLAY);
  sideTag(c, M, B, C, `MB ${u(r.mb)}`, g, LAPIS);
  if (s.an < 0) { sideTag(c, A, N, M, `AN ${u(r.an)}`, g, CLAY); sideTag(c, A, C, B, `AC ${u(r.ac)}`, g, LAPIS); }
  else if (s.an > 0) { sideTag(c, A, N, B, `AN ${u(r.an)}`, g, CLAY); sideTag(c, N, C, B, `NC ${u(r.nc)}`, g, LAPIS); }
  // the template: always parallel to BC
  const done = probed(s);
  const [a, b] = [r.B, r.C].map(q => v.P(mixP(r.A, q, s.probe)));
  if (s.pick >= 0) {
    rod(c, a, b, w * 0.8, done && r.parallel ? "#7fd6a2" : "#59c7d6", small ? 15 : 24);
    arrows(c, a, b, "#0c4c58", small ? 4 : 7); arrows(c, B, C, "#fff", small ? 4 : 7);
    if (!done) { const m = mixP(a, b, 0.5); knob(c, ...m, small ? 11 : 17, "↕", TEAL, { grab: !s._drag, on: s._drag?.kind === "probe", clock: s._clock }); if (s.probe > 0.98) tag(c, "thanh mẫu", m[0] + (small ? 16 : 26), m[1] - (small ? 12 : 22), small ? 9.5 : 14, { color: TEAL, align: "left" }); }
    else if (!r.parallel) { line(c, [N, b], "#c5341d", small ? 2.4 : 4, [4, 3]); const m = mixP(N, b, 0.5); if (r.off < 1.5) tag(c, `lệch ${num(r.off)} m`, clamp(m[0] - (small ? 34 : 60), 40, g.w - 60), m[1] + (small ? 17 : 30), small ? 9.5 : 14, { color: "#fff", bg: "#c5341d" }); }
  }
  const rad = R(g);
  knob(c, A[0], A[1] - (s.round === 3 ? 0 : rad * 0.8), rad, "A", INK); knob(c, B[0] - (small ? 9 : 17), B[1] + rad * 0.7, rad, "B", INK); knob(c, C[0] + (small ? 9 : 17), C[1] + rad * 0.7, rad, "C", INK);
  knob(c, M[0] - (small ? 5 : 8), M[1], rad, "M", CLAY);
  knob(c, N[0] + (small ? 5 : 8), N[1], rad, "N", CLAY, { grab: canFix(s) && !r.parallel && !s._drag, on: s._drag?.kind === "nail", clock: s._clock });
  // what has been worked out so far
  const wide = small ? 118 : 250;
  const f = (p, q, x, y) => [`${p}/${q}`, x, y];
  let rows;
  if (done) rows = s.an === 0 ? [] : [f("AM", "MB", r.am, r.mb), f("AN", "NC", r.an, r.nc)];
  else rows = [[f("AM", "MB")], [f("AM", "MB")], [f("AM", "MB", 2, 4), f("CN", "NA", 3, 6)], [f("AM", "AB", 2, 6), f("AN", "AC", 3, 9)]][s.round];
  if (!done && s.round < 2) rows = [f("AM", "MB"), f("AN", "NC")];
  if (s.an < 0 && done) rows = [f("AM", "AB", r.am, r.ab), f("AN", "AC", r.an, r.ac)];
  const lh = small ? 27 : 46, x = A[0] > v.cx ? (small ? 5 : 16) : g.w - wide - (small ? 5 : 16), y = g.y0 + (small ? 0 : 6);
  if (!rows.length || (small && s.round === 3 && s._drag)) return;
  sheet(c, x, y, wide, rows.length * lh + (small ? 5 : 12), small);
  rows.forEach(([name, p, q], i) => math(c, `${name}${p == null ? " = ?" : exact(p / q) ? ` = ${num(p / q)}` : ` = ${num(p)} : ${num(q)}`}`, x + wide / 2, y + (small ? 2 : 6) + lh * (i + 0.5), small ? 10.5 : 17, INK));
}

// ---------- 4. the river, seen from above ----------
function drawRiver(c, s, g) {
  const v = riverGeo(s, g);
  const { q, S, top, bank, P } = v;
  const small = g.small;
  layer(c, `river${s.round}`, g, k => {
    k.fillStyle = grad(k, g.y0 - 40, top, "#cfe08f", "#e9d592"); k.fillRect(0, 0, g.w, top);
    k.fillStyle = grad(k, top, bank, "#3aa3a5", "#1d7c8d", "#2a93a0"); k.fillRect(0, top, g.w, bank - top);
    k.fillStyle = grad(k, bank, g.h, "#f0d08f", "#dfae66"); k.fillRect(0, bank, g.w, g.h);
    for (const [y, dir] of [[top, -1], [bank, 1]]) {
      k.fillStyle = "#8fb352"; k.fillRect(0, dir < 0 ? y - (small ? 5 : 10) : y, g.w, small ? 5 : 10);
      for (let i = 0; i < g.w / (small ? 9 : 14); i++) { const x = i * (small ? 9 : 14) + rnd(i, 3) * 6, h = (small ? 5 : 10) * (0.7 + rnd(i, dir + 5)); curve(k, i % 3 ? "#5f8f3a" : "#86b24b", small ? 1.4 : 2.2, x, y + dir * 3, x + 1, y - h * 0.6, x + rnd(i, 8) * 5 - 2, y - h); }
    }
    k.strokeStyle = "rgba(150,95,35,.22)"; for (let i = 0; i < 22; i++) { const x = rnd(i, 2) * g.w, y = bank + 16 + rnd(i, 4) * (g.h - bank); k.beginPath(); k.moveTo(x, y); k.quadraticCurveTo(x + 16, y - 4, x + 34, y); k.stroke(); }
    for (let i = 0; i < 6; i++) { const x = g.w * (0.42 + i * 0.1); if (!small) at(k, x, top - 12, 0.5 + rnd(i, 6) * 0.2, z => palm(z, 100)); }
  });
  c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = small ? 1.2 : 2;
  for (let i = 0; i < 16; i++) { const y = mix(top + 8, bank - 8, rnd(i, 1)), x = ((rnd(i, 2) * g.w + s._clock * (8 + 8 * rnd(i, 3))) % (g.w + 60)) - 40, l = small ? 14 : 30; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - 4, x + l, y); c.stroke(); }
  const swim = Math.sin(s._clock * 0.35);
  at(c, mix(P(q.ad, 0)[0] + (small ? 60 : 130), g.w - (small ? 50 : 230), 0.5 + 0.35 * swim), mix(top, bank, small ? 0.72 : 0.62), small ? 0.5 : 1.1, k => croc(k, s._clock), Math.cos(s._clock * 0.35) > 0 ? 1 : -1);
  const [A, B, C, D, E] = [P(0, 0), P(0, q.w), P(q.ac, 0), P(q.ad, 0), P(q.ad, -q.de)];
  const lined = !!(s.seen & 1), right = shown(s) === "right";
  if (lined) { poly(c, [A, B, C], "rgba(184,69,31,.24)"); poly(c, [D, E, C], "rgba(29,79,134,.28)"); }
  line(c, [A, D], "#fff3cf", small ? 2.2 : 3.6); line(c, [D, P(q.ad, -DE_MAX)], "rgba(110,60,20,.55)", small ? 1.6 : 2.4, [5, 5]);
  if (!lined) line(c, [A, B], "rgba(255,243,207,.85)", small ? 1.6 : 2.6, [5, 5]);
  if (lined) { line(c, [A, B], CLAY, small ? 2.2 : 3.4, right ? [] : [6, 5]); line(c, [D, E], LAPIS, small ? 2.2 : 3.4); line(c, [A, C], CLAY, small ? 2.6 : 4.4); line(c, [C, D], LAPIS, small ? 2.6 : 4.4); }
  // line of sight from E over the stake C, on across the river
  const far = q.de > 0 ? q.ac - (q.cd * q.w) / q.de : -999;
  const [ex, ey] = q.de > 0 ? P(far, q.w) : [-50, bank];
  c.save(); c.beginPath(); c.rect(0, top - (small ? 14 : 30), g.w, g.h); c.clip();
  line(c, [[E[0], E[1]], [ex, ey]], "rgba(90,40,0,.4)", small ? 3 : 5); line(c, [[E[0], E[1]], [ex, ey]], lined ? "#ffe25a" : "#ffffff", small ? 1.6 : 2.6, lined ? [] : [7, 5]); c.restore();
  at(c, B[0], B[1] + 2, small ? 0.31 : 0.82, k => palm(k, 100, s._clock));
  if (!small) at(c, g.w * 0.76, bank + 118, 0.72, k => ibis(k, s._clock, false), -1);
  // the rope of the chosen length, flung from A towards B
  const o = picked(s);
  if (o) {
    const len = o.value * ease(s._rope), end = P(0, len), wob = (1 - s._rope) * 18;
    c.strokeStyle = "#5b3415"; c.lineWidth = small ? 4 : 7; c.lineCap = "round"; c.beginPath(); c.moveTo(...A); c.quadraticCurveTo(A[0] + wob, (A[1] + end[1]) / 2, ...end); c.stroke();
    c.strokeStyle = "#ffe0a0"; c.lineWidth = small ? 2 : 4; c.setLineDash(small ? [4, 3] : [8, 5]); c.stroke(); c.setLineDash([]);
    if (!right && s._test <= 0) { c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = 2; for (const k of [0.4, 0.8]) { const f = (s._clock * 0.7 + k) % 1; c.globalAlpha = 1 - f; c.beginPath(); c.ellipse(end[0], end[1], 4 + f * (small ? 12 : 26), 2 + f * (small ? 5 : 11), 0, 0, TAU); c.stroke(); c.globalAlpha = 1; } }
  }
  // stake and walker
  line(c, [[C[0], C[1] + 3], [C[0], C[1] - (small ? 17 : 34)]], "#5b3415", small ? 4 : 7); poly(c, [[C[0], C[1] - (small ? 18 : 35)], [C[0] + (small ? 11 : 22), C[1] - (small ? 14 : 27)], [C[0], C[1] - (small ? 9 : 19)]], "#c5341d");
  at(c, E[0] + (lined ? (small ? 80 : 130) : small ? 13 : 26), E[1] + (small ? 5 : 8), small ? 0.38 : 0.86, k => thales(k, s._clock, right));
  const rad = small ? 8.5 : 13.5;
  const side = small ? 14 : 28, fs = small ? 9.5 : 14.5;
  if (lined) {
    tag(c, `${num(q.ac)} m`, (A[0] + C[0]) / 2, bank + side * 1.15, fs, { color: CLAY });
    if (C[0] - D[0] < -(small ? 24 : 40)) tag(c, `${num(q.cd)} m`, (C[0] + D[0]) / 2, bank - side * (D[0] - C[0] < side * 2.6 ? 1.35 : 0.95), fs, { color: LAPIS });
    tag(c, `${num(q.de)} m`, D[0] + (E[1] - D[1] < side * 2.6 ? side * 1.75 : small ? 6 : 12), (D[1] + E[1]) / 2 + (small ? 3 : 4), fs, { color: LAPIS, align: "left" });
    ticks(c, A, C, 1, CLAY, small ? 3.5 : 6); ticks(c, C, D, 1, LAPIS, small ? 3.5 : 6); ticks(c, D, E, 2, LAPIS, small ? 3.5 : 6); ticks(c, A, B, 2, CLAY, small ? 3.5 : 6);
  }
  if (!right || !lined) tag(c, o && s._test <= 0 ? `dây ${num(o.value)} m` : "? m", A[0] + (small ? 8 : 16), mix(A[1], B[1], 0.34), small ? 11 : 17, { align: "left", color: "#fff", bg: o && s._test <= 0 ? "#c5341d" : CLAY });
  else tag(c, `AB = ${num(q.w)} m`, A[0] + (small ? 8 : 16), mix(A[1], B[1], 0.34), small ? 11 : 17, { align: "left", color: "#fff", bg: GREEN });
  knob(c, B[0] - (small ? 13 : 26), B[1] - 2, rad, "B", CLAY); knob(c, A[0] - (small ? 13 : 26), A[1], rad, "A", CLAY);
  knob(c, C[0], C[1] + (small ? 2 : 4), rad, "C", INK, { grab: isSolved(s) && !s._drag && right, on: s._drag?.kind === "stake", clock: s._clock });
  knob(c, D[0] + (small ? 12 : 24), D[1] - (small ? 1 : 2), rad, "D", LAPIS); knob(c, E[0], E[1], rad, "E", LAPIS, { grab: !lined && !s._drag, on: s._drag?.kind === "walker", clock: s._clock });
  if (!lined && !s._drag) { const y = E[1] + (small ? 15 : 28) + Math.sin(s._clock * 4) * 3; line(c, [[E[0], y], [E[0], y + (small ? 12 : 26)]], CLAY, small ? 2.4 : 4); line(c, [[E[0] - 5, y + (small ? 7 : 19)], [E[0], y + (small ? 12 : 26)], [E[0] + 5, y + (small ? 7 : 19)]], CLAY, small ? 2.4 : 4); }
  viewfinder(c, s, q, v.view, small);
}
function viewfinder(c, s, q, f, small) { // what Thalès sees from E: the stake must hide the tree
  const { x, y, r } = f;
  c.save(); c.shadowColor = "rgba(0,0,0,.4)"; c.shadowBlur = 8; c.fillStyle = "#7a4a1d"; c.beginPath(); c.arc(x, y, r + (small ? 3 : 7), 0, TAU); c.fill(); c.restore();
  c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip();
  c.fillStyle = grad(c, y - r, y + r * 0.1, "#8bcbd3", "#fbe6b4"); c.fillRect(x - r, y - r, r * 2, r * 1.2);
  c.fillStyle = "#e6cf8c"; c.fillRect(x - r, y + r * 0.08, r * 2, r * 0.14); c.fillStyle = "#2b8d9b"; c.fillRect(x - r, y + r * 0.2, r * 2, r * 0.42); c.fillStyle = "#e2b46c"; c.fillRect(x - r, y + r * 0.6, r * 2, r * 0.5);
  at(c, x, y + r * 0.22, r * 0.0078, k => palm(k, 100, s._clock));
  const off = clamp((q.toB - q.toC) * r * 3.2, -r * 1.3, r * 1.3), sx = x + off;
  line(c, [[sx, y + r * 0.74], [sx, y - r * 0.36]], "#4a2a10", r * 0.13); line(c, [[sx, y + r * 0.74], [sx, y - r * 0.34]], "#c98a45", r * 0.08);
  poly(c, [[sx, y - r * 0.38], [sx + r * 0.26, y - r * 0.28], [sx, y - r * 0.17]], "#c5341d");
  c.restore();
  const ok = q.aligned;
  c.strokeStyle = ok ? "#3fbf74" : GOLD; c.lineWidth = small ? 2.5 : 5; c.beginPath(); c.arc(x, y, r + (small ? 1 : 2), 0, TAU); c.stroke();
  tag(c, ok ? "Thẳng hàng!" : Math.abs(off) >= r * 1.05 ? "Chưa thấy cọc C" : "Nhìn từ E", x, y + r + (small ? 8 : 16), small ? 9.5 : 14, { color: ok ? "#fff" : INK, bg: ok ? GREEN : undefined });
}

// ---------- 5. equal steps ----------
const PART = ["#c9743c", "#e2ab5c", "#9b5a2c", "#d9924a", "#b8683a", "#e9bf7c", "#8f5230"];
function drawSplit(c, s, g) {
  const v = splitGeo(s, g);
  const q = split(s);
  const { P, y, thick } = v;
  const small = g.small;
  layer(c, "yard", g, k => {
    k.fillStyle = grad(k, g.y0 - 40, g.h, "#f3d79d", "#e6bd78", "#d3a05a"); k.fillRect(0, 0, g.w, g.h);
    const cell = small ? 34 : 74;
    for (let i = -1; i < g.w / cell + 1; i++) for (let j = 0; j < g.h / cell + 1; j++) { const t = rnd(i, j + 40); k.fillStyle = `rgba(150,95,40,${0.03 + t * 0.07})`; k.fillRect(i * cell + (j % 2) * cell * 0.5, j * cell, cell - 2, cell - 2); }
    k.strokeStyle = "rgba(130,80,30,.25)"; for (let i = 0; i < 26; i++) { const x = rnd(i, 1) * g.w, yy = g.y0 + rnd(i, 2) * (g.h - g.y0); k.beginPath(); k.arc(x, yy, 2 + rnd(i, 3) * 3, 0, Math.PI); k.stroke(); }
  });
  const B = P(PLANK, 0), A = P(0, 0), X = P(...q.last);
  const walk = ease(s._walk);
  const ready = s.pick >= 0 || s.round === 2;
  // the slanted line and the footprints
  const ext = P(q.last[0] * 1.08, q.last[1] * 1.08);
  line(c, [A, ext], "rgba(110,60,20,.55)", small ? 1.6 : 2.6, small ? [5, 4] : [9, 7]);
  const col = LAPIS;
  // parallels already drawn
  for (let i = q.n - s.cut; i <= q.n; i++) if (i > 0 && ready) line(c, [P(...q.steps[i]), P(q.feet[i], 0)], i === q.n ? CLAY : TEAL, small ? 1.6 : 2.6);
  // the plank, or its pieces laid under each other to compare
  const done = allCut(s);
  const st = done ? ease(s._stack) : 0;
  const shades = small ? 1 : 2.4;
  if (done) {
    const rowH = Math.min(small ? 7.5 : 15, (g.y1 - y - thick - (small ? 5 : 12)) / q.n);
    q.parts.forEach((len, i) => {
      const x0 = P(q.feet[i], 0)[0], w = len * v.U;
      const xx = mix(x0, A[0] + (small ? 0 : 0), st), yy = mix(y, y + thick + (small ? 5 : 10) + rowH * i, st), h = mix(thick, rowH - 1, st);
      c.globalAlpha = 1; plank(c, xx, yy, w, h, PART[i % PART.length], shades);
      T(c, String(i + 1), xx + (small ? 6 : 12), yy + h / 2 + 0.5, { size: small ? 7.5 : 12, bold: true, align: "center", color: "#fff" });
    });
    if (st > 0.9) {
      const w = q.parts[0] * v.U, yb = y + thick + (small ? 5 : 10);
      line(c, [[A[0] + w, yb - 3], [A[0] + w, yb + rowH * q.n + 2]], "#c5341d", small ? 1.6 : 2.6, [4, 3]);
      tag(c, small ? "bằng nhau" : "dài bằng nhau", A[0] + w + (small ? 7 : 14), yb + (rowH * q.n) / 2, small ? 10 : 16, { align: "left", color: "#fff", bg: GREEN });
    }
    c.globalAlpha = 0.4;
  }
  plank(c, A[0], y, PLANK * v.U, thick, "#c98a4d", shades);
  c.globalAlpha = 1;
  for (let i = q.n - s.cut; i < q.n; i++) if (i > 0) { const [x] = P(q.feet[i], 0); line(c, [[x, y - 2], [x, y + thick + 2]], "#3b1f0b", small ? 2.4 : 4.4); }
  if (s._chip) for (let i = 0; i < 8; i++) { const [x] = P(q.feet[clamp(Math.round(s.bar), 0, q.n)] ?? 0, 0); c.fillStyle = "#8a5427"; const f = s._chip.t; c.globalAlpha = 1 - f; c.fillRect(x + (rnd(i, 1) - 0.5) * 40 * f, y - 20 * f * rnd(i, 2) + 10 * f * f, 3, 3); c.globalAlpha = 1; }
  q.steps.forEach((p, i) => {
    if (!i || i / q.n > walk + 1e-6) return;
    const [x, yy] = P(...p);
    at(c, x, yy, small ? 0.62 : 1.15, k => { k.fillStyle = col; oval(k, -2, 0, 5, 3.6); for (const a of [-0.42, 0, 0.42]) line(k, [[0, 0], [Math.cos(a) * 11, Math.sin(a) * 11]], col, 3.4); }, 1, -Math.atan2(q.last[1], q.last[0]));
    if (i < q.n) T(c, String(i), x - (small ? 8 : 16), yy - (small ? 8 : 15), { size: small ? 10 : 16, bold: true, align: "center", color: col, halo: "#f3dcae" });
    if (i) { const [a, b] = [P(...q.steps[i - 1]), P(...p)]; ticks(c, a, b, 1, col, small ? 3 : 5.5); }
  });
  // the ruler that stays parallel to the line from the last footprint to B
  if (ready) {
    const [a, b] = barEnds(s, v, q);
    const on = s._drag?.kind === "ruler";
    const [dx, dy] = [B[0] - X[0], B[1] - X[1]], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
    const e = small ? 13 : 26;
    const [p1, p2] = [[a[0] - ux * e, a[1] - uy * e], [b[0] + ux * e * 0.7, b[1] + uy * e * 0.7]];
    line(c, [p1, p2], "rgba(60,30,5,.35)", small ? 9 : 17); line(c, [p1, p2], on ? "#ffe08a" : "#f1c65a", small ? 7 : 14); line(c, [p1, p2], "#8a5a12", 1.2);
    if (!done) knob(c, ...mixP(a, b, 0.5), small ? 10 : 16, "↔", TEAL, { grab: !s._drag, on, clock: s._clock });
  }
  const here = P(q.last[0] * walk, q.last[1] * walk);
  const birdK = small ? 0.34 : 0.7;
  at(c, here[0] + (small ? 5 : 10), here[1] - (small ? 11 : 18), birdK, k => ibis(k, s._clock, walk < 1), 1);
  const rad = R(g);
  knob(c, A[0] - (small ? 14 : 26), y + thick / 2, rad, "A", INK); knob(c, B[0] + (small ? 14 : 26), y + thick / 2, rad, "B", INK);
  if (walk >= 1) knob(c, ...X, rad, String(q.n), CLAY, { grab: ready ? done && !s._drag : !s._drag, on: s._drag?.kind === "foot", clock: s._clock });
}
function plank(c, x, y, w, h, color, seam) {
  c.fillStyle = color; c.fillRect(x, y, w, h);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.strokeStyle = "rgba(70,35,10,.3)"; c.lineWidth = 1;
  if (h > 9) for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(x, y + (h * i) / 4); for (let k = 0; k <= w; k += 40) c.quadraticCurveTo(x + k + 20, y + (h * i) / 4 + (rnd(k, i) - 0.5) * 5, x + k + 40, y + (h * i) / 4); c.stroke(); }
  c.fillStyle = "rgba(255,240,200,.35)"; c.fillRect(x, y, w, seam); c.restore();
  c.strokeStyle = "#4a2a10"; c.lineWidth = seam > 2 ? 1.6 : 1; c.strokeRect(x, y, w, h);
}

// ---------- 6. the big sail ----------
function arcs(c, pts, r, color, k) { // one arc at A, two at B, three at C: equal angles
  pts.forEach((p, i) => {
    const [q, w] = [pts[(i + 1) % 3], pts[(i + 2) % 3]];
    const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
    let d = Math.atan2(w[1] - p[1], w[0] - p[0]) - a;
    d -= TAU * Math.round(d / TAU);
    c.strokeStyle = color; c.lineWidth = Math.max(1.1, r * 0.075) * k;
    for (let j = 0; j <= i; j++) { c.beginPath(); c.arc(p[0], p[1], r * (1 + j * 0.32), a, a + d, d < 0); c.stroke(); }
  });
}
function drawCloth(c, s, g) {
  const v = clothGeo(s, g);
  const small = g.small, rope = SAIL_K[s.round].what === "rope";
  const [A, B, C] = [v.big.A, v.big.B, v.big.C].map(v.P);
  const [a, b, d] = [TRI.A, TRI.B, TRI.C].map(v.Q);
  const water = v.by + (small ? 27 : 58);
  layer(c, `nile${Math.round(water)}`, g, k => nile(k, g, water));
  for (const [p, q, m] of [[B, C, A], [b, d, a]]) {
    const W = q[0] - p[0];
    at(c, (p[0] + q[0]) / 2, v.by + (small ? 10 : 20), 1, k => boat(k, W * 0.5, small ? Math.min(24, 10 + W * 0.09) : Math.min(50, 20 + W * 0.07), CLOTH[s.cloth][1]));
    line(c, [m, [m[0], v.by + (small ? 11 : 22)]], "#4a2a10", small ? 4 : 8); line(c, [m, [m[0], v.by + (small ? 11 : 22)]], "#a86d35", small ? 2.4 : 5);
  }
  // the old sail, whole; the new one, an empty frame to be patched
  cloth(c, [a, b, d], s.cloth, small);
  if (rope) cloth(c, [A, B, C], s.cloth, small); else poly(c, [A, B, C], "rgba(255,250,235,.55)");
  c.save(); path(c, [A, B, C]); c.clip(); if (!rope) { c.strokeStyle = "rgba(120,80,30,.16)"; c.lineWidth = 1; for (let x = B[0] - 200; x < C[0]; x += small ? 9 : 16) { c.beginPath(); c.moveTo(x, B[1]); c.lineTo(x + 260, A[1]); c.stroke(); } } c.restore();
  if (!rope) v.slots.forEach((t, i) => {
    if (!(s.laid & (1 << i))) return;
    let pts = t.pts.map(v.P);
    if (s._fly?.i === i) { // it flies from the pile (or the finger), turning over if the place is upside down
      const f = ease(s._fly.t), home = centre(pts);
      const from = s._fly.from ?? centre([TRI.A, TRI.B, TRI.C].map(v.pile));
      const flat = [TRI.A, TRI.B, TRI.C].map(v.pile), fc = centre(flat);
      const ang = t.up ? 0 : Math.PI * f;
      const at0 = mixP(from, home, f);
      pts = flat.map(p => { const [x, y] = [p[0] - fc[0], p[1] - fc[1]]; return [at0[0] + x * Math.cos(ang) - y * Math.sin(ang), at0[1] + x * Math.sin(ang) + y * Math.cos(ang)]; });
    }
    cloth(c, pts, s.cloth, small);
    if (!t.up) { c.save(); path(c, pts); c.clip(); c.fillStyle = "rgba(255,255,255,.14)"; c.fillRect(0, 0, g.w, g.h); c.restore(); }
    T(c, String(countBefore(s.laid, i)), ...centre(pts), { size: small ? 11 : 19, bold: true, align: "center", color: s.cloth === "linen" ? INK : "#fff" });
  });
  line(c, [A, B, C, A], "#4a2a10", small ? 2.6 : 4.6);
  if (rope) ropes(c, s, v, [A, B, C], small);
  waterFront(c, s, g, { by: v.by - (small ? 4 : 8) });
  for (const [col, w2] of [["#4a2a10", 2.6], ["#fff6da", 1]]) { arcs(c, [A, B, C], small ? 11 : 24, col, w2); arcs(c, [a, b, d], small ? 9 : 18, col, w2); }
  const u = x => `${num(x)} m`;
  const lab = small ? { ...g, small: true } : g;
  if (!small || v.k < 3) { sideTag(c, a, b, d, u(5), lab, LAPIS); }
  tag(c, u(8), (b[0] + d[0]) / 2, b[1] + (small ? 11 : 22), small ? 9.5 : 14, { color: LAPIS });
  sideTag(c, a, d, b, u(7), lab, LAPIS);
  sideTag(c, A, B, C, u(5 * v.k), lab, CLAY); sideTag(c, A, C, B, u(7 * v.k), lab, CLAY); tag(c, u(8 * v.k), (B[0] + C[0]) / 2, B[1] + (small ? 11 : 22), small ? 9.5 : 14, { color: CLAY });
  const rad = small ? 8 : 13;
  for (const [p, t, col, dx, dy] of [[A, "A'", CLAY, 0, -0.8], [B, "B'", CLAY, -0.5, 0.3], [C, "C'", CLAY, 0.2, 0.3], [a, "A", LAPIS, 0, -0.8], [b, "B", LAPIS, -0.2, 0.3], [d, "C", LAPIS, 0.4, 0.3]]) knob(c, p[0] + dx * rad, p[1] + dy * rad, rad, t, col);
  // the pile
  const o = picked(s), have = laidCount(s), full = clothFull(s);
  const stock = o ? Math.max(0, o.value - have) : 0, more = o && !full && stock === 0;
  const P0 = [TRI.A, TRI.B, TRI.C].map(v.pile);
  const cx = v.sx + v.sw / 2;
  const name = rope ? "sợi" : "tấm";
  tag(c, !o ? `? ${name}` : full ? (stock ? `thừa ${stock} ${name}` : `đủ ${have} ${name}`) : more ? "lấy thêm" : `còn ${stock} ${name}`, cx, g.y0 + (small ? 8 : 20), small ? 10.5 : 16, { color: more ? "#fff" : INK, bg: more ? "#c5341d" : undefined });
  if (!o || !full || stock) {
    const n = o ? Math.min(3, Math.max(1, stock)) : 1;
    for (let i = n - 1; i >= 0; i--) {
      const off = i * (small ? 2.5 : 5), pts = P0.map(p => [p[0] + off, p[1] - off]);
      c.globalAlpha = o ? 1 : 0.55;
      if (rope) coil(c, cx + off, v.pileY - TRI.A[1] * v.S * 0.4 - off, small ? 17 : 34); else cloth(c, pts, s.cloth, small);
      c.globalAlpha = 1;
    }
    if (o && !full && !s._drag) hand(c, cx + (small ? 4 : 10), v.pileY - TRI.A[1] * v.S * 0.35, small ? 0.62 : 1.1, s._clock);
  }
  if (s._drag?.kind === "piece") { if (rope) coil(c, s._drag.x, s._drag.y, small ? 17 : 34); else { const m = centre(P0); cloth(c, P0.map(p => [p[0] - m[0] + s._drag.x, p[1] - m[1] + s._drag.y - (small ? 14 : 6)]), s.cloth, small); } }
}
const countBefore = (mask, i) => { let n = 0; for (let j = 0; j <= i; j++) if (mask & (1 << j)) n++; return n; };
function coil(c, x, y, r) { for (let i = 0; i < 4; i++) { c.strokeStyle = i % 2 ? "#e9c27a" : "#a86d35"; c.lineWidth = r * 0.2; c.beginPath(); c.ellipse(x, y, r * (1 - i * 0.2), r * (0.72 - i * 0.15), 0, 0, TAU); c.stroke(); } }
const ROPE = ["#ffe08a", "#ff9c6b", "#9be0d3"];
function ropes(c, s, v, pts, small) { // each rope is one turn round the old sail: 20 m
  const loop = [...pts, pts[0]];
  const lens = [0, 1, 2].map(i => Math.hypot(loop[i + 1][0] - loop[i][0], loop[i + 1][1] - loop[i][1]));
  const all = lens[0] + lens[1] + lens[2];
  const pos = d => { let i = 0; while (i < 2 && d > lens[i]) d -= lens[i++]; return mixP(loop[i], loop[i + 1], clamp(d / lens[i], 0, 1)); };
  const n = laidCount(s);
  for (let i = 0; i < n; i++) {
    const f = s._fly && i === n - 1 ? ease(s._fly.t) : 1;
    const run = [];
    for (let k = 0; k <= 40; k++) run.push(pos(((i + (k / 40) * f) / v.k) * all));
    line(c, run, "#4a2a10", small ? 6.5 : 12); line(c, run, ROPE[i % 3], small ? 4 : 8, [[], [7, 3], [3, 3]][i % 3]);
    const m = pos(((i + 0.5 * f) / v.k) * all); if (f === 1) knob(c, ...m, small ? 7 : 12, String(i + 1), "#6b3d12");
  }
}

// ---------- the frame around every scene ----------
function icon(c, job, x, y, k, color) {
  c.save(); c.translate(x, y); c.scale(k, k); c.strokeStyle = c.fillStyle = color; c.lineWidth = 2.2; c.lineJoin = c.lineCap = "round"; c.beginPath();
  if (job === "pyramid") { c.moveTo(-10, 7); c.lineTo(0, -9); c.lineTo(10, 7); c.closePath(); c.moveTo(0, -9); c.lineTo(3, 7); }
  else if (job === "sail") { c.moveTo(-9, 7); c.lineTo(-3, -9); c.lineTo(10, 7); c.closePath(); c.moveTo(-6, -1); c.lineTo(3.5, -1); }
  else if (job === "check") { c.moveTo(-10, 6); c.lineTo(10, 6); c.moveTo(-9, -3); c.lineTo(9, -6); }
  else if (job === "river") { for (const d of [-5, 1, 7]) { c.moveTo(-10, d); c.quadraticCurveTo(-5, d - 6, 0, d); c.quadraticCurveTo(5, d + 6, 10, d); } }
  else if (job === "split") { c.moveTo(-10, 7); c.lineTo(10, 7); c.moveTo(-10, 7); c.lineTo(6, -8); for (const f of [0.33, 0.66, 1]) { c.moveTo(-10 + 16 * f, 7 - 15 * f); c.lineTo(-10 + 20 * f, 7); } }
  else { c.moveTo(-10, 7); c.lineTo(-3, -9); c.lineTo(10, 7); c.closePath(); c.moveTo(-6.5, -1); c.lineTo(3.5, -1); c.lineTo(0, 7); c.closePath(); }
  c.stroke(); c.restore();
}
function frame(c, s, g, list) {
  const small = g.small;
  // lapis band with a lotus-and-triangle frieze
  c.fillStyle = grad(c, 0, g.head, "#1b4d7f", NIGHT); c.fillRect(0, 0, g.w, g.head);
  c.fillStyle = GOLD; c.fillRect(0, g.head - 2, g.w, small ? 1.5 : 2.5);
  if (!small) for (let x = 7; x < g.w; x += 16) { c.fillStyle = (x / 16) & 1 ? "#d9542f" : "#2aa39a"; c.beginPath(); c.moveTo(x - 6, g.head + 6.5); c.lineTo(x, g.head + 0.5); c.lineTo(x + 6, g.head + 6.5); c.fill(); }
  for (const b of list.filter(q => q.kind === "tab")) {
    const on = b.job === s.job, hot = s._hot === `tab${b.job}`;
    c.fillStyle = on ? grad(c, b.y, b.y + b.h, "#fff3cf", "#f0d592") : hot ? "rgba(255,255,255,.2)" : "rgba(255,255,255,.09)";
    rr(c, b.x, b.y, b.w, b.h, small ? 7 : 12); c.fill(); c.strokeStyle = on ? "#fff" : GOLD; c.lineWidth = small ? 1 : 1.6; c.stroke();
    const col = on ? INK : "#fbe9bf", done = jobDone(s, b.job);
    if (small) T(c, TAB[b.job][1], b.x + b.w / 2, b.y + b.h / 2 + 0.5, { size: 9.5, bold: true, align: "center", color: col });
    else { icon(c, b.job, b.x + 21, b.y + b.h / 2, 0.86, on ? CLAY : GOLD); T(c, TAB[b.job][0], b.x + 38, b.y + b.h / 2 + 0.5, { size: Math.min(14, b.w / 9.6), bold: true, color: col }); }
    if (done) { c.fillStyle = GREEN; oval(c, b.x + b.w - (small ? 5 : 11), b.y + (small ? 3 : 9), small ? 5 : 8, small ? 5 : 8); mark2(c, b.x + b.w - (small ? 5 : 11), b.y + (small ? 3 : 9), small ? 2.6 : 4.2); }
  }
  // the papyrus with the question or the explanation
  const x = small ? 5 : 16, w = g.w - x * 2;
  const v = s._test > 0 ? "" : tone(s);
  let [title, body] = words(s);
  if (s._test > 0 && picked(s)) [title, body] = [{ pyramid: `Dựng cây sào cao ${picked(s).text}...`, river: `Căng sợi dây dài ${picked(s).text}...`, sail: `Kéo thanh tới chỗ AM = ${picked(s).text}...` }[s.job] ?? title, "Xem có vừa không nhé."];
  sheet(c, x, g.cardY, w, g.cardH, small);
  c.fillStyle = grad(c, g.cardY, g.cardY + g.cardH, "#b57a35", "#8a5520"); // the rolls at both ends
  for (const rx of [x - (small ? 2 : 5), x + w - (small ? 3 : 6)]) { rr(c, rx, g.cardY - (small ? 2 : 4), small ? 5 : 11, g.cardH + (small ? 4 : 8), small ? 2.5 : 5); c.fill(); }
  const pad = small ? 9 : 22, icon0 = v ? (small ? 17 : 40) : 0;
  const dots = ROUNDS[s.job], dw = small ? 9 : 17;
  const tw = w - pad * 2 - icon0;
  let ts = small ? 12.5 : 19;
  while (ts > 9 && widthOf(c, title, ts, true) > tw - dots * dw - 6) ts -= 0.5;
  const tx = x + pad + icon0, ty = g.cardY + (small ? 13 : 26);
  T(c, title, tx, ty, { size: ts, bold: true, color: v === "right" ? GREEN : v === "wrong" ? "#b3301a" : INK });
  if (v) { const ix = x + pad + (small ? 5 : 14), iy = ty; c.fillStyle = v === "right" ? GREEN : "#c5341d"; oval(c, ix, iy, small ? 7 : 14, small ? 7 : 14); if (v === "right") mark2(c, ix, iy, small ? 3.6 : 7); else { const r = small ? 2.8 : 5.4; line(c, [[ix - r, iy - r], [ix + r, iy + r]], "#fff", small ? 2 : 3.4); line(c, [[ix - r, iy + r], [ix + r, iy - r]], "#fff", small ? 2 : 3.4); } }
  let bs = small ? 11 : 15.5, rows = wrap(c, body, bs, false, tw);
  const room = g.cardH - (small ? 24 : 46);
  while (bs > 8.5 && rows.length * bs * 1.26 > room) { bs -= 0.5; rows = wrap(c, body, bs, false, tw); }
  rows.forEach((r, i) => T(c, r, tx, ty + (small ? 15 : 27) + i * bs * 1.26, { size: bs }));
  for (let i = 0; i < dots; i++) { // rounds of this job
    const dx = x + w - pad - (dots - 1 - i) * dw, won = s.won[JOBS.indexOf(s.job)] & (1 << i), r = small ? 3 : 5.5;
    c.fillStyle = won ? GREEN : i === s.round ? GOLD : "rgba(120,80,30,.25)"; oval(c, dx, ty, r, r);
    if (i === s.round) { c.strokeStyle = INK; c.lineWidth = 1.3; c.beginPath(); c.arc(dx, ty, r + (small ? 1.4 : 2.6), 0, TAU); c.stroke(); }
  }
  // answers and next steps
  for (const b of list) {
    if (b.kind === "tab") continue;
    if (b.kind === "n") { c.fillStyle = LAPIS; oval(c, b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2); T(c, b.text, b.x + b.w / 2, b.y + b.h / 2, { size: b.h * 0.7, bold: true, align: "center", color: "#fff" }); if (b.label) tag(c, b.label, b.lx, b.ly, small ? 11 : 17); continue; }
    const hot = s._hot === b.kind + (b.i ?? "") && !b.locked;
    const y = b.y - (hot ? 2 : 0);
    const main = b.main, bad = b.state === "wrong", on = b.state === "picked" || b.kind === "chip";
    c.save(); c.shadowColor = "rgba(50,25,5,.4)"; c.shadowBlur = hot ? 12 : 5; c.shadowOffsetY = small ? 2 : 4;
    c.fillStyle = main ? grad(c, y, y + b.h, "#2a78b8", LAPIS) : bad ? "#f4cdbd" : on ? "#ffe39a" : grad(c, y, y + b.h, "#fffaf0", "#f0dcae");
    if (b.locked) c.globalAlpha = 0.72;
    rr(c, b.x, y, b.w, b.h, small ? 9 : 14); c.fill(); c.restore();
    c.strokeStyle = main ? "#0e2f52" : bad ? "#c5341d" : on ? CLAY : "#b98a45"; c.lineWidth = on || bad ? 2.4 : 1.4; if (b.locked) c.setLineDash([5, 4]); rr(c, b.x, y, b.w, b.h, small ? 9 : 14); c.stroke(); c.setLineDash([]);
    let fs = small ? 13 : 18;
    const frac = /^[A-Z]{2}\/[A-Z]{2}$/.test(b.text);
    while (fs > 8.5 && !frac && widthOf(c, b.text, fs, true) > b.w - (small ? 8 : 20)) fs -= 0.5;
    const col = main ? "#fff" : b.locked ? "#8a7350" : INK;
    if (frac) math(c, b.text, b.x + b.w / 2, y + b.h / 2, small ? 11 : 17, col); else T(c, b.text, b.x + b.w / 2, y + b.h / 2 + 0.5, { size: fs, bold: true, align: "center", color: col });
    if (bad) mark(c, b.x + b.w - (small ? 9 : 18), y + (small ? 9 : 14), small ? 3.4 : 6, false);
  }
  const foot = footnote(s);
  let fs = small ? 9 : 12;
  while (fs > 6.5 && widthOf(c, foot, fs) > g.w - 10) fs -= 0.25;
  c.fillStyle = "rgba(40,22,8,.62)"; c.fillRect(0, g.h - (small ? 12 : 21), g.w, small ? 12 : 21);
  T(c, foot, g.w / 2, g.h - (small ? 5.5 : 10), { size: fs, align: "center", color: "#ffeecb" });
}
const mark2 = (c, x, y, r) => line(c, [[x - r, y], [x - r * 0.25, y + r * 0.8], [x + r, y - r * 0.8]], "#fff", Math.max(1.4, r * 0.5));
function bubble(c, s, g) {
  if (!s._say) return;
  const fs = g.small ? 11 : 16;
  const lines = wrap(c, s._say.text, fs, true, g.small ? 190 : 340);
  const w = Math.max(...lines.map(l => widthOf(c, l, fs, true))) + fs * 1.6, h = lines.length * fs * 1.3 + fs;
  const x = clamp(s._say.x ?? g.w / 2, w / 2 + 6, g.w - w / 2 - 6), y = clamp(s._say.y ?? g.y1 - h, g.y0 + h / 2, g.y1 - h / 2);
  c.globalAlpha = Math.min(1, s._say.t * 3);
  c.save(); c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = 10; c.fillStyle = NIGHT; rr(c, x - w / 2, y - h / 2, w, h, fs * 0.8); c.fill(); c.restore();
  c.strokeStyle = GOLD; c.lineWidth = 1.6; c.stroke();
  lines.forEach((l, i) => T(c, l, x, y + (i - (lines.length - 1) / 2) * fs * 1.3, { size: fs, bold: true, align: "center", color: "#fff3cf" }));
  c.globalAlpha = 1;
}
function petals(c, s, g) {
  const t = s._party?.t;
  if (!(t > 0)) return;
  for (let i = 0; i < 46; i++) {
    const x = g.w * (rnd(i, 1) + Math.sin(t * 2 + i) * 0.02), y = g.y0 - 20 + (t * (0.24 + rnd(i, 2) * 0.24) - rnd(i, 3) * 0.2) * g.h;
    if (y < g.y0 - 6) continue;
    c.globalAlpha = clamp(2.6 - t, 0, 1); c.fillStyle = ["#f7b7c5", "#fff", GOLD, "#8fd3c8"][i % 4];
    c.save(); c.translate(x, y); c.rotate(t * 3 + i); c.beginPath(); const r = g.small ? 4 : 8; c.moveTo(0, -r); c.quadraticCurveTo(r * 0.8, 0, 0, r); c.quadraticCurveTo(-r * 0.8, 0, 0, -r); c.fill(); c.restore();
  }
  c.globalAlpha = 1;
}
const SCENE = { pyramid: drawPyramid, sail: drawSail, check: drawCheck, river: drawRiver, split: drawSplit, cloth: drawCloth };
function draw(c, s, view) {
  wake(s);
  const g = geo(view);
  c.save(); SCENE[s.job](c, s, g); c.restore();
  petals(c, s, g);
  frame(c, s, g, buttons(s, g));
  bubble(c, s, g);
}

// ---------- the panel: everything in the scene, reachable from the keyboard ----------
function ask(box, api) {
  const make = (tag2, css, text) => { const n = document.createElement(tag2); if (css) n.style.cssText = css; if (text != null) n.textContent = text; return n; };
  const title = make("strong", "font-size:15px;line-height:1.35");
  const body = make("p", "margin:4px 0 8px;font-size:13px;line-height:1.5;color:#4a5674");
  body.setAttribute("aria-live", "polite");
  const grid = make("div", "display:grid;grid-template-columns:1fr 1fr;gap:8px");
  box.append(title, body, grid);
  let last = "";
  return () => {
    const s = api.state;
    wake(s);
    const [t, b] = words(s);
    const wait = s._test > 0;
    title.textContent = wait ? "Đang thử..." : t; body.textContent = wait ? "Xem trong hình nhé." : b;
    const list = [];
    if (s.job === "pyramid" && s.pick < 0) for (const [a, z] of TAPES(s)) list.push([`Đo ${a}${z}`, () => measureWith(s, api, a, z)]);
    if (s.job === "cloth" && s.pick >= 0 && !clothFull(s)) list.push([SAIL_K[s.round].what === "rope" ? "Viền thêm 1 sợi" : "Đặt thêm 1 tấm", () => layPiece(s, api, -1)]);
    if (!wait && (canPick(s) || s.pick < 0)) options(s).forEach((o, i) => list.push([o.text, () => choose(s, api, i), !canPick(s), i === s.pick]));
    if (canRetry(s)) list.push(["Làm lại", () => again(s, api)]);
    list.push(["Bài khác", () => another(s, api)]);
    const key = JSON.stringify([s.job, s.round, list.map(([x, , off, on]) => [x, off, on])]);
    if (key === last) return;
    last = key;
    const had = grid.contains(document.activeElement) ? document.activeElement.textContent : null;
    grid.replaceChildren(...list.map(([text, , off, on]) => {
      const btn = make("button", on ? "border-color:#2f6fed;background:#eaf1ff" : "", text);
      btn.type = "button"; btn.disabled = !!off;
      btn.addEventListener("click", () => { const run = current(api, text); run?.(); });
      return btn;
    }));
    grid._runs = Object.fromEntries(list.map(([x, run]) => [x, run]));
    if (had) [...grid.children].find(n => n.textContent === had && !n.disabled)?.focus();
  };
  function current(_, text) { return grid._runs[text]; }
}
const slide = (key, label, min, max, stepBy, more) => ({ type: "slider", key, label, min, max, step: stepBy, ...more });
const inJob = (...jobs) => s => jobs.includes(s.job);

mount({
  slug: "dinh-ly-talet",
  version: "1.0.0",
  title: "Định lí Thalès (Ta-lét) và tam giác đồng dạng",
  hint: "Đoán trước, rồi kéo để thử ngay trong hình. Chỉ với cọc, dây và những đường song song, em đo được cả thứ không chạm tới.",
  initialState,
  sanitize,
  transport: false,
  step,
  draw,
  controls: [
    { type: "custom", render: ask },
    { type: "select", key: "job", label: "Việc của em", options: JOBS.map((job, i) => ({ value: job, label: `${i + 1}. ${JOB_NAMES[job]}` })), onChange: (s, api) => begin(s, api, s.job, 0) },
    { type: "heading", label: "Kéo bằng thanh trượt" },
    slide("sun", "Mặt Trời: bóng dài gấp mấy lần vật", 0.25, 2, SUN_STEP, {
      visible: inJob("pyramid"), disabled: s => !isSolved(s), format: (v, s) => (isSolved(s) ? num(v) : "giải xong mới kéo"),
      onChange: s => setSun(s, s.sun),
      onCommit: (s, api) => { wake(s); if (s.sun === 1 && !s._equal) { s._equal = true; api.emit("equal-shadow", { height: shadows(s).total }, "goal"); } settle(s, api); },
    }),
    slide("stick", "Chỗ cắm cọc", 0, 1, 0.05, { visible: inJob("pyramid"), format: v => (v === 0 ? "đầu hai bóng trùng nhau" : v === 1 ? "xa nhất" : `${num(v * 100, 0)}%`) }),
    slide("t", "Thanh MN: tỉ số AM/AB", T_MIN, T_MAX, T_STEP, { visible: s => s.job === "sail" && (s.round < 2 || isSolved(s)), format: v => num(v), onChange: s => setT(s, s.t), onCommit: (s, api) => { wake(s); dropBar(s, api); } }),
    { type: "select", key: "shape", label: "Kiểu buồm", options: [["Cao bên trái"], ["Cao bên phải"], ["Cân"]].map(([label], value) => ({ value, label })), visible: s => s.job === "sail" && s.round < 2, onChange: s => { s.stops = isSolved(s) ? s.stops : []; } },
    slide("probe", "Thanh mẫu: từ BC lên tới M", 0.1, 1, 0.01, {
      visible: s => s.job === "check" && s.pick >= 0 && !probed(s), format: v => (v === 1 ? "ở BC" : "đang trượt"),
      onChange: s => { s.probe = Math.max(s.probe, checkBar(s).probeAt); }, onCommit: (s, api) => { wake(s); dropProbe(s, api); },
    }),
    slide("an", "Kéo N dọc theo AC: AN", -4.5, 8.5, AN_STEP, { visible: canFix, format: v => (v < 0 ? `${num(-v)} m, phía trên A` : `${num(v)} m`), onChange: s => setAn(s, s.an), onCommit: (s, api) => settle(s, api) }),
    slide("de", "Thalès lùi xa bờ: DE", 0, DE_MAX, 1, { visible: s => s.job === "river" && !s.seen, unit: "m", onChange: s => standAt(s, s.de), onCommit: (s, api) => { wake(s); dropWalker(s, api); } }),
    slide("ac", "Dời cọc C: AC", 25, 60, 1, { visible: s => s.job === "river" && isSolved(s), unit: "m", onChange: s => setAc(s, s.ac), onCommit: (s, api) => settle(s, api) }),
    { type: "stepper", key: "n", label: "Số phần", min: N_RANGE[0], max: N_RANGE[1], step: 1, visible: s => s.job === "split" && s.round === 2, onCommit: (s, api) => { wake(s); s.bar = s.n; s.cut = 0; s.turned = false; s._walk = 0; s._told = ""; settle(s, api); } },
    slide("bar", "Thanh kẻ: đang ở vết chân số", 0, N_RANGE[1], 0.05, { visible: s => s.job === "split" && (s.pick >= 0 || s.round === 2), format: v => num(v, 2), onChange: s => moveBar(s, s.bar), onCommit: (s, api) => { wake(s); settle(s, api); } }),
    slide("px", "Dấu chân cuối: sang ngang", ...PX, 0.1, { visible: inJob("split"), format: v => num(v, 1), onChange: s => setFoot(s, s.px, s.py), onCommit: (s, api) => { wake(s); dropFoot(s, api); } }),
    slide("py", "Dấu chân cuối: lên cao", ...PY, 0.1, { visible: inJob("split"), format: v => num(v, 1), onChange: s => setFoot(s, s.px, s.py), onCommit: (s, api) => { wake(s); dropFoot(s, api); } }),
    { type: "heading", label: "Tùy chỉnh" },
    { type: "select", key: "cloth", label: "Vải buồm", options: CLOTHS.map(value => ({ value, label: CLOTH[value][2] })) },
  ],
  readouts: [
    { label: "Đã đúng ở việc này", value: s => `${wonCount(s)} bài (cần ${NEED[s.job]})` },
    { label: "Việc đã xong", value: s => `${JOBS.filter(j => jobDone(s, j)).length} trong ${JOBS.length}` },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view);
      const b = buttons(s, g).find(q => q.kind !== "chip" && inBox(q, p, 3));
      if (b) { s._say = undefined; press(s, api, b); return false; }
      const hit = grab(s, g, p);
      if (!hit) return false;
      s._say = undefined;
      if (hit.kind === "apex") { say(s, `Đỉnh A cao quá, không ai trèo lên đo được`, p.x, p.y - 20); return false; }
      if (hit.kind === "sun" && !isSolved(s)) { say(s, "Mặt Trời chờ em đo xong. Tìm ra chiều cao rồi sẽ kéo được.", p.x + 60, p.y + 40); return false; }
      if (hit.kind === "piece" && s.pick < 0) { say(s, "Đoán số lượng trước đã nhé"); return false; }
      if (hit.kind === "tape" && s.pick >= 0 && !isSolved(s) && !hit.from) return false;
      s._drag = { ...hit, x: p.x, y: p.y, x0: p.x, y0: p.y, was: { ...s, _drag: undefined } };
      s._tape = undefined;
      cursor("grabbing");
      return true;
    },
    move(p, s, api, view) { if (s._drag) drag(s, geo(view), p); },
    up(p, s, api, view) { cursor(""); if (s._drag) { s._drag.x = p.x; s._drag.y = p.y; drop(s, api, geo(view)); } },
    hover(p, s, api, view) {
      const g = geo(view);
      const b = buttons(s, g).find(q => q.kind !== "chip" && inBox(q, p, 3));
      s._hot = b ? (b.kind === "tab" ? `tab${b.job}` : b.kind + (b.i ?? "")) : "";
      cursor(b && !b.locked ? "pointer" : !b && s._clock != null && grab(s, g, p) ? "grab" : "");
    },
  },
});
function cursor(value) { const cv = document.querySelector("canvas"); if (cv && cv.style.cursor !== value) cv.style.cursor = value; }
