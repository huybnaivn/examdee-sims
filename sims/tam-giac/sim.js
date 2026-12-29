import { mount, clamp } from "../../kit/v1/kit.js";
import {
  JOBS, WORK, DEG, LEN, nextOf, JOB_NAMES, ROUNDS, GRADE, CLOTHS, PATTERNS, HATS, W, H, KNOTS, NAMES, SIDE_NAMES, CRANE, TANK, FRAME, DOOR, PROOF, SPLITS, POLE, BOOM, APEX, TILT,
  initialState, sanitize, rad, deg, num, about, points, measure, anglesOf, shownAngles, specialType, sideSquares, equilateralApexes, freeNumbers, coords,
  inRound, isWon, wonCount, jobDone, jobsDone, startRound, again, canShape, moveVertex, panelVertex, canCut, cut, tear, canGlue, glue, raise, layAngle, fits, 
  patchOf, setDeg, panelDeg, panelLen, canTest, test, twinTop, crane, ranked, rankGoal, orderRight, tapRank, check, longestOf, largestOf,
  parts, closing, isRight, ropeAngles, canPeg, setPeg, panelPeg, canPull, pull, tanks, water, pour, frameTriangles, moveTriangle, stayOf, maxLen, setLen, board, catchTilt,
  canTurn, turn, drop, choices, proved, isSolved, canPick, choose, book, title, words, footnote,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const NAVY = "#15384f", INK = "#173448", CREAM = "#fffaf0", CORAL = "#dd4a2c", DEEP = "#a72f18", GOLD = "#f4b32f", SEA = "#1f8fa3", GREEN = "#177a4e", BAD = "#b3400f", WATER = "#4fb3d9", ROPE = "#c1904f", WOOD = "#b77b46";
const FILL = ["#e4573a", "#2f7fc4", "#f2b233"]; // angles A, B, C and the sides opposite them
const DARK = ["#b0341b", "#1a5690", "#8a5c00"];
const CLOTH = { kem: ["#fff7e4", "#e3cfa3", "Trắng kem"], gach: ["#fbcfb6", "#df9a75", "Hồng đất"], cham: ["#cfe1f2", "#8db3d6", "Xanh nhạt"], nghe: ["#ffe9ad", "#e3bb55", "Vàng nghệ"] };
const PATTERN_NAMES = { may: "Đường may", soc: "Sọc lớn", "cham-bi": "Chấm bi", song: "Sóng biển" };
const HAT_NAMES = { "thuy-thu": "Mũ thủy thủ", "non-la": "Nón lá", khan: "Khăn chấm bi" };
const BOATS = { tear: "Xé góc", patch: "Thiếu góc", rank: "Dài nhất", rope: "12 đoạn", pour: "Đổ bể", stay: "Dây, thang", free: "Tự do" };
const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
const mix = (a, b, t) => a + (b - a) * t;
const mixP = (p, q, t) => [mix(p[0], q[0], t), mix(p[1], q[1], t)];
const mid = (p, q) => mixP(p, q, 0.5);
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const polar = (p, r, a) => [p[0] + r * Math.cos(a), p[1] + r * Math.sin(a)];
const wrapA = a => { a %= TAU; return a > Math.PI ? a - TAU : a <= -Math.PI ? a + TAU : a; };
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const outward = (p, from, r) => { const d = dist(p, from) || 1; return [p[0] + ((p[0] - from[0]) / d) * r, p[1] + ((p[1] - from[1]) / d) * r]; };
const centre = P => [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];

// ---------- drawing basics ----------
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, Math.max(0, w), Math.max(0, h), r); };
const box = (c, x, y, w, h, r, fill, edge, lw = 1.2) => { rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill(); if (edge) { c.strokeStyle = edge; c.lineWidth = lw; c.stroke(); } };
const oval = (c, x, y, a, b = a, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); c.fill(); };
const path = (c, pts, close = true) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); if (close) c.closePath(); };
const poly = (c, pts, fill, edge, lw = 1.5) => { path(c, pts); if (fill) { c.fillStyle = fill; c.fill(); } if (edge) { c.strokeStyle = edge; c.lineWidth = lw; c.lineJoin = "round"; c.stroke(); } };
const line = (c, pts, color, width, dash = [], cap = "round") => { c.save(); c.strokeStyle = color; c.lineWidth = width; c.lineCap = cap; c.lineJoin = "round"; c.setLineDash(dash); path(c, pts, false); c.stroke(); c.restore(); };
const grad = (c, y0, y1, ...cols) => { const g = c.createLinearGradient(0, y0, 0, y1); cols.forEach((k, i) => g.addColorStop(i / (cols.length - 1), k)); return g; };
const at = (c, x, y, k, fn, rot = 0, flip = 1) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(k * flip, k); fn(c); c.restore(); };
const shade = (c, blur, dy, fn, color = "rgba(16,50,66,.32)") => { c.save(); c.shadowColor = color; c.shadowBlur = blur; c.shadowOffsetY = dy; fn(); c.restore(); };
const setFont = (c, size, bold) => { c.font = `${bold ? "700 " : "500 "}${size}px ${FONT}`; };
const widthOf = (c, text, size, bold) => { setFont(c, size, bold); return c.measureText(text).width; };
function T(c, text, x, y, { size = 13, color = INK, align = "left", bold = false, halo } = {}) {
  setFont(c, size, bold);
  c.textAlign = align; c.textBaseline = "middle";
  if (halo) { c.strokeStyle = halo; c.lineWidth = size * 0.32; c.lineJoin = "round"; c.strokeText(text, x, y); }
  c.fillStyle = color; c.fillText(text, x, y);
}
/** Text that never gets wider than w. */
const Tfit = (c, text, x, y, w, o) => { let size = o.size; while (size > 7 && widthOf(c, text, size, o.bold) > w) size -= 0.5; T(c, text, x, y, { ...o, size }); return size; };
const wraps = new Map();
function wrap(c, text, size, bold, w) {
  const key = `${text}|${size}|${bold}|${Math.round(w)}`;
  if (wraps.has(key)) return wraps.get(key);
  const glued = text.replace(/(\d) (m|phần)(?![\p{L}])/gu, "$1\u00a0$2").replace(/(góc|cạnh|tia|dây|đỉnh|cọc) ([A-Z]{1,3}|xy)(?![\p{L}])/gu, "$1\u00a0$2").replace(/ ([=≈+−]) /g, "\u00a0$1 ");
  const out = [];
  let row = "";
  setFont(c, size, bold);
  for (const word of glued.split(" ")) {
    const next = row ? `${row} ${word}` : word;
    if (row && c.measureText(next).width > w) { out.push(row); row = word; } else row = next;
  }
  out.push(row);
  if (wraps.size > 400) wraps.clear();
  wraps.set(key, out);
  return out;
}
/** Wrapped text in a box: shrinks until it fits. */
function block(c, text, x, y, w, h, { size, min = 8.5, bold = false, color = INK, center = false, lead = 1.3 } = {}) {
  let rows;
  for (; ; size -= 0.5) {
    rows = wrap(c, text, size, bold, w);
    if ((rows.length * size * lead <= h && rows.every(r => widthOf(c, r, size, bold) <= w + 1)) || size <= min) break;
  }
  const lh = size * lead, top = y + Math.max(0, (h - rows.length * lh) / 2);
  rows.forEach((r, i) => T(c, r, center ? x + w / 2 : x, top + lh * (i + 0.5), { size, bold, color, align: center ? "center" : "left" }));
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
    cv.width = Math.max(1, Math.round(g.w * dpr)); cv.height = Math.max(1, Math.round(g.h * dpr));
    const k = cv.getContext("2d");
    k.scale(dpr, dpr);
    paint(k);
    layers.set(id, cv);
  }
  c.drawImage(cv, 0, 0, g.w, g.h);
}
function pill(c, text, x, y, size, { color = INK, bg = "rgba(255,250,240,.96)", edge, align = "center", crown = false, area } = {}) {
  const cw = crown ? size * 1.5 : 0, w = widthOf(c, text, size, true) + size * 0.9 + cw, h = size * 1.6;
  let x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x, y0 = y - h / 2;
  if (area) { x0 = clamp(x0, area.x, Math.max(area.x, area.x + area.w - w)); y0 = clamp(y0, area.y, Math.max(area.y, area.y + area.h - h)); }
  box(c, x0, y0, w, h, h * 0.4, bg, edge ?? color, 1.3);
  if (crown) crownAt(c, x0 + size * 0.45 + cw / 2 - size * 0.12, y0 + h / 2, size * 0.052);
  T(c, text, x0 + size * 0.45 + cw, y0 + h / 2 + 0.5, { size, bold: true, color });
  return { x: x0, y: y0, w, h };
}
const crownAt = (c, x, y, k) => at(c, x, y, k, q => poly(q, [[-11, 7], [-12, -6], [-5, 0], [0, -9], [5, 0], [12, -6], [11, 7]], GOLD, "#8a5c00", 1.8));
/** A named corner that can be pulled: the letter sits inside, so it can never collide with a number. */
function knob(c, [x, y], r, text, i, { hot = false, on = false, arrows } = {}) {
  shade(c, 5, 2, () => { c.fillStyle = on || hot ? DARK[i] ?? NAVY : CREAM; oval(c, x, y, r + (hot ? 1.5 : 0)); });
  c.strokeStyle = DARK[i] ?? NAVY; c.lineWidth = Math.max(2, r * 0.17); c.beginPath(); c.arc(x, y, r + (hot ? 1.5 : 0), 0, TAU); c.stroke();
  T(c, text, x, y + 0.5, { size: r * 1.15, bold: true, align: "center", color: on || hot ? "#fff" : DARK[i] ?? NAVY });
  if (arrows !== undefined) for (const d of [-1, 1]) at(c, x + d * Math.cos(arrows) * (r * 1.62), y + d * Math.sin(arrows) * (r * 1.62), r / 11, q => { q.lineJoin = "round"; poly(q, [[-3, -6], [5, 0], [-3, 6]], CORAL, "#fff", 2); }, arrows + (d < 0 ? Math.PI : 0));
}
/** Plain letter beside a corner. */
const letter = (c, p, text, i, size) => T(c, text, p[0], p[1], { size, bold: true, align: "center", color: DARK[i] ?? NAVY, halo: "rgba(240,250,248,.95)" });

// Angles A, B, C: plain, striped and dotted, so that colour is never the only difference.
const tiles = new Map();
function tint(c, i) {
  if (!tiles.has(i)) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 12;
    const k = cv.getContext("2d");
    k.fillStyle = FILL[i]; k.fillRect(0, 0, 12, 12);
    k.strokeStyle = k.fillStyle = i === 1 ? "rgba(255,255,255,.42)" : "rgba(120,70,0,.4)";
    if (i === 1) { k.lineWidth = 3; for (const d of [-12, 0, 12]) { k.beginPath(); k.moveTo(d - 2, 14); k.lineTo(d + 14, -2); k.stroke(); } }
    if (i === 2) for (const [x, y] of [[3, 3], [9, 9]]) { k.beginPath(); k.arc(x, y, 1.7, 0, TAU); k.fill(); }
    tiles.set(i, c.createPattern(cv, "repeat"));
  }
  return tiles.get(i) ?? FILL[i];
}

/** Sail cloth in the shape of pts, with the learner's colour and pattern. */
function cloth(c, pts, s, { blur = 9, stitch = true } = {}) {
  const [base, deep] = CLOTH[s.cloth];
  shade(c, blur, blur * 0.45, () => poly(c, pts, base));
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (x1 - x0 < 4000 && y1 - y0 < 4000) {
    c.save(); path(c, pts); c.clip();
    c.strokeStyle = c.fillStyle = deep; c.globalAlpha = 0.5;
    if (s.pattern === "may") { c.lineWidth = 1.2; for (let y = Math.floor(y0 / 26) * 26; y < y1 + 60; y += 26) { c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y - (x1 - x0) * 0.12); c.stroke(); } }
    if (s.pattern === "soc") { c.globalAlpha = 0.38; for (let y = Math.floor(y0 / 34) * 34; y < y1; y += 34) c.fillRect(x0, y, x1 - x0, 14); }
    if (s.pattern === "cham-bi") for (let y = Math.floor(y0 / 18) * 18; y < y1; y += 18) for (let x = Math.floor(x0 / 24) * 24; x < x1; x += 24) oval(c, x + ((y / 18) % 2 ? 12 : 0), y, 3);
    if (s.pattern === "song") { c.lineWidth = 2; for (let y = Math.floor(y0 / 20) * 20; y < y1 + 8; y += 20) { c.beginPath(); for (let x = x0; x <= x1 + 6; x += 6) c.lineTo(x, y + Math.sin(x / 9) * 3.5); c.stroke(); } }
    c.restore();
  }
  c.save(); c.strokeStyle = "rgba(23,52,72,.55)"; c.lineWidth = 1.6; c.lineJoin = "round"; path(c, pts); c.stroke();
  if (stitch) { path(c, pts); c.clip(); c.strokeStyle = "rgba(23,52,72,.35)"; c.lineWidth = 9; c.setLineDash([]); c.globalAlpha = 0.12; path(c, pts); c.stroke(); }
  c.restore();
}
function rope(c, pts, w) {
  line(c, pts, "#7d5626", w + 1.6);
  line(c, pts, ROPE, w);
  line(c, pts, "#f0d9a8", w * 0.55, [w * 0.6, w * 0.9], "butt");
}
function bamboo(c, p, q, w) {
  line(c, [p, q], "#5f7a2e", w + 2);
  line(c, [p, q], "#a9c45a", w);
  line(c, [p, q], "rgba(255,255,255,.45)", w * 0.28);
  const n = Math.max(1, Math.round(dist(p, q) / (w * 6))), a = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2;
  for (let i = 1; i < n; i++) { const m = mixP(p, q, i / n); line(c, [polar(m, w * 0.6, a), polar(m, -w * 0.6, a)], "#5f7a2e", 1.8); }
}
/** The sector of angle i of the triangle P, or the square mark when it is a right angle. */
function sector(c, P, i, r, { right = false, fill = tint(c, i) } = {}) {
  const p = P[i], a0 = Math.atan2(P[(i + 1) % 3][1] - p[1], P[(i + 1) % 3][0] - p[0]), a1 = Math.atan2(P[(i + 2) % 3][1] - p[1], P[(i + 2) % 3][0] - p[0]), d = wrapA(a1 - a0);
  if (right) { const u = polar(p, r * 0.72, a0), v = polar(p, r * 0.72, a1); poly(c, [p, u, [u[0] + v[0] - p[0], u[1] + v[1] - p[1]], v], fill, "#fff", 1.6); return a0 + d / 2; }
  c.beginPath(); c.moveTo(p[0], p[1]); c.arc(p[0], p[1], r, a0, a0 + d, d < 0); c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 1.6; c.stroke();
  return a0 + d / 2;
}

// ---------- layout ----------
let laid = null;
function geo({ w, h }) {
  if (laid && laid.w === w && laid.h === h) return laid;
  const small = w < 600 || h < 520;
  const fh = small ? clamp(h * 0.14, 44, 58) : clamp(h * 0.165, 96, 126);
  const foot = small ? 13 : 25, bh = small ? 38 : 54, m = small ? 5 : 18, ch = small ? 74 : 92;
  const card = { x: m, y: fh + (small ? 3 : 8), w: w - 2 * m, h: ch };
  const bar = { x: 0, y: h - foot - bh - (small ? 4 : 8), w, h: foot + bh + (small ? 4 : 8), bh, foot };
  const y = card.y + ch + (small ? 4 : 10);
  const stage = { x: small ? 6 : 22, y, w: Math.max(60, w - (small ? 12 : 44)), h: Math.max(60, bar.y - (small ? 4 : 9) - y) };
  return (laid = { w, h, small, fh, card, bar, stage, f: small ? 11 : 15, kr: small ? 12 : 16 });
}
const inBox = (b, p, pad = 0) => p.x > b.x - pad && p.x < b.x + b.w + pad && p.y > b.y - pad && p.y < b.y + b.h + pad;

// ---------- the harbour ----------
function harbour(c, g) {
  const { w, h, fh } = g, sky = fh * 0.46;
  c.fillStyle = grad(c, 0, sky, "#8fd0e6", "#fdeccb"); c.fillRect(0, 0, w, sky + 1);
  c.fillStyle = "rgba(255,240,190,.9)"; oval(c, w * 0.8, sky * 0.62, fh * 0.13);
  for (const [k, col] of [[1, "#a8cfd3"], [2, "#7fb8bf"]]) { // limestone islands
    c.fillStyle = col;
    for (let i = 0; i < 9; i++) {
      const x = ((i + rnd(i, k)) / 9) * w, a = fh * (0.1 + rnd(i, k + 3) * 0.14), b = fh * (0.12 + rnd(i, k + 7) * (k === 1 ? 0.26 : 0.16));
      c.beginPath(); c.moveTo(x - a, sky + 1); c.bezierCurveTo(x - a, sky - b * 1.2, x + a * 0.5, sky - b * 1.3, x + a, sky + 1); c.fill();
    }
  }
  c.fillStyle = grad(c, sky, fh, "#7fcbd2", "#2a96a8"); c.fillRect(0, sky, w, fh - sky);
  c.strokeStyle = "rgba(255,255,255,.4)"; c.lineWidth = 1.2; c.lineCap = "round";
  for (let i = 0; i < w / 14; i++) { const x = rnd(i, 1) * w, y = mix(sky + 3, fh - 3, rnd(i, 2)), l = 5 + rnd(i, 3) * 14; c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y); c.stroke(); }
  // the pier: sea-green planks
  const ph = g.small ? 24 : 40, tones = ["#c9e3de", "#bfdcd7", "#d0e8e2", "#c3dfd9"];
  for (let y = fh, i = 0; y < h; y += ph, i++) {
    c.fillStyle = tones[i % 4]; c.fillRect(0, y, w, ph);
    c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(0, y, w, 1.5);
    c.fillStyle = "rgba(70,125,125,.35)"; c.fillRect(0, y + ph - 1.6, w, 1.6);
    c.strokeStyle = "rgba(80,135,135,.13)"; c.lineWidth = 1;
    for (let k = 0; k < 4; k++) { const yy = y + ph * (0.2 + 0.2 * k); c.beginPath(); c.moveTo(0, yy); c.bezierCurveTo(w * 0.3, yy + rnd(i, k) * 5 - 2, w * 0.6, yy - rnd(k, i) * 5 + 2, w, yy); c.stroke(); }
    const joint = (0.2 + rnd(i, 9) * 0.6) * w;
    c.fillStyle = "rgba(70,125,125,.35)"; c.fillRect(joint, y, 1.6, ph);
    c.fillStyle = "rgba(40,80,90,.4)"; for (const d of [-7, 8]) for (const yy of [0.25, 0.75]) oval(c, joint + d, y + ph * yy, 1.4);
  }
  // things left lying on the pier, pale so that they stay behind the work
  const k0 = g.small ? 0.55 : 1, low = h - (g.small ? 74 : 128);
  c.save(); c.globalAlpha = 0.5;
  at(c, 14 * k0, low, k0, q => { q.lineCap = "round"; for (let i = 0; i < 5; i++) { q.strokeStyle = i % 2 ? "#a9c4b4" : "#bcd2c0"; q.lineWidth = 7; q.beginPath(); q.ellipse(0, 0, 16 + i * 9, 11 + i * 7, 0, 0, TAU); q.stroke(); } });
  for (const [x, y, size, turn] of [[w * 0.36, fh + (h - fh) * 0.27, 13, 0.3], [w * 0.57, low + 22 * k0, 11, 1.1]]) at(c, x, y, k0, q => { // starfish
    q.fillStyle = "#e9a88f"; q.beginPath();
    for (let i = 0; i < 10; i++) { const [px, py] = polar([0, 0], i % 2 ? size * 0.42 : size, (i * TAU) / 10); q.lineTo(px, py); }
    q.closePath(); q.fill(); q.strokeStyle = "#e9a88f"; q.lineWidth = 5; q.lineJoin = "round"; q.stroke();
    q.fillStyle = "#fff"; for (let i = 0; i < 5; i++) oval(q, ...polar([0, 0], size * 0.5, (i * TAU) / 5), 1.1);
  }, turn);
  at(c, w * 0.47, fh + (h - fh) * 0.86, k0, q => { q.fillStyle = "#fbf3e2"; q.beginPath(); q.moveTo(0, 9); q.arc(0, 0, 11, Math.PI * 0.95, Math.PI * 2.05); q.closePath(); q.fill(); q.strokeStyle = "#c9b99a"; q.lineWidth = 1; for (let i = -2; i <= 2; i++) { q.beginPath(); q.moveTo(0, 8); q.lineTo(i * 4.4, -8 + Math.abs(i) * 1.6); q.stroke(); } }, 0.4);
  c.restore();
  c.fillStyle = "#f3fbfa"; c.beginPath(); c.moveTo(0, fh - 1);
  for (let x = 0; x <= w; x += 8) c.lineTo(x, fh + Math.sin(x / 17) * 1.4 + 1);
  c.lineTo(w, fh - 2); c.lineTo(0, fh - 2); c.fill();
  const v = c.createLinearGradient(0, fh, 0, fh + 14); v.addColorStop(0, "rgba(16,60,70,.22)"); v.addColorStop(1, "rgba(16,60,70,0)"); c.fillStyle = v; c.fillRect(0, fh, w, 14);
}
const slotW = g => g.w / JOBS.length;
/** Every job is a boat of the fleet; it gets its painted sail when all three rounds are done. */
function fleet(c, s, g) {
  const sw = slotW(g), k = g.fh / 112, y = g.fh * 0.66;
  JOBS.forEach((job, i) => {
    const x = sw * (i + 0.5), on = s.job === job, done = jobDone(s, job), t = s._clock;
    if (on) { c.fillStyle = "rgba(255,250,240,.42)"; oval(c, x, y + 9 * k, 46 * k, 13 * k); }
    const bob = Math.sin(t * 1.5 + i * 1.7) * 1.6 * k, k2 = k * (on ? 1.14 : 0.98) * (s._hot === `tab${job}` ? 1.05 : 1);
    if (job === "free") at(c, x, y + 9 * k, k2, lighthouse);
    else at(c, x, y + bob, k2, q => boat(q, s, job, i, done), Math.sin(t * 1.1 + i) * 0.035);
    const size = g.small ? 9 : 13, ly = g.fh - (g.small ? 7.5 : 12), tw = widthOf(c, BOATS[job], size, true);
    if (on) box(c, x - tw / 2 - 5, ly - size * 0.78, tw + 10, size * 1.5, size * 0.7, CORAL);
    T(c, BOATS[job], x, ly, { size, bold: true, align: "center", color: "#fff", halo: on ? undefined : "rgba(13,70,86,.75)" });
  });
}
function boat(c, s, job, i, done) {
  const hull = ["#b5432b", "#21627f", "#7a4a2c", "#2c7a63", "#8d3b63", "#33508f"][i];
  line(c, [[0, 2], [0, -56]], "#6d4526", 3);
  const main = [[4, -54], [4, -6], [35, -6]], jib = [[-4, -46], [-4, -6], [-25, -6]];
  for (const q of [main, jib]) poly(c, q, done ? "#ffd766" : "#fffdf6", done ? "#a9431f" : "rgba(23,52,72,.55)", 1.6);
  if (done) { c.save(); path(c, main); c.clip(); c.fillStyle = CORAL; for (let y = -48; y < 0; y += 18) c.fillRect(0, y, 40, 9); c.restore(); poly(c, [[0, -56], [0, -66], [-15, -61]], CORAL); }
  else line(c, [[5, -30], [19, -30]], "rgba(23,52,72,.3)", 1.2, [3, 3]);
  if (done) { c.fillStyle = "#fffdf6"; oval(c, 13.5, -17.5, 9.5); }
  T(c, String(i + 1), 13.5, -17, { size: 16, bold: true, align: "center", color: NAVY });
  c.fillStyle = hull; c.beginPath(); c.moveTo(-31, -3); c.lineTo(36, -3); c.quadraticCurveTo(30, 13, 19, 13); c.lineTo(-19, 13); c.quadraticCurveTo(-28, 11, -31, -3); c.fill();
  c.fillStyle = "rgba(255,255,255,.85)"; c.fillRect(-30, -3, 65, 2.6);
  for (let r = 0; r < 3; r++) { c.fillStyle = isWon(s, job, r) ? "#ffe06a" : "rgba(0,0,0,.42)"; oval(c, -12 + r * 13, 5.5, 3.4); if (isWon(s, job, r)) { c.strokeStyle = "#fff"; c.lineWidth = 1; c.stroke(); } }
}
function lighthouse(c) {
  c.fillStyle = "#6c8a86"; oval(c, 0, 6, 28, 9); c.fillStyle = "#87a5a0"; oval(c, -4, 3, 20, 6);
  poly(c, [[-9, 2], [9, 2], [6, -42], [-6, -42]], "#fffdf6", "rgba(23,52,72,.4)", 1.2);
  for (const [a, b] of [[-8, -18], [-28, -37]]) poly(c, [[-9 + (a - 2) * -0.068, a], [9 + (a - 2) * 0.068, a], [9 + (b - 2) * 0.068, b], [-9 + (b - 2) * -0.068, b]], CORAL);
  box(c, -8, -52, 16, 11, 2, "#ffe58a", NAVY, 1.6); poly(c, [[-10, -52], [10, -52], [0, -62]], NAVY);
}
/** Uncle Crab, whose claws are his scissors. */
function crab(c, x, y, k, s, { mood = "", snip = 0, flip = 1 } = {}) {
  at(c, x, y, k, q => {
    q.lineCap = "round";
    for (const d of [-1, 1]) { // legs, arms and claws
      for (let i = 0; i < 3; i++) { q.strokeStyle = DEEP; q.lineWidth = 4; q.beginPath(); q.moveTo(d * 18, 6 + i * 3); q.quadraticCurveTo(d * (33 + i), 2 + i * 6, d * (34 - i * 3), 16 + i * 4); q.stroke(); }
      const up = mood === "good" ? -10 : 0;
      q.strokeStyle = CORAL; q.lineWidth = 6; q.beginPath(); q.moveTo(d * 20, -4); q.quadraticCurveTo(d * 36, -4, d * 37, -18 + up); q.stroke();
      at(q, d * 37, -24 + up, 1, z => {
        const open = 0.24 + 0.3 * snip;
        for (const e of [-1, 1]) { z.save(); z.rotate(e * open); z.fillStyle = e < 0 ? "#f0694a" : CORAL; z.strokeStyle = DEEP; z.lineWidth = 1.6; z.beginPath(); z.moveTo(0, 6); z.quadraticCurveTo(e * 14, -2, e * 3, -21); z.quadraticCurveTo(e * 1, -8, 0, 6); z.fill(); z.stroke(); z.restore(); }
      }, d * 0.35);
    }
    q.fillStyle = CORAL; q.strokeStyle = DEEP; q.lineWidth = 2; q.beginPath(); q.ellipse(0, 2, 28, 20, 0, 0, TAU); q.fill(); q.stroke();
    q.fillStyle = "#f58667"; oval(q, -7, -6, 14, 7, -0.25);
    q.fillStyle = "#ffd9c4"; oval(q, 0, 12, 15, 7);
    for (const d of [-1, 1]) { line(q, [[d * 9, -14], [d * 9, -22]], DEEP, 4); q.fillStyle = "#fff"; oval(q, d * 9, -23, 7); q.strokeStyle = DEEP; q.lineWidth = 1.4; q.stroke(); q.fillStyle = "#1c2a33"; oval(q, d * 9 + 1.5 * flip, -22 + (mood === "good" ? -1 : 0), 3.1); q.fillStyle = "#fff"; oval(q, d * 9 + 2.4, -23.4, 1); }
    q.strokeStyle = DEEP; q.lineWidth = 2.2; q.beginPath();
    if (mood === "bad") { q.moveTo(-6, 5); q.quadraticCurveTo(0, 1, 6, 5); } else { q.moveTo(-8, 1); q.quadraticCurveTo(0, mood === "good" ? 12 : 8, 8, 1); }
    q.stroke();
    if (s.hat === "non-la") { q.fillStyle = "#e9cf8c"; q.strokeStyle = "#a07d33"; q.lineWidth = 1.5; q.beginPath(); q.moveTo(-30, -27); q.quadraticCurveTo(-8, -40, 0, -52); q.quadraticCurveTo(8, -40, 30, -27); q.quadraticCurveTo(0, -21, -30, -27); q.fill(); q.stroke(); for (const v of [0.35, 0.65]) { q.beginPath(); q.moveTo(-30 * v, -52 + 25 * v); q.quadraticCurveTo(0, -48 + 28 * v, 30 * v, -52 + 25 * v); q.stroke(); } }
    else if (s.hat === "khan") { q.fillStyle = "#2f7fc4"; q.strokeStyle = "#1a5690"; q.lineWidth = 1.5; q.beginPath(); q.moveTo(-18, -27); q.quadraticCurveTo(0, -50, 18, -27); q.quadraticCurveTo(0, -33, -18, -27); q.fill(); q.stroke(); poly(q, [[17, -29], [30, -36], [28, -24]], "#2f7fc4", "#1a5690", 1.5); q.fillStyle = "#fff"; for (const [a, b] of [[-8, -34], [0, -38], [8, -34]]) oval(q, a, b, 1.7); }
    else { q.fillStyle = "#fff"; q.strokeStyle = NAVY; q.lineWidth = 1.6; q.beginPath(); q.ellipse(0, -38, 17, 8, 0, 0, TAU); q.fill(); q.stroke(); box(q, -14, -36, 28, 8, 3, "#fff", NAVY, 1.6); q.fillStyle = NAVY; q.fillRect(-13, -32.5, 26, 3); }
  }, 0, flip);
}

// ---------- card and buttons ----------
function cardBox(c, s, g) {
  const b = g.card, m = g.small, v = words(s), cw = m ? 46 : 84;
  shade(c, 9, 3, () => box(c, b.x, b.y, b.w, b.h, m ? 9 : 14, CREAM));
  rr(c, b.x + 3, b.y + 3, b.w - 6, b.h - 6, m ? 7 : 11); c.strokeStyle = "rgba(193,144,79,.75)"; c.lineWidth = 1.2; c.setLineDash([6, 4]); c.stroke(); c.setLineDash([]);
  crab(c, b.x + cw / 2 + (m ? 1 : 6), b.y + b.h * 0.62, m ? 0.52 : 0.98, s, { mood: v.tone, snip: s._snip ?? 0 });
  const x = b.x + cw + (m ? 4 : 16), dots = roundDots(s, g), right = dots.length ? dots[0].x - 6 : b.x + b.w - 10;
  const y = b.y + (m ? 12 : 20), icon = v.tone === "good" ? "✓" : v.tone === "bad" ? "!" : "?", col = v.tone === "good" ? GREEN : v.tone === "bad" ? BAD : NAVY, ir = m ? 6.5 : 10;
  c.fillStyle = col; oval(c, x + ir, y, ir); T(c, icon, x + ir, y + 0.5, { size: ir * 1.5, bold: true, align: "center", color: "#fff" });
  const lop = s.job === "free" ? "Lớp 7, 8" : `Lớp ${GRADE[s.job][s.round]}`, ls = m ? 8.5 : 12, lw = widthOf(c, lop, ls, true) + ls;
  const tx = x + ir * 2 + (m ? 4 : 8);
  const size = Tfit(c, title(s), tx, y + 0.5, right - tx - lw - 8, { size: m ? 12.5 : 19, bold: true, color: col });
  const lx = tx + widthOf(c, title(s), size, true) + 7;
  box(c, lx, y - ls * 0.8, lw, ls * 1.6, ls * 0.5, "#d9efe9", SEA, 1.1); T(c, lop, lx + lw / 2, y + 0.5, { size: ls, bold: true, align: "center", color: "#0f5d6c" });
  block(c, v.text, x, y + (m ? 9 : 14), b.x + b.w - x - (m ? 8 : 16), b.h - (m ? 25 : 40), { size: m ? 11 : 15.5 });
  for (const d of dots) { const on = d.i === s.round, won = isWon(s, s.job, d.i), r = d.w / 2; c.fillStyle = on ? CORAL : won ? GOLD : "#fff"; oval(c, d.x + r, d.y + r, r); c.strokeStyle = on ? DEEP : NAVY; c.lineWidth = 1.4; c.stroke(); T(c, won && !on ? "✓" : String(d.i + 1), d.x + r, d.y + r + 0.5, { size: r * 1.25, bold: true, align: "center", color: on ? "#fff" : NAVY }); }
}
const roundDots = (s, g) => (s.job === "free" ? [] : [0, 1, 2].map(i => { const d = g.small ? 18 : 26, gap = g.small ? 5 : 8; return { kind: "dot", i, x: g.card.x + g.card.w - (3 - i) * (d + gap) - (g.small ? 2 : 6), y: g.card.y + (g.small ? 4 : 8), w: d, h: d }; }));

/** What can be done right now by pressing a button: the same list feeds the scene and the panel. */
function acts(s) {
  const c = choices(s), out = [], add = (label, run, o = {}) => out.push({ label, run, ...o });
  if (s.job === "free") {
    for (const [k, t] of [["squares", "Ô vuông"], ["medians", "Trung tuyến"], ["altitudes", "Đường cao"]]) add(t, (q, api) => { q.show = q.show === k ? "none" : k; api.emit("param", { key: "show", value: q.show }, "param"); }, { on: s.show === k });
    add("Tam giác đều", equilateral);
    return out;
  }
  if (isSolved(s)) { add("Làm lại", (q, api) => begin(q, api, () => again(q))); add("Tiếp theo", (q, api) => begin(q, api, () => startRound(q, ...nextOf(q))), { primary: true }); }
  else if (c && canPick(s)) c.labels.forEach((t, i) => add(t, (q, api) => pick(q, api, i), { off: i === s.pick, choice: true }));
  else if (inRound(s, "tear", 0, 1)) {
    if (!s.tearing) add("Xé góc", snipIt, { primary: true, off: !canCut(s) });
    else if (canGlue(s)) add("Dán lại", (q, api) => { glue(q); q._from = {}; api.sync(); }, { primary: true });
    else add("Nhờ bác Cua xé", helpTear, { off: !!s._auto });
  } else if (inRound(s, "tear", 2)) { if (!s.lineUp) add("Kéo dây lên đỉnh A", liftLine, { primary: true }); }
  else if (canTest(s) || inRound(s, "patch", 0, 2) || inRound(s, "stay", 0, 1)) add(s.job === "patch" ? "Vá thử" : s.round ? "Dựng thang" : "Buộc thử", tryIt, { primary: true, off: !canTest(s) || !!s._test });
  else if (inRound(s, "rank", 1, 2)) { add("Xếp lại", (q, api) => { q.order = []; q.checked = false; api.sync(); }, { off: !s.order.length }); add("Đo thử", measureIt, { primary: true, off: s.order.length < 3 || s.checked }); }
  else if (s.job === "rope") add("Căng dây", pullIt, { primary: true, off: !canPull(s) });
  else if (inRound(s, "pour", 0)) add("Đổ giúp em", (q, api) => pourIt(q, api, [1, 2].find(i => !q.pours.includes(i))), { off: s.pours.length > 1 });
  else if (inRound(s, "pour", 2)) add("Dời giúp em", (q, api) => slideIt(q, api, [1, 2, 3].find(i => !q.moved.includes(i))), {});
  if (inRound(s, "rope", 0) && isSolved(s) && !s.pulled) out.unshift({ label: "Căng dây", run: pullIt });
  return out;
}
const HINTS = s => (inRound(s, "patch", 1) ? "Kéo đầu hai cột" : inRound(s, "rank", 0) ? "Kéo đầu cần C" : inRound(s, "pour", 1) ? "Kéo đỉnh A lên, xuống" : inRound(s, "stay", 2) ? "Kéo đầu ván" : inRound(s, "tear", 2) && s.lineUp ? "Kéo góc B và góc C vào hai chỗ trống" : "");
const adjustable = s => !isSolved(s) && (inRound(s, "patch", 0, 2) || inRound(s, "stay", 0, 1));
/** Buttons of the scene, with their places. */
function buttons(s, g) {
  const m = g.small, out = JOBS.map((job, i) => ({ kind: "tab", job, x: slotW(g) * i, y: 0, w: slotW(g), h: g.fh }));
  out.push(...roundDots(s, g));
  const list = acts(s), b = g.bar, y = b.y + (m ? 4 : 8), gap = m ? 5 : 12, pad = m ? 6 : 22;
  const chip = !isSolved(s) && s.pick >= 0 && !canPick(s), hint = !isSolved(s) && !list.length;
  let x0 = pad, x1 = g.w - pad;
  if (chip || hint) { const w = (x1 - x0) * (list.length || HINTS(s) ? 0.46 : 0.8); if (chip) out.push({ kind: "chip", dead: true, x: list.length || HINTS(s) ? x0 : (g.w - w) / 2, y, w, h: b.bh }); if (chip) x0 += w + gap; }
  if (hint && HINTS(s)) out.push({ kind: "hint", dead: true, x: x0, y, w: x1 - x0, h: b.bh });
  if (adjustable(s)) {
    const w = m ? 34 : 50, n = m ? 58 : 96;
    out.push({ kind: "minus", x: x0, y, w, h: b.bh, label: "−" }, { kind: "value", dead: true, x: x0 + w + 3, y, w: n, h: b.bh, label: s.job === "patch" ? `${s.deg}°` : `${s.len} m` }, { kind: "plus", x: x0 + w + n + 6, y, w, h: b.bh, label: "+" });
    x0 += 2 * w + n + 6 + gap;
  }
  const n = list.length, w = Math.min(m ? 170 : 270, (x1 - x0 - gap * (n - 1)) / Math.max(1, n)), start = chip || adjustable(s) ? x1 - n * w - (n - 1) * gap : (x0 + x1 - n * w - (n - 1) * gap) / 2;
  list.forEach((a, i) => out.push({ kind: "act", i, ...a, x: start + i * (w + gap), y, w, h: b.bh }));
  return out;
}
function barBox(c, s, g) {
  const b = g.bar;
  c.fillStyle = grad(c, b.y, g.h, "#1d4a66", "#123247"); c.fillRect(0, b.y, g.w, g.h - b.y);
  rope(c, [[-4, b.y], [g.w + 4, b.y]], g.small ? 4 : 6);
  T(c, footnote(s), g.w / 2, g.h - b.foot / 2 + (g.small ? 1 : 2), { size: Math.min(g.small ? 8.5 : 12, (g.w - 12) / footnote(s).length * 2.02), align: "center", color: "#cfe6ea" });
  for (const q of buttons(s, g)) {
    if (["tab", "dot"].includes(q.kind)) continue;
    const down = s._press === q.kind + (q.i ?? ""), hot = s._hot === q.kind + (q.i ?? "") && !q.off, r = g.small ? 9 : 14, dy = down ? 1.5 : 0;
    if (q.kind === "chip") { box(c, q.x, q.y, q.w, q.h, r, "rgba(255,255,255,.12)", "rgba(255,255,255,.4)"); block(c, `Em đoán: ${choices(s).labels[s.pick]}`, q.x + 6, q.y, q.w - 12, q.h, { size: g.small ? 10.5 : 15, bold: true, color: "#fff", center: true }); continue; }
    if (q.kind === "hint") { block(c, HINTS(s), q.x + 4, q.y, q.w - 8, q.h, { size: g.small ? 11 : 16, bold: true, color: "#ffe39a", center: true }); continue; }
    if (q.kind === "value") { box(c, q.x, q.y, q.w, q.h, r, "#0c2738", "#5f8ba0"); T(c, q.label, q.x + q.w / 2, q.y + q.h / 2 + 0.5, { size: g.small ? 15 : 22, bold: true, align: "center", color: "#ffe39a" }); continue; }
    c.save(); if (q.off) c.globalAlpha = 0.42;
    const fill = q.primary ? grad(c, q.y, q.y + q.h, "#ef6a48", "#cf4123") : q.on ? "#ffe39a" : hot ? "#fff" : grad(c, q.y, q.y + q.h, "#fffdf6", "#f1e4c8");
    if (!q.off && !down) box(c, q.x, q.y + 3, q.w, q.h, r, q.primary ? "#7e2410" : "#a98c57");
    box(c, q.x, q.y + dy, q.w, q.h, r, fill, hot ? GOLD : "rgba(20,50,70,.35)", hot ? 2 : 1);
    const label = q.choice && q.off ? `✗ ${q.label}` : q.on ? `✓ ${q.label}` : q.label;
    block(c, label, q.x + 5, q.y + dy, q.w - 10, q.h, { size: q.kind === "act" ? (g.small ? 12 : 17) : g.small ? 18 : 26, bold: true, color: q.primary ? "#fff" : NAVY, center: true });
    c.restore();
  }
}

/** A sheet of paper pinned to the pier: the work bench on the right. */
function bench(c, g, x, y, w, h) {
  const m = g.small;
  shade(c, 8, 3, () => box(c, x, y, w, h, m ? 6 : 10, "rgba(255,252,243,.93)"));
  rr(c, x + (m ? 3 : 6), y + (m ? 3 : 6), w - (m ? 6 : 12), h - (m ? 6 : 12), m ? 4 : 7); c.strokeStyle = "rgba(31,143,163,.28)"; c.lineWidth = 1; c.stroke();
  for (const [a, b] of [[x + (m ? 7 : 13), y + (m ? 7 : 13)], [x + w - (m ? 7 : 13), y + (m ? 7 : 13)]]) { c.fillStyle = DEEP; oval(c, a, b + 1, m ? 2.6 : 5); c.fillStyle = CORAL; oval(c, a, b, m ? 2.4 : 4.6); c.fillStyle = "rgba(255,255,255,.6)"; oval(c, a - 1, b - 1, m ? 0.8 : 1.5); }
}

// ---------- job 1: tear ----------
function tearGeo(g) {
  const S = g.stage, m = g.small, lw = S.w * (m ? 0.57 : 0.6), pad = m ? 15 : 26;
  const u = Math.min((lw - 2 * pad) / W, (S.h - 2 * pad) / H), gx = S.x + pad + (lw - 2 * pad - u * W) / 2, gy = S.y + S.h / 2 + (u * H) / 2;
  const rx = S.x + lw, rw = S.w - lw;
  return { u, rx, rw, O: [rx + rw / 2, S.y + S.h * (m ? 0.68 : 0.7)], cap: Math.min(rw / 2 - (m ? 15 : 34), S.h * 0.46), P: ([x, y]) => [gx + x * u, gy - y * u], inv: p => [(p.x - gx) / u, (gy - p.y) / u] };
}
/** The piece torn from corner i of P (px): a wedge with straight sides and a ragged edge, always inside the sail. */
function wedge(P, i, cap) {
  const p = P[i], q = P[(i + 1) % 3], r = P[(i + 2) % 3];
  let a0 = Math.atan2(q[1] - p[1], q[0] - p[0]), ang = wrapA(Math.atan2(r[1] - p[1], r[0] - p[0]) - a0);
  if (ang < 0) { a0 += ang; ang = -ang; }
  const R = Math.max(4, Math.min(cap, 0.46 * Math.min(dist(p, q), dist(p, r)))), L = dist(q, r) || 1;
  const n = [(r[1] - q[1]) / L, -(r[0] - q[0]) / L], h = (q[0] - p[0]) * n[0] + (q[1] - p[1]) * n[1];
  const N = Math.max(4, Math.round((ang * R) / 9)), edge = [];
  for (let k = 0; k <= N; k++) {
    const f = (ang * k) / N, along = Math.cos(a0 + f) * n[0] + Math.sin(a0 + f) * n[1], reach = Math.abs(along) > 1e-6 ? h / along : Infinity;
    edge.push([f, Math.max(3, Math.min(R * (1 - (k % N ? rnd(k, i) * 0.07 : 0)), (reach > 0 ? reach : Infinity) * 0.88))]);
  }
  return { i, p, a0, ang, R, edge };
}
const wedgePts = (w, at0, rot = 0) => [at0, ...w.edge.map(([f, r]) => polar(at0, r, w.a0 + rot + f))];
function drawWedge(c, w, at0, rot, { lift = 0, dash = false, alpha = 1, text, size = 12, fill } = {}) {
  const pts = wedgePts(w, at0, rot);
  c.save(); c.globalAlpha *= alpha;
  shade(c, 3 + lift * 9, 1 + lift * 5, () => poly(c, pts, fill ?? tint(c, w.i)));
  poly(c, pts, null, "#fff", 1.6);
  if (dash) line(c, pts.slice(1), INK, 1.8, [5, 4]);
  if (text) { // the number or letter sits inside when there is room for it
    const r = w.R * 0.62, a = w.a0 + rot + w.ang / 2, room = 2 * r * Math.tan(Math.min(1.2, w.ang / 2)), tw = widthOf(c, text, size, true);
    if (room > tw * Math.abs(Math.sin(a)) + size * 1.3 * Math.abs(Math.cos(a))) { const [x, y] = polar(at0, w.ang > 2 ? w.R * 0.42 : r, a); T(c, text, x, y, { size, bold: true, align: "center", color: "#fff", halo: DARK[w.i] }); }
  }
  c.restore();
}
/** Turn that lays piece w beside those already at the peg; they are stacked from the right-hand rope upwards. */
const laidRot = (w, before) => wrapA(-(before + w.ang) - w.a0);
function sailBody(P, ws, off) { // walks A → B → C; the torn edge is followed from the side that comes first
  return P.flatMap((p, i) => {
    if (!off(i)) return [p];
    const e = wedgePts(ws[i], p).slice(1), prev = P[(i + 2) % 3];
    return dist(e[0], prev) < dist(e.at(-1), prev) ? e : e.reverse();
  });
}
function drawTear(c, s, g) {
  const z = tearGeo(g), m = g.small, live = canShape(s), P = points(s).map(z.P), ws = [0, 1, 2].map(i => wedge(P, i, z.cap)), G = centre(P);
  const meas = measure(s), shown = anglesOf(meas), all = s.torn.length === 3, solved = isSolved(s);
  // the peg and the rope where the corners are put together
  bench(c, g, z.rx, g.stage.y + (m ? 0 : 4), z.rw, g.stage.h - (m ? 2 : 10));
  const O = z.O, span = z.rw / 2 - (m ? 6 : 14), grow = all ? ease((s._line - 0.35) / 0.6) : 0;
  rope(c, [O, [O[0] + span, O[1]]], m ? 3.5 : 5);
  if (grow > 0) rope(c, [O, [O[0] - span * grow, O[1]]], m ? 3.5 : 5);
  if (!s.torn.length && !solved) T(c, "?", O[0], O[1] - z.cap * 0.45, { size: z.cap * 0.62, bold: true, align: "center", color: "rgba(31,143,163,.32)" });
  if (!s.torn.length) T(c, "Ghép góc ở đây", O[0], O[1] + (m ? 16 : 26), { size: m ? 10 : 14, bold: true, align: "center", color: NAVY, halo: "#fffcf3" });
  const arc = Math.max(...ws.map(w => w.R)) + (m ? 6 : 10);
  if (solved && grow > 0.98) { c.strokeStyle = GREEN; c.lineWidth = m ? 2 : 3; c.beginPath(); c.arc(O[0], O[1], arc, Math.PI, 0); c.stroke(); pill(c, "góc bẹt", O[0], O[1] - arc, m ? 10 : 14, { color: GREEN }); }
  // the sail
  const off = i => s.tearing && (!solved || true) && s.torn.includes(i) || s._drag?.kind === "corner" && s._drag.i === i || s._home?.i === i;
  if (solved) { cloth(c, P, s); ws.forEach((w, i) => drawWedge(c, w, P[i], 0, { alpha: 0.95 })); }
  else { cloth(c, sailBody(P, ws, off), s); ws.forEach((w, i) => { if (off(i)) return; const jig = s.tearing ? 1 + Math.sin(s._clock * 5 + i * 2) : 0; drawWedge(c, w, s.tearing ? outward(P[i], G, (m ? 3 : 6) + jig) : P[i], 0, { dash: true, lift: s.tearing ? 0.5 : 0 }); }); }
  // the corners at the peg
  let before = 0;
  for (const i of s.torn) {
    const w = ws[i], f = s._from[i], t = f ? ease(f.t) : 1, rot = laidRot(w, before);
    drawWedge(c, w, f ? mixP([f.x, f.y], O, t) : O, f ? f.rot + wrapA(rot - f.rot) * t : rot, { lift: 1 - t, text: `${num(shown[i], 4)}°`, size: m ? 10.5 : 15 });
    before += w.ang;
  }
  if (s._home) { const w = ws[s._home.i], t = ease(s._home.t); drawWedge(c, w, mixP([s._home.x, s._home.y], P[w.i], t), s._home.rot * (1 - t), { lift: 1 - t }); }
  if (s._drag?.kind === "corner") { const w = ws[s._drag.i]; drawWedge(c, w, [s._drag.x + s._drag.ox, s._drag.y + s._drag.oy], cornerTurn(s, z, w), { lift: 1 }); }
  c.fillStyle = NAVY; oval(c, O[0], O[1], m ? 5 : 7); T(c, "O", O[0] + (m ? 0 : 0), O[1] + (m ? 13 : 19), { size: s.torn.length ? (m ? 11 : 14) : 0.1, bold: true, align: "center", color: NAVY });
  if (s.torn.length) { const bits = s.torn.map(i => `${num(shown[i], 4)}°`).join(" + ") + (all ? " = 180°" : " + …"); Tfit(c, bits, O[0], O[1] + (m ? 28 : 44), z.rw - 8, { size: m ? 13 : 21, bold: true, align: "center", color: all ? GREEN : NAVY, halo: "rgba(230,245,242,.95)" }); }
  if (s.tearing && !s.torn.length && !s._drag && !s._auto) { const a = outward(P[2], G, 0), k = 0.5 + 0.5 * Math.sin(s._clock * 3); line(c, [mixP(a, O, 0.24), mixP(a, O, 0.66 + 0.05 * k)], CORAL, m ? 2 : 3, [7, 6]); }
  if (inRound(s, "tear", 1)) tryLog(c, s, g, z);
  if (live) P.forEach((p, i) => knob(c, outward(p, G, g.kr * 0.5), g.kr, NAMES[i], i, { hot: s._drag?.kind === "vertex" ? s._drag.i === i : s._hot === `vertex${i}` }));
  else P.forEach((p, i) => { if (!off(i)) letter(c, outward(p, G, m ? 13 : 24), NAMES[i], i, m ? 13 : 18); });
}
function cornerTurn(s, z, w) { // turns into place while it comes near the peg
  const x = s._drag.x + s._drag.ox, y = s._drag.y + s._drag.oy, meas = measure(s).angles, before = s.torn.reduce((a, i) => a + rad(meas[i]), 0);
  return laidRot(w, before) * ease(1 - (dist([x, y], z.O) - z.cap * 0.3) / (z.cap * 2.2));
}
function tryLog(c, s, g, z) {
  const m = g.small, size = m ? 10 : 14, h = size * 1.9, y = g.stage.y + (m ? 13 : 34);
  ["big", "flat"].forEach((k, i) => {
    const on = s.seen.includes(k), w = z.rw / 2 - (m ? 8 : 17), x = z.rx + (m ? 6 : 14) + i * (w + (m ? 4 : 6));
    box(c, x, y, w, h, 6, on ? "#dff3e6" : "rgba(255,250,240,.85)", on ? GREEN : "#7a9aa3");
    Tfit(c, `${k === "big" ? "Thật to" : "Thật dẹt"}: ${on ? "180°" : "?"}`, x + w / 2, y + h / 2 + 0.5, w - 6, { size, bold: true, align: "center", color: on ? GREEN : NAVY });
  });
}

// why: the parallel through A
function whyGeo(g) {
  const S = g.stage, m = g.small, k = 1 / Math.tan(rad(PROOF.b)) + 1 / Math.tan(rad(PROOF.c));
  const top = S.y + (m ? 26 : 46), base = S.y + S.h - (m ? 22 : 36), h = Math.min(base - top, (S.w * 0.86) / k), y0 = base, bw = h * k;
  const x0 = S.x + (S.w - bw) / 2, A = [x0 + h / Math.tan(rad(PROOF.b)), y0 - h], P = [A, [x0, y0], [x0 + bw, y0]];
  return { P, h, cap: Math.min(h * 0.42, m ? 54 : 120), y0: y0 - h * 0.3, x0: S.x + 6, x1: S.x + S.w - 6 };
}
/** Turn of the copy of angle who when it lies in a slot (0 left, 1 right of A), aligned to the rope. */
const slotTurn = (w, slot) => wrapA(slot ? -w.a0 : Math.PI - w.ang - w.a0);
function drawWhy(c, s, g) {
  const z = whyGeo(g), m = g.small, [A, B, C] = z.P, ws = [0, 1, 2].map(i => wedge(z.P, i, z.cap)), done = isSolved(s);
  cloth(c, z.P, s);
  const y = s._drag?.kind === "rope" ? clamp(s._drag.y, A[1], z.y0) : mix(z.y0, A[1], ease(s._up));
  // empty places beside angle A
  if (s.lineUp && s._up > 0.95) for (const k of [0, 1]) if (s.slots[k] < 0) {
    const near = s._drag?.kind === "copy" && s._drag.slot === k, a = k ? [0, rad(PROOF.c)] : [Math.PI - rad(PROOF.b), Math.PI];
    c.beginPath(); c.moveTo(A[0], A[1]); c.arc(A[0], A[1], z.cap, a[0], a[1]); c.closePath(); c.fillStyle = near ? "rgba(255,226,140,.85)" : "rgba(255,250,240,.75)"; c.fill(); c.strokeStyle = NAVY; c.lineWidth = 1.8; c.setLineDash([5, 4]); c.stroke(); c.setLineDash([]);
    T(c, "?", ...polar(A, z.cap * 0.68, (a[0] + a[1]) / 2), { size: m ? 14 : 22, bold: true, align: "center" });
  }
  ws.forEach((w, i) => drawWedge(c, w, z.P[i], 0, { text: NAMES[i], size: m ? 13 : 20 }));
  s.slots.forEach((who, k) => {
    if (who < 1) return;
    const w = ws[who], f = s._from[who], t = f ? ease(f.t) : 1, rot = slotTurn(w, k), good = fits(s, k);
    drawWedge(c, w, f ? mixP([f.x, f.y], A, t) : A, f ? mix(f.rot, rot, t) : rot, { lift: 1 - t, text: NAMES[who], size: m ? 13 : 20, alpha: good ? 1 : 0.88 });
    if (t >= 1 && !good) { const a = k ? rad(PROOF.c) : Math.PI - rad(PROOF.b); line(c, [A, polar(A, z.cap * 1.12, a)], BAD, 3, [6, 4]); pill(c, "không khít", ...polar(A, z.cap * 1.05, k ? 0.12 : Math.PI - 0.12), m ? 9.5 : 13, { color: BAD, align: k ? "left" : "right", area: g.stage }); }
  });
  rope(c, [[z.x0, y], [z.x1, y]], m ? 3.5 : 5);
  T(c, "x", z.x0 + (m ? 9 : 14), y - (m ? 11 : 17), { size: m ? 12 : 17, bold: true, align: "center", halo: "rgba(230,245,242,.9)" }); T(c, "y", z.x1 - (m ? 9 : 14), y - (m ? 11 : 17), { size: m ? 12 : 17, bold: true, align: "center", halo: "rgba(230,245,242,.9)" });
  if (!s.lineUp) for (const x of [z.x0 + (m ? 30 : 60), z.x1 - (m ? 30 : 60)]) knob(c, [x, y], g.kr * 0.9, "", 9, { hot: s._hot === "rope" || s._drag?.kind === "rope", arrows: Math.PI / 2 });
  if (done) { c.strokeStyle = GREEN; c.lineWidth = m ? 2 : 3; c.beginPath(); c.arc(A[0], A[1], z.cap + (m ? 5 : 8), 0, Math.PI); c.stroke(); pill(c, "góc bẹt", A[0], A[1] + z.cap + (m ? 8 : 14), m ? 10 : 15, { color: GREEN }); }
  if (s._drag?.kind === "copy") { const w = ws[s._drag.i], [x, y1] = [s._drag.x + s._drag.ox, s._drag.y + s._drag.oy]; drawWedge(c, w, [x, y1], s._drag.rot ?? 0, { lift: 1, text: NAMES[w.i], size: m ? 13 : 20 }); }
  letter(c, [A[0], A[1] - (m ? 13 : 22)], "A", 0, m ? 14 : 20); letter(c, [B[0] - (m ? 4 : 8), B[1] + (m ? 12 : 20)], "B", 1, m ? 14 : 20); letter(c, [C[0] + (m ? 4 : 8), C[1] + (m ? 12 : 20)], "C", 2, m ? 14 : 20);
}

// ---------- job 2: patch ----------
/** The triangle with base angles b and c (degrees), as large as fits in the box; more: extra room right of C as a share of the base. */
function fitBase(b, c, bx, more = 0) {
  const kb = 1 / Math.tan(rad(b)), kc = 1 / Math.tan(rad(c)), h1 = 1 / (kb + kc), ax = h1 * kb, lo = Math.min(0, ax), hi = Math.max(1 + more, ax);
  const k = Math.min(bx.w / (hi - lo), bx.h / h1), x0 = bx.x + (bx.w - (hi - lo) * k) / 2 - lo * k, y0 = bx.y + bx.h - Math.max(0, bx.h - h1 * k) / 2;
  return [[x0 + ax * k, y0 - h1 * k], [x0, y0], [x0 + k, y0]];
}
function patchGeo(s, g) {
  const S = g.stage, m = g.small, q = patchOf(s), lw = S.w * 0.6, ext = s.round === 2;
  const P = fitBase(q.b, q.c, { x: S.x + (m ? 18 : 40), y: S.y + (m ? 20 : 34), w: lw - (m ? 28 : 70), h: S.h - (m ? 42 : 76) }, ext ? 0.42 : 0);
  const rw = S.w - lw, w = wedge(P, 0, rw / 2 - (m ? 16 : 34)), R = ext ? Math.min(rw / 2 - (m ? 16 : 34), (P[2][0] - P[1][0]) * 0.4) : w.R;
  const spot = ext ? P[2] : P[0], from = ext ? -rad(s.deg) : rad(q.c); // canvas direction where the patch begins
  return { q, P, w, R, ext, spot, from, rw, F: [S.x + lw + rw / 2, S.y + S.h * (m ? 0.66 : 0.68)], end: Math.max(24, R + (m ? 0 : 0)) };
}
function drawFan(c, p, R, a0, open, { lift = 0, alpha = 1, hot = false } = {}) { // open in radians, clockwise from a0
  c.save(); c.globalAlpha = alpha;
  shade(c, 4 + lift * 8, 2 + lift * 4, () => { c.beginPath(); c.moveTo(...p); c.arc(p[0], p[1], R, a0, a0 + open); c.closePath(); c.fillStyle = hot ? "#ee6c4e" : FILL[0]; c.fill(); });
  c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1.3;
  for (let a = rad(15); a < open - 0.02; a += rad(15)) { c.beginPath(); c.moveTo(...p); c.lineTo(...polar(p, R, a0 + a)); c.stroke(); }
  c.beginPath(); c.moveTo(...p); c.arc(p[0], p[1], R, a0, a0 + open); c.closePath(); c.strokeStyle = "#fff"; c.lineWidth = 2; c.stroke();
  c.restore();
}
function drawPatch(c, s, g) {
  const z = patchGeo(s, g), m = g.small, { q, P, w } = z, [A, B, C] = P, fs = m ? 12 : 17, done = isSolved(s), S = g.stage;
  bench(c, g, z.F[0] - z.rw / 2, S.y + (m ? 0 : 4), z.rw, S.h - (m ? 2 : 10));
  T(c, "Miếng vá", z.F[0], S.y + (m ? 15 : 34), { size: m ? 10.5 : 15, bold: true, align: "center", color: "#48626e" });
  if (z.ext) rope(c, [C, [C[0] + (C[0] - B[0]) * 0.42, C[1]]], m ? 3.5 : 5);
  cloth(c, z.ext ? P : sailBody(P, [w, w, w], i => i === 0), s);
  const known = z.ext ? [0, 1] : [1, 2];
  for (const i of known) {
    const r = Math.min(m ? 26 : 46, 0.3 * Math.min(dist(P[i], P[(i + 1) % 3]), dist(P[i], P[(i + 2) % 3]))), right = q.known[i - known[0]] === 90, a = sector(c, P, i, r, { right }), half = rad(q.known[i - known[0]]) / 2;
    T(c, `${q.known[i - known[0]]}°`, ...polar(P[i], Math.max(r + fs * 1.05, (fs * 1.1) / Math.sin(Math.min(1.3, half))), a), { size: fs, bold: true, align: "center", color: DARK[i], halo: "rgba(255,250,235,.95)" });
  }
  // the patch flies to its place, and shows a gap or an overlap there
  const t = s._test ? ease(s._test.t) : s.tried ? 1 : s._fan, open = rad(s._deg), need = rad(q.need);
  const p = mixP(z.F, z.spot, t), a0 = mix(-open, z.ext ? -open : z.from, t);
  if (z.ext && t < 1) { c.strokeStyle = NAVY; c.lineWidth = 1.8; c.setLineDash([5, 4]); c.beginPath(); c.arc(C[0], C[1], z.R * 0.5, -need, 0); c.stroke(); c.setLineDash([]); T(c, "?", ...polar(C, z.R * 0.5 + fs * 0.9, -need / 2), { size: fs * 1.3, bold: true, align: "center" }); }
  if (!z.ext && t < 1) line(c, [polar(A, w.R, rad(q.c)), A, polar(A, w.R, Math.PI - rad(q.b))], "rgba(23,52,72,.45)", 1.4, [4, 5]);
  if (!z.ext && t < 1) T(c, "?", ...polar(A, w.R * 0.45, (rad(q.c) + Math.PI - rad(q.b)) / 2), { size: fs * 1.7, bold: true, align: "center", color: DARK[0], halo: "rgba(255,250,235,.95)" });
  drawFan(c, p, z.R, a0, open, { lift: Math.sin(Math.PI * t), hot: s._drag?.kind === "fan" });
  if (t >= 1 && !done && Math.abs(open - need) > 0.02) {
    const s0 = z.ext ? -need : z.from + Math.min(open, need), s1 = z.ext ? -open : z.from + Math.max(open, need), lo = Math.min(s0, s1), hi = Math.max(s0, s1), gap = open < need;
    c.beginPath(); c.moveTo(...z.spot); c.arc(z.spot[0], z.spot[1], z.R, lo, hi); c.closePath(); c.fillStyle = gap ? "rgba(21,56,79,.18)" : "rgba(120,20,0,.45)"; c.fill(); c.strokeStyle = BAD; c.lineWidth = 2; c.setLineDash([5, 4]); c.stroke(); c.setLineDash([]);
    pill(c, gap ? "hở" : "chờm", ...(z.ext ? polar(z.spot, z.R + (m ? 13 : 22), -0.75) : polar(z.spot, z.R + (m ? 12 : 22), (lo + hi) / 2)), m ? 10 : 15, { color: BAD, area: g.stage });
  }
  if (t < 0.05) { // at the bench: open it like a fan
    const tip = polar(z.F, Math.max(z.R, m ? 36 : 60) + (m ? 6 : 8), -open), txt = [z.F[0], z.F[1] + (m ? 17 : 28)];
    line(c, [z.F, [z.F[0] + z.R + 10, z.F[1]]], NAVY, m ? 3 : 4);
    line(c, [z.F, tip], NAVY, 2);
    pill(c, `mở ${s.deg}°`, ...txt, m ? 13 : 19, { color: DARK[0] });
    knob(c, tip, g.kr, "", 0, { hot: s._drag?.kind === "fan" || s._hot === "fan", arrows: -open + Math.PI / 2 });
  }
  if (t >= 1 && !s._drag) { // the empty bench now shows what the tried number adds up to
    const total = z.ext ? 180 : q.b + q.c + s.deg, sumText = !z.ext ? `${q.b}° + ${q.c}° + ${s.deg}° = ${total}°` : done ? `${q.c}° + ${s.deg}° = 180°` : "", w0 = z.rw - (m ? 14 : 30), y0 = S.y + S.h * 0.42;
    if (sumText) Tfit(c, sumText, z.F[0], y0, w0, { size: m ? 14 : 22, bold: true, align: "center", color: done ? GREEN : BAD });
    if (!done) block(c, "Chạm miếng vá để lấy về, hoặc bấm − +", z.F[0] - w0 / 2, y0 + (m ? 12 : 24), w0, m ? 40 : 70, { size: m ? 10.5 : 15, center: true, color: "#48626e" });
    else block(c, z.ext ? "góc C và góc ngoài ACx kề bù" : "góc B + góc C + góc A", z.F[0] - w0 / 2, y0 + (m ? 10 : 20), w0, m ? 32 : 50, { size: m ? 10.5 : 15, center: true, color: "#48626e" });
  }
  if (t >= 1) { const o = z.ext ? -open / 2 : z.from + open / 2; T(c, `${s.deg}°`, ...polar(z.spot, z.R * (open > 1 ? 0.55 : 0.68), o), { size: m ? 12 : 19, bold: true, align: "center", color: "#fff", halo: DARK[0] }); }
  const G = centre(P);
  letter(c, z.ext || t >= 1 ? outward(A, G, m ? 13 : 22) : outward(A, G, m ? 2 : 4), "A", 0, m ? 13 : 19); letter(c, [B[0] - (m ? 5 : 10), B[1] + (m ? 11 : 19)], "B", 1, m ? 13 : 19); letter(c, [C[0] + (z.ext ? 0 : m ? 5 : 10), C[1] + (m ? 11 : 19)], "C", 2, m ? 13 : 19);
  if (z.ext) T(c, "x", C[0] + (C[0] - B[0]) * 0.42, C[1] + (m ? 11 : 19), { size: m ? 13 : 19, bold: true, align: "center" });
}
function twinGeo(s, g, beta = s._beta, gamma = s._gamma) {
  const S = g.stage, bw = Math.min(S.w * 0.4, S.h * 0.86), y = S.y + S.h - (g.small ? 20 : 34), B = [S.x + (S.w - bw) / 2, y], C = [B[0] + bw, y], L = bw * 0.42;
  return { bw, B, C, L, hb: polar(B, L, -rad(beta)), hc: polar(C, L, Math.PI + rad(gamma)), long: S.w + S.h };
}
function drawTwin(c, s, g) {
  const z = twinGeo(s, g), m = g.small, S = g.stage, { B, C } = z, top = 180 - s._beta - s._gamma, asked = s.pick >= 0, fs = m ? 12 : 18;
  c.save(); rr(c, S.x, S.y, S.w, S.h, 8); c.clip();
  let A = null;
  if (top > 0.01) { const h = z.bw / (1 / Math.tan(rad(s._beta)) + 1 / Math.tan(rad(s._gamma))); A = [B[0] + h / Math.tan(rad(s._beta)), B[1] - h]; if (h < 9000) cloth(c, [A, B, C], s, { stitch: false }); }
  rope(c, [[S.x, B[1]], [S.x + S.w, B[1]]], m ? 3.5 : 5);
  for (const [p, a, i] of [[B, -rad(s._beta), 1], [C, Math.PI + rad(s._gamma), 2]]) {
    const v = i === 1 ? s.beta : s.gamma, flat = i === 1 ? 0 : Math.PI, r = m ? 24 : 42;
    if (v === 90) { const e = r * 0.72, d = i === 1 ? 1 : -1; poly(c, [p, [p[0] + d * e, p[1]], [p[0] + d * e, p[1] - e], [p[0], p[1] - e]], tint(c, i), "#fff", 1.6); }
    else { c.beginPath(); c.moveTo(...p); c.arc(p[0], p[1], r, Math.min(a, flat), Math.max(a, flat)); c.closePath(); c.fillStyle = tint(c, i); c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 1.6; c.stroke(); }
    bamboo(c, p, polar(p, z.long, a), m ? 5 : 8);
  }
  c.restore();
  const deg90 = v => (v === 90 ? "90° (vuông)" : v > 90 ? `${v}° (tù)` : `${v}°`);
  pill(c, deg90(s.beta), B[0] - (m ? 16 : 30), B[1] - (m ? 12 : 22), fs, { color: DARK[1], align: "right", area: S }); pill(c, deg90(s.gamma), C[0] + (m ? 16 : 30), C[1] - (m ? 12 : 22), fs, { color: DARK[2], align: "left", area: S });
  letter(c, [B[0], B[1] + (m ? 12 : 20)], "B", 1, m ? 14 : 20); letter(c, [C[0], C[1] + (m ? 12 : 20)], "C", 2, m ? 14 : 20);
  if (asked) {
    const t = twinTop(s), inside = A && A[1] > S.y + (m ? 22 : 40);
    if (inside) { sector(c, [A, B, C], 0, Math.min(m ? 22 : 38, z.bw * 0.3)); pill(c, `góc A = ${t}°`, A[0], A[1] - (m ? 13 : 24), fs, { color: DARK[0], area: S }); }
    else pill(c, t > 0 ? `góc A = ${t}°, ở cao ngoài hình` : t === 0 ? "góc A = 0°: không có đỉnh A" : "Hai cột xòe ra: không có đỉnh A", S.x + S.w / 2, S.y + (m ? 11 : 20), fs, { color: DARK[0], area: S });
    for (const [p, i, a] of [[z.hb, 1, -rad(s._beta)], [z.hc, 2, Math.PI + rad(s._gamma)]]) knob(c, p, g.kr, "", i, { hot: s._drag?.i === i || s._hot === `pole${i}`, arrows: a + Math.PI / 2 });
  }
}

// ---------- job 3: rank ----------
function craneGeo(s, g, boom = s._boom) {
  const S = g.stage, m = g.small, padY = m ? 26 : 46, u = Math.min((S.w - (m ? 36 : 120)) / 8.7, (S.h - padY - (m ? 24 : 40)) / 4.15);
  const A = [S.x + (S.w - 8.5 * u) / 2 + 3.5 * u, S.y + S.h - (m ? 26 : 42)];
  return { u, A, B: [A[0] + CRANE.ab * u, A[1]], C: polar(A, CRANE.ac * u, -rad(boom)) };
}
function drawCrane(c, s, g) {
  const z = craneGeo(s, g), m = g.small, { A, B, C } = z, P = [A, B, C], t = crane(s), asked = s.pick >= 0, fs = m ? 11.5 : 17, G = centre(P);
  const shown = shownAngles(t.angles, t.angles.findIndex(a => a === 90)), top = largestOf(t), long = longestOf(t);
  c.fillStyle = "rgba(255,250,240,.55)"; poly(c, P, "rgba(255,250,240,.55)");
  box(c, A[0] - z.u * 0.5, A[1] + 2, CRANE.ab * z.u + z.u, m ? 9 : 15, 4, WOOD, "#7d4c22");
  P.forEach((p, i) => sector(c, P, i, Math.min(m ? 20 : 34, 0.3 * dist(p, P[(i + 1) % 3]), 0.3 * dist(p, P[(i + 2) % 3])), { right: i === 0 && s.boom === 90 }));
  rope(c, [B, C], m ? 3.5 : 5);
  if (asked && long === 0) line(c, [B, C], GOLD, m ? 3 : 5);
  bamboo(c, A, C, m ? 8 : 13);
  line(c, [A, B], long === 2 && asked ? GOLD : "#7d4c22", m ? 4 : 6);
  c.fillStyle = "#6d7f86"; oval(c, A[0], A[1], m ? 7 : 11); c.fillStyle = "#dfe9ea"; oval(c, A[0], A[1], m ? 3 : 5);
  const side = (i, text, p, align = "center") => pill(c, text, ...p, fs, { color: DARK[i], crown: asked && long === i, align, area: g.stage });
  const nAC = polar(mid(A, C), m ? 15 : 26, -rad(s._boom) - Math.PI / 2);
  side(1, `AC ${num(CRANE.ac)} m`, nAC, s._boom < 80 ? "right" : "center");
  side(2, `AB ${num(CRANE.ab)} m`, [mid(A, B)[0], A[1] + (m ? 18 : 30)]);
  if (asked) side(0, `BC ${about(t.sides[0], 2)} m`, outward(mid(B, C), A, m ? 14 : 26), "left");
  const ang = (i, p, align) => pill(c, asked ? `${i < 2 ? `${NAMES[i]} ` : ""}${num(shown[i], 4)}°` : NAMES[i], ...p, fs, { color: DARK[i], crown: asked && top === i, align, area: g.stage });
  ang(0, [A[0] - (m ? 12 : 20), A[1] - (m ? 12 : 20)], "right"); ang(1, [B[0] + (m ? 8 : 14), B[1] - (m ? 1 : 2)], "left");
  const up = outward(C, G, g.kr + (m ? 13 : 24)); ang(2, [C[0], Math.min(up[1], C[1] - g.kr - (m ? 9 : 14))], "center");
  if (asked) knob(c, C, g.kr, "C", 2, { hot: s._drag?.kind === "boom" || s._hot === "boom", arrows: -rad(s._boom) + Math.PI / 2 });
}
function rankGeo(s, g) {
  const S = g.stage, m = g.small, t = ranked(s), lw = S.w * 0.56;
  const P = fitBase(t.angles[1], t.angles[2], { x: S.x + (m ? 26 : 56), y: S.y + (m ? 24 : 42), w: lw - (m ? 62 : 118), h: S.h - (m ? 48 : 90) });
  return { t, P, G: centre(P), lw, rx: S.x + lw + (m ? 2 : 10), rw: S.w - lw - (m ? 2 : 10) };
}
const sideMid = (P, i) => mid(P[(i + 1) % 3], P[(i + 2) % 3]);
function drawRank(c, s, g) {
  const z = rankGeo(s, g), m = g.small, S = g.stage, { P, G, t } = z, bySide = s.round === 1, fs = m ? 12 : 17;
  cloth(c, P, s);
  P.forEach((p, i) => { const at0 = s.order.indexOf(i), r = Math.min(m ? 22 : 40, 0.3 * Math.min(dist(p, P[(i + 1) % 3]), dist(p, P[(i + 2) % 3]))); sector(c, P, i, r * (!bySide && at0 >= 0 ? 1.15 : 1), {}); });
  [0, 1, 2].forEach(i => { // sides
    const p = P[(i + 1) % 3], q = P[(i + 2) % 3], on = bySide && s.order.includes(i), hot = s._hot === `side${i}`;
    line(c, [p, q], on || hot ? GOLD : NAVY, on ? (m ? 6 : 9) : hot ? 6 : m ? 3 : 4); if (on) line(c, [p, q], NAVY, 1.6);
  });
  P.forEach((p, i) => {
    const text = bySide ? `${NAMES[i]} ${num(t.angles[i], 0)}°` : NAMES[i], q = outward(p, G, m ? 15 : 27);
    if (!bySide) { knob(c, q, g.kr, NAMES[i], i, { hot: s._hot === `angle${i}`, on: s.order.includes(i) }); return; }
    pill(c, text, ...q, fs, { color: DARK[i], area: { ...S, w: z.lw - 4 } });
  });
  [0, 1, 2].forEach(i => { // what is known, and the places given so far
    const q = outward(sideMid(P, i), G, m ? 13 : 24), n = s.order.indexOf(i);
    if (!bySide) pill(c, `${num(t.sides[i])} m`, ...q, fs, { color: NAVY, area: S });
    if (n < 0) return;
    const spot = bySide ? q : outward(P[i], G, -(m ? 30 : 56));
    c.fillStyle = GOLD; oval(c, ...spot, m ? 10 : 15); c.strokeStyle = "#8a5c00"; c.lineWidth = 1.6; c.stroke(); T(c, String(n + 1), spot[0], spot[1] + 0.5, { size: m ? 12 : 18, bold: true, align: "center", color: "#5b3c00" });
  });
  // the list on the right: names first, true lengths or angles after measuring
  const rh = Math.min((S.h - 8) / 3, m ? 60 : 112), y0 = S.y + (S.h - rh * 3) / 2, best = Math.max(...t.sides), grow = s.checked ? ease(s._bars) : 0;
  const shown = shownAngles(t.angles, t.angles.findIndex(a => Math.abs(a - 90) < 1e-9)), goal = rankGoal(s);
  for (let k = 0; k < 3; k++) {
    const y = y0 + k * rh, i = s.order[k], ok = s.checked && goal[k] === i;
    box(c, z.rx, y + 2, z.rw, rh - 5, m ? 7 : 12, "rgba(255,250,240,.92)", s.checked ? (ok ? GREEN : BAD) : "#7a9aa3", s.checked ? 2 : 1.2);
    T(c, `${k + 1}. ${bySide ? ["dài nhất", "thứ hai", "ngắn nhất"][k] : ["lớn nhất", "thứ hai", "nhỏ nhất"][k]}`, z.rx + 8, y + (m ? 13 : 22), { size: m ? 10 : 14, color: "#48626e", bold: true });
    if (i === undefined) { T(c, "…", z.rx + z.rw / 2, y + rh * 0.62, { size: m ? 15 : 22, bold: true, align: "center", color: "#7a9aa3" }); continue; }
    const name = bySide ? SIDE_NAMES[i] : `Góc ${NAMES[i]}`, value = bySide ? `${about(t.sides[i])} m` : `${num(shown[i], 4)}°`;
    const yy = y + rh * (m ? 0.62 : 0.6);
    T(c, name, z.rx + 8, yy, { size: m ? 13 : 19, bold: true, color: DARK[i] });
    if (!s.checked) continue;
    T(c, `${ok ? "✓" : "✗"} ${value}`, z.rx + z.rw - 8, yy, { size: m ? 12 : 18, bold: true, align: "right", color: ok ? GREEN : BAD });
    const full = z.rw - 16; box(c, z.rx + 8, y + rh - (m ? 12 : 22), Math.max(3, full * grow * (bySide ? t.sides[i] / best : t.angles[i] / 180)), m ? 5 : 9, 3, FILL[i], "rgba(23,52,72,.5)", 1);
  }
}

// ---------- job 4: rope ----------
function ropeGeo(s, g, list = parts(s), lift = s._drag?.kind === "end" ? s._drag.lift : s._lift) {
  const S = g.stage, m = g.small, total = list[0] + list[1] + list[2], rows = s.round === 2;
  const u = Math.min((S.w - (m ? 26 : 60)) / total, (S.h - (m ? 50 : 92)) / (rows ? 8.1 : 5.1)), y = S.y + S.h - (m ? 34 : 60), over = Math.max(0, list[0] - list[1] - list[2]) - Math.max(0, list[2] - list[1] - list[0]); // an arm longer than all the rest would leave the picture
  const x0 = S.x + (S.w - total * u) / 2 - over * u * lift;
  return { u, y, x0, total, B: [x0 + list[0] * u, y], C: [x0 + (list[0] + list[1]) * u, y] };
}
/** Where the two loose ends are when the rope has been lifted by `lift` (0 flat … 1 tight). */
function ropeEnds(z, list, lift) {
  const [b, d] = ropeAngles(list), turnB = Math.PI + rad(180 - b) * lift, turnC = -rad(180 - d) * lift;
  return [polar(z.B, list[0] * z.u, turnB), polar(z.C, list[2] * z.u, turnC)];
}
const knots = (c, p, q, n, r) => { for (let i = 0; i <= n; i++) { const k = mixP(p, q, i / n); c.fillStyle = "#6e4a1f"; oval(c, ...k, r); c.fillStyle = "#f0d9a8"; oval(c, k[0] - r * 0.2, k[1] - r * 0.25, r * 0.5); } };
function drawRope(c, s, g) {
  const m = g.small, S = g.stage, fs = m ? 13 : 20;
  if (inRound(s, "rope", 0, 2) && s.pick < 0) { // three ropes on the pier, still slack
    SPLITS[s.round].forEach((k, i) => {
      const u = (S.w - (m ? 24 : 80)) / (s.round ? 30 : 12.6), total = k[0] + k[1] + k[2], y = S.y + (S.h * (i + 0.62)) / 3, x = S.x + (S.w - total * u) / 2, r = s.round ? (m ? 2.6 : 5) : m ? 4 : 7;
      rope(c, [[x, y], [x + total * u, y]], m ? 3 : 5);
      let a = 0; k.forEach((n, j) => { knots(c, [x + a * u, y], [x + (a + n) * u, y], n, r); pill(c, String(n), x + (a + n / 2) * u, y - (m ? 15 : 28), fs, { color: DARK[j] }); a += n; if (j < 2) { c.fillStyle = NAVY; oval(c, x + a * u, y, r * 1.9); } });
    });
    return;
  }
  const list = parts(s), z = ropeGeo(s, g, list), lift = s._drag?.kind === "end" ? s._drag.lift : s._lift, [E, F] = ropeEnds(z, list, lift), kind = closing(list), w = m ? 4 : 6;
  const shut = lift > 0.995 && s.pulled, flat = shut && kind !== "triangle", dy = flat ? (m ? 7 : 11) : 0; // lying on top of each other: drawn side by side
  if (shut && kind === "triangle") cloth(c, [E, z.B, z.C], s);
  const e = [E[0], E[1] - dy], b = [z.B[0], z.B[1] - dy], d = [z.C[0], z.C[1] - (list[2] > list[1] + list[0] ? dy * 2 : dy)], f = [F[0], d[1]];
  rope(c, [z.B, z.C], w); rope(c, [flat ? b : z.B, flat ? e : E], w); rope(c, [flat ? d : z.C, flat ? f : F], w);
  const r = m ? (list[0] + list[1] + list[2] > 14 ? 2.6 : 4) : list[0] + list[1] + list[2] > 14 ? 5 : 7;
  knots(c, z.B, z.C, list[1], r); knots(c, flat ? b : z.B, flat ? e : E, list[0], r); knots(c, flat ? d : z.C, flat ? f : F, list[2], r);
  if (shut && kind === "triangle" && s.round) { // the angle that matters
    const ang = ropeAngles(list), i = ang.indexOf(Math.max(...ang)), P = [z.B, z.C, E], right = isRight(list), text = right ? "90°" : `≈ ${num(ang[i], s.round === 2 ? 1 : 0)}°`;
    sector(c, P, i, m ? 18 : 32, { right, fill: right ? "#8fd6ab" : "#ffd9c4" });
    const q = polar(P[i], m ? 38 : 66, Math.atan2(centre(P)[1] - P[i][1], centre(P)[0] - P[i][0])); pill(c, text, ...q, fs, { color: right ? GREEN : BAD, area: S });
  }
  if (s.round < 2) pill(c, `${list.join(" + ")} = 12 đoạn`, S.x + S.w / 2, S.y + (m ? 12 : 24), m ? 13 : 20, { color: NAVY });
  // how many knots each part has
  const G = shut && kind === "triangle" ? centre([E, z.B, z.C]) : [(z.B[0] + z.C[0]) / 2, z.y - 900], tag = (n, p, q, i) => { const k = mid(p, q), o = shut && kind === "triangle" ? outward(k, G, m ? 16 : 28) : [k[0], z.y + (m ? 23 : 36)]; pill(c, String(n), ...o, fs, { color: DARK[i], area: S }); };
  if (flat) { const gap = kind === "gap"; tag(list[1], z.B, z.C, 1); pill(c, String(list[0]), mid(b, e)[0], b[1] - (m ? 15 : 28), fs, { color: DARK[0] }); pill(c, String(list[2]), mid(d, f)[0], d[1] - (m ? 15 : 28), fs, { color: DARK[2] }); if (gap) gapMark(c, g, e, f, Math.max(...list) - (12 - Math.max(...list))); }
  else { tag(list[1], z.B, z.C, 1); tag(list[0], z.B, E, 0); tag(list[2], z.C, F, 2); }
  const pegs = canPeg(s);
  [z.B, z.C].forEach((p, i) => { if (pegs) knob(c, p, g.kr, "", 9, { hot: s._hot === `peg${i}` || (s._drag?.kind === "peg" && s._drag.i === i), arrows: 0 }); else { c.fillStyle = NAVY; oval(c, ...p, m ? 7 : 11); c.fillStyle = "#6fa3b8"; oval(c, ...p, m ? 3 : 5); } });
  if (canPull(s) && lift < 0.98) [E, F].forEach((p, i) => knob(c, p, g.kr * 0.9, "", 0, { hot: s._hot === "end" || s._drag?.kind === "end", arrows: Math.PI / 2 }));
  if (canPull(s) && !s._drag && lift < 0.02) for (const p of [E, F]) { const k = 6 * Math.sin(s._clock * 3); T(c, "kéo lên", clamp(p[0], S.x + 26, S.x + S.w - 26), p[1] - (m ? 30 : 44) + k * 0.4, { size: m ? 10.5 : 14, bold: true, align: "center", color: CORAL, halo: "rgba(230,245,242,.95)" }); }
}
function gapMark(c, g, e, f, n) {
  const y = Math.min(e[1], f[1]) - (g.small ? 40 : 66), a = Math.min(e[0], f[0]), b = Math.max(e[0], f[0]);
  line(c, [[a, y + 10], [a, y], [b, y], [b, y + 10]], BAD, 2);
  pill(c, `hở ${n} đoạn`, (a + b) / 2, y - (g.small ? 10 : 16), g.small ? 11 : 16, { color: BAD, area: g.stage });
}

// ---------- job 5: tanks ----------
function tankShape(apex) { // units, y up, middle of BC at the origin
  const t = apex === 90 ? { sides: [5, 3, 4] } : null, a = t ? 5 : Math.sqrt(25 - 24 * Math.cos(rad(apex))), x = (TANK.ab ** 2 - TANK.ac ** 2 + a * a) / (2 * a), y = Math.sqrt(Math.max(0, TANK.ab ** 2 - x * x));
  const B = [-a / 2, 0], C = [a / 2, 0], A = [x - a / 2, y];
  const sq = (p, q, away) => { let n = [q[1] - p[1], p[0] - q[0]]; if (n[0] * (away[0] - p[0]) + n[1] * (away[1] - p[1]) > 0) n = [-n[0], -n[1]]; return [p, q, [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]]; };
  return { a, A, B, C, big: sq(B, C, A), ca: sq(C, A, B), ab: sq(A, B, C) };
}
const extent = angles => { const pts = angles.flatMap(v => { const t = tankShape(v); return [...t.big, ...t.ca, ...t.ab]; }); const f = (k, i) => Math[k](...pts.map(p => p[i])); return { x0: f("min", 0), x1: f("max", 0), y0: f("min", 1), y1: f("max", 1) }; };
const BOXES = [extent([90]), extent(Array.from({ length: 13 }, (_, i) => 60 + 5 * i))];
function tankGeo(s, g, apex = s._apex) {
  const S = g.stage, m = g.small, e = BOXES[s.round === 1 ? 1 : 0], half = Math.max(-e.x0, e.x1, s.round === 1 ? 5.2 : 0), u = Math.min((S.w - 12) / (2 * half), (S.h - (m ? 4 : 10)) / (e.y1 - e.y0));
  const y0 = S.y + S.h / 2 + ((e.y1 + e.y0) / 2) * u, x0 = S.x + S.w / 2, P = ([x, y]) => [x0 + x * u, y0 - y * u], t = tankShape(Math.abs(apex - 90) < 1e-6 ? 90 : apex);
  return { u, P, t, floor: y0 - e.y0 * u, px: { A: P(t.A), B: P(t.B), C: P(t.C), big: t.big.map(P), ca: t.ca.map(P), ab: t.ab.map(P) } };
}
function drawTanks(c, s, g) {
  const z = tankGeo(s, g), m = g.small, { px } = z, fs = m ? 12 : 18, asked = s.pick >= 0, room = z.t.a ** 2, sq = { 1: 9, 2: 16 };
  const flow = i => (s.pours.includes(i) ? s._pour[i] ?? 1 : 0), given = 9 * flow(1) + 16 * flow(2), inside = Math.min(given, room), over = given - inside;
  // big tank and its water
  shade(c, 8, 3, () => poly(c, px.big, "rgba(255,255,255,.88)"));
  const [B, C, C2, B2] = px.big, side = z.t.a * z.u;
  if (inside > 0) { const h = (inside / z.t.a) * z.u, y = B2[1] - h; const w = Math.sin(s._clock * 3) * (h > 6 ? 1.2 : 0); c.beginPath(); c.moveTo(B2[0], B2[1]); c.lineTo(B2[0], y + w); c.quadraticCurveTo((B2[0] + C2[0]) / 2, y - w * 2, C2[0], y + w); c.lineTo(C2[0], C2[1]); c.closePath(); c.fillStyle = grad(c, y, B2[1], "#7fd0ec", "#3a9fca"); c.fill(); line(c, [[B2[0], y + w], [C2[0], y + w]], "#fff", 1.6); }
  if (over > 0.02) for (const d of [-1, 1]) { // the rest runs over: two puddles, together exactly the surplus
    const w = 2.5 * z.u, h = (over / 2 / 2.5) * z.u, x = d < 0 ? B2[0] - w - 3 : C2[0] + 3; c.fillStyle = "rgba(79,179,217,.85)"; rr(c, x, B2[1] - h, w, h, [Math.min(8, h / 2), Math.min(8, h / 2), 0, 0]); c.fill(); line(c, [[x, B2[1]], [x + w, B2[1]]], "#1f7ea3", 2);
    line(c, [[d < 0 ? B[0] - 2 : C[0] + 2, B[1]], [d < 0 ? B2[0] - 5 : C2[0] + 5, B2[1] - h]], "#8fdaf2", m ? 4 : 7); }
  poly(c, px.big, null, NAVY, m ? 2.4 : 3.4);
  // small tanks
  for (const [i, pts, n] of [[1, px.ca, 3], [2, px.ab, 4]]) {
    const held = s._drag?.kind === "tank" && s._drag.i === i, left = 1 - flow(i), q = held ? pts.map(p => [p[0] + s._drag.dx, p[1] + s._drag.dy]) : pts, [p0, p1, p2, p3] = q;
    shade(c, held ? 14 : 6, held ? 7 : 2, () => poly(c, q, "rgba(255,255,255,.85)"));
    if (left > 0) { const a = mixP(p1, p2, left), b = mixP(p0, p3, left); poly(c, [p0, p1, a, b], WATER); c.save(); path(c, [p0, p1, a, b]); c.clip(); for (let k = 1; k < n; k++) { line(c, [mixP(p0, p1, k / n), mixP(p3, p2, k / n)], "rgba(255,255,255,.6)", 1.2); line(c, [mixP(p1, p2, k / n), mixP(p0, p3, k / n)], "rgba(255,255,255,.6)", 1.2); } c.restore(); }
    poly(c, q, null, DARK[i], m ? 2 : 3);
    if (asked) pill(c, `${sq[i]}`, ...mid(p0, p2), fs, { color: DARK[i] });
  }
  // the sail in the middle
  const P = [px.A, px.B, px.C];
  cloth(c, P, s, { blur: 5, stitch: false });
  const right = s.apex === 90;
  sector(c, P, 0, m ? 13 : 26, { right });
  const G = centre(P), l = (text, i) => T(c, text, ...outward(sideMid(P, i), G, m ? -8 : -15), { size: m ? 11 : 17, bold: true, align: "center", color: DARK[i], halo: "rgba(255,250,235,.95)" });
  l("3", 1); l("4", 2);
  for (const [i, pts] of [[1, px.ca], [2, px.ab]])
    if (inRound(s, "pour", 0) && asked && !s.pours.includes(i) && !s._drag) { const k = 0.5 + 0.5 * Math.sin(s._clock * 4 + i), o = mid(pts[0], pts[2]), to = mixP(o, mid(px.big[0], px.big[2]), 0.62 + 0.05 * k); line(c, [mixP(o, to, 0.24), to], CORAL, m ? 2 : 3, [6, 5]); at(c, ...to, m ? 0.8 : 1.2, v => poly(v, [[-5, -5], [5, 0], [-5, 5]], CORAL), Math.atan2(to[1] - o[1], to[0] - o[0])); }
  const text = inRound(s, "pour", 1) ? "BC²" : proved(s) ? "BC² = 25" : "?";
  pill(c, text, (B[0] + C[0]) / 2, B[1] + side * 0.66, m ? 13 : 20, { color: NAVY });
  if (inRound(s, "pour", 1) && asked) { // what the learner compares, in one column beside the figure
    const S = g.stage, size = m ? 11 : 17, room10 = Math.round(tanks(s).sq[0] * 10) / 10, rest = room10 - 25, y = k => S.y + (m ? 10 : 18) + k * (m ? 20.5 : 35);
    ["obtuse", "acute"].forEach((k, i) => { const on = s.seen.includes(k); pill(c, `${on ? "✓" : "○"} góc A ${k === "obtuse" ? "tù" : "nhọn"}`, S.x, y(i), m ? 10.5 : 15, { color: on ? GREEN : NAVY, align: "left" }); });
    [[`góc A = ${s.apex}°`, DARK[0]], ["nước: 25", "#0f5d86"], [`bể to: ${about(tanks(s).sq[0])}`, NAVY], rest > 0 ? [`thiếu ${s.apex === 120 ? "" : "≈ "}${num(rest)}`, BAD] : rest < 0 ? [`tràn ${s.apex === 60 ? "" : "≈ "}${num(-rest)}`, BAD] : ["vừa đầy", GREEN]].forEach(([k, color], i) => pill(c, k, S.x + S.w, y(i), size, { color, align: "right" }));
  }
  letter(c, [px.B[0] - (m ? 9 : 15), px.B[1] + (m ? 5 : 8)], "B", 1, m ? 13 : 19); letter(c, [px.C[0] + (m ? 9 : 15), px.C[1] + (m ? 5 : 8)], "C", 2, m ? 13 : 19);
  if (inRound(s, "pour", 1) && asked) { knob(c, [px.A[0], px.A[1] - g.kr * 0.7], g.kr, "A", 0, { hot: s._drag?.kind === "apex" || s._hot === "apex", arrows: Math.PI / 2 }) }
  else letter(c, [px.A[0], px.A[1] - (m ? 9 : 15)], "A", 0, m ? 13 : 19);
}
function frameGeo(g) {
  const S = g.stage, m = g.small, n = FRAME.a + FRAME.b, u = (Math.min(S.h, S.w) - (m ? 8 : 22)) / n, x0 = S.x + (S.w - n * u) / 2, y0 = S.y + (S.h + n * u) / 2;
  return { u, P: ([x, y]) => [x0 + x * u, y0 - y * u], frame: { x: x0, y: y0 - n * u, w: n * u, h: n * u } };
}
function drawFrame(c, s, g) {
  const z = frameGeo(g), m = g.small, { a, b } = FRAME, list = frameTriangles(), fs = m ? 17 : 32, all = s.moved.length === 3, f = z.frame;
  shade(c, 10, 4, () => box(c, f.x - 7, f.y - 7, f.w + 14, f.h + 14, 6, WOOD, "#7d4c22"));
  c.fillStyle = "#e9f6fb"; c.fillRect(f.x, f.y, f.w, f.h);
  const settled = all && [1, 2, 3].every(i => (s._slide[i] ?? 1) >= 0.99) && !s._drag;
  const water = (pts, text, sub) => { poly(c, pts, "rgba(127,208,236,.75)", "#1f7ea3", 2); const o = mid(pts[0], pts[2]); T(c, text, o[0], o[1], { size: fs, bold: true, align: "center", color: "#0f4d70" }); if (sub) T(c, sub, o[0], o[1] + fs * 0.95, { size: fs * 0.5, bold: true, align: "center", color: "#0f4d70" }); };
  if (!s.moved.length) water([[a, 0], [a + b, a], [b, a + b], [0, b]].map(z.P), "c²");
  if (settled) { water([[a, 0], [a + b, 0], [a + b, b], [a, b]].map(z.P), "b²"); water([[0, b], [a, b], [a, a + b], [0, a + b]].map(z.P), "a²"); }
  if (s.pick >= 0) list.forEach((t, i) => { if (i && !s.moved.includes(i)) { const q = t.pts.map(p => z.P([p[0] + t.slide[0], p[1] + t.slide[1]])); path(c, q); c.setLineDash([6, 5]); c.strokeStyle = s._drag?.i === i ? CORAL : "rgba(21,56,79,.5)"; c.lineWidth = s._drag?.i === i ? 3 : 1.8; c.stroke(); c.setLineDash([]); } });
  list.forEach((t, i) => {
    const k = !i ? 0 : s.moved.includes(i) ? ease(s._slide[i] ?? 1) : 0, held = s._drag?.kind === "tri" && s._drag.i === i, from = s._from[i] ?? [0, 0];
    const dx = held ? s._drag.dx : mix(from[0], t.slide[0] * z.u, k), dy = held ? s._drag.dy : mix(from[1], -t.slide[1] * z.u, k);
    const q = t.pts.map(p => { const r = z.P(p); return [r[0] + dx, r[1] + dy]; });
    cloth(c, q, s, { blur: held ? 16 : 4, stitch: false });
    { const e = m ? 8 : 15, a0 = Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]), a1 = Math.atan2(q[2][1] - q[0][1], q[2][0] - q[0][0]), v1 = polar(q[0], e, a0), v2 = polar(q[0], e, a1); line(c, [v1, polar(v1, e, a1), v2], NAVY, 1.6, [], "butt"); }
    if (i && !s.moved.includes(i) && s.pick >= 0 && !held) { const o = centre(q), d = Math.atan2(-t.slide[1], t.slide[0]), kk = Math.sin(s._clock * 4 + i) * 3; at(c, o[0] + Math.cos(d) * kk, o[1] + Math.sin(d) * kk, m ? 0.75 : 1.4, v => { line(v, [[-11, 0], [4, 0]], CORAL, 5); poly(v, [[2, -8], [13, 0], [2, 8]], CORAL); }, d); }
    if (!i) { const G = centre(q), l = (text, p) => T(c, text, ...p, { size: m ? 13 : 22, bold: true, align: "center", color: NAVY, halo: "rgba(255,250,235,.95)" }); l("a", outward(mid(q[0], q[1]), G, m ? -10 : -20)); l("b", outward(mid(q[0], q[2]), G, m ? -10 : -20)); if (!all) l("c", outward(mid(q[1], q[2]), G, m ? -9 : -18)); }
  });
}

// ---------- job 6: rope, ladder, door ----------
function stayGeo(s, g) {
  const S = g.stage, m = g.small, q = stayOf(s), top = maxLen(s);
  if (s.round === 0) {
    const tape = m ? 34 : 58, u = Math.min((S.w - (m ? 34 : 70)) / top, (S.h - tape - (m ? 34 : 62)) / q.mast), x0 = S.x + (S.w - top * u) / 2, ty = S.y + S.h - (m ? 16 : 26), base = ty - tape + (m ? 0 : 4) - (m ? 8 : 12);
    const mx = S.x + S.w / 2 + (q.foot * u) / 2;
    return { q, u, x0, ty, base, top, foot: [mx, base], peak: [mx, base - q.mast * u], ring: [mx - q.foot * u, base] };
  }
  const span = q.foot + q.hyp, u = Math.min((S.w - (m ? 60 : 150)) / span, (S.h - (m ? 34 : 60)) / (top + 0.4)), base = S.y + S.h - (m ? 18 : 32), mx = S.x + (S.w + span * u) / 2 - (m ? 6 : 20);
  return { q, u, base, top, foot: [mx, base], peak: [mx, base - top * u], ring: [mx - q.foot * u, base] };
}
function seaside(c, g, base) { // side view: sky, sea and the hull that carries the mast
  const S = g.stage;
  shade(c, 8, 3, () => box(c, S.x, S.y, S.w, S.h, 10, "#dff1f3"));
  c.save(); rr(c, S.x, S.y, S.w, S.h, 10); c.clip();
  c.fillStyle = grad(c, S.y, S.y + S.h, "#bfe6f0", "#fff3d6"); c.fillRect(S.x, S.y, S.w, S.h);
  c.fillStyle = "rgba(255,255,255,.8)"; for (const [x, y, r] of [[0.14, 0.2, 18], [0.19, 0.16, 24], [0.24, 0.21, 17], [0.8, 0.12, 15], [0.85, 0.09, 20]]) oval(c, S.x + S.w * x, S.y + S.h * y, r * (g.small ? 0.6 : 1.4), r * (g.small ? 0.34 : 0.8));
  c.fillStyle = "#8cc6c9"; for (let i = 0; i < 6; i++) { const x = S.x + S.w * (0.05 + i * 0.19), a = S.w * (0.05 + rnd(i) * 0.05), b = S.h * (0.1 + rnd(i, 4) * 0.12); c.beginPath(); c.moveTo(x - a, base); c.bezierCurveTo(x - a, base - b * 1.3, x + a * 0.6, base - b * 1.4, x + a, base); c.fill(); }
  c.fillStyle = "#46a9b8"; c.fillRect(S.x, base - (g.small ? 6 : 12), S.w, S.h);
  c.fillStyle = "#8a5530"; c.fillRect(S.x, base, S.w, S.h); c.fillStyle = "#a86a3d"; c.fillRect(S.x, base, S.w, g.small ? 5 : 9);
  c.strokeStyle = "rgba(60,30,10,.35)"; c.lineWidth = 1.2; for (let x = S.x + 30; x < S.x + S.w; x += g.small ? 34 : 70) { c.beginPath(); c.moveTo(x, base + (g.small ? 5 : 9)); c.lineTo(x, S.y + S.h); c.stroke(); }
  c.restore();
}
function drawStay(c, s, g) {
  const z = stayGeo(s, g), m = g.small, { q, u } = z, fs = m ? 11.5 : 17, w = m ? 3.5 : 5.5, done = isSolved(s), S = g.stage;
  layer(c, `sea${s.round}|${s.turn}`, g, k => seaside(k, g, z.base));
  const t = s._test ? ease(s._test.t) : s.tried ? 1 : 0;
  if (s.round === 0) {
    if (done && t >= 1) { const k = ease(s._sail), A = z.peak, D = [z.foot[0], z.base - (m ? 7 : 12)], E = mixP(D, [z.ring[0], D[1]], 0.72); c.save(); c.globalAlpha = k; cloth(c, [mixP(D, A, 0.94 * k), D, E], s, { blur: 3 }); c.restore(); }
    mast(c, z.foot, z.peak, m); rightMark(c, z.foot, -1, m);
    c.strokeStyle = NAVY; c.lineWidth = m ? 2.5 : 4; c.beginPath(); c.arc(z.ring[0], z.ring[1] - (m ? 3 : 5), m ? 4 : 6, 0, TAU); c.stroke();
    if (t < 1) { line(c, [z.ring, z.peak], NAVY, 1.8, [6, 6]); const k = mid(z.ring, z.peak); T(c, "? m", k[0] - (m ? 16 : 26), k[1] - (m ? 6 : 10), { size: fs * 1.25, bold: true, align: "center", halo: "rgba(255,255,255,.85)" }); }
    // the rope that was cut, on its way to the masthead
    if (t > 0) {
      const long = s.len, reach = Math.min(1, long / q.need) * t, end = mixP(z.ring, z.peak, reach), slack = long > q.need && t >= 1 ? Math.min(3.2, Math.sqrt(0.375 * q.need * (long - q.need))) * u : 0;
      if (slack) { const pts = [], n = [0, 1]; for (let i = 0; i <= 24; i++) { const f = i / 24, p = mixP(z.ring, z.peak, f); pts.push([p[0] + n[0], Math.min(z.base - 3, p[1] + 4 * f * (1 - f) * slack)]); } rope(c, pts, w); pill(c, "thừa", ...outward(mid(z.ring, z.peak), z.foot, m ? 14 : 24), fs, { color: BAD, area: S }); }
      else { rope(c, [z.ring, end], w); if (t >= 1 && !done) { line(c, [end, z.peak], BAD, 2, [4, 4]); pill(c, "hụt", ...outward(mixP(end, z.peak, 0.5), z.foot, m ? 18 : 30), fs, { color: BAD, area: S }); } if (done) pill(c, `${s.len} m`, ...outward(mid(z.ring, z.peak), z.foot, m ? 20 : 34), fs * 1.1, { color: GREEN, area: S }); }
    }
    pill(c, `${q.mast} m`, z.foot[0] + (m ? 10 : 18), (z.foot[1] + z.peak[1]) / 2, fs, { align: "left", area: S }); pill(c, `${q.foot} m`, mix(z.ring[0], z.foot[0], 0.62), z.base - (m ? 10 : 17), fs);
    // the tape: rope and drawing have the same scale
    const X = v => z.x0 + v * u, y = z.ty;
    box(c, X(0) - 8, y - (m ? 4 : 6), z.top * u + 16, m ? 19 : 31, 5, "#ffe9b0", "#9a7430", 1.4);
    for (let v = 0; v <= z.top; v++) { const big = u >= (m ? 14 : 22) || v % 5 === 0; line(c, [[X(v), y - (m ? 4 : 6)], [X(v), y + (big ? (m ? 2 : 4) : -1)]], "#6d4d16", 1.2); if (big) T(c, String(v), X(v), y + (m ? 8.5 : 15), { size: m ? 9 : 13, bold: true, align: "center", color: "#6d4d16" }); }
    if (t <= 0) rope(c, [[X(0), y - (m ? 9 : 13)], [X(s._len), y - (m ? 9 : 13)]], w);
    if (!done) { crab(c, X(s._len), y - (m ? 22 : 38), m ? 0.42 : 0.72, s, { snip: 0.5 + 0.5 * Math.sin(s._clock * 5), mood: s._drag?.kind === "cutter" ? "good" : "" }); const px = X(s._len), left = px > S.x + S.w - (m ? 70 : 120); pill(c, `${s.len} m`, px + (left ? -1 : 1) * (m ? 24 : 42), y - (m ? 26 : 44), m ? 12 : 18, { color: DEEP, align: left ? "right" : "left" }); }
  } else {
    mast(c, z.foot, [z.foot[0], z.peak[1] - (m ? 4 : 10)], m); rightMark(c, z.foot, -1, m);
    const L = q.hyp * u, final = Math.acos(q.foot / q.hyp), a = Math.PI - (Math.PI - final) * s._ladder, F = z.ring, end = polar(F, L, -a);
    const n = polar([0, 0], m ? 3 : 5, -a + Math.PI / 2);
    for (const d of [-1, 1]) line(c, [[F[0] + d * n[0], F[1] - (m ? 3 : 5) + d * n[1]], [end[0] + d * n[0], end[1] - (m ? 3 : 5) + d * n[1]]], "#7a4a20", m ? 2.6 : 4);
    for (let i = 1; i < q.hyp * 1.5; i++) { const k = mixP(F, end, i / (q.hyp * 1.5)); line(c, [[k[0] - n[0], k[1] - (m ? 3 : 5) - n[1]], [k[0] + n[0], k[1] - (m ? 3 : 5) + n[1]]], "#d79a55", m ? 2 : 3.2); }
    const o = mid(F, end); pill(c, `${q.hyp} m`, o[0] - (s._ladder > 0.5 ? (m ? 14 : 26) : 0), o[1] - (m ? 14 : 24), fs, { color: "#7a4a20", align: s._ladder > 0.5 ? "right" : "center", area: S }); pill(c, `${q.foot} m`, (z.foot[0] + F[0]) / 2, z.base + (m ? 9 : 16), fs);
    const y = z.base - s._len * u, x = z.foot[0], hot = s._drag?.kind === "flag" || s._hot === "flag";
    line(c, [[x - (m ? 7 : 11), y], [x + (m ? 7 : 11), y]], CORAL, 3); poly(c, [[x + 2, y], [x + (m ? 22 : 38), y - (m ? 7 : 12)], [x + 2, y - (m ? 14 : 24)]], CORAL, hot ? NAVY : DEEP, hot ? 2.4 : 1.4);
    if (!done) for (const d of [-1, 1]) at(c, x - (m ? 13 : 22), y + d * (m ? 7 : 11), m ? 0.8 : 1.2, v => poly(v, [[-5, -4], [5, -4], [0, 4]], NAVY, "#fff", 1.2), d < 0 ? Math.PI : 0);
    pill(c, `${s.len} m`, x - (m ? 22 : 38), y, m ? 12 : 18, { color: done ? GREEN : DEEP, align: "right", area: S });
  }
}
const mast = (c, p, q, m) => { line(c, [p, q], "#5c3a1c", m ? 7 : 12); line(c, [p, q], "#a87343", m ? 5 : 9); line(c, [[p[0] - (m ? 1 : 2), p[1]], [q[0] - (m ? 1 : 2), q[1]]], "rgba(255,255,255,.35)", m ? 1 : 2); c.fillStyle = GOLD; oval(c, ...q, m ? 4.5 : 7); };
const rightMark = (c, p, d, m) => { const e = m ? 9 : 15; line(c, [[p[0] + d * e, p[1]], [p[0] + d * e, p[1] - e], [p[0], p[1] - e]], NAVY, 1.8, [], "butt"); };
function doorGeo(s, g, tilt = s._tilt) {
  const S = g.stage, m = g.small, u = (S.h - (m ? 26 : 50)) / 2.25, floor = S.y + S.h - (m ? 9 : 16), x = S.x + S.w / 2, b = board(tilt);
  const lo = [x - (b.w * u) / 2, floor], hi = [x + (b.w * u) / 2, floor - b.h * u];
  return { u, floor, x, lo, hi, b, door: { x: x - (DOOR.w * u) / 2, y: floor - DOOR.h * u, w: DOOR.w * u, h: DOOR.h * u } };
}
function drawDoor(c, s, g) {
  const z = doorGeo(s, g), m = g.small, S = g.stage, d = z.door, fs = m ? 11.5 : 17, asked = s.pick >= 0, b = board(s.tilt);
  layer(c, "door", g, k => {
    shade(k, 8, 3, () => box(k, S.x, S.y, S.w, S.h, 10, "#2f7f8c"));
    k.save(); rr(k, S.x, S.y, S.w, S.h, 10); k.clip();
    for (let x = S.x, i = 0; x < S.x + S.w; x += m ? 22 : 42, i++) { k.fillStyle = i % 2 ? "#3a8f9b" : "#348794"; k.fillRect(x, S.y, m ? 21 : 40.5, S.h); }
    k.fillStyle = "#8a5530"; k.fillRect(S.x, z.floor, S.w, 40);
    box(k, d.x - (m ? 6 : 12), d.y - (m ? 6 : 12), d.w + (m ? 12 : 24), d.h + (m ? 6 : 12), 3, "#f3e2bd", "#7d5a2a"); k.fillStyle = grad(k, d.y, d.y + d.h, "#20333c", "#3a4c50"); k.fillRect(d.x, d.y, d.w, d.h);
    for (let i = 0; i < 3; i++) { k.fillStyle = "rgba(255,220,150,.12)"; k.fillRect(d.x, d.y + d.h * (0.62 + i * 0.12), d.w, 3); }
    k.restore();
  });
  pill(c, "1 m", d.x + d.w * 0.26, d.y - (m ? 9 : 17), fs, { area: S }); pill(c, "2 m", d.x - (m ? 10 : 20), d.y + d.h * 0.3, fs, { align: "right" });
  const inIt = b.fits, col = !asked ? "#e2a55c" : inIt ? "#58c48a" : "#e2a55c";
  line(c, [z.lo, z.hi], "#4b2b10", m ? 11 : 18); line(c, [z.lo, z.hi], col, m ? 8 : 13.5); line(c, [z.lo, z.hi], "rgba(255,255,255,.4)", m ? 2 : 3);
  if (asked) {
    for (const x of [z.lo[0], z.hi[0]]) line(c, [[x, z.floor], [x, z.hi[1]]], "rgba(255,255,255,.55)", 1.2, [4, 4]);
    line(c, [[z.lo[0], z.hi[1]], [z.hi[0], z.hi[1]]], "rgba(255,255,255,.55)", 1.2, [4, 4]);
    const L = [`ngang ${about(b.w, 2)} m`, b.wide ? "> 1 m" : "vừa"], R = [`cao ${about(b.h, 2)} m`, b.high ? "> 2 m" : "vừa"], y = S.y + (m ? 14 : 28);
    [[L, b.wide, 0], [R, b.high, 1]].forEach(([k, no, i]) => pill(c, `${no ? "✗" : "✓"} ${k[0]}`, S.x + S.w - 6, y + i * (m ? 22 : 38), fs, { color: no ? BAD : GREEN, align: "right" }));
    knob(c, z.hi, g.kr, "", 9, { hot: s._drag?.kind === "board" || s._hot === "board", arrows: -rad(s._tilt) + Math.PI / 2 });
  }
  const o = z.b.w * z.u > (m ? 60 : 120) ? [mid(z.lo, z.hi)[0], mid(z.lo, z.hi)[1] + (z.b.h * z.u < 30 ? -(m ? 16 : 28) : 0)] : [z.lo[0] - (m ? 8 : 14), z.floor - (m ? 14 : 26)];
  pill(c, "ván 2,2 m", ...o, fs, { color: "#6b3f14", align: z.b.w * z.u > (m ? 60 : 120) ? "center" : "right", area: S });
}

// ---------- free sail ----------
function freeGeo(g) {
  const S = g.stage, pad = g.small ? 12 : 20, u = Math.min((S.w - 2 * pad) / W, (S.h - 2 * pad) / H), gx = S.x + (S.w - W * u) / 2, gy = S.y + (S.h + H * u) / 2;
  return { u, gx, gy, P: ([x, y]) => [gx + x * u, gy - y * u], inv: p => [(p.x - gx) / u, (gy - p.y) / u] };
}
function drawFree(c, s, g) {
  const z = freeGeo(g), m = g.small, S = g.stage, t = measure(s), P = t.points.map(z.P), fs = m ? 11 : 16;
  layer(c, "grid", g, k => {
    shade(k, 8, 3, () => box(k, S.x, S.y, S.w, S.h, 8, "rgba(255,252,243,.94)"));
    k.save(); rr(k, S.x, S.y, S.w, S.h, 8); k.clip(); k.strokeStyle = "rgba(31,143,163,.22)"; k.lineWidth = 1;
    for (let x = z.gx - Math.ceil(z.gx / z.u) * z.u; x < g.w; x += z.u) { k.beginPath(); k.moveTo(x, S.y); k.lineTo(x, S.y + S.h); k.stroke(); }
    for (let y = z.gy - Math.ceil(z.gy / z.u) * z.u; y < g.h; y += z.u) { k.beginPath(); k.moveTo(S.x, y); k.lineTo(S.x + S.w, y); k.stroke(); }
    k.restore();
  });
  c.save(); rr(c, S.x, S.y, S.w, S.h, 8); c.clip();
  if (!t.degenerate && s.show === "squares") sideSquares(t).forEach((q, i) => {
    const pts = q.map(z.P); c.save(); c.globalAlpha = 0.5; poly(c, pts, tint(c, i)); c.restore(); poly(c, pts, null, DARK[i], 1.6);
    const o = mid(pts[0], pts[2]); pill(c, about(t.sq[i], 2), clamp(o[0], S.x + 26, S.x + S.w - 26), clamp(o[1], S.y + 14, S.y + S.h - 14), fs, { color: DARK[i] });
  });
  if (t.degenerate) line(c, P, NAVY, 4); else cloth(c, P, s, { blur: 5, stitch: false });
  if (!t.degenerate && s.show === "medians") { P.forEach((p, i) => { const q = z.P(t.midpoints[i]); line(c, [p, q], DARK[i], 2.2); c.fillStyle = DARK[i]; oval(c, ...q, 3.5); }); const G = z.P(t.centroid); c.fillStyle = NAVY; oval(c, ...G, m ? 4 : 6); letter(c, [G[0] + (m ? 9 : 14), G[1] + (m ? 9 : 14)], "G", 9, m ? 12 : 17); }
  if (!t.degenerate && s.show === "altitudes") { const O = z.P(t.orthocenter); P.forEach((p, i) => { const q = z.P(t.feet[i]), a = P[(i + 1) % 3], b = P[(i + 2) % 3]; const near = dist(q, a) < dist(q, b) ? a : b; line(c, [near, q], "rgba(21,56,79,.6)", 1.2, [4, 4]); if (t.byAngles === "obtuse") line(c, [dist(p, O) > dist(q, O) ? p : q, O], DARK[i], 1.2, [4, 4]); line(c, [p, q], DARK[i], 2.2); if (dist(p, q) > 12 && dist(near, q) + dist(a, b) > 14) { const e = m ? 6 : 10, u1 = Math.atan2(p[1] - q[1], p[0] - q[0]), u2 = Math.atan2((dist(q, a) > dist(q, b) ? a : b)[1] - q[1], (dist(q, a) > dist(q, b) ? a : b)[0] - q[0]); line(c, [polar(q, e, u1), polar(polar(q, e, u1), e, u2), polar(q, e, u2)], NAVY, 1.4, [], "butt"); } }); c.fillStyle = NAVY; oval(c, ...O, m ? 4 : 6); letter(c, [O[0] + (m ? 10 : 15), O[1] - (m ? 9 : 14)], "H", 9, m ? 12 : 17); }
  if (!t.degenerate) {
    const v = anglesOf(t), G = centre(P), n = freeNumbers(t);
    P.forEach((p, i) => sector(c, P, i, Math.min(m ? 15 : 26, 0.3 * dist(p, P[(i + 1) % 3]), 0.3 * dist(p, P[(i + 2) % 3])), { right: t.byAngles === "right" && t.big === i }));
    if (s.show !== "squares") [0, 1, 2].forEach(i => T(c, n.sides[i], ...outward(sideMid(P, i), G, m ? 12 : 20), { size: fs, bold: true, align: "center", color: DARK[i], halo: "rgba(255,252,243,.95)" }));
    P.forEach((p, i) => pill(c, `${num(v[i], 4)}°`, ...outward(p, G, g.kr * 1.4 + (m ? 15 : 26)), fs, { color: DARK[i], area: S }));
  }
  c.restore();
  const G = centre(P); P.forEach((p, i) => knob(c, t.degenerate ? p : outward(p, G, g.kr * 0.4), g.kr, NAMES[i], i, { hot: s._drag?.i === i || s._hot === `vertex${i}` }));
}

// ---------- drawing it all ----------
const SCENE = { tear: s => (s.round < 2 ? drawTear : drawWhy), patch: s => (s.round === 1 ? drawTwin : drawPatch), rank: s => (s.round ? drawRank : drawCrane), rope: () => drawRope, pour: s => (s.round === 2 ? drawFrame : drawTanks), stay: s => (s.round === 2 ? drawDoor : drawStay), free: () => drawFree };
function draw(c, s, view) {
  wake(s);
  const g = geo(view);
  s._geo = g;
  c.save();
  try {
    layer(c, "harbour", g, k => harbour(k, g));
    fleet(c, s, g);
    SCENE[s.job](s)(c, s, g);
    cardBox(c, s, g);
    barBox(c, s, g);
    if (s._party) confetti(c, s, g);
    if (s._say) pill(c, s._say.text, s._say.x, s._say.y, g.small ? 11 : 15, { color: "#fff", bg: "rgba(21,56,79,.95)", edge: GOLD, area: { x: 4, y: g.stage.y, w: g.w - 8, h: g.stage.h } });
  } catch (e) { // one bad frame must never stop the frame loop
    console.error(e);
  }
  c.restore();
}
function confetti(c, s, g) { // little pennants
  const t = s._party;
  for (let i = 0; i < 26; i++) { const x = rnd(i, 1) * g.w + Math.sin(t * 3 + i) * 12, y = g.fh + (t * (0.5 + rnd(i, 2)) * 0.42 - rnd(i, 3) * 0.3) * g.h; if (y < g.stage.y || y > g.bar.y) continue; c.globalAlpha = clamp(3 - t * 1.1, 0, 1); at(c, x, y, g.small ? 0.7 : 1.2, q => poly(q, [[-6, -5], [7, 0], [-6, 5]], [CORAL, GOLD, "#2f7fc4", "#2aa07a"][i % 4], "#fff", 1), t * 3 + i); }
  c.globalAlpha = 1;
}

// ---------- doing things ----------
/** Moving parts of the picture; a state that comes from the host has none of them yet. */
function wake(s) {
  if (s._clock !== undefined) return;
  const n = (k, v) => { if (s[k] === undefined) s[k] = v; };
  n("_clock", 0); n("_from", {}); n("_pour", {}); n("_slide", {}); n("_line", 1); n("_up", s.lineUp ? 1 : 0); n("_fan", 0); n("_lift", s.pulled ? 1 : 0); n("_bars", 1); n("_sail", 1); n("_ladder", inRound(s, "stay", 1) && isSolved(s) ? 1 : 0); n("_snip", 0);
  for (const k of ["deg", "beta", "gamma", "boom", "apex", "tilt", "len"]) n(`_${k}`, s[k]);
  n("_type", s.job === "free" ? specialType(measure(s)) : "");
  if (cuttable0(s)) n("_ok", coords(s));
}
const cuttable0 = s => s.job !== "free";
const where = s => ({ job: JOBS.indexOf(s.job) + 1, round: s.round + 1 });
const say = (s, text, x, y) => { s._say = { text, x, y, t: 2.4 }; };
function rest(s) { for (const k of Object.keys(s)) if (k[0] === "_") { if (!["_clock", "_geo", "_hot"].includes(k)) delete s[k]; } const t = s._clock; delete s._clock; wake(s); s._clock = t ?? 0; }
/** Something may have been solved: write it down and tell the host, once. */
function settle(s, api) {
  if (book(s)) {
    s._party = 0.01;
    api.emit("round-solved", where(s), "goal");
    if (jobDone(s)) api.emit("job-finished", { job: JOBS.indexOf(s.job) + 1, jobs: jobsDone(s) }, "goal");
  }
  api.sync();
}
function begin(s, api, start) {
  start();
  rest(s);
  api.emit("round-started", where(s), "action");
  api.sync();
}
const firstOpen = (s, job) => { for (let i = 0; i < ROUNDS[job]; i++) if (!isWon(s, job, i)) return i; return 0; };
function pick(s, api, i) {
  wake(s);
  if (!choose(s, i)) return;
  s._say = undefined; if (s.job === "rope") s._lift = 0;
  api.emit("guess-made", { ...where(s), choice: i + 1 }, "action");
  settle(s, api);
}
function snipIt(s, api) { wake(s); if (!cut(s)) return; s._snip = 1; s._from = {}; api.sync(); }
/** Corner i goes to the peg, flying from where it was let go. */
function tearIt(s, api, i, from) {
  wake(s);
  if (!tear(s, i)) return;
  s._from[i] = { ...from, t: 0 }; s._snip = 1;
  const v = measure(s), shown = anglesOf(v);
  api.emit("corner-torn", { corner: i + 1, angle: shown[i], count: s.torn.length }, "action");
  if (s.torn.length === 3) { s._line = 0; api.emit("angles-added", { a: shown[0], b: shown[1], c: shown[2], sum: 180 }, "result"); }
  settle(s, api);
}
function helpTear(s, api) { wake(s); if (s._auto || !s.tearing) return; s._auto = { t: 1 }; api.sync(); }
function liftLine(s, api) { wake(s); if (!raise(s)) return; if (s._up >= 1) s._up = 0; api.emit("parallel-drawn", {}, "action"); settle(s, api); }
function lay(s, api, who, slot, from) {
  wake(s);
  if (!layAngle(s, who, slot)) return;
  if (from) s._from[who] = { ...from, t: 0 }; else delete s._from[who];
  api.emit("angle-laid", { angle: who + 1, place: slot + 1, fits: slot >= 0 && fits(s, slot) ? 1 : 0 }, "action");
  settle(s, api);
}
function tryIt(s, api) { wake(s); if (!canTest(s) || s._test) return; s._test = { t: 0 }; s._drag = undefined; api.sync(); }
function tested(s, api) {
  if (!test(s)) return;
  const patch = s.job === "patch", need = patch ? patchOf(s).need : stayOf(s).need, value = patch ? s.deg : s.len;
  s._sail = 0;
  api.emit("number-tried", { ...where(s), value, difference: value - need }, "result");
  settle(s, api);
}
function measureIt(s, api) { wake(s); if (!check(s)) return; s._bars = 0; api.emit("order-checked", { ...where(s), right: orderRight(s) ? 1 : 0 }, "result"); settle(s, api); }
function pullIt(s, api) {
  wake(s);
  if (!pull(s)) return;
  const [a, b, c] = parts(s);
  api.emit("rope-pulled", { first: a, middle: b, last: c, closes: closing(parts(s)) === "triangle" ? 1 : 0, right: isRight(parts(s)) ? 1 : 0 }, "result");
  settle(s, api);
}
function pourIt(s, api, i) {
  wake(s);
  if (!pour(s, i)) return;
  s._pour[i] = 0;
  const w = water(s);
  api.emit("water-poured", { water: w.given, room: w.room, angle: 90 }, "result");
  settle(s, api);
}
function slideIt(s, api, i, from) { wake(s); if (!moveTriangle(s, i)) return; s._slide[i] = 0; s._from[i] = from; api.emit("triangle-moved", { triangle: i, count: s.moved.length }, "action"); settle(s, api); }
function rankIt(s, api, i) { wake(s); if (tapRank(s, i)) { api.emit("place-given", { ...where(s), item: i + 1, place: s.order.indexOf(i) + 1 }, "action"); api.sync(); } }
/** A pole, the crane, corner A or the board has been let go. */
function letGo(s, api) {
  wake(s);
  if (drop(s) && inRound(s, "pour", 1)) { const w = water(s); api.emit("water-poured", { water: w.given, room: Math.round(w.room * 100) / 100, angle: s.apex }, "result"); }
  settle(s, api);
}
function shaped(s, api, i) {
  wake(s);
  const m = measure(s);
  if (s.job === "free") {
    const type = specialType(m);
    if (type && type !== s._type) api.emit("special-triangle", { type }, "goal");
    s._type = type;
  } else { s._ok = coords(s); }
  api.sync();
}
function equilateral(s, api) {
  const [A, B] = points(s), list = equilateralApexes(A, B), ok = p => p[0] >= 0 && p[0] <= W && p[1] >= 0 && p[1] <= H;
  if (measure(s).sq[2] === 0) { say(s, "A và B đang trùng nhau", s._geo ? s._geo.w / 2 : 0, 0); return; }
  const C = list.find(ok);
  if (C) [s.cx, s.cy] = C; else Object.assign(s, { ax: 4, ay: 3, bx: 10, by: 3 }, (([cx, cy]) => ({ cx, cy }))(equilateralApexes([4, 3], [10, 3])[0]));
  shaped(s, api);
}

function press(s, api, b) {
  if (b.off || b.dead) return;
  s._press = b.kind + (b.i ?? "");
  if (b.kind === "tab") begin(s, api, () => startRound(s, b.job, firstOpen(s, b.job)));
  else if (b.kind === "dot") begin(s, api, () => startRound(s, s.job, b.i));
  else if (b.kind === "act") { b.run(s, api); api.sync(); }
  else if ((b.kind === "minus" || b.kind === "plus") && !s._test) {
    const d = b.kind === "plus" ? 1 : -1, key = s.job === "patch" ? "deg" : "len", v = s[key];
    if (key === "deg") setDeg(s, v + d); else setLen(s, v + d);
    if (s[key] !== v) api.emit("param", { key, value: s[key] }, "param");
    api.sync();
  }
}

// ---------- pointer ----------
const LOCKED = "Đoán trước đã nhé: chọn một câu trả lời ở dưới";
/** What lies under the pointer in the scene. */
function grab(s, g, p) {
  const m = g.small, q = [p.x, p.y], near = (a, r) => dist(q, a) < r, R = m ? 26 : 32, nearest = (list, r) => { const d = list.map(a => dist(q, a)), i = d.indexOf(Math.min(...d)); return d[i] < r ? i : -1; };
  if (s.job === "free" || inRound(s, "tear", 0, 1)) {
    const z = s.job === "free" ? freeGeo(g) : tearGeo(g), P = points(s).map(z.P), G = centre(P);
    if (canShape(s)) { const i = nearest(P.map(a => outward(a, G, g.kr * 0.5)), R); if (i >= 0) return { kind: "vertex", i, from: P[i] }; return null; }
    if (!s.tearing || s._auto) return null;
    const ws = [0, 1, 2].map(i => wedge(P, i, z.cap)), d = ws.map(w => (s.torn.includes(w.i) ? Infinity : Math.min(dist(q, P[w.i]), dist(q, polar(P[w.i], w.R * 0.55, w.a0 + w.ang / 2))))), i = d.indexOf(Math.min(...d));
    return d[i] < Math.max(R, ws[i].R * 0.6) ? { kind: "corner", i, from: P[i] } : null;
  }
  if (inRound(s, "tear", 2)) {
    const z = whyGeo(g);
    if (!s.lineUp) return Math.abs(p.y - z.y0) < (m ? 20 : 28) ? { kind: "rope" } : null;
    if (isSolved(s)) return null;
    const ws = [0, 1, 2].map(i => wedge(z.P, i, z.cap)), k = [0, 1].find(j => s.slots[j] > 0 && near(polar(z.P[0], z.cap * 0.6, j ? rad(PROOF.c) / 2 : Math.PI - rad(PROOF.b) / 2), z.cap * 0.5));
    if (k !== undefined) return { kind: "copy", i: s.slots[k], from: z.P[0], rot: slotTurn(ws[s.slots[k]], k) };
    const i = [1, 2].find(j => near(polar(z.P[j], z.cap * 0.5, ws[j].a0 + ws[j].ang / 2), Math.max(R, z.cap * 0.55)));
    return i ? { kind: "copy", i, from: z.P[i], rot: 0 } : null;
  }
  if (inRound(s, "patch", 0, 2)) {
    if (isSolved(s) || s._test) return null;
    const z = patchGeo(s, g), tip = polar(z.F, Math.max(z.R, m ? 36 : 60) + (m ? 6 : 8), -rad(s.deg));
    if (s.tried) return near(polar(z.spot, z.R * 0.6, z.ext ? -rad(s.deg) / 2 : z.from + rad(s.deg) / 2), z.R * 0.7) ? { kind: "unpatch" } : null;
    return near(tip, R + 4) || (near(z.F, z.R + 14) && !near(z.F, 12)) ? { kind: "fan" } : null;
  }
  if (inRound(s, "patch", 1)) { const z = twinGeo(s, g), i = nearest([z.hb, z.hc], R); return i >= 0 ? { kind: "pole", i: i + 1, key: i ? "gamma" : "beta" } : null; }
  if (inRound(s, "rank", 0)) return near(craneGeo(s, g).C, R + 4) ? { kind: "boom", key: "boom" } : null;
  if (inRound(s, "rank", 1, 2)) {
    if (isSolved(s)) return null;
    const z = rankGeo(s, g);
    if (s.round === 2) { const i = nearest(z.P.map(a => outward(a, z.G, m ? 10 : 14)), m ? 34 : 56); return i >= 0 ? { kind: "angle", i } : null; }
    const d = [0, 1, 2].map(i => toSegment(q, z.P[(i + 1) % 3], z.P[(i + 2) % 3])), i = d.indexOf(Math.min(...d));
    return d[i] < (m ? 26 : 38) ? { kind: "side", i } : null;
  }
  if (s.job === "rope") {
    if (inRound(s, "rope", 0, 2) && s.pick < 0) return null;
    const z = ropeGeo(s, g), ends = ropeEnds(z, parts(s), s._lift), pegs = canPeg(s) ? nearest([z.B, z.C], R) : -1, e = canPull(s) ? nearest(ends, R + 6) : -1;
    if (pegs >= 0 && (e < 0 || dist(q, [z.B, z.C][pegs]) <= dist(q, ends[e]))) return { kind: "peg", i: pegs };
    return e >= 0 ? { kind: "end", i: e } : null;
  }
  if (inRound(s, "pour", 0)) { const z = tankGeo(s, g); const i = [[1, z.px.ca], [2, z.px.ab]].find(([k, pts]) => !s.pours.includes(k) && near(mid(pts[0], pts[2]), dist(pts[0], pts[1]) * 0.62)); return i ? { kind: "tank", i: i[0] } : null; }
  if (inRound(s, "pour", 1)) { const z = tankGeo(s, g); return near([z.px.A[0], z.px.A[1] - g.kr * 0.7], R + 6) ? { kind: "apex", key: "apex" } : null; }
  if (inRound(s, "pour", 2)) { const z = frameGeo(g), i = frameTriangles().findIndex((t, j) => j && !s.moved.includes(j) && insideTri(q, t.pts.map(z.P))); return i > 0 ? { kind: "tri", i } : null; }
  if (inRound(s, "stay", 0, 1)) {
    if (isSolved(s) || s._test) return null;
    const z = stayGeo(s, g);
    if (s.round) return Math.abs(p.x - z.foot[0]) < (m ? 34 : 56) && Math.abs(p.y - (z.base - s.len * z.u)) < R ? { kind: "flag" } : null;
    return Math.abs(p.x - (z.x0 + s.len * z.u)) < (m ? 28 : 46) && p.y > z.ty - (m ? 42 : 76) && p.y < z.ty + (m ? 18 : 30) ? { kind: "cutter" } : null;
  }
  if (inRound(s, "stay", 2)) { const z = doorGeo(s, g); return near(z.hi, R + 4) || toSegment(q, z.lo, z.hi) < (m ? 14 : 18) ? { kind: "board", key: "tilt" } : null; }
  return null;
}
function toSegment(p, a, b) { const l = dist(a, b) ** 2 || 1, t = clamp(((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l, 0, 1); return dist(p, mixP(a, b, t)); }
function insideTri(p, [a, b, c]) { const f = (u, v) => (v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]), x = f(a, b), y = f(b, c), z = f(c, a); return (x >= 0 && y >= 0 && z >= 0) || (x <= 0 && y <= 0 && z <= 0); }
const NEEDS_GUESS = ["pole", "boom", "tank", "apex", "tri", "board"];

function drag(s, g, p) {
  const d = s._drag;
  d.x = p.x; d.y = p.y; d.dx = p.x - d.x0; d.dy = p.y - d.y0;
  if (!d.moved && Math.hypot(d.dx, d.dy) > 4) d.moved = true;
  if (!d.moved) return;
  if (d.kind === "vertex") { const z = s.job === "free" ? freeGeo(g) : tearGeo(g); moveVertex(s, d.i, ...z.inv({ x: p.x + d.ox, y: p.y + d.oy })); }
  else if (d.kind === "fan") { const z = patchGeo(s, g); let a = deg(Math.atan2(z.F[1] - p.y, p.x - z.F[0])); if (a < 0) a = a < -90 ? 180 : 0; setDeg(s, a); s._deg = s.deg; }
  else if (d.kind === "pole") { const z = twinGeo(s, g), o = d.i === 1 ? z.B : z.C, a = deg(Math.atan2(o[1] - p.y, (p.x - o[0]) * (d.i === 1 ? 1 : -1))); turn(s, d.key, a < -90 ? 180 : a); }
  else if (d.kind === "boom") { const z = craneGeo(s, g), a = deg(Math.atan2(z.A[1] - p.y, p.x - z.A[0])); turn(s, "boom", a < -90 ? 180 : a); s._boom = s.boom; }
  else if (d.kind === "apex") { let best = 90, top = Infinity; for (let v = APEX.min; v <= APEX.max; v++) { const y = Math.abs(tankGeo(s, g, v).px.A[1] - (p.y + d.oy)); if (y < top) { top = y; best = v; } } turn(s, "apex", best); s._apex = s.apex; }
  else if (d.kind === "board") { const z = doorGeo(s, g, s.tilt), o = [z.x, (z.lo[1] + z.hi[1]) / 2]; turn(s, "tilt", catchTilt(clamp(deg(Math.atan2(o[1] - p.y, Math.max(0.01, p.x - o[0]))), 0, 90))); }
  else if (d.kind === "peg") { const z = ropeGeo(s, g); if (setPeg(s, d.i, (p.x - z.x0) / z.u)) s._lift = Math.min(s._lift, 0.6); }
  else if (d.kind === "end") { const z = ropeGeo(s, g), list = parts(s), left = d.i === 0, o = left ? z.B : z.C, full = 180 - ropeAngles(list)[left ? 0 : 1]; const a = clamp(deg(Math.atan2(o[1] - p.y, (o[0] - p.x) * (left ? 1 : -1))), 0, 180); d.lift = clamp(full > 1 ? a / full : (z.y - p.y) / (z.u * 2), 0, 1); }
  else if (d.kind === "cutter") { const z = stayGeo(s, g); setLen(s, (p.x + d.ox - z.x0) / z.u); }
  else if (d.kind === "flag") { const z = stayGeo(s, g); setLen(s, (z.base - p.y - d.oy) / z.u); }
  else if (d.kind === "copy") { const z = whyGeo(g), at0 = [p.x + d.ox, p.y + d.oy], far = dist(at0, z.P[0]); d.slot = far < z.cap * 1.5 ? (at0[0] < z.P[0][0] ? 0 : 1) : -1; const w = wedge(z.P, d.i, z.cap), to = d.slot >= 0 ? slotTurn(w, d.slot) : d.i === 1 ? Math.PI : -Math.PI; d.rot = mix(0, to, ease(1 - (far - z.cap * 0.4) / (z.h * 0.8))); }
}
function release(s, api, g) {
  const d = s._drag;
  s._drag = undefined;
  if (!d) return;
  const spot = { x: d.x + d.ox, y: d.y + d.oy };
  if (d.kind === "vertex") { if (d.moved) { api.emit("vertex-dropped", { vertex: NAMES[d.i], x: points(s)[d.i][0], y: points(s)[d.i][1] }, "action"); shaped(s, api); } }
  else if (d.kind === "corner") {
    const z = tearGeo(g), P = points(s).map(z.P), w = wedge(P, d.i, z.cap);
    if (!d.moved) tearIt(s, api, d.i, { x: P[d.i][0], y: P[d.i][1], rot: 0 });
    else { const c = { x: spot.x, y: spot.y, rot: cornerTurn({ ...s, _drag: d }, z, w) }; if (spot.x > z.rx - 12 || dist([spot.x, spot.y], z.O) < z.cap * 1.3) tearIt(s, api, d.i, c); else s._home = { i: d.i, ...c, t: 0 }; }
  } else if (d.kind === "rope") { const z = whyGeo(g); if (!d.moved || d.y < z.y0 - z.h * 0.2) { const at0 = clamp((z.y0 - d.y) / (z.h * 0.7), 0, 0.98); s._up = d.moved ? 1 - Math.cbrt(1 - at0) : 0; liftLine(s, api); } }
  else if (d.kind === "copy") {
    const empty = [0, 1].find(k => s.slots[k] < 0);
    if (!d.moved) { if (s.slots.includes(d.i)) lay(s, api, d.i, -1); else if (empty !== undefined) lay(s, api, d.i, empty, { ...spot, rot: d.rot ?? 0 }); }
    else if ((d.slot ?? -1) >= 0) lay(s, api, d.i, d.slot, { ...spot, rot: d.rot ?? 0 }); else lay(s, api, d.i, -1);
  } else if (d.kind === "unpatch") { s.tried = false; s._fan = 1; api.sync(); }
  else if (d.kind === "side" || d.kind === "angle") rankIt(s, api, d.i);
  else if (d.kind === "end") { s._lift = d.lift ?? 0; if (!d.moved || s._lift > 0.35) pullIt(s, api); }
  else if (d.kind === "peg") { if (d.moved) { api.emit("rope-divided", { first: s.p, middle: s.q - s.p, last: KNOTS - s.q }, "action"); api.sync(); } }
  else if (d.kind === "tank") { const z = tankGeo(s, g), b = z.px.big, c = mid(b[0], b[2]), pts = d.i === 1 ? z.px.ca : z.px.ab, o = mid(pts[0], pts[2]); if (!d.moved || dist([o[0] + d.dx, o[1] + d.dy], c) < 4 * z.u || dist([d.x, d.y], c) < 3.2 * z.u) pourIt(s, api, d.i); }
  else if (d.kind === "tri") { const z = frameGeo(g), t = frameTriangles()[d.i], to = [t.slide[0] * z.u, -t.slide[1] * z.u]; if (!d.moved || dist([d.dx, d.dy], to) < 1.7 * z.u) slideIt(s, api, d.i, d.moved ? [d.dx, d.dy] : [0, 0]); }
  else if (["fan", "cutter", "flag"].includes(d.kind)) { const key = d.kind === "fan" ? "deg" : "len"; if (d.moved && s[key] !== d.v0) api.emit("param", { key, value: s[key] }, "param"); api.sync(); }
  else if (d.key) { if (d.moved) { api.emit("part-turned", { ...where(s), angle: s[d.key] }, "action"); letGo(s, api); } }
}

function step(s, dt, api) {
  wake(s);
  s._clock += dt;
  const go = (key, to, rate = 14) => { s[key] += (to - s[key]) * (1 - Math.exp(-rate * dt)); if (Math.abs(to - s[key]) < 1e-3) s[key] = to; };
  for (const k of ["deg", "beta", "gamma", "boom", "apex", "tilt", "len"]) go(`_${k}`, s[k]);
  go("_fan", 0, 7); go("_lift", s.pulled ? 1 : 0, s.pulled ? 5 : 8); go("_snip", 0, 3);
  for (const [k, r] of [["_line", 1.1], ["_bars", 1.2], ["_sail", 0.9]]) s[k] = Math.min(1, s[k] + dt * r);
  if (s.lineUp) s._up = Math.min(1, s._up + dt * 1.3);
  for (const f of Object.values(s._from)) if (f && f.t < 1) f.t = Math.min(1, f.t + dt * 2.2);
  for (const o of [s._pour, s._slide]) for (const k of Object.keys(o)) o[k] = Math.min(1, o[k] + dt * (o === s._pour ? 0.8 : 1.6));
  if (s._home && (s._home.t += dt * 3) >= 1) s._home = undefined;
  if (s._party && (s._party += dt) > 2.8) s._party = 0;
  if (s._say && (s._say.t -= dt) <= 0) s._say = undefined;
  if (s._auto && (s._auto.t += dt * 1.7) >= 1) { // the crab tears the rest, one by one
    const i = [0, 1, 2].find(k => !s.torn.includes(k));
    if (i === undefined || !s.tearing) s._auto = undefined;
    else { s._auto.t = 0; const g = s._geo, p = g ? tearGeo(g).P(points(s)[i]) : [0, 0]; tearIt(s, api, i, { x: p[0], y: p[1], rot: 0 }); if (s.torn.length === 3) { s._auto = undefined; api.sync(); } }
  }
  const ladder = inRound(s, "stay", 1);
  if (s._test) { s._test.t += dt / (ladder ? 0.95 : 0.8); if (ladder) s._ladder = ease(s._test.t); if (s._test.t >= 1) { s._test = undefined; s._hold = 1.1; tested(s, api); } }
  else if (ladder && s._ladder > 0 && !isSolved(s)) { if ((s._hold = (s._hold ?? 0) - dt) <= 0) s._ladder = Math.max(0, s._ladder - dt * 1.6); }
}

// ---------- panel ----------
/** The question, the answers and the buttons of the moment: everything the scene offers, for keyboard use. */
function ask(box0, api) {
  const head = document.createElement("strong"), text = document.createElement("p"), grid = document.createElement("div");
  Object.assign(text.style, { margin: "0", lineHeight: "1.45", fontSize: "13.5px" });
  Object.assign(grid.style, { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" });
  text.setAttribute("aria-live", "polite");
  box0.append(head, text, grid);
  let sig = null;
  const button = (a, wide) => { const b = document.createElement("button"); b.type = "button"; b.textContent = a.label; b.className = a.primary ? "primary" : ""; b.disabled = !!a.off; if (wide) b.style.gridColumn = "1 / -1"; if (a.on !== undefined) b.setAttribute("aria-pressed", String(a.on)); b.addEventListener("click", () => { a.run(api.state, api); api.sync(); }); grid.append(b); };
  return () => {
    const s = api.state;
    wake(s);
    const v = words(s);
    head.textContent = title(s); text.textContent = v.text; text.style.color = v.tone === "good" ? GREEN : v.tone === "bad" ? BAD : "";
    const list = s.job === "free" ? [] : [...acts(s), ...extras(s)];
    const next = JSON.stringify([s.job, s.round, s.turn, list.map(a => [a.label, a.off, a.primary, a.on])]);
    if (next === sig) return;
    sig = next;
    const kept = grid.contains(document.activeElement) ? [...grid.children].indexOf(document.activeElement) : -1;
    grid.replaceChildren();
    list.forEach(a => button(a, list.length === 1 || (list.length === 3 && list.some(q => q.label.length > 14))));
    if (kept >= 0) grid.children[Math.min(kept, grid.childElementCount - 1)]?.focus();
  };
}
/** Things that are done by hand in the scene and have no button there. */
function extras(s) {
  if (isSolved(s)) return [];
  if (inRound(s, "tear", 0, 1) && s.tearing && s.torn.length < 3) return NAMES.map((n, i) => ({ label: `Xé góc ${n}`, off: s.torn.includes(i), run: (q, api) => { const g = q._geo, p = g ? tearGeo(g).P(points(q)[i]) : [0, 0]; tearIt(q, api, i, { x: p[0], y: p[1], rot: 0 }); } }));
  if (inRound(s, "tear", 2) && s.lineUp) return [1, 2].flatMap(who => [0, 1].map(k => ({ label: `Góc ${NAMES[who]} sang ${k ? "phải" : "trái"} A`, on: s.slots[k] === who, run: (q, api) => lay(q, api, who, q.slots[k] === who ? -1 : k) })));
  if (inRound(s, "rank", 1, 2)) return [2, 0, 1].map(i => ({ label: s.round === 1 ? `Cạnh ${SIDE_NAMES[i]}${s.order.includes(i) ? `: ${s.order.indexOf(i) + 1}` : ""}` : `Góc ${NAMES[i]}${s.order.includes(i) ? `: ${s.order.indexOf(i) + 1}` : ""}`, on: s.order.includes(i), run: (q, api) => rankIt(q, api, i) }));
  return [];
}
const commit = (s, api) => letGo(s, api);
const vertexSlider = (key, label, max, i) => ({ type: "slider", key, label, min: 0, max, step: 0.5, digits: 1, visible: s => s.job === "free" || inRound(s, "tear", 0, 1), disabled: s => !canShape(s), onChange: s => { wake(s); if (panelVertex(s, s._ok)) s._ok = s.job === "free" ? s._ok : coords(s); }, onCommit: (s, api) => shaped(s, api, i) });
const turning = (key, label, range) => ({ type: "slider", key, label, ...range, unit: "°", digits: 0, visible: s => (key === "beta" || key === "gamma" ? inRound(s, "patch", 1) : key === "boom" ? inRound(s, "rank", 0) : key === "apex" ? inRound(s, "pour", 1) : inRound(s, "stay", 2)), disabled: s => !canTurn(s, key), onCommit: commit });

mount({
  slug: "tam-giac",
  version: "1.0.0",
  title: "Tam giác: góc, cạnh và diện tích",
  hint: "Đoán trước, rồi tự tay xé góc, vá buồm, căng dây, đổ nước ngay trong hình để thử. Mỗi con thuyền là một việc.",
  initialState,
  sanitize,
  transport: false,
  step,
  draw,
  controls: [
    { type: "custom", render: ask },
    { type: "slider", key: "deg", label: "Mở miếng vá", ...DEG, unit: "°", digits: 0, visible: s => inRound(s, "patch", 0, 2), disabled: s => isSolved(s) || !!s._test, onChange: s => { wake(s); if (s.tried) s._fan = 1; panelDeg(s); } },
    { type: "slider", key: "len", label: "Số mét em đặt", ...LEN, unit: "m", digits: 0, visible: s => inRound(s, "stay", 0, 1), disabled: s => isSolved(s) || !!s._test, onChange: panelLen },
    turning("beta", "Góc B (cột trái)", POLE), turning("gamma", "Góc C (cột phải)", POLE), turning("boom", "Góc A của cần trục", BOOM), turning("apex", "Góc A", APEX), turning("tilt", "Nghiêng ván", TILT),
    { type: "stepper", key: "p", label: "Cọc thứ nhất ở nút", min: 1, max: KNOTS - 2, step: 1, visible: s => inRound(s, "rope", 0, 1) && canPeg(s), onChange: s => panelPeg(s, 0) },
    { type: "stepper", key: "q", label: "Cọc thứ hai ở nút", min: 2, max: KNOTS - 1, step: 1, visible: s => inRound(s, "rope", 0, 1) && canPeg(s), onChange: s => panelPeg(s, 1) },
    { type: "select", key: "job", label: "Việc của em", options: JOBS.map((job, i) => ({ value: job, label: `${i + 1}. ${JOB_NAMES[job]}` })), onChange: (s, api) => begin(s, api, () => startRound(s, s.job, firstOpen(s, s.job))) },
    { type: "stepper", key: "round", label: "Bài số", min: 0, max: 2, step: 1, visible: s => s.job !== "free", format: (v, s) => (s.job === "free" ? "1" : `${v + 1}/3 (lớp ${GRADE[s.job][v] ?? 7})`), onChange: (s, api) => begin(s, api, () => startRound(s, s.job, s.round)) },
    { type: "select", key: "show", label: "Vẽ thêm", options: [{ value: "none", label: "(không vẽ thêm)" }, { value: "squares", label: "Ô vuông trên ba cạnh" }, { value: "medians", label: "Ba đường trung tuyến, trọng tâm G" }, { value: "altitudes", label: "Ba đường cao, trực tâm H" }], visible: s => s.job === "free" },
    { type: "button", label: "Dựng tam giác đều trên AB", visible: s => s.job === "free", action: equilateral },
    { type: "heading", label: "Ba đỉnh trên lưới", visible: s => s.job === "free" || inRound(s, "tear", 0, 1) },
    vertexSlider("ax", "A: sang phải", W, 0), vertexSlider("ay", "A: lên cao", H, 0), vertexSlider("bx", "B: sang phải", W, 1), vertexSlider("by", "B: lên cao", H, 1), vertexSlider("cx", "C: sang phải", W, 2), vertexSlider("cy", "C: lên cao", H, 2),
    { type: "heading", label: "Xưởng buồm của em" },
    { type: "select", key: "cloth", label: "Màu vải", options: CLOTHS.map(value => ({ value, label: CLOTH[value][2] })) },
    { type: "select", key: "pattern", label: "Hoa văn", options: PATTERNS.map(value => ({ value, label: PATTERN_NAMES[value] })) },
    { type: "select", key: "hat", label: "Mũ của bác Cua", options: HATS.map(value => ({ value, label: HAT_NAMES[value] })) },
  ],
  readouts: [
    { label: "Chu vi (đơn vị)", value: s => { const m = measure(s); return s.job !== "free" || m.degenerate ? "–" : freeNumbers(m).perimeter; } },
    { label: "Diện tích (ô vuông)", value: s => { const m = measure(s); return s.job !== "free" || m.degenerate ? "–" : freeNumbers(m).area; } },
    { label: "Bài đã xong ở việc này", value: s => (s.job === "free" ? "–" : `${wonCount(s)} trong ${ROUNDS[s.job]}`) },
    { label: "Thuyền đã có buồm", value: s => `${jobsDone(s)} trong ${WORK.length}` },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view), b = buttons(s, g).find(q => inBox(q, p, q.kind === "dot" ? 3 : 1));
      if (b) { press(s, api, b); return true; }
      const hit = grab(s, g, p);
      if (!hit) return false;
      if (NEEDS_GUESS.includes(hit.kind) && s.pick < 0) { say(s, LOCKED, p.x, p.y - 40); return false; }
      s._drag = { ...hit, x: p.x, y: p.y, x0: p.x, y0: p.y, dx: 0, dy: 0, ox: 0, oy: 0, moved: false, v0: hit.kind === "fan" ? s.deg : s.len };
      if (hit.from) { s._drag.ox = hit.from[0] - p.x; s._drag.oy = hit.from[1] - p.y; }
      if (hit.kind === "cutter") { const z = stayGeo(s, g); s._drag.ox = z.x0 + s.len * z.u - p.x; }
      if (hit.kind === "flag") { const z = stayGeo(s, g); s._drag.oy = z.base - s.len * z.u - p.y; }
      if (hit.kind === "apex") s._drag.oy = tankGeo(s, g).px.A[1] - p.y;
      if (hit.kind === "end") s._drag.lift = s._lift;
      if (hit.kind === "corner") s._home = undefined;
      cursor("grabbing");
      return true;
    },
    move(p, s, api, view) { if (s._drag) drag(s, geo(view), p); },
    up(p, s, api, view) { cursor(""); s._press = undefined; if (s._drag) { drag(s, geo(view), p); release(s, api, geo(view)); } },
    hover(p, s, api, view) {
      wake(s);
      const g = geo(view), b = buttons(s, g).find(q => !q.dead && inBox(q, p, 1)), hit = b ? null : grab(s, g, p);
      s._hot = b ? (b.kind === "tab" ? `tab${b.job}` : b.kind + (b.i ?? "")) : hit ? hit.kind + (hit.i ?? "") : "";
      cursor(b ? (b.off ? "" : "pointer") : hit ? (["side", "angle"].includes(hit.kind) ? "pointer" : "grab") : "");
    },
  },
});
function cursor(value) { const cv = document.querySelector("canvas"); if (cv && cv.style.cursor !== value) cv.style.cursor = value; }
