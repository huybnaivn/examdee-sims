import { mount, clamp } from "../../kit/v1/kit.js";
import {
  MAX_LEN, MIN_OWN, BASES, STOP, CODON_TABLE, AMINO, codonsOf, transcribe, anticodon, codingOf, dnaPair, rnaFor, translate, PRESETS, differences,
  DUPLEX, messageFrom, RIDE, wordsOf, namedBy, cargo, offers, INSULIN, ORDER, PER_NIGHT, MAX_COPIES, MAX_RIBOSOMES, ribosomes, chainGuesses, JOBS,
  STAMPS, QUESTIONS, initialState, cleanTemplate, templateNow, mrnaNow, jobDone, firstCopied, startJob, setGene, sanitize, question, copied,
  placeLetter, canFinish, autoLetter, sendOut, crabColumn, ride, rideDone, changeStrand, secondGene, wasPrinted, printWords, readNow, placeRibosome,
  codonNow, dock, letGo, LONG_ENOUGH, canReadOn, blocked, applyMutation, guessRight, guessEffect, canKeepFixing, keepFixing, restoreGene, stampCount,
  sendGene, addCopy, addRibosome, clearRiver, runNight, jobMet, letterWords, placeWords, dockWords, verdict, hint,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#17304a", CREAM = "#fff4de", CORAL = "#ee6a50", TEAL = "#1d6b74", MUSTARD = "#f3b33e", BRASS = "#c8963f", GOOD = "#13734a", WARN = "#a8480d", WHITE = "#ffffff";
const LETTER = { A: "#2b9a66", U: "#d8452f", T: "#d8452f", G: "#e09a12", C: "#2f6fc6" };
const JOB_NAME = ["Chép bản gene", "Mạch nào làm khuôn?", "Tên dài mấy chữ?", "Đọc băng, kéo cờ", "Sai một chữ", "Tàu lạ cũng đọc được"];
const GRADE = ["Lớp 9", "Lớp 12", "Lớp 9 và 12", "Lớp 9 và 12", "Lớp 9 và 12", "Lớp 12"];
const PENNANT = ["#ee6a50", "#f3b33e", "#2b9a66", "#2f6fc6", "#9356a8", "#1f93a0"];

const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => { const q = clamp(t, 0, 1); return q * q * (3 - 2 * q); };
const bit = i => 1 << i;
const inBox = (p, b, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
const chainText = aa => aa.join("–");

// ---------- text and small shapes ----------
const setFont = (ctx, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; };
function txt(ctx, text, x, y, { size = 13, weight = 700, color = INK, align = "center", max = 0, halo = "" } = {}) {
  setFont(ctx, size, weight);
  if (max) { const w = ctx.measureText(text).width; if (w > max) setFont(ctx, (size * max) / w, weight); }
  ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = size * 0.26; ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function wrap(ctx, text, max) {
  const out = [""];
  for (const word of text.split(" ")) {
    const t = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (ctx.measureText(t).width <= max || !out.at(-1)) out[out.length - 1] = t; else out.push(word);
  }
  return out;
}
/** Wrapped text centred on y, shrunk until it fits. */
function block(ctx, text, x, y, max, height, { size, weight = 700, color = INK, align = "left", min = 8 }) {
  let rows;
  for (; ; size -= 0.5) {
    setFont(ctx, size, weight);
    rows = wrap(ctx, text, max);
    if ((rows.length * size * 1.27 <= height && rows.every(r => ctx.measureText(r).width <= max)) || size <= min) break;
  }
  const y0 = y - ((rows.length - 1) / 2) * size * 1.27;
  rows.forEach((row, i) => txt(ctx, row, x, y0 + i * size * 1.27, { size, weight, color, align }));
}
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Array.isArray(r) ? r : Math.max(0, Math.min(r, w / 2, h / 2))); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); };
const poly = (ctx, ...p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); };
const line = (ctx, color, width, ...p) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke(); };
const slope = (ctx, x0, y0, x1, y1, ...c) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); c.forEach((v, i) => g.addColorStop(i / (c.length - 1), v)); return g; };
const shadow = (ctx, blur, dy = 0, a = 0.35) => { ctx.shadowColor = `rgba(10,20,40,${a})`; ctx.shadowBlur = blur; ctx.shadowOffsetY = dy; };
const flat = ctx => { ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; };

const cache = new Map();
/** A drawing kept in an offscreen canvas; the oldest ones are dropped. */
function still(key, w, h, paint) {
  let c = cache.get(key);
  if (c) { cache.delete(key); cache.set(key, c); return c; }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w * dpr)); c.height = Math.max(1, Math.ceil(h * dpr));
  const q = c.getContext("2d");
  q.scale(dpr, dpr); paint(q);
  if (cache.size > 12) cache.delete(cache.keys().next().value);
  cache.set(key, c);
  return c;
}

// ---------- layout ----------
const TRAY = { copy: [76, 146], strand: [54, 104], word: [54, 104], read: [100, 204], typo: [76, 142], night: [62, 122] };
function geo(view, s) {
  const { w, h } = view, small = w < 560 || h < 470, foot = small ? 12 : 22, top = small ? 62 : 112;
  const trayH = TRAY[s.job][small ? 0 : 1];
  const tray = { x: 0, y: h - foot - trayH, w, h: trayH };
  const g = { w, h, small, foot, top, tray, bottom: tray.y, room: tray.y - top, side: small ? 25 : 62 };
  g[s.job] = LAYOUT[s.job](g, s);
  return g;
}
const camera = (total, seen, focus) => (total <= seen ? (total - seen) / 2 : clamp(focus - seen / 2, 0, total - seen));
const LAYOUT = {
  copy(g, s) {
    const crab = g.small ? 82 : 156, n = templateNow(s).length, zoom = ease(s._zoom ?? (copied(s) ? 1 : 0));
    const above = g.small ? 18 : Math.min(136, g.room * 0.28), ph = Math.min(g.small ? 56 : 108, (g.room - crab - above) / 1.74);
    const yT = g.bottom - crab - Math.max(0, (g.room - crab - above - 1.74 * ph) / 2);
    const full = g.small ? 30 : 56, seen = g.w - 2 * g.side;
    return { ph, yT, yM: yT - ph, yC: yT - 1.74 * ph, cw: mix(full, Math.min(seen / n, full), zoom), n, seen, zoom };
  },
  strand(g) {
    const n = DUPLEX.top.length, side = g.small ? 30 : 84, cw = (g.w - 2 * side) / n, ph = Math.min(g.small ? 48 : 96, g.room / 4.6);
    const mid = g.top + g.room * 0.52;
    return { n, side, cw, ph, yTop: mid - ph / 2, yBottom: mid + ph / 2 };
  },
  word(g) {
    const cw = (g.w - (g.small ? 12 : 60)) / 10, board = g.small ? 128 : 270, y0 = g.top + (g.small ? 6 : 16);
    const my = y0 + board + (g.small ? 8 : 14), mh = g.bottom - my - (g.small ? 5 : 12), slot = Math.min(g.small ? 62 : 104, mh - (g.small ? 34 : 56));
    const mw = slot * 3 + (g.small ? 34 : 60), mx = g.small ? 8 : (g.w - mw) / 2 - 150;
    return { cw, x0: (g.w - 10 * cw) / 2, y0, rowH: board / 2, fw: Math.min(cw - 4, g.small ? 31 : 64), machine: { x: mx, y: my, w: mw, h: mh }, slot, slotY: my + mh - slot - (g.small ? 9 : 16), lever: { x: mx + mw + (g.small ? 24 : 46), y: my + mh * 0.62, len: mh * 0.5 } };
  },
  read(g, s) {
    const cw = g.small ? 27 : 44, ph = g.small ? 46 : 78, gull = g.small ? 24 : 44, fh = g.small ? 28 : 48, fw = g.small ? 30 : 58;
    const yT = g.bottom - (g.small ? 51 : 96), n = mrnaNow(s).length, seen = g.w - 2 * g.side;
    return { cw, ph, gull, fh, fw, yT, n, seen, roof: yT - ph - gull - fh - (g.small ? 5 : 14), chainY: g.top + (g.small ? 5 : 26) };
  },
  typo(g, s) {
    const n = s.cur.length, side = g.small ? 17 : 46, seen = g.w - 2 * side, least = g.small ? 27 : 34;
    const rows = Math.ceil(n / Math.max(6, Math.floor(seen / least))), cols = Math.ceil(n / rows), cw = Math.min(seen / cols, g.small ? 30 : 46);
    const strip = g.small ? 15 : 28, chains = g.small ? 84 : 196, gap = g.small ? 8 : 20;
    const ph = Math.min(g.small ? 42 : 78, (g.room - chains - (g.small ? 6 : 30)) / rows - strip - gap);
    const y0 = g.top + (g.small ? 5 : 24), rowH = ph + strip + gap;
    const chainY = y0 + rows * rowH + (g.small ? 0 : 6);
    return { n, side, rows, cols, cw, ph, strip, rowH, y0, x0: (g.w - cols * cw) / 2, chainY, chainH: g.small ? 34 : clamp((g.bottom - chainY - 66) / 2, 66, 104) };
  },
  night(g) {
    const count = g.small ? 26 : 50, gap = (g.room - count) / MAX_COPIES;
    return { count, gap, x0: g.small ? 50 : 150, x1: g.w - (g.small ? 14 : 40), y: i => g.top + count + gap * (i + 0.72) };
  },
};
/** Centre of column i of the scrolling strand (jobs 1 and 4). */
const colX = (g, s, i) => g.side + (i + 0.5) * g[s.job].cw - (s._cam ?? 0);
const letterAt = (L, i) => ({ x: L.x0 + ((i % L.cols) + 0.5) * L.cw, y: L.y0 + Math.floor(i / L.cols) * L.rowH });

// ---------- tiles: two letters that pair have edges that fit, A with U or T (point), G with C (round) ----------
const LONG = { A: 1, G: 1 };
const tileLength = (ch, h) => h * (LONG[ch] ? 0.56 : 0.44);
/** One nucleotide. (x, y) = middle of its backbone edge, dir = +1 teeth down, −1 teeth up, h = height of a full pair. */
function tile(ctx, ch, x, y, w, h, dir, dna, { alpha = 1, letter = true, dim = false } = {}) {
  const L = tileLength(ch, h), d = Math.min(w * 0.24, h * 0.13), a = w / 2 - Math.min(1, w * 0.04), t = w * 0.25, out = LONG[ch] ? -1 : 1, band = h * 0.1;
  ctx.save(); ctx.translate(x, y); ctx.scale(1, dir); ctx.globalAlpha *= alpha;
  ctx.beginPath(); ctx.moveTo(-a, 0); ctx.lineTo(a, 0); ctx.lineTo(a, L);
  if (ch === "A" || ch === "U" || ch === "T") { ctx.lineTo(t, L); ctx.lineTo(0, L + out * d); ctx.lineTo(-t, L); }
  else { ctx.lineTo(t, L); ctx.bezierCurveTo(t, L + out * d * 1.3, -t, L + out * d * 1.3, -t, L); }
  ctx.lineTo(-a, L); ctx.closePath();
  ctx.fillStyle = dim ? "#8fa3b5" : LETTER[ch]; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = dna ? "rgba(14,24,48,.26)" : "rgba(255,255,255,.12)"; ctx.fillRect(-a, 0, w, L + d);
  ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.fillRect(-a, 0, Math.max(1, w * 0.07), L + d);
  ctx.restore();
  ctx.strokeStyle = dna ? "rgba(10,20,40,.75)" : "rgba(90,50,20,.55)"; ctx.lineWidth = Math.max(0.8, w * 0.03); ctx.stroke();
  if (ch === "T") { ctx.fillStyle = BRASS; oval(ctx, a - w * 0.13, L - h * 0.06, Math.max(1.4, w * 0.06)); ctx.fill(); } // the extra group of T
  ctx.fillStyle = dna ? BRASS : CREAM; ctx.fillRect(-w / 2, -band * 0.45, w, band); // backbone: brass for DNA, paper for RNA
  ctx.fillStyle = dna ? "rgba(60,36,8,.55)" : "rgba(160,120,70,.6)"; oval(ctx, 0, band * 0.05, band * 0.2); ctx.fill();
  if (letter) {
    ctx.scale(1, dir);
    txt(ctx, ch, 0, dir * (band * 0.5 + (L - band * 0.5 + (out < 0 ? -d * 0.75 : d * 0.1)) / 2), { size: Math.min(h * 0.32, w * 0.66), weight: 800, color: WHITE, halo: "rgba(16,26,48,.55)" });
  }
  ctx.restore();
}
/** 5′ or 3′ in a small disc at the end of a strand. */
function endMark(ctx, text, x, y, r, dna) {
  oval(ctx, x, y, r); ctx.fillStyle = dna ? "#f0c877" : CREAM; ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.13); ctx.strokeStyle = dna ? "#6d4a12" : "#8a5b2c"; ctx.stroke();
  txt(ctx, text, x, y + 0.5, { size: r * 1.08, weight: 800, color: "#432b08" });
}
function chip(ctx, text, x, y, size, { color = CREAM, back = "rgba(18,40,62,.88)", align = "left" } = {}) {
  setFont(ctx, size, 700);
  const w = ctx.measureText(text).width + size * 1.1, h = size * 1.6, left = align === "left" ? x : align === "right" ? x - w : x - w / 2;
  rr(ctx, left, y - h / 2, w, h, h / 2); ctx.fillStyle = back; ctx.fill();
  txt(ctx, text, left + w / 2, y + 0.5, { size, color });
  return w;
}

// ---------- flags: one pattern for each amino acid, always with its name ----------
const CLOTH = [["#e2452f", "#fff7e6"], ["#1f56a8", "#fff7e6"], ["#f5b72e", "#17304a"], ["#1f8a5b", "#fff7e6"], ["#7d3f98", "#f8d77a"], ["#17304a", "#f5b72e"], ["#ee7d32", "#17304a"], ["#fff7e6", "#c22f4b"], ["#1b8c99", "#fff7e6"], ["#c22f4b", "#f8d77a"]];
function pattern(ctx, i, w, h) {
  const [a, b] = CLOTH[(i * 3 + (i >= 10 ? 4 : 0)) % 10];
  ctx.fillStyle = a; ctx.fillRect(0, 0, w, h); ctx.fillStyle = b;
  const k = i % 10;
  if (k === 0) { oval(ctx, w / 2, h / 2, Math.min(w, h) * 0.3); ctx.fill(); }
  if (k === 1) ctx.fillRect(w / 3, 0, w / 3, h);
  if (k === 2) ctx.fillRect(0, h / 3, w, h / 3);
  if (k === 3) { ctx.fillRect(w * 0.4, 0, w * 0.2, h); ctx.fillRect(0, h * 0.38, w, h * 0.24); }
  if (k === 4) { ctx.strokeStyle = b; ctx.lineWidth = h * 0.24; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, h); ctx.moveTo(w, 0); ctx.lineTo(0, h); ctx.stroke(); }
  if (k === 5) { ctx.fillRect(0, 0, w / 2, h / 2); ctx.fillRect(w / 2, h / 2, w / 2, h / 2); }
  if (k === 6) { poly(ctx, 0, 0, w, 0, 0, h); ctx.fill(); }
  if (k === 7) { ctx.fillRect(w * 0.18, h * 0.2, w * 0.64, h * 0.6); ctx.fillStyle = a; ctx.fillRect(w * 0.34, h * 0.38, w * 0.32, h * 0.24); }
  if (k === 8) { poly(ctx, 0, 0, w * 0.62, h / 2, 0, h); ctx.fill(); }
  if (k === 9) { poly(ctx, w / 2, h * 0.08, w * 0.9, h / 2, w / 2, h * 0.92, w * 0.1, h / 2); ctx.fill(); }
}
/** (x, y) = middle of the upper edge. aa null = a flag nobody knows yet. */
function flag(ctx, aa, x, y, w, h, { sway = 0, alpha = 1, dim = false, mark = "" } = {}) {
  const top = h * 0.58;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.transform(1, Math.sin(sway) * 0.05, Math.sin(sway + 1) * 0.05, 1, 0, 0);
  rr(ctx, -w / 2, 0, w, h, Math.min(3, w * 0.06));
  ctx.fillStyle = "#fffaf0"; shadow(ctx, 4, 2, 0.25); ctx.fill(); flat(ctx);
  ctx.save(); ctx.clip(); ctx.translate(-w / 2, 0);
  if (aa) pattern(ctx, AMINO.indexOf(aa), w, top); else { ctx.fillStyle = "#b9c4cf"; ctx.fillRect(0, 0, w, top); }
  if (dim) { ctx.fillStyle = "rgba(214,222,230,.72)"; ctx.fillRect(0, 0, w, top); }
  ctx.fillStyle = slope(ctx, 0, 0, w, 0, "rgba(255,255,255,.16)", "rgba(0,0,0,.1)", "rgba(255,255,255,.14)", "rgba(0,0,0,.08)"); ctx.fillRect(0, 0, w, h);
  ctx.restore();
  rr(ctx, -w / 2, 0, w, h, Math.min(3, w * 0.06)); ctx.strokeStyle = mark ? mark : "rgba(16,30,52,.6)"; ctx.lineWidth = mark ? Math.max(2, w * 0.05) : 1; ctx.stroke();
  txt(ctx, aa ?? "?", 0, top + (h - top) / 2 + 0.5, { size: Math.min((h - top) * 0.82, w * 0.36), weight: 800, color: dim ? "#6c7d8e" : INK });
  ctx.restore();
}
/** Flags on one rope from the mast at the left: Met first. Returns where the next one would hang. */
function chain(ctx, list, x, y, step, w, h, clock, { dim = false, marks = [], tail = null, alphaOf = () => 1 } = {}) {
  const end = x + Math.max(0, list.length) * step;
  ctx.save(); line(ctx, "#f7e3bd", Math.max(1.4, w * 0.045), x - w * 0.35, y - 2, end - step * 0.3, y - 2, ...(tail ? [tail.x, tail.y] : [])); ctx.restore();
  list.forEach((aa, i) => flag(ctx, aa, x + (i + 0.5) * step, y - 1, w, h, { sway: clock * 2.1 + i * 0.8, dim, mark: marks[i] ? "#d02f1f" : "", alpha: alphaOf(i) }));
  return { x: end + step / 2, y };
}

// ---------- characters ----------
/** Gull seen from the side, standing on y; k = its height. */
function gull(ctx, x, y, k, { flap = 0, cap = false, look = 1 } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale((k / 44) * look, k / 44);
  line(ctx, "#e8862a", 2.4, -3, -10, -3, 0); line(ctx, "#e8862a", 2.4, 5, -10, 5, 0);
  ctx.fillStyle = "#2b3b50"; poly(ctx, -20, -20, -34, -15, -18, -12); ctx.fill();
  ctx.fillStyle = WHITE; ctx.strokeStyle = "rgba(20,36,60,.35)"; ctx.lineWidth = 1;
  oval(ctx, -2, -17, 19, 10.5, -0.16); ctx.fill(); ctx.stroke();
  oval(ctx, 14, -30, 8.6, 8.2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, -22); ctx.quadraticCurveTo(8, -36, 14, -34); ctx.lineTo(20, -24); ctx.quadraticCurveTo(14, -14, 6, -12); ctx.fill();
  ctx.save(); ctx.translate(2, -21); ctx.rotate(-Math.max(0, Math.sin(flap)) * 1.1);
  ctx.fillStyle = "#9fb0c2"; ctx.beginPath(); ctx.moveTo(4, -2); ctx.quadraticCurveTo(-10, -9, -29, 4); ctx.quadraticCurveTo(-10, 9, 4, 5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#2b3b50"; poly(ctx, -29, 4, -18, -1, -17, 5); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#f3a32c"; poly(ctx, 21, -32, 33, -28, 21, -26); ctx.fill();
  ctx.fillStyle = "#c03a24"; oval(ctx, 28, -27.6, 1.5); ctx.fill();
  ctx.fillStyle = "#17243a"; oval(ctx, 16.5, -32, 1.8, 2); ctx.fill();
  if (cap) { ctx.fillStyle = WHITE; rr(ctx, 5, -44, 18, 7, 4); ctx.fill(); ctx.fillStyle = INK; ctx.fillRect(5.5, -39, 17.5, 3); poly(ctx, 21, -38, 28, -36, 21, -35.4); ctx.fill(); ctx.fillStyle = MUSTARD; oval(ctx, 14.5, -41, 1.8); ctx.fill(); }
  ctx.restore();
}
/** tRNA: a gull on a board of three letters (3′ at the left), its amino acid on the pole. y = the backbone of the board. */
function carrier(ctx, anti, x, y, L, { aa = cargo(anti), ends = true, flap = 0, sway = 0, bare = false } = {}) {
  const { cw, ph, gull: gh, fw, fh } = L;
  if (!bare && aa) line(ctx, "#7a4b1f", Math.max(1.5, cw * 0.06), x - cw * 0.55, y - ph * 0.05, x - cw * 0.55, y - gh - fh + 1, x + fw * 0.2, y - gh - fh + 1);
  gull(ctx, x + cw * 0.12, y - ph * 0.05, gh * 0.98, { flap });
  if (!bare && aa) flag(ctx, aa, x, y - gh - fh, fw, fh, { sway });
  [...anti].forEach((b, i) => tile(ctx, b, x + (i - 1) * cw, y, cw, ph, 1, false));
  if (ends) { const r = L.cw * 0.25; endMark(ctx, "3′", x - 1.5 * cw - r * 0.9, y + r * 0.6, r); endMark(ctx, "5′", x + 1.5 * cw + r * 0.9, y + r * 0.6, r); }
}
/** The copying crab: RNA polymerase. Face below the strand it reads; two claws hold the double strand open. */
function crab(ctx, x, y, k, clawY, clock, { up = false, sad = 0, name = true, walk = 0 } = {}) {
  ctx.save(); ctx.translate(x, y); if (up) ctx.scale(1, -1);
  const red = "#e9573c", dark = "#a8321f";
  for (const m of [-1, 1]) {
    for (let i = 0; i < 3; i++) { const swing = Math.sin(walk * 5 + i * 2 + m) * 0.05; line(ctx, dark, k * 0.05, m * k * 0.42, k * (0.34 + i * 0.05), m * k * (0.72 + i * 0.02), k * (0.4 + i * 0.09 + swing), m * k * (0.8 - i * 0.07), k * (0.62 + i * 0.05)); }
    const cx = m * k * 0.86, cy = clawY + Math.sin(clock * 2 + m) * k * 0.012; // arms up to the opened strand
    line(ctx, dark, k * 0.1, m * k * 0.44, k * 0.28, m * k * 0.86, k * 0.12, cx, cy + k * 0.16);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(m, 1);
    ctx.fillStyle = red; ctx.strokeStyle = dark; ctx.lineWidth = k * 0.025;
    ctx.beginPath(); ctx.moveTo(-k * 0.02, k * 0.2); ctx.bezierCurveTo(-k * 0.22, k * 0.08, -k * 0.2, -k * 0.12, -k * 0.09, -k * 0.16); ctx.lineTo(-k * 0.02, k * 0.02); ctx.lineTo(k * 0.05, -k * 0.13); ctx.bezierCurveTo(k * 0.18, -k * 0.04, k * 0.15, k * 0.14, k * 0.02, k * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = slope(ctx, 0, k * 0.06, 0, k * 0.66, "#f77f5f", "#d6432b"); ctx.strokeStyle = dark; ctx.lineWidth = k * 0.025;
  ctx.beginPath(); ctx.moveTo(-k * 0.52, k * 0.2); ctx.bezierCurveTo(-k * 0.46, k * 0.03, k * 0.46, k * 0.03, k * 0.52, k * 0.2); ctx.bezierCurveTo(k * 0.56, k * 0.52, k * 0.26, k * 0.7, 0, k * 0.7); ctx.bezierCurveTo(-k * 0.26, k * 0.7, -k * 0.56, k * 0.52, -k * 0.52, k * 0.2); ctx.fill(); ctx.stroke();
  if (up) { ctx.scale(1, -1); ctx.translate(0, -k * 0.72); }
  for (const m of [-1, 1]) {
    ctx.fillStyle = WHITE; oval(ctx, m * k * 0.15, k * 0.2, k * 0.085, k * 0.095); ctx.fill();
    ctx.fillStyle = "#1b2338"; oval(ctx, m * k * 0.15 + k * 0.012, k * (sad ? 0.225 : 0.19), k * 0.042, k * 0.05); ctx.fill();
  }
  ctx.strokeStyle = "#6e1d12"; ctx.lineWidth = k * 0.025; ctx.lineCap = "round"; ctx.beginPath();
  if (sad) ctx.arc(0, k * 0.4, k * 0.06, Math.PI * 1.15, Math.PI * 1.85); else ctx.arc(0, k * 0.3, k * 0.07, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  if (name) { rr(ctx, -k * 0.4, k * 0.43, k * 0.8, k * 0.17, k * 0.06); ctx.fillStyle = "rgba(255,244,222,.94)"; ctx.fill(); txt(ctx, "RNA polymerase", 0, k * 0.517, { size: k * 0.1, weight: 800, color: "#7c2415", max: k * 0.74 }); }
  ctx.restore();
}
/** Ribosome: a hut on wheels. x = left edge of its first codon, y = backbone of the tape, L = layout of job 4. */
function hut(ctx, x, y, L, part, { lift = 0, glow = -1, clock = 0 } = {}) {
  const { cw, ph } = L, w = 6 * cw, pad = cw * 0.42, roof = L.roof - y;
  ctx.save(); ctx.translate(x, y);
  if (part === "back") {
    ctx.translate(0, -lift);
    const eave = roof + ph * 0.1;
    rr(ctx, -pad, eave, w + 2 * pad, -eave - ph * 0.3, [cw * 0.5, cw * 0.5, cw * 0.2, cw * 0.2]); ctx.fillStyle = slope(ctx, 0, eave, 0, -ph * 0.3, "#2f8d95", "#1b626c"); shadow(ctx, 10, 3, 0.4); ctx.fill(); flat(ctx);
    for (const i of [0, 1]) {
      rr(ctx, i * 3 * cw + cw * 0.09, eave + ph * 0.09, 3 * cw - cw * 0.18, -eave - ph * 0.42, cw * 0.28); ctx.fillStyle = i === glow ? "#fff1cf" : "#d5ecec"; ctx.fill();
      if (i === glow) { ctx.strokeStyle = `rgba(243,150,30,${0.65 + 0.35 * Math.sin(clock * 5)})`; ctx.lineWidth = Math.max(2, cw * 0.09); ctx.stroke(); }
    }
    const n = 10, sw = (w + 2 * pad + cw * 0.3) / n; // awning
    for (let i = 0; i < n; i++) { rr(ctx, -pad - cw * 0.15 + i * sw, eave - ph * 0.12, sw, ph * 0.22, [0, 0, sw / 2, sw / 2]); ctx.fillStyle = i % 2 ? CREAM : CORAL; ctx.fill(); }
  } else {
    rr(ctx, -pad, ph * 0.03, w + 2 * pad, ph * 0.3, [2, 2, ph * 0.16, ph * 0.16]); ctx.fillStyle = slope(ctx, 0, 0, 0, ph * 0.33, "#f58a6c", "#cf4a33"); shadow(ctx, 6, 2, 0.35); ctx.fill(); flat(ctx);
    for (const i of [0.6, 2.2, 3.8, 5.4]) { oval(ctx, i * cw, ph * 0.36, ph * 0.09); ctx.fillStyle = INK; ctx.fill(); oval(ctx, i * cw, ph * 0.36, ph * 0.035); ctx.fillStyle = BRASS; ctx.fill(); }
    txt(ctx, "ribosome", w / 2, ph * 0.185, { size: Math.max(8.5, ph * 0.17), weight: 800, color: WHITE });
  }
  ctx.restore();
}
/** A small ribosome for the crowded river. */
function smallHut(ctx, x, y, k) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k / 40, k / 40);
  rr(ctx, -20, -26, 40, 22, [10, 10, 3, 3]); ctx.fillStyle = "#23808a"; ctx.fill();
  for (const i of [-1, 1]) { rr(ctx, i * 9 - 7, -20, 14, 13, 3); ctx.fillStyle = "#d5ecec"; ctx.fill(); }
  for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? CREAM : CORAL; rr(ctx, -22 + i * 7.35, -31, 7.35, 7, [0, 0, 3.6, 3.6]); ctx.fill(); }
  rr(ctx, -20, 3, 40, 9, 4); ctx.fillStyle = "#dc5a41"; ctx.fill();
  ctx.restore();
}
/** Brass plate with the insulin gene. */
function plate(ctx, x, y, w, text) {
  const h = w * 0.42;
  rr(ctx, x - w / 2, y - h / 2, w, h, 5); ctx.fillStyle = slope(ctx, x - w / 2, y - h / 2, x + w / 2, y + h / 2, "#f0c877", "#b98232", "#e9bd66"); shadow(ctx, 7, 3, 0.4); ctx.fill(); flat(ctx);
  ctx.strokeStyle = "#6d4a12"; ctx.lineWidth = 1.2; ctx.stroke();
  for (let i = 0; i < 7; i++) { const u = x - w * 0.38 + (i * w * 0.76) / 6; line(ctx, LETTER["ATGCTAG"[i]], w * 0.05, u, y + h * 0.1, u, y + h * 0.32); }
  txt(ctx, text, x, y - h * 0.17, { size: w * 0.125, weight: 800, color: "#432b08", max: w * 0.9 });
}
/** Roll of paper: one more copy of the gene. */
function roll(ctx, x, y, k) {
  ctx.fillStyle = CREAM; ctx.strokeStyle = "#a3743b"; ctx.lineWidth = 1.2;
  rr(ctx, x - k * 0.1, y - k * 0.2, k * 0.75, k * 0.4, 2); ctx.fill(); ctx.stroke();
  for (let i = 0; i < 4; i++) line(ctx, LETTER["AUGC"[i]], k * 0.07, x + k * (0.18 + i * 0.12), y - k * 0.08, x + k * (0.18 + i * 0.12), y + k * 0.1);
  oval(ctx, x - k * 0.2, y, k * 0.27, k * 0.3); ctx.fill(); ctx.stroke(); oval(ctx, x - k * 0.2, y, k * 0.1, k * 0.11); ctx.fillStyle = "#c98d4a"; ctx.fill();
}
function scissors(ctx, x, y, k, open = 0.35) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI);
  for (const m of [-1, 1]) {
    ctx.save(); ctx.rotate(m * open);
    ctx.fillStyle = "#dbe4ec"; ctx.strokeStyle = "#51647a"; ctx.lineWidth = 1; poly(ctx, -k * 0.06, k * 0.05, k * 0.06, k * 0.05, m * k * 0.01, k * 0.55); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = CORAL; ctx.lineWidth = k * 0.09; oval(ctx, -m * k * 0.04, -k * 0.24, k * 0.13, k * 0.16); ctx.stroke(); line(ctx, CORAL, k * 0.09, 0, -k * 0.08, 0, k * 0.05);
    ctx.restore();
  }
  oval(ctx, 0, 0, k * 0.05); ctx.fillStyle = INK; ctx.fill(); ctx.restore();
}
/** Letter drum of the naming machine. */
function drum(ctx, x, y, k, turn = 0) {
  rr(ctx, x - k * 0.4, y - k * 0.44, k * 0.8, k * 0.88, k * 0.12); ctx.fillStyle = slope(ctx, 0, y - k * 0.44, 0, y + k * 0.44, "#b9985f", CREAM, CREAM, "#b9985f"); shadow(ctx, 5, 2, 0.35); ctx.fill(); flat(ctx);
  ctx.strokeStyle = "#7a5520"; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.save(); ctx.clip();
  for (let i = -1; i < 5; i++) { const b = BASES[(((i + Math.floor(turn)) % 4) + 4) % 4], v = y + (i - 1.5 - (turn % 1)) * k * 0.23 + k * 0.0; txt(ctx, b, x, v, { size: k * 0.21, weight: 800, color: LETTER[b] }); }
  ctx.restore();
}

// ---------- places ----------
const isRoom = s => ["copy", "strand", "word", "typo"].includes(s.job);
function sky(q, x, y, w, h, sun = 0.72) {
  q.save(); q.beginPath(); q.rect(x, y, w, h); q.clip();
  q.fillStyle = slope(q, 0, y, 0, y + h, "#3c2a5c", "#7f3f68", "#d8635a", "#f79f68", "#ffd694"); q.fillRect(x, y, w, h);
  const sx = x + w * sun, sy = y + h * 0.98, r = Math.min(w, h * 2) * 0.13;
  for (const [k, a] of [[2.6, 0.12], [1.9, 0.18], [1.35, 0.25]]) { oval(q, sx, sy, r * k); q.fillStyle = `rgba(255,226,160,${a})`; q.fill(); }
  oval(q, sx, sy, r); q.fillStyle = "#fff0c2"; q.fill();
  for (let i = 0; i < 6; i++) { const cx = x + rnd(i, 3) * w, cy = y + h * (0.12 + rnd(i, 5) * 0.5), cw = w * (0.08 + rnd(i, 7) * 0.12); q.fillStyle = `rgba(255,214,190,${0.12 + rnd(i, 9) * 0.14})`; rr(q, cx - cw, cy, cw * 2, h * 0.022, 9); q.fill(); rr(q, cx - cw * 0.5, cy - h * 0.022, cw * 1.2, h * 0.022, 9); q.fill(); }
  q.restore();
}
function lighthouse(q, x, y, k) { // foot at (x, y), k = height
  q.fillStyle = "#4a2a4c"; q.beginPath(); q.moveTo(x - k * 0.5, y + k * 0.05); q.quadraticCurveTo(x - k * 0.2, y - k * 0.12, x, y - k * 0.08); q.quadraticCurveTo(x + k * 0.3, y - k * 0.12, x + k * 0.52, y + k * 0.05); q.fill();
  const half = u => k * mix(0.14, 0.085, u);
  for (let i = 0; i < 5; i++) { const a = i / 5, b = (i + 1) / 5, y0 = y - k * 0.06 - a * k * 0.68, y1 = y - k * 0.06 - b * k * 0.68; poly(q, x - half(a), y0, x + half(a), y0, x + half(b), y1, x - half(b), y1); q.fillStyle = i % 2 ? "#fdeedd" : "#d9503d"; q.fill(); }
  poly(q, x, y - k * 0.06, x + half(0), y - k * 0.06, x + half(1), y - k * 0.74, x + half(1) * 0.2, y - k * 0.74); q.fillStyle = "rgba(60,20,60,.22)"; q.fill();
  q.fillStyle = INK; q.fillRect(x - k * 0.12, y - k * 0.77, k * 0.24, k * 0.035);
  q.fillStyle = "#ffe9a8"; q.fillRect(x - k * 0.065, y - k * 0.88, k * 0.13, k * 0.11); q.fillStyle = "#d9503d"; poly(q, x - k * 0.09, y - k * 0.88, x + k * 0.09, y - k * 0.88, x, y - k * 0.98); q.fill();
  q.fillStyle = INK; rr(q, x - k * 0.03, y - k * 0.17, k * 0.06, k * 0.11, [k * 0.03, k * 0.03, 0, 0]); q.fill();
}
function paintRoom(q, g, job) {
  q.fillStyle = slope(q, 0, 0, 0, g.bottom, "#2b5570", "#1c3f58"); q.fillRect(0, 0, g.w, g.h);
  const bw = g.small ? 46 : 92, bh = g.small ? 24 : 46; // round stone wall of the lighthouse
  for (let r = 0; r * bh < g.bottom; r++) for (let c = -1; c * bw < g.w; c++) { q.fillStyle = `rgba(${rnd(r, c) > 0.5 ? "255,255,255" : "0,10,30"},${0.025 + rnd(c, r) * 0.05})`; rr(q, c * bw + (r % 2 ? bw / 2 : 0) + 1.5, r * bh + 1.5, bw - 3, bh - 3, 5); q.fill(); }
  if (!g.small) {
    const lamp = (x, y) => { const glow = q.createRadialGradient(x, y, 10, x, y, 420); glow.addColorStop(0, "rgba(255,214,130,.42)"); glow.addColorStop(1, "rgba(255,214,130,0)"); q.fillStyle = glow; q.fillRect(0, 0, g.w, g.bottom); };
    lamp(g.w * 0.45, g.top + 20);
  }
  if ((job === "copy" || job === "strand") && !g.small) { // porthole: the way out of the nucleus
    const x = g.w - 64, y = g.top + 44, r = 29;
    oval(q, x, y, r + 8); q.fillStyle = BRASS; shadow(q, 12, 4); q.fill(); flat(q);
    q.save(); oval(q, x, y, r); q.clip(); sky(q, x - r, y - r, 2 * r, r * 1.3, 0.35); q.fillStyle = "#1f7078"; q.fillRect(x - r, y + r * 0.3, 2 * r, r); q.restore();
    for (let i = 0; i < 8; i++) { oval(q, x + Math.cos(i * TAU / 8) * (r + 4), y + Math.sin(i * TAU / 8) * (r + 4), 1.8); q.fillStyle = "#6d4a12"; q.fill(); }
    if (job === "copy") chip(q, "lỗ màng nhân, lối ra tế bào chất", x - r - 18, y, 13, { align: "right" });
    for (let i = 0; i < 9; i++) { rr(q, 26 + i * 25, g.top + 18, 18, 42, 3); q.fillStyle = i % 3 === 1 ? "#a87a2e" : "#cf9f4a"; q.fill(); q.fillStyle = "rgba(70,40,8,.5)"; q.fillRect(30 + i * 25, g.top + 26, 10, 3); q.fillRect(30 + i * 25, g.top + 34, 10, 3); }
    rr(q, 18, g.top + 60, 238, 7, 2); q.fillStyle = "#7a4b25"; q.fill();
    if (job === "copy") txt(q, "trong nhân tế bào", 266, g.top + 44, { size: 13, color: "#f4e3bf", align: "left" });
  }
  // workbench
  const t = g.bottom;
  q.fillStyle = slope(q, 0, t, 0, g.h, "#8a5430", "#5b341c"); q.fillRect(0, t, g.w, g.h - t);
  for (let i = 0; i < 5; i++) { q.fillStyle = "rgba(40,18,6,.18)"; q.fillRect(0, t + ((i + 0.6) * (g.h - t)) / 5, g.w, 1.4); }
  q.fillStyle = "#a9693c"; q.fillRect(0, t, g.w, g.small ? 3 : 6); q.fillStyle = "rgba(0,0,0,.25)"; q.fillRect(0, t + (g.small ? 3 : 6), g.w, 2);
}
function paintSea(q, g, job) {
  const hor = job === "read" ? g.top + g.room * (g.small ? 0.42 : 0.5) : g.top + g.room * 0.17;
  sky(q, 0, 0, g.w, hor, job === "read" ? 0.8 : 0.3);
  q.fillStyle = "#6b3a63"; q.beginPath(); q.moveTo(g.w * 0.45, hor); q.quadraticCurveTo(g.w * 0.55, hor - g.room * 0.09, g.w * 0.66, hor); q.quadraticCurveTo(g.w * 0.72, hor - g.room * 0.05, g.w * 0.8, hor); q.fill();
  q.fillStyle = slope(q, 0, hor, 0, g.bottom, "#c9705f", "#3f7f86", "#1f6a75", "#174f5d"); q.fillRect(0, hor, g.w, g.h - hor);
  for (let i = 0; i < 90; i++) { const u = rnd(i, 1), y = hor + 3 + u * u * (g.bottom - hor), w = (4 + rnd(i, 2) * 26) * (0.4 + u); q.fillStyle = `rgba(${i % 3 ? "255,232,196" : "14,52,66"},${0.08 + 0.13 * rnd(i, 4)})`; rr(q, rnd(i, 3) * g.w, y, w, 1.6, 1); q.fill(); }
  if (job === "read") lighthouse(q, g.small ? 24 : 78, hor + (g.small ? 3 : 10), g.small ? 54 : 190);
  // pier where the learner's things wait
  const t = g.bottom;
  q.fillStyle = slope(q, 0, t, 0, g.h, "#9a6a45", "#6a4229"); q.fillRect(0, t, g.w, g.h - t);
  const pw = g.small ? 40 : 73; for (let x = 0; x < g.w; x += pw) { q.fillStyle = `rgba(30,12,4,${0.05 + rnd(x, 2) * 0.12})`; q.fillRect(x, t, pw - 1.5, g.h - t); q.fillStyle = "rgba(30,12,4,.35)"; q.fillRect(x + pw - 1.5, t, 1.5, g.h - t); }
  q.fillStyle = "#c08d62"; q.fillRect(0, t, g.w, g.small ? 3 : 6);
}

// ---------- words on the header ----------
const ASK = {
  qSame: "Chép xong! So với hai mạch DNA, bản mRNA này giống mạch nào?",
  qWay: "Cua đang bám mạch dưới. Em đoán: vừa chép vừa đi, cua đi được về phía nào?",
  qStrand: "Gene này có vùng điều hòa ở bên phải nên cua phải chạy sang trái. Mạch nào là mạch khuôn?",
  qLen: "Có 20 loại cờ (amino acid) mà chỉ có 4 chữ A, U, G, C. Mỗi cờ cần tên riêng thì tên dài ít nhất mấy chữ?",
  qExtra: "3 chữ cho 64 tên mà chỉ có 20 loại amino acid. Em đoán 44 tên dư ra để làm gì?",
  qEffect: "Gene đã sai một chỗ. Em đoán: dây cờ mới sẽ ra sao?",
  qFrame: "Em đoán: bây giờ ribosome có đọc đúng lại phần cuối của gene không?",
  qWho: "Lắp gene insulin của người vào vi khuẩn, con tàu lạ kia. Em đoán nó kéo lên dây cờ nào?",
};
const OPTIONS = {
  qSame: [["coding", "Giống mạch mã hóa, chỉ khác U thay T"], ["template", "Y hệt mạch khuôn"], ["none", "Không giống mạch nào"]],
  qWay: [["left", "Chỉ sang trái"], ["right", "Chỉ sang phải"], ["both", "Cả hai phía"]],
  qStrand: [["top", "Mạch trên"], ["bottom", "Mạch dưới"]],
  qLen: [["1", "1 chữ"], ["2", "2 chữ"], ["3", "3 chữ"]],
  qExtra: [["share", "Nhiều tên chung một amino acid"], ["idle", "Bỏ trống, không dùng"], ["more", "Gọi 44 amino acid khác"]],
  qEffect: [["0", "Không đổi"], ["1", "Đổi đúng một cờ"], ["2", "Gặp kết thúc sớm"], ["3", "Lệch hết phía sau"], ["4", "Hỏng chỗ mở đầu hoặc chỗ dừng"]],
  qFrame: [["5", "Phần cuối đọc đúng lại"], ["6", "Vẫn sai"]],
  qWho: [["same", "Giống hệt dây của người"], ["other", "Một dây khác hẳn"], ["none", "Không đọc được"]],
};
const praise = (s, q) => (s[q] === QUESTIONS[q].right ? "Em đoán đúng! " : "");

/** The line in the header: a note about what just happened, or what to do now. */
function speech(s) {
  if (s._note) return s._note;
  const q = question(s);
  const say = (text, tone = "do") => ({ text, tone });
  if (q) return say(ASK[q], "ask");
  if (s.job === "copy") {
    const t = templateNow(s);
    if (s.out) return say("Bản chép ra tế bào chất, còn gene gốc ở lại trong nhân và đóng lại như cũ. Cần thêm bản nữa thì chép tiếp.", "good");
    if (s.qSame) return say(`${praise(s, "qSame")}mRNA giống mạch mã hóa, chỗ nào mạch mã hóa có T thì mRNA có U, vì cả hai cùng bổ sung với mạch khuôn.`, s.qSame === "coding" ? "good" : "warn");
    if (canFinish(s)) return say(`Mạch khuôn đang chờ ở chữ ${t[s.made]}. Chép tiếp bằng tay, hoặc để cua chép nốt.`);
    if (!s.qPair && t[s.made] === "A") return say("Cua đang chép gene thành mRNA và dừng ở chữ A. Em nghĩ chữ RNA nào khớp với A? Kéo nó vào chỗ sáng.", "ask");
    return say(`Mạch khuôn đang chờ ở chữ ${t[s.made]}. Kéo chữ RNA khớp với nó vào chỗ sáng.`);
  }
  if (s.job === "strand") {
    if (s.task === 1) {
      if (rideDone(s)) return say(`${praise(s, "qWay")}Trên mạch dưới cua chỉ đi sang phải: đọc mạch khuôn 3′ → 5′, còn mRNA dài ra 5′ → 3′.`, "good");
      if (s.went >= RIDE) return say("Đi sang phải thì chép được. Giờ thử kéo cua sang trái xem sao.");
      return say(s.stuck & 1 ? "Sang trái không chép được. Thử kéo cua sang phải ít nhất 4 chữ." : "Nắm con cua, kéo thử sang trái rồi sang phải.");
    }
    if (rideDone(s)) return say(`${praise(s, "qStrand")}Lần này mạch trên là mạch khuôn. Mạch nào làm khuôn là tùy gene, nhưng chiều đọc luôn là 3′ → 5′.`, "good");
    return say(s.side === "top" ? "Kéo cua chạy sang trái cho hết gene." : s.stuck & 2 ? "Kéo cua lên mạch trên rồi thử lại." : "Kéo cua sang trái để thử.");
  }
  if (s.job === "word") {
    if (s.qExtra) return say(`${praise(s, "qExtra")}61 bộ ba gọi tên 20 amino acid nên nhiều bộ ba chung một cờ; 3 bộ ba còn lại là dấu kết thúc. Chạm một cờ để xem tên của nó.`, "good");
    if (wasPrinted(s, 3)) return say("3 chữ thì đủ. Nhưng biết đâu 2 chữ đã đủ? Bỏ bớt một bánh chữ rồi in thử.");
    return say(wasPrinted(s, 2) ? "4 × 4 = 16 tên, còn 4 cờ chưa có tên. Thêm bánh chữ rồi gạt cần." : wasPrinted(s, 1) ? "Chỉ có 4 tên, còn 16 cờ chưa có tên. Thêm bánh chữ rồi gạt cần." : "Kéo bánh chữ vào máy cho tên dài thêm, rồi gạt cần để in mọi tên có thể có.");
  }
  if (s.job === "read") {
    const t = readNow(s), n = t.aminoAcids.length;
    if (s.ended) {
      if (!t.stopped) return say(`Đọc hết băng mà không gặp bộ ba kết thúc. Dây có ${n} cờ; thử một gene khác nhé.`, "warn");
      return say(`${praise(s, "qStop")}Gặp ${t.codons.at(-1)} thì ribosome rời ra: xong chuỗi polypeptide ${n} amino acid.${n < LONG_ENOUGH ? " Ngắn quá nên chưa tính là xong việc, thử gene khác nhé." : ""}`, n < LONG_ENOUGH ? "warn" : "good");
    }
    if (!s.placed) return say("Băng mRNA đã ra ngoài nhân. Ribosome bắt đầu dịch từ đâu? Kéo chân đế ribosome thả lên ba chữ em chọn.", "ask");
    if (!s.read) return say(`${praise(s, "qStart")}AUG là bộ ba mở đầu. Hải âu là tRNA: tìm con có bộ ba đối mã khớp với AUG rồi kéo vào.`);
    const c = codonNow(s);
    return c ? say(`Đang chờ ở bộ ba ${c}. Kéo tRNA khớp vào, hoặc thả dây cờ nếu em nghĩ đã hết.`, "ask") : say("Băng không còn đủ ba chữ. Thả dây cờ thôi.");
  }
  if (s.job === "typo") {
    if (s.turn === "show") return s._reveal != null ? say("Ribosome đang đọc gene mới…") : say((s._right ? "Em đoán đúng! " : "Chưa đúng. ") + verdict(s), s._right ? "good" : "warn");
    if (s.edits) return say("Khung đang lệch. Thêm hoặc bớt cặp nucleotide cho tới khi phần cuối đọc đúng lại.");
    if (!s.stamps) return say("Chép sai một chữ thì dây cờ ra sao? Chọn Thay, Thêm hoặc Mất, rồi kéo chữ (hoặc cái kéo cắt) vào gene.");
    return hint(s) ? say(hint(s)) : say("Em đã gặp đủ năm kiểu. Cứ thử thêm, hoặc đổi sang gene khác.", "good");
  }
  if (!s.sent) return say("Kéo tấm gene insulin thả lên con tàu vi khuẩn rồi xem nó kéo cờ.");
  if (s._launch != null) return say("Tàu vi khuẩn đang đọc từng bộ ba…");
  if (s._night != null) return say("Đêm đang trôi, các ribosome cùng đọc…");
  if (s.chains >= ORDER) return say(`${s.qMany === s.chains ? "Em đoán đúng! " : ""}${s.chains} dây insulin, đủ đơn! Một gene, nhiều bản mRNA, mỗi bản nhiều ribosome cùng đọc; tấm gene gốc vẫn chỉ có một.`, "good");
  if (s.chains) return say(`${s.qMany === s.chains ? "Em đoán đúng, " : `Em đoán ${s.qMany}, thật ra `}được ${s.chains} dây: ${ribosomes(s.rows)} ribosome, mỗi cái ${PER_NIGHT} dây. Chưa đủ ${ORDER}: thả thêm mRNA và ribosome rồi đoán lại.`, s.qMany === s.chains ? "good" : "warn");
  if (!s._met) return say(`${praise(s, "qWho")}Giống hệt! Gần như mọi sinh vật dùng chung một bảng mã. Giờ cần ${ORDER} dây trước khi trời sáng: đoán xem đêm nay được mấy dây.`, s.qWho === "same" ? "good" : "warn");
  return say(`Cần ${ORDER} dây trước khi trời sáng. Thả thêm mRNA, ribosome rồi đoán: được mấy dây?`, "ask");
}
const FOOT = {
  copy: ["Rút gọn: gene thật dài hàng nghìn cặp; bỏ qua bước cắt intron, nối exon.", "Rút gọn để dễ nhìn: gene thật dài hàng nghìn cặp, DNA đóng lại ngay sau enzyme; bỏ qua bước cắt intron, nối exon ở sinh vật nhân thực."],
  strand: ["Hình minh họa, không theo tỉ lệ. Gene thật dài hàng nghìn cặp.", "Hình minh họa, không theo tỉ lệ. Gene thật dài hàng nghìn cặp; mỗi lần phiên mã chỉ một mạch của gene làm khuôn."],
  word: ["Tên 1 và 2 chữ chỉ là giả sử; tế bào dùng tên 3 chữ (bộ ba).", "Tên 1 và 2 chữ chỉ là giả sử để thử; tế bào dùng tên 3 chữ, gọi là bộ ba (codon)."],
  read: ["Không theo tỉ lệ. Protein thật có hàng trăm amino acid; Met đầu có thể bị cắt sau đó.", "Hình minh họa, không theo tỉ lệ, chậm hơn thật nhiều lần. Protein thật thường có hàng trăm amino acid; Met đầu chuỗi có thể bị cắt bỏ sau đó."],
  typo: ["Đoạn gene rút gọn. Đột biến có thể có hại, có lợi hoặc không ảnh hưởng gì.", "Đoạn gene rút gọn, mỗi lần làm sai một cặp nucleotide. Đột biến có thể có hại, có lợi hoặc không ảnh hưởng gì."],
  night: [`Quy ước: mỗi ribosome xong ${PER_NIGHT} dây một đêm. Insulin thật có 51 amino acid.`, `Quy ước: mỗi ribosome xong ${PER_NIGHT} dây một đêm. Chỉ vẽ Met và 5 amino acid đầu chuỗi A; insulin thật có 51. Gene lắp vào vi khuẩn đã bỏ intron.`],
};

// ---------- buttons drawn in the scene; each one also exists in the panel ----------
const isOver = s => (s.job === "copy" ? s.out : s.job === "strand" ? s.task === 2 && rideDone(s) : s.job === "word" ? s.qExtra !== "" : s.job === "read" ? s.ended : s.job === "typo" ? s.turn !== "guess" && s._reveal == null && stampCount(s) === STAMPS.length : s.chains >= ORDER && s._night == null);
const nextJob = s => { const i = JOBS.indexOf(s.job); for (let k = 1; k < JOBS.length; k++) { const j = JOBS[(i + k) % JOBS.length]; if (!jobDone(s, j)) return j; } return ""; };
const lineUp = (n, x, y, w, h, gap, most) => { const bw = Math.min(most, (w - gap * (n - 1)) / n), x0 = x + (w - bw * n - gap * (n - 1)) / 2; return Array.from({ length: n }, (_, i) => ({ x: x0 + i * (bw + gap), y, w: bw, h })); };
/** Small actions of the moment: [id, text, primary]. Used by the scene and by the panel. */
function actions(s) {
  const out = [], add = (id, text, primary = false) => out.push([id, text, primary]);
  if (question(s)) return out;
  if (s.job === "copy") {
    if (canFinish(s) && !s._auto) add("finish", "Cua chép nốt");
    if (s.qSame && !s.out) add("send-out", "Gửi mRNA ra khỏi nhân", true);
    if (s.out) add("again", "Chép thêm một bản");
  }
  if (s.job === "strand") {
    if (s.task === 1 && rideDone(s)) add("second", "Sang gene thứ hai", true);
    if (!(s.task === 2 && rideDone(s))) { add("left", "◀ Kéo sang trái"); add("right", "Kéo sang phải ▶"); }
    if (s.task === 2 && s.went === 0) add("swap", s.side === "top" ? "Xuống mạch dưới" : "Lên mạch trên");
  }
  if (s.job === "read") {
    if (s.ended) add("again", "Đọc lại từ đầu");
    else { if (s.placed) add("let-go", "Thả dây cờ"); if (canReadOn(s) && !s._auto) add("read-on", "Ribosome đọc tiếp"); }
    add("table", "Bảng mã");
  }
  if (s.job === "typo") {
    if (s.turn === "show" && s._reveal == null) { if (canKeepFixing(s)) add("keep", "Sửa tiếp để cứu khung", !(s.stamps & 16)); add("restore", "Gene gốc, thử lỗi khác", s.lastEffect !== 3 || (s.stamps & 16) !== 0); }
    if (s.turn === "edit" && s.edits) add("restore", "Về gene gốc");
    add("table", "Bảng mã");
  }
  if (s.job === "night" && s.sent && s._launch == null) {
    if (!s._met) add("order", `Nhận đơn ${ORDER} dây`, true);
    else if (s._night == null && (s.chains || s.rows.length > 1 || s.rows[0] > 1)) add("clear", "Dọn hết, làm lại");
  }
  if (isOver(s) && nextJob(s)) add("next", `Sang việc ${JOBS.indexOf(nextJob(s)) + 1}`, true);
  return out;
}
function buttons(s, g) {
  const out = [], { small, w, tray } = g, T = tray.y, H = tray.h, m = small ? 6 : 16;
  const pw = small ? 23 : 46;
  JOBS.forEach((job, i) => out.push({ id: `job-${job}`, kind: "pennant", i, x: w - m - (6 - i) * pw, y: 0, w: pw, h: small ? 27 : 52 }));
  if (s.table) { out.push({ id: "table", kind: "pill", text: "Đóng bảng mã", primary: true, x: w / 2 - (small ? 60 : 90), y: g.h - g.foot - (small ? 32 : 54), w: small ? 120 : 180, h: small ? 27 : 42 }); return out; }
  const q = question(s);
  if (q) {
    const list = OPTIONS[q], put = (part, y, h) => lineUp(part.length, m, y, w - 2 * m, h, small ? 5 : 14, small ? 170 : 300).forEach((b, i) => out.push({ ...b, id: `answer-${part[i][0]}`, kind: "pill", text: part[i][1], answer: [q, part[i][0]] }));
    if (list.length > 3) { const h = (H - (small ? 14 : 34)) / 2; put(list.slice(0, 3), T + (small ? 6 : 12), h); put(list.slice(3), T + (small ? 10 : 22) + h, h); }
    else { const h = Math.min(small ? 46 : 62, H - (small ? 12 : 30)); put(list, T + (H - h) / 2 + (small ? 1 : 3), h); }
    if (q === "qEffect") out.push({ id: "table", kind: "pill", text: "Bảng mã", x: w - m - (small ? 58 : 110), y: g.typo.chainY + g.typo.chainH * 1.5 - (small ? 12 : 18), w: small ? 58 : 110, h: small ? 24 : 36 });
    return out;
  }
  const list = actions(s), pick = ids => list.filter(a => ids.includes(a[0])), wide = (part, y, h, x = m, ww = w - 2 * m, most = small ? 160 : 260) => lineUp(part.length, x, y, ww, h, small ? 5 : 14, most).forEach((b, i) => out.push({ ...b, id: part[i][0], kind: "pill", text: part[i][1], primary: part[i][2] }));
  const mid = Math.min(small ? 38 : 56, H - 10), my = T + (H - mid) / 2 + (small ? 1 : 3);
  if (s.job === "copy") {
    if (copied(s)) wide(list, my, mid);
    else wide(pick(["finish"]), T - (small ? 31 : 54), small ? 27 : 42, w - m - (small ? 104 : 190), small ? 104 : 190);
  }
  if (s.job === "strand") wide(list, my, mid);
  if (s.job === "word") wide(list, my, mid, w - m - (small ? 104 : 220), small ? 104 : 220);
  if (s.job === "read") {
    if (s.ended) wide(list, my, mid);
    else { const h = small ? 25 : 40; wide(list, T - h - (small ? 3 : 10), h, m, w - 2 * m, small ? 122 : 210); }
  }
  if (s.job === "typo") {
    if (s.turn === "edit") {
      const h = small ? 26 : 42, y = T + (small ? 6 : 14), ww = (w - 2 * m - (small ? 5 : 14) * 3) / 4;
      [["sub", "Thay"], ["ins", "Thêm"], ["del", "Mất"]].forEach(([v, text], i) => out.push({ id: `type-${v}`, kind: "seg", text, on: s.mutType === v, type: v, x: m + i * (ww + (small ? 5 : 14)), y, w: ww, h }));
      out.push({ id: "table", kind: "pill", text: "Bảng mã", x: m + 3 * (ww + (small ? 5 : 14)), y, w: ww, h });
      if (s.edits) out.push({ id: "restore", kind: "pill", text: "Về gene gốc", x: w - m - (small ? 76 : 170), y: y + h + (small ? 7 : 16), w: small ? 76 : 170, h: small ? 32 : 46 });
      else if (isOver(s)) wide(pick(["next"]), y + h + (small ? 7 : 16), small ? 32 : 46, w - m - (small ? 76 : 170), small ? 76 : 170);
    } else wide(list, my, mid);
  }
  if (s.job === "night" && s.sent) {
    const box = small ? 122 : 330;
    if (s._met && s.chains && s._night == null) wide(list, my, mid, box, w - box - m);
    else if (s._met && s._night == null) {
      chainGuesses(s.rows).forEach((n, i, all) => { const b = lineUp(all.length, box, T + (H - (small ? 40 : 60)) / 2, w - box - m, small ? 40 : 60, small ? 5 : 12, 160)[i]; out.push({ ...b, id: `chains-${n}`, kind: "pill", text: `${n} dây`, chains: n }); });
      if (list.length) { const b = { x: w - (small ? 98 : 146), y: g.top + (small ? 2 : 9), w: small ? 95 : 138, h: small ? 22 : 36 }; wide(list, b.y, b.h, b.x, b.w); }
    } else wide(list, my, mid, m, w - 2 * m);
  }
  return out;
}
/** Things that can be picked up. Each has a centre, a box to grab and what it is. */
function things(s, g) {
  const { small, w, tray } = g, out = [], put = (kind, x, y, bw, bh, more) => out.push({ kind, x, y, w: bw, h: bh, ...more });
  if (s.table || question(s) || s._auto) return out;
  if (s.job === "copy" && !copied(s)) lineUp(5, 8, tray.y, w - 16, tray.h, 4, small ? 70 : 130).forEach((b, i) => put("letter", b.x + b.w / 2, b.y + b.h / 2, b.w, b.h, { letter: "AUGCT"[i] }));
  if (s.job === "strand") {
    const L = g.strand, up = s.side === "top", k = crabSize(g);
    put("crab", L.side + (crabColumn(s) + 0.5) * L.cw + (s._tug ?? 0), up ? L.yTop - 0.37 * L.ph - k * 0.4 : L.yBottom + 0.37 * L.ph + k * 0.4, k * 1.7, k * 0.95, {});
  }
  if (s.job === "word") {
    const L = g.word, spare = 3 - s.rollers, dk = small ? 48 : 90;
    for (let i = 0; i < spare; i++) put("drum", (small ? 150 : 330) + i * (small ? 56 : 120), tray.y + tray.h / 2 + (small ? 1 : 3), dk, dk, { from: "rack" });
    if (s.rollers > 1) { const i = s.rollers - 1; put("drum", L.machine.x + (small ? 11 : 20) + (i + 0.5) * (L.slot + (small ? 6 : 10)), L.slotY + L.slot / 2, L.slot, L.slot, { from: "slot" }); }
    put("lever", L.lever.x, L.lever.y - L.lever.len * 0.5, small ? 44 : 84, L.lever.len + (small ? 40 : 70), {});
  }
  if (s.job === "read" && !s.ended) {
    const L = g.read;
    if (!s.placed) put("base", w * 0.5, tray.y + tray.h * 0.6, 3.6 * L.cw, L.ph * 1.2, {});
    else if (codonNow(s)) offers(codonNow(s), s.read).forEach((anti, i) => put("carrier", (w * (i + 0.5)) / 3, tray.y + (small ? 62 : 122), w / 3 - 4, tray.h, { anti }));
  }
  if (s.job === "typo" && s.turn === "edit") {
    const y = tray.y + (small ? 53 : 98), room = s.edits || isOver(s) ? w - (small ? 88 : 200) : w;
    if (s.mutType === "del") put("scissors", room / 2, y, small ? 90 : 150, small ? 42 : 80, {});
    else lineUp(4, 8, y - (small ? 20 : 40), room - 16, small ? 40 : 80, 4, small ? 76 : 130).forEach((b, i) => put("dna", b.x + b.w / 2, y, b.w, b.h, { letter: "ATGC"[i] }));
  }
  if (s.job === "night" && s._night == null && s._launch == null) {
    if (!s.sent) put("plate", ...nightSpots(g).gene, small ? 78 : 150, small ? 40 : 70, {});
    else if (s._met) { put("roll", small ? 32 : 80, tray.y + tray.h * 0.42, small ? 54 : 110, tray.h, {}); put("hut", small ? 90 : 210, tray.y + tray.h * 0.46, small ? 54 : 110, tray.h, {}); }
  }
  return out;
}
const crabSize = g => Math.min(g.small ? 88 : 200, (g.bottom - g.strand.yBottom - 0.37 * g.strand.ph) * 1.25);
const nightSpots = g => (g.small ? { gene: [62, g.top + 156], ship: [252, g.bottom - 34], shipK: 116, chain: g.top + 24, other: g.top + 92 } : { gene: [170, g.top + 270], ship: [610, g.bottom - 76], shipK: 270, chain: g.top + 50, other: g.top + 182 });

// ---------- what the learner does ----------
const note = (s, text, tone = "warn") => { s._note = { text, tone }; };
/** Questions the experiment has answered: [name, was the guess right?]. */
function answered(s) {
  const out = [], add = (q, when) => { if (s[q] && when) out.push([q, s[q] === QUESTIONS[q].right]); };
  add("qPair", s.made > firstCopied(templateNow(s))); add("qSame", true);
  add("qWay", s.task === 2 || rideDone(s)); add("qStrand", s.went > 0);
  add("qLen", (s.printed & 6) === 6); add("qExtra", true);
  add("qStart", s.placed); add("qStop", s.ended);
  add("qWho", s.sent && s._launch == null);
  return out;
}
/** A state from outside shows its settled picture and is not news. */
function wake(s) {
  if (s._clock !== undefined) return;
  Object.assign(s, { _clock: 0, _exit: s.out ? 1 : 0, _cab: Math.max(0, s.read - 1), _roof: s.read ? 1 : 0, _end: s.ended ? 9 : 0, _met: s.sent, _right: guessRight(s) });
  for (const [q] of answered(s)) s.told |= bit(QUESTIONS[q].code);
  for (const [i, job] of JOBS.entries()) if (jobMet(s, job)) s.done |= bit(i);
}
/** After every change: report what has been found out, once each. */
function after(s, api) {
  for (const [q, correct] of answered(s)) {
    const code = QUESTIONS[q].code;
    if (s.told & bit(code)) continue;
    s.told |= bit(code);
    api.emit("guess-checked", { question: code, correct: correct ? 1 : 0 }, "result");
    if (correct) api.emit("prediction-correct", { question: code }, "goal");
  }
  const i = JOBS.indexOf(s.job);
  if (!jobDone(s, s.job) && jobMet(s) && s._launch == null && s._night == null && s._reveal == null) {
    s.done |= bit(i);
    s._party = 0;
    api.emit("mission-done", { mission: i + 1 }, "goal");
  }
  api.sync();
}
const settle = s => { for (const k of ["_note", "_drag", "_fly", "_auto", "_bond", "_reveal", "_night", "_launch", "_cam", "_zoom", "_tug", "_fall", "_pick", "_gone", "_pull"]) delete s[k]; };
function goJob(s, api, job, fromPanel) {
  wake(s); settle(s);
  s.job = job; s.table = false;
  Object.assign(s, { _exit: s.out ? 1 : 0, _cab: Math.max(0, s.read - 1), _roof: s.read ? 1 : 0, _end: s.ended ? 9 : 0, _met: s.sent });
  if (!fromPanel) api.emit("param", { key: "job", value: job }, "param");
  api.sync();
}
function restart(s, api) {
  settle(s); startJob(s, s.job);
  Object.assign(s, { _exit: 0, _cab: 0, _roof: 0, _end: 0, _met: false });
  api.emit("job-restarted", { mission: JOBS.indexOf(s.job) + 1 }, "action");
  api.sync();
}
function useGene(s, api, gene, own) {
  settle(s); setGene(s, gene, own);
  Object.assign(s, { _exit: 0, _cab: 0, _roof: 0, _end: 0 });
  api.sync();
}
function answer(s, api, q, value) {
  if (question(s) !== q) return;
  s._note = null;
  if (q === "qEffect" || q === "qFrame") {
    const r = guessEffect(s, Number(value));
    s._right = r.right; s._reveal = 0; s._newStamp = r.fresh ? STAMPS.indexOf(r.effect) : -1;
    api.emit("mutation-applied", { type: s.lastType, effect: r.effect, position: s.lastPos, changes: s.edits, correct: r.right ? 1 : 0 }, "result");
    if (r.right && !(s.hits & bit(r.effect))) { s.hits |= bit(r.effect); api.emit("prediction-correct", { question: 10 }, "goal"); }
    return api.sync();
  }
  s[q] = value;
  if (q === "qStrand") s.side = value;
  after(s, api);
}
function putLetter(s, api, letter) {
  const r = placeLetter(s, letter);
  if (!r) return false;
  api.emit("letter-placed", { position: r.position, right: r.right ? 1 : 0 }, "action");
  note(s, letterWords(s, letter, r), r.right ? "good" : "warn");
  if (copied(s)) s._note = null;
  if (copied(s)) api.emit("mrna-copied", { length: s.made, byHand: s.hand }, "result");
  after(s, api);
  return r.right;
}
function pull(s, api, way) {
  const r = ride(s, way);
  if (r === null) return null;
  api.emit("crab-pulled", { strand: s.side === "top" ? 1 : 2, direction: way, copied: r ? 1 : 0 }, "action");
  if (r) s._note = null;
  else {
    note(s, `Không nối được! Chữ RNA mới chỉ gắn vào đầu 3′ của mRNA, nên cua phải đọc mạch khuôn từ 3′ sang 5′. Đi hướng này là 5′ sang 3′.`);
    const col = crabColumn(s), i = clamp(col, 0, DUPLEX.top.length - 1);
    s._fall = { t: 0, col, letter: rnaFor(DUPLEX[s.side][i]), way };
  }
  after(s, api);
  return r;
}
function lever(s, api) {
  const r = printWords(s);
  if (!r) return;
  s._pull = 1; s._note = null; s._ink = 0;
  api.emit("words-printed", r, "result");
  after(s, api);
}
function setRollers(s, api, n) {
  s.rollers = clamp(n, 1, 3); s._note = null;
  api.emit("param", { key: "rollers", value: s.rollers }, "param");
  api.sync();
}
function setBase(s, api, index) {
  const r = placeRibosome(s, index);
  if (!r) return;
  api.emit("ribosome-placed", { position: index + 1, right: r.right ? 1 : 0 }, "action");
  if (r.right) s._note = null;
  else note(s, placeWords(s, index, r));
  after(s, api);
}
function bring(s, api, anti) {
  const r = dock(s, anti);
  if (!r) return false;
  api.emit("trna-docked", { codon: s.read + (r.right ? 0 : 1), right: r.right ? 1 : 0 }, "action");
  if (r.right) s._bond = { t: 0 };
  note(s, dockWords(s, anti, r), r.right ? "good" : "warn");
  after(s, api);
  return r.right;
}
function release(s, api) {
  const r = letGo(s);
  if (!r) return;
  if (!r.right) { note(s, `Chưa được: ${r.codon} vẫn gọi tên một amino acid. Chỉ thả dây khi gặp UAA, UAG hoặc UGA.`); return api.sync(); }
  const t = readNow(s);
  s._note = null; s._end = 0; s._auto = false;
  api.emit("translation-done", { codons: t.codons.length, aminoAcids: t.aminoAcids.length, stopped: t.stopped ? 1 : 0 }, "result");
  after(s, api);
}
function edit(s, api, type, pos, base) {
  Object.assign(s, { mutType: type, mutPos: type === "ins" ? pos : Math.max(1, pos), mutBase: base });
  const why = blocked(s), r = applyMutation(s);
  if (!r) { s.mutPos = Math.max(1, s.mutPos); if (why) note(s, why); return api.sync(); }
  s.mutPos = clamp(s.mutPos, 1, s.cur.length);
  s._note = null; s._reveal = null;
  api.emit("gene-edited", r, "action");
  api.sync();
}
function crowd(s, api, what, row) {
  s._met = true;
  const ok = what === "copy" ? addCopy(s) : addRibosome(s, row);
  if (!ok) note(s, what === "copy" ? `Chỉ đủ chỗ cho ${MAX_COPIES} bản mRNA.` : `Bản này kín chỗ rồi: ${MAX_RIBOSOMES} ribosome. Thả vào bản khác, hoặc thêm một bản mRNA.`);
  else { s._note = null; api.emit("river-changed", { copies: s.rows.length, ribosomes: ribosomes(s.rows) }, "action"); }
  api.sync();
}
function overnight(s, api, guess) {
  const r = runNight(s, guess);
  if (!r) return;
  s._note = null; s._night = 0;
  api.emit("night-run", { copies: r.copies, ribosomes: r.ribosomes, chains: r.chains, guess, correct: r.right ? 1 : 0 }, "result");
  if (r.right && !(s.told & bit(11))) { s.told |= bit(11); api.emit("prediction-correct", { question: 11 }, "goal"); }
  api.sync();
}
function act(s, api, id) {
  s._note = null;
  if (id === "finish") s._auto = "copy";
  if (id === "send-out" && sendOut(s)) { s._exit = 0; after(s, api); }
  if (id === "again") return restart(s, api);
  if (id === "second" && secondGene(s)) s._tug = 0;
  if (id === "left") pull(s, api, -1);
  if (id === "right") { if (pull(s, api, 1) === null && s.task === 2) note(s, "Vùng điều hòa ở bên phải nên cua chỉ chạy sang trái, vào trong gene."); }
  if (id === "swap") changeStrand(s, s.side === "top" ? "bottom" : "top");
  if (id === "let-go") release(s, api);
  if (id === "read-on") s._auto = "read";
  if (id === "table") { s.table = !s.table; api.emit("param", { key: "table", value: s.table }, "param"); }
  if (id === "keep") { keepFixing(s); s._reveal = null; }
  if (id === "restore" && restoreGene(s)) { s.mutPos = Math.max(1, s.mutPos); s._reveal = null; api.emit("restore-gene", {}, "action"); }
  if (id === "send" && sendGene(s)) { s._launch = 0; api.emit("gene-sent", {}, "action"); }
  if (id === "order") s._met = true;
  if (id === "clear") clearRiver(s);
  if (id === "next") return goJob(s, api, nextJob(s));
  api.sync();
}
function press(s, api, b) {
  if (b.kind === "pennant") return goJob(s, api, JOBS[b.i]);
  if (b.answer) return answer(s, api, ...b.answer);
  if (b.type) { s.mutType = b.type; s._note = null; api.emit("param", { key: "mutType", value: b.type }, "param"); return api.sync(); }
  if (b.chains) return overnight(s, api, b.chains);
  return act(s, api, b.id);
}

// ---------- drawing the jobs ----------
const glide = (s, key, target, rate) => { const dt = clamp(s._clock - (s[`${key}At`] ?? -9), 0, 0.2); s[`${key}At`] = s._clock; s[key] = s[key] === undefined ? target : s[key] + (target - s[key]) * (1 - Math.exp(-rate * dt)); return s[key]; };
function rail(ctx, pts, width, dna) {
  line(ctx, dna ? "#6d4a12" : "#a3743b", width * 1.35, ...pts); line(ctx, dna ? BRASS : CREAM, width, ...pts);
}
/** Dashed place where the next thing belongs. */
function slotMark(ctx, x, y, w, h, clock, hot) {
  rr(ctx, x - w / 2, y, w, h, 5); ctx.fillStyle = hot ? "rgba(255,240,190,.65)" : `rgba(255,232,160,${0.2 + 0.12 * Math.sin(clock * 4)})`; ctx.fill();
  ctx.setLineDash([5, 4]); ctx.lineDashOffset = -clock * 8; ctx.strokeStyle = hot ? "#fff" : "#ffd76a"; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
}
function lightTable(ctx, g, y0, y1) {
  rr(ctx, g.small ? 2 : 10, y0, g.w - (g.small ? 4 : 20), y1 - y0, g.small ? 8 : 16); ctx.fillStyle = "rgba(10,28,46,.62)"; ctx.fill(); ctx.strokeStyle = "rgba(240,200,119,.55)"; ctx.lineWidth = 1.5; ctx.stroke();
}
function drawCopy(ctx, s, g) {
  const L = g.copy, { cw, ph, yT, yM, yC, n } = L, t = templateNow(s), code = codingOf(t), out = ease(s._exit), done = copied(s);
  const pos = glide(s, "_pos", s.made, 9), shut = ease(s._exit * 1.6);
  s._cam = camera(n * cw, L.seen, (glide(s, "_focus", Math.min(s.made, n - 1) + 0.5, 6)) * cw);
  const X = i => colX(g, s, i), up = i => ease(clamp((pos + 2.4 - i) / 1.6, 0, 1)) * (1 - shut) * 0.74 * ph;
  lightTable(ctx, g, yC - (g.small ? 21 : 42), yT + (g.small ? 6 : 12));
  const k = (g.small ? 84 : 158) / 0.84, cx = X(pos);
  if (!done || s._gone > 0) { ctx.save(); ctx.globalAlpha = done ? s._gone : 1; crab(ctx, clamp(cx, k * 0.4, g.w - k * 0.4), yT + ph * 0.02, k, k * 0.21, s._clock, { sad: s._shake > 0, walk: pos }); ctx.restore(); }
  ctx.save(); ctx.beginPath(); ctx.rect(g.side - 3, g.top, g.w - 2 * g.side + 6, g.room); ctx.clip();
  const cols = Array.from({ length: n }, (_, i) => i).filter(i => X(i) > -cw && X(i) < g.w + cw);
  rail(ctx, cols.flatMap(i => [X(i), yM - up(i)]), ph * 0.09, true); rail(ctx, [X(0) - cw / 2, yT, X(n - 1) + cw / 2, yT], ph * 0.09, true);
  for (const i of cols) { tile(ctx, code[i], X(i), yM - up(i), cw, ph, 1, true); tile(ctx, t[i], X(i), yT, cw, ph, -1, true); }
  if (!done && !question(s)) slotMark(ctx, X(s.made), yM - ph * 0.02, cw - 3, ph * 0.5, s._clock, s._drag?.hot);
  ctx.restore();
  // the copy, and its way out
  ctx.save(); if (!out) { ctx.beginPath(); ctx.rect(g.side - 3, g.top, g.w - 2 * g.side + 6, g.room); ctx.clip(); }
  const tx = out * (g.w + 60), ty = -out * (g.small ? 6 : ph * 1.1);
  for (const i of cols) if (i < s.made && out < 1) {
    const p = i === s.made - 1 ? ease(s._snap ?? 1) : 1, wob = out ? Math.sin(s._clock * 9 + i * 0.7) * 4 * out : 0;
    if (s._hint && done && !out) { rr(ctx, X(i) - cw / 2, yC, cw, yM - yC + ph * 0.6, 3); ctx.fillStyle = code[i] === "T" ? "rgba(255,215,106,.4)" : "rgba(255,255,255,.07)"; ctx.fill(); }
    tile(ctx, rnaFor(t[i]), X(i) + tx, yM + ty + wob - (1 - p) * ph * 0.2, cw, ph, 1, false);
  }
  ctx.restore();
  // ends and names
  const r = g.small ? 9.5 : 17, near = Math.max(0, (L.seen - n * cw) / 2), ex = g.side + near - r - 4, fx = g.w - g.side - near + r + 4, z = g.small ? 9 : 14;
  const topY = yM - up(0), endY = yM - up(n - 1);
  endMark(ctx, "5′", ex, topY + r * 0.6, r, true); endMark(ctx, "3′", fx, endY + r * 0.6, r, true); endMark(ctx, "3′", ex, yT - r * 0.6, r, true); endMark(ctx, "5′", fx, yT - r * 0.6, r, true);
  if (s.made && !out) {
    endMark(ctx, "5′", ex, yM + r * 0.9, r, false); if (!g.small) txt(ctx, "mRNA", ex - 2, yM + r * 2.6, { size: 13, color: CREAM });
    if (done) endMark(ctx, "3′", fx, yM + r * 0.9, r, false); else endMark(ctx, "3′", Math.min(X(s.made) + cw, fx), yM + r * 0.9, r * 0.85, false);
  }
  chip(ctx, "mạch mã hóa", g.small ? 6 : 22, yC - (g.small ? 11 : 22), z);
  chip(ctx, "mạch khuôn", cx > g.w / 2 && !done ? (g.small ? 6 : 22) : g.w - (g.small ? 6 : 22), yT + (g.small ? 17 : 32), z, { align: cx > g.w / 2 && !done ? "left" : "right" });
  if (g.small && s.made && !out) chip(ctx, "mRNA", g.w - 6, yC - 11, z, { align: "right", back: CREAM, color: INK });
  if (s.out && s._exit >= 1) block(ctx, `mRNA: 5′ ${transcribe(t)} 3′`, g.w / 2, yC - (g.small ? 2 : 4) + ph * 0.2, g.w - 2 * g.side, ph * 0.5, { size: g.small ? 13 : 20, color: CREAM, align: "center", min: 7 });
  if (done && !s.out) txt(ctx, `${n} chữ`, g.w / 2, yT + (g.small ? 17 : 32), { size: z, color: CREAM });
}
function drawStrand(ctx, s, g) {
  const L = g.strand, { cw, ph, n } = L, X = i => L.side + (i + 0.5) * cw, col = glide(s, "_pos2", crabColumn(s), 10), tug = s._tug ?? 0;
  const [a, b] = s.task === 1 ? [4, col] : [col, 11], half = 0.37 * ph;
  const open = i => half * ease(clamp(1.9 - Math.max(a - i, i - b, 0) * 0.8, 0, 1)) * (question(s) && s.task === 2 ? 0 : 1);
  const yTop = i => L.yTop - open(i), yBot = i => L.yBottom + open(i);
  lightTable(ctx, g, L.yTop - half - ph * 0.22, L.yBottom + half + ph * 0.22);
  const up = s.side === "top", k = crabSize(g), cx = X(col) + tug, crabY = up ? L.yTop - half - ph * 0.02 : L.yBottom + half + ph * 0.02;
  const lifted = s._drag?.kind === "crab" ? (s._drag.y - s._drag.sy) * (s.task === 2 && s.went === 0 ? 1 : 0) : 0;
  if (!(s.task === 2 && question(s))) crab(ctx, clamp(cx, k * 0.5, g.w - k * 0.5), crabY + clamp(lifted, -g.room * 0.5, g.room * 0.5), k, k * 0.21, s._clock, { up, sad: !!s._fall, walk: col });
  const cols = Array.from({ length: n }, (_, i) => i);
  rail(ctx, cols.flatMap(i => [X(i), yTop(i)]), ph * 0.09, true); rail(ctx, cols.flatMap(i => [X(i), yBot(i)]), ph * 0.09, true);
  for (const i of cols) { tile(ctx, DUPLEX.top[i], X(i), yTop(i), cw, ph, 1, true); tile(ctx, DUPLEX.bottom[i], X(i), yBot(i), cw, ph, -1, true); }
  const made = Array.from({ length: s.went }, (_, i) => (s.task === 1 ? 4 + i : 11 - i));
  for (const i of made) up ? tile(ctx, rnaFor(DUPLEX.top[i]), X(i), yTop(i) + ph, cw, ph, -1, false) : tile(ctx, rnaFor(DUPLEX.bottom[i]), X(i), yBot(i) - ph, cw, ph, 1, false);
  const r = g.small ? 10 : 19, l = L.side - r - (g.small ? 5 : 12), q = g.w - l;
  endMark(ctx, "5′", l, L.yTop + r * 0.4, r, true); endMark(ctx, "3′", q, L.yTop + r * 0.4, r, true); endMark(ctx, "3′", l, L.yBottom - r * 0.4, r, true); endMark(ctx, "5′", q, L.yBottom - r * 0.4, r, true);
  if (s.went) { // the two ends of the copy
    const y = i => (up ? yTop(i) + ph - ph * 0.12 : yBot(i) - ph + ph * 0.12), i0 = made[0], i1 = made.at(-1), d = s.task === 1 ? 1 : -1, rs = Math.min(r * 0.8, cw * 0.36);
    if (X(i0) - d * cw > L.side - cw * 0.2 && X(i0) - d * cw < g.w - L.side + cw * 0.2) endMark(ctx, "5′", X(i0) - d * cw * 0.9, y(i0), rs, false); else endMark(ctx, "5′", clamp(X(i0) - d * cw * 1.1, rs + 1, g.w - rs - 1), (L.yTop + L.yBottom) / 2, rs, false);
    const e = X(i1) + d * cw * 0.95; endMark(ctx, "3′", clamp(e, rs + 1, g.w - rs - 1), e < L.side || e > g.w - L.side ? (L.yTop + L.yBottom) / 2 : y(i1), rs, false);
  }
  const z = g.small ? 9.5 : 14, away = up ? L.yBottom + half + ph * 0.22 + (g.small ? 14 : 28) : L.yTop - half - ph * 0.22 - (g.small ? 14 : 28);
  if (s._fall) { // the letter that found no 3′ end
    const f = s._fall, u = f.t, x = X(clamp(f.col, 0, 11)) + f.way * cw * (0.5 + u * 1.4), y0 = up ? L.yTop - half + ph : L.yBottom + half - ph;
    ctx.save(); ctx.globalAlpha = clamp(1.7 - u * 1.5, 0, 1); ctx.translate(x, y0 + ph * 0.2 + (u * u * 1.5 - u * 0.4) * ph); ctx.rotate(f.way * u * 3); tile(ctx, f.letter, 0, 0, cw * 1.05, ph, up ? -1 : 1, false); ctx.restore();
  }
  if (s.task === 1) { if (!question(s)) chip(ctx, "Cua đọc mạch dưới", g.w / 2, away, z, { align: "center" }); }
  else {
    if (!rideDone(s)) chip(ctx, "◀ vùng điều hòa (promoter)", g.w - (g.small ? 6 : 24), away, z, { align: "right", back: MUSTARD, color: INK });
    else chip(ctx, `mRNA: 5′-${messageFrom("top")}-3′`, g.w / 2, away, g.small ? 12 : 19, { align: "center", back: CREAM, color: INK });
    if (question(s)) { chip(ctx, "mạch trên", g.small ? 6 : 24, L.yTop - half - ph * 0.22 - (g.small ? 14 : 28), z); chip(ctx, "mạch dưới", g.small ? 6 : 24, L.yBottom + half + ph * 0.22 + (g.small ? 14 : 28), z); }
  }
}
function drawWord(ctx, s, g) {
  const L = g.word, { small } = g, on = wasPrinted(s, s.rollers), lit = on ? namedBy(s.rollers) : 0, told = s.qExtra !== "" && s.rollers === 3, fh = L.rowH * (small ? 0.56 : 0.6), ink = s._ink ?? 1;
  for (const r of [0, 1]) { const y = L.y0 + r * L.rowH + 3; line(ctx, "#f7e3bd", small ? 1.6 : 3, 2, y - 2, g.w - 2, y - 2); }
  AMINO.forEach((aa, i) => {
    const x = L.x0 + ((i % 10) + 0.5) * L.cw, y = L.y0 + Math.floor(i / 10) * L.rowH + 3, named = i < lit && ink * 20 >= i % 20;
    flag(ctx, aa, x, y, L.fw, fh, { dim: !named, sway: s._clock * 1.8 + i, mark: s._pick === aa ? "#ffd76a" : "" });
    const w = L.cw - (small ? 3 : 10), ty = y + fh + (small ? 3 : 7), th = small ? 15 : 27;
    rr(ctx, x - w / 2, ty, w, th, 3); ctx.fillStyle = named ? CREAM : "rgba(10,28,46,.5)"; ctx.fill();
    const word = s.rollers === 1 ? BASES[i] : s.rollers === 2 ? BASES[i >> 2] + BASES[i & 3] : told ? `${codonsOf(aa).length} tên` : codonsOf(aa)[0];
    txt(ctx, named ? word : "–", x, ty + th / 2 + 0.5, { size: small ? 10 : 17, weight: 800, color: named ? INK : "#9db2c4", max: w - 2 });
  });
  const M = L.machine, k = L.slot;
  rr(ctx, M.x, M.y, M.w, M.h, small ? 10 : 18); ctx.fillStyle = slope(ctx, 0, M.y, 0, M.y + M.h, "#e06a50", "#a83c2c"); shadow(ctx, 12, 4); ctx.fill(); flat(ctx);
  rr(ctx, M.x + 4, M.y + 4, M.w - 8, M.h - 8, small ? 8 : 14); ctx.strokeStyle = "rgba(255,236,200,.45)"; ctx.lineWidth = 1.5; ctx.stroke();
  const sum = Array(s.rollers).fill("4").join(" × ");
  txt(ctx, on ? `${s.rollers > 1 ? `${sum} = ` : ""}${wordsOf(s.rollers)} tên` : `${sum}${s.rollers > 1 ? " = ?" : " chữ, ? tên"}`, M.x + M.w / 2, M.y + (L.slotY - M.y) / 2 + 2, { size: small ? 14 : 24, weight: 800, color: CREAM });
  for (let i = 0; i < 3; i++) {
    const x = M.x + (small ? 11 : 20) + (i + 0.5) * (k + (small ? 6 : 10)), y = L.slotY + k / 2;
    rr(ctx, x - k * 0.45, y - k * 0.48, k * 0.9, k * 0.96, 7); ctx.fillStyle = "rgba(40,10,6,.45)"; ctx.fill();
    if (i < s.rollers && !(s._drag?.from === "slot" && s._drag.moved && i === s.rollers - 1)) drum(ctx, x, y, k, (s._pull ?? 0) * (7 + i * 3) + i);
    else if (i === s.rollers && !question(s)) slotMark(ctx, x, y - k * 0.42, k * 0.8, k * 0.84, s._clock, s._drag?.hot);
  }
  const V = L.lever, tilt = ease(s._pull ?? 0) * 1.5 - 0.3, ex = V.x + Math.sin(tilt) * V.len * 0.35, ey = V.y - Math.cos(tilt) * V.len;
  line(ctx, "#c9d4dd", small ? 6 : 11, V.x, V.y, ex, ey); oval(ctx, V.x, V.y, small ? 9 : 17); ctx.fillStyle = INK; ctx.fill(); oval(ctx, ex, ey, small ? 9.5 : 17); ctx.fillStyle = MUSTARD; shadow(ctx, 6, 2); ctx.fill(); flat(ctx);
  if (!question(s) && !on) txt(ctx, "gạt cần", V.x, V.y + (small ? 17 : 32), { size: small ? 9.5 : 14, color: CREAM });
  const tx = V.x + (small ? 20 : 60), tw = g.w - tx - (small ? 4 : 20), ty = M.y + M.h / 2;
  if (told) {
    const aa = s._pick ?? STOP, names = codonsOf(aa);
    rr(ctx, tx, M.y, tw, M.h, 8); ctx.fillStyle = "rgba(255,244,222,.95)"; ctx.fill();
    txt(ctx, aa === STOP ? "Kết thúc" : aa, tx + tw / 2, M.y + (small ? 13 : 24), { size: small ? 13 : 22, weight: 800, color: aa === STOP ? "#c02c1d" : INK, max: tw - 6 });
    names.forEach((c, i) => { const two = small || names.length > 3, rows = 3, cx = two ? tx + tw * (i < 3 ? 0.27 : 0.73) : tx + tw / 2; txt(ctx, c, names.length <= 3 ? tx + tw / 2 : cx, M.y + (small ? 36 : 66) + (i % rows) * (small ? 22 : 40), { size: small ? 12.5 : 22, weight: 700, max: names.length <= 3 ? tw - 6 : tw / 2 - 2 }); });
  } else if (on) {
    txt(ctx, `${lit}/20`, tx + tw / 2, ty - (small ? 12 : 20), { size: small ? 25 : 48, weight: 800, color: lit === 20 ? "#9fe8b4" : "#ffd76a" });
    block(ctx, lit === 20 ? `cờ có tên, dư ${wordsOf(3) - 20} tên` : "cờ có tên", tx + tw / 2, ty + (small ? 19 : 32), tw, small ? 40 : 60, { size: small ? 11 : 18, color: CREAM, align: "center" });
  } else if (!question(s)) block(ctx, "Máy in mọi tên có thể có", tx + tw / 2, ty, tw, 80, { size: small ? 11 : 18, color: CREAM, align: "center" });
  if (!question(s) && s.rollers < 3) txt(ctx, small ? "Kéo bánh chữ vào máy:" : "Kéo thêm bánh chữ vào máy:", small ? 6 : 40, g.tray.y + g.tray.h / 2 + 1, { size: small ? 10.5 : 17, color: CREAM, align: "left" });
  else if (!question(s)) txt(ctx, small ? "Kéo bánh chữ ra để bớt" : "Kéo bánh chữ ra khỏi máy để tên ngắn lại", small ? 6 : 40, g.tray.y + g.tray.h / 2 + 1, { size: small ? 10.5 : 17, color: CREAM, align: "left" });
}
function drawRead(ctx, s, g) {
  const L = g.read, { cw, ph, yT, n } = L, m = mrnaNow(s), t = readNow(s), c = s._clock, bond = s._bond?.t ?? 9, end = s._end ?? 0;
  if (bond > 0.95) glide(s, "_cab", Math.max(0, s.read - 1), 7); else s._cabAt = c;
  const cab = s._cab, focus = s.placed ? t.start + 3 * cab + 3 : (s._look ?? L.seen / cw / 2);
  s._cam = camera(n * cw, L.seen, glide(s, "_eye", clamp(focus, 0, n), 7) * cw);
  const X = i => colX(g, s, i), at = k => X(t.start + 3 * k + 1), hutX = s.placed ? X(t.start + 3 * cab) - cw / 2 : 0, alive = s.placed && end < 0.9;
  // chain on its rope
  const flags = t.aminoAcids.slice(0, s.read), flying = s.read > 0 && bond < 0.95 && !s.ended, hung = flying ? flags.slice(0, -1) : flags;
  const cx0 = g.small ? 12 : 40, step = Math.min(L.fw + 5, (g.w - cx0 - 14) / Math.max(7, t.aminoAcids.length + 1)), fw = Math.min(L.fw, step - 2), cy = L.chainY + (s.ended ? Math.sin(c * 1.4) * 2 : 0);
  const pole = k => ({ x: at(k) - cw * 0.55, y: yT - ph - L.gull - L.fh + 2 });
  if (s.placed && alive) { ctx.save(); ctx.globalAlpha = (s.read ? 1 : 0.5) * clamp(1 - end * 1.4, 0, 1); hut(ctx, hutX, yT, L, "back", { lift: (1 - ease(s._roof ?? 0)) * (g.small ? 12 : 34) + end * 40, glow: s.ended || (s.read && bond < 1.2) ? -1 : s.read ? 1 : 0, clock: c }); ctx.restore(); }
  // tRNA at work: the one that has just come, the one that holds the chain, the empty one that leaves
  const work = [];
  if (s.placed && end < 1.2) {
    const last = s.read - 1;
    if (last >= 0) work.push({ k: last, off: 0 });
    if (last >= 1 && bond < 1.9) work.push({ k: last - 1, off: Math.max(0, bond - 0.95) });
  }
  for (const w of work) {
    const u = w.off + (s.ended ? end : 0), x = at(w.k) - u * (g.small ? 60 : 130), y = yT - ph - u * u * (g.small ? 70 : 130), rest = w.k === s.read - 1 && bond < 0.45 ? 1 - ease(bond * 2.6) : 0;
    ctx.save(); ctx.globalAlpha = clamp(1.3 - u * 1.4, 0, 1); carrier(ctx, anticodon(t.codons[w.k]), x, y - rest * ph * 0.25, L, { bare: !(w.k === s.read - 1 && bond < 0.45), flap: u ? c * 22 : 0, ends: false, sway: c * 2 }); ctx.restore();
  }
  if (hung.length || flying) {
    const holder = s.ended ? null : flying && s.read > 1 ? pole(s.read - 2) : flying ? null : pole(s.read - 1);
    if (hung.length) chain(ctx, hung, cx0, cy, step, fw, L.fh * (g.small ? 1.05 : 1.12), c, { tail: holder && { x: holder.x, y: holder.y } });
    if (flying && bond >= 0.45) { const u = ease((bond - 0.45) * 2), a = at(s.read - 1), y0 = yT - ph - L.gull - L.fh; flag(ctx, flags.at(-1), mix(a, cx0 + (s.read - 0.5) * step, u), mix(y0, cy - 1, u) - Math.sin(u * Math.PI) * 6, mix(L.fw, fw, u), L.fh * mix(1, g.small ? 1.05 : 1.12, u), {}); }
  }
  // paper tape on its rail
  ctx.fillStyle = "#6a4229"; ctx.fillRect(0, yT + ph * 0.02, g.w, ph * 0.13); ctx.fillStyle = "#c08d62"; ctx.fillRect(0, yT + ph * 0.02, g.w, ph * 0.035);
  for (let x = g.small ? 20 : 50; x < g.w; x += g.small ? 80 : 170) { ctx.fillStyle = "#55331f"; ctx.fillRect(x, yT + ph * 0.15, g.small ? 6 : 12, g.bottom - yT - ph * 0.15); }
  ctx.save(); ctx.beginPath(); ctx.rect(g.side - 3, 0, g.w - 2 * g.side + 6, g.h); ctx.clip();
  rail(ctx, [X(0) - cw / 2, yT, X(n - 1) + cw / 2, yT], ph * 0.08, false);
  for (let i = 0; i < n; i++) if (X(i) > -cw && X(i) < g.w + cw) tile(ctx, m[i], X(i), yT, cw, ph, -1, false);
  if (s.placed) t.codons.forEach((codon, k) => { if (k < s.read || (k === s.read && !s.ended) || s.ended) line(ctx, k < s.read ? "#8fe0a8" : "#ffd76a", g.small ? 2.4 : 4, at(k) - 1.36 * cw, yT + ph * 0.1, at(k) + 1.36 * cw, yT + ph * 0.1); });
  if (s.ended && s._end > 0.8) t.codons.forEach((codon, k) => txt(ctx, CODON_TABLE[codon] === STOP ? "kết thúc" : CODON_TABLE[codon], at(k), yT + ph * 0.3 + 4, { size: g.small ? 11 : 18, color: CREAM, halo: "rgba(16,30,52,.8)" }));
  ctx.restore();
  if (s._drag?.kind === "base" && s._drag.at != null) { rr(ctx, X(s._drag.at) - cw / 2, yT - ph * 0.62, 3 * cw, ph * 0.7, 6); ctx.strokeStyle = "#ffd76a"; ctx.lineWidth = 3; ctx.stroke(); }
  if (alive) { ctx.save(); ctx.globalAlpha = clamp(1 - end * 1.4, 0, 1); hut(ctx, hutX, yT + end * 20, L, "front"); ctx.restore(); }
  const r = g.small ? 10 : 18, near = Math.max(0, (L.seen - n * cw) / 2); endMark(ctx, "5′", g.side + near - r - 4, yT - r * 0.6, r); endMark(ctx, "3′", g.w - g.side - near + r + 4, yT - r * 0.6, r);
  if (!s.placed) chip(ctx, "mRNA", g.small ? 5 : 22, yT - ph * 0.62 - (g.small ? 12 : 22), g.small ? 9.5 : 14, { back: CREAM, color: INK });
  if (!s.placed && n * cw > L.seen) chip(ctx, "◀ kéo băng để xem tiếp ▶", g.w - (g.small ? 5 : 22), yT - ph * 0.62 - (g.small ? 12 : 22), g.small ? 9.5 : 14, { align: "right" });
  if (s.ended) { const y = cy + L.fh * 1.12 + (g.small ? 13 : 26); chip(ctx, s.read ? `Chuỗi polypeptide: ${s.read} amino acid` : "Không có amino acid nào", g.w / 2, y, g.small ? 10.5 : 17, { align: "center" }); }
}
const LABELS5 = ["không đổi", "đổi 1 cờ", "đứt sớm", "lệch khung", "cứu khung"];
function drawTypo(ctx, s, g) {
  const L = g.typo, { cw, ph, n } = L, t = s.cur, code = codingOf(t), m = transcribe(t), old = templateNow(s), now = readNow({ gene: "own", own: t }), before = readNow(s), { small } = g;
  const known = s.turn !== "guess", shown = s._reveal == null ? 99 : s._reveal / 0.32;
  lightTable(ctx, g, g.top + 2, L.y0 + L.rows * L.rowH - (small ? 5 : 10));
  const r = small ? 7.5 : 15;
  for (let i = 0; i < n; i++) {
    const { x, y } = letterAt(L, i), hot = s._drag?.at === i && s._drag.hot;
    if (known && now.start >= 0) { const k = Math.floor((i - now.start) / 3); if (i >= now.start && k < now.codons.length && k < shown) { const stop = CODON_TABLE[now.codons[k]] === STOP; ctx.fillStyle = stop ? "#f6a594" : k === 0 ? "#a9e3bb" : k % 2 ? "#ffe0a0" : "#cfe6f5"; ctx.fillRect(x - cw / 2, y + ph + (small ? 3 : 8), cw, L.strip); } else { ctx.fillStyle = "#e9dcc2"; ctx.fillRect(x - cw / 2, y + ph + (small ? 3 : 8), cw, L.strip); } }
    else { ctx.fillStyle = "#e9dcc2"; ctx.fillRect(x - cw / 2, y + ph + (small ? 3 : 8), cw, L.strip); }
    tile(ctx, code[i], x, y, cw, ph, 1, true); tile(ctx, t[i], x, y + ph, cw, ph, -1, true);
    txt(ctx, m[i], x, y + ph + (small ? 3 : 8) + L.strip / 2 + 0.5, { size: small ? 11.5 : 18, weight: 700 });
    if (hot) { rr(ctx, x - cw / 2, y - 3, cw, ph + 6, 5); ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke(); }
  }
  if (known && now.start >= 0) now.codons.forEach((_, k) => { if (k < shown) for (const d of [0, 3]) { const i = now.start + 3 * k + d; if (i % L.cols === 0 && d === 3) continue; if (i > n) continue; const p = i < n ? letterAt(L, i) : { x: letterAt(L, n - 1).x + cw, y: letterAt(L, n - 1).y }; line(ctx, INK, small ? 1.2 : 2, p.x - cw / 2, p.y + ph + (small ? 3 : 8), p.x - cw / 2, p.y + ph + (small ? 3 : 8) + L.strip); } });
  const first = letterAt(L, 0), last = letterAt(L, n - 1);
  endMark(ctx, "5′", first.x - cw / 2 - r - 1, first.y + r * 0.5, r, true); endMark(ctx, "3′", first.x - cw / 2 - r - 1, first.y + ph - r * 0.5, r, true);
  endMark(ctx, "3′", last.x + cw / 2 + r + 1, last.y + r * 0.5, r, true); endMark(ctx, "5′", last.x + cw / 2 + r + 1, last.y + ph - r * 0.5, r, true);
  if (!small) txt(ctx, "mRNA", first.x - cw / 2 - 3, first.y + ph + 8 + L.strip / 2, { size: 12.5, color: CREAM, align: "right" });
  if (s._drag?.kind === "dna" && s.mutType === "ins" && s._drag.gap != null) { const i = s._drag.gap, p = i < n && (i === 0 || i % L.cols) ? letterAt(L, i) : { x: letterAt(L, i - 1).x + cw, y: letterAt(L, i - 1).y }; line(ctx, "#fff", 4, p.x - cw / 2, p.y - 4, p.x - cw / 2, p.y + ph + 4); }
  if (s.edits && s.turn !== "edit") { // where the last change is
    const gone = s.lastType === 2, i = gone ? Math.min(s.lastPos - 1, n - 1) : s.lastType === 1 ? s.lastPos : s.lastPos - 1, p = letterAt(L, i), pulse = 0.6 + 0.4 * Math.sin(s._clock * 5);
    ctx.strokeStyle = `rgba(255,215,106,${pulse})`; ctx.lineWidth = small ? 2.5 : 4;
    if (gone) { const x = p.x + (s.lastPos - 1 > n - 1 ? cw / 2 : -cw / 2); line(ctx, `rgba(255,215,106,${pulse})`, small ? 3 : 5, x, p.y - 4, x, p.y + ph + 4); } else { rr(ctx, p.x - cw / 2, p.y - 3, cw, ph + 6, 5); ctx.stroke(); }
  }
  // the two chains
  const x0 = small ? 36 : 96, count = Math.max(before.aminoAcids.length, s.turn === "show" ? now.aminoAcids.length : 0, 6), fh = L.chainH - (small ? 5 : 12), step = Math.min(small ? 44 : 112, (g.w - x0 - 6) / count), fw = Math.min(step - 2, fh * 1.15);
  const y1 = L.chainY + (small ? 3 : 8), y2 = y1 + L.chainH;
  chip(ctx, "Gốc", small ? 3 : 16, y1 + fh / 2, small ? 9.5 : 15); chip(ctx, s.edits ? "Mới" : "Mới?", small ? 3 : 16, y2 + fh / 2, small ? 9.5 : 15, { back: s.edits ? "#b5452f" : "rgba(18,40,62,.88)" });
  if (before.aminoAcids.length) chain(ctx, before.aminoAcids, x0, y1, step, fw, fh, s._clock); else txt(ctx, "không có AUG nên không có dây", x0, y1 + fh / 2, { size: small ? 10 : 16, color: CREAM, align: "left" });
  if (s.turn === "show") {
    const list = now.aminoAcids.slice(0, Math.floor(shown)), diff = differences(old, t);
    if (now.aminoAcids.length) chain(ctx, list, x0, y2, step, fw, fh, s._clock + 1, { marks: diff });
    else if (s._reveal == null) txt(ctx, "không có dây cờ nào", x0, y2 + fh / 2, { size: small ? 11 : 17, color: CREAM, align: "left" });
  } else if (s.turn === "guess") chain(ctx, [null, null, null], x0, y2, step, fw, fh, s._clock + 1);
  else if (!small || !s.edits) txt(ctx, "dây mới sẽ hiện ở đây", x0, y2 + fh / 2, { size: small ? 10.5 : 16, color: "rgba(255,244,222,.75)", align: "left" });
  // the five kinds to collect
  const by = y2 + L.chainH + (small ? 5 : 16), bw = (g.w - (small ? 8 : 32)) / 5;
  LABELS5.forEach((text, i) => { const has = (s.stamps & bit(i)) !== 0 && !(s._reveal != null && i === s._newStamp); rr(ctx, (small ? 4 : 16) + i * bw + 2, by - (small ? 7 : 14), bw - 4, small ? 14 : 28, 7); ctx.fillStyle = has ? "#1c8a58" : "rgba(10,28,46,.6)"; ctx.fill(); txt(ctx, `${has ? "✓ " : ""}${text}`, (small ? 4 : 16) + (i + 0.5) * bw, by + 0.5, { size: small ? 9.5 : 15, color: has ? WHITE : "#c9d8e4", max: bw - 8 }); });
}
/** The foreign ship. (x, y) = middle of the waterline, k = length. */
function ship(ctx, x, y, k, clock, name) {
  ctx.save(); ctx.translate(x, y + Math.sin(clock * 1.3) * k * 0.008); ctx.rotate(Math.sin(clock * 0.9) * 0.008); ctx.scale(k / 100, k / 100);
  ctx.fillStyle = "#4e8f4a"; ctx.beginPath(); ctx.moveTo(-50, -20); ctx.lineTo(50, -20); ctx.quadraticCurveTo(48, 6, 30, 8); ctx.lineTo(-34, 8); ctx.quadraticCurveTo(-47, 6, -50, -20); ctx.fill();
  ctx.fillStyle = "#f3e7c4"; ctx.fillRect(-49, -14, 98.6, 4);
  for (let i = 0; i < 5; i++) { oval(ctx, -28 + i * 14, -3, 3.4); ctx.fillStyle = "#ffe9a8"; ctx.fill(); ctx.strokeStyle = "#2c5a2b"; ctx.lineWidth = 1.2; ctx.stroke(); }
  rr(ctx, -20, -40, 36, 20, [9, 9, 0, 0]); ctx.fillStyle = "#6fb062"; ctx.fill(); for (let i = 0; i < 3; i++) { rr(ctx, -15 + i * 10, -34, 7, 8, 2); ctx.fillStyle = "#ffe9a8"; ctx.fill(); }
  line(ctx, "#4b2f1c", 2, 32, -20, 32, -46); ctx.fillStyle = "#6fb062"; poly(ctx, 33, -46, 47, -41, 33, -36); ctx.fill();
  for (let i = 0; i < 3; i++) { ctx.strokeStyle = "#4e8f4a"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-49, -10 + i * 5); ctx.quadraticCurveTo(-58, -14 + i * 7 + Math.sin(clock * 4 + i) * 3, -66, -8 + i * 6); ctx.stroke(); }
  ctx.fillStyle = "#1f6a75"; rr(ctx, -56, 5, 112, 5, 3); ctx.fill();
  ctx.restore();
  chip(ctx, name, x, y + (k > 150 ? 32 : 17), k > 150 ? 17 : 11, { align: "center" });
}
function drawNight(ctx, s, g) {
  const list = translate(INSULIN).aminoAcids, c = s._clock, { small } = g;
  if (!s._met || !s.sent) {
    const P = nightSpots(g), fw = small ? 38 : 82, fh = small ? 38 : 80, step = fw + (small ? 4 : 10), x0 = small ? 92 : 300;
    lighthouse(ctx, small ? 40 : 110, g.top + g.room * (small ? 0.42 : 0.4), small ? 74 : 178); chip(ctx, "tế bào người", small ? 4 : 30, g.top + g.room * (small ? 0.42 : 0.4) + (small ? 12 : 30), small ? 9.5 : 16);
    ship(ctx, P.ship[0], P.ship[1], P.shipK, c, "vi khuẩn");
    txt(ctx, "dây của người", x0, P.chain - (small ? 11 : 24), { size: small ? 10.5 : 17, color: CREAM, align: "left", halo: "rgba(30,20,50,.6)" });
    chain(ctx, list, x0, P.chain, step, fw, fh, c);
    txt(ctx, "dây của vi khuẩn", x0, P.other - (small ? 11 : 24), { size: small ? 10.5 : 17, color: CREAM, align: "left", halo: "rgba(30,20,50,.6)" });
    const shown = !s.sent ? 0 : s._launch == null ? 9 : (s._launch - 0.9) / 0.4;
    chain(ctx, list.map((aa, i) => (i < shown ? aa : null)), x0, P.other, step, fw, fh, c + 2);
    if (!s.sent && !(s._drag?.kind === "plate" && s._drag.moved) && s._fly?.kind !== "plate") plate(ctx, ...P.gene, small ? 74 : 140, "gene insulin");
    if (s.sent) plate(ctx, P.ship[0] - P.shipK * 0.02, P.ship[1] - P.shipK * 0.5, small ? 48 : 96, "gene insulin");
    return;
  }
  const L = g.night, night = s._night, total = PER_NIGHT + 0.36, T = night == null ? 0 : (night / 6) * total;
  const passes = s.rows.flatMap((r, i) => Array.from({ length: r }, (_, j) => ({ i, j, u: night == null ? null : clamp(T - j * 0.18, 0, PER_NIGHT) })));
  const ready = night == null ? s.chains : passes.reduce((t, p) => t + Math.floor(p.u + 1e-9), 0);
  // the order: twelve hooks for twelve chains
  const oy = g.top + (small ? 13 : 27), ow = (g.w - (small ? 166 : 304)) / ORDER, ox = small ? 64 : 150;
  txt(ctx, `Đơn: ${ORDER} dây`, small ? 4 : 20, oy, { size: small ? 10 : 17, color: CREAM, align: "left", halo: "rgba(30,20,50,.6)" });
  for (let i = 0; i < ORDER; i++) { const x = ox + i * ow; rr(ctx, x, oy - ow * 0.4, ow - 3, ow * 0.8, 3); ctx.fillStyle = "rgba(20,24,50,.5)"; ctx.fill(); if (i < ready) list.slice(1).forEach((aa, k) => { ctx.save(); ctx.translate(x + 1 + k * ((ow - 5) / 5), oy - ow * 0.3); pattern(ctx, AMINO.indexOf(aa), (ow - 5) / 5, ow * 0.6); ctx.restore(); }); }
  if (ready > ORDER) txt(ctx, `+${ready - ORDER}`, Math.min(g.w - 14, ox + ORDER * ow + 10), oy, { size: small ? 11 : 18, color: "#ffd76a", halo: "rgba(30,20,50,.7)" });
  const hx = small ? 3 : 10, hy = g.top + (small ? 27 : 56), hh = g.bottom - hy - (small ? 3 : 8); // inside the green ship
  rr(ctx, hx, hy, g.w - 2 * hx, hh, small ? 20 : 46); ctx.fillStyle = "rgba(142,196,120,.24)"; ctx.fill(); ctx.strokeStyle = "#4e8f4a"; ctx.lineWidth = small ? 5 : 10; ctx.stroke(); ctx.strokeStyle = "#a6d38f"; ctx.lineWidth = small ? 1.5 : 3; ctx.stroke();
  txt(ctx, small ? "trong vi khuẩn" : "trong tế bào vi khuẩn", hx + (small ? 14 : 34), hy + (small ? 11 : 22), { size: small ? 9.5 : 14, color: "#f2fbe9", align: "left", halo: "rgba(30,60,50,.75)" });
  plate(ctx, small ? 28 : 78, L.y(1.4), small ? 46 : 112, "gene");
  s.rows.forEach((r, i) => {
    const y = L.y(i), hot = s._drag?.row === i;
    ctx.strokeStyle = "rgba(255,240,200,.5)"; ctx.setLineDash([4, 5]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(small ? 40 : 122, L.y(1.4)); ctx.quadraticCurveTo(L.x0 - 8, L.y(1.4), L.x0 + 2, y); ctx.stroke(); ctx.setLineDash([]);
    rr(ctx, L.x0, y - (small ? 6 : 11), L.x1 - L.x0, small ? 10 : 18, 3); ctx.fillStyle = CREAM; shadow(ctx, 6, 3); ctx.fill(); flat(ctx); if (hot) { ctx.strokeStyle = "#ffd76a"; ctx.lineWidth = 3; ctx.stroke(); }
    const w = (L.x1 - L.x0 - 12) / INSULIN.length; [...INSULIN].forEach((b, k) => { const x = L.x0 + 6 + (k + 0.5) * w; if (small) { ctx.fillStyle = LETTER[b]; ctx.fillRect(x - w * 0.32, y - 4, w * 0.64, 6); } else txt(ctx, b, x, y - 1.5, { size: 13, weight: 800, color: LETTER[b] }); });
    txt(ctx, "5′", L.x0 - (small ? 6 : 12), y - 1, { size: small ? 8.5 : 13, color: CREAM, halo: "rgba(20,40,60,.8)" }); txt(ctx, "3′", L.x1 + (small ? 6 : 14), y - 1, { size: small ? 8.5 : 13, color: CREAM, halo: "rgba(20,40,60,.8)" });
  });
  if (night == null && s.rows.length < MAX_COPIES && s._drag?.kind !== "roll") { // room for one more copy
    const y = L.y(s.rows.length), h = small ? 12 : 24;
    ctx.setLineDash([6, 6]); rr(ctx, L.x0, y - h / 2, L.x1 - L.x0, h, 4); ctx.strokeStyle = "rgba(255,240,200,.45)"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]);
    txt(ctx, "chỗ cho một bản mRNA nữa", (L.x0 + L.x1) / 2, y + 0.5, { size: small ? 9 : 14, weight: 600, color: "rgba(255,244,222,.85)" });
  }
  const k = Math.min(small ? 34 : 62, L.gap * 0.62);
  for (const p of passes) {
    const span = L.x1 - L.x0 - k * 1.2, f = p.u == null ? (p.j + 0.5) / s.rows[p.i] : p.u >= PER_NIGHT ? null : p.u % 1, y = L.y(p.i);
    if (f == null) continue;
    const x = L.x0 + k * 0.6 + f * span;
    smallHut(ctx, x, y, k);
    if (p.u != null) { const n = Math.floor(f * 6.99), q = k * 0.24; for (let a = 0; a < n; a++) { ctx.save(); ctx.translate(x - k * 0.4 - (n - a) * q, y - k * 0.98); pattern(ctx, AMINO.indexOf(list[a]), q * 0.94, q * 0.94); ctx.restore(); } }
  }
  if (s._drag?.kind === "roll" && s._drag.moved && s.rows.length < MAX_COPIES) slotMark(ctx, (L.x0 + L.x1) / 2, L.y(s.rows.length) - 10, L.x1 - L.x0, 20, c, s._drag.hot);
  if (night != null) { const d = night / 6; ctx.fillStyle = `rgba(12,14,46,${0.5 * Math.sin(Math.PI * Math.min(1, d * 1.05))})`; ctx.fillRect(0, g.top, g.w, g.room); }
}

// ---------- header, tray, table ----------
const TONE = { ask: INK, do: INK, good: GOOD, warn: WARN };
function drawHeader(ctx, s, g) {
  const { w, small, top } = g, i = JOBS.indexOf(s.job), said = speech(s), row = small ? 25 : 48;
  ctx.fillStyle = CREAM; shadow(ctx, 10, 3, 0.4); ctx.fillRect(0, 0, w, top); flat(ctx);
  ctx.fillStyle = CORAL; ctx.fillRect(0, top - (small ? 3 : 5), w, small ? 3 : 5);
  line(ctx, "#a3743b", small ? 1.6 : 3, 0, small ? 3 : 5, w, small ? 3 : 5);
  if (!small) gull(ctx, 46, top - 6, 66, { cap: true, flap: s._party != null ? s._clock * 14 : 0 });
  const x = small ? 7 : 98, name = `${i + 1}. ${JOB_NAME[i]}`, pw = buttons({ ...s, table: true }, g)[0].x - x;
  setFont(ctx, small ? 12.5 : 20, 800); const nw = Math.min(ctx.measureText(name).width, pw - (small ? 56 : 120));
  txt(ctx, name, x, row / 2 + (small ? 3 : 6), { size: small ? 12.5 : 20, weight: 800, align: "left", max: pw - (small ? 56 : 120) });
  chip(ctx, GRADE[i], x + nw + (small ? 5 : 12), row / 2 + (small ? 3 : 6), small ? 8.5 : 13, { back: TEAL });
  block(ctx, said.text, x, row + (top - row) / 2 - (small ? 1 : 2), w - x - (small ? 6 : 22), top - row - (small ? 3 : 8), { size: small ? 12.5 : 18, weight: 650, color: TONE[said.tone] ?? INK, min: small ? 9 : 12 });
}
function drawButton(ctx, s, b, small) {
  const hot = s._hover === b.id, down = s._press === b.id;
  if (b.kind === "pennant") {
    const on = s.job === JOBS[b.i], has = jobDone(s, JOBS[b.i]), x = b.x + b.w / 2, y = small ? 3 : 5, a = b.w * (on ? 0.47 : 0.4), h = b.h * (on ? 0.92 : 0.78), swing = Math.sin(s._clock * 1.7 + b.i) * a * 0.08;
    poly(ctx, x - a, y, x + a, y, x + swing, y + h); ctx.fillStyle = has || on || hot ? PENNANT[b.i] : "#cfc6b2"; ctx.fill();
    ctx.strokeStyle = on ? INK : "rgba(23,48,74,.35)"; ctx.lineWidth = on ? (small ? 1.8 : 3) : 1; ctx.stroke();
    txt(ctx, has ? "✓" : `${b.i + 1}`, x + swing * 0.3, y + h * 0.33, { size: small ? 10.5 : 19, weight: 800, color: has || on || hot ? WHITE : "#5d6a74", halo: has || on ? "rgba(16,30,52,.45)" : "" });
    return;
  }
  const y = b.y + (down ? 1.5 : hot ? -1 : 0), r = Math.min(b.h / 2, small ? 10 : 16);
  rr(ctx, b.x, y, b.w, b.h, r); ctx.fillStyle = b.on ? INK : b.primary ? CORAL : CREAM; shadow(ctx, down ? 2 : 6, down ? 1 : 3, 0.4); ctx.fill(); flat(ctx);
  ctx.strokeStyle = hot ? MUSTARD : b.on || b.primary ? "rgba(255,255,255,.55)" : "#c79a5b"; ctx.lineWidth = hot ? 2.5 : 1.4; ctx.stroke();
  block(ctx, b.text, b.x + b.w / 2, y + b.h / 2 + 0.5, b.w - (small ? 8 : 20), b.h - 4, { size: small ? 12 : 17, weight: 750, color: b.on || b.primary ? WHITE : INK, align: "center" });
}
/** One of the things on the tray, or in the learner's hand. */
function drawThing(ctx, s, g, a, x, y, held) {
  const { small } = g;
  ctx.save(); if (held) shadow(ctx, 12, 8, 0.4);
  if (a.kind === "letter" || a.kind === "dna") {
    const w = a.kind === "letter" ? (small ? 38 : 64) : small ? 36 : 58, h = w * 1.75, dna = a.kind === "dna" || a.letter === "T", L = tileLength(a.letter, h);
    if (!held) { rr(ctx, a.x - a.w / 2 + 1, a.y - a.h / 2 + 4, a.w - 2, a.h - 8, 10); ctx.fillStyle = "rgba(30,14,6,.35)"; ctx.fill(); }
    tile(ctx, a.letter, x, y - L / 2 - (small ? 1 : 2), w, h, 1, dna);
  } else if (a.kind === "drum") drum(ctx, x, y, a.w, a.from === "rack" ? 0 : 1);
  else if (a.kind === "base") { const L = g.read; hut(ctx, x - 3 * L.cw * 0.6, y - L.ph * 0.15, { ...L, cw: L.cw * 0.6 }, "front"); }
  else if (a.kind === "carrier") carrier(ctx, a.anti, x, y, g.read, { flap: held ? s._clock * 16 : 0, sway: s._clock * 2 + x });
  else if (a.kind === "scissors") { scissors(ctx, x, y, small ? 46 : 84, held && s._drag?.hot ? 0.1 : 0.35); }
  else if (a.kind === "plate") plate(ctx, x, y, small ? 74 : 140, "gene insulin");
  else if (a.kind === "roll") { roll(ctx, x, y, small ? 38 : 70); if (!held) txt(ctx, "mRNA", x, g.tray.y + g.tray.h - (small ? 9 : 17), { size: small ? 10 : 15, color: CREAM }); }
  else if (a.kind === "hut") { smallHut(ctx, x, y, small ? 34 : 60); if (!held) txt(ctx, "ribosome", x, g.tray.y + g.tray.h - (small ? 9 : 17), { size: small ? 10 : 15, color: CREAM }); }
  ctx.restore();
}
function drawTray(ctx, s, g) {
  const skip = s._drag?.moved ? s._drag : s._fly, same = (a, b) => b && a.kind === b.kind && a.letter === b.letter && a.anti === b.anti;
  for (const a of things(s, g)) {
    if (a.kind === "crab" || a.kind === "lever" || a.kind === "plate" || (a.kind === "drum" && a.from === "slot")) continue;
    if (same(a, skip) && !(a.kind === "drum" && skip.x0 !== a.x)) continue;
    const hover = s._hover === thingId(a) ? -3 : 0;
    drawThing(ctx, s, g, a, a.x, a.y + hover, false);
  }
  if (s.job === "read" && !s.placed && !s.ended) txt(ctx, "Kéo chân đế này lên băng mRNA", g.w / 2, g.tray.y + g.tray.h * 0.24, { size: g.small ? 12 : 18, color: CREAM });
  if (s.job === "typo" && s.turn === "edit" && s.mutType === "del" && !g.small) txt(ctx, "Kéo cái kéo tới cặp cần cắt bỏ", g.w / 2 - 200, g.tray.y + 98, { size: 15, color: CREAM });
}
const thingId = a => `${a.kind}-${a.letter ?? a.anti ?? a.from ?? ""}`;
function drawTable(ctx, s, g) {
  const { small, w, top } = g, x = small ? 3 : 110, y = top + (small ? 2 : 8), W = w - 2 * x, H = g.h - g.foot - y - (small ? 36 : 64);
  rr(ctx, x, y, W, H, small ? 6 : 14); ctx.fillStyle = "#fffaf0"; shadow(ctx, 18, 6, 0.5); ctx.fill(); flat(ctx);
  const hx = small ? 13 : 34, hy = small ? 23 : 48, cw = (W - hx * 2) / 4, ch = (H - hy - (small ? 3 : 10)) / 4, lh = ch / 4;
  txt(ctx, "Chữ thứ hai", x + W / 2, y + (small ? 7 : 15), { size: small ? 9 : 14, color: "#5d6a74" });
  [...BASES].forEach((b, i) => { txt(ctx, b, x + hx + (i + 0.5) * cw, y + hy - (small ? 6 : 13), { size: small ? 11 : 19, weight: 800, color: LETTER[b] }); txt(ctx, b, x + hx / 2, y + hy + (i + 0.5) * ch, { size: small ? 11 : 19, weight: 800, color: LETTER[b] }); });
  [...BASES].forEach((a, i) => [...BASES].forEach((b, j) => {
    const X = x + hx + j * cw, Y = y + hy + i * ch;
    ctx.fillStyle = (i + j) % 2 ? "#f3e8d0" : "#fdf4e1"; ctx.fillRect(X, Y, cw, ch);
    [...BASES].forEach((c, k) => {
      const codon = a + b + c, aa = CODON_TABLE[codon], stop = aa === STOP, open = codon === "AUG", yy = Y + (k + 0.5) * lh, size = Math.min(small ? 11 : 17, lh * 0.86);
      if (stop || open) { rr(ctx, X + 2, yy - lh / 2 + 0.5, cw - 4, lh - 1, 3); ctx.fillStyle = stop ? "#f9c4b8" : "#bfe8cc"; ctx.fill(); }
      txt(ctx, codon, X + cw * 0.3, yy + 0.5, { size, weight: 600 }); txt(ctx, stop ? "kết thúc" : open ? "Met (mở đầu)" : aa, X + cw * 0.7, yy + 0.5, { size, weight: 800, color: stop ? "#a02415" : open ? "#0f5f3a" : INK, max: cw * 0.44 });
    });
  }));
  ctx.save(); ctx.translate(x + W - hx / 2, y + hy + 2 * ch); ctx.rotate(Math.PI / 2); txt(ctx, "Chữ thứ ba: U, C, A, G từ trên xuống", 0, 0, { size: small ? 8.5 : 13, color: "#5d6a74" }); ctx.restore();
}

// ---------- running it ----------
const AUTO = 0.16; // s for each letter that the crab copies by itself
function tick(s, dt, api) {
  s._clock += dt;
  const down = (k, rate) => { if (s[k]) s[k] = Math.max(0, s[k] - dt * rate); }, upTo = (k, rate, top) => { if (s[k] !== undefined && s[k] < top) s[k] = Math.min(top, s[k] + dt * rate); };
  down("_shake", 1); down("_pull", 1.1); upTo("_snap", 3.4, 1); upTo("_ink", 1.6, 1);
  if (s.out) upTo("_exit", 0.55, 1);
  if (s.ended) upTo("_end", 1, 9);
  if (s.read) upTo("_roof", 1.4, 1);
  if (s.job === "copy") { s._zoom = clamp((s._zoom ?? (copied(s) ? 1 : 0)) + (copied(s) ? dt : -dt * 3), 0, 1); s._gone = copied(s) ? Math.max(0, (s._gone ?? 0) - dt * 1.6) : 1; s._hint = s.qSame !== ""; }
  if (s._bond && (s._bond.t += dt) > 3) s._bond = null;
  if (s._party != null && (s._party += dt) > 3.2) s._party = null;
  if (s._fall && (s._fall.t += dt) > 1.15) s._fall = null;
  if (s._tug && s._drag?.kind !== "crab") s._tug = Math.abs(s._tug) < 0.5 ? 0 : s._tug * Math.exp(-dt * 11);
  if (s._fly && (s._fly.t += dt * 4) >= 1) s._fly = null;
  if (s._auto === "copy" && s.job === "copy") { if ((s._beat = (s._beat ?? 0) + dt) > AUTO) { s._beat = 0; if (autoLetter(s)) s._snap = 0; if (copied(s)) { s._auto = false; s._note = null; api.emit("mrna-copied", { length: s.made, byHand: s.hand }, "result"); after(s, api); } } }
  if (s._auto === "read" && s.job === "read" && !s._bond) { if (canReadOn(s)) bring(s, api, anticodon(codonNow(s))); else { s._auto = false; s._note = null; api.sync(); } }
  if (s._auto === "read" && s._bond?.t > 1.35) s._bond = null;
  if (s._reveal != null) { s._reveal += dt; if (s._reveal / 0.32 > readNow({ gene: "own", own: s.cur }).codons.length + 1.5) { s._reveal = null; after(s, api); } }
  if (s._launch != null && (s._launch += dt) > 3.9) { s._launch = null; after(s, api); }
  if (s._night != null && (s._night += dt) > 6) { s._night = null; after(s, api); }
  if (s._drag?.kind === "base" || s._drag?.kind === "pan") { const d = s._drag, g = d.g, edge = g.small ? 34 : 70; if (d.kind === "base" && d.moved) { const n = g.read.n, v = d.x < edge ? -7 : d.x > g.w - edge ? 7 : 0; if (v) s._look = clamp((s._look ?? g.read.seen / g.read.cw / 2) + v * dt, 0, n); } }
}
/** Where does the thing in the hand belong? Marks the target on the drag itself. */
function aim(s, g, d) {
  const near = (x, y, rx, ry) => Math.abs(d.x + d.ox - x) < rx && Math.abs(d.y + d.oy - y) < ry;
  d.hot = false; d.at = null; d.gap = null; d.row = null;
  if (d.kind === "letter") { const L = g.copy; d.hot = near(colX(g, s, s.made), L.yM + L.ph * 0.25, Math.max(L.cw * 1.5, 44), L.ph * 0.95); }
  if (d.kind === "drum") { const M = g.word.machine; d.hot = inBox({ x: d.x + d.ox, y: d.y + d.oy }, M, g.small ? 6 : 20); }
  if (d.kind === "base") { const L = g.read, x = d.x + d.ox, i = Math.round((x - g.side + (s._cam ?? 0)) / L.cw - 1.5); if (Math.abs(d.y + d.oy - L.yT) < L.ph * 1.3) { d.at = clamp(i, 0, L.n - 3); d.hot = true; } }
  if (d.kind === "carrier") { const L = g.read, x = colX(g, s, readNow(s).start + 3 * s.read + 1); d.hot = near(x, L.yT - L.ph, L.cw * 2.2, L.ph * 1.5); }
  if (d.kind === "dna" || d.kind === "scissors") {
    const L = g.typo, x = d.x + d.ox, y = d.y + d.oy, row = clamp(Math.floor((y - L.y0 + L.rowH * 0.08) / L.rowH), 0, L.rows - 1);
    if (y > L.y0 - L.ph * 0.6 && y < L.y0 + L.rows * L.rowH + L.ph * 0.12) {
      const u = (x - L.x0) / L.cw;
      if (d.kind === "dna" && s.mutType === "ins") { d.gap = clamp(row * L.cols + clamp(Math.round(u), 0, L.cols), 0, L.n); d.hot = true; }
      else { d.at = clamp(row * L.cols + clamp(Math.floor(u), 0, L.cols - 1), 0, L.n - 1); d.hot = true; d.lower = y > L.y0 + row * L.rowH + L.ph * 0.56; }
    }
  }
  if (d.kind === "plate") { const P = nightSpots(g); d.hot = near(P.ship[0], P.ship[1] - P.shipK * 0.25, P.shipK * 0.75, P.shipK * 0.6); }
  if (d.kind === "roll" || d.kind === "hut") {
    const L = g.night; d.hot = d.y + d.oy < g.bottom - 4;
    if (d.hot && d.kind === "hut") d.row = s.rows.map((_, i) => [Math.abs(d.y + d.oy - L.y(i)), i]).sort((a, b) => a[0] - b[0])[0][1];
  }
}
/** A thing was let go (or only tapped: then it goes where it belongs by itself). */
function drop(s, g, api, d) {
  const tapped = !d.moved, back = () => { if (d.moved) s._fly = { ...d, x: d.x + d.ox, y: d.y + d.oy, t: 0 }; };
  if (d.kind === "letter") {
    if (!d.hot && !tapped) { note(s, "Thả chữ vào chỗ sáng, ngay trên mạch khuôn.", "do"); return back(); }
    if (putLetter(s, api, d.letter)) s._snap = 0; else { s._shake = 0.9; back(); }
  } else if (d.kind === "drum") {
    if (d.from === "rack") { if (d.hot || tapped) setRollers(s, api, s.rollers + 1); else back(); }
    else if (!d.hot || tapped) setRollers(s, api, s.rollers - 1);
  } else if (d.kind === "base") {
    if (tapped) return note(s, "Nắm chân đế, kéo lên băng mRNA và thả vào ba chữ em chọn.", "do");
    if (d.hot) { setBase(s, api, d.at); if (!s.placed) back(); } else { note(s, "Thả chân đế lên băng mRNA nhé.", "do"); back(); }
  } else if (d.kind === "carrier") {
    if (!d.hot && !tapped) { note(s, "Thả tRNA vào ô sáng của ribosome.", "do"); return back(); }
    if (!bring(s, api, d.anti)) back();
  } else if (d.kind === "scissors") {
    if (d.hot && !tapped) edit(s, api, "del", d.at + 1, s.mutBase); else { note(s, "Kéo cái kéo tới đúng cặp cần cắt bỏ.", "do"); back(); }
  } else if (d.kind === "dna") {
    if (!d.hot || tapped) { note(s, s.mutType === "ins" ? "Kéo chữ này vào khe giữa hai cặp." : "Kéo chữ này thả lên chữ muốn thay.", "do"); return back(); }
    const rna = b => (b === "T" ? "U" : b);
    if (s.mutType === "ins") edit(s, api, "ins", d.gap, rna(d.letter)); else edit(s, api, "sub", d.at + 1, rna(d.lower ? dnaPair(d.letter) : d.letter));
    if (s.turn === "edit") back();
  } else if (d.kind === "plate") { if (d.hot || tapped) act(s, api, "send"); else back(); }
  else if (d.kind === "roll") { if (d.hot || tapped) crowd(s, api, "copy"); else back(); }
  else if (d.kind === "hut") { if (d.hot || tapped) crowd(s, api, "ribosome", tapped ? undefined : d.row); else back(); }
}

mount({
  slug: "phien-ma-dich-ma",
  version: "1.0.0",
  title: "Phiên mã và dịch mã",
  hint: "Trạm tín hiệu trong ngọn hải đăng: gene cất kín trong nhân, em chép ra băng giấy mRNA, rồi đọc từng bộ ba để kéo lên dây cờ amino acid. Đoán trước, tự tay thử, rồi làm sai một chữ xem dây cờ ra sao.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) { wake(s); tick(s, dt, api); },
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view, s);
    ctx.drawImage(still(`${s.job === "read" || s.job === "night" ? s.job : ["copy", "strand"].includes(s.job) ? s.job : "room"}${g.w}x${g.h}x${g.tray.h}`, g.w, g.h, q => (isRoom(s) ? paintRoom(q, g, s.job) : paintSea(q, g, s.job))), 0, 0, g.w, g.h);
    ({ copy: drawCopy, strand: drawStrand, word: drawWord, read: drawRead, typo: drawTypo, night: drawNight })[s.job](ctx, s, g);
    drawTray(ctx, s, g);
    drawHeader(ctx, s, g);
    if (s.table) drawTable(ctx, s, g);
    for (const b of buttons(s, g)) drawButton(ctx, s, b, g.small);
    if (s._fly) { const f = s._fly, u = ease(f.t); drawThing(ctx, s, g, f, mix(f.x, f.x0, u), mix(f.y, f.y0, u), false); }
    if (s._drag?.moved && !["crab", "pan", "lever"].includes(s._drag.kind)) drawThing(ctx, s, g, s._drag, s._drag.x + s._drag.ox, s._drag.y + s._drag.oy, true);
    if (s._party != null) for (let i = 0; i < 44; i++) { // little signal flags rain down below the header
      const t = s._party, q = (g.small ? 9 : 16) * (0.7 + rnd(i, 7) * 0.6), x = rnd(i, 1) * g.w + Math.sin(t * 2.4 + i) * 14, y = -30 + (t * (0.4 + rnd(i, 2) * 0.35) - rnd(i, 3) * 0.3) * g.h;
      ctx.save(); ctx.beginPath(); ctx.rect(0, g.top, g.w, g.room + g.tray.h); ctx.clip(); ctx.globalAlpha = clamp(3.2 - t, 0, 1); ctx.translate(x, y); ctx.rotate(Math.sin(t * 3 + i) * 0.6); ctx.translate(-q / 2, -q / 2); pattern(ctx, i % 20, q * 1.2, q); ctx.restore();
    }
    ctx.fillStyle = "rgba(14,28,46,.92)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
    txt(ctx, FOOT[s.job][g.small ? 0 : 1], g.w / 2, g.h - g.foot / 2 + 0.5, { size: g.small ? 9.5 : 12.5, weight: 600, color: "#dfe8f2", max: g.w - 10 });
  },
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s), b = [...buttons(s, g)].reverse().find(q => inBox(p, q, g.small ? 3 : 2));
      if (b) { s._press = b.id; return true; }
      if (s.table) { act(s, api, "table"); return true; }
      s._hover = null;
      const a = things(s, g).filter(q => Math.abs(p.x - q.x) <= q.w / 2 + 3 && Math.abs(p.y - q.y) <= q.h / 2 + 3).sort((m, n) => Math.hypot(m.x - p.x, m.y - p.y) - Math.hypot(n.x - p.x, n.y - p.y))[0];
      const start = more => { s._fly = null; s._drag = { g, sx: p.x, sy: p.y, x: p.x, y: p.y, ox: 0, oy: 0, moved: false, ...more }; return true; };
      if (a) return start({ ...a, x: p.x, y: p.y, x0: a.x, y0: a.y, ox: a.x - p.x, oy: a.y - p.y - (g.small && a.kind !== "crab" && a.kind !== "lever" ? 14 : 0) });
      if (s.job === "word" && s.qExtra && s.rollers === 3) {
        const L = g.word, i = Math.floor((p.x - L.x0) / L.cw), row = Math.floor((p.y - L.y0) / L.rowH);
        if (i >= 0 && i < 10 && row >= 0 && row < 2) { const aa = AMINO[row * 10 + i]; s._pick = s._pick === aa ? undefined : aa; return true; }
      }
      if (s.job === "read" && !s.placed && Math.abs(p.y - g.read.yT) < g.read.ph) return start({ kind: "pan", from: s._look ?? g.read.seen / g.read.cw / 2 });
      if (question(s) && p.y > g.top && p.y < g.bottom) { note(s, "Đoán trước đã nhé: chọn một ô bên dưới, rồi tự tay thử.", "ask"); return true; }
      return false;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      const g = geo(view, s);
      d.x = p.x; d.y = p.y; d.g = g;
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 5) d.moved = true;
      if (!d.moved) return;
      if (d.kind === "pan") { const L = g.read, half = L.seen / L.cw / 2; s._look = clamp(d.from - (p.x - d.sx) / L.cw, half, Math.max(half, L.n - half)); return; }
      if (d.kind === "lever") { s._pull = clamp((p.y - d.sy) / g.word.lever.len, 0, 1); return; }
      if (d.kind === "crab") {
        if (d.stop) return;
        const cw = g.strand.cw;
        if (s.task === 2 && s.went === 0 && Math.abs(p.y - d.sy) > g.strand.ph * 0.9 && (p.y < d.sy) === (s.side === "bottom")) { changeStrand(s, s.side === "top" ? "bottom" : "top"); s._note = null; s._tug = 0; d.stop = true; return api.sync(); }
        let dx = p.x - d.sx;
        while (Math.abs(dx) > cw * 0.62) {
          const way = Math.sign(dx), r = pull(s, api, way);
          if (r !== true) { if (r === null && s.task === 2 && way > 0) note(s, "Vùng điều hòa ở bên phải nên cua chỉ chạy sang trái, vào trong gene."); d.stop = r === false; s._tug = way * cw * 0.5; if (r === null) d.sx = p.x; return; }
          d.sx += way * cw; dx -= way * cw;
        }
        s._tug = dx;
        return;
      }
      aim(s, g, d);
    },
    up(p, s, api, view) {
      const g = geo(view, s);
      if (s._press) { const b = buttons(s, g).find(q => q.id === s._press); s._press = null; if (b && inBox(p, b, 6)) press(s, api, b); return; }
      const d = s._drag;
      s._drag = null;
      if (!d || d.kind === "pan") return;
      if (d.kind === "crab") { if (!d.moved) note(s, "Nắm cua và kéo sang trái hoặc sang phải.", "do"); return; }
      if (d.kind === "lever") { if (!d.moved || s._pull > 0.45) lever(s, api); else s._pull = 0; return; }
      drop(s, g, api, d);
    },
    hover(p, s, api, view) {
      const g = geo(view, s);
      s._hover = [...buttons(s, g)].reverse().find(q => inBox(p, q, 2))?.id ?? null;
      let cursor = s._hover ? "pointer" : "";
      if (!s._hover) { const a = things(s, g).find(q => Math.abs(p.x - q.x) <= q.w / 2 && Math.abs(p.y - q.y) <= q.h / 2); if (a) { s._hover = thingId(a); cursor = "grab"; } }
      document.querySelector("canvas").style.cursor = cursor;
    },
  },
  controls: [
    { type: "select", key: "job", label: "Việc của em", options: JOBS.map((value, i) => ({ value, label: `${i + 1}. ${JOB_NAME[i]}` })), onChange: (s, api) => goJob(s, api, s.job, true) },
    { type: "custom", render: guessButtons },
    // job 1
    group("Đặt chữ RNA tiếp theo", s => s.job === "copy" && !copied(s) && !s._auto, () => [..."AUGCT"].map(b => [b, b]), (s, api, b) => { if (putLetter(s, api, b)) s._snap = 0; else s._shake = 0.9; }),
    // job 3
    { type: "stepper", key: "rollers", label: "Số bánh chữ trong máy", min: 1, max: 3, step: 1, visible: s => s.job === "word" && !question(s), onChange: s => { s._note = null; } },
    pressButton("Gạt cần, in tên", s => s.job === "word" && !question(s), lever, true),
    chooser("Xem tên của", () => [["", "(chọn amino acid)"], ...AMINO.map(a => [a, a])], s => s._pick ?? "", (s, api, v) => { s._pick = v || undefined; api.redraw(); }, s => s.job === "word" && s.qExtra !== "" && s.rollers === 3),
    // job 4
    chooser("Đặt ribosome lên ba chữ", s => { const m = mrnaNow(s); return Array.from({ length: m.length - 2 }, (_, i) => [String(i), `chữ ${i + 1} đến ${i + 3}: ${m.slice(i, i + 3)}`]); }, s => String(s._spot ?? 0), (s, api, v) => { s._spot = Number(v); s._look = s._spot + 1.5; api.redraw(); }, s => s.job === "read" && !s.placed),
    pressButton("Đặt xuống đó", s => s.job === "read" && !s.placed, (s, api) => setBase(s, api, clamp(s._spot ?? 0, 0, mrnaNow(s).length - 3)), true),
    group("Đưa tRNA vào ribosome", s => s.job === "read" && codonNow(s) !== undefined && !s._auto, s => offers(codonNow(s), s.read).map(a => [a, `3′-${a}-5′ mang ${cargo(a)}`]), bring),
    // job 5
    { type: "select", key: "mutType", label: "Kiểu sai", options: [{ value: "sub", label: "Thay thế một cặp" }, { value: "ins", label: "Thêm một cặp" }, { value: "del", label: "Mất một cặp" }], visible: s => s.job === "typo" && s.turn === "edit" },
    chooser(s => (s.mutType === "ins" ? "Thêm vào sau cặp thứ" : "Tại cặp thứ"), s => [...(s.mutType === "ins" ? [["0", "0 (trước cặp đầu tiên)"]] : []), ...[...transcribe(s.cur)].map((b, i) => [String(i + 1), `${i + 1} (mRNA: ${b})`])], s => String(s.mutType === "ins" ? s.mutPos : Math.max(1, s.mutPos)), (s, api, v) => { s.mutPos = Number(v); api.emit("param", { key: "mutPos", value: s.mutPos }, "param"); api.redraw(); }, s => s.job === "typo" && s.turn === "edit"),
    chooser("Chữ mới (trên mRNA)", () => [...BASES].map(b => [b, b]), s => s.mutBase, (s, api, v) => { s.mutBase = v; api.emit("param", { key: "mutBase", value: v }, "param"); }, s => s.job === "typo" && s.turn === "edit" && s.mutType !== "del"),
    pressButton("Làm sai gene ở đó", s => s.job === "typo" && s.turn === "edit", (s, api) => edit(s, api, s.mutType, s.mutPos, s.mutBase), true),
    // job 6
    pressButton("Lắp gene insulin vào vi khuẩn", s => s.job === "night" && !s.sent && !question(s), (s, api) => act(s, api, "send"), true),
    pressButton("Thả thêm một bản mRNA", s => s.job === "night" && s.sent && s._launch == null && s._night == null, (s, api) => crowd(s, api, "copy")),
    pressButton("Thả thêm một ribosome", s => s.job === "night" && s.sent && s._launch == null && s._night == null, (s, api) => crowd(s, api, "ribosome")),
    group("Đoán số dây rồi đợi qua đêm", s => s.job === "night" && s.sent && s._met && !s.chains && s._night == null, s => chainGuesses(s.rows).map(n => [String(n), `${n} dây`]), (s, api, v) => overnight(s, api, Number(v))),
    { type: "custom", render: actionButtons },
    pressButton("Làm lại việc này", () => true, restart),
    { type: "heading", label: "Tuỳ chỉnh" },
    { type: "checkbox", key: "table", label: "Mở bảng mã di truyền" },
    { type: "select", key: "gene", label: "Gene dùng cho việc 1, 4, 5", options: [...PRESETS.map(p => ({ value: p.value, label: p.label })), { value: "own", label: "Gene em tự viết" }], onChange: (s, api) => useGene(s, api, s.gene) },
    { type: "custom", render: ownGene },
  ],
  readouts: [
    { label: "mRNA (5′ → 3′)", value: s => (s.job === "copy" ? transcribe(templateNow(s)).slice(0, s.made) || "–" : s.job === "read" ? mrnaNow(s) : s.job === "typo" ? transcribe(s.cur) : "–") },
    { label: "Chuỗi polypeptide", value: s => (s.job === "read" ? chainText(readNow(s).aminoAcids.slice(0, s.read)) || "–" : s.job === "typo" ? (s.turn === "show" && s._reveal == null ? chainText(readNow({ gene: "own", own: s.cur }).aminoAcids) || "không có" : s.turn === "edit" && !s.edits ? chainText(readNow(s).aminoAcids) || "không có" : "?") : "–") },
    { label: "Việc đã xong", value: s => `${JOBS.filter(j => jobDone(s, j)).length}/${JOBS.length}` },
  ],
});

// ---------- panel controls whose labels follow the state ----------
function rowOf(box, api, { key, title, list, press: hit }) {
  const head = document.createElement("span"), row = document.createElement("div");
  head.className = "row-head"; row.style.cssText = "display:flex;flex-wrap:wrap;gap:6px"; box.append(head, row);
  let shown = null;
  return () => {
    const s = api.state, k = key(s);
    box.hidden = k == null;
    if (k == null || k === shown) { if (k == null) shown = null; return; }
    shown = k; head.textContent = title(s); head.hidden = !head.textContent;
    row.replaceChildren(...list(s).map(([v, text, primary]) => {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: text });
      b.style.flex = "1 1 auto"; if (primary) b.className = "primary";
      b.addEventListener("click", () => { hit(api.state, api, v); api.sync(); });
      return b;
    }));
  };
}
/** The open question with one button per answer, as on the tray. */
function guessButtons(box, api) {
  return rowOf(box, api, { key: s => question(s) || null, title: s => ASK[question(s)], list: s => OPTIONS[question(s)], press: (s, a, v) => answer(s, a, question(s), v) });
}
/** The same small actions as in the scene. */
function actionButtons(box, api) {
  const list = s => actions(s).filter(a => a[0] !== "table" && a[0] !== "again");
  return rowOf(box, api, { key: s => (list(s).length ? JSON.stringify(list(s)) : null), title: () => "", list, press: act });
}
function group(label, visible, list, hit) {
  return { type: "custom", render: (box, api) => rowOf(box, api, { key: s => (visible(s) ? JSON.stringify(list(s)) : null), title: () => label, list, press: hit }) };
}
function chooser(label, options, get, set, visible) {
  return {
    type: "custom",
    render(box, api) {
      const row = document.createElement("label"), head = document.createElement("span"), select = document.createElement("select");
      row.className = "row"; head.className = "row-head"; row.append(head, select); box.append(row);
      let shown = "";
      select.addEventListener("change", () => set(api.state, api, select.value));
      return () => {
        const s = api.state, on = visible(s);
        box.hidden = !on;
        if (!on) return;
        head.textContent = typeof label === "function" ? label(s) : label;
        const opts = options(s), key = JSON.stringify(opts);
        if (key !== shown) { shown = key; select.replaceChildren(...opts.map(([v, t]) => Object.assign(document.createElement("option"), { value: v, textContent: t }))); }
        select.value = get(s);
      };
    },
  };
}
function pressButton(label, visible, action, primary) {
  return {
    type: "custom",
    render(box, api) {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: label });
      b.style.width = "100%"; if (primary) b.className = "primary";
      b.addEventListener("click", () => { action(api.state, api); api.sync(); });
      box.append(b);
      return () => { box.hidden = !visible(api.state); };
    },
  };
}
/** The learner's own gene: letters of the template strand. */
function ownGene(box, api) {
  const label = document.createElement("label"), head = document.createElement("span"), input = document.createElement("input"), b = document.createElement("button"), say = document.createElement("span");
  label.className = "row"; head.className = "row-head"; head.textContent = "Mạch khuôn của em (3′ → 5′)";
  Object.assign(input, { type: "text", spellcheck: false, maxLength: 80 });
  input.style.cssText = "font:600 14px ui-monospace,monospace;padding:9px 10px;border:1px solid var(--line);border-radius:12px;width:100%;letter-spacing:.06em";
  Object.assign(b, { type: "button", textContent: "Dùng gene này" }); say.style.cssText = "font-size:12.5px;color:var(--muted)";
  label.append(head, input); box.append(label, b, say);
  const tell = () => { const t = cleanTemplate(input.value), start = transcribe(t).indexOf("AUG"); b.disabled = t.length < MIN_OWN; say.textContent = t.length < MIN_OWN ? `Viết ít nhất ${MIN_OWN} chữ A, T, G, C (đang có ${t.length}, tối đa ${MAX_LEN}).` : start < 0 ? "mRNA chép từ mạch này chưa có AUG: viết TAC ở đâu đó để ribosome bắt đầu được." : `${t.length} chữ, mRNA có AUG.`; };
  input.addEventListener("input", tell);
  b.addEventListener("click", () => { const t = cleanTemplate(input.value); if (t.length < MIN_OWN) return; useGene(api.state, api, "own", t); input.value = t; api.emit("own-gene", { length: t.length }, "action"); });
  let last = null;
  return () => { const s = api.state; box.hidden = s.gene !== "own"; if (s.own !== last) { last = s.own; input.value = s.own; tell(); } };
}
