import { mount, clamp } from "../../kit/v1/kit.js";
import {
  JARS, TOOLS, TOOL_IDS, SIDES, SIDE_NAMES, SOURCES, WATER_GLASS, MAX_DIL, MAX_DOTS, POND, POND_SIZES, RAINS, PLANTS, PLANT_IDS,
  QUESTIONS, QUESTION_IDS, JOBS, JOB_IDS, DONE_WORDS,
  initialState, sanitize, colorAt, reading, evidenceText, sideOf, classify, jarPH, testJar, jarEvidence, jarSettled, firstRight, testWords,
  dilutions, glass, filled, diluteNext, rinse, stepWords, times, lens, compareWords, scaleWords,
  pondPH, newPond, addLime, swapWater, pondZone, pondWords, soils, plantIn, suits, bloom, plantAt, newGarden, testSoil, soilEvidence, soilWords, plantWords,
  isBench, guessKey, answered, question, startJob, missionMet, formula, sci,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
// a woodblock print on shell paper: a few flat plant colours under one black line
const INK = "#2b1f1a", PAPER = "#f7ebcf", CREAM = "#fffaea", RED = "#c23a2b", OCHRE = "#e0a035", LEAF = "#5f8f3e", DEEP = "#2f5a3c";
const INDIGO = "#2f4c80", SKY = "#bcd8d6", PLUM = "#7a3f8f", BROWN = "#8c5a34", SOFT = "#6d5a4c", PINK = "#df7f93";
const GOOD = "#23704a", WARN = "#b0401c";
const SIDE_COLOR = { acid: "#c0345a", neutral: "#6d4bab", base: "#1f7a78" };
const vn = (n, d = 1) => n.toFixed(d).replace(".", ",").replace("-", "−");
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const blend = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const easeOut = t => 1 - (1 - t) ** 3;
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
let geoNow = null; // layout of the last frame, for step() and the panel
const inside = (p, r, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

// ---------- drawing helpers ----------
const paths = {};
const P = d => (paths[d] ??= new Path2D(d));
/** A shape as a woodcut prints it: the colour plate a hair off its black line. */
function cut(ctx, shape, fill, width = 2, off = 1) {
  const path = typeof shape === "string" ? P(shape) : shape;
  if (fill) { ctx.save(); ctx.translate(off, off * 0.7); ctx.fillStyle = fill; ctx.fill(path); ctx.restore(); }
  if (!width) return;
  ctx.strokeStyle = INK; ctx.lineWidth = width; ctx.lineJoin = ctx.lineCap = "round"; ctx.stroke(path);
}
const rect = (x, y, w, h, r = 0) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };
const disc = (x, y, a, b = a, rot = 0) => { const p = new Path2D(); p.ellipse(x, y, a, b, rot, 0, TAU); return p; };
const poly = (...pts) => { const p = new Path2D(); for (let i = 0; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]); p.closePath(); return p; };
function line(ctx, color, width, ...pts) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  if (pts.length === 6) ctx.quadraticCurveTo(...pts.slice(2)); else for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
}
const at = (ctx, x, y, k, draw, rot = 0) => { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(k, k); draw(); ctx.restore(); };
function txt(ctx, text, x, y, { size = 14, weight = 600, color = INK, align = "left", halo, maxW } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  if (maxW) { const w = ctx.measureText(text).width; if (w > maxW) ctx.font = `${weight} ${(size * maxW) / w}px ${FONT}`; }
  ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(2.5, size * 0.28); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const wraps = new Map();
/** Wrap a text into a box, smaller type if it does not fit. Returns { lines, size }. */
function fitText(ctx, text, w, h, size, min, weight, lh) {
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
function block(ctx, text, x, y, w, h, { size = 16, min = 8.5, weight = 600, color = INK, lh = 1.27, align = "left", top = false } = {}) {
  const t = fitText(ctx, text, w, h, size, min, weight, lh);
  const step = t.size * lh, tall = t.lines.length * step;
  t.lines.forEach((l, i) => txt(ctx, l, align === "center" ? x + w / 2 : x, (top ? y : y + (h - tall) / 2) + step * (i + 0.5), { size: t.size, weight, color, align }));
  return tall;
}

// ---------- layout ----------
function geo(view, s) {
  const { w, h } = view;
  const small = w < 560 || h < 600;
  const pad = small ? 5 : 14, gap = small ? 3 : 8;
  const tabH = small ? 24 : 38;
  const bub = { x: pad, y: tabH + gap, w: w - 2 * pad, h: small ? 64 : 98 };
  const footH = s.advanced ? (small ? 25 : 40) : small ? 11 : 18;
  const rulerH = small ? 63 : 112;
  const stripH = small ? 50 : 86;
  const ruler = { x: pad, y: h - footH - rulerH, w: w - 2 * pad, h: rulerH };
  const strip = { x: pad, y: ruler.y - gap - stripH, w: w - 2 * pad, h: stripH };
  const top = bub.y + bub.h + gap;
  const sc = { x: 0, y: top, w, h: strip.y - gap - top };
  const m = small ? 13 : 30;
  const X = pH => ruler.x + m + ((ruler.w - 2 * m) * clamp(pH, 0, 14)) / 14;
  return { w, h, small, pad, gap, tabH, bub, foot: { y: h - footH, h: footH }, ruler, strip, sc, X, band: { y: ruler.y + (small ? 18 : 33), h: small ? 13 : 22 } };
}
const tabs = g => JOB_IDS.map((id, i) => ({ kind: "tab", id, n: i + 1, x: (g.w / 6) * i, y: 0, w: g.w / 6, h: g.tabH }));

function guessButtons(s, g) {
  const q = question(s);
  if (!q || s[guessKey(q)] || s._msg || s._fx || s._mix || s._wait || s._probe || s._queue?.length) return [];
  const { options } = QUESTIONS[q];
  const x0 = g.bub.x + (g.small ? 52 : 96), gap = g.small ? 5 : 12, w = Math.min(g.small ? 150 : 220, (g.bub.x + g.bub.w - 8 - x0 - gap * (options.length - 1)) / options.length);
  const h = g.small ? 25 : 38;
  return options.map((text, i) => ({ kind: "guess", id: i + 1, q, text, x: x0 + i * (w + gap), y: g.bub.y + g.bub.h - h - (g.small ? 4 : 9), w, h }));
}

const TOOL_LABEL = { cabbage: ["Nước bắp", "cải tím"], paper: ["Giấy pH", "vạn năng"], litmus: ["Quỳ tím", ""], phenol: ["Phenol-", "phthalein"], meter: ["Máy đo", "pH"] };
const BENCH_LABEL = { hcl: ["HCl", "acid mạnh"], vinegar: ["Giấm", "acid yếu"], naoh: ["NaOH", "base mạnh"] };
const PLANT_LABEL = { tea: ["Cây chè", "4,5–5,5"], tomato: ["Cà chua", "6,0–6,8"], hydrangea: ["Cẩm tú cầu", "đặt hoa hồng"] };
function slots(s, g) {
  let list;
  if (s.job === "shelf") list = TOOL_IDS.map(id => ({ kind: "tool", id, label: TOOL_LABEL[id] }));
  else if (s.job === "pond") list = [
    { kind: "sack", id: "sack", label: ["Bao vôi", "giữ để rắc"] }, { kind: "ladle", id: "ladle", label: ["Gáo vôi", "1 kg"] },
    { kind: "swap", id: "swap", label: ["Mở cống", "thay ⅓ nước"] }, { kind: "fresh", id: "fresh", label: ["Ao mới", "sau mưa"] },
  ];
  else if (s.job === "garden") list = [...PLANT_IDS.map(id => ({ kind: "plant", id, label: PLANT_LABEL[id] })), ...["cabbage", "paper", "meter"].map(id => ({ kind: "tool", id, label: TOOL_LABEL[id] }))];
  else list = [...Object.keys(SOURCES).map(id => ({ kind: "source", id, label: BENCH_LABEL[id] })), { kind: "rinse", id: "rinse", label: ["Rửa cốc", "pha lại"] }];
  const gap = g.small ? 4 : 10, w = Math.min(g.small ? 90 : 190, (g.strip.w - gap * (list.length - 1)) / list.length);
  const x0 = g.w / 2 - (w * list.length + gap * (list.length - 1)) / 2;
  return list.map((it, i) => ({ ...it, x: x0 + i * (w + gap), y: g.strip.y, w, h: g.strip.h }));
}
const DRAGGED = ["tool", "sack", "ladle", "plant"];

// the kitchen
function shelfGeo(g) {
  const n = JARS.length + 1, w = Math.min(104, (g.w - 6) / n), x0 = (g.w - w * n) / 2;
  const board = g.sc.y + (g.small ? 57 : Math.min(150, g.sc.h * 0.4));
  const top = board + (g.small ? 27 : 50);
  const k = g.small ? Math.min(0.62, (w - 3) / 44) : Math.min(1.42, (g.sc.h * 0.5 - 74) / 62);
  const pad = g.small ? 5 : 16, tw = (g.w - pad * 4) / 3;
  return { w, x0, board, k, slot: i => x0 + (i + 0.5) * w, trays: SIDES.map((side, i) => ({ side, x: pad + i * (tw + pad), y: top, w: tw, h: g.sc.y + g.sc.h - top })) };
}
/** Where jar i stands: { x, y, k }, y at its foot. */
function jarHome(s, g, i) {
  const q = shelfGeo(g), t = s.trays[i];
  if (!t) return { x: q.slot(i), y: q.board, k: q.k };
  const tray = q.trays[t - 1];
  const mates = JARS.map((_, j) => j).filter(j => s.trays[j] === t);
  const step = Math.min(g.small ? 34 : 86, (tray.w - (g.small ? 6 : 20)) / mates.length);
  return { x: tray.x + tray.w / 2 + (mates.indexOf(i) - (mates.length - 1) / 2) * step, y: tray.y + tray.h - (g.small ? 17 : 34), k: Math.min(q.k, (step + 3) / 40, (tray.h - (g.small ? 32 : 62)) / 64), step };
}
function jarNow(s, g, i) {
  const d = s._drag;
  if (d?.kind === "jar" && d.id === i && d.moved) { const p = grip(d, g); return { x: p.x, y: p.y + 34 * shelfGeo(g).k, k: shelfGeo(g).k * 1.12, rot: Math.sin(s._clock * 8) * 0.05 }; }
  const home = jarHome(s, g, i), f = s._fly?.[i];
  const shake = s._shake?.i === i ? Math.sin(s._shake.t * 40) * 5 * s._shake.t : 0;
  if (!f) return { ...home, x: home.x + shake, rot: 0 };
  const e = easeOut(f.t);
  return { x: f.x + (home.x - f.x) * e, y: f.y + (home.y - f.y) * e - Math.sin(Math.PI * f.t) * 24 * home.k, k: f.k + (home.k - f.k) * e, rot: 0 };
}
/** The point a dragged thing acts at: a little above the finger, so that it stays visible. */
const grip = (d, g) => ({ x: d.x, y: d.y - (g.small ? 14 : 4) });
function jarAt(s, g, p, pad = 0) {
  let best = -1, far = 1e9;
  JARS.forEach((_, i) => {
    const a = jarNow(s, g, i), dx = Math.abs(p.x - a.x), dy = p.y - a.y;
    if (dx < 24 * a.k + 5 + pad && dy < 22 + pad && dy > -66 * a.k - pad && dx < far) { far = dx; best = i; }
  });
  return best;
}
const sealedAt = (g, p) => { const q = shelfGeo(g); return Math.abs(p.x - q.slot(JARS.length)) < q.w / 2 && p.y > g.sc.y && p.y < q.board + 22; };

// the dilution bench: every glass hangs at the height of its own pH
function benchGeo(s, g) {
  const base = s.source === "naoh";
  const axis = g.small ? 17 : 44, col = (g.w - axis - 4) / 8;
  const gh = g.small ? 30 : 58, gw = g.small ? 26 : 50;
  const beam = g.sc.y + (g.small ? 14 : 26);
  const y1 = beam + gh + (g.small ? 7 : 16), y2 = g.sc.y + g.sc.h - (g.small ? 17 : 34);
  const U = (y2 - y1) / 5.1;
  const Y = pH => (base ? y1 + (12 - pH) * U : y1 + (7 - pH) * U);
  return { base, axis, col, gh, gw, beam, y1, y2, U, Y, cx: k => axis + (k + 0.5) * col };
}
const levelOf = (s, k) => s._lev?.[k] ?? (filled(s, k) ? glass(s.source, k).pH : 7);
const cupAt = (s, q, k) => ({ x: q.cx(k), y: q.Y(levelOf(s, k)) });
function dropperHome(s, q) {
  const k = dilutions(s), c = cupAt(s, q, k);
  return { x: c.x + q.gw * 0.1, y: c.y - q.gh * 0.62 };
}
const handle = (s, q, which) => { const c = cupAt(s, q, s[which]); return { x: c.x + (which === "lensA" ? -1 : 1) * q.col * 0.36, y: c.y - q.gh * 0.28, r: q.gw < 40 ? 7.5 : 13 }; };
const showsLens = s => s.job === "hundred" || s.job === "endless";
const colOf = (q, x) => clamp(Math.floor((x - q.axis) / q.col), 0, 7);

// the pond and the garden
const pondGeo = g => { const top = g.sc.y + g.sc.h * (g.small ? 0.36 : 0.4); return { top, x: 0, y: top, w: g.w, h: g.sc.y + g.sc.h - top }; };
const bedGeo = g => { const w = g.w / 3; return [0, 1, 2].map(i => ({ x: i * w, w, cx: (i + 0.5) * w, soil: g.sc.y + g.sc.h * 0.7, jar: { x: i * w + w * 0.82, y: g.sc.y + g.sc.h * 0.95 }, k: g.small ? 0.62 : 1.45 })); };
const bedAt = (g, p) => (p.y > g.sc.y + g.sc.h * 0.34 && p.y < g.strip.y ? clamp(Math.floor((p.x / g.w) * 3), 0, 2) : -1);

// ---------- what the learner does ----------
const tell = (s, text, tone = "") => { s._msg = { text, tone, t: 9 }; };
const later = (s, wait, run) => { (s._queue ??= []).push({ t: wait, run }); };

/** A state that arrives from the host shows its end position at once and reports nothing. */
function wake(s) {
  if (s._clock != null) return;
  s._clock = 0;
  s._won = {}; s._credited = {}; s._closed = {};
  for (const id of JOB_IDS) if (missionMet(s, id) && (!isBench(id) || s.job === id)) s._won[id] = true; // the three bench jobs share their glasses
  settle(s);
}
/** Whatever the current scene already shows counts as seen. */
function settle(s) {
  s._lev = null; s._mix = null; s._fx = null; s._queue = [];
  s._alk = s.alk;
  s._closed = Object.fromEntries(QUESTION_IDS.map(q => [q, answered(s, q)]));
}

/** `judge`: may this moment answer a question? A soil test never does, even when a flower is opening meanwhile. */
function finish(s, api, extra = "", judge = true) {
  const id = s.job;
  // the question whose answer has just been seen
  const lead = [];
  for (const q of QUESTION_IDS) {
    const mine = q === id || (id === "tenfold" && (q === "strong" || q === "weak"));
    if (!judge || !mine || s._closed[q] || !answered(s, q)) continue;
    s._closed[q] = true;
    const g = s[guessKey(q)];
    if (!g) continue;
    const right = g === QUESTIONS[q].right;
    lead.push({ q, right });
    if (right && !s._credited[q]) {
      s._credited[q] = true;
      api.emit("prediction-correct", { question: QUESTION_IDS.indexOf(q) + 1 }, "goal");
    }
  }
  let text = extra, tone = "";
  if (missionMet(s, id)) {
    if (!s._won[id]) {
      s._won[id] = true;
      s._party = 0;
      api.emit("mission-done", { mission: JOB_IDS.indexOf(id) + 1 }, "goal");
      if (DONE_WORDS[id]) text = DONE_WORDS[id];
      if (id === "shelf") text = `Đoán trúng ${firstRight(s)}/6 lọ trước khi thử. ${text}`;
      tone = "good";
    } else if (id === "pond") tone = "good";
  } else if (id === "pond" && pondZone(s.alk) === "high") tone = "warn";
  // a quick learner closes both questions of job 2 at once: then say which guess was which
  const said = lead.length > 1 ? lead.map(({ q, right }) => `${q === "strong" ? "HCl" : "Giấm"}: ${right ? "em đoán đúng" : "khác với em đoán"}.`) : lead.map(({ right }) => (right ? "Em đoán đúng!" : "Khác với em đoán!"));
  if (text || lead.length) tell(s, [...said, text].join(" ").trim(), tone || (lead.some(l => !l.right) ? "warn" : lead.length ? "good" : ""));
  api.sync();
}

function openJob(s, api, id) {
  wake(s);
  startJob(s, id);
  settle(s);
  s._msg = s._party = s._armed = s._drag = null;
  api.sync();
}
function makeGuess(s, api, q, choice) {
  if (question(s) !== q || s[guessKey(q)]) return;
  s[guessKey(q)] = choice;
  s._msg = null;
  api.sync();
  api.emit("guessed", { question: QUESTION_IDS.indexOf(q) + 1, choice }, "action");
}
const flyFrom = (s, i, g) => { const p = g ? jarNow(s, g, i) : null; if (p) (s._fly ??= {})[i] = { x: p.x, y: p.y, k: p.k, t: 0 }; };
function moveJar(s, api, i, tray) {
  if (s.trays[i] === tray) return;
  s.trays[i] = tray;
  s.jar = i;
  api.emit("jar-moved", { jar: i + 1, tray }, "action");
  const side = SIDES[tray - 1];
  const e = jarEvidence(s, i);
  let text = `${JARS[i].name}: để lại trên kệ.`;
  if (side && !e) text = `Em đoán ${JARS[i].name.toLowerCase()} là ${side === "neutral" ? "trung tính" : side}. Giờ nhỏ nước bắp cải tím vào lọ để kiểm tra.`;
  else if (side && jarSettled(s, i)) text = `${JARS[i].name}, ${evidenceText(e)}: đúng khay ${SIDE_NAMES[side]} rồi. ${JARS[i].why}`;
  else if (side && sideOf(e)) text = `${JARS[i].name} đo được ${evidenceText(e)} thì chưa phải ${SIDE_NAMES[side]}. Nhìn thang bên dưới xem nó ở bên nào của 7.`;
  else if (side) text = `${JARS[i].name}: mới biết ${evidenceText(e)}, có cả số 7 trong đó. Đo thêm bằng máy cho chắc.`;
  finish(s, api, text);
}
function useTool(s, api, i, tool) {
  s.tool = tool; s.jar = i;
  testJar(s, i, tool);
  const r = reading(tool, jarPH(i));
  s._fx = { type: "tool", where: "jar", i, tool, t: 0 };
  s._msg = null;
  api.sync();
  api.emit("jar-tested", { jar: i + 1, tool: TOOL_IDS.indexOf(tool) + 1, low: r.lo, high: r.hi }, "result");
  later(s, 0.95, () => {
    if (s.trays[i] && sideOf(jarEvidence(s, i)) && !jarSettled(s, i)) s._shake = { i, t: 1 };
    finish(s, api, testWords(s, i, tool));
  });
}
function doDilute(s, api) {
  const k = diluteNext(s);
  if (!k) return tell(s, "Hết cốc rồi. Rửa cốc để pha lại, hoặc chọn chai khác.");
  s._lev = { ...s._lev, [k]: 7 };
  s._mix = { k, t: 0 };
  s._msg = null;
  api.sync();
  const { source } = s;
  const now = glass(source, k), before = glass(source, k - 1);
  api.emit("diluted", { source: Object.keys(SOURCES).indexOf(source) + 1, times: 10 ** k, pH: now.pH, change: now.pH - before.pH }, "result");
  later(s, 1.5, () => { if (s.source !== source || dilutions(s) !== k) return; if (s.job === "endless") s.lensA = k; finish(s, api, stepWords(source, k)); }); // in job 4 lens A follows the newest glass
}
function pickSource(s, api, id) {
  if (s.source === id) return;
  s.source = id;
  for (const key of ["lensA", "lensB"]) if (!filled(s, s[key])) s[key] = 0;
  s._lev = s._mix = s._msg = null;
  s._queue = [];
}
function moveLens(s, api, which, k) {
  if (!filled(s, k)) return tell(s, "Cốc này mới chỉ có nước chờ pha. Nhỏ dung dịch sang rồi hãy soi.");
  if (s[which] === k) return;
  s[which] = k;
  const [a, b] = [glass(s.source, s.lensA), glass(s.source, s.lensB)];
  api.emit("lens-moved", { lens: which === "lensA" ? 1 : 2, glass: k, pHA: a.pH, pHB: b.pH }, "action");
  finish(s, api, compareWords(s));
}
function limed(s, api, kg) {
  api.sync();
  s._wait = true; // judged when the water is even again
  s._msg = null;
  api.emit("limed", { kg, total: s.lime, pH: pondPH(s.alk) }, "result");
}
function doLime(s, api, kg) {
  if (!addLime(s, kg)) return tell(s, "Ao đã quá nhiều vôi, không rắc thêm nữa. Mở cống thay nước hoặc làm ao mới.", "warn");
  (s._dust ??= []).push({ x: 0.5, t: 0, n: Math.min(26, 10 + kg) });
  limed(s, api, kg);
}
function doSwap(s, api) {
  swapWater(s);
  s._gate = 1;
  s._wait = true;
  s._msg = null;
  api.sync();
  api.emit("water-swapped", { pH: pondPH(s.alk) }, "action");
}
function restart(s, api, what) {
  const seen = QUESTION_IDS.filter(q => answered(s, q));
  if (what === "pond") newPond(s); else if (what === "garden") newGarden(s); else rinse(s);
  for (const q of seen) if (!answered(s, q)) s[guessKey(q)] = 0; // a fresh start asks again
  settle(s);
  s._msg = s._grow = null; s._wait = false;
  api.sync();
  api.emit("restarted", { job: JOB_IDS.indexOf(s.job) + 1 }, "action");
}
function testBed(s, api, bed, tool) {
  s.tool = tool; s.bed = bed;
  const r = testSoil(s, bed, tool);
  s._fx = { type: "tool", where: "bed", i: bed, tool, t: 0 };
  s._msg = null;
  api.sync();
  api.emit("soil-tested", { bed: bed + 1, tool: TOOL_IDS.indexOf(tool) + 1, low: r.lo, high: r.hi }, "result");
  later(s, 0.95, () => finish(s, api, soilWords(s, bed, tool), false));
}
function doPlant(s, api, plant, bed) {
  if (plantIn(s, bed) === plant) return;
  plantAt(s, plant, bed);
  s.bed = bed;
  (s._grow ??= {})[bed] = 0;
  s._msg = null;
  const pH = soils(s)[bed];
  api.sync();
  api.emit("planted", { bed: bed + 1, plant: PLANT_IDS.indexOf(plant) + 1, pH, suits: suits(plant, pH) ? 1 : 0 }, "result");
  later(s, 1.4, () => { if (plantIn(s, bed) === plant) finish(s, api, plantWords(s, bed)); });
}
function press(s, api, b) {
  if (b.kind === "tab") { openJob(s, api, b.id); return api.emit("param", { key: "job", value: s.job }, "param"); }
  if (b.kind === "guess") return makeGuess(s, api, b.q, b.id);
  if (b.kind === "source") { pickSource(s, api, b.id); api.sync(); return api.emit("param", { key: "source", value: s.source }, "param"); }
  if (b.kind === "rinse") return restart(s, api, "bench");
  if (b.kind === "fresh") return restart(s, api, "pond");
  if (b.kind === "swap") return doSwap(s, api);
  // a tap picks the thing up; the next tap in the scene uses it
  s._armed = s._armed?.id === b.id ? null : { kind: b.kind, id: b.id };
  if (b.kind === "tool") s.tool = b.id;
  tell(s, { tool: `${TOOLS[b.id]?.name}: kéo tới ${s.job === "garden" ? "lọ nước ngâm đất" : "một lọ"}, hoặc chạm vào đó.`, plant: `${PLANTS[b.id]?.name} ${PLANTS[b.id]?.want}. Kéo tới luống đất, hoặc chạm vào luống.`, sack: "Kéo bao vôi ra mặt ao và giữ: vôi rơi chừng nào còn giữ.", ladle: "Gáo 1 kg: kéo ra mặt ao rồi thả, hoặc chạm vào ao." }[b.kind]);
}
/** Use a thing at a place in the scene. True if it did something. */
function useAt(s, api, g, kind, id, p) {
  if (kind === "tool" && s.job === "shelf") {
    if (sealedAt(g, p)) { tell(s, SEALED, "warn"); return true; }
    const i = jarAt(s, g, p, 10);
    if (i >= 0) useTool(s, api, i, id);
    return i >= 0;
  }
  const bed = s.job === "garden" ? bedAt(g, p) : -1;
  if (bed >= 0 && kind === "tool") { testBed(s, api, bed, id); return true; }
  if (bed >= 0 && kind === "plant") { doPlant(s, api, id, bed); return true; }
  if (kind === "ladle" && inside(p, pondGeo(g))) { doLime(s, api, 1); if (s._dust?.length) s._dust.at(-1).x = p.x / g.w; return true; }
  return false;
}
const SEALED = "Chất thông cống chứa NaOH đặc, pH khoảng 13–14, ăn da rất mạnh. Giữ nắp kín, không thử, không trộn với chất khác, nhất là acid.";
const probeAt = (s, g, p) => { s.probe = clamp(Math.round(((p.x - g.X(0)) / (g.X(14) - g.X(0))) * 14), 0, 14); s._probe = true; };

// ---------- things, drawn in their own units; origin at the foot unless said otherwise ----------
const BODY = {
  lemon: ["M-19,-46 L-15,-4 Q-14.5,0 -11,0 L11,0 Q14.5,0 15,-4 L19,-46 Z", -38, 19, -46],
  vinegar: ["M-6.5,-62 L-6.5,-47 Q-16,-41 -16,-31 L-16,-4 Q-16,0 -12,0 L12,0 Q16,0 16,-4 L16,-31 Q16,-41 6.5,-47 L6.5,-62 Z", -37, 6.5, -62],
  rain: ["M-15,-50 L-15,-46 Q-20,-43 -20,-37 L-20,-5 Q-20,0 -15,0 L15,0 Q20,0 20,-5 L20,-37 Q20,-43 15,-46 L15,-50 Z", -38, 15, -50],
  milk: ["M-10,-60 L-10,-48 Q-17,-38 -17,-29 L-17,-4 Q-17,0 -13,0 L13,0 Q17,0 17,-4 L17,-29 Q17,-38 10,-48 L10,-60 Z", -41, 10, -60],
  soda: ["M-18,-44 L-18,-5 Q-18,0 -13,0 L13,0 Q18,0 18,-5 L18,-44 Z", -35, 18, -44],
};
const SHAPE = { lemon: "lemon", vinegar: "vinegar", rain: "rain", milk: "milk", water: "vinegar", soda: "soda", soap: "milk", lime: "rain" };
const NATURAL = { lemon: [244, 232, 158], vinegar: [226, 190, 118], rain: [206, 224, 230], milk: [253, 250, 240], water: [220, 236, 242], soda: [230, 236, 234], soap: [214, 230, 206], lime: [238, 240, 230] };
function badge(ctx, id) { // a small picture on the label, so that jars differ without colour
  const c = (x, y, r, f, w = 1) => cut(ctx, disc(x, y, r), f, w, 0.4);
  if (id === "lemon") { c(0, 0, 6.6, "#f2cc3d"); for (let i = 0; i < 6; i++) line(ctx, INK, 0.7, 0, 0, 5.4 * Math.cos((i * TAU) / 6), 5.4 * Math.sin((i * TAU) / 6)); }
  if (id === "vinegar") { line(ctx, "#8c6a1c", 1.3, 0, 7, 0, 0, 3, -7); for (let i = 0; i < 4; i++) for (const k of [-1, 1]) cut(ctx, disc(k * 2.6 + i * 0.5, 3 - i * 3, 1.5, 2.6, k * 0.6), OCHRE, 0.7, 0.2); }
  if (id === "rain") { cut(ctx, "M-6,0 Q-7,-5 -2.5,-5 Q0,-8 3,-5 Q7.5,-5 6,0 Z", "#cfe0e2", 1, 0.3); for (const x of [-3.5, 0, 3.5]) line(ctx, INDIGO, 1.4, x, 2.5, x - 1.2, 6.5); }
  if (id === "milk") { cut(ctx, "M-6,-3 Q-8,-7 -4,-6 Q0,-8 4,-6 Q8,-7 6,-3 Q6,5 0,7 Q-6,5 -6,-3 Z", "#fff", 1, 0.3); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-2.4, -1.5, 1, 0, TAU); ctx.arc(2.4, -1.5, 1, 0, TAU); ctx.fill(); cut(ctx, disc(0, 3.4, 3, 2), PINK, 0.8, 0.2); }
  if (id === "water") cut(ctx, "M0,-7.5 Q6,0.5 4.6,3.4 Q3,6.8 0,6.8 Q-3,6.8 -4.6,3.4 Q-6,0.5 0,-7.5 Z", "#8fc3d6", 1.1, 0.4);
  if (id === "soda") { cut(ctx, rect(-5, -6, 10, 12, 1.5), "#e9efe8", 1.1, 0.4); line(ctx, RED, 2, -3, -2.5, 3, -2.5); for (const [x, y] of [[-2, 2], [1, 3.4], [2.6, 1.2]]) c(x, y, 0.8, "#fff", 0.6); }
  if (id === "soap") { c(-2.2, 1.4, 4.4, "#dcefe9"); c(3.6, -2.6, 3, "#dcefe9"); c(4, 4.4, 1.8, "#dcefe9"); }
  if (id === "lime") { cut(ctx, "M-7,5 L-4,-3 L1,-5 L6.5,1 L5,5.5 Z", "#fff", 1.1, 0.4); line(ctx, INK, 0.8, -4, -3, -1, 1, 5, 5); }
}
function drawJar(ctx, s, i, clock) {
  const id = JARS[i].id, [d, level, neck, top] = BODY[SHAPE[id]];
  const fx = s._fx?.type === "tool" && s._fx.where === "jar" && s._fx.i === i ? s._fx : null;
  const bits = s.tests[i], nat = NATURAL[id];
  // the dye seen last; a jar restored from a saved state shows the cabbage if it was used
  let dye = s._dye?.[i] ?? (bits & 1 ? "cabbage" : bits & 8 ? "phenol" : null);
  if (fx && (fx.tool === "cabbage" || fx.tool === "phenol")) { (s._dye ??= {})[i] = dye = fx.tool; }
  const wash = id === "milk" ? 0.42 : 0.12;
  const target = dye ? blend(colorAt(dye, jarPH(i)), nat, wash) : nat;
  const t = fx && dye === fx.tool ? clamp((fx.t - 0.35) / 0.55, 0, 1) : 1;
  const body = P(d);
  ctx.save(); ctx.translate(1, 0.7); ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.fill(body); ctx.restore();
  ctx.save(); ctx.clip(body);
  ctx.fillStyle = rgb(t < 1 ? nat : target); ctx.fillRect(-24, level, 48, -level + 2);
  if (t < 1 && t > 0) { // the dye sinks and spreads
    ctx.fillStyle = rgb(target, 0.85);
    for (let j = 0; j < 7; j++) { const a = j * 1.9; ctx.beginPath(); ctx.ellipse(Math.cos(a) * 12 * t, level + 5 + -level * t * (0.25 + 0.75 * rnd(j, 3)), 5 + 20 * t * t, 4 + 16 * t * t, a, 0, TAU); ctx.fill(); }
  }
  ctx.fillStyle = "rgba(43,31,26,.16)"; ctx.fillRect(9, level, 14, -level + 2);
  line(ctx, INK, 1.2, -24, level, 24, level);
  ctx.restore();
  cut(ctx, body, null, 2.1);
  cut(ctx, disc(0, top, neck + 1.6, 2.6), "#fff", 1.7, 0.4);
  if (id === "soap") for (let j = 0; j < 3; j++) cut(ctx, disc(-6 + j * 6, top - 3 - ((clock * 5 + j * 7) % 12), 1.6 + j * 0.4), "rgba(255,255,255,.7)", 0.9, 0);
  if (bits & 6) { // a paper strip left leaning on the rim
    const strip = fx && (fx.tool === "paper" || fx.tool === "litmus") ? fx.tool : s._strip?.[i] ?? (bits & 2 ? "paper" : "litmus");
    if (fx?.tool === strip) (s._strip ??= {})[i] = strip;
    ctx.save(); ctx.translate(neck - 2, top - 4); ctx.rotate(0.35); cut(ctx, rect(-2.6, -12, 5.2, 20, 0.6), "#f5e6b8", 1.1, 0.4); ctx.fillStyle = rgb(colorAt(strip, jarPH(i))); ctx.fillRect(-1.8, -11.2, 3.8, 9); ctx.restore();
  }
  cut(ctx, disc(0, -19, 10.4), CREAM, 1.3, 0.5);
  at(ctx, 0, -19, 1, () => badge(ctx, id));
}
function drawSealed(ctx) {
  cut(ctx, "M-6,-50 L-6,-44 Q-15,-40 -15,-32 L-15,-4 Q-15,0 -11,0 L11,0 Q15,0 15,-4 L15,-32 Q15,-40 6,-44 L6,-50 Z", "#53483f", 2.1);
  cut(ctx, rect(-9, -58, 18, 9, 2), RED, 1.8);
  cut(ctx, rect(-13, -33, 26, 24, 2), "#f4c63a", 1.4);
  cut(ctx, "M0,-31 L10,-13 L-10,-13 Z", CREAM, 1.5, 0.3);
  line(ctx, INK, 2.2, 0, -26, 0, -20); line(ctx, INK, 2.4, 0, -16.2, 0, -16);
}
// tools: origin where they act (tip of the dropper, dipped end of the paper)
function drawTool(ctx, id, on = false) {
  if (id === "cabbage" || id === "phenol") {
    const c = id === "cabbage" ? "#8b4aa6" : "#eef2f4";
    cut(ctx, "M-2,0 L-2,-12 L-11,-20 L-11,-44 Q-11,-48 -7,-48 L7,-48 Q11,-48 11,-44 L11,-20 L2,-12 L2,0 Z", "#fdfaf0", 1.9);
    ctx.save(); ctx.clip(P("M-2,0 L-2,-12 L-11,-20 L-11,-44 Q-11,-48 -7,-48 L7,-48 Q11,-48 11,-44 L11,-20 L2,-12 L2,0 Z")); ctx.fillStyle = c; ctx.fillRect(-12, -40, 24, 41); ctx.restore();
    cut(ctx, "M-2,0 L-2,-12 L-11,-20 L-11,-44 Q-11,-48 -7,-48 L7,-48 Q11,-48 11,-44 L11,-20 L2,-12 L2,0 Z", null, 1.9);
    if (id === "cabbage") at(ctx, 0, -31, 0.31, () => cabbage(ctx));
    else { cut(ctx, rect(-8, -38, 16, 12, 1.5), CREAM, 1.1, 0.4); cut(ctx, disc(-3, -32, 2.6), "#fff", 0.9, 0); cut(ctx, disc(3, -32, 2.6), "#e23a92", 0.9, 0); }
    if (on) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 4 + ((on * 30) % 14), 2.2, 0, TAU); ctx.fill(); }
  } else if (id === "paper" || id === "litmus") {
    if (id === "paper") { cut(ctx, rect(-13, -48, 26, 20, 3), CREAM, 1.7); for (let i = 0; i < 6; i++) { ctx.fillStyle = rgb(colorAt("paper", i * 2.6)); ctx.fillRect(-10.5 + i * 3.6, -44, 3, 11); } }
    else { cut(ctx, rect(-12, -48, 24, 18, 3), "#8a56a8", 1.7); cut(ctx, rect(-7, -44, 14, 8, 1), CREAM, 0.9, 0.3); }
    cut(ctx, rect(-3.4, -31, 6.8, 31, 0.8), id === "paper" ? "#efc648" : "#8a56a8", 1.5, 0.5);
  } else {
    cut(ctx, rect(-2.6, -16, 5.2, 16, 2.4), "#cfd9da", 1.5, 0.4);
    cut(ctx, rect(-9.5, -48, 19, 33, 4), DEEP, 1.9);
    cut(ctx, rect(-7, -44, 14, 10, 1.5), "#d8ead2", 1.1, 0.3);
    txt(ctx, "pH", 0, -38.6, { size: 7.5, weight: 800, align: "center" });
    cut(ctx, disc(-3.4, -28, 1.8), RED, 0.8, 0); cut(ctx, disc(3.4, -28, 1.8), OCHRE, 0.8, 0);
  }
}
/** The red cabbage, half cut: origin in the middle, radius about 26. */
function cabbage(ctx) {
  cut(ctx, "M-25,4 Q-30,-10 -20,-18 Q-16,-27 -4,-25 Q8,-30 17,-21 Q28,-17 26,-3 Q31,9 21,17 Q14,27 0,24 Q-14,28 -20,17 Q-28,13 -25,4 Z", "#7a3f8f", 2.4);
  cut(ctx, "M-17,8 Q-22,-8 -11,-15 Q0,-22 12,-14 Q22,-6 17,8 Q12,19 0,18 Q-13,19 -17,8 Z", "#a566b4", 1.6, 0.5);
  for (const [a, b, c, d, e, f] of [[-23, 8, -20, 16, -10, 21], [22, 6, 20, 15, 11, 20], [-21, -14, -14, -22, -4, -21], [8, -22, 17, -18, 21, -9]]) line(ctx, "#dcb9e2", 1.5, a, b, c, d, e, f);
}
/** Detective Bắp Cải Tím: origin in the middle of the head. */
function detective(ctx, clock, mood) {
  const bob = Math.sin(clock * 2.2) * 0.8, blink = clock % 4.3 > 4.15;
  ctx.translate(0, bob);
  cut(ctx, "M-15,22 Q-20,40 -14,40 L14,40 Q20,40 15,22 Z", LEAF, 2.2);
  cabbage(ctx);
  ctx.fillStyle = "#f3dcef"; ctx.beginPath(); ctx.ellipse(0, 4, 14.5, 12, 0, 0, TAU); ctx.fill();
  for (const k of [-1, 1]) {
    cut(ctx, disc(k * 7, 1, 6.2), "#d9eef0", 2, 0.4);
    if (blink) line(ctx, INK, 1.6, k * 7 - 3, 1.5, k * 7 + 3, 1.5);
    else { ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(k * 7 + 0.8, 1.6, 2.3, 0, TAU); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(k * 7 + 1.6, 0.7, 0.8, 0, TAU); ctx.fill(); }
  }
  line(ctx, INK, 1.8, -1.2, 0.4, 1.2, 0.4);
  if (mood === "warn") line(ctx, INK, 1.7, -4, 12.4, 0, 9.6, 4, 12.4);
  else if (mood === "good") cut(ctx, "M-5,9 Q0,17 5,9 Z", RED, 1.4, 0);
  else line(ctx, INK, 1.7, -4, 10, 0, 13.4, 4, 10);
  cut(ctx, "M0,-37 Q12,-27 30,-15 Q0,-7 -30,-15 Q-12,-27 0,-37 Z", "#eccb7c", 2.3); // conical hat
  for (const [a, b] of [[-19, -13.5], [-7, -11.4], [7, -11.4], [19, -13.5]]) line(ctx, "#a97c2e", 1, a * 0.12, -34, a * 0.8, -21, a, b);
  // the glass in his hand
  line(ctx, BROWN, 3.6, 24, 33, 29, 22); cut(ctx, disc(31, 14, 8), "rgba(216,238,240,.75)", 2.4, 0.4); line(ctx, "#fff", 1.6, 27.4, 13, 28, 10, 31, 9);
}
function drawSack(ctx, tilt = 0) { // origin in the middle
  ctx.rotate(tilt);
  cut(ctx, "M-15,-20 Q-23,0 -18,20 Q0,26 18,20 Q23,0 15,-20 Z", "#ead9ae", 2.2);
  cut(ctx, "M-15,-20 Q-10,-28 -4,-23 Q0,-29 5,-23 Q11,-28 15,-20 Q0,-15 -15,-20 Z", "#fff", 1.8, 0.5);
  txt(ctx, "VÔI", 0, 2, { size: 12, weight: 800, align: "center", color: DEEP });
  for (const x of [-12, 12]) line(ctx, "#b99a5a", 1, x, -10, x * 1.25, 4, x * 1.1, 15);
}
function drawLadle(ctx, full = true) { // origin in the bowl
  line(ctx, BROWN, 4.4, 9, -5, 27, -26);
  if (full) cut(ctx, "M-12,-3 Q-6,-13 0,-11 Q8,-13 12,-3 Z", "#fff", 1.4, 0.3);
  cut(ctx, "M-14,-4 Q-13,12 0,12 Q13,12 14,-4 Z", "#b9854d", 2);
}
function drawGate(ctx, open) { // origin in the middle
  cut(ctx, rect(-17, -22, 34, 42, 2), "#b9b0a0", 2);
  cut(ctx, rect(-10, -10, 20, 30), "#4b8f98", 1.6);
  cut(ctx, rect(-11, -12 - open * 12, 22, 22, 1), BROWN, 1.8);
  line(ctx, INK, 2.4, 0, -12 - open * 12, 0, -28); line(ctx, INK, 2.4, -7, -28, 7, -28);
}
/** A shrimp swimming to the right; origin in the middle, about 60 long. */
function drawShrimp(ctx, zone, wag) {
  const c = { low: ["#d9d3c0", "#b9ad92"], good: ["#e79a62", "#c9682f"], high: ["#d9797a", "#a83a45"] }[zone];
  for (const k of [-3, 3]) line(ctx, INK, 1, 24, -4, 38, -14 + k + wag * 3, 48, -6 + k * 2 + wag * 5);
  for (let i = 0; i < 5; i++) line(ctx, INK, 1.2, 12 - i * 7, 6, 10 - i * 7, 12 + Math.sin(wag * 3 + i) * 2);
  cut(ctx, "M-26,4 L-37,-3 L-35,5 L-39,12 L-27,8 Z", c[1], 1.6);
  cut(ctx, "M27,-2 Q22,-10 8,-10 Q-12,-13 -27,3 L-26,8 Q-8,4 6,7 Q20,8 27,-2 Z", c[0], 1.9);
  for (const x of [-18, -10, -2, 6]) line(ctx, c[1], 1.5, x, -6 - (x + 18) * 0.12, x + 3, 0, x - 1, 5);
  cut(ctx, disc(20, -4, 1.9), "#fff", 1, 0); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(20.4, -4, 1, 0, TAU); ctx.fill();
  if (zone !== "good") line(ctx, INK, 1.1, 17.5, -7.6, 22.5, -6);
}
const HYDRANGEA = { xanh: "#5b86d6", tím: "#9a72c4", hồng: "#e88aa6" };
/** A plant in the ground; g is how far it has grown (0–1), ok whether the soil suits it. */
function drawPlant(ctx, id, g, ok, flower, clock) {
  const sway = Math.sin(clock * 1.4) * 0.02;
  ctx.rotate(sway); ctx.scale(0.35 + 0.65 * g, 0.35 + 0.65 * g);
  const leaf = ok ? [LEAF, DEEP] : ["#c9b04a", "#96803a"], droop = ok ? 0 : 7;
  if (id === "tea") {
    line(ctx, BROWN, 3.4, 0, 0, 0, -18);
    for (const [x, y, r] of [[-15, -14, 13], [15, -14, 13], [0, -26, 16], [-8, -10, 12], [9, -10, 12]]) cut(ctx, disc(x, y + droop * 0.3, r, r * 0.86), leaf[1], 2);
    ctx.fillStyle = leaf[1]; ctx.beginPath(); ctx.ellipse(0, -15 + droop * 0.3, 19, 11, 0, 0, TAU); ctx.fill();
    for (let i = 0; i < 17; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / 17), x = q * 25 * Math.cos(a), y = -19 + q * 16 * Math.sin(a) + droop * 0.3; at(ctx, x, y, 0.92, () => cut(ctx, "M0,5 Q-5.5,-1 0,-9 Q5.5,-1 0,5 Z", i % 3 ? leaf[0] : ok ? "#b3cf5e" : "#dcc877", 1.1, 0.3), (x / 25) * 1 + (ok ? 0 : (i % 2 ? 1.2 : -1.2))); }
  } else if (id === "tomato") {
    line(ctx, "#b08a52", 2.6, 6, 2, 6, -58); line(ctx, leaf[1], 3.2, 0, 0, -4, -26, 4, -52);
    for (const [x, y, r] of [[-13, -16, -0.9], [15, -22, 0.9], [-12, -34, -0.7], [15, -42, 0.8], [-3, -54, -0.2]]) at(ctx, x * 0.25, y + 5, 1, () => cut(ctx, `M0,0 Q-9,-4 -7,-13 L-3,-11 L0,-20 L3,-11 L7,-13 Q9,-4 0,0 Z`, leaf[0], 1.5, 0.5), r * (ok ? 1 : 1.9));
    if (ok) for (const [x, y] of [[-10, -9], [11, -14], [-9, -27], [12, -33]]) { cut(ctx, disc(x, y, 5.6), RED, 1.6, 0.6); line(ctx, "#ffd9c9", 1.4, x - 2.4, y - 1, x - 2, y - 3, x, y - 3.4); }
  } else {
    line(ctx, leaf[1], 3, 0, 0, 0, -26);
    for (const [x, r] of [[-1, -1.15], [1, 1.15], [-1, -0.55], [1, 0.55]]) at(ctx, 0, -5, 1, () => cut(ctx, "M0,0 Q-9,-9 0,-25 Q9,-9 0,0 Z", x < 0 ? LEAF : "#4d7f3c", 1.6, 0.5), r);
    if (g > 0.3) for (const [bx, by, br] of [[-13, -32, 12], [12, -35, 12.5], [0, -46, 13.5]]) {
      cut(ctx, disc(bx, by, br * g), HYDRANGEA[flower], 1.9);
      for (let i = 0; i < 7; i++) { const a = i * 0.9 + bx, q = i ? br * 0.62 * g : 0, x = bx + q * Math.cos(a), y = by + q * Math.sin(a); ctx.fillStyle = "rgba(255,255,255,.6)"; for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.arc(x + 1.7 * Math.cos(j * 1.57 + a), y + 1.7 * Math.sin(j * 1.57 + a), 1.4, 0, TAU); ctx.fill(); } ctx.fillStyle = INK; ctx.fillRect(x - 0.5, y - 0.5, 1, 1); }
    }
  }
}
const star = (ctx, x, y, r, fill, w = 1.4) => { const p = new Path2D(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = r * (i % 2 ? 0.45 : 1); p.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); } p.closePath(); cut(ctx, p, fill, w, 0.4); };

// ---------- backgrounds: drawn once per size, then copied ----------
const plates = new Map();
function plate(ctx, key, w, h, draw) {
  const dpr = ctx.getTransform().a || 1;
  const id = `${key}|${w}|${h}|${dpr}`;
  let c = plates.get(id);
  if (!c) {
    c = document.createElement("canvas"); c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
    const x = c.getContext("2d"); x.scale(dpr, dpr); draw(x);
    if (plates.size > 12) plates.clear();
    plates.set(id, c);
  }
  ctx.drawImage(c, 0, 0, w, h);
}
function hills(c, y, h, w, color, seed, width) {
  const p = new Path2D(); p.moveTo(-5, y + h * 3);
  for (let i = 0; i <= 5; i++) { const x = (w / 5) * i; p.quadraticCurveTo(x - w * 0.05, y - h * (0.3 + rnd(i, seed)), x + w * 0.1, y + h * 0.35 * rnd(i, seed + 1)); }
  p.lineTo(w + 9, y + h * 3); p.closePath(); cut(c, p, color, width);
}
function cloud(c, x, y, k, fill = CREAM) { at(c, x, y, k, () => { cut(c, "M-34,8 Q-44,-4 -30,-9 Q-27,-22 -11,-18 Q0,-29 13,-19 Q30,-22 31,-8 Q44,-3 35,8 Z", fill, 2); line(c, INK, 1.4, -20, 0, -14, -8, -5, -2); line(c, INK, 1.4, 6, -2, 14, -10, 21, -3); }); }
function palm(c, x, y, k) { at(c, x, y, k, () => { line(c, INK, 7.4, 0, 0, 5, -45, 1, -88); line(c, BROWN, 4.4, 0, 0, 5, -45, 1, -88); for (const [a, b] of [[-30, -88], [-24, -108], [-6, -118], [14, -116], [30, -104], [33, -84]]) { line(c, INK, 7.4, 1, -88, a * 0.6, b - 8, a, b + 10); line(c, DEEP, 4.6, 1, -88, a * 0.6, b - 8, a, b + 10); } }); }
function house(c, x, y, k) { at(c, x, y, k, () => { cut(c, rect(-26, -26, 52, 26), "#e9cf95", 2); cut(c, "M-36,-23 L-20,-50 L20,-50 L36,-23 Z", BROWN, 2.2); for (let i = -2; i < 3; i++) line(c, INK, 1, i * 7, -49, i * 13, -25); cut(c, rect(-7, -19, 14, 19), "#5a3b26", 1.6, 0); }); }
function paintScene(c, s, g) {
  const { w, sc, small } = g, u = small ? 0.55 : 1, bottom = sc.y + sc.h;
  c.fillStyle = PAPER; c.fillRect(0, 0, w, g.h);
  c.save(); c.beginPath(); c.rect(0, sc.y, w, g.strip.y + g.strip.h + g.gap - sc.y); c.clip();
  if (s.job === "shelf") {
    c.fillStyle = "#efd9a5"; c.fillRect(0, sc.y, w, sc.h + 200);
    for (let i = 0; i < w / 9; i++) line(c, "rgba(140,90,52,.13)", 1, i * 9 + rnd(i, 1) * 4, sc.y, i * 9 + rnd(i, 2) * 4, bottom + 90);
    const q = shelfGeo(g);
    // a window on bamboo, garlic on a string
    at(c, w * (small ? 0.5 : 0.52), sc.y + (small ? 24 : 62), u, () => {
      cut(c, rect(-70, -46, 140, 88, 3), "#c4ded4", 2.6);
      for (const x of [-48, -20, 14, 44]) { line(c, DEEP, 5, x, 42, x + 6, -46); for (let y = -30; y < 40; y += 20) line(c, INK, 1.2, x - 2, y, x + 7, y); at(c, x + 4, -16, 1, () => cut(c, "M0,0 Q10,-6 22,0 Q10,5 0,0 Z", LEAF, 1.2, 0.4), 0.4); }
      line(c, INK, 2.6, 0, -46, 0, 42);
    });
    for (const x of small ? [0.12, 0.88] : [0.1, 0.17, 0.88]) { const gx = w * x; line(c, "#a97c2e", 2 * u, gx, sc.y, gx, sc.y + 44 * u); for (let i = 0; i < 4; i++) at(c, gx + (i % 2 ? 6 : -6) * u, sc.y + (16 + i * 9) * u, u, () => cut(c, "M0,-8 Q8,-3 7,4 Q4,8 0,8 Q-4,8 -7,4 Q-8,-3 0,-8 Z", x === 0.17 ? RED : "#fbf3e2", 1.4, 0.5)); }
    cut(c, rect(-6, q.board, w + 12, small ? 6 : 12), "#a9713d", small ? 1.6 : 2.4);
    c.fillStyle = "#c98f55"; c.fillRect(0, q.trays[0].y + q.trays[0].h * 0.42, w, 400); line(c, INK, small ? 1.6 : 2.4, 0, q.trays[0].y + q.trays[0].h * 0.42, w, q.trays[0].y + q.trays[0].h * 0.42);
    for (let i = 0; i < 9; i++) line(c, "rgba(74,44,24,.35)", 1.2, rnd(i, 7) * w, bottom - 8 + i * 11 * u, rnd(i, 7) * w + 60 * u, bottom - 12 + i * 11 * u, rnd(i, 7) * w + 130 * u, bottom - 8 + i * 11 * u);
  } else if (isBench(s.job)) {
    c.fillStyle = "#dfeadb"; c.fillRect(0, sc.y, w, sc.h + 200);
    hills(c, sc.y + sc.h * 0.36, sc.h * 0.2, w, "#a9c6b4", 3, small ? 1.2 : 1.8);
    // rice terraces, step under step
    const tints = ["#d9cf74", "#b9c860", "#cfb95a", "#9fbd62", "#c7b05a", "#8fb05a"];
    for (let i = 0; i < 6; i++) { const y = sc.y + sc.h * (0.5 + i * 0.1); const p = new Path2D(); p.moveTo(-5, y + 8); for (let j = 0; j <= 6; j++) p.quadraticCurveTo((w / 6) * (j - 0.5), y - (8 + rnd(i, j) * 14) * u, (w / 6) * j, y + (rnd(i, j + 9) * 10 - 2) * u); p.lineTo(w + 9, bottom + 240); p.lineTo(-9, bottom + 240); p.closePath(); cut(c, p, tints[i], small ? 1 : 1.5); }
    c.fillStyle = "rgba(247,235,207,.5)"; c.fillRect(0, sc.y, w, sc.h + 200);
  } else if (s.job === "pond") {
    const q = pondGeo(g);
    c.fillStyle = SKY; c.fillRect(0, sc.y, w, sc.h + 200);
    hills(c, sc.y + (q.top - sc.y) * 0.55, (q.top - sc.y) * 0.35, w, "#8fb39a", 5, small ? 1.2 : 1.8);
    house(c, w * 0.17, q.top - 6 * u, 1.25 * u); house(c, w * 0.29, q.top - 3 * u, 0.9 * u); palm(c, w * 0.07, q.top - 2, 0.95 * u); palm(c, w * 0.74, q.top - 2, 0.9 * u);
    cut(c, poly(-9, q.top - 5 * u, w * 0.3, q.top - 9 * u, w * 0.7, q.top - 6 * u, w + 9, q.top - 9 * u, w + 9, q.top + 40, -9, q.top + 40), "#b98a4c", small ? 1.4 : 2.2);
    for (let i = 0; i < 26; i++) line(c, DEEP, 1.6 * u, (w / 26) * i + 4, q.top - 5 * u, (w / 26) * i + 1, q.top - (13 + 6 * rnd(i, 2)) * u);
    c.fillStyle = "#7fb7b0"; c.fillRect(0, q.top, w, 500); line(c, INK, small ? 1.8 : 2.6, 0, q.top, w, q.top);
    for (const x of [0.8, 0.9, 0.985]) cut(c, rect(w * x, q.top - 4 * u, 9 * u, 62 * u, 2), BROWN, small ? 1.2 : 1.9); // a jetty for the sample glass
    cut(c, rect(w * 0.775, q.top - 12 * u, w * 0.3, 12 * u, 2), "#c08a52", small ? 1.4 : 2.2);
  } else {
    c.fillStyle = "#cfe3d2"; c.fillRect(0, sc.y, w, sc.h + 200);
    cut(c, disc(w * 0.12, sc.y + sc.h * 0.18, small ? 13 : 30), "#eb9a52", small ? 1.4 : 2.2);
    hills(c, sc.y + sc.h * 0.28, sc.h * 0.14, w, "#9cc09a", 8, small ? 1.2 : 1.8);
    house(c, w * 0.86, sc.y + sc.h * 0.4, 1.5 * u); palm(c, w * 0.72, sc.y + sc.h * 0.42, 1.05 * u); cloud(c, w * 0.42, sc.y + sc.h * 0.12, 1.1 * u);
    const fy = sc.y + sc.h * 0.46, fh = 60 * u; // bamboo fence
    for (let i = 0; i < w / (17 * u); i++) cut(c, rect(i * 17 * u, fy - fh + rnd(i, 4) * 8 * u, 7.5 * u, fh + 12, 3 * u), "#d8bd6c", small ? 0.9 : 1.4, 0.5);
    for (const k of [0.3, 0.75]) cut(c, rect(-5, fy - fh * k, w + 10, 5.5 * u, 2), "#b9964a", small ? 0.9 : 1.4, 0.5);
    c.fillStyle = "#a9bf6a"; c.fillRect(0, fy, w, 500); line(c, INK, small ? 1.2 : 1.8, 0, fy, w, fy);
    for (const b of bedGeo(g)) {
      const e = disc(b.cx - b.w * 0.06, b.soil + 9 * u, b.w * 0.43, 34 * u); cut(c, e, "#7d5030", small ? 1.5 : 2.2);
      for (let i = 0; i < 12; i++) line(c, i % 2 ? "#5c3720" : "#a9744a", 2 * u, b.cx + (rnd(i, b.cx) - 0.62) * b.w * 0.6, b.soil + (rnd(i, 6) * 30 - 5) * u, b.cx + (rnd(i, b.cx) - 0.62) * b.w * 0.6 + 8 * u, b.soil + (rnd(i, 6) * 30 - 7) * u);
    }
  }
  c.restore();
  paintScale(c, s, g);
  for (let i = 0; i < (w * g.h) / 1500; i++) { c.fillStyle = i % 3 ? "rgba(255,255,255,.38)" : "rgba(140,90,52,.16)"; c.fillRect(rnd(i, 1) * w, rnd(i, 2) * g.h, 1 + rnd(i, 3) * 2.4, 0.9); } // shell specks in the paper
}
/** The scale itself: band in the colours of the tool in hand, H⁺ and OH⁻ wedges, numbers, words. */
function paintScale(c, s, g) {
  const { ruler: r, band: b, small, X } = g;
  cut(c, rect(r.x, r.y, r.w, r.h, small ? 6 : 10), CREAM, small ? 1.4 : 2, 1);
  const grad = c.createLinearGradient(X(0), 0, X(14), 0);
  for (let i = 0; i <= 56; i++) grad.addColorStop(i / 56, rgb(colorAt(s.tool, i / 4)));
  cut(c, rect(X(0) - 7, b.y, X(14) - X(0) + 14, b.h, 4), grad, small ? 1.3 : 2, 0);
  // one strip shared by the two ions: H⁺ narrows to the right, OH⁻ to the left, equal halves at 7
  const wy = b.y + b.h + (small ? 2 : 4), wh = small ? 6 : 12;
  c.fillStyle = "#d2607a"; c.fill(poly(X(0), wy, X(14), wy, X(0), wy + wh));
  c.fillStyle = "#4b8fa6"; c.fill(poly(X(14), wy, X(14), wy + wh, X(0), wy + wh));
  cut(c, rect(X(0), wy, X(14) - X(0), wh), null, small ? 0.8 : 1.3);
  for (let i = 0; i <= 14; i++) {
    line(c, "rgba(43,31,26,.75)", small ? 0.8 : 1.2, X(i), b.y + b.h - (small ? 4 : 7), X(i), b.y + b.h);
    txt(c, String(i), X(i), wy + wh + (small ? 7.5 : 11), { size: small ? 11 : 16, weight: i === 7 ? 800 : 700, align: "center", color: i === 7 ? SIDE_COLOR.neutral : INK });
  }
  const y = r.y + r.h - (small ? 6.5 : 12), size = small ? 9 : 13.5;
  txt(c, small ? "← càng acid, H⁺ nhiều" : "← càng acid: H⁺ càng nhiều", X(0) - 5, y, { size, weight: 700, color: SIDE_COLOR.acid });
  txt(c, "trung tính", X(7), y, { size, weight: 800, color: SIDE_COLOR.neutral, align: "center" });
  txt(c, small ? "OH⁻ nhiều, càng base →" : "OH⁻ càng nhiều: càng base →", X(14) + 5, y, { size, weight: 700, color: SIDE_COLOR.base, align: "right" });
}

// ---------- the live picture ----------
function pill(ctx, r, { fill = CREAM, color = INK, text, size, weight = 700, hot, down, stroke = INK, width = 1.8, radius } = {}) {
  ctx.save(); ctx.translate(0, down ? 1.5 : hot ? -1 : 0);
  ctx.fillStyle = "rgba(43,31,26,.28)"; ctx.fill(rect(r.x + 1.5, r.y + (down ? 1 : 3), r.w, r.h, radius ?? r.h / 2));
  cut(ctx, rect(r.x, r.y, r.w, r.h, radius ?? r.h / 2), fill, hot ? width + 0.7 : width, 0);
  ctx.strokeStyle = stroke;
  if (text) txt(ctx, text, r.x + r.w / 2, r.y + r.h / 2 + 0.5, { size, weight, color, align: "center", maxW: r.w - 8 });
  ctx.restore();
}
function drawTabs(ctx, s, g) {
  ctx.fillStyle = "#8f2d20"; ctx.fillRect(0, 0, g.w, g.tabH); line(ctx, INK, g.small ? 1.6 : 2.4, 0, g.tabH, g.w, g.tabH);
  for (const b of tabs(g)) {
    const on = s.job === b.id, won = s._won[b.id], hot = s._hover === `tab${b.id}`, m = g.small ? 1.5 : 4;
    if (on) { ctx.save(); ctx.beginPath(); ctx.rect(b.x, 0, b.w, b.h + 1.5); ctx.clip(); cut(ctx, rect(b.x + m, m + 1, b.w - 2 * m, b.h + 6, g.small ? 5 : 8), PAPER, g.small ? 1.4 : 2, 0); ctx.restore(); }
    else if (hot) { ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.fill(rect(b.x + m, m, b.w - 2 * m, b.h - 2 * m, 7)); }
    const size = g.small ? 9.5 : 14.5, color = on ? INK : "#ffeccb", r = g.small ? 6.4 : 11, y = b.h / 2 + 0.5;
    ctx.font = `700 ${size}px ${FONT}`;
    const name = g.small ? JOBS[b.id].brief : JOBS[b.id].name;
    const maxW = b.w - 2 * m - r * 2 - (g.small ? 6 : 14), tw = Math.min(maxW, ctx.measureText(name).width), x0 = b.x + b.w / 2 - (tw + r * 2 + 4) / 2;
    if (won) star(ctx, x0 + r, y, r + 1.5, "#f5c93a", 1.2); else { ctx.fillStyle = on ? RED : "#ffeccb"; ctx.beginPath(); ctx.arc(x0 + r, y, r, 0, TAU); ctx.fill(); }
    txt(ctx, String(b.n), x0 + r, y + 0.5, { size: r * 1.35, weight: 800, align: "center", color: won ? INK : on ? "#fff" : "#8f2d20" });
    txt(ctx, name, x0 + r * 2 + 4, y + 0.5, { size, weight: 700, color, maxW });
  }
}

/** What the detective says when nothing has just happened. */
function guide(s) {
  const q = question(s);
  const guess = q && s[guessKey(q)] ? `Em đoán: ${QUESTIONS[q].options[s[guessKey(q)] - 1]}. ` : "";
  if (q && !guess) return QUESTIONS[q].text;
  if (s.job === "shelf") {
    const done = JARS.filter((_, i) => jarSettled(s, i)).length;
    if (done === JARS.length) return DONE_WORDS.shelf;
    if (done > 2) return `Đã có bằng chứng cho ${done}/8 lọ. Lọ nào chưa đúng khay hoặc chưa rõ thì thử tiếp. Không nếm, không sờ!`;
    return "Kệ bếp lẫn lộn: lọ nào acid, trung tính, base? Kéo từng lọ vào khay em đoán, rồi kéo nước bắp cải tím tới lọ để kiểm tra.";
  }
  if (s.job === "tenfold") {
    if (q === "strong") return `${guess}${s.source === "hcl" ? "Kéo ống nhỏ giọt từ cốc HCl sang cốc nước bên cạnh: 1 phần HCl, 9 phần nước." : "Chạm chai HCl để bắt đầu."}`;
    if (q === "weak") return `${guess}${s.source === "vinegar" ? "Kéo ống nhỏ giọt sang cốc nước kế bên để thử." : "Chạm chai Giấm rồi pha loãng như lúc nãy."}`;
    return DONE_WORDS.tenfold;
  }
  if (s.job === "hundred") {
    if (!q) return DONE_WORDS.hundred;
    if (s.source !== "hcl") return `${guess}Chạm chai HCl để pha cốc pH 3 và cốc pH 5.`;
    return s.dilHcl < 3 ? `${guess}Pha loãng tiếp cho tới khi có cốc pH 5.` : `${guess}Giờ kéo kính A tới cốc pH 3, kính B tới cốc pH 5 rồi đếm chấm H⁺.`;
  }
  if (s.job === "endless") return q ? `${guess}${s.source === "hcl" ? "Pha loãng tới cốc cuối cùng, nhìn các cốc bám dần tới vạch 7." : "Chạm chai HCl để thử với acid."}` : DONE_WORDS.endless;
  if (s.job === "pond") return `${guess}${pondWords(s)}`;
  if (s.job === "garden") return missionMet(s, "garden") ? DONE_WORDS.garden : `${guess}Đo nước ngâm đất từng luống, rồi trồng chè, cà chua, cẩm tú cầu vào luống hợp. Bác Ba đặt hoa hồng.`;
  return "";
}
function drawBubble(ctx, s, g) {
  const b = g.bub, face = g.small ? 48 : 88;
  const x = b.x + face, w = b.w - face;
  const msg = s._msg, tone = msg?.tone ?? "";
  const card = new Path2D(); card.roundRect(x, b.y, w, b.h, g.small ? 9 : 14);
  ctx.fillStyle = "rgba(43,31,26,.22)"; ctx.fill(rect(x + 2, b.y + 3, w, b.h, 12));
  cut(ctx, card, CREAM, g.small ? 1.6 : 2.2, 0);
  const ty = b.y + b.h * 0.55;
  ctx.fillStyle = CREAM; ctx.fill(poly(x + 2, ty - 7, x - (g.small ? 6 : 12), ty + 1, x + 2, ty + 7)); line(ctx, INK, g.small ? 1.6 : 2.2, x + 0.5, ty - 7, x - (g.small ? 6 : 12), ty + 1, x + 0.5, ty + 7);
  at(ctx, b.x + face / 2 - (g.small ? 3 : 5), b.y + b.h * (g.small ? 0.52 : 0.5), g.small ? 0.7 : 1.24, () => detective(ctx, s._clock, tone));
  const buttons = guessButtons(s, g), px = g.small ? 8 : 16;
  let top = b.y + (g.small ? 3 : 7), h = b.h - (g.small ? 6 : 13);
  if (!g.small) { txt(ctx, `Vụ ${JOB_IDS.indexOf(s.job) + 1}. ${JOBS[s.job].goal}`, x + px, top + 8, { size: 13, weight: 700, color: PLUM }); top += 17; h -= 17; }
  if (buttons.length) h -= buttons[0].h + (g.small ? 3 : 4);
  let text = msg?.text ?? guide(s);
  if (s._probe) text = scaleWords(s.probe);
  const pending = s.job === "pond" && s._wait;
  if (pending && !s._probe) text = s._drag?.kind === "sack" ? `Đang rắc: ${vn(s.lime, 1)} kg. Thả bao ra để dừng.` : "Vôi đang hòa ra khắp ao, chờ máy đo đứng yên…";
  if (s._fx?.t < 0.95 && s._fx.type === "tool" && !s._probe && !msg) text = { cabbage: "Nhỏ vài giọt nước bắp cải tím…", phenol: "Nhỏ vài giọt phenolphthalein…", paper: "Nhúng giấy pH…", litmus: "Nhúng quỳ tím…", meter: "Nhúng đầu đo…" }[s._fx.tool];
  if (s._mix?.t < 1 && !msg && !s._probe) text = "Khuấy đều, chờ cốc đứng yên…";
  block(ctx, text, x + px, top, w - 2 * px, h, { size: g.small ? 12 : 17.5, min: g.small ? 8.5 : 12, weight: 650, color: s._probe ? INK : tone === "good" ? GOOD : tone === "warn" ? WARN : INK, lh: g.small ? 1.2 : 1.27 });
  for (const q of buttons) pill(ctx, q, { text: q.text, size: g.small ? 11.5 : 16, hot: s._hover === `guess${q.id}`, down: s._press?.kind === "guess" && s._press.id === q.id, fill: "#ffe3a3", radius: g.small ? 8 : 12 });
}

function slotArt(ctx, s, b, k, clock) {
  if (b.kind === "tool") return drawTool(ctx, b.id);
  if (b.kind === "source") { // reagent bottle
    const mix = { hcl: "#f7f3e4", vinegar: "#e6c582", naoh: "#eef2ea" }[b.id];
    cut(ctx, "M-6,-47 L-6,-38 Q-15,-34 -15,-26 L-15,-3 Q-15,0 -12,0 L12,0 Q15,0 15,-3 L15,-26 Q15,-34 6,-38 L6,-47 Z", mix, 2); cut(ctx, rect(-7.5, -53, 15, 7, 2), { hcl: RED, vinegar: OCHRE, naoh: INDIGO }[b.id], 1.6);
    cut(ctx, rect(-13, -25, 26, 14, 1.5), CREAM, 1.2, 0.3); txt(ctx, SOURCES[b.id].short, 0, -17.6, { size: 9, weight: 800, align: "center", maxW: 23 });
    return;
  }
  if (b.kind === "rinse") { cut(ctx, "M-15,-34 L-11,0 L11,0 L15,-34 Z", "#cfe6e6", 2); for (const x of [-7, 0, 7]) line(ctx, INDIGO, 2, x, -52, x - 1, -42); return; }
  if (b.kind === "fresh") { cloud(ctx, 0, -32, 0.55); for (const x of [-10, 0, 10]) line(ctx, INDIGO, 2, x, -19, x - 3, -8); return; }
  ctx.translate(0, -25);
  if (b.kind === "sack") drawSack(ctx);
  if (b.kind === "ladle") { ctx.translate(-6, 6); drawLadle(ctx); }
  if (b.kind === "swap") drawGate(ctx, s._gate ?? 0);
  if (b.kind === "plant") { ctx.translate(0, 25); cut(ctx, "M-12,-14 L-9,0 L9,0 L12,-14 Z", "#b5653a", 1.7); ctx.translate(0, -13); ctx.scale(0.66, 0.66); drawPlant(ctx, b.id, b.id === "hydrangea" ? 0.95 : 0.8, true, "hồng", clock); }
}
function drawStrip(ctx, s, g) {
  for (const b of slots(s, g)) {
    const active = (b.kind === "tool" && s.tool === b.id && !s._armed) || (b.kind === "source" && s.source === b.id) || s._armed?.id === b.id;
    const planted = b.kind === "plant" && s.beds.includes(PLANT_IDS.indexOf(b.id) + 1);
    const away = (s._drag?.moved && s._drag.kind === b.kind && s._drag.id === b.id) || planted;
    const hot = s._hover === b.kind + b.id;
    pill(ctx, b, { fill: active ? "#ffe3a3" : CREAM, hot, down: s._press?.id === b.id && s._press.kind === b.kind, width: active ? 2.6 : g.small ? 1.4 : 1.8, radius: g.small ? 7 : 10 });
    const wide = !g.small && b.w > 150, k = (g.small ? 26 : wide ? 68 : 48) / 58;
    ctx.save(); if (away) ctx.globalAlpha = 0.25;
    at(ctx, wide ? b.x + 34 : b.x + b.w / 2, wide ? b.y + b.h - 9 : b.y + (g.small ? 27 : 52), k, () => slotArt(ctx, s, b, k, s._clock));
    ctx.restore();
    const [l1, l2] = b.label, size = g.small ? 8.5 : wide ? 14.5 : 12;
    if (wide) { txt(ctx, l1, b.x + 64, b.y + b.h / 2 - (l2 ? 9 : 0), { size, weight: 700, maxW: b.w - 70 }); if (l2) txt(ctx, l2, b.x + 64, b.y + b.h / 2 + 10, { size: size - 1.5, weight: 600, color: SOFT, maxW: b.w - 70 }); }
    else { txt(ctx, l1, b.x + b.w / 2, b.y + b.h - (g.small ? 17 : 24), { size, weight: 700, align: "center", maxW: b.w - 4 }); if (l2) txt(ctx, l2, b.x + b.w / 2, b.y + b.h - (g.small ? 7.5 : 10), { size: size - (g.small ? 0 : 0.5), weight: 600, align: "center", color: SOFT, maxW: b.w - 4 }); }
  }
}

function drawShelf(ctx, s, g) {
  const q = shelfGeo(g), drag = s._drag?.moved ? s._drag : null;
  const p = drag && grip(drag, g);
  const target = drag?.kind === "tool" ? jarAt(s, g, p, 10) : -1;
  // names on the shelf edge
  JARS.forEach((j, i) => {
    const words = { lemon: ["Nước", "chanh"], vinegar: ["Giấm", "ăn"], rain: ["Nước", "mưa"], milk: ["Sữa", "tươi"], water: ["Nước", "tinh khiết"], soda: g.small ? ["Baking", "soda"] : ["Nước", "baking soda"], soap: ["Nước", "xà phòng"], lime: ["Nước", "vôi trong"] }[j.id];
    words.forEach((t, k) => txt(ctx, t, q.slot(i), q.board + (g.small ? 11 + k * 9 : 22 + k * 15), { size: g.small ? 8.5 : 12.5, weight: 700, align: "center", maxW: q.w - 1, halo: "rgba(255,246,222,.85)", color: s.trays[i] ? "rgba(43,31,26,.5)" : INK }));
    if (s.trays[i]) { ctx.save(); ctx.globalAlpha = 0.3; ctx.setLineDash([4, 4]); at(ctx, q.slot(i), q.board, q.k, () => { ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke(P(BODY[SHAPE[j.id]][0])); }); ctx.restore(); }
  });
  at(ctx, q.slot(JARS.length), q.board, q.k, () => drawSealed(ctx));
  ["Chất", "thông cống"].forEach((t, k) => txt(ctx, t, q.slot(JARS.length), q.board + (g.small ? 11 + k * 9 : 22 + k * 15), { size: g.small ? 8.5 : 12.5, weight: 700, align: "center", maxW: q.w - 1, halo: "rgba(255,246,222,.85)", color: WARN }));
  // three trays
  q.trays.forEach((t, i) => {
    const over = drag?.kind === "jar" && inside(p, t, 8), c = SIDE_COLOR[t.side];
    const head = g.small ? 14 : 26;
    cut(ctx, rect(t.x, t.y, t.w, t.h - 2, g.small ? 7 : 12), over ? "#fff1c4" : "rgba(255,248,226,.93)", over ? 3 : g.small ? 1.5 : 2.2, 0);
    ctx.save(); ctx.clip(rect(t.x, t.y, t.w, t.h - 2, g.small ? 7 : 12)); ctx.fillStyle = c; ctx.fillRect(t.x, t.y, t.w, head);
    ctx.fillStyle = "#c9975a"; ctx.fillRect(t.x, t.y + t.h - (g.small ? 17 : 34), t.w, 60); line(ctx, INK, g.small ? 1.1 : 1.6, t.x, t.y + t.h - (g.small ? 17 : 34), t.x + t.w, t.y + t.h - (g.small ? 17 : 34)); ctx.restore();
    cut(ctx, rect(t.x, t.y, t.w, t.h - 2, g.small ? 7 : 12), null, over ? 3 : g.small ? 1.5 : 2.2, 0);
    txt(ctx, ["ACID: pH dưới 7", "TRUNG TÍNH: pH 7", "BASE: pH trên 7"][i], t.x + t.w / 2, t.y + head / 2 + 0.5, { size: g.small ? 10 : 15, weight: 800, color: "#fff", align: "center", maxW: t.w - 8 });
    if (!s.trays.includes(i + 1) && !over) txt(ctx, "kéo lọ vào đây", t.x + t.w / 2, t.y + t.h * 0.52, { size: g.small ? 9.5 : 14, weight: 600, color: "rgba(43,31,26,.5)", align: "center" });
  });
  const order = JARS.map((_, i) => i).sort((a, b) => (drag?.kind === "jar" ? (a === drag.id) - (b === drag.id) : 0));
  for (const i of order) {
    const a = jarNow(s, g, i), e = jarEvidence(s, i), held = drag?.kind === "jar" && drag.id === i;
    ctx.fillStyle = "rgba(43,31,26,.18)"; ctx.beginPath(); ctx.ellipse(a.x + 2, a.y, 19 * a.k, 3.6 * a.k, 0, 0, TAU); ctx.fill();
    at(ctx, a.x, a.y, a.k * (i === target ? 1.08 : 1), () => { if (i === target) { ctx.shadowColor = "#fff2a8"; ctx.shadowBlur = 16; } drawJar(ctx, s, i, s._clock); }, a.rot);
    if (s.trays[i] && !held && !s._fly?.[i]) { // caption: its name, and what is known
      const busy = s._fx?.where === "jar" && s._fx.i === i;
      const side = sideOf(e), ok = side && jarSettled(s, i);
      const t = !e || busy ? "?" : e.exact ? vn(e.lo) : `${vn(e.lo, e.lo % 1 ? 1 : 0)}–${vn(e.hi, e.hi % 1 ? 1 : 0)}`;
      const tight = (a.step ?? 60) < (g.small ? 21 : 44); // a crowded tray: only the jar in hand keeps its caption, the scale shows the rest
      const w = tight ? 60 : Math.min((a.step ?? 60) - 3, g.small ? 33 : 84), shown = !tight || i === s.jar;
      if (shown) txt(ctx, g.small ? t : `${JARS[i].short}`, a.x, a.y + (g.small ? 8 : 11), { size: g.small ? 9 : 12.5, weight: 700, align: "center", maxW: w });
      if (shown && !g.small) txt(ctx, `pH ${t}`, a.x, a.y + 25, { size: 12.5, weight: 800, align: "center", maxW: w, color: busy ? SOFT : ok ? GOOD : side ? WARN : SOFT });
      if (!busy && e) { const bx = a.x + 14 * a.k, by = a.y - 5 * a.k, r = g.small ? 5.4 : 9; cut(ctx, disc(bx, by, r), ok ? GOOD : side ? WARN : OCHRE, g.small ? 1 : 1.5, 0); if (ok) line(ctx, "#fff", r * 0.32, bx - r * 0.45, by, bx - r * 0.08, by + r * 0.4, bx + r * 0.5, by - r * 0.42); else txt(ctx, side ? "×" : "?", bx, by + 0.5, { size: r * 1.6, weight: 800, color: "#fff", align: "center" }); }
    }
  }
}

function drawDots(ctx, x, y, r, count, clock, seed) {
  // even spread over the disc, drifting a little; [n, fill, outline]
  const total = count.reduce((sum, [n]) => sum + Math.min(n, MAX_DOTS), 0);
  if (!total) return;
  const size = clamp((r * 0.62) / Math.sqrt(total), r > 45 ? 1.5 : 1, r * 0.1);
  let i = 0;
  const all = count.flatMap(([n, fill]) => Array(Math.min(n, MAX_DOTS)).fill(fill));
  const jump = total > 7 ? [...Array(total).keys()].sort((a, b) => rnd(a, 5) - rnd(b, 5)) : [...Array(total).keys()];
  for (const fill of all) {
    const j = jump[i++], q = Math.sqrt((j + 0.5) / total) * (r - size * 2.2), a = j * 2.39996 + seed + Math.sin(clock * 0.5 + j) * 0.06;
    const loose = total > 150 ? size * 2.4 : 0; // a crowd without a pattern
    const px = x + (total === 1 ? r * 0.12 * Math.sin(clock) : q * Math.cos(a) + (rnd(j, 8) - 0.5) * loose), py = y + (total === 1 ? r * 0.1 * Math.cos(clock * 0.8) : q * Math.sin(a) + (rnd(j, 9) - 0.5) * loose);
    ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(px, py, size, 0, TAU); ctx.fill();
    if (size > 2.6) { ctx.strokeStyle = INK; ctx.lineWidth = 0.8; ctx.stroke(); if (size > 5) txt(ctx, fill === RED ? "+" : "−", px, py + 0.3, { size: size * 1.7, weight: 800, color: "#fff", align: "center" }); }
  }
}
const LENS_COLOR = { lensA: "#8f2d20", lensB: INDIGO };
function drawCup(ctx, x, y, gw, gh, color, level, alpha = 1) {
  const body = new Path2D(); body.moveTo(x - gw / 2, y - gh); body.lineTo(x - gw * 0.42, y - 2); body.quadraticCurveTo(x - gw * 0.41, y, x - gw * 0.36, y); body.lineTo(x + gw * 0.36, y); body.quadraticCurveTo(x + gw * 0.41, y, x + gw * 0.42, y - 2); body.lineTo(x + gw / 2, y - gh); body.closePath();
  ctx.fillStyle = "rgba(255,255,255,.72)"; ctx.fill(body);
  ctx.save(); ctx.clip(body); ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fillRect(x - gw, y - gh * level, gw * 2, gh); ctx.globalAlpha = 1; ctx.fillStyle = "rgba(43,31,26,.14)"; ctx.fillRect(x + gw * 0.22, y - gh * level, gw, gh); ctx.restore();
  line(ctx, INK, 1, x - gw * 0.47, y - gh * level, x + gw * 0.47, y - gh * level);
  cut(ctx, body, null, gw < 40 ? 1.5 : 2.2);
}
function drawBench(ctx, s, g) {
  const q = benchGeo(s, g), { small } = g, n = dilutions(s);
  // one line per step of the scale
  const [from, to] = q.base ? [7, 12] : [2, 7];
  for (let p = from; p <= to; p++) {
    const y = q.Y(p), seven = p === 7;
    ctx.save(); if (!seven) ctx.setLineDash([small ? 4 : 7, small ? 4 : 7]); line(ctx, seven ? SIDE_COLOR.neutral : "rgba(43,31,26,.42)", seven ? (small ? 2 : 3) : 1, q.axis, y, g.w - 2, y); ctx.restore();
    txt(ctx, String(p), q.axis - (small ? 8 : 12), y, { size: small ? 11 : 17, weight: 800, align: "center", halo: PAPER, color: seven ? SIDE_COLOR.neutral : INK });
  }
  if (!small) txt(ctx, "pH", q.axis - 28, (q.y1 + q.y2) / 2, { size: 16, weight: 800, align: "center", halo: PAPER });
  // the bamboo beam and what each glass is
  cut(ctx, rect(-4, q.beam - (small ? 4 : 8), g.w + 8, small ? 6 : 11, 3), "#d8b35a", small ? 1.3 : 2);
  for (let x = 30; x < g.w; x += small ? 52 : 96) line(ctx, INK, 1.2, x, q.beam - (small ? 4 : 8), x, q.beam + (small ? 2 : 3));
  const color = s.tool === "meter" ? "cabbage" : s.tool;
  const drag = s._drag?.moved ? s._drag : null, over = drag ? colOf(q, grip(drag, g).x) : -1;
  if (showsLens(s)) drawLinks(ctx, s, g, q);
  for (let k = 0; k <= WATER_GLASS; k++) {
    const c = cupAt(s, q, k), has = filled(s, k), water = k === WATER_GLASS, next = k === n + 1 && !water;
    const lab = water ? (small ? "nước" : "nước tinh khiết") : k === 0 ? "gốc" : small ? (k > 3 ? `10${"⁴⁵⁶"[k - 4]}×` : `${10 ** k}×`) : `loãng ${(10 ** k).toLocaleString("vi-VN")}×`;
    txt(ctx, lab, c.x, q.beam - (small ? 9 : 17), { size: small ? 8.5 : 13, weight: 700, align: "center", halo: PAPER, color: has ? INK : SOFT, maxW: q.col - (small ? 2 : 12) });
    ctx.save(); if (!has) ctx.globalAlpha = next ? 0.95 : 0.5;
    const lit = drag && ((drag.kind === "dropper" && next) || (drag.kind === "lens" && has && k === over));
    const rope = q.gw * 0.62;
    for (const e of [-1, 1]) line(ctx, "#8a6a3c", small ? 1.2 : 2, c.x + e * rope, q.beam + 2, c.x + e * rope, c.y + 2);
    cut(ctx, rect(c.x - rope - 3, c.y, rope * 2 + 6, small ? 4 : 7, 2), lit ? "#ffe27a" : "#d8b35a", small ? 1.2 : 1.8, 0.5);
    // mixing: the drop's colour fades from that of the glass before into the mixture
    const mixing = s._mix?.k === k ? clamp(s._mix.t, 0, 1) : 1;
    const truth = has ? glass(s.source, k).pH : 7;
    const col = mixing < 1 ? blend(colorAt(color, 7), colorAt(color, truth), easeOut(mixing)) : colorAt(color, truth);
    if (lit) { ctx.shadowColor = "#fff2a8"; ctx.shadowBlur = 14; }
    drawCup(ctx, c.x, c.y, q.gw, q.gh, rgb(col), has ? 0.72 : 0.64, has ? 0.95 : 0.55);
    ctx.shadowBlur = 0;
    if (mixing < 1) for (let j = 0; j < 5; j++) { ctx.fillStyle = rgb(colorAt(color, glass(s.source, k - 1).pH), (1 - mixing) * 0.8); ctx.beginPath(); ctx.arc(c.x + Math.sin(j * 2 + mixing * 7) * q.gw * 0.3 * mixing, c.y - q.gh * (0.66 - 0.5 * mixing * rnd(j, 2)), q.gw * 0.12 * (1 + mixing), 0, TAU); ctx.fill(); }
    if (has) { // the meter's number under the board
      const t = mixing < 1 ? "…" : vn(truth, 2), h = small ? 12.5 : 23, w = Math.min(q.col - 2, small ? 30 : 74), y = c.y + (small ? 4.5 : 8);
      cut(ctx, rect(c.x - w / 2, y, w, h, 3), CREAM, small ? 1 : 1.6, 0);
      txt(ctx, small ? t : `pH ${t}`, c.x, y + h / 2 + 0.5, { size: small ? 10 : 15, weight: 800, align: "center", maxW: w - 3, color: SIDE_COLOR[classify(truth)] });
    }
    ctx.restore();
  }
  if (s.job === "tenfold") drawNotebook(ctx, s, g, q); else drawLenses(ctx, s, g, q);
  // the dropper, with a hint of where it goes
  if (n < MAX_DIL && !(s._mix?.t < 1)) {
    const home = dropperHome(s, q), goal = cupAt(s, q, n + 1);
    if (drag?.kind !== "dropper") { const t = (s._clock * 0.7) % 1; ctx.save(); ctx.setLineDash([5, 5]); ctx.lineDashOffset = -s._clock * 14; const lift = Math.min(home.y, goal.y) - q.gh * 1.05; line(ctx, RED, small ? 1.6 : 2.4, home.x + q.gw * 0.4, home.y - q.gh * 0.5, (home.x + goal.x) / 2 + q.gw * 0.2, Math.max(q.beam + 8, lift), goal.x, goal.y - q.gh * 1.05); ctx.restore(); ctx.globalAlpha = Math.sin(Math.PI * t); cut(ctx, disc(goal.x, goal.y - q.gh * 1.05, small ? 2.6 : 4), RED, 1, 0); ctx.globalAlpha = 1; at(ctx, home.x, home.y, small ? 0.62 : 1.1, () => drawDropper(ctx, colorAt(color, glass(s.source, n).pH), false), 0.16); }
  } else if (s._mix?.t < 0.35) {
    const c = cupAt(s, q, s._mix.k);
    at(ctx, c.x + q.gw * 0.1, c.y - q.gh * 1.1, small ? 0.62 : 1.1, () => { drawDropper(ctx, colorAt(color, glass(s.source, s._mix.k - 1).pH), true); ctx.fillStyle = rgb(colorAt(color, glass(s.source, s._mix.k - 1).pH)); ctx.beginPath(); ctx.arc(0, 6 + s._mix.t * 50, 2.6, 0, TAU); ctx.fill(); });
  }
}
function drawDropper(ctx, c, full) {
  cut(ctx, "M-2,0 L-3,-14 L-4,-34 L4,-34 L3,-14 L2,0 Z", "#fdfdf6", 1.6, 0.4);
  ctx.fillStyle = rgb(c); ctx.fill(P(full ? "M-1.6,-1 L-2.6,-14 L-3.2,-28 L3.2,-28 L2.6,-14 L1.6,-1 Z" : "M-1.6,-1 L-2.4,-12 L2.4,-12 L1.6,-1 Z"));
  cut(ctx, "M-4.6,-33 L-4.6,-37 Q-8,-44 -4,-50 Q0,-54 4,-50 Q8,-44 4.6,-37 L4.6,-33 Z", RED, 1.8, 0.5);
}
/** Job 2: the detective's notes, one line per liquid already diluted ten times. */
function drawNotebook(ctx, s, g, q) {
  const { small } = g, rows = [["hcl", "HCl", s.dilHcl], ["vinegar", "Giấm", s.dilVinegar], ["naoh", "NaOH", s.dilNaoh]].filter((r, i) => i < 2 || r[2]);
  const w = q.col * (small ? 4.1 : 3.7), h = (small ? 15 : 28) * (rows.length + 1) + (small ? 6 : 12);
  const x = g.w - w - (small ? 5 : 16), y = q.base ? q.beam + (small ? 7 : 14) : g.sc.y + g.sc.h - h - (small ? 2 : 6);
  // it leaves as soon as a glass needs the room; the scale below keeps every step
  for (let k = 0; k <= MAX_DIL; k++) if (filled(s, k) && q.cx(k) + q.col / 2 > x && (q.base ? q.Y(levelOf(s, k)) - q.gh < y + h : q.Y(levelOf(s, k)) + (small ? 20 : 36) > y)) return;
  cut(ctx, rect(x, y, w, h, 5), "#fffdf2", small ? 1.4 : 2);
  const step = h / (rows.length + 1), size = small ? 9.5 : 15;
  txt(ctx, "Sổ tay: loãng 10 lần lần đầu", x + w / 2, y + step / 2 + 1, { size, weight: 800, color: PLUM, align: "center", maxW: w - 10 });
  rows.forEach(([id, name, n], i) => {
    const yy = y + step * (i + 1.5), done = n >= 1 && !(s._mix?.t < 1 && s.source === id && s._mix.k === 1);
    const [a, b] = [glass(id, 0).pH, glass(id, 1).pH];
    line(ctx, "rgba(47,76,128,.35)", 1, x + 5, yy - step / 2, x + w - 5, yy - step / 2);
    txt(ctx, name, x + (small ? 7 : 14), yy, { size, weight: 800 });
    txt(ctx, `pH ${vn(a, 2)} → ${done ? vn(b, 2) : "?"}`, x + w * 0.24, yy, { size, weight: 700, maxW: w * 0.42 });
    txt(ctx, done ? `${vn(Math.abs(b - a), 1)} nấc` : "chưa thử", x + w - (small ? 6 : 12), yy, { size, weight: 800, align: "right", color: done ? (Math.abs(b - a) > 0.9 ? GOOD : WARN) : SOFT });
  });
}
/** Where the two big lenses sit, clear of the glasses, and their small handles. */
function lensSpots(s, g, q) {
  const { small } = g;
  const cols = [4, 5, 6].filter(k => filled(s, k));
  let y0 = q.base ? q.beam + 14 : q.Y(7) + (small ? 22 : 40), y1 = g.sc.y + g.sc.h - (small ? 2 : 6);
  if (!q.base) for (const k of cols) y0 = Math.max(y0, q.Y(levelOf(s, k)) + (small ? 20 : 36)); else { y1 = q.Y(7) - q.gh - 6; for (const k of cols) y1 = Math.min(y1, q.Y(levelOf(s, k)) - q.gh - 6); }
  const span = q.col * 4.2, r = clamp(Math.min((y1 - y0 - (small ? 10 : 20)) / 2, span / 4 - (small ? 8 : 16)), 14, 96);
  const cy = q.base ? y0 + r + 2 : y1 - r - (small ? 9 : 18), right = g.w - (small ? 5 : 18) - r;
  const hand = key => (s._drag?.kind === "lens" && s._drag.id === key && s._drag.moved ? { ...grip(s._drag, g), r: handle(s, q, key).r } : handle(s, q, key));
  return { r, lensA: { x: right - 2 * r - (small ? 22 : 46), y: cy, hand: hand("lensA") }, lensB: { x: right, y: cy, hand: hand("lensB") } };
}
function drawLinks(ctx, s, g, q) { // under the glasses, so that no number is crossed out
  const at = lensSpots(s, g, q);
  for (const key of ["lensA", "lensB"]) { const { x, y, hand } = at[key]; ctx.save(); ctx.setLineDash([3, 4]); line(ctx, LENS_COLOR[key], g.small ? 1.3 : 2, hand.x, hand.y, x, y - at.r); ctx.restore(); }
}
/** Two magnifiers on the same tiny volume of two glasses. */
function drawLenses(ctx, s, g, q) {
  const { small } = g, spots = lensSpots(s, g, q), { r } = spots;
  const dots = lens([glass(s.source, s.lensA), glass(s.source, s.lensB)]);
  ["lensA", "lensB"].forEach((key, i) => {
    const c = spots[key], d = dots[i], hd = c.hand;
    ctx.fillStyle = "#fdfbf0"; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, TAU); ctx.fill();
    ctx.save(); ctx.clip(disc(c.x, c.y, r));
    if (Math.max(d.h, d.oh) > MAX_DOTS) { ctx.fillStyle = d.h > d.oh ? "rgba(194,58,43,.35)" : "rgba(47,76,128,.35)"; ctx.fillRect(c.x - r, c.y - r, 2 * r, 2 * r); }
    drawDots(ctx, c.x, c.y - r * 0.06, r, [[d.h, RED], [d.oh, INDIGO]], s._clock, i * 2);
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = small ? 4.4 : 8; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, TAU); ctx.stroke(); ctx.strokeStyle = LENS_COLOR[key]; ctx.lineWidth = small ? 2.2 : 4.6; ctx.stroke();
    cut(ctx, disc(c.x, c.y - r, small ? 7 : 13), LENS_COLOR[key], small ? 1.2 : 1.8, 0); txt(ctx, "AB"[i], c.x, c.y - r + 0.5, { size: small ? 10 : 17, weight: 800, color: "#fff", align: "center" });
    const parts = [d.h ? `${d.h.toLocaleString("vi-VN")} H⁺` : "", d.oh ? `${d.oh.toLocaleString("vi-VN")} OH⁻` : ""].filter(Boolean).join(", ");
    const w = Math.min(2 * r + (small ? 14 : 34), small ? 92 : 200, 2 * (g.w - c.x - 2)), h = small ? 12.5 : 24;
    cut(ctx, rect(c.x - w / 2, c.y + r - h * 0.45, w, h, h / 2), CREAM, small ? 1.1 : 1.7, 0); txt(ctx, parts, c.x, c.y + r + h * 0.07, { size: small ? 9 : 14.5, weight: 800, align: "center", maxW: w - 8 });
    // the handle on the glass
    cut(ctx, disc(hd.x, hd.y, hd.r), LENS_COLOR[key], small ? 1.3 : 2, 0.4); txt(ctx, "AB"[i], hd.x, hd.y + 0.5, { size: hd.r * 1.35, weight: 800, color: "#fff", align: "center" });
  });
}

function drawPond(ctx, s, g) {
  const q = pondGeo(g), { small } = g, u = small ? 0.55 : 1, clock = s._clock, settled = !s._wait;
  const pH = pondPH(s._alk), zone = pondZone(s._alk);
  const tint = zone === "good" ? "rgba(70,160,150,.35)" : zone === "low" ? "rgba(206,170,80,.36)" : "rgba(232,236,214,.5)";
  ctx.fillStyle = tint; ctx.fillRect(0, q.top + 1, g.w, g.strip.y + g.strip.h + g.gap - q.top - 1);
  ctx.save(); ctx.beginPath(); ctx.rect(0, q.top, g.w, g.strip.y - q.top); ctx.clip();
  for (let row = 0; row < 7; row++) for (let x = -40 + ((row * 37 + clock * (6 + row)) % 74) * u; x < g.w + 40; x += 74 * u) { // folk-print waves
    const y = q.top + (14 + row * 42) * u;
    ctx.strokeStyle = "rgba(43,31,26,.3)"; ctx.lineWidth = 1.2; for (const r of [13, 7]) { ctx.beginPath(); ctx.arc(x, y + 6 * u, r * u, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); }
  }
  for (const d of s._dust ?? []) for (let j = 0; j < d.n; j++) { // lime sinking and dissolving
    const i = j + (d.seed ??= Math.round(clock * 97) % 1000), f = d.t * (0.5 + rnd(i, 4) * 0.7); if (f > 1) continue;
    ctx.fillStyle = `rgba(255,255,255,${(1 - f) * 0.95})`; ctx.beginPath(); ctx.arc(d.x * g.w + (rnd(i, 1) - 0.5) * (40 + 190 * f) * u + Math.sin(clock * 3 + i) * 5 * u, q.top + f * q.h * (0.4 + rnd(i, 2) * 0.6), (3 + rnd(i, 3) * 5) * (1 + f) * u, 0, TAU); ctx.fill();
  }
  for (let i = 0; i < 5; i++) { // the shrimp
    const pace = zone === "good" ? 0.075 : 0.022, dir = i % 2 ? -1 : 1, lap = (clock * pace * (1 + rnd(i, 3) * 0.6) + rnd(i, 1)) % 1;
    const x = (dir > 0 ? lap : 1 - lap) * (g.w + 90) - 45, deep = zone === "good" ? 0.3 + rnd(i, 2) * 0.52 : zone === "low" ? 0.78 + rnd(i, 2) * 0.1 : 0.22 + rnd(i, 2) * 0.16;
    s._swim ??= []; s._swim[i] = (s._swim[i] ?? deep) + (deep - (s._swim[i] ?? deep)) * 0.03;
    ctx.save(); ctx.translate(x, q.top + s._swim[i] * q.h + Math.sin(clock * 1.7 + i) * 5 * u); ctx.scale(dir * (0.9 + rnd(i, 7) * 0.35) * (small ? 0.62 : 1.05), small ? 0.62 : 1.05); ctx.rotate(zone === "good" ? Math.sin(clock * 2 + i) * 0.08 : zone === "low" ? 0.2 : -0.35); drawShrimp(ctx, zone, Math.sin(clock * (zone === "good" ? 5 : 2) + i)); ctx.restore();
  }
  ctx.restore();
  // weather: rain until the pond is well again
  const cx = g.w * 0.62, cyy = g.sc.y + (small ? 17 : 44);
  if (zone === "good") { cut(ctx, disc(cx, cyy, 21 * u), "#f0a94c", small ? 1.3 : 2.2); for (let i = 0; i < 10; i++) { const a = i * 0.628 + clock * 0.2; line(ctx, "#d98324", 3 * u, cx + 27 * u * Math.cos(a), cyy + 27 * u * Math.sin(a), cx + 35 * u * Math.cos(a), cyy + 35 * u * Math.sin(a)); } }
  else {
    cloud(ctx, cx + Math.sin(clock * 0.4) * 6, cyy, u * 1.15, "#c3c9c6"); cloud(ctx, g.w * 0.42 + Math.sin(clock * 0.3) * 8, cyy - 4 * u, u * 0.9, "#d8dbd2");
    if (!s.lime) for (let i = 0; i < { light: 14, medium: 26, heavy: 44 }[s.rain]; i++) { const f = (clock * 1.5 + rnd(i, 1)) % 1, x = g.w * (0.36 + 0.34 * rnd(i, 2)), y = cyy + 14 * u + f * (q.top - cyy); line(ctx, INDIGO, small ? 1 : 1.7, x, y, x - 3 * u, y + 11 * u); }
  }
  // the floating meter
  const bw = small ? 86 : 178, bh = small ? 33 : 66, bx = g.w * 0.5, by = q.top + (small ? 2 : 0) + Math.sin(clock * 1.3) * 2 * u;
  cut(ctx, disc(bx, by + bh * 0.52, bw * 0.62, 8 * u), "#d8b35a", small ? 1.3 : 2); cut(ctx, rect(bx - bw / 2, by - bh * 0.5, bw, bh, small ? 6 : 11), DEEP, small ? 1.6 : 2.4);
  cut(ctx, rect(bx - bw / 2 + 5 * u, by - bh * 0.5 + 5 * u, bw - 10 * u, bh * 0.62, 4), "#dcefd6", small ? 1 : 1.6, 0);
  txt(ctx, `pH ${vn(pH, 2)}`, bx, by - bh * 0.5 + 5 * u + bh * 0.31, { size: small ? 16 : 32, weight: 800, align: "center", color: INK });
  txt(ctx, settled ? `đã rắc ${vn(s.lime, s.lime % 1 ? 1 : 0)} kg vôi` : "đang hòa tan…", bx, by + bh * 0.33, { size: small ? 8.5 : 14, weight: 700, color: "#fff", align: "center", maxW: bw - 8 });
  // a glass of pond water with the indicator in it
  const sx = g.w * 0.885, sy = q.top - 12 * u, dye = s.tool === "meter" ? "cabbage" : s.tool;
  drawCup(ctx, sx, sy, small ? 26 : 52, small ? 30 : 60, rgb(colorAt(dye, pH)), 0.74, 0.95);
  txt(ctx, small ? "mẫu nước ao" : `mẫu ao + ${{ cabbage: "bắp cải tím", paper: "chỉ thị vạn năng", litmus: "quỳ tím", phenol: "phenolphthalein" }[dye]}`, sx, sy + (small ? 13 : 26), { size: small ? 8.5 : 13, weight: 700, align: "center", halo: "rgba(247,235,207,.8)" });
}

function drawGarden(ctx, s, g) {
  const { small } = g, beds = bedGeo(g), drag = s._drag?.moved ? s._drag : null, over = drag ? bedAt(g, grip(drag, g)) : -1;
  beds.forEach((b, i) => {
    const pH = soils(s)[i], plant = plantIn(s, i), e = soilEvidence(s, i), busy = s._fx?.where === "bed" && s._fx.i === i;
    if (over === i) { ctx.fillStyle = "rgba(255,242,168,.4)"; ctx.fill(rect(b.x + 4, g.sc.y + g.sc.h * 0.3, b.w - 8, g.sc.h * 0.69, 12)); }
    const px = b.cx - b.w * 0.06, u = small ? 0.55 : 1;
    if (plant && !(drag?.kind === "plant" && drag.id === plant)) at(ctx, px, b.soil + 6 * u, b.k * (small ? 1.12 : 1.18), () => drawPlant(ctx, plant, easeOut(clamp(s._grow?.[i] ?? 1, 0, 1)), suits(plant, pH) || plant === "hydrangea", bloom(pH), s._clock));
    else { ctx.save(); ctx.setLineDash([5, 5]); cut(ctx, disc(px, b.soil + 5 * u, 20 * u, 8 * u), "rgba(255,240,200,.35)", 1.6, 0); ctx.restore(); }
    // the glass with water that soaked the soil
    const j = b.jar, kw = small ? 22 : 46, kh = small ? 27 : 56;
    const dye = busy && s._fx.t < 0.45 ? null : s._soilDye?.[i] ?? (s.soilTests[i] & 1 ? "cabbage" : null);
    drawCup(ctx, j.x, j.y, kw, kh, dye ? rgb(blend(colorAt(dye, pH), [160, 120, 80], 0.12)) : "rgb(196,160,112)", 0.7, 0.95);
    cut(ctx, disc(j.x, j.y - 2 * u, kw * 0.36, 3.4 * u), "#7d5030", 1, 0);
    if (s.soilTests[i] & 2) { ctx.save(); ctx.translate(j.x + kw * 0.3, j.y - kh - 2 * u); ctx.rotate(0.3); cut(ctx, rect(-3.4 * u, -12 * u, 7 * u, 24 * u, 1), "#f5e6b8", 1.1, 0.3); ctx.fillStyle = rgb(colorAt("paper", pH)); ctx.fillRect(-2.4 * u, -11 * u, 5 * u, 11 * u); ctx.restore(); }
    // a sign with what is known
    const sw = small ? 58 : 124, sh = small ? 25 : 46, sx = b.x + (small ? 3 : 14), sy = g.sc.y + g.sc.h - sh - (small ? 2 : 8);
    cut(ctx, rect(sx, sy, sw, sh, 4), e ? CREAM : "#ead9ae", small ? 1.3 : 2);
    txt(ctx, `Luống ${i + 1}`, sx + sw / 2, sy + sh * 0.28, { size: small ? 9.5 : 15, weight: 800, align: "center" });
    txt(ctx, busy || !e ? "đất pH ?" : e.exact ? `pH ${vn(e.lo)}` : `pH ${vn(e.lo, e.lo % 1 ? 1 : 0)}–${vn(e.hi, e.hi % 1 ? 1 : 0)}`, sx + sw / 2, sy + sh * 0.72, { size: small ? 9.5 : 15.5, weight: 800, align: "center", maxW: sw - 6, color: e && !busy ? PLUM : SOFT });
  });
}
/** The tool at work over a jar or a glass of soil water. */
function drawToolAtWork(ctx, s, g) {
  const f = s._fx;
  if (f?.type !== "tool") return;
  let x, y, k;
  if (f.where === "jar") { const a = jarNow(s, g, f.i); x = a.x; y = a.y - 60 * a.k; k = a.k * 0.86; } else { const j = bedGeo(g)[f.i].jar; x = j.x; y = j.y - (g.small ? 28 : 58); k = g.small ? 0.52 : 1.2; }
  const dips = f.tool === "paper" || f.tool === "litmus" || f.tool === "meter";
  const dip = dips ? Math.sin(clamp(f.t / 0.9, 0, 1) * Math.PI) * 26 * k : 0;
  ctx.save(); ctx.globalAlpha = clamp((1.15 - f.t) * 5, 0, 1);
  at(ctx, x, y - 8 * k + dip, k, () => {
    drawTool(ctx, f.tool);
    if (dips && f.tool !== "meter" && f.t > 0.4) { const pH = f.where === "jar" ? jarPH(f.i) : soils(s)[f.i]; ctx.fillStyle = rgb(colorAt(f.tool, pH)); ctx.fillRect(-2.6, -14, 5.2, 13.4); }
    if (!dips) for (let i = 0; i < 3; i++) { const t = f.t * 2.4 - i * 0.45; if (t > 0 && t < 1) { ctx.fillStyle = f.tool === "cabbage" ? "#8b4aa6" : "#dfe8ec"; ctx.beginPath(); ctx.ellipse(0, 4 + t * t * 30, 2.4, 3.4, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.8; ctx.stroke(); } }
  }, dips ? 0 : 0.18);
  ctx.restore();
}

// ---------- marks on the scale ----------
function drawMarks(ctx, s, g) {
  const { X, band, ruler, small } = g, top = ruler.y, by = band.y;
  const bracket = (lo, hi, y, color, w) => { line(ctx, color, w, X(lo), y, X(hi), y); for (const p of [lo, hi]) line(ctx, color, w, X(p), y - w * 1.6, X(p), y + w * 1.6); };
  const needle = (pH, color, text) => {
    const x = X(pH); cut(ctx, poly(x, by + band.h * 0.55, x - (small ? 5 : 8), by - (small ? 3 : 5), x + (small ? 5 : 8), by - (small ? 3 : 5)), color, small ? 1.3 : 2, 0);
    if (text) { const size = small ? 10 : 15; ctx.font = `800 ${size}px ${FONT}`; const w = ctx.measureText(text).width + 10, h = small ? 13.5 : 22, x0 = clamp(x - w / 2, ruler.x + 3, ruler.x + ruler.w - w - 3); cut(ctx, rect(x0, top + (small ? 1.5 : 4), w, h, 4), color, small ? 1.2 : 1.8, 0); txt(ctx, text, x0 + w / 2, top + (small ? 1.5 : 4) + h / 2 + 0.5, { size, weight: 800, color: "#fff", align: "center" }); }
  };
  if (s._probe) return needle(s.probe, INK, `pH ${s.probe}`);
  if (s.job === "shelf") {
    const r = small ? 6.6 : 11.5, busy = s._fx?.where === "jar" ? s._fx.i : -1;
    const list = JARS.map((_, i) => ({ i, e: i === busy ? null : jarEvidence(s, i) })).filter(m => m.e).map(m => ({ ...m, at: X((m.e.lo + m.e.hi) / 2) })).sort((a, b) => a.at - b.at || a.i - b.i);
    // neighbours make room for each other: left to right, then shifted back together
    let end = -99; for (const m of list) { m.x = Math.max(m.at, end); end = m.x + r * 2 + 1; }
    for (let j = list.length - 1, lim = 1e9; j >= 0; j--) { const m = list[j], back = Math.max(m.at, Math.min(m.x, lim)); const push = (m.x - m.at) / 2; m.x = Math.min(back, m.x - Math.max(0, Math.min(push, m.x - (list[j - 1]?.x ?? -99) - r * 2 - 1))); lim = m.x; }
    for (const m of list) { const last = m.i === s.jar; const y = by - (small ? 3 : 6); if (!m.e.exact) bracket(m.e.lo, m.e.hi, y, last ? PLUM : "rgba(43,31,26,.4)", last ? (small ? 2 : 3) : 1.2); else line(ctx, INK, small ? 1.4 : 2, m.x, top + r * 2, m.at, by + band.h * 0.4); }
    for (const m of list) { cut(ctx, disc(m.x, top + r + (small ? 1 : 3), r), m.i === s.jar ? "#ffe3a3" : "#fff", small ? 1.1 : 1.7, 0); at(ctx, m.x, top + r + (small ? 1 : 3), r / 11, () => badge(ctx, JARS[m.i].id)); }
  } else if (isBench(s.job)) {
    // every tenfold dilution is one hop along the scale
    const hop = (id, n, color, high, live) => {
      ctx.font = `800 ${small ? 9 : 14}px ${FONT}`;
      for (let k = 1; k <= n; k++) { const [a, b] = [X(glass(id, k - 1).pH), X(glass(id, k).pH)]; const t = live && s._mix?.k === k ? clamp(s._mix.t * 1.2, 0, 1) : 1; ctx.save(); ctx.beginPath(); ctx.rect(Math.min(a, a + (b - a) * t) - 1, top, Math.abs(b - a) * t + 2, 200); ctx.clip(); line(ctx, color, small ? 1.8 : 2.8, a, by - 1, (a + b) / 2, by - high * 2 * Math.min(1, Math.abs(glass(id, k).pH - glass(id, k - 1).pH) + 0.15), b, by - 1); ctx.restore(); }
      for (let k = 0; k <= n; k++) if (!(live && s._mix?.k === k && s._mix.t < 0.9)) cut(ctx, disc(X(glass(id, k).pH), by + band.h / 2, small ? 3.4 : 5.4), color, small ? 1 : 1.6, 0);
      // HCl is named before its first point, vinegar after its last: both start near pH 2
      const x = X(glass(id, id === "vinegar" ? n : 0).pH), left = id === "hcl";
      txt(ctx, SOURCES[id].short, left ? x - (small ? 5 : 8) : x + (small ? 5 : 8), by - (small ? 6 : 12), { size: small ? 9 : 14, weight: 800, color, align: left ? "right" : "left", halo: CREAM });
    };
    const others = s.job === "tenfold" ? ["hcl", "vinegar", "naoh"].filter(id => id !== s.source && s[SOURCES[id].key] > 0) : [];
    const C = { hcl: RED, vinegar: "#a86f12", naoh: INDIGO };
    const high = id => (id === "vinegar" ? (small ? 6 : 11) : small ? 13 : 24);
    for (const id of others) hop(id, s[SOURCES[id].key], C[id], high(id), false);
    hop(s.source, dilutions(s), C[s.source], high(s.source), true);
  } else if (s.job === "pond") {
    ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.fillRect(X(POND.lo), by - (small ? 4 : 8), X(POND.hi) - X(POND.lo), band.h + (small ? 4 : 8)); cut(ctx, rect(X(POND.lo), by - (small ? 4 : 8), X(POND.hi) - X(POND.lo), band.h + (small ? 4 : 8), 2), null, small ? 1.4 : 2.2);
    const pH = pondPH(s._alk), clash = Math.abs(X(pH) - X(8)) < (small ? 64 : 150), flag = small ? 17 : 52;
    txt(ctx, small ? "tôm khỏe" : "tôm khỏe: 7,5–8,5", clash ? (pH > 8 ? Math.min(X(7.4), X(pH) - flag) - 5 : Math.max(X(8.6), X(pH) + flag) + 5) : X(8), top + (small ? 8 : 14), { size: small ? 9.5 : 14, weight: 800, color: GOOD, align: clash ? (pH > 8 ? "right" : "left") : "center" });
    needle(pH, pondZone(s._alk) === "good" ? GOOD : WARN, small ? vn(pH, 2) : `ao: pH ${vn(pH, 2)}`);
  } else {
    [["tea", DEEP], ["tomato", RED]].forEach(([id, c]) => { const p = PLANTS[id]; ctx.fillStyle = c; ctx.fill(rect(X(p.lo), by - (small ? 5 : 9), X(p.hi) - X(p.lo), small ? 4 : 7, 2)); });
    const size = small ? 8 : 13, yy = top + (small ? 5.6 : 11);
    txt(ctx, "chè 4,5–5,5", X(4.4), by - (small ? 4.2 : 6), { size, weight: 700, color: DEEP, align: "right" }); line(ctx, RED, small ? 1 : 1.4, X(PLANTS.tomato.hi), by - (small ? 3 : 5.5), X(7.7) - 3, by - (small ? 3 : 5.5)); txt(ctx, "cà chua 6,0–6,8", X(7.7), by - (small ? 4.2 : 6), { size, weight: 700, color: RED });
    s.beds.forEach((_, i) => { const e = s._fx?.where === "bed" && s._fx.i === i ? null : soilEvidence(s, i); if (!e) return; const r = small ? 4.8 : 8.5, x = X((e.lo + e.hi) / 2); if (!e.exact) line(ctx, PLUM, small ? 1.6 : 2.6, X(e.lo), yy, X(e.hi), yy); cut(ctx, disc(x, yy, r), PLUM, small ? 1 : 1.6, 0); txt(ctx, String(i + 1), x, yy + 0.5, { size: r * 1.4, weight: 800, color: "#fff", align: "center" }); });
  }
}
function drawFoot(ctx, s, g) {
  const f = g.foot, { small } = g;
  const note = s.job === "shelf" ? "pH điển hình ở 25 °C, mỗi loại mỗi khác. Mỗi lần thử lấy mẫu mới. Đeo kính, không nếm." : showsLens(s) ? `25 °C. Hai kính soi cùng một thể tích, số chấm đúng tỉ lệ, vẽ nhiều nhất 1.000 chấm.${s.advanced ? ` 1 chấm ứng với ${sci(lens([glass(s.source, s.lensA), glass(s.source, s.lensB)])[0].unit)} mol/L.` : " Độ cao cốc = pH."}` : isBench(s.job) ? "25 °C. Mỗi lần: 1 phần dung dịch + 9 phần nước. Độ cao cốc = pH. Cho acid vào nước, đeo kính." : s.job === "pond" ? `Ao ${s.pond.toLocaleString("vi-VN")} m³, mô hình đơn giản hóa ở 25 °C. Vôi ăn da: đeo găng, kính; việc của người lớn.` : "pH của nước ngâm đất. Số liệu điển hình, hình không theo tỉ lệ.";
  const nh = small ? 11 : 18;
  if (s.advanced) { const i = focusIons(s); txt(ctx, i ? formula(i) : "Lớp 11: dùng máy đo để có pH chính xác, rồi tính [H⁺] = 10⁻ᵖᴴ", g.w / 2, f.y + (f.h - nh) / 2 + 1, { size: small ? 11 : 16, weight: 700, align: "center", color: INDIGO, maxW: g.w - 14 }); }
  txt(ctx, note, g.w / 2, f.y + f.h - nh / 2, { size: small ? 8.5 : 11.5, weight: 500, color: SOFT, align: "center", maxW: g.w - 10 });
}

// ---------- readouts: whatever is being looked at ----------
function focus(s) {
  if (s.job === "shelf") return { name: JARS[s.jar].name, e: jarEvidence(s, s.jar) };
  if (isBench(s.job)) { const n = dilutions(s); return { name: `${SOURCES[s.source].short}${n ? `, loãng ${(10 ** n).toLocaleString("vi-VN")} lần` : ", chưa pha loãng"}`, ions: glass(s.source, n) }; }
  if (s.job === "pond") return { name: "Nước ao", pond: true };
  return { name: `Đất luống ${s.bed + 1}`, e: soilEvidence(s, s.bed) };
}
const fromPH = pH => ({ pH, h: 10 ** -pH, oh: 10 ** (pH - 14) });
/** pH, [H⁺], [OH⁻] of what is in focus, or null while only a range is known. */
function focusIons(s) {
  const f = focus(s);
  if (f.pond) return fromPH(pondPH(s._alk ?? s.alk));
  return f.ions ?? (f.e?.exact ? fromPH(f.e.lo) : null);
}
function readPH(s) {
  const f = focus(s);
  if (f.e) return f.e.exact ? vn(f.e.lo) : evidenceText(f.e).replace("pH ", "");
  const i = focusIons(s);
  return i ? vn(i.pH, 2) : "chưa đo";
}
function readSide(s) {
  const f = focus(s);
  if (f.e || !focusIons(s)) { const side = sideOf(f.e); return side ? SIDE_NAMES[side] : f.e ? "chưa kết luận được" : "chưa đo"; }
  return SIDE_NAMES[classify(focusIons(s).pH)];
}
function readRatio(s) {
  const i = focusIons(s);
  if (!i) return "cần số đo chính xác";
  const x = i.h / 1e-7;
  if (Math.abs(x - 1) < 0.01) return "bằng nhau";
  return x > 1 ? `gấp ${times(x)} lần` : `ít hơn ${times(1 / x)} lần`;
}

// ---------- panel pieces ----------
/** A row of buttons that depend on the state; items(s) → [{ text, on, off, act }]. */
const buttonRow = (heading, items, visible = () => true) => ({
  type: "custom", visible,
  render(box, api) {
    const head = document.createElement("span"), row = document.createElement("div");
    head.className = "row-head"; row.style.cssText = "display:flex;flex-wrap:wrap;gap:6px";
    box.append(head, row);
    let key = "";
    return () => {
      const s = api.state, list = items(s), title = heading(s), now = JSON.stringify([title, list]);
      if (now === key) return;
      key = now; head.textContent = title;
      const focused = [...row.children].indexOf(document.activeElement);
      row.replaceChildren(...list.map(({ text, on, off }, i) => {
        const b = document.createElement("button");
        b.type = "button"; b.textContent = text; b.disabled = !!off; b.style.cssText = "flex:1 1 auto;padding:6px 10px;min-height:38px";
        if (on) { b.className = "primary"; b.setAttribute("aria-pressed", "true"); }
        b.addEventListener("click", () => { wake(api.state); items(api.state)[i].act(api.state, api); api.sync(); });
        return b;
      }));
      if (focused >= 0) row.children[Math.min(focused, row.children.length - 1)]?.focus();
    };
  },
});
const glassOptions = [...Array(MAX_DIL + 1).keys()].map(k => ({ value: k, label: k ? `Cốc loãng ${(10 ** k).toLocaleString("vi-VN")} lần` : "Cốc gốc, chưa pha loãng" })).concat({ value: WATER_GLASS, label: "Cốc nước tinh khiết" });
const lensPicker = (key, name) => {
  let was = 0; // the kit writes the new value before it calls back
  return {
    type: "select", key, label: `Kính ${name} soi`, options: glassOptions, visible: showsLens,
    onChange(s, api) { wake(s); const to = s[key]; s[key] = s._lens?.[key] ?? was; was = s[key]; moveLens(s, api, key, to); (s._lens ??= {})[key] = s[key]; },
  };
};

mount({
  slug: "thang-do-ph",
  version: "1.0.0",
  title: "Thang pH",
  hint: "Cùng thám tử Bắp Cải Tím giúp cả làng: đoán trước, rồi kéo lọ, thuốc thử, ống nhỏ giọt, kính lúp, bao vôi và cây trồng ngay trong tranh. Chạm vào thang pH để hỏi từng con số.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    if (s._msg && (s._msg.t -= dt) <= 0) { const q = question(s); if (q && !s[guessKey(q)]) s._msg = null; } // an unanswered question comes back
    if (s._queue.length) { for (const q of s._queue) q.t -= dt; const due = s._queue.filter(q => q.t <= 0); if (due.length) { s._queue = s._queue.filter(q => q.t > 0); for (const q of due) q.run(); } }
    if (s._fly) for (const [i, f] of Object.entries(s._fly)) if ((f.t += dt / 0.32) >= 1) delete s._fly[i];
    if (s._fx && (s._fx.t += dt) > 1.15) s._fx = null;
    if (s._shake && (s._shake.t -= dt * 2) <= 0) s._shake = null;
    if (s._party != null && (s._party += dt) > 3) s._party = null;
    if (s._grow) for (const k of Object.keys(s._grow)) s._grow[k] = Math.min(1, s._grow[k] + dt / 1.2);
    if (isBench(s.job)) { // a glass that takes acid sinks from 7 to its new pH and bobs a little
      s._lev ??= {}; s._vel ??= {};
      if (s._mix) s._mix.t += dt / 1.3;
      for (let k = 0; k <= MAX_DIL; k++) {
        const goal = filled(s, k) && !(s._mix?.k === k && s._mix.t < 0.3) ? glass(s.source, k).pH : 7;
        const x = s._lev[k] ?? goal, v = (s._vel[k] ?? 0) + (-70 * (x - goal) - 9 * (s._vel[k] ?? 0)) * dt;
        s._vel[k] = v; s._lev[k] = x + v * dt;
        if (Math.abs(x - goal) < 1e-4 && Math.abs(v) < 1e-3) { s._lev[k] = goal; s._vel[k] = 0; }
      }
      if (s._mix?.t > 1.05) s._mix = null;
    }
    if (s.job === "pond") {
      const d = s._drag;
      if (d?.kind === "sack" && d.moved && inside(grip(d, geoNow), pondGeo(geoNow))) {
        d.flow = (d.flow ?? 0) + dt * 8 * (s.pond / 1000); // kg per second; a larger pond gets a wider sweep
        while (d.flow >= 0.5) { d.flow -= 0.5; if (!addLime(s, 0.5)) { d.full = true; d.flow = 0; break; } d.kg = (d.kg ?? 0) + 0.5; }
        s._wait = true; s._msg = null;
        d.puff = (d.puff ?? 0) + dt; if (d.puff > 0.12) { d.puff = 0; (s._dust ??= []).push({ x: grip(d, geoNow).x / geoNow.w, t: 0, n: 7 }); }
      }
      if (s._dust) s._dust = s._dust.filter(q => (q.t += dt / 1.9) < 1.9);
      if (s._gate) s._gate = Math.max(0, s._gate - dt * 0.7);
      s._alk += (s.alk - s._alk) * (1 - Math.exp(-dt * 2.2)); // the lime takes a moment to spread
      if (s._wait && !d && Math.abs(s.alk - s._alk) < 0.0015) { s._alk = s.alk; s._wait = false; finish(s, api, pondWords(s)); }
    }
  },
  controls: [
    { type: "select", key: "job", label: "Vụ việc", options: JOB_IDS.map((id, i) => ({ value: id, label: `${i + 1}. ${JOBS[id].goal}` })), onChange: (s, api) => openJob(s, api, s.job) },
    buttonRow(s => `Em đoán: ${QUESTIONS[question(s)]?.text ?? ""}`, s => { const q = question(s); return q ? QUESTIONS[q].options.map((text, i) => ({ text, on: s[guessKey(q)] === i + 1, off: !!s[guessKey(q)], act: (st, api) => makeGuess(st, api, q, i + 1) })) : []; }, s => !!question(s)),
    { type: "select", key: "tool", label: "Dụng cụ thử (đổi cả màu thang)", options: TOOL_IDS.map(id => ({ value: id, label: TOOLS[id].name })) },
    // the kitchen
    { type: "select", key: "jar", label: "Lọ đang xét", options: JARS.map((j, i) => ({ value: i, label: j.name })), visible: s => s.job === "shelf" },
    buttonRow(s => `Xếp ${JARS[s.jar].name.toLowerCase()} vào`, s => [["Acid", 1], ["Trung tính", 2], ["Base", 3], ["Để trên kệ", 0]].map(([text, t]) => ({ text, on: s.trays[s.jar] === t, act: (st, api) => { flyFrom(st, st.jar, geoNow); moveJar(st, api, st.jar, t); } })), s => s.job === "shelf"),
    { type: "button", label: "Thử lọ này bằng dụng cụ đã chọn", primary: true, visible: s => s.job === "shelf", action: (s, api) => useTool(s, api, s.jar, s.tool) },
    // the bench
    { type: "select", key: "source", label: "Dung dịch gốc", options: Object.entries(SOURCES).map(([value, x]) => ({ value, label: x.name })), visible: s => isBench(s.job), onChange(s, api) { const to = s.source; s.source = s._source ?? "hcl"; pickSource(s, api, to); } },
    { type: "button", label: "Pha loãng 10 lần sang cốc kế bên", primary: true, visible: s => isBench(s.job), disabled: s => isBench(s.job) && dilutions(s) >= MAX_DIL, action: (s, api) => doDilute(s, api) },
    lensPicker("lensA", "A"), lensPicker("lensB", "B"),
    { type: "button", label: "Rửa cốc, pha lại từ đầu", visible: s => isBench(s.job), action: (s, api) => restart(s, api, "bench") },
    // the pond
    buttonRow(() => "Rắc vôi Ca(OH)₂ vào ao", () => [1, 5, 10].map(kg => ({ text: `${kg} kg`, act: (s, api) => doLime(s, api, kg) })), s => s.job === "pond"),
    { type: "button", label: "Mở cống, thay ⅓ nước ao bằng nước sông", visible: s => s.job === "pond", action: (s, api) => doSwap(s, api) },
    { type: "select", key: "rain", label: "Trận mưa", options: Object.entries(RAINS).map(([value, r]) => ({ value, label: r.name })), visible: s => s.job === "pond", onChange: (s, api) => restart(s, api, "pond") },
    { type: "select", key: "pond", label: "Ao rộng", options: POND_SIZES.map(v => ({ value: v, label: `${v.toLocaleString("vi-VN")} m³ nước` })), visible: s => s.job === "pond", onChange: (s, api) => restart(s, api, "pond") },
    { type: "button", label: "Ao mới sau mưa", visible: s => s.job === "pond", action: (s, api) => restart(s, api, "pond") },
    // the garden
    { type: "select", key: "bed", label: "Luống đang xét", options: [0, 1, 2].map(i => ({ value: i, label: `Luống ${i + 1}` })), visible: s => s.job === "garden" },
    { type: "button", label: "Đo đất luống này bằng dụng cụ đã chọn", primary: true, visible: s => s.job === "garden", action: (s, api) => testBed(s, api, s.bed, s.tool) },
    buttonRow(s => `Trồng vào luống ${s.bed + 1}`, s => PLANT_IDS.map(id => ({ text: PLANTS[id].name, on: plantIn(s, s.bed) === id, act: (st, api) => doPlant(st, api, id, st.bed) })), s => s.job === "garden"),
    { type: "button", label: "Sang khu vườn khác", visible: s => s.job === "garden", action: (s, api) => restart(s, api, "garden") },
    { type: "heading", label: "Tìm hiểu thêm" },
    { type: "slider", key: "probe", label: "Hỏi một số trên thang", min: 0, max: 14, step: 1, format: v => `pH ${v}`, onChange: s => { s._probe = true; s._probeT = 8; } },
    { type: "checkbox", key: "advanced", label: "Lớp 11: [H⁺], logarit và Kw" },
  ],
  readouts: [
    { label: "Đang xét", value: s => focus(s).name },
    { label: "pH", value: readPH },
    { label: "Môi trường", value: readSide },
    { label: "H⁺ so với nước tinh khiết", value: readRatio },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view, s);
      s._probe = false;
      const hit = [...tabs(g), ...guessButtons(s, g), ...slots(s, g)].find(b => inside(p, b, b.kind === "guess" ? 3 : 0));
      const take = (kind, id, more) => { s._drag = { kind, id, x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false, ...more }; return true; };
      if (hit) { if (DRAGGED.includes(hit.kind)) take(hit.kind, hit.id, { slot: hit }); s._press = hit; return true; }
      if (inside(p, g.ruler)) { s._probing = true; probeAt(s, g, p); return true; }
      if (s._armed) { const { kind, id } = s._armed; if (kind !== "sack" && useAt(s, api, g, kind, id, p)) { s._armed = null; return false; } }
      if (s.job === "shelf") {
        const i = jarAt(s, g, p);
        if (i >= 0) { s.jar = i; return take("jar", i); }
        if (sealedAt(g, p)) tell(s, SEALED, "warn");
      } else if (isBench(s.job)) {
        const q = benchGeo(s, g), n = dilutions(s);
        if (showsLens(s)) {
          const near = ["lensB", "lensA"].map(key => { const a = handle(s, q, key); return { key, d: Math.hypot(p.x - a.x, p.y - a.y), r: a.r }; }).filter(a => a.d < a.r + (g.small ? 9 : 5)).sort((a, b) => a.d - b.d)[0];
          if (near) return take("lens", near.key);
        }
        const c = cupAt(s, q, n), home = dropperHome(s, q);
        if (n < MAX_DIL && !s._mix && (Math.hypot(p.x - home.x, p.y - home.y + q.gh * 0.5) < q.gw * 0.95 || (Math.abs(p.x - c.x) < q.col / 2 && p.y > c.y - q.gh * 1.6 && p.y < c.y + 16))) return take("dropper", "dropper");
      } else if (s.job === "garden") {
        const bed = bedAt(g, p), plant = bed >= 0 && plantIn(s, bed);
        if (bed >= 0) s.bed = bed;
        if (plant && p.x < bedGeo(g)[bed].jar.x - (g.small ? 12 : 28)) return take("plant", plant);
      }
      api.sync();
      return false;
    },
    move(p, s, api, view) {
      const g = geo(view, s);
      if (s._probing) return probeAt(s, g, p);
      const d = s._drag;
      if (!d) return;
      d.x = p.x; d.y = p.y;
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 6) { d.moved = true; s._press = null; s._armed = null; if (d.kind === "tool") s.tool = d.id; }
    },
    up(p, s, api, view) {
      const g = geo(view, s), d = s._drag, b = s._press;
      s._drag = s._press = null;
      if (s._probing) { s._probing = false; s._probeT = 8; return api.emit("param", { key: "probe", value: s.probe }, "param"); }
      if (b) { if (inside(p, b, 6)) press(s, api, b); return; }
      if (!d) return;
      d.x = p.x; d.y = p.y;
      const at = grip(d, g);
      if (!d.moved) {
        if (d.kind === "jar") tell(s, `${JARS[d.id].name}: không nếm, không sờ để đoán, nguy hiểm lắm! ${s.tests[d.id] ? `Đã biết ${evidenceText(jarEvidence(s, d.id))}.` : "Kéo lọ vào khay em đoán, rồi thử bằng nước bắp cải tím."}`);
        if (d.kind === "dropper") tell(s, "Giữ ống nhỏ giọt rồi kéo sang cốc nước kế bên.");
        if (d.kind === "lens") tell(s, `Kéo kính ${d.id === "lensA" ? "A" : "B"} tới cốc em muốn soi.`);
        return;
      }
      if (d.kind === "jar") {
        const q = shelfGeo(g), k = q.trays.findIndex(t => inside(at, t, g.small ? 6 : 14));
        (s._fly ??= {})[d.id] = { x: at.x, y: at.y + 34 * q.k, k: q.k * 1.12, t: 0 };
        if (k >= 0) moveJar(s, api, d.id, k + 1);
        else if (at.y > g.sc.y && at.y < q.trays[0].y) moveJar(s, api, d.id, 0);
      } else if (d.kind === "sack") {
        if (d.kg) limed(s, api, d.kg);
        if (d.full) { s._wait = false; tell(s, "Ao đã quá nhiều vôi, không rắc thêm nữa. Mở cống thay nước hoặc làm ao mới.", "warn"); }
        else if (!d.kg) tell(s, "Kéo bao vôi ra mặt nước và giữ một chút để vôi rơi xuống.");
      } else if (d.kind === "dropper") {
        const q = benchGeo(s, g), k = colOf(q, at.x), n = dilutions(s);
        if (at.y < g.sc.y - 10 || at.y > g.strip.y + 10 || at.x < q.cx(n) + q.col * 0.4) return;
        if (k === WATER_GLASS && n + 1 !== k) return tell(s, "Cốc này để nguyên nước tinh khiết mà so sánh. Nhỏ vào cốc kế bên.");
        if (k > n + 1) return tell(s, "Pha lần lượt nhé: nhỏ vào cốc nước ngay kế bên.");
        doDilute(s, api);
      } else if (d.kind === "lens") {
        const q = benchGeo(s, g);
        if (at.y > g.sc.y - 10 && at.y < g.strip.y + 10) moveLens(s, api, d.id, colOf(q, at.x));
      } else if (!useAt(s, api, g, d.kind, d.id, at) && at.y < g.strip.y) tell(s, d.kind === "ladle" ? "Rắc xuống mặt nước nhé." : d.kind === "plant" ? "Trồng vào một trong ba luống đất nhé." : s.job === "garden" ? "Thả vào lọ nước ngâm đất của một luống." : "Thả ngay trên một lọ để thử.");
    },
    hover(p, s, api, view) {
      const g = geo(view, s);
      const hit = [...tabs(g), ...guessButtons(s, g), ...slots(s, g)].find(b => inside(p, b));
      s._hover = hit ? hit.kind + hit.id : null;
      let hand = hit ? (DRAGGED.includes(hit.kind) ? "grab" : "pointer") : inside(p, g.ruler) ? "pointer" : "";
      if (!hand && s._clock != null) {
        if (s.job === "shelf" && (jarAt(s, g, p) >= 0)) hand = "grab";
        if (isBench(s.job)) { const q = benchGeo(s, g), c = cupAt(s, q, dilutions(s)); if (Math.abs(p.x - c.x) < q.col / 2 && p.y > c.y - q.gh * 1.6 && p.y < c.y) hand = "grab"; if (showsLens(s) && ["lensA", "lensB"].some(key => { const a = handle(s, q, key); return Math.hypot(p.x - a.x, p.y - a.y) < a.r + 3; })) hand = "grab"; }
      }
      document.querySelector("canvas").style.cursor = hand;
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = (geoNow = geo(view, s));
    s._source = s.source; s._lens = { lensA: s.lensA, lensB: s.lensB };
    if (s._probe && !s._probing) { s._probeT -= Math.max(0, s._clock - (s._probeAt ?? s._clock)); if (s._probeT <= 0) s._probe = false; }
    s._probeAt = s._clock;
    if (s._fx?.where === "bed" && (s._fx.tool === "cabbage" || s._fx.tool === "phenol")) (s._soilDye ??= {})[s._fx.i] = s._fx.tool;
    plate(ctx, `${isBench(s.job) ? "bench" : s.job}|${s.tool}|${s.advanced}`, g.w, g.h, c => paintScene(c, s, g));
    ctx.save(); ctx.beginPath(); ctx.rect(0, g.sc.y - g.gap, g.w, g.h); ctx.clip();
    if (s.job === "shelf") drawShelf(ctx, s, g);
    else if (s.job === "pond") drawPond(ctx, s, g);
    else if (s.job === "garden") drawGarden(ctx, s, g);
    else drawBench(ctx, s, g);
    drawToolAtWork(ctx, s, g);
    ctx.restore();
    drawBubble(ctx, s, g);
    drawTabs(ctx, s, g);
    drawStrip(ctx, s, g);
    drawMarks(ctx, s, g);
    drawFoot(ctx, s, g);
    const d = s._drag;
    if (d?.moved && d.kind === "dropper") at(ctx, d.x, grip(d, g).y, g.small ? 0.72 : 1.25, () => drawDropper(ctx, colorAt(s.tool === "meter" ? "cabbage" : s.tool, glass(s.source, dilutions(s)).pH), true), 0.1);
    if (d?.moved && ["tool", "plant", "sack", "ladle"].includes(d.kind)) { // the thing in the hand, above everything
      const p = grip(d, g), k = g.small ? 0.8 : 1.5, wet = s.job === "pond" && inside(p, pondGeo(g));
      if (d.kind === "tool") at(ctx, p.x, p.y, k, () => drawTool(ctx, d.id, s._clock), 0.15);
      if (d.kind === "plant") at(ctx, p.x, p.y + 20 * k, k * 0.8, () => drawPlant(ctx, d.id, d.id === "hydrangea" ? 0.95 : 0.8, true, "hồng", s._clock));
      if (d.kind === "ladle") at(ctx, p.x, p.y, k, () => drawLadle(ctx));
      if (d.kind === "sack") {
        if (wet) for (let i = 0; i < 16; i++) { const t = (s._clock * 2.4 + i / 16) % 1; ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.beginPath(); ctx.arc(p.x - 24 * k + (rnd(i, 1) - 0.5) * 18 * k * t, p.y + 8 * k + t * 48 * k, 2.4 * k * (0.6 + rnd(i, 2)), 0, TAU); ctx.fill(); }
        at(ctx, p.x, p.y - 6 * k, k, () => drawSack(ctx, wet ? -1.9 + Math.sin(s._clock * 16) * 0.06 : 0));
      }
    }
    if (s._party != null) { ctx.save(); ctx.beginPath(); ctx.rect(0, g.sc.y, g.w, g.strip.y + g.strip.h - g.sc.y); ctx.clip(); } // petals stay off the words
    if (s._party != null) for (let i = 0; i < (g.small ? 26 : 46); i++) { // paper flowers for a solved case
      const t = s._party - rnd(i, 1) * 0.7, a = clamp(2.6 - s._party, 0, 1); if (t < 0) continue;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(rnd(i, 2) * g.w + Math.sin(t * 3 + i) * 14, -14 + t * (0.32 + rnd(i, 3) * 0.3) * g.h); ctx.rotate(t * 3 + i); ctx.scale(g.small ? 0.7 : 1.2, g.small ? 0.7 : 1.2);
      ctx.fillStyle = [RED, OCHRE, PLUM, "#3f8f8a", PINK][i % 5]; for (let j = 0; j < 5; j++) { ctx.beginPath(); ctx.arc(4 * Math.cos(j * 1.257), 4 * Math.sin(j * 1.257), 3, 0, TAU); ctx.fill(); } ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.arc(0, 0, 2, 0, TAU); ctx.fill(); ctx.restore();
    }
    if (s._party != null) ctx.restore();
  },
});
