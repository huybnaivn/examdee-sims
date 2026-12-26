import { mount, clamp } from "../../kit/v1/kit.js";
import {
  MAX, KEYS, SUBSTANCES, NOUN, REACTIONS, GUESSES, MISSIONS, MISSION_IDS, SHAPES, RADIUS,
  initialState, sanitize, reactionOf, reactionById, species, coefficients, pretty, atomCounts, elements, status, gcdAll,
  assemble, outcome, guessRight, explain, whyNotAttach, whyNotSubscript, list, setCount, setReaction, startMission,
  covered, missionResult, reactionBit, missionBit, isSolved, hasMedal, solvedCount,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const TEAL = "#1f8a78"; // the "before" side
const BLUE = "#2b63c4"; // the "after" side, drawn like a blueprint
const CREAM = "#fff6e2";
const INK = "#2a2240";
// [ball, symbol] per element; the symbol is always written on the ball
const ATOM = {
  H: ["#eef2fa", "#1f2a44"], O: ["#dd353c", "#fff"], C: ["#434a5c", "#fff"], N: ["#3f74f2", "#fff"], Cl: ["#6cc93a", "#12330a"],
  P: ["#f39a2c", "#3a2004"], Fe: ["#b05a28", "#fff"], Al: ["#b7c1d1", "#1c2740"], Zn: ["#93a5c6", "#141f38"], Na: ["#8a57d6", "#fff"], K: ["#6b3dc2", "#fff"],
};
const easeOut = t => 1 - (1 - t) ** 3;
const easeIO = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const inside = (q, p, pad = 0) => p.x >= q.x - pad && p.x <= q.x + q.w + pad && p.y >= q.y - pad && p.y <= q.y + q.h + pad;

// ---------- small drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const disc = (ctx, x, y, r, color) => { if (color) ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.fill(); };
const oval = (ctx, x, y, a, b, color) => { if (color) ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), 0, 0, TAU); ctx.fill(); };
const line = (ctx, color, width, ...pts) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
};
const grad = (ctx, y0, y1, ...stops) => { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
const glow = (ctx, x, y, r, rgb, a) => {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
};
const setFont = (ctx, size, weight = 700) => { ctx.font = `${weight} ${size}px ${FONT}`; };
const width = (ctx, text, size, weight = 700) => { setFont(ctx, size, weight); return ctx.measureText(text).width; };
function write(ctx, text, x, y, { size = 13, weight = 700, color = INK, align = "center", maxW = Infinity } = {}) {
  const w = width(ctx, text, size, weight);
  if (w > maxW) setFont(ctx, (size * maxW) / w, weight);
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(text, x, y);
}
/** Wrapped text centred on y; the font shrinks until it fits in maxLines. */
function block(ctx, text, x, y, maxW, { size = 14, min = 8, maxLines = 2, weight = 600, color = INK, align = "left", lead = 1.25 } = {}) {
  let lines;
  for (;; size -= 0.5) {
    setFont(ctx, size, weight);
    lines = [""];
    for (const word of text.split(" ")) {
      const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (ctx.measureText(next).width <= maxW || !lines.at(-1)) lines[lines.length - 1] = next; else lines.push(word);
    }
    if (lines.length <= maxLines || size <= min) break;
  }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
  lines.forEach((t, i) => ctx.fillText(t, x, y + (i - (lines.length - 1) / 2) * size * lead));
  return lines.length * size * lead;
}

// ---------- layout ----------
function geo(view) {
  const { w, h } = view;
  const small = w < 600 || h < 520;
  const k = small ? clamp((h - 325) / 60, 0, 1) : 1; // 0 on a very short stage
  const tall = small ? clamp((h - 420) / 300, 0, 1) : 0; // a narrow but tall stage: roomier cards and scales
  const m = small ? 6 : 18, gap = small ? lerp(3, 5, k) : 10;
  const foot = small ? 11 : 19;
  const wire = { y: 0, h: small ? lerp(17, 21, k) : 40 };
  const head = { x: m, y: wire.h, w: w - 2 * m, h: small ? lerp(33, 41, k) + tall * 14 : 70 };
  const cardY = head.y + head.h + gap, cardH = small ? lerp(58, 68, k) + tall * 46 : 136;
  const tallyH = small ? lerp(37, 45, k) + tall * 26 : 92, tallyY = h - foot - tallyH;
  const actH = small ? lerp(25, 30, k) + tall * 10 : 42, actY = tallyY - gap - actH;
  const cw = small ? clamp(w * 0.125, 42, 74) : 128;
  const trayW = (w - 2 * m - cw) / 2;
  const room = actY - gap - (cardY + cardH + gap), trayH = Math.min(room, trayW * 2), spare = (room - trayH) / 3, trayY = cardY + cardH + gap + spare;
  const top = small ? 14 : 28, rim = small ? 4 : 9; // header line and wooden rim of a tray
  const tray = x => ({ x, y: trayY, w: trayW, h: trayH, in: { x: x + rim + 2, y: trayY + top + 2, w: trayW - 2 * rim - 4, h: trayH - top - rim - 4 } });
  return {
    w, h, small, m, gap, foot, wire, head, rim, top, cardY, cardH,
    left: tray(m), right: tray(w - m - trayW),
    machine: { x: m + trayW, y: trayY, w: cw, h: trayH, cx: w / 2 },
    act: { x: m, y: actY - spare, w: w - 2 * m, h: actH },
    tally: { x: m, y: tallyY, w: w - 2 * m, h: tallyH },
    benchY: cardY + cardH + gap - (small ? 9 : 20),
  };
}

/** The cards spell the equation; each hangs right above the tray it fills. */
function cardsOf(s, g) {
  const r = reactionOf(s), all = species(r), nL = r.left.length;
  return all.map((f, i) => {
    const side = i < nL ? g.left : g.right;
    const n = i < nL ? nL : all.length - nL;
    const j = i < nL ? i : i - nL;
    const plus = g.small ? 11 : 30;
    const cell = (side.w - plus * (n - 1)) / n;
    const w = Math.min(cell, g.small ? 128 : 212);
    const x = side.x + j * (cell + plus) + (cell - w) / 2;
    const bh = g.small ? Math.min(22, g.cardH * 0.33) : 32, bw = Math.min(g.small ? 32 : 54, w / 2 - 3), pad = g.small ? 2 : 8;
    const by = g.cardY + g.cardH - bh - pad;
    const textH = g.small ? 16 : 39;
    return {
      i, f, x, y: g.cardY, w, h: g.cardH, cx: x + w / 2, side: i < nL ? "left" : "right",
      pic: { x: x + 3, y: g.cardY + (g.small ? 5 : 12), w: w - 6, h: by - textH - g.cardY - (g.small ? 5 : 13) },
      text: { x: x + 2, y: by - textH, w: w - 4, h: textH },
      minus: { x: x + w / 2 - bw - (g.small ? 1.5 : 5), y: by, w: bw, h: bh },
      plus: { x: x + w / 2 + (g.small ? 1.5 : 5), y: by, w: bw, h: bh },
    };
  });
}

const boxes = new Map();
/** Outline of a shape in shape units, with a little air around it. */
function boxOf(f) {
  if (!boxes.has(f)) {
    const xs = SHAPES[f].flatMap(([el, x]) => [x - RADIUS[el], x + RADIUS[el]]);
    const ys = SHAPES[f].flatMap(([el, , y]) => [y - RADIUS[el], y + RADIUS[el]]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    boxes.set(f, { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0 + 0.42, h: y1 - y0 + 0.42, w0: x1 - x0, h0: y1 - y0 });
  }
  return boxes.get(f);
}

/** Grids for one or two kinds of molecule on a W × H tray at scale u, or null if they do not fit. */
function arrange(groups, W, H, u) {
  const side = groups.map(({ n, b }) => { const rows = Math.min(n, Math.floor(H / (b.h * u))); return rows && { rows: Math.ceil(n / Math.ceil(n / rows)), cols: Math.ceil(n / rows) }; });
  if (side.every(Boolean)) {
    const ws = side.map((q, i) => q.cols * groups[i].b.w * u), free = W - ws.reduce((a, b) => a + b, 0);
    if (free >= 0) { let x = 0; return side.map((q, i) => { const w = ws[i] + free / side.length; x += w; return { ...q, x: x - w, y: 0, w, h: H }; }); }
  }
  const stack = groups.map(({ n, b }) => { const per = Math.floor(W / (b.w * u)); return per && { cols: Math.ceil(n / Math.ceil(n / per)), rows: Math.ceil(n / per) }; });
  if (!stack.every(Boolean)) return null;
  const hs = stack.map((q, i) => q.rows * groups[i].b.h * u), free = H - hs.reduce((a, b) => a + b, 0);
  if (free < 0) return null;
  let y = 0;
  return stack.map((q, i) => { const h = hs[i] + free / stack.length; y += h; return { ...q, x: 0, y: y - h, w: W, h }; });
}

const layouts = new Map();
/** Where every molecule and mould rests, and the one scale used for all atoms in the scene. */
function layout(s, g) {
  const r = reactionOf(s), c = coefficients(s, r), all = species(r), nL = r.left.length;
  const key = [r.id, c, g.w, g.h].join("|");
  if (layouts.has(key)) return layouts.get(key);
  const sides = [[g.left.in, 0, nL], [g.right.in, nL, all.length]].map(([box, a, b]) => ({ box, a, groups: all.slice(a, b).map((f, i) => ({ n: c[a + i], b: boxOf(f) })) }));
  let u = g.small ? 18 : 40;
  while (u > 3 && !sides.every(q => arrange(q.groups, q.box.w, q.box.h, u))) u *= 0.975;
  const pos = [];
  for (const { box, a, groups } of sides) {
    arrange(groups, box.w, box.h, u).forEach((q, i) => {
      const { n, b } = groups[i];
      const dx = Math.min(q.w / q.cols, b.w * u * 1.4), dy = Math.min(q.h / q.rows, b.h * u * 1.45);
      pos[a + i] = Array.from({ length: n }, (_, j) => {
        const row = Math.floor(j / q.cols), inRow = Math.min(q.cols, n - row * q.cols);
        return { x: box.x + q.x + q.w / 2 + ((j % q.cols) - (inRow - 1) / 2) * dx - b.cx * u, y: box.y + q.y + q.h / 2 + (row - (q.rows - 1) / 2) * dy - b.cy * u };
      });
    });
  }
  if (layouts.size > 60) layouts.clear();
  layouts.set(key, { u, pos });
  return layouts.get(key);
}

const plans = new Map();
/** Which atom goes where, with the order of the journey and the resting places of left-over atoms. */
function planOf(s) {
  const r = reactionOf(s), c = coefficients(s, r), key = `${r.id}|${c}`;
  if (!plans.has(key)) {
    const plan = assemble(r, c);
    const rest = plan.atoms.map((a, k) => ({ el: a.el, k })).filter(a => plan.atoms[a.k].slot < 0).sort((a, b) => a.el.localeCompare(b.el));
    rest.forEach((a, j) => (plan.atoms[a.k].rest = j));
    plan.rest = rest.length;
    plan.spread = Math.min(1.5, 0.12 * plan.atoms.length);
    plan.end = BREAK + plan.spread + FLY + 0.2;
    if (plans.size > 80) plans.clear();
    plans.set(key, plan);
  }
  return plans.get(key);
}
const BREAK = 0.8, FLY = 0.75; // s

function restPlace(j, n, g, u) {
  const b = g.left.in, pitch = Math.min(2.7 * u, Math.sqrt((b.w * b.h) / n) * 0.9);
  const cols = clamp(Math.ceil(Math.sqrt((n * b.w) / b.h)), 1, Math.max(1, Math.floor(b.w / pitch)));
  const rows = Math.ceil(n / cols), row = Math.floor(j / cols), inRow = Math.min(cols, n - row * cols);
  const dy = Math.min(pitch, b.h / rows);
  return { x: b.x + b.w / 2 + ((j % cols) - (inRow - 1) / 2) * pitch, y: b.y + b.h / 2 + (row - (rows - 1) / 2) * dy, k: Math.min(1, Math.min(pitch, dy) / (2.35 * u)) };
}

/** Buttons drawn in the scene; each also exists in the panel. */
function buttons(s, g) {
  const out = [];
  const step = (g.w - 2 * g.m) / REACTIONS.length;
  REACTIONS.forEach((r, i) => out.push({ id: `bulb-${i}`, kind: "bulb", reaction: r.id, n: i + 1, x: g.m + step * i, y: 0, w: step, h: g.wire.h }));
  const mr = g.small ? 10 : 17;
  MISSION_IDS.forEach((id, i) => out.push({ id: `mission-${id}`, kind: "medal", mission: id, n: i + 1, r: mr, cx: g.w - g.m - (g.small ? 4 : 14) - mr - (2 - i) * (mr * 2 + (g.small ? 3 : 7)), cy: g.head.y + g.head.h * 0.4 }));
  for (const b of out) if (b.kind === "medal") Object.assign(b, { x: b.cx - b.r, y: b.cy - b.r, w: b.r * 2, h: b.r * 2 + (g.small ? 6 : 12) });
  for (const c of cardsOf(s, g)) out.push({ id: `minus-${c.i}`, kind: "step", sp: c.i, d: -1, ...c.minus }, { id: `plus-${c.i}`, kind: "step", sp: c.i, d: 1, ...c.plus });
  const M = g.machine, R = g.small ? Math.min(17, M.h * 0.13) : 34;
  out.push({ id: "run", kind: "run", cx: M.cx, cy: M.y + M.h * 0.79, r: R, x: M.cx - R - 3, y: M.y + M.h * 0.79 - R - 3, w: R * 2 + 6, h: R * 2 + 6 });
  if (s._run) return out;
  const pill = (id, text, cx, w, more) => out.push({ id, kind: "pill", text, x: cx - w / 2, y: g.act.y, w, h: g.act.h, ...more });
  if (!s.ran) {
    const lead = g.small ? 0 : 118, w = Math.min(g.small ? 116 : 196, (g.act.w - lead - 2 * g.gap) / 3);
    [["fit", "Vừa khít"], ["extra", g.small ? "Có thừa" : "Có nguyên tử thừa"], ["short", g.small ? "Bị thiếu" : "Còn chỗ thiếu"]].forEach(([guess, text], i) =>
      pill(`guess-${guess}`, text, g.w / 2 + lead / 2 + (i - 1) * (w + g.gap), w, { guess }));
  } else {
    const good = status(reactionOf(s), coefficients(s)) === "balanced", w = g.small ? 142 : 218;
    pill("rewind", "Xếp lại như trước", g.w / 2 - (good ? w / 2 + g.gap / 2 : 0), w, { rewind: true });
    if (good) pill("next", "Phản ứng tiếp theo", g.w / 2 + w / 2 + g.gap / 2, w, { next: true });
  }
  return out;
}

// ---------- what the learner does ----------
const signature = s => `${s.reaction}|${coefficients(s)}`;

// A state that arrives from the host shows its end position at once and reports nothing. A result that
// was already on show is not reported again when it is run again; molecules laid out but never run are.
function wake(s) {
  if (s._clock != null) return;
  const sig = signature(s);
  Object.assign(s, { _clock: 0, _since: 99, _seen: s.ran ? { [sig]: true } : {}, _given: s.ran ? sig : "", _tilt: {} });
}
const parts = f => atomCounts({ left: [f], right: [] }, [1]).left;
const canvasCursor = c => { const el = document.querySelector("canvas"); if (el) el.style.cursor = c; };
const say = (s, text, tone = "warn") => { s._msg = { text, tone }; };

/** The arrangement changed (or is about to): the atoms go back to the molecules they came from. */
function unrun(s) {
  if (s.ran || s._run) for (const units of s._units?.slice(0, reactionOf(s).left.length) ?? []) for (const unit of units) if (unit.at) { unit.from = unit.at.map(p => ({ ...p })); unit.back = 1; }
  s.ran = false;
  s._run = null;
  s._verdict = "";
  s._msg = null;
  s._party = null;
}

function change(s, api, sp, delta, how) {
  wake(s);
  const f = species(reactionOf(s))[sp];
  const now = coefficients(s)[sp];
  if (now + delta > MAX) return say(s, `Mỗi khay chỉ chứa tối đa ${MAX} ${pretty(f)}. Ở đây ${MAX} là đủ cho mọi phản ứng.`), false;
  if (now + delta < 1) return say(s, `Phải còn ít nhất 1 ${pretty(f)}: thiếu một chất thì không còn là phản ứng này nữa.`), false;
  unrun(s);
  setCount(s, sp, now + delta);
  s._given = "";
  api.sync();
  if (how === "drag") api.emit("molecule-moved", { substance: sp + 1, change: delta, count: s[KEYS[sp]] }, "action");
  else api.emit("param", { key: KEYS[sp], value: s[KEYS[sp]] }, "param");
  return true;
}

function newScene(s) {
  s._units = null;
  s._fly = true; // the new molecules drop in from their cards
  s._run = null;
  s._msg = null;
  s._verdict = "";
  s._party = null;
  s._drag = null;
  s._given = "";
}
function pickReaction(s, api, id, tell) {
  wake(s);
  setReaction(s, id);
  newScene(s);
  api.sync();
  if (tell) api.emit("param", { key: "reaction", value: s.reaction }, "param");
}
function pickMission(s, api, id, tell) {
  wake(s);
  startMission(s, id);
  if (s.mission !== "none") newScene(s);
  api.sync();
  if (tell) api.emit("param", { key: "mission", value: s.mission }, "param");
}
function dropAtom(s, api, d, to) {
  const f = species(reactionOf(s))[to.sp];
  const hole = planOf(s).slots.find(q => q.sp === to.sp && q.unit === to.unit && q.atom < 0);
  if (!hole) return tryAttach(s, api, d.el, to.sp);
  s._shake = { sp: to.sp, t: 0.5 };
  say(s, `Chỗ trống của ${pretty(f)} cần ${hole.el}, không phải ${d.el}. Trong phản ứng hóa học, nguyên tử này không biến thành nguyên tử khác.`);
}
const nextReaction = s => {
  const at = REACTIONS.findIndex(r => r.id === s.reaction);
  const order = [...REACTIONS.slice(at + 1), ...REACTIONS.slice(0, at)];
  return (order.find(r => !isSolved(s, r.id)) ?? order[0]).id;
};

function run(s, api, guess) {
  wake(s);
  if (s._run) return;
  if (s.ran) unrun(s);
  s.guess = guess;
  s._msg = null;
  s._drag = null;
  s._run = { t: 0, guess };
  api.sync();
}
function rewind(s, api) {
  if (!s.ran) return;
  unrun(s);
  s.guess = "none";
  api.sync();
  api.emit("rewound", {}, "action");
}

/** Every atom has arrived: report the outcome, check the guess, the balance and the mission. */
function judge(s, api) {
  const r = reactionOf(s), c = coefficients(s, r), o = outcome(r, c), st = status(r, c), sig = signature(s);
  const { guess } = s._run;
  s._run = null;
  s.ran = true;
  s._since = 0;
  s._party = o.fits ? { t: 0 } : null;
  const fresh = !s._seen[sig], own = s._given !== sig; // a result the host handed over is no achievement
  s._seen[sig] = true;
  const right = guessRight(r, c, guess);
  s._verdict = guess === "none" ? "" : right ? "Em đoán đúng! " : "Khác với em đoán. ";
  api.emit("tested", { c1: c[0], c2: c[1], c3: c[2], c4: c[3] ?? 0, extra: o.extra, missing: o.missing, divisor: gcdAll(c), guess: GUESSES[guess] }, "result");
  if (right && fresh) api.emit("prediction-correct", { guess: GUESSES[guess] }, "goal");
  if (own && st === "balanced" && !isSolved(s, r.id)) {
    s.solved += reactionBit(r.id);
    s._lit = r.id;
    api.emit("balanced", { reaction: r.id, coefficients: c }, "goal");
  }
  const m = own ? missionResult(s) : "";
  s._won = "";
  if (m === "step") s.missionStep = 1;
  if (m === "done") {
    s._won = `Xong nhiệm vụ ${MISSION_IDS.indexOf(s.mission) + 1}! `;
    if (!hasMedal(s, s.mission)) {
      s.medals += missionBit(s.mission);
      api.emit("mission-done", { mission: MISSION_IDS.indexOf(s.mission) + 1 }, "goal");
    }
  }
  s._step = m === "step";
  api.sync();
}

/** The classic mistake: stick a left-over atom onto a finished molecule. */
function tryAttach(s, api, el, sp) {
  say(s, whyNotAttach(species(reactionOf(s))[sp], el));
  s._shake = { sp, t: 0.5 };
  api.emit("subscript-tried", { substance: sp + 1, how: 1 }, "action");
}
const firstRest = s => (s.ran ? planOf(s).atoms.find(a => a.slot < 0) : null);
function readFormula(s, api, sp) {
  const f = species(reactionOf(s))[sp];
  say(s, whyNotSubscript(f), "info");
  s._lock = { sp, t: 0.6 };
  if (/\d/.test(f)) api.emit("subscript-tried", { substance: sp + 1, how: 2 }, "action");
}

function press(s, api, b) {
  if (b.kind === "bulb") { if (b.reaction !== s.reaction || s.mission !== "none") pickReaction(s, api, b.reaction, true); }
  else if (b.kind === "medal") pickMission(s, api, b.mission, true);
  else if (b.kind === "step") change(s, api, b.sp, b.d, "button");
  else if (b.kind === "run") run(s, api, s.guess); // keep a guess made in the panel
  else if (b.guess) run(s, api, b.guess);
  else if (b.rewind) rewind(s, api);
  else if (b.next) pickReaction(s, api, nextReaction(s), true);
}

// ---------- atoms ----------
const sprites = new Map();
/** A glossy ball with its symbol, cached per element and pixel size. */
function ball(ctx, el, x, y, r) {
  if (r < 0.5) return;
  const dpr = window.devicePixelRatio || 1, px = Math.max(2, Math.round(r * dpr)), key = `${el}${px}`;
  let img = sprites.get(key);
  if (!img) {
    if (sprites.size > 400) sprites.clear();
    img = document.createElement("canvas");
    const S = (img.width = img.height = px * 2 + 4), c = img.getContext("2d"), o = S / 2;
    const [fill, ink] = ATOM[el] ?? ["#8a94a8", "#fff"];
    disc(c, o, o, px, fill);
    const dark = c.createRadialGradient(o - px * 0.3, o - px * 0.35, px * 0.35, o, o, px);
    dark.addColorStop(0, "rgba(10,12,40,0)"); dark.addColorStop(0.72, "rgba(10,12,40,.1)"); dark.addColorStop(1, "rgba(10,12,40,.5)");
    disc(c, o, o, px, dark);
    const shine = c.createRadialGradient(o - px * 0.38, o - px * 0.5, 0, o - px * 0.38, o - px * 0.5, px * 0.55);
    shine.addColorStop(0, "rgba(255,255,255,.75)"); shine.addColorStop(1, "rgba(255,255,255,0)");
    disc(c, o, o, px, shine);
    c.strokeStyle = "rgba(12,14,40,.55)"; c.lineWidth = Math.max(0.8, px * 0.05); c.beginPath(); c.arc(o, o, px, 0, TAU); c.stroke();
    write(c, el, o, o + px * 0.06, { size: px * (el.length > 1 ? 1.02 : 1.26), weight: 800, color: ink });
    sprites.set(key, img);
  }
  const d = (r * img.width) / px;
  ctx.drawImage(img, x - d / 2, y - d / 2, d, d);
}
/** An empty place in a mould: a blueprint circle with the symbol of the atom it waits for. */
function hole(ctx, el, x, y, r, missing, pulse = 0) {
  ctx.fillStyle = missing ? `rgba(196,38,52,${0.75 + 0.25 * pulse})` : "#1c4a9c";
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.setLineDash([Math.max(2, r * 0.32), Math.max(1.6, r * 0.24)]);
  ctx.strokeStyle = missing ? "#ffd9d2" : "#bfe0ff"; ctx.lineWidth = Math.max(1, r * 0.09);
  ctx.beginPath(); ctx.arc(x, y, r - ctx.lineWidth / 2, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  write(ctx, el, x, y + r * 0.06, { size: r * (el.length > 1 ? 0.95 : 1.15), weight: 700, color: missing ? "#fff" : "#d5ebff" });
}
function molecule(ctx, f, x, y, u, mould) {
  for (const [el, dx, dy] of SHAPES[f]) (mould ? hole : ball)(ctx, el, x + dx * u, y + dy * u, RADIUS[el] * u);
}
const shadowOf = (ctx, f, x, y, u, lift = 0) => {
  const b = boxOf(f);
  ctx.fillStyle = `rgba(8,20,30,${0.3 - lift * 0.12})`;
  ctx.beginPath(); ctx.ellipse(x + (b.cx + 0.25) * u, y + (b.cy + b.h0 / 2 - 0.15) * u + lift * 16, (b.w0 / 2) * u * 0.92, Math.min(b.h0 / 2, 0.75) * u * 0.7, 0, 0, TAU); ctx.fill();
};

// ---------- the real reaction, seen through the window (a 200 × 130 picture, y down) ----------
function flame(ctx, x, y, w, h, t, [outer, mid, core], seed = 0) {
  for (const [k, color] of [[1, outer], [0.66, mid], [0.34, core]]) {
    const lean = Math.sin(t * 7 + seed) * w * 0.09, tall = h * k * (1 + 0.06 * Math.sin(t * 17 + seed * 3 + k)), a = (w / 2) * (0.35 + 0.65 * k);
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y + 1);
    ctx.bezierCurveTo(x - a * 1.25, y, x - a, y - tall * 0.5, x + lean, y - tall);
    ctx.bezierCurveTo(x + a, y - tall * 0.5, x + a * 1.25, y, x, y + 1); ctx.fill();
  }
}
const BLUE_FIRE = ["rgba(60,120,255,.55)", "rgba(110,180,255,.75)", "rgba(225,245,255,.95)"];
const WARM_FIRE = ["rgba(255,120,30,.75)", "rgba(255,190,60,.9)", "#fff6c8"];
function sparks(ctx, x, y, n, reach, t, color, up = 0.3) {
  for (let i = 0; i < n; i++) {
    const q = (t * (0.9 + rnd(i, 1)) + rnd(i, 2)) % 1, a = rnd(i + Math.floor(t * (0.9 + rnd(i, 1)) + rnd(i, 2)), 3) * TAU;
    const d = reach * (0.3 + 0.7 * rnd(i, 4)) * easeOut(q), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.8 - up * reach * q + reach * 0.9 * q * q;
    ctx.globalAlpha = 1 - q; line(ctx, color, 1.5, px, py, px - Math.cos(a) * 5 * (1 - q), py - Math.sin(a) * 4 * (1 - q));
  }
  ctx.globalAlpha = 1;
}
const bubbles = (ctx, x0, x1, y0, y1, n, t, speed) => {
  for (let i = 0; i < n; i++) {
    const q = (t * speed * (0.6 + rnd(i, 7) * 0.8) + rnd(i, 8)) % 1, x = lerp(x0, x1, rnd(i, 9)) + Math.sin(t * 4 + i) * 1.5;
    ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(x, lerp(y0, y1, q), 1.1 + 1.8 * rnd(i, 5) * (0.5 + q), 0, TAU); ctx.fill(); ctx.stroke();
  }
};
function spiritLamp(ctx, x, y, k = 1) { // bottom centre
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.fillStyle = "rgba(190,225,245,.35)"; rr(ctx, -20, -24, 40, 24, 9); ctx.fill();
  ctx.fillStyle = "rgba(120,170,235,.65)"; rr(ctx, -18, -13, 36, 11.5, 6); ctx.fill();
  line(ctx, "rgba(255,255,255,.6)", 1.2, -15, -19, -15, -8);
  line(ctx, "#f3ead2", 2.4, 0, -26, 2, -12, -4, -4);
  ctx.fillStyle = "#b8892f"; rr(ctx, -7, -29, 14, 6, 2); ctx.fill();
  ctx.fillStyle = "#f3ead2"; ctx.fillRect(-2.4, -33, 4.8, 5);
  ctx.restore();
}
function tube(ctx, x, y, w, h, fill, level) { // upright test tube, top centre at x, y
  ctx.save();
  ctx.fillStyle = "rgba(215,235,250,.16)"; rr(ctx, x - w / 2, y, w, h, [2, 2, w / 2, w / 2]); ctx.fill(); ctx.clip();
  if (fill) { ctx.fillStyle = fill; ctx.fillRect(x - w / 2, y + h * (1 - level), w, h * level); oval(ctx, x, y + h * (1 - level), w / 2, 2.6, "rgba(255,255,255,.45)"); }
  ctx.restore();
  ctx.strokeStyle = "rgba(225,240,252,.85)"; ctx.lineWidth = 1.6; rr(ctx, x - w / 2, y, w, h, [2, 2, w / 2, w / 2]); ctx.stroke();
  line(ctx, "rgba(255,255,255,.55)", 1.8, x - w / 2 + 4, y + 8, x - w / 2 + 4, y + h * 0.7);
  ctx.strokeStyle = "rgba(235,246,255,.95)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, w / 2 + 2, 2.6, 0, 0, TAU); ctx.stroke();
}
const table = (ctx, color = "#3a2b3f") => { ctx.fillStyle = color; ctx.fillRect(-400, 118, 1000, 300); ctx.fillStyle = "rgba(255,255,255,.1)"; ctx.fillRect(-400, 118, 1000, 1.5); };
const jarOutline = ctx => {
  ctx.strokeStyle = "rgba(225,240,252,.85)"; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(84, 16); ctx.lineTo(84, 26); ctx.quadraticCurveTo(58, 34, 58, 54); ctx.lineTo(58, 108); ctx.quadraticCurveTo(58, 117, 68, 117); ctx.lineTo(132, 117); ctx.quadraticCurveTo(142, 117, 142, 108); ctx.lineTo(142, 54); ctx.quadraticCurveTo(142, 34, 116, 26); ctx.lineTo(116, 16);
};
const metalInAcid = (ctx, t, fizz) => {
  table(ctx); ctx.fillStyle = "#6b4a33"; ctx.fillRect(54, 104, 92, 14);
  tube(ctx, 100, 12, 46, 102, "rgba(150,205,240,.5)", 0.7);
  if (fizz) for (let i = 0; i < 4; i++) { ctx.save(); ctx.translate(89 + i * 7.5, 98 - (i % 2) * 7 + Math.sin(t * 3 + i) * 1.5); ctx.rotate(0.6 * i + 0.3); ctx.fillStyle = "#2c3550"; ctx.fillRect(-9, -3.2, 18, 6.4); ctx.fillStyle = i % 2 ? "#eef2f9" : "#c3cddd"; ctx.fillRect(-8, -2.3, 16, 4.6); ctx.restore(); }
  else for (const [x, y, r] of [[91, 100, 7.5], [105, 103, 8], [112, 92, 6], [98, 90, 6]]) { disc(ctx, x, y, r + 0.8, "#2c3550"); disc(ctx, x, y, r, "#8793ad"); disc(ctx, x - r * 0.25, y - r * 0.3, r * 0.45, "#dbe3f2"); }
  bubbles(ctx, 84, 116, 100, 46, fizz ? 46 : 22, t, fizz ? 0.95 : 0.6);
  if (fizz) for (let i = 0; i < 12; i++) disc(ctx, 81 + i * 3.5, 43 + Math.sin(t * 6 + i * 2) * 1.2, 2.6, "rgba(255,255,255,.7)");
  for (let i = 0; i < 4; i++) { const q = (t * 0.35 + i / 4) % 1; oval(ctx, 100 + Math.sin(t + i * 2) * 6, 10 - q * 24, 5 + q * 7, 3 + q * 3, `rgba(230,240,255,${0.22 * (1 - q)})`); }
};
const REAL = {
  pop(ctx, t) {
    table(ctx);
    const q = t % 4.4, bang = q - 1.5;
    if (bang < 0) {
      line(ctx, "#d8dbe8", 1, 78, 118, 80 + Math.sin(t * 2) * 2, 74);
      const x = 80 + Math.sin(t * 2) * 2;
      ctx.fillStyle = "#e0577a"; ctx.beginPath(); ctx.ellipse(x, 48, 21, 25, 0, 0, TAU); ctx.fill(); oval(ctx, x - 7, 38, 5, 8, "rgba(255,255,255,.45)");
      write(ctx, "H₂", x, 49, { size: 13, color: "#fff" });
    }
    const near = clamp(q / 1.4, 0, 1), cx = lerp(190, 112, easeIO(bang > 0 ? clamp(1 - (bang - 1.2) * 1.2, 0, 1) : near));
    line(ctx, "#b98a55", 3, cx + 4, 56, cx + 90, 84); flame(ctx, cx, 57, 9, 18, t, WARM_FIRE);
    if (bang >= 0 && bang < 0.9) {
      const a = easeOut(clamp(bang / 0.35, 0, 1)), f = 1 - clamp((bang - 0.25) / 0.65, 0, 1);
      ctx.globalAlpha = f; glow(ctx, 80, 48, 105 * a + 5, "255,170,70", 1); disc(ctx, 80, 48, 40 * a, "rgba(255,214,120,.95)"); disc(ctx, 80, 48, 22 * a, "#fffbe6");
      write(ctx, "BỤP!", 80, 47, { size: 18 * a, weight: 900, color: "#b32d12" }); ctx.globalAlpha = 1;
    }
    if (bang > 0.3) for (let i = 0; i < 22; i++) { const p = clamp((bang - 0.3) / 2.4 - rnd(i, 2) * 0.3, 0, 1); if (p > 0 && p < 1) disc(ctx, 80 + (rnd(i, 3) - 0.5) * 90, 34 + rnd(i, 4) * 40 + p * 34, 1.7, `rgba(190,225,255,${0.85 * (1 - p)})`); }
  },
  bubbles: (ctx, t) => metalInAcid(ctx, t, false),
  fizz: (ctx, t) => metalInAcid(ctx, t, true),
  tower(ctx, t) {
    ctx.fillStyle = grad(ctx, -40, 118, "#2b3a72", "#e2885a"); ctx.fillRect(-400, -200, 1000, 400);
    ctx.fillStyle = "#2b2848"; for (const [x, w, h] of [[8, 14, 60], [26, 22, 34], [156, 16, 74], [176, 24, 40]]) ctx.fillRect(x, 118 - h, w, h);
    ctx.fillStyle = "#221f3a"; ctx.fillRect(-400, 117, 1000, 300);
    for (let i = 0; i < 4; i++) { const q = (t * 0.2 + i / 4) % 1; oval(ctx, 164 + q * 24, 40 - q * 34, 6 + q * 12, 5 + q * 7, `rgba(255,240,230,${0.35 * (1 - q)})`); }
    const steel = ctx.createLinearGradient(72, 0, 128, 0); ["#77839d", "#e6ecf6", "#66718b"].forEach((c, i) => steel.addColorStop(i / 2, c));
    ctx.strokeStyle = "#97a4bd"; ctx.lineWidth = 6; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(-60, 98); ctx.lineTo(50, 98); ctx.lineTo(50, 30); ctx.lineTo(76, 30); ctx.moveTo(124, 100); ctx.lineTo(260, 100); ctx.stroke();
    ctx.fillStyle = steel; rr(ctx, 72, 6, 56, 112, [26, 26, 6, 6]); ctx.fill();
    for (let i = 0; i < 3; i++) { const y = 34 + i * 25; ctx.fillStyle = "#33202a"; rr(ctx, 80, y, 40, 16, 4); ctx.fill(); ctx.fillStyle = `rgba(255,${120 + 40 * Math.sin(t * 2 + i)},50,.9)`; rr(ctx, 83, y + 8, 34, 6, 2); ctx.fill(); for (let j = 0; j < 4; j++) disc(ctx, 86 + ((j * 9 + t * 14) % 30), y + 5, 1.6, "#d6e4ff"); }
    for (let i = 0; i < 7; i++) disc(ctx, -10 + ((t * 26 + i * 16) % 60), 98, 2, i % 3 ? "#fff" : "#7fa2ff");
    for (let i = 0; i < 6; i++) disc(ctx, 128 + ((t * 26 + i * 16) % 90), 100, 2.2, "#8ff0c8");
    write(ctx, "N₂, H₂", 26, 86, { size: 9, color: "#fff" }); write(ctx, "NH₃", 150, 88, { size: 9, color: "#fff" });
  },
  stove(ctx, t) {
    table(ctx, "#4b3b46");
    ctx.fillStyle = "#23252f"; rr(ctx, 50, 104, 100, 14, 4); ctx.fill(); ctx.fillStyle = "#4a4e5e"; rr(ctx, 70, 94, 60, 11, 4); ctx.fill();
    glow(ctx, 100, 84, 70, "80,140,255", 0.4);
    for (let i = 0; i < 9; i++) flame(ctx, 74 + i * 6.5, 95, 8.5, 23 + 4 * Math.sin(i * 2.3), t, BLUE_FIRE, i);
    line(ctx, "#8a8fa0", 3, 60, 104, 60, 66, 140, 66, 140, 104);
    ctx.fillStyle = grad(ctx, 26, 66, "#d9dee9", "#8d96aa"); rr(ctx, 64, 30, 72, 35, [3, 3, 10, 10]); ctx.fill();
    line(ctx, "#6c748a", 4, 58, 38, 64, 38); line(ctx, "#6c748a", 4, 136, 38, 142, 38); oval(ctx, 100, 30, 38, 4, "#eef2f8"); disc(ctx, 100, 25, 3.4, "#6c748a");
    for (let i = 0; i < 5; i++) { const q = (t * 0.45 + i / 5) % 1; oval(ctx, 78 + i * 11 + Math.sin(t * 2 + i) * 3, 24 - q * 26, 3 + q * 6, 3 + q * 4, `rgba(255,255,255,${0.35 * (1 - q)})`); }
  },
  wire(ctx, t) {
    table(ctx); glow(ctx, 100, 66, 85, "255,150,50", 0.35 + 0.08 * Math.sin(t * 20));
    ctx.fillStyle = "rgba(120,180,230,.45)"; ctx.beginPath(); ctx.moveTo(59, 102); ctx.lineTo(141, 102); ctx.lineTo(141, 108); ctx.quadraticCurveTo(141, 116, 132, 116); ctx.lineTo(68, 116); ctx.quadraticCurveTo(59, 116, 59, 108); ctx.fill();
    line(ctx, "#8c93a6", 2, 100, -20, 100, 26);
    const coil = []; for (let i = 0; i <= 44; i++) coil.push(100 + Math.sin(i * 0.9) * 9, 26 + i * 0.95); line(ctx, "#9a6a5a", 2.6, ...coil); line(ctx, "#ffb347", 3, ...coil.slice(-26)); line(ctx, "#fff3c2", 1.4, ...coil.slice(-14));
    disc(ctx, 100, 70, 5 + Math.sin(t * 24), "#fffbe0"); sparks(ctx, 100, 70, 34, 40, t, "#ffd36a", 0.1); jarOutline(ctx); ctx.stroke();
  },
  bake(ctx, t) {
    table(ctx); spiritLamp(ctx, 74, 118); flame(ctx, 74, 86, 17, 34, t, WARM_FIRE);
    line(ctx, "#7d8598", 4, 168, 118, 168, 20); line(ctx, "#7d8598", 4, 168, 48, 126, 44);
    ctx.save(); ctx.translate(58, 46); ctx.rotate(0.13);
    ctx.fillStyle = "rgba(215,235,250,.18)"; rr(ctx, 0, -11, 112, 22, [11, 2, 2, 11]); ctx.fill();
    ctx.fillStyle = "#9c3a1e"; ctx.beginPath(); ctx.moveTo(3, 8); ctx.quadraticCurveTo(8, -5, 22, -3); ctx.quadraticCurveTo(36, 2, 44, 10); ctx.lineTo(10, 10); ctx.fill();
    for (let i = 0; i < 14; i++) disc(ctx, 8 + rnd(i, 1) * 30, 8 - rnd(i, 2) * 8 * (1 - Math.abs(i / 7 - 1) * 0.5), 1.1, "#c65a34");
    ctx.strokeStyle = "rgba(225,240,252,.85)"; ctx.lineWidth = 1.6; rr(ctx, 0, -11, 112, 22, [11, 2, 2, 11]); ctx.stroke();
    for (let i = 0; i < 12; i++) disc(ctx, 74 + rnd(i, 4) * 34, (i % 2 ? -8 : 8) + rnd(i, 5) * 2 - 1, 1.2 + 0.9 * Math.abs(Math.sin(t * 0.7 + i)), "rgba(200,232,255,.95)");
    for (let i = 0; i < 5; i++) { const q = (t * 0.4 + i / 5) % 1; oval(ctx, 40 + q * 84, -3 - q * 3, 4 + q * 5, 2.6 + q * 2.5, `rgba(255,255,255,${0.3 * (1 - q)})`); }
    ctx.restore(); const d = (t * 0.6) % 1; disc(ctx, 170, 62 + d * d * 54, 1.8, "rgba(200,232,255,.95)");
  },
  skitter(ctx, t) {
    table(ctx); ctx.fillStyle = "rgba(200,225,245,.25)"; ctx.beginPath(); ctx.ellipse(100, 70, 78, 26, 0, 0, TAU); ctx.ellipse(100, 100, 66, 18, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(200,225,245,.22)"; ctx.beginPath(); ctx.moveTo(22, 70); ctx.quadraticCurveTo(26, 112, 60, 117); ctx.lineTo(140, 117); ctx.quadraticCurveTo(174, 112, 178, 70); ctx.fill();
    const pink = 0.35 + 0.25 * Math.sin(t * 0.5); oval(ctx, 100, 74, 71, 22, "#9fcdf0"); oval(ctx, 100, 74, 71, 22, `rgba(232,70,150,${pink})`);
    const at = q => [100 + Math.cos(q * 1.7) * 48 + Math.sin(q * 3.1) * 8, 74 + Math.sin(q * 1.7) * 12];
    for (let i = 26; i > 0; i--) { const [x, y] = at(t - i * 0.045); oval(ctx, x, y, 3 + i * 0.3, 1.6 + i * 0.12, `rgba(255,40,140,${0.4 * (1 - i / 27)})`); }
    const [x, y] = at(t); for (let i = 0; i < 9; i++) disc(ctx, x + (rnd(i, Math.floor(t * 14)) - 0.5) * 18, y + (rnd(i, Math.floor(t * 14) + 9) - 0.5) * 6, 1.3, "#fff");
    glow(ctx, x, y - 6, 20, "255,205,80", 0.75); flame(ctx, x, y - 4, 9, 17, t, ["rgba(255,190,40,.8)", "#ffe27a", "#fffbe0"]); disc(ctx, x, y - 3, 4.6, "#dfe5f0"); disc(ctx, x - 1.4, y - 4.6, 1.5, "#fff");
    ctx.strokeStyle = "rgba(235,246,255,.9)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(100, 70, 78, 26, 0, 0, TAU); ctx.stroke();
    for (let i = 0; i < 4; i++) { const q = (t * 0.5 + i / 4) % 1; oval(ctx, x + Math.sin(t + i) * 5, y - 20 - q * 34, 4 + q * 6, 3 + q * 4, `rgba(255,255,255,${0.25 * (1 - q)})`); }
  },
  splint(ctx, t) {
    table(ctx); spiritLamp(ctx, 76, 118, 0.9); flame(ctx, 76, 89, 16, 14, t, WARM_FIRE);
    tube(ctx, 76, 30, 28, 54, null, 0); ctx.fillStyle = "#f2f4f8"; rr(ctx, 64, 66, 24, 16, [3, 3, 12, 12]); ctx.fill(); bubbles(ctx, 66, 86, 68, 32, 12, t, 0.8);
    line(ctx, "#7d8598", 3.6, 168, 118, 168, 30); line(ctx, "#7d8598", 3.6, 168, 46, 92, 46);
    const q = t % 3.4, close = easeIO(clamp(q / 1, 0, 1)) * (1 - easeIO(clamp((q - 2.7) / 0.7, 0, 1))), x = lerp(150, 84, close), y = lerp(12, 27, close), big = close > 0.85;
    line(ctx, "#c79a63", 3, x, y, x + 60, y - 14);
    if (big) { glow(ctx, x, y - 8, 46, "255,200,90", 0.8); flame(ctx, x, y + 2, 15, 29, t, WARM_FIRE); } else { glow(ctx, x, y, 12, "255,90,30", 0.8); disc(ctx, x, y, 2.8, "#ff6a2c"); }
    write(ctx, "O₂", 106, 40, { size: 10, color: "#cfe6ff" });
  },
  powder(ctx, t) {
    table(ctx); glow(ctx, 100, 66, 95, "255,240,200", 0.45 + 0.1 * Math.sin(t * 23)); spiritLamp(ctx, 100, 118); flame(ctx, 100, 86, 20, 40, t, WARM_FIRE);
    const tap = Math.sin(t * 9) * 1.4; ctx.save(); ctx.translate(128, 14 + tap); ctx.rotate(-0.22); ctx.fillStyle = "#f7f2e4"; ctx.fillRect(-20, -3, 60, 5); ctx.fillStyle = "#aeb8c9"; ctx.beginPath(); ctx.ellipse(-4, -3, 14, 4, 0, Math.PI, TAU); ctx.fill(); ctx.restore();
    for (let i = 0; i < 26; i++) { const q = (t * 1.3 + rnd(i, 1)) % 1; disc(ctx, 107 - q * 7 + (rnd(i, 2) - 0.5) * 9, 20 + q * 34, 0.9, "#cdd5e2"); }
    sparks(ctx, 100, 58, 40, 46, t, "#fffdf0", 0.35); disc(ctx, 100, 58, 7 + 2 * Math.sin(t * 27), "#fff");
  },
  furnace(ctx, t) {
    ctx.fillStyle = "#2b1c26"; ctx.fillRect(-400, -200, 1000, 600); glow(ctx, 112, 96, 120, "255,120,40", 0.55);
    ctx.fillStyle = "#1c141c"; ctx.fillRect(-400, 118, 1000, 300);
    ctx.fillStyle = grad(ctx, 0, 116, "#6f4a42", "#93573f"); ctx.beginPath(); ctx.moveTo(38, 0); ctx.lineTo(82, 0); ctx.lineTo(100, 74); ctx.lineTo(92, 117); ctx.lineTo(28, 117); ctx.lineTo(20, 74); ctx.fill();
    ctx.strokeStyle = "rgba(30,14,20,.4)"; ctx.lineWidth = 1; for (let y = 12; y < 116; y += 12) { const a = y < 74 ? y * 0.243 : 18 - (y - 74) * 0.186; ctx.beginPath(); ctx.moveTo(38 - a, y); ctx.lineTo(82 + a, y); ctx.stroke(); }
    const hot = 0.8 + 0.2 * Math.sin(t * 5); ctx.fillStyle = `rgba(255,150,50,${hot})`; rr(ctx, 40, 76, 40, 24, 10); ctx.fill(); ctx.fillStyle = "#ffe9a0"; rr(ctx, 48, 84, 24, 14, 6); ctx.fill();
    ctx.strokeStyle = "#ffb03a"; ctx.lineWidth = 8; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(70, 92); ctx.quadraticCurveTo(134, 84, 146, 104); ctx.stroke(); ctx.strokeStyle = "#fff2b8"; ctx.lineWidth = 3.2; ctx.stroke();
    ctx.fillStyle = "#4a4353"; ctx.beginPath(); ctx.moveTo(126, 100); ctx.lineTo(174, 100); ctx.lineTo(166, 121); ctx.lineTo(134, 121); ctx.fill(); oval(ctx, 150, 101, 24, 4.6, "#ffcf5c"); oval(ctx, 148, 101, 12, 2.4, "#fff6cf");
    sparks(ctx, 147, 99, 22, 32, t, "#ffd36a", 0.6);
  },
  lamp(ctx, t) {
    table(ctx, "#2a2140"); glow(ctx, 100, 44, 80, "90,140,255", 0.45); spiritLamp(ctx, 100, 118, 1.35);
    flame(ctx, 100, 75, 27, 58, t, ["rgba(70,120,255,.5)", "rgba(120,175,255,.6)", "rgba(255,225,170,.85)"]);
  },
  smoke(ctx, t) {
    table(ctx); jarOutline(ctx); ctx.save(); ctx.clip(); glow(ctx, 100, 74, 70, "255,240,170", 0.9);
    for (let i = 0; i < 26; i++) { const q = (t * 0.22 + rnd(i, 1)) % 1; disc(ctx, 66 + rnd(i, 2) * 68 + Math.sin(t + i) * 5, 118 - q * 92, 9 + 8 * rnd(i, 3), `rgba(255,255,255,${0.3 * Math.sin(Math.PI * q)})`); }
    ctx.restore(); line(ctx, "#8c93a6", 2, 100, -20, 100, 72, 94, 78); oval(ctx, 100, 79, 9, 3, "#6d7488");
    flame(ctx, 100, 79, 15, 24, t, ["rgba(255,235,140,.85)", "#fff6c4", "#fff"]); jarOutline(ctx); ctx.stroke();
  },
};

/** A window opens over the emptied "before" tray and shows what this reaction looks like for real. */
function drawReal(ctx, s, g, r) {
  const T = g.left, open = easeIO(clamp((s._since - 0.25) / 0.7, 0, 1));
  if (open <= 0) return;
  const pad = g.small ? 3 : 8, b = { x: T.x + pad, y: T.y + pad, w: T.w - 2 * pad, h: T.h - 2 * pad }, capH = g.small ? clamp(T.h * 0.24, 25, 37) : 58;
  ctx.save();
  rr(ctx, b.x, b.y, b.w, b.h, g.small ? 6 : 12); ctx.clip();
  ctx.fillStyle = grad(ctx, b.y, b.y + b.h, "#1b2145", "#3a2f55"); ctx.fillRect(b.x, b.y, b.w, b.h);
  const vh = b.h - capH, k = Math.min(b.w / 200, vh / 130);
  ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, vh); ctx.clip();
  ctx.translate(b.x + b.w / 2 - 100 * k, b.y + vh - 130 * k); ctx.scale(k, k);
  REAL[r.real.kind](ctx, s._since);
  ctx.restore();
  ctx.fillStyle = "#fffaf0"; ctx.fillRect(b.x, b.y + vh, b.w, capH);
  block(ctx, r.real.text, b.x + b.w / 2, b.y + vh + capH / 2, b.w - (g.small ? 8 : 26), { size: g.small ? 9.5 : 14.5, min: 7.5, maxLines: 3, align: "center", weight: 600, lead: 1.2 });
  const tag = "Ngoài đời thật", ts = g.small ? 8.5 : 12.5, tw = width(ctx, tag, ts, 800) + (g.small ? 9 : 18);
  ctx.fillStyle = "rgba(255,250,240,.92)"; rr(ctx, b.x + 4, b.y + 4, tw, ts * 1.65, ts); ctx.fill(); write(ctx, tag, b.x + 4 + tw / 2, b.y + 4 + ts * 0.86, { size: ts, weight: 800, color: "#7a3d12" });
  if (open < 1) for (const d of [-1, 1]) { // shutters sliding away
    const x = d < 0 ? b.x - (b.w / 2) * open : b.x + b.w / 2 + (b.w / 2) * open;
    ctx.fillStyle = grad(ctx, b.y, b.y + b.h, "#97a3ba", "#5d6881"); ctx.fillRect(x, b.y, b.w / 2, b.h);
    for (let y = b.y + 8; y < b.y + b.h; y += 14) { ctx.fillStyle = "rgba(20,26,48,.22)"; ctx.fillRect(x, y, b.w / 2, 2); }
  }
  ctx.restore();
  ctx.strokeStyle = "#cfa552"; ctx.lineWidth = g.small ? 2.5 : 5; rr(ctx, b.x, b.y, b.w, b.h, g.small ? 6 : 12); ctx.stroke();
}

/** Balanced but not the smallest numbers: the same small equation several times over. */
const GROUP = ["#ffd166", "#ff9fb2", "#9be7a6", "#a9c8ff", "#e2b6ff", "#ffc38a"];
function drawGroups(ctx, s, g, r, c) {
  const n = gcdAll(c), b = g.left.in, a = clamp(s._since * 2.5, 0, 1), all = species(r), nL = r.left.length;
  const part = (x, y) => all.slice(x, y).map((f, i) => `${c[x + i] / n === 1 ? "" : `${c[x + i] / n} `}${pretty(f)}`).join(" + ");
  const text = `${part(0, nL)} → ${part(nL, all.length)}`, rowH = Math.min(g.small ? 34 : 62, (b.h - (g.small ? 16 : 34)) / n), size = Math.min(g.small ? 13 : 22, rowH * 0.42);
  ctx.save(); ctx.globalAlpha = a;
  const y0 = b.y + (b.h - (g.small ? 14 : 30) - n * rowH) / 2;
  for (let i = 0; i < n; i++) {
    const y = y0 + i * rowH;
    ctx.fillStyle = "rgba(0,0,0,.25)"; rr(ctx, b.x + 3, y + 3, b.w - 6, rowH - 5, 7); ctx.fill();
    ctx.fillStyle = GROUP[i]; rr(ctx, b.x + 3, y, b.w - 6, rowH - 5, 7); ctx.fill();
    write(ctx, `Nhóm ${i + 1}`, b.x + b.w / 2, y + rowH * 0.25, { size: size * 0.66, weight: 700, color: "#6b4a20" });
    write(ctx, text, b.x + b.w / 2, y + rowH * 0.6, { size, weight: 800, maxW: b.w - 16 });
  }
  write(ctx, "Chỉ cần viết một nhóm", b.x + b.w / 2, y0 + n * rowH + (g.small ? 6 : 14), { size: g.small ? 10 : 16, color: "#eafff6", maxW: b.w - 4 });
  ctx.restore();
}

// ---------- the workshop ----------
let room = null;
/** Wall, bench and trays never move: painted once per stage size. */
function paintRoom(ctx, g) {
  const dpr = window.devicePixelRatio || 1, key = [g.w, g.h, dpr].join();
  if (room?.key !== key) {
    const img = document.createElement("canvas"); img.width = Math.round(g.w * dpr); img.height = Math.round(g.h * dpr);
    const c = img.getContext("2d"); c.scale(dpr, dpr);
    // pegboard wall
    c.fillStyle = grad(c, 0, g.benchY, "#1f2650", "#35417c"); c.fillRect(0, 0, g.w, g.benchY + 4);
    const d = g.small ? 11 : 22;
    for (let y = d; y < g.benchY - 4; y += d) for (let x = d / 2; x < g.w; x += d) { disc(c, x, y, g.small ? 0.9 : 1.7, "rgba(8,10,34,.5)"); disc(c, x + 0.5, y + 0.9, g.small ? 0.5 : 0.9, "rgba(255,255,255,.08)"); }
    glow(c, g.w * 0.25, g.cardY + g.cardH, g.w * 0.36, "255,190,110", 0.3); glow(c, g.w * 0.77, g.cardY + g.cardH, g.w * 0.36, "255,190,110", 0.3);
    if (!g.small) tools(c, g);
    // rail the cards hang from
    c.fillStyle = "#141935"; c.fillRect(0, g.cardY - (g.small ? 1 : 2), g.w, g.small ? 3 : 6); c.fillStyle = "#c79b4a"; c.fillRect(0, g.cardY - (g.small ? 2 : 4), g.w, g.small ? 2.5 : 5);
    // wooden bench
    c.fillStyle = grad(c, g.benchY, g.h, "#d79a5e", "#b8763f"); c.fillRect(0, g.benchY, g.w, g.h - g.benchY);
    const plank = g.small ? 40 : 78;
    for (let y = g.benchY, i = 0; y < g.h; y += plank, i++) {
      c.fillStyle = i % 2 ? "rgba(255,230,180,.09)" : "rgba(80,35,10,.06)"; c.fillRect(0, y, g.w, plank);
      c.fillStyle = "rgba(70,30,10,.32)"; c.fillRect(0, y, g.w, 1.2);
      c.strokeStyle = "rgba(96,46,16,.16)"; c.lineWidth = 1;
      for (let j = 0; j < 5; j++) { const yy = y + plank * (0.15 + j * 0.18), a = rnd(i, j) * 5; c.beginPath(); c.moveTo(0, yy); c.bezierCurveTo(g.w * 0.3, yy + a, g.w * 0.6, yy - a, g.w, yy + a * 0.6); c.stroke(); }
    }
    c.fillStyle = "rgba(40,14,20,.4)"; c.fillRect(0, g.benchY, g.w, g.small ? 2 : 4); c.fillStyle = "rgba(255,235,200,.5)"; c.fillRect(0, g.benchY + (g.small ? 2 : 4), g.w, 1);
    for (const [T, kind] of [[g.left, "mat"], [g.right, "plan"]]) {
      c.fillStyle = "rgba(50,20,5,.35)"; rr(c, T.x + 2, T.y + (g.small ? 4 : 9), T.w, T.h, g.small ? 8 : 16); c.fill();
      c.fillStyle = grad(c, T.y, T.y + T.h, "#8c5630", "#5f3519"); rr(c, T.x, T.y, T.w, T.h, g.small ? 8 : 16); c.fill();
      c.strokeStyle = "rgba(255,225,180,.45)"; c.lineWidth = 1.2; rr(c, T.x + 0.8, T.y + 0.8, T.w - 1.6, T.h - 1.6, g.small ? 7 : 15); c.stroke();
      const q = { x: T.x + g.rim, y: T.y + g.top, w: T.w - 2 * g.rim, h: T.h - g.top - g.rim };
      c.save(); rr(c, q.x, q.y, q.w, q.h, g.small ? 5 : 9); c.clip();
      c.fillStyle = kind === "mat" ? grad(c, q.y, q.y + q.h, "#2d9c88", "#1d7567") : grad(c, q.y, q.y + q.h, "#3170d2", "#2350a4"); c.fillRect(q.x, q.y, q.w, q.h);
      const e = g.small ? 11 : 20;
      c.strokeStyle = kind === "mat" ? "rgba(225,255,240,.1)" : "rgba(210,232,255,.16)"; c.lineWidth = 1; c.beginPath();
      for (let x = q.x + e; x < q.x + q.w; x += e) { c.moveTo(x, q.y); c.lineTo(x, q.y + q.h); }
      for (let y = q.y + e; y < q.y + q.h; y += e) { c.moveTo(q.x, y); c.lineTo(q.x + q.w, y); }
      c.stroke();
      c.shadowColor = "rgba(0,0,0,.6)"; c.shadowBlur = g.small ? 6 : 14; c.shadowOffsetY = g.small ? 2 : 4; c.strokeStyle = "#5f3519"; c.lineWidth = 3; rr(c, q.x - 1.5, q.y - 1.5, q.w + 3, q.h + 3, g.small ? 5 : 9); c.stroke();
      c.restore();
    }
    // the shelf the scales stand on
    c.fillStyle = "rgba(50,20,5,.3)"; rr(c, g.tally.x, g.tally.y + 3, g.tally.w, g.tally.h, g.small ? 7 : 14); c.fill();
    c.fillStyle = grad(c, g.tally.y, g.tally.y + g.tally.h, "#fff3d8", "#f3d9a8"); rr(c, g.tally.x, g.tally.y, g.tally.w, g.tally.h, g.small ? 7 : 14); c.fill();
    room = { key, img };
  }
  ctx.drawImage(room.img, 0, 0, g.w, g.h);
}
function tools(c, g) { // hanging on the wall, half hidden by the cards
  const hang = (x, a, paint) => { c.save(); c.globalAlpha = 0.6; c.lineCap = "round"; c.translate(x, g.cardY + 66); c.rotate(a); paint(); c.restore(); };
  hang(g.w - 58, 0.16, () => { c.fillStyle = "#a8683a"; rr(c, -5, -26, 10, 84, 4); c.fill(); c.fillStyle = "#aab4c8"; rr(c, -24, -42, 48, 19, 4); c.fill(); });
  hang(g.right.x + 52, -0.14, () => { c.strokeStyle = "#9aa6bd"; c.lineWidth = 9; c.beginPath(); c.moveTo(0, -14); c.lineTo(0, 48); c.stroke(); c.lineWidth = 8; c.beginPath(); c.arc(0, -28, 13, Math.PI * 0.72, Math.PI * 2.28); c.stroke(); });
}

function drawBulbs(ctx, s, g, list) {
  const r = g.small ? Math.min(6.6, g.wire.h * 0.34) : 11.5, y = i => (g.small ? 1 : 5) + Math.sin(((i % 1) + 0) * Math.PI) * (g.small ? 2 : 5);
  ctx.strokeStyle = "#0c1030"; ctx.lineWidth = g.small ? 1.2 : 2; ctx.beginPath(); ctx.moveTo(0, 0);
  for (const b of list) ctx.quadraticCurveTo(b.x, y(0.5) + 2, b.x + b.w / 2, y(0));
  ctx.lineTo(g.w, 0); ctx.stroke();
  for (const b of list) {
    const on = isSolved(s, b.reaction), now = b.reaction === s.reaction, x = b.x + b.w / 2, cy = y(0) + r + (g.small ? 3 : 6);
    if (on) glow(ctx, x, cy, r * 3.4, "255,205,90", 0.65);
    ctx.fillStyle = "#8d6a2d"; rr(ctx, x - r * 0.45, cy - r - (g.small ? 3 : 5), r * 0.9, g.small ? 4 : 7, 1.5); ctx.fill();
    disc(ctx, x, cy, r, on ? "#ffd75e" : now ? "#6d79b4" : "#4a5590"); disc(ctx, x - r * 0.3, cy - r * 0.35, r * 0.3, on ? "rgba(255,255,255,.9)" : "rgba(255,255,255,.3)");
    if (now) { ctx.strokeStyle = "#fff"; ctx.lineWidth = g.small ? 1.6 : 2.4; ctx.beginPath(); ctx.arc(x, cy, r + (g.small ? 1.2 : 2.5), 0, TAU); ctx.stroke(); }
    write(ctx, String(b.n), x, cy + 0.5, { size: r * 1.14, weight: 800, color: on ? "#5a3a05" : "#fff" });
  }
}

const caption = s => {
  const i = REACTIONS.findIndex(r => r.id === s.reaction);
  return s.mission === "water" ? "Nhiệm vụ 1: lắp H₂O, không để thừa nguyên tử oxygen" : s.mission === "biogas" ? (s.missionStep ? "Nhiệm vụ 2, bước cuối: viết bộ hệ số nhỏ nhất" : "Nhiệm vụ 2, bước 1: đốt hết 2 CH₄, không thừa, không thiếu")
    : s.mission === "master" ? "Nhiệm vụ 3: bảng đếm đã che, em tự đếm nguyên tử" : `Phản ứng ${i + 1}/${REACTIONS.length}: ${REACTIONS[i].title}`;
};
const amounts = (s, a, b, mould) => { const c = coefficients(s); return species(reactionOf(s)).slice(a, b).map((f, i) => `${c[a + i]} ${mould ? "khuôn " : ""}${pretty(f)}`).join(" và "); };
function headline(s) {
  const r = reactionOf(s), nL = r.left.length;
  if (s._msg) return s._msg;
  if (s._run) return { tone: "info", text: s._run.t < BREAK ? "Phân tử vỡ ra thành từng nguyên tử…" : "…rồi vẫn những nguyên tử đó lắp thành chất mới. Không thêm, không bớt." };
  if (s.ran) {
    const e = explain(r, coefficients(s, r));
    const odd = s.mission === "biogas" && !s.missionStep && status(r, coefficients(s, r)) === "balanced" ? " Nhưng nhiệm vụ cần đốt 2 CH₄." : "";
    return { tone: e.tone, text: `${s._won || (s._step ? "Bước 1 xong! " : s._verdict || "")}${e.text}${odd}` };
  }
  return { tone: "ask", text: `Tháo ${amounts(s, 0, nL)} rồi lắp vào ${amounts(s, nL, 4, true)}: nguyên tử có vừa khít không? Đoán đi!` };
}
const TONE = { good: "#a9f5c4", warn: "#ffdc8a", info: "#cfe3ff", ask: "#ffffff" };
function drawHead(ctx, s, g, list) {
  const { x, y, w, h } = g.head, m = headline(s), tone = TONE[m.tone];
  ctx.fillStyle = "rgba(10,13,40,.62)"; rr(ctx, x, y, w, h, g.small ? 7 : 13); ctx.fill();
  ctx.fillStyle = tone; rr(ctx, x, y + 4, g.small ? 3 : 5, h - 8, 2); ctx.fill();
  const tx = x + (g.small ? 8 : 18), tw = list[0].x - tx - (g.small ? 5 : 16), cs = g.small ? 9 : 13;
  const short = h < 38; // no room for the small line above the message
  if (!short) write(ctx, caption(s), tx, y + (g.small ? 7.5 : 13), { size: cs, weight: 600, color: "#b9c4f0", align: "left", maxW: tw });
  block(ctx, m.text, tx, y + (short ? h / 2 : g.small ? (h + 12) / 2 : 45), tw, { size: g.small ? 12 : 17, min: 8, maxLines: 2, color: tone, weight: 650, lead: g.small ? 1.12 : 1.18 });
  for (const b of list) {
    const got = hasMedal(s, b.mission), on = s.mission === b.mission, { cx, cy, r } = b;
    ctx.save(); ctx.translate(cx, cy); if (on) ctx.rotate(s._clock * 0.35);
    ctx.fillStyle = got ? "#f2b63c" : on ? "#8ea2ff" : "#56619c"; // a cog wheel
    ctx.beginPath(); for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU, q = i % 4 < 2 ? r : r * 0.82; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); } ctx.closePath(); ctx.fill();
    ctx.restore(); disc(ctx, cx, cy, r * 0.64, got ? "#fff3cf" : "#1b2250");
    write(ctx, got ? "✓" : String(b.n), cx, cy + 0.5, { size: r * 0.95, weight: 800, color: got ? "#8a5a05" : "#fff" });
  }
  write(ctx, "Nhiệm vụ", (list[0].cx + list[2].cx) / 2, y + h - (g.small ? 6 : 9), { size: g.small ? 8.5 : 11.5, weight: 600, color: "#b9c4f0" });
}

function drawCards(ctx, s, g, cards) {
  const r = reactionOf(s), c = coefficients(s, r), nL = r.left.length, sm = g.small;
  cards.forEach((q, i) => {
    if (i && i !== nL) write(ctx, "+", (cards[i - 1].x + cards[i - 1].w + q.x) / 2, g.cardY + g.cardH * 0.52, { size: sm ? 15 : 30, weight: 700, color: CREAM });
    const lift = (s._lift?.[i] ?? 0) * (sm ? 2 : 4), shake = s._lock?.sp === i ? Math.sin(s._lock.t * 45) * 4 * s._lock.t : 0;
    ctx.save(); ctx.translate(shake, -lift);
    ctx.fillStyle = "rgba(6,8,30,.38)"; rr(ctx, q.x + 2, q.y + (sm ? 3 : 6) + lift * 1.6, q.w, q.h, sm ? 7 : 13); ctx.fill();
    ctx.fillStyle = grad(ctx, q.y, q.y + q.h, "#fffaf0", "#f7e7c6"); rr(ctx, q.x, q.y, q.w, q.h, sm ? 7 : 13); ctx.fill();
    ctx.fillStyle = q.side === "left" ? grad(ctx, q.pic.y, q.pic.y + q.pic.h, "#3aa794", "#23806f") : grad(ctx, q.pic.y, q.pic.y + q.pic.h, "#3c7be0", "#2858b0"); rr(ctx, q.pic.x, q.pic.y, q.pic.w, q.pic.h, sm ? 5 : 9); ctx.fill();
    ctx.fillStyle = "#c79b4a"; rr(ctx, q.cx - (sm ? 7 : 13), q.y - (sm ? 3 : 7), sm ? 14 : 26, sm ? 6 : 13, 3); ctx.fill(); // clip on the rail
    const b = boxOf(q.f), u = Math.min(sm ? 13 : 19, (q.pic.w - 8) / b.w, (q.pic.h - (sm ? 3 : 7)) / b.h);
    molecule(ctx, q.f, q.pic.x + q.pic.w / 2 - b.cx * u, q.pic.y + q.pic.h / 2 - b.cy * u, u, i >= nL);
    // coefficient (1 is not written in an equation, so it is only hinted at) and formula
    const size = sm ? 14.5 : 25, f = pretty(q.f), cw = width(ctx, `${c[i]}`, size * 1.1, 800), fw = width(ctx, f, size, 700), gap = size * 0.22, k = Math.min(1, (q.w - 6) / (cw + gap + fw));
    const x0 = q.cx - ((cw + gap + fw) * k) / 2, ty = q.text.y + q.text.h * (sm ? 0.56 : 0.5);
    write(ctx, `${c[i]}`, x0, ty, { size: size * 1.1 * k, weight: 800, align: "left", color: c[i] === 1 ? "#c3b393" : q.side === "left" ? TEAL : BLUE });
    write(ctx, f, x0 + (cw + gap) * k, ty, { size: size * k, weight: 700, align: "left", color: INK });
    for (const [z, sign, off] of [[q.minus, -1, c[i] <= 1], [q.plus, 1, c[i] >= MAX]]) {
      ctx.fillStyle = off ? "#efe2c6" : "#fff"; rr(ctx, z.x, z.y, z.w, z.h, sm ? 6 : 10); ctx.fill(); ctx.strokeStyle = off ? "#dccba6" : "#b9905a"; ctx.lineWidth = sm ? 1 : 1.5; ctx.stroke();
      const mx = z.x + z.w / 2, my = z.y + z.h / 2, a = sm ? 4.5 : 7, col = off ? "#c9b893" : "#7a3d12";
      line(ctx, col, sm ? 2 : 3, mx - a, my, mx + a, my); if (sign > 0) line(ctx, col, sm ? 2 : 3, mx, my - a, mx, my + a);
    }
    ctx.restore();
  });
  // the arrow of the equation, above the machine
  const x = g.machine.cx, y = g.cardY + g.cardH * 0.52, a = (sm ? 13 : 40), t = sm ? 2.4 : 4.5;
  if (r.both) for (const [d, dy] of [[1, -4], [-1, 4]]) { const k = sm ? 0.7 : 1.1; line(ctx, CREAM, t * 0.75, x - a, y + dy * k, x + a, y + dy * k); line(ctx, CREAM, t * 0.75, x + d * a, y + dy * k, x + d * (a - 7 * k), y + dy * k * 2.6); }
  else { line(ctx, CREAM, t, x - a, y, x + a, y); line(ctx, CREAM, t, x + a - (sm ? 5 : 10), y - (sm ? 5 : 9), x + a, y, x + a - (sm ? 5 : 10), y + (sm ? 5 : 9)); }
  if (r.heat) write(ctx, r.both && !sm ? "t°, p, xúc tác" : "t°", x, y - (sm ? 12 : 24), { size: sm ? 10 : r.both ? 13 : 17, weight: 700, color: "#ffc98a" });
}

function drawMachine(ctx, s, g, b, look) {
  const M = g.machine, sm = g.small, w = M.w - (sm ? 6 : 22), x = M.cx - w / 2, y = M.y + (sm ? 0 : 4), h = M.h - (sm ? 2 : 8), t = s._clock, busy = !!s._run;
  const o = s.ran ? outcome(reactionOf(s), coefficients(s)) : null, jig = busy ? Math.sin(t * 60) * (sm ? 0.6 : 1.4) : 0;
  ctx.save(); ctx.translate(jig, 0);
  // pipes to both trays
  const dome = { x: M.cx, y: y + h * 0.2, r: Math.min(w * 0.46, h * 0.19) };
  ctx.fillStyle = "#8a94ad"; ctx.fillRect(M.x - (sm ? 3 : 8), dome.y - (sm ? 4 : 9), M.w + (sm ? 6 : 16), sm ? 8 : 18); ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.fillRect(M.x - (sm ? 3 : 8), dome.y - (sm ? 3 : 6), M.w + (sm ? 6 : 16), sm ? 2 : 4);
  // body
  ctx.fillStyle = "rgba(50,20,5,.35)"; rr(ctx, x + 2, y + h * 0.34 + 6, w, h * 0.66, sm ? 8 : 18); ctx.fill();
  ctx.fillStyle = grad(ctx, y + h * 0.3, y + h, "#f7c65a", "#d98c2b"); rr(ctx, x, y + h * 0.34, w, h * 0.65, sm ? 8 : 18); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.35)"; rr(ctx, x + w * 0.07, y + h * 0.37, w * 0.07, h * 0.56, 4); ctx.fill();
  // glass dome
  ctx.fillStyle = "#b9762a"; rr(ctx, dome.x - dome.r * 0.92, dome.y + dome.r * 0.66, dome.r * 1.84, h * 0.36 - dome.r * 0.66 - h * 0.18, 3); ctx.fill();
  if (busy) glow(ctx, dome.x, dome.y, dome.r * 2.1, "255,220,120", 0.7);
  disc(ctx, dome.x, dome.y, dome.r, busy ? "#fff1b8" : "#bfe3ee"); ctx.fillStyle = "rgba(30,60,110,.25)"; ctx.beginPath(); ctx.arc(dome.x, dome.y, dome.r, 0.1, Math.PI - 0.1); ctx.fill();
  if (busy) for (let i = 0; i < 6; i++) disc(ctx, dome.x + Math.cos(t * 9 + i * 1.05) * dome.r * 0.62, dome.y + Math.sin(t * 9 + i * 1.05) * dome.r * 0.62, dome.r * 0.1, "#ff9a3c");
  ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = sm ? 1.6 : 3; ctx.beginPath(); ctx.arc(dome.x, dome.y, dome.r, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(dome.x, dome.y, dome.r * 0.74, Math.PI * 1.08, Math.PI * 1.42); ctx.stroke();
  // face: a little screen that watches the learner's hand and minds the result
  const fw = w * 0.8, fh = h * 0.18, fy = y + h * 0.42, mood = busy ? "busy" : o ? (o.fits ? "happy" : "sad") : "idle";
  ctx.fillStyle = "#1a2148"; rr(ctx, M.cx - fw / 2, fy, fw, fh, sm ? 5 : 11); ctx.fill();
  const e = Math.min(fh * 0.2, fw * 0.12), ex = fw * 0.23, ey = fy + fh * 0.42, dx = look ? clamp((look.x - M.cx) / 200, -1, 1) * e * 0.7 : 0, dy = look ? clamp((look.y - ey) / 200, -1, 1) * e * 0.6 : 0;
  ctx.strokeStyle = ctx.fillStyle = mood === "sad" ? "#ffc46b" : mood === "happy" ? "#8dffb5" : "#8fe3ff"; ctx.lineWidth = Math.max(1.4, e * 0.42); ctx.lineCap = "round";
  for (const k of [-1, 1]) {
    ctx.beginPath();
    if (mood === "happy") { ctx.arc(M.cx + k * ex, ey + e * 0.5, e, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else if (mood === "busy") { ctx.arc(M.cx + k * ex, ey, e * 0.9, t * 12, t * 12 + 4.4); ctx.stroke(); }
    else { ctx.ellipse(M.cx + k * ex + dx, ey + dy, e * 0.8, t % 4.2 < 0.13 ? e * 0.12 : e, 0, 0, TAU); ctx.fill(); if (mood === "sad") { ctx.beginPath(); ctx.moveTo(M.cx + k * (ex - e), ey - e * 2); ctx.lineTo(M.cx + k * (ex + e), ey - e * 1.3); ctx.stroke(); } }
  }
  ctx.beginPath(); const my = fy + fh * 0.76;
  if (mood === "sad") ctx.arc(M.cx, my + e, e * 1.1, Math.PI * 1.2, Math.PI * 1.8); else if (mood === "busy") ctx.arc(M.cx, my, e * 0.5, 0, TAU); else ctx.arc(M.cx, my - e * 0.9, e * (mood === "happy" ? 1.5 : 1.1), Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  // the big button
  const pulse = busy || s.ran ? 0 : 0.5 + 0.5 * Math.sin(t * 3.4), down = busy ? b.r * 0.12 : 0;
  disc(ctx, b.cx, b.cy + b.r * 0.12, b.r * 1.08, "#7a4310"); if (pulse) { ctx.strokeStyle = `rgba(255,255,255,${0.75 * (1 - pulse)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.cx, b.cy, b.r * (1.05 + pulse * 0.22), 0, TAU); ctx.stroke(); }
  disc(ctx, b.cx, b.cy + down, b.r * 0.95, busy ? "#a92a2a" : grad(ctx, b.cy - b.r, b.cy + b.r, "#ff6f61", "#cf2f35")); oval(ctx, b.cx, b.cy - b.r * 0.42 + down, b.r * 0.55, b.r * 0.24, "rgba(255,255,255,.35)");
  if (sm) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(b.cx - b.r * 0.28, b.cy - b.r * 0.4 + down); ctx.lineTo(b.cx + b.r * 0.46, b.cy + down); ctx.lineTo(b.cx - b.r * 0.28, b.cy + b.r * 0.4 + down); ctx.fill(); }
  else { write(ctx, "Phản", b.cx, b.cy - 6 + down, { size: 15, weight: 800, color: "#fff" }); write(ctx, "ứng!", b.cx, b.cy + 11 + down, { size: 15, weight: 800, color: "#fff" }); }
  ctx.restore();
  return dome;
}

function drawTrayHeads(ctx, s, g) {
  const o = s.ran ? assemble(reactionOf(s), coefficients(s)) : null, sm = g.small;
  for (const [T, title, counts, word, color] of [[g.left, sm ? "Trước" : "Trước phản ứng", o?.extra, "thừa", "#ffd166"], [g.right, sm ? "Sau" : "Sau phản ứng", o?.missing, "thiếu", "#ff9c8f"]]) {
    const note = counts && list(counts), y = T.y + g.top / 2 + (sm ? 0.5 : 1), size = sm ? 9.5 : 14.5;
    write(ctx, title, T.x + g.rim + 4, y, { size, weight: 700, color: CREAM, align: "left" });
    if (note) write(ctx, `${word} ${note}`, T.x + T.w - g.rim - 4, y, { size, weight: 800, color, align: "right", maxW: T.w - 2 * g.rim - 14 - width(ctx, title, size) });
    else if (!sm && !s.ran && !s._run) write(ctx, T === g.left ? "phân tử nguyên vẹn" : "khuôn còn trống", T.x + T.w - g.rim - 4, y, { size: 12.5, weight: 500, color: "rgba(255,246,226,.75)", align: "right" });
  }
}

function drawScales(ctx, s, g) {
  const r = reactionOf(s), els = elements(r), { left, right } = atomCounts(r, coefficients(s, r)), hide = covered(s), sm = g.small, T = g.tally, cw = T.w / els.length;
  els.forEach((el, i) => {
    const cx = T.x + cw * (i + 0.5), L = left[el], R = right[el], same = L === R, tilt = s._tilt[el] ?? 0;
    if (i) { ctx.fillStyle = "rgba(130,80,30,.22)"; ctx.fillRect(T.x + cw * i, T.y + T.h * 0.14, 1.2, T.h * 0.72); }
    const br = Math.min(sm ? 10 : 18, T.h * 0.23), by = T.y + (sm ? T.h * 0.33 : 34), arm = Math.min(cw * 0.5 - (sm ? 17 : 38), sm ? 40 : 88), pw = sm ? 27 : 60, ph = sm ? 17 : 35, a = tilt * (sm ? 0.19 : 0.24);
    line(ctx, "#a06a2c", sm ? 3 : 6, cx, by, cx, T.y + T.h * 0.68);
    ctx.save(); ctx.translate(cx, by); ctx.rotate(a); line(ctx, same && !hide ? "#3d9b5f" : "#b0793a", sm ? 2.5 : 5, -arm, 0, arm, 0); ctx.restore();
    for (const [d, n, color] of [[-1, L, TEAL], [1, R, BLUE]]) {
      const px = cx + d * arm * Math.cos(a), py = by + d * arm * Math.sin(a);
      ctx.fillStyle = "rgba(80,40,10,.25)"; rr(ctx, px - pw / 2 + 1, py - ph / 2 + 2, pw, ph, sm ? 5 : 9); ctx.fill();
      ctx.fillStyle = color; rr(ctx, px - pw / 2, py - ph / 2, pw, ph, sm ? 5 : 9); ctx.fill();
      write(ctx, hide ? "?" : String(n), px, py + 0.5, { size: sm ? 13.5 : 24, weight: 800, color: "#fff" });
    }
    ball(ctx, el, cx, by, br);
    const word = hide ? "em tự đếm" : same ? (sm ? "bằng nhau" : "hai bên bằng nhau") : s.ran ? (L > R ? `thừa ${L - R} ${el}` : `thiếu ${R - L} ${el}`) : "chưa bằng nhau";
    write(ctx, word, cx, T.y + T.h - (sm ? 7 : 15), { size: sm ? 9.5 : 14, weight: 700, color: hide ? "#7a5a2c" : same ? "#1b7440" : s.ran ? "#b32a1c" : "#8a4a12", maxW: cw - 6 });
  });
}

function drawPills(ctx, s, g, list) {
  const sm = g.small;
  if (!sm && !s.ran && !s._run) write(ctx, "Em đoán xem:", list[0].x - 14, g.act.y + g.act.h / 2, { size: 16, weight: 700, color: "#4d2608", align: "right" });
  for (const b of list) {
    const main = b.next, hot = b.guess && s.guess === b.guess;
    ctx.fillStyle = "rgba(60,25,5,.35)"; rr(ctx, b.x, b.y + (sm ? 2 : 3), b.w, b.h, b.h / 2); ctx.fill();
    ctx.fillStyle = main ? grad(ctx, b.y, b.y + b.h, "#38a86b", "#1f8350") : hot ? "#ffe39a" : "#fffaf0"; rr(ctx, b.x, b.y, b.w, b.h, b.h / 2); ctx.fill();
    if (hot) { ctx.strokeStyle = "#c98a17"; ctx.lineWidth = 2; ctx.stroke(); }
    const icon = b.guess ? (sm ? 15 : 24) : 0, size = sm ? 12 : 16, tw = Math.min(width(ctx, b.text, size), b.w - icon - 14), x = b.x + (b.w - tw - icon) / 2, y = b.y + b.h / 2, q = sm ? 4.6 : 7.5;
    write(ctx, b.text, x + icon + tw / 2, y + 0.5, { size, color: main ? "#fff" : INK, maxW: b.w - icon - 12 });
    if (b.guess) { // a ball in its place, a ball too many, an empty place
      const ix = x + q * 0.6;
      ctx.lineWidth = sm ? 1.3 : 2; ctx.strokeStyle = BLUE;
      if (b.guess !== "extra") { ctx.setLineDash(b.guess === "short" ? [2.6, 2] : []); ctx.beginPath(); ctx.arc(ix, y, q, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
      if (b.guess === "fit") disc(ctx, ix, y, q * 0.66, "#1f9d6b"); if (b.guess === "extra") { disc(ctx, ix - q * 0.45, y + q * 0.2, q * 0.66, "#1f9d6b"); disc(ctx, ix + q * 0.6, y - q * 0.3, q * 0.66, "#e39a13"); }
    }
  }
}

// ---------- atoms on the move ----------
/** Bring the drawn molecules in line with the coefficients: new ones start at their card, old ones fly back to it. */
function reconcile(s, g, cards) {
  const r = reactionOf(s), c = coefficients(s, r), fresh = !s._units;
  s._units ??= c.map(() => []);
  s._ghosts ??= [];
  c.forEach((n, sp) => {
    const units = s._units[sp], q = cards[sp], home = { x: q.pic.x + q.pic.w / 2, y: q.pic.y + q.pic.h / 2 };
    while (units.length < n) units.push(fresh && !s._fly ? {} : { ...home, wait: fresh ? units.length * 0.05 : 0 });
    while (units.length > n) { const u = units.pop(); s._ghosts.push({ sp, x: u.x, y: u.y, tx: home.x, ty: home.y, t: 0 }); }
  });
  s._fly = false;
}

function animate(s, g, L, cards) {
  const dt = clamp(s._clock - (s._drawn ?? s._clock), 0, 0.1), ease = k => 1 - Math.exp(-k * dt);
  s._drawn = s._clock;
  const moved = s._size && s._size !== `${g.w}x${g.h}`;
  s._size = `${g.w}x${g.h}`;
  s._u = s._u == null || moved ? L.u : s._u + (L.u - s._u) * ease(12);
  s._units.forEach((units, sp) => units.forEach((q, j) => {
    const to = L.pos[sp][j], d = s._drag;
    if (d?.kind === "unit" && d.moved && d.sp === sp && d.unit === j) { q.x = d.x + d.ox; q.y = d.y + d.oy; return; }
    if (q.x == null || moved) Object.assign(q, to);
    else if (q.wait > 0) q.wait -= dt;
    else { q.x += (to.x - q.x) * ease(11); q.y += (to.y - q.y) * ease(11); }
    if (q.back > 0) { q.back = Math.max(0, q.back - dt / 0.5); if (!q.back) q.from = null; }
  }));
  for (const f of s._ghosts) f.t += dt / 0.32;
  s._ghosts = s._ghosts.filter(f => f.t < 1);
  s._lift ??= {};
  cards.forEach((q, i) => (s._lift[i] = (s._lift[i] ?? 0) + ((s._hover === `card-${i}` ? 1 : 0) - (s._lift[i] ?? 0)) * ease(14)));
  const { left, right } = atomCounts(reactionOf(s), coefficients(s));
  for (const el of elements(reactionOf(s))) {
    const want = covered(s) || left[el] === right[el] ? 0 : (right[el] - left[el] > 0 ? 1 : -1) * (0.45 + 0.55 * Math.min(1, Math.abs(right[el] - left[el]) / 6));
    s._tilt[el] = s._tilt[el] == null ? want : s._tilt[el] + (want - s._tilt[el]) * ease(8);
  }
}

/** Left-over atoms at rest, for drawing and for picking up. */
const restAtoms = (s, g) => {
  const plan = planOf(s);
  return plan.atoms.flatMap((a, k) => (a.slot < 0 ? [{ k, el: a.el, ...restPlace(a.rest, plan.rest, g, s._u) }] : [])).map(a => ({ ...a, r: RADIUS[a.el] * s._u * a.k }));
};

function drawAtoms(ctx, s, g, dome) {
  const r = reactionOf(s), all = species(r), nL = r.left.length, u = s._u, d = s._drag;
  const dragged = (sp, j) => d?.kind === "unit" && d.moved && d.sp === sp && d.unit === j;
  const moving = s._run || s.ran, plan = moving ? planOf(s) : null, t = s._run ? s._run.t : Infinity;
  const shake = sp => (s._shake?.sp === sp ? Math.sin(s._shake.t * 50) * 9 * s._shake.t : 0);
  const pulse = 0.5 + 0.5 * Math.sin(s._clock * 5);
  // moulds first
  if (plan) {
    const groups = s.ran && status(r, coefficients(s, r)) === "multiple" ? gcdAll(coefficients(s, r)) : 0;
    if (groups) for (let sp = nL; sp < all.length; sp++) s._units[sp].forEach((q, j) => {
      const b = boxOf(all[sp]), i = Math.floor(j / (s._units[sp].length / groups));
      ctx.fillStyle = GROUP[i]; ctx.globalAlpha = 0.85 * clamp(s._since * 2.5, 0, 1); rr(ctx, q.x + (b.cx - b.w / 2) * u, q.y + (b.cy - b.h / 2) * u, b.w * u, b.h * u, u * 0.8); ctx.fill(); ctx.globalAlpha = 1;
    });
    for (const q of plan.slots) {
      const unit = s._units[q.sp][q.unit], [el, dx, dy] = SHAPES[all[q.sp]][q.i];
      const empty = q.atom < 0;
      if (!s.ran || empty) hole(ctx, el, unit.x + dx * u + shake(q.sp), unit.y + dy * u, RADIUS[el] * u, s.ran && empty, pulse);
    }
  } else for (let sp = nL; sp < all.length; sp++) s._units[sp].forEach((q, j) => { if (!dragged(sp, j)) molecule(ctx, all[sp], q.x, q.y, u, true); });

  if (!plan) {
    for (let sp = 0; sp < nL; sp++) s._units[sp].forEach((q, j) => {
      if (dragged(sp, j)) return;
      const b = q.from ? easeIO(q.back) : 0;
      if (!b) shadowOf(ctx, all[sp], q.x, q.y, u);
      SHAPES[all[sp]].forEach(([el, dx, dy], i) => {
        const x = q.x + dx * u, y = q.y + dy * u;
        ball(ctx, el, b ? lerp(x, q.from[i].x, b) : x, b ? lerp(y, q.from[i].y, b) : y, RADIUS[el] * u);
      });
    });
    return;
  }
  // the journey: molecule → loose atoms → through the dome → its place in a mould, or the left-over pile
  const q0 = clamp(t / BREAK, 0, 1), loose = 0.5 * easeOut(q0), n = plan.atoms.length, flying = [], landed = [];
  plan.atoms.forEach((a, k) => {
    const unit = s._units[a.sp][a.unit], shape = SHAPES[all[a.sp]], [el, dx, dy] = shape[a.i], b = boxOf(all[a.sp]), more = shape.length > 1 ? 1 + loose : 1;
    const rock = q0 < 1 ? Math.sin(t * 46 + k * 2) * q0 * (g.small ? 1.1 : 2.2) : Math.sin(s._clock * 5 + k) * (g.small ? 0.7 : 1.6);
    const from = { x: unit.x + (b.cx + (dx - b.cx) * more) * u + rock, y: unit.y + (b.cy + (dy - b.cy) * more) * u + rock * 0.6 };
    const order = a.slot >= 0 ? a.slot : plan.slots.length + a.rest;
    const p = easeIO(clamp((t - BREAK - (plan.spread * order) / (n + plan.slots.length - 1 || 1)) / FLY, 0, 1));
    let to, x, y, rr0 = RADIUS[el] * u;
    if (a.slot >= 0) {
      const q = plan.slots[a.slot], home = s._units[q.sp][q.unit], [, sx, sy] = SHAPES[all[q.sp]][q.i];
      to = { x: home.x + sx * u + shake(q.sp), y: home.y + sy * u };
      const mx = 2 * dome.x - (from.x + to.x) / 2, my = 2 * dome.y - (from.y + to.y) / 2;
      x = (1 - p) ** 2 * from.x + 2 * p * (1 - p) * mx + p * p * to.x; y = (1 - p) ** 2 * from.y + 2 * p * (1 - p) * my + p * p * to.y;
    } else {
      to = restPlace(a.rest, plan.rest, g, u);
      if (s.ran) to.y += Math.sin(s._clock * 2.4 + a.rest) * (g.small ? 0.8 : 2);
      x = lerp(from.x, to.x, p); y = lerp(from.y, to.y, p); rr0 *= lerp(1, to.k, p);
      if (d?.kind === "atom" && d.k === k && d.moved) { x = d.x; y = d.y; }
    }
    (unit.at ??= [])[a.i] = { x, y };
    (a.slot >= 0 && p === 1 ? landed : flying).push({ el, x, y, r: rr0, key: a.slot, extra: a.slot < 0 && s.ran, top: d?.kind === "atom" && d.k === k });
  });
  landed.sort((a, b) => a.key - b.key).forEach(a => ball(ctx, a.el, a.x, a.y, a.r));
  flying.sort((a, b) => a.top - b.top).forEach(a => {
    if (a.extra) { ctx.strokeStyle = `rgba(255,209,102,${0.45 + 0.5 * pulse})`; ctx.lineWidth = g.small ? 2 : 3.5; ctx.beginPath(); ctx.arc(a.x, a.y, a.r + (g.small ? 1.5 : 4), 0, TAU); ctx.stroke(); }
    ball(ctx, a.el, a.x, a.y, a.r);
  });
  if (s.ran && plan.rest && !g.small && plan.rest <= 6 && !s._msg) write(ctx, plan.rest === 1 ? "Không có chỗ cho nguyên tử này" : "Không có chỗ cho các nguyên tử này", g.left.in.x + g.left.in.w / 2, g.left.in.y + g.left.in.h - 16, { size: 14, color: "#eafff6", weight: 600, maxW: g.left.in.w });
}

function drawDrag(ctx, s, g) {
  const r = reactionOf(s), all = species(r), nL = r.left.length, u = s._u, d = s._drag;
  for (const f of s._ghosts) { const e = easeIO(f.t); ctx.globalAlpha = 1 - e * 0.8; molecule(ctx, all[f.sp], lerp(f.x, f.tx, e), lerp(f.y, f.ty, e), u * (1 - e * 0.5), f.sp >= nL); ctx.globalAlpha = 1; }
  if (!d?.moved || d.kind === "atom") return;
  const T = d.sp < nL ? g.left : g.right, over = inside(T, d, 4), adding = d.kind === "card";
  const x = d.x + d.ox, y = d.y + d.oy, f = all[d.sp];
  if (adding || !over) {
    ctx.strokeStyle = adding ? (over ? "#fff" : "rgba(255,255,255,.75)") : "#ffb3a6"; ctx.lineWidth = g.small ? 2 : 4; ctx.setLineDash(over ? [] : [9, 7]); ctx.lineDashOffset = -s._clock * 26;
    rr(ctx, T.x + 3, T.y + 3, T.w - 6, T.h - 6, g.small ? 7 : 14); ctx.stroke(); ctx.setLineDash([]);
  }
  shadowOf(ctx, f, x + 4, y + 8, u, 1);
  molecule(ctx, f, x, y, u * 1.08, d.sp >= nL);
  const b = boxOf(f), tip = adding ? (over ? "Thả ra: +1" : "Vào khay " + (d.sp < nL ? "Trước" : "Sau")) : over ? "" : "Thả ra: −1";
  if (tip) { const size = g.small ? 10.5 : 14, w = width(ctx, tip, size) + 14, ty = y + (b.cy - b.h / 2) * u - (g.small ? 10 : 16), tx = clamp(x + b.cx * u, w / 2 + 2, g.w - w / 2 - 2); ctx.fillStyle = "rgba(16,20,50,.88)"; rr(ctx, tx - w / 2, ty - size * 0.85, w, size * 1.7, size); ctx.fill(); write(ctx, tip, tx, ty, { size, color: "#fff" }); }
}

/** Until the first touch, a hand shows the main gesture: a mould carried from its card to the tray. */
function drawTeach(ctx, s, g, cards) {
  if (s._touched || s.ran || s._run || s._msg || signature(s) !== "h2-o2|1,1,1") return;
  const r = reactionOf(s), sp = r.left.length, q = cards[sp], T = g.right.in, u = s._u * 0.6, f = q.f, b = boxOf(f);
  const t = (s._clock + 1.1) % 3.6, go = easeIO(clamp((t - 0.5) / 1.3, 0, 1)), a = clamp(t / 0.3, 0, 1) * clamp((2.9 - t) / 0.5, 0, 1);
  if (a <= 0) return;
  const x0 = q.pic.x + q.pic.w * 0.82, y0 = q.pic.y + q.pic.h / 2, x1 = T.x + T.w * 0.85, y1 = T.y + T.h * 0.82, x = lerp(x0, x1, go), y = lerp(y0, y1, go);
  ctx.save(); ctx.globalAlpha = a * 0.85;
  ctx.setLineDash([5, 6]); line(ctx, "rgba(255,255,255,.8)", g.small ? 1.4 : 2.2, x0, y0, x, y); ctx.setLineDash([]);
  molecule(ctx, f, x - b.cx * u, y - b.cy * u, u, true);
  ctx.globalAlpha = a; ctx.translate(x + u * 0.5, y + u * 0.5); ctx.scale(g.small ? 0.62 : 1, g.small ? 0.62 : 1); ctx.rotate(-0.25);
  ctx.fillStyle = "#fff"; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineJoin = "round"; // pointing finger, thumb and palm
  ctx.beginPath(); ctx.moveTo(-4, 14); ctx.lineTo(-4, 0); ctx.arc(0, 0, 4, Math.PI, 0); ctx.lineTo(4, 11); ctx.quadraticCurveTo(17, 11, 18, 19); ctx.quadraticCurveTo(18, 31, 10, 36); ctx.lineTo(-2, 36); ctx.quadraticCurveTo(-7, 30, -12, 22); ctx.quadraticCurveTo(-13, 16, -8, 17); ctx.closePath(); ctx.fill(); ctx.stroke();
  line(ctx, INK, 1.4, 8.5, 14, 8.5, 20); line(ctx, INK, 1.4, 13, 15, 13, 20);
  ctx.restore();
}

function drawParty(ctx, s, g) {
  const t = s._party?.t;
  if (t == null || t > 2.6) return;
  const T = g.right, colors = ["#ffd75e", "#ff8fa3", "#8dffb5", "#a9c8ff", "#fff"];
  for (let i = 0; i < (g.small ? 26 : 54); i++) {
    const a = -Math.PI / 2 + (rnd(i, 1) - 0.5) * 2.6, v = (0.5 + rnd(i, 2) * 0.8) * g.h * 0.55, x = T.x + T.w / 2 + Math.cos(a) * v * t, y = T.y + T.h * 0.5 + Math.sin(a) * v * t + g.h * 0.42 * t * t;
    ctx.globalAlpha = clamp(2.4 - t, 0, 1); ctx.fillStyle = colors[i % 5]; const q = g.small ? 3 : 6;
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 6 + i); ctx.fillRect(-q, -q / 2, q * 2, q); ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/** What lies under the pointer, from the top down. */
function pick(s, g, p) {
  const b = buttons(s, g).find(q => (q.kind === "run" ? Math.hypot(p.x - q.cx, p.y - q.cy) <= q.r + 4 : inside(q, p, q.kind === "pill" ? 3 : 1)));
  if (b) return { kind: "button", b };
  const cards = cardsOf(s, g), card = cards.find(q => inside(q, p));
  if (card) return { kind: "card", card };
  if (s._run) return null;
  const r = reactionOf(s), all = species(r), nL = r.left.length;
  if (s.ran) {
    const near = restAtoms(s, g).map(a => ({ a, d: Math.hypot(p.x - a.x, p.y - a.y) })).filter(q => q.d < q.a.r + (g.small ? 9 : 5)).sort((a, b) => a.d - b.d)[0];
    if (near) return { kind: "atom", atom: near.a };
  }
  let best = null;
  s._units?.forEach((units, sp) => units.forEach((q, unit) => {
    if ((s.ran && sp < nL) || q.x == null) return;
    const b = boxOf(all[sp]), dx = Math.abs(p.x - q.x - b.cx * s._u) - (b.w0 / 2) * s._u, dy = Math.abs(p.y - q.y - b.cy * s._u) - (b.h0 / 2) * s._u, d = Math.max(dx, dy);
    if (d < (g.small ? 6 : 4) && (!best || d < best.d)) best = { kind: "unit", sp, unit, d, q };
  }));
  return best;
}

// ---------- the panel ----------
const equation = (r, c) => {
  const part = (a, b) => species(r).slice(a, b).map((f, i) => `${!c || c[a + i] === 1 ? "" : c[a + i]}${pretty(f)}`).join(" + ");
  return `${part(0, r.left.length)} ${r.both ? "⇌" : "→"} ${part(r.left.length, 4)}`;
};
function coefficientRows(box, api) {
  const rows = KEYS.map((key, sp) => {
    const row = document.createElement("div"), name = document.createElement("span"), out = document.createElement("output");
    row.className = "row stepper"; row.style.cssText = "display:flex;flex-direction:row;align-items:center;gap:8px";
    name.style.cssText = "flex:1;font-weight:600"; out.style.cssText = "min-width:28px;text-align:center";
    const make = (text, d) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = text; b.style.cssText = "width:44px;padding:0;font-size:20px";
      b.addEventListener("click", () => { change(api.state, api, sp, d, "button"); api.redraw(); });
      return b;
    };
    const minus = make("−", -1), plus = make("+", 1);
    row.append(name, minus, out, plus);
    box.append(row);
    return { row, name, out, minus, plus };
  });
  return () => {
    const s = api.state, r = reactionOf(s), all = species(r);
    rows.forEach((q, sp) => {
      q.row.style.display = sp < all.length ? "flex" : "none";
      if (sp >= all.length) return;
      const f = pretty(all[sp]);
      q.name.textContent = `${sp < r.left.length ? "Trước" : "Sau"}: ${f}`;
      q.out.textContent = s[KEYS[sp]];
      q.minus.disabled = s[KEYS[sp]] <= 1; q.plus.disabled = s[KEYS[sp]] >= MAX;
      q.minus.setAttribute("aria-label", `Bớt 1 ${f}`); q.plus.setAttribute("aria-label", `Thêm 1 ${f}`);
    });
  };
}

mount({
  slug: "can-bang-phuong-trinh",
  version: "1.0.0",
  title: "Cân bằng phương trình hóa học",
  hint: "Kéo phân tử từ thẻ xuống khay để thêm, kéo ra khỏi khay để bớt. Đoán xem nguyên tử có vừa khít không, rồi cho máy tháo ra lắp lại. Sửa cho đến khi không thừa, không thiếu.",
  initialState,
  sanitize,
  transport: false,
  step(s, dt, api) {
    wake(s);
    s._clock += dt;
    s._since += dt;
    if (s._party) s._party.t += dt;
    for (const key of ["_shake", "_lock"]) if (s[key] && (s[key].t -= dt) <= 0) s[key] = null;
    if (s._run && (s._run.t += dt) >= planOf(s).end) judge(s, api);
  },
  controls: [
    { type: "select", key: "mission", label: "Nhiệm vụ", options: Object.entries(MISSIONS).map(([value, m]) => ({ value, label: m.label })), onChange: (s, api) => pickMission(s, api, s.mission) },
    { type: "select", key: "reaction", label: "Phản ứng (từ dễ đến khó)", options: REACTIONS.map((r, i) => ({ value: r.id, label: `${i + 1}. ${equation(r)}` })), onChange: (s, api) => pickReaction(s, api, s.reaction) },
    { type: "heading", label: "Số phân tử trên khay = hệ số" },
    { type: "custom", render: coefficientRows },
    { type: "heading", label: "Thử lắp" },
    { type: "select", key: "guess", label: "Em đoán: lắp xong thì nguyên tử…", options: [{ value: "none", label: "(chưa đoán)" }, { value: "fit", label: "vừa khít" }, { value: "extra", label: "có nguyên tử thừa" }, { value: "short", label: "còn chỗ thiếu" }], disabled: s => s.ran || !!s._run },
    { type: "button", label: "Cho phản ứng", primary: true, disabled: s => !!s._run, action: (s, api) => run(s, api, s.guess) },
    { type: "button", label: "Xếp lại như trước", visible: s => s.ran, action: (s, api) => rewind(s, api) },
    {
      type: "button", label: "Thử gắn nguyên tử thừa vào một phân tử", visible: s => !!firstRest(s),
      action(s, api) { const a = firstRest(s); if (a) tryAttach(s, api, a.el, reactionOf(s).left.length); },
    },
    { type: "button", label: "Vì sao không đổi số nhỏ (chỉ số)?", action(s, api) { const all = species(reactionOf(s)); readFormula(s, api, all.findLastIndex(f => /\d/.test(f))); } },
    { type: "button", label: "Sang phản ứng tiếp theo", visible: s => s.ran && status(reactionOf(s), coefficients(s)) === "balanced", action: (s, api) => pickReaction(s, api, nextReaction(s), true) },
    { type: "checkbox", key: "hideCount", label: "Che bảng đếm, em tự đếm nguyên tử", disabled: s => s.mission === "master" },
  ],
  readouts: [
    { label: "Phương trình đang viết", value: s => equation(reactionOf(s), coefficients(s)) },
    { label: "Kết quả", value: s => (s._run ? "đang lắp…" : !s.ran ? "chưa thử" : { unbalanced: "chưa cân bằng", multiple: "chưa tối giản", balanced: "đã cân bằng" }[status(reactionOf(s), coefficients(s))]) },
    { label: "Bóng đèn đã thắp sáng", value: s => `${solvedCount(s)}/${REACTIONS.length} phản ứng` },
  ],
  pointer: {
    down(p, s, api, view) {
      wake(s);
      const g = geo(view), hit = pick(s, g, p);
      if (!hit) return false;
      s._touched = true;
      if (hit.kind === "button") { s._press = hit.b.id; return true; }
      if (s._run) return false;
      s._look = p;
      const base = { x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false };
      if (hit.kind === "card") {
        const b = boxOf(hit.card.f);
        s._drag = { ...base, kind: "card", sp: hit.card.i, ox: -b.cx * s._u, oy: -b.cy * s._u, text: inside(hit.card.text, p) };
      } else if (hit.kind === "atom") s._drag = { ...base, kind: "atom", k: hit.atom.k, el: hit.atom.el };
      else s._drag = { ...base, kind: "unit", sp: hit.sp, unit: hit.unit, ox: hit.q.x - p.x, oy: hit.q.y - p.y };
      return true;
    },
    move(p, s, api) {
      const d = s._drag;
      s._look = p;
      if (!d) return;
      d.x = p.x; d.y = p.y;
      if (d.moved || Math.hypot(p.x - d.sx, p.y - d.sy) < 6) return;
      d.moved = true;
      if (d.kind !== "atom" && s.ran) { unrun(s); s.guess = "none"; api.sync(); }
      canvasCursor("grabbing");
    },
    up(p, s, api, view) {
      const g = geo(view), d = s._drag;
      if (s._press) {
        const b = buttons(s, g).find(q => q.id === s._press);
        s._press = null;
        if (b && inside(b, p, 8)) press(s, api, b);
        return;
      }
      s._drag = null;
      canvasCursor("");
      if (!d) return;
      const r = reactionOf(s), all = species(r), nL = r.left.length, f = all[d.sp];
      if (d.kind === "atom") {
        const to = pick({ ...s, _drag: null }, g, p);
        if (!d.moved) say(s, `Nguyên tử ${d.el} này không có chỗ trong khuôn nào. Kéo thử nó sang một phân tử xem sao.`, "info");
        else if (to?.kind === "unit" && to.sp >= nL) dropAtom(s, api, d, to);
        return;
      }
      const T = d.sp < nL ? g.left : g.right, other = d.sp < nL ? g.right : g.left;
      if (d.kind === "card") {
        if (!d.moved) return d.text ? readFormula(s, api, d.sp) : change(s, api, d.sp, 1, "button");
        if (inside(T, p, 4)) { if (change(s, api, d.sp, 1, "drag")) { s._units[d.sp].push({ x: p.x + d.ox, y: p.y + d.oy }); return; } }
        else if (inside(other, p)) say(s, d.sp < nL ? `${pretty(f)} là chất tham gia: thả vào khay Trước.` : `${pretty(f)} là sản phẩm: thả khuôn vào khay Sau.`);
        const q = cardsOf(s, g)[d.sp];
        s._ghosts.push({ sp: d.sp, x: p.x + d.ox, y: p.y + d.oy, tx: q.cx, ty: q.pic.y + q.pic.h / 2, t: 0 });
        return;
      }
      if (!d.moved) {
        const { name, kind } = SUBSTANCES[f], what = d.sp < nL ? `1 ${NOUN[kind]}` : `1 khuôn`;
        return say(s, kind === "atom" ? `${what} ${name}.` : `${what} ${pretty(f)} (${name}): ${list(parts(f))}. Kéo ra khỏi khay để bớt.`, "info");
      }
      if (inside(T, p, 4)) return;
      if (change(s, api, d.sp, -1, "drag")) {
        const [u] = s._units[d.sp].splice(d.unit, 1), q = cardsOf(s, g)[d.sp];
        s._ghosts.push({ sp: d.sp, x: u.x, y: u.y, tx: q.cx, ty: q.pic.y + q.pic.h / 2, t: 0 });
      }
    },
    hover(p, s, api, view) {
      if (!s._units) return;
      const hit = pick(s, geo(view), p);
      s._look = p;
      s._hover = hit?.kind === "card" ? `card-${hit.card.i}` : hit?.kind === "button" && hit.b.kind === "step" ? `card-${hit.b.sp}` : "";
      canvasCursor(!hit ? "" : hit.kind === "button" ? "pointer" : hit.kind === "card" && inside(hit.card.text, p) ? "help" : "grab");
    },
  },
  draw(ctx, s, view) {
    wake(s);
    const g = geo(view), cards = cardsOf(s, g), list = buttons(s, g), r = reactionOf(s), c = coefficients(s, r);
    reconcile(s, g, cards);
    animate(s, g, layout(s, g), cards);
    paintRoom(ctx, g);
    drawBulbs(ctx, s, g, list.filter(b => b.kind === "bulb"));
    drawHead(ctx, s, g, list.filter(b => b.kind === "medal"));
    drawCards(ctx, s, g, cards);
    drawTrayHeads(ctx, s, g);
    const dome = drawMachine(ctx, s, g, list.find(b => b.kind === "run"), s._look);
    drawScales(ctx, s, g);
    drawPills(ctx, s, g, list.filter(b => b.kind === "pill"));
    drawAtoms(ctx, s, g, dome);
    const st = s.ran && status(r, c);
    if (st === "balanced") drawReal(ctx, s, g, r);
    if (st === "multiple") drawGroups(ctx, s, g, r, c);
    drawTeach(ctx, s, g, cards);
    drawDrag(ctx, s, g);
    drawParty(ctx, s, g);
    const metal = species(r).some(f => SUBSTANCES[f].kind !== "molecule");
    ctx.fillStyle = "rgba(255,246,226,.86)"; ctx.fillRect(0, g.h - g.foot + (g.small ? 1 : 2), g.w, g.foot);
    write(ctx, g.small ? (metal ? "Kim loại, hợp chất của kim loại: vẽ theo công thức, không phải phân tử riêng" : "Hình minh họa: cỡ, màu nguyên tử là quy ước")
      : `Cỡ và màu nguyên tử là quy ước, không theo tỉ lệ.${metal ? " Kim loại và hợp chất của kim loại không gồm các phân tử riêng: ở đây vẽ đúng số nguyên tử trong công thức." : " Mỗi phân tử trên khay ứng với 1 trong hệ số."}`,
      g.w / 2, g.h - g.foot / 2 + (g.small ? 0.5 : 1), { size: g.small ? 8.5 : 11.5, weight: 500, color: "#5a3a1c", maxW: g.w - 8 });
  },
});
