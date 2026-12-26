import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  PAIRS, JOBS, YARNS, HUMAN_PAIRS, ANSWERS, PHOTOS, QUESTIONS,
  initialState, sanitize, startJob, setPairs, isDone, doneAll, modeOf, isPair, pairOf, unitsOf, halves, hooked, hooksLeft, homologous,
  duplicate, condense, pairUp, unpair, mayPlace, place, takeOff, hook, flip, canPull, pull, cinch, retry, rearrange, secondDivision, lineUpAgain, secondCell,
  benchCells, childCell, counts, fair, fuse, toPartner, toMeiosis, bagOf, allKinds, bagFull, newCodes, gameteStrands, collect, usefulOrient, nextPerson, kindsOf, superscript, spaced,
  four, genotype, isNew, cutAt, cutsOf, beyond, swapEnds, swapNote, alleles,
  photoOf, photoCell, pinned, togglePin, openPhoto, photoLeft, isSolved, answerPhoto,
  question, reply, tell, claim, nextStep, arrangeNext, hookNext, ledger, daughterNote, headline, singleSet,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#2b2338", CREAM = "#fff6e2", STITCH = "#f0a03c", THREAD = "#3f8f45", GOOD = "#1c7a4a", WARN = "#b04a0c", BAD = "#b3243c", KRAFT = "#e2c08d";
const JOB_NAME = ["Chia đều", "Giảm một nửa", "Một hàng hay từng cặp", "Đếm kiểu giao tử", "Trao đổi chéo", "Ảnh này là kì nào"];
const BADGE = ["#e0507a", "#f0913a", "#efc03f", "#5bb074", "#4aa3d8", "#a77bd6"];
const STRANDS = [["0", "1: từ mẹ"], ["1", "2: từ mẹ (chị em với 1)"], ["2", "3: từ bố"], ["3", "4: từ bố (chị em với 3)"]];
const OTHER = { base: "#e3a52f", dark: "#865a0c", light: "#fbe09a", dot: "#6b4505" }; // yarn of the other person
const WOOL = { // [from the mother: plain twisted yarn, from the father: cream stripes, the other person: dots]
  berry: [{ base: "#d8406d", dark: "#86193c", light: "#f79ab7" }, { base: "#2a7fbf", dark: "#114a77", light: "#8fc8ee", stripe: "#fbf3df" }, OTHER],
  plum: [{ base: "#8f4fb8", dark: "#502070", light: "#cfa5e8" }, { base: "#1f93a5", dark: "#0b5260", light: "#8edbe6", stripe: "#fbf3df" }, OTHER],
  coral: [{ base: "#ea6338", dark: "#93300f", light: "#ffb497" }, { base: "#4457ab", dark: "#212f6d", light: "#a5b2ec", stripe: "#fbf3df" }, OTHER],
};

const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => { const q = clamp(t, 0, 1); return q * q * (3 - 2 * q); };
const inBox = (p, b, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
const sum = (a, f = v => v) => a.reduce((t, v) => t + f(v), 0);

// ---------- text and small shapes ----------
const setFont = (ctx, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; };
function txt(ctx, text, x, y, { size = 13, weight = 600, color = INK, align = "left", max = 0, halo = "" } = {}) {
  setFont(ctx, size, weight);
  if (max) { const w = ctx.measureText(text).width; if (w > max) setFont(ctx, (size * max) / w, weight); }
  ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = size * 0.32; ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function wrap(ctx, text, max) {
  const out = [""];
  for (const word of text.split(/ (?!(?:NST|cặp|kiểu|chromatid)\b)/)) { // a number stays with its noun
    const t = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (ctx.measureText(t).width <= max || !out.at(-1)) out[out.length - 1] = t; else out.push(word);
  }
  return out;
}
/** Wrapped text in a box, shrunk until it fits. */
function block(ctx, text, x, y, max, height, { size, weight = 600, color = INK, align = "left", min = 8 }) {
  let rows;
  for (; ; size -= 0.5) {
    setFont(ctx, size, weight);
    rows = wrap(ctx, text, max);
    if ((rows.length * size * 1.27 <= height && rows.every(r => ctx.measureText(r).width <= max)) || size <= min) break;
  }
  const y0 = y - ((rows.length - 1) / 2) * size * 1.27;
  rows.forEach((row, i) => txt(ctx, row, x, y0 + i * size * 1.27, { size, weight, color, align }));
}
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.max(0, Math.min(r, w / 2, h / 2))); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); };
const slope = (ctx, x0, y0, x1, y1, ...c) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); c.forEach((v, i) => g.addColorStop(i / (c.length - 1), v)); return g; };
const shadow = (ctx, blur, dy = 0, a = 0.35) => { ctx.shadowColor = `rgba(20,16,40,${a})`; ctx.shadowBlur = blur; ctx.shadowOffsetY = dy; };
const flat = ctx => { ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; };
const seam = (ctx, color, width, dash = 6, gap = 4) => { ctx.setLineDash([dash, gap]); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); ctx.setLineDash([]); };

const cache = new Map();
/** A drawing kept in an offscreen canvas; the least recently used ones are dropped. */
function still(key, w, h, paint) {
  let c = cache.get(key);
  if (c) { cache.delete(key); cache.set(key, c); return c; }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w * dpr)); c.height = Math.max(1, Math.ceil(h * dpr));
  const q = c.getContext("2d");
  q.scale(dpr, dpr); paint(q);
  if (cache.size > 90) cache.delete(cache.keys().next().value);
  cache.set(key, c);
  return c;
}

// ---------- layout ----------
const POCKET = { line: [150, 78], kinds: [176, 92], cross: [168, 90], photo: [140, 84] };
function geo(view, s) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const foot = small ? 13 : 22, head = small ? 68 : 96;
  const ph = Math.min((POCKET[s.job] ?? [120, 64])[small ? 1 : 0], h * 0.3);
  const m = small ? 5 : 16;
  const pocket = { x: m, y: h - foot - ph, w: w - 2 * m, h: ph };
  const stage = { x: m, y: head, w: w - 2 * m, h: Math.max(80, pocket.y - head - (small ? 5 : 12)) };
  return { w, h, small, foot, head, m, pocket, stage, bare: s.job === "kinds" || s.job === "cross" || s.job === "photo" };
}

const SPOTS = { // places inside a cell of radius 1, by the number of chromosomes
  1: [[0, 0]], 2: [[-0.06, -0.4], [0.08, 0.4]], 3: [[-0.12, -0.58], [0.1, 0], [-0.06, 0.58]],
  4: [[-0.44, -0.4], [0.42, 0.42], [-0.4, 0.44], [0.44, -0.4]],
  5: [[-0.5, -0.5], [0.48, 0.46], [-0.48, 0.42], [0.5, -0.48], [0.02, -0.02]],
  6: [[-0.56, -0.38], [0.56, 0.4], [0.02, 0.52], [0.02, -0.5], [0.58, -0.36], [-0.56, 0.4]],
};
const ANGLE = [-0.3, 0.42, 0.34, -0.46, 0.62, -0.62, 0.2, -0.2, 0.5, -0.4, 0.3, -0.3];
const spotOf = (i, m) => {
  if (SPOTS[m]) return SPOTS[m][i];
  const rows = Math.ceil(m / 2); // many: two columns
  return [i < rows ? -0.42 : 0.42, ((i % rows) - (rows - 1) / 2) * (1.5 / rows)];
};

/** The cells on the bench as felt patches, before any animation. */
function blobsOf(s, g) {
  const { x, y, w, h } = g.stage;
  const cx = x + w / 2, cy = y + h / 2;
  const list = (n, r, yy, extra) => Array.from({ length: n }, (_, i) => ({ x: x + (w * (i + 0.5)) / n, y: yy, rx: r, ry: r, nuc: 1, ...extra }));
  if (s.job === "meiosis" && s.task === 1) {
    const r = Math.min(w * 0.215, h * 0.42);
    return s.fused ? [{ x: cx, y: cy, rx: r * 1.12, ry: r * 1.12, nuc: 1 }] : [-1, 1].map(k => ({ x: cx + k * (r + w * 0.035), y: cy, rx: r, ry: r, nuc: 1 }));
  }
  if (s.phase === 9) {
    const egg = s.sex === "ovary", low = s.task === 3;
    const r = Math.min(w * 0.112, h * (low ? 0.21 : 0.3));
    const yy = low ? y + r + h * 0.06 : cy - (g.small ? 4 : 14);
    if (s.fused) return [{ x: cx, y: cy - (g.small ? 6 : 10), rx: Math.min(w * 0.24, h * 0.4), ry: Math.min(w * 0.24, h * 0.4), nuc: 1 }];
    const four = list(4, r, yy);
    if (egg) { const big = Math.min(w * 0.17, h * (low ? 0.27 : 0.36)); four.forEach((b, i) => { b.rx = b.ry = i ? r * 0.72 : big; b.x = i ? x + w * (0.36 + 0.19 * i) - w * 0.02 : x + w * 0.2; if (low) b.y = y + big + h * 0.02; }); }
    return low ? [...four, { x: cx, y: y + h - r * (egg ? 1 : 1.35) - h * 0.03, rx: egg ? r * 0.8 : r * 1.3, ry: egg ? r * 0.8 : r * 1.3, nuc: 1, other: true }] : four;
  }
  if (s.phase >= 5) {
    const rx = w * 0.235, ry = Math.min(h * 0.45, rx * 1.05);
    return [-1, 1].map(k => ({ x: cx + k * w * 0.252, y: cy - (s.phase === 5 ? h * 0.03 : 0), rx, ry: ry * (s.phase === 5 ? 0.94 : 1), nuc: s.phase === 5 ? 1 : 0 }));
  }
  return [{ x: cx, y: cy, rx: Math.min(w * 0.485, h * 0.82), ry: h * 0.49, nuc: s.phase < 2 ? 1 : 0 }];
}
const spindled = s => (s.phase >= 2 && s.phase <= 4) || (s.phase >= 6 && s.phase <= 8);
const poleOf = (g, b, side) => ({ x: b.x, y: b.y + side * (b.ry - (g.small ? 13 : 26) * (b.ry < 100 && !g.small ? 0.8 : 1)) });

/** Chromosomes side by side along the equator: longest length L and the middle of each. */
function pack(sizes, cx, room, most, gap = 0.24) {
  const total = sum(sizes) + gap * Math.max(0, sizes.length - 1);
  const L = Math.min(most, room / Math.max(total, 1));
  let x = cx - (total * L) / 2;
  return { L, xs: sizes.map(z => { const at = x + (z * L) / 2; x += (z + gap) * L; return at; }) };
}
const thick = (g, L) => Math.max(g.small ? 7.5 : 11, L * 0.15);

/** One strand: (x, y) is its centromere, `ang` its long axis, `bow` how far the tips bend away, `v` how far they trail. */
function strandAt(st, cx, cy, ang, L, w, k, o = {}) {
  const P = PAIRS[st.pair], len = L * P.size, off = (P.cen / P.segs - 0.5) * len;
  const side = k == null ? 0 : k ? 1 : -1;
  const ny = side * w * (o.gap ?? 0.5);
  return { x: cx + Math.cos(ang) * off - Math.sin(ang) * ny, y: cy + Math.sin(ang) * off + Math.cos(ang) * ny, ang, len, w, bow: side * w * (o.bow ?? 0.8), v: o.v ?? 0, cond: o.cond ?? 1, a: o.a ?? 1 };
}

/**
 * Where everything on the bench belongs right now.
 * items: strands with their pose; units: what can be grabbed; poles: spools of thread per cell.
 */
function plan(s, g) {
  const blobs = blobsOf(s, g);
  const items = [], units = [], poles = [];
  const add = (key, st, blob, pose, wool) => items.push({ key, st, blob, pose, wool });
  const cellList = benchCells(s);
  const scatter = (cell, b, bi, o = {}) => {
    const m = cell.chromosomes.length, r = Math.min(b.rx, b.ry);
    const L = o.L ?? r * (m <= 2 ? 0.92 : m <= 4 ? 0.78 : m <= 6 ? 0.57 : m <= 8 ? 0.66 : 0.6), w = m > 8 ? Math.min(thick(g, L), r * 0.09) : thick(g, L) * (o.thin ?? 1);
    cell.chromosomes.forEach((c, i) => {
      const [px, py] = spotOf(i, m);
      const x = b.x + px * r * (o.wide ?? 0.84), y = b.y + py * r * (o.wide ?? 0.84);
      const two = c.strands.length === 2;
      c.strands.forEach((st, k) => add(o.key ? o.key(i, st) : st.id, st, bi, strandAt(st, x, y, m > 6 ? 0 : ANGLE[(c.c % 100) % 12] * (m < 4 ? 0.4 : 1), L, w, two ? k : null, { cond: o.cond ?? 1 }), o.wool?.(i)));
    });
  };

  if (s.job === "meiosis" && s.task === 1) {
    if (s.fused) scatter(cellList[0], blobs[0], 0, { key: (i, st) => st.id + (i < 2 * s.n ? 0 : 100), wool: i => (i < 2 * s.n ? 1 : 0) });
    else cellList.forEach((cell, bi) => scatter(cell, blobs[bi], bi, { key: (i, st) => st.id + 100 * bi, wool: () => 1 - bi }));
    return { blobs, items, units, poles };
  }
  if (s.phase === 9 && s.task === 3) {
    const partner = childCell(s).chromosomes.filter(c => c.partner);
    if (s.fused) scatter(childCell(s), blobs[0], 0, { key: (i, st) => st.id + (i < s.n ? 0 : 100), wool: i => (i < s.n ? null : 2) });
    else { cellList.forEach((cell, bi) => scatter(cell, blobs[bi], bi)); scatter({ chromosomes: partner }, blobs[4], 4, { key: (i, st) => st.id + 100, wool: () => 2 }); }
    return { blobs, items, units, poles };
  }
  if (spindled(s)) blobs.forEach(b => poles.push([poleOf(g, b, -1), poleOf(g, b, 1)]));
  if (s.phase < 2) { scatter(cellList[0], blobs[0], 0, { cond: 0, wide: s.n === 2 ? 0.7 : 0.78, L: Math.min(blobs[0].rx, blobs[0].ry) * (s.n === 2 ? 0.62 : 0.46) }); return { blobs, items, units, poles }; }
  if (s.phase === 5 || s.phase === 6 || s.phase === 9) { cellList.forEach((cell, bi) => scatter(cell, blobs[bi], bi, { wide: s.phase === 6 ? 0.9 : 0.8 })); return { blobs, items, units, poles }; }

  // a cell with its spindle: units on the equator, on their way to the poles, or still scattered
  const drag = s._drag;
  cellList.forEach((cell, bi) => {
    const b = blobs[bi];
    const first = s.phase <= 4;
    const all = first ? unitsOf(s) : [...new Set(cell.chromosomes.map(c => c.c))];
    const row = first ? s.row : all;
    const sizeOf = u => PAIRS[first ? pairOf(u) : u >> 1].size;
    const gap = first && all.every(isPair) ? 0.42 : 0.24;
    const whole = pack(all.map(sizeOf), b.x, b.rx * 1.74, b.ry * (first && s.joined ? 0.66 : 0.72), gap);
    const { L } = whole, w = thick(g, L);
    const xs = pack(row.map(sizeOf), b.x, b.rx * 1.74, L, gap).xs;
    const by = c => cell.chromosomes.filter(q => q.c === c);
    const apart = s.phase === 4 || s.phase === 8 ? 1 : 0;
    const q = apart ? 1 : canPull(s) || s.job === "kinds" ? s._pull ?? 0 : 0;
    all.forEach((u, ui) => {
      const pair = first && isPair(u);
      const onRow = row.indexOf(u);
      let x = xs[onRow], y = b.y, ang = 0;
      if (onRow < 0) {
        const c = pair ? [0, 3, 5][pairOf(u)] : u;
        const [px, py] = spotOf(c, 2 * s.n);
        x = b.x + px * b.rx * 0.92; y = b.y + py * b.ry * (pair ? 1.02 : 1.05); ang = ANGLE[c];
      }
      const held = drag?.kind === "unit" && drag.code === u && drag.moved;
      if (held) { x = drag.x + drag.ox; y = drag.y + drag.oy; ang *= 0.4; }
      units.push({ code: u, blob: bi, x, y, ang, L: L * sizeOf(u), h: w * (pair ? 4.6 : 2.2), w, held, placed: onRow >= 0 });
      const groups = pair ? halves(s, u).map((_, j) => by(2 * pairOf(u) + (((s.orient >> pairOf(u)) & 1) ^ j))[0]) : null;
      const list = pair ? groups.map((c, j) => ({ sts: c.strands, j })) : [{ sts: by(u).flatMap(c => c.strands), j: null }];
      const onPole = [];
      for (const { sts, j } of list) sts.forEach((st, k) => {
        const off = j == null ? 0 : (j ? 1 : -1) * w * 1.16;
        const rest = strandAt(st, x - Math.sin(ang) * off, y + Math.cos(ang) * off, ang, L, w, k, j == null ? {} : { bow: (j === k) ? 0.75 : 0.2 });
        if (!q) return add(st.id, st, bi, { ...rest, held }, null);
        const pole = first ? s.hooks[st.id] || (k ? 1 : -1) : k ? 1 : -1;
        const double = pair;
        const rank = onPole.filter(o => o.pole === pole && o.unit !== (double ? j : st.id)).length ? 1 : 0;
        onPole.push({ pole, unit: double ? j : st.id });
        const px = b.x + (x - b.x) * 0.84 + (rank ? w * 0.6 : 0);
        const py = b.y + pole * (b.ry * 0.5 - rank * w * (double ? 3.4 : 2.3));
        const far = strandAt(st, px, py, 0, L * 0.96, w, double ? k : null, { v: -pole * 0.62, bow: 0.35 });
        const t = ease(q);
        add(st.id, st, bi, { x: mix(rest.x, far.x, t), y: mix(rest.y, far.y, t), ang: rest.ang * (1 - t), len: mix(rest.len, far.len, t), w, bow: mix(rest.bow, far.bow, t), v: far.v * t, cond: 1, a: 1 }, null);
      });
    });
  });
  return { blobs, items, units, poles };
}

/** Everything drifts to its place; what the finger holds follows at once. */
function animate(s, g, target) {
  const now = s._clock ?? 0, dt = clamp(now - (s._drawnAt ?? now), 0, 0.1);
  s._drawnAt = now;
  const fresh = !s._poses || s._scene !== `${s.job}${s.n}${g.w}x${g.h}`;
  if (fresh) { s._poses = {}; s._blobs = null; s._scene = `${s.job}${s.n}${g.w}x${g.h}`; }
  const k = 1 - Math.exp(-(s._slow ? 5 : 9) * dt), fast = 1 - Math.exp(-40 * dt);
  const old = s._blobs;
  s._blobs = target.blobs.map((b, i) => {
    let from = old?.length === target.blobs.length ? old[i] : null;
    if (!from && old) { // a cell that has just divided starts as one half of its mother; a child starts where the cells met
      const m = old[target.blobs.length > old.length ? Math.floor(i / 2) : target.blobs.length - 1] ?? old[0];
      from = target.blobs.length > old.length && !b.other ? { ...m, y: m.y + (i % 2 ? 1 : -1) * m.ry * 0.52, rx: m.rx * 0.8, ry: m.ry * 0.5 } : { ...b };
    }
    if (!from) return { ...b };
    const moved = s._drag?.kind === "cell" && s._drag.moved && s._drag.blob === i ? { ...b, x: s._drag.x + s._drag.ox, y: s._drag.y + s._drag.oy } : b;
    const z = moved === b ? k : fast;
    return { ...b, x: mix(from.x, moved.x, z), y: mix(from.y, moved.y, z), rx: mix(from.rx, b.rx, k), ry: mix(from.ry, b.ry, k), nuc: mix(from.nuc, b.nuc, k) };
  });
  const next = {};
  for (const it of target.items) {
    const b = s._blobs[it.blob], t = target.blobs[it.blob];
    const goal = { ...it.pose };
    if (s._drag?.kind === "cell" && s._drag.blob === it.blob) { goal.x += b.x - t.x; goal.y += b.y - t.y; }
    const p = s._poses[it.key];
    if (!p) { next[it.key] = goal; const twin = s._poses[it.key ^ 1]; if (twin && it.key < 100) next[it.key] = { ...goal, x: twin.x, y: twin.y, ang: twin.ang, bow: 0, cond: twin.cond }; continue; }
    const z = it.pose.held || s._drag?.kind === "cell" || s._drag?.kind === "pull" ? fast : k;
    const r = {};
    for (const f of ["x", "y", "ang", "len", "w", "bow", "v", "cond", "a"]) r[f] = mix(p[f], goal[f], z);
    next[it.key] = r;
  }
  s._poses = next;
}
const moving = (s, target) => target.items.some(it => { const p = s._poses?.[it.key]; return p && Math.hypot(p.x - it.pose.x, p.y - it.pose.y) > 3; });

// ---------- buttons of the scene; each also exists in the panel ----------
const STEP_TEXT = {
  duplicate: "Nhân đôi NST (pha S)", condense: "Vào kì đầu", arrange: "Xếp giúp một bước", hook: "Móc giúp một sợi", pull: "Kéo về hai cực", cinch: "Thắt tế bào",
  retry: "Quay lại móc sợi", "second-cell": "Tế bào tiếp theo", "to-meiosis": "Đi làm giao tử", fuse: "Cho gặp nhau", "second-division": "Vào giảm phân II", "line-up": "Xếp hàng, móc sợi",
  "to-partner": "Gặp giao tử kia", rearrange: "Thử cách kia", collect: "Tách, lấy giao tử", "next-photo": "Ảnh tiếp theo",
};
const moreKinds = s => !bagFull(s) || (s.crossOn && allKinds(s).some(k => !bagOf(s).includes(k)));
const stepText = (s, id) => (id === "next-person" ? (s.task === 1 ? "Sang người có 3 cặp" : "Sang người thật: 23 cặp") : STEP_TEXT[id]);
const nextJob = s => { const i = JOBS.indexOf(s.job); for (let k = 1; k <= JOBS.length; k++) { const j = JOBS[(i + k) % JOBS.length]; if (!isDone(s, j)) return j; } return JOBS[(i + 1) % JOBS.length]; };
const over = s => isDone(s, s.job) && !question(s) && nextStep(s) === "" && (s.job !== "cross" || s.tried === 3) && (s.job !== "line" || s.phase === 5);

function buttons(s, g) {
  const { pocket: p, small, stage } = g;
  const out = [];
  const r = small ? 10.5 : 18, step = r * 2 + (small ? 4 : 7);
  JOBS.forEach((job, i) => out.push({ id: `job-${job}`, kind: "badge", job, n: i + 1, x: g.w - g.m - r - 2 - (JOBS.length - 1 - i) * step, y: small ? 14 : 30, r }));
  if (hasLedger(s)) out.push({ id: "level", kind: "tag", ...(small ? { x: g.m, y: 2, w: g.w - g.m * 2 - JOBS.length * 25 - 8, h: 24 } : { x: g.m, y: stage.y, w: s._tagW ?? 150, h: 52 }) });
  const pill = (id, text, x, y, w, h, more = {}) => out.push({ id, kind: "pill", text, x, y, w, h, ...more });
  const ph = small ? 28 : 44;
  const rowOf = (list, y, room, x0, most, h = ph) => {
    const gap = small ? 6 : 14, w = Math.min(most, (room - gap * (list.length - 1)) / list.length);
    const x = x0 + (room - (w * list.length + gap * (list.length - 1))) / 2;
    list.forEach((b, i) => pill(b.id, b.text, x + i * (w + gap), y, w, h, b));
  };
  const q = question(s);
  if (s.job === "photo") {
    const cols = 3, gap = small ? 5 : 9, pw = (p.w - (small ? 16 : 60) - gap * 2) / cols, hh = small ? 25 : 39;
    const y0 = p.y + (small ? 20 : 36);
    if (!isSolved(s)) ANSWERS.forEach((a, i) => pill(`answer-${a.value}`, small ? a.short : a.text, p.x + (small ? 8 : 30) + (i % cols) * (pw + gap), y0 + Math.floor(i / cols) * (hh + gap), pw, hh, { answer: a.value, off: s.answer === a.value }));
    else rowOf([{ id: "next", text: photoLeft(s) >= 0 ? "Ảnh tiếp theo" : `Sang việc ${JOBS.indexOf(nextJob(s)) + 1}`, primary: true }], p.y + p.h / 2 - (small ? 4 : 8), p.w, p.x, small ? 150 : 240);
    return out;
  }
  if (s.job === "kinds" && s.task < 3 && !q) {
    const w = small ? 74 : 150, h = small ? 28 : 42, y = stage.y + stage.h - h - (small ? 0 : 4);
    if (moreKinds(s)) pill("collect", small ? "Tách" : "Tách, lấy giao tử", stage.x + stage.w - w, y, w, h, { primary: true });
    pill("shuffle", small ? "Ngẫu nhiên" : "Xếp ngẫu nhiên", stage.x, y, w, h);
    if (bagFull(s)) {
      const yy = stage.y + (small ? 0 : 4);
      pill("next-person", small ? (s.task === 1 ? "Sang 3 cặp" : "Sang 23 cặp") : stepText(s, "next-person"), stage.x + stage.w - (small ? 84 : 210), yy, small ? 84 : 210, h, { primary: true });
      pill("cross-on", s.crossOn ? (small ? "Bỏ đổi chéo" : "Bỏ trao đổi chéo") : small ? "+ Đổi chéo" : "Thêm trao đổi chéo", stage.x, yy, small ? 84 : 190, h);
    }
    return out;
  }
  if (q) {
    const opts = QUESTIONS[q].options(s).map(([value, text]) => ({ id: `ask-${value}`, text, ask: q, value }));
    const low = s.job === "kinds" || s.job === "cross" || s.job === "line" ? p.y + p.h * 0.5 : p.y + p.h - ph - (small ? 6 : 14);
    rowOf(opts, low, p.w - (small ? 12 : 60), p.x + (small ? 6 : 30), small ? 150 : 230);
    return out;
  }
  if (s.job === "cross") {
    const w = small ? 74 : 130, h = small ? 24 : 38;
    if (s.swaps.length) pill("undo", small ? "Tháo ra" : "Tháo ra làm lại", stage.x + stage.w - w, stage.y + (small ? 0 : 4), w, h);
    if (s.tried === 3) pill("next", `Sang việc ${JOBS.indexOf(nextJob(s)) + 1}`, stage.x + stage.w - w * 2.1, stage.y + (small ? 0 : 4), w, h, { primary: true });
    return out;
  }
  const next = nextStep(s);
  const helper = next === "arrange" || next === "hook";
  const w = small ? (s.level === "detail" || s.job === "line" ? 118 : 170) : s.level === "detail" || s.job === "line" ? 210 : 260;
  const x = s.level === "detail" || s.job === "line" ? p.x + p.w - w - (small ? 7 : 22) : p.x + (p.w - w) / 2;
  const y = s.job === "line" ? p.y + (p.h - ph) / 2 : p.y + p.h - ph - (small ? 7 : 16);
  if (over(s) && s.job === "kinds") pill("next", `Sang việc ${JOBS.indexOf(nextJob(s)) + 1}`, p.x + p.w - (small ? 80 : 184), p.y + (small ? 5 : 16), small ? 74 : 160, small ? 23 : 44, { primary: true });
  else if (over(s)) pill("next", doneAll(s) ? "Chơi lại việc 1" : `Sang việc ${JOBS.indexOf(nextJob(s)) + 1}`, x, y, w, ph, { primary: true });
  else if (next) pill(next, stepText(s, next), x, y, w, ph, { primary: !helper });
  return out;
}
const isChild = s => s.job === "meiosis" && s.phase === 9 && s.fused; // the bench shows the fertilised cell, not the gametes
const hasLedger = s => (s.job === "mitosis" || s.job === "meiosis") && !(s.job === "meiosis" && s.task === 1);
const hitButton = (b, p, pad = 0) => (b.kind === "badge" ? Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 3 : inBox(p, b, pad));

// ---------- what the learner does ----------
const GUESS_FIRST = "Đoán trước đã nhé: chọn một ô ở túi bên dưới, rồi em tự tay làm để kiểm tra.";
const note = (s, text, tone = "warn", t = 6) => { s._note = { text, tone, t }; };
function wake(s) {
  if (s._clock != null) return;
  s._clock = 0; s._party = null; s._note = null; s._pull = 0; s._cinch = 0;
}
/** After every deed: report guesses that came true and a finished job, once each. */
function after(s, api) {
  const right = tell(s);
  for (const k of right) api.emit("prediction-correct", { question: k }, "goal");
  if (claim(s)) { s._party = { t: 0 }; api.emit("mission-done", { mission: JOBS.indexOf(s.job) + 1 }, "goal"); }
  api.sync();
}
const entered = (s, api) => { api.emit("phase-entered", { division: modeOf(s) === "mitosis" ? 0 : 1, phase: s.phase }, "action"); };

function goJob(s, api, job, fromPanel) {
  wake(s);
  startJob(s, job);
  Object.assign(s, { _note: null, _party: null, _drag: null, _pull: 0, _cinch: 0, _cinching: false, _fly: null, _swap: null });
  if (!fromPanel) api.emit("param", { key: "job", value: s.job }, "param");
  api.sync();
}
function answerQ(s, api, id, value, fromPanel) {
  wake(s);
  if (!reply(s, id, value)) return;
  s._note = null;
  if (!fromPanel) api.emit("param", { key: id, value }, "param");
  after(s, api);
}

function divided(s, api) {
  const cellsNow = benchCells(s).map(c => counts(c).chromosomes);
  const ok = fair(s);
  if (!ok) s._shake = 1;
  api.emit("cell-divided", { division: modeOf(s) === "mitosis" ? 0 : s.phase === 9 ? 2 : 1, cells: cellsNow.length, first: cellsNow[0], last: cellsNow.at(-1), fair: ok ? 1 : 0 }, "result");
}
/** Every deed on the bench goes through here, from the scene and from the panel alike. */
function act(s, api, id) {
  wake(s);
  if (s._cinching) return;
  s._note = null;
  const phase = s.phase;
  if (id === "duplicate" && duplicate(s)) { s._pop = 1; }
  else if (id === "condense") condense(s);
  else if (id === "arrange") {
    const did = arrangeNext(s);
    if (did === "paired") api.emit("homologues-paired", { pairs: unitsOf(s).filter(isPair).length }, "action");
    if (did === "placed") api.emit("chromosome-placed", { onEquator: s.row.length }, "action");
  } else if (id === "hook") {
    const pole = hookNext(s);
    if (pole) api.emit("fibre-hooked", { pole, hooked: 1, left: hooksLeft(s) }, "action");
  } else if (id === "pull") { if (pull(s)) s._pull = 0; }
  else if (id === "cinch") { s._cinching = true; return; }
  else if (id === "retry") retry(s);
  else if (id === "second-cell") { const u = Math.floor(Math.random() * 2 * s.n); secondCell(s, u, Math.random() < 0.5 ? -1 : 1); }
  else if (id === "to-meiosis") toMeiosis(s);
  else if (id === "second-division") secondDivision(s);
  else if (id === "line-up") lineUpAgain(s);
  else if (id === "to-partner") toPartner(s);
  else if (id === "rearrange") rearrange(s);
  else if (id === "fuse") return meet(s, api, 0);
  else if (id === "collect") return harvest(s, api);
  else if (id === "next-person") { nextPerson(s); s._fly = null; }
  else if (id === "next-photo" || (id === "next" && s.job === "photo" && photoLeft(s) >= 0)) { openPhoto(s, photoLeft(s)); api.emit("param", { key: "photo", value: s.photo }, "param"); }
  else if (id === "next") return goJob(s, api, nextJob(s));
  if (s.phase !== phase && s.phase > 0) entered(s, api);
  after(s, api);
}
function finishCinch(s, api) {
  s._cinching = false;
  s._cinch = 0;
  if (!cinch(s)) return api.sync();
  entered(s, api);
  divided(s, api);
  after(s, api);
}
function meet(s, api, which) {
  if (!fuse(s, which)) { note(s, "Thể cực rất nhỏ, không đủ chất dinh dưỡng nên không được thụ tinh. Chọn trứng nhé."); return api.sync(); }
  const child = s.task === 1 ? benchCells(s)[0] : childCell(s);
  s._note = null;
  s._flash = 1;
  api.emit("gametes-met", { gameteSets: s.task === 1 ? 2 : 1, chromosomes: counts(child).chromosomes }, "result");
  after(s, api);
}
function harvest(s, api) {
  if (s.job !== "kinds" || s.task > 2 || s._fly) return;
  const codes = newCodes(s);
  const fresh = collect(s);
  s._fly = { t: 0, codes, fresh };
  s._note = fresh.length ? null : { text: `Cách xếp này cho lại ${codes.length} kiểu em đã có. Lật thử một cặp rồi hãy tách.`, tone: "warn", t: 6 };
  api.emit("gametes-collected", { pairs: s.n, fresh: fresh.length, have: bagOf(s).length }, "result");
  after(s, api);
}
function turnPair(s, api, p) {
  wake(s);
  if (!flip(s, p)) return;
  s._note = null;
  api.emit("pair-flipped", { pair: p + 1 }, "action");
  api.sync();
}
function trySwap(s, api, i, j, at) {
  wake(s);
  const r = swapEnds(s, i, j, at);
  if (!r) return;
  s._swap = { i, j, at, t: 0 };
  note(s, swapNote(r), r.now > r.had ? "good" : "warn", 9);
  api.emit("ends-swapped", { first: i + 1, second: j + 1, cut: at, sisters: r.sisters ? 1 : 0, newGametes: r.now }, "result");
  after(s, api);
}
function judgePhoto(s, api, value) {
  wake(s);
  const pins = pinned(s).length;
  const right = answerPhoto(s, value);
  if (right == null) return;
  if (right) s._flash = 1;
  api.emit("photo-answered", { photo: s.photo + 1, correct: right ? 1 : 0, pinned: pins, chromosomes: counts(photoCell(s)).chromosomes }, "result");
  after(s, api);
}

function press(s, api, b) {
  if (b.job) return goJob(s, api, b.job);
  if (b.ask) return answerQ(s, api, b.ask, b.value);
  if (b.answer) return judgePhoto(s, api, b.answer);
  if (b.id === "shuffle") { const o = Math.floor(Math.random() * 2 ** s.n); for (let p = 0; p < s.n; p++) if (((s.orient ^ o) >> p) & 1) flip(s, p); s._note = null; api.emit("pair-flipped", { pair: 0 }, "action"); return api.sync(); }
  if (b.id === "cross-on") { s.crossOn = !s.crossOn; api.emit("param", { key: "crossOn", value: s.crossOn }, "param"); if (s.crossOn) note(s, "Ở kì đầu I, cặp 1 đã đổi cho nhau một đoạn. Tách thử xem có thêm kiểu nào mới.", "good"); return api.sync(); }
  if (b.id === "level") { s.level = s.level === "detail" ? "overview" : "detail"; api.emit("param", { key: "level", value: s.level }, "param"); return api.sync(); }
  if (b.id === "undo") { s.swaps = []; s._note = null; api.emit("swaps-undone", {}, "action"); return api.sync(); }
  act(s, api, b.id);
}

// ---------- wool, buttons and felt ----------
function strandPoints(st, p, from = 0, to = 1) {
  const P = PAIRS[st.pair], cen = P.cen / P.segs, long = Math.max(cen, 1 - cen), loose = 1 - p.cond;
  const n = P.segs * (loose > 0.05 ? 10 : 4), pts = [];
  for (let i = Math.round(from * n); i <= Math.round(to * n); i++) {
    const q = i / n, u = q - cen, a = Math.abs(u), k = Math.min(1, a * 6);
    const wave = loose ? loose * p.len * 0.15 * k * Math.sin(u * 19 + (st.id >> 1) * 3.4) : 0;
    const drift = loose ? loose * p.len * 0.07 * k * Math.sin(u * 6 + (st.id >> 1) * 4.6) : 0;
    pts.push([u * p.len * Math.cos(p.v) * (1 + loose * 0.15) + drift, p.bow * (a / long) ** 1.4 + a * p.len * Math.sin(p.v) * 1 + wave, Math.min(P.segs - 1, Math.floor(q * P.segs))]);
  }
  return pts;
}
const trace = (ctx, pts, i0 = 0, i1 = pts.length - 1) => { ctx.beginPath(); ctx.moveTo(pts[i0][0], pts[i0][1]); for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(pts[i][0], pts[i][1]); };
/** A chromatid of wool: plain twist for the mother's, cream stripes for the father's, dots for the other person's. */
function drawStrand(ctx, st, p, pal, { wool = null, from = 0, to = 1, dx = 0, dy = 0, lift = 0, glow = "" } = {}) {
  const pts = strandPoints(st, p, from, to);
  if (pts.length < 2) return;
  const w = p.w * mix(0.62, 1, p.cond);
  const kindAt = i => wool ?? st.parts[pts[i][2]];
  ctx.save();
  ctx.translate(p.x + dx, p.y + dy); ctx.rotate(p.ang); ctx.globalAlpha *= p.a;
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  trace(ctx, pts);
  if (glow) { ctx.strokeStyle = glow; ctx.lineWidth = w + 9; ctx.stroke(); }
  shadow(ctx, 3 + lift * 9, 1.5 + lift * 6, 0.38); ctx.strokeStyle = pal[kindAt(0)].dark; ctx.lineWidth = w + Math.max(1.6, w * 0.14); ctx.stroke(); flat(ctx);
  // runs of one origin
  const runs = []; let start = 0;
  for (let i = 1; i < pts.length; i++) if (kindAt(Math.min(i, pts.length - 1)) !== kindAt(start) || i === pts.length - 1) { runs.push([start, i, kindAt(start)]); start = i; }
  runs.forEach(([a, b, kind], r) => {
    const c = pal[kind];
    ctx.lineCap = "butt"; ctx.strokeStyle = c.base; ctx.lineWidth = w; trace(ctx, pts, a, b); ctx.stroke();
    ctx.fillStyle = c.base;
    if (r === 0) { oval(ctx, ...pts[a].slice(0, 2), w / 2); ctx.fill(); }
    if (r === runs.length - 1) { oval(ctx, ...pts[b].slice(0, 2), w / 2); ctx.fill(); }
    // the twist of the yarn, along the arc
    const gap = kind === 1 ? w * 1.05 : kind === 2 ? w * 0.95 : w * 0.52;
    ctx.beginPath();
    let run = gap * 0.45;
    for (let i = a; i < b; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], d = Math.hypot(x1 - x0, y1 - y0);
      const th = Math.atan2(y1 - y0, x1 - x0);
      while (run < d) {
        const x = x0 + ((x1 - x0) * run) / d, y = y0 + ((y1 - y0) * run) / d, s = th + 1.02, e = w * 0.47;
        if (kind === 2) { ctx.moveTo(x + w * 0.17, y); ctx.arc(x, y, w * 0.17, 0, TAU); }
        else { ctx.moveTo(x - Math.cos(s) * e, y - Math.sin(s) * e); ctx.lineTo(x + Math.cos(s) * e, y + Math.sin(s) * e); }
        run += gap;
      }
      run -= d;
    }
    if (kind === 1) { ctx.strokeStyle = c.stripe; ctx.lineWidth = w * 0.36; ctx.stroke(); }
    else if (kind === 2) { ctx.fillStyle = c.dot; ctx.fill(); }
    else { ctx.strokeStyle = c.dark; ctx.globalAlpha *= 0.42; ctx.lineWidth = Math.max(0.8, w * 0.11); ctx.stroke(); ctx.globalAlpha = p.a; }
  });
  ctx.lineCap = "round"; ctx.strokeStyle = "rgba(255,255,255,.42)"; ctx.lineWidth = w * 0.15;
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y - w * 0.27) : ctx.moveTo(x, y - w * 0.27))); ctx.stroke();
  ctx.restore();
}
/** The centromere: one sewing button per chromosome. */
function drawKnot(ctx, x, y, r, n, scale = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  shadow(ctx, 3, 1.5, 0.5); ctx.fillStyle = "#fff3d2"; oval(ctx, 0, 0, r); ctx.fill(); flat(ctx);
  ctx.strokeStyle = "#8a5a22"; ctx.lineWidth = Math.max(1, r * 0.14); ctx.stroke();
  ctx.strokeStyle = "rgba(170,118,54,.55)"; ctx.lineWidth = Math.max(0.6, r * 0.08); oval(ctx, 0, 0, r * 0.76); ctx.stroke();
  if (r >= 7.2) txt(ctx, String(n), 0, r * 0.06, { size: r * 1.15, weight: 800, color: "#5a3710", align: "center" });
  else { ctx.fillStyle = "#6a4315"; for (const k of [-1, 1]) { oval(ctx, k * r * 0.3, 0, r * 0.16); ctx.fill(); } }
  ctx.restore();
}
function spool(ctx, x, y, k, turn = 0, glow = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  if (glow) { ctx.fillStyle = `rgba(255,226,120,${0.35 + 0.25 * Math.sin(turn * 5)})`; oval(ctx, 0, 0, 34); ctx.fill(); }
  shadow(ctx, 5, 3, 0.4);
  ctx.fillStyle = slope(ctx, -18, 0, 18, 0, "#c98d4a", "#f0c283", "#a86d30"); rr(ctx, -18, -20, 36, 8, 3.5); ctx.fill(); rr(ctx, -18, 12, 36, 8, 3.5); ctx.fill();
  flat(ctx);
  ctx.fillStyle = slope(ctx, -14, 0, 14, 0, "#2c6b33", "#6cc06a", "#2a6a32"); rr(ctx, -14, -13, 28, 26, 5); ctx.fill();
  ctx.strokeStyle = "rgba(18,62,26,.5)"; ctx.lineWidth = 1; ctx.beginPath(); for (let i = -10; i <= 10; i += 3.3) { ctx.moveTo(-13.5, i - 1); ctx.lineTo(13.5, i + 1.4); } ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.35)"; rr(ctx, -15, -18.5, 30, 2, 1); ctx.fill();
  ctx.restore();
}
/** Outline of a felt patch; `pinch` tightens the waist. */
function patch(ctx, b, pinch = 0, grow = 0) {
  const n = 72;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU, yy = Math.sin(a), w = 1 - pinch * 0.97 * Math.exp(-((yy / 0.3) ** 2));
    const x = b.x + (b.rx + grow) * Math.cos(a) * w, y = b.y + (b.ry + grow) * yy;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}
const fuzz = () => still("fuzz", 128, 128, q => { for (let i = 0; i < 900; i++) { const x = rnd(i, 1) * 128, y = rnd(i, 2) * 128, a = rnd(i, 3) * TAU, l = 2 + rnd(i, 4) * 5; q.strokeStyle = rnd(i, 5) > 0.5 ? "rgba(255,255,255,.5)" : "rgba(150,96,40,.13)"; q.lineWidth = 0.7; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.8) * l * 1.6, y + Math.sin(a + 0.8) * l * 1.6); q.stroke(); } });
function felt(ctx, b, g, { pinch = 0, tint = ["#fffaf0", "#fbe7c3", "#f3d29d"], edge = "#dd7a3c", nucleus = "#d6c9ee" } = {}) {
  ctx.save();
  patch(ctx, b, pinch); shadow(ctx, g.small ? 8 : 18, g.small ? 3 : 8, 0.45);
  const f = ctx.createRadialGradient(b.x - b.rx * 0.2, b.y - b.ry * 0.3, 0, b.x, b.y, Math.max(b.rx, b.ry, 1));
  tint.forEach((c, i) => f.addColorStop(i / 2, c));
  ctx.fillStyle = f; ctx.fill(); flat(ctx);
  ctx.save(); ctx.clip();
  const dpr = Math.min(window.devicePixelRatio || 1, 2), pt = ctx.createPattern(fuzz(), "repeat"); pt.setTransform(new DOMMatrix().scale(1 / dpr)); ctx.fillStyle = pt; ctx.fillRect(b.x - b.rx, b.y - b.ry, b.rx * 2, b.ry * 2);
  ctx.restore();
  // blanket stitch round the edge, evenly along the arc
  const len = g.small ? 5 : 9, every = g.small ? 11 : 19;
  ctx.strokeStyle = edge; ctx.lineCap = "round"; ctx.lineWidth = g.small ? 1.4 : 2.2;
  ctx.beginPath();
  let px = b.x + b.rx * (1 - pinch * 0.97), py = b.y, run = 0;
  for (let i = 1; i <= 180; i++) {
    const a = (i / 180) * TAU, yy = Math.sin(a), w = 1 - pinch * 0.97 * Math.exp(-((yy / 0.3) ** 2));
    const x = b.x + b.rx * Math.cos(a) * w, y = b.y + b.ry * yy, d = Math.hypot(x - px, y - py) || 1;
    if ((run += d) > every) { run -= every; ctx.moveTo(x, y); ctx.lineTo(x - ((y - py) / d) * len, y + ((x - px) / d) * len); }
    px = x; py = y;
  }
  ctx.stroke(); patch(ctx, b, pinch); ctx.lineWidth = g.small ? 1.6 : 2.6; ctx.stroke();
  if (b.nuc > 0.02) {
    const r = Math.min(b.rx, b.ry) * 0.86;
    ctx.globalAlpha = Math.min(1, b.nuc) * 0.9;
    ctx.fillStyle = nucleus; oval(ctx, b.x, b.y, r); ctx.fill();
    ctx.fillStyle = pt; ctx.globalAlpha *= 0.6; ctx.fill(); ctx.globalAlpha = Math.min(1, b.nuc);
    oval(ctx, b.x, b.y, r - (g.small ? 3 : 6)); seam(ctx, "#8a6fc0", g.small ? 1.3 : 2, g.small ? 5 : 9, g.small ? 3.5 : 6);
  }
  ctx.restore();
}

/** The table: denim with a double seam, and sewing things in the corners. */
function paintTable(q, g) {
  const { w, h, small, stage } = g;
  q.fillStyle = slope(q, 0, 0, w * 0.4, h, "#4a6c9f", "#33507f", "#243c66"); q.fillRect(0, 0, w, h);
  q.lineWidth = 1;
  for (let x = -h; x < w; x += 3) { q.strokeStyle = `rgba(255,255,255,${0.035 + 0.05 * rnd(x, 1)})`; q.beginPath(); q.moveTo(x, h); q.lineTo(x + h * 0.6, 0); q.stroke(); }
  for (let i = 0; i < (w * h) / 900; i++) { q.fillStyle = rnd(i, 1) > 0.5 ? "rgba(255,255,255,.07)" : "rgba(10,20,50,.12)"; q.fillRect(rnd(i, 2) * w, rnd(i, 3) * h, 1 + rnd(i, 4) * 5, 1); }
  const y = g.head - (small ? 3 : 7);
  for (const d of [0, small ? 2.5 : 5]) { q.beginPath(); q.moveTo(0, y + d); q.lineTo(w, y + d); seam(q, "rgba(240,160,60,.75)", small ? 1 : 1.7, small ? 5 : 9, small ? 3 : 5); }
  if (small || stage.h < 300 || g.bare) return;
  const base = stage.y + stage.h;
  // pincushion
  q.save(); q.translate(62, base - 34); shadow(q, 10, 6);
  q.fillStyle = "#d9433f"; for (const [x, r] of [[-22, 24], [22, 24], [0, 28]]) { oval(q, x, 4, r, 25); q.fill(); } flat(q);
  q.strokeStyle = "rgba(120,16,24,.45)"; q.lineWidth = 1.6; for (const x of [-13, 13]) { q.beginPath(); q.moveTo(x * 0.3, -20); q.quadraticCurveTo(x * 1.5, 4, x * 0.6, 27); q.stroke(); }
  q.fillStyle = "#4b9a4f"; q.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, r = i % 2 ? 4 : 13; q.lineTo(r * Math.cos(a), -17 + r * 0.55 * Math.sin(a)); } q.fill();
  for (const [x, yy, a, c] of [[-24, -8, -0.5, "#ffd34d"], [-8, -16, -0.15, "#7fd0f5"], [16, -14, 0.3, "#fff"], [30, -4, 0.7, "#c79bf0"]]) { q.save(); q.translate(x, yy); q.rotate(a); q.strokeStyle = "#dfe6f2"; q.lineWidth = 1.5; q.beginPath(); q.moveTo(0, 0); q.lineTo(0, -22); q.stroke(); q.fillStyle = c; oval(q, 0, -24, 4); q.fill(); q.restore(); }
  q.restore();
  // loose buttons
  for (const [x, yy, r, c, k] of [[w - 40, stage.y + 38, 17, "#efc03f", 4], [w - 82, stage.y + 22, 12, "#e0507a", 2], [w - 30, stage.y + 82, 11, "#8fd0ea", 2]]) {
    shadow(q, 5, 3); q.fillStyle = c; oval(q, x, yy, r); q.fill(); flat(q); q.strokeStyle = "rgba(0,0,0,.22)"; q.lineWidth = 1.6; oval(q, x, yy, r * 0.76); q.stroke();
    q.fillStyle = "rgba(40,24,50,.7)"; for (let i = 0; i < k; i++) { const a = (i / k) * TAU + 0.7; oval(q, x + Math.cos(a) * r * 0.28, yy + Math.sin(a) * r * 0.28, r * 0.12); q.fill(); }
  }
  // scissors
  q.save(); q.translate(w - 62, base - 40); q.rotate(-0.7); shadow(q, 7, 4); q.lineCap = "round";
  for (const k of [-1, 1]) { q.save(); q.rotate(k * 0.2); q.fillStyle = slope(q, -4, 0, 4, 0, "#eef3fa", "#9fb0c8"); q.beginPath(); q.moveTo(-4, 4); q.lineTo(0, -46); q.lineTo(4.5, 4); q.closePath(); q.fill(); q.strokeStyle = "#e8743a"; q.lineWidth = 6; oval(q, k * 7, 21, 9, 13, k * 0.2); q.stroke(); q.restore(); }
  flat(q); q.fillStyle = "#5b6b82"; oval(q, 0, 0, 3); q.fill(); q.restore();
}
function paintPocket(q, g) {
  const { x, y, w, h } = g.pocket, c = g.small ? 8 : 20;
  q.beginPath(); q.moveTo(x, y); q.lineTo(x + w, y); q.lineTo(x + w, y + h - c); q.lineTo(x + w - c, y + h); q.lineTo(x + c, y + h); q.lineTo(x, y + h - c); q.closePath();
  shadow(q, 9, 3, 0.5); q.fillStyle = slope(q, 0, y, 0, y + h, "#2c4878", "#20365e"); q.fill(); flat(q);
  q.save(); q.clip(); q.lineWidth = 1; for (let i = -h; i < w; i += 3) { q.strokeStyle = `rgba(255,255,255,${0.03 + 0.04 * rnd(i, 7)})`; q.beginPath(); q.moveTo(x + i, y + h); q.lineTo(x + i + h * 0.6, y); q.stroke(); } q.restore();
  const d = g.small ? 3 : 6;
  q.beginPath(); q.moveTo(x + d, y + d); q.lineTo(x + w - d, y + d); q.lineTo(x + w - d, y + h - c - d * 0.4); q.lineTo(x + w - c - d * 0.4, y + h - d); q.lineTo(x + c + d * 0.4, y + h - d); q.lineTo(x + d, y + h - c - d * 0.4); q.closePath(); seam(q, "rgba(240,160,60,.85)", g.small ? 1.1 : 1.8, g.small ? 5 : 9, g.small ? 3 : 5);
}

function drawButton(ctx, s, b, small) {
  const hot = s._hover === b.id, down = s._press === b.id;
  if (b.kind === "tag") { // more or less detail
    const r = small ? 7 : 10, x = b.x + b.w - r - (small ? 4 : 7), y = b.y + (small ? 12 : 17);
    ctx.fillStyle = hot ? "#4a2d10" : "#7a4c1d"; oval(ctx, x, y, r); ctx.fill();
    return txt(ctx, s.level === "detail" ? "−" : "+", x, y + 0.5, { size: r * 1.9, weight: 800, color: "#ffeccb", align: "center" });
  }
  ctx.save();
  if (b.kind === "badge") {
    const active = s.job === b.job, won = isDone(s, b.job);
    ctx.translate(b.x, b.y); if (hot) ctx.scale(1.1, 1.1);
    if (active) { ctx.fillStyle = "#fff"; oval(ctx, 0, 0, b.r + (small ? 2 : 3.5)); ctx.fill(); }
    shadow(ctx, 5, 2.5, 0.5); ctx.fillStyle = BADGE[b.n - 1]; oval(ctx, 0, 0, b.r); ctx.fill(); flat(ctx);
    ctx.strokeStyle = "rgba(0,0,0,.24)"; ctx.lineWidth = b.r * 0.1; oval(ctx, 0, 0, b.r * 0.78); ctx.stroke();
    txt(ctx, String(b.n), 0, b.r * 0.05, { size: b.r * 1.02, weight: 800, color: "#fff", align: "center", halo: "rgba(40,20,50,.55)" });
    if (won) { ctx.fillStyle = "#ffd84a"; ctx.strokeStyle = "#7a4d00"; ctx.lineWidth = 1; ctx.beginPath(); const r = b.r * 0.52; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.46 : r; ctx.lineTo(b.r * 0.72 + q * Math.cos(a), -b.r * 0.72 + q * Math.sin(a)); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.restore(); return;
  }
  ctx.translate(0, down ? 1.5 : hot ? -1 : 0);
  shadow(ctx, hot ? 10 : 6, down ? 1 : 3, 0.45);
  ctx.fillStyle = b.off ? "#cbbfae" : b.primary ? slope(ctx, 0, b.y, 0, b.y + b.h, "#ffc15c", "#f0953a") : hot ? "#ffffff" : CREAM;
  rr(ctx, b.x, b.y, b.w, b.h, small ? 7 : 11); ctx.fill(); flat(ctx);
  const d = small ? 2.6 : 4; rr(ctx, b.x + d, b.y + d, b.w - 2 * d, b.h - 2 * d, small ? 5 : 8);
  seam(ctx, b.primary ? "rgba(255,255,255,.85)" : "#d8896a", small ? 0.9 : 1.4, small ? 4 : 6, small ? 3 : 4);
  txt(ctx, b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.5, { size: small ? 12.5 : 16, weight: 700, color: b.off ? "#776b5d" : INK, align: "center", max: b.w - (small ? 10 : 20) });
  ctx.restore();
}

// ---------- the bench ----------
function drawThread(ctx, a, b, w, sag, alpha = 1) {
  const mx = (a.x + b.x) / 2 + sag, my = (a.y + b.y) / 2;
  ctx.lineCap = "round"; ctx.globalAlpha = alpha;
  for (const [c, k] of [["#1f5527", 1.5], ["#6cc06a", 0.8]]) { ctx.strokeStyle = c; ctx.lineWidth = w * k; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.stroke(); }
  ctx.globalAlpha = 1;
}
function drawBench(ctx, s, g) {
  const pal = WOOL[s.yarn], { small } = g;
  const target = plan(s, g);
  animate(s, g, target);
  const clock = s._clock;
  const drag = s._drag;
  const pinch = s.phase === 4 || s.phase === 8 ? ease(s._cinch ?? 0) : 0;
  const shake = s._shake ? Math.sin(clock * 40) * s._shake * 4 : 0;
  ctx.save(); ctx.translate(shake, 0);

  s._blobs.forEach((b, i) => {
    const t = target.blobs[i];
    if (s.phase === 9 && s.job === "meiosis" && !s.fused) { // tails: these cells are becoming sperm
      const sperm = t.other ? s.sex === "ovary" : s.sex === "testis";
      if (sperm) { ctx.strokeStyle = "#f6dcae"; ctx.lineCap = "round"; ctx.lineWidth = small ? 3 : 6; ctx.beginPath(); for (let k = 0; k <= 20; k++) ctx.lineTo(b.x + Math.sin(k * 0.55 + clock * 5 + i) * b.rx * 0.1 * (k / 20), b.y + b.ry + (k / 20) * b.ry * (t.other ? 0.6 : 0.95)); ctx.stroke(); }
    }
    felt(ctx, b, g, { pinch, tint: t.other ? ["#f7fbf2", "#ddebd0", "#b8d3a6"] : undefined, edge: t.other ? "#5d8f4c" : undefined });
  });
  // spindle: faint fibres from pole to pole, then the ones that hold a chromosome
  target.poles.forEach(([a, c], bi) => {
    const b = s._blobs[bi];
    ctx.strokeStyle = "rgba(63,143,69,.2)"; ctx.lineWidth = small ? 1 : 1.6;
    for (const k of [-1.25, -0.8, -0.35, 0.35, 0.8, 1.25]) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(b.x + k * b.rx * (1 - pinch), b.y, c.x, c.y); ctx.stroke(); }
    if (s.phase !== 4 && s.phase !== 8) {
      ctx.beginPath(); ctx.moveTo(b.x - b.rx * 0.93, b.y); ctx.lineTo(b.x + b.rx * 0.93, b.y); seam(ctx, drag?.kind === "unit" && drag.moved ? "#f0913a" : "rgba(160,96,40,.5)", small ? 1.4 : 2.2, small ? 4 : 7, small ? 4 : 7);
      if (s.phase === 2) txt(ctx, "xích đạo", b.x + b.rx * 0.9, b.y - (small ? 8 : 13), { size: small ? 10 : 14, weight: 600, color: "#9a5c24", align: "right" });
    }
  });
  const pole = (bi, side) => target.poles[bi][side < 0 ? 0 : 1];
  const w0 = target.items[0]?.pose.w ?? 8;
  const spot = key => s._poses[key];
  const inPairs = modeOf(s) === "meiosis" && s.phase <= 4;
  const pulled = s.phase === 4 || s.phase === 8 || (s._pull ?? 0) > 0.14;
  const showHooks = s.phase === 3 || s.phase === 4 || s.phase === 7 || s.phase === 8;
  if (showHooks) for (const it of target.items) {
    const k = it.st.id & 1;
    const side = s.phase <= 4 ? s.hooks[it.st.id] : k ? 1 : -1;
    if (!side || (inPairs && k)) continue;
    const p = spot(it.key), other = inPairs ? spot(it.key + 1) : p;
    const from = pole(it.blob, side), to = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 };
    drawThread(ctx, { x: from.x, y: from.y - side * (small ? 6 : 12) }, to, small ? 1.6 : 2.6, (to.x - from.x) * 0.12);
  }
  const canThread = s.phase === 3 && (s.job === "mitosis" || s.job === "meiosis") && !question(s);
  target.poles.forEach((two, bi) => two.forEach((q, i) => spool(ctx, q.x, q.y, small ? 0.52 : 1.02, clock, canThread && hooksLeft(s) && !drag && halvesFree(s, i ? 1 : -1) ? 1 : 0)));

  // chromosomes: strands first, then their buttons; the one in the hand on top
  const order = [...target.items].sort((a, b) => (a.pose.held ? 1 : 0) - (b.pose.held ? 1 : 0));
  const hot = drag?.kind === "unit" && drag.moved ? drag.onto : null;
  const knots = new Map();
  for (const it of order) {
    const p = spot(it.key);
    const c = it.st.id >> 1, unit = inPairs && s.joined & (1 << it.st.pair) ? 100 + it.st.pair : c;
    const glow = s.phase === 2 && (hot === unit || (s._hover === `unit-${unit}` && !drag)) ? "rgba(255,196,60,.75)" : "";
    drawStrand(ctx, it.st, p, pal, { wool: it.wool, lift: it.pose.held ? 1 : 0, glow });
    // one button per chromosome: sisters share theirs until the centromere divides
    const single = s.phase === 9 || (s.phase === 4 && !inPairs) || s.phase === 8 || (s.phase === 5 && modeOf(s) === "mitosis") || (pulled && (s.phase === 7 || !inPairs) && s.phase >= 3);
    const key = single ? `${it.key}` : `${it.key >> 1}`;
    if (!knots.has(key)) knots.set(key, { pts: [], w: p.w, pair: it.st.pair, held: it.pose.held, cond: p.cond });
    knots.get(key).pts.push(p);
  }
  for (const k of knots.values()) drawKnot(ctx, sum(k.pts, p => p.x) / k.pts.length, sum(k.pts, p => p.y) / k.pts.length, Math.max(k.w * (k.pts.length > 1 ? 0.92 : 0.72), k.pts.length > 1 ? 7.4 : 5.6) * mix(0.85, 1, k.cond), k.pair + 1, 1 + (s._pop ?? 0) * 0.35);

  // the drawstring that pinches the cell
  if (s.phase === 4 || s.phase === 8) s._blobs.forEach(b => {
    for (const side of [-1, 1]) {
      const x = b.x + side * beadX(b, pinch), r = small ? 9 : 15, bob = drag || s._cinching ? 0 : Math.sin(clock * 4) * (small ? 1.5 : 3);
      ctx.strokeStyle = "#8c3a5a"; ctx.lineWidth = small ? 2 : 3; ctx.beginPath(); ctx.moveTo(x, b.y); ctx.lineTo(b.x + side * b.rx * (1 - pinch * 0.97), b.y); ctx.stroke();
      shadow(ctx, 5, 2, 0.5); ctx.fillStyle = "#ffcf4a"; oval(ctx, x - side * bob, b.y, r); ctx.fill(); flat(ctx); ctx.strokeStyle = "#8a5b00"; ctx.lineWidth = small ? 1.4 : 2; ctx.stroke();
      ctx.lineWidth = small ? 1.8 : 2.8; ctx.beginPath(); for (const q of [-0.25, 0.25]) { ctx.moveTo(x - side * bob + side * r * (q + 0.18), b.y - r * 0.42); ctx.lineTo(x - side * bob + side * r * (q - 0.18), b.y); ctx.lineTo(x - side * bob + side * r * (q + 0.18), b.y + r * 0.42); } ctx.stroke();
    }
  });
  // the thread in the hand
  if (drag?.kind === "thread") { const q = pole(0, drag.pole); drawThread(ctx, q, drag, small ? 2 : 3.2, Math.sin(clock * 9) * 6); ctx.strokeStyle = "#e8edf5"; ctx.lineWidth = small ? 2 : 3; ctx.beginPath(); ctx.moveTo(drag.x, drag.y); ctx.lineTo(drag.x + 3, drag.y - drag.pole * (small ? 14 : 24)); ctx.stroke(); }
  // hints that point: pull, twin
  if (canPull(s) && !question(s) && !drag && (s._pull ?? 0) < 0.05 && !moving(s, target) && s.job !== "kinds") for (const b of s._blobs) for (const side of [-1, 1]) {
    const y = b.y + side * (b.ry * 0.34 + Math.sin(clock * 4) * (small ? 2 : 4)), r = small ? 5 : 9;
    ctx.fillStyle = "rgba(240,145,58,.9)"; for (const x of [-0.62, 0.62]) { ctx.beginPath(); ctx.moveTo(b.x + x * b.rx - r, y - side * r * 0.6); ctx.lineTo(b.x + x * b.rx + r, y - side * r * 0.6); ctx.lineTo(b.x + x * b.rx, y + side * r * 0.8); ctx.closePath(); ctx.fill(); }
  }
  drawCellLabels(ctx, s, g, target);
  if (hot != null) { const u = target.units.find(q => q.code === hot); if (u) sticker(ctx, "Bắt cặp", u.x, u.y - u.h / 2 - (small ? 12 : 22), g, GOOD); }
  ctx.restore();
}
const halvesFree = (s, side) => s.row.some(u => hooked(s, u)[side < 0 ? 0 : 1] === 0);
const beadX = (b, pinch) => b.rx * (1 - pinch * 0.97) - 2;
function sticker(ctx, text, x, y, g, color = INK, size = g.small ? 11 : 15) {
  setFont(ctx, size, 700);
  const w = ctx.measureText(text).width + size * 1.1, h = size * 1.65;
  const cx = clamp(x, g.stage.x + w / 2, g.stage.x + g.stage.w - w / 2);
  shadow(ctx, 4, 2, 0.35); ctx.fillStyle = CREAM; rr(ctx, cx - w / 2, y - h / 2, w, h, h * 0.35); ctx.fill(); flat(ctx);
  txt(ctx, text, cx, y + 0.5, { size, weight: 700, color, align: "center" });
}
function drawCellLabels(ctx, s, g, target) {
  const { small } = g, size = small ? 11 : 15;
  const under = (b, text, color) => sticker(ctx, text, b.x, Math.min(b.y + b.ry + (small ? 2 : 4), g.stage.y + g.stage.h - size * 0.8), g, color);
  if (s.job === "meiosis" && s.task === 1) {
    if (s.fused) under(s._blobs[0], `Con: ${counts(benchCells(s)[0]).chromosomes} NST (4n)`, BAD);
    else ["bố", "mẹ"].forEach((who, i) => under(s._blobs[i], small ? `Của ${who}: ${2 * s.n} NST` : `Tế bào của ${who}: 2n = ${2 * s.n}`));
    return;
  }
  if (s.phase === 5) s._blobs.forEach((b, i) => { const d = daughterNote(s, i); under(b, d.ok ? `${d.text} ✓` : small ? d.text : `${d.text}: ${d.what}`, d.ok ? GOOD : BAD); });
  if (s.phase !== 9) return;
  if (s.fused) return under(s._blobs[0], `Con: ${counts(childCell(s)).chromosomes} NST (2n)`, GOOD);
  const cellsNow = benchCells(s);
  s._blobs.forEach((b, i) => {
    if (target.blobs[i].other) return sticker(ctx, `${s.sex === "ovary" ? "Tinh trùng" : "Trứng"} của người kia: ${s.n} NST`, b.x, b.y + b.ry + (small ? 1 : 2), g, INK, small ? 10 : 14);
    const name = s.sex === "ovary" ? (i ? "Thể cực" : "Trứng") : "Tinh trùng";
    const num = `${counts(cellsNow[i]).chromosomes} NST`;
    if (s.task === 3 && s.sex === "testis") return sticker(ctx, num, b.x, b.y - b.ry + (small ? 3 : 2), g, GOOD, small ? 9.5 : 13);
    sticker(ctx, small ? (s.sex === "ovary" ? name : num) : `${name}: ${num}`, b.x, s.sex === "ovary" ? b.y + b.ry + (small ? 3 : 8) : b.y - b.ry - (small ? 4 : 10), g, GOOD, small ? 9.5 : 13);
  });
}

// ---------- header, ledger, pocket ----------
const TONE = { ask: INK, do: INK, good: GOOD, warn: WARN, bad: BAD };
function drawHeader(ctx, s, g) {
  const { w, m, small } = g;
  const line = s._note ?? headline(s);
  const badges = JOBS.length * (small ? 25 : 43) + 4;
  const box = small ? { x: m, y: 28, w: w - 2 * m, h: 36 } : { x: m, y: 10, w: w - 2 * m - badges - 14, h: 72 };
  shadow(ctx, 7, 3, 0.45); ctx.fillStyle = CREAM; rr(ctx, box.x, box.y, box.w, box.h, small ? 5 : 9); ctx.fill(); flat(ctx);
  const d = small ? 2.5 : 5; rr(ctx, box.x + d, box.y + d, box.w - 2 * d, box.h - 2 * d, small ? 3 : 6); seam(ctx, "#d8506f", small ? 1 : 1.7, small ? 4 : 7, small ? 3 : 5);
  block(ctx, line.text, box.x + (small ? 9 : 20), box.y + box.h / 2, box.w - (small ? 18 : 40), box.h - (small ? 6 : 14), { size: small ? 12 : 18, min: 8.5, weight: 700, color: TONE[line.tone] ?? INK });
  const title = `${JOBS.indexOf(s.job) + 1}. ${JOB_NAME[JOBS.indexOf(s.job)]}`;
  if (!small) txt(ctx, title, w - m - badges / 2 + 2, 68, { size: 14.5, weight: 700, color: "#ffe9bd", align: "center", max: badges });
  // the kraft tag: phase and count
  const bench = ["mitosis", "meiosis", "line", "kinds"].includes(s.job) && !(s.job === "meiosis" && s.task === 1) && !(s.job === "kinds" && s.task === 3);
  const L = bench ? ledger(s) : null;
  const name = bench ? (isChild(s) ? "Thụ tinh" : L.name) : title;
  const head = !bench ? "" : question(s) === "qCount" ? "mấy NST?" : s.job === "meiosis" && s.phase === 9 && s.fused ? "n + n = 2n" : `${L.cells > 1 && L.equal ? "Mỗi tế bào: " : ""}${L.head}`;
  if (small) {
    const tw = w - m * 2 - badges - 4;
    ctx.fillStyle = KRAFT; rr(ctx, m, 3, tw, 22, 4); ctx.fill();
    ctx.fillStyle = "#33507f"; oval(ctx, m + 7, 14, 2.6); ctx.fill();
    if (head) { txt(ctx, name, m + 14, 9.5, { size: 10, weight: 800, max: tw - 34, color: "#4a2d10" }); txt(ctx, head, m + 14, 19.5, { size: 9.5, weight: 600, max: tw - 34, color: "#4a2d10" }); }
    else txt(ctx, name, m + 14, 14.5, { size: 11, weight: 800, max: tw - 18, color: "#4a2d10" });
  } else if (bench && !(s.job === "kinds" && bagFull(s))) { // the crossing-over button takes its place
    setFont(ctx, 15, 800);
    const nameW = ctx.measureText(name).width; setFont(ctx, 14, 600);
    const tw = clamp(Math.max(nameW, ctx.measureText(head).width) + (hasLedger(s) ? 62 : 44), 150, 290), x = m, y = g.stage.y + 2;
    s._tagW = tw;
    ctx.strokeStyle = "#c33b5b"; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(x + 14, y + 15); ctx.quadraticCurveTo(x + 2, y - 6, x + 26, y - 14); ctx.stroke();
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.02); shadow(ctx, 6, 3, 0.4); ctx.fillStyle = slope(ctx, 0, 0, tw, 50, "#eacb9b", "#d8b27b"); ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(tw, 0); ctx.lineTo(tw, 50); ctx.lineTo(12, 50); ctx.lineTo(0, 36); ctx.lineTo(0, 14); ctx.closePath(); ctx.fill(); flat(ctx);
    ctx.fillStyle = "#33507f"; oval(ctx, 13, 14, 4); ctx.fill(); ctx.strokeStyle = "#a57c45"; ctx.lineWidth = 1.5; ctx.stroke();
    txt(ctx, name, 27, 16, { size: 15, weight: 800, color: "#4a2d10", max: tw - 36 }); txt(ctx, head, 27, 36, { size: 14, weight: 600, color: "#4a2d10", max: tw - 34 });
    ctx.restore();
  }
}
/** The phases as beads on a thread; the big one is now. */
function drawCourse(ctx, s, g) {
  const { pocket: p, small } = g, two = modeOf(s) === "meiosis";
  const names = two ? ["Trung gian", "Đầu I", "Giữa I", "Sau I", "Cuối I", "Đầu II", "Giữa II", "Sau II", "Cuối II"] : ["Trung gian", "Kì đầu", "Kì giữa", "Kì sau", "Kì cuối"];
  const now = Math.max(0, s.phase - 1), y = p.y + (small ? 13 : 20), room = p.w - (small ? 40 : two ? 110 : 200), x0 = p.x + (p.w - room) / 2, step = room / (names.length - 1);
  ctx.strokeStyle = "#6cc06a"; ctx.lineWidth = small ? 1.6 : 2.6; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + step * now, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x0 + step * now, y); ctx.lineTo(x0 + room, y); seam(ctx, "rgba(255,243,217,.45)", small ? 1.2 : 2, 4, 4);
  names.forEach((name, i) => {
    const x = x0 + step * i, r = (small ? 3.6 : 6) * (i === now ? 1.45 : 1);
    ctx.fillStyle = i === now ? "#ffcf4a" : i < now ? "#6cc06a" : "#3f5f95"; oval(ctx, x, y, r); ctx.fill(); ctx.strokeStyle = i > now ? "rgba(255,243,217,.6)" : "#fff3d9"; ctx.lineWidth = small ? 1 : 1.6; ctx.stroke();
    if (!small) txt(ctx, name, x, y + 19, { size: 12.5, weight: i === now ? 800 : 600, color: i === now ? "#ffd46b" : "#d5dff0", align: "center" });
  });
}
/** The full bookkeeping of a phase, for grade 10. */
function drawLedger(ctx, s, g, x, y, w, h) {
  const { small } = g, L = ledger(s);
  const whole = s.job === "meiosis" && s.phase === 9 && s.fused ? { chromosomes: 2 * s.n, chromatids: 0, centromeres: 2 * s.n, c: "2c", set: "2n đơn", equal: true } : L;
  const cells = whole.equal
    ? [["NST", String(whole.chromosomes)], ["chromatid", String(whole.chromatids)], ["tâm động", String(whole.centromeres)], ["DNA", whole.c || "–"], ["bộ NST", whole.set]]
    : [["NST", L.head.replace(" NST", "")], ["bộ NST", "sai bộ"]];
  const cw = w / cells.length;
  cells.forEach(([k, v], i) => {
    const cx = x + cw * (i + 0.5);
    ctx.fillStyle = "rgba(255,246,226,.96)"; rr(ctx, x + cw * i + 1.5, y, cw - 3, h, small ? 4 : 7); ctx.fill();
    txt(ctx, v, cx, y + h * 0.36, { size: small ? 13 : 21, weight: 800, align: "center", max: cw - 6 });
    txt(ctx, k, cx, y + h * 0.77, { size: small ? 8.5 : 12.5, weight: 600, color: "#6a5a4a", align: "center", max: cw - 5 });
  });
}
function drawMini(ctx, st, x, y, len, w, pal, vertical = true) {
  drawStrand(ctx, st, strandAt(st, x, y, vertical ? Math.PI / 2 : 0, len, w, null), pal);
}
function drawPocket(ctx, s, g) {
  const { pocket: p, small } = g, pal = WOOL[s.yarn];
  ctx.drawImage(still(`pocket${g.w}x${g.h}${s.job}`, g.w, g.h, q => paintPocket(q, g)), 0, 0, g.w, g.h);
  const q = question(s), white = "#fff3d9";
  if (q) txt(ctx, QUESTIONS[q].ask, p.x + p.w / 2, p.y + (["kinds", "cross", "line"].includes(s.job) ? p.h * 0.28 : small ? 14 : 25), { size: small ? 11.5 : 17, weight: 700, color: white, align: "center", max: p.w - (small ? 14 : 60) });
  if (s.job === "photo") {
    const k = pinned(s).length;
    txt(ctx, isSolved(s) ? "" : k ? `Em đã ghim ${k} NST. Đây là kì nào?` : "Ghim để đếm, rồi chọn: đây là kì nào?", p.x + p.w / 2, p.y + (small ? 12 : 21), { size: small ? 11 : 16, weight: 700, color: white, align: "center" });
    return;
  }
  if (["mitosis", "meiosis"].includes(s.job)) {
    if (q || (s.job === "meiosis" && s.task === 1)) return;
    drawCourse(ctx, s, g);
    if (s.level === "detail") drawLedger(ctx, s, g, p.x + (small ? 8 : 22), p.y + p.h - (small ? 37 : 62), p.w - (small ? 140 : 276), small ? 31 : 48);
    return;
  }
  if (s.job === "line" && !q) {
    const w = (p.w - (small ? 142 : 276)) / 2, y = p.y + (small ? 7 : 16), h = p.h - (small ? 14 : 32);
    ["Một hàng", "Từng cặp"].forEach((title, i) => {
      const x = p.x + (small ? 8 : 22) + i * w, seen = s.tried & (1 << i);
      ctx.fillStyle = seen ? CREAM : "rgba(255,246,226,.2)"; rr(ctx, x, y, w - (small ? 4 : 10), h, small ? 5 : 9); ctx.fill();
      const cx = x + (w - (small ? 4 : 10)) / 2, color = seen ? INK : "#dfe7f5";
      txt(ctx, title, cx, y + h * 0.16, { size: small ? 11 : 16, weight: 800, color, align: "center", max: w - 12 });
      if (!seen) return txt(ctx, "?", cx, y + h * 0.58, { size: small ? 24 : 44, weight: 800, color, align: "center" });
      const cell = benchCells({ ...s, phase: 5, joined: i ? (1 << s.n) - 1 : 0, orient: 0, row: [], hooks: Array(4 * s.n).fill(0).map((_, id) => (i ? (id & 2 ? 1 : -1) : id & 1 ? 1 : -1)) })[0];
      const k = counts(cell);
      txt(ctx, `2 × ${k.chromosomes} NST ${k.kind === "kep" ? "kép" : "đơn"}`, cx, y + h * 0.86, { size: small ? 10 : 14.5, weight: 700, color: i ? BAD : GOOD, align: "center", max: w - 10 });
      // one daughter, in small
      const cw = Math.min(small ? 9.5 : 22, (w - 16) / (k.chromosomes + 0.5)), ww = small ? 4 : 8;
      cell.chromosomes.forEach((c, j) => c.strands.forEach((st, z) => drawStrand(ctx, st, strandAt(st, cx + (j - (k.chromosomes - 1) / 2) * cw * (c.strands.length > 1 ? 1.5 : 1), y + h * 0.51, Math.PI / 2, small ? 22 : 46, ww, c.strands.length > 1 ? z : null), pal)));
    });
    return;
  }
  if (s.job === "kinds") return drawBag(ctx, s, g, pal);
  if (s.job === "cross" && !q) {
    const list = four(s), gap = small ? 5 : 12, w = (p.w - (small ? 14 : 44) - gap * 3) / 4, y = p.y + (small ? 21 : 40), h = p.h - (small ? 28 : 54);
    txt(ctx, "Mỗi chromatid về một giao tử:", p.x + p.w / 2, p.y + (small ? 12 : 22), { size: small ? 11 : 16, weight: 700, color: white, align: "center" });
    list.forEach((st, i) => {
      const x = p.x + (small ? 7 : 22) + i * (w + gap), fresh = isNew(st);
      ctx.fillStyle = fresh ? "#fff0b8" : CREAM; rr(ctx, x, y, w, h, small ? 6 : 10); ctx.fill();
      if (fresh) { ctx.strokeStyle = STITCH; ctx.lineWidth = small ? 1.6 : 2.6; ctx.stroke(); }
      drawMini(ctx, st, x + w / 2, y + h * 0.25, w * 0.72, small ? 7 : 14, pal, false);
      txt(ctx, genotype(st), x + w / 2, y + h * 0.59, { size: small ? 15 : 25, weight: 800, align: "center" });
      txt(ctx, fresh ? "tổ hợp mới" : i < 2 ? "như từ mẹ" : "như từ bố", x + w / 2, y + h * 0.86, { size: small ? 9.5 : 13.5, weight: 700, color: fresh ? WARN : "#6a5a4a", align: "center", max: w - 4 });
    });
  }
}
/** Where a kind of gamete lies in the box of job 4. */
function cardAt(g, i, total, have) {
  const p = g.pocket, cols = total > 8 ? 8 : Math.max(4, total), rows = Math.ceil(total / cols), gap = g.small ? 3 : 8;
  const top = p.y + (g.small ? 18 : 36), h = (p.h - (g.small ? 25 : 48) - gap * (rows - 1)) / rows, w = Math.min(g.small ? 60 : 108, (p.w - (g.small ? 12 : 36) - gap * (cols - 1)) / cols);
  const row = Math.floor(i / cols), inRow = Math.min(cols, have - row * cols);
  return { x: p.x + (p.w - (w * inRow + gap * (inRow - 1))) / 2 + (i % cols) * (w + gap), y: top + row * (h + gap), w, h };
}
const slots = (s, have) => { const plain = kindsOf(s.n); return have > plain ? 2 * plain : plain; };
function drawBag(ctx, s, g, pal) {
  const { pocket: p, small } = g;
  if (question(s)) return;
  if (s.task === 3) {
    txt(ctx, `${s.many} cặp NST: 2${superscript(s.many)} =`, p.x + p.w / 2, p.y + p.h * 0.2, { size: small ? 13 : 20, weight: 700, color: "#fff3d9", align: "center" });
    txt(ctx, `${spaced(kindsOf(s.many))} kiểu`, p.x + p.w / 2, p.y + p.h * 0.5, { size: small ? 24 : 46, weight: 800, color: "#ffd46b", align: "center", max: p.w - 40 });
    txt(ctx, s.many === HUMAN_PAIRS ? "Tính cả hai bố mẹ: khoảng 70 nghìn tỉ cách ghép cho một người con." : "Đổi số cặp ở bảng bên để xem.", p.x + p.w / 2, p.y + p.h * 0.8, { size: small ? 10.5 : 15, weight: 600, color: "#fff3d9", align: "center", max: p.w - 16 });
    return;
  }
  const have = bagOf(s);
  const flying = s._fly && s._fly.t < 1.5 ? new Set(s._fly.fresh) : new Set();
  txt(ctx, `Hộp giao tử: ${have.length} kiểu`, p.x + p.w / 2, p.y + (small ? 10.5 : 20), { size: small ? 11 : 16, weight: 700, color: "#fff3d9", align: "center" });
  have.forEach((code, i) => { if (!flying.has(code)) drawCard(ctx, code, s.n, cardAt(g, i, slots(s, have.length), have.length), pal, small, s._fly?.codes.includes(code)); });
}
function drawCard(ctx, code, n, b, pal, small, hot) {
  ctx.fillStyle = hot ? "#fff0b8" : CREAM; rr(ctx, b.x, b.y, b.w, b.h, small ? 5 : 9); ctx.fill();
  if (hot || code & 2) { ctx.strokeStyle = hot ? STITCH : "#8fb7dd"; ctx.lineWidth = small ? 1.4 : 2.2; ctx.stroke(); }
  const gap = b.w / (n + 0.6), len = b.h * 0.78, w = Math.min(small ? 6.5 : 15, gap * 0.6, len * 0.2);
  gameteStrands(code, n).forEach((st, i) => drawMini(ctx, st, b.x + b.w / 2 + (i - (n - 1) / 2) * gap, b.y + b.h / 2, len, w, pal));
}

// ---------- job 4: flying gametes ----------
function drawFly(ctx, s, g) {
  if (!s._fly) return;
  const { t, codes } = s._fly, pal = WOOL[s.yarn], have = bagOf(s), b = blobsOf(s, g)[0];
  if (t < 0.6) return;
  codes.forEach((code, i) => {
    const slot = cardAt(g, have.indexOf(code), slots(s, have.length), have.length), e = ease((t - 0.85 - i * 0.08) / 0.6);
    const up = i < codes.length / 2;
    const from = { x: b.x + (codes.length > 2 ? ((i % 2) - 0.5) * b.rx * 0.7 : 0) - slot.w / 2, y: b.y + (up ? -1 : 1) * b.ry * 0.5 - slot.h / 2 };
    ctx.save(); ctx.globalAlpha = clamp((t - 0.6) * 5, 0, 1); shadow(ctx, 8, 4, 0.4);
    drawCard(ctx, code, s.n, { x: mix(from.x, slot.x, e), y: mix(from.y, slot.y, e), w: slot.w, h: slot.h }, pal, g.small, true);
    ctx.restore();
  });
}

// ---------- job 5: crossing over by hand ----------
function crossGeo(g) {
  const { stage, small } = g, L = Math.min(stage.w * 0.86, 720), w = clamp(stage.h * 0.078, 11, 32);
  const top = stage.y + stage.h * 0.235, step = stage.h * 0.158;
  const cen = PAIRS[0].cen / PAIRS[0].segs, x0 = stage.x + (stage.w - L) / 2;
  return { L, w, x0, cen, ys: [0, 1, 2.35, 3.35].map(k => top + k * step), seg: L / PAIRS[0].segs, small };
}
const crossPose = (c, i) => ({ x: c.x0 + c.cen * c.L, y: c.ys[i], ang: 0, len: c.L, w: c.w, bow: [-0.25, 0.1, -0.1, 0.25][i] * c.w, v: 0, cond: 1, a: 1 });
const strandUnder = (c, p) => { const i = c.ys.reduce((best, y, k) => (Math.abs(y - p.y) < Math.abs(c.ys[best] - p.y) ? k : best), 0); return Math.abs(c.ys[i] - p.y) < Math.max(c.w * 1.3, 15) && p.x > c.x0 - 12 && p.x < c.x0 + c.L + 12 ? i : -1; };
function drawCross(ctx, s, g) {
  const { stage, small } = g, pal = WOOL[s.yarn], c = crossGeo(g);
  // a felt window: a close-up of one homologous pair
  shadow(ctx, 14, 5, 0.45); ctx.fillStyle = slope(ctx, 0, stage.y, 0, stage.y + stage.h, "#fffaf0", "#f6dcae"); rr(ctx, stage.x, stage.y, stage.w, stage.h, small ? 16 : 34); ctx.fill(); flat(ctx);
  const d = small ? 4 : 9; rr(ctx, stage.x + d, stage.y + d, stage.w - 2 * d, stage.h - 2 * d, small ? 12 : 27); seam(ctx, "#dd7a3c", small ? 1.4 : 2.4, small ? 6 : 11, small ? 4 : 7);
  const list = four(s), swap = s._swap, drag = s._drag?.kind === "end" && s._drag.moved ? s._drag : null;
  const tag = (text, y, color) => txt(ctx, text, c.x0, y, { size: small ? 10.5 : 16, weight: 700, color });
  tag("NST từ mẹ (kép)", c.ys[0] - c.w * 0.5 - (small ? 11 : 24), pal[0].dark);
  tag("NST từ bố (kép)", c.ys[3] + c.w * 0.5 + (small ? 12 : 26), pal[1].dark);
  // chalk marks where wool can be cut
  if (!drag) for (const at of cutsOf(0)) { ctx.strokeStyle = "rgba(120,90,60,.28)"; ctx.lineWidth = small ? 1 : 1.6; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(c.x0 + at * c.seg, c.ys[0] - c.w); ctx.lineTo(c.x0 + at * c.seg, c.ys[3] + c.w); ctx.stroke(); ctx.setLineDash([]); }
  const target = drag ? strandUnder(c, drag) : -1;
  const N = PAIRS[0].segs;
  const range = at => (at < PAIRS[0].cen ? [0, at / N] : [at / N, 1]);
  const rest = at => (at < PAIRS[0].cen ? [at / N, 1] : [0, at / N]);
  const pieces = [];
  list.forEach((st, i) => {
    const pose = crossPose(c, i);
    const cut = drag && (drag.strand === i || (target === i && target !== drag.strand)) ? drag.at : null;
    if (swap && (swap.i === i || swap.j === i)) {
      const e = ease(swap.t / 0.55), dy = (crossPose(c, swap.i === i ? swap.j : swap.i).y - pose.y) * (1 - e);
      drawStrand(ctx, st, pose, pal, { from: rest(swap.at)[0], to: rest(swap.at)[1] });
      pieces.push([st, pose, { from: range(swap.at)[0], to: range(swap.at)[1], dy, dx: Math.sin(e * Math.PI) * (swap.i === i ? 14 : -14), lift: 1 - e }]);
    } else if (cut != null) {
      drawStrand(ctx, st, pose, pal, { from: rest(cut)[0], to: rest(cut)[1] });
      const mine = drag.strand === i;
      pieces.push([st, pose, { from: range(cut)[0], to: range(cut)[1], dx: mine ? (drag.x - drag.sx) * 0.25 : 0, dy: mine ? drag.y - pose.y : (crossPose(c, drag.strand).y - pose.y) * 0.3, lift: mine ? 1 : 0.4, glow: "rgba(255,196,60,.8)" }]);
    } else drawStrand(ctx, st, pose, pal, { glow: s._hover === `strand-${i}` && !drag ? "rgba(255,196,60,.55)" : "" });
  });
  for (const [st, pose, o] of pieces) drawStrand(ctx, st, pose, pal, o);
  for (const k of [0, 2]) { // sisters share one centromere
    const y = (c.ys[k] + c.ys[k + 1]) / 2, x = c.x0 + c.cen * c.L, r = c.w * 0.5;
    shadow(ctx, 4, 2, 0.4); ctx.fillStyle = "#fff3d2"; rr(ctx, x - c.w * 0.7, c.ys[k] - r, c.w * 1.4, c.ys[k + 1] - c.ys[k] + 2 * r, c.w * 0.7); ctx.fill(); flat(ctx); ctx.strokeStyle = "#8a5a22"; ctx.lineWidth = small ? 1.3 : 2; ctx.stroke();
    txt(ctx, small ? "" : "tâm động", x + c.w, y, { size: 13, weight: 600, color: "#7a5226" });
  }
  list.forEach((st, i) => PAIRS[0].genes.forEach((gene, k) => {
    const pose = crossPose(c, i);
    const lifted = pieces.find(p => p[0] === st && gene.at / N >= p[2].from - 1e-6 && gene.at / N < p[2].to)?.[2];
    const x = c.x0 + (gene.at + 0.5) * c.seg + (lifted?.dx ?? 0), y = pose.y + (lifted?.dy ?? 0), r = c.w * (small ? 0.72 : 0.68);
    shadow(ctx, 3, 1.5, 0.4); ctx.fillStyle = "#fff"; oval(ctx, x, y, r); ctx.fill(); flat(ctx);
    ctx.strokeStyle = pal[st.parts[gene.at]].dark; ctx.lineWidth = small ? 1.3 : 2; ctx.stroke();
    txt(ctx, alleles(st)[k], x, y + 0.5, { size: r * 1.45, weight: 800, color: pal[st.parts[gene.at]].dark, align: "center" });
  }));
  if (drag) sticker(ctx, target >= 0 && target !== drag.strand ? "Thả để đổi đoạn" : "Kéo sang chromatid khác", drag.x, Math.max(stage.y + 14, drag.y - (small ? 30 : 48)), g, target >= 0 && target !== drag.strand ? GOOD : INK);
}

// ---------- job 6: photos ----------
function photoGeo(s, g) {
  const { stage, small } = g, chips = small ? 34 : 74;
  const h = stage.h - (small ? 2 : 6), w = Math.min(stage.w - chips * (small ? 1 : 2), h * (small ? 1.22 : 1.3));
  const f = { x: stage.x + (stage.w - (small ? chips : 0) - w) / 2, y: stage.y + 1, w, h };
  const pad = small ? 7 : 15, cap = small ? 21 : 42;
  const img = { x: f.x + pad, y: f.y + pad, w: w - 2 * pad, h: h - pad - cap };
  const r = small ? 11.5 : 21, stepY = Math.min((stage.h - 2 * r) / (PHOTOS.length - 1), r * 2.5);
  const dots = PHOTOS.map((_, i) => ({ i, r, x: small ? stage.x + stage.w - r - 1 : stage.x + r + 6, y: stage.y + stage.h / 2 + (i - (PHOTOS.length - 1) / 2) * stepY }));
  return { f, img, cap, dots };
}
/** Places of the chromosomes in a photo, with a little of nature's untidiness. */
function photoPoses(s, img, small) {
  const cell = photoCell(s), b = { x: img.x + img.w / 2, y: img.y + img.h / 2, rx: img.w * 0.45, ry: img.h * 0.45 };
  const seed = s.photo * 31, list = cell.chromosomes, jit = (i, k, a) => (rnd(i + seed, k) - 0.5) * a;
  const out = [];
  const lay = (row, yOf, vOf, most) => {
    const { L, xs } = pack(row.map(q => PAIRS[q[0].pair].size), b.x, b.rx * 1.66, most, 0.34);
    const w = Math.max(small ? 5.5 : 9, L * 0.15);
    row.forEach((group, i) => group.forEach((c, j) => {
      const n = list.indexOf(c), y = yOf(c, j, w) + jit(n, 2, b.ry * 0.07), ang = jit(n, 3, 0.22);
      out.push({ n, c, w, strands: c.strands.map((st, k) => ({ st, pose: strandAt(st, xs[i], y, ang, L, w, c.strands.length > 1 ? k : null, { v: vOf(c), bow: 0.95, gap: 0.55 }) })) });
    }));
  };
  if (cell.layout === "row") lay(list.map(c => [c]), () => b.y, () => 0, b.ry * 0.6);
  else if (cell.layout === "pairs") lay([...new Set(list.map(c => c.pair))].map(p => list.filter(c => c.pair === p)), (c, j, w) => b.y + c.pole * w * 1.75, () => 0, b.ry * 0.62);
  else for (const pole of [-1, 1]) lay(list.filter(c => c.pole === pole).map(c => [c]), () => b.y + pole * b.ry * 0.46, () => -pole * 0.6, b.ry * 0.52);
  for (const o of out) { o.x = sum(o.strands, q => q.pose.x) / o.strands.length; o.y = sum(o.strands, q => q.pose.y) / o.strands.length; }
  return { b, list: out.sort((a, z) => a.n - z.n) };
}
function paintPhoto(q, s, img, small) {
  const { b, list } = photoPoses(s, img, small);
  q.save(); rr(q, img.x, img.y, img.w, img.h, 2); q.clip();
  q.fillStyle = "#efe2ea"; q.fillRect(img.x, img.y, img.w, img.h);
  const f = q.createRadialGradient(b.x, b.y, b.ry * 0.2, b.x, b.y, b.rx * 1.25); f.addColorStop(0, "rgba(255,250,252,.9)"); f.addColorStop(1, "rgba(196,160,186,.75)"); q.fillStyle = f; q.fillRect(img.x, img.y, img.w, img.h);
  for (let i = 0; i < 260; i++) { q.fillStyle = `rgba(130,80,130,${0.05 + 0.09 * rnd(i, 1)})`; oval(q, img.x + rnd(i, 2) * img.w, img.y + rnd(i, 3) * img.h, 0.6 + rnd(i, 4) * (small ? 1.4 : 2.6)); q.fill(); }
  for (const [dx, dy] of [[-1.02, 0.2], [1.04, -0.3], [0.1, 1.98], [-0.2, -1.96]]) { oval(q, b.x + dx * b.rx * 1.95, b.y + dy * b.ry * 1.03, b.rx * 0.98, b.ry * 0.98); q.strokeStyle = "rgba(140,90,140,.28)"; q.lineWidth = small ? 2 : 4; q.stroke(); }
  oval(q, b.x, b.y, b.rx, b.ry); q.fillStyle = "rgba(255,247,250,.55)"; q.fill(); q.strokeStyle = "rgba(134,84,140,.6)"; q.lineWidth = small ? 2 : 3.5; q.stroke();
  q.strokeStyle = "rgba(150,110,160,.2)"; q.lineWidth = small ? 0.8 : 1.4;
  for (let k = -5; k <= 5; k++) { q.beginPath(); q.moveTo(b.x, b.y - b.ry * 0.92); q.quadraticCurveTo(b.x + k * b.rx * 0.32, b.y, b.x, b.y + b.ry * 0.92); q.stroke(); }
  for (const { strands, w } of list) for (const { st, pose } of strands) { // stained: no colours here, only shapes, narrow at the centromere
    q.save(); q.translate(pose.x, pose.y); q.rotate(pose.ang);
    const P = PAIRS[st.pair], cen = P.cen / P.segs, pts = strandPoints(st, pose);
    for (const [grow, color] of [[1.5, "rgba(120,60,140,.28)"], [0, "#54246d"]]) { q.fillStyle = color; pts.forEach(([x, y], i) => { const u = i / (pts.length - 1) - cen; const fat = 1 - 0.42 * Math.exp(-((u / 0.075) ** 2)); for (const z of [0, 0.5]) { const nx = pts[Math.min(i + 1, pts.length - 1)]; oval(q, mix(x, nx[0], z), mix(y, nx[1], z), (w / 2) * fat * (0.97 + 0.1 * rnd(i, st.id)) + grow); q.fill(); } }); }
    q.restore();
  }
  q.restore();
}
function drawPhoto(ctx, s, g) {
  const { small } = g, { f, img, cap, dots } = photoGeo(s, g), photo = photoOf(s);
  const c = { x: f.x + f.w / 2, y: f.y + f.h / 2 };
  shadow(ctx, 16, 7, 0.5); ctx.fillStyle = "#fdfbf6"; rr(ctx, f.x, f.y, f.w, f.h, 4); ctx.fill(); flat(ctx);
  ctx.drawImage(still(`photo${s.photo}${g.w}x${g.h}`, g.w, g.h, q => paintPhoto(q, s, img, small)), 0, 0, g.w, g.h);
  ctx.save(); ctx.translate(c.x, f.y); ctx.fillStyle = "rgba(240,200,110,.85)"; ctx.rotate(-0.03); ctx.fillRect(small ? -22 : -44, small ? -5 : -10, small ? 44 : 88, small ? 11 : 22); ctx.restore();
  txt(ctx, small ? `Ảnh ${s.photo + 1}: loài có 2n = ${photo.n2}` : `Ảnh ${s.photo + 1}: một tế bào của loài có 2n = ${photo.n2} (đã nhuộm, dưới kính hiển vi)`, c.x, f.y + f.h - cap / 2, { size: small ? 11.5 : 16, weight: 700, color: "#4b3a55", align: "center", max: f.w - 16 });
  const { list } = photoPoses(s, img, small), pins = pinned(s);
  pins.forEach((n, k) => {
    const o = list[n], r = small ? 7.5 : 11;
    ctx.strokeStyle = "#8b95a5"; ctx.lineWidth = small ? 1.5 : 2.2; ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + r * 0.7, o.y - r * 1.3); ctx.stroke();
    shadow(ctx, 4, 2, 0.45); ctx.fillStyle = "#ffcf4a"; oval(ctx, o.x + r * 0.7, o.y - r * 1.5, r); ctx.fill(); flat(ctx); ctx.strokeStyle = "#8a5b00"; ctx.lineWidth = 1.2; ctx.stroke();
    txt(ctx, String(k + 1), o.x + r * 0.7, o.y - r * 1.45, { size: r * 1.3, weight: 800, align: "center", color: "#4a2d00" });
  });
  if (!isSolved(s) && s._hover?.startsWith("pin-")) { const o = list[+s._hover.slice(4)]; if (o) { ctx.strokeStyle = "#f0913a"; ctx.lineWidth = 2.5; oval(ctx, o.x, o.y, o.w * 1.3); ctx.stroke(); } }
  for (const q of dots) {
    const on = q.i === s.photo, ok = isSolved(s, q.i);
    shadow(ctx, 4, 2, 0.4); ctx.fillStyle = ok ? "#7cc78a" : on ? "#ffcf4a" : CREAM; rr(ctx, q.x - q.r, q.y - q.r, q.r * 2, q.r * 2, q.r * 0.45); ctx.fill(); flat(ctx);
    if (on) { ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 2 : 3; ctx.stroke(); }
    txt(ctx, ok ? "✓" : String(q.i + 1), q.x, q.y + 0.5, { size: q.r * 1.05, weight: 800, align: "center" });
  }
}

/** Job 4, last question: the pairs of one person as a wall of wool. */
function drawMany(ctx, s, g) {
  const { stage, small } = g, pal = WOOL[s.yarn], n = question(s) ? HUMAN_PAIRS : s.many;
  shadow(ctx, 14, 5, 0.45); ctx.fillStyle = slope(ctx, 0, stage.y, 0, stage.y + stage.h, "#fffaf0", "#f6dcae"); rr(ctx, stage.x, stage.y, stage.w, stage.h, small ? 16 : 34); ctx.fill(); flat(ctx);
  const d = small ? 4 : 9; rr(ctx, stage.x + d, stage.y + d, stage.w - 2 * d, stage.h - 2 * d, small ? 12 : 27); seam(ctx, "#dd7a3c", small ? 1.4 : 2.4, small ? 6 : 11, small ? 4 : 7);
  const cols = 8, cw = (stage.w - (small ? 24 : 70)) / cols, rows = 3, rh = (stage.h - (small ? 22 : 50)) / rows;
  const [mum, dad] = [singleSet(1)[0].strands[0], singleSet(1)[1].strands[0]];
  for (let i = 0; i < n; i++) {
    const x = stage.x + (small ? 12 : 35) + cw * ((i % cols) + 0.5), y = stage.y + (small ? 8 : 20) + rh * (Math.floor(i / cols) + 0.42);
    const turn = Math.floor((s._clock ?? 0) / 1.4 + rnd(i, 4) * 7), up = rnd(i, turn) > 0.5, len = rh * (0.68 - 0.34 * (i / HUMAN_PAIRS)), w = small ? 6.5 : 13;
    [up ? mum : dad, up ? dad : mum].forEach((st, k) => drawMini(ctx, st, x + (k ? 1 : -1) * w * 0.72, y, len, w, pal));
    txt(ctx, String(i + 1), x, y + rh * 0.475, { size: small ? 8.5 : 13, weight: 700, color: "#7a5226", align: "center" });
  }
}

// ---------- pointer ----------
const unitAt = (target, p, pad) => {
  let best = null, close = 1e9;
  for (const u of target.units) {
    const dx = p.x - u.x, dy = p.y - u.y, lx = dx * Math.cos(-u.ang) - dy * Math.sin(-u.ang), ly = dx * Math.sin(-u.ang) + dy * Math.cos(-u.ang);
    if (Math.abs(lx) > u.L / 2 + pad || Math.abs(ly) > u.h / 2 + pad) continue;
    const d = Math.hypot(dx, dy); if (d < close) { close = d; best = u; }
  }
  return best;
};
const onBench = s => ["mitosis", "meiosis", "line", "kinds"].includes(s.job) && !(s.job === "kinds" && s.task === 3);

/** What a held chromosome would do if it were dropped here. */
function aim(s, target, d) {
  const b = target.blobs[0], x = d.x + d.ox, y = d.y + d.oy;
  let onto = null;
  for (const u of target.units) if (u.code !== d.code && Math.abs(x - u.x) < u.L * 0.42 && Math.abs(y - u.y) < Math.max(u.h * 0.9, 16)) onto = u.code;
  const band = Math.abs(y - b.y) < b.ry * 0.3 && Math.abs(x - b.x) < b.rx * 1.05;
  return { onto: s.job !== "mitosis" && onto != null && homologous(d.code, onto) ? onto : null, over: onto, band };
}

mount({
  slug: "nguyen-phan-giam-phan",
  version: "1.0.0",
  title: "Nguyên phân và giảm phân",
  hint: "Em là người chia tế bào! NST là sợi len, tâm động là chiếc khuy, thoi phân bào là chỉ. Đoán trước, kéo NST vào xích đạo, móc chỉ từ hai ống, rồi kéo tách và đếm xem tế bào con nhận được gì.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    if (s._note && (s._note.t -= dt) <= 0) s._note = null;
    if (s._party && (s._party.t += dt) > 3.2) s._party = null;
    for (const k of ["_shake", "_flash", "_pop"]) if (s[k]) s[k] = Math.max(0, s[k] - dt * 2);
    if (s._swap && (s._swap.t += dt) > 0.55) s._swap = null;
    if (s._cinching) { s._cinch = Math.min(1, (s._cinch ?? 0) + dt * 2.2); if (s._cinch >= 1) finishCinch(s, api); }
    else if (s._cinch && s._drag?.kind !== "cinch") s._cinch = Math.max(0, s._cinch - dt * 3);
    if (s._fly) {
      s._fly.t += dt;
      s._pull = s._fly.t < 0.7 ? Math.min(1, (s._pull ?? 0) + dt * 2.4) : Math.max(0, (s._pull ?? 0) - dt * 3);
      if (s._fly.t > 1.8) { s._fly = null; s._pull = 0; }
    } else if (s._pull && s._drag?.kind !== "pull") s._pull = Math.max(0, s._pull - dt * 5);
  },
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view, s);
    ctx.drawImage(still(`table${g.w}x${g.h}${g.stage.h | 0}`, g.w, g.h, q => paintTable(q, g)), 0, 0, g.w, g.h);
    if (onBench(s)) drawBench(ctx, s, g);
    else if (s.job === "cross") drawCross(ctx, s, g);
    else if (s.job === "photo") drawPhoto(ctx, s, g);
    else drawMany(ctx, s, g);
    drawPocket(ctx, s, g);
    drawHeader(ctx, s, g);
    if (s.job === "kinds" && s.task < 3) drawFly(ctx, s, g);
    for (const b of buttons(s, g)) drawButton(ctx, s, b, g.small);
    if (s._flash) { ctx.fillStyle = `rgba(255,240,180,${s._flash * 0.45})`; ctx.fillRect(0, 0, g.w, g.h); }
    if (s._party) for (let i = 0; i < 46; i++) { // buttons rain down
      const t = s._party.t, r = (g.small ? 5 : 9) * (0.7 + rnd(i, 7) * 0.7), x = rnd(i, 1) * g.w + Math.sin(t * 2.4 + i) * 14, y = -30 + (t * (0.4 + rnd(i, 2) * 0.35) - rnd(i, 3) * 0.3) * g.h;
      ctx.save(); ctx.globalAlpha = clamp(3.2 - t, 0, 1); ctx.translate(x, y); ctx.scale(Math.cos(t * 3 + i) * 0.85 || 0.1, 1); ctx.fillStyle = BADGE[i % 6]; oval(ctx, 0, 0, r); ctx.fill(); ctx.fillStyle = "rgba(40,20,50,.55)"; for (const k of [-1, 1]) { oval(ctx, k * r * 0.3, 0, r * 0.16); ctx.fill(); } ctx.restore();
    }
    ctx.fillStyle = "rgba(24,38,70,.85)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
    const colours = s.job === "photo" ? "Ảnh vẽ lại, NST nhuộm một màu." : s.level === "detail" && s.job !== "kinds" && s.job !== "cross" ? "Trơn: từ mẹ, sọc: từ bố. c: lượng DNA của một giao tử." : "Len trơn: NST từ mẹ. Len sọc: từ bố." + (s.job === "meiosis" && s.phase === 9 && s.task === 3 ? " Len chấm: của người kia." : "");
    txt(ctx, g.small ? `${colours} Vẽ minh hoạ, không theo tỉ lệ.` : `${colours} Khuy: tâm động, số trên khuy là số của cặp. Vẽ minh hoạ, không theo tỉ lệ; tế bào người thật có 2n = 46.`, g.w / 2, g.h - g.foot / 2 + 0.5, { size: g.small ? 9.5 : 12.5, weight: 600, color: "#dfe8f7", align: "center", max: g.w - 10 });
  },
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s);
      const b = [...buttons(s, g)].reverse().find(q => hitButton(q, p, 3));
      if (b) { s._press = b.id; return true; }
      s._hover = null;
      const pad = g.small ? 9 : 6, start = more => { s._drag = { sx: p.x, sy: p.y, x: p.x, y: p.y, ox: 0, oy: 0, moved: false, ...more }; return true; };
      if (s._cinching || s._fly) return false;
      if (["qSame", "qCount", "qFuse", "qLine", "qCross"].includes(question(s)) && inBox(p, g.stage)) { note(s, GUESS_FIRST, "do", 3); return true; }
      if (s.job === "photo") {
        const { img, dots } = photoGeo(s, g);
        const dot = dots.find(q => Math.abs(p.x - q.x) < q.r + 3 && Math.abs(p.y - q.y) < q.r + 3);
        if (dot) { openPhoto(s, dot.i); s._note = null; api.emit("param", { key: "photo", value: s.photo }, "param"); api.sync(); return true; }
        if (isSolved(s) || !inBox(p, img)) return false;
        const near = photoPoses(s, img, g.small).list.map(o => ({ n: o.n, d: Math.hypot(o.x - p.x, o.y - p.y), w: o.w })).sort((a, z) => a.d - z.d)[0];
        if (near.d > Math.max(near.w * 2, g.small ? 17 : 24)) return false;
        togglePin(s, near.n);
        api.emit("chromosome-pinned", { pinned: pinned(s).length }, "action"); api.sync();
        return true;
      }
      if (s.job === "cross") {
        const c = crossGeo(g), i = strandUnder(c, p);
        if (i < 0 || s._swap) return false;
        return start({ kind: "end", strand: i, at: cutAt((p.x - c.x0) / c.seg) });
      }
      if (!onBench(s)) return false;
      const target = plan(s, g);
      if (s.job === "meiosis" && (s.task === 1 || s.task === 3) && !s.fused) {
        const i = target.blobs.findIndex(q => !q.other && Math.hypot((p.x - q.x) / q.rx, (p.y - q.y) / q.ry) < 1.12);
        if (i < 0) return false;
        return start({ kind: "cell", blob: i, ox: target.blobs[i].x - p.x, oy: target.blobs[i].y - p.y });
      }
      const inCell = q => Math.hypot((p.x - q.x) / q.rx, (p.y - q.y) / q.ry) < 1;
      if (s.phase < 2) { if (!inCell(target.blobs[0]) || (s.job === "meiosis" && !s.sex)) return false; act(s, api, s.phase ? "condense" : "duplicate"); return true; }
      if (s.phase === 2) {
        const u = unitAt(target, p, pad);
        return u ? start({ kind: "unit", code: u.code, ox: u.x - p.x, oy: u.y - p.y }) : false;
      }
      if (s.phase === 3 && (s.job === "mitosis" || s.job === "meiosis")) {
        const side = [-1, 1].find((_, i) => Math.hypot(p.x - target.poles[0][i].x, p.y - target.poles[0][i].y) < (g.small ? 25 : 40));
        if (side) return start({ kind: "thread", pole: side, done: [], count: 0 });
      }
      if (s.phase === 3 || s.phase === 7) {
        const u = unitAt(target, p, pad);
        return u ? start({ kind: "pull", code: u.code, reach: target.blobs[u.blob].ry * 0.5 }) : false;
      }
      if (s.phase === 4 || s.phase === 8) {
        const q = target.blobs.find(z => Math.abs(p.y - z.y) < (g.small ? 26 : 40) && Math.abs(Math.abs(p.x - z.x) - z.rx) < (g.small ? 26 : 44));
        return q ? start({ kind: "cinch", side: Math.sign(p.x - q.x), reach: q.rx * 0.7 }) : false;
      }
      return false;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      const from = { x: d.x, y: d.y };
      d.x = p.x; d.y = p.y;
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 5) d.moved = true;
      if (!d.moved) return;
      const g = geo(view, s);
      if (d.kind === "unit") { const a = aim(s, plan(s, g), d); d.onto = a.onto; }
      if (d.kind === "thread") {
        // the thread catches the half of every chromosome that it sweeps over, one half per sweep;
        // a fast swipe is followed in small steps so that nothing is jumped over
        const target = plan(s, g), reach = g.small ? 15 : 18, steps = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / 6));
        for (let k = 1; k <= steps; k++) {
          const x = mix(from.x, p.x, k / steps), y = mix(from.y, p.y, k / steps);
          for (const u of target.units) {
            if (d.done.includes(u.code) || Math.abs(x - u.x) > u.L / 2 + 5 || Math.abs(y - u.y) > u.h / 2 + reach) continue;
            d.done.push(u.code);
            if (hook(s, u.code, y < u.y ? 0 : 1, d.pole)) { d.count++; s._pop = 0.5; }
          }
        }
      }
      if (d.kind === "pull" && canPull(s) && !question(s)) s._pull = clamp(Math.abs(p.y - d.sy) / d.reach, 0, 1);
      if (d.kind === "cinch") s._cinch = clamp(((d.sx - p.x) * d.side) / d.reach, 0, 1);
    },
    up(p, s, api, view) {
      const g = geo(view, s);
      if (s._press) { const b = buttons(s, g).find(q => q.id === s._press); s._press = null; if (b && hitButton(b, p, 6)) press(s, api, b); return; }
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      if (d.kind === "end") {
        const j = strandUnder(crossGeo(g), p);
        if (!d.moved) return note(s, "Nắm và kéo đoạn này sang một chromatid khác.", "do", 3);
        if (j >= 0 && j !== d.strand) trySwap(s, api, d.strand, j, d.at);
        return;
      }
      if (d.kind === "cell") {
        const target = plan(s, g), goal = target.blobs[s.task === 1 ? 1 - d.blob : 4], c = { x: p.x + d.ox, y: p.y + d.oy };
        if (d.moved && Math.hypot(c.x - goal.x, c.y - goal.y) < goal.rx + target.blobs[d.blob].rx * 0.75) return meet(s, api, d.blob);
        return note(s, "Kéo tế bào này chạm vào tế bào kia nhé.", "do", 3);
      }
      if (d.kind === "thread") {
        if (d.count) { s._note = null; api.emit("fibre-hooked", { pole: d.pole, hooked: d.count, left: hooksLeft(s) }, "action"); return after(s, api); }
        return note(s, d.done.length ? "Sợi này đã móc đúng chỗ đó rồi." : "Giữ và kéo sợi chỉ từ ống tới tận NST.", "do", 3.5);
      }
      if (d.kind === "pull") {
        if (!d.moved) { if (s.phase === 3 && isPair(d.code) && s.job !== "line") return turnPair(s, api, pairOf(d.code)); return note(s, canPull(s) ? "Nắm giữ rồi kéo lên hoặc xuống." : "Kéo sợi chỉ từ ống tới NST để móc trước đã.", "do", 3); }
        if (!canPull(s)) return note(s, "NST chưa đủ sợi thoi nên chưa kéo được. Móc sợi từ cả hai ống chỉ trước.", "warn", 4);
        if (question(s)) return note(s, GUESS_FIRST, "do", 3);
        if ((s._pull ?? 0) < 0.42) return note(s, "Kéo xa hơn nữa: còn dính ở giữa nên chúng bật về.", "do", 3);
        if (s.job === "kinds") return harvest(s, api);
        return act(s, api, "pull");
      }
      if (d.kind === "cinch") { if (s._cinch > 0.45 || !d.moved) return act(s, api, "cinch"); return; }
      if (d.kind === "unit") {
        if (!d.moved) {
          if (isPair(d.code) && s.job === "line") { unpair(s, pairOf(d.code)); return api.sync(); }
          return note(s, "Nắm giữ rồi kéo NST đi.", "do", 3);
        }
        const target = plan(s, g), a = aim(s, target, d);
        const b = target.blobs[0], x = d.x + d.ox;
        s._note = null;
        const before = s.phase;
        if (a.onto != null) { pairUp(s, d.code, a.onto); api.emit("homologues-paired", { pairs: unitsOf(s).filter(isPair).length }, "action"); }
        else if (a.over != null && !a.band && s.job !== "mitosis") note(s, isPair(d.code) || isPair(a.over) ? "NST này đã có đôi rồi." : "Hai NST này không tương đồng: khác số, khác cỡ. Tìm NST cùng số nhưng khác sợi len.");
        else if (a.over != null && !a.band && homologous(d.code, a.over)) note(s, "Trong nguyên phân, NST tương đồng không bắt cặp. Đưa từng NST vào xích đạo thôi.");
        else if (a.band) {
          if (!mayPlace(s, d.code)) note(s, "Trong giảm phân I, NST phải bắt cặp trước. Kéo nó lên NST tương đồng đã.");
          else {
            const left = target.units.filter(u => u.placed && u.code !== d.code && u.x < x).length;
            place(s, d.code, left);
            api.emit("chromosome-placed", { onEquator: s.row.length }, "action");
          }
        } else if (Math.hypot((x - b.x) / b.rx, (d.y + d.oy - b.y) / b.ry) > 1.15) note(s, "Thả NST vào đường xích đạo, trong tế bào nhé.", "do", 3);
        else takeOff(s, d.code);
        if (s.phase !== before) entered(s, api);
        after(s, api);
      }
    },
    hover(p, s, api, view) {
      const g = geo(view, s);
      s._hover = buttons(s, g).find(q => hitButton(q, p, 3))?.id ?? null;
      let cursor = s._hover ? "pointer" : "";
      if (!s._hover && s.job === "photo" && !isSolved(s)) { const o = photoPoses(s, photoGeo(s, g).img, g.small).list.find(q => Math.hypot(q.x - p.x, q.y - p.y) < Math.max(q.w * 1.6, 15)); if (o) { s._hover = `pin-${o.n}`; cursor = "pointer"; } }
      if (!s._hover && s.job === "cross") { const i = strandUnder(crossGeo(g), p); if (i >= 0) { s._hover = `strand-${i}`; cursor = "grab"; } }
      if (!s._hover && onBench(s) && s.phase === 2) { const u = unitAt(plan(s, g), p, 4); if (u) { s._hover = `unit-${u.code}`; cursor = "grab"; } }
      if (!s._hover && onBench(s) && spindled(s) && s.phase !== 2 && s.phase !== 6) { const t = plan(s, g); if (unitAt(t, p, 4) || t.poles.flat().some(q => Math.hypot(q.x - p.x, q.y - p.y) < 34)) cursor = "grab"; }
      document.querySelector("canvas").style.cursor = cursor;
    },
  },
  controls: [
    { type: "select", key: "job", label: "Việc của em", options: JOBS.map((value, i) => ({ value, label: `${i + 1}. ${JOB_NAME[i]}` })), onChange: (s, api) => goJob(s, api, s.job, true) },
    { type: "custom", render: guessButtons },
    pressButton(s => (nextStep(s) ? stepText(s, nextStep(s)) : ""), s => nextStep(s) !== "" && s.job !== "kinds", (s, api) => act(s, api, nextStep(s)), true),
    // wrong or repaired fibres from the keyboard
    chooser("Móc lại sợi cho NST thứ (từ trái)", s => s.row.map((u, i) => [String(i), `${i + 1}: ${isPair(u) ? `cặp ${pairOf(u) + 1}` : `NST ${pairOf(u) + 1} ${u & 1 ? "từ bố" : "từ mẹ"}`}${hooked(s, u)[0] && hooked(s, u)[0] === hooked(s, u)[1] ? ", hai sợi cùng một cực" : ""}`]), s => String(s._pick ?? 0), (s, api, v) => { s._pick = Number(v); api.sync(); }, handHooks),
    pressButton("Nối về hai cực khác nhau", handHooks, (s, api) => rehook(s, api, -1, 1)),
    pressButton("Nối cả hai về cực trên (thử sai)", handHooks, (s, api) => rehook(s, api, -1, -1)),
    ...[0, 1, 2].map(p => pressButton(`Lật cặp ${p + 1}`, s => (s.job === "kinds" || (s.job === "meiosis" && s.phase === 3)) && s.task < 3 && !question(s) && p < s.n, (s, api) => turnPair(s, api, p))),
    pressButton("Tách, lấy giao tử", s => s.job === "kinds" && s.task < 3 && !question(s) && moreKinds(s), harvest, true),
    pressButton("Lật giúp để ra kiểu mới", s => s.job === "kinds" && s.task < 3 && !question(s) && moreKinds(s), (s, api) => { const o = usefulOrient(s); for (let p = 0; p < s.n; p++) if (((s.orient ^ o) >> p) & 1) turnPair(s, api, p); }),
    { type: "checkbox", key: "crossOn", label: "Cặp 1 có trao đổi chéo", visible: s => s.job === "kinds" && s.task < 3 && bagFull(s), onChange: s => { wake(s); s._note = null; } },
    pressButton(s => stepText(s, "next-person"), s => s.job === "kinds" && nextStep(s) === "next-person", (s, api) => act(s, api, "next-person"), true),
    { type: "slider", key: "many", label: "Số cặp NST", min: 1, max: HUMAN_PAIRS, step: 1, digits: 0, unit: "cặp", visible: s => s.job === "kinds" && s.task === 3 && !question(s) },
    // job 5
    chooser("Đổi đoạn của chromatid", () => STRANDS, s => String(s._one ?? 1), (s, api, v) => { s._one = Number(v); api.sync(); }, s => s.job === "cross" && !question(s)),
    chooser("với chromatid", () => STRANDS, s => String(s._two ?? 2), (s, api, v) => { s._two = Number(v); api.sync(); }, s => s.job === "cross" && !question(s)),
    chooser("Đoạn đổi", () => cutsOf(0).map(at => [String(at), `${at < PAIRS[0].cen ? "Đầu trái" : "Đầu phải"}, ${at < PAIRS[0].cen ? at : PAIRS[0].segs - at} đốt${beyond(0, at, 1) ? ", có gene A" : beyond(0, at, 5) ? ", có gene B" : ""}`]), s => String(s._at ?? 5), (s, api, v) => { s._at = Number(v); api.sync(); }, s => s.job === "cross" && !question(s)),
    pressButton("Đổi đoạn", s => s.job === "cross" && !question(s), (s, api) => trySwap(s, api, s._one ?? 1, s._two ?? 2, s._at ?? 5), true, s => (s._one ?? 1) === (s._two ?? 2)),
    pressButton("Tháo ra làm lại", s => s.job === "cross" && s.swaps.length > 0, (s, api) => press(s, api, { id: "undo" })),
    // job 6
    pressButton(s => `Ghim NST tiếp theo (đã ghim ${pinned(s).length})`, s => s.job === "photo" && !isSolved(s), (s, api) => { const i = photoCell(s).chromosomes.findIndex((_, k) => !(s.pins & (1 << k))); if (i >= 0 && togglePin(s, i)) { api.emit("chromosome-pinned", { pinned: pinned(s).length }, "action"); api.sync(); } }),
    chooser("Ảnh này là", () => [["", "(chọn kì)"], ...ANSWERS.map(a => [a.value, a.text])], s => s.answer, (s, api, v) => { if (v) judgePhoto(s, api, v); }, s => s.job === "photo", s => isSolved(s)),
    pressButton(s => `Sang việc ${JOBS.indexOf(nextJob(s)) + 1}`, over, (s, api) => goJob(s, api, nextJob(s))),
    { type: "heading", label: "Tuỳ chỉnh" },
    { type: "select", key: "level", label: "Mức chi tiết", options: [{ value: "overview", label: "Lớp 9: tổng quan" }, { value: "detail", label: "Lớp 10: sổ đếm từng kì" }] },
    { type: "select", key: "n", label: "Bộ NST của tế bào (làm lại từ đầu)", options: [{ value: 2, label: "2n = 4" }, { value: 3, label: "2n = 6" }], visible: s => ["mitosis", "meiosis", "line"].includes(s.job), onChange: s => { wake(s); setPairs(s, s.n); Object.assign(s, { _note: null, _pull: 0, _cinch: 0, _cinching: false }); } },
    { type: "select", key: "yarn", label: "Màu len", options: YARNS.map((value, i) => ({ value, label: ["Hồng và xanh dương", "Tím và xanh ngọc", "Cam và xanh chàm"][i] })) },
  ],
  readouts: [
    { label: "NST trong mỗi tế bào", value: s => (!onBench(s) ? "–" : isChild(s) ? `${counts(childCell(s)).chromosomes} NST đơn` : s.job === "meiosis" && s.task === 1 ? `${counts(benchCells(s)[0]).chromosomes} NST` : question(s) === "qCount" ? "?" : ledger(s).head) },
    { label: "Kì", value: s => (onBench(s) && !(s.job === "meiosis" && s.task === 1) ? (isChild(s) ? "Thụ tinh" : ledger(s).name) : "–") },
    { label: "Việc đã xong", value: s => `${JOBS.filter(j => isDone(s, j)).length}/${JOBS.length}` },
  ],
});

// ---------- panel controls with labels that follow the state ----------
function asked(s) { return s.job === "photo" ? "" : question(s); }
function handHooks(s) { return s.phase === 3 && (s.job === "mitosis" || s.job === "meiosis") && !question(s) && s.row.length > 0; }
function rehook(s, api, upper, lower) {
  wake(s);
  const u = s.row[s._pick ?? 0] ?? s.row[0];
  const k = [hook(s, u, 0, upper), hook(s, u, 1, lower)].filter(Boolean).length;
  if (k) api.emit("fibre-hooked", { pole: upper === lower ? upper : 0, hooked: k, left: hooksLeft(s) }, "action");
  s._note = null;
  after(s, api);
}
/** The open question with one button per answer, as in the pocket under the cell. */
function guessButtons(box, api) {
  const head = document.createElement("span"), list = document.createElement("div");
  head.className = "row-head"; list.style.cssText = "display:flex;flex-wrap:wrap;gap:6px";
  box.append(head, list);
  let shown = "";
  return () => {
    const s = api.state, q = asked(s);
    box.hidden = !q;
    if (!q) { shown = ""; return; }
    const opts = QUESTIONS[q].options(s), key = q + JSON.stringify(opts);
    if (key === shown) return;
    shown = key;
    head.textContent = QUESTIONS[q].ask;
    list.replaceChildren(...opts.map(([v, text]) => {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: text });
      b.style.flex = "1 1 auto";
      b.addEventListener("click", () => { answerQ(api.state, api, q, v); api.sync(); });
      return b;
    }));
  };
}
function chooser(label, options, get, set, visible, disabled) {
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
        select.disabled = !!disabled?.(s);
      };
    },
  };
}
function pressButton(label, visible, action, primary, disabled) {
  return {
    type: "custom",
    render(box, api) {
      const b = document.createElement("button");
      b.type = "button"; b.style.width = "100%"; if (primary) b.className = "primary";
      b.addEventListener("click", () => { action(api.state, api); api.sync(); });
      box.append(b);
      return () => { const s = api.state, on = visible(s); box.hidden = !on; if (!on) return; b.textContent = typeof label === "function" ? label(s) : label; b.disabled = !!disabled?.(s); };
    },
  };
}
