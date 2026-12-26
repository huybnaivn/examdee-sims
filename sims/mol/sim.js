import { mount, clamp } from "../../kit/v1/kit.js";
import {
  JOBS, JOB_IDS, SEEDS, SEED_MAX, SEED_ORDER, LADLE, ROPE, MARKS, NA, PACKS, PAIRS, LIGHT, HEAVY, STROKES, FLASKS, LABELS, JARS, ORDERS, SHOP_MAX,
  initialState, sanitize, startJob, substanceById, molarMass, pretty, num, sciText, power, massText, solidVolume, cubeSide, dotsOf, lift, relativeDensity,
  seedMass, seedOk, ladle, pour, emptyPan, sendSeeds, anchor, keepTenth, gulpCount, gulpMol, dropWidth, widthText,
  packName, isOpen, weighPack, pairOf, massA, molA, molB, boxed, box, addBar, checkMatch,
  gasesOf, pumpedMol, full, pump, cutStrings, pourWater, flaskOf, flaskReading, weighFlask, canLabel, stick, flaskMol,
  jarName, orderOf, orderMass, setGrams, takeJar, deliver, takeOrder, shopMol,
  phase, isWon, question, answer, revealed, actions, talk, cards, footnote, facts, markDone,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
// a floating market at sunrise: jade river, warm deck, enamel red, cream price cards
const INK = "#17343a", CREAM = "#fff8e6", PAPER = "#fffdf6", SOFT = "#4c666a", RED = "#cb3b2a", DEEP = "#8e2116", GOLD = "#f4b53a", TEAL = "#12706d", GOOD = "#17703f", WARN = "#a83a10";
const easeOut = t => 1 - (1 - t) ** 3;
const rnd = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => a + (b - a) * t;
const inside = (p, r, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
const centred = (x, y, w, h) => ({ x: x - w / 2, y: y - h / 2, w, h });

// each substance keeps one look in every job: light, dark, ink of its letters
const SKIN = {
  Fe: ["#a3adba", "#5d6878", "#fff"], Al: ["#e6edf4", "#9fb0c0", "#23364a"], Cu: ["#ee9c68", "#b4552a", "#fff"], S: ["#fbe169", "#d3a912", "#4d3a00"], Ag: ["#f4f7fb", "#aebaca", "#2b3a4e"],
  Mg: ["#cdd8d0", "#7f9187", "#1e2f27"], C: ["#6a6f78", "#2c2f35", "#fff"], H2O: ["#9bdcf6", "#2f8fce", "#fff"], C12H22O11: ["#ffffff", "#dccfb4", "#5a4520"], NaCl: ["#ffffff", "#c3d3de", "#23415a"],
  H2: ["#ff9a86", "#d9402d", "#fff"], He: ["#f9a3cf", "#c23c86", "#fff"], CH4: ["#c9a4f2", "#7a49bd", "#fff"], O2: ["#86c5fb", "#2467c2", "#fff"], CO2: ["#ffd06b", "#d1840f", "#3d2500"], Ar: ["#8fe0b4", "#1f8a56", "#fff"], N2: ["#a9b4f0", "#4a55b8", "#fff"],
};
const SEED_SKIN = { sen: ["#f8ecca", "#cfae6c"], gao: ["#ffffff", "#d8d2bf"], lac: ["#e9a886", "#a85a3a"] };

// ---------- drawing helpers ----------
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const oval = (ctx, x, y, a, b = a, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); ctx.fill(); };
const poly = (ctx, ...p) => { ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); };
const line = (ctx, color, width, ...p) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (p.length === 6) ctx.quadraticCurveTo(...p.slice(2)); else for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
};
const grad = (ctx, y0, y1, ...c) => { const g = ctx.createLinearGradient(0, y0, 0, y1); c.forEach((v, i) => g.addColorStop(i / (c.length - 1), v)); return g; };
const gradX = (ctx, x0, x1, ...c) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); c.forEach((v, i) => g.addColorStop(i / (c.length - 1), v)); return g; };
const at = (ctx, x, y, k, draw, rot = 0) => { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(k, k); draw(); ctx.restore(); };
const shadow = (ctx, blur, y, draw, color = "rgba(30,20,10,.32)") => { ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetY = y; draw(); ctx.restore(); };
function txt(ctx, text, x, y, { size = 14, weight = 600, color = INK, align = "left", halo, maxW } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  if (maxW) { const w = ctx.measureText(text).width; if (w > maxW) { size *= maxW / w; ctx.font = `${weight} ${size}px ${FONT}`; } }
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
/** Text in a box, set smaller until it fits, centred in height. */
function block(ctx, text, x, y, w, h, { size = 16, min = 8.5, weight = 600, color = INK, lh = 1.28 } = {}) {
  text = text.replace(/(\d) (?=(g|mg|kg|mol|L|mL|mm|amu|hạt|lần|gói)(?!\p{L}))/gu, "$1\u00a0"); // a number stays with its unit
  const t = wrap(ctx, text, w, h, size, min, weight, lh), step = t.size * lh;
  const y0 = y + (h - step * t.lines.length) / 2 + step / 2;
  t.lines.forEach((l, i) => txt(ctx, l, x, y0 + i * step, { size: t.size, weight, color }));
}
const measure = (ctx, text, size, weight) => { ctx.font = `${weight} ${size}px ${FONT}`; return ctx.measureText(text).width; };
/** A pill of text centred on x, y; stays inside lo…hi. */
function pill(ctx, text, x, y, { size = 12, color = INK, bg = PAPER, edge, lo = -1e9, hi = 1e9, weight = 700 } = {}) {
  const w = measure(ctx, text, size, weight) + size * 1.1, h = size * 1.6;
  const cx = clamp(x, lo + w / 2, hi - w / 2);
  ctx.fillStyle = bg; rr(ctx, cx - w / 2, y - h / 2, w, h, h / 2.6); ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = size > 11 ? 1.6 : 1.1; ctx.stroke(); }
  txt(ctx, text, cx, y + size * 0.04, { size, weight, color, align: "center" });
  return { x: cx - w / 2, w };
}
const stage = () => document.querySelector("canvas");
const sheets = new Map();
/** Heavy drawing that does not move, painted once per size. */
function sheet(ctx, key, w, h, k, paint) {
  const px = k * (window.devicePixelRatio || 1);
  const id = `${key}|${Math.round(w)}|${Math.round(h)}|${px.toFixed(3)}`;
  let c = sheets.get(id);
  if (!c) {
    if (sheets.size > 24) sheets.clear();
    c = document.createElement("canvas");
    c.width = Math.ceil(w * px); c.height = Math.ceil(h * px);
    const q = c.getContext("2d");
    q.scale(px, px);
    paint(q);
    sheets.set(id, c);
  }
  ctx.drawImage(c, 0, 0, w, h);
}

// ---------- layout ----------
// Everything is laid out on a virtual stage at least 880 × 750 (large) or 360 × 385 (small) and scaled to the real one.
function geo(view) {
  const small = view.w < 640 || view.h < 500;
  const [W, H] = small ? [360, 385] : [880, 750];
  const k = Math.min(view.w / W, view.h / H);
  const w = view.w / k, h = view.h / k;
  const tabs = small ? 37 : 74;
  const bubble = small ? { x: 4, y: 40, w: w - 8, h: 80 } : { x: 12, y: 80, w: w - 24, h: 110 };
  const strip = { x: bubble.x, y: bubble.y + bubble.h + (small ? 3 : 8), w: bubble.w, h: small ? 29 : 48 };
  const foot = small ? 12 : 22;
  const top = strip.y + strip.h + (small ? 2 : 6);
  const box = small ? { w: 360, h: 219 } : { w: 880, h: 478 };
  const ox = (w - box.w) / 2, oy = top + Math.max(0, h - foot - top - box.h) * 0.6;
  return { small, k, w, h, tabs, bubble, strip, foot, top, ox, oy, sw: box.w, sh: box.h, deck: oy + (small ? 95 : 215) };
}
const pick = (g, big, small) => (g.small ? small : big);

/** Where the things of each job stand, in scene coordinates (0,0 = top left of the job's own box). */
const PLACE = {
  seeds: g => pick(g,
    { scale: [450, 452, 1.35], pivot: [268, 196, 1], ladle: [108, 400, 1], trays: [748, 300, 1] },
    { scale: [180, 213, 0.66], pivot: [90, 88, 0.48], ladle: [44, 186, 0.52], trays: [306, 118, 0.52] }),
  shop: g => pick(g,
    { scale: [450, 452, 1.35], pivot: [268, 196, 1], jars: [38, 372, 54, 88], customer: [752, 194, 1] },
    { scale: [176, 168, 0.52], pivot: [92, 74, 0.44], jars: [4, 172, 46, 44], customer: [302, 84, 0.52] }),
  gulp: g => pick(g, { rope: [46, 834, 146], glass: [230, 452, 1], lens: [610, 338, 104] }, { rope: [16, 344, 65], glass: [84, 211, 0.55], lens: [262, 166, 45] }),
  mole: g => pick(g, { scale: [440, 316, 1.14], cols: [110, 330, 550, 770], row: [328, 146], cm: 13.5 }, { scale: [180, 136, 0.49], cols: [45, 135, 225, 315], row: [141, 76], cm: 6.9 }),
  mass: g => pick(g, { beam: [440, 56, 264, 144], pan: 250, post: 334, stockA: [168, 408, 190, 116], stockB: [712, 408, 190, 116] }, { beam: [180, 20, 104, 53], pan: 124, post: 150, stockA: [68, 186, 100, 58], stockB: [292, 186, 100, 58] }),
  balloon: g => pick(g, { cols: [152, 440, 728], y: 104, R: 88, peg: 262, floor: 440, pump: [296, 456, 1], cutter: [584, 396, 1], cup: [170, 452, 1] }, { cols: [60, 180, 300], y: 44, R: 41, peg: 118, floor: 209, pump: [120, 214, 0.5], cutter: [240, 186, 0.52], cup: [62, 212, 0.55] }),
  flask: g => pick(g, { scale: [440, 368, 1.18], empty: [150, 356, 1], full: [730, 356, 1], tags: [72, 384, 148, 78] }, { scale: [180, 164, 0.55], empty: [56, 160, 0.48], full: [304, 160, 0.48], tags: [4, 171, 70.4, 45] }),
};
const PAN = 170, PAN_HALF = 110; // scale drawing: height of the dish above the feet, and half its width
const panOf = (g, job) => { const [x, y, k] = PLACE[job](g).scale; return { x, y: y - PAN * k, half: PAN_HALF * k, k }; };

function tabsOf(g) {
  const w = (g.w - (g.small ? 4 : 16)) / JOB_IDS.length;
  return JOB_IDS.map((id, i) => ({ id, x: (g.small ? 2 : 8) + i * w, y: g.small ? 3 : 8, w, h: g.tabs - (g.small ? 4 : 10) }));
}

/** The row of buttons in the speech bubble: the answers of an open question, or what can be done now. */
function buttonsOf(ctx, s, g) {
  const q = question(s);
  const list = q ? q.options.map(o => ({ id: `say-${o.value}`, label: o.label, answer: true })) : actions(s);
  if (!list.length) return [];
  const { small, bubble } = g;
  const x0 = bubble.x + (small ? 50 : 112), room = bubble.x + bubble.w - (small ? 6 : 16) - x0;
  const gap = small ? 5 : 12, size = small ? 11.5 : 16, h = small ? 27 : 38;
  let widths = list.map(b => Math.max(measure(ctx, b.label, size, 700) + (small ? 16 : 34), small ? 48 : 110));
  const sum = widths.reduce((a, b) => a + b, 0) + gap * (list.length - 1);
  if (sum > room) widths = widths.map(w => (w * (room - gap * (list.length - 1))) / (sum - gap * (list.length - 1)));
  let x = x0;
  return list.map((b, i) => { const r = { ...b, x, y: bubble.y + bubble.h - h - (small ? 5 : 9), w: widths[i], h, size }; x += widths[i] + gap; return r; });
}

/**
 * Things in the scene that react to a finger. `drop` is the zone a carried thing must reach (scene coordinates),
 * `act` the command it triggers; a tap does the same. mode: carry | tilt | slide | pump | tap.
 */
function propsOf(s, g) {
  const P = PLACE[s.job](g), out = [], p = phase(s), sm = g.small;
  const add = (id, r, more) => out.push({ id, ...r, mode: "carry", ...more });
  if (s.job === "seeds" || s.job === "shop") {
    const pan = panOf(g, s.job), k = P.pivot[2];
    const over = { x: pan.x - pan.half - 12, y: pan.y - (sm ? 70 : 150), w: pan.half * 2 + 24, h: sm ? 100 : 190 };
    if (s.job === "seeds" ? s.count : s.grams) add("heap", centred(pan.x, pan.y - (sm ? 12 : 26), pan.half * 1.7, sm ? 40 : 76), { act: "take", drop: { not: over } });
    add("sack", { x: P.pivot[0] - 128 * k, y: P.pivot[1] - 176 * k, w: 190 * k, h: 190 * k }, { mode: "tilt", act: "dash" });
    if (s.job === "seeds") add("ladle", centred(P.ladle[0], P.ladle[1], 150 * P.ladle[2], 110 * P.ladle[2]), { act: "ladle", drop: over });
    else JARS.forEach((id, i) => { if (id !== s.jar) add(`jar-${id}`, { x: P.jars[0] + i * P.jars[2], y: P.jars[1], w: P.jars[2], h: P.jars[3] }, { act: `jar-${id}`, drop: { x: P.pivot[0] - 150 * k, y: P.pivot[1] - 200 * k, w: 330 * k, h: 260 * k } }); });
  } else if (s.job === "gulp") {
    const [x0, x1, y] = P.rope;
    if (p === "ask") add("buoy", centred(mix(x0, x1, s.buoy / ROPE), y + (sm ? 6 : 10), sm ? 46 : 80, sm ? 62 : 110), { mode: "slide" });
    else add("glass", centred(P.glass[0], P.glass[1] - 74 * P.glass[2], 130 * P.glass[2], 160 * P.glass[2]), { act: "tenth", drop: { x: 0, y: -20, w: g.sw, h: (sm ? 95 : 215) + 20 } });
  } else if (s.job === "mole") {
    const pan = panOf(g, "mole");
    PACKS.forEach((id, i) => s._ui.on === id ? add(`pack-${id}`, centred(pan.x, pan.y - (sm ? 24 : 48), sm ? 60 : 130, sm ? 50 : 100), { act: "off", drop: { not: centred(pan.x, pan.y - (sm ? 6 : 20), pan.half * 2.2, sm ? 80 : 170) } }) : add(`pack-${id}`, centred(P.cols[i], P.row[0] + P.row[1] * 0.42, sm ? 82 : 180, P.row[1] * 0.84), { act: `pack-${id}`, drop: centred(pan.x, pan.y - (sm ? 6 : 20), pan.half * 2.5, sm ? 90 : 190) }));
  } else if (s.job === "mass") {
    const [bx, by, arm, rope] = P.beam;
    const zone = side => centred(bx + side * arm, by + rope - (sm ? 6 : 14), P.pan * 1.1, sm ? 110 : 220);
    if (!s.boxedA) add("box-a", centred(...P.stockA), { act: "box-a", drop: zone(-1) });
    else {
      if (s.bars) add("bar-off", centred(bx - arm, by + rope - (sm ? 24 : 48), P.pan * 0.9, sm ? 44 : 90), { act: "bar-off", drop: { not: zone(-1) } });
      if (s.boxedB) add("bar", centred(...P.stockA), { act: "bar", drop: zone(-1) });
    }
    if (!s.boxedB) add("box-b", centred(...P.stockB), { act: "box-b", drop: zone(1) });
  } else if (s.job === "balloon") {
    const [px, py, pk] = P.pump;
    if (!s.cut) add("pump", centred(px, py - 78 * pk, 120 * pk, 176 * pk), { mode: "pump", act: "pump" });
    if (!s.cut && full(s)) add("cutter", centred(P.cutter[0], P.cutter[1], 118 * P.cutter[2], 110 * P.cutter[2]), { act: "cut", drop: { x: 0, y: P.y, w: g.sw, h: P.peg - P.y + (sm ? 16 : 40) } });
    if (s.cut && !s.water && (p === "water" || p === "ask3")) add("cup", centred(P.cup[0], P.cup[1] - 46 * P.cup[2], 110 * P.cup[2], 120 * P.cup[2]), { act: "water", drop: centred(P.cols[1], P.y + P.R, P.R * 3, P.R * 4) });
  } else if (s.job === "flask") {
    const pan = panOf(g, "flask"), zone = centred(pan.x, pan.y - (sm ? 20 : 50), pan.half * 2.4, sm ? 110 : 230);
    for (const id of ["empty", "full"]) if (s._ui.on === id) add(id, centred(pan.x, pan.y - 66 * P[id][2], 120 * P[id][2], 140 * P[id][2]), { act: "off", drop: { not: zone } }); else add(id, centred(P[id][0], P[id][1] - 66 * P[id][2], 130 * P[id][2], 150 * P[id][2]), { act: id, drop: zone });
    const f = s._ui.on === "full" ? [pan.x, pan.y, P.full[2]] : P.full, home = centred(f[0], f[1] - 66 * f[2], 190 * f[2], 220 * f[2]);
    LABELS.forEach((id, i) => add(`tag-${id}`, { x: P.tags[0] + i * P.tags[2], y: P.tags[1], w: P.tags[2] - (sm ? 4 : 14), h: P.tags[3] }, { act: `tag-${id}`, drop: home }));
  }
  return out;
}

const scenePoint = (g, p) => ({ x: p.x / g.k - g.ox, y: p.y / g.k - g.oy });
const stagePoint = (g, p) => ({ x: p.x / g.k, y: p.y / g.k });
const hit = (drop, p) => (drop.not ? !inside(p, drop.not) : inside(p, drop));

// ---------- transient things ----------
const beamOf = s => 1 - Math.exp((-1.6 * (massA(s) - pairOf(s).mass)) / pairOf(s).mass); // the heavy side never sinks through the deck
const markOf = s => (s.anchored ? Math.log10(gulpCount(s)) : s.buoy);
const settledPose = s => ({ mark: markOf(s), away: s.cut && s.g3 !== "none" ? 1 : 0, reading: readingOf(s), beam: beamOf(s), r: Math.cbrt(pumpedMol(s)), fly: s.cut ? 1 : 0, sent: seedOk(s) || s.sent ? 1 : 0, wet: s.water ? 1 : 0, open: Object.fromEntries(PACKS.map(id => [id, isOpen(s, id) ? 1 : 0])) });

/** A state from the host (or a reset) shows its end position at once and reports nothing. */
function wake(s) {
  if (s._ui) return s._ui;
  s._ui = { clock: 0, tilt: 0, spill: 0, pose: settledPose(s), on: null, told: new Set(), filled: new Set(), nudge: 0, party: 0, hop: 0, push: 0, seen: `${s.job}` };
  for (const r of revealed(s)) s._ui.told.add(tellKey(s, r.q));
  if (s.job === "shop" && isWon(s)) s._ui.filled.add(s.order);
  if (s.job === "flask" || s.job === "mole") s._ui.on = null;
  return s._ui;
}
const tellKey = (s, q) => `${s.job}|${{ seeds: s.seed, mass: s.pair, balloon: s.light + s.heavy, flask: s.flask }[s.job] ?? ""}|${q}`;

/** What stands on the round scale right now, g. */
function readingOf(s) {
  if (s.job === "seeds") return seedMass(s);
  if (s.job === "shop") return s.grams;
  const on = s._ui?.on;
  if (s.job === "mole") return on ? molarMass(on) : 0;
  if (s.job === "flask") return on ? flaskReading(s, on === "full") : 0;
  return 0;
}
const capOf = s => ({ seeds: SEED_MAX * SEEDS[s.seed].one, shop: SHOP_MAX, mole: 400, flask: 1000 })[s.job] ?? 100;

// ---------- what the learner does: scene and panel both come through here ----------
function act(s, api, id) {
  const ui = wake(s);
  const refuse = () => { ui.nudge = 1; if (question(s)) ui.tip = 2.2; return false; };
  const jobNo = JOBS[s.job].no;
  if (id.startsWith("say-")) {
    const q = question(s), value = id.slice(4);
    const key = answer(s, value);
    if (!key) return refuse();
    if (s.job === "mole" && isWon(s)) ui.on = null; // all four back in a row, to be compared
    api.emit("guessed", { job: jobNo, question: Number(key[1]), choice: q.options.findIndex(o => o.value === value) + 1 }, "action");
  } else if (id === "next") return begin(s, api, JOB_IDS[(JOB_IDS.indexOf(s.job) + 1) % JOB_IDS.length]);
  else if (id === "again") return again(s, api);
  else if (id === "ladle") {
    if (s.g1 === "none" || !ladle(s, 1)) return refuse();
    api.emit("poured", { job: 1, mass: seedMass(s) }, "action");
  } else if (id === "take") {
    if (s.job === "seeds") { if (s.g1 === "none" || !ladle(s, -1)) return refuse(); } else setGrams(s, s.grams - 1);
    api.emit("poured", { job: jobNo, mass: readingOf(s) }, "action");
  } else if (id === "dash") {
    if (s.job === "seeds") { if (s.g1 === "none") return refuse(); pour(s, 5); } else setGrams(s, s.grams + 0.5);
    ui.spill = 0.35;
    api.emit("poured", { job: jobNo, mass: readingOf(s) }, "action");
  } else if (id === "clear") {
    if (s.job === "seeds") emptyPan(s); else setGrams(s, 0);
    api.emit("poured", { job: jobNo, mass: 0 }, "action");
  } else if (id === "send") {
    const ok = sendSeeds(s);
    if (ok === null) return refuse();
    ui.pose.sent = 0;
    if (!ok) ui.nudge = 0.6;
    api.emit("seeds-sent", { count: s.sent, error: s.sent - SEED_ORDER, correct: ok ? 1 : 0 }, "result");
  } else if (id === "anchor") {
    if (anchor(s) === null) return false;
    api.emit("anchored", { guess: s.buoy, actual: Math.log10(NA) }, "result");
  } else if (id === "tenth") {
    if (!keepTenth(s)) return refuse();
    ui.splash = 1;
    api.emit("divided", { times: s.tenths, particles: gulpCount(s) }, "action");
  } else if (id === "refill") {
    s.tenths = 0;
    api.emit("refilled", {}, "action");
  } else if (id.startsWith("pack-")) {
    const k = id.slice(5);
    if (!weighPack(s, k)) return refuse();
    ui.on = k;
    api.emit("weighed", { job: jobNo, item: PACKS.indexOf(k) + 1, mass: molarMass(k) }, "result");
  } else if (id === "box-a" || id === "box-b") {
    const side = id.at(-1);
    if (!box(s, side)) return refuse();
    api.emit("boxed", { side: side === "a" ? 1 : 2, mass: pairOf(s).mass, mol: side === "a" ? molA(s) : molB(s) }, "result");
  } else if (id === "bar" || id === "bar-off") {
    if (!addBar(s, id === "bar" ? 1 : -1)) return refuse();
    api.emit("bars-changed", { mass: massA(s) }, "action");
  } else if (id === "check") {
    const ok = checkMatch(s);
    if (ok === null) return refuse();
    if (!ok) ui.nudge = 0.6;
    api.emit("matched", { molA: molA(s), molB: molB(s), correct: ok ? 1 : 0 }, "result");
  } else if (id === "pump") {
    if (!pump(s)) return refuse();
    ui.push = 1;
    api.emit("pumped", { mol: pumpedMol(s) }, "action");
    if (full(s)) api.emit("balloons-full", { mol: 1, volume: 24.79 }, "result");
  } else if (id === "cut") {
    if (!cutStrings(s)) return refuse();
    ui.snip = 1;
    api.emit("strings-cut", {}, "action");
  } else if (id === "water") {
    if (!pourWater(s)) return refuse();
    api.emit("water-poured", { mass: 18, volume: 18 }, "action");
  } else if (id === "empty" || id === "full") {
    if (!weighFlask(s, id === "full")) return refuse();
    ui.on = id;
    api.emit("weighed", { job: jobNo, item: id === "empty" ? 1 : 2, mass: flaskReading(s, id === "full") }, "result");
  } else if (id.startsWith("tag-")) {
    const gas = id.slice(4), ok = stick(s, gas);
    if (ok === null) return refuse();
    if (!ok) ui.nudge = 0.6;
    ui.on = null;
    api.emit("labelled", { answer: LABELS.indexOf(gas) + 1, gas: LABELS.indexOf(flaskOf(s).gas) + 1, correct: ok ? 1 : 0 }, "result");
  } else if (id.startsWith("jar-")) {
    if (!takeJar(s, id.slice(4))) return false;
    api.emit("param", { key: "jar", value: s.jar }, "param");
  } else if (id === "deliver") {
    const ok = deliver(s);
    if (ok === null) return refuse();
    if (!ok) ui.nudge = 0.6;
    api.emit("delivered", { order: s.order, mass: s.given, mol: shopMol(s), correct: ok ? 1 : 0 }, "result");
  } else if (id === "off") {
    ui.on = null;
    return true;
  } else if (id === "order") {
    takeOrder(s, (s.order % ORDERS.length) + 1);
    api.emit("param", { key: "order", value: s.order }, "param");
  } else return false;
  judge(s, api);
  api.sync();
  return true;
}

/** Predictions that have just been settled, and a job that has just been finished. */
function judge(s, api) {
  const ui = wake(s);
  for (const r of revealed(s)) {
    const key = tellKey(s, r.q);
    if (ui.told.has(key)) continue;
    ui.told.add(key);
    if (r.right) api.emit("prediction-correct", { job: JOBS[s.job].no, question: r.q }, "goal");
  }
  if (!isWon(s)) return;
  const fresh = markDone(s);
  if (s.job === "shop") {
    if (ui.filled.has(s.order)) return;
    ui.filled.add(s.order);
    ui.party = 1;
    api.emit("order-filled", { order: s.order }, "goal");
  } else if (fresh) {
    ui.party = 1;
    api.emit("job-done", { job: JOBS[s.job].no }, "goal");
  } else if (ui.wonNow !== wonKey(s)) ui.party = 0.8;
  ui.wonNow = wonKey(s);
}
const wonKey = s => `${s.job}|${s.seed}|${s.pair}|${s.light}${s.heavy}|${s.flask}|${s.order}`;

/** Fresh scene for the chosen job; what the job had on stage is forgotten, the finished jobs are not. */
function restage(s) {
  const ui = wake(s);
  Object.assign(ui, { on: null, tilt: 0, spill: 0, snip: 0, splash: 0, wonNow: "", drag: null, back: null, nudge: 0, party: 0 });
  ui.pose = settledPose(s);
  ui.seen = s.job;
}
function begin(s, api, id) {
  startJob(s, id);
  restage(s);
  api.sync();
  api.emit("param", { key: "job", value: s.job }, "param");
  return true;
}
function again(s, api) {
  const turn = (list, v) => list[(list.indexOf(v) + 1) % list.length];
  const change = (key, value) => { s[key] = value; startJob(s, s.job); restage(s); api.sync(); };
  if (s.job === "seeds") { change("seed", turn(Object.keys(SEEDS), s.seed)); api.emit("param", { key: "seed", value: s.seed }, "param"); }
  if (s.job === "mass") { change("pair", (s.pair % PAIRS.length) + 1); api.emit("param", { key: "pair", value: s.pair }, "param"); }
  if (s.job === "flask") { change("flask", (s.flask % FLASKS.length) + 1); api.emit("param", { key: "flask", value: s.flask }, "param"); }
  if (s.job === "balloon") {
    if (s.light === LIGHT.at(-1)) s.heavy = turn(HEAVY, s.heavy);
    change("light", turn(LIGHT, s.light));
    api.emit("param", { key: "light", value: s.light }, "param");
  }
  return true;
}

// ---------- the market: sky, river, deck ----------
function paintRiver(ctx, g) {
  const { w, small } = g, deck = g.deck, hor = deck - (small ? 58 : 142), u = small ? 0.5 : 1;
  ctx.fillStyle = grad(ctx, 0, hor, "#8fd3d6", "#d9f0dc", "#ffeec4", "#ffd3a0"); ctx.fillRect(0, 0, w, hor + 2);
  const sun = [w * 0.76, hor - 16 * u];
  const glow = ctx.createRadialGradient(...sun, 0, ...sun, 210 * u); glow.addColorStop(0, "rgba(255,238,170,.95)"); glow.addColorStop(0.35, "rgba(255,214,130,.5)"); glow.addColorStop(1, "rgba(255,214,130,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, hor);
  ctx.fillStyle = "#fff6cf"; oval(ctx, ...sun, 34 * u);
  // far bank: haze, tree line, stilt houses, palms
  ctx.fillStyle = "#b9d9bd"; ctx.beginPath(); ctx.moveTo(0, hor);
  for (let i = 0; i <= 40; i++) ctx.lineTo((w * i) / 40, hor - (16 + 12 * Math.sin(i * 0.9) + 9 * rnd(i, 3)) * u);
  ctx.lineTo(w, hor); ctx.fill();
  ctx.fillStyle = "#6fae8c";
  for (let i = 0; i < 46; i++) oval(ctx, (w * i) / 45, hor - 2 * u, (16 + 12 * rnd(i, 5)) * u, (9 + 12 * rnd(i, 6)) * u);
  for (const [f, k] of [[0.05, 1.1], [0.13, 0.85], [0.36, 0.9], [0.57, 1.15], [0.64, 0.8], [0.93, 1.05]]) palm(ctx, w * f, hor + 2 * u, 62 * k * u, rnd(f * 50, 2) - 0.5);
  for (const [f, c] of [[0.22, "#c4623f"], [0.295, "#d79a4a"], [0.47, "#5f8fa0"], [0.86, "#c4623f"]]) stilt(ctx, w * f, hor + 4 * u, u, c);
  ctx.fillStyle = grad(ctx, hor, deck, "#d8ead0", "#7cc5b8", "#3b9a94"); ctx.fillRect(0, hor, w, deck - hor + 2);
  ctx.fillStyle = "rgba(70,130,105,.35)";
  for (let i = 0; i < 30; i++) oval(ctx, w * rnd(i, 21), hor + 5 * u, (20 + 26 * rnd(i, 8)) * u, 3 * u);
  ctx.fillStyle = "rgba(255,240,180,.75)";
  for (let i = 0; i < 26; i++) { const t = rnd(i, 11) ** 1.4; oval(ctx, sun[0] + (rnd(i, 12) - 0.5) * (30 + 90 * t) * u, hor + 5 * u + t * (deck - hor), (6 + 20 * rnd(i, 13)) * u, 1.3 * u); }
  ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.lineWidth = 1.2 * u + 0.3; ctx.lineCap = "round";
  for (let i = 0; i < 44; i++) { const t = rnd(i, 31), x = w * rnd(i, 32), y = hor + 8 * u + t * (deck - hor - 12 * u), l = (8 + 26 * t) * u; ctx.beginPath(); ctx.moveTo(x - l, y); ctx.quadraticCurveTo(x, y - 3 * u, x + l, y); ctx.stroke(); }
}
function palm(ctx, x, y, h, lean) {
  line(ctx, "#5b7d5c", h * 0.06, x, y, x + lean * h * 0.2, y - h * 0.55, x + lean * h * 0.5, y - h);
  const [cx, cy] = [x + lean * h * 0.5, y - h];
  for (let i = 0; i < 7; i++) { const a = -Math.PI * (0.02 + (0.96 * i) / 6), l = h * 0.42; line(ctx, i % 2 ? "#4f9069" : "#3f7f5b", h * 0.055, cx, cy, cx + Math.cos(a) * l * 0.7, cy + Math.sin(a) * l * 0.75, cx + Math.cos(a) * l * 1.1, cy + Math.sin(a) * l * 0.25 + l * 0.3); }
}
function stilt(ctx, x, y, u, roof) {
  ctx.fillStyle = "#7a5638"; for (const d of [-20, -7, 7, 20]) ctx.fillRect(x + d * u - 1, y - 16 * u, 2.4 * u, 18 * u);
  ctx.fillStyle = "#e6cfa2"; ctx.fillRect(x - 24 * u, y - 34 * u, 48 * u, 19 * u);
  ctx.fillStyle = "#8a5a3a"; ctx.fillRect(x - 5 * u, y - 30 * u, 10 * u, 15 * u);
  ctx.fillStyle = "#fff0b8"; ctx.fillRect(x - 19 * u, y - 29 * u, 8 * u, 7 * u); ctx.fillRect(x + 11 * u, y - 29 * u, 8 * u, 7 * u);
  ctx.fillStyle = roof; poly(ctx, x - 31 * u, y - 32 * u, x - 14 * u, y - 48 * u, x + 14 * u, y - 48 * u, x + 31 * u, y - 32 * u);
}
/** A market boat with its goods hung on a pole, the way sellers there advertise. Origin: middle of the water line. */
function boat(ctx, tone, fruit) {
  ctx.fillStyle = "rgba(20,70,70,.25)"; oval(ctx, 0, 4, 98, 7);
  line(ctx, "#8d6b35", 4, 52, -20, 50, -118);
  fruit.forEach((c, i) => { const y = -106 + i * 21; line(ctx, "#6d5228", 1.6, 50, y - 6, 38 - (i % 2) * -24, y); ctx.fillStyle = c; oval(ctx, 38 + (i % 2) * 24, y + 8, 8.5, 9.5); ctx.fillStyle = "rgba(255,255,255,.35)"; oval(ctx, 35.5 + (i % 2) * 24, y + 5, 2.6, 3); });
  ctx.fillStyle = grad(ctx, -64, -16, "#d8b877", "#a77b3e"); ctx.beginPath(); ctx.moveTo(-58, -18); ctx.quadraticCurveTo(-56, -62, -18, -62); ctx.quadraticCurveTo(20, -62, 22, -18); ctx.fill();
  for (const x of [-46, -32, -18, -4, 10]) line(ctx, "rgba(110,75,30,.5)", 1.6, x, -20, x + 1, -57);
  ctx.fillStyle = "#4b3322"; ctx.beginPath(); ctx.ellipse(-18, -18, 24, 26, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = grad(ctx, -24, 6, "#8a5530", "#5b3218"); ctx.beginPath(); ctx.moveTo(-104, -30); ctx.quadraticCurveTo(-60, -14, 0, -16); ctx.quadraticCurveTo(66, -14, 106, -32); ctx.quadraticCurveTo(92, 4, 58, 6); ctx.lineTo(-62, 6); ctx.quadraticCurveTo(-94, 4, -104, -30); ctx.fill();
  ctx.fillStyle = tone; ctx.beginPath(); ctx.moveTo(106, -32); ctx.quadraticCurveTo(92, 4, 60, 6); ctx.quadraticCurveTo(76, -12, 78, -21); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff"; oval(ctx, 84, -11, 6.4, 5); ctx.fillStyle = "#1b1b1b"; oval(ctx, 85, -11, 3, 3.6);
}
function paintDeck(ctx, g, sign) {
  const { w, h, small } = g, y = g.deck, u = small ? 0.5 : 1;
  ctx.fillStyle = grad(ctx, y, h, "#d8a263", "#bb7f45", "#8e5a30"); ctx.fillRect(0, y, w, h - y);
  const rows = small ? 6 : 8;
  let yy = y + 16 * u;
  for (let i = 0; i < rows; i++) { // boards widen towards the viewer
    const hh = ((h - y) / rows) * (0.55 + (0.9 * i) / rows);
    ctx.fillStyle = i % 2 ? "rgba(255,220,160,.12)" : "rgba(90,45,15,.08)"; ctx.fillRect(0, yy, w, hh);
    ctx.fillStyle = "rgba(80,40,12,.45)"; ctx.fillRect(0, yy, w, 1.6 * u + 0.4);
    for (let j = 0; j < 5; j++) { const x = w * ((j + rnd(i, 41)) / 5); ctx.fillRect(x, yy, 1.4 * u + 0.4, hh); ctx.fillStyle = "rgba(70,35,10,.5)"; oval(ctx, x + 6 * u, yy + hh * 0.3, 1.8 * u); oval(ctx, x + 6 * u, yy + hh * 0.7, 1.8 * u); ctx.fillStyle = "rgba(80,40,12,.45)"; }
    ctx.strokeStyle = "rgba(100,55,20,.18)"; ctx.lineWidth = u;
    for (let j = 0; j < 7; j++) { const x = w * rnd(i * 7 + j, 43), q = yy + hh * rnd(i, j + 44); ctx.beginPath(); ctx.moveTo(x, q); ctx.quadraticCurveTo(x + 40 * u, q - 3 * u, x + 90 * u, q); ctx.stroke(); }
    yy += hh;
  }
  // the gunwale, painted red with a green line, as river boats have it
  ctx.fillStyle = grad(ctx, y - 9 * u, y + 17 * u, "#e2553f", "#b2321f"); ctx.fillRect(0, y - 9 * u, w, 26 * u);
  ctx.fillStyle = "#2c8a74"; ctx.fillRect(0, y + 3 * u, w, 5 * u);
  ctx.fillStyle = "rgba(255,235,200,.55)"; ctx.fillRect(0, y - 9 * u, w, 2.4 * u);
  ctx.fillStyle = "rgba(60,25,5,.28)"; ctx.fillRect(0, y + 17 * u, w, 7 * u);
  if (!small && sign) { ctx.fillStyle = "#7f1f13"; rr(ctx, 16, y - 7, 104, 22, 5); ctx.fill(); txt(ctx, "GHE MOL", 68, y + 4.6, { size: 16, weight: 800, color: "#ffe2a0", align: "center" }); }
}

function drawMarket(ctx, s, g) {
  const t = s._ui.clock, u = g.small ? 0.5 : 1;
  sheet(ctx, "river", g.w, g.h, g.k, q => paintRiver(q, g));
  const hor = g.deck - (g.small ? 58 : 142);
  const boats = [[0.17, 48, 0.72, "#d6402b", ["#f0b429", "#d9552c", "#7fae3a"], 1], [0.88, 62, 0.82, "#2d67b5", ["#8cba45", "#f0b429", "#c23b59"], -1]];
  for (const [f, dy, k, tone, fruit, dir] of boats) {
    if (s.job === "gulp" || (s.job === "shop" && s.order && dir < 0)) continue; // the rope of powers needs the water, the customer her berth
    ctx.save(); ctx.translate(g.w * f + Math.sin(t * 0.17 + f * 9) * 8 * u, hor + dy * u + Math.sin(t * 1.1 + f * 20) * 1.8 * u); ctx.rotate(Math.sin(t * 0.9 + f * 7) * 0.012); ctx.scale(dir * k * u, k * u); boat(ctx, tone, fruit); ctx.restore();
  }
  ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 1.4 * u + 0.2; ctx.lineCap = "round";
  for (let i = 0; i < 12; i++) { const a = (Math.sin(t * 0.8 + i * 1.7) + 1) / 2; ctx.globalAlpha = a; const x = g.w * rnd(i, 61), y = hor + (18 + 110 * rnd(i, 62)) * u; ctx.beginPath(); ctx.moveTo(x - 11 * u, y); ctx.quadraticCurveTo(x, y - 3 * u, x + 11 * u, y); ctx.stroke(); }
  ctx.globalAlpha = 1;
  const sign = ["seeds", "shop", "mole", "balloon"].includes(s.job); // elsewhere labels hang there
  sheet(ctx, `deck${sign}`, g.w, g.h, g.k, q => paintDeck(q, g, sign));
}

// ---------- the stallholder and a customer ----------
/** An otter with a leaf hat and a checked scarf. Origin: middle of the chest at the bottom, about 100 units tall. */
function otter(ctx, mood, t) {
  ctx.fillStyle = grad(ctx, -34, 0, "#8a5a3a", "#6f4529"); ctx.beginPath(); ctx.moveTo(-34, 0); ctx.quadraticCurveTo(-34, -34, 0, -36); ctx.quadraticCurveTo(34, -34, 34, 0); ctx.fill();
  ctx.save(); // khăn rằn
  ctx.beginPath(); ctx.moveTo(-25, -34); ctx.quadraticCurveTo(0, -20, 25, -34); ctx.lineTo(27, -22); ctx.quadraticCurveTo(0, -8, -27, -22); ctx.closePath(); ctx.fillStyle = "#fff"; ctx.fill(); ctx.clip();
  ctx.fillStyle = "#23262e"; for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) ctx.fillRect(-28 + i * 6, -36 + j * 6, 6, 6);
  ctx.restore();
  ctx.fillStyle = "#6f4529"; oval(ctx, -27, -60, 6.5); oval(ctx, 27, -60, 6.5); ctx.fillStyle = "#c99a78"; oval(ctx, -27, -60, 3.2); oval(ctx, 27, -60, 3.2);
  ctx.fillStyle = grad(ctx, -84, -32, "#9a6844", "#7d4f30"); oval(ctx, 0, -56, 29, 25);
  ctx.fillStyle = "#f3dcc0"; oval(ctx, -9, -46, 12, 10.5); oval(ctx, 9, -46, 12, 10.5); oval(ctx, 0, -40, 10, 7);
  ctx.fillStyle = "#2b1c14"; oval(ctx, 0, -53, 5.4, 3.8);
  const blink = Math.sin(t * 1.3) > 0.985;
  ctx.strokeStyle = "#2b1c14"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
  for (const k of [-1, 1]) {
    if (mood === "good") { ctx.beginPath(); ctx.arc(k * 13, -60, 4.4, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else if (blink) line(ctx, "#2b1c14", 2.4, k * 13 - 4, -61, k * 13 + 4, -61);
    else { ctx.fillStyle = "#1d130d"; oval(ctx, k * 13, -61, 4, 4.8); ctx.fillStyle = "#fff"; oval(ctx, k * 13 + 1.4, -62.8, 1.5); }
    for (const d of [-3, 2]) line(ctx, "rgba(60,40,28,.55)", 1, k * 14, -46 + d, k * 31, -48 + d * 2.4);
  }
  if (mood === "warn") { line(ctx, "#2b1c14", 2.2, -6, -40, 0, -43, 6, -40); line(ctx, "#5a3820", 2.6, -18, -70, -9, -68); line(ctx, "#5a3820", 2.6, 18, -70, 9, -68); }
  else if (mood === "good") { ctx.fillStyle = "#8c3030"; ctx.beginPath(); ctx.arc(0, -46, 7.5, 0.1, Math.PI - 0.1); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillRect(-3, -45.5, 6, 3.2); }
  else { line(ctx, "#2b1c14", 2, 0, -49, 0, -46); ctx.beginPath(); ctx.arc(-4, -47, 4.2, 0.2, Math.PI * 0.85); ctx.stroke(); ctx.beginPath(); ctx.arc(4, -47, 4.2, 0.5, Math.PI * 0.9); ctx.stroke(); }
  ctx.fillStyle = gradX(ctx, -42, 42, "#f8e3ab", "#e9c778", "#c99e4c"); ctx.beginPath(); ctx.moveTo(-43, -68); ctx.quadraticCurveTo(-14, -82, 0, -106); ctx.quadraticCurveTo(14, -82, 43, -68); ctx.quadraticCurveTo(0, -60, -43, -68); ctx.fill();
  for (const d of [0.35, 0.62, 0.86]) { ctx.strokeStyle = "rgba(140,95,30,.45)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-43 * d, -106 + 38 * d); ctx.quadraticCurveTo(0, -106 + 45 * d, 43 * d, -106 + 38 * d); ctx.stroke(); }
}
/** The customer: a duck in a sampan with a basket. Origin: water line. */
function customer(ctx, mood, t, paid) {
  ctx.fillStyle = "rgba(20,70,70,.28)"; oval(ctx, 0, 5, 104, 8);
  const bob = mood === "good" ? Math.abs(Math.sin(t * 7)) * 8 : Math.sin(t * 2) * 1.2;
  ctx.save(); ctx.translate(-18, -bob);
  ctx.fillStyle = grad(ctx, -70, -12, "#ffffff", "#dfe8ea"); ctx.beginPath(); ctx.moveTo(-48, -42); ctx.quadraticCurveTo(-30, -14, 6, -12); ctx.quadraticCurveTo(42, -16, 30, -52); ctx.quadraticCurveTo(0, -56, -14, -44); ctx.quadraticCurveTo(-30, -34, -48, -42); ctx.fill();
  ctx.fillStyle = "#fff"; oval(ctx, 22, -82, 21, 20); ctx.fillRect(9, -80, 22, 34);
  ctx.fillStyle = "#c9463a"; rr(ctx, 5, -61, 31, 9, 4); ctx.fill();
  ctx.fillStyle = "#f29a2e"; ctx.beginPath(); ctx.moveTo(38, -88); ctx.quadraticCurveTo(66, -86, 62, -78); ctx.quadraticCurveTo(48, -70, 37, -76); ctx.fill();
  ctx.fillStyle = "#1c1c1c"; if (mood === "good") { ctx.strokeStyle = "#1c1c1c"; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(28, -86, 4.4, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); } else oval(ctx, 28, -87, 3.4, 4);
  ctx.fillStyle = "#2f7d5c"; ctx.beginPath(); ctx.ellipse(20, -96, 20, 9, -0.1, Math.PI, 0); ctx.fill(); ctx.fillRect(2, -98, 44, 4);
  ctx.restore();
  ctx.fillStyle = "#d9b36c"; ctx.beginPath(); ctx.moveTo(38, -42); ctx.lineTo(88, -42); ctx.lineTo(80, -12); ctx.lineTo(46, -12); ctx.fill();
  for (let i = 0; i < 4; i++) line(ctx, "rgba(120,80,30,.5)", 1.4, 41 + i * 1.6, -36 + i * 7, 85 - i * 1.6, -36 + i * 7);
  if (paid) { ctx.fillStyle = "#3f9a55"; rr(ctx, 45, -60, 36, 20, 6); ctx.fill(); line(ctx, "#f3dca0", 2.4, 63, -60, 63, -41); }
  ctx.fillStyle = "#b98d48"; rr(ctx, 35, -45, 56, 6, 3); ctx.fill();
  ctx.fillStyle = grad(ctx, -26, 8, "#9a6238", "#5f351b"); ctx.beginPath(); ctx.moveTo(-108, -30); ctx.quadraticCurveTo(-50, -14, 0, -14); ctx.quadraticCurveTo(60, -14, 108, -30); ctx.quadraticCurveTo(88, 8, 50, 8); ctx.lineTo(-52, 8); ctx.quadraticCurveTo(-90, 8, -108, -30); ctx.fill();
}

// ---------- top of the stage: signs on a bamboo pole, speech, price cards ----------
function icon(ctx, id, on) { // about 24 × 24, origin in the middle
  const c = on ? RED : TEAL;
  ctx.fillStyle = ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.lineCap = ctx.lineJoin = "round";
  if (id === "seeds") { ctx.beginPath(); ctx.moveTo(-11, -5); ctx.quadraticCurveTo(-7, 11, 0, 11); ctx.quadraticCurveTo(7, 11, 11, -5); ctx.fill(); oval(ctx, 0, -5, 11, 5); ctx.fillStyle = CREAM; for (const [x, y] of [[-6, -5], [0, -7], [6, -5], [0, -3]]) oval(ctx, x, y, 1.9, 1.4); }
  if (id === "gulp") { ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(-6, 10); ctx.lineTo(6, 10); ctx.lineTo(8, -10); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-7, -1); ctx.quadraticCurveTo(0, -4, 7, -1); ctx.lineTo(5.6, 9); ctx.lineTo(-5.6, 9); ctx.fill(); }
  if (id === "mole") { rr(ctx, -11, 1, 10, 9, 1.5); ctx.fill(); rr(ctx, 1, -7, 10, 17, 1.5); ctx.fill(); ctx.fillStyle = CREAM; ctx.fillRect(-7, 1, 2, 9); ctx.fillRect(5, -7, 2, 17); }
  if (id === "mass") { line(ctx, c, 2, 0, -10, 0, 10); line(ctx, c, 2, -10, -7, 10, -7); line(ctx, c, 2, -6, 10, 6, 10); for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(k * 9, 0, 4.4, 0, Math.PI); ctx.fill(); line(ctx, c, 1.2, k * 9, -7, k * 9, 0); } }
  if (id === "balloon") { oval(ctx, 0, -4, 7.5, 8.5); line(ctx, c, 1.6, 0, 4, -2, 8, 1, 12); }
  if (id === "flask") { oval(ctx, 0, 4, 8, 7.5); ctx.fillRect(-2.6, -11, 5.2, 10); ctx.fillStyle = CREAM; ctx.font = `800 9px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("?", 0, 5); }
  if (id === "shop") { ctx.beginPath(); ctx.moveTo(-10, -2); ctx.lineTo(10, -2); ctx.lineTo(7, 10); ctx.lineTo(-7, 10); ctx.fill(); ctx.beginPath(); ctx.arc(0, -2, 8, Math.PI, 0); ctx.stroke(); }
}
function star(ctx, x, y, r) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; ctx.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); } ctx.closePath(); ctx.fill(); }

function drawTabs(ctx, s, g) {
  const sm = g.small, y0 = sm ? 5 : 12;
  shadow(ctx, 4, 2, () => { ctx.fillStyle = grad(ctx, y0 - (sm ? 3 : 6), y0 + (sm ? 3 : 6), "#e4cd84", "#b98f42", "#87642a"); rr(ctx, -6, y0 - (sm ? 2.5 : 5), g.w + 12, sm ? 5 : 10, 3); ctx.fill(); });
  ctx.fillStyle = "rgba(90,60,20,.55)"; for (let x = 40; x < g.w; x += sm ? 70 : 138) ctx.fillRect(x, y0 - (sm ? 2.5 : 5), sm ? 1.4 : 2.5, sm ? 5 : 10);
  tabsOf(g).forEach((b, i) => {
    const on = s.job === b.id, done = s.done.includes(String(JOBS[b.id].no)), hot = s._ui.hover === `job-${b.id}`;
    const swing = Math.sin(s._ui.clock * 1.4 + i * 1.3) * (on ? 0.006 : 0.014);
    const cx = b.x + b.w / 2;
    ctx.save(); ctx.translate(cx, y0); ctx.rotate(swing); ctx.translate(-cx, -y0);
    const x = b.x + (sm ? 1.5 : 5), w = b.w - (sm ? 3 : 10), y = y0 + (sm ? 5 : 11), h = b.y + b.h - y - (on ? 0 : sm ? 1 : 3);
    for (const q of [0.2, 0.8]) line(ctx, "#6f4f22", sm ? 1 : 1.8, x + w * q, y0, x + w * q, y + 2);
    shadow(ctx, on ? 8 : 3, 2, () => { ctx.fillStyle = on ? CREAM : hot ? "#fffaf0" : "#efe2c2"; rr(ctx, x, y, w, h, sm ? 4 : 8); ctx.fill(); });
    ctx.strokeStyle = on ? RED : "rgba(140,105,50,.55)"; ctx.lineWidth = on ? (sm ? 1.6 : 2.6) : 1; ctx.stroke();
    if (sm) { at(ctx, cx, y + 8.5, 0.56, () => icon(ctx, b.id, on)); txt(ctx, JOBS[b.id].tab, cx, y + h - 6, { size: 9.2, weight: on ? 800 : 700, color: on ? DEEP : INK, align: "center", maxW: w - 3 }); }
    else { at(ctx, x + 21, y + h / 2, 0.98, () => icon(ctx, b.id, on)); txt(ctx, JOBS[b.id].tab, x + 38, y + h / 2 + 0.5, { size: 13.5, weight: on ? 800 : 700, color: on ? DEEP : INK, maxW: w - 43 }); }
    if (done) { ctx.fillStyle = "#fff"; star(ctx, x + w - (sm ? 6 : 9), y + (sm ? 5 : 5), sm ? 7 : 11); ctx.fillStyle = "#e8a31a"; star(ctx, x + w - (sm ? 6 : 9), y + 5, sm ? 5.2 : 8.4); }
    ctx.restore();
  });
}

function drawBubble(ctx, s, g) {
  const b = g.bubble, sm = g.small, ui = s._ui, t = talk(s);
  shadow(ctx, 10, 3, () => { ctx.fillStyle = PAPER; rr(ctx, b.x, b.y, b.w, b.h, sm ? 10 : 18); ctx.fill(); });
  ctx.strokeStyle = t.tone === "good" ? GOOD : t.tone === "warn" ? "#d9662c" : "rgba(150,110,60,.6)"; ctx.lineWidth = t.tone ? (sm ? 1.6 : 2.4) : 1.2; ctx.stroke();
  ctx.save(); rr(ctx, b.x, b.y, b.w, b.h, sm ? 10 : 18); ctx.clip();
  ctx.fillStyle = "#d9efe4"; ctx.fillRect(b.x, b.y, sm ? 45 : 98, b.h);
  ctx.fillStyle = "#b9dfd0"; oval(ctx, b.x + (sm ? 22 : 49), b.y + b.h + (sm ? 4 : 6), sm ? 34 : 70, sm ? 18 : 30);
  ctx.restore();
  at(ctx, b.x + (sm ? 22.5 : 49), b.y + b.h, sm ? 0.5 : 0.98, () => otter(ctx, t.tone, ui.clock), Math.sin(ui.clock * 2) * 0.015);
  const list = buttonsOf(ctx, s, g), x = b.x + (sm ? 51 : 114), w = b.x + b.w - (sm ? 7 : 18) - x;
  const top = b.y + (sm ? 4 : 9), bottom = list.length ? list[0].y - (sm ? 2 : 6) : b.y + b.h - (sm ? 4 : 9);
  block(ctx, t.text, x, top, w, bottom - top, { size: sm ? 12.5 : 19, min: sm ? 9 : 13, weight: 700, color: t.tone === "good" ? GOOD : t.tone === "warn" ? WARN : INK, lh: 1.26 });
  const shake = ui.nudge > 0 ? Math.sin(ui.nudge * 30) * 5 * ui.nudge * (sm ? 0.6 : 1) : 0;
  for (const q of list) {
    const hot = ui.hover === q.id, down = ui.press === q.id, main = q.main;
    ctx.save(); ctx.translate(shake, down ? 1.5 : 0);
    shadow(ctx, hot ? 8 : 4, down ? 1 : 2.5, () => { ctx.fillStyle = main ? grad(ctx, q.y, q.y + q.h, "#e25a43", "#bd3323") : q.answer ? grad(ctx, q.y, q.y + q.h, "#1d918a", "#12706d") : hot ? "#fff" : "#f6ead0"; rr(ctx, q.x, q.y, q.w, q.h, q.h / 2.4); ctx.fill(); });
    if (hot && (main || q.answer)) { ctx.fillStyle = "rgba(255,255,255,.14)"; rr(ctx, q.x, q.y, q.w, q.h, q.h / 2.4); ctx.fill(); }
    if (!main && !q.answer) { ctx.strokeStyle = "#b98f4a"; ctx.lineWidth = 1.3; rr(ctx, q.x, q.y, q.w, q.h, q.h / 2.4); ctx.stroke(); }
    txt(ctx, q.label, q.x + q.w / 2, q.y + q.h / 2 + 0.5, { size: q.size, weight: 700, color: main || q.answer ? "#fff" : INK, align: "center", maxW: q.w - (sm ? 8 : 18) });
    ctx.restore();
  }
  if (ui.tip > 0 && question(s)) { ctx.globalAlpha = Math.min(1, ui.tip * 2); pill(ctx, "Đoán trước đã nhé!", list.at(-1).x + list.at(-1).w + (sm ? 58 : 100), list[0].y + list[0].h / 2, { size: sm ? 9.6 : 15, bg: "#ffe9b8", edge: GOLD, color: DEEP, weight: 800, hi: b.x + b.w - 4 }); ctx.globalAlpha = 1; }
}

function drawCards(ctx, s, g) {
  const { strip: r, small: sm } = g, list = cards(s), gap = sm ? 4 : 12, w = (r.w - gap * (list.length - 1)) / list.length;
  list.forEach((c, i) => {
    const x = r.x + i * (w + gap), open = !/\?/.test(c.value);
    shadow(ctx, 4, 2, () => { ctx.fillStyle = open ? CREAM : "#f3ead4"; rr(ctx, x, r.y, w, r.h, sm ? 5 : 9); ctx.fill(); });
    ctx.fillStyle = open ? TEAL : "#a89a78"; rr(ctx, x, r.y, sm ? 3.5 : 6, r.h, [sm ? 5 : 9, 0, 0, sm ? 5 : 9]); ctx.fill();
    txt(ctx, c.label, x + (sm ? 8 : 16), r.y + r.h * 0.28, { size: sm ? 8.6 : 12.5, weight: 600, color: SOFT, maxW: w - (sm ? 11 : 24) });
    txt(ctx, c.value, x + (sm ? 8 : 16), r.y + r.h * 0.69, { size: sm ? 11.5 : 17.5, weight: 800, color: open ? INK : "#8a7a55", maxW: w - (sm ? 11 : 24) });
  });
}

// ---------- things on the deck ----------
const ground = (ctx, x, y, a, b) => { ctx.fillStyle = "rgba(60,28,6,.3)"; oval(ctx, x, y, a, b); };
/** The market's round dial scale. `text` is what its window shows. Origin: middle between the feet; the dish is 170 units up. */
function drawScale(ctx, reading, cap, text) {
  ground(ctx, 0, 0, 92, 10);
  ctx.fillStyle = "#3a2a22"; for (const x of [-56, 40]) { rr(ctx, x, -9, 16, 10, 3); ctx.fill(); }
  ctx.fillStyle = "#9aa6ad"; ctx.fillRect(-11, -168, 22, 24); ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fillRect(-7, -168, 5, 24);
  shadow(ctx, 8, 3, () => { ctx.fillStyle = gradX(ctx, -76, 76, "#b02d1e", "#e65a42", "#d9462f", "#9c2517"); ctx.beginPath(); ctx.moveTo(-50, -152); ctx.quadraticCurveTo(-62, -152, -64, -140); ctx.lineTo(-76, -14); ctx.quadraticCurveTo(-76, -6, -66, -6); ctx.lineTo(66, -6); ctx.quadraticCurveTo(76, -6, 76, -14); ctx.lineTo(64, -140); ctx.quadraticCurveTo(62, -152, 50, -152); ctx.closePath(); ctx.fill(); });
  ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.beginPath(); ctx.moveTo(-54, -146); ctx.lineTo(-46, -146); ctx.lineTo(-57, -14); ctx.lineTo(-68, -14); ctx.fill();
  ctx.fillStyle = "#8b979e"; oval(ctx, 0, -98, 50); ctx.fillStyle = "#dfe6ea"; oval(ctx, 0, -98, 47); ctx.fillStyle = PAPER; oval(ctx, 0, -98, 44);
  for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU - Math.PI / 2, big = i % 10 === 0, r = big ? 34 : i % 5 === 0 ? 37 : 39.5; line(ctx, big ? INK : "#7b8b90", big ? 2 : 1, r * Math.cos(a), -98 + r * Math.sin(a), 42 * Math.cos(a), -98 + 42 * Math.sin(a)); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU - Math.PI / 2; txt(ctx, num((cap * i) / 4, 1), 22 * Math.cos(a), -98 + 26 * Math.sin(a), { size: 8.4, weight: 700, color: SOFT, align: "center" }); }
  const a = clamp(reading / cap, 0, 1.02) * TAU - Math.PI / 2;
  line(ctx, RED, 3, -9 * Math.cos(a), -98 - 9 * Math.sin(a), 35 * Math.cos(a), -98 + 35 * Math.sin(a)); ctx.fillStyle = INK; oval(ctx, 0, -98, 4.6);
  ctx.fillStyle = "#1d2c2f"; rr(ctx, -59, -45, 118, 33, 6); ctx.fill(); ctx.strokeStyle = "#f3cf9a"; ctx.lineWidth = 2; ctx.stroke();
  txt(ctx, text, 0, -27.5, { size: 22, weight: 800, color: "#ffd75e", align: "center", maxW: 108 });
  ctx.fillStyle = grad(ctx, -178, -156, "#c9d3d9", "#8996a0"); ctx.beginPath(); ctx.moveTo(-PAN_HALF, -172); ctx.quadraticCurveTo(-70, -152, 0, -152); ctx.quadraticCurveTo(70, -152, PAN_HALF, -172); ctx.fill();
  ctx.fillStyle = "#e9eff2"; oval(ctx, 0, -172, PAN_HALF, 12); ctx.fillStyle = "#c6d0d6"; oval(ctx, 0, -171, PAN_HALF - 6, 9);
}

/** Rows of a heap of `n` seeds: exact up to 57 seeds, after that a fuller and fuller mound. */
function heapRows(n) {
  if (n <= 57) {
    let b = 1;
    const sum = q => { let t = 0; for (let r = q; r > 0; r -= 3) t += r; return t; };
    while (sum(b) < n) b++;
    const rows = [];
    for (let r = b, left = n; left > 0; r -= 3) { const k = Math.min(Math.max(1, r), left); rows.push(k); left -= k; }
    return rows;
  }
  const rows = [];
  for (let r = 17 + Math.round(5 * Math.cbrt((n - 57) / 1943)); r > 0; r -= 3) rows.push(r);
  return rows;
}
function seedShape(ctx, kind, x, y, i) {
  const [a, b] = SEED_SKIN[kind], rot = (rnd(i, 7) - 0.5) * 1.6;
  ctx.fillStyle = b; const [w, h] = kind === "gao" ? [4.8, 2] : kind === "lac" ? [4.9, 3.9] : [4.9, 4.4];
  oval(ctx, x, y + 0.6, w, h, rot); ctx.fillStyle = a; oval(ctx, x - 0.3, y - 0.5, w * 0.82, h * 0.78, rot);
  if (kind === "sen") { ctx.fillStyle = "#9a7434"; oval(ctx, x + 3.4 * Math.cos(rot), y + 3.4 * Math.sin(rot), 1.1); }
}
function seedHeap(ctx, kind, n) { // on a plate at y = 0
  let i = 0;
  heapRows(n).forEach((k, row) => { for (let j = 0; j < k; j++) seedShape(ctx, kind, (j - (k - 1) / 2) * 9.6 + (rnd(i, 3) - 0.5) * 2, -4 - row * 7.4 + (rnd(i, 5) - 0.5) * 1.6, i++); });
}
/** A heap of powder or grit; water stands in a glass bowl instead. Size follows the cube root of the volume. */
function stuffHeap(ctx, id, grams) {
  const v = solidVolume(substanceById(id), grams), [a, b] = SKIN[id];
  if (id === "H2O") {
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.moveTo(-62, -62); ctx.quadraticCurveTo(-56, 0, -22, 0); ctx.lineTo(22, 0); ctx.quadraticCurveTo(56, 0, 62, -62); ctx.closePath(); ctx.fill();
    if (grams > 0) { const h = 54 * Math.sqrt(Math.min(1, v / 200)) + 3, w = 24 + 36 * Math.sqrt(h / 60); ctx.fillStyle = grad(ctx, -h, 0, a, b); ctx.beginPath(); ctx.moveTo(-w, -h); ctx.quadraticCurveTo(-w * 0.86, -1, -20, -1); ctx.lineTo(20, -1); ctx.quadraticCurveTo(w * 0.86, -1, w, -h); ctx.closePath(); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.55)"; oval(ctx, 0, -h, w, 3.4); }
    line(ctx, "rgba(255,255,255,.95)", 2.4, -62, -62, 62, -62); line(ctx, "rgba(255,255,255,.7)", 3, -52, -50, -46, -22);
    return;
  }
  if (grams <= 0) return;
  const w = Math.min(100, 20 * Math.cbrt(v) + 6), h = w * 0.62;
  ctx.fillStyle = grad(ctx, -h, 0, a, b); ctx.beginPath(); ctx.moveTo(-w, 0); ctx.quadraticCurveTo(-w * 0.45, -h * 0.55, -w * 0.14, -h); ctx.quadraticCurveTo(0, -h * 1.1, w * 0.14, -h); ctx.quadraticCurveTo(w * 0.45, -h * 0.55, w, 0); ctx.quadraticCurveTo(0, 7, -w, 0); ctx.fill();
  for (let i = 0; i < 46; i++) { const f = rnd(i, 71), y = -h * f * 0.95, x = (rnd(i, 72) - 0.5) * 2 * w * (1 - f) * 0.86; ctx.fillStyle = i % 2 ? "rgba(255,255,255,.65)" : "rgba(40,40,50,.22)"; ctx.fillRect(x, y, 2.4, 2.4); }
}
const jarFill = (ctx, id, y0, y1) => { const [a, b] = SKIN[id]; return grad(ctx, y0, y1, a, b); };

/** Sack or jar on its tilting stand. Origin: the hinge under its right corner; `tilt` 0…1. */
function pourer(ctx, s, tilt, hot) {
  const jar = s.job === "shop", t = tilt * 1.4;
  ctx.fillStyle = grad(ctx, 0, 14, "#c08a48", "#8a5a28"); rr(ctx, -124, 2, 136, 12, 5); ctx.fill();
  for (const x of [-108, -10]) line(ctx, "#a4772f", 10, x, 14, x - (x < -50 ? 8 : -8), 175), line(ctx, "rgba(255,235,170,.35)", 2.4, x - 2, 16, x - (x < -50 ? 10 : -6), 170);
  line(ctx, "#8d6526", 6, -110, 96, -4, 96);
  ctx.save(); ctx.rotate(t);
  if (hot) { ctx.shadowColor = "rgba(255,240,170,.95)"; ctx.shadowBlur = 18; }
  if (jar) {
    ctx.fillStyle = "rgba(214,240,244,.6)"; rr(ctx, -106, -138, 104, 138, 14); ctx.fill(); ctx.shadowColor = "transparent";
    ctx.fillStyle = jarFill(ctx, s.jar, -112, 0); rr(ctx, -101, -108, 94, 104, 11); ctx.fill();
    if (s.jar !== "H2O") for (let i = 0; i < 40; i++) { ctx.fillStyle = i % 2 ? "rgba(255,255,255,.6)" : "rgba(40,40,50,.2)"; ctx.fillRect(-98 + 86 * rnd(i, 81), -104 + 94 * rnd(i, 82), 2.6, 2.6); }
    ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 3; rr(ctx, -106, -138, 104, 138, 14); ctx.stroke();
    ctx.fillStyle = "#c79a56"; rr(ctx, -110, -148, 112, 14, 5); ctx.fill();
    ctx.fillStyle = CREAM; rr(ctx, -92, -82, 76, 48, 6); ctx.fill(); ctx.strokeStyle = "#c79a56"; ctx.lineWidth = 1.5; ctx.stroke();
    txt(ctx, pretty(s.jar), -54, -66, { size: 20, weight: 800, align: "center", maxW: 70 }); txt(ctx, jarName(s.jar), -54, -46, { size: 13, weight: 600, color: SOFT, align: "center" });
  } else {
    ctx.fillStyle = gradX(ctx, -118, 4, "#c79a5c", "#eacb93", "#d8b073", "#b58546");
    ctx.beginPath(); ctx.moveTo(-104, -158); ctx.quadraticCurveTo(-126, -80, -112, -8); ctx.quadraticCurveTo(-100, 2, -56, 1); ctx.quadraticCurveTo(-8, 2, 0, -8); ctx.quadraticCurveTo(12, -80, -8, -158); ctx.closePath(); ctx.fill(); ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(125,85,35,.35)"; ctx.lineWidth = 1.2; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(-100 + i * 15, -150); ctx.quadraticCurveTo(-110 + i * 18, -70, -98 + i * 15, -4); ctx.stroke(); }
    ctx.fillStyle = "#8d6431"; oval(ctx, -56, -158, 49, 14); ctx.save(); ctx.beginPath(); ctx.ellipse(-56, -157, 44, 11, 0, 0, TAU); ctx.clip();
    for (let i = 0; i < 46; i++) seedShape(ctx, s.seed, -98 + 84 * rnd(i, 91), -166 + 20 * rnd(i, 92), i); ctx.restore();
    ctx.strokeStyle = "#e9cf9d"; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(-56, -158, 48, 13, 0, 0, TAU); ctx.stroke();
    txt(ctx, "BAO", -54, -92, { size: 15, weight: 800, color: "#7a4d1c", align: "center" }); txt(ctx, SEEDS[s.seed].name.slice(4).toUpperCase(), -54, -68, { size: 24, weight: 800, color: "#7a2d16", align: "center", maxW: 96 });
  }
  ctx.restore();
}
/** Where the pouring stream leaves the mouth, in the pourer's units. */
const mouth = (s, tilt) => { const t = tilt * 1.4, top = s.job === "shop" ? 146 : 158; return { x: top * Math.sin(t) - 6 * Math.cos(t), y: -top * Math.cos(t) - 6 * Math.sin(t) }; };

function ladleShape(ctx, kind) {
  line(ctx, "#8a5a2c", 11, 34, 4, 78, -26); line(ctx, "#c58f4e", 6, 34, 2, 78, -28);
  ctx.fillStyle = "#6d431d"; oval(ctx, 0, 6, 48, 24); ctx.fillStyle = grad(ctx, -20, 26, "#d8a562", "#a56f34"); oval(ctx, 0, 2, 47, 22); ctx.fillStyle = "#7f5327"; oval(ctx, 0, 0, 40, 16.5);
  for (let i = 0; i < 10; i++) at(ctx, -26 + (i % 5) * 13, -5 + Math.floor(i / 5) * 10, 1.25, () => seedShape(ctx, kind, 0, 0, i));
}
function leafPack(ctx, id) { // 1 mol wrapped in a banana leaf, contents hidden. Origin: middle of the bottom.
  ground(ctx, 0, 0, 58, 8);
  shadow(ctx, 6, 2, () => { ctx.fillStyle = grad(ctx, -70, 0, "#6cbf5b", "#2f7d3c"); ctx.beginPath(); ctx.moveTo(-54, -6); ctx.quadraticCurveTo(-60, -52, -42, -64); ctx.quadraticCurveTo(0, -74, 42, -64); ctx.quadraticCurveTo(60, -52, 54, -6); ctx.quadraticCurveTo(0, 4, -54, -6); ctx.fill(); });
  ctx.strokeStyle = "rgba(20,80,35,.35)"; ctx.lineWidth = 1.4; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(-46 + i * 11.5, -64); ctx.quadraticCurveTo(-50 + i * 12.5, -34, -48 + i * 12, -4); ctx.stroke(); }
  ctx.fillStyle = "rgba(20,85,40,.45)"; poly(ctx, -54, -8, -22, -34, -46, -62); poly(ctx, 54, -8, 22, -34, 46, -62);
  line(ctx, "#f0dca0", 5, 0, -69, 0, -2); line(ctx, "#f0dca0", 5, -55, -34, 55, -34);
  shadow(ctx, 3, 1, () => { ctx.fillStyle = CREAM; rr(ctx, -36, -53, 72, 37, 6); ctx.fill(); });
  txt(ctx, pretty(id), 0, -41.5, { size: 16, weight: 800, align: "center", maxW: 66 }); txt(ctx, "1 mol", 0, -25, { size: 13, weight: 700, color: RED, align: "center" });
}
/** A cube with the given side, standing on y = 0; its side comes from the real density. */
function cube(ctx, id, a) {
  const [c1, c2] = SKIN[id], d = a * 0.32;
  ctx.globalAlpha = id === "H2O" ? 0.86 : 1;
  ctx.fillStyle = grad(ctx, -a, 0, c1, c2); ctx.fillRect(-a / 2, -a, a, a);
  ctx.fillStyle = c1; poly(ctx, -a / 2, -a, -a / 2 + d, -a - d * 0.7, a / 2 + d, -a - d * 0.7, a / 2, -a); ctx.fillStyle = "rgba(255,255,255,.4)"; poly(ctx, -a / 2, -a, -a / 2 + d, -a - d * 0.7, a / 2 + d, -a - d * 0.7, a / 2, -a);
  ctx.fillStyle = c2; poly(ctx, a / 2, -a, a / 2 + d, -a - d * 0.7, a / 2 + d, -d * 0.7, a / 2, 0); ctx.fillStyle = "rgba(0,0,0,.16)"; poly(ctx, a / 2, -a, a / 2 + d, -a - d * 0.7, a / 2 + d, -d * 0.7, a / 2, 0);
  ctx.strokeStyle = "rgba(20,40,50,.35)"; ctx.lineWidth = 1; ctx.strokeRect(-a / 2, -a, a, a); ctx.globalAlpha = 1;
}
function dots(ctx, n, id, x, y, w, r) { // a row of n dots, one for 10²³ particles
  const [a, b] = SKIN[id], step = w / 6;
  for (let i = 0; i < n; i++) { const cx = x + (i % 6) * step - (step * (Math.min(n, 6) - 1)) / 2, cy = y + Math.floor(i / 6) * r * 2.2; ctx.fillStyle = b; oval(ctx, cx, cy, r); ctx.fillStyle = a; oval(ctx, cx - r * 0.2, cy - r * 0.22, r * 0.66); }
}
/** A crate that holds 1 mol: six dots when full. Origin: middle of the bottom, `a` wide. */
function crate(ctx, id, a, amount, grams) {
  const h = a * 0.92, [c1, c2] = SKIN[id];
  ctx.fillStyle = grad(ctx, -h, 0, "#f6e3b7", "#d9b673"); rr(ctx, -a / 2, -h, a, h, a * 0.08); ctx.fill();
  ctx.fillStyle = "#fffaf0"; rr(ctx, -a * 0.43, -h * 0.94, a * 0.86, h * 0.58, a * 0.05); ctx.fill();
  const full6 = Math.round(amount * 6);
  for (let i = 0; i < 6; i++) { const x = (-0.27 + 0.27 * (i % 3)) * a, y = -h * (0.78 - 0.28 * Math.floor(i / 3)), r = a * 0.112; if (i < full6) { ctx.fillStyle = c2; oval(ctx, x, y, r); ctx.fillStyle = c1; oval(ctx, x - r * 0.2, y - r * 0.2, r * 0.62); } else { ctx.strokeStyle = "rgba(120,90,40,.4)"; ctx.lineWidth = a * 0.02; ctx.beginPath(); ctx.arc(x, y, r * 0.85, 0, TAU); ctx.stroke(); } }
  ctx.strokeStyle = "#a97c38"; ctx.lineWidth = Math.max(0.8, a * 0.025); rr(ctx, -a / 2, -h, a, h, a * 0.08); ctx.stroke();
  txt(ctx, grams ?? `${pretty(id)}`, 0, -h * 0.18, { size: a * 0.25, weight: 800, color: "#5a3a10", align: "center", maxW: a * 0.9 });
}
function ingot(ctx, id, w, h) { // origin: middle of the bottom
  const [a, b] = SKIN[id];
  ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(-w * 0.4, -h); ctx.lineTo(w * 0.4, -h); ctx.lineTo(w / 2, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = a; rr(ctx, -w * 0.4, -h, w * 0.8, h * 0.34, h * 0.1); ctx.fill(); ctx.strokeStyle = "rgba(30,30,40,.4)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(-w * 0.4, -h); ctx.lineTo(w * 0.4, -h); ctx.lineTo(w / 2, 0); ctx.closePath(); ctx.stroke();
}
/** A rubber balloon of radius r with its knot at the origin's bottom; dots drift inside. */
function balloon(ctx, id, r, n, t) {
  const [a, b, ink] = SKIN[id];
  if (r < 6) { ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(-3, 0); ctx.quadraticCurveTo(-9, -16, -5, -24); ctx.quadraticCurveTo(0, -28, 5, -24); ctx.quadraticCurveTo(9, -16, 3, 0); ctx.fill(); return; }
  const cy = -r * 1.08;
  ctx.fillStyle = b; poly(ctx, -r * 0.09, 3, r * 0.09, 3, r * 0.03, -r * 0.06, -r * 0.03, -r * 0.06);
  const g = ctx.createRadialGradient(-r * 0.35, cy - r * 0.4, r * 0.1, 0, cy, r * 1.05); g.addColorStop(0, a); g.addColorStop(0.55, a); g.addColorStop(1, b);
  ctx.globalAlpha = 0.93; ctx.fillStyle = g; oval(ctx, 0, cy, r, r * 1.04); ctx.globalAlpha = 1;
  for (let i = 0; i < n; i++) { const q = i * 2.4 + t * (0.35 + 0.07 * i), d = r * (0.62 + 0.14 * Math.sin(t * 0.9 + i * 2)); const x = d * Math.cos(q), y = cy + d * Math.sin(q); ctx.fillStyle = "rgba(255,255,255,.95)"; oval(ctx, x, y, Math.max(2.4, r * 0.062)); ctx.strokeStyle = b; ctx.lineWidth = Math.max(0.8, r * 0.018); ctx.stroke(); }
  ctx.fillStyle = "rgba(255,255,255,.55)"; oval(ctx, -r * 0.42, cy - r * 0.55, r * 0.16, r * 0.27, 0.6);
  txt(ctx, pretty(id), 0, cy, { size: r * 0.5, weight: 800, color: ink, align: "center", halo: ink === "#fff" ? b : "rgba(255,255,255,.75)" });
}
/** A thick rigid glass flask on a cork ring. Origin: bottom; 132 units tall. */
function flask(ctx, id, isFull, label, t) {
  ctx.fillStyle = "#b98a4c"; oval(ctx, 0, -4, 36, 8); ctx.fillStyle = "#d9ad6b"; oval(ctx, 0, -7, 34, 6);
  ctx.fillStyle = "rgba(225,244,247,.72)"; oval(ctx, 0, -52, 48, 46); ctx.fillRect(-11, -118, 22, 30);
  if (isFull) for (let i = 0; i < 9; i++) { const q = i * 2.2 + t * (0.5 + 0.08 * i), d = 34 * Math.sqrt(0.25 + 0.7 * rnd(i, 4)); ctx.fillStyle = "#37606b"; oval(ctx, d * Math.cos(q), -52 + d * 0.92 * Math.sin(q), 2.7); }
  ctx.strokeStyle = "#7fa9b3"; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(-11, -120); ctx.lineTo(-11, -96); ctx.arc(0, -52, 47, -Math.PI / 2 - 0.23, -Math.PI / 2 + 0.23, true); ctx.lineTo(11, -120); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, -52, 38, Math.PI * 1.02, Math.PI * 1.3); ctx.stroke();
  ctx.fillStyle = "#56646b"; rr(ctx, -15, -128, 30, 12, 3); ctx.fill(); ctx.fillStyle = RED; rr(ctx, -25, -134, 50, 7, 3.5); ctx.fill();
  ctx.fillStyle = CREAM; rr(ctx, -33, -66, 66, 28, 5); ctx.fill(); ctx.strokeStyle = isFull ? RED : "#7d8f94"; ctx.lineWidth = 1.8; ctx.stroke();
  txt(ctx, label, 0, -51.5, { size: 17, weight: 800, color: isFull ? DEEP : SOFT, align: "center", maxW: 60 });
}
function hintArrow(ctx, x, y, t, dir = 1) { // a small beckoning arrow
  const q = (Math.sin(t * 4) + 1) / 2;
  ctx.save(); ctx.translate(x + dir * q * 6, y); ctx.scale(dir, 1); ctx.fillStyle = "#fff"; ctx.strokeStyle = RED; ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(-12, -5); ctx.lineTo(2, -5); ctx.lineTo(2, -11); ctx.lineTo(15, 0); ctx.lineTo(2, 11); ctx.lineTo(2, 5); ctx.lineTo(-12, 5); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}

// ---------- the scenes ----------
/** Where a loose thing is drawn now: under the finger, or gliding to its place. */
function glide(ui, id, x, y, rate = 13) {
  const a = (ui.at ??= {})[id] ??= { x, y }, d = ui.drag;
  if (d?.id === id && d.moved && d.mode === "carry") { a.x = d.x + d.ox; a.y = d.y + d.oy; } else { const f = 1 - Math.exp(-rate * ui.dt); a.x = mix(a.x, x, f); a.y = mix(a.y, y, f); }
  return a;
}
const held = (ui, id) => ui.drag?.id === id && ui.drag.moved;
const lit = (ui, id) => ui.hover === id && !ui.drag;
const fixed = (x, digits) => x.toFixed(digits).replace(".", ",");

function pouringScene(ctx, s, g, ui) {
  const sm = g.small, P = PLACE[s.job](g), pan = panOf(g, s.job), shop = s.job === "shop", p = phase(s);
  const [px, py, pk] = P.pivot, tilt = ui.tilt;
  if (shop) {
    if (orderOf(s)) at(ctx, P.customer[0], P.customer[1] + Math.sin(ui.clock * 1.2) * (sm ? 1 : 2), P.customer[2] * (sm ? 0.95 : 1.05), () => customer(ctx, p === "won" ? "good" : "", ui.clock, p === "won"));
  } else trays(ctx, s, g, ui, P);
  at(ctx, px, py, pk, () => pourer(ctx, s, tilt, lit(ui, "sack")));
  const [sx, sy, sk] = P.scale, digits = shop ? 1 : SEEDS[s.seed].digits;
  at(ctx, sx, sy, sk, () => drawScale(ctx, ui.pose.reading, capOf(s), `${fixed(readingOf(s), digits)} g`));
  const count = s.count - (held(ui, "heap") ? LADLE : 0);
  at(ctx, pan.x, pan.y - 1 * pan.k, pan.k, () => (shop ? stuffHeap(ctx, s.jar, s.grams) : seedHeap(ctx, s.seed, count)));
  if (ui.flow > 0.02) { // seeds or powder on their way down
    const m = mouth(s, tilt), x0 = px + m.x * pk, y0 = py + m.y * pk, y1 = pan.y - 10 * pan.k, n = Math.ceil(4 + 26 * ui.flow);
    const water = shop && s.jar === "H2O";
    if (water) { ctx.globalAlpha = 0.85; line(ctx, SKIN.H2O[1], Math.max(1.5, 9 * ui.flow * pk), x0, y0, x0 + 12 * pk, mix(y0, y1, 0.4), x0 + 14 * pk, y1); ctx.globalAlpha = 1; }
    else for (let i = 0; i < n; i++) { const f = (ui.clock * 1.7 + i / n + rnd(i, 9) * 0.05) % 1, x = x0 + (8 + 10 * f + (rnd(i, 14) - 0.5) * 16) * pk, y = mix(y0, y1, f * f * 0.75 + f * 0.25); if (shop) { ctx.fillStyle = SKIN[s.jar][i % 2]; ctx.fillRect(x, y, 4.4 * pk, 4.4 * pk); } else at(ctx, x, y, pan.k * 0.95, () => seedShape(ctx, s.seed, 0, 0, i)); }
  }
  if (shop) {
    const [jx, jy, jw, jh] = P.jars;
    ctx.fillStyle = "rgba(70,35,10,.35)"; rr(ctx, jx - (sm ? 0 : 8), jy + jh - (sm ? 5 : 9), jw * JARS.length + (sm ? 0 : 16), sm ? 5 : 11, 3); ctx.fill();
    JARS.forEach((id, i) => {
      const cx = jx + (i + 0.5) * jw, base = jy + jh - (sm ? 3 : 4);
      if (id === s.jar) { ctx.strokeStyle = "rgba(255,240,205,.8)"; ctx.setLineDash(sm ? [3, 3] : [6, 5]); ctx.lineWidth = sm ? 1.2 : 2; rr(ctx, cx - jw * 0.4, base - jh * 0.86, jw * 0.8, jh * 0.84, 6); ctx.stroke(); ctx.setLineDash([]); return; }
      const a = glide(ui, `jar-${id}`, cx, base), k = (jw / 54) * (held(ui, `jar-${id}`) || lit(ui, `jar-${id}`) ? 1.08 : 1);
      at(ctx, a.x, a.y, k, () => smallJar(ctx, id, jh / (jw / 54)));
    });
  } else {
    const a = glide(ui, "ladle", P.ladle[0], P.ladle[1]), k = P.ladle[2] * (held(ui, "ladle") ? 1.1 : lit(ui, "ladle") ? 1.05 : 1);
    if (!held(ui, "ladle")) ground(ctx, a.x, a.y + 24 * k, 52 * k, 9 * k);
    at(ctx, a.x, a.y, k, () => ladleShape(ctx, s.seed), held(ui, "ladle") ? -0.12 : 0);
    pill(ctx, "gáo 10 hạt đã đếm", P.ladle[0], P.ladle[1] + (sm ? 21 : 48), { size: sm ? 8.8 : 13.5, lo: 3, hi: g.sw, bg: CREAM });
  }
  if (held(ui, "heap")) { const d = ui.drag; if (shop) at(ctx, d.x, d.y, pan.k, () => (s.jar === "H2O" ? (ctx.fillStyle = SKIN.H2O[1], oval(ctx, 0, 0, 12, 14)) : stuffHeap(ctx, s.jar, 1))); else at(ctx, d.x, d.y, pan.k * 1.1, () => seedHeap(ctx, s.seed, LADLE)); }
  // signposts for the hand
  const idle = !ui.drag && ui.tilt < 0.05;
  if (idle && !question(s) && p !== "won") {
    const [hx, hy] = [px - 54 * pk, py - (sm ? 162 : 196) * pk];
    const text = shop ? "kéo sang phải để rót" : "kéo sang phải để đổ";
    if (shop ? s.grams === 0 : s.sample > 0 && s.count <= 100) { pill(ctx, text, hx, Math.max(hy, sm ? 7 : 12), { size: sm ? 8.8 : 13.5, bg: "#fff", edge: RED, color: DEEP, lo: 2 }); at(ctx, px + 22 * pk, py - 86 * pk, sm ? 0.62 : 1.1, () => hintArrow(ctx, 0, 0, ui.clock)); }
    if (!shop && !s.sample) at(ctx, P.ladle[0] + (sm ? 40 : 82), P.ladle[1] - (sm ? 14 : 30), sm ? 0.62 : 1.1, () => hintArrow(ctx, 0, 0, ui.clock));
  }
}
function smallJar(ctx, id, room) { // 54 wide, origin bottom middle
  const h = Math.min(room - 6, 70);
  ctx.fillStyle = "rgba(214,240,244,.7)"; rr(ctx, -22, -h, 44, h, 7); ctx.fill(); ctx.fillStyle = jarFill(ctx, id, -h, 0); rr(ctx, -20, -h + 9, 40, h - 11, 5); ctx.fill();
  ctx.fillStyle = "#b9854a"; rr(ctx, -24, -h - 4, 48, 8, 3); ctx.fill();
  ctx.fillStyle = CREAM; rr(ctx, -20, -h * 0.72, 40, h * 0.52, 3); ctx.fill();
  if (h > 58) { const long = id === "C12H22O11", two = long ? [jarName(id), pretty(id)] : [pretty(id), jarName(id)]; txt(ctx, two[0], 0, -h * 0.55, { size: 13, weight: 800, align: "center", maxW: 40 }); txt(ctx, two[1], 0, -h * 0.32, { size: 10.5, weight: 600, color: SOFT, align: "center", maxW: 40 }); } else { txt(ctx, id === "C12H22O11" ? "đường" : pretty(id), 0, -h * 0.46, { size: 13, weight: 800, align: "center", maxW: 38 }); }
}
/** The customer recounts: ten trays of one hundred. */
function trays(ctx, s, g, ui, P) {
  const [cx, cy, k] = P.trays, sm = g.small, shown = s.sent && s.sent === s.count ? s.sent * easeOut(clamp(ui.pose.sent, 0, 1)) : 0;
  pill(ctx, "Khách đếm lại: mẹt 100 hạt", cx, cy - 150 * k, { size: sm ? 8.6 : 14, bg: CREAM, hi: g.sw - (sm ? 2 : 8) });
  for (let i = 0; i < 10; i++) {
    const x = cx + (i % 2 ? 54 : -54) * k, y = cy + (-104 + Math.floor(i / 2) * 52) * k, n = clamp(Math.round(shown) - i * 100, 0, 100);
    ground(ctx, x, y + 9 * k, 46 * k, 13 * k);
    ctx.fillStyle = "#8d6330"; oval(ctx, x, y + 2 * k, 48 * k, 17 * k); ctx.fillStyle = "#dcb675"; oval(ctx, x, y - 1 * k, 47 * k, 16 * k); ctx.fillStyle = "#c2965033"; oval(ctx, x, y, 40 * k, 12 * k); ctx.strokeStyle = "rgba(120,80,30,.45)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y - k, 39 * k, 11.5 * k, 0, 0, TAU); ctx.stroke();
    for (let j = 0; j < Math.ceil(n / 5); j++) { const a = j * 2.4, d = Math.sqrt((j + 0.5) / 20); at(ctx, x + Math.cos(a) * d * 34 * k, y - 2 * k + Math.sin(a) * d * 9.5 * k, k * 1.05, () => seedShape(ctx, s.seed, 0, 0, j)); }
    if (shown && ui.pose.sent >= 1) pill(ctx, String(n), x, y + (sm ? 1 : 3), { size: sm ? 8.6 : 13, bg: "rgba(255,253,246,.92)", color: n === 100 ? GOOD : WARN, weight: 800 });
  }
  if (s.sent > SEED_ORDER && shown && ui.pose.sent >= 1) pill(ctx, `dư ${s.sent - SEED_ORDER} hạt`, cx, cy + 152 * k, { size: sm ? 9 : 14, bg: "#fff", edge: seedOk(s) ? GOOD : RED, color: seedOk(s) ? GOOD : DEEP, weight: 800 });
}

function gulpScene(ctx, s, g, ui) {
  const sm = g.small, P = PLACE.gulp(g), [x0, x1, y] = P.rope, xOf = e => mix(x0, x1, e / ROPE), u = sm ? 0.5 : 1;
  for (const m of MARKS) {
    const x = xOf(Math.log10(m.value)), my = y - (sm ? 27 : 58), r = sm ? 12 : 27;
    line(ctx, "#fff", sm ? 1.4 : 2.6, x, my + r, x, y);
    shadow(ctx, 5, 2, () => { ctx.fillStyle = CREAM; oval(ctx, x, my, r); });
    ctx.save(); ctx.beginPath(); ctx.arc(x, my, r - 1.5 * u, 0, TAU); ctx.clip();
    at(ctx, x, my, r / 27, () => {
      if (m.id === "seeds") at(ctx, 0, 14, 0.62, () => seedHeap(ctx, "sen", 30));
      if (m.id === "people") { ctx.fillStyle = "#6fbfe4"; oval(ctx, 0, 16, 24); ctx.fillStyle = "#6bb36b"; oval(ctx, -8, 8, 10, 7); oval(ctx, 11, 20, 8, 10); [["#d9552c", -11], ["#2467c2", 0], ["#7a49bd", 11]].forEach(([c, dx], i) => { ctx.fillStyle = c; rr(ctx, dx - 5, -9 - (i % 2) * 3, 10, 14, 5); ctx.fill(); ctx.fillStyle = "#f3cfa6"; oval(ctx, dx, -14 - (i % 2) * 3, 4.8); }); }
      if (m.id === "sand") { ctx.fillStyle = "#8fd3e8"; ctx.fillRect(-27, -27, 54, 34); ctx.fillStyle = "#3f9fc4"; ctx.fillRect(-27, -4, 54, 10); ctx.fillStyle = "#efd28f"; ctx.beginPath(); ctx.moveTo(-28, 10); ctx.quadraticCurveTo(0, -4, 28, 8); ctx.lineTo(28, 30); ctx.lineTo(-28, 30); ctx.fill(); ctx.fillStyle = "#b98d3c"; for (let i = 0; i < 22; i++) oval(ctx, -22 + 44 * rnd(i, 6), 10 + 14 * rnd(i, 8), 1.2); }
    });
    ctx.restore(); ctx.strokeStyle = GOLD; ctx.lineWidth = sm ? 1.6 : 3; ctx.beginPath(); ctx.arc(x, my, r, 0, TAU); ctx.stroke();
    m.text.forEach((l, i) => txt(ctx, l, x, my - r - (sm ? 15.5 : 30) + i * (sm ? 9.5 : 17), { size: sm ? 9.2 : 14.5, weight: 700, align: "center", halo: "rgba(255,250,232,.9)" }));
  }
  ctx.strokeStyle = "#8a5a24"; ctx.lineWidth = sm ? 2 : 4; ctx.beginPath(); ctx.moveTo(-20, y); ctx.lineTo(g.sw + 20, y); ctx.stroke();
  for (let e = 0; e <= ROPE; e++) {
    const big = e % 3 === 0, x = xOf(e), by = y + Math.sin(ui.clock * 1.6 + e * 0.7) * (sm ? 0.5 : 1.2);
    ctx.fillStyle = big ? "#f0a22e" : "#fff"; oval(ctx, x, by, big ? (sm ? 4 : 8) : sm ? 2.6 : 5); ctx.strokeStyle = "rgba(70,45,10,.6)"; ctx.lineWidth = sm ? 0.8 : 1.3; ctx.stroke();
    if (big) txt(ctx, power(e), x, y + (sm ? 13 : 25), { size: sm ? 10 : 16, weight: 800, align: "center", halo: "rgba(255,250,232,.9)" });
  }
  // the learner's buoy, then the true place of the water that is left
  const guess = xOf(s.buoy), py = y + (sm ? 27 : 54);
  const drawn = held(ui, "buoy") || lit(ui, "buoy") ? 1.12 : 1;
  at(ctx, guess, y + Math.sin(ui.clock * 1.8) * u, u * drawn, () => buoyShape(ctx, s.anchored));
  if (!s.anchored) {
    pill(ctx, `em đoán: ${power(s.buoy)}`, guess, py, { size: sm ? 11 : 17, edge: RED, color: DEEP, lo: 2, hi: g.sw - 2, weight: 800 });
    if (!ui.drag && s.buoy === 6) at(ctx, guess + (sm ? 24 : 48), y - (sm ? 14 : 28), sm ? 0.6 : 1.1, () => hintArrow(ctx, 0, 0, ui.clock));
  } else {
    const x = xOf(ui.pose.mark), N = gulpCount(s), text = N < 1000 ? `≈ ${num(N, 0)}` : sciText(N, sm ? 2 : 4);
    at(ctx, x, y + Math.sin(ui.clock * 1.4) * u, u, () => { ctx.fillStyle = grad(ctx, -44, 4, SKIN.H2O[0], SKIN.H2O[1]); ctx.beginPath(); ctx.moveTo(0, -50); ctx.bezierCurveTo(20, -22, 22, 6, 0, 6); ctx.bezierCurveTo(-22, 6, -20, -22, 0, -50); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.4; ctx.stroke(); ctx.fillStyle = "rgba(255,255,255,.7)"; oval(ctx, -6, -10, 3, 7, 0.3); });
    const r = pill(ctx, text, x, py, { size: sm ? 11 : 17, edge: SKIN.H2O[1], color: "#175d92", lo: 2, hi: g.sw - 2, weight: 800 });
    const lab = `em: ${power(s.buoy)}`, w = measure(ctx, lab, sm ? 9 : 13.5, 700) + (sm ? 10 : 15);
    const clash = guess + w / 2 > r.x - 3 && guess - w / 2 < r.x + r.w + 3;
    pill(ctx, lab, clash ? (guess <= x && r.x - w > 4 ? r.x - w / 2 - 4 : r.x + r.w + w / 2 + 4) : guess, py, { size: sm ? 9 : 13.5, color: DEEP, lo: 2, hi: g.sw - 2 });
  }
  // the gulp itself, and a lens for what is left of it
  const a = glide(ui, "glass", P.glass[0], P.glass[1]);
  if (!held(ui, "glass")) ground(ctx, a.x, a.y, 44 * P.glass[2], 8 * P.glass[2]);
  at(ctx, a.x, a.y, P.glass[2] * (lit(ui, "glass") ? 1.04 : 1), () => glassShape(ctx, gulpMol(s)), held(ui, "glass") ? clamp((P.glass[1] - a.y) / (sm ? 90 : 200), 0, 1) * 0.9 : 0);
  if (s.anchored && s.tenths < 5 && !ui.drag) { pill(ctx, "kéo cốc ra sông để đổ bớt", P.glass[0], P.glass[1] - (sm ? 91 : 168) * (sm ? 1 : 1), { size: sm ? 8.8 : 13.5, edge: RED, bg: "#fff", color: DEEP, lo: 3 }); }
  if (ui.splash > 0) for (let i = 0; i < 9; i++) { const q = 1 - ui.splash, d = (i - 4) * 8 * u * (0.5 + q); ctx.fillStyle = `rgba(150,215,245,${ui.splash})`; oval(ctx, P.glass[0] + 90 * u + d, g.deck - g.oy - (18 + 40 * Math.sin(Math.PI * q) * (1 - Math.abs(i - 4) / 6)) * u, 3.6 * u, 5 * u); }
  lens(ctx, s, g, P.lens);
}
function buoyShape(ctx, faded) {
  ctx.globalAlpha = faded ? 0.75 : 1;
  line(ctx, "#5e3a14", 3, 0, -10, 0, -50); ctx.fillStyle = RED; poly(ctx, 1, -51, 27, -43, 1, -34);
  ctx.fillStyle = grad(ctx, -16, 16, "#ff7a62", "#c42e1c"); oval(ctx, 0, 0, 17); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(0, 0, 17, 6, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(70,20,10,.6)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 17, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
}
function glassShape(ctx, part) { // 100 wide, 145 tall
  ctx.fillStyle = "rgba(230,247,250,.55)"; poly(ctx, -48, -142, 48, -142, 36, 0, -36, 0);
  const h = part >= 0.05 ? 122 * part : part >= 1e-4 ? 3 : 0;
  if (h > 0) { const w = 36 + (12 * h) / 142, wide = part >= 0.05 ? w : 5 + 60 * Math.cbrt(part) * 0.7; ctx.fillStyle = grad(ctx, -h, 0, SKIN.H2O[0], SKIN.H2O[1]); if (part >= 0.05) poly(ctx, -w, -h, w, -h, 36, -2, -36, -2); else oval(ctx, 0, -3, wide, 3); if (part >= 0.05) { ctx.fillStyle = "rgba(255,255,255,.6)"; oval(ctx, 0, -h, w, 3.6); } }
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 3.4; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(-48, -142); ctx.lineTo(-36, 0); ctx.lineTo(36, 0); ctx.lineTo(48, -142); ctx.stroke(); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, -142, 48, 5, 0, 0, TAU); ctx.stroke();
  line(ctx, "rgba(255,255,255,.75)", 5, -35, -120, -29, -34);
}
function lens(ctx, s, g, [x, y, r]) {
  const sm = g.small, N = gulpCount(s), mm = dropWidth(s);
  line(ctx, "#7b4a22", r * 0.17, x + r * 0.74, y + r * 0.74, x + r * 1.18, y + r * 1.12);
  shadow(ctx, 9, 3, () => { ctx.fillStyle = "#f2fafb"; oval(ctx, x, y, r); });
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  if (s.tenths >= 22) for (let i = 0; i < Math.round(N); i++) { const a = i * 2.4 + s._ui.clock * 0.3, d = r * 0.8 * Math.sqrt((i + 0.5) / Math.round(N)), q = s.tenths === 23 ? r * 0.13 : r * 0.06, mx = x + d * Math.cos(a), my = y - r * 0.1 + d * 0.8 * Math.sin(a); ctx.fillStyle = "#fff"; ctx.strokeStyle = "#7a8a90"; ctx.lineWidth = 1; for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(mx + k * q * 0.95, my + q * 0.6, q * 0.62, 0, TAU); ctx.fill(); ctx.stroke(); } ctx.fillStyle = RED; oval(ctx, mx, my, q); }
  else { // the lens zooms so that the drop always fits; its width is written below
    let L = 10 ** Math.ceil(Math.log10(mm * 1.25)); if (L / 5 >= mm * 1.25) L /= 5; else if (L / 2 >= mm * 1.25) L /= 2;
    const q = (r * mm) / L, dy = y - r * 0.12; ctx.fillStyle = grad(ctx, dy - q, dy + q, "#c9ecfa", "#4aa9e0"); oval(ctx, x, dy, q); ctx.fillStyle = "rgba(255,255,255,.85)"; oval(ctx, x - q * 0.35, dy - q * 0.42, q * 0.2, q * 0.3, 0.6);
  }
  ctx.fillStyle = "rgba(23,52,58,.86)"; ctx.fillRect(x - r, y + r * 0.5, r * 2, r * 0.5);
  txt(ctx, s.tenths >= 22 ? `≈ ${num(N, 0)} phân tử` : `rộng ${widthText(mm)}`, x, y + r * 0.69, { size: sm ? 9.8 : 17, weight: 800, color: "#fff", align: "center", maxW: r * 1.3 });
  ctx.restore();
  ctx.strokeStyle = "#7b4a22"; ctx.lineWidth = r * 0.1; ctx.beginPath(); ctx.arc(x, y, r * 1.03, 0, TAU); ctx.stroke(); ctx.strokeStyle = "#d9a55c"; ctx.lineWidth = r * 0.035; ctx.beginPath(); ctx.arc(x, y, r * 1.06, 0, TAU); ctx.stroke();
  pill(ctx, "nếu vo thành một giọt", x, y - r * 1.12, { size: sm ? 8.8 : 13.5, bg: CREAM, hi: g.sw - 2 });
}

function moleScene(ctx, s, g, ui) {
  const sm = g.small, P = PLACE.mole(g), pan = panOf(g, "mole"), won = phase(s) === "won", k = sm ? 0.62 : 1.18;
  const [sx, sy, sk] = P.scale, base = P.row[0] + (sm ? 52 : 94);
  at(ctx, sx, sy, sk, () => drawScale(ctx, ui.pose.reading, capOf(s), `${num(readingOf(s))} g`));
  PACKS.forEach((id, i) => {
    const x = P.cols[i], open = isOpen(s, id), on = ui.on === id, name = packName(id), M = num(molarMass(id));
    if (on) { ctx.strokeStyle = "rgba(255,240,205,.75)"; ctx.setLineDash(sm ? [3, 3] : [6, 5]); ctx.lineWidth = sm ? 1.2 : 2; ctx.beginPath(); ctx.ellipse(x, base - 2, 52 * k, 9 * k, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    txt(ctx, `1 mol ${name}`, x, base + (sm ? 9 : 18), { size: sm ? 9.4 : 15.5, weight: 700, color: "#fff", align: "center", halo: "rgba(70,35,10,.75)" });
    if (open) txt(ctx, `${M} g`, x, base + (sm ? 19.5 : 38), { size: sm ? 11 : 19, weight: 800, color: "#ffe39a", align: "center", halo: "rgba(70,35,10,.8)" });
  });
  for (const id of [...PACKS].sort((a, b) => (held(ui, `pack-${a}`) ? 1 : 0) - (held(ui, `pack-${b}`) ? 1 : 0))) {
    const i = PACKS.indexOf(id), on = ui.on === id, a = glide(ui, `pack-${id}`, on ? pan.x : P.cols[i], on ? pan.y - pan.k * 2 : base), f = ui.pose.open[id], big = held(ui, `pack-${id}`) || lit(ui, `pack-${id}`) ? 1.05 : 1;
    const side = cubeSide(solidVolume(substanceById(id), molarMass(id))) * P.cm;
    if (f < 1) { ctx.globalAlpha = 1 - f; at(ctx, a.x, a.y, k * big, () => leafPack(ctx, id)); ctx.globalAlpha = 1; }
    if (f > 0) {
      if (!on) ground(ctx, a.x, a.y, 50 * k, 7 * k);
      at(ctx, a.x, a.y, k * big, () => { ctx.fillStyle = "#3f9a4b"; oval(ctx, 0, -3, 50 * f, 9); ctx.fillStyle = "#6cbf5b"; oval(ctx, 0, -5, 46 * f, 7); });
      at(ctx, a.x, a.y - 5 * k, Math.max(0.01, f) * big, () => cube(ctx, id, side));
      const tag = a.y - 5 * k - side * 1.23 * f;
      if (won) dots(ctx, dotsOf(1), id, a.x, tag - (sm ? 7 : 13), sm ? 48 : 96, sm ? 3.4 : 6.6);
      else if (f === 1 && side < (sm ? 30 : 60)) txt(ctx, pretty(id), a.x, tag - (sm ? 7 : 12), { size: sm ? 10 : 16, weight: 800, align: "center", halo: "rgba(255,250,232,.85)" });
      if (side >= (sm ? 30 : 60)) txt(ctx, pretty(id), a.x, a.y - 5 * k - side / 2, { size: sm ? 9 : 16, weight: 800, color: SKIN[id][2], align: "center", maxW: side * 0.92 });
    }
  }
  if (phase(s) === "work" && !s.opened && !ui.drag) at(ctx, P.cols[1], P.row[0] - (sm ? 4 : 8), sm ? 0.62 : 1.1, () => { ctx.rotate(-Math.PI / 2); hintArrow(ctx, 0, 0, ui.clock); });
  if (won) pill(ctx, "mỗi gói 6 chấm, 1 chấm = 10²³ hạt", sm ? 62 : 150, sm ? 12 : 26, { size: sm ? 8.8 : 14, bg: CREAM, lo: 2 });
}

function massScene(ctx, s, g, ui) {
  const sm = g.small, P = PLACE.mass(g), { a, b, mass, bar } = pairOf(s), [bx, by, arm, rope] = P.beam, tilt = ui.pose.beam * 0.165;
  const done = s.checked === s.bars, box0 = sm ? 28 : 60, wood = ["#b9793d", "#7c4a20"];
  // stand
  ground(ctx, bx, P.post, sm ? 42 : 90, sm ? 5 : 11);
  ctx.fillStyle = gradX(ctx, bx - 12, bx + 12, ...wood); ctx.fillRect(bx - (sm ? 4 : 8), by, sm ? 8 : 16, P.post - by); ctx.fillStyle = wood[1]; rr(ctx, bx - (sm ? 34 : 76), P.post - (sm ? 8 : 16), sm ? 68 : 152, sm ? 8 : 16, 4); ctx.fill();
  const ends = [-1, 1].map(k => ({ x: bx + k * arm * Math.cos(tilt), y: by - k * arm * Math.sin(tilt) }));
  // needle and scale plate
  ctx.fillStyle = CREAM; ctx.beginPath(); ctx.arc(bx, by + (sm ? 34 : 74), sm ? 17 : 36, Math.PI, 0); ctx.fill(); ctx.strokeStyle = wood[1]; ctx.lineWidth = sm ? 1 : 2; ctx.stroke();
  for (let i = -4; i <= 4; i++) { const q = -Math.PI / 2 + i * 0.3, r = sm ? 16 : 34; line(ctx, i ? "#8a7a60" : RED, sm ? 0.8 : 1.6, bx + r * Math.cos(q), by + (sm ? 34 : 74) + r * Math.sin(q), bx + r * 0.8 * Math.cos(q), by + (sm ? 34 : 74) + r * 0.8 * Math.sin(q)); }
  line(ctx, RED, sm ? 1.4 : 2.8, bx, by + (sm ? 33 : 72), bx - Math.sin(tilt * 4) * (sm ? 13 : 28), by + (sm ? 33 : 72) - Math.cos(tilt * 4) * (sm ? 13 : 28));
  line(ctx, "#6b3f1c", sm ? 6 : 12, ends[0].x, ends[0].y, ends[1].x, ends[1].y); line(ctx, "#d29a58", sm ? 2 : 4, ends[0].x, ends[0].y - (sm ? 1 : 2), ends[1].x, ends[1].y - (sm ? 1 : 2));
  ctx.fillStyle = GOLD; oval(ctx, bx, by, sm ? 6 : 12); ctx.strokeStyle = "#8a5b12"; ctx.lineWidth = 1.4; ctx.stroke();
  const zone = [];
  [["a", a, ends[0], massA(s), s.boxedA], ["b", b, ends[1], mass, s.boxedB]].forEach(([side, id, e, m, packed]) => {
    const y = e.y + rope, half = P.pan / 2;
    for (const k of [-1, 1]) line(ctx, "#6e5122", sm ? 1.1 : 2, e.x, e.y, e.x + k * half * 0.92, y);
    ctx.fillStyle = grad(ctx, y - 4, y + (sm ? 10 : 20), "#e4c06a", "#a8772c"); ctx.beginPath(); ctx.moveTo(e.x - half, y); ctx.quadraticCurveTo(e.x, y + (sm ? 16 : 32), e.x + half, y); ctx.closePath(); ctx.fill(); ctx.fillStyle = "#f4dc9b"; oval(ctx, e.x, y, half, sm ? 3.5 : 7);
    zone.push({ x: e.x, y });
    if (!packed) at(ctx, e.x, y, sm ? 0.62 : 1.2, () => stuffHeap(ctx, id, m));
    else {
      const loose = side === "a" && !done ? s.bars : 0, mol = (m - loose * bar) / molarMass(id), n = Math.ceil(mol - 1e-9), per = 4;
      for (let i = 0; i < n; i++) { const row = Math.floor(i / per), cols = Math.min(per, n - row * per); at(ctx, e.x + ((i % per) - (cols - 1) / 2) * box0 * 1.03, y - row * box0 * 0.94, 1, () => crate(ctx, id, box0, Math.min(1, mol - i))); }
      const up = Math.ceil(n / per) * box0 * 0.94, iw = sm ? 34 : 64, ih = sm ? 11 : 20, take = held(ui, "bar-off") ? 1 : 0;
      for (let i = 0; i < loose - take; i++) at(ctx, e.x + ((i % 3) - (Math.min(3, loose - take - Math.floor(i / 3) * 3) - 1) / 2) * iw * 1.03, y - up - Math.floor(i / 3) * ih, 1, () => ingot(ctx, id, iw, ih));
    }
    pill(ctx, `${massText(m)} ${substanceById(id).name.toLowerCase()}`, e.x, y + (sm ? 17 : 32), { size: sm ? 10 : 15.5, bg: CREAM, lo: 2, hi: g.sw - 2, weight: 800 });
  });
  if (held(ui, "bar-off")) at(ctx, ui.drag.x, ui.drag.y, 1.05, () => ingot(ctx, a, sm ? 34 : 64, sm ? 11 : 20));
  // crates and bars waiting on the deck
  [["a", a, P.stockA, s.boxedA], ["b", b, P.stockB, s.boxedB]].forEach(([side, id, [x, y, w, h], packed]) => {
    const size = sm ? 34 : 70;
    if (!packed) {
      const q = glide(ui, `box-${side}`, x, y + h * 0.16), big = held(ui, `box-${side}`) || lit(ui, `box-${side}`) ? 1.06 : 1;
      ground(ctx, x, y + h * 0.16, size * 0.6, size * 0.1);
      at(ctx, x + size * 0.12, y + h * 0.16 - size * 0.06, 1, () => crate(ctx, id, size, 0)); at(ctx, q.x, q.y, big, () => crate(ctx, id, size, 0));
      pill(ctx, `1 mol ${pretty(id)} = ${molarMass(id)} g`, x, y + h * 0.36, { size: sm ? 9.4 : 14.5, bg: CREAM, lo: 2, hi: g.sw - 2 });
      if (phase(s) === "work" && !ui.drag) at(ctx, x + (side === "a" ? 1 : -1) * size * 0.95, y - size * 0.3, sm ? 0.6 : 1, () => { ctx.rotate(-Math.PI / 2); hintArrow(ctx, 0, 0, ui.clock); });
    } else if (side === "a" && s.boxedB) {
      const iw = sm ? 44 : 84, ih = sm ? 14 : 26, left = 5 - s.bars, q = glide(ui, "bar", x, y + h * 0.16);
      ground(ctx, x, y + h * 0.16, iw * 1.05, ih * 0.4);
      for (let i = 0; i < left - 1; i++) at(ctx, x + (i < 2 ? (i ? 1 : -1) * iw * 0.52 : (i - 2.5) * iw * 1.03 * 0.52 * 2), y + h * 0.16 - (i < 2 ? 0 : ih), 1, () => ingot(ctx, id, iw, ih));
      if (left > 0) at(ctx, q.x, q.y - (held(ui, "bar") ? 0 : left > 1 ? ih * (left > 3 ? 2 : 1) : 0), held(ui, "bar") || lit(ui, "bar") ? 1.06 : 1, () => ingot(ctx, id, iw, ih));
      pill(ctx, `mỗi thanh ${bar} g`, x, y + h * 0.36, { size: sm ? 9.4 : 14.5, bg: CREAM, lo: 2 });
    }
  });
}

function balloonScene(ctx, s, g, ui) {
  const sm = g.small, P = PLACE.balloon(g), pose = ui.pose, gases = gasesOf(s), n = pumpedMol(s), t = ui.clock, away = easeOut(clamp(pose.away, 0, 1));
  const [px, py, pk] = P.pump;
  gases.forEach((id, i) => {
    const x = P.cols[i], r = P.R * pose.r, up = lift(id, 1) > 0, rate = Math.sqrt(Math.abs(lift(id, 1)) / 15); // heavier for the same size: falls sooner
    const f = clamp(pose.fly * (up ? 1 : rate * 2.2), 0, 1), knot = P.y + P.R * 1.08, rest = P.floor;
    let bx = x + Math.sin(t * 0.9 + i * 2) * (sm ? 1.2 : 3) * (1 - f), by = knot + Math.sin(t * 1.3 + i) * (sm ? 1 : 2.5) * (1 - f);
    by = up ? mix(by, -g.top - g.oy - 20, f * f) : mix(by, rest, f * f); // the light one leaves over the roof of the market
    if (!s.cut) {
      line(ctx, "#6f4f22", sm ? 1.3 : 2.4, bx, by, x + (sm ? 4 : 9) * Math.sin(t + i), mix(by, P.peg, 0.5), x, P.peg);
      ctx.fillStyle = "#7c4a20"; rr(ctx, x - (sm ? 5 : 10), P.peg - (sm ? 3 : 6), sm ? 10 : 20, sm ? 8 : 16, 2); ctx.fill();
    }
    if (!up || f < 1) at(ctx, bx, by, 1, () => balloon(ctx, id, r, dotsOf(n), t), up ? 0 : f * 0.12);
    if (!s.cut) pill(ctx, full(s) ? `${pretty(id)}: 24,79 L` : `${pretty(id)}: ${num(n)} mol`, x, P.peg + (sm ? 16 : 32), { size: sm ? 10.5 : 16, bg: CREAM, weight: 800, lo: 2, hi: g.sw - 2 });
    else if (f >= 1 && (up || away < 0.2)) { const y = up ? P.y : rest + (sm ? -P.R * 2.5 : -P.R * 2.42); pill(ctx, `${pretty(id)} ${up ? "đã bay lên" : "rơi xuống"}`, x, y, { size: sm ? 10 : 15, bg: CREAM, color: up ? GOOD : DEEP, weight: 800, lo: 2, hi: g.sw - 2 }); }
  });
  if (!s.cut) {
    at(ctx, px, py, pk, () => pumpShape(ctx, ui.drag?.mode === "pump" ? ui.drag.push : ui.push, lit(ui, "pump")));
    if (phase(s) === "work" && !ui.drag) at(ctx, px + (sm ? 34 : 70), py - (sm ? 54 : 128), sm ? 0.6 : 1.1, () => { ctx.rotate(Math.PI / 2); hintArrow(ctx, 0, 0, t); });
    if (full(s)) { const a = glide(ui, "cutter", P.cutter[0], P.cutter[1]); at(ctx, a.x, a.y, P.cutter[2] * (lit(ui, "cutter") ? 1.08 : 1), () => scissors(ctx, held(ui, "cutter") ? 0.5 + 0.4 * Math.sin(t * 12) : 0.4)); if (phase(s) === "cut" && !ui.drag) at(ctx, P.cutter[0], P.cutter[1] - (sm ? 41 : 80), sm ? 0.6 : 1.1, () => { ctx.rotate(-Math.PI / 2); hintArrow(ctx, 0, 0, t); }); }
  }
  if (away > 0) { // the fourth balloon, for liquid water
    ctx.globalAlpha = away;
    const x = P.cols[1], y = P.y - (sm ? 6 : 10), r = P.R;
    ctx.fillStyle = "rgba(255,255,255,.28)"; oval(ctx, x, y, r); ctx.setLineDash(sm ? [4, 4] : [9, 7]); ctx.strokeStyle = "#fff"; ctx.lineWidth = sm ? 1.8 : 3; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    pill(ctx, "1 mol khí: 24,79 L", x, y - r * 0.55, { size: sm ? 9 : 14, bg: "rgba(255,255,255,.85)" });
    const w = pose.wet, R = P.R * Math.cbrt(18 / 24790); // drawn to the same scale as the gas balloons
    line(ctx, "#6f4f22", sm ? 1.3 : 2.4, x, y + (sm ? 0 : 0), x, y + r * 0.3);
    ctx.fillStyle = "#e79bb8"; ctx.beginPath(); ctx.moveTo(x - R * 0.35, y + r * 0.3); ctx.quadraticCurveTo(x - R * (0.8 + 0.3 * w), y + r * 0.3 + R * 1.6, x, y + r * 0.3 + R * 2.7); ctx.quadraticCurveTo(x + R * (0.8 + 0.3 * w), y + r * 0.3 + R * 1.6, x + R * 0.35, y + r * 0.3); ctx.fill(); ctx.strokeStyle = "#9c3d63"; ctx.lineWidth = 1.2; ctx.stroke();
    if (w > 0) { ctx.fillStyle = SKIN.H2O[1]; oval(ctx, x, y + r * 0.3 + R * 1.65, R * 0.72 * w, R * 0.82 * w); }
    if (w >= 1) pill(ctx, "1 mol nước lỏng: khoảng 18 mL", x, y + r + (sm ? 12 : 24), { size: sm ? 11 : 17, edge: SKIN.H2O[1], color: "#175d92", weight: 800 });
    ctx.globalAlpha = 1;
  }
  if (s.cut && phase(s) !== "won") {
    const a = glide(ui, "cup", P.cup[0], P.cup[1]), k = P.cup[2] * (lit(ui, "cup") || held(ui, "cup") ? 1.06 : 1);
    if (!held(ui, "cup")) ground(ctx, a.x, a.y, 32 * k, 6 * k);
    at(ctx, a.x, a.y, k * 0.62, () => glassShape(ctx, 0.34), held(ui, "cup") ? 0.35 : 0);
    pill(ctx, "1 mol nước lỏng: 18 g", P.cup[0], P.cup[1] - (sm ? 60 : 108), { size: sm ? 9.4 : 14.5, bg: CREAM, lo: 2 });
    if (phase(s) === "water" && !ui.drag) at(ctx, P.cup[0] + (sm ? 34 : 64), P.cup[1] - (sm ? 34 : 62), sm ? 0.6 : 1.1, () => hintArrow(ctx, 0, 0, t));
  }
}
function pumpShape(ctx, push, hot) { // 176 tall
  ground(ctx, 0, 0, 52, 8);
  const y = -150 + 52 * clamp(push, 0, 1);
  line(ctx, "#c4ccd2", 8, 0, y, 0, -70);
  if (hot) { ctx.shadowColor = "rgba(255,240,170,.95)"; ctx.shadowBlur = 16; }
  ctx.fillStyle = grad(ctx, y - 9, y + 9, "#ffcf6a", "#d98d1f"); rr(ctx, -46, y - 9, 92, 18, 9); ctx.fill(); ctx.shadowColor = "transparent";
  ctx.fillStyle = gradX(ctx, -20, 20, "#0f5e5a", "#33a69c", "#0f5e5a"); rr(ctx, -19, -94, 38, 90, 7); ctx.fill(); ctx.fillStyle = "#0b4340"; rr(ctx, -23, -98, 46, 11, 4); ctx.fill();
  ctx.fillStyle = "#4a3220"; rr(ctx, -46, -10, 92, 11, 4); ctx.fill();
  txt(ctx, "BƠM", 0, -48, { size: 13, weight: 800, color: "#fff", align: "center" });
}
function scissors(ctx, open) {
  for (const k of [-1, 1]) { ctx.save(); ctx.rotate(k * open * 0.55); ctx.fillStyle = grad(ctx, -58, 0, "#eef3f6", "#93a3ad"); poly(ctx, 0, -58, k * 9, -8, -k * 5, 4); ctx.strokeStyle = "#5d6b74"; ctx.lineWidth = 1; ctx.stroke(); ctx.strokeStyle = k < 0 ? RED : "#a62a1b"; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(-k * 15, 28, 12, 17, k * 0.4, 0, TAU); ctx.stroke(); line(ctx, "#a62a1b", 7, -k * 2, 4, -k * 7, 14); ctx.restore(); }
  ctx.fillStyle = "#4a555c"; oval(ctx, 0, 0, 4.4);
}

function flaskScene(ctx, s, g, ui) {
  const sm = g.small, P = PLACE.flask(g), pan = panOf(g, "flask"), p = phase(s), [sx, sy, sk] = P.scale;
  at(ctx, sx, sy, sk, () => drawScale(ctx, ui.pose.reading, capOf(s), `${fixed(readingOf(s), 1)} g`));
  for (const id of ["empty", "full"]) {
    const [hx, hy, k] = P[id], on = ui.on === id, isFull = id === "full";
    if (on) { ctx.strokeStyle = "rgba(255,240,205,.8)"; ctx.setLineDash(sm ? [3, 3] : [6, 5]); ctx.lineWidth = sm ? 1.2 : 2; ctx.beginPath(); ctx.ellipse(hx, hy - 4, 42 * k, 10 * k, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    const a = glide(ui, id, on ? pan.x : hx, on ? pan.y : hy);
    if (!on && !held(ui, id)) ground(ctx, a.x, a.y, 46 * k, 8 * k);
    const tag = isFull ? (s.label === "none" ? "?" : pretty(s.label)) : "0 g khí";
    at(ctx, a.x, a.y, k * (lit(ui, id) || held(ui, id) ? 1.05 : 1), () => flask(ctx, id, isFull, tag, ui.clock));
    pill(ctx, isFull ? (p === "won" ? pretty(flaskOf(s).gas) : "khí lạ") : "đã hút hết khí", hx, hy - (sm ? 71 : 148), { size: sm ? 9.4 : 15, bg: CREAM, weight: 700, lo: 2, hi: g.sw - 2 });
    if (p === "work" && !ui.drag && !(isFull ? s.sawFull : s.sawEmpty)) at(ctx, hx + (isFull ? -1 : 1) * (sm ? 36 : 78), hy - (sm ? 34 : 72), sm ? 0.6 : 1.1, () => hintArrow(ctx, 0, 0, ui.clock, isFull ? -1 : 1));
  }
  for (const id of [...LABELS].sort((a, b) => (held(ui, `tag-${a}`) ? 1 : 0) - (held(ui, `tag-${b}`) ? 1 : 0))) {
    const i = LABELS.indexOf(id), w = P.tags[2] - (sm ? 5 : 16), h = P.tags[3] - (sm ? 6 : 10), gone = s.label === id;
    const hx = P.tags[0] + i * P.tags[2] + w / 2, hy = P.tags[1] + h / 2 + (sm ? 2 : 4), a = glide(ui, `tag-${id}`, hx, hy);
    if (gone && !held(ui, `tag-${id}`)) { ctx.strokeStyle = "rgba(255,240,205,.7)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.4; rr(ctx, hx - w / 2, hy - h / 2, w, h, 6); ctx.stroke(); ctx.setLineDash([]); continue; }
    ctx.globalAlpha = canLabel(s) ? 1 : 0.62;
    shadow(ctx, held(ui, `tag-${id}`) ? 10 : 4, 2, () => { ctx.fillStyle = lit(ui, `tag-${id}`) ? "#fff" : "#f6e2b4"; ctx.beginPath(); const q = h * 0.24, [x, y] = [a.x - w / 2, a.y - h / 2]; ctx.moveTo(x + q, y); ctx.lineTo(x + w - 3, y); ctx.lineTo(x + w - 3, y + h); ctx.lineTo(x + q, y + h); ctx.lineTo(x, y + h - q); ctx.lineTo(x, y + q); ctx.closePath(); ctx.fill(); });
    ctx.fillStyle = "#8a5a24"; oval(ctx, a.x - w / 2 + (sm ? 6 : 11), a.y, sm ? 2 : 4);
    txt(ctx, pretty(id), a.x + (sm ? 3 : 5), a.y - (sm ? 5 : 10), { size: sm ? 16 : 24, weight: 800, align: "center" });
    txt(ctx, substanceById(id).name.toLowerCase(), a.x + (sm ? 3 : 5), a.y + (sm ? 10 : 17), { size: sm ? 8.8 : 13.5, weight: 600, color: SOFT, align: "center", maxW: w - (sm ? 16 : 28) });
    ctx.globalAlpha = 1;
  }
}

function petals(ctx, g, t) { // lotus petals drift down after a finished job
  const u = g.small ? 0.55 : 1;
  for (let i = 0; i < 34; i++) {
    const f = (1 - t) * (0.9 + 0.5 * rnd(i, 51)) - 0.12 * rnd(i, 52); if (f <= 0 || f > 1.1) continue;
    const x = g.w * rnd(i, 53) + Math.sin(f * 9 + i) * 22 * u, y = g.top + (g.h - g.top) * f;
    ctx.save(); ctx.translate(x, y); ctx.rotate(f * 5 + i); ctx.globalAlpha = Math.min(1, t * 3);
    ctx.fillStyle = i % 3 ? "#f58fb4" : "#ffd1e0"; ctx.beginPath(); ctx.moveTo(0, -11 * u); ctx.quadraticCurveTo(9 * u, 0, 0, 11 * u); ctx.quadraticCurveTo(-9 * u, 0, 0, -11 * u); ctx.fill(); ctx.restore();
  }
}

const SCENE = { seeds: pouringScene, shop: pouringScene, gulp: gulpScene, mole: moleScene, mass: massScene, balloon: balloonScene, flask: flaskScene };

function draw(ctx, s, view) {
  const ui = wake(s), g = geo(view);
  const size = `${g.small}|${view.w}x${view.h}|${s.job}`;
  if (ui.size !== size) { ui.size = size; ui.at = {}; }
  ui.dt = clamp(ui.clock - (ui.drawn ?? ui.clock), 0, 0.1); ui.drawn = ui.clock;
  ctx.save(); ctx.scale(g.k, g.k);
  drawMarket(ctx, s, g);
  ctx.save(); ctx.translate(g.ox, g.oy); SCENE[s.job](ctx, s, g, ui); ctx.restore();
  ctx.fillStyle = "rgba(58,30,12,.86)"; ctx.fillRect(0, g.h - g.foot, g.w, g.foot);
  txt(ctx, footnote(s), g.w / 2, g.h - g.foot / 2 + 0.5, { size: g.small ? 8.4 : 13, weight: 500, color: "#ffeccb", align: "center", maxW: g.w - 8 });
  if (ui.party > 0) petals(ctx, g, ui.party);
  drawTabs(ctx, s, g); drawBubble(ctx, s, g); drawCards(ctx, s, g);
  ctx.restore();
}

// ---------- pointer ----------
const measureCtx = () => stage().getContext("2d");
/** What lies under the finger: a sign, a button of the bubble, or a thing in the scene. */
function under(s, g, p) {
  const q = stagePoint(g, p), c = scenePoint(g, p);
  const tab = tabsOf(g).find(b => inside(q, b)); if (tab) return { id: `job-${tab.id}`, press: true };
  const button = buttonsOf(measureCtx(), s, g).find(b => inside(q, b, g.small ? 3 : 2)); if (button) return { ...button, press: true };
  if (q.y < g.top) return null;
  const hits = propsOf(s, g).filter(r => inside(c, r, 3));
  hits.sort((a, b) => Math.hypot(c.x - a.x - a.w / 2, c.y - a.y - a.h / 2) - Math.hypot(c.x - b.x - b.w / 2, c.y - b.y - b.h / 2));
  return hits.find(h => h.id !== "heap") ?? hits[0] ?? null;
}
const RATE = { seeds: 420, shop: 34 }; // per second at full tilt: seeds, grams

const pointer = {
  down(p, s, api, view) {
    const ui = wake(s), g = geo(view), h = under(s, g, p);
    if (!h) return false;
    if (h.press) { ui.press = h.id; return true; }
    const c = scenePoint(g, p), a = ui.at?.[h.id];
    ui.drag = { ...h, sx: c.x, sy: c.y, x: c.x, y: c.y, ox: a ? a.x - c.x : 0, oy: a ? a.y - c.y : 0, moved: false, tilt: 0, push: 0, poured: 0 };
    return true;
  },
  move(p, s, api, view) {
    const ui = wake(s), d = ui.drag; if (!d) return;
    const g = geo(view), c = scenePoint(g, p);
    d.x = c.x; d.y = c.y;
    if (!d.moved && Math.hypot(c.x - d.sx, c.y - d.sy) > (g.small ? 5 : 6)) d.moved = true;
    if (!d.moved) return;
    if (d.mode === "tilt") {
      if (s.job === "seeds" && s.g1 === "none") { if (!d.told) { d.told = true; ui.nudge = 1; ui.tip = 2.2; } return; }
      d.tilt = clamp((c.x - d.sx + Math.max(0, c.y - d.sy) * 0.4) / (g.small ? 74 : 170), 0, 1);
    } else if (d.mode === "pump") {
      const travel = g.small ? 26 : 52;
      d.push = clamp((c.y - d.sy) / travel, 0, 1);
      if (d.push >= 1 && !d.stroke) { d.stroke = true; act(s, api, "pump"); }
      if (d.push < 0.25) { d.stroke = false; if (c.y < d.sy) d.sy = c.y; }
    } else if (d.mode === "slide") {
      const [x0, x1] = PLACE.gulp(g).rope;
      s.buoy = clamp(Math.round(((c.x - x0) / (x1 - x0)) * ROPE), 0, ROPE);
      if (s.buoy !== d.last) { d.last = s.buoy; api.sync(); }
    }
  },
  up(p, s, api, view) {
    const ui = wake(s), g = geo(view), d = ui.drag;
    if (ui.press) {
      const h = under(s, g, p), id = ui.press; ui.press = null;
      if (h?.id !== id) return;
      if (id.startsWith("job-")) begin(s, api, id.slice(4)); else act(s, api, id);
      return;
    }
    if (!d) return;
    ui.drag = null;
    if (d.mode === "slide") { if (d.moved) api.emit("param", { key: "buoy", value: s.buoy }, "param"); return; }
    if (d.mode === "pump") { ui.push = d.push; if (!d.moved) act(s, api, "pump"); return; }
    if (d.mode === "tilt") {
      if (!d.moved) act(s, api, d.act);
      else if (d.poured) { api.emit("poured", { job: JOBS[s.job].no, mass: readingOf(s) }, "action"); judge(s, api); }
      return;
    }
    if (d.act === "take" && !d.moved) return; // a tap on the heap does nothing: taking off needs a real movement
    if (!d.moved || hit(d.drop, { x: d.x, y: d.y })) act(s, api, d.act);
  },
  hover(p, s, api, view) {
    const ui = wake(s), h = under(s, geo(view), p);
    ui.hover = h?.id ?? null;
    stage().style.cursor = !h ? "" : h.press ? "pointer" : h.mode === "slide" ? "ew-resize" : "grab";
  },
};

// ---------- the clock ----------
function step(s, dt, api) {
  const ui = wake(s), pose = ui.pose, d = ui.drag;
  ui.clock += dt;
  if (ui.seen !== s.job) restage(s);
  for (const [key, rate] of [["nudge", 2], ["spill", 1], ["splash", 1.4], ["push", 3.4], ["tip", 1]]) ui[key] = Math.max(0, (ui[key] ?? 0) - dt * rate);
  ui.party = Math.max(0, ui.party - dt * 0.36);
  const goal = d?.mode === "tilt" ? d.tilt : ui.spill > 0 ? 0.5 : 0;
  ui.tilt += (goal - ui.tilt) * (1 - Math.exp(-14 * dt));
  ui.flow = 0;
  if (d?.mode === "tilt" && ui.tilt > 0.12) { // the more it leans, the faster it runs
    const rate = RATE[s.job] * ui.tilt ** 2.4;
    ui.flow = ui.tilt;
    ui.frac = (ui.frac ?? 0) + rate * dt * (s.job === "shop" ? 10 : 1);
    const k = Math.floor(ui.frac); ui.frac -= k;
    if (k) { if (s.job === "seeds") d.poured += pour(s, k); else { const before = s.grams; setGrams(s, s.grams + k / 10); d.poured += s.grams - before; } }
  } else if (ui.spill > 0) ui.flow = 0.4;
  const ease = (key, to, r) => { pose[key] += (to - pose[key]) * (1 - Math.exp(-r * dt)); if (Math.abs(to - pose[key]) < 1e-4 * Math.max(1, Math.abs(to))) pose[key] = to; };
  ease("reading", readingOf(s), 11);
  ease("beam", beamOf(s), 5);
  ease("r", Math.cbrt(pumpedMol(s)), 7);
  ease("mark", markOf(s), 3.2);
  const run = (key, on, time) => { pose[key] = clamp(pose[key] + (on ? dt / time : -dt * 4), 0, 1); };
  run("fly", s.cut, 2.6);
  run("away", s.cut && s.g3 !== "none", 1.1);
  run("wet", s.water, 0.5);
  run("sent", s.sent > 0 && s.sent === s.count, 1.5);
  for (const id of PACKS) pose.open[id] = isOpen(s, id) ? Math.min(1, pose.open[id] + dt * 2.6) : 0;
}

// ---------- panel ----------
/** Hands-on moves of the job as buttons, so that everything can be done from the keyboard too. */
function movesOf(s) {
  const p = phase(s);
  if (s.job === "seeds" && s.g1 !== "none") return [{ id: "ladle", label: "Đong thêm 1 gáo 10 hạt" }, { id: "take", label: "Bớt 10 hạt", off: !s.count }];
  if (s.job === "mole" && s.g1 !== "none") return PACKS.map(id => ({ id: `pack-${id}`, label: `Cân gói ${packName(id)}` }));
  if (s.job === "mass" && p === "work") return [...(s.boxedA ? [] : [{ id: "box-a", label: `Đóng hộp ${substanceById(pairOf(s).a).name.toLowerCase()}` }]), ...(s.boxedB ? [] : [{ id: "box-b", label: `Đóng hộp ${substanceById(pairOf(s).b).name.toLowerCase()}` }])];
  if (s.job === "mass" && (p === "match" || p === "won")) return [{ id: "bar", label: `Thêm 1 thanh ${pairOf(s).bar} g`, off: s.bars >= 5 }];
  if (s.job === "balloon") return p === "work" ? [{ id: "pump", label: "Bơm 1 nhát" }] : p === "cut" ? [{ id: "cut", label: "Cắt dây" }] : p === "water" ? [{ id: "water", label: "Đổ nước vào bóng" }] : [];
  if (s.job === "flask" && s.g1 !== "none") return [{ id: "empty", label: "Cân bình hút hết khí" }, { id: "full", label: "Cân bình có khí lạ" }, ...(p === "label" ? LABELS.map(id => ({ id: `tag-${id}`, label: `Dán nhãn ${pretty(id)}`, off: s.label === id })) : [])];
  return [];
}
/** A group of buttons that follows the state. */
const buttonGroup = listOf => ({
  type: "custom",
  render(boxNode, api) {
    let shown = "";
    return () => {
      const list = listOf(api.state), key = JSON.stringify(list);
      boxNode.hidden = !list.length;
      if (key === shown) return;
      const focus = boxNode.contains(document.activeElement) ? document.activeElement.dataset.id : null;
      shown = key;
      boxNode.replaceChildren(...list.map(b => { const n = document.createElement("button"); n.type = "button"; n.textContent = b.label; n.dataset.id = b.id; if (b.main) n.className = "primary"; n.disabled = !!b.off; n.addEventListener("click", () => act(api.state, api, b.id)); return n; }));
      if (focus) (boxNode.querySelector(`[data-id="${focus}"]:not(:disabled)`) ?? boxNode.querySelector("button:not(:disabled)"))?.focus();
    };
  },
});
const speech = { type: "custom", render(node, api) { const q = document.createElement("p"); q.className = "hint"; q.style.margin = "0"; q.setAttribute("aria-live", "polite"); node.append(q); return () => { const t = talk(api.state).text; if (q.textContent !== t) q.textContent = t; }; } };
const swap = (key, label, options, job) => ({ type: "select", key, label, options, visible: s => s.job === job, onChange(s) { startJob(s, job); restage(s); } });

mount({
  slug: "mol",
  version: "1.0.0",
  title: "Mol và các đại lượng liên quan",
  hint: "Đoán trước, rồi kéo đồ trên ghe để kiểm tra: gáo, bao, gói lá, hộp 1 mol, cần bơm, nhãn. Chạm vào món đồ cũng được.",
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
    buttonGroup(movesOf),
    {
      type: "slider", key: "count", label: "Đổ hạt lên cân", min: 0, max: SEED_MAX, step: 1, visible: s => s.job === "seeds", disabled: s => s.g1 === "none", format: (v, s) => `${num(seedMass(s, v), 2)} g`,
      onChange(s) { s.pure = s.count === 0; }, onCommit(s, api) { judge(s, api); },
    },
    { type: "slider", key: "buoy", label: "Phao: em đoán số phân tử", min: 0, max: ROPE, step: 1, visible: s => s.job === "gulp", disabled: s => s.anchored, format: v => power(v) },
    { type: "select", key: "order", label: "Đơn của khách", options: [...ORDERS.map((o, i) => ({ value: i + 1, label: `${i + 1}. ${o.ask[0].toUpperCase()}${o.ask.slice(1)}` })), { value: 0, label: "Tự do cân, không có đơn" }], visible: s => s.job === "shop", onChange(s) { takeOrder(s, s.order); } },
    { type: "select", key: "jar", label: "Lọ đang rót", options: JARS.map(id => ({ value: id, label: `${substanceById(id).name} ${pretty(id)}` })), visible: s => s.job === "shop", onChange(s) { s.grams = s.given = 0; } },
    { type: "slider", key: "grams", label: "Rót lên cân", min: 0, max: SHOP_MAX, step: 0.1, visible: s => s.job === "shop", unit: "g", digits: 1, onChange(s) { setGrams(s, s.grams); }, onCommit(s, api) { judge(s, api); } },
    { type: "heading", label: "Đổi đồ trên ghe", visible: s => ["seeds", "mass", "balloon", "flask"].includes(s.job) },
    swap("seed", "Loại hạt", Object.entries(SEEDS).map(([value, x]) => ({ value, label: x.name[0].toUpperCase() + x.name.slice(1) })), "seeds"),
    swap("pair", "Cặp chất trên cân", PAIRS.map((q, i) => ({ value: i + 1, label: `${substanceById(q.a).name} và ${substanceById(q.b).name.toLowerCase()}, ${q.mass} g` })), "mass"),
    swap("light", "Khí trong quả bóng 1", LIGHT.map(id => ({ value: id, label: `${substanceById(id).name} ${pretty(id)}` })), "balloon"),
    swap("heavy", "Khí trong quả bóng 3", HEAVY.map(id => ({ value: id, label: `${substanceById(id).name} ${pretty(id)}` })), "balloon"),
    swap("flask", "Bình lạ số", FLASKS.map((f, i) => ({ value: i + 1, label: `Bình ${i + 1}, ${num(f.V, 4)} L` })), "flask"),
  ],
  readouts: [["Khối lượng m", "m"], ["Lượng chất n", "n"], ["Số hạt N", "N"], ["Thể tích khí V", "V"]].map(([label, key]) => ({ label, value: s => facts(s)[key] })),
});
