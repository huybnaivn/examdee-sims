import { mount, clamp } from "../../kit/v1/kit.js";
import {
  RANGE, FACTORS, KEY, NAMES, JOBS, JOB_IDS, CURVES, CUPS, TOOLS, EQUATIONS, SAFETY,
  initialState, sanitize, begin, setReaction, rewind, run, share, hits, energyOf, random, makeLens, lensStep, blocks, averageRate,
  stepOf, isRace, isWide, toolsOf, canChange, mustGuess, varies, cup, useTool, limitWords, differs, actions, guess, start, assign, settle, jobBit, jobDone, matchedRight, readCurve, readCup,
  ruler, span, now, reading, ticks, clockSpeed, ghost, message, formulaWords, show, secs, ml, foldWords, shareWords, vn, grainWords, rightAnswer,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
// cut paper: jade limestone towers in the mist, two racers in lacquer orange and indigo
const INK = "#143b38", PAPER = "#fffaf0", SHADE = "#f3e7cf", SOFT = "#4d6b66", JADE = "#2b8474", DEEP = "#185a50", GOLD = "#f2b63c", PLUM = "#8a3a78";
const GOOD = "#17704a", WARN = "#a83c0c";
const LANE = { A: "#c94a1c", B: "#22488f" }, DASH = { A: [], B: [9, 5] };
const CURVE_DASH = [[], [10, 5], [2.5, 5]];
const easeOut = t => 1 - (1 - t) ** 3;
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const inside = (p, r, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
const circled = n => "①②③"[n - 1];

// ---------- drawing helpers ----------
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
function txt(ctx, text, x, y, { size = 14, weight = 600, color = INK, align = "left", halo, maxW } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  if (maxW) { const w = ctx.measureText(text).width; if (w > maxW) ctx.font = `${weight} ${(size * maxW) / w}px ${FONT}`; }
  ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(2.5, size * 0.3); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const wraps = new Map();
function wrap(ctx, text, w, h, size, min, weight, lh) {
  const key = `${text}|${w}|${h}|${size}|${weight}`;
  const hit = wraps.get(key);
  if (hit) return hit;
  let lines;
  for (; ; size -= 0.5) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    lines = [""];
    for (const word of text.split(" ")) {
      const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (ctx.measureText(next).width > w && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
    }
    if (lines.length * size * lh <= h || size <= min) break;
  }
  if (wraps.size > 300) wraps.clear();
  wraps.set(key, { lines, size });
  return { lines, size };
}
/** Text in a box, set smaller until it fits. The first `lead` letters take another colour. */
function block(ctx, text, x, y, w, h, { size = 16, min = 8.5, weight = 600, color = INK, lh = 1.28, align = "left", lead = 0, leadColor = color } = {}) {
  const t = wrap(ctx, text, w, h, size, min, weight, lh), step = t.size * lh;
  let y1 = y + (h - t.lines.length * step) / 2 + step / 2, left = lead;
  for (const l of t.lines) {
    const x1 = align === "center" ? x + w / 2 : x;
    txt(ctx, l, x1, y1, { size: t.size, weight, color, align });
    if (left > 0) txt(ctx, l.slice(0, left), x1, y1, { size: t.size, weight, color: leadColor, align });
    left -= l.length + 1; y1 += step;
  }
}
function card(ctx, x, y, w, h, r, fill = PAPER, depth = 6) {
  ctx.save(); ctx.shadowColor = "rgba(12,52,48,.3)"; ctx.shadowBlur = depth * 1.8; ctx.shadowOffsetY = depth * 0.6;
  ctx.fillStyle = fill; rr(ctx, x, y, w, h, r); ctx.fill(); ctx.restore();
}

// ---------- layout ----------
let geoNow = null;
function geo(view, s) {
  const { w, h } = view;
  const small = w < 560 || h < 600;
  const pad = small ? 4 : 12;
  const tabH = small ? 25 : 40;
  const bub = { x: pad, y: tabH + (small ? 3 : 8), w: w - 2 * pad, h: small ? 76 : 106 };
  const footH = s.advanced ? (small ? 20 : 30) : small ? 11 : 19;
  const strip = { x: pad, w: w - 2 * pad, h: small ? 50 : 88 };
  strip.y = h - footH - strip.h - (small ? 1 : 4);
  const top = bub.y + bub.h + (small ? 4 : 10), bottom = strip.y - (small ? 4 : 10);
  const lanesW = small ? Math.max(130, w * 0.385) : clamp(w * 0.445, 330, 470);
  const labelH = small ? 24 : 46;
  const baseH = small ? clamp((bottom - top) * 0.28, 54, 90) : clamp((bottom - top) * 0.31, 90, 170);
  const y0 = bottom - labelH - baseH, head = small ? 33 : 74, y100 = top + head;
  const plot = { x: lanesW + (small ? 22 : 40), y: y100, h: y0 - y100 };
  plot.w = w - pad - (small ? 9 : 16) - plot.x;
  const Y = v => y0 - (plot.h * v) / 100, T = span(s), X = t => plot.x + (plot.w * t) / T;
  const cw = (lanesW - pad) / 2;
  const lane = i => ({ x: pad + i * cw, y: top, w: cw - (small ? 1 : 4), h: bottom - top, cx: pad + (i + 0.5) * cw - (small ? 0.5 : 2) });
  const tube = small ? Math.min(44, cw - 14) : Math.min(98, cw * 0.55);
  const lens = { x: lanesW + (small ? 3 : 6), y: y0 + (small ? 16 : 40) };
  lens.w = w - pad - lens.x; lens.h = bottom - lens.y;
  return { w, h, small, pad, tabH, bub, foot: { y: h - footH, h: footH }, strip, top, bottom, lanesW, labelH, baseH, y0, y100, plot, X, Y, T, lane, tube, lens, kf: baseH / 126 };
}
function tabs(s, g) {
  const wide = g.small ? 88 : 0, n = JOB_IDS.length, w = (g.w - wide) / (g.small ? n - 1 : n);
  let x = 0;
  return JOB_IDS.map((id, i) => { const tw = g.small && id === s.job ? wide : w; const t = { kind: "tab", id, n: i + 1, x, y: 0, w: tw, h: g.tabH }; x += tw; return t; });
}
/** The buttons in the speech bubble. */
function bubbleButtons(s, g) {
  if (s._lead > 0) return [];
  const list = actions(s), left = g.bub.x + (g.small ? 6 : 92), gap = g.small ? 4 : 10, h = g.small ? 27 : 38;
  const guessing = list.length === 3;
  const wOf = b => (guessing ? Math.min(g.small ? 200 : 252, (g.bub.x + g.bub.w - 10 - left - 2 * gap) / 3) : (g.small ? 7 : 9.5) * b.label.length + (g.small ? 20 : 34));
  let x = guessing ? left : g.bub.x + g.bub.w - (g.small ? 6 : 12) - list.reduce((q, b) => q + wOf(b) + gap, -gap);
  return list.map(b => { const o = { kind: "act", ...b, x, y: g.bub.y + g.bub.h - h - (g.small ? 4 : 9), w: wOf(b), h }; x += o.w + gap; return o; });
}
function slots(s, g) {
  const list = s.job === "curves" ? [1, 2, 3].map(i => ({ kind: "slot", i })) : toolsOf(s).map(id => ({ kind: "tool", id }));
  const gap = g.small ? 3 : 9, w = Math.min(g.small ? 116 : s.job === "curves" ? 240 : 150, (g.strip.w - gap * (list.length - 1)) / list.length);
  const x0 = g.w / 2 - (w * list.length + gap * (list.length - 1)) / 2;
  return list.map((it, i) => ({ ...it, x: x0 + i * (w + gap), y: g.strip.y, w, h: g.strip.h }));
}
const cups3 = (s, g) => CURVES[s.set].cups.map((c, i) => { const h = (g.bottom - g.top) / 3; return { kind: "cup", i, c, x: g.pad, y: g.top + i * h, w: g.lanesW - g.pad - 2, h: h - (g.small ? 3 : 8) }; });
const lensBox = (s, g) => (g.small && s._big ? { x: g.lens.x, y: g.top, w: g.lens.w, h: g.bottom - g.top } : g.lens);
/** Buttons of the lens. On a small stage a tap on it first enlarges it over the graph. */
function lensTabs(s, g) {
  const L = lensBox(s, g);
  if (!g.small) return [{ kind: "lens", id: "lens", x: L.x + L.w - 150, y: L.y + 7, w: 142, h: 28 }];
  if (!s._big) return [{ kind: "big", id: "big", ...L }];
  return [{ kind: "lens", id: "lens", x: L.x + 6, y: L.y + 5, w: L.w - 48, h: 26 }, { kind: "big", id: "big", x: L.x + L.w - 38, y: L.y + 5, w: 32, h: 26 }, { kind: "none", id: "none", ...L }];
}
/** A place on curve f where it is easy to tell from the curves in `rest`, and away from the labels in `tags`. */
function clearSpot(g, f, rest, tags) {
  let best = null;
  for (let q = 0.02; q < 0.97; q += 0.01) {
    const t = q * g.T, x = g.X(t), y = g.Y(f(t));
    let gap = 60;
    for (const o of rest) for (const d of [-0.03, -0.015, 0, 0.015, 0.03]) gap = Math.min(gap, Math.hypot(d * g.plot.w, g.Y(o(Math.max(0, t + d * g.T))) - y));
    const free = Math.min(g.small ? 30 : 55, ...tags.map(k => Math.hypot(k.x - x, k.y - y)));
    const score = 3 * Math.min(gap, g.small ? 13 : 24) + free;
    if (!best || score > best.score + 0.5) best = { x, y, score, gap };
  }
  return best;
}
/** The numbers of the three sketched curves. */
function ghostTags(s, g) {
  if (!stepOf(s).ghosts || s.guess || s.phase !== "ready") return [];
  const key = `${s.job}${s.step}|${g.w}x${g.h}|${g.T}`;
  if (s._gt?.key === key) return s._gt.tags;
  const r = g.small ? 9.5 : 14, tags = [], f = [0, 1, 2].map(i => t => ghost(s, i, t));
  for (const i of [0, 1, 2]) { const at = clearSpot(g, f[i], f.filter((_, j) => j !== i), tags); tags.push({ kind: "act", id: `g${i + 1}`, guess: i + 1, x: at.x, y: Math.min(at.y, g.y0 - r - 1), r }); }
  s._gt = { key, tags };
  return tags;
}
/** The things whose curves, flasks and lenses are shown. */
const cells = s => (isRace(s) ? ["A", "B"].map(id => ({ id, c: cup(s, id), name: NAMES[id], color: LANE[id], dash: DASH[id] })) : CURVES[s.set].cups.map((c, i) => ({ id: CUPS[i], c, name: `Cốc ${CUPS[i]}`, color: INK, dash: [] })));
/** Curve already known before this race: the goat's trial run (and both, when they only have to wait). */
const known = (s, id) => s.phase === "ready" && isRace(s) && ((id === "A" && !stepOf(s).both) || (s.job === "cat" && s.step === 1));

// ---------- the learner's actions ----------
function wake(s) {
  if (s._clock != null) return;
  s._clock = 0; s._lens = {}; s._pass = {}; s._told = {};
  s._v = Object.fromEntries(["A", "B"].map(id => [id, isRace(s) ? target(s, id) : 0]));
}
const target = (s, id) => (known(s, id) ? reading(cup(s, id), span(s)) : s.phase === "ready" ? 0 : run(cup(s, id)).volume(now(s)));
const say = (s, text, x, y) => { s._say = { text, x, y, t: 3.4 }; };
function praise(s, api) { // the guess is settled now
  const key = s.job + s.step;
  if (s._told[key] || !s.guess || s.guess !== rightAnswer(s)) return;
  s._told[key] = true;
  api.emit("prediction-correct", { job: JOB_IDS.indexOf(s.job) + 1, step: s.step + 1 }, "goal");
}
function achieved(s, api) {
  if (!settle(s)) return;
  praise(s, api);
  s._party = { t: 0, big: jobDone(s) };
  if (jobDone(s) && !(s.won & jobBit(s))) { s.won |= jobBit(s); api.emit("mission-done", { mission: JOB_IDS.indexOf(s.job) + 1 }, "goal"); }
}
function finish(s, api) {
  s.look = 1; s.phase = "done"; s._lead = 0;
  s._prev = { A: cup(s, "A"), B: cup(s, "B") }; // drawn faintly while the next race is prepared
  if (s._mine) {
    s._mine = false;
    const [a, b] = ["A", "B"].map(id => run(cup(s, id))), T = span(s);
    api.emit("race-finished", { volumeA: +a.volume(T).toFixed(1), volumeB: +b.volume(T).toFixed(1), timeA: a.tDone <= T ? +a.tDone.toFixed(1) : 0, timeB: b.tDone <= T ? +b.tDone.toFixed(1) : 0, factors: differs(cup(s, "A"), cup(s, "B")).length }, "result");
    achieved(s, api);
  } else settle(s);
  api.sync();
}
function openJob(s, api, job, step = 0) {
  begin(s, job, step);
  s._mine = false; s._lead = 0; s._fx = s._say = s._party = s._prev = null; s._lens = {}; s._pass = {};
  api.sync();
}
function press(s, api, b) {
  wake(s);
  if (b.kind === "tab") { if (b.id !== s.job) { openJob(s, api, b.id); api.emit("param", { key: "job", value: s.job }, "param"); } return; }
  if (b.kind === "none") return;
  if (b.kind === "big") { s._big = !s._big; return; }
  if (b.kind === "lens") { s.lens = s.lens === "hits" ? "pass" : "hits"; api.sync(); api.emit("param", { key: "lens", value: s.lens }, "param"); return; }
  if (b.guess) {
    if (!guess(s, b.guess)) return;
    s._say = null;
    api.emit("guessed", { job: JOB_IDS.indexOf(s.job) + 1, step: s.step + 1, option: b.guess }, "action");
    if (stepOf(s).why) achieved(s, api);
    if (s.job === "fair") praise(s, api);
  } else if (b.id === "start") {
    if (!start(s)) return;
    s._mine = true; s._lead = 0.9; s._lens = {}; s._pass = {};
    api.emit("race-started", { factors: differs(cup(s, "A"), cup(s, "B")).length }, "action");
  } else if (b.id === "skip") finish(s, api);
  else if (b.id === "weigh") {
    s.weighed = true; s._weigh = 0;
    api.emit("catalyst-weighed", { before: s.kB, after: s.kB }, "result");
    achieved(s, api);
  } else if (b.id === "next") { openJob(s, api, s.job, s.step + 1); api.emit("next-step", { job: JOB_IDS.indexOf(s.job) + 1, step: s.step + 1 }, "action"); }
  else if (b.id === "job") { openJob(s, api, JOB_IDS[JOB_IDS.indexOf(s.job) + 1]); api.emit("next-step", { job: JOB_IDS.indexOf(s.job) + 1, step: 1 }, "action"); }
  else if (b.id === "clear") { s.p1 = s.p2 = s.p3 = 0; api.emit("curves-cleared", {}, "action"); }
  else if (b.id === "set") { s.set = (s.set + 1) % CURVES.length; openJob(s, api, "curves"); api.emit("next-step", { job: 6, step: 1 }, "action"); }
  else if (b.id === "lock") {
    const r = ruler(s), c = readCup(s);
    api.emit("rate-read", { from: +r.t1.toFixed(1), to: +r.t2.toFixed(1), rate: +averageRate(c, r.t1, r.t2).toFixed(3) }, "result");
    achieved(s, api);
    s.miss = !s.ok;
  }
  api.sync();
}
const told = {}; // said once per visit
function apply(s, api, tool, lane) {
  const L = geoNow?.lane(lane === "A" ? 0 : 1), x = L?.cx ?? 60, y = geoNow ? geoNow.y0 - 8 : 60;
  const got = useTool(s, tool, lane);
  if (got === "locked") return say(s, "Dê là cốc mốc: giữ nguyên để so sánh. Chỉ đổi cốc của Voọc.", x, y);
  if (got === "guess") return say(s, "Đoán trước đã! Chọn một ô tím ở trên, rồi mới thử.", x, y);
  if (got === "same") return say(s, limitWords(s, tool, lane), x, y);
  s.lane = lane; s._mine = false;
  s._fx = { tool, lane, t: 0 };
  const f = TOOLS[tool].f;
  if ((f === "conc" || f === "cat") && !told.safety) { told.safety = true; say(s, `Ở đây là mô phỏng. ${SAFETY}`, x, y); s._say.t = 5; }
  api.sync();
  api.emit("beaker-changed", { lane: lane === "A" ? 1 : 2, factor: FACTORS.indexOf(f) + 1, value: s[KEY[f] + lane] }, "action");
}
function place(s, api, i, c) {
  if (!assign(s, i, c)) return;
  api.emit("cup-placed", { curve: i, cup: c }, "action");
  if (s.p1 && s.p2 && s.p3) { api.emit("curves-matched", { right: matchedRight(s) }, "result"); achieved(s, api); }
  api.sync();
}

// ---------- scenery, painted once per size ----------
const sheets = {};
function sheet(name, w, h, key, paint) {
  const dpr = Math.min(3, window.devicePixelRatio || 1), k = `${w}x${h}x${dpr}|${key}`;
  if (sheets[name]?.k !== k) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    const q = c.getContext("2d");
    q.scale(dpr, dpr); paint(q);
    sheets[name] = { k, c };
  }
  return sheets[name].c;
}
/** One limestone tower: steep sides, a shaggy green cap, pale streaks where the rock is bare. */
function tower(ctx, x, base, w, h, seed, rock, moss, detail) {
  const l = x - w / 2, r = x + w / 2, t = base - h, j = k => (rnd(seed, k) - 0.5) * w * 0.16;
  const body = new Path2D();
  body.moveTo(l - w * 0.12, base);
  body.bezierCurveTo(l + w * 0.02, base - h * 0.3, l + j(1), base - h * 0.55, l + w * 0.14, t + h * 0.2);
  body.quadraticCurveTo(l + w * 0.24, t + h * 0.02, l + w * 0.42 + j(2), t);
  body.quadraticCurveTo(l + w * 0.66, t - h * 0.03, r - w * 0.18, t + h * 0.17);
  body.bezierCurveTo(r + j(3), base - h * 0.6, r - w * 0.02, base - h * 0.28, r + w * 0.14, base);
  body.closePath();
  ctx.save();
  ctx.shadowColor = "rgba(10,60,54,.28)"; ctx.shadowBlur = 10; ctx.shadowOffsetX = 2; ctx.shadowOffsetY = -1;
  ctx.fillStyle = rock; ctx.fill(body); ctx.restore();
  if (!detail) return;
  ctx.save(); ctx.clip(body);
  ctx.fillStyle = moss;
  for (let i = 0; i < 15; i++) { const a = i / 14; oval(ctx, l + a * w, t + h * (0.03 + 0.55 * Math.abs(a - 0.46) ** 1.5) + rnd(seed, i) * h * 0.06, w * 0.1, h * 0.055); }
  for (let i = 0; i < 8; i++) oval(ctx, l + rnd(seed, i + 20) * w, base - rnd(seed, i + 40) * h * 0.55, w * 0.09, h * 0.03);
  ctx.strokeStyle = "rgba(255,250,235,.5)"; ctx.lineCap = "round";
  for (let i = 0; i < 9; i++) { const px = l + w * (0.12 + 0.76 * rnd(seed, i + 60)), py = t + h * (0.25 + 0.4 * rnd(seed, i + 80)); ctx.lineWidth = 1 + 2 * rnd(seed, i); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + j(i) * 0.3, py + h * (0.08 + 0.14 * rnd(seed, i + 9))); ctx.stroke(); }
  ctx.restore();
}
function paintWorld(ctx, g) {
  const { w, h, small } = g, sea = g.bottom - g.baseH * 0.62 - g.labelH * 0.4, H = sea;
  ctx.fillStyle = grad(ctx, 0, sea, "#8fd0c8", "#cdeadb", "#fdf0d3"); ctx.fillRect(0, 0, w, sea + 2);
  const sun = { x: w * 0.23, y: g.top + H * 0.13, r: small ? 17 : 44 };
  ctx.fillStyle = "rgba(255,247,214,.55)"; oval(ctx, sun.x, sun.y, sun.r * 1.5); ctx.fillStyle = "#fff6d2"; oval(ctx, sun.x, sun.y, sun.r);
  const row = (n, hh, ww, rock, moss, seed, off, detail) => { for (let i = 0; i < n; i++) tower(ctx, ((i + 0.5 + (rnd(seed, i) - 0.5) * 0.5) / n) * w * 1.1 - w * 0.05 + off, sea + 3, ww * (0.75 + rnd(seed, i + 5) * 0.6), hh * (0.55 + rnd(seed, i + 9) * 0.5), seed + i, rock, moss, detail); };
  const mist = a => { ctx.fillStyle = grad(ctx, sea - H * 0.3, sea, "rgba(253,243,220,0)", `rgba(253,243,220,${a})`); ctx.fillRect(0, sea - H * 0.3, w, H * 0.3 + 1); };
  const u = Math.min(w, h * 1.1);
  row(8, H * 0.62, u * 0.15, "#a5d3c8", "", 3, 0, false); mist(0.75);
  row(6, H * 0.55, u * 0.17, "#74b6a8", "#5ba595", 17, w * 0.03, true); mist(0.6);
  row(4, H * 0.42, u * 0.2, "#4f9c8c", "#35806f", 31, -w * 0.04, true); mist(0.35);
  // the river
  ctx.fillStyle = grad(ctx, sea, h, "#8fcdbb", "#3f9384"); ctx.fillRect(0, sea, w, h - sea);
  ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.lineCap = "round";
  for (let i = 0; i < 26; i++) { const y = sea + 5 + rnd(i, 4) ** 1.4 * (g.bottom - sea), x = rnd(i, 7) * w; ctx.lineWidth = 1 + 1.5 * rnd(i, 8); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (12 + 40 * rnd(i, 9)) * (small ? 0.5 : 1), y); ctx.stroke(); }
  // the bamboo raft the beakers stand on
  const ry = g.bottom - g.labelH - (small ? 5 : 11), rh = g.strip.y + g.strip.h - ry + 6;
  ctx.save(); ctx.shadowColor = "rgba(8,50,46,.4)"; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3; ctx.fillStyle = "#b98848"; ctx.fillRect(-10, ry, w + 20, rh); ctx.restore();
  const pole = small ? 8 : 15;
  for (let y = ry, i = 0; y < ry + rh; y += pole, i++) {
    ctx.fillStyle = grad(ctx, y, y + pole, "#e8c480", "#d3a45b", "#a97a3c"); ctx.fillRect(0, y, w, pole - 1);
    for (let x = ((i * 0.618) % 1) * (small ? 260 : 520); x < w; x += small ? 260 : 520) { ctx.fillStyle = "rgba(120,78,30,.35)"; ctx.fillRect(x, y, small ? 1 : 2, pole - 1); ctx.fillStyle = "rgba(255,240,200,.5)"; ctx.fillRect(x + (small ? 1 : 2), y, small ? 1 : 2.5, pole - 1); }
  }
}

// ---------- the racers: front view, origin between the feet, about 60 units tall ----------
function goggles(ctx, y, color, happy, blink) {
  line(ctx, color, 3.4, -13, y - 1, 13, y - 1);
  for (const k of [-1, 1]) {
    ctx.fillStyle = color; oval(ctx, k * 5.7, y, 6.1, 5.7);
    ctx.fillStyle = "#e9f7f5"; oval(ctx, k * 5.7, y, 4.5, 4.1);
    ctx.fillStyle = "#17262a"; ctx.strokeStyle = "#17262a"; ctx.lineWidth = 1.5;
    if (happy || blink) { ctx.beginPath(); ctx.arc(k * 5.7, y + 1.4, 2.4, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else { oval(ctx, k * 5.4, y + 0.3, 2.1, 2.4); ctx.fillStyle = "#fff"; oval(ctx, k * 5.4 + 0.8, y - 0.7, 0.8); }
  }
}
function scarf(ctx, y, color, clock) {
  ctx.fillStyle = color; rr(ctx, -10.5, y, 21, 5.4, 2.7); ctx.fill();
  const f = Math.sin(clock * 5) * 1.6;
  poly(ctx, 6, y + 3, 12, y + 3, 17 + f, y + 14, 10 + f, y + 15);
}
function drawGoat(ctx, clock, happy) {
  const blink = clock % 4.3 < 0.12;
  for (const x of [-10, 10]) { ctx.fillStyle = "#efe4cf"; rr(ctx, x - 4, -14, 8, 13, 3); ctx.fill(); ctx.fillStyle = "#4a3b33"; rr(ctx, x - 4.4, -4, 8.8, 4.4, 1.6); ctx.fill(); }
  ctx.fillStyle = "#fbf3e2"; for (const [x, y, a] of [[0, -20, 16], [-10, -17, 8], [10, -17, 8], [-7, -28, 8], [7, -28, 8]]) oval(ctx, x, y, a, a * 0.76);
  const arm = happy ? -40 : -20;
  for (const k of [-1, 1]) { line(ctx, "#efe4cf", 5.6, k * 11, -27, k * 19, happy ? -33 : -24, k * 20, arm); ctx.fillStyle = "#4a3b33"; oval(ctx, k * 20, arm, 3.2); }
  scarf(ctx, -34, LANE.A, clock);
  for (const k of [-1, 1]) { // horns, then ears
    ctx.fillStyle = "#9b7650"; ctx.beginPath(); ctx.moveTo(k * 3, -55); ctx.bezierCurveTo(k * 6, -70, k * 17, -71, k * 18, -58); ctx.bezierCurveTo(k * 14, -65, k * 10, -62, k * 9.5, -52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e9dcc3"; oval(ctx, k * 15.5, -46, 6.6, 3.2, k * 0.35); ctx.fillStyle = "#eab6a2"; oval(ctx, k * 15.5, -45.7, 4, 1.7, k * 0.35);
  }
  ctx.fillStyle = "#fffaf0"; oval(ctx, 0, -44.5, 12.2, 12.5); ctx.fillStyle = "#f3e4cb"; oval(ctx, 0, -37, 7.4, 5.6);
  ctx.fillStyle = "#efe4cf"; poly(ctx, -3.6, -33, 3.6, -33, 0.6, -24);
  ctx.fillStyle = "#d98a78"; oval(ctx, 0, -39.4, 2.6, 1.6);
  line(ctx, "#5b4038", 1.3, -3, -35.4, 0, happy ? -32 : -34, 3, -35.4);
  goggles(ctx, -48, LANE.A, happy, blink);
}
function drawLangur(ctx, clock, happy) {
  const blink = (clock + 1.7) % 4.9 < 0.12, sway = Math.sin(clock * 1.8) * 3;
  ctx.strokeStyle = "#2b2b33"; ctx.lineWidth = 4.4; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(9, -10); ctx.bezierCurveTo(26, -4, 27 + sway, -26, 20 + sway, -31); ctx.stroke();
  for (const x of [-8, 8]) { ctx.fillStyle = "#2b2b33"; rr(ctx, x - 4.6, -13, 9.2, 13, 4); ctx.fill(); }
  ctx.fillStyle = "#33333c"; oval(ctx, 0, -24, 13, 14);
  ctx.fillStyle = "#fdf8ec"; ctx.beginPath(); ctx.moveTo(-13.4, -20); ctx.quadraticCurveTo(0, -14, 13.4, -20); ctx.lineTo(13, -8); ctx.quadraticCurveTo(0, -3, -13, -8); ctx.closePath(); ctx.fill(); // its white "shorts"
  const arm = happy ? -42 : -17;
  for (const k of [-1, 1]) { line(ctx, "#2b2b33", 5.2, k * 11, -30, k * 20, happy ? -34 : -26, k * 19, arm); ctx.fillStyle = "#4a4a55"; oval(ctx, k * 19, arm, 3); }
  scarf(ctx, -36, "#4f86d8", clock);
  ctx.fillStyle = "#2b2b33"; ctx.beginPath(); ctx.moveTo(-8, -56); ctx.quadraticCurveTo(-1, -60, 2, -71); ctx.quadraticCurveTo(7, -61, 9, -55); ctx.closePath(); ctx.fill(); // crest
  for (const k of [-1, 1]) { ctx.fillStyle = "#2b2b33"; oval(ctx, k * 13, -48, 4.4); }
  ctx.fillStyle = "#2b2b33"; oval(ctx, 0, -48, 12.6, 11.8);
  for (const k of [-1, 1]) { ctx.fillStyle = "#fdf8ec"; ctx.beginPath(); ctx.moveTo(k * 5, -44); ctx.quadraticCurveTo(k * 16, -49, k * 15.4, -38); ctx.quadraticCurveTo(k * 10, -34, k * 4, -36); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = "#4a4a55"; oval(ctx, 0, -41, 6.6, 5.4);
  line(ctx, "#f2dccb", 1.3, -3, -39.4, 0, happy ? -35.6 : -38, 3, -39.4);
  goggles(ctx, -50, "#4f86d8", happy, blink);
}
/** The referee: a stork in a leaf hat. Origin at the neck. */
function drawStork(ctx, clock, talk) {
  const tap = talk ? Math.abs(Math.sin(clock * 7)) * 4 : 0;
  ctx.fillStyle = "#24343a"; oval(ctx, -7, 22, 27, 14, 0.1);
  ctx.fillStyle = "#fffdf6"; oval(ctx, 0, 16, 23, 13); ctx.beginPath(); ctx.moveTo(-9, 14); ctx.quadraticCurveTo(-10, -8, -5, -20); ctx.lineTo(10, -20); ctx.quadraticCurveTo(12, -4, 15, 14); ctx.closePath(); ctx.fill();
  oval(ctx, 3, -24, 13, 12);
  ctx.fillStyle = "#e8792b"; poly(ctx, 12, -28, 46, -17 - tap * 0.3, 12, -21); ctx.fillStyle = "#cf5f18"; poly(ctx, 12, -21.5, 43, -15 + tap, 11, -17);
  ctx.fillStyle = "#17262a"; oval(ctx, 7, -26, 2.7, 3); ctx.fillStyle = "#fff"; oval(ctx, 7.9, -27, 0.9);
  ctx.fillStyle = "#e9c67c"; ctx.beginPath(); ctx.moveTo(-20, -30); ctx.lineTo(2, -51); ctx.lineTo(24, -31); ctx.quadraticCurveTo(2, -25, -20, -30); ctx.fill();
  for (const x of [-11, -4, 3, 10, 16]) line(ctx, "rgba(140,95,35,.55)", 0.9, 2, -50, x, -29);
  line(ctx, "#c94a1c", 2, -7, -29, 0, -13, 13, -20);
}

// ---------- stone, flask, bath ----------
const CUBE = { 0: [[0, 0, 22]], 1: [[-11, 0, 11.5], [0, 0, 11.5], [11, 0, 11.5], [-5.6, -11, 11.5], [5.4, -11, 11.5], [0, -21, 11]] };
function cubeAt(ctx, x, y, a) { // y at its foot
  ctx.fillStyle = "#d9d0ba"; ctx.fillRect(x - a / 2, y - a, a, a);
  ctx.fillStyle = "#f8f3e4"; poly(ctx, x - a / 2, y - a, x - a * 0.22, y - a * 1.28, x + a * 0.78, y - a * 1.28, x + a / 2, y - a);
  ctx.fillStyle = "#b6ab90"; poly(ctx, x + a / 2, y - a, x + a * 0.78, y - a * 1.28, x + a * 0.78, y - a * 0.28, x + a / 2, y);
  if (a > 9) { line(ctx, "rgba(120,110,85,.5)", 0.9, x - a * 0.3, y - a * 0.7, x - a * 0.05, y - a * 0.5, x + a * 0.2, y - a * 0.62); }
}
/** A heap of the stone that is left (0 to 1). */
function heap(ctx, c, left = 1) {
  const q = Math.cbrt(left) * Math.cbrt(c.mass / 0.25);
  if (left < 0.004) return;
  if (c.grain < 2) { for (const [x, y, a] of CUBE[c.grain]) cubeAt(ctx, x * q, y * q, a * q); return; }
  const n = c.grain === 2 ? 26 : 70, a = c.grain === 2 ? 5.6 : 2.8;
  if (c.grain === 3) { ctx.fillStyle = "#efe7d3"; ctx.beginPath(); ctx.moveTo(-22 * q, 0); ctx.quadraticCurveTo(0, -24 * q, 22 * q, 0); ctx.fill(); }
  for (let i = 0; i < n; i++) { const v = rnd(i, 3), u = (rnd(i, 1) - 0.5) * 2 * (1 - v * 0.8); cubeAt(ctx, u * 20 * q, (-v * 14 - 0.2) * q, a * q); }
}
const FLASK = "M-13 0 L-13 10 C-14 20 -53 62 -54 98 Q-54 112 -42 112 L42 112 Q54 112 54 98 C53 62 14 20 13 10 L13 0 Z";
let flaskPath = null;
/** Flask in its water bath, 126 units high, origin at the middle of its mouth. */
function drawFlask(ctx, c, { t = 0, dry = false, clock = 0, drop = 1, bath = true } = {}) {
  flaskPath ??= new Path2D(FLASK);
  const r = run(c), left = dry ? 1 : r.solid(t), hot = c.temp >= 45, cold = c.temp <= 15;
  const fizz = dry || drop < 1 ? 0 : clamp(r.rate(t) / 1.6, 0, 1) ** 0.5;
  if (bath) { // back wall of the basin
    ctx.fillStyle = "rgba(255,250,240,.5)"; rr(ctx, -66, 62, 132, 60, 8); ctx.fill();
    const water = hot ? ["#f7b79b", "#e98a6a"] : cold ? ["#c5e6f7", "#86bfe3"] : ["#c9ebe4", "#8fcfc3"];
    ctx.fillStyle = grad(ctx, 72, 122, ...water); rr(ctx, -63, 72, 126, 48, [2, 2, 7, 7]); ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fill(flaskPath);
  ctx.save(); ctx.clip(flaskPath);
  ctx.fillStyle = c.rxn === "perox" ? "rgba(196,224,240,.85)" : `rgba(246,226,140,${0.35 + 0.28 * Math.sqrt(c.conc / 2)})`; ctx.fillRect(-60, 64, 120, 52);
  ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(-60, 62, 120, 2);
  if (c.rxn === "stone") {
    if (drop <= 0) { line(ctx, "#8a5a2b", 1.5, -20, 57, -9, 2); line(ctx, "#8a5a2b", 1.5, 20, 57, 9, 2); ctx.fillStyle = "#b57f41"; rr(ctx, -23, 55, 46, 4.5, 2); ctx.fill(); } // the swing it sits on
    if (drop < 1) { // the stone hangs over the acid, or is falling in
      const e = drop <= 0 ? 0 : drop * drop;
      at(ctx, 0, 55 + e * 56, 1.05, () => heap(ctx, c));
    } else at(ctx, 0, 111, 1.05, () => heap(ctx, c, left));
  } else if (c.cat > 0 && drop <= 0) { // the powder waits on the same swing
    line(ctx, "#8a5a2b", 1.5, -20, 50, -9, 2); line(ctx, "#8a5a2b", 1.5, 20, 50, 9, 2);
    ctx.fillStyle = "#2c2528"; ctx.beginPath(); ctx.moveTo(-16, 49); ctx.quadraticCurveTo(0, 49 - 60 * c.cat - 6, 16, 49); ctx.fill(); ctx.fillStyle = "#b57f41"; rr(ctx, -23, 48, 46, 4.5, 2); ctx.fill();
  } else if (c.cat > 0) for (let i = 0; i < Math.round(c.cat / 0.2) * 26; i++) {
    const v = rnd(i, 3); ctx.fillStyle = "#2c2528"; const y = drop < 1 ? 50 - v * 14 + 62 * drop * drop : 110 - v * 9; oval(ctx, (rnd(i, 1) - 0.5) * 74 * (1 - v * 0.6), Math.min(110, y), 2.4, 2);
  }
  for (let i = 0; i < 34 * fizz; i++) { // bubbles
    const p = (clock * (0.5 + rnd(i, 5) * 0.7) + rnd(i, 6)) % 1, x = (rnd(i, 7) - 0.5) * 70 * (1 - p * 0.25) + Math.sin(clock * 5 + i) * 2;
    ctx.fillStyle = "rgba(255,255,255,.9)"; oval(ctx, x, 109 - p * 46, 1.5 + rnd(i, 8) * 2.6);
  }
  if (fizz > 0.25) for (let i = 0; i < 12; i++) { ctx.fillStyle = "rgba(255,255,255,.85)"; oval(ctx, -34 + i * 6.2, 62 + Math.sin(clock * 6 + i * 2), 3 + 2 * fizz); }
  ctx.restore();
  ctx.strokeStyle = "rgba(24,80,74,.75)"; ctx.lineWidth = 2.2; ctx.stroke(flaskPath);
  line(ctx, "rgba(255,255,255,.95)", 3, -44, 92, -40, 66, -22, 38);
  if (!bath) return;
  ctx.fillStyle = hot ? "rgba(233,120,80,.22)" : cold ? "rgba(120,180,225,.25)" : "rgba(120,200,185,.2)"; rr(ctx, -63, 78, 126, 42, [2, 2, 7, 7]); ctx.fill();
  if (cold) for (let i = 0; i < (c.temp <= 5 ? 6 : 3); i++) { const x = [-53, 44, 55, -40, 34, -58][i], y = 77 + Math.sin(clock * 1.6 + i) * 1.4; at(ctx, x, y, 1, () => { ctx.fillStyle = "rgba(255,255,255,.92)"; rr(ctx, -6, -6, 12, 12, 3); ctx.fill(); ctx.strokeStyle = "#7fb2d6"; ctx.lineWidth = 1.2; ctx.stroke(); }, 0.3 + i); }
  if (hot) for (const [i, x] of [-56, 56].entries()) { const p = (clock * 0.45 + i * 0.5) % 1; ctx.globalAlpha = 0.75 * (1 - p); line(ctx, "#fff", 3.4, x, 66 - p * 30, x + 7 * Math.sin(p * 6 + i), 56 - p * 30, x, 46 - p * 30); ctx.globalAlpha = 1; }
  ctx.strokeStyle = "rgba(24,80,74,.55)"; ctx.lineWidth = 2; rr(ctx, -66, 62, 132, 60, 8); ctx.stroke();
}

// ---------- one lane: beaker, glass lift, racer ----------
function drawLane(ctx, s, g, i) {
  const id = i ? "B" : "A", L = g.lane(i), c = cup(s, id), cx = L.cx, small = g.small, t = now(s), color = LANE[id];
  const drop = s.phase === "ready" ? (known(s, id) ? 1 : 0) : s._lead > 0 ? clamp(1.4 - s._lead / 0.55, 0.001, 1) : 1;
  const tIn = known(s, id) ? span(s) : t, v = s._v[id];
  const picked = s.lane === id && !!stepOf(s).both, hot = s._over === id && s._drag?.tool;
  if (hot || picked) {
    ctx.save(); ctx.strokeStyle = hot ? GOLD : color; ctx.lineWidth = small ? 2 : 3; if (!hot) ctx.setLineDash([6, 5]);
    ctx.fillStyle = hot ? "rgba(255,240,190,.45)" : "rgba(255,250,240,.2)"; rr(ctx, L.x + 1, g.y100 - (small ? 20 : 48), L.w - 2, g.bottom - g.y100 + (small ? 20 : 48), 10); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  // the glass lift
  const w = g.tube, x = cx - w / 2, yTop = g.y100 - (small ? 3 : 8), yP = g.Y(v);
  ctx.fillStyle = "rgba(255,255,255,.42)"; ctx.fillRect(x, yTop, w, g.y0 - yTop);
  ctx.fillStyle = c.rxn === "perox" ? "rgba(178,214,240,.55)" : "rgba(226,232,210,.75)"; ctx.fillRect(x, yP, w, g.y0 - yP);
  const n = Math.floor(v / (small ? 6 : 3)); // gas
  for (let k = 0; k < n; k++) {
    const px = x + 5 + (w - 10) * ((rnd(k, 1) + s._clock * 0.12 * (rnd(k, 2) + 0.4)) % 1), py = yP + 5 + (g.y0 - yP - 8) * ((rnd(k, 3) + s._clock * 0.1 * (rnd(k, 4) + 0.3)) % 1);
    ctx.fillStyle = "rgba(70,110,104,.5)"; oval(ctx, px, py, small ? 1.1 : 2);
  }
  if (!small && g.y0 - yP > 34) txt(ctx, c.rxn === "perox" ? "O₂" : "CO₂", cx, (g.y0 + yP) / 2, { size: 17, weight: 800, color: SOFT, align: "center", halo: "rgba(255,255,255,.7)" });
  // gas pipe from the flask
  ctx.fillStyle = "rgba(255,255,255,.65)"; ctx.fillRect(cx - 13 * g.kf, g.y0 - 1, 26 * g.kf, 5 * g.kf);
  at(ctx, cx, g.y0 + 2 * g.kf, g.kf, () => drawFlask(ctx, c, { t: tIn, dry: s.phase === "ready" && !known(s, id), clock: s._clock + i, drop }));
  // plunger and racer
  const bob = s._hop?.[id] > 0 ? Math.abs(Math.sin(s._hop[id] * 9)) * (small ? 4 : 9) * Math.min(1, s._hop[id]) : 0;
  ctx.fillStyle = "#3d4f50"; rr(ctx, x + 1, yP - (small ? 2.5 : 5), w - 2, small ? 5 : 10, 2); ctx.fill();
  ctx.fillStyle = "#d9a55c"; rr(ctx, x + 2, yP - (small ? 5 : 11), w - 4, small ? 3 : 7, 2); ctx.fill();
  const done = s.phase === "done" && t >= run(c).tDone;
  at(ctx, cx, yP - (small ? 5 : 11) - bob, Math.min(w / 60, small ? 0.6 : 1.25), () => (id === "A" ? drawGoat : drawLangur)(ctx, s._clock, done || (known(s, id) && v > 5)));
  // front of the glass
  line(ctx, "rgba(24,80,74,.7)", small ? 1.5 : 2.4, x, yTop, x, g.y0, x + w, g.y0, x + w, yTop);
  line(ctx, "rgba(255,255,255,.75)", small ? 1.5 : 4, x + w * 0.1, yTop + 6, x + w * 0.1, g.y0 - 5);
  for (let q = 0; q <= 100; q += 10) line(ctx, "rgba(24,80,74,.6)", small ? 0.8 : 1.4, x + w, g.Y(q), x + w - (q % 20 ? 0.1 : 0.2) * w, g.Y(q));
  // what is in the beaker: what differs is boxed, not only coloured
  const other = cup(s, id === "A" ? "B" : "A"), diff = differs(c, other), y = g.bottom - g.labelH;
  const facts = c.rxn === "perox" ? [["cat", `${vn(c.cat, 1)} g MnO₂`], ["temp", show("temp", c.temp)], ["", small ? "H₂O₂ 0,5 mol/L" : "10 mL H₂O₂ 0,5 mol/L"]] : [["grain", c.grain === 3 ? "512 mảnh" : grainWords(c.grain)], ["temp", show("temp", c.temp)], ["conc", show("conc", c.conc)], ["mass", show("mass", c.mass)]];
  card(ctx, L.x + 1, y, L.w - 2, g.labelH - (small ? 1 : 3), small ? 4 : 8, PAPER, small ? 2 : 4);
  ctx.fillStyle = color; rr(ctx, L.x + 1, y, small ? 3 : 6, g.labelH - (small ? 1 : 3), [6, 0, 0, 6]); ctx.fill();
  const size = small ? 8.8 : 13, rowH = (g.labelH - (small ? 1 : 3)) / 2, x1 = L.x + (small ? 6 : 13), W = L.w - (small ? 8 : 17);
  facts.forEach(([f, text], k) => {
    const col = k % 2, split = small ? 0.57 : 0.53, fx = x1 + col * W * split, fw = W * (f ? (col ? 1 - split : split) : 1), fy = y + rowH * (Math.floor(k / 2) + 0.5), on = diff.includes(f);
    if (on) { ctx.fillStyle = "#ffe7a6"; rr(ctx, fx - (small ? 1.5 : 3), fy - rowH * 0.42, fw - (small ? 0.5 : 2), rowH * 0.84, 3); ctx.fill(); ctx.strokeStyle = "#b98317"; ctx.lineWidth = small ? 0.8 : 1.2; ctx.stroke(); }
    txt(ctx, text, fx + (small ? 0 : 1), fy + 0.5, { size, weight: on ? 800 : 600, maxW: fw - (small ? 3 : 7) });
  });
  // name, and the time when it stopped
  const shown = s.phase === "ready" && !known(s, id) ? null : reading(c, tIn);
  const tag = known(s, id) || done ? (run(c).tDone <= span(s) ? `${ml(reading(c, tIn))}, ${secs(run(c).tDone)}` : ml(reading(c, tIn))) : shown != null ? ml(shown) : NAMES[id];
  const ty = small ? g.y100 - (v > 78 ? 26 : 26) : g.top + 13;
  txt(ctx, small ? tag : `${NAMES[id]}${tag === NAMES[id] ? "" : `: ${tag}`}`, cx, ty, { size: small ? 9.5 : 16, weight: 800, color, align: "center", halo: "rgba(255,252,240,.92)", maxW: L.w - 2 });
}
/** The scale of cards for the three beakers whose curves have to be recognised. */
function drawCups(ctx, s, g) {
  for (const r of cups3(s, g)) {
    const used = [s.p1, s.p2, s.p3].indexOf(r.i + 1), drag = s._drag?.cup === r.i && s._drag.moved, c = r.c, small = g.small;
    ctx.globalAlpha = drag ? 0.35 : 1;
    card(ctx, r.x, r.y, r.w, r.h, small ? 7 : 13, s._hover === `cup${r.i}` ? "#fff" : PAPER, small ? 3 : 6);
    if (stepOf(s).probe || stepOf(s).why) if (CURVES[s.set].order[readCurve(s) - 1] === r.i) { ctx.strokeStyle = GOLD; ctx.lineWidth = small ? 2 : 3.5; rr(ctx, r.x, r.y, r.w, r.h, small ? 7 : 13); ctx.stroke(); }
    const k = Math.min((r.h - (small ? 6 : 14)) / 126, (r.w * 0.46) / 134);
    at(ctx, r.x + (small ? 4 : 12) + 66 * k, r.y + (r.h - 124 * k) / 2, k, () => drawFlask(ctx, c, stepOf(s).match ? { dry: true, clock: s._clock + r.i, drop: 0 } : { t: now(s), clock: s._clock + r.i }));
    const x = r.x + (small ? 10 : 26) + 132 * k, w = r.x + r.w - x - 3, rows = [grainWords(c.grain), show("mass", c.mass) + " đá", show("temp", c.temp), `${small ? "" : "acid "}${show("conc", c.conc)}`];
    const lh = Math.min(small ? 11.5 : 22, r.h / 5.6);
    txt(ctx, `Cốc ${CUPS[r.i]}`, x, r.y + r.h / 2 - lh * 2.05, { size: small ? 10.5 : 18, weight: 800, color: JADE, maxW: w });
    rows.forEach((q, j) => txt(ctx, q, x, r.y + r.h / 2 + lh * (j - 0.95), { size: small ? 9 : 14.5, maxW: w }));
    if (used >= 0) { ctx.fillStyle = JADE; oval(ctx, r.x + r.w - (small ? 9 : 18), r.y + (small ? 9 : 18), small ? 7.5 : 14); txt(ctx, circled(used + 1), r.x + r.w - (small ? 9 : 18), r.y + (small ? 9.5 : 19), { size: small ? 12 : 22, weight: 700, color: "#fff", align: "center" }); }
    ctx.globalAlpha = 1;
  }
}

// ---------- the graph ----------
function curve(ctx, g, f, t1, t2, color, width, dash, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.lineCap = dash.length ? "butt" : "round"; ctx.setLineDash(dash.map(d => d * (g.small ? 0.7 : 1)));
  ctx.beginPath();
  const N = 220;
  for (let i = 0; i <= N; i++) { const t = t1 + (t2 - t1) * (i / N) ** 1.6; ctx.lineTo(g.X(t), g.Y(f(t))); }
  ctx.stroke(); ctx.restore();
}
function tip(ctx, x, y, id, r) { // round for the goat, square for the langur
  ctx.fillStyle = LANE[id]; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
  ctx.beginPath(); if (id === "A") ctx.arc(x, y, r, 0, TAU); else ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
  ctx.fill(); ctx.stroke();
}
function drawGraph(ctx, s, g) {
  const { plot, small } = g, d = stepOf(s), T = g.T, x0 = g.lanesW + (small ? 1 : 6), t = now(s);
  card(ctx, x0, g.top, g.w - g.pad - x0, g.y0 - g.top + (small ? 14 : 36), small ? 6 : 12, "rgba(255,252,243,.95)", small ? 3 : 7);
  for (let v = 0; v <= 100; v += 20) { // one scale for the glass lifts and the graph
    ctx.strokeStyle = v ? "rgba(24,90,80,.16)" : INK; ctx.lineWidth = v ? 1 : 1.6; ctx.beginPath(); ctx.moveTo(plot.x, g.Y(v)); ctx.lineTo(plot.x + plot.w, g.Y(v)); ctx.stroke();
    txt(ctx, String(v), plot.x - (small ? 3 : 7), g.Y(v), { size: small ? 8.5 : 12.5, color: SOFT, align: "right" });
  }
  line(ctx, INK, 1.6, plot.x, plot.y - (small ? 4 : 8), plot.x, g.y0);
  for (const k of ticks(s)) {
    line(ctx, INK, 1.2, g.X(k.t), g.y0, g.X(k.t), g.y0 + (small ? 2 : 5));
    txt(ctx, k.text, g.X(k.t), g.y0 + (small ? 7.5 : 14), { size: small ? 8.5 : 12.5, color: SOFT, align: k.t >= T ? "right" : "center" });
  }
  if (!small) txt(ctx, `Thời gian (${isWide(s) ? "ngày" : "s"})`, plot.x + plot.w, g.y0 + 28, { size: 11.5, color: SOFT, align: "right" });
  txt(ctx, small ? `mL khí theo ${isWide(s) ? "ngày" : "giây"}` : `Thể tích khí ${s.rxn === "perox" ? "O₂" : "CO₂"} (mL)`, x0 + (small ? 5 : 14), g.top + (small ? 8 : 18), { size: small ? 9.5 : 15, weight: 800 });

  if (isRace(s)) {
    const lx = g.w - g.pad - (small ? 5 : 14), ly = g.top + (small ? 8 : 18), q = small ? 9.5 : 14, step = small ? 47 : 84;
    [["B", 0], ["A", 1]].forEach(([id, i]) => {
      const x = lx - i * (step - (small ? 4 : 8)) - (i ? 0 : 0);
      ctx.font = `800 ${q}px ${FONT}`; const tw = ctx.measureText(NAMES[id]).width;
      txt(ctx, NAMES[id], x, ly, { size: q, weight: 800, color: LANE[id], align: "right" });
      ctx.save(); ctx.strokeStyle = LANE[id]; ctx.lineWidth = small ? 2 : 3.2; ctx.setLineDash(DASH[id].map(v => v * (small ? 0.6 : 0.8))); ctx.beginPath(); ctx.moveTo(x - tw - (small ? 15 : 27), ly); ctx.lineTo(x - tw - 4, ly); ctx.stroke(); ctx.restore();
    });
  }
  ctx.save(); ctx.beginPath(); ctx.rect(plot.x - 6, g.top + (small ? 14 : 28), plot.w + 14, g.y0 - g.top); ctx.clip();
  if (isRace(s)) {
    if (d.ghosts && (!s.guess ? s.phase === "ready" : true)) [0, 1, 2].forEach(i => {
      if (s.guess && s.guess !== i + 1) return;
      const hov = s._hover === `g${i + 1}`;
      curve(ctx, g, v => ghost(s, i, v), 0, T, PLUM, (small ? 1.8 : 3) + (hov ? 1.5 : 0), [3, 4], s.guess ? 0.55 : hov ? 1 : 0.8);
      const spot = s.guess && clearSpot(g, v => ghost(s, i, v), cells(s).map(q => run(q.c).volume), []);
      if (spot && spot.gap < (small ? 8 : 14)) Object.assign(spot, { x: g.X(T * 0.62), y: g.Y(ghost(s, i, T * 0.62)) }); // the sketch was right: it lies on the real curve
      if (spot) txt(ctx, "em đoán", clamp(spot.x, plot.x + (small ? 20 : 30), plot.x + plot.w - 30), spot.y - (small ? 7 : 12), { size: small ? 8.5 : 12.5, weight: 700, color: PLUM, align: "center", halo: PAPER });
    });
    for (const { id, c } of cells(s)) {
      const r = run(c);
      if (known(s, id)) { curve(ctx, g, r.volume, 0, T, LANE[id], small ? 2.2 : 3.6, DASH[id], 0.9); continue; }
      if (s.phase === "ready") { const p = s._prev?.[id]; if (p && p.rxn === c.rxn) curve(ctx, g, run(p).volume, 0, T, LANE[id], small ? 1.2 : 2, [2, 4], 0.45);
        if (p && p.rxn === c.rxn && (id === "B" || !s._prev.B)) txt(ctx, "lần trước", g.X(T * 0.8), g.Y(run(p).volume(T * 0.8)) + (small ? 8 : 13), { size: small ? 8.5 : 12.5, weight: 600, color: LANE[id], align: "center", halo: PAPER });
        continue; }
      const end = s.phase === "run" ? t : T;
      if (end > 0) curve(ctx, g, r.volume, 0, end, LANE[id], small ? 2.6 : 4.2, DASH[id]);
    }
  } else CURVES[s.set].order.forEach((c, i) => {
    const on = s._over === i + 1 || ((d.probe || d.why) && readCurve(s) === i + 1), dim = (d.probe || d.why) && !on;
    curve(ctx, g, run(CURVES[s.set].cups[c]).volume, 0, T, on ? LANE.A : INK, (small ? 2 : 3.2) + (on ? 1.6 : 0), CURVE_DASH[i], dim ? 0.4 : 1);
  });
  ctx.restore();

  if (!isRace(s)) curveTags(s, g).forEach(q => {
    const c = s[`p${q.i}`];
    ctx.fillStyle = s._over === q.i ? LANE.A : INK; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, TAU); ctx.fill(); ctx.stroke();
    txt(ctx, String(q.i), q.x, q.y + 0.5, { size: q.r * 1.25, weight: 800, color: "#fff", align: "center" });
    if (c && !small) txt(ctx, CUPS[c - 1], q.x + q.r + 5, q.y - 11, { size: 15, weight: 800, color: JADE, halo: PAPER });
  });
  // the ruler: how much gas in this slice of time
  if (s.phase === "done" && (s.look < 1 || d.probe)) {
    const r = ruler(s), xa = g.X(r.t1), xb = g.X(r.t2), list = d.probe ? [{ c: readCup(s), color: LANE.A }] : cells(s);
    ctx.fillStyle = "rgba(242,182,60,.28)"; ctx.fillRect(xa, plot.y - 4, xb - xa, plot.h + 4);
    line(ctx, "#b98317", 1.4, xa, plot.y - 4, xa, g.y0); line(ctx, "#b98317", 1.4, xb, plot.y - 4, xb, g.y0);
    for (const { c, color } of list) { const ya = g.Y(run(c).volume(r.t1)), yb = g.Y(run(c).volume(r.t2)); line(ctx, color, 1.3, xa, ya, xb, ya, xb, yb); line(ctx, color, small ? 2 : 3, xa, ya, xb, yb); }
    if (isRace(s)) {
      const text = `${secs(r.t1)} → ${secs(r.t2)}:  ${cells(s).map(q => `${q.name} ${vn(averageRate(q.c, r.t1, r.t2) * (isWide(s) ? 86400 : 1), 2)}`).join(" · ")} mL/${isWide(s) ? "ngày" : "s"}`;
      ctx.font = `700 ${small ? 9 : 13.5}px ${FONT}`; const tw = Math.min(plot.w, ctx.measureText(text).width + 12), tx = clamp((xa + xb) / 2 - tw / 2, plot.x, plot.x + plot.w - tw), th = small ? 13 : 22, tyy = plot.y - (small ? 18 : 34);
      ctx.fillStyle = "#fff3cf"; rr(ctx, tx, tyy, tw, th, 4); ctx.fill(); ctx.strokeStyle = "#b98317"; ctx.lineWidth = 1; ctx.stroke();
      txt(ctx, text, tx + tw / 2, tyy + th / 2 + 0.5, { size: small ? 9 : 13.5, weight: 700, align: "center", maxW: tw - 6 });
    }
  }
  if (s.phase === "done" && (isRace(s) || d.probe)) { // its handle on the axis
    const hx = s.look >= 1 && !d.probe ? plot.x + plot.w - (small ? 6 : 12) : (g.X(ruler(s).t1) + g.X(ruler(s).t2)) / 2, r = small ? 9 : 13, hy = g.y0 - r + 1, wob = d.probe && s.look === 0.4 ? Math.sin(s._clock * 4) * 3 : 0;
    ctx.save(); ctx.shadowColor = "rgba(20,60,55,.35)"; ctx.shadowBlur = 5; ctx.fillStyle = GOLD; oval(ctx, hx + wob, hy, r); ctx.restore();
    ctx.fillStyle = INK; const a = r * 0.4; poly(ctx, hx + wob - a - 2.5, hy, hx + wob - 2, hy - a, hx + wob - 2, hy + a); poly(ctx, hx + wob + a + 2.5, hy, hx + wob + 2, hy - a, hx + wob + 2, hy + a);
    if (s.look >= 1 && !d.probe) txt(ctx, small ? "kéo: xem lại" : "kéo để xem lại từng lúc", hx - r - 4, hy, { size: small ? 8.5 : 12.5, weight: 700, color: "#7d5608", align: "right", halo: PAPER });
  }
  // curve height = plunger height: a level line joins them
  if (isRace(s)) for (const { id, c } of cells(s)) {
    if (s.phase === "ready" && !known(s, id)) continue;
    const tt = known(s, id) ? T : t, y = g.Y(s._v[id]), x = g.X(tt), L = g.lane(id === "A" ? 0 : 1);
    ctx.save(); ctx.globalAlpha = 0.65; ctx.strokeStyle = LANE[id]; ctx.lineWidth = small ? 1 : 1.5; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(L.cx + g.tube / 2 + 2, y + (id === "B" ? 0 : 0)); ctx.lineTo(x, y); ctx.stroke(); ctx.restore();
    if (s.phase !== "done" || s.look < 1) tip(ctx, x, y, id, small ? 3.6 : 6.5);
  }
  for (const q of ghostTags(s, g)) {
    const on = s._hover === q.id;
    ctx.save(); ctx.shadowColor = "rgba(60,20,50,.4)"; ctx.shadowBlur = 5; ctx.fillStyle = on ? "#b04f9a" : PLUM; oval(ctx, q.x, q.y, q.r * (on ? 1.12 : 1)); ctx.restore();
    txt(ctx, String(q.guess), q.x, q.y + 0.5, { size: q.r * 1.3, weight: 800, color: "#fff", align: "center" });
  }
  if (s.phase === "run") { // the clock
    const text = s._lead > 0 ? "Thả đá!" : isWide(s) ? `Ngày ${vn(Math.min(30, t / 86400))}` : `${vn(t, T < 10 ? 1 : 0)} s`;
    const cx = plot.x + plot.w - (small ? 26 : 52), cy = g.y0 - (small ? 17 : 34);
    ctx.fillStyle = INK; rr(ctx, cx - (small ? 26 : 50), cy - (small ? 9 : 17), small ? 52 : 100, small ? 18 : 34, small ? 9 : 17); ctx.fill();
    txt(ctx, s._lead > 0 && s.rxn === "perox" ? "Bắt đầu!" : text, cx, cy + 0.5, { size: small ? 11 : 20, weight: 800, color: "#ffe9a8", align: "center" });
    const speed = clockSpeed(s);
    txt(ctx, small ? `nhanh gấp ${vn(speed)}` : `đồng hồ chạy nhanh gấp ${vn(speed)} lần`, plot.x + plot.w, cy - (small ? 14 : 26), { size: small ? 8 : 11.5, color: SOFT, align: "right", halo: PAPER });
  }
}
function curveTags(s, g) {
  const key = `${s.set}|${g.w}x${g.h}`;
  if (s._ct?.key === key) return s._ct.tags;
  const r = g.small ? 8.5 : 13, tags = [], f = CURVES[s.set].order.map(c => run(CURVES[s.set].cups[c]).volume);
  f.forEach((q, i) => { const at = clearSpot(g, q, f.filter(o => o !== q), tags); tags.push({ i: i + 1, x: at.x, y: Math.min(at.y, g.y0 - r), r }); });
  s._ct = { key, tags };
  return tags;
}
/** Curve under or near the pointer (0 = none): the nearest one, up to 40 px away. */
function curveAt(s, g, p) {
  if (p.x < g.plot.x - 10 || p.x > g.w || p.y < g.top || p.y > g.y0 + 12) return 0;
  let best = 0, least = g.small ? 26 : 44;
  CURVES[s.set].order.forEach((c, i) => {
    const f = run(CURVES[s.set].cups[c]).volume;
    for (let q = 0; q <= 1; q += 0.01) { const d = Math.hypot(g.X(q * g.T) - p.x, g.Y(f(q * g.T)) - p.y); if (d < least) { least = d; best = i + 1; } }
  });
  const tag = curveTags(s, g).find(q => Math.hypot(q.x - p.x, q.y - p.y) < q.r + 6);
  return tag ? tag.i : best;
}

// ---------- the lens: collisions, or the energy pass ----------
function drawLenses(ctx, s, g) {
  const { small } = g, big = small && s._big, lens = lensBox(s, g), list = cells(s), t = now(s);
  card(ctx, lens.x, lens.y, lens.w, lens.h, small ? 6 : 12, big ? "rgb(24,74,68)" : "rgba(24,74,68,.95)", small ? 3 : 7);
  const headH = big ? 34 : small ? 0 : 40, w = lens.w / list.length;
  if (!small) txt(ctx, s.lens === "hits" ? "Chỉ va chạm đủ mạnh, đúng hướng mới phản ứng" : "Đèo năng lượng: đủ sức mới qua được", lens.x + 14, lens.y + 21, { size: 14, weight: 700, color: "#eaf6ee", maxW: lens.w - 174 });
  list.forEach((q, i) => {
    const x = lens.x + i * w, on = isRace(s) || !stepOf(s).match, touching = on && ((s.phase !== "ready" && !(s._lead > 0)) || known(s, q.id)), T = known(s, q.id) ? g.T : on ? t : 0;
    const words = lensWords(s, q, T, touching, small && !big), size = big ? 10.5 : small ? 8.6 : 13, lh = big ? 13 : small ? 10.5 : 17.5;
    const r = big ? Math.min((lens.h - headH - words.length * lh - 14) / 2, w * 0.45) : Math.min((lens.h - headH - (small ? 6 : 12)) / 2, w * (small ? 0.29 : 0.27));
    const cx = big ? x + w / 2 : x + r + (small ? 3 : 10), cy = big ? lens.y + headH + r + 4 : lens.y + headH + (lens.h - headH) / 2 - (small ? 0 : 3), wide = big ? 2 * r : w * 0.54;
    if (s.lens === "hits") drawHits(ctx, s, q, cx, cy, r, T, touching); else drawPass(ctx, s, q, big ? cx - r : x + (small ? 2 : 10), cy - r, wide, 2 * r, T, touching);
    const tx = big ? cx : s.lens === "hits" ? cx + r + (small ? 4 : 10) : x + wide + (small ? 5 : 18), tw = big ? w - 6 : x + w - tx - (small ? 1 : 4);
    const yy = big ? cy + r + lh : cy - ((words.length - 1) * lh) / 2;
    words.forEach((l, k) => txt(ctx, l, tx, yy + k * lh, { size, weight: k ? 500 : 800, color: k ? "#e3f0e8" : "#ffe9a8", maxW: tw, align: big ? "center" : "left" }));
  });
  for (const b of lensTabs(s, g)) {
    if (b.kind === "none") continue;
    if (b.kind === "big" && !big) { ctx.fillStyle = GOLD; oval(ctx, b.x + b.w - 8, b.y + 8, 6.5); line(ctx, INK, 1.4, b.x + b.w - 11, b.y + 8, b.x + b.w - 5, b.y + 8); line(ctx, INK, 1.4, b.x + b.w - 8, b.y + 5, b.x + b.w - 8, b.y + 11); continue; }
    ctx.fillStyle = s._hover === b.id ? "#fff" : SHADE; rr(ctx, b.x, b.y, b.w, b.h, b.h / 2); ctx.fill();
    txt(ctx, b.kind === "big" ? "✕" : s.lens === "hits" ? "⇄ Đèo năng lượng" : "⇄ Va chạm", b.x + b.w / 2, b.y + b.h / 2 + 0.5, { size: small ? 12 : 13, weight: 700, align: "center", color: DEEP });
  }
}
/** Short facts beside a lens; numbers from the model. */
function lensWords(s, q, t, touching, small) {
  if (small) return shortWords(s, q, t, touching);
  const { c } = q, r = run(c), pct = shareWords(c);
  if (!isRace(s)) return stepOf(s).match ? [q.name] : [q.name, `đá ${vn(r.solid(t) * c.mass, 2)} g`, `${vn(r.conc(t), 2)} mol/L`];
  if (!touching) return c.rxn === "perox" ? [q.name, c.cat ? "MnO₂ (đen)" : "chỉ có H₂O₂", "chưa bắt đầu"] : [q.name, "đá và acid", "chưa gặp nhau"];
  if (c.rxn === "perox") return t >= r.tDone ? [q.name, "hết H₂O₂", ...(c.cat ? ["MnO₂ còn đủ"] : [])] : !c.cat ? [q.name, "hiệu quả:", "cực hiếm"] : [q.name, `hiệu quả ${pct}`, "nhờ MnO₂"];
  if (t >= r.tDone) return [q.name, r.limit === "acid" ? "hết acid," : r.limit === "both" ? "hết cả hai," : "hết đá,", "hết va chạm"];
  const x = foldWords, n0 = hits(c, 0, cup(s, "A")), n = hits(c, t, cup(s, "A"));
  return s.lens === "hits" ? [q.name, `va chạm ${x(n)}`, `(lúc đầu ${x(n0)})`, `hiệu quả ${pct}`] : [q.name, `${pct} qua đèo`, c.temp >= 45 ? "nóng: hạt khỏe" : c.temp <= 15 ? "lạnh: hạt yếu" : "còn lại lăn về"];
}
/** The same in two or three short words, for the small lens. */
function shortWords(s, q, t, touching) {
  const { c } = q, r = run(c), pct = shareWords(c);
  if (!isRace(s)) return stepOf(s).match ? [CUPS.includes(q.id) ? q.id : q.name] : [q.id, r.solid(t) < 0.01 ? "hết đá" : r.conc(t) < 0.01 ? "hết acid" : ""];
  if (!touching) return [q.name, "chưa", "gặp nhau"].slice(0, c.rxn === "perox" && !c.cat ? 1 : 3);
  if (t >= r.tDone) return [q.name, { stone: "hết đá", acid: "hết acid", both: "hết cả hai", perox: "hết H₂O₂" }[r.limit]];
  if (c.rxn === "perox") return [q.name, "hiệu quả", c.cat ? pct : "cực hiếm"];
  return s.lens === "hits" ? [q.name, "va chạm", foldWords(hits(c, t, cup(s, "A")))] : [q.name, "qua đèo", pct];
}
function drawHits(ctx, s, q, cx, cy, r, t, touching) {
  const { c } = q, o = s._lens[q.id];
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fillStyle = c.rxn === "perox" ? "#dcebf3" : "#fbf3cf"; ctx.fill(); ctx.clip();
  const px = r / 74;
  if (c.rxn === "stone" || c.cat) for (const b of blocks(c, touching || !isRace(s) ? run(c).solid(t) : 1)) {
    const e = b.e * r, x = cx + b.x * r - e / 2, y = cy + b.y * r - e / 2;
    ctx.fillStyle = c.rxn === "perox" ? "#2c2528" : "#cfc4a8"; ctx.strokeStyle = c.rxn === "perox" ? "#000" : "#8b7f60"; ctx.lineWidth = Math.max(0.7, px); rr(ctx, x, y, e, e, c.rxn === "perox" ? e * 0.3 : Math.min(2, e * 0.1)); ctx.fill(); ctx.stroke();
    if (c.rxn === "stone" && c.grain === 0 && r > 40) txt(ctx, "CaCO₃", cx, cy, { size: 13, weight: 800, color: "#6b6047", align: "center" });
  }
  if (!o) { ctx.restore(); return; }
  for (const m of o.marks) {
    const x = cx + m.x * r, y = cy + m.y * r, a = 1 - m.t / 0.5;
    if (m.good) { ctx.fillStyle = `rgba(232,90,30,${a})`; ctx.beginPath(); for (let k = 0; k < 16; k++) { const R = (k % 2 ? 4.5 : 12) * Math.max(0.55, px) * (0.7 + m.t), an = (k * Math.PI) / 8; ctx.lineTo(x + R * Math.cos(an), y + R * Math.sin(an)); } ctx.closePath(); ctx.fill(); }
    else { ctx.strokeStyle = `rgba(90,90,90,${a * 0.6})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, (2 + 14 * m.t) * Math.max(0.5, px), 0, TAU); ctx.stroke(); }
  }
  for (const b of o.balls) {
    const x = cx + b.x * r, y = cy + b.y * r, R = Math.max(1.9, 4.6 * px);
    if (c.rxn === "perox") { const a = Math.atan2(b.vy, b.vx) * 0.5; for (const k of [-1, 1]) { ctx.fillStyle = "#d8412f"; oval(ctx, x + k * R * 0.75 * Math.cos(a), y + k * R * 0.75 * Math.sin(a), R * 0.85); if (r > 40) { ctx.fillStyle = "#fff"; ctx.strokeStyle = "#7a8a96"; ctx.lineWidth = 0.7; oval(ctx, x + k * R * 1.6 * Math.cos(a + 0.5), y + k * R * 1.6 * Math.sin(a + 0.5), R * 0.45); ctx.stroke(); } } }
    else { ctx.fillStyle = "#d8412f"; oval(ctx, x, y, R); if (r > 40) line(ctx, "#fff", 1.3, x - R * 0.5, y, x + R * 0.5, y), line(ctx, "#fff", 1.3, x, y - R * 0.5, x, y + R * 0.5); }
  }
  for (const b of o.out) { // CO2 or O2 leaving
    const x = cx + b.x * r, y = cy + b.y * r, R = Math.max(1.6, 4 * px);
    ctx.strokeStyle = "rgba(40,90,120,.5)"; ctx.lineWidth = 1; ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.beginPath(); ctx.arc(x, y, R * 2.1, 0, TAU); ctx.fill(); ctx.stroke();
    if (c.rxn === "stone") { ctx.fillStyle = "#c33"; oval(ctx, x - R, y, R * 0.7); oval(ctx, x + R, y, R * 0.7); ctx.fillStyle = "#333"; oval(ctx, x, y, R * 0.75); } else { ctx.fillStyle = "#c33"; oval(ctx, x - R * 0.6, y, R * 0.85); oval(ctx, x + R * 0.6, y, R * 0.85); }
  }
  ctx.restore();
  ctx.strokeStyle = q.color === INK ? GOLD : q.color === LANE.A ? "#f08a55" : "#7fa8ee"; ctx.lineWidth = Math.max(2, r * 0.07); ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
}
const PASS_X = 0.46;
const passHeight = c => (c.rxn === "perox" ? (c.cat ? 0.5 : 0.92) : 0.72);
const ridge = (x, H) => (x < PASS_X ? H * Math.sin((Math.PI / 2) * (x / PASS_X)) ** 2 : -0.12 + (H + 0.12) * Math.cos((Math.PI / 2) * ((x - PASS_X) / (1 - PASS_X))) ** 2);
function drawPass(ctx, s, q, x, y, w, h, t, touching) {
  const { c } = q, H = passHeight(c), px = v => x + 4 + v * (w - 8), py = v => y + h * 0.84 - v * h * 0.76, small = h < 80;
  ctx.save(); rr(ctx, x, y, w, h, small ? 5 : 10); ctx.fillStyle = grad(ctx, y, y + h, "#cfeae2", "#fdf0d3"); ctx.fill(); ctx.clip();
  const trace = H1 => { ctx.beginPath(); for (let i = 0; i <= 40; i++) ctx.lineTo(px(i / 40), py(ridge(i / 40, H1))); };
  if (c.rxn === "perox" && c.cat) { ctx.save(); trace(0.92); ctx.strokeStyle = "rgba(24,90,80,.6)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.4; ctx.stroke(); ctx.restore(); }
  trace(H); ctx.lineTo(px(1) + 6, y + h + 2); ctx.lineTo(px(0) - 6, y + h + 2); ctx.closePath(); ctx.fillStyle = grad(ctx, y, y + h, "#4f9c8c", "#2b7264"); ctx.fill();
  line(ctx, "#143b38", 1.2, px(PASS_X), py(0), px(PASS_X), py(H) + 3); txt(ctx, "Eₐ", px(PASS_X) + 3, py(H * 0.45), { size: small ? 8.5 : 14, weight: 800, color: "#fff" });
  for (const b of s._pass[q.id]?.list ?? []) {
    const p = b.t / b.life, top = b.e >= 1 ? 1 : (2 / Math.PI) * Math.asin(Math.sqrt(b.e)) * PASS_X;
    const xx = b.e >= 1 ? p : top * Math.sin(Math.PI * p), R = small ? 2.4 : 5;
    ctx.fillStyle = b.e >= 1 && xx > PASS_X ? "#ffd75e" : "#d8412f"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1; oval(ctx, px(xx), py(ridge(xx, H)) - R, R); ctx.stroke();
  }
  ctx.restore();
}

// ---------- tools ----------
const TOOL_ART = {
  hammer(ctx) { at(ctx, 0, 0, 1, () => { ctx.fillStyle = "#b07a3e"; rr(ctx, -3, -8, 6, 30, 3); ctx.fill(); ctx.fillStyle = "#56676b"; rr(ctx, -16, -20, 32, 14, 3); ctx.fill(); ctx.fillStyle = "#7c8f93"; rr(ctx, -16, -20, 32, 5, 3); ctx.fill(); }, 0.5); },
  lump(ctx) { cubeAt(ctx, -3, 17, 28); },
  hot(ctx) { ctx.strokeStyle = "#7d3a22"; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(0, -7, 13, Math.PI, TAU); ctx.stroke(); ctx.fillStyle = "#d8623a"; poly(ctx, 12, 2, 25, -8, 27, -4, 15, 13); ctx.beginPath(); ctx.moveTo(-15, -7); ctx.lineTo(15, -7); ctx.quadraticCurveTo(21, 10, 15, 18); ctx.lineTo(-15, 18); ctx.quadraticCurveTo(-21, 10, -15, -7); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.35)"; oval(ctx, -9, 5, 3, 8, 0.2); },
  ice(ctx) { for (const [x, y, a] of [[-9, 8, 0.2], [9, 9, -0.25], [0, -9, 0.1]]) at(ctx, x, y, 1, () => { ctx.fillStyle = "#cfeaf8"; rr(ctx, -9, -9, 18, 18, 4); ctx.fill(); ctx.strokeStyle = "#5c9dca"; ctx.lineWidth = 1.6; ctx.stroke(); line(ctx, "#fff", 2, -5, -4, 1, -5); }, a); },
  bottle(ctx, level, tint) {
    ctx.fillStyle = "#8b5a2b"; rr(ctx, -5, -23, 10, 7, 2); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-5, -16); ctx.lineTo(-5, -10); ctx.quadraticCurveTo(-14, -7, -14, 2); ctx.lineTo(-14, 19); ctx.lineTo(14, 19); ctx.lineTo(14, 2); ctx.quadraticCurveTo(14, -7, 5, -10); ctx.lineTo(5, -16); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = tint; ctx.fillRect(-13, 0, 26, 18);
    for (let i = 0; i < level; i++) { ctx.fillStyle = "#d8412f"; oval(ctx, -9 + (i % 5) * 4.5, 4 + Math.floor(i / 5) * 4.6, 1.6); }
  },
  "c0.1": ctx => TOOL_ART.bottle(ctx, 1, "#fbf3cf"), "c0.5": ctx => TOOL_ART.bottle(ctx, 4, "#f9ecb4"), c1: ctx => TOOL_ART.bottle(ctx, 8, "#f6e28c"), c2: ctx => TOOL_ART.bottle(ctx, 15, "#f1d366"),
  strong: ctx => TOOL_ART.bottle(ctx, 14, "#f1d366"), weak: ctx => TOOL_ART.bottle(ctx, 3, "#fbf3cf"),
  more(ctx) { cubeAt(ctx, -6, 14, 17); txt(ctx, "+", 15, -8, { size: 24, weight: 800, color: GOOD, align: "center" }); }, less(ctx) { cubeAt(ctx, -6, 14, 17); txt(ctx, "−", 15, -8, { size: 24, weight: 800, color: WARN, align: "center" }); },
  mno2(ctx) { line(ctx, "#8b9aa0", 4, 4, 2, 24, -18); ctx.fillStyle = "#8b9aa0"; oval(ctx, -6, 8, 14, 8, -0.3); ctx.fillStyle = "#2c2528"; oval(ctx, -6, 4.5, 11, 6, -0.25); for (let i = 0; i < 7; i++) oval(ctx, -14 + i * 2.6, 1 - Math.sin(i) * 3, 1.8); },
  clean(ctx) { ctx.fillStyle = "rgba(220,238,246,.95)"; ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-14, -17); ctx.lineTo(-13, 18); ctx.lineTo(13, 18); ctx.lineTo(14, -17); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#bcdcea"; ctx.fillRect(-12, 0, 24, 17); },
};
function drawStrip(ctx, s, g) {
  const small = g.small;
  if (!slots(s, g).length) txt(ctx, "Lần này không cần thêm gì vào cốc, chỉ cần thời gian.", g.w / 2, g.strip.y + g.strip.h / 2, { size: small ? 11 : 16, weight: 700, align: "center", halo: "rgba(255,248,225,.85)" });
  for (const b of slots(s, g)) {
    const hov = s._hover === (b.id ?? `slot${b.i}`), over = b.kind === "slot" && s._over === b.i, dragged = s._drag?.tool === b.id && b.id && s._drag.moved;
    card(ctx, b.x, b.y - (hov && !small ? 3 : 0), b.w, b.h, small ? 7 : 12, over ? "#ffefc0" : hov ? "#fff" : PAPER, small ? 3 : 6);
    if (b.kind === "slot") {
      const c = s[`p${b.i}`], k = small ? 0.62 : 1;
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3.4 * k; ctx.setLineDash(CURVE_DASH[b.i - 1].map(v => v * k)); ctx.beginPath(); ctx.moveTo(b.x + 34 * k, b.y + b.h * 0.3); ctx.lineTo(b.x + (small ? 52 : 100), b.y + b.h * 0.3); ctx.stroke(); ctx.restore();
      ctx.fillStyle = INK; oval(ctx, b.x + 18 * k, b.y + b.h * 0.3, 12 * k); txt(ctx, String(b.i), b.x + 18 * k, b.y + b.h * 0.3 + 0.5, { size: 15 * k, weight: 800, color: "#fff", align: "center" });
      txt(ctx, small ? "là của" : "là đường của", b.x + b.w - (small ? 5 : 12), b.y + b.h * 0.3, { size: small ? 9.5 : 14, color: SOFT, align: "right" });
      txt(ctx, c ? `Cốc ${CUPS[c - 1]}` : small ? "kéo cốc vào" : "kéo một cốc vào đây", b.x + b.w / 2, b.y + b.h * 0.7, { size: c ? (small ? 14 : 22) : small ? 9.5 : 14, weight: c ? 800 : 500, color: c ? JADE : SOFT, align: "center" });
      continue;
    }
    const tool = TOOLS[b.id], row = !small && b.w > 118;
    ctx.globalAlpha = dragged ? 0.25 : mustGuess(s) ? 0.5 : 1;
    at(ctx, row ? b.x + 32 : b.x + b.w / 2, b.y + (row ? b.h / 2 : b.h * 0.33), small ? 0.58 : row ? 1.05 : 0.95, () => TOOL_ART[b.id](ctx));
    ctx.globalAlpha = 1;
    if (row) { txt(ctx, tool.name, b.x + 62, b.y + b.h / 2 - 9, { size: 15, weight: 800, maxW: b.w - 68 }); txt(ctx, tool.sub, b.x + 62, b.y + b.h / 2 + 11, { size: 13, color: SOFT, maxW: b.w - 68 }); }
    else { txt(ctx, tool.name, b.x + b.w / 2, b.y + b.h * 0.7, { size: small ? 9.5 : 13.5, weight: 800, align: "center", maxW: b.w - 4 }); txt(ctx, tool.sub, b.x + b.w / 2, b.y + b.h * 0.89, { size: small ? 8.5 : 12, color: SOFT, align: "center", maxW: b.w - 4 }); }
  }
}
function drawEffect(ctx, s, g) {
  const fx = s._fx;
  if (!fx) return;
  const L = g.lane(fx.lane === "A" ? 0 : 1), k = g.kf, t = fx.t, x = L.cx, y = g.y0 + 58 * k, big = g.small ? 0.9 : 1.5;
  if (fx.tool === "hammer") {
    const hit = Math.abs(Math.sin(t * Math.PI * 3));
    at(ctx, x + 30 * k + 14 * big, y - 26 * k - hit * 26 * k, big, () => TOOL_ART.hammer(ctx), -0.9 + hit * 0.5);
    for (let i = 0; i < 12; i++) { const a = rnd(i, 2) * TAU, d = t * 60 * k * (0.4 + rnd(i, 4)); ctx.fillStyle = `rgba(250,244,226,${1 - t})`; oval(ctx, x + Math.cos(a) * d, y - 12 * k + Math.sin(a) * d * 0.6 + t * t * 20 * k, 4 * k * (1 - t) + 1); }
  } else if (fx.tool === "lump" || fx.tool === "more" || fx.tool === "less") at(ctx, x, y - (1 - easeOut(t)) * 70 * k, k * 1.1, () => { ctx.globalAlpha = 1 - t * 0.7; cubeAt(ctx, 0, 0, 22); });
  else {
    const side = fx.tool === "hot" || fx.tool === "ice", px = side ? x + 52 * k : x + 26 * k, py = side ? g.y0 + 30 * k : g.y0 - 16 * k;
    at(ctx, px, py, big, () => { ctx.globalAlpha = Math.min(1, (1 - t) * 4); (TOOL_ART[fx.tool] ?? TOOL_ART.clean)(ctx); }, fx.tool === "ice" ? 0 : -0.9 * Math.sin(Math.PI * t));
    for (let i = 0; i < 10; i++) { const p = clamp(t * 1.6 - i * 0.05, 0, 1); if (p > 0 && p < 1) { ctx.fillStyle = fx.tool === "hot" ? "#f0a07f" : fx.tool === "ice" ? "#cfeaf8" : fx.tool === "mno2" ? "#2c2528" : "#f1d366"; oval(ctx, px - 14 * k - (rnd(i, 3) - 0.5) * 14 * k, py + p * 44 * k, 2.6 * Math.max(0.6, k)); } }
  }
}

// ---------- bubble, tabs, foot ----------
const TONE = { ink: INK, good: GOOD, warn: WARN };
function drawBubble(ctx, s, g) {
  const { bub, small } = g, m = message(s), buttons = bubbleButtons(s, g), d = stepOf(s);
  card(ctx, bub.x, bub.y, bub.w, bub.h, small ? 9 : 16, PAPER, small ? 4 : 8);
  if (!small) at(ctx, bub.x + 42, bub.y + 66, 1.12, () => drawStork(ctx, s._clock, s.phase === "run"));
  const x = bub.x + (small ? 7 : 94), full = bub.w - (small ? 14 : 108), row = buttons.length && buttons[0].guess, bh = buttons[0]?.h ?? 0;
  const beside = !row && buttons.length && !small ? buttons.reduce((q, b) => q + b.w + 10, 6) : 0;
  const h = bub.h - (small ? 7 : 16) - (buttons.length && (small || row) ? bh + (small ? 3 : 4) : 0);
  const steps = JOBS[s.job].steps.length, mark = steps > 1 ? `Câu ${s.step + 1}/${steps}. ` : "";
  const text = mark + m.lead + m.text;
  block(ctx, text, x, bub.y + (small ? 4 : 8), full - beside, h, { size: small ? 12 : 17.5, min: 8, lh: small ? 1.2 : 1.27, weight: 600, color: INK, lead: mark.length + m.lead.length, leadColor: m.lead ? TONE[m.tone] : JADE });
  for (const b of buttons) {
    const hov = s._hover === b.id, on = b.main || b.guess;
    ctx.save(); ctx.shadowColor = "rgba(20,60,55,.35)"; ctx.shadowBlur = small ? 3 : 6; ctx.shadowOffsetY = small ? 1 : 2;
    ctx.fillStyle = b.guess ? (hov ? "#a34a90" : PLUM) : b.main ? (hov ? "#25796a" : JADE) : hov ? "#fff" : SHADE; rr(ctx, b.x, b.y, b.w, b.h, small ? 8 : 12); ctx.fill(); ctx.restore();
    const num = b.guess && d.ghosts ? `${circled(b.guess)} ` : "";
    block(ctx, num + b.label, b.x + 3, b.y, b.w - 6, b.h, { size: small ? 11 : 15.5, min: 8, weight: 700, color: on ? "#fff" : INK, align: "center", lh: 1.12 });
  }
}
function drawTabs(ctx, s, g) {
  ctx.fillStyle = DEEP; ctx.fillRect(0, 0, g.w, g.tabH);
  for (const b of tabs(s, g)) {
    const on = b.id === s.job, won = s.won & (1 << (b.n - 1)), hov = s._hover === `tab${b.n}`;
    if (on || hov) { ctx.fillStyle = on ? PAPER : "rgba(255,255,255,.16)"; rr(ctx, b.x + 1.5, g.small ? 2 : 4, b.w - 3, g.tabH, [8, 8, 0, 0]); ctx.fill(); }
    const color = on ? DEEP : "#dff0e6", label = JOBS[b.id].tab, my = g.tabH / 2 + 1;
    if (g.small) {
      if (on) txt(ctx, `${won ? "✓" : b.n} ${label}`, b.x + b.w / 2, my, { size: 11.5, weight: 800, color, align: "center", maxW: b.w - 8 });
      else txt(ctx, won ? "✓" : String(b.n), b.x + b.w / 2, my, { size: 12.5, weight: 800, color: won ? "#ffe08a" : color, align: "center" });
    } else txt(ctx, `${won ? "✓" : b.n}. ${label}`.replace("✓.", "✓"), b.x + b.w / 2, my, { size: 13.5, weight: on ? 800 : 600, color: won && !on ? "#ffe08a" : color, align: "center", maxW: b.w - 10 });
  }
}
function drawFoot(ctx, s, g) {
  ctx.fillStyle = s.advanced ? DEEP : "rgba(24,74,68,.85)"; ctx.fillRect(0, g.foot.y, g.w, g.foot.h);
  const eq = EQUATIONS[s.rxn], note = isRace(s) && s.phase === "ready" ? (g.small ? SAFETY : `${eq}  ·  ${SAFETY}`) : g.small ? "Hình không theo tỉ lệ. Số hạt, phần va chạm trúng: minh họa. γ = 2" : `${eq}  ·  Hình không theo tỉ lệ; số hạt và tỉ lệ va chạm chỉ minh họa. Khí đo ở 25 °C, 1 bar; bỏ qua khí tan. Xong = đủ 99 % khí.`;
  txt(ctx, s.advanced ? formulaWords(s) : note, g.w / 2, g.foot.y + g.foot.h / 2 + 0.5, { size: s.advanced ? (g.small ? 10 : 15) : g.small ? 8.5 : 11.5, weight: s.advanced ? 700 : 500, color: "#eaf6ee", align: "center", maxW: g.w - 8 });
}
/** The balance with the catalyst that was filtered off, and the log of fair tests. */
function drawProps(ctx, s, g) {
  if (s.job === "cat" && s.weighed && s.phase === "done") {
    const e = easeOut(clamp(s._weigh ?? 1, 0, 1)), k = g.small ? 0.52 : 1, L = g.lane(1);
    at(ctx, L.cx, g.bottom - g.labelH - 4 * k + (1 - e) * 30, k * 1.05, () => {
      ctx.globalAlpha = e; ctx.save(); ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 8; ctx.fillStyle = "#f4f7f6"; rr(ctx, -58, -38, 116, 40, 8); ctx.fill(); ctx.restore();
      ctx.fillStyle = "#9fb3b0"; rr(ctx, -46, -46, 92, 8, 4); ctx.fill(); ctx.fillStyle = "#fffdf6"; rr(ctx, -36, -50, 72, 5, 2); ctx.fill();
      ctx.fillStyle = "#2c2528"; ctx.beginPath(); ctx.moveTo(-22, -50); ctx.quadraticCurveTo(0, -50 - 26 * Math.sqrt(s.kB / 0.4), 22, -50); ctx.fill();
      ctx.fillStyle = "#143b38"; rr(ctx, -44, -31, 88, 26, 5); ctx.fill(); txt(ctx, `${vn(s.kB, 1)}0 g`, 0, -17.5, { size: 21, weight: 800, color: "#ffe9a8", align: "center" });
    });
  }
  if (s.job === "fair" && s.guess) {
    const small = g.small, w = small ? 100 : 206, h = small ? 32 : 58, x = g.plot.x + g.plot.w - w - (small ? 0 : 2), y = g.y0 - h - (small ? 12 : 22);
    if (s.phase === "run" || s._big) return;
    card(ctx, x, y, w, h, small ? 5 : 9, "#fff6dc", small ? 2 : 4);
    [["Chỉ đổi đá", "1 viên, 8 mảnh", s.grainTest, "gấp 2"], ["Chỉ đổi nhiệt", "25 °C, 45 °C", s.heatTest, "gấp 4"]].forEach(([a, , ok, r], i) => {
      const yy = y + (h * (i + 0.5)) / 2; ctx.strokeStyle = INK; ctx.lineWidth = 1.4; const q = small ? 8 : 15; rr(ctx, x + (small ? 5 : 10), yy - q / 2, q, q, 2); ctx.stroke();
      if (ok) txt(ctx, "✓", x + (small ? 9 : 17.5), yy, { size: small ? 11 : 20, weight: 800, color: GOOD, align: "center" });
      txt(ctx, `${a}: ${ok ? r : "?"}`, x + (small ? 17 : 34), yy + 0.5, { size: small ? 9.5 : 15, weight: 700, maxW: w - (small ? 19 : 40) });
    });
  }
}
function drawCarried(ctx, s, g) {
  const d = s._drag;
  if (!d?.moved) return;
  if (d.tool) at(ctx, d.x, d.y - (g.small ? 16 : 6), g.small ? 1.05 : 1.5, () => { ctx.shadowColor = "rgba(0,40,36,.45)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 6; TOOL_ART[d.tool](ctx); }, Math.sin(s._clock * 7) * 0.08);
  if (d.cup != null) at(ctx, d.x, d.y - (g.small ? 34 : 60), g.small ? 0.42 : 0.72, () => { drawFlask(ctx, CURVES[s.set].cups[d.cup], { dry: true, drop: 0, clock: s._clock }); txt(ctx, CUPS[d.cup], 0, 90, { size: 32, weight: 800, align: "center", halo: "#fff" }); });
}

// ---------- panel ----------
/** The message and its buttons again, for the keyboard. */
function consoleBox(box, api) {
  const p = document.createElement("p"), row = document.createElement("div");
  p.className = "hint"; p.style.margin = "0"; p.setAttribute("aria-live", "polite");
  row.style.cssText = "display:flex;flex-direction:column;gap:8px";
  box.append(p, row);
  let old = "";
  return () => {
    const s = api.state, m = message(s), list = s._lead > 0 ? [] : actions(s), text = m.lead + m.text;
    if (p.textContent !== text) p.textContent = text;
    const key = list.map(b => b.id + b.label).join("|");
    if (key === old) return;
    old = key;
    const held = row.contains(document.activeElement);
    row.replaceChildren(...list.map(b => {
      const q = document.createElement("button");
      q.type = "button"; q.textContent = b.guess ? `Đoán: ${b.label}` : b.label; if (b.main) q.className = "primary";
      q.addEventListener("click", () => press(api.state, api, b));
      return q;
    }));
    if (held) row.querySelector("button")?.focus();
  };
}
function safetyBox(box) {
  const p = document.createElement("p");
  p.className = "hint"; p.style.margin = "0"; p.textContent = `Acid và H₂O₂ làm hại da và mắt. ${SAFETY}`;
  box.append(p);
}
const changed = (s, api) => { wake(s); rewind(s); s._mine = false; };
const LABELS = { grain: "Độ nhỏ của đá", temp: "Nhiệt độ", conc: "Nồng độ acid HCl", mass: "Khối lượng đá vôi", cat: "Khối lượng MnO₂" };
const sliders = ["A", "B"].flatMap(lane => FACTORS.map(f => ({
  type: "slider", key: KEY[f] + lane, label: `${LABELS[f]}, cốc ${NAMES[lane]}`, ...RANGE[f], format: v => show(f, f === "grain" ? Math.round(v) : v),
  visible: s => canChange(s, lane, f), disabled: mustGuess, onChange: changed,
})));
const curvePick = i => ({
  type: "select", key: `p${i}`, label: `Đường ${i} là của`, options: [{ value: 0, label: "(chưa chọn)" }, ...CUPS.map((c, j) => ({ value: j + 1, label: `Cốc ${c}` }))],
  visible: s => s.job === "curves", disabled: s => !stepOf(s).match || s.ok,
  onChange(s, api) { wake(s); const c = s[`p${i}`]; s[`p${i}`] = 0; place(s, api, i, c); },
});

mount({
  slug: "toc-do-phan-ung",
  version: "1.0.0",
  title: "Tốc độ phản ứng",
  hint: "Khí sinh ra đẩy Dê và Voọc lên cao. Đoán trước, rồi kéo dụng cụ vào cốc và bấm Xuất phát: ai nhanh hơn, ai lên cao hơn?",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    const g = geoNow;
    if (s._lead > 0) { s._lead -= dt; if (s._lead <= 0) api.sync(); }
    else if (s.phase === "run") {
      const before = isRace(s) ? ["A", "B"].map(id => now(s) >= run(cup(s, id)).tDone) : [];
      s.look = Math.min(1, s.look + (dt * clockSpeed(s)) / span(s));
      ["A", "B"].forEach((id, i) => { if (!before[i] && now(s) >= run(cup(s, id)).tDone) { (s._hop ??= {})[id] = 1.4; api.sync(); } });
      s._note = (s._note ?? 0) + dt;
      if (s._note > 0.5) { s._note = 0; api.sync(); }
      if (s.look >= 1) finish(s, api);
    }
    if (isRace(s)) for (const id of ["A", "B"]) {
      const want = target(s, id), quick = s.phase === "run" && !(s._lead > 0);
      s._v[id] = quick && Math.abs(want - s._v[id]) < 4 ? want : s._v[id] + (want - s._v[id]) * (1 - Math.exp(-(quick ? 40 : 9) * dt));
    }
    const live = isRace(s) || !stepOf(s).match, t = now(s);
    for (const q of cells(s)) {
      const o = (s._lens[q.id] ??= makeLens(q.id.charCodeAt(0) * 7919)), done = known(s, q.id);
      const touching = live && (done || (s.phase !== "ready" && !(s._lead > 0)));
      const tt = done ? span(s) : live ? t : 0;
      lensStep(o, q.c, tt, dt, touching);
      const p = (s._pass[q.id] ??= { rng: q.id.charCodeAt(0) * 104729, list: [], next: 0 });
      const working = touching && tt < run(q.c).tDone;
      if ((p.next -= dt) <= 0) { p.next = 0.24; if (working) { const e = energyOf(random(p), q.c); p.list.push({ e, t: 0, life: e >= 1 ? 1.7 : 1.3 }); } }
      for (const b of p.list) b.t += dt;
      p.list = p.list.filter(b => b.t < b.life);
    }
    if (s._fx && (s._fx.t += dt / 0.9) >= 1) s._fx = null;
    if (s._say && (s._say.t -= dt) <= 0) s._say = null;
    if (s._weigh < 1) s._weigh += dt * 2;
    if (s._hop) for (const id of ["A", "B"]) if (s._hop[id] > 0) s._hop[id] -= dt;
    if (s._party && (s._party.t += dt) > 3) s._party = null;
    if (s._party && g && isRace(s)) for (const id of ["A", "B"]) (s._hop ??= {})[id] = Math.max(s._hop[id] ?? 0, 0.5);
  },
  controls: [
    { type: "select", key: "job", label: "Việc cần làm", options: JOB_IDS.map((id, i) => ({ value: id, label: `${i + 1}. ${JOBS[id].tab}` })), onChange(s, api) { wake(s); openJob(s, api, s.job); } },
    { type: "custom", render: consoleBox },
    { type: "heading", label: "Chuẩn bị cốc", visible: s => s.job === "curves" || varies(s).length > 0 },
    { type: "select", key: "rxn", label: "Phản ứng", options: [{ value: "stone", label: "Đá vôi CaCO₃ và acid HCl" }, { value: "perox", label: "H₂O₂ và chất xúc tác MnO₂" }], visible: s => s.job === "free", onChange(s, api) { wake(s); setReaction(s, s.rxn); s._lens = {}; s._prev = null; s._mine = false; } },
    ...sliders,
    curvePick(1), curvePick(2), curvePick(3),
    { type: "heading", label: "Quan sát" },
    { type: "slider", key: "look", label: "Xem lại từng lúc", min: 0, max: 1, step: 0.02, format: (v, s) => secs(now(s)), visible: s => s.phase === "done" && (isRace(s) || !!stepOf(s).probe), onChange: s => { s.miss = false; } },
    { type: "select", key: "lens", label: "Kính lúp cho xem", options: [{ value: "hits", label: "Các hạt va chạm" }, { value: "pass", label: "Đèo năng lượng (Eₐ)" }] },
    { type: "select", key: "pace", label: "Đồng hồ cuộc đua", options: [{ value: 1, label: "Chậm, để nhìn hạt" }, { value: 2, label: "Vừa" }, { value: 3, label: "Nhanh" }] },
    { type: "checkbox", key: "advanced", label: "Hiện công thức (lớp 10)" },
    { type: "heading", label: "An toàn" },
    { type: "custom", render: safetyBox },
  ],
  readouts: ["A", "B"].map(id => ({
    label: `${NAMES[id]}: khí thu được, tốc độ trung bình`,
    value(s) {
      if (!isRace(s)) return "–";
      if (s.phase === "ready" && !known(s, id)) return "chưa đua";
      const c = cup(s, id), t = known(s, id) || s.look >= 1 ? Math.min(span(s), run(c).tDone) : Math.min(now(s), run(c).tDone);
      return t > 0 && !isWide(s) ? `${ml(reading(c, t))} trong ${secs(t)}: ${vn(reading(c, t) / t, 2)} mL/s` : `${ml(reading(c, t))}${t ? ` trong ${secs(t)}` : ""}`;
    },
  })),
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s), d = stepOf(s), base = { x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false };
      const b = [...tabs(s, g), ...bubbleButtons(s, g), ...lensTabs(s, g)].find(q => inside(p, q, q.kind === "tab" ? 0 : 1)) ?? ghostTags(s, g).find(q => Math.hypot(p.x - q.x, p.y - q.y) < q.r + 7);
      if (b) { s._press = b; return true; }
      const slot = slots(s, g).find(q => inside(p, q, 1));
      if (slot?.kind === "tool") { s._drag = { ...base, tool: slot.id }; return true; }
      if (d.match && !s.ok) {
        const c = cups3(s, g).find(q => inside(p, q)); // from its card, or back out of a slot
        if (c) { s._drag = { ...base, cup: c.i }; return true; }
        if (slot && s[`p${slot.i}`]) { s._drag = { ...base, cup: s[`p${slot.i}`] - 1, from: slot.i }; return true; }
        return false;
      }
      if (s.phase === "done" && (isRace(s) || d.probe) && p.x > g.plot.x - 14 && p.y > g.top && p.y < g.y0 + (g.small ? 16 : 30)) { s._drag = { ...base, scrub: true, was: s.look }; scrub(p, s, g, api); return true; }
      if (isRace(s) && p.x < g.lanesW && p.y > g.top && p.y < g.bottom) { s._press = { kind: "lane", id: p.x < g.lane(1).x ? "A" : "B" }; return true; }
      return false;
    },
    move(p, s, api, view) {
      const d = s._drag, g = geo(view, s);
      if (!d) return;
      d.x = p.x; d.y = p.y;
      if (Math.hypot(p.x - d.sx, p.y - d.sy) > 6) d.moved = true;
      if (d.scrub) return scrub(p, s, g, api);
      s._over = d.moved ? (d.tool ? laneAt(p, g) : slotAt(p, s, g)) : null;
    },
    up(p, s, api, view) {
      const g = geo(view, s), b = s._press, d = s._drag;
      s._press = s._drag = null; s._over = null;
      if (b) {
        if (b.kind === "lane") {
          if (stepOf(s).both) { s.lane = b.id; api.sync(); api.emit("param", { key: "lane", value: b.id }, "param"); }
          else if (!s._say) say(s, b.id === "A" ? "Dê là cốc mốc, giữ nguyên để so sánh." : varies(s).length ? "Kéo dụng cụ ở dưới vào cốc của Voọc nhé." : "Lần này chỉ cần đợi thời gian trôi.", g.lane(b.id === "A" ? 0 : 1).cx, g.y0 - 8);
          return;
        }
        if (b.r ? Math.hypot(p.x - b.x, p.y - b.y) < b.r + 12 : inside(p, b, 8)) press(s, api, b);
        return;
      }
      if (!d) return;
      if (d.scrub) { api.sync(); if (d.was !== s.look) api.emit("param", { key: "look", value: +s.look.toFixed(3) }, "param"); return; }
      if (d.tool) {
        const lane = d.moved ? laneAt(p, g) : stepOf(s).both ? s.lane : "B"; // a tap uses the tool on the chosen beaker
        if (lane) apply(s, api, d.tool, lane);
        return;
      }
      const to = d.moved ? slotAt(p, s, g) : 0;
      if (to) place(s, api, to, d.cup + 1);
      else if (d.from && d.moved) place(s, api, d.from, 0);
      else if (!d.moved && !d.from) say(s, `Kéo cốc ${CUPS[d.cup]} vào một đường cong, hoặc vào ô có số của đường đó.`, p.x, p.y - 10);
    },
    hover(p, s, api, view) {
      const g = geo(view, s);
      const b = [...tabs(s, g), ...bubbleButtons(s, g), ...lensTabs(s, g)].find(q => inside(p, q)) ?? ghostTags(s, g).find(q => Math.hypot(p.x - q.x, p.y - q.y) < q.r + 5);
      const slot = !b && slots(s, g).find(q => inside(p, q)), c = !b && !slot && stepOf(s).match && !s.ok && cups3(s, g).find(q => inside(p, q));
      s._hover = b ? (b.kind === "tab" ? `tab${b.n}` : b.id) : slot ? slot.id ?? (s[`p${slot.i}`] ? `slot${slot.i}` : null) : c ? `cup${c.i}` : null;
      const ruled = s.phase === "done" && (isRace(s) || stepOf(s).probe) && p.x > g.plot.x - 14 && p.y > g.top && p.y < g.y0 + 30;
      document.querySelector("canvas").style.cursor = b && b.id !== "none" ? "pointer" : s._hover ? "grab" : ruled ? "ew-resize" : "";
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = (geoNow = geo(view, s));
    ctx.drawImage(sheet("world", g.w, g.h, `${g.bottom}|${g.small}`, q => paintWorld(q, g)), 0, 0, g.w, g.h);
    drawGraph(ctx, s, g);
    if (!s._big) drawLenses(ctx, s, g);
    if (isRace(s)) { drawLane(ctx, s, g, 0); drawLane(ctx, s, g, 1); } else drawCups(ctx, s, g);
    if (s._big) drawLenses(ctx, s, g);
    drawEffect(ctx, s, g);
    drawProps(ctx, s, g);
    drawStrip(ctx, s, g);
    drawBubble(ctx, s, g);
    drawTabs(ctx, s, g);
    drawFoot(ctx, s, g);
    drawCarried(ctx, s, g);
    if (s._say) {
      const { text, x, y, t } = s._say, w = Math.min(g.small ? 176 : 290, g.w - 12), size = g.small ? 11 : 15, q = wrap(ctx, text, w - 16, 200, size, size, 600, 1.25), h = q.lines.length * size * 1.25 + 14;
      const bx = clamp(x - w / 2, 5, g.w - w - 5), by = clamp(y - h, g.bub.y + g.bub.h + 3, g.h - h - 4);
      ctx.globalAlpha = Math.min(1, t * 3); card(ctx, bx, by, w, h, 9, "#fff", 6); block(ctx, text, bx + 8, by + 5, w - 16, h - 10, { size, weight: 600, lh: 1.25 }); ctx.globalAlpha = 1;
    }
    if (s._party) { // paper leaves
      const t = s._party.t, n = s._party.big ? 80 : 26, k = g.small ? 0.55 : 1;
      for (let i = 0; i < n; i++) {
        ctx.save(); ctx.globalAlpha = clamp(3 - t, 0, 1); ctx.fillStyle = ["#c94a1c", GOLD, "#4f86d8", "#5fb39f", "#fffaf0"][i % 5];
        ctx.translate(rnd(i, 1) * g.w + Math.sin(t * 2.4 + i) * 18 * k, g.top + (t * (0.3 + rnd(i, 2) * 0.35) - rnd(i, 3) * 0.3) * (g.h - g.top)); ctx.rotate(t * 3 + i); if (t * (0.3 + rnd(i, 2) * 0.35) > rnd(i, 3) * 0.3) oval(ctx, 0, 0, 7 * k, 3.4 * k); ctx.restore();
      }
    }
  },
});

function scrub(p, s, g, api) {
  const f = (p.x - g.plot.x) / g.plot.w;
  s.look = f > 0.985 ? 1 : clamp((f - 0.05) / 0.9, 0, 1);
  s.miss = false;
  api.sync();
}
const laneAt = (p, g) => (p.x < g.lanesW + (g.small ? 4 : 12) && p.y > g.top - 6 && p.y < g.bottom + 4 ? (p.x < g.lane(1).x ? "A" : "B") : null);
const slotAt = (p, s, g) => slots(s, g).find(q => inside(p, q, 3))?.i ?? curveAt(s, g, p);
