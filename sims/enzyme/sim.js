import { mount, clamp } from "../../kit/v1/kit.js";
import {
  JOBS, JOB_IDS, PIECES, BATHS, FILLS, FRUITS, POWDERS, DOUGH, RANGE, K_CAT, SCOOP, MAX_S, START_E, MORE_E, T_DENATURE, ASSAY,
  initialState, sanitize, begin, stepOf, actions, act, message, readout, heat, afterLog, logOf, points, reading, canMeasure, measure, snap,
  tube, fillOf, iodine, canMove, waitProblem, jelly, powdersOf, saturation, blocked, rate, tempFactor, survive, vn, pct,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
// a tò he stall (figurines of coloured rice dough) in front of a turmeric-yellow wall: every molecule is dough on a bamboo tray
const INK = "#3c2316", SOFT = "#7b5a44", PAPER = "#fffaf0", LINE = "#e3cfae", PINK = "#c2246b", TEAL = "#126a63", GOOD = "#1c6d3f", WARN = "#a83208", GOLD = "#ffcf3f";
const BODY = { jade: "#2fa27a", lotus: "#e2588f", violet: "#7d5fcb", sky: "#3f86d6" };
const OTHER = { pepsin: "#c0562c", trypsin: "#3b74b8", bromelain: "#86a52c" };
const EAR = "#ef7f22", STOP = ["#59607e", "#7a82a3"], IODINE = { "xanh đen": "#1d2350", "tím nâu": "#6d3a4d", "vàng nâu": "#c98a2b" };
const BATH_IDS = Object.keys(BATHS);

const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const span = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const inside = (p, r, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

// ---------- drawing helpers ----------
const tones = new Map();
/** A lighter (t > 0) or darker (t < 0) shade of a hex colour. */
function tone(hex, t) {
  const key = hex + t, hit = tones.get(key);
  if (hit) return hit;
  const to = t > 0 ? 255 : 0, k = Math.abs(t), n = parseInt(hex.slice(1), 16);
  const out = `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map(c => Math.round(c + (to - c) * k)).join(",")})`;
  tones.set(key, out);
  return out;
}
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, rot, 0, TAU); ctx.fill(); };
const poly = (ctx, ...p) => { ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); };
const line = (ctx, color, width, ...p) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (p.length === 6) ctx.quadraticCurveTo(...p.slice(2)); else for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
};
const grad = (ctx, y0, y1, ...c) => { const g = ctx.createLinearGradient(0, y0, 0, y1); c.forEach((v, i) => g.addColorStop(i / (c.length - 1), v)); return g; };
const at = (ctx, x, y, k, draw, rot = 0) => { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(k, k); draw(); ctx.restore(); };
/** A lump of dough: soft light from the upper left. */
function dough(ctx, x, y, a, b, color, rot = 0) {
  const g = ctx.createRadialGradient(x - a * 0.35, y - b * 0.45, Math.min(a, b) * 0.1, x, y, Math.max(a, b) * 1.15);
  g.addColorStop(0, tone(color, 0.42)); g.addColorStop(0.45, color); g.addColorStop(1, tone(color, -0.24));
  ctx.fillStyle = g; oval(ctx, x, y, a, b, rot);
}
function txt(ctx, text, x, y, { size = 14, weight = 600, color = INK, align = "left", halo, maxW } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  if (maxW) { const w = ctx.measureText(text).width; if (w > maxW) ctx.font = `${weight} ${(size * maxW) / w}px ${FONT}`; }
  ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(2.5, size * 0.3); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const wraps = new Map();
function wrap(ctx, text, w, h, size, min, weight, lh) {
  const key = `${text}|${w}|${h}|${size}|${weight}`, hit = wraps.get(key);
  if (hit) return hit;
  let lines;
  for (; ; size -= 0.5) {
    ctx.font = `${weight} ${size}px ${FONT}`; lines = [""];
    let wide = false;
    for (const word of text.split(" ")) {
      const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (ctx.measureText(next).width > w && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
      wide ||= ctx.measureText(word).width > w;
    }
    if ((lines.length * size * lh <= h && !wide) || size <= min) break;
  }
  if (wraps.size > 400) wraps.clear();
  const out = { lines, size };
  wraps.set(key, out);
  return out;
}
/** Text in a box, set smaller until it fits. */
function block(ctx, text, x, y, w, h, { size = 16, min = 8.5, weight = 600, color = INK, lh = 1.28, align = "left" } = {}) {
  const t = wrap(ctx, text, w, h, size, min, weight, lh), step = t.size * lh;
  t.lines.forEach((l, i) => txt(ctx, l, align === "center" ? x + w / 2 : x, y + (h - t.lines.length * step) / 2 + step * (i + 0.5), { size: t.size, weight, color, align }));
}
function card(ctx, x, y, w, h, r, fill = PAPER, depth = 5) {
  ctx.save(); ctx.shadowColor = "rgba(70,30,8,.34)"; ctx.shadowBlur = depth * 1.8; ctx.shadowOffsetY = depth * 0.6;
  ctx.fillStyle = fill; rr(ctx, x, y, w, h, r); ctx.fill(); ctx.restore();
}
function tag(ctx, text, x, y, { size = 12, color = INK, fill = "rgba(255,250,240,.93)", align = "center", weight = 700, maxW = 400 } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const w = Math.min(maxW, ctx.measureText(text).width) + size * 0.9, h = size * 1.55, x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  ctx.fillStyle = fill; rr(ctx, x0, y - h / 2, w, h, h / 2); ctx.fill();
  txt(ctx, text, x0 + w / 2, y + 0.5, { size, weight, color, align: "center", maxW: w - size * 0.7 });
}
const store = new Map();
/** A still picture, painted once per size. */
function still(ctx, key, x, y, w, h, paint) {
  const dpr = ctx.getTransform().a || 1, id = `${key}|${Math.round(w)}x${Math.round(h)}|${dpr}`;
  let c = store.get(id);
  if (!c) {
    if (store.size > 24) store.clear();
    c = document.createElement("canvas"); c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    const q = c.getContext("2d"); q.scale(dpr, dpr); paint(q); store.set(id, c);
  }
  ctx.drawImage(c, x, y, c.width / dpr, c.height / dpr);
}

// ---------- the enzyme: one rope of dough, folded so that it makes a groove ----------
const N = 97, ROPE = 20.5;
const NATIVE = (() => {
  const p = [], arc = (cx, cy, r, a0, a1) => { for (let i = 0; i <= 12; i++) { const a = a0 + ((a1 - a0) * i) / 12; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } }, H = Math.PI / 2;
  p.push([-8, 71]); arc(-86, 60, 11, H, 2 * H); arc(-86.5, -42, 10.5, 2 * H, 4 * H); arc(-65, 0, 11, 2 * H, H); // the left lip, two strands
  for (let x = -56; x <= 56; x += 4) p.push([x, 11 - 8 * Math.max(0, 1 - ((Math.abs(x) - 33) / 17) ** 2)]); // the floor of the groove, with two bumps
  arc(65, 0, 11, H, 0); arc(86.5, -42, 10.5, -2 * H, 0); arc(86, 60, 11, 0, H); // the right lip
  arc(14, 60.5, 10.5, H, 3 * H); arc(76, 39.7, 10.3, H, -H); arc(-76, 39.7, 10.3, -H, -3 * H); p.push([-8, 50]);
  const d = [0]; for (let i = 1; i < p.length; i++) d.push(d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return Array.from({ length: N }, (_, k) => {
    const L = (d.at(-1) * k) / (N - 1); let i = d.findIndex(v => v >= L - 1e-9); if (i < 1) i = 1;
    const t = (L - d[i - 1]) / (d[i] - d[i - 1] || 1);
    return [lerp(p[i - 1][0], p[i][0], t), lerp(p[i - 1][1], p[i][1], t)];
  });
})();
const LINK = Math.hypot(NATIVE[1][0] - NATIVE[0][0], NATIVE[1][1] - NATIVE[0][1]);
/** The same rope after boiling: same length, no groove. Three different tangles. */
const LOOSE = [4, 11, 29].map(seed => {
  const out = [[-90 + 40 * rnd(seed), -50]]; let a = rnd(seed, 1) * 1.5;
  for (let i = 1; i < N; i++) {
    const [x, y] = out[i - 1], far = Math.hypot(x / 112, y / 82), home = Math.atan2(-y, -x);
    let turn = 0.34 * Math.sin(i * 0.33 + seed) + 0.3 * Math.sin(i * 0.121 + seed * 3) + (rnd(seed, i + 5) - 0.5) * 0.3;
    if (far > 0.75) { let d = home - a; d = Math.atan2(Math.sin(d), Math.cos(d)); turn = turn * 0.4 + clamp(d * 0.5, -0.6, 0.6) * Math.min(1.5, far); }
    a += turn; out.push([x + LINK * Math.cos(a), y + LINK * Math.sin(a)]);
  }
  return out;
});
// the pieces of the rope that line the groove; unfolded, they lie far apart
const LINING = NATIVE.map(([x, y]) => (Math.abs(x) < 52 && Math.abs(x) > 14 && y < 14) || (Math.abs(Math.abs(x) - 76) < 3 && y > -34 && y < -6));
const trace = (ctx, p, a, b) => {
  ctx.beginPath(); ctx.moveTo(p[a][0], p[a][1]);
  for (let i = a + 1; i < b; i++) ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
  ctx.lineTo(p[b][0], p[b][1]);
};
/** close 0…1: the lips hug the substrate; loose 0…1: unfolded for good; bend 0…1: out of shape, reversible. */
function enzyme(ctx, x, y, k, color, { close = 0, loose = 0, bend = 0, form = 0, sway = 0 } = {}) {
  const mirror = form % 6 > 2 ? -1 : 1, L = LOOSE[form % 3], f = ease(loose);
  const p = NATIVE.map(([a, b], i) => {
    const up = clamp((16 - b) / 68, 0, 1), side = Math.sign(a) || 1, floor = Math.abs(a) < 60 && b < 20;
    let px = a - (Math.abs(a) > 60 ? side * up * close * 6 : 0), py = b;
    if (bend) { px += Math.abs(a) > 60 ? up * bend * (side < 0 ? 58 : 34) : 0; py += bend * (floor ? (a > 0 ? -20 : 9) : up * 12); }
    return [lerp(px, mirror * L[i][0] + 3 * Math.sin(sway * 1.3 + i * 0.4) * f, f), lerp(py, L[i][1] + 3 * Math.cos(sway + i * 0.5) * f, f)];
  });
  const small = k < 0.55, rope = lerp(ROPE, 14, f);
  at(ctx, x, y, k, () => {
    ctx.lineJoin = "round";
    const stroke = (a, b, width, style, cap = "round", dx = 0, dy = 0) => {
      ctx.save(); ctx.translate(dx, dy); ctx.lineCap = cap; ctx.lineWidth = width; ctx.strokeStyle = style; trace(ctx, p, a, b); ctx.stroke(); ctx.restore();
    };
    stroke(0, N - 1, rope + 4, "rgba(80,40,10,.2)", "round", 5, 8);
    const parts = f > 0.03 ? 24 : 12, len = (N - 1) / parts, edge = tone(color, -0.4);
    stroke(0, N - 1, rope + 4, edge);
    if (small && f <= 0.03) { // one pass is enough from far away
      stroke(0, N - 1, rope, color); for (let i = 0; i < N - 1; i++) if (LINING[i] && LINING[i + 1]) stroke(i, i + 1, rope - 0.5, GOLD, "butt");
      stroke(0, N - 1, rope * 0.36, "rgba(255,255,255,.3)", "round", -2.6, -3.4); return;
    }
    for (let c = 0; c < parts; c++) {
      const a = c * len, b = a + len;
      stroke(a, b, rope + 4, edge, c === 0 || c === parts - 1 ? "round" : "butt"); stroke(a, b, rope, color);
      for (let i = a; i < b; i++) if (LINING[i] && LINING[i + 1]) stroke(i, i + 1, rope - 0.5, GOLD, "butt");
      stroke(a, b, rope * 0.42, "rgba(255,255,255,.24)", "round", -rope * 0.13, -rope * 0.17);
    }
    if (!small) for (let i = 1; i < N - 1; i += 2) { ctx.fillStyle = "rgba(50,20,10,.15)"; oval(ctx, p[i][0] + 1.6, p[i][1] + 2.4, 2.4); ctx.fillStyle = "rgba(255,255,255,.35)"; oval(ctx, p[i][0] - 3.4, p[i][1] - 4.4, 1.7); }
  });
}

// ---------- the pieces offered to it: four links, 126 units long ----------
const BEADS = [-48, -16, 16, 48];
function hex(ctx, x, y, r, flip) {
  line(ctx, tone(EAR, -0.25), 3, x, y - flip * r * 0.8, x, y - flip * (r + 5)); dough(ctx, x, y - flip * (r + 6), 5.4, 5.4, EAR);
  ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + Math.PI / 6; ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); } ctx.closePath();
  const g = ctx.createRadialGradient(x - 5, y - 6, 2, x, y, r * 1.2); g.addColorStop(0, "#fffdf2"); g.addColorStop(0.6, "#fbe2a4"); g.addColorStop(1, "#e6b765");
  ctx.fillStyle = g; ctx.lineJoin = "round"; ctx.lineWidth = 3; ctx.strokeStyle = "#a8743a"; ctx.stroke(); ctx.fill();
}
/** part: 0 whole, 1 the left half, 2 the right half. */
function piece(ctx, kind, part = 0) {
  const list = part === 1 ? [0, 1] : part === 2 ? [2, 3] : [0, 1, 2, 3], shift = part === 1 ? 32 : part === 2 ? -32 : 0;
  line(ctx, "#8a5a2c", 6, BEADS[list[0]] + shift, 0, BEADS[list.at(-1)] + shift, 0);
  for (const i of list) {
    const x = BEADS[i] + shift;
    if (kind !== "P") { hex(ctx, x, 0, 15, kind === "C" && i % 2 ? -1 : 1); continue; }
    const c = ["#3b7fd0", "#d8453e", "#7a4fc0", "#2f9a58"][i];
    ctx.lineJoin = "round"; ctx.lineWidth = 3; ctx.strokeStyle = tone(c, -0.4);
    const g = ctx.createRadialGradient(x - 5, -7, 1, x, 0, 24); g.addColorStop(0, tone(c, 0.5)); g.addColorStop(0.6, c); g.addColorStop(1, tone(c, -0.2)); ctx.fillStyle = g;
    ctx.beginPath();
    if (i === 0) ctx.roundRect(x - 14, -16, 28, 32, 4);
    else if (i === 1) { ctx.moveTo(x, -21); ctx.lineTo(x + 18, 14); ctx.lineTo(x - 18, 14); ctx.closePath(); }
    else if (i === 2) { ctx.moveTo(x, -21); ctx.lineTo(x + 15, 0); ctx.lineTo(x, 21); ctx.lineTo(x - 15, 0); ctx.closePath(); }
    else ctx.arc(x, 0, 15, 0, TAU);
    ctx.stroke(); ctx.fill();
  }
}
/** The same chain seen from far away, for the crowded trays. */
function crumb(ctx, x, y, r, rot, beads = 4, colors) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  const w = (beads - 1) * r * 2;
  ctx.lineCap = "round"; ctx.strokeStyle = "#a8743a"; ctx.lineWidth = r * 2.3; ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.stroke();
  for (let i = 0; i < beads; i++) { ctx.fillStyle = colors ? colors[i % colors.length] : "#fde9b4"; oval(ctx, -w / 2 + i * r * 2, 0, r * 0.92); }
  ctx.restore();
}

// ---------- the stall ----------
function bamboo(q, w, h, r, small) {
  q.save(); q.shadowColor = "rgba(60,25,5,.45)"; q.shadowBlur = small ? 6 : 14; q.shadowOffsetY = small ? 2 : 5;
  const m = small ? 3 : 8; rr(q, m, m * 0.7, w - 2 * m, h - 2 * m, r); q.fillStyle = "#b67c3c"; q.fill(); q.restore();
  const e = m + (small ? 5 : 11);
  q.save(); rr(q, e, e - m * 0.3, w - 2 * e, h - 2 * e, r * 0.8); q.clip();
  q.fillStyle = "#d9b377"; q.fillRect(0, 0, w, h);
  const c = small ? 9 : 17;
  for (let j = 0; j * c < h; j++) for (let i = 0; i * c < w; i++) {
    const across = (i + j) % 2, v = rnd(i, j);
    q.fillStyle = across ? tone("#eed09a", 0.12 + v * 0.16) : tone("#dcb679", 0.05 + v * 0.16);
    rr(q, i * c + (across ? 0 : c * 0.1), j * c + (across ? c * 0.1 : 0), across ? c : c * 0.8, across ? c * 0.8 : c, 1.5); q.fill();
  }
  const v = q.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.62); v.addColorStop(0, "rgba(255,246,220,.42)"); v.addColorStop(1, "rgba(96,50,14,.3)");
  q.fillStyle = v; q.fillRect(0, 0, w, h); q.restore();
  q.lineWidth = small ? 1.4 : 3; q.strokeStyle = "rgba(90,48,14,.45)"; rr(q, e, e - m * 0.3, w - 2 * e, h - 2 * e, r * 0.8); q.stroke();
  q.strokeStyle = "rgba(255,232,180,.55)"; rr(q, m + 1.5, m * 0.7 + 1.5, w - 2 * m - 3, h - 2 * m - 3, r); q.stroke();
  const n = Math.round(w / (small ? 44 : 70)); // rattan bindings
  for (let i = 1; i < n; i++) for (const y of [m * 0.7, h - m * 1.3 - (e - m)]) { q.fillStyle = "#7d4a1c"; q.fillRect((w * i) / n - 2, y, small ? 3 : 5, e - m + 1); }
}
const tray = (ctx, g, x, y, w, h) => still(ctx, "tray", x, y, w, h, q => bamboo(q, w, h, g.small ? 14 : 30, g.small));
function flower(q, x, y, r, i) {
  for (let p = 0; p < 3; p++) { const a = i + (p * TAU) / 3; q.fillStyle = tone("#d42a7c", rnd(i, p) * 0.35 - 0.08); oval(q, x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.72, r * 0.5, a); }
  q.fillStyle = "#fff3c4"; oval(q, x, y, r * 0.16);
}
function backdrop(q, g) {
  const { w, h, small } = g, k = small ? 0.5 : 1;
  q.fillStyle = grad(q, 0, h, "#ffd062", "#f3b13d", "#e2962c"); q.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { q.fillStyle = i % 2 ? "rgba(255,240,190,.10)" : "rgba(150,80,10,.06)"; oval(q, rnd(i, 1) * w, rnd(i, 2) * h, (20 + rnd(i, 3) * 70) * k, (8 + rnd(i, 4) * 26) * k); }
  q.fillStyle = "#1f7f78"; q.fillRect(0, 0, w, 3 * k); // shutter of the shop above
  for (let s = 0; s < 2; s++) { // bougainvillea hanging in both corners
    const X = s ? w : 0, d = s ? -1 : 1, W = (s ? 60 : 74) * (small ? 0.42 : 1), H = (s ? 190 : 100) * (small ? 0.62 : 1);
    for (let i = 0; i < 26; i++) { const a = rnd(i, s), b = rnd(i, s + 7); q.fillStyle = tone("#3f8a3a", rnd(i, 9) * 0.3 - 0.1); oval(q, X + d * a * a * W, b * (1 - a * 0.8) * H, 11 * k, 5.5 * k, rnd(i, 5) * 3); }
    for (let i = 0; i < 22; i++) { const a = rnd(i + 40, s), b = rnd(i + 40, s + 7); flower(q, X + d * a * a * W * 0.9, b * (1 - a * 0.8) * H * 0.95, 10 * k, i); }
  }
  const y = g.strip.y - (small ? 5 : 9); // the lacquered counter
  q.fillStyle = grad(q, y, h, "#a4512c", "#7c3820", "#5c2716"); q.fillRect(0, y, w, h - y);
  q.fillStyle = "rgba(255,214,150,.5)"; q.fillRect(0, y, w, small ? 1.5 : 3);
  q.strokeStyle = "rgba(50,16,4,.25)"; q.lineWidth = 1.2;
  for (let i = 1; i < 5; i++) { const Y = y + ((h - y) * i) / 5; q.beginPath(); q.moveTo(0, Y); for (let x = 0; x <= w; x += 30) q.lineTo(x, Y + Math.sin(x * 0.013 + i * 2) * 2.4 * k); q.stroke(); }
}
/** The seller: conical hat, brown blouse. */
function seller(ctx, mood, t) {
  ctx.fillStyle = "#7a4a34"; ctx.beginPath(); ctx.moveTo(-26, 40); ctx.quadraticCurveTo(-24, 17, 0, 17); ctx.quadraticCurveTo(24, 17, 26, 40); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff"; poly(ctx, -7, 17, 0, 27, 7, 17);
  ctx.fillStyle = "#2c1a14"; oval(ctx, 0, 1, 18, 19); oval(ctx, -15, 14, 5, 11, 0.2); oval(ctx, 15, 14, 5, 11, -0.2);
  ctx.fillStyle = "#f3c79c"; oval(ctx, 0, 3, 14.5, 15.5);
  ctx.fillStyle = "rgba(226,90,80,.32)"; oval(ctx, -8.5, 8, 3.4, 2.4); oval(ctx, 8.5, 8, 3.4, 2.4);
  const blink = (t * 0.27) % 1 > 0.965;
  ctx.fillStyle = "#2c1a14";
  for (const x of [-5.6, 5.6]) if (mood === "good") { ctx.lineWidth = 1.7; ctx.strokeStyle = "#2c1a14"; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(x, 4, 2.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); } else oval(ctx, x, 3, 1.8, blink ? 0.4 : 2.2);
  ctx.strokeStyle = "#a83c3a"; ctx.lineWidth = 1.7; ctx.lineCap = "round"; ctx.beginPath();
  if (mood === "warn") { ctx.moveTo(-3, 11.5); ctx.quadraticCurveTo(0, 9.8, 3, 11.5); } else ctx.arc(0, 7.5, 4.2, 0.35, Math.PI - 0.35);
  ctx.stroke();
  const g = ctx.createLinearGradient(-30, 0, 30, 0); g.addColorStop(0, "#fbe7b4"); g.addColorStop(0.55, "#eac680"); g.addColorStop(1, "#c8964c");
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -33); ctx.quadraticCurveTo(13, -18, 32, -6); ctx.quadraticCurveTo(0, 1, -32, -6); ctx.quadraticCurveTo(-13, -18, 0, -33); ctx.fill();
  ctx.strokeStyle = "rgba(140,90,30,.35)"; ctx.lineWidth = 0.8; for (const q of [0.3, 0.55, 0.8]) { ctx.beginPath(); ctx.moveTo(-32 * q, -33 + 26 * q); ctx.quadraticCurveTo(0, -31 + 33 * q, 32 * q, -33 + 26 * q); ctx.stroke(); }
}
/** The six figurines won, one per job. Radius about 17; until then a plain lump with its number. */
const FIGURES = {
  1(c) { for (let i = 0; i < 5; i++) dough(c, Math.cos(i * 1.257 - 1.57) * 9, Math.sin(i * 1.257 - 1.57) * 9, 8, 8, "#e0457f"); dough(c, 0, 0, 7, 7, "#f58fb4"); dough(c, 0, 0, 3.4, 3.4, "#ffd23e"); },
  2(c) { dough(c, -1, 4, 12, 10, "#d8402f"); c.fillStyle = "#1f8a5a"; for (const a of [-0.5, 0, 0.5]) oval(c, -13, -4 + a * 8, 9, 3.4, 0.9 + a); dough(c, 9, -7, 6.5, 6.5, "#f0a02a"); c.fillStyle = "#d8402f"; oval(c, 8, -14, 2.6, 3.6); oval(c, 12, -13, 2.4, 3); c.fillStyle = "#ffcf3f"; poly(c, 15, -8, 21, -5.5, 15, -4); c.fillStyle = "#2a1810"; oval(c, 10.5, -8, 1.3); },
  3(c) { c.fillStyle = "#c9481c"; poly(c, -9, 0, -20, -9, -17, 0, -20, 9); dough(c, 2, 0, 14, 9.5, "#ef7a24"); c.strokeStyle = "rgba(255,240,200,.8)"; c.lineWidth = 1.4; for (const x of [-4, 1, 6]) { c.beginPath(); c.arc(x - 4, 0, 6, -0.9, 0.9); c.stroke(); } c.fillStyle = "#fff"; oval(c, 10.5, -2.5, 2.7); c.fillStyle = "#2a1810"; oval(c, 11, -2.5, 1.4); },
  4(c) { dough(c, 0, 3, 14, 10, "#5c6470"); dough(c, 0, -3, 9, 8.5, "#76808e"); c.lineWidth = 3.4; c.lineCap = "round"; c.strokeStyle = "#f0dfb8"; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * 6, -9); c.quadraticCurveTo(d * 18, -9, d * 14, -18); c.stroke(); } dough(c, 0, 1.5, 6, 4, "#d8b6a6"); c.fillStyle = "#2a1810"; oval(c, -4, -5, 1.4); oval(c, 4, -5, 1.4); oval(c, -2, 1.5, 0.9); oval(c, 2, 1.5, 0.9); },
  5(c) { c.fillStyle = "#c8203a"; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 7.5 : 18; c.lineTo(r * Math.cos(a), r * Math.sin(a)); } c.closePath(); c.fill(); c.strokeStyle = "#ffcf3f"; c.lineWidth = 1.8; c.stroke(); dough(c, 0, 0, 6, 6, "#ffcf3f"); },
  6(c) { c.fillStyle = "#2f8a4a"; for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) oval(c, Math.sin(a) * 8, -13 - Math.cos(a) * 3, 3, 7, a); dough(c, 0, 4, 10.5, 13, "#f0b021"); c.strokeStyle = "rgba(150,90,10,.6)"; c.lineWidth = 1.1; for (const o of [-9, -3, 3, 9]) { c.beginPath(); c.moveTo(-9, 4 + o); c.lineTo(9, 4 + o + 6); c.moveTo(9, 4 + o); c.lineTo(-9, 4 + o + 6); c.stroke(); } },
};

// ---------- things on the counter ----------
/** A test tube, mouth at y = 0, 100 units long, 26 wide. */
function vial(ctx, { liquid = "#f7ead0", level = 0.66, mark = "", bubbles = 0, t = 0 } = {}) {
  ctx.save(); rr(ctx, -13, 0, 26, 100, [3, 3, 13, 13]); ctx.fillStyle = "rgba(235,248,255,.55)"; ctx.fill(); ctx.clip();
  ctx.fillStyle = liquid; ctx.fillRect(-13, 100 * (1 - level), 26, 100); ctx.fillStyle = "rgba(255,255,255,.4)"; oval(ctx, 0, 100 * (1 - level), 12, 2.6);
  if (bubbles) for (let i = 0; i < 6; i++) { const q = (t * 0.9 + rnd(i, 3)) % 1; ctx.fillStyle = "rgba(255,255,255,.8)"; oval(ctx, -8 + rnd(i, 4) * 16, 96 - q * 62 * level, 2.2); }
  ctx.restore();
  ctx.strokeStyle = "#5c7f92"; ctx.lineWidth = 2.4; rr(ctx, -13, 0, 26, 100, [3, 3, 13, 13]); ctx.stroke();
  ctx.fillStyle = "#cfe3ec"; rr(ctx, -16, -4, 32, 6, 3); ctx.fill(); ctx.stroke();
  line(ctx, "rgba(255,255,255,.85)", 3, -7.5, 12, -7.5, 78);
  if (mark) { ctx.fillStyle = "#fff"; rr(ctx, -10, 24, 20, 22, 5); ctx.fill(); txt(ctx, mark, 0, 35.5, { size: 16, weight: 800, align: "center" }); }
}
/** One of the three baths; the rim is at y = 0, about 110 wide and 44 deep. */
function bath(ctx, id, t, lit = true) {
  if (id === "boil") {
    ctx.fillStyle = "#3b2a24"; rr(ctx, -44, 40, 88, 8, 3); ctx.fill();
    if (lit) for (let i = 0; i < 7; i++) { const h = 9 + 5 * Math.sin(t * 13 + i * 2); ctx.fillStyle = i % 2 ? "#ff9a2e" : "#ffd23e"; poly(ctx, -34 + i * 10, 42, -28 + i * 10, 42, -31 + i * 10, 42 - h); }
  }
  const c = { ice: ["#e8f3fa", "#9dc2d8"], warm: ["#cf7f4c", "#8c4524"], boil: ["#dfe4e8", "#8d99a3"] }[id];
  ctx.fillStyle = tone("#7a5038", -0.2); oval(ctx, 0, id === "boil" ? 0 : 1, 55, 9);
  ctx.fillStyle = { ice: "#bfe4f7", warm: "#9ed3dc", boil: "#b5dbe6" }[id]; oval(ctx, 0, 1, 51, 7);
  if (id === "ice") for (let i = 0; i < 7; i++) at(ctx, -40 + i * 13.4, -1 + (i % 2) * 3 + Math.sin(t + i) * 0.8, 1, () => { ctx.fillStyle = "rgba(255,255,255,.92)"; rr(ctx, -7, -8, 14, 13, 3); ctx.fill(); ctx.fillStyle = "rgba(150,205,235,.55)"; rr(ctx, -4, -2, 9, 7, 2); ctx.fill(); }, rnd(i) * 1.4);
  if (id === "boil" && lit) for (let i = 0; i < 9; i++) { const q = (t * 1.7 + rnd(i, 2)) % 1; ctx.strokeStyle = `rgba(255,255,255,${0.9 - q * 0.8})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(-40 + i * 10, 1 + rnd(i) * 4, 1 + q * 4.4, 0, TAU); ctx.stroke(); }
  const g = ctx.createLinearGradient(-55, 0, 55, 0); g.addColorStop(0, c[1]); g.addColorStop(0.3, c[0]); g.addColorStop(1, c[1]);
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-55, 1); ctx.quadraticCurveTo(0, 17, 55, 1);
  if (id === "boil") { ctx.lineTo(51, 38); ctx.quadraticCurveTo(0, 46, -51, 38); } else { ctx.quadraticCurveTo(51, 36, 27, 44); ctx.lineTo(-27, 44); ctx.quadraticCurveTo(-51, 36, -55, 1); }
  ctx.closePath(); ctx.fill();
  if (id === "ice") { ctx.strokeStyle = "#2b67a8"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-47, 17); ctx.quadraticCurveTo(0, 32, 47, 17); ctx.stroke(); for (let i = -2; i < 3; i++) { ctx.fillStyle = "#2b67a8"; oval(ctx, i * 15, 29 - Math.abs(i) * 2.4, 4, 2.2); } }
  if (id === "boil") { ctx.fillStyle = "#707b85"; rr(ctx, -64, 8, 11, 7, 3); ctx.fill(); rr(ctx, 53, 8, 11, 7, 3); ctx.fill(); }
  if (id !== "ice" && lit) for (let i = 0; i < 3; i++) { const q = (t * (id === "boil" ? 0.5 : 0.24) + i / 3) % 1; line(ctx, `rgba(255,255,255,${(id === "boil" ? 0.6 : 0.3) * Math.sin(Math.PI * q)})`, 5, -28 + i * 28, -8 - q * 34, -20 + i * 28 + Math.sin(t * 2 + i) * 6, -20 - q * 34, -28 + i * 28, -32 - q * 34); }
}
function pineapple(ctx, id, t = 0) {
  if (id === "ice") for (const [x, y] of [[-19, 13], [19, 12], [0, 18]]) { ctx.fillStyle = "rgba(190,228,246,.95)"; rr(ctx, x - 9, y - 8, 18, 16, 4); ctx.fill(); ctx.strokeStyle = "#7fb7d4"; ctx.lineWidth = 1.4; ctx.stroke(); }
  if (id === "boiled") { ctx.fillStyle = "#8d99a3"; ctx.beginPath(); ctx.moveTo(-26, 2); ctx.lineTo(26, 2); ctx.lineTo(22, 22); ctx.lineTo(-22, 22); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#707b85"; rr(ctx, 24, 5, 13, 5, 2); ctx.fill(); }
  const y = id === "boiled" ? -2 : 2, c = id === "boiled" ? "#e0a53a" : "#ffd042";
  dough(ctx, 0, y, 20, id === "boiled" ? 10 : 18, c);
  ctx.strokeStyle = tone(c, -0.3); ctx.lineWidth = 1.6; for (let i = 0; i < 10; i++) { const a = (i * TAU) / 10; ctx.beginPath(); ctx.moveTo(8 * Math.cos(a), y + (id === "boiled" ? 4 : 7) * Math.sin(a)); ctx.lineTo(17 * Math.cos(a), y + (id === "boiled" ? 8.4 : 15.5) * Math.sin(a)); ctx.stroke(); }
  ctx.fillStyle = tone(c, 0.45); oval(ctx, 0, y, 6, id === "boiled" ? 3 : 5.5);
  if (id === "fresh") { ctx.fillStyle = "#2f8a4a"; for (const a of [-0.6, 0, 0.6]) oval(ctx, Math.sin(a) * 12, -18 - Math.cos(a) * 4, 3.2, 8, a); }
  if (id === "boiled") for (let i = 0; i < 2; i++) { const q = (t * 0.4 + i / 2) % 1; line(ctx, `rgba(255,255,255,${0.7 * Math.sin(Math.PI * q)})`, 3, -8 + i * 16, -14 - q * 12, -4 + i * 16, -19 - q * 12, -8 + i * 16, -24 - q * 12); }
}
function powder(ctx, id) {
  const bag = (x, c, letter) => { ctx.fillStyle = tone(c, -0.25); rr(ctx, x - 13, -17, 26, 38, 4); ctx.fill(); ctx.fillStyle = c; rr(ctx, x - 13, -17, 26, 35, 4); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(x - 13, -12, 26, 2); ctx.fillStyle = "#fff"; oval(ctx, x, 3, 9); txt(ctx, letter, x, 3.6, { size: 11, weight: 800, align: "center", color: tone(c, -0.35) }); };
  if (id === "agar") bag(0, "#2c8f72", "A"); else if (id === "gelatin") bag(0, "#c4487a", "G"); else { bag(-9, "#c4487a", "G"); bag(9, "#c4487a", "G"); }
}
function dropper(ctx, full = 1) {
  ctx.fillStyle = "#4a2a20"; rr(ctx, -9, -66, 18, 26, 8); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.3)"; oval(ctx, -3, -56, 2.4, 7);
  ctx.fillStyle = "rgba(225,240,248,.85)"; ctx.beginPath(); ctx.moveTo(-6, -40); ctx.lineTo(6, -40); ctx.lineTo(6, -14); ctx.lineTo(2, 0); ctx.lineTo(-2, 0); ctx.lineTo(-6, -14); ctx.closePath(); ctx.fill();
  if (full) { ctx.fillStyle = "#b8741f"; ctx.beginPath(); ctx.moveTo(-5, -30); ctx.lineTo(5, -30); ctx.lineTo(5, -14); ctx.lineTo(1.6, -1); ctx.lineTo(-1.6, -1); ctx.lineTo(-5, -14); ctx.closePath(); ctx.fill(); }
  ctx.strokeStyle = "#5c7f92"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-6, -40); ctx.lineTo(-6, -14); ctx.lineTo(-2, 0); ctx.lineTo(2, 0); ctx.lineTo(6, -14); ctx.lineTo(6, -40); ctx.stroke();
}
function bowl(ctx, w, color, fill) {
  ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(0, 0, w * 0.46, w * 0.2, 0, Math.PI, 0); ctx.fill(); oval(ctx, 0, 0, w * 0.46, w * 0.09);
  ctx.fillStyle = grad(ctx, 0, w * 0.4, color, tone(color, -0.35)); ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.quadraticCurveTo(0, w * 0.17, w / 2, 0); ctx.quadraticCurveTo(w * 0.44, w * 0.34, w * 0.2, w * 0.38); ctx.lineTo(-w * 0.2, w * 0.38); ctx.quadraticCurveTo(-w * 0.44, w * 0.34, -w / 2, 0); ctx.fill();
}

// ---------- layout ----------
let G = null; // the last layout drawn, for the glide of things between frames
const MODES = { 1: ["fit", "feed"], 2: ["tube", "tube", "ruler"], 3: ["ruler", "ruler", "ruler"], 4: ["load", "load", "load"], 5: ["rack", "tile", "tile"], 6: ["jelly", "jelly"] };
const modeOf = s => MODES[s.job][s.step];
/** The answers lie on the counter until one is picked; only then do the tools come out. */
const choosing = s => !s.guess && stepOf(s).options.length > 0 && !stepOf(s).flag && !stepOf(s).puzzle;

function geo(view, s) {
  const { w, h } = view, small = w < 560 || h < 560, pad = small ? 4 : 12, mode = modeOf(s);
  const railH = small ? 30 : 64, footH = small ? 13 : 18;
  const bub = { x: pad, y: railH + 1, w: w - 2 * pad, h: small ? 78 : 104 };
  const strip = { x: pad, w: w - 2 * pad, h: small ? 64 : 126 }; strip.y = h - footH - strip.h - (small ? 1 : 4);
  const A = { x: pad, y: bub.y + bub.h + (small ? 4 : 10), w: w - 2 * pad };
  strip.y = Math.min(strip.y, A.y + 1.15 * A.w); // a tall stage gets a deeper counter, not a stretched tray
  A.h = strip.y - (small ? 7 : 16) - A.y;
  const g = { w, h, small, pad, railH, bub, strip, A, mode, foot: { y: h - footH, h: footH }, cx: A.x + A.w / 2 };
  const third = strip.w / 3;
  g.kb = small ? 0.76 : Math.min(third / 135, 1.55); g.rim = strip.y + (small ? 11 : 26);
  g.baths = BATH_IDS.map((id, i) => ({ id, x: strip.x + i * third, y: strip.y - (small ? 26 : 50), w: third, h: strip.h + (small ? 26 : 50), cx: strip.x + (i + 0.5) * third }));
  if (mode === "fit") {
    g.k = Math.min(A.w / 450, (A.h - (small ? 16 : 34)) / 212); g.ex = g.cx; g.ey = A.y + A.h - (small ? 5 : 16) - 82 * g.k;
    g.row = A.y + (small ? 7 : 18) + 23 * g.k; g.ey = Math.min(g.ey, g.row + 250 * g.k); // on a tall stage the enzyme stays within reach
  }
  if (mode === "feed") { g.k = Math.min(A.w / 490, (A.h - (small ? 26 : 50)) / 176); g.ex = g.cx; g.ey = Math.min(A.y + A.h - (small ? 8 : 22) - 84 * g.k, A.y + A.h / 2 + 90 * g.k); }
  if (mode === "tube" || mode === "load") {
    const f = mode === "tube" ? 0.58 : 0.47;
    g.left = { x: A.x, y: A.y, w: A.w * f - (small ? 2 : 5), h: A.h }; g.right = { x: A.x + A.w * f + (small ? 2 : 5), y: A.y, w: A.w * (1 - f) - (small ? 2 : 5), h: A.h };
  }
  if (mode === "load") {
    const R = g.right; g.plot = { x: R.x + (small ? 28 : 54), y: R.y + (small ? 24 : 48) }; g.plot.w = R.x + R.w - (small ? 9 : 22) - g.plot.x; g.plot.h = R.y + R.h - (small ? 27 : 54) - g.plot.y;
    g.X = v => g.plot.x + (g.plot.w * v) / 42; g.top = s.step === 1 ? 450 : 300; g.Y = v => g.plot.y + g.plot.h * (1 - v / g.top);
  }
  if (mode === "ruler") {
    const homes = stepOf(s).puzzle ? (small ? 29 : 50) : 0, side = small ? 88 : 230, r = s.job === 3 ? RANGE.pH : RANGE.setT;
    g.homes = homes; g.range = r; g.key = s.job === 3 ? "pH" : "setT";
    g.paper = { x: A.x, y: A.y + homes, w: A.w - side - (small ? 4 : 10), h: A.h - homes }; g.side = { x: A.x + A.w - side, y: A.y + homes, w: side, h: A.h - homes };
    g.plot = { x: A.x + (small ? 31 : 62), y: g.paper.y + (small ? 21 : 44) }; g.plot.w = g.paper.x + g.paper.w - (small ? 12 : 26) - g.plot.x; g.plot.h = g.paper.y + g.paper.h - (small ? 5 : 10) - g.plot.y;
    g.X = v => g.plot.x + (g.plot.w * (v - r.min)) / (r.max - r.min); g.Y = v => g.plot.y + g.plot.h * (1 - v);
  }
  if (mode === "rack" || mode === "tile") { g.col = i => A.x + (A.w * (i - 0.5)) / 4; g.kt = small ? 0.78 : Math.min(1.9, (A.h * 0.5) / 100); g.well = { r: Math.min(A.w / 11.5, A.h * 0.17), y: A.y + A.h * (small ? 0.24 : 0.25) }; }
  if (mode === "jelly") {
    const a = A.w * (small ? 0.29 : 0.3), b = A.w * (small ? 0.31 : 0.29);
    g.left = { x: A.x, y: A.y, w: a, h: A.h }; g.right = { x: A.x + A.w - b, y: A.y, w: b, h: A.h };
    g.mid = { x: A.x + a + (small ? 3 : 8), y: A.y, w: A.w - a - b - (small ? 6 : 16), h: A.h }; g.kj = Math.min(g.mid.w / 170, (A.h - (small ? 62 : 130)) / 134);
    g.mould = { x: g.mid.x + g.mid.w / 2, y: g.mid.y + g.mid.h - (small ? 35 : 72) - 62 * g.kj };
  }
  return g;
}
const figures = g => JOB_IDS.map((id, i) => { const d = g.small ? 27.5 : 58; return { id, x: g.w - (g.small ? 16 : 40) - (5 - i) * d, y: g.small ? 14 : 29, r: g.small ? 13.5 : 27 }; });

/** Buttons drawn in the scene. Each does an action that is also in the panel. */
function pills(s, g) {
  const has = new Map(actions(s).map(a => [a.id, a])), { A, strip, small } = g, out = [], h = small ? 28 : 44;
  const add = (id, x, y, w, o = {}) => { const a = has.get(id); if (a) out.push({ h, ...a, id, x: x - w / 2, y: y - (o.h ?? h) / 2, w, ...o }); };
  add("next", g.bub.x + g.bub.w - (small ? 38 : 92), g.bub.y + g.bub.h / 2, small ? 66 : 164, { h: small ? 40 : 50, label: small ? "Tiếp ▸" : `${has.get("next")?.label} ▸` });
  if (choosing(s)) {
    const gap = small ? 4 : 14, w = (strip.w - 2 * gap) / 3;
    for (let i = 0; i < 3; i++) add(`g${i + 1}`, strip.x + w / 2 + i * (w + gap), strip.y + strip.h / 2, w, { h: strip.h - (small ? 4 : 20), kind: "choice", n: i + 1 });
    return out;
  }
  if (g.mode === "feed") add("auto", strip.x + strip.w - (small ? 58 : 130), strip.y + strip.h / 2, small ? 108 : 230, { h: small ? 44 : 56 });
  if (g.mode === "tube") add("fresh", g.right.x + (small ? 39 : 106), g.right.y + g.right.h - (small ? 17 : 32), small ? 70 : 192, { label: small ? "Ống mới" : "Lấy ống enzyme mới" });
  if (stepOf(s).puzzle) for (let i = 0; i < 3; i++) { const gap = small ? 4 : 12, w = (A.w - 2 * gap) / 3; add(`g${i + 1}`, A.x + w / 2 + i * (w + gap), A.y + (small ? 13 : 21), w, { h: small ? 26 : 42 }); }
  if (g.mode === "load") add("g1", strip.x + strip.w * (small ? 0.72 : 0.7), strip.y + strip.h / 2, small ? 172 : 280, { h: small ? 44 : 56 });
  if (g.mode === "rack") {
    const y = A.y + (small ? 12 : 30) + 100 * g.kt + (small ? 26 : 52);
    add("fill-water", g.col(4), y, small ? 80 : 178, { h: small ? 23 : 38, label: "+ nước cất" }); add("fill-amylase", g.col(4), y + (small ? 26 : 45), small ? 80 : 178, { h: small ? 23 : 38, label: "+ amylase" });
    add("wait", small ? A.x + A.w * 0.375 : g.cx, g.rim - (small ? 60 : 106), small ? 150 : 240, { h: small ? 30 : 48 });
  }
  if (g.mode === "tile") add("wait", A.x + A.w * (small ? 0.74 : 0.72), g.rim - (small ? 54 : 104), small ? 150 : 240, { h: small ? 27 : 48 });
  if (g.mode === "jelly") for (const id of ["chill", "empty"]) add(id, g.mid.x + g.mid.w / 2, A.y + A.h - (small ? 17 : 36), small ? g.mid.w - 4 : Math.min(250, g.mid.w - 20), { h: small ? 30 : 50, label: id === "empty" ? "Rửa khuôn" : "Cất tủ lạnh 4 giờ" });
  return out;
}

/** Things that can be picked up: where they live, how big they are to the finger, where they may be put. */
function items(s, g) {
  const { A, strip, small } = g, open = !choosing(s) && s.guess > 0, out = [];
  if (g.mode === "fit") for (const [i, p] of ["S", "C", "P"].entries())
    out.push({ id: `try-${p}`, x: A.x + A.w * [0.175, 0.5, 0.825][i], y: g.row, w: 134 * g.k, h: 56 * g.k + (small ? 14 : 10), on: open, tap: `try-${p}`, drop: [{ id: `try-${p}`, x: g.ex - 105 * g.k, y: g.ey - 100 * g.k, w: 210 * g.k, h: 180 * g.k }] });
  if (g.mode === "feed" && s.fed < 100) out.push({ id: "feed", x: A.x + A.w * (small ? 0.14 : 0.145), y: g.ey - 6 * g.k, w: 130 * g.k, h: 150 * g.k, on: open, tap: "feed", drop: [{ id: "feed", x: g.ex - 105 * g.k, y: g.ey - 100 * g.k, w: 210 * g.k, h: 180 * g.k }] });
  if (choosing(s)) return out;
  const kt = small ? 0.62 : 1.2;
  if (g.mode === "tube") { const b = g.baths.find(q => q.id === s.bath); out.push({ id: "tube", x: b.cx, y: g.rim - 62 * kt, w: 40, h: 110 * kt, top: true, k: kt, on: open, drop: g.baths.map(q => ({ ...q })) }); }
  if (g.mode === "rack" || g.mode === "tile") for (const i of [1, 2, 3, 4]) {
    const b = g.baths.find(q => q.id === s[`bath${i}`]), mates = [1, 2, 3, 4].filter(j => s[`bath${j}`] === b?.id), step = 25 * g.kb;
    if (!b && g.mode === "tile") continue;
    out.push({ id: `t${i}`, x: b ? b.cx + (mates.indexOf(i) - (mates.length - 1) / 2) * step : g.col(i), y: b ? g.rim - 62 * kt : A.y + (small ? 12 : 30), w: b ? step + 4 : small ? 52 : 90, h: 104 * (b ? kt : g.kt), k: b ? kt : g.kt, top: true, on: canMove(s), drop: g.baths.map(q => ({ ...q, id: `t${i}-${q.id}` })) });
  }
  if (g.mode === "tile" && s.guess && actions(s).some(a => a.id.startsWith("drop"))) out.push({ id: "drop", x: A.x + A.w * 0.25, y: g.rim - (small ? 38 : 78), w: small ? 44 : 80, h: small ? 56 : 116, bottom: true, on: true, drop: wells(s, g).filter(q => !q.read) });
  if (g.mode === "load" && s.guess) {
    out.push({ id: "scoop", x: strip.x + strip.w * (s.step ? 0.2 : small ? 0.24 : 0.27), y: strip.y + strip.h * 0.42, w: small ? 104 : 190, h: strip.h, on: s.S < MAX_S, tap: "scoop", drop: [{ id: "scoop", ...g.left }] });
    if (s.step === 2) { out[out.length - 1].on = s.I > 0 && s.S < MAX_S; out.push({ id: "inhibit", x: strip.x + strip.w * 0.8, y: strip.y + strip.h * 0.42, w: small ? 104 : 190, h: strip.h, on: !s.I, tap: "inhibit", drop: [{ id: "inhibit", ...g.left }] }); }
    if (s.step === 1) out.push({ id: "jar", x: strip.x + strip.w * 0.8, y: strip.y + strip.h * 0.42, w: small ? 104 : 190, h: strip.h, on: s.E < MORE_E, tap: "jar", drop: [{ id: "jar", ...g.left }] });
  }
  if (g.mode === "jelly" && s.guess) {
    const list = [...Object.keys(FRUITS).map(f => `fruit-${f}`), ...powdersOf(s).map(p => `powder-${p}`)], w = strip.w / list.length;
    const zone = { x: g.mid.x, y: g.mid.y, w: g.mid.w, h: g.mid.h };
    list.forEach((id, i) => out.push({ id, x: strip.x + (i + 0.5) * w, y: strip.y + strip.h * (small ? 0.38 : 0.4), w: w - 3, h: strip.h, used: s.fruit === id.slice(6) || s.powder === id.slice(7), on: !s.served, tap: id, drop: [{ id, ...zone }] }));
  }
  return out;
}
const wells = (s, g) => [1, 2, 3, 4].map(i => ({ id: `drop${i}`, i, x: g.col(i) - g.well.r * 1.25, y: g.well.y - g.well.r * 1.3, w: g.well.r * 2.5, h: g.well.r * 2.6, cx: g.col(i), cy: g.well.y, read: s.read.includes(i) }));
const slider = (s, g) => (g.mode === "ruler" && canMeasure(s) ? { id: "ruler", x: g.plot.x - 22, y: g.strip.y - 6, w: g.plot.w + 44, h: g.strip.h + 6 } : g.mode === "load" && !s.guess ? { id: "flag", x: g.plot.x, y: g.plot.y - 14, w: g.plot.w + 8, h: g.plot.h + 28 } : null);
const boxOf = (it, p = it) => ({ x: p.x - it.w / 2, y: it.top ? p.y - 6 : it.bottom ? p.y - it.h : p.y - it.h / 2, w: it.w, h: it.h });
/** Where a thing is drawn right now: in the hand, or gliding to its place. */
const spot = (s, it) => (s._drag?.id === it.id && s._drag.moved ? { x: s._drag.x - s._drag.ox, y: s._drag.y - s._drag.oy } : s._at?.[it.id] ?? it);

// ---------- what the learner does ----------
const LASTS = { "try-S": 2.5, "try-C": 1.25, "try-P": 1.25, feed: 1.35, auto: 5.5, wait: 2.6, chill: 2.6, scoop: 0.45, jar: 0.5, inhibit: 0.5 };
const lasts = (s, id) => (id === "wait" && waitProblem(s) ? 0 : LASTS[id]) ?? (/^drop\d$/.test(id) ? 0.8 : 0);

function wake(s) {
  if (s._clock != null) return;
  s._clock = 0; s._ph = 0; s._wob = 0; s._at = {}; s._loose = []; s._pop = {}; s._tone = 9; s._scene = `${s.job}.${s.step}`;
}
/** Another step or job is on the table: forget what was in the air. */
function turn(s) {
  const now = `${s.job}.${s.step}`;
  if (s._scene === now) return;
  s._scene = now; s._b = null; s._drag = null; s._at = {}; s._loose = []; s._pop = {}; s._pick = 0; s._tone = 0;
}
function report(s, api, events) {
  const before = s._scene;
  turn(s);
  if (events.length || before !== s._scene) s._tone = 0;
  if (events.some(e => e.name === "job-done")) s._party = { t: 0, job: s.job };
  api.sync();
  for (const e of events) SEND[e.name](api, e.data);
}
/** The events of model.js by name, each with its kind written out. */
const SEND = {
  guessed(api, d) { api.emit("guessed", d, "action"); },
  "piece-offered"(api, d) { api.emit("piece-offered", d, "action"); },
  "tube-moved"(api, d) { api.emit("tube-moved", d, "action"); },
  denatured(api, d) { api.emit("denatured", d, "action"); },
  "new-enzyme"(api, d) { api.emit("new-enzyme", d, "action"); },
  "tube-placed"(api, d) { api.emit("tube-placed", d, "action"); },
  "control-filled"(api, d) { api.emit("control-filled", d, "action"); },
  "rate-measured"(api, d) { api.emit("rate-measured", d, "result"); },
  "guess-checked"(api, d) { api.emit("guess-checked", d, "result"); },
  "plan-checked"(api, d) { api.emit("plan-checked", d, "result"); },
  "iodine-read"(api, d) { api.emit("iodine-read", d, "result"); },
  "jelly-checked"(api, d) { api.emit("jelly-checked", d, "result"); },
  "job-done"(api, d) { api.emit("job-done", d, "goal"); },
  "all-done"(api, d) { api.emit("all-done", d, "goal"); },
};
/** The one way to do an action, from the scene and from the panel. Slow ones are shown first and count at their end. */
function perform(s, api, id, from) {
  wake(s);
  if (s._b || !actions(s).some(a => a.id === id)) return;
  const dur = lasts(s, id);
  if (dur) { s._b = { id, t: 0, dur, from }; api.sync(); return; }
  report(s, api, act(s, id) ?? []);
}
function place(s, api, i, id) {
  if (!canMove(s) || s[`bath${i}`] === id) return;
  s[`bath${i}`] = id; s._pick = 0;
  if (s.last === "plan") s.last = "";
  placed(s, api, i);
}
const placed = (s, api, i) => report(s, api, [{ name: "tube-placed", data: { tube: i, temperature: BATHS[s[`bath${i}`]]?.T ?? 25 }, kind: "action" }]);
const openJob = (s, api, id) => { wake(s); begin(s, id); s._scene = ""; report(s, api, []); api.emit("param", { key: "job", value: s.job }, "param"); };

function press(p, s, api, view) {
  wake(s);
  const g = geo(view, s), f = figures(g).find(q => Math.hypot(p.x - q.x, p.y - q.y) < q.r + 2);
  if (f) { openJob(s, api, f.id); return false; }
  if (s._b) return false;
  const pad = g.small ? 4 : 2, b = pills(s, g).find(q => inside(p, q, pad));
  if (b) { perform(s, api, b.id); return false; }
  const sl = slider(s, g);
  if (sl && inside(p, sl)) { s._drag = { id: sl.id, slide: true, moved: true }; drag(p, s, api, view); return true; }
  const hit = items(s, g).filter(it => it.on && (inside(p, boxOf(it, spot(s, it)), g.small ? 5 : 3) || inside(p, boxOf(it)))).sort((a, c) => Math.abs(a.x - p.x) - Math.abs(c.x - p.x))[0];
  if (hit) { const o = spot(s, hit); s._drag = { id: hit.id, x: p.x, y: p.y, ox: p.x - o.x, oy: p.y - o.y, sx: p.x, sy: p.y }; return true; }
  const bathHit = g.baths.find(q => inside(p, q));
  if (bathHit && g.mode === "tube") perform(s, api, bathHit.id);
  else if (bathHit && s._pick && canMove(s)) place(s, api, s._pick, bathHit.id);
  else if (g.mode === "tile") { const q = wells(s, g).find(o => inside(p, o)); if (q) perform(s, api, q.id); }
  return false;
}
function drag(p, s, api, view) {
  const d = s._drag, g = geo(view, s);
  if (!d) return;
  if (d.slide) {
    if (d.id === "flag") s.flag = snap((1 - (p.y - g.plot.y) / g.plot.h) * g.top, RANGE.flag);
    else s[g.key] = snap(g.range.min + ((p.x - g.plot.x) / g.plot.w) * (g.range.max - g.range.min), g.range);
    api.sync();
    return;
  }
  d.x = p.x; d.y = p.y;
  if (Math.hypot(p.x - d.sx, p.y - d.sy) > 5) d.moved = true;
}
/** The place that would take what is in the hand. */
function aim(s, g) {
  const d = s._drag, it = d && !d.slide && items(s, g).find(q => q.id === d.id);
  if (!it || !d.moved) return null;
  return it.drop.find(q => inside({ x: d.x, y: d.y }, q, g.small ? 6 : 4)) ?? it.drop.find(q => inside({ x: d.x - d.ox, y: d.y - d.oy }, q)) ?? null;
}
function drop(p, s, api, view) {
  const d = s._drag, g = geo(view, s);
  if (!d) return;
  if (d.slide) {
    s._drag = null;
    if (d.id === "ruler") report(s, api, measure(s) ?? []); else api.emit("param", { key: "flag", value: s.flag }, "param");
    return;
  }
  const it = items(s, g).find(q => q.id === d.id), to = aim(s, g), from = { x: d.x - d.ox, y: d.y - d.oy };
  s._drag = null;
  if (!it) return;
  if (!d.moved) { if (it.tap) perform(s, api, it.tap, spot(s, it)); else if (/^t\d$/.test(it.id)) s._pick = s._pick === Number(it.id[1]) ? 0 : Number(it.id[1]); return; }
  s._at[it.id] = from;
  if (!to) return;
  if (/^t\d-/.test(to.id)) place(s, api, Number(to.id[1]), to.id.slice(3)); else if (to.id !== s.bath || g.mode !== "tube") perform(s, api, to.id, from);
}

function tick(s, dt, api) {
  wake(s); turn(s);
  s._clock += dt; s._tone += dt;
  if (s._party && (s._party.t += dt) > 3) s._party = null;
  if (heat(s, dt)) report(s, api, afterLog(s));
  if (s._b && (s._b.t += dt) >= s._b.dur) { const { id } = s._b; s._b = null; s._at = {}; s._pop[id] = 0; report(s, api, act(s, id) ?? []); }
  for (const k in s._pop) s._pop[k] += dt;
  const hot = s.job === 2 && s.step < 2, f = hot ? tempFactor(s.temp) : 1, sat = hot ? 0.9 : saturation(s);
  s._ph += (dt * K_CAT * f * sat) / 60;
  s._wob += dt * (hot ? clamp(0.12 + (0.88 * s.temp) / 37, 0.12, 2.4) : 1);
  const E = s.job === 4 ? s.E : START_E, whole = hot ? Math.round(E * s.alive) : E;
  for (let i = 0; i < E; i++) s._loose[i] = clamp((s._loose[i] ?? (i < whole ? 0 : 1)) + (i < whole ? -dt * 3 : dt * 1.1), 0, 1);
  if (!G) return;
  for (const it of items(s, G)) {
    const a = (s._at[it.id] ??= { x: it.x, y: it.y }), q = 1 - Math.exp(-11 * dt);
    a.x += (it.x - a.x) * q; a.y += (it.y - a.y) * q;
  }
}

// ---------- frame: rail, speech bubble, buttons ----------
function drawPill(ctx, s, g, b) {
  const hot = s._hover && inside(s._hover, b), busy = !!s._b, up = hot && !busy ? -1.5 : 0;
  if (b.kind === "choice") {
    card(ctx, b.x, b.y + up, b.w, b.h, g.small ? 9 : 16, hot ? "#fff" : PAPER, g.small ? 3 : 6);
    ctx.setLineDash([g.small ? 4 : 7, g.small ? 3 : 5]); ctx.lineWidth = g.small ? 1.2 : 2; ctx.strokeStyle = hot ? PINK : "#d8a867"; rr(ctx, b.x + 3, b.y + 3 + up, b.w - 6, b.h - 6, g.small ? 7 : 13); ctx.stroke(); ctx.setLineDash([]);
    const r = g.small ? 8.5 : 16, wide = !g.small;
    dough(ctx, wide ? b.x + 32 : b.x + b.w / 2, wide ? b.y + b.h / 2 + up : b.y + 12 + up, r, r, ["#e2588f", "#2fa27a", "#3f86d6"][b.n - 1]);
    txt(ctx, String(b.n), wide ? b.x + 32 : b.x + b.w / 2, (wide ? b.y + b.h / 2 : b.y + 12) + 0.8 + up, { size: g.small ? 11 : 18, weight: 800, color: "#fff", align: "center" });
    if (wide) block(ctx, b.label, b.x + 58, b.y + 8 + up, b.w - 70, b.h - 16, { size: 18, min: 12, weight: 700 });
    else block(ctx, b.label, b.x + 5, b.y + 21 + up, b.w - 10, b.h - 25, { size: 11, min: 8.5, weight: 700, align: "center", lh: 1.16 });
    return;
  }
  const main = b.primary || b.group === "flow", pulse = main && !busy ? 0.5 + 0.5 * Math.sin((s._clock ?? 0) * 4) : 0;
  if (main) { ctx.fillStyle = `rgba(255,207,63,${0.35 * pulse})`; rr(ctx, b.x - 4, b.y - 4, b.w + 8, b.h + 8, b.h / 2 + 4); ctx.fill(); }
  ctx.save(); if (busy) ctx.globalAlpha = 0.55;
  card(ctx, b.x, b.y + up, b.w, b.h, Math.min(b.h / 2, 22), main ? grad(ctx, b.y, b.y + b.h, "#d93a80", "#b01c5c") : hot ? "#fff" : PAPER, 3);
  if (!main) { ctx.lineWidth = 1.4; ctx.strokeStyle = PINK; rr(ctx, b.x + 0.7, b.y + 0.7 + up, b.w - 1.4, b.h - 1.4, Math.min(b.h / 2, 22)); ctx.stroke(); }
  txt(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 0.5 + up, { size: g.small ? 11.5 : 16.5, weight: 700, color: main ? "#fff" : PINK, align: "center", maxW: b.w - (g.small ? 10 : 22) });
  ctx.restore();
}
function drawRail(ctx, s, g) {
  const k = g.small ? 0.62 : 1.18;
  const y = g.small ? 27 : 60;
  ctx.fillStyle = "#8a5426"; rr(ctx, figures(g)[0].x - (g.small ? 16 : 34), y - 1, g.w, g.small ? 4 : 7, 2); ctx.fill();
  for (const f of figures(g)) {
    const done = s.finished.includes(f.id), here = s.job === f.id, hot = s._hover && Math.hypot(s._hover.x - f.x, s._hover.y - f.y) < f.r;
    const born = s._party?.job === f.id ? Math.min(1, s._party.t * 1.6) : 1, bob = here ? Math.sin(s._clock * 2.4) * (g.small ? 0.6 : 1.4) : 0;
    line(ctx, "#c99a55", g.small ? 1.6 : 3, f.x, f.y + 4, f.x, y);
    if (here) { ctx.fillStyle = "rgba(255,252,235,.95)"; oval(ctx, f.x, f.y + bob, f.r); ctx.lineWidth = g.small ? 1.6 : 2.8; ctx.strokeStyle = PINK; ctx.beginPath(); ctx.arc(f.x, f.y + bob, f.r, 0, TAU); ctx.stroke(); }
    at(ctx, f.x, f.y + bob, k * (hot ? 1.08 : 1) * (done ? 0.6 + 0.4 * ease(born) : 1), () => {
      if (done) at(ctx, 0, 1.5, 0.87, () => FIGURES[f.id](ctx)); else { dough(ctx, 0, 0, 14, 14, here ? "#f0b6cf" : "#ecd2a6"); txt(ctx, String(f.id), 0, 1, { size: 16, weight: 800, align: "center", color: here ? "#8c1549" : SOFT }); }
    }, done && born < 1 ? (1 - born) * 5 : 0);
    if (done) { const r = g.small ? 5.5 : 9; ctx.fillStyle = GOOD; oval(ctx, f.x + f.r * 0.66, f.y + f.r * 0.62, r); txt(ctx, "✓", f.x + f.r * 0.66, f.y + f.r * 0.62 + 0.5, { size: r * 1.35, weight: 800, color: "#fff", align: "center" }); }
  }
  const room = figures(g)[0].x - (g.small ? 42 : 100);
  if (g.small) txt(ctx, `${s.job}. ${JOBS[s.job].name}`, 24, 15, { size: 15, weight: 800, halo: "rgba(255,244,214,.9)", maxW: room });
  else { txt(ctx, "Gánh tò he của cô Nga", 84, 19, { size: 13.5, weight: 700, color: "#6b3a12", halo: "rgba(255,240,200,.75)" }); txt(ctx, `Việc ${s.job}. ${JOBS[s.job].name}`, 84, 42, { size: 24, weight: 800, halo: "rgba(255,244,214,.9)", maxW: room - 30 }); }
}
function drawBubble(ctx, s, g, list) {
  const b = g.bub, m = message(s), next = list.find(p => p.id === "next"), ax = b.x + (g.small ? 19 : 48), edge = { good: GOOD, warn: WARN, ask: PINK, do: "#d8a867" }[m.tone];
  card(ctx, b.x + (g.small ? 32 : 84), b.y, b.w - (g.small ? 32 : 84), b.h, g.small ? 10 : 18, PAPER, g.small ? 3 : 6);
  ctx.lineWidth = g.small ? 1.6 : 2.6; ctx.strokeStyle = edge; rr(ctx, b.x + (g.small ? 33 : 85.5), b.y + 1, b.w - (g.small ? 34 : 87), b.h - 2, g.small ? 9.5 : 17); ctx.stroke();
  ctx.fillStyle = PAPER; const y = b.y + b.h * 0.56; poly(ctx, b.x + (g.small ? 35 : 88), y - 7, b.x + (g.small ? 25 : 70), y + 1, b.x + (g.small ? 35 : 88), y + 8);
  at(ctx, ax - (g.small ? 1 : 0), b.y + b.h * 0.5 + Math.sin(s._clock * 1.7) * 0.8, g.small ? 0.6 : 1.28, () => seller(ctx, m.tone === "good" ? "good" : m.tone === "warn" ? "warn" : "", s._clock));
  const x = b.x + (g.small ? 42 : 100), w = (next ? next.x : b.x + b.w) - x - (g.small ? 6 : 14), sign = { good: "✓", warn: s.judged ? "✕" : "!", ask: "?", do: "" }[m.tone], r = g.small ? 0 : 15;
  if (sign && !g.small) { ctx.fillStyle = edge; oval(ctx, x + r, b.y + b.h / 2, r); txt(ctx, sign, x + r, b.y + b.h / 2 + 1, { size: 19, weight: 800, color: "#fff", align: "center" }); }
  if (sign && g.small) { ctx.fillStyle = edge; oval(ctx, b.x + 31, b.y + 5, 7.5); txt(ctx, sign, b.x + 31, b.y + 5.5, { size: 10.5, weight: 800, color: "#fff", align: "center" }); }
  const left = sign && !g.small ? 2 * r + 12 : 0;
  ctx.save(); ctx.globalAlpha = 0.25 + 0.75 * ease(s._tone / 0.25);
  block(ctx, m.text, x + left, b.y + (g.small ? 4 : 7), w - left, b.h - (g.small ? 8 : 14), { size: g.small ? 13 : 19, min: 9, weight: 600, lh: g.small ? 1.24 : 1.3 });
  ctx.restore();
}
const FOOT = {
  1: ["Vẽ phóng to, không theo tỉ lệ. Đoạn 4 mắt xích thay cho chuỗi dài hàng trăm mắt xích; enzyme thật làm nhanh hơn thế này nhiều.", "Vẽ phóng to, không theo tỉ lệ. Enzyme thật cắt nhanh hơn nhiều."],
  2: ["Con số minh hoạ, lấy hoạt tính ở 37 °C là 100 %. Khay vẽ 6 phân tử đại diện, cơ chất luôn dư. Thời gian được rút ngắn.", "Con số minh hoạ, 37 °C là 100 %. Thời gian được rút ngắn."],
  3: ["Con số minh hoạ: ở 37 °C, pH tối ưu là 100 %. Mỗi lần thả ống là một ống mới, đo trong thời gian ngắn.", "Con số minh hoạ, ở 37 °C. Mỗi lần thả là một ống mới."],
  4: ["Con số minh hoạ: mỗi enzyme cắt nhiều nhất 40 chuỗi mỗi phút. Cơ chất được bù liên tục nên lượng trong khay không giảm.", "Minh hoạ: mỗi enzyme cắt nhiều nhất 40 chuỗi mỗi phút."],
  5: ["Kết quả minh hoạ. Làm thật: thầy cô đun nước sôi; đeo kính và găng, không nếm, không để iodine dây ra da. Giọt nóng mất màu xanh đen nên phải để nguội.", "Minh hoạ. Làm thật: thầy cô đun nước, đeo kính, không nếm, để nguội mới thử."],
  6: ["Mô hình minh hoạ, không theo tỉ lệ. Khi làm ở nhà, nhờ người lớn đun nước. Agar cũng phải nấu sôi cho tan rồi mới trộn.", "Mô hình minh hoạ. Ở nhà, nhờ người lớn đun nước và nấu agar."],
};

// ---------- scenes: one molecule ----------
/** A dashed hand-drawn arrow: where to take a thing the first time. */
function hint(ctx, s, g, x1, y1, x2, y2) {
  const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - (g.small ? 14 : 34), z = g.small ? 5 : 9, a = Math.atan2(y2 - my, x2 - mx);
  ctx.save(); ctx.globalAlpha = 0.65 + 0.35 * Math.sin(s._clock * 4); ctx.setLineDash(g.small ? [5, 4] : [9, 7]); ctx.lineDashOffset = -s._clock * 26;
  line(ctx, "#fff", g.small ? 4 : 7, x1, y1, mx, my, x2, y2); line(ctx, PINK, g.small ? 2.2 : 4, x1, y1, mx, my, x2, y2); ctx.setLineDash([]);
  ctx.fillStyle = PINK; poly(ctx, x2 + z * Math.cos(a), y2 + z * Math.sin(a), x2 + z * Math.cos(a + 2.3), y2 + z * Math.sin(a + 2.3), x2 + z * Math.cos(a - 2.3), y2 + z * Math.sin(a - 2.3)); ctx.restore();
}
const fresh = s => /^g\d$/.test(s.last) && !s._b && !s._drag;
const DOCK = { "try-S": 1, feed: 1, "try-C": 0, "try-P": 0 };
function drawDock(ctx, s, g) {
  const b = s._b, id = b && b.id in DOCK ? b.id : null, k = g.k, color = BODY[s.dough], q = id ? b.t / b.dur : 0, t = s._clock;
  const px = g.ex, py = g.ey - 22 * k, home = id && (items(s, g).find(i => i.id === id) ?? { x: px, y: py }), from = (id && b.from) || home;
  const drag = s._drag?.moved && !s._drag.slide ? s._drag : null, near = drag ? clamp(1 - Math.hypot(drag.x - drag.ox - px, drag.y - drag.oy - py) / (190 * k), 0, 1) : 0;
  let close = near * 0.25;
  if (id && DOCK[id]) close = q < 0.66 ? span(q, 0.2, 0.34) : 1 - span(q, 0.68, 0.8);
  const auto = b?.id === "auto";
  if (auto) close = 0.5 + 0.5 * Math.sin(t * 24);
  enzyme(ctx, px, g.ey + Math.sin(t * 1.4) * 1.2, k, color, { close });
  // what the painted lining is
  const s0 = g.small ? 10 : 15, lx = g.mode === "feed" ? px : px - (g.small ? 118 : 128) * k;
  if (g.mode === "fit") {
    txt(ctx, "trung tâm", px - 104 * k, g.ey - 14 * k - s0 * 0.6, { size: s0, weight: 700, align: "right", halo: "rgba(255,246,220,.9)" }); txt(ctx, "hoạt động", px - 104 * k, g.ey - 14 * k + s0 * 0.6, { size: s0, weight: 700, align: "right", halo: "rgba(255,246,220,.9)" });
    line(ctx, INK, g.small ? 1.2 : 2, px - 101 * k, g.ey - 14 * k, px - 40 * k, g.ey + 6 * k); ctx.fillStyle = INK; oval(ctx, px - 40 * k, g.ey + 6 * k, g.small ? 2 : 3.4);
    txt(ctx, "enzyme", px + 106 * k, g.ey + 22 * k - s0 * 0.6, { size: s0, weight: 700, halo: "rgba(255,246,220,.9)" }); txt(ctx, "amylase", px + 106 * k, g.ey + 22 * k + s0 * 0.6, { size: s0, weight: 700, halo: "rgba(255,246,220,.9)" });
  } else tag(ctx, "1 phân tử amylase", lx, g.ey + (g.small ? 60 : 66) * k, { size: s0 });
  const held = (x, y, rot, kind, part) => at(ctx, x, y, k, () => piece(ctx, kind, part), rot);
  if (id) {
    const kind = id === "feed" ? "S" : id[4];
    if (DOCK[id]) {
      const a = ease(span(q, 0, 0.2)), sep = ease(span(q, 0.62, 0.8)), out = ease(span(q, 0.78, 1));
      if (q < 0.62) held(lerp(from.x, px, a), lerp(from.y, py, a), 0, "S"); // the complex
      else for (const d of [-1, 1]) { ctx.save(); ctx.globalAlpha = g.mode === "fit" ? 1 - out * 0.9 : 1; const end = g.mode === "feed" ? { x: g.A.x + g.A.w * 0.86, y: g.ey - 6 * k } : { x: px + d * 120 * k, y: py - 60 * k }; held(lerp(px + d * (32 + 12 * sep) * k, end.x, out), lerp(py - 16 * k * sep, end.y, out) - Math.sin(out * Math.PI) * 26 * k, d * 0.18 * sep, "S", d < 0 ? 1 : 2); ctx.restore(); }
      if (q > 0.6 && q < 0.74) { const f = span(q, 0.6, 0.74); ctx.strokeStyle = `rgba(255,255,255,${1 - f})`; ctx.lineWidth = 3 * k; for (let i = 0; i < 8; i++) { const an = (i * TAU) / 8, r = (10 + 34 * f) * k; ctx.beginPath(); ctx.moveTo(px + r * Math.cos(an), py + r * Math.sin(an)); ctx.lineTo(px + (r + 10 * k) * Math.cos(an), py + (r + 10 * k) * Math.sin(an)); ctx.stroke(); } }
      const say = q < 0.62 ? "phức hợp enzyme – cơ chất" : "2 maltose";
      if (q > 0.24) tag(ctx, say, px, py - (g.small ? 38 : 44) * k - (g.small ? 5 : 10), { size: g.small ? 10.5 : 16, color: q < 0.62 ? PINK : GOOD });
    } else {
      const a = ease(span(q, 0, 0.28)), back = ease(span(q, 0.66, 1)), hit = q > 0.28 && q < 0.66 ? Math.sin(q * 90) * 3 * k : 0, up = kind === "C" ? 16 : 14;
      held(lerp(lerp(from.x, px, a), home.x, back) + hit, lerp(lerp(from.y, py - up * k, a), home.y, back), (kind === "C" ? 0.09 : -0.07) * a * (1 - back), kind);
      if (q > 0.28 && q < 0.7) tag(ctx, "✕ vướng, không khớp", px, py - (g.small ? 42 : 52) * k - (g.small ? 6 : 12), { size: g.small ? 11 : 17, color: WARN });
    }
  }
  if (auto) for (let i = 0; i < 6; i++) { const v = (t * 1.6 + i / 6) % 1; ctx.save(); ctx.globalAlpha = Math.sin(Math.PI * v); if (v < 0.5) held(lerp(g.A.x + g.A.w * 0.16, px, v * 2), lerp(g.ey, py, v * 2) - Math.sin(v * TAU) * 20 * k, 0, "S"); else held(lerp(px, g.A.x + g.A.w * 0.86, v * 2 - 1), lerp(py, g.ey, v * 2 - 1) - Math.sin((v - 0.5) * TAU) * 30 * k, 0.2, "S", 1); ctx.restore(); }
}
/** Chains cut so far, running up while the enzyme works on its own. */
const fedNow = s => (s._b?.id === "auto" ? Math.round(lerp(s.fed, 100, span(s._b.t / s._b.dur, 0.02, 0.96))) : s.fed);
function sceneFit(ctx, s, g) {
  const { A, k, small } = g;
  tray(ctx, g, A.x, A.y, A.w, A.h);
  for (const it of items(s, g)) {
    const p = it.id[4], home = it, busy = s._b?.id === it.id, held = s._drag?.id === it.id && s._drag.moved, tried = s.tried.includes(p);
    ctx.fillStyle = "rgba(110,62,20,.16)"; rr(ctx, home.x - 70 * k, home.y - 24 * k, 140 * k, 48 * k, 20 * k); ctx.fill();
    if (p !== "C" || !s._b) txt(ctx, PIECES[p].name + (tried ? (p === "S" ? "  ✓" : "  ✕") : ""), home.x, home.y + 24 * k + (small ? 9 : 14), { size: small ? 11.5 : 17, weight: 800, align: "center", halo: "rgba(255,246,220,.92)", color: tried ? (p === "S" ? GOOD : WARN) : INK });
    if (busy || held) continue;
    const o = spot(s, it), hot = it.on && s._hover && inside(s._hover, boxOf(it));
    at(ctx, o.x, o.y - (hot ? 3 : 0) + (it.on ? Math.sin(s._clock * 2 + home.x) * 1.2 : 0), k * (hot ? 1.05 : 1), () => piece(ctx, p));
  }
  drawDock(ctx, s, g);
  if (fresh(s) && s.guess) hint(ctx, s, g, A.x + A.w * 0.175 + 30 * k, g.row + 34 * k + (small ? 8 : 14), g.ex - 22 * k, g.ey - 34 * k);
  const d = items(s, g).find(it => s._drag?.id === it.id && s._drag.moved);
  if (d) { const o = spot(s, d); at(ctx, o.x + 4, o.y + 7, k * 1.06, () => { ctx.fillStyle = "rgba(70,30,5,.22)"; rr(ctx, -66, -14, 132, 34, 16); ctx.fill(); }); at(ctx, o.x, o.y, k * 1.06, () => piece(ctx, d.id[4])); }
}
function sceneFeed(ctx, s, g) {
  const { A, k, small } = g, n = fedNow(s), lx = A.x + A.w * (small ? 0.14 : 0.145), rx = A.x + A.w * (small ? 0.86 : 0.855), w = small ? 78 : 200, y = g.ey + (small ? 34 : 40) * k;
  tray(ctx, g, A.x, A.y, A.w, A.h);
  const heap = (x, many, draw) => { for (let i = 0; i < many; i++) { const row = i < 5 ? 0 : i < 9 ? 1 : i < 12 ? 2 : 3, col = i - [0, 5, 9, 12][row], cnt = [5, 4, 3, 2][row]; draw(x + (col - (cnt - 1) / 2) * w * 0.17, y - (4 + row * 8) * (w / 100), rnd(i, 8) * 1.2 - 0.6); } };
  const left = 100 - n;
  heap(lx, Math.min(14, Math.ceil(left / 7.2)), (x, Y, a) => crumb(ctx, x, Y, w * 0.045, a));
  heap(rx, Math.min(14, Math.ceil(n / 7.2)), (x, Y, a) => crumb(ctx, x, Y, w * 0.045, a, 2));
  at(ctx, lx, y, 1, () => bowl(ctx, w, "#2b8f86", "rgba(0,0,0,0)")); at(ctx, rx, y, 1, () => bowl(ctx, w, "#d5487f", "rgba(0,0,0,0)"));
  const size = small ? 10 : 16;
  txt(ctx, `${left} tinh bột`, lx, y + w * 0.225, { size, weight: 800, color: "#fff", align: "center", maxW: w * 0.8 }); txt(ctx, `${2 * n} maltose`, rx, y + w * 0.225, { size, weight: 800, color: "#fff", align: "center", maxW: w * 0.8 });
  drawDock(ctx, s, g);
  const it = items(s, g)[0];
  if (it?.on && !s._b) { const o = spot(s, it), held = s._drag?.id === "feed" && s._drag.moved; at(ctx, held ? o.x : lx, held ? o.y : y - (small ? 52 : 96) * (w / 200) * 1.6 + Math.sin(s._clock * 2.4) * 3, k * (held ? 1.05 : 0.86), () => piece(ctx, "S")); }
}
/** Energy along the reaction, with and without the enzyme: same start, same end, a lower hill. */
function drawHills(ctx, s, g) {
  const b = g.strip, sm = g.small;
  card(ctx, b.x, b.y, b.w, b.h, sm ? 9 : 14, PAPER, 3);
  const half = b.w / 2, t = (s._clock * 0.32) % 1;
  for (const e of [0, 1]) {
    const x0 = b.x + e * half + (sm ? 8 : 24), w = half * (sm ? 0.52 : 0.55), y0 = b.y + b.h * 0.62, y1 = b.y + b.h * 0.84, top = b.y + b.h * (e ? 0.42 : 0.1);
    const Y = q => (q < 0.5 ? lerp(y0, top, ease(q * 2)) : lerp(top, y1, ease(q * 2 - 1)));
    ctx.beginPath(); ctx.moveTo(x0, b.y + b.h - 4); for (let i = 0; i <= 40; i++) ctx.lineTo(x0 + (w * i) / 40, Y(i / 40)); ctx.lineTo(x0 + w, b.y + b.h - 4); ctx.closePath(); ctx.fillStyle = e ? "#bfe3cf" : "#f3cfa3"; ctx.fill();
    ctx.beginPath(); for (let i = 0; i <= 40; i++) ctx.lineTo(x0 + (w * i) / 40, Y(i / 40)); ctx.strokeStyle = e ? GOOD : "#b0601c"; ctx.lineWidth = sm ? 1.8 : 3; ctx.setLineDash(e ? [] : [6, 4]); ctx.stroke(); ctx.setLineDash([]);
    const q = e ? t : 0.3 * Math.abs(Math.sin(t * TAU)), r = sm ? 4 : 8; dough(ctx, x0 + w * q, Y(q) - r, r, r, "#e2588f");
    block(ctx, e ? "Có enzyme: đồi năng lượng hoạt hoá thấp, vượt qua dễ" : "Không có enzyme: đồi cao, hiếm khi vượt qua", x0 + w + (sm ? 5 : 14), b.y + 4, half - w - (sm ? 16 : 46), b.h - 8, { size: sm ? 10 : 15, min: 8.5, weight: 700, color: e ? GOOD : "#8c4712" });
  }
}

// ---------- scenes: a crowd of molecules ----------
/** What is drawn keeps the numbers: each enzyme is busy for the share [S]/(K_m+[S]) of its time and lets go 40·f·share chains a minute. */
function crowd(ctx, s, g, b, { E, sat, S, color, taken = 0 }) {
  tray(ctx, g, b.x, b.y, b.w, b.h);
  const m = g.small ? 10 : 24, x0 = b.x + m, y0 = b.y + m + (g.small ? 13 : 24), w = b.w - 2 * m, h = b.h - 2 * m - (g.small ? 13 : 24), t = s._wob;
  let best = { k: 0 };
  for (let c = 2; c <= 6; c++) { const r = Math.ceil(E / c), k = Math.min(w / c / 238, h / r / 172); if (k > best.k) best = { c, r, k }; }
  const { c, r, k } = best, cr = Math.max(2.8, 8 * k);
  ctx.save(); rr(ctx, b.x + m * 0.8, b.y + m * 0.7, b.w - 1.6 * m, b.h - 1.5 * m, 10); ctx.clip();
  for (let i = 0; i < S; i++) { const a = rnd(i, 21) * TAU, x = x0 + ((rnd(i, 22) + 0.09 * Math.sin(t * (0.5 + rnd(i, 23)) + a)) * 0.94 + 0.03) * w, y = y0 + ((rnd(i, 24) + 0.09 * Math.cos(t * (0.4 + rnd(i, 25)) + a)) * 0.94 + 0.03) * h; crumb(ctx, x, y, cr, a + 0.7 * Math.sin(t * 0.7 + i)); }
  if (taken) for (let i = 0; i < 8; i++) { const a = rnd(i, 31) * TAU; crumb(ctx, x0 + (rnd(i, 32) * 0.9 + 0.05 + 0.05 * Math.sin(t * 0.7 + a)) * w, y0 + (rnd(i, 34) * 0.9 + 0.05 + 0.05 * Math.cos(t * 0.6 + a)) * h, cr, a + 0.6 * Math.sin(t * 0.6 + i), 4, STOP); }
  let busy = 0;
  for (let i = 0; i < E; i++) {
    const row = Math.floor(i / c), inRow = Math.min(c, E - row * c), cx = x0 + ((i % c) + 0.5 + (c - inRow) / 2) * (w / c) + Math.sin(t * 0.9 + i * 2) * 4 * k * 3, cy = y0 + (row + 0.5) * (h / r) + Math.cos(t * 0.8 + i) * 4 * k * 2 - 2 * k;
    const ph = (s._ph + ((i * 5) % E) / E) % 1, loose = s._loose[i] ?? 0, on = ph < sat && loose < 0.02, held = taken && ph >= 1 - taken, q = on ? ph / sat : (ph - sat) / (1 - sat - taken || 1), py = cy - 22 * k;
    if (on) busy++;
    const pop = i >= START_E && s._pop.jar != null ? ease(s._pop.jar * 2) : 1;
    enzyme(ctx, cx, cy, k * Math.max(0.05, pop), color, { close: on ? Math.min(1, q * 8, (1 - q) * 8) : held ? 0.5 : 0, loose, form: i, sway: t * 2 + i });
    if (loose > 0.02) continue;
    if (on) { const sep = span(q, 0.8, 1) * 12 * k; if (sep) { crumb(ctx, cx - 28 * k - sep, py, 14 * k, 0, 2); crumb(ctx, cx + 28 * k + sep, py, 14 * k, 0, 2); } else crumb(ctx, cx, py, 14 * k, 0); }
    else if (held) { crumb(ctx, cx, py, 14 * k, 0, 4, STOP); line(ctx, "#fff", Math.max(1.4, 5 * k), cx - 13 * k, py - 13 * k, cx + 13 * k, py + 13 * k); line(ctx, "#fff", Math.max(1.4, 5 * k), cx + 13 * k, py - 13 * k, cx - 13 * k, py + 13 * k); }
    else {
      if (q < 0.45) { ctx.save(); ctx.globalAlpha = 1 - q / 0.45; for (const d of [-1, 1]) crumb(ctx, cx + d * (40 + q * 90) * k, py - q * 150 * k, 14 * k, d * q * 3, 2); ctx.restore(); }
      if (q > 0.6 && S) { const v = (q - 0.6) / 0.4; ctx.save(); ctx.globalAlpha = v; crumb(ctx, cx + (1 - v) * 60 * k * (i % 2 ? 1 : -1), py - (1 - v) * 70 * k, 14 * k, (1 - v) * 0.8, 4, taken ? STOP : undefined); ctx.restore(); }
    }
  }
  ctx.restore();
  return busy;
}
function paper(ctx, g, b) { card(ctx, b.x, b.y, b.w, b.h, g.small ? 9 : 16, PAPER, g.small ? 3 : 6); }
function sceneTube(ctx, s, g) {
  const L = g.left, R = g.right, sm = g.small, now = tempFactor(s.temp) * s.alive;
  crowd(ctx, s, g, L, { E: START_E, sat: 0.9, S: sm ? 10 : 16, color: BODY[s.dough] });
  tag(ctx, `Trong ống: ${vn(s.temp)} °C`, L.x + L.w / 2, L.y + (sm ? 13 : 26), { size: sm ? 11 : 17, color: s.temp > T_DENATURE ? WARN : s.temp < 20 ? "#1f5f9c" : INK });
  paper(ctx, g, R);
  txt(ctx, sm ? "Hoạt tính (%)" : "Hoạt tính enzyme (%)", R.x + R.w / 2, R.y + (sm ? 11 : 24), { size: sm ? 11 : 17, weight: 800, align: "center", maxW: R.w - 10 });
  const list = logOf(s).slice(sm ? -5 : -7), live = !list.length || Math.abs(s.temp - list.at(-1).T) > 0.5 || (list.at(-1).T !== s.temp), foot = pills(s, g).some(p => p.id === "fresh") ? (sm ? 34 : 60) : 0;
  const y0 = R.y + R.h - foot - (sm ? 26 : 46), hh = y0 - R.y - (sm ? 34 : 66), n = Math.max(sm ? 4 : 5, list.length + 1), cw = (R.w - (sm ? 12 : 30)) / n, bw = cw * 0.66;
  line(ctx, SOFT, sm ? 1.2 : 2, R.x + (sm ? 5 : 14), y0, R.x + R.w - (sm ? 5 : 14), y0);
  const bar = (i, T, v, alive, ghost) => {
    const x = R.x + (sm ? 6 : 15) + (i + 0.5) * cw, H = Math.max(v > 0 ? 2 : 0, hh * v), c = T > T_DENATURE ? "#d2502a" : T < 20 ? "#4a93cc" : "#e79a2b";
    ctx.save(); if (ghost) ctx.globalAlpha = 0.5;
    ctx.fillStyle = c; rr(ctx, x - bw / 2, y0 - H, bw, H, [Math.min(5, H), Math.min(5, H), 0, 0]); ctx.fill();
    ctx.restore();
    txt(ctx, v > 0 && v < 0.01 ? "<1" : vn(v * 100), x, y0 - H - (sm ? 7 : 13), { size: sm ? 11 : 18, weight: 800, align: "center", color: ghost ? SOFT : INK });
    txt(ctx, `${vn(T)}°`, x, y0 + (sm ? 9 : 16), { size: sm ? 10.5 : 16, weight: 700, align: "center", color: tone(c === "#e79a2b" ? "#a8660c" : c, -0.15), maxW: cw });
  };
  list.forEach((e, i) => bar(i, e.T, e.activity, e.alive));
  if (live) bar(list.length, s.temp, now, s.alive, true);
  txt(ctx, sm ? "nhiệt độ (°C)" : "các lần đo cùng một ống, theo nhiệt độ (°C)", R.x + R.w / 2, y0 + (sm ? 20 : 37), { size: sm ? 9 : 13, weight: 600, color: SOFT, align: "center", maxW: R.w - 12 });
}
function drawChart(ctx, s, g, { xs, ys, X, Y, title, xTitle, pts, unit }) {
  const p = g.plot, sm = g.small;
  ctx.fillStyle = "#fffdf7"; ctx.fillRect(p.x, p.y, p.w, p.h);
  for (const v of ys) { ctx.fillStyle = LINE; ctx.fillRect(p.x, Y(v) - 0.5, p.w, 1); txt(ctx, unit === "%" ? vn(v * 100) : vn(v), p.x - (sm ? 4 : 8), Y(v), { size: sm ? 9.5 : 14, weight: 600, color: SOFT, align: "right" }); }
  for (const v of xs) { ctx.fillStyle = LINE; ctx.fillRect(X(v) - 0.5, p.y, 1, p.h); }
  line(ctx, SOFT, sm ? 1.3 : 2, p.x, p.y, p.x, p.y + p.h); line(ctx, SOFT, sm ? 1.3 : 2, p.x, p.y + p.h, p.x + p.w, p.y + p.h);
  txt(ctx, title, p.x - (sm ? 22 : 40), p.y - (sm ? 11 : 22), { size: sm ? 10.5 : 16, weight: 800, maxW: p.w + (sm ? 24 : 40) });
  if (xTitle) txt(ctx, xTitle, p.x + p.w / 2, p.y + p.h + (sm ? 21 : 40), { size: sm ? 9.5 : 14, weight: 600, color: SOFT, align: "center" });
  for (const [list, color, dash] of pts) {
    const q = [...list].sort((a, b) => a.x - b.x);
    ctx.strokeStyle = color; ctx.lineWidth = sm ? 1.6 : 2.6; ctx.setLineDash(dash); ctx.beginPath(); q.forEach(o => ctx.lineTo(X(o.x), Y(o.y))); ctx.stroke(); ctx.setLineDash([]);
    for (const o of q) { ctx.fillStyle = "#fff"; oval(ctx, X(o.x), Y(o.y), sm ? 4.6 : 7.5); ctx.fillStyle = color; oval(ctx, X(o.x), Y(o.y), sm ? 3.4 : 5.6); }
  }
}
function sceneRuler(ctx, s, g) {
  const sm = g.small, S = g.side, isT = s.job === 2, open = canMeasure(s), x = s[g.key], v = reading(s, x), name = stepOf(s).puzzle ? (s.judged ? s.enzyme : s.step === 1 ? "X" : "Y") : "amylase";
  paper(ctx, g, g.paper);
  const color = stepOf(s).puzzle ? OTHER[s.enzyme] : BODY[s.dough], xs = isT ? [0, 10, 20, 30, 40, 50, 60, 70, 80] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  drawChart(ctx, s, g, { xs, ys: [0, 0.25, 0.5, 0.75, 1], X: g.X, Y: g.Y, title: `Hoạt tính enzyme ${name} (%)`, pts: [[points(s), tone(color, -0.12), []]], unit: "%" });
  if (open) {
    const X = g.X(x), Y = g.Y(v);
    ctx.setLineDash([4, 4]); line(ctx, PINK, sm ? 1.4 : 2, X, Y + 6, X, g.plot.y + g.plot.h); ctx.setLineDash([]);
    ctx.lineWidth = sm ? 2 : 3; ctx.strokeStyle = PINK; ctx.beginPath(); ctx.arc(X, Y, sm ? 7 : 11, 0, TAU); ctx.stroke();
    const low = Y < g.plot.y + (sm ? 24 : 40), tx = clamp(X, g.plot.x + (sm ? 26 : 48), g.plot.x + g.plot.w - (sm ? 26 : 48));
    tag(ctx, pct(v), low ? (X > g.plot.x + g.plot.w * 0.6 ? X - (sm ? 34 : 58) : X + (sm ? 34 : 58)) : tx, low ? Y + (sm ? 8 : 6) : Y - (sm ? 17 : 28), { size: sm ? 11 : 17, color: "#fff", fill: PINK });
  }
  tray(ctx, g, S.x, S.y, S.w, S.h);
  const k = Math.min((S.w - (sm ? 12 : 36)) / 262, (S.h - (sm ? 62 : 120)) / 170), cy = S.y + S.h * 0.46, left = isT && open ? survive(x, ASSAY) : 1, bend = isT || !open ? 0 : clamp(1.15 * (1 - v) - 0.12, 0, 1);
  s._bend = (s._bend ?? 0) + ((open ? bend : 0) - (s._bend ?? 0)) * 0.2; s._melt = (s._melt ?? 0) + ((1 - left) - (s._melt ?? 0)) * 0.15;
  enzyme(ctx, S.x + S.w / 2, cy + Math.sin(s._clock * 1.5), k, color, { bend: s._bend, loose: s._melt, form: 1, sway: s._clock });
  txt(ctx, `enzyme ${name}`, S.x + S.w / 2, S.y + (sm ? 15 : 34), { size: sm ? 11 : 18, weight: 800, align: "center", halo: "rgba(255,246,220,.9)", maxW: S.w - 14 });
  const state = !open ? "đoán trước đã" : isT ? (left < 0.05 ? "bung ra, biến tính" : left < 0.9 ? "đang bung dần" : x > T_DENATURE ? "bắt đầu bung" : x < 30 ? "đúng hình, nhưng chậm" : x <= 40 ? "đúng hình, nhanh" : "lỏng lẻo dần") : v >= 0.8 ? "đúng hình, khớp tốt" : v >= 0.2 ? "méo, khớp kém" : "méo hẳn, không khớp";
  block(ctx, state, S.x + (sm ? 8 : 22), S.y + S.h - (sm ? 40 : 82), S.w - (sm ? 16 : 44), sm ? 32 : 58, { size: sm ? 11 : 17, weight: 700, align: "center", lh: 1.15 });
}
function sceneLoad(ctx, s, g) {
  const sm = g.small, L = g.left, P = g.plot, sat = saturation(s), v = rate(s);
  const taken = blocked(s);
  crowd(ctx, s, g, L, { E: s.E, sat, S: s.S, color: BODY[s.dough], taken });
  tag(ctx, s.I ? (sm ? `bận ${vn(s.E * sat, 1)} · bị chiếm ${vn(s.E * taken, 1)}` : `${s.E} enzyme: ${vn(s.E * sat, 1)} đang cắt, ${vn(s.E * taken, 1)} bị chiếm chỗ`) : sm ? `${s.E} enzyme · bận ${vn(s.E * sat, 1)}` : `${s.E} enzyme, trung bình ${vn(s.E * sat, 1)} đang bận`, L.x + L.w / 2, L.y + (sm ? 13 : 26), { size: sm ? 10.5 : 16, maxW: L.w - 30 });
  paper(ctx, g, g.right);
  const all = points(s), ys = s.step === 1 ? [0, 100, 200, 300, 400] : [0, 50, 100, 150, 200, 250, 300];
  drawChart(ctx, s, g, { xs: [0, 10, 20, 30, 40], ys, X: g.X, Y: g.Y, title: "Số chuỗi cắt mỗi phút", xTitle: "phần cơ chất", pts: [[all.filter(p => p.E === START_E && !p.I), "#b0601c", []], [all.filter(p => p.E === MORE_E), TEAL, [6, 4]], [all.filter(p => p.I), STOP[0], [6, 4]]] });
  for (const x of [0, 10, 20, 30, 40]) txt(ctx, String(x), g.X(x), P.y + P.h + (sm ? 8 : 16), { size: sm ? 9.5 : 14, weight: 600, color: SOFT, align: "center" });
  if (s.step === 1 || s.I) for (const [E, c] of [[START_E, "#8c4712"], [MORE_E, TEAL]]) { const q = all.filter(p => p.E === E).at(-1); if (q) txt(ctx, s.step === 2 ? "không có chất ức chế" : `${E} enzyme`, P.x + P.w - 2, g.Y(rate({ ...s, E, I: 0, S: MAX_S })) + (E === START_E ? (sm ? 13 : 24) : (sm ? 23 : 36)) - (s.step === 2 ? (sm ? 26 : 48) : 0), { size: sm ? 9.5 : 14, weight: 700, color: c, align: "right", halo: "#fffdf7" }); }
  if (s.I) txt(ctx, "có chất ức chế", P.x + P.w - 2, g.Y(rate({ ...s, S: MAX_S })) + (sm ? 33 : 48), { size: sm ? 9.5 : 14, weight: 700, color: STOP[0], align: "right", halo: "#fffdf7" });
  const now = { X: g.X(s.S), Y: g.Y(v) };
  ctx.lineWidth = sm ? 2 : 3; ctx.strokeStyle = PINK; ctx.beginPath(); ctx.arc(now.X, now.Y, sm ? 7 : 11, 0, TAU); ctx.stroke();
  // the flag planted where the learner expects the next point
  const fx = g.X(2 * 4), fy = g.Y(s.flag), waiting = !s.guess && !s.step;
  if (!s.step) {
    if (waiting) { ctx.setLineDash([3, 4]); line(ctx, "#8a5426", 1.4, fx, P.y, fx, P.y + P.h); ctx.setLineDash([]); ctx.fillStyle = PINK; const d = (sm ? 15 : 26) + Math.sin(s._clock * 4) * 2, z = sm ? 4 : 7; poly(ctx, fx - z, fy - d, fx + z, fy - d, fx, fy - d - z * 1.3); poly(ctx, fx - z, fy + d, fx + z, fy + d, fx, fy + d + z * 1.3); }
    const q = sm ? 0.62 : 1.05, v = fy - 46 * q < P.y ? -1 : 1; // near the top the banner hangs below its pole
    const fly = v > 0 ? 0 : 42 * q;
    line(ctx, "#8a5426", 2.4 * q, fx, fy, fx + 34 * q, fy - v * 30 * q); ctx.fillStyle = "#d8402f"; ctx.beginPath(); ctx.moveTo(fx + 33 * q, fy - 30 * q + fly); ctx.quadraticCurveTo(fx + 48 * q, fy - 44 * q + fly, fx + 86 * q, fy - 33 * q + fly); ctx.lineTo(fx + 86 * q, fy - 9 * q + fly); ctx.quadraticCurveTo(fx + 48 * q, fy - 21 * q + fly, fx + 20 * q, fy - 8 * q + fly); ctx.closePath(); ctx.fill();
    dough(ctx, fx, fy, 5.5 * q + 1, 5.5 * q + 1, "#d8402f");
    txt(ctx, `${vn(s.flag)}`, fx + 58 * q, fy - 24 * q + fly, { size: 17 * q, weight: 800, color: "#fff", align: "center" });
  }
  if (!waiting && !s.step) {
    // the measured number sits where it does not hide the number on the flag: the two are to be compared
    const k = sm ? 0.62 : 1, q = sm ? 0.62 : 1.05, hang = fy - 46 * q < P.y ? 42 * q : 0, w = 27 * k, h = 15 * k;
    const free = ([dx, dy]) => { const x = now.X + dx * k, y = now.Y + dy * k; return y - h > P.y - 4 && y + h < P.y + P.h && x - w > P.x - 4 && x + w < P.x + P.w + 4 && (x + w < fx - 6 * q || x - w > fx + 88 * q || y + h < fy + (hang ? -6 * q : -38 * q) || y - h > fy + (hang ? 36 * q : 6 * q)); };
    const [dx, dy] = [[44, 18], [0, -28], [44, -24], [0, 28], [-44, -24]].find(free) ?? [0, 28];
    tag(ctx, vn(v), now.X + dx * k, now.Y + dy * k, { size: sm ? 11 : 17, color: "#fff", fill: PINK });
  } else if (!waiting) { const right = now.X > P.x + P.w * 0.62; const low = now.Y < P.y + (sm ? 26 : 44); tag(ctx, vn(v), now.X + (right ? -1 : 1) * (sm ? 27 : 44), now.Y + (low ? (sm ? 4 : 6) : sm ? -14 : -24), { size: sm ? 11 : 17, color: "#fff", fill: PINK }); }
}

// ---------- scenes: the iodine test ----------
const contents = (s, i) => (i < 4 ? "amylase" : s.fill === "none" ? "?" : FILLS[s.fill]);
function sceneRack(ctx, s, g) {
  const { A, small: sm } = g, len = 100 * g.kt, top = A.y + (sm ? 12 : 30);
  paper(ctx, g, A);
  const bar = y => { ctx.fillStyle = grad(ctx, y, y + (sm ? 9 : 18), "#c98d4f", "#8f5a2a"); rr(ctx, A.x + (sm ? 6 : 24), y, A.w - (sm ? 12 : 48), sm ? 9 : 18, 4); ctx.fill(); };
  for (const x of [A.x + (sm ? 12 : 44), A.x + A.w - (sm ? 18 : 62)]) { ctx.fillStyle = "#a3713c"; rr(ctx, x, top + len * 0.12, sm ? 6 : 18, len * 0.86, 3); ctx.fill(); }
  bar(top + len * 0.2); bar(top + len * 0.8);
  for (const i of [1, 2, 3, 4]) {
    const x = g.col(i), b = s[`bath${i}`];
    if (b !== "rack") {
      ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = "#b99468"; rr(ctx, x - 13 * g.kt, top, 26 * g.kt, len, 12 * g.kt); ctx.stroke(); ctx.setLineDash([]);
      txt(ctx, String(i), x, top + len * 0.4, { size: sm ? 13 : 28, weight: 800, color: "#b99468", align: "center" });
      tag(ctx, `ở ${BATHS[b].name.toLowerCase()}`, x, top + len * 0.62, { size: sm ? 10.5 : 16, color: INK, fill: "#f6e6c4" });
    }
    const y = top + len + (sm ? 11 : 20);
    if (i < 4) { txt(ctx, "tinh bột", x, y + (sm ? 4 : 6), { size: sm ? 11 : 17, weight: 700, align: "center" }); txt(ctx, "+ amylase", x, y + (sm ? 17 : 28), { size: sm ? 11 : 17, weight: 700, align: "center", color: tone(BODY[s.dough], -0.35) }); }
  }
  const x = g.col(4), y = top + len + (sm ? 26 : 52);
  for (const [id, dy] of [["water", 0], ["amylase", sm ? 26 : 45]]) if (s.fill === id) { const w = sm ? 80 : 178, h = sm ? 23 : 38; ctx.fillStyle = id === "water" ? "#cfe6f3" : tone(BODY[s.dough], 0.6); rr(ctx, x - w / 2, y + dy - h / 2, w, h, h / 2); ctx.fill(); txt(ctx, `✓ ${FILLS[id]}`, x, y + dy + 0.5, { size: sm ? 11 : 16, weight: 800, align: "center" }); }
  txt(ctx, "tinh bột", x, y - (sm ? 18 : 31), { size: sm ? 11 : 17, weight: 700, align: "center", halo: PAPER });
}
function sceneTile(ctx, s, g) {
  const { A, small: sm } = g, r = g.well.r, y = g.well.y, b = s._b;
  tray(ctx, g, A.x, A.y, A.w, A.h);
  const tx = A.x + (sm ? 11 : 28), th = A.h * (sm ? 0.66 : 0.68), ty = A.y + (sm ? 9 : 22);
  card(ctx, tx, ty, A.w - 2 * (tx - A.x), th, sm ? 10 : 20, grad(ctx, ty, ty + th, "#ffffff", "#e6eaee"), sm ? 4 : 8);
  for (const q of wells(s, g)) {
    const { i, cx } = q, t = tube(s, i), pour = b?.id === q.id ? b.t / b.dur : 0, c = iodine(t.starch);
    ctx.fillStyle = "#cfd6dc"; oval(ctx, cx, y, r); ctx.fillStyle = grad(ctx, y - r, y + r, "#c3cad1", "#f4f7f9"); oval(ctx, cx, y + 1.5, r * 0.93);
    const mix = q.read ? 1 : span(pour, 0.45, 1);
    dough(ctx, cx, y + r * 0.08, r * 0.7, r * 0.62, "#f3ead2"); if (mix) { ctx.save(); ctx.globalAlpha = mix; dough(ctx, cx, y + r * 0.08, r * 0.7 * (0.6 + 0.4 * mix), r * 0.62 * (0.6 + 0.4 * mix), IODINE[c]); ctx.restore(); }
    const path = s.runs.split(",").map(R => ({ I: "đá", W: "ấm", B: "sôi" })[R[i - 1]]), from = path.length > 3 ? `${path[0]} … ${path.at(-1)}` : path.join(" → ");
    const Y = y + r + (sm ? 10 : 20), L = sm ? 12.5 : 22;
    txt(ctx, `Ống ${i}`, cx, Y, { size: sm ? 12 : 18, weight: 800, align: "center" });
    txt(ctx, `${contents(s, i)}`, cx, Y + L, { size: sm ? 10.5 : 15, weight: 600, align: "center", color: SOFT }); txt(ctx, from, cx, Y + 2 * L, { size: sm ? 10.5 : 15, weight: 600, align: "center", color: SOFT, maxW: A.w / 4 - 6 });
    if (q.read) txt(ctx, c, cx, Y + 3 * L + (sm ? 1 : 4), { size: sm ? 11.5 : 18, weight: 800, align: "center", color: c === "vàng nâu" ? "#8a5a10" : c === "tím nâu" ? "#6d3a4d" : "#1d2350" });
    else if (s.guess && items(s, g).some(o => o.id === "drop")) txt(ctx, "?", cx, y + 1, { size: r * 0.8, weight: 800, align: "center", color: "#b9a581" });
  }
  const it = items(s, g).find(o => o.id === "drop"), k = sm ? 0.68 : 1.55;
  if (it || /^drop/.test(b?.id ?? "")) {
    const home = it ?? { x: A.x + A.w * 0.25, y: g.rim - (sm ? 38 : 78) }, w = b && wells(s, g).find(q => q.id === b.id);
    let o = it ? spot(s, it) : home;
    if (w) { const q = b.t / b.dur; o = { x: lerp((b.from ?? o).x, w.cx, ease(q * 3)), y: lerp((b.from ?? o).y, w.cy - r * 0.7, ease(q * 3)) }; if (q > 0.35 && q < 0.6) { ctx.fillStyle = "#b8741f"; oval(ctx, w.cx, lerp(w.cy - r * 0.7, w.cy, span(q, 0.35, 0.6)), 3 * k); } }
    const mid = w || s._drag?.id === "drop";
    if (!mid) tag(ctx, "iodine", home.x + (sm ? 34 : 66), home.y - (sm ? 10 : 26), { size: sm ? 11.5 : 17 });
    at(ctx, o.x, o.y, k, () => dropper(ctx));
  }
}

// ---------- scene: the jelly stall ----------
function sceneJelly(ctx, s, g) {
  const { left: L, right: R, mid: M, mould: Q, kj: k, small: sm } = g, t = s._clock, r = s.served ? jelly(s.fruit, s.powder) : null, chill = s._b?.id === "chill" ? s._b.t / s._b.dur : 0;
  tray(ctx, g, L.x, L.y, L.w, L.h);
  // the magnifier: the net that makes a jelly set, and the bromelain of the pineapple
  const agar = s.powder === "agar", cut = r ? !r.set : !s.guess || (chill > 0.3 && !jelly(s.fruit, s.powder).set), dead = s.fruit === "boiled", cols = ["#3b7fd0", "#d8453e", "#7a4fc0", "#2f9a58"];
  const nx = L.x + (sm ? 12 : 28), nw = L.w - (sm ? 24 : 56), ny = L.y + (sm ? 32 : 70), nh = L.h - (sm ? 66 : 140);
  if (s.powder !== "none" || !s.guess) for (let i = 0; i < 5; i++) {
    const y = ny + (nh * (i + 0.5)) / 5, n = cut ? 4 : 1, rad = sm ? 3 : 6.4;
    for (let j = 0; j < n; j++) { const beads = cut ? 2 : Math.floor(nw / (rad * 2)) - 1, x = nx + (nw * (j + 0.5)) / n; crumb(ctx, x + (cut ? Math.sin(t + i * 3 + j) * 4 : 0), y + (cut ? Math.cos(t * 1.1 + i + j * 2) * (sm ? 4 : 9) : 0), rad, cut ? rnd(i, j) * 3 : (i % 2 ? 0.14 : -0.14), beads, agar ? ["#fff3cf", "#f6d894"] : cols); }
  }
  if (s.fruit !== "none" || !s.guess) for (let i = 0; i < 2; i++) enzyme(ctx, L.x + L.w * (i ? 0.68 : 0.32) + Math.sin(t * 0.8 + i * 3) * nw * 0.07, ny + nh * (i ? 0.72 : 0.26) + Math.cos(t * 0.7 + i) * 5, (L.w / 226) * 0.42, OTHER.bromelain, { loose: dead ? 1 : 0, form: i, sway: t, close: cut ? 0.5 + 0.5 * Math.sin(t * 7 + i * 2) : 0 });
  txt(ctx, sm ? "phóng to" : "Phóng to bên trong", L.x + L.w / 2, L.y + (sm ? 16 : 36), { size: sm ? 10.5 : 16, weight: 800, align: "center", halo: "rgba(255,246,220,.9)" });
  const cap = !s.guess ? "bromelain cắt gelatin" : s.powder === "none" && s.fruit === "none" ? "" : dead && s.fruit !== "none" ? (r ? "bromelain biến tính, lưới còn nguyên" : "bromelain đã bung ra") : r ? (r.set ? "lưới agar còn nguyên" : "lưới gelatin đứt vụn") : s.fruit === "none" ? (agar ? "lưới agar" : "lưới gelatin (protein)") : "bromelain còn nguyên dạng";
  block(ctx, cap, L.x + (sm ? 9 : 22), L.y + L.h - (sm ? 37 : 76), L.w - (sm ? 18 : 44), sm ? 28 : 50, { size: sm ? 10 : 15, weight: 700, align: "center", lh: 1.12, min: 8.5 });
  // the mould, or the plate it was turned out on
  paper(ctx, g, M);
  const lit = aim(s, g), pop = Math.min(1, (s._pop.chill ?? 9) * 1.4), wob = r?.set ? Math.exp(-(s._pop.chill ?? 9) * 1.1) * Math.sin((s._pop.chill ?? 9) * 15) * 0.12 + Math.sin(t * 2.2) * 0.012 : 0;
  at(ctx, Q.x, Q.y, k, () => {
    if (r) {
      ctx.fillStyle = "#d9cfc2"; oval(ctx, 0, 42, 78, 15); ctx.fillStyle = "#fff"; oval(ctx, 0, 39, 78, 15); ctx.fillStyle = "#eef0ee"; oval(ctx, 0, 39, 58, 10);
      const jam = agar ? "rgba(255,196,84,.86)" : "rgba(255,170,60,.84)";
      if (r.set) {
        ctx.save(); ctx.translate(0, 40); ctx.transform(1, 0, wob, 1 - Math.abs(wob) * 0.5, 0, 0); ctx.scale(1, 0.3 + 0.7 * ease(pop));
        ctx.fillStyle = jam; ctx.beginPath(); ctx.moveTo(-48, 0); ctx.quadraticCurveTo(-46, -62, -30, -66); ctx.quadraticCurveTo(0, -74, 30, -66); ctx.quadraticCurveTo(46, -62, 48, 0); ctx.quadraticCurveTo(0, 12, -48, 0); ctx.fill();
        ctx.save(); ctx.translate(0, -30); ctx.scale(1, 0.62); ctx.globalAlpha = 0.85; pineapple(ctx, s.fruit === "boiled" ? "cut" : "fresh2"); ctx.restore();
        ctx.fillStyle = "rgba(255,255,255,.4)"; oval(ctx, 0, -66, 27, 6); line(ctx, "rgba(255,255,255,.65)", 5, -36, -12, -36, -40, -27, -56); ctx.restore();
      } else {
        ctx.fillStyle = jam; ctx.beginPath(); for (let i = 0; i < 60; i++) { const a = (i * TAU) / 60, q = 1 + 0.07 * Math.sin(a * 3 + t * 0.9) + 0.05 * Math.sin(a * 5 - t * 0.7); ctx.lineTo(62 * q * Math.cos(a), 38 + 12 * q * Math.sin(a)); } ctx.closePath(); ctx.fill();
        at(ctx, -4, 33, 0.8, () => { ctx.scale(1, 0.5); pineapple(ctx, "cut"); }); for (let i = 0; i < 3; i++) { const q = (t * 0.7 + i / 3) % 1; ctx.fillStyle = "rgba(255,170,60,.9)"; oval(ctx, [-70, 72, 40][i], 46 + q * 14, 3.4, 4.6 * (1 - q * 0.4)); }
      }
      return;
    }
    const inside = s.fruit !== "none" || s.powder !== "none";
    ctx.fillStyle = "#70808c"; oval(ctx, 0, -22, 56, 12); ctx.fillStyle = s.powder !== "none" ? "#ffc659" : inside ? "#f2e2bd" : "#94a5b1"; oval(ctx, 0, -20, 51, 9.4);
    if (s.fruit !== "none") at(ctx, 0, -23, 0.95, () => { ctx.scale(1, 0.62); pineapple(ctx, "cut"); });
    const G2 = ctx.createLinearGradient(-56, 0, 56, 0); G2.addColorStop(0, "#8fa0ac"); G2.addColorStop(0.3, "#eef3f6"); G2.addColorStop(0.7, "#b9c6cf"); G2.addColorStop(1, "#7f909c");
    ctx.fillStyle = G2; ctx.beginPath(); ctx.moveTo(-56, -22); ctx.quadraticCurveTo(0, 0, 56, -22); ctx.lineTo(43, 38); ctx.quadraticCurveTo(0, 52, -43, 38); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(90,110,122,.4)"; ctx.lineWidth = 2; for (const x of [-32, -11, 11, 32]) { ctx.beginPath(); ctx.moveTo(x * 1.15, -13 + Math.abs(x) * -0.12); ctx.lineTo(x * 0.92, 42 - Math.abs(x) * 0.08); ctx.stroke(); }
  });
  if (lit) { ctx.setLineDash([7, 5]); ctx.lineWidth = 2.4; ctx.strokeStyle = PINK; rr(ctx, M.x + 4, M.y + 4, M.w - 8, M.h - 8, 10); ctx.stroke(); ctx.setLineDash([]); }
  const word = r ? (r.set ? "✓ Đông!" : "✕ Lỏng") : null;
  if (word) txt(ctx, word, Q.x, M.y + (sm ? 17 : 36), { size: sm ? 17 : 30, weight: 800, align: "center", color: r.set ? GOOD : WARN });
  else block(ctx, s.fruit === "none" && s.powder === "none" ? "khuôn thạch" : [FRUITS[s.fruit]?.mid, POWDERS[s.powder]?.mid].filter(Boolean).join(" + "), M.x + 5, M.y + (sm ? 4 : 12), M.w - 10, sm ? 26 : 52, { size: sm ? 11.5 : 18, weight: 700, align: "center", lh: 1.12 });
  if (chill) { for (let i = 0; i < 14; i++) { const q = (t * 0.6 + rnd(i, 1)) % 1; txt(ctx, "✳", M.x + rnd(i, 2) * M.w, M.y + q * M.h, { size: (sm ? 10 : 18) * (0.6 + rnd(i, 3) * 0.6), color: "#7fb7dc", align: "center" }); } }
  // the notebook: every mix tried so far
  paper(ctx, g, R);
  const cs = powdersOf(s), rs = Object.keys(FRUITS), y0 = R.y + (sm ? 26 : 54), lw = sm ? 32 : 78, cw = (R.w - lw - (sm ? 6 : 18)) / cs.length, rh = (R.h - (sm ? 68 : 136)) / 3, got = s.tested.split(",");
  txt(ctx, "Sổ thử thạch", R.x + R.w / 2, R.y + (sm ? 13 : 28), { size: sm ? 11.5 : 18, weight: 800, align: "center" });
  cs.forEach((c, j) => block(ctx, sm ? { gelatin: "G", double: "GG", agar: "A" }[c] : { gelatin: "Gelatin", double: "× 2", agar: "Agar" }[c], R.x + lw + j * cw, y0, cw, sm ? 24 : 40, { size: sm ? 11 : cs.length > 2 ? 12 : 14, min: 7, weight: 700, color: c === "agar" ? "#1d6b53" : "#97305a", align: "center", lh: 1.08 }));
  rs.forEach((f, i) => {
    const y = y0 + (sm ? 25 : 46) + i * rh;
    ctx.fillStyle = i % 2 ? "rgba(231,205,160,.22)" : "rgba(231,205,160,.42)"; ctx.fillRect(R.x + (sm ? 3 : 10), y, R.w - (sm ? 6 : 20), rh);
    block(ctx, sm ? ["tươi", "ướp đá", "đun sôi"][i] : FRUITS[f].name, R.x + (sm ? 5 : 16), y, lw - (sm ? 5 : 16), rh, { size: sm ? 10 : 15, weight: 700, lh: 1.1 });
    cs.forEach((c, j) => { const x = R.x + lw + (j + 0.5) * cw, seen = got.includes(`${f}+${c}`), ok = jelly(f, c).set, z = Math.min(cw * 0.42, rh * 0.42, 24);
      if (!seen) { ctx.fillStyle = "rgba(150,110,60,.25)"; oval(ctx, x, y + rh / 2, z * 0.22); return; }
      ctx.fillStyle = ok ? GOOD : WARN; oval(ctx, x, y + rh / 2, z); txt(ctx, ok ? "✓" : "✕", x, y + rh / 2 + 0.6, { size: z * 1.25, weight: 800, color: "#fff", align: "center" }); });
  });
  txt(ctx, "✓ đông   ✕ lỏng", R.x + R.w / 2, R.y + R.h - (sm ? 9 : 20), { size: sm ? 9.5 : 14, weight: 700, color: SOFT, align: "center" });
}

// ---------- the counter ----------
function drawBaths(ctx, s, g) {
  const sm = g.small, on = aim(s, g), list = items(s, g).filter(i => i.top), picked = s._pick;
  for (const b of g.baths) {
    const lit = b.id !== "boil" || s.job === 5 || s.step === 1, hot = on && (on.id === b.id || on.id?.endsWith(`-${b.id}`));
    if (hot || (picked && canMove(s))) { ctx.setLineDash([7, 5]); ctx.lineWidth = 2.2; ctx.strokeStyle = hot ? "#fff" : "rgba(255,240,205,.65)"; rr(ctx, b.x + 3, g.strip.y - 2, b.w - 6, g.strip.h + 1, 10); ctx.stroke(); ctx.setLineDash([]); }
    for (const it of list) { const i = Number(it.id[1]); if ((it.id === "tube" ? s.bath : s[`bath${i}`]) === b.id && !(s._drag?.id === it.id && s._drag.moved)) drawVial(ctx, s, g, it); }
    at(ctx, b.cx, g.rim, g.kb, () => bath(ctx, b.id, s._clock, lit));
    txt(ctx, `${BATHS[b.id].name} ${BATHS[b.id].T} °C`, b.cx, g.strip.y + g.strip.h - (sm ? 6 : 13), { size: sm ? 11 : 17, weight: 700, color: "#fff4d8", align: "center", halo: "rgba(80,30,10,.55)" });
    if (!lit && s.guess) tag(ctx, "bếp chưa bật", b.cx, g.rim + 20 * g.kb, { size: sm ? 10 : 15, color: SOFT });
  }
}
function drawVial(ctx, s, g, it) {
  const i = it.id === "tube" ? 0 : Number(it.id[1]), o = spot(s, it), held = s._drag?.id === it.id && s._drag.moved, hot = it.on && s._hover && !s._drag && inside(s._hover, boxOf(it));
  const T = i ? 25 : s.temp;
  at(ctx, o.x, o.y - (hot || s._pick === i && i ? 4 : 0), (it.k ?? 1) * (held ? 1.06 : 1), () => vial(ctx, { mark: i ? String(i) : "", bubbles: T > 85 ? 1 : 0, t: s._clock, liquid: i && fillOf(s, i) === "water" ? "#eef0ea" : "#f7e9c6", level: i === 4 && s.fill === "none" ? 0.4 : 0.66 }), held ? 0.06 * Math.sin(s._clock * 8) : 0);
  if (i && s._pick === i) { ctx.lineWidth = 2.4; ctx.strokeStyle = PINK; rr(ctx, o.x - 17 * it.k, o.y - 10 * it.k, 34 * it.k, 116 * it.k, 8); ctx.stroke(); }
}
/** First move of the tube jobs: from the warm bath to the one the question names. */
function hintTube(ctx, s, g) {
  if (g.mode !== "tube" || !fresh(s) || !s.guess) return;
  const a = g.baths[1], b = g.baths[s.step ? 2 : 0], d = s.step ? 1 : -1, y = g.rim - (g.small ? 26 : 44);
  hint(ctx, s, g, a.cx + d * (g.small ? 14 : 30), y, b.cx, g.rim - (g.small ? 12 : 22));
}
function drawRuler(ctx, s, g) {
  const sm = g.small, b = g.strip, y = b.y + b.h * (sm ? 0.6 : 0.6), hh = sm ? 11 : 20, isT = s.job === 2, open = canMeasure(s), { min, max } = g.range;
  ctx.save(); if (!open) ctx.globalAlpha = 0.55;
  const q = ctx.createLinearGradient(g.X(min), 0, g.X(max), 0);
  (isT ? ["#4f9fe0", "#9fd3ea", "#f6e08a", "#f0a040", "#d8432a"] : ["#d8432a", "#ef8a3a", "#f5d24a", "#7cc06a", "#3f9fb0", "#4a63b8", "#5a3a92"]).forEach((c, i, a) => q.addColorStop(i / (a.length - 1), c));
  card(ctx, g.X(min) - (sm ? 9 : 16), y - 2, g.plot.w + (sm ? 18 : 32), hh + (sm ? 17 : 32), sm ? 6 : 10, PAPER, 3);
  ctx.fillStyle = q; rr(ctx, g.X(min) - 3, y + 1, g.plot.w + 6, hh, 4); ctx.fill();
  for (let v = min; v <= max; v += isT ? 10 : 1) { ctx.fillStyle = INK; ctx.fillRect(g.X(v) - 0.6, y + hh - 1, 1.2, sm ? 4 : 7); txt(ctx, String(v), g.X(v), y + hh + (sm ? 9 : 18), { size: sm ? 10 : 15, weight: 700, align: "center" }); }
  ctx.restore();
  const S = g.side; block(ctx, isT ? "Nhiệt độ (°C)" : sm ? "pH: chua → kiềm" : "Độ pH: chua (acid) bên trái, kiềm bên phải", S.x + (sm ? 6 : 18), b.y + 2, S.w - (sm ? 10 : 30), b.h - 4, { size: sm ? 11 : 16, weight: 700, color: "#fff4d8", align: "center", lh: 1.15 });
  if (!open) return;
  const X = g.X(s[g.key]), held = s._drag?.id === "ruler", k = sm ? 0.42 : 0.78, top = y - 100 * k + (sm ? 4 : 5) - (held ? 3 : 0);
  at(ctx, X, top, k, () => vial(ctx, { bubbles: isT && s.setT > 75 ? 1 : 0, t: s._clock }));
  ctx.fillStyle = "#fff"; const z = sm ? 4.5 : 8, d = (sm ? 11 : 20) + (held ? 0 : Math.sin(s._clock * 4) * 1.5), my = top + 50 * k;
  poly(ctx, X - d, my - z, X - d, my + z, X - d - z * 1.4, my); poly(ctx, X + d, my - z, X + d, my + z, X + d + z * 1.4, my);
}
function drawStrip(ctx, s, g) {
  const sm = g.small, b = g.strip;
  if (choosing(s)) return;
  if (g.mode === "fit") {
    const w = (b.w - (sm ? 8 : 28)) / 3;
    ["S", "C", "P"].forEach((p, i) => {
      const x = b.x + i * (w + (sm ? 4 : 14)), seen = s.tried.includes(p), ok = p === "S";
      card(ctx, x, b.y + 2, w, b.h - 4, sm ? 8 : 14, seen ? (ok ? "#e6f5e8" : "#fdeadd") : "rgba(255,250,240,.72)", 3);
      const note = seen ? { S: "✓ Khớp, bị cắt thành 2 maltose", C: "✕ Nối kiểu khác, tai so le nên vướng", P: "✕ Hình khác hẳn, không lọt" }[p] : "chưa thử";
      txt(ctx, PIECES[p].name, x + w / 2, b.y + (sm ? 13 : 28), { size: sm ? 12 : 19, weight: 800, align: "center" });
      block(ctx, note, x + (sm ? 5 : 16), b.y + (sm ? 21 : 44), w - (sm ? 10 : 32), b.h - (sm ? 26 : 56), { size: sm ? 10.5 : 16, weight: 700, color: seen ? (ok ? GOOD : WARN) : SOFT, align: "center", lh: 1.14 });
    });
  } else if (g.mode === "feed") {
    if (s.judged) return drawHills(ctx, s, g);
    const n = fedNow(s), w = (b.w - (sm ? 126 : 270)) / 3;
    [["Chuỗi đã cắt", n], ["Maltose ra", 2 * n], ["Enzyme", 1]].forEach(([l, v], i) => { const x = b.x + i * (w + (sm ? 3 : 10)); card(ctx, x, b.y + 4, w, b.h - 8, sm ? 8 : 14, PAPER, 3); txt(ctx, l, x + w / 2, b.y + (sm ? 17 : 34), { size: sm ? 10 : 16, weight: 700, color: SOFT, align: "center", maxW: w - 6 }); txt(ctx, String(v), x + w / 2, b.y + (sm ? 41 : 80), { size: sm ? 22 : 42, weight: 800, align: "center", color: i === 2 ? PINK : INK }); });
  } else if (g.mode === "tube" || g.mode === "rack" || g.mode === "tile") drawBaths(ctx, s, g);
  else if (g.mode === "ruler") drawRuler(ctx, s, g);
  else if (g.mode === "load") {
    if (!s.guess) { txt(ctx, "Em đoán với 8 phần cơ chất:", b.x + b.w * (sm ? 0.22 : 0.27), b.y + b.h * 0.3, { size: sm ? 10.5 : 17, weight: 700, color: "#ffe9bf", align: "center", maxW: b.w * 0.42 }); txt(ctx, `${s.flag} chuỗi/phút`, b.x + b.w * (sm ? 0.22 : 0.27), b.y + b.h * 0.66, { size: sm ? 17 : 32, weight: 800, color: "#fff", align: "center" }); return; }
    const kk = sm ? 0.62 : 1.18;
    const pot = (x, id) => at(ctx, x, b.y + b.h * 0.36, kk, () => {
      if (id === "scoop") { for (let i = 0; i < 9; i++) crumb(ctx, -32 + (i % 5) * 16 + (i > 4 ? 8 : 0), -6 - (i > 4 ? 10 : 0), 4.4, rnd(i) * 1.4 - 0.7); bowl(ctx, 104, "#c8662a", "rgba(0,0,0,0)"); }
      else if (id === "inhibit") { for (let i = 0; i < 9; i++) crumb(ctx, -32 + (i % 5) * 16 + (i > 4 ? 8 : 0), -6 - (i > 4 ? 10 : 0), 4.4, rnd(i) * 1.4 - 0.7, 4, STOP); bowl(ctx, 104, "#6d5a4e", "rgba(0,0,0,0)"); }
      else { for (let i = 0; i < 3; i++) enzyme(ctx, -30 + i * 30, -8, 0.17, BODY[s.dough]); bowl(ctx, 104, "#2b6f86", "rgba(0,0,0,0)"); }
    });
    for (const it of items(s, g)) {
      const full = !it.on, n = it.id === "scoop", x = it.id === "inhibit";
      ctx.save(); if (full) ctx.globalAlpha = 0.5; pot(it.x, it.id); ctx.restore();
      txt(ctx, full ? (n ? (s.S < MAX_S ? "cơ chất: để sau" : "đã đổ hết") : x ? "đã thả" : "đã thêm") : n ? `+ ${SCOOP} phần cơ chất` : x ? "+ chất ức chế" : "+ 6 enzyme", it.x, b.y + b.h - (sm ? 7 : 14), { size: sm ? 11 : 17, weight: 700, color: "#fff4d8", align: "center" });
    }
    if (!s.step) txt(ctx, `Trong khay: ${s.S} phần`, b.x + b.w * 0.72, b.y + b.h * 0.34, { size: sm ? 13 : 21, weight: 800, color: "#fff", align: "center" }), txt(ctx, "kéo hoặc chạm vào bát", b.x + b.w * 0.72, b.y + b.h * 0.66, { size: sm ? 10.5 : 15, weight: 600, color: "#ffe9bf", align: "center" });
  } else for (const it of items(s, g)) {
    const [kind, id] = it.id.split("-"), hot = it.on && s._hover && !s._drag && inside(s._hover, boxOf(it)), kk = sm ? 0.78 : 1.5;
    card(ctx, it.x - it.w / 2, b.y + 2 - (hot ? 2 : 0), it.w, b.h - 4, sm ? 8 : 14, it.used ? "#ffe39a" : PAPER, 3);
    if (it.used) { ctx.lineWidth = 2; ctx.strokeStyle = PINK; rr(ctx, it.x - it.w / 2 + 1, b.y + 3, it.w - 2, b.h - 6, sm ? 7 : 13); ctx.stroke(); }
    if (!(s._drag?.id === it.id && s._drag.moved)) { const o = spot(s, it); at(ctx, o.x, o.y - (kind === "fruit" ? 0 : 1), kk, () => (kind === "fruit" ? pineapple(ctx, id, s._clock) : powder(ctx, id))); }
    block(ctx, sm && s.step ? { fresh: "Tươi", ice: "Ướp đá", boiled: "Đun sôi", gelatin: "Gelatin", double: "Gấp đôi", agar: "Agar" }[id] : (kind === "fruit" ? FRUITS : POWDERS)[id].name, it.x - it.w / 2 + 2, b.y + b.h - (sm ? 22 : 36), it.w - 4, sm ? 20 : 30, { size: sm ? 10 : 15, min: 7.5, weight: 700, align: "center", lh: 1.05 });
  }
}

function draw(ctx, s, view) {
  wake(s); turn(s);
  if (G && (G.w !== view.w || G.h !== view.h)) { s._at = {}; s._drag = null; } // another size of stage: everything lies in its new place at once
  const g = (G = geo(view, s)), list = pills(s, g);
  still(ctx, "back", 0, 0, g.w, g.h, q => backdrop(q, g));
  drawRail(ctx, s, g); drawBubble(ctx, s, g, list);
  ({ fit: sceneFit, feed: sceneFeed, tube: sceneTube, ruler: sceneRuler, load: sceneLoad, rack: sceneRack, tile: sceneTile, jelly: sceneJelly })[g.mode](ctx, s, g);
  drawStrip(ctx, s, g);
  hintTube(ctx, s, g);
  for (const p of list) drawPill(ctx, s, g, p);
  if (g.mode === "rack") for (const it of items(s, g)) if (s[`bath${it.id[1]}`] === "rack" || (s._drag?.id === it.id && s._drag.moved)) drawVial(ctx, s, g, it);
  if (g.mode === "tube" || g.mode === "tile") for (const it of items(s, g)) if (it.top && s._drag?.id === it.id && s._drag.moved) drawVial(ctx, s, g, it);
  if (s._drag?.moved && !s._drag.slide) { // what is in the hand rides on top
    const it = items(s, g).find(q => q.id === s._drag.id), o = it && spot(s, it), kk = g.small ? 0.85 : 1.6;
    if (it && g.mode === "jelly") at(ctx, o.x, o.y, kk, () => (it.id.startsWith("fruit") ? pineapple(ctx, it.id.slice(6), s._clock) : powder(ctx, it.id.slice(7))));
    if (it && g.mode === "load") at(ctx, o.x, o.y, g.small ? 0.8 : 1.4, () => { if (it.id === "scoop") { for (let i = 0; i < 4; i++) crumb(ctx, -14 + i * 9, -4 - (i % 2) * 7, 4.4, i - 1.4); line(ctx, "#8a5426", 6, 20, 0, 58, -24); bowl(ctx, 46, "#a86a34", "rgba(0,0,0,0)"); } else if (it.id === "inhibit") for (let i = 0; i < 6; i++) crumb(ctx, -20 + (i % 3) * 20, i < 3 ? -8 : 10, 5, i - 2, 4, STOP); else for (let i = 0; i < 6; i++) enzyme(ctx, -30 + (i % 3) * 30, i < 3 ? -12 : 14, 0.15, BODY[s.dough]); });
  }
  if ((g.mode === "load" || g.mode === "fit" || g.mode === "feed") && aim(s, g)) { const b = g.mode === "load" ? g.left : { x: g.ex - 104 * g.k, y: g.ey - 74 * g.k, w: 208 * g.k, h: 158 * g.k }; ctx.setLineDash([7, 5]); ctx.lineWidth = g.small ? 2 : 3; ctx.strokeStyle = PINK; rr(ctx, b.x + 3, b.y + 3, b.w - 6, b.h - 6, 16); ctx.stroke(); ctx.setLineDash([]); }
  if (s._b?.id === "wait") { // ten minutes on the clock
    const q = s._b.t / s._b.dur, r = g.small ? 44 : 92, x = g.cx, y = g.A.y + g.A.h / 2;
    ctx.fillStyle = "rgba(60,30,12,.35)"; rr(ctx, g.A.x, g.A.y, g.A.w, g.A.h, 14); ctx.fill();
    ctx.fillStyle = PINK; oval(ctx, x, y, r + (g.small ? 5 : 10)); ctx.fillStyle = PAPER; oval(ctx, x, y, r); ctx.fillStyle = "rgba(194,36,107,.2)"; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r * 0.86, -Math.PI / 2, -Math.PI / 2 + ease(q) * (TAU / 6)); ctx.fill();
    for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; line(ctx, INK, g.small ? 1.6 : 3, x + r * 0.78 * Math.sin(a), y - r * 0.78 * Math.cos(a), x + r * 0.9 * Math.sin(a), y - r * 0.9 * Math.cos(a)); }
    const a = ease(q) * (TAU / 6); line(ctx, PINK, g.small ? 3 : 6, x, y, x + r * 0.72 * Math.sin(a), y - r * 0.72 * Math.cos(a)); line(ctx, INK, g.small ? 3.4 : 7, x, y, x - r * 0.36, y - r * 0.24); ctx.fillStyle = INK; oval(ctx, x, y, g.small ? 3.4 : 7);
    txt(ctx, `${vn(10 * ease(q))} phút`, x, y + r * 0.5, { size: g.small ? 14 : 26, weight: 800, align: "center" });
  }
  if (s._party) { // petals fall everywhere but over the words
    const t = s._party.t, b = g.bub;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, g.w, g.h); ctx.rect(b.x + (g.small ? 32 : 84), b.y, b.w - (g.small ? 32 : 84), b.h); ctx.clip("evenodd");
    for (let i = 0; i < 34; i++) { ctx.save(); ctx.globalAlpha = clamp(2.8 - t, 0, 1); ctx.translate(rnd(i, 1) * g.w + Math.sin(t * 3 + i) * 12, -20 + (t * (0.35 + rnd(i, 2) * 0.4) - rnd(i, 3) * 0.25) * g.h); ctx.rotate(t * 4 + i); flower(ctx, 0, 0, g.small ? 6 : 12, i); ctx.restore(); }
    ctx.restore();
  }
  ctx.fillStyle = "rgba(60,24,10,.86)"; ctx.fillRect(0, g.foot.y, g.w, g.foot.h);
  txt(ctx, FOOT[s.job][g.small ? 1 : 0], g.w / 2, g.foot.y + g.foot.h / 2 + 0.5, { size: g.small ? 10.5 : 12.5, weight: 500, color: "#ffe9c4", align: "center", maxW: g.w - 8 });
  const over = !s._drag && s._hover && (list.some(p => inside(s._hover, p)) || items(s, g).some(it => it.on && inside(s._hover, boxOf(it))) || (slider(s, g) && inside(s._hover, slider(s, g))) || figures(g).some(f => Math.hypot(s._hover.x - f.x, s._hover.y - f.y) < f.r));
  ctx.canvas.style.cursor = s._drag ? "grabbing" : over ? "pointer" : "default";
}

// ---------- panel ----------
/** The same actions as in the scene, as plain buttons: question, tools, next. */
function bench(box, api) {
  box.style.display = "grid"; box.style.gap = "8px";
  const note = document.createElement("p"); note.className = "hint"; note.style.margin = "0"; note.setAttribute("aria-live", "polite");
  const rows = document.createElement("div"); rows.style.cssText = "display:grid;gap:8px"; box.append(note, rows);
  let shown = "";
  return () => {
    const s = api.state, list = actions(s), key = list.map(a => a.id + a.label).join("|");
    const text = message(s).text; if (note.textContent !== text) note.textContent = text;
    if (key === shown) return;
    shown = key;
    const had = document.activeElement?.dataset?.act;
    rows.replaceChildren(...list.map(a => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = (a.group === "guess" && !a.primary ? (stepOf(s).puzzle ? "Trả lời: " : "Đoán: ") : "") + a.label; b.dataset.act = a.id;
      if (a.primary) b.className = "primary";
      b.addEventListener("click", () => perform(api.state, api, a.id));
      return b;
    }));
    if (had) (rows.querySelector(`[data-act="${had}"]`) ?? rows.querySelector("button"))?.focus();
  };
}
const BATH_OPTIONS = [{ value: "rack", label: "Trên giá" }, ...BATH_IDS.map(id => ({ value: id, label: `${BATHS[id].name} ${BATHS[id].T} °C` }))];
const onRuler = (s, api) => { wake(s); report(s, api, measure(s) ?? []); };

mount({
  slug: "enzyme",
  version: "1.0.0",
  title: "Hoạt tính của enzyme",
  hint: "Enzyme được nặn bằng bột tò he. Mỗi việc: đoán trước, rồi tự tay kéo thả để kiểm tra. Chạm vào tò he trên cùng để đổi việc.",
  transport: false,
  initialState,
  sanitize: inc => sanitize(inc),
  step: tick,
  draw,
  pointer: { down: press, move: drag, up: drop, hover(p, s) { s._hover = p; } },
  controls: [
    { type: "select", key: "job", label: "Việc của em", options: JOB_IDS.map(id => ({ value: id, label: `${id}. ${JOBS[id].name}` })), onChange(s, api) { wake(s); begin(s, s.job); s._scene = ""; turn(s); api.redraw(); } },
    { type: "custom", render: bench },
    { type: "slider", key: "setT", label: "Đặt ống ở nhiệt độ", ...RANGE.setT, unit: "°C", digits: 0, visible: s => s.job === 2 && canMeasure(s), onCommit: onRuler },
    { type: "slider", key: "pH", label: "Đặt ống ở pH", ...RANGE.pH, digits: 1, visible: s => s.job === 3 && canMeasure(s), onCommit: onRuler },
    { type: "slider", key: "flag", label: "Lá cờ: em đoán (chuỗi/phút)", ...RANGE.flag, digits: 0, visible: s => s.job === 4 && !s.step && !s.guess },
    ...[1, 2, 3, 4].map(i => ({ type: "select", key: `bath${i}`, label: `Ống ${i} (${i < 4 ? "amylase" : "đối chứng"}) đặt ở`, options: BATH_OPTIONS, visible: s => s.job === 5, disabled: s => !canMove(s) || !!s._b, onCommit(s, api) { wake(s); if (s.last === "plan") s.last = ""; placed(s, api, i); } })),
    { type: "heading", label: "Tuỳ chỉnh" },
    { type: "select", key: "dough", label: "Màu bột nặn amylase", options: Object.entries(DOUGH).map(([value, label]) => ({ value, label })) },
  ],
  readouts: [
    { label: "Đang đo được", value: readout },
    { label: "Tò he đã nặn", value: s => `${s.finished.length}/${JOB_IDS.length}` },
  ],
});
