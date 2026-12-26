import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  JOBS, METHODS, AMOUNTS, VESSELS, VESSEL_OF, SKIES, RICH, TOLERANCE, FLASK_R,
  initialState, sanitize, sum, percent, analyse, fill, layers, boilTemp, vapourShare, recipe, isChallenge, stepNo, readyForStep2,
  begun, canPour, canPourBack, pour, toggleHeat, sweep, zones, advance, gets, markSolved, tapVerdict, coach, verdict, danger, ledger, totalNow,
  chooseJob, setTool, newBatch, jobOf, methodOf, indexOf, listOf, cap, COMPONENTS, IDS,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#2b2350";
const TEAL = "#17767d";
const GREEN = "#12805a";
const RED = "#c2352f";
const DOT = { nuoc: "#58aee8", ethanol: "#9b6cf0", dau: "#f2b21c", cat: "#cf9a4d", muoi: "#ffe6f0", sat: "#4a5366", luuhuynh: "#f3d92c" };
const RIMS = { muoi: "#d0457c", cat: "#8f6225", sat: "#232938", luuhuynh: "#a98f0a", nuoc: "#2f7fb8", dau: "#b57a06", ethanol: "#6a3cc4" };
const GRAIN = { cat: ["#d8ac62", "#bf8e48", "#ecd096"], muoi: ["#ffffff", "#eef1fb", "#d5dcf0"], sat: ["#3b4356", "#5a657c", "#272d3c"], luuhuynh: ["#f6df3c", "#e0c11a", "#fff17c"] };
const LIQUID = { nuoc: [128, 196, 238, 0.66], ethanol: [188, 158, 240, 0.66], dau: [246, 190, 44, 0.9] };
const SHELF = { "cat-nuoc": ["Cát +", "nước"], "muoi-nuoc": ["Muối +", "nước"], "dau-nuoc": ["Dầu +", "nước"], "sat-luuhuynh": ["Sắt +", "lưu huỳnh"], "ruou-nuoc": ["Rượu +", "nước"], "cat-muoi-nuoc": ["Thử", "thách"] };

const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mixUp = (a, b, t) => a + (b - a) * t;
const smooth = t => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const radical = (i, base) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / base)) { f /= base; r += f * (i % base); } return r; };
const grams = n => `${fmt(n, 1)} g`;

// ---------- layout: pixels for the page, centimetres (U px each) for the apparatus, y up is negative ----------
const PLACE = {
  loc: { at: [0, -10], mouth: [0, -17.4], out: 0, note: [5.3, -15.6] },
  "co-can": { at: [0, -9.5], mouth: [0, -13], note: [6.6, -12.6], fire: [0, -2.4] },
  chiet: { at: [0, -10.2], mouth: [0, -19.8], out: 0, note: [5.2, -15], tap: [0, -9.6] },
  "nam-cham": { at: [0, -4.9], mouth: [0, -9], note: [0, 0] },
  "chung-cat": { at: [-5.4, -2.7], mouth: [-5.4, -14.2], out: 7.6, note: [-5.4, 0], fire: [-5.4, -1.2] },
};
const MAGNET_REST = [11.2, -3.2];
const TRAY = { k: 1.22, floor: -6.1, box: -3.7 }; // the tray stands on a crate; its scale and the height of its powder
const JAR_X = -14;

function geo(view) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const flags = small ? 32 : 62;
  const box = { x: small ? 4 : 14, y: flags + (small ? 0 : 6), w: w - (small ? 8 : 28), h: small ? 52 : 92 };
  const foot = small ? 11 : 18;
  const shelfH = small ? 64 : 104;
  const barH = small ? 22 : 38;
  const chipsH = small ? 32 : 50;
  const bench = h - foot - shelfH - barH - chipsH;
  const top = box.y + box.h;
  const U = Math.max(4, Math.min((bench - top) / 22.2, w / 46));
  const cx = w * 0.44;
  const R = Math.min((small ? 5.7 : 6.3) * U, (bench - top) * 0.34);
  return { w, h, small, flags, box, foot, bench, top, U, cx, chips: bench + (small ? 3 : 8), bar: { y: bench + chipsH, h: barH }, shelf: { y: bench + chipsH + barH, h: shelfH }, lens: { x: w - R - (small ? 7 : 20), y: top + R + (small ? 5 : 14), r: R }, fs: small ? 9 : 12.5 };
}
const px = (g, x, y = 0) => ({ x: g.cx + x * g.U, y: g.bench + y * g.U });
const slotOf = (g, k) => {
  const pad = g.small ? 4 : 12;
  const w = (g.w - pad * 2) / METHODS.length;
  return { x: pad + k * w + (g.small ? 2 : 6), y: g.shelf.y + (g.small ? 3 : 7), w: w - (g.small ? 4 : 12), h: g.shelf.h - (g.small ? 6 : 13) };
};
const flagOf = (g, k) => { const w = g.w / JOBS.length; return { x: k * w + (g.small ? 2 : 6), y: g.small ? 3 : 10, w: w - (g.small ? 4 : 12), h: g.small ? 25 : 42 }; };

/** Buttons drawn in the scene; every one also exists in the panel. */
function pills(s, g) {
  const out = [];
  const H = g.small ? 24 : 34;
  const pill = (id, text, x, y, w, more = {}) => out.push({ id, text, x, y, w, h: H, ...more });
  if (s.tool !== "none" && !begun(s) && !s.done && !isChallenge(s) && !s._note) {
    const w = g.small ? 92 : 150;
    const x = g.box.x + (g.small ? 48 : 104);
    pill("guess-yes", "Được", x, g.box.y + g.box.h - H - (g.small ? 3 : 9), w, { on: s.guess === "yes" });
    pill("guess-no", "Không được", x + w + (g.small ? 8 : 12), g.box.y + g.box.h - H - (g.small ? 3 : 9), w, { on: s.guess === "no" });
  }
  if (s.done) {
    const w = Math.min(g.small ? 86 : 152, (g.cx - 6 * g.U) - 8);
    const x = clamp(g.cx + JAR_X * g.U - w / 2, 5, g.w);
    const y = g.bench - 9.2 * g.U - H;
    pill("again", "Làm lại", x, y, w, { icon: "again" });
    if (gets(s)) pill("next", "Việc khác", x, y - H - 7, w, { main: true, icon: "next" });
  }
  return out;
}
const inBox = (b, p, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

// ---------- what the learner does (the scene and the panel both end up here) ----------
const touch = s => { s._touched = true; s._note = null; };
const note = (s, head, sub, tone = "bad") => { s._note = { head, sub, tone, t: 4.5 }; };
const forget = s => { s._mv = s._specks = s._party = s._guessed = s._auto = s._mag = null; s._popAt = s._clock ?? 0; };

function pickJob(s, api, id, tell) {
  touch(s);
  chooseJob(s, id);
  forget(s);
  s.focus = "auto";
  api.sync();
  if (tell) api.emit("param", { key: "mix", value: s.mix }, "param");
}
function pickTool(s, api, id, tell) {
  touch(s);
  if (tell && id === s.tool && !s.done && begun(s)) return note(s, "Dụng cụ này đang ở trên bàn rồi.", "Muốn thử lại từ đầu thì bấm Làm lại trong bảng bên.", "work");
  setTool(s, id);
  forget(s);
  s.focus = "auto";
  api.sync();
  if (tell) api.emit("param", { key: "tool", value: s.tool }, "param");
}
function again(s, api) {
  touch(s);
  newBatch(s);
  if (isChallenge(s)) s.tool = "none";
  forget(s);
  api.sync();
  api.emit("new-batch", { mixture: indexOf(JOBS, s.mix) }, "action");
}
const nextJob = (s, api) => {
  const from = JOBS.findIndex(j => j.id === s.mix);
  const order = [...JOBS.slice(from + 1), ...JOBS.slice(0, from)];
  pickJob(s, api, (order.find(j => !s.solved.includes(j.id)) ?? order[0]).id, true);
};
function guess(s, api, value) {
  if (begun(s) || s.tool === "none") return;
  touch(s);
  s.guess = s.guess === value ? "none" : value;
  api.sync();
  api.emit("param", { key: "guess", value: s.guess }, "param");
}
function pourAll(s, api, from) {
  touch(s);
  if (s.tool === "none") return note(s, "Chưa có dụng cụ nào trên bàn.", "Kéo một dụng cụ ở dưới lên bàn trước đã.");
  if (s.flame) return note(s, "Đang đun nóng, chưa đổ thêm được.", "Tắt lửa rồi hãy đổ.");
  if (s.tap > 0) return note(s, "Khoá phễu đang mở.", "Đóng khoá rồi hãy đổ.");
  if (canPour(s, from)) s._auto = from;
}
function heat(s, api) {
  touch(s);
  const was = s.done;
  const r = toggleHeat(s);
  if (r === "empty") {
    note(s, s.done ? "Xong rồi, không cần đun nữa." : "Chưa có gì để đun.", s.done ? "Bấm Làm lại nếu muốn thử lần nữa." : "Đổ hỗn hợp vào trước đã.");
    return api.sync();
  }
  if (r === "on") s._match = 0;
  if (danger(s) && !s.done) { const v = verdict(s); note(s, v.head, v.why); }
  api.emit("heat", { on: s.flame ? 1 : 0, refused: { react: 1, fire: 2, dry: 3 }[r] ?? 0 }, "action");
  if (s.done && !was) finished(s, api);
  // switching off is what ends the distilling of alcohol: let the model judge it now
  else if (r === "off") happen(s, api, advance(s, 0));
  api.sync();
}
function sweepOnce(s) {
  touch(s);
  if (!sum(s.work)) return note(s, "Trong khay chưa có gì.", "Đổ hỗn hợp vào khay trước đã.");
  s._autoSweep = 0;
}

/** One pour has begun: the first of a batch counts as trying the method. */
function pouring(s, api, from) {
  if (s._mv.pouring === from) return;
  s._mv.pouring = from;
  if (from === "out") api.emit("poured-back", { grams: +sum(s.out).toFixed(1) }, "action");
  else if (!begun(s)) api.emit("try-method", { mixture: indexOf(JOBS, s.mix), method: indexOf(METHODS, s.tool), step: stepNo(s), guess: { none: 0, yes: 1, no: 2 }[s.guess] }, "action");
}

function happen(s, api, events) {
  for (const e of events) {
    if (e === "tap-closed" && s._touched) {
      const v = tapVerdict(s);
      if (jobOf(s.mix).id === "dau-nuoc") api.emit("tap-closed", { waterLeft: +v.waterLeft.toFixed(1), oilThrough: +v.oilThrough.toFixed(1), clean: v.verdict === "clean" ? 1 : 0 }, "result");
      api.sync();
    }
    if (e === "done") finished(s, api);
  }
}

/** The tool has done all it can: report it, check the guess, the job, the challenge. */
function finished(s, api) {
  const success = gets(s);
  s._doneAt = s._clock;
  if (!s._touched) return api.sync(); // a restored state that ran on by itself: show it, claim nothing
  const fresh = markSolved(s);
  const [mixture, method] = [indexOf(JOBS, s.mix), indexOf(METHODS, s.tool)];
  api.emit("separation-done", { mixture, method, step: stepNo(s), success: success ? 1 : 0, toAir: +sum(s.air).toFixed(1), total: +totalNow(s).toFixed(1) }, "result");
  if (isChallenge(s) && stepNo(s) === 2) api.emit("sequence-done", { step1: indexOf(METHODS, s.step1), step2: method, success: success ? 1 : 0 }, "result");
  if (!isChallenge(s) && s.guess !== "none") {
    s._guessed = (s.guess === "yes") === success ? "right" : "wrong";
    const key = `${s.mix}/${s.tool}`;
    s._known ??= {};
    if (s._guessed === "right" && !s._known[key]) api.emit("prediction-correct", { mixture, method, success: success ? 1 : 0 }, "goal");
    s._known[key] = true;
  }
  if (success) s._party = 0;
  if (fresh) {
    if (isChallenge(s)) api.emit("challenge-solved", { step1: indexOf(METHODS, s.step1), step2: method }, "goal");
    else api.emit("job-done", { mixture, method }, "goal");
  }
  api.sync();
}

// ---------- motion ----------
const homeOf = (s, g, which) => (which === "jar" ? { x: g.cx + JAR_X * g.U, y: g.bench } : { x: g.cx + (PLACE[s.tool]?.out ?? 0) * g.U, y: g.bench });

/** The stage changed size (first layout, a turned phone): keep both beakers at the same place on the bench. */
function refit(s, old, g) {
  if (old.U === g.U && old.cx === g.cx && old.bench === g.bench) return;
  for (const b of [s._mv.jar, s._mv.out]) {
    b.x = g.cx + ((b.x - old.cx) / old.U) * g.U;
    b.y = g.bench + ((b.y - old.bench) / old.U) * g.U;
  }
}

/** A point of the hand is over the tool on the bench. */
function overTool(s, g, p) {
  if (s.tool === "none") return p.x > g.cx - 9 * g.U && p.x < g.cx + 11 * g.U && p.y < g.bench + 10 && p.y > g.top - 10;
  const m = px(g, PLACE[s.tool].mouth[0]);
  return Math.abs(p.x - m.x) < (s.tool === "chung-cat" ? 5.5 : 7.5) * g.U && p.y < g.bench + 6 && p.y > g.top - 60;
}

function move(s, dt, api) {
  const g = s._g;
  const mv = (s._mv ??= { jar: { ...homeOf(s, g, "jar"), tilt: 0 }, out: { ...homeOf(s, g, "out"), tilt: 0 }, pouring: null });
  const d = s._drag;
  let busy = null;
  for (const which of ["jar", "out"]) {
    const b = mv[which];
    const held = d?.kind === which;
    const near = held && d.moved && overTool(s, g, d);
    const auto = s._auto === which;
    if (auto && !sum(s[which])) s._auto = null;
    const go = (near || auto) && canPour(s, which);
    let to = { ...homeOf(s, g, which), tilt: 0 };
    if (go) {
      const m = px(g, ...PLACE[s.tool].mouth);
      // tilt just far enough for what is left to reach the lip
      const f = clamp(b.level ?? 0.5, 0.02, 1);
      const lean = Math.min(1.5, (f > 0.5 ? Math.atan((2 * (1 - f) * 8) / 6) : Math.atan(8 / (12 * f))) + 0.1);
      to = { x: m.x - 0.6 * g.U, y: m.y - 0.5 * g.U, tilt: lean, lip: true };
    } else if (held && d.moved) to = { x: d.x, y: Math.min(d.y + 4 * g.U, g.bench + 3 * g.U), tilt: near ? 0.2 : Math.sin(s._clock * 6) * 0.03 };
    const k = 1 - Math.exp(-(go ? 9 : held ? 22 : 9) * dt);
    // in the pouring pose x, y is the lip, not the foot of the beaker
    b.pose = mixUp(b.pose ?? 0, to.lip ? 1 : 0, 1 - Math.exp(-10 * dt));
    for (const key of ["x", "y", "tilt"]) b[key] = mixUp(b[key], to[key], k);
    b.level = levelShare(s[which]);
    if (go && b.pose > 0.86) {
      pouring(s, api, which);
      if (pour(s, which, 42 * dt)) busy = which;
      if (!sum(s[which]) && held) s._drag = null;
    }
  }
  if (!busy && mv.pouring && !(d?.kind === mv.pouring || s._auto === mv.pouring)) mv.pouring = null;
  mv.stream = busy;

  // the magnet: follows the finger, sweeps by itself, or stands beside the tray
  if (s.tool === "nam-cham") {
    const m = (s._mag ??= { x: MAGNET_REST[0], y: MAGNET_REST[1] });
    let to = { x: MAGNET_REST[0], y: MAGNET_REST[1] };
    if (s._autoSweep != null) {
      s._autoSweep += dt / 3;
      to = { x: -7.6 * Math.cos(s._autoSweep * TAU * 1.5), y: TRAY.floor - 1.2 };
      if (s._autoSweep >= 1) s._autoSweep = null;
    }
    if (d?.kind === "magnet") { const x = (d.x + d.ox - g.cx) / g.U; to = { x, y: Math.min(Math.abs(x) < 11 ? TRAY.floor - 0.7 : -3, (d.y + d.oy - g.bench) / g.U) }; }
    const k = 1 - Math.exp(-(d?.kind === "magnet" ? 30 : 10) * dt);
    m.x = mixUp(m.x, to.x, k);
    m.y = mixUp(m.y, to.y, k);
    const over = d?.kind === "magnet" || s._autoSweep != null;
    const got = over ? sweep(s, (m.x / TRAY.k + 5.2) / 10.4, TRAY.floor - m.y - 0.6, dt) : 0;
    s._specks ??= [];
    s._owed = (s._owed ?? 0) + got;
    while (s._owed > 0.12) { s._owed -= 0.12; s._specks.push({ x: m.x + (rnd(s._specks.length, s._clock) - 0.5) * 5, y: TRAY.floor + 0.8 - rnd(s._clock, 3) * 1.8, t: 0 }); }
    for (const q of s._specks) q.t += dt * 5;
    s._specks = s._specks.filter(q => q.t < 1);
  }
}
const levelShare = comps => { const l = fill("beaker", comps); return Math.max(l.top, l.pile) / 8; };

function tick(s, dt, api) {
  s._clock = (s._clock ?? 0) + dt;
  s._tool = s.tool; // the panel's select overwrites `tool` before it tells us
  if (!s._g) return;
  move(s, dt, api);
  const before = { nuoc: s.out.nuoc ?? 0, dau: s.out.dau ?? 0, all: sum(s.out) };
  const events = advance(s, dt);
  const flow = (sum(s.out) - before.all) / dt;
  if (s.tool !== "nam-cham" && flow > 0.2) s._stream = { ids: Object.fromEntries(IDS.map(id => [id, id === "dau" || id === "nuoc" ? Math.max(0, (s.out[id] ?? 0) - before[id]) : s.out[id] > 0 ? 1e-6 : 0]).filter(e => e[1] > 0)), rate: flow, at: s._clock };
  happen(s, api, events);
  const busy = s._stream && s._clock - s._stream.at < 0.1;
  s._lensT = (s._lensT ?? 0) + dt * (busy || s._boiled && s.flame ? 1 : 0);
  if (s._note && (s._note.t -= dt) <= 0) s._note = null;
  // the panel repeats what cô Lam says: refresh it when she says something new, not on every tick
  if ((s._told = (s._told ?? 0) + dt) > 0.25) {
    s._told = 0;
    const say = `${(s._note ?? coach(s)).head.replace(/[\d,.]+/g, "#")}${sum(s.jar) > 0}${canPour(s, "jar")}${canPour(s, "out")}`;
    if (say !== s._said) { s._said = say; api.sync(); }
  }
  if (s._party != null) s._party += dt;
  if (s._match != null && (s._match += dt * 1.1) > 1) s._match = null;
}

// ---------- drawing: small tools ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const oval = (ctx, x, y, a, b, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); };
const dot = (ctx, x, y, a, b, rot) => { oval(ctx, x, y, a, b, rot); ctx.fill(); };
const poly = (ctx, pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); };
const ramp = (ctx, x0, y0, x1, y1, ...stops) => { const q = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c)); return q; };
const setFont = (ctx, size, weight = 600) => { ctx.font = `${weight} ${size}px ${FONT}`; };
function print(ctx, text, x, y, { size = 12, weight = 600, color = INK, align = "left", max } = {}) {
  setFont(ctx, size, weight);
  if (max) while (size > 6.5 && ctx.measureText(text).width > max) setFont(ctx, (size -= 0.5), weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
  return ctx.measureText(text).width;
}
function wrap(ctx, text, maxW, size, weight) {
  setFont(ctx, size, weight);
  const rows = [];
  let row = "";
  for (const word of text.replace(/(\d) (g|°C|%)/g, "$1\u00a0$2").split(" ")) {
    if (row && ctx.measureText(`${row} ${word}`).width > maxW) { rows.push(row); row = word; } else row = row ? `${row} ${word}` : word;
  }
  return row ? [...rows, row] : rows;
}
/** Wrapped text that shrinks until it fits; returns the y below it. */
function block(ctx, text, x, y, maxW, { size, min = 8, weight = 600, lines = 2, color = INK, lead = 1.24 }) {
  let rows = wrap(ctx, text, maxW, size, weight);
  while (rows.length > lines && size > min) rows = wrap(ctx, text, maxW, (size -= 0.5), weight);
  rows.forEach((r, i) => print(ctx, r, x, y + (i + 0.5) * size * lead, { size, weight, color }));
  return y + rows.length * size * lead;
}
/** A glass or metal line that reads on any sky: dark edge, bright core. */
function line(ctx, draw, width = 0.17, core = "rgba(255,255,255,.95)", edge = "rgba(43,35,80,.6)") {
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  draw(ctx);
  ctx.strokeStyle = edge;
  ctx.lineWidth = width * 1.95;
  ctx.stroke();
  ctx.strokeStyle = core;
  ctx.lineWidth = width;
  ctx.stroke();
}
const pulse = (ctx, x, y, r, t) => {
  const k = (t * 0.8) % 1;
  ctx.strokeStyle = `rgba(255,255,255,${1 - k})`;
  ctx.lineWidth = 3;
  oval(ctx, x, y, r * (0.7 + 0.5 * k), r * (0.7 + 0.5 * k));
  ctx.stroke();
};

/** The mark of a substance in a list, in the shape it has under the magnifier. */
function mark(ctx, id, x, y, r) {
  ctx.fillStyle = DOT[id]; ctx.strokeStyle = RIMS[id]; ctx.lineWidth = 1.1;
  if (id === "muoi") rr(ctx, x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, r * 0.3);
  else if (id === "dau" || id === "ethanol") oval(ctx, x, y, r * 1.2, r * 0.75);
  else oval(ctx, x, y, r, r);
  ctx.fill(); ctx.stroke();
}

// ---------- drawing: what is in a vessel (cm, origin at the inner bottom) ----------
const radiusAt = (profile, y) => {
  for (let i = 1; i < profile.length; i++) if (y <= profile[i][0]) return mixUp(profile[i - 1][1], profile[i][1], (y - profile[i - 1][0]) / (profile[i][0] - profile[i - 1][0]));
  return profile[profile.length - 1][1];
};
const outline = (profile, pad = 0) => c => {
  const p = [...profile].reverse();
  p.forEach(([y, r], i) => (i ? c.lineTo(-r - pad, -y) : c.moveTo(-r - pad, -y)));
  profile.forEach(([y, r]) => c.lineTo(r + pad, -y));
};
function liquidColor(comps, ids, alpha = 1) {
  const mine = ids.filter(id => LIQUID[id]);
  const total = mine.reduce((m, id) => m + (comps[id] ?? 0), 0) || 1;
  const c = [0, 1, 2, 3].map(k => mine.reduce((v, id) => v + (LIQUID[id][k] * (comps[id] ?? 0)) / total, 0));
  return `rgba(${c.slice(0, 3).map(Math.round)},${c[3] * alpha})`;
}
const colorOf = (id, i) => GRAIN[id][i % 3];
const which = (share, i) => { let at = rnd(i, 5.1); for (const [id, f] of share) if ((at -= f) < 0) return id; return share[0][0]; };
const shareOf = comps => { const t = sum(comps) || 1; return Object.entries(comps).map(([id, g]) => [id, g / t]); };

/** Grains lying up to `pile` cm high in a vessel, plus a few whirled up when `stir` > 0. */
function grains(ctx, lying, pile, radius, { n = 110, size = 0.17, stir = 0, t = 0, top = 0 } = {}) {
  const share = shareOf(lying);
  if (!share.length) return;
  for (let i = 0; i < n; i++) {
    const x = rnd(i, 1) * 2 - 1;
    const y = Math.max(pile, 0.22) * Math.cbrt(rnd(i, 2)) * (1.12 - 0.3 * x * x);
    const up = stir && rnd(i, 7) < 0.25 ? stir * rnd(i, 8) * Math.max(0, top - pile) * (0.8 + 0.2 * Math.sin(t * 2 + i)) : 0;
    const id = which(share, i);
    ctx.fillStyle = colorOf(id, i);
    const z = size * (0.8 + 0.7 * rnd(i, 4)) * (id === "cat" ? 1.15 : 1);
    if (id === "muoi") { // little cubes with an edge, or white salt would vanish on white china
      ctx.save(); ctx.translate(x * Math.max(0.05, radius(y) - 0.2), -(y + up)); ctx.rotate(rnd(i, 6) * 1.5);
      ctx.fillRect(-z, -z, z * 2, z * 2); ctx.strokeStyle = "rgba(92,104,150,.75)"; ctx.lineWidth = 0.05; ctx.strokeRect(-z, -z, z * 2, z * 2); ctx.restore();
    } else dot(ctx, x * Math.max(0.05, radius(y) - 0.15), -(y + up) , z, z * 0.8, rnd(i, 6) * 3);
  }
}
function contents(ctx, vessel, comps, { settle = 1, t = 0, boil = 0, n } = {}) {
  if (sum(comps) < 0.02) return;
  const profile = VESSELS[vessel];
  const f = fill(vessel, comps);
  const radius = y => radiusAt(profile, y);
  ctx.save();
  ctx.beginPath();
  outline(profile)(ctx);
  ctx.closePath();
  ctx.clip();
  const mixed = f.levels.length > 1 ? 1 - smooth(settle * 1.15) : 0;
  f.levels.forEach(l => {
    ctx.fillStyle = liquidColor(comps, l.ids);
    ctx.fillRect(-7, -l.to, 14, l.to - l.from + 0.02);
  });
  if (mixed > 0) {
    ctx.globalAlpha = mixed;
    ctx.fillStyle = "#e7d49a";
    ctx.fillRect(-7, -f.top, 14, f.top);
    ctx.globalAlpha = Math.min(1, mixed * 3);
    ctx.fillStyle = "#f0b52a";
    for (let i = 0; i < 46; i++) { // oil drops find their way up
      const y0 = rnd(i, 1) * f.top;
      const goal = f.levels[1].from + rnd(i, 2) * (f.top - f.levels[1].from);
      const y = mixUp(y0, goal, smooth(settle * 1.4 - rnd(i, 3) * 0.4));
      dot(ctx, (rnd(i, 4) * 1.8 - 0.9) * radius(y), -y, 0.14 + 0.24 * rnd(i, 5), 0.13 + 0.2 * rnd(i, 5));
    }
    ctx.globalAlpha = 1;
  }
  if (sum(f.lying) > 0.05) grains(ctx, f.lying, f.pile, radius, { n: n ?? clamp(Math.round(sum(f.lying) * 7), 14, 150), stir: f.levels.length ? 0.35 : 0, t, top: f.top });
  if (boil > 0) for (let i = 0; i < 16; i++) { // bubbles
    const y = ((t * (0.9 + rnd(i, 1)) + rnd(i, 2)) % 1) * f.top;
    ctx.fillStyle = "rgba(255,255,255,.65)";
    dot(ctx, (rnd(i, 3) * 1.6 - 0.8) * radius(y), -y, 0.1 + 0.16 * rnd(i, 4), 0.1 + 0.16 * rnd(i, 4));
  }
  ctx.restore();
  // surfaces, seen a little from above
  f.levels.forEach((l, i) => {
    if (mixed > 0.5 && i === 0) return;
    const r = radius(l.to);
    ctx.fillStyle = l.ids.includes("dau") ? "rgba(255,220,110,.95)" : i < f.levels.length - 1 ? "rgba(255,255,255,.35)" : "rgba(226,244,255,.8)";
    dot(ctx, 0, -l.to, r - 0.04, Math.min(0.32, r * 0.11));
  });
}
/** The straight beaker: 1 cm of water in it is 28 mL. */
function beaker(ctx, comps, opt = {}) {
  ctx.fillStyle = "rgba(255,255,255,.24)";
  rr(ctx, -3, -8, 6, 8, [0, 0, 0.6, 0.6]);
  ctx.fill();
  if (opt.tilt) tilted(ctx, comps, opt.tilt);
  else contents(ctx, "beaker", comps, opt);
  ctx.fillStyle = "rgba(255,255,255,.3)";
  rr(ctx, -2.6, -7.4, 0.5, 6.6, 0.25);
  ctx.fill();
  ctx.strokeStyle = "rgba(43,35,80,.55)";
  ctx.lineWidth = 0.1;
  for (let ml = 25; ml <= 200; ml += 25) { ctx.beginPath(); ctx.moveTo(3, (-ml / 226) * 8); ctx.lineTo(ml % 50 ? 2.4 : 1.8, (-ml / 226) * 8); ctx.stroke(); }
  line(ctx, c => { c.moveTo(-3.35, -8.15); c.lineTo(-3, -7.7); c.lineTo(-3, -0.5); c.quadraticCurveTo(-3, 0, -2.5, 0); c.lineTo(2.5, 0); c.quadraticCurveTo(3, 0, 3, -0.5); c.lineTo(3, -7.7); c.lineTo(3.35, -8.15); });
}
/** The same beaker leaning over: the surface stays level, and what is inside keeps its share of the glass. */
function tilted(ctx, comps, tilt) {
  const f = fill("beaker", comps);
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  const corners = [[-3, -8], [3, -8], [3, 0], [-3, 0]].map(([x, y]) => [x * c - y * s, x * s + y * c]);
  const below = level => { // area of the rectangle under a level line
    const pts = [];
    corners.forEach((p, i) => {
      const q = corners[(i + 1) % 4];
      if (p[1] >= level) pts.push(p);
      if ((p[1] - level) * (q[1] - level) < 0) { const k = (level - p[1]) / (q[1] - p[1]); pts.push([p[0] + (q[0] - p[0]) * k, level]); }
    });
    return Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  };
  const levelOf = area => { let [lo, hi] = [-9, 9]; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (below(m) > area) lo = m; else hi = m; } return lo; };
  ctx.save();
  rr(ctx, -3, -8, 6, 8, [0, 0, 0.6, 0.6]);
  ctx.clip();
  ctx.rotate(-tilt);
  const solid = sum(f.lying) > 0.05 ? levelOf(Math.max(0.4, f.pile * 6)) : null;
  for (const l of [...f.levels].reverse()) { ctx.fillStyle = l.ids.includes("dau") ? "#f3bc3c" : liquidColor(comps, l.ids); const y = levelOf(l.to * 6); ctx.fillRect(-12, y, 24, 24); }
  if (solid != null) {
    const share = shareOf(f.lying);
    for (let i = 0; i < 150; i++) { ctx.fillStyle = colorOf(which(share, i), i); const y = solid + rnd(i, 2) * (9 - solid); dot(ctx, rnd(i, 1) * 20 - 10, y, 0.24, 0.2); }
  }
  ctx.restore();
}

// ---------- drawing: the tools (cm) ----------
function stand(ctx, x, top, armY, armX) {
  ctx.fillStyle = "#3f3a63";
  rr(ctx, x - 2.4, -0.55, 4.8, 0.55, 0.2); ctx.fill();
  line(ctx, c => { c.moveTo(x, -0.5); c.lineTo(x, top); }, 0.3, "#c9c7da", "#3f3a63");
  if (armY != null) line(ctx, c => { c.moveTo(x, armY); c.lineTo(armX, armY); }, 0.3, "#c9c7da", "#3f3a63");
}
/** Glass funnel with a folded filter paper; origin at the tip of the paper. */
function funnel(ctx, comps, opt = {}) {
  const H = 7.5;
  const r = H * Math.tan(Math.PI / 6);
  line(ctx, c => { c.moveTo(-0.3, 0.1); c.lineTo(-0.3, 2.7); c.lineTo(0.3, 2.3); c.lineTo(0.3, 0.1); }, 0.14);
  ctx.fillStyle = ramp(ctx, -r, 0, r, 0, "#fffdf4", "#f4ecd8", "#fffdf6");
  poly(ctx, [[-r, -H], [0, 0], [r, -H]]); ctx.fill();
  ctx.fillStyle = "#e6dcc4";
  dot(ctx, 0, -H, r, 0.62);
  contents(ctx, "funnel", comps, opt);
  ctx.fillStyle = "rgba(255,252,240,.2)";
  poly(ctx, [[-r, -H], [0, 0], [r, -H]]); ctx.fill();
  ctx.strokeStyle = "rgba(120,100,60,.45)"; ctx.lineWidth = 0.1;
  for (const k of [-0.55, 0.12, 0.6]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(k * r, -H + 0.4); ctx.stroke(); }
  line(ctx, c => { c.moveTo(-r - 0.75, -H - 0.5); c.lineTo(-0.35, 0.25); }, 0.15);
  line(ctx, c => { c.moveTo(r + 0.75, -H - 0.5); c.lineTo(0.35, 0.25); }, 0.15);
}
const flameShape = (ctx, w, h) => { ctx.beginPath(); ctx.moveTo(0, -h); ctx.bezierCurveTo(w * 0.35, -h * 0.62, w, -h * 0.45, w * 0.8, -h * 0.12); ctx.quadraticCurveTo(0, h * 0.12, -w * 0.8, -h * 0.12); ctx.bezierCurveTo(-w, -h * 0.45, -w * 0.35, -h * 0.62, 0, -h); ctx.fill(); };
function lamp(ctx, lit, t) {
  if (lit) {
    const q = ctx.createRadialGradient(0, -6, 0.2, 0, -6, 6); q.addColorStop(0, "rgba(255,206,110,.6)"); q.addColorStop(1, "rgba(255,206,110,0)");
    ctx.fillStyle = q; dot(ctx, 0, -6, 6, 6);
    const k = 1 + 0.08 * Math.sin(t * 17) + 0.05 * Math.sin(t * 29);
    ctx.save(); ctx.translate(0.05 * Math.sin(t * 13), -4.6);
    ctx.fillStyle = "#ff8a2a"; flameShape(ctx, 1.05, 3.9 * k); ctx.fillStyle = "#ffd35a"; flameShape(ctx, 0.7, 2.7 * k); ctx.fillStyle = "#8fc6ff"; flameShape(ctx, 0.42, 1.1);
    ctx.restore();
  }
  ctx.fillStyle = "#f7f3e6"; rr(ctx, -0.3, -4.9, 0.6, 1.5, 0.1); ctx.fill();
  ctx.fillStyle = "#8d86a8"; rr(ctx, -0.95, -4.05, 1.9, 0.9, 0.15); ctx.fill();
  const body = c => { c.moveTo(-0.9, -3.2); c.bezierCurveTo(-3.4, -2.9, -3.1, 0, -2.1, 0); c.lineTo(2.1, 0); c.bezierCurveTo(3.1, 0, 3.4, -2.9, 0.9, -3.2); };
  ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); body(ctx); ctx.fill();
  ctx.save(); ctx.beginPath(); body(ctx); ctx.closePath(); ctx.clip(); ctx.fillStyle = "rgba(176,140,236,.75)"; ctx.fillRect(-4, -1.7, 8, 2); ctx.restore();
  line(ctx, body, 0.15);
}
const legs = ctx => {
  line(ctx, c => { c.moveTo(-5, -9.1); c.lineTo(-6, 0); }, 0.26, "#c9c7da", "#3f3a63");
  line(ctx, c => { c.moveTo(5, -9.1); c.lineTo(6, 0); }, 0.26, "#c9c7da", "#3f3a63");
  line(ctx, c => { c.moveTo(-6, -9.2); c.lineTo(6, -9.2); }, 0.3, "#c9c7da", "#3f3a63");
};
/** Porcelain dish, drawn with a see-through front so the level can be read. Origin at the inner bottom. */
function dish(ctx, comps, opt = {}) {
  ctx.fillStyle = "#c3cbe2"; dot(ctx, 0, -3.4, 6, 0.85);
  ctx.fillStyle = "rgba(150,166,205,.62)"; ctx.beginPath(); outline(VESSELS.dish, 0.3)(ctx); ctx.closePath(); ctx.fill();
  contents(ctx, "dish", comps, opt);
  ctx.fillStyle = "rgba(255,255,255,.14)"; ctx.beginPath(); outline(VESSELS.dish, 0.25)(ctx); ctx.closePath(); ctx.fill();
  line(ctx, c => { const p = VESSELS.dish; c.moveTo(-6.3, -3.55); for (let i = p.length - 1; i > 0; i -= 2) c.lineTo(-p[i][1] - 0.1, -p[i][0] + 0.12); c.lineTo(0, 0.25); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i][1] + 0.1, -p[i][0] + 0.12); c.lineTo(6.3, -3.55); }, 0.3, "#ffffff");
}
/** Separating funnel; origin at the bottom of the bulb. `tap` 0…1 turns the handle from across to along the stem. */
function separator(ctx, comps, { tap = 0, ...opt } = {}) {
  const p = VESSELS.separator;
  line(ctx, c => { c.moveTo(-0.32, 0); c.lineTo(-0.32, 2.7); c.lineTo(0.32, 2.4); c.lineTo(0.32, 0); }, 0.13);
  ctx.fillStyle = "rgba(255,255,255,.24)"; ctx.beginPath(); outline(p)(ctx); ctx.closePath(); ctx.fill();
  contents(ctx, "separator", comps, opt);
  if (sum(comps) > 0.02) { const l = layers(comps)[0]; if (l) { ctx.fillStyle = liquidColor(comps, l.ids); ctx.fillRect(-0.3, -0.05, 0.6, tap > 0.02 ? 2.5 : 0.35); } }
  ctx.fillStyle = "rgba(255,255,255,.45)"; dot(ctx, -2.7, -5.4, 0.28, 1.1, 0.25);
  line(ctx, c => { const q = [...p].reverse(); q.forEach(([y, r], i) => (i ? c.lineTo(-r, -y) : c.moveTo(-r - 0.4, -y - 0.2))); }, 0.16);
  line(ctx, c => { const q = [...p].reverse(); q.forEach(([y, r], i) => (i ? c.lineTo(r, -y) : c.moveTo(r + 0.4, -y - 0.2))); }, 0.16);
  // the tap: handle across the stem = shut, along the stem = open
  ctx.fillStyle = "#0f5b62"; rr(ctx, -0.75, 0.15, 1.5, 0.95, 0.3); ctx.fill();
  ctx.save(); ctx.translate(0, 0.62); ctx.rotate((tap * Math.PI) / 2);
  ctx.fillStyle = "#d9423a"; ctx.strokeStyle = "#7c1f1b"; ctx.lineWidth = 0.12;
  rr(ctx, -0.35, -0.36, 3, 0.72, 0.36); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#ffd9d2"; dot(ctx, 0, 0, 0.2, 0.2);
  ctx.restore();
}
/** Horseshoe magnet with the poles down; origin between the poles. */
function magnet(ctx, iron = 0) {
  const shape = side => { ctx.beginPath(); ctx.moveTo(side * 2.6, 0); ctx.lineTo(side * 2.6, -3); ctx.arc(0, -3, 2.6, side > 0 ? 0 : Math.PI, -Math.PI / 2, side > 0); ctx.lineTo(0, -4.3); ctx.arc(0, -3, 1.3, -Math.PI / 2, side > 0 ? 0 : Math.PI, side < 0); ctx.lineTo(side * 1.3, 0); ctx.closePath(); };
  ctx.lineWidth = 0.18; ctx.strokeStyle = "rgba(43,35,80,.7)";
  shape(-1); ctx.fillStyle = "#df4a3f"; ctx.fill(); ctx.stroke();
  shape(1); ctx.fillStyle = "#3b6fd8"; ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#e9ecf4"; for (const x of [-2.6, 1.3]) { ctx.fillRect(x, -1, 1.3, 1); ctx.strokeRect(x, -1, 1.3, 1); }
  ctx.fillStyle = "rgba(255,255,255,.4)"; dot(ctx, -1.4, -4.7, 0.6, 0.22, -0.6);
  const n = Math.min(190, Math.round(iron * 13));
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) { // iron stands up on the poles like whiskers
    const side = i % 2 ? 1 : -1;
    const x = side * (1.95 + (rnd(i, 1) - 0.5) * 1.6);
    const long = 0.3 + (0.25 + iron * 0.05) * rnd(i, 2);
    ctx.strokeStyle = colorOf("sat", i); ctx.lineWidth = 0.16;
    ctx.beginPath(); ctx.moveTo(x, -0.35 + rnd(i, 3) * 0.4); ctx.lineTo(x + (x - side * 1.95) * 0.35, long); ctx.stroke();
  }
}
/** Shallow tray seen a little from above, so the powder can be swept. Origin at the middle of its floor, on the bench. */
function tray(ctx, s, t) {
  ctx.fillStyle = "#6f6a92"; rr(ctx, -7, -2.5, 14, 3.4, 0.9); ctx.fill();
  ctx.fillStyle = "#f3f0fa"; rr(ctx, -6.5, -2.3, 13, 2.7, 0.7); ctx.fill();
  ctx.fillStyle = "rgba(43,35,80,.14)"; rr(ctx, -6.5, -2.3, 13, 0.6, 0.7); ctx.fill();
  const a = analyse(s.work);
  if (a.liquids.length) {
    ctx.save(); rr(ctx, -6.4, -2.2, 12.8, 2.5, 0.7); ctx.clip();
    ctx.fillStyle = liquidColor(s.work, a.liquids); ctx.fillRect(-7, -3, 14, 4);
    if (s.work.dau > 0) { ctx.fillStyle = "rgba(246,190,44,.85)"; for (let i = 0; i < 9; i++) dot(ctx, rnd(i, 1) * 12 - 6, -0.3 - rnd(i, 2) * 1.6, 0.9 + rnd(i, 3), 0.35 + 0.2 * rnd(i, 4)); }
    ctx.fillStyle = "rgba(255,255,255,.4)"; dot(ctx, -3, -1.7, 1.6, 0.12); dot(ctx, 2.4, -0.4, 2, 0.12);
    ctx.restore();
  }
  const spot = i => [(rnd(i, 1) * 2 - 1) * 5.3 * (0.75 + 0.25 * rnd(i, 9)), -0.95 + (rnd(i, 2) - 0.5) * 1.7];
  const lie = (id, n, seed, shown) => { for (let i = 0; i < n; i++) { const [x, y] = spot(i + seed); if (shown && !shown(x, i)) continue; ctx.fillStyle = colorOf(id, i); dot(ctx, x, y, 0.2 + 0.08 * rnd(i, 3), 0.15, rnd(i, 4) * 3); } };
  if (s.work.cat > 0) lie("cat", 130, 500);
  if (s.work.muoi > 0 && !a.liquids.length) lie("muoi", 90, 900);
  if (s.work.luuhuynh > 0) lie("luuhuynh", Math.round(clamp(s.work.luuhuynh * 22, 40, 330)), 0);
  if (s.work.sat > 0) {
    const z = zones(s);
    const full = recipe(s).sat / z.length;
    lie("sat", Math.round(clamp(recipe(s).sat * 14, 40, 230)), 2000, (x, i) => rnd(i, 11) < z[clamp(Math.floor(((x + 5.3) / 10.6) * z.length), 0, z.length - 1)] / full);
  }
}
/** Flask, side arm, cooled tube; origin at the inner bottom of the flask. */
function flask(ctx, comps, { hot, temp, ...opt } = {}) {
  const top = -2 * FLASK_R + 0.25;
  ctx.fillStyle = "rgba(255,255,255,.24)"; dot(ctx, 0, -FLASK_R, FLASK_R, FLASK_R);
  ctx.fillRect(-0.95, -11.3, 1.9, 3.8);
  contents(ctx, "flask", comps, opt);
  ctx.fillStyle = "rgba(255,255,255,.4)"; dot(ctx, -2.5, -5.2, 0.35, 1, 0.5);
  // tube and its jacket of cold water, sloping down to the receiver
  const tube = c => { c.moveTo(0.9, -10.6); c.lineTo(11.6, -6.6); c.quadraticCurveTo(13, -6.1, 13, -4.6); };
  line(ctx, tube, 0.55, "rgba(255,255,255,.75)");
  poly(ctx, [[2.9, -11.1], [3.8, -8.4], [11.1, -5.7], [11.6, -7.8]]);
  ctx.fillStyle = "rgba(92,196,226,.8)"; ctx.fill();
  line(ctx, c => { c.moveTo(3.1, -10.9); c.lineTo(3.9, -8.4); c.lineTo(10.9, -5.8); c.lineTo(11.6, -7.7); c.closePath(); }, 0.13);
  line(ctx, tube, 0.32, "rgba(255,255,255,.95)", "rgba(43,35,80,.35)");
  line(ctx, c => { c.arc(0, -FLASK_R, FLASK_R, -Math.PI / 2 - 0.24, Math.PI * 1.5 + 0.24 - TAU, true); }, 0.17);
  line(ctx, c => { c.moveTo(-0.95, top - 0.1); c.lineTo(-0.95, -11.5); }, 0.16);
  line(ctx, c => { c.moveTo(0.95, top - 0.1); c.lineTo(0.95, -11.5); }, 0.16);
  if (temp != null) { // stopper and thermometer, put on once the mixture is in
    ctx.fillStyle = "#b9743c"; rr(ctx, -1.15, -12.2, 2.3, 1.3, 0.25); ctx.fill();
    line(ctx, c => { c.moveTo(0, -15.6); c.lineTo(0, -10.4); }, 0.34);
    line(ctx, c => { c.moveTo(0, -10.4 - (4.7 * clamp(temp - 15, 0, 90)) / 90); c.lineTo(0, -10.4); }, 0.16, hot ? "#e0332b" : "#e06a5e", "rgba(0,0,0,0)");
    ctx.fillStyle = "#e0332b"; dot(ctx, 0, -10.3, 0.3, 0.3);
  }
}
function hotplate(ctx, on, t) {
  ctx.fillStyle = "#3f3a63"; rr(ctx, -4.6, -2.2, 9.2, 2.2, 0.5); ctx.fill();
  ctx.fillStyle = "#565082"; rr(ctx, -4.6, -2.2, 9.2, 0.7, 0.35); ctx.fill();
  if (on) { const q = ctx.createRadialGradient(0, -2.6, 0.2, 0, -2.6, 5); q.addColorStop(0, "rgba(255,110,60,.75)"); q.addColorStop(1, "rgba(255,110,60,0)"); ctx.fillStyle = q; dot(ctx, 0, -2.6, 5, 2.4); }
  ctx.fillStyle = on ? `rgb(255,${100 + 30 * Math.sin(t * 5)},60)` : "#2a2647"; rr(ctx, -3.6, -2.55, 7.2, 0.45, 0.2); ctx.fill();
  ctx.fillStyle = "#e8e6f3"; dot(ctx, 3.2, -0.8, 0.62, 0.62);
  ctx.fillStyle = on ? "#38c172" : "#c9423a"; dot(ctx, 3.2, -0.8, 0.36, 0.36);
}
const toolArt = { // for the rack: [width, height, how to draw it with the foot at 0, 0]
  loc: [11, 11.5, ctx => { ctx.translate(0, -3); funnel(ctx, {}); }],
  "co-can": [13, 13.2, ctx => { lamp(ctx, true, 0.4); ctx.translate(0, -9.2); dish(ctx, {}); }],
  chiet: [9.5, 13.2, ctx => { ctx.translate(0, -3); separator(ctx, { nuoc: 95, dau: 45 }); }],
  "nam-cham": [6.4, 6.6, ctx => { ctx.translate(0, -0.6); magnet(ctx, 3); }],
  "chung-cat": [19, 15.4, ctx => { ctx.translate(-4.6, 0); flask(ctx, { nuoc: 90, ethanol: 40 }, { temp: 40 }); }],
};

// ---------- drawing: the beach (kept in an offscreen canvas) ----------
const SKY = {
  chieu: { sky: ["#35286b", "#8a3f86", "#ee7a6d", "#ffc07a", "#ffe6ad"], sea: ["#e79a80", "#6f5a9c"], sand: ["#f0c596", "#d49a6c"], far: "#7a4d86", near: "#34265c", orb: "#fff3c9", glow: "255,226,150", cloud: "rgba(255,196,170,.5)" },
  trua: { sky: ["#2f8fd8", "#5db8ec", "#9fdcf6", "#d8f3fb", "#f4fcff"], sea: ["#7fd6dd", "#1e87b4"], sand: ["#fbe8bd", "#e6c384"], far: "#6fa9a5", near: "#1f6b58", orb: "#fffbe0", glow: "255,250,205", cloud: "rgba(255,255,255,.85)" },
  dem: { sky: ["#0c1238", "#1b2458", "#33407f", "#5562a0", "#7f8cc0"], sea: ["#6574b0", "#1d2a5c"], sand: ["#8d8aa8", "#66638a"], far: "#2b3468", near: "#0f1536", orb: "#f6f4e2", glow: "226,232,255", cloud: "rgba(190,200,240,.25)" },
};
let paper = null;
function backdrop(g, id) {
  const key = `${g.w}x${g.h}x${id}x${window.devicePixelRatio}`;
  if (paper?.key === key) return paper.canvas;
  const canvas = document.createElement("canvas");
  const dpr = window.devicePixelRatio || 1;
  canvas.width = g.w * dpr; canvas.height = g.h * dpr;
  const c = canvas.getContext("2d");
  c.scale(dpr, dpr);
  const P = SKY[id];
  const { w, bench, U } = g;
  const sea = g.top + (bench - g.top) * 0.6;
  const shore = g.top + (bench - g.top) * 0.86;
  c.fillStyle = ramp(c, 0, 0, 0, sea, ...P.sky); c.fillRect(0, 0, w, sea);
  if (id === "dem") for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(255,255,255,${0.25 + 0.6 * rnd(i, 3)})`; dot(c, rnd(i, 1) * w, rnd(i, 2) * sea * 0.85, 0.5 + rnd(i, 4), 0.5 + rnd(i, 4)); }
  const sun = { x: w * 0.27, y: id === "chieu" ? sea - 1.2 * U : g.top + 4 * U, r: id === "chieu" ? 3.1 * U : 1.9 * U };
  const halo = c.createRadialGradient(sun.x, sun.y, sun.r * 0.4, sun.x, sun.y, sun.r * 5);
  halo.addColorStop(0, `rgba(${P.glow},.85)`); halo.addColorStop(0.3, `rgba(${P.glow},.32)`); halo.addColorStop(1, `rgba(${P.glow},0)`);
  c.fillStyle = halo; c.fillRect(0, 0, w, bench);
  c.fillStyle = P.orb; dot(c, sun.x, sun.y, sun.r, sun.r);
  c.fillStyle = P.cloud;
  for (const [x, y, k] of [[0.08, 0.2, 1.2], [0.5, 0.12, 1.5], [0.62, 0.34, 1], [0.33, 0.4, 0.9]]) {
    const [a, b] = [x * w, g.top + y * (sea - g.top)];
    dot(c, a, b, 4.6 * U * k, 0.36 * U * k); dot(c, a + 1.7 * U * k, b - 0.4 * U * k, 2.6 * U * k, 0.4 * U * k); dot(c, a - 2.2 * U, b + 0.5 * U, 3 * U * k, 0.25 * U);
  }
  // islands
  c.fillStyle = P.far;
  c.beginPath(); c.moveTo(w * 0.42, sea); c.quadraticCurveTo(w * 0.5, sea - 3.4 * U, w * 0.56, sea - 1.4 * U); c.quadraticCurveTo(w * 0.63, sea - 3 * U, w * 0.72, sea); c.fill();
  // sea
  c.fillStyle = ramp(c, 0, sea, 0, shore, ...P.sea); c.fillRect(0, sea, w, shore - sea + 2);
  for (let i = 0; i < 26; i++) { // the light on the water
    const y = sea + rnd(i, 1) ** 1.4 * (shore - sea);
    const spread = 0.5 + (y - sea) / (shore - sea);
    c.fillStyle = `rgba(${P.glow},${0.3 + 0.4 * rnd(i, 2)})`;
    dot(c, sun.x + (rnd(i, 3) - 0.5) * 7 * U * spread, y, (0.6 + rnd(i, 4)) * U * spread, Math.max(0.8, 0.07 * U));
  }
  // a small boat
  c.save(); c.translate(w * 0.86, sea + 0.5 * U); c.scale(U, U); c.fillStyle = P.near;
  c.beginPath(); c.moveTo(-1.6, 0); c.lineTo(1.7, 0); c.lineTo(1.1, 0.6); c.lineTo(-1.1, 0.6); c.fill();
  c.fillStyle = id === "dem" ? "#aab2d8" : "#fff1de"; c.beginPath(); c.moveTo(0.1, -0.2); c.lineTo(0.1, -3.2); c.lineTo(1.6, -0.2); c.fill(); c.beginPath(); c.moveTo(-0.1, -0.2); c.lineTo(-0.1, -2.6); c.lineTo(-1.2, -0.2); c.fill();
  c.restore();
  // shore
  c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.moveTo(0, shore - 0.4 * U); c.bezierCurveTo(w * 0.3, shore - 1.1 * U, w * 0.6, shore + 0.3 * U, w, shore - 0.7 * U); c.lineTo(w, bench); c.lineTo(0, bench); c.fill();
  c.fillStyle = ramp(c, 0, shore, 0, bench, ...P.sand); c.beginPath(); c.moveTo(0, shore); c.bezierCurveTo(w * 0.3, shore - 0.8 * U, w * 0.6, shore + 0.7 * U, w, shore - 0.3 * U); c.lineTo(w, bench + 4); c.lineTo(0, bench + 4); c.fill();
  // palms lean in from both sides
  const palm = (x, y, k, lean) => {
    c.save(); c.translate(x, y); c.scale(U * k * lean, U * k); c.strokeStyle = c.fillStyle = P.near; c.lineCap = "round";
    c.lineWidth = 0.8; c.beginPath(); c.moveTo(-1, 0); c.quadraticCurveTo(-0.4, -7, 2, -12); c.stroke();
    for (const [a, l] of [[-2.9, 6], [-2.45, 5.4], [-1.9, 4.6], [-1.1, 4.8], [-0.5, 5.6], [0.05, 6], [0.5, 5]]) {
      const [ex, ey] = [2 + Math.cos(a) * l, -12 + Math.sin(a) * l + 1.6];
      c.beginPath(); c.moveTo(2, -12); c.quadraticCurveTo(2 + Math.cos(a) * l * 0.6, -13.4 + Math.sin(a) * l * 0.75, ex, ey); c.quadraticCurveTo(2 + Math.cos(a) * l * 0.5, -12.2 + Math.sin(a) * l * 0.6, 2, -11.6); c.fill();
    }
    c.restore();
  };
  palm(w * 0.02, bench, 1.15, 1); palm(w * 0.985, bench, 0.95, -1);
  // tent behind the bench
  c.save(); c.translate(w * 0.965 - 3 * U, bench); c.scale(U, U);
  c.fillStyle = ramp(c, -5, 0, 5, 0, "#f3a54a", "#e2703f"); poly(c, [[-5.4, 0.2], [0, -7.2], [5.4, 0.2]]); c.fill();
  c.fillStyle = "#6d2f45"; poly(c, [[-1.7, 0.2], [0, -5.4], [1.7, 0.2]]); c.fill();
  c.fillStyle = "rgba(255,255,255,.25)"; poly(c, [[-5.4, 0.2], [0, -7.2], [-0.4, -5.2], [-3.4, 0.2]]); c.fill();
  c.restore();
  // driftwood table
  const face = g.bar.y;
  c.fillStyle = "rgba(43,35,80,.3)"; c.fillRect(0, bench - 0.75 * U, w, 3);
  c.fillStyle = ramp(c, 0, bench - 0.6 * U, 0, face, "#e9d9bd", "#d3bb95"); c.fillRect(0, bench - 0.6 * U, w, face - bench + 0.6 * U);
  c.strokeStyle = "rgba(122,92,58,.3)"; c.lineWidth = 1;
  for (let i = 0; i < 26; i++) { const y = bench - 0.4 * U + rnd(i, 1) * (face - bench + 0.2 * U), x = rnd(i, 2) * w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 40, y - 2 + 4 * rnd(i, 3), x + 60 + 120 * rnd(i, 4), y); c.stroke(); }
  c.fillStyle = ramp(c, 0, face, 0, g.h, "#1c8389", "#0d4b55"); c.fillRect(0, face, w, g.h - face);
  c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(0, face, w, 2);
  c.strokeStyle = "rgba(4,40,48,.35)";
  for (let i = 1; i < w / 90; i++) { c.beginPath(); c.moveTo(i * 90 + 14 * rnd(i, 1), face + 2); c.lineTo(i * 90 + 14 * rnd(i, 1), g.h); c.stroke(); }
  paper = { key, canvas };
  return canvas;
}

function flags(ctx, s, g) {
  const sag = g.small ? 3 : 7;
  ctx.strokeStyle = "#f5e6c8"; ctx.lineWidth = g.small ? 1.5 : 2.5;
  ctx.beginPath(); ctx.moveTo(-5, 2); ctx.quadraticCurveTo(g.w / 2, sag * 2 + 2, g.w + 5, 2); ctx.stroke();
  JOBS.forEach((job, k) => {
    const f = flagOf(g, k);
    const on = s.mix === job.id;
    const done = s.solved.includes(job.id);
    const y = f.y + (s._hover === `flag-${job.id}` ? 2 : 0);
    ctx.save();
    ctx.shadowColor = "rgba(20,10,50,.35)"; ctx.shadowBlur = on ? 10 : 4; ctx.shadowOffsetY = 2;
    ctx.fillStyle = on ? "#ffd65c" : done ? "#d9f2e0" : "#fff4df";
    const n = g.small ? 4 : 7;
    poly(ctx, [[f.x, y], [f.x + f.w, y], [f.x + f.w, y + f.h + n], [f.x + f.w / 2, y + f.h], [f.x, y + f.h + n]]); ctx.fill();
    ctx.restore();
    const last = job.id === "cat-muoi-nuoc";
    if (g.small) SHELF[job.id].forEach((row, i) => print(ctx, row, f.x + f.w / 2, y + 7.5 + i * 10.5, { size: 9.5, weight: 700, align: "center", max: f.w - 3, color: last ? RED : INK }));
    else {
      const ids = Object.keys(recipe({ ...initialState(), mix: job.id }));
      ids.forEach((id, i) => mark(ctx, id, f.x + f.w / 2 + (i - (ids.length - 1) / 2) * 14, y + 11, 4.6));
      print(ctx, last ? "Thử thách" : job.name, f.x + f.w / 2, y + 28, { size: 13, weight: 700, align: "center", max: f.w - 6, color: last ? RED : INK });
    }
    if (done) star(ctx, f.x + f.w - (g.small ? 5 : 9), y + (g.small ? 4 : 7), g.small ? 5.5 : 9);
  });
}
function star(ctx, x, y, r, color = "#ffb400") {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; ctx.lineTo(x + Math.cos(a) * (i % 2 ? r * 0.45 : r), y + Math.sin(a) * (i % 2 ? r * 0.45 : r)); }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = "#8a5200"; ctx.lineWidth = Math.max(0.7, r * 0.12); ctx.stroke();
}

/** Cô Lam, the camp leader. Drawn in a circle of radius 1. */
function coLam(ctx, x, y, r, tone, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(r, r);
  ctx.fillStyle = "#1c8389"; dot(ctx, 0, 0, 1, 1);
  oval(ctx, 0, 0, 1, 1); ctx.clip();
  ctx.fillStyle = "#38221f"; dot(ctx, 0, 0.12, 0.56, 0.62); ctx.fillRect(-0.56, 0.1, 1.12, 0.6);
  ctx.fillStyle = "#f07f3c"; rr(ctx, -0.8, 0.66, 1.6, 0.7, 0.3); ctx.fill();
  ctx.fillStyle = "#f3c19c"; ctx.fillRect(-0.14, 0.45, 0.28, 0.32); dot(ctx, 0, 0.13, 0.42, 0.47);
  ctx.fillStyle = "rgba(233,120,100,.45)"; dot(ctx, -0.25, 0.26, 0.09, 0.06); dot(ctx, 0.25, 0.26, 0.09, 0.06);
  ctx.strokeStyle = ctx.fillStyle = "#2a1c25"; ctx.lineWidth = 0.055; ctx.lineCap = "round";
  const blink = t % 4.2 < 0.12;
  for (const k of [-0.17, 0.17]) { if (blink || tone === "good") { ctx.beginPath(); ctx.arc(k, 0.15, 0.07, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); } else dot(ctx, k, 0.12, 0.05, 0.065); }
  ctx.beginPath();
  if (tone === "bad") ctx.ellipse(0, 0.36, 0.06, 0.05, 0, 0, TAU); else ctx.arc(0, 0.25, 0.14, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();
  ctx.fillStyle = "#e3b45c"; dot(ctx, 0, -0.28, 0.95, 0.2); ctx.beginPath(); ctx.ellipse(0, -0.32, 0.5, 0.48, 0, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = "#d9423a"; ctx.fillRect(-0.5, -0.45, 1, 0.13);
  ctx.restore();
  ctx.strokeStyle = "#fff8ea"; ctx.lineWidth = Math.max(1.5, r * 0.09); oval(ctx, x, y, r, r); ctx.stroke();
}
const TONES = { story: "#5a3fb0", ask: "#5a3fb0", work: TEAL, good: GREEN, bad: RED };
function bubble(ctx, s, g) {
  const say = s._note ?? coach(s);
  const { x, y, w, h } = g.box;
  const r = g.small ? 19 : 38;
  ctx.save(); ctx.shadowColor = "rgba(20,10,50,.35)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
  ctx.fillStyle = "rgba(255,251,242,.97)"; rr(ctx, x + r, y, w - r, h, g.small ? 10 : 18); ctx.fill(); ctx.restore();
  coLam(ctx, x + r + (g.small ? 0 : 6), y + h / 2, r, say.tone, s._clock ?? 0);
  const tx = x + r * 2 + (g.small ? 8 : 24);
  const maxW = x + w - tx - (g.small ? 6 : 14);
  const asks = pills(s, g).some(b => b.id === "guess-yes");
  let verdict = null;
  if (s.done && s._guessed && !s._note) verdict = s._guessed === "right" ? "Em đoán đúng!" : "Khác với em đoán.";
  const headW = verdict ? maxW - (g.small ? 78 : 140) : maxW;
  const size = g.small ? 11.5 : 19;
  let at = block(ctx, say.head, tx, y + (g.small ? (asks ? 4 : 3) : asks ? 8 : 9), headW, { size, min: g.small ? 9.5 : 13, weight: 800, lines: 1, color: TONES[say.tone] ?? INK });
  if (verdict) {
    const vw = g.small ? 74 : 132;
    ctx.fillStyle = s._guessed === "right" ? "#d8f3e2" : "#fbe3dd"; rr(ctx, x + w - vw - 5, y + 4, vw, g.small ? 14 : 23, 12); ctx.fill();
    print(ctx, verdict, x + w - 5 - vw / 2, y + (g.small ? 11 : 16), { size: g.small ? 9 : 13, weight: 700, align: "center", max: vw - 8, color: s._guessed === "right" ? GREEN : RED });
  }
  if (asks) {
    if (!g.small) block(ctx, jobOf(s.mix).story, tx + 336, y + h - 43, maxW - 340, { size: 14, min: 12, weight: 500, lines: 2, color: "#443c66", lead: 1.2 });
    return;
  }
  const tag = say.tag;
  const room = y + h - at - 2;
  at = block(ctx, say.sub, tx, at + (g.small ? 0 : 2), maxW, { size: g.small ? 10 : 15, min: g.small ? 8.5 : 11.5, weight: 500, lines: tag ? (g.small ? 2 : 2) : 2, color: "#443c66", lead: g.small ? 1.14 : 1.2 });
  if (!g.small && s.done && gets(s) && !s._note && y + h - at > 22) block(ctx, `Trong đời sống: ${jobOf(s.mix).fact}`, tx, at + 2, maxW, { size: 13, min: 10.5, weight: 500, lines: 1, color: "#7a5a1e" });
  if (!tag || room < 0) return;
  // the one difference (or the reason) worth remembering, hanging under the bubble
  setFont(ctx, g.small ? 10 : 14, 800);
  const tw = Math.min(g.w * 0.72, ctx.measureText(tag).width + (g.small ? 16 : 28));
  const th = g.small ? 16 : 26;
  const bx = clamp(g.cx - tw / 2, 6, g.w - tw - 6);
  ctx.fillStyle = TONES[say.tone] ?? TEAL; rr(ctx, bx, y + h - (g.small ? 3 : 4), tw, th, th / 2); ctx.fill();
  ctx.strokeStyle = "#fffbf2"; ctx.lineWidth = g.small ? 1.2 : 2; ctx.stroke();
  print(ctx, tag, bx + tw / 2, y + h - (g.small ? 3 : 4) + th / 2 + 0.5, { size: g.small ? 10 : 14, weight: 800, align: "center", color: "#fff", max: tw - 10 });
}

/** A little card listing grams, one substance per line. Returns its size. */
function card(ctx, g, comps, x, y, { align = "center", title, max } = {}) {
  const rows = IDS.filter(id => comps[id] >= 0.05).map(id => [id, `${COMPONENTS[id].name} ${grams(comps[id])}`]);
  const { fs } = g;
  setFont(ctx, fs, 700);
  const lead = fs * 1.13;
  const w = Math.max(title ? ctx.measureText(title).width : 0, ...rows.map(r => ctx.measureText(r[1]).width + fs * 0.95)) + (g.small ? 6 : 14);
  const h = (rows.length + (title && !rows.length ? 1 : 0)) * lead + (g.small ? 2 : 6);
  const left = clamp(align === "center" ? x - w / 2 : x, 2, (max ?? g.w) - w - 2);
  ctx.fillStyle = "rgba(255,251,242,.93)"; rr(ctx, left, y, w, h, g.small ? 4 : 8); ctx.fill();
  if (!rows.length) { print(ctx, title, left + w / 2, y + h / 2, { size: fs, weight: 600, align: "center", color: "#7c7398" }); return { w, h, left }; }
  rows.forEach(([id, text], i) => {
    const cy = y + (g.small ? 1 : 3) + (i + 0.5) * lead;
    mark(ctx, id, left + (g.small ? 3 : 7) + fs * 0.33, cy, fs * 0.3);
    print(ctx, text, left + (g.small ? 3 : 7) + fs * 0.95, cy + 0.5, { size: fs, weight: 700 });
  });
  return { w, h, left };
}

/** The mass bar on the front of the table: what the mixture weighed is still there, place by place. */
function massBar(ctx, s, g) {
  const list = ledger(s);
  const total = sum(recipe(s));
  const { y, h } = g.bar;
  const pad = g.small ? 4 : 14;
  const lead = g.small ? 47 : 128;
  const tail = g.small ? 42 : 86;
  print(ctx, g.small ? `${fmt(total, 0)} g =` : `Ban đầu ${fmt(total, 0)} g =`, pad, y + h / 2 + 1, { size: g.small ? 11 : 15, weight: 800, color: "#fff8e6", max: lead - 4 });
  const x0 = pad + lead;
  const W = g.w - x0 - pad - tail;
  const bh = g.small ? 16 : 25;
  const by = y + (h - bh) / 2 + 1;
  ctx.save(); rr(ctx, x0, by, W, bh, g.small ? 4 : 7); ctx.fillStyle = "#07363d"; ctx.fill(); ctx.clip();
  let x = x0;
  const spots = [];
  for (const e of list) {
    const w = (e.mass / total) * W;
    let at = x;
    for (const id of IDS) if (e.comps[id] > 0) { const q = (e.comps[id] / total) * W; ctx.fillStyle = DOT[id]; ctx.fillRect(at, by, q + 0.5, bh); at += q; }
    if (e.place === "air") { ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 1.5; for (let k = -bh; k < w; k += 7) { ctx.beginPath(); ctx.moveTo(x + Math.max(0, k), by + bh - Math.max(0, -k)); ctx.lineTo(x + Math.min(w, k + bh), by + Math.max(0, k + bh - w)); ctx.stroke(); } }
    ctx.fillStyle = "#07363d"; if (x > x0 + 1) ctx.fillRect(x - 1, by, 2, bh);
    spots.push({ x, w, text: `${cap(e.name)} ${grams(e.mass)}`, short: grams(e.mass) });
    x += w;
  }
  ctx.restore();
  const size = g.small ? 9 : 12.5;
  for (const q of spots) {
    setFont(ctx, size, 700);
    const text = [q.text, q.short].find(t => ctx.measureText(t).width + 10 < q.w);
    if (!text) continue;
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = "rgba(255,251,242,.88)"; rr(ctx, q.x + q.w / 2 - tw / 2 - 3, by + 2, tw + 6, bh - 4, 3); ctx.fill();
    print(ctx, text, q.x + q.w / 2, by + bh / 2 + 0.5, { size, weight: 700, align: "center" });
  }
  print(ctx, `= ${fmt(totalNow(s), 1)} g`, g.w - pad, y + h / 2 + 1, { size: g.small ? 11 : 15, weight: 800, color: "#ffe08a", align: "right", max: tail - 4 });
}

function rack(ctx, s, g) {
  METHODS.forEach((m, k) => {
    const b = slotOf(g, k);
    const used = s.tool === m.id || s.step1 === m.id && stepNo(s) === 2;
    const away = s._drag?.kind === "tool" && s._drag.moved && s._drag.id === m.id;
    const lift = s._hover === `tool-${m.id}` && !used ? 2 : 0;
    ctx.fillStyle = "rgba(4,40,48,.4)"; rr(ctx, b.x, b.y + 3, b.w, b.h, g.small ? 7 : 12); ctx.fill();
    ctx.fillStyle = used ? "#bfe3dd" : "#fff6e4"; rr(ctx, b.x, b.y - lift, b.w, b.h, g.small ? 7 : 12); ctx.fill();
    const call = !used && (s.tool === "none" || readyForStep2(s)); // a tool is wanted now
    if (s.tool === m.id || call) { ctx.strokeStyle = call ? `rgba(255,214,92,${0.45 + 0.45 * Math.sin((s._clock ?? 0) * 4 - k * 0.7)})` : "#ffd65c"; ctx.lineWidth = g.small ? 2 : 3; ctx.stroke(); }
    const text = g.small ? 12 : 21;
    const inset = g.small ? 3 : 5;
    ctx.fillStyle = used ? "#9ccac8" : ramp(ctx, 0, b.y, 0, b.y + b.h - text, "#5b9fb0", "#8fd0cb"); rr(ctx, b.x + inset, b.y + inset - lift, b.w - inset * 2, b.h - text - inset, g.small ? 5 : 8); ctx.fill();
    if (!away) {
      ctx.save(); if (used) ctx.globalAlpha = 0.45;
      toolIcon(ctx, m.id, b.x + b.w / 2, b.y + b.h - text - (g.small ? 3.5 : 5) - lift, b.w - (g.small ? 10 : 22), b.h - text - (g.small ? 7 : 13));
      ctx.restore();
    }
    print(ctx, m.tool, b.x + b.w / 2, b.y + b.h - text / 2 - lift - (g.small ? 1.5 : 1), { size: g.small ? 9.5 : 14, weight: 700, align: "center", max: b.w - 4 });
  });
}
function toolIcon(ctx, id, x, foot, maxW, maxH, grow = 1) {
  const [w, h, draw] = toolArt[id];
  const k = Math.min(maxW / w, maxH / h) * grow;
  ctx.save(); ctx.translate(x, foot); ctx.scale(k, k); draw(ctx); ctx.restore();
}

// ---------- drawing: the magnifier ----------
const blob = (ctx, x, y, r, seed, sides = 7) => { ctx.beginPath(); for (let i = 0; i < sides; i++) { const a = (i / sides) * TAU + seed; const q = r * (0.78 + 0.34 * rnd(seed * 9 + i, 3)); ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); };
const SMALL = { nuoc: 1, muoi: 1, ethanol: 1, dau: 1 }; // particles that mix or flow, as against grains
/** One particle; x, y and sizes are shares of the lens radius. `solid`: salt as a crystal corner. */
function particle(ctx, id, x, y, seed = 1) {
  ctx.lineWidth = 0.022; ctx.strokeStyle = RIMS[id];
  if (id === "cat" || id === "sat" || id === "luuhuynh") {
    const r = id === "cat" ? 0.27 : 0.19;
    ctx.fillStyle = GRAIN[id][0]; blob(ctx, x, y, r, seed); ctx.fill(); ctx.stroke();
    ctx.fillStyle = GRAIN[id][2]; blob(ctx, x - r * 0.22, y - r * 0.25, r * 0.4, seed + 1, 5); ctx.fill();
    ctx.fillStyle = GRAIN[id][1]; dot(ctx, x + r * 0.35, y + r * 0.2, r * 0.13, r * 0.1);
    return;
  }
  ctx.fillStyle = DOT[id];
  if (id === "nuoc") oval(ctx, x, y, 0.066, 0.066);
  else if (id === "muoi") rr(ctx, x - 0.062, y - 0.062, 0.124, 0.124, 0.025);
  else if (id === "ethanol") { ctx.save(); ctx.translate(x, y); ctx.rotate(seed); rr(ctx, -0.1, -0.055, 0.2, 0.11, 0.055); ctx.fill(); ctx.stroke(); ctx.restore(); return; }
  else { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(seed) * 0.5); rr(ctx, -0.16, -0.055, 0.32, 0.11, 0.055); ctx.fill(); ctx.stroke(); ctx.restore(); return; }
  ctx.fill(); ctx.stroke();
}
/** n picks from a mixture by mass, each substance at least `least` times, well shuffled. */
function hand(comps, n, least = 4) {
  const list = Object.entries(comps).filter(e => e[1] > 0.05);
  const t = list.reduce((m, e) => m + e[1], 0);
  const out = [];
  for (const [id, m] of list) for (let i = 0, k = Math.max(least, Math.round((m / t) * n)); i < k; i++) out.push([rnd(i * 7 + id.length, id.charCodeAt(0)), id]);
  return out.sort((a, b) => a[0] - b[0]).map(e => e[1]);
}
const only = (comps, test) => Object.fromEntries(Object.entries(comps).filter(([id, g]) => g > 0.05 && test(id)));

function lensView(s) {
  const f = s.focus;
  const tool = s.tool !== "none" && (f === "work" || f === "auto" && (begun(s) || s._mv?.stream));
  if (tool) return { kind: s.tool, title: { loc: "Lỗ của giấy lọc", "co-can": "Trong bát sứ", chiet: "Trong phễu chiết", "nam-cham": "Dưới nam châm", "chung-cat": "Trong bình cầu" }[s.tool], spot: "work" };
  if (f === "out") return { kind: "bulk", comps: s.out, title: s.tool === "nam-cham" ? "Trên nam châm" : "Trong cốc hứng", spot: "out" };
  return { kind: "bulk", comps: s.jar, title: "Trong cốc hỗn hợp", spot: "jar" };
}
function lensLine(ctx, s, g) {
  const { x, y, r } = g.lens;
  const from = spotOf(s, g, lensView(s).spot);
  // what it looks at
  ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = g.small ? 1.2 : 2; ctx.setLineDash(g.small ? [3, 3] : [6, 5]);
  const a = Math.atan2(y - from.y, x - from.x);
  const ring = g.small ? 6 : 11;
  ctx.beginPath(); ctx.moveTo(from.x + Math.cos(a) * ring, from.y + Math.sin(a) * ring); ctx.lineTo(x - Math.cos(a) * r, y - Math.sin(a) * r); ctx.stroke(); ctx.setLineDash([]);
  oval(ctx, from.x, from.y, ring, ring); ctx.stroke();
}
function lens(ctx, s, g) {
  const v = lensView(s);
  const { x, y, r } = g.lens;
  const t = s._clock ?? 0;
  const flow = s._lensT ?? 0;
  // handle
  ctx.lineCap = "round"; ctx.strokeStyle = "#5b3420"; ctx.lineWidth = r * 0.22;
  ctx.beginPath(); ctx.moveTo(x + r * 0.76, y + r * 0.76); ctx.lineTo(x + r * 1.12, y + r * 1.12); ctx.stroke();
  ctx.save(); ctx.shadowColor = "rgba(20,10,50,.45)"; ctx.shadowBlur = 12; ctx.fillStyle = "#fffaf0"; dot(ctx, x, y, r, r); ctx.restore();
  ctx.save(); oval(ctx, x, y, r, r); ctx.clip(); ctx.translate(x, y); ctx.scale(r, r);
  const legend = scene(ctx, s, v, t, flow);
  ctx.restore();
  ctx.strokeStyle = "#8a5a1f"; ctx.lineWidth = r * 0.1; oval(ctx, x, y, r, r); ctx.stroke();
  ctx.strokeStyle = "#f4c96a"; ctx.lineWidth = r * 0.055; oval(ctx, x, y, r, r); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = r * 0.04; ctx.beginPath(); ctx.arc(x, y, r * 0.86, -2.6, -1.9); ctx.stroke();
  // what is what
  const fs = g.small ? 9 : 12.5;
  const lead = fs * 1.35;
  const wide = g.small ? 98 : r * 2 + 24;
  setFont(ctx, fs, 700);
  const items = legend.map(id => ({ id, text: `hạt ${COMPONENTS[id].name}`, w: ctx.measureText(`hạt ${COMPONENTS[id].name}`).width + fs * 1.3 }));
  const h = lead * (items.length + 1) + (g.small ? 2 : 8);
  const ly = y + r + (g.small ? 3 : 8);
  const lw = Math.min(wide, Math.max(ctx.measureText(v.title).width, ...items.map(i => i.w)) + (g.small ? 10 : 24));
  const lx = clamp(x - lw / 2, 2, g.w - lw - 3);
  ctx.fillStyle = "rgba(255,251,242,.93)"; rr(ctx, lx, ly, lw, h, g.small ? 5 : 9); ctx.fill();
  print(ctx, v.title, lx + lw / 2, ly + lead * 0.55 + (g.small ? 1 : 3), { size: fs, weight: 800, align: "center", color: TEAL, max: lw - 4 });
  items.forEach((it, i) => {
    const cy = ly + lead * (i + 1.55) + (g.small ? 1 : 3);
    mark(ctx, it.id, lx + (g.small ? 5 : 12) + fs * 0.35, cy, fs * 0.34);
    print(ctx, it.text, lx + (g.small ? 5 : 12) + fs * 1.05, cy + 0.5, { size: fs, weight: 600 });
  });
}
const spotOf = (s, g, spot) => {
  if (spot === "jar") { const b = s._mv?.jar; return b && !(b.pose > 0.3) ? { x: b.x, y: b.y - 1.2 * g.U } : px(g, JAR_X, -1.2); }
  if (spot === "out") return s.tool === "nam-cham" ? px(g, s._mag?.x ?? 0, (s._mag?.y ?? -3)) : px(g, PLACE[s.tool]?.out ?? 0, -1.2);
  return { loc: px(g, 0.5, -11.4), "co-can": px(g, 0, -10.6), chiet: px(g, 0, -13), "nam-cham": px(g, 1, TRAY.floor), "chung-cat": px(g, -5.4, -5.4) }[s.tool] ?? px(g, 0, -4);
};
/** Fill the lens (a circle of radius 1). Returns the substances to name under it. */
function scene(ctx, s, v, t, flow) {
  const jit = (i, k = 0.03) => [k * Math.sin(t * (2 + rnd(i, 1)) + i), k * Math.cos(t * (2.3 + rnd(i, 2)) + i * 2)];
  const even = i => [radical(i + 1, 2) * 2 - 1, radical(i + 1, 3) * 2 - 1];
  const water = (y0, y1, color = "rgba(150,208,242,.4)") => { ctx.fillStyle = color; ctx.fillRect(-1, y0, 2, y1 - y0); };
  const seen = new Set();
  const put = (id, x, y, i) => { seen.add(id); particle(ctx, id, x, y, 1 + i * 1.7); };
  /** Liquids (and what is dissolved in them) between two heights, grains at the bottom. */
  const bulk = (comps, top = -1, bottom = 1, settle = 1, n = 34) => {
    const a = analyse(comps);
    const ls = layers(comps);
    if (!ls.length) { // dry powder: grains right through
      hand(only(comps, id => a.ids.includes(id)), 15, 5).forEach((id, i) => { const [x, y] = even(i); const [dx, dy] = [rnd(i, 1) * 0.05, rnd(i, 2) * 0.05]; id === "muoi" ? crystal(x * 0.85 + dx, y * 0.85 + dy, i) : put(id, x * 0.85 + dx, y * 0.85 + dy, i); });
      return;
    }
    const solid = a.undissolved.length > 0;
    const floor = solid ? Math.min(bottom, 0.55) : bottom;
    water(top, bottom, ls[0].ids.includes("dau") ? "rgba(248,205,90,.55)" : undefined);
    const small = only(comps, id => SMALL[id]);
    const split = ls.length > 1 ? mixUp(floor, top, ls[0].ml / (ls[0].ml + ls[1].ml)) : null;
    if (split != null) { ctx.globalAlpha = smooth(settle); water(top, split, "rgba(248,205,90,.55)"); ctx.globalAlpha = 1; }
    hand(small, n).forEach((id, i) => {
      const [x, u] = even(i);
      const free = mixUp(top + 0.05, floor - 0.05, (u + 1) / 2);
      let y = free;
      if (split != null) y = mixUp(free, id === "dau" ? mixUp(top + 0.08, split - 0.09, (u + 1) / 2) : mixUp(split + 0.09, floor - 0.05, (u + 1) / 2), smooth(settle * 1.3 - 0.3 * rnd(i, 4)));
      const [dx, dy] = jit(i);
      put(id, x * 0.95 + dx, y + dy, i);
    });
    a.undissolved.forEach((id, k) => [-0.62, -0.1, 0.44, -0.36, 0.2, 0.75].forEach((x, i) => put(id, x + 0.08 * k, i < 3 ? 0.8 : 0.62 - 0.05 * i, i + k * 5)));
  };
  const crystal = (x, y, i) => { seen.add("muoi"); for (const [a, b] of [[0, 0], [0.12, 0], [0, 0.12], [0.12, 0.12]]) particle(ctx, "muoi", x + a, y + b, i); };

  if (v.kind === "bulk") {
    if (sum(v.comps) < 0.05) print(ctx, "(trống)", 0, 0, { size: 0.24, align: "center", color: "#8b84a3" });
    else bulk(v.comps);
    return [...seen];
  }
  const work = s.work;
  const a = analyse(work);

  if (v.kind === "loc") {
    const pores = [-0.66, -0.2, 0.26, 0.72];
    const running = a.liquids.length > 0;
    const passing = only(running ? work : s.out, id => id === "nuoc" || id === "muoi" || id === "ethanol" || id === "dau");
    if (running) water(-1, 0.1);
    if (sum(s.out) > 0) water(0.34, 1);
    ctx.fillStyle = "#e9dcc0"; ctx.fillRect(-1, 0.06, 2, 0.3);
    ctx.strokeStyle = "#c5b08a"; ctx.lineWidth = 0.03;
    for (let i = 0; i < 22; i++) { const x = -1 + i * 0.095; ctx.beginPath(); ctx.moveTo(x - 0.15, 0.08 + 0.26 * rnd(i, 1)); ctx.quadraticCurveTo(x, 0.05 + 0.3 * rnd(i, 2), x + 0.2, 0.08 + 0.26 * rnd(i, 3)); ctx.stroke(); }
    for (const p of pores) { ctx.fillStyle = running || sum(s.out) ? "#cfe9f8" : "#fffaf0"; rr(ctx, p - 0.09, 0.05, 0.18, 0.32, 0.05); ctx.fill(); }
    hand(passing, 26).forEach((id, i, all) => {
      const p = running ? (i / all.length + rnd(i, 8) * 0.03 + flow * 0.16) % 1 : 0.68 + 0.32 * ((i * 0.618) % 1);
      const y = -1.05 + 2.1 * p;
      const x0 = rnd(i, 1) * 1.8 - 0.9;
      const pore = pores.reduce((b, q) => (Math.abs(q - x0) < Math.abs(b - x0) ? q : b));
      const x = y < 0.2 ? mixUp(x0, pore, smooth((y + 0.45) / 0.45)) : mixUp(pore, rnd(i, 2) * 1.8 - 0.9, smooth((y - 0.36) / 0.4));
      const [dx, dy] = jit(i, y > 0 && y < 0.4 ? 0 : 0.02);
      put(id, x + dx, y + dy, i);
    });
    const stuck = hand(only(work, id => a.undissolved.includes(id)), 6, 3);
    const w = stuck.length > 6 ? 1.8 / stuck.length : 0.3;
    stuck.slice(0, 9).forEach((id, i) => { const row = i % 5; const up = Math.floor(i / 5); const x = -0.72 + row * 0.38 + up * 0.18; if (id === "muoi") crystal(x - 0.06, -0.12 - up * 0.3, i); else put(id, x, (id === "cat" ? -0.17 : -0.1) - up * 0.36, i); });
    void w;
    return [...seen];
  }
  if (v.kind === "chiet") {
    if (a.undissolved.length) { bulk(work, -1, 1); return [...seen]; }
    bulk(work, -1, 1, s.settle, 40);
    return [...seen];
  }
  if (v.kind === "nam-cham") {
    if (a.liquids.length) { bulk(work, -0.35, 1); } else {
      const full = recipe(s).sat ?? 0;
      const up = full ? (s.out.sat ?? 0) / full : 0;
      ctx.fillStyle = "#e4e0ee"; ctx.fillRect(-1, 0.86, 2, 0.2);
      hand(only(work, id => id !== "sat"), 11, 5).slice(0, 13).forEach((id, i) => { const [x, y] = [-0.8 + (i % 6) * 0.32 + 0.1 * Math.floor(i / 6), 0.7 - 0.27 * Math.floor(i / 6)]; id === "muoi" ? crystal(x, y, i) : put(id, x, y, i); });
      if (full) for (let i = 0; i < 8; i++) {
        const k = smooth((up * 9 - i) * 1.2);
        const [x0, y0] = [-0.66 + (i % 5) * 0.34, 0.4 - 0.27 * Math.floor(i / 5)];
        put("sat", mixUp(x0, i % 2 ? 0.48 + 0.12 * (i % 3) : -0.62 + 0.12 * (i % 3), k), mixUp(y0, -0.32 + 0.12 * Math.floor(i / 4), k), i + 3);
      }
    }
    for (const [x, c] of [[-0.78, "#df4a3f"], [0.28, "#3b6fd8"]]) { ctx.fillStyle = c; ctx.fillRect(x, -1.1, 0.5, 0.62); ctx.fillStyle = "#e9ecf4"; ctx.fillRect(x, -0.62, 0.5, 0.16); }
    return [...seen];
  }
  // the two heated tools: a liquid surface with vapour above it
  if (!a.liquids.length) { ctx.fillStyle = "#e9e4ee"; ctx.fillRect(-1, 0.8, 2, 0.3); bulk(work); return [...seen]; }
  const start = recipe(s);
  const share = clamp(((work.nuoc ?? 0) + (work.ethanol ?? 0)) / ((start.nuoc ?? 0) + (start.ethanol ?? 0)), 0, 1);
  const surface = 0.62 - 0.72 * share;
  bulk(work, surface, 1, 1, Math.round(12 + 18 * share));
  ctx.strokeStyle = "rgba(47,127,184,.7)"; ctx.lineWidth = 0.03; ctx.beginPath(); for (let x = -1; x <= 1.01; x += 0.1) ctx.lineTo(x, surface + 0.02 * Math.sin(x * 9 + t * 6)); ctx.stroke();
  if (s.flame && s._boiled) for (let i = 0; i < 13; i++) {
    const p = (i / 13 + flow * 0.5) % 1;
    const id = rnd(i, Math.floor(i / 13 + flow * 0.5)) < vapourShare(work) ? "ethanol" : "nuoc";
    put(id, rnd(i, 5) * 1.7 - 0.85 + 0.08 * Math.sin(p * 9 + i), mixUp(surface, -1.1, p), i);
  }
  return [...seen];
}

// ---------- drawing: the bench ----------
function streamDown(ctx, x, y0, y1, color, width, t) {
  if (y1 <= y0) return;
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + 0.04 * Math.sin(t * 20), y1); ctx.stroke();
}
function steam(ctx, x, y, t, k) {
  ctx.lineCap = "round";
  for (let i = 0; i < 8; i++) {
    const p = (t * 0.45 + i / 8) % 1;
    const [a, b, r] = [x + (rnd(i, 1) - 0.5) * 5 + Math.sin(t * 1.5 + i) * 0.6, y - p * 8, 1.5 + 2.2 * p];
    const q = ctx.createRadialGradient(a, b, 0, a, b, r);
    q.addColorStop(0, `rgba(255,255,255,${0.75 * k * Math.sin(Math.PI * p)})`); q.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = q; dot(ctx, a, b, r, r);
  }
}
const cm = (ctx, g, x, y, draw) => { ctx.save(); ctx.translate(g.cx + x * g.U, g.bench + y * g.U); ctx.scale(g.U, g.U); draw(ctx); ctx.restore(); };
const shadow = (ctx, g, x, r) => { ctx.fillStyle = "rgba(43,35,80,.22)"; dot(ctx, g.cx + x * g.U, g.bench + 0.1 * g.U, r * g.U, 0.42 * g.U); };

/** Things that stand still behind the hands: stand, burner, vessel and what is in it. */
function apparatus(ctx, s, g) {
  const t = s._clock ?? 0;
  const p = PLACE[s.tool];
  const drop = 1 - smooth(((s._clock ?? 9) - (s._popAt ?? -9)) * 3.2); // the tool settles on the bench
  const at = (x, y, draw) => cm(ctx, g, x, y - drop * 2.4, draw);
  const boil = s.flame && s._boiled ? 1 : 0;
  ctx.save(); ctx.globalAlpha = 1 - drop * 0.75;
  if (s.tool === "loc") { shadow(ctx, g, 6.3, 2.8); at(0, 0, c => stand(c, 6.4, -17.5, -14.6, 3.2)); at(...p.at, c => funnel(c, s.work, { t })); }
  if (s.tool === "co-can") {
    shadow(ctx, g, 0, 6.5);
    at(0, 0, c => { lamp(c, s.flame, t); legs(c); });
    at(...p.at, c => dish(c, s.work, { t, boil }));
    if (boil) cm(ctx, g, 0, -13, c => { steam(c, 0, 0, t, 1); if (s.work.dau > 0) for (let i = 0; i < 9; i++) { const q = (t * 1.3 + rnd(i, 1)) % 1; c.fillStyle = "#f3b52e"; dot(c, (rnd(i, 2) - 0.5) * 17 * q, -14 * q * (1 - q) * (0.5 + rnd(i, 3)) + 10 * q * q * q, 0.24, 0.24); } });
  }
  if (s.tool === "chiet") { shadow(ctx, g, 6.3, 2.8); at(0, 0, c => stand(c, 6.4, -19.5, -11, 1.2)); at(...p.at, c => separator(c, s.work, { t, settle: s.settle, tap: s.tap / 100 })); }
  if (s.tool === "nam-cham") {
    shadow(ctx, g, 0, 7.6);
    at(0, 0, c => { c.fillStyle = "#b8895a"; rr(c, -7, TRAY.box, 14, -TRAY.box, 0.3); c.fill(); c.fillStyle = "rgba(70,40,20,.28)"; c.fillRect(-7, TRAY.box / 2 - 0.08, 14, 0.16); for (const x of [-6.4, 5.4]) c.fillRect(x, TRAY.box, 1, -TRAY.box); });
    at(...p.at, c => { c.scale(TRAY.k, TRAY.k); tray(c, s, t); });
  }
  if (s.tool === "chung-cat") {
    shadow(ctx, g, p.at[0], 5);
    at(p.at[0], 0, c => hotplate(c, s.flame, t));
    at(0, 0, c => stand(c, 1.3, -11.4, -10.2, 1.3));
    const closed = begun(s) && !s._mv?.stream && !(s._mv?.jar.pose > 0.3) && !(s._mv?.out.pose > 0.3);
    at(...p.at, c => flask(c, s.work, { t, boil, hot: s.flame, temp: closed || !begun(s) && sum(s.jar) === 0 ? s.temp : null }));
  }
  if (s.spill.dau > 0.2) { ctx.fillStyle = "rgba(242,176,40,.9)"; for (let i = 0; i < Math.min(16, s.spill.dau * 1.6); i++) dot(ctx, g.cx + (rnd(i, 1) - 0.5) * 19 * g.U, g.bench + (rnd(i, 2) * 0.5 - 0.1) * g.U, (0.3 + 0.4 * rnd(i, 3)) * g.U, 0.16 * g.U); }
  ctx.restore();
}
/** Liquid on its way from the tool to the receiver. */
function flowing(ctx, s, g) {
  const f = s._stream;
  if (!f || s._clock - f.at > 0.12 || s._mv?.pouring === "out") return;
  const out = PLACE[s.tool].out;
  const level = -Math.max(fill("beaker", s.out).top, 0.15);
  const ids = Object.keys(f.ids).filter(id => LIQUID[id]);
  const color = f.ids.dau > 0 && !(f.ids.nuoc > f.ids.dau * 3) ? "#f3b52e" : liquidColor(f.ids, ids, 1.3);
  const y0 = { loc: -7.4, chiet: -7.7, "chung-cat": -7.2 }[s.tool];
  cm(ctx, g, out, 0, c => {
    if (s.tool === "chung-cat") for (let i = 0; i < 3; i++) { const q = (s._clock * 1.8 + i / 3) % 1; c.fillStyle = color; dot(c, 0, mixUp(y0, level, q * q), 0.17, 0.24); }
    else streamDown(c, 0, y0, level, color, clamp(f.rate / 26, 0.12, 0.42), s._clock);
  });
}
/** The beakers, wherever the hand or the pouring has taken them. */
function beakers(ctx, s, g, front) {
  const mv = s._mv;
  const t = s._clock ?? 0;
  for (const which of ["out", "jar"]) {
    if (which === "out" && (s.tool === "none" || PLACE[s.tool].out == null)) continue;
    const home = homeOf(s, g, which);
    const b = mv?.[which] ?? { ...home, tilt: 0, pose: 0 };
    const up = Math.hypot(b.x - home.x, b.y - home.y) > 2 || (b.pose ?? 0) > 0.02;
    if (up !== front) continue;
    if (!up) shadow(ctx, g, (home.x - g.cx) / g.U, 3.4);
    const pose = b.pose ?? 0;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.tilt);
    const lift = s._hover === which && !up && canPour(s, which) ? 1.03 : 1;
    ctx.scale(g.U * lift, g.U * lift); ctx.translate(-3 * pose, 8 * pose);
    beaker(ctx, s[which], { t, tilt: Math.abs(b.tilt) > 0.06 ? b.tilt : 0 });
    ctx.restore();
    if (mv?.stream === which) { // into the tool
      const top = { loc: -10 - fill("funnel", s.work).top, "co-can": -9.5 - fill("dish", s.work).top, chiet: -10.4 - fill("separator", s.work).top, "nam-cham": TRAY.floor + 0.6, "chung-cat": -11 }[s.tool];
      const a = analyse(s[which]);
      cm(ctx, g, 0, 0, c => {
        const x = (b.x - g.cx) / g.U + 0.35, y = (b.y - g.bench) / g.U + 0.2;
        if (a.liquids.length) streamDown(c, x, y, Math.max(y + 0.4, top), s[which].dau > 0 ? "#f0c867" : liquidColor(s[which], a.liquids, 1.3), 0.6, t);
        a.undissolved.forEach((id, k) => { for (let i = 0; i < 12; i++) { const q = (t * 3 + rnd(i, k + 1)) % 1; c.fillStyle = colorOf(id, i); dot(c, x + (rnd(i, 3) - 0.5) * (a.liquids.length ? 0.4 : 0.9 + 6 * q * (s.tool === "nam-cham" ? 1 : 0)), mixUp(y, Math.max(y + 0.4, top), q), 0.18, 0.16); } });
      });
    }
  }
}
/** What step 1 of the challenge has already given, kept beside the tent. */
function setAside(ctx, s, g) {
  if (!sum(s.aside)) return;
  const x = (g.lens.x - g.cx) / g.U;
  shadow(ctx, g, x, 3);
  if (s.aside.cat > 0 && !analyse(s.aside).liquids.length) cm(ctx, g, x, 0, c => { c.fillStyle = "#fffdf4"; poly(c, [[-3.4, -1.7], [3.4, -1.7], [2.1, 0], [-2.1, 0]]); c.fill(); c.strokeStyle = "#cbb98f"; c.lineWidth = 0.12; c.stroke(); for (let i = 0; i < 90; i++) { const q = rnd(i, 1) * 2 - 1; c.fillStyle = colorOf("cat", i); dot(c, q * 2.6, -1.6 - rnd(i, 2) * 1.7 * (1 - q * q), 0.2, 0.17); } });
  else cm(ctx, g, x, 0, c => { c.scale(0.72, 0.72); beaker(c, s.aside); });
}

function draw(ctx, s, view) {
  const old = s._g;
  const g = (s._g = geo(view));
  if (old && s._mv) refit(s, old, g);
  const t = s._clock ?? 0;
  const p = PLACE[s.tool];
  ctx.drawImage(backdrop(g, SKIES[s.sky] ? s.sky : "chieu"), 0, 0, g.w, g.h);
  flags(ctx, s, g);
  massBar(ctx, s, g);
  rack(ctx, s, g);
  const dragTool = s._drag?.kind === "tool" && s._drag.moved ? s._drag : null;
  if (s.tool === "none" || dragTool) { // where a tool goes
    const hot = dragTool && overTool({ tool: "none" }, g, dragTool);
    const [w, h] = [13 * g.U, 11 * g.U];
    ctx.save(); if (s.tool !== "none") ctx.globalAlpha = 0.75;
    ctx.strokeStyle = hot ? "#ffd65c" : "rgba(255,255,255,.85)"; ctx.fillStyle = hot ? "rgba(255,214,92,.3)" : "rgba(43,35,80,.16)"; ctx.lineWidth = g.small ? 2 : 3; ctx.setLineDash([10, 7]);
    rr(ctx, g.cx - w / 2, g.bench - h, w, h, 14); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
    if (s.tool === "none") {
      if (!hot) print(ctx, "Đặt dụng cụ", g.cx, g.bench - h * 0.62, { size: g.small ? 11 : 17, weight: 800, align: "center", color: "#fff", max: w - 10 });
      if (!hot) print(ctx, "vào đây", g.cx, g.bench - h * 0.62 + (g.small ? 14 : 22), { size: g.small ? 11 : 17, weight: 800, align: "center", color: "#fff" });
      const y = g.bench - h * 0.24 + 4 * Math.sin(t * 4);
      ctx.fillStyle = "#ffd65c"; poly(ctx, [[g.cx - 9, y], [g.cx + 9, y], [g.cx, y - 13]]); ctx.fill();
    }
  }
  setAside(ctx, s, g);
  beakers(ctx, s, g, false);
  if (p) {
    apparatus(ctx, s, g);
    flowing(ctx, s, g);
  }
  lensLine(ctx, s, g);
  // grams beside or under each vessel
  const jarX = g.cx + JAR_X * g.U;
  const right = g.lens.x - g.lens.r - 2;
  if (sum(s.jar) > 0.05 || !s.done) card(ctx, g, s.jar, jarX, g.chips, { title: "cốc hỗn hợp" });
  if (sum(s.aside) > 0) card(ctx, g, s.aside, g.lens.x, g.chips);
  if (p) {
    if (p.out != null) card(ctx, g, s.out, g.cx + p.out * g.U, g.chips, { title: "cốc hứng" });
    if (s.tool === "chiet" && sum(s.work) > 0 && layers(s.work).length > 1 && s.settle > 0.8) {
      const f = fill("separator", s.work);
      const at = f.levels.map(l => g.bench + (p.at[1] - (l.from + l.to) / 2) * g.U);
      const gap = g.fs * 1.7;
      if (at[0] - at[1] < gap) at[0] = at[1] + gap;
      f.levels.forEach((l, i) => card(ctx, g, Object.fromEntries(l.ids.map(id => [id, s.work[id]])), g.cx + p.note[0] * g.U, at[i] - g.fs * 0.8, { align: "left", max: right }));
    } else if (sum(s.work) > 0) {
      const under = s.tool === "nam-cham" || s.tool === "chung-cat";
      card(ctx, g, s.work, g.cx + p.note[0] * g.U, under ? g.chips : g.bench + p.note[1] * g.U, under ? {} : { align: "left", max: right });
    }
    if (s.tool === "chung-cat" && (s.flame || s.temp > 30)) {
      const [x, y, size] = [g.cx - 4.4 * g.U, g.bench - 17.6 * g.U, g.small ? 11 : 17];
      ctx.fillStyle = s.temp > 90 ? RED : INK; rr(ctx, x, y - size * 0.75, size * 3.5, size * 1.5, size * 0.5); ctx.fill();
      print(ctx, `${fmt(s.temp, 0)} °C`, x + size * 1.75, y + 0.5, { size, weight: 800, color: "#fff", align: "center" });
    }
    if (s.tool === "chung-cat" && percent(s.out) > 0 && sum(s.out) > 1) {
      const text = `${fmt(percent(s.out), 0)}% rượu`;
      setFont(ctx, g.small ? 10 : 15, 800); const w = ctx.measureText(text).width + 12;
      ctx.fillStyle = percent(s.out) >= RICH.percent ? GREEN : RED; rr(ctx, g.cx + p.out * g.U - w / 2, g.bench - 5.4 * g.U, w, g.small ? 15 : 24, 8); ctx.fill();
      print(ctx, text, g.cx + p.out * g.U, g.bench - 5.4 * g.U + (g.small ? 7.5 : 12), { size: g.small ? 10 : 15, weight: 800, align: "center", color: "#fff" });
    }
  }
  lens(ctx, s, g);
  // what to touch next
  const idle = !s._drag && !s._auto && !s.done;
  if (idle && p) {
    if (sum(s.jar) > 0 && !s.flame && s.tap === 0 && !(s.tool === "loc" && begun(s) && analyse(s.work).liquids.length)) {
      const [a, b] = [{ x: jarX, y: g.bench - 8.6 * g.U }, px(g, p.mouth[0] - 1.6, p.mouth[1] - 1.2)];
      const m = { x: (a.x + b.x) / 2 - 1.5 * g.U, y: Math.min(a.y, b.y) - 0.5 * g.U };
      ctx.strokeStyle = "#fff"; ctx.lineWidth = g.small ? 2 : 3; ctx.setLineDash([6, 7]); ctx.lineDashOffset = -t * 26;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(m.x, m.y, b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
      const an = Math.atan2(b.y - m.y, b.x - m.x), z = g.small ? 7 : 12;
      ctx.fillStyle = "#fff"; poly(ctx, [[b.x + Math.cos(an) * z, b.y + Math.sin(an) * z], [b.x + Math.cos(an + 2.4) * z, b.y + Math.sin(an + 2.4) * z], [b.x + Math.cos(an - 2.4) * z, b.y + Math.sin(an - 2.4) * z]]); ctx.fill();
    } else if (canPour(s, "out") && (s.tool === "chiet" ? s.out.dau > TOLERANCE : sum(s.out) > RICH.grams && percent(s.out) < RICH.percent)) pulse(ctx, g.cx + p.out * g.U, g.bench - 4 * g.U, 5 * g.U, t);
    else if (p.fire && !s.flame && sum(s.work) > 0 && !s._refused) { const q = px(g, ...p.fire); pulse(ctx, q.x, q.y, 3.4 * g.U, t); }
    else if (s.tool === "chiet" && s.settle === 1 && s.tap === 0) { const q = px(g, 1, p.tap[1]); pulse(ctx, q.x, q.y, 2.6 * g.U, t); }
    else if (s.tool === "nam-cham" && sum(s.work) > 0 && s._autoSweep == null) { const q = px(g, s._mag?.x ?? 0, (s._mag?.y ?? 0) - 2.6); pulse(ctx, q.x, q.y, 4 * g.U, t); }
  }
  if (s.tool === "nam-cham") {
    const m = s._mag ?? { x: MAGNET_REST[0], y: MAGNET_REST[1] };
    if (m.x > 10 && m.y > -4 && !(s._drag?.kind === "magnet")) cm(ctx, g, MAGNET_REST[0], 0, c => { c.fillStyle = "#8f6a45"; rr(c, -3.1, -2.3, 6.2, 2.3, 0.4); c.fill(); });
    cm(ctx, g, 0, 0, c => { for (const q of s._specks ?? []) { c.fillStyle = GRAIN.sat[0]; dot(c, mixUp(q.x, m.x + (q.x > m.x ? 1.9 : -1.9), smooth(q.t)), mixUp(q.y, m.y + 0.6, q.t * q.t), 0.2, 0.16); } });
    cm(ctx, g, m.x, m.y + 0.6, c => { c.scale(1.15, 1.15); magnet(c, s.out.sat ?? 0); });
    if (s.out.sat > 0.05) card(ctx, g, s.out, g.cx + m.x * g.U, g.bench + (m.y - 7.4) * g.U - g.fs * 1.4, { max: right });
  }
  if (s._match != null && p?.fire) { // the grown-up's hand
    const k = Math.sin(Math.PI * smooth(s._match));
    cm(ctx, g, p.fire[0] + 1 + (1 - k) * 12, p.fire[1] - (s.tool === "co-can" ? 2.4 : -0.6), c => { c.fillStyle = "#f07f3c"; rr(c, 3.4, 0, 12, 2.6, 0.8); c.fill(); c.fillStyle = "#f3c19c"; dot(c, 3.1, 1.2, 1.5, 1.2); if (s.tool === "co-can") { c.strokeStyle = "#8a5a2b"; c.lineWidth = 0.24; c.beginPath(); c.moveTo(2, 0.8); c.lineTo(0.1, 0); c.stroke(); c.fillStyle = "#ffb03a"; dot(c, 0, -0.3, 0.35, 0.6); } });
  }
  if (s._party != null && s._party < 3) for (let i = 0; i < 44; i++) {
    const q = s._party;
    ctx.save(); ctx.globalAlpha = clamp(3 - q, 0, 1);
    ctx.translate(rnd(i, 1) * g.w + Math.sin(q * 3 + i) * 12, -20 + (q * (0.4 + 0.5 * rnd(i, 2)) - 0.25 * rnd(i, 3)) * g.h);
    ctx.rotate(q * 4 + i);
    if (i % 4 === 0) star(ctx, 0, 0, g.small ? 5 : 9); else { ctx.fillStyle = ["#ff7a59", "#ffd65c", "#38c1b3", "#b48cff"][i % 4]; const z = g.small ? 3 : 5; ctx.fillRect(-z, -z * 0.6, z * 2, z * 1.2); }
    ctx.restore();
  }
  if (isChallenge(s)) { // how many of the two tools have been used
    const [w, h] = g.small ? [74, 15] : [134, 26];
    const [x, y] = [g.small ? 5 : 16, g.top + (g.small ? 21 : 10)]; // clear of the tag under the speech bubble
    ctx.fillStyle = "rgba(43,35,80,.82)"; rr(ctx, x, y, w, h, h / 2); ctx.fill();
    print(ctx, `Dụng cụ ${s.tool === "none" ? 0 : stepNo(s)}/2`, x + w / 2, y + h / 2 + 0.5, { size: g.small ? 10 : 15, weight: 800, align: "center", color: "#ffe08a" });
  }
  bubble(ctx, s, g);
  for (const b of pills(s, g)) {
    const lift = s._hover === b.id ? 1 : 0;
    ctx.fillStyle = "rgba(20,10,50,.25)"; rr(ctx, b.x, b.y + 2, b.w, b.h, b.h / 2); ctx.fill();
    ctx.fillStyle = b.on || b.main ? (b.main ? GREEN : "#5a3fb0") : "#fff"; rr(ctx, b.x, b.y - lift, b.w, b.h, b.h / 2); ctx.fill();
    ctx.strokeStyle = b.main ? "#0c5f42" : "#5a3fb0"; ctx.lineWidth = g.small ? 1.4 : 2; ctx.stroke();
    print(ctx, b.on ? `✓ ${b.text}` : b.main ? `${b.text} →` : b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.5 - lift, { size: g.small ? 11.5 : 15, weight: 800, align: "center", max: b.w - 12, color: b.on || b.main ? "#fff" : "#4a3398" });
  }
  beakers(ctx, s, g, true);
  if (dragTool) { ctx.save(); ctx.globalAlpha = 0.95; toolIcon(ctx, dragTool.id, dragTool.x, dragTool.y + 5 * g.U, 15 * g.U, 12 * g.U); ctx.restore(); }
  print(ctx, g.small ? "Hình, màu và số hạt là minh hoạ · thời gian tua nhanh" : "Hình, màu sắc và số hạt trong kính lúp chỉ để minh hoạ, không theo tỉ lệ. Thời gian được tua nhanh.", g.w / 2, g.h - g.foot / 2, { size: g.small ? 9 : 11.5, weight: 500, align: "center", color: "#d8f0ee", max: g.w - 10 });
}

// ---------- pointer ----------
function hit(s, g, p) {
  const b = pills(s, g).find(q => inBox(q, p, 3));
  if (b) return { kind: "pill", id: b.id };
  const flag = JOBS.findIndex((_, k) => inBox(flagOf(g, k), p, g.small ? 2 : 5));
  if (flag >= 0) return { kind: "flag", id: JOBS[flag].id };
  const tool = METHODS.findIndex((_, k) => inBox(slotOf(g, k), p, 2));
  if (tool >= 0) return { kind: "tool", id: METHODS[tool].id };
  if (Math.hypot(p.x - g.lens.x, p.y - g.lens.y) < g.lens.r + 4) return { kind: "lens" };
  const c = { x: (p.x - g.cx) / g.U, y: (p.y - g.bench) / g.U };
  const at = PLACE[s.tool];
  if (s.tool === "nam-cham") { const m = s._mag ?? { x: MAGNET_REST[0], y: MAGNET_REST[1] }; if (Math.abs(c.x - m.x) < 4 && c.y > m.y - 7 && c.y < m.y + 2) return { kind: "magnet" }; }
  if (at?.tap && Math.hypot((c.x - 1) * 0.8, c.y - at.tap[1]) < Math.max(2.4, 20 / g.U)) return { kind: "tap" };
  if (at?.fire && Math.abs(c.x - at.fire[0]) < 4.6 && c.y > (s.tool === "co-can" ? -8.6 : -2.8) && c.y < 0.8) return { kind: "fire" };
  if (Math.abs(c.x - JAR_X) < 4 && c.y > -9.5 && p.y < g.bar.y) return sum(s.jar) > 0 ? { kind: "jar" } : null;
  if (at?.out != null && Math.abs(c.x - at.out) < 3.8 && c.y > -8.4 && p.y < g.bar.y) return canPourBack(s) ? { kind: "out" } : { kind: "look", id: "out" };
  if (at && Math.abs(c.x - at.at[0]) < 6 && c.y > at.mouth[1] - 1 && c.y < 0.5) return { kind: "look", id: "work" };
  return null;
}
function lookNear(s, g, p) { // the magnifier jumps to whatever is nearest to the finger
  const spots = ["jar", "work", ...(PLACE[s.tool]?.out != null || s.out.sat > 0 ? ["out"] : [])].filter(q => q !== "work" || s.tool !== "none");
  return spots.map(q => { const a = spotOf(s, g, q); return [Math.hypot(a.x - p.x, a.y - p.y), q]; }).sort((a, b) => a[0] - b[0])[0][1];
}
const look = (s, api, id) => { if (s.focus === id) return; touch(s); s.focus = id; api.sync(); api.emit("param", { key: "focus", value: id }, "param"); };

const sceneTool = s => s.tool !== "none";
const has = key => s => Object.values(jobOf(s.mix).parts).includes(key);
const remix = { onChange: s => { newBatch(s); forget(s); touch(s); } };
const amount = (key, label, more = {}) => ({ type: "slider", key, label, ...AMOUNTS[key], unit: "g", digits: 0, visible: has(key), ...remix, ...more });

mount({
  slug: "tach-chat",
  version: "1.0.0",
  title: "Tách chất ra khỏi hỗn hợp",
  hint: "Kéo dụng cụ lên bàn, kéo cốc hỗn hợp tới để đổ vào. Chạm vào đèn, vặn khoá, rà nam châm. Kéo kính lúp để xem các hạt.",
  initialState,
  sanitize,
  transport: false,
  step: tick,
  draw,
  controls: [
    { type: "select", key: "mix", label: "Việc cần làm", options: JOBS.map(j => ({ value: j.id, label: `${j.id === "cat-muoi-nuoc" ? "Thử thách: " : ""}${j.name}` })), onChange: (s, api) => pickJob(s, api, s.mix) },
    { type: "select", key: "tool", label: "Dụng cụ trên bàn", options: [{ value: "none", label: "(chưa chọn)" }, ...METHODS.map(m => ({ value: m.id, label: m.tool }))], onChange: (s, api) => { const id = s.tool; s.tool = s._tool ?? s.tool; pickTool(s, api, id); } },
    { type: "select", key: "guess", label: "Em đoán: cách này có được không?", options: [{ value: "none", label: "(chưa đoán)" }, { value: "yes", label: "Được" }, { value: "no", label: "Không được" }], visible: s => !isChallenge(s), disabled: s => !sceneTool(s) || begun(s) || s.done, onChange: touch },
    { type: "button", label: "Đổ hỗn hợp vào dụng cụ", primary: true, action: (s, api) => pourAll(s, api, "jar"), disabled: s => !canPour(s, "jar") },
    { type: "button", label: "Nhờ cô Lam bật hoặc tắt lửa", action: heat, visible: s => s.tool === "co-can" || s.tool === "chung-cat" },
    { type: "slider", key: "tap", label: "Khoá phễu chiết", min: 0, max: 100, step: 5, format: v => (v ? `mở ${fmt(v, 0)}%` : "đóng"), visible: s => s.tool === "chiet", disabled: s => s.done && s.mix === "dau-nuoc", onChange: touch },
    { type: "button", label: "Rà nam châm qua lại một lượt", action: sweepOnce, visible: s => s.tool === "nam-cham" },
    { type: "button", label: "Đổ cốc hứng trở lại dụng cụ", action: (s, api) => pourAll(s, api, "out"), visible: s => s.tool === "chiet" || s.tool === "chung-cat", disabled: s => !canPour(s, "out") },
    { type: "button", label: "Làm lại từ đầu với hỗn hợp mới", action: again },
    { type: "select", key: "focus", label: "Kính lúp soi vào", options: [{ value: "auto", label: "Tự theo việc đang làm" }, { value: "jar", label: "Cốc hỗn hợp" }, { value: "work", label: "Dụng cụ" }, { value: "out", label: "Cốc hứng hoặc nam châm" }], onChange: touch },
    {
      type: "custom",
      render(box, api) {
        const p = document.createElement("p");
        p.className = "hint";
        p.setAttribute("aria-live", "polite");
        p.style.margin = "0";
        box.append(p);
        return () => {
          const s = api.state;
          const say = s._note ?? coach(s);
          const fact = s.done && gets(s) ? ` Trong đời sống: ${jobOf(s.mix).fact}` : "";
          const text = `Cô Lam: ${say.head} ${say.sub}${say.tag ? ` ${say.tag}.` : ""}${fact}`;
          if (p.textContent !== text) p.textContent = text;
        };
      },
    },
    { type: "heading", label: "Tự pha hỗn hợp" },
    amount("gCat", "Cát"), amount("gMuoi", "Muối"), amount("gDau", "Dầu"), amount("gSat", "Bột sắt"), amount("gLuuhuynh", "Bột lưu huỳnh"),
    amount("gRuou", "Rượu trong 100 g hỗn hợp"), amount("gNuoc", "Nước"),
    { type: "select", key: "sky", label: "Giờ trong ngày", options: Object.entries(SKIES).map(([value, label]) => ({ value, label })) },
  ],
  readouts: [
    { label: "Hỗn hợp lúc đầu", value: s => `${fmt(sum(recipe(s)), 0)} g` },
    { label: "Bây giờ, kể cả phần bay hơi", value: s => `${fmt(totalNow(s), 1)} g` },
    { label: "Trong cốc hứng", value: s => (s.tool === "nam-cham" ? "–" : listOf(s.out) || "trống") },
    { label: "Bay vào không khí", value: s => `${fmt(sum(s.air), 1)} g` },
  ],
  pointer: {
    down(p, s, api, view) {
      const g = geo(view);
      const h = hit(s, g, p);
      if (!h) return false;
      s._drag = { ...h, sx: p.x, sy: p.y, x: p.x, y: p.y, moved: false };
      if (h.kind === "magnet") { const m = (s._mag ??= { x: MAGNET_REST[0], y: MAGNET_REST[1] }); Object.assign(s._drag, { ox: g.cx + m.x * g.U - p.x, oy: g.bench + m.y * g.U - p.y }); }
      if (h.kind === "tap") s._drag.tap = s.tap;
      s._hover = null;
      return true;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      const g = geo(view);
      Object.assign(d, { x: p.x, y: p.y });
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 6) { d.moved = true; touch(s); }
      if (!d.moved) return;
      if (d.kind === "tap") { s.tap = Math.round(clamp(d.tap + ((p.y - d.sy) - (p.x - d.sx) * 0.4) / Math.max(38, 3.4 * g.U), 0, 1) * 20) * 5; }
      if (d.kind === "lens") { const id = lookNear(s, g, p); if (id !== s.focus) s.focus = id; }
    },
    up(p, s, api, view) {
      const d = s._drag;
      s._drag = null;
      if (!d) return;
      const g = geo(view);
      if (d.kind === "pill" && !d.moved) {
        if (d.id === "again") again(s, api);
        else if (d.id === "next") nextJob(s, api);
        else guess(s, api, d.id === "guess-yes" ? "yes" : "no");
      } else if (d.kind === "flag" && !d.moved) pickJob(s, api, d.id, true);
      else if (d.kind === "tool") {
        if (!d.moved || overTool({ tool: "none" }, g, p)) pickTool(s, api, d.id, true);
        else note(s, "Dụng cụ rơi ngoài bàn rồi.", "Kéo nó vào giữa bàn, hoặc chạm vào nó là được.");
      } else if (d.kind === "jar" || d.kind === "out") {
        if (!d.moved) pourAll(s, api, d.kind);
        else if (s.tool === "none") note(s, "Chưa có dụng cụ nào trên bàn.", "Kéo một dụng cụ ở dưới lên bàn trước đã.");
        else if (s.flame || s.tap > 0) pourAll(s, api, d.kind); // says why not
        else if (!overTool(s, g, p) && !begun(s)) note(s, "Chưa đổ được gì.", "Giữ cốc ngay trên miệng dụng cụ thì hỗn hợp mới chảy vào.");
      } else if (d.kind === "fire") heat(s, api);
      else if (d.kind === "tap") {
        if (!d.moved) { touch(s); s.tap = s.tap > 0 ? 0 : 100; }
        api.sync();
        api.emit("param", { key: "tap", value: s.tap }, "param");
      } else if (d.kind === "look" && !d.moved) look(s, api, d.id);
      else if (d.kind === "lens") {
        if (d.moved) { api.sync(); api.emit("param", { key: "focus", value: s.focus }, "param"); } else look(s, api, "auto");
      }
    },
    hover(p, s, api, view) {
      const h = hit(s, geo(view), p);
      s._hover = !h ? null : h.kind === "pill" ? h.id : h.id ? `${h.kind}-${h.id}` : h.kind;
      const canvas = document.querySelector("canvas");
      if (canvas) canvas.style.cursor = !h ? "default" : ["tool", "jar", "out", "magnet", "tap", "lens"].includes(h.kind) ? "grab" : "pointer";
    },
  },
});
