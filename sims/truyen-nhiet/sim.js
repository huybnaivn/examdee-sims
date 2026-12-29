import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  MATERIALS, material, SPOON, SPOONS_HELD, PAW, TUBE, ROOM, SURFACES, YARD, BAG, ICE, FLASK, PIECES, JOBS, ASK, LETTERS, RANGE, speedOf,
  num, deg, duration, jobOf, partKey, isDone, markDone, locked, guessRight, seasonOf, nextPart, PART_KEYS, startPart, canSet, asked, spoonIds, plateIds, setPiece, snap,
  initialState, sanitize, handleTemperature, spoonLine, soaked, offerSpoon, touchLine, lineStep, skinTemperature, heatIntoPlate, touchReady, touchVerdict,
  velocityAt, tubeTemperature, iceLeft, flameGap, spots, flaskFlows, newRun, advance, verdict,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#2b2745", PLUM = "#4b3b86", PAPER = "#fff8ea", EDGE = "#dcc7a2", AMBER = "#ffb454", EMBER = "#ef5f35", GOOD = "#17714c", WARN = "#9a4a08";
const METAL = { copper: ["#f0a679", "#b9623a"], aluminium: ["#e9edf5", "#a9b3c6"], steel: ["#b9c0d0", "#727c92"], glass: ["#dff3f4", "#9fcdd2"], wood: ["#dcae74", "#a8743f"] };
const NEEDS = { stopper: "Nút bần", shell: "Vỏ thứ hai", vacuum: "Hút chân không", silver: "Tráng bạc" };
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, q) => a + (b - a) * q;
const hexes = {};
const rgb = hex => (hexes[hex] ??= [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
const blend = (a, b, q) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(mix(v, y[i], clamp(q, 0, 1)))).join(",")})`; };

// Cold to hot. Every place that uses it also prints the temperatures.
const RAMP = [[0, "#3a49b5"], [0.28, "#6fa4ea"], [0.5, "#f0e4d8"], [0.72, "#ffb04f"], [1, "#df3b2a"]];
const heatRgb = (t, lo, hi) => {
  const q = clamp((t - lo) / (hi - lo), 0, 1), i = Math.max(1, RAMP.findIndex(r => r[0] >= q)), a = RAMP[i - 1], b = RAMP[i];
  const f = (q - a[0]) / (b[0] - a[0]), x = rgb(a[1]), y = rgb(b[1]);
  return x.map((v, k) => mix(v, y[k], f));
};
const heat = (t, lo, hi) => `rgb(${heatRgb(t, lo, hi).map(Math.round).join(",")})`;

// ---------- text and shapes ----------
function txt(c, text, x, y, { size = 13, weight = 500, color = INK, align = "left", halo } = {}) {
  c.font = `${weight} ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = "middle";
  if (halo) { c.strokeStyle = halo; c.lineWidth = Math.max(2.5, size * 0.26); c.lineJoin = "round"; c.strokeText(text, x, y); }
  c.fillStyle = color; c.fillText(text, x, y);
}
const wide = (c, text, size, weight = 500) => { c.font = `${weight} ${size}px ${FONT}`; return c.measureText(text).width; };
function fit(c, text, x, y, maxW, style) { const size = style.size * Math.min(1, maxW / wide(c, text, style.size, style.weight)); txt(c, text, x, y, { ...style, size }); }
function wrap(c, text, maxW, size, weight) {
  c.font = `${weight} ${size}px ${FONT}`;
  const lines = [""];
  for (const word of text.split(" ")) {
    const last = lines.length - 1, next = lines[last] ? `${lines[last]} ${word}` : word;
    if (lines[last] && c.measureText(next).width > maxW) lines.push(word); else lines[last] = next;
  }
  return lines;
}
/** Text that fills the box x, y, w, h, set smaller until it fits. */
function block(c, text, x, y, w, h, { size, min = 9, lead = 1.24, weight = 500, align = "left", color = INK }) {
  let lines = wrap(c, text, w, size, weight);
  while (lines.length * size * lead > h && size > min) lines = wrap(c, text, w, (size -= 0.25), weight);
  const top = y + h / 2 - ((lines.length - 1) * size * lead) / 2;
  lines.forEach((line, i) => txt(c, line, align === "center" ? x + w / 2 : x, top + i * size * lead, { size, weight, color, align }));
}
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const box = (c, x, y, w, h, r, fill, stroke, lw = 1) => { rr(c, x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } };
const oval = (c, x, y, rx, ry = rx, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); c.fill(); };
const line = (c, pts, color, lw, cap = "round") => { c.beginPath(); pts.forEach((p, i) => c[i ? "lineTo" : "moveTo"](p[0], p[1])); c.strokeStyle = color; c.lineWidth = lw; c.lineCap = cap; c.lineJoin = "round"; c.stroke(); };
const down = (c, y0, y1, ...stops) => { const q = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => q.addColorStop(i / (stops.length - 1), s)); return q; };
const across = (c, x0, x1, ...stops) => { const q = c.createLinearGradient(x0, 0, x1, 0); stops.forEach((s, i) => q.addColorStop(i / (stops.length - 1), s)); return q; };
const glow = (c, x, y, r, color, a) => { const q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, color.replace("A", a)); q.addColorStop(1, color.replace("A", 0)); c.fillStyle = q; c.fillRect(x - r, y - r, 2 * r, 2 * r); };
/** A small label. Returns its box. */
function tag(c, text, x, y, { size = 12, color = INK, bg = PAPER, edge = EDGE, align = "center", weight = 700, pad = size * 0.5 } = {}) {
  const w = wide(c, text, size, weight) + pad * 2, h = size * 1.6, left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  box(c, left, y - h / 2, w, h, h * 0.36, bg, edge, 1);
  txt(c, text, left + w / 2, y + size * 0.04, { size, weight, color, align: "center" });
  return { x: left, y: y - h / 2, w, h };
}
function tip(c, x, y, a, z, color) { c.fillStyle = color; c.beginPath(); c.moveTo(x, y); c.lineTo(x - z * Math.cos(a - 0.5), y - z * Math.sin(a - 0.5)); c.lineTo(x - z * Math.cos(a + 0.5), y - z * Math.sin(a + 0.5)); c.closePath(); c.fill(); }
/** Radiation is always drawn as a travelling wave, conduction as a zigzag, convection as a curl. */
function wave(c, x1, y1, x2, y2, { amp = 4, len = 14, color = EMBER, lw = 2, phase = 0 } = {}) {
  const L = Math.hypot(x2 - x1, y2 - y1), a = Math.atan2(y2 - y1, x2 - x1), z = Math.max(5, lw * 3.2);
  if (L < 4) return;
  c.save(); c.translate(x1, y1); c.rotate(a); c.beginPath();
  for (let q = 0; q <= L - z; q += 2) c.lineTo(q, amp * Math.min(1, q / 8, (L - z - q) / 8 + 0.1) * Math.sin((q / len) * TAU - phase));
  c.strokeStyle = color; c.lineWidth = lw; c.lineCap = "round"; c.lineJoin = "round"; c.stroke();
  tip(c, L, 0, 0, z * 1.3, color); c.restore();
}
function modeIcon(c, mode, x, y, z, color, t = 0) {
  if (mode === "rad") wave(c, x - z, y, x + z, y, { amp: z * 0.32, len: z * 0.8, color, lw: z * 0.17, phase: t * 6 });
  else if (mode === "cond") { line(c, [[x - z, y + z * 0.3], [x - z * 0.6, y - z * 0.35], [x - z * 0.2, y + z * 0.35], [x + z * 0.2, y - z * 0.35], [x + z * 0.5, y + z * 0.1]], color, z * 0.17); tip(c, x + z, y + z * 0.05, 0, z * 0.6, color); }
  else { c.strokeStyle = color; c.lineWidth = z * 0.17; c.lineCap = "round"; c.beginPath(); c.arc(x, y, z * 0.62, -2.6, 2.2); c.stroke(); tip(c, x + z * 0.62 * Math.cos(2.35), y + z * 0.62 * Math.sin(2.35) - z * 0.05, 3.9, z * 0.6, color); }
}

// ---------- backdrops, painted once per size ----------
const backs = new Map();
function backdrop(c, g, key, paint) {
  const dpr = window.devicePixelRatio || 1, id = `${key} ${g.w}x${g.h}@${dpr}`;
  let cv = backs.get(id);
  if (!cv) {
    if (backs.size > 3) backs.delete(backs.keys().next().value);
    cv = document.createElement("canvas"); cv.width = Math.round(g.w * dpr); cv.height = Math.round(g.h * dpr);
    const q = cv.getContext("2d"); q.scale(dpr, dpr); paint(q); backs.set(id, cv);
  }
  c.drawImage(cv, 0, 0, g.w, g.h);
}
function hills(c, x0, x1, base, amp, seed, color, floor, frost) {
  c.beginPath(); c.moveTo(x0, floor);
  const at = x => base - amp * (0.55 + 0.32 * Math.sin(x * 0.011 * (100 / amp + 0.4) + seed) + 0.18 * Math.sin(x * 0.031 * (100 / amp + 0.3) + seed * 2.3));
  for (let x = x0; x <= x1 + 3; x += 3) c.lineTo(Math.min(x, x1), at(x));
  c.lineTo(x1, floor); c.closePath(); c.fillStyle = color; c.fill();
  if (frost) { c.beginPath(); for (let x = x0; x <= x1 + 3; x += 3) c.lineTo(Math.min(x, x1), at(x) + 1); c.strokeStyle = frost; c.lineWidth = Math.max(1.5, amp * 0.045); c.stroke(); }
}
/** Mountains outside: night, dawn or noon, in layers of cut paper. */
function outside(c, x, y, w, h, time) {
  const sky = { night: ["#1a1b46", "#3b3a80", "#6d5fa8"], dawn: ["#8c8fdc", "#e7b6d8", "#ffe0bd"], noon: ["#6fb4ef", "#b9def8", "#fff3d6"], snow: ["#5d6cb8", "#a9b4e6", "#e6e4f8"] }[time];
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = down(c, y, y + h, ...sky); c.fillRect(x, y, w, h);
  if (time === "night") for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(255,250,225,${0.35 + rnd(i, 3) * 0.6})`; oval(c, x + rnd(i, 1) * w, y + rnd(i, 2) * h * 0.55, 0.6 + rnd(i, 4) * 1.1); }
  const tone = { night: ["#4c4a94", "#35337a", "#24235c"], dawn: ["#b8a4dc", "#8f86cf", "#6a63b4"], noon: ["#a8cfe4", "#78b69c", "#4f9a72"], snow: ["#c3c9ee", "#a3acdf", "#dfe4fb"] }[time];
  const frost = time === "noon" ? null : "rgba(240,243,255,.75)";
  hills(c, x, x + w, y + h * 0.66, h * 0.3, 1.2, tone[0], y + h, frost);
  hills(c, x, x + w, y + h * 0.82, h * 0.24, 3.9, tone[1], y + h, frost);
  hills(c, x, x + w, y + h * 0.99, h * 0.2, 6.1, tone[2], y + h, frost);
  c.restore();
}
function planks(c, x, y, w, h, step, dark, light, vertical = true) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const n = Math.ceil((vertical ? w : h) / step);
  for (let i = 0; i <= n; i++) {
    c.globalAlpha = 0.05 + rnd(i, 7) * 0.09; c.fillStyle = i % 2 ? dark : light;
    if (vertical) c.fillRect(x + i * step, y, step, h); else c.fillRect(x, y + i * step, w, step);
    c.globalAlpha = 0.34; line(c, vertical ? [[x + i * step, y], [x + i * step, y + h]] : [[x, y + i * step], [x + w, y + i * step]], dark, 1.2, "butt");
  }
  c.restore();
}
/** A woven border, the pattern of the scarf and the shelves. */
function weave(c, x, y, w, h, a = "#c62f4a", b = "#ffd27a", d = "#2f7f86") {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = a; c.fillRect(x, y, w, h);
  const z = h * 0.8;
  for (let i = 0; i * z < w + z; i++) {
    const cx = x + i * z + z / 2, cy = y + h / 2;
    c.fillStyle = i % 2 ? b : d; c.beginPath(); c.moveTo(cx, cy - h * 0.34); c.lineTo(cx + z * 0.4, cy); c.lineTo(cx, cy + h * 0.34); c.lineTo(cx - z * 0.4, cy); c.fill();
  }
  c.fillStyle = "rgba(255,255,255,.55)"; c.fillRect(x, y, w, Math.max(1, h * 0.07)); c.fillRect(x, y + h - Math.max(1, h * 0.07), w, Math.max(1, h * 0.07)); c.restore();
}
function wall(c, g, a, b, step = g.small ? 30 : 64) { c.fillStyle = down(c, 0, g.h, a, b); c.fillRect(0, 0, g.w, g.h); planks(c, 0, 0, g.w, g.h, step, "#130d2c", "#c9b8ff"); }
function windowPane(c, x, y, w, h, time, k) {
  box(c, x - 9 * k, y - 9 * k, w + 18 * k, h + 18 * k, 6 * k, "#8a5a3c"); outside(c, x, y, w, h, time);
  c.fillStyle = "#8a5a3c"; c.fillRect(x + w / 2 - 3 * k, y, 6 * k, h); c.fillRect(x, y + h * 0.46, w, 6 * k);
  c.fillStyle = "#a8714c"; c.fillRect(x - 14 * k, y + h + 6 * k, w + 28 * k, 9 * k);
  if (time === "noon") return;
  c.strokeStyle = "rgba(236,242,255,.75)"; c.lineWidth = 1.2 * k; // frost flowers in the corners
  for (const [cx, cy, a] of [[x, y + h, -0.8], [x + w, y + h, -2.3], [x, y, 0.8]]) for (let i = -2; i <= 2; i++) { const L = (26 - Math.abs(i) * 5) * k, b = a + i * 0.3; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + L * Math.cos(b), cy + L * Math.sin(b)); for (const q of [0.5, 0.75]) for (const e of [-0.7, 0.7]) { c.moveTo(cx + L * q * Math.cos(b), cy + L * q * Math.sin(b)); c.lineTo(cx + L * q * Math.cos(b) + 6 * k * Math.cos(b + e), cy + L * q * Math.sin(b) + 6 * k * Math.sin(b + e)); } c.stroke(); }
}

// ---------- the friends ----------
const FUR = ["#5a5478", "#37324f"];
/** A moon bear sitting with its base at x, y. k = 1 is about 130 px wide and 205 px tall. `hand` is where its left paw reaches. */
function bear(c, x, y, k, { mood = "calm", t = 0, hand, hat = true, sweater = false, shades = false, holds } = {}) {
  c.save(); c.translate(x + (mood === "cold" ? Math.sin(t * 38) * 0.9 * k : 0), y); c.scale(k, k);
  c.fillStyle = "rgba(20,12,40,.28)"; oval(c, 0, -2, 72, 10);
  const breathe = 1 + Math.sin(t * 1.7) * 0.012;
  const fur = c.createRadialGradient(-18, -80, 8, 0, -60, 92); fur.addColorStop(0, FUR[0]); fur.addColorStop(1, FUR[1]);
  c.fillStyle = fur; oval(c, 0, -56 * breathe, 57, 57 * breathe);
  if (sweater) { c.save(); c.beginPath(); c.ellipse(0, -56, 57, 57, 0, 0, TAU); c.clip(); c.fillStyle = "#c9405a"; c.fillRect(-60, -104, 120, 78); weave(c, -60, -70, 120, 16, "#fbe6c4", "#c9405a", "#2f7f86"); c.strokeStyle = "rgba(90,10,40,.28)"; c.lineWidth = 1; for (let i = -58; i < 60; i += 7) { c.beginPath(); c.moveTo(i, -110); c.lineTo(i, -26); c.stroke(); } c.restore(); }
  else { c.fillStyle = "#fdf0d2"; c.beginPath(); c.moveTo(-31, -86); c.quadraticCurveTo(0, -44, 31, -86); c.quadraticCurveTo(26, -56, 0, -50); c.quadraticCurveTo(-26, -56, -31, -86); c.fill(); }
  for (const e of [-1, 1]) { c.fillStyle = FUR[1]; oval(c, e * 37, -9, 21, 14); c.fillStyle = "#caa386"; oval(c, e * 39, -8, 10, 7); }
  const arm = (e, to) => { const from = [e * 44, -84], end = to ?? [e * 40, -44]; line(c, [from, [mix(from[0], end[0], 0.5) + e * 9, mix(from[1], end[1], 0.5) + 6], end], sweater ? "#b5344f" : FUR[1], 23); c.fillStyle = FUR[0]; oval(c, end[0], end[1], 12.5); };
  arm(1); arm(-1, hand ? [(hand.x - x) / k, (hand.y - y) / k] : undefined);
  weave(c, -40, -106, 80, 17); c.save(); c.translate(24, -92); c.rotate(0.14); weave(c, -8, 0, 17, 40, "#c62f4a", "#ffd27a", "#2f7f86"); c.restore();
  // head
  for (const e of [-1, 1]) { c.fillStyle = FUR[1]; oval(c, e * 38, -172, 17); c.fillStyle = "#b98d80"; oval(c, e * 38, -170, 9); }
  const hd = c.createRadialGradient(-14, -158, 6, 0, -138, 62); hd.addColorStop(0, "#655e86"); hd.addColorStop(1, FUR[1]);
  c.fillStyle = hd; oval(c, 0, -138, 51, 44);
  c.fillStyle = "#e7c6a0"; oval(c, 0, -121, 25, 18);
  c.fillStyle = "#221c36"; oval(c, 0, -130, 8.5, 6); c.fillStyle = "rgba(255,255,255,.6)"; oval(c, -2.5, -132, 2.6, 1.6);
  c.fillStyle = mood === "cold" ? "rgba(140,170,255,.5)" : "rgba(255,120,130,.42)"; oval(c, -33, -124, 8, 5); oval(c, 33, -124, 8, 5);
  c.strokeStyle = "#221c36"; c.lineWidth = 2.6; c.lineCap = "round"; c.beginPath();
  if (mood === "ouch") { c.fillStyle = "#7b2138"; oval(c, 0, -113, 7, 6.5); }
  else if (mood === "cold") { for (let i = 0; i <= 6; i++) c[i ? "lineTo" : "moveTo"](-10 + (i * 20) / 6, -114 + (i % 2 ? 2.4 : -1)); c.stroke(); }
  else { c.moveTo(-9, -117); c.quadraticCurveTo(-4.5, -111, 0, -117); c.quadraticCurveTo(4.5, -111, 9, -117); c.stroke(); }
  if (shades) { box(c, -34, -152, 29, 18, 7, "#1c1730", "#ffb454", 1.6); box(c, 5, -152, 29, 18, 7, "#1c1730", "#ffb454", 1.6); line(c, [[-6, -146], [6, -146]], "#ffb454", 2.4); }
  else for (const e of [-1, 1]) {
    const ex = e * 19, ey = -143;
    c.strokeStyle = "#fff"; c.lineWidth = 3;
    if (mood === "happy") { c.beginPath(); c.arc(ex, ey + 3, 6, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    else if (mood === "ouch") { line(c, [[ex - 5 * e, ey - 5], [ex + 4 * e, ey], [ex - 5 * e, ey + 5]], "#fff", 3); }
    else { c.fillStyle = "#fff"; const shut = (t + 1.3) % 4.2 < 0.12 ? 0.15 : 1; oval(c, ex, ey, 7, 7.6 * shut); c.fillStyle = "#1c1730"; oval(c, ex + 1.2, ey + 0.6, 4, 4.6 * shut); c.fillStyle = "#fff"; oval(c, ex + 2.8, ey - 1.4, 1.5 * shut); }
  }
  if (hat) {
    c.fillStyle = "#c62f4a"; c.beginPath(); c.moveTo(-31, -168); c.bezierCurveTo(-28, -204, 28, -204, 31, -168); c.closePath(); c.fill();
    c.strokeStyle = "rgba(90,10,40,.35)"; c.lineWidth = 1.4; for (const q of [-16, -5, 6, 17]) { c.beginPath(); c.moveTo(q, -170); c.quadraticCurveTo(q * 0.9, -184, q * 0.6, -193); c.stroke(); }
    box(c, -35, -176, 70, 13, 6, "#fbe6c4"); c.fillStyle = "#fbe6c4"; oval(c, 0, -199, 9.5);
  }
  if (mood === "hot") { c.fillStyle = "#9fd4ff"; for (const [a, b, q] of [[-50, -150, 0], [51, -140, 0.5]]) { const f = (t * 0.7 + q) % 1; c.globalAlpha = 1 - f; oval(c, a, b + f * 26, 3.4, 5); } c.globalAlpha = 1; }
  if (mood === "cold") for (let i = 0; i < 3; i++) { const f = (t * 0.5 + i / 3) % 1; c.fillStyle = `rgba(235,240,255,${0.5 * (1 - f)})`; oval(c, 18 + f * 34, -112 - f * 14, 4 + f * 9, 3 + f * 6); }
  holds?.(c);
  c.restore();
}
function cat(c, x, y, k, ok, t) {
  c.save(); c.translate(x, y); c.scale(k, k);
  c.strokeStyle = "#f2a65a"; c.lineWidth = 9; c.lineCap = "round"; c.beginPath(); c.moveTo(34, -9); c.quadraticCurveTo(56, -14 + Math.sin(t * 2) * 5, 47, -32); c.stroke();
  c.fillStyle = "#f2a65a"; oval(c, 8, -17, 33, 18); oval(c, -26, -31, 18, 16);
  c.beginPath(); c.moveTo(-42, -38); c.lineTo(-38, -56); c.lineTo(-27, -45); c.moveTo(-12, -39); c.lineTo(-13, -56); c.lineTo(-25, -45); c.fill();
  c.strokeStyle = "#d1803a"; c.lineWidth = 3; for (const q of [0, 11, 22]) { c.beginPath(); c.moveTo(q, -34); c.quadraticCurveTo(q + 3, -27, q, -21); c.stroke(); }
  c.fillStyle = "#fff0dc"; oval(c, -29, -25, 8, 6); c.fillStyle = "#2b2745";
  if (ok) { c.strokeStyle = "#2b2745"; c.lineWidth = 2; for (const e of [-35, -20]) { c.beginPath(); c.arc(e, -32, 3.4, 3.5, 5.9); c.stroke(); } } else { oval(c, -35, -33, 2.4, 3); oval(c, -20, -33, 2.4, 3); }
  c.restore();
}
function owl(c, x, y, k, ok, t) {
  c.save(); c.translate(x, y); c.scale(k, k);
  c.fillStyle = "#a9794f"; oval(c, 0, -23, 21, 25); c.beginPath(); c.moveTo(-19, -36); c.lineTo(-19, -54); c.lineTo(-7, -45); c.moveTo(19, -36); c.lineTo(19, -54); c.lineTo(7, -45); c.fill();
  c.fillStyle = "#f2ddbb"; oval(c, 0, -15, 12, 14); c.fillStyle = "#8a5d3a"; oval(c, -18, -20, 6, 15, 0.2); oval(c, 18, -20, 6, 15, -0.2);
  for (const e of [-1, 1]) { c.fillStyle = "#fff6e2"; oval(c, e * 8.5, -34, 9); c.fillStyle = "#2b2745"; if (ok || (t + 2) % 3.7 < 0.13) c.fillRect(e * 8.5 - 5, -34.5, 10, 2.2); else oval(c, e * 8.5, -34, 4.4); }
  c.fillStyle = "#f08c2e"; c.beginPath(); c.moveTo(-3.5, -30); c.lineTo(3.5, -30); c.lineTo(0, -23); c.fill();
  c.strokeStyle = "#f08c2e"; c.lineWidth = 3; for (const e of [-6, 6]) { c.beginPath(); c.moveTo(e, 1); c.lineTo(e, 5); c.stroke(); }
  c.restore();
}

// ---------- layout ----------
function geo(view) {
  const { w, h } = view, small = w < 560 || h < 470;
  const foot = small ? 12 : 20, cardY = small ? 27 : 48, cardH = small ? 78 : 104, top = cardY + cardH + (small ? 3 : 8);
  return { w, h, small, foot, cardY, cardH, top, bottom: h - foot, sh: h - foot - top, pick: (a, b) => (small ? a : b) };
}
const PLACE = {
  spoons(g) {
    const L = g.pick(108, 236), cx = g.w * g.pick(0.36, 0.39), gap = g.pick(58, 112), rim = g.bottom - g.pick(86, 178);
    return { L, cx, gap, rim, lift: g.pick(34, 78), xs: [cx - gap, cx, cx + gap], thick: g.pick(12, 21), bar: g.pick(24, 44), pot: { x: cx - gap - g.pick(38, 84), w: 2 * gap + g.pick(76, 168), h: g.pick(50, 104) },
      bear: { x: g.w - g.pick(50, 132), y: g.bottom - g.pick(3, 8), k: g.pick(0.5, 1.18) }, lens: { x: g.w - g.pick(50, 142), y: g.top + g.pick(48, 116), r: g.pick(41, 98) } };
  },
  touch(g) {
    const mm = g.pick(3.6, 8), slab = 10 * mm, y = g.top + g.sh * g.pick(0.62, 0.57), w = g.pick(134, 284);
    return { mm, slab, y, w, xs: [g.w * 0.25, g.w * 0.75], pad: PAW.cells * PAW.dx * 1000 * mm, pw: g.pick(62, 130), table: y + slab,
      bear: { x: g.w / 2, y: y + g.pick(24, 44), k: g.pick(0.62, 1.5) }, home: { x: g.w / 2 - g.pick(38, 92), y: y - g.pick(22, 40) }, probe: { x: g.w / 2, y: y + slab - g.pick(1, 3), h: g.pick(66, 146) } };
  },
  tube(g) {
    const cm = g.pick(15.4, 33), H = TUBE.tall * cm, W = g.pick(54, 108), cx = g.w * g.pick(0.42, 0.43), y1 = g.bottom - g.pick(26, 62);
    return { cm, H, W, cx, x0: cx - W / 2, y1, y0: y1 - H, rail: cx - W / 2 - g.pick(74, 170), flame: cx - W / 2 - g.pick(13, 26), table: y1 + g.pick(6, 12), bear: { x: g.w - g.pick(48, 128), y: g.bottom - g.pick(38, 62), k: g.pick(0.46, 1.12) } };
  },
  room(g) {
    const m = Math.min((g.w - g.pick(58, 190)) / 4, (g.sh - g.pick(66, 118)) / 2.625), W = 4 * m, H = 2.625 * m, x0 = g.pick(46, (g.w - W) / 2 + 30), y0 = g.top + g.pick(18, 40);
    return { m, W, H, x0, y0, y1: y0 + H, at: (x, y) => ({ x: x0 + x * m, y: y0 + H - y * m }) };
  },
  sun(g) {
    const table = g.bottom - g.pick(42, 104);
    return { table, sun: { x: g.pick(44, 130), y: g.top + g.pick(24, 66), r: g.pick(15, 40) }, bells: [g.w * g.pick(0.33, 0.35), g.w * g.pick(0.57, 0.59)], bw: g.pick(72, 164), bh: g.pick(104, 236), pump: { x: g.w * g.pick(0.85, 0.83), y: table, h: g.pick(84, 176) },
      shade: { x: g.w * 0.42, y: g.top + g.pick(62, 150), rx: g.pick(98, 238) }, away: { x: g.w * g.pick(0.9, 0.9), y: g.top + g.pick(34, 70) }, bags: [0.27, 0.53, 0.79].map(q => q * g.w), bag: { w: g.pick(80, 190), h: g.pick(44, 100) }, bear: { x: g.pick(34, 92), y: table + g.pick(20, 50), k: g.pick(0.36, 0.98) } };
  },
  blocks(g) {
    const table = g.bottom - g.pick(66, 150);
    return { table, xs: [g.w * 0.24, g.w * 0.76], side: g.pick(70, 156), rug: { x: g.w / 2, y: g.bottom - g.pick(24, 56), w: g.pick(96, 210), h: g.pick(34, 78) }, bear: { x: g.w / 2, y: table + g.pick(16, 34), k: g.pick(0.66, 1.42) } };
  },
  flask(g) {
    const tray = g.pick(50, 104), table = g.bottom - tray - g.pick(4, 10);
    return { tray, table, cx: g.w * g.pick(0.505, 0.5), y1: table - g.pick(8, 18), H: g.pick(132, 290), W: g.pick(56, 124), gap: g.pick(11, 24), card: { x: g.pick(5, 18), y: g.top + g.pick(3, 12), w: g.pick(116, 254), h: g.pick(122, 236) }, clock: { x: g.w - g.pick(50, 128), y: g.top + g.pick(36, 84), r: g.pick(26, 62) }, bear: { x: g.w - g.pick(48, 126), y: table + g.pick(4, 10), k: g.pick(0.42, 1.02) } };
  },
};
const sceneOf = s => ({ spoons: "spoons", touch: "touch", tube: "tube", room: "room", sun: s.part === 1 ? "bells" : "bags", keep: s.part === 1 ? "blocks" : "flask" })[s.job];
const placeOf = (s, g) => PLACE[{ bells: "sun", bags: "sun" }[sceneOf(s)] ?? sceneOf(s)](g);

/** Buttons drawn in the picture. Each one also exists in the panel. */
function buttons(s, g) {
  const out = [], z = g.pick(11.5, 17), pitch = g.pick(26, 42);
  JOBS.forEach((j, i) => out.push({ kind: "mitten", id: `job-${j.id}`, job: j, x: g.w - g.pick(15, 30) - (JOBS.length - 1 - i) * pitch, y: g.pick(14, 23), r: z }));
  const row = [];
  if (locked(s)) LETTERS.forEach((letter, i) => row.push({ id: `guess-${letter}`, act: () => ["guess", letter], text: ASK[partKey(s)].options[i], look: "option" }));
  else if (s._result) {
    row.push({ id: "again", act: () => ["again"], text: s.job === "touch" ? "Làm lại" : "Thử lại", look: "plain" });
    if (isDone(s) && partKey(s) === "6.2") row.push({ id: "fill", act: () => ["fill"], text: s.filling === "ice" ? "Rót lại trà nóng" : "Bỏ đá vào phích", look: "plain" });
    if (isDone(s) && nextPart(s)) row.push({ id: "next", act: () => ["next"], text: nextPart(s).job === s.job ? `Phần ${s.part + 1}` : g.small ? `Sang việc ${jobOf(nextPart(s).job).n}` : `Việc ${jobOf(nextPart(s).job).n}: ${jobOf(nextPart(s).job).title}`, look: "go" });
  }
  if (row.length) {
    const gap = g.pick(5, 12), H = g.pick(27, 38), full = g.w - g.pick(24, 60), w = Math.min(g.pick(120, 250), (full - gap * (row.length - 1)) / row.length), x0 = (g.w - w * row.length - gap * (row.length - 1)) / 2;
    row.forEach((b, i) => out.push({ kind: "pill", ...b, x: x0 + i * (w + gap), y: g.cardY + g.cardH - H - g.pick(5, 9), w, h: H }));
  }
  const m = mainButton(s, g);
  if (m) out.push({ kind: "main", id: "main", ...m });
  return out;
}
/** The big button that starts what cannot be started by dragging. */
function mainButton(s, g) {
  const kind = sceneOf(s), p = placeOf(s, g), off = locked(s), busy = !!s._run && !s._run.over;
  const at = (text, x, y, w) => ({ text, x, y, w: w ?? g.pick(116, 214), h: g.pick(30, 46), off });
  if (kind === "tube" && !busy) return at("Châm lửa", g.w - g.pick(96, 236), g.bottom - g.pick(33, 54), g.pick(90, 214));
  if (kind === "room" && !busy) return at(s.part === 2 ? "Bật máy lạnh" : "Bật máy sưởi", g.w - g.pick(122, 236), p.y1 + (g.bottom - p.y1 - g.pick(30, 46)) / 2);
  if (kind === "bags" && s.part === 3 && !busy) return at("Chờ 2 giờ", g.w - g.pick(122, 236), g.top + g.pick(24, 40));
  if (kind === "flask" && !busy) return at("Chờ 6 giờ", p.card.x, p.table - g.pick(34, 62), p.card.w);
  return null;
}
const inside = (b, p, pad = 0) => (b.r ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + pad + 2 : p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad);

// ---------- what the learner does ----------
/** A state from the host waits at the start of its experiment and reports nothing. */
function wake(s) {
  if (s._ready) return;
  s._ready = true;
  s._clock = 0;
  fresh(s);
}
/** Put this part's things back at the start. */
function fresh(s) {
  const heights = s._log?.key === partKey(s) ? s._log : { key: partKey(s), rows: [] };
  Object.assign(s, { _run: null, _result: null, _note: "", _drag: null, _log: heights, _dip: 0, _dipTo: 0, _drops: [], _dots: [], _lens: s._lens ?? { i: 0, x: 2.6 }, _offered: null, _seen: { skin: [], read: [] }, _press: null, _probe: null, _offs: {}, _open: 0, _pump: 0, _party: s._party ?? 0, _nudge: 0 });
  s.shade = true;
  s.wrap = 0;
  if (partKey(s) === "1.2") { s._soak = SPOONS_HELD.map(id => lineStep(spoonLine(id), 2400)); s._dip = s._dipTo = 1; }
}
function goTo(s, job, part) { startPart(s, job, part); fresh(s); s._party = 0; s._firstRight = null; }
const note = (s, text) => { s._note = text; };
const mustGuess = s => { s._nudge = 1; note(s, ""); };
const tellParam = (api, key, value) => { api.emit("param", { key, value }, "param"); };

function guess(s, api, letter) {
  if (!locked(s) || !LETTERS.includes(letter)) return;
  s.guess = letter;
  s._note = "";
  if (s.job === "room") s.device = [0.2, 1.3, 2.4][LETTERS.indexOf(letter)]; // the answer is a place: the device goes there
  api.emit("guessed", { job: jobOf(s.job).n, part: s.part, choice: LETTERS.indexOf(letter) + 1 }, "action");
  api.sync();
}
function solve(s, api) {
  if (!markDone(s)) return;
  s._party = 2.6;
  api.emit("part-solved", { job: jobOf(s.job).n, part: s.part, guessRight: ASK[partKey(s)] ? (guessRight(s) ? 1 : 0) : s._firstRight ? 1 : 0 }, "goal");
  if (PART_KEYS.every(k => isDone(s, k))) api.emit("all-solved", {}, "goal");
}
function settle(s, api, v) { s._result = v; s._note = ""; if (v.met) solve(s, api); api.sync(); }

/** Start the experiment of this part, however it was asked for. */
function start(s, api) {
  if (locked(s)) return mustGuess(s);
  if (s._run && !s._run.over) return;
  const kind = sceneOf(s);
  if (kind === "touch" || partKey(s) === "1.2") return;
  if (kind === "blocks" && !s.wrap) s.wrap = 2;
  if (kind === "bells" || (kind === "bags" && s.part === 2)) s.shade = false;
  s._result = null; s._note = ""; s._drops = []; s._dots = [];
  s._run = newRun(s);
  if (kind === "spoons") s._dipTo = 1;
  api.emit("experiment-started", { job: jobOf(s.job).n, part: s.part }, "action");
  api.sync();
}
function finished(s, api) {
  const run = s._run, v = verdict(s, run); s._firstRight ??= v.met;
  const one = x => Number(x.toFixed(1));
  if (run.kind === "spoons") api.emit("beads-result", { distance: run.bead, first: one(run.fell[0]), second: one(run.fell[1]), third: one(run.fell[2]) }, "result");
  else if (run.kind === "tube") api.emit("tube-result", { flameToIce: flameGap({ lamp: s.lamp, ice: run.at }), iceLeft: Math.round(iceLeft(run) * 100), boiled: run.boiled ? 1 : 0, time: Math.round(run.t) }, "result");
  else if (run.kind === "room") {
    const q = spots(run);
    s._log.rows = [...s._log.rows.filter(r => r.height !== run.height), { height: run.height, t: q.map(o => o.t), ok: !!run.reached, time: run.t }].slice(-3);
    api.emit("room-result", { season: run.season === "summer" ? 2 : 1, height: run.height, floor: one(q[0].t), seat: one(q[1].t), beam: one(q[2].t), comfortable: run.reached ? 1 : 0, time: Math.round(run.t) }, "result");
  } else if (run.kind === "bells") api.emit("discs-result", { air: s.air, withAir: one(run.discs[0].T), tested: one(run.discs[1].T) }, "result");
  else if (run.kind === "bags") api.emit("bags-result", { night: run.night ? 1 : 0, black: one(run.bags[0].T), white: one(run.bags[1].T), shiny: one(run.bags[2].T) }, "result");
  else if (run.kind === "blocks") api.emit("ice-result", { time: Math.round(run.t), wrappedLeft: Math.round((100 * run.blocks.find(b => b.wrapped).mass) / ICE.mass) }, "result");
  else api.emit("flask-result", { temperature: one(run.T), iceLeft: Math.round((100 * run.ice) / FLASK.ice), stopper: run.parts.stopper ? 1 : 0, shell: run.parts.shell ? 1 : 0, vacuum: run.parts.vacuum ? 1 : 0, silver: run.parts.silver ? 1 : 0 }, "result");
  settle(s, api, v);
}
function again(s, api) { fresh(s); api.sync(); }

/** A setting changed by hand: what was running no longer answers the question. */
function changed(s) { const seen = s._drag; fresh(s); s._drag = seen; }
function set(s, api, key, value) {
  if (s[key] === value) return;
  if (!canSet(s, key)) { if (locked(s)) mustGuess(s); return; }
  s[key] = value; changed(s); api.sync(); tellParam(api, key, value);
}

function touchPlate(s, api, i) {
  if (locked(s)) return mustGuess(s);
  if (s.job !== "touch" || s._press) return;
  s._note = "";
  s._press = { i, t: 0, line: touchLine(plateIds(s)[i], s.plate) };
  if (!s._result) s._note = "";
}
function touched(s, api) {
  const { i, line: rod } = s._press, skin = skinTemperature(rod), q = heatIntoPlate(rod);
  s._press = null;
  s._seen.skin[i] = { skin, heat: q };
  api.emit("plate-touched", { plate: i + 1, plateTemperature: s.plate, skin: Number(skin.toFixed(1)), heat: Math.round(q) }, "result");
  judgeTouch(s, api);
}
function measure(s, api, i) {
  if (locked(s)) return mustGuess(s);
  if (s.job !== "touch" || s._probe) return;
  s._note = "";
  s._probe = { i, t: 0 };
}
function measured(s, api) {
  const { i } = s._probe;
  s._probe = null;
  s._seen.read[i] = s.plate;
  api.emit("plate-measured", { plate: i + 1, temperature: s.plate }, "action");
  judgeTouch(s, api);
}
function judgeTouch(s, api) { if (touchReady(s, s._seen)) settle(s, api, touchVerdict(s, s._seen)); else api.sync(); }

function offer(s, api, i) {
  const id = SPOONS_HELD[i], v = offerSpoon(id);
  s._firstRight ??= v.met;
  s._offered = { i, t: 0, ok: v.met, hot: v.end > 45 };
  api.emit("spoon-offered", { spoon: i + 1, temperature: Math.round(v.end) }, "result");
  settle(s, api, v);
}
function pumpOnce(s, api) {
  if (locked(s)) return mustGuess(s);
  if (sceneOf(s) !== "bells" || (s._run && !s._run.over)) return;
  if (s._run) fresh(s);
  if (!s.air) return note(s, "Đã hút hết không khí. Kéo chiếc ô ra cho nắng chiếu vào.");
  s.air = s.air > 30 ? Math.round((s.air * 0.45) / 5) * 5 : s.air > 10 ? 5 : 0;
  s._pump = 1;
  api.emit("air-pumped", { air: s.air }, "action");
  api.sync();
}
function wrapBlock(s, api, i) { if (locked(s)) return mustGuess(s); if (s._run) fresh(s); s.wrap = i + 1; start(s, api); }
function piece(s, api, key, on = !s[key]) {
  if (locked(s)) return mustGuess(s);
  if (s._run && !s._run.over) return;
  if (s[key] === on) return;
  setPiece(s, key, on);
  changed(s); api.sync(); tellParam(api, key, on);
}
function act(s, api, [what, arg]) {
  if (what === "guess") guess(s, api, arg);
  else if (what === "again") again(s, api);
  else if (what === "next") { const n = nextPart(s), old = s.job; goTo(s, n.job, n.part); api.sync(); if (s.job !== old) tellParam(api, "job", s.job); tellParam(api, "part", s.part); }
  else if (what === "fill") { set(s, api, "filling", s.filling === "ice" ? "tea" : "ice"); start(s, api); }
}
function press(s, api, b) {
  if (b.kind === "mitten") { goTo(s, b.job.id, 1); api.sync(); tellParam(api, "job", s.job); }
  else if (b.kind === "main") start(s, api);
  else act(s, api, b.act());
}

// ---------- what the card says ----------
function todo(s) {
  const k = partKey(s), run = s._run, done = isDone(s), more = " Xong rồi! Em có thể đổi đồ ở bảng điều khiển để thử thêm.";
  if (locked(s)) return ASK[k].text;
  const on = run && !run.over;
  switch (k) {
    case "1.1": return on ? "Nhiệt truyền dọc cán thìa, từ đầu nóng tới đầu lạnh. Kéo kính lúp dọc các cán để soi các hạt bên trong." : `Nắm thanh gỗ, kéo xuống cho cả ba chiếc thìa chạm súp cùng lúc.${done ? more : ""}`;
    case "1.2": return "Thìa nhôm, thép, thủy tinh đã ngâm trong súp 90 °C rất lâu. Kéo cho Gấu chiếc có đầu cán mát tay nhất.";
    case "2.1": case "2.2": {
      const [a, b] = s._seen.skin, names = plateIds(s).map(id => material(id).name), free = done && !(s.plate === 10 && k === "2.1");
      if (a && b && !free) return `Da chỗ chạm ${names[0]} còn ${deg(a.skin)}, chỗ chạm ${names[1]} còn ${deg(b.skin)}. Tay thấy khác nhau, nhưng bản thân hai tấm thì sao? Kéo nhiệt kế đo từng tấm.`;
      return s.plate === 10 && !done ? "Kéo tay Gấu chạm từng tấm xem cảm giác thế nào, rồi kéo nhiệt kế đo từng tấm." : `Kéo tay Gấu chạm từng tấm xem tay nhận nhiệt hay mất nhiệt.${done ? more : ""}`;
    }
    case "3.1": return on ? "Mũi tên là nước đang chảy, chấm tròn là nước nằm yên. Chỗ nào chảy, chỗ nào yên?" : `Đèn ở gần đầu trên, đá ở dưới đáy. Bấm Châm lửa.${done ? " Xong rồi! Em có thể kéo đèn và cục đá tới chỗ khác để thử thêm." : ""}`;
    case "3.2": return on ? "Mũi tên là nước đang chảy. Theo dõi nhiệt độ ba chỗ trong ống." : `Làm tan hết cục đá, nhưng lửa phải cách đá ít nhất ${TUBE.away} cm. Kéo đèn, kéo cục đá tới chỗ em chọn rồi châm lửa.`;
    case "4.1": return on ? "Mũi tên là dòng không khí. Xem không khí nóng đi đâu." : `Kéo máy sưởi dọc tường để chọn chỗ rồi bật máy. Trong 10 phút, cả ba bạn phải từ ${ROOM.winter.want} °C trở lên.`;
    case "4.2": return on ? "Mũi tên là dòng không khí. Xem không khí lạnh đi đâu." : `Kéo máy lạnh dọc tường để chọn chỗ rồi bật máy. Trong 10 phút, cả ba bạn phải từ ${ROOM.summer.want} °C trở xuống.`;
    case "5.1": return on ? "Nắng đang chiếu. So nhiệt độ hai đĩa đen." : s.air ? "Kéo cần bơm lên xuống tới khi chuông bên phải hết không khí." : "Chuông phải giờ là chân không. Kéo chiếc ô ra cho nắng chiếu vào.";
    case "5.2": return on ? "Sóng bật trở lại là phần bức xạ bị phản xạ." : "Kéo chiếc ô ra cho nắng chiếu vào ba túi nước.";
    case "5.3": return on ? "Các túi đang phát bức xạ nhiệt ra xung quanh. Túi nào phát mạnh hơn?" : "Bấm Chờ 2 giờ để xem ba túi nguội đi thế nào.";
    case "6.1": return on ? "Nhiệt từ phòng ấm đi vào đá. Mũi tên to hơn là nhiệt vào nhanh hơn." : "Kéo chăn len phủ lên một cục đá.";
    default: return on ? "Sáu giờ trôi qua thật nhanh…" : `Kéo từng món lên cốc trà để chặn các đường nhiệt thoát, rồi chờ 6 giờ. Trà phải còn từ ${FLASK.want} °C.${done ? " Em cũng có thể đổi trà lấy đá ở bảng điều khiển." : ""}`;
  }
}
const says = s => s._note || (s._result ? s._result.text : todo(s));

function drawButton(c, g, b, hot, s) {
  const look = b.look ?? "go", go = look === "go", lift = hot && !b.off ? 1 : 0, nudge = look === "option" ? Math.sin(s._nudge * 18) * 3 * s._nudge : 0;
  const x = b.x + nudge, y = b.y - lift, r = Math.min(b.h / 2, 14);
  box(c, x, y + g.pick(2, 3), b.w, b.h, r, b.off ? "#b9b1c4" : go ? "#8d2438" : "#cbb58e");
  box(c, x, y, b.w, b.h, r, b.off ? "#ddd8e2" : go ? down(c, y, y + b.h, "#e2546a", "#c4344e") : "#fffdf7", b.off ? "#c3bccd" : go ? "#8d2438" : PLUM, 1.5);
  fit(c, b.text, x + b.w / 2, y + b.h / 2 + 0.5, b.w - 12, { size: g.pick(12, 15.5), weight: 700, align: "center", color: b.off ? "#6d6680" : go ? "#fff" : PLUM });
}
function mitten(c, x, y, r, { on, done, n, t }) {
  c.save(); c.translate(x, y - r * 0.9); c.rotate(on ? Math.sin(t * 2.4) * 0.07 : 0); c.translate(0, r * 0.9);
  const body = done ? "#2f8f7a" : on ? "#e2546a" : "#7d6fc0";
  c.fillStyle = "rgba(15,8,35,.3)"; oval(c, 1.5, 3, r * 0.82, r * 0.95);
  c.fillStyle = body; c.beginPath(); c.moveTo(-r * 0.62, -r * 0.55); c.lineTo(r * 0.62, -r * 0.55); c.lineTo(r * 0.72, r * 0.35); c.quadraticCurveTo(r * 0.62, r, 0, r); c.quadraticCurveTo(-r * 0.62, r, -r * 0.72, r * 0.35); c.closePath(); c.fill();
  oval(c, r * 0.8, r * 0.1, r * 0.24, r * 0.46, 0.5);
  box(c, -r * 0.7, -r * 0.92, r * 1.4, r * 0.42, r * 0.14, on ? "#ffe3a8" : "#efe6d2");
  line(c, [[0, -r * 1.35], [0, -r * 0.8]], "#e9c98d", Math.max(1.6, r * 0.18));
  txt(c, done ? "✓" : n, 0, r * 0.24, { size: r * 1.06, weight: 800, color: "#fff", align: "center" });
  c.restore();
}
function drawHeader(c, s, g, list) {
  const j = jobOf(s.job), t = s._clock;
  c.fillStyle = "rgba(30,20,62,.5)"; c.fillRect(0, 0, g.w, g.cardY - g.pick(1, 2));
  const first = list.find(b => b.kind === "mitten");
  c.strokeStyle = "#e9c98d"; c.lineWidth = g.pick(1, 1.6); c.beginPath(); c.moveTo(first.x - g.pick(18, 40), 0); c.quadraticCurveTo((first.x + g.w) / 2, g.pick(7, 12), g.w, 0); c.stroke();
  for (const b of list) if (b.kind === "mitten") mitten(c, b.x, b.y, b.r * (s._hover === b.id ? 1.08 : 1), { on: b.job.id === s.job, done: Array.from({ length: b.job.parts }, (_, i) => `${b.job.n}.${i + 1}`).every(k => isDone(s, k)), n: b.job.n, t: t + b.job.n });
  fit(c, `${j.n}. ${j.title}`, g.pick(8, 20), g.pick(13.5, 23), first.x - g.pick(74, 190), { size: g.pick(13, 21), weight: 800, color: "#fff6e4" });
  txt(c, `phần ${s.part}/${j.parts}`, first.x - g.pick(20, 46), g.pick(13.5, 24), { size: g.pick(9.5, 13), weight: 600, color: "#d9cdf6", align: "right" });
  // the card
  const x = g.pick(5, 16), w = g.w - 2 * x, v = s._note ? null : s._result, pills = list.some(b => b.kind === "pill");
  box(c, x, g.cardY + 3, w, g.cardH, g.pick(9, 16), "rgba(20,10,45,.3)");
  box(c, x, g.cardY, w, g.cardH, g.pick(9, 16), PAPER, v ? (v.tone === "good" ? "#69b492" : "#e8a551") : EDGE, v ? 2.2 : 1.2);
  weave(c, x + g.pick(8, 16), g.cardY, w - g.pick(16, 32), g.pick(3.5, 6));
  const pad = g.pick(9, 20), room = g.cardH - g.pick(9, 16) - (pills ? g.pick(34, 50) : 0);
  let lead = 0;
  if (v && !s._offered && s.guess !== "none" && ASK[partKey(s)] && v.met && asked(s)) {
    const right = guessRight(s), z = g.pick(9, 15);
    lead = g.pick(23, 42);
    c.fillStyle = right ? GOOD : WARN; oval(c, x + pad + z, g.cardY + g.pick(6, 11) + room / 2 - g.pick(4, 7), z);
    txt(c, right ? "✓" : "✗", x + pad + z, g.cardY + g.pick(6, 11) + room / 2 - g.pick(4, 7), { size: z * 1.2, weight: 800, color: "#fff", align: "center" });
    txt(c, right ? "đúng" : "khác", x + pad + z, g.cardY + g.pick(6, 11) + room / 2 + z + g.pick(1, 3), { size: g.pick(9, 11), weight: 700, color: right ? GOOD : WARN, align: "center" });
  }
  block(c, says(s), x + pad + lead, g.cardY + g.pick(6, 11), w - 2 * pad - lead, room, { size: g.pick(12.5, 18), min: 8.5, weight: locked(s) ? 700 : 600, lead: g.pick(1.18, 1.26), align: locked(s) ? "center" : "left" });
  for (const b of list) if (b.kind !== "mitten") drawButton(c, g, b, s._hover === b.id, s);
}
function clockTag(c, s, g, x, y, align = "left") {
  const run = s._run; if (!run) return;
  const text = `${duration(run.t)}${run.speed > 1 ? ` · nhanh ×${fmt(run.speed)}` : ""}`;
  tag(c, text, x, y, { size: g.pick(9.5, 13), align, bg: "rgba(43,39,69,.88)", edge: "rgba(255,255,255,.25)", color: "#fff6e4", weight: 600 });
}

// ---------- 1. the spoons ----------
const spoonTop = (p, s) => p.lift * (1 - s._dip);
function spoonAt(p, s, i) { const o = s._offs[i] ?? { x: 0, y: 0 }; return { x: p.xs[i] + o.x, y: p.rim - spoonTop(p, s) + o.y }; } // where the handle leaves the soup
const lineOf = (s, i) => s._run?.lines?.[i] ?? s._soak?.[i];
const hideHeat = s => partKey(s) === "1.2" && !isDone(s);
function drawSpoon(c, g, p, s, i, id, air) {
  const at = spoonAt(p, s, i), m = METAL[id], rod = partKey(s) === "1.2" ? s._soak[i] : s._run?.lines[i], w = p.thick, bowl = g.pick(25, 54);
  const top = at.y - p.L;
  c.fillStyle = across(c, at.x - w, at.x + w, m[1], m[0], m[1]); oval(c, at.x, at.y + bowl * 0.5, w * 0.95, bowl * 0.56);
  box(c, at.x - w / 2, top, w, p.L + 4, [w / 2, w / 2, 0, 0], across(c, at.x - w / 2, at.x + w / 2, m[0], m[0], m[1]));
  if (id === "wood") { c.strokeStyle = "rgba(110,66,25,.4)"; c.lineWidth = 1; for (const q of [-0.2, 0.15]) { c.beginPath(); c.moveTo(at.x + q * w, top + w / 2); c.quadraticCurveTo(at.x + q * w + 3, at.y - p.L / 2, at.x + q * w, at.y); c.stroke(); } }
  if (rod && !hideHeat(s)) {
    c.save(); rr(c, at.x - w / 2, top, w, p.L + 4, [w / 2, w / 2, 0, 0]); c.clip();
    const n = rod.T.length, q = c.createLinearGradient(0, at.y, 0, top);
    rod.T.forEach((t, k) => { const f = clamp((t - SPOON.air) / 45, 0, 1), col = heatRgb(mix(48, 100, f), 0, 100); q.addColorStop((k + 0.5) / n, `rgba(${col.map(Math.round).join(",")},${(0.92 * Math.min(1, f * 1.7)).toFixed(3)})`); });
    c.fillStyle = q; c.fillRect(at.x - w / 2, top, w, p.L + 4); c.restore();
  }
  c.fillStyle = "rgba(255,255,255,.45)"; c.fillRect(at.x - w * 0.3, top + w * 0.6, w * 0.13, p.L - w);
  return { at, top, air };
}
function drawPot(c, g, p, t) {
  const { x, w, h } = p.pot, y = p.rim, e = g.pick(7, 15);
  c.fillStyle = "#6e4a2f"; c.beginPath(); c.ellipse(x + w / 2, y, w / 2, e, 0, 0, TAU); c.fill();
}
function drawPotFront(c, g, p, t) {
  const { x, w, h } = p.pot, y = p.rim, e = g.pick(7, 15), k = g.pick(0.46, 1), mid = x + w / 2;
  c.save(); c.beginPath(); c.rect(x, y - 0.5, w, e + 1); c.clip(); c.fillStyle = "#f0a14a"; c.beginPath(); c.ellipse(mid, y, w / 2 - 4 * k, e * 0.8, 0, 0, TAU); c.fill();
  for (let i = 0; i < 9; i++) { c.fillStyle = ["#ffd27a", "#d9772c", "#7fae4d"][i % 3]; oval(c, x + w * (0.1 + 0.1 * i), y + e * (0.2 + 0.3 * rnd(i)) + Math.sin(t * 2 + i) * 0.8, 6 * k, 2.6 * k); }
  c.restore();
  c.beginPath(); c.moveTo(x, y); c.ellipse(mid, y, w / 2, e, 0, Math.PI, 0, true); c.lineTo(x + w - 10 * k, y + h - 16 * k); c.quadraticCurveTo(x + w - 14 * k, y + h, x + w - 40 * k, y + h); c.lineTo(x + 40 * k, y + h); c.quadraticCurveTo(x + 14 * k, y + h, x + 10 * k, y + h - 16 * k); c.closePath();
  c.fillStyle = across(c, x, x + w, "#c9d3e8", "#f7f9ff", "#e3e9f6", "#a9b6d4"); c.fill();
  c.strokeStyle = "#35549b"; c.lineWidth = 6 * k; c.beginPath(); c.ellipse(mid, y, w / 2, e, 0, Math.PI, 0, true); c.stroke();
  for (const [sx, sd] of [[x, -1], [x + w, 1]]) { c.strokeStyle = "#35549b"; c.lineWidth = 9 * k; c.beginPath(); c.moveTo(sx - sd * 3, y + 24 * k); c.quadraticCurveTo(sx + sd * 26 * k, y + 28 * k, sx - sd * 5 * k, y + 56 * k); c.stroke(); }
  for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5; c.fillStyle = "#e2546a"; oval(c, mid - w * 0.26 + Math.cos(a) * 9 * k, y + h * 0.56 + Math.sin(a) * 9 * k, 6.5 * k); } c.fillStyle = AMBER; oval(c, mid - w * 0.26, y + h * 0.56, 5.5 * k);
  tag(c, "súp 90 °C", mid + w * 0.1, y + h * 0.56, { size: g.pick(10.5, 15), bg: "#fff", edge: "#a9b6d4", color: "#b5371f" });
}
/** What the magnifier shows: particles that shake in place, and the free electrons of a metal. */
function drawLens(c, s, g, p, ids) {
  const { x, y, r } = p.lens, i = clamp(s._lens.i, 0, 2), id = ids[i], m = material(id), at = spoonAt(p, s, i), fx = at.x, fy = at.y - (s._lens.x / 12) * p.L, rod = lineOf(s, i), hide = hideHeat(s), T = rod && !hide ? handleTemperature(rod, s._lens.x) : 30;
  const t = s._clock, R = g.pick(13, 23);
  line(c, [[fx + R, fy], [x - r * 0.75, y + r * 0.62]], "rgba(255,236,196,.55)", g.pick(1.2, 2));
  line(c, [[fx + R * 0.7, fy + R * 0.7], [fx + R * 1.55, fy + R * 1.55]], "#8a5a3c", g.pick(4, 7));
  c.fillStyle = "rgba(210,232,255,.28)"; oval(c, fx, fy, R); c.strokeStyle = "#ffd98f"; c.lineWidth = g.pick(2.6, 4.5); c.stroke();
  c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip();
  c.fillStyle = hide ? "#e6dff5" : heat(T, 0, 100); c.fillRect(x - r, y - r, 2 * r, 2 * r); c.fillStyle = "rgba(255,248,234,.62)"; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  const step = r * 0.46, amp = (0.03 + 0.13 * clamp(T / 90, 0, 1)) * step;
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
    const k = a * 7 + b, loose = m.metal ? 0 : 0.34, px = x + (a + (b % 2 ? 0.5 : 0) + (rnd(k, 1) - 0.5) * loose) * step, py = y + (b * 0.88 + (rnd(k, 2) - 0.5) * loose) * step;
    c.fillStyle = METAL[id][1]; oval(c, px + amp * Math.sin(t * 23 + k * 2.1), py + amp * Math.cos(t * 27 + k * 3.7), step * 0.27);
    c.fillStyle = "rgba(255,255,255,.45)"; oval(c, px + amp * Math.sin(t * 23 + k * 2.1) - step * 0.08, py + amp * Math.cos(t * 27 + k * 3.7) - step * 0.09, step * 0.08);
  }
  if (m.metal) for (let k = 0; k < 22; k++) {
    const sp = 0.7 + rnd(k, 5) * 0.8, q = a => [x + r * 1.05 * Math.sin(a * 1.9 * sp + k * 2.4), y + r * 1.05 * Math.sin(a * 2.7 * sp + k * 1.1)], n = q(t), o = q(t - 0.045);
    line(c, [o, n], "rgba(31,79,190,.5)", g.pick(1.6, 3)); c.fillStyle = "#1f4fbe"; oval(c, n[0], n[1], g.pick(2, 3.8));
  }
  c.restore();
  c.strokeStyle = "#8a5a3c"; c.lineWidth = g.pick(5, 10); c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); c.strokeStyle = "#ffd98f"; c.lineWidth = g.pick(1.6, 3); c.beginPath(); c.arc(x, y, r - g.pick(1, 2), 0, TAU); c.stroke();
  const z = g.pick(9, 13), col = "#fff6e4";
  const rows = [hide ? m.name : `${m.name}, ${deg(T)}`, m.metal ? (g.small ? "electron chạy tự do" : "electron tự do chạy khắp nơi") : "không có electron tự do", "các hạt rung tại chỗ"];
  rows.forEach((q, k) => fit(c, q, x, y + r + g.pick(12, 20) + k * z * 1.35, g.pick(96, 270), { size: k ? z : z * 1.12, weight: k ? 500 : 800, color: col, align: "center" }));
}
const spoons = {
  back(c, g) {
    const p = PLACE.spoons(g), k = g.pick(0.46, 1);
    wall(c, g, "#56468c", "#2a2150");
    windowPane(c, g.w - g.pick(88, 236), g.top + g.pick(16, 44), g.pick(74, 188), g.pick(72, 164), "night", k);
    if (!g.small) {
      for (const [y, list] of [[300, ["#e8eefc", "#ffd27a"]], [452, ["#9fd0c8", "#f0a679"]]]) { box(c, 14, y, 112, 12, 3, "#8a5a3c"); weave(c, 14, y + 12, 112, 9); list.forEach((q, i) => { const x = 24 + i * 50; box(c, x, y - 30, 30, 30, [3, 3, 9, 9], q); c.strokeStyle = q; c.lineWidth = 4; c.beginPath(); c.arc(x + 33, y - 16, 8, -1.4, 1.4); c.stroke(); c.fillStyle = "#35549b"; c.fillRect(x, y - 30, 30, 4); }); }
      for (const x of [576, 600]) { line(c, [[x, g.top - 10], [x, g.top + 30]], "#c9a46a", 2); c.fillStyle = "#f5b942"; oval(c, x, g.top + 58, 11, 28); c.fillStyle = "#dfe7b0"; oval(c, x, g.top + 35, 13, 9); } // maize drying in the smoke
    }
    // the clay stove
    const y = p.rim + p.pot.h - 6 * k, x = p.pot.x - 26 * k, w = p.pot.w + 52 * k;
    c.fillStyle = "#1d1538"; c.fillRect(0, g.bottom - g.pick(8, 26), g.w, g.h);
    box(c, x, y, w, g.bottom - y, [14 * k, 14 * k, 0, 0], down(c, y, g.bottom, "#d9825a", "#8f4732"));
    c.strokeStyle = "rgba(80,30,20,.3)"; c.lineWidth = 1.4; for (let r = 0; r < 4; r++) for (let q = 0; q < 9; q++) c.strokeRect(x + ((q + (r % 2) * 0.5) * w) / 8.5 - w / 17, y + r * 24 * k, w / 8.5, 24 * k);
    box(c, x + w * 0.3, y + 20 * k, w * 0.4, g.bottom - y, [w * 0.12, w * 0.12, 0, 0], "#2a1020");
  },
  draw(c, s, g) {
    const p = PLACE.spoons(g), k = g.pick(0.46, 1), t = s._clock, held = partKey(s) === "1.2", ids = spoonIds(s), run = s._run, mood = s._offered ? (s._offered.ok ? "happy" : s._offered.hot ? "ouch" : "calm") : s._result?.met ? "happy" : "cold";
    backdrop(c, g, "spoons", q => spoons.back(q, g));
    const fire = 0.3 + 0.05 * Math.sin(t * 7) + 0.03 * Math.sin(t * 17), fx = p.cx, fy = g.bottom - 14 * k;
    glow(c, fx, fy, 330 * k, "rgba(255,140,60,A)", fire);
    for (let i = 0; i < 7; i++) { c.fillStyle = blend("#ffd27a", "#e23c1c", rnd(i, Math.floor(t * 6 + i))); oval(c, fx + (i - 3) * 16 * k, fy + (i % 2) * 5 * k, 11 * k, 8 * k); }
    for (let i = 0; i < 5; i++) { const f = (t * 1.3 + i * 0.37) % 1; c.fillStyle = `rgba(255,${Math.round(150 + 70 * (1 - f))},70,${0.75 * (1 - f)})`; c.beginPath(); const x = fx + (i - 2) * 20 * k, H = (16 + 26 * f) * k; c.moveTo(x - 9 * k, fy); c.quadraticCurveTo(x - 4 * k, fy - H * 0.6, x, fy - H); c.quadraticCurveTo(x + 6 * k, fy - H * 0.5, x + 9 * k, fy); c.fill(); }
    drawPot(c, g, p, t);
    const bar = p.rim - spoonTop(p, s) - p.L + g.pick(4, 10); // lower edge of the wooden bar
    if (!held) { for (const x of [p.xs[0] - 20 * k, p.xs[2] + 20 * k]) line(c, [[x, g.top], [x, bar - p.bar]], "#c9a46a", g.pick(2, 4)); }
    ids.forEach((id, i) => { if (!(held && s._drag?.kind === "spoon" && s._drag.i === i)) drawSpoon(c, g, p, s, i, id); });
    for (let i = 0; i < 6; i++) { const f = (t * 0.22 + i / 6) % 1; c.fillStyle = `rgba(255,250,240,${0.16 * Math.sin(Math.PI * f)})`; oval(c, p.cx + (i - 2.5) * 34 * k + Math.sin(t + i) * 9 * k, p.rim - f * 190 * k, (12 + 22 * f) * k, (16 + 24 * f) * k); }
    // butter on the handles, and what has dropped
    if (!held) ids.forEach((id, i) => {
      const at = spoonAt(p, s, i), y = at.y - (s.bead / 12) * p.L, rod = run?.lines[i], T = rod ? handleTemperature(rod, s.bead) : SPOON.air, soft = clamp((T - 24) / 10, 0, 1), fell = run?.fell[i], bx = at.x + p.thick / 2 + 5 * k;
      let by = y;
      if (fell) { s._drops[i] ??= t; const f = t - s._drops[i]; by = Math.min(p.rim + 4 * k, y + 900 * k * f * f); if (by >= p.rim) { const u = f - Math.sqrt((p.rim - y) / (900 * k)); if (u < 0.6) { c.strokeStyle = `rgba(255,233,170,${1 - u / 0.6})`; c.lineWidth = 2; c.beginPath(); c.ellipse(bx, p.rim + 3 * k, 46 * k * u + 5, 14 * k * u + 2, 0, 0, TAU); c.stroke(); } } }
      if (!fell || by < p.rim) { c.fillStyle = "#c98f1e"; oval(c, bx + 1, by + 2, g.pick(7, 13), g.pick(6, 11) * (1 + soft * 0.25)); c.fillStyle = "#ffdf6b"; oval(c, bx, by, g.pick(7, 13), g.pick(6, 11) * (1 + soft * 0.25)); c.fillStyle = "rgba(255,255,255,.7)"; oval(c, bx - 2, by - 3 * k, 4 * k, 2.4 * k); }
      if (run) tag(c, deg(T), at.x + p.thick / 2 + g.pick(fell ? 4 : 13, fell ? 8 : 22), y, { size: g.pick(9.5, 13.5), align: "left", color: T >= SPOON.melt ? "#b5371f" : INK, pad: g.pick(3, 7) });
    });
    if (!held) {
      const x0 = p.xs[0] - g.pick(33, 66), w = p.xs[2] - p.xs[0] + g.pick(66, 132), y = bar - p.bar, hot = s._hover === "bar" || s._drag?.kind === "bar";
      box(c, x0 + 2, y + 4, w, p.bar, 7 * k + 2, "rgba(15,8,35,.35)"); box(c, x0, y, w, p.bar, 7 * k + 2, down(c, y, y + p.bar, hot ? "#e5b276" : "#cf9558", "#99623a"), "#6e4426", 1.2);
      ids.forEach((id, i) => {
        const fell = run?.fell[i], size = g.pick(11, 15);
        txt(c, material(id).name, p.xs[i], y + p.bar * (fell ? 0.3 : 0.5), { size, weight: 800, color: "#fff6e4", align: "center", halo: "#6e4426" });
        if (fell) fit(c, duration(fell), p.xs[i], y + p.bar * 0.74, g.pick(55, 106), { size: g.pick(9, 12.5), weight: 700, color: "#ffe9b4", align: "center", halo: "#6e4426" });
      });
      if (!run && !locked(s)) { const q = Math.sin(t * 4) * 4 * k; for (const x of [x0 - g.pick(11, 24), x0 + w + g.pick(11, 24)]) { line(c, [[x, y + 2 * k + q], [x, y + 40 * k + q]], AMBER, g.pick(3, 6)); tip(c, x, y + 54 * k + q, Math.PI / 2, g.pick(10, 20), AMBER); } }
      if (!run) { const at = spoonAt(p, s, 0), x = at.x - p.thick / 2 - g.pick(6, 14); line(c, [[x, at.y], [x, at.y - (s.bead / 12) * p.L]], "rgba(255,236,196,.8)", 1.4); txt(c, `${s.bead} cm`, x - 4, at.y - (s.bead / 24) * p.L, { size: g.pick(9.5, 13), weight: 700, color: "#ffeecb", align: "right" }); }
    }
    drawPotFront(c, g, p, t);
    let hand, holds;
    if (s._offered) { const o = s._offered, away = o.ok ? 1 : clamp(1.6 - o.t, 0, 1); if (away > 0) { hand = { x: p.bear.x - g.pick(30, 74), y: p.bear.y - g.pick(44, 104) }; } }
    if (held && !s._offered && !s._drag) hand = { x: p.bear.x - g.pick(30, 74), y: p.bear.y - g.pick(40, 96) + Math.sin(t * 3) * 3 };
    bear(c, p.bear.x, p.bear.y, p.bear.k, { mood, t, hand });
    if (held) ids.forEach((id, i) => {
      const at = spoonAt(p, s, i), known = isDone(s) || (s._offered && s._offered.i === i), T = soaked([id])[0].end, y = at.y - p.L - g.pick(20, 34), dragging = s._drag?.kind === "spoon" && s._drag.i === i;
      if (dragging) return drawSpoon(c, g, p, s, i, id);
      tag(c, material(id).name, at.x, y - g.pick(8, 11), { size: g.pick(10.5, 15), bg: "#cf9558", edge: "#6e4426", color: "#fff" });
      tag(c, known ? deg(T) : "? °C", at.x, y + g.pick(9, 15), { size: g.pick(10, 14), color: known && T > 45 ? "#b5371f" : INK });
    });
    if (run || held) drawLens(c, s, g, p, ids);
    if (run) clockTag(c, s, g, g.pick(6, 20), g.bottom - g.pick(11, 24));
  },
  hit(s, g, q) {
    const p = PLACE.spoons(g), ids = spoonIds(s), pad = g.pick(29, 40);
    if (s._run || partKey(s) === "1.2") { const at = spoonAt(p, s, s._lens.i), d = Math.hypot(q.x - at.x, q.y - (at.y - (s._lens.x / 12) * p.L)); if (d < g.pick(17, 27)) return { kind: "lens" }; }
    if (partKey(s) === "1.2") { let best = null; ids.forEach((_, i) => { const at = spoonAt(p, s, i), d = Math.abs(q.x - at.x); if (d < pad && q.y > at.y - p.L - g.pick(34, 60) && q.y < at.y + 8 && (!best || d < best.d)) best = { kind: "spoon", i, d }; }); return best; }
    if (s._run) return null;
    const y = p.rim - spoonTop(p, s) - p.L - p.bar;
    return q.x > p.xs[0] - pad - 20 && q.x < p.xs[2] + pad + 20 && q.y > y - 10 && q.y < p.rim ? { kind: "bar" } : null;
  },
  move(s, g, d, q) {
    const p = PLACE.spoons(g);
    if (d.kind === "bar") { s._dip = clamp((q.y - d.y) / p.lift, 0, 1); s._dipTo = s._dip; }
    else if (d.kind === "spoon") s._offs[d.i] = { x: q.x - d.x, y: Math.min(0, q.y - d.y) };
    else if (d.kind === "lens") { const i = p.xs.reduce((a, x, k) => (Math.abs(x - q.x) < Math.abs(p.xs[a] - q.x) ? k : a), 0); s._lens = { i, x: clamp(((spoonAt(p, s, i).y - q.y) / p.L) * 12, 0.3, 11.7) }; }
  },
  up(s, g, d, q, api) {
    const p = PLACE.spoons(g);
    if (d.kind === "bar") { if (s._dip > 0.55) start(s, api); if (!s._run) { s._dipTo = 0; if (!locked(s)) note(s, "Kéo thanh gỗ xuống sâu hơn, cho thìa chạm hẳn vào súp."); } }
    else if (d.kind === "spoon") {
      const at = spoonAt(p, s, d.i), near = Math.hypot(q.x - p.bear.x, q.y - (p.bear.y - 90 * p.bear.k)) < g.pick(62, 150) || Math.hypot(at.x - p.bear.x, at.y - p.L / 2 - (p.bear.y - 90 * p.bear.k)) < g.pick(56, 140);
      if (near) offer(s, api, d.i); else if (!s._result) note(s, "Kéo chiếc thìa tới tay Gấu rồi thả.");
    }
  },
};

// ---------- 2. steel and wood ----------
const touch = {
  back(c, g, hot) {
    const p = PLACE.touch(g), k = g.pick(0.46, 1);
    if (!hot) {
      outside(c, 0, 0, g.w, p.table, "dawn");
      glow(c, g.w * 0.78, g.top + g.pick(34, 90), g.pick(90, 230), "rgba(255,240,200,A)", 0.9);
      c.fillStyle = "#8a5a3c"; c.fillRect(0, p.y - g.pick(26, 70), g.w, g.pick(6, 13)); for (let x = g.pick(8, 24); x < g.w; x += g.pick(26, 62)) c.fillRect(x, p.y - g.pick(26, 70), g.pick(4, 9), g.pick(80, 190));
      for (const x of [0, g.w - g.pick(10, 24)]) { c.fillStyle = "#6e4426"; c.fillRect(x, 0, g.pick(10, 24), p.table); }
      if (!g.small) for (const x of [62, 88, 792, 818]) { line(c, [[x, g.top - 10], [x, g.top + 26]], "#c9a46a", 2); c.fillStyle = "#f5b942"; oval(c, x, g.top + 52, 11, 28); c.fillStyle = "#dfe7b0"; oval(c, x, g.top + 30, 13, 9); } // maize drying under the eaves
    } else {
      c.fillStyle = down(c, 0, p.table, "#f7b267", "#f4845f"); c.fillRect(0, 0, g.w, p.table);
      planks(c, 0, 0, g.w, p.table, g.pick(12, 26), "#9c3f22", "#ffe3b0");
      windowPane(c, g.w * 0.08, g.top + g.pick(16, 46), g.pick(58, 150), g.pick(50, 128), "noon", k); windowPane(c, g.w * 0.92 - g.pick(58, 150), g.top + g.pick(16, 46), g.pick(58, 150), g.pick(50, 128), "noon", k);
      c.fillStyle = "rgba(255,240,170,.22)"; for (const x of [g.w * 0.1, g.w * 0.62]) { c.beginPath(); c.moveTo(x, g.top + 40 * k); c.lineTo(x + 150 * k, g.top + 40 * k); c.lineTo(x + 330 * k, p.table); c.lineTo(x + 60 * k, p.table); c.fill(); }
    }
  },
  front(c, g, hot) {
    const p = PLACE.touch(g);
    c.fillStyle = down(c, p.table, g.bottom, "#a86f47", "#5c3826"); c.fillRect(0, p.table, g.w, g.h - p.table); planks(c, 0, p.table, g.w, g.h - p.table, g.pick(20, 42), "#3a1f12", "#ffd9a0", false);
    c.fillStyle = "#d49a66"; c.fillRect(0, p.table, g.w, g.pick(4, 9));
  },
  draw(c, s, g) {
    const p = PLACE.touch(g), t = s._clock, hot = s.plate >= 30, ids = plateIds(s), pr = s._press, down1 = pr ? Math.min(1, pr.t * 5) : 0;
    backdrop(c, g, `touch${hot}`, q => touch.back(q, g, hot));
    const drag = s._drag, home = p.home;
    let paw = { x: home.x + Math.sin(t * 1.4) * 2, y: home.y };
    if (drag?.kind === "paw") paw = { x: drag.at.x, y: Math.min(p.y, drag.at.y) };
    if (pr) paw = { x: p.xs[pr.i] - g.pick(18, 40), y: p.y };
    s._pawAt = paw;
    const T = pr ? pr.line.T : null, ok = s._result;
    // the slabs, cut open: the colour of every millimetre comes from the model
    const slab = i => {
      const x = p.xs[i] - p.w / 2, m = METAL[ids[i]];
      c.fillStyle = "rgba(20,8,20,.3)"; c.fillRect(x + 5, p.y + p.slab - 2, p.w, 6);
      box(c, x, p.y, p.w, p.slab, g.pick(3, 6), down(c, p.y, p.y + p.slab, m[0], m[1]), "rgba(40,20,40,.5)", 1.2);
      if (ids[i] === "wood") { c.strokeStyle = "rgba(110,66,25,.45)"; c.lineWidth = 1.3; for (let q = 1; q < 5; q++) { c.beginPath(); c.moveTo(x + 4, p.y + (q * p.slab) / 5); c.bezierCurveTo(x + p.w * 0.3, p.y + (q * p.slab) / 5 - 5, x + p.w * 0.6, p.y + (q * p.slab) / 5 + 6, x + p.w - 4, p.y + (q * p.slab) / 5); c.stroke(); } }
      if (material(ids[i]).metal) { c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(x + 6, p.y + 3, p.w - 12, g.pick(2, 5)); for (const q of [0.05, 0.95]) { c.fillStyle = "#4c5468"; oval(c, x + p.w * q, p.y + p.slab / 2, g.pick(2, 4)); } }
      if (pr?.i === i) for (let j = 0; j < PAW.plateCells; j++) { const v = T[PAW.cells + j]; c.globalAlpha = clamp(Math.abs(v - s.plate) / 7, 0, 1) * 0.85; c.fillStyle = v > s.plate ? "#ff7a2e" : "#5f8fe6"; c.fillRect(paw.x - p.pw * 0.42, p.y + (j * p.slab) / PAW.plateCells, p.pw * 0.84, p.slab / PAW.plateCells + 0.6); }
      c.globalAlpha = 1;
    };
    const shiver = s.plate < 20 && !ok?.met;
    bear(c, p.bear.x, p.bear.y, p.bear.k, { mood: pr && s.plate > 45 && material(ids[pr.i]).metal && pr.t > 1 ? "ouch" : ok?.met ? "happy" : hot ? "hot" : shiver ? "cold" : "calm", t, hat: !hot, hand: { x: paw.x, y: paw.y - p.pad - g.pick(3, 8) } });
    backdrop(c, g, `front${hot}`, q => touch.front(q, g, hot));
    slab(0); slab(1);
    // the paw, cut open
    const px = paw.x - p.pw / 2, py = paw.y - p.pad;
    box(c, px - g.pick(5, 10), py - g.pick(9, 18), p.pw + g.pick(10, 20), p.pad + g.pick(3, 8), [p.pw * 0.36, p.pw * 0.36, 6, 6], "#37324f");
    c.save(); rr(c, px, py, p.pw, p.pad, [p.pw * 0.24, p.pw * 0.24, 4, 4]); c.clip();
    for (let j = 0; j < PAW.cells; j++) { c.fillStyle = heat(T ? T[j] : PAW.warm, 0, 60); c.fillRect(px, py + (j * p.pad) / PAW.cells, p.pw, p.pad / PAW.cells + 0.6); }
    c.fillStyle = "rgba(170,95,80,.3)"; const zz = p.pad * 0.15, yy = py + p.pad * 0.64; oval(c, paw.x, yy + zz * 0.5, zz * 1.35, zz); for (const [a, b] of [[-1.7, -0.5], [-0.65, -1.35], [0.65, -1.35], [1.7, -0.5]]) oval(c, paw.x + a * zz, yy + b * zz, zz * 0.46, zz * 0.56); // the pads of a paw
    c.restore();
    txt(c, "tay 33 °C", paw.x, py + p.pad * 0.22, { size: g.pick(10, 16), weight: 800, align: "center", color: INK, halo: "rgba(255,248,234,.85)" });
    if (pr) { // heat arrows: as many as the heat that is crossing
      const skin = skinTemperature(pr.line), into = s.plate < PAW.warm, q = Math.abs(heatIntoPlate(pr.line)) / pr.t, n = clamp(Math.round(q / 2.4), Math.abs(s.plate - PAW.warm) < 1.5 ? 0 : 1, 6);
      for (let a = 0; a < n; a++) { const x = paw.x + (a - (n - 1) / 2) * p.pw * 0.15, f = (t * 1.6 + a * 0.13) % 1, L = g.pick(20, 44), y0 = p.y - L * 0.5 + (f - 0.5) * L * 0.5, dir = into ? 1 : -1; line(c, [[x, y0 - dir * L * 0.4], [x, y0 + dir * L * 0.3]], "#fff", g.pick(4, 8)); tip(c, x, y0 + dir * L * 0.62, (dir * Math.PI) / 2, g.pick(9, 18), "#fff"); line(c, [[x, y0 - dir * L * 0.4], [x, y0 + dir * L * 0.3]], EMBER, g.pick(2.4, 5)); tip(c, x, y0 + dir * L * 0.56, (dir * Math.PI) / 2, g.pick(7, 14), EMBER); }
      tag(c, `da ${deg(skin)}`, paw.x, py - g.pick(20, 36), { size: g.pick(11.5, 17), color: into ? "#24409a" : "#b5371f" });
    }
    ids.forEach((id, i) => {
      const x = p.xs[i], y = p.table + g.pick(15, 34), seen = s._seen.skin[i], read = s._seen.read[i];
      fit(c, `Tấm ${material(id).name}`, x, y, p.w, { size: g.pick(13, 21), weight: 800, color: "#fff6e4", align: "center" });
      const known = s.plate === 10 && !isDone(s) ? read !== undefined : read !== undefined || !locked(s) || s.plate !== 10;
      txt(c, known ? `nhiệt kế: ${deg(s.plate, read !== undefined ? 1 : 0)}` : "nhiệt kế: ?", x, y + g.pick(16, 29), { size: g.pick(11, 16), weight: 700, color: read !== undefined ? "#ffe08a" : "#e7d3c0", align: "center" });
      if (seen) txt(c, `chạm: da ${deg(seen.skin)}, ${num(Math.abs(seen.heat))} J ${Math.abs(seen.heat) < 0.5 ? "truyền" : seen.heat > 0 ? "rời tay" : "vào tay"}`, x, y + g.pick(31, 55), { size: g.pick(9.5, 14.5), weight: 600, color: "#fff", align: "center" });
    });
    // the thermometer
    const pb = s._probe, at = pb ? { x: p.xs[pb.i] + (pb.i ? 1 : -1) * p.w * 0.32, y: p.y - 2 } : drag?.kind === "probe" ? drag.at : p.probe;
    const H = p.probe.h, z = g.pick(24, 46);
    s._probeAt = { x: at.x, y: at.y - H / 2 };
    if (!pb && drag?.kind !== "probe") { c.fillStyle = "#e8d6ba"; box(c, at.x - z * 0.42, at.y - H * 0.24, z * 0.84, H * 0.26, 4, "#f3e4c9", "#a8714c", 1.2); }
    c.save(); c.translate(at.x, at.y); c.rotate(pb ? (pb.i ? 0.1 : -0.1) : 0);
    line(c, [[0, 0], [0, -H * 0.45]], "#c7cedd", g.pick(3, 6)); box(c, -z / 2, -H, z, H * 0.6, z * 0.3, down(c, -H, -H * 0.4, "#2f9d92", "#1b6e6b"), "#0f4a49", 1.4); box(c, -z * 0.4, -H * 0.93, z * 0.8, H * 0.24, 3, "#d8f0c8", "#0f4a49", 1);
    fit(c, pb && pb.t > 0.7 ? num(s.plate, 1) : "°C", 0, -H * 0.805, z * 0.7, { size: g.pick(11, 21), weight: 800, align: "center", color: "#17382f" }); c.restore();
    if (pr) tag(c, "đúng thời gian thật", g.pick(6, 20), g.bottom - g.pick(10, 24), { size: g.pick(9, 13), align: "left", bg: "rgba(43,39,69,.88)", edge: "rgba(255,255,255,.25)", color: "#fff6e4", weight: 600 });
  },
  hit(s, g, q) {
    if (s._press || s._probe) return null;
    const p = PLACE.touch(g), a = s._probeAt ?? p.probe, b = s._pawAt ?? p.home;
    if (Math.abs(q.x - a.x) < g.pick(17, 30) && Math.abs(q.y - a.y) < p.probe.h * 0.62) return { kind: "probe", at: { ...p.probe } };
    if (Math.abs(q.x - b.x) < p.pw * 0.62 && q.y > b.y - p.pad - g.pick(16, 30) && q.y < b.y + 10) return { kind: "paw", at: { ...b } };
    const i = p.xs.findIndex(x => Math.abs(q.x - x) < p.w / 2 && q.y > p.y - 14 && q.y < p.table + 20);
    return i >= 0 ? { kind: "slab", i } : null;
  },
  move(s, g, d, q) { if (d.at) { d.from ??= { ...d.at }; d.at = { x: d.from.x + q.x - d.x, y: d.from.y + q.y - d.y }; } },
  up(s, g, d, q, api) {
    const p = PLACE.touch(g);
    if (d.kind === "slab") return touchPlate(s, api, d.i);
    const x = d.moved ? d.at.x : -1e4, y = d.at.y, i = p.xs.findIndex(v => Math.abs(x - v) < p.w * 0.58);
    if (i >= 0 && y > p.y - g.pick(70, 160)) return d.kind === "paw" ? touchPlate(s, api, i) : measure(s, api, i);
    if (!s._result) note(s, d.kind === "paw" ? "Kéo tay Gấu đặt hẳn lên tấm thép hoặc tấm gỗ." : "Kéo nhiệt kế đặt lên từng tấm.");
  },
};

// ---------- moving fluids ----------
/** Grains that drift with the computed flow; `slow` = how much faster than real they move on screen. */
function drift(s, f, count, slow, dt) {
  const W = f.nx * f.d, H = f.ny * f.d;
  while (s._dots.length < count) { const i = s._dots.length; s._dots.push({ x: rnd(i, 1) * W, y: rnd(i, 2) * H, life: rnd(i, 3) * 6 }); }
  for (const q of s._dots) {
    const v = velocityAt(f, q.x, q.y);
    q.x = clamp(q.x + v.u * dt * slow, W * 0.01, W * 0.99); q.y = clamp(q.y + v.v * dt * slow, H * 0.005, H * 0.995); q.u = v.u; q.v = v.v;
    if ((q.life -= dt) < 0) { q.x = Math.random() * W; q.y = Math.random() * H; q.life = 4 + Math.random() * 4; }
  }
}
const pixels = document.createElement("canvas");
function drawField(c, f, x, y, w, h, lo, hi, alpha) {
  pixels.width = f.nx; pixels.height = f.ny;
  const q = pixels.getContext("2d"), im = q.createImageData(f.nx, f.ny);
  for (let j = 0; j < f.ny; j++) for (let i = 0; i < f.nx; i++) { const o = ((f.ny - 1 - j) * f.nx + i) * 4, col = heatRgb(f.T[j * f.nx + i], lo, hi); im.data[o] = col[0]; im.data[o + 1] = col[1]; im.data[o + 2] = col[2]; im.data[o + 3] = 255; }
  q.putImageData(im, 0, 0);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.globalAlpha = alpha; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
  c.drawImage(pixels, 0, 0, f.nx, f.ny, x, y, w, h); c.restore();
}
function drawDots(c, s, f, at, scale, still, z) {
  for (const q of s._dots) {
    const v = Math.hypot(q.u ?? 0, q.v ?? 0), p = at(q.x, q.y);
    if (v < still) { c.fillStyle = "rgba(43,39,69,.5)"; oval(c, p.x, p.y, z * 0.62); continue; }
    const L = Math.min(z * 9, v * scale), a = Math.atan2(-q.v, q.u);
    line(c, [[p.x - (L * Math.cos(a)) / 2, p.y - (L * Math.sin(a)) / 2], [p.x + (L * Math.cos(a)) / 2, p.y + (L * Math.sin(a)) / 2]], "rgba(43,39,69,.62)", z * 0.55);
    tip(c, p.x + (L * Math.cos(a)) / 2 + Math.cos(a) * z, p.y + (L * Math.sin(a)) / 2 + Math.sin(a) * z, a, z * 1.9, "rgba(43,39,69,.75)");
  }
}
function legend(c, g, x, y, w, lo, hi, ticks) {
  const h = g.pick(6, 11); c.fillStyle = across(c, x, x + w, ...Array.from({ length: 11 }, (_, i) => heat(lo + ((hi - lo) * i) / 10, lo, hi))); c.fillRect(x, y, w, h); c.strokeStyle = "rgba(255,255,255,.7)"; c.lineWidth = 1; c.strokeRect(x, y, w, h);
  ticks.forEach(v => txt(c, `${v}°`, x + ((v - lo) / (hi - lo)) * w, y + h + g.pick(6, 10), { size: g.pick(9, 11.5), weight: 700, color: "#fff6e4", align: "center" }));
}

// ---------- 3. the tube ----------
const tube = {
  back(c, g) {
    const p = PLACE.tube(g), k = g.pick(0.46, 1);
    wall(c, g, "#5b6fb0", "#38427f");
    windowPane(c, g.w - g.pick(84, 236), g.top + g.pick(14, 34), g.pick(66, 180), g.pick(70, 190), "snow", k);
    c.fillStyle = down(c, p.table, g.bottom, "#b57b4f", "#6b4330"); c.fillRect(0, p.table, g.w, g.h - p.table); c.fillStyle = "#dba673"; c.fillRect(0, p.table, g.w, g.pick(3, 7));
    // the post that carries the lamp, and the clamp of the tube
    box(c, p.rail - 3 * k, p.y0 - 8 * k, 7 * k, p.table - p.y0 + 8 * k, 3, across(c, p.rail - 4, p.rail + 4, "#dfe6f4", "#8b96b2")); box(c, p.rail - 30 * k, p.table - 7 * k, 66 * k, 9 * k, 3, "#59627e");
    for (let q = 0; q <= TUBE.tall; q += 2) { const y = p.y1 - q * p.cm; line(c, [[p.x0 + p.W + g.pick(2, 4), y], [p.x0 + p.W + g.pick(6, 11), y]], "rgba(255,255,255,.75)", 1.2); }
    box(c, p.cx - p.W / 2 - 12 * k, p.y1 + 2, p.W + 24 * k, g.pick(5, 11), 3, "#59627e");
  },
  draw(c, s, g) {
    const p = PLACE.tube(g), k = g.pick(0.46, 1), t = s._clock, run = s._run, f = run?.f, cm = p.cm, drag = s._drag, ice = run ? run.at : s.ice;
    backdrop(c, g, "tube", q => tube.back(q, g));
    const w0 = ice === "bottom" ? TUBE.iceSize : 0, wx = p.x0 + 3 * k, ww = p.W - 6 * k, yTop = p.y1 - (w0 + 12) * cm;
    box(c, p.x0 - 2, p.y0 - 14 * k, p.W + 4, p.H + 16 * k, [3, 3, 16 * k, 16 * k], "rgba(225,240,255,.35)");
    c.save(); rr(c, wx, p.y0 - 8 * k, ww, p.H + 8 * k, [2, 2, 14 * k, 14 * k]); c.clip();
    const edge = f ? tubeTemperature(run, ice === "bottom" ? 2.2 : 11.8) : TUBE.start;
    c.fillStyle = heat(edge, 0, 100); c.fillRect(wx, p.y0, ww, p.H);
    if (f) drawField(c, f, wx, yTop, ww, 12 * cm, 0, 100, 1); else { c.fillStyle = heat(TUBE.start, 0, 100); c.fillRect(wx, yTop, ww, 12 * cm); }
    c.fillStyle = "rgba(255,255,255,.22)"; c.fillRect(wx, yTop, ww, 12 * cm);
    if (f) drawDots(c, s, f, (x, y) => ({ x: wx + (x / (TUBE.nx * TUBE.d)) * ww, y: yTop + 12 * cm - (y * 100) * cm }), g.pick(700, 1400), 0.0012, g.pick(1.9, 3.4));
    // the ice shrinks with the mass that is left
    const left = run ? iceLeft(run) : 1, q = Math.cbrt(left), iy = (at => p.y1 - (at === "bottom" ? 1 : 13) * cm)(ice), z = 1.8 * cm * q, zw = Math.min(ww * 0.86, z * 1.5);
    let ix = p.cx, jy = iy; if (drag?.kind === "ice") { ix = p.cx; jy = clamp(drag.y1, p.y1 - 13 * cm, p.y1 - cm); }
    if (left > 0) { box(c, ix - zw / 2, jy - z / 2, zw, z, z * 0.2, "rgba(236,247,255,.96)", "#7fb2e6", g.pick(1.2, 2)); line(c, [[ix - zw * 0.3, jy + z * 0.2], [ix - zw * 0.08, jy - z * 0.24]], "#fff", g.pick(1.6, 3)); }
    if (run?.boiled) for (let i = 0; i < 10; i++) { const u = (t * (0.8 + rnd(i)) + i * 0.3) % 1; c.fillStyle = `rgba(255,255,255,${0.8 * (1 - u)})`; oval(c, wx + ww * (0.12 + 0.76 * rnd(i, 4)), yTop + 40 * k * (1 - u), (2 + 5 * u) * k); }
    c.restore();
    if (ice === "bottom") { const y = p.y1 - TUBE.iceSize * cm; c.strokeStyle = "#4c5468"; c.lineWidth = g.pick(1.2, 2.2); c.beginPath(); for (let a = 0; a <= 8; a++) { const x = wx + (a * ww) / 8; c.lineTo(x, y + (a % 2 ? 3 : -3) * k); } c.stroke(); }
    c.strokeStyle = "rgba(240,248,255,.95)"; c.lineWidth = g.pick(2, 4); c.beginPath(); c.moveTo(p.x0 - 4 * k, p.y0 - 14 * k); c.lineTo(p.x0, p.y0 - 8 * k); c.lineTo(p.x0, p.y1 - 14 * k); c.quadraticCurveTo(p.x0, p.y1 + 1, p.x0 + 16 * k, p.y1 + 1); c.lineTo(p.x0 + p.W - 16 * k, p.y1 + 1); c.quadraticCurveTo(p.x0 + p.W, p.y1 + 1, p.x0 + p.W, p.y1 - 14 * k); c.lineTo(p.x0 + p.W, p.y0 - 8 * k); c.lineTo(p.x0 + p.W + 4 * k, p.y0 - 14 * k); c.stroke();
    c.fillStyle = "rgba(255,255,255,.4)"; c.fillRect(p.x0 + p.W * 0.13, p.y0 + 10 * k, p.W * 0.05, p.H - 40 * k);
    if (run?.boiled) for (let i = 0; i < 4; i++) { const u = (t * 0.5 + i / 4) % 1; c.fillStyle = `rgba(255,255,255,${0.3 * (1 - u)})`; oval(c, p.cx + Math.sin(t * 2 + i * 2) * 10 * k, p.y0 - 14 * k - u * 24 * k, (10 + 12 * u) * k, (8 + 9 * u) * k); }
    // the lamp on its post
    const ly = p.y1 - s.lamp * cm, lit = run && !run.over, lx = p.flame - g.pick(3, 8), free = canSet(s, "lamp") && !lit;
    if (lit) glow(c, lx, ly, 90 * k, "rgba(255,170,70,A)", 0.55);
    box(c, p.rail, ly + 40 * k, lx - p.rail, 8 * k, 3, "#8b96b2"); box(c, p.rail - 11 * k, ly + 33 * k, 26 * k, 22 * k, 4, s._hover === "lamp" || drag?.kind === "lamp" ? "#ffd98f" : "#59627e", "#2b2745", 1);
    c.fillStyle = "#f7ecd6"; c.fillRect(lx - 4 * k, ly + 12 * k, 8 * k, 12 * k); c.fillStyle = "#c9ccd8"; c.fillRect(lx - 9 * k, ly + 20 * k, 18 * k, 7 * k);
    c.beginPath(); c.moveTo(lx - 10 * k, ly + 27 * k); c.lineTo(lx + 10 * k, ly + 27 * k); c.quadraticCurveTo(lx + 33 * k, ly + 38 * k, lx + 27 * k, ly + 62 * k); c.lineTo(lx - 27 * k, ly + 62 * k); c.quadraticCurveTo(lx - 33 * k, ly + 38 * k, lx - 10 * k, ly + 27 * k); c.fillStyle = "rgba(214,232,250,.82)"; c.fill(); c.strokeStyle = "#7c8bb0"; c.lineWidth = g.pick(1, 2); c.stroke(); c.fillStyle = "rgba(122,90,248,.45)"; c.fillRect(lx - 28 * k, ly + 47 * k, 56 * k, 14 * k);
    if (lit) { const u = 1 + 0.12 * Math.sin(t * 19); for (const [z2, col] of [[1, "#ff9d3c"], [0.62, "#ffe08a"], [0.34, "#7fb2ff"]]) { c.fillStyle = col; c.beginPath(); c.moveTo(lx - 9 * k * z2, ly + 12 * k); c.quadraticCurveTo(lx - 8 * k * z2, ly - 8 * k, lx + 10 * k * z2, ly - 26 * k * z2 * u); c.quadraticCurveTo(lx + 16 * k * z2, ly - 2 * k, lx + 9 * k * z2, ly + 12 * k); c.fill(); } }
    if (free) for (const e of [-1, 1]) tip(c, p.rail + 2 * k, ly + 44 * k + e * g.pick(19, 34) + e * Math.sin(t * 4) * 1.5, (e * Math.PI) / 2, g.pick(9, 15), AMBER);
    if (free && !run) { const gap = flameGap(s), yy = ice === "bottom" ? p.y1 - 2 * cm : p.y0 + 2 * cm, bx = p.x0 - g.pick(4, 9); if (gap > 0) { const low = ice === "bottom" && gap < 5; if (!low) line(c, [[bx, ly], [bx, yy]], "rgba(255,236,196,.8)", 1.4); txt(c, low ? `cách ${gap} cm` : `${gap} cm`, low ? lx - 34 * k : bx - 4, low ? ly + 60 * k : mix(ly, yy, 0.62), { size: g.pick(10, 14), weight: 800, color: "#ffeecb", align: "right", halo: "rgba(43,39,69,.6)" }); } }
    // three temperatures, read where the line points
    const tx = p.x0 + p.W + g.pick(10, 20);
    for (const q2 of [w0 + 11.2, w0 + 6, w0 + 0.7]) { const y = p.y1 - q2 * cm; tag(c, f ? deg(tubeTemperature(run, q2)) : deg(TUBE.start), tx, y, { size: g.pick(11, 15.5), align: "left" }); }
    const say = run ? `Đá còn ${num(left * 100)} %` : "Đá 6 g, 0 °C"; tag(c, say, tx, iy + (ice === "bottom" ? g.pick(8, 12) : -g.pick(2, 4)), { size: g.pick(10.5, 15), align: "left", bg: "#e4f1ff", edge: "#7fb2e6", color: "#24409a" });
    bear(c, p.bear.x, p.bear.y, p.bear.k, { t, mood: s._result?.met ? "happy" : "calm", hat: true });
    if (run) clockTag(c, s, g, g.pick(5, 20), g.bottom - g.pick(10, 24));
    else if (!g.small) txt(c, "Lửa, nước sôi và ống nóng: chỉ làm khi có thầy cô.", 20, g.bottom - 20, { size: 13, weight: 600, color: "#ffe9c4" });
  },
  hit(s, g, q) {
    const p = PLACE.tube(g), k = g.pick(0.46, 1), ly = p.y1 - s.lamp * p.cm;
    if (q.x > p.rail - g.pick(20, 34) && q.x < p.x0 + 2 && Math.abs(q.y - (ly + 26 * k)) < g.pick(30, 60)) return { kind: "lamp", off: q.y - ly };
    const iy = p.y1 - (s.ice === "bottom" ? 1 : 13) * p.cm;
    return Math.abs(q.x - p.cx) < p.W / 2 + 10 && Math.abs(q.y - iy) < g.pick(20, 36) ? { kind: "ice", y1: iy } : null;
  },
  move(s, g, d, q, api) {
    const p = PLACE.tube(g), key = d.kind;
    if (!canSet(s, key) || (s._run && !s._run.over)) return;
    if (key === "lamp") { const v = snap((p.y1 - (q.y - d.off)) / p.cm, RANGE.lamp); d.was ??= s.lamp; if (v !== s.lamp) { s.lamp = v; changed(s); api.sync(); } }
    else d.y1 = q.y;
  },
  up(s, g, d, q, api) {
    const p = PLACE.tube(g);
    if (!canSet(s, d.kind)) return locked(s) ? mustGuess(s) : d.kind === "lamp" && !d.moved ? start(s, api) : !s._result && note(s, "Lần này giữ nguyên chỗ đèn và chỗ đá. Bấm Châm lửa nhé.");
    if (d.kind === "lamp") { if (!d.moved) return start(s, api); if (d.was !== undefined && d.was !== s.lamp) tellParam(api, "lamp", s.lamp); return; }
    if (d.moved) set(s, api, "ice", q.y < p.y1 - 7 * p.cm ? "top" : "bottom");
  },
};

// ---------- 4. the room ----------
const room = {
  back(c, g, summer) {
    const p = PLACE.room(g), k = g.pick(0.46, 1);
    outside(c, 0, 0, g.w, g.h, summer ? "noon" : "snow");
    if (summer) { glow(c, g.w * 0.93, g.top + 34 * k, 110 * k, "rgba(255,232,140,A)", 0.95); c.fillStyle = "#ffe07a"; oval(c, g.w * 0.93, g.top + 34 * k, 24 * k); }
    c.fillStyle = summer ? "#7fb765" : "#f2f5ff"; c.fillRect(0, p.y1 + 6 * k, g.w, g.h);
    // roof and walls, cut open
    const x = p.x0, X = p.x0 + p.W, b = g.pick(6, 13), over = g.pick(14, 34);
    c.beginPath(); c.moveTo(x - over, p.y0 - b); c.lineTo(x + p.W * 0.12, p.y0 - g.pick(13, 34)); c.lineTo(X - p.W * 0.12, p.y0 - g.pick(13, 34)); c.lineTo(X + over, p.y0 - b); c.lineTo(X + over, p.y0); c.lineTo(x - over, p.y0); c.closePath(); c.fillStyle = "#8a4b3c"; c.fill();
    c.strokeStyle = "rgba(60,20,20,.35)"; c.lineWidth = 1; for (let q = x - over + 8; q < X + over; q += g.pick(8, 16)) { c.beginPath(); c.moveTo(q, p.y0 - 1); c.lineTo(q + (p.cx ?? 0), p.y0 - g.pick(8, 20)); c.stroke(); }
    if (!summer) { c.fillStyle = "#fff"; for (let q = 0; q < 14; q++) oval(c, x + p.W * (0.12 + 0.76 * (q / 13)), p.y0 - g.pick(13, 34), p.W * 0.036, g.pick(3, 7)); }
    c.fillStyle = "#a8714c"; c.fillRect(x - b, p.y0, b, p.H); c.fillRect(X, p.y0, b, p.H); c.fillRect(x - b, p.y0 - b, p.W + 2 * b, b); c.fillStyle = "#7a4c33"; c.fillRect(x - over, p.y1, p.W + 2 * over, g.pick(7, 15));
    c.fillStyle = "#fdf1dc"; c.fillRect(x, p.y0, p.W, p.H); planks(c, x, p.y0, p.W, p.H, g.pick(15, 34), "#b78c62", "#fff");
    const a = p.at(2.9, 2.05), z = p.at(3.75, 1.25); windowPane(c, a.x, a.y, z.x - a.x, z.y - a.y, summer ? "noon" : "snow", k * 0.8);
    const beam = p.at(0.9, 1.98), e = p.at(2.5, 1.98); c.fillStyle = "#a8714c"; c.fillRect(beam.x, beam.y, e.x - beam.x, g.pick(4, 9));
    const mat = p.at(0.9, 0.05); weave(c, mat.x, mat.y, 2.7 * p.m, 0.05 * p.m + 1);
  },
  draw(c, s, g) {
    const p = PLACE.room(g), k = g.pick(0.46, 1), t = s._clock, summer = seasonOf(s) === "summer", K = ROOM[summer ? "summer" : "winter"], run = s._run, f = run?.f, lo = 5, hi = 45;
    backdrop(c, g, `room${summer}`, q => room.back(q, g, summer));
    if (f) drawField(c, f, p.x0, p.y0, p.W, p.H, lo, hi, 0.66); else { c.globalAlpha = 0.5; c.fillStyle = heat(K.start, lo, hi); c.fillRect(p.x0, p.y0, p.W, p.H); c.globalAlpha = 1; }
    if (f) drawDots(c, s, f, p.at, p.m * g.pick(1.1, 1), 0.012, g.pick(2, 3.5));
    if (!summer) for (let i = 0; i < 34; i++) { const u = (t * (0.05 + rnd(i) * 0.05) + rnd(i, 2)) % 1, x = rnd(i, 3) < 0.5 ? rnd(i, 4) * (p.x0 - 12 * k) : p.x0 + p.W + 12 * k + rnd(i, 4) * (g.w - p.x0 - p.W); c.fillStyle = "rgba(255,255,255,.9)"; oval(c, x + Math.sin(t + i) * 4, g.top + u * (p.y1 - g.top), g.pick(1.2, 2.6)); }
    // the stool, the three friends
    const q = run ? spots(run) : ROOM.spots.map(o => ({ ...o, t: K.start, ok: false })), seat = p.at(2.95, 0.42), fl = p.at(0, 0);
    box(c, seat.x - 26 * k, seat.y, 52 * k, 7 * k, 3, "#8a5a3c"); for (const e of [-18, 18]) line(c, [[seat.x + e * k, seat.y + 5 * k], [seat.x + e * 1.25 * k, fl.y]], "#8a5a3c", 5 * k);
    const mood = ok => (ok ? "happy" : summer ? "hot" : "cold");
    bear(c, seat.x, seat.y + 5 * k, p.m * 0.0052, { mood: run ? mood(q[1].ok) : mood(false), t, hat: !summer });
    const m = p.at(2.2, 0.03), o = p.at(1.8, 2.0);
    cat(c, m.x, m.y, p.m * 0.0062, q[0].ok, t); owl(c, o.x, o.y - 3 * k, p.m * 0.0058, q[2].ok, t);
    const where = [p.at(2.2, 0.55), p.at(3.55, 0.72), p.at(1.8, 2.44)], size = g.pick(10, 14.5);
    q.forEach((a, i) => tag(c, `${a.name} ${deg(a.t)}${a.ok ? " ✓" : ""}`, i === 1 ? Math.min(where[i].x, p.x0 + p.W - g.pick(34, 62)) : where[i].x, i === 1 ? p.at(0, g.pick(1.62, 1.72)).y : where[i].y, { size, edge: a.ok ? GOOD : EDGE, color: a.ok ? GOOD : INK }));
    // the device on its rail
    const d = p.at(0, s.device), dw = g.pick(22, 48), dh = 0.375 * p.m, lit = run && !run.over, free = canSet(s, "device") && !lit, hot = s._hover === "device" || s._drag?.kind === "device";
    line(c, [[p.x0 + 3 * k, p.at(0, 2.5).y], [p.x0 + 3 * k, p.at(0, 0.1).y]], "#59627e", g.pick(2, 5));
    const dy = clamp(d.y, p.y0 + dh / 2, p.y1 - dh / 2);
    if (lit) glow(c, p.x0 + dw / 2, dy, dh * 1.3, summer ? "rgba(120,190,255,A)" : "rgba(255,130,50,A)", 0.8);
    box(c, p.x0 + 2, dy - dh / 2, dw, dh, g.pick(3, 7), down(c, dy - dh / 2, dy + dh / 2, hot ? "#fff3d0" : "#f7f9ff", summer ? "#bcd3f2" : "#e9c3a4"), "#4c5468", 1.6);
    for (let i = 0; i < 4; i++) line(c, [[p.x0 + dw * 0.26, dy - dh * 0.3 + i * dh * 0.2], [p.x0 + dw * 0.86, dy - dh * 0.3 + i * dh * 0.2]], lit ? (summer ? "#2f6fed" : "#ef4a23") : "#8b96b2", g.pick(1.6, 3.4));
    if (free) for (const e of [-1, 1]) tip(c, p.x0 + dw / 2 + 1, dy + e * (dh / 2 + g.pick(9, 17)) + e * Math.sin(t * 4) * 1.5, (e * Math.PI) / 2, g.pick(9, 15), "#c4344e");
    const ty = clamp(dy, p.y0 + 10, p.y1 - 10); if (g.small) txt(c, `${num(s.device, 1)} m`, p.x0 - 8, ty, { size: 10.5, weight: 800, align: "right", color: INK, halo: "rgba(255,255,255,.9)" }); else tag(c, `cao ${num(s.device, 1)} m`, p.x0 - 18, ty, { size: 13.5, align: "right" });
    // below the floor: earlier tries, colour scale
    const gy = p.y1 + g.pick(14, 26), rows = s._log.rows;
    if (run) clockTag(c, s, g, g.pick(5, 20), gy + g.pick(1, 2));
    else if (g.small ? !rows.length : true) txt(c, summer ? "Ngoài trời 36 °C" : "Ngoài trời 5 °C", g.pick(8, 20), gy + 1, { size: g.pick(10.5, 14), weight: 700, color: INK });
    if (rows.length && (!run || !g.small)) (g.small ? rows.slice(-1) : rows).forEach((r, i) => fit(c, `Máy cao ${num(r.height, 1)} m: ${r.t.map((v, j) => `${ROOM.spots[j].name} ${num(v)}`).join(", ")} °C${r.ok ? ` sau ${duration(r.time)} ✓` : ""}`, g.pick(8, 232), g.small ? gy + 1 : gy + 2 + i * 17, g.pick(222, 400), { size: g.pick(9.5, 12.5), weight: 600, color: INK }));
    if (f) { const lx = g.pick(8, 20), ly = gy + g.pick(9, 20); c.fillStyle = "rgba(43,39,69,.82)"; rr(c, lx - 4, ly - 3, g.pick(150, 196), g.pick(19, 30), 5); c.fill(); legend(c, g, lx + g.pick(8, 10), ly, g.pick(126, 168), lo, hi, [5, 15, 25, 35, 45]); }
  },
  hit(s, g, q) { const p = PLACE.room(g), y = p.at(0, s.device).y; return q.x < p.x0 + g.pick(38, 74) && q.x > p.x0 - g.pick(30, 90) && Math.abs(q.y - y) < g.pick(26, 48) ? { kind: "device", off: q.y - y } : null; },
  move(s, g, d, q, api) {
    if (!canSet(s, "device") || (s._run && !s._run.over)) return;
    const p = PLACE.room(g), v = snap((p.y1 - (q.y - d.off)) / p.m, RANGE.device); d.was ??= s.device;
    if (v !== s.device) { s.device = v; changed(s); api.sync(); }
  },
  up(s, g, d, q, api) { if (locked(s)) return mustGuess(s); if (s._run && !s._run.over) return; if (d.was !== undefined && d.was !== s.device) tellParam(api, "device", s.device); else if (!d.moved && !s._result) note(s, "Kéo máy lên hoặc xuống dọc tường, rồi bấm nút bật máy."); },
};

// ---------- 5. across empty space ----------
function yard(c, g, night) {
  const p = PLACE.sun(g), k = g.pick(0.46, 1);
  outside(c, 0, 0, g.w, p.table + 4, night ? "night" : "noon");
  if (night) { c.fillStyle = "#fff3cf"; oval(c, p.sun.x, p.sun.y, p.sun.r * 0.8); glow(c, p.sun.x, p.sun.y, p.sun.r * 3, "rgba(255,240,200,A)", 0.4); c.fillStyle = "rgba(214,190,140,.4)"; oval(c, p.sun.x - 8 * k, p.sun.y - 6 * k, 6 * k); }
  const y = p.table - g.pick(20, 52); // a bamboo fence
  for (const q of [0, g.pick(10, 24)]) { c.fillStyle = night ? "#6d7a4b" : "#d9c26a"; c.fillRect(0, y + q, g.w, g.pick(3, 7)); }
  for (let x = 4; x < g.w; x += g.pick(17, 40)) { c.fillStyle = night ? "#7d8a55" : "#e6d27d"; c.fillRect(x, y - g.pick(7, 18), g.pick(5, 11), g.pick(32, 80)); c.fillStyle = "rgba(90,80,20,.35)"; c.fillRect(x, y + g.pick(5, 14), g.pick(5, 11), 1.5); }
  c.fillStyle = down(c, p.table, g.bottom, night ? "#6b4a4a" : "#c98a55", night ? "#3d2a38" : "#7e4d33"); c.fillRect(0, p.table, g.w, g.h - p.table); planks(c, 0, p.table, g.w, g.h - p.table, g.pick(18, 40), "#3a1f12", "#ffe0b0", false);
  c.fillStyle = night ? "#8a6458" : "#e9b57d"; c.fillRect(0, p.table, g.w, g.pick(4, 9));
}
function drawSun(c, g, p, t) {
  glow(c, p.sun.x, p.sun.y, p.sun.r * 3.4, "rgba(255,226,120,A)", 0.9);
  c.fillStyle = "#ffc53d"; for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12 + t * 0.12; c.beginPath(); c.moveTo(p.sun.x + p.sun.r * 1.5 * Math.cos(a), p.sun.y + p.sun.r * 1.5 * Math.sin(a)); c.lineTo(p.sun.x + p.sun.r * 1.05 * Math.cos(a - 0.16), p.sun.y + p.sun.r * 1.05 * Math.sin(a - 0.16)); c.lineTo(p.sun.x + p.sun.r * 1.05 * Math.cos(a + 0.16), p.sun.y + p.sun.r * 1.05 * Math.sin(a + 0.16)); c.fill(); }
  c.fillStyle = "#ffe07a"; oval(c, p.sun.x, p.sun.y, p.sun.r);
}
function shadeAt(p, s) { const d = s._drag?.kind === "shade" ? s._drag : null, q = s._open; return { x: mix(p.shade.x, p.away.x, q) + (d?.dx ?? 0), y: mix(p.shade.y, p.away.y, q) + (d?.dy ?? 0), rx: p.shade.rx * mix(1, 0.42, q), a: mix(0, 0.5, q) }; }
function drawShade(c, s, g, p) {
  const u = shadeAt(p, s), ry = u.rx * 0.34, hot = s._hover === "shade" || s._drag?.kind === "shade";
  c.save(); c.translate(u.x, u.y); c.rotate(u.a);
  line(c, [[0, 0], [0, g.pick(34, 82) * mix(1, 0.6, s._open)]], "#8a5a3c", g.pick(3, 7));
  const n = 8; for (let i = 0; i < n; i++) { const a = Math.PI + (i * Math.PI) / n, b = Math.PI + ((i + 1) * Math.PI) / n; c.beginPath(); c.moveTo(0, -ry); c.quadraticCurveTo(u.rx * 0.62 * Math.cos(a), -ry * 0.98, u.rx * Math.cos(a), 0); c.quadraticCurveTo((u.rx * (Math.cos(a) + Math.cos(b))) / 2, -ry * 0.2, u.rx * Math.cos(b), 0); c.quadraticCurveTo(u.rx * 0.62 * Math.cos(b), -ry * 0.98, 0, -ry); c.fillStyle = i % 2 ? "#fff3dc" : hot ? "#f06a7e" : "#e2546a"; c.fill(); }
  c.strokeStyle = "rgba(110,20,45,.5)"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-u.rx, 0); c.quadraticCurveTo(-u.rx * 0.62, -ry * 0.98, 0, -ry); c.quadraticCurveTo(u.rx * 0.62, -ry * 0.98, u.rx, 0); c.stroke();
  c.fillStyle = AMBER; oval(c, 0, -ry - 2, g.pick(3, 6)); c.restore();
  return u;
}
/** Sunlight on its way to a thing; the parasol stops it. */
function sunbeam(c, g, p, to, open, t) {
  const k = g.pick(0.46, 1), a = Math.atan2(to.y - p.sun.y, to.x - p.sun.x), from = { x: p.sun.x + p.sun.r * 1.55 * Math.cos(a), y: p.sun.y + p.sun.r * 1.55 * Math.sin(a) }, q = open ? 1 : clamp((p.shade.y - g.pick(4, 10) - from.y) / (to.y - from.y), 0.02, 1);
  for (const e of open ? [-1, 1] : [0]) wave(c, from.x + e * 4 * k, from.y - e * 4 * k, mix(from.x, to.x, q) + e * 9 * k, mix(from.y, to.y, q) - e * 5 * k, { amp: 5 * k, len: 22 * k, lw: g.pick(1.5, 2.8), color: "#e8641c", phase: t * 9 });
}
const shadeCue = (c, s, g, p) => { const x = p.shade.x + p.shade.rx * 0.72, y = p.shade.y - g.pick(20, 52), q = Math.sin(s._clock * 4) * 4; line(c, [[x + q, y], [x + g.pick(20, 52) + q, y - g.pick(5, 14)]], "#c4344e", g.pick(3, 6)); tip(c, x + g.pick(30, 72) + q, y - g.pick(7.5, 19), -0.26, g.pick(11, 20), "#c4344e"); };
const bells = {
  draw(c, s, g) {
    const p = PLACE.sun(g), k = g.pick(0.46, 1), t = s._clock, run = s._run, lit = run && !run.over, share = [1, (run ? run.share[1] * 100 : s.air) / 100], open = s._open > 0.5;
    backdrop(c, g, "noon", q => yard(q, g, false));
    drawSun(c, g, p, t);
    bear(c, p.bear.x, p.bear.y, p.bear.k, { t, hat: false, shades: open, mood: s._result?.met ? "happy" : "calm" });
    const { bw, bh, table } = p, yc = table - bh * 0.46;
    // hose and pump
    c.strokeStyle = "#8d2438"; c.lineWidth = g.pick(3, 7); c.beginPath(); c.moveTo(p.bells[1] + bw * 0.3, table + g.pick(4, 9)); c.bezierCurveTo(p.bells[1] + bw * 0.8, table + g.pick(18, 44), p.pump.x - 50 * k, table + g.pick(18, 44), p.pump.x, table - 6 * k); c.stroke();
    const ph = p.pump.h, pw = g.pick(20, 42), stroke = s._drag?.kind === "pump" ? s._drag.q : Math.sin(Math.min(1, s._pump) * Math.PI), hy = table - ph - g.pick(30, 62) * (1 - stroke) - g.pick(4, 8), cue = !locked(s) && s.air > 0 && !lit;
    line(c, [[p.pump.x, hy], [p.pump.x, table - ph * 0.5]], "#c7cedd", g.pick(4, 8)); line(c, [[p.pump.x - pw * 0.9, hy], [p.pump.x + pw * 0.9, hy]], s._hover === "pump" || s._drag?.kind === "pump" ? "#ffd98f" : "#8a5a3c", g.pick(7, 14));
    box(c, p.pump.x - pw / 2, table - ph, pw, ph, 4, across(c, p.pump.x - pw / 2, p.pump.x + pw / 2, "#1f7a78", "#54b6ab", "#1b6662"), "#0f4a49", 1.4); box(c, p.pump.x - pw * 0.8, table - 6 * k, pw * 1.6, 8 * k, 3, "#0f4a49");
    if (cue) for (const e of [-1, 1]) tip(c, p.pump.x + pw * 0.9 + g.pick(9, 18), hy + e * g.pick(10, 20) + Math.sin(t * 4) * 2, (e * Math.PI) / 2, g.pick(9, 17), "#c4344e");
    p.bells.forEach((x, i) => {
      const T = run ? run.discs[i].T : YARD, dome = () => { c.beginPath(); c.moveTo(x - bw / 2, table); c.lineTo(x - bw / 2, table - bh * 0.55); c.bezierCurveTo(x - bw / 2, table - bh * 1.12, x + bw / 2, table - bh * 1.12, x + bw / 2, table - bh * 0.55); c.lineTo(x + bw / 2, table); c.closePath(); };
      dome(); c.fillStyle = share[i] ? `rgba(200,226,255,${0.16 + 0.2 * share[i]})` : "rgba(66,58,120,.42)"; c.fill();
      c.save(); dome(); c.clip();
      for (let a = 0; a < Math.round(46 * share[i]); a++) { const u = (t * (0.05 + 0.04 * rnd(a)) + rnd(a, 1)) % 1, v = rnd(a, 2); c.fillStyle = "rgba(47,95,190,.75)"; oval(c, x + (v - 0.5) * bw * 0.92 + Math.sin(t * 1.3 + a) * 4 * k, table - u * bh * 0.95, g.pick(1.3, 2.6)); }
      c.restore();
      line(c, [[x, table - 2], [x, yc + bh * 0.05]], "#8b96b2", g.pick(2, 4));
      c.save(); c.translate(x - bw * 0.1, yc); c.rotate(-0.62); c.fillStyle = "#16122a"; oval(c, 0, 0, bw * 0.29, bw * 0.12); c.fillStyle = "#332d4c"; oval(c, 0, -bw * 0.02, bw * 0.28, bw * 0.1); c.restore();
      // a thermometer whose column is the model's temperature
      const tx = x + bw * 0.33, th = bh * 0.46, ty = table - bh * 0.12, lev = clamp(T / 80, 0.02, 1) * th;
      box(c, tx - 4 * k, ty - th, 8 * k, th, 4 * k, "rgba(255,255,255,.9)", "#8b96b2", 1); c.fillStyle = "#df3b2a"; c.fillRect(tx - 2 * k, ty - lev, 4 * k, lev); oval(c, tx, ty + 3 * k, 7 * k);
      if (open && share[i]) for (let a = 0; a < 2; a++) { const u = (t * 0.7 + a * 0.5) % 1; c.globalAlpha = Math.sin(u * Math.PI) * clamp((T - YARD) / 14, 0, 1); modeIcon(c, "conv", x - bw * 0.2 + a * bw * 0.24, yc - bh * 0.18 - u * bh * 0.12, g.pick(6, 13), "#7a3fc0"); c.globalAlpha = 1; }
      dome(); c.strokeStyle = "rgba(255,255,255,.95)"; c.lineWidth = g.pick(2, 4.5); c.stroke(); c.strokeStyle = "rgba(90,110,170,.5)"; c.lineWidth = 1; c.stroke();
      line(c, [[x - bw * 0.36, table - bh * 0.2], [x - bw * 0.36, table - bh * 0.58]], "rgba(255,255,255,.6)", g.pick(3, 7)); c.fillStyle = "#5b86d6"; oval(c, x, table - bh * 0.985, g.pick(4, 9));
      tag(c, deg(T), x, table + g.pick(12, 26), { size: g.pick(12.5, 20), color: T > 40 ? "#b5371f" : INK });
      const pct = share[i] * 100; fit(c, i === 0 ? "có không khí" : pct > 99 ? "chưa hút" : pct ? `còn ${num(pct)} % không khí` : "chân không", x, table + g.pick(29, 58), bw * 1.35, { size: g.pick(10, 14.5), weight: 700, color: "#fff6e4", align: "center" });
    });
    p.bells.forEach(x => sunbeam(c, g, p, { x: x - bw * 0.16, y: yc - bh * 0.05 }, open, t)); // on through glass and vacuum
    drawShade(c, s, g, p); if (!locked(s) && !run && !s.air) shadeCue(c, s, g, p);
    if (run) clockTag(c, s, g, g.small ? g.w * 0.42 : g.w - 20, g.small ? g.top + 11 : g.bottom - 20, g.small ? "center" : "right"); else if (!g.small) txt(c, "Không bao giờ nhìn thẳng vào Mặt Trời.", g.w - 20, g.bottom - 18, { size: 12.5, weight: 600, color: "#ffe9c4", align: "right" });
  },
  hit(s, g, q) {
    const p = PLACE.sun(g); if (s._run && !s._run.over) return null;
    if (Math.abs(q.x - p.pump.x) < g.pick(32, 60) && q.y > p.table - p.pump.h - g.pick(56, 96) && q.y < p.table + 10) return { kind: "pump", q: 0, armed: true };
    return hitShade(s, g, q);
  },
  move(s, g, d, q, api) {
    if (d.kind === "shade") { d.dx = q.x - d.x; d.dy = q.y - d.y; return; }
    if (locked(s)) return;
    d.q = clamp((q.y - d.y) / g.pick(30, 62) + (d.base ?? 0), 0, 1); if (d.q === 0) { d.y = q.y; d.base = 0; } else if (d.q === 1) { d.base = 1; d.y = q.y; }
    if (d.q > 0.85 && d.armed) { d.armed = false; d.did = true; pumpOnce(s, api); s._pump = 2; } if (d.q < 0.3) d.armed = true;
  },
  up(s, g, d, q, api) { if (d.kind === "shade") return dropShade(s, g, d, api); if (!d.moved) pumpOnce(s, api); else if (!d.did) { if (locked(s)) mustGuess(s); else if (s.air) note(s, "Ấn cần bơm xuống hết cỡ rồi kéo lên, làm vài lần."); } },
};
function hitShade(s, g, q) { if (!s.shade || s._run) return null; const p = PLACE.sun(g), ry = p.shade.rx * 0.34; return Math.abs(q.x - p.shade.x) < p.shade.rx * 0.95 && q.y > p.shade.y - ry - 14 && q.y < p.shade.y + g.pick(40, 70) ? { kind: "shade", dx: 0, dy: 0 } : null; }
function dropShade(s, g, d, api) { if (locked(s)) return mustGuess(s); if (Math.hypot(d.dx, d.dy) > g.pick(46, 110)) start(s, api); else if (d.moved) note(s, "Kéo chiếc ô ra xa hơn, cho nắng chiếu tới."); else note(s, "Giữ chiếc ô rồi kéo nó sang một bên."); }
const bags = {
  draw(c, s, g) {
    const p = PLACE.sun(g), k = g.pick(0.46, 1), t = s._clock, run = s._run, night = s.part === 3, lit = run && !run.over, open = s._open > 0.5;
    backdrop(c, g, night ? "night" : "noon", q => yard(q, g, night));
    if (!night) drawSun(c, g, p, t);
    bear(c, p.bear.x, p.bear.y, p.bear.k, { t, hat: night, shades: !night && open, mood: s._result?.met ? "happy" : night ? "cold" : "calm" });
    const { w, h } = p.bag, y = p.table - h * g.pick(0.36, 0.4), mat = p.bags[0] - w * 0.62;
    c.fillStyle = "#e8d08a"; c.beginPath(); c.moveTo(mat + 20 * k, y - h * 0.62); c.lineTo(g.w - 14 * k, y - h * 0.62); c.lineTo(g.w - 2, y + h * 0.5); c.lineTo(mat - 6 * k, y + h * 0.5); c.fill(); c.strokeStyle = "rgba(140,105,40,.5)"; c.lineWidth = 1; for (let q = 0; q < 8; q++) { const yy = y - h * 0.62 + (q * h * 1.34) / 8; c.beginPath(); c.moveTo(mat, yy); c.lineTo(g.w - 4, yy); c.stroke(); }
    Object.keys(SURFACES).forEach((id, i) => {
      const x = p.bags[i], S = SURFACES[id], T = run ? run.bags[i].T : night ? BAG.hot : YARD, hot = s._hover === `bag${i}`;
      c.fillStyle = "rgba(60,35,10,.3)"; oval(c, x + 4, y + h * 0.44, w * 0.52, h * 0.16);
      const fill = { black: down(c, y - h / 2, y + h / 2, "#3a3550", "#15111f"), white: down(c, y - h / 2, y + h / 2, "#ffffff", "#dfe3ec"), shiny: across(c, x - w / 2, x + w / 2, "#9aa6bd", "#ffffff", "#b4bfd2", "#ffffff", "#8d99b2") }[id];
      c.beginPath(); c.moveTo(x - w * 0.5, y - h * 0.34); c.quadraticCurveTo(x, y - h * 0.62, x + w * 0.5, y - h * 0.34); c.quadraticCurveTo(x + w * 0.56, y, x + w * 0.5, y + h * 0.4); c.quadraticCurveTo(x, y + h * 0.56, x - w * 0.5, y + h * 0.4); c.quadraticCurveTo(x - w * 0.56, y, x - w * 0.5, y - h * 0.34); c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = hot ? AMBER : "rgba(30,25,60,.6)"; c.lineWidth = hot ? 3 : 1.4; c.stroke();
      if (id === "black") for (let a = 0; a < 40; a++) { c.fillStyle = "rgba(255,255,255,.13)"; oval(c, x + (rnd(a) - 0.5) * w * 0.9, y + (rnd(a, 1) - 0.45) * h * 0.76, 1.3 * k + 0.4); }
      if (id === "shiny") { c.strokeStyle = "rgba(90,105,140,.45)"; c.lineWidth = 1; for (let a = 1; a < 5; a++) { c.beginPath(); c.moveTo(x - w * 0.5 + (a * w) / 5, y - h * 0.44); c.lineTo(x - w * 0.46 + (a * w) / 5, y + h * 0.44); c.stroke(); } }
      box(c, x + w * 0.38, y - h * 0.62, 15 * k, 20 * k, 3, "#c4344e");
      tag(c, deg(T), x, y + h * 0.04, { size: g.pick(13, 23), color: T > 35 ? "#b5371f" : INK });
      fit(c, S.name, x, p.table + g.pick(15, 27), w, { size: g.pick(11.5, 18), weight: 800, color: "#fff6e4", align: "center" });
      if (run) { fit(c, night ? `${g.small ? "" : "độ "}phát xạ ${num(100 * S.eps)} %` : `hấp thụ ${num(100 * S.a)} %${g.small ? "" : " nắng"}`, x, p.table + g.pick(28, 52), w * 1.15, { size: g.pick(10, 14), weight: 600, color: "#ffe9c4", align: "center" }); }
      if (!night && open) {
        const to = { x: x - w * 0.08, y: y - h * 0.5 };
        sunbeam(c, g, p, to, true, t);
        const back = 1 - S.a, L = g.pick(46, 120); wave(c, to.x + 8 * k, to.y - 2, to.x + 8 * k + L * 0.62, to.y - L, { amp: 6 * k * back, len: 24 * k, lw: Math.max(0.6, g.pick(1.8, 3.6) * back), color: "#b8480f", phase: t * 9 });
      }
      if (!night && !open) sunbeam(c, g, p, { x: x - w * 0.08, y: y - h * 0.5 }, false, t);
      if (night && run) { const q = (S.eps * ((T + 273) ** 4 - 288 ** 4)) / (343 ** 4 - 288 ** 4), n = 3; for (let a = 0; a < n; a++) { const xx = x + (a - 1) * w * 0.28; wave(c, xx, y - h * 0.56, xx + (a - 1) * 6 * k, y - h * 0.56 - g.pick(22, 56) - g.pick(26, 74) * q, { amp: 1 + 7 * k * q, len: 20 * k, lw: 0.7 + g.pick(1.6, 3.6) * q, color: AMBER, phase: t * 7 }); } }
    });
    if (!night) { drawShade(c, s, g, p); if (!locked(s) && !run) shadeCue(c, s, g, p); }
    if (run) clockTag(c, s, g, g.small ? g.w * 0.42 : 20, g.small ? g.top + 11 : g.bottom - 18, g.small ? "center" : "left"); else if (night && !g.small) txt(c, "Ngoài sân 15 °C", 20, g.bottom - 20, { size: 13, weight: 600, color: "#ffe9c4" });
  },
  hit(s, g, q) { return s.part === 2 ? hitShade(s, g, q) : null; },
  move: bells.move,
  up: bells.up,
};

// ---------- 6. blanket and flask ----------
function parlour(c, g, table) {
  const k = g.pick(0.46, 1);
  wall(c, g, "#8a4a6b", "#4a2850"); weave(c, 0, table - g.pick(74, 190), g.w, g.pick(11, 24), "#6b2f55", "#ffd27a", "#d9667f");
  windowPane(c, g.w * 0.5 - g.pick(34, 80), g.top + g.pick(8, 20), g.pick(68, 160), g.pick(40, 96), "dawn", k);
  c.fillStyle = down(c, table, g.bottom, "#c98d5c", "#6e4330"); c.fillRect(0, table, g.w, g.h - table); planks(c, 0, table, g.w, g.h - table, g.pick(20, 44), "#3a1f12", "#ffe0b0", false); c.fillStyle = "#e8bb88"; c.fillRect(0, table, g.w, g.pick(4, 9));
}
const wool = (c, x, y, w, h, r) => { box(c, x, y, w, h, r, "#d9667f", "#8d2438", 1.4); c.save(); rr(c, x, y, w, h, r); c.clip(); weave(c, x, y + h * 0.3, w, h * 0.3, "#fbe6c4", "#d9667f", "#2f7f86"); c.strokeStyle = "rgba(110,20,50,.3)"; c.lineWidth = 1; for (let q = x + 4; q < x + w; q += 6) { c.beginPath(); c.moveTo(q, y); c.lineTo(q, y + h); c.stroke(); } c.restore(); };
const blocks = {
  draw(c, s, g) {
    const p = PLACE.blocks(g), k = g.pick(0.46, 1), t = s._clock, run = s._run, d = s._drag?.kind === "rug" ? s._drag : null;
    backdrop(c, g, "blocks", q => parlour(q, g, p.table));
    bear(c, p.bear.x, p.bear.y, p.bear.k, { t, sweater: true, mood: s._result?.met ? "happy" : "calm" });
    backdrop(c, g, "blocks front", q => { q.beginPath(); q.rect(0, p.table, g.w, g.h); q.clip(); parlour(q, g, p.table); });
    p.xs.forEach((x, i) => {
      const b = run?.blocks[i], left = b ? b.mass / ICE.mass : 1, z = p.side * Math.cbrt(left), y = p.table - g.pick(2, 5), W = b?.wrapped ?? false;
      c.fillStyle = "#f3f6ff"; oval(c, x, y, p.side * 0.82, p.side * 0.13); c.strokeStyle = "#35549b"; c.lineWidth = 1.6; c.stroke();
      if (left < 1) { c.fillStyle = "rgba(120,180,235,.65)"; oval(c, x, y - 1, p.side * (0.4 + 0.36 * (1 - left)), p.side * 0.085); }
      if (left > 0) { box(c, x - z / 2, y - z, z, z, z * 0.16, down(c, y - z, y, "#f5fbff", "#a9d2f4"), "#7fb2e6", g.pick(1.4, 2.6)); line(c, [[x - z * 0.28, y - z * 0.3], [x - z * 0.1, y - z * 0.72]], "#fff", g.pick(3, 7)); line(c, [[x + z * 0.08, y - z * 0.24], [x + z * 0.24, y - z * 0.5]], "rgba(255,255,255,.7)", g.pick(2, 5)); }
      if (W) { // the blanket is cut open at the front so that the ice stays in sight
        const B = p.side * 0.17, o = p.side * 0.56; c.save(); c.beginPath(); c.rect(x - o - B, y - p.side * 1.06 - B, 2 * (o + B), p.side * 1.1 + B); c.roundRect(x - o, y - p.side * 1.06, 2 * o, p.side * 1.2, 5); c.clip("evenodd"); wool(c, x - o - B, y - p.side * 1.06 - B, 2 * (o + B), p.side * 1.1 + B, p.side * 0.2); c.restore();
        c.strokeStyle = "#8d2438"; c.lineWidth = 1.4; rr(c, x - o, y - p.side * 1.06, 2 * o, p.side * 1.06, 5); c.stroke();
      }
      if (run) {
        const q = W ? 0.13 : 1, L = g.pick(26, 64), n = 3;
        if (left > 0) for (const e of [-1, 1]) for (let a = 0; a < n; a++) { const f = Math.sin(t * 3 + a) * 2, ax = x + e * (p.side * (W ? 0.78 : 0.56)), ay = y - p.side * (0.2 + 0.32 * a), lw = Math.max(1, g.pick(6, 13) * q); if (ax + e * L < 2 || ax + e * L > g.w - 2) continue; line(c, [[ax + e * (L + f), ay], [ax + e * (lw * 1.6 + 4), ay]], EMBER, lw); tip(c, ax + e * 3, ay, e > 0 ? Math.PI : 0, lw * 1.7 + 4, EMBER); }
        tag(c, left > 0 ? `còn ${num(left * 100)} %` : "tan hết rồi", x, p.table + g.pick(13, 30), { size: g.pick(12, 19), color: "#24409a" });
      } else tag(c, "50 g đá, 0 °C", x, p.table + g.pick(13, 30), { size: g.pick(11, 16), color: "#24409a" });
      if (run) fit(c, W ? "quấn chăn len" : "để trần", x, p.table + g.pick(30, 62), p.side * 1.6, { size: g.pick(10.5, 15), weight: 700, color: "#fff6e4", align: "center" });
      if (!run && !locked(s)) { c.setLineDash([6, 5]); c.strokeStyle = d ? AMBER : "rgba(255,226,160,.65)"; c.lineWidth = d ? 3 : 1.6; rr(c, x - p.side * 0.72, y - p.side * 1.2, p.side * 1.44, p.side * 1.24, 12); c.stroke(); c.setLineDash([]); }
    });
    tag(c, "phòng 25 °C", p.bear.x + g.pick(0, 0), g.top + g.pick(11, 24), { size: g.pick(10.5, 15), bg: "rgba(43,39,69,.85)", color: "#fff6e4", edge: "rgba(255,255,255,.3)" });
    if (!run) { const x = d ? d.nx : p.rug.x, y = d ? d.ny : p.rug.y, u = d || locked(s) ? 0 : Math.sin(t * 4) * 2; for (const e of [2, 1, 0]) wool(c, x - p.rug.w / 2, y - p.rug.h / 2 + e * p.rug.h * 0.16 + u, p.rug.w, p.rug.h * 0.62, 6); if (!d) fit(c, "chăn len", x, y + p.rug.h * 0.12 + u, p.rug.w * 0.8, { size: g.pick(11, 16), weight: 800, color: "#fff6e4", halo: "#8c1f42", align: "center" }); }
    else clockTag(c, s, g, g.w / 2 - g.pick(66, 100), g.bottom - g.pick(10, 24));
  },
  hit(s, g, q) { if (s._run) return null; const { rug } = PLACE.blocks(g); return Math.abs(q.x - rug.x) < rug.w * 0.6 && Math.abs(q.y - rug.y) < rug.h * 0.75 ? { kind: "rug", nx: rug.x, ny: rug.y } : null; },
  move(s, g, d, q) { const { rug } = PLACE.blocks(g); d.nx = rug.x + q.x - d.x; d.ny = rug.y + q.y - d.y; },
  up(s, g, d, q, api) { const p = PLACE.blocks(g), i = p.xs.findIndex(x => Math.abs(d.nx - x) < p.side * 0.95 && d.ny < p.table + p.side * 0.35); if (locked(s)) return mustGuess(s); if (i >= 0) wrapBlock(s, api, i); else note(s, "Kéo chăn tới phủ lên một trong hai cục đá."); },
};
const cellOf = (g, p, i) => { const gap = g.pick(4, 12), w = (g.w - g.pick(10, 36) - gap * 3) / 4; return { x: g.pick(5, 18) + i * (w + gap), y: g.bottom - p.tray - g.pick(1, 3), w, h: p.tray }; };
function pieceArt(c, key, x, y, z) {
  if (key === "stopper") { box(c, x - z * 0.42, y - z * 0.42, z * 0.84, z * 0.86, [z * 0.1, z * 0.1, z * 0.24, z * 0.24], down(c, y - z / 2, y + z / 2, "#e0ae72", "#a8743f"), "#6e4426", 1.2); for (let i = 0; i < 7; i++) { c.fillStyle = "rgba(90,50,20,.45)"; oval(c, x + (rnd(i) - 0.5) * z * 0.6, y + (rnd(i, 1) - 0.5) * z * 0.6, z * 0.035); } }
  else if (key === "shell") { c.strokeStyle = "#2f7f86"; c.lineWidth = z * 0.13; c.beginPath(); c.moveTo(x - z * 0.36, y - z * 0.46); c.lineTo(x - z * 0.36, y + z * 0.22); c.quadraticCurveTo(x - z * 0.34, y + z * 0.44, x, y + z * 0.44); c.quadraticCurveTo(x + z * 0.34, y + z * 0.44, x + z * 0.36, y + z * 0.22); c.lineTo(x + z * 0.36, y - z * 0.46); c.stroke(); }
  else if (key === "vacuum") { box(c, x - z * 0.16, y - z * 0.14, z * 0.32, z * 0.58, 2, "#54b6ab", "#0f4a49", 1.2); line(c, [[x, y - z * 0.14], [x, y - z * 0.42]], "#8b96b2", z * 0.07); line(c, [[x - z * 0.24, y - z * 0.42], [x + z * 0.24, y - z * 0.42]], "#8a5a3c", z * 0.13); }
  else { c.save(); c.translate(x, y); c.rotate(-0.25); box(c, -z * 0.42, -z * 0.3, z * 0.84, z * 0.6, 2, across(c, -z * 0.4, z * 0.4, "#9aa6bd", "#fff", "#b4bfd2", "#fff", "#8d99b2"), "#66718c", 1.2); c.restore(); }
}
const flask = {
  draw(c, s, g) {
    const p = PLACE.flask(g), k = g.pick(0.46, 1), t = s._clock, run = s._run, off = locked(s), ice = s.filling === "ice", T = run ? run.T : ice ? 0 : FLASK.tea, parts = run ? run.parts : s, flows = off ? null : run && !run.over ? run.flows : flaskFlows(parts, run ? run.T : T), { cx, y1, H, W, gap } = p, y0 = y1 - H, d = s._drag?.kind === "piece" ? s._drag : null;
    backdrop(c, g, "flask", q => parlour(q, g, p.table));
    bear(c, p.bear.x, p.bear.y, p.bear.k, { t, mood: s._result?.met ? "happy" : "calm" });
    backdrop(c, g, "flask front", q => { q.beginPath(); q.rect(0, p.table, g.w, g.h); q.clip(); parlour(q, g, p.table); });
    const cup = (x0, w, h, r) => { c.beginPath(); c.moveTo(x0, y1 - h); c.lineTo(x0, y1 - r); c.quadraticCurveTo(x0, y1, x0 + r, y1); c.lineTo(x0 + w - r, y1); c.quadraticCurveTo(x0 + w, y1, x0 + w, y1 - r); c.lineTo(x0 + w, y1 - h); };
    if (d && !parts[d.key]) { c.setLineDash([6, 5]); c.strokeStyle = AMBER; c.lineWidth = 3; rr(c, cx - W / 2 - gap * 2.2, y0 - 40 * k, W + gap * 4.4, H + 48 * k, 14); c.stroke(); c.setLineDash([]); }
    c.fillStyle = "rgba(30,10,30,.3)"; oval(c, cx, y1 + 5 * k, W * 0.8, 9 * k);
    if (parts.shell) { // outer wall and the gap
      c.save(); c.translate(0, gap * 0.35); cup(cx - W / 2 - gap - 5 * k, W + 2 * gap + 10 * k, H + gap * 0.35, 30 * k); c.closePath(); c.fillStyle = parts.vacuum ? "#3a3266" : "#dcecff"; c.fill(); c.strokeStyle = "#2f7f86"; c.lineWidth = g.pick(4, 9); c.stroke(); c.restore();
      if (!parts.vacuum) for (let i = 0; i < 44; i++) { const e = i % 2 ? 1 : -1, u = (t * 0.06 * (i % 4 < 2 ? 1 : -1) + rnd(i) + 1) % 1; c.fillStyle = "rgba(47,95,190,.8)"; oval(c, cx + e * (W / 2 + gap * (0.25 + 0.55 * rnd(i, 2))), y1 - 8 * k - u * (H - 18 * k), g.pick(1.2, 2.4)); }
    }
    cup(cx - W / 2, W, H, 24 * k); c.closePath(); c.fillStyle = "rgba(245,250,255,.94)"; c.fill();
    const level = H * 0.86; c.save(); cup(cx - W / 2, W, H, 24 * k); c.clip();
    if (ice) { c.fillStyle = "#cfe6fb"; const q = run ? run.ice / FLASK.ice : 1; c.fillRect(cx - W / 2, y1 - level, W, level); for (let i = 0; i < Math.ceil(9 * q); i++) { const z = g.pick(17, 38) * (0.7 + 0.3 * q); c.save(); c.translate(cx + ((i % 3) - 1) * W * 0.3, y1 - z * 0.7 - Math.floor(i / 3) * z * 1.05 - (1 - q) * level * 0.4); c.rotate(rnd(i) - 0.5); box(c, -z / 2, -z / 2, z, z, 4, "#f7fcff", "#7fb2e6", 1.4); c.restore(); } }
    else { c.fillStyle = down(c, y1 - level, y1, blend("#c9803c", "#f08a2c", (T - 20) / 70), blend("#8a4f22", "#c4501e", (T - 20) / 70)); c.fillRect(cx - W / 2, y1 - level, W, level); c.fillStyle = "rgba(255,226,160,.6)"; c.fillRect(cx - W / 2, y1 - level, W, g.pick(2, 4)); }
    c.restore();
    cup(cx - W / 2, W, H, 24 * k); c.strokeStyle = parts.silver ? "#f4f7ff" : "rgba(255,255,255,.95)"; c.lineWidth = g.pick(3, 6); c.stroke();
    if (parts.silver) { c.save(); cup(cx - W / 2 - 3 * k, W + 6 * k, H, 26 * k); c.strokeStyle = across(c, cx - W / 2 - 6, cx + W / 2 + 6, "#8d99b2", "#fff", "#9aa6bd", "#fff", "#8d99b2"); c.lineWidth = g.pick(3, 6); c.stroke(); c.restore(); }
    if (parts.shell) { c.fillStyle = "#2f7f86"; for (const e of [-1, 1]) box(c, e > 0 ? cx + W / 2 - 1 : cx - W / 2 - gap - 8 * k, y0 - 4 * k, gap + 9 * k, 8 * k, 3, "#2f7f86"); }
    if (parts.stopper) { const z = W * 0.98; box(c, cx - z / 2, y0 - 26 * k, z, 48 * k, [5, 5, 9 * k, 9 * k], down(c, y0 - 26 * k, y0 + 22 * k, "#e0ae72", "#a8743f"), "#6e4426", 1.4); }
    txt(c, deg(T), cx, y1 - level * 0.45, { size: g.pick(17, 34), weight: 800, color: "#fff", align: "center", halo: ice ? "#24409a" : "#7a2f10" });
    // how the heat gets out (or in): three signs, thicker for more watts
    if (flows) {
      const out = flows.total >= 0, dir = out ? 1 : -1, w = v => (Math.abs(v) < 0.05 ? 0 : clamp(Math.sqrt(Math.abs(v)) * g.pick(1.1, 2), 0.7, g.pick(5, 9.5))), side = W / 2 + (parts.shell ? gap + 8 * k : 6 * k), L = g.pick(22, 58);
      const go = (x, y, e, lw, wavy) => { if (!lw) return; const a = [cx + e * (side + 3), y], b = [cx + e * (side + 3 + L), y], [p1, p2] = out ? [a, b] : [b, a]; if (wavy) wave(c, p1[0], p1[1], p2[0], p2[1], { amp: g.pick(3, 7), len: g.pick(11, 24), lw, color: "#ff8a3c", phase: t * 8 }); };
      const r = parts.stopper ? flows.rad : flows.rad * 0.85; for (const e of [-1, 1]) for (const q of [0.3, 0.62]) go(0, y1 - H * q, e, w(r / 2) * 0.8, true);
      if (!parts.stopper) for (let i = 0; i < 5; i++) { const f = (t * 0.35 + i / 5) % 1; c.fillStyle = `rgba(255,255,255,${(ice ? 0.12 : 0.42) * clamp((T - 15) / 60, 0.1, 1) * (1 - f)})`; oval(c, cx + (i - 2) * W * 0.16 + Math.sin(t * 2 + i) * 7 * k, y0 + 24 * k - f * 74 * k, (10 + 16 * f) * k, (9 + 14 * f) * k); }
      if (w(flows.conv) && !parts.stopper) { const e = dir; line(c, [[cx, y0 + (e > 0 ? 6 : -46) * k], [cx, y0 + (e > 0 ? -34 : -8) * k]], "#b79cff", w(flows.conv) * 0.8); tip(c, cx, y0 + (e > 0 ? -52 : 10) * k, (-e * Math.PI) / 2, w(flows.conv) * 2 + 4, "#b79cff"); }
    }
    const q = p.card, rowH = (q.h - g.pick(22, 44)) / 3; box(c, q.x, q.y, q.w, q.h, g.pick(8, 14), "rgba(43,39,69,.88)", "rgba(255,255,255,.25)", 1);
    fit(c, ice ? "Nhiệt đang đi vào" : "Nhiệt đang thoát ra", q.x + g.pick(8, 16), q.y + g.pick(12, 22), q.w - g.pick(14, 30), { size: g.pick(11, 16), weight: 800, color: "#ffe3a8" });
    [["cond", "Dẫn nhiệt", "#7fd3c4"], ["conv", parts.stopper ? "Đối lưu" : "Đối lưu, bay hơi", "#b79cff"], ["rad", "Bức xạ nhiệt", "#ff8a3c"]].forEach(([mode, name, col], i) => {
      const y = q.y + g.pick(24, 46) + i * rowH, v = flows ? Math.abs(flows[mode]) : 0, x = q.x + g.pick(24, 52), full = q.w - g.pick(29, 70); modeIcon(c, mode, q.x + g.pick(14, 28), y + rowH * 0.44, g.pick(8, 15), col, t);
      const bar = g.small ? full - 37 : full, val = g.small ? y + rowH * 0.5 + 3 : y + rowH * 0.24; // on a phone the number stands behind the bar
      fit(c, name, x, y + rowH * 0.24, g.small ? full : full * 0.68, { size: g.pick(10, 13.5), weight: 700, color: "#fff" }); txt(c, flows ? `${num(v, 1)} W` : "? W", q.x + q.w - g.pick(5, 16), val, { size: g.pick(10, 14.5), weight: 800, color: col, align: "right" });
      box(c, x, y + rowH * 0.5, bar, g.pick(6, 11), 3, "rgba(255,255,255,.16)"); if (v >= 0.05) box(c, x, y + rowH * 0.5, Math.max(2, bar * Math.min(1, v / 40)), g.pick(6, 11), 3, col);
    });
    // clock and target
    const o = p.clock, hours = (run ? run.t : 0) / 3600; c.fillStyle = "#8a5a3c"; oval(c, o.x, o.y, o.r * 1.12); c.fillStyle = PAPER; oval(c, o.x, o.y, o.r); c.fillStyle = "rgba(226,84,106,.3)"; c.beginPath(); c.moveTo(o.x, o.y); c.arc(o.x, o.y, o.r * 0.94, -Math.PI / 2, -Math.PI / 2 + (hours / 12) * TAU); c.fill();
    for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; line(c, [[o.x + o.r * 0.8 * Math.sin(a), o.y - o.r * 0.8 * Math.cos(a)], [o.x + o.r * 0.9 * Math.sin(a), o.y - o.r * 0.9 * Math.cos(a)]], INK, g.pick(1.2, 2.4)); }
    for (const [a, len, lw] of [[(hours / 12) * TAU, 0.5, 5], [hours * TAU, 0.74, 3]]) line(c, [[o.x, o.y], [o.x + o.r * len * Math.sin(a), o.y - o.r * len * Math.cos(a)]], INK, lw * g.pick(0.5, 1));
    fit(c, `${num(hours, 1)} giờ`, o.x, o.y + o.r * 1.12 + g.pick(10, 18), g.pick(88, 200), { size: g.pick(11, 17), weight: 800, color: "#fff6e4", align: "center" }); if (!ice) fit(c, `cần ≥ ${FLASK.want} °C sau 6 giờ`, o.x, o.y + o.r * 1.12 + g.pick(24, 40), g.pick(90, 220), { size: g.pick(10, 14), weight: 600, color: "#ffe3a8", align: "center" });
    // the tray
    PIECES.forEach((key, i) => {
      const b = cellOf(g, p, i), on = s[key], hot = s._hover === key, dragged = d?.key === key; box(c, b.x, b.y, b.w, b.h, g.pick(7, 12), on ? "#dff3e8" : hot ? "#fff" : PAPER, on ? GOOD : hot ? AMBER : EDGE, on || hot ? 2 : 1.2);
      if (!dragged && !on) pieceArt(c, key, b.x + b.w * 0.5, b.y + b.h * 0.36, g.pick(24, 50)); else if (on) txt(c, "✓ đã lắp", b.x + b.w / 2, b.y + b.h * 0.36, { size: g.pick(11, 16), weight: 800, color: GOOD, align: "center" });
      fit(c, NEEDS[key], b.x + b.w / 2, b.y + b.h * 0.82, b.w - 8, { size: g.pick(10.5, 15), weight: 700, color: INK, align: "center" });
    });
    if (d) pieceArt(c, d.key, d.nx, d.ny, g.pick(38, 74));
    if (run && !run.over) clockTag(c, s, g, p.card.x, p.table - g.pick(12, 20));
  },
  hit(s, g, q) { const p = PLACE.flask(g), i = PIECES.findIndex((_, j) => inside(cellOf(g, p, j), q)); return i >= 0 ? { kind: "piece", key: PIECES[i], nx: q.x, ny: q.y } : null; },
  move(s, g, d, q) { d.nx = q.x; d.ny = q.y - g.pick(14, 0); },
  up(s, g, d, q, api) { const p = PLACE.flask(g); if (!d.moved) return piece(s, api, d.key); if (Math.abs(q.x - p.cx) < p.W * 1.2 + p.gap && q.y < p.y1 + 14 && q.y > p.y1 - p.H - g.pick(40, 90)) piece(s, api, d.key, true); else if (s[d.key]) piece(s, api, d.key, false); else if (locked(s)) mustGuess(s); else if (!s._result) note(s, "Kéo món đồ thả lên cốc trà."); },
};
const SCENES = { spoons, touch, tube, room, bells, bags, blocks, flask };
const sceneFor = s => SCENES[sceneOf(s)];

// ---------- the panel ----------
const later = key => s => isDone(s) && canSet(s, key);
const idOptions = MATERIALS.map(m => ({ value: m.id, label: m.name[0].toUpperCase() + m.name.slice(1) }));
const FOOT = {
  spoons: ["Cẩn thận: súp và thìa kim loại nóng gây bỏng. Cán thìa tính như thanh dẹt 10 mm × 2 mm, có tỏa nhiệt ra không khí; bơ rơi khi tới 34 °C. Các hạt vẽ phóng to.", "Súp, thìa kim loại nóng gây bỏng. Cán coi như thanh dẹt 10 × 2 mm; hạt phóng to."],
  touch: ["Tay Gấu và hai tấm vẽ cắt ngang, phóng to: lớp da dày 12 mm, tấm dày 10 mm, chỗ chạm rộng 10 cm², chạm 5 giây. Lấy da tay 33 °C.", "Hình cắt ngang phóng to: da 12 mm, tấm 10 mm, chạm 5 giây."],
  tube: ["Dòng nước tính trên lưới ô 3 mm, bỏ qua nhiệt truyền trong thủy tinh; ống vẽ rộng hơn thật, mũi tên trôi chậm hơn đồng hồ.", "Lửa, nước sôi: làm cùng thầy cô. Dòng nước tính gần đúng, ống vẽ to hơn thật."],
  room: ["Mô hình phẳng của không khí, máy 1.500 W không có quạt, bỏ qua bức xạ; phòng thật chênh lệch ít hơn. Mũi tên trôi chậm hơn đồng hồ.", "Máy 1.500 W không quạt, bỏ qua bức xạ; phòng thật lệch ít hơn."],
  bells: ["Nắng 800 W/m², không khí ngoài 15 °C. Đĩa đen hấp thụ 95 %; coi kính cho nắng đi qua hết. Kích thước và khoảng cách không theo tỉ lệ.", "Không nhìn thẳng vào Mặt Trời. Nắng 800 W/m²; hình không theo tỉ lệ."],
  bags: ["Túi nước dày 2 cm, chỉ tính mặt trên; trời lặng gió, 15 °C. Tỉ lệ hấp thụ, phát xạ là số thường gặp. Không theo tỉ lệ.", "Túi nước dày 2 cm, 15 °C, lặng gió; số liệu thường gặp."],
  blocks: ["Mỗi cục đá 50 g, chăn len dày 2 cm; coi hơi ẩm, đĩa và không khí đều như nhau cho cả hai cục. Không theo tỉ lệ.", "Đá 50 g, chăn dày 2 cm; số liệu gần đúng, không theo tỉ lệ."],
  flask: ["Cẩn thận trà nóng gây bỏng. Nửa lít trà 90 °C, phòng 20 °C, khe rộng 8 mm. Số oát tính gần đúng; khe vẽ rộng hơn thật.", "Trà nóng gây bỏng. 0,5 lít, phòng 20 °C, khe 8 mm; số oát gần đúng."],
};
/** Text equivalents of what the picture shows, for the panel. */
function temperatures(s) {
  const run = s._run, kind = sceneOf(s);
  if (locked(s)) return "?";
  if (kind === "spoons") return partKey(s) === "1.2" ? soaked(SPOONS_HELD).map((o, i) => `${material(o.id).name} ${isDone(s) || s._offered?.i === i ? deg(o.end) : "?"}`).join(" · ") : run ? run.ids.map((id, i) => `${material(id).name} ${deg(handleTemperature(run.lines[i], run.bead))}`).join(" · ") : "chưa nhúng";
  if (kind === "touch") return plateIds(s).map((id, i) => `${material(id).name}: da ${s._seen?.skin[i] ? deg(s._seen.skin[i].skin) : "?"}, nhiệt kế ${s._seen?.read[i] !== undefined ? deg(s._seen.read[i], 1) : "?"}`).join(" · ");
  if (kind === "tube") return run ? [["trên", 11.2], ["giữa", 6], ["dưới", 0.7]].map(([n, y]) => `${n} ${deg(tubeTemperature(run, y + (run.at === "bottom" ? 2 : 0)))}`).join(" · ") : `nước ${deg(TUBE.start)}`;
  if (kind === "room") return run ? spots(run).map(q => `${q.name} ${deg(q.t)}`).join(" · ") : `cả phòng ${deg(ROOM[seasonOf(s)].start)}`;
  if (kind === "bells") return (run ? run.discs.map(d => d.T) : [YARD, YARD]).map((v, i) => `${i ? "đĩa bên phải" : "đĩa có không khí"} ${deg(v)}`).join(" · ");
  if (kind === "bags") return Object.keys(SURFACES).map((id, i) => `${SURFACES[id].name} ${deg(run ? run.bags[i].T : s.part === 3 ? BAG.hot : YARD)}`).join(" · ");
  if (kind === "blocks") return run ? run.blocks.map(b => `${b.wrapped ? "quấn chăn" : "để trần"} còn ${num((b.mass / ICE.mass) * 100)} %`).join(" · ") : "hai cục đá 0 °C";
  return run ? `${s.filling === "ice" ? `đá còn ${num((run.ice / FLASK.ice) * 100)} %, ` : "trà "}${deg(run.T)}` : s.filling === "ice" ? "đá 0 °C" : "trà 90 °C";
}
const START = { "1.1": "Nhúng cả ba chiếc thìa", 3.1: "Châm lửa", 3.2: "Châm lửa", 4.1: "Bật máy sưởi", 4.2: "Bật máy lạnh", 5.1: "Mở ô cho nắng chiếu", 5.2: "Mở ô cho nắng chiếu", 5.3: "Chờ 2 giờ", 6.2: "Chờ 6 giờ" };
const button = (label, visible, action, primary) => ({ type: "button", label, primary, visible, action });
const idle = s => !s._run || s._run.over;

function promptBox(node) {
  const p = document.createElement("p"); p.className = "hint"; p.setAttribute("aria-live", "polite"); p.style.margin = "0"; node.append(p);
  return () => { if (sim) { wake(sim.state); p.textContent = says(sim.state); } };
}
function guessBox(node, api) {
  const list = LETTERS.map(letter => { const b = document.createElement("button"); b.type = "button"; b.addEventListener("click", () => { guess(api.state, api, letter); api.sync(); }); node.append(b); return b; });
  return () => { const s = api.state, on = locked(s); list.forEach((b, i) => { b.hidden = !on; if (on) b.textContent = `Em đoán: ${ASK[partKey(s)].options[i]}`; }); node.hidden = !on; };
}
function partBox(node, api) {
  node.style.flexDirection = "row"; node.setAttribute("role", "group"); node.setAttribute("aria-label", "Phần của việc này");
  const list = [1, 2, 3].map(n => { const b = document.createElement("button"); b.type = "button"; b.style.flex = "1"; b.style.padding = "6px 4px"; b.addEventListener("click", () => { const s = api.state; goTo(s, s.job, n); api.sync(); tellParam(api, "part", s.part); }); node.append(b); return b; });
  return () => { const s = api.state, j = jobOf(s.job); list.forEach((b, i) => { b.hidden = i >= j.parts; b.textContent = `Phần ${i + 1}${isDone(s, `${j.n}.${i + 1}`) ? " ✓" : ""}`; b.setAttribute("aria-pressed", String(s.part === i + 1)); b.style.borderColor = s.part === i + 1 ? "var(--accent)" : ""; }); };
}
const onChange = s => { wake(s); changed(s); };

let sim = null;
sim = mount({
  slug: "truyen-nhiet",
  version: "1.0.0",
  title: "Dẫn nhiệt, đối lưu và bức xạ nhiệt",
  hint: "Một ngày đông ở nhà Gấu trên núi. Đoán trước, rồi tự tay làm để biết nhiệt đi theo đường nào và cách giúp nó đi hay chặn nó lại.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    const run = s._run, ease = (key, to, rate) => { s[key] += (to - s[key]) * (1 - Math.exp(-rate * dt)); };
    if (run) {
      const soon = run.kind === "room" || run.kind === "tube";
      if (advance(run, dt * run.speed)) finished(s, api);
      if (soon && !run.over) drift(s, run.f, run.kind === "room" ? 90 : 46, run.kind === "room" ? 4 : 2.2, dt);
    }
    if (s._press) { s._press.t += dt; lineStep(s._press.line, dt); if (s._press.t >= PAW.hold) touched(s, api); }
    if (s._probe && (s._probe.t += dt) > 1.7) measured(s, api);
    if (s._offered) s._offered.t += dt;
    if (s._drag?.kind !== "bar") ease("_dip", s._dipTo, 9);
    s._offs = Object.fromEntries(Object.entries(s._offs).map(([i, o]) => (s._drag?.kind === "spoon" && String(s._drag.i) === i ? [i, o] : [i, { x: o.x * Math.exp(-9 * dt), y: o.y * Math.exp(-9 * dt) }])));
    ease("_open", s.shade ? 0 : 1, 6);
    if (s._pump > 0 && s._pump <= 1) s._pump = Math.max(0, s._pump - dt * 1.8); else if (s._pump > 1 && !s._drag) s._pump = 0;
    s._nudge = Math.max(0, s._nudge - dt * 1.5);
    s._party = Math.max(0, s._party - dt);
  },
  controls: [
    { type: "select", key: "job", label: "Việc đang làm", options: JOBS.map(j => ({ value: j.id, label: `${j.n}. ${j.title}` })), onChange: s => { wake(s); goTo(s, s.job, 1); } },
    { type: "custom", render: partBox },
    { type: "custom", render: promptBox },
    { type: "custom", render: guessBox },
    ...Object.entries(START).map(([key, label]) => button(label, s => partKey(s) === key && !locked(s) && idle(s) && !(key === "1.1" && s._run), (s, api) => start(s, api), true)),
    ...SPOONS_HELD.map((id, i) => button(`Đưa Gấu chiếc thìa ${material(id).name}`, s => partKey(s) === "1.2" && !isDone(s), (s, api) => offer(s, api, i))),
    ...[0, 1].map(i => button(i ? "Tay chạm tấm bên phải" : "Tay chạm tấm bên trái", s => s.job === "touch" && !locked(s), (s, api) => touchPlate(s, api, i))),
    ...[0, 1].map(i => button(i ? "Nhiệt kế đo tấm bên phải" : "Nhiệt kế đo tấm bên trái", s => s.job === "touch" && !locked(s), (s, api) => measure(s, api, i))),
    button("Bơm hút một lần", s => sceneOf(s) === "bells" && !locked(s) && idle(s) && s.air > 0, (s, api) => pumpOnce(s, api)),
    ...[0, 1].map(i => button(i ? "Quấn chăn cho cục bên phải" : "Quấn chăn cho cục bên trái", s => sceneOf(s) === "blocks" && !locked(s) && !s._run, (s, api) => wrapBlock(s, api, i))),
    button("Làm lại từ đầu phần này", s => !!s._result, (s, api) => again(s, api)),
    button("Sang phần tiếp theo", s => isDone(s) && !!nextPart(s), (s, api) => act(s, api, ["next"])),
    { type: "heading", label: "Đổi đồ để thử", visible: s => Object.keys(RANGE).some(k => canSet(s, k)) || canSet(s, "filling") || canSet(s, "stopper") || canSet(s, "spoonA") },
    ...[["spoonA", "Thìa bên trái"], ["spoonB", "Thìa ở giữa"], ["spoonC", "Thìa bên phải"], ["plateA", "Tấm bên trái"], ["plateB", "Tấm bên phải"]].map(([key, label]) => ({ type: "select", key, label, options: idOptions, visible: later(key), onChange })),
    { type: "slider", key: "bead", label: "Bơ cách mặt súp", unit: "cm", ...RANGE.bead, visible: later("bead"), onChange },
    { type: "slider", key: "plate", label: "Nhiệt độ của cả hai tấm", unit: "°C", ...RANGE.plate, visible: later("plate"), onChange },
    { type: "slider", key: "lamp", label: "Ngọn lửa cao cách đáy ống", unit: "cm", ...RANGE.lamp, visible: s => canSet(s, "lamp"), disabled: s => !idle(s), onChange },
    { type: "select", key: "ice", label: "Cục đá nằm ở", options: [{ value: "bottom", label: "Đáy ống, dưới lưới thép" }, { value: "top", label: "Trên cùng, nổi" }], visible: s => canSet(s, "ice"), disabled: s => !idle(s), onChange },
    { type: "slider", key: "device", label: "Máy đặt cao", unit: "m", digits: 1, ...RANGE.device, visible: s => canSet(s, "device"), disabled: s => !idle(s), onChange },
    { type: "slider", key: "air", label: "Không khí còn trong chuông phải", unit: "%", ...RANGE.air, visible: s => canSet(s, "air"), disabled: s => !idle(s), onChange },
    ...PIECES.map(key => ({ type: "checkbox", key, label: { stopper: "Nút bần đậy miệng", shell: "Vỏ thứ hai bọc ngoài", vacuum: "Hút chân không trong khe", silver: "Tráng bạc hai mặt khe" }[key], visible: s => canSet(s, key), disabled: s => !idle(s), onChange: s => { setPiece(s, key, s[key]); onChange(s); } })),
    { type: "select", key: "filling", label: "Trong bình đựng", options: [{ value: "tea", label: "Trà nóng 90 °C" }, { value: "ice", label: "300 g đá 0 °C" }], visible: s => canSet(s, "filling"), disabled: s => !idle(s), onChange },
  ],
  readouts: [
    { label: "Thời gian trong thí nghiệm", value: s => (s._run ? duration(s._run.t) : "chưa bắt đầu") },
    { label: "So với thời gian thật", value: s => (speedOf(s) > 1 ? `nhanh hơn ${fmt(speedOf(s))} lần` : "đúng thời gian thật") },
    { label: "Nhiệt độ", value: temperatures },
    { label: "Đã xong", value: s => `${PART_KEYS.filter(k => isDone(s, k)).length}/${PART_KEYS.length} phần` },
  ],
  pointer: {
    down(q, s, api, view) {
      wake(s);
      const g = geo(view), b = buttons(s, g).find(o => inside(o, q, g.pick(3, 4)));
      if (b) { if (b.off) mustGuess(s); else press(s, api, b); return true; }
      const h = q.y > g.top - 4 ? sceneFor(s).hit(s, g, q) : null;
      if (!h) return false;
      s._drag = { ...h, x: q.x, y: q.y, moved: false, ox: q.x, oy: q.y };
      return true;
    },
    move(q, s, api, view) {
      const d = s._drag; if (!d) return;
      if (!d.moved && Math.hypot(q.x - d.ox, q.y - d.oy) < 5) return;
      d.moved = true;
      sceneFor(s).move(s, geo(view), d, q, api);
    },
    up(q, s, api, view) {
      const d = s._drag; if (!d) return;
      sceneFor(s).up(s, geo(view), d, q, api);
      s._drag = null;
    },
    hover(q, s, api, view) {
      if (!s._ready) return;
      const g = geo(view), b = buttons(s, g).find(o => inside(o, q, 2)), h = !b && q.y > g.top ? sceneFor(s).hit(s, g, q) : null;
      s._hover = b?.id ?? h?.key ?? (h?.kind === "piece" ? h.key : h?.kind) ?? "";
      document.querySelector("canvas").style.cursor = b ? "pointer" : h ? "grab" : "default";
    },
  },
  draw(c, s, view) {
    wake(s);
    const g = geo(view), list = buttons(s, g), kind = sceneOf(s);
    sceneFor(s).draw(c, s, g);
    drawHeader(c, s, g, list);
    if (s._party > 0) for (let i = 0; i < 46; i++) { // paper snow for a solved part
      const u = 2.6 - s._party, y = g.top + ((u * (0.3 + rnd(i, 2) * 0.5) + rnd(i, 3) * 0.25) % 1) * g.sh; c.save(); c.globalAlpha = clamp(s._party * 1.4, 0, 0.95); c.translate(rnd(i, 1) * g.w + Math.sin(u * 3 + i) * 12, y); c.rotate(u * 2 + i);
      c.strokeStyle = ["#fff", "#ffd27a", "#ff9fb0"][i % 3]; c.lineWidth = g.pick(1.4, 2.4); const z = g.pick(4, 8) * (0.6 + rnd(i, 4)); for (let a = 0; a < 3; a++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(-z, 0); c.lineTo(z, 0); c.stroke(); } c.restore();
    }
    c.fillStyle = "rgba(255,248,234,.94)"; c.fillRect(0, g.h - g.foot, g.w, g.foot);
    fit(c, FOOT[kind][g.small ? 1 : 0], g.w / 2, g.h - g.foot / 2 + 0.5, g.w - 12, { size: g.pick(9, 11.5), weight: 500, align: "center", color: "#4a4262" });
  },
});
sim.sync();
