import { mount, clamp } from "../../kit/v1/kit.js";
import {
  JOBS, JOB_NAMES, JOB_GRADE, GAME, SKIES, LIGHTS, STEP, BASE,
  initialState, sanitize, analyze, evaluate, monotonic, common, num, val, eq, pt, formula, vertexForm, roundOf, target, targetText, mainFn, beam, refFn, ghost, options, optionText,
  isRight, heightOk, allPlaced, canPlace, isGiven, heights, place, check, canGuess, answer, fly, putLantern, again, canSteer, knobs, knobValue, setKnob, tilt, setVertex, bend,
  ringGaps, settle, starList, newStars, setKind, startRound, next, wonCount, jobDone, allDone, book, words, tone,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#160f33", WHITE = "#ffffff", SOFT = "#cfc6f2", MINT = "#7df0b9", CORAL = "#ff9e8c", GOLD = "#ffd66b", AQUA = "#74ecff", PINK = "#ffa0d6";
const LIGHT = { gold: [GOLD, "Vàng"], aqua: [AQUA, "Xanh ngọc"], pink: [PINK, "Hồng sen"], rainbow: [GOLD, "Bảy sắc"] };
const SKY = {
  dusk: { name: "Hoàng hôn", sky: ["#1b1446", "#3f2470", "#7d3585", "#cf5a7f", "#ffb27c"], far: ["#8d4a83", "#5f3473", "#382358"], sea: ["#d8707f", "#6a3578", "#1c1440"], glow: "255,190,120", bank: "#120b2b" },
  night: { name: "Đêm có trăng", sky: ["#070d2b", "#0e1c4a", "#1b3268", "#2e5080", "#4f7fa0"], far: ["#2f5078", "#1e3761", "#122347"], sea: ["#3d668b", "#173057", "#091230"], glow: "210,230,255", bank: "#060a20" },
  dawn: { name: "Rạng đông", sky: ["#10264a", "#1f4a72", "#3d7a93", "#d59a86", "#ffd29a"], far: ["#5c7f92", "#37596f", "#1f3c54"], sea: ["#dba287", "#3f7288", "#122c48"], glow: "255,225,170", bank: "#0a1a2c" },
};
const TAB = { points: ["Xếp điểm", "Điểm"], rings: ["a và b", "a, b"], narrow: ["y = ax²", "ax²"], vertex: ["Đỉnh", "Đỉnh"], read: ["Đọc hình", "Đọc"], meet: ["Gặp nhau", "Gặp"], free: ["Tự do", "Tự do"] };
const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

// ---------- drawing basics ----------
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const oval = (c, x, y, a, b = a, rot = 0) => { c.beginPath(); c.ellipse(x, y, a, b, rot, 0, TAU); c.fill(); };
const line = (c, pts, color, width, dash = []) => { c.save(); c.strokeStyle = color; c.lineWidth = width; c.lineCap = "round"; c.lineJoin = "round"; c.setLineDash(dash); c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); c.restore(); };
const grad = (c, y0, y1, cols) => { const g = c.createLinearGradient(0, y0, 0, y1); cols.forEach((k, i) => g.addColorStop(i / (cols.length - 1), k)); return g; };
const glow = (c, x, y, r, rgb, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(",");
const setFont = (c, size, bold) => { c.font = `${bold ? "700 " : "500 "}${size}px ${FONT}`; };
const widthOf = (c, text, size, bold) => { setFont(c, size, bold); return c.measureText(text).width; };
function T(c, text, x, y, { size = 13, color = WHITE, align = "left", bold = false, halo } = {}) {
  setFont(c, size, bold);
  c.textAlign = align; c.textBaseline = "middle";
  if (halo) { c.strokeStyle = halo; c.lineWidth = Math.max(3, size * 0.3); c.lineJoin = "round"; c.strokeText(text, x, y); }
  c.fillStyle = color; c.fillText(text, x, y);
}
/** Formulas, points and "2 ô" stay on one line. */
const glue = text => text.replace(/ ([=≈·+−<>:]) /g, "\u00a0$1\u00a0").replace(/; /g, ";\u00a0").replace(/(\d) (ô|điểm|sao)(?![\p{L}])/gu, "$1\u00a0$2");
const wraps = new Map();
function wrap(c, text, size, bold, w) {
  const key = `${text}|${size}|${bold}|${Math.round(w)}`;
  if (wraps.has(key)) return wraps.get(key);
  const out = [];
  let row = "";
  for (const word of glue(text).split(" ")) {
    const more = row ? `${row} ${word}` : word;
    if (row && widthOf(c, more, size, bold) > w) { out.push(row); row = word; } else row = more;
  }
  out.push(row);
  if (wraps.size > 300) wraps.clear();
  wraps.set(key, out);
  return out;
}
const layers = new Map();
/** Heavy static drawing goes to an offscreen canvas once per size. */
function layer(c, key, g, paint) {
  const dpr = window.devicePixelRatio || 1;
  const id = `${key}|${g.w}|${g.h}|${dpr}`;
  let cv = layers.get(id);
  if (!cv) {
    if (layers.size > 6) layers.clear();
    cv = document.createElement("canvas");
    cv.width = Math.round(g.w * dpr); cv.height = Math.round(g.h * dpr);
    const k = cv.getContext("2d");
    k.scale(dpr, dpr);
    paint(k);
    layers.set(id, cv);
  }
  c.drawImage(cv, 0, 0, g.w, g.h);
}

// ---------- the bay ----------
function humps(c, y, w, seed, high, wide, fill) { // limestone islands standing in the sea
  c.fillStyle = fill; c.beginPath(); c.moveTo(-10, y + 2);
  const tops = [];
  for (let x = -wide, i = 0; x < w + wide; i++) { const s = wide * (0.55 + rnd(seed, i) * 0.75); tops.push([x + s / 2, s / 2, high * (rnd(seed, i + 40) ** 1.6 * 0.85 + 0.12)]); x += s * (0.62 + rnd(seed, i + 80) * 0.75); }
  for (let x = -10; x <= w + 10; x += 3) {
    let v = 0;
    for (const [m, s, h] of tops) { const u = Math.abs(x - m) / s; if (u < 1.2) v = Math.max(v, h * Math.max(0, 1 - u ** 4) ** 0.6 * (1 + 0.035 * Math.sin(x * 0.17 + m) + 0.018 * Math.sin(x * 0.43))); }
    c.lineTo(x, y - v);
  }
  c.lineTo(w + 10, y + 2); c.fill();
}
function bay(c, g, key) {
  const k = SKY[key], { w, h, hz } = g, u = g.small ? 0.5 : 1;
  c.fillStyle = grad(c, 0, hz, k.sky); c.fillRect(0, 0, w, hz + 1);
  for (let i = 0; i < (g.small ? 60 : 130); i++) { c.fillStyle = `rgba(255,255,255,${0.15 + rnd(i, 3) * 0.6})`; oval(c, rnd(i, 1) * w, rnd(i, 2) ** 1.4 * hz * 0.8, (0.5 + rnd(i, 4) * 0.9) * (g.small ? 0.8 : 1)); }
  const sx = w * (key === "night" ? 0.8 : 0.63), sy = key === "night" ? g.y0 + (hz - g.y0) * 0.2 : hz - 50 * u;
  glow(c, sx, sy, w * 0.42, k.glow, 0.55); glow(c, sx, sy, 90 * u, k.glow, 0.7);
  c.fillStyle = key === "night" ? "#f3f7ff" : "#fff0c9"; oval(c, sx, sy, 34 * u);
  if (key === "night") { c.fillStyle = "rgba(160,180,215,.45)"; oval(c, sx - 9 * u, sy - 6 * u, 7 * u); oval(c, sx + 10 * u, sy + 8 * u, 5 * u); oval(c, sx + 7 * u, sy - 12 * u, 3.5 * u); }
  for (let i = 0; i < 9; i++) { // long thin clouds
    const y = hz * (0.42 + rnd(i, 7) * 0.5), x = rnd(i, 8) * w, a = (60 + rnd(i, 9) * 150) * u;
    c.fillStyle = `rgba(${i % 2 ? k.glow : "255,255,255"},${0.05 + rnd(i, 10) * 0.09})`; oval(c, x, y, a, 5 * u); oval(c, x + a * 0.4, y + 5 * u, a * 0.7, 4 * u);
  }
  humps(c, hz, w, 3, 120 * u, 170 * u, k.far[0]); humps(c, hz, w, 11, 84 * u, 130 * u, k.far[1]); humps(c, hz, w, 23, 46 * u, 100 * u, k.far[2]);
  c.fillStyle = grad(c, hz, h, k.sea); c.fillRect(0, hz, w, h - hz);
  c.fillStyle = `rgba(${k.glow},.22)`; for (let i = 0; i < 26; i++) { const y = hz + 2 + i * 6 * u, a = (30 + 46 * rnd(i, 5)) * u; oval(c, sx + (rnd(i, 6) - 0.5) * 26 * u, y, a, 1.6 * u); }
  c.fillStyle = "rgba(255,255,255,.10)"; for (let i = 0; i < 70; i++) oval(c, rnd(i, 21) * w, hz + 4 + rnd(i, 22) * (h - hz), (8 + rnd(i, 23) * 26) * u, 0.9);
}
function sampan(c, x, y, k, clock, i) {
  c.save(); c.translate(x, y + Math.sin(clock * 1.3 + i * 2) * 1.6 * k); c.rotate(Math.sin(clock * 0.9 + i) * 0.03); c.scale(k, k);
  c.fillStyle = "#1b0f2e"; c.beginPath(); c.moveTo(-34, -4); c.quadraticCurveTo(0, 9, 36, -6); c.lineTo(28, 7); c.quadraticCurveTo(0, 12, -26, 7); c.fill();
  c.beginPath(); c.moveTo(-15, 1); c.quadraticCurveTo(-15, -15, 1, -15); c.quadraticCurveTo(15, -15, 15, 1); c.fill();
  c.fillStyle = "rgba(255,196,96,.9)"; rr(c, -8, -9, 16, 8, 3); c.fill();
  c.restore();
  glow(c, x, y - 4 * k, 34 * k, "255,190,90", 0.4);
}
function crowd(c, s, g) {
  const k = g.small ? 0.52 : 1, base = g.h, top = g.rowY - (g.small ? 3 : 8);
  const n = Math.ceil(g.w / (24 * k)), joy = s._joy > 0 ? 1 : 0;
  c.fillStyle = SKY[s.sky].bank;
  c.beginPath(); c.moveTo(0, base); for (let i = 0; i <= 12; i++) c.lineTo((i / 12) * g.w, top + 24 * k + Math.sin(i * 1.7) * 4 * k); c.lineTo(g.w, base); c.fill();
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5 + (rnd(i, 31) - 0.5) * 0.5) * 24 * k, tall = rnd(i, 32) * 9 * k, hop = joy * Math.abs(Math.sin(s._clock * 9 + i * 1.3)) * 7 * k;
    const y = top + 13 * k - tall - hop;
    c.fillStyle = SKY[s.sky].bank; oval(c, x, y, 6.6 * k, 7.4 * k); rr(c, x - 9 * k, y + 6 * k, 18 * k, 50 * k, 8 * k); c.fill();
    if (joy || i % 5 === 2) {
      const a = joy ? Math.sin(s._clock * 9 + i) * 4 * k : 0;
      line(c, [[x - 7 * k, y + 11 * k], [x - 12 * k + a, y - 9 * k]], SKY[s.sky].bank, 4 * k); if (joy) line(c, [[x + 7 * k, y + 11 * k], [x + 12 * k + a, y - 9 * k]], SKY[s.sky].bank, 4 * k);
      if (i % 5 === 2) { c.fillStyle = "#dff4ff"; rr(c, x - 15 * k + a, y - 14 * k, 6 * k, 9 * k, 1.5 * k); c.fill(); glow(c, x - 12 * k + a, y - 10 * k, 13 * k, "200,235,255", 0.5); }
    }
  }
}

// ---------- drones, rings, lantern ----------
function drone(c, x, y, r, color, { clock = 0, i = 0, dim = false, bright = 1 } = {}) {
  if (!dim) glow(c, x, y + r * 0.2, r * 3, rgb(color), 0.55 * bright);
  c.save(); c.translate(x, y); c.scale(r / 10, r / 10);
  c.strokeStyle = "#d8d3ee"; c.lineWidth = 2; c.lineCap = "round"; c.beginPath(); c.moveTo(-11, -4); c.lineTo(-4, 0); c.moveTo(11, -4); c.lineTo(4, 0); c.stroke();
  const f = dim ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(clock * 31 + i));
  c.fillStyle = dim ? "rgba(230,230,250,.8)" : "rgba(235,240,255,.6)"; oval(c, -11, -6, 7 * f, 1.5); oval(c, 11, -6, 7 * f, 1.5);
  c.fillStyle = "#4a3f78"; c.fillRect(-12, -6, 2, 3); c.fillRect(10, -6, 2, 3);
  c.fillStyle = grad(c, -5, 6, ["#ffffff", "#b9b0de"]); rr(c, -7, -5, 14, 10, 5); c.fill();
  c.fillStyle = dim ? "#6a5f97" : color; oval(c, 0, 1, 3.6); if (!dim) { c.fillStyle = "#fff"; oval(c, 0, 1, 1.6); }
  c.restore();
}
/** Bíp, the lead drone: a visor with two light eyes. */
function bip(c, x, y, k, clock, mood) {
  const bob = Math.sin(clock * 2.2) * 2 * k;
  c.save(); c.translate(x, y + bob); c.scale(k, k); c.rotate(mood === "right" ? Math.sin(clock * 8) * 0.1 : 0);
  const f = 0.5 + 0.5 * Math.abs(Math.sin(clock * 30));
  c.strokeStyle = "#cfc7ee"; c.lineWidth = 5; c.lineCap = "round"; c.beginPath(); c.moveTo(-34, -18); c.lineTo(-20, -6); c.moveTo(34, -18); c.lineTo(20, -6); c.stroke();
  c.fillStyle = "#574a8c"; rr(c, -37, -25, 6, 9, 2); c.fill(); rr(c, 31, -25, 6, 9, 2); c.fill();
  c.fillStyle = "rgba(235,240,255,.65)"; oval(c, -34, -26, 17 * f + 3, 2.8); oval(c, 34, -26, 17 * f + 3, 2.8);
  c.fillStyle = grad(c, -20, 24, ["#ffffff", "#c9c0ec"]); rr(c, -27, -19, 54, 42, 19); c.fill();
  c.fillStyle = "#ff8fbd"; oval(c, -21, 14, 3.4); oval(c, 21, 14, 3.4);
  c.fillStyle = "#1a1240"; rr(c, -20, -12, 40, 25, 11); c.fill();
  c.strokeStyle = c.fillStyle = mood === "right" ? MINT : mood === "wrong" ? CORAL : AQUA; c.lineWidth = 3;
  const blink = clock % 4.2 > 4.05;
  for (const e of [-9, 9]) {
    c.beginPath();
    if (mood === "right") { c.arc(e, 1, 4.6, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    else if (blink) { c.moveTo(e - 4, -1); c.lineTo(e + 4, -1); c.stroke(); }
    else { c.ellipse(e, -1, 3.6, 4.8, 0, 0, TAU); c.fill(); }
  }
  c.lineWidth = 2.4; c.beginPath(); if (mood === "wrong") c.arc(0, 10, 3, Math.PI * 1.15, Math.PI * 1.85); else c.arc(0, 4, 4, Math.PI * 0.2, Math.PI * 0.8); c.stroke();
  c.restore();
}
function hoop(c, x, y, r, front, hit, clock, color) {
  const [a, b] = [r * 0.62, r];
  c.save(); c.lineCap = "round";
  const [from, to] = front ? [-Math.PI / 2, Math.PI / 2] : [Math.PI / 2, Math.PI * 1.5];
  if (!front) glow(c, x, y, r * 1.9, rgb(hit ? MINT : color), hit ? 0.55 : 0.32);
  c.strokeStyle = "#2a1a55"; c.lineWidth = r * 0.34; c.beginPath(); c.ellipse(x, y, a, b, 0, from, to); c.stroke();
  c.strokeStyle = hit ? MINT : color; c.lineWidth = r * 0.17; c.stroke();
  for (let i = 0; i < 6; i++) { const t = from + ((i + 0.5) / 6) * Math.PI; c.fillStyle = `rgba(255,255,255,${0.55 + 0.45 * Math.sin(clock * 5 + i * 1.7 + (front ? 0 : 3))})`; oval(c, x + a * Math.cos(t), y + b * Math.sin(t), r * 0.09); }
  c.restore();
}
function lantern(c, x, y, r, lit, clock, on) { // silk lantern; (x; y) is the middle of its belly
  glow(c, x, y, r * (lit ? 4 : 2.6), "255,150,80", lit ? 0.75 : 0.45);
  c.save(); c.translate(x, y); c.rotate(Math.sin(clock * 1.7) * 0.04); c.scale((r / 20) * (on ? 1.1 : 1), (r / 20) * (on ? 1.1 : 1));
  c.strokeStyle = "#5b2a16"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -20); c.lineTo(0, -29); c.stroke();
  c.fillStyle = grad(c, -18, 18, lit ? ["#ffe9a8", "#ff9d4d", "#ffd27a"] : ["#ff8f62", "#d8372f", "#a51f35"]);
  c.beginPath(); c.moveTo(-8, -17); c.bezierCurveTo(-30, -11, -30, 11, -8, 17); c.lineTo(8, 17); c.bezierCurveTo(30, 11, 30, -11, 8, -17); c.closePath(); c.fill();
  c.strokeStyle = "rgba(255,230,170,.65)"; c.lineWidth = 1.3; for (const q of [-13, -5, 5, 13]) { c.beginPath(); c.moveTo(q * 0.55, -17); c.quadraticCurveTo(q * 1.75, 0, q * 0.55, 17); c.stroke(); }
  c.fillStyle = "#ffce5e"; rr(c, -9, -21, 18, 5, 2); c.fill(); rr(c, -9, 16, 18, 5, 2); c.fill();
  c.strokeStyle = "#ffce5e"; c.lineWidth = 1.5; for (const q of [-3, 0, 3]) { c.beginPath(); c.moveTo(q * 0.6, 21); c.lineTo(q + Math.sin(clock * 2 + q) * 1.5, 34); c.stroke(); }
  c.fillStyle = "#fff"; oval(c, 0, 0, 2.6); // the exact point
  c.restore();
}
function star(c, x, y, r, hit, clock) {
  glow(c, x, y, r * 2.6, hit ? "125,240,185" : "255,240,170", hit ? 0.8 : 0.45);
  c.save(); c.translate(x, y); c.rotate(Math.sin(clock * 1.4 + x) * 0.12); c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.46 : r; c.lineTo(q * Math.cos(a), q * Math.sin(a)); }
  c.closePath(); c.fillStyle = hit ? MINT : "#3a2a6b"; c.fill(); c.strokeStyle = hit ? "#fff" : GOLD; c.lineWidth = 2; c.lineJoin = "round"; c.stroke();
  if (hit) { c.strokeStyle = INK; c.lineWidth = r * 0.2; c.beginPath(); c.moveTo(-r * 0.32, 0.5); c.lineTo(-r * 0.06, r * 0.28); c.lineTo(r * 0.36, -r * 0.24); c.stroke(); }
  c.restore();
}
/** The round grip of something that can be dragged; the arrows tell which way. */
function grip(c, x, y, r, dirs, on, clock) {
  c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 2; c.globalAlpha = 0.35 + 0.3 * Math.sin(clock * 3.6); c.beginPath(); c.arc(x, y, r + 5 + 1.6 * Math.sin(clock * 3.6), 0, TAU); c.stroke(); c.globalAlpha = 1;
  glow(c, x, y, r * 2.2, "255,255,255", on ? 0.75 : 0.4);
  c.fillStyle = on ? "#ffe9b0" : "#fff"; oval(c, x, y, on ? r * 1.12 : r); c.strokeStyle = INK; c.lineWidth = 2.2; c.beginPath(); c.arc(x, y, on ? r * 1.12 : r, 0, TAU); c.stroke();
  c.fillStyle = INK;
  if (dirs === "turn") { c.lineWidth = r * 0.2; c.beginPath(); c.arc(x, y + r * 0.28, r * 0.55, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); for (const q of [-1, 1]) { const px = x + q * r * 0.54, py = y + r * 0.2; c.beginPath(); c.moveTo(px - r * 0.26, py - r * 0.12); c.lineTo(px + r * 0.26, py - r * 0.12); c.lineTo(px + q * r * 0.06, py + r * 0.36); c.fill(); } return; }
  for (const a of dirs === "all" ? [0, 1, 2, 3] : [1, 3]) { const t = (a * Math.PI) / 2, [dx, dy] = [Math.cos(t), Math.sin(t)]; c.beginPath(); c.moveTo(x + dx * r * 0.78, y + dy * r * 0.78); c.lineTo(x + dx * r * 0.3 - dy * r * 0.36, y + dy * r * 0.3 + dx * r * 0.36); c.lineTo(x + dx * r * 0.3 + dy * r * 0.36, y + dy * r * 0.3 - dx * r * 0.36); c.fill(); }
}

// ---------- layout ----------
function geo(view, s) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const head = small ? 29 : 52, foot = small ? 12 : 20;
  const cardY = head + (small ? 3 : 8), cardH = small ? 82 : 116;
  const rowH = small ? 33 : 48, rowY = h - foot - rowH - (small ? 3 : 7);
  const y0 = cardY + cardH + (small ? 2 : 6), y1 = rowY - (small ? 3 : 8);
  const [lo, hi] = roundOf(s).view;
  const U = Math.min((y1 - y0) / (hi - lo), w / 11.6);
  const oy = y0 + hi * U + ((y1 - y0) - (hi - lo) * U) / 2, ox = w / 2;
  const free = { small, w, h, head, foot, cardY, cardH, rowH, rowY, y0, y1, U, ox, oy };
  return { ...free, hz: y1 - (small ? 30 : 70), deck: y1 - (small ? 9 : 20), X: x => ox + x * U, Y: y => oy - y * U, ix: px => (px - ox) / U, iy: py => (oy - py) / U, xMax: w / 2 / U, r: small ? 12 : 16 };
}
const seen = (g, x, y, m = 0.15) => Math.abs(x) <= g.xMax - m && g.Y(y) >= g.y0 + 4 && g.Y(y) <= g.y1 - 4;

/** Everything that can be dragged now, in pixels. */
function handles(s, g) {
  const r = roundOf(s), out = [];
  if (s._test > 0) return out;
  if (r.type === "plot") { if (canPlace(s)) r.cols.forEach((x, i) => { if (!isGiven(s, i)) out.push({ id: "drone", i, x: g.X(x), y: s.ys[i] === null ? g.deck - (g.small ? 8 : 13) : g.Y(s.ys[i]) }); }); return out; }
  if (r.type === "vertex" && !s.flown) return [{ id: "lantern", x: g.X(s.px), y: g.Y(s.py) }];
  if (!canSteer(s)) return out;
  const add = (id, x, y, name, dirs) => seen(g, x, y, 0) && out.push({ id, wx: x, wy: y, x: g.X(x), y: g.Y(y), name, dirs });
  const fn = mainFn(s);
  if (s.job === "narrow") add("a1", 1, s.a, pt(1, s.a), "ud");
  else if (s.job === "vertex" || (s.job === "free" && fn.kind === "quadratic")) {
    const v = analyze(fn).vertex;
    if (v) add("vertex", v.x, v.y, "", "all");
    if (s.job === "free") {
      const far = (x, y) => out.every(o => Math.hypot(o.x - g.X(x), o.y - g.Y(y)) > g.r * 2.5);
      if (v) { const x = v.x + (far(v.x + 1, v.y + fn.a) ? 1 : 2), y = evaluate(fn, x); if (far(x, y)) add("bend", x, y, "a", "ud"); }
      if (far(0, fn.c)) add("c", 0, fn.c, "", "ud");
    }
  } else {
    const keys = knobs(s).map(k => k.key);
    if (keys.includes("b")) add("b", 0, s.b, `B(0; ${num(s.b)})`, "ud");
    if (keys.includes("a")) {
      const R = Math.min(3, g.xMax - 0.8) / Math.hypot(1, s.a);
      const side = s._drag?.id === "tilt" ? s._drag.side : seen(g, R, s.b + s.a * R, 0.2) ? 1 : -1;
      add("tilt", side * R, s.b + side * s.a * R, "T", "turn");
    }
  }
  return out;
}

/** What can be pressed now; the same list makes the buttons in the scene and in the panel. */
function actions(s) {
  const r = roundOf(s), out = [];
  const last = s.job === "meet" && s.round === 1;
  const go = { id: "next", text: last ? "Bay tự do ▸" : "Bài tiếp ▸", main: true, run: api => nextRound(s, api) };
  if (r.type === "free") {
    out.push({ id: "kindL", text: "Bậc nhất", on: s.kind === "linear", run: api => pickKind(s, api, "linear") }, { id: "kindQ", text: "Bậc hai", on: s.kind === "quadratic", run: api => pickKind(s, api, "quadratic") });
    out.push({ id: "stars", text: s.stars ? "Treo sao mới" : "Treo sao để lái qua", main: true, run: api => hang(s, api) });
    return out;
  }
  if (s._test > 0) return out; // the drones are still flying: nothing may hint at the result
  if (r.type === "plot" && canPlace(s)) return [{ id: "check", text: allPlaced(s) ? "Kiểm tra" : `Còn ${s.ys.filter(y => y === null).length} drone trên xà lan`, main: allPlaced(s), off: !allPlaced(s) || (s.checked && !s._moved), run: api => runCheck(s, api) }];
  if (r.type === "vertex") {
    if (!s.flown) { const idle = !s.px && !s.py; return [{ id: "fly", text: idle ? "Kéo lồng đèn trước đã" : "Bay!", main: !idle, off: idle, run: api => takeOff(s, api) }]; }
    if (!s.solved) return [{ id: "again", text: "Thử lệnh khác", main: true, run: api => retry(s, api) }, { id: "skip", text: "Bài tiếp ▸", run: api => nextRound(s, api) }];
    return [go];
  }
  if (canGuess(s) || (s.pick >= 0 && !isRight(s) && r.type !== "plot" && r.type !== "steer")) options(s).forEach((o, i) => out.push({ id: `o${i}`, text: optionText(o), bad: i === s.pick && !o.ok, off: i === s.pick, run: api => choose(s, api, i) }));
  else if (r.type === "steer" && !s.solved) out.push({ id: "skip", text: "Bỏ qua, bài tiếp ▸", run: api => nextRound(s, api) });
  else {
    if (r.type === "plot" && !s.solved) out.push({ id: "redo", text: "Làm lại bài này", run: api => begin(s, api, s.job, s.round) });
    out.push(go);
  }
  return out;
}
function buttons(s, g) {
  const out = [], n = JOBS.length, gap = g.small ? 2 : 6;
  const tw = (g.w - (g.small ? 6 : 24) - gap * (n - 1)) / n;
  JOBS.forEach((job, i) => out.push({ id: `tab-${job}`, tab: job, x: (g.small ? 3 : 12) + i * (tw + gap), y: g.small ? 3 : 6, w: tw, h: g.head - (g.small ? 6 : 12), run: api => { begin(s, api, job, 0); api.emit("param", { key: "job", value: job }, "param"); } }));
  const list = actions(s), sp = g.small ? 5 : 12;
  const w = Math.min(g.small ? 168 : 250, (g.w - (g.small ? 10 : 36) - sp * (list.length - 1)) / list.length);
  list.forEach((b, i) => out.push({ ...b, x: g.w / 2 - (w * list.length + sp * (list.length - 1)) / 2 + i * (w + sp), y: g.rowY, w, h: g.rowH }));
  return out;
}
const inBox = (b, p, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
const face = s => (s._test > 0 ? "" : tone(s));

// ---------- what the learner does ----------
// A state that arrives from the host shows its end position at once and reports nothing.
function wake(s) {
  if (s._clock != null) return;
  s._clock = 0; s._test = 0; s._joy = 0; s._show = 1; s._moved = false;
  book(s);
}
/** The host saves the state after an event, so a round that opens has to say so. */
function opened(s, api) { api.emit("round-opened", { mission: JOBS.indexOf(s.job) + 1, round: s.round + 1 }, "action"); api.sync(); }
function begin(s, api, job, round) {
  startRound(s, job, round);
  for (const k of ["_v", "_drag", "_sparks", "_key"]) s[k] = undefined;
  s._test = 0; s._show = 1; s._moved = false; s._joy = 0;
  opened(s, api);
}
const nextRound = (s, api) => { next(s); begin(s, api, s.job, s.round); };
/** Report what was just reached, each goal once. */
function goals(s, api) {
  const mission = JOBS.indexOf(s.job) + 1, was = allDone(s), got = book(s);
  if (got.round) { api.emit("round-solved", { mission, round: s.round + 1, misses: s.tries }, "goal"); s._joy = 2.4; s._sparks = { t: -Math.max(0, s._test ?? 0), big: got.job }; }
  if (got.job) api.emit("mission-done", { mission }, "goal");
  if (!was && allDone(s)) api.emit("show-complete", {}, "goal");
}
function choose(s, api, i) {
  const first = s.pick < 0;
  if (s._test > 0 || !answer(s, i)) return;
  const ok = isRight(s), r = roundOf(s);
  s._test = r.type === "plot" ? 2.6 : r.type === "steer" ? 1.1 : 0.9;
  s._show = 0;
  api.emit("guessed", { mission: JOBS.indexOf(s.job) + 1, round: s.round + 1, choice: i + 1, correct: ok ? 1 : 0 }, "result");
  if (ok && first) api.emit("prediction-correct", { mission: JOBS.indexOf(s.job) + 1, round: s.round + 1 }, "goal");
  goals(s, api);
  api.sync();
}
function runCheck(s, api) {
  const q = check(s);
  if (!q) return;
  s._moved = false;
  api.emit("points-checked", { right: q.right, total: q.total }, "result");
  api.sync();
}
function takeOff(s, api) {
  const q = fly(s);
  if (!q) return;
  s._test = 2; s._show = 0; s._v = [1, 0, 0]; s._from = 2;
  api.emit("flown", { vertexX: q.h, vertexY: q.k, lanternX: s.px, lanternY: s.py, correct: q.ok ? 1 : 0 }, "result");
  if (q.ok && !s.tries) api.emit("prediction-correct", { mission: 4, round: s.round + 1 }, "goal");
  goals(s, api);
  api.sync();
}
function retry(s, api) { if (again(s)) { s._v = undefined; s._test = 0; opened(s, api); } }
function pickKind(s, api, kind) { if (s.kind === kind) return; setKind(s, kind); s._v = undefined; api.emit("param", { key: "kind", value: kind }, "param"); report(s, api); api.sync(); }
function hang(s, api) { if (newStars(s)) { s._sparks = undefined; api.emit("stars-hung", { count: starList(s).length }, "action"); api.sync(); } }
/** Roots, vertex and Δ of the free graph. Keys that do not exist for this graph are left out. */
function report(s, api) {
  const r = analyze(mainFn(s));
  const data = { rootCount: r.roots.length, allReal: r.allReal ? 1 : 0 };
  r.roots.forEach((x, i) => (data[`root${i + 1}`] = x));
  if (r.vertex) Object.assign(data, { vertexX: r.vertex.x, vertexY: r.vertex.y, delta: r.delta });
  api.emit("graph-analyzed", data, "result");
}
/** An adjustment is finished, by hand or from the panel. */
function settled(s, api) {
  const had = s.starsDone;
  settle(s);
  goals(s, api);
  if (s.job === "free") {
    report(s, api);
    if (!had && s.starsDone) { api.emit("stars-collected", { count: starList(s).length }, "goal"); s._joy = 2.4; s._sparks = { t: 0, big: true }; }
  }
}

function grab(s, g, p) {
  let best = null, reach = g.small ? 27 : 32;
  for (const h of handles(s, g)) { const d = Math.hypot(p.x - h.x, p.y - h.y); if (d < reach) { reach = d; best = h; } }
  if (best || s._test > 0 || !canSteer(s) || p.y < g.y0 || p.y > g.y1) return best;
  // the line or the parabola y = ax² can also be pulled anywhere along its length
  const fn = mainFn(s), x = g.ix(p.x), y = evaluate(s.job === "meet" ? beam(s) : fn, x);
  const slope = s.job === "narrow" ? 2 * fn.a * x : s.a;
  if (Math.abs(g.Y(y) - p.y) / Math.hypot(1, slope) > (g.small ? 13 : 15)) return null;
  if (s.job === "narrow") return Math.abs(x) > 0.6 ? { id: "a1", at: x, x: p.x, y: p.y } : null;
  if (s.job === "rings" || s.job === "meet" || (s.job === "free" && s.kind === "linear")) return knobs(s).some(k => k.key === "a") && Math.abs(x) > 0.6 ? { id: "tilt", x: p.x, y: p.y } : { id: "b", at: x, x: p.x, y: p.y };
  return null;
}
const coefs = s => [s.a, s.b, s.c].join();
function drag(s, g, p) {
  const d = s._drag, x = g.ix(p.x + d.dx), y = g.iy(p.y + d.dy);
  if (d.id === "drone") { d.x = p.x; d.y = p.y; if (Math.hypot(p.x - d.x0, p.y - d.y0) > 5 || s.ys[d.i] !== null) { d.lift = true; if (place(s, d.i, y)) s._moved = true; } }
  else if (d.id === "lantern") putLantern(s, x, y);
  else if (d.id === "b") setKnob(s, "b", y - (d.at ? s.a * d.at : 0));
  else if (d.id === "c") setKnob(s, "c", Math.round(y * 2) / 2);
  else if (d.id === "a1") setKnob(s, "a", y / (d.at ?? 1) ** 2);
  else if (d.id === "tilt") { const q = d.side * Math.max(0.3, d.side * x); tilt(s, q, y); }
  else if (d.id === "vertex") setVertex(s, x, y);
  else if (d.id === "bend") { const v = analyze(s).vertex; bend(s, v ? (y - d.vy) / d.vd ** 2 : 0); }
}
function drop(s, api) {
  const d = s._drag;
  s._drag = undefined;
  if (d.id === "drone") { if (s.ys[d.i] !== d.was) api.emit("plotted", { x: roundOf(s).cols[d.i], y: s.ys[d.i] }, "action"); return; }
  if (d.id === "lantern") { if (`${s.px},${s.py}` !== d.was) api.emit("lantern-placed", { x: s.px, y: s.py }, "action"); return; }
  if (coefs(s) === d.was) return;
  api.emit("steered", { a: s.a, b: s.b, c: s.c }, "action");
  settled(s, api);
}

// ---------- time ----------
const wantV = s => { const f = mainFn(s); return f && (f.kind === "linear" ? [0, f.a, f.b] : [f.a, f.b, f.c]); };
function step(s, dt) {
  wake(s);
  s._clock += dt;
  if (s._test > 0) { s._test = Math.max(0, s._test - dt); if (!s._test) s._settle = true; }
  s._show = Math.min(1, s._show + dt / (roundOf(s).type === "plot" ? 2.4 : 0.8));
  s._joy = Math.max(0, s._joy - dt);
  if (s._sparks) { s._sparks.t += dt; if (s._sparks.t > 3) s._sparks = undefined; }
  // the coefficients glide, so what is drawn on the way is still the graph of a function
  const v = wantV(s);
  if (!v) s._v = undefined;
  else {
    s._v ??= [...v];
    const wait = roundOf(s).type === "vertex" && s._test > 0;
    const rate = wait ? (s._test > 1.7 ? 0 : 3.2) : s._drag ? 24 : s._test > 0 ? 3.6 : 13;
    for (let i = 0; i < 3; i++) { s._v[i] += (v[i] - s._v[i]) * (1 - Math.exp(-rate * dt)); if (Math.abs(v[i] - s._v[i]) < 1e-3) s._v[i] = v[i]; }
  }
  const b = beam(s);
  if (!b) s._b = undefined; else { s._b ??= [...[b.a, b.b]]; s._b[0] = b.a; s._b[1] += (b.b - s._b[1]) * (1 - Math.exp(-20 * dt)); }
  if (roundOf(s).type === "plot") {
    s._ys ??= [];
    s.ys.forEach((y, i) => { const to = y ?? -99; s._ys[i] = s._ys[i] === undefined || s._key !== s.round ? to : to < -50 || s._ys[i] < -50 ? to : s._ys[i] + (to - s._ys[i]) * (1 - Math.exp(-18 * dt)); });
    s._key = s.round;
  }
}
/** A timer ran out: the card and the buttons must follow. */
function tick(s, dt, api) { step(s, dt); if (s._settle) { s._settle = false; api.sync(); } }

// ---------- labels that keep out of each other's way ----------
function placer(g, curves) {
  const boxes = [], pts = [];
  for (const c of curves) for (let i = 0; i < c.length; i += 2) if (c[i][1] > g.y0 - 20 && c[i][1] < g.y1 + 20) pts.push(c[i]);
  const cost = (x, y, w, h) => {
    let v = 0;
    if (x < 2 || x + w > g.w - 2 || y < g.y0 || y + h > g.y1) v += 4000;
    for (const b of boxes) { const ox = Math.min(x + w, b[0] + b[2]) - Math.max(x, b[0]), oy = Math.min(y + h, b[1] + b[3]) - Math.max(y, b[1]); if (ox > 0 && oy > 0) v += 400 + ox * oy * 4; }
    for (const p of pts) if (p[0] > x - 2 && p[0] < x + w + 2 && p[1] > y - 1 && p[1] < y + h + 1) v += 5;
    return v;
  };
  return {
    block(x, y, w, h) { boxes.push([x, y, w, h]); },
    dot(x, y, r) { boxes.push([x - r, y - r, r * 2, r * 2]); },
    clear: (x, y, w, h) => boxes.every(b => x + w <= b[0] || x >= b[0] + b[2] || y + h <= b[1] || y >= b[1] + b[3]),
    /** Best of several middles; null when every one of them would cover something. */
    put(c, text, size, spots) {
      const w = widthOf(c, text, size, true) + size * 0.7, h = size * 1.34;
      let best = null;
      spots.forEach(([x, y, more = 0], i) => { const v = cost(x - w / 2, y - h / 2, w, h) + i * 6 + more; if (!best || v < best.v) best = { v, x, y }; });
      if (!best || cost(best.x - w / 2, best.y - h / 2, w, h) >= 400) return null;
      boxes.push([best.x - w / 2, best.y - h / 2, w, h]);
      return { x: best.x, y: best.y, w, h };
    },
  };
}
function plate(c, at, text, size, color) {
  if (!at) return;
  c.fillStyle = "rgba(20,12,48,.78)"; rr(c, at.x - at.w / 2, at.y - at.h / 2, at.w, at.h, at.h * 0.35); c.fill();
  T(c, text, at.x, at.y + 0.5, { size, bold: true, align: "center", color });
}
const around = (c, x, y, r, text, size, first = "right") => {
  const w = widthOf(c, text, size, true) + size * 0.7, h = size * 1.34, sx = r + 4 + w / 2, sy = r + 3 + h / 2;
  const spots = { right: [x + sx, y], left: [x - sx, y], up: [x, y - sy], down: [x, y + sy], ur: [x + sx * 0.86, y - sy * 0.8], dr: [x + sx * 0.86, y + sy * 0.8], ul: [x - sx * 0.86, y - sy * 0.8], dl: [x - sx * 0.86, y + sy * 0.8] };
  const order = { right: ["right", "ur", "dr", "left", "ul", "dl", "up", "down"], left: ["left", "ul", "dl", "right", "ur", "dr", "up", "down"], up: ["up", "ur", "ul", "right", "left", "down", "dr", "dl"], down: ["down", "dr", "dl", "right", "left", "up", "ur", "ul"] }[first];
  return [...order.map(k => spots[k]), ...order.map(k => [x + (spots[k][0] - x) * 1.35, y + (spots[k][1] - y) * 1.7])];
};
/** Places beside a curve, near the edges first, away from where another curve runs close by. */
function beside(c, pts, g, text, size, others = []) {
  const w = widthOf(c, text, size, true) + size, out = [];
  const ok = pts.filter(p => p[1] > g.y0 + 12 && p[1] < g.y1 - 12 && p[0] > 12 && p[0] < g.w - 12);
  for (const f of [0.97, 0.03, 0.88, 0.12, 0.78, 0.22, 0.66, 0.34, 0.5]) {
    const p = ok[Math.round(f * (ok.length - 1))];
    const near = p && others.some(o => o && o.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < size * 3.2)) ? 220 : 0;
    if (p) for (const [ox, dy] of [[1, 0], [-1, 0], [0.75, -1], [-0.75, -1], [0.75, 1], [-0.75, 1], [0, -1.5], [0, 1.5]]) { const dx = f < 0.5 ? -ox : ox; out.push([p[0] + dx * (w / 2 + 7), p[1] + dy * size * 1.3, near]); }
  }
  return out;
}

// ---------- the picture ----------
const trace = (g, f) => { const out = [], d = g.small ? 3 : 4; for (let px = -4; px <= g.w + 4; px += d) out.push([px, clamp(g.Y(f(g.ix(px))), -2000, 4000)]); return out; };
function neon(c, pts, color, k, core = true) {
  c.save(); c.globalCompositeOperation = "lighter";
  line(c, pts, `rgba(${rgb(color)},.13)`, 17 * k); line(c, pts, `rgba(${rgb(color)},.26)`, 9 * k);
  c.restore();
  line(c, pts, color, 4 * k); if (core) line(c, pts, "rgba(255,255,255,.85)", 1.5 * k);
}
const hue = x => `hsl(${(((x * 26 + 40) % 360) + 360) % 360} 95% 72%)`;
const HEX = ["#ff9b9b", "#ffc48a", "#ffe680", "#a6f2a0", "#8be9ff", "#a9b8ff", "#e2a6ff"];
const lampOf = (s, x) => (s.light === "rainbow" ? HEX[((Math.round(x) % 7) + 7) % 7] : LIGHT[s.light][0]);

function axes(c, g) {
  c.strokeStyle = "rgba(255,255,255,.16)"; c.lineWidth = 1; c.beginPath();
  for (let i = -Math.floor(g.xMax); i <= g.xMax; i++) { c.moveTo(g.X(i), g.y0); c.lineTo(g.X(i), g.y1); }
  for (let j = Math.ceil(g.iy(g.y1)); j <= g.iy(g.y0); j++) { c.moveTo(0, g.Y(j)); c.lineTo(g.w, g.Y(j)); }
  c.stroke();
  const tip = (x, y, a) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, 0); c.lineTo(-9, -4.5); c.lineTo(-9, 4.5); c.fill(); c.restore(); };
  c.fillStyle = "#fff"; line(c, [[4, g.oy], [g.w - 6, g.oy]], "rgba(255,255,255,.88)", g.small ? 1.4 : 2); line(c, [[g.ox, g.y1], [g.ox, g.y0 + 4]], "rgba(255,255,255,.88)", g.small ? 1.4 : 2);
  tip(g.w - 3, g.oy, 0); tip(g.ox, g.y0 + 1, -Math.PI / 2);
}
function ticks(c, g, lab) {
  const size = g.small ? 9.5 : 13, halo = "rgba(24,14,56,.75)", h = size * 1.1;
  const at = (text, x, y, align, must) => {
    const w = widthOf(c, text, size, must), x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    if (must || lab.clear(x0, y - h / 2, w, h)) T(c, text, x, y, { size, align, halo, bold: must, color: must ? "#fff" : "#e9e4ff" });
  };
  at("x", g.w - (g.small ? 10 : 16), g.oy - (g.small ? 11 : 16), "center", true); at("y", g.ox + (g.small ? 9 : 14), g.y0 + (g.small ? 7 : 10), "left", true);
  at("O", g.ox - (g.small ? 2.5 : 8), g.oy + (g.small ? 8.5 : 12), "right");
  for (let i = -Math.floor(g.xMax - 0.5); i <= g.xMax - 0.7; i++) if (i) at(num(i), g.X(i) - (g.small && i < 0 ? 3 : 0), g.oy + (g.small ? 8.5 : 13), "center");
  for (let j = Math.ceil(g.iy(g.y1) + 0.25); j <= g.iy(g.y0) - 0.5; j++) if (j) at(num(j), g.ox - (g.small ? 5 : 8), g.Y(j), "right");
}
function table(c, s, g) {
  const r = roundOf(s), size = g.small ? 11 : 16, rh = g.small ? 15.5 : 27, cw = g.small ? 29 : 52, x = g.small ? 4 : 18, y = g.y0 + (g.small ? 3 : 10);
  const h = rh * (r.cols.length + 1);
  c.fillStyle = "rgba(20,12,48,.8)"; rr(c, x, y, cw * 2, h, 7); c.fill(); c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 1; c.stroke();
  line(c, [[x + cw, y + 3], [x + cw, y + h - 3]], "rgba(255,255,255,.35)", 1); line(c, [[x + 3, y + rh], [x + cw * 2 - 3, y + rh]], "rgba(255,255,255,.35)", 1);
  T(c, "x", x + cw / 2, y + rh / 2, { size, bold: true, align: "center", color: SOFT }); T(c, "y", x + cw * 1.5, y + rh / 2, { size, bold: true, align: "center", color: GOLD });
  r.cols.forEach((q, i) => {
    const cy = y + rh * (i + 1.5), bad = s.checked && !heightOk(s, i);
    T(c, num(q), x + cw / 2, cy, { size, bold: true, align: "center" });
    T(c, s.ys[i] === null ? "?" : num(s.ys[i]), x + cw * 1.5, cy, { size, bold: true, align: "center", color: bad ? CORAL : s.ys[i] === null ? "#a79bd8" : GOLD });
    if (bad) line(c, [[x + cw * 1.5 - size * 0.8, cy + size * 0.65], [x + cw * 1.5 + size * 0.8, cy + size * 0.65]], CORAL, 1.6);
  });
  return [x, y, cw * 2, h];
}

function scene(c, s, g) {
  const r = roundOf(s), small = g.small, k = small ? 0.62 : 1, clock = s._clock, lamp = LIGHT[s.light][0];
  const size = small ? 11 : 15.5, dr = small ? 6.5 : 11;
  const fn = mainFn(s), v = s._v ?? wantV(s);
  const f = fn && (x => v[0] * x * x + v[1] * x + v[2]);
  const ref = refFn(s), gh = ghost(s), ray = beam(s), rb = s._b ?? (ray && [ray.a, ray.b]);
  const rf = ray && (x => rb[0] * x + rb[1]);
  const pMain = f && trace(g, f), pRef = ref && trace(g, x => evaluate(ref, x)), pGhost = gh && trace(g, x => evaluate(gh.fn, x)), pRay = ray && trace(g, rf);
  const lab = placer(g, [pMain, pRef, pGhost, pRay].filter(Boolean));
  const show = [];
  const say = (at, text, sz, color) => show.push([at, text, sz, color]);
  const hs = handles(s, g);
  for (const h of hs) lab.dot(h.x, h.y, g.r + 2);
  const last = hs.at(-1), hint = last && canSteer(s) && !s._drag && !s.steered && s.job !== "free"; // the "drag me" hand
  if (hint) lab.block(last.x + g.r * 0.7 - 6 * k, last.y + g.r * 0.9 - 10 * k, 30 * k, 44 * k);
  lab.block(g.ox - 6, g.y0, small ? 22 : 32, small ? 14 : 20); lab.block(g.w - (small ? 18 : 28), g.oy - (small ? 18 : 26), small ? 16 : 26, small ? 26 : 36); // the names of the axes
  const named = (x, y) => hs.some(h => h.id === "b" && Math.abs(h.wx - x) < 1e-6 && Math.abs(h.wy - y) < 1e-6); // B already says its coordinates

  axes(c, g);
  c.save(); c.beginPath(); c.rect(0, g.y0 - 2, g.w, g.y1 - g.y0 + 4); c.clip();

  const an = fn && analyze(fn), vx = an?.vertex;
  const showAxis = vx && ((r.type === "vertex" && s._test <= 0) || (s.job === "free" && s.marks) || (s.job === "read" && isRight(s) && s._test <= 0));
  if (showAxis) line(c, [[g.X(vx.x), g.y0], [g.X(vx.x), g.y1]], "rgba(190,215,255,.85)", small ? 1.4 : 2, [10, 5, 2, 5]);

  // an interval of x, laid on the axis and on the curve
  const o = options(s)[s.pick];
  const bands = [];
  if (r.type === "mono" && o) bands.push([o.span, o.ok ? MINT : CORAL, o.text]);
  if (s.job === "free" && s.mono && fn.kind === "quadratic" && vx) { const up = fn.a > 0; bands.push([[-Infinity, vx.x], up ? CORAL : MINT, up ? "nghịch biến" : "đồng biến"], [[vx.x, Infinity], up ? MINT : CORAL, up ? "đồng biến" : "nghịch biến"]); }
  for (const [[a, b], color, text] of bands) {
    const x0 = Math.max(-6, g.X(a)), x1 = Math.min(g.w + 6, g.X(b));
    if (x1 <= x0) continue;
    c.fillStyle = `rgba(${rgb(color)},.16)`; c.fillRect(x0, g.y0, x1 - x0, g.y1 - g.y0);
    line(c, [[x0, g.oy], [x1, g.oy]], color, small ? 5 : 8);
    if (r.type === "mono" || widthOf(c, text, size, true) < x1 - x0 - 20) say(lab.put(c, text, size, (r.type === "mono" ? [0.8, 0.7, 0.2, 0.3] : [0.5, 0.35, 0.65, 0.2, 0.8]).flatMap(q => [[mix(x0, x1, q), g.oy - 18 * k], [mix(x0, x1, q), g.oy + 34 * k]])), text, size, color);
  }

  if (pRef) { line(c, pRef, "rgba(225,215,255,.85)", small ? 2 : 3, small ? [0.1, 5] : [0.1, 8]); }
  if (pGhost) line(c, pGhost.slice(0, Math.ceil(pGhost.length * ease(s._show))), CORAL, small ? 2.4 : 3.6, small ? [8, 5] : [13, 8]);
  if (o?.segments) line(c, r.cols.map(x => [g.X(x), g.Y(evaluate(r.fn, x))]), CORAL, small ? 2 : 3, small ? [7, 4] : [12, 7]);

  // rings, back halves first
  const gaps = r.rings ? ringGaps(s) : [], names = r.rings?.length === 1 ? ["M"] : ["P", "Q"], rr0 = Math.max(12, g.U * 0.42);
  const colors = [AQUA, PINK];
  r.rings?.forEach(([x, y], i) => hoop(c, g.X(x), g.Y(y), rr0, false, gaps[i] === 0, clock, colors[i]));

  // columns: every height belongs to an x on the axis
  const cols = [];
  for (let x = -Math.ceil(g.xMax); x <= g.xMax + 1; x++) cols.push(x);
  const fill = r.type === "plot" ? s._show : 1;
  if (f) {
    if (r.type === "plot" && fill < 1) { // more and more drones, then the line itself
      const n = fill < 0.22 ? 1 : fill < 0.42 ? 2 : fill < 0.6 ? 4 : 8;
      for (let x = -Math.ceil(g.xMax) * n; x <= g.xMax * n; x++) { const px = g.X(x / n), py = g.Y(f(x / n)); if (py < g.y0 - 9 || py > g.y1 + 9) continue; if (n < 4) drone(c, px, py, dr * (n > 1 ? 0.75 : 1), lampOf(s, x / n), { clock, i: x }); else { glow(c, px, py, 9 * k, rgb(lampOf(s, x / n)), 0.7); c.fillStyle = "#fff"; oval(c, px, py, 2.4 * k); } }
      if (fill > 0.78) { c.globalAlpha = (fill - 0.78) / 0.22; neon(c, pMain, lamp, k); c.globalAlpha = 1; }
    } else {
      if (s.job !== "read") for (const x of cols) { const y = g.Y(f(x)); if (y > g.y0 - 30 && y < g.y1 + 30) line(c, [[g.X(x), g.oy], [g.X(x), y]], "rgba(255,255,255,.17)", 1); }
      if (s.light === "rainbow") { c.save(); const lg = c.createLinearGradient(0, 0, g.w, 0); for (let i = 0; i <= 12; i++) lg.addColorStop(i / 12, hue(g.ix((i / 12) * g.w))); neon(c, pMain, GOLD, k, false); line(c, pMain, "#fff", 4.6 * k); c.strokeStyle = lg; c.lineWidth = 4.2 * k; c.lineJoin = "round"; c.beginPath(); pMain.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.stroke(); c.restore(); }
      else neon(c, pMain, lamp, k);
      if (r.type === "mono" && o && s._test <= 0) { // a scout flies through the chosen interval from left to right
        const a = Math.max(o.span[0], -g.xMax + 0.3), b = Math.min(o.span[1], g.xMax - 0.3), low = g.iy(g.y0 + 14);
        const roots = quadRoots(fn, low); // stay on the stage
        const [x0, x1] = [Math.max(a, roots[0]), Math.min(b, roots[1])];
        line(c, pMain.filter(p => p[0] >= g.X(o.span[0]) && p[0] <= g.X(o.span[1])), "#fff", 5 * k);
        const x = mix(x0, x1, smooth((clock % 3) / 2.4)), q = [g.X(x), g.Y(f(x))];
        drone(c, q[0], q[1], dr * 1.5, 2 * fn.a * x + fn.b >= 0 ? MINT : CORAL, { clock });
        const down = 2 * fn.a * x + fn.b < 0; T(c, down ? "▼" : "▲", q[0], q[1] - dr * 2.6, { size: size * 1.1, align: "center", bold: true, color: down ? CORAL : MINT, halo: INK });
      } else if (g.U > 18) for (const x of cols) { const px = g.X(x), py = g.Y(f(x)); if (py > g.y0 && py < g.y1 && !hs.some(h => Math.hypot(h.x - px, h.y - py) < g.r + 3)) drone(c, px, py, dr * 0.84, lampOf(s, x), { clock, i: x, bright: 0.7 }); }
    }
  }
  if (pRay) { neon(c, pRay, lamp === AQUA ? GOLD : AQUA, k * 0.8); }
  r.rings?.forEach(([x, y], i) => { hoop(c, g.X(x), g.Y(y), rr0, true, gaps[i] === 0, clock, colors[i]); lab.dot(g.X(x), g.Y(y), rr0 * 0.8); });

  // points that belong to a guess
  if (o?.dot && !s.steered) { const [x, y] = o.dot; const px = g.X(x), py = g.Y(y); line(c, [[px - 6 * k, py - 6 * k], [px + 6 * k, py + 6 * k]], o.ok ? MINT : CORAL, 3.5 * k); line(c, [[px + 6 * k, py - 6 * k], [px - 6 * k, py + 6 * k]], o.ok ? MINT : CORAL, 3.5 * k); c.strokeStyle = o.ok ? MINT : CORAL; c.lineWidth = 2; c.beginPath(); c.arc(px, py, 13 * k, 0, TAU); c.stroke(); lab.dot(px, py, 13 * k); const t = `${o.ok ? "" : "em chọn "}${pt(x, y)}`; say(lab.put(c, t, size, around(c, px, py, 12 * k, t, size, x < 0 ? "left" : "right")), t, size, o.ok ? MINT : CORAL); }
  if (s.job === "narrow" && r.rings.length === 1 && s.pick >= 0 && s._test <= 0) { const [x, y] = r.rings[0], [px, py] = [g.X(-x), g.Y(y)]; c.strokeStyle = MINT; c.lineWidth = 2; c.setLineDash([4, 4]); c.beginPath(); c.arc(px, py, rr0 * 0.8, 0, TAU); c.stroke(); line(c, [[px, py], [g.X(x), py]], "rgba(125,240,185,.7)", 1.4, [4, 4]); c.setLineDash([]); }

  // job 1: drones that wait for their orders
  if (r.type === "plot") plotScene(c, s, g, { lab, say, size, dr, k });
  if (r.type === "which") r.options.forEach((q, i) => {
    const [x, y] = [g.X(q.at[0]), g.Y(q.at[1])], rad = small ? 10 : 15, mine = s.pick === i, done = mine && s._test <= 0, col = done ? (q.ok ? MINT : CORAL) : GOLD;
    glow(c, x, y, rad * 2.4, rgb(col), 0.5); c.fillStyle = mine ? col : "#fff4d2"; oval(c, x, y, rad); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(x, y, rad, 0, TAU); c.stroke();
    T(c, q.name, x, y + 0.5, { size: rad * 1.15, bold: true, align: "center", color: INK }); lab.dot(x, y, rad);
    const t = pt(...q.at); say(lab.put(c, t, size, around(c, x, y, rad, t, size, q.at[0] < 0 ? "left" : "right")), t, size, col);
    if (mine) { // the drone of this column shows the height the rule gives
      const to = evaluate(r.fn, q.at[0]), p = ease(1 - s._test / 0.9), py = mix(g.oy, g.Y(to), p);
      line(c, [[x, g.oy], [x, py]], "rgba(255,255,255,.5)", 1.4); if (!q.ok && s._test <= 0) line(c, [[x + rad + 5, y], [x + rad + 5, py]], CORAL, 2.4, [5, 4]);
      if (!q.ok || s._test > 0) drone(c, x, py, dr * 1.15, lamp, { clock });
    }
  });

  // the lantern and the drones above it
  if (r.type === "vertex" && !(s.solved && s.steered)) {
    const [x, y] = [g.X(s.px), g.Y(s.py)], on = s._drag?.id === "lantern", hit = s.solved && s._test <= 0;
    if (!s.flown) { line(c, [[x, g.oy], [x, y]], "rgba(255,214,107,.8)", 1.5, [4, 4]); line(c, [[g.ox, y], [x, y]], "rgba(255,214,107,.8)", 1.5, [4, 4]); }
    lantern(c, x, y, small ? 13 : 23, hit, clock, on); lab.dot(x, y, small ? 14 : 24);
    const t = !s.flown ? pt(s.px, s.py) : s.solved || s._test > 0 ? "" : "em đoán"; if (t) say(lab.put(c, t, size * 1.1, around(c, x, y, small ? 15 : 27, t, size * 1.1, s.px < 0 ? "left" : "right")), t, size * 1.1, s.flown ? CORAL : GOLD);
    if (!s.flown && !on && !s.px && !s.py) hand(c, x + 4 * k, y + 6 * k, k, clock);
  }
  if (r.type === "free") for (const q of starList(s)) { const [x, y] = [g.X(q.x), g.Y(q.y)]; star(c, x, y, small ? 10 : 16, q.hit, clock); lab.dot(x, y, small ? 9 : 14); const t = pt(q.x, q.y); say(lab.put(c, t, size, around(c, x, y, small ? 10 : 16, t, size, q.x < 0 ? "left" : "right")), t, size, GOLD); }

  // common points of the beam and the parabola
  if (ray) for (const q of common(BASE, { a: rb[0], b: Math.abs(rb[1] - ray.b) < 0.02 ? ray.b : rb[1] })) { const [x, y] = [g.X(q.x), g.Y(q.y)]; glow(c, x, y, 20 * k, "255,255,255", 0.8); c.fillStyle = "#fff"; oval(c, x, y, 6 * k); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 6 * k, 0, TAU); c.stroke(); lab.dot(x, y, 7 * k); if (s.pick >= 0 && !s._drag && !named(q.x, q.y)) { const t = pt(q.x, q.y); say(lab.put(c, t, size, around(c, x, y, 8 * k, t, size, q.x < 0.5 ? "left" : "right")), t, size, WHITE); } }

  // grips
  for (const h of hs) if (h.dirs) grip(c, h.x, h.y, g.r, h.dirs, s._drag?.id === h.id, clock);
  const grips = hs.filter(h => h.dirs);
  for (const h of grips) if (h.name) say(lab.put(c, h.name, size, around(c, h.x, h.y, g.r, h.name, size, h.id === "b" ? "left" : "right")), h.name, size, WHITE);
  if (hint) hand(c, last.x + g.r * 0.7, last.y + g.r * 0.9, k, clock);

  // reading a off the picture: one step right, a steps up
  if (s.job === "read" && fn.kind === "linear" && isRight(s) && s._test <= 0) {
    const [p, q, e] = [[g.X(0), g.Y(fn.b)], [g.X(1), g.Y(fn.b)], [g.X(1), g.Y(fn.a + fn.b)]];
    line(c, [p, q, e], "#fff", 2.6 * k, [5, 4]);
    for (const [t, x, y] of [["1", (p[0] + q[0]) / 2, p[1] + size], [num(fn.a), q[0] + size, (q[1] + e[1]) / 2]]) say(lab.put(c, t, size, [[x, y]]), t, size, WHITE);
  }

  // names of special points, only when they give nothing away
  const marked = an && s._test <= 0 && ((s.job === "free" && s.marks) || (r.type === "vertex" && s.flown) || r.type === "mono" || (s.job === "read" && isRight(s)));
  if (marked) {
    const list = [];
    const add = (x, y, name, color, first) => { if (!seen(g, x, y, 0) || list.some(q => Math.abs(q[0] - x) < 1e-6 && Math.abs(q[1] - y) < 1e-6)) return; list.push([x, y]); const px = g.X(x), py = g.Y(y), held = hs.some(h => Math.hypot(h.x - px, h.y - py) < 4); if (named(x, y)) return; if (!held) { c.fillStyle = color; oval(c, px, py, 5.5 * k + 1); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(px, py, 5.5 * k + 1, 0, TAU); c.stroke(); lab.dot(px, py, 6 * k); } const t = pt(x, y, name); say(lab.put(c, t, size, around(c, px, py, held ? g.r : 7 * k, t, size, first)), t, size, color); };
    if (vx) add(vx.x, vx.y, "I", PINK, fn.a > 0 ? "down" : "up");
    if (r.type !== "mono") {
      add(0, an.yIntercept, "", MINT, vx ? (vx.x > 0 ? "left" : "right") : "left");
      an.roots.forEach((x, i) => add(x, 0, "", AQUA, i ? "right" : "left"));
    }
    if (showAxis) { const t = `x ${eq(vx.x)}`; const top = fn.a > 0; const ys = [0.06, 0.13, 0.94, 0.87, 0.24].map(q => mix(g.y0, g.y1, top ? 1 - q : q)); const w = widthOf(c, t, size, true) / 2 + size; say(lab.put(c, t, size, ys.flatMap(y => [[g.X(vx.x) + w, y], [g.X(vx.x) - w, y]])), t, size, "#cfe0ff"); }
  }
  // names of the curves, so that colour is not needed to tell them apart
  if (pGhost && s._test <= 0) say(lab.put(c, gh.text, size, beside(c, pGhost, g, gh.text, size, [pMain, pRef])), gh.text, size, CORAL);
  if (pRef) { const t = formula(ref); say(lab.put(c, t, size, beside(c, pRef, g, t, size, [pMain, pGhost])), t, size, "#e6deff"); }
  if (ray) { const t = formula(ray), a = lamp === AQUA ? GOLD : AQUA; say(lab.put(c, t, size, beside(c, pRay, g, t, size, [pMain])), t, size, a); const u = formula(fn); say(lab.put(c, u, size, beside(c, pMain, g, u, size, [pRay])), u, size, lamp); }
  if (r.rings) r.rings.forEach(([x, y], i) => { const t = pt(x, y, names[i]); say(lab.put(c, t, size, around(c, g.X(x), g.Y(y), rr0, t, size, x < 0 ? "left" : "right")), t, size, gaps[i] === 0 ? MINT : colors[i]); });
  c.restore();
  ticks(c, g, lab);
  for (const [at, text, sz, color] of show) plate(c, at, text, sz, color);
}
const quadRoots = (fn, y) => { const q = analyze({ ...fn, c: fn.c - y }).roots; return q.length === 2 ? q : [-99, 99]; };

function plotScene(c, s, g, { lab, say, size, dr, k }) {
  const r = roundOf(s), n = r.cols.length, clock = s._clock, lamp = LIGHT[s.light][0];
  const x0 = g.X(r.cols[0]) - g.U * 0.62, x1 = g.X(r.cols[n - 1]) + g.U * 0.62;
  if (!s.checked || !s.ys.every((_, i) => heightOk(s, i))) { // the barge they start from
    const y = g.deck, h = g.small ? 8 : 17;
    c.fillStyle = "#2b1c4d"; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.lineTo(x1 - h, y + h); c.lineTo(x0 + h, y + h); c.fill();
    c.fillStyle = "#8f7fd0"; c.fillRect(x0, y - 2 * k, x1 - x0, 4 * k); c.fillStyle = GOLD; for (let x = x0 + 6 * k; x < x1; x += 14 * k) oval(c, x, y + 5 * k, 1.6 * k);
  }
  if (canPlace(s)) r.cols.forEach(x => line(c, [[g.X(x), g.y0 + 8], [g.X(x), g.deck]], "rgba(255,255,255,.2)", 1, [3, 6])); // each drone keeps to its column
  lab.block(...table(c, s, g));
  if (s.pick >= 0 && s._show >= 1) return;
  r.cols.forEach((x, i) => {
    const held = s._drag?.id === "drone" && s._drag.i === i, home = s.ys[i] === null, px = g.X(x);
    const py = home ? (held && s._drag.lift ? s._drag.y : g.deck - 8 * k) : g.Y(s._ys?.[i] > -50 ? s._ys[i] : s.ys[i]);
    const bad = s.checked && !heightOk(s, i), good = s.checked && !bad;
    if (!home) { line(c, [[px, g.oy], [px, py]], bad ? CORAL : lampOf(s, x), 2.4 * k + 0.6); }
    drone(c, px, py, dr * (held ? 1.5 : 1.25), bad ? CORAL : lampOf(s, x), { clock, i, dim: home });
    lab.dot(px, py, dr * 1.3);
    const sayAt = (t, col, first) => say(lab.put(c, t, size, around(c, px, py, dr * 1.4, t, size, first)), t, size, col);
    if (!home && (held || isGiven(s, i) || bad || good || g.U > 30)) sayAt(`${bad ? "✗ " : good ? "✓ " : ""}${pt(x, s.ys[i])}`, bad ? CORAL : good ? MINT : WHITE, x < 1 ? "left" : "right");
    if (home && !s._drag && s.ys.findIndex(q => q === null) === i) hand(c, px + 6 * k, py + 4 * k, k, clock);
  });
}
function hand(c, x, y, k, clock) { // "drag me"
  const lift = (1 - Math.abs(((clock * 0.8) % 2) - 1)) * 9 * k;
  c.save(); c.translate(x, y - lift); c.scale(k * 0.9, k * 0.9); c.rotate(-0.25); c.fillStyle = "#fff"; c.strokeStyle = INK; c.lineWidth = 2; c.lineJoin = "round";
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(4, -4, 7, 1); c.lineTo(9, 12); c.quadraticCurveTo(22, 11, 23, 20); c.quadraticCurveTo(24, 32, 16, 37); c.lineTo(5, 37); c.quadraticCurveTo(-3, 30, -6, 22); c.quadraticCurveTo(-4, 17, 1, 20); c.closePath(); c.fill(); c.stroke(); c.restore();
}

// ---------- the frame around the sky ----------
function icon(c, job, x, y, k, color) {
  c.save(); c.translate(x, y); c.scale(k, k); c.strokeStyle = c.fillStyle = color; c.lineWidth = 2.3; c.lineCap = c.lineJoin = "round";
  const p = (a, b, r = 2) => oval(c, a, b, r);
  c.beginPath();
  if (job === "points") { p(-8, 6); p(-3, 1); p(3, -3); p(8, -8); }
  else if (job === "rings") { c.moveTo(-9, 7); c.lineTo(9, -7); c.stroke(); c.beginPath(); c.ellipse(-4, 3, 2.4, 4.4, 0, 0, TAU); c.moveTo(7.4, -4); c.ellipse(5, -4, 2.4, 4.4, 0, 0, TAU); c.stroke(); }
  else if (job === "narrow") { c.moveTo(-9, -8); c.quadraticCurveTo(0, 22, 9, -8); c.moveTo(-3.6, -8); c.quadraticCurveTo(0, 22, 3.6, -8); c.stroke(); }
  else if (job === "vertex") { c.moveTo(-9, -8); c.quadraticCurveTo(0, 18, 9, -8); c.stroke(); p(0, 5, 3); }
  else if (job === "read") { c.arc(-2, -2, 6, 0, TAU); c.moveTo(2.6, 2.6); c.lineTo(8, 8); c.stroke(); }
  else if (job === "meet") { c.moveTo(-9, -8); c.quadraticCurveTo(0, 20, 9, -8); c.moveTo(-10, 5); c.lineTo(10, -6); c.stroke(); }
  else { c.moveTo(0, -9); for (let i = 1; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? 4 : 9; c.lineTo(q * Math.cos(a), q * Math.sin(a)); } c.closePath(); c.stroke(); }
  c.restore();
}
const tick2 = (c, x, y, r, color = "#fff") => line(c, [[x - r, y], [x - r * 0.25, y + r * 0.8], [x + r, y - r * 0.8]], color, Math.max(1.4, r * 0.5));
/** The formula in the card: what the drones are told, or what the picture says now. */
function order(s) {
  const r = roundOf(s);
  if (r.type === "free") return [formula(mainFn(s)), vertexLine(s)];
  if (r.type === "read") return isRight(s) && s._test <= 0 ? [formula(r.fn), vertexLine(s)] : ["y = ?", ""];
  if (r.type === "mono") return [formula(r.fn), ""];
  if (r.type === "vertex") {
    if (s.solved && s.steered) return [vertexForm(s.a, knobValue(s, "h"), knobValue(s, "k")), formula(mainFn(s))];
    return [targetText(s), s.flown && s._test <= 0 && r.shape === "bracket" ? formula(target(s)) : r.shape === "expanded" ? `a = ${num(target(s).a)}, b = ${num(target(s).b)}, c = ${num(target(s).c)}` : ""];
  }
  if (r.type === "plot" || r.type === "which") return [formula(r.fn), ""];
  if (s.job === "meet") return [formula({ kind: "linear", a: s.a, b: s.b, c: 0 }), "và y = x²"];
  if (s.job === "narrow") return s.pick < 0 && s.round === 2 ? ["y = ax²", ""] : [formula(mainFn(s)), `a = ${num(s.a)}`];
  return s.pick < 0 && s.round > 0 ? ["y = ax + b", ""] : [formula(mainFn(s)), `a = ${num(s.a)}, b = ${num(s.b)}`];
}
const vertexLine = s => { const fn = mainFn(s), v = analyze(fn).vertex; return v ? `a = ${num(fn.a)}, b = ${num(fn.b)}, c = ${num(fn.c)}` : fn.kind === "linear" ? `a = ${num(fn.a)}, b = ${num(fn.b)}` : `a = 0, b = ${num(fn.b)}, c = ${num(fn.c)}`; };

function frame(c, s, g, list) {
  const small = g.small, mood = face(s);
  for (const b of list.filter(q => q.tab)) {
    const on = b.tab === s.job, hot = s._hot === b.id;
    c.fillStyle = on ? grad(c, b.y, b.y + b.h, ["#fff0c2", "#ffc865"]) : hot ? "rgba(70,48,130,.92)" : "rgba(26,16,60,.78)";
    rr(c, b.x, b.y, b.w, b.h, small ? 8 : 14); c.fill(); c.strokeStyle = on ? "#fff" : "rgba(190,170,255,.5)"; c.lineWidth = small ? 1 : 1.5; c.stroke();
    const col = on ? INK : "#efe9ff", t = TAB[b.tab];
    if (small) T(c, t[1], b.x + b.w / 2, b.y + b.h / 2 + 0.5, { size: 10.5, bold: true, align: "center", color: col });
    else { const ts = 14, tw = widthOf(c, t[0], ts, true) + 26, x = b.x + (b.w - tw) / 2; icon(c, b.tab, x + 9, b.y + b.h / 2, 0.86, on ? "#8a3a78" : GOLD); T(c, t[0], x + 26, b.y + b.h / 2 + 0.5, { size: ts, bold: true, color: col }); }
    if (jobDone(s, b.tab)) { const x = b.x + b.w - (small ? 5 : 9), y = b.y + (small ? 3 : 6); c.fillStyle = "#1c8f5f"; oval(c, x, y, small ? 5 : 8); tick2(c, x, y, small ? 2.6 : 4.2); }
  }
  // the card: Bíp speaks, the order stands beside it
  const x = small ? 4 : 14, w = g.w - x * 2, y = g.cardY, h = g.cardH, edge = mood === "right" ? MINT : mood === "wrong" ? CORAL : "rgba(190,170,255,.65)";
  c.fillStyle = "rgba(20,12,48,.86)"; rr(c, x, y, w, h, small ? 10 : 18); c.fill(); c.strokeStyle = edge; c.lineWidth = small ? 1.4 : 2; c.stroke();
  const [title, body] = s._test > 0 ? ["Các drone đang bay...", "Nhìn lên trời xem có đúng như em đoán không."] : words(s);
  const [o1, o2] = order(s);
  const ow = small ? 0 : 236, left = small ? x + 9 : x + 112, tw = w - (left - x) - (small ? 9 : ow + 26);
  bip(c, small ? x + 19 : x + 57, y + (small ? 15 : 62), small ? 0.31 : 0.88, s._clock, mood);
  const dots = GAME[s.job].length > 1 ? GAME[s.job].length : 0, dw = small ? 9 : 15, grade = `Lớp ${roundOf(s).type === "free" ? JOB_GRADE.free.replaceAll(", ", "–").replace("8–9–10", "8–10") : roundOf(s).grade}`;
  const gs = small ? 9 : 12.5, gw = widthOf(c, grade, gs, true) + (small ? 9 : 14), tx = small ? x + 37 : left;
  const right = small ? x + w - 8 : left + tw, room = right - tx - gw - dots * dw - (small ? 8 : 16);
  let ts = small ? 12.5 : 19;
  while (ts > 9 && widthOf(c, title, ts, true) > room) ts -= 0.25;
  const ty = y + (small ? 13 : 24);
  T(c, title, tx, ty, { size: ts, bold: true, color: mood === "right" ? MINT : mood === "wrong" ? CORAL : "#fff" });
  const gx = right - dots * dw - gw - (dots ? (small ? 3 : 6) : 0);
  c.fillStyle = "rgba(255,214,107,.18)"; rr(c, gx, ty - gs * 0.85, gw, gs * 1.7, gs * 0.85); c.fill(); T(c, grade, gx + gw / 2, ty + 0.5, { size: gs, bold: true, align: "center", color: GOLD });
  for (let i = 0; i < dots; i++) { const dx = right - (dots - 1 - i) * dw - (small ? 3 : 5), won = s.won[JOBS.indexOf(s.job)] & (1 << i), q = small ? 3 : 5; c.fillStyle = won ? MINT : i === s.round ? GOLD : "rgba(255,255,255,.28)"; oval(c, dx, ty, q); if (i === s.round) { c.strokeStyle = "#fff"; c.lineWidth = 1.2; c.beginPath(); c.arc(dx, ty, q + (small ? 1.5 : 2.5), 0, TAU); c.stroke(); } }
  let bs = small ? 11 : 15, rows = wrap(c, body, bs, false, tw);
  const space = small ? 40 : h - 46;
  while (bs > 8.5 && rows.length * bs * 1.28 > space) { bs -= 0.25; rows = wrap(c, body, bs, false, tw); }
  rows.forEach((q, i) => T(c, q, left, ty + (small ? 15.5 : 26) + i * bs * 1.28, { size: bs, color: "#efeaff" }));
  if (small) {
    let fs = 14.5; const both = () => widthOf(c, o1, fs, true) + (o2 ? 10 + widthOf(c, o2, 10) : 0);
    while (fs > 10 && both() > w - 18) fs -= 0.25;
    const fx = x + (w - both()) / 2, fy = y + h - 11;
    c.fillStyle = "rgba(255,255,255,.1)"; rr(c, x + 4, fy - 9.5, w - 8, 18, 7); c.fill();
    T(c, o1, fx, fy, { size: fs, bold: true, color: GOLD }); if (o2) T(c, o2, fx + widthOf(c, o1, fs, true) + 10, fy + 0.5, { size: 10, color: SOFT });
  } else {
    const fx = x + w - ow - 14;
    c.fillStyle = "rgba(255,255,255,.09)"; rr(c, fx, y + 12, ow, h - 24, 12); c.fill();
    let fs = 25; while (fs > 14 && widthOf(c, o1, fs, true) > ow - 22) fs -= 0.5;
    T(c, o1, fx + ow / 2, y + h / 2 - (o2 ? 12 : 0), { size: fs, bold: true, align: "center", color: GOLD });
    let f2 = 15; while (o2 && f2 > 10 && widthOf(c, o2, f2) > ow - 18) f2 -= 0.5;
    if (o2) T(c, o2, fx + ow / 2, y + h / 2 + 20, { size: f2, align: "center", color: SOFT });
  }
  // answers and next steps
  for (const b of list) {
    if (b.tab) continue;
    const hot = s._hot === b.id && !b.off, by = b.y - (hot ? 2 : 0);
    c.save(); c.shadowColor = "rgba(0,0,0,.45)"; c.shadowBlur = hot ? 14 : 6; c.shadowOffsetY = 2;
    c.fillStyle = b.bad ? "#5a2238" : b.main && !b.off ? grad(c, by, by + b.h, ["#ffe08c", "#ffae4d"]) : b.on ? "#6a4fc0" : b.off ? "rgba(48,36,92,.92)" : grad(c, by, by + b.h, ["#ffffff", "#dcd3fa"]);
    rr(c, b.x, by, b.w, b.h, small ? 11 : 16); c.fill(); c.restore();
    c.strokeStyle = b.bad ? CORAL : b.on ? "#fff" : b.main && !b.off ? "#fff3cf" : "rgba(170,150,240,.8)"; c.lineWidth = b.bad || b.on ? 2 : 1.3; rr(c, b.x, by, b.w, b.h, small ? 11 : 16); c.stroke();
    let fs = small ? 13 : 17.5; const pad = (small ? 8 : 24) + (b.bad ? (small ? 10 : 18) : 0);
    while (fs > 8.5 && widthOf(c, b.text, fs, true) > b.w - pad) fs -= 0.25;
    T(c, b.text, b.x + b.w / 2 + (b.bad ? (small ? 5 : 9) : 0), by + b.h / 2 + 0.5, { size: fs, bold: true, align: "center", color: b.bad ? "#ffd3ca" : b.on ? "#fff" : b.off ? "#b9abe6" : INK });
    if (b.bad) { const q = small ? 3 : 5, cx = b.x + (small ? 9 : 18), cy = by + b.h / 2; line(c, [[cx - q, cy - q], [cx + q, cy + q]], CORAL, small ? 2 : 3); line(c, [[cx + q, cy - q], [cx - q, cy + q]], CORAL, small ? 2 : 3); }
  }
  const note = small ? "Hai trục cùng một đơn vị. Drone, cảnh vật vẽ minh họa." : "Đồ thị vẽ đúng theo công thức, hai trục dùng cùng một đơn vị. Drone và cảnh vật chỉ để minh họa, không theo tỉ lệ.";
  c.fillStyle = "rgba(10,5,28,.7)"; c.fillRect(0, g.h - g.foot, g.w, g.foot);
  T(c, note, g.w / 2, g.h - g.foot / 2 + 0.5, { size: small ? 8.5 : 12, align: "center", color: "#d9d1f5" });
}
function sparks(c, s, g) {
  const q = s._sparks;
  if (!q || q.t < 0) return;
  const n = q.big ? 6 : 3;
  c.save();
  for (let i = 0; i < n; i++) {
    const t = q.t - i * 0.28; if (t < 0 || t > 1.5) continue;
    const x = g.w * (0.14 + 0.72 * rnd(i, 51)), y = g.y0 + (g.y1 - g.y0) * (0.12 + 0.3 * rnd(i, 52)), R = (g.small ? 46 : 105) * ease(t / 0.9), col = HEX[(i * 3) % 7];
    c.globalAlpha = clamp(1.5 - t, 0, 1);
    for (let j = 0; j < 26; j++) { const a = (j / 26) * TAU, z = 0.55 + 0.45 * rnd(i * 31 + j, 53), px = x + Math.cos(a) * R * z, py = y + Math.sin(a) * R * z + t * t * (g.small ? 10 : 24); line(c, [[mix(x, px, 0.66), mix(y, py, 0.66)], [px, py]], col, g.small ? 1.3 : 2.2); c.fillStyle = "#fff"; oval(c, px, py, g.small ? 1.5 : 2.6); }
  }
  c.restore(); c.globalAlpha = 1;
}
function draw(c, s, view) {
  wake(s);
  const g = geo(view, s);
  layer(c, `bay-${s.sky}-${Math.round(g.hz)}`, g, k => bay(k, g, s.sky));
  const u = g.small ? 0.5 : 1;
  sampan(c, g.w * 0.13, g.hz + 22 * u, u * 0.95, s._clock, 1); sampan(c, g.w * 0.9, g.hz + 38 * u, u * 1.2, s._clock, 2);
  const f = mainFn(s), v = s._v;
  if (f && v && (roundOf(s).type !== "plot" || s._show >= 1)) { // the lights shimmer on the water
    c.save(); c.globalCompositeOperation = "lighter"; const col = rgb(LIGHT[s.light][0]);
    for (let px = 6; px < g.w; px += 14 * u) { const x = g.ix(px), y = g.Y(v[0] * x * x + v[1] * x + v[2]); if (y < g.y0 || y > g.hz) continue; const d = g.hz + 5 * u + (g.hz - y) * 0.16; c.fillStyle = `rgba(${col},${0.14 + 0.08 * Math.sin(s._clock * 4 + px)})`; oval(c, px, d, 5 * u, 1.6 * u); oval(c, px, d + 6 * u, 3.4 * u, 1.2 * u); }
    c.restore();
  }
  crowd(c, s, g);
  sparks(c, s, g); // behind the graph, so that no label is covered
  scene(c, s, g);
  frame(c, s, g, buttons(s, g));
}

// ---------- the panel: everything in the scene, reachable from the keyboard ----------
const make = (tag, css, text) => { const n = document.createElement(tag); if (css) n.style.cssText = css; if (text != null) n.textContent = text; return n; };
function ask(box, api) {
  const title = make("strong", "font-size:15px;line-height:1.35"), body = make("p", "margin:4px 0 8px;font-size:13px;line-height:1.5;color:#4a5674"), grid = make("div", "display:grid;grid-template-columns:1fr 1fr;gap:8px");
  body.setAttribute("aria-live", "polite");
  box.append(title, body, grid);
  let last = "", lost = null; // the focused button may vanish while the drones fly
  return () => {
    const s = api.state;
    wake(s);
    const wait = s._test > 0, [t, b] = wait ? ["Các drone đang bay...", "Xem trong hình nhé."] : words(s);
    for (const [n, q] of [[title, glue(t)], [body, glue(b)]]) if (n.textContent !== q) n.textContent = q; // read aloud only when it changes
    const list = actions(s);
    const key = JSON.stringify([s.job, s.round, list.map(a => [a.id, a.text, !!a.off, !!a.on, !!a.bad])]);
    if (key === last) return;
    last = key;
    const had = grid.contains(document.activeElement) ? document.activeElement.dataset.id : lost;
    grid.replaceChildren(...list.map((a, i) => {
      const n = make("button", list.length % 2 && i === list.length - 1 ? "grid-column:1 / -1" : "", (a.bad ? "✗ " : "") + a.text);
      n.type = "button"; n.disabled = !!a.off; n.dataset.id = a.id; if (a.main && !a.off) n.className = "primary"; if (a.on) n.setAttribute("aria-pressed", "true"), (n.style.borderColor = "#2f6fed"), (n.style.background = "#eaf1ff");
      n.addEventListener("click", () => actions(api.state).find(q => q.id === a.id && !q.off)?.run(api));
      return n;
    }));
    lost = list.length || !had ? null : had;
    if (had) ([...grid.children].find(n => n.dataset.id === had && !n.disabled) ?? grid.querySelector("button:not(:disabled)"))?.focus();
  };
}
/** Steppers for whatever can be moved in the scene now. */
function rowsOf(s) {
  const r = roundOf(s);
  if (s._test > 0) return [];
  if (r.type === "plot" && canPlace(s)) { const [lo, hi] = heights(s); return r.cols.map((x, i) => ({ id: `y${i}`, label: `Cột x = ${num(x)}`, i, off: isGiven(s, i), text: s.ys[i] === null ? "chưa bay" : `y = ${num(s.ys[i])}`, lo: s.ys[i] !== null && s.ys[i] <= lo, hi: s.ys[i] !== null && s.ys[i] >= hi, move: (api, d) => { place(s, i, s.ys[i] === null ? 0 : s.ys[i] + d); s._moved = true; api.emit("plotted", { x, y: s.ys[i] }, "action"); } })); }
  if (r.type === "vertex" && !s.flown) return [["px", "Lồng đèn: x", 5], ["py", "Lồng đèn: y", 4]].map(([key, label, m]) => ({ id: key, label, text: num(s[key]), lo: s[key] <= -m, hi: s[key] >= m, move: (api, d) => { putLantern(s, s.px + (key === "px" ? d : 0), s.py + (key === "py" ? d : 0)); api.emit("lantern-placed", { x: s.px, y: s.py }, "action"); } }));
  return knobs(s).filter(k => !(s.a === 0 && (k.key === "h" || k.key === "k"))).map(k => {
    const now = knobValue(s, k.key), by = k.step ?? STEP;
    const name = { a: s.kind === "linear" && s.job === "free" ? "a (hệ số góc)" : s.job === "rings" ? "a (hệ số góc)" : "a", b: s.job === "rings" || s.job === "meet" || (s.job === "free" && s.kind === "linear") ? "b (tung độ gốc)" : "b", c: "c", h: "Đỉnh I: x", k: "Đỉnh I: y" }[k.key];
    return { id: k.key, label: name, text: num(now), lo: now <= k.min, hi: now >= k.max, move: (api, d) => { setKnob(s, k.key, now + d * by); api.emit("param", { key: k.key, value: knobValue(s, k.key) }, "param"); settled(s, api); } };
  });
}
function steppers(box, api) {
  box.style.gap = "8px";
  let last = "", nodes = [];
  return () => {
    const s = api.state;
    wake(s);
    const rows = rowsOf(s), key = `${s.job}${s.round}${rows.map(r => r.id + r.label)}`;
    box.hidden = !rows.length;
    if (key !== last) {
      last = key;
      nodes = rows.map(r => {
        const row = make("div"), out = make("output"), minus = make("button", "", "−"), plus = make("button", "", "+");
        row.className = "row stepper"; out.style.minWidth = "58px";
        for (const [n, d, t] of [[minus, -1, "giảm"], [plus, 1, "tăng"]]) { n.type = "button"; n.setAttribute("aria-label", `${r.label} ${t}`); n.addEventListener("click", () => { rowsOf(api.state).find(q => q.id === r.id)?.move(api, d); api.sync(); }); }
        row.append(make("span", "", r.label), minus, out, plus);
        return { row, out, minus, plus };
      });
      box.replaceChildren(...nodes.map(n => n.row));
    }
    rows.forEach((r, i) => { const n = nodes[i]; n.out.textContent = r.text; n.minus.disabled = r.off || r.lo; n.plus.disabled = r.off || r.hi; });
  };
}
/** The full report of the free graph, as the textbook lists it. */
function facts(box, api) {
  const list = make("dl", "margin:0;display:grid;grid-template-columns:auto 1fr;gap:5px 12px;font-size:13px;line-height:1.45");
  box.append(list);
  return () => {
    const s = api.state;
    box.hidden = s.job !== "free";
    if (box.hidden) return;
    const fn = mainFn(s), r = analyze(fn), m = monotonic(fn), rows = [["Hàm số", formula(fn)]];
    if (r.vertex) rows.push(["Đỉnh", pt(r.vertex.x, r.vertex.y, "I")], ["Trục đối xứng", `x ${eq(r.vertex.x)}`], ["Đồng biến trên", m.up], ["Nghịch biến trên", m.down], ["Δ = b² − 4ac", `${val(r.delta)}${r.delta > 0 ? " > 0" : r.delta < 0 ? " < 0" : ""}`]);
    else if (r.type === "linear") rows.push([r.slope > 0 ? "Đồng biến" : "Nghịch biến", `vì hệ số của x là ${num(r.slope)} ${r.slope > 0 ? "> 0" : "< 0"}`]);
    rows.push(["Cắt trục Oy tại", pt(0, r.yIntercept)], ["Cắt trục Ox tại", r.allReal ? "đồ thị trùng với trục Ox" : r.roots.length ? r.roots.map(x => pt(x, 0)).join(" và ") : "không cắt"]);
    list.replaceChildren(...rows.flatMap(([a, b]) => [make("dt", "color:#64718a", a), make("dd", "margin:0;font-weight:600;text-align:right", b)]));
  };
}
const inFree = s => s.job === "free";

mount({
  slug: "do-thi-ham-so",
  version: "1.0.0",
  title: "Đồ thị hàm số bậc nhất và bậc hai",
  hint: "Mỗi drone giữ một cột x và bay tới độ cao y theo công thức. Đoán trước, rồi kéo thẳng trên hình để lái cả đội.",
  initialState,
  sanitize,
  transport: false,
  step: tick,
  draw,
  controls: [
    { type: "custom", render: ask },
    { type: "custom", render: steppers },
    { type: "select", key: "job", label: "Việc của em", options: JOBS.map((job, i) => ({ value: job, label: `${i + 1}. ${JOB_NAMES[job]} (lớp ${JOB_GRADE[job]})` })), onChange: (s, api) => begin(s, api, s.job, 0) },
    { type: "custom", render: facts },
    { type: "checkbox", key: "marks", label: "Ghi đỉnh, trục, giao điểm", visible: inFree },
    { type: "checkbox", key: "mono", label: "Tô khoảng đồng biến, nghịch biến", visible: s => inFree(s) && s.kind === "quadratic" },
    { type: "checkbox", key: "base", label: "Nét chấm y = x² để so sánh", visible: s => inFree(s) && s.kind === "quadratic" },
    { type: "heading", label: "Tùy chỉnh màn trình diễn" },
    { type: "select", key: "light", label: "Màu đèn", options: LIGHTS.map(value => ({ value, label: LIGHT[value][1] })) },
    { type: "select", key: "sky", label: "Bầu trời", options: SKIES.map(value => ({ value, label: SKY[value].name })) },
  ],
  readouts: [
    { label: "Đã đúng ở việc này", value: s => (inFree(s) ? "bay tự do" : `${wonCount(s)} trong ${GAME[s.job].length} bài`) },
    { label: "Việc đã xong", value: s => `${JOBS.filter(j => jobDone(s, j)).length} trong ${JOBS.length - 1}` },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s);
      const b = buttons(s, g).find(q => inBox(q, p, 3));
      if (b) { if (!b.off) b.run(api); return false; }
      const r = roundOf(s);
      if (r.type === "which" && canGuess(s) && !(s._test > 0)) { const i = r.options.findIndex(q => Math.hypot(g.X(q.at[0]) - p.x, g.Y(q.at[1]) - p.y) < (g.small ? 24 : 30)); if (i >= 0) choose(s, api, i); return false; }
      const h = grab(s, g, p);
      if (!h) return false;
      s._drag = { ...h, dx: h.x - p.x, dy: h.y - p.y, x0: p.x, y0: p.y, y: p.y, side: p.x < g.ox ? -1 : 1, was: h.id === "drone" ? s.ys[h.i] : h.id === "lantern" ? `${s.px},${s.py}` : coefs(s) };
      if (h.id === "bend") { const v = analyze(s).vertex; s._drag.vy = v.y; s._drag.vd = h.wx - v.x; }
      cursor("grabbing");
      return true;
    },
    move(p, s, api, view) {
      if (!s._drag) return;
      const now = () => `${coefs(s)};${s.ys};${s.px};${s.py}`, was = now();
      drag(s, geo(view, s), p);
      if (now() !== was) api.sync(); // the numbers in the panel follow the finger
    },
    up(p, s, api) { cursor(""); if (s._drag) drop(s, api); },
    hover(p, s, api, view) {
      const g = geo(view, s), b = buttons(s, g).find(q => inBox(q, p, 3));
      s._hot = b ? b.id : "";
      const lamp = roundOf(s).type === "which" && canGuess(s) && roundOf(s).options.some(q => Math.hypot(g.X(q.at[0]) - p.x, g.Y(q.at[1]) - p.y) < 24);
      cursor((b && !b.off) || lamp ? "pointer" : !b && s._clock != null && grab(s, g, p) ? "grab" : "");
    },
  },
});
function cursor(value) { const cv = document.querySelector("canvas"); if (cv && cv.style.cursor !== value) cv.style.cursor = value; }
