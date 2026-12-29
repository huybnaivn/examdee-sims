import { mount, clamp } from "../../kit/v1/kit.js";
import {
  MEDALS,
  ELEMENTS, SYMBOLS, THRESHOLDS, JOBS, JOB_IDS, GIVE_ORDERS, SHARE_ORDERS, MAX_IONS, OWN, RULER_MAX, NEIGHBOURS, HEAT, WATERS, SAMPLES, initialState,
  sanitize, startJob, giveOrder, shareOrder, giveTable, shareTable, bondFor, structure, pretty, two, ionText, chargeText, nameOf, typeWords, give,
  takeBack, passOn, addIon, removeIon, tryShare, tryBack, share, unshare, addPartner, removePartner, tryGive, piece, markMade, nextOrder, orderLabel,
  medalOf, hungAs, hang, setOwn, pairShift, deltaText, placed, putIon, hitGrain, latticeCharge, grainText, warm, waterPhase, saltPhase, waterBonds,
  sampleOf, tested, takeCup, conducts, question, answer, revealed, isWon, markDone, talk, verdict, actions, footnote, facts, TYPES, BOND_NAMES,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
// a jeweller's workshop in the morning: teal wall, plum velvet, brass, walnut, cream paper
const INK = "#2a1c38", CREAM = "#fff8ea", BRASS = "#e2b352", BRASS_D = "#8a5f1c", GOOD = "#1b7046", WARN = "#a63a17", SOFT = "#66586f";
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const handed = s => [...s.given].filter(c => c !== "-").length; // electrons that now sit on a non-metal
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const inside = (p, r, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const centred = (x, y, w, h) => ({ x: x - w / 2, y: y - h / 2, w, h });

// each element keeps one enamel everywhere: light, dark, ink of its letters
const SKIN = {
  H: ["#ffffff", "#b7c2d6", "#2b2f45"], C: ["#737a8a", "#2c303a", "#ffffff"], N: ["#86a4f5", "#3350b5", "#ffffff"], O: ["#f58a78", "#b92c22", "#ffffff"], F: ["#e2f08c", "#8fab27", "#2c3608"],
  Cl: ["#86dca0", "#1d7f46", "#ffffff"], Na: ["#ffdf86", "#d48f17", "#43290a"], Mg: ["#8fe0d6", "#1f7f79", "#ffffff"], Al: ["#dde5ee", "#76869a", "#1e2a38"], K: ["#f9b3ca", "#b83a69", "#ffffff"], Ca: ["#bfe5f5", "#3b82a6", "#ffffff"],
};

// ---------- drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), r); };
const disc = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); ctx.fill(); };
const poly = (ctx, ...p) => { ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); };
const line = (ctx, color, width, ...p) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(p[0], p[1]); if (p.length === 6) ctx.quadraticCurveTo(...p.slice(2)); else for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke(); };
const track = (ctx, color, width, ...p) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round"; ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke(); };
const down = (ctx, y0, y1, ...c) => { const g = ctx.createLinearGradient(0, y0, 0, y1); c.forEach((v, i) => g.addColorStop(i / (c.length - 1), v)); return g; };
const ball = (ctx, x, y, r, ...c) => { const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.08, x, y, r); c.forEach((v, i) => g.addColorStop(i / (c.length - 1), v)); return g; };
const shadow = (ctx, blur, y, draw, color = "rgba(20,8,26,.45)") => { ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetY = y; draw(); ctx.restore(); };
const at = (ctx, x, y, k, draw, rot = 0) => { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(k, k); draw(); ctx.restore(); };
const measure = (ctx, text, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(text).width; };
function txt(ctx, text, x, y, { size = 14, weight = 600, color = INK, align = "left", halo, maxW } = {}) {
  if (maxW) { const w = measure(ctx, text, size, weight); if (w > maxW) size *= maxW / w; }
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "middle";
  if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = Math.max(2.5, size * 0.3); ctx.lineJoin = "round"; ctx.strokeText(text, x, y); }
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
const wraps = new Map();
/** Text in a box, set smaller until it fits, centred in height. */
function block(ctx, text, x, y, w, h, { size = 16, min = 8.5, weight = 600, color = INK, lh = 1.27, align = "left" } = {}) {
  text = text.replace(/(\d) (?=(°C|cặp|electron|viên|ion|H|Cl|O|Na|Mg|Al)(?!\p{L}))/gu, "$1\u00a0").replace(/ ([:=×+]) /g, "\u00a0$1\u00a0");
  const key = `${text}|${w}|${h}|${size}|${weight}`;
  let hit = wraps.get(key);
  if (!hit) {
    let lines, fs = size;
    for (; ; fs -= 0.5) {
      ctx.font = `${weight} ${fs}px ${FONT}`; lines = [""];
      for (const word of text.split(" ")) { const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word; if (ctx.measureText(next).width > w && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next; }
      if ((lines.length * fs * lh <= h && lines.every(l => ctx.measureText(l).width <= w)) || fs <= min) break;
    }
    if (wraps.size > 300) wraps.clear();
    wraps.set(key, hit = { lines, fs });
  }
  const step = hit.fs * lh, y0 = y + (h - step * hit.lines.length) / 2 + step / 2;
  hit.lines.forEach((l, i) => txt(ctx, l, align === "center" ? x + w / 2 : x, y0 + i * step, { size: hit.fs, weight, color, align }));
}
function pill(ctx, text, x, y, { size = 12, color = INK, bg = CREAM, edge, lo = -1e9, hi = 1e9, weight = 700 } = {}) {
  const w = measure(ctx, text, size, weight) + size * 1.1, h = size * 1.6, cx = clamp(x, lo + w / 2, Math.max(lo + w / 2, hi - w / 2));
  ctx.fillStyle = bg; rr(ctx, cx - w / 2, y - h / 2, w, h, h / 2.4); ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = size > 11 ? 1.6 : 1; ctx.stroke(); }
  txt(ctx, text, cx, y + size * 0.05, { size, weight, color, align: "center" });
}
const stage = () => document.querySelector("canvas");
const sheets = new Map();
/** Heavy drawing that does not move, painted once per size. */
function sheet(ctx, key, w, h, k, paint) {
  const px = k * (window.devicePixelRatio || 1), id = `${key}|${Math.round(w)}|${Math.round(h)}|${px.toFixed(3)}`;
  let c = sheets.get(id);
  if (!c) {
    if (sheets.size > 24) sheets.clear();
    c = document.createElement("canvas"); c.width = Math.ceil(w * px); c.height = Math.ceil(h * px);
    const q = c.getContext("2d"); q.scale(px, px); paint(q); sheets.set(id, c);
  }
  ctx.drawImage(c, 0, 0, w, h);
}

// ---------- layout ----------
// A virtual stage of at least 880 × 750 (large) or 360 × 385 (small), scaled to the real one.
function geo(view) {
  const small = view.w < 640 || view.h < 500, [W, H] = small ? [360, 385] : [880, 750];
  const k = Math.min(view.w / W, view.h / H), w = view.w / k, h = view.h / k;
  const foot = small ? 13 : 24, top = small ? 121 : 196, box = small ? { w: 360, h: 251 } : { w: 880, h: 530 };
  return { small, k, w, h, foot, top, sw: box.w, sh: box.h, ox: (w - box.w) / 2, oy: top + Math.max(0, h - foot - top - box.h) * 0.5,
    bubble: small ? { x: 4, y: 37, w: w - 8, h: 82 } : { x: 12, y: 72, w: w - 24, h: 118 } };
}
const pick = (g, big, small) => (g.small ? small : big);
const BOARD = g => pick(g, { x: 14, y: 2, w: 852, h: 406 }, { x: 4, y: 1, w: 352, h: 187 });
const TRAY = g => pick(g, { m: { x: 14, y: 418, w: 206, h: 106 }, x: { x: 660, y: 418, w: 206, h: 106 }, card: { x: 232, y: 418, w: 416, h: 106 } }, { m: { x: 4, y: 193, w: 88, h: 56 }, x: { x: 268, y: 193, w: 88, h: 56 }, card: { x: 96, y: 193, w: 168, h: 56 } });
const RULER = g => pick(g,
  { view: { x: 28, y: 14, w: 824, h: 128 }, bar: { x: 50, y: 178, w: 780, h: 34 }, boxes: [0, 1, 2].map(i => ({ x: 28 + i * 278, y: 236, w: 268, h: 160 })), tray: { x: 14, y: 418, w: 852, h: 106 } },
  { view: { x: 9, y: 3, w: 342, h: 53 }, bar: { x: 18, y: 78, w: 324, h: 12 }, boxes: [0, 1, 2].map(i => ({ x: 8 + i * 115.5, y: 102, w: 113, h: 82 })), tray: { x: 4, y: 193, w: 352, h: 56 } });
const SALT = g => pick(g, { c: { x: 440, y: 204 }, u: 128, block: { x: 400, y: 214, u: 50 }, hammer: { x: 760, y: 130, k: 1 }, bowls: TRAY(g) }, { c: { x: 180, y: 94 }, u: 58, block: { x: 160, y: 98, u: 23 }, hammer: { x: 314, y: 60, k: 0.5 }, bowls: TRAY(g) });
const MELT = g => pick(g, { lens: [{ x: 196, y: 132 }, { x: 684, y: 132 }], R: 122, dish: [{ x: 196, y: 440 }, { x: 684, y: 440 }], k: 1.35, tube: { x: 440, y0: 452, y1: 54 } }, { lens: [{ x: 74, y: 62 }, { x: 286, y: 62 }], R: 58, dish: [{ x: 74, y: 202 }, { x: 286, y: 202 }], k: 0.66, tube: { x: 180, y0: 216, y1: 25 } });
const LAMP = g => pick(g, { stand: { x: 300, y: 330, k: 1 }, bulb: { x: 116, y: 116, k: 1 }, lens: { x: 664, y: 178, R: 150 }, shelf: { x: 14, y: 400, w: 852, h: 124 } }, { stand: { x: 130, y: 162, k: 0.52 }, bulb: { x: 44, y: 58, k: 0.52 }, lens: { x: 278, y: 86, R: 74 }, shelf: { x: 4, y: 186, w: 352, h: 63 } });

const tabsOf = g => { const w = (g.w - (g.small ? 4 : 16)) / JOB_IDS.length; return JOB_IDS.map((id, i) => ({ id, x: (g.small ? 2 : 8) + i * w, y: g.small ? 2 : 8, w, h: g.small ? 32 : 54 })); };
/** The row of buttons in the speech bubble: the answers of an open question, or what can be done now. */
function buttonsOf(ctx, s, g) {
  const q = question(s), list = q ? q.options.map(o => ({ id: `say-${o.value}`, label: o.label, answer: true })) : actions(s);
  if (!list.length) return [];
  const { small, bubble: b } = g, x0 = b.x + (small ? 50 : 118), room = b.x + b.w - (small ? 6 : 16) - x0, gap = small ? 5 : 12, size = small ? 11.5 : 16.5, h = small ? 27 : 38;
  let widths = list.map(o => Math.max(measure(ctx, o.label, size, 700) + (small ? 16 : 36), small ? 54 : 110));
  const sum = widths.reduce((n, v) => n + v, 0) + gap * (list.length - 1);
  if (sum > room) widths = widths.map(v => (v * (room - gap * (list.length - 1))) / (sum - gap * (list.length - 1)));
  let x = x0;
  return list.map((o, i) => { const r = { ...o, x, y: b.y + b.h - h - (small ? 5 : 10), w: widths[i], h, size }; x += widths[i] + gap; return r; });
}
const scenePoint = (g, p) => ({ x: p.x / g.k - g.ox, y: p.y / g.k - g.oy });
const stagePoint = (g, p) => ({ x: p.x / g.k, y: p.y / g.k });

// ---------- transient things ----------
const tellKey = (s, q) => `${s.job}|${s.job === "give" ? s.give : s.job === "share" ? s.share : ""}|${q}`;
const wholeKey = s => { const p = isWon(s) ? piece(s) : null; return p ? `${p.id}x${p.times}` : ""; };
/** A state from the host (or a reset) shows its end position at once and reports nothing. */
function wake(s) {
  if (s._ui) return s._ui;
  s._ui = { clock: 0, atoms: {}, pearls: {}, map: null, told: new Set(revealed(s).map(r => tellKey(s, r.q))), whole: wholeKey(s), nudge: 0, party: 0, swing: 0, drag: null, trial: null, fly: null, seen: s.seen,
    pose: { split: s.split ? 1 : 0, lamp: 0, shift: 0, needle: 0, grow: placed(s) === NEIGHBOURS && s.g2 !== "none" ? 1 : 0, open: 0 } };
  return s._ui;
}
function restage(s) {
  const ui = wake(s);
  Object.assign(ui, { atoms: {}, pearls: {}, map: null, drag: null, trial: null, fly: null, nudge: 0, party: 0, swing: 0, whole: wholeKey(s), seen: s.seen, press: null });
  Object.assign(ui.pose, { split: 0, lamp: 0, grow: 0, open: 0, shift: 0 });
}

// ---------- what the learner does: scene and panel both come through here ----------
function act(s, api, id) {
  const ui = wake(s), no = JOBS[s.job].no, [verb, p, q] = id.split("-"), P = Number(p), Q = Number(q);
  const refuse = () => { ui.nudge = 1; api.sync(); return false; };
  ui.trial = null;
  if (verb === "say") {
    const cup = s.cup, open = answer(s, p);
    if (!open) return refuse();
    api.emit("guessed", { job: no, question: open.n, choice: open.options.findIndex(o => o.value === p) + 1 }, "action");
    if (s.job === "lamp") { ui.pose.open = 0; api.emit("lamp-tested", { sample: cup + 1, guess: P, conducts: conducts(SAMPLES[cup]) ? 1 : 0, correct: conducts(SAMPLES[cup]) === (P === 1) ? 1 : 0 }, "result"); }
  } else if (verb === "next") return begin(s, api, JOB_IDS[(JOB_IDS.indexOf(s.job) + 1) % JOB_IDS.length]);
  else if (verb === "again") return begin(s, api, s.job);
  else if (verb === "order") {
    const next = nextOrder(s);
    s[s.job] = next; startJob(s, s.job); restage(s); api.sync();
    api.emit("param", { key: s.job, value: next }, "param");
    return true;
  }
  // 1. handing over
  else if (verb === "give") { if (!give(s, P, Q)) return refuse(); api.emit("electron-moved", { job: 1, way: 1, count: handed(s) }, "action"); }
  else if (verb === "back") { if (!takeBack(s, P, Q)) return refuse(); api.emit("electron-moved", { job: 1, way: 3, count: handed(s) }, "action"); }
  else if (verb === "pass") { if (!passOn(s, P, Q)) return refuse(); api.emit("electron-moved", { job: 1, way: 1, count: handed(s) }, "action"); }
  else if (verb === "add") { if (!addIon(s, p)) return refuse(); api.emit("atoms-changed", { job: 1, first: s.nM, second: s.nX }, "action"); }
  else if (verb === "rem") { if (!removeIon(s, p, q === undefined ? undefined : Q)) return refuse(); ui.atoms = {}; ui.pearls = {}; api.emit("atoms-changed", { job: 1, first: s.nM, second: s.nX }, "action"); }
  else if (verb === "tryshare" || verb === "tryback") {
    const n = verb === "tryshare" ? tryShare(s, P, Q) : tryBack(s, P, Q);
    if (!n) return refuse();
    ui.trial = { ...n, t: 2.4 };
    api.emit("tried", { job: 1, way: verb === "tryshare" ? 2 : 3, metal: n.m, nonmetal: n.x }, "result");
    api.sync();
    return true;
  }
  // 2. sharing
  else if (verb === "share") { if (!share(s, P)) return refuse(); api.emit("electron-moved", { job: 2, way: 2, count: shareTable(s).pairs * 2 }, "action"); }
  else if (verb === "unshare") { if (!unshare(s, P)) return refuse(); api.emit("electron-moved", { job: 2, way: 3, count: shareTable(s).pairs * 2 }, "action"); }
  else if (verb === "addp") { if (!addPartner(s)) return refuse(); api.emit("atoms-changed", { job: 2, first: 1, second: s.pairs.length }, "action"); }
  else if (verb === "remp") { if (!removePartner(s, p === undefined ? undefined : P)) return refuse(); ui.atoms = {}; ui.pearls = {}; api.emit("atoms-changed", { job: 2, first: 1, second: s.pairs.length }, "action"); }
  else if (verb === "gift" || verb === "take") { // the partner gives, or the atom in the middle gives
    const n = tryGive(s, P, verb === "gift" ? 1 : -1);
    if (!n) return refuse();
    ui.trial = { ...n, t: 2.4 };
    api.emit("tried", { job: 2, way: 1, giver: n.from, receiver: n.got }, "result");
    api.sync();
    return true;
  }
  // 3. the ruler
  else if (verb === "pick") { if (!(P >= 0 && P <= OWN)) return false; s.medal = P; s._note = null; ui.pose.shift = 0; api.emit("param", { key: "medal", value: P }, "param"); }
  else if (verb === "medal") { const i = [...s.hung].findIndex(c => c === "-"); s.medal = i < 0 ? OWN : i; s._note = null; ui.pose.shift = 0; api.emit("param", { key: "medal", value: s.medal }, "param"); }
  else if (verb === "own") { setOwn(s, "a", s.a); api.emit("param", { key: "medal", value: OWN }, "param"); }
  else if (verb === "cycle") { const v = SYMBOLS[(SYMBOLS.indexOf(s[p]) + 1) % SYMBOLS.length]; setOwn(s, p, v); ui.pose.shift = 0; api.emit("param", { key: p, value: v }, "param"); }
  else if (verb === "hang") {
    const i = P, r = hang(s, i, Q);
    if (!r) { s.medal = i; return refuse(); }
    ui.pose.shift = 0;
    if (!r.right) ui.nudge = 0.6;
    api.emit("bond-sorted", { deltaChi: r.bond.deltaChi, choice: Q, bondType: TYPES.indexOf(r.bond.type), ruleType: TYPES.indexOf(r.bond.rule), correct: r.right ? 1 : 0 }, "result");
  }
  // 4. the grain of salt
  else if (verb === "ion") {
    const ok = putIon(s, p, Q);
    if (!ok) { if (s._note?.kind === "repel") { ui.fly = { k: Q, t: 1 }; api.emit("ion-repelled", { placed: placed(s) }, "action"); } return refuse(); }
    api.emit("ion-placed", { placed: placed(s) }, "action");
  } else if (verb === "hammer") {
    if (!hitGrain(s)) return refuse();
    ui.swing = 1;
    api.emit("crystal-split", { layer: 1 }, "result");
  }
  // 6. the lamp
  else if (verb === "cup") { if (!takeCup(s, P)) return false; ui.pose.lamp = 0; ui.pose.open = 0; api.emit("cup-placed", { sample: P + 1 }, "action"); }
  else return false;
  judge(s, api);
  api.sync();
  return true;
}

/** Predictions that have just been settled, a piece or a job that has just been finished. */
function judge(s, api) {
  const ui = wake(s), whole = wholeKey(s);
  if (whole !== ui.whole) {
    ui.whole = whole;
    if (whole) {
      const p = piece(s);
      markMade(s, p.id);
      ui.party = 0.8; ui.hold = 0.6;
      if (s.job === "give") api.emit("compound-made", { order: GIVE_ORDERS.findIndex(o => o.id === p.id) + 1, metals: s.nM, nonmetals: s.nX, electrons: s.given.length }, "result");
      else api.emit("molecule-made", { order: SHARE_ORDERS.findIndex(o => o.id === p.id) + 1, partners: s.pairs.length, sharedPairs: shareTable(s).pairs }, "result");
    }
  }
  for (const r of revealed(s)) {
    const key = tellKey(s, r.q);
    if (ui.told.has(key)) continue;
    ui.told.add(key);
    if (r.right) api.emit("prediction-correct", { job: JOBS[s.job].no, question: r.q }, "goal");
  }
  if (markDone(s)) { ui.party = 1; api.emit("job-done", { job: JOBS[s.job].no }, "goal"); }
}
function begin(s, api, id) {
  startJob(s, id); restage(s); api.sync();
  api.emit("param", { key: "job", value: s.job }, "param");
  return true;
}

// ---------- the workshop ----------
function paintRoom(ctx, g) {
  const { w, h, small } = g, u = small ? 0.5 : 1, bench = g.oy + (small ? 188 : 408);
  ctx.fillStyle = down(ctx, 0, bench, "#2c6d72", "#3f8a88", "#5ba59b"); ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(255,255,255,.045)"; for (let x = 0; x < w; x += 58 * u) ctx.fillRect(x, 0, 29 * u, bench);
  // morning light from a window on the left
  ctx.save(); ctx.globalAlpha = 0.5; const ray = ctx.createLinearGradient(0, 0, w * 0.7, bench); ray.addColorStop(0, "rgba(255,240,190,.75)"); ray.addColorStop(1, "rgba(255,240,190,0)"); ctx.fillStyle = ray;
  poly(ctx, 0, 0, w * 0.2, 0, w * 0.75, bench, w * 0.35, bench); poly(ctx, w * 0.26, 0, w * 0.36, 0, w * 0.98, bench, w * 0.82, bench); ctx.restore();
  // a rail with tools
  const y = g.top - 4 * u;
  ctx.fillStyle = "#1e4f53"; ctx.fillRect(0, y, w, 3 * u);
  // the bench
  ctx.fillStyle = down(ctx, bench, h, "#a8693c", "#7c4727", "#5c3119"); ctx.fillRect(0, bench - 6 * u, w, h - bench + 6 * u);
  ctx.fillStyle = "rgba(255,222,170,.55)"; ctx.fillRect(0, bench - 6 * u, w, 3 * u);
  for (let i = 0; i < 26; i++) { const yy = bench + (h - bench) * rnd(i, 4), x = w * rnd(i, 5); line(ctx, `rgba(50,22,8,${0.1 + 0.12 * rnd(i, 6)})`, 1.2 * u + 0.4, x, yy, x + 90 * u, yy + 4 * u * (rnd(i, 7) - 0.5), x + (120 + 200 * rnd(i, 8)) * u, yy); }
}
/** The plum velvet cushion in its brass frame. */
function paintVelvet(ctx, r, u) {
  shadow(ctx, 16 * u, 6 * u, () => { ctx.fillStyle = down(ctx, r.y, r.y + r.h, "#f4d587", "#c8922f", "#8a5f1c"); rr(ctx, r.x, r.y, r.w, r.h, 16 * u); ctx.fill(); });
  const m = 8 * u, x = r.x + m, y = r.y + m, w = r.w - 2 * m, h = r.h - 2 * m;
  ctx.save(); rr(ctx, x, y, w, h, 10 * u); ctx.clip();
  const g = ctx.createRadialGradient(x + w * 0.4, y + h * 0.3, 0, x + w * 0.5, y + h * 0.5, w * 0.62); g.addColorStop(0, "#74427f"); g.addColorStop(0.6, "#532a60"); g.addColorStop(1, "#371743"); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  const d = 58 * u;
  for (let i = -Math.ceil(h / d); i < w / d + 1; i++) { line(ctx, "rgba(28,8,36,.26)", 3 * u, x + i * d, y, x + i * d + h, y + h); line(ctx, "rgba(28,8,36,.26)", 3 * u, x + i * d + h, y, x + i * d, y + h); line(ctx, "rgba(255,220,255,.05)", 1.4 * u, x + i * d + 3 * u, y, x + i * d + h + 3 * u, y + h); }
  ctx.fillStyle = down(ctx, y, y + 22 * u, "rgba(18,4,24,.55)", "rgba(18,4,24,0)"); ctx.fillRect(x, y, w, 22 * u);
  ctx.restore();
  ctx.strokeStyle = "rgba(60,34,6,.6)"; ctx.lineWidth = 1.5 * u; rr(ctx, x, y, w, h, 10 * u); ctx.stroke();
}
function paintBox(ctx, r, u, lining = "#4a2656") {
  shadow(ctx, 9 * u, 4 * u, () => { ctx.fillStyle = down(ctx, r.y, r.y + r.h, "#efcf82", "#b27f28"); rr(ctx, r.x, r.y, r.w, r.h, 11 * u); ctx.fill(); });
  ctx.fillStyle = down(ctx, r.y, r.y + r.h, "#2f1339", lining); rr(ctx, r.x + 4 * u, r.y + 4 * u, r.w - 8 * u, r.h - 8 * u, 8 * u); ctx.fill();
}
function paintCard(ctx, r, u) {
  shadow(ctx, 8 * u, 3 * u, () => { ctx.fillStyle = CREAM; rr(ctx, r.x, r.y, r.w, r.h, 9 * u); ctx.fill(); });
  ctx.strokeStyle = BRASS; ctx.lineWidth = 2 * u; rr(ctx, r.x + 4 * u, r.y + 4 * u, r.w - 8 * u, r.h - 8 * u, 6 * u); ctx.stroke();
}

/** The jeweller: a magpie with a loupe over one eye, about 90 × 100 around (0, 0). */
function magpie(ctx, mood, t) {
  const bob = Math.sin(t * 2) * 1.2, open = mood === "good" ? 5 + 2 * Math.sin(t * 7) : 1.5;
  ctx.fillStyle = "#17605f"; ctx.save(); ctx.rotate(0.5); oval(ctx, -14, 48, 7, 30); ctx.fillStyle = "#234a8f"; oval(ctx, -23, 44, 6, 28, 0.12); ctx.restore();
  ctx.fillStyle = ball(ctx, 0, 24, 34, "#3a4468", "#161a2c"); oval(ctx, 0, 24, 30, 33);
  ctx.fillStyle = "#ffffff"; oval(ctx, 5, 30, 20, 24);
  ctx.fillStyle = down(ctx, 18, 56, "#b9733f", "#8a4d26"); ctx.beginPath(); ctx.moveTo(-10, 24); ctx.lineTo(20, 24); ctx.lineTo(25, 52); ctx.quadraticCurveTo(6, 60, -13, 52); ctx.fill();
  line(ctx, "#8a4d26", 3.4, -9, 25, -15, 8); line(ctx, "#8a4d26", 3.4, 19, 25, 20, 8);
  ctx.fillStyle = "#6f3b1b"; rr(ctx, -2, 34, 17, 12, 2.5); ctx.fill(); line(ctx, "#f4d587", 1.4, 2, 34, 2, 28); line(ctx, "#d9e2ea", 1.8, 9, 34, 11, 27);
  ctx.fillStyle = "#2b56b0"; oval(ctx, -24, 24, 10, 22, 0.28); ctx.fillStyle = "#ffffff"; oval(ctx, -22, 14, 5.5, 9, 0.4);
  ctx.save(); ctx.translate(0, bob);
  ctx.fillStyle = ball(ctx, 0, -18, 27, "#4a5680", "#141828"); oval(ctx, 0, -18, 26, 25);
  line(ctx, "#8a5f1c", 2.6, -25, -26, 0, -38, 24, -27);
  ctx.fillStyle = "#3a3f55"; poly(ctx, 5, -16, 43, -8, 6, -9); ctx.fillStyle = "#23273a"; poly(ctx, 6, -9, 38, -7 + open * 0.8, 7, -2 + open * 0.3);
  ctx.fillStyle = "#ffffff"; oval(ctx, -9, -23, 6.6, 7); ctx.fillStyle = "#1b1426"; oval(ctx, -7.4, -22.4, 3.4, 3.8); ctx.fillStyle = "#fff"; oval(ctx, -6.4, -24, 1.2);
  ctx.fillStyle = "#c9f0ee"; disc(ctx, 11, -24, 9.6); ctx.fill(); ctx.fillStyle = "#1b1426"; oval(ctx, 11.6, -23.4, 5, 5.4); ctx.fillStyle = "#fff"; oval(ctx, 13.4, -26, 1.8);
  ctx.strokeStyle = BRASS; ctx.lineWidth = 3.4; disc(ctx, 11, -24, 10.6); ctx.stroke(); ctx.strokeStyle = BRASS_D; ctx.lineWidth = 1; disc(ctx, 11, -24, 12.4); ctx.stroke();
  ctx.restore();
}

function drawTabs(ctx, s, g) {
  const { small } = g, u = small ? 0.5 : 1, ui = s._ui;
  for (const t of tabsOf(g)) {
    const on = t.id === s.job, done = s.done.includes(JOBS[t.id].no), r = { x: t.x + 2.5 * u, y: t.y, w: t.w - 5 * u, h: t.h };
    shadow(ctx, 6 * u, 2 * u, () => { ctx.fillStyle = on ? down(ctx, r.y, r.y + r.h, "#fffdf4", "#ffe9b8") : down(ctx, r.y, r.y + r.h, "#643a6e", "#432050"); rr(ctx, r.x, r.y, r.w, r.h, 9 * u + 1); ctx.fill(); });
    ctx.strokeStyle = on ? "#b27f28" : ui.hover === `job-${t.id}` ? "#ffe29a" : "rgba(240,205,130,.6)"; ctx.lineWidth = on ? 2.4 * u + 0.4 : 1.4 * u + 0.3; rr(ctx, r.x, r.y, r.w, r.h, 9 * u + 1); ctx.stroke();
    const color = on ? INK : "#ffeecb", cx = r.x + r.w / 2;
    txt(ctx, `${JOBS[t.id].no}${done ? " ✓" : ""}`, cx, r.y + r.h * 0.3, { size: small ? 10.5 : 16, weight: 800, color: done && on ? GOOD : done ? "#a6f0c0" : on ? "#8a5f1c" : BRASS, align: "center" });
    txt(ctx, JOBS[t.id].tab, cx, r.y + r.h * 0.72, { size: small ? 10.2 : 16, weight: 700, color, align: "center", maxW: r.w - 5 * u });
  }
}
function drawBubble(ctx, s, g) {
  const { small, bubble: b } = g, u = small ? 0.5 : 1, ui = s._ui, t = talk(s), v = verdict(s), shake = ui.nudge > 0 ? Math.sin(ui.clock * 46) * 5 * u * ui.nudge : 0;
  ctx.save(); ctx.translate(shake, 0);
  const px = b.x + (small ? 23 : 54), left = b.x + (small ? 44 : 104);
  shadow(ctx, 10 * u, 4 * u, () => { ctx.fillStyle = CREAM; rr(ctx, left, b.y, b.x + b.w - left, b.h, 14 * u); ctx.fill(); poly(ctx, left + 4 * u, b.y + b.h * 0.3, left - 13 * u, b.y + b.h * 0.42, left + 4 * u, b.y + b.h * 0.54); });
  ctx.fillStyle = t.mood === "good" ? "#3fa873" : t.mood === "warn" ? "#e2703a" : BRASS; rr(ctx, left + 1, b.y + 10 * u, 4.5 * u, b.h - 20 * u, 3 * u); ctx.fill();
  at(ctx, px, b.y + b.h * (v ? 0.4 : 0.48), small ? 0.44 : 0.96, () => magpie(ctx, t.mood, ui.clock));
  if (v) {
    const all = v.right === v.of, text = v.of > 1 && !all ? `đúng ${v.right}/${v.of} câu` : all ? "đoán đúng ✓" : "đoán sai ✗";
    pill(ctx, small ? text.replace("đoán ", "").replace(" câu", "") : text, px, b.y + b.h - (small ? 9 : 14), { size: small ? 9.5 : 13.5, bg: all ? "#d6f3e0" : "#ffe3d3", color: all ? GOOD : WARN, edge: all ? "#3fa873" : "#e2703a" });
  }
  const buttons = buttonsOf(ctx, s, g), room = buttons.length ? (small ? 33 : 50) : 0, x = left + (small ? 8 : 20);
  block(ctx, t.text, x, b.y + (small ? 3 : 6), b.x + b.w - x - (small ? 5 : 14), b.h - room - (small ? 5 : 10), { size: small ? 12 : 20, min: small ? 9 : 12, weight: 600 });
  for (const r of buttons) {
    const over = ui.hover === r.id || ui.press === r.id, dy = ui.press === r.id ? 1.5 * u : 0;
    shadow(ctx, 5 * u, 2 * u, () => { ctx.fillStyle = r.answer ? down(ctx, r.y, r.y + r.h, over ? "#8b5597" : "#7a4686", "#532a60") : down(ctx, r.y, r.y + r.h, over ? "#ffe19a" : "#f8d27e", "#dca137"); rr(ctx, r.x, r.y + dy, r.w, r.h, r.h / 2.6); ctx.fill(); });
    ctx.strokeStyle = r.answer ? BRASS : "#8a5f1c"; ctx.lineWidth = 1.6 * u + 0.4; rr(ctx, r.x, r.y + dy, r.w, r.h, r.h / 2.6); ctx.stroke();
    txt(ctx, r.label, r.x + r.w / 2, r.y + dy + r.h / 2 + 0.5, { size: r.size, weight: 700, color: r.answer ? "#fff6e0" : "#3d2305", align: "center", maxW: r.w - 10 * u });
  }
  ctx.restore();
}

// ---------- pearls and pendants ----------
function pearl(ctx, x, y, r, { lift = 0, dim = 0, hot = 0 } = {}) {
  if (hot) { ctx.fillStyle = `rgba(255,232,160,${0.35 * hot})`; oval(ctx, x, y, r * (1.7 + 0.3 * hot)); }
  ctx.save(); ctx.globalAlpha *= 1 - dim;
  ctx.fillStyle = "rgba(16,4,22,.4)"; oval(ctx, x + r * 0.12, y + r * (0.3 + lift), r * 1.02, r * 0.95);
  ctx.fillStyle = ball(ctx, x, y - lift * r * 0.4, r * 1.05, "#ffffff", "#fbf1e6", "#d9c7cf", "#a58fa8"); oval(ctx, x, y - lift * r * 0.4, r);
  if (r > 5) line(ctx, "rgba(70,40,90,.75)", r * 0.2, x - r * 0.36, y - lift * r * 0.4 + r * 0.12, x + r * 0.36, y - lift * r * 0.4 + r * 0.12);
  ctx.restore();
}
const seatAngle = (side, slot) => (side * Math.PI) / 2 + (slot ? 0.3 : -0.3);
const seatOf = (a, side, slot, R = a.R) => ({ x: a.x + Math.cos(seatAngle(side, slot)) * R, y: a.y + Math.sin(seatAngle(side, slot)) * R });
const pearlR = R => clamp(R * 0.14, 4.3, 14.5);

/** One atom as a pendant: enamel face, the full shell beneath, and the brass ring of the outermost shell. bare: 0 with its outer shell, 1 without. */
function pendant(ctx, a) {
  const { x, y, R, el } = a, bare = a.bare ?? 0, [light, dark, ink] = SKIN[el], face = R * (el === "H" ? 0.41 : 0.44), shells = ELEMENTS[el].shells, under = shells.at(-2) ?? 0;
  ctx.save(); ctx.globalAlpha *= 1 - bare;
  ctx.fillStyle = "rgba(255,240,215,.1)"; disc(ctx, x, y, R); ctx.fill();
  ctx.strokeStyle = "rgba(26,8,34,.5)"; ctx.lineWidth = R * 0.075; disc(ctx, x, y + R * 0.02, R); ctx.stroke();
  ctx.strokeStyle = a.glow ? "#fff0b8" : BRASS; ctx.lineWidth = R * (a.glow ? 0.075 : 0.05); disc(ctx, x, y, R); ctx.stroke();
  ctx.strokeStyle = "rgba(255,246,214,.75)"; ctx.lineWidth = R * 0.012; disc(ctx, x, y, R * 1.012); ctx.stroke();
  if (R > 24) for (let i = 0; i < 4; i++) for (const o of [-0.52, 0.52]) { const an = (i * Math.PI) / 2 + o; ctx.fillStyle = "#f7dc97"; oval(ctx, x + Math.cos(an) * R, y + Math.sin(an) * R, R * 0.042); }
  ctx.restore();
  if (under) {
    const r = R * 0.68, dots = under;
    ctx.strokeStyle = bare > 0 ? `rgba(243,205,120,${0.35 + 0.65 * bare})` : "rgba(240,215,170,.32)"; ctx.lineWidth = R * (0.02 + 0.03 * bare); disc(ctx, x, y, r); ctx.stroke();
    if (bare > 0.02) { ctx.fillStyle = `rgba(255,240,215,${0.1 * bare})`; disc(ctx, x, y, r); ctx.fill(); }
    for (let i = 0; i < dots; i++) {
      const p = dots === 8 ? { side: i >> 1, slot: i & 1 } : null, an = p ? seatAngle(p.side, p.slot) : i * Math.PI + 0.8, q = { x: x + Math.cos(an) * r, y: y + Math.sin(an) * r };
      if (bare > 0.02) pearl(ctx, q.x, q.y, mix(R * 0.05, pearlR(R) * 0.92, bare)); else { ctx.fillStyle = "rgba(240,225,215,.6)"; oval(ctx, q.x, q.y, Math.max(1.1, R * 0.036)); }
    }
  }
  shadow(ctx, R * 0.16, R * 0.05, () => { ctx.fillStyle = "#7d5617"; disc(ctx, x, y, face * 1.12); ctx.fill(); });
  ctx.fillStyle = down(ctx, y - face, y + face, "#fbe3a0", "#a9761f"); disc(ctx, x, y, face * 1.1); ctx.fill();
  ctx.fillStyle = ball(ctx, x, y, face, light, light, dark); disc(ctx, x, y, face); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.35)"; oval(ctx, x - face * 0.25, y - face * 0.5, face * 0.5, face * 0.22, -0.35);
  txt(ctx, el, x, y + face * 0.05, { size: face * (el.length > 1 ? 1.02 : 1.2), weight: 800, color: ink, align: "center" });
  if (a.charge) {
    const r = Math.max(8, R * 0.19), q = { x: x + face * 1.02, y: y - face * 1.02 };
    ctx.fillStyle = a.charge > 0 ? "#fff0ee" : "#edf3ff"; disc(ctx, q.x, q.y, r); ctx.fill(); ctx.strokeStyle = a.charge > 0 ? "#c0332a" : "#2451b5"; ctx.lineWidth = r * 0.16; ctx.stroke();
    txt(ctx, chargeText(a.charge), q.x, q.y + r * 0.04, { size: r * 1.25, weight: 800, color: a.charge > 0 ? "#a5231b" : "#1f459c", align: "center" });
  }
}
function countTag(ctx, a, g) {
  const full = a.count === a.goal && !a.odd;
  pill(ctx, `${a.count}/${a.goal}${full ? " ✓" : ""}`, a.tag.x, a.tag.y, { size: g.small ? 10 : a.big ? 18 : 15, weight: 800, bg: a.odd ? "#ffd9c4" : full ? "#d6f3e0" : CREAM, color: a.odd ? WARN : full ? GOOD : INK, edge: a.odd ? "#e2703a" : full ? "#3fa873" : BRASS });
}

// ---------- where atoms and electrons are ----------
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // right, below, left, above
/** Targets of the pendants in job 1: two facing each other, or metals above and non-metals below; a finished piece closes up. */
function giveAtoms(s, g) {
  const t = giveTable(s), n = s.nM + s.nX, b = BOARD(g), cx = b.x + b.w / 2, cy = b.y + b.h / 2, pair = n === 2;
  const R = pick(g, pair ? 106 : n === 3 ? 72 : 60, pair ? 49 : n === 3 ? 33 : 28), out = [], add = (kind, i, x, y, more) => { const a = kind === "m" ? t.metals[i] : t.nons[i]; out.push({ key: `${kind}${i}`, kind, i, el: a.el, x, y, R, charge: a.charge, count: a.outer, goal: 8, bare: kind === "m" && !a.left ? 1 : 0, ...more }); };
  const tagGap = pick(g, 24, 13), pr = pearlR(R);
  if (t.complete) {
    const d = R * 1.68 + pr * 2.1, spots = [];
    if (s.nM === s.nX && n > 2) for (let c = 0; c < s.nM; c++) { const x = cx + (c - (s.nM - 1) / 2) * d; spots.push([c % 2 ? "x" : "m", x, cy - d / 2], [c % 2 ? "m" : "x", x, cy + d / 2]); }
    else for (let i = 0; i < n; i++) spots.push([(s.nX > s.nM) === (i % 2 === 0) ? "x" : "m", cx + (i - (n - 1) / 2) * d, cy]);
    const seen = { m: 0, x: 0 };
    for (const [kind, x, y] of spots) { const up = y < cy - 1; add(kind, seen[kind]++, x, y, { tag: { x, y: up ? y - R - pr - tagGap * 0.8 : y + (kind === "m" ? R * 0.68 : R) + pr + tagGap * 0.9 }, big: pair, near: d }); }
    return out;
  }
  if (pair) { const dx = pick(g, 208, 86); add("m", 0, cx - dx, cy - tagGap * 0.4, { big: true }); add("x", 0, cx + dx, cy - tagGap * 0.4, { big: true }); }
  else {
    const y0 = pick(g, 116, 51), y1 = pick(g, 294, 137), space = pick(g, 230, 108);
    for (let i = 0; i < s.nM; i++) add("m", i, cx + (i - (s.nM - 1) / 2) * space, b.y + y0);
    for (let i = 0; i < s.nX; i++) add("x", i, cx + (i - (s.nX - 1) / 2) * space, b.y + y1);
  }
  for (const a of out) a.tag ??= pair ? { x: a.x, y: a.y + R + pr + tagGap } : { x: a.x + R * 0.72 + pick(g, 30, 18), y: a.y + (a.kind === "m" ? -1 : 1) * (R * 0.72 + pick(g, 16, 10)) };
  return out;
}
/** Electrons of job 1 around the pendants where they are right now: pearls and empty settings. */
function givePearls(s, g, atoms, ui) {
  const t = giveTable(s), pair = s.nM + s.nX === 2 && !t.complete, pearls = [], holes = [], tr = ui.trial, find = (kind, i) => atoms.find(a => a.key === kind + i);
  const slots = {}; // free settings of each non-metal atom, in filling order
  for (let j = 0; j < s.nX; j++) {
    const a = find("x", j), single = 8 - ELEMENTS[a.el].valenceE, sides = pair ? [2, 3, 1, 0] : [3, 2, 0, 1];
    slots[j] = sides.slice(0, single).map(side => [side, 1]);
    let n = 0;
    sides.slice(0, single).forEach(side => pearls.push({ id: `x${j}:${n++}`, ...seatOf(a, side, 0), kind: "x", i: j, single: true, R: a.R }));
    sides.slice(single).forEach(side => [0, 1].forEach(slot => pearls.push({ id: `x${j}:${n++}`, ...seatOf(a, side, slot), kind: "x", i: j, R: a.R })));
  }
  const got = {};
  for (let i = 0; i < s.nM; i++) {
    const a = find("m", i), sides = pair ? [0, 1, 3] : [1, 0, 2];
    t.metals[i].to.forEach((c, k) => {
      const id = `m${i}:${k}`;
      if (c === "-") pearls.push({ id, ...seatOf(a, sides[k], 0), kind: "m", i, single: true, R: a.R });
      else { const n = (got[c] = (got[c] ?? -1) + 1); pearls.push({ id, ...seatOf(find("x", c), ...slots[c][n]), kind: "x", i: Number(c), from: i, R: a.R }); }
    });
  }
  for (let j = 0; j < s.nX; j++) slots[j].slice((got[j] ?? -1) + 1).forEach(([side, slot]) => holes.push({ ...seatOf(find("x", j), side, slot), R: find("x", j).R }));
  if (tr?.kind === "share" || tr?.kind === "back") {
    const m = find("m", tr.i), x = find("x", tr.j), pm = pearls.find(q => q.id.startsWith(`m${tr.i}:`) && q.kind === "m"), px = pearls.find(q => q.id.startsWith(`x${tr.j}:`) && q.single), mid = { x: (m.x + x.x) / 2, y: (m.y + x.y) / 2 }, pr = pearlR(m.R);
    if (tr.kind === "share" && pm && px) { Object.assign(pm, { x: mid.x - pr, y: mid.y }); Object.assign(px, { x: mid.x + pr, y: mid.y }); } else if (px) Object.assign(px, seatOf(m, pair ? 3 : 2, 1));
    m.count = tr.m; x.count = tr.x; m.odd = true; x.odd = tr.x !== 8;
  }
  return { pearls, holes, joints: [] };
}

const PLACES = [0, 2, 1, 3]; // sides that partners 1, 2, 3, 4 take
/** Targets of the pendants in job 2: the middle atom and its partners; sharing pulls their rings into each other. */
function shareAtoms(s, g) {
  const t = shareTable(s), n = s.pairs.length, b = BOARD(g), cx = b.x + b.w / 2, cy = b.y + b.h / 2, small = t.o.p === "H";
  const R = pick(g, n === 1 ? 104 : n === 2 ? 84 : 66, n === 1 ? 49 : n === 2 ? 41 : 30), Rc = t.o.c === "H" ? R * 0.74 : R, Rp = small ? R * (n > 2 ? 0.67 : 0.74) : R, pr = pearlR(R), tag = pick(g, 24, 13);
  const gap = pick(g, n === 1 ? 120 : n === 2 ? 74 : 24, n === 1 ? 58 : n === 2 ? 34 : 11), lens = small && t.o.c !== "H" ? Rp * 0.24 : Rp * 0.42, reach = k => (t.orders[k] ? Rc + Rp - lens : Rc + Rp + gap);
  const x0 = n === 1 ? cx - (t.orders[0] ? Rc - lens / 2 : Rc + gap / 2) : cx, y0 = n === 1 ? cy - tag * 0.5 : n === 2 ? cy : n === 3 ? cy - (t.orders[2] ? Rp * 0.6 : Rp * 0.8) : cy;
  const out = [{ key: "a0", i: 0, x: x0, y: y0, R: Rc }];
  for (let k = 0; k < n; k++) { const [dx, dy] = SIDES[PLACES[k]], d = reach(k); out.push({ key: `a${k + 1}`, i: k + 1, x: x0 + dx * d, y: y0 + dy * d, R: Rp }); }
  t.atoms.forEach((a, i) => {
    const o = out[i], side = i ? PLACES[i - 1] : -1;
    Object.assign(o, { el: a.el, count: a.around, goal: a.target, big: n === 1 });
    o.tag = n > 2 && i && !(side % 2) ? { x: o.x + (side ? -1 : 1) * (o.R + pr + tag * 1.3), y: o.y } : n === 1 || (i && !(side % 2)) ? { x: o.x + (n === 1 ? (i ? 1 : -1) * o.R * 0.3 : 0), y: o.y + o.R + pr + tag * 0.9 } : side === 1 ? { x: o.x + o.R + pr + tag * 1.5, y: o.y + o.R * 0.45 } : side === 3 ? { x: o.x + o.R + pr + tag * 1.5, y: o.y - o.R * 0.3 } : { x: o.x + o.R * 0.98, y: o.y - o.R * 0.98 };
  });
  return out;
}
function sharePearls(s, g, atoms, ui) {
  const t = shareTable(s), pearls = [], holes = [], joints = [], tr = ui.trial, c = atoms[0], used = atoms.map(() => 0);
  const lens = k => { const p = atoms[k + 1], d = dist(c, p) || 1, ux = (p.x - c.x) / d, uy = (p.y - c.y) / d, near = d < c.R + p.R, m = near ? (d * d + c.R * c.R - p.R * p.R) / (2 * d) : (d + c.R - p.R) / 2; return { x: c.x + ux * m, y: c.y + uy * m, ux, uy, k, near, order: t.orders[k], room: near ? 0 : d - c.R - p.R, R: Math.min(c.R, p.R) }; };
  const first = i => 2 * t.atoms[i].lone; // singles come after the lone pairs in the numbering
  t.orders.forEach((order, k) => {
    const L = lens(k), pr = pearlR(c.R);
    joints.push({ ...L, pr });
    for (let n = 0; n < order; n++) {
      const off = (n - (order - 1) / 2) * pr * 2.6, x = L.x - L.uy * off, y = L.y + L.ux * off;
      pearls.push({ id: `a0:${first(0) + used[0]++}`, x: x - L.ux * pr * 0.96, y: y - L.uy * pr * 0.96, bond: k, R: c.R }, { id: `a${k + 1}:${first(k + 1) + used[k + 1]++}`, x: x + L.ux * pr * 0.96, y: y + L.uy * pr * 0.96, bond: k, R: c.R });
    }
  });
  atoms.forEach((a, i) => {
    const facing = i ? [(PLACES[i - 1] + 2) % 4] : t.orders.map((_, k) => PLACES[k]), order = i ? [t.orders[i - 1]] : t.orders;
    const taken = facing.filter((_, k) => order[k]), open = facing.filter((_, k) => !order[k]), rest = [3, 1, 2, 0].filter(x => !facing.includes(x));
    const free = a.el === "H" ? open : [...open, ...rest], el = t.atoms[i], singles = free.slice(0, el.single), lone = free.slice(el.single).reverse().slice(0, el.lone);
    lone.forEach((side, n) => [0, 1].forEach(slot => pearls.push({ id: `a${i}:${2 * n + slot}`, ...seatOf(a, side, slot), atom: i, R: c.R })));
    // when the free sides run out (never for the molecules here) a single electron would share a side with a bond
    (singles.length < el.single ? [...singles, ...taken] : singles).slice(0, el.single).forEach((side, n) => { pearls.push({ id: `a${i}:${first(i) + used[i] + n}`, ...seatOf(a, side, 0), atom: i, single: true, R: c.R }); holes.push({ ...seatOf(a, side, 1), R: c.R, atom: i }); });
  });
  if (tr?.kind === "gift") {
    const [from, to] = tr.dir > 0 ? [tr.k + 1, 0] : [0, tr.k + 1], q = pearls.find(x => x.atom === from && x.single), h = holes.find(x => x.atom === to);
    if (q && h) Object.assign(q, { x: h.x, y: h.y });
    atoms[from].count = tr.from; atoms[to].count = tr.got; atoms[from].odd = true; atoms[to].odd = tr.got !== atoms[to].goal;
  }
  return { pearls, holes, joints };
}

/** Atoms and pearls glide to their targets; what is held follows the finger. The result is also the map for the pointer. */
function settle(s, g, ui) {
  const isGive = s.job === "give", want = isGive ? giveAtoms(s, g) : shareAtoms(s, g), dt = ui.dt, d = ui.drag, f = 1 - Math.exp(-7 * dt), q = 1 - Math.exp(-15 * dt);
  const atoms = want.map(a => {
    const p = (ui.atoms[a.key] ??= { x: a.x, y: a.y, R: a.R, bare: a.bare ?? 0, tx: a.tag.x, ty: a.tag.y });
    const wait = isGive && a.near && ui.hold > 0; // let the last pearl land before the ions close up
    if (!wait) for (const [key, to] of [["x", a.x], ["y", a.y], ["R", a.R], ["tx", a.tag.x], ["ty", a.tag.y]]) p[key] += (to - p[key]) * f;
    p.bare += ((a.bare ?? 0) - p.bare) * (1 - Math.exp(-4 * dt));
    const held = d?.type === "atom" && d.key === a.key && d.moved;
    return { ...a, x: held ? d.x : p.x, y: held ? d.y : p.y, R: p.R, bare: p.bare, tag: { x: held ? d.x : p.tx, y: held ? d.y + a.R * 1.4 : p.ty }, held };
  });
  const set = isGive ? givePearls(s, g, atoms, ui) : sharePearls(s, g, atoms, ui), live = {};
  for (const e of set.pearls) {
    const p = (ui.pearls[e.id] ??= { x: e.x, y: e.y });
    const held = d?.type === "pearl" && d.id === e.id && d.moved;
    if (held) { p.x = d.x; p.y = d.y; } else { p.x += (e.x - p.x) * q; p.y += (e.y - p.y) * q; }
    live[e.id] = p; e.tx = e.x; e.ty = e.y; e.x = p.x; e.y = p.y; e.held = held;
  }
  ui.pearls = live;
  return (ui.map = { atoms, ...set });
}
const canGrab = (s, e) => s.g1 !== "none" && !isWon(s);

/** Where a held pearl would land: { id: command, at, word } or null. */
function landing(s, ui, d) {
  const { atoms, joints } = ui.map, c = { x: d.x, y: d.y }, on = a => dist(c, a) < a.R + pearlR(a.R) + 3;
  if (s.job === "give") {
    const me = d.kind + d.i, hit = atoms.filter(a => a.key !== me && on(a)).sort((a, b) => dist(c, a) - dist(c, b))[0], t = giveTable(s);
    if (hit) {
      if (d.kind === "m") return hit.kind === "x" ? { id: `give-${d.i}-${hit.i}`, atom: hit, word: "cho hẳn" } : { id: "metal", atom: hit };
      if (hit.kind === "m") return t.metals[hit.i].to.includes(String(d.i)) ? { id: `back-${hit.i}-${d.i}`, atom: hit, word: "trả lại" } : { id: `tryback-${d.i}-${hit.i}`, atom: hit, word: "cho hẳn" };
      return t.nons[d.i].got ? { id: `pass-${d.i}-${hit.i}`, atom: hit, word: "chuyển sang" } : null;
    }
    const mids = atoms.filter(a => a.kind !== d.kind).map(a => { const me2 = atoms.find(x => x.key === me), L = dist(me2, a) || 1, m = (L + me2.R - a.R) / 2; return { a, x: me2.x + ((a.x - me2.x) * m) / L, y: me2.y + ((a.y - me2.y) * m) / L, room: Math.max(16, (L - me2.R - a.R) / 2) }; });
    const m = mids.filter(x => dist(c, x) < x.room + 4).sort((a, b) => dist(c, a) - dist(c, b))[0];
    return m ? { id: d.kind === "m" ? `tryshare-${d.i}-${m.a.i}` : `tryshare-${m.a.i}-${d.i}`, spot: m, word: "góp chung" } : null;
  }
  if (d.bond !== undefined) { const j = joints[d.bond]; return dist(c, j) > j.R * 0.85 ? { id: `unshare-${d.bond}`, word: "tách ra", spot: { x: c.x, y: c.y, room: 0 } } : null; }
  const mine = d.atom ? [joints[d.atom - 1]] : joints;
  const near = mine.filter(j => j.near && dist(c, j) < j.R * 0.6).sort((a, b) => dist(c, a) - dist(c, b))[0];
  if (near) return { id: `share-${near.k}`, spot: { x: near.x, y: near.y, room: near.R * 0.5 }, word: "góp chung" };
  for (const j of mine) { const other = atoms[d.atom ? 0 : j.k + 1]; if (on(other)) return { id: d.atom ? `gift-${j.k}` : `take-${j.k}`, atom: other, word: "cho hẳn" }; }
  const gap = mine.filter(j => !j.near && dist(c, j) < Math.max(j.room / 2 + 6, j.R * 0.45)).sort((a, b) => dist(c, a) - dist(c, b))[0];
  return gap ? { id: `share-${gap.k}`, spot: { x: gap.x, y: gap.y, room: Math.max(12, gap.room / 2) }, word: "góp chung" } : null;
}

function drawBench(ctx, s, g, ui) {
  const u = g.small ? 0.5 : 1, map = settle(s, g, ui), { atoms, pearls, holes, joints } = map, d = ui.drag, won = isWon(s), ready = canGrab(s);
  const land = d?.type === "pearl" && d.moved ? landing(s, ui, d) : null;
  // pull between the ions of a finished piece
  if (s.job === "give" && won) {
    const near = atoms[0].near ?? 1;
    for (const a of atoms) for (const b of atoms) if (a.kind === "m" && b.kind === "x" && dist(a, b) < near * 1.15) {
      const k = 0.55 + 0.35 * Math.sin(ui.clock * 4), gr = ctx.createRadialGradient((a.x + b.x) / 2, (a.y + b.y) / 2, 0, (a.x + b.x) / 2, (a.y + b.y) / 2, a.R * 0.9); gr.addColorStop(0, `rgba(255,224,130,${0.55 * k})`); gr.addColorStop(1, "rgba(255,224,130,0)"); ctx.fillStyle = gr; disc(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2, a.R * 0.9); ctx.fill();
    }
  }
  if (s.job === "give" && won && atoms.length === 2) {
    const [a, b] = atoms, y = Math.min(a.y, b.y) - b.R - (g.small ? 17 : 34), m = (a.x + b.x) / 2, w = (6 + 3 * Math.sin(ui.clock * 4)) * u;
    for (const k of [-1, 1]) { const x = m + k * (16 * u + w), l = 40 * u; line(ctx, "#ffe29a", 4 * u + 0.6, x + k * l, y, x, y); ctx.fillStyle = "#ffe29a"; poly(ctx, x - k * 9 * u, y, x + k * 5 * u, y - 8 * u, x + k * 5 * u, y + 8 * u); }
  }
  for (const a of atoms) if (!a.held) { a.glow = land?.atom?.key === a.key; pendant(ctx, a); }
  // empty settings
  for (const h of holes) { const r = pearlR(h.R) * 0.86; ctx.fillStyle = "#2a1033"; disc(ctx, h.x, h.y, r); ctx.fill(); ctx.strokeStyle = "#f3cd78"; ctx.lineWidth = Math.max(1, r * 0.2); ctx.setLineDash([r * 0.55, r * 0.4]); ctx.stroke(); ctx.setLineDash([]); }
  // clasps around the shared pairs
  for (const j of joints) for (let n = 0; n < j.order; n++) {
    const off = (n - (j.order - 1) / 2) * j.pr * 2.6;
    ctx.save(); ctx.translate(j.x - j.uy * off, j.y + j.ux * off); ctx.rotate(Math.atan2(j.uy, j.ux)); ctx.fillStyle = "rgba(255,226,150,.28)"; rr(ctx, -j.pr * 2.25, -j.pr * 1.22, j.pr * 4.5, j.pr * 2.44, j.pr * 1.2); ctx.fill(); ctx.strokeStyle = "#ffe29a"; ctx.lineWidth = Math.max(1, j.pr * 0.17); ctx.stroke(); ctx.restore();
  }
  // where a held pearl could be shared
  if (d?.type === "pearl" && d.moved && d.bond === undefined) {
    const spots = s.job === "share" ? (d.atom ? [joints[d.atom - 1]] : joints).filter(j => !j.near) : atoms.filter(a => a.kind !== d.kind && a.kind).map(a => { const me = atoms.find(x => x.key === d.kind + d.i); return { x: (me.x + a.x) / 2, y: (me.y + a.y) / 2 }; }).slice(0, atoms.length === 2 ? 1 : 0);
    for (const j of spots) { const w = 40 * u, h = 26 * u; ctx.strokeStyle = "rgba(255,236,180,.85)"; ctx.lineWidth = 2 * u + 0.4; ctx.setLineDash([6 * u, 5 * u]); rr(ctx, j.x - w, j.y - h, 2 * w, 2 * h, h); ctx.stroke(); ctx.setLineDash([]); }
  }
  const pulse = 0.5 + 0.5 * Math.sin(ui.clock * 4);
  for (const e of pearls) if (!e.held) pearl(ctx, e.x, e.y, pearlR(e.R), { hot: ready && e.single && !d ? pulse : ready && ui.hover === `pearl-${e.id}` ? 1 : 0 });
  for (const a of atoms) if (!a.held) countTag(ctx, a, g);
  for (const a of atoms) if (a.held) { ctx.globalAlpha = 0.9; pendant(ctx, a); ctx.globalAlpha = 1; }
  for (const e of pearls) if (e.held) pearl(ctx, e.x, e.y, pearlR(e.R) * 1.25, { lift: 0.8, hot: 1 });
  if (land?.word) { const y = (land.atom ? land.atom.y : land.spot.y) - (g.small ? 26 : 50), x = land.atom ? land.atom.x : land.spot.x; pill(ctx, land.word, x, Math.max(BOARD(g).y + (g.small ? 14 : 26), y), { size: g.small ? 11 : 17, bg: "#fff3c9", edge: BRASS_D }); }
  if (ui.trial?.kind === "share") { const m = atoms.find(a => a.key === `m${ui.trial.i}`), x = atoms.find(a => a.key === `x${ui.trial.j}`); if (atoms.length === 2) pill(ctx, "góp chung", (m.x + x.x) / 2, (m.y + x.y) / 2 - 36 * u, { size: g.small ? 10 : 16, bg: "#ffd9c4", color: WARN }); }
  if (d?.type === "stock" && d.moved) { const a = { x: d.x, y: d.y, R: pick(g, 60, 28), el: d.el }; ctx.globalAlpha = 0.92; pendant(ctx, a); ctx.globalAlpha = 1; }
  // what the counts mean
  if (!won && atoms.length === 2) txt(ctx, "Số trên nhãn: electron đếm được ở lớp ngoài cùng / số cần để đủ", BOARD(g).x + BOARD(g).w / 2, BOARD(g).y + (g.small ? 13 : 24), { size: g.small ? 9 : 14.5, weight: 600, color: "#f0dcc0", align: "center", maxW: BOARD(g).w - 24 * u });
}
/** A box of loose atoms on the bench. */
function drawStock(ctx, r, el, g, { off, word }) {
  const u = g.small ? 0.5 : 1;
  ctx.save(); if (off) ctx.globalAlpha = 0.5;
  const R = g.small ? 15 : 30;
  for (const [dx, k] of off ? [[0, 1]] : [[-0.52, 0.86], [0.52, 0.86], [0, 1]]) pendant(ctx, { x: r.x + r.w / 2 + dx * R * 1.9, y: r.y + r.h * 0.42 - (k === 1 ? 2 * u : 0), R: R * k * 1.02, el });
  ctx.restore();
  txt(ctx, word, r.x + r.w / 2, r.y + r.h - (g.small ? 9 : 17), { size: g.small ? 9.5 : 14.5, weight: 700, color: "#ffeecb", align: "center", maxW: r.w - 14 * u });
}

function giveScene(ctx, s, g, ui) {
  const T = TRAY(g), o = giveOrder(s), u = g.small ? 0.5 : 1, p = isWon(s) ? piece(s) : null;
  drawBench(ctx, s, g, ui);
  drawStock(ctx, T.m, o.m, g, { off: s.nM >= MAX_IONS, word: `thêm ${ELEMENTS[o.m].name.toLowerCase()}` });
  drawStock(ctx, T.x, o.x, g, { off: s.nX >= MAX_IONS, word: `thêm ${ELEMENTS[o.x].name.toLowerCase()}` });
  const c = T.card, cx = c.x + c.w / 2;
  if (p) {
    const [[M, a], [X, b]] = p.parts, qm = ELEMENTS[M].valence, qx = -ELEMENTS[X].valence;
    txt(ctx, `${a > 1 ? a : ""}${ionText(M, qm)} + ${b > 1 ? b : ""}${ionText(X, qx)} → ${pretty(p.id)}`, cx, c.y + c.h * 0.4, { size: g.small ? 17 : 32, weight: 800, align: "center", maxW: c.w - 24 * u });
    txt(ctx, `${nameOf(p.id)}, liên kết ion`, cx, c.y + c.h * 0.74, { size: g.small ? 10 : 17, weight: 600, color: SOFT, align: "center", maxW: c.w - 20 * u });
  } else {
    txt(ctx, "Công thức: ?", cx, c.y + c.h * 0.38, { size: g.small ? 15 : 27, weight: 800, align: "center" });
    txt(ctx, `trên nhung: ${s.nM} ${o.m}, ${s.nX} ${o.x}`, cx, c.y + c.h * 0.74, { size: g.small ? 10 : 17, weight: 600, color: SOFT, align: "center" });
  }
}
const SHARE_CARDS = g => pick(g, { tray: { x: 14, y: 418, w: 196, h: 106 }, lewis: { x: 222, y: 418, w: 316, h: 106 }, plain: { x: 550, y: 418, w: 316, h: 106 } }, { tray: { x: 4, y: 193, w: 84, h: 56 }, lewis: { x: 92, y: 193, w: 130, h: 56 }, plain: { x: 226, y: 193, w: 130, h: 56 } });
/** Lewis structure (with lone pairs) or structural formula (lines only), drawn flat, in the box r. */
function drawFormula(ctx, id, r, dots) {
  const o = SHARE_ORDERS.find(x => x.id === id), st = structure(bondFor(o.c, o.p)), n = st.atoms.length - 1, tall = n >= 3 ? (n === 4 ? 2 : 1) : 0;
  const size = Math.min(r.h / (tall ? tall * 1.55 + 1.05 : 2.1), r.w / (n === 1 ? 4.6 : 5.4)), step = size * 1.55, cx = r.x + r.w / 2 - (n === 1 ? step / 2 : 0), cy = r.y + r.h / 2 - (tall === 1 ? step / 2 : 0);
  const pos = [{ x: cx, y: cy }, ...st.bonds.map((_, k) => { const [dx, dy] = SIDES[PLACES[k]]; return { x: cx + dx * step, y: cy + dy * step }; })];
  st.bonds.forEach((b, k) => { const [dx, dy] = SIDES[PLACES[k]]; for (let i = 0; i < b.order; i++) { const off = (i - (b.order - 1) / 2) * size * 0.2; line(ctx, INK, Math.max(1.2, size * 0.075), cx + dx * step * 0.34 - dy * off, cy + dy * step * 0.36 + dx * off, cx + dx * step * 0.66 - dy * off, cy + dy * step * 0.64 + dx * off); } });
  st.atoms.forEach((a, i) => {
    const w = a.el.length > 1 ? 0.62 : 0.5, p = pos[i];
    txt(ctx, a.el, p.x, p.y, { size, weight: 700, align: "center" });
    if (!dots) return;
    const busy = i ? [(PLACES[i - 1] + 2) % 4] : st.bonds.map((_, k) => PLACES[k]);
    (a.lone === 1 && n === 1 ? [(busy[0] + 2) % 4] : [3, 1, 2, 0]).filter(x => !busy.includes(x)).slice(0, a.lone).forEach(side => { const [dx, dy] = SIDES[side], q = { x: p.x + dx * size * w, y: p.y + dy * size * 0.62 }; ctx.fillStyle = "#7a2f8f"; for (const k of [-1, 1]) oval(ctx, q.x + dy * k * size * 0.14, q.y + dx * k * size * 0.14, Math.max(1, size * 0.07)); });
  });
}
function shareScene(ctx, s, g, ui) {
  const C = SHARE_CARDS(g), o = shareOrder(s), u = g.small ? 0.5 : 1, p = isWon(s) ? piece(s) : null, fixed = o.max === 1;
  drawBench(ctx, s, g, ui);
  drawStock(ctx, C.tray, o.p, g, { off: fixed || s.pairs.length >= o.max, word: fixed ? "đã đủ 2 nguyên tử" : `thêm ${ELEMENTS[o.p].name.toLowerCase()}` });
  for (const [r, title, dots] of [[C.lewis, "Công thức Lewis", true], [C.plain, "Công thức cấu tạo", false]]) {
    const side = g.small ? null : r.w * 0.42;
    if (g.small) txt(ctx, title, r.x + r.w / 2, r.y + 10, { size: 9, weight: 700, color: SOFT, align: "center" });
    else block(ctx, p && !dots ? `${title}: ${BOND_NAMES[Number(s.pairs[0])]}` : title, r.x + 16, r.y + 10, side - 16, r.h - 20, { size: 15, weight: 700, color: SOFT });
    const area = g.small ? { x: r.x + 6, y: r.y + 15, w: r.w - 12, h: r.h - 19 } : { x: r.x + side, y: r.y + 8, w: r.w - side - 10, h: r.h - 16 };
    if (p) drawFormula(ctx, p.id, area, dots); else txt(ctx, "?", area.x + area.w / 2, area.y + area.h / 2, { size: g.small ? 22 : 42, weight: 800, color: "#b9a88a", align: "center" });
  }
}

// ---------- 3. the ruler ----------
/** A medal: two small enamel discs side by side. */
function medal(ctx, pair, x, y, r, { dim = 0, on = false } = {}) {
  ctx.save(); ctx.globalAlpha *= 1 - dim;
  shadow(ctx, r * 0.5, r * 0.2, () => { ctx.fillStyle = down(ctx, y - r, y + r, "#fbe3a0", "#a9761f"); rr(ctx, x - r * 2.15, y - r * 1.15, r * 4.3, r * 2.3, r * 1.15); ctx.fill(); });
  if (on) { ctx.strokeStyle = "#fff7d6"; ctx.lineWidth = r * 0.2; rr(ctx, x - r * 2.15, y - r * 1.15, r * 4.3, r * 2.3, r * 1.15); ctx.stroke(); }
  pair.forEach((el, i) => { const cx = x + (i ? 1 : -1) * r * 1.02, [light, dark, ink] = SKIN[el]; ctx.fillStyle = ball(ctx, cx, y, r, light, light, dark); disc(ctx, cx, y, r * 0.96); ctx.fill(); txt(ctx, el, cx, y + r * 0.06, { size: r * (el.length > 1 ? 1.05 : 1.25), weight: 800, color: ink, align: "center" }); });
  ctx.restore();
}
const medalSpots = g => { const t = RULER(g).tray, w = t.w / (OWN + 1); return Array.from({ length: OWN + 1 }, (_, i) => ({ x: t.x + (i + 0.5) * w, y: t.y + t.h * 0.42, r: g.small ? 10.5 : 25, w, h: t.h })); };
const viewDiscs = g => { const v = RULER(g).view, R = g.small ? 17 : 43; return { R, a: { x: v.x + (g.small ? 24 : 60), y: v.y + v.h * 0.42 }, b: { x: v.x + (g.small ? 98 : 262), y: v.y + v.h * 0.42 } }; };
const BOXES = [["nonpolar", "Không phân cực", "cặp chung ở giữa", "Δχ dưới 0,4"], ["polar", "Phân cực", "cặp chung lệch", "từ 0,4 tới dưới 1,7"], ["ionic", "Ion", "electron sang hẳn", "Δχ từ 1,7 trở lên"]];
function rulerScene(ctx, s, g, ui) {
  const L = RULER(g), sm = g.small, u = sm ? 0.5 : 1, [a, b] = medalOf(s), bond = bondFor(a, b), known = hungAs(s) !== null, d = ui.drag?.type === "medal" && ui.drag.moved ? ui.drag : null;
  // the pair on show
  const V = viewDiscs(g), { R } = V, mid = { x: (V.a.x + V.b.x) / 2, y: V.a.y }, span = (V.b.x - V.a.x) / 2 - R * 0.5, shift = known ? ui.pose.shift : 0, pr = sm ? 5 : 11;
  line(ctx, BRASS, 3 * u + 0.6, V.a.x, V.a.y, V.b.x, V.b.y);
  for (const [el, q, sign] of [[a, V.a, 1], [b, V.b, -1]]) {
    pendant(ctx, { ...q, el, R: R * 1.02, bare: 0 });
    txt(ctx, `χ = ${two(ELEMENTS[el].chi)}`, q.x, q.y + R + (sm ? 8.5 : 19), { size: sm ? 10 : 18, weight: 700, color: "#ffeecb", align: "center" });
    if (known && bond.type !== "nonpolar") { const toward = Math.sign(pairShift(a, b)) === -sign, ion = bond.type === "ionic", mark = ion ? chargeText((toward ? -1 : 1) * ELEMENTS[el].valence) : toward ? "δ−" : "δ+"; pill(ctx, mark, q.x + sign * -R * 0.95, q.y - R * 0.75, { size: sm ? 9 : 16, weight: 800, bg: toward ? "#e3ecff" : "#ffe6e2", color: toward ? "#1f459c" : "#a5231b" }); }
  }
  if (known) { const x = mid.x + shift * span; ctx.fillStyle = "rgba(255,226,150,.32)"; rr(ctx, x - pr * 1.25, mid.y - pr * 2.3, pr * 2.5, pr * 4.6, pr * 1.2); ctx.fill(); for (const k of [-1, 1]) pearl(ctx, x, mid.y + k * pr * 1.05, pr); }
  else { ctx.fillStyle = "#2a1033"; disc(ctx, mid.x, mid.y, pr * 1.7); ctx.fill(); txt(ctx, "?", mid.x, mid.y + 1, { size: pr * 2.4, weight: 800, color: BRASS, align: "center" }); }
  const tx = V.b.x + (sm ? 33 : 74), tw = L.view.x + L.view.w - tx, own = s.medal === OWN;
  if (known) {
    txt(ctx, deltaText(a, b), tx, L.view.y + L.view.h * 0.2, { size: sm ? 12.5 : 25, weight: 800, color: "#fff6e0", maxW: tw });
    txt(ctx, bond.type === "ionic" ? "Liên kết ion" : `Liên kết cộng hóa trị ${typeWords(bond.type)}`, tx, L.view.y + L.view.h * 0.52, { size: sm ? 11 : 20, weight: 700, color: "#ffdf8f", maxW: tw });
    txt(ctx, `${pretty(bond.formula.id)}: ${bond.compound.name}`, tx, L.view.y + L.view.h * 0.84, { size: sm ? 10 : 17, weight: 600, color: "#e9d5ee", maxW: tw });
  } else {
    txt(ctx, "Δχ = χ lớn − χ nhỏ = ?", tx, L.view.y + L.view.h * 0.3, { size: sm ? 13 : 26, weight: 800, color: "#fff6e0", maxW: tw });
    txt(ctx, own ? "chạm vào nguyên tử để đổi" : "kéo món này vào một hộp", tx, L.view.y + L.view.h * 0.7, { size: sm ? 10.5 : 18, weight: 600, color: "#ffdf8f", maxW: tw });
  }
  // the brass ruler
  const B = L.bar, X = v => B.x + (v / RULER_MAX) * B.w;
  shadow(ctx, 6 * u, 3 * u, () => { ctx.fillStyle = down(ctx, B.y, B.y + B.h, "#fbe3a0", "#d9a441", "#b27f28"); rr(ctx, B.x - 8 * u, B.y, B.w + 16 * u, B.h, 5 * u); ctx.fill(); });
  for (const [v0, v1, c] of [[0, THRESHOLDS.polar, "rgba(255,255,255,.55)"], [THRESHOLDS.polar, THRESHOLDS.ionic, "rgba(255,255,255,.2)"], [THRESHOLDS.ionic, RULER_MAX, "rgba(90,40,10,.18)"]]) { ctx.fillStyle = c; ctx.fillRect(X(v0), B.y + 2 * u, X(v1) - X(v0), B.h - 4 * u); }
  for (let i = 0; i <= RULER_MAX * 10 + 0.01; i++) { const big = i % 5 === 0; line(ctx, "#5c3a0c", big ? 1.8 * u + 0.2 : 1 * u + 0.1, X(i / 10), B.y + B.h, X(i / 10), B.y + B.h - B.h * (big ? 0.42 : 0.24)); }
  if (!sm) for (const v of [0, 1, 2, 3]) txt(ctx, String(v), X(v), B.y + B.h * 0.3, { size: 14, weight: 700, color: "#4a2d06", align: "center" });
  for (const v of [THRESHOLDS.polar, THRESHOLDS.ionic]) { line(ctx, "#a5231b", 3 * u + 0.4, X(v), B.y - 5 * u, X(v), B.y + B.h + 5 * u); txt(ctx, String(v).replace(".", ","), X(v) + (sm ? 3 : 6), B.y + B.h * (sm ? 0.42 : 0.3), { size: sm ? 8.5 : 15, weight: 800, color: "#8d1c14" }); }
  if (known) { const x = X(ui.pose.needle); ctx.fillStyle = "#fff6e0"; poly(ctx, x, B.y + 1 * u, x - 7 * u, B.y - 11 * u, x + 7 * u, B.y - 11 * u); pill(ctx, two(bond.deltaChi), x, B.y - (sm ? 9 : 21), { size: sm ? 8.5 : 14.5, weight: 800, lo: B.x, hi: B.x + B.w }); }
  // three boxes
  const row = [[], [], []];
  for (let i = 0; i <= OWN; i++) if (hungAs(s, i) !== null) row[TYPES.indexOf(bondFor(...medalOf(s, i)).type)].push(i);
  L.boxes.forEach((r, i) => {
    const over = d && inside(d, r, 4 * u), [, title, sub, range] = BOXES[i];
    paintBox(ctx, r, u, "#5a3066");
    if (over || ui.hover === `hang-${s.medal}-${i}`) { ctx.strokeStyle = "#fff0b8"; ctx.lineWidth = 4 * u; rr(ctx, r.x + 2 * u, r.y + 2 * u, r.w - 4 * u, r.h - 4 * u, 10 * u); ctx.stroke(); }
    txt(ctx, title, r.x + r.w / 2, r.y + (sm ? 13 : 25), { size: sm ? 11.5 : 20, weight: 800, color: "#fff6e0", align: "center", maxW: r.w - 12 * u });
    txt(ctx, sub, r.x + r.w / 2, r.y + (sm ? 25.5 : 48), { size: sm ? 9.5 : 15.5, weight: 600, color: "#ffdf8f", align: "center", maxW: r.w - 12 * u });
    txt(ctx, range, r.x + r.w / 2, r.y + r.h - (sm ? 9 : 16), { size: sm ? 9 : 15, weight: 700, color: "#e9d5ee", align: "center", maxW: r.w - 12 * u });
    const n = row[i].length, mr = sm ? (n > 3 ? 7 : 7.6) : 15.5, step = mr * 4.7;
    row[i].forEach((m, k) => { const c = Math.min(n, 3), line2 = k >= 3 ? 1 : 0, inRow = line2 ? n - 3 : c, x = r.x + r.w / 2 + ((k % 3) - (inRow - 1) / 2) * step, y = r.y + r.h * (n > 3 ? 0.47 : 0.58) + line2 * mr * 2.4; medal(ctx, medalOf(s, m), x, y, mr, { on: m === s.medal }); });
  });
  // the tray with medals still to be sorted
  medalSpots(g).forEach((m, i) => {
    const hung = hungAs(s, i) !== null, mine = i === s.medal, held = d?.i === i;
    if (mine) { ctx.fillStyle = "rgba(255,236,180,.2)"; rr(ctx, m.x - m.w / 2 + 3 * u, L.tray.y + 7 * u, m.w - 6 * u, L.tray.h - 14 * u, 8 * u); ctx.fill(); }
    if (!held) medal(ctx, medalOf(s, i), m.x, m.y, m.r, { dim: hung ? 0.62 : 0, on: mine });
    const word = hung ? (hangOk(s, i) ? "đúng ✓" : "sai ✗") : i === OWN ? "tự chọn" : "";
    if (word) txt(ctx, word, m.x, L.tray.y + L.tray.h - (sm ? 9.5 : 19), { size: sm ? 9 : 15, weight: 700, color: hung ? (hangOk(s, i) ? "#a6f0c0" : "#ffc2a5") : "#ffeecb", align: "center" });
  });
  if (d) medal(ctx, medalOf(s, d.i), d.x, d.y, medalSpots(g)[0].r * 1.2, { on: true });
}
const hangOk = (s, i) => { const b = bondFor(...medalOf(s, i)), c = TYPES[hungAs(s, i)]; return c === b.type || c === b.rule; };

// ---------- 4. the grain of salt ----------
const ION = { Na: { sign: "+", c: SKIN.Na, name: "Na⁺" }, Cl: { sign: "−", c: SKIN.Cl, name: "Cl⁻" } };
function ion(ctx, el, x, y, r, { word = true, glow = 0 } = {}) {
  const [light, dark, ink] = ION[el].c;
  if (glow) { ctx.fillStyle = `rgba(255,120,90,${0.45 * glow})`; oval(ctx, x, y, r * 1.35); }
  ctx.fillStyle = ball(ctx, x, y, r, "#ffffff", light, dark); disc(ctx, x, y, r); ctx.fill(); ctx.strokeStyle = "rgba(20,8,26,.35)"; ctx.lineWidth = Math.max(0.6, r * 0.05); ctx.stroke();
  txt(ctx, word ? ION[el].name : ION[el].sign, x, y + r * 0.05, { size: word ? r * 0.82 : r * 1.3, weight: 800, color: ink, align: "center" });
}
/** The six places around the Na⁺ in the middle: right, left, above, below, in front, behind (drawn obliquely). */
const slotSpots = g => { const { c, u } = SALT(g); return [[1, 0], [-1, 0], [0, -1], [0, 1], [-0.6, 0.52], [0.6, -0.52]].map(([x, y], k) => ({ x: c.x + x * u, y: c.y + y * u, r: u * (k === 4 ? 0.36 : k === 5 ? 0.28 : 0.32), k })); };
function hammer(ctx, x, y, k, rot = 0) {
  at(ctx, x, y, k, () => {
    line(ctx, "#5e3218", 15, 0, 0, 34, 118); line(ctx, "#b9733f", 9, 0, 0, 33, 115);
    ctx.fillStyle = down(ctx, -26, 24, "#f1f5f8", "#a9b6c2", "#66737f"); ctx.save(); ctx.rotate(-0.28); rr(ctx, -46, -22, 78, 42, 6); ctx.fill(); ctx.fillStyle = "#d9a441"; rr(ctx, -13, -25, 22, 48, 4); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fillRect(-40, -17, 62, 5); ctx.restore();
  }, rot);
}
const blockRect = g => { const { block: b } = SALT(g); return { x: b.x - b.u * 4.4, y: b.y - b.u * 2.9, w: b.u * 8.8, h: b.u * 5.8 }; };
function saltScene(ctx, s, g, ui) {
  const S = SALT(g), sm = g.small, u = sm ? 0.5 : 1, T = TRAY(g), d = ui.drag, k = placed(s), grow = ui.pose.grow;
  if (grow < 1) {
    ctx.save(); ctx.globalAlpha = 1 - grow;
    const spots = slotSpots(g), { c } = S, held = d?.type === "ion" && d.moved, near = held ? spots.filter(p => s.slots[p.k] === "0" && dist(p, d) < S.u * 0.5).sort((a, b) => dist(a, d) - dist(b, d))[0] : null;
    const put = p => {
      if (s.slots[p.k] === "1") return ion(ctx, "Cl", p.x, p.y, p.r);
      const hot = near?.k === p.k; ctx.fillStyle = hot ? "rgba(255,240,190,.3)" : "rgba(30,8,38,.4)"; disc(ctx, p.x, p.y, p.r); ctx.fill();
      ctx.strokeStyle = hot ? "#fff3c9" : BRASS; ctx.lineWidth = (hot ? 3.4 : 2) * u + 0.3; ctx.setLineDash([6 * u, 5 * u]); ctx.stroke(); ctx.setLineDash([]);
      txt(ctx, ["phải", "trái", "trên", "dưới", "trước", "sau"][p.k], p.x, p.y, { size: sm ? 8.8 : 15, weight: 600, color: "#e9d5ee", align: "center" });
    };
    if (s.g1 === "none") { // how many places there are is the question
      const gl = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, S.u * 1.15); gl.addColorStop(0, "rgba(255,226,150,.4)"); gl.addColorStop(1, "rgba(255,226,150,0)"); ctx.fillStyle = gl; disc(ctx, c.x, c.y, S.u * 1.15); ctx.fill();
      ion(ctx, "Na", c.x, c.y, S.u * 0.4);
      for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.3 + 0.05 * Math.sin(ui.clock + i); txt(ctx, "?", c.x + Math.cos(a) * S.u * 0.92, c.y + Math.sin(a) * S.u * 0.92, { size: sm ? 17 : 34, weight: 800, color: "rgba(255,223,143,.75)", align: "center" }); }
    } else {
      for (const p of spots) line(ctx, "rgba(226,179,82,.65)", 4 * u, c.x, c.y, p.x, p.y);
      put(spots[5]);
      ion(ctx, "Na", c.x, c.y, S.u * 0.24);
      [0, 1, 2, 3, 4].forEach(i => put(spots[i]));
    }
    if (ui.fly) { const p = spots[ui.fly.k] ?? spots[0], t = 1 - ui.fly.t, far = 1 + ease(t) * 1.6; ctx.globalAlpha = (1 - grow) * Math.min(1, ui.fly.t * 2.5); ion(ctx, "Na", c.x + (p.x - c.x) * far, c.y + (p.y - c.y) * far, S.u * 0.24, { glow: ui.fly.t }); }
    ctx.restore();
    const B = BOARD(g);
    if (s.g1 !== "none") pill(ctx, `Cl⁻ sát Na⁺: ${k}`, B.x + B.w - (sm ? 46 : 110), B.y + (sm ? 17 : 36), { size: sm ? 10.5 : 18, hi: B.x + B.w - (sm ? 8 : 18) });
  }
  if (grow > 0) {
    const { x, y, u: q } = S.block, p = ui.pose.split, slide = ease(clamp(p / 0.35, 0, 1)), push = p > 0.3 && p < 0.72 ? Math.sin(((p - 0.3) / 0.42) * Math.PI) : 0, sep = ease(clamp((p - 0.5) / 0.5, 0, 1));
    ctx.save(); ctx.globalAlpha = grow;
    const layer = (rows, dx, dy, rot) => { ctx.save(); ctx.translate(x + dx, y + dy); ctx.rotate(rot); for (const r of rows) for (let c = 0; c < 8; c++) { const plus = latticeCharge(r, c) > 0, shake = 0.6 * u * Math.sin(ui.clock * 9 + r * 3 + c * 5); ion(ctx, plus ? "Na" : "Cl", (c - 3.5) * q + shake, (r - 2) * q, q * (plus ? 0.4 : 0.56), { word: false, glow: (r === 1 || r === 2) ? push : 0 }); } ctx.restore(); };
    layer([2, 3, 4], -sep * q * 0.3, sep * q * 0.16, 0);
    layer([0, 1], q * slide + sep * q * 0.35, -sep * q * 0.92, sep * 0.07);
    if (push > 0.05) for (let c = 1; c < 8; c++) for (const w of [-1, 1]) line(ctx, `rgba(255,214,120,${push})`, 2.6 * u + 0.4, x + (c - 3.5) * q, y - q * 0.5, x + (c - 3.5) * q, y - q * 0.5 + w * q * 0.42);
    ctx.restore();
    if (s.split && p >= 1) txt(ctx, "tách phẳng ngay chỗ các ion cùng dấu gặp nhau", x + q * 0.4, y + q * 3.1, { size: sm ? 10 : 17, weight: 700, color: "#ffdf8f", align: "center" });
    if (!s.split) { const r = blockRect(g), a = 0.5 + 0.5 * Math.sin(ui.clock * 4); ctx.strokeStyle = `rgba(255,240,190,${0.35 + 0.4 * a})`; ctx.lineWidth = 2 * u + 0.4; ctx.setLineDash([9 * u, 7 * u]); line(ctx, ctx.strokeStyle, ctx.lineWidth, r.x, y - q * 0.5, r.x + r.w, y - q * 0.5); ctx.setLineDash([]); }
    // the hammer: on its place, in the hand, or striking the upper layers from the side
    const H = S.hammer;
    if (ui.swing > 0) { const t = 1 - ui.swing, a = t < 0.45 ? -1.1 * ease(t / 0.45) : -1.1 + 1.5 * ease(clamp((t - 0.45) / 0.2, 0, 1)); at(ctx, x - q * 5, y - q * 1.5, 1, () => hammer(ctx, -a * -30 * u, 0, H.k, a + 0.9)); }
    else if (d?.type === "hammer" && d.moved) hammer(ctx, d.x, d.y, H.k * 1.08, -0.35);
    else { if (!s.split) { ctx.fillStyle = `rgba(255,232,160,${0.12 + 0.12 * Math.sin(ui.clock * 4)})`; oval(ctx, H.x + 8 * u, H.y + 40 * u, 62 * u, 86 * u); } hammer(ctx, H.x, H.y, H.k); }
  }
  for (const [r, el, word] of [[T.m, "Na", "ion Na⁺"], [T.x, "Cl", "ion Cl⁻"]]) {
    const R = el === "Na" ? 0.24 * S.u : 0.32 * S.u, q = Math.min(R, r.h * 0.3), off = k === NEIGHBOURS || s.g1 === "none";
    ctx.save(); if (off) ctx.globalAlpha = 0.45;
    for (const [dx, dy] of [[-1.6, 0.1], [1.6, 0.1], [0, -0.06]]) ion(ctx, el, r.x + r.w / 2 + dx * q, r.y + r.h * 0.42 + dy * q, q * 0.92);
    ctx.restore(); txt(ctx, word, r.x + r.w / 2, r.y + r.h - (sm ? 9 : 17), { size: sm ? 10 : 15, weight: 700, color: "#ffeecb", align: "center" });
  }
  const c = T.card, cx = c.x + c.w / 2, seen = k === NEIGHBOURS;
  txt(ctx, seen ? "NaCl: tỉ lệ 1 Na⁺ : 1 Cl⁻" : "NaCl nghĩa là gì?", cx, c.y + c.h * 0.26, { size: sm ? 12 : 23, weight: 800, align: "center", maxW: c.w - 22 * u });
  block(ctx, seen ? `Mỗi Cl⁻ cũng có 6 Na⁺ quanh nó. Hạt muối cạnh 0,3 mm có khoảng ${grainText()} ion mỗi loại, nối nhau thành một khối.` : "Đặt ion quanh Na⁺ để tìm ra.", c.x + 12 * u + 2, c.y + c.h * 0.42, c.w - 24 * u - 4, c.h * 0.5, { size: sm ? 9.4 : 16, min: 8, weight: 600, color: SOFT, align: "center" });
  if (d?.type === "ion" && d.moved) ion(ctx, d.el, d.x, d.y, S.u * (d.el === "Na" ? 0.26 : 0.34));
}

// ---------- 5. heating ----------
/** A magnifier with a brass rim; `inner` draws the particles, clipped, around (0, 0) with radius R. */
function loupe(ctx, x, y, R, bg, inner, side = 1) {
  const a = 0.95 * side; line(ctx, "#5e3218", R * 0.17, x + Math.sin(a) * R, y + Math.cos(a) * R, x + Math.sin(a) * R * 1.42, y + Math.cos(a) * R * 1.42); line(ctx, "#b9733f", R * 0.1, x + Math.sin(a) * R, y + Math.cos(a) * R, x + Math.sin(a) * R * 1.4, y + Math.cos(a) * R * 1.4);
  shadow(ctx, R * 0.12, R * 0.05, () => { ctx.fillStyle = down(ctx, y - R, y + R, "#fbe3a0", "#c8922f", "#8a5f1c"); disc(ctx, x, y, R * 1.08); ctx.fill(); });
  ctx.save(); disc(ctx, x, y, R * 0.97); ctx.clip(); ctx.fillStyle = bg; ctx.fillRect(x - R, y - R, 2 * R, 2 * R); ctx.translate(x, y); inner(); ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = R * 0.05; ctx.beginPath(); ctx.arc(x, y, R * 0.86, 3.5, 4.4); ctx.stroke();
}
function water(ctx, x, y, r, rot) {
  for (const w of [-0.91, 0.91]) { const hx = x + Math.cos(rot + w) * r * 1.12, hy = y + Math.sin(rot + w) * r * 1.12; ctx.fillStyle = ball(ctx, hx, hy, r * 0.66, "#ffffff", "#f4f6fa", "#aab6c9"); disc(ctx, hx, hy, r * 0.64); ctx.fill(); if (r > 9) txt(ctx, "H", hx, hy + 0.5, { size: r * 0.72, weight: 800, color: "#2b2f45", align: "center" }); }
  ctx.fillStyle = ball(ctx, x, y, r, "#ffc4b8", "#e9705d", "#b92c22"); disc(ctx, x, y, r); ctx.fill(); if (r > 5) txt(ctx, "O", x, y + 0.5, { size: r * 1.1, weight: 800, color: "#fff", align: "center" });
}
const ICE = Array.from({ length: WATERS }, (_, i) => ({ x: ((i % 4) - 1.5) * 0.39 + (Math.floor(i / 4) % 2 ? 0.09 : -0.09), y: (Math.floor(i / 4) - 1) * 0.45, rot: ((i % 4) + Math.floor(i / 4)) % 2 ? 0.7 : 2.4 }));
function waterView(ctx, s, R, ui) {
  const t = ui.clock, m = ease(s.ice), gas = ui.pose.gas ?? 0;
  const list = ICE.map((q, i) => {
    const jig = 0.012 + 0.004 * (s.temp + 20) / 20, solid = { x: q.x + Math.sin(t * 11 + i * 2) * Math.min(jig, 0.018), y: q.y + Math.cos(t * 10 + i * 3) * Math.min(jig, 0.018) };
    const liquid = { x: q.x * 0.98 + 0.13 * Math.sin(t * (0.7 + 0.3 * rnd(i, 1)) + i * 1.7), y: q.y * 0.8 + 0.14 + 0.12 * Math.cos(t * (0.8 + 0.3 * rnd(i, 2)) + i * 2.3) };
    const tri = v => Math.asin(Math.sin(v)) * 2 / Math.PI, fx = tri(t * (0.9 + 0.5 * rnd(i, 3)) + i * 2.1), fy = tri(t * (0.8 + 0.6 * rnd(i, 4)) + i * 1.3); // straight flights, bouncing back
    const free = { x: 0.8 * fx * Math.sqrt(1 - fy * fy / 2), y: 0.8 * fy * Math.sqrt(1 - fx * fx / 2) }; // square to disc, so that they do not crowd at the rim
    const x = mix(mix(solid.x, liquid.x, m), free.x, gas), y = mix(mix(solid.y, liquid.y, m), free.y, gas), keep = Math.min(1, 0.8 / Math.hypot(x, y)); // every molecule stays in sight
    return { x: x * keep * R, y: y * keep * R, rot: q.rot + m * (t * (0.5 + 0.5 * rnd(i, 5)) * (i % 2 ? 1 : -1) + i) };
  });
  if (gas < 0.9) { ctx.setLineDash([R * 0.035, R * 0.035]); for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const l = dist(list[i], list[j]) / R; if (l < mix(0.53, 0.44, m)) line(ctx, `rgba(40,90,150,${(0.55 - 0.2 * m) * (1 - gas)})`, Math.max(1, R * 0.016), list[i].x, list[i].y, list[j].x, list[j].y); } ctx.setLineDash([]); }
  for (const q of list) water(ctx, q.x, q.y, R * 0.105, q.rot);
}
function saltView(ctx, m, R, t, heat) {
  const cell = 0.3, all = [];
  for (let r = -3; r <= 3; r++) for (let c = -3; c <= 3; c++) {
    const i = (r + 3) * 7 + c + 3, plus = latticeCharge(r, c) > 0, jig = 0.012 + 0.02 * heat;
    const solid = { x: c * cell + Math.sin(t * 13 + i * 2) * jig, y: r * cell + Math.cos(t * 12 + i * 3) * jig }, liquid = { x: c * cell * 1.1 + 0.1 * Math.sin(t * (0.9 + 0.5 * rnd(i, 1)) + i * 1.9), y: r * cell * 1.1 + 0.1 * Math.cos(t * (0.8 + 0.5 * rnd(i, 2)) + i * 2.7) };
    all.push({ el: plus ? "Na" : "Cl", x: mix(solid.x, liquid.x, m) * R, y: mix(solid.y, liquid.y, m) * R });
  }
  for (const q of all) ion(ctx, q.el, q.x, q.y, R * (q.el === "Na" ? 0.115 : 0.165), { word: false });
}
function flame(ctx, x, y, k, power, t) {
  ctx.fillStyle = down(ctx, y - 4 * k, y + 34 * k, "#d7a044", "#7d5617"); rr(ctx, x - 26 * k, y, 52 * k, 12 * k, 4 * k); ctx.fill(); rr(ctx, x - 9 * k, y + 8 * k, 18 * k, 26 * k, 3 * k); ctx.fill(); rr(ctx, x - 34 * k, y + 30 * k, 68 * k, 9 * k, 4 * k); ctx.fill();
  if (power <= 0) return;
  for (const [c, w, h] of [["rgba(255,140,50,.85)", 1, 1], ["#ffd36b", 0.62, 0.7], ["#8fd0ff", 0.36, 0.36]]) for (const o of [-1, 0, 1]) { const f = (1 + 0.12 * Math.sin(t * 13 + o * 2 + w * 5)) * (o ? 0.75 : 1), H = (22 + 34 * power) * k * h * f, W = 11 * k * w, X = x + o * 15 * k; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(X - W, y); ctx.quadraticCurveTo(X - W, y - H * 0.5, X + Math.sin(t * 9 + o) * 2 * k, y - H); ctx.quadraticCurveTo(X + W, y - H * 0.5, X + W, y); ctx.fill(); }
}
function dish(ctx, x, y, k, fill) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.fillStyle = "rgba(10,30,34,.35)"; oval(ctx, 0, 4, 84, 7);
  ctx.fillStyle = down(ctx, -56, 4, "#ffffff", "#d5dde3", "#98a5ae"); ctx.beginPath(); ctx.moveTo(-84, -56); ctx.quadraticCurveTo(-78, 2, -42, 3); ctx.lineTo(42, 3); ctx.quadraticCurveTo(78, 2, 84, -56); ctx.fill();
  ctx.fillStyle = "#7d8c95"; oval(ctx, 0, -56, 84, 15); ctx.save(); ctx.beginPath(); ctx.ellipse(0, -56, 80, 13, 0, 0, TAU); ctx.rect(-84, -130, 168, 74); ctx.clip(); fill(ctx); ctx.restore();
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, -56, 83, 14.5, 0, 0, TAU); ctx.stroke(); ctx.restore();
}
const tubeY = (g, T) => { const { tube: t } = MELT(g); return t.y0 + ((T - HEAT.min) / (HEAT.max - HEAT.min)) * (t.y1 - t.y0); };
const leverSpot = (g, s) => { const { tube: t } = MELT(g); return { x: t.x + (g.small ? 21 : 46), y: tubeY(g, s.lever) }; };
function meltScene(ctx, s, g, ui) {
  const M = MELT(g), sm = g.small, u = sm ? 0.5 : 1, t = ui.clock, [L0, L1] = M.lens, [D0, D1] = M.dish, power = s.lever > s.temp + 0.5 || s.temp > 30 ? clamp(0.25 + (s.lever - HEAT.min) / 1100, 0, 1) : 0, gas = ui.pose.gas ?? 0, wp = waterPhase(s), sp = saltPhase(s);
  loupe(ctx, L0.x, L0.y, M.R, wp === "ice" ? "#e4f2fb" : wp === "water" ? "#cfe7f7" : "#eef3f5", () => waterView(ctx, s, M.R, ui), 1);
  loupe(ctx, L1.x, L1.y, M.R, s.salt >= 1 ? "#ffe6c4" : "#f3eef6", () => saltView(ctx, ease(s.salt), M.R, t, clamp(s.temp / 800, 0, 1)), -1);
  const fk = M.k * 0.86; flame(ctx, D0.x, D0.y + 34 * M.k, fk, power, t); flame(ctx, D1.x, D1.y + 34 * M.k, fk, power, t + 3);
  dish(ctx, D0.x, D0.y, M.k, q => {
    const m = s.ice, level = 1 - gas;
    if (m > 0 && level > 0.02) { q.fillStyle = `rgba(90,176,226,${0.85 * m})`; oval(q, 0, -54, 79 * (0.35 + 0.65 * level), 12.5 * (0.35 + 0.65 * level)); }
    if (m < 1) for (const [x, y, r] of [[-30, -62, 30], [26, -60, 28], [-2, -78, 26]]) { const z = r * (1 - 0.75 * m), yy = y + 14 * m; q.save(); q.translate(x, yy); q.rotate(x * 0.01); q.globalAlpha = 0.95 - 0.5 * m; q.fillStyle = down(q, -z, z, "#ffffff", "#c9e8fa", "#8cc7ea"); rr(q, -z, -z * 0.8, 2 * z, z * 1.7, z * 0.28); q.fill(); q.strokeStyle = "#ffffff"; q.lineWidth = 2; q.stroke(); q.restore(); }
  });
  if (gas > 0.03 || (s.temp > 70 && wp !== "ice")) for (let i = 0; i < 6; i++) { const f = (t * 0.45 + i / 6) % 1; ctx.fillStyle = `rgba(255,255,255,${0.4 * Math.sin(f * Math.PI) * clamp((s.temp - 60) / 60, 0, 1)})`; oval(ctx, D0.x + (rnd(i, 9) - 0.5) * 90 * M.k + Math.sin(t * 2 + i) * 8 * M.k, D0.y - (64 + 66 * f) * M.k, (9 + 14 * f) * M.k); }
  dish(ctx, D1.x, D1.y, M.k, q => {
    const m = s.salt;
    if (m > 0) { q.fillStyle = `rgba(255,${Math.round(150 + 40 * Math.sin(t * 3))},60,${0.95 * m})`; oval(q, 0, -54, 79, 12.5); q.fillStyle = `rgba(255,236,170,${0.7 * m})`; oval(q, -20, -56, 30, 4); }
    if (m < 1) { const hot = clamp((s.temp - 520) / 300, 0, 1), h = 30 * (1 - m); q.fillStyle = down(q, -56 - h, -44, "#ffffff", hot > 0.02 ? `rgb(255,${Math.round(240 - 80 * hot)},${Math.round(235 - 130 * hot)})` : "#dfe6ee"); q.beginPath(); q.moveTo(-66, -52); q.quadraticCurveTo(-24, -58 - h * 1.7, 0, -58 - h); q.quadraticCurveTo(26, -58 - h * 1.5, 66, -52); q.quadraticCurveTo(0, -40, -66, -52); q.fill(); q.fillStyle = "rgba(130,150,175,.5)"; for (let i = 0; i < 26; i++) { const x = (rnd(i, 3) - 0.5) * 104; q.fillRect(x, -52 - (1 - Math.abs(x) / 62) * h * rnd(i, 4), 3, 3); } }
  });
  const state = { ice: "rắn", water: "lỏng", steam: "hơi" }[wp], size = sm ? 10 : 17;
  pill(ctx, `nước: ${state}`, D0.x, D0.y - 24 * M.k, { size, edge: BRASS_D }); pill(ctx, `muối ăn: ${sp === "melt" ? "lỏng" : "rắn"}`, D1.x, D1.y - 24 * M.k, { size, edge: BRASS_D });
  const W = waterBonds(), y = L0.y + M.R * 1.08 + (sm ? 9 : 20), told = s.seen >= 1;
  pill(ctx, told ? `${W.molecules} ${sm ? "" : "phân tử "}H₂O, đủ ${W.OH} liên kết O–H` : `${W.molecules} phân tử H₂O`, L0.x + (sm ? 0 : -30), y, { size: sm ? (told ? 9 : 9.5) : 15, bg: told ? "#d6f3e0" : CREAM, color: told ? GOOD : INK, lo: sm ? 2 : 14 });
  pill(ctx, sp === "melt" ? "ion Na⁺ và Cl⁻ rời chỗ" : "ion Na⁺ và Cl⁻ xen kẽ", L1.x + (sm ? 0 : 30), y, { size: sm ? 9.5 : 15, hi: g.sw - (sm ? 2 : 14) });
  // thermometer and its lever
  const T = M.tube, w = sm ? 13 : 28, yT = tubeY(g, s.temp), lev = leverSpot(g, s);
  paintCard(ctx, { x: T.x - (sm ? 39 : 90), y: T.y1 - (sm ? 18 : 40), w: sm ? 78 : 180, h: T.y0 - T.y1 + (sm ? 42 : 90) }, u);
  ctx.fillStyle = "#e9eef2"; rr(ctx, T.x - w / 2, T.y1 - 6 * u, w, T.y0 - T.y1 + 14 * u, w / 2); ctx.fill(); ctx.strokeStyle = "#8a97a1"; ctx.lineWidth = 1.6 * u; ctx.stroke();
  ctx.fillStyle = "#d2382c"; rr(ctx, T.x - w * 0.22, yT, w * 0.44, T.y0 + 12 * u - yT, w * 0.2); ctx.fill(); disc(ctx, T.x, T.y0 + 18 * u, w * 0.62); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.5)"; oval(ctx, T.x - w * 0.2, T.y0 + 13 * u, w * 0.14);
  for (let v = 0; v <= 900; v += 100) { const yy = tubeY(g, v), big = v % 200 === 0; line(ctx, INK, big ? 1.8 * u + 0.2 : 1 * u + 0.1, T.x - w / 2 - (big ? 10 : 6) * u, yy, T.x - w / 2 - 1, yy); if (big) txt(ctx, String(v), T.x - w / 2 - 13 * u, yy, { size: sm ? 9 : 15, weight: 700, align: "right" }); }
  txt(ctx, `${Math.round(s.temp)} °C`.replace("-", "−"), T.x, T.y1 - (sm ? 10.5 : 24), { size: sm ? 10.5 : 19, weight: 800, align: "center", color: "#a5231b" });
  const lock = question(s), hot = !lock && s.lever <= HEAT.min ? 0.5 + 0.5 * Math.sin(t * 4) : 0;
  if (hot) { ctx.fillStyle = `rgba(255,90,60,${0.3 * hot})`; oval(ctx, lev.x, lev.y, (sm ? 15 : 32)); }
  ctx.save(); ctx.globalAlpha = lock ? 0.45 : 1;
  shadow(ctx, 6 * u, 2 * u, () => { ctx.fillStyle = down(ctx, lev.y - 14 * u, lev.y + 14 * u, "#ff7d62", "#b92c22"); poly(ctx, T.x + w / 2, lev.y, T.x + w / 2 + 14 * u, lev.y - 13 * u, T.x + w / 2 + 14 * u, lev.y + 13 * u); rr(ctx, T.x + w / 2 + 12 * u, lev.y - 14 * u, sm ? 22 : 46, 28 * u, 7 * u); ctx.fill(); });
  for (const k of [-5, 0, 5]) line(ctx, "rgba(255,255,255,.75)", 1.8 * u, lev.x + (k - 1) * u, lev.y - 7 * u, lev.x + (k - 1) * u, lev.y + 7 * u);
  ctx.restore();
}

// ---------- 6. the lamp ----------
function beaker(ctx, i, x, y, k, { small = false } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  const id = SAMPLES[i].id;
  if (id === "melt") {
    ctx.fillStyle = "rgba(255,150,60,.35)"; oval(ctx, 0, -34, 54, 46);
    ctx.fillStyle = down(ctx, -66, 0, "#ffffff", "#c9d2d9", "#8b98a2"); ctx.beginPath(); ctx.moveTo(-42, -66); ctx.quadraticCurveTo(-38, -2, -20, 0); ctx.lineTo(20, 0); ctx.quadraticCurveTo(38, -2, 42, -66); ctx.fill(); ctx.fillStyle = "#ff9a3c"; oval(ctx, 0, -64, 39, 8); ctx.fillStyle = "#ffe19a"; oval(ctx, -8, -65, 16, 3);
  } else {
    ctx.fillStyle = "rgba(220,240,248,.34)"; rr(ctx, -40, -76, 80, 76, 8); ctx.fill();
    if (id === "salt") { ctx.fillStyle = down(ctx, -48, 0, "#ffffff", "#dbe3ec"); ctx.beginPath(); ctx.moveTo(-37, -4); ctx.lineTo(-37, -30); ctx.quadraticCurveTo(-10, -56, 6, -44); ctx.quadraticCurveTo(26, -38, 37, -26); ctx.lineTo(37, -4); ctx.fill(); ctx.fillStyle = "rgba(120,140,165,.55)"; for (let n = 0; n < 22; n++) ctx.fillRect((rnd(n, 1) - 0.5) * 68, -6 - rnd(n, 2) * 26, 3, 3); }
    else { ctx.fillStyle = down(ctx, -56, 0, "rgba(150,212,240,.9)", "rgba(80,160,210,.9)"); rr(ctx, -37, -56, 74, 53, 6); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.5)"; oval(ctx, 0, -56, 37, 5); }
    ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 3; rr(ctx, -40, -76, 80, 76, 8); ctx.stroke(); line(ctx, "rgba(255,255,255,.65)", 3, -30, -66, -30, -14);
  }
  ctx.restore();
}
const cupSpots = g => { const r = LAMP(g).shelf, w = r.w / SAMPLES.length; return SAMPLES.map((_, i) => ({ x: r.x + (i + 0.5) * w, y: r.y + r.h * (g.small ? 0.68 : 0.68), w, k: g.small ? 0.5 : 0.92 })); };
/** Particles between the two electrodes: cations drift to the − rod on the left, anions to the + rod on the right. */
function lampView(ctx, s, R, ui) {
  const x = sampleOf(s), t = ui.clock, big = R > 100;
  if (x.id === "salt") return saltView(ctx, 0, R, t, 0.1);
  const n = x.id === "melt" ? 26 : 12, wrap = v => ((((v + 1.1) % 2.2) + 2.2) % 2.2) - 1.1;
  if (x.id !== "melt") for (let i = 0; i < 26; i++) { const wx = (rnd(i, 21) - 0.5) * 2 + 0.05 * Math.sin(t + i), wy = (rnd(i, 22) - 0.5) * 2 + 0.05 * Math.cos(t * 1.2 + i); ctx.globalAlpha = 0.5; water(ctx, wx * R, wy * R, R * 0.05, i + t * 0.3); ctx.globalAlpha = 1; }
  for (let i = 0; i < n; i++) {
    const plus = i % 2 === 0, dense = x.id === "melt", lane = dense ? i >> 1 : i, lanes = dense ? n / 2 : n, y = ((lane + 0.5) / lanes - 0.5) * 1.7;
    if (x.id === "sugar") { if (i >= 7) break; const a = i * 1.047, far = i < 6 ? 0.58 : 0, sx = far * Math.cos(a) + 0.09 * Math.sin(t * 0.8 + i), sy = far * Math.sin(a) + 0.09 * Math.cos(t * 0.7 + i * 2), r = R * 0.15; ctx.fillStyle = down(ctx, sy * R - r, sy * R + r, "#ffffff", "#e8dcc0"); ctx.beginPath(); for (let k = 0; k < 6; k++) ctx.lineTo(sx * R + Math.cos(k * 1.047 + t * 0.2 + i) * r, sy * R + Math.sin(k * 1.047 + t * 0.2 + i) * r); ctx.closePath(); ctx.fill(); ctx.strokeStyle = "#a08650"; ctx.lineWidth = r * 0.1; ctx.stroke(); txt(ctx, "đường", sx * R, sy * R, { size: big ? 12 : 7.5, weight: 700, color: "#5a4520", align: "center" }); continue; }
    const v = (plus ? -1 : 1) * (0.2 + 0.1 * rnd(i, 7)) * ui.pose.open, px = wrap(((i * 0.618) % 1 - 0.5) * 2.2 + v * ui.drift), py = y + 0.03 * Math.sin(t * 3 + i * 2);
    if (x.id === "hcl" && plus) { const r = R * 0.085; ctx.fillStyle = ball(ctx, px * R, py * R, r, "#ffffff", "#ffffff", "#b7c2d6"); disc(ctx, px * R, py * R, r); ctx.fill(); txt(ctx, big ? "H⁺" : "+", px * R, py * R + 0.5, { size: r * (big ? 1.05 : 1.5), weight: 800, color: "#a5231b", align: "center" }); }
    else ion(ctx, plus ? "Na" : "Cl", px * R, py * R, R * (plus ? 0.105 : 0.14), { word: big });
  }
}
function lampScene(ctx, s, g, ui) {
  const L = LAMP(g), sm = g.small, u = sm ? 0.5 : 1, S = L.stand, k = S.k, x = sampleOf(s), known = tested(s) !== null, on = known && conducts(x), glow = ui.pose.lamp, d = ui.drag?.type === "cup" && ui.drag.moved ? ui.drag : null, B = L.bulb;
  // wires, lamp, battery, switch
  const rail = S.y - 214 * k, rx = [S.x - 24 * k, S.x + 24 * k], wire = (...p) => { track(ctx, "#1c2c36", 6 * u, ...p); track(ctx, "#ef7d5a", 2.6 * u, ...p); };
  wire(rx[0], rail + 20 * k, rx[0], rail - 20 * k, B.x + 60 * B.k, rail - 20 * k, B.x + 60 * B.k, B.y + 44 * B.k, B.x + 10 * B.k, B.y + 44 * B.k); wire(B.x, B.y + 50 * B.k, B.x, S.y + 38 * k, S.x + 132 * k, S.y + 38 * k, S.x + 132 * k, S.y - 10 * k); wire(rx[1], rail + 20 * k, rx[1], rail - 40 * k, S.x + 132 * k, rail - 40 * k, S.x + 132 * k, S.y - 60 * k);
  if (glow > 0.02) { const q = ctx.createRadialGradient(B.x, B.y, 0, B.x, B.y, 150 * B.k); q.addColorStop(0, `rgba(255,236,150,${0.9 * glow})`); q.addColorStop(1, "rgba(255,236,150,0)"); ctx.fillStyle = q; disc(ctx, B.x, B.y, 150 * B.k); ctx.fill(); }
  ctx.fillStyle = glow > 0.3 ? "#fff3b0" : "rgba(235,245,250,.85)"; disc(ctx, B.x, B.y, 38 * B.k); ctx.fill(); ctx.strokeStyle = "#d5e0e6"; ctx.lineWidth = 3 * B.k; ctx.stroke();
  line(ctx, glow > 0.3 ? "#ff8a1f" : "#5b6770", 3 * B.k, B.x - 12 * B.k, B.y + 26 * B.k, B.x - 9 * B.k, B.y - 4 * B.k, B.x, B.y + 6 * B.k, B.x + 9 * B.k, B.y - 4 * B.k, B.x + 12 * B.k, B.y + 26 * B.k);
  ctx.fillStyle = down(ctx, B.y + 30 * B.k, B.y + 54 * B.k, "#f4d587", "#8a5f1c"); rr(ctx, B.x - 17 * B.k, B.y + 32 * B.k, 34 * B.k, 24 * B.k, 4 * B.k); ctx.fill();
  if (known) pill(ctx, on ? "đèn sáng" : "đèn tối", B.x, B.y - (sm ? 30 : 58), { size: sm ? 11 : 18, bg: on ? "#fff3b0" : "#dde5ea", color: on ? "#6b4300" : INK, edge: on ? "#dca137" : "#7d8c95" });
  // battery
  const by = S.y - 32 * k, bx = S.x + 132 * k;
  ctx.fillStyle = down(ctx, by - 30 * k, by + 30 * k, "#3e4a56", "#1f2830"); rr(ctx, bx - 26 * k, by - 28 * k, 52 * k, 58 * k, 6 * k); ctx.fill(); ctx.fillStyle = "#e2703a"; rr(ctx, bx - 26 * k, by - 28 * k, 52 * k, 20 * k, 6 * k); ctx.fill(); txt(ctx, "+", bx, by - 17 * k, { size: 22 * k + (sm ? 2 : 0), weight: 800, color: "#fff", align: "center" }); txt(ctx, "pin", bx, by + 11 * k, { size: sm ? 9.5 : 16, weight: 700, color: "#fff", align: "center" });
  // stand with its base, the cup and the rods
  ctx.fillStyle = down(ctx, S.y, S.y + 26 * k, "#f4d587", "#8a5f1c"); rr(ctx, S.x - 92 * k, S.y, 184 * k, 20 * k, 6 * k); ctx.fill(); ctx.fillStyle = "#d9a441"; ctx.fillRect(S.x - 84 * k, rail, 8 * k, S.y - rail); rr(ctx, S.x - 90 * k, rail + 12 * k, 134 * k, 12 * k, 4 * k); ctx.fill();
  const hasCup = x && !(d && d.i === s.cup), dip = hasCup ? 0 : -26 * k;
  for (const [i, X] of rx.entries()) { ctx.fillStyle = down(ctx, rail, S.y, "#d5dde3", "#5b6770"); rr(ctx, X - 5 * k, rail + 16 * k, 10 * k, S.y - 40 * k - rail + dip, 3 * k); ctx.fill(); txt(ctx, i ? "+" : "−", X + (i ? 16 : -16) * k, rail + 40 * k, { size: sm ? 13 : 24, weight: 800, color: "#fff6e0", align: "center" }); }
  if (hasCup) beaker(ctx, s.cup, S.x, S.y, 1.22 * k); else { ctx.strokeStyle = d && inside(d, standZone(g)) ? "#fff3c9" : "rgba(255,240,200,.7)"; ctx.lineWidth = 2.5 * u; ctx.setLineDash([7 * u, 6 * u]); rr(ctx, S.x - 50 * k, S.y - 98 * k, 100 * k, 94 * k, 8 * k); ctx.stroke(); ctx.setLineDash([]); if (!d) txt(ctx, "đặt cốc", S.x, S.y - 22 * k, { size: sm ? 10 : 16, weight: 700, color: "#ffeecb", align: "center" }); }
  // the magnifier stays covered until the guess is made
  const bg = !x ? "#d8cfe0" : x.id === "melt" ? "#ffe0b8" : x.id === "salt" ? "#f3eef6" : "#bfdff2", R = L.lens.R;
  if (hasCup) { ctx.fillStyle = "rgba(255,250,220,.16)"; poly(ctx, S.x + 40 * k, S.y - 46 * k, L.lens.x - R * 0.5, L.lens.y - R * 0.9, L.lens.x - R * 0.5, L.lens.y + R * 0.92, S.x + 40 * k, S.y - 20 * k); }
  loupe(ctx, L.lens.x, L.lens.y, R, bg, () => {
    if (known) {
      lampView(ctx, s, R, ui);
      for (const [sx, w] of [[-1, "−"], [1, "+"]]) { ctx.fillStyle = down(ctx, -R, R, "#c9d2d9", "#5b6770"); rr(ctx, sx * R * 0.93 - R * 0.09, -R * 0.62, R * 0.18, R * 1.24, R * 0.05); ctx.fill(); txt(ctx, w, sx * R * 0.9, 0, { size: R * 0.2, weight: 800, color: "#fff", align: "center" }); }
    } else { ctx.fillStyle = down(ctx, -R, R, "#74427f", "#432050"); ctx.fillRect(-R, -R, 2 * R, 2 * R); for (let i = -3; i <= 3; i++) line(ctx, "rgba(255,230,255,.12)", R * 0.06, i * R * 0.36, -R, i * R * 0.36 + R * 0.12, 0, i * R * 0.36, R); txt(ctx, x ? "?" : "kính lúp", 0, x ? 0 : 0, { size: x ? R * 0.9 : R * 0.24, weight: 800, color: "#ffdf8f", align: "center" }); }
  }, 1);
  // the shelf
  cupSpots(g).forEach((c, i) => {
    const y = L.shelf.y + L.shelf.h - (sm ? 9 : 17), v = tested(s, i);
    if (v === null && i !== s.cup && !d && (!x || known)) { ctx.fillStyle = `rgba(255,232,160,${0.14 + 0.12 * Math.sin(ui.clock * 4 + i)})`; oval(ctx, c.x, c.y - 36 * c.k, 62 * c.k, 54 * c.k); }
    if (i !== s.cup && d?.i !== i) beaker(ctx, i, c.x, c.y, c.k); else { ctx.strokeStyle = "rgba(255,240,200,.45)"; ctx.lineWidth = 1.6 * u; ctx.setLineDash([5 * u, 5 * u]); ctx.beginPath(); ctx.ellipse(c.x, c.y - 4 * u, 34 * c.k, 8 * c.k, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    txt(ctx, SAMPLES[i].tab, c.x, y, { size: sm ? 10 : 16, weight: 700, color: i === s.cup ? "#ffe29a" : "#fff0d8", align: "center" });
    if (v !== null) { const ok = conducts(SAMPLES[i]), q = { x: c.x + 38 * c.k + 4 * u, y: c.y - 66 * c.k, r: sm ? 7.5 : 14 }; ctx.fillStyle = ok ? "#fff3b0" : "#33424d"; disc(ctx, q.x, q.y, q.r); ctx.fill(); ctx.strokeStyle = ok ? "#dca137" : "#9fb0bb"; ctx.lineWidth = 2 * u; ctx.stroke(); if (ok) for (let r = 0; r < 8; r++) line(ctx, "#ffd36b", 2.2 * u, q.x + Math.cos(r * 0.785) * q.r * 1.25, q.y + Math.sin(r * 0.785) * q.r * 1.25, q.x + Math.cos(r * 0.785) * q.r * 1.6, q.y + Math.sin(r * 0.785) * q.r * 1.6); else line(ctx, "#e6edf2", 2.4 * u, q.x - q.r * 0.5, q.y - q.r * 0.5, q.x + q.r * 0.5, q.y + q.r * 0.5); }
  });
  if (d) beaker(ctx, d.i, d.x, d.y + 38 * k, 1.22 * k);
}
const standZone = g => { const { x, y, k } = LAMP(g).stand; return { x: x - 120 * k, y: y - 230 * k, w: 240 * k, h: 270 * k }; };

// ---------- the whole picture ----------
function sparkles(ctx, g, t) {
  const u = g.small ? 0.5 : 1;
  for (let i = 0; i < 44; i++) { const p = 1 - t, x = g.w * rnd(i, 41) + Math.sin(p * 6 + i) * 16 * u, y = g.top - 30 * u + p * (g.h - g.top) * (0.5 + 0.8 * rnd(i, 42)), r = (3 + 5 * rnd(i, 43)) * u; ctx.save(); ctx.globalAlpha = Math.min(1, t * 2.4); ctx.translate(x, y); ctx.rotate(p * 8 + i); ctx.fillStyle = ["#ffe29a", "#8fe0d6", "#f58a78", "#ffffff", "#86a4f5"][i % 5]; poly(ctx, 0, -r * 1.5, r, 0, 0, r * 1.5, -r, 0); ctx.fillStyle = "rgba(255,255,255,.6)"; poly(ctx, 0, -r * 1.5, r, 0, 0, 0); ctx.restore(); }
}
const SCENE = { give: giveScene, share: shareScene, ruler: rulerScene, salt: saltScene, melt: meltScene, lamp: lampScene };
/** Furniture of a job that does not move. */
function paintFurniture(q, g, job) {
  const u = g.small ? 0.5 : 1, T = TRAY(g);
  q.save(); q.translate(g.ox, g.oy);
  if (job === "give" || job === "share" || job === "salt" || job === "ruler") paintVelvet(q, BOARD(g), u);
  if (job === "give" || job === "salt") { paintBox(q, T.m, u); paintBox(q, T.x, u); paintCard(q, T.card, u); }
  if (job === "share") { const C = SHARE_CARDS(g); paintBox(q, C.tray, u); paintCard(q, C.lewis, u); paintCard(q, C.plain, u); }
  if (job === "ruler") paintBox(q, RULER(g).tray, u);
  if (job === "lamp") { const r = LAMP(g).shelf; shadow(q, 8 * u, 4 * u, () => { q.fillStyle = down(q, r.y, r.y + r.h, "#6f3b1b", "#4b2510"); rr(q, r.x, r.y, r.w, r.h, 10 * u); q.fill(); }); q.fillStyle = "rgba(255,222,170,.35)"; q.fillRect(r.x + 8 * u, r.y + 3 * u, r.w - 16 * u, 2 * u); }
  q.restore();
}
function draw(ctx, s, view) {
  const ui = wake(s), g = geo(view), size = `${g.small}|${view.w}x${view.h}|${s.job}`;
  if (ui.size !== size) { ui.size = size; ui.atoms = {}; ui.pearls = {}; }
  ui.dt = clamp(ui.clock - (ui.drawn ?? ui.clock), 0, 0.1); ui.drawn = ui.clock;
  ctx.save(); ctx.scale(g.k, g.k);
  sheet(ctx, s.job, g.w, g.h, g.k, q => { paintRoom(q, g); paintFurniture(q, g, s.job); });
  ctx.save(); ctx.translate(g.ox, g.oy); SCENE[s.job](ctx, s, g, ui); ctx.restore();
  ctx.fillStyle = "rgba(42,20,8,.88)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
  txt(ctx, footnote(s, g.small), g.w / 2, g.h - g.foot / 2 + 0.5, { size: g.small ? 9 : 13, weight: 500, color: "#ffeccb", align: "center", maxW: g.w - 8 });
  if (ui.party > 0) sparkles(ctx, g, ui.party);
  drawTabs(ctx, s, g); drawBubble(ctx, s, g);
  ctx.restore();
}

// ---------- pointer ----------
/** What lies under the finger: a tab, a button of the bubble, or a thing in the scene. */
function under(s, g, p) {
  const ui = wake(s), q = stagePoint(g, p), c = scenePoint(g, p), sm = g.small;
  const tab = tabsOf(g).find(b => inside(q, b)); if (tab) return { id: `job-${tab.id}`, press: true };
  const button = buttonsOf(stage().getContext("2d"), s, g).find(b => inside(q, b, sm ? 3 : 2)); if (button) return { ...button, press: true };
  if (q.y < g.top - 2) return null;
  if (s.job === "give" || s.job === "share") {
    const isGive = s.job === "give", T = TRAY(g), C = SHARE_CARDS(g), map = ui.map;
    if (isGive) { if (inside(c, T.m)) return { type: "stock", el: giveOrder(s).m, act: "add-m" }; if (inside(c, T.x)) return { type: "stock", el: giveOrder(s).x, act: "add-x" }; }
    else if (inside(c, C.tray)) return { type: "stock", el: shareOrder(s).p, act: "addp" };
    if (!map || !inside(c, BOARD(g))) return null;
    if (s.g1 === "none") return map.atoms.some(a => dist(c, a) < a.R * 1.2) ? { id: "locked", press: true } : null;
    if (!isWon(s)) { const e = map.pearls.map(x => ({ x, d: dist(c, x) })).filter(x => x.d < (sm ? 16 : 22)).sort((a, b) => a.d - b.d)[0]; if (e) return { type: "pearl", id: e.x.id, kind: e.x.kind, i: e.x.i, atom: e.x.atom, bond: e.x.bond, single: e.x.single, from: e.x.from, hoverId: `pearl-${e.x.id}` }; }
    const a = map.atoms.find(x => dist(c, x) < x.R * 0.62); if (!a) return null;
    const alone = isGive ? (a.kind === "m" ? s.nM : s.nX) <= 1 : a.i === 0 || s.pairs.length <= 1;
    return alone ? null : { type: "atom", key: a.key, act: isGive ? `rem-${a.kind}-${a.i}` : `remp-${a.i - 1}` };
  }
  if (s.job === "ruler") {
    const L = RULER(g), V = viewDiscs(g), i = medalSpots(g).findIndex(m => Math.abs(c.x - m.x) < m.w / 2 && inside(c, L.tray)), b = L.boxes.findIndex(r => inside(c, r));
    if (s.medal === OWN) for (const side of ["a", "b"]) if (dist(c, V[side]) < V.R * 1.2) return { id: `cycle-${side}`, press: true };
    if (i >= 0) return hungAs(s, i) === null ? { type: "medal", i, act: `pick-${i}` } : { id: `pick-${i}`, press: true };
    if (b >= 0 && hungAs(s) === null) return { id: `hang-${s.medal}-${b}`, press: true };
    if (dist(c, { x: (V.a.x + V.b.x) / 2, y: V.a.y }) < V.R * 2 && hungAs(s) === null) return { type: "medal", i: s.medal, act: "" };
    return null;
  }
  if (s.job === "salt") {
    const T = TRAY(g), S = SALT(g);
    if (s.g1 === "none") return inside(c, T.m) || inside(c, T.x) || dist(c, S.c) < S.u ? { id: "locked", press: true } : null;
    if (placed(s) < NEIGHBOURS) { if (inside(c, T.m)) return { type: "ion", el: "Na" }; if (inside(c, T.x)) return { type: "ion", el: "Cl" }; }
    if (s.g2 !== "none" && !s.split && inside(c, centred(S.hammer.x + 8 * S.hammer.k, S.hammer.y + 40 * S.hammer.k, 130 * S.hammer.k, 190 * S.hammer.k))) return { type: "hammer", act: "hammer" };
    return null;
  }
  if (s.job === "melt") {
    const M = MELT(g), l = leverSpot(g, s);
    if (inside(c, { x: M.tube.x - (sm ? 12 : 26), y: M.tube.y1 - 10, w: sm ? 56 : 110, h: M.tube.y0 - M.tube.y1 + 26 })) return question(s) ? { id: "locked", press: true } : { type: "lever", dy: dist(c, l) < (sm ? 18 : 40) ? l.y - c.y : 0 };
    return null;
  }
  const i = cupSpots(g).findIndex(q2 => Math.abs(c.x - q2.x) < q2.w / 2 && inside(c, LAMP(g).shelf));
  return i >= 0 ? { type: "cup", i, act: `cup-${i}` } : null;
}
function setLever(s, y, g) {
  const { tube: t } = MELT(g);
  s.lever = Math.round((HEAT.min + clamp((y - t.y0) / (t.y1 - t.y0), 0, 1) * (HEAT.max - HEAT.min)) / 10) * 10;
}
const free = s => [...s.pairs].findIndex((_, k) => { const t = shareTable(s); return t.atoms[k + 1].single && t.atoms[0].single; });
const lacking = s => Math.max(0, giveTable(s).nons.findIndex(a => a.lack));

const pointer = {
  down(p, s, api, view) {
    const ui = wake(s), g = geo(view), h = under(s, g, p);
    if (!h) return false;
    if (h.press) { ui.press = h.id; return true; }
    const c = scenePoint(g, p);
    ui.trial = null;
    ui.drag = { ...h, sx: c.x, sy: c.y, x: c.x, y: c.y, moved: false };
    if (h.type === "lever") { setLever(s, c.y + h.dy, g); api.sync(); }
    return true;
  },
  move(p, s, api, view) {
    const ui = wake(s), d = ui.drag; if (!d) return;
    const g = geo(view), c = scenePoint(g, p);
    d.x = c.x; d.y = c.y;
    if (!d.moved && Math.hypot(c.x - d.sx, c.y - d.sy) > (g.small ? 4 : 6)) d.moved = true;
    if (d.type === "lever") { setLever(s, c.y + d.dy, g); if (s.lever !== d.last) { d.last = s.lever; api.sync(); } }
  },
  up(p, s, api, view) {
    const ui = wake(s), g = geo(view), d = ui.drag;
    if (ui.press) {
      const id = ui.press, h = under(s, g, p); ui.press = null;
      if (h?.id !== id) return;
      if (id === "locked") { ui.nudge = 1; return; }
      if (id.startsWith("job-")) begin(s, api, id.slice(4)); else act(s, api, id);
      return;
    }
    if (!d) return;
    const land = d.type === "pearl" && d.moved ? landing(s, ui, d) : null, c = { x: d.x, y: d.y };
    ui.drag = null;
    const miss = () => { s._note = { kind: "miss" }; ui.nudge = 0.5; api.sync(); };
    if (d.type === "lever") { api.emit("param", { key: "lever", value: s.lever }, "param"); return; }
    if (d.type === "pearl") {
      if (!d.moved) { // a tap: the plainest move for this pearl
        if (s.job === "give") { if (d.kind === "m") act(s, api, `give-${d.i}-${lacking(s)}`); else if (d.from !== undefined) act(s, api, `back-${d.from}-${d.i}`); }
        else if (d.bond === undefined && d.single) act(s, api, `share-${d.atom ? d.atom - 1 : Math.max(0, free(s))}`);
        return;
      }
      if (land?.id === "metal") { s._note = { kind: "metal" }; ui.nudge = 0.5; api.sync(); } else if (land) act(s, api, land.id); else miss();
    } else if (d.type === "stock") { if (!d.moved || inside(c, BOARD(g))) act(s, api, d.act); }
    else if (d.type === "atom") { if (d.moved && !inside(c, BOARD(g), -4)) act(s, api, d.act); }
    else if (d.type === "medal") {
      const b = RULER(g).boxes.findIndex(r => inside(c, r, 4));
      if (d.moved && b >= 0) act(s, api, `hang-${d.i}-${b}`); else if (d.act) act(s, api, d.act);
    } else if (d.type === "ion") {
      const spots = slotSpots(g).filter(q => s.slots[q.k] === "0"), near = spots.filter(q => dist(q, c) < SALT(g).u * 0.5).sort((a, b) => dist(a, c) - dist(b, c))[0];
      if (!d.moved) act(s, api, `ion-${d.el}-${spots[0]?.k}`); else if (near) act(s, api, `ion-${d.el}-${near.k}`); else if (inside(c, BOARD(g))) miss();
    } else if (d.type === "hammer") { if (!d.moved || inside(c, blockRect(g), 10)) act(s, api, "hammer"); }
    else if (d.type === "cup") { if (!d.moved || inside(c, standZone(g))) act(s, api, d.act); }
  },
  hover(p, s, api, view) {
    const ui = wake(s), h = under(s, geo(view), p);
    ui.hover = h?.hoverId ?? h?.id ?? null;
    stage().style.cursor = !h ? "" : h.press ? "pointer" : h.type === "lever" ? "ns-resize" : "grab";
  },
};

// ---------- the clock ----------
function step(s, dt, api) {
  const ui = wake(s), pose = ui.pose, near = (key, to, r) => { pose[key] = (pose[key] ?? to) + (to - (pose[key] ?? to)) * (1 - Math.exp(-r * dt)); };
  ui.clock += dt;
  ui.nudge = Math.max(0, ui.nudge - dt * 2); ui.party = Math.max(0, ui.party - dt * 0.4); ui.hold = Math.max(0, (ui.hold ?? 0) - dt); ui.swing = Math.max(0, ui.swing - dt * 1.1);
  if (ui.trial && (ui.trial.t -= dt) <= 0) ui.trial = null;
  if (ui.fly && (ui.fly.t -= dt * 1.1) <= 0) ui.fly = null;
  if (s.job === "ruler") { const known = hungAs(s) !== null, pair = medalOf(s); near("shift", known ? pairShift(...pair) : 0, 5); near("needle", known ? bondFor(...pair).deltaChi : 0, 5); }
  if (s.job === "salt") { pose.grow = placed(s) === NEIGHBOURS && s.g2 !== "none" ? Math.min(1, pose.grow + dt * 1.6) : 0; if (s.split && ui.swing < 0.42) pose.split = Math.min(1, pose.split + dt / 1.9); }
  if (s.job === "lamp") { const known = tested(s) !== null; pose.open = known ? Math.min(1, pose.open + dt * 2) : 0; near("lamp", known && conducts(sampleOf(s)) ? 1 : 0, 5); ui.drift = (ui.drift ?? 0) + dt; }
  if (s.job === "melt") {
    const before = s.seen;
    if (!question(s)) warm(s, dt);
    near("gas", waterPhase(s) === "steam" ? 1 : 0, 1.6);
    if (s.seen > before) { api.emit("melted", { substance: s.seen, temperature: s.seen === 1 ? HEAT.ice : HEAT.salt }, "result"); judge(s, api); }
    const key = `${waterPhase(s)}${saltPhase(s)}${s.seen}`;
    if (key !== ui.phase) { ui.phase = key; api.sync(); } // the panel repeats what the bubble says
  }
}

// ---------- panel ----------
/** Hands-on moves of the job as buttons, so that everything can be done from the keyboard too. */
function movesOf(s) {
  if (s.job === "give") {
    const o = giveOrder(s), t = giveTable(s); if (s.g1 === "none") return [];
    const i = Math.max(0, t.metals.findIndex(a => a.left)), j = lacking(s), b = t.metals.findIndex(a => a.lost), done = t.complete;
    return [
      { key: "a", id: `give-${i}-${j}`, label: `Cho hẳn 1 electron: ${o.m} → ${o.x}`, off: !t.spare }, { key: "b", id: `tryshare-${i}-${j}`, label: `Góp chung 1 cặp: ${o.m} và ${o.x}`, off: !t.spare || done }, { key: "c", id: `tryback-${j}-${i}`, label: `Cho hẳn 1 electron: ${o.x} → ${o.m}`, off: done },
      { key: "d", id: b < 0 ? "none" : `back-${b}-${t.metals[b].to.find(c => c !== "-")}`, label: "Trả lại 1 electron", off: b < 0 || done },
      { key: "e", id: "add-m", label: `Thêm 1 ${o.m}`, off: s.nM >= MAX_IONS }, { key: "f", id: "rem-m", label: `Bớt 1 ${o.m}`, off: s.nM <= 1 }, { key: "g", id: "add-x", label: `Thêm 1 ${o.x}`, off: s.nX >= MAX_IONS }, { key: "h", id: "rem-x", label: `Bớt 1 ${o.x}`, off: s.nX <= 1 },
    ];
  }
  if (s.job === "share") {
    const o = shareOrder(s), t = shareTable(s), k = free(s), last = t.orders.findLastIndex(n => n > 0); if (s.g1 === "none") return [];
    return [
      { key: "a", id: `share-${Math.max(0, k)}`, label: "Góp chung 1 cặp electron", off: k < 0 }, { key: "b", id: `gift-${Math.max(0, k)}`, label: `Cho hẳn 1 electron: ${o.p} → ${o.c}`, off: k < 0 },
      { key: "c", id: `unshare-${Math.max(0, last)}`, label: "Tách 1 cặp chung", off: last < 0 || t.complete },
      ...(o.max > 1 ? [{ key: "d", id: "addp", label: `Thêm 1 ${o.p}`, off: s.pairs.length >= o.max }, { key: "e", id: "remp", label: `Bớt 1 ${o.p}`, off: s.pairs.length <= 1 }] : []),
    ];
  }
  if (s.job === "ruler" && hungAs(s) === null) return BOXES.map(([, title], i) => ({ key: `b${i}`, id: `hang-${s.medal}-${i}`, label: `Xếp ${medalOf(s).join("–")} vào hộp: ${title.toLowerCase()}` }));
  if (s.job === "salt" && s.g1 !== "none") {
    const k = s.slots.indexOf("0");
    if (k >= 0) return [{ key: "a", id: `ion-Cl-${k}`, label: "Đặt 1 Cl⁻ sát Na⁺" }, { key: "b", id: `ion-Na-${k}`, label: "Đặt 1 Na⁺ sát Na⁺" }];
    if (s.g2 !== "none") return [{ key: "c", id: "hammer", label: "Gõ búa", off: s.split }];
  }
  if (s.job === "lamp") return SAMPLES.map((x, i) => ({ key: `c${i}`, id: `cup-${i}`, label: `Đưa lên giá: ${x.tab}`, off: s.cup === i }));
  return [];
}
/** A group of buttons that follows the state. */
const buttonGroup = listOf => ({
  type: "custom",
  render(box, api) {
    let shown = "";
    return () => {
      const list = listOf(api.state), text = JSON.stringify(list);
      box.hidden = !list.length;
      if (text === shown) return;
      const focus = box.contains(document.activeElement) ? document.activeElement.dataset.key : null;
      shown = text;
      box.replaceChildren(...list.map(b => { const n = document.createElement("button"); n.type = "button"; n.textContent = b.label; n.dataset.key = b.key ?? b.id; n.disabled = !!b.off; n.addEventListener("click", () => act(api.state, api, b.id)); return n; }));
      if (focus) (box.querySelector(`[data-key="${focus}"]:not(:disabled)`) ?? box.querySelector("button:not(:disabled)"))?.focus();
    };
  },
});
const speech = { type: "custom", render(node, api) { const q = document.createElement("p"); q.className = "hint"; q.style.margin = "0"; q.setAttribute("aria-live", "polite"); node.append(q); return () => { const t = talk(api.state).text; if (q.textContent !== t) q.textContent = t; }; } };
const orders = (job, label, list) => ({ type: "select", key: job, label, options: list.map((o, i) => ({ value: o.id, label: `Món ${i + 1}: ${orderLabel({ job }, o.id, job)}` })) /* no formula here: it is what the question asks for */, visible: s => s.job === job, onChange(s) { startJob(s, job); restage(s); } });
const element = (side, label) => ({ type: "select", key: side, label, options: SYMBOLS.map(x => ({ value: x, label: `${ELEMENTS[x].name} ${x}, χ = ${two(ELEMENTS[x].chi)}` })), visible: s => s.job === "ruler", onChange(s) { setOwn(s, side, s[side]); } });

mount({
  slug: "lien-ket-hoa-hoc",
  version: "1.0.0",
  title: "Liên kết ion và liên kết cộng hóa trị",
  hint: "Đoán trước, rồi tự tay thử trên bàn thợ kim hoàn. Mỗi viên ngọc là 1 electron lớp ngoài cùng: kéo sang nguyên tử kia, hoặc thả vào khoảng giữa để góp chung.",
  initialState,
  sanitize,
  transport: false,
  step,
  draw,
  pointer,
  controls: [
    { type: "select", key: "job", label: "Việc đang làm", options: JOB_IDS.map(id => ({ value: id, label: JOBS[id].label })), onChange(s) { startJob(s, s.job); restage(s); } },
    speech,
    buttonGroup(s => { const q = question(s); return q ? q.options.map(o => ({ id: `say-${o.value}`, label: `Đoán: ${o.label}` })) : actions(s); }),
    { type: "select", key: "medal", label: "Món đang xem", options: [...MEDALS.map((m, i) => ({ value: i, label: `${m[0]}–${m[1]}` })), { value: OWN, label: "Cặp tự chọn" }], visible: s => s.job === "ruler", onChange(s) { s._note = null; wake(s).pose.shift = 0; } },
    buttonGroup(movesOf),
    { type: "slider", key: "lever", label: "Đun tới nhiệt độ", min: HEAT.min, max: HEAT.max, step: 10, visible: s => s.job === "melt", disabled: s => !!question(s), format: v => `${v} °C`.replace("-", "−") },
    { type: "heading", label: "Đổi món trên bàn", visible: s => ["give", "share", "ruler"].includes(s.job) },
    orders("give", "Món cho hẳn (liên kết ion)", GIVE_ORDERS),
    orders("share", "Món góp chung (cộng hóa trị)", SHARE_ORDERS),
    element("a", "Cặp tự chọn: nguyên tố thứ nhất"),
    element("b", "Cặp tự chọn: nguyên tố thứ hai"),
  ],
  readouts: [["Món đang làm", "made"], ["Electron ngoài cùng", "electrons"], ["Tổng điện tích", "charge"], ["Loại liên kết", "type"]].map(([label, key]) => ({ label, value: s => facts(s)[key] })),
});
