import { mount, clamp } from "../../kit/v1/kit.js";
import {
  num, MEDIA, frequency, speed, wavelength, level, soundClass, CLASS_NAMES, displacement, EARS, EAR_IDS, hears, playable, BENCH_HZ, benchSlow,
  SLOW, TAPE, SQUARES, swings, wave, PLACES, TOUCHES, sounding, sourceHz, LANE, BEAT, BIT, beat, airShift, squeeze, ARRIVE, carryEnd,
  FRETS, fretOf, pluckOf, NOTE, goalSound, firstSound, DRUMS, drumOf, hitOf, FORCE, STROKES, airLeft, heard, HEARD, RACERS, raceTime, raceAt, RACE_END,
  JOBS, JOB_IDS, initialState, sanitize, startJob, nextSong, partOf, snap, locked, canChange, choose, freshTries, outcome, describe, markDone, jobDone,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2, RAD = Math.PI / 180;
// the colours of a folk print: soot, shell-white paper, red earth, sophora yellow, indigo, copper green
const INK = "#2b1d16", PAPER = "#f8edd2", SHELL = "#fffaf0", SON = "#c0342b", HOE = "#efb63e", CHAM = "#2c5f7c", LA = "#5b8a4c", HONG = "#eaa07c", EARTH = "#a4633a", SLATE = "#8b9a9c";
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const unit = v => clamp(v ?? 0, 0, 1);
const near = (now, want, dt, rate) => (Math.abs(want - now) < 1e-4 ? want : now + (want - now) * (1 - Math.exp(-rate * dt)));

// ---------- sound: only after the learner has switched it on, soft at both ends, never above PEAK ----------
const PEAK = 0.15;
const VOICES = { // [times the frequency, share, seconds to die away (0 = held)]
  gong: [[1, 1, 3], [1.52, 0.4, 2], [2.7, 0.2, 1.2]], string: [[1, 1, 1], [2, 0.35, 0.55], [3, 0.15, 0.35]], drum: [[1, 1, 0.3], [1.59, 0.4, 0.2], [2.14, 0.2, 0.14]],
  flute: [[1, 1, 0], [2, 0.16, 0]], bell: [[1, 1, 0.4], [2, 0.3, 0.2]], plain: [[1, 1, 0]],
};
let audio = null, voice = null;
function hush() {
  const v = voice; voice = null;
  if (!v) return;
  try { const t = audio.currentTime; v.gain.gain.cancelScheduledValues(t); v.gain.gain.setTargetAtTime(0, t, 0.02); for (const o of v.list) o.stop(t + 0.15); } catch { /* already over */ }
}
/** Returns false when this browser cannot play. */
function play(name, f, loud, secs) {
  hush();
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx || document.hidden) return !!Ctx;
  if (!playable(f) || !(loud > 0)) return true;
  try {
    audio ??= new Ctx(); audio.resume?.()?.catch?.(() => {});
    const t = audio.currentTime + 0.01, gain = audio.createGain(), top = PEAK * Math.min(1, loud), parts = VOICES[name].filter(p => playable(f * p[0])), sum = parts.reduce((a, p) => a + p[1], 0);
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(top, t + 0.03); gain.gain.setValueAtTime(top, t + secs - 0.15); gain.gain.linearRampToValueAtTime(0, t + secs);
    gain.connect(audio.destination);
    const list = parts.map(([k, share, die]) => {
      const o = audio.createOscillator(), q = audio.createGain();
      o.frequency.value = f * k; q.gain.setValueAtTime(share / sum, t); if (die) q.gain.setTargetAtTime(0, t + 0.03, die);
      o.connect(q).connect(gain); o.start(t); o.stop(t + secs + 0.05); return o;
    });
    voice = { gain, list, until: performance.now() + secs * 1000 };
    return true;
  } catch { voice = null; return false; }
}
/** Can this browser play at all? Asked only when the learner presses the sound button. */
function wired() { const Ctx = window.AudioContext || window.webkitAudioContext; try { audio ??= new Ctx(); return true; } catch { return false; } }
const ringing = () => !!voice && performance.now() < voice.until;
document.addEventListener("visibilitychange", () => { if (document.hidden) hush(); });
window.addEventListener("pagehide", hush);

// ---------- drawing primitives ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.max(0, Math.min(r, w / 2, h / 2))); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); ctx.fill(); };
const line = (ctx, color, width, ...p) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (p.length === 6) ctx.quadraticCurveTo(p[2], p[3], p[4], p[5]); else for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
};
const zig = (ctx, color, width, ...p) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round"; ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke(); };
const dashed = (ctx, color, width, dash, ...p) => { ctx.setLineDash(dash); line(ctx, color, width, ...p); ctx.setLineDash([]); };
const pin = (ctx, x, y, k, f) => { ctx.save(); ctx.translate(x, y); if (Array.isArray(k)) ctx.scale(...k); else ctx.scale(k, k); f(ctx); ctx.restore(); };
const known = new Map();
const P = d => { let p = known.get(d); if (!p) known.set(d, (p = new Path2D(d))); return p; };
const ring = (x, y, a, b = a, rot = 0) => { const p = new Path2D(); p.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); return p; };
const box = (x, y, w, h, r = 0) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };
/** A woodblock print: the colour block sits a hair off the black key block. */
function ink(ctx, d, fill, w = 2, off = 0.9) {
  const p = typeof d === "string" ? P(d) : d;
  if (fill) { ctx.save(); ctx.translate(-off, off * 0.8); ctx.fillStyle = fill; ctx.fill(p); ctx.restore(); }
  if (w) { ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.lineJoin = ctx.lineCap = "round"; ctx.stroke(p); }
}
const limb = (ctx, color, w, ...p) => { line(ctx, INK, w + 3.4, ...p); line(ctx, color, w, ...p); };

function txt(ctx, text, x, y, { size = 13, color = INK, align = "left", weight = 600, halo } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(3, size * 0.3); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const width = (ctx, text, size, weight = 600) => { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(text).width; };
const fitSize = (ctx, text, maxW, size, min, weight = 600) => { while (size > min && width(ctx, text, size, weight) > maxW) size -= 0.5; return size; };
function wrap(ctx, text, w, size, weight) {
  const lines = [], glued = text.replace(/(\d) (?=(cm|m|ô|Hz|giây|dao|lần)([\s.,;:!?)]|$))/g, "$1\u00a0"); // a number stays with its unit
  let cur = "";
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
  while (size > min && (lines.length * size * lead > h + 1 || lines.some(l => width(ctx, l, size, weight) > w + 1))) { size -= 0.5; lines = wrap(ctx, text, w, size, weight); }
  const y0 = y + (middle ? Math.max(0, (h - lines.length * size * lead) / 2) : 0) + (size * lead) / 2;
  lines.forEach((l, i) => txt(ctx, l, align === "center" ? x + w / 2 : x, y0 + i * size * lead, { size, color, weight, align }));
}
/** A small paper label, kept inside the picture. */
function tag(ctx, g, text, x, y, { size = g.small ? 9.5 : 14, color = INK, fill = SHELL, edge = INK, weight = 700 } = {}) {
  const w = width(ctx, text, size, weight) + size * 0.9, h = size * 1.5, x0 = clamp(x - w / 2, g.x0 + 2, Math.max(g.x0 + 2, g.w - w - 3)), y0 = clamp(y - h / 2, g.top, Math.max(g.top, g.bottom - h - 1));
  ctx.fillStyle = fill; rr(ctx, x0, y0, w, h, h * 0.28); ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = g.small ? 1 : 1.5; ctx.stroke(); }
  txt(ctx, text, x0 + w / 2, y0 + h / 2 + 0.5, { size, color, align: "center", weight });
}
// Heavy pictures that do not move are painted once per size.
const still = new Map();
function picture(ctx, key, w, h, paint) {
  const dpr = ctx.getTransform().a || 1, id = `${Math.round(w)}x${Math.round(h)}@${dpr}`;
  let p = still.get(key);
  if (p?.id !== id) {
    const c = document.createElement("canvas"); c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    const q = c.getContext("2d"); q.scale(dpr, dpr); paint(q, w, h); p = { id, c }; still.set(key, p);
  }
  ctx.drawImage(p.c, 0, 0, w, h);
}

// ---------- the characters; every one stands on (0, 0) and is about 100 high ----------
const blink = c => c % 4.7 < 0.14;
/** A musician mouse seen from the side, looking right. */
function mouse(ctx, { robe = CHAM, sash = HOE, fur = SLATE, hat = INK, c = 0, puff = false } = {}) {
  limb(ctx, HONG, 2.4, -16, -12, -44, -4, -36, -32);
  ink(ctx, "M-14 -5 C-14 -10 2 -10 3 -2 L-14 -2 Z M4 -5 C4 -10 22 -10 23 -2 L4 -2 Z", INK, 1.6);
  ink(ctx, "M-8 -60 C-21 -48 -25 -24 -23 -7 C-10 -3 10 -3 23 -7 C24 -26 20 -48 9 -60 Z", robe);
  ink(ctx, "M-23 -14 C-10 -10 10 -10 23 -14 L23 -7 C10 -3 -10 -3 -23 -7 Z", sash, 1.6);
  line(ctx, INK, 1.3, 3, -58, 8, -36, 6, -12); line(ctx, INK, 1.1, -10, -40, -14, -28, -13, -16);
  ink(ctx, ring(5, -91, 9, 10, 0.3), fur);
  ink(ctx, `M-17 -74 C-18 -92 2 -98 14 -90 C24 -83 33 -77 ${puff ? "37 -74 C37 -68 24 -60 10 -59" : "40 -73 C35 -66 23 -61 10 -59"} C-6 -57 -16 -63 -17 -74 Z`, fur);
  ink(ctx, "M-15 -84 C-10 -98 10 -100 18 -87 C8 -92 -6 -91 -15 -84 Z", hat, 1.6); line(ctx, sash, 1.2, -10, -90, 2, -97, 13, -91);
  ink(ctx, ring(-9, -91, 12, 13, -0.2), fur); ctx.fillStyle = HONG; oval(ctx, -9.5, -90, 7, 8, -0.2);
  ctx.fillStyle = INK; oval(ctx, 39, -73, 3.4, 3);
  if (blink(c)) line(ctx, INK, 2, 11, -79, 15, -77, 19, -79); else { ctx.fillStyle = SHELL; oval(ctx, 15, -79, 5.2, 4.4); ctx.fillStyle = INK; oval(ctx, 16.5, -79, 2.7, 3.1); }
  for (const a of [-3, 1, 5]) line(ctx, INK, 0.9, 27, -69, 40, -66 + a * 1.6);
}
/** The old cat, sitting, seen from the front. ear −1…1 moves the ear on the left. */
function cat(ctx, { c = 0, asleep = false, ear = 0, glad = false } = {}) {
  limb(ctx, HOE, 6, 26, -8, 50, -14, 37, -40);
  ink(ctx, "M-18 -48 C-34 -34 -37 -8 -30 -1 L30 -1 C37 -8 34 -34 18 -48 Z", HOE);
  ctx.fillStyle = SHELL; oval(ctx, 0, -21, 14, 18);
  for (const k of [-1, 1]) { line(ctx, EARTH, 2.4, k * 31, -24, k * 25, -21, k * 22, -25); line(ctx, EARTH, 2.4, k * 32, -14, k * 26, -11, k * 22, -15); }
  ink(ctx, "M-20 -1 C-22 -10 -3 -10 -4 -1 Z M4 -1 C3 -10 22 -10 20 -1 Z", SHELL, 1.8);
  pin(ctx, -18, -80, 1, q => { q.rotate(ear * 0.22); q.translate(18, 80); ink(q, "M-27 -68 L-31 -102 L-7 -87 Z", HOE); ink(q, "M-24 -76 L-27 -93 L-14 -85 Z", HONG, 0); });
  ink(ctx, "M27 -68 L31 -102 L7 -87 Z", HOE); ink(ctx, "M24 -76 L27 -93 L14 -85 Z", HONG, 0);
  ink(ctx, "M-29 -66 C-29 -84 -14 -90 0 -90 C14 -90 29 -84 29 -66 C29 -50 14 -42 0 -42 C-14 -42 -29 -50 -29 -66 Z", HOE);
  line(ctx, EARTH, 2.6, 0, -88, 0, -79); line(ctx, EARTH, 2.6, -8, -87, -6, -80); line(ctx, EARTH, 2.6, 8, -87, 6, -80);
  ctx.fillStyle = SHELL; oval(ctx, -6, -53, 8, 6); oval(ctx, 6, -53, 8, 6);
  for (const k of [-1, 1]) {
    if (asleep || blink(c)) line(ctx, INK, 2.2, k * 18, -67, k * 12, -62, k * 6, -67);
    else { ctx.fillStyle = SHELL; oval(ctx, k * 12, -67, 6.4, 6); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = INK; oval(ctx, k * 12 - 1.5, -67, 2, 4.6); }
    for (const a of [-3, 2]) line(ctx, INK, 0.9, k * 14, -54, k * 34, -55 + a * 1.7);
  }
  ink(ctx, "M-3.5 -58 L3.5 -58 L0 -54 Z", SON, 1.2);
  line(ctx, INK, 1.5, -6, -50, -2, glad ? -45 : -48, 0, -53); line(ctx, INK, 1.5, 0, -53, 2, glad ? -45 : -48, 6, -50);
  ink(ctx, "M0 -41 L-14 -47 L-14 -34 Z M0 -41 L14 -47 L14 -34 Z", SON, 1.6); ink(ctx, ring(0, -39, 4), HOE, 1.4);
}
const HAND = "M-10 18 L-12 3 C-21 -4 -20 -13 -13 -9 L-8 -4 L-8 -20 C-8 -26 -2 -26 -2 -20 L-1 -8 L0 -24 C0 -30 6 -30 6 -24 L6 -8 L8 -20 C9 -25 14 -24 13 -19 L12 -4 L14 -11 C16 -15 21 -13 19 -8 L14 6 L12 18 Z";
const hand = ctx => { ink(ctx, HAND, "#f7d3ae", 2); ink(ctx, box(-13, 17, 27, 10, 2), SON, 2); };
/** One of the five strength marks; on a small stage only the chosen one has room for its number. */
function notch(ctx, sm, x, y, r, i, on) {
  if (sm && !on) return ink(ctx, ring(x, y, 2.4), SHELL, 1, 0);
  const q = sm ? 7.5 : r * (on ? 1.06 : 0.92); ink(ctx, ring(x, y, q), on ? HOE : SHELL, on ? 1.8 : 1, 0); txt(ctx, String(i), x, y + 0.5, { size: q * 1.3, align: "center", weight: 800 });
}
const stick = (ctx, x1, y1, x2, y2, k, head = SON) => { limb(ctx, EARTH, 3 * k, x1, y1, x2, y2); ink(ctx, ring(x2, y2, 5.5 * k), head, 1.8 * k); };
/** Small arcs that walk away from something that sounds. dir: −1 left, 1 right. */
function arcs(ctx, x, y, r, dir, much, film, wide = 1) {
  if (much < 0.03) return;
  for (let i = 0; i < 3; i++) {
    const u = ((i + film) % 3 + 3) % 3 / 3, q = r * (1 + u * wide);
    ctx.globalAlpha = much * Math.sin(Math.PI * clamp(u * 0.94 + 0.06, 0, 1)); ctx.strokeStyle = CHAM; ctx.lineWidth = Math.max(1.4, r * 0.05); ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(x, y, q, dir > 0 ? -0.5 : Math.PI - 0.5, dir > 0 ? 0.5 : Math.PI + 0.5); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------- the paper behind it all ----------
function cloud(ctx, x, y, k, color) {
  pin(ctx, x, y, k, q => { ink(q, "M-40 8 C-52 8 -50 -8 -36 -6 C-34 -20 -12 -22 -8 -10 C0 -24 24 -20 22 -4 C36 -10 48 8 34 8 Z", color, 1.8); line(q, INK, 1.4, -26, 2, -34, -4, -25, -7); line(q, INK, 1.4, 14, 1, 4, -6, 14, -10); });
}
function banana(ctx, x, y, k) {
  pin(ctx, x, y, k, q => {
    ink(q, "M-6 0 C-3 -30 -5 -50 -2 -66 L5 -66 C5 -44 6 -24 9 0 Z", "#a9b867");
    for (const [a, len] of [[-1.25, 46], [-0.75, 56], [-0.15, 58], [0.45, 56], [1.05, 48]]) { q.save(); q.translate(1, -64); q.rotate(a); q.scale(1, len / 56); ink(q, "M0 0 C-13 -14 -13 -40 0 -58 C13 -40 13 -14 0 0 Z", LA); line(q, INK, 1.2, 0, -3, 0, -52); for (const v of [-16, -26, -36]) { line(q, INK, 0.8, 0, v, -8, v - 6); line(q, INK, 0.8, 0, v, 8, v - 6); } q.restore(); }
  });
}
function flag(ctx, x, y, k, turn = 0) {
  pin(ctx, x, y, k, q => {
    line(q, INK, 4.5, 0, 0, 0, -108); line(q, EARTH, 2.2, 0, 0, 0, -108); q.translate(1, -104); q.rotate(turn);
    ink(q, "M0 0 L48 0 L43 6 L49 12 L43 18 L49 24 L43 30 L49 36 L43 42 L48 48 L42 43 L36 49 L30 43 L24 49 L18 43 L12 49 L6 43 L0 48 Z", SON, 1.8);
    for (const [a, c] of [[7, HOE], [13, CHAM], [18, SHELL]]) { q.fillStyle = c; q.fillRect(a - 2, a, 46 - 2 * a, 46 - 2 * a); } q.fillStyle = SON; oval(q, 21, 23, 3.4);
  });
}
const GROUND = { source: "#f0cd84", carry: PAPER, pitch: "#efb795", loud: "#c9d39d", match: "#efb795", path: "#bfd2cf", free: PAPER };
/** Shell-powder paper brushed with a pine-needle brush, a printed double frame, and the yard of the job. */
function sheet(q, g, job, part) {
  const base = GROUND[job]; q.fillStyle = base; q.fillRect(0, 0, g.w, g.h);
  for (let i = 0; i < g.h / 2.2; i++) { q.globalAlpha = 0.05 + rnd(i, 3) * 0.16; line(q, SHELL, 0.6 + rnd(i, 4) * 1.6, g.x0 + rnd(i, 5) * g.w * 0.4 - 30, i * 2.2, g.x0 + g.w * 0.5, i * 2.2 + (rnd(i, 6) - 0.5) * 7, g.w * (0.6 + rnd(i, 7) * 0.5), i * 2.2); }
  for (let i = 0; i < 150; i++) { q.globalAlpha = 0.5 * rnd(i, 1); q.fillStyle = SHELL; oval(q, g.x0 + rnd(i, 8) * g.w, rnd(i, 9) * g.h, 0.6 + rnd(i, 2) * 1.4); }
  q.globalAlpha = 1;
  const k = g.k, sm = g.small;
  if (["source", "carry", "path"].includes(job)) {
    const y = g.Y(24), hill = new Path2D(); hill.moveTo(g.x0, y); hill.bezierCurveTo(g.X(50), g.Y(78), g.X(90), g.Y(70), g.X(140), y); hill.bezierCurveTo(g.X(200), g.Y(98), g.X(280), g.Y(88), g.w + 20, g.Y(30)); hill.lineTo(g.w + 20, y); hill.closePath();
    ink(q, hill, { source: "#e6b45c", carry: "#ecd9ac", path: "#a5bfb9" }[job], sm ? 1.2 : 2);
    q.fillStyle = { source: "#d8944c", carry: "#dbb878", path: "#8aa9a3" }[job]; q.fillRect(g.x0, y, g.w, g.h - y); line(q, INK, sm ? 1.4 : 2.4, g.x0, y, g.w, y);
    for (let i = 0; i < 26; i++) { const x = g.x0 + rnd(i, 21) * g.w, v = y + 6 * k + rnd(i, 22) * 14 * k; line(q, "rgba(43,29,22,.35)", 1.2, x, v, x + 5 * k, v - 2 * k, x + 10 * k, v); }
  }
  if (job === "source" && part) { cloud(q, g.X(128), g.Y(212), 0.5 * k, SHELL); cloud(q, g.X(292), g.Y(216), 0.42 * k, SHELL); }
  if (job === "source" && !part) { banana(q, g.X(34), g.Y(22), 1.35 * k); flag(q, g.X(288), g.Y(24), 1.6 * k, 0.05); cloud(q, g.X(92), g.Y(206), 0.55 * k, SHELL); cloud(q, g.X(236), g.Y(214), 0.45 * k, SHELL); }
  if (job === "carry") { flag(q, g.X(14), g.Y(24), 1.55 * k, 0.06); cloud(q, g.X(122), g.Y(172), 0.42 * k, "#cfe0df"); cloud(q, g.X(236), g.Y(176), 0.5 * k, "#f2c9ae"); }
  if (job === "path") { cloud(q, g.X(40), g.Y(208), 0.5 * k, SHELL); cloud(q, g.X(300), g.Y(212), 0.42 * k, SHELL); }
  if (["pitch", "match", "loud"].includes(job)) { // a reed mat with a woven edge
    const y = g.scope.y - (sm ? 12 : 26); q.fillStyle = job === "loud" ? "#a8b878" : "#d98a62"; q.fillRect(g.x0, y, g.w, g.h - y); line(q, INK, sm ? 1.2 : 2, g.x0, y, g.w, y);
    const step = sm ? 13 : 26; for (let x = g.x0, i = 0; x < g.w; x += step, i++) { q.fillStyle = i % 2 ? SON : HOE; q.beginPath(); q.moveTo(x, y + 2); q.lineTo(x + step, y + 2); q.lineTo(x + step / 2, y + (sm ? 9 : 18)); q.fill(); }
    if (!sm) { cloud(q, g.w - 90, g.top + 46, 1, SHELL); cloud(q, g.x0 + 74, g.top + 40, 0.9, SHELL); }
  }
  q.fillStyle = "#a52a22"; q.fillRect(0, 0, g.x0, g.h); // the red scroll with the seals
  q.strokeStyle = HOE; q.lineWidth = sm ? 1 : 1.6; q.strokeRect(3, 3, g.x0 - 6, g.h - 6);
  for (let i = 0; i < g.h / 22; i++) { q.globalAlpha = 0.14; line(q, INK, 1, 6, i * 22 + 6, g.x0 / 2, i * 22 + 12 * rnd(i, 2), g.x0 - 6, i * 22 + 6); } q.globalAlpha = 1;
  line(q, INK, sm ? 1.6 : 2.6, g.x0, 0, g.x0, g.h);
  q.fillStyle = INK; q.fillRect(g.x0, g.bottom, g.w, g.h - g.bottom);
}

// ---------- layout ----------
function geo(view, s) {
  const { w, h } = view, small = w < 560 || h < 430, x0 = small ? 36 : 66, foot = small ? 14 : 25;
  const card = { x: x0 + (small ? 4 : 12), y: small ? 3 : 10, w: w - x0 - (small ? 8 : 24), h: small ? 95 : 134 };
  const top = card.y + card.h + (small ? 3 : 7), bottom = h - foot, rw = w - x0, rh = Math.max(60, bottom - top);
  const k = Math.min(rw / 330, rh / 230), ox = x0 + rw / 2 - 165 * k;
  const g = { w, h, small, x0, foot, card, top, bottom, rw, rh, k, X: u => ox + u * k, Y: v => bottom - v * k, U: px => (px - ox) / k, V: py => (bottom - py) / k };
  const pad = small ? 5 : 16; // stacked scenes: the instrument above, the oscilloscope below
  g.scope = { x: x0 + pad, w: rw - 2 * pad, h: rh * (small ? 0.5 : 0.475) }; g.scope.y = bottom - g.scope.h - (small ? 3 : 8);
  g.upper = { x: x0, y: top, w: rw, h: g.scope.y - top - (small ? 13 : 28) };
  if (s.job === "pitch" || s.job === "match") { const q = Math.min(rw / 91, g.upper.h / 31); g.cm = q; g.sx = cm => x0 + rw / 2 + (cm - 30) * q; g.sy = g.upper.y + g.upper.h * (small ? 0.52 : 0.53); g.lev = Math.max(small ? 7 : 14, q * 1.45); }
  if (s.job === "loud") { const q = Math.min(rw / 300, g.upper.h / 142); g.dk = q; g.dx = u => x0 + rw / 2 + (u - 150) * q; g.dy = v => g.upper.y + g.upper.h - v * q; }
  return g;
}
const PATHS = ["a", "b", "c"];
const act = s => ({ pitch: "Gảy", match: "Gảy", loud: "Đánh", carry: "Đánh" })[s.job] ?? (s.job === "path" ? (s.part ? "Gõ" : "Mở van") : null);
function buttons(s, g) {
  const list = [], sm = g.small, n = JOB_IDS.length + 2, slot = (g.bottom - (g.small ? 2 : 6)) / n, side = Math.min(slot * 0.74, g.x0 - (sm ? 10 : 18));
  [...JOB_IDS, "free"].forEach((id, i) => list.push({ id: `job-${id}`, job: id, n: JOBS[id].n, x: g.x0 / 2 - side / 2, y: slot * (i + 0.5) - side / 2, w: side, h: side, seal: true }));
  list.push({ id: "sound", sound: true, x: g.x0 / 2 - side / 2, y: slot * (n - 0.5) - side / 2, w: side, h: side });
  const { x, y, w, h } = g.card, pad = sm ? 6 : 14;
  if (locked(s)) {
    const gap = sm ? 4 : 10, bw = (w - 2 * pad - 2 * gap) / 3, bh = sm ? 34 : 46;
    PATHS.forEach((id, i) => list.push({ id: `guess-${id}`, guess: id, label: partOf(s).options[i], x: x + pad + i * (bw + gap), y: y + h - bh - (sm ? 5 : 11), w: bw, h: bh }));
  } else if (s.job !== "free") {
    const bh = sm ? 22 : 34, by = y + h - bh - (sm ? 4 : 10); let bx = x + w - pad;
    if (s._passed && nextStop(s)) { const bw = sm ? 62 : 118; bx -= bw; list.push({ id: "next", label: sm ? "Tiếp ›" : "Câu tiếp ›", x: bx, y: by, w: bw, h: bh, red: true }); bx -= sm ? 4 : 10; }
    if (s._passed && s.job === "match") { const bw = sm ? 62 : 118; bx -= bw; list.push({ id: "again", label: sm ? "Bài khác" : "Bài khác", x: bx, y: by, w: bw, h: bh }); }
  }
  if (act(s)) {
    const bw = sm ? 52 : 96, bh = sm ? 25 : 40;
    let at = null;
    if (s.job === "pitch" || s.job === "match") at = { x: g.w - bw - (sm ? 5 : 18), y: g.upper.y + (sm ? 2 : 8) };
    if (s.job === "loud") at = { x: g.dx(s.part ? 214 : 246) - bw / 2, y: s.part ? g.upper.y + (sm ? 1 : 6) : g.dy(62) };
    if (s.job === "carry") at = { x: g.X(172) - bw / 2 };
    if (s.job === "path") at = s.part ? { x: g.X(4) } : { x: g.X(222) - bw / 2 };
    list.push({ id: "act", label: act(s), off: locked(s) || (s.job === "path" && !s.part && !s.strokes), y: g.bottom - bh - (sm ? 2 : 5), ...at, w: sm && s.job === "path" && !s.part ? 60 : bw, h: bh, red: true });
  }
  // beside the pegs, clear of the finger that slides under the neck
  const bw2 = sm ? 56 : g.w < 760 ? 86 : 112, by2 = { y: g.upper.y + (sm ? 2 : 8), w: bw2, h: sm ? 24 : 38 }, peg = s.job === "pitch" && s.part === 1; let bx2 = g.x0 + (sm ? 3 : 14);
  if (peg) { list.push({ id: "tight", label: s.tight ? (sm ? "Nới dây" : "Nới chùng") : sm ? "Vặn căng" : "Vặn căng", off: locked(s), x: bx2, ...by2 }); bx2 += bw2 + (sm ? 3 : 8); }
  if (s._sound && !locked(s) && (peg || s.job === "match")) list.push({ id: "sample", label: "Nghe mẫu", x: bx2, ...by2 });
  return list;
}
const inside = (b, p, m = 3) => p.x >= b.x - m && p.x <= b.x + b.w + m && p.y >= b.y - m && p.y <= b.y + b.h + m;
function nextStop(s) {
  if (JOBS[s.job].parts[s.part + 1]) return [s.job, s.part + 1];
  const id = [...JOB_IDS, "free"][JOB_IDS.indexOf(s.job) + 1];
  return JOB_IDS.includes(s.job) && id ? [id, 0] : null;
}

// ---------- job 1: hands on the thing that sounds ----------
const ZONES = { source0: { a: [133, 168], b: [150, 98], c: [226, 116] }, source1: { a: [292, 68], b: [223, 118], c: [112, 40] } };
const ZONE_TAGS = { source0: { a: "dây treo", b: "mặt chiêng", c: "dùi gõ" }, source1: { a: "bông: nhét đầy ống", b: "nhấc ngón tay", c: "giữ chặt thân sáo" } };
const HOME = { source0: [34, 56], source1: [297, 170] };
function drawHand(ctx, s, g, key) {
  const d = s._drag?.kind === "hand" ? s._drag : null, spot = s.touch === "none" ? HOME[key] : ZONES[key][s.touch];
  const x = d ? d.x : g.X(s._hx ?? spot[0]), y = d ? d.y : g.Y(s._hy ?? spot[1]), k = Math.max(g.k * 0.95, g.small ? 0.95 : 1);
  if (!d && s.touch === "none" && !locked(s)) { ctx.globalAlpha = 0.35 + 0.25 * Math.sin(s._clock * 3); ctx.strokeStyle = SON; ctx.lineWidth = g.small ? 2 : 3; ctx.beginPath(); ctx.arc(x, y + 4 * k, 33 * k, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
  if (key === "source1" && (d || s.touch === "none")) { ctx.fillStyle = SHELL; ink(ctx, ring(x + 22 * k, y - 16 * k, 9 * k, 7 * k), SHELL, 1.4); ink(ctx, ring(x + 30 * k, y - 10 * k, 8 * k, 7 * k), SHELL, 1.4); }
  pin(ctx, x - 2 * k, y + 24 * k + (d ? 4 * k : 0), d ? k * 1.12 : k, hand);
  if (!d && s.touch === "none") tag(ctx, g, locked(s) ? "bàn tay" : "kéo tay tới", x, y + 66 * k * 0.95);
}
function drawZones(ctx, s, g, key) {
  const over = s._drag?.kind === "hand" ? zoneAt(g, key, s._drag) : null;
  for (const id of PATHS) {
    const [u, v] = ZONES[key][id], x = g.X(u), y = g.Y(v), r = (g.small ? 17 : 15 * g.k), on = over === id;
    if (s.touch !== id) { ctx.globalAlpha = on ? 1 : 0.85; dashed(ctx, on ? SON : INK, on ? 3 : 1.5, [4, 4], x + r, y, x + r, y); ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    const at = { source0: { a: [x - 16 * g.k, y - 22 * g.k], b: [x, g.Y(34)], c: [x + 6 * g.k, y - 26 * g.k] }, source1: { a: [x - 14 * g.k, g.Y(26)], b: [x - 26 * g.k, y - 26 * g.k], c: [x, g.Y(12)] } }[key][id];
    tag(ctx, g, ZONE_TAGS[key][id], ...at, { fill: on || s.touch === id ? HOE : SHELL });
  }
}
function zoneAt(g, key, p) {
  let best = null, far = 1;
  for (const id of PATHS) { const [u, v] = ZONES[key][id], reach = Math.max(g.small ? 32 : 0, (key === "source0" && id === "b" ? 46 : 30) * g.k), d = Math.hypot(p.x - g.X(u), p.y - g.Y(v)) / reach; if (d < far) { far = d; best = id; } }
  return best;
}
function plaque(ctx, g, on, x, y, yes = "đang kêu", no = "im lặng") {
  const sz = g.small ? 10 : 16, text = on ? yes : no, w = width(ctx, text, sz, 800) + sz * 2.6, h = sz * 1.9;
  ctx.fillStyle = on ? HOE : "#d9d3c4"; rr(ctx, x - w / 2, y - h / 2, w, h, 5); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = g.small ? 1.4 : 2.2; ctx.stroke();
  speaker(ctx, x - w / 2 + sz * 1.05, y, sz * 0.55, INK, on); txt(ctx, text, x - w / 2 + sz * 2, y + 0.5, { size: sz, weight: 800 });
}
function speaker(ctx, x, y, r, color, on) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.38); ctx.lineTo(x - r * 0.45, y - r * 0.38); ctx.lineTo(x + r * 0.15, y - r * 0.9); ctx.lineTo(x + r * 0.15, y + r * 0.9); ctx.lineTo(x - r * 0.45, y + r * 0.38); ctx.lineTo(x - r, y + r * 0.38); ctx.fill();
  if (on) for (const q of [0.55, 0.95]) { ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.1, r * 0.17); ctx.beginPath(); ctx.arc(x + r * 0.15, y, r * q, -0.75, 0.75); ctx.stroke(); }
  else { line(ctx, color, Math.max(1.1, r * 0.17), x + r * 0.45, y - r * 0.35, x + r * 1.05, y + r * 0.35); line(ctx, color, Math.max(1.1, r * 0.17), x + r * 1.05, y - r * 0.35, x + r * 0.45, y + r * 0.35); }
}
function drawGong(ctx, s, g) {
  const { X, Y, k } = g, much = s._amp, d = much * Math.sin(TAU * sourceHz(s) * s._film);
  pin(ctx, X(278), Y(16), [-1.05 * k, 1.05 * k], q => mouse(q, { robe: LA, sash: HOE, c: s._clock }));
  // the stand
  pin(ctx, X(0), Y(0), k, q => {
    for (const x of [88, 208]) { ink(q, box(x - 5, -196, 10, 184, 2), SON, 2); ink(q, box(x - 15, -16, 30, 10, 3), EARTH, 2); }
    ink(q, "M66 -196 C56 -196 54 -212 66 -212 C64 -204 74 -204 80 -204 L216 -204 C222 -204 232 -204 230 -212 C242 -212 240 -196 230 -196 L216 -190 L80 -190 Z", HOE, 2);
    line(q, INK, 3.4, 130, -190, 136, -146); line(q, INK, 3.4, 176, -190, 170, -146); line(q, SHELL, 1.2, 130, -190, 136, -146); line(q, SHELL, 1.2, 176, -190, 170, -146);
  });
  arcs(ctx, X(152), Y(98), 58 * k, -1, much, s._clock * 0.9); arcs(ctx, X(160), Y(98), 60 * k, 1, much, s._clock * 0.9, 0.5);
  // the gong, three-quarter view; its rim hangs still, its middle swings most
  pin(ctx, X(153), Y(98), k, q => {
    ink(q, "M-2 -53 C28 -53 44 -28 44 0 C44 28 28 53 -2 53 L8 53 C40 50 54 26 54 0 C54 -26 40 -50 8 -53 Z", "#8c5a24", 2.2);
    ink(q, ring(0, 0, 42, 53), "#dd9f35", 2.2);
    const bulge = u => -d * 10 * (1 - u * u);
    for (const [u, c] of [[0.8, "#e7b04b"], [0.56, "#f0c163"]]) ink(q, ring(bulge(u), 0, 42 * u, 53 * u), c, 1.5, 0.5);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; q.fillStyle = EARTH; oval(q, bulge(0.68) + Math.cos(a) * 28.5, Math.sin(a) * 36, 1.8, 2.3); }
    if (much > 0.05) for (const e of [-1, 1]) { q.globalAlpha = 0.5 * much; q.setLineDash([3, 3]); q.strokeStyle = INK; q.lineWidth = 1.3; q.beginPath(); q.ellipse(-e * 10, 0, 14, 17, 0, 0, TAU); q.stroke(); q.setLineDash([]); q.globalAlpha = 1; }
    const b = bulge(0); ink(q, ring(b, 0, 13, 16), "#ffd886", 2); q.fillStyle = SHELL; oval(q, b - 4, -6, 3, 4);
    line(q, SON, 1.8, b - 1, 12, b * 1.2 - 2, 26); ink(q, `M${b * 1.2 - 5} 26 L${b * 1.2 + 1} 26 L${b * 1.5 + 4} 48 L${b * 1.5 - 9} 48 Z`, SON, 1.5);
  });
  // the beater rests in the mouse's hand
  const hit = Math.sin(Math.PI * clamp(s._strike / 0.35, 0, 1)), tip = [226 - 17 * hit, 116 - 6 * hit];
  stick(ctx, X(258), Y(88), X(tip[0]), Y(tip[1]), k * 1.25); limb(ctx, LA, 8 * k, X(277), Y(72), X(270), Y(76), X(259), Y(87)); ink(ctx, ring(X(258), Y(88), 5.5 * k), "#f7d3ae", 1.8);
  drawZones(ctx, s, g, "source0"); drawHand(ctx, s, g, "source0");
  plaque(ctx, g, sounding(s), X(152), Y(12));
}
function drawFlute(ctx, s, g) {
  const { X, Y, k } = g, much = s._amp, f = sourceHz(s), phase = Math.sin(TAU * f * s._film), lift = unit(s._lift);
  // the player, whole
  pin(ctx, X(46), Y(116), 0.98 * k, q => { mouse(q, { robe: SON, sash: HOE, c: s._clock, puff: true }); pin(q, 36, -68, 1, r => { ink(r, box(-3, -4, 100, 7, 2), "#b9c56c", 1.6); for (const x of [40, 52, 64]) { r.fillStyle = INK; oval(r, x, -1, 1.6); } }); limb(q, SON, 8, 0, -46, 18, -36, 46, -58); limb(q, SON, 8, 6, -44, 40, -34, 72, -58); ink(q, ring(47, -60, 5.5), "#f7d3ae", 1.6); ink(q, ring(74, -60, 5.5), "#f7d3ae", 1.6); });
  dashed(ctx, INK, g.small ? 1 : 1.6, [4, 4], X(80), Y(182), X(24), Y(104)); dashed(ctx, INK, g.small ? 1 : 1.6, [4, 4], X(180), Y(182), X(308), Y(104));
  arcs(ctx, X(196), Y(186), 14 * k, 1, much, s._clock * 0.9, 1.4);
  // the same flute cut open and enlarged
  pin(ctx, X(0), Y(0), k, q => {
    ink(q, box(20, -102, 290, 62, 4), "#a8b85c", 2.2);
    ink(q, box(30, -93, 282, 44, 2), "#e8f1ef", 1.8, 0); q.fillStyle = "#e8f1ef"; q.fillRect(306, -92, 10, 42);
    q.save(); q.beginPath(); q.rect(31, -92, 283, 42); q.clip();
    const cotton = s.touch === "a", x0 = 52, len = s.touch === "b" ? 171 : 256;
    for (let r = 0; r < 4; r++) for (let i = 0; i < 26; i++) {
      const x = 38 + i * 10.8 + (r % 2) * 5, y = -86 + r * 10.2, u = (x - x0) / len, a = u < 0 ? 1 : u > 1 ? 0.12 : Math.abs(Math.cos(Math.PI * u));
      const dx = cotton ? 0 : much * phase * 9 * a * (u < 0.5 ? 1 : -1); q.fillStyle = CHAM; oval(q, x + dx, y, 2.5);
    }
    if (cotton) for (let i = 0; i < 40; i++) { q.globalAlpha = 0.93; ink(q, ring(62 + (i % 20) * 13, i < 20 ? -80 : -62, 9.5, 10), SHELL, 1.1, 0); q.globalAlpha = 1; }
    q.restore();
    for (const x of [82, 262]) line(q, INK, 1.6, x, -102, x, -94);
    q.fillStyle = "#e8f1ef"; q.fillRect(46, -103, 14, 11); line(q, INK, 1.8, 46, -102, 46, -93); line(q, INK, 1.8, 60, -102, 60, -93); // the mouth hole
    for (let i = 0; i < 3; i++) { const u = ((s._clock * 0.8 + i / 3) % 1); q.globalAlpha = Math.sin(Math.PI * u); line(q, CHAM, 2, 34 + 10 * u, -126 + 16 * u, 39 + 10 * u, -118 + 16 * u); q.globalAlpha = 1; } // breath, never stops
    for (const x of [163, 193, 223]) {
      q.fillStyle = "#e8f1ef"; q.fillRect(x - 6, -103, 12, 11); line(q, INK, 1.8, x - 6, -102, x - 6, -93); line(q, INK, 1.8, x + 6, -102, x + 6, -93);
      const up = x === 223 ? lift * 16 : 0; ink(q, `M${x - 7} ${-103 - up} C${x - 8} ${-112 - up} ${x - 6} ${-134 - up} ${x} ${-136 - up} C${x + 7} ${-134 - up} ${x + 8} ${-112 - up} ${x + 7} ${-103 - up} C${x + 4} ${-99 - up} ${x - 4} ${-99 - up} ${x - 7} ${-103 - up} Z`, "#f7d3ae", 2);
    }
  });
  drawZones(ctx, s, g, "source1"); drawHand(ctx, s, g, "source1");
  plaque(ctx, g, sounding(s), X(218), Y(212));
}

// ---------- job 2: the beat runs, the air stays ----------
const U0 = 88, U1 = 256, laneU = m => U0 + (m / LANE) * (U1 - U0), LANE_V = [54, 128];
const WRIST = [70, 158], cocked = power => (-61 + 11 * power) * RAD;
function drawCarry(ctx, s, g) {
  const { X, Y, k } = g, run = s._run?.kind === "beat" ? s._run : null, t = run ? run.t : -1, A = ((run?.power ?? s.power) / SQUARES) * 7.6, sm = g.small;
  const far = t >= ARRIVE, ear = run ? airShift(LANE, t) : 0;
  pin(ctx, X(46), Y(74), 0.92 * k, q => mouse(q, { robe: CHAM, sash: HOE, c: s._clock }));
  // the drum on its rack; both skins follow the beat
  const m = run ? beat(t) * A : 0;
  pin(ctx, X(0), Y(0), k, q => {
    for (const x of [36, 70]) ink(q, box(x - 4, -50, 8, 40, 2), EARTH, 2); ink(q, box(26, -22, 54, 7, 2), EARTH, 2);
    ink(q, "M26 -128 C40 -138 66 -138 82 -128 L82 -52 C66 -42 40 -42 26 -52 Z", SON, 2.4);
    for (const y of [-126, -54]) { q.strokeStyle = HOE; q.lineWidth = 2.6; q.beginPath(); q.moveTo(29, y); q.quadraticCurveTo(54, y + (y < -90 ? -9 : 9), 80, y); q.stroke(); }
    ink(q, "M40 -90 C40 -102 58 -102 58 -90 C58 -80 46 -80 47 -89 C48 -94 54 -93 53 -88", null, 2.2); line(q, HOE, 2, 36, -108, 44, -114, 54, -108); line(q, HOE, 2, 36, -72, 44, -66, 54, -72);
    ink(q, ring(82, -90, 9, 38), "#f7e2b4", 2.2); q.strokeStyle = INK; q.lineWidth = 1.4; q.beginPath(); q.ellipse(82 + m * 0.6, -90, 5, 24, 0, 0, TAU); q.stroke(); q.fillStyle = SON; oval(q, 82 + m, -90, 2.6, 9);
  });
  // the air between drum and ear
  const cols = 31, rows = sm ? 9 : 11, dv = (LANE_V[1] - LANE_V[0]) / rows;
  if (run) { const xa = Math.round(X(U0 + 2)), xb = Math.round(X(U1)), step = sm ? 2 : 3; for (let x = xa; x < xb; x += step) { const p = squeeze(((g.U(x + step / 2) - U0) / (U1 - U0)) * LANE, t); if (Math.abs(p) > 0.04) { ctx.fillStyle = p > 0 ? `rgba(192,52,43,${0.3 * p})` : `rgba(44,95,124,${-0.22 * p})`; ctx.fillRect(x, Math.round(Y(LANE_V[1] + 1)), step, Math.round((LANE_V[1] - LANE_V[0] + 2) * k)); } } }
  ctx.fillStyle = CHAM;
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const u = U0 + 5 + c * 5.65 + (r % 2) * 2.8 + (rnd(c, r) - 0.5) * 1.6; if (u > U1 - 1) continue;
    const x = ((u - U0) / (U1 - U0)) * LANE; oval(ctx, X(u + (run ? airShift(x, t) * A : 0)), Y(LANE_V[0] + (r + 0.5) * dv + (rnd(r, c) - 0.5) * 1.8), sm ? 1.5 : 1.35 * k);
  }
  // the painted one, with its own place marked by a dashed ring
  const hu = laneU(s._bit), hv = (LANE_V[0] + LANE_V[1]) / 2, bx = X(hu + (run ? airShift(s._bit, t) * A : 0)), by = Y(hv), br = sm ? 5 : 3.6 * k;
  dashed(ctx, SON, sm ? 1.3 : 2.2, [3, 3], X(hu), Y(hv - 15), X(hu), Y(hv + 15));
  ink(ctx, ring(bx, by, br), SON, sm ? 1.4 : 2.2, 0); ctx.fillStyle = SHELL; oval(ctx, bx - br * 0.3, by - br * 0.35, br * 0.26);
  tag(ctx, g, "hạt đỏ", X(hu), Y(LANE_V[0] - 7), { fill: SHELL, color: SON });
  if (g.rw > 640) tag(ctx, g, "vạch đứt: chỗ cũ của hạt đỏ", X(U0 + 8) + 92, Y(LANE_V[0] - 21), { size: 13, weight: 600 });
  if (run) for (const [q, name, color] of [[1, "nén", SON], [1.5, "dãn", CHAM]]) { const x = MEDIA.air.speed * (t - q / BEAT.f); if (x > 1.05 && x < LANE - 0.12) { const px = X(laneU(x)); tag(ctx, g, name, px, Y(LANE_V[1] + 9), { color }); if (q === 1) { line(ctx, SON, sm ? 1.6 : 2.6, px + 14 * k, Y(LANE_V[1] + 9), px + 23 * k, Y(LANE_V[1] + 9)); zig(ctx, SON, sm ? 1.6 : 2.6, px + 19 * k, Y(LANE_V[1] + 12), px + 23 * k, Y(LANE_V[1] + 9), px + 19 * k, Y(LANE_V[1] + 6)); } } }
  // the listener
  pin(ctx, X(291), Y(14), 0.96 * k, q => cat(q, { asleep: !far, c: s._clock, ear, glad: far }));
  if (!far) for (let i = 0; i < 3; i++) txt(ctx, "z", X(262 + i * 7), Y(132 + i * 8 + 1.5 * Math.sin(s._clock * 1.6 + i)), { size: (sm ? 9 : 15) + i * (sm ? 1.5 : 4), weight: 800 });
  // the stick: how far it is pulled back is how hard it will strike
  const hit = Math.sin(Math.PI * clamp(s._strike / 0.35, 0, 1)), a = cocked(s.power) * (1 - hit) + cocked(0) * hit, tip = [WRIST[0] + 48 * Math.cos(a), WRIST[1] + 48 * Math.sin(a)];
  limb(ctx, CHAM, 7.5 * k, X(48), Y(114), X(66), Y(126), X(WRIST[0]), Y(WRIST[1] - 4)); stick(ctx, X(WRIST[0]), Y(WRIST[1]), X(tip[0]), Y(tip[1]), k); ink(ctx, ring(X(WRIST[0]), Y(WRIST[1]), 5.4 * k), "#f7d3ae", 1.8);
  s._tip = { x: X(tip[0]), y: Y(tip[1]) };
  for (let i = 1; i <= SQUARES; i++) { const q = cocked(i), on = i === s.power, x = X(WRIST[0] + 63 * Math.cos(q)), y = Y(WRIST[1] + 63 * Math.sin(q)); notch(ctx, sm, x, y, 5 * k, i, on); }
  // the clock
  const bw = sm ? 124 : 262, bh = sm ? 32 : 68, cx = clamp(X(196), g.x0 + bw / 2, g.w - bw / 2 - 4), y0 = sm ? g.top + 7 : Y(223), board = s.part === 1;
  const list = board ? s._tries.beats.slice(-2) : [], bh2 = bh + (board ? (sm ? 26 : 50) : 0);
  ink(ctx, box(cx - bw / 2, y0, bw, bh2, 4), SHELL, sm ? 1.4 : 2.4); txt(ctx, `${(run ? Math.min(t, ARRIVE) : s._tries.beats.length ? ARRIVE : 0).toLocaleString("vi-VN", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} giây`, cx, y0 + bh * 0.33, { size: sm ? 14 : 27, align: "center", weight: 800 });
  txt(ctx, far || (!run && s._tries.beats.length) ? "tiếng trống đã tới tai Mèo" : run ? "đang chạy" : "từ lúc đánh trống", cx, y0 + bh * 0.77, { size: sm ? 9 : 14, align: "center" });
  if (board) for (let i = 0; i < 2; i++) { const b = list[i], y = y0 + bh + (sm ? 6 : 12) + i * (sm ? 12 : 23); txt(ctx, b ? `Mức ${b.power}: tới tai sau ${num(ARRIVE)} giây` : `Lần ${i + 1}: chưa có`, cx, y, { size: sm ? 9 : 14.5, align: "center", weight: b ? 800 : 500, color: b ? INK : "#75665a" }); }
}

// ---------- the oscilloscope ----------
function scope(ctx, s, g, curves, { counted } = {}) {
  const b = g.scope, sm = g.small, head = sm ? 15 : 34, foot = sm ? 12 : 23, x = b.x + (sm ? 6 : 16), w = b.w - (sm ? 12 : 32), y = b.y + head, h = b.h - head - foot, mid = y + h / 2, q = h / (2 * SQUARES);
  ink(ctx, box(b.x, b.y, b.w, b.h, sm ? 6 : 12), "#5d2a1c", sm ? 1.6 : 2.6); ctx.strokeStyle = HOE; ctx.lineWidth = sm ? 0.8 : 1.5; ctx.strokeRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6);
  ctx.fillStyle = "#fffdf4"; ctx.fillRect(x, y, w, h);
  for (let i = 0; i <= 10; i++) line(ctx, "rgba(44,95,124,.28)", 1, x + (w * i) / 10, y, x + (w * i) / 10, y + h);
  for (let i = -SQUARES; i <= SQUARES; i++) line(ctx, i ? "rgba(44,95,124,.28)" : INK, i ? 1 : sm ? 1.2 : 1.8, x, mid + i * q, x + w, mid + i * q);
  ctx.strokeStyle = INK; ctx.lineWidth = sm ? 1.2 : 2; ctx.strokeRect(x, y, w, h);
  const light = "#fbe9c4"; txt(ctx, "Dao động kí", x, b.y + head / 2 + 1, { size: sm ? 9.5 : 16, color: HOE, weight: 800 });
  const note = sm ? "đồ thị theo thời gian, không phải hình không khí" : "đường này là đồ thị theo thời gian, không phải hình của không khí"; txt(ctx, note, x + w, b.y + head / 2 + 1, { size: fitSize(ctx, note, w - (sm ? 62 : 120), sm ? 8.8 : 14, 7), color: light, align: "right" });
  txt(ctx, "0", x, y + h + foot / 2, { size: sm ? 9 : 13, color: light }); txt(ctx, `${num(TAPE)} giây`, x + w, y + h + foot / 2, { size: sm ? 9 : 13, color: light, align: "right" });
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (const c of [...curves].sort((a, b) => !!a.dash - !!b.dash)) { // the dashed one on top: a perfect copy still shows both
    const end = clamp((c.upto ?? TAPE) / TAPE, 0, 1); ctx.strokeStyle = c.color; ctx.lineWidth = (sm ? 2 : 3.4) * (c.thin ? 0.75 : 1); ctx.lineJoin = "round"; ctx.lineCap = c.dash ? "butt" : "round"; if (c.dash) ctx.setLineDash(sm ? [6, 4] : [12, 8]);
    ctx.beginPath(); const steps = 240; for (let i = 0; i <= steps * end + 1e-9; i++) { const u = i / steps; ctx.lineTo(x + u * w, mid - wave(c.f, c.amp, u * TAPE) * q * 0.985); } ctx.stroke(); ctx.setLineDash([]);
    if (end > 0 && end < 1) { ctx.fillStyle = c.color; oval(ctx, x + end * w, mid - wave(c.f, c.amp, end * TAPE) * q, sm ? 3.4 : 6); }
  }
  ctx.restore();
  // each finished swing gets its number on the middle line
  if (counted) { const n = swings(counted.f, Math.min(counted.upto ?? TAPE, TAPE)), r = sm ? 6 : 10; for (let i = 1; i <= n + 1e-6; i++) { const cx = x + (w * i) / swings(counted.f) - (Math.abs(i - swings(counted.f)) < 1e-6 ? r : 0); ink(ctx, ring(cx, mid, r), HOE, sm ? 1 : 1.6, 0); txt(ctx, String(i), cx, mid + 0.5, { size: sm ? 8.5 : 13, align: "center", weight: 800 }); } }
  // legend: line style and words, not colour alone
  const lg = curves.filter(c => c.name), sz = sm ? 9 : 14; let lx = x + (sm ? 26 : 60);
  for (const c of lg) { const yy = y + h + foot / 2; if (c.dash) ctx.setLineDash(sm ? [4, 3] : [8, 5]); ctx.lineCap = "butt"; ctx.strokeStyle = c.color === INK ? "#fff" : "#ff9d8d"; ctx.lineWidth = sm ? 2 : 3; ctx.beginPath(); ctx.moveTo(lx, yy); ctx.lineTo(lx + (sm ? 18 : 40), yy); ctx.stroke(); ctx.setLineDash([]); txt(ctx, c.name, lx + (sm ? 21 : 47), yy, { size: sz, color: light }); lx += (sm ? 31 : 74) + width(ctx, c.name, sz); }
}

// ---------- jobs 3 and 5: the moon lute ----------
const BRIDGE = 60, PLUCK = 52;
function drawLute(ctx, s, g) {
  const { cm, sx, sy, small: sm, lev } = g, run = s._run?.kind === "sound" ? s._run : null, still0 = !run || run.mute, held = s._drag?.kind === "pluck" ? s._drag : null;
  const u = g.upper, neck = 1.9 * cm, body = 14.4 * cm, bx = sx(56.5);
  ctx.save(); ctx.beginPath(); ctx.rect(g.x0, g.top - 20, g.rw, sy - g.top + 20 + neck * 0.4); ctx.clip();
  const mk = (sy - neck - u.y) / (sm ? 60 : 64); pin(ctx, sx(sm ? 24 : 16), sy - neck + 46 * mk, mk, q => mouse(q, { robe: CHAM, sash: SHELL, fur: "#c9a066", c: s._clock }));
  if (s.job === "match" || s.part === 1) pin(ctx, sx(sm ? 38 : 34), sy - neck + 46 * mk * 0.86, [-0.86 * mk, 0.86 * mk], q => mouse(q, { robe: SON, sash: HOE, fur: s.job === "match" ? SHELL : "#5f6b6d", c: s._clock + 2 }));
  ctx.restore();
  // body, neck, pegs
  ink(ctx, ring(bx + 1.2 * cm, sy + 1.2 * cm, body), "#6b3a22", sm ? 1.6 : 2.6); ink(ctx, ring(bx, sy, body), "#e6b063", sm ? 1.6 : 2.6);
  ctx.strokeStyle = "rgba(120,66,34,.4)"; ctx.lineWidth = 1; for (let i = -4; i <= 4; i++) { const yy = sy + i * 2.9 * cm, half = Math.sqrt(Math.max(0, body * body - (yy - sy) ** 2)) * 0.96; ctx.beginPath(); ctx.moveTo(bx - half, yy); ctx.quadraticCurveTo(bx, yy + 5, bx + half, yy); ctx.stroke(); }
  ctx.strokeStyle = SON; ctx.lineWidth = sm ? 1.4 : 2.6; ctx.beginPath(); ctx.arc(bx, sy, body * 0.9, 0, TAU); ctx.stroke();
  ink(ctx, box(sx(-11), sy - neck, sx(44) - sx(-11), neck * 2, 3), "#7c4327", sm ? 1.4 : 2.4); ink(ctx, `M${sx(-11)} ${sy - neck} C${sx(-15)} ${sy - neck * 2.4} ${sx(-15)} ${sy + neck * 2.4} ${sx(-11)} ${sy + neck} Z`, SON, sm ? 1.4 : 2.4);
  for (const [x, side] of [[-9, -1], [-5, -1]]) { ink(ctx, box(sx(x) - 0.45 * cm, side < 0 ? sy - neck - 3.2 * cm : sy + neck, 0.9 * cm, 3.2 * cm, 2), HOE, sm ? 1 : 1.8); ink(ctx, ring(sx(x), sy + side * (neck + 3.6 * cm), 1.15 * cm, 0.8 * cm, s.tight ? 1.1 : 0), HOE, sm ? 1 : 1.8); }
  FRETS.forEach((L, i) => { const x = sx(BRIDGE - L); ink(ctx, box(x - 0.45 * cm, sy - neck * 1.12, 0.9 * cm, neck * 2.24, 1.5), i ? SHELL : HOE, sm ? 0.9 : 1.6, 0); });
  const lab = sm ? 9 : 14, ly = sy + neck * 1.12 + (sm ? 8 : 15), apart = Math.max(0, (width(ctx, "20", lab, 800) + (sm ? 3 : 5) - 4 * cm) / 2); FRETS.forEach((L, i) => txt(ctx, i ? `${L}` : `${L} cm`, sx(BRIDGE - L) + (i ? [0, 0, -apart, -apart, apart][i - 1] : (sm ? 5 : 8)), ly, { size: lab, align: "center", weight: i === fretOf(s) ? 800 : 600, halo: GROUND.pitch }));
  ink(ctx, box(sx(BRIDGE), sy - 2.6 * cm, 1.4 * cm, 5.2 * cm, 2), "#6b3a22", sm ? 1.2 : 2);
  // the string: only the part between finger and bridge shakes
  const L = FRETS[fretOf(s)], a = sx(BRIDGE - L), e = sx(BRIDGE), tw = sm ? 1.7 : 2.8;
  line(ctx, SHELL, tw + 1.6, sx(-8), sy, a, sy); line(ctx, INK, tw, sx(-8), sy, a, sy);
  const pull = held?.moved ? held.level : 0;
  if (pull) { const y = sy + pull * lev; line(ctx, SHELL, tw + 1.6, a, sy, sx(PLUCK), y); line(ctx, SHELL, tw + 1.6, sx(PLUCK), y, e, sy); line(ctx, INK, tw, a, sy, sx(PLUCK), y); line(ctx, INK, tw, sx(PLUCK), y, e, sy); }
  else {
    const A = still0 ? 0 : run.rec.amp * cm * 0.62 * clamp((run.stop - run.t) / 0.012, 0, 1), y1 = A * Math.sin(TAU * (run?.rec.f ?? 0) * (run?.t ?? 0));
    if (A > 0.4) { ctx.fillStyle = "rgba(255,250,240,.5)"; ctx.beginPath(); for (let i = 0; i <= 30; i++) ctx.lineTo(a + ((e - a) * i) / 30, sy - A * Math.sin((Math.PI * i) / 30)); for (let i = 30; i >= 0; i--) ctx.lineTo(a + ((e - a) * i) / 30, sy + A * Math.sin((Math.PI * i) / 30)); ctx.fill(); }
    for (const [c, w] of [[SHELL, tw + 1.6], [INK, tw]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (let i = 0; i <= 40; i++) ctx.lineTo(a + ((e - a) * i) / 40, sy - y1 * Math.sin((Math.PI * i) / 40)); ctx.stroke(); }
  }
  // how far it is pulled = amplitude, in squares
  const px = sx(PLUCK), py = sy + (pull ? pull * lev : 0), open = canChange(s, "pull"), show = held || !run || run.mute;
  if (open || held) for (let i = 1; i <= SQUARES; i++) notch(ctx, sm, px + (sm ? 21 : 40), sy + i * lev, lev * 0.46, i, i === (pull || s.pull));
  if (show) { ink(ctx, ring(px, py, sm ? 6 : 10), SON, sm ? 1.3 : 2, 0); if (!held && !locked(s)) { const b = 3 * Math.sin(s._clock * 3); line(ctx, SON, sm ? 2 : 3.2, px, sy + (sm ? 10 : 17), px, sy + (sm ? 20 : 34) + b); zig(ctx, SON, sm ? 2 : 3.2, px - (sm ? 4 : 7), sy + (sm ? 16 : 27) + b, px, sy + (sm ? 20 : 34) + b, px + (sm ? 4 : 7), sy + (sm ? 16 : 27) + b); } }
  // the finger
  const fx = s._drag?.kind === "finger" ? s._drag.x : sx(BRIDGE - FRETS[0] + s._fcm) - (fretOf(s) ? 0 : Math.max(5.5 * cm, sm ? 18 : 42)), hk = sm ? 0.62 : 1.15, off = fretOf(s) === 0 && s._drag?.kind !== "finger";
  pin(ctx, fx - 2 * hk, sy + (off ? 9 : 4) * hk + 24 * hk + (sm ? 8 : 12) * (off ? 1 : 0), hk, hand);
  if (!locked(s) && !s._run) { const w = sm ? 13 : 26, y = sy + 62 * hk; if (y < g.scope.y - 6) { line(ctx, SON, sm ? 1.8 : 3, fx - w, y, fx + w, y); for (const q of [-1, 1]) zig(ctx, SON, sm ? 1.8 : 3, fx + q * (w - 5), y - 4, fx + q * w, y, fx + q * (w - 5), y + 4); } }
}
function lutePictures(s) {
  const run = s._run?.kind === "sound" ? s._run : null, last = run ? { ...run.rec, upto: Math.min(run.t, TAPE) } : s._shown.at(-1), all = !locked(s);
  const curves = [];
  if (s.job === "match") curves.push({ ...goalSound(s), color: SON, dash: true, name: "Nhắt (chép theo)" });
  else if (s.part === 1) curves.push({ f: NOTE, amp: 3, color: SON, dash: true, name: "nốt của Chuột Cống" });
  else { const before = run ? s._shown.at(-1) : s._shown.at(-2); if (before) curves.push({ ...before, color: SON, dash: true, thin: true, name: `lần trước: dây ${before.len} cm` }); }
  if (last) curves.push({ ...last, color: INK, name: s.job === "pitch" && !s.part ? `lần này: dây ${last.len} cm` : "em" });
  return [curves, { counted: all ? last : s.job === "pitch" && s.part === 1 ? { f: NOTE } : null }];
}
function drawString(ctx, s, g) { scope(ctx, s, g, ...lutePictures(s)); drawLute(ctx, s, g); }

// ---------- job 4: two drums ----------
const PLACES4 = s => (s.part ? { big: { x: 100, r: 45, h: 66, m: 30, dir: 1 }, small: { x: 204, r: 25, h: 44, m: 262, dir: -1 } } : { small: { x: 150, r: 38, h: 58, m: 74, dir: 1 } });
const LIFT = 9;
function drawDrums(ctx, s, g) {
  const { dx, dy, dk, small: sm } = g, run = s._run?.kind === "sound" ? s._run : null;
  const before = s.part ? s._shown.filter(r => r.drum !== (run?.rec.drum ?? s._shown.at(-1)?.drum)).at(-1) : run ? s._shown.at(-1) : s._shown.at(-2), now = run ? { ...run.rec, upto: Math.min(run.t, TAPE) } : s._shown.at(-1);
  const name = (r, w) => (s.part ? DRUMS[r.drum].name : `${w}: mức ${r.amp}`), curves = [];
  if (before) curves.push({ ...before, color: SON, dash: true, name: name(before, "lần trước") }); if (now) curves.push({ ...now, color: INK, name: name(now, "lần này") });
  scope(ctx, s, g, curves, { counted: now });
  for (const [id, d] of Object.entries(PLACES4(s))) {
    const mine = drumOf(s) === id, hitting = mine && s._strike < 0.35, hit = hitting ? Math.sin((Math.PI * s._strike) / 0.35) : 0, top = d.h + 8, power = mine ? s.power : 1, tipV = (top + 5 + power * LIFT) * (1 - hit) + (top + 2) * hit, tipU = d.x + d.dir * -4, hu = d.x - d.dir * (d.r + 13), hv = tipV + 7;
    const live = run && run.rec.drum === id && !run.mute ? run : null, A = live ? live.rec.amp * 1.5 * clamp((live.stop - live.t) / 0.012, 0, 1) : 0, m = A * Math.sin(TAU * DRUMS[id].f * (live?.t ?? 0));
    pin(ctx, dx(d.m), dy(2), [d.dir * dk, dk], q => mouse(q, { robe: id === "big" ? CHAM : s.part ? SON : LA, sash: id === "big" ? SHELL : HOE, fur: id === "big" ? "#5f6b6d" : "#c9a066", c: s._clock + d.x }));
    pin(ctx, dx(d.x), dy(4), dk, q => {
      const r = d.r, e = r * 0.27, H = d.h;
      for (const x of [-r * 0.6, r * 0.6]) ink(q, box(x - 3, -10, 6, 12, 1), EARTH, 1.6);
      ink(q, `M${-r} ${-H - 3} C${-r * 1.2} ${-H * 0.7} ${-r * 1.2} ${-H * 0.3} ${-r * 0.92} -6 C${-r * 0.5} ${e * 0.7} ${r * 0.5} ${e * 0.7} ${r * 0.92} -6 C${r * 1.2} ${-H * 0.3} ${r * 1.2} ${-H * 0.7} ${r} ${-H - 3} Z`, SON, 2.2);
      q.strokeStyle = HOE; q.lineWidth = 2.4; for (const v of [-H + 5, -10]) { q.beginPath(); q.moveTo(-r * 1.05, v); q.quadraticCurveTo(0, v + e * 1.7, r * 1.05, v); q.stroke(); }
      const c = -H * 0.42; ink(q, ring(0, c + 3, r * 0.36, r * 0.36), HOE, 1.6); q.fillStyle = SON; oval(q, 0, c + 3, r * 0.17); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; line(q, HOE, 2, Math.cos(a) * r * 0.45, c + 3 + Math.sin(a) * r * 0.45, Math.cos(a) * r * 0.56, c + 3 + Math.sin(a) * r * 0.56); }
      ink(q, ring(0, -H - 4, r, e), "#f7e2b4", 2.2);
      q.strokeStyle = INK; q.lineWidth = 1.2; q.beginPath(); q.ellipse(0, -H - 4 - m * 0.55, r * 0.62, e * 0.6, 0, 0, TAU); q.stroke(); q.fillStyle = EARTH; oval(q, 0, -H - 4 - m, r * 0.26, e * 0.3);
      if (A > 0.4) { q.setLineDash([2.5, 2.5]); q.strokeStyle = CHAM; q.lineWidth = 1.2; for (const w of [-1, 1]) { q.beginPath(); q.moveTo(-r * 0.86, -H - 4); q.quadraticCurveTo(0, -H - 4 - w * A * 2, r * 0.86, -H - 4); q.stroke(); } q.setLineDash([]); }
    });
    if (live) { arcs(ctx, dx(d.x), dy(d.h + 6), (d.r + 8) * dk, d.dir, live.rec.amp / SQUARES, s._clock, 0.45); }
    limb(ctx, id === "big" ? CHAM : s.part ? SON : LA, 7 * dk, dx(d.m + d.dir * 3), dy(50), dx(d.m + d.dir * 13), dy(52), dx(hu), dy(hv));
    stick(ctx, dx(hu), dy(hv), dx(tipU), dy(tipV), dk * 0.95, mine ? SON : HONG); ink(ctx, ring(dx(hu), dy(hv), 4.8 * dk), "#f7d3ae", 1.6);
    if (mine) { s._tip = { x: dx(tipU), y: dy(tipV) }; const lx = tipU + d.dir * (sm ? 17 : 15); for (let i = 1; i <= SQUARES; i++) notch(ctx, sm, dx(lx), dy(top + 5 + i * LIFT), 4.6 * dk, i, i === s.power);
      if (!locked(s) && !run && !s._drag) { const x = dx(tipU), y = dy(tipV) - (sm ? 10 : 18) - 2 * Math.sin(s._clock * 3), q = sm ? 4 : 7; zig(ctx, SON, sm ? 2 : 3.2, x - q, y, x, y - q, x + q, y); } }
    if (s.part) tag(ctx, g, DRUMS[id].name, dx(d.x), dy(6), { size: sm ? 9 : 14 });
  }
  if (!s.part) tag(ctx, g, "mức đánh", dx(PLACES4(s).small.x + (sm ? 54 : 38)), dy(58 + 13 + 5 * LIFT), { size: sm ? 8.5 : 13 });
}

// ---------- job 6: the bell in the jar, and the race ----------
const HANDLE = s => 118 + 46 * unit(s._lift);
function drawJar(ctx, s, g) {
  const { X, Y, k } = g, sm = g.small, air = s._air, level = heard(s.strokes), beatT = (s._clock * 1.5) % 1, swing = Math.sin(TAU * s._clock * 1.5), knock = Math.max(0, 1 - beatT * 3);
  pin(ctx, X(46), Y(20), 1.05 * k, q => cat(q, { c: s._clock, ear: level ? swing * 0.3 : 0, glad: level > 1 }));
  // table, plate, jar
  pin(ctx, X(0), Y(0), k, q => {
    ink(q, box(98, -38, 226, 14, 3), "#7c4327", 2.2); for (const x of [112, 304]) ink(q, box(x, -24, 9, 22, 1), "#7c4327", 2);
    ink(q, box(108, -46, 112, 8, 3), SLATE, 2);
    ink(q, box(216, -45, 44, 5, 2), SLATE, 1.6); // the pipe
    q.fillStyle = "rgba(255,253,244,.55)"; const jar = P("M116 -46 L116 -150 C116 -188 140 -200 164 -200 C188 -200 212 -188 212 -150 L212 -46 Z"); q.fill(jar);
    q.save(); q.clip(jar);
    const n = Math.round(150 * air); q.fillStyle = CHAM;
    for (let i = 0; i < n; i++) { const x = 120 + ((rnd(i, 31) * 88 + s._clock * (rnd(i, 32) - 0.5) * 9) % 88 + 88) % 88, y = -52 - ((rnd(i, 33) * 142 + s._clock * (rnd(i, 34) - 0.5) * 9) % 142 + 142) % 142; oval(q, x, y, sm ? 1.5 : 1.7); }
    q.restore();
    line(q, INK, 2, 164, -198, 164, -166); ink(q, ring(164, -200, 6, 4), SON, 1.8);
    // bell and hammer
    ink(q, "M144 -118 C150 -126 148 -160 164 -163 C180 -160 178 -126 184 -118 Z", HOE, 2.2); line(q, EARTH, 2, 149, -128, 179, -128); ink(q, ring(164, -166, 4), HOE, 1.8);
    q.save(); q.translate(196, -92); q.rotate(-0.62 - 0.34 * Math.cos(TAU * s._clock * 1.5)); limb(q, EARTH, 2.4, 0, 0, 0, -28); ink(q, ring(0, -31, 5.4), SON, 1.8); q.restore(); ink(q, box(190, -94, 12, 48, 2), SLATE, 1.8);
    ink(q, jar, null, 2.8); q.globalAlpha = 0.8; line(q, SHELL, 3.6, 126, -60, 126, -148, 138, -180); q.globalAlpha = 1;
  });
  for (let i = 0; i < 3; i++) { const q = 26 + i * 9 + knock * 3; if (air > 0.04) { ctx.globalAlpha = clamp(air * 1.4, 0, 1) * (0.35 + 0.4 * knock); ctx.strokeStyle = CHAM; ctx.lineWidth = 2 * k * 0.6; ctx.beginPath(); ctx.arc(X(164), Y(138), q * k, Math.PI - 0.55, Math.PI + 0.55); ctx.stroke(); ctx.globalAlpha = 1; } }
  for (let i = 0; i < level + (level === 3 ? 1 : 0); i++) { ctx.globalAlpha = 0.4 + 0.45 * knock; ctx.strokeStyle = CHAM; ctx.lineWidth = 1.5 * k; ctx.beginPath(); ctx.arc(X(140), Y(122), (34 + i * 9) * k, Math.PI - 0.45, Math.PI + 0.45); ctx.stroke(); ctx.globalAlpha = 1; }
  // the pump
  const hv = s._drag?.kind === "pump" ? 118 + s._drag.lift * 46 : HANDLE(s);
  pin(ctx, X(0), Y(0), k, q => {
    ink(q, box(281, -hv, 6, hv - 58, 2), SLATE, 1.8); ink(q, box(258, -106, 52, 68, 4), "#cf8d3c", 2.2); for (const y of [-98, -50]) line(q, INK, 1.4, 260, y, 308, y);
    ink(q, box(260, -hv - 7, 48, 12, 6), SON, 2.2);
  });
  if (!locked(s) && s._drag?.kind !== "pump" && s.strokes < STROKES.max) { const x = X(284), y = Y(hv + 15) - 2 * Math.sin(s._clock * 3), q = 5 * k * (sm ? 1 : 0.9); zig(ctx, SON, sm ? 2 : 3.2, x - q, y, x, y - q, x + q, y); line(ctx, SON, sm ? 2 : 3.2, x, y - q, x, y + q); }
  tag(ctx, g, "bơm hút", X(284), Y(72), { size: sm ? 9 : 14 });
  // gauge and what the cat hears
  const gx = X(sm ? 268 : 270), gy = Math.max(g.top + (sm ? 12 : 20), Y(208)); tag(ctx, g, `không khí trong lọ: ${num(airLeft(s.strokes) * 100, 1)}%`, gx, gy, { size: sm ? 9 : 14 });
  const mx = X(50), my = Y(150); tag(ctx, g, sm && !level ? HEARD[level] : `Mèo nghe: ${HEARD[level]}`, mx, my, { size: sm ? 9.5 : 15, fill: level ? HOE : "#d9d3c4" });
  for (let i = 0; i < 3; i++) { const h = (5 + i * 4) * k; ink(ctx, box(X(34 + i * 11), my - 13 * k - h, 8 * k, h, 1), i < level ? CHAM : SHELL, sm ? 1 : 1.6, 0); }
}
const TRACK = { x0: 70, x1: 268, rows: { air: 172, steel: 112, water: 52 }, h: 40 };
function drawRace(ctx, s, g) {
  const { X, Y, k } = g, sm = g.small, run = s._run?.kind === "race" ? s._run : null, t = run ? run.t : -1, W = TRACK.x1 - TRACK.x0, m2u = m => TRACK.x0 + (m / LANE) * W;
  // the iron plate that touches all three
  for (const id of ["air", "steel", "water"]) {
    const v = TRACK.rows[id], y = Y(v + TRACK.h / 2), h = TRACK.h * k, x = X(TRACK.x0), w = W * k;
    ink(ctx, box(x, y, w, h, id === "steel" ? 2 : 5 * k), { air: "#fdf7e6", steel: "#aab6ba", water: "#8fc0cf" }[id], sm ? 1.6 : 2.6);
    ctx.save(); ctx.beginPath(); ctx.rect(x + 1, y + 1, w - 2, h - 2); ctx.clip();
    const front = run ? raceAt(id, t) : -1, step = { air: 13, water: 7.6, steel: 6.2 }[id], push = id === "air" ? 3.4 : 1.8;
    for (let c = 0; c * step < W + 4; c++) for (let r = 0; r * step < TRACK.h; r++) {
      let u = c * step + 3, q = r * step + 3; if (id === "air") { u += (rnd(c, r) - 0.5) * 9; q += (rnd(r, c + 9) - 0.5) * 9; } else if (id === "water") { u += (rnd(c, r) - 0.5) * 3.6; q += (rnd(r, c) - 0.5) * 3.6; }
      const from = u - (front / LANE) * W, dx = front >= 0 && t < raceTime(id) * 1.06 ? push * Math.exp(-((from / 7) ** 2)) : 0;
      ctx.fillStyle = id === "air" ? CHAM : id === "water" ? "#1f5670" : "#46565c"; oval(ctx, x + (u + dx) * k, y + q * k, (id === "steel" ? 1.9 : 1.7) * k * (sm ? 1.05 : 1));
      if (id === "steel" && c) line(ctx, "rgba(70,86,92,.4)", 0.8 * k, x + (u - step) * k, y + q * k, x + u * k, y + q * k);
    }
    ctx.restore();
    if (front >= 0 && front < LANE) { const px = X(m2u(front)); line(ctx, SON, sm ? 2.4 : 4, px, y + 2, px, y + h - 2); ctx.fillStyle = SON; ctx.beginPath(); ctx.moveTo(px + 9 * k, y + h / 2); ctx.lineTo(px, y + h / 2 - 5 * k); ctx.lineTo(px, y + h / 2 + 5 * k); ctx.fill(); }
    const there = run && t >= raceTime(id), text = { air: "không khí", steel: "thép", water: "nước" }[id] + (there ? `: ${num(raceTime(id), 4)} giây, khoảng ${num(MEDIA[id].speed, 0)} m/s` : "");
    tag(ctx, g, text, X(there ? 169 : 100), y - (sm ? 0 : 1), { size: sm ? 9.5 : 15, fill: there ? HOE : SHELL });
    // a small mouse listens at the far end
    const up = there ? Math.max(0, 1 - ((t - raceTime(id)) * SLOW.path) / 0.6) : 0;
    pin(ctx, X(300), Y(v - 34), [-0.6 * k, 0.6 * k], q => { q.translate(0, -8 * Math.sin(Math.PI * up)); mouse(q, { robe: { air: LA, steel: SON, water: CHAM }[id], c: s._clock + v }); });
    if (there) { ink(ctx, ring(X(322), y + 7 * k, 6.6 * k), HOE, 1.6, 0); txt(ctx, String({ steel: 1, water: 2, air: 3 }[id]), X(322), y + 7 * k + 0.5, { size: 9.5 * k, align: "center", weight: 800 }); }
  }
  const hit = Math.sin(Math.PI * clamp(s._strike / 0.35, 0, 1)), back = s._drag?.kind === "hammer" ? s._drag.back : 0.35;
  ink(ctx, box(X(60), Y(196), 9 * k, 168 * k, 2), "#5c686c", 2.2);
  pin(ctx, X(26), Y(66), k, q => { q.rotate((-0.62 * back / 0.35) * (1 - hit) * 0.6 + 0.1 * hit); limb(q, EARTH, 4.5, 0, 0, 8, -44); q.translate(8 + 14 * hit, -50); ink(q, box(-10, -9, 26, 18, 3), SLATE, 2.2); });
  s._tip = { x: X(28), y: Y(112) };
  if (!run && !locked(s) && !s._drag) { const x = X(30), y = Y(142) - 2, q = 5 * k; zig(ctx, SON, sm ? 2 : 3.2, x + q, y - q, x - q * 0.4, y, x + q, y + q); }
  txt(ctx, sm ? "cả ba đường dài 3,4 m" : "cả ba đường cùng dài 3,4 m", X(169), Y(18), { size: sm ? 9.5 : 15, align: "center", weight: 700, halo: SHELL });
}

// ---------- the open bench: from one swing a second to a hundred thousand ----------
function ladder(g) { const sm = g.small, x = g.x0 + (sm ? 54 : 100), w = g.w - x - (sm ? 12 : 30), y = g.top + g.rh * (sm ? 0.44 : 0.42), h = g.bottom - y - (sm ? 26 : 46); return { x, w, y, h, X: f => x + (clamp(Math.log10(f), 0, 5.1) / 5.1) * w, F: px => clamp(((px - x) / w) * 5.1, 0.5, 5) }; }
function drawFree(ctx, s, g) {
  const sm = g.small, f = frequency(s), t = s._clock, amp = s.amplitude / 10, cy = g.top + (sm ? 6 : 14), ch = g.rh * 0.42 - (sm ? 24 : 44), x0 = g.x0 + (sm ? 40 : 96), w = g.w - x0 - (sm ? 8 : 24), per = w / 3, xi = per * 0.13 * amp, phase = TAU * BENCH_HZ * t;
  ctx.fillStyle = { air: "#fdf7e6", water: "#b9dbe2", steel: "#c6ced0" }[s.medium]; ctx.fillRect(x0, cy, w, ch); ctx.strokeStyle = INK; ctx.lineWidth = sm ? 1.4 : 2.4; ctx.strokeRect(x0, cy, w, ch);
  ctx.save(); ctx.beginPath(); ctx.rect(x0, cy, w, ch); ctx.clip(); const step = sm ? 9 : 15; ctx.fillStyle = CHAM;
  for (let r = 0; r * step < ch; r++) for (let c = -1; c * step < w + step; c++) { const x = c * step + (r % 2 ? step / 2 : 0); oval(ctx, x0 + x + xi * displacement(x / per, phase), cy + r * step + step / 2, sm ? 1.6 : 2.7); }
  const bx = Math.round((0.5 * per) / step) * step, bv = cy + Math.floor(ch / step / 2) * step + step / 2; ink(ctx, ring(x0 + bx + xi * displacement(bx / per, phase), bv, sm ? 4 : 6.5), SON, sm ? 1.2 : 2, 0); ctx.restore();
  const m = xi * displacement(0, phase); pin(ctx, g.x0 + (sm ? 20 : 48), cy + ch / 2, ch / 100, q => { ink(q, box(-34, -22, 26, 44, 3), EARTH, 3); ink(q, `M-8 -20 L${22 + m / (ch / 100)} -42 L${22 + m / (ch / 100)} 42 L-8 20 Z`, SON, 3); });
  const yy = cy + ch - (sm ? 9 : 16), lam = wavelength(s), len = lam >= 1 ? `${num(lam, 1)} m` : lam >= 0.01 ? `${num(lam * 100, 1)} cm` : `${num(lam * 1000, 1)} mm`;
  const u = (((phase / TAU) % 1) + 1) % 1, xa = x0 + (u % 1) * per; zig(ctx, SON, sm ? 1.6 : 2.6, xa, yy - (sm ? 4 : 7), xa, yy, xa + per, yy, xa + per, yy - (sm ? 4 : 7)); tag(ctx, g, `λ = ${len}`, xa + per / 2, yy - (sm ? 1 : 2), { size: sm ? 9 : 14 });
  // who hears it
  const q = ladder(g), row = q.h / EAR_IDS.length, fx = q.X(f);
  for (const [a, b, c, name] of [[1, 20, "#d9d3c4", "hạ âm"], [20, 20000, "#dfe8bf", "người nghe được"], [20000, 10 ** 5.1, "#e8d3e0", "siêu âm"]]) { ctx.fillStyle = c; ctx.fillRect(q.X(a), q.y, q.X(b) - q.X(a), q.h); const nw = q.X(b) - q.X(a) - 4; txt(ctx, name, (q.X(a) + q.X(b)) / 2, q.y - (sm ? 7 : 13), { size: fitSize(ctx, name, nw, sm ? 9 : 14, 6.5), align: "center", weight: 800 }); }
  for (let d = 0; d <= 5; d++) { const x = q.X(10 ** d); line(ctx, "rgba(43,29,22,.4)", 1, x, q.y, x, q.y + q.h + 4); txt(ctx, num(10 ** d, 0), x - (d === 5 && sm ? 6 : 0), q.y + q.h + (sm ? 9 : 16), { size: sm ? 8.5 : 13, align: "center" }); }
  txt(ctx, "Hz", q.x - (sm ? 8 : 14), q.y + q.h + (sm ? 9 : 16), { size: sm ? 8.5 : 13, align: "right", weight: 800 });
  EAR_IDS.forEach((id, i) => { const e = EARS[id], on = hears(id, f), y = q.y + i * row, a = q.X(e.low), b = q.X(e.high); ink(ctx, box(a, y + row * 0.18, b - a, row * 0.64, row * 0.3), on ? HOE : "#c9bfae", sm ? 1.2 : 2); txt(ctx, `${e.name}${on ? " ✓" : ""}`, q.x - (sm ? 5 : 12), y + row / 2, { size: sm ? 10 : 16, align: "right", weight: on ? 800 : 600 }); const range = `${num(e.low, 0)} – ${num(e.high, 0)} Hz`; txt(ctx, range, (a + b) / 2, y + row / 2 + 0.5, { size: fitSize(ctx, range, b - a - 8, sm ? 9 : 14, 6), align: "center", weight: 700 }); });
  line(ctx, SON, sm ? 2.4 : 4, fx, q.y - 2, fx, q.y + q.h + 2); ink(ctx, ring(fx, q.y + q.h / 2, sm ? 10 : 15), SON, sm ? 1.6 : 2.4, 0); const a = sm ? 4 : 6; for (const v of [-1, 1]) zig(ctx, SHELL, sm ? 1.8 : 2.8, fx + v * a * 0.4, q.y + q.h / 2 - a * 0.7, fx + v * a * 1.2, q.y + q.h / 2, fx + v * a * 0.4, q.y + q.h / 2 + a * 0.7);
}
const SCENES = { source: (c, s, g) => (s.part ? drawFlute : drawGong)(c, s, g), carry: drawCarry, pitch: drawString, match: drawString, loud: drawDrums, path: (c, s, g) => (s.part ? drawRace : drawJar)(c, s, g), free: drawFree };

// ---------- the scroll of seals, the question, the answers ----------
const WATCH = {
  carry: "Nhìn hạt đỏ, rồi nhìn chỗ nén chạy về phía Mèo.", pitch: "Đếm số dao động đang hiện trên dao động kí.", match: "So nét liền với nét đứt: số dao động và biên độ.",
  loud: "Đếm số dao động, rồi xem đường lên xuống được mấy ô.", path: "Xem tiếng gõ qua đường nào tới trước.",
};
const SHOWN = s => s._msg || (s._run && !s._run.judged && WATCH[s.job]) || outcome(s, freshTries()).text;
function plate(ctx, s, g, b, shift = 0) {
  const sm = g.small, hot = s._hover === b.id && !b.off; ctx.save(); ctx.translate(shift, 0); ctx.globalAlpha = b.off ? 0.55 : 1;
  ctx.fillStyle = INK; rr(ctx, b.x + 1, b.y + (sm ? 2 : 3), b.w, b.h, sm ? 6 : 9); ctx.fill();
  ctx.fillStyle = b.red ? (hot ? "#d8463b" : SON) : hot ? "#ffd06a" : b.guess ? HOE : "#f9dc9c"; rr(ctx, b.x, b.y, b.w, b.h, sm ? 6 : 9); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = sm ? 1.4 : 2.2; ctx.stroke();
  block(ctx, b.label, b.x + (sm ? 3 : 8), b.y + 1, b.w - (sm ? 6 : 16), b.h - 2, { size: sm ? 10.5 : 16, min: 7, lead: 1.1, weight: 700, color: b.red ? SHELL : INK, align: "center", middle: true }); ctx.restore();
}
function drawHeader(ctx, s, g, list) {
  const sm = g.small, { x, y, w, h } = g.card, j = JOBS[s.job], tx = x + (sm ? 7 : 16), tw = w - (sm ? 14 : 32);
  ctx.fillStyle = PAPER; ctx.fillRect(x, y, w, h); ctx.strokeStyle = INK; ctx.lineWidth = sm ? 1.8 : 3; ctx.strokeRect(x, y, w, h); ctx.strokeStyle = SON; ctx.lineWidth = sm ? 0.8 : 1.4; ctx.strokeRect(x + (sm ? 2.5 : 5), y + (sm ? 2.5 : 5), w - (sm ? 5 : 10), h - (sm ? 5 : 10));
  for (const b of list) {
    if (b.seal) {
      const on = b.job === s.job, won = b.n > 0 && jobDone(s, b.job), cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = b.w / 2;
      pin(ctx, cx, cy, 1, q => { q.rotate(b.n % 2 ? -0.05 : 0.05); ink(q, box(-r, -r, 2 * r, 2 * r, r * 0.22), on ? HOE : s._hover === b.id ? "#e87a5e" : "#f3dcae", sm ? 1.4 : 2.2); q.strokeStyle = on ? INK : SON; q.lineWidth = sm ? 0.8 : 1.4; q.strokeRect(-r * 0.78, -r * 0.78, r * 1.56, r * 1.56);
        if (b.n) txt(q, String(b.n), 0, 1, { size: r * 1.1, align: "center", weight: 800, color: on ? INK : "#8f2219" }); else { const c = on ? INK : "#8f2219"; for (const [v, a, e] of [[-0.42, -0.1, 0.5], [0, -0.5, 0.5], [0.42, -0.5, 0.15]]) line(q, c, r * 0.16, a * r, v * r, e * r, v * r); } });
      if (won) { ctx.fillStyle = LA; oval(ctx, cx + r * 0.8, cy - r * 0.8, r * 0.42); zig(ctx, SHELL, sm ? 1.4 : 2.4, cx + r * 0.6, cy - r * 0.8, cx + r * 0.75, cy - r * 0.62, cx + r * 1.02, cy - r); }
    }
    if (b.sound) { const cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = b.w / 2; ctx.fillStyle = s._sound ? HOE : s._hover === "sound" ? "#d9c7a4" : "#c9b795"; oval(ctx, cx, cy, r); ctx.strokeStyle = INK; ctx.lineWidth = sm ? 1.4 : 2.2; ctx.stroke(); speaker(ctx, cx - r * 0.08, cy - (sm ? 0 : r * 0.16), r * (sm ? 0.6 : 0.5), INK, s._sound); if (!sm) txt(ctx, s._sound ? "bật" : "tắt", cx, cy + r * 0.62, { size: 11, align: "center", weight: 800 }); }
  }
  const parts = j.parts.length, title = `${j.n ? `${j.n}. ` : ""}${j.title}${parts > 1 ? ` (${s.part + 1}/${parts})` : ""}`, extra = j.extra ? "Mở rộng" : "Lớp 7", ew = width(ctx, extra, sm ? 8.5 : 12.5, 800) + (sm ? 8 : 14), cy = y + (sm ? 13 : 23), ts = fitSize(ctx, title, tw - ew - 10, sm ? 13 : 21, 8, 800);
  txt(ctx, title, tx, cy, { size: ts, color: "#a52a22", weight: 800 });
  ctx.fillStyle = j.extra ? "#e3d3ea" : "#dbe6b8"; const ex = x + w - ew - (sm ? 7 : 14); rr(ctx, ex, cy - (sm ? 7 : 10), ew, sm ? 13 : 20, 4); ctx.fill(); txt(ctx, extra, ex + ew / 2, cy, { size: sm ? 8.5 : 12.5, align: "center", weight: 800 });
  const y0 = y + (sm ? 21 : 38), pills = list.filter(b => b.guess);
  if (s.job === "free") return block(ctx, describe(s), tx, y0, tw, h - (sm ? 26 : 50), { size: sm ? 12 : 18.5, min: 9, middle: true });
  if (pills.length) {
    block(ctx, partOf(s).ask, tx, y0, tw, pills[0].y - y0 - (sm ? 1 : 4), { size: sm ? 12 : 18, min: 9, middle: true });
    const nud = s._nudge > 0 ? Math.sin(s._nudge * 26) * 5 * s._nudge : 0; for (const b of pills) plate(ctx, s, g, b, nud); return;
  }
  const good = s._msg && s._tone === "good", rowH = sm ? 22 : 34, low = y + h - rowH - (sm ? 5 : 13);
  block(ctx, SHOWN(s), tx, y0, tw, low - y0, { size: sm ? 11.5 : 17, min: sm ? 8 : 12, color: good ? "#2f5a25" : INK, middle: true, lead: sm ? 1.2 : 1.27 });
  const chosen = partOf(s).options[PATHS.indexOf(s.guess)] ?? "", right = s._verdict === "right", chip = s._verdict ? `${right ? "Em đoán đúng" : "Chưa đúng"}: ${chosen}` : `Em đoán: ${chosen}`;
  const stop = Math.min(x + w - (sm ? 5 : 14), ...list.filter(b => b.id === "next" || b.id === "again").map(b => b.x - (sm ? 4 : 10))), cw = stop - tx, my = y + h - (sm ? 15 : 27);
  if (cw > 40) {
    const want = Math.min(cw, width(ctx, chip, sm ? 10 : 14.5, 700) + (sm ? 26 : 46)); ctx.fillStyle = !s._verdict ? "#ecdcb9" : right ? "#dbe6b8" : "#f6cfc0"; rr(ctx, tx - 2, my - rowH / 2, want, rowH, 5); ctx.fill();
    const mx = tx + (sm ? 9 : 16), q = sm ? 4 : 6.5; if (!s._verdict) txt(ctx, "?", mx, my + 0.5, { size: sm ? 11 : 17, weight: 800, align: "center", color: SON }); else if (right) zig(ctx, "#2f5a25", sm ? 1.8 : 3, mx - q * 0.8, my, mx - q * 0.2, my + q * 0.6, mx + q * 0.9, my - q * 0.6); else { line(ctx, SON, sm ? 1.8 : 3, mx - q * 0.6, my - q * 0.6, mx + q * 0.6, my + q * 0.6); line(ctx, SON, sm ? 1.8 : 3, mx - q * 0.6, my + q * 0.6, mx + q * 0.6, my - q * 0.6); }
    block(ctx, chip, tx + (sm ? 17 : 31), my - rowH / 2 + 1, want - (sm ? 21 : 38), rowH - 2, { size: sm ? 10 : 14.5, min: 7, lead: 1.08, weight: 700, middle: true });
  }
}
function footnote(s, sm) {
  if (s._note) return s._note;
  if (s._sound && s.job !== "free") return sm ? "Tiếng nghe được là thật. Đeo tai nghe: để âm lượng vừa phải." : "Tiếng nghe được chạy đúng tốc độ thật, chỉ có hình là quay chậm. Đeo tai nghe thì để âm lượng vừa phải.";
  switch (s.job) {
    case "source": return s.part ? (sm ? "Phim chậm 400 lần; ống phóng to, độ lắc vẽ to hơn thật." : "Phim quay chậm 400 lần. Ống sáo được cắt đôi và phóng to; hạt không khí và độ lắc của hạt vẽ to hơn thật rất nhiều.") : sm ? "Phim quay chậm 400 lần; độ rung vẽ to hơn thật." : "Phim quay chậm 400 lần: chiêng này dao động 300 lần mỗi giây, mắt không kịp thấy. Độ rung vẽ to hơn thật.";
    case "carry": return sm ? "Phim chậm 400 lần. Trống cách Mèo 3,4 m. Hạt và độ lắc vẽ to lên." : "Phim quay chậm 400 lần. Từ trống tới tai Mèo là 3,4 m. Hạt không khí và độ lắc của hạt vẽ to hơn thật rất nhiều.";
    case "pitch": case "match": return sm ? "Phim chậm 250 lần. Số cạnh phím: phần dây dao động (cm)." : "Phim quay chậm 250 lần. Số cạnh phím là chiều dài phần dây dao động (cm); độ rung của dây vẽ to hơn thật. Số liệu minh hoạ.";
    case "loud": return sm ? "Phim chậm 250 lần. Độ rung vẽ to hơn thật; số liệu minh hoạ." : "Phim quay chậm 250 lần. Độ rung của mặt trống vẽ to hơn thật; tần số của hai trống là số liệu minh hoạ.";
    case "path": return s.part ? (sm ? "Chậm 600 lần. Đừng bao giờ áp tai vào đường ray thật!" : "Phim quay chậm 600 lần, hạt vẽ to hơn thật. Đừng bao giờ áp tai vào đường ray thật để nghe tàu: rất nguy hiểm!") : sm ? "Hạt chỉ vẽ tượng trưng. Độ to ngoài lọ là gần đúng." : "Số hạt chỉ vẽ tượng trưng. Độ to mà Mèo nghe được là gần đúng: không khí càng loãng, âm truyền ra càng yếu.";
    default: { const f = benchSlow(frequency(s)), k = num(Number(f.toPrecision(2)), 1); return sm ? `Phim chậm khoảng ${k} lần. Khoảng nghe là số gần đúng.` : `Phim quay chậm khoảng ${k} lần; khoảng nghe của các loài là số gần đúng. λ (bước sóng) là phần mở rộng: khoảng cách giữa hai chỗ nén liền nhau.`; }
  }
}
function drawParty(ctx, s, g) {
  const p = s._party; if (!p || p.t > 2.2) return;
  for (let i = 0; i < (g.small ? 24 : 40); i++) {
    const a = -Math.PI * (0.12 + 0.76 * rnd(i, 1)), v = (g.small ? 130 : 290) * (0.5 + rnd(i, 2)), x = g.x0 + g.rw / 2 + Math.cos(a) * v * p.t, y = g.top + g.rh * 0.42 + Math.sin(a) * v * p.t + (g.small ? 130 : 260) * p.t * p.t;
    if (y < g.top || y > g.bottom || x < g.x0 + 4) continue;
    ctx.save(); ctx.globalAlpha = clamp(2.2 - p.t, 0, 1); ctx.translate(x, y); ctx.rotate(p.t * 3 + i); if (g.small) ctx.scale(0.65, 0.65); ink(ctx, "M0 -5 C5 -5 5 1 0 5 C-5 1 -5 -5 0 -5 Z", [SON, HOE, LA, CHAM, HONG][i % 5], 0.9, 0); ctx.restore();
  }
}

// ---------- what the learner does ----------
function wake(s) {
  if (s._ready) return;
  hush(); // reset or a restored state: whatever was playing belongs to the old one
  s._ready = true; s._clock = 0; s._told = {}; s._sound = false; begin(s);
}
/** A fresh look at the question on the stage. */
function begin(s) {
  s._note = "";
  s._film = 0; s._tries = freshTries(); s._msg = ""; s._verdict = ""; s._answered = s._passed = false; s._run = s._drag = s._party = null; s._strike = 9; s._dings = 0; s._lastDing = 0; s._hover = "";
  s._amp = sounding(s) ? 1 : 0; s._bit = s.bit; s._fcm = FRETS[0] - FRETS[fretOf(s)]; s._air = airLeft(s.strokes); s._lift = s.job === "source" && s.touch === "b" ? 1 : 0; s._hx = s._hy = undefined;
  s._shown = s.job === "match" ? [firstSound(s)] : []; // what the oscilloscope has drawn; in job 5 the learner's first sound is there from the start
}
function pickJob(s, id, part = 0) { wake(s); hush(); startJob(s, id, part); begin(s); }
function guessed(s, letter) {
  wake(s); if (s._answered || !PATHS.includes(letter)) return;
  choose(s, letter); s._tries = freshTries(); s._msg = s._note = ""; voiceSource(s);
}
const report = (s, api, key) => { api.sync(); api.emit("param", { key, value: s[key] }, "param"); };
/** Judge what is on the stage now, say why, and tell the host once. */
function judge(s, api) {
  if (locked(s) || s.job === "free") return;
  const r = outcome(s, s._tries), key = `${s.job}${s.part}`; s._note = ""; s._msg = r.text; s._tone = r.met ? "good" : "info";
  if (r.decides && !s._answered) {
    s._answered = true; const right = s.guess === partOf(s).right; s._verdict = right ? "right" : "wrong";
    if (right && !s._told[key] && !s.done.split(" ").includes(key)) api.emit("prediction-correct", { mission: JOBS[s.job].n, part: s.part + 1 }, "goal");
    s._told[key] = true; // one answer per question: guessing again after the solution does not count
  }
  if (r.met) {
    if (!s._passed) s._party = { t: 0 };
    s._passed = true; if (markDone(s)) api.emit("mission-done", { mission: JOBS[s.job].n }, "goal");
  }
  api.sync();
}
function touched(s, api) {
  wake(s); s._hx = s._hy = undefined; const on = sounding(s);
  if (s._amp < 0.5 && on) { s._strike = 0; s._film = 0; }
  api.emit("source-touched", { place: TOUCHES.indexOf(s.touch), sounding: on ? 1 : 0 }, "action");
  if (on) voiceSource(s); else hush();
  if (s.touch === "none") { s._msg = ""; api.sync(); } else judge(s, api);
}
function voiceSource(s) { if (s._sound && s.job === "source" && sounding(s)) s.part ? play("flute", sourceHz(s), 0.6, 2.5) : play("gong", sourceHz(s), 0.8, 5); }
/** Pluck, beat, strike the plate: start the slow film. */
function strike(s, api) {
  wake(s); if (locked(s)) return (s._nudge = 1);
  s._msg = ""; s._strike = 0; s._drag = null;
  if (s.job === "carry") { s._run = { kind: "beat", t: 0, end: carryEnd(s), power: s.power }; if (s._sound) play("drum", BEAT.f, s.power / SQUARES, 0.7); api.emit("drum-beaten", { power: s.power }, "action"); }
  else if (s.job === "path" && s.part === 1) { s._run = { kind: "race", t: 0, end: RACE_END }; if (s._sound) play("bell", 800, 0.6, 0.35); api.emit("plate-struck", {}, "action"); }
  else if (s.job === "pitch" || s.job === "match") {
    const rec = pluckOf(s); newSound(s, rec); if (s._sound) play("string", rec.f, rec.amp / SQUARES, 1.6);
    api.emit("string-plucked", { length: rec.len, frequency: rec.f, amplitude: rec.amp, swings: swings(rec.f) }, "result");
  } else if (s.job === "loud") {
    const rec = hitOf(s); newSound(s, rec); if (s._sound) play("drum", rec.f, rec.amp / SQUARES, 0.9);
    api.emit("drum-struck", { drum: rec.drum === "big" ? 2 : 1, frequency: rec.f, amplitude: rec.amp, swings: swings(rec.f) }, "result");
  }
  api.sync();
}
function newSound(s, rec) {
  if (s._run?.kind === "sound" && !s._run.judged) s._shown.push(s._run.rec);
  s._shown = s._shown.slice(-4); s._tries.sounds.push(rec); s._run = { kind: "sound", t: 0, end: TAPE, stop: TAPE * 3, rec };
}
function finish(s, api) {
  const run = s._run; run.judged = true;
  if (run.kind === "beat") { s._tries.beats.push({ power: run.power }); api.emit("beat-arrived", { power: run.power, distance: LANE, time: ARRIVE, bitPlace: s.bit, bitDrift: 0 }, "result"); }
  if (run.kind === "race") { s._tries.raced = true; api.emit("race-run", { steel: raceTime("steel"), water: raceTime("water"), air: raceTime("air") }, "result"); }
  if (run.kind === "sound") s._shown = [...s._shown.slice(-4)];
  judge(s, api);
}
/** Finger, peg, drum or strength changed: the old vibration ends, its picture stays. */
function altered(s) {
  wake(s); const run = s._run;
  if (run?.kind === "sound") { if (!run.judged) return void (run.mute = true); s._shown.push(run.rec); s._shown = s._shown.slice(-4); s._run = null; hush(); }
}
function pump(s, api) {
  wake(s); if (locked(s)) return (s._nudge = 1);
  s._lift = 1; s.strokes = Math.min(STROKES.max, s.strokes + 1); s._dings = 4; api.emit("air-pumped", { strokes: s.strokes, airLeft: airLeft(s.strokes) * 100 }, "action"); judge(s, api);
}
function valve(s, api) {
  wake(s); if (locked(s)) return (s._nudge = 1);
  s.strokes = 0; s._dings = 4; s._msg = "Không khí ùa vào lọ: Mèo lại nghe rõ tiếng chuông."; s._tone = "info"; api.emit("air-let-in", {}, "action"); api.sync();
}
function turnPeg(s, api) { wake(s); if (locked(s)) return (s._nudge = 1); altered(s); s.tight = !s.tight; report(s, api, "tight"); }
function sample(s, api) { const r = s.job === "match" ? goalSound(s) : { f: NOTE, amp: 3 }; play("string", r.f, r.amp / SQUARES, 1.6); api.emit("sample-heard", { frequency: r.f, amplitude: r.amp }, "action"); }
function switchSound(s, api) {
  wake(s);
  if (s._sound) { s._sound = false; hush(); api.emit("sound-off", {}, "action"); }
  else if (wired()) { s._sound = true; api.emit("sound-on", {}, "action"); voiceSource(s); if (s.job === "free") { if (playable(frequency(s))) tone(s); else s._note = "Loa chỉ phát từ 100 đến 2 000 Hz. Kéo vạch đỏ vào khoảng ấy rồi nghe thử."; } if (s.job === "path" && !s.part) s._dings = 4; }
  else s._note = "Trình duyệt này không phát được âm. Mọi việc vẫn làm được bằng mắt.";
  api.sync();
}
const tone = s => play("plain", frequency(s), 0.25 + 0.075 * s.amplitude, 2);
function listen(s, api) { if (ringing()) return hush(); if (!s._sound) switchSound(s, api); else tone(s); }
function goNext(s, api) { const n = nextStop(s); if (!n) return; const same = n[0] === s.job; pickJob(s, ...n); report(s, api, same ? "part" : "job"); }
function goAgain(s, api) { hush(); nextSong(s); s.guess = "none"; begin(s); report(s, api, "songNo"); }
function soundSet(s, api) { const f = frequency(s); api.emit("sound-set", { frequency: f, wavelength: wavelength(s), level: level(s), soundClass: soundClass(f), speed: speed(s) }, "result"); }
function press(s, api, b) {
  if (b.job) { pickJob(s, b.job); return report(s, api, "job"); }
  if (b.sound) return switchSound(s, api);
  if (b.guess) { guessed(s, b.guess); return report(s, api, "guess"); }
  if (b.off) { if (locked(s)) s._nudge = 1; return; }
  if (b.id === "next") return goNext(s, api);
  if (b.id === "again") return goAgain(s, api);
  if (b.id === "tight") return turnPeg(s, api);
  if (b.id === "sample") return sample(s, api);
  if (b.id === "act") return s.job === "path" && !s.part ? valve(s, api) : strike(s, api);
}

// ---------- hands ----------
function grab(s, g, p) {
  const sm = g.small, close = (x, y, r) => Math.hypot(p.x - x, p.y - y) <= r;
  if (p.y < g.top - 4 || p.x < g.x0) return null;
  if (s.job === "source") {
    const key = `source${s.part}`, [u, v] = s.touch === "none" ? HOME[key] : ZONES[key][s.touch], x = g.X(u), y = g.Y(v) + (sm ? 6 : 14);
    if (close(x, y, sm ? 34 : 34 * g.k)) return { kind: "hand", ox: g.X(u) - p.x, oy: g.Y(v) - p.y };
    const z = zoneAt(g, key, p); return z ? { kind: "place", id: z } : null; // a tap on a place sends the hand there
  }
  if (s.job === "carry") {
    if (s._tip && (close(s._tip.x, s._tip.y, sm ? 24 : 34) || close(g.X(WRIST[0]), g.Y(WRIST[1]), sm ? 20 : 30))) return { kind: "stick" };
    for (let i = 1; i <= SQUARES; i++) { const q = cocked(i); if (close(g.X(WRIST[0] + 63 * Math.cos(q)), g.Y(WRIST[1] + 63 * Math.sin(q)), sm ? 9 : 6 * g.k)) return { kind: "stick" }; }
    if (canChange(s, "bit") && !s._run && close(g.X(laneU(s.bit)), g.Y((LANE_V[0] + LANE_V[1]) / 2), sm ? 24 : 32)) return { kind: "bit", ox: g.X(laneU(s.bit)) - p.x };
    return null;
  }
  if (s.job === "pitch" || s.job === "match") {
    if (p.y > g.scope.y - 4) return null;
    if (p.x > g.sx(44) && p.x < g.sx(66) && Math.abs(p.y - g.sy) < Math.max(sm ? 34 : 60, 9 * g.cm)) return { kind: "pluck", level: s.pull };
    if (p.x > g.sx(-14) && p.x <= g.sx(44) && p.y > g.sy - (sm ? 26 : 50)) return { kind: "finger" };
    return null;
  }
  if (s.job === "loud") {
    if (p.y > g.scope.y - 4) return null;
    for (const [id, d] of Object.entries(PLACES4(s))) if (Math.abs(p.x - g.dx(d.x + d.dir * 2)) < Math.max((d.r + 22) * g.dk, 30) && p.y > g.upper.y - 6) return { kind: "drumstick", id };
    return null;
  }
  if (s.job === "path") {
    if (s.part) return close(s._tip?.x ?? -99, s._tip?.y ?? -99, sm ? 34 : 60) || (p.x < g.X(TRACK.x0) && p.y > g.Y(150) && p.y < g.Y(50)) ? { kind: "hammer", back: 0.35 } : null;
    return Math.abs(p.x - g.X(284)) < Math.max(34, 34 * g.k) && p.y > g.Y(190) && p.y < g.Y(60) ? { kind: "pump", lift: 0 } : null;
  }
  const q = ladder(g); return p.y > q.y - 14 && p.x > q.x - 10 ? { kind: "marker" } : null;
}
function drag(s, api, g, p) {
  const d = s._drag, set = (key, value) => { if (s[key] !== value) { altered(s); s[key] = value; api.sync(); } };
  if (d.kind === "hand") { d.x = p.x + d.ox; d.y = p.y + d.oy; }
  if (d.kind === "stick") { s.power = snap(powerAt(s, g, p), FORCE); api.sync(); }
  if (d.kind === "bit") { set("bit", snap(((g.U(p.x + d.ox) - U0) / (U1 - U0)) * LANE, BIT)); s._bit = s.bit; }
  if (d.kind === "pluck") { d.level = clamp(Math.round((p.y - g.sy) / g.lev), 1, SQUARES); if (canChange(s, "pull")) set("pull", d.level); else d.level = s.pull; }
  if (d.kind === "finger") { d.x = clamp(p.x, g.sx(-3), g.sx(41)); if (canChange(s, "fret")) set("fret", fretNear(g, p.x)); }
  if (d.kind === "drumstick") { const q = PLACES4(s)[d.id]; if (canChange(s, "drum")) set("drum", d.id); set("power", clamp(Math.round(((g.upper.y + g.upper.h - p.y) / g.dk - (q.h + 13)) / LIFT), 1, SQUARES)); }
  if (d.kind === "hammer") d.back = clamp(0.35 + (d.x0 - p.x) / (g.small ? 60 : 120), 0.35, 1);
  if (d.kind === "pump") d.lift = clamp((d.y0 - p.y) / (46 * g.k), 0, 1);
  if (d.kind === "marker") { const v = snap(ladder(g).F(p.x), { min: 0.5, max: 5, step: 0.01 }); if (v !== s.logFrequency) { s.logFrequency = v; hush(); api.sync(); } }
}
/** The stick swings from the skin (61° below the horizontal) up towards the level: the nearest mark counts. */
function powerAt(s, g, p) {
  const a = Math.atan2(g.V(p.y) - WRIST[1], g.U(p.x) - WRIST[0]) / RAD; // degrees, up is positive
  const list = Array.from({ length: SQUARES }, (_, i) => i + 1); return list.sort((m, n) => gap(a, cocked(m) / RAD) - gap(a, cocked(n) / RAD))[0];
}
const gap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const fretNear = (g, px) => FRETS.map((L, i) => [Math.abs(px - g.sx(BRIDGE - L)), i]).sort((a, b) => a[0] - b[0])[0][1];
function drop(s, api, g, d) {
  if (d.kind === "place") { s.touch = d.id; report(s, api, "touch"); return touched(s, api); }
  if (d.kind === "hand") {
    if (!d.moved) return;
    const z = zoneAt(g, `source${s.part}`, d) ?? "none", was = s.touch; s._hx = g.U(d.x); s._hy = g.V(d.y); const [u, v] = [s._hx, s._hy];
    if (z === "none" && was === "none") { return; } // glides home
    s.touch = z; report(s, api, "touch"); touched(s, api); s._hx = u; s._hy = v; return;
  }
  if (d.kind === "stick") { if (d.moved) report(s, api, "power"); return strike(s, api); }
  if (d.kind === "pluck") { const held = d.moved && canChange(s, "pull"); if (held) report(s, api, "pull"); return strike(s, api); }
  if (d.kind === "drumstick") {
    if (canChange(s, "drum") && s.drum !== d.id) { altered(s); s.drum = d.id; } // a tap on the other drum is enough
    if (d.moved || s.drum !== d.wasDrum) report(s, api, d.moved ? "power" : "drum"); return strike(s, api);
  }
  if (d.kind === "finger") { if (!d.moved) { const f = fretNear(g, d.x0); if (f !== s.fret) { altered(s); s.fret = f; } } if (s.fret !== d.wasFret) report(s, api, "fret"); return; }
  if (d.kind === "bit") { if (s.bit !== d.wasBit) report(s, api, "bit"); return; }
  if (d.kind === "hammer") return strike(s, api);
  if (d.kind === "pump") { if (!d.moved || d.lift > 0.4) pump(s, api); else s._lift = d.lift; return; }
  if (d.kind === "marker") { if (!d.moved) s.logFrequency = snap(ladder(g).F(d.x0), { min: 0.5, max: 5, step: 0.01 }); report(s, api, "logFrequency"); soundSet(s, api); }
}

// ---------- the panel ----------
const el = (tag, css, text) => { const n = document.createElement(tag); if (css) n.style.cssText = css; if (text) n.textContent = text; return n; };
const setting = (key, more) => ({ key, visible: s => partOf(s).open.includes(key), disabled: s => !canChange(s, key), onChange: s => altered(s), ...more });
const button = (label, visible, action, more = {}) => ({ type: "button", label, visible, action, ...more });
const at = (job, part) => s => s.job === job && (part === undefined || s.part === part);
/** The question and its three answers, for the keyboard and for screen readers. */
const questionBox = {
  type: "custom",
  render(host, api) {
    const which = el("div", "display:flex;gap:6px"), ask = el("p", "margin:0;font-weight:700;line-height:1.4"), msg = el("p", "margin:0;line-height:1.45;font-size:13.5px"); msg.setAttribute("aria-live", "polite");
    const steps = [0, 1, 2].map(i => { const b = el("button", "flex:1;min-height:34px;padding:4px", `Câu ${i + 1}`); b.type = "button"; b.onclick = () => { const s = api.state; pickJob(s, s.job, i); report(s, api, "part"); }; which.append(b); return b; });
    const picks = PATHS.map(id => { const b = el("button", "text-align:left"); b.type = "button"; b.onclick = () => { const s = api.state; if (s._answered) return; guessed(s, id); report(s, api, "guess"); }; return b; });
    host.append(which, ask, ...picks, msg);
    return () => {
      const s = api.state, p = partOf(s); wake(s); ask.textContent = p.ask; const free = s.job === "free"; ask.style.display = free ? "none" : ""; which.style.display = JOBS[s.job].parts.length > 1 ? "flex" : "none";
      steps.forEach((b, i) => { b.style.display = JOBS[s.job].parts[i] ? "" : "none"; b.className = i === s.part ? "primary" : ""; b.setAttribute("aria-pressed", i === s.part); });
      picks.forEach((b, i) => { const on = s.guess === PATHS[i]; b.style.display = free ? "none" : ""; b.textContent = `${on ? "✓ Em đoán" : "Đoán"}: ${p.options[i] ?? ""}`; b.disabled = !!s._answered; b.setAttribute("aria-pressed", on); });
      msg.textContent = free ? describe(s) : s._note ? s._note : s._verdict ? `${s._verdict === "right" ? "Em đoán đúng." : "Em đoán chưa đúng."} ${s._msg}` : s._msg || (locked(s) ? "" : outcome(s, freshTries()).text); msg.style.display = msg.textContent ? "" : "none";
    };
  },
};
const placeSelect = part => setting("touch", { type: "select", label: "Đặt bàn tay vào", visible: at("source", part), options: TOUCHES.map(value => ({ value, label: value === "none" ? "(chưa chạm)" : { source0: ZONE_TAGS.source0, source1: { a: "Ống sáo: nhét đầy bông", b: "Lỗ bấm: nhấc ngón tay", c: "Thân sáo: giữ chặt" } }[`source${part}`][value] })), onChange: () => {}, onCommit: touched });
const hide = (s, f) => (locked(s) ? "?" : f());
const lastSound = s => (s._run?.kind === "sound" ? s._run.rec : s._shown?.at(-1));

mount({
  slug: "am-thanh",
  version: "1.0.0",
  title: "Sóng âm: độ cao và độ to",
  hint: "Phường nhạc Chuột chơi cho Mèo già nghe. Âm là vật đang dao động, rồi dao động ấy được truyền đi. Đoán trước, rồi tự tay thử.",
  initialState,
  sanitize,
  transport: false,
  controls: [
    { type: "select", key: "job", label: "Việc đang làm", options: [...JOB_IDS, "free"].map(value => ({ value, label: `${JOBS[value].n ? `${JOBS[value].n}. ` : ""}${JOBS[value].title}${JOBS[value].extra ? " (mở rộng)" : ""}` })), onChange: s => pickJob(s, s.job) },
    questionBox,
    placeSelect(0), placeSelect(1),
    setting("drum", { type: "select", label: "Đánh trống nào", options: [{ value: "big", label: "Trống cái" }, { value: "small", label: "Trống con" }] }),
    setting("power", { type: "slider", label: "Mức đánh (1 nhẹ nhất, 5 mạnh nhất)", ...FORCE, digits: 0 }),
    setting("bit", { type: "slider", label: "Hạt đỏ cách trống", ...BIT, unit: "m", digits: 1, disabled: s => !canChange(s, "bit") || !!s._run, onChange: s => { wake(s); s._bit = s.bit; } }),
    setting("fret", { type: "slider", label: "Phần dây dao động dài", min: 0, max: FRETS.length - 1, step: 1, format: v => `${FRETS[v] ?? FRETS[0]} cm` }),
    setting("pull", { type: "slider", label: "Kéo dây (1 nhẹ nhất, 5 mạnh nhất)", ...FORCE, digits: 0 }),
    button("Vặn căng hoặc nới chùng dây", at("pitch", 1), turnPeg, { disabled: locked }),
    button("Gảy đàn", s => s.job === "pitch" || s.job === "match", strike, { primary: true, disabled: locked }),
    button("Đánh trống", s => s.job === "loud" || s.job === "carry", strike, { primary: true, disabled: locked }),
    button("Kéo bơm một lần", at("path", 0), pump, { primary: true, disabled: locked }),
    button("Mở van cho không khí vào", at("path", 0), valve, { disabled: s => locked(s) || !s.strokes }),
    button("Gõ vào tấm sắt", at("path", 1), strike, { primary: true, disabled: locked }),
    setting("logFrequency", { type: "slider", label: "Tần số f", min: 0.5, max: 5, step: 0.01, format: (v, s) => `${num(frequency(s), 1)} Hz`, onChange: () => hush(), onCommit: soundSet }),
    setting("amplitude", { type: "slider", label: "Biên độ A (số tương đối)", min: 0.1, max: 10, step: 0.1, digits: 1, onChange: () => hush(), onCommit: soundSet }),
    setting("medium", { type: "select", label: "Môi trường truyền âm", options: Object.entries(MEDIA).map(([value, m]) => ({ value, label: `${m.name} (khoảng ${num(m.speed, 0)} m/s)` })), onCommit: soundSet }),
    button("Nghe thử 2 giây (chỉ phát từ 100 đến 2 000 Hz)", at("free"), listen, { disabled: s => !playable(frequency(s)) }),
    button("Nghe tiếng mẫu", s => !!s._sound && (s.job === "match" || (s.job === "pitch" && s.part === 1)), sample, { disabled: locked }),
    button("Chép bài khác", s => s.job === "match" && !!s._passed, goAgain),
    button("Sang câu tiếp theo", s => !!s._passed && !!nextStop(s), goNext, { primary: true }),
    button("Bật âm thanh (nghe vừa phải thôi)", s => !s._sound, switchSound),
    button("Tắt âm thanh", s => !!s._sound, switchSound),
  ],
  readouts: [
    { label: "Đang đo được", value: s => hide(s, () => {
      if (s.job === "source") return sounding(s) ? "đang kêu" : "im lặng";
      if (s.job === "carry") return s._tries?.beats.length ? `${num(LANE)} m trong ${num(ARRIVE)} giây` : "chưa đánh trống";
      if (["pitch", "match", "loud"].includes(s.job)) { const r = lastSound(s); return r ? `${num(r.f)} Hz, biên độ ${r.amp} ô` : "chưa có âm nào"; }
      if (s.job === "path") return s.part ? (s._tries?.raced ? RACERS.map(id => `${MEDIA[id].name.toLowerCase()} ${num(raceTime(id), 4)} s`).join(", ") : "chưa gõ") : `còn ${num(airLeft(s.strokes) * 100, 1)}% không khí`;
      return `${CLASS_NAMES[soundClass(frequency(s))]}; mở rộng: λ = ${num(wavelength(s), 4)} m, L = ${num(level(s), 0)} dB (quy ước)`;
    }) },
    { label: "Việc đã xong", value: s => `${JOB_IDS.filter(id => jobDone(s, id)).length} trên ${JOB_IDS.length}` },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s); if (view.w < 60 || view.h < 60) return false;
      const g = geo(view, s), b = buttons(s, g).find(q => inside(q, p, q.seal || q.sound ? (g.small ? 6 : 8) : 3));
      if (b) { press(s, api, b); return true; }
      if (locked(s)) { if (p.y > g.top && p.x > g.x0) s._nudge = 1; return true; }
      const d = grab(s, g, p); if (!d) return false;
      s._drag = { ...d, x: p.x + (d.ox ?? 0), y: p.y + (d.oy ?? 0), x0: p.x, y0: p.y, wasFret: s.fret, wasBit: s.bit, wasDrum: s.drum, moved: false };
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag; if (!d || (!d.moved && Math.hypot(p.x - d.x0, p.y - d.y0) < 4)) return;
      if (d.kind === "place") { d.kind = "hand"; d.ox = d.oy = 0; } d.moved = true; // a press beside the hand that turns into a drag carries the hand along
      drag(s, api, geo(view, s), p);
    },
    up(p, s, api, view) { const d = s._drag; s._drag = null; if (d) drop(s, api, geo(view, s), d); },
    hover(p, s, api, view) {
      if (!s._ready || view.w < 60 || view.h < 60) return;
      const g = geo(view, s), b = buttons(s, g).find(q => inside(q, p)), d = b || locked(s) ? null : grab(s, g, p); s._hover = b && !b.off ? b.id : "";
      document.querySelector("canvas").style.cursor = b && !b.off ? "pointer" : d ? "grab" : "default";
    },
  },
  step(s, dt, api) {
    wake(s); s._clock += dt; s._strike += dt; s._nudge = Math.max(0, (s._nudge ?? 0) - dt * 2); if (s._party) s._party.t += dt;
    s._amp = near(s._amp, sounding(s) ? 1 : 0, dt, sounding(s) ? 6 : 11); s._film += dt / (SLOW[s.job] || 1);
    s._bit = near(s._bit, s.bit, dt, 14); s._fcm = near(s._fcm, FRETS[0] - FRETS[fretOf(s)], dt, 16); s._air = near(s._air, airLeft(s.strokes), dt, 5); s._lift = near(s._lift, s.job === "source" && s.part === 1 && s.touch === "b" ? 1 : 0, dt, s.job === "path" ? 3.2 : 9);
    if (s.job === "source" && s._hx !== undefined) { const [u, v] = s.touch === "none" ? HOME[`source${s.part}`] : ZONES[`source${s.part}`][s.touch]; s._hx = near(s._hx, u, dt, 11); s._hy = near(s._hy, v, dt, 11); if (s._hx === u && s._hy === v) s._hx = s._hy = undefined; }
    if (s.job === "path" && !s.part && s._dings > 0 && Math.floor(s._clock * 1.5) !== s._lastDing) { s._lastDing = Math.floor(s._clock * 1.5); s._dings--; if (s._sound && heard(s.strokes)) play("bell", 900, airLeft(s.strokes), 0.5); }
    const run = s._run; if (!run) return;
    run.t += dt / SLOW[s.job];
    if (!run.judged && run.t >= run.end - 1e-9) finish(s, api);
    if (run.judged && run.kind === "sound" && (run.t >= run.stop || run.mute)) { s._shown.push(run.rec); s._shown = s._shown.slice(-4); s._run = null; }
    if (run.judged && run.kind === "beat" && run.t > ARRIVE + BEAT.n / BEAT.f + 0.001) { s._run = null; api.sync(); }
  },
  draw(ctx, s, view) {
    if (view.w < 60 || view.h < 60) return;
    ctx.save();
    try {
      wake(s); const g = geo(view, s), list = buttons(s, g);
      picture(ctx, `paper-${s.job}${s.part}`, g.w, g.h, q => sheet(q, g, s.job, s.part));
      ctx.save(); ctx.beginPath(); ctx.rect(g.x0 + 1, 0, g.rw, g.bottom); ctx.clip(); SCENES[s.job](ctx, s, g); ctx.restore();
      for (const b of list) if (["act", "tight", "sample"].includes(b.id)) plate(ctx, s, g, b);
      drawParty(ctx, s, g); drawHeader(ctx, s, g, list);
      for (const b of list) if (b.id === "next" || b.id === "again") plate(ctx, s, g, b);
      ctx.fillStyle = INK; ctx.fillRect(0, g.bottom, g.w, g.foot + 1); const text = footnote(s, g.small || g.w < 760); txt(ctx, text, g.w / 2, g.bottom + g.foot / 2 + 0.5, { size: fitSize(ctx, text, g.w - 10, g.small ? 9.5 : 12.5, 7, 500), color: "#fbe9c4", align: "center", weight: 500 });
    } catch (e) { // one bad picture must not stop the frame loop; the error is still reported
      if (!s._broken) { s._broken = true; setTimeout(() => { throw e; }); }
    }
    ctx.restore();
  },
});
