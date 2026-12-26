import { mount, fmt, clamp } from "../../kit/v1/kit.js";
import {
  ATOMS, SUBSTANCES, HCO3, ITEMS, JAR, BINS, STAGES, GASES, MAX_PUFFS, SEEN_AT, U, JAR_BOX,
  initialState, sanitize, stageOf, itemsOf, stageItems, binOf, binNo, itemNo, drawerText, placedIn, isRight, hasSeen, canJudge, guessedRight,
  chooseStage, lift, toBelt, redo, probe, look, judge, burn, sort, score, claims, coach, jarParts, jarCount,
  heatCurve, heatWords, magnetPull, magnetWords, picture, jarPicture, panX, shareAt, flyGas, reaction, elementsOf,
} from "./model.js";

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const INK = "#1c2447";
const AMBER = "#ffc64d";
const SIDE = { pure: { base: "#148f8c", light: "#2fb7ae", dark: "#0c6a6b", pale: "#d8f3ef", name: "CHẤT TINH KHIẾT" }, mixed: { base: "#e4624e", light: "#f58a70", dark: "#b4412f", pale: "#ffe6de", name: "HỖN HỢP" } };
const SKY = {
  sang: { top: "#7cc6ee", low: "#e6f6fb", hill: "#8fc9a8", hill2: "#6fb18f", ground: "#b9c4cf", wall: "#f4e8d3", sun: "#fff6cf", at: [0.8, 0.2] },
  chieu: { top: "#6a5fb0", low: "#ffc48a", hill: "#a06a8c", hill2: "#7d4f78", ground: "#b99aa6", wall: "#f3dcc4", sun: "#ffe09a", at: [0.55, 0.42] },
  dem: { top: "#121a42", low: "#40558f", hill: "#28396b", hill2: "#1d2a55", ground: "#4b587e", wall: "#d8cfd0", sun: "#f4f1da", at: [0.74, 0.2] },
};

const rnd = (a, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const ease = (dt, k) => 1 - Math.exp(-k * dt);

// ---------- layout ----------
const LEVER = { from: (128 * Math.PI) / 180, to: (232 * Math.PI) / 180 }; // the arc on the left of the lens, bottom to top
/** The counter keeps a sensible shape: very low canvases are scaled down, very tall ones keep a band above and below. */
function fit({ w, h }) {
  const k = h < 380 ? h / 380 : w < 560 && h > w * 1.3 ? Math.max(1, Math.min(w / 360, h / 470)) : 1;
  const W = w / k, H = Math.min(h / k, W < 560 ? Math.max(470, W * 1.3) : Math.max(560, W * 1.1));
  return { k, w: W, h: H, top: (h - H * k) / 2, full: { w, h } };
}
/** Pointer handlers written in counter coordinates. */
const onCounter = handlers => Object.fromEntries(Object.entries(handlers).map(([name, fn]) => [name, (p, s, api, view) => { const f = fit(view); return fn({ ...p, x: p.x / f.k, y: (p.y - f.top) / f.k }, s, api, f); }]));
function geo(view, s) {
  const { w, h } = view;
  const small = w < 560 || h < 470;
  const pad = small ? 4 : 12;
  const foot = small ? 13 : 20;
  const tabs = { h: small ? 27 : 48 };
  const say = { x: pad, y: tabs.h + (small ? 3 : 7), w: w - 2 * pad, h: small ? 64 : 94 };
  const beltH = small ? 58 : 108, binH = small ? 66 : 128;
  const belt = { y: h - foot - beltH, h: beltH };
  const bin = { y: belt.y - binH, h: binH };
  const top = say.y + say.h + (small ? 5 : 12);
  const desk = bin.y - (small ? 3 : 10);
  const rim = small ? 6 : 12;
  const r = Math.max(26, Math.min((desk - top) / 2 - rim, w * (small ? 0.198 : 0.185)));
  const arc = r + rim + (small ? 5 : 9);
  const lens = { r, rim, arc, x: arc + (small ? 11 : 28), y: desk - r - rim + (small ? 1 : 0) };
  const size = small ? 50 : clamp(w * 0.13, 70, 118);
  const stand = { x: lens.x + r + rim + size / 2 + (small ? 5 : 26), y: desk - size / 2 - (small ? 5 : 12), size };
  const cardX = stand.x + size / 2 + (small ? 6 : 26);
  const toolH = small ? 43 : 96;
  const card = { x: cardX, y: top, w: w - pad - cardX, h: desk - top - toolH - (small ? 4 : 10) };
  const tools = ["nhiet", "nam-cham"].map((id, k) => ({ id, x: card.x + k * (card.w / 2 + 2), y: desk - toolH, w: card.w / 2 - 2, h: toolH }));
  const stage = stageOf(s);
  const n = stage.bins.length;
  const gap = small ? 3 : 8;
  const cw = (w - 2 * pad - gap * (n - 1)) / n;
  const cells = stage.bins.map((id, k) => ({ id, x: pad + k * (cw + gap), y: bin.y, w: cw, h: bin.h, side: binOf(id).side }));
  const ids = s.stage === 5 ? GASES.map(q => q.key) : stageItems(s.stage);
  const slots = ids.map((id, k) => ({ id, x: ((k + 0.5) * (w - 2 * pad)) / ids.length + pad, w: (w - 2 * pad) / ids.length }));
  return { w, h, small, pad, foot, tabs, say, belt, bin, top, desk, lens, stand, card, tools, cells, slots, icon: small ? 33 : 72, tray: small ? 25 : 50 };
}
const inBox = (b, p, m = 0) => p.x >= b.x - m && p.x <= b.x + b.w + m && p.y >= b.y - m && p.y <= b.y + b.h + m;
const knobAt = (g, zoom) => { const a = mix(LEVER.from, LEVER.to, zoom / 100); return { a, x: g.lens.x + g.lens.arc * Math.cos(a), y: g.lens.y + g.lens.arc * Math.sin(a) }; };
/** Zoom for a pointer near the arc. */
const zoomFrom = (g, p) => { let a = Math.atan2(p.y - g.lens.y, p.x - g.lens.x); if (a < 0) a += TAU; if (p.x > g.lens.x) a = p.y > g.lens.y ? 0 : TAU; return clamp(((a - LEVER.from) / (LEVER.to - LEVER.from)) * 100, 0, 100); };

const speech = s => {
  if (s._burn != null) return { head: "Đang nung trong tủ hút, có người lớn làm cùng.", sub: "Nhìn trong kính: từng nguyên tử rời chỗ cũ." };
  if (s._ask) return { head: `Sắp nung! Chủ hàng khai: “${ITEMS.nung.claim}”`, sub: "Đoán trước đã: em có tin không?", judge: true };
  return s._say ?? coach(s);
};
const canGoOn = s => score(s).done && s.cleared.length < STAGES.length;
/** Buttons in the speech bubble; every one is also in the panel. */
function pills(s, g) {
  const q = speech(s);
  const H = g.small ? 26 : 38;
  const out = [];
  const add = (id, text, w, color, on) => out.push({ id, text, w, h: H, color, on });
  if (q.judge) {
    const b = s._ask ? "" : s.believe[s.item];
    add("yes", "Tin", g.small ? 78 : 104, "#148f8c", b === "yes");
    add("no", "Không tin", g.small ? 92 : 128, "#e4624e", b === "no");
  } else if (q.next && canGoOn(s)) add("next", "Chuyến sau ▸", g.small ? 88 : 150, "#e58e13", true);
  const total = out.reduce((n, b) => n + b.w + 8, -8);
  const aside = !g.small || q.next;
  let x = aside ? g.say.x + g.say.w - total - (g.small ? 6 : 16) : g.say.x + 54;
  for (const b of out) { b.x = x; b.y = aside ? g.say.y + (g.say.h - H) / 2 : g.say.y + g.say.h - H - 4; x += b.w + 8; }
  return out;
}

// ---------- what the learner does (scene and panel both end up here) ----------
const hush = s => { s._say = null; s._ask = false; };
const tell = (s, words, tone = "work") => { s._say = { head: words.head, sub: words.why ?? words.sub, tone }; s._mood = tone; s._moodAt = s._clock ?? 0; };

function goStage(s, api, no, emit) {
  hush(s);
  chooseStage(s, no);
  s._fresh = true; // the new shipment rolls in from the side
  s._burn = s._test = s._mark = null;
  api.sync();
  if (emit) api.emit("param", { key: "stage", value: s.stage }, "param");
}
function pickItem(s, api, id, emit = true) {
  if (s.item === id || !lift(s, id)) return;
  hush(s);
  s._test = s._mark = s._burn = null;
  s._looked = false;
  api.sync();
  if (emit) api.emit("param", { key: "item", value: id }, "param");
}
function putBack(s, api, id) {
  if (s.item !== id && !placedIn(s, id)) return;
  hush(s);
  toBelt(s, id);
  s._burn = s._test = null;
  api.sync();
  api.emit("param", { key: "item", value: s.item }, "param");
}
function lookAt(s, api, zoom) {
  if (!ITEMS[s.item]) return;
  if (s._ask || (s._say && zoom >= SEEN_AT && !s._looked)) hush(s);
  const fresh = look(s, zoom);
  s._test = null;
  if (s.zoom >= SEEN_AT && !s._looked) {
    s._looked = true;
    api.emit("inspect", { item: itemNo(s.item) }, "action");
  }
  if (fresh) api.sync();
}
function answer(s, api, yes) {
  const id = s._ask ? "nung" : s.item;
  if (!judge(s, id, yes)) return;
  api.emit("claim", { item: itemNo(id), believe: yes ? 1 : 0 }, "action");
  if (s._ask) startBurn(s, api); else hush(s);
  api.sync();
}
function runTest(s, api, kind) {
  if (s.stage === 5) return;
  if (!ITEMS[s.item]) return tell(s, { head: "Bàn soi đang trống.", why: "Kéo một món trên băng chuyền lên bàn đã, rồi hãy thử." }, "bad");
  if (s._burn != null) return;
  if (kind === "nhiet" && s.item === "tron" && !s.burnt) {
    if (!s._ask && !s.believe.nung) { hush(s); s._ask = true; return api.sync(); }
    return startBurn(s, api);
  }
  hush(s);
  if (!probe(s, kind)) return;
  s._test = { kind, id: s.item, t: 0 };
  api.emit("test", { item: itemNo(s.item), test: kind === "nhiet" ? 1 : 2 }, "action");
  api.sync();
}
function startBurn(s, api) {
  hush(s);
  if (!burn(s)) return;
  s._burn = 0;
  s.pan = 50;
  s._looked = true;
  s._home = { ...(s._home ?? {}), nung: null };
  api.emit("test", { item: itemNo("tron"), test: 1 }, "action");
  api.sync();
}
function dropIn(s, api, id, bin) {
  const asked = guessedRight(s, id);
  const r = sort(s, id, bin);
  if (!r) return;
  hush(s);
  s._burn = s._test = null;
  let head = r.head;
  if (r.ok && asked !== null) head += ITEMS[id].honest ? ` Tờ khai thật, ${asked ? "em tin là phải" : "vậy mà em không tin"}.` : ` Tờ khai sai, ${asked ? "em đoán trúng" : "em bị lừa rồi"}.`;
  tell(s, { head, why: r.why }, r.ok ? "good" : "bad");
  s._flash = { bin, ok: r.ok, t: 0 };
  if (!r.moved) return api.sync();
  if (r.ok && id === JAR) s._jarGone = { bin, t: 0, parts: s._jar?.parts ?? [] };
  api.emit("sort", { item: itemNo(id), bin: binNo(bin), correct: r.ok ? 1 : 0 }, "action");
  if (r.done) {
    const c = claims(s);
    api.emit("shipment-sorted", { shipment: s.stage, items: score(s).total, wrongDrops: s.miss[s.stage] ?? 0, claimsAnswered: c.answered, claimsRight: c.right }, "result");
    s._party = 0;
    s._say.next = true;
    if (r.fresh) {
      api.emit("shipment-cleared", { shipment: s.stage }, "goal");
      if (s.cleared.length === STAGES.length) api.emit("all-cleared", { shipments: STAGES.length }, "goal");
    }
  }
  api.sync();
}
function puff(s, api, key, emit = true) {
  if (s.stage !== 5 || !GASES.some(q => q.key === key)) return;
  if (emit) {
    if (s[key] >= MAX_PUFFS) return tell(s, { head: "Khí này đủ rồi.", why: "Muốn pha lại từ đầu thì bấm Xả bình." }, "bad");
    s[key] += 1;
  }
  hush(s);
  s._puff = { key, t: 0 };
  api.sync();
  if (emit) api.emit("param", { key, value: s[key] }, "param");
}
function drain(s, api) {
  if (!jarCount(s)) return;
  hush(s);
  s.n2 = s.o2 = s.co2 = 0;
  api.sync();
  api.emit("jar-emptied", {}, "action");
}
const nextStage = (s, api) => {
  const after = [...STAGES.slice(s.stage), ...STAGES.slice(0, s.stage - 1)];
  goStage(s, api, (after.find(k => !s.cleared.includes(k.no)) ?? after[0]).no, true);
};
function press(s, api, id) {
  if (id === "yes" || id === "no") answer(s, api, id === "yes");
  if (id === "next") nextStage(s, api);
}

// ---------- motion ----------
/** Where every thing belongs right now: on the belt, on the stand or in a drawer. */
function homes(s, g) {
  const out = {};
  if (s.stage === 5) { out[JAR] = { x: g.stand.x, y: g.stand.y, size: g.stand.size }; return out; }
  for (const slot of g.slots) {
    const id = slot.id;
    if (id === "nung" && !s.burnt) continue;
    const bin = placedIn(s, id);
    if (s.item === id) out[id] = { x: g.stand.x, y: g.stand.y, size: g.stand.size };
    else if (bin) {
      const c = g.cells.find(q => q.id === bin);
      const mates = itemsOf(s).filter(o => placedIn(s, o) === bin && s.item !== o);
      const step = Math.min(g.tray * 1.35, (c.w - 8) / mates.length);
      out[id] = { x: c.x + c.w / 2 + (mates.indexOf(id) - (mates.length - 1) / 2) * step, y: c.y + c.h - g.tray / 2 - (g.small ? 5 : 9), size: Math.min(g.tray, step), bin };
    } else out[id] = { x: slot.x, y: g.belt.y + g.icon / 2 + (g.small ? 1 : 5), size: g.icon };
  }
  return out;
}

function tick(s, dt, api) {
  s._clock = (s._clock ?? 0) + dt;
  const g = s._g;
  if (!g) return;
  s._looked ??= s.zoom >= SEEN_AT; // a restored view has been looked at before
  const home = homes(s, g);
  const pos = (s._home ??= {});
  if (s._fresh) { for (const id of Object.keys(home)) pos[id] = { x: g.w + 60 + home[id].x * 0.7, y: home[id].y, size: home[id].size }; s._fresh = false; }
  s._roll = (s._roll ?? 0);
  let rolling = 0;
  for (const id of Object.keys(home)) {
    const to = home[id];
    const d = s._drag;
    const q = (pos[id] ??= id === "nung" ? { x: g.stand.x, y: g.stand.y, size: 4 } : { ...to });
    const held = d?.kind === "thing" && d.id === id && d.moved;
    const k = ease(dt, held ? 28 : 7);
    const size = held ? Math.max(g.icon, to.size * 0.8) * 1.08 : to.size;
    if (!held && id !== JAR && !to.bin && s.item !== id) rolling = Math.max(rolling, Math.abs(to.x - q.x));
    q.x = mix(q.x, held ? d.x : to.x, k);
    q.y = mix(q.y, held ? d.y - (g.small ? 12 : 0) : to.y, k);
    q.size = mix(q.size, size, ease(dt, 9));
  }
  if (rolling > 3) s._roll -= dt * 160;
  // the magnifier follows the lever smoothly; tests and gases run on
  const z = s.zoom / 100;
  s._z = s._z == null ? z : s._drag?.kind === "lever" ? mix(s._z, z, ease(dt, 25)) : mix(s._z, z, ease(dt, s._auto ? 3.2 : 9));
  if (Math.abs(s._z - z) < 0.003) { s._z = z; s._auto = false; }
  if (s._test) {
    const was = s._test.t;
    s._test.t = Math.min(1, was + dt / (s._test.kind === "nhiet" ? 4.2 : 1.9));
    if (was < 1 && s._test.t >= 1) { const v = s._test.kind === "nhiet" ? heatWords(s._test.id) : magnetWords(s._test.id); tell(s, v); api.sync(); }
  }
  if (s._burn != null && (s._burn += dt / 4) >= 1) {
    s._burn = null;
    tell(s, { head: "Nung xong! Vẫn từng ấy nguyên tử, nhưng Fe và S đã liên kết.", why: "Thử nam châm xem hộp đã nung còn bị hút không." });
    api.sync();
  }
  for (const key of ["_flash", "_puff", "_party", "_jarGone", "_mark"]) {
    if (s[key] == null) continue;
    if (key === "_party") { // first the reason for the last thing, then what the whole shipment teaches
      if ((s._party += dt) > 7) { s._party = null; if (s._say?.next) { hush(s); api.sync(); } }
    } else if ((s[key].t += dt / { _flash: 1.1, _puff: 0.7, _jarGone: 0.8, _mark: 4.5 }[key]) > 1) s[key] = null;
  }
  const flying = s.stage === 5 ? syncJar(s) : ITEMS[s.item]?.phase === "gas" ? syncGas(s) : null;
  if (flying) {
    s._gasDt = (s._gasDt ?? 0) + dt;
    if (s._gasDt > 0.015) { flyGas(flying.parts, flying, s._gasDt); s._gasDt = 0; }
  }
}
const syncGas = s => { if (s._gas?.id !== s.item) { const p = picture(s.item); s._gas = { id: s.item, W: p.W, H: p.H, parts: p.parts.map(q => ({ ...q })) }; } return s._gas; };
/** Keep the flying particles in step with the counters: add what was let in, drop what was let out. */
function syncJar(s) {
  const key = GASES.map(q => s[q.key]).join();
  const jar = (s._jar ??= { key: "", ...JAR_BOX, parts: [] });
  if (jar.key !== key) {
    const want = jarPicture(s).parts;
    for (const { sub } of GASES) {
      const have = jar.parts.filter(p => p.sub === sub), need = want.filter(p => p.sub === sub);
      if (have.length > need.length) jar.parts = jar.parts.filter(p => p.sub !== sub || have.indexOf(p) < need.length);
      else jar.parts.push(...need.slice(have.length).map((p, i) => (jar.key ? { ...p, x: 1.05 + 0.3 * i, y: -1.15, vy: Math.abs(p.vy) + 0.35 } : p)));
    }
    jar.key = key;
  }
  return jar;
}

// ---------- drawing: small tools ----------
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const oval = (c, x, y, a, b, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot, 0, TAU); };
const blob = (c, color, x, y, a, b = a, rot = 0) => { c.fillStyle = color; oval(c, x, y, a, b, rot); c.fill(); };
const path = (c, pts, close = true) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); };
const ramp = (c, x0, y0, x1, y1, ...stops) => { const q = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((v, i) => q.addColorStop(i / (stops.length - 1), v)); return q; };
const glow = (c, x, y, r, ...stops) => { const q = c.createRadialGradient(x, y, 0, x, y, r); stops.forEach((v, i) => q.addColorStop(i / (stops.length - 1), v)); return q; };
const setFont = (c, size, weight = 600) => { c.font = `${weight} ${size}px ${FONT}`; };
function print(c, text, x, y, { size = 12, weight = 600, color = INK, align = "left", max, min = 7.5 } = {}) {
  setFont(c, size, weight);
  if (max) while (size > min && c.measureText(text).width > max) setFont(c, (size -= 0.25), weight);
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillText(text, x, y);
  return c.measureText(text).width;
}
function wrap(c, text, maxW, size, weight) {
  setFont(c, size, weight);
  const rows = [];
  let row = "";
  for (const word of text.replace(/(\d) (°C|%|Fe|S|N₂|O₂|Ar|chất|nguyên)/g, "$1\u00a0$2").replace(/ → /g, "\u00a0→ ").split(" ")) {
    if (row && c.measureText(`${row} ${word}`).width > maxW) { rows.push(row); row = word; } else row = row ? `${row} ${word}` : word;
  }
  return row ? [...rows, row] : rows;
}
/** Wrapped text that shrinks until it fits in `lines`; returns the y below it. */
function block(c, text, x, y, maxW, { size, min = 8, weight = 600, lines = 2, color = INK, lead = 1.25, align = "left" }) {
  let rows = wrap(c, text, maxW, size, weight);
  while (rows.length > lines && size > min) rows = wrap(c, text, maxW, (size -= 0.25), weight);
  rows.forEach((r, i) => print(c, r, x, y + (i + 0.5) * size * lead, { size, weight, color, align }));
  return y + rows.length * size * lead;
}
const layers = new Map();
/** Static drawing kept in an offscreen canvas until its key changes. */
function layer(name, key, w, h, paint) {
  const dpr = window.devicePixelRatio || 1;
  const id = `${key}|${w}x${h}@${dpr}`;
  let q = layers.get(name);
  if (q?.id !== id) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * dpr); canvas.height = Math.ceil(h * dpr);
    const c = canvas.getContext("2d");
    c.scale(dpr, dpr);
    paint(c);
    layers.set(name, (q = { id, canvas }));
  }
  return q.canvas;
}

// ---------- drawing: atoms ----------
const sprites = new Map();
const LABEL = { Na: "Na", Cl: "Cl" };
function atom(ctx, el, x, y, r, { charge = "", letters = true } = {}) {
  const dpr = window.devicePixelRatio || 1;
  const q = Math.max(1, Math.round(r * 2 * dpr) / (2 * dpr));
  const show = letters && q >= (el.length > 1 ? 5.6 : 5);
  const key = `${el}${show ? charge : ""}|${q}|${show}`;
  let img = sprites.get(key);
  if (!img) {
    if (sprites.size > 900) sprites.clear();
    img = document.createElement("canvas");
    const px = Math.ceil((q + 1) * 2 * dpr);
    img.width = img.height = px;
    const c = img.getContext("2d");
    c.scale(dpr, dpr);
    const m = px / dpr / 2;
    const { color } = ATOMS[el];
    c.fillStyle = color; oval(c, m, m, q, q); c.fill();
    const light = c.createRadialGradient(m - q * 0.35, m - q * 0.4, q * 0.05, m, m, q);
    light.addColorStop(0, "rgba(255,255,255,.75)"); light.addColorStop(0.45, "rgba(255,255,255,.08)"); light.addColorStop(1, "rgba(20,24,60,.34)");
    c.fillStyle = light; oval(c, m, m, q, q); c.fill();
    c.strokeStyle = "rgba(24,30,66,.6)"; c.lineWidth = Math.min(1, q * 0.13); oval(c, m, m, q - c.lineWidth / 2, q - c.lineWidth / 2); c.stroke();
    if (show) print(c, (LABEL[el] ?? el) + charge, m, m + q * 0.06, { size: q * (charge.length > 1 ? 0.72 : charge || el.length > 1 ? (q < 7 ? 1.02 : 0.88) : q < 7 ? 1.4 : 1.12), weight: 800, align: "center", color: el === "C" || el === "O" || el === "N" ? "#fff" : INK });
    sprites.set(key, img);
  }
  const d = img.width / dpr;
  ctx.drawImage(img, x - d / 2, y - d / 2, d, d);
}
function particle(ctx, p, x, y, unit, letters = true) {
  const c = Math.cos(p.rot ?? 0), k = Math.sin(p.rot ?? 0);
  for (const [el, dx, dy] of p.atoms) atom(ctx, el, x + (dx * c - dy * k) * unit, y + (dx * k + dy * c) * unit, ATOMS[el].r * unit, { charge: p.charge, letters });
}
/** A small patch that stands for a substance in a list. */
function emblem(ctx, sub, x, y, unit) {
  const q = SUBSTANCES[sub];
  if (sub === "khoang") { atom(ctx, "Ca", x - 2 * unit, y, ATOMS.Ca.r * unit); return particle(ctx, { atoms: HCO3 }, x + 1 * unit, y, unit * 0.8); }
  if (q.ions || sub === "FeS") { const [a, b] = q.ions ? q.ions.map(i => i[0]) : ["Fe", "S"]; const d = ATOMS[a].r + ATOMS[b].r; for (let i = 0; i < 6; i++) atom(ctx, (i + Math.floor(i / 3)) % 2 ? b : a, x + ((i % 3) - 1) * d * unit * 0.8, y + (Math.floor(i / 3) - 0.5) * d * unit * 0.8, ATOMS[(i + Math.floor(i / 3)) % 2 ? b : a].r * unit * 0.8); return; }
  if (sub === "SiO2") { for (const [el, dx, dy] of [["Si", -1.6, 0], ["O", 0, 0], ["Si", 1.6, 0], ["O", -1.6, -1.6], ["O", 1.6, -1.6], ["O", 1.6, 1.6], ["O", -1.6, 1.6]]) atom(ctx, el, x + dx * unit * 0.8, y + dy * unit * 0.8, ATOMS[el].r * unit * 0.8); return; }
  if (q.shape.length === 1) { const el = q.shape[0][0], d = ATOMS[el].r * 2 * unit * 0.8; for (const [i, j] of sub === "Ar" ? [[0, 0]] : [[-0.5, -0.43], [0.5, -0.43], [0, 0.43]]) atom(ctx, el, x + i * d, y + j * d, ATOMS[el].r * unit * (sub === "Ar" ? 1 : 0.8)); return; }
  const wide = Math.max(...q.shape.map(([el, dx]) => Math.abs(dx) + ATOMS[el].r));
  particle(ctx, { atoms: q.shape }, x, y, unit * Math.min(1, 2.7 / wide));
}

// ---------- drawing: the things (each in a box from −50 to 50, standing on y = 46) ----------
const shine = (c, x, y, w, h, a = 0.55) => { c.fillStyle = `rgba(255,255,255,${a})`; rr(c, x, y, w, h, w / 2); c.fill(); };
function dish(c, hue = "#e9eef6") {
  blob(c, "rgba(28,36,71,.16)", 0, 44, 44, 6);
  c.fillStyle = ramp(c, -44, 0, 44, 0, "#c3cddd", hue, "#ffffff", hue, "#aab6ca");
  c.beginPath(); c.moveTo(-46, 22); c.bezierCurveTo(-40, 48, 40, 48, 46, 22); c.closePath(); c.fill();
  blob(c, "#b4bfd1", 0, 22, 46, 9.5); blob(c, "#dfe6f0", 0, 22.6, 42, 7.6);
}
/** A heap of powder on a dish, speckled with the given colours. */
function heap(c, colors, seed, { top = -20, grain = 1.7, n = 420, dark } = {}) {
  dish(c);
  c.save();
  c.beginPath(); c.moveTo(-39, 24); c.bezierCurveTo(-26, 18, -16, top, 0, top); c.bezierCurveTo(16, top, 26, 18, 39, 24); c.bezierCurveTo(24, 31, -24, 31, -39, 24); c.closePath();
  c.fillStyle = colors[0]; c.fill(); c.clip();
  for (let i = 0; i < n; i++) blob(c, colors[Math.floor(rnd(i, seed) * colors.length)], rnd(i, seed + 1) * 84 - 42, top + rnd(i, seed + 2) * (34 - top), grain * (0.6 + 0.8 * rnd(i, 9)), grain * (0.5 + 0.7 * rnd(i, 8)));
  c.fillStyle = ramp(c, -36, 0, 40, 10, "rgba(255,255,255,.34)", "rgba(255,255,255,0)", dark ?? "rgba(30,30,70,.3)"); c.fillRect(-50, -50, 100, 100);
  c.restore();
}
/** A drinking glass; `fill` paints the inside between the liquid's surface and the bottom. */
function tumbler(c, level, fill, surface) {
  blob(c, "rgba(28,36,71,.16)", 0, 44, 30, 5);
  const side = y => 30 - ((y + 40) / 84) * 7;
  const shape = y0 => { c.beginPath(); c.moveTo(-side(y0), y0); c.lineTo(-side(40), 40); c.quadraticCurveTo(0, 48, side(40), 40); c.lineTo(side(y0), y0); c.closePath(); };
  c.fillStyle = "rgba(226,242,250,.5)"; shape(-40); c.fill();
  c.save(); shape(level); c.clip(); fill(side); c.restore();
  blob(c, surface, 0, level, side(level) - 0.5, 4.6);
  c.strokeStyle = "rgba(92,124,164,.75)"; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-side(-40), -40); c.lineTo(-side(40), 40); c.quadraticCurveTo(0, 49, side(40), 40); c.lineTo(side(-40), -40); c.stroke();
  c.lineWidth = 1.6; oval(c, 0, -40, side(-40), 5); c.stroke();
  shine(c, -22, -30, 4, 56);
}
const tint = (c, a, b) => () => { c.fillStyle = ramp(c, -30, 0, 30, 0, a, b, a); c.fillRect(-50, -50, 100, 100); };
const wet = ["#8fd0ee", "#bfe6f7"];

const ART = {
  khongkhi(c) {
    blob(c, "rgba(28,36,71,.16)", 0, 45, 32, 5);
    c.fillStyle = "rgba(214,238,250,.62)"; rr(c, -31, -26, 62, 72, 15); c.fill();
    c.strokeStyle = "rgba(92,124,164,.8)"; c.lineWidth = 2.2; c.stroke();
    c.fillStyle = "rgba(214,238,250,.8)"; rr(c, -21, -36, 42, 12, 4); c.fill(); c.stroke();
    c.fillStyle = ramp(c, 0, -50, 0, -34, "#d9a566", "#a9713a"); rr(c, -17, -49, 34, 16, 4); c.fill();
    c.strokeStyle = "rgba(120,170,205,.75)"; c.lineWidth = 2.4; c.lineCap = "round";
    for (const [x, y, k] of [[-18, 2, 1], [-10, 16, 0.8], [-20, 30, 0.95]]) { c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + 12 * k, y - 8, x + 18 * k, y + 8, x + 34 * k, y); c.stroke(); }
    shine(c, -25, -16, 5, 48);
  },
  vang(c) {
    blob(c, "rgba(28,36,71,.18)", 0, 44, 44, 6);
    c.fillStyle = ramp(c, 0, 12, 0, 46, "#8c4a9e", "#5e2d73"); rr(c, -42, 16, 84, 30, 13); c.fill();
    c.fillStyle = "#a765b8"; oval(c, 0, 20, 39, 8); c.fill();
    c.strokeStyle = "#a5700a"; c.lineWidth = 14; oval(c, 0, -10, 28, 29); c.stroke();
    c.strokeStyle = ramp(c, -30, -40, 30, 22, "#fff3b0", "#ffc928", "#dc9410", "#ffd84f", "#c98209"); c.lineWidth = 11.5; c.stroke();
    c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 2.4; c.lineCap = "round"; c.beginPath(); c.ellipse(0, -10, 30, 31, 0, -2.7, -1.75); c.stroke();
    c.fillStyle = "#fff"; path(c, [[27, -46], [30, -38], [38, -35], [30, -32], [27, -24], [24, -32], [16, -35], [24, -38]]); c.fill();
  },
  dongthau(c) {
    blob(c, "rgba(28,36,71,.16)", 0, 43, 40, 5);
    c.save(); c.rotate(-0.72); c.translate(-4, 2);
    const metal = ramp(c, 0, -20, 0, 20, "#f7dc8a", "#d8a53a", "#a87419");
    c.fillStyle = "#8a5d12"; oval(c, -29, 1.5, 22, 22); c.fill(); rr(c, -12, -4.5, 64, 13, 4); c.fill();
    c.fillStyle = metal; oval(c, -29, 0, 21, 21); c.fill();
    rr(c, -12, -6, 63, 12, 4); c.fill();
    path(c, [[20, 5], [20, 19], [27, 19], [27, 12], [32, 12], [32, 21], [39, 21], [39, 10], [43, 10], [43, 17], [50, 17], [50, 5]]); c.fill();
    blob(c, "#7d5410", -34, 0, 7.5, 7.5); blob(c, "#f3e6c6", -34, 1, 6, 6);
    c.fillStyle = "rgba(255,255,255,.5)"; rr(c, -8, -4, 54, 2.6, 1.3); c.fill();
    c.restore();
  },
  nuoc(c) {
    blob(c, "rgba(28,36,71,.16)", 0, 44, 38, 5);
    const flask = () => path(c, [[-10, -40], [-10, -14], [-38, 36], [-33, 44], [33, 44], [38, 36], [10, -14], [10, -40]]);
    c.fillStyle = "rgba(226,242,250,.6)"; flask(); c.fill();
    c.save(); flask(); c.clip(); c.fillStyle = ramp(c, 0, 6, 0, 44, "#a9ddf5", "#6fbfe8"); c.fillRect(-50, 6, 100, 50); blob(c, "#d2effb", 0, 6, 24, 4); c.restore();
    c.strokeStyle = "rgba(82,116,160,.85)"; c.lineWidth = 2.4; c.lineJoin = "round"; flask(); c.stroke();
    c.fillStyle = "#e9f4fa"; rr(c, -14, -46, 28, 8, 3); c.fill(); c.stroke();
    c.fillStyle = "#fff"; rr(c, -15, 15, 30, 20, 4); c.fill();
    c.fillStyle = "#3f77f0"; c.beginPath(); c.moveTo(0, 17); c.bezierCurveTo(8, 26, 6, 33, 0, 33); c.bezierCurveTo(-6, 33, -8, 26, 0, 17); c.fill();
    shine(c, -5, -34, 3, 20);
  },
  nuockhoang(c) {
    blob(c, "rgba(28,36,71,.16)", 0, 45, 24, 4.5);
    const body = () => { c.beginPath(); c.moveTo(-7, -38); c.lineTo(7, -38); c.bezierCurveTo(8, -26, 21, -24, 21, -10); c.lineTo(21, 40); c.quadraticCurveTo(21, 46, 14, 46); c.lineTo(-14, 46); c.quadraticCurveTo(-21, 46, -21, 40); c.lineTo(-21, -10); c.bezierCurveTo(-21, -24, -8, -26, -7, -38); c.closePath(); };
    c.fillStyle = ramp(c, -21, 0, 21, 0, "#9ed8f2", "#dff4fc", "#8accec"); body(); c.fill();
    c.strokeStyle = "rgba(82,130,175,.8)"; c.lineWidth = 2; c.stroke();
    c.fillStyle = "#2a74c9"; rr(c, -9, -50, 18, 13, 3); c.fill();
    c.save(); body(); c.clip(); c.fillStyle = "#2f8f6b"; c.fillRect(-22, -2, 44, 28); c.fillStyle = "#fff"; path(c, [[-20, 24], [-7, 5], [0, 14], [8, 2], [21, 24]]); c.fill(); c.fillStyle = "#bfe3d2"; path(c, [[-20, 24], [-7, 12], [0, 18], [8, 10], [21, 24]]); c.fill(); c.fillStyle = "#ffd35c"; oval(c, -13, 4, 3.4, 3.4); c.fill(); c.restore();
    shine(c, -16, -10, 3.4, 48, 0.6);
  },
  nuocbien(c) {
    tumbler(c, -24, tint(c, "#57b9cf", "#a4e1e8"), "#c8f0f2");
    c.fillStyle = "#f3a08b"; c.beginPath(); c.moveTo(34, 45); for (let i = 0; i <= 6; i++) { const a = Math.PI + (i * Math.PI) / 6; c.lineTo(34 + 15 * Math.cos(a), 43 + 17 * Math.sin(a)); } c.closePath(); c.fill();
    c.strokeStyle = "#c76a55"; c.lineWidth = 1.3; for (let i = 1; i < 6; i++) { const a = Math.PI + (i * Math.PI) / 6; c.beginPath(); c.moveTo(34, 45); c.lineTo(34 + 14 * Math.cos(a), 43 + 16 * Math.sin(a)); c.stroke(); }
    c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = 2; c.beginPath(); c.moveTo(-12, 0); c.bezierCurveTo(-4, -8, 2, 8, 12, 0); c.stroke();
  },
  nuoccat(c) {
    tumbler(c, -24, () => {
      c.fillStyle = ramp(c, 0, -24, 0, 30, "#b8dfe8", "#d5cda6"); c.fillRect(-50, -50, 100, 100);
      c.fillStyle = "#cfa257"; c.beginPath(); c.moveTo(-40, 24); c.quadraticCurveTo(-6, 10, 40, 22); c.lineTo(40, 60); c.lineTo(-40, 60); c.fill();
      for (let i = 0; i < 150; i++) { const x = rnd(i, 1) * 60 - 30, y = i < 105 ? 21 + rnd(i, 2) * 26 : -18 + rnd(i, 2) * 40; blob(c, ["#e6c27d", "#a87b35", "#d9ae62"][i % 3], x, y, 1.6, 1.4); }
    }, "#d5ecee");
  },
  sua(c) {
    tumbler(c, -26, tint(c, "#e9e6df", "#fffefa"), "#ffffff");
    c.strokeStyle = "#ec6a7c"; c.lineWidth = 6; c.lineCap = "round"; c.beginPath(); c.moveTo(4, -28); c.lineTo(17, -50); c.stroke();
    c.strokeStyle = "#fff"; c.lineWidth = 2; c.beginPath(); c.moveTo(7, -34); c.lineTo(11, -34); c.moveTo(11, -41); c.lineTo(15, -41); c.stroke();
  },
  nuocduong(c) {
    tumbler(c, -20, tint(c, ...wet), "#d9f2fb");
    c.strokeStyle = "#9aa5b8"; c.lineWidth = 4; c.lineCap = "round"; c.beginPath(); c.moveTo(20, -50); c.lineTo(-2, 22); c.stroke(); blob(c, "#c3ccda", -4, 28, 6, 10, 0.3);
    for (const [x, y, k] of [[31, 40, 1], [41, 41, 0.9], [36, 31, 0.95]]) { c.fillStyle = "#fff"; c.strokeStyle = "#b9c3d6"; c.lineWidth = 1.2; rr(c, x - 5.5 * k, y - 5.5 * k, 11 * k, 11 * k, 2); c.fill(); c.stroke(); }
  },
  catsat: c => heap(c, ["#dcb36c", "#c4934a", "#47506a", "#dcb36c", "#ecd096", "#363d55"], 3),
  dong(c) {
    blob(c, "rgba(28,36,71,.18)", 0, 43, 42, 6);
    for (let i = 0; i < 8; i++) {
      const y = 32 - i * 7;
      c.strokeStyle = "#8f3f14"; c.lineWidth = 7.4; oval(c, 0, y + 1, 35, 11); c.stroke();
      c.strokeStyle = ramp(c, -35, 0, 35, 0, "#b9541f", "#ffb27a", "#e2773a", "#a34717"); c.lineWidth = 5.6; oval(c, 0, y, 35, 11); c.stroke();
    }
    c.strokeStyle = "#e2773a"; c.lineWidth = 5; c.lineCap = "round"; c.beginPath(); c.moveTo(33, -20); c.bezierCurveTo(44, -28, 40, -44, 28, -46); c.stroke();
  },
  oxygen(c) {
    blob(c, "rgba(28,36,71,.18)", 0, 45, 24, 4.5);
    c.fillStyle = ramp(c, -20, 0, 20, 0, "#1f63b8", "#5fa8f2", "#2f7fdc", "#174f98"); c.beginPath(); c.moveTo(-20, 44); c.lineTo(-20, -10); c.bezierCurveTo(-20, -30, -8, -32, -7, -36); c.lineTo(7, -36); c.bezierCurveTo(8, -32, 20, -30, 20, -10); c.lineTo(20, 44); c.quadraticCurveTo(0, 49, -20, 44); c.fill();
    c.save(); c.clip(); c.fillStyle = "rgba(255,255,255,.92)"; c.fillRect(-20, -40, 40, 24); c.restore();
    c.fillStyle = "#8c94a8"; rr(c, -5, -46, 10, 11, 2); c.fill(); c.fillStyle = "#d94a4a"; rr(c, -13, -50, 26, 6, 3); c.fill();
    c.fillStyle = "#fff"; oval(c, 0, 12, 14, 14); c.fill(); print(c, "O₂", 0, 13, { size: 15, weight: 800, align: "center", color: "#174f98" });
    shine(c, -15, -4, 4, 40, 0.45);
  },
  nuocda(c) {
    blob(c, "rgba(60,120,170,.25)", 0, 42, 42, 7);
    const top = [[0, -36], [36, -20], [0, -3], [-36, -20]];
    c.lineJoin = "round"; c.lineWidth = 3; c.strokeStyle = "rgba(120,180,220,.9)";
    c.fillStyle = ramp(c, -36, -20, 0, 42, "#c9ecfb", "#86c8ec"); path(c, [[-36, -20], [0, -3], [0, 42], [-33, 24]]); c.fill(); c.stroke();
    c.fillStyle = ramp(c, 36, -20, 0, 42, "#a5daf4", "#5fb0e0"); path(c, [[36, -20], [0, -3], [0, 42], [33, 24]]); c.fill(); c.stroke();
    c.fillStyle = "#eefaff"; path(c, top); c.fill(); c.stroke();
    c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = 2.6; c.lineCap = "round"; for (const [a, b, d, e] of [[-26, -6, -24, 12], [-18, 2, -17, 14], [14, 12, 24, 6]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); }
  },
  dakho(c) {
    blob(c, "rgba(28,36,71,.16)", 0, 43, 44, 6);
    c.fillStyle = "#cfd8e6"; path(c, [[-34, -8], [-24, -24], [34, -24], [30, -8]]); c.fill();
    c.fillStyle = ramp(c, 0, -8, 0, 40, "#fdfeff", "#dfe7f1"); path(c, [[-34, -8], [30, -8], [30, 38], [-34, 38]]); c.fill();
    c.fillStyle = "#b9c5d8"; path(c, [[30, -8], [34, -24], [38, 24], [30, 38]]); c.fill();
    for (const [x, y, a, o] of [[-36, 36, 17, 0.9], [-14, 41, 20, 0.85], [14, 39, 18, 0.9], [36, 37, 15, 0.85], [-24, -26, 13, 0.6], [0, -33, 16, 0.55], [22, -28, 13, 0.6], [10, -44, 9, 0.4]]) blob(c, glow(c, x, y, a, `rgba(255,255,255,${o})`, `rgba(236,244,252,${o * 0.8})`, "rgba(225,236,248,0)"), x, y, a, a * 0.72);
  },
  muoi(c) {
    blob(c, "rgba(28,36,71,.16)", 0, 45, 27, 4.5);
    c.fillStyle = "rgba(233,243,250,.9)"; rr(c, -24, -22, 48, 67, 9); c.fill();
    c.save(); rr(c, -24, -22, 48, 67, 9); c.clip(); c.fillStyle = "#fff"; c.fillRect(-24, -4, 48, 60);
    for (let i = 0; i < 90; i++) { const x = rnd(i, 1) * 48 - 24, y = -4 + rnd(i, 2) * 50, z = 1.6 + rnd(i, 3) * 1.8; c.fillStyle = ["#e3eaf5", "#d3dcec", "#f6f9fd"][i % 3]; c.fillRect(x, y, z * 1.5, z * 1.5); }
    c.restore(); c.strokeStyle = "rgba(92,124,164,.8)"; c.lineWidth = 2.2; rr(c, -24, -22, 48, 67, 9); c.stroke();
    c.fillStyle = ramp(c, -22, 0, 22, 0, "#a3aec2", "#eef2f8", "#8e9ab0"); c.beginPath(); c.moveTo(-22, -22); c.bezierCurveTo(-20, -48, 20, -48, 22, -22); c.closePath(); c.fill();
    for (const [x, y] of [[-8, -33], [0, -35], [8, -33], [-4, -28], [4, -28]]) blob(c, "#59657e", x, y, 1.9);
    c.fillStyle = "#43c088"; rr(c, -15, 8, 30, 20, 4); c.fill(); print(c, "NaCl", 0, 18.6, { size: 11, weight: 800, align: "center", color: "#fff" });
  },
  duong(c) {
    dish(c, "#ffd9df");
    for (const [x, y, k] of [[-19, 14, 1], [4, 16, 1.05], [23, 13, 0.95], [-8, -4, 1], [13, -3, 0.95], [2, -21, 0.95]]) {
      const z = 10.5 * k; c.fillStyle = "#fff"; rr(c, x - z, y - z, z * 2, z * 2, 3); c.fill(); c.strokeStyle = "#c6b9c4"; c.lineWidth = 1.3; c.stroke();
      c.fillStyle = "#efe4ec"; c.fillRect(x + z * 0.45, y - z + 2, z * 0.45, z * 2 - 4);
      for (let i = 0; i < 8; i++) blob(c, "#e3d5df", x - z * 0.7 + rnd(i, x) * z, y - z * 0.6 + rnd(i, y) * z * 1.3, 1);
    }
  },
  sat: c => heap(c, ["#5a6279", "#444b61", "#767f98", "#343a4f", "#98a1b8"], 5),
  luuhuynh: c => heap(c, ["#f3dc33", "#e2c41c", "#fbec6a", "#d9b812"], 7, { dark: "rgba(140,100,0,.32)" }),
  tron: c => heap(c, ["#f3dc33", "#444b61", "#e2c41c", "#5a6279", "#fbec6a", "#343a4f"], 9, { grain: 2.3 }),
  nung(c) {
    dish(c, "#d9dde6");
    c.fillStyle = "#23252f"; path(c, [[-32, 24], [-29, 4], [-16, -12], [-3, -17], [11, -9], [26, 0], [33, 24], [14, 29], [-14, 29]]); c.fill();
    c.fillStyle = "#3b3e4d"; path(c, [[-29, 4], [-16, -12], [-6, 2], [-14, 18]]); c.fill();
    c.fillStyle = "#4c5062"; path(c, [[-3, -17], [11, -9], [7, 6], [-6, 2]]); c.fill();
    c.fillStyle = "#313442"; path(c, [[11, -9], [26, 0], [20, 17], [7, 6]]); c.fill();
    c.fillStyle = "#9a8b5a"; for (const [x, y] of [[-18, -2], [2, -8], [16, 3], [-4, 13], [22, 12]]) { oval(c, x, y, 1.7, 1.2); c.fill(); }
  },
};
/** A gas bottle of the workshop: neutral body, a plate that shows the particle. */
function bottle(c, sub, x, y, size, count) {
  c.save(); c.translate(x, y); c.scale(size / 100, size / 100);
  blob(c, "rgba(0,0,0,.25)", 0, 46, 32, 5);
  const [a, b, d] = { N2: ["#3b63c4", "#7fa2f2", "#27468f"], O2: ["#c23a42", "#f58b8b", "#8f242d"], CO2: ["#4a5166", "#9099b0", "#2f3547"] }[sub];
  c.fillStyle = ramp(c, -28, 0, 28, 0, a, b, a, d); c.beginPath(); c.moveTo(-28, 44); c.lineTo(-28, -8); c.bezierCurveTo(-28, -30, -9, -30, -8, -35); c.lineTo(8, -35); c.bezierCurveTo(9, -30, 28, -30, 28, -8); c.lineTo(28, 44); c.quadraticCurveTo(0, 50, -28, 44); c.fill();
  c.fillStyle = "#a6afc2"; rr(c, -6, -45, 12, 11, 2); c.fill(); c.fillStyle = "#ffc64d"; rr(c, -16, -50, 32, 7, 3.5); c.fill();
  c.fillStyle = "#fff"; rr(c, -25, -8, 50, 38, 7); c.fill();
  print(c, SUBSTANCES[sub].formula, 0, 22, { size: 14, weight: 800, align: "center" });
  emblem(c, sub, 0, 3, 6.6);
  c.restore();
  for (let i = 0; i < MAX_PUFFS; i++) blob(c, i < count ? AMBER : "rgba(255,255,255,.22)", x + (i - (MAX_PUFFS - 1) / 2) * size * 0.17, y + size * 0.57, size * 0.055);
}
/** The learner's jar, with little dots for the gases inside. */
function gasJar(c, x, y, size, parts) {
  c.save(); c.translate(x, y); c.scale(size / 100, size / 100);
  blob(c, "rgba(28,36,71,.18)", 0, 45, 34, 5);
  c.fillStyle = "rgba(226,243,252,.72)"; oval(c, 0, 8, 37, 37); c.fill();
  c.save(); c.clip();
  parts.forEach((p, i) => { const el = p.sub === "CO2" ? "C" : p.sub[0]; blob(c, ATOMS[el].color, ((p.x / JAR_BOX.W) * 2 - 1) * 33, 8 + (p.y / JAR_BOX.H) * 66, 3.6); });
  c.restore();
  c.strokeStyle = "rgba(82,116,160,.85)"; c.lineWidth = 2.6; oval(c, 0, 8, 37, 37); c.stroke();
  c.fillStyle = "#dfe9f4"; rr(c, -9, -39, 18, 14, 3); c.fill(); c.stroke();
  c.fillStyle = "#ffc64d"; rr(c, -17, -48, 34, 9, 4); c.fill();
  c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = 4; c.lineCap = "round"; c.beginPath(); c.arc(0, 8, 28, 3.5, 4.4); c.stroke();
  c.restore();
}
const SIZES = [64, 140, 420];
function thing(ctx, id, x, y, size, rot = 0) {
  const at = SIZES.find(z => z >= size) ?? SIZES.at(-1);
  const img = layer(`${id}@${at}`, "art", at * 1.12, at * 1.12, c => { c.translate(at * 0.56, at * 0.56); c.scale(at / 100, at / 100); ART[id](c); });
  const d = size * 1.12;
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, -d / 2, -d / 2, d, d);
  ctx.restore();
}

// ---------- drawing: the place ----------
function plane(c, x, y, k, tilt = 0) {
  c.save(); c.translate(x, y); c.rotate(tilt); c.scale(k, k);
  c.fillStyle = "#c9502f"; path(c, [[-58, -4], [-74, -34], [-58, -34], [-38, -6]]); c.fill();
  c.fillStyle = ramp(c, 0, -14, 0, 14, "#ffffff", "#f3f6fb", "#b9c5d8"); c.beginPath(); c.moveTo(-66, -4); c.quadraticCurveTo(-20, -15, 40, -13); c.quadraticCurveTo(70, -11, 74, 0); c.quadraticCurveTo(66, 11, 34, 12); c.lineTo(-24, 11); c.quadraticCurveTo(-52, 8, -66, -4); c.fill();
  c.fillStyle = "#148f8c"; c.beginPath(); c.moveTo(-60, 1); c.quadraticCurveTo(0, 3, 73, 2); c.lineTo(70, 6); c.quadraticCurveTo(0, 8, -46, 6.5); c.fill();
  c.fillStyle = "#48608f"; for (let i = 0; i < 9; i++) { rr(c, -28 + i * 8.6, -7, 4.6, 5.4, 2); c.fill(); } path(c, [[56, -9], [66, -6], [68, -2], [56, -3]]); c.fill();
  c.fillStyle = ramp(c, -20, 6, -10, 34, "#dfe6f0", "#93a3bd"); path(c, [[-12, 5], [16, 5], [-26, 36], [-38, 36]]); c.fill();
  c.fillStyle = "#e4624e"; rr(c, -8, 13, 19, 8, 4); c.fill();
  c.restore();
}
function backdrop(c, g, sky) {
  const { w, h } = g, q = SKY[sky];
  const top = g.tabs.h, base = g.bin.y;
  const land = mix(top, base, 0.72);
  c.fillStyle = ramp(c, 0, top, 0, land, q.top, q.low); c.fillRect(0, top, w, base - top);
  const sx = w * q.at[0], sy = top + (base - top) * q.at[1], sr = g.small ? 15 : 34;
  c.fillStyle = glow(c, sx, sy, sr * 4, q.sun, `${q.sun}55`, `${q.sun}00`); c.fillRect(0, top, w, base - top); blob(c, q.sun, sx, sy, sr);
  if (sky === "dem") for (let i = 0; i < 70; i++) blob(c, `rgba(255,255,255,${0.3 + 0.6 * rnd(i, 3)})`, rnd(i, 1) * w, top + rnd(i, 2) * (land - top) * 0.8, 0.5 + rnd(i, 4));
  const hill = (color, y, a, seed) => { c.fillStyle = color; c.beginPath(); c.moveTo(0, land); for (let x = 0; x <= w; x += 8) c.lineTo(x, y - a * (0.5 + 0.5 * Math.sin(x / (w * 0.09) + seed)) - a * 0.5 * Math.sin(x / (w * 0.041) + seed * 2)); c.lineTo(w, land + 4); c.lineTo(0, land + 4); c.fill(); };
  hill(q.hill, land - h * 0.025, h * 0.055, 1); hill(q.hill2, land - h * 0.004, h * 0.035, 3.4);
  // terminal and tower
  const u = g.small ? 0.42 : 1, tx = g.stand.x + g.stand.size * 0.1, night = sky === "dem";
  c.fillStyle = night ? "#38466f" : "#dfe6ee"; c.fillRect(tx - 9 * u, land - 118 * u, 18 * u, 118 * u);
  c.fillStyle = night ? "#54659a" : "#ffffff"; path(c, [[tx - 27 * u, land - 146 * u], [tx + 27 * u, land - 146 * u], [tx + 18 * u, land - 118 * u], [tx - 18 * u, land - 118 * u]]); c.fill();
  c.fillStyle = night ? "#ffdf8a" : "#5f8fb8"; path(c, [[tx - 24 * u, land - 141 * u], [tx + 24 * u, land - 141 * u], [tx + 19 * u, land - 126 * u], [tx - 19 * u, land - 126 * u]]); c.fill();
  c.strokeStyle = "#e4624e"; c.lineWidth = 2.4 * u; c.beginPath(); c.moveTo(tx, land - 146 * u); c.lineTo(tx, land - 168 * u); c.stroke();
  c.fillStyle = q.ground; c.fillRect(0, land, w, base - land);
  c.fillStyle = "rgba(255,255,255,.55)"; for (let x = 10; x < w; x += 56 * u + 18) c.fillRect(x, mix(land, base, 0.3), 30 * u + 4, g.small ? 1.5 : 3);
  // window frame
  c.fillStyle = q.wall; const bar = g.small ? 4 : 10;
  c.fillRect(0, top, w, bar * 0.8); c.fillRect(0, top, bar * 0.8, base - top); c.fillRect(w - bar * 0.8, top, bar * 0.8, base - top);
  const cols = g.small ? 3 : 4;
  for (let i = 1; i < cols; i++) { c.fillStyle = q.wall; c.fillRect((w * i) / cols - bar / 2, top, bar, base - top); c.fillStyle = "rgba(28,36,71,.12)"; c.fillRect((w * i) / cols + bar / 2 - 1.5, top, 1.5, base - top); }
  c.save(); c.globalAlpha = 0.13; c.fillStyle = "#fff"; for (const x of [0.16, 0.5, 0.86]) { path(c, [[w * x, top], [w * x + 50 * u + 20, top], [w * x - 40, base], [w * x - 90 * u - 60, base]]); c.fill(); } c.restore();
  // counter
  const edge = g.small ? 14 : 38;
  c.fillStyle = ramp(c, 0, g.desk - edge, 0, g.bin.y, "#fbf3e2", "#e8d6b6"); c.fillRect(0, g.desk - edge, w, g.bin.y - g.desk + edge);
  for (let i = 0; i < (g.small ? 90 : 260); i++) blob(c, ["#e4624e55", "#148f8c55", "#c9a36a88", "#1c244733"][i % 4], rnd(i, 6) * w, g.desk - edge + 2 + rnd(i, 7) * (edge + 2), 0.8 + rnd(i, 8) * (g.small ? 0.8 : 1.8), 0.7 + rnd(i, 8) * 0.8);
  c.fillStyle = "rgba(255,255,255,.75)"; c.fillRect(0, g.desk - edge, w, 1.5);
  // cabinet and belt bed
  c.fillStyle = ramp(c, 0, g.bin.y, 0, g.belt.y, "#2c3566", "#1d2449"); c.fillRect(0, g.bin.y, w, g.bin.h);
  c.fillStyle = "rgba(28,36,71,.35)"; c.fillRect(0, g.bin.y, w, 2);
  c.fillStyle = "#171c33"; c.fillRect(0, g.belt.y, w, h - g.belt.y);
}
function drawBelt(ctx, s, g) {
  const { y, h } = g.belt, rail = g.small ? 4 : 8, deck = g.icon + (g.small ? 2 : 8);
  ctx.fillStyle = ramp(ctx, 0, y, 0, y + deck, "#2b3049", "#3b4160", "#2a2f47"); ctx.fillRect(0, y, g.w, deck);
  ctx.save(); ctx.beginPath(); ctx.rect(0, y + 1, g.w, deck - 2); ctx.clip();
  ctx.strokeStyle = "rgba(255,255,255,.07)"; ctx.lineWidth = g.small ? 5 : 10;
  const gap = g.small ? 34 : 64, off = (((s._roll ?? 0) % gap) + gap) % gap;
  for (let x = off - gap * 2; x < g.w + gap; x += gap) { ctx.beginPath(); ctx.moveTo(x + deck * 0.35, y); ctx.lineTo(x, y + deck / 2); ctx.lineTo(x + deck * 0.35, y + deck); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = ramp(ctx, 0, y + deck, 0, y + deck + rail, "#ffd873", "#d99a1c"); ctx.fillRect(0, y + deck, g.w, rail);
  ctx.fillStyle = "#171c33"; for (let x = 0; x < g.w; x += g.small ? 18 : 34) { path(ctx, [[x, y + deck + rail], [x + rail, y + deck], [x + rail * 2.2, y + deck], [x + rail * 1.2, y + deck + rail]]); ctx.fill(); }
  // names, like luggage labels
  const ty = y + deck + rail, th = h - deck - rail;
  for (const slot of g.slots) {
    if (s.stage === 5) { const q = GASES.find(k => k.key === slot.id); print(ctx, `Khí ${SUBSTANCES[q.sub].name}`, slot.x, ty + th / 2, { size: g.small ? 9.5 : 13.5, color: "#fff", align: "center", weight: 600, max: slot.w - 6 }); continue; }
    const missing = slot.id === "nung" && !s.burnt;
    const away = s.item === slot.id || placedIn(s, slot.id);
    ctx.globalAlpha = away || missing ? 0.45 : 1;
    if (away || missing) { ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.4; rr(ctx, slot.x - g.icon * 0.4, y + g.icon * 0.12, g.icon * 0.8, g.icon * 0.8, 6); ctx.stroke(); ctx.setLineDash([]); if (missing) print(ctx, "?", slot.x, y + g.icon * 0.54, { size: g.icon * 0.4, color: "#fff", align: "center" }); }
    const text = missing ? "Chưa nung" : ITEMS[slot.id].name;
    const size = g.small ? 8.8 : 13;
    const rows = wrap(ctx, text, slot.w - 4, size, 600);
    if (g.small) rows.slice(0, 2).forEach((r, i) => print(ctx, r, slot.x, ty + th / 2 + (i - (rows.length - 1) / 2) * 8.6, { size, color: "#fff", align: "center", max: slot.w - 3 }));
    else print(ctx, text, slot.x, ty + th / 2, { size, color: "#fff", align: "center", max: slot.w - 8 });
    ctx.globalAlpha = 1;
  }
}

function drawTabs(ctx, s, g) {
  ctx.fillStyle = ramp(ctx, 0, 0, 0, g.tabs.h, "#10142b", "#1b2145"); ctx.fillRect(0, 0, g.w, g.tabs.h);
  ctx.fillStyle = AMBER; ctx.fillRect(0, g.tabs.h - (g.small ? 1.5 : 2.5), g.w, g.small ? 1.5 : 2.5);
  tabBoxes(g).forEach((b, k) => {
    const on = s.stage === k + 1, done = s.cleared.includes(k + 1);
    ctx.fillStyle = on ? AMBER : "rgba(255,255,255,.08)"; rr(ctx, b.x, b.y, b.w, b.h, g.small ? 5 : 8); ctx.fill();
    const color = on ? "#171c33" : done ? "#8ff0c4" : "#c9d2ee";
    const mark = done ? "✓ " : "";
    if (g.small) print(ctx, `${mark}Chuyến ${k + 1}`, b.x + b.w / 2, b.y + b.h / 2 + 0.5, { size: 10.5, weight: 700, color, align: "center", max: b.w - 4 });
    else { print(ctx, `${mark}CHUYẾN ${k + 1}`, b.x + b.w / 2, b.y + 12, { size: 11, weight: 800, color, align: "center" }); print(ctx, STAGES[k].title, b.x + b.w / 2, b.y + 26, { size: 12, weight: 600, color, align: "center", max: b.w - 8 }); }
  });
}
const tabBoxes = g => STAGES.map((_, k) => { const m = g.small ? 3 : 8, w = (g.w - m) / STAGES.length; return { x: m + k * w, y: g.small ? 3 : 5, w: w - m, h: g.tabs.h - (g.small ? 7 : 12) }; });

/** Inspector Mực, the customs dog. mood: work | good | bad */
function dog(ctx, x, y, k, mood, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  const nod = mood === "good" ? Math.abs(Math.sin(t * 7)) * -3 : 0;
  ctx.save(); ctx.rotate(mood === "bad" ? 0.14 : 0.02 * Math.sin(t * 1.5)); ctx.translate(0, nod);
  ctx.fillStyle = "#148f8c"; path(ctx, [[-34, 60], [-24, 34], [24, 34], [34, 60]]); ctx.fill();
  ctx.fillStyle = "#e4624e"; path(ctx, [[-14, 34], [14, 34], [0, 50]]); ctx.fill(); blob(ctx, AMBER, 0, 40, 4);
  const wag = Math.sin(t * 2) * 0.05;
  for (const m of [-1, 1]) { ctx.save(); ctx.translate(m * 25, -12); ctx.rotate(m * (-0.3 + wag)); ctx.fillStyle = "#23243a"; oval(ctx, m * 6, 19, 10, 23); ctx.fill(); ctx.restore(); }
  ctx.fillStyle = ramp(ctx, 0, -30, 0, 38, "#45475f", "#2c2d44"); oval(ctx, 0, 4, 31, 32); ctx.fill();
  ctx.fillStyle = "#c98d53"; oval(ctx, -11, -8, 6, 4.4); ctx.fill(); oval(ctx, 11, -8, 6, 4.4); ctx.fill();
  ctx.fillStyle = "#e3b27c"; oval(ctx, 0, 19, 18, 14); ctx.fill();
  const blink = (t % 4.3) < 0.13;
  for (const m of [-1, 1]) { if (blink) { ctx.strokeStyle = "#0f1020"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(m * 11 - 4, 2); ctx.lineTo(m * 11 + 4, 2); ctx.stroke(); } else { blob(ctx, "#fff", m * 11, 2, 5.6, 6.2); blob(ctx, "#15162b", m * 11 + 1, 2.6, 3.6, 4); blob(ctx, "#fff", m * 11 + 2.2, 1, 1.3); } }
  blob(ctx, "#15162b", 0, 12, 5.4, 4);
  ctx.strokeStyle = "#5a3a22"; ctx.lineWidth = 1.8; ctx.lineCap = "round";
  if (mood === "good") { ctx.fillStyle = "#7a2f33"; ctx.beginPath(); ctx.moveTo(-9, 19); ctx.quadraticCurveTo(0, 23, 9, 19); ctx.quadraticCurveTo(6, 32, 0, 32); ctx.quadraticCurveTo(-6, 32, -9, 19); ctx.fill(); blob(ctx, "#f08a94", 0, 28, 4, 3.4); }
  else { ctx.beginPath(); ctx.moveTo(-8, 21); ctx.quadraticCurveTo(-3, 25, 0, 20); ctx.quadraticCurveTo(3, 25, 8, 21); ctx.stroke(); }
  ctx.fillStyle = ramp(ctx, 0, -52, 0, -18, "#1d9b97", "#0c6a6b"); ctx.beginPath(); ctx.moveTo(-31, -17); ctx.bezierCurveTo(-42, -52, 42, -52, 31, -17); ctx.quadraticCurveTo(0, -27, -31, -17); ctx.fill();
  ctx.fillStyle = "#10243a"; ctx.beginPath(); ctx.moveTo(-33, -16); ctx.quadraticCurveTo(0, -29, 33, -16); ctx.quadraticCurveTo(0, -11, -33, -16); ctx.fill();
  blob(ctx, AMBER, 0, -33, 6.2); print(ctx, "★", 0, -32.6, { size: 8, align: "center", color: "#7a4a00" });
  ctx.restore(); ctx.restore();
}
function drawSay(ctx, s, g) {
  const q = speech(s), b = g.say, small = g.small;
  const mood = s._say?.tone && (s._clock ?? 0) - (s._moodAt ?? 0) < 6 ? s._say.tone : "work";
  const left = small ? 48 : 104;
  ctx.save(); ctx.shadowColor = "rgba(16,22,56,.28)"; ctx.shadowBlur = small ? 6 : 14; ctx.shadowOffsetY = small ? 2 : 4;
  ctx.fillStyle = "#fffdf8"; rr(ctx, b.x + left, b.y, b.w - left, b.h, small ? 9 : 16); ctx.fill(); ctx.restore();
  ctx.fillStyle = "#fffdf8"; path(ctx, [[b.x + left + 1, b.y + b.h * 0.42], [b.x + left - (small ? 7 : 14), b.y + b.h * 0.56], [b.x + left + 1, b.y + b.h * 0.66]]); ctx.fill();
  ctx.fillStyle = { good: "#148f5c", bad: "#e58e13", work: "#2c3566" }[s._say?.tone ?? "work"]; rr(ctx, b.x + left, b.y + (small ? 7 : 12), small ? 3 : 5, b.h - (small ? 14 : 24), 2); ctx.fill();
  dog(ctx, b.x + left * 0.44, b.y + b.h * 0.52, small ? 0.5 : 0.86, mood, s._clock ?? 0);
  const buttons = pills(s, g);
  const x = b.x + left + (small ? 8 : 18);
  const tall = small && buttons.length > 1;
  const room = tall ? b.w - left - 14 : (buttons.length ? buttons[0].x - (small ? 7 : 14) : b.x + b.w - (small ? 6 : 16)) - x;
  const headSize = small ? 11 : 18, subSize = small ? 10 : 15;
  if (tall) {
    const y = block(ctx, q.head, x, b.y + 4, room, { size: headSize, min: 8.6, weight: 700, lines: 2 });
    if (y < b.y + 20) block(ctx, q.sub, x, y, room, { size: 9.5, min: 8, weight: 500, lines: 1, color: "#3e4a72" });
  } else {
    const head = wrap(ctx, q.head, room, headSize, 700).length, sub = wrap(ctx, q.sub ?? "", room, subSize, 500).length;
    const crowd = small && head > 1 && sub > 2; // five lines in a phone's bubble: a little smaller and closer
    const lines = crowd ? b.h - 7 : Math.min(head, 2) * headSize * 1.22 + Math.min(sub, small ? 4 : 2) * subSize * 1.3;
    const y = block(ctx, q.head, x, b.y + Math.max(small ? 4 : 8, (b.h - lines) / 2), room, { size: headSize, min: small ? 9 : 14, weight: 700, lines: 2, lead: 1.22 });
    block(ctx, q.sub ?? "", x, y + 1, room, { size: crowd ? 8.8 : subSize, min: small ? 8.2 : 12, weight: 500, lines: small ? (head > 1 ? 3 : 4) : 2, color: "#3e4a72", lead: crowd ? 1.18 : 1.3 });
  }
  for (const p of buttons) button(ctx, p, small ? 11.5 : 15.5);
}
function button(ctx, p, size, dim) {
  ctx.save(); ctx.globalAlpha = dim ? 0.45 : 1;
  if (p.on) { ctx.fillStyle = p.color; rr(ctx, p.x, p.y, p.w, p.h, p.h / 2); ctx.fill(); } else { ctx.fillStyle = "#fff"; rr(ctx, p.x, p.y, p.w, p.h, p.h / 2); ctx.fill(); ctx.strokeStyle = p.color; ctx.lineWidth = 2; ctx.stroke(); }
  print(ctx, p.text, p.x + p.w / 2, p.y + p.h / 2 + 0.5, { size, weight: 700, align: "center", color: p.on ? "#fff" : p.color, max: p.w - 10 });
  ctx.restore();
}

// ---------- drawing: the magnifier ----------
const PHASE_BG = { gas: ["#f4fbff", "#cfe7f7"], liquid: ["#e3f5fd", "#b4def3"], solid: ["#fffaf0", "#eadfc9"] };
function drawLens(ctx, s, g) {
  const { x, y, r, arc } = g.lens;
  const small = g.small, rim = small ? 6 : 12, t = s._clock ?? 0;
  // foot on the counter, and the cone of light from the thing to the glass
  ctx.fillStyle = "rgba(28,36,71,.2)"; oval(ctx, x, g.desk + (small ? 1 : 3), r * 0.62, small ? 4 : 9); ctx.fill();
  ctx.fillStyle = ramp(ctx, x - r * 0.4, 0, x + r * 0.4, 0, "#8d6620", "#f3cf74", "#a87a26"); rr(ctx, x - r * 0.42, g.desk - (small ? 5 : 10), r * 0.84, small ? 6 : 12, 4); ctx.fill();
  const has = s.item !== "none"; // the view stays while the thing is being carried to a drawer
  if (has && !(s._drag?.kind === "thing" && s._drag.id === s.item && s._drag.moved)) { ctx.fillStyle = ramp(ctx, g.stand.x, 0, x, 0, "rgba(255,230,140,.75)", "rgba(255,236,170,.1)"); path(ctx, [[g.stand.x, g.stand.y - g.stand.size * 0.42], [x + r * 0.5, y - r * 0.9], [x + r * 0.5, y + r * 0.9], [g.stand.x, g.stand.y + g.stand.size * 0.42]]); ctx.fill(); }
  // glass
  const z = s._z ?? s.zoom / 100;
  ctx.save(); oval(ctx, x, y, r, r); ctx.clip();
  ctx.fillStyle = glow(ctx, x - r * 0.3, y - r * 0.4, r * 1.6, "#f3f9fd", "#a9cbe0"); ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  if (has) {
    const item = ITEMS[s.item];
    const phase = item?.phase ?? "gas";
    if (z < 0.6 && item) { ctx.globalAlpha = 1 - smooth((z - 0.38) / 0.2); thing(ctx, s.item, x, y - r * 0.02, r * 1.35 * (1 + 3.2 * smooth(z / 0.6))); ctx.globalAlpha = 1; }
    const fade = item ? smooth((z - 0.36) / 0.18) : 1;
    if (fade > 0) {
      ctx.globalAlpha = fade; ctx.fillStyle = glow(ctx, x, y, r, PHASE_BG[phase][0], PHASE_BG[phase][1]); ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      ctx.globalAlpha = item ? smooth((z - 0.5) / 0.14) : 1; // nothing to read before SEEN_AT
      drawParticles(ctx, s, g, item ? mix(0.4, 1, smooth((z - 0.48) / 0.48)) : 1);
      ctx.globalAlpha = 1;
    }
    if (item && z > 0.95 && s._burn == null) { // where on the sample are we looking
      const w = r * 0.62, yy = y + r * 0.88;
      ctx.fillStyle = "rgba(28,36,71,.22)"; rr(ctx, x - w / 2, yy - 2, w, 4, 2); ctx.fill();
      blob(ctx, "#e4624e", x - w / 2 + (w * s.pan) / 100, yy, small ? 3.6 : 5.5);
      const push = 2 * Math.sin(t * 3);
      for (const m of [-1, 1]) { ctx.strokeStyle = "rgba(28,36,71,.5)"; ctx.lineWidth = small ? 2 : 3; ctx.lineCap = "round"; const ax = x + m * (r - (small ? 9 : 17) + push); path(ctx, [[ax - m * (small ? 4 : 7), y - (small ? 5 : 9)], [ax, y], [ax - m * (small ? 4 : 7), y + (small ? 5 : 9)]], false); ctx.stroke(); }
    }
  } else print(ctx, "Kính soi", x, y, { size: small ? 11 : 17, weight: 600, align: "center", color: "#7f8fb0" });
  // light on the glass
  ctx.fillStyle = "rgba(255,255,255,.2)"; ctx.beginPath(); ctx.ellipse(x - r * 0.38, y - r * 0.62, r * 0.42, r * 0.17, -0.55, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(28,36,71,.25)"; ctx.lineWidth = 2; oval(ctx, x, y, r - 1, r - 1); ctx.stroke();
  ctx.strokeStyle = ramp(ctx, x - r, y - r, x + r, y + r, "#fbe39a", "#b98527", "#f7d57c", "#8d6620"); ctx.lineWidth = rim; oval(ctx, x, y, r + rim / 2, r + rim / 2); ctx.stroke();
  // lever
  const off = !ITEMS[s.item];
  ctx.globalAlpha = off ? 0.4 : 1; ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(28,36,71,.55)"; ctx.lineWidth = small ? 7 : 11; ctx.beginPath(); ctx.arc(x, y, arc, LEVER.from, LEVER.to); ctx.stroke();
  const k = knobAt(g, (s._z ?? z) * 100);
  ctx.strokeStyle = AMBER; ctx.lineWidth = small ? 3 : 5; ctx.beginPath(); ctx.arc(x, y, arc, LEVER.from, k.a); ctx.stroke();
  const kr = small ? 11 : 17;
  if (!off && s.zoom < SEEN_AT && !s._drag) { const p = (t * 0.7) % 1; ctx.strokeStyle = `rgba(228,98,78,${1 - p})`; ctx.lineWidth = 3; oval(ctx, k.x, k.y, kr * (1 + p * 0.9), kr * (1 + p * 0.9)); ctx.stroke(); }
  blob(ctx, "rgba(16,22,56,.3)", k.x, k.y + 2, kr, kr); blob(ctx, ramp(ctx, 0, k.y - kr, 0, k.y + kr, "#ff9279", "#d9523f"), k.x, k.y, kr, kr);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = small ? 1.8 : 2.6; const e = small ? 3.4 : 5.4;
  path(ctx, [[k.x - e, k.y - 1.5], [k.x, k.y - 1.5 - e], [k.x + e, k.y - 1.5]], false); ctx.stroke(); path(ctx, [[k.x - e, k.y + 1.5], [k.x, k.y + 1.5 + e], [k.x + e, k.y + 1.5]], false); ctx.stroke();
  ctx.globalAlpha = 1;
  if (!off) {
    const tag = (text, zoom, dy) => { const a = knobAt(g, zoom), size = 12; setFont(ctx, size, 700); const w = ctx.measureText(text).width + 14, h = 20, xx = Math.max(2, a.x - w * 0.5); ctx.fillStyle = "rgba(20,26,58,.86)"; rr(ctx, xx, a.y + dy - h / 2, w, h, h / 2); ctx.fill(); print(ctx, text, xx + w / 2, a.y + dy + 0.5, { size, weight: 700, color: "#fff", align: "center" }); };
    if (!small) { tag("mắt thường", 0, 27); tag("tới hạt", 100, -27); } else {
      const at = a => [x + arc * Math.cos(a), y + arc * Math.sin(a)], [ex, ey] = at(LEVER.from - 0.24), [mx, my] = at(LEVER.to + 0.24);
      for (const [a, b] of [[ex, ey], [mx, my]]) blob(ctx, "#1c2447", a, b, 7);
      oval(ctx, ex, ey, 4.6, 2.9); ctx.fillStyle = "#fff"; ctx.fill(); blob(ctx, "#1c2447", ex, ey, 1.7);
      blob(ctx, "#8fb4ff", mx - 2.1, my + 0.8, 2.7); blob(ctx, "#ff9a9e", mx + 2.1, my - 0.8, 2.7);
    }
  }
}
const wobble = { liquid: [0.024, 1.5, 0.34], solid: [0.005, 9, 0.02], gas: [0, 0, 0] };
function drawParticles(ctx, s, g, scale) {
  const { x, y, r } = g.lens, t = s._clock ?? 0;
  const letters = s.letters;
  if (s._burn != null) { // the same atoms find new neighbours
    const pic = picture("nung"), cx = panX(pic, 50), hot = Math.sin(Math.min(1, s._burn) * Math.PI);
    ctx.fillStyle = `rgba(255,120,30,${0.5 * hot})`; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    reaction().forEach((a, i) => {
      const k = smooth((s._burn - 0.12 - 0.25 * rnd(i, 2)) / 0.5), w = hot * 0.035;
      const ax = mix(a.x0, a.x1, k) - cx + w * Math.sin(t * 21 + i), ay = mix(a.y0, a.y1, k) + w * Math.cos(t * 19 + i * 2);
      if (Math.hypot(ax, ay) < 1.1) atom(ctx, a.el, x + ax * r, y + ay * r, ATOMS[a.el].r * U * r, { letters });
    });
    return;
  }
  const pic = s.stage === 5 ? s._jar ?? { ...JAR_BOX, parts: [], drops: [] } : ITEMS[s.item].phase === "gas" && s._gas?.id === s.item ? { ...s._gas, drops: [] } : picture(s.item);
  const cx = panX(pic, s._panNow ?? s.pan), R = r * scale, reach = 1 / scale + 0.5;
  const copies = scale > 0.97 || s.stage === 5 ? [[0, 0]] : [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => [i * pic.W, j * pic.H]));
  const mark = s._mark?.sub;
  let tagAt = null;
  for (const [ox, oy] of copies) {
    for (const d of pic.drops ?? []) {
      const px = x + (d.x + ox - cx) * R, py = y + (d.y + oy) * R;
      if (Math.hypot(px - x, py - y) > r + d.r * R) continue;
      blob(ctx, "rgba(255,236,170,.95)", px, py, d.r * R); ctx.strokeStyle = "#e0b04a"; ctx.lineWidth = g.small ? 1.5 : 2.5; ctx.stroke();
    }
    for (let i = 0; i < pic.parts.length; i++) {
      const p = pic.parts[i];
      const [a, f, turn] = wobble[p.move];
      const px = p.x + ox - cx + a * Math.sin(t * f + i * 2.4), py = p.y + oy + a * Math.cos(t * f * 0.83 + i * 1.7);
      if (px * px + py * py > reach * reach) continue;
      const sx = x + px * R, sy = y + py * R, on = mark && p.sub === mark;
      if (mark && !on) ctx.globalAlpha = 0.28;
      if (on) { blob(ctx, "rgba(255,190,40,.55)", sx, sy, p.atoms.length > 6 ? 0.24 * R : p.atoms.length > 1 ? 0.155 * R : (ATOMS[p.atoms[0][0]].r * U + 0.022) * R); if (i === s._mark.i) tagAt = [sx, sy]; }
      particle(ctx, { atoms: p.atoms, charge: p.charge, rot: p.rot + (p.atoms.length > 1 ? turn * Math.sin(t * f * 0.6 + i) : 0) }, sx, sy, U * R, letters);
      if (mark && !on) ctx.globalAlpha = 1;
    }
  }
  if (tagAt) {
    const q = SUBSTANCES[mark], text = `${q.name}${q.simple || q.ions ? "" : ` (${q.formula})`}`, size = g.small ? 10 : 15;
    setFont(ctx, size, 700); const w = ctx.measureText(text).width + size * 1.4, h = size * 1.8;
    const tx = clamp(tagAt[0], x - r * 0.9 + w / 2, x + r * 0.9 - w / 2), ty = Math.max(y - r * 0.75, tagAt[1] - 0.26 * r);
    ctx.fillStyle = "rgba(20,26,58,.92)"; rr(ctx, tx - w / 2, ty - h / 2, w, h, h / 2); ctx.fill(); print(ctx, text, tx, ty + 0.5, { size, weight: 700, color: "#fff", align: "center" });
  }
}

function drawStand(ctx, s, g) {
  const { x, y, size } = g.stand, base = y + size * 0.46;
  blob(ctx, "rgba(28,36,71,.2)", x, base + size * 0.12, size * 0.56, size * 0.12);
  blob(ctx, "#0c6a6b", x, base + size * 0.065, size * 0.52, size * 0.125); blob(ctx, "#2fb7ae", x, base + size * 0.015, size * 0.52, size * 0.115); blob(ctx, "#d8f3ef", x, base + size * 0.01, size * 0.43, size * 0.085);
  const d = s._drag;
  const over = d?.kind === "thing" && d.moved && targetAt(s, g, d) === "stand" && d.id !== JAR;
  if (over || (s.item === "none" && !d)) {
    const p = 0.5 + 0.5 * Math.sin((s._clock ?? 0) * 4);
    ctx.setLineDash([6, 5]); ctx.lineWidth = over ? 3 : 2; ctx.strokeStyle = over ? "#e4624e" : `rgba(228,98,78,${0.45 + 0.45 * p})`; rr(ctx, x - size * 0.46, y - size * 0.5, size * 0.92, size * 0.92, 10); ctx.stroke(); ctx.setLineDash([]);
    if (!over) block(ctx, "Đặt lên đây", x, y - size * 0.24, size * 0.8, { size: g.small ? 9.5 : 14, min: 8, weight: 700, lines: 2, align: "center", color: "#b4412f" });
  }
}

// ---------- drawing: tools and the notebook ----------
function flameTool(c, x, y, k, lit, t) {
  c.save(); c.translate(x, y); c.scale(k, k);
  c.fillStyle = ramp(c, -22, 0, 22, 0, "#6f7b96", "#cfd7e6", "#5d6884"); rr(c, -24, 26, 48, 9, 4); c.fill(); rr(c, -7, -2, 14, 30, 3); c.fill();
  c.fillStyle = "#3b4463"; rr(c, -10, 4, 20, 6, 3); c.fill();
  const f = 1 + 0.09 * Math.sin(t * 17) + 0.05 * Math.sin(t * 29);
  c.save(); c.translate(0, -2); c.scale(lit ? 1.12 : 0.86, (lit ? 1.25 : 0.86) * f);
  c.fillStyle = "#ff9a3d"; c.beginPath(); c.moveTo(0, -36); c.bezierCurveTo(6, -24, 15, -18, 11, -6); c.quadraticCurveTo(7, 2, 0, 2); c.quadraticCurveTo(-7, 2, -11, -6); c.bezierCurveTo(-15, -18, -6, -24, 0, -36); c.fill();
  c.fillStyle = "#ffe38a"; c.beginPath(); c.moveTo(0, -20); c.bezierCurveTo(4, -13, 7, -10, 5, -4); c.quadraticCurveTo(3, 0, 0, 0); c.quadraticCurveTo(-3, 0, -5, -4); c.bezierCurveTo(-7, -10, -4, -13, 0, -20); c.fill(); c.restore();
  c.save(); c.translate(23, -8); c.rotate(0.2); c.fillStyle = "#fff"; rr(c, -4, -26, 8, 40, 4); c.fill(); c.strokeStyle = "#7f8fb0"; c.lineWidth = 1.4; c.stroke(); c.fillStyle = "#e4342f"; oval(c, 0, 14, 6, 6); c.fill(); c.fillRect(-1.6, -8, 3.2, 20); c.restore();
  c.restore();
}
function magnetTool(c, x, y, k, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(k, k);
  const arm = (color, from, to) => { c.strokeStyle = color; c.lineWidth = 15; c.lineCap = "butt"; c.beginPath(); c.arc(0, -8, 17, from, to); c.stroke(); };
  arm("#d63b36", Math.PI, Math.PI * 1.51); arm("#2f6fd6", Math.PI * 1.5, TAU);
  c.fillStyle = "#d63b36"; c.fillRect(-24.5, -8.5, 15, 20); c.fillStyle = "#2f6fd6"; c.fillRect(9.5, -8.5, 15, 20);
  c.fillStyle = "#e8edf6"; c.fillRect(-24.5, 11, 15, 11); c.fillRect(9.5, 11, 15, 11);
  c.fillStyle = "rgba(255,255,255,.4)"; c.beginPath(); c.arc(0, -8, 22, Math.PI * 1.1, Math.PI * 1.45); c.arc(0, -8, 18, Math.PI * 1.45, Math.PI * 1.1, true); c.fill();
  c.restore();
}
function drawTools(ctx, s, g) {
  if (s.stage === 5) {
    const b = drainBox(g); const dim = !jarCount(s);
    return button(ctx, { ...b, text: "Xả bình", color: "#2c3566", on: !dim }, g.small ? 11.5 : 15, dim);
  }
  const d = s._drag, dim = !ITEMS[s.item];
  for (const q of g.tools) {
    const held = d?.kind === "tool" && d.id === q.id && d.moved, hot = s._hover === q.id;
    ctx.save(); ctx.shadowColor = "rgba(16,22,56,.25)"; ctx.shadowBlur = g.small ? 4 : 10; ctx.shadowOffsetY = 2;
    ctx.fillStyle = "rgba(255,253,248,.95)"; rr(ctx, q.x, q.y, q.w, q.h, g.small ? 7 : 13); ctx.fill(); ctx.restore();
    if (s.view === q.id && ITEMS[s.item]) { ctx.strokeStyle = "#e58e13"; ctx.lineWidth = g.small ? 1.6 : 2.5; rr(ctx, q.x + 1, q.y + 1, q.w - 2, q.h - 2, g.small ? 6 : 12); ctx.stroke(); }
    ctx.globalAlpha = dim ? 0.5 : 1;
    const k = g.small ? 0.4 : 0.92, x = g.small ? q.x + q.w / 2 : q.x + Math.min(48, q.w * 0.28), y = g.small ? q.y + 17 : q.y + q.h / 2 - 2 + (hot ? -3 : 0);
    if (!held) { if (q.id === "nhiet") flameTool(ctx, x, y + (g.small ? 1 : 2), k, s._test?.kind === "nhiet" && s._test.t < 1, s._clock ?? 0); else magnetTool(ctx, x, y + (g.small ? -1 : 0), k); }
    const name = q.id === "nhiet" ? ["Thử nhiệt", s.item === "tron" && !s.burnt ? "nung hộp trộn" : "xem nhiệt độ"] : ["Nam châm", "có hút không?"];
    if (g.small) print(ctx, name[0], q.x + q.w / 2, q.y + q.h - 7, { size: 9.5, weight: 700, align: "center", max: q.w - 4 });
    else { const tx = x + 40; print(ctx, name[0], tx, q.y + q.h / 2 - 9, { size: 15.5, weight: 700, max: q.x + q.w - tx - 8 }); print(ctx, name[1], tx, q.y + q.h / 2 + 11, { size: 12.5, weight: 500, color: "#55618a", max: q.x + q.w - tx - 8 }); }
    ctx.globalAlpha = 1;
  }
}
const drainBox = g => ({ x: g.card.x + g.card.w * 0.14, y: g.tools[0].y + (g.small ? 7 : 26), w: g.card.w * 0.72, h: g.small ? 30 : 44 });

function drawCard(ctx, s, g) {
  const { x, y, w, h } = g.card, small = g.small, m = small ? 6 : 16;
  ctx.save(); ctx.shadowColor = "rgba(16,22,56,.28)"; ctx.shadowBlur = small ? 5 : 14; ctx.shadowOffsetY = small ? 2 : 5;
  ctx.fillStyle = "#fffdf6"; rr(ctx, x, y, w, h, small ? 6 : 11); ctx.fill(); ctx.restore();
  ctx.fillStyle = "#2c3566"; rr(ctx, x, y, w, small ? 15 : 32, [small ? 6 : 11, small ? 6 : 11, 0, 0]); ctx.fill();
  const item = ITEMS[s.item], seen = item && hasSeen(s);
  const over = s.stage === 5 && score(s).done && !jarCount(s); // all orders delivered, nothing in the jar
  const title = over ? "Chuyến 5" : s.stage === 5 ? "Bình khí của em" : item ? item.name : `Chuyến ${s.stage}`;
  print(ctx, title, x + m, y + (small ? 8 : 17), { size: small ? 10 : 16.5, weight: 700, color: "#fff", max: w - 2 * m });
  const area = { x: x + m, y: y + (small ? 18 : 40), w: w - 2 * m, h: h - (small ? 21 : 50) };
  if (s._burn != null) return block(ctx, "Đang nung: Fe và S rời chỗ cũ, tìm bạn mới…", area.x, area.y + (small ? 6 : 14), area.w, { size: small ? 10.5 : 17, weight: 600, lines: 5 });
  if (over || (s.stage !== 5 && !item)) return drawSummary(ctx, s, g, area);
  if (item && s.view === "nhiet") return drawChart(ctx, s, g, area);
  if (item && s.view === "nam-cham") return drawMagnet(ctx, s, g, area);
  if (item && !seen) {
    print(ctx, "TỜ KHAI HÀNG", area.x, area.y + (small ? 6 : 10), { size: small ? 8.5 : 12, weight: 800, color: "#b4412f" });
    const yy = block(ctx, `“${item.claim}”`, area.x, area.y + (small ? 13 : 24), area.w, { size: small ? 9.5 : 16, min: 8, weight: 600, lines: small ? 4 : 3 });
    print(ctx, "Bằng chứng: chưa có", area.x, Math.min(area.y + area.h - (small ? 6 : 12), yy + (small ? 10 : 22)), { size: small ? 9 : 14, weight: 600, color: "#6b7890", max: area.w });
    return;
  }
  drawLegend(ctx, s, g, area);
}
/** What the lens has shown: one row per substance, and how much of each there is here. */
function drawLegend(ctx, s, g, a) {
  const small = g.small;
  const parts = s.stage === 5 ? jarParts(s) : ITEMS[s.item].parts;
  if (!parts.length) return block(ctx, "Bình trống. Mỗi lần mở vòi, 3 hạt khí bay vào.", a.x, a.y + (small ? 4 : 10), a.w, { size: small ? 10 : 16, weight: 500, lines: 5, color: "#55618a" });
  const rowH = Math.min(small ? 26 : 46, (a.h - (small ? 27 : 50)) / Math.max(2, parts.length));
  const unit = small ? 3.05 : 6.4;
  print(ctx, "Trong kính có:", a.x, a.y + (small ? 4 : 5), { size: small ? 8.5 : 12.5, weight: 600, color: "#6b7890" });
  parts.forEach((sub, i) => {
    const y = a.y + (small ? 9 : 14) + rowH * (i + 0.5), q = SUBSTANCES[sub];
    if (s._mark?.sub === sub) { ctx.fillStyle = "#ffe9ad"; rr(ctx, a.x - 3, y - rowH / 2 + 1, a.w + 6, rowH - 2, 5); ctx.fill(); }
    ctx.save(); const k = Math.min(1, rowH / (small ? 17 : 36)); emblem(ctx, sub, a.x + unit * 2.9, y, unit * k); ctx.restore();
    const tx = a.x + unit * 6.6, tw = a.w - unit * 6.6;
    if (rowH > (small ? 22 : 30)) { print(ctx, q.name, tx, y - rowH * 0.2, { size: small ? 10 : 16, weight: 700, max: tw }); print(ctx, q.formula, tx, y + rowH * 0.24, { size: small ? 8.5 : 13, weight: 500, color: "#55618a", max: tw }); }
    else print(ctx, `${q.name} (${q.formula})`, tx, y, { size: small ? 9.5 : 14.5, weight: 700, max: tw });
  });
  if (parts.length === 1 && (s.stage === 3 || s.stage === 4)) { // which kinds of atom: the evidence for element or compound
    const er = small ? 7.5 : 15, ey = a.y + a.h - er - (small ? 0 : 2), els = elementsOf(parts[0]);
    print(ctx, "Nguyên tử trong đó:", a.x, ey - er - (small ? 5 : 11), { size: small ? 8.5 : 12.5, weight: 600, color: "#6b7890", max: a.w });
    els.forEach((el, i) => atom(ctx, el, a.x + er + i * er * 2.5, ey, er, {}));
    return;
  }
  const share = s.stage === 5 ? Object.fromEntries(GASES.filter(q => s[q.key]).map(q => [q.sub, s[q.key]])) : shareAt(s.item, s.pan);
  const total = Object.values(share).reduce((n, v) => n + v, 0) || 1;
  const by = a.y + a.h - (small ? 5 : 9), bh = small ? 6 : 12;
  print(ctx, s.stage === 5 || ITEMS[s.item].phase === "gas" ? "Tính cả bình khí:" : "Chỗ đang soi:", a.x, by - bh - (small ? 1 : 4), { size: small ? 8.2 : 12, weight: 500, color: "#6b7890", max: a.w });
  ctx.save(); rr(ctx, a.x, by - bh / 2, a.w, bh, bh / 2); ctx.clip();
  let x = a.x;
  for (const sub of parts) { const w = (a.w * share[sub]) / total; ctx.fillStyle = barColor(sub); ctx.fillRect(x, by - bh / 2, w + 0.5, bh); x += w; }
  ctx.restore();
}
const barColor = sub => ({ H2O: "#58aee8", khoang: "#c86bd6", duong: "#4a5166", beo: "#e0b04a", SiO2: "#d9a55c", NaCl: "#43c088", CO2: "#4a5166" })[sub] ?? ATOMS[elementsOf(sub)[0]].color;

function drawChart(ctx, s, g, a) {
  const small = g.small, c = heatCurve(s.item), t = s._test?.kind === "nhiet" ? s._test.t : 1;
  if (!c) {
    const v = heatWords(s.item);
    if (t < 1) return print(ctx, "Đang đun nóng…", a.x, a.y + a.h / 2, { size: small ? 11 : 18, weight: 600, color: "#b4412f", max: a.w });
    const y = block(ctx, v.head, a.x, a.y + (small ? 2 : 6), a.w, { size: small ? 10 : 17, min: 8.4, weight: 700, lines: 4 });
    return block(ctx, v.why, a.x, y + (small ? 3 : 10), a.w, { size: small ? 9 : 14.5, min: 8, weight: 500, lines: small ? 4 : 4, color: "#3e4a72" });
  }
  const [lo, hi] = c.range, L = small ? 27 : 50, box = { x: a.x + L, y: a.y + (small ? 16 : 26), w: a.w - L, h: a.h - (small ? 28 : 48) };
  const X = u => box.x + u * box.w, Y = T => box.y + box.h * (1 - (T - lo) / (hi - lo));
  print(ctx, "Nhiệt độ (°C), áp suất 1 atm", a.x, a.y + (small ? 4 : 7), { size: small ? 8.4 : 13, weight: 600, color: "#55618a", max: a.w });
  ctx.fillStyle = "#f3f6fc"; ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = "#d4dbeb"; ctx.lineWidth = 1;
  for (const T of [lo, (lo + hi) / 2, hi]) { ctx.beginPath(); ctx.moveTo(box.x, Y(T)); ctx.lineTo(X(1), Y(T)); ctx.stroke(); print(ctx, fmt(T, 1), box.x - 4, Y(T), { size: small ? 8.2 : 12, weight: 500, align: "right", color: "#55618a" }); }
  const water = lo === 96; // salt or sugar water against pure water
  if (water && !c.flat) { ctx.setLineDash([4, 4]); ctx.strokeStyle = "#3f77f0"; ctx.beginPath(); ctx.moveTo(box.x, Y(100)); ctx.lineTo(X(1), Y(100)); ctx.stroke(); ctx.setLineDash([]); print(ctx, "nước tinh khiết 100", X(1) - 3, Y(100) + (small ? 6 : 10), { size: small ? 8 : 12, weight: 600, align: "right", color: "#2f5fd0", max: box.w - 4 }); }
  ctx.fillStyle = "rgba(255,198,77,.28)"; const xb = X(c.begin); ctx.fillRect(xb, box.y, X(Math.min(c.stop, Math.max(t, c.begin))) - xb, box.h);
  ctx.strokeStyle = "#e4624e"; ctx.lineWidth = small ? 2.4 : 4; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.beginPath();
  for (let i = 0; i <= 120; i++) { const u = (i / 120) * t; i ? ctx.lineTo(X(u), Y(c.T(u))) : ctx.moveTo(X(u), Y(c.T(u))); } ctx.stroke();
  blob(ctx, "#e4624e", X(t), Y(c.T(t)), small ? 3.4 : 6);
  if (t < 1) print(ctx, `${fmt(c.T(t), 1)} °C`, X(clamp(t, 0.18, 0.82)), Math.max(box.y + (small ? 7 : 12), Y(c.T(t)) - (small ? 10 : 18)), { size: small ? 10 : 17, weight: 800, align: "center", color: "#b4412f" });
  else {
    const text = c.flat ? `đứng yên ở ${fmt(c.from, 1)}` : `${fmt(c.from, 1)} → ${fmt(c.to, 1)}${small ? "" : ": tăng dần"}`;
    print(ctx, text, X((c.begin + c.stop) / 2), Math.max(box.y + (small ? 7 : 11), Y(Math.max(c.from, c.to)) - (small ? 9 : 16)), { size: small ? 9 : 14.5, weight: 800, align: "center", color: "#b4412f", max: box.w * 0.72 });
  }
  print(ctx, c.left && t >= 1 ? `cạn nước còn lại ${c.left}` : c.act === "sôi" && water ? "đun nóng · sôi, nước cạn dần" : `nóng lên · đang ${c.act}`, a.x + a.w, a.y + a.h - (small ? 3 : 7), { size: small ? 8.2 : 12.5, weight: c.left && t >= 1 ? 800 : 500, align: "right", color: c.left && t >= 1 ? "#b4412f" : "#55618a", max: a.w });
}
function drawMagnet(ctx, s, g, a) {
  const small = g.small, t = s._test?.kind === "nam-cham" ? s._test.t : 1, pull = magnetPull(s.item), k = small ? 0.68 : 1.4;
  const size = Math.min(a.h * 0.74, a.w * 0.42), ox = a.x + a.w * 0.27, oy = a.y + a.h * 0.6;
  const mx = mix(a.x + a.w * 0.95, a.x + a.w * 0.7, smooth(t * 2)), my = a.y + a.h * 0.46;
  thing(ctx, s.item, ox, oy, size);
  magnetTool(ctx, mx, my, k, Math.PI / 2);
  const tip = mx - 22 * k;
  if (pull !== "none") for (let i = 0; i < 46; i++) {
    const u = smooth((t - 0.35 - 0.3 * rnd(i, 1)) / 0.32), arm = i % 2 ? 1 : -1;
    const x = mix(ox + (rnd(i, 2) - 0.5) * size * 0.6, tip - rnd(i, 3) * 7 * k, u), y = mix(oy + rnd(i, 4) * size * 0.25, my + arm * (9 + rnd(i, 5) * 16) * k, u) - Math.sin(u * Math.PI) * size * 0.2;
    if (u > 0) blob(ctx, i % 3 ? "#444b61" : "#767f98", x, y, small ? 1.5 : 2.8, small ? 1.2 : 2.2);
  }
  if (t >= 1) print(ctx, pull === "all" ? "bị hút hết" : pull === "part" ? "chỉ sắt bị hút" : "không bị hút", a.x + a.w / 2, a.y + (small ? 4 : 8), { size: small ? 10 : 16, weight: 800, align: "center", color: pull === "none" ? "#55618a" : "#b4412f" });
}
function drawSummary(ctx, s, g, a) {
  const small = g.small, sc = score(s), c = claims(s), wrong = s.miss[s.stage] ?? 0;
  const rows = s.stage === 5 ? [["Đúng đơn", `${sc.right}/${sc.total} bình`], ["Pha nhầm", `${wrong} lần`]] : [["Đúng ngăn", `${sc.right}/${sc.total} món`], [small ? "Đoán trúng" : "Đoán trúng tờ khai", c.answered ? `${c.right}/${c.answered}` : "chưa đoán"], ["Xếp nhầm", `${wrong} lần`]];
  const rowH = Math.min(small ? 15 : 30, a.h / 4);
  rows.forEach(([name, value], i) => { const y = a.y + rowH * (i + 0.6); print(ctx, name, a.x, y, { size: small ? 9.2 : 15, weight: 500, color: "#3e4a72", max: a.w * 0.68 }); print(ctx, value, a.x + a.w, y, { size: small ? 9.6 : 15.5, weight: 800, align: "right", max: a.w * 0.5 }); });
  if (!sc.done) return block(ctx, `Giờ xếp theo: ${stageOf(s).by}`, a.x, a.y + rowH * 3.3, a.w, { size: small ? 9 : 14, min: 8, weight: 600, lines: 2, color: "#0c6a6b" });
  const pop = s._party == null ? 1 : smooth(s._party * 2.4), k = mix(2.2, 1, pop);
  ctx.save(); ctx.globalAlpha = pop; ctx.translate(a.x + a.w / 2, a.y + a.h - (small ? 13 : 30)); ctx.rotate(-0.09); ctx.scale(k, k);
  ctx.strokeStyle = "#148f5c"; ctx.lineWidth = small ? 2 : 3.5; const w = small ? 92 : 206, h = small ? 20 : 42; rr(ctx, -w / 2, -h / 2, w, h, 6); ctx.stroke(); print(ctx, "THÔNG QUAN", 0, 1, { size: small ? 12.5 : 27, weight: 900, align: "center", color: "#148f5c" }); ctx.restore();
}

// ---------- drawing: drawers ----------
function targetAt(s, g, p) {
  if (p.x < 0 || p.y < 0 || p.x > g.w || p.y > g.h) return "none";
  if (p.y >= g.bin.y - (g.small ? 10 : 14) && p.y < g.belt.y) return g.cells.reduce((a, b) => (Math.abs(b.x + b.w / 2 - p.x) < Math.abs(a.x + a.w / 2 - p.x) ? b : a)).id;
  return p.y >= g.belt.y ? "belt" : "stand";
}
function drawBins(ctx, s, g) {
  const small = g.small, d = s._drag;
  const target = d?.kind === "thing" && d.moved ? targetAt(s, g, d) : null;
  const strip = small ? 11 : 22;
  for (const side of ["pure", "mixed"]) {
    const mine = g.cells.filter(c => c.side === side);
    if (!mine.length) continue;
    const q = SIDE[side], x = mine[0].x, w = mine.at(-1).x + mine.at(-1).w - x;
    if (g.cells.length > 2 || g.cells[0].side === g.cells[1].side) { ctx.fillStyle = q.pale; rr(ctx, x, g.bin.y + (small ? 2 : 4), w, strip + 6, small ? 4 : 7); ctx.fill(); print(ctx, s.stage === 5 && side === "mixed" ? "HỖN HỢP" : q.name, x + w / 2, g.bin.y + (small ? 8 : 16), { size: small ? 8.4 : 12.5, weight: 800, color: q.dark, align: "center", max: w - 6 }); }
  }
  const headed = g.cells.length > 2 || g.cells[0].side === g.cells[1].side;
  for (const c of g.cells) {
    const q = SIDE[c.side], text = drawerText(s.stage, c.id), hot = target === c.id, y = c.y + (headed ? strip + (small ? 1 : 3) : small ? 3 : 6), h = c.h - (y - c.y) - (small ? 2 : 5);
    const f = s._flash?.bin === c.id ? s._flash : null, shake = f && !f.ok ? Math.sin(f.t * 40) * 4 * (1 - f.t) : 0;
    ctx.save(); ctx.translate(shake, 0);
    ctx.fillStyle = ramp(ctx, 0, y, 0, y + h, hot ? q.light : q.base, q.dark); rr(ctx, c.x, y, c.w, h, small ? 6 : 11); ctx.fill();
    const trayY = c.y + c.h - g.tray - (small ? 6 : 13), trayH = g.tray + (small ? 2 : 6);
    ctx.fillStyle = hot ? "rgba(255,240,190,.42)" : "rgba(10,14,36,.34)"; rr(ctx, c.x + (small ? 3 : 7), trayY, c.w - (small ? 6 : 14), trayH, small ? 4 : 8); ctx.fill();
    const roomH = trayY - y;
    if (small) {
      const rows = wrap(ctx, text.label, c.w - 5, 9.6, 700);
      setFont(ctx, 8.2, 500);
      if (rows.length === 1 && roomH > 21 && ctx.measureText(text.def).width < c.w - 6) { print(ctx, text.label, c.x + c.w / 2, y + roomH * 0.3, { size: 11.5, weight: 800, align: "center", color: "#fff", max: c.w - 6 }); print(ctx, text.def, c.x + c.w / 2, y + roomH * 0.74, { size: 8.8, weight: 500, align: "center", color: "#fff", max: c.w - 6 }); }
      else { let size = 9.6; while (size > 7.6 && wrap(ctx, text.label, c.w - 5, size, 700).length > 2) size -= 0.2; const fit = wrap(ctx, text.label, c.w - 5, size, 700); fit.forEach((r, i) => print(ctx, r, c.x + c.w / 2, y + roomH / 2 + (i - (fit.length - 1) / 2) * size * 1.06, { size, weight: 700, align: "center", color: "#fff", max: c.w - 3 })); }
    } else { print(ctx, text.label, c.x + c.w / 2, y + roomH * 0.34, { size: 17, weight: 800, align: "center", color: "#fff", max: c.w - 12, min: 11 }); print(ctx, text.def, c.x + c.w / 2, y + roomH * 0.74, { size: 13, weight: 500, align: "center", color: "#fff", max: c.w - 12, min: 10 }); }
    if (hot || (f && f.ok)) { ctx.strokeStyle = f?.ok ? `rgba(143,240,196,${1 - f.t})` : "#ffe28a"; ctx.lineWidth = small ? 2.5 : 4; rr(ctx, c.x + 1, y + 1, c.w - 2, h - 2, small ? 5 : 10); ctx.stroke(); }
    if (d?.kind === "thing" && d.moved && !hot) { ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = 1.5; ctx.setLineDash([5, 5]); rr(ctx, c.x + 2, y + 2, c.w - 4, h - 4, small ? 5 : 10); ctx.stroke(); ctx.setLineDash([]); }
    if (s.stage === 5 && s.made[c.id] && !(s._jarGone?.bin === c.id && s._jarGone.t < 1)) {
      const [n2, o2, co2] = s.made[c.id]; const parts = jarPicture({ n2, o2, co2 }).parts;
      gasJar(ctx, c.x + c.w / 2, trayY + trayH / 2, g.tray, parts); tick2(ctx, c.x + c.w / 2 + g.tray * 0.42, trayY + trayH / 2 + g.tray * 0.25, small ? 5.5 : 9, true);
    }
    ctx.restore();
  }
}
function tick2(ctx, x, y, r, ok) {
  blob(ctx, "#fff", x, y, r + 1.5); blob(ctx, ok ? "#148f5c" : "#e58e13", x, y, r);
  if (!ok) return print(ctx, "?", x, y + 0.6, { size: r * 1.6, weight: 800, align: "center", color: "#fff" });
  ctx.strokeStyle = "#fff"; ctx.lineWidth = r * 0.32; ctx.lineCap = "round"; path(ctx, [[x - r * 0.45, y], [x - r * 0.1, y + r * 0.38], [x + r * 0.5, y - r * 0.38]], false); ctx.stroke();
}
function drawThings(ctx, s, g) {
  const home = homes(s, g), pos = s._home ?? {}, d = s._drag;
  const ids = Object.keys(home).sort((a, b) => (d?.id === a) - (d?.id === b) || (s.item === a) - (s.item === b));
  for (const id of ids) {
    const p = pos[id] ?? home[id], held = d?.kind === "thing" && d.id === id && d.moved;
    if (held) { ctx.save(); ctx.fillStyle = "rgba(16,22,56,.25)"; oval(ctx, p.x, p.y + p.size * 0.62, p.size * 0.42, p.size * 0.1); ctx.fill(); ctx.restore(); }
    const hot = !held && s._hover === id ? 1.07 : 1;
    if (id === JAR) { gasJar(ctx, p.x, p.y, p.size, s._jar?.parts ?? []); continue; }
    const wrong = home[id].bin && !isRight(s, id);
    thing(ctx, id, p.x, p.y, p.size * hot, held ? 0.07 * Math.sin((s._clock ?? 0) * 7) : wrong ? 0.12 : 0);
    if (home[id].bin && !held) tick2(ctx, p.x + p.size * 0.4, p.y + p.size * 0.3, g.small ? 5.5 : 9, !wrong);
  }
  if (s._jarGone) { const k = smooth(s._jarGone.t), c = g.cells.find(q => q.id === s._jarGone.bin); if (c) gasJar(ctx, mix(s._jarGone.x ?? g.stand.x, c.x + c.w / 2, k), mix(s._jarGone.y ?? g.stand.y, c.y + c.h - g.tray / 2 - 6, k), mix(g.stand.size, g.tray, k), s._jarGone.parts); }
  if (s.stage === 5) {
    for (const slot of g.slots) {
      const q = GASES.find(k => k.key === slot.id), held = d?.kind === "bottle" && d.id === slot.id && d.moved;
      if (held) ctx.globalAlpha = 0.3;
      bottle(ctx, q.sub, slot.x, g.belt.y + g.icon * 0.46, g.icon * 0.84 * (s._hover === slot.id ? 1.06 : 1), s[slot.id]);
      ctx.globalAlpha = 1;
      if (held) bottle(ctx, q.sub, d.x, d.y - (g.small ? 10 : 0), g.icon, s[slot.id]);
    }
    if (s._puff) { const sub = GASES.find(q => q.key === s._puff.key).sub, el = sub === "CO2" ? "C" : sub[0], k = s._puff.t; for (let i = 0; i < 9; i++) { ctx.globalAlpha = (1 - k) * 0.8; blob(ctx, ATOMS[el].color, g.stand.x + (rnd(i, 1) - 0.5) * g.stand.size * 0.7, g.stand.y - g.stand.size * (0.62 - 0.5 * k * rnd(i, 2)), g.stand.size * 0.05); } ctx.globalAlpha = 1; }
  }
  if (d?.kind === "tool" && d.moved) { const k = g.small ? 0.7 : 1.1; if (d.id === "nhiet") flameTool(ctx, d.x, d.y - 6, k, true, s._clock ?? 0); else magnetTool(ctx, d.x, d.y - 6, k, 0.2); }
}
/** First visit: a dashed arrow shows the first move, until the learner touches anything. */
function drawHint(ctx, s, g) {
  if (s._touched || s.stage !== 1 || s.item === "none" || s.zoom < SEEN_AT) return;
  const t = ((s._clock ?? 0) * 0.45) % 1, x0 = g.stand.x, y0 = g.stand.y + g.stand.size * 0.2, y1 = g.bin.y + g.bin.h * 0.7;
  const x1 = g.w / 2, bend = u => [mix(x0, x1, u) + Math.sin(u * Math.PI) * (g.small ? 14 : 34), mix(y0, y1, u)];
  const u = smooth(t * 1.25), [x, y] = bend(u);
  ctx.save(); ctx.globalAlpha = t > 0.86 ? (1 - t) / 0.14 : Math.min(1, t * 6);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = g.small ? 2.5 : 4; ctx.setLineDash([7, 6]); ctx.beginPath(); for (let i = 0; i <= 20; i++) { const [a, b] = bend((u * i) / 20); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); } ctx.stroke(); ctx.setLineDash([]);
  const k = g.small ? 0.62 : 1; ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(-0.25);
  ctx.fillStyle = "#fff"; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(-4, -2); ctx.quadraticCurveTo(0, -8, 4, -2); ctx.lineTo(4, 12); ctx.lineTo(16, 14); ctx.quadraticCurveTo(20, 16, 18, 24); ctx.lineTo(14, 36); ctx.lineTo(-4, 36); ctx.lineTo(-14, 22); ctx.quadraticCurveTo(-14, 15, -7, 19); ctx.lineTo(-4, 21); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
function drawParty(ctx, s, g) {
  const t = s._party;
  if (t == null) return;
  const u = t / 5.2;
  if (u < 1) { const k = g.small ? 0.62 : 1.35, x = mix(-120, g.w + 160, u * u * 0.35 + u * 0.65), y = mix(g.lens.y + g.lens.r * 0.5, g.tabs.h - 40, smooth((u - 0.25) / 0.75)); ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 4 * k; ctx.beginPath(); ctx.moveTo(x - 260 * k, y + 26 * k); ctx.quadraticCurveTo(x - 150 * k, y + 22 * k, x - 64 * k, y + 4 * k); ctx.stroke(); plane(ctx, x, y, k, u > 0.25 ? -0.16 : 0); }
  if (t < 3.2) for (let i = 0; i < 46; i++) { const f = 1 - t / 3.2; ctx.globalAlpha = Math.min(1, f * 2); ctx.save(); ctx.translate(rnd(i, 1) * g.w + Math.sin(t * 3 + i) * 10, -20 + (t * (0.5 + rnd(i, 2) * 0.6)) * g.h * 0.55); ctx.rotate(t * 4 + i); ctx.fillStyle = ["#e4624e", "#ffc64d", "#2fb7ae", "#7f9fd6", "#fff"][i % 5]; const z = g.small ? 5 : 9; ctx.fillRect(-z / 2, -z / 4, z, z / 2); ctx.restore(); } ctx.globalAlpha = 1;
}

// ---------- the panel's own pieces ----------
const itemSelect = {
  type: "custom",
  render(box, api) {
    const row = document.createElement("label"), head = document.createElement("span"), select = document.createElement("select");
    row.className = "row"; head.className = "row-head"; head.textContent = "Món trên bàn soi";
    row.append(head, select); box.append(row);
    let shown = "";
    select.addEventListener("change", () => { const s = api.state; s._touched = true; if (select.value === "none") putBack(s, api, s.item); else pickItem(s, api, select.value); });
    return () => {
      const s = api.state, ids = s.stage === 5 ? [] : ["none", ...itemsOf(s)];
      box.hidden = s.stage === 5;
      if (shown !== ids.join()) { shown = ids.join(); select.replaceChildren(...ids.map(id => { const o = document.createElement("option"); o.value = id; o.textContent = id === "none" ? "(để trống)" : ITEMS[id].name; return o; })); }
      select.value = s.item;
    };
  },
};
const spoken = {
  type: "custom",
  render(box, api) {
    const p = document.createElement("p"); p.className = "hint"; p.style.margin = "0"; p.setAttribute("aria-live", "polite"); box.append(p);
    return () => { const q = speech(api.state); const text = `Thanh tra Mực: ${q.head} ${q.sub ?? ""}`; if (p.textContent !== text) p.textContent = text; };
  },
};
const touch = s => { s._touched = true; };
const act = fn => (s, api) => { touch(s); fn(s, api); };

mount({
  slug: "phan-loai-chat",
  version: "1.0.0",
  title: "Chất tinh khiết, hỗn hợp, đơn chất và hợp chất",
  hint: "Kéo từng món lên bàn soi, đẩy cần kính để nhìn tới hạt, thử nhiệt hoặc nam châm, rồi kéo món đó vào ngăn đúng. Chạm vào một hạt để biết tên.",
  initialState,
  sanitize,
  step: tick,
  transport: false,
  controls: [
    spoken,
    { type: "select", key: "stage", label: "Chuyến hàng", options: STAGES.map(k => ({ value: k.no, label: `${k.no}. ${k.title}` })), onChange: act((s, api) => goStage(s, api, s.stage, false)) },
    itemSelect,
    { type: "button", label: "Tin lời khai", visible: s => !!s._ask || canJudge(s), action: act((s, api) => answer(s, api, true)) },
    { type: "button", label: "Không tin lời khai", visible: s => !!s._ask || canJudge(s), action: act((s, api) => answer(s, api, false)) },
    { type: "slider", key: "zoom", label: "Kính soi", min: 0, max: 100, step: 1, format: v => (v < 30 ? "mắt thường" : v < SEEN_AT ? "gần hơn" : "tới hạt"), visible: s => s.stage !== 5, disabled: s => !ITEMS[s.item], onChange: act((s, api) => lookAt(s, api, s.zoom)) },
    { type: "slider", key: "pan", label: "Dời chỗ soi trên mẫu", min: 0, max: 100, step: 1, format: v => `${v} %`, visible: s => s.stage !== 5, disabled: s => !ITEMS[s.item] || s.zoom < SEEN_AT },
    { type: "button", label: "Thử nhiệt", visible: s => s.stage !== 5, disabled: s => !ITEMS[s.item], action: act((s, api) => runTest(s, api, "nhiet")) },
    { type: "button", label: "Thử nam châm", visible: s => s.stage !== 5, disabled: s => !ITEMS[s.item], action: act((s, api) => runTest(s, api, "nam-cham")) },
    ...GASES.map(q => ({ type: "stepper", key: q.key, label: `Vòi khí ${SUBSTANCES[q.sub].name} ${SUBSTANCES[q.sub].formula}`, min: 0, max: MAX_PUFFS, visible: s => s.stage === 5, onChange: act((s, api) => puff(s, api, q.key, false)) })),
    { type: "button", label: "Xả bình", visible: s => s.stage === 5, disabled: s => !jarCount(s), action: act(drain) },
    { type: "heading", label: "Xếp món trên bàn vào ngăn" },
    ...STAGES[4].bins.map(id => ({ type: "button", label: `Ngăn: ${drawerText(5, id).label}`, visible: s => s.stage === 5, disabled: s => s.item === "none", action: act((s, api) => dropIn(s, api, JAR, id)) })),
    ...BINS.map(b => ({ type: "button", label: `Ngăn: ${b.label}`, visible: s => s.stage < 5 && stageOf(s).bins.includes(b.id), disabled: s => s.item === "none" || s._burn != null, action: act((s, api) => dropIn(s, api, s.item, b.id)) })),
    { type: "button", label: "Sang chuyến tiếp theo", primary: true, visible: canGoOn, action: act(nextStage) },
    { type: "button", label: "Làm lại chuyến này", event: "shipment-restarted", action: act(s => { hush(s); redo(s); s._fresh = true; s._test = s._burn = s._mark = null; }) },
    { type: "heading", label: "Tuỳ chỉnh" },
    { type: "select", key: "sky", label: "Ngoài cửa sổ", options: [{ value: "sang", label: "Buổi sáng" }, { value: "chieu", label: "Hoàng hôn" }, { value: "dem", label: "Ban đêm" }] },
    { type: "checkbox", key: "letters", label: "Ghi kí hiệu nguyên tố lên nguyên tử" },
  ],
  readouts: [
    { label: "Đúng ngăn chuyến này", value: s => `${score(s).right}/${score(s).total}` },
    { label: "Đoán trúng tờ khai", value: s => { const c = claims(s); return c.answered ? `${c.right}/${c.answered}` : "–"; } },
    { label: "Đã thông quan", value: s => `${s.cleared.length}/${STAGES.length} chuyến` },
  ],
  pointer: onCounter({
    down(p, s, api, view) {
      const g = geo(view, s);
      touch(s);
      const start = (kind, id, more) => { s._drag = { kind, id, x: p.x, y: p.y, x0: p.x, y0: p.y, moved: false, ...more }; };
      const pill = pills(s, g).find(b => inBox(b, p, 4));
      if (pill) return start("pill", pill.id);
      const tab = tabBoxes(g).findIndex(b => inBox(b, p, 3));
      if (tab >= 0) return start("tab", tab + 1);
      if (s._burn != null) return false;
      const dist = Math.hypot(p.x - g.lens.x, p.y - g.lens.y), item = ITEMS[s.item];
      const knob = knobAt(g, s.zoom);
      if (item && (Math.hypot(p.x - knob.x, p.y - knob.y) < 24 || (Math.abs(dist - g.lens.arc) < (g.small ? 12 : 18) && p.x < g.lens.x - g.lens.r * 0.5))) { start("lever"); s._auto = false; lookAt(s, api, zoomFrom(g, p)); return; }
      if (item && dist < g.lens.r) return start("lens", null, { pan: s.pan });
      if (Math.abs(p.x - g.stand.x) < g.stand.size * 0.58 && Math.abs(p.y - g.stand.y) < g.stand.size * 0.62 && s.item !== "none") return start("thing", s.item);
      if (s.stage === 5) { if (inBox(drainBox(g), p, 4)) return start("drain"); } else { const tool = g.tools.find(b => inBox(b, p, 2)); if (tool) return start("tool", tool.id); }
      if (p.y >= g.belt.y) {
        const slot = g.slots.find(q => Math.abs(p.x - q.x) <= q.w / 2);
        if (!slot) return false;
        if (s.stage === 5) return start("bottle", slot.id);
        if (slot.id !== s.item && !placedIn(s, slot.id) && itemsOf(s).includes(slot.id)) return start("thing", slot.id);
        if (slot.id === "nung" && !s.burnt) tell(s, { head: "Hộp này chưa có.", why: "Kéo hộp sắt trộn lưu huỳnh lên bàn soi, rồi chạm vào đèn để nung." });
        return false;
      }
      const home = homes(s, g);
      const near = Object.keys(home).filter(id => home[id].bin && Math.hypot(p.x - home[id].x, p.y - home[id].y) < Math.max(22, home[id].size * 0.7)).sort((a, b) => Math.hypot(p.x - home[a].x, p.y - home[a].y) - Math.hypot(p.x - home[b].x, p.y - home[b].y))[0];
      return near ? start("thing", near) : false;
    },
    move(p, s, api, view) {
      const d = s._drag;
      if (!d) return;
      Object.assign(d, { x: p.x, y: p.y });
      if (Math.hypot(p.x - d.x0, p.y - d.y0) > 6) d.moved = true;
      const g = geo(view, s);
      if (d.kind === "lever") lookAt(s, api, zoomFrom(g, p));
      if (d.kind === "lens" && d.moved && s.zoom >= SEEN_AT) s.pan = clamp(d.pan - ((p.x - d.x0) / g.lens.r / (picture(s.item).W - 2)) * 100, 0, 100);
    },
    hover(p, s, api, view) {
      const g = geo(view, s);
      let on = null;
      if (Math.abs(p.x - g.stand.x) < g.stand.size * 0.55 && Math.abs(p.y - g.stand.y) < g.stand.size * 0.6 && s.item !== "none") on = s.item;
      else if (p.y >= g.belt.y) { const q = g.slots.find(k => Math.abs(p.x - k.x) <= k.w / 2); if (q && !placedIn(s, q.id)) on = q.id; }
      else on = s.stage === 5 ? null : g.tools.find(b => inBox(b, p))?.id ?? null;
      s._hover = on;
      const hand = on || pills(s, g).some(b => inBox(b, p)) || tabBoxes(g).some(b => inBox(b, p)) || Math.hypot(p.x - g.lens.x, p.y - g.lens.y) < g.lens.arc + 14 || (p.y > g.bin.y && p.y < g.belt.y && Object.values(homes(s, g)).some(q => q.bin && Math.hypot(p.x - q.x, p.y - q.y) < q.size * 0.6));
      const canvas = document.querySelector("canvas"); if (canvas) canvas.style.cursor = hand ? "grab" : "";
    },
    up(p, s, api, view) {
      const d = s._drag;
      s._drag = null;
      s._hover = null;
      if (!d) return;
      const g = geo(view, s);
      Object.assign(d, { x: p.x, y: p.y });
      if (d.kind === "pill") return press(s, api, d.id);
      if (d.kind === "tab") { if (s.stage !== d.id) goStage(s, api, d.id, true); return; }
      if (d.kind === "drain") return drain(s, api);
      if (d.kind === "lever") { s.zoom = Math.round(s.zoom); api.sync(); return api.emit("param", { key: "zoom", value: s.zoom }, "param"); }
      if (d.kind === "lens") {
        if (d.moved) { if (s.zoom < SEEN_AT) return; s.pan = Math.round(s.pan); api.sync(); return api.emit("param", { key: "pan", value: s.pan }, "param"); }
        if (s.zoom < SEEN_AT) { s._auto = true; lookAt(s, api, 100); api.sync(); return api.emit("param", { key: "zoom", value: s.zoom }, "param"); }
        return tapParticle(p, s, g);
      }
      if (d.kind === "tool") { if (!d.moved || (p.y < g.bin.y && p.x < g.card.x)) runTest(s, api, d.id); return; }
      if (d.kind === "bottle") { if (!d.moved || p.y < g.bin.y) puff(s, api, d.id); else if (p.y < g.belt.y) tell(s, { head: "Cho khí vào bình trước đã.", why: "Kéo bình khí lên phía bình thuỷ tinh, hoặc chạm vào nó." }, "bad"); return; }
      if (d.kind !== "thing") return;
      if (!d.moved) { if (s.item !== d.id) pickItem(s, api, d.id); return; }
      const to = targetAt(s, g, p);
      if (to === "none") return;
      if (to === "stand") { if (d.id !== JAR) pickItem(s, api, d.id); return; }
      if (to === "belt") { if (d.id !== JAR) putBack(s, api, d.id); return; }
      if (placedIn(s, d.id) === to) return;
      if (d.id === JAR) s._jarAt = { x: p.x, y: p.y };
      dropIn(s, api, d.id, to);
      if (d.id === JAR && s._jarGone) { Object.assign(s._jarGone, s._jarAt); s._home[JAR] = null; }
    },
  }),
  draw(ctx, s, view) {
    const f = fit(view), g = (s._g = geo(f, s));
    ctx.save();
    if (f.top > 0) { ctx.fillStyle = "#1a2148"; ctx.fillRect(0, 0, view.w, view.h); }
    ctx.translate(0, f.top); ctx.scale(f.k, f.k);
    if (f.top > 0) { ctx.beginPath(); ctx.rect(0, 0, g.w, g.h); ctx.clip(); }
    if (s._sized !== `${g.w}x${g.h}`) { s._sized = `${g.w}x${g.h}`; s._home = {}; } // another stage size: everything is simply there
    ctx.drawImage(layer("back", `${s.sky}`, g.w, g.h, c => backdrop(c, g, s.sky)), 0, 0, g.w, g.h);
    drawTabs(ctx, s, g);
    drawBelt(ctx, s, g);
    drawBins(ctx, s, g);
    drawTools(ctx, s, g);
    drawLens(ctx, s, g);
    drawStand(ctx, s, g);
    drawCard(ctx, s, g);
    drawSay(ctx, s, g);
    drawThings(ctx, s, g);
    const note = s.stage === 5 ? "Mỗi lần mở vòi vẽ thêm 3 hạt. Hạt khí thật ở xa nhau hơn nhiều." : ITEMS[s.item] && s.zoom >= SEEN_AT ? ITEMS[s.item].note : "";
    print(ctx, note || "Hình minh hoạ, không theo tỉ lệ thật.", g.w / 2, g.h - g.foot / 2, { size: g.small ? 8.6 : 12.5, weight: 500, color: "#c9d2ee", align: "center", max: g.w - 8, min: 7 });
    drawHint(ctx, s, g);
    drawParty(ctx, s, g);
    ctx.restore();
  },
});

/** Tap a particle: all of its kind light up and it says its name. */
function tapParticle(p, s, g) {
  const pic = ITEMS[s.item].phase === "gas" ? s._gas : picture(s.item);
  if (!pic) return;
  const cx = panX(pic, s.pan), x = (p.x - g.lens.x) / g.lens.r + cx, y = (p.y - g.lens.y) / g.lens.r;
  let best = null;
  pic.parts.forEach((q, i) => { const d = Math.hypot(q.x - x, q.y - y) - (q.atoms.length > 6 ? 0.12 : 0); if (d < 0.24 && d < (best?.d ?? 9)) best = { d, i, sub: q.sub }; });
  s._mark = best && { sub: best.sub, i: best.i, t: 0 };
}
