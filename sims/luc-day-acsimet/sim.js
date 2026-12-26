import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import * as M from "./model.js";
const { TANK, CUP, HANG_MAX, ITEMS, ITEM_IDS, LIQUID_NAMES, WATERS, LOADS, BAG, BAG_MAX, BAG_ROW, BED, HULLS, CRATE, CRATE_MAX, POOL, SUB, BALLAST, DEEP, SPOTS, NEAR, PLACES, PLACE_IDS, QUESTIONS, QUESTION_IDS, PAINTS } = M;

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const INK = "#22304a", CREAM = "#fff7e8", SOFT = "#5b6478";
const RED = "#cf3a35", BLUE = "#1565c0", GREEN = "#12805a", ORANGE = "#bd6310", PURPLE = "#7440bd"; // P, F_A, scale, support, hand
const TAU = Math.PI * 2;
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const ease = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const N = (v, d = 0) => `${fmt(v, d)} N`;

// ================================================================ drawing helpers
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); ctx.fill(); };
const poly = (ctx, ...p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); };
const line = (ctx, color, width, ...p) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (p.length === 6) ctx.quadraticCurveTo(p[2], p[3], p[4], p[5]); else for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
};
const down = (ctx, y0, y1, ...stops) => { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
const across = (ctx, x0, x1, ...stops) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };

// Text. "F_A" is set with a real subscript everywhere.
const setFont = (ctx, size, weight = 600) => { ctx.font = `${weight} ${size}px ${FONT}`; };
function widthOf(ctx, text, size, weight) {
  let w = 0;
  for (const part of text.split(/(F_A)/)) {
    if (part !== "F_A") { setFont(ctx, size, weight); w += ctx.measureText(part).width; continue; }
    setFont(ctx, size, weight); w += ctx.measureText("F").width;
    setFont(ctx, size * 0.7, weight); w += ctx.measureText("A").width;
  }
  return w;
}
function txt(ctx, text, x, y, { size = 14, weight = 600, color = INK, align = "left", halo } = {}) {
  let at = align === "left" ? x : x - widthOf(ctx, text, size, weight) * (align === "center" ? 0.5 : 1);
  ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  const put = (t, s, dy) => {
    setFont(ctx, s, weight);
    if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(2.5, size * 0.28); ctx.strokeText(t, at, y + dy); }
    ctx.fillStyle = color; ctx.fillText(t, at, y + dy);
    at += ctx.measureText(t).width;
  };
  for (const part of text.split(/(F_A)/)) if (part === "F_A") { put("F", size, 0); put("A", size * 0.7, size * 0.26); } else if (part) put(part, size, 0);
}
function wrap(ctx, text, maxW, size, weight) {
  const lines = [];
  let cur = "";
  for (const word of text.split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && widthOf(ctx, next, size, weight) > maxW) { lines.push(cur); cur = word; } else cur = next;
  }
  return [...lines, cur];
}
/** Wrapped text that shrinks until it fits. Returns the y below it. */
function block(ctx, text, x, y, maxW, { size, min = size - 3, lines: most = 2, gap = 1.28, weight = 600, ...style }) {
  let rows = wrap(ctx, text, maxW, size, weight);
  while (rows.length > most && size > min) rows = wrap(ctx, text, maxW, (size -= 0.5), weight);
  for (let w = maxW - 10; rows.length === 2 && w > maxW * 0.55; w -= 10) { // even out two lines: no single word left alone
    const next = wrap(ctx, text, w, size, weight);
    if (next.length > 2) break;
    rows = next;
  }
  rows.forEach((row, i) => txt(ctx, row, x, y + (i + 0.5) * size * gap, { size, weight, ...style }));
  return y + rows.length * size * gap;
}

/** A force arrow with its value. All arrows of one picture share one scale (px per newton). */
function force(ctx, x, y, dy, color, text, { side = 1, small, low = Infinity }) {
  const len = Math.abs(dy), dir = Math.sign(dy) || 1;
  const head = Math.min(small ? 8 : 13, len * 0.7), wide = small ? 3 : 5;
  const shape = (extra, c) => {
    ctx.strokeStyle = ctx.fillStyle = c; ctx.lineCap = "butt"; ctx.lineJoin = "round"; ctx.lineWidth = wide + extra * 2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + dy - dir * head * 0.8); ctx.stroke();
    ctx.lineWidth = extra * 2;
    poly(ctx, x, y + dy, x - head * 0.62, y + dy - dir * head, x + head * 0.62, y + dy - dir * head);
    ctx.fill(); if (extra) ctx.stroke();
  };
  if (len > 1.5) { shape(small ? 1.2 : 2, "rgba(255,255,255,.9)"); shape(0, color); }
  if (!text) return;
  const size = small ? 10.5 : 14, w = widthOf(ctx, text, size, 700) + (small ? 7 : 12), h = size + (small ? 5 : 8);
  const lx = side === 0 ? x - w / 2 : side > 0 ? x + (small ? 6 : 11) : x - (small ? 6 : 11) - w;
  const ly = Math.min(low - h / 2, y + dy - dir * (side === 0 ? -h * 0.7 : Math.min(len * 0.5, small ? 6 : 10)));
  ctx.fillStyle = "rgba(255,255,255,.92)"; rr(ctx, lx, ly - h / 2, w, h, h / 2); ctx.fill();
  txt(ctx, text, lx + w / 2, ly + 0.5, { size, weight: 700, color, align: "center" });
}

// ================================================================ the port at sunrise: painted once per size
const cache = {};
function painted(ctx, key, w, h, paint) {
  const dpr = window.devicePixelRatio || 1;
  const id = `${key}:${w}x${h}:${dpr}`;
  const slot = key.split(":")[0];
  if (cache[slot]?.id !== id) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const c = canvas.getContext("2d");
    c.scale(dpr, dpr);
    paint(c);
    cache[slot] = { id, canvas };
  }
  ctx.drawImage(cache[slot].canvas, 0, 0, w, h);
}

/** A limestone tower standing in the water. */
function karst(ctx, x, base, w, h, stone, green, seed) {
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    pts.push([x - w / 2 + w * t, base - h * Math.sin(Math.PI * clamp(t, 0.012, 0.988)) ** 0.42 * (0.8 + 0.24 * rnd(seed, i)) * (0.72 + 0.5 * rnd(seed + 3, Math.floor(i / 4)))]);
  }
  ctx.beginPath(); ctx.moveTo(x - w / 2, base);
  for (let i = 0; i < 12; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  ctx.lineTo(x + w / 2, base); ctx.closePath();
  ctx.fillStyle = down(ctx, base - h, base, green, stone, stone); ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = "rgba(255,240,215,.22)";
  for (let i = 0; i < 7; i++) { const px = x - w * 0.4 + w * 0.8 * rnd(seed, i + 20); ctx.fillRect(px, base - h * (0.2 + 0.6 * rnd(seed, i + 30)), w * 0.02 + 1, h * 0.35); }
  ctx.restore();
}

/** Sky, sun and islands down to the horizon line `hor`; k scales the scenery. */
function paintSky(ctx, w, top, hor, k) {
  ctx.fillStyle = down(ctx, 0, hor, "#ef8f7c", "#f8b183", "#ffd9a0", "#fff0cd"); ctx.fillRect(0, 0, w, hor + 1);
  const sx = w * 0.69, sy = hor - 46 * k, r = 30 * k;
  const glow = ctx.createRadialGradient(sx, sy, r * 0.6, sx, sy, r * 7);
  glow.addColorStop(0, "rgba(255,250,214,.95)"); glow.addColorStop(0.3, "rgba(255,226,150,.45)"); glow.addColorStop(1, "rgba(255,210,140,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, hor);
  ctx.fillStyle = "#fffbe2"; oval(ctx, sx, sy, r);
  ctx.fillStyle = "rgba(255,246,226,.6)";
  for (let i = 0; i < 5; i++) { const y = top + (hor - top) * (0.1 + 0.1 * i), x = w * ((0.13 + i * 0.27) % 1); rr(ctx, x, y, (70 + 60 * rnd(i, 1)) * k, 5 * k, 3 * k); ctx.fill(); rr(ctx, x + 24 * k, y - 6 * k, 60 * k, 5 * k, 3 * k); ctx.fill(); }
  const isles = [[0.05, 150, 150, 0], [0.29, 190, 100, 0], [0.5, 110, 76, 0], [0.9, 210, 128, 0], [0.17, 110, 118, 1], [0.4, 74, 62, 1], [0.985, 120, 150, 1], [0.81, 60, 54, 1]];
  for (const [fx, iw, ih, near] of isles) karst(ctx, fx * w, hor + 1, iw * k, Math.min(ih * k, hor - top - 4), near ? "#a9808c" : "#e3b1a4", near ? "#7d8c79" : "#d3b09c", fx * 100);
  ctx.fillStyle = down(ctx, hor - 26 * k, hor, "rgba(255,240,210,0)", "rgba(255,240,210,.75)"); ctx.fillRect(0, hor - 26 * k, w, 26 * k);
}

/** Three-sailed junk of the bay, seen from the side. */
function junk(ctx, x, y, k, rock) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rock); ctx.scale(k, k);
  for (const [sx, sw, sh] of [[-15, 15, 30], [1, 20, 44], [18, 14, 28]]) {
    line(ctx, "#54332c", 1.4, sx, -5, sx, -8 - sh);
    ctx.fillStyle = "#b34a35"; ctx.beginPath(); ctx.moveTo(sx - sw * 0.35, -9); ctx.quadraticCurveTo(sx - sw * 0.55, -9 - sh * 0.6, sx - 1, -8 - sh); ctx.quadraticCurveTo(sx + sw * 0.75, -8 - sh * 0.8, sx + sw * 0.62, -10); ctx.closePath(); ctx.fill();
    for (let i = 1; i < 4; i++) line(ctx, "rgba(70,20,16,.5)", 0.8, sx - sw * 0.44, -9 - (sh * i) / 4.6, sx + sw * 0.64, -10 - (sh * i) / 4.4);
  }
  ctx.fillStyle = "#54332c"; ctx.beginPath(); ctx.moveTo(-30, -9); ctx.lineTo(31, -7); ctx.quadraticCurveTo(25, 2, 14, 3); ctx.lineTo(-20, 3); ctx.quadraticCurveTo(-27, 1, -30, -9); ctx.fill();
  line(ctx, "#e8b45c", 1, -28, -6, 29, -4.6);
  ctx.restore();
}

const TINTS = { // open water: surface, middle, deep
  river: ["#5fb7a4", "#2c8480", "#12515c"], sea: ["#4fb0c4", "#1f789a", "#0e4569"], dead: ["#86d3cf", "#47a7b0", "#1f7284"],
};

/** The water of the port, cut open: surface at `surf`, bed at `bed`. */
function paintDepth(ctx, g, s, extra) {
  const { w, h, surf, bed, k } = g;
  paintSky(ctx, w, g.top, surf, k * 0.62);
  const tint = TINTS[s.water];
  ctx.fillStyle = down(ctx, surf, bed, ...tint); ctx.fillRect(0, surf, w, h - surf);
  ctx.save(); ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 6; i++) { // light
    const x = w * (0.12 + 0.17 * i) + 10 * rnd(i, 2), wide = (18 + 34 * rnd(i, 1)) * k;
    ctx.fillStyle = down(ctx, surf, lerp(surf, bed, 0.9), "rgba(255,240,190,.28)", "rgba(255,240,190,0)");
    poly(ctx, x, surf, x + wide, surf, x + wide * 1.7 - 70 * k, bed, x - 70 * k - wide * 0.4, bed); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "rgba(10,60,70,.22)"; // rocks far away
  for (let i = 0; i < 5; i++) karst(ctx, w * (0.08 + 0.22 * i), bed + 4, (120 + 80 * rnd(i, 4)) * k, (bed - surf) * (0.2 + 0.3 * rnd(i, 5)), "rgba(12,66,78,.3)", "rgba(12,66,78,.12)", i + 40);
  extra?.(ctx);
  ctx.fillStyle = down(ctx, bed - 6, h, "#d9bd86", "#a98753"); // sand
  ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, bed);
  for (let i = 0; i <= 14; i++) ctx.lineTo((w * i) / 14, bed + Math.sin(i * 1.9) * 2.2 * k);
  ctx.lineTo(w, h); ctx.fill();
  for (let i = 0; i < 26; i++) { ctx.fillStyle = i % 3 ? "rgba(120,90,50,.35)" : "rgba(255,245,215,.6)"; oval(ctx, rnd(i, 7) * w, bed + (4 + 12 * rnd(i, 8)) * k, (1.5 + 3 * rnd(i, 9)) * k, 1.4 * k); }
  if (s.water === "dead") { ctx.fillStyle = "rgba(255,255,255,.85)"; for (let i = 0; i < 12; i++) { const x = rnd(i, 17) * w, z = (3 + 5 * rnd(i, 18)) * k; poly(ctx, x - z, bed + 3, x, bed + 3 - z * 1.3, x + z, bed + 3); ctx.fill(); } } // salt crystals, no weed or fish here
}
function weeds(ctx, g, s, clock, spots) {
  if (s.water === "dead") return;
  for (const [fx, n] of spots) for (let i = 0; i < n; i++) {
    const x = fx * g.w + (i - n / 2) * 9 * g.k, tall = (34 + 34 * rnd(i, fx * 90)) * g.k, sway = Math.sin(clock * 1.1 + i + fx * 9) * 7 * g.k;
    line(ctx, i % 2 ? "#3d8f5d" : "#2a7352", 3.6 * g.k, x, g.bed + 3, x + sway * 0.2, g.bed - tall * 0.5, x + sway, g.bed - tall);
  }
}
function fish(ctx, g, s, clock, n = 4) {
  if (s.water === "dead") return;
  for (let i = 0; i < n; i++) {
    const dir = i % 2 ? 1 : -1, span = g.w + 80;
    const x = (((dir * clock * (12 + 7 * i) * g.k + rnd(i, 61) * span) % span) + span) % span - 40, y = lerp(g.surf, g.bed, 0.25 + 0.6 * rnd(i, 62)) + Math.sin(clock * 1.3 + i) * 4;
    ctx.save(); ctx.translate(x, y); ctx.scale(dir * g.k * 0.9, g.k * 0.9); ctx.globalAlpha = 0.75;
    ctx.fillStyle = ["#ffb870", "#f7e0a0", "#ff9078", "#cfe9e0"][i % 4];
    oval(ctx, 0, 0, 11, 5.5); poly(ctx, -9, 0, -18, -6 + Math.sin(clock * 9 + i) * 2, -18, 6 + Math.sin(clock * 9 + i) * 2); ctx.fill();
    ctx.fillStyle = INK; oval(ctx, 6, -1, 1.2); ctx.restore();
  }
}
function waves(ctx, x0, x1, y, clock, k, color = "rgba(255,255,255,.75)") {
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.2, 2.2 * k); ctx.beginPath();
  for (let x = x0; x <= x1 + 6; x += 6) { const yy = y + Math.sin(x * 0.045 / k + clock * 1.7) * 1.4 * k; x === x0 ? ctx.moveTo(x, yy) : ctx.lineTo(Math.min(x, x1), yy); }
  ctx.stroke();
}
function bubbles(ctx, x, y, up, wide, clock, n, k) {
  ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = Math.max(0.8, 1.2 * k);
  for (let i = 0; i < n; i++) {
    const t = (clock * (0.5 + 0.3 * rnd(i, 1)) + rnd(i, 2)) % 1;
    ctx.globalAlpha = 1 - t; ctx.beginPath(); ctx.arc(x + (rnd(i, 3) - 0.5) * wide + Math.sin(clock * 5 + i) * 2 * k, y - t * up, (1.6 + 3 * rnd(i, 4)) * k, 0, TAU); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ================================================================ Rái, the otter who runs the dock
/** Head only, about 60 units wide, origin at its middle. hat: "cap" | "mask" | "". */
function otterHead(ctx, mood, clock, hat = "cap") {
  const blink = (clock + 0.7) % 4.1 < 0.12;
  ctx.fillStyle = "#6f452d"; oval(ctx, -23, -15, 7); oval(ctx, 23, -15, 7);
  ctx.fillStyle = "#c98f68"; oval(ctx, -23, -14, 3.6); oval(ctx, 23, -14, 3.6);
  ctx.fillStyle = down(ctx, -27, 25, "#96623f", "#7a4c31"); oval(ctx, 0, 0, 29, 26);
  ctx.fillStyle = "#f3ddbd"; oval(ctx, 0, 11, 19, 13);
  ctx.fillStyle = "#3b2620"; oval(ctx, 0, 4, 5.6, 3.9);
  ctx.fillStyle = "rgba(255,255,255,.6)"; oval(ctx, -1.6, 2.8, 1.6, 0.9);
  for (const k of [-1, 1]) {
    if (mood === "happy") { ctx.strokeStyle = "#2b1c18"; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(k * 11.5, -4, 4.2, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else { ctx.fillStyle = "#2b1c18"; oval(ctx, k * 11.5, -5, 3.4, blink ? 0.6 : 4.1); if (!blink) { ctx.fillStyle = "#fff"; oval(ctx, k * 11.5 + 1.2, -6.6, 1.2); } }
    ctx.fillStyle = "rgba(240,120,90,.35)"; oval(ctx, k * 19, 4, 4.4, 3);
    for (const d of [-2, 2.5]) line(ctx, "rgba(70,45,35,.55)", 0.9, k * 11, 11 + d * 0.6, k * 31, 9 + d * 2.2);
  }
  if (mood === "happy") { ctx.fillStyle = "#a83b3e"; ctx.beginPath(); ctx.arc(0, 12, 6.4, 0, Math.PI); ctx.fill(); ctx.fillStyle = "#ff9d92"; oval(ctx, 0, 16, 3.4, 1.8); }
  else if (mood === "worry") line(ctx, "#5a3426", 1.8, -5, 16, 0, 13.4, 5, 16);
  else { line(ctx, "#5a3426", 1.7, 0, 8, -2.4, 13, -7, 12); line(ctx, "#5a3426", 1.7, 0, 8, 2.4, 13, 7, 12); }
  if (hat === "cap") {
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(-21, -20); ctx.quadraticCurveTo(-27, -39, 0, -39); ctx.quadraticCurveTo(27, -39, 21, -20); ctx.fill();
    ctx.fillStyle = "#24406e"; rr(ctx, -21.5, -24, 43, 7, 2); ctx.fill();
    ctx.fillStyle = "#1b2f52"; ctx.beginPath(); ctx.ellipse(0, -17.5, 21, 4.6, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = "#f3c14b"; oval(ctx, 0, -28, 4);
  } else if (hat === "mask") {
    line(ctx, "#24406e", 4, -29, -5, 29, -5);
    ctx.fillStyle = "rgba(190,238,245,.5)"; rr(ctx, -21, -15, 42, 19, 9); ctx.fill();
    ctx.strokeStyle = "#f2762e"; ctx.lineWidth = 3.4; rr(ctx, -21, -15, 42, 19, 9); ctx.stroke();
  }
}
function otterStanding(ctx, x, y, k, mood, clock) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k * (1 + Math.sin(clock * 2.2) * 0.008));
  ctx.fillStyle = "rgba(40,20,20,.22)"; oval(ctx, 0, 0, 34, 6);
  line(ctx, "#6f452d", 13, 14, -12, 44, -8, 48 + Math.sin(clock * 2) * 4, -30);
  ctx.fillStyle = "#6f452d"; oval(ctx, -13, -5, 13, 6); oval(ctx, 13, -5, 13, 6);
  ctx.fillStyle = down(ctx, -78, 0, "#8e5c3b", "#744930"); rr(ctx, -25, -80, 50, 78, [22, 22, 26, 26]); ctx.fill();
  ctx.fillStyle = "#f3ddbd"; oval(ctx, 0, -24, 16, 20);
  ctx.fillStyle = down(ctx, -76, -36, "#ff8b3d", "#e5662a"); rr(ctx, -26, -74, 52, 38, 9); ctx.fill();
  line(ctx, "#fff", 3.4, 0, -74, 0, -37); for (const yy of [-64, -47]) line(ctx, "#ffd66b", 4, -25, yy, 25, yy);
  const wave = mood === "happy" ? Math.sin(clock * 9) * 6 : 0;
  line(ctx, "#8e5c3b", 10, -23, -64, -40, -54, -36, -36);
  if (mood === "happy") line(ctx, "#8e5c3b", 10, 23, -64, 42, -72, 42 + wave, -98); else line(ctx, "#8e5c3b", 10, 23, -64, 39, -52, 31, -38);
  ctx.translate(0, -98); otterHead(ctx, mood, clock); ctx.restore();
}
function otterDiver(ctx, x, y, k, mood, clock) {
  ctx.save(); ctx.translate(x, y + Math.sin(clock * 1.6) * 4 * k); ctx.scale(k, k);
  const kick = Math.sin(clock * 5) * 7;
  for (const d of [-1, 1]) { line(ctx, "#744930", 9, 40, 6 + d * 5, 62, 8 + d * kick * 0.5); ctx.fillStyle = "#f2762e"; poly(ctx, 60, 4 + d * kick * 0.5, 84, -4 + d * kick, 84, 18 + d * kick, 60, 12 + d * kick * 0.5); ctx.fill(); }
  line(ctx, "#6f452d", 10, 38, 0, 60, -8, 78, -22 + kick);
  ctx.fillStyle = down(ctx, -16, 18, "#8e5c3b", "#744930"); oval(ctx, 18, 3, 32, 17, 0.12);
  ctx.fillStyle = "#f7c948"; rr(ctx, 6, -26, 38, 14, 7); ctx.fill(); ctx.fillStyle = "#24406e"; ctx.fillRect(18, -27, 5, 16);
  line(ctx, "#8e5c3b", 8, -4, 12, -18, 24, -34, 20 + kick * 0.4);
  ctx.translate(-26, -8); ctx.scale(0.82, 0.82); otterHead(ctx, mood, clock, "mask"); ctx.restore();
}

// ================================================================ things on the rope: origin at the bottom centre, w × h px
const PAINT_ITEM = {
  stone(ctx, w, h) {
    ctx.fillStyle = down(ctx, -h, 0, "#b9b4b0", "#857f80");
    poly(ctx, -w * 0.5, -h * 0.94, -w * 0.38, -h, w * 0.42, -h, w * 0.5, -h * 0.9, w * 0.5, -h * 0.06, w * 0.44, 0, -w * 0.45, 0, -w * 0.5, -h * 0.08); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.25)"; poly(ctx, -w * 0.5, -h * 0.94, -w * 0.38, -h, w * 0.42, -h, w * 0.24, -h * 0.82, -w * 0.4, -h * 0.8); ctx.fill();
    ctx.fillStyle = "rgba(40,30,40,.18)"; poly(ctx, w * 0.24, -h * 0.82, w * 0.42, -h, w * 0.5, -h * 0.9, w * 0.5, -h * 0.06, w * 0.44, 0, w * 0.3, -h * 0.1); ctx.fill();
    for (let i = 0; i < 26; i++) { ctx.fillStyle = i % 3 ? "rgba(60,52,60,.4)" : "rgba(255,250,245,.6)"; oval(ctx, (rnd(i, 1) - 0.5) * w * 0.88, -h * (0.06 + 0.86 * rnd(i, 2)), w * 0.016 + 0.3); }
    ctx.strokeStyle = "rgba(60,50,60,.55)"; ctx.lineWidth = Math.max(1, w * 0.012); ctx.beginPath(); ctx.moveTo(-w * 0.18, -h); ctx.lineTo(-w * 0.1, -h * 0.66); ctx.lineTo(-w * 0.24, -h * 0.44); ctx.stroke();
  },
  steel(ctx, w, h) {
    ctx.fillStyle = across(ctx, -w / 2, w / 2, "#5e7088", "#b7c6d6", "#8296ac", "#46566e"); rr(ctx, -w / 2, -h, w, h, w * 0.07); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.28)"; rr(ctx, -w * 0.42, -h * 0.94, w * 0.84, h * 0.1, w * 0.04); ctx.fill();
    ctx.strokeStyle = "rgba(25,40,62,.5)"; ctx.lineWidth = Math.max(1, w * 0.02); rr(ctx, -w * 0.36, -h * 0.76, w * 0.72, h * 0.58, w * 0.05); ctx.stroke();
    ctx.fillStyle = "rgba(25,40,62,.6)"; for (const x of [-0.42, 0.42]) for (const y of [-0.9, -0.1]) oval(ctx, x * w, y * h, w * 0.025);
  },
  wood(ctx, w, h) {
    ctx.fillStyle = down(ctx, -h, 0, "#d9a566", "#a86f3a"); rr(ctx, -w / 2, -h, w, h, h * 0.08); ctx.fill();
    ctx.save(); ctx.clip();
    for (let i = 0; i < 7; i++) line(ctx, "rgba(110,62,26,.45)", Math.max(0.8, h * 0.02), -w * 0.5, -h * (0.08 + 0.14 * i), w * (rnd(i, 4) - 0.5) * 0.4, -h * (0.12 + 0.14 * i + 0.05 * rnd(i, 3)), w * 0.5, -h * (0.07 + 0.14 * i));
    ctx.fillStyle = "rgba(110,62,26,.5)"; oval(ctx, w * 0.16, -h * 0.46, w * 0.06, h * 0.08); ctx.fillStyle = "#c98f50"; oval(ctx, w * 0.16, -h * 0.46, w * 0.03, h * 0.04);
    ctx.restore();
    ctx.fillStyle = "#6d4423"; ctx.fillRect(-w * 0.38, -h, w * 0.05, h); ctx.fillRect(w * 0.33, -h, w * 0.05, h);
  },
  pebble(ctx, w, h) {
    ctx.fillStyle = down(ctx, -h, 0, "#8fa0a6", "#4d5d68"); oval(ctx, 0, -h / 2, w / 2, h / 2);
    ctx.save(); ctx.clip(); line(ctx, "rgba(255,255,255,.55)", h * 0.09, -w * 0.5, -h * 0.3, 0, -h * 0.62, w * 0.5, -h * 0.42); line(ctx, "rgba(255,255,255,.3)", h * 0.05, -w * 0.5, -h * 0.12, 0, -h * 0.4, w * 0.5, -h * 0.2); ctx.restore();
    ctx.fillStyle = "rgba(255,255,255,.35)"; oval(ctx, -w * 0.18, -h * 0.76, w * 0.14, h * 0.09, -0.2);
  },
  egg(ctx, w, h) {
    ctx.fillStyle = down(ctx, -h, 0, "#fffaf0", "#f5e6c8", "#d9bf94"); oval(ctx, 0, -h / 2, w / 2, h / 2);
    ctx.fillStyle = "rgba(150,110,70,.35)"; for (let i = 0; i < 22; i++) { const a = rnd(i, 5) * TAU, q = Math.sqrt(rnd(i, 6)) * 0.44; oval(ctx, Math.cos(a) * q * w, -h / 2 + Math.sin(a) * q * h, w * 0.007 + 0.4); }
    ctx.fillStyle = "rgba(255,255,255,.75)"; oval(ctx, -w * 0.17, -h * 0.74, w * 0.12, h * 0.07, -0.35);
  },
  box(ctx, w, h, s) {
    ctx.fillStyle = "#2a8b86"; rr(ctx, -w / 2, -h, w, h, w * 0.05); ctx.fill();
    ctx.fillStyle = "#3fa8a0"; for (let i = 0; i < 4; i++) ctx.fillRect(-w * 0.44, -h * (0.94 - i * 0.235), w * 0.88, h * 0.19);
    ctx.fillStyle = "#1d6d6b"; ctx.fillRect(-w / 2, -h * 0.98, w * 0.09, h * 0.96); ctx.fillRect(w * 0.41, -h * 0.98, w * 0.09, h * 0.96);
    ctx.fillStyle = CREAM; rr(ctx, -w * 0.34, -h * 0.67, w * 0.68, h * 0.34, w * 0.03); ctx.fill();
    if (w > 26) txt(ctx, `${fmt(s.boxMass, 1)} kg`, 0, -h * 0.5, { size: Math.min(w * 0.2, 17), weight: 800, align: "center", color: "#1d5b5a" });
  },
};
/** Sling around the body, up to the hook at (0, −h − up). */
function sling(ctx, w, h, up, flat) {
  const c = "#7d4a2a", t = Math.max(1.3, w * 0.024);
  if (flat) { line(ctx, c, t, -w * 0.3, -h, 0, -h - up); line(ctx, c, t, w * 0.3, -h, 0, -h - up); return; }
  ctx.strokeStyle = c; ctx.lineWidth = t; ctx.beginPath(); ctx.ellipse(0, -h / 2, w * 0.24, h / 2, 0, 0, TAU); ctx.stroke();
  line(ctx, c, t, -w * 0.12, -h * 0.94, 0, -h - up); line(ctx, c, t, w * 0.12, -h * 0.94, 0, -h - up);
}

// ================================================================ things of the port, in metres (1 unit = 1 m), origin bottom centre
const PAINT_LOAD = {
  coins(ctx) {
    ctx.fillStyle = "#f3c14b"; for (let i = 0; i < 9; i++) oval(ctx, -0.32 + 0.08 * i, -0.46 - 0.05 * rnd(i, 1), 0.075, 0.05);
    ctx.fillStyle = down(ctx, -0.45, 0, "#9b5e35", "#6d3c22"); rr(ctx, -0.5, -0.44, 1, 0.44, 0.03); ctx.fill();
    ctx.fillStyle = down(ctx, -0.7, -0.45, "#b8733f", "#84492a"); ctx.beginPath(); ctx.moveTo(-0.5, -0.46); ctx.quadraticCurveTo(-0.5, -0.7, -0.3, -0.7); ctx.lineTo(0.3, -0.7); ctx.quadraticCurveTo(0.5, -0.7, 0.5, -0.46); ctx.quadraticCurveTo(0, -0.52, -0.5, -0.46); ctx.fill();
    ctx.fillStyle = "#d9a531"; for (const x of [-0.5, -0.25, 0.19, 0.44]) ctx.fillRect(x, -0.44, 0.06, 0.44);
    for (const x of [-0.25, 0.19]) ctx.fillRect(x, -0.7, 0.06, 0.2);
    ctx.fillRect(-0.5, -0.45, 1, 0.045); rr(ctx, -0.08, -0.45, 0.16, 0.17, 0.02); ctx.fill(); ctx.fillStyle = "#4a2413"; oval(ctx, 0, -0.38, 0.028); ctx.fillRect(-0.012, -0.38, 0.024, 0.07);
  },
  cannon(ctx) {
    ctx.fillStyle = down(ctx, -0.45, 0, "#7fb39a", "#3f7a68", "#28544a");
    ctx.beginPath(); ctx.moveTo(-0.8, -0.43); ctx.lineTo(0.72, -0.35); ctx.lineTo(0.72, -0.09); ctx.lineTo(-0.8, 0); ctx.quadraticCurveTo(-0.88, -0.2, -0.8, -0.43); ctx.fill();
    oval(ctx, -0.88, -0.215, 0.07); rr(ctx, 0.7, -0.4, 0.12, 0.36, 0.03); ctx.fill(); rr(ctx, 0.82, -0.37, 0.13, 0.3, 0.03); ctx.fill();
    ctx.fillStyle = "#b98a3a"; for (const [x, a, b] of [[-0.62, 0.42, 0.41], [-0.25, 0.4, 0.37], [0.2, 0.38, 0.33]]) ctx.fillRect(x, -a, 0.05, b);
    ctx.fillStyle = "#28544a"; oval(ctx, -0.02, -0.2, 0.075); line(ctx, "#28544a", 0.04, -0.4, -0.42, -0.3, -0.52, -0.2, -0.405);
    ctx.fillStyle = "#e7d5b0"; for (let i = 0; i < 7; i++) oval(ctx, -0.7 + rnd(i, 3) * 1.3, -0.08 - 0.2 * rnd(i, 4), 0.025);
  },
  statue(ctx) { // a nghê, the guardian of village gates
    ctx.fillStyle = down(ctx, -1.1, 0, "#c5c3b4", "#87887e");
    rr(ctx, -0.5, -0.16, 1, 0.16, 0.03); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-0.3, -0.16); ctx.quadraticCurveTo(-0.52, -0.42, -0.26, -0.72); ctx.lineTo(0.14, -0.78); ctx.quadraticCurveTo(0.34, -0.5, 0.3, -0.16); ctx.fill();
    line(ctx, "#a9a99c", 0.11, -0.36, -0.24, -0.56, -0.5, -0.4, -0.74); // tail
    ctx.fillStyle = "#b4b3a5"; rr(ctx, 0.08, -0.52, 0.15, 0.38, 0.06); ctx.fill(); rr(ctx, 0.06, -0.21, 0.26, 0.09, 0.04); ctx.fill(); rr(ctx, -0.3, -0.22, 0.3, 0.1, 0.05); ctx.fill();
    ctx.fillStyle = "#c9c7b8"; rr(ctx, -0.12, -1.08, 0.46, 0.36, 0.13); ctx.fill(); rr(ctx, 0.14, -0.92, 0.26, 0.18, 0.07); ctx.fill();
    ctx.fillStyle = "#93948a"; for (let i = 0; i < 6; i++) oval(ctx, -0.16 - 0.03 * Math.sin(i), -1.02 + 0.09 * i, 0.065);
    poly(ctx, -0.06, -1.05, -0.02, -1.1, 0.06, -1.04); ctx.fill();
    ctx.fillStyle = "#55574f"; oval(ctx, 0.15, -0.95, 0.035); line(ctx, "#55574f", 0.022, 0.2, -0.81, 0.3, -0.78, 0.39, -0.82);
    ctx.fillStyle = "rgba(70,120,80,.5)"; for (let i = 0; i < 6; i++) oval(ctx, -0.4 + 0.75 * rnd(i, 8), -0.1 - 0.4 * rnd(i, 9), 0.07, 0.03);
  },
  log(ctx) {
    ctx.fillStyle = down(ctx, -0.6, 0, "#8a5b3b", "#5c3823", "#3f2619");
    ctx.beginPath(); ctx.moveTo(-0.95, -0.6); ctx.lineTo(0.98, -0.57); ctx.lineTo(1.2, -0.3); ctx.lineTo(0.98, -0.03); ctx.lineTo(-0.95, 0); ctx.quadraticCurveTo(-1.2, -0.3, -0.95, -0.6); ctx.fill();
    ctx.fillStyle = "#b98457"; oval(ctx, -1.02, -0.3, 0.16, 0.3); ctx.strokeStyle = "#7d4f30"; ctx.lineWidth = 0.022; for (const q of [0.3, 0.6]) { ctx.beginPath(); ctx.ellipse(-1.02, -0.3, 0.16 * q, 0.3 * q, 0, 0, TAU); ctx.stroke(); }
    for (let i = 0; i < 6; i++) line(ctx, "rgba(30,16,8,.45)", 0.02, -0.75 + 0.1 * i, -0.52 + 0.08 * i, 0.3 + 0.1 * i, -0.5 + 0.08 * i);
    ctx.fillStyle = "rgba(90,160,110,.7)"; for (let i = 0; i < 6; i++) oval(ctx, -0.7 + 0.28 * i, -0.56, 0.09, 0.03);
  },
};
const BAG_COLORS = ["#ff8a3c", "#f7c43f", "#ef6a5a"];
/** Lift bag: open below, straps meet at (0, 0.3). f = how full, 0…1. */
function liftBag(ctx, f, i, small) {
  const wide = lerp(0.1, 0.25, f), tall = lerp(0.42, 0.8, f), c = BAG_COLORS[i % 3];
  line(ctx, "#f5e3bd", small ? 0.03 : 0.018, -wide * 0.6, -0.02, 0, 0.32); line(ctx, "#f5e3bd", small ? 0.03 : 0.018, wide * 0.6, -0.02, 0, 0.32);
  ctx.fillStyle = "rgba(60,20,10,.5)"; oval(ctx, 0, 0, wide * 0.62, 0.035);
  ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-wide * 0.62, 0); ctx.bezierCurveTo(-wide * 1.05, -tall * 0.3, -wide * 1.15, -tall, 0, -tall); ctx.bezierCurveTo(wide * 1.15, -tall, wide * 1.05, -tall * 0.3, wide * 0.62, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.35)"; oval(ctx, -wide * 0.42, -tall * 0.62, wide * 0.17, tall * 0.2, 0.12);
  line(ctx, "rgba(120,40,10,.4)", 0.02, 0, -tall, 0, -0.02); line(ctx, "rgba(120,40,10,.35)", 0.02, wide * 0.5, -tall * 0.93, wide * 0.72, -tall * 0.45, wide * 0.38, -0.01);
}
function crate(ctx, i = 0) { // 0,5 m × 0,3 m
  ctx.fillStyle = ["#d79c55", "#c98a47", "#e0ab66"][i % 3]; rr(ctx, -0.245, -0.295, 0.49, 0.295, 0.015); ctx.fill();
  ctx.strokeStyle = "#8a5526"; ctx.lineWidth = 0.022; rr(ctx, -0.235, -0.285, 0.47, 0.275, 0.012); ctx.stroke();
  line(ctx, "#8a5526", 0.018, -0.23, -0.1, 0.23, -0.1); line(ctx, "#8a5526", 0.018, -0.23, -0.19, 0.23, -0.19);
}
function jar(ctx, clock, got) { // old pottery, about 0,5 m
  ctx.fillStyle = across(ctx, -0.2, 0.2, "#d8794a", "#f0a070", "#a34e2c"); ctx.beginPath(); ctx.moveTo(-0.08, -0.52); ctx.lineTo(0.08, -0.52); ctx.lineTo(0.07, -0.43); ctx.bezierCurveTo(0.32, -0.36, 0.2, -0.05, 0.1, 0); ctx.lineTo(-0.1, 0); ctx.bezierCurveTo(-0.2, -0.05, -0.32, -0.36, -0.07, -0.43); ctx.fill();
  line(ctx, "#fbe0bb", 0.03, -0.18, -0.27, 0, -0.22, 0.18, -0.27); line(ctx, "#fbe0bb", 0.018, -0.16, -0.2, 0, -0.15, 0.16, -0.2);
  if (!got) { const a = 0.5 + 0.5 * Math.sin(clock * 3); ctx.fillStyle = `rgba(255,255,235,${0.4 + 0.5 * a})`; poly(ctx, 0.2, -0.56, 0.225, -0.49, 0.3, -0.47, 0.225, -0.45, 0.2, -0.38, 0.175, -0.45, 0.1, -0.47, 0.175, -0.49); ctx.fill(); }
}

// ================================================================ layout
function geo(view, s) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const foot = small ? 12 : 18, bar = small ? 25 : 44, sign = small ? 64 : 106;
  const top = bar + sign + (small ? 4 : 12);
  const shelfH = small ? 60 : 104, shelfY = h - foot - shelfH;
  const g = { w, h, small, foot, bar, sign, top, shelfH, shelfY, pad: small ? 5 : 16 };
  if (s.place === "bench") {
    const band = small ? 25 : 40;
    const deck = shelfY - band;
    const S = Math.min((deck - top - 2) / 44, w / 78); // px per cm
    const cx = w * 0.5, floor = deck - 0.5 * S;
    Object.assign(g, { band, deck, S, cx, floor, k: S / 9.6, Y: z => floor - z * S, half: TANK.width * 50 * S, arm: Math.max(top + 1.6 * S, floor - 42.5 * S), gaugeX: cx - 22.5 * S, cupX: cx + 21.5 * S, cupY: deck - 4.6 * S });
    g.gauge = { y0: deck - 3 * S, len: 27 * S };
  } else {
    const spec = { chest: [0.95, BED, 0.3, 0.57], ship: [1.72, POOL, 0.28, 0.6], sub: [0.95, DEEP, 0.25, 0.49] }[s.place];
    const S = Math.min((shelfY - top) / (spec[0] + spec[1] + spec[2]), w / (s.place === "ship" ? 5.2 : 6));
    const bed = shelfY - spec[2] * S;
    Object.assign(g, { S, bed, surf: bed - spec[1] * S, cx: w * spec[3], k: small ? 0.5 : 1 });
    const cw = small ? 76 : 134;
    g.card = { x: small ? 5 : 16, y: Math.max(top + (small ? 2 : 6), g.surf + (small ? -14 : -20)), w: cw };
    g.card.h = g.bed - g.card.y - (small ? 2 : 14);
    if (s.place === "sub") g.cliff = w - (small ? 74 : 178);
  }
  return g;
}

const shelfSlots = (g, n, x0 = 0, x1 = g.w) => Array.from({ length: n }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / n, w: (x1 - x0) / n, cx: x0 + ((x1 - x0) * (i + 0.5)) / n, y: g.shelfY, h: g.shelfH }));
const crateSpot = (k, i) => { const { bottom } = HULLS[k], row = Math.max(1, Math.floor(bottom / CRATE.w + 1e-6)); return { x: ((i % row) - (row - 1) / 2) * CRATE.w, y: 0.03 + Math.floor(i / row) * CRATE.h }; };
const bagSpot = (s, i) => {
  const row = i < BAG_ROW ? 0 : 1, n = row ? s.bags - BAG_ROW : Math.min(BAG_ROW, s.bags);
  return { x: ((i % BAG_ROW) - (n - 1) / 2) * 0.52, y: LOADS[s.load].h + 0.35 + row * 0.6 };
};

/** Everything that can be tapped in the scene. All of it exists in the panel too. */
function buttons(s, g) {
  const out = [];
  const fw = g.small ? 25 : 42, fg = g.small ? 4 : 8;
  PLACE_IDS.forEach((id, i) => out.push({ id: `flag-${id}`, kind: "flag", place: id, n: i + 1, x: g.w - g.pad - (4 - i) * fw - (3 - i) * fg, y: g.small ? 3 : 7, w: fw, h: g.small ? 20 : 32 }));
  const m = message(s);
  if (m.pills) {
    const inner = g.w - g.pad * 2 - (g.small ? 10 : 28), gap = g.small ? 5 : 12, ph = g.small ? 24 : 38;
    const w = Math.min((inner - gap * (m.pills.length - 1)) / m.pills.length, m.pills.length === 1 ? (g.small ? 150 : 240) : g.small ? 170 : 260);
    const x0 = g.w / 2 - (w * m.pills.length + gap * (m.pills.length - 1)) / 2;
    m.pills.forEach((p, i) => out.push({ ...p, kind: "pill", x: x0 + i * (w + gap), y: g.bar + g.sign - ph - (g.small ? 4 : 8), w, h: ph }));
  }
  const by = g.shelfY + (g.small ? 9 : 24), bh = g.shelfH - (g.small ? 18 : 48);
  const press = (id, text, x, w, more = {}) => out.push({ id, kind: "press", text, x, y: by, w, h: bh, ...more });
  if (s.place === "bench") {
    const w = g.small ? 92 : 186, x = Math.min(g.w - w - g.pad, g.cx + g.half + (g.small ? 26 : 60));
    out.push({ id: "liquid", kind: "tap", x, y: g.top + (g.small ? 4 : 10), w, h: g.small ? 31 : 52, text: LIQUID_NAMES[s.liquid].name, sub: `d = ${fmt(M.liquidDensity(s) * 10, 0)} N/m³` });
    return out;
  }
  const left = s.place === "ship"; // the crane fills the right side there
  const ww = left ? Math.min(178, g.cx - 2.06 * g.S - g.pad - 4) : g.small ? 100 : 178;
  out.push({ id: "water", kind: "tap", x: left ? g.pad : g.w - ww - g.pad, y: g.top + (g.small ? 0 : 6), w: ww, h: g.small ? 28 : 46, text: WATERS[s.water].name, sub: `d = ${fmt(M.specificWeight(s.water), 0)} N/m³` });
  if (s.place === "chest") {
    const w = g.small ? 82 : 170;
    press("pump", s.air ? "Xả khí" : "Bơm khí", g.w - w - (g.small ? 5 : 20), w, { hot: !s.air && s.bags > 0, off: s.bags === 0 });
  } else if (s.place === "ship") {
    const yard = s.spot === "yard", x0 = g.small ? 82 : 190, gap = g.small ? 5 : 14, w = (g.w - x0 - (g.small ? 5 : 20) - gap * 2) / 3;
    press("strike", g.small ? "Đập búa" : "Đập một nhát búa", x0, w, { off: !yard || s.hull === HULLS.length - 1, hot: yard && s.hull < 3 });
    press("move", yard ? "Thả xuống" : "Kéo lên", x0 + w + gap, w, { hot: (yard && s.hull >= 3) || s.sunk });
    press("sail", g.small ? "Nhổ neo" : "Nhổ neo chở đi", x0 + (w + gap) * 2, w, { off: yard || s.sunk || !s.crates, hot: s.crates > 0 && !s.sunk });
  } else {
    const w = g.small ? 74 : 150;
    press("out", g.small ? "Bơm ra" : "Bơm nước ra", g.small ? 5 : 20, w, { hold: -1, off: s.ballast <= BALLAST.min });
    press("in", g.small ? "Bơm vào" : "Bơm nước vào", g.w - w - (g.small ? 5 : 20), w, { hold: 1, off: s.ballast >= BALLAST.max });
  }
  return out;
}
const tankBar = g => { const m = g.small ? 88 : 200; return { x: m, w: g.w - m * 2, y: g.shelfY + g.shelfH * (g.small ? 0.4 : 0.36), h: g.small ? 19 : 32 }; };
const loadSlots = g => shelfSlots(g, 4, g.small ? 74 : 190, g.w - (g.small ? 92 : 206));
const inside = (b, p, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

// ================================================================ what happens
// A state that comes from the host shows its end position at once and reports nothing.
function wake(s) {
  if (s._clock !== undefined) return;
  Object.assign(s, {
    _clock: 0, _mv: M.still(), _log: {}, _seen: {}, _chip: null, _note: null, _due: false, _next: false,
    _chest: { z: M.chestRest(s), v: 0, fill: s.air ? 1 : 0, rest: true },
    _ship: { lift: s.spot === "yard" ? 0 : 1, z: 0, v: 0, fill: s.sunk ? 1 : 0, rest: true },
    _sub: { v: 0, rest: true, aim: 0 },
  });
  s._ship.z = shipGoal(s);
}
const LIFT_UP = 0.1; // m above the water
const shipGoal = s => (s.spot === "yard" ? LIFT_UP : s.sunk ? -POOL : -M.ship(s).draught);
const liftZ = s => lerp(LIFT_UP, -POOL, ease(s._ship.lift));
const chip = (s, text, good) => { s._chip = { text, good, t: 0 }; };
const note = (s, text) => { s._note = { text, t: 4 }; };
const cheer = s => { s._party = 0; };

/** The learner sees the answer to a question: compare it with the guess, once. */
function reveal(s, api, q) {
  const guess = s[q];
  if (guess === "none") return;
  const right = guess === QUESTIONS[q].right;
  chip(s, right ? "Em đoán đúng!" : "Khác với em đoán", right);
  if (right && !s._seen[q]) api.emit("prediction-correct", { question: QUESTION_IDS.indexOf(q) + 1 }, "goal");
  s._seen[q] = true;
}
function finish(s, api, place) {
  chip(s, `Xong việc ${PLACE_IDS.indexOf(place) + 1}!`, true);
  cheer(s);
  api.emit("mission-done", { mission: PLACE_IDS.indexOf(place) + 1 }, "goal");
}

function setGuess(s, api, q, value) {
  wake(s);
  s[q] = value;
  s._chip = null; s._note = null;
  if (s.place === "bench") { s._deep = null; if (value !== "none") measured(s, api, false); }
  if (s.place === "sub") s._sub.aim = 0;
}

// ---------- bench
function hook(s, item) {
  wake(s);
  s.item = item;
  s.hang = s.z = HANG_MAX; s.spill = 0;
  s._mv = M.still(); s._due = false; s._deep = null; s._next = false; s._swing = 1;
}
function rinse(s) { s.hang = s.z = HANG_MAX; s.spill = 0; s._mv = M.still(); s._due = false; s._deep = null; }
function letGo(s, api) {
  s._hand = false;
  const top = s.z / 100 + M.bodyOf(s).h; // a corner left dry by a few millimetres is not what the learner meant
  if (top > TANK.spout && top < TANK.spout + 0.014) s.hang = s.z = Math.round((TANK.spout - M.bodyOf(s).h - 0.005) * 1e4) / 100;
  s._mv.rest = false; s._due = true;
  const b = M.bench(s, true);
  api.emit("object-moved", { item: ITEM_IDS.indexOf(s.item) + 1, height: s.z, submergedFraction: b.share }, "action");
}
const logKey = s => `${s.item === "box" ? `box ${fmt(s.boxMass, 1)} kg ${fmt(s.boxVolume, 1)} dm³` : s.item}|${M.liquidDensity(s)}`;

/** The body hangs still and the spout is quiet: write the reading down, move job 1 on. */
function measured(s, api, report = true) {
  const b = M.bench(s), status = M.benchStatus(s), n = M.benchShown(s);
  if (report) api.emit("weighed", { weight: b.P, reading: b.T, buoyantForce: b.FA, spilledWeight: b.spilled, submergedFraction: b.share }, "result");
  if (status === "air") return;
  if (status === "part" || status === "full" || status === "float" || status === "hover") {
    s._log[logKey(s)] = { name: ITEMS[s.item].name, liquid: LIQUID_NAMES[s.liquid].name, d: M.liquidDensity(s) * 10, full: b.share > 1 - 1e-9, FA: b.FA, ...n };
  }
  const under = b.share > 1 - 1e-9;
  if (s.benchStep === 0) {
    if (s.guessDip === "none") { s._seen.guessDip = true; return; }
    if (status === "part" || status === "floor") return;
    reveal(s, api, "guessDip"); s.benchStep = 1; s._next = true;
  } else if (s.benchStep === 1 && !s._next) {
    if (s.guessDeep === "none" || !under) return;
    if (!s._deep) s._deep = { z: s.z };
    else if (Math.abs(s.z - s._deep.z) >= 5) { s._deep.now = s.z; reveal(s, api, "guessDeep"); s.benchStep = 2; s._next = true; }
  } else if (s.benchStep === 2 && !s._next) {
    if (s.guessSame === "none" || !bothBlocks(s)) return;
    reveal(s, api, "guessSame"); s.benchStep = 3; s._next = true;
    finish(s, api, "bench");
  }
  api.sync();
}
const blockLog = (s, item) => { const e = s._log?.[`${item}|${M.liquidDensity(s)}`]; return e?.full ? e : null; };
const bothBlocks = s => blockLog(s, "stone") && blockLog(s, "steel");

// ---------- chest
function setBags(s, n) {
  wake(s);
  s.bags = clamp(n, 0, BAG_MAX);
  if (s.air) { s.air = false; note(s, "Đã xả khí để buộc lại túi."); }
  s._chest.rest = false; s._chest.due = false; s._chip = null;
}
function pump(s, api) {
  wake(s);
  if (!s.bags) return note(s, "Buộc ít nhất một túi khí đã nhé.");
  s.air = !s.air;
  s._chest.rest = false; s._chest.due = s.air; s._chip = null; s._note = null;
  if (s.air) api.emit("air-pumped", { bags: s.bags }, "action"); else api.emit("air-released", {}, "action");
}
function settledChest(s, api, report = true) {
  const f = M.chest(s, s._chest.z), up = M.chestRises(s);
  if (report) api.emit("lift-tried", { bags: s.bags, risen: up ? 1 : 0, weight: f.P, buoyantForce: M.chest(s, 0).FA }, "result");
  if (M.chestMet(s) && !s.chestDone) {
    if (s.guessLift !== "none") reveal(s, api, "guessLift");
    s.chestDone = true;
    finish(s, api, "chest");
  } else if (up && M.chestMet(s)) cheer(s);
  api.sync();
}

// ---------- ship
function strike(s, api) {
  wake(s);
  if (s.spot !== "yard") return note(s, "Kéo tàu lên bệ rồi mới đập được.");
  if (s.hull >= HULLS.length - 1 || s._ship.lift > 0.02) return;
  s._from = s.hull;
  s.hull += 1; s._blow = 0; s._chip = null; s._note = null;
  api.emit("hull-struck", { step: s.hull, volume: M.hullVolume(s.hull) }, "action");
}
function moveShip(s, api, spot = s.spot === "yard" ? "water" : "yard") {
  wake(s);
  if (spot === s.spot) return;
  s.spot = spot; s.crates = 0; s.sunk = false;
  M.tidyShip(s);
  Object.assign(s._ship, { rest: false, v: 0, due: spot === "water" });
  s._chip = null; s._note = null; s._sail = undefined;
  if (spot === "water") api.emit("launched", { step: s.hull }, "action"); else api.emit("hauled-out", {}, "action");
}
function setCrates(s, n) {
  wake(s);
  const want = clamp(n, 0, CRATE_MAX);
  if (want === s.crates) return false;
  if (want > s.crates && (s.spot !== "water" || s.sunk || !s.hull)) { note(s, s.sunk ? "Tàu chìm rồi. Kéo lên bệ trước đã." : "Thả tàu xuống nước cho nổi rồi mới xếp hàng."); return false; }
  s.crates = want;
  M.tidyShip(s);
  Object.assign(s._ship, { rest: false, due: true });
  s._chip = null; s._note = null;
  return true;
}
function settledShip(s, api, report = true) {
  const f = M.ship(s);
  if (report) api.emit("ship-settled", { afloat: s.sunk ? 0 : 1, crates: s.crates, draught: s.sunk ? POOL : f.draught, weight: f.P, buoyantForce: f.FA, displaced: f.V }, "result");
  if (!s.sunk && !s.hullDone && s.hull > 0) {
    if (s.guessHull !== "none") reveal(s, api, "guessHull");
    s.hullDone = true;
  }
  api.sync();
}
function sail(s, api) {
  wake(s);
  if (s.spot !== "water" || s.sunk || !s.crates) return note(s, "Xếp ít nhất một thùng hàng lên tàu đang nổi đã.");
  if (!s._ship.rest || s._sail !== undefined) return;
  api.emit("sailed", { crates: s.crates, most: M.capacity(s.hull, s.water) }, "action");
  if (!M.shipMet(s)) return note(s, "Khoan đã! Tàu này còn chở thêm được ít nhất một thùng mà chưa chìm.");
  s._sail = 0; s._note = null; cheer(s);
  if (!s.shipDone) { s.shipDone = true; s.hullDone = true; finish(s, api, "ship"); }
}
const setWater = (s, water) => {
  wake(s);
  s.water = water; s._chip = null; s._note = null;
  s.air = false; s._chest.rest = false; s._chest.due = false;
  M.tidyShip(s);
  Object.assign(s._ship, { rest: false, due: s.spot === "water" });
  s._sub.rest = false;
};

// ---------- submarine
function setBallast(s, v) { wake(s); s.ballast = clamp(Math.round(v / BALLAST.step) * BALLAST.step, BALLAST.min, BALLAST.max); s._sub.rest = false; s._sub.acted = true; s._note = null; }

function go(s, place) {
  wake(s);
  s.place = place;
  s._chip = null; s._note = null; s._party = undefined; s._drag = null; s._hand = false; s._enter = 0;
}

/** What the sign says now. */
function message(s) {
  const q = M.questionNow(s);
  const asking = q && s[q] === "none" && !s._hand && !s._next;
  const pills = q && Object.entries(QUESTIONS[q].options).map(([value, text]) => ({ id: `guess-${value}`, guess: value, q, text }));
  if (s.place === "bench") {
    const live = M.benchText(s, !!s._hand, s._mv?.rest ?? true);
    const more = [{ id: "next", text: s.benchStep >= 3 ? "Tự do thử tiếp" : "Câu tiếp theo" }];
    const liq = LIQUID_NAMES[s.liquid].mid;
    if (s._next && !s._hand) {
      const n = M.benchShown(s);
      if (s.benchStep === 1) return { head: n.same ? `Lực kế giảm ${N(n.FA, n.digits)}, đúng bằng trọng lượng phần ${liq} tràn ra!` : `Lực kế giảm ${N(n.FA, n.digits)}: ${liq} đã đẩy vật lên bằng ngần ấy lực.`, pills: more };
      if (s.benchStep === 2) return { head: `Đổi độ sâu ${fmt(Math.abs(s._deep.now - s._deep.z), 0)} cm mà lực đẩy vẫn ${N(n.FA, n.digits)}: thể tích bị chiếm chỗ không đổi.`, pills: more };
      return { head: `Cả hai đều bị đẩy ${N(n.FA, n.digits)}. F_A = d·V chỉ phụ thuộc chất lỏng và thể tích bị chiếm chỗ.`, pills: more };
    }
    if (asking && s._mv?.rest !== false) return { head: QUESTIONS[q].ask, pills };
    if (s._hand || s._mv?.rest === false || !q) return live;
    const status = M.benchStatus(s);
    if (q === "guessDip") return status === "floor" ? live : { head: live.head, why: `Kéo ${ITEMS[s.item].mid} xuống cho ngập hết để kiểm tra.` };
    if (q === "guessDeep" && status === "float") return { head: live.head, why: "Vật này nổi. Đổi sang vật chìm, như khối đá, để thử độ sâu nhé." };
    if (q === "guessDeep") return { head: status === "full" || status === "hover" ? `Đang ngập hết. Kéo vật lên hoặc xuống ít nhất 5 cm, vẫn để ngập.` : live.head, why: status === "full" || status === "hover" ? `Lực đẩy lúc này: ${N(M.benchShown(s).FA, M.benchShown(s).digits)}. Xem nó có đổi không.` : "Nhúng vật ngập hết trong chất lỏng, đừng chạm đáy." };
    const have = blockLog(s, "stone") ? "stone" : blockLog(s, "steel") ? "steel" : null;
    const todo = have === "stone" ? "khối thép" : "khối đá";
    return { head: have ? `${ITEMS[have].name}: lực đẩy ${N(blockLog(s, have).FA, 1)}. Giờ nhúng ngập ${todo} trong cùng chất lỏng.` : `Nhúng ngập khối đá, rồi khối thép, trong cùng một chất lỏng.`, why: "Kéo món đồ trên kệ lên móc cẩu, hoặc chạm vào nó." };
  }
  // Whoever tries first and guesses later (or never) still reads what the trial showed.
  const tried = { chest: s.air, ship: s.spot === "water", sub: !!s._sub?.acted }[s.place];
  if (asking && !tried) return { head: s.place === "chest" ? `${LOADS[s.load].name} nặng P = ${N(LOADS[s.load].m * 10)}. Riêng các túi khí phải đẩy bao nhiêu thì mới nhấc được?` : QUESTIONS[q].ask, pills };
  if (s.place === "chest") {
    const t = M.chestText(s, !(s._chest?.rest ?? true));
    if (M.chestMet(s) && s._chest?.rest) return { ...t, why: `Các túi chỉ đẩy ${N(M.chest(s, 0).FAbags)}, ít hơn P: nước còn đẩy cả ${LOADS[s.load].mid}.` };
    return t;
  }
  if (s.place === "ship") {
    if (s._sail !== undefined) return { head: `Chở được ${s.crates} thùng, thêm một thùng là chìm. Lên đường!`, why: "Tàu thật không bao giờ chở sát mép như vậy: một con sóng là nước tràn vào." };
    if (s._ship && !s._ship.rest && s.spot === "water") return { head: s.sunk && s._ship.z < -0.3 ? "Ôi, chìm rồi!" : "Đang hạ xuống nước…", why: "Nhìn mép tàu và mặt nước." };
    const t = M.shipText(s);
    if (s.spot === "water" && !s.sunk && s.hull) {
      if (M.capacity(s.hull, s.water) === 0) return { ...t, why: "Vỏ này nổi được nhưng chưa chở nổi thùng nào. Kéo lên, đập rộng thêm." };
      if (!s.shipDone && !s.crates) return { ...t, why: "Giờ kéo thùng hàng lên tàu. Chở nhiều nhất có thể mà không chìm!" };
    }
    return t;
  }
  const t = M.subText(s, !(s._sub?.rest ?? true));
  if (M.isTrim(s) && !(s.photo1 && s.photo2) && Math.abs(s._sub?.v ?? 0) < 0.06 && M.jarNear(s) < 0) return { ...t, why: "Lơ lửng rồi, nhưng chưa ngang chiếc bình. Bơm vào cho chìm, hoặc bơm ra cho nổi, rồi trả lại." };
  if (!s._sub?.acted && !s.photo1 && !s.photo2) return { ...t, why: "Bơm nước vào cho tàu chìm xuống, rồi làm nó lơ lửng ngang chiếc bình để rái cá chụp ảnh." };
  if (s.photo1 !== s.photo2 && M.isTrim(s) && M.jarNear(s) >= 0 && s[`photo${M.jarNear(s) + 1}`]) return { ...t, why: `Chụp được một bình rồi! Bình kia ${s.photo1 ? "sâu hơn" : "nông hơn"} 2 m. Theo em, lơ lửng ở đó cần mấy kg nước trong khoang?` };
  if (s.photo1 && s.photo2 && M.isTrim(s)) return { ...t, why: "Hai bình ở hai độ sâu, vẫn cùng một lượng nước trong khoang: F_A không tăng theo độ sâu." };
  return t;
}

// ================================================================ time
function tick(s, dt, api) {
  wake(s);
  s._clock += dt;
  if (s._note && (s._note.t -= dt) <= 0) s._note = null;
  if (s._party !== undefined && (s._party += dt) > 3.2) s._party = undefined;
  if (s._chip) s._chip.t += dt;
  s._swing = Math.max(0, (s._swing ?? 0) - dt * 0.7);
  if (s.place === "bench") {
    M.stepBench(s, s._mv, dt, !!s._hand);
    const T = M.bench(s, !!s._hand).T;
    s._needle = (s._needle ?? T) + (T - (s._needle ?? T)) * (1 - Math.exp(-14 * dt));
    if (s._due && !s._hand && s._mv.rest && !M.bench(s).flowing) { s._due = false; measured(s, api); }
  } else if (s.place === "chest") {
    const c = s._chest;
    M.stepChest(s, c, dt);
    if (c.due && c.rest && c.fill === 1) { c.due = false; settledChest(s, api); }
  } else if (s.place === "ship") stepShip(s, dt, api);
  else stepDive(s, dt, api);
}

/** The lift goes up or down; the hull rides on it until the water carries it, or it goes down with the lift. */
function stepShip(s, dt, api) {
  const v = s._ship, to = s.spot === "yard" ? 0 : 1;
  if (s._blow !== undefined && (s._blow += dt) > 0.6) s._blow = undefined;
  if (s._sail !== undefined && (s._sail += dt / 5) >= 1) { s._sail = undefined; api.sync(); }
  if (v.rest) { v.z = shipGoal(s); return; }
  v.lift = clamp(v.lift + Math.sign(to - v.lift) * Math.min(Math.abs(to - v.lift), dt / 1.4), 0, 1);
  const deck = liftZ(s), goal = shipGoal(s), wet = s.spot === "water" && !s.sunk;
  if (wet || (s.spot === "yard" && !v.fill && v.z > deck)) { v.z = Math.max(deck, v.z + ((wet ? goal : v.z) - v.z) * (1 - Math.exp(-5 * dt))); v.v = 0; }
  else { v.v = Math.min(1.1, v.v + 1.5 * dt); v.z = Math.max(deck, v.z - v.v * dt); }
  const edge = v.z + HULLS[s.hull].h; // height of the hull's edge above the water
  if (s.sunk && s.hull && edge < 0.02) v.fill = Math.min(1, v.fill + dt * 1.6);
  if (!s.sunk || edge > 0.05) v.fill = Math.max(0, v.fill - dt * 2.5);
  if (Math.abs(v.lift - to) < 1e-6 && Math.abs(v.z - goal) < 3e-3 && (s.sunk ? v.fill === 1 || !s.hull : v.fill === 0)) {
    v.rest = true; v.z = goal; v.fill = s.sunk && s.hull ? 1 : 0;
    if (v.due) { v.due = false; settledShip(s, api); }
  }
}

function stepDive(s, dt, api) {
  const v = s._sub;
  if (s._pump) { // a pump button held down
    s._pump.t -= dt;
    if (s._pump.t <= 0) { setBallast(s, s.ballast + s._pump.dir * BALLAST.step); s._pump.t = 0.13; api.sync(); }
  }
  M.stepSub(s, v, dt);
  if (s._flash !== undefined && (s._flash += dt) > 0.7) s._flash = undefined;
  const i = M.jarNear(s, v.v);
  const wanted = v.acted && i >= 0 && !s[`photo${i + 1}`];
  v.aim = wanted ? v.aim + dt : 0;
  if (v.aim < 1.1) return;
  v.aim = 0; s._flash = 0;
  if (!s.photo1 && !s.photo2) reveal(s, api, "guessHover");
  s[`photo${i + 1}`] = true;
  api.emit("jar-photographed", { jar: i + 1, depth: s.depth, ballast: s.ballast, weight: M.subWeight(s), buoyantForce: M.sub(s).FA }, "result");
  if (s.photo1 && s.photo2) finish(s, api, "sub");
  api.sync();
}

// ================================================================ pictures of the four places
const LIQ_LOOK = { water: ["rgba(72,186,206,.5)", "#1c8ea3"], sea: ["rgba(52,142,190,.46)", "#1f78a8"], oil: ["rgba(244,190,66,.5)", "#c98a16"], brine: ["rgba(150,206,190,.55)", "#4f9d8b"], mercury: ["rgba(150,160,176,.86)", "#6f7b90"], custom: ["rgba(160,140,220,.42)", "#7a63bf"] };

function drawBench(ctx, s, g) {
  const { small, S, cx, floor, deck, Y, half, k } = g;
  const clock = s._clock;
  painted(ctx, "bench", g.w, g.h, c => {
    const hor = lerp(g.top, deck, 0.66);
    paintSky(c, g.w, g.top, hor, small ? 0.5 : 1);
    c.fillStyle = down(c, hor, deck, "#f4c79a", "#7fbfae", "#3c948d"); c.fillRect(0, hor, g.w, deck - hor);
    c.fillStyle = "rgba(255,248,214,.6)";
    for (let i = 0; i < 16; i++) { const y = hor + (deck - hor) * (0.04 + 0.06 * i), wide = (60 - i * 2) * (small ? 0.5 : 1) * (0.5 + rnd(i, 3)); rr(c, g.w * 0.69 - wide / 2 + (rnd(i, 5) - 0.5) * 30, y, wide, 2, 1); c.fill(); }
    c.fillStyle = down(c, deck - 4, g.h, "#8c5a36", "#5f3a22"); c.fillRect(0, deck, g.w, g.h - deck);
  });
  junk(ctx, g.w * 0.16 + Math.sin(clock * 0.05) * 30 * k, lerp(g.top, deck, 0.7), small ? 0.6 : 1.25, Math.sin(clock * 0.9) * 0.02);
  junk(ctx, g.w * 0.93 - Math.sin(clock * 0.04) * 20 * k, lerp(g.top, deck, 0.665), small ? 0.3 : 0.6, Math.sin(clock * 0.8 + 1) * 0.02);

  const held = !!s._hand;
  const b = M.bench(s, held), n = M.benchShown(s, held);
  const look = LIQ_LOOK[s.liquid];
  // deck planks
  ctx.fillStyle = "#b9824f"; ctx.fillRect(0, deck - 1.2 * S, g.w, 1.8 * S);
  ctx.fillStyle = "rgba(80,42,18,.35)"; for (let x = 0; x < g.w; x += 9 * S) ctx.fillRect(x, deck - 1.2 * S, 1.2, 1.8 * S);

  // the crane: post, arm, wheels
  const gx = g.gaugeX, arm = g.arm;
  ctx.fillStyle = across(ctx, gx - 2 * S, gx + 2 * S, "#8e2f24", "#d2553c", "#a53a2b"); ctx.fillRect(gx - 1.7 * S, arm, 3.4 * S, deck - arm);
  ctx.fillStyle = "#c8492f"; ctx.fillRect(gx - 3.5 * S, arm - 1.5 * S, cx - gx + 6 * S, 1.1 * S); ctx.fillRect(gx - 3.5 * S, arm + 0.9 * S, cx - gx + 6 * S, 0.7 * S);
  for (let x = gx - 3 * S, i = 0; x < cx + 1.5 * S; x += 2.5 * S, i++) line(ctx, "#a53a2b", Math.max(1, 0.35 * S), x, arm + (i % 2 ? 1 : -0.6) * S, x + 2.5 * S, arm + (i % 2 ? -0.6 : 1) * S);
  drawGauge(ctx, s, g, b, n);
  const { body } = b;
  const wpx = body.w * 100 * S, hpx = body.h * 100 * S;
  const swing = Math.sin(clock * 7) * 0.05 * (s._swing ?? 0);
  const ox = cx + Math.sin(swing) * 20 * S, oy = Y(s.z);
  const up = Math.min(2.2 * S, Math.max(0.6 * S, oy - hpx - arm - 1.6 * S));
  const hookY = oy - hpx - up;
  const R = 1.35 * S;
  line(ctx, "#5b3a28", Math.max(1.4, 0.24 * S), gx, arm - R, cx, arm - R); // rope over the wheels
  const bulge = b.T > 0 ? 0 : (1.4 + Math.sqrt(Math.max(0, s.z - s.hang)) * 1.7) * S;
  line(ctx, "#5b3a28", Math.max(1.4, 0.24 * S), cx + R * 0.7, arm - R * 0.6, (cx + ox) / 2 + R * 0.5 + bulge * 1.6, (arm + hookY) / 2 + bulge * 0.6, ox, hookY);
  for (const x of [gx, cx]) { ctx.fillStyle = "#7a5516"; oval(ctx, x, arm, R); ctx.fillStyle = "#f0bf45"; oval(ctx, x, arm, R * 0.78); ctx.fillStyle = "#7a5516"; oval(ctx, x, arm, R * 0.28); }

  // back of the can, the body, then the liquid over it
  const x0 = cx - half, x1 = cx + half, lv = Y(b.L * 100), rim = Y(TANK.rim * 100), spout = Y(TANK.spout * 100);
  ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.fillRect(x0, rim, x1 - x0, floor - rim);
  ctx.fillStyle = look[0]; ctx.fillRect(x0, lv, x1 - x0, floor - lv);
  ctx.save(); ctx.translate(ox, oy); ctx.rotate(swing * 0.6);
  if (s._hover === "body" || held) { ctx.shadowColor = "rgba(255,240,170,.95)"; ctx.shadowBlur = small ? 10 : 18; }
  PAINT_ITEM[s.item](ctx, wpx, hpx, s); ctx.shadowBlur = 0;
  sling(ctx, wpx, hpx, up, body.shape === "box");
  ctx.fillStyle = "#f0bf45"; oval(ctx, 0, -hpx - up, Math.max(2, 0.45 * S)); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.rect(x0, lv, x1 - x0, floor - lv); ctx.clip();
  ctx.globalAlpha = s.liquid === "mercury" ? 1 : 0.55; ctx.fillStyle = look[0]; ctx.fillRect(x0, lv, x1 - x0, floor - lv); ctx.restore();
  const heave = Math.min(1, Math.abs(s._mv.v) * 4 + (b.flowing ? 0.5 : 0)) * 0.5 * S;
  ctx.strokeStyle = look[1]; ctx.lineWidth = Math.max(1.6, 0.3 * S); ctx.beginPath();
  for (let i = 0; i <= 20; i++) { const x = lerp(x0, x1, i / 20), y = lv + Math.sin(i * 0.9 + clock * 9) * heave * 0.4; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
  // spout, falling liquid, cup on its scale
  const cupX = g.cupX, cupHalf = CUP.width * 50 * S, cupY = g.cupY, tip = { x: x1 + 5.4 * S, y: spout + 2.4 * S };
  const cupLevel = cupY - s.spill * 5 * S;
  if (b.flowing) {
    ctx.strokeStyle = look[1]; ctx.globalAlpha = 0.85; ctx.lineCap = "round"; ctx.lineWidth = (0.6 + 0.5 * Math.min(1, b.V / b.body.V)) * S;
    ctx.beginPath(); ctx.moveTo(x1, spout + 0.4 * S); ctx.lineTo(tip.x, tip.y); ctx.quadraticCurveTo(cupX - 2 * S, tip.y + 2 * S, cupX - 1.5 * S, cupLevel); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = look[1]; for (let i = 0; i < 5; i++) { const t = (clock * 2.4 + i / 5) % 1; oval(ctx, cupX - 1.5 * S + (rnd(i, 1) - 0.5) * 6 * S * t, cupLevel - Math.sin(Math.PI * t) * 3 * S * rnd(i, 2), 0.32 * S); }
  } else if (s.spill > 0 && s.z >= TANK.spout * 100) { // the pump gives it back
    ctx.strokeStyle = look[1]; ctx.lineWidth = 0.5 * S; ctx.setLineDash([S, S]); ctx.lineDashOffset = clock * 30; ctx.beginPath(); ctx.moveTo(cupX, cupLevel); ctx.lineTo(cupX, rim - 1.5 * S); ctx.lineTo(x1 - 1.5 * S, rim - 1.5 * S); ctx.lineTo(x1 - 1.5 * S, lv); ctx.stroke(); ctx.setLineDash([]);
  }
  line(ctx, "rgba(255,255,255,.95)", 0.45 * S, x1, spout - 0.5 * S, tip.x, tip.y - 1.1 * S); line(ctx, "rgba(255,255,255,.95)", 0.45 * S, x1, spout + 1 * S, tip.x - 0.3 * S, tip.y + 0.5 * S);
  // glass
  ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = Math.max(2, 0.55 * S); ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(x0, rim); ctx.lineTo(x0, floor); ctx.lineTo(x1, floor); ctx.lineTo(x1, spout + 1.2 * S); ctx.moveTo(x1, spout - 0.6 * S); ctx.lineTo(x1, rim); ctx.stroke();
  ctx.strokeStyle = "rgba(40,80,100,.45)"; ctx.lineWidth = 1; ctx.strokeRect(x0 - 0.3 * S, rim, x1 - x0 + 0.6 * S, floor - rim + 0.3 * S);
  ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.fillRect(x0 + 0.9 * S, rim + S, 0.6 * S, floor - rim - 3 * S);
  if (b.L < TANK.spout - 1e-4) { // liquid stands below the spout again
    ctx.setLineDash([4, 3]); line(ctx, look[1], 1.2, x0, spout, x1, spout); ctx.setLineDash([]);
  }
  ctx.fillStyle = "#24406e"; rr(ctx, cupX - 8.4 * S, cupY, 16.8 * S, 4 * S, 0.8 * S); ctx.fill();
  ctx.fillStyle = "#f0bf45"; ctx.fillRect(cupX - 7.6 * S, cupY - 0.5 * S, 15.2 * S, 0.7 * S);
  ctx.fillStyle = "#d8f1ec"; rr(ctx, cupX - 5.4 * S, cupY + 0.7 * S, 10.8 * S, 2.8 * S, 0.4 * S); ctx.fill();
  txt(ctx, N(n.spilled, n.digits), cupX, cupY + 2.2 * S, { size: Math.max(11, 2.2 * S), weight: 800, color: BLUE, align: "center" });
  ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(cupX - cupHalf, cupY - 15 * S, cupHalf * 2, 14.6 * S);
  ctx.fillStyle = look[0]; ctx.fillRect(cupX - cupHalf, cupLevel, cupHalf * 2, cupY - 0.4 * S - cupLevel);
  if (s.spill > 0.01) line(ctx, look[1], Math.max(1.4, 0.25 * S), cupX - cupHalf, cupLevel, cupX + cupHalf, cupLevel);
  ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = Math.max(1.8, 0.45 * S); ctx.beginPath(); ctx.moveTo(cupX - cupHalf, cupY - 15 * S); ctx.lineTo(cupX - cupHalf, cupY - 0.5 * S); ctx.lineTo(cupX + cupHalf, cupY - 0.5 * S); ctx.lineTo(cupX + cupHalf, cupY - 15 * S); ctx.stroke();
  for (let i = 1; i <= 5; i++) { const y = cupY - i * 2.5 * S; line(ctx, "rgba(34,48,74,.7)", 1, cupX + cupHalf, y, cupX + cupHalf - (i % 2 ? 1.4 : 2.6) * S, y); if (i % 2 === 0) txt(ctx, `${i / 2} dm³`, cupX + cupHalf - 3 * S, y, { size: small ? 9 : 12, weight: 700, align: "right" }); }

  if (small) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, g.w, deck); ctx.clip(); otterStanding(ctx, g.w - 17, deck + 16, 0.42, mood(s), clock); ctx.restore(); }
  else otterStanding(ctx, g.w - 78, deck + 1, 1.12, mood(s), clock);

  drawBand(ctx, s, g, b, n);
  if (s.arrows) {
    const per = (small ? 8.6 : 8.4) * S / Math.max(b.P, b.FA);
    const mid = oy - hpx / 2, f = v => N(v, n.digits);
    const wide = Math.max(wpx * 0.3, small ? 9 : 16);
    const wet = b.V / (b.body.V / b.body.h) * 100 * S; // rough height of the wet part, for the arrow's foot
    if (b.FA > 0) force(ctx, ox - wide, oy - Math.min(hpx, wet) / 2, -b.FA * per, BLUE, `F_A ${f(n.FA)}`, { side: -1, small });
    if (b.T > 0.02 * b.P) force(ctx, ox, mid, -b.T * per, GREEN, b.T * per > hpx / 2 ? `dây kéo ${f(n.T)}` : "", { side: small && mid - b.T * per < deck * 0.45 ? -1 : 1, small }); // high up on a phone the liquid button is on the right
    if (b.N > 0) force(ctx, ox + wide, oy, -b.N * per, ORANGE, `đáy đỡ ${f(n.N)}`, { side: 1, small });
    if (b.push > 0) { force(ctx, ox + wide, oy - hpx - b.push * per, b.push * per, PURPLE, `tay ấn ${f(n.push)}`, { side: 1, small }); }
    force(ctx, ox, mid, b.P * per, RED, `P ${f(n.P)}`, { side: b.N > 0 ? -1 : 1, small, low: deck - 2 });
  }
  if (held || s._hover === "body") hand(ctx, ox + wpx / 2 + (small ? 6 : 10), oy - hpx / 2, small ? 0.62 : 1);
  else if (s.guessDip !== "none" && s.benchStep === 0 && !s._due && s._mv.rest && s.z > 26) { // where to pull
    const t = (clock * 0.7) % 1; ctx.globalAlpha = Math.sin(Math.PI * t); hand(ctx, ox + wpx / 2 + 4, oy - hpx / 2 + t * 13 * S, small ? 0.62 : 1); ctx.globalAlpha = 1;
  }
}

/** The spring scale stands on the deck and is pulled from above: the pointer climbs with the pull. */
function drawGauge(ctx, s, g, b, n) {
  const { S, small, gaugeX: x, gauge: { y0, len } } = g;
  const range = M.scaleRange(b.P), per = len / range;
  const w = 3 * S, wl = small ? 4.3 * S : w; // half widths, wider on the left where the numbers stand
  ctx.fillStyle = "rgba(60,20,10,.25)"; rr(ctx, x - wl + 2, y0 - len - 1.8 * S + 2, w + wl, len + 3.6 * S, S); ctx.fill();
  ctx.fillStyle = CREAM; rr(ctx, x - wl, y0 - len - 1.8 * S, w + wl, len + 3.6 * S, S); ctx.fill();
  ctx.strokeStyle = "#24406e"; ctx.lineWidth = small ? 1.4 : 2.4; ctx.stroke();
  const sx = x + 1.3 * S, sw = 1.8 * S; // the slot
  ctx.fillStyle = "#dfe6ee"; ctx.fillRect(sx - sw / 2, y0 - len, sw, len);
  const T = s._needle ?? b.T;
  const top = Math.min(range, b.P), lost = Math.min(b.FA, b.P);
  ctx.fillStyle = "#5aa8ee"; ctx.fillRect(sx - sw / 2, y0 - top * per, sw, lost * per);
  if (b.N > 0) { ctx.fillStyle = "#f0a85c"; ctx.fillRect(sx - sw / 2, y0 - b.N * per, sw, b.N * per); }
  const yT = y0 - T * per; // spring from the foot to the pointer
  ctx.strokeStyle = "#7d8797"; ctx.lineWidth = Math.max(1, 0.2 * S); ctx.beginPath();
  const turns = 11; for (let i = 0; i <= turns * 2; i++) ctx.lineTo(sx + (i % 2 ? 0.55 : -0.55) * S, lerp(y0, yT, i / (turns * 2))); ctx.stroke();
  for (let i = 0; i <= 10; i++) { const y = y0 - (len * i) / 10; line(ctx, INK, i % 5 ? 0.8 : 1.4, sx - sw / 2, y, sx - sw / 2 - (i % 5 ? 0.6 : 1.1) * S, y); if (i % 5 === 0) txt(ctx, fmt((range * i) / 10, 0), sx - sw / 2 - 1.3 * S, y, { size: small ? 8 : range > 99 && i === 10 ? 10.5 : 12, weight: 700, align: "right" }); }
  line(ctx, "#5b3a28", Math.max(1.4, 0.24 * S), sx, yT, x, g.arm); // the rope
  ctx.fillStyle = GREEN; poly(ctx, sx + sw * 0.7, yT, sx - sw * 0.9, yT - 0.55 * S, sx - sw * 0.9, yT + 0.55 * S); ctx.fill();
  // P mark
  const yP = y0 - top * per;
  line(ctx, RED, small ? 1.6 : 2.4, sx - sw / 2, yP, x + w + 0.8 * S, yP);
  if (small) txt(ctx, `P ${N(n.P, n.digits)}`, x, y0 - len - 1.8 * S - 7, { size: 10.5, weight: 800, color: RED, align: "center", halo: "rgba(255,247,232,.95)" });
  else txt(ctx, `P ${N(n.P, n.digits)}`, x + w + 1.2 * S, yP, { size: 14, weight: 700, color: RED, halo: "rgba(255,247,232,.9)" });
  if (!small && lost * per > 22) txt(ctx, b.N > 0 ? "" : `−${N(n.P - n.T, n.digits)}`, x + w + 1.2 * S, yP + (lost * per) / 2 + (small ? 4 : 6), { size: small ? 10 : 13, weight: 700, color: BLUE, halo: "rgba(255,247,232,.9)" });
  // the reading, large, following the pointer
  const text = N(b.T > 0 ? n.T : 0, n.digits), size = small ? 14 : 25, pw = widthOf(ctx, text, size, 800) + (small ? 10 : 20), ph = small ? 21 : 38;
  const px = Math.max(small ? 2 : 10, x - wl - pw - 1.6 * S), py = clamp(yT, y0 - len, y0 + 0.5 * S);
  ctx.fillStyle = GREEN; rr(ctx, px, py - ph / 2, pw, ph, ph * 0.28); ctx.fill(); poly(ctx, px + pw - 1, py - ph * 0.25, x - wl - 0.2 * S, py, px + pw - 1, py + ph * 0.25); ctx.fill();
  txt(ctx, text, px + pw / 2, py + 0.5, { size, weight: 800, color: "#fff", align: "center" });
  txt(ctx, small ? "lực kế" : "lực kế chỉ", px + pw / 2, py + (py > y0 - len * 0.12 ? -1 : 1) * (ph / 2 + (small ? 7 : 12)), { size: small ? 10 : 14, weight: 700, color: GREEN, align: "center", halo: "rgba(255,247,232,.9)" });
  if (!small) txt(ctx, `GHĐ ${range} N`, x, y0 + 1.1 * S, { size: 11, weight: 700, color: SOFT, align: "center" });
}

/** Front of the deck: what the scale lost and what the cup caught, two bars on one scale. */
function drawBand(ctx, s, g, b, n) {
  const { small, band, deck, w } = g, y = deck + 0.6 * g.S, h = g.shelfY - y, cy = y + h / 2;
  ctx.fillStyle = "#1d3557"; ctx.fillRect(0, y, w, h);
  const cx = w / 2, gap = small ? 13 : 24, most = cx - gap - (small ? 6 : 16);
  const per = most / (b.rho * 10 * Math.max(1.5e-3, b.body.V)), bh = h - (small ? 7 : 12);
  const L = b.FA * per, R = b.spilled * per;
  ctx.fillStyle = "rgba(255,255,255,.1)"; rr(ctx, cx - gap - most, cy - bh / 2, most, bh, 4); ctx.fill(); rr(ctx, cx + gap, cy - bh / 2, most, bh, 4); ctx.fill();
  ctx.fillStyle = "#3f93e4"; if (L > 0.5) { rr(ctx, cx - gap - L, cy - bh / 2, L, bh, 4); ctx.fill(); }
  if (R > 0.5) { ctx.fillStyle = "#2ea7a4"; rr(ctx, cx + gap, cy - bh / 2, R, bh, 4); ctx.fill(); }
  const hanging = b.N === 0 && b.push === 0, size = small ? 11 : 16;
  txt(ctx, `${hanging ? "Lực kế giảm" : "Lực đẩy"} ${N(n.FA, n.digits)}`, cx - gap - (small ? 7 : 12), cy + 0.5, { size, weight: 700, color: "#fff", align: "right" });
  txt(ctx, `${small ? "Tràn ra" : `${LIQUID_NAMES[s.liquid].name} tràn ra nặng`} ${N(n.spilled, n.digits)}`, cx + gap + (small ? 7 : 12), cy + 0.5, { size, weight: 700, color: "#fff" });
  ctx.fillStyle = n.same ? "#f7c948" : "#8fa1bd"; oval(ctx, cx, cy, small ? 9.5 : 17);
  txt(ctx, b.flowing ? "…" : n.same ? "=" : "≠", cx, cy, { size: small ? 14 : 23, weight: 800, align: "center", color: "#1d3557" });
}

function hand(ctx, x, y, k) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(-0.5);
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#5b3a28"; ctx.lineWidth = 2; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(-4, 4); ctx.lineTo(-4, -12); ctx.quadraticCurveTo(0, -18, 4, -12); ctx.lineTo(4, -2); ctx.lineTo(14, 1); ctx.quadraticCurveTo(18, 4, 16, 12); ctx.quadraticCurveTo(14, 22, 6, 22); ctx.lineTo(0, 22); ctx.quadraticCurveTo(-6, 19, -12, 8); ctx.quadraticCurveTo(-10, 2, -4, 6); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}
const mood = s => (s._party !== undefined || (s._chip?.good && s._chip.t < 3) ? "happy" : s._chip && !s._chip.good && s._chip.t < 3 ? "worry" : "calm");

/** P beside F_A as two columns; what the ground carries is stacked on F_A, so the columns end level at rest. */
function columns(ctx, s, g, { P, parts, N: carried = 0, limit, bed = "đáy đỡ" }) {
  const { small, card } = g;
  ctx.fillStyle = "rgba(255,247,232,.94)"; rr(ctx, card.x, card.y, card.w, card.h, small ? 7 : 12); ctx.fill();
  ctx.strokeStyle = "rgba(120,70,30,.35)"; ctx.lineWidth = 1; ctx.stroke();
  const base = card.y + card.h - (small ? 15 : 28), head = card.y + (small ? 17 : 32), H = base - head;
  const FA = parts.reduce((sum, p) => sum + p.v, 0);
  const max = Math.max(P, FA + carried, limit ?? 0), per = H / max;
  s._bars ??= {};
  const soft = (key, v) => (s._bars[key] = (s._bars[key] ?? v) + (v - (s._bars[key] ?? v)) * 0.22);
  const bw = card.w * 0.33, xP = card.x + card.w * 0.27, xF = card.x + card.w * 0.73, size = small ? 9.5 : 14;
  const hp = soft("P", P * per);
  ctx.fillStyle = across(ctx, xP - bw / 2, xP + bw / 2, "#e2574e", RED); rr(ctx, xP - bw / 2, base - hp, bw, hp, [4, 4, 0, 0]); ctx.fill();
  let y = base;
  parts.forEach((p, i) => {
    const h = soft(`F${i}`, p.v * per); if (h < 0.4) return;
    ctx.fillStyle = p.color; ctx.fillRect(xF - bw / 2, y - h, bw, h); y -= h;
    line(ctx, "rgba(255,255,255,.85)", 1, xF - bw / 2, y, xF + bw / 2, y);
    if (p.text && h > (small ? 11 : 16) && !(carried > 0 && i === parts.length - 1 && h < size * 3)) txt(ctx, p.text, xF, y + h / 2, { size: small ? 8.5 : 12, weight: 700, color: "#fff", align: "center" });
  });
  for (let i = parts.length; i < 12; i++) delete s._bars[`F${i}`];
  const yFA = y, hn = soft("N", carried * per);
  if (hn > 0.6) {
    ctx.save(); rr(ctx, xF - bw / 2, y - hn, bw, hn, [4, 4, 0, 0]); ctx.fillStyle = "#f3c99a"; ctx.fill(); ctx.clip();
    for (let i = -8; i * 7 < hn + bw * 2; i++) line(ctx, "rgba(189,99,16,.45)", 1.2, xF - bw, y - i * 7, xF + bw, y - i * 7 - bw * 1.4);
    ctx.restore();
    if (hn > (small ? 22 : 34)) { txt(ctx, bed, xF, y - hn / 2 - size * 0.55, { size: small ? 8.5 : 12, weight: 700, color: "#7d3f06", align: "center", halo: "#f3c99a" }); txt(ctx, fmt(carried, 0), xF, y - hn / 2 + size * 0.6, { size: small ? 9 : 13, weight: 800, color: "#7d3f06", align: "center", halo: "#f3c99a" }); }
  }
  if (limit) {
    const yl = base - limit * per; ctx.setLineDash([4, 3]); line(ctx, BLUE, 1.6, card.x + 3, yl, card.x + card.w - 3, yl); ctx.setLineDash([]);
  }
  const apart = small ? 2.5 : 0; // keeps two five-digit numbers from touching on a phone
  txt(ctx, fmt(P, 0), xP - apart, base - hp - size * 0.75, { size, weight: 800, color: RED, align: "center" });
  if (FA * per > 4 || carried < 1) txt(ctx, fmt(FA, 0), hn > 0.6 ? xF : xF + apart, hn > 0.6 ? Math.min(yFA + size * 0.7, base - size * 0.6) : Math.min(yFA, y) - size * 0.75, { size, weight: 800, color: hn > 0.6 ? "#fff" : BLUE, align: "center", halo: hn > 0.6 ? BLUE : undefined });
  line(ctx, "#7a5a3c", 1.6, card.x + 5, base, card.x + card.w - 5, base);
  txt(ctx, small ? "P (N)" : "P (N)", xP, base + (small ? 8 : 14), { size: small ? 10 : 15, weight: 800, color: RED, align: "center" });
  txt(ctx, "F_A (N)", xF, base + (small ? 8 : 14), { size: small ? 10 : 15, weight: 800, color: BLUE, align: "center" });
}

const metres = (ctx, x, y, S, paint) => { ctx.save(); ctx.translate(x, y); ctx.scale(S, S); paint(); ctx.restore(); };

function drawChest(ctx, s, g) {
  const { small, S, cx, surf, bed, k } = g, clock = s._clock, c = s._chest;
  painted(ctx, `port:chest:${s.water}`, g.w, g.h, p => paintDepth(p, g, s));
  junk(ctx, g.w * 0.3, surf - 1, small ? 0.34 : 0.7, Math.sin(clock) * 0.02);
  weeds(ctx, g, s, clock, [[0.3, 4], [0.86, 5], [0.95, 3]]);
  fish(ctx, g, s, clock);
  const load = LOADS[s.load], y = bed - c.z * S;
  const f = M.chest(s, c.z, c.fill);
  ctx.fillStyle = "rgba(60,40,20,.28)"; oval(ctx, cx, bed + 2, load.w * S * 0.55 * (1 - 0.1 * c.z), 5 * k);
  // straps, bags, load
  const picks = s._drag?.kind === "bag" && s._drag.moved;
  for (let pass = 1; pass >= 0; pass--) for (let i = 0; i < s.bags; i++) {
    if ((i < BAG_ROW ? 0 : 1) !== pass) continue;
    const q = bagSpot(s, i), sway = Math.sin(clock * 1.5 + i) * 0.03 * c.fill, droop = (1 - c.fill) * 0.18;
    line(ctx, "#f5e3bd", Math.max(1.2, 0.022 * S), cx + (q.x + sway) * S, y - (q.y - 0.3 - droop) * S, cx + Math.sign(q.x || 0.01) * Math.min(Math.abs(q.x) * 0.5, load.w * 0.4) * S, y - load.h * 0.8 * S);
    metres(ctx, cx + (q.x + sway) * S, y - (q.y - droop) * S, S, () => liftBag(ctx, c.fill, i, small));
  }
  metres(ctx, cx, y, S, () => PAINT_LOAD[s.load](ctx));
  if (c.fill > 0 && c.fill < 1) bubbles(ctx, cx, y - load.h * S, 1.4 * S, 1.6 * S, clock, 14, k);
  if (c.v > 0.05) bubbles(ctx, cx, y - (load.h + 0.2) * S, 1.1 * S, 1.8 * S, clock, 12, k);
  if (picks) { // where to drop
    ctx.setLineDash([6, 5]); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; rr(ctx, cx - 1.5 * S, y - 1.9 * S, 3 * S, 1.95 * S, 12 * k); ctx.stroke(); ctx.setLineDash([]);
  }
  waves(ctx, 0, g.w, surf, clock, k);
  const spread = Math.max(load.w / 2 + 0.95, s.bags ? Math.min(BAG_ROW, s.bags) * 0.26 + 0.75 : 0);
  otterDiver(ctx, Math.min(cx + spread * S, g.w - (small ? 40 : 100)), Math.max(y - 0.55 * S, surf + 0.75 * S), small ? 0.42 : 0.86, mood(s), clock);
  if (s.arrows) {
    const mid = y - load.h * 0.5 * S, per = Math.min(small ? 40 : 82, (load.h * 0.5 + 0.28) * S) / f.P;
    const ax = load.w * 0.5 * S + (small ? 9 : 18);
    force(ctx, cx - ax, mid, -f.FA * per, "#1f7fe0", "", { small }); force(ctx, cx - ax + (small ? 0 : 0), mid + 1, f.P * per, RED, "", { small });
    if (f.N > 0) force(ctx, cx + ax, bed + 3, -f.N * per, ORANGE, "", { small });
    txt(ctx, "F_A", cx - ax - (small ? 8 : 14), mid - Math.min(f.FA * per, small ? 16 : 34), { size: small ? 11 : 16, weight: 800, color: "#fff", align: "right", halo: BLUE });
    txt(ctx, "P", cx - ax - (small ? 8 : 14), mid + (small ? 12 : 30), { size: small ? 11 : 16, weight: 800, color: "#fff", align: "right", halo: RED });
  }
  const parts = [{ v: f.FAload, color: BLUE, text: { coins: "rương", cannon: "súng", statue: "tượng", log: "gỗ" }[s.load] }];
  for (let i = 0; i < s.bags; i++) parts.push({ v: f.FAbags / s.bags, color: BAG_COLORS[i % 3] === "#f7c43f" ? "#3f93e4" : "#5aa8ee", text: "túi" });
  columns(ctx, s, g, { P: f.P, parts, N: f.N, bed: "đáy đỡ" });

  // shelf: bags, wrecks, pump
  shelf(ctx, g);
  const x0 = g.small ? 4 : 18, w0 = g.small ? 66 : 156, left = BAG_MAX - s.bags;
  slot(ctx, g, x0, w0, s._hover === "bag", left > 0);
  if (left > 0) for (let i = 0; i < Math.min(3, left); i++) metres(ctx, x0 + w0 * (0.3 + 0.2 * i), g.shelfY + g.shelfH * (small ? 0.64 : 0.66), small ? 38 : 66, () => liftBag(ctx, 0.75, i, small));
  txt(ctx, left ? `Còn ${left} túi` : "Hết túi", x0 + w0 / 2, g.shelfY + g.shelfH - (small ? 9 : 14), { size: small ? 10 : 14, weight: 700, align: "center" });
  loadSlots(g).forEach((q, i) => {
    const id = Object.keys(LOADS)[i], on = s.load === id, L = LOADS[id];
    slot(ctx, g, q.x + 2, q.w - 4, s._hover === `load-${id}`, true, on);
    const sc = Math.min((q.w * 0.74) / L.w, (g.shelfH * 0.46) / L.h);
    metres(ctx, q.cx, g.shelfY + g.shelfH * 0.62, sc, () => PAINT_LOAD[id](ctx));
    txt(ctx, { coins: "Rương", cannon: "Súng", statue: "Tượng", log: "Gỗ lim" }[id], q.cx, g.shelfY + g.shelfH - (small ? 9 : 14), { size: small ? 10 : 14, weight: 700, align: "center" });
  });
  if (picks) metres(ctx, s._drag.x, s._drag.y + 0.4 * S, S * 1.1, () => liftBag(ctx, 0.5, 0, small));
}

/** Cross-section of the hull: outer line, walls, what is inside. Origin at the middle of the keel, metres. */
function hullPath(ctx, k, inset = 0) {
  const { top, bottom, h } = HULLS[k], t = top / 2 - inset, b = bottom / 2 - inset;
  ctx.beginPath(); ctx.moveTo(-t, -h - (inset ? 0.02 : 0)); ctx.lineTo(-b, -inset); ctx.lineTo(b, -inset); ctx.lineTo(t, -h - (inset ? 0.02 : 0)); ctx.closePath();
}
const wallOf = k => (k ? clamp(0.1 / (HULLS[k].bottom + 2 * HULLS[k].h + 1), 0.022, 0.06) : 0);

function drawShip(ctx, s, g) {
  const { small, S, cx, surf, bed, k } = g, clock = s._clock, v = s._ship;
  painted(ctx, `port:ship:${s.water}`, g.w, g.h, p => paintDepth(p, g, s));
  junk(ctx, g.w * 0.88, surf - 1, small ? 0.42 : 0.9, Math.sin(clock) * 0.02);
  weeds(ctx, g, s, clock, [[0.04, 3], [0.96, 4]]);
  fish(ctx, g, s, clock, 3);
  const half = 1.95 * S, blow = s._blow, struck = blow === undefined || blow > 0.2;
  const kk = struck ? s.hull : s._from, H = HULLS[kk];
  // gantry and hammer
  for (const x of [cx - half, cx + half]) { ctx.fillStyle = across(ctx, x - 0.06 * S, x + 0.06 * S, "#8e2f24", "#d2553c", "#8e2f24"); ctx.fillRect(x - 0.06 * S, g.top, 0.12 * S, bed - g.top + 4); }
  ctx.fillStyle = "#c8492f"; ctx.fillRect(cx - half - 0.1 * S, g.top, half * 2 + 0.2 * S, 0.14 * S);
  for (let i = 0; i < 9; i++) line(ctx, "#8e2f24", Math.max(1, 0.02 * S), cx - half + (half * 2 * i) / 9, g.top + 0.13 * S, cx - half + (half * 2 * (i + 1)) / 9, g.top + 0.01 * S);
  const hullTop = surf - (LIFT_UP + H.h) * S, up = g.top + 0.42 * S;
  const reach = blow === undefined ? 0 : blow < 0.2 ? (blow / 0.2) ** 2 : Math.max(0, 1 - (blow - 0.2) / 0.4);
  const head = lerp(up, hullTop, s.spot === "yard" || blow !== undefined ? reach : 0) - (s.spot === "yard" ? 0 : 0.1 * S);
  ctx.fillStyle = "#6b7688"; ctx.fillRect(cx - 0.05 * S, g.top + 0.1 * S, 0.1 * S, Math.max(0, head - g.top - 0.35 * S));
  if (s._hover === "hammer") { ctx.shadowColor = "#fff2a8"; ctx.shadowBlur = 14; }
  ctx.fillStyle = down(ctx, head - 0.3 * S, head, "#5d6b82", "#3a475e"); rr(ctx, cx - 0.5 * S, head - 0.27 * S, S, 0.27 * S, 0.04 * S); ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = "#f0bf45"; ctx.fillRect(cx - 0.5 * S, head - 0.05 * S, S, 0.05 * S);
  txt(ctx, "BÚA MÁY", cx, head - 0.16 * S, { size: Math.max(8, 0.12 * S), weight: 800, color: "#fff", align: "center" });
  // the lift under the hull
  const ly = surf - liftZ(s) * S;
  for (const x of [cx - half, cx + half]) { ctx.setLineDash([3, 3]); line(ctx, "#f0e3c6", Math.max(1, 0.02 * S), x + (x < cx ? 0.1 : -0.1) * S, g.top + 0.14 * S, x + (x < cx ? 0.1 : -0.1) * S, ly); ctx.setLineDash([]); }
  ctx.fillStyle = "#3a475e"; ctx.fillRect(cx - half + 0.06 * S, ly, half * 2 - 0.12 * S, 0.09 * S); ctx.fillStyle = "#f0bf45"; for (let i = 0; i < 12; i++) if (i % 2) ctx.fillRect(cx - half + 0.06 * S + ((half * 2 - 0.12 * S) * i) / 12, ly, (half * 2 - 0.12 * S) / 12, 0.03 * S);

  // the hull
  const trip = s._sail === undefined ? 0 : s._sail < 0.5 ? (s._sail / 0.5) ** 2 * (g.w - cx + 2.2 * S) : -((1 - (s._sail - 0.5) / 0.5) ** 2) * (cx + 2.2 * S);
  const rock = (s.spot === "water" && !s.sunk && v.lift > 0.6 ? Math.sin(clock * 1.5) * 0.007 : 0) + (v.rest || !s.sunk ? 0 : Math.sin(clock * 3) * 0.04);
  const nudge = s._drag?.kind === "hull" ? clamp(s._drag.dy, -0.35 * S, 0.35 * S) * 0.4 : 0;
  const y = surf - v.z * S + nudge;
  ctx.save(); ctx.translate(cx + trip, y); ctx.rotate(rock); ctx.scale(S, S);
  if (!struck) ctx.scale(1 + 0.05 * (blow / 0.2), 1);
  const paint = PAINTS[s.paint].color, wall = wallOf(kk);
  if (s._hover === "hull" || s._drag?.kind === "hull") { ctx.shadowColor = "#fff2a8"; ctx.shadowBlur = 16; }
  if (kk === 0) { ctx.fillStyle = across(ctx, -0.25, 0.25, "#5e7088", "#b7c6d6", "#46566e"); rr(ctx, -0.25, -0.2, 0.5, 0.2, 0.015); ctx.fill(); }
  else {
    hullPath(ctx, kk); ctx.fillStyle = kk < 3 ? "#7d8ea3" : paint; ctx.fill(); ctx.shadowBlur = 0;
    hullPath(ctx, kk, wall); ctx.fillStyle = v.fill > 0 && v.z + H.h < 0.05 ? TINTS[s.water][1] : down(ctx, -H.h, 0, "#fbe6c4", "#d9b98c"); ctx.fill();
    if (v.fill > 0 && v.fill < 1) { ctx.save(); hullPath(ctx, kk, wall); ctx.clip(); ctx.fillStyle = "#fbe6c4"; ctx.fillRect(-H.top, -H.h - 0.1, H.top * 2, (H.h + 0.1) * (1 - v.fill)); ctx.restore(); }
    line(ctx, "rgba(255,255,255,.7)", 0.018, -H.top / 2 + 0.03, -H.h + 0.03, -H.bottom / 2 + 0.03, -0.04);
  }
  ctx.shadowBlur = 0;
  if (kk && s.spot === "water" && !s.sunk && v.z < 0) { // the water pushed aside: the part of the hull below the surface
    ctx.save(); hullPath(ctx, kk, wall); ctx.clip(); ctx.fillStyle = "rgba(63,147,228,.34)"; ctx.fillRect(-2, v.z, 4, 2); ctx.restore();
  }
  if (kk > 1) for (let i = 1; i < 6; i++) { const q = i / 6 - 0.5; line(ctx, "rgba(120,80,40,.28)", 0.02, q * H.bottom, -0.04, q * H.top * 0.97, -H.h + 0.03); }
  if (kk >= 3 && !s.sunk) { ctx.save(); ctx.translate(-H.bottom / 2 + 0.16, -0.03); ctx.scale(0.0068, 0.0068); otterStanding(ctx, 0, 0, 1, mood(s), clock); ctx.restore(); }
  for (let i = 0; i < s.crates; i++) { const q = crateSpot(kk, i); ctx.save(); ctx.translate(q.x, -q.y); crate(ctx, i); ctx.restore(); }
  if (kk >= 3 && !s.sunk) {
    ctx.save(); ctx.translate(-H.top / 2 + 0.05, -H.h); line(ctx, "#54332c", 0.03, 0, 0, 0, -0.42); ctx.fillStyle = "#e8443a"; ctx.fillRect(0, -0.42, 0.22, 0.14); ctx.fillStyle = "#ffd23e"; oval(ctx, 0.11, -0.35, 0.04); ctx.restore();
  }
  ctx.restore();
  if (blow !== undefined && blow > 0.18 && blow < 0.5) { // sparks
    const t = (blow - 0.18) / 0.32; ctx.fillStyle = "#fff3a8"; for (let i = 0; i < 16; i++) { const a = Math.PI * (1.05 + 0.9 * rnd(i, 3)), d = t * (0.5 + 0.8 * rnd(i, 4)) * S; ctx.globalAlpha = 1 - t; oval(ctx, cx + (rnd(i, 7) - 0.5) * S + Math.cos(a) * d, hullTop + Math.sin(a) * d * 0.6 + t * t * 0.4 * S, 0.028 * S); } ctx.globalAlpha = 1;
  }
  if (s.sunk && !v.rest) bubbles(ctx, cx, y - 0.2 * S, y - surf, H.top * S, clock, 24, k);
  if (s.sunk || kk < 3) otterDiver(ctx, Math.min(cx + (H.top / 2 + 0.75) * S, g.w - 34), surf + 0.62 * POOL * S, small ? 0.36 : 0.72, s.sunk && v.rest ? "worry" : mood(s), clock);
  // waterline: outside the hull only, unless it is flooded
  const f = M.ship(s), afloat = s.spot === "water" && !s.sunk && kk > 0;
  const cutHalf = afloat && trip === 0 && v.z < 0 && -v.z < H.h ? (H.bottom / 2 + ((H.top - H.bottom) / 2) * (-v.z / H.h)) * S : 0;
  if (cutHalf) { waves(ctx, 0, cx - cutHalf, surf, clock, k); waves(ctx, cx + cutHalf, g.w, surf, clock, k); } else waves(ctx, 0, g.w, surf, clock, k);
  if (afloat && v.rest && trip === 0) {
    ctx.setLineDash([5, 4]); line(ctx, "#fff", 1.4, cx - cutHalf, surf, cx + cutHalf, surf); ctx.setLineDash([]);
  }
  if (s._drag?.kind === "crate" && s._drag.moved && s.spot === "water" && !s.sunk && s.hull) { ctx.setLineDash([6, 5]); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; rr(ctx, cx - (H.top / 2 + 0.1) * S, y - (H.h + 0.7) * S, (H.top + 0.2) * S, (H.h + 0.7) * S, 10 * k); ctx.stroke(); ctx.setLineDash([]); }

  if (s.arrows && trip === 0 && (v.rest || s.spot === "yard")) {
    const per = (small ? 34 : 72) / f.P, ax = cx, ay = y - Math.min(H.h, 0.45) * 0.5 * S;
    const off = kk === 0 ? 0.42 * S : 0.2 * S;
    force(ctx, ax - off, ay, f.P * per, RED, "", { small }); txt(ctx, "P", ax - off - (small ? 7 : 12), ay + f.P * per * 0.55, { size: small ? 11 : 16, weight: 800, color: "#fff", align: "right", halo: RED });
    if (f.FA > 0) { force(ctx, ax + off, ay, -f.FA * per, "#1f7fe0", "", { small }); txt(ctx, "F_A", ax + off + (small ? 6 : 11), ay - Math.max(f.FA * per * 0.55, small ? 7 : 10), { size: small ? 11 : 16, weight: 800, color: "#fff", halo: BLUE }); }
    if (f.N > 0) { const nx = cx + (kk === 0 ? 0.95 : HULLS[kk].bottom / 2 + 0.12) * S; force(ctx, nx, y, -f.N * per, ORANGE, "", { small }); if (!small) txt(ctx, s.spot === "yard" ? "bệ đỡ" : "đáy đỡ", nx + 12, y - 9, { size: 14, weight: 800, color: "#fff", halo: ORANGE }); }
  }
  const parts = [{ v: f.FA, color: BLUE }];
  columns(ctx, s, g, { P: f.P, parts, N: f.N, limit: s.hull ? M.shipLimit(s) : undefined, bed: s.spot === "yard" ? "bệ đỡ" : "đáy đỡ" });
  if (s.hull) { const c = g.card, ph = small ? 22 : 40; ctx.fillStyle = "rgba(21,101,192,.95)"; rr(ctx, c.x, c.y - ph - 3, c.w, ph, 6); ctx.fill(); txt(ctx, small ? "Tối đa d·V" : "Lực đẩy tối đa d·V", c.x + c.w / 2, c.y - ph - 3 + ph * 0.3, { size: small ? 9 : 12, weight: 700, color: "#fff", align: "center" }); txt(ctx, N(M.shipLimit(s)), c.x + c.w / 2, c.y - 3 - ph * 0.28, { size: small ? 10 : 15, weight: 800, color: "#fff", align: "center" }); }

  shelf(ctx, g);
  const x0 = small ? 4 : 18, w0 = small ? 72 : 158, left = CRATE_MAX - s.crates;
  slot(ctx, g, x0, w0, s._hover === "crate", left > 0);
  for (let i = 0; i < Math.min(3, left); i++) metres(ctx, x0 + w0 * (i === 2 ? 0.5 : 0.31 + 0.38 * i), g.shelfY + g.shelfH * (i === 2 ? 0.34 : 0.64), small ? 48 : 96, () => crate(ctx, i));
  txt(ctx, small ? "2.000 N" : "Mỗi thùng 2.000 N", x0 + w0 / 2, g.shelfY + g.shelfH - (small ? 9 : 14), { size: small ? 10 : 14, weight: 700, align: "center" });
  if (s._drag?.kind === "crate" && s._drag.moved) metres(ctx, s._drag.x, s._drag.y + 0.15 * S, S * 1.15, () => crate(ctx));
}

function drawSub(ctx, s, g) {
  const { small, S, cx, surf, bed, k, cliff } = g, clock = s._clock, v = s._sub;
  painted(ctx, `port:sub:${s.water}`, g.w, g.h, p => paintDepth(p, g, s, c => {
    c.fillStyle = across(c, cliff - 30 * k, g.w, "#3f5a62", "#2a4048"); // the rock wall with two ledges
    c.beginPath(); c.moveTo(g.w, surf - 14 * k); c.lineTo(cliff + 62 * k, surf - 4 * k);
    for (const d of SPOTS) { const y = surf + (d + 0.3) * S; c.lineTo(cliff + 72 * k, y - 0.95 * S); c.quadraticCurveTo(cliff + 60 * k, y - 0.1 * S, cliff + 48 * k, y); c.lineTo(cliff - 14 * k, y); c.quadraticCurveTo(cliff - 4 * k, y + 0.3 * S, cliff + 30 * k, y + 0.42 * S); }
    c.lineTo(cliff + 20 * k, bed + 6); c.lineTo(g.w, bed + 6); c.closePath(); c.fill();
    c.fillStyle = "rgba(255,240,200,.16)"; for (const d of SPOTS) c.fillRect(cliff - 14 * k, surf + (d + 0.3) * S, 62 * k, 3 * k);
    c.fillStyle = "rgba(90,170,120,.4)"; for (let i = 0; i < 12; i++) oval(c, cliff + (40 + 100 * rnd(i, 1)) * k, lerp(surf, bed, rnd(i, 2)), 16 * k * rnd(i, 3) + 3, 4 * k);
  }));
  junk(ctx, g.w * 0.3, surf - 1, small ? 0.34 : 0.7, Math.sin(clock) * 0.02);
  weeds(ctx, g, s, clock, [[0.35, 4], [0.62, 5]]);
  fish(ctx, g, s, clock);
  SPOTS.forEach((d, i) => { // depth bands and jars
    const y = surf + d * S, got = s[`photo${i + 1}`], near = M.jarNear(s, 0) === i;
    ctx.fillStyle = got ? "rgba(120,230,170,.16)" : near ? "rgba(255,240,150,.32)" : "rgba(255,255,255,.12)"; ctx.fillRect(cx - 1.75 * S, y - NEAR * S, cliff - 14 * k - cx + 1.75 * S, NEAR * 2 * S);
    ctx.setLineDash([5, 5]); line(ctx, "rgba(255,255,255,.65)", 1.2, cx - 1.75 * S, y, cliff - 14 * k, y); ctx.setLineDash([]);
    metres(ctx, cliff + 14 * k, surf + (d + 0.3) * S, S * (small ? 1.25 : 1.15), () => jar(ctx, clock, got));
    if (got) { ctx.fillStyle = GREEN; oval(ctx, cliff + (small ? 26 : 62), y + 4 * k, small ? 7 : 13); line(ctx, "#fff", small ? 1.8 : 3, cliff + (small ? 23 : 56), y + 4 * k, cliff + (small ? 25.5 : 61), y + (small ? 5 : 9), cliff + (small ? 30 : 69), y - (small ? 1 : 1)); }
    txt(ctx, `sâu ${fmt(d, 2)} m`, g.w - (small ? 4 : 14), y + (small ? 21 : 46), { size: small ? 10 : 14, weight: 700, color: "#fff", align: "right", halo: "rgba(20,50,60,.6)" });
  });

  // the submarine
  const y = surf + s.depth * S, a = SUB.a * S, b = SUB.b * S, paint = PAINTS[s.paint].color;
  const f = M.sub(s), tilt = clamp(v.v * 0.12, -0.08, 0.08) + (f.share < 1 ? Math.sin(clock * 1.4) * 0.012 : 0);
  if (v.aim > 0 || s._flash !== undefined) { // lamp on the jar
    ctx.fillStyle = across(ctx, cx + a, cliff + 40 * k, "rgba(255,250,190,.7)", "rgba(255,250,190,.05)"); poly(ctx, cx + a * 0.95, y - b * 0.12, cliff + 40 * k, y - 0.4 * S, cliff + 40 * k, y + 0.4 * S, cx + a * 0.95, y + b * 0.12); ctx.fill();
  }
  ctx.save(); ctx.translate(cx, y); ctx.rotate(tilt);
  line(ctx, "#6b7688", Math.max(2, 0.05 * S), -b * 0.3, -b * 0.9, -b * 0.3, -b * 1.62, b * 0.02, -b * 1.62); // periscope: too thin to count in V
  const turn = Math.abs(Math.sin(clock * 7)); ctx.fillStyle = "#f0bf45"; oval(ctx, -a * 1.02, -b * 0.28 * turn - 0.02 * S, 0.05 * S, b * 0.3 * turn + 1); oval(ctx, -a * 1.02, b * 0.28 * turn + 0.02 * S, 0.05 * S, b * 0.3 * turn + 1);
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, a, b, 0, 0, TAU); ctx.fillStyle = paint; ctx.fill(); ctx.clip();
  ctx.fillStyle = down(ctx, -b, b, "rgba(255,255,255,.4)", "rgba(255,255,255,0)", "rgba(0,0,0,.28)"); ctx.fillRect(-a, -b, a * 2, b * 2);
  ctx.fillStyle = "#f0bf45"; ctx.fillRect(-a, -b * 0.04, a * 2, b * 0.1);
  ctx.restore();
  // ballast tank, cut open: its water level is the ballast
  const tw = a * 1.18, th = b * 0.52, tx = -a * 0.62, ty = b * 0.24, level = s.ballast / BALLAST.max;
  ctx.save(); ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + tw, ty); ctx.quadraticCurveTo(tx + tw * 0.94, ty + th, tx + tw * 0.76, ty + th); ctx.lineTo(tx + tw * 0.24, ty + th); ctx.quadraticCurveTo(tx + tw * 0.06, ty + th, tx, ty); ctx.closePath(); ctx.fillStyle = "#fdf0d6"; ctx.fill(); ctx.clip();
  ctx.fillStyle = "#3f93e4"; ctx.fillRect(tx, ty + th * (1 - level) + Math.sin(clock * 3) * 0.6, tw, th); ctx.restore();
  // window with the pilot
  const r = b * 0.52, wx = a * 0.32, wy = -b * 0.3; ctx.fillStyle = "#24406e"; oval(ctx, wx, wy, r * 1.16); ctx.save(); ctx.beginPath(); ctx.arc(wx, wy, r, 0, TAU); ctx.clip(); ctx.fillStyle = "#ffe9bd"; ctx.fillRect(wx - r, wy - r, r * 2, r * 2); ctx.translate(wx, wy + r * 0.24); ctx.scale(r / 38, r / 38); otterHead(ctx, mood(s), clock); ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,.4)"; oval(ctx, wx - r * 0.45, wy - r * 0.5, r * 0.2, r * 0.12, -0.6);
  ctx.fillStyle = "#24406e"; oval(ctx, -a * 0.3, -b * 0.38, b * 0.2); oval(ctx, -a * 0.6, -b * 0.3, b * 0.16); ctx.fillStyle = "#ffe9bd"; oval(ctx, -a * 0.3, -b * 0.38, b * 0.14); oval(ctx, -a * 0.6, -b * 0.3, b * 0.11);
  ctx.fillStyle = "#fff4b0"; oval(ctx, a * 0.93, 0, b * 0.12, b * 0.16); ctx.restore();
  if (s._pump || v.puff > 0) bubbles(ctx, cx - a * 0.2, y + b, 0.7 * S, a, clock, 10, k);
  waves(ctx, 0, cx - (f.share < 1 ? a * Math.sqrt(Math.max(0, 1 - (s.depth / SUB.b) ** 2)) : 0), surf, clock, k); waves(ctx, cx + (f.share < 1 ? a * Math.sqrt(Math.max(0, 1 - (s.depth / SUB.b) ** 2)) : 0), g.w, surf, clock, k);
  if (s.arrows) {
    const per = (small ? 34 : 70) / Math.max(f.P, f.FA);
    force(ctx, cx - a * 0.12, y + b * 0.1, f.P * per, RED, "", { small }); txt(ctx, "P", cx - a * 0.12 + (small ? 7 : 13), y + b + (small ? 6 : 10), { size: small ? 11 : 16, weight: 800, color: "#fff", halo: RED });
    force(ctx, cx - a * 0.12, y - b * 0.1, -f.FA * per, "#1f7fe0", "", { small }); txt(ctx, "F_A", cx - a * 0.12 - (small ? 7 : 13), y - b - (small ? 6 : 10), { size: small ? 11 : 16, weight: 800, color: "#fff", align: "right", halo: BLUE });
    if (f.N > 0) force(ctx, cx + a * 0.6, bed, -Math.max(f.N * per, 3), ORANGE, "", { small });
  }
  if (s._flash !== undefined) { ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - s._flash / 0.7)})`; ctx.fillRect(0, g.top, g.w, g.shelfY - g.top); }
  columns(ctx, s, g, { P: f.P, parts: [{ v: f.FA, color: BLUE }], N: f.N, limit: undefined });

  shelf(ctx, g);
  const t = tankBar(g), share = s.ballast / BALLAST.max;
  ctx.fillStyle = "#fdf0d6"; rr(ctx, t.x, t.y, t.w, t.h, t.h / 2); ctx.fill();
  ctx.save(); rr(ctx, t.x, t.y, t.w, t.h, t.h / 2); ctx.clip(); ctx.fillStyle = "#3f93e4"; ctx.fillRect(t.x, t.y, t.w * share, t.h); ctx.restore();
  ctx.strokeStyle = "#24406e"; ctx.lineWidth = small ? 1.6 : 2.6; rr(ctx, t.x, t.y, t.w, t.h, t.h / 2); ctx.stroke();
  ctx.fillStyle = s._drag?.kind === "tank" || s._hover === "tank" ? "#ffd766" : "#f0bf45"; oval(ctx, t.x + t.w * share, t.y + t.h / 2, t.h * 0.72); ctx.strokeStyle = "#24406e"; ctx.stroke();
  txt(ctx, small ? `Nước trong khoang` : "Nước trong khoang tàu (kéo để đổi)", t.x + t.w / 2, t.y - (small ? 9 : 16), { size: small ? 10.5 : 15, weight: 700, align: "center" });
  txt(ctx, `${fmt(s.ballast, 0)} kg · P = ${N(f.P)}`, t.x + t.w / 2, t.y + t.h + (small ? 11 : 20), { size: small ? 11 : 16, weight: 800, align: "center", color: "#a51f1a", halo: "#fff1d6" });
}

// ================================================================ frame around every place
function shelf(ctx, g) {
  const y = g.shelfY;
  ctx.fillStyle = down(ctx, y, y + g.shelfH, "#dba86c", "#c08347"); ctx.fillRect(0, y, g.w, g.shelfH);
  ctx.fillStyle = "#8a5526"; ctx.fillRect(0, y, g.w, g.small ? 3 : 6);
  ctx.strokeStyle = "rgba(110,62,26,.3)"; ctx.lineWidth = 1; for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(0, y + (g.shelfH * i) / 3); ctx.lineTo(g.w, y + (g.shelfH * i) / 3); ctx.stroke(); }
}
function slot(ctx, g, x, w, hover, live, on) {
  const m = g.small ? 5 : 11;
  ctx.fillStyle = on ? "#fff1c4" : hover && live ? "#fff8e6" : "rgba(255,247,232,.72)"; rr(ctx, x, g.shelfY + m, w, g.shelfH - m - (g.small ? 2 : 5), g.small ? 7 : 12); ctx.fill();
  if (on) { ctx.strokeStyle = "#d2553c"; ctx.lineWidth = g.small ? 1.8 : 3; ctx.stroke(); }
}

function drawSign(ctx, s, g) {
  const { small, bar, sign, pad, w } = g, m = message(s);
  // top strip: name of the job, how the guess went
  ctx.fillStyle = down(ctx, 0, bar, "#1d3557", "#284a75"); ctx.fillRect(0, 0, w, bar);
  const i = PLACE_IDS.indexOf(s.place), title = `${i + 1}. ${PLACES[s.place].name}`;
  txt(ctx, title, pad + 2, bar / 2, { size: small ? 13 : 20, weight: 800, color: "#fff" });
  if (s._chip) {
    const x = pad + 2 + widthOf(ctx, title, small ? 13 : 20, 800) + (small ? 7 : 16), size = small ? 10 : 15, cw = widthOf(ctx, s._chip.text, size, 700) + (small ? 12 : 24), ch = small ? 17 : 28, pop = 1 + 0.18 * Math.max(0, 1 - s._chip.t * 4);
    const room = w - pad - 4 * (small ? 29 : 50) - x;
    ctx.save(); ctx.translate(x + Math.min(cw, room) / 2, bar / 2); ctx.scale(pop * Math.min(1, room / cw), pop * Math.min(1, room / cw)); ctx.fillStyle = s._chip.good ? "#2c9c6a" : "#e08a2c"; rr(ctx, -cw / 2, -ch / 2, cw, ch, ch / 2); ctx.fill(); txt(ctx, s._chip.text, 0, 0.5, { size, weight: 700, color: "#fff", align: "center" }); ctx.restore();
  }
  // hanging sign
  for (const x of [w * 0.12, w * 0.88]) line(ctx, "#7d4a2a", small ? 2 : 4, x, bar - 2, x, bar + (small ? 4 : 8));
  const y = bar + (small ? 2 : 5), h = sign - (small ? 1 : 3);
  ctx.fillStyle = "rgba(60,20,10,.25)"; rr(ctx, pad + 2, y + 3, w - pad * 2, h, small ? 8 : 14); ctx.fill();
  ctx.fillStyle = CREAM; rr(ctx, pad, y, w - pad * 2, h, small ? 8 : 14); ctx.fill(); ctx.strokeStyle = "#c08347"; ctx.lineWidth = small ? 1.6 : 3; ctx.stroke();
  const tx = pad + (small ? 9 : 20), tw = w - pad * 2 - (small ? 18 : 40);
  const why = s._note?.text ?? m.why;
  if (m.pills) {
    const y0 = y + (small ? 2.5 : 8), room = h - (small ? 32 : 56);
    const lines = wrap(ctx, m.head, tw, small ? 12.5 : 19, 700).length;
    block(ctx, m.head, tx, y0 + (lines > 1 ? 0 : room * 0.18), tw, { size: small ? 12.5 : 19, min: small ? 10.5 : 15, lines: 2, gap: 1.14, weight: 700 });
  } else {
    const end = block(ctx, m.head, tx, y + (small ? 4 : 10), tw, { size: small ? 12.5 : 19, min: small ? 11 : 16, lines: 2, gap: 1.16, weight: 700 });
    if (why) block(ctx, why, tx, end + (small ? 2 : 5), tw, { size: small ? 11.5 : 16, min: small ? 9.5 : 13, lines: 2, gap: 1.16, weight: 500, color: s._note ? "#b0410f" : "#46506a" });
  }
}

function drawButtons(ctx, s, g) {
  const { small } = g;
  for (const b of buttons(s, g)) {
    const hot = s._hover === b.id, pressed = s._press === b.id;
    ctx.save();
    if (b.off) ctx.globalAlpha = 0.45;
    if (b.kind === "flag") { // signal pennants
      const on = s.place === b.place, done = M.placeDone(s, b.place), c = ["#e5533d", "#f0a92e", "#2ea7a4", "#7d6bd6"][b.n - 1];
      line(ctx, "#f0bf45", small ? 1.6 : 2.6, b.x + 1, b.y - 1, b.x + 1, b.y + b.h + (small ? 1 : 3));
      const sway = Math.sin(s._clock * 2 + b.n) * (small ? 0.7 : 1.4);
      ctx.fillStyle = c; ctx.globalAlpha *= on || hot ? 1 : 0.72; ctx.beginPath(); ctx.moveTo(b.x + 1, b.y); ctx.lineTo(b.x + b.w, b.y + sway); ctx.lineTo(b.x + b.w - (small ? 4 : 7), b.y + b.h / 2 + sway); ctx.lineTo(b.x + b.w, b.y + b.h + sway); ctx.lineTo(b.x + 1, b.y + b.h); ctx.closePath(); ctx.fill();
      if (on) { ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 1.8 : 3; ctx.stroke(); }
      ctx.globalAlpha = 1;
      if (done) line(ctx, "#fff", small ? 2.4 : 4, b.x + b.w * 0.26, b.y + b.h * 0.52, b.x + b.w * 0.42, b.y + b.h * 0.72, b.x + b.w * 0.7, b.y + b.h * 0.28, b.x + b.w * 0.7, b.y + b.h * 0.28);
      else txt(ctx, `${b.n}`, b.x + b.w * 0.46, b.y + b.h / 2 + 0.5, { size: small ? 12 : 18, weight: 800, color: "#fff", align: "center" });
    } else if (b.kind === "tap") {
      ctx.fillStyle = hot ? "#fff" : "rgba(255,247,232,.93)"; rr(ctx, b.x, b.y, b.w, b.h, small ? 7 : 12); ctx.fill(); ctx.strokeStyle = "#1d3557"; ctx.lineWidth = small ? 1.2 : 2; ctx.stroke();
      const tint = b.id === "liquid" ? LIQ_LOOK[s.liquid][1] : TINTS[s.water][1], r = small ? 7 : 12;
      const narrow = b.w < 96;
      ctx.fillStyle = narrow ? "transparent" : tint; ctx.beginPath(); const dx = b.x + r * 1.55, dy = b.y + b.h / 2 + r * 0.25; ctx.moveTo(dx, dy - r * 1.35); ctx.bezierCurveTo(dx + r * 1.25, dy, dx + r * 0.7, dy + r * 0.9, dx, dy + r * 0.9); ctx.bezierCurveTo(dx - r * 0.7, dy + r * 0.9, dx - r * 1.25, dy, dx, dy - r * 1.35); ctx.fill();
      const lx = narrow ? b.x + 6 : b.x + r * 2.9, room = b.x + b.w - (small ? 11 : 24) - lx;
      const fit = (text, size, weight) => { while (size > 7 && widthOf(ctx, text, size, weight) > room) size -= 0.25; return { size, weight }; };
      txt(ctx, b.text, lx, b.y + b.h * 0.31, fit(b.text, small ? 10.5 : 15, 800));
      txt(ctx, b.sub, lx, b.y + b.h * 0.71, { ...fit(b.sub, small ? 9.5 : 13, 600), color: SOFT });
      ctx.fillStyle = "#1d3557"; const ax = b.x + b.w - (small ? 7 : 14), ay = b.y + b.h / 2, q = small ? 3 : 5; poly(ctx, ax - q, ay - q * 1.3, ax + q * 0.8, ay, ax - q, ay + q * 1.3); ctx.fill();
    } else {
      const main = b.kind === "press" ? b.hot : b.id === "next", lift = pressed ? 1.5 : 0;
      const pulse = main && !pressed ? 0.5 + 0.5 * Math.sin(s._clock * 4) : 0;
      if (pulse) { ctx.fillStyle = `rgba(255,214,90,${0.35 + 0.35 * pulse})`; const e = small ? 3 : 5; rr(ctx, b.x - e, b.y - e, b.w + e * 2, b.h + e * 2, b.h * 0.42); ctx.fill(); }
      ctx.fillStyle = main ? "#8e2f24" : "#1d3557"; rr(ctx, b.x, b.y + (small ? 2 : 3), b.w, b.h, b.h * 0.34); ctx.fill();
      ctx.fillStyle = main ? (hot ? "#e0644a" : "#d2553c") : hot ? "#fff" : b.kind === "press" ? "#fff4da" : "#e6f3f1"; rr(ctx, b.x, b.y + lift, b.w, b.h, b.h * 0.34); ctx.fill();
      ctx.strokeStyle = main ? "#8e2f24" : "#1d3557"; ctx.lineWidth = small ? 1.3 : 2; ctx.stroke();
      const size0 = small ? 11.5 : 16; let size = size0; while (size > 8 && widthOf(ctx, b.text, size, 700) > b.w - (small ? 7 : 16)) size -= 0.5;
      txt(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2 + lift + 0.5, { size, weight: 700, color: main ? "#fff" : INK, align: "center" });
    }
    ctx.restore();
  }
}

function drawBenchShelf(ctx, s, g) {
  shelf(ctx, g);
  shelfSlots(g, ITEM_IDS.length, g.small ? 2 : 12, g.w - (g.small ? 2 : 12)).forEach((q, i) => {
    const id = ITEM_IDS[i], on = s.item === id, body = M.bodyOf(s, id), carried = s._drag?.kind === "item" && s._drag.item === id;
    slot(ctx, g, q.x + (g.small ? 1.5 : 4), q.w - (g.small ? 3 : 8), s._hover === `item-${id}`, true, on);
    const iconH = g.shelfH * (g.small ? 0.5 : 0.52), sc = Math.min(iconH / 11.5, (q.w * 0.8) / 15, iconH / (body.h * 100)); // px per cm
    if (!carried) { ctx.save(); ctx.globalAlpha = on ? 0.35 : 1; ctx.translate(q.cx, g.shelfY + g.shelfH * (g.small ? 0.6 : 0.67)); PAINT_ITEM[id](ctx, body.w * 100 * sc, body.h * 100 * sc, s); ctx.restore(); }
    const name = { stone: "Đá", steel: "Thép", wood: "Gỗ", pebble: "Sỏi", egg: g.small ? "Trứng" : "Trứng đà điểu", box: g.small ? "Tự chế" : "Thùng tự chế" }[id];
    if (g.small) { txt(ctx, name, q.cx, g.shelfY + g.shelfH - 17, { size: 10, weight: 700, align: "center", halo: "#fff4df" }); txt(ctx, N(body.m * 10, 1), q.cx, g.shelfY + g.shelfH - 7, { size: 9.5, weight: 600, align: "center", color: RED }); }
    else { const a = `${name} `, w1 = widthOf(ctx, a, 14, 700), v = N(body.m * 10, 1), w2 = widthOf(ctx, v, 13, 700); let x = q.cx - (w1 + w2) / 2; const tight = w1 + w2 > q.w - 12; if (tight) { txt(ctx, name, q.cx, g.shelfY + g.shelfH - 28, { size: 13, weight: 700, align: "center", halo: "#fff4df" }); txt(ctx, v, q.cx, g.shelfY + g.shelfH - 13, { size: 12.5, weight: 700, align: "center", color: RED }); } else { txt(ctx, a, x, g.shelfY + g.shelfH - 17, { size: 14, weight: 700 }); txt(ctx, v, x + w1, g.shelfY + g.shelfH - 17, { size: 13, weight: 700, color: RED }); } }
  });
  if (s._drag?.kind === "item" && s._drag.moved) { const body = M.bodyOf(s, s._drag.item); ctx.save(); ctx.translate(s._drag.x, s._drag.y + body.h * 50 * g.S); PAINT_ITEM[s._drag.item](ctx, body.w * 100 * g.S, body.h * 100 * g.S, s); ctx.restore(); }
}

const FOOT = {
  bench: ["Lấy g = 10 N/kg, d = 10·D ở khoảng 20 °C. Bình, vật và cốc vẽ đúng tỉ lệ. Bỏ qua ma sát ròng rọc; cân đã trừ vỏ cốc. Thủy ngân rất độc, chỉ thử trong mô phỏng.", "g = 10 N/kg · bình và vật đúng tỉ lệ · bỏ qua ma sát ròng rọc"],
  chest: ["Lấy g = 10 N/kg. Túi khí 200 dm³ hở đáy: khí nở ra thì thoát bớt nên thể tích không đổi; bỏ qua khối lượng túi. Tốc độ nổi là minh họa.", "g = 10 N/kg · túi 0,2 m³, bỏ qua khối lượng túi"],
  ship: ["Lấy g = 10 N/kg. Tàu dài 1 m theo chiều vuông góc với màn hình; vỏ tàu vẽ dày hơn thật. Thép 7.800 kg/m³.", "g = 10 N/kg · tàu dài 1 m vào trong · vỏ vẽ dày hơn thật"],
  sub: ["Lấy g = 10 N/kg. Vỏ tàu cứng nên V = 2 m³ không đổi; nước có khối lượng riêng như nhau ở mọi độ sâu. Tốc độ là minh họa.", "g = 10 N/kg · V = 2 m³ không đổi · tốc độ minh họa"],
};

// ================================================================ pointer
const bodyBox = (s, g) => { const b = M.bodyOf(s), w = b.w * 100 * g.S, h = b.h * 100 * g.S, m = g.small ? 13 : 12; return { x: g.cx - Math.max(w / 2, 14) - m, y: g.Y(s.z) - h - m, w: Math.max(w, 28) + m * 2, h: h + m * 2 }; };
const hullBox = (s, g) => { const H = HULLS[s.hull], y = g.surf - s._ship.z * g.S, m = g.small ? 8 : 10; return { x: g.cx - (H.top / 2) * g.S - m, y: y - H.h * g.S - m, w: H.top * g.S + m * 2, h: H.h * g.S + m * 2 }; };
/** What is under the pointer, buttons excluded. */
function thingAt(s, g, p) {
  if (s.place === "bench") {
    const i = shelfSlots(g, ITEM_IDS.length).findIndex(q => p.x >= q.x && p.x < q.x + q.w && p.y >= q.y);
    if (i >= 0) return `item-${ITEM_IDS[i]}`;
    return inside(bodyBox(s, g), p) ? "body" : null;
  }
  if (s.place === "chest") {
    if (p.y >= g.shelfY && p.x < (g.small ? 72 : 176)) return "bag";
    const i = loadSlots(g).findIndex(q => p.x >= q.x && p.x < q.x + q.w && p.y >= q.y);
    if (i >= 0) return `load-${Object.keys(LOADS)[i]}`;
    const y = g.bed - s._chest.z * g.S;
    for (let k = s.bags - 1; k >= 0; k--) { const q = bagSpot(s, k); if (Math.abs(p.x - g.cx - q.x * g.S) < 0.27 * g.S && p.y < y - (q.y - 0.3) * g.S && p.y > y - (q.y + 0.85) * g.S) return "tied"; }
    return null;
  }
  if (s.place === "ship") {
    if (p.y >= g.shelfY && p.x < (g.small ? 78 : 178)) return "crate";
    const y = g.surf - s._ship.z * g.S;
    for (let k = s.crates - 1; k >= 0 && !s.sunk; k--) { const q = crateSpot(s.hull, k); if (Math.abs(p.x - g.cx - q.x * g.S) < 0.26 * g.S && p.y < y - q.y * g.S + 2 && p.y > y - (q.y + 0.32) * g.S) return "loaded"; }
    if (s.spot === "yard" && Math.abs(p.x - g.cx) < 0.62 * g.S && p.y > g.top && p.y < g.top + 0.5 * g.S) return "hammer";
    return inside(hullBox(s, g), p) ? "hull" : null;
  }
  const t = tankBar(g);
  return inside(t, p, g.small ? 10 : 12) ? "tank" : null;
}

function tap(s, api, b) {
  if (b.place) { go(s, b.place); api.sync(); api.emit("param", { key: "place", value: b.place }, "param"); }
  else if (b.guess) { setGuess(s, api, b.q, b.guess); api.sync(); api.emit("param", { key: b.q, value: b.guess }, "param"); }
  else if (b.id === "next") { s._next = false; s._chip = null; api.sync(); }
  else if (b.id === "liquid") { const ids = Object.keys(LIQUID_NAMES); s.liquid = ids[(ids.indexOf(s.liquid) + 1) % ids.length]; rinse(s); api.sync(); api.emit("param", { key: "liquid", value: s.liquid }, "param"); }
  else if (b.id === "water") { const ids = Object.keys(WATERS); setWater(s, ids[(ids.indexOf(s.water) + 1) % ids.length]); api.sync(); api.emit("param", { key: "water", value: s.water }, "param"); }
  else if (b.id === "pump") { pump(s, api); api.sync(); }
  else if (b.id === "strike") { strike(s, api); api.sync(); }
  else if (b.id === "move") { moveShip(s, api); api.sync(); }
  else if (b.id === "sail") { sail(s, api); api.sync(); }
}
const pickItem = (s, api, item) => { hook(s, item); api.sync(); api.emit("param", { key: "item", value: item }, "param"); };
const pickLoad = (s, load) => { wake(s); s.load = load; s.bags = 0; s.air = false; s._chest = { z: 0, v: 0, fill: 0, rest: true }; s._chip = null; s._note = null; };

const pointer = {
  down(p, s, api, view) {
    wake(s);
    const g = geo(view, s);
    const b = buttons(s, g).find(q => inside(q, p, g.small ? 3 : 2));
    if (b) {
      if (b.off) { if (b.id === "pump") note(s, "Buộc ít nhất một túi khí đã nhé."); if (b.id === "sail") note(s, "Xếp ít nhất một thùng hàng lên tàu đang nổi đã."); if (b.id === "strike" && s.spot === "water") note(s, "Kéo tàu lên bệ rồi mới đập được."); return false; }
      s._press = b.id;
      if (b.hold) { s._from0 = s.ballast; setBallast(s, s.ballast + b.hold * BALLAST.step); s._pump = { dir: b.hold, t: 0.4 }; api.sync(); }
      return true;
    }
    const at = thingAt(s, g, p);
    if (!at) return false;
    if (at === "body") {
      s._drag = { kind: "body", off: g.Y(s.z) - p.y, z0: s.z, x: p.x, y: p.y };
      s._hand = true; s._next = false; s._chip = null; s._mv.rest = false; s.hang = s.z;
    } else if (at.startsWith("item-")) s._drag = { kind: "item", item: at.slice(5), sx: p.x, sy: p.y, x: p.x, y: p.y };
    else if (at.startsWith("load-")) s._press = at;
    else if (at === "bag" || at === "tied") {
      if (at === "bag" && s.bags >= BAG_MAX) { note(s, "Hết túi khí rồi."); return false; }
      s._drag = { kind: "bag", from: at, sx: p.x, sy: p.y, x: p.x, y: p.y };
    } else if (at === "crate" || at === "loaded") {
      if (at === "crate" && s.crates >= CRATE_MAX) return false;
      s._drag = { kind: "crate", from: at, sx: p.x, sy: p.y, x: p.x, y: p.y };
    } else if (at === "hull" || at === "hammer") s._drag = { kind: at, sx: p.x, sy: p.y, dy: 0 };
    else if (at === "tank") { s._drag = { kind: "tank" }; s._from0 = s.ballast; pointer.move(p, s, api, view); }
    return true;
  },
  move(p, s, api, view) {
    const d = s._drag;
    if (!d) return;
    const g = geo(view, s);
    d.x = p.x; d.y = p.y;
    if (d.sx !== undefined && !d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 6) d.moved = true;
    if (d.kind === "item" && d.moved && Math.abs(p.x - g.cx) < g.half + 5 * g.S && p.y < g.deck) { // near the hook: it is on the rope now
      pickItem(s, api, d.item);
      const h = M.bodyOf(s).h * 50 * g.S;
      s._drag = { kind: "body", off: h, z0: HANG_MAX };
      s._hand = true; s._mv.rest = false;
      return pointer.move(p, s, api, view);
    }
    if (d.kind === "body") s.hang = s.z = clamp((g.floor - p.y - d.off) / g.S, 0, HANG_MAX);
    if (d.kind === "tank") { const t = tankBar(g); setBallast(s, lerp(BALLAST.min, BALLAST.max, clamp((p.x - t.x) / t.w, 0, 1))); api.sync(); }
    if (d.kind === "hull") {
      d.dy = p.y - d.sy;
      if ((s.spot === "yard" && d.dy > 0.3 * g.S) || (s.spot === "water" && d.dy < -0.3 * g.S)) { s._drag = null; moveShip(s, api); api.sync(); }
    }
  },
  up(p, s, api, view) {
    const g = geo(view, s), d = s._drag, id = s._press;
    s._drag = null; s._press = null;
    if (s._pump || d?.kind === "tank") { s._pump = null; if (s.ballast !== s._from0) api.emit("param", { key: "ballast", value: s.ballast }, "param"); return; }
    if (id) {
      if (id.startsWith("load-")) { if (thingAt(s, g, p) === id) { pickLoad(s, id.slice(5)); api.sync(); api.emit("param", { key: "load", value: s.load }, "param"); } return; }
      const b = buttons(s, g).find(q => q.id === id);
      if (b && !b.off && inside(b, p, 8)) tap(s, api, b);
      return;
    }
    if (!d) return;
    if (d.kind === "body") return letGo(s, api);
    if (d.kind === "item") { if (!d.moved) pickItem(s, api, d.item); return; }
    if (d.kind === "hammer" || d.kind === "hull") { if (!d.moved) d.kind === "hammer" || s.spot === "yard" ? (strike(s, api), api.sync()) : note(s, s.sunk ? "Kéo tàu lên, hoặc bấm Kéo lên." : "Kéo thùng hàng lên tàu, hoặc kéo tàu lên bệ."); return; }
    if (d.kind === "bag") {
      const near = Math.abs(p.x - g.cx) < 1.7 * g.S && p.y < g.bed + 10 && p.y > g.surf - 0.6 * g.S;
      const n = s.bags + (d.from === "bag" ? (near || !d.moved ? 1 : 0) : near && d.moved ? 0 : -1); // tapping adds or unties one
      if (n !== s.bags) { setBags(s, n); api.sync(); api.emit("bags-tied", { bags: s.bags }, "action"); }
      return;
    }
    if (d.kind === "crate") {
      const near = Math.abs(p.x - g.cx) < (HULLS[s.hull].top / 2 + 0.3) * g.S && p.y < g.surf + 0.6 * g.S && p.y > g.top - 10;
      const n = s.crates + (d.from === "crate" ? (near || !d.moved ? 1 : 0) : near && d.moved ? 0 : -1);
      if (n !== s.crates && setCrates(s, n)) { api.sync(); api.emit("crates-loaded", { crates: s.crates }, "action"); }
    }
  },
  hover(p, s, api, view) {
    if (s._clock === undefined) return;
    const g = geo(view, s);
    const b = buttons(s, g).find(q => inside(q, p, 2));
    s._hover = b ? (b.off ? null : b.id) : thingAt(s, g, p);
    document.querySelector("canvas").style.cursor = !s._hover ? "" : b || s._hover.startsWith("load-") || s._hover === "hammer" ? "pointer" : "grab";
  },
};

// ================================================================ panel
const at = place => s => s.place === place;
const plain = text => text.replace("F_A", "lực đẩy"); // the page has no subscript there
const askPanel = (q, place) => ({
  type: "select", key: q, label: `Em đoán: ${QUESTIONS[q].ask}`, options: [{ value: "none", label: "(chưa đoán)" }, ...Object.entries(QUESTIONS[q].options).map(([value, text]) => ({ value, label: plain(text) }))],
  visible: s => s.place === place && (place === "bench" ? M.questionNow(s) === q && !s._next : true), onCommit: (s, api) => setGuess(s, api, q, s[q]),
});
const rehang = { onChange: rinse };

mount({
  slug: "luc-day-acsimet",
  version: "1.0.0",
  title: "Lực đẩy Ác-si-mét",
  hint: "Bến cảng của rái cá có 4 việc, chọn bằng 4 lá cờ. Việc 1: kéo vật treo trên cần cẩu xuống nước, xem lực kế và chiếc cốc hứng nước tràn.",
  initialState: M.initialState,
  sanitize: M.sanitize,
  transport: false,
  step: tick,
  controls: [
    { type: "select", key: "place", label: "Việc đang làm", options: PLACE_IDS.map(value => ({ value, label: PLACES[value].label })), onChange: s => go(s, s.place) },
    askPanel("guessDip", "bench"), askPanel("guessDeep", "bench"), askPanel("guessSame", "bench"), askPanel("guessLift", "chest"), askPanel("guessHull", "ship"), askPanel("guessHover", "sub"),
    { type: "button", label: "Câu tiếp theo", primary: true, visible: s => s.place === "bench" && !!s._next, action: s => { s._next = false; s._chip = null; } },

    { type: "select", key: "item", label: "Vật treo trên cần cẩu", options: ITEM_IDS.map(value => ({ value, label: value === "box" ? ITEMS[value].name : `${ITEMS[value].name} (P = ${N(ITEMS[value].V * ITEMS[value].D * 10, 1)})` })), visible: at("bench"), onChange: s => hook(s, s.item) },
    {
      type: "slider", key: "hang", label: "Đáy vật cách đáy bình", min: 0, max: HANG_MAX, step: 0.5, unit: "cm", digits: 1, visible: at("bench"),
      onChange: s => { wake(s); s._hand = true; s._next = false; s._mv.rest = false; s.z = s.hang; }, onCommit: (s, api) => letGo(s, api),
    },
    { type: "select", key: "liquid", label: "Chất lỏng trong bình", options: Object.keys(LIQUID_NAMES).map(value => ({ value, label: value === "custom" ? "Tự pha (chọn khối lượng riêng)" : `${LIQUID_NAMES[value].name} (D = ${fmt(M.LIQUIDS[value], 0)} kg/m³)` })), visible: at("bench"), ...rehang },
    { type: "slider", key: "customDensity", label: "Khối lượng riêng tự pha", ...M.DENSITY, unit: "kg/m³", digits: 0, visible: s => s.place === "bench" && s.liquid === "custom", ...rehang },
    { type: "slider", key: "boxMass", label: "Khối lượng thùng tự chế", ...M.BOX.mass, unit: "kg", digits: 1, visible: s => s.place === "bench" && s.item === "box", ...rehang },
    { type: "slider", key: "boxVolume", label: "Thể tích thùng tự chế", ...M.BOX.volume, unit: "dm³", digits: 1, visible: s => s.place === "bench" && s.item === "box", ...rehang },

    { type: "select", key: "water", label: "Nước ở bến", options: Object.keys(WATERS).map(value => ({ value, label: `${WATERS[value].name} (D = ${fmt(WATERS[value].D, 0)} kg/m³)` })), visible: s => s.place !== "bench", onChange: s => setWater(s, s.water) },

    { type: "select", key: "load", label: "Món đồ cần vớt", options: Object.keys(LOADS).map(value => ({ value, label: `${LOADS[value].name} (${fmt(LOADS[value].m, 0)} kg, ${fmt(LOADS[value].V, 1)} m³)` })), visible: at("chest"), onChange: s => pickLoad(s, s.load) },
    { type: "stepper", key: "bags", label: "Số túi khí 0,2 m³", min: 0, max: BAG_MAX, step: 1, visible: at("chest"), onChange: s => setBags(s, s.bags) },
    { type: "button", label: "Bơm khí vào túi", primary: true, visible: s => s.place === "chest" && !s.air, disabled: s => s.bags === 0, action: pump },
    { type: "button", label: "Xả khí", visible: s => s.place === "chest" && s.air, action: pump },

    { type: "button", label: "Đập một nhát búa", visible: at("ship"), disabled: s => s.spot !== "yard" || s.hull >= HULLS.length - 1, action: strike },
    { type: "button", label: "Thả xuống nước", primary: true, visible: s => s.place === "ship" && s.spot === "yard", action: (s, api) => moveShip(s, api) },
    { type: "button", label: "Kéo lên bệ", visible: s => s.place === "ship" && s.spot === "water", action: (s, api) => moveShip(s, api) },
    {
      type: "stepper", key: "crates", label: "Số thùng hàng 200 kg", min: 0, max: CRATE_MAX, step: 1, visible: at("ship"), disabled: s => s.spot !== "water" || s.sunk || !s.hull,
      onChange: s => { const n = s.crates; s.crates = s._had ?? 0; setCrates(s, n); },
    },
    { type: "button", label: "Nhổ neo chở đi", visible: at("ship"), disabled: s => s.spot !== "water" || s.sunk || !s.crates, action: sail },
    { type: "button", label: "Nung lại thành khối đặc", visible: at("ship"), disabled: s => s.spot !== "yard" || s.hull === 0, action: s => { wake(s); s.hull = 0; s._chip = null; s._blow = undefined; } },

    { type: "slider", key: "ballast", label: "Nước trong khoang tàu ngầm", ...BALLAST, unit: "kg", digits: 0, visible: at("sub"), onChange: s => setBallast(s, s.ballast) },

    { type: "heading", label: "Tùy chỉnh" },
    { type: "select", key: "paint", label: "Màu sơn tàu", options: Object.keys(PAINTS).map(value => ({ value, label: PAINTS[value].name })), visible: s => s.place === "ship" || s.place === "sub" },
    { type: "checkbox", key: "arrows", label: "Vẽ mũi tên lực" },
    { type: "custom", render: logTable },
  ],
  readouts: [
    { label: "Trọng lượng P", value: s => N({ bench: () => M.bench(s).P, chest: () => M.chest(s).P, ship: () => M.shipWeight(s), sub: () => M.subWeight(s) }[s.place](), 1) },
    { label: "Lực đẩy = d·V", value: s => (s.place === "bench" ? N(M.benchShown(s, !!s._hand).FA, 2) : N(forceNow(s).FA, 0)) },
    { label: "Thể tích bị chiếm chỗ V", value: s => (s.place === "bench" ? `${fmt(M.bench(s).V * 1e3, 2)} dm³` : `${fmt(forceNow(s).FA / M.specificWeight(s.water), 3)} m³`) },
    { label: "Trọng lượng riêng d của chất lỏng", value: s => `${fmt(s.place === "bench" ? M.liquidDensity(s) * 10 : M.specificWeight(s.water), 0)} N/m³` },
  ],
  pointer,
  draw(ctx, s, view) {
    wake(s);
    s._had = s.crates;
    const g = geo(view, s);
    if (s.place === "bench") { drawBench(ctx, s, g); drawBenchShelf(ctx, s, g); }
    else ({ chest: drawChest, ship: drawShip, sub: drawSub })[s.place](ctx, s, g);
    drawSign(ctx, s, g);
    drawButtons(ctx, s, g);
    if (s._party !== undefined) { // signal flags rain down
      const t = s._party, q = g.small ? 0.6 : 1;
      for (let i = 0; i < 44; i++) {
        ctx.save(); ctx.globalAlpha = clamp(3 - t, 0, 1); ctx.fillStyle = ["#e5533d", "#f7c948", "#2ea7a4", "#fff", "#7d6bd6"][i % 5];
        ctx.translate(rnd(i, 1) * g.w + Math.sin(t * 3 + i) * 12, g.top - 20 + (t * (0.32 + rnd(i, 2) * 0.35) - rnd(i, 3) * 0.2) * g.h); ctx.rotate(Math.sin(t * 4 + i) * 0.7);
        poly(ctx, 0, 0, 14 * q, 5 * q, 0, 10 * q); ctx.fill(); ctx.restore();
      }
    }
    ctx.fillStyle = "rgba(255,247,232,.96)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
    const note0 = FOOT[s.place][g.small ? 1 : 0]; let size = g.small ? 9.5 : 11.5; while (size > 7 && widthOf(ctx, note0, size, 500) > g.w - 8) size -= 0.25;
    txt(ctx, note0, g.w / 2, g.h - g.foot / 2, { size, weight: 500, color: "#4a5672", align: "center" });
  },
});

function forceNow(s) {
  if (s.place === "chest") return M.chest(s, s._chest?.z ?? M.chestRest(s), s._chest?.fill ?? (s.air ? 1 : 0));
  return s.place === "ship" ? M.ship(s) : M.sub(s);
}

/** The learner's own table of readings, newest first. */
function logTable(box, api) {
  box.innerHTML = "";
  const title = document.createElement("span");
  title.className = "row-head"; title.textContent = "Bảng đo của em (việc 1)";
  const table = document.createElement("table");
  table.style.cssText = "width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums";
  box.append(title, table);
  let shown;
  return () => {
    const s = api.state, rows = s.place === "bench" ? Object.values(s._log ?? {}).reverse().slice(0, 7) : [];
    box.hidden = s.place !== "bench";
    const key = JSON.stringify(rows);
    if (key === shown) return;
    shown = key;
    table.replaceChildren(...[["Vật", "Chất lỏng", "P", "Lực kế", "Lực đẩy"], ...rows.map(e => [e.name + (e.full ? "" : " (ngập một phần)"), e.liquid, N(e.P, e.digits), N(e.T, e.digits), N(e.FA, e.digits)])].map((cells, i) => {
      const tr = document.createElement("tr");
      for (const c of cells) { const td = document.createElement(i ? "td" : "th"); td.textContent = c; td.style.cssText = "text-align:left;padding:4px 3px;border-bottom:1px solid #dde4f0"; tr.append(td); }
      return tr;
    }));
  };
}
