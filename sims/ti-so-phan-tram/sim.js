import { mount, clamp } from "../../kit/v1/kit.js";
import {
  JOBS, ROUNDS, NAMES, DYES, MONEY_STEP, puzzle, choices, choiceOf, initialState, openRound, makeGuess, handles, range,
  drag, setKeep, settle, useCoupon, couponLeft, prices, freeFacts, measureText, percentOf, tagText, vi,
  reading, story, mathOf, board, sanitize, answerValue,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#3a2412";
const JADE = "#0b6152"; // every amount: metres, đồng, flowers
const CORAL = "#b92a17"; // every percentage
const CREAM = "#fffaf0";
const DYE = {
  indigo: { name: "Xanh chàm", main: "#2b4a9f", deep: "#1b3174", tint: "#a9c1ff" },
  red: { name: "Đỏ vang", main: "#b8323a", deep: "#871d28", tint: "#ffc2b4" },
  green: { name: "Xanh lá trà", main: "#2f7d54", deep: "#1c5838", tint: "#b8ecc4" },
  purple: { name: "Tím sim", main: "#744297", deep: "#51296f", tint: "#e2c2ff" },
};
const MOTIF = { lotus: "Hoa sen", wave: "Sóng nước", leaf: "Lá tre", dot: "Chấm tròn" };
const JOB = {
  skill: { flag: ["Ai khéo", "hơn?"], name: "1. Ai khéo tay hơn?", color: "#c33a4a" },
  same: { flag: ["Hai", "tấm lụa"], name: "2. Phần nào dài hơn?", color: "#d9731c" },
  order: { flag: ["Đơn", "nhuộm"], name: "3. Làm đơn nhuộm", color: "#a8820c" },
  roll: { flag: ["Cuộn", "kín"], name: "4. Cuộn lụa giấu kín", color: "#3c8a4e" },
  wash: { flag: ["Dãn", "rồi co"], name: "5. Dãn rồi co", color: "#1f7f96" },
  sale: { flag: ["Hai", "phiếu"], name: "6. Hai phiếu giảm giá", color: "#4a5fc0" },
  free: { flag: ["Tự", "do"], name: "Tự do", color: "#8a4aa3" },
};
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const easeOut = t => 1 - (1 - t) ** 3;
const ask = s => puzzle(s.job, s.round);

// ---------- layout ----------
const axisOf = s => ({ skill: 100, same: 100, free: 100, sale: ask(s)?.price }[s.job] ?? ask(s).axis);

function geo(view, s) {
  const { w, h } = view;
  const small = w < 620 || h < 540;
  const foot = small ? 11 : 19;
  const flagH = small ? 45 : 88;
  const bub = { x: small ? 58 : 142, y: flagH + (small ? 1 : 8), h: small ? 58 : 86 };
  bub.w = w - bub.x - (small ? 5 : 24);
  const barH = small ? 44 : 60;
  const barY = h - foot - barH - (small ? 3 : 13);
  let top = bub.y + bub.h + (small ? 5 : 12);
  const bottom = barY - (small ? 4 : 16);
  const icon = s.job === "sale" ? (small ? 42 : 104) : 0;
  const wide = Math.min(w - (small ? 34 : 108) - icon, 1000);
  const x0 = (small ? 12 : (w - wide - icon) / 2 - 4) + icon;
  const g = { w, h, small, foot, flagH, bub, barH, barY, top, bottom, x0, x1: x0 + wide, ppu: wide / axisOf(s), icon };
  const room = bottom - top;
  if (s.job === "skill" || s.job === "same") {
    const flower = s.job === "skill";
    g.lines = small ? 25 : 54;
    const half = (room - g.lines) / 2;
    g.head = small ? 17 : 32;
    g.poleH = small ? 5 : 11;
    g.under = flower ? (small ? 8 : 18) : small ? 33 : 66;
    g.ch = clamp(half - g.head - g.poleH - g.under, 28, flower ? (small ? 84 : 150) : small ? 60 : 110);
    const used = 2 * (g.head + g.poleH + g.ch + g.under) + g.lines;
    top += Math.max(0, room - used) * 0.4;
    g.rows = [0, 1].map(i => { const y = top + i * (g.head + g.poleH + g.ch + g.under); return { y, pole: y + g.head, cloth: y + g.head + g.poleH }; });
    g.th = small ? 13 : 24;
    g.yLines = g.rows[1].cloth + g.ch + g.under;
  } else {
    const [tags, nums, pole, gap, th, peg, lines] = small ? [18, 11, 7, 3, 18, 34, 36] : [30, 19, 15, 6, 32, 58, 70];
    const fixed = tags + nums + pole + gap + th + peg + lines;
    g.ch = clamp(room - fixed, 34, small ? 96 : 176);
    top += Math.max(0, room - fixed - g.ch) * 0.4;
    g.yTags = top + tags / 2;
    g.pole = top + tags + nums;
    g.poleH = pole;
    g.cloth = g.pole + pole;
    g.tape = g.cloth + g.ch + gap;
    g.th = th;
    g.peg = g.tape + th;
    g.pegRow = g.peg + peg - (small ? 11 : 17);
    g.yLines = g.peg + peg;
    g.lines = lines;
  }
  return g;
}
const X = (g, u) => g.x0 + u * g.ppu;

/** Buttons drawn in the scene. Each also exists in the panel. */
function buttons(s, g) {
  const out = [];
  const add = b => out.push(b);
  const side = g.small ? 4 : 18;
  const fw = Math.min(120, (g.w - 2 * side) / JOBS.length);
  const fx = (g.w - fw * JOBS.length) / 2;
  JOBS.forEach((job, i) => add({ id: `job-${job}`, kind: "flag", job, i, x: fx + i * fw + (g.small ? 1.5 : 5), y: 0, w: fw - (g.small ? 3 : 10), h: g.flagH }));
  const pots = g.small || g.w < 760 ? 0 : 144;
  if (pots) DYES.forEach((dye, i) => add({ id: `dye-${dye}`, kind: "pot", dye, x: i < 2 ? 12 + i * 66 : g.w - 144 + (i - 2) * 66, y: g.barY - 8, w: 64, h: g.barH + 14 }));

  const list = [];
  if (s.job === "free") {
    list.push({ id: "keep-percent", text: "Giữ số phần trăm", keep: "percent", on: s.keep === "percent" });
    list.push({ id: "keep-amount", text: s.thing === "money" ? "Giữ số tiền" : "Giữ số mét", keep: "amount", on: s.keep === "amount" });
    list.push({ id: "thing", text: s.thing === "money" ? "Đổi sang lụa" : "Đổi sang tiền", thing: true });
  } else if (s.guess === "none") for (const c of choices(s.job, s.round)) list.push({ id: `guess-${c.id}`, text: c.text, guess: c.id });
  else if (s.solved) {
    list.push({ id: "again", text: "Làm lại", again: true });
    list.push({ id: "next", text: "Câu khác", next: true, main: true });
    const job = nextJob(s);
    list.push({ id: "onward", text: job === "free" ? "Tự do" : `Sang việc ${JOBS.indexOf(job) + 1}`, onward: true, main: true });
  } else list.push({ id: "again", text: "Đoán lại", again: true });
  const gap = g.small ? 6 : 12;
  const room = g.w - 2 * (pots || (g.small ? 6 : 24)) - (pots ? 24 : 0);
  const lead = s.job !== "free" && s.guess !== "none" && !s.solved ? (g.small ? 150 : 210) : 0; // room for "Em đoán: …"
  const bw = Math.min(g.small ? 128 : 190, (room - lead - gap * (list.length - 1)) / list.length);
  const total = lead + list.length * bw + (list.length - 1) * gap;
  list.forEach((b, i) => add({ kind: "chip", ...b, x: g.w / 2 - total / 2 + lead + i * (bw + gap), y: g.barY + (g.small ? 1 : 4), w: bw, h: g.barH - (g.small ? 2 : 8) }));
  g.lead = lead && { x: g.w / 2 - total / 2, y: g.barY, w: lead - gap, h: g.barH };

  if (s.job === "sale" && !s.solved) {
    const cw = g.small ? 104 : 178, ch = Math.min(g.lines - 1, g.small ? 35 : 60);
    [0, 1].forEach(i => couponLeft(s, i) && add({ id: `coupon-${i}`, kind: "coupon", coupon: i, x: (i ? g.x1 - cw - (g.small ? 4 : 40) : g.x0 + (g.small ? 0 : 40)), y: g.yLines, w: cw, h: ch }));
  }
  return out;
}
const inside = (b, p, pad = 3) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
const nextJob = s => { const i = JOBS.indexOf(s.job); for (let k = 1; k < JOBS.length; k++) { const j = (i + k) % JOBS.length; if (JOBS[j] !== "free" && !(s.done & (1 << j))) return JOBS[j]; } return "free"; };

/** Where a handle is held, for the values shown at this moment. */
function gripAt(s, g, id) {
  const v = s._v;
  const R = g.small ? 11 : 16;
  if (id === "left" || id === "right") { const row = g.rows[id === "left" ? 0 : 1]; return { id, x: X(g, v[id] + spare(s, id)) + (g.small ? 6 : 10), y: row.cloth + g.ch / 2, r: R, h: g.ch }; }
  if (id === "tape") return { id, x: X(g, v.tape), y: g.pegRow, r: R, h: g.small ? 34 : 60 };
  if (id === "part") return { id, x: X(g, v.part), y: g.cloth + g.ch * 0.3, r: R, h: g.ch * 0.8 };
  return { id, x: X(g, v.whole) + (g.small ? 6 : 10), y: g.cloth + g.ch * (s.job === "free" ? 0.74 : 0.5), r: R, h: g.ch * 0.8 };
}
/** Job 1 fills whole columns of 5, so a piece with a part-filled last column is drawn to the end of it. */
const spare = (s, id) => (s.job === "skill" ? Math.ceil(s[id] / 5) * 5 - s[id] : 0);
const wanted = s => handles(s.guess === "none" ? { ...s, guess: "?" } : s);
/** The handle that brings the learner on; it glows. */
function hint(s) {
  const on = handles(s), q = ask(s);
  if (s.job === "free" || !on.length) return "";
  if (s.job === "skill") return s.left < 100 ? "left" : "right";
  if (s.job === "order" && q.kind === "part") return s.tape === q.whole ? "part" : "tape";
  if (s.job === "wash" && s.stage) return s.tape === q.len[1] ? "whole" : "tape";
  return on[0];
}

function gripUnder(s, g, p) {
  const list = wanted(s).map(id => gripAt(s, g, id)).filter(k => Math.abs(p.x - k.x) < Math.max(24, k.r + 12) && Math.abs(p.y - k.y) < Math.max(24, k.h / 2 + 8));
  return list.sort((a, b) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(p.x - b.x, p.y - b.y))[0]?.id ?? null;
}

// ---------- what the learner does ----------
/** Values the picture moves to. */
function targets(s) {
  const q = ask(s), g = s.guess !== "none" ? 1 : 0;
  if (s.job === "skill") return { left: s.left, right: s.right };
  if (s.job === "same") return { left: s.left, right: s.right, dye: g };
  if (s.job === "order") return { whole: q.whole, part: s.part, tape: s.tape };
  if (s.job === "roll") return { whole: q.whole, part: s.part, tape: s.tape, open: s.solved ? 1 : 0 };
  if (s.job === "wash") return { whole: s.whole, part: s.whole, tape: s.tape, wet: s.guess === "none" ? 0 : (s.stage ? q.change[1] : q.change[0]) > 0 ? 1 : -1 };
  if (s.job === "sale") { const p = prices(s).price; return { whole: p[s.used], part: p[s.used], tape: s.solved ? p[0] : p[s.used] }; }
  return { whole: s.whole, part: freeFacts(s).bar, tape: s.whole };
}

// A state that arrives from the host shows its end position at once and reports nothing.
function wake(s) {
  if (s._v) return;
  s._t = 0;
  s._v = targets(s);
  s._job = s.job;
  s._at = {};
  s._first = {}; // question → was the very first guess right? A guess made again after the answer is no achievement
  if (s.guess !== "none") s._first[`${s.job}${s.round}`] = !s.solved && !!choiceOf(s)?.right;
  s._told = story(s);
}

function open(s, job, round) {
  wake(s);
  s._at[s._job] = s.solved ? (s.round % ROUNDS) + 1 : s.round; // coming back finds the next question
  openRound(s, job, round ?? s._at[job] ?? 1);
  s._job = s.job;
  s._v = Object.fromEntries(Object.entries(targets(s)).map(([k, v]) => [k, ["whole", "left", "right"].includes(k) ? v * 0.25 : k === "tape" ? v : 0]));
  s._drag = s._party = null;
  s._hold = false;
  s._nudge = 0;
}

function guess(s, api, id) {
  wake(s);
  if (!makeGuess(s, id)) return;
  s._nudge = 0;
  s._first[`${s.job}${s.round}`] ??= !!choiceOf(s).right;
  api.sync();
  api.emit("guess-made", { job: JOBS.indexOf(s.job) + 1, round: s.round, choice: choices(s.job, s.round).findIndex(c => c.id === id) + 1 }, "action");
}

/** After a change by hand: is the question answered? */
function judge(s, api, act) {
  const before = s.done;
  const outcome = act();
  if (outcome !== "solved") return api.sync();
  const job = JOBS.indexOf(s.job) + 1, right = !!choiceOf(s)?.right, key = `${s.job}${s.round}`;
  const first = !(before & (1 << (job - 1)));
  s._party = { t: 0, big: first };
  api.sync();
  api.emit("round-solved", { job, round: s.round, guess: right ? 1 : 0, answer: answerValue(s) }, "result");
  if (right && s._first[key]) {
    s._first[key] = false; // told once
    api.emit("guess-right", { job, round: s.round }, "goal");
  }
  if (first) api.emit("job-done", { job }, "goal");
  if (first && s.done === 63) api.emit("all-jobs-done", { jobs: 6 }, "goal");
}

/** A handle was let go, in the scene or in the panel. */
function commit(s, api, id) {
  s._hold = false;
  if (id === "tape") api.emit("tape-moved", { at: s.tape }, "action");
  else if (id === "part") api.emit("silk-dyed", { part: s.job === "free" ? freeFacts(s).part : s.part }, "action");
  else api.emit("silk-pulled", { piece: id === "right" ? 2 : 1, length: s[id] * (s.job === "free" && s.thing === "money" ? MONEY_STEP : 1) }, "action");
  judge(s, api, () => settle(s));
}

function coupon(s, api, i) {
  wake(s);
  if (s.guess === "none") return nudge(s);
  if (!couponLeft(s, i)) return;
  const off = puzzle("sale", s.round).off[i];
  api.emit("coupon-used", { percent: off, order: s.used + 1 }, "action");
  judge(s, api, () => useCoupon(s, i));
}

function redo(s, api) {
  open(s, s.job, s.round);
  api.sync();
  api.emit("round-restarted", {}, "action");
}
function next(s, api, job = s.job) {
  open(s, job, job === s.job ? (s.round % ROUNDS) + 1 : undefined);
  api.sync();
  api.emit("next-round", { job: JOBS.indexOf(s.job) + 1, round: s.round }, "action");
}
const nudge = s => { s._nudge = 1; };

function press(s, api, b) {
  if (b.kind === "flag") {
    if (b.job === s.job) return;
    open(s, b.job);
    api.sync();
    api.emit("param", { key: "job", value: s.job }, "param");
  } else if (b.dye) {
    s.dye = b.dye;
    api.sync();
    api.emit("param", { key: "dye", value: s.dye }, "param");
  } else if (b.guess) guess(s, api, b.guess);
  else if (b.keep) {
    if (!setKeep(s, b.keep)) return;
    api.sync();
    api.emit("param", { key: "keep", value: s.keep }, "param");
  } else if (b.thing) {
    s.thing = s.thing === "money" ? "silk" : "money";
    api.sync();
    api.emit("param", { key: "thing", value: s.thing }, "param");
  } else if (b.again) redo(s, api);
  else if (b.next) next(s, api);
  else if (b.onward) next(s, api, nextJob(s));
}

// ---------- pen and ink ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, rot, 0, TAU); ctx.fill(); };
const shade = (ctx, x0, y0, x1, y1, ...stops) => { const q = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c)); return q; };
const line = (ctx, color, width, ...pts) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
};
const curve = (ctx, color, width, x0, y0, cx, cy, x1, y1) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke(); };
const font = (ctx, size, weight = 600) => { ctx.font = `${weight} ${size}px ${FONT}`; };
function txt(ctx, text, x, y, { size = 14, weight = 600, color = INK, align = "left", max = 0, halo = "" } = {}) {
  font(ctx, size, weight);
  if (max) { const w = ctx.measureText(text).width; if (w > max) font(ctx, Math.max(7, (size * max) / w), weight); }
  ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = size * 0.28; ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const tint = (word, color) => (/^[(≈−]?\d[\d.,]*%/.test(word) ? CORAL : /^[(−]?\d/.test(word) ? JADE : color);

/** Wrapped text that shrinks until it fits its box. Percentages are red, amounts green. */
const wraps = new Map();
function block(ctx, text, x, y, w, h, { size = 15, min = 9, weight = 600, color = INK, align = "left", lh = 1.28, plain = false } = {}) {
  const key = [text, w, h, size, weight].join("|");
  let fit = wraps.get(key);
  if (!fit) {
    const words = text.replace(/(\d) (m|đồng|bông)(?=[ ,.:)]|$)/g, "$1\u00a0$2").split(" ");
    for (let z = size; ; z -= 0.5) {
      font(ctx, z, weight);
      const rows = [[]];
      let used = 0;
      const gap = ctx.measureText(" ").width;
      for (const word of words) {
        const ww = ctx.measureText(word).width;
        if (rows.at(-1).length && used + gap + ww > w) { rows.push([]); used = 0; }
        rows.at(-1).push(word);
        used += (rows.at(-1).length > 1 ? gap : 0) + ww;
      }
      if (rows.length * z * lh <= h || z <= min) { fit = { z, rows }; break; }
    }
    if (wraps.size > 300) wraps.clear();
    wraps.set(key, fit);
  }
  const { z, rows } = fit;
  font(ctx, z, weight);
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  let ty = y + (h - rows.length * z * lh) / 2 + (z * lh) / 2;
  for (const row of rows) {
    const all = row.join(" ");
    let tx = align === "center" ? x + (w - ctx.measureText(all).width) / 2 : x;
    for (const word of row) {
      const bits = word.split("\u00a0"); // a number and its unit stay together
      ctx.fillStyle = plain ? color : tint(bits[0], color);
      ctx.fillText(word, tx, ty);
      tx += ctx.measureText(`${word} `).width;
    }
    ty += z * lh;
  }
}

/** Offscreen picture, drawn once per key at double resolution. */
const sprites = new Map();
function sprite(key, w, h, paint) {
  let c = sprites.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = Math.ceil(w * 2); c.height = Math.ceil(h * 2);
    const x = c.getContext("2d");
    x.scale(2, 2);
    paint(x, w, h);
    if (sprites.size > 90) sprites.clear();
    sprites.set(key, c);
  }
  return c;
}
/** Fill the current clip with a repeating tile whose corner sits at (x, y). */
function tiled(ctx, c, x, y, w, h) {
  const p = ctx.createPattern(c, "repeat");
  p.setTransform(new DOMMatrix().translate(x, y).scale(0.5));
  ctx.fillStyle = p;
  ctx.fillRect(x, y, w, h);
}

// ---------- the courtyard ----------
function drawYard(x, w, h, small, barY) {
  const floor = barY - (small ? 5 : 22);
  x.fillStyle = shade(x, 0, 0, 0, floor, "#f0b953", "#f6cd77", "#f1c063"); x.fillRect(0, 0, w, floor);
  // old plaster and the soft shadow of a bamboo branch
  for (let i = 0; i < 46; i++) { x.fillStyle = i % 2 ? "rgba(255,236,186,.16)" : "rgba(178,112,30,.05)"; oval(x, rnd(i, 1) * w, rnd(i, 2) * floor, 20 + rnd(i, 3) * 90, 8 + rnd(i, 4) * 34, rnd(i, 5)); }
  x.fillStyle = "rgba(150,88,20,.07)";
  for (let i = 0; i < 46; i++) { const a = 0.35 + rnd(i, 7) * 0.9, cx = w * (0.62 + rnd(i, 6) * 0.42), cy = floor * (0.2 + rnd(i, 8) * 0.75), l = (small ? 16 : 34) * (0.6 + rnd(i, 9)); oval(x, cx, cy, l, l * 0.17, a); }
  x.fillStyle = "#d99b3a"; x.fillRect(0, floor - (small ? 5 : 14), w, small ? 5 : 14);
  // tiled eave
  const e = small ? 8 : 18, tw = small ? 12 : 25;
  x.fillStyle = shade(x, 0, 0, 0, e, "#7d3424", "#a94f33"); x.fillRect(0, 0, w, e);
  for (let i = -1; i < w / tw + 1; i++) {
    x.fillStyle = shade(x, i * tw, 0, (i + 1) * tw, 0, "#8a3a27", "#c4674a", "#8a3a27"); oval(x, (i + 0.5) * tw, e, tw * 0.46, tw * 0.36);
    x.fillStyle = "rgba(60,20,10,.35)"; oval(x, (i + 0.5) * tw, e + tw * 0.04, tw * 0.2, tw * 0.16);
  }
  x.fillStyle = shade(x, 0, e, 0, e + (small ? 14 : 34), "rgba(110,58,10,.32)", "rgba(110,58,10,0)"); x.fillRect(0, e, w, small ? 14 : 34);
  // bougainvillea in the upper corners
  const spray = (cx, cy, r, n, seed) => {
    for (let i = 0; i < n; i++) { const a = rnd(i, seed) * TAU, d = Math.sqrt(rnd(i, seed + 1)) * r; x.fillStyle = ["#4c8b3f", "#3b7434", "#62a04b"][i % 3]; oval(x, cx + Math.cos(a) * d * 1.3, cy + Math.sin(a) * d, r * 0.13, r * 0.07, a); }
    for (let i = 0; i < n; i++) { const a = rnd(i, seed + 2) * TAU, d = Math.sqrt(rnd(i, seed + 3)) * r * 0.92, px = cx + Math.cos(a) * d * 1.25, py = cy + Math.sin(a) * d, z = r * (0.08 + rnd(i, seed + 4) * 0.05); x.fillStyle = ["#e0408c", "#f06aa8", "#c92f7a"][i % 3]; for (const k of [0, 2.1, 4.2]) oval(x, px + Math.cos(k + a) * z * 0.6, py + Math.sin(k + a) * z * 0.6, z, z * 0.62, k + a); }
  };
  if (!small) { spray(w - 26, 118, 58, 70, 11); spray(w - 6, 196, 36, 30, 31); spray(14, 104, 40, 40, 51); }
  // stone floor
  x.fillStyle = shade(x, 0, floor, 0, h, "#b99c80", "#cdb396", "#a98c70"); x.fillRect(0, floor, w, h - floor);
  x.strokeStyle = "rgba(90,60,35,.28)"; x.lineWidth = 1.2;
  for (const f of [0.22, 0.58]) { x.beginPath(); x.moveTo(0, floor + (h - floor) * f); x.lineTo(w, floor + (h - floor) * f); x.stroke(); }
  for (let i = -9; i <= 9; i++) { x.beginPath(); x.moveTo(w / 2 + i * w * 0.085, floor); x.lineTo(w / 2 + i * w * 0.15, h); x.stroke(); }
}

const PENNANT = (x, w, h, tip) => { x.beginPath(); x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w, h - tip); x.lineTo(w / 2, h); x.lineTo(0, h - tip); x.closePath(); };
function drawFlags(ctx, s, g) {
  const rope = (x, extra = 0) => { const u = x / g.w; return (g.small ? 7 : 22) + Math.sin(u * Math.PI) * (g.small ? 3 : 9) + extra; };
  ctx.strokeStyle = "#7a4a22"; ctx.lineWidth = g.small ? 1.2 : 2.2;
  ctx.beginPath(); for (let x = 0; x <= g.w; x += 12) ctx.lineTo(x, rope(x)); ctx.stroke();
  for (const b of buttons(s, g).filter(q => q.kind === "flag")) {
    const on = b.job === s.job, hot = s._hover === b.id, done = b.job !== "free" && s.done & (1 << b.i);
    const cx = b.x + b.w / 2, y = rope(cx), h = (g.small ? 34 : 60) + (on ? (g.small ? 3 : 6) : 0);
    ctx.save();
    ctx.translate(cx, y);
    ctx.rotate(Math.sin(s._t * 1.4 + b.i * 1.3) * (on ? 0.012 : 0.022));
    ctx.translate(-b.w / 2, 0);
    ctx.shadowColor = "rgba(80,40,5,.35)"; ctx.shadowBlur = on ? 9 : 4; ctx.shadowOffsetY = 2;
    const c = JOB[b.job].color;
    PENNANT(ctx, b.w, h, g.small ? 6 : 12);
    ctx.fillStyle = c; ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = shade(ctx, 0, 0, b.w, 0, "rgba(255,255,255,.22)", "rgba(0,0,0,.10)", "rgba(255,255,255,.16)", "rgba(0,0,0,.14)"); ctx.fill();
    if (!on && !hot) { ctx.fillStyle = "rgba(70,35,8,.16)"; ctx.fill(); }
    ctx.strokeStyle = on ? "#fff" : "rgba(255,255,255,.4)"; ctx.lineWidth = on ? (g.small ? 1.8 : 3) : 1; ctx.stroke();
    const z = g.small ? 9.6 : 14.5, [one, two] = JOB[b.job].flag;
    txt(ctx, one, b.w / 2, h * 0.25, { size: z, weight: 700, color: "#fff", align: "center", max: b.w - 4 });
    txt(ctx, two, b.w / 2, h * 0.25 + z * 1.15, { size: z, weight: 700, color: "#fff", align: "center", max: b.w - 4 });
    if (done) flower(ctx, b.w / 2, h - (g.small ? 4 : 9), g.small ? 5.5 : 11, true); // embroidered when the job is done
    for (const px of [b.w * 0.16, b.w * 0.84]) { ctx.fillStyle = "#e8c48c"; rr(ctx, px - (g.small ? 1.4 : 2.5), g.small ? -4 : -7, g.small ? 2.8 : 5, g.small ? 8 : 14, 1.4); ctx.fill(); }
    ctx.restore();
  }
}

// ---------- characters ----------
/** The silkworm who runs the workshop. Origin: belly on the leaf; about 86 × 80 units. */
function drawWorm(ctx, t, mood) {
  ctx.fillStyle = "#3f8a3c"; oval(ctx, 0, 6, 46, 9, -0.05); ctx.fillStyle = "#5bab4e"; oval(ctx, -2, 3.5, 43, 7, -0.05);
  line(ctx, "#2f6e2f", 1.4, -40, 5, 38, 2);
  const wave = i => Math.sin(t * 2.2 - i * 0.8) * 1.5;
  const body = [[-34, -7, 9], [-22, -9, 11], [-9, -11, 12], [4, -13, 13], [14, -24, 13.5]];
  body.forEach(([x, y, r], i) => {
    const yy = y + wave(i);
    ctx.fillStyle = "#c9b89a"; if (i < 4) for (const k of [-3, 3]) oval(ctx, x + k, yy + r - 1, 2, 3);
    const q = ctx.createRadialGradient(x - r * 0.3, yy - r * 0.4, 1, x, yy, r); q.addColorStop(0, "#ffffff"); q.addColorStop(1, "#dfe3ea"); ctx.fillStyle = q; oval(ctx, x, yy, r, r);
    ctx.fillStyle = "#f4b7a2"; if (i < 4) oval(ctx, x, yy - r * 0.45, 2.2, 1.6);
  });
  const hy = -44 + wave(5), tilt = mood === "ask" ? Math.sin(t * 1.6) * 0.06 - 0.06 : mood === "good" ? Math.sin(t * 7) * 0.08 : 0;
  ctx.save(); ctx.translate(20, hy); ctx.rotate(tilt);
  const q = ctx.createRadialGradient(-5, -5, 2, 0, 0, 17); q.addColorStop(0, "#fff"); q.addColorStop(1, "#e3e6ec"); ctx.fillStyle = q; oval(ctx, 0, 0, 17, 16);
  ctx.fillStyle = "rgba(240,120,110,.4)"; oval(ctx, -9, 6, 3.4, 2.3); oval(ctx, 11, 6, 3.4, 2.3);
  ctx.fillStyle = ctx.strokeStyle = "#33231a"; ctx.lineWidth = 1.7; ctx.lineCap = "round";
  for (const x of [-5, 7]) {
    if (mood === "good") { ctx.beginPath(); ctx.arc(x, 2, 2.8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else { oval(ctx, x, 0.5, 2.3, mood === "warn" ? 3.3 : 2.8); ctx.fillStyle = "#fff"; oval(ctx, x + 0.8, -0.6, 0.9); ctx.fillStyle = "#33231a"; }
  }
  ctx.beginPath();
  if (mood === "warn") { ctx.arc(1, 9, 1.9, 0, TAU); ctx.stroke(); } else { ctx.arc(1, 5, mood === "good" ? 4.4 : 3.2, 0.25, Math.PI - 0.25); ctx.stroke(); }
  // conical hat
  ctx.fillStyle = shade(ctx, -24, -20, 24, -8, "#fff1c4", "#e7c87e"); ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(25, -7); ctx.quadraticCurveTo(0, -1, -25, -7); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(150,105,35,.55)"; ctx.lineWidth = 0.9; for (const f of [0.35, 0.65]) { ctx.beginPath(); ctx.moveTo(-25 * f, -34 + 27 * f); ctx.quadraticCurveTo(0, -34 + 34 * f, 25 * f, -34 + 27 * f); ctx.stroke(); }
  ctx.restore();
}
/** Embroiderers, 40 × 40 units around the middle. */
function drawSpider(ctx, t) {
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) { const a = -0.75 + i * 0.5; const j = Math.sin(t * 3 + i) * 0.8; line(ctx, "#4b2f55", 1.9, 0, 3, k * 13, 3 + a * 13 - 5 + j, k * 18, 3 + a * 17 + 4); }
  ctx.fillStyle = shade(ctx, 0, -12, 0, 16, "#8a5aa0", "#5b3a70"); oval(ctx, 0, 4, 12, 11.5);
  ctx.fillStyle = "#e9b9ff"; for (const [x, y] of [[-5, 10], [0, 12], [5, 10]]) oval(ctx, x, y, 1.3);
  ctx.fillStyle = "#fff"; oval(ctx, -4.4, 0, 4.2, 4.8); oval(ctx, 4.4, 0, 4.2, 4.8);
  ctx.fillStyle = "#231528"; oval(ctx, -3.6, 0.8, 2, 2.6); oval(ctx, 3.6, 0.8, 2, 2.6);
  ctx.strokeStyle = "#231528"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(0, 5, 3, 0.3, Math.PI - 0.3); ctx.stroke();
}
function drawButterfly(ctx, t) {
  const f = 0.86 + Math.sin(t * 5) * 0.14;
  for (const k of [-1, 1]) {
    ctx.save(); ctx.scale(k * f, 1);
    ctx.fillStyle = "#f07b2e"; oval(ctx, 11, -6, 10, 8.5, -0.5); ctx.fillStyle = "#f9a94c"; oval(ctx, 9, 8, 7, 6.4, 0.5);
    ctx.fillStyle = "#fff0cf"; oval(ctx, 13, -7, 3.6, 3, -0.5); oval(ctx, 9.5, 8, 2.2);
    ctx.restore();
  }
  curve(ctx, "#5a3216", 1.3, 1, -10, 3, -17, 7, -18); curve(ctx, "#5a3216", 1.3, -1, -10, -3, -17, -7, -18);
  ctx.fillStyle = "#6d3d1c"; oval(ctx, 0, 4, 3, 11);
  ctx.fillStyle = "#8a522a"; oval(ctx, 0, -7, 6, 5.6);
  ctx.fillStyle = "#fff"; oval(ctx, -2.4, -7.4, 1.9, 2.2); oval(ctx, 2.4, -7.4, 1.9, 2.2); ctx.fillStyle = "#221208"; oval(ctx, -2, -7, 1, 1.3); oval(ctx, 2, -7, 1, 1.3);
}
/** A flower: neat, or a tangle of loose thread. The shape tells them apart, not only the colour. */
function flower(ctx, x, y, r, good) {
  if (good) {
    for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5 - Math.PI / 2; ctx.fillStyle = i % 2 ? "#ffe3ee" : "#fff7fb"; oval(ctx, x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52, r * 0.46, r * 0.36, a); }
    ctx.fillStyle = "#ffc52e"; oval(ctx, x, y, r * 0.27);
    return;
  }
  ctx.strokeStyle = "rgba(255,255,255,.72)"; ctx.lineWidth = Math.max(1, r * 0.16); ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x - r * 0.6, y - r * 0.5); ctx.bezierCurveTo(x + r * 0.9, y - r * 0.3, x - r * 0.9, y + r * 0.3, x + r * 0.6, y + r * 0.55); ctx.moveTo(x + r * 0.55, y - r * 0.55); ctx.quadraticCurveTo(x, y + r * 0.1, x - r * 0.5, y + r * 0.6); ctx.stroke();
}

// ---------- silk, bamboo, tape ----------
const motifTile = (s, small) => sprite(`motif-${s.dye}-${s.motif}-${small}`, small ? 26 : 44, small ? 26 : 44, (x, w) => {
  x.strokeStyle = x.fillStyle = DYE[s.dye].tint; x.globalAlpha = 0.55; x.lineWidth = w * 0.035; x.lineCap = "round";
  const c = w / 2;
  if (s.motif === "lotus") for (const [px, py] of [[c / 2, c / 2 + 1], [c * 1.5, c * 1.5 + 1]]) for (const a of [-1.1, -0.55, 0, 0.55, 1.1]) { x.save(); x.translate(px, py + c * 0.3); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(c * 0.2, -c * 0.4, 0, -c * 0.66); x.quadraticCurveTo(-c * 0.2, -c * 0.4, 0, 0); x.stroke(); x.restore(); }
  if (s.motif === "wave") for (const [px, py] of [[0, c], [w, c], [c, w], [c, 0.001]]) for (const r of [0.9, 0.6, 0.3]) { x.beginPath(); x.arc(px, py, c * r, Math.PI, TAU); x.stroke(); }
  if (s.motif === "leaf") for (const [px, py] of [[c * 0.5, c * 0.55], [c * 1.5, c * 1.55]]) for (const a of [0.5, 1.15, 1.8]) oval(x, px + Math.cos(a) * c * 0.24, py + Math.sin(a) * c * 0.24, c * 0.3, c * 0.075, a);
  if (s.motif === "dot") for (const [px, py] of [[c * 0.5, c * 0.5], [c * 1.5, c * 1.5]]) { oval(x, px, py, c * 0.12); x.beginPath(); x.arc(px, py, c * 0.3, 0, TAU); x.stroke(); }
});
const foldTile = () => sprite("folds", 64, 8, (x, w, h) => { x.fillStyle = shade(x, 0, 0, w, 0, "rgba(40,20,0,.13)", "rgba(255,255,255,.20)", "rgba(255,255,255,0)", "rgba(40,20,0,.07)", "rgba(255,255,255,.12)", "rgba(40,20,0,.13)"); x.fillRect(0, 0, w, h); });

/** A length of silk hanging from the pole; the first `dyed` px carry the dye and its motif. */
function silk(ctx, s, g, x, y, w, h, dyed, { tone = "", quiet = false } = {}) {
  if (w < 2) return;
  const amp = g.small ? 1 : 2.2;
  const path = () => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); for (let px = w; px > 0; px -= 9) ctx.lineTo(x + px, y + h - amp + Math.sin(px * 0.045 + s._t * 1.5) * amp); ctx.lineTo(x, y + h - amp); ctx.closePath(); };
  ctx.save();
  ctx.shadowColor = "rgba(90,48,8,.35)"; ctx.shadowBlur = g.small ? 5 : 12; ctx.shadowOffsetY = g.small ? 2 : 5;
  path(); ctx.fillStyle = tone || "#fdf6e6"; ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.clip();
  const d = Math.min(dyed, w);
  if (d > 0.5) {
    ctx.fillStyle = shade(ctx, 0, y, 0, y + h, DYE[s.dye].main, DYE[s.dye].deep); ctx.fillRect(x, y, d, h);
    if (!quiet) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, d, h); ctx.clip(); tiled(ctx, motifTile(s, g.small), x, y, d, h); ctx.restore(); }
    if (d < w) { ctx.fillStyle = shade(ctx, x + d, 0, x + d + 9, 0, `${DYE[s.dye].main}66`, `${DYE[s.dye].main}00`); ctx.fillRect(x + d, y, 9, h); }
  }
  tiled(ctx, foldTile(), x, y, w, h);
  ctx.fillStyle = "rgba(90,50,10,.22)"; ctx.fillRect(x, y, w, g.small ? 1.5 : 3);
  ctx.restore();
}

/** What is left on the roll at the end of the piece. */
function rollEnd(ctx, g, x, y, h, color = "#f4e6c8") {
  const r = g.small ? 5 : 9;
  ctx.save();
  ctx.shadowColor = "rgba(80,40,5,.4)"; ctx.shadowBlur = 5; ctx.shadowOffsetX = 1.5;
  ctx.fillStyle = shade(ctx, x, 0, x + r * 2, 0, "#fffaf0", color, "#b99a6c"); rr(ctx, x, y - 2, r * 2, h + 4, r * 0.8); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#7a4a22"; rr(ctx, x + r - 2, y - (g.small ? 6 : 10), 4, g.small ? 5 : 9, 1.5); ctx.fill(); rr(ctx, x + r - 2, y + h + 1, 4, g.small ? 4 : 8, 1.5); ctx.fill();
}

function posts(ctx, g, y0, y1) {
  const w = g.small ? 5 : 11;
  for (const x of [g.x0 - (g.small ? 6 : 16), g.x1 + (g.small ? 15 : 30)]) {
    ctx.fillStyle = shade(ctx, x - w / 2, 0, x + w / 2, 0, "#8a9a4a", "#c4cf7c", "#74843a"); ctx.fillRect(x - w / 2, y0, w, y1 - y0);
    for (let y = y0 + 14; y < y1; y += g.small ? 40 : 84) { ctx.fillStyle = "rgba(70,80,25,.55)"; ctx.fillRect(x - w / 2 - 1, y, w + 2, g.small ? 1.4 : 2.4); }
  }
}
/** The bamboo pole is the ruler of amounts: one joint per step. */
function pole(ctx, s, g, y, numbers) {
  const x0 = g.x0 - (g.small ? 9 : 22), x1 = g.x1 + (g.small ? 18 : 36), h = g.poleH;
  ctx.fillStyle = shade(ctx, 0, y, 0, y + h, "#dfe79c", "#b3bf63", "#87963f"); rr(ctx, x0, y, x1 - x0, h, h / 2); ctx.fill();
  const axis = axisOf(s), unit = s.job === "free" && s.thing === "money" ? MONEY_STEP : 1;
  const room = s.job === "sale" || unit > 1 ? (g.small ? 48 : 74) : g.small ? 24 : 40;
  const step = (s.job === "sale" ? [20000, 50000, 100000, 200000] : [5, 10, 20, 50]).find(k => k * g.ppu >= room) ?? axis;
  for (let u = 0; u <= axis + 1e-6; u += step / 5) {
    const big = Math.abs(u / step - Math.round(u / step)) < 1e-6, x = X(g, u);
    ctx.fillStyle = big ? "#59661f" : "rgba(80,92,30,.6)"; ctx.fillRect(x - (big ? 1 : 0.5), big ? y - (g.small ? 1.5 : 3) : y + h * 0.45, big ? 2 : 1, big ? h + (g.small ? 3 : 6) : h * 0.55);
    if (big && numbers) txt(ctx, vi(u * unit, 0), x, y - (g.small ? 6 : 11), { size: g.small ? 9 : 13, weight: 700, color: "#54350f", align: "center" });
  }
}

/** The elastic tape: 100 equal parts between x0 and the clip, however far it is pulled. */
function tape(ctx, g, y, h, len, { to = 100, plain = false, mark = null } = {}) {
  if (len < 3) return;
  const x0 = g.x0, end = Math.min((len * to) / 100, g.x1 - x0 + (g.small ? 12 : 22));
  const thin = h * (1 - 0.16 * clamp(len / (g.x1 - x0), 0, 1)), top = y + (h - thin) / 2;
  ctx.save();
  ctx.shadowColor = "rgba(90,48,8,.35)"; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
  if (to > 100) { ctx.fillStyle = "#f3e3b4"; rr(ctx, x0, top, end, thin, 3); ctx.fill(); }
  ctx.fillStyle = shade(ctx, 0, top, 0, top + thin, "#ffe26a", "#f8c62f", "#e8ac12"); rr(ctx, x0, top, len, thin, 3); ctx.fill();
  ctx.restore();
  const z = g.small ? 8.5 : 12.5;
  font(ctx, z, 700);
  const one = len / 100, half = ctx.measureText("100%").width / 2, lab = [10, 20, 25, 50].find(k => k * one >= (g.small ? 25 : 38)) ?? 100;
  for (let p = 0; p <= to && p * one <= end + 0.5; p++) {
    const ten = p % 10 === 0, five = p % 5 === 0;
    if (!five && one < 3) continue;
    if (!ten && five && one < 1) continue;
    ctx.fillStyle = ten ? "#7a3a08" : "rgba(122,58,8,.6)"; ctx.fillRect(x0 + p * one - (ten ? 0.8 : 0.4), top, ten ? 1.6 : 0.8, thin * (ten ? 0.42 : five ? 0.32 : 0.2));
    // no number at 0 and at 100 (the clip has its own tag), nor where it would run into the clip or the end
    if (!plain && p && p !== 100 && p % lab === 0 && Math.abs(p - 100) * one > half + (g.small ? 6 : 9) && p * one < end - half && (mark == null || Math.abs(p - mark) * one > half)) txt(ctx, `${p}%`, x0 + p * one, top + thin * 0.71, { size: z, weight: 700, color: "#7a2708", align: "center" });
  }
}

/** Clothes-peg holding the tape: whatever it is fastened to is 100%. */
function clip(ctx, g, x, y, h) {
  const w = g.small ? 8 : 13;
  ctx.save(); ctx.shadowColor = "rgba(80,30,5,.4)"; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = shade(ctx, x - w / 2, 0, x + w / 2, 0, "#f0614a", "#c9331d"); rr(ctx, x - w / 2, y, w, h, [2, 2, 4, 4]); ctx.fill(); ctx.restore();
  line(ctx, "#8f1f0e", 1.2, x, y + 2, x, y + h - 3); line(ctx, "#ffd9c9", g.small ? 1.4 : 2.2, x - w / 2 - 1, y + h * 0.55, x + w / 2 + 1, y + h * 0.55);
}

function knob(ctx, s, g, k, active, lead) {
  const held = s._drag?.id === k.id, hot = s._hover === k.id;
  if (!active) return;
  const r = k.r * (held ? 1.14 : hot ? 1.08 : 1);
  if (lead && !held) { const u = (s._t * 0.8) % 1; ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - u)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(k.x, k.y, r + u * (g.small ? 9 : 15), 0, TAU); ctx.stroke(); }
  ctx.save(); ctx.shadowColor = "rgba(60,25,0,.5)"; ctx.shadowBlur = held ? 9 : 5; ctx.shadowOffsetY = held ? 4 : 2;
  ctx.fillStyle = "#fff"; oval(ctx, k.x, k.y, r); ctx.restore();
  const c = k.id === "tape" ? CORAL : JADE;
  ctx.strokeStyle = c; ctx.lineWidth = g.small ? 1.6 : 2.2; ctx.beginPath(); ctx.arc(k.x, k.y, r - 1, 0, TAU); ctx.stroke();
  const a = r * 0.6, b = r * 0.32;
  line(ctx, c, g.small ? 1.8 : 2.6, k.x - a, k.y, k.x + a, k.y);
  for (const d of [-1, 1]) line(ctx, c, g.small ? 1.8 : 2.6, k.x + d * (a - b), k.y - b, k.x + d * a, k.y, k.x + d * (a - b), k.y + b);
}

/** Tags in a row, pushed apart so that none covers another; each keeps a thread to its own spot. */
function tags(ctx, g, list, y, dir, lo = 2, hi = g.w - 2) {
  const z = g.small ? 11 : 16, pad = g.small ? 5 : 9, h = g.small ? 16 : 26, gap = g.small ? 3 : 7;
  const row = list.filter(Boolean).map(t => { font(ctx, z, 800); return { ...t, w: ctx.measureText(t.text).width + pad * 2 }; }).sort((a, b) => a.x - b.x);
  row.forEach((t, i) => { t.l = Math.max(t.x - t.w / 2, i ? row[i - 1].l + row[i - 1].w + gap : lo); });
  for (let i = row.length - 1; i >= 0; i--) row[i].l = Math.min(row[i].l, (i < row.length - 1 ? row[i + 1].l - gap : hi) - row[i].w);
  for (const t of row) {
    const c = t.color ?? JADE, tip = clamp(t.x, t.l + 6, t.l + t.w - 6);
    ctx.save(); ctx.shadowColor = "rgba(80,40,5,.35)"; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1.5;
    ctx.fillStyle = t.soft ? "#fff3d6" : "#fff";
    ctx.beginPath(); ctx.roundRect(t.l, y - h / 2, t.w, h, h * 0.36); ctx.moveTo(tip - 4, y + (dir * h) / 2 - dir); ctx.lineTo(t.x, y + dir * (h / 2 + (g.small ? 3.5 : 7))); ctx.lineTo(tip + 4, y + (dir * h) / 2 - dir); ctx.fill(); ctx.restore();
    ctx.strokeStyle = c; ctx.lineWidth = g.small ? 1.1 : 1.6; ctx.setLineDash(t.soft ? [3, 2.5] : []); rr(ctx, t.l, y - h / 2, t.w, h, h * 0.36); ctx.stroke(); ctx.setLineDash([]);
    txt(ctx, t.text, t.l + t.w / 2, y + 0.5, { size: z, weight: t.soft ? 700 : 800, color: c, align: "center" });
  }
}
const dash = (ctx, color, width, ...pts) => { ctx.setLineDash([5, 4]); line(ctx, color, width, ...pts); ctx.setLineDash([]); };

// ---------- the boards ----------
/** Job 1: two embroidered pieces, 5 flowers in every column, 20 columns make exactly 100. */
function drawSkill(ctx, s, g) {
  const q = ask(s), v = s._v, cw = 5 * g.ppu, rh = (g.ch - (g.small ? 5 : 10)) / 5, r = Math.min(cw, rh) * (g.small ? 0.47 : 0.45);
  const spr = good => sprite(`flower-${good}-${r.toFixed(1)}`, r * 2.4, r * 2.4, x => flower(x, r * 1.2, r * 1.2, r, good));
  posts(ctx, g, g.rows[0].pole - 4, g.barY);
  [["left", q.a, NAMES.a, "indigo"], ["right", q.b, NAMES.b, "purple"]].forEach(([key, c, name, dye], i) => {
    const row = g.rows[i], n = s[key], len = (v[key] + spare(s, key)) * g.ppu, y = row.cloth;
    pole(ctx, s, g, row.pole, false);
    // the place where 100 flowers end
    ctx.fillStyle = "rgba(255,255,255,.26)"; ctx.fillRect(g.x0, y, g.x1 - g.x0, g.ch);
    dash(ctx, "rgba(120,60,10,.75)", g.small ? 1.2 : 2, g.x1, y - 2, g.x1, y + g.ch + (g.small ? 3 : 7));
    silk(ctx, { ...s, dye }, g, g.x0, y, len, g.ch, len, { quiet: true });
    const per = c.g / c.d, done = Math.round(n * per), shown = Math.floor(v[key] + 0.02);
    ctx.save(); ctx.beginPath(); ctx.rect(g.x0, y, len, g.ch); ctx.clip();
    // the seam: left of it the flowers really made, right of it "if it went on like that"
    const col = Math.floor(c.all / 5), odd = c.all % 5, sx = g.x0 + col * cw, sy = y + (g.small ? 2 : 4) + odd * rh, seam = odd ? [sx + cw, y, sx + cw, sy, sx, sy, sx, y + g.ch] : [sx, y, sx, y + g.ch];
    if (n > c.all) { ctx.fillStyle = "rgba(255,255,255,.13)"; ctx.beginPath(); for (let k = 0; k < seam.length; k += 2) ctx.lineTo(seam[k], seam[k + 1]); ctx.lineTo(g.x0 + len, y + g.ch); ctx.lineTo(g.x0 + len, y); ctx.fill(); }
    for (let k = 0; k < Math.min(shown + 5, 100); k++) {
      if (k >= n) break;
      const x = g.x0 + (Math.floor(k / 5) + 0.5) * cw, fy = y + (g.small ? 2 : 4) + ((k % 5) + 0.5) * rh;
      ctx.drawImage(spr(k < done), x - r * 1.2, fy - r * 1.2, r * 2.4, r * 2.4);
    }
    if (n > c.all) dash(ctx, "rgba(255,255,255,.95)", g.small ? 1.2 : 2, ...seam);
    ctx.restore();
    rollEnd(ctx, g, g.x0 + len, y, g.ch);
    // who, and how many of how many
    const k = g.small ? 0.5 : 0.92, z = g.small ? 11.5 : 18, hy = row.y + g.head / 2 - (g.small ? 0.5 : 2);
    ctx.save(); ctx.translate(g.x0 + (g.small ? 7 : 16), hy); ctx.scale(k, k); (i ? drawButterfly : drawSpider)(ctx, s._t); ctx.restore();
    const parts = [[`${name}: `, INK], [`${done}`, JADE], [" bông đẹp trong ", INK], [`${n}`, JADE], [" bông", INK]];
    if (n === 100) parts.push(["  →  ", INK], [`${done}%`, CORAL]);
    let x = g.x0 + (g.small ? 20 : 42);
    font(ctx, z, 700); ctx.textAlign = "left"; ctx.textBaseline = "middle";
    const wide = parts.reduce((sum, [t]) => sum + ctx.measureText(t).width, 0);
    const cut = g.x1 - g.x0 - (g.small ? 60 : 120); if (wide > cut) font(ctx, (z * cut) / wide, 700);
    ctx.strokeStyle = "rgba(255,240,205,.85)"; ctx.lineWidth = 3; ctx.lineJoin = "round";
    for (const [t, color] of parts) { ctx.strokeText(t, x, hy); ctx.fillStyle = color; ctx.fillText(t, x, hy); x += ctx.measureText(t).width; }
    txt(ctx, "100", g.x1, row.pole - (g.small ? 6 : 11), { size: g.small ? 9.5 : 14, weight: 800, color: "#7a3a08", align: "center" });
  });
}

/** Job 2: two pieces with their own tapes; the lower one is pulled. */
function drawSame(ctx, s, g) {
  const q = ask(s), v = s._v, open = s.guess !== "none";
  posts(ctx, g, g.rows[0].pole - 4, g.barY);
  const aim = q.k * percentOf(q.a.whole, q.a.p), both = [["left", q.a, "Tấm trên"], ["right", q.b, "Tấm dưới"]];
  both.forEach(([key, c], i) => {
    const row = g.rows[i], len = v[key] * g.ppu, y = row.cloth;
    pole(ctx, s, g, row.pole, false);
    silk(ctx, s, g, g.x0, y, len, g.ch, (len * c.p * easeOut(clamp(v.dye, 0, 1))) / 100);
    rollEnd(ctx, g, g.x0 + len, y, g.ch);
    tape(ctx, g, y + g.ch + (g.small ? 2 : 5), g.th, len, { plain: g.small, mark: open && i === 0 && q.k === 1 ? c.p : null });
  });
  if (open) { // the length to reach
    const x = X(g, aim), y = g.rows[1].cloth, y0 = q.k === 1 ? g.rows[0].cloth + g.ch : y - (g.small ? 5 : 10), hit = s.right === q.goal;
    dash(ctx, "rgba(90,40,5,.6)", g.small ? 2.6 : 4.4, x, y0, x, y + g.ch);
    dash(ctx, hit ? "#7dffc0" : "#fff", g.small ? 1.5 : 2.4, x, y0, x, y + g.ch);
  }
  both.forEach(([key, c, name], i) => {
    const row = g.rows[i], len = v[key] * g.ppu, y = row.cloth, z = g.small ? 11.5 : 17, now = s[key];
    const hy = row.y + g.head / 2 - (g.small ? 0.5 : 2);
    font(ctx, z, 700);
    ctx.fillStyle = "rgba(255,247,224,.85)"; rr(ctx, g.x0 - (g.small ? 4 : 8), hy - z * 0.68, ctx.measureText(`${name} dài ${now} m, nhuộm ${c.p}%`).width + (g.small ? 9 : 18), z * 1.36, z * 0.4); ctx.fill();
    block(ctx, `${name} dài ${now} m, nhuộm ${c.p}%`, g.x0, hy - z, g.x1 - g.x0, z * 2, { size: z, weight: 700 });
    const ty = y + g.ch + (g.small ? 2 : 5) + g.th + (g.small ? 10 : 17), part = percentOf(now, c.p);
    tags(ctx, g, [open && { x: g.x0 + (len * c.p) / 100, text: `${c.p}% là ${vi(part)} m`, color: JADE }, { x: g.x0 + len, text: `100%${g.small ? "" : ` là ${now} m`}`, color: CORAL, soft: true }], ty, -1);
  });
}

/** Jobs 3 to 6 and free play: one piece, the pole above it for amounts, the tape below for percentages. */
function drawSingle(ctx, s, g) {
  const q = ask(s), v = s._v, free = s.job === "free", open = free || s.guess !== "none";
  const y = g.cloth, top = [], low = [];
  const at = u => X(g, u);
  posts(ctx, g, g.pole - 4, g.barY);
  pole(ctx, s, g, g.pole, true);
  const W = v.whole * g.ppu, P = v.part * g.ppu, T = v.tape * g.ppu;

  if (s.job === "sale") {
    const { price, off } = prices(s);
    if (!g.small || g.icon) drawItem(ctx, q.itemNo, g.x0 - g.icon / 2 - (g.small ? 5 : 8), y + g.ch / 2, g.small ? 0.42 : 1);
    silk(ctx, s, g, g.x0, y, W, g.ch, W);
    for (let j = 0; j < s.used; j++) { // what each voucher cut away
      const a = Math.max(at(price[j + 1]), g.x0 + W), b = at(price[j]);
      if (b - a < 2) continue;
      ctx.save(); ctx.beginPath(); ctx.rect(a, y, b - a, g.ch); ctx.fillStyle = j ? "rgba(255,248,230,.75)" : "rgba(255,248,230,.5)"; ctx.fill(); ctx.clip();
      ctx.strokeStyle = j ? "rgba(185,42,23,.5)" : "rgba(120,70,20,.38)"; ctx.lineWidth = 1.4; for (let k = -g.ch; k < b - a; k += j ? 6 : 11) { ctx.beginPath(); ctx.moveTo(a + k, y + g.ch); ctx.lineTo(a + k + g.ch, y); ctx.stroke(); }
      ctx.restore();
      dash(ctx, "#7a3a08", 1.4, b, y, b, y + g.ch);
      ctx.save(); ctx.translate((a + b) / 2, y + g.ch / 2);
      const text = `−${off[j]}%`, room = b - a - 6, z = g.small ? 13 : 24;
      font(ctx, z, 800); if (ctx.measureText(text).width > room) ctx.rotate(-Math.PI / 2);
      const tw = ctx.measureText(text).width; ctx.fillStyle = "rgba(255,255,255,.9)"; rr(ctx, -tw / 2 - 4, -z * 0.68, tw + 8, z * 1.36, 5); ctx.fill();
      txt(ctx, text, 0, 1, { size: z, weight: 800, color: CORAL, align: "center" }); ctx.restore();
    }
    top.push({ x: at(price[0]), text: `${s.used ? "đầu: " : ""}${vi(price[0])}${g.small && s.used ? "" : " đồng"}`, soft: s.used > 0 });
    if (s.used) top.push({ x: at(price[s.used]), text: `${vi(price[s.used])} đồng` });
    if (s.solved) low.push({ x: at(price[2]), text: `còn ${tagText(price[2], price[0])}`, color: CORAL }, { x: at((price[0] + price[2]) / 2), text: `giảm ${vi(q.total)}%`, color: CORAL, soft: true });
  } else if (s.job === "roll") {
    const o = easeOut(clamp(v.open, 0, 1)), full = v.part + (v.whole - v.part) * o;
    silk(ctx, s, g, g.x0, y, full * g.ppu, g.ch, P);
    if (o > 0.3) rollEnd(ctx, g, at(full), y, g.ch);
    if (o < 1) drawParcel(ctx, g, at(v.part), y, o);
    dash(ctx, "#7a3a08", g.small ? 1.4 : 2.2, at(q.part), y - 1, at(q.part), g.tape + g.th * 0.4);
    top.push({ x: at(q.part), text: `${q.part} m` });
    if (s.solved) top.push({ x: at(q.whole), text: `cả cuộn ${q.whole} m` });
  } else {
    silk(ctx, s, g, g.x0, y, W, g.ch, P, { tone: v.wet > 0.02 && s.job === "wash" ? "#e6eef0" : "" });
    rollEnd(ctx, g, g.x0 + W, y, g.ch);
    if (s.job === "wash") weather(ctx, s, g, W);
  }

  if (s.job === "wash") {
    const l = q.len;
    if (s.whole !== l[0] || s.solved) { dash(ctx, "#7a3a08", g.small ? 1.3 : 2, at(l[0]), y - 2, at(l[0]), y + g.ch + 2); top.push({ x: at(l[0]), text: `lúc đầu ${l[0]} m`, soft: true }); }
    if (s.stage && !s.solved && s.whole !== l[1]) { dash(ctx, JADE, g.small ? 1.3 : 2, at(l[1]), y - 2, at(l[1]), y + g.ch + 2); top.push({ x: at(l[1]), text: `${l[1]} m`, soft: true }); }
    top.push({ x: g.x0 + W, text: `${s.whole} m` });
  }
  if (s.job === "order") top.push(s.part > 0 && { x: g.x0 + P, text: `${s.part} m` }, { x: g.x0 + W, text: `cả tấm ${q.whole} m`, soft: true });
  if (free) { const f = freeFacts(s); top.push({ x: g.x0 + P, text: measureText(s, f.part) }, { x: g.x0 + W, text: `${g.small ? "cả: " : s.thing === "money" ? "tất cả " : "cả tấm "}${measureText(s, f.whole)}`, soft: true }); }

  // the tape, its clip and what it reads
  const edge = s.job === "wash" ? W : P;
  const over = s.job === "wash" ? 170 : T > 0 && edge > T ? Math.ceil((edge / T) * 100) : 100;
  const target = s.job === "roll" ? q.p : s.job === "order" && q.kind === "part" ? q.p : null;
  tape(ctx, g, g.tape, g.th, T, { to: over, mark: target });
  if (target != null) { // the mark the customer asks for
    const x = g.x0 + (T * target) / 100;
    ctx.fillStyle = CORAL; ctx.beginPath(); ctx.moveTo(x - (g.small ? 4 : 7), g.tape - (g.small ? 4 : 7)); ctx.lineTo(x + (g.small ? 4 : 7), g.tape - (g.small ? 4 : 7)); ctx.lineTo(x, g.tape + (g.small ? 4 : 6)); ctx.closePath(); ctx.fill();
    line(ctx, CORAL, g.small ? 1.6 : 2.4, x, g.tape, x, g.tape + g.th);
    low.push({ x, text: `${target}%`, color: CORAL, soft: s.job === "order" && s.part * 100 !== target * s.tape });
  }
  if (free) low.push({ x: g.x0 + P, text: tagText(...freeFacts(s).ratio), color: CORAL });
  if (s.job === "order" && open && s.part > 0 && !(target != null && s.part * 100 === target * s.tape)) low.push({ x: g.x0 + P, text: tagText(s.part, s.tape), color: CORAL });
  if (s.job === "order" && !open && q.kind === "percent") low.push({ x: g.x0 + P, text: "?%", color: CORAL });
  if (s.job === "wash" && open && s.whole !== s.tape) low.push({ x: g.x0 + W, text: tagText(s.whole, s.tape), color: CORAL });
  if (s.job !== "wash" || open) low.push({ x: g.x0 + T, text: "100%", color: CORAL, clip: true });

  const on = handles(s), lead = hint(s);
  if (on.includes("part") || (s.job === "order" && q.kind === "part" && !s.solved)) brush(ctx, s, g, g.x0 + P);
  if (open || s.job !== "wash") clip(ctx, g, g.x0 + T, g.tape - (g.small ? 2 : 4), g.th + (g.small ? 9 : 14));
  // with the clip loose its tag makes room for the knob
  const row = g.pegRow - (g.small ? 0.5 : 0);
  if (on.includes("tape")) {
    const k = gripAt(s, g, "tape"), z = g.small ? 11.5 : 16, flip = k.x > g.w - 70, gap = g.small ? 3 : 7;
    font(ctx, z, 800);
    const text = ctx.measureText("100%").width + 6, from = k.x - k.r - gap - (flip ? text : 0), to = k.x + k.r + gap + (flip ? 0 : text);
    low.pop();
    // the tags stand beside the knob, on the side they belong to if there is room
    const left = low.filter(t => t.x <= k.x && from > (g.small ? 52 : 90)), right = low.filter(t => !left.includes(t));
    tags(ctx, g, left, row, -1, 2, from);
    tags(ctx, g, right, row, -1, to);
    knob(ctx, s, g, k, true, lead === "tape");
    txt(ctx, "100%", k.x + (flip ? -1 : 1) * (k.r + 4), k.y + (g.small ? 0.5 : 1), { size: z, weight: 800, color: CORAL, align: flip ? "right" : "left", halo: "rgba(255,240,205,.95)" });
  } else tags(ctx, g, low, row, -1);
  tags(ctx, g, top, g.yTags, 1);
  for (const id of on) if (id !== "tape") knob(ctx, s, g, gripAt(s, g, id), true, lead === id);
}

/** Dyer's brush standing at the edge of the dyed part. */
function brush(ctx, s, g, x) {
  const k = g.small ? 0.52 : 1, y = g.cloth;
  line(ctx, "rgba(255,255,255,.85)", g.small ? 1.4 : 2.4, x, y, x, g.tape + g.th * 0.3);
  ctx.save(); ctx.translate(x, y + g.ch * 0.72); ctx.scale(k, k);
  ctx.fillStyle = DYE[s.dye].deep; ctx.beginPath(); ctx.moveTo(-15, 0); ctx.quadraticCurveTo(-12, 22, -15, 30); for (let i = -15; i < 15; i += 5) ctx.lineTo(i + 2.5, 26 + (Math.abs(i) % 2) * 4); ctx.lineTo(15, 30); ctx.quadraticCurveTo(12, 22, 15, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(ctx, -17, 0, 17, 0, "#e2b06b", "#a86d31"); rr(ctx, -17, -9, 34, 11, 3); ctx.fill();
  ctx.fillStyle = shade(ctx, -4, 0, 4, 0, "#eec084", "#a86d31"); rr(ctx, -4, -46, 8, 40, 4); ctx.fill();
  ctx.restore();
}
/** Brown paper over the rest of the roll, so that nobody sees how long it is. */
function drawParcel(ctx, g, x, y, o) {
  const x1 = g.x1 + (g.small ? 11 : 20), h = g.ch + (g.small ? 2 : 6);
  ctx.save(); ctx.globalAlpha = 1 - o; ctx.translate(0, -o * h * 0.6);
  ctx.shadowColor = "rgba(80,40,5,.4)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  ctx.fillStyle = shade(ctx, 0, y, 0, y + h, "#d9b384", "#bb8c57"); rr(ctx, x, y - 1, x1 - x, h, 3); ctx.fill(); ctx.shadowColor = "transparent";
  ctx.save(); rr(ctx, x, y - 1, x1 - x, h, 3); ctx.clip();
  for (let i = 0; i < 16; i++) line(ctx, "rgba(110,65,20,.16)", 1, x + rnd(i, 2) * (x1 - x), y, x + rnd(i, 5) * (x1 - x), y + h);
  const cx = (x + x1) / 2;
  ctx.fillStyle = "#c43b2c"; ctx.fillRect(x, y + h * 0.44, x1 - x, h * 0.1); ctx.fillRect(x + (x1 - x) * 0.82, y, g.small ? 6 : 12, h);
  ctx.restore();
  ctx.fillStyle = CREAM; oval(ctx, cx, y + h * 0.49, h * 0.27); txt(ctx, "?", cx, y + h * 0.5, { size: h * 0.4, weight: 800, color: CORAL, align: "center" });
  ctx.restore();
}
/** Water dripping while the silk is soaked, sun while it dries. */
function weather(ctx, s, g, W) {
  const wet = s._v.wet ?? 0;
  if (wet > 0.05) for (let i = 0; i < 14; i++) {
    const u = (s._t * 0.9 + rnd(i, 1)) % 1; if (rnd(i, 3) * 100 > W / g.ppu) continue;
    ctx.fillStyle = `rgba(200,236,255,${0.9 * wet * (1 - u)})`; const x = X(g, rnd(i, 3) * 100), k = g.small ? 1.5 : 3; oval(ctx, x, g.cloth + g.ch * (0.55 + u * 0.4), k * 0.8, k * 1.4);
  }
  if (wet < -0.05) {
    ctx.save(); ctx.globalAlpha = -wet * 0.5; ctx.beginPath(); ctx.rect(g.x0, g.cloth, W, g.ch); ctx.clip();
    for (let i = 0; i < 4; i++) { const x = g.x0 + ((s._t * 14 + i * 190) % Math.max(200, W + 200)) - 100; ctx.fillStyle = "rgba(255,226,120,.45)"; ctx.beginPath(); ctx.moveTo(x, g.cloth); ctx.lineTo(x + 34, g.cloth); ctx.lineTo(x - 16, g.cloth + g.ch); ctx.lineTo(x - 60, g.cloth + g.ch); ctx.fill(); }
    ctx.restore();
  }
}
/** What is on sale: scarf, blouse, áo dài, bag, lantern; about 80 × 150 units. */
function drawItem(ctx, n, x, y, k) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  const c = shade(ctx, -30, 0, 30, 0, "#e2566a", "#b32c46");
  line(ctx, "#7a4a22", 3, 0, -74, 0, -62);
  if (n === 0) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-26, -60); ctx.quadraticCurveTo(0, -36, 26, -60); ctx.lineTo(20, -44); ctx.lineTo(16, 60); ctx.lineTo(0, 56); ctx.lineTo(-2, -30); ctx.lineTo(-8, 34); ctx.lineTo(-24, 38); ctx.lineTo(-20, -44); ctx.closePath(); ctx.fill(); for (let i = -22; i < 16; i += 5) line(ctx, "#ffd9a0", 1.6, i, i < -6 ? 38 : 58, i, i < -6 ? 48 : 70); }
  if (n === 1 || n === 2) {
    const long = n === 2;
    line(ctx, "#7a4a22", 3, -24, -56, 0, -64, 24, -56);
    if (long) { ctx.fillStyle = "#f7efe2"; ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(16, 0); ctx.lineTo(20, 72); ctx.lineTo(-20, 72); ctx.fill(); }
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-9, -58); ctx.lineTo(9, -58); ctx.lineTo(24, -50); ctx.lineTo(36, 4); ctx.lineTo(27, 7); ctx.lineTo(17, -26); ctx.lineTo(15, -4); ctx.lineTo(long ? 22 : 20, long ? 60 : 26); ctx.lineTo(long ? -8 : -20, long ? 62 : 26); ctx.lineTo(-15, -4); ctx.lineTo(-17, -26); ctx.lineTo(-27, 7); ctx.lineTo(-36, 4); ctx.lineTo(-24, -50); ctx.closePath(); ctx.fill();
    curve(ctx, "#ffd9a0", 2, 0, -56, 6, -42, 16, -36); flower(ctx, -2, long ? 36 : 6, 9, true);
  }
  if (n === 3) { curve(ctx, "#8a5a24", 4, -20, -22, 0, -92, 20, -22); ctx.fillStyle = c; rr(ctx, -32, -24, 64, 58, [6, 6, 16, 16]); ctx.fill(); flower(ctx, 0, 6, 17, true); line(ctx, "#ffd9a0", 2, -30, -14, 30, -14); }
  if (n === 4) { ctx.fillStyle = shade(ctx, -30, 0, 30, 0, "#f48a3c", "#e0502c"); oval(ctx, 0, -12, 30, 36); ctx.strokeStyle = "rgba(255,230,170,.8)"; ctx.lineWidth = 1.8; for (const a of [10, 21]) { ctx.beginPath(); ctx.ellipse(0, -12, a, 36, 0, 0, TAU); ctx.stroke(); } ctx.fillStyle = "#7a4a22"; rr(ctx, -13, -52, 26, 7, 3); ctx.fill(); rr(ctx, -13, 20, 26, 7, 3); ctx.fill(); for (const i of [-6, 0, 6]) line(ctx, "#d23a2a", 2, i, 28, i, 58); }
  ctx.restore();
}

function drawCoupon(ctx, g, b, percent, lifted) {
  ctx.save(); ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.rotate(lifted ? -0.05 : 0); ctx.scale(lifted ? 1.05 : 1, lifted ? 1.05 : 1);
  const { w, h } = b, n = h * 0.16;
  ctx.shadowColor = "rgba(70,30,0,.45)"; ctx.shadowBlur = lifted ? 14 : 6; ctx.shadowOffsetY = lifted ? 7 : 2;
  ctx.fillStyle = "#fff6dd"; ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, -h / 2); ctx.lineTo(w / 2, -n); ctx.arc(w / 2, 0, n, -Math.PI / 2, Math.PI / 2, true); ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.lineTo(-w / 2, n); ctx.arc(-w / 2, 0, n, Math.PI / 2, -Math.PI / 2, true); ctx.closePath(); ctx.fill();
  ctx.shadowColor = "transparent"; ctx.strokeStyle = CORAL; ctx.lineWidth = g.small ? 1.4 : 2.2; ctx.stroke();
  dash(ctx, CORAL, 1.2, -w * 0.2, -h / 2 + 3, -w * 0.2, h / 2 - 3);
  ctx.save(); ctx.translate(-w * 0.35, 0); flower(ctx, 0, 0, h * 0.26, true); ctx.strokeStyle = CORAL; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, h * 0.3, 0, TAU); ctx.stroke(); ctx.restore();
  txt(ctx, `Giảm ${percent}%`, w * 0.13, 0.5, { size: g.small ? 13 : 21, weight: 800, color: CORAL, align: "center", max: w * 0.54 });
  ctx.restore();
}

function drawBubble(ctx, s, g) {
  const { x, y, w, h } = g.bub, told = s._nudge > 0 ? { text: "Em đoán trước đã nhé: chạm một ô ở dưới, rồi mới kéo để kiểm tra.", tone: "warn" } : s._told;
  const k = g.small ? 0.52 : 1.05;
  ctx.save(); ctx.translate(g.small ? 26 : 66, y + h - (g.small ? 6 : 8)); ctx.scale(k, k); drawWorm(ctx, s._t, told.tone); ctx.restore();
  ctx.save(); ctx.shadowColor = "rgba(90,48,8,.35)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  ctx.fillStyle = CREAM; ctx.beginPath(); ctx.roundRect(x, y, w, h, g.small ? 9 : 16); ctx.moveTo(x + 1, y + h * 0.42); ctx.lineTo(x - (g.small ? 6 : 13), y + h * 0.52); ctx.lineTo(x + 1, y + h * 0.66); ctx.fill(); ctx.restore();
  const tone = { good: "#1a8a57", warn: "#c4501a" }[told.tone];
  if (tone) { ctx.fillStyle = tone; rr(ctx, x, y + (g.small ? 9 : 14), g.small ? 3 : 5, h - (g.small ? 18 : 28), 3); ctx.fill(); }
  const pad = g.small ? 9 : 20;
  block(ctx, told.text, x + pad, y + 4, w - pad * 1.7, h - 8, { size: g.small ? 13 : 20, min: g.small ? 9 : 13, weight: 600 });
}

/** Under the board: what the tape reads now, later the calculation as written in class. */
function drawLines(ctx, s, g) {
  if (s.job === "sale" && !s.solved && !s.used) return;
  const math = mathOf(s);
  const y = g.yLines, h = g.lines, x = g.small ? 8 : 60, w = g.w - 2 * x;
  if (!math) {
    let text = s.job === "order" && !s.part ? "" : reading(s), bx = x, bw = w;
    if (!text) return;
    if (s.job === "sale") { // beside the voucher that is left
      const cw = g.small ? 104 : 178, off = g.small ? 0 : 40, a = s.first ? g.x0 + off + cw + 8 : x, b = s.first ? g.w - x : g.x1 - cw - off - 12;
      bx = a; bw = b - a;
    }
    font(ctx, g.small ? 13 : 20, 700);
    const tw = Math.min(bw, ctx.measureText(text).width + (g.small ? 20 : 44)), hh = Math.min(h - 2, ctx.measureText(text).width > bw - 12 ? h : g.small ? 24 : 42), cx = s.job === "sale" ? bx + bw / 2 : g.w / 2;
    ctx.fillStyle = "rgba(255,250,238,.9)"; rr(ctx, cx - tw / 2, y + (h - hh) / 2, tw, hh, hh / 2); ctx.fill();
    block(ctx, text, cx - tw / 2 + 6, y, tw - 12, h, { size: g.small ? 13 : 20, min: 8.5, weight: 700, align: "center" });
    return;
  }
  const free = s.job === "free", inline = g.small && math.lines.length > 1 && !["sale", "wash"].includes(s.job);
  const lines = free ? [reading(s), math.lines[0], ...(g.small ? [] : [math.rule])] : inline ? [math.lines.join("   ")] : [math.rule, ...math.lines];
  const lh = Math.min(h / lines.length, g.small ? 15 : 27);
  const y0 = y + (h - lh * lines.length) / 2;
  let wide = 0;
  lines.forEach((t, i) => { font(ctx, Math.min(lh * 0.86, g.small ? 12.5 : 20), i || free ? 700 : 600); wide = Math.max(wide, ctx.measureText(t).width); });
  wide = Math.min(w, wide + (g.small ? 18 : 50));
  ctx.fillStyle = "rgba(255,250,238,.92)"; rr(ctx, g.w / 2 - wide / 2, y0 - 1, wide, lh * lines.length + 2, g.small ? 7 : 12); ctx.fill();
  lines.forEach((t, i) => block(ctx, t, g.w / 2 - wide / 2 + 5, y0 + i * lh, wide - 10, lh, { size: Math.min(lh * 0.82, i || free ? (g.small ? 12.5 : 20) : g.small ? 10.5 : 15), min: 7.5, lh: 1.1, weight: i || free || inline ? 700 : 600, align: "center" }));
}

function drawChip(ctx, s, g, b) {
  const down = s._press === b.id, hot = s._hover === b.id;
  ctx.save();
  if (b.kind === "pot") {
    const cx = b.x + b.w / 2, y = b.y + b.h, on = s.dye === b.dye, c = DYE[b.dye];
    ctx.translate(cx, y); ctx.scale(on || hot ? 1.06 : 1, on || hot ? 1.06 : 1);
    ctx.fillStyle = "rgba(60,35,15,.3)"; oval(ctx, 0, -3, 30, 6);
    ctx.fillStyle = shade(ctx, -28, 0, 28, 0, "#8d4f2b", "#c47c4a", "#7c4322"); ctx.beginPath(); ctx.moveTo(-22, -54); ctx.quadraticCurveTo(-34, -26, -19, -3); ctx.quadraticCurveTo(0, 2, 19, -3); ctx.quadraticCurveTo(34, -26, 22, -54); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#a9653a"; oval(ctx, 0, -54, 25, 8); ctx.fillStyle = c.main; oval(ctx, 0, -54, 20, 5.6); ctx.fillStyle = "rgba(255,255,255,.35)"; oval(ctx, -6, -55.5, 7, 1.5);
    if (on) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, -54, 26, 9, 0, 0, TAU); ctx.stroke(); }
    ctx.fillStyle = "rgba(255,248,230,.95)"; rr(ctx, -27, -31, 54, 17, 5); ctx.fill();
    txt(ctx, c.name, 0, -22, { size: 11, weight: 700, align: "center", max: 50 });
    ctx.restore();
    return;
  }
  const bounce = b.guess && s._nudge > 0 ? Math.abs(Math.sin(s._nudge * 9 + b.x)) * -(g.small ? 4 : 8) : 0;
  ctx.translate(0, (down ? 2 : hot ? -1 : 0) + bounce);
  ctx.shadowColor = "rgba(70,35,5,.4)"; ctx.shadowBlur = hot ? 10 : 6; ctx.shadowOffsetY = down ? 1 : 3;
  const main = b.main || b.on;
  ctx.fillStyle = main ? shade(ctx, 0, b.y, 0, b.y + b.h, "#d5472f", "#ab2814") : shade(ctx, 0, b.y, 0, b.y + b.h, "#ffffff", "#fff0d2");
  rr(ctx, b.x, b.y, b.w, b.h, g.small ? 10 : 14); ctx.fill(); ctx.shadowColor = "transparent";
  ctx.strokeStyle = main ? "#ffe2c8" : hot ? CORAL : "#c08a4a"; ctx.lineWidth = main ? 1.4 : 1.6; ctx.stroke();
  if (!main) { ctx.setLineDash([4, 3]); ctx.strokeStyle = "rgba(185,42,23,.45)"; ctx.lineWidth = 1; rr(ctx, b.x + 3.5, b.y + 3.5, b.w - 7, b.h - 7, g.small ? 7 : 11); ctx.stroke(); ctx.setLineDash([]); }
  const color = main ? "#fff" : INK, words = b.text.length > 13 && b.w < 130;
  if (words) block(ctx, b.text, b.x + 6, b.y + 2, b.w - 12, b.h - 4, { size: g.small ? 13 : 16, min: 10, weight: 700, color, align: "center", lh: 1.15, plain: main });
  else txt(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.5, { size: g.small ? 14 : 19, weight: 700, color, align: "center", max: b.w - 12 });
  ctx.restore();
}

function drawParty(ctx, s, g) {
  if (!s._party) return;
  const { t, big } = s._party, n = big ? 60 : 22;
  for (let i = 0; i < n; i++) {
    const y = -20 + (t * (0.32 + rnd(i, 2) * 0.35) - rnd(i, 3) * 0.3) * g.h; if (y < -15) continue;
    ctx.save(); ctx.globalAlpha = clamp(2.8 - t, 0, 1); ctx.translate(rnd(i, 1) * g.w + Math.sin(t * 2.4 + i) * 16, y); ctx.rotate(t * 3 + i);
    ctx.fillStyle = ["#e0408c", "#f58fbd", "#ffd23e", "#fff", "#c92f7a"][i % 5]; const k = g.small ? 0.6 : 1; oval(ctx, 0, 0, 7 * k, 4 * k); ctx.restore();
  }
}

// ---------- panel controls that need more than the kit's own ----------
function guessControl(box, api) {
  const text = document.createElement("p");
  text.style.cssText = "margin:0;font-weight:600;line-height:1.45";
  text.setAttribute("aria-live", "polite");
  const grid = document.createElement("div");
  grid.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:8px";
  box.append(text, grid);
  let shown = "";
  return () => {
    const s = api.state;
    const told = (s._hold && s._told ? s._told : story(s)).text; // like the bubble, it waits until the handle is let go
    if (text.textContent !== told) text.textContent = told;
    const list = s.job !== "free" && s.guess === "none" ? choices(s.job, s.round) : [];
    const key = list.length ? `${s.job}${s.round}` : "";
    if (key === shown) return;
    shown = key;
    grid.replaceChildren(...list.map(c => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = c.text;
      b.addEventListener("click", () => guess(api.state, api, c.id));
      return b;
    }));
    grid.hidden = !list.length;
  };
}

/** A slider for a handle; its range follows the question. */
const handleSlider = (id, label) => (box, api) => {
  const head = document.createElement("span"), name = document.createElement("span"), out = document.createElement("output"), input = document.createElement("input");
  head.className = "row-head";
  input.type = "range";
  head.append(name, out);
  box.append(head, input);
  const byPercent = s => s.job === "free" && id === "part" && s.keep === "percent";
  const show = () => {
    const s = api.state, on = handles(s).includes(id);
    box.hidden = !on;
    if (!on) return;
    const r = byPercent(s) ? { min: 0, max: 100, step: 1 } : range(s, id), value = byPercent(s) ? s.percent : s[id];
    Object.assign(input, { min: r.min, max: r.max, step: r.step });
    input.value = value;
    input.style.setProperty("--fill", `${((value - r.min) / (r.max - r.min || 1)) * 100}%`);
    name.textContent = label(s);
    input.setAttribute("aria-label", label(s));
    out.textContent = byPercent(s) ? `${value}%` : s.job === "free" ? measureText(s, value * (s.thing === "money" ? MONEY_STEP : 1)) : s.job === "skill" ? `${value} bông` : `${value} m`;
  };
  input.addEventListener("input", () => {
    const s = api.state, x = Number(input.value);
    wake(s);
    s._hold = true;
    drag(s, id, byPercent(s) ? (x * s.whole) / 100 : x);
    show();
    api.redraw();
  });
  input.addEventListener("change", () => {
    const s = api.state, key = byPercent(s) ? "percent" : id, value = s[key];
    commit(s, api, id);
    api.emit("param", { key, value }, "param");
  });
  return show;
};

const options = table => Object.entries(table).map(([value, v]) => ({ value, label: v.name ?? v }));
const couponButton = i => (box, api) => {
  const b = document.createElement("button");
  b.type = "button";
  b.addEventListener("click", () => coupon(api.state, api, i));
  box.append(b);
  return () => {
    const s = api.state;
    box.hidden = !(couponLeft(s, i) && s.guess !== "none" && !s.solved);
    if (!box.hidden) b.textContent = `Dán phiếu giảm ${puzzle("sale", s.round).off[i]}%`;
  };
};

mount({
  slug: "ti-so-phan-tram",
  version: "1.0.0",
  title: "Tỉ số phần trăm ở xưởng lụa",
  hint: "Đoán trước, rồi kéo thước co dãn, cuộn lụa hoặc chổi nhuộm để kiểm tra. Kẹp đỏ 100% ở đâu thì chỗ đó được coi là cả tấm.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt) {
    wake(s);
    s._t += dt;
    const goal = targets(s), q = 1 - Math.exp(-9 * dt);
    for (const k of Object.keys(goal)) { const now = s._v[k] ?? goal[k]; s._v[k] = Math.abs(goal[k] - now) < Math.abs(goal[k]) * 1e-5 ? goal[k] : now + (goal[k] - now) * (s._drag?.id === k ? 1 : k === "open" || k === "dye" || k === "wet" ? q * 0.4 : q); }
    if (s._nudge > 0) s._nudge = Math.max(0, s._nudge - dt * 0.42);
    if (s._party && (s._party.t += dt) > 2.8) s._party = null;
  },
  controls: [
    { type: "custom", render: guessControl },
    { type: "custom", render: handleSlider("left", () => `Kéo dài tấm của ${NAMES.a}`) },
    { type: "custom", render: handleSlider("right", s => (s.job === "skill" ? `Kéo dài tấm của ${NAMES.b}` : "Cả tấm dưới dài")) },
    { type: "custom", render: handleSlider("tape", () => "Kẹp 100% ở chỗ") },
    { type: "custom", render: handleSlider("whole", s => (s.job === "free" ? "Cả tấm (100%)" : "Kéo cuộn: lụa dài")) },
    { type: "custom", render: handleSlider("part", s => (s.job === "free" ? "Phần nhuộm" : "Chổi nhuộm tới")) },
    { type: "custom", render: couponButton(0) },
    { type: "custom", render: couponButton(1) },
    { type: "button", label: "Câu khác", primary: true, visible: s => s.solved, action: (s, api) => next(s, api) },
    { type: "button", label: "Đoán lại câu này từ đầu", visible: s => s.job !== "free" && s.guess !== "none", action: (s, api) => redo(s, api) },
    { type: "select", key: "job", label: "Việc trong xưởng", options: options(JOB), onChange: s => { const job = s.job; s.job = s._job ?? job; open(s, job); } },
    { type: "stepper", key: "round", label: "Câu số", min: 1, max: ROUNDS, visible: s => s.job !== "free", onChange: s => { const n = s.round; s._job = s.job; open(s, s.job, n); } },
    { type: "select", key: "keep", label: "Khi kéo cuộn lụa thì giữ nguyên", visible: s => s.job === "free", options: [{ value: "percent", label: "Số phần trăm" }, { value: "amount", label: "Số mét nhuộm (số tiền)" }], onChange: s => { const k = s.keep; s.keep = k === "amount" ? "percent" : "amount"; setKeep(s, k); } },
    { type: "select", key: "thing", label: "Cả tấm là", visible: s => s.job === "free", options: [{ value: "silk", label: "Tấm lụa (mét)" }, { value: "money", label: "Số tiền (đồng)" }] },
    { type: "heading", label: "Tùy chỉnh" },
    { type: "select", key: "dye", label: "Màu nhuộm", options: options(DYE) },
    { type: "select", key: "motif", label: "Hoa văn", options: options(MOTIF) },
  ],
  readouts: ["100% là", "Phần đang xét", "Tỉ số phần trăm", "Viết cách khác"].map((label, i) => ({ label, value: s => board(s)[i] })),
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s);
      const b = buttons(s, g).find(k => inside(k, p));
      if (b?.kind === "coupon") {
        if (s.guess === "none") return nudge(s), true;
        s._drag = { coupon: b.coupon, sx: p.x, sy: p.y, x: p.x, y: p.y, ox: b.x - p.x, oy: b.y - p.y, moved: false };
        return true;
      }
      if (b) { s._press = b.id; return true; }
      const id = gripUnder(s, g, p);
      if (!id) return false;
      if (s.job !== "free" && s.guess === "none") { nudge(s); return true; }
      const k = id === "right" || id === "left" || id === "whole" || id === "part" || id === "tape" ? s._v[id] : 0;
      s._drag = { id, off: X(g, k) - p.x, from: s.job === "free" && id === "part" ? `${s.part}|${s.percent}` : s[id] };
      s._hold = true;
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      if (d.id) {
        const g = geo(view, s);
        drag(s, d.id, (p.x + d.off - g.x0) / g.ppu, Math.max((g.small ? 7 : 9) / g.ppu, s.job === "skill" ? range(s, d.id).step * 0.8 : 0)); // the last group before 100 is not a stop on the way
        return;
      }
      d.x = p.x; d.y = p.y;
      if (Math.hypot(p.x - d.sx, p.y - d.sy) > 6) d.moved = true;
    },
    up(p, s, api, view) {
      const g = geo(view, s);
      if (s._press) {
        const b = buttons(s, g).find(k => k.id === s._press);
        s._press = null;
        if (b && inside(b, p, 8)) press(s, api, b);
        return;
      }
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      if (d.id) {
        s._hold = false;
        const now = s.job === "free" && d.id === "part" ? `${s.part}|${s.percent}` : s[d.id];
        if (now !== d.from) commit(s, api, d.id);
        return;
      }
      if (!d.moved || (p.y > g.yTags - 20 && p.y < g.yLines && p.x > g.x0 - 60)) coupon(s, api, d.coupon);
    },
    hover(p, s, api, view) {
      wake(s);
      const g = geo(view, s), b = buttons(s, g).find(k => inside(k, p)), id = b ? "" : gripUnder(s, g, p);
      s._hover = b?.id ?? id;
      document.querySelector("canvas").style.cursor = b ? (b.kind === "coupon" ? "grab" : "pointer") : id ? "grab" : "";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    if (!s._hold) s._told = story(s);
    const g = geo(view, s);
    ctx.drawImage(sprite(`yard-${g.w}x${g.h}`, g.w, g.h, x => drawYard(x, g.w, g.h, g.small, g.barY)), 0, 0, g.w, g.h);
    drawFlags(ctx, s, g);
    if (s.job === "skill") drawSkill(ctx, s, g);
    else if (s.job === "same") drawSame(ctx, s, g);
    else drawSingle(ctx, s, g);
    if (g.rows) for (const id of handles(s)) knob(ctx, s, g, gripAt(s, g, id), true, hint(s) === id);
    drawParty(ctx, s, g); // the petals fall behind the words
    drawBubble(ctx, s, g);
    drawLines(ctx, s, g);
    const all = buttons(s, g);
    if (g.lead) {
      ctx.fillStyle = "rgba(255,248,228,.85)"; rr(ctx, g.lead.x, g.lead.y + 4, g.lead.w, g.lead.h - 8, 10); ctx.fill();
      block(ctx, `Em đoán: ${choiceOf(s).text}`, g.lead.x + 8, g.lead.y, g.lead.w - 16, g.lead.h, { size: g.small ? 12.5 : 16, min: 9, weight: 700, align: "center" });
    }
    for (const b of all) if (b.kind === "chip" || b.kind === "pot") drawChip(ctx, s, g, b);
    for (const b of all) if (b.kind === "coupon") {
      const d = s._drag, mine = d?.coupon === b.coupon && d.moved;
      drawCoupon(ctx, g, mine ? { ...b, x: d.x + d.ox, y: d.y + d.oy } : b, ask(s).off[b.coupon], mine);
    }
    ctx.fillStyle = "rgba(70,38,12,.72)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
    txt(ctx, g.small ? "Số liệu và độ dãn của lụa là ví dụ. ≈: đã làm tròn đến hàng phần trăm." : "Số liệu, giá tiền và độ co dãn của lụa là ví dụ, không phải số đo thật. Dấu ≈ là số đã làm tròn, lấy hai chữ số sau dấu phẩy.", g.w / 2, g.h - g.foot / 2 + 0.5, { size: g.small ? 9 : 12, weight: 600, color: "#ffe9c4", align: "center", max: g.w - 8 });
  },
});
