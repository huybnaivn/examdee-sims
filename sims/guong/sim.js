import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  LAMP, TILT, FIRST_STARS, FACETS, beam, starOf, imageOf, camera, project, onTable, GLASS, FLAME, FRONT, BACK, SIDE, HEIGHTS, EYE, PAPER, eyeAt,
  ROOM, SPOT, LOOKERS, duckOf, bounce, SEEK_MARKS, FRIENDS, EDGE, STAND, friendOf, sight, DIRS, turnsRound, cardAxes, writing, WORD_MAX, cleanWord,
  DISH, POT, POT_SPOTS, sunbeam, caught, caughtCount, BEND, sightLines, walkersSeen, FOCAL, DISTANCE, HEIGHT, STARS, DUCKS,
  focalLength, imageDistance, magnification, imageHeight, principalRays, describeText, nice,
  JOBS, JOB_IDS, initialState, sanitize, startJob, partOf, locked, canChange, choose, settle, setEdge, hangAt, snap, freshTries, note, outcome, markDone, jobDone,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const INK = "#3a1030", CREAM = "#fff5e4", CORAL = "#ff6b57", GOLD = "#ffcf4d", MINT = "#8cf0cf", BERRY = "#8a2a5c";
const SUN = "#f07d00"; // the same light on a pale background
const LIGHT = "#ffe27a"; // light that is really there; what is only seen "behind the mirror" is mint and dashed
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const near = (now, want, dt, rate) => (Math.abs(want - now) < 1e-4 ? want : now + (want - now) * (1 - Math.exp(-rate * dt)));

// ---------- drawing primitives ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.max(0, Math.min(r, w / 2, h / 2))); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); ctx.fill(); };
const poly = (ctx, ...p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); };
const line = (ctx, color, width, ...p) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (p.length === 6) ctx.quadraticCurveTo(p[2], p[3], p[4], p[5]); else for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
};
const dashed = (ctx, color, width, dash, ...p) => { ctx.setLineDash(dash); line(ctx, color, width, ...p); ctx.setLineDash([]); };
const down = (ctx, y0, y1, ...colors) => { const q = ctx.createLinearGradient(0, y0, 0, y1); colors.forEach((c, i) => q.addColorStop(i / (colors.length - 1), c)); return q; };
const across = (ctx, x0, x1, ...colors) => { const q = ctx.createLinearGradient(x0, 0, x1, 0); colors.forEach((c, i) => q.addColorStop(i / (colors.length - 1), c)); return q; };
const glow = (ctx, x, y, r, color) => { if (r <= 0) return; const q = ctx.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, color); q.addColorStop(1, color.replace(/[\d.]+\)$/, "0)")); ctx.fillStyle = q; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
const pin = (ctx, x, y, k, f) => { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); f(ctx); ctx.restore(); };

function txt(ctx, text, x, y, { size = 13, color = INK, align = "left", weight = 600, halo } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(3, size * 0.3); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const width = (ctx, text, size, weight = 600) => { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(text).width; };
const fitSize = (ctx, text, maxW, size, min, weight = 600) => { while (size > min && width(ctx, text, size, weight) > maxW) size -= 0.5; return size; };
function wrap(ctx, text, w, size, weight) {
  const lines = [];
  let cur = "";
  const glued = text.replace(/(\d) (?=(cm|m|tia|bạn)([\s.,;:!?)]|$))/g, "$1\u00a0").replace(/ ([=]) /g, "\u00a0$1\u00a0"); // a number stays with its unit
  for (const word of glued.split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && width(ctx, next, size, weight) > w) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}
/** Text in a box, made smaller until it fits. */
function block(ctx, text, x, y, w, h, { size, min = 9, lead = 1.27, weight = 600, color = INK, align = "left", middle = false }) {
  let lines = wrap(ctx, text, w, size, weight);
  while (size > min && lines.length * size * lead > h + 1) { size -= 0.5; lines = wrap(ctx, text, w, size, weight); }
  const used = lines.length * size * lead;
  const y0 = y + (middle ? Math.max(0, (h - used) / 2) : 0) + (size * lead) / 2;
  lines.forEach((l, i) => txt(ctx, l, align === "center" ? x + w / 2 : x, y0 + i * size * lead, { size, color, weight, align }));
}
/** A small label on a plate, kept inside the picture. */
function tag(ctx, g, text, x, y, { size = g.small ? 10 : 14, color = INK, fill = "rgba(255,245,228,.95)", edge = "rgba(58,16,48,.35)", weight = 700, left = 2 } = {}) {
  const w = width(ctx, text, size, weight) + size * 0.9, h = size * 1.5;
  const x0 = clamp(x - w / 2, left, Math.max(left, g.w - w - 2)), lid = g.top + (g.small ? 6 : 12), y0 = clamp(y - h / 2, lid, Math.max(lid, g.bottom - h - 1)); // clear of the awning
  ctx.fillStyle = fill; rr(ctx, x0, y0, w, h, h * 0.32); ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke(); }
  txt(ctx, text, x0 + w / 2, y0 + h / 2 + 0.5, { size, color, align: "center", weight });
}
/** A ray of light: glow, core, and an arrow head that shows which way the light runs. */
function ray(ctx, x1, y1, x2, y2, { w = 3, color = LIGHT, at = 0.55, alpha = 1, head = true } = {}) {
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L < 0.5) return;
  ctx.save(); ctx.globalAlpha *= alpha;
  line(ctx, "rgba(255,214,90,.22)", w * 3.4, x1, y1, x2, y2);
  line(ctx, color, w, x1, y1, x2, y2);
  if (head && L > w * 7) {
    const a = Math.atan2(y2 - y1, x2 - x1), x = x1 + (x2 - x1) * at, y = y1 + (y2 - y1) * at, q = 3.4 + w * 2.1;
    ctx.fillStyle = color; ctx.strokeStyle = "rgba(58,16,48,.55)"; ctx.lineWidth = 1;
    poly(ctx, x + Math.cos(a) * q, y + Math.sin(a) * q, x + Math.cos(a + 2.45) * q, y + Math.sin(a + 2.45) * q, x + Math.cos(a - 2.45) * q, y + Math.sin(a - 2.45) * q);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
const star = (ctx, x, y, r, rot = 0, inner = 0.46) => { const p = []; for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + (i * Math.PI) / 5, q = r * (i % 2 ? inner : 1); p.push(x + Math.cos(a) * q, y + Math.sin(a) * q); } poly(ctx, ...p); };
function knob(ctx, x, y, r, hot) {
  ctx.fillStyle = "rgba(0,0,0,.35)"; oval(ctx, x, y + r * 0.2, r * 1.08);
  const q = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); q.addColorStop(0, "#ffe9b8"); q.addColorStop(1, hot ? "#ff8d5e" : "#e88a2d");
  ctx.fillStyle = q; oval(ctx, x, y, r); ctx.strokeStyle = CREAM; ctx.lineWidth = Math.max(1, r * 0.16); ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.stroke();
}
/** Two little arrows that say "this can be pulled along here". */
function pullSign(ctx, x, y, r, angle) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.fillStyle = INK;
  for (const k of [-1, 1]) { poly(ctx, k * r * 0.78, 0, k * r * 0.24, -r * 0.42, k * r * 0.24, r * 0.42); ctx.fill(); }
  ctx.restore();
}

// Heavy pictures that do not move are painted once per size.
const still = new Map();
function picture(ctx, key, x, y, w, h, paint) {
  if (w < 1 || h < 1) return;
  const dpr = ctx.getTransform().a || 1, id = `${Math.round(w)}x${Math.round(h)}@${dpr}`;
  let p = still.get(key);
  if (p?.id !== id) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    const q = c.getContext("2d"); q.scale(dpr, dpr); paint(q, w, h);
    p = { id, c }; still.set(key, p);
  }
  ctx.drawImage(p.c, x, y, w, h);
}
const wallpaper = (ctx, x, y, w, h, step, a, b) => { ctx.fillStyle = a; ctx.fillRect(x, y, w, h); ctx.fillStyle = b; for (let i = 0; i * step < w; i += 2) ctx.fillRect(x + i * step, y, Math.min(step, w - i * step), h); };
function garland(ctx, x0, y0, x1, y1, sag, n, r) {
  const at = t => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)];
  line(ctx, "rgba(20,4,18,.6)", Math.max(1, r * 0.35), x0, y0, (x0 + x1) / 2, (y0 + y1) / 2 + sag * 2, x1, y1);
  for (let i = 1; i < n; i++) { const [x, y] = at(i / n); glow(ctx, x, y + r, r * 4.5, "rgba(255,207,77,.3)"); ctx.fillStyle = ["#ffe08a", "#ff9d86", "#a8f3da"][i % 3]; oval(ctx, x, y + r, r); }
}

// ---------- the characters; every one stands on (0, 0), 1 unit = 1 cm ----------
function spikes(ctx, cx, cy, rx, ry, a0, a1, n, out, fill) {
  ctx.fillStyle = fill; ctx.beginPath();
  for (let i = 0; i <= n * 2; i++) {
    const a = a0 + ((a1 - a0) * i) / (n * 2), q = i % 2 ? 1 + out : 1;
    ctx.lineTo(cx + Math.cos(a) * rx * q, cy + Math.sin(a) * ry * q);
  }
  ctx.closePath(); ctx.fill();
}
const blink = c => (c % 4.3 < 0.13 ? 0.12 : 1);
const eye = (ctx, x, y, r, c = 0) => { ctx.fillStyle = INK; oval(ctx, x, y, r, r * 1.12 * blink(c)); if (blink(c) === 1) { ctx.fillStyle = "#fff"; oval(ctx, x - r * 0.3, y - r * 0.4, r * 0.34); } };
const SKIN = "#ffe3c2", QUILL = "#5a3323", QUILL2 = "#7d4a30";

/** Nhím from the side, looking to the right: 120 cm, eyes at 100 cm. */
function nhimSide(ctx, c = 0, arm = 0) {
  ctx.fillStyle = "#e2a77b"; oval(ctx, 9, -4, 15, 6); oval(ctx, -8, -4, 13, 5.5);
  spikes(ctx, -8, -56, 33, 46, 0.5 * Math.PI, 1.72 * Math.PI, 13, 0.24, QUILL);
  spikes(ctx, -5, -88, 27, 25, 0.72 * Math.PI, 1.86 * Math.PI, 9, 0.22, QUILL);
  poly(ctx, 0, -106, 12, -120, 19, -103); ctx.fill();
  spikes(ctx, -6, -58, 24, 36, 0.55 * Math.PI, 1.65 * Math.PI, 9, 0.24, QUILL2);
  ctx.fillStyle = SKIN; oval(ctx, 6, -42, 23, 37);
  ctx.fillStyle = "#38bfa1"; ctx.beginPath(); ctx.ellipse(5, -44, 23.5, 30, 0, 0.12 * Math.PI, 0.98 * Math.PI); ctx.lineTo(-16, -56); ctx.lineTo(24, -60); ctx.fill();
  ctx.fillStyle = SKIN; oval(ctx, 9, -91, 21, 19); ctx.beginPath(); ctx.moveTo(18, -104); ctx.quadraticCurveTo(34, -94, 43, -88); ctx.quadraticCurveTo(38, -76, 14, -74); ctx.fill();
  ctx.fillStyle = INK; oval(ctx, 43, -89, 4.4, 3.9);
  ctx.fillStyle = "rgba(255,107,87,.45)"; oval(ctx, 17, -84, 5, 3.4);
  line(ctx, INK, 1.6, 24, -80, 28, -78, 32, -81);
  ctx.fillStyle = "#e2a77b"; oval(ctx, -6, -104, 6.5, 7.5); ctx.fillStyle = "#c98a60"; oval(ctx, -5.5, -103.5, 3.4, 4.2);
  eye(ctx, 12, -100, 3.9, c);
  ctx.fillStyle = CORAL; poly(ctx, 16, -71, 4, -76, 4, -64); ctx.fill(); poly(ctx, 16, -70, 28, -75, 27, -63); ctx.fill(); ctx.fillStyle = "#ffd0c4"; oval(ctx, 16, -70, 3.4);
  ctx.save(); ctx.translate(2, -58); ctx.rotate(-arm * 1.1); line(ctx, "#eec097", 8, 0, 0, 8, 12, 17, 15); ctx.restore();
}
/** Nhím from the front; up = +1 raises the arm on the right of the picture. */
function nhimFront(ctx, c = 0, up = 0) {
  ctx.fillStyle = "#e2a77b"; oval(ctx, -12, -4, 12, 5.5); oval(ctx, 12, -4, 12, 5.5);
  spikes(ctx, 0, -54, 34, 44, 0, TAU, 22, 0.2, QUILL);
  spikes(ctx, 0, -88, 31, 26, 0.9 * Math.PI, 2.1 * Math.PI, 13, 0.24, QUILL);
  ctx.fillStyle = SKIN; oval(ctx, 0, -42, 24, 37);
  ctx.fillStyle = "#38bfa1"; ctx.beginPath(); ctx.ellipse(0, -44, 24.5, 30, 0, 0.04 * Math.PI, 0.96 * Math.PI); ctx.lineTo(-20, -58); ctx.lineTo(0, -48); ctx.lineTo(20, -58); ctx.fill();
  ctx.fillStyle = "#e2a77b"; oval(ctx, -24, -103, 7, 7.5); oval(ctx, 24, -103, 7, 7.5);
  ctx.fillStyle = SKIN; oval(ctx, 0, -90, 25, 21);
  eye(ctx, -9.5, -100, 4, c); eye(ctx, 9.5, -100, 4, c);
  ctx.fillStyle = "rgba(255,107,87,.45)"; oval(ctx, -16, -87, 5, 3.2); oval(ctx, 16, -87, 5, 3.2);
  ctx.fillStyle = "#f5cda4"; oval(ctx, 0, -86, 9, 7); ctx.fillStyle = INK; oval(ctx, 0, -89, 4.6, 3.8);
  line(ctx, INK, 1.6, -6, -80, 0, -75, 6, -80);
  ctx.fillStyle = CORAL; poly(ctx, 0, -68, -14, -75, -14, -61); ctx.fill(); poly(ctx, 0, -68, 14, -75, 14, -61); ctx.fill(); ctx.fillStyle = "#ffd0c4"; oval(ctx, 0, -68, 3.6);
  line(ctx, "#eec097", 8.5, -22, -56, -31, -48, -30, -36);
  if (up) line(ctx, "#eec097", 8.5, 22, -56, 34, -58, 42, -66); else line(ctx, "#eec097", 8.5, 22, -56, 31, -48, 30, -36);
}
/** Nhím from behind; the raised arm is again on the right of the picture. */
function nhimBack(ctx, up = 0) {
  ctx.fillStyle = "#e2a77b"; oval(ctx, -12, -4, 12, 5.5); oval(ctx, 12, -4, 12, 5.5);
  line(ctx, "#eec097", 8.5, -22, -56, -31, -48, -30, -36);
  if (up) line(ctx, "#eec097", 8.5, 20, -56, 34, -58, 42, -66); else line(ctx, "#eec097", 8.5, 22, -56, 31, -48, 30, -36);
  ctx.fillStyle = "#e2a77b"; oval(ctx, -24, -105, 7, 7.5); oval(ctx, 24, -105, 7, 7.5);
  spikes(ctx, 0, -54, 33, 45, 0, TAU, 22, 0.2, QUILL);
  spikes(ctx, 0, -88, 31, 26, 0, TAU, 18, 0.24, QUILL);
  spikes(ctx, 0, -60, 25, 38, 0, TAU, 16, 0.2, QUILL2);
  spikes(ctx, 0, -84, 21, 18, 0, TAU, 13, 0.24, "#935b3c");
  spikes(ctx, 0, -56, 13, 22, 0, TAU, 10, 0.3, "#935b3c");
}
/** Thỏ from the side (100 cm with ears, eyes at 64 cm) or from the front. */
function thoBody(ctx, front, c) {
  const fur = "#f7e9ee", dark = "#eec9d6";
  ctx.fillStyle = dark; if (front) { oval(ctx, -10, -4, 11, 5); oval(ctx, 10, -4, 11, 5); } else { oval(ctx, 8, -4, 16, 5); oval(ctx, -18, -20, 7); }
  ctx.fillStyle = fur; oval(ctx, front ? 0 : 0, -26, 19, 24);
  ctx.fillStyle = "#7a5af8"; ctx.beginPath(); ctx.ellipse(0, -25, 19.5, 20, 0, 0, Math.PI); ctx.fill(); rr(ctx, -14, -34, 5, 12, 2); ctx.fill(); rr(ctx, 9, -34, 5, 12, 2); ctx.fill();
  for (const x of front ? [-9, 9] : [-3, 7]) { ctx.fillStyle = fur; oval(ctx, x, -83, 6, 17, front ? x * 0.012 : -0.14); ctx.fillStyle = "#f5a9c0"; oval(ctx, x, -82, 2.8, 12, front ? x * 0.012 : -0.14); }
  ctx.fillStyle = fur; oval(ctx, front ? 0 : 5, -58, 19, 16);
  if (front) { eye(ctx, -7.5, -64, 3, c); eye(ctx, 7.5, -64, 3, c); ctx.fillStyle = CORAL; oval(ctx, 0, -57, 2.8, 2.1); line(ctx, INK, 1.2, -4, -53, 0, -50, 4, -53); }
  else { eye(ctx, 12, -64, 3.2, c); ctx.fillStyle = CORAL; oval(ctx, 23.5, -58, 2.4, 2.2); line(ctx, INK, 1.2, 15, -52, 18, -50, 21, -53); }
  line(ctx, dark, 6, front ? 17 : 2, -34, front ? 24 : 10, -28, front ? 22 : 15, -20); if (front) line(ctx, dark, 6, -17, -34, -24, -28, -22, -20);
}
/** Hươu cao cổ: 200 cm, eyes at 184 cm. */
function huouBody(ctx, front, c) {
  const fur = "#ffc96b", spot = "#c9772e", x0 = front ? 0 : 6;
  ctx.fillStyle = "#8a4b22"; oval(ctx, x0 - 12, -4, 11, 5); oval(ctx, x0 + 10, -4, 11, 5);
  line(ctx, fur, 13, x0 - 11, -10, x0 - 11, -40); line(ctx, fur, 13, x0 + 9, -10, x0 + 9, -40);
  ctx.fillStyle = fur; oval(ctx, x0 - 1, -62, 27, 33);
  line(ctx, fur, 19, x0 + 2, -84, 7 * (front ? 0 : 1), -170);
  if (!front) line(ctx, "#8a4b22", 5, -6, -92, -4, -174);
  ctx.fillStyle = spot; for (const [x, y, a, b] of [[-12, -66, 7, 6], [6, -52, 8, 6], [10, -74, 5, 5], [-6, -46, 5, 4], [2, -108, 5, 6], [7, -126, 4, 5], [1, -146, 4.5, 5]]) oval(ctx, x0 * 0.8 + x, y, a, b);
  ctx.fillStyle = BERRY; oval(ctx, front ? 0 : 6, -92, 12, 5);
  line(ctx, "#8a4b22", 4, front ? -7 : 2, -190, front ? -8 : 1, -197); line(ctx, "#8a4b22", 4, front ? 7 : 10, -190, front ? 8 : 10, -197);
  ctx.fillStyle = "#8a4b22"; oval(ctx, front ? -8 : 1, -196.5, 3.5); oval(ctx, front ? 8 : 10, -196.5, 3.5);
  ctx.fillStyle = fur; oval(ctx, front ? 0 : 7, -181, 15, 13);
  if (front) { oval(ctx, -19, -184, 8, 4, 0.3); oval(ctx, 19, -184, 8, 4, -0.3); ctx.fillStyle = "#fbe3b4"; oval(ctx, 0, -172, 12, 8); ctx.fillStyle = INK; oval(ctx, -4, -173, 1.4); oval(ctx, 4, -173, 1.4); eye(ctx, -7, -184, 3.2, c); eye(ctx, 7, -184, 3.2, c); }
  else { oval(ctx, -9, -186, 8, 4, 0.4); ctx.fillStyle = "#fbe3b4"; oval(ctx, 24, -175, 13, 8, 0.12); ctx.fillStyle = INK; oval(ctx, 32, -178, 1.6); line(ctx, INK, 1.3, 22, -170, 28, -169, 33, -171); eye(ctx, 12, -184, 3.4, c); }
}
const friendBody = (ctx, who, front, c, arm) => (who === "tho" ? thoBody(ctx, front, c) : who === "huou" ? huouBody(ctx, front, c) : front ? nhimFront(ctx, c) : nhimSide(ctx, c, arm));
/** Vịt from the front, 60 cm. */
function duckFront(ctx, hat = CORAL) {
  ctx.fillStyle = "#f0912b"; oval(ctx, -8, -2, 8, 3.4); oval(ctx, 8, -2, 8, 3.4);
  ctx.fillStyle = "#ffd84f"; oval(ctx, 0, -18, 17, 16); oval(ctx, -16, -20, 6, 9, 0.4); oval(ctx, 16, -20, 6, 9, -0.4); oval(ctx, 0, -40, 13, 12);
  eye(ctx, -5, -43, 2.2); eye(ctx, 5, -43, 2.2); ctx.fillStyle = "#f0912b"; oval(ctx, 0, -37, 6.5, 3);
  ctx.fillStyle = hat; poly(ctx, -8, -50, 8, -50, 0, -64); ctx.fill(); ctx.fillStyle = CREAM; oval(ctx, 0, -64, 2.6);
}
/** Seen from above, looking along `angle`; r is about half the width. */
function fromAbove(ctx, who, x, y, r, angle, hat = CORAL) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = "rgba(20,4,18,.35)"; oval(ctx, 0, r * 0.22, r * 1.15, r * 1.02); ctx.rotate(angle); ctx.scale(r, r);
  if (who === "nhim") {
    spikes(ctx, -0.1, 0, 0.98, 0.86, 0.22 * Math.PI, 1.78 * Math.PI, 11, 0.26, QUILL); spikes(ctx, -0.18, 0, 0.62, 0.55, 0.2 * Math.PI, 1.8 * Math.PI, 8, 0.3, QUILL2);
    ctx.fillStyle = SKIN; ctx.beginPath(); ctx.moveTo(0.3, -0.56); ctx.quadraticCurveTo(0.95, -0.35, 1.22, 0); ctx.quadraticCurveTo(0.95, 0.35, 0.3, 0.56); ctx.quadraticCurveTo(0.05, 0, 0.3, -0.56); ctx.fill();
    ctx.fillStyle = INK; oval(ctx, 1.2, 0, 0.13); oval(ctx, 0.66, -0.25, 0.11); oval(ctx, 0.66, 0.25, 0.11);
  } else if (who === "tho") {
    ctx.fillStyle = "#e2b9c9"; oval(ctx, -0.75, -0.32, 0.62, 0.22, 0.2); oval(ctx, -0.75, 0.32, 0.62, 0.22, -0.2);
    ctx.fillStyle = "#f7e9ee"; oval(ctx, 0, 0, 0.85, 0.72); oval(ctx, 0.55, 0, 0.5, 0.42); ctx.fillStyle = CORAL; oval(ctx, 1.02, 0, 0.1); ctx.fillStyle = INK; oval(ctx, 0.6, -0.27, 0.1); oval(ctx, 0.6, 0.27, 0.1);
  } else {
    ctx.fillStyle = "#ffd84f"; oval(ctx, -0.12, 0, 0.95, 0.72); poly(ctx, -0.9, -0.3, -1.35, 0, -0.9, 0.3); ctx.fill(); ctx.fillStyle = "#ffe68a"; oval(ctx, 0.3, 0, 0.52, 0.5);
    ctx.fillStyle = "#f0912b"; oval(ctx, 0.92, 0, 0.3, 0.2); ctx.fillStyle = hat; oval(ctx, 0.2, 0, 0.3); ctx.fillStyle = CREAM; oval(ctx, 0.2, 0, 0.1);
  }
  ctx.restore();
}

// ---------- layout ----------
function geo(view, s) {
  const { w, h } = view, small = w < 560 || h < 470;
  const g = { w, h, small, head: small ? 104 : 148, foot: small ? 14 : 22, pad: small ? 4 : 14 };
  g.top = g.head; g.bottom = h - g.foot; g.hh = Math.max(40, g.bottom - g.top); g.cx = w / 2;
  LAYOUT[s.job](g, s);
  return g;
}
const LAYOUT = {
  beam(g, s) {
    const sm = g.small;
    g.P = { x: g.w * 0.5, y: g.bottom - (sm ? 34 : 92) };
    g.R = Math.max(30, Math.min(g.P.y - g.top - (sm ? 24 : 58), g.w / 2 - (sm ? 22 : 44)));
    g.half = sm ? 46 : 104; // half the length of the mirror
    g.lampR = g.R * (sm ? 0.9 : 0.93);
    g.at = (deg, r) => ({ x: g.P.x + Math.sin(deg * RAD) * r, y: g.P.y - Math.cos(deg * RAD) * r });
    g.lens = { x: g.w - (sm ? 47 : 122), y: g.top + (sm ? 60 : 150), r: sm ? 40 : 98 };
    g.tray = { x: g.w - (sm ? 78 : 186), y: g.bottom - (sm ? 40 : 96), w: sm ? 72 : 166, h: sm ? 34 : 76 };
  },
  ghost(g, s) {
    const sm = g.small, r = sm ? 47 : 98;
    g.map = { x: g.w - r - (sm ? 14 : 34), y: g.bottom - r - (sm ? 13 : 32), r };
    g.F = Math.min(g.w * 0.86, g.hh * 1.24);
    g.mid = { x: g.w * (sm ? 0.44 : 0.45), y: g.top + g.hh * (sm ? 0.5 : 0.47) };
    g.tray = { w: sm ? 30 : 62, h: sm ? 54 : 108 }; g.tray.x = g.w - 3 * g.tray.w - (sm ? 10 : 34); g.tray.y = g.top + (sm ? 9 : 24);
  },
  seek(g) {
    const sm = g.small;
    g.S = Math.max(0.05, Math.min((g.w - (sm ? 14 : 60)) / ROOM.w, (g.hh - (sm ? 8 : 24)) / (ROOM.d + 1.75)));
    g.x0 = g.w / 2 - (ROOM.w * g.S) / 2; g.y0 = g.top + (sm ? 4 : 12) + 1.75 * g.S;
    g.X = x => g.x0 + x * g.S; g.Y = y => g.y0 + y * g.S;
  },
  tall(g) {
    const sm = g.small;
    g.card = { x: sm ? 4 : 16, y: g.top + (sm ? 8 : 26), w: sm ? 60 : 144 };
    g.card.h = g.hh - (sm ? 22 : 76);
    const left = g.card.x + g.card.w + (sm ? 4 : 12), room = g.w - left - (sm ? 2 : 10);
    g.S = Math.max(0.05, Math.min(room / (2 * STAND.max + (sm ? 78 : 66)), (g.hh - (sm ? 22 : 66)) / 212));
    g.wall = left + room / 2; g.floor = g.bottom - (sm ? 12 : 40);
    g.X = d => g.wall - d * g.S; g.Y = y => g.floor - y * g.S; // d: cm in front of the mirror
  },
  swap(g) {
    const sm = g.small;
    g.F = Math.min(g.w * 1.02, g.hh * 1.5);
    g.mid = { x: g.w * 0.5, y: g.top + g.hh * 0.5 };
    g.film = { x: g.pad, y: g.bottom - (sm ? 27 : 52), w: sm ? 104 : 190, h: sm ? 23 : 38 };
  },
  curved(g, s) {
    const sm = g.small;
    if (s.part === 1) {
      g.S = Math.max(0.05, Math.min(g.w / 15.4, (g.hh - (sm ? 12 : 34)) / 9.6));
      g.x0 = g.w / 2 - 5.1 * g.S; g.y0 = g.bottom - 7.5 * g.S;
      g.X = x => g.x0 + x * g.S; g.Y = y => g.y0 - y * g.S;
      const bx = g.X(BEND.lane) + (sm ? 5 : 16), by = g.Y(-BEND.lane) + (sm ? 5 : 16), gap = sm ? 5 : 16;
      const bw = (g.X(BEND.right) - bx - gap - (sm ? 0 : 6)) / 2, bh = g.bottom - by - (sm ? 4 : 14);
      g.cards = { plane: { x: bx, y: by, w: bw, h: bh }, convex: { x: bx + bw + gap, y: by, w: bw, h: bh } };
      return;
    }
    const t = 27 * RAD, A = { x: -Math.cos(t), y: -Math.sin(t) }, N = { x: A.y, y: -A.x };
    g.O = { x: g.w * (sm ? 0.83 : 0.8), y: g.bottom - (sm ? 72 : 176) };
    g.S = Math.max(0.05, Math.min((g.O.x - (sm ? 12 : 60)) / (128 * Math.cos(t)), (g.O.y - g.top - (sm ? 26 : 50)) / (112 * Math.sin(t) + 30)));
    g.A = A;
    g.p = (x, y) => ({ x: g.O.x + (A.x * x + N.x * y) * g.S, y: g.O.y + (A.y * x + N.y * y) * g.S });
  },
  free(g, s) {
    const sm = g.small, flat = s.mirrorType === "plane";
    g.tray = { y: g.bottom - (sm ? 32 : 70), h: sm ? 28 : 56 };
    g.box = { x: g.pad, y: g.top + (sm ? 2 : 14), w: g.w - g.pad * 2, h: g.tray.y - g.top - (sm ? 5 : 26) };
    g.span = { left: 64, right: flat ? 64 : 52 }; // cm shown in front of and behind the mirror
    g.sx = g.box.w / (g.span.left + g.span.right); g.ox = g.box.x + g.span.left * g.sx;
    g.oy = g.box.y + g.box.h * 0.52;
    g.sy = clamp((g.box.h * 0.48 - (sm ? 14 : 34)) / 11.5, g.sx, 2.4 * g.sx);
    g.X = x => g.ox + x * g.sx; g.Y = y => g.oy - y * g.sy;
  },
};

// ---------- what can be pressed ----------
const nextStop = s => {
  if (JOBS[s.job].parts[s.part + 1]) return [s.job, s.part + 1];
  return s.job === "free" ? null : [JOB_IDS[JOB_IDS.indexOf(s.job) + 1] ?? "free", 0];
};
const nextText = s => { const n = nextStop(s); return n?.[1] ? "Câu tiếp ▸" : n?.[0] === "free" ? "Bàn dựng ảnh ▸" : "Việc tiếp ▸"; };
const GUESS = ["a", "b", "c"];
const MIRRORS = { plane: "Gương phẳng", concave: "Gương cầu lõm", convex: "Gương cầu lồi" };

function buttons(s, g) {
  const out = [], sm = g.small, ids = [...JOB_IDS, "free"], r = sm ? 10 : 15;
  const bx = g.pad, bw = g.w - g.pad * 2;
  ids.forEach((id, i) => out.push({ id: `job-${id}`, job: id, n: JOBS[id].n, x: bx + bw - (sm ? 6 : 14) - r - (ids.length - 1 - i) * (r * 2 + (sm ? 3.5 : 8)), y: sm ? 15 : 29, r }));
  const h = sm ? 26 : 38, y = sm ? 71 : 90;
  if (locked(s)) {
    const gap = sm ? 5 : 12, w = Math.min(sm ? 140 : 290, (bw - (sm ? 10 : 28) - gap * 2) / 3);
    partOf(s).options.forEach((text, i) => out.push({ id: `guess-${GUESS[i]}`, guess: GUESS[i], ticket: true, text, x: g.w / 2 + (i - 1) * (w + gap) - w / 2, y, w, h }));
  } else if (s._passed && nextStop(s)) {
    const w = sm ? 92 : 168;
    out.push({ id: "next", ticket: true, text: nextText(s), x: bx + bw - (sm ? 5 : 14) - w, y: y + (sm ? 1 : 2), w, h: h - (sm ? 2 : 4) });
  }
  const more = again(s);
  if (more) { const w = sm ? 98 : 170; out.push({ id: "again", ticket: true, text: more.text, x: bx + bw - (sm ? 5 : 14) - w - (s._passed ? (sm ? 97 : 178) : 0), y: y + (sm ? 1 : 2), w, h: h - (sm ? 2 : 4) }); }
  if (s.job === "beam" && s.part === 0 && !s.lamp) { const q = g.at(-LAMP, g.lampR); out.push({ id: "lamp", ticket: true, off: locked(s), text: "Bật đèn", x: Math.max(sm ? 5 : 30, q.x - (sm ? 104 : 210)), y: q.y - (sm ? 15 : 26), w: sm ? 66 : 128, h: sm ? 26 : 44 }); }
  if (s.job === "swap" && s.part === 1 && !locked(s)) out.push({ id: "film", ticket: true, text: s.film ? "Đổi sang bìa giấy" : "Đổi sang bìa trong", ...g.film });
  if (s.job === "tall" && canChange(s, "friend")) Object.keys(FRIENDS).forEach((id, i) => { const w = sm ? 38 : 84, x = g.w - (3 - i) * (w + (sm ? 3 : 8)) - (sm ? 1 : 8); out.push({ id: `friend-${id}`, friend: id, on: s.friend === id, ticket: true, text: FRIENDS[id].name, x, y: g.top + (sm ? 7 : 18), w, h: sm ? 22 : 34 }); });
  if (s.job === "free") { const n = 3, gap = sm ? 5 : 14, w = (g.w - g.pad * 2 - gap * (n - 1)) / n; Object.keys(MIRRORS).forEach((id, i) => out.push({ id: `mirror-${id}`, mirror: id, on: s.mirrorType === id, x: g.pad + i * (w + gap), y: g.tray.y, w, h: g.tray.h })); }
  return out;
}
/** Once a puzzle is solved there is another one of the same kind. */
const again = s => (!s._passed ? null : s.job === "beam" && s.part === 1 ? { key: "starNo", n: STARS.length, text: "Đổi chỗ sao" } : s.job === "seek" ? { key: "duckNo", n: DUCKS.length, text: "Vịt trốn lại" } : null);
const inButton = (b, p, pad) => (b.r ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + pad : p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad);

// ---------- job 1 ----------
function drawBeam(ctx, s, g) {
  const sm = g.small, k = sm ? 0.42 : 1, P = g.P;
  picture(ctx, "beam", 0, g.top, g.w, g.hh, (q, w, h) => {
    const y = v => v - g.top;
    wallpaper(q, 0, 0, w, h, sm ? 14 : 34, "#64204d", "#6f2656");
    q.fillStyle = down(q, h * 0.75, h, "rgba(30,5,28,0)", "rgba(30,5,28,.55)"); q.fillRect(0, 0, w, h);
    const R = g.R + (sm ? 17 : 40);
    q.save(); q.beginPath(); q.rect(0, 0, w, y(P.y) + (sm ? 9 : 22)); q.clip();
    q.fillStyle = GOLD; oval(q, P.x, y(P.y), R + (sm ? 3 : 7)); q.fillStyle = "#b8773b"; oval(q, P.x, y(P.y), R + (sm ? 1.5 : 3));
    const sky = q.createRadialGradient(P.x, y(P.y), R * 0.1, P.x, y(P.y), R); sky.addColorStop(0, "#4b2060"); sky.addColorStop(1, "#24103a"); q.fillStyle = sky; oval(q, P.x, y(P.y), R);
    for (let i = 0; i < 60; i++) { const a = -Math.PI * rnd(i, 3), d = R * (0.25 + 0.72 * rnd(i, 5)); q.fillStyle = `rgba(255,240,220,${0.15 + 0.4 * rnd(i, 9)})`; oval(q, P.x + Math.cos(a) * d, y(P.y) + Math.sin(a) * d, (sm ? 0.6 : 1.2) * (0.6 + rnd(i, 2))); }
    q.restore();
    const n = sm ? 15 : 23;
    for (let i = 0; i <= n; i++) { const a = -Math.PI * (i / n), x = P.x + Math.cos(a) * (R + (sm ? 2 : 5)), yy = y(P.y) + Math.sin(a) * (R + (sm ? 2 : 5)); glow(q, x, yy, 12 * k + 5, "rgba(255,220,120,.4)"); q.fillStyle = i % 2 ? "#fff0bd" : "#ffb39f"; oval(q, x, yy, sm ? 2.4 : 5); }
    // the counter of the shooting gallery
    const cy = y(P.y) + (sm ? 9 : 22);
    q.fillStyle = down(q, cy, h, "#b13a68", "#6d1d48"); q.fillRect(0, cy, w, h - cy);
    q.fillStyle = CREAM; for (let x = 0; x < w; x += sm ? 20 : 48) { q.beginPath(); q.arc(x + (sm ? 10 : 24), cy + (sm ? 2 : 4), sm ? 10 : 24, 0, Math.PI); q.fill(); }
    q.fillStyle = "#ffd9a0"; q.fillRect(0, cy - (sm ? 2 : 5), w, sm ? 5 : 11);
  });
  const tilt = s._tilt ?? s.tilt, b = beam(tilt), paper = s.surface === "paper", on = s.lamp;
  const wide = s.part === 2, lit = s._glow ?? 1; // 0…1: how far the light has got since the lamp went on
  // stars
  const showStar = (deg, name, golden, hit) => {
    const q = g.at(deg, g.R), r = sm ? (golden ? 13 : 12) : golden ? 27 : 25;
    line(ctx, "rgba(255,245,228,.35)", sm ? 0.8 : 1.5, q.x, q.y, g.at(deg, g.R + (sm ? 17 : 40)).x, g.at(deg, g.R + (sm ? 17 : 40)).y);
    if (hit) glow(ctx, q.x, q.y, r * 3.4, "rgba(255,220,110,.75)");
    ctx.fillStyle = hit ? "#ffe27a" : golden ? "#d9a63f" : "#b9a5c9"; ctx.strokeStyle = hit ? "#fff" : "rgba(255,245,228,.6)"; ctx.lineWidth = sm ? 1 : 2;
    star(ctx, q.x, q.y, r * (hit ? 1.12 : 1), hit ? Math.sin((s._clock ?? 0) * 5) * 0.12 : 0, 0.56); ctx.fill(); ctx.stroke();
    if (name) txt(ctx, name, q.x, q.y + 1, { size: sm ? 11 : 20, weight: 800, align: "center" });
  };
  if (s.part === 0) for (const id of GUESS) showStar(FIRST_STARS[id], id.toUpperCase(), false, on && lit >= 1 && Math.abs(FIRST_STARS[id] - b.out) <= 2);
  if (s.part === 1) showStar(starOf(s), "", true, Math.abs(b.out - starOf(s)) <= 2 && !locked(s));

  // the dial turns with the mirror: 0 is the normal
  const dial = g.R * (sm ? 0.5 : 0.42);
  ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(tilt * RAD);
  ctx.fillStyle = "rgba(255,245,228,.09)"; ctx.beginPath(); ctx.arc(0, 0, dial, Math.PI, 0); ctx.fill();
  for (let a = -90; a <= 90; a += 10) { const big = a % 30 === 0, c = Math.sin(a * RAD), d = -Math.cos(a * RAD); line(ctx, "rgba(255,245,228,.5)", big ? 1.4 : 0.8, c * dial, d * dial, c * dial * (big ? 0.9 : 0.94), d * dial * (big ? 0.9 : 0.94)); if (big && !sm && !wide) txt(ctx, `${Math.abs(a)}°`, c * dial * 0.81, d * dial * 0.81, { size: 11, color: "rgba(255,245,228,.7)", align: "center" }); }
  ctx.restore();
  const top = g.at(tilt, g.R * (sm ? 0.72 : 0.66));
  dashed(ctx, "#fff5e4", sm ? 1.2 : 2, sm ? [4, 3] : [8, 6], P.x, P.y, top.x, top.y);
  ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(tilt * RAD); const sq = sm ? 6 : 13; line(ctx, "#fff5e4", sm ? 1 : 1.6, sq, 0, sq, -sq, 0, -sq); ctx.restore(); // the right angle
  tag(ctx, g, "pháp tuyến", top.x, top.y - (sm ? 6 : 10), { size: sm ? 9 : 13, fill: "rgba(58,16,48,.8)", color: CREAM, edge: null });

  // light
  const from = g.at(-LAMP, g.lampR);
  if (!on) dashed(ctx, "rgba(255,226,122,.5)", sm ? 1.2 : 2, [2, 7], from.x, from.y, P.x, P.y); // where the lamp points
  if (on && !wide) {
    const a = Math.min(1, lit * 2), c = clamp(lit * 2 - 1, 0, 1), far = g.R + (Math.abs(b.out - (s.part === 1 ? starOf(s) : 30)) <= 2 ? 0 : sm ? 14 : 36);
    if (s.part === 1 && Math.abs(tilt) > 0.4) { // where the reflected light went before the mirror was turned
      const o = g.at(LAMP, g.R + (sm ? 10 : 24)); dashed(ctx, "rgba(255,245,228,.55)", sm ? 1.2 : 2, [3, 5], P.x, P.y, o.x, o.y);
    }
    ray(ctx, from.x, from.y, from.x + (P.x - from.x) * a, from.y + (P.y - from.y) * a, { w: sm ? 2.2 : 4 });
    if (c > 0) { const e = g.at(b.out, far * c); ray(ctx, P.x, P.y, e.x, e.y, { w: sm ? 2.2 : 4 }); }
    if (!locked(s) && lit >= 1) {
      const arcR = dial * (sm ? 0.62 : 0.6);
      const wedge = (a0, a1, col, name) => {
        ctx.strokeStyle = col; ctx.lineWidth = sm ? 2 : 3.5; ctx.beginPath(); ctx.arc(P.x, P.y, arcR, Math.min(a0, a1) * RAD - Math.PI / 2, Math.max(a0, a1) * RAD - Math.PI / 2); ctx.stroke();
      };
      wedge(-LAMP, tilt, "#ff9d86"); wedge(tilt, b.out, "#8fd0ff");
      const i = Math.round(b.i), lab = (deg, text, side) => { const q = g.at(deg, dial * (sm ? 1.12 : 1.06)); tag(ctx, g, text, q.x + side * (sm ? 10 : 24), q.y, { size: sm ? 9.5 : 15 }); };
      lab((tilt - LAMP) / 2 - (b.i < 16 ? 16 - b.i : 0), `i = ${i}°`, -1); lab((tilt + b.out) / 2 + (b.i < 16 ? 16 - b.i : 0), `i′ = ${i}°`, 1);
    }
    if (s.part === 1 && !locked(s)) {
      const t = Math.round(tilt);
      tag(ctx, g, `Gương quay ${Math.abs(t)}°`, P.x - Math.sign(t) * (sm ? 30 : 60), P.y + (sm ? 24 : 64), { size: sm ? 10 : 16 });
      const e = g.at((LAMP + b.out) / 2, g.R * (sm ? 0.86 : 0.84));
      if (Math.abs(t) > 1) tag(ctx, g, sm ? `tia quay ${Math.abs(2 * t)}°` : `tia phản xạ quay ${Math.abs(2 * t)}°`, e.x, e.y, { size: sm ? 9.5 : 14, fill: "#d9f4ff" });
    }
  }
  if (on && wide) {
    const n = FACETS.length, gap = (g.half * 1.5) / n, len = g.R * 0.9, dir = { x: Math.sin(-LAMP * RAD), y: -Math.cos(LAMP * RAD) };
    FACETS.forEach((lean, i) => {
      const x = P.x + (i - (n - 1) / 2) * gap, y = P.y - (paper ? 3 * k : 0);
      ray(ctx, x + dir.x * len, y + dir.y * len, x, y, { w: sm ? 1.3 : 2.4, at: 0.4 });
      const out = (LAMP + (paper ? 2 * lean : 0)) * RAD, L = len * (paper ? 0.72 : 0.92);
      ray(ctx, x, y, x + Math.sin(out) * L, y - Math.cos(out) * L, { w: sm ? 1.3 : 2.4, at: 0.7 });
    });
  }
  // the lamp: a little cannon of light
  ctx.save(); ctx.translate(from.x, from.y); ctx.rotate((180 - LAMP) * RAD); // its mouth looks at the mirror
  if (on) glow(ctx, 0, 0, 60 * k, "rgba(255,226,122,.6)");
  const z = sm ? 0.5 : 1; ctx.scale(z, z);
  ctx.fillStyle = "#ff8d73"; rr(ctx, -20, 6, 40, 40, 10); ctx.fill(); ctx.fillStyle = CORAL; rr(ctx, -14, 38, 28, 16, 7); ctx.fill();
  ctx.fillStyle = CREAM; poly(ctx, -26, -6, 26, -6, 20, 10, -20, 10); ctx.fill(); ctx.fillStyle = on ? "#fff3b8" : "#7f6a83"; rr(ctx, -22, -10, 44, 6, 3); ctx.fill();
  ctx.restore();
  // the stand and the mirror (or the sheet of paper)
  ctx.fillStyle = down(ctx, P.y, P.y + 60 * k, "#ffd98a", "#b8773b"); poly(ctx, P.x - 9 * k, P.y + 6 * k, P.x + 9 * k, P.y + 6 * k, P.x + 26 * k, P.y + (sm ? 20 : 48), P.x - 26 * k, P.y + (sm ? 20 : 48)); ctx.fill();
  ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(tilt * RAD);
  if (paper) { ctx.fillStyle = "#d9c9b4"; rr(ctx, -g.half, 2, g.half * 2, sm ? 5 : 10, 2); ctx.fill(); ctx.fillStyle = "#fffdf6"; ctx.beginPath(); ctx.moveTo(-g.half, 4 * k); for (let i = 0; i <= 40; i++) ctx.lineTo(-g.half + (g.half * i) / 20, -2 * k + (i % 2 ? 1.6 : -1.6) * k); ctx.lineTo(g.half, 4 * k); ctx.fill(); }
  else mirrorBar(ctx, -g.half, g.half, sm);
  ctx.restore();
  if (s.part === 1) for (const q of [-1, 1]) { const x = P.x + Math.cos(tilt * RAD) * q * (g.half + (sm ? 9 : 16)), y = P.y + Math.sin(tilt * RAD) * q * (g.half + (sm ? 9 : 16)); knob(ctx, x, y, sm ? 9 : 16, s._drag?.kind === "tilt" || s._hover === "tilt"); pullSign(ctx, x, y, sm ? 8 : 14, (tilt + 90) * RAD); }
  // Nhím at the counter
  const nx = sm ? 24 : 82, ny = g.bottom - (sm ? 6 : 20);
  pin(ctx, nx, ny, sm ? 0.62 : 1.5, q => nhimSide(q, s._clock, s._party ? 1.4 : on ? 0.8 : 0.3));
  if (wide) drawLens(ctx, s, g, paper);
}
/** A mirror seen edge-on: the bright face is on top (y = 0), the hatched back below. */
function mirrorBar(ctx, a, b, sm) {
  const t = sm ? 5 : 11;
  ctx.fillStyle = "#8c5a35"; rr(ctx, a - 2, 1, b - a + 4, t + 2, 3); ctx.fill();
  ctx.fillStyle = across(ctx, a, b, "#bfeaf7", "#ffffff", "#a9dced", "#eafaff"); ctx.fillRect(a, 0, b - a, sm ? 2.6 : 5);
  ctx.strokeStyle = "rgba(255,240,210,.55)"; ctx.lineWidth = 1; ctx.beginPath(); for (let x = a + 6; x < b; x += sm ? 7 : 13) { ctx.moveTo(x, t + 2); ctx.lineTo(x + (sm ? 3 : 6), sm ? 3.4 : 6); } ctx.stroke();
}
/** The face under a magnifying glass, and the tray with the other sheet. */
function drawLens(ctx, s, g, paper) {
  const { x, y, r } = g.lens, sm = g.small, u = r / 98;
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = "#3a1c4c"; ctx.fill(); ctx.clip();
  const pts = paper ? [[-110, 40], [-62, 21], [-30, 34], [6, 28], [38, 42], [78, 22], [118, 34]] : [[-110, 34], [118, 34]];
  ctx.fillStyle = paper ? "#fffdf6" : "#cfeefa"; ctx.beginPath(); pts.forEach(([a, b]) => ctx.lineTo(x + a * u, y + b * u)); ctx.lineTo(x + r, y + r); ctx.lineTo(x - r, y + r); ctx.fill();
  const spots = paper ? [[0, 0.5], [2, 0.5], [4, 0.5]] : [[0, 0.27], [0, 0.5], [0, 0.73]];
  for (const [i, t] of spots) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], px = x + (ax + (bx - ax) * t) * u, py = y + (ay + (by - ay) * t) * u, lean = Math.atan2(by - ay, bx - ax) / RAD;
    const go = (deg, L) => [px + Math.sin(deg * RAD) * L * u, py - Math.cos(deg * RAD) * L * u];
    dashed(ctx, CREAM, 1.1, [3, 3], px, py, ...go(lean, 56));
    ray(ctx, ...go(-LAMP, 130), px, py, { w: sm ? 1.2 : 2, at: 0.62 }); ray(ctx, px, py, ...go(LAMP + 2 * lean, 130), { w: sm ? 1.2 : 2, at: 0.42 });
  }
  ctx.restore();
  ctx.strokeStyle = GOLD; ctx.lineWidth = sm ? 3 : 7; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  tag(ctx, g, paper ? "mặt giấy, phóng to" : "mặt gương, phóng to", x, y + r + (sm ? 8 : 16), { size: sm ? 8.5 : 13 });
  if (locked(s)) return;
  const t = g.tray, d = s._drag?.kind === "sheet" && s._drag.moved ? s._drag : null, cx = d ? d.x : t.x + t.w / 2, cy = d ? d.y : t.y + t.h * 0.42;
  ctx.fillStyle = "rgba(58,16,48,.82)"; rr(ctx, t.x, t.y, t.w, t.h, sm ? 6 : 12); ctx.fill(); ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(255,245,228,.6)"; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
  ctx.save(); ctx.translate(cx, cy);
  if (paper) mirrorBar(ctx, -t.w * 0.4, t.w * 0.4, sm); else { ctx.fillStyle = "rgba(0,0,0,.25)"; rr(ctx, -t.w * 0.38, -t.h * 0.16, t.w * 0.78, t.h * 0.36, 3); ctx.fill(); ctx.fillStyle = "#fffdf6"; rr(ctx, -t.w * 0.4, -t.h * 0.22, t.w * 0.78, t.h * 0.36, 3); ctx.fill(); }
  ctx.restore();
  txt(ctx, paper ? "gương phẳng" : "tờ giấy trắng", t.x + t.w / 2, t.y + t.h * 0.78, { size: sm ? 9 : 14, color: CREAM, align: "center", weight: 700 });
}

// ---------- job 2: in perspective ----------
function spaceView(g, cam) {
  return p => { const q = project(cam, p); return { x: g.mid.x + g.F * q.x, y: g.mid.y - g.F * q.y, k: g.F / Math.max(q.depth, 1), depth: q.depth }; };
}
const ghostView = (g, s) => { const cam = camera(eyeAt(s._eye ?? s.eye), { x: 0, y: 5, z: 0 }); return { cam, at: spaceView(g, cam) }; };
const path3 = (ctx, at, pts) => { ctx.beginPath(); pts.forEach(p => { const q = at(p); ctx.lineTo(q.x, q.y); }); ctx.closePath(); };

function candle(ctx, at, p, h, { lit = false, dim = false, no = "", c = 0 } = {}) {
  const a = at({ x: p.x, y: 0, z: p.z }), b = at({ x: p.x, y: h, z: p.z }), r = 1.75 * a.k, tall = a.y - b.y;
  ctx.fillStyle = "rgba(20,4,18,.35)"; oval(ctx, a.x, a.y, r * 1.8, r * 0.8);
  ctx.fillStyle = "#c98a3e"; oval(ctx, a.x, a.y, r * 1.6, r * 0.7); ctx.fillStyle = "#ffd98a"; oval(ctx, a.x, a.y - r * 0.2, r * 1.45, r * 0.6);
  ctx.fillStyle = across(ctx, a.x - r, a.x + r, dim ? "#c7a7b6" : "#ffe9d0", dim ? "#efd9e2" : "#fffaf0", dim ? "#a98a9c" : "#e9bfa0");
  ctx.beginPath(); ctx.moveTo(a.x - r, b.y); ctx.lineTo(a.x - r, a.y - r * 0.2); ctx.quadraticCurveTo(a.x, a.y + r * 0.45, a.x + r, a.y - r * 0.2); ctx.lineTo(a.x + r, b.y); ctx.fill();
  ctx.save(); ctx.clip(); ctx.strokeStyle = CORAL; ctx.lineWidth = r * 0.5; for (let i = -1; i < 4; i++) { const y = b.y + (tall * (i + 0.3)) / 3; ctx.beginPath(); ctx.moveTo(a.x - r * 1.2, y + r * 0.6); ctx.lineTo(a.x + r * 1.2, y - r * 0.6); ctx.stroke(); } ctx.restore();
  ctx.fillStyle = dim ? "#e8ced9" : "#fffaf0"; oval(ctx, b.x, b.y, r, r * 0.42);
  line(ctx, INK, Math.max(1, r * 0.2), b.x, b.y, b.x + r * 0.1, b.y - r * 0.75);
  if (lit) {
    const f = r * (1.5 + 0.08 * Math.sin(c * 13) + 0.05 * Math.sin(c * 31)), y = b.y - r * 0.5;
    ctx.save(); ctx.globalCompositeOperation = "lighter"; glow(ctx, b.x, y - f, r * 9, "rgba(255,170,60,.42)"); ctx.restore();
    for (const [q, col] of [[1, "#ff9b3d"], [0.7, "#ffd65c"], [0.36, "#fffbe0"]]) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(b.x, y - f * 2.1 * q); ctx.quadraticCurveTo(b.x + f * 0.95 * q, y - f * 0.5 * q, b.x, y); ctx.quadraticCurveTo(b.x - f * 0.95 * q, y - f * 0.5 * q, b.x, y - f * 2.1 * q); ctx.fill(); }
  }
  if (no) { const y = a.y - Math.min(tall * 0.34, r * 3); ctx.fillStyle = CREAM; oval(ctx, a.x, y, r * 0.86); txt(ctx, no, a.x, y + 0.5, { size: Math.max(7, r * 1.25), align: "center", weight: 800 }); }
}
function drawGhost(ctx, s, g) {
  const sm = g.small, { at } = ghostView(g, s), turn = s._eye ?? s.eye, paper = s.part === 2;
  // a dark tent: the folds slide past as Nhím walks round
  ctx.fillStyle = down(ctx, g.top, g.bottom, "#3b1236", "#210a26"); ctx.fillRect(0, g.top, g.w, g.hh);
  const fold = g.w / 9, off = (((turn * g.w) / 60) % (fold * 2) + fold * 2) % (fold * 2);
  for (let x = -off; x < g.w; x += fold * 2) { ctx.fillStyle = across(ctx, x, x + fold, "rgba(138,42,92,0)", "rgba(138,42,92,.32)", "rgba(138,42,92,0)"); ctx.fillRect(x, g.top, fold, g.hh); }
  // the round table with squared paper: one square is 5 cm
  const ring = (r, y) => Array.from({ length: 40 }, (_, i) => ({ x: Math.cos((i / 40) * TAU) * r, y, z: Math.sin((i / 40) * TAU) * r }));
  path3(ctx, at, ring(43, -3)); ctx.fillStyle = "#4e1c2c"; ctx.fill();
  path3(ctx, at, ring(43, 0)); ctx.fillStyle = "#a04a4a"; ctx.fill(); ctx.strokeStyle = "#ffcf4d"; ctx.lineWidth = sm ? 1.2 : 2.5; ctx.stroke();
  path3(ctx, at, [[-20, -35], [20, -35], [20, 35], [-20, 35]].map(([x, z]) => ({ x, y: 0, z }))); ctx.fillStyle = "#f3dfcf"; ctx.fill();
  ctx.strokeStyle = "rgba(138,42,92,.35)"; ctx.lineWidth = 1; ctx.beginPath();
  const seg = (x0, z0, x1, z1) => { const a = at({ x: x0, y: 0, z: z0 }), b = at({ x: x1, y: 0, z: z1 }); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); };
  for (let x = -20; x <= 20; x += 5) seg(x, -35, x, 35);
  for (let z = -35; z <= 35; z += 5) seg(-20, z, 20, z);
  ctx.stroke();
  for (const z of [-30, -20, -10, 10, 20, 30]) for (const x of [17.6]) { const q = at({ x, y: 0, z }); if (Math.hypot(q.x - g.map.x, q.y - g.map.y) > g.map.r + (sm ? 16 : 36)) txt(ctx, String(Math.abs(z)), q.x, q.y, { size: clamp(q.k * 2.1, 7, 16), color: "#8a2a5c", align: "center", weight: 800 }); }
  // behind the glass
  const G = [[-GLASS.half, 0], [GLASS.half, 0], [GLASS.half, GLASS.height], [-GLASS.half, GLASS.height]].map(([x, y]) => ({ x, y, z: 0 }));
  const lift = s._drag?.kind === "back" && s._drag.moved ? 1 : 0;
  const spot = { x: s._cx ?? s.c2x, z: s._cz ?? s.c2z };
  if (!paper) candle(ctx, at, spot, s.c2h, { dim: true, no: "2", c: s._clock });
  else {
    const w = PAPER.w / 2, face = [[-w, 1], [w, 1], [w, PAPER.h], [-w, PAPER.h]].map(([x, y]) => ({ x: spot.x + x, y, z: spot.z }));
    const foot = [[-w, 0, 3], [w, 0, 3], [w, 0, -3], [-w, 0, -3]].map(([x, y, z]) => ({ x: spot.x + x, y, z: spot.z + z }));
    path3(ctx, at, foot); ctx.fillStyle = "#c98a3e"; ctx.fill(); path3(ctx, at, face); ctx.fillStyle = "#fff8ea"; ctx.fill(); ctx.strokeStyle = "#d3a77c"; ctx.lineWidth = 1.2; ctx.stroke();
  }
  // the image: the very same candle, drawn at its mirror place and seen only through the pane
  ctx.save(); path3(ctx, at, G); ctx.fillStyle = "rgba(190,235,245,.09)"; ctx.fill(); ctx.clip();
  ctx.globalAlpha = 0.8; candle(ctx, at, { x: FLAME.x, z: s._d1 ?? s.d1 }, FLAME.h, { lit: true, c: s._clock });
  ctx.globalAlpha = 1; ctx.restore();
  path3(ctx, at, G); ctx.strokeStyle = "#ffcf4d"; ctx.lineWidth = sm ? 2 : 4; ctx.lineJoin = "round"; ctx.stroke();
  const g0 = at({ x: -12, y: 25, z: 0 }), g1 = at({ x: -16, y: 15, z: 0 }); line(ctx, "rgba(255,255,255,.35)", sm ? 1.2 : 3, g0.x, g0.y, g1.x, g1.y);
  // in front of the glass
  candle(ctx, at, { x: FLAME.x, z: -(s._d1 ?? s.d1) }, FLAME.h, { lit: true, no: "1", c: s._clock });
  // names
  { const q = at({ x: FLAME.x, y: FLAME.h + 5.5, z: s._d1 ?? s.d1 }), e = eyeAt(turn), t = -e.z / ((s._d1 ?? s.d1) - e.z); if (Math.abs(e.x + (FLAME.x - e.x) * t) < GLASS.half) tag(ctx, g, "ảnh của nến 1", q.x, q.y - (sm ? 5 : 8), { size: sm ? 9 : 13, fill: MINT }); }
  const f1 = at({ x: FLAME.x, y: 0, z: -(s._d1 ?? s.d1) }), b1 = at({ x: spot.x, y: 0, z: spot.z });
  const gt = at({ x: turn > 55 ? 0 : GLASS.half * 0.45, y: GLASS.height, z: 0 }); tag(ctx, g, "tấm kính", gt.x, gt.y, { size: sm ? 9 : 13, fill: "#ffe7a6" });
  tag(ctx, g, "nến 1 đang cháy", f1.x - (sm ? 2 : 0), f1.y + (sm ? 14 : 34), { size: sm ? 9 : 13 });
  if (!locked(s)) {
    const text = paper ? "tờ giấy" : sm ? `nến 2: ${s.c2z} cm` : `nến 2, cách kính ${s.c2z} cm`;
    const q = at({ x: spot.x, y: 0, z: spot.z - 0.1 }); if (!s._met && !lift) { ctx.strokeStyle = MINT; ctx.lineWidth = sm ? 1.6 : 3; ctx.beginPath(); ctx.ellipse(q.x, q.y, q.k * 3.6 * (1 + 0.06 * Math.sin((s._clock ?? 0) * 4)), q.k * 1.7, 0, 0, TAU); ctx.stroke(); }
    tag(ctx, g, text, b1.x + (sm ? 38 : 104) * (paper ? 0 : 1), b1.y + (paper ? (sm ? 13 : 28) : 0), { size: sm ? 9 : 13, fill: s._drag?.kind === "back" ? "#ffe7a6" : undefined });
  }
  if (s.part === 1 && !locked(s)) drawCandleTray(ctx, s, g);
  drawMap(ctx, s, g, spot, turn);
}
const trayItem = (g, i) => ({ x: g.tray.x + i * (g.tray.w + (g.small ? 3 : 8)), y: g.tray.y, w: g.tray.w, h: g.tray.h });
function drawCandleTray(ctx, s, g) {
  const sm = g.small;
  HEIGHTS.forEach((h, i) => {
    const t = trayItem(g, i), on = s.c2h === h, k = (t.h * 0.56) / 18, x = t.x + t.w / 2, y = t.y + t.h - (sm ? 14 : 27);
    ctx.fillStyle = on ? "rgba(140,240,207,.92)" : "rgba(255,245,228,.88)"; rr(ctx, t.x, t.y, t.w, t.h, sm ? 6 : 12); ctx.fill(); ctx.strokeStyle = on ? "#fff" : "rgba(58,16,48,.4)"; ctx.lineWidth = on ? 2 : 1; ctx.stroke();
    ctx.fillStyle = "#e9a7bb"; rr(ctx, x - 1.8 * k * 1.4, y - h * k, 3.6 * k * 1.4, h * k, 2); ctx.fill(); line(ctx, INK, 1.2, x, y - h * k, x, y - h * k - (sm ? 2 : 4));
    txt(ctx, `${h} cm`, x, t.y + t.h - (sm ? 7 : 14), { size: sm ? 9 : 14, align: "center", weight: 800 });
  });
}
/** The table from above. Nhím walks round its rim. */
const mapNhim = (g, turn) => ({ x: g.map.x + Math.sin(turn * RAD) * g.map.r, y: g.map.y + Math.cos(turn * RAD) * g.map.r });
function drawMap(ctx, s, g, spot, turn) {
  const { x, y, r } = g.map, sm = g.small, q = r / 45, M = (a, z) => [x + a * q, y - z * q];
  ctx.fillStyle = "rgba(20,4,18,.55)"; oval(ctx, x, y, r + (sm ? 11 : 24)); ctx.fillStyle = "#a04a4a"; oval(ctx, x, y, r * 0.96); ctx.strokeStyle = GOLD; ctx.lineWidth = sm ? 1.2 : 2; ctx.beginPath(); ctx.arc(x, y, r * 0.96, 0, TAU); ctx.stroke();
  ctx.fillStyle = "#f3dfcf"; ctx.fillRect(x - 20 * q, y - 35 * q, 40 * q, 70 * q);
  ctx.strokeStyle = "rgba(138,42,92,.25)"; ctx.lineWidth = 0.7; ctx.beginPath(); for (let i = -20; i <= 20; i += 5) { ctx.moveTo(...M(i, -35)); ctx.lineTo(...M(i, 35)); } for (let i = -35; i <= 35; i += 5) { ctx.moveTo(...M(-20, i)); ctx.lineTo(...M(20, i)); } ctx.stroke();
  const e = mapNhim(g, turn), eye = eyeAt(turn), d1 = s._d1 ?? s.d1, mark = (a, z, col, text) => { const [mx, my] = M(a, z); ctx.fillStyle = col; oval(ctx, mx, my, sm ? 5 : 9); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke(); if (text) txt(ctx, text, mx, my + 0.5, { size: sm ? 8 : 12, align: "center", weight: 800 }); };
  if (s._met && s.part < 2) { // the light: candle 1 → glass → eye, and the dashed way back to the image
    const t = -eye.z / (d1 - eye.z), gx = eye.x + (FLAME.x - eye.x) * t, [hx, hy] = M(gx, 0), [ax, ay] = M(FLAME.x, -d1), [bx, by] = M(FLAME.x, d1);
    if (Math.abs(gx) <= GLASS.half) { ray(ctx, ax, ay, hx, hy, { w: sm ? 1.2 : 2 , color: "#e88a2d" }); ray(ctx, hx, hy, hx + (hx - bx) * 9, hy + (hy - by) * 9 > e.y - 6 ? e.y - 6 : hy + (hy - by) * 9, { w: 0.01, alpha: 0 }); const L = Math.hypot(e.x - hx, e.y - hy), dx = hx - bx, dy = hy - by, D = Math.hypot(dx, dy) || 1; ray(ctx, hx, hy, hx + (dx / D) * L * 0.86, hy + (dy / D) * L * 0.86, { w: sm ? 1.2 : 2, color: "#e88a2d" }); dashed(ctx, "#0c8f6d", sm ? 1.3 : 2, [4, 3], hx, hy, bx, by); }
  }
  line(ctx, "#2f8fb0", sm ? 2.5 : 4.5, ...M(-GLASS.half, 0), ...M(GLASS.half, 0));
  if (s.part === 2) line(ctx, "#ffffff", sm ? 3 : 6, ...M(spot.x - 7, spot.z), ...M(spot.x + 7, spot.z)), line(ctx, "#b47b52", 1, ...M(spot.x - 7, spot.z + 1.5), ...M(spot.x + 7, spot.z + 1.5)); else mark(spot.x, spot.z, "#f5c9d6", "2");
  mark(FLAME.x, -d1, GOLD, "1");
  fromAbove(ctx, "nhim", e.x, e.y, sm ? 9.5 : 18, Math.atan2(y - e.y, x - e.x));
  if (!locked(s)) { ctx.strokeStyle = MINT; ctx.lineWidth = sm ? 1.5 : 2.5; ctx.beginPath(); ctx.arc(e.x, e.y, (sm ? 13 : 24) + Math.sin((s._clock ?? 0) * 4), 0, TAU); ctx.stroke(); }
  txt(ctx, "nhìn từ trên", x, y - r - (sm ? 5 : 12), { size: sm ? 8.5 : 13, color: CREAM, align: "center", weight: 700 });
}

// ---------- job 3: from above ----------
function drawSeek(ctx, s, g) {
  const sm = g.small, { X, Y, S } = g, duck = duckOf(s), [m0, m1] = ROOM.mirror;
  picture(ctx, "seek", 0, g.top, g.w, g.hh, (q, w, h) => {
    const y = v => Y(v) - g.top;
    wallpaper(q, 0, 0, w, h, sm ? 14 : 34, "#4c1840", "#561d48");
    q.fillStyle = "#2c1038"; rr(q, X(0), y(-1.75), 6 * S, 1.75 * S, sm ? 4 : 10); q.fill(); // the world behind the mirror
    for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { q.fillStyle = "rgba(140,240,207,.07)"; q.fillRect(X(i / 2), y(-0.5 * (j + 1)) + (j === 3 ? 0.25 * S : 0), S / 2, S / 2 - (j === 3 ? 0.25 * S : 0)); }
    q.fillStyle = "#ffe9d6"; q.fillRect(X(0), y(0), 6 * S, 3.6 * S);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) { q.fillStyle = "#f7b7bd"; q.fillRect(X(i / 2), y(j / 2), S / 2, Math.min(S / 2, y(3.6) - y(j / 2))); }
    q.fillStyle = down(q, y(0), y(0.5), "rgba(58,16,48,.28)", "rgba(58,16,48,0)"); q.fillRect(X(0), y(0), 6 * S, S / 2);
    q.strokeStyle = "#7a2b52"; q.lineWidth = sm ? 3 : 7; q.strokeRect(X(0), y(0), 6 * S, 3.6 * S);
    for (let i = 0; i <= 12; i++) { const px = X(i / 2); q.fillStyle = i % 2 ? "#fff0bd" : "#ffb39f"; oval(q, px, y(3.6) + (sm ? 0 : 1), sm ? 1.6 : 3.6); }
  });
  txt(ctx, "sau gương: không có ánh sáng ở đây", X(3), Y(-1.75) + (sm ? 8 : 18), { size: sm ? 9 : 14, color: "rgba(140,240,207,.85)", align: "center", weight: 600 });
  const second = s.part === 1, a = bounce(duck, s._m1 ?? s.m1, LOOKERS.nhim), b = second ? bounce(duck, s._m2 ?? s.m2, LOOKERS.tho) : null;
  const image = { x: X(duck.x), y: Y(-duck.y) }, open = !locked(s);
  const see = (r, who, col) => {
    const p = q => [X(q.x), Y(q.y)];
    if (r.wallIn) return ray(ctx, ...p(r.from), ...p(r.wallIn), { w: sm ? 2 : 3.4, color: SUN });
    const hit = r.hit, L = Math.hypot(X(r.end.x) - X(r.at.x), Y(r.end.y) - Y(r.at.y)), cut = hit ? (L - S * 0.24) / L : 1;
    ray(ctx, ...p(r.from), ...p(r.at), { w: sm ? 2 : 3.4, color: SUN }); ray(ctx, ...p(r.at), X(r.at.x) + (X(r.end.x) - X(r.at.x)) * cut, Y(r.at.y) + (Y(r.end.y) - Y(r.at.y)) * cut, { w: sm ? 2 : 3.4, color: SUN });
    if (hit) dashed(ctx, col, sm ? 1.6 : 3, sm ? [4, 3] : [8, 6], X(r.at.x), Y(0), image.x, image.y);
    const n = Y(0.62); dashed(ctx, "rgba(58,16,48,.75)", sm ? 1 : 1.5, [4, 3], X(r.at.x), Y(0), X(r.at.x), n); // the normal
  };
  // folding screens and everybody in the room
  if (open) { see(a, "Nhím", MINT); if (b) see(b, "Thỏ", "#ffb3a5"); }
  for (const [x, y0, y1] of duck.screens) { const n = 5; ctx.strokeStyle = "#5d1f5e"; ctx.lineWidth = sm ? 4 : 9; ctx.lineJoin = "round"; ctx.beginPath(); for (let i = 0; i <= n; i++) ctx.lineTo(X(x) + (i % 2 ? 1 : -1) * S * 0.035, Y(y0 + ((y1 - y0) * i) / n)); ctx.stroke(); ctx.strokeStyle = "#c86bb0"; ctx.lineWidth = sm ? 1.5 : 3.5; ctx.stroke(); }
  if (open && (a.hit || b?.hit)) {
    ctx.save(); ctx.globalAlpha = 0.62; ctx.translate(image.x, image.y); ctx.scale(1, -1); fromAbove(ctx, "duck", 0, 0, S * 0.24, 0.5); ctx.restore();
    ctx.setLineDash([4, 4]); ctx.strokeStyle = MINT; ctx.lineWidth = sm ? 1.4 : 2.4; ctx.beginPath(); ctx.arc(image.x, image.y, S * 0.36, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    tag(ctx, g, "ảnh của Vịt", image.x + (sm ? 38 : 88), image.y - (sm ? 9 : 14), { size: sm ? 9.5 : 14, fill: MINT });
    if (s._met) for (const [y0, y1] of [[0, duck.y], [-duck.y, 0]]) { const x = X(duck.x) - S * 0.42; line(ctx, y0 < 0 ? MINT : "#8a2a5c", sm ? 1.2 : 2, x, Y(y0) + 2, x, Y(y1) - 2); tag(ctx, g, `${nice(duck.y)} m`, x, Y((y0 + y1) / 2), { size: sm ? 9 : 13 }); }
  }
  // the mirror
  ctx.fillStyle = "#8c5a35"; ctx.fillRect(X(m0) - 3, Y(0) - (sm ? 6 : 13), (m1 - m0) * S + 6, sm ? 6 : 13);
  ctx.fillStyle = across(ctx, X(m0), X(m1), "#bfeaf7", "#ffffff", "#a9dced", "#ffffff", "#bfeaf7"); ctx.fillRect(X(m0), Y(0) - (sm ? 3 : 6), (m1 - m0) * S, sm ? 3.5 : 7);
  fromAbove(ctx, "duck", X(duck.x), Y(duck.y), S * 0.24, 0.5);
  const n = LOOKERS.nhim, t = LOOKERS.tho, aim = (who, m) => Math.atan2(-who.y, m - who.x);
  fromAbove(ctx, "nhim", X(n.x) + S * 0.1, Y(n.y) + S * 0.12, S * 0.27, open ? aim(n, s._m1 ?? s.m1) : -2.2);
  if (second) fromAbove(ctx, "tho", X(t.x) - S * 0.06, Y(t.y) + S * 0.12, S * 0.26, open ? aim(t, s._m2 ?? s.m2) : -1.2);
  const nm = { size: sm ? 10 : 14 }; tag(ctx, g, "Nhím", X(n.x) + S * 0.1, Y(n.y) + S * 0.52, nm); tag(ctx, g, "Vịt", X(duck.x), Y(duck.y) + S * 0.44, nm); if (second) tag(ctx, g, "Thỏ", X(t.x), Y(t.y) + S * 0.52, nm);
  // places to look at
  if (!open) { const m = SEEK_MARKS(s); if (!second) for (const id of GUESS) { const x = X(m[id]); ctx.fillStyle = GOLD; oval(ctx, x, Y(0) - (sm ? 14 : 30), sm ? 9 : 17); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke(); txt(ctx, id.toUpperCase(), x, Y(0) - (sm ? 13.5 : 29.5), { size: sm ? 11 : 20, align: "center", weight: 800 }); line(ctx, GOLD, 2, x, Y(0) - (sm ? 5 : 13), x, Y(0)); } return; }
  const sticker = (m, key, who) => { const x = X(m), y = Y(0) - (sm ? 15 : 34), r = sm ? 11 : 21; line(ctx, GOLD, sm ? 2 : 4, x, Y(0), x, y + r); knob(ctx, x, y, r, s._drag?.key === key || s._hover === key); eye(ctx, x, y - r * 0.12, r * 0.3); pullSign(ctx, x, y + r * 0.02, r, 0); if (second) tag(ctx, g, who, x, y - r - (sm ? 7 : 13) - (key === "m2" && Math.abs(X(s._m1 ?? s.m1) - x) < (sm ? 58 : 92) ? (sm ? 15 : 22) : 0), { size: sm ? 9 : 13 }); };
  if (second) sticker(s._m2 ?? s.m2, "m2", "Thỏ nhìn"); sticker(s._m1 ?? s.m1, "m1", "Nhím nhìn");
}

// ---------- job 4: from the side ----------
function drawTall(ctx, s, g) {
  const sm = g.small, { X, Y, S } = g, f = friendOf(s), top = s._top ?? s.top, bottom = s._bottom ?? s.bottom, d = s._stand ?? s.stand, v = sight(f, bottom, top), hide = s.part === 1 && locked(s);
  picture(ctx, "tall", 0, g.top, g.w, g.hh, (q, w, h) => {
    const y = u => Y(u) - g.top;
    wallpaper(q, 0, 0, g.wall, h, sm ? 13 : 30, "#ffd8cf", "#ffe4da");
    q.fillStyle = down(q, 0, h, "#47204f", "#2c1038"); q.fillRect(g.wall, 0, w - g.wall, h);
    for (let i = 0; i * (sm ? 26 : 60) < w - g.wall; i++) { q.fillStyle = "rgba(140,240,207,.045)"; q.fillRect(g.wall + i * (sm ? 26 : 60), 0, sm ? 13 : 30, h); }
    q.fillStyle = "#b8476f"; q.fillRect(0, y(0), g.wall, h); q.fillStyle = "#cf5f84"; for (let i = 0; i < g.wall; i += sm ? 24 : 56) q.fillRect(i, y(0), sm ? 12 : 28, h);
    q.fillStyle = "#7a2b52"; q.fillRect(0, y(0), g.wall, sm ? 2 : 4); q.fillStyle = "rgba(140,240,207,.12)"; q.fillRect(g.wall, y(0), w, h);
    garland(q, g.card.x + g.card.w, 4, g.wall, 4, sm ? 6 : 16, 9, sm ? 2 : 4.5);
    q.fillStyle = across(q, g.wall - 1, g.wall + (sm ? 6 : 12), "#8c4a63", "#5e2749"); q.fillRect(g.wall, 0, sm ? 6 : 12, y(0)); // the wall, cut through
    for (let u = 0; u <= 200; u += 10) { const big = u % 50 === 0; q.fillStyle = "rgba(255,245,228,.75)"; q.fillRect(g.wall + (sm ? 6 : 12), y(u), big ? (sm ? 5 : 11) : sm ? 2.5 : 6, 1); if (big) txt(q, `${u}`, g.wall + (sm ? 13 : 28), y(u), { size: sm ? 8 : 12, color: "rgba(255,245,228,.8)", weight: 600 }); }
  });
  if (!sm) txt(ctx, "sau gương: chỗ của ảnh", g.wall + (g.w - g.wall) * 0.62, g.bottom - 18, { size: 13, color: "rgba(140,240,207,.85)", align: "center" });
  const body = X(d) + 0, imageX = g.wall + d * S, E = Y(f.eye);
  const stand = (x, mirrored, alpha, y0 = 0, y1 = 999) => { ctx.save(); ctx.globalAlpha *= alpha; ctx.beginPath(); ctx.rect(x - 70 * S, Y(y1), 140 * S, (y1 - y0) * S + (y0 <= 0 ? 20 : 0)); ctx.clip(); ctx.translate(x, Y(0)); ctx.scale(mirrored ? -S : S, S); ctx.translate(-12, 0); friendBody(ctx, s.friend, false, s._clock); ctx.restore(); };
  // the image, as far behind the mirror as the friend stands in front; only the part that is seen is bright
  stand(imageX, true, 0.22); if (v.seen > 0 && !hide) stand(imageX, true, 0.6, v.from, v.to >= f.H ? 999 : v.to);
  // light: body → mirror → eye, and dashed on to the image
  const lightOf = (y, name) => {
    const w = (y + f.eye) / 2, there = w >= bottom && w <= top;
    if (there) { ray(ctx, body, Y(y), g.wall, Y(w), { w: sm ? 1.6 : 2.8, color: SUN }); ray(ctx, g.wall, Y(w), body + (sm ? 3 : 5), E, { w: sm ? 1.6 : 2.8, color: SUN }); dashed(ctx, MINT, sm ? 1.2 : 2, sm ? [4, 3] : [7, 6], g.wall, Y(w), imageX, Y(y)); }
    else { ray(ctx, body, Y(y), g.wall, Y(w), { w: sm ? 1.4 : 2.4, color: "#ff8d73" }); const r = sm ? 4 : 8; line(ctx, "#c2263c", sm ? 2 : 3.6, g.wall - r * 2, Y(w) - r, g.wall, Y(w) + r); line(ctx, "#c2263c", sm ? 2 : 3.6, g.wall - r * 2, Y(w) + r, g.wall, Y(w) - r); }
    return there;
  };
  if (!hide) {
    lightOf(0); lightOf(f.H);
    if (s.part === 0 && v.from > 0) lightOf(v.from);
  }
  stand(body, false, 1);
  // which part of the body is seen
  if (!hide) {
    const x = body - (sm ? 30 : 72) * (s.friend === "huou" ? 1.15 : 1) * (sm ? 0.95 : 1);
    line(ctx, "rgba(58,16,48,.35)", sm ? 2.4 : 5, x, Y(0), x, Y(f.H)); if (v.seen > 0) line(ctx, "#f3a712", sm ? 4 : 9, x, Y(v.from), x, Y(v.to));
    tag(ctx, g, v.whole ? "thấy cả người" : v.seen > 0 ? (sm ? `${nice(v.from, 0)}–${nice(v.to, 0)} cm` : `thấy từ ${nice(v.from, 0)} tới ${nice(v.to, 0)} cm`) : "không thấy", x, Y(f.H) - (sm ? 9 : 18), { size: sm ? 9 : 13, fill: "#ffe7a6", left: g.card.x + g.card.w + 3 });
  }
  // the mirror on the wall
  const mt = Y(top), mb = Y(bottom), mw = sm ? 4 : 8;
  ctx.fillStyle = "#8c5a35"; rr(ctx, g.wall - 1, mt - 2, mw + 3, mb - mt + 4, 2); ctx.fill(); ctx.fillStyle = down(ctx, mt, mb, "#bfeaf7", "#ffffff", "#a9dced", "#eafaff"); ctx.fillRect(g.wall - (sm ? 2 : 4), mt, sm ? 4 : 7, mb - mt);
  if (s.part === 1 && !hide && v.whole) for (const [a, b] of [[v.high, top], [bottom, v.low]]) if (b - a > 0.5) { ctx.save(); ctx.beginPath(); ctx.rect(g.wall - (sm ? 9 : 18), Y(b), sm ? 11 : 22, (b - a) * S); ctx.clip(); ctx.fillStyle = "rgba(194,38,60,.25)"; ctx.fillRect(g.wall - 20, Y(b), 24, (b - a) * S); for (let y = Y(b) - 20; y < Y(a) + 4; y += sm ? 5 : 9) line(ctx, "#c2263c", 1.4, g.wall - 20, y + 20, g.wall + 4, y); ctx.restore(); }
  const size = top - bottom;
  if (s.part === 1) {
    if (!locked(s)) for (const [key, y, q] of [["top", mt, -1], ["bottom", mb, 1]]) { const r = sm ? 10 : 17; knob(ctx, g.wall, y + q * r * 0.9, r, s._drag?.key === key || s._hover === key); pullSign(ctx, g.wall, y + q * r * 0.9, r, Math.PI / 2); }
    tag(ctx, g, `gương ${nice(size, 0)} cm`, g.wall + (sm ? 44 : 92), Y((top + bottom) / 2), { size: sm ? 10 : 15, fill: "#d9f4ff" });
  } else tag(ctx, g, "gương", g.wall, mt - (sm ? 10 : 18), { size: sm ? 9.5 : 14, fill: "#d9f4ff" });
  // how far away
  const fy = Y(0) + (sm ? 6 : 19); if (!sm) { line(ctx, CREAM, 2, body, fy, g.wall - 2, fy); tag(ctx, g, `cách gương ${Math.round(d)} cm`, Math.max((body + g.wall) / 2 + 12, body + 92), fy, { size: 13 }); } else tag(ctx, g, `${Math.round(d)} cm`, Math.max((body + g.wall) / 2, body + 29), fy, { size: 9 });
  if (canChange(s, "stand")) { const r = sm ? 8 : 14, x = body - (sm ? 0 : 0), y = fy; knob(ctx, x, y, r, s._drag?.key === "stand" || s._hover === "stand"); pullSign(ctx, x, y, r, 0); }
  drawFace(ctx, s, g, f, bottom, top, hide);
}
/** What the friend sees. The patch of glass that is used is half as tall as the friend, at any distance. */
function drawFace(ctx, s, g, f, bottom, top, hide) {
  const { x, y, w, h } = g.card, sm = g.small, k = (h - (sm ? 26 : 62)) / 212, y0 = y + h - (sm ? 4 : 12), m = u => y0 - u * k, cx = x + w / 2, half = Math.min(w * 0.42, 34 * k * 1.25);
  ctx.fillStyle = "rgba(58,16,48,.9)"; rr(ctx, x, y, w, h, sm ? 6 : 14); ctx.fill(); ctx.strokeStyle = GOLD; ctx.lineWidth = sm ? 1.4 : 2.5; ctx.stroke();
  block(ctx, sm ? `${f.name} thấy` : `${f.name} thấy trong gương`, x + 4, y + (sm ? 3 : 8), w - 8, sm ? 14 : 40, { size: sm ? 10 : 15, color: CREAM, align: "center", weight: 700 });
  ctx.fillStyle = "#ffd8cf"; rr(ctx, x + (sm ? 3 : 8), m(209), w - (sm ? 6 : 16), 209 * k, sm ? 3 : 7); ctx.fill();
  ctx.fillStyle = "#8c5a35"; rr(ctx, cx - half - 3, m(top) - 3, half * 2 + 6, (top - bottom) * k + 6, 3); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.rect(cx - half, m(top), half * 2, (top - bottom) * k); ctx.clip(); ctx.fillStyle = down(ctx, m(top), m(bottom), "#d5f2fb", "#a9d9ea"); ctx.fillRect(cx - half, m(top), half * 2, (top - bottom) * k);
  if (hide) txt(ctx, "?", cx, m((top + bottom) / 2), { size: sm ? 22 : 46, align: "center", weight: 800 }); else { ctx.translate(cx, m(f.eye / 2)); ctx.scale(k / 2, k / 2); friendBody(ctx, s.friend, true, s._clock); }
  ctx.restore();
}

// ---------- job 5: in a room, in perspective ----------
const SWAP = { cam: { x: 104, y: 214, z: -300 }, look: { x: 4, y: 78, z: 0 }, half: 90, low: 6, high: 170, wall: 138, item: { x: 40, y: 92, z: -56 }, nhim: { x: -36, z: -62 }, arrow: 58, card: { w: 84, h: 42 } };
const swapView = g => spaceView(g, camera(SWAP.cam, SWAP.look));
const word3 = { up: "lên trên", down: "xuống dưới", window: "phía cửa sổ", door: "phía cửa ra vào", mirror: "vào gương", back: "ra xa gương" };

/** Floor, window and door of one side of the mirror; k = −1 is our room, k = +1 its image. */
function roomSide(ctx, at, k, sm) {
  const q = (x, y, z) => ({ x, y, z: z * k }), W = SWAP.wall, deep = 176;
  path3(ctx, at, [q(-W, 0, 0), q(W, 0, 0), q(W, 0, deep), q(-W, 0, deep)]); ctx.fillStyle = "#e79a8c"; ctx.fill();
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { const a = W / 4, b = deep / 4, x = -W + i * a; path3(ctx, at, [q(x, 0, j * b), q(x + a, 0, j * b), q(x + a, 0, (j + 1) * b), q(x, 0, (j + 1) * b)]); ctx.fillStyle = "#f6b9a8"; ctx.fill(); }
  // window (to the right) and door (to the left)
  path3(ctx, at, [q(W, 0, 0), q(W, 230, 0), q(W, 230, deep), q(W, 0, deep)]); ctx.fillStyle = "#9c3f6c"; ctx.fill();
  path3(ctx, at, [q(-W, 0, 0), q(-W, 230, 0), q(-W, 230, deep), q(-W, 0, deep)]); ctx.fillStyle = "#7f2f5c"; ctx.fill();
  path3(ctx, at, [q(W, 70, 34), q(W, 170, 34), q(W, 170, 128), q(W, 70, 128)]); ctx.fillStyle = "#9fdcf5"; ctx.fill(); ctx.strokeStyle = CREAM; ctx.lineWidth = sm ? 2 : 5; ctx.stroke();
  for (const [a, b] of [[q(W, 70, 81), q(W, 170, 81)], [q(W, 120, 34), q(W, 120, 128)]]) { const c = at(a), d = at(b); line(ctx, CREAM, sm ? 1.2 : 3, c.x, c.y, d.x, d.y); }
  path3(ctx, at, [q(-W, 0, 40), q(-W, 172, 40), q(-W, 172, 118), q(-W, 0, 118)]); ctx.fillStyle = "#ffcf7d"; ctx.fill(); ctx.strokeStyle = "#5e2140"; ctx.lineWidth = sm ? 1.5 : 4; ctx.stroke();
  const h = at(q(-W, 84, 106)); ctx.fillStyle = "#5e2140"; oval(ctx, h.x, h.y, sm ? 1.5 : 4);
}
function arrow3(ctx, at, c, dir, L, sm) {
  const a = at({ x: c.x - (dir.x * L) / 2, y: c.y - (dir.y * L) / 2, z: c.z - (dir.z * L) / 2 }), b = at({ x: c.x + (dir.x * L) / 2, y: c.y + (dir.y * L) / 2, z: c.z + (dir.z * L) / 2 });
  const neck = at({ x: c.x + dir.x * L * 0.12, y: c.y + dir.y * L * 0.12, z: c.z + dir.z * L * 0.12 }), n = Math.atan2(b.y - a.y, b.x - a.x), px = -Math.sin(n), py = Math.cos(n);
  const shape = (e, col) => {
    const ta = 3.4 * a.k + e, tn = 3.4 * neck.k + e, hn = 9.5 * neck.k + e * 1.6, ex = Math.cos(n) * e, ey = Math.sin(n) * e;
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(a.x, a.y, ta, n + Math.PI / 2, n - Math.PI / 2); ctx.lineTo(neck.x - px * tn, neck.y - py * tn); ctx.lineTo(neck.x - px * hn - ex, neck.y - py * hn - ey); ctx.lineTo(b.x + ex * 1.6, b.y + ey * 1.6); ctx.lineTo(neck.x + px * hn - ex, neck.y + py * hn - ey); ctx.lineTo(neck.x + px * tn, neck.y + py * tn); ctx.closePath(); ctx.fill();
  };
  shape(sm ? 1.2 : 2.6, INK); shape(0, GOLD); ctx.fillStyle = CORAL; oval(ctx, a.x, a.y, 4.4 * a.k); // a red ball marks the tail
  return { a, b };
}
function card3(ctx, at, c, axes, word, film, k, sm) {
  const { w, h } = SWAP.card, P = (u, v) => at({ x: c.x + axes.right.x * u + axes.up.x * v, y: c.y + axes.right.y * u + axes.up.y * v, z: c.z + (axes.right.z * u + axes.up.z * v) * k });
  const p = [P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2)];
  let area = 0; p.forEach((q, i) => { const n = p[(i + 1) % 4]; area += q.x * n.y - n.x * q.y; });
  const faceSeen = area * k < 0; // is the written side turned to the camera?
  ctx.beginPath(); p.forEach(q => ctx.lineTo(q.x, q.y)); ctx.closePath();
  ctx.fillStyle = film ? "rgba(214,246,255,.42)" : faceSeen ? "#fffaf0" : "#ff9d86"; ctx.fill(); ctx.strokeStyle = film ? "#eafaff" : "#7a2b52"; ctx.lineWidth = sm ? 1.2 : 2.5; ctx.lineJoin = "round"; ctx.stroke();
  if (Math.abs(area) < 40) return;
  const o = P(0, 0), r = P(1, 0), u = P(0, 1);
  if (!film && !faceSeen) return;
  ctx.save(); ctx.transform(r.x - o.x, r.y - o.y, o.x - u.x, o.y - u.y, o.x, o.y);
  const size = fitSize(ctx, word, w - 10, 30, 6, 800); txt(ctx, word, 0, 1, { size, align: "center", weight: 800, color: film ? "#5d1f5e" : INK }); ctx.restore();
}
function drawSwap(ctx, s, g) {
  const sm = g.small, at = swapView(g), c = SWAP.item, H = SWAP.half;
  ctx.save(); ctx.beginPath(); ctx.rect(0, g.top, g.w, g.hh); ctx.clip();
  ctx.fillStyle = "#6d1f4e"; ctx.fillRect(0, g.top, g.w, g.hh);
  path3(ctx, at, [[-SWAP.wall, 0], [SWAP.wall, 0], [SWAP.wall, 232], [-SWAP.wall, 232]].map(([x, y]) => ({ x, y, z: 0 }))); ctx.fillStyle = "#b8476f"; ctx.fill();
  for (let x = -SWAP.wall; x < SWAP.wall - 10; x += 46) { path3(ctx, at, [[x, 0], [x + 22, 0], [x + 22, 232], [x, 232]].map(([a, y]) => ({ x: a, y, z: 0 }))); ctx.fillStyle = "#c65a80"; ctx.fill(); }
  roomSide(ctx, at, -1, sm);
  const frame = e => [[-H - e, SWAP.low - e], [H + e, SWAP.low - e], [H + e, SWAP.high + e], [-H - e, SWAP.high + e]].map(([x, y]) => ({ x, y, z: 0 }));
  path3(ctx, at, frame(7)); ctx.fillStyle = "#b8773b"; ctx.fill(); path3(ctx, at, frame(4)); ctx.fillStyle = GOLD; ctx.fill();
  const dir = s._dir ?? DIRS[s.dir], axes = s._axes ?? cardAxes(s.turn), arrow = s.part === 0;
  const post = (q, z) => { const a = q({ x: c.x, y: 0, z }), b = q({ x: c.x, y: c.y, z }); ctx.fillStyle = "#7a2b52"; oval(ctx, a.x, a.y, 11 * a.k, 5.5 * a.k); line(ctx, "#c98a3e", 3.6 * b.k, a.x, a.y, b.x, b.y); };
  // in the mirror: the same things, each point carried to the other side
  ctx.save(); path3(ctx, at, frame(0)); ctx.clip();
  ctx.fillStyle = "#8a4570"; ctx.fillRect(0, g.top, g.w, g.hh); roomSide(ctx, at, 1, sm);
  { const n = at({ x: SWAP.nhim.x, y: 0, z: -SWAP.nhim.z }); pin(ctx, n.x, n.y, n.k, q => nhimFront(q, s._clock, 1)); }
  post(at, -c.z);
  if (arrow) arrow3(ctx, at, imageOf(c), imageOf(dir), SWAP.arrow, sm); else card3(ctx, at, imageOf(c), axes, s.word, s.film, -1, sm);
  ctx.fillStyle = "rgba(200,240,255,.14)"; ctx.fillRect(0, g.top, g.w, g.hh); ctx.restore();
  { const a = at({ x: -H + 14, y: 160, z: 0 }), b = at({ x: -H + 44, y: 120, z: 0 }); line(ctx, "rgba(255,255,255,.35)", sm ? 2 : 6, a.x, a.y, b.x, b.y); }
  // in the room
  post(at, c.z);
  { const n = at({ x: SWAP.nhim.x, y: 0, z: SWAP.nhim.z }); ctx.fillStyle = "rgba(58,16,48,.3)"; oval(ctx, n.x, n.y, 30 * n.k, 10 * n.k); pin(ctx, n.x, n.y, n.k, q => nhimBack(q, 1)); }
  if (arrow) {
    const { b } = arrow3(ctx, at, c, dir, SWAP.arrow, sm);
    if (!locked(s)) {
      for (const id of ["up", "window", "door", "mirror", "back", "down"]) { const h = handle(at, id); if (id === s.dir) continue; ctx.globalAlpha = 0.9; ctx.fillStyle = "rgba(58,16,48,.55)"; oval(ctx, h.x, h.y, sm ? 6 : 11); ctx.strokeStyle = MINT; ctx.lineWidth = sm ? 1.4 : 2.4; ctx.beginPath(); ctx.arc(h.x, h.y, sm ? 6 : 11, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; const name = { up: "lên", window: "cửa sổ", mirror: "vào gương" }[id]; if (name) txt(ctx, name, h.x + (id === "up" ? 0 : sm ? 9 : 16), h.y - (id === "up" ? (sm ? 12 : 22) : 0), { size: sm ? 9 : 13, weight: 800, align: id === "up" ? "center" : "left", color: CREAM, halo: "rgba(58,16,48,.85)" }); }
      const h = handle(at, s.dir); ctx.strokeStyle = MINT; ctx.lineWidth = sm ? 2 : 3; ctx.beginPath(); ctx.arc(b.x + (h.x - b.x) * 0.1, b.y, (sm ? 10 : 18) + Math.sin((s._clock ?? 0) * 4), 0, TAU); ctx.stroke();
    }
  } else card3(ctx, at, c, axes, s.word, s.film, 1, sm);
  const lab = (p, text) => { const q = at(p); tag(ctx, g, text, q.x, q.y, { size: sm ? 9 : 13, fill: "#ffe7a6" }); };
  lab({ x: SWAP.wall, y: 182, z: -81 }, "cửa sổ"); lab({ x: -SWAP.wall, y: 184, z: -79 }, "cửa ra vào"); lab({ x: 0, y: SWAP.high + 8, z: 0 }, "gương phẳng");
  if (arrow && !locked(s)) {
    const f = turnsRound(s.dir), p = at({ x: c.x, y: 0, z: c.z }), still3 = Math.hypot(dir.x - DIRS[s.dir].x, dir.y - DIRS[s.dir].y, dir.z - DIRS[s.dir].z) < 0.2;
    if (still3) tag(ctx, g, f ? "ảnh chỉ NGƯỢC lại" : "ảnh chỉ cùng hướng", p.x + (sm ? 20 : 60), p.y + (sm ? 13 : 30), { size: sm ? 10.5 : 16, fill: f ? "#ffd0c4" : "#d2f7ea" });
  }
  if (!arrow && !locked(s)) { const p = at({ x: c.x, y: 0, z: c.z }); tag(ctx, g, sm ? "kéo lên / kéo ngang để lật" : "Kéo tấm bìa: lên trên là lật lịch, sang ngang là mở sách", p.x + (sm ? 6 : 20), p.y + (sm ? 13 : 30), { size: sm ? 9.5 : 14 }); }
  ctx.restore();
}
/** Where the tip of the arrow may be put. */
const handle = (at, id) => { const d = DIRS[id], c = SWAP.item, L = SWAP.arrow * 0.56; return at({ x: c.x + d.x * L, y: c.y + d.y * L, z: c.z + d.z * L }); };

// ---------- job 6 ----------
function drawDish(ctx, s, g) {
  const sm = g.small, { p, S, O } = g, open = !locked(s), x = s._pot ?? s.pot, C = p(DISH.R, 0);
  picture(ctx, "dish", 0, g.top, g.w, g.hh, (q, w, h) => {
    q.fillStyle = down(q, 0, h, "#6fcfe0", "#bff0e2", "#ffe9cf"); q.fillRect(0, 0, w, h);
    const hill = (y, a, f, col) => { q.fillStyle = col; q.beginPath(); q.moveTo(0, h); for (let i = 0; i <= 40; i++) q.lineTo((w * i) / 40, y + Math.sin(i * f) * a); q.lineTo(w, h); q.fill(); };
    hill(h * 0.72, h * 0.05, 0.22, "#a7e0b8"); hill(h * 0.82, h * 0.035, 0.31, "#7cc79a");
    const tent = (tx, ty, k) => { for (let i = 0; i < 6; i++) { q.fillStyle = i % 2 ? CREAM : CORAL; poly(q, tx, ty - 74 * k, tx + (-48 + i * 16) * k, ty - 34 * k, tx + (-32 + i * 16) * k, ty - 34 * k); q.fill(); q.fillRect(tx + (-42 + i * 14) * k, ty - 34 * k, 14 * k, 34 * k); } q.fillStyle = BERRY; oval(q, tx, ty - 76 * k, 4 * k); };
    tent(w * 0.13, h * 0.84, sm ? 0.62 : 1.5); tent(w * 0.33, h * 0.8, sm ? 0.42 : 0.95);
    q.fillStyle = down(q, h * 0.86, h, "#5fb287", "#3f8f6e"); q.fillRect(0, h * 0.86, w, h);
  });
  const sun = p(sm ? 150 : 138, 0), sx = clamp(sun.x, sm ? 16 : 40, g.w), sy = Math.max(g.top + (sm ? 18 : 44), sun.y);
  glow(ctx, sx, sy, sm ? 60 : 150, "rgba(255,240,150,.9)"); ctx.fillStyle = "#ffd23f"; oval(ctx, sx, sy, sm ? 13 : 32);
  // stand of the dish
  line(ctx, "#7a4a63", sm ? 5 : 11, O.x + 3 * S, O.y + 2 * S, O.x + 9 * S, g.bottom - 4 * S); line(ctx, "#7a4a63", sm ? 4 : 9, O.x - 8 * S, g.bottom - 2 * S, O.x + 9 * S, g.bottom - 5 * S, O.x + 24 * S, g.bottom - 2 * S);
  // the axis
  const a0 = p(-3, 0), a1 = p(118, 0); dashed(ctx, "rgba(58,16,48,.5)", sm ? 1 : 1.6, [6, 5], a0.x, a0.y, a1.x, a1.y);
  // light
  const list = caught(x);
  for (const r of list) {
    const from = p(122, r.h), hit = p(r.at.x, r.h); ray(ctx, from.x, from.y, hit.x, hit.y, { w: sm ? 1.3 : 2.4, color: "#ff9d1e", at: 0.35 });
    if (!open) continue;
    const L = r.hit ? r.stop : 112, e = p(r.at.x + r.go.x * L, r.at.y + r.go.y * L); ray(ctx, hit.x, hit.y, e.x, e.y, { w: sm ? 1.3 : 2.4, color: r.hit ? "#ff5a36" : "#ff9d1e", at: 0.5 });
  }
  // the dish: hollow side to the sun
  const arc = (R0, e) => { for (let i = 0; i <= 24; i++) { const h = -34 + (68 * i) / 24, q = p(DISH.R - Math.sqrt(R0 * R0 - h * h) + e, h); ctx.lineTo(q.x, q.y); } };
  ctx.beginPath(); arc(DISH.R, -1.6); ctx.strokeStyle = "#8c5a35"; ctx.lineWidth = sm ? 5 : 11; ctx.lineCap = "round"; ctx.stroke(); ctx.beginPath(); arc(DISH.R, 0); ctx.strokeStyle = "#e9fbff"; ctx.lineWidth = sm ? 2.4 : 5; ctx.stroke();
  // places
  const named = (at, name, side) => { const q = p(at, side); ctx.fillStyle = GOLD; oval(ctx, q.x, q.y, sm ? 9 : 16); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke(); txt(ctx, name, q.x, q.y + 0.5, { size: sm ? 11 : 18, align: "center", weight: 800 }); };
  ctx.fillStyle = INK; oval(ctx, C.x, C.y, sm ? 2.4 : 4.5); if (!sm || open) tag(ctx, g, "tâm mặt cầu", C.x, C.y + (sm ? 13 : 30), { size: sm ? 8.5 : 13 });
  if (!open) for (const id of GUESS) named(POT_SPOTS[id], id.toUpperCase(), 0);
  else {
    const n = list.filter(r => r.hit).length, q = p(x, 0), r = DISH.pot * S, hot = n / DISH.rays.length;
    if (n) glow(ctx, q.x, q.y, r * (2 + 3 * hot), `rgba(255,120,50,${0.25 + 0.5 * hot})`);
    line(ctx, "#5d3a2a", sm ? 1.4 : 3, q.x - r * 1.05, q.y - r * 0.4, q.x, q.y - r * 2.6, q.x + r * 1.05, q.y - r * 0.4);
    if (n >= 10) for (let i = 0; i < 9; i++) { const u = ((s._clock ?? 0) * 1.1 + i / 9) % 1, a = -Math.PI / 2 + (rnd(i, 4) - 0.5) * 1.5, L = r * 5.5 * u; ctx.fillStyle = i % 3 ? "#fffbe8" : "#ffe27a"; oval(ctx, q.x + Math.cos(a) * L, q.y - r * 0.4 + Math.sin(a) * L + r * 3.6 * u * u, r * 0.3 * (1.1 - u * 0.4)); }
    const pot = ctx.createRadialGradient(q.x - r * 0.4, q.y - r * 0.4, r * 0.1, q.x, q.y, r); pot.addColorStop(0, hot > 0.6 ? "#ffab7a" : "#8d8296"); pot.addColorStop(1, hot > 0.6 ? "#c2382a" : "#433650"); ctx.fillStyle = pot; oval(ctx, q.x, q.y, r); ctx.fillStyle = "#2c2036"; oval(ctx, q.x, q.y - r * 0.62, r * 0.74, r * 0.22);
    if (s._drag?.key !== "pot" && !s._met) { ctx.strokeStyle = "#0c8f6d"; ctx.lineWidth = sm ? 1.6 : 3; ctx.beginPath(); ctx.arc(q.x, q.y, r * 1.55 + Math.sin((s._clock ?? 0) * 4), 0, TAU); ctx.stroke(); }
    // how many of the drawn rays meet the pot
    const bw = sm ? 112 : 250, bx = g.w - bw - (sm ? 5 : 18), by = g.top + (sm ? 8 : 20), cell = (bw - (sm ? 10 : 24)) / DISH.rays.length;
    ctx.fillStyle = "rgba(255,245,228,.94)"; rr(ctx, bx, by, bw, sm ? 31 : 66, sm ? 7 : 14); ctx.fill(); ctx.strokeStyle = "rgba(58,16,48,.35)"; ctx.lineWidth = 1; ctx.stroke();
    txt(ctx, `${n} trên ${DISH.rays.length} tia trúng nồi`, bx + bw / 2, by + (sm ? 9.5 : 20), { size: sm ? 10 : 17, align: "center", weight: 800 });
    for (let i = 0; i < DISH.rays.length; i++) { ctx.fillStyle = i < n ? "#ff6b36" : "rgba(58,16,48,.16)"; rr(ctx, bx + (sm ? 5 : 12) + i * cell + 1, by + (sm ? 18 : 38), cell - 2, sm ? 8 : 16, 2); ctx.fill(); }
  }
  const d = p(0, -33); if (!sm || !open) tag(ctx, g, "gương cầu lõm", d.x - (sm ? 20 : 30), d.y + (sm ? 10 : 24), { size: sm ? 9 : 14 });
}

const HATS = ["#ff6b57", "#7a5af8", "#1f9d8b", "#ff8bb0", "#2f8fd0", "#e88a2d", "#8a2a5c", "#59b04a"];
function drawBend(ctx, s, g) {
  const sm = g.small, { X, Y, S } = g, L = BEND.lane, open = !locked(s), kind = s.post;
  picture(ctx, "bend", 0, g.top, g.w, g.hh, (q, w, h) => {
    const y = v => Y(v) - g.top;
    q.fillStyle = "#8a2a5c"; q.fillRect(0, 0, w, h);
    for (let i = -2; i * S * 1.2 < w + h; i++) { q.fillStyle = "rgba(255,255,255,.05)"; poly(q, i * S * 1.2, 0, i * S * 1.2 + S * 0.6, 0, i * S * 1.2 + S * 0.6 - h, h, i * S * 1.2 - h, h); q.fill(); }
    q.fillStyle = "#ffe3c9"; q.fillRect(X(-L), y(L), w - X(-L), 2 * L * S); q.fillRect(X(-L), y(L), 2 * L * S, h);
    q.strokeStyle = "rgba(200,120,110,.35)"; q.lineWidth = 1; for (let i = 0; i < 40; i++) { const px = X(-L) + i * S * 0.8; if (px < w) { q.beginPath(); q.moveTo(px, y(L)); q.lineTo(px, y(-L)); q.stroke(); } const py = y(L) + i * S * 0.8; if (py < h) { q.beginPath(); q.moveTo(X(-L), py); q.lineTo(X(L), py); q.stroke(); } }
    q.strokeStyle = GOLD; q.lineWidth = sm ? 2.5 : 5; q.beginPath(); q.moveTo(X(-L), h); q.lineTo(X(-L), y(L)); q.lineTo(w, y(L)); q.moveTo(X(L), h); q.lineTo(X(L), y(-L)); q.lineTo(w, y(-L)); q.stroke();
  });
  if (!sm) txt(ctx, "ngõ khuất", X(9.4), Y(L) - 16, { size: 15, color: CREAM, align: "center", weight: 700 });
  // what Nhím can see over the mirror
  const seen = open ? walkersSeen(kind) : [];
  if (open) {
    const rays = sightLines(kind, 41); ctx.save(); ctx.beginPath(); ctx.rect(X(-L), Y(L), g.w, g.h); ctx.clip();
    ctx.fillStyle = kind === "convex" ? "rgba(31,157,139,.3)" : "rgba(240,140,46,.34)"; ctx.beginPath(); rays.forEach(r => ctx.lineTo(X(r.at.x), Y(r.at.y))); [...rays].reverse().forEach(r => ctx.lineTo(X(r.end.x), Y(r.end.y))); ctx.fill();
    for (const r of [rays[0], rays[40]]) { line(ctx, "rgba(58,16,48,.45)", sm ? 1 : 1.6, X(r.at.x), Y(r.at.y), X(r.end.x), Y(r.end.y)); }
    ctx.restore();
    const w = seen.find(q => q.seen && q.i === 2) ?? seen.find(q => q.seen); // one ray of light, from a walker to the eye
    if (w) { const p = BEND.walkers[w.i], r = sightLines(kind, 241).reduce((a, q) => (Math.abs(q.u - w.u) < Math.abs(a.u - w.u) ? q : a)); ray(ctx, X(p.x), Y(p.y), X(r.at.x), Y(r.at.y), { w: sm ? 1.6 : 2.6, color: "#ff8a1e" }); ray(ctx, X(r.at.x), Y(r.at.y), X(BEND.eye.x), Y(BEND.eye.y), { w: sm ? 1.6 : 2.6, color: "#ff8a1e" }); }
  }
  BEND.walkers.forEach((p, i) => {
    const on = seen.some(q => q.i === i && q.seen);
    if (on) { ctx.strokeStyle = "#0c8f6d"; ctx.lineWidth = sm ? 1.6 : 3; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), S * 0.46, 0, TAU); ctx.stroke(); }
    fromAbove(ctx, "duck", X(p.x), Y(p.y), S * 0.3, i % 2 ? Math.PI : 0.3, HATS[i]);
  });
  // the post with its mirror
  const mid = BEND.mirror, all = sightLines(kind, 13), n = { x: Math.SQRT1_2, y: -Math.SQRT1_2 };
  const swell = r => (kind === "convex" ? (1 - r.u * r.u) * 0.16 : 0); // drawn rounder than it is, to be recognised
  ctx.lineCap = "round"; ctx.beginPath(); all.forEach(r => ctx.lineTo(X(r.at.x + n.x * (swell(r) - 0.09)), Y(r.at.y + n.y * (swell(r) - 0.09)))); ctx.strokeStyle = "#8c5a35"; ctx.lineWidth = sm ? 5 : 11; ctx.stroke(); ctx.beginPath(); all.forEach(r => ctx.lineTo(X(r.at.x + n.x * swell(r)), Y(r.at.y + n.y * swell(r)))); ctx.strokeStyle = "#2f8fb0"; ctx.lineWidth = sm ? 2.4 : 5; ctx.stroke();
  if (open && !s._met) { ctx.strokeStyle = MINT; ctx.lineWidth = sm ? 1.6 : 3; ctx.beginPath(); ctx.arc(X(mid.x), Y(mid.y), S * 0.85 + Math.sin((s._clock ?? 0) * 4), 0, TAU); ctx.stroke(); }
  // Nhím's little car
  { const x = X(BEND.eye.x), y = Y(BEND.eye.y); ctx.fillStyle = "rgba(20,4,18,.3)"; rr(ctx, x - S * 0.62, y - S * 0.5, S * 1.24, S * 1.6, S * 0.4); ctx.fill(); ctx.fillStyle = "#1f9d8b"; rr(ctx, x - S * 0.62, y - S * 0.6, S * 1.24, S * 1.6, S * 0.4); ctx.fill(); ctx.fillStyle = "#12695d"; rr(ctx, x - S * 0.42, y - S * 0.2, S * 0.84, S * 0.95, S * 0.25); ctx.fill(); fromAbove(ctx, "nhim", x, y + S * 0.28, S * 0.36, -Math.PI / 2 - 0.12); }
  tag(ctx, g, "Nhím", X(BEND.eye.x) + (sm ? 24 : 58), Y(BEND.eye.y) + S * 0.6, { size: sm ? 9 : 13 });
  // the two mirrors to choose from, each with what it shows
  for (const id of ["plane", "convex"]) {
    const c = g.cards[id], on = kind === id, tried = open && (on || (s._met && id === "plane") || s._sawConvex), d = s._drag?.kind === "post" && s._drag.id === id && s._drag.moved ? s._drag : null;
    ctx.fillStyle = on && open ? "rgba(255,245,228,.97)" : "rgba(255,245,228,.8)"; rr(ctx, c.x, c.y, c.w, c.h, sm ? 7 : 14); ctx.fill(); ctx.strokeStyle = on && open ? MINT : "rgba(58,16,48,.4)"; ctx.lineWidth = on && open ? (sm ? 2.5 : 4) : 1; ctx.stroke();
    txt(ctx, MIRRORS[id], c.x + c.w / 2, c.y + (sm ? 9 : 20), { size: fitSize(ctx, MIRRORS[id], c.w - 8, sm ? 11 : 17, 8, 800), align: "center", weight: 800 });
    const v = { x: c.x + (sm ? 6 : 14), y: c.y + (sm ? 18 : 38), w: c.w - (sm ? 12 : 28), h: c.h - (sm ? 33 : 74) };
    drawMirrorView(ctx, v, id, tried ? walkersSeen(id) : null, sm);
    const note = tried ? `thấy ${walkersSeen(id).filter(q => q.seen).length} trên ${BEND.walkers.length} bạn` : open ? "kéo lên cột gương" : "";
    if (note) txt(ctx, note, c.x + c.w / 2, c.y + c.h - (sm ? 7.5 : 17), { size: fitSize(ctx, note, c.w - 8, sm ? 10 : 15, 8, 700), align: "center", weight: 700, color: BERRY });
    if (d) { ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(Math.PI / 4); ctx.lineCap = "round"; const h = (BEND.width / 2) * S; for (const [col, w] of [["#8c5a35", sm ? 7 : 13], ["#e9fbff", sm ? 3 : 6]]) line(ctx, col, w, -h, id === "convex" ? h * 0.25 : 0, 0, id === "convex" ? -h * 0.25 : 0, h, id === "convex" ? h * 0.25 : 0); ctx.restore(); }
  }
}
/** The view in the mirror, from the true directions of the rays: how far across, and how much of the width each walker fills. */
function drawMirrorView(ctx, v, id, seen, sm) {
  const cx = v.x + v.w / 2, cy = v.y + v.h / 2, ry = v.h / 2, rx = Math.min(v.w / 2, ry * 1.5), shape = () => { ctx.beginPath(); if (id === "convex") ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, TAU); else ctx.roundRect(cx - rx, cy - ry, Math.max(1, rx * 2), Math.max(1, ry * 2), 4); };
  ctx.save(); shape(); ctx.fillStyle = "#bfeaf7"; ctx.fill(); ctx.clip();
  if (seen) {
    ctx.fillStyle = "#c65a80"; ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 0.85); ctx.fillStyle = "#ffe3c9"; ctx.fillRect(cx - rx, cy - ry * 0.15, rx * 2, ry * 2);
    for (const q of seen.filter(w => w.seen).sort((a, b) => a.size - b.size)) { const k = (q.size * rx * 2) / 34; pin(ctx, cx + q.u * rx, cy - ry * 0.15 + Math.min(ry * 1.1, 17 * k), k * 0.9, c => duckFront(c, HATS[q.i])); }
  } else txt(ctx, "?", cx, cy, { size: sm ? 18 : 46, align: "center", weight: 800, color: "#2f8fb0" });
  ctx.restore(); shape(); ctx.strokeStyle = "#8c5a35"; ctx.lineWidth = sm ? 2.5 : 6; ctx.stroke();
}

// ---------- the free bench ----------
const RAYS = ["#d6336c", "#1f8a5b", "#6741d9"];
const cm = (v, digits = 1) => (Number.isFinite(v) ? `${fmt(v, digits)} cm` : "không có");
const kText = s => (Number.isFinite(magnification(s)) ? fmt(magnification(s), 2) : "không có");
function drawFree(ctx, s, g) {
  const sm = g.small, { X, Y, sx, sy, ox, oy, box } = g, f = focalLength(s), d = s.distance, h = s.height, di = imageDistance(s), hi = imageHeight(s), finite = Number.isFinite(di), round = s.mirrorType !== "plane";
  ctx.fillStyle = down(ctx, g.top, g.bottom, "#5c1a47", "#3a1030"); ctx.fillRect(0, g.top, g.w, g.hh);
  ctx.save(); rr(ctx, box.x, box.y, box.w, box.h, sm ? 6 : 14); ctx.fillStyle = "#fff8ec"; ctx.fill(); ctx.clip();
  ctx.fillStyle = "rgba(140,240,207,.2)"; ctx.fillRect(ox, box.y, g.w, box.h);
  ctx.strokeStyle = "rgba(138,42,92,.13)"; ctx.lineWidth = 1; ctx.beginPath(); for (let x = -60; x <= 60; x += 5) { ctx.moveTo(X(x), box.y); ctx.lineTo(X(x), box.y + box.h); } for (let y = -15; y <= 15; y += 5) { ctx.moveTo(box.x, Y(y)); ctx.lineTo(box.x + box.w, Y(y)); } ctx.stroke();
  line(ctx, "#7a5a70", sm ? 1 : 1.6, box.x, oy, box.x + box.w, oy);
  for (let x = -60; x <= 60; x += 10) if (x) { line(ctx, "#7a5a70", 1, X(x), oy - 3, X(x), oy + 3); if (!sm && Math.abs(x) % 20 === 0) txt(ctx, String(Math.abs(x)), X(x), oy + 40, { size: 11, color: "#9a7a90", align: "center" }); }
  txt(ctx, "trước gương", box.x + 8, box.y + box.h - (sm ? 9 : 16), { size: sm ? 9.5 : 13, color: "#9a7a90" }); txt(ctx, "sau gương", box.x + box.w - 8, box.y + box.h - (sm ? 9 : 16), { size: sm ? 9.5 : 13, color: "#0c7a5e", align: "right" });
  // the mirror; its edges bend towards the centre of the sphere
  const half = Math.min(oy - box.y, box.y + box.h - oy) - (sm ? 8 : 16), bow = !round ? 0 : ((f > 0 ? -1 : 1) * half * half) / (4 * Math.abs(f) * sx) * 0.35, mx = u => ox + bow * u * u;
  ctx.strokeStyle = "#a98a9c"; ctx.lineWidth = 1.2; ctx.beginPath(); for (let u = -0.96; u < 1; u += sm ? 0.12 : 0.07) { ctx.moveTo(mx(u), oy + u * half); ctx.lineTo(mx(u) + (sm ? 5 : 9), oy + u * half - (sm ? 5 : 8)); } ctx.stroke();
  ctx.strokeStyle = "#2f8fb0"; ctx.lineWidth = sm ? 2.6 : 4.5; ctx.beginPath(); for (let u = -1; u <= 1.001; u += 0.1) ctx.lineTo(mx(u), oy + u * half); ctx.stroke();
  // three rays from the tip B
  const tip = { x: X(-d), y: Y(h) }, reach = -g.span.left;
  principalRays(s).forEach((r, i) => {
    const hit = { x: ox, y: Y(r.y) }, col = RAYS[i], w = sm ? 1.5 : 2.4;
    ray2(ctx, tip.x, tip.y, hit.x, hit.y, col, w, 0.5); ray2(ctx, hit.x, hit.y, X(reach), Y(r.y + r.slope * reach), col, w, 0.28);
    if (finite && di < 0) dashed(ctx, col, w * 0.8, [5, 4], hit.x, hit.y, X(-di), Y(hi));
    if (i === 0 && f < 0) dashed(ctx, col, w * 0.6, [2, 5], hit.x, hit.y, X(-f), oy); // where the reflected ray seems to come from
    if (i === 2 && f < 0) dashed(ctx, col, w * 0.6, [2, 5], hit.x, hit.y, X(-f), oy);
    if (i === 2 && round && f > 0 && d < f) dashed(ctx, col, w * 0.6, [2, 5], X(-f), oy, tip.x, tip.y);
  });
  if (round) for (const [x, name] of [[-f, "F"], [-2 * f, "C"]]) { ctx.fillStyle = INK; oval(ctx, X(x), oy, sm ? 2.6 : 4.5); txt(ctx, name, X(x), oy + (sm ? 11 : 20), { size: sm ? 11 : 16, align: "center", weight: 800, halo: "#fff8ec" }); }
  txt(ctx, "O", ox + (f > 0 ? 1 : -1) * (sm ? 8 : 14), oy + (sm ? 11 : 20), { size: sm ? 11 : 16, align: "center", weight: 800, halo: "#fff8ec" });
  // object and image: the same candle, stretched exactly as the formula says
  const body = (x, hh, alpha, virtual) => {
    const top = Y(hh), w = clamp(Math.abs(hh) * sx * 0.12, 1.5, 60), sg = Math.sign(oy - top) || 1, H = Math.abs(oy - top), fl = H * 0.26;
    ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = "#ff9d86"; ctx.strokeStyle = virtual ? "#0c8f6d" : INK; ctx.lineWidth = sm ? 1 : 1.8; if (virtual) ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.rect(x - w, Math.min(oy, oy - sg * (H - fl)), w * 2, H - fl); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffb52e"; ctx.beginPath(); ctx.moveTo(x, top); ctx.quadraticCurveTo(x + w * 1.1, oy - sg * (H - fl * 0.75), x, oy - sg * (H - fl)); ctx.quadraticCurveTo(x - w * 1.1, oy - sg * (H - fl * 0.75), x, top); ctx.fill(); ctx.stroke(); ctx.restore();
  };
  if (finite) body(X(-di), hi, di < 0 ? 0.6 : 0.85, di < 0);
  body(X(-d), h, 1, false);
  ctx.restore(); ctx.strokeStyle = GOLD; ctx.lineWidth = sm ? 1.5 : 3; rr(ctx, box.x, box.y, box.w, box.h, sm ? 6 : 14); ctx.stroke();
  const k0 = s._drag?.key === "distance" || s._hover === "tip"; ctx.strokeStyle = k0 ? CORAL : "#0c8f6d"; ctx.lineWidth = sm ? 1.6 : 2.6; ctx.beginPath(); ctx.arc(tip.x, tip.y, (sm ? 8 : 13) + Math.sin((s._clock ?? 0) * 4) * 0.8, 0, TAU); ctx.stroke();
  if (round) { const q = X(-f); ctx.strokeStyle = s._hover === "focal" || s._drag?.key === "focal" ? CORAL : "#0c8f6d"; ctx.beginPath(); ctx.arc(q, oy, sm ? 7 : 11, 0, TAU); ctx.stroke(); }
  // names keep to the free side of the tips
  const nm = { size: sm ? 10 : 15 }, sideways = ix0 => ix0 < box.x + 6 || ix0 > box.x + box.w - 6, inBox = (x, y, text, o) => { const w = width(ctx, text, nm.size, 700) / 2 + 8; tag(ctx, g, text, clamp(x, box.x + w, box.x + box.w - w), clamp(y, box.y + (sm ? 9 : 16), box.y + box.h - (sm ? 22 : 38)), { ...nm, ...o }); };
  const ix = X(-di), iy = Y(hi), out = finite && (ix < box.x + 6 || ix > box.x + box.w - 6 || iy < box.y - 2 || iy > box.y + box.h + 2);
  const oldTop = tip.y - (sm ? 17 : 28); inBox(tip.x, oldTop, "vật AB");
  if (finite) {
    const text = `ảnh ${di < 0 ? "ảo" : "thật"} A′B′${out ? ` ở ${cm(Math.abs(di))}, ${sideways(ix) ? "ngoài hình" : "cao hơn khung"}` : ""}`;
    let x = ix, y = hi < 0 ? iy + (sm ? 13 : 22) : iy - (sm ? 13 : 22);
    if (hi > 0 && Math.abs(x - tip.x) < (sm ? 62 : 110) && Math.abs(y - oldTop) < (sm ? 16 : 24)) x = Math.max(x, tip.x) + (sm ? 40 : 70); // never on top of the object's name
    inBox(x, y, text, { fill: di < 0 ? MINT : "#ffd9a0" });
  } else inBox(box.x + box.w * 0.5, box.y + 18, "Vật ở F: tia phản xạ song song, không có ảnh", { fill: "#ffd0c4" });
}
const ray2 = (ctx, x1, y1, x2, y2, col, w, at) => { line(ctx, col, w, x1, y1, x2, y2); const L = Math.hypot(x2 - x1, y2 - y1); if (L < 14) return; const a = Math.atan2(y2 - y1, x2 - x1), x = x1 + (x2 - x1) * at, y = y1 + (y2 - y1) * at, q = 3 + w * 2; ctx.fillStyle = col; poly(ctx, x + Math.cos(a) * q, y + Math.sin(a) * q, x + Math.cos(a + 2.5) * q, y + Math.sin(a + 2.5) * q, x + Math.cos(a - 2.5) * q, y + Math.sin(a - 2.5) * q); ctx.fill(); };

// ---------- the sign board on top, the note at the bottom ----------
const TODO = {
  beam0: "Bấm “Bật đèn” để xem tia phản xạ đi tới sao nào.",
  beam1: "Kéo một tay cầm để quay gương, rọi trúng ngôi sao vàng. So hai số: gương quay bao nhiêu, tia phản xạ quay bao nhiêu?",
  beam2: "Kéo tờ giấy trắng đặt lên giá, thay chỗ cho gương.",
  ghost0: "Kéo nến 2 (chưa thắp) ra sau kính, tới khi nó trùng với ảnh của nến 1. Kéo Nhím trên hình tròn để dịch đầu, nhìn từ nhiều phía.",
  ghost1: "Chọn một trong ba cây nến, đặt vào chỗ của ảnh sao cho khớp cả chân lẫn bấc.",
  ghost2: "Kéo tờ giấy tới đúng chỗ của ảnh. Rồi kéo Nhím vòng sang bên để nhìn thẳng vào giấy, không qua kính.",
  seek0: "Kéo con mắt vàng dọc theo gương, tới khi ánh sáng từ Vịt vào được mắt Nhím.",
  seek1: "Kéo con mắt của Thỏ dọc theo gương, tới khi ánh sáng từ Vịt vào được mắt Thỏ. Xem hai đường nét đứt gặp nhau ở đâu.",
  tall0: "Kéo Nhím lại gần rồi lùi thật xa. Vạch vàng cho biết phần người thấy được trong gương.",
  tall1: "Kéo mép trên, mép dưới để cắt gương; kéo giữa gương để treo cao hay thấp. Cắt ngắn hết mức mà vẫn thấy cả người.",
  swap0: "Kéo đầu mũi tên tới các vòng tròn, thử đủ ba hướng: lên trên, sang cửa sổ, vào gương.",
  swap1: "Kéo tấm bìa lên trên để lật kiểu lật lịch. Rồi thử kéo ngang, kiểu mở sách.",
  curved0: "Kéo nồi ngô dọc theo đường nét đứt, tới chỗ nhiều tia phản xạ gặp nhau nhất.",
  curved1: "Kéo gương cầu lồi lên cột ở khúc cua, rồi so vùng nhìn thấy (tô màu) với gương phẳng.",
  free0: "",
};
const lower = t => t[0].toLowerCase() + t.slice(1);
const guessText = s => partOf(s).options[GUESS.indexOf(s.guess)] ?? "";

function drawTicket(ctx, s, g, b, shift = 0) {
  const sm = g.small, hot = s._hover === b.id && !b.off, n = Math.min(b.h * 0.17, 6), x = b.x + shift, { y, w, h } = b;
  const shape = (dy, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x + 4, y + dy); ctx.lineTo(x + w - 4, y + dy); ctx.lineTo(x + w, y + dy + 4); ctx.lineTo(x + w, y + dy + h / 2 - n); ctx.arc(x + w, y + dy + h / 2, n, -Math.PI / 2, Math.PI / 2, true); ctx.lineTo(x + w, y + dy + h - 4); ctx.lineTo(x + w - 4, y + dy + h); ctx.lineTo(x + 4, y + dy + h); ctx.lineTo(x, y + dy + h - 4); ctx.lineTo(x, y + dy + h / 2 + n); ctx.arc(x, y + dy + h / 2, n, Math.PI / 2, -Math.PI / 2, true); ctx.lineTo(x, y + dy + 4); ctx.closePath(); ctx.fill(); };
  ctx.save(); if (b.off) ctx.globalAlpha = 0.55;
  shape(sm ? 1.5 : 3, "rgba(58,16,48,.35)"); shape(0, b.on ? MINT : hot ? "#ffe9a8" : b.id === "next" || b.id === "lamp" ? "#ff8d73" : GOLD);
  block(ctx, b.text, x + n + 3, y + 1, w - n * 2 - 6, h - 2, { size: sm ? 11 : 16, min: 7.5, lead: 1.12, weight: 800, align: "center", middle: true });
  ctx.restore();
}
function drawHeader(ctx, s, g, list) {
  const sm = g.small, h = g.head, x = g.pad, w = g.w - g.pad * 2, y = sm ? 3 : 8, bh = h - (sm ? 9 : 22);
  picture(ctx, "awning", 0, 0, g.w, h + (sm ? 5 : 10), (q, pw) => {
    const step = sm ? 18 : 40, n = Math.ceil(pw / step);
    for (let i = 0; i < n; i++) { q.fillStyle = i % 2 ? "#fff0dd" : "#ff7d68"; q.fillRect(i * step, 0, step + 0.5, h - (sm ? 5 : 10)); q.beginPath(); q.arc(i * step + step / 2, h - (sm ? 5 : 10), step / 2, 0, Math.PI); q.fill(); }
    q.fillStyle = "rgba(58,16,48,.4)"; rr(q, x + 1, y + (sm ? 2 : 4), w, bh, sm ? 8 : 16); q.fill();
    q.fillStyle = "#8a2a5c"; rr(q, x, y, w, bh, sm ? 8 : 16); q.fill(); q.fillStyle = CREAM; rr(q, x + (sm ? 1.5 : 3), y + (sm ? 1.5 : 3), w - (sm ? 3 : 6), bh - (sm ? 3 : 6), sm ? 7 : 13); q.fill();
  });
  const j = JOBS[s.job], parts = j.parts.length, tabs = list.filter(b => b.job);
  const title = `${j.n ? `${j.n}. ` : ""}${j.title}${parts > 1 ? ` (${s.part + 1}/${parts})` : ""}`, tx = x + (sm ? 7 : 16);
  const extra = j.extra ? "Mở rộng" : "Lớp 7", ew = width(ctx, extra, sm ? 8.5 : 12.5, 800) + (sm ? 8 : 14), room = tabs[0].x - tabs[0].r - tx - ew - (sm ? 9 : 24), ts = fitSize(ctx, title, room, sm ? 13 : 21, 7, 800);
  txt(ctx, title, tx, sm ? 15.5 : 29, { size: ts, color: BERRY, weight: 800 });
  const ex = tx + width(ctx, title, ts, 800) + (sm ? 5 : 12); ctx.fillStyle = j.extra ? "#e3d6fb" : "#d2f7ea"; rr(ctx, ex, (sm ? 15 : 29) - (sm ? 6.5 : 10), ew, sm ? 13 : 20, 5); ctx.fill(); txt(ctx, extra, ex + ew / 2, sm ? 15.5 : 29.5, { size: sm ? 8.5 : 12.5, align: "center", weight: 800 });
  for (const b of tabs) {
    const on = b.job === s.job, won = b.n > 0 && jobDone(s, b.job);
    ctx.fillStyle = on ? CORAL : won ? "#1f9d8b" : s._hover === b.id ? "#b8476f" : "#8a2a5c"; oval(ctx, b.x, b.y, b.r); if (on) { ctx.strokeStyle = INK; ctx.lineWidth = sm ? 1.4 : 2; ctx.stroke(); }
    if (b.n) txt(ctx, String(b.n), b.x, b.y + 0.5, { size: sm ? 11 : 16, color: on ? INK : CREAM, align: "center", weight: 800 }); else { star(ctx, b.x, b.y, b.r * 0.68); ctx.fillStyle = on ? INK : CREAM; ctx.fill(); }
    if (won) { const q = b.r * 0.42, cx = b.x + b.r * 0.72, cy = b.y - b.r * 0.72; ctx.fillStyle = "#d2f7ea"; oval(ctx, cx, cy, q); line(ctx, "#0c7a5e", sm ? 1.2 : 2, cx - q * 0.5, cy, cx - q * 0.1, cy + q * 0.45, cx + q * 0.55, cy - q * 0.45); }
  }
  const y0 = sm ? 26 : 48, tw = w - (sm ? 12 : 32), size = sm ? 11.5 : 17;
  if (s.job === "free") return freeBoard(ctx, s, g, tx, y0, tw, bh + y - y0 - (sm ? 3 : 8));
  const pills = list.filter(b => b.guess);
  if (pills.length) {
    block(ctx, partOf(s).ask, tx, y0, tw, pills[0].y - y0 - (sm ? 2 : 1), { size, min: 9, middle: true });
    const nud = s._nudge > 0 ? Math.sin(s._nudge * 26) * 5 * s._nudge : 0; for (const b of pills) drawTicket(ctx, s, g, b, nud);
    return;
  }
  const text = s._msg || TODO[`${s.job}${s.part}`], good = s._msg && s._tone === "good", low = sm ? 70 : 90;
  block(ctx, text, tx, y0, tw, low - y0, { size, min: sm ? 8.5 : 12, color: good ? "#0c6b52" : INK, middle: true });
  const right = s._verdict === "right", chip = s._verdict ? `${right ? "Em đoán đúng" : "Chưa đúng"}: ${lower(guessText(s))}` : `Em đoán: ${lower(guessText(s))}`;
  const stop = Math.min(...list.filter(b => b.id === "next" || b.id === "again").map(b => b.x), x + w - (sm ? 4 : 12)), cw = stop - tx - (sm ? 5 : 14), cy = sm ? 84 : 109, ch = sm ? 20 : 30;
  if (cw > 40) {
    const want = Math.min(cw, width(ctx, chip, sm ? 10.5 : 15, 700) + (sm ? 26 : 44));
    ctx.fillStyle = !s._verdict ? "#f6e3d2" : right ? "#c9f5e4" : "#ffd9d0"; rr(ctx, tx - 2, cy - ch / 2, want, ch, ch / 2); ctx.fill();
    const mx = tx + (sm ? 9 : 15), q = sm ? 4 : 6.5; // tick, cross or question mark
    if (!s._verdict) txt(ctx, "?", mx, cy + 0.5, { size: sm ? 11 : 17, weight: 800, align: "center", color: BERRY }); else if (right) line(ctx, "#0c7a5e", sm ? 1.8 : 3, mx - q * 0.8, cy, mx - q * 0.2, cy + q * 0.6, mx + q * 0.9, cy - q * 0.6); else { line(ctx, "#b3261e", sm ? 1.8 : 3, mx - q * 0.6, cy - q * 0.6, mx + q * 0.6, cy + q * 0.6); line(ctx, "#b3261e", sm ? 1.8 : 3, mx - q * 0.6, cy + q * 0.6, mx + q * 0.6, cy - q * 0.6); }
    block(ctx, chip, tx + (sm ? 17 : 29), cy - ch / 2 + 1, want - (sm ? 22 : 38), ch - 2, { size: sm ? 10.5 : 15, min: 7, lead: 1.08, weight: 700, middle: true });
  }
  for (const b of list) if (b.id === "next" || b.id === "again") drawTicket(ctx, s, g, b);
}
function freeBoard(ctx, s, g, x, y, w, h) {
  const sm = g.small, half = sm ? h * 0.52 : h * 0.55;
  block(ctx, s._drag ? describeText(s).split(". ")[0] + "." : describeText(s), x, y, w, half, { size: sm ? 11.5 : 18, min: 8.5, weight: 700, middle: true, color: BERRY });
  const items = [["d", cm(s.distance)], ["d′", cm(imageDistance(s))], ["f", s.mirrorType === "plane" ? "–" : cm(focalLength(s))], ["k", kText(s)]], cw = w / items.length;
  items.forEach(([k, v], i) => { ctx.fillStyle = "#f6e3d2"; rr(ctx, x + i * cw, y + half + 2, cw - (sm ? 4 : 10), h - half - 4, sm ? 6 : 12); ctx.fill(); const t = `${k} = ${v}`; txt(ctx, t, x + i * cw + (cw - (sm ? 4 : 10)) / 2, y + half + (h - half) / 2, { size: fitSize(ctx, t, cw - (sm ? 10 : 24), sm ? 11 : 17, 6.5, 800), align: "center", weight: 800 }); });
}
function footnote(s, sm) {
  switch (s.job) {
    case "beam": return s.part === 2 ? (sm ? "Kính lúp phóng rất to; hình chỉ có tính minh hoạ." : "Các tia vẽ cách xa nhau cho dễ thấy; kính lúp phóng rất to, chỗ gồ ghề chỉ có tính minh hoạ.") : sm ? "Góc vẽ đúng số đo. Đừng rọi đèn laser vào mắt!" : "Các góc được vẽ đúng số đo. Không bao giờ rọi đèn laser hay hắt nắng vào mắt người khác.";
    case "ghost": return sm ? "Mỗi ô 5 cm. Kính trong phản xạ yếu nên ảnh mờ; bỏ qua bề dày kính." : "Mỗi ô vuông 5 cm. Kính trong chỉ phản xạ một phần nhỏ ánh sáng nên phải làm trong phòng tối; ở đây bỏ qua bề dày của kính. Cẩn thận với lửa.";
    case "seek": return sm ? "Nhìn từ trên xuống, mỗi ô 0,5 m. Nét đứt: không có ánh sáng thật." : "Nhìn từ trên xuống, mỗi ô 0,5 m. Nét liền là đường đi thật của ánh sáng; nét đứt sau gương là đường kéo dài, ở đó không có ánh sáng.";
    case "tall": return sm ? "Đúng tỉ lệ. Coi thân người là một đường thẳng đứng." : "Vẽ đúng tỉ lệ, số trên tường tính bằng cm. Coi thân người như một đường thẳng đứng song song với gương. Nét đứt: không có ánh sáng thật.";
    case "swap": return sm ? "Hình phối cảnh, tính theo đúng phép đối xứng qua gương." : "Căn phòng vẽ theo phối cảnh; mọi thứ trong gương được tính bằng phép đối xứng qua mặt gương.";
    case "curved": return s.part ? (sm ? "Nhìn từ trên xuống. Vùng tô màu: chỗ thấy qua gương. Gương lồi vẽ cong hơn thật." : "Nhìn từ trên xuống. Vùng tô màu là phần ngõ Nhím thấy qua gương, tính theo định luật phản xạ ở từng điểm của gương. Gương cầu lồi vẽ cong hơn thật.") : sm ? "Không nhìn vào Mặt Trời, không hắt nắng vào mắt ai!" : "Không nhìn thẳng vào Mặt Trời, không hắt nắng vào mắt ai; chỗ tia chụm lại rất nóng. Chỉ vẽ 12 tia trong vô số tia nắng.";
    default: return sm ? "Vạch 10 cm. Gần đúng cho tia gần trục; tia đổi hướng ở mặt phẳng qua O." : "Mỗi vạch 10 cm, chiều cao vẽ phóng to. Công thức gương cầu f = R/2, 1/f = 1/d + 1/d′ gần đúng cho các tia gần trục chính; tia vẽ đổi hướng ở mặt phẳng qua đỉnh O.";
  }
}
function drawParty(ctx, s, g) {
  const p = s._party;
  if (!p || p.t > 2.4) return;
  for (let i = 0; i < 44; i++) {
    const a = -Math.PI * (0.1 + 0.8 * rnd(i, 1)), v = (g.small ? 130 : 290) * (0.5 + rnd(i, 2)), x = g.w * 0.45 + Math.cos(a) * v * p.t, y = g.top + g.hh * 0.45 + Math.sin(a) * v * p.t + 260 * p.t * p.t * (g.small ? 0.5 : 1);
    if (y < g.top + 6 || y > g.bottom) continue;
    ctx.save(); ctx.globalAlpha = clamp(2.4 - p.t, 0, 1); ctx.translate(x, y); ctx.rotate(p.t * 5 + i); ctx.fillStyle = [CORAL, GOLD, MINT, "#8fd0ff", "#fff"][i % 5]; if (i % 3) ctx.fillRect(-3, -2, g.small ? 5 : 9, g.small ? 3 : 5); else { star(ctx, 0, 0, g.small ? 4 : 8); ctx.fill(); } ctx.restore();
  }
}
const SCENES = { beam: drawBeam, ghost: drawGhost, seek: drawSeek, tall: drawTall, swap: drawSwap, curved: (c, s, g) => (s.part ? drawBend(c, s, g) : drawDish(c, s, g)), free: drawFree };

// ---------- what the learner does ----------
function wake(s) {
  if (s._ready) return;
  s._ready = true; s._clock = 0; s._told = {}; s._tries = freshTries(s); s._glow = 1;
  calm(s);
}
/** Everything that glides starts from where it really is. */
function calm(s) {
  s._tilt = s.tilt; s._eye = s.eye; s._cx = s.c2x; s._cz = s.c2z; s._d1 = s.d1; s._m1 = s.m1; s._m2 = s.m2; s._stand = s.stand; s._top = s.top; s._bottom = s.bottom; s._pot = s.pot; s._rest = resting(s);
  s._dir = { ...DIRS[s.dir] }; s._way = s.turn === "front" ? "calendar" : s.turn; s._deg = s.turn === "front" ? 0 : 180; s._axes = cardAxes(s._way, s._deg);
}
function pickJob(s, id, part = 0) {
  wake(s); startJob(s, id, part); calm(s);
  s._tries = freshTries(s); s._msg = ""; s._verdict = ""; s._answered = s._passed = s._met = s._wait = s._sawConvex = false; s._glow = 1; s._party = s._drag = null;
}
function guessed(s, api, letter) {
  wake(s);
  if (s._answered || !GUESS.includes(letter)) return;
  choose(s, letter); s._rest = resting(s);
  s._tries = freshTries(s); s._msg = ""; s._met = false; note(s, s._tries);
  if ((s.job === "seek" && s.part === 0) || (s.job === "curved" && s.part === 0)) judge(s, api); // the guess is a place: it is tried out at once
}
/** Something is being changed: what was said about the old state no longer counts. */
function moved(s) { wake(s); s._msg = ""; s._met = false; }

const RESTS = ["c2x", "c2z", "m1", "m2", "top", "bottom"], resting = s => Object.fromEntries(RESTS.map(k => [k, s[k]]));
/** The magnet pulls things in, but never back: one step with the arrow keys away from the right place must stay possible. */
function letGo(s, key) {
  const raw = resting(s); settle(s, key);
  const off = v => RESTS.reduce((sum, k) => sum + Math.abs(v[k] - s[k]), 0); // how far from the place the magnet chose
  if (off(raw) >= off(s._rest) && off(raw) > 0) Object.assign(s, raw);
  s._rest = resting(s);
}
/** The learner let go of `key`: let it settle, tell the host, judge. */
function commit(s, api, key) {
  wake(s); letGo(s, key); note(s, s._tries); api.sync();
  if (key === "tilt") api.emit("mirror-turned", { tilt: s.tilt, reflected: beam(s.tilt).out, star: starOf(s) }, "action");
  if (key === "surface") api.emit("surface-changed", { paper: s.surface === "paper" ? 1 : 0 }, "action");
  if (["c2x", "c2z", "c2h", "d1"].includes(key)) api.emit("image-searched", { behind: s.c2z, sideways: s.c2x - FLAME.x, object: s.d1, height: s.part === 2 ? PAPER.h : s.c2h, match: s.c2x === FLAME.x && s.c2z === s.d1 ? 1 : 0 }, "result");
  if (key === "eye") api.emit("looked-from", { angle: s.eye }, "action");
  if (key === "m1" || key === "m2") { const r = bounce(duckOf(s), s[key], LOOKERS[key === "m1" ? "nhim" : "tho"]); api.emit("glance-tested", { looker: key === "m1" ? 1 : 2, place: s[key], miss: Number(r.miss.toFixed(3)), hit: r.hit ? 1 : 0 }, "result"); }
  if (["top", "bottom", "friend", "stand"].includes(key)) { const v = sight(friendOf(s), s.bottom, s.top); api.emit("mirror-checked", { size: s.top - s.bottom, bottom: s.bottom, distance: s.stand, from: v.from, to: v.to, whole: v.whole ? 1 : 0 }, "result"); }
  if (key === "dir") api.emit("arrow-pointed", { towardsMirror: DIRS[s.dir].axis === "z" ? 1 : 0, flipped: turnsRound(s.dir) ? 1 : 0 }, "action");
  if (key === "turn" || key === "film") api.emit("card-turned", { way: ["front", "book", "calendar"].indexOf(s.turn), film: s.film ? 1 : 0 }, "action");
  if (key === "pot") api.emit("pot-hung", { distance: s.pot, rays: caughtCount(s.pot) }, "result");
  if (key === "post") { if (s.post === "convex") s._sawConvex = true; api.emit("bend-seen", { convex: s.post === "convex" ? 1 : 0, seen: walkersSeen(s.post).filter(w => w.seen).length }, "result"); }
  if (["mirrorType", "focal", "distance", "height"].includes(key)) { const di = imageDistance(s); if (Number.isFinite(di)) api.emit("image-formed", { imageDistance: di, magnification: magnification(s), real: di > 0 ? 1 : 0 }, "result"); return; }
  judge(s, api);
}
function judge(s, api) {
  const r = outcome(s, s._tries), key = `${s.job}${s.part}`;
  s._msg = r.text; s._tone = r.met ? "good" : "info";
  if (r.decides && !s._answered) {
    s._answered = true;
    const right = s.guess === partOf(s).right;
    s._verdict = right ? "right" : "wrong";
    if (right && !s._told[key] && !s.done.split(" ").includes(key)) api.emit("prediction-correct", { mission: JOBS[s.job].n, part: s.part + 1 }, "goal");
    s._told[key] = true; // one answer per question: guessing again after the solution does not count
  }
  if (r.met) {
    s._met = s._passed = true; s._party = { t: 0 };
    if (markDone(s)) api.emit("mission-done", { mission: JOBS[s.job].n }, "goal");
  }
  api.sync();
}
function switchLamp(s, api) {
  if (locked(s)) return (s._nudge = 1);
  moved(s); s.lamp = !s.lamp; s._glow = s.lamp ? 0 : 1; s._wait = s.lamp; // the verdict comes when the light has arrived
  api.sync(); api.emit("lamp-switched", { on: s.lamp ? 1 : 0 }, "action");
}
function report(s, api, key) { api.sync(); api.emit("param", { key, value: s[key] }, "param"); }
function goNext(s, api) { const n = nextStop(s); if (!n) return; const same = n[0] === s.job; pickJob(s, ...n); report(s, api, same ? "part" : "job"); }
function goAgain(s, api) {
  const a = again(s); if (!a) return;
  s[a.key] = (s[a.key] % a.n) + 1; if (a.key === "starNo") s.tilt = 0;
  moved(s); report(s, api, a.key);
}
function press(s, api, b) {
  if (b.job) { pickJob(s, b.job); return report(s, api, "job"); }
  if (b.guess) { guessed(s, api, b.guess); return report(s, api, "guess"); }
  if (b.off) { s._nudge = 1; return; }
  if (b.id === "next") return goNext(s, api);
  if (b.id === "again") return goAgain(s, api);
  if (b.id === "lamp") return switchLamp(s, api);
  if (b.id === "film") { s.film = !s.film; moved(s); commit(s, api, "film"); return report(s, api, "film"); }
  if (b.friend) { s.friend = b.friend; moved(s); commit(s, api, "friend"); return report(s, api, "friend"); }
  if (b.mirror) { s.mirrorType = b.mirror; moved(s); commit(s, api, "mirrorType"); return report(s, api, "mirrorType"); }
}

// ---------- hands ----------
/** What a press at p takes hold of; null = nothing. */
function grab(s, g, p) {
  const sm = g.small, close = (x, y, rx, ry = rx) => Math.abs(p.x - x) <= rx && Math.abs(p.y - y) <= ry;
  if (p.y < g.top) return null;
  if (s.job === "beam") {
    if (s.part === 0) { const q = g.at(-LAMP, g.lampR); return close(q.x, q.y, sm ? 26 : 50) ? { kind: "lamp" } : null; }
    if (s.part === 2) return p.x > g.tray.x && p.y > g.tray.y - 4 && p.y < g.tray.y + g.tray.h + 6 ? { kind: "sheet" } : null;
    const dx = p.x - g.P.x, dy = p.y - g.P.y, a = s.tilt * RAD, along = dx * Math.cos(a) + dy * Math.sin(a), off = Math.abs(dy * Math.cos(a) - dx * Math.sin(a));
    if (Math.abs(along) > (sm ? 14 : 30) && Math.abs(along) < g.half + (sm ? 34 : 50) && off < (sm ? 26 : 38)) return { kind: "tilt", key: "tilt", side: Math.sign(along), off: Math.atan2(dy * Math.sign(along), dx * Math.sign(along)) / RAD - s.tilt };
    return null;
  }
  if (s.job === "ghost") {
    const e = mapNhim(g, s.eye), { at } = ghostView(g, s);
    if (Math.hypot(p.x - e.x, p.y - e.y) < (sm ? 24 : 34)) return { kind: "eye", key: "eye", map: true };
    if (Math.hypot(p.x - g.map.x, p.y - g.map.y) < g.map.r + (sm ? 8 : 18)) return null;
    if (s.part === 1) { const i = HEIGHTS.findIndex((_, n) => { const t = trayItem(g, n); return p.x >= t.x - 1 && p.x <= t.x + t.w + 1 && p.y >= t.y - 2 && p.y <= t.y + t.h + 4; }); if (i >= 0) return { kind: "pick", h: HEIGHTS[i] }; }
    const hold = (x, z, h) => { const a = at({ x, y: 0, z }), b = at({ x, y: h, z }), r = Math.max(sm ? 17 : 24, a.k * (s.part === 2 && z > 0 ? 8 : 3)); return p.x > a.x - r && p.x < a.x + r && p.y > b.y - 12 && p.y < a.y + (sm ? 14 : 20) ? a : null; };
    const front = hold(FLAME.x, -s.d1, FLAME.h + 5), back = hold(s.c2x, s.c2z, s.part === 2 ? PAPER.h : s.c2h);
    const pick = back && (!front || Math.hypot(p.x - back.x, p.y - back.y) < Math.hypot(p.x - front.x, p.y - front.y)) ? "back" : front && canChange(s, "d1") ? "front" : back ? "back" : null;
    if (pick) { const a = pick === "back" ? back : front; return { kind: pick, key: pick === "back" ? "c2z" : "d1", ox: a.x - p.x, oy: a.y - p.y }; }
    return { kind: "eye", key: "eye", from: s.eye };
  }
  if (s.job === "seek") {
    const y = g.Y(0) - (sm ? 15 : 34), list = (s.part === 1 ? ["m2", "m1"] : ["m1"]).map(key => ({ key, d: Math.abs(p.x - g.X(s[key])) })).sort((a, b) => a.d - b.d);
    return Math.abs(p.y - y) < (sm ? 26 : 46) && list[0].d < (sm ? 26 : 44) ? { kind: "spot", key: list[0].key, off: p.x - g.X(s[list[0].key]) } : null;
  }
  if (s.job === "tall") {
    const mt = g.Y(s.top), mb = g.Y(s.bottom), r = sm ? 10 : 17;
    if (s.part === 1 && Math.abs(p.x - g.wall) < (sm ? 26 : 36)) {
      const dt = Math.abs(p.y - (mt - r * 0.9)), db = Math.abs(p.y - (mb + r * 0.9));
      if (Math.min(dt, db) < r * 1.7) return dt < db ? { kind: "edge", key: "top", off: p.y - mt } : { kind: "edge", key: "bottom", off: p.y - mb };
      if (p.y > mt && p.y < mb) return { kind: "hang", key: "bottom", off: p.y - mb };
    }
    const f = friendOf(s), x = g.X(s.stand); return p.x > g.card.x + g.card.w && Math.abs(p.x - x) < Math.max(sm ? 24 : 40, 46 * g.S) && p.y > g.Y(f.H) - 8 ? { kind: "stand", key: "stand", off: p.x - x } : null;
  }
  if (s.job === "swap") {
    const at = swapView(g), c = at(SWAP.item);
    if (s.part === 1) return Math.hypot(p.x - c.x, p.y - c.y) < SWAP.card.w * 0.62 * c.k + 8 ? { kind: "card", key: "turn", from: s.turn } : null;
    const d = Math.min(...Object.keys(DIRS).map(id => { const q = handle(at, id); return Math.hypot(p.x - q.x, p.y - q.y); }));
    return d < (sm ? 20 : 34) || Math.hypot(p.x - c.x, p.y - c.y) < 40 * c.k ? { kind: "arrow", key: "dir" } : null;
  }
  if (s.job === "curved") {
    if (s.part === 1) { const id = ["plane", "convex"].find(k => { const c = g.cards[k]; return p.x > c.x && p.x < c.x + c.w && p.y > c.y; }); return id ? { kind: "post", id } : null; }
    const q = g.p(s.pot, 0); return Math.hypot(p.x - q.x, p.y - q.y) < Math.max(sm ? 26 : 38, DISH.pot * g.S * 1.6) ? { kind: "pot", key: "pot", ox: q.x - p.x, oy: q.y - p.y } : null;
  }
  const tip = { x: g.X(-s.distance), y: g.Y(s.height) };
  if (close(tip.x, tip.y, sm ? 22 : 30)) return { kind: "tip", key: "distance", ox: tip.x - p.x, oy: tip.y - p.y };
  if (s.mirrorType !== "plane" && close(g.X(-focalLength(s)), g.oy, sm ? 18 : 24)) return { kind: "focal", key: "focal", ox: g.X(-focalLength(s)) - p.x };
  if (p.x < g.ox - 4 && p.y > g.box.y && p.y < g.box.y + g.box.h && Math.abs(p.x - tip.x) < (sm ? 26 : 36) && p.y > tip.y && p.y < g.oy + 14) return { kind: "tip", key: "distance", ox: tip.x - p.x, oy: tip.y - p.y };
  return null;
}
function drag(s, api, g, p) {
  const d = s._drag, set = (key, value) => { if (value === s[key]) return; s[key] = value; moved(s); api.sync(); };
  if (d.kind === "tilt") { let a = Math.atan2((p.y - g.P.y) * d.side, (p.x - g.P.x) * d.side) / RAD - d.off; if (a > 180) a -= 360; if (a < -180) a += 360; if (Math.hypot(p.x - g.P.x, p.y - g.P.y) > 12) set("tilt", snap(a, TILT)); }
  if (d.kind === "eye") {
    let a = d.map ? Math.atan2(p.x - g.map.x, p.y - g.map.y) / RAD : d.from - ((p.x - d.x0) / g.w) * 90;
    if (d.map && a < -120) a += 360; // the way round behind the glass is on the right
    set("eye", snap(a, EYE));
  }
  if (d.kind === "back" || d.kind === "front") {
    const { cam } = ghostView(g, s), q = onTable(cam, (p.x + d.ox - g.mid.x) / g.F, (g.mid.y - p.y - d.oy) / g.F);
    if (!q) return;
    if (d.kind === "front") set("d1", snap(-q.z, FRONT)); else { set("c2x", snap(q.x, SIDE)); set("c2z", snap(q.z, BACK)); }
  }
  if (d.kind === "spot") set(d.key, snap((p.x - d.off - g.x0) / g.S, SPOT));
  if (d.kind === "edge") { const was = s[d.key]; setEdge(s, d.key, (g.floor - (p.y - d.off)) / g.S); if (s[d.key] !== was) { moved(s); api.sync(); } }
  if (d.kind === "hang") { const was = s.bottom; hangAt(s, (g.floor - (p.y - d.off)) / g.S); if (s.bottom !== was) { moved(s); api.sync(); } }
  if (d.kind === "stand") { set("stand", snap((g.wall - (p.x - d.off)) / g.S, STAND)); note(s, s._tries); }
  if (d.kind === "arrow") { const at = swapView(g); const best = Object.keys(DIRS).map(id => { const q = handle(at, id); return [Math.hypot(p.x - q.x, p.y - q.y), id]; }).sort((a, b) => a[0] - b[0])[0]; set("dir", best[1]); }
  if (d.kind === "card") {
    const dx = p.x - d.x0, dy = p.y - d.y0; if (!d.way) { d.way = d.from !== "front" ? d.from : Math.abs(dy) > Math.abs(dx) ? "calendar" : "book"; s._way = d.way; }
    const u = clamp(Math.hypot(dx, dy) / (g.small ? 80 : 170), 0, 1); s._deg = (d.from === "front" ? u : 1 - u) * 180; if (s._msg) moved(s);
  }
  if (d.kind === "pot") { const x = ((p.x + d.ox - g.O.x) * g.A.x + (p.y + d.oy - g.O.y) * g.A.y) / g.S; set("pot", snap(x, POT)); }
  if (d.kind === "tip") { set("distance", snap((g.ox - (p.x + d.ox)) / g.sx, DISTANCE)); set("height", snap((g.oy - (p.y + d.oy)) / g.sy, HEIGHT)); }
  if (d.kind === "focal") { const x = (g.ox - (p.x + d.ox)) / g.sx; set("focal", snap(s.mirrorType === "convex" ? -x : x, FOCAL)); }
}
function drop(s, api, g, d) {
  if (d.kind === "lamp") return switchLamp(s, api);
  if (d.kind === "pick") { s.c2h = d.h; moved(s); commit(s, api, "c2h"); return report(s, api, "c2h"); }
  if (d.kind === "sheet") { // a tap, or a drop near the stand
    if (d.moved && Math.hypot(d.x - g.P.x, d.y - g.P.y) > (g.small ? 74 : 170)) return;
    s.surface = s.surface === "paper" ? "mirror" : "paper"; moved(s); commit(s, api, "surface"); return report(s, api, "surface");
  }
  if (d.kind === "post") {
    if (d.id === s.post || (d.moved && Math.hypot(d.x - g.X(BEND.mirror.x), d.y - g.Y(BEND.mirror.y)) > g.S * 2.6)) return;
    s.post = d.id; moved(s); commit(s, api, "post"); return report(s, api, "post");
  }
  if (d.kind === "card") {
    const to = s._deg > 90 ? s._way : "front"; if (!d.moved) return;
    if (to === s.turn) { judge(s, api); return; }
    s.turn = to; moved(s); return commit(s, api, "turn");
  }
  if (d.kind === "tip") { if (d.moved) { api.emit("move-object", { distance: s.distance, height: s.height }, "action"); commit(s, api, "distance"); } return; }
  if (d.moved || s[d.key] !== d.was) commit(s, api, d.key);
}

// ---------- the panel ----------
const part = (job, ...parts) => s => s.job === job && (!parts.length || parts.includes(s.part));
const setting = (key, more) => ({ key, visible: s => partOf(s).open.includes(key), disabled: s => !canChange(s, key), onChange: s => moved(s), onCommit: (s, api) => commit(s, api, key), ...more });
const act = (label, visible, action, more = {}) => ({ type: "button", label, visible, action, ...more });
const el = (tag, css, text) => { const n = document.createElement(tag); if (css) n.style.cssText = css; if (text) n.textContent = text; return n; };

/** The question and its three answers, for the keyboard. */
const questionBox = {
  type: "custom",
  render(box, api) {
    const which = el("div", "display:flex;gap:6px"), ask = el("p", "margin:0;font-weight:700;line-height:1.4"), msg = el("p", "margin:0;line-height:1.45;font-size:13.5px"); msg.setAttribute("aria-live", "polite");
    const steps = [0, 1, 2].map(i => { const b = el("button", "flex:1;min-height:34px;padding:4px", `Câu ${i + 1}`); b.type = "button"; b.onclick = () => { const s = api.state; pickJob(s, s.job, i); report(s, api, "part"); }; which.append(b); return b; });
    const picks = GUESS.map(id => { const b = el("button", "text-align:left"); b.type = "button"; b.onclick = () => { const s = api.state; if (!locked(s) && s._answered) return; guessed(s, api, id); report(s, api, "guess"); }; return b; });
    box.append(which, ask, ...picks, msg);
    return () => {
      const s = api.state, p = partOf(s); box.hidden = s.job === "free"; box.style.display = box.hidden ? "none" : "";
      which.style.display = JOBS[s.job].parts.length > 1 ? "flex" : "none";
      steps.forEach((b, i) => { b.hidden = !JOBS[s.job].parts[i]; b.style.display = b.hidden ? "none" : ""; b.className = i === s.part ? "primary" : ""; b.setAttribute("aria-pressed", i === s.part); });
      ask.textContent = p.ask;
      picks.forEach((b, i) => { const on = s.guess === GUESS[i]; b.textContent = `${on ? "✓ Em đoán" : "Đoán"}: ${p.options[i] ?? ""}`; b.disabled = !!s._answered; b.setAttribute("aria-pressed", on); });
      msg.textContent = s._verdict ? `${s._verdict === "right" ? "Em đoán đúng." : "Em đoán chưa đúng."} ${s._msg ?? ""}` : s._msg ?? ""; msg.style.display = msg.textContent ? "" : "none";
    };
  },
};
/** The writing on the card is the learner's own. */
const wordBox = {
  type: "custom",
  render(box, api) {
    const lab = el("label", "display:flex;flex-direction:column;gap:6px"), input = el("input", "font:inherit;padding:9px 12px;border:1px solid var(--line);border-radius:12px;color:var(--ink)");
    input.type = "text"; input.maxLength = WORD_MAX; lab.append(el("span", "", `Chữ trên tấm bìa (tối đa ${WORD_MAX} kí tự)`), input); box.append(lab);
    input.addEventListener("input", () => { const w = cleanWord(input.value); if (w) { api.state.word = w; api.redraw(); } });
    input.addEventListener("change", () => { input.value = api.state.word; api.emit("param", { key: "word", value: api.state.word }, "param"); });
    return () => { const s = api.state; box.style.display = s.job === "swap" && s.part === 1 ? "" : "none"; if (document.activeElement !== input) input.value = s.word; };
  },
};
const hide = (s, f) => (locked(s) ? "?" : f());

mount({
  slug: "guong",
  version: "1.0.0",
  title: "Gương phẳng và gương cầu",
  hint: "Nhà Gương ở hội chợ của Nhím. Hình em thấy trong gương nằm ở đâu, và vì sao lại đúng chỗ ấy? Đoán trước, rồi tự tay thử.",
  initialState,
  sanitize,
  transport: false,
  controls: [
    { type: "select", key: "job", label: "Việc đang làm", options: [...JOB_IDS, "free"].map(value => ({ value, label: `${JOBS[value].n ? `${JOBS[value].n}. ` : ""}${JOBS[value].title}${JOBS[value].extra ? " (mở rộng)" : ""}` })), onChange: s => pickJob(s, s.job) },
    questionBox,
    act("Bật đèn hoặc tắt đèn", part("beam", 0), switchLamp, { primary: true, disabled: locked }),
    setting("tilt", { type: "slider", label: "Quay gương", ...TILT, format: v => (v ? `${Math.abs(v)}° ${v > 0 ? "thuận" : "ngược"} chiều kim đồng hồ` : "nằm ngang") }),
    setting("surface", { type: "select", label: "Đặt trên giá", options: [{ value: "mirror", label: "Gương phẳng" }, { value: "paper", label: "Tờ giấy trắng" }] }),
    setting("c2h", { type: "select", label: "Cây nến 2", options: HEIGHTS.map(value => ({ value, label: `Cao ${value} cm` })) }),
    setting("c2z", { type: "slider", label: "Nến 2 (hoặc tờ giấy) cách kính", ...BACK, unit: "cm", digits: 0 }),
    setting("c2x", { type: "slider", label: "Dời nến 2 (hoặc tờ giấy) sang bên", ...SIDE, format: v => (v ? `${Math.abs(v)} cm về bên ${v > 0 ? "phải" : "trái"}` : "ở giữa") }),
    setting("eye", { type: "slider", label: "Nhím đi vòng quanh bàn", ...EYE, format: v => (v ? `${Math.abs(v)}° về bên ${v > 0 ? "phải" : "trái"}` : "ở chính giữa") }),
    setting("d1", { type: "slider", label: "Nến 1 cách kính", ...FRONT, unit: "cm", digits: 0 }),
    setting("m2", { type: "slider", label: "Thỏ nhìn vào chỗ (tính từ tường trái)", ...SPOT, unit: "m", digits: 2 }),
    setting("m1", { type: "slider", label: "Nhím nhìn vào chỗ (tính từ tường trái)", ...SPOT, unit: "m", digits: 2 }),
    setting("stand", { type: "slider", label: "Đứng cách gương", ...STAND, unit: "cm", digits: 0 }),
    setting("top", { type: "slider", label: "Mép trên của gương", ...EDGE, unit: "cm", digits: 0, onChange: s => { setEdge(s, "top", s.top); moved(s); } }),
    setting("bottom", { type: "slider", label: "Mép dưới của gương", ...EDGE, unit: "cm", digits: 0, onChange: s => { setEdge(s, "bottom", s.bottom); moved(s); } }),
    setting("friend", { type: "select", label: "Ai soi gương", options: Object.entries(FRIENDS).map(([value, f]) => ({ value, label: `${f.name} (cao ${f.H} cm, mắt ở ${f.eye} cm)` })) }),
    setting("dir", { type: "select", label: "Mũi tên chỉ", options: Object.keys(DIRS).map(value => ({ value, label: word3[value] })) }),
    setting("turn", { type: "select", label: "Tấm bìa", options: [{ value: "front", label: "Mặt chữ hướng về phía em" }, { value: "calendar", label: "Đã lật kiểu lật lịch" }, { value: "book", label: "Đã lật kiểu mở sách" }] }),
    setting("film", { type: "checkbox", label: "Dùng bìa trong suốt" }),
    wordBox,
    setting("pot", { type: "slider", label: "Nồi ngô cách gương", ...POT, unit: "cm", digits: 0 }),
    setting("post", { type: "select", label: "Gương trên cột", options: [{ value: "plane", label: MIRRORS.plane }, { value: "convex", label: MIRRORS.convex }] }),
    setting("mirrorType", { type: "select", label: "Loại gương", options: Object.entries(MIRRORS).map(([value, label]) => ({ value, label: `${label}${{ plane: "", concave: " (f > 0)", convex: " (f < 0)" }[value]}` })) }),
    setting("focal", { type: "slider", label: "Độ lớn tiêu cự |f| = R/2", ...FOCAL, unit: "cm", visible: s => s.job === "free" && s.mirrorType !== "plane" }),
    setting("distance", { type: "slider", label: "Khoảng cách từ vật đến gương d", ...DISTANCE, unit: "cm", digits: 1 }),
    setting("height", { type: "slider", label: "Chiều cao vật AB", ...HEIGHT, unit: "cm", digits: 1 }),
    act("Đổi chỗ ngôi sao vàng", s => again(s)?.key === "starNo", goAgain),
    act("Cho Vịt trốn chỗ khác", s => again(s)?.key === "duckNo", goAgain),
    act("Sang câu tiếp theo", s => !!s._passed && !!nextStop(s), goNext, { primary: true }),
  ],
  readouts: [
    { label: "Đang đo được", value: s => hide(s, () => {
      if (s.job === "beam") return s.part === 2 ? (s.surface === "paper" ? "phản xạ khuếch tán" : "phản xạ") : s.lamp ? `i = ${beam(s.tilt).i}°, i′ = ${beam(s.tilt).r}°` : "đèn tắt";
      if (s.job === "ghost") return `trước kính ${s.d1} cm, sau kính ${s.c2z} cm`;
      if (s.job === "seek") return `chỗ nhìn: ${nice(s.part ? s.m2 : s.m1, 2)} m`;
      if (s.job === "tall") { const v = sight(friendOf(s), s.bottom, s.top); return v.seen > 0 ? `gương ${nice(s.top - s.bottom)} cm, thấy ${nice(v.from)}–${nice(v.to)} cm` : `gương ${nice(s.top - s.bottom)} cm, không thấy mình`; }
      if (s.job === "swap") return s.part ? { hidden: "gương thấy mặt không có chữ", normal: "chữ đọc bình thường", leftright: "chữ ngược trái phải", updown: "chữ lộn trên xuống dưới", rotated: "" }[writing(s.turn, s.film)] : turnsRound(s.dir) ? "ảnh chỉ ngược lại" : "ảnh chỉ cùng hướng";
      if (s.job === "curved") return s.part ? `thấy ${walkersSeen(s.post).filter(w => w.seen).length} trên ${BEND.walkers.length} bạn` : `${caughtCount(s.pot)} trên ${DISH.rays.length} tia trúng nồi`;
      return `d′ = ${cm(imageDistance(s))}, A′B′ = ${cm(Math.abs(imageHeight(s)))}`;
    }) },
    { label: "Việc đã xong", value: s => `${JOB_IDS.filter(id => jobDone(s, id)).length} trên ${JOB_IDS.length}` },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      if (view.w < 60 || view.h < 60) return false;
      const g = geo(view, s), b = buttons(s, g).find(q => inButton(q, p, q.r ? (g.small ? 1.6 : 4) : 3));
      if (b) { press(s, api, b); return true; }
      if (locked(s)) { if (p.y > g.top) s._nudge = 1; return true; }
      const d = grab(s, g, p);
      if (!d || (d.key && !canChange(s, d.key))) return false;
      s._drag = { ...d, x: p.x, y: p.y, x0: p.x, y0: p.y, was: d.key ? s[d.key] : undefined, moved: false };
      if (d.kind === "arrow") drag(s, api, g, p); // a tap on one of the circles is enough
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      if (!d.moved && Math.hypot(p.x - d.x0, p.y - d.y0) < 4) return;
      d.moved = true; d.x = p.x; d.y = p.y; drag(s, api, geo(view, s), p);
    },
    up(p, s, api, view) { const d = s._drag; s._drag = null; if (d) drop(s, api, geo(view, s), d); },
    hover(p, s, api, view) {
      if (!s._ready || view.w < 60 || view.h < 60) return;
      const g = geo(view, s), b = buttons(s, g).find(q => inButton(q, p, 2)), d = b || locked(s) ? null : grab(s, g, p);
      s._hover = b ? (b.off ? "" : b.id) : d ? (d.kind === "tip" ? "tip" : d.key ?? "") : "";
      document.querySelector("canvas").style.cursor = b && !b.off ? "pointer" : d ? "grab" : "default";
    },
  },
  step(s, dt, api) {
    wake(s);
    s._clock += dt; s._nudge = Math.max(0, (s._nudge ?? 0) - dt * 2); if (s._party) s._party.t += dt;
    const fast = 24, glide = (k, to, rate = fast) => { s[k] = near(s[k], to, dt, rate); };
    glide("_tilt", s.tilt); glide("_eye", s.eye, 14); glide("_cx", s.c2x); glide("_cz", s.c2z); glide("_d1", s.d1); glide("_m1", s.m1); glide("_m2", s.m2); glide("_stand", s.stand); glide("_top", s.top); glide("_bottom", s.bottom); glide("_pot", s.pot);
    if (s._glow < 1) { s._glow = Math.min(1, s._glow + dt * 1.5); }
    if (s._wait && s._glow >= 1) { s._wait = false; judge(s, api); }
    const t = DIRS[s.dir], v = s._dir; let q = { x: near(v.x, t.x, dt, 14), y: near(v.y, t.y, dt, 14), z: near(v.z, t.z, dt, 14) };
    if (v.x * t.x + v.y * t.y + v.z * t.z < -0.9) q = { x: q.x + (t.x ? 0 : 0.2), y: q.y + (t.x ? 0.2 : 0), z: q.z }; // never through zero
    const n = Math.hypot(q.x, q.y, q.z) || 1; s._dir = { x: q.x / n, y: q.y / n, z: q.z / n };
    if (s._drag?.kind !== "card") { if (s.turn !== "front" && s._way !== s.turn) { s._way = s.turn; s._deg = 0; } s._deg = near(s._deg, s.turn === "front" ? 0 : 180, dt, 11); }
    s._axes = cardAxes(s._way, s._deg);
  },
  draw(ctx, s, view) {
    if (view.w < 60 || view.h < 60) return;
    ctx.save();
    try {
      wake(s);
      const g = geo(view, s), list = buttons(s, g);
      ctx.save(); SCENES[s.job](ctx, s, g); ctx.restore();
      for (const b of list) if (b.ticket && !b.guess && !["next", "again"].includes(b.id)) drawTicket(ctx, s, g, b);
      if (s.job === "free") for (const b of list.filter(q => q.mirror)) drawMirrorButton(ctx, s, g, b);
      drawParty(ctx, s, g); drawHeader(ctx, s, g, list);
      ctx.fillStyle = "#2b0a24"; ctx.fillRect(0, g.bottom, g.w, g.foot + 1);
      const text = footnote(s, g.small); txt(ctx, text, g.w / 2, g.bottom + g.foot / 2 + 0.5, { size: fitSize(ctx, text, g.w - 10, g.small ? 9.5 : 12.5, 7, 500), color: "rgba(255,245,228,.88)", align: "center", weight: 500 });
    } catch (e) { // one bad picture must not stop the frame loop; the error is still reported
      if (!s._broken) { s._broken = true; setTimeout(() => { throw e; }); }
    }
    ctx.restore();
  },
});

function drawMirrorButton(ctx, s, g, b) {
  const sm = g.small, k = b.h / 56, x = b.x + (sm ? 14 : 40), y = b.y + b.h / 2, bow = { plane: 0, concave: -1, convex: 1 }[b.mirror] * 9 * k;
  ctx.fillStyle = b.on ? MINT : s._hover === b.id ? "#ffe9a8" : CREAM; rr(ctx, b.x, b.y, b.w, b.h, sm ? 7 : 14); ctx.fill(); ctx.strokeStyle = b.on ? "#0c7a5e" : BERRY; ctx.lineWidth = b.on ? (sm ? 2 : 3.5) : 1.2; ctx.stroke();
  line(ctx, "#8c5a35", 7 * k, x + 4 * k + bow, y - 20 * k, x + 4 * k - bow, y, x + 4 * k + bow, y + 20 * k); line(ctx, "#2f8fb0", 3 * k, x + bow, y - 20 * k, x - bow, y, x + bow, y + 20 * k);
  const text = MIRRORS[b.mirror], room = b.w - (sm ? 30 : 86); txt(ctx, text, b.x + (sm ? 27 : 74), y + 0.5, { size: fitSize(ctx, text, room, sm ? 11 : 18, 8, 800), weight: 800 });
}
