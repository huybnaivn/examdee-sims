import { mount, clamp } from "../../kit/v1/kit.js";
import {
  COMPONENTS, NAMES, STORY, T, signalAt, handAway, runEnd, socketsOf, place, runArc, noteArc,
  SITES, SITE_INFO, TESTS, TEST_IDS, PATIENTS, patientOf, tested, cured, curedKey, curedCount, examine, accuse, pickPatient, works,
  CUES, CUE_IDS, RULER, SETS, stats, busy, startTrial, signal, tap, timeout, setCue, rulerDistance, rulerTime, MAX_RT,
  dogTrial, bellDrops, logKey, readLog, FOOD_DROPS, CARDS, sortCard,
  LONG, BARE_V, SHORT, longTime, shortTime, fibreWinner, GIRAFFE, MOUSE_LEN, SPEED, pullTime, inTime,
  JOBS, questionKey, questionOf, guessKey, guessOf, mustGuess, partDone, jobDone, jobsDone, guessLocked, goTo, nextStop, redo,
  verdict, compared, giraffeText, PACES, initialState, sanitize, vn, sec,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#1d1830", PAPER = "#fff4dc", RED = "#e63b2e", YEL = "#ffc833", SKY = "#6fcdea", MINT = "#a5e0c8";
const IN = "#0b8c9e", OUT = "#ef6414", COPY = "#8344cf"; // message from the skin, order to the muscle, copy for the brain
const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const near = (now, want, dt, rate) => now + (want - now) * (1 - Math.exp(-rate * dt));
const mix = (a, b, f) => a + (b - a) * f;
const ease = t => { const f = clamp(t, 0, 1); return f * f * (3 - 2 * f); };

// ---------- layout ----------
function geo(view, s) {
  const { w, h } = view;
  const sm = w < 560 || h < 470;
  const pad = sm ? 5 : 14, gap = sm ? 4 : 9, foot = sm ? 15 : 23, head = sm ? 26 : 58;
  const strip = sm ? 55 : 106, capH = sm ? 70 : 98;
  const g = { w, h, sm, pad, foot, head, f: sm ? 1 : 1.55 };
  g.cap = { x: pad, y: head + (sm ? 3 : 8), w: w - pad * 2, h: capH };
  g.strip = { x: pad, y: h - foot - strip, w: w - pad * 2, h: strip };
  const top = g.cap.y + capH + gap;
  g.main = { x: pad, y: top, w: w - pad * 2, h: g.strip.y - gap - top };
  return g;
}

// ---------- drawing primitives: a printed comic, thick ink lines and dots ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const disc = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); };
const poly = (ctx, ...p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); };
/** Fill the present path and draw its ink line. */
function ink(ctx, fill, width = 3, color = INK) {
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (width) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = ctx.lineCap = "round"; ctx.stroke(); }
}
function trace(ctx, pts) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); }
function stroke(ctx, color, width, ...p) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (p.length === 6) ctx.quadraticCurveTo(p[2], p[3], p[4], p[5]); else for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
}
/** A limb: one thick coloured line with an ink edge. */
function limb(ctx, pts, width, color, edge = 3) {
  for (const [c, q] of [[INK, width + edge * 2], [color, width]]) { trace(ctx, pts); ctx.strokeStyle = c; ctx.lineWidth = q; ctx.lineCap = ctx.lineJoin = "round"; ctx.stroke(); }
}
/** Halftone: rows of dots whose size follows size(u, v), u and v from 0 to 1. */
function halftone(ctx, x, y, w, h, color, step, size) {
  ctx.fillStyle = color; ctx.beginPath();
  let row = 0;
  for (let q = y; q < y + h + step; q += step * 0.5, row++) for (let p = x + (row % 2 ? step / 2 : 0); p < x + w + step; p += step) {
    const r = size((p - x) / w, (q - y) / h) * step * 0.36;
    if (r > 0.25) { ctx.moveTo(p + r, q); ctx.arc(p, q, r, 0, TAU); }
  }
  ctx.fill();
}
const shade = new Map();
/** A dot pattern to lay over a shape as its shadow side. */
function dotted(ctx, color, step = 5, r = 1.2) {
  const id = `${color}${step}${r}`;
  if (!shade.has(id)) {
    const c = document.createElement("canvas"); c.width = c.height = step * 4;
    const q = c.getContext("2d"); q.scale(4, 4); q.fillStyle = color;
    for (const [a, b] of [[0, 0], [step, 0], [0, step], [step, step], [step / 2, step / 2]]) { q.beginPath(); q.arc(a, b, r, 0, TAU); q.fill(); }
    const p = ctx.createPattern(c, "repeat"); p.setTransform?.(new DOMMatrix().scale(0.25)); shade.set(id, p);
  }
  return shade.get(id);
}
function txt(ctx, text, x, y, { size = 13, color = INK, align = "left", weight = 600, halo, slant } = {}) {
  ctx.font = `${slant ? "italic " : ""}${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(2.5, size * 0.28); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const widthOf = (ctx, text, size, weight = 600) => { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(text).width; };
const fitSize = (ctx, text, w, size, min, weight = 600) => { while (size > min && widthOf(ctx, text, size, weight) > w) size -= 0.5; return size; };
function wrap(ctx, text, w, size, weight) {
  const lines = [];
  let cur = "";
  const glued = text.replace(/(\d) (?=(m\/s|ms|m|s|cm|lần)([\s.,;:!?)”]|$))/g, "$1\u00a0").replace(/ ([:=+]) (?=\d)/g, "\u00a0$1\u00a0");
  for (const word of glued.split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && widthOf(ctx, next, size, weight) > w) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}
/** Text in a box, made smaller until it fits. Returns the height used. */
function block(ctx, text, x, y, w, h, { size, min = 8, lead = 1.24, weight = 600, color = INK, align = "left", middle = false }) {
  let lines = wrap(ctx, text, w, size, weight);
  while (size > min && (lines.length * size * lead > h + 1 || lines.some(l => widthOf(ctx, l, size, weight) > w + 0.5))) { size -= 0.5; lines = wrap(ctx, text, w, size, weight); }
  const used = lines.length * size * lead;
  const y0 = y + (middle ? Math.max(0, (h - used) / 2) : 0) + (size * lead) / 2;
  lines.forEach((l, i) => txt(ctx, l, align === "center" ? x + w / 2 : x, y0 + i * size * lead, { size, color, weight, align }));
  return used;
}
/** A small printed label. */
function tag(ctx, text, x, y, size, { fill = "#fff", color = INK, align = "center", edge = 1.5, weight = 700 } = {}) {
  const w = widthOf(ctx, text, size, weight) + size * 0.9, h = size * 1.5;
  const x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  rr(ctx, x0, y - h / 2, w, h, size * 0.3); ink(ctx, fill, edge);
  txt(ctx, text, x0 + w / 2, y + 0.5, { size, color, align: "center", weight });
  return w;
}
/** A comic burst with a shout in it. */
function burst(ctx, text, x, y, r, { fill = YEL, color = RED, rot = -0.1, grow = 1, size } = {}) {
  if (grow <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(grow, grow);
  const star = (k, dx, dy) => { ctx.beginPath(); for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, q = (i % 2 ? 0.74 : 1 + 0.16 * rnd(i, 3)) * k; ctx.lineTo(dx + Math.cos(a) * q * 1.35, dy + Math.sin(a) * q * 0.9); } ctx.closePath(); };
  star(r, r * 0.07, r * 0.1); ink(ctx, INK, 0);
  star(r, 0, 0); ink(ctx, fill, Math.max(1.5, r * 0.055));
  const q = size ?? fitSize(ctx, text, r * 1.75, r * 0.72, 6, 900);
  txt(ctx, text, 0, 0, { size: q, color, align: "center", weight: 900, slant: true, halo: "#fff" });
  ctx.restore();
}
/** A speech bubble; the tail points at (tx, ty). */
function bubble(ctx, text, x, y, w, tx, ty, { size, fill = "#fff", min = 8, weight = 700 }) {
  const lines = wrap(ctx, text, w - size * 1.3, size, weight);
  const bw = Math.min(w, Math.max(...lines.map(l => widthOf(ctx, l, size, weight))) + size * 1.4), bh = lines.length * size * 1.22 + size * 0.9;
  const cx = x + bw / 2, below = ty > y + bh;
  const side = !below && ty > y - 2 ? Math.sign(tx - cx) : 0;
  const shape = () => {
    rr(ctx, x, y, bw, bh, Math.min(bh / 2, size * 1.1));
  };
  const tail = () => {
    ctx.beginPath();
    if (side) { const ex = side < 0 ? x + 2 : x + bw - 2, m = y + bh / 2; ctx.moveTo(ex, m - size * 0.5); ctx.lineTo(tx, ty); ctx.lineTo(ex, m + size * 0.5); }
    else { const by = below ? y + bh - 2 : y + 2, m = clamp(tx, x + size * 1.3, x + bw - size * 1.3); ctx.moveTo(m - size * 0.6, by); ctx.lineTo(tx, ty); ctx.lineTo(m + size * 0.6, by); }
  };
  shape(); ink(ctx, fill, 2.4); tail(); ink(ctx, fill, 2.4); shape(); ink(ctx, fill, 0);
  tail(); ctx.closePath(); ink(ctx, fill, 0);
  lines.forEach((l, i) => txt(ctx, l, x + bw / 2, y + size * 0.45 + (i + 0.5) * size * 1.22, { size, align: "center", weight }));
  return { w: bw, h: bh };
}
const pinned = (ctx, x, y, k, f) => { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); f(ctx); ctx.restore(); };

// Heavy pictures that do not move are painted once per size.
const still = new Map();
function picture(ctx, key, x, y, w, h, paint) {
  if (w < 1 || h < 1) return;
  const dpr = ctx.getTransform().a || 1;
  const id = `${Math.round(w)}x${Math.round(h)}@${dpr}`;
  let p = still.get(key);
  if (p?.id !== id) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    const q = c.getContext("2d");
    q.scale(dpr, dpr); paint(q, w, h);
    p = { id, c }; still.set(key, p);
  }
  ctx.drawImage(p.c, x, y, w, h);
}
/** Run f inside a comic panel: clipped, then framed in ink. */
function panel(ctx, b, f) {
  ctx.fillStyle = INK; ctx.fillRect(b.x + 3, b.y + 4, b.w, b.h);
  ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip(); f(); ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = "miter"; ctx.strokeRect(b.x, b.y, b.w, b.h);
}

// ---------- the messenger: a spark with a cape ----------
const RUNNERS = { tin: { cape: IN, word: "tin báo nóng" }, lenh: { cape: OUT, word: "lệnh co cơ" }, ban: { cape: COPY, word: "bản tin gửi não" } };
function runner(ctx, kind, x, y, r, { dir = 1, clock = 0, still: resting = false, word = "", size = 11, up = false } = {}) {
  const c = RUNNERS[kind], swing = resting || calm ? 0.35 : Math.sin(clock * 16);
  ctx.save(); ctx.translate(x, y + (resting || calm ? 0 : -Math.abs(Math.cos(clock * 16)) * r * 0.2)); ctx.scale(dir, 1);
  const lw = Math.max(1.2, r * 0.16);
  ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.7); ctx.quadraticCurveTo(-r * 1.5, -r * (0.7 + swing * 0.2), -r * 2.1, r * (0.35 + swing * 0.3)); ctx.quadraticCurveTo(-r * 1.2, r * 0.3, -r * 0.5, r * 0.5); ctx.closePath(); ink(ctx, c.cape, lw);
  stroke(ctx, INK, r * 0.28, -r * 0.2, r * 0.8, -r * 0.2 - swing * r * 0.6, r * 1.6); stroke(ctx, INK, r * 0.28, r * 0.2, r * 0.8, r * 0.2 + swing * r * 0.6, r * 1.6);
  ctx.beginPath(); // the spark itself
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU - 0.2, q = r * (i % 2 ? 0.86 : 1.18); ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  ctx.closePath(); ink(ctx, "#ffe14d", lw);
  stroke(ctx, INK, r * 0.26, r * 0.7, r * 0.1, r * (1.25 + swing * 0.1), up ? -r * 0.6 : r * 0.1);
  disc(ctx, r * 0.1, -r * 0.15, r * 0.24, r * 0.3); ink(ctx, "#fff", lw * 0.6); disc(ctx, r * 0.62, -r * 0.15, r * 0.24, r * 0.3); ink(ctx, "#fff", lw * 0.6);
  disc(ctx, r * 0.18, -r * 0.12, r * 0.11); ink(ctx, INK, 0); disc(ctx, r * 0.7, -r * 0.12, r * 0.11); ink(ctx, INK, 0);
  stroke(ctx, INK, lw * 0.8, r * 0.15, r * 0.35, r * 0.4, r * 0.55, r * 0.62, r * 0.32);
  ctx.restore();
  if (word) tag(ctx, word, x + (up ? r * 1.2 : 0), y - r * 2.1, size, { fill: c.cape, color: "#fff", edge: 1.2 });
}
/** Point at fraction f of a polyline, with its direction. */
function along(pts, f) {
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(d); total += d; }
  let left = clamp(f, 0, 1) * total;
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] || i === seg.length - 1) { const q = seg[i] ? Math.min(1, left / seg[i]) : 0, a = pts[i], b = pts[i + 1]; return { x: mix(a.x, b.x, q), y: mix(a.y, b.y, q), dx: b.x - a.x, dy: b.y - a.y }; }
    left -= seg[i];
  }
}
const lengthOf = pts => pts.reduce((a, p, i) => (i ? a + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);
/** Smooth a polyline through its points. */
function curve(pts, n = 8) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let j = 0; j < n; j++) {
      const t = j / n, q = k => 0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * t + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t ** 3);
      out.push({ x: q("x"), y: q("y") });
    }
  }
  out.push(pts.at(-1));
  return out;
}
/** A nerve: ink edge, colour, and small chevrons that show which way it carries. */
function nerve(ctx, pts, color, width, { step = 26, off = 0 } = {}) {
  limb(ctx, pts, width, color, Math.max(1, width * 0.28));
  const total = lengthOf(pts), a = width * 0.62;
  ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(1, width * 0.3); ctx.lineCap = ctx.lineJoin = "round"; ctx.beginPath();
  for (let d = step * 0.5 + (off % step); d < total - 2; d += step) {
    const p = along(pts, d / total), q = Math.hypot(p.dx, p.dy) || 1, ux = p.dx / q, uy = p.dy / q;
    ctx.moveTo(p.x - ux * a - uy * a * 0.6, p.y - uy * a + ux * a * 0.6); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x - ux * a + uy * a * 0.6, p.y - uy * a - ux * a * 0.6);
  }
  ctx.stroke();
}

// ---------- people, side view, facing right; units: head radius 60, origin at the middle of the head ----------
const LOOKS = {
  na: { skin: "#ffd9b5", hair: "#3a2430", hat: true, shirt: "#ffffff", dots: "rgba(80,120,190,.35)", scarf: RED },
  1: { skin: "#f0bd8e", hair: "#2c2a35", style: "short", shirt: "#5fb8e0", dots: "rgba(20,60,120,.35)" },
  2: { skin: "#ffd9b5", hair: "#7a3b1e", style: "long", shirt: "#f28aa0", dots: "rgba(150,20,60,.3)" },
  3: { skin: "#f7cda3", hair: "#d98a2b", style: "short", shirt: "#8ccf6a", dots: "rgba(20,90,40,.35)" },
  4: { skin: "#f3cba6", hair: "#d9d6de", style: "bun", shirt: "#b28be0", dots: "rgba(70,20,130,.3)" },
};
function brain(ctx, x, y, k, lit = 0) {
  pinned(ctx, x, y, k, q => {
    q.beginPath(); q.moveTo(-32, 6); q.bezierCurveTo(-42, -14, -24, -30, -8, -26); q.bezierCurveTo(6, -36, 28, -26, 31, -10); q.bezierCurveTo(40, 2, 30, 14, 18, 12); q.bezierCurveTo(8, 20, -4, 18, -8, 13); q.bezierCurveTo(-16, 22, -32, 18, -32, 6); q.closePath();
    ink(q, lit ? "#ff9db4" : "#ffb9c6", 2.6);
    q.beginPath(); q.moveTo(-24, -6); q.bezierCurveTo(-16, -16, -12, -4, -4, -12); q.moveTo(-2, -22); q.bezierCurveTo(2, -10, 14, -18, 12, -6); q.moveTo(-20, 8); q.bezierCurveTo(-12, 2, -6, 8, 0, 2); q.moveTo(10, 4); q.bezierCurveTo(16, -2, 22, 4, 28, -4); q.moveTo(16, -20); q.bezierCurveTo(20, -14, 26, -16, 26, -10);
    ink(q, null, 2, "#a83e5b");
  });
}
/** mood: calm, wait, ouch, happy, puzzled. */
function head(ctx, look, mood, { lit = 0, gaze = 0.4, blink = false } = {}) {
  const L = look;
  if (L.hat) { ctx.beginPath(); ctx.moveTo(-40, -6); ctx.bezierCurveTo(-92, -10, -96, 44, -74, 62); ctx.bezierCurveTo(-60, 56, -54, 44, -44, 32); ctx.closePath(); ink(ctx, L.hair, 3); }
  if (L.style === "long") { ctx.beginPath(); ctx.moveTo(-20, -56); ctx.bezierCurveTo(-82, -50, -78, 40, -70, 78); ctx.bezierCurveTo(-40, 88, -26, 70, -20, 40); ctx.closePath(); ink(ctx, L.hair, 3); }
  if (L.style === "bun") { disc(ctx, -48, -50, 21); ink(ctx, L.hair, 3); }
  ctx.beginPath(); ctx.moveTo(-14, -57); ctx.bezierCurveTo(24, -64, 54, -38, 56, -8); ctx.bezierCurveTo(66, 0, 68, 12, 57, 14); ctx.bezierCurveTo(56, 40, 38, 57, 8, 57); ctx.bezierCurveTo(-34, 58, -58, 34, -58, -2); ctx.bezierCurveTo(-58, -34, -40, -54, -14, -57); ctx.closePath();
  ink(ctx, L.skin, 3);
  if (!L.hat) { // hair cap
    ctx.beginPath(); ctx.moveTo(48, -34); ctx.bezierCurveTo(34, -30, 18, -34, 8, -42); ctx.bezierCurveTo(6, -26, -4, -18, -14, -16); ctx.bezierCurveTo(-14, 0, -20, 14, -34, 24); ctx.bezierCurveTo(-46, 28, -58, 22, -60, 4); ctx.bezierCurveTo(-66, -40, -36, -68, 0, -67); ctx.bezierCurveTo(28, -68, 48, -52, 48, -34); ctx.closePath(); ink(ctx, L.hair, 3);
  }
  // the see-through part: brain
  disc(ctx, -16, -14, 41, 32); ink(ctx, "#dff5ff", 2.4);
  brain(ctx, -16, -12, 1, lit);
  if (lit > 0) for (let i = 0; i < 5; i++) { const a = -2.7 + i * 0.52; stroke(ctx, COPY, 3.4, -16 + Math.cos(a) * 48, -12 + Math.sin(a) * 39, -16 + Math.cos(a) * (56 + lit * 8), -12 + Math.sin(a) * (46 + lit * 8)); }
  if (L.hat) {
    ctx.beginPath(); ctx.moveTo(-50, -44); ctx.bezierCurveTo(-84, -62, -76, -106, -40, -102); ctx.bezierCurveTo(-30, -128, 20, -130, 28, -104); ctx.bezierCurveTo(62, -108, 74, -70, 46, -52); ctx.closePath(); ink(ctx, "#fff", 3);
    ctx.fillStyle = dotted(ctx, "rgba(90,130,200,.45)"); ctx.beginPath(); ctx.moveTo(-50, -44); ctx.bezierCurveTo(-84, -62, -76, -106, -40, -102); ctx.bezierCurveTo(-52, -84, -40, -62, -30, -50); ctx.closePath(); ctx.fill();
    stroke(ctx, INK, 2.2, -30, -92, -28, -74, -20, -62); stroke(ctx, INK, 2.2, 18, -94, 18, -78, 14, -64);
    ctx.beginPath(); ctx.moveTo(-54, -40); ctx.quadraticCurveTo(0, -66, 50, -44); ctx.lineTo(50, -30); ctx.quadraticCurveTo(0, -52, -56, -25); ctx.closePath(); ink(ctx, "#fff", 3);
  }
  // face
  disc(ctx, 14, 24, 10, 7); ctx.fillStyle = dotted(ctx, "rgba(230,59,46,.6)", 4, 1); ctx.fill();
  const big = mood === "ouch" ? 1.25 : 1;
  for (const [x, r] of [[24, 9], [47, 7.5]]) {
    if (blink || mood === "happy") { stroke(ctx, INK, 3, x - r, 2, x, mood === "happy" ? -8 : 6, x + r, 2); continue; }
    disc(ctx, x, 0, r * big, 12 * big); ink(ctx, "#fff", 2.4);
    disc(ctx, x + gaze * 4, 1 + (mood === "ouch" ? 0 : 2), mood === "ouch" ? 2.6 : 4.4); ink(ctx, INK, 0);
  }
  if (mood === "ouch") { stroke(ctx, INK, 3.2, 14, -20, 28, -16); stroke(ctx, INK, 3.2, 44, -16, 56, -21); } else if (mood === "puzzled") { stroke(ctx, INK, 3, 14, -16, 32, -18); stroke(ctx, INK, 3, 42, -20, 56, -14); }
  if (mood === "ouch") { ctx.beginPath(); ctx.moveTo(18, 30); ctx.bezierCurveTo(26, 22, 48, 22, 52, 30); ctx.bezierCurveTo(54, 50, 24, 52, 18, 30); ctx.closePath(); ink(ctx, "#8c1f2e", 2.8); disc(ctx, 36, 41, 9, 4.5); ink(ctx, "#ff8b98", 0); }
  else if (mood === "puzzled") stroke(ctx, INK, 3, 26, 36, 36, 30, 46, 36);
  else if (mood === "happy") { ctx.beginPath(); ctx.moveTo(20, 26); ctx.quadraticCurveTo(36, 52, 52, 26); ctx.closePath(); ink(ctx, "#8c1f2e", 2.8); }
  else stroke(ctx, INK, 3, 24, 32, 36, 41, 49, 30);
}
/** The backbone and the spinal cord inside a see-through strip. pts runs from the brain down. */
function spine(ctx, pts, { width = 13, down = false } = {}) {
  limb(ctx, pts, 34, "#dff5ff", 2.4);
  const total = lengthOf(pts);
  for (let d = 34; d < total - 4; d += 23) { const p = along(pts, d / total), a = Math.atan2(p.dy, p.dx); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a); rr(ctx, -8, -14, 16, 28, 5); ink(ctx, "#fffbe9", 1.6, "#8b87a0"); ctx.restore(); }
  limb(ctx, pts, width, down ? "#ffe7a6" : "#ffd95e", 2);
}
/** Elbow of a two-part arm from a to b, bending downwards. */
function elbow(a, b, l1, l2, sign = 1) {
  const d = clamp(Math.hypot(b.x - a.x, b.y - a.y), Math.abs(l1 - l2) + 1, l1 + l2 - 0.5), base = Math.atan2(b.y - a.y, b.x - a.x);
  const q = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)) * sign;
  return { x: a.x + Math.cos(base + q) * l1, y: a.y + Math.sin(base + q) * l1 };
}
const shift = (pts, d) => pts.map((p, i) => {
  const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], q = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: p.x - ((b.y - a.y) / q) * d, y: p.y + ((b.x - a.x) / q) * d };
});

// ---------- job 1: the hot pot ----------
const ARM = { up: 112, low: 116, hand: 26 };
function kitchenGeo(g) {
  const k = g.main.h / 400, W = g.main.w / k, nx = g.sm ? 150 : 196;
  const S = { x: nx + 14, y: 250 };
  return { k, W, nx, S, handle: { x: nx + 252, y: 262 }, rest: { x: nx + 176, y: 206 }, counter: 334, hy: 138 };
}
const toUnits = (g, q, p) => ({ x: (p.x - g.main.x) / q.k, y: (p.y - g.main.y) / q.k });
/** Where the fingertip is: in the learner's hand, on the pot, or pulled away. */
function fingertip(s, q) {
  if (s._drag?.kind === "hand") {
    const d = Math.hypot(s._drag.ux - q.S.x, s._drag.uy - q.S.y), m = ARM.up + ARM.low + ARM.hand - 2, f = Math.min(1, m / d), a = Math.max(d, 60) / d;
    return { x: q.S.x + (s._drag.ux - q.S.x) * f * Math.max(1, a), y: q.S.y + (s._drag.uy - q.S.y) * f * Math.max(1, a) };
  }
  const run = s._run?.road ? s._run : null;
  if (run) { const f = handAway(run.road, run.t); return { x: mix(q.handle.x, q.rest.x, f), y: mix(q.handle.y, q.rest.y, f) }; }
  return s._tip ?? q.rest;
}
const PACE_NAME = { 1: "đúng tốc độ thật", 0.1: "quay chậm 10 lần", 0.04: "quay chậm 25 lần", 0.02: "quay chậm 50 lần" };

function paintKitchen(q, w, h, g) {
  const k = g.main.h / 400, W = w / k;
  q.scale(k, k);
  q.fillStyle = "#ffd452"; q.fillRect(0, 0, W, 400);
  halftone(q, 0, 0, W, 260, "rgba(240,120,30,.55)", 13, (u, v) => clamp(1.05 - v * 1.25 - u * 0.25, 0, 1));
  for (let x = 0; x < W; x += 34) for (let y = 0; y < 3; y++) { q.beginPath(); q.rect(x + (y % 2) * 17 - 17, 232 + y * 34, 34, 34); ink(q, (Math.round(x / 34) + y) % 2 ? "#c9f0de" : "#a5e0c8", 1.6, "rgba(29,24,48,.55)"); }
  stroke(q, INK, 3, 0, 232, W, 232);
  // rail with pans and a towel
  const x0 = W * (g.sm ? 0.42 : 0.4);
  stroke(q, INK, 7, x0, 26, W - 12, 26); stroke(q, "#d8dbe6", 3, x0, 26, W - 12, 26);
  if (!g.sm) {
    for (const [x, r, c] of [[x0 + 50, 22, "#e88b4c"], [x0 + 112, 17, "#d8dbe6"]]) { stroke(q, INK, 6, x, 28, x, 62); disc(q, x, 62 + r, r); ink(q, c, 3); disc(q, x, 62 + r, r * 0.62); ink(q, null, 1.6); }
    q.beginPath(); q.moveTo(x0 + 150, 26); q.lineTo(x0 + 150, 92); q.quadraticCurveTo(x0 + 168, 100, x0 + 186, 92); q.lineTo(x0 + 186, 26); q.closePath(); ink(q, "#fff", 3);
    stroke(q, RED, 5, x0 + 153, 78, x0 + 183, 78); stroke(q, RED, 2.5, x0 + 153, 68, x0 + 183, 68);
  }
}
/** The stove, the pot and its handle. */
function drawPot(ctx, q, clock) {
  const px = q.handle.x + 30, w = 150, top = 238, base = q.counter - 14;
  for (let i = 0; i < 3; i++) { // steam
    const x = px + 34 + i * 40, y = 206 - ((clock * (calm ? 0 : 22) + i * 17) % 46);
    ctx.globalAlpha = 0.85 - (206 - y) / 62; ctx.beginPath(); ctx.moveTo(x, y + 26); ctx.bezierCurveTo(x - 14, y + 14, x + 14, y + 6, x, y - 10); ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.lineCap = "round"; ctx.stroke(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.stroke(); ctx.globalAlpha = 1;
  }
  for (let i = 0; i < 6; i++) { const x = px + 20 + i * 22, f = 9 + (calm ? 3 : 4 * Math.abs(Math.sin(clock * 7 + i))); ctx.beginPath(); ctx.moveTo(x - 9, base + 6); ctx.quadraticCurveTo(x - 9, base - 2, x, base - f - 3); ctx.quadraticCurveTo(x + 9, base - 2, x + 9, base + 6); ctx.closePath(); ink(ctx, i % 2 ? "#ff9a2e" : "#ffd23d", 1.8); }
  rr(ctx, px - 6, base + 3, w + 12, 11, 4); ink(ctx, "#4b465e", 3);
  // handles: the left one waits for the hand
  const h = q.handle;
  ctx.beginPath(); ctx.moveTo(px + 4, h.y - 10); ctx.bezierCurveTo(h.x + 2, h.y - 20, h.x - 6, h.y - 6, h.x - 2, h.y + 2); ctx.bezierCurveTo(h.x + 2, h.y + 16, px - 10, h.y + 14, px + 4, h.y + 12); ctx.strokeStyle = INK; ctx.lineWidth = 15; ctx.lineJoin = "round"; ctx.stroke(); ctx.strokeStyle = "#ff7a4a"; ctx.lineWidth = 9; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px + w - 4, h.y - 10); ctx.bezierCurveTo(px + w + 34, h.y - 22, px + w + 34, h.y + 24, px + w - 4, h.y + 12); ctx.strokeStyle = INK; ctx.lineWidth = 15; ctx.stroke(); ctx.strokeStyle = "#ff7a4a"; ctx.lineWidth = 9; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px + w, top); ctx.lineTo(px + w - 6, base - 6); ctx.quadraticCurveTo(px + w - 8, base + 2, px + w - 20, base + 2); ctx.lineTo(px + 20, base + 2); ctx.quadraticCurveTo(px + 8, base + 2, px + 6, base - 6); ctx.closePath(); ink(ctx, "#e8492f", 3.2);
  ctx.save(); ctx.clip(); ctx.fillStyle = dotted(ctx, "rgba(110,10,20,.55)", 6, 1.7); ctx.fillRect(px + w * 0.6, top, w * 0.4, 90); ctx.fillStyle = "rgba(255,255,255,.75)"; rr(ctx, px + 14, top + 14, 9, 44, 5); ctx.fill(); ctx.restore();
  rr(ctx, px - 7, top - 9, w + 14, 14, 6); ink(ctx, "#ff6a48", 3.2);
}
/** The arm with what runs inside it. Returns the lines the messengers follow, in units. */
function drawArm(ctx, S, tip, entry, { bend = 1, flash = 0, sleeve = "#fff", cuff = RED, skin = LOOKS.na.skin } = {}) {
  const a = Math.atan2(tip.y - S.y, tip.x - S.x), pre = { x: tip.x - Math.cos(a) * ARM.hand, y: tip.y - Math.sin(a) * ARM.hand };
  const E = elbow(S, pre, ARM.up, ARM.low, bend), d = Math.hypot(pre.x - S.x, pre.y - S.y), m = Math.min(1, (ARM.up + ARM.low) / d);
  const W = { x: S.x + (pre.x - S.x) * m, y: S.y + (pre.y - S.y) * m };
  const low = Math.atan2(W.y - E.y, W.x - E.x), ux = Math.cos(low), uy = Math.sin(low);
  limb(ctx, [S, E, { x: W.x - ux * 12, y: W.y - uy * 12 }], 42, sleeve, 3);
  ctx.save(); ctx.translate(W.x - ux * 12, W.y - uy * 12); ctx.rotate(low); rr(ctx, -6, -24, 14, 48, 5); ink(ctx, cuff, 3); ctx.restore();
  // hand
  ctx.save(); ctx.translate(W.x, W.y); ctx.rotate(Math.atan2(tip.y - W.y, tip.x - W.x));
  for (const [y, l] of [[9, 17], [2, 22]]) limb(ctx, [{ x: 8, y }, { x: l, y: y + 1 }], 8, skin, 2.4);
  disc(ctx, 5, 0, 15, 14); ink(ctx, skin, 3); limb(ctx, [{ x: 6, y: -7 }, { x: Math.hypot(tip.x - W.x, tip.y - W.y) - 3, y: -1 }], 8.5, skin, 2.4);
  disc(ctx, 6, 0, 11, 10); ink(ctx, skin, 0); limb(ctx, [{ x: 0, y: -10 }, { x: 8, y: -19 }], 7, skin, 2.4);
  ctx.restore();
  // see-through strip with muscle and nerves
  const inner = { x: W.x - ux * 16, y: W.y - uy * 16 };
  limb(ctx, [S, E, inner], 27, "#dff5ff", 1.6);
  const M = { x: E.x + ux * 46, y: E.y + uy * 46 };
  ctx.save(); ctx.translate(E.x + ux * 48, E.y + uy * 48); ctx.rotate(low); disc(ctx, 0, 5.5, 36 - flash * 5, 7.5 + flash * 3.5); ink(ctx, "#f0596a", 2.2); stroke(ctx, "#b22a3f", 1.6, -24, 5, 0, 3, 24, 5); stroke(ctx, "#b22a3f", 1.6, -20, 9, 0, 9, 20, 9); ctx.restore();
  const mid = [entry, { x: (entry.x + S.x) / 2, y: (entry.y + S.y) / 2 - 2 }, S, E, W, tip];
  const lineIn = curve(shift(mid, -7), 6).reverse(), lineOut = curve(shift([...mid.slice(0, 4), M], 5), 6);
  nerve(ctx, lineIn, IN, 5, { step: 22 }); nerve(ctx, lineOut, OUT, 5, { step: 22 });
  disc(ctx, tip.x - ux * 3, tip.y - uy * 3, 5); ink(ctx, "#7fe3f0", 2.2);
  return { lineIn, lineOut, M, W, E };
}

function kitchenScene(ctx, s, g) {
  const q = kitchenGeo(g), b = g.main;
  picture(ctx, "kitchen", b.x, b.y, b.w, b.h, (c, w, h) => paintKitchen(c, w, h, g));
  ctx.save(); ctx.translate(b.x, b.y); ctx.scale(q.k, q.k);
  const run = s._run?.road ? s._run : null, asked = s.part === 2;
  const t = run ? run.t : 0, hurtAt = T.hurt;
  const nx = q.nx, hy = q.hy, entry = { x: nx - 38, y: 240 };
  const tip = fingertip(s, q);
  s._tipNow = tip;
  // body
  ctx.beginPath(); ctx.moveTo(nx - 22, hy + 44); ctx.bezierCurveTo(nx - 60, hy + 66, nx - 72, 230, nx - 76, 410); ctx.lineTo(nx + 62, 410); ctx.bezierCurveTo(nx + 64, 300, nx + 58, 216, nx + 28, hy + 50); ctx.closePath(); ink(ctx, "#fff", 3.2);
  ctx.save(); ctx.clip(); ctx.fillStyle = dotted(ctx, LOOKS.na.dots, 7, 1.7); ctx.fillRect(nx + 34, 180, 40, 230); ctx.restore();
  for (const y of [290, 330, 370]) { disc(ctx, nx + 40, y, 5); ink(ctx, INK, 0); }
  const cord = curve([{ x: nx - 20, y: hy + 4 }, { x: nx - 24, y: hy + 58 }, entry, { x: nx - 44, y: 312 }, { x: nx - 46, y: 420 }], 8);
  const hurting = run && t >= hurtAt, away = run && handAway(run.road, t) > 0;
  spine(ctx, cord);
  ctx.beginPath(); ctx.moveTo(nx - 6, hy + 50); ctx.quadraticCurveTo(nx + 16, hy + 66, nx + 34, hy + 46); ctx.lineTo(nx + 30, hy + 66); ctx.lineTo(nx + 40, hy + 92); ctx.lineTo(nx + 16, hy + 80); ctx.lineTo(nx - 2, hy + 90); ctx.closePath(); ink(ctx, RED, 3);
  ctx.save(); ctx.translate(nx, hy + (hurting && !calm ? Math.sin(s._clock * 40) * 1.6 * clamp(1 - (t - hurtAt) / 0.05, 0, 1) : 0));
  const thinking = run && t > T.cord && signalAt(STORY[asked ? "asked" : "hurt"], 0, t).index === 2;
  head(ctx, LOOKS.na, hurting ? "ouch" : away ? "puzzled" : "calm", { lit: hurting || thinking ? 0.5 + 0.5 * Math.sin(s._clock * 9) : 0, gaze: 0.9, blink: s._clock % 4.3 < 0.12 });
  ctx.restore();
  rr(ctx, nx + 70, q.counter, q.W, 100, 2); ink(ctx, "#c9854a", 3.2);
  rr(ctx, nx + 62, q.counter - 8, q.W, 13, 3); ink(ctx, "#f3cf9b", 3.2);
  drawPot(ctx, q, s._clock);
  const flash = run ? clamp((t - (asked ? T.asked : T.pull)) / 0.02, 0, 1) : 0;
  const arm = drawArm(ctx, q.S, tip, entry, { flash });
  // the short cut through the spinal cord
  if (asked) { ctx.save(); ctx.translate(nx - 4, 236); ctx.rotate(0.25); rr(ctx, -21, -7, 42, 14, 3); ink(ctx, "#fff", 2.6); ctx.beginPath(); ctx.rect(-19.5, -5.5, 39, 11); ctx.save(); ctx.clip(); for (let i = -3; i < 4; i++) { poly(ctx, i * 14, -6, i * 14 + 7, -6, i * 14 + 1, 6, i * 14 - 6, 6); ink(ctx, RED, 0); } ctx.restore(); ctx.restore(); }
  // messengers
  const f = g.sm ? 1.5 : 1, r = g.sm ? 17 : 14, word = 13 * f;
  const up = [entry, { x: nx - 24, y: hy + 58 }, { x: nx - 20, y: hy + 4 }], brainAt = { x: nx - 14, y: hy - 14 };
  const put = (kind, road, stages) => {
    const p = signalAt(stages, 0, t), id = stages[p.index].id, u = p.frac;
    if (id === "aff") { const a = along(arm.lineIn, u); runner(ctx, "tin", a.x, a.y - 14, r, { dir: Math.sign(a.dx) || -1, clock: s._clock, word: road ? RUNNERS.tin.word : "", size: word }); }
    if (id === "up") { const a = along(up, u); runner(ctx, "ban", a.x, a.y, r, { dir: 1, up: true, clock: s._clock, word: asked ? "đi hỏi não" : RUNNERS.ban.word, size: word }); }
    if (id === "brain") { const j = Math.floor(clamp(u, 0, 0.999) * 3) + 1; if (!p.done) tag(ctx, `não đang nhận tin${".".repeat(j)}`, brainAt.x + 44, hy - 52, word, { fill: COPY, color: "#fff" }); }
    if (id === "down") { const a = along([...up].reverse(), u); runner(ctx, "lenh", a.x, a.y, r, { dir: 1, clock: s._clock, word: RUNNERS.lenh.word, size: word }); }
    if (id === "cord") disc(ctx, entry.x, entry.y, 13), ink(ctx, "#fff", 2.4, OUT);
    if (id === "eff" && !p.done) { const a = along(arm.lineOut, u); runner(ctx, "lenh", a.x, a.y + 4, r, { dir: 1, clock: s._clock, word: RUNNERS.lenh.word, size: word }); }
  };
  if (run) { if (asked) put("tin", true, STORY.asked); else { put("ban", false, STORY.hurt.map((x, i) => (i ? x : { ...x, id: "skip" }))); put("tin", true, STORY.reflex); } }
  // names of the parts, only when nothing runs
  const small = 12.5 * f;
  if (!run && !s._drag) {
    tag(ctx, "não", nx - 74, hy - 36, small, { fill: PAPER }); tag(ctx, "tủy sống", nx - (g.sm ? 88 : 104), 300, small, { fill: PAPER }); stroke(ctx, INK, 1.8, nx - (g.sm ? 52 : 66), 300, nx - 52, 296);
    tag(ctx, "cơ", arm.M.x - 2, arm.M.y + 38, small, { fill: PAPER });
  }
  // invitation: the finger should go to the handle
  if (!run && !mustGuess(s) && !s._drag) {
    const a = tip, z = q.handle, u = calm ? 0.5 : (s._clock * 0.6) % 1;
    ctx.setLineDash([7, 8]); stroke(ctx, INK, 3, a.x + 12, a.y + 8, z.x + 6, a.y + 8, z.x, z.y - 16); ctx.setLineDash([]);
    poly(ctx, z.x, z.y - 10, z.x - 9, z.y - 24, z.x + 9, z.y - 24); ink(ctx, RED, 2.4);
    disc(ctx, a.x, a.y, 15 + u * 12); ctx.globalAlpha = 1 - u; ink(ctx, null, 3, RED); ctx.globalAlpha = 1;
  }
  if (away) { const u = handAway(run.road, t); burst(ctx, "VÚT!", mix(q.handle.x, q.rest.x, 0.5) + 14, 190 - u * 20, 34 * (g.sm ? 1.25 : 1), { grow: ease(u * 1.6), fill: SKY }); }
  if (hurting) bubble(ctx, "Ối, nóng quá!", nx + 86, 18, 260, nx + 60, hy + 26, { size: 19 * (g.sm ? 1.2 : 1), weight: 900 });
  timeBar(ctx, s, g, q, run);
  ctx.restore();
  stopwatch(ctx, s, g, run ? t : null);
}
/** The counter front is a ruler of time. */
function timeBar(ctx, s, g, q, run) {
  const x0 = q.nx + 98, x1 = q.W - 30, y = q.counter + (g.sm ? 24 : 31), X = t => x0 + ((x1 - x0) * Math.min(t, 0.35)) / 0.35, f = g.sm ? 1.7 : 1.1;
  stroke(ctx, INK, 5, x0, y, x1, y); 
  for (let i = 0; i <= 7; i++) stroke(ctx, INK, i % 2 ? 2 : 3, X(i * 0.05), y, X(i * 0.05), y + (i % 2 ? 6 : 10));
  for (const i of [0, 1, 2, 3]) txt(ctx, i ? `0,${i}` : "0", X(i / 10), y + (g.sm ? 24 : 21), { size: 11.5 * f, align: "center", weight: 800, color: "#fff7e6", halo: INK });
  txt(ctx, "s", X(0.3) + (g.sm ? 22 : 18), y + (g.sm ? 24 : 21), { size: 11.5 * f, align: "center", weight: 800, color: "#fff7e6", halo: INK });
  if (run) { disc(ctx, X(run.t), y, 8); ink(ctx, YEL, 2.6); }
  const seen = run ? run.t : s.part === 1 ? (s.sawReal ? 9 : -1) : s.sawAsked ? 9 : -1;
  const flags = s.part === 1 ? [[T.pull, OUT, 1], [T.hurt, COPY, 2]] : [[T.asked, OUT, 1]];
  if (s.part === 2 && s.sawReal) flags.unshift([T.pull, "#8d93a5", 0]);
  for (const [t, c, n] of flags) if (n === 0 || seen >= t) { poly(ctx, X(t), y - 2, X(t), y - 21, X(t) + 17, y - 15, X(t), y - 10); ink(ctx, c, 2.2); }
}
function stopwatch(ctx, s, g, t) {
  const sm = g.sm, b = g.main, w = sm ? 104 : 178, h = sm ? 34 : 58, x = b.x + b.w - w - (sm ? 6 : 14), y = b.y + (sm ? 6 : 14);
  rr(ctx, x + w / 2 - (sm ? 6 : 10), y - (sm ? 5 : 8), sm ? 12 : 20, sm ? 8 : 12, 2); ink(ctx, RED, 2);
  rr(ctx, x, y, w, h, sm ? 8 : 13); ink(ctx, "#fff", 3);
  txt(ctx, t === null ? "0,000 s" : `${vn(Math.min(t, 0.999), 3)} s`, x + w / 2, y + h * 0.36, { size: sm ? 15 : 26, align: "center", weight: 900 });
  txt(ctx, `${PACE_NAME[s.slow]} ▸`, x + w / 2, y + h * 0.77, { size: fitSize(ctx, `${PACE_NAME[s.slow]} ▸`, w - 8, sm ? 9.5 : 13.5, 7, 700), align: "center", weight: 700, color: "#5a5478" });
  s._paceBox = { x, y, w, h };
}
/** Three frames that the story fills in, in the order things happen. */
function storyStrip(ctx, s, g) {
  const b = g.strip, gap = g.sm ? 4 : 10, w = (b.w - gap * 2) / 3, asked = s.part === 2, run = s._run?.road ? s._run : null;
  const done = asked ? s.sawAsked : s.sawReal, now = run ? run.t : done ? 9 : -1;
  const frames = asked
    ? [[0, "Chạm nồi", "0 s", "touch"], [0.09, g.sm ? "Chờ não…" : "Não còn đang nhận tin", "0,09 s", "think"], [T.asked, "Tay mới rụt", `${vn(T.asked)} s`, "pull"]]
    : [[0, "Chạm nồi", "0 s", "touch"], [T.pull, "Tay đã rụt!", `${vn(T.pull)} s`, "pull"], [T.hurt, g.sm ? "Mới thấy đau" : "Giờ mới thấy đau", `${vn(T.hurt)} s`, "ouch"]];
  frames.forEach(([t, text, time, art], i) => {
    const x = b.x + i * (w + gap), seen = now >= t;
    panel(ctx, { x, y: b.y, w, h: b.h }, () => {
      ctx.fillStyle = seen ? [SKY, "#ffb35c", "#d9b8f5"][i] : "#e9e2f1"; ctx.fillRect(x, b.y, w, b.h);
      if (!seen) { ctx.fillStyle = dotted(ctx, "rgba(29,24,48,.14)", 6, 1.5); ctx.fillRect(x, b.y, w, b.h); txt(ctx, "?", x + w / 2, b.y + b.h / 2, { size: b.h * 0.6, align: "center", weight: 900, color: "#fff", halo: "#8f86a8" }); return; }
      const k = b.h / 106, age = run ? clamp((run.t - t) / (0.25 * s.slow), 0, 1) : 1;
      ctx.save(); ctx.translate(x + w - (g.sm ? 46 : art === "pull" ? 62 : 74), b.y + b.h * (g.sm ? 0.72 : 0.56)); ctx.scale(k * mix(1.2, 1, ease(age)), k * mix(1.2, 1, ease(age))); stripArt(ctx, art, g.sm); ctx.restore();
      const size = g.sm ? 9.5 : 15;
      ctx.beginPath(); ctx.rect(x + 1.5, b.y + 1.5, widthOf(ctx, time, size + 2, 900) + 12, (size + 2) * 1.5); ink(ctx, YEL, 2);
      txt(ctx, time, x + 7, b.y + 1.5 + (size + 2) * 0.77, { size: size + 2, weight: 900 });
      if (g.sm) { const q = widthOf(ctx, time, size + 2, 900) + 15; txt(ctx, text, x + q, b.y + 1.5 + (size + 2) * 0.77, { size: fitSize(ctx, text, w - q - 2, size, 6, 800), weight: 800 }); }
      else block(ctx, text, x + 10, b.y + (size + 2) * 1.5 + 8, w * 0.42, b.h - (size + 2) * 1.5 - 12, { size, weight: 800, lead: 1.15, middle: true });
    });
  });
}
function stripArt(ctx, art, sm) {
  if (art === "ouch" || art === "think") { ctx.scale(sm ? 0.46 : 0.62, sm ? 0.46 : 0.62); ctx.translate(sm ? 30 : 0, sm ? 26 : 18); head(ctx, LOOKS.na, art === "ouch" ? "ouch" : "calm", { lit: 1, gaze: 0.8 }); return; }
  const off = art === "pull" ? -34 : 0;
  rr(ctx, 18, -14, 70, 50, 6); ink(ctx, "#e8492f", 3); rr(ctx, 14, -20, 78, 10, 4); ink(ctx, "#ff6a48", 3);
  ctx.beginPath(); ctx.arc(14, 6, 12, 1.4, 4.9); ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.stroke(); ctx.strokeStyle = "#ff7a4a"; ctx.lineWidth = 7; ctx.stroke();
  ctx.save(); ctx.translate(off, off * 0.3);
  limb(ctx, [{ x: -64, y: 10 }, { x: -34, y: 4 }], 22, "#fff", 3); disc(ctx, -20, 2, 13, 12); ink(ctx, LOOKS.na.skin, 3); limb(ctx, [{ x: -18, y: -3 }, { x: 0, y: 0 }], 7, LOOKS.na.skin, 2.2);
  ctx.restore();
  if (off) for (const y of [-14, 0, 14]) stroke(ctx, INK, 3, -14, y, 0, y);
  else for (let i = 0; i < 5; i++) { const a = -2.6 + i * 0.5; stroke(ctx, RED, 3, 4 + Math.cos(a) * 14, -4 + Math.sin(a) * 14, 4 + Math.cos(a) * 23, -4 + Math.sin(a) * 23); }
}
// ---------- job 2: wire the line ----------
const TINT = { receptor: "#ffe2c4", afferent: "#c4eef2", centre: "#fff0b8", efferent: "#ffd6b8", effector: "#ffc9cf" };
/** The picture on a part, about 64 by 36 units around the origin. */
function partArt(ctx, id) {
  if (id === "receptor") {
    ctx.beginPath(); ctx.moveTo(-32, 18); ctx.lineTo(-32, -2); ctx.quadraticCurveTo(-16, -10, 0, -3); ctx.quadraticCurveTo(16, 4, 32, -4); ctx.lineTo(32, 18); ctx.closePath(); ink(ctx, "#f7b98c", 2.2);
    for (const x of [-14, 0, 14]) stroke(ctx, IN, 3, 0, 18, x * 0.5, 10, x, 2);
    for (const x of [-14, 0, 14]) { disc(ctx, x, 2, 3.4); ink(ctx, "#7fe3f0", 1.6); }
    for (const x of [-18, 0, 18]) stroke(ctx, RED, 2.6, x, -9, x + 4, -13, x, -17);
  } else if (id === "afferent") {
    nerve(ctx, [{ x: -32, y: 8 }, { x: 32, y: 8 }], IN, 6, { step: 15 });
    stroke(ctx, INK, 6, 4, 6, 4, -6); stroke(ctx, IN, 3, 4, 6, 4, -6); disc(ctx, 4, -9, 9); ink(ctx, "#8fe0ea", 2.2); disc(ctx, 4, -9, 3); ink(ctx, INK, 0);
  } else if (id === "centre") cordSlice(ctx, 27, 19);
  else if (id === "efferent") {
    nerve(ctx, [{ x: 16, y: 2 }, { x: -32, y: 2 }], OUT, 6, { step: 15 });
    for (const [x, y] of [[32, -12], [36, 2], [32, 16], [18, -15], [18, 18]]) stroke(ctx, INK, 3, 24, 2, x, y);
    disc(ctx, 24, 2, 10); ink(ctx, "#ffb27a", 2.2); disc(ctx, 24, 2, 3.2); ink(ctx, INK, 0);
  } else {
    stroke(ctx, INK, 9, -34, 0, 34, 0); stroke(ctx, "#fff", 4, -34, 0, 34, 0);
    disc(ctx, 0, 0, 23, 13); ink(ctx, "#f0596a", 2.4); for (const y of [-6, 0, 6]) stroke(ctx, "#a82338", 1.8, -16 + Math.abs(y), y, 0, y * 1.25, 16 - Math.abs(y), y);
  }
}
/** A slice of the spinal cord: back side up, so the thin horns are on top and the broad ones below. */
function cordSlice(ctx, a, b) {
  disc(ctx, 0, 0, a, b); ink(ctx, "#fff3cf", Math.max(2.2, a * 0.022));
  ctx.beginPath(); ctx.moveTo(-a * 0.1, -b * 0.08);
  ctx.bezierCurveTo(-a * 0.24, -b * 0.2, -a * 0.28, -b * 0.66, -a * 0.44, -b * 0.74); ctx.bezierCurveTo(-a * 0.5, -b * 0.5, -a * 0.36, -b * 0.16, -a * 0.36, 0);
  ctx.bezierCurveTo(-a * 0.6, b * 0.12, -a * 0.6, b * 0.62, -a * 0.36, b * 0.64); ctx.bezierCurveTo(-a * 0.18, b * 0.62, -a * 0.22, b * 0.2, -a * 0.1, b * 0.12);
  ctx.lineTo(a * 0.1, b * 0.12);
  ctx.bezierCurveTo(a * 0.22, b * 0.2, a * 0.18, b * 0.62, a * 0.36, b * 0.64); ctx.bezierCurveTo(a * 0.6, b * 0.62, a * 0.6, b * 0.12, a * 0.36, 0);
  ctx.bezierCurveTo(a * 0.36, -b * 0.16, a * 0.5, -b * 0.5, a * 0.44, -b * 0.74); ctx.bezierCurveTo(a * 0.28, -b * 0.66, a * 0.24, -b * 0.2, a * 0.1, -b * 0.08); ctx.closePath();
  ink(ctx, "#f3b3bd", Math.max(1.6, a * 0.014));
  stroke(ctx, INK, Math.max(1.4, a * 0.012), 0, -b * 0.98, 0, -b * 0.55); poly(ctx, -a * 0.05, b * 0.99, 0, b * 0.5, a * 0.05, b * 0.99); ink(ctx, INK, 0);
}
function tile(ctx, id, x, y, w, h, { lift = 0, dim = false } = {}) {
  ctx.save(); if (dim) ctx.globalAlpha = 0.28;
  const small = w < 90;
  rr(ctx, x - w / 2 + 2, y - h / 2 + 3 + lift, w, h, small ? 6 : 10); ctx.fillStyle = lift ? "rgba(29,24,48,.45)" : INK; ctx.fill();
  rr(ctx, x - w / 2, y - h / 2 - lift, w, h, small ? 6 : 10); ink(ctx, TINT[id], small ? 1.8 : 2.6);
  const k = Math.min((w - 10) / 76, (h * (small ? 0.44 : 0.48)) / 38);
  pinned(ctx, x, y - h * (small ? 0.22 : 0.2) - lift, k, q => partArt(q, id));
  block(ctx, NAMES[id].replace(/ (thụ cảm|hướng tâm|thần kinh|li tâm|phản ứng)$/, (_, q) => ` ${q.replace(" ", "\u00a0")}`), x - w / 2 + 3, y + h * (small ? 0.06 : 0.07) - lift, w - 6, h * (small ? 0.38 : 0.38), { size: small ? 9 : 14, min: 7, weight: 800, lead: 1.05, align: "center", middle: true });
  ctx.restore();
}
function lineGeo(g) {
  const b = g.main, sm = g.sm, tw = sm ? 63 : 124, th = sm ? 46 : 92;
  const X = f => b.x + b.w * f, Y = f => b.y + b.h * f, armX = X(0) + (sm ? 24 : 66);
  const sock = [[sm ? 0.235 : 0.235, 0.25], [0.5, sm ? 0.16 : 0.17], [sm ? 0.835 : 0.82, 0.5], [0.5, sm ? 0.84 : 0.83], [sm ? 0.235 : 0.235, 0.76]].map(([x, y]) => ({ x: X(x), y: Y(y) }));
  const cord = { x: sock[2].x, y: sock[2].y, a: sm ? 54 : 138, b: sm ? 93 : 184 };
  const tip = { x: armX, y: Y(0.25) }, muscle = { x: armX, y: Y(0.76) };
  // roads between the sockets
  const rootIn = { x: cord.x - cord.a * 0.62, y: cord.y - cord.b * 0.62 }, rootOut = { x: cord.x - cord.a * 0.62, y: cord.y + cord.b * 0.66 };
  const roads = [[tip, sock[0]], [sock[0], sock[1]], [sock[1], rootIn, sock[2]], [sock[2], rootOut, sock[3]], [sock[3], sock[4], muscle]];
  return { tw, th, sock, cord, tip, muscle, roads, armX, tray: i => ({ x: g.strip.x + (g.strip.w * (i + 0.5)) / 5, y: g.strip.y + g.strip.h / 2, w: g.strip.w / 5 - (sm ? 5 : 16), h: g.strip.h - (sm ? 7 : 14) }) };
}
const TRAY_ORDER = ["effector", "centre", "receptor", "efferent", "afferent"];
function lineScene(ctx, s, g) {
  const q = lineGeo(g), b = g.main, sm = g.sm, c = q.cord, run = s._run?.line ? s._run : null;
  picture(ctx, "line", b.x, b.y, b.w, b.h, (p, w, h) => {
    p.fillStyle = "#7fd0ea"; p.fillRect(0, 0, w, h);
    halftone(p, 0, 0, w, h, "rgba(20,80,170,.32)", sm ? 8 : 14, (u, v) => clamp(Math.abs(u - 0.35) * 1.3 + Math.abs(v - 0.5) * 0.7 - 0.15, 0, 1));
    p.translate(-b.x, -b.y);
    // roots: the upper one has the bump of the sensory cell bodies
    for (const [y, dir] of [[-0.62, -1], [0.66, 1]]) limb(p, curve([{ x: c.x - c.a * 0.5, y: c.y + c.b * y * 0.86 }, { x: c.x - c.a * 0.95, y: c.y + c.b * y }, { x: c.x - c.a * (sm ? 1.5 : 1.42), y: c.y + c.b * (y + dir * 0.13) }]), sm ? 12 : 26, "#fff3cf", sm ? 1.8 : 2.6);
    disc(p, c.x - c.a * 1.05, c.y - c.b * 0.66, sm ? 11 : 24, sm ? 9 : 19, 0.2); ink(p, "#ffe08a", sm ? 1.8 : 2.6);
    p.save(); p.translate(c.x, c.y); cordSlice(p, c.a, c.b); p.restore();
  });
  const away = run?.line.ok ? ease((run.t - run.end) * 4) : 0;
  // the arm on the left, the finger on the pot
  const px = q.armX, k = sm ? 0.5 : 1, dy = away * 46 * k;
  ctx.save();
  rr(ctx, b.x - 20, b.y - 20, px - b.x + 20 + 34 * k, 20 + (q.tip.y - b.y) - 34 * k, 12 * k); ink(ctx, "#e8492f", 3); ctx.fillStyle = dotted(ctx, "rgba(110,10,20,.5)", 6, 1.7); ctx.fill();
  txt(ctx, "nồi", px - 6 * k, b.y + (sm ? 10 : 24), { size: sm ? 11 : 20, weight: 900, color: "#fff", halo: INK, align: "center" }); txt(ctx, "nóng", px - 6 * k, b.y + (sm ? 22 : 48), { size: sm ? 11 : 20, weight: 900, color: "#fff", halo: INK, align: "center" });
  if (!away) for (const x of [-1, 1]) stroke(ctx, RED, sm ? 2.4 : 4, px + x * 20 * k, q.tip.y + 2 * k, px + x * 32 * k, q.tip.y - 6 * k);
  ctx.translate(0, dy);
  limb(ctx, [{ x: px, y: b.y + b.h + 60 }, { x: px, y: q.muscle.y - 62 * k }], 74 * k, "#fff", 3);
  rr(ctx, px - 42 * k, q.muscle.y - 84 * k, 84 * k, 20 * k, 6 * k); ink(ctx, RED, 3);
  for (const [x, y] of [[-20, 44], [20, 40], [33, 50]]) limb(ctx, [{ x: px + x * k, y: q.tip.y + 100 * k }, { x: px + x * k, y: q.tip.y + y * k }], 17 * k, LOOKS.na.skin, 2.6);
  rr(ctx, px - 36 * k, q.tip.y + 58 * k, 78 * k, 66 * k, 20 * k); ink(ctx, LOOKS.na.skin, 2.8); limb(ctx, [{ x: px, y: q.tip.y + 70 * k }, { x: px, y: q.tip.y - 14 * k }], 21 * k, LOOKS.na.skin, 2.8); rr(ctx, px - 33 * k, q.tip.y + 62 * k, 72 * k, 58 * k, 18 * k); ink(ctx, LOOKS.na.skin, 0);
  ctx.save(); ctx.translate(px, q.muscle.y + 26 * k); disc(ctx, 0, 0, (17 + away * 5) * k, (52 - away * 10) * k); ink(ctx, "#f0596a", 2.4); for (const x of [-7, 0, 7]) stroke(ctx, "#a82338", 1.6, x * k, -34 * k, x * 1.4 * k, 0, x * k, 34 * k); ctx.restore();
  ctx.restore();
  // roads
  for (const [i, r] of q.roads.entries()) nerve(ctx, i === 2 || i === 3 ? curve(r) : r, i < 3 ? "#9adbe4" : "#ffbf94", sm ? 4 : 8, { step: sm ? 17 : 30 });
  tag(ctx, "phía lưng", c.x, b.y + (sm ? 9 : 20), sm ? 8 : 13, { fill: PAPER, edge: 1.2 }); tag(ctx, "phía bụng", c.x, b.y + b.h - (sm ? 9 : 20), sm ? 8 : 13, { fill: PAPER, edge: 1.2 });
  if (!sm) tag(ctx, "tủy sống cắt ngang", c.x - c.a * 0.86, b.y + b.h - 22, 13, { fill: PAPER, edge: 1.2 });
  // sockets
  const over = s._drag?.kind === "part" ? socketAt(q, s._drag, sm) : 0;
  socketsOf(s).forEach((id, i) => {
    const p = q.sock[i], held = s._drag?.kind === "part" && s._drag.moved && s._drag.id === id;
    if (id && !held) tile(ctx, id, p.x, p.y, q.tw, q.th, { lift: s._bump?.part === id ? Math.max(0, 6 - s._bump.t * 30) : 0 });
    else {
      ctx.setLineDash(sm ? [5, 4] : [9, 7]); rr(ctx, p.x - q.tw / 2, p.y - q.th / 2, q.tw, q.th, sm ? 6 : 10); ink(ctx, over === i + 1 ? "#fff6c9" : "rgba(247,252,255,.93)", over === i + 1 ? 4 : sm ? 1.8 : 2.6); ctx.setLineDash([]);
      block(ctx, ["da chạm nồi", "từ da về", "nhận tin, ra lệnh", "từ tủy sống ra", "kéo tay về"][i], p.x - q.tw / 2 + 5, p.y - q.th / 2 + 4, q.tw - 10, q.th - 8, { size: sm ? 9 : 14, weight: 700, align: "center", middle: true, color: "#4c4668" });
    }
    const bx = p.x - q.tw / 2 + (sm ? 1 : 3), by = p.y - q.th / 2 + (sm ? 1 : 3); disc(ctx, bx, by, sm ? 7 : 13); ink(ctx, YEL, sm ? 1.4 : 2.2); txt(ctx, `${i + 1}`, bx, by + 0.5, { size: sm ? 10 : 17, weight: 900, align: "center" });
  });
  if (run) {
    const r = run.line, legs = Math.min(4, r.passed), step = 0.75;
    let p;
    if (run.t < 0.5) p = along(q.roads[0], run.t / 0.5);
    else { const u = Math.min(legs, (run.t - 0.5) / step), i = Math.min(Math.floor(u), 3); p = legs ? along(i === 1 || i === 2 ? curve(q.roads[i + 1]) : q.roads[i + 1].slice(0, 2), i === u && u === legs ? 1 : u - i) : along(q.roads[0], 1); if (u === legs && legs) p = { ...q.sock[legs], dx: 1, dy: 0 }; }
    const kind = run.t < 0.5 + 2 * step ? "tin" : "lenh", size = sm ? 11 : 20;
    if (!run.done || !r.ok) runner(ctx, kind, p.x, p.y, size, { dir: p.dx < 0 ? -1 : 1, clock: s._clock, still: run.done, word: run.done ? "" : RUNNERS[kind].word, size: sm ? 8.5 : 14 });
    if (run.t > run.end - 0.02) {
      const u = ease((run.t - run.end) * 5 + 0.1);
      if (r.ok) burst(ctx, "VÚT!", q.armX + (sm ? 46 : 100), b.y + b.h * 0.5, sm ? 25 : 52, { grow: u, fill: YEL });
      else burst(ctx, "KẸT!", p.x + (sm ? 4 : 10), p.y + (r.stop === 2 ? 1 : -1) * (sm ? 27 : 60), sm ? 22 : 44, { grow: u, fill: "#fff", rot: 0.1 });
    }
  }
}
const socketAt = (q, p, sm) => { let best = 0, d0 = sm ? 40 : 86; q.sock.forEach((c, i) => { const d = Math.hypot(p.x - c.x, p.y - c.y); if (d < d0) { d0 = d; best = i + 1; } }); return best; };
function trayBack(ctx, g, fill = "#8d79c9") {
  const b = g.strip;
  panel(ctx, b, () => { ctx.fillStyle = fill; ctx.fillRect(b.x, b.y, b.w, b.h); ctx.fillStyle = dotted(ctx, "rgba(29,24,48,.2)", 7, 1.8); ctx.fillRect(b.x, b.y + b.h * 0.55, b.w, b.h); });
}
function partStrip(ctx, s, g) {
  const q = lineGeo(g);
  trayBack(ctx, g);
  TRAY_ORDER.forEach((id, i) => { const c = q.tray(i), used = socketsOf(s).includes(id), held = s._drag?.id === id && s._drag.moved; tile(ctx, id, c.x, c.y, c.w, c.h, { dim: used || held, lift: s._over?.id === id && !used ? 2 : 0 }); });
  if (s._drag?.kind === "part" && s._drag.moved) s._ghost = () => tile(ctx, s._drag.id, s._drag.x, s._drag.y - (g.sm ? 14 : 0), q.tw * 1.06, q.th * 1.06, { lift: 5 });
}
function grabPart(s, g, p) {
  if (running(s)) return null;
  const q = lineGeo(g), i = TRAY_ORDER.findIndex((id, n) => { const c = q.tray(n); return Math.abs(p.x - c.x) <= c.w / 2 && Math.abs(p.y - c.y) <= c.h / 2; });
  if (i >= 0) return socketsOf(s).includes(TRAY_ORDER[i]) ? null : { kind: "part", id: TRAY_ORDER[i], from: 0 };
  const n = q.sock.findIndex(c => Math.abs(p.x - c.x) <= q.tw / 2 && Math.abs(p.y - c.y) <= q.th / 2);
  return n >= 0 && socketsOf(s)[n] ? { kind: "part", id: socketsOf(s)[n], from: n + 1 } : null;
}
function dropPart(s, api, g, d) {
  if (!d.moved) return putPart(s, api, d.id, d.from ? 0 : socketsOf(s).indexOf("") + 1); // tap: next free socket, or back to the tray
  const n = socketAt(lineGeo(g), { x: d.x, y: d.y - (g.sm ? 14 : 0) }, g.sm);
  if (n) putPart(s, api, d.id, n); else if (d.from) putPart(s, api, d.id, 0);
}

// ---------- job 3: where is the line cut? ----------
function clinicGeo(g) {
  const k = g.main.h / 400, sm = g.sm;
  const x = sm ? 128 : 190; // hip
  const hip = { x, y: 262 }, knee = { x: x + 150, y: 258 }, headAt = { x: x + 26, y: 92, k: 0.76 };
  const cord = curve([{ x: headAt.x - 14, y: headAt.y + 2 }, { x: headAt.x - 16, y: 140 }, { x: x - 6, y: 185 }, { x: x - 6, y: 236 }], 8);
  const root = { x: x - 6, y: 226 };
  const sheet = { x: sm ? g.main.w / k - 262 : 480, y: sm ? 62 : 84, w: sm ? 254 : g.main.w / k - 496, h: 0 };
  sheet.h = 392 - sheet.y;
  return { k, sm, hip, knee, headAt, cord, root, sheet,
    pins: { afferent: { x: x + 78, y: 326 }, efferent: { x: x + 44, y: 206 }, link: { x: x - (sm ? 74 : 84), y: 176 }, muscle: { x: x + 112, y: 206 } }, pinR: sm ? 23 : 17,
    faces: i => ({ x: sheet.x + (sm ? 30 : 32) + i * (sm ? 64 : 66), y: sm ? 30 : 42, r: sm ? 25 : 28 }) };
}
/** Everything that hangs from the knee, for one swing angle. */
function legOf(q, swing) {
  const a = Math.PI / 2 - swing, K = q.knee, L = 122;
  const foot = { x: K.x + Math.cos(a) * L, y: K.y + Math.sin(a) * L };
  return { foot, shin: { x: K.x + Math.cos(a) * 62 + Math.sin(a) * 15, y: K.y + Math.sin(a) * 62 - Math.cos(a) * 15 }, front: { x: K.x + 22 * Math.sin(a) + Math.cos(a) * 16, y: K.y + 22 * -Math.cos(a) + Math.sin(a) * 16 }, a };
}
const swingOf = s => {
  const v = s._show;
  if (!v?.ok) return 0;
  if (v.test === "reflex") return Math.sin(clamp((v.t - 0.35) / 0.7, 0, 1) * Math.PI) * 0.95;
  if (v.test === "move") return ease(v.t / 0.7) * (1 - ease((v.t - 1.7) / 0.7)) * 1.25;
  return v.test === "shock" ? Math.sin(clamp((v.t - 0.3) / 0.35, 0, 1) * Math.PI) * 0.16 : 0;
};
const TOOL_AT = { feel: (q, l) => l.shin, move: q => ({ x: q.headAt.x + 90, y: q.headAt.y + 14 }), reflex: (q, l) => l.front, shock: q => ({ x: q.hip.x + 84, y: q.hip.y - 26 }) };
const FEEDBACK = {
  feel: { yes: "Nhột quá, nhột quá!", no: "Chạm rồi à? Tôi chẳng thấy gì." }, move: { yes: "Duỗi được này!", no: "Tôi cố rồi mà chân không nghe." },
  reflex: { yes: "Ơ, chân tự hất!", no: "Chân vẫn đứng yên." }, shock: { yes: "Cơ giật nhẹ một cái.", no: "Cơ không nhúc nhích." },
};
function toolArt(ctx, id) { // about 60 by 60 units, working end at the origin for the tools that touch
  if (id === "feel") { stroke(ctx, INK, 8, 6, 4, 34, 24); stroke(ctx, "#f3cf9b", 4, 6, 4, 34, 24); for (const [x, y, r] of [[0, 0, 9], [9, -5, 7], [6, 7, 7], [-7, 5, 6]]) { disc(ctx, x, y, r); ink(ctx, "#fff", 2.2); } disc(ctx, 2, 1, 9); ink(ctx, "#fff", 0); }
  if (id === "move") { poly(ctx, -4, -7, 22, -20, 22, 18, -4, 7); ink(ctx, YEL, 2.6); rr(ctx, -14, -7, 12, 14, 3); ink(ctx, RED, 2.6); stroke(ctx, INK, 3, 29, -12, 37, -17); stroke(ctx, INK, 3, 31, -1, 41, -1); stroke(ctx, INK, 3, 29, 10, 37, 15); }
  if (id === "reflex") { stroke(ctx, INK, 10, 12, -4, 46, 22); stroke(ctx, "#d8dbe6", 5, 12, -4, 46, 22); poly(ctx, 0, 4, 8, -18, 22, -10, 14, 11); ink(ctx, "#f28a3a", 2.8); }
  if (id === "shock") { stroke(ctx, INK, 3, 8, 0, 24, 6, 34, 20); rr(ctx, -18, -6, 28, 12, 4); ink(ctx, "#bfe6ff", 2.6); poly(ctx, 0, -28, -9, -12, -1, -12, -5, 0, 9, -17, 1, -17, 6, -28); ink(ctx, YEL, 2); }
  if (id === "patch") { ctx.rotate(-0.4); rr(ctx, -27, -10, 54, 20, 10); ink(ctx, "#f3b98a", 2.8); rr(ctx, -9, -10, 18, 20, 2); ink(ctx, "#ffe2c4", 2); for (const x of [-20, -15, 15, 20]) { disc(ctx, x, -3, 1.5); ink(ctx, INK, 0); disc(ctx, x, 3, 1.5); ink(ctx, INK, 0); } }
}
function clinicScene(ctx, s, g) {
  const q = clinicGeo(g), b = g.main, L = LOOKS[s.patient], v = s._show, done = cured(s), f = g.sm ? 1.55 : 1;
  picture(ctx, "clinic", b.x, b.y, b.w, b.h, (c, w, h) => {
    c.scale(h / 400, h / 400); const W = (w * 400) / h;
    c.fillStyle = "#9fe0cd"; c.fillRect(0, 0, W, 400); halftone(c, 0, 0, W, 330, "rgba(10,120,120,.3)", 13, (u, y) => clamp(0.95 - y * 1.2 - u * 0.3, 0, 1));
    c.beginPath(); c.rect(-5, 330, W + 10, 80); ink(c, "#6fbfae", 3); for (let x = -30; x < W; x += 74) stroke(c, "rgba(29,24,48,.35)", 2, x + 40, 330, x, 400);
    if (!g.sm) { rr(c, 330, 40, 104, 128, 3); ink(c, "#fff", 3); txt(c, "A", 382, 72, { size: 40, weight: 900, align: "center" }); txt(c, "N H", 382, 110, { size: 25, weight: 900, align: "center" }); txt(c, "O T C", 382, 135, { size: 16, weight: 900, align: "center" }); txt(c, "L V U E", 382, 154, { size: 10, weight: 900, align: "center" }); }
  });
  ctx.save(); ctx.translate(b.x, b.y); ctx.scale(q.k, q.k);
  const swing = swingOf(s), leg = legOf(q, swing), H = q.hip;
  // stool
  stroke(ctx, INK, 13, H.x - 8, 300, H.x - 22, 384); stroke(ctx, INK, 13, H.x + 66, 300, H.x + 80, 384); stroke(ctx, "#f3cf9b", 7, H.x - 8, 300, H.x - 22, 384); stroke(ctx, "#f3cf9b", 7, H.x + 66, 300, H.x + 80, 384);
  rr(ctx, H.x - 44, 288, 138, 17, 7); ink(ctx, "#e2574a", 3);
  // body and legs
  limb(ctx, [q.knee, leg.foot], 34, L.skin, 3); limb(ctx, [{ x: H.x + 4, y: H.y }, q.knee], 48, "#4a6fb5", 3); disc(ctx, q.knee.x + 2, q.knee.y, 23); ink(ctx, "#4a6fb5", 0); limb(ctx, [q.knee, { x: mix(q.knee.x, leg.foot.x, 0.16), y: mix(q.knee.y, leg.foot.y, 0.16) }], 40, "#4a6fb5", 0);
  ctx.save(); ctx.translate(leg.foot.x, leg.foot.y); ctx.rotate(leg.a - Math.PI / 2); ctx.beginPath(); ctx.moveTo(-19, -14); ctx.lineTo(17, -14); ctx.quadraticCurveTo(42, 0, 42, 14); ctx.lineTo(-20, 14); ctx.closePath(); ink(ctx, "#fff", 3); stroke(ctx, RED, 4, -17, 8, 39, 8); ctx.restore();
  ctx.beginPath(); ctx.moveTo(q.headAt.x - 16, 134); ctx.bezierCurveTo(H.x - 46, 150, H.x - 46, 230, H.x - 36, 284); ctx.lineTo(H.x + 40, 284); ctx.bezierCurveTo(H.x + 54, 220, H.x + 56, 160, q.headAt.x + 24, 134); ctx.closePath(); ink(ctx, L.shirt, 3); ctx.save(); ctx.clip(); ctx.fillStyle = dotted(ctx, L.dots, 7, 1.8); ctx.fillRect(H.x + 22, 130, 50, 160); ctx.restore();
  spine(ctx, q.cord, { width: 11 });
  pinned(ctx, q.headAt.x, q.headAt.y, q.headAt.k, c => head(c, L, v && v.t < 2.4 ? (v.test === "feel" && v.ok ? "happy" : v.ok ? "happy" : "puzzled") : done ? "happy" : "calm", { gaze: 0.6, blink: s._clock % 3.7 < 0.12 }));
  limb(ctx, curve([{ x: H.x + 14, y: 178 }, { x: H.x + 18, y: 226 }, { x: H.x + 58, y: 238 }], 6), 21, L.shirt, 3); disc(ctx, H.x + 64, 238, 11); ink(ctx, L.skin, 3);
  // see-through thigh with muscle and nerves
  limb(ctx, [{ x: H.x + 4, y: H.y + 2 }, { x: q.knee.x - 2, y: q.knee.y + 2 }], 30, "#dff5ff", 1.6);
  const bulge = v?.ok && v.test !== "feel" ? Math.min(1, swing * 4) : 0, M = { x: H.x + 98, y: H.y - 7 };
  disc(ctx, M.x, M.y, 36 - bulge * 5, 7 + bulge * 4, -0.03); ink(ctx, "#f0596a", 2.4); stroke(ctx, "#a82338", 1.6, M.x - 24, M.y, M.x, M.y - 2, M.x + 24, M.y);
  const lineIn = curve([{ x: mix(q.knee.x, leg.foot.x, 0.5), y: mix(q.knee.y, leg.foot.y, 0.5) }, { x: q.knee.x + 2, y: q.knee.y + 14 }, { x: H.x + 70, y: H.y + 11 }, { x: H.x + 8, y: H.y + 2 }, q.root], 8), lineOut = curve([{ x: q.root.x, y: q.root.y + 5 }, { x: H.x + 14, y: H.y - 9 }, { x: H.x + 40, y: H.y - 7 }, { x: M.x - 20, y: M.y }], 8);
  nerve(ctx, lineIn, IN, 5, { step: 24 }); nerve(ctx, lineOut, OUT, 5, { step: 22 });
  // pins A to D
  const aim = s._drag?.kind === "tool" && s._drag.id === "patch" && s._drag.moved ? pinAt(q, unitsAt(g, q, s._drag)) : null;
  const ends = { afferent: { x: H.x + 72, y: H.y + 13 }, efferent: { x: H.x + 36, y: H.y - 10 }, link: along(q.cord, 0.58), muscle: { x: M.x + 8, y: M.y - 5 } };
  for (const id of SITES) {
    const p = q.pins[id], e = ends[id], r = q.pinR * (aim === id ? 1.2 : 1);
    stroke(ctx, INK, 2.6, p.x, p.y, e.x, e.y); disc(ctx, e.x, e.y, 4); ink(ctx, INK, 0);
    disc(ctx, p.x, p.y, r); ink(ctx, aim === id ? YEL : "#fff", 3); txt(ctx, SITE_INFO[id].tag, p.x, p.y + 1, { size: r * 1.25, weight: 900, align: "center" });
    const bad = done && patientOf(s).site === id;
    if (bad || (s._stuck && !s._stuck.ok && s._stuck.site === id && s._stuck.t < 1.6)) pinned(ctx, p.x, p.y + r * 1.15, f * 0.85, c => toolArt(c, "patch"));
  }
  // the road of a test, only once the broken place is known
  if (v && done && v.t < 3) {
    const site = patientOf(s).site, up = [...q.cord].reverse(), legs = { feel: [[lineIn, "tin", 0.68, "afferent"], [up, "tin", 0.42, "link"]], move: [[q.cord, "lenh", 0.58, "link"], [lineOut, "lenh", 0.5, "efferent"]], reflex: [[lineIn, "tin", 0.68, "afferent"], [lineOut, "lenh", 0.5, "efferent"]], shock: [] }[v.test];
    let u = v.t / 0.9;
    for (const [pts, kind, stop, id] of legs) {
      const end = site === id ? stop : 1, a = along(pts, Math.min(u, end));
      if (u <= 1 || end < 1) { const stuck = end < 1 && u >= end; runner(ctx, kind, a.x, a.y - 6, g.sm ? 16 : 13, { dir: a.dx < 0 ? -1 : 1, clock: s._clock, still: stuck }); if (stuck) burst(ctx, "KẸT!", a.x + 8, a.y - 40 * (f * 0.8), 24 * f, { fill: "#fff", grow: ease((u - end) * 4) }); break; }
      u -= 1;
    }
  }
  if (v && v.t < 2.6) {
    const at = TOOL_AT[v.test](q, v.test === "feel" ? legOf(q, swing) : legOf(q, 0)), hit = v.test === "reflex" ? Math.min(1, v.t / 0.3) : 1;
    if (v.t < 1.4) pinned(ctx, at.x + (1 - hit) * 40, at.y - (1 - hit) * 30, f * 0.95, c => toolArt(c, v.test));
    if (v.test === "reflex" && v.t > 0.28 && v.t < 1.3) burst(ctx, "BỘP!", at.x + 62 * (g.sm ? 0.7 : 1), at.y + 34, 25 * f, { grow: ease((v.t - 0.28) * 7) });
    if (!done || v.test !== "move") bubble(ctx, FEEDBACK[v.test][v.ok ? "yes" : "no"], q.headAt.x + (g.sm ? 52 : 74), 14, g.sm ? 190 : 172, q.headAt.x + 40, q.headAt.y + 26, { size: 15 * (g.sm ? 1.25 : 1.05) });
  }
  caseSheet(ctx, s, g, q);
  ctx.restore();
  if (s._drag?.kind === "tool" && s._drag.moved) {
    const d = s._drag, u = unitsAt(g, q, d);
    if (d.id !== "patch") { const at = TOOL_AT[d.id](q, legOf(q, 0)); ctx.save(); ctx.translate(b.x, b.y); ctx.scale(q.k, q.k); disc(ctx, at.x, at.y, 26 * (g.sm ? 1.5 : 1) + (calm ? 0 : Math.sin(s._clock * 6) * 3)); ink(ctx, Math.hypot(u.x - at.x, u.y - at.y) < (g.sm ? 60 : 46) ? "rgba(255,200,51,.6)" : null, 3.4, RED); ctx.restore(); }
    s._ghost = () => pinned(ctx, d.x, d.y - (g.sm ? 10 : 0), q.k * f * 1.15, c => toolArt(c, d.id));
  }
}
const unitsAt = (g, q, p) => ({ x: (p.x - g.main.x) / q.k, y: (p.y - g.main.y) / q.k });
const pinAt = (q, u) => SITES.map(id => [Math.hypot(u.x - q.pins[id].x, u.y - q.pins[id].y), id]).sort((a, b) => a[0] - b[0]).filter(([d]) => d < q.pinR * 1.9)[0]?.[1] ?? null;
function caseSheet(ctx, s, g, q) {
  const z = q.sheet, sm = g.sm;
  PATIENTS.forEach((p, i) => {
    const c = q.faces(i), here = s.patient === i + 1;
    disc(ctx, c.x, c.y, c.r); ink(ctx, here ? YEL : "#fff", here ? 5 : 2.6);
    ctx.save(); disc(ctx, c.x, c.y, c.r - 2); ctx.clip(); pinned(ctx, c.x - 2, c.y + 5, c.r / 66, k => face(k, LOOKS[i + 1])); ctx.restore();
    if (s[curedKey(i + 1)]) { disc(ctx, c.x + c.r * 0.72, c.y + c.r * 0.72, c.r * 0.38); ink(ctx, "#1f9d6b", 2); stroke(ctx, "#fff", 3, c.x + c.r * 0.55, c.y + c.r * 0.72, c.x + c.r * 0.68, c.y + c.r * 0.86, c.x + c.r * 0.92, c.y + c.r * 0.58); }
  });
  rr(ctx, z.x + 4, z.y + 5, z.w, z.h, 6); ink(ctx, INK, 0); rr(ctx, z.x, z.y, z.w, z.h, 6); ink(ctx, "#fffdf4", 3);
  const size = sm ? 20 : 17, rowH = (z.h - (sm ? 34 : 42)) / 4;
  txt(ctx, `${sm ? "" : "Kết quả thử: "}${patientOf(s).name}`, z.x + z.w / 2, z.y + (sm ? 18 : 22), { size: size + 2, weight: 900, align: "center" });
  TEST_IDS.forEach((id, i) => {
    const y = z.y + (sm ? 34 : 42) + rowH * i, t = TESTS[id], did = tested(s).includes(id), ok = did && works(patientOf(s).site, id);
    stroke(ctx, "rgba(29,24,48,.3)", 1.6, z.x + 8, y, z.x + z.w - 8, y);
    pinned(ctx, z.x + (sm ? 24 : 34), y + rowH / 2 + 3, sm ? 0.62 : 0.8, c => toolArt(c, id));
    const x = z.x + (sm ? 56 : 78);
    txt(ctx, t.name, x, y + rowH * 0.31, { size: fitSize(ctx, t.name, z.w - (sm ? 64 : 90), size, 10, 800), weight: 800 });
    if (!did) return txt(ctx, "chưa thử", x, y + rowH * 0.68, { size: size - 2, color: "#8d86a6", weight: 600 });
    const r = sm ? 9 : 9; disc(ctx, x + r, y + rowH * 0.69, r); ink(ctx, ok ? "#1f9d6b" : RED, 2);
    if (ok) stroke(ctx, "#fff", 2.6, x + r * 0.55, y + rowH * 0.69, x + r * 0.9, y + rowH * 0.69 + r * 0.38, x + r * 1.5, y + rowH * 0.69 - r * 0.38); else { stroke(ctx, "#fff", 2.6, x + r * 0.6, y + rowH * 0.69 - r * 0.4, x + r * 1.4, y + rowH * 0.69 + r * 0.4); stroke(ctx, "#fff", 2.6, x + r * 1.4, y + rowH * 0.69 - r * 0.4, x + r * 0.6, y + rowH * 0.69 + r * 0.4); }
    const word = ok ? t.yes : t.no; txt(ctx, word, x + r * 2 + 6, y + rowH * 0.69, { size: fitSize(ctx, word, z.w - (x - z.x) - r * 2 - 12, size - 1, 9, 700), weight: 700, color: ok ? "#136b48" : "#b3261c" });
  });
}
const face = (ctx, L) => { ctx.save(); head(ctx, L, "calm"); ctx.restore(); };
const TOOLS = [...TEST_IDS, "patch"];
const toolSlot = (g, i) => ({ x: g.strip.x + (g.strip.w * (i + 0.5)) / 5, y: g.strip.y + g.strip.h / 2, w: g.strip.w / 5 - (g.sm ? 5 : 14), h: g.strip.h - (g.sm ? 7 : 14) });
function card(ctx, c, { fill = "#fff", hot = false, dim = false, sm }) { ctx.save(); if (dim) ctx.globalAlpha = 0.45; rr(ctx, c.x - c.w / 2 + 2, c.y - c.h / 2 + 3, c.w, c.h, sm ? 6 : 10); ink(ctx, INK, 0); rr(ctx, c.x - c.w / 2, c.y - c.h / 2 - (hot ? 2 : 0), c.w, c.h, sm ? 6 : 10); ink(ctx, fill, sm ? 1.8 : 2.6); ctx.restore(); }
function toolStrip(ctx, s, g) {
  trayBack(ctx, g, "#4fb7a4");
  TOOLS.forEach((id, i) => {
    const c = toolSlot(g, i), held = s._drag?.id === id && s._drag.moved, sm = g.sm;
    card(ctx, c, { fill: id === "patch" ? YEL : "#fff", hot: s._over?.id === id, sm });
    if (!held) pinned(ctx, c.x - (id === "patch" ? 0 : sm ? 7 : 16), c.y - c.h * 0.16, sm ? 0.62 : 1.05, q => toolArt(q, id));
    block(ctx, id === "patch" ? "Dán chỗ hỏng" : TESTS[id].name, c.x - c.w / 2 + 3, c.y + c.h * 0.2, c.w - 6, c.h * 0.28, { size: sm ? 9 : 15, min: 7, weight: 800, lead: 1.02, align: "center", middle: true });
  });
}
function grabTool(s, g, p) {
  const i = TOOLS.findIndex((id, n) => { const c = toolSlot(g, n); return Math.abs(p.x - c.x) <= c.w / 2 && Math.abs(p.y - c.y) <= c.h / 2; });
  if (i >= 0) return { kind: "tool", id: TOOLS[i] };
  const q = clinicGeo(g), u = unitsAt(g, q, p), n = PATIENTS.findIndex((_, j) => { const c = q.faces(j); return Math.hypot(u.x - c.x, u.y - c.y) < c.r + 3; });
  if (n >= 0) return { act: (st, api) => { callPatient(st, n + 1); tellHost(st, api, "patient"); } };
  const pin = !cured(s) && Math.min(...SITES.map(id => Math.hypot(u.x - q.pins[id].x, u.y - q.pins[id].y))) < q.pinR + 4 ? pinAt(q, u) : null;
  return pin ? { act: (st, api) => decide(st, api, pin) } : null;
}
function dropTool(s, api, g, d) {
  const q = clinicGeo(g), u = unitsAt(g, q, { x: d.x, y: d.y - (g.sm ? 10 : 0) });
  if (d.id === "patch") {
    if (cured(s)) return say(s, `${patientOf(s).name} xong rồi. Chọn người khác ở góc trên.`);
    const site = d.moved ? pinAt(q, u) : null;
    return site ? decide(s, api, site) : say(s, "Dán vào một trong bốn chỗ: A, B, C hay D.");
  }
  if (!d.moved) return useTool(s, api, d.id);
  const at = TOOL_AT[d.id](q, legOf(q, 0));
  if (Math.hypot(u.x - at.x, u.y - at.y) < (g.sm ? 60 : 46)) return useTool(s, api, d.id);
  say(s, { feel: "Bông thì chạm vào cẳng chân nhé.", move: "Loa thì đưa lại gần tai người bệnh nhé.", reflex: "Búa thì gõ ngay dưới đầu gối nhé.", shock: "Miếng kích cơ thì đặt lên đùi nhé." }[d.id]);
}
// ---------- job 4: how fast are you? ----------
function testGeo(g) {
  const b = g.main, sm = g.sm, w = Math.round(b.w * (sm ? 0.43 : 0.46));
  return { stage: { x: b.x, y: b.y, w, h: b.h }, book: { x: b.x + w, y: b.y, w: b.w - w, h: b.h }, cx: b.x + w * 0.46, catchY: b.y + b.h * 0.7, px: b.h * 1.34, k: sm ? 0.5 : 1 };
}
/** A cartoon glove that pinches from the right. gap = how far the fingers are apart. */
function glove(ctx, x, y, k, gap, { flip = 1, sleeve = "#5fb8e0" } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k * flip, k);
  limb(ctx, [{ x: 78, y: 26 }, { x: 150, y: 52 }], 42, sleeve, 3);
  disc(ctx, 62, 16, 30, 25, 0.3); ink(ctx, "#fff", 3);
  limb(ctx, [{ x: 62, y: 30 }, { x: 34, y: 34 }, { x: 14 + gap, y: 12 }], 16, "#fff", 3);
  limb(ctx, [{ x: 56, y: 4 }, { x: 24, y: -14 - gap * 0.4 }, { x: 13 + gap * 0.4, y: -2 }], 17, "#fff", 3);
  disc(ctx, 62, 16, 27, 22, 0.3); ink(ctx, "#fff", 0);
  stroke(ctx, INK, 2.4, 60, 2, 72, 8); stroke(ctx, INK, 2.4, 58, 12, 70, 18);
  ctx.restore();
}
function testScene(ctx, s, g) {
  const q = testGeo(g), z = q.stage, sm = g.sm, k = q.k;
  picture(ctx, "test", z.x, z.y, z.w, z.h, (c, w, h) => {
    c.fillStyle = "#8b6fd8"; c.fillRect(0, 0, w, h); c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip();
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; poly(c, w * 0.46, h * 0.5, w * 0.46 + Math.cos(a) * h * 1.2, h * 0.5 + Math.sin(a) * h * 1.2, w * 0.46 + Math.cos(a + 0.17) * h * 1.2, h * 0.5 + Math.sin(a + 0.17) * h * 1.2); c.fillStyle = "#a58fe6"; c.fill(); }
    halftone(c, 0, 0, w, h, "rgba(40,15,110,.4)", sm ? 7 : 12, (u, v) => clamp(Math.hypot(u - 0.46, v - 0.5) * 1.5 - 0.35, 0, 1)); c.restore();
  });
  const ask = mustGuess(s), now = s._t0 && (s.phase === "go" || s.phase === "hold") ? performance.now() - s._t0 : 0;
  ctx.save(); ctx.beginPath(); ctx.rect(z.x, z.y, z.w, z.h); ctx.clip();
  if (s.mode === "ruler") {
    const got = s.phase === "trial" || s.phase === "set", d = s.phase === "go" && s._t0 ? rulerDistance(Math.max(0, now) / 1000) : got ? s.lastDistance : s.phase === "missed" ? 9 : 0;
    const w = sm ? 34 : 62, y0 = q.catchY + d * q.px, top = y0 - RULER * q.px;
    if (d < 5) {
      rr(ctx, q.cx - w / 2, top, w, RULER * q.px + 6, 4); ink(ctx, "#ffdf8a", sm ? 2 : 3);
      const step = sm ? 5 : 1;
      for (let cm = 0; cm <= 100; cm += step) {
        const y = y0 - (cm / 100) * q.px; if (y < z.y - 12 || y > z.y + z.h + 12) continue;
        const big = cm % 10 === 0, mid = cm % 5 === 0;
        stroke(ctx, INK, big ? 2.2 : 1.2, q.cx - w / 2 + 1, y, q.cx - w / 2 + w * (big ? 0.42 : mid ? 0.3 : 0.18), y);
        if (big) txt(ctx, `${cm}`, q.cx + w * 0.23, y, { size: sm ? 11 : 18, weight: 800, align: "center" });
      }
    }
    const loose = s.phase === "go" || s.phase === "missed";
    glove(ctx, q.cx - w / 2 + (sm ? 2 : 6), z.y + z.h * 0.16, k * 0.8, loose ? 22 : 4, { flip: -1, sleeve: "#fff" });
    stroke(ctx, RED, sm ? 2 : 3, z.x, q.catchY, q.cx - w / 2 - 3, q.catchY); 
    tag(ctx, got ? `${vn(d * 100, 1)} cm` : "vạch 0", z.x + (sm ? 3 : 10), q.catchY + (sm ? 12 : 24), sm ? 10 : 17, { align: "left", fill: got ? YEL : "#fff" });
    glove(ctx, q.cx + w / 2 - 3, q.catchY, k, got ? -10 : sm ? 14 : 18);
    if (got && s._caught && s._caught.t < 1.2) burst(ctx, "CHỤP!", q.cx + (sm ? 26 : 70), q.catchY - (sm ? 34 : 84), sm ? 24 : 50, { grow: ease(s._caught.t * 6), fill: SKY });
    if (s.phase === "missed") burst(ctx, "TRƯỢT!", q.cx, z.y + z.h * 0.45, sm ? 26 : 54, { fill: "#fff" });
  } else if (s.mode === "sound") {
    const y = z.y + z.h * 0.44, u = s._caught ? Math.max(0, 1 - s._caught.t) : 0;
    ctx.save(); ctx.translate(q.cx, y); ctx.rotate(calm ? 0 : Math.sin(s._clock * 40) * 0.12 * u); bell(ctx, k * 1.5); ctx.restore();
    if (u > 0) for (const f of [1, 1.35]) for (const d of [0, Math.PI]) { ctx.beginPath(); ctx.arc(q.cx, y, 96 * k * f, d - 0.5, d + 0.5); ink(ctx, null, 4 * k + 1, "#fff"); }
    block(ctx, busy(s) ? "Lắng nghe… Nhắm mắt cũng được." : "Nhớ bật loa. Chuông sẽ kêu bất ngờ.", z.x + 6, z.y + z.h * 0.8, z.w - 12, z.h * 0.18, { size: sm ? 10.5 : 18, weight: 800, align: "center", middle: true, color: "#fff" });
  } else if (s.mode === "light") {
    const lit = s.phase === "go", y = z.y + z.h * 0.46, r = 74 * k;
    stroke(ctx, INK, 9 * k, q.cx, z.y, q.cx, y - r * 1.25);
    if (lit) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.26; stroke(ctx, "#fff7c2", 9 * k, q.cx + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3, q.cx + Math.cos(a) * r * 1.68, y + Math.sin(a) * r * 1.68); }
    rr(ctx, q.cx - r * 0.42, y - r * 1.42, r * 0.84, r * 0.6, 8 * k); ink(ctx, "#8f93a8", 3); for (const f of [1.28, 1.1]) stroke(ctx, INK, 2, q.cx - r * 0.42, y - r * f, q.cx + r * 0.42, y - r * f);
    disc(ctx, q.cx, y, r); ink(ctx, lit ? "#ffe94a" : "#4d466b", 4 * k + 1);
    ctx.beginPath(); ctx.moveTo(q.cx - r * 0.3, y - r * 0.8); ctx.lineTo(q.cx - r * 0.2, y); ctx.lineTo(q.cx, y - r * 0.24); ctx.lineTo(q.cx + r * 0.2, y); ctx.lineTo(q.cx + r * 0.3, y - r * 0.8); ink(ctx, null, 3 * k + 1, lit ? RED : "#8a83a8");
    txt(ctx, lit ? "SÁNG!" : "đèn tắt", q.cx, z.y + z.h * 0.86, { size: (lit ? 40 : 24) * (sm ? 0.6 : 1), weight: 900, align: "center", color: lit ? YEL : "#fff", halo: INK });
  } else {
    const y = z.y + z.h * 0.42, r = 66 * k, w = 210 * k;
    rr(ctx, q.cx - w / 2, y - w / 2, w, w, 16 * k); ink(ctx, "#fff", 4 * k + 1); stroke(ctx, INK, 12 * k, q.cx, y + w / 2, q.cx, z.y + z.h); 
    if (s.phase === "go") { disc(ctx, q.cx, y, r); ink(ctx, YEL, 5 * k + 1); } else if (s.phase === "hold") { ctx.beginPath(); ctx.rect(q.cx - r, y - r, r * 2, r * 2); ink(ctx, "#4aa3e8", 5 * k + 1); } else txt(ctx, "?", q.cx, y + 4 * k, { size: 120 * k, weight: 900, align: "center", color: "#b9aee0" });
    const ly = z.y + z.h * 0.85, h = sm ? 20 : 40; rr(ctx, z.x + (sm ? 6 : 34), ly - h / 2, z.w - (sm ? 12 : 68), h, 8); ink(ctx, PAPER, 2);
    const c1 = z.x + z.w * (sm ? 0.13 : 0.18), c2 = z.x + z.w * (sm ? 0.54 : 0.55), i = sm ? 5 : 9, size = sm ? 10 : 17;
    disc(ctx, c1, ly, i); ink(ctx, YEL, 1.8); txt(ctx, "bấm", c1 + i * 1.7, ly + 0.5, { size, weight: 800 }); ctx.beginPath(); ctx.rect(c2 - i, ly - i, i * 2, i * 2); ink(ctx, "#4aa3e8", 1.8); txt(ctx, "để yên", c2 + i * 1.7, ly + 0.5, { size, weight: 800 });
  }
  if (busy(s) && s.phase === "waiting") { const n = Math.floor(s._clock * 3) % 3 + 1; tag(ctx, `chờ${".".repeat(n)}`, z.x + z.w - (sm ? 24 : 50), z.y + (sm ? 13 : 28), sm ? 10 : 18, { fill: YEL }); }
  ctx.restore();
  if (ask) { ctx.fillStyle = "rgba(29,24,48,.18)"; ctx.fillRect(z.x, z.y, z.w, z.h); }
  notebook(ctx, s, g, q.book);
}
/** The learner's notes: every try is a dot on the same line of time. */
function notebook(ctx, s, g, b) {
  const sm = g.sm;
  ctx.fillStyle = "#fffdf4"; ctx.fillRect(b.x, b.y, b.w, b.h);
  for (let y = b.y + (sm ? 26 : 56); y < b.y + b.h; y += sm ? 13 : 26) stroke(ctx, "rgba(70,120,200,.2)", 1, b.x, y, b.x + b.w, y);
  stroke(ctx, INK, 3, b.x, b.y, b.x, b.y + b.h);
  txt(ctx, "Sổ đo của em", b.x + b.w / 2, b.y + (sm ? 12 : 27), { size: sm ? 12.5 : 22, weight: 900, align: "center", slant: true });
  const rows = [];
  if (s.base) rows.push({ na: true, name: "Na rụt tay (phản xạ)", xs: [T.pull * 1000] });
  for (const id of [s.base, s.other, ...CUE_IDS.filter(c => c !== s.base && c !== s.other)]) if (id && s.sets[id]) rows.push({ name: CUES[id].name, xs: s.sets[id], full: true });
  if (s.trials.length && s.phase !== "set") rows.push({ name: `Đang đo: ${CUES[s.mode].name.toLowerCase()}`, xs: s.trials, open: true });
  const all = rows.flatMap(r => r.xs), max = Math.max(500, Math.ceil(Math.max(0, ...all) / 100) * 100), step = max <= 600 ? 100 : max <= 1200 ? 200 : 1000;
  const x0 = b.x + (sm ? 12 : 30), x1 = b.x + b.w - (sm ? 14 : 34), X = ms => x0 + ((x1 - x0) * ms) / max, base = b.y + b.h - (sm ? 23 : 42), top = b.y + (sm ? 22 : 50);
  for (let v = 0; v <= max; v += step) { stroke(ctx, "rgba(29,24,48,.16)", 1.2, X(v), top, X(v), base); stroke(ctx, INK, 2, X(v), base, X(v), base + (sm ? 3 : 6)); txt(ctx, vn(v / 1000, 1), X(v), base + (sm ? 9 : 17), { size: sm ? 8.5 : 14, align: "center", weight: 700 }); }
  stroke(ctx, INK, 2.6, x0, base, x1, base);
  txt(ctx, "thời gian phản ứng (s)", (x0 + x1) / 2, base + (sm ? 16.5 : 33), { size: sm ? 7.5 : 13, align: "center", weight: 600, color: "#5a5478" });
  if (!rows.length) return block(ctx, "Mỗi lần đo là một chấm ở đây. Đo vài lần mới biết em thường nhanh cỡ nào.", b.x + (sm ? 14 : 44), top, b.w - (sm ? 28 : 88), base - top, { size: sm ? 11 : 18, weight: 600, align: "center", middle: true, color: "#6d6690" });
  const h = Math.min((base - top) / rows.length, sm ? 34 : 74), r = sm ? 4 : 7.5;
  rows.forEach((row, i) => {
    const y = top + h * i + h * 0.68, y1 = y, q = stats(row.xs), m = Math.round(q.mean);
    const text = row.na ? `${row.name}: ${sec(m)}` : row.full ? `${row.name}: trung bình ${sec(m)}` : row.name;
    txt(ctx, text, x0, y - h * 0.4, { size: fitSize(ctx, text, x1 - x0, sm ? 9.5 : 15.5, 6.5, 800), weight: 800 });
    if (row.full) { rr(ctx, X(Math.max(0, q.mean - q.sd)), y - r * 1.5, Math.max(2, X(Math.min(max, q.mean + q.sd)) - X(Math.max(0, q.mean - q.sd))), r * 3, 3); ink(ctx, "rgba(255,200,51,.5)", 0); }
    if (row.na) { poly(ctx, X(m), y - r * 1.4, X(m) + r * 1.3, y, X(m), y + r * 1.4, X(m) - r * 1.3, y); ink(ctx, OUT, sm ? 1.4 : 2.2); return; }
    row.xs.forEach((t, j) => { const y = y1 + ((j % 3) - 1) * r * 0.75; disc(ctx, X(t), y, r); ink(ctx, row.open && j === row.xs.length - 1 ? YEL : "#cfe6ff", sm ? 1.2 : 2); if (!sm) txt(ctx, `${j + 1}`, X(t), y + 0.5, { size: 9, weight: 800, align: "center" }); });
    if (row.full) stroke(ctx, RED, sm ? 2.2 : 3.4, X(m), y - r * 1.9, X(m), y + r * 1.9);
  });
}
function bell(ctx, k) {
  ctx.save(); ctx.scale(k, k);
  disc(ctx, 0, 36, 9); ink(ctx, "#c98a1b", 2.6);
  ctx.beginPath(); ctx.moveTo(-40, 30); ctx.bezierCurveTo(-24, 14, -30, -34, 0, -36); ctx.bezierCurveTo(30, -34, 24, 14, 40, 30); ctx.closePath(); ink(ctx, "#ffc833", 3); ctx.fillStyle = dotted(ctx, "rgba(180,90,0,.5)", 5, 1.4); ctx.save(); ctx.clip(); ctx.fillRect(8, -40, 40, 80); ctx.restore();
  stroke(ctx, "#fff", 4, -14, -12, -17, 12); disc(ctx, 0, -40, 7); ink(ctx, "#c98a1b", 2.6); ctx.restore();
}
function cueArt(ctx, id) { // about 50 by 40 units
  if (id === "ruler") { ctx.rotate(0.5); rr(ctx, -8, -24, 16, 48, 2); ink(ctx, "#ffdf8a", 2.4); for (let y = -18; y < 24; y += 8) stroke(ctx, INK, 1.6, -7, y, y % 16 === -2 ? 3 : -1, y); }
  if (id === "light") { rr(ctx, -7, -24, 14, 12, 2); ink(ctx, "#8f93a8", 2.4); disc(ctx, 0, 3, 16); ink(ctx, "#ffe94a", 2.6); for (const x of [-1, 1]) stroke(ctx, INK, 2.6, x * 21, 3, x * 27, 3); }
  if (id === "sound") bell(ctx, 0.56);
  if (id === "choice") { disc(ctx, -13, 0, 12); ink(ctx, YEL, 2.6); ctx.beginPath(); ctx.rect(4, -11, 22, 22); ink(ctx, "#4aa3e8", 2.6); }
}
const cueSlot = (g, i) => { const sm = g.sm, x = g.strip.x + (sm ? 108 : 236), w = (g.strip.x + g.strip.w - x) / 4; return { x: x + w * (i + 0.5), y: g.strip.y + g.strip.h / 2, w: w - (sm ? 4 : 10), h: g.strip.h - (sm ? 6 : 10) }; };
function cueStrip(ctx, s, g) {
  CUE_IDS.forEach((id, i) => {
    const c = cueSlot(g, i), here = s.mode === id, sm = g.sm;
    card(ctx, c, { fill: here ? YEL : "#fff", hot: s._over?.id === id, dim: mustGuess(s) || busy(s) || (s.part === 2 && id === s.base && !s.other), sm });
    pinned(ctx, c.x, c.y - c.h * (sm ? 0.2 : 0.15), sm ? 0.52 : 1.05, q => cueArt(q, id));
    block(ctx, CUES[id].name, c.x - c.w / 2 + 2, c.y + c.h * (sm ? 0.14 : 0.2), c.w - 4, c.h * (sm ? 0.33 : 0.28), { size: sm ? 9 : 15, min: 6.5, weight: 800, lead: 1, align: "center", middle: true });
  });
}
function grabCue(s, g, p) {
  const i = CUE_IDS.findIndex((_, n) => { const c = cueSlot(g, n); return Math.abs(p.x - c.x) <= c.w / 2 && Math.abs(p.y - c.y) <= c.h / 2; });
  return i >= 0 ? { id: CUE_IDS[i], act: (st, api) => { pickCue(st, api, CUE_IDS[i]); tellHost(st, api, "mode"); } } : null;
}

// ---------- job 5: Mực the dog and the bell ----------
function dogGeo(g) {
  const k = g.main.h / 400, W = g.main.w / k, sm = g.sm, bx = sm ? 352 : 440;
  return { k, W, dog: { x: sm ? 130 : 176, y: 372 }, bowl: { x: sm ? 290 : 350, y: 372 }, mouth: { x: sm ? 210 : 264, y: 214 }, board: { x: bx, y: 14, w: W - bx - 14, h: 372 } };
}
/** Mực sits facing right; origin on the floor under him, about 300 units tall. */
function dog(ctx, { clock = 0, perk = 0, eat = 0, happy = 0 } = {}) {
  const coat = "#5a5470", wag = calm ? 0 : Math.sin(clock * (happy ? 13 : 4)) * (happy ? 16 : 7);
  limb(ctx, curve([{ x: -62, y: -40 }, { x: -108, y: -62 }, { x: -120 + wag, y: -112 }], 6), 17, coat, 3);
  ctx.beginPath(); ctx.moveTo(-10, -206); ctx.bezierCurveTo(-74, -160, -100, -60, -78, -6); ctx.lineTo(40, -6); ctx.bezierCurveTo(52, -70, 52, -150, 34, -200); ctx.closePath(); ink(ctx, coat, 3.4);
  ctx.save(); ctx.clip(); ctx.fillStyle = dotted(ctx, "rgba(29,24,48,.55)", 7, 1.9); ctx.fillRect(-110, -200, 62, 210); disc(ctx, 38, -118, 24, 52); ink(ctx, "#efe6da", 0); ctx.restore();
  disc(ctx, -42, -42, 42, 38); ink(ctx, coat, 3.2); rr(ctx, -56, -20, 78, 20, 10); ink(ctx, coat, 3.2);
  limb(ctx, [{ x: 30, y: -110 }, { x: 36, y: -14 }], 25, coat, 3.2); rr(ctx, 20, -22, 50, 22, 11); ink(ctx, "#efe6da", 3.2); stroke(ctx, INK, 2.4, 46, -12, 46, -3); stroke(ctx, INK, 2.4, 57, -12, 57, -3);
  ctx.save(); ctx.translate(16, -196); ctx.rotate(eat * 0.75); ctx.translate(0, -eat * 4); // head
  rr(ctx, -34, -12, 62, 18, 8); ink(ctx, RED, 3); disc(ctx, 14, 12, 9); ink(ctx, YEL, 2.6);
  ctx.beginPath(); ctx.moveTo(-46, -50); ctx.bezierCurveTo(-50, -104, 8, -122, 40, -96); ctx.bezierCurveTo(56, -84, 62, -74, 74, -68); ctx.bezierCurveTo(98, -62, 100, -30, 76, -22); ctx.bezierCurveTo(50, -8, -40, 6, -46, -50); ctx.closePath(); ink(ctx, coat, 3.4);
  ctx.beginPath(); ctx.moveTo(38, -58); ctx.bezierCurveTo(52, -76, 96, -72, 94, -46); ctx.bezierCurveTo(94, -22, 60, -14, 40, -26); ctx.closePath(); ink(ctx, "#efe6da", 2.6);
  disc(ctx, 86, -62, 11, 9); ink(ctx, INK, 0); disc(ctx, 83, -65, 3, 2); ink(ctx, "#fff", 0);
  stroke(ctx, INK, 3, 84, -50, 72, -30, 50, -34);
  if (happy || eat) { ctx.beginPath(); ctx.moveTo(56, -34); ctx.quadraticCurveTo(66, 0, 76, -34); ctx.closePath(); ink(ctx, "#ff8b98", 2.6); }
  disc(ctx, 32, -74, 10, 12); ink(ctx, "#fff", 2.6); disc(ctx, 35, -72, 5, 6); ink(ctx, INK, 0); stroke(ctx, INK, 3, 20, -92 - perk * 4, 36, -94 - perk * 5);
  ctx.save(); ctx.translate(-20, -88); ctx.rotate(-perk * 0.55); ctx.beginPath(); ctx.moveTo(8, -12); ctx.bezierCurveTo(-26, -18, -46, 20, -36, 54); ctx.bezierCurveTo(-30, 70, -8, 60, 0, 36); ctx.bezierCurveTo(4, 20, 14, 8, 8, -12); ctx.closePath(); ink(ctx, "#403a55", 3.4); ctx.restore();
  ctx.restore();
}
function bowl(ctx, k, full = true) {
  ctx.save(); ctx.scale(k, k);
  if (full) for (const [x, y] of [[-22, -28], [-8, -35], [8, -34], [22, -28], [0, -26]]) { disc(ctx, x, y, 11, 9); ink(ctx, "#b06a34", 2.4); }
  ctx.beginPath(); ctx.moveTo(-42, -26); ctx.lineTo(42, -26); ctx.lineTo(50, 0); ctx.lineTo(-50, 0); ctx.closePath(); ink(ctx, "#3f8fdc", 3); 
  stroke(ctx, "#fff", 4, -12, -13, 12, -13); disc(ctx, -14, -16, 4.6); ink(ctx, "#fff", 0); disc(ctx, 14, -16, 4.6); ink(ctx, "#fff", 0); disc(ctx, -14, -10, 4.6); ink(ctx, "#fff", 0); disc(ctx, 14, -10, 4.6); ink(ctx, "#fff", 0);
  ctx.restore();
}
function droplet(ctx, x, y, r) { ctx.beginPath(); ctx.moveTo(x, y - r * 1.7); ctx.bezierCurveTo(x + r * 0.4, y - r * 0.8, x + r, y - r * 0.4, x + r, y + r * 0.2); ctx.arc(x, y + r * 0.2, r, 0, Math.PI); ctx.bezierCurveTo(x - r, y - r * 0.4, x - r * 0.4, y - r * 0.8, x, y - r * 1.7); ctx.closePath(); ink(ctx, "#7fd3ff", Math.max(1.2, r * 0.28)); }
function dogScene(ctx, s, g) {
  if (s.part === 3) return sortScene(ctx, s, g);
  const q = dogGeo(g), b = g.main, sm = g.sm, f = sm ? 1.5 : 1;
  picture(ctx, "yard", b.x, b.y, b.w, b.h, (c, w, h) => {
    c.scale(h / 400, h / 400); const W = (w * 400) / h;
    c.fillStyle = "#ffb27a"; c.fillRect(0, 0, W, 400); halftone(c, 0, 0, W, 300, "rgba(225,70,50,.42)", 14, (u, v) => clamp(1 - v * 1.35, 0, 1));
    c.beginPath(); c.rect(-5, 322, W + 10, 90); ink(c, "#fff2d6", 3); for (let i = 0; i * 44 < W + 60; i++) for (const j of [0, 1]) if ((i + j) % 2) { poly(c, i * 44 - 20, 322 + j * 34, i * 44 + 24, 322 + j * 34, i * 44 + 14 - 10, 356 + j * 48, i * 44 - 44, 356 + j * 48); ink(c, "#e2574a", 0); } stroke(c, INK, 3, 0, 322, W, 322);
  });
  ctx.save(); ctx.translate(b.x, b.y); ctx.scale(q.k, q.k);
  const ringing = s._ring, eat = s._eat, e = eat ? ease(eat.t * 3) * (1 - ease((eat.t - 1.7) * 2.4)) : 0;
  if (eat) { ctx.save(); ctx.translate(q.bowl.x, q.bowl.y); bowl(ctx, 1.15, eat.t < 1.4); ctx.restore(); }
  ctx.save(); ctx.translate(q.dog.x, q.dog.y); dog(ctx, { clock: s._clock, perk: ringing ? ease(ringing.t * 5) : 0, eat: e, happy: eat ? 1 : 0 }); ctx.restore();
  // saliva
  const drops = eat && eat.t < 1.9 ? FOOD_DROPS : ringing ? ringing.drops : 0, t = eat ? eat.t : ringing?.t ?? 0;
  if (drops) for (let i = 0; i < drops; i++) { const u = (t - 0.45 - i * 0.13) / 0.55; if (u > 0 && u < 1) droplet(ctx, q.mouth.x + (i % 3) * 13 - 8 + e * 34, q.mouth.y - 34 + e * 70 + u * u * (146 - e * 60), 7 * (sm ? 1.3 : 1)); }
  if (ringing) {
    pinned(ctx, sm ? 299 : 356, sm ? 58 : 72, sm ? 0.95 : 1.15, c => { c.rotate(calm ? 0 : Math.sin(ringing.t * 26) * 0.25 * Math.max(0, 1 - ringing.t / ECHO)); bell(c, 1); });
    for (const d of [0, 1]) if (ringing.t > d * 0.2) { ctx.beginPath(); ctx.arc(sm ? 299 : 356, sm ? 58 : 72, (sm ? 50 : 62) + d * (sm ? 12 : 18), Math.PI * 0.8, Math.PI * 1.2); ink(ctx, null, 4, "#fff"); }
    const left = 1 - ringing.t / ECHO, x = sm ? 256 : 300, w = sm ? 86 : 112, oy = sm ? -20 : 0; rr(ctx, x, 128 + oy, w, 12, 6); ink(ctx, "#fff", 2.4); rr(ctx, x + 2, 130 + oy, (w - 4) * left, 8, 4); ink(ctx, OUT, 0);
    txt(ctx, sm ? "còn ngân" : "chuông còn ngân", x + w / 2, 152 + oy, { size: 13 * (sm ? 1.25 : 1), weight: 800, align: "center", halo: "#fff" });
    if (ringing.t > 0.45) tag(ctx, ringing.drops ? sm ? `${ringing.drops} giọt` : `${ringing.drops} giọt khi nghe chuông` : sm ? "0 giọt" : "không có giọt nào", q.dog.x + (sm ? -20 : 10), 30, 15 * (sm ? 1.3 : 1.1), { fill: ringing.drops ? "#bfe9ff" : "#fff" });
  } else if (eat && eat.t > 0.4 && eat.t < 1.9) tag(ctx, `${FOOD_DROPS} giọt khi ăn`, q.dog.x + 10, 30, 15 * (sm ? 1.3 : 1.1), { fill: "#bfe9ff" });
  if (s._drag?.kind === "bowl" && s._drag.moved) { disc(ctx, q.bowl.x - 20, q.bowl.y - 20, 60, 34); ctx.setLineDash([9, 8]); ink(ctx, "rgba(255,255,255,.4)", 3.4, RED); ctx.setLineDash([]); }
  dropChart(ctx, s, q.board, f);
  ctx.restore();
}
/** Drops at every ring of the bell, in the order they were rung. */
function dropChart(ctx, s, b, f) {
  rr(ctx, b.x + 4, b.y + 5, b.w, b.h, 6); ink(ctx, INK, 0); rr(ctx, b.x, b.y, b.w, b.h, 6); ink(ctx, "#fffdf4", 3);
  block(ctx, "Số giọt khi nghe chuông", b.x + 10, b.y + 6, b.w - 20, 40, { size: 17 * Math.min(f, 1.25), min: 10, weight: 900, align: "center", middle: true });
  const log = s[logKey(s)].map(readLog), x0 = b.x + 26 * f, x1 = b.x + b.w - 8, y0 = b.y + b.h - (f > 1 ? 88 : 62), y1 = b.y + 66, Y = v => y0 - ((y0 - y1) * v) / 10;
  for (const v of [0, 5, 10]) { stroke(ctx, v ? "rgba(29,24,48,.2)" : INK, v ? 1.6 : 3, x0, Y(v), x1, Y(v)); txt(ctx, `${v}`, x0 - 5, Y(v), { size: 12.5 * f, align: "right", weight: 700 }); }
  const w = (x1 - x0) / 12;
  log.forEach((r, i) => {
    const x = x0 + w * (i + 0.5), h = Math.max(3, y0 - Y(r.drops));
    ctx.beginPath(); ctx.rect(x - w * 0.36, y0 - h, w * 0.72, h); ink(ctx, r.fed ? "#7fd3ff" : "#fff", 2.2); if (!r.fed) { ctx.fillStyle = dotted(ctx, "rgba(11,140,158,.75)", 5, 1.3); ctx.fill(); }
    txt(ctx, `${r.drops}`, x, y0 - h - 9 * f, { size: 12.5 * f, weight: 800, align: "center" });
    if (r.fed) pinned(ctx, x, y0 + 22 * f, 0.2 * f, c => bowl(c, 1)); else { const q = 5 * f; stroke(ctx, RED, 2.6, x - q, y0 + 15 * f - q, x + q, y0 + 15 * f + q); stroke(ctx, RED, 2.6, x + q, y0 + 15 * f - q, x - q, y0 + 15 * f + q); }
  });
  const y = b.y + b.h - 17 * f, m = b.x + b.w / 2, size = 12.5 * (f > 1 ? 1.35 : 1);
  pinned(ctx, m - b.w * 0.36, y + 6, 0.22 * f, c => bowl(c, 1)); txt(ctx, "rồi cho ăn", m - b.w * 0.36 + 15 * f, y, { size, weight: 700 });
  stroke(ctx, RED, 2.6, m + b.w * 0.1 - 5, y - 5, m + b.w * 0.1 + 5, y + 5); stroke(ctx, RED, 2.6, m + b.w * 0.1 + 5, y - 5, m + b.w * 0.1 - 5, y + 5); txt(ctx, "không cho", m + b.w * 0.1 + 11 * f, y, { size, weight: 700 });
}
const dogSlot = (g, i) => ({ x: g.strip.x + g.strip.w * (i ? 0.75 : 0.25), y: g.strip.y + g.strip.h / 2, w: g.strip.w / 2 - (g.sm ? 7 : 20), h: g.strip.h - (g.sm ? 7 : 14) });
function dogStrip(ctx, s, g) {
  if (s.part === 3) return sortStrip(ctx, s, g);
  const sm = g.sm; trayBack(ctx, g, "#57a86b");
  ["bell", "bowl"].forEach((id, i) => {
    const c = dogSlot(g, i), held = s._drag?.kind === id && s._drag.moved, out = i ? !!s._eat : !!s._ring;
    card(ctx, c, { hot: s._over?.kind === id, sm });
    if (!held && !out) pinned(ctx, c.x - c.w * 0.3, c.y + (i ? c.h * 0.24 : c.h * 0.02), sm ? 0.5 : 0.95, q => (i ? bowl(q, 1) : bell(q, 1)));
    block(ctx, i ? "Kéo bát thức ăn tới Mực" : "Chạm để rung chuông", c.x - c.w * 0.12, c.y - c.h / 2, c.w * 0.6, c.h, { size: sm ? 11 : 18, weight: 800, middle: true });
  });
  const d = s._drag; if (d?.moved && (d.kind === "bell" || d.kind === "bowl")) s._ghost = () => pinned(ctx, d.x, d.y, sm ? 0.62 : 1.2, q => (d.kind === "bowl" ? bowl(q, 1) : bell(q, 1)));
}
function grabDog(s, g, p) {
  if (s.part === 3) { if (s.sorted >= CARDS.length || s._fly) return null; const c = sortGeo(g).card; return Math.abs(p.x - c.x) < c.w / 2 && Math.abs(p.y - c.y) < c.h / 2 ? { kind: "card" } : null; }
  const i = [0, 1].find(n => { const c = dogSlot(g, n); return Math.abs(p.x - c.x) <= c.w / 2 && Math.abs(p.y - c.y) <= c.h / 2; });
  return i === undefined ? null : { kind: i ? "bowl" : "bell" };
}
function dropDog(s, api, g, d) {
  if (d.kind === "card") {
    if (!d.moved) return say(s, "Kéo thẻ vào một trong hai chiếc giỏ nhé.");
    const q = sortGeo(g), side = [0, 1].find(i => Math.abs(d.x - q.basket[i].x) < q.basket[i].w * 0.62 && d.y > q.basket[i].y - q.basket[i].h * 1.1);
    return side === undefined ? undefined : drop(s, api, side === 0);
  }
  const up = d.y < g.strip.y;
  if (d.kind === "bell") { if (!d.moved || up) ring(s, api); return; }
  const q = dogGeo(g);
  if (!d.moved || (up && d.x < g.main.x + q.board.x * q.k)) feed(s, api); else if (up) say(s, "Đặt bát xuống trước mặt Mực nhé.");
}

// ---------- job 5, last part: two baskets ----------
function sortGeo(g) {
  const b = g.main, sm = g.sm, w = b.w * (sm ? 0.44 : 0.36), h = b.h * 0.36;
  return { card: { x: b.x + b.w / 2, y: b.y + b.h * (sm ? 0.29 : 0.29), w: sm ? 168 : 330, h: sm ? 96 : 196 }, basket: [0.25, 0.75].map(f => ({ x: b.x + b.w * (sm ? f : f * 0.9 + 0.05), y: b.y + b.h * 0.6, w, h })) };
}
function cardArt(ctx, id) { // about 90 by 60 units
  if (id === "blink") { ctx.beginPath(); ctx.moveTo(-34, 4); ctx.quadraticCurveTo(0, 30, 34, 4); ink(ctx, null, 4.5); for (const x of [-22, 0, 22]) stroke(ctx, INK, 3.4, x, 15 - Math.abs(x) * 0.12, x * 1.25, 27 - Math.abs(x) * 0.12); for (const [x, y] of [[-30, -20], [-12, -12], [6, -22], [24, -14]]) { disc(ctx, x, y, 3.4); ink(ctx, "#b98b5a", 1.8); stroke(ctx, INK, 1.8, x - 13, y - 5, x - 6, y - 3); } }
  if (id === "lemon") { ctx.beginPath(); ctx.moveTo(-34, 2); ctx.bezierCurveTo(-26, -8, -20, -24, 2, -24); ctx.bezierCurveTo(24, -24, 26, -8, 36, 0); ctx.bezierCurveTo(26, 8, 22, 26, 0, 26); ctx.bezierCurveTo(-20, 26, -26, 10, -34, 2); ctx.closePath(); ink(ctx, "#ffe34a", 3); ctx.save(); ctx.clip(); ctx.fillStyle = dotted(ctx, "rgba(190,130,0,.6)", 5, 1.3); ctx.fillRect(4, 0, 40, 40); ctx.restore(); poly(ctx, 6, -24, 26, -36, 32, -22, 18, -19); ink(ctx, "#6cc26a", 2.6); droplet(ctx, -36, 22, 6); }
  if (id === "knee") { limb(ctx, [{ x: -36, y: -14 }, { x: 6, y: -14 }, { x: 30, y: 18 }], 14, "#ffd9b5", 3); disc(ctx, 34, 24, 9, 6, 0.6); ink(ctx, "#fff", 2.6); stroke(ctx, INK, 3, 4, 22, 14, 30); stroke(ctx, INK, 3, 12, 14, 24, 32); pinned(ctx, 14, -18, 0.6, c => { c.rotate(-1.5); toolArt(c, "reflex"); }); }
  if (id === "redlight") { stroke(ctx, INK, 6, 0, 26, 0, 38); rr(ctx, -15, -34, 30, 62, 7); ink(ctx, "#4b465e", 3); disc(ctx, 0, -20, 9.5); ink(ctx, "#ff3b30", 2.4); disc(ctx, 0, -1, 7); ink(ctx, "#7d774f", 2); disc(ctx, 0, 17, 7); ink(ctx, "#4c6b55", 2); for (const x of [-1, 1]) { stroke(ctx, RED, 3, x * 22, -20, x * 31, -20); stroke(ctx, RED, 3, x * 21, -30, x * 28, -36); } }
  if (id === "cold") { for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3 + 0.52, x = Math.cos(a) * 25, y = Math.sin(a) * 25; stroke(ctx, INK, 7.5, -x, -y, x, y); } for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + 0.52; for (const d of [-0.5, 0.5]) stroke(ctx, INK, 6, Math.cos(a) * 14, Math.sin(a) * 14, Math.cos(a) * 14 + Math.cos(a + d) * 9, Math.sin(a) * 14 + Math.sin(a + d) * 9); } for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3 + 0.52, x = Math.cos(a) * 25, y = Math.sin(a) * 25; stroke(ctx, "#9fe3ff", 3.4, -x, -y, x, y); } for (const x of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x * 38, -14); ctx.quadraticCurveTo(x * 45, -7, x * 38, 0); ctx.quadraticCurveTo(x * 31, 7, x * 38, 14); ink(ctx, null, 3); } }
  if (id === "drum") { rr(ctx, -30, -12, 60, 36, 10); ink(ctx, "#d8402f", 3); disc(ctx, 0, -13, 30, 11); ink(ctx, "#fff2d6", 3); for (const x of [-18, 0, 18]) stroke(ctx, YEL, 3.4, x - 6, 4, x + 6, 18); stroke(ctx, INK, 7, 8, -20, 34, -36); stroke(ctx, "#f3cf9b", 3.4, 8, -20, 34, -36); disc(ctx, 6, -19, 5); ink(ctx, "#fff", 2.2); }
}
function sortScene(ctx, s, g) {
  const q = sortGeo(g), b = g.main, sm = g.sm, c = q.card;
  picture(ctx, "sort", b.x, b.y, b.w, b.h, (p, w, h) => { p.fillStyle = "#ffd452"; p.fillRect(0, 0, w, h); halftone(p, 0, 0, w, h, "rgba(235,90,40,.5)", sm ? 7 : 12, (u, v) => clamp(Math.abs(u - 0.5) * 1.5 - 0.1, 0, 1)); });
  const over = s._drag?.kind === "card" && s._drag.moved ? [0, 1].find(i => Math.abs(s._drag.x - q.basket[i].x) < q.basket[i].w * 0.62 && s._drag.y > q.basket[i].y - q.basket[i].h * 1.1) : -1;
  q.basket.forEach((z, i) => {
    const mine = CARDS.slice(0, s.sorted).filter(k => k.inborn === (i === 0)), grow = over === i ? 1.04 : 1;
    ctx.save(); ctx.translate(z.x, z.y); ctx.scale(grow, grow);
    mine.forEach((k, j) => { const cw = sm ? 42 : 84, ch = sm ? 32 : 62; ctx.save(); ctx.translate((j - 1) * (sm ? 44 : 92), sm ? -9 : -16); ctx.rotate((j - 1) * 0.09); rr(ctx, -cw / 2, -ch / 2, cw, ch, 5); ink(ctx, "#fff", sm ? 1.6 : 2.4); pinned(ctx, 0, 0, sm ? 0.42 : 0.8, k2 => cardArt(k2, k.id)); ctx.restore(); });
    const w = z.w / 2, h = z.h; ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(w, 0); ctx.lineTo(w * 0.86, h); ctx.lineTo(-w * 0.86, h); ctx.closePath(); ink(ctx, i ? "#c9b1f2" : "#f2b26b", 3);
    ctx.save(); ctx.clip(); ctx.fillStyle = dotted(ctx, i ? "rgba(90,40,170,.4)" : "rgba(160,80,10,.4)", 7, 1.8); ctx.fillRect(-w, h * 0.6, w * 2, h); ctx.restore();
    rr(ctx, -w - (sm ? 3 : 8), -(sm ? 6 : 12), z.w + (sm ? 6 : 16), sm ? 12 : 24, 6); ink(ctx, i ? "#e0d0fb" : "#ffd29b", 3);
    txt(ctx, i ? "Phải học mới có" : "Sinh ra đã có", 0, h * 0.38, { size: sm ? 14 : 26, weight: 900, align: "center", halo: "#fff" });
    txt(ctx, i ? "phản xạ có điều kiện" : "phản xạ không điều kiện", 0, h * 0.68, { size: sm ? 10.5 : 17, weight: 800, align: "center", halo: "#fff" });
    ctx.restore();
  });
  const k = CARDS[s.sorted];
  if (!k) return burst(ctx, "XONG!", c.x, c.y, sm ? 40 : 84, {});
  const d = s._drag?.kind === "card" && s._drag.moved ? s._drag : null, shake = s._fly && !s._fly.right && !calm ? Math.sin(s._fly.t * 40) * 8 * (1 - s._fly.t / 0.6) : 0;
  const paint = (x, y, tilt) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
    rr(ctx, -c.w / 2 + 3, -c.h / 2 + (d ? 9 : 5), c.w, c.h, sm ? 7 : 12); ctx.fillStyle = d ? "rgba(29,24,48,.4)" : INK; ctx.fill(); rr(ctx, -c.w / 2, -c.h / 2, c.w, c.h, sm ? 7 : 12); ink(ctx, "#fff", 3);
    pinned(ctx, 0, -c.h * 0.17, sm ? 0.88 : 1.75, k2 => cardArt(k2, k.id));
    block(ctx, k.text, -c.w / 2 + 6, c.h * 0.17, c.w - 12, c.h * 0.3, { size: sm ? 11.5 : 21, weight: 800, align: "center", middle: true, lead: 1.1 });
    ctx.restore();
  };
  if (d) s._ghost = () => paint(d.x, d.y, 0.05); else paint(c.x + shake, c.y, -0.015);
}
function sortStrip(ctx, s, g) {
  trayBack(ctx, g, "#57a86b");
  const sm = g.sm, w = g.strip.w / 6;
  CARDS.forEach((k, i) => { const c = { x: g.strip.x + w * (i + 0.5), y: g.strip.y + g.strip.h / 2, w: w - (sm ? 5 : 14), h: g.strip.h - (sm ? 7 : 14) }, done = i < s.sorted; card(ctx, c, { fill: done ? (k.inborn ? "#ffd29b" : "#e0d0fb") : i === s.sorted ? YEL : "#fff", sm }); if (done) { pinned(ctx, c.x, c.y - (sm ? 5 : 9), sm ? 0.46 : 0.86, q => cardArt(q, k.id)); txt(ctx, k.inborn ? "sẵn có" : "học", c.x, c.y + c.h * 0.36, { size: sm ? 8.5 : 14, weight: 800, align: "center" }); } else txt(ctx, `${i + 1}`, c.x, c.y, { size: sm ? 20 : 38, weight: 900, align: "center", color: i === s.sorted ? INK : "#c9c2dd" }); });
}

// ---------- job 6: short road or fast road? ----------
function roadGeo(g, s) {
  const b = g.main, sm = g.sm, x0 = b.x + (sm ? 40 : 96), x1 = b.x + b.w - (sm ? 34 : 84), y0 = b.y + (sm ? 26 : 56), gap = sm ? 34 : 66, r = gap / 2;
  // three rows and two bends make 1,5 m; the bare fibre uses the same scale
  const long = [], row = x1 - x0;
  for (let i = 0; i <= 20; i++) long.push({ x: x0 + (row * i) / 20, y: y0 });
  for (let i = 1; i < 12; i++) { const a = -Math.PI / 2 + (Math.PI * i) / 12; long.push({ x: x1 + Math.cos(a) * r, y: y0 + r + Math.sin(a) * r }); }
  for (let i = 0; i <= 20; i++) long.push({ x: x1 - (row * i) / 20, y: y0 + gap });
  for (let i = 1; i < 12; i++) { const a = -Math.PI / 2 - (Math.PI * i) / 12; long.push({ x: x0 + Math.cos(a) * r, y: y0 + gap + r + Math.sin(a) * r }); }
  for (let i = 0; i <= 20; i++) long.push({ x: x0 + (row * i) / 20, y: y0 + gap * 2 });
  const perM = lengthOf(long) / LONG.len, y = b.y + b.h * (sm ? 0.79 : 0.78), end = x0 + s.shortLen * perM;
  return { long, perM, x0, y, end, short: [{ x: x0, y }, { x: end, y }], gap };
}
const winnerFlag = (ctx, x, y, k, c) => { stroke(ctx, INK, 4 * k, x, y, x, y - 46 * k); poly(ctx, x, y - 46 * k, x + 34 * k, y - 36 * k, x, y - 25 * k); ink(ctx, c, 2.6 * k + 0.4); };
function roadScene(ctx, s, g) {
  if (s.part === 2) return giraffeScene(ctx, s, g);
  const b = g.main, sm = g.sm, q = roadGeo(g, s), k = sm ? 0.5 : 1, run = s._run?.race ? s._run : null, seen = s.sawRace;
  picture(ctx, "roads", b.x, b.y, b.w, b.h, (c, w, h) => { c.fillStyle = "#3f3a78"; c.fillRect(0, 0, w, h); halftone(c, 0, 0, w, h, "rgba(130,120,220,.5)", sm ? 8 : 15, (u, v) => clamp(0.9 - v * 1.1 - Math.abs(u - 0.5) * 0.5, 0, 1)); c.fillStyle = "#57509e"; c.fillRect(0, h * (sm ? 0.6 : 0.6), w, h); stroke(c, INK, 3, 0, h * 0.6, w, h * 0.6); });
  // the wrapped fibre: sleeves of myelin with gaps
  limb(ctx, q.long, 7 * k, "#ffe08a", 2.4 * k + 0.6);
  const total = lengthOf(q.long), piece = sm ? 27 : 56, n = Math.round(total / piece);
  for (let i = 0; i < n; i++) { const pts = []; for (let j = 0; j <= 6; j++) pts.push(along(q.long, (i + 0.5 + (j / 3 - 1) * (sm ? 0.17 : 0.22)) / n)); limb(ctx, pts, 19 * k, "#c9ecff", 2.6 * k + 0.4); }
  limb(ctx, q.short, 7 * k, "#ffe08a", 2.4 * k + 0.6);
  const size = sm ? 9.5 : 16;
  for (const [y, x] of [[q.long[0].y, q.x0], [q.y, q.x0]]) { disc(ctx, x - 14 * k, y, 14 * k); ink(ctx, "#f7b98c", 3 * k + 0.4); }
  txt(ctx, "da", q.x0 - 14 * k, q.long[0].y - (sm ? 15 : 30), { size, weight: 800, align: "center", color: "#fff", halo: INK });
  winnerFlag(ctx, q.long.at(-1).x + 6 * k, q.long.at(-1).y + 4 * k, k, YEL); winnerFlag(ctx, q.end + 6 * k, q.y + 4 * k, k, YEL);
  const mid = b.x + b.w / 2, tagY = q.long[0].y + q.gap * 1.5;
  tag(ctx, "Sợi có bao myelin, dài 1,5 m", mid, q.long[0].y + q.gap / 2, size, { fill: "#c9ecff" });
  tag(ctx, `Sợi trần, dài ${vn(s.shortLen)} m`, q.x0 - 10 * k, q.y + (sm ? 21 : 44), size, { fill: "#ffe08a", align: "left" });
  if (seen || run) {
    const t = run ? run.t : 9;
    const board = (x, y, align, v, time) => { const done = t >= time; tag(ctx, done ? `${v} m/s: tới nơi sau ${vn(time * 1000, 0)} ms` : `${vn(Math.min(t, time) * 1000, 0)} ms`, x, y, sm ? 9.5 : 17, { align, fill: done ? YEL : "#fff" }); };
    board(mid, tagY, "center", LONG.v, longTime()); board(b.x + b.w - (sm ? 6 : 16), q.y + (sm ? 21 : 44), "right", BARE_V, shortTime(s));
    if (run) {
      const hop = Math.min(1, t / longTime()) * n, i = Math.floor(hop), u = hop - i, a = along(q.long, Math.min(1, (i + ease(u)) / n));
      const r = sm ? 9 : 17; runner(ctx, "tin", a.x, a.y - 12 * k - Math.sin(u * Math.PI) * 12 * k, r, { dir: a.dx < 0 ? -1 : 1, clock: s._clock, still: t >= longTime() });
      const f = Math.min(1, t / shortTime(s)), z = along(q.short, f); runner(ctx, "tin", z.x, z.y - 16 * k, r, { clock: s._clock * 0.6, still: f >= 1 });
      const first = Math.min(longTime(), shortTime(s)); if (t >= first && t < first + 0.05) { const p = fibreWinner(s) === "long" ? q.long.at(-1) : { x: q.end, y: q.y }; burst(ctx, "NHẤT!", p.x - (sm ? 30 : 70), p.y - (sm ? 24 : 46), sm ? 22 : 44, { grow: ease((t - first) * 180), fill: YEL }); }
    }
  }
  if (seen && !running(s)) { disc(ctx, q.end, q.y, sm ? 10 : 15); ink(ctx, "#fff", 3); for (const d of [-1, 1]) poly(ctx, q.end + d * (sm ? 7 : 11), q.y, q.end + d * 3, q.y - (sm ? 4 : 6), q.end + d * 3, q.y + (sm ? 4 : 6)), ink(ctx, RED, 0); }
}
const trackOf = (g, part) => { const b = g.strip, sm = g.sm; return { x0: b.x + (sm ? 118 : 250), x1: b.x + b.w - (sm ? 16 : 40), y: b.y + b.h * (g.sm ? 0.6 : 0.6), lim: part === 1 ? SHORT : SPEED }; };
function roadStrip(ctx, s, g) {
  const b = g.strip, sm = g.sm, t = trackOf(g, s.part), key = s.part === 1 ? "shortLen" : "speedV", v = s[key], X = q => t.x0 + ((t.x1 - t.x0) * (q - t.lim.min)) / (t.lim.max - t.lim.min);
  const off = mustGuess(s) || (s.part === 1 && !s.sawRace), x = b.x + (sm ? 106 : 214);
  ctx.save(); if (off) ctx.globalAlpha = 0.5;
  rr(ctx, x + 2, b.y + 4, b.x + b.w - x, b.h, 8); ink(ctx, INK, 0); rr(ctx, x, b.y, b.x + b.w - x, b.h, 8); ink(ctx, "#fff", 3);
  const text = s.part === 1 ? (off ? "Đua xong thì đổi được chiều dài sợi trần" : `Kéo ngắn sợi trần lại: ngắn cỡ nào thì nó thắng? ${vn(v)} m`) : `Tốc độ dẫn của sợi thần kinh: ${v} m/s`;
  txt(ctx, text, (t.x0 + t.x1) / 2, b.y + b.h * 0.22, { size: fitSize(ctx, text, b.x + b.w - x - 12, sm ? 11.5 : 19, 7, 800), weight: 800, align: "center" });
  stroke(ctx, INK, sm ? 7 : 11, t.x0, t.y, t.x1, t.y); stroke(ctx, "#d9d2ee", sm ? 3.5 : 6, t.x0, t.y, t.x1, t.y); stroke(ctx, YEL, sm ? 3.5 : 6, t.x0, t.y, X(v), t.y);
  for (const q of s.part === 1 ? [0.1, 0.2, 0.3] : [20, 40, 60, 80, 100, 120]) { stroke(ctx, INK, 1.6, X(q), t.y + (sm ? 6 : 10), X(q), t.y + (sm ? 9 : 15)); txt(ctx, s.part === 1 ? vn(q, 1) : `${q}`, X(q), t.y + (sm ? 14 : 24), { size: sm ? 8 : 12, weight: 700, align: "center" }); }
  disc(ctx, X(v), t.y, sm ? 9 : 14); ink(ctx, YEL, 3);
  ctx.restore();
}
function grabKnob(s, g, p) {
  if (running(s) || (s.part === 1 && !s.sawRace && !mustGuess(s))) return null;
  const t = trackOf(g, s.part);
  if (p.x > t.x0 - 14 && p.x < t.x1 + 14 && Math.abs(p.y - t.y) < (g.sm ? 17 : 26)) return { kind: "knob" };
  if (s.part === 1 && s.sawRace) { const q = roadGeo(g, s); if (Math.hypot(p.x - q.end, p.y - q.y) < (g.sm ? 20 : 28)) return { kind: "end" }; }
  return null;
}
function moveKnob(s, api, g, p) {
  const t = trackOf(g, s.part), key = s.part === 1 ? "shortLen" : "speedV", d = s._drag;
  const raw = d.kind === "end" ? (p.x - roadGeo(g, s).x0) / roadGeo(g, s).perM : t.lim.min + ((p.x - t.x0) / (t.x1 - t.x0)) * (t.lim.max - t.lim.min);
  const v = clamp(Math.round(raw / t.lim.step) * t.lim.step, t.lim.min, t.lim.max), snapped = Math.round(v * 100) / 100;
  if (snapped !== s[key]) { s[key] = snapped; d.key = key; tuned(s); api.sync(); }
}

/** The giraffe lifts its foot when the order arrives. Units: 400 high, floor at 352. */
function giraffe(ctx, lift, legs) {
  const skin = "#ffc95e", spot = "#c9742c", F = 352;
  const back = (x, x2) => limb(ctx, [{ x, y: 214 }, { x: x2, y: 288 }, { x: x2 - 2, y: F - 8 }], 15, "#e0a843", 3);
  limb(ctx, curve([{ x: 92, y: 178 }, { x: 74, y: 206 }, { x: 78, y: 240 }], 6), 5, skin, 2.6); disc(ctx, 78, 246, 7, 11); ink(ctx, "#6b3d18", 2.4);
  back(124, 130); back(226, 222);
  ctx.beginPath(); ctx.moveTo(96, 184); ctx.bezierCurveTo(128, 162, 196, 160, 226, 142); ctx.bezierCurveTo(248, 116, 262, 76, 272, 44); ctx.lineTo(300, 54); ctx.bezierCurveTo(296, 104, 284, 158, 262, 206); ctx.bezierCurveTo(246, 236, 120, 240, 102, 222); ctx.bezierCurveTo(90, 210, 90, 194, 96, 184); ctx.closePath(); ink(ctx, skin, 3.2);
  ctx.save(); ctx.clip(); for (const [x, y, r] of [[118, 196, 13], [148, 216, 13], [150, 182, 12], [182, 200, 14], [212, 222, 12], [214, 176, 13], [246, 196, 12], [250, 148, 11], [268, 116, 10], [262, 84, 9], [286, 78, 8], [282, 158, 10]]) { poly(ctx, x - r, y - r * 0.4, x - r * 0.2, y - r, x + r, y - r * 0.5, x + r * 0.8, y + r * 0.7, x - r * 0.5, y + r * 0.9); ink(ctx, spot, 0); } ctx.restore();
  // head
  limb(ctx, [{ x: 282, y: 34 }, { x: 278, y: 16 }], 4, skin, 2.4); disc(ctx, 278, 13, 5); ink(ctx, "#6b3d18", 2); poly(ctx, 268, 40, 246, 34, 262, 52); ink(ctx, skin, 2.6);
  ctx.beginPath(); ctx.moveTo(266, 48); ctx.bezierCurveTo(266, 26, 296, 24, 304, 38); ctx.lineTo(336, 52); ctx.bezierCurveTo(346, 62, 338, 76, 324, 74); ctx.lineTo(288, 72); ctx.bezierCurveTo(272, 72, 266, 62, 266, 48); ctx.closePath(); ink(ctx, skin, 3); disc(ctx, 330, 62, 11, 10); ink(ctx, "#ffe6b0", 2.2); disc(ctx, 333, 58, 1.8); ink(ctx, INK, 0); disc(ctx, 298, 47, 5.4, 6.4); ink(ctx, "#fff", 2.2); disc(ctx, 300, 48, 3); ink(ctx, INK, 0); stroke(ctx, INK, 2.4, 322, 68, 330, 71, 337, 67);
  limb(ctx, [{ x: 112, y: 210 }, { x: 106, y: 286 }, { x: 104, y: F - 8 }], 17, skin, 3); 
  limb(ctx, legs, 18, skin, 3); const e = legs.at(-1); rr(ctx, e.x - 11, e.y - 3, 22, 13, 4); ink(ctx, "#6b3d18", 2.6);
}
function giraffeScene(ctx, s, g) {
  const b = g.main, sm = g.sm, k = b.h / 400, W = b.w / k, run = s._run?.step ? s._run : null, F = 352;
  picture(ctx, "savanna", b.x, b.y, b.w, b.h, (c, w, h) => {
    c.scale(h / 400, h / 400); const U = (w * 400) / h; c.fillStyle = "#8fd6f0"; c.fillRect(0, 0, U, 400); halftone(c, 0, 0, U, 330, "rgba(255,255,255,.8)", 14, (u, v) => clamp(v * 1.2 - 0.25, 0, 1));
    disc(c, (w * 400) / h - 70, 330, 90); ink(c, "#ffd452", 3); c.beginPath(); c.moveTo(-10, 322); c.bezierCurveTo(200, 300, 420, 330, 1200, 306); c.lineTo(1200, 420); c.lineTo(-10, 420); c.closePath(); ink(c, "#e8b04d", 3); c.save(); c.clip(); c.fillStyle = dotted(c, "rgba(150,80,10,.45)", 8, 2); c.fillRect(0, 366, 1200, 60); c.restore();
    for (const [x, y] of [[40, 356], [330, 378], [470, 366]]) for (const d of [-8, 0, 8]) stroke(c, "#7a8f2c", 3.4, x, y, x + d, y - 15);
  });
  ctx.save(); ctx.translate(b.x, b.y); ctx.scale(k, k);
  const v = run ? run.v : s.speedV, need = pullTime(GIRAFFE.len, v), t = run ? run.t : 0, lift = run ? ease((t - need) / 0.02) : 0, one = 2.2 / 4;
  const foot = { x: 252 - lift * 10, y: F - 10 - lift * 40 }, hipAt = { x: 246, y: 206 }, kneeAt = { x: 252 + lift * 22, y: 284 - lift * 8 };
  giraffe(ctx, lift, [hipAt, kneeAt, foot]);
  const stone = 252; poly(ctx, stone - 13, F + 12, stone - 4, F - 2, stone + 5, F + 1, stone + 14, F + 12); ink(ctx, "#8f93a8", 2.6);
  // nerves: up the leg, along the back
  const cord = curve([{ x: 110, y: 182 }, { x: 180, y: 172 }, { x: 232, y: 152 }, { x: 262, y: 108 }, { x: 280, y: 58 }], 6), root = { x: 226, y: 158 };
  limb(ctx, cord, 8, "#ffd95e", 2.4);
  const M = { x: mix(hipAt.x, kneeAt.x, 0.5), y: mix(hipAt.y, kneeAt.y, 0.5) }; disc(ctx, M.x + 5, M.y, 7 + lift * 3, 24, -0.05); ink(ctx, "#f0596a", 2.4);
  const up = curve([{ x: foot.x - 2, y: foot.y }, { x: kneeAt.x - 4, y: kneeAt.y }, { x: hipAt.x - 5, y: hipAt.y }, root], 6), out = curve([{ x: root.x + 7, y: root.y + 2 }, { x: hipAt.x + 5, y: hipAt.y - 8 }, { x: M.x + 5, y: M.y - 12 }], 6);
  nerve(ctx, up, IN, 4.4, { step: 22 }); nerve(ctx, out, OUT, 4.4, { step: 20 });
  if (run && t < need) {
    const way = Math.max(0, t) / need, r = sm ? 17 : 14, p = way < one ? along(up, way / one) : along(out, (way - one) / (1 - one));
    runner(ctx, way < one ? "tin" : "lenh", p.x + (way < one ? -4 : 6), p.y - 4, r, { dir: way < one ? -1 : 1, up: way < one, clock: s._clock, word: way < one ? "tin báo đau" : "lệnh co cơ", size: 13 * (sm ? 1.4 : 1) });
  }
  // the mouse has a much shorter road
  const quick = pullTime(MOUSE_LEN, v), hop = run ? ease((t - quick) / 0.02) : 0, mx = sm ? 372 : 400;
  ctx.save(); ctx.translate(mx, F + 8); poly(ctx, 10, 6, 15, -3, 21, -2, 26, 6); ink(ctx, "#8f93a8", 2);
  limb(ctx, curve([{ x: -24, y: -8 }, { x: -44, y: -4 }, { x: -52, y: -18 }], 5), 2.4, "#f0a3b0", 1.6); disc(ctx, -6, -14, 22, 14); ink(ctx, "#cfcbdc", 2.6); disc(ctx, 16, -19, 13, 11); ink(ctx, "#cfcbdc", 2.6); disc(ctx, 9, -31, 8); ink(ctx, "#f7c0cc", 2.4); disc(ctx, 20, -21, 2.2); ink(ctx, INK, 0); disc(ctx, 29, -17, 3); ink(ctx, "#f0596a", 1.6);
  limb(ctx, [{ x: 10, y: -7 }, { x: 18 + hop * 5, y: -hop * 13 }], 4, "#cfcbdc", 2); limb(ctx, [{ x: -14, y: -3 }, { x: -14, y: 3 }], 4, "#cfcbdc", 2); ctx.restore();
  // board: time against the limit
  const w = sm ? 270 : 316, x = W - w - 14, y = 16, h = sm ? 190 : 178, f = sm ? 1.3 : 1, xb = x + 18, wb = w - 36, X = q => xb + (wb * Math.min(q, 0.3)) / 0.3;
  rr(ctx, x + 4, y + 5, w, h, 6); ink(ctx, INK, 0); rr(ctx, x, y, w, h, 6); ink(ctx, "#fffdf4", 3);
  const shown = run ? run.t : -1, yb = [y + 58, y + 118];
  const rows = [[sm ? "Hươu: 4 m" : "Hươu, đường dây 4 m", need], [sm ? "Chuột: 0,1 m" : "Chuột, đường dây 0,1 m", quick]];
  rows.forEach(([name, time], i) => {
    const done = shown >= time || (run?.done ?? false);
    txt(ctx, name, xb, yb[i] - 32, { size: 13.5 * f, weight: 800 }); txt(ctx, done ? `${vn(time, 3)} s` : "? s", xb + wb, yb[i] - 32, { size: 15 * f, weight: 900, align: "right" });
    rr(ctx, xb, yb[i] - 18, wb, 16, 4); ink(ctx, "#ece7f7", 2); if (shown > 0) { rr(ctx, xb, yb[i] - 18, Math.max(3, X(Math.min(shown, time)) - xb), 16, 4); ink(ctx, time <= GIRAFFE.limit + 1e-9 ? "#7fd8a4" : "#ff9d8a", 2); }
  });
  for (const q of yb) stroke(ctx, RED, 3.4, X(GIRAFFE.limit), q - 23, X(GIRAFFE.limit), q + 3); stroke(ctx, RED, 3.4, X(GIRAFFE.limit), yb[1] + 2, X(GIRAFFE.limit), yb[1] + 10); txt(ctx, "hạn 0,1 s", X(GIRAFFE.limit), y + 140, { size: 13.5 * f, weight: 900, color: "#b3261c", align: "center" });
  txt(ctx, "0", xb, y + 140, { size: 12 * f, weight: 700 }); txt(ctx, "0,3 s", xb + wb, y + 140, { size: 12 * f, weight: 700, align: "right" });
  if (run?.done) txt(ctx, need <= GIRAFFE.limit + 1e-9 ? "Cơ nhận lệnh kịp!" : "Lệnh tới trễ.", x + w / 2, y + h - (sm ? 18 : 17), { size: 16 * f, weight: 900, align: "center", color: need <= GIRAFFE.limit + 1e-9 ? "#136b48" : "#b3261c" });
  ctx.restore();
}
// ---------- header, caption, buttons ----------
function instruct(s) {
  const who = patientOf(s).name;
  switch (questionKey(s)) {
    case "11": return "Kéo tay Na chạm vào quai nồi rồi nhìn các bản tin chạy trong người. Việc nào xảy ra trước?";
    case "12": return "Đường tắt ở tủy sống đã bị chặn. Kéo tay Na chạm quai nồi lần nữa và nhìn đồng hồ.";
    case "21": return !s.sawWorks ? "Kéo năm bộ phận vào năm chặng, bắt đầu từ chỗ da chạm nồi, rồi bấm Chạy thử. Sai cũng không sao: em sẽ thấy tin kẹt ở đâu."
      : "Tay rụt được rồi! Giờ rút ra một bộ phận, bộ phận nào cũng được trừ trung ương thần kinh, rồi chạy thử lại.";
    case "31": return cured(s) ? "Người này xong rồi. Gọi người tiếp theo nhé." : tested(s).length ? `Thử tiếp, hoặc nếu đã chắc thì kéo băng dán vào chỗ hỏng: A, B, C hay D. (Xong ${curedCount(s)}/3 người)` : `${who}: “${patientOf(s).say}” Kéo một dụng cụ lên người bệnh để thử.`;
    case "41": case "42": return cueHelp(s);
    case "51": return !s.logA.length ? "Rung chuông trước xem Mực có chảy nước bọt không. Muốn cho ăn thì kéo bát lại gần Mực khi chuông còn ngân."
      : bellDrops(s) >= 5 ? "Mực có vẻ đã quen. Rung chuông mà đừng cho ăn, xem chuông một mình có làm Mực chảy nước bọt không." : "Rung chuông rồi cho ăn ngay khi chuông còn ngân. Lặp lại vài lần, nhìn số giọt nước bọt khi nghe chuông.";
    case "52": return "Rung chuông nhiều lần mà không cho ăn. Nhìn số giọt nước bọt thay đổi trên bảng.";
    case "53": return "Phản xạ này sinh ra đã có hay phải học mới có? Kéo thẻ vào một trong hai chiếc giỏ.";
    case "61": return "Bấm Xuất phát để hai sợi cùng đưa tin.";
    default: return "Tính trước nhé: tin phải đi hết 4 m trong 0,1 s. Kéo núm để chọn tốc độ dẫn, rồi bấm Giẫm thử.";
  }
}
function cueHelp(s) {
  const n = `Lần ${Math.min(s.trials.length + 1, s.setSize)}/${s.setSize}. `;
  const key = "bấm vào tranh hoặc nhấn phím cách";
  switch (s.phase) {
    case "waiting": case "go": case "hold": return { ruler: "Nhìn thước! Nó sẽ rơi bất ngờ, thấy rơi thì bấm ngay.", light: "Nhìn đèn! Đèn sáng thì bấm ngay.", sound: "Lắng nghe! Chuông kêu thì bấm ngay.", choice: "Hình tròn: bấm ngay. Hình vuông: để yên." }[s.mode];
    case "false": return `${n}Bấm sớm quá: ${s._early ? "tay bấm trước khi kịp nhận ra tín hiệu" : "tín hiệu chưa có"}. Lần đó là đoán mò nên không tính. Làm lại nhé.`;
    case "fooled": return `${n}Đó là hình vuông mà! Lần đó không tính. Làm lại nhé.`;
    case "kept": return `${n}Giỏi, hình vuông nên để yên. Lần này không đo, sang lần sau.`;
    case "slow": return `${n}Lâu quá nên lần đó không tính. Làm lại nhé.`;
    case "missed": return `${n}Thước rơi qua mất rồi, không sao cả! Thử lại, hoặc đổi sang Đèn sáng: đèn chờ em lâu hơn.`;
    case "trial": return s.mode === "ruler" ? `Thước rơi ${vn(s.lastDistance * 100, 1)} cm, tức là t = √(2d : g) = ${sec(s.lastRt)}. Đo tiếp lần ${s.trials.length + 1}/${s.setSize}.` : `Lần vừa rồi: ${sec(s.lastRt)}. Đo tiếp lần ${s.trials.length + 1}/${s.setSize}.`;
    default: return `Bấm Sẵn sàng, rồi chờ. Có tín hiệu thì ${key} thật nhanh. Đo ${s.setSize} lần rồi lấy trung bình.`;
  }
}
function caption(s) {
  if (mustGuess(s)) return questionOf(s).ask;
  if (s._msg) return s._msg;
  if (busy(s) && s.job === 4) return cueHelp(s);
  if (partDone(s)) {
    if (s.job === 4 && (s.phase !== "set" && s.phase !== "idle" || s.part === 2 && !compared(s))) return cueHelp(s);
    if (s.job === 3 && !cured(s)) return instruct(s);
    return s.job === 6 && s.part === 2 ? giraffeText(s) : verdict(s);
  }
  return instruct(s);
}
const cuts = (s, g) => { // tabs, part buttons, guesses, next
  const out = [], sm = g.sm;
  const size = sm ? 21 : 38, gap = sm ? 3 : 8;
  for (let i = 1; i <= 6; i++) out.push({ id: `job${i}`, job: i, x: g.w - g.pad - (7 - i) * (size + gap) + gap, y: (g.head - size) / 2, w: size, h: size });
  const parts = JOBS[s.job].parts;
  if (parts > 1) for (let i = 1; i <= parts; i++) { const w = sm ? 17 : 30; out.push({ id: `part${i}`, part: i, x: out[0].x - (sm ? 6 : 16) - (parts - i + 1) * (w + (sm ? 2 : 5)), y: g.head / 2 - (sm ? 8.5 : 13), w, h: sm ? 17 : 26 }); }
  const c = g.cap;
  if (mustGuess(s)) {
    const gp = sm ? 4 : 10, w = (c.w - gp * 2 - (sm ? 8 : 24)) / 3, h = sm ? 29 : 42;
    questionOf(s).options.forEach((text, i) => out.push({ id: `guess${i + 1}`, guess: i + 1, text, x: c.x + (sm ? 4 : 12) + i * (w + gp), y: c.y + c.h - h - (sm ? 4 : 9), w, h }));
  } else if (partDone(s) && nextStop(s) && !(s.job === 4 && busy(s))) {
    const w = sm ? 74 : 138, h = sm ? 19 : 32;
    out.push({ id: "next", text: s.part < JOBS[s.job].parts ? "Câu tiếp ▸" : "Tập tiếp ▸", x: c.x + c.w - w - (sm ? 4 : 10), y: c.y + c.h - h - (sm ? 4 : 9), w, h });
  }
  if (s.job === 3 && cured(s) && !mustGuess(s) && !partDone(s)) { const w = sm ? 80 : 150, h = sm ? 19 : 32; out.push({ id: "patient", text: "Người tiếp ▸", x: c.x + c.w - w - (sm ? 4 : 10), y: c.y + c.h - h - (sm ? 4 : 9), w, h }); }
  const m = mainButton(s, g);
  if (m) out.push({ ...m, main: true });
  if (s.job === 1 && s._paceBox) out.push({ id: "pace", ...s._paceBox });
  return out;
};
function mainButton(s, g) {
  const b = g.strip, sm = g.sm;
  if (s.job === 2) { const w = sm ? 78 : 146, h = sm ? 25 : 44; return { id: "run", text: "▶ Chạy thử", x: g.main.x + g.main.w * 0.5 - w / 2 - (sm ? 22 : 60), y: g.main.y + g.main.h / 2 - h / 2, w, h, off: mustGuess(s) || running(s) }; }
  if (s.job === 4) { const w = sm ? 104 : 220; return { id: "ready", text: busy(s) ? "BẤM!" : s.phase === "set" ? "Đo loạt nữa" : "Sẵn sàng", x: b.x, y: b.y + (sm ? 8 : 18), w, h: b.h - (sm ? 14 : 34), off: mustGuess(s) }; }
  if (s.job === 6) { const w = sm ? 98 : 200; return { id: s.part === 1 ? "race" : "step", text: s.part === 1 ? "Xuất phát!" : "Giẫm thử", x: b.x, y: b.y + (sm ? 8 : 18), w, h: b.h - (sm ? 14 : 34), off: mustGuess(s) || running(s) }; }
  return null;
}
const inside = (b, p, m = 0) => p.x >= b.x - m && p.x <= b.x + b.w + m && p.y >= b.y - m && p.y <= b.y + b.h + m;

function drawHeader(ctx, s, g, list) {
  const sm = g.sm, h = g.head;
  picture(ctx, "mast", 0, 0, g.w, h + 6, (q, w) => {
    q.fillStyle = INK; q.fillRect(0, h, w, sm ? 2 : 3); q.fillStyle = RED; q.fillRect(0, 0, w, h);
    halftone(q, 0, 0, w, h, "rgba(130,10,30,.5)", sm ? 6 : 9, (u, v) => clamp(u * 0.7 + v * 0.55 - 0.35, 0, 1));
  });
  const tw = sm ? 41 : 96;
  poly(ctx, 0, 0, tw + (sm ? 5 : 12), 0, tw, h, 0, h); ink(ctx, YEL, sm ? 1.8 : 3);
  txt(ctx, `TẬP ${s.job}`, tw * 0.49, h / 2 + 0.5, { size: sm ? 11 : 24, weight: 900, align: "center", slant: true });
  const limit = (list.find(b => b.part) ?? list[0]).x - tw - (sm ? 14 : 42);
  const title = sm || limit < widthOf(ctx, JOBS[s.job].long, 20, 900) ? JOBS[s.job].title : JOBS[s.job].long;
  txt(ctx, title, tw + (sm ? 9 : 24), h / 2 + 0.5, { size: fitSize(ctx, title, limit, sm ? 14 : 28, 8, 900), weight: 900, slant: true, color: "#fff", halo: INK });
  for (const b of list) {
    if (b.job) {
      const on = b.job === s.job, done = jobDone(s, b.job);
      ctx.save(); ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.rotate((b.job % 2 ? -1 : 1) * 0.05); if (s._hover === b.id && !on) ctx.scale(1.07, 1.07);
      rr(ctx, -b.w / 2, -b.h / 2, b.w, b.h, sm ? 4 : 6); ink(ctx, on ? YEL : done ? MINT : "#fff", on ? (sm ? 2.6 : 4) : sm ? 1.6 : 2.4);
      txt(ctx, `${b.job}`, 0, 0.5, { size: b.h * 0.6, weight: 900, align: "center" });
      if (done) { disc(ctx, b.w * 0.42, -b.h * 0.36, sm ? 5.5 : 9); ink(ctx, "#1f9d6b", sm ? 1.3 : 2); stroke(ctx, "#fff", sm ? 1.5 : 2.4, b.w * 0.42 - (sm ? 2.4 : 4), -b.h * 0.36, b.w * 0.42 - 0.6, -b.h * 0.36 + (sm ? 2.2 : 3.6), b.w * 0.42 + (sm ? 2.6 : 4.4), -b.h * 0.36 - (sm ? 2.2 : 3.6)); }
      ctx.restore();
    }
    if (b.part) {
      const on = b.part === s.part, done = partDone(s, s.job, b.part);
      rr(ctx, b.x, b.y, b.w, b.h, b.h / 2); ink(ctx, on ? "#fff" : "rgba(255,255,255,.35)", on ? (sm ? 1.8 : 2.6) : 1.2);
      txt(ctx, done ? "✓" : `${"abc"[b.part - 1]}`, b.x + b.w / 2, b.y + b.h / 2, { size: b.h * 0.66, align: "center", weight: 900 });
    }
  }
}
function drawCaption(ctx, s, g, list) {
  const c = g.cap, sm = g.sm, asking = mustGuess(s);
  const shake = s._nudge > 0 && !calm ? Math.sin(s._nudge * 40) * 5 * s._nudge : 0;
  ctx.save(); ctx.translate(shake, 0);
  ctx.fillStyle = INK; ctx.fillRect(c.x + 3, c.y + 4, c.w, c.h);
  ctx.beginPath(); ctx.rect(c.x, c.y, c.w, c.h); ink(ctx, asking ? "#ffe58a" : PAPER, 3);
  const next = list.find(b => b.id === "next" || b.id === "patient"), guessed = guessOf(s) > 0 && !asking;
  const lowRow = asking ? (sm ? 34 : 53) : guessed || next ? (sm ? 22 : 38) : 0;
  const px = sm ? 6 : 14, py = sm ? 3 : 8;
  block(ctx, caption(s), c.x + px, c.y + py, c.w - px * 2, c.h - lowRow - py - (lowRow ? 0 : py), { size: sm ? 12 : 19, min: sm ? 7.5 : 12, weight: 700, lead: 1.2, middle: true });
  if (guessed) {
    const q = questionOf(s), right = q.right && partDone(s) ? (guessOf(s) === q.right ? 1 : -1) : 0, size = sm ? 9 : 14;
    const max = (next ? next.x : c.x + c.w) - c.x - px * 2 - size * 2;
    let text = `Em đoán: ${q.options[guessOf(s) - 1]}`;
    while (widthOf(ctx, text, size, 700) > max) text = `${text.replace(/…$/, "").slice(0, -1)}…`;
    const y = c.y + c.h - (sm ? 12.5 : 24), w = tag(ctx, text, c.x + px, y, size, { align: "left", fill: right > 0 ? "#c8f2da" : right < 0 ? "#ffd3cc" : "#fff", edge: sm ? 1.2 : 1.8 });
    if (right) { const x = c.x + px + w + size * 0.9; disc(ctx, x, y, size * 0.72); ink(ctx, right > 0 ? "#1f9d6b" : RED, 1.4); if (right > 0) stroke(ctx, "#fff", size * 0.17, x - size * 0.32, y, x - size * 0.06, y + size * 0.28, x + size * 0.36, y - size * 0.26); else { stroke(ctx, "#fff", size * 0.17, x - size * 0.27, y - size * 0.27, x + size * 0.27, y + size * 0.27); stroke(ctx, "#fff", size * 0.17, x + size * 0.27, y - size * 0.27, x - size * 0.27, y + size * 0.27); } }
  }
  for (const b of list) if (b.guess || b.id === "next" || b.id === "patient") pushButton(ctx, s, g, b, b.guess ? "#fff" : MINT, sm ? 11 : 16);
  ctx.restore();
}
function pushButton(ctx, s, g, b, fill, size, color = INK) {
  const sm = g.sm, lift = s._hover === b.id && !b.off ? 1.5 : 0;
  ctx.save(); if (b.off) ctx.globalAlpha = 0.5;
  rr(ctx, b.x + 2, b.y + (sm ? 2.5 : 4), b.w, b.h, sm ? 7 : 10); ink(ctx, INK, 0);
  rr(ctx, b.x, b.y - lift, b.w, b.h, sm ? 7 : 10); ink(ctx, fill, sm ? 1.8 : 2.6);
  block(ctx, b.text, b.x + 4, b.y - lift, b.w - 8, b.h, { size, min: 7.5, weight: 800, lead: 1.08, align: "center", middle: true, color });
  ctx.restore();
}

function footnote(s, g) {
  const sm = g.sm;
  switch (s.job) {
    case 1: return sm ? "Số minh họa, tay người lớn. Chưa tính lúc da nóng lên và cơ kéo tay. Hình không theo tỉ lệ." : "Số minh họa cho tay người lớn: tin nóng chạy 15 m/s, lệnh tới cơ chạy 60 m/s. Chưa tính lúc da nóng lên và lúc cơ kéo tay. Tin thật là xung thần kinh, không có hình dạng.";
    case 2: return sm ? "Hình không theo tỉ lệ. Cảm giác vào tủy sống phía lưng, lệnh ra phía bụng." : "Hình không theo tỉ lệ. Rễ cảm giác vào tủy sống ở phía lưng, rễ vận động ra ở phía bụng. Trong tủy sống, tin còn đi qua nơron trung gian.";
    case 3: return sm ? "Đã rút gọn: mỗi người chỉ hỏng một chỗ. Khám thật phải do bác sĩ làm." : "Đã rút gọn: mỗi người chỉ hỏng hẳn một chỗ, phần tủy sống lo phản xạ gõ gối còn tốt ở cả bốn người. Khám và kết luận bệnh thật phải do bác sĩ làm.";
    case 4: return sm ? "Màn hình, loa, chuột làm số lớn thêm vài phần trăm giây. Để chơi, không phải để khám sức khỏe." : "Màn hình, loa và chuột làm số đo lớn thêm vài phần trăm giây, có máy hơn 0,1 s. Con số này để so em với chính em, không nói gì về sức khỏe. g = 9,8 m/s².";
    case 5: return s.part === 3 ? "Dừng khi thấy đèn đỏ là do học mà có; não vẫn tham gia quyết định." : sm ? "Số giọt là số minh họa. Chó thật cần tập nhiều lần hơn." : "Số giọt nước bọt là số minh họa; chó thật cần tập nhiều lần hơn. Mực được cho ăn đủ bữa, không bị bỏ đói.";
    default: return s.part === 1 ? (sm ? "Hai sợi vẽ đúng tỉ lệ dài. Tốc độ là số tiêu biểu." : "Hai sợi vẽ đúng tỉ lệ chiều dài. Tốc độ là số tiêu biểu: sợi có bao myelin 50 – 120 m/s, sợi trần 0,5 – 2 m/s. Tín hiệu điện trong dây đồng còn nhanh hơn thế hàng triệu lần.") : sm ? "Số minh họa. Hươu, chuột không vẽ cùng tỉ lệ." : "Quãng 4 m và 0,1 m là số minh họa; hươu và chuột không vẽ cùng tỉ lệ. Ở động vật, sợi nhanh nhất dẫn khoảng 120 m/s.";
  }
}
function drawParty(ctx, s, g) {
  const p = s._party;
  if (!p || p.t > 2.2 || calm) return;
  for (let i = 0; i < 44; i++) {
    const a = -Math.PI * (0.08 + 0.84 * rnd(i, 1)), v = (g.sm ? 130 : 300) * (0.5 + rnd(i, 2));
    const x = g.w / 2 + Math.cos(a) * v * p.t * 1.3, y = g.main.y + g.main.h * 0.55 + Math.sin(a) * v * p.t + 300 * p.t * p.t * (g.sm ? 0.45 : 1);
    ctx.save(); ctx.globalAlpha = clamp(2.2 - p.t, 0, 1); ctx.translate(x, y); ctx.rotate(p.t * 5 + i);
    ctx.beginPath(); if (i % 3) ctx.rect(-4, -3, g.sm ? 6 : 10, g.sm ? 4 : 7); else ctx.arc(0, 0, g.sm ? 3 : 5, 0, TAU);
    ink(ctx, [YEL, "#fff", SKY, MINT, "#f28aa0"][i % 5], 1.6); ctx.restore();
  }
}

// ---------- what the learner does; the scene and the panel both come here ----------
const running = s => !!s._run && !s._run.done;
const say = (s, text) => { s._msg = text; };
const mustFirst = s => { s._msg = ""; s._nudge = 1; };
const tellHost = (s, api, key) => { api.sync(); api.emit("param", { key, value: s[key] }, "param"); };

/** Run f and report what it finished: the part (guess right?) and the whole job. Restored states never come here. */
function achieve(s, api, f) {
  const part = partDone(s), job = jobDone(s, s.job);
  f();
  if (part || !partDone(s)) return;
  s._party = { t: 0 };
  const q = questionOf(s), won = (s._won ??= {}), first = k => (won[k] ? false : (won[k] = true)); // "do it again" does not score twice
  if (q && q.right === guessOf(s) && first(questionKey(s))) api.emit("guess-right", { job: s.job, part: s.part }, "goal");
  if (!job && jobDone(s, s.job) && first(s.job)) api.emit("job-done", { job: s.job }, "goal");
}
/** Leave whatever is on the stage. */
function clear(s) { s._run = null; s._msg = ""; s._show = null; s._ring = null; s._eat = null; s._party = null; s._drag = null; s._fly = null; }
function visit(s, job, part) { goTo(s, job, part); clear(s); }
function choose(s, n) { if (guessLocked(s) && guessOf(s)) return; s[guessKey(s)] = n; s._msg = ""; }

function touchPot(s, api) {
  if (mustGuess(s)) return mustFirst(s);
  if (running(s)) return;
  s._msg = "";
  s._run = { road: s.part === 2 ? "asked" : "reflex", t: 0 };
  api.sync();
  api.emit("hand-touched", { road: s.part }, "action");
}
function finishTouch(s, api) {
  const asked = s.part === 2;
  api.emit("reflex-timed", { road: s.part, muscle: Math.round((asked ? T.asked : T.pull) * 1000), pain: Math.round(T.hurt * 1000) }, "result");
  achieve(s, api, () => { if (asked) s.sawAsked = true; else s.sawReal = true; });
  s._tip = null; s._run = null;
  api.sync();
}

function putPart(s, api, part, socket) {
  if (mustGuess(s)) return mustFirst(s);
  if (running(s) || !place(s, part, socket)) return;
  s._msg = ""; s._run = null; s._bump = { part, t: 0 };
  api.sync();
  api.emit("part-placed", { part: COMPONENTS.indexOf(part) + 1, socket }, "action");
}
function tryLine(s, api) {
  if (mustGuess(s)) return mustFirst(s);
  if (running(s)) return;
  s._msg = "";
  s._run = { line: runArc(s), t: 0, end: 0 };
  s._run.end = 0.5 + Math.min(4, s._run.line.passed) * 0.75;
  api.sync();
}
function finishLine(s, api) {
  const r = s._run.line, before = s.sawWorks;
  achieve(s, api, () => {
    noteArc(s, r);
    api.emit("arc-run", { passed: r.passed, works: r.ok ? 1 : 0, missing: socketsOf(s).filter(q => !q).length }, "result");
    if (r.ok && !before) api.emit("arc-ordered", { attempts: s.orderAttempts }, "goal");
  });
  s._run.done = true;
  if (!partDone(s) || !r.ok && !r.gap) say(s, r.ok ? "" : r.text + (r.gap === "centre" ? " Còn thiếu một bộ phận khác thì sao?" : ""));
  api.sync();
}

function useTool(s, api, test) {
  if (mustGuess(s)) return mustFirst(s);
  if (s._show && s._show.t < 0.9) return;
  const ok = examine(s, test), t = TESTS[test];
  s._show = { test, ok, t: 0 };
  say(s, `${t.name}: ${ok ? t.yes : t.no}. Đủ bằng chứng chưa? Thử tiếp, hoặc kéo băng dán vào chỗ em nghi là hỏng.`);
  if (cured(s)) say(s, "");
  api.sync();
  api.emit("patient-tested", { patient: s.patient, test: TEST_IDS.indexOf(test) + 1, works: ok ? 1 : 0 }, "result");
}
function decide(s, api, site) {
  if (mustGuess(s)) return mustFirst(s);
  if (cured(s)) return;
  let r;
  achieve(s, api, () => {
    r = accuse(s, site);
    api.emit("diagnosis", { patient: s.patient, site: SITES.indexOf(site) + 1, tests: tested(s).length, solved: r.verdict === "solved" ? 1 : 0 }, "result");
  });
  s._stuck = { site, t: 0, ok: r.verdict === "solved" };
  s._show = s._stuck.ok ? { test: TEST_IDS.find(id => !works(site, id)), ok: false, t: 0 } : null; // now the road may be shown
  say(s, s._stuck.ok && partDone(s) && s.patient < 4 ? `Đúng, hỏng ở ${SITE_INFO[site].tag}! ${verdict(s)}` : r.text);
  api.sync();
}
function callPatient(s, n) { pickPatient(s, n); clear(s); s._stuck = null; }

// The learner's own time: input time stamps against the moment the picture (or the sound) came out.
let stamp = 0;
function ready(s, api) {
  if (mustGuess(s)) return mustFirst(s);
  if (busy(s)) return;
  if (s.mode === "sound" && !openAudio()) { say(s, "Máy này không phát được âm thanh. Em chọn tín hiệu khác nhé."); return api.sync(); }
  s._msg = "";
  startTrial(s);
  s._goAt = performance.now() + s.waitUntil * 1000;
  s._t0 = 0; s._caught = null;
  api.sync();
  api.emit("trial-start", { signal: CUE_IDS.indexOf(s.mode) + 1 }, "action");
}
function press(s, api, when) {
  if (!busy(s)) return;
  const at = when > 0 && when <= performance.now() + 5 ? when : performance.now();
  const rt = s.phase === "waiting" || !s._t0 ? 0 : at - s._t0;
  const phase = s.phase;
  achieve(s, api, () => note(s, api, tap(s, rt), phase));
  api.sync();
}
function note(s, api, kind, phase) {
  if (kind === "false-start") { s._early = phase === "go"; api.emit("false-start", { falseStarts: s.falseStarts }, "action"); }
  if (kind === "missed") missed(s, api);
  if (kind === "valid") {
    s._caught = { t: 0 };
    api.emit("trial", { reactionTime: Math.round(s.lastRt), distance: s.mode === "ruler" ? Math.round(s.lastDistance * 1000) / 10 : 0, signal: CUE_IDS.indexOf(s.mode) + 1 }, "result");
    if (s.phase === "set") { const q = stats(s.trials); api.emit("trial-set", { count: q.n, mean: Math.round(q.mean), sd: Math.round(q.sd), falseStarts: s.falseStarts, signal: CUE_IDS.indexOf(s.mode) + 1 }, "result"); }
  }
}
function missed(s, api) { api.emit("trial-missed", { limit: Math.round(s.mode === "ruler" ? rulerTime(RULER) * 1000 : MAX_RT) }, "action"); }
function pickCue(s, api, mode) {
  if (busy(s)) return;
  if (s.part === 2 && mode === s.base && !s.other) { say(s, `${CUES[mode].name} thì em đo rồi. Chọn một tín hiệu khác để so sánh.`); if (s.mode === s.base) setCue(s, s.base === "choice" ? "light" : "choice"); return; }
  setCue(s, mode);
  if (s.part === 2 && !compared(s)) s.g42 = 0; // another question now
  s._msg = ""; s._caught = null;
}

let audio = null;
function openAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  audio ??= new Ctx(); audio.resume?.();
  return audio;
}
/** Ring now. Returns the time (performance clock, ms) at which the sound leaves the machine. */
function chime(loud = 0.25) {
  const c = openAudio();
  if (!c) return performance.now();
  const at = c.currentTime + 0.01;
  for (const [k, v] of [[1, 1], [2.76, 0.35], [5.4, 0.12]]) {
    const o = c.createOscillator(), q = c.createGain();
    o.frequency.value = 880 * k; q.gain.setValueAtTime(loud * v, at); q.gain.exponentialRampToValueAtTime(0.0001, at + 1 / k);
    o.connect(q).connect(c.destination); o.start(at); o.stop(at + 1.1 / k);
  }
  return performance.now() + ((at - c.currentTime) + (c.outputLatency || c.baseLatency || 0)) * 1000;
}

const ECHO = 4; // s, how long the bell can still be heard
function endEcho(s, api, kind) {
  if (!s._ring) return;
  s._ring = null;
  achieve(s, api, () => {
    const r = dogTrial(s, kind);
    api.emit("dog-trial", { kind: kind === "pair" ? 2 : 1, bellDrops: r.bell, foodDrops: r.food }, "result");
  });
  api.sync();
}
function ring(s, api) {
  if (mustGuess(s)) return mustFirst(s);
  endEcho(s, api, "bell");
  s._msg = ""; s._eat = null;
  s._ring = { t: 0, drops: bellDrops(s) };
  if (s.sound) chime(0.12);
  api.sync();
}
function feed(s, api) {
  if (mustGuess(s)) return mustFirst(s);
  if (s._eat && s._eat.t < 0.8) return;
  s._msg = "";
  if (s._ring) endEcho(s, api, "pair");
  else {
    dogTrial(s, "food");
    say(s, "Thức ăn chạm lưỡi là nước bọt chảy ngay, chẳng cần chuông. Phản xạ này sinh ra đã có.");
    api.emit("dog-trial", { kind: 3, bellDrops: 0, foodDrops: FOOD_DROPS }, "result");
  }
  s._eat = { t: 0 };
  api.sync();
}
function drop(s, api, inborn) {
  let r;
  achieve(s, api, () => {
    r = sortCard(s, inborn);
    if (r) api.emit("card-sorted", { card: CARDS.indexOf(r.card) + 1, right: r.right ? 1 : 0 }, "action");
  });
  if (!r) return;
  say(s, r.right ? (partDone(s) ? "" : `Đúng! ${r.card.why}`) : `Thẻ quay lại rồi. ${r.card.why}`);
  s._fly = { t: 0, right: r.right, inborn };
  api.sync();
}

function race(s, api) {
  if (mustGuess(s)) return mustFirst(s);
  if (running(s)) return;
  s._msg = ""; s._run = { race: true, t: 0 };
  api.sync();
}
function finishRace(s, api) {
  s._run.done = true;
  achieve(s, api, () => {
    s.sawRace = true;
    api.emit("fibre-raced", { shortLength: s.shortLen, shortTime: Math.round(shortTime(s) * 1000), longTime: Math.round(longTime() * 1000), shortWins: fibreWinner(s) === "short" ? 1 : 0 }, "result");
  });
  api.sync();
}
function stepOn(s, api) {
  if (mustGuess(s)) return mustFirst(s);
  if (running(s)) return;
  s._msg = ""; s._run = { step: true, v: s.speedV, t: 0 };
  api.sync();
}
function finishStep(s, api) {
  s._run.done = true;
  achieve(s, api, () => {
    s.tried = Math.min(999, s.tried + 1);
    if (inTime(s.speedV)) s.sawInTime = true;
    api.emit("giraffe-tested", { speed: s.speedV, time: Math.round(pullTime(GIRAFFE.len, s.speedV) * 1000), inTime: inTime(s.speedV) ? 1 : 0 }, "result");
  });
  say(s, giraffeText(s));
  api.sync();
}
/** A slider of job 6 moved: what was shown belongs to the old value. */
function tuned(s) { s._run = null; s._msg = ""; }

function pressButton(s, api, b) {
  if (b.job) { visit(s, b.job, 1); return tellHost(s, api, "job"); }
  if (b.part) { visit(s, s.job, b.part); return tellHost(s, api, "part"); }
  if (b.guess) { choose(s, b.guess); api.sync(); api.emit("param", { key: guessKey(s), value: guessOf(s) }, "param"); return; }
  if (b.id === "next") { const job = s.job; visit(s, ...nextStop(s)); return tellHost(s, api, s.job === job ? "part" : "job"); }
  if (b.id === "patient") { callPatient(s, [1, 2, 3].find(n => !s[curedKey(n)]) ?? 4); return tellHost(s, api, "patient"); }
  if (b.off && !mustGuess(s)) return;
  if (b.id === "pace") { if (running(s)) return; s.slow = PACES[(PACES.indexOf(s.slow) + 1) % PACES.length]; return tellHost(s, api, "slow"); }
  if (b.id === "run") return tryLine(s, api);
  if (b.id === "ready") return ready(s, api);
  if (b.id === "race") return race(s, api);
  if (b.id === "step") return stepOn(s, api);
}

// ---------- scenes and hands of each job ----------
const SCENES = { 1: kitchenScene, 2: lineScene, 3: clinicScene, 4: testScene, 5: dogScene, 6: roadScene };
const STRIPS = { 1: storyStrip, 2: partStrip, 3: toolStrip, 4: cueStrip, 5: dogStrip, 6: roadStrip };
const GRABS = { 1: grabHand, 2: grabPart, 3: grabTool, 4: grabCue, 5: grabDog, 6: grabKnob };
const DROPS = { 1: dropHand, 2: dropPart, 3: dropTool, 4: () => {}, 5: dropDog, 6: (s, api, g, d) => { if (d.key) tellHost(s, api, d.key); } };
const MOVES = { 1: moveHand, 6: moveKnob };

function grabHand(s, g, p) {
  const q = kitchenGeo(g), u = toUnits(g, q, p), tip = s._tipNow ?? q.rest;
  return !running(s) && Math.hypot(u.x - tip.x + 14, u.y - tip.y) < (g.sm ? 46 : 38) ? { kind: "hand", ux: tip.x, uy: tip.y, ox: u.x - tip.x, oy: u.y - tip.y } : null;
}
function moveHand(s, api, g, p) {
  const q = kitchenGeo(g), u = toUnits(g, q, p), d = s._drag;
  d.ux = u.x - d.ox; d.uy = u.y - d.oy;
  const tip = fingertip(s, q);
  if (Math.hypot(tip.x - q.handle.x, tip.y - q.handle.y) < 17) { s._drag = null; touchPot(s, api); }
}
function dropHand(s, api, g, d) {
  if (!d.moved) return touchPot(s, api); // a tap on the hand sends it to the pot
  s._tip = { x: d.ux, y: d.uy };
}

const stepJob = {
  1(s, dt, api) {
    const r = s._run;
    if (r?.road) { r.t += dt * s.slow; if (r.t >= runEnd(r.road)) finishTouch(s, api); }
    if (s._tip) { s._tip.x = near(s._tip.x, s._home?.x ?? s._tip.x, dt, 7); s._tip.y = near(s._tip.y, s._home?.y ?? s._tip.y, dt, 7); if (s._home && Math.hypot(s._tip.x - s._home.x, s._tip.y - s._home.y) < 1) s._tip = null; }
  },
  2(s, dt, api) { const r = s._run; if (r?.line) { r.t += dt; if (!r.done && r.t >= r.end) finishLine(s, api); } },
  3(s, dt) { if (s._show) s._show.t += dt; if (s._stuck) s._stuck.t += dt; },
  4(s, dt, api) {
    if (s._caught) s._caught.t += dt;
    const now = performance.now();
    if (s.phase === "waiting" && now >= s._goAt) { signal(s); if (s.mode === "sound") s._t0 = chime(); else s._fresh = true; }
    else if ((s.phase === "go" || s.phase === "hold") && s._t0 && timeout(s, now - s._t0)) { if (s.phase !== "kept") missed(s, api); api.sync(); }
  },
  5(s, dt, api) {
    if (s._ring) { s._ring.t += dt; if (s._ring.t >= ECHO) endEcho(s, api, "bell"); }
    if (s._eat) { s._eat.t += dt; if (s._eat.t > 2.2) s._eat = null; }
    if (s._fly) { s._fly.t += dt; if (s._fly.t > 0.6) s._fly = null; }
  },
  6(s, dt, api) {
    const r = s._run;
    if (!r || r.done) return;
    r.t += dt * (r.race ? 0.04 : 0.03);
    if (r.race && r.t >= Math.max(longTime(), shortTime(s)) + 0.004) finishRace(s, api);
    if (r.step && r.t >= Math.min(0.32, pullTime(GIRAFFE.len, r.v)) + 0.02) finishStep(s, api);
  },
};

const CATCH = "BẤM!";
let live = null;
/** One button that gets ready and then catches, so the keyboard focus never leaves it. */
function catchButton(box, api) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "primary"; b.style.width = "100%";
  let eaten = false;
  b.addEventListener("pointerdown", e => { if (busy(api.state)) { eaten = true; press(api.state, api, e.timeStamp); api.redraw(); } });
  b.addEventListener("click", e => {
    if (eaten) { eaten = false; return; }
    if (busy(api.state)) press(api.state, api, e.timeStamp); else ready(api.state, api);
    api.redraw();
  });
  box.append(b);
  return () => { const s = api.state; b.textContent = busy(s) ? CATCH : s.phase === "set" ? "Đo loạt nữa" : `Sẵn sàng đo lần ${s.trials.length + 1}/${s.setSize}`; b.disabled = mustGuess(s); };
}
let held = false;
window.addEventListener("pointerdown", e => { stamp = e.timeStamp; }, true);
window.addEventListener("keydown", e => {
  if (!live || (e.key !== " " && e.key !== "Enter")) return;
  if (held) return e.preventDefault(); // the same press, still down
  if (live.state.job !== 4 || !busy(live.state) || document.querySelector(".sim.readonly")) return;
  e.preventDefault(); e.stopPropagation(); held = true;
  press(live.state, live, e.timeStamp); live.redraw();
}, true);
window.addEventListener("keyup", e => { if (held && (e.key === " " || e.key === "Enter")) { held = false; e.preventDefault(); } }, true);
document.addEventListener("visibilitychange", () => {
  const s = live?.state;
  if (!document.hidden || !s || !busy(s)) return;
  s.phase = s.trials.length ? "trial" : "idle"; say(s, "Em rời trang giữa chừng nên lần đó không tính."); live.sync();
});

const on = (...jobs) => s => jobs.includes(s.job);
const key = (...keys) => s => keys.includes(questionKey(s));
const button = (label, visible, action, more = {}) => ({ type: "button", label, visible, action, ...more });
const asked = s => mustGuess(s);
/** The three answers as panel buttons; their words change with the question. */
function guessBox(box, api) {
  const list = document.createElement("div"); list.style.cssText = "display:grid;gap:8px";
  const ask = document.createElement("p"); ask.className = "hint"; ask.style.margin = "0";
  const all = [0, 1, 2].map(i => { const b = document.createElement("button"); b.type = "button"; b.addEventListener("click", () => pressButton(api.state, api, { guess: i + 1 })); return b; });
  list.append(ask, ...all); box.append(list);
  return () => { const q = questionOf(api.state); if (!q || !mustGuess(api.state)) return; ask.textContent = q.ask; all.forEach((b, i) => { b.textContent = `Đoán: ${q.options[i]}`; }); };
}
const partPicker = i => ({ type: "select", key: `o${i}`, label: `Chặng ${i}${["", " (da chạm nồi)", "", "", "", " (cuối đường)"][i]}`, visible: on(2), disabled: s => asked(s) || running(s),
  options: [{ value: "", label: "(để trống)" }, ...COMPONENTS.map(value => ({ value, label: NAMES[value] }))],
  onChange(s, api) {
    const now = s[`o${i}`], was = s._o?.[i - 1] ?? "";
    s[`o${i}`] = was; // the kit has already written the new value: undo it, then move the part like the scene does
    if (now) putPart(s, api, now, i); else if (was) putPart(s, api, was, 0);
  } });

mount({
  slug: "cung-phan-xa",
  version: "1.0.0",
  title: "Cung phản xạ và thời gian phản ứng",
  hint: "Cơ thể trả lời thế nào khi em chưa kịp nghĩ, và mất bao lâu? Mỗi tập truyện: đoán trước, rồi tự tay thử.",
  initialState,
  sanitize,
  transport: false,
  controls: [
    { type: "select", key: "job", label: "Tập truyện", options: Object.entries(JOBS).map(([n, j]) => ({ value: Number(n), label: `${n}. ${j.long}` })), onChange: s => visit(s, s.job, 1) },
    ...[1, 2, 3].map(n => button(`Câu ${"abc"[n - 1]}`, s => JOBS[s.job].parts >= n && JOBS[s.job].parts > 1 && s.part !== n, (s, api) => pressButton(s, api, { part: n }))),
    { type: "custom", render: guessBox, visible: s => mustGuess(s) },
    button("Cho tay Na chạm quai nồi", on(1), touchPot, { primary: true, disabled: s => asked(s) || running(s) }),
    { type: "select", key: "slow", label: "Tốc độ phim", visible: on(1), disabled: running, options: PACES.map(value => ({ value, label: PACE_NAME[value][0].toUpperCase() + PACE_NAME[value].slice(1) })) },
    ...[1, 2, 3, 4, 5].map(partPicker),
    button("Chạy thử đường dây", on(2), tryLine, { primary: true, disabled: s => asked(s) || running(s) }),
    { type: "select", key: "patient", label: "Người bệnh", visible: on(3), options: PATIENTS.map((p, i) => ({ value: i + 1, label: i === 3 ? `${p.name} (làm thêm)` : p.name })), onChange: s => callPatient(s, s.patient) },
    ...TEST_IDS.map(id => button(`Thử: ${TESTS[id].name.toLowerCase()}`, on(3), (s, api) => useTool(s, api, id), { disabled: asked })),
    button("Gọi người tiếp theo", s => s.job === 3 && cured(s) && !partDone(s), (s, api) => pressButton(s, api, { id: "patient" }), { primary: true }),
    ...SITES.map(id => button(`Kết luận: hỏng ở ${SITE_INFO[id].tag}, ${SITE_INFO[id].name}`, s => s.job === 3 && !cured(s), (s, api) => decide(s, api, id), { disabled: asked })),
    { type: "custom", render: catchButton, visible: on(4) },
    { type: "select", key: "mode", label: "Tín hiệu", visible: on(4), disabled: s => busy(s), options: CUE_IDS.map(value => ({ value, label: CUES[value].name })), onChange: (s, api) => pickCue(s, api, s.mode) },
    { type: "stepper", key: "setSize", label: "Số lần đo", visible: on(4), disabled: s => busy(s) || s.trials.length > 0 && s.phase !== "set", ...SETS },
    button("Xóa loạt đang đo", s => s.job === 4 && s.trials.length > 0 && s.phase !== "set" && !busy(s), s => { setCue(s, s.mode); s._msg = ""; }, { event: "clear-trials" }),
    button("Rung chuông", key("51", "52"), ring, { primary: true, disabled: asked }),
    button("Đưa bát thức ăn cho Mực", key("51", "52"), feed, { disabled: asked }),
    button("Rung chuông rồi cho ăn ngay", key("51", "52"), (s, api) => { ring(s, api); feed(s, api); }, { disabled: asked }),
    { type: "checkbox", key: "sound", label: "Nghe tiếng chuông của Mực", visible: key("51", "52") },
    button("Bỏ thẻ vào giỏ: sinh ra đã có", s => key("53")(s) && s.sorted < CARDS.length, (s, api) => drop(s, api, true)),
    button("Bỏ thẻ vào giỏ: phải học mới có", s => key("53")(s) && s.sorted < CARDS.length, (s, api) => drop(s, api, false)),
    button("Xuất phát hai sợi", key("61"), race, { primary: true, disabled: s => asked(s) || running(s) }),
    { type: "slider", key: "shortLen", label: "Sợi trần dài", ...SHORT, unit: "m", visible: key("61"), disabled: s => !s.sawRace || running(s), onChange: tuned },
    { type: "slider", key: "speedV", label: "Tốc độ dẫn của sợi thần kinh", ...SPEED, unit: "m/s", digits: 0, visible: key("62"), disabled: s => asked(s) || running(s), onChange: tuned },
    button("Cho hươu giẫm thử", key("62"), stepOn, { primary: true, disabled: s => asked(s) || running(s) }),
    button("Sang phần tiếp theo", s => partDone(s) && !!nextStop(s) && !mustGuess(s), (s, api) => pressButton(s, api, { id: "next" })),
    button("Làm lại phần này", s => guessOf(s) > 0 || questionKey(s) === "53" && s.sorted > 0, s => { redo(s); clear(s); s._stuck = null; }),
  ],
  readouts: [
    { label: "Tay Na rụt sau", value: s => (s.sawReal ? `${vn(T.pull)} s` : "?") },
    { label: "Em bấm sau (trung bình)", value: s => { const m = s.sets[s.other] ?? s.sets[s.base]; return m ? sec(Math.round(stats(m).mean)) : "?"; } },
    { label: "Số tập đã xong", value: s => `${jobsDone(s)}/6` },
  ],
  pointer: {
    down(p, s, api, view) {
      const g = geo(view, s);
      if (s.job === 4 && busy(s)) { press(s, api, stamp); return true; }
      const b = cuts(s, g).find(q => inside(q, p, g.sm ? 1.5 : 3));
      if (b) { pressButton(s, api, b); return true; }
      const d = GRABS[s.job](s, g, p);
      if (!d) return false;
      if (mustGuess(s)) { mustFirst(s); return true; }
      if (d.act) { d.act(s, api); return true; }
      s._drag = { x: p.x, y: p.y, x0: p.x, y0: p.y, moved: false, ...d };
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d || (!d.moved && Math.hypot(p.x - d.x0, p.y - d.y0) < 4)) return;
      d.moved = true; d.x = p.x; d.y = p.y;
      MOVES[s.job]?.(s, api, geo(view, s), p);
    },
    up(p, s, api, view) {
      const d = s._drag;
      s._drag = null;
      if (d) DROPS[s.job](s, api, geo(view, s), d, p);
    },
    hover(p, s, api, view) {
      const g = geo(view, s), b = cuts(s, g).find(q => inside(q, p, 2));
      s._hover = b && !b.off ? b.id : "";
      s._over = !b && !mustGuess(s) && !(s.job === 4 && busy(s)) ? GRABS[s.job](s, g, p) : null;
      document.querySelector("canvas").style.cursor = s._hover || s._over?.act ? "pointer" : s._over ? "grab" : "default";
    },
  },
  step(s, dt, api) {
    live = api;
    s._clock = (s._clock ?? 0) + dt;
    s._nudge = Math.max(0, (s._nudge ?? 0) - dt * 1.8);
    if (s._party) s._party.t += dt;
    if (s._bump) s._bump.t += dt;
    s._o = socketsOf(s);
    stepJob[s.job](s, dt, api);
  },
  draw(ctx, s, view) {
    s._clock ??= 0;
    const g = geo(view, s);
    if (s.job === 1) s._home = kitchenGeo(g).rest;
    picture(ctx, "paper", 0, 0, g.w, g.h, (q, w, h) => { q.fillStyle = "#fbf3e2"; q.fillRect(0, 0, w, h); halftone(q, 0, h * 0.5, w, h * 0.5, "rgba(29,24,48,.1)", g.sm ? 6 : 9, (u, v) => v * 0.8); });
    if (s._fresh) { s._fresh = false; s._t0 = performance.now(); requestAnimationFrame(t => { if (busy(s) && s._t0) s._t0 = Math.max(s._t0, t); }); } // the picture reaches the screen with the next frame
    panel(ctx, g.main, () => SCENES[s.job](ctx, s, g));
    STRIPS[s.job](ctx, s, g);
    const list = cuts(s, g);
    const m = list.find(b => b.main);
    if (m) pushButton(ctx, s, g, m, m.id === "ready" && busy(s) ? RED : YEL, g.sm ? 14 : 22, m.id === "ready" && busy(s) ? "#fff" : INK);
    drawHeader(ctx, s, g, list);
    drawCaption(ctx, s, g, list);
    const note = footnote(s, g);
    txt(ctx, note, g.w / 2, g.h - g.foot / 2 + (g.sm ? 1.5 : 1), { size: fitSize(ctx, note, g.w - 10, g.sm ? 9 : 12, 6.5, 600), color: "#4c4668", align: "center" });
    s._ghost?.(); s._ghost = null; // what the learner is holding lies on top
    drawParty(ctx, s, g);
  },
});
