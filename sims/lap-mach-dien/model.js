// A model house wired on a grid of 5 x 4 terminals. Every part sits between two neighbouring terminals.
// Edge ids: "h-x-y" joins terminal (x, y) to (x+1, y); "v-x-y" joins (x, y) to (x, y+1).
// Wires, closed switches: ideal (0 Ω, terminals merged). Bulbs: fixed resistance; an unscrewed bulb is a break.
// Ammeter: nearly 0 Ω. Voltmeter: very large resistance. Battery boxes: + at the first terminal unless flipped.

export const COLS = 5;
export const ROWS = 4;
export const NODES = COLS * ROWS;
export const TYPES = ["wire", "battery", "switch", "bulb", "ammeter", "voltmeter"];
export const R_AMMETER = 1e-4; // Ω
export const R_VOLTMETER = 1e6; // Ω
export const R_BATTERY = 1e-6; // Ω, only so that batteries side by side share the current; invisible in the readings
const I_SHORT = 1e3; // A, a battery current that only a loop without any load can reach
const P_HALF = 2.5; // W, the power at which the drawn glow is half way to full

const P = (e, t, extra = {}) => ({ e, t, ...extra });
const W = (...edges) => edges.map(e => P(e, "wire"));
const copy = parts => parts.map(p => ({ ...p }));

export const initialState = () => ({
  parts: sortParts(copy(PRESETS.series)),
  task: "free",
  guess: "none", // what the other bulb does when one is unscrewed
  look: "real", // real | symbols
  charges: "current", // current (+ to −) | electrons (− to +)
  paint: "red",
  emf: 6, // V per battery box
  bulbR: 6, // Ω per bulb
  tool: "bulb", // the panel's part picker…
  from: 1, // …and its terminals, numbered 1 to 20 row by row
  to: 2,
});

// ---------- edges and terminals ----------
const EDGE = /^([hv])-(\d+)-(\d+)$/;
export function validEdge(e) {
  const m = typeof e === "string" && e.match(EDGE);
  if (!m) return false;
  const x = +m[2];
  const y = +m[3];
  return m[1] === "h" ? x < COLS - 1 && y < ROWS : x < COLS && y < ROWS - 1;
}
export function ends(e) {
  const [, o, xs, ys] = e.match(EDGE);
  const x = +xs;
  const y = +ys;
  return o === "h" ? [[x, y], [x + 1, y]] : [[x, y], [x, y + 1]];
}
export const nodeId = ([x, y]) => y * COLS + x;
export const allEdges = () => {
  const out = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS - 1; x++) out.push(`h-${x}-${y}`);
  for (let y = 0; y < ROWS - 1; y++) for (let x = 0; x < COLS; x++) out.push(`v-${x}-${y}`);
  return out;
};
/** The edge between two terminal numbers, or null when they are not neighbours. */
export function edgeBetween(a, b) {
  const [lo, hi] = a < b ? [a, b] : [b, a];
  if (!(lo >= 0 && hi < NODES)) return null;
  const x = lo % COLS;
  const y = Math.floor(lo / COLS);
  if (hi === lo + 1 && x < COLS - 1) return `h-${x}-${y}`;
  return hi === lo + COLS ? `v-${x}-${y}` : null;
}

// Row-major by the edge's midpoint, so labels Đ1, Đ2… do not depend on the order of placing.
const key = e => {
  const [[x1, y1], [x2, y2]] = ends(e);
  return (y1 + y2) * 100 + (x1 + x2);
};
export const sortParts = parts => [...parts].sort((a, b) => key(a.e) - key(b.e));

/** Untrusted parts array → clean, deduplicated, sorted list. */
export function sanitizeParts(list) {
  if (!Array.isArray(list)) return null;
  const seen = new Set();
  const out = [];
  for (const p of list.slice(0, 200)) {
    if (!p || typeof p !== "object" || !validEdge(p.e) || !TYPES.includes(p.t) || seen.has(p.e)) continue;
    seen.add(p.e);
    const clean = { e: p.e, t: p.t };
    if (p.t === "switch") clean.on = p.on === true;
    if (p.t === "battery") clean.flip = p.flip === true;
    if (p.t === "bulb" && p.out === true) clean.out = true;
    out.push(clean);
  }
  return sortParts(out);
}

const CHOICES = {
  task: ["free", "series1", "independent", "measure", "mixed"],
  guess: ["none", "off", "same", "brighter"],
  look: ["real", "symbols"],
  charges: ["current", "electrons"],
  paint: ["red", "teal", "blue", "plum"],
  tool: [...TYPES, "erase"],
};
const RANGES = { emf: [1.5, 9], bulbR: [2, 20] };

/** Untrusted host state → only known keys, with values the sim can really hold. */
export function sanitize(incoming, base) {
  const out = {};
  for (const [k, allowed] of Object.entries(CHOICES)) out[k] = allowed.includes(incoming[k]) ? incoming[k] : base[k];
  for (const [k, [lo, hi]] of Object.entries(RANGES)) out[k] = Number.isFinite(incoming[k]) ? Math.min(hi, Math.max(lo, incoming[k])) : base[k];
  for (const k of ["from", "to"]) out[k] = Number.isInteger(incoming[k]) && incoming[k] >= 1 && incoming[k] <= NODES ? incoming[k] : base[k];
  out.parts = sanitizeParts(incoming.parts) ?? base.parts;
  return out;
}

// ---------- what the learner can do ----------
const partAt = (s, e) => s.parts.find(p => p.e === e);
const fresh = (e, t) => P(e, t, t === "switch" ? { on: false } : t === "battery" ? { flip: false } : {});

/**
 * Put `tool` on edge e, or act on what is there: a switch opens or closes, a battery turns round, a bulb is
 * unscrewed or screwed back, a wire comes off. With no tool only the acting happens. Returns what happened, or null.
 */
export function tap(s, e, tool) {
  if (!validEdge(e)) return null;
  const i = s.parts.findIndex(p => p.e === e);
  const cur = s.parts[i];
  if (tool === "erase") {
    if (!cur) return null;
    s.parts.splice(i, 1);
    return { did: "remove", type: cur.t };
  }
  if (cur?.t === "switch") {
    cur.on = !cur.on;
    return { did: "toggle", type: "switch", closed: cur.on };
  }
  if (cur && (!tool || cur.t === tool)) {
    if (cur.t === "battery") {
      cur.flip = !cur.flip;
      return { did: "flip", type: "battery" };
    }
    if (cur.t === "bulb") {
      if (cur.out) delete cur.out;
      else cur.out = true;
      return { did: cur.out ? "unscrew" : "screw", type: "bulb" };
    }
    if (cur.t === "wire") {
      s.parts.splice(i, 1);
      return { did: "remove", type: "wire" };
    }
    return null;
  }
  if (!TYPES.includes(tool)) return null;
  return put(s, e, fresh(e, tool));
}

/** Put a part on edge e, replacing whatever was there. */
export function put(s, e, part) {
  if (!validEdge(e)) return null;
  s.parts = sortParts([...s.parts.filter(p => p.e !== e), { ...part, e }]);
  return { did: "place", type: part.t };
}

/** Carry a part from one edge to another. Two components swap places; a wire underneath is replaced. */
export function move(s, from, to) {
  const part = partAt(s, from);
  if (!part || !validEdge(to) || from === to) return null;
  const there = partAt(s, to);
  s.parts = s.parts.filter(p => p !== part && p !== there);
  if (there && there.t !== "wire") s.parts.push({ ...there, e: from });
  s.parts = sortParts([...s.parts, { ...part, e: to }]);
  return { did: "move", type: part.t };
}

/**
 * Cheapest way for a wire from terminal a to terminal b along the grid: few terminals, few corners, not through
 * terminals that other parts already use (that would connect them), and round components when there is a way.
 * Returns the terminals on the way, both ends included, or null.
 */
export function route(parts, a, b, blocked = []) {
  if (a === b || a < 0 || b < 0 || a >= NODES || b >= NODES) return null;
  const at = new Map(parts.map(p => [p.e, p.t]));
  const used = new Set(parts.flatMap(p => ends(p.e).map(nodeId)));
  const best = new Map([[`${a}|`, 0]]);
  const open = [{ n: a, dir: "", cost: 0, path: [a] }];
  while (open.length) {
    open.sort((p, q) => p.cost - q.cost);
    const cur = open.shift();
    if (cur.n === b) return cur.path;
    if (cur.cost > best.get(`${cur.n}|${cur.dir}`)) continue;
    for (const next of [cur.n - 1, cur.n + 1, cur.n - COLS, cur.n + COLS]) {
      const e = edgeBetween(cur.n, next);
      if (!e || cur.path.includes(next) || (blocked.includes(next) && next !== b)) continue;
      const there = at.get(e);
      const dir = e[0];
      const cost = cur.cost + (there && there !== "wire" ? 9 : 1) + (cur.dir && dir !== cur.dir ? 0.4 : 0) + (next !== b && used.has(next) ? 1.7 : 0);
      if (cost >= (best.get(`${next}|${dir}`) ?? Infinity)) continue;
      best.set(`${next}|${dir}`, cost);
      open.push({ n: next, dir, cost, path: [...cur.path, next] });
    }
  }
  return null;
}

/** The finger that is drawing a wire has reached terminal `to`: lengthen the path, or take it back. */
export function extend(parts, path, to) {
  const last = path.at(-1);
  if (to === last) return path;
  const i = path.indexOf(to);
  if (i >= 0) return path.slice(0, i + 1);
  if (edgeBetween(last, to)) return [...path, to];
  const more = route(parts, last, to, path.slice(0, -1));
  return more ? [...path, ...more.slice(1)] : path;
}

/** Edges along a path that still need a wire (components and wires on the way stay as they are). */
export function gapsOn(parts, path) {
  const have = new Set(parts.map(p => p.e));
  return path.slice(1).map((n, i) => edgeBetween(path[i], n)).filter(e => e && !have.has(e));
}

export function lay(s, path) {
  const edges = gapsOn(s.parts, path);
  if (edges.length) s.parts = sortParts([...s.parts, ...W(...edges)]);
  return edges;
}

// ---------- union–find ----------
function groups(parts, use) {
  const parent = new Map();
  const find = a => {
    while (parent.has(a) && parent.get(a) !== a) a = parent.get(a);
    return a;
  };
  for (const p of parts) {
    if (!use(p)) continue;
    const [a, b] = ends(p.e).map(nodeId);
    const ra = find(a);
    const rb = find(b);
    parent.set(ra, ra);
    parent.set(rb, rb);
    if (ra !== rb) parent.set(ra, rb);
  }
  return { find, same: (a, b) => find(a) === find(b) };
}
const isWire = p => p.t === "wire" || (p.t === "switch" && p.on);
const conducts = p => (p.t === "switch" ? p.on : !p.out);

// ---------- linear solve (Gaussian elimination, partial pivoting) ----------
function gauss(A, b) {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[best][c])) best = r;
    if (Math.abs(A[best][c]) < 1e-15) return null;
    [A[c], A[best]] = [A[best], A[c]];
    [b[c], b[best]] = [b[best], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      if (!f) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = b[r];
    for (let k = r + 1; k < n; k++) sum -= A[r][k] * x[k];
    x[r] = sum / A[r][r];
  }
  return x;
}

const names = parts => {
  const count = { bulb: 0, ammeter: 0, voltmeter: 0, battery: 0, switch: 0 };
  const prefix = { bulb: "Đ", ammeter: "A", voltmeter: "V", battery: "Pin ", switch: "K" };
  return parts.map(p => (p.t in count ? `${prefix[p.t]}${++count[p.t]}` : ""));
};

/** How strongly a bulb is drawn glowing, 0 to 1. Strictly rising with power, so brightness ranks like power. */
export const glow = power => (power > 0 ? 0.08 + (0.92 * power) / (power + P_HALF) : 0);

/** Moving charges, in terminal spacings per second: proportional to the current, up to 5 A. */
export const chargeSpeed = current => 0.9 * Math.min(5, Math.abs(current));

/**
 * Solve the circuit by nodal analysis (modified for the batteries).
 * Returns per-part results plus learner-facing errors and notes.
 * Each item's `flow` is the conventional current (A) from the first to the second terminal of its edge.
 */
export function solve(s) {
  const parts = s.parts;
  const label = names(parts);
  const emf = Math.max(0, s.emf);
  const R = Math.max(0.1, s.bulbR);
  const wire = groups(parts, isWire);
  const zero = groups(parts, p => isWire(p) || p.t === "ammeter");
  const errors = [];
  const faults = []; // the same errors as codes, for the view: { code, name, e }
  const notes = [];
  const items = parts.map((p, i) => ({ ...p, name: label[i], i: 0, u: 0, p: 0, value: 0, lit: false, level: 0, flow: 0 }));
  const pins = items.filter(p => p.t === "battery");
  const bulbs = items.filter(p => p.t === "bulb");
  const out = { items, bulbs, pins, errors, faults, notes, bypassed: [], short: false, total: 0, closed: false, lit: 0 };
  const wrong = (code, part, text) => {
    errors.push(text);
    faults.push({ code, name: part.name, e: part.e });
  };

  // short circuit: both poles of a battery joined through wires, closed switches or ammeters
  for (const b of pins) {
    const [a, c] = ends(b.e).map(nodeId);
    if (wire.same(a, c)) wrong("short", b, `Đoản mạch: hai cực của ${b.name.toLowerCase()} được nối thẳng với nhau bằng dây dẫn.`);
    else if (zero.same(a, c)) wrong("ammeter-short", b, `Ampe kế mắc song song với ${b.name.toLowerCase()}: gây đoản mạch.`);
    if (zero.same(a, c)) out.short = true;
  }
  // ammeter in parallel with a bulb or a voltmeter (it bypasses it), bulb bypassed by a wire
  for (const p of items) {
    if ((p.t !== "bulb" && p.t !== "voltmeter") || p.out) continue;
    const [a, c] = ends(p.e).map(nodeId);
    if (wire.same(a, c)) {
      if (p.t === "bulb") {
        notes.push(`Đèn ${p.name} bị nối tắt bằng dây dẫn nên không sáng.`);
        out.bypassed.push(p.name);
      }
    } else if (zero.same(a, c)) wrong(p.t === "bulb" ? "ammeter-parallel" : "ammeter-voltmeter", p, `Ampe kế mắc song song với ${p.t === "bulb" ? "đèn" : "vôn kế"} ${p.name}: phải mắc nối tiếp.`);
  }
  // voltmeter in series: it is the only way the current of some battery can close its loop, even with every
  // switch closed and every bulb screwed in, and it is not simply connected across that battery
  for (const v of items.filter(p => p.t === "voltmeter")) {
    const [va, vb] = ends(v.e).map(nodeId).map(zero.find);
    for (const b of pins) {
      const [ba, bb] = ends(b.e).map(nodeId);
      const withV = groups(parts, p => p.e !== b.e && conducts(p));
      const withoutV = groups(parts, p => p.e !== b.e && p.e !== v.e);
      const across = (va === zero.find(ba) && vb === zero.find(bb)) || (va === zero.find(bb) && vb === zero.find(ba));
      if (withV.same(ba, bb) && !withoutV.same(ba, bb) && !across) {
        wrong("voltmeter-series", v, `Vôn kế ${v.name} mắc nối tiếp: dòng điện gần như bằng 0. Vôn kế phải mắc song song với vật cần đo.`);
        break;
      }
    }
  }
  if (out.short) {
    markShort(parts, pins, items);
    return out;
  }

  // unknowns: one potential per merged node (wire group), one current per battery
  const index = new Map();
  for (const p of parts) for (const n of ends(p.e).map(nodeId)) {
    const r = wire.find(n);
    if (!index.has(r)) index.set(r, index.size);
  }
  const N = index.size;
  const M = pins.length;
  if (!N) return out;
  const A = Array.from({ length: N + M }, () => new Array(N + M).fill(0));
  const rhs = new Array(N + M).fill(0);
  const at = n => index.get(wire.find(n));
  // potentials are only defined up to a constant in each separate piece: tie one node of every piece to 0 V.
  // No current can leave a piece through a single node, so the readings do not change.
  const piece = groups(parts, conducts);
  const tied = new Set();
  for (const [n, k] of index) {
    if (tied.has(piece.find(n))) continue;
    tied.add(piece.find(n));
    A[k][k] += 1;
  }
  const G = { bulb: 1 / R, ammeter: 1 / R_AMMETER, voltmeter: 1 / R_VOLTMETER };
  for (const p of items) {
    const [a, c] = ends(p.e).map(nodeId).map(at);
    if (p.t in G && !p.out && a !== c) {
      const g = G[p.t];
      A[a][a] += g;
      A[c][c] += g;
      A[a][c] -= g;
      A[c][a] -= g;
    }
  }
  pins.forEach((b, j) => {
    let [plus, minus] = ends(b.e).map(nodeId).map(at);
    if (b.flip) [plus, minus] = [minus, plus];
    const row = N + j;
    // current j flows out of the + pole into the circuit
    A[plus][row] -= 1;
    A[minus][row] += 1;
    A[row][plus] = 1;
    A[row][minus] = -1;
    A[row][row] = R_BATTERY;
    rhs[row] = emf;
  });
  const x = gauss(A, rhs);
  if (!x || pins.some((_, j) => Math.abs(x[N + j]) > I_SHORT)) {
    out.short = true;
    wrong("batteries-loop", pins[0], "Đoản mạch: các pin nối thành vòng kín mà không có đèn nào trên đường đi.");
    markShort(parts, pins, items);
    return out;
  }
  const pRef = (emf * emf) / R; // one bulb on one battery
  for (const p of items) {
    const [a, c] = ends(p.e).map(nodeId).map(at);
    const du = x[a] - x[c];
    if (p.t === "bulb" && !p.out) {
      p.u = Math.abs(du);
      p.i = p.u / R;
      p.p = p.u * p.i;
      p.flow = du / R;
      p.lit = pRef > 0 && p.p > 0.01 * pRef;
      p.level = p.lit ? glow(p.p) : 0;
    } else if (p.t === "ammeter" && a !== c) {
      p.flow = du / R_AMMETER;
      p.value = Math.abs(p.flow);
    } else if (p.t === "voltmeter") {
      p.flow = du / R_VOLTMETER;
      p.value = Math.abs(du);
    }
  }
  pins.forEach((b, j) => {
    b.i = x[N + j];
    b.flow = b.flip ? b.i : -b.i; // inside the box the current climbs from − to +
  });
  wireFlow(items);
  out.total = Math.max(0, ...pins.map(b => Math.abs(b.i)));
  out.closed = out.total > 1e-3;
  out.lit = bulbs.filter(b => b.lit).length;
  return out;
}

/** Share the current among ideal wires as if each had the same tiny resistance (what is left when it goes to 0). */
function wireFlow(items) {
  const L = Array.from({ length: NODES }, (_, k) => Array.from({ length: NODES }, (_, j) => (k === j ? 1e-9 : 0)));
  const inflow = new Array(NODES).fill(0);
  for (const p of items) {
    const [a, c] = ends(p.e).map(nodeId);
    if (isWire(p)) {
      L[a][a]++;
      L[c][c]++;
      L[a][c]--;
      L[c][a]--;
    } else {
      inflow[a] -= p.flow;
      inflow[c] += p.flow;
    }
  }
  const v = gauss(L, inflow);
  for (const p of items) if (isWire(p)) {
    const [a, c] = ends(p.e).map(nodeId);
    p.flow = v[a] - v[c];
  }
}

/** Short circuit: mark the loop from + to − that has no load on it, so the view can show it glowing. */
function markShort(parts, pins, items) {
  const by = new Map(items.map(p => [p.e, p]));
  for (const b of pins) {
    let [plus, minus] = ends(b.e).map(nodeId);
    if (b.flip) [plus, minus] = [minus, plus];
    const from = new Map([[plus, null]]);
    const queue = [plus];
    while (queue.length && !from.has(minus)) {
      const n = queue.shift();
      for (const next of [n - 1, n + 1, n - COLS, n + COLS]) {
        const e = edgeBetween(n, next);
        const p = e && by.get(e);
        if (!p || p === b || from.has(next) || !(isWire(p) || p.t === "ammeter" || p.t === "battery")) continue;
        from.set(next, n);
        queue.push(next);
      }
    }
    if (!from.has(minus)) continue;
    b.hot = true;
    b.flow = b.flip ? I_SHORT : -I_SHORT;
    for (let n = minus; from.get(n) != null; n = from.get(n)) {
      const p = by.get(edgeBetween(from.get(n), n));
      p.hot = true;
      p.flow = from.get(n) < n ? I_SHORT : -I_SHORT;
    }
  }
}

// ---------- how the bulbs are connected ----------
const close = (a, b) => Math.abs(a - b) <= 0.01 * Math.max(Math.abs(a), Math.abs(b), 1e-9);
const isSeries = sol => sol.bulbs.length === 2 && sol.bulbs.every(b => b.lit) && close(sol.bulbs[0].i, sol.bulbs[1].i) && close(sol.total, sol.bulbs[0].i);
const isParallel = sol => sol.bulbs.length === 2 && sol.bulbs.every(b => b.lit) && close(sol.bulbs[0].u, sol.bulbs[1].u) && close(sol.total, sol.bulbs[0].i + sol.bulbs[1].i);

/** Two lit bulbs: "series" or "parallel"; anything else: "". */
export function arrangement(sol) {
  if (sol.errors.length) return "";
  return isSeries(sol) ? "series" : isParallel(sol) ? "parallel" : "";
}
const restored = s => ({ ...s, parts: s.parts.map(p => (p.t === "bulb" ? P(p.e, "bulb") : p)) });

/** One of two bulbs has just been unscrewed: how were they connected, and what does the other one do now? */
export function afterUnscrew(s, sol = solve(s)) {
  if (sol.bulbs.length !== 2 || sol.bulbs.filter(b => b.out).length !== 1) return null;
  const was = solve(restored(s));
  const kind = arrangement(was);
  if (!kind) return null;
  const other = sol.bulbs.find(b => !b.out);
  const before = was.bulbs.find(b => b.e === other.e);
  return { kind, outcome: !other.lit ? "off" : close(other.p, before.p) ? "same" : other.p > before.p ? "brighter" : "dimmer", other: other.name };
}

// ---------- tasks ----------
export const TASKS = [
  { value: "free", label: "Lắp tự do", short: "" },
  { value: "series1", label: "1. Thắp một đèn có công tắc", short: "Nhà tối rồi! Thắp một đèn bật tắt được bằng công tắc", tiny: "thắp một đèn có công tắc" },
  { value: "independent", label: "2. Tháo một bóng, bóng kia vẫn sáng", short: "Thắp hai đèn sao cho tháo một bóng, bóng kia vẫn sáng", tiny: "tháo một bóng, bóng kia vẫn sáng" },
  { value: "measure", label: "3. Đo dòng điện và hiệu điện thế", short: "Lắp thêm ampe kế và vôn kế để đo I và U của đèn", tiny: "đo I và U của đèn" },
  { value: "mixed", label: "4. Đọc sơ đồ, lắp đúng như thế", short: "Lắp ba đèn đúng như sơ đồ", tiny: "lắp ba đèn đúng như sơ đồ" },
];
export const taskNo = id => TASKS.findIndex(t => t.value === id);

/** Has the learner built what the current task asks for? */
export function taskMet(s, sol = solve(s)) {
  if (sol.errors.length || !sol.closed) return false;
  const bulbs = sol.bulbs;
  const allLit = bulbs.every(b => b.lit);
  switch (s.task) {
    case "series1": {
      if (bulbs.length !== 1 || !allLit) return false;
      // some closed switch must control the bulb
      return s.parts.some((p, i) => {
        if (p.t !== "switch" || !p.on) return false;
        const off = { ...s, parts: s.parts.map((q, j) => (j === i ? { ...q, on: false } : q)) };
        return !solve(off).bulbs[0].lit;
      });
    }
    case "series2":
      return isSeries(sol);
    case "parallel2":
      return isParallel(sol);
    case "independent": {
      // the proof is asked for, not only the circuit: one bulb is out and the other one shines as before
      const now = afterUnscrew(s, sol);
      return now?.kind === "parallel" && now.outcome === "same";
    }
    case "measure": {
      const meters = t => sol.items.filter(p => p.t === t && p.value > 1e-6);
      return bulbs.some(b => b.lit && meters("ammeter").some(a => close(a.value, b.i)) && meters("voltmeter").some(v => close(v.value, b.u)));
    }
    case "mixed": {
      if (bulbs.length !== 3 || !allLit) return false;
      return bulbs.some((main, k) => {
        const [b1, b2] = bulbs.filter((_, j) => j !== k);
        return close(main.i, b1.i + b2.i) && close(b1.u, b2.u) && close(sol.total, main.i);
      });
    }
    default:
      return false;
  }
}

/** Ready-made layouts for the preset buttons. */
export const PRESETS = {
  series: [
    P("h-1-3", "battery", { flip: false }), ...W("h-0-3", "v-0-2", "v-0-1", "v-0-0"), P("h-0-0", "bulb"), ...W("h-1-0", "v-2-0", "h-2-1"),
    P("h-3-1", "bulb"), ...W("v-4-1", "v-4-2"), P("h-3-3", "switch", { on: true }), ...W("h-2-3"),
  ],
  parallel: [
    P("h-1-3", "battery", { flip: false }), ...W("h-0-3", "v-0-2", "v-0-1", "v-0-0"), P("h-0-0", "bulb"), ...W("h-1-0", "h-2-0", "h-3-0", "v-4-0"),
    ...W("h-0-1", "h-1-1", "h-2-1"), P("h-3-1", "bulb"), ...W("v-4-1", "v-4-2"), P("h-3-3", "switch", { on: true }), ...W("h-2-3"),
  ],
};

/** What is already on the house when a mission starts. */
const STARTS = {
  series1: [P("h-1-3", "battery", { flip: false })],
  independent: [P("h-1-3", "battery", { flip: false }), P("h-0-0", "bulb"), P("h-3-1", "bulb")],
  measure: [
    P("h-1-3", "battery", { flip: false }), ...W("h-0-3", "v-0-2", "v-0-1", "v-0-0"), P("h-0-0", "bulb"), ...W("h-1-0", "v-2-0", "v-2-1"),
    P("v-2-2", "switch", { on: true }),
  ],
  mixed: [P("h-1-3", "battery", { flip: false })],
};
/** The circuit diagram the learner has to read in mission 4 (same grid, drawn with symbols). */
export const TARGET = sortParts([
  P("v-0-0", "battery", { flip: false }), P("h-0-0", "bulb"), P("v-1-0", "bulb"), ...W("h-1-0", "h-1-1"), P("v-2-0", "bulb"), ...W("h-0-1"),
]);

export function startTask(s, id) {
  s.task = CHOICES.task.includes(id) ? id : "free";
  s.guess = "none";
  if (STARTS[s.task]) s.parts = sortParts(copy(STARTS[s.task]));
}

// ---------- what is going on, in words ----------
const num = (v, d = 2) => String(Number(v.toFixed(d))).replace(".", ",");
const list = xs => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} và ${xs.at(-1)}`);

/** Terminals where exactly one part ends: that is where a circuit is still open. */
export function looseEnds(parts) {
  const count = new Array(NODES).fill(0);
  for (const p of parts) for (const n of ends(p.e).map(nodeId)) count[n]++;
  return count.flatMap((c, n) => (c === 1 ? [n] : []));
}

/**
 * Which wire would help next: from the piece with the battery to the nearest loose end of another piece, or across
 * the last gap of a loop that already holds a bulb. Never the two ends of one lone part. Returns a path or null.
 */
export function suggest(parts, loose = looseEnds(parts)) {
  const piece = groups(parts, () => true);
  const pin = parts.find(p => p.t === "battery");
  if (!pin || !parts.some(p => p.t === "bulb")) return null;
  const home = nodeId(ends(pin.e)[0]);
  const mine = loose.filter(n => piece.same(n, home));
  let others = loose.filter(n => !piece.same(n, home));
  if (!others.length) others = parts.some(p => p.t === "bulb" && piece.same(nodeId(ends(p.e)[0]), home)) ? mine : [];
  let best = null;
  for (const a of mine) for (const b of others) {
    const path = a === b ? null : route(parts, a, b);
    if (path && gapsOn(parts, path).length && (!best || path.length < best.length)) best = path;
  }
  return best;
}

/**
 * Plain-language diagnosis: { code, tone, head, why, loose, look }.
 * `loose` = terminals to point at, `look` = edges to point at.
 */
export function explain(s, sol = solve(s)) {
  const tie = text => text.replace(/(\d) ([VAWΩ])(?=[\s.,;:]|$)/g, "$1\u00a0$2"); // never a line break between a number and its unit
  const say = (code, tone, head, why, more = {}) => ({ code, tone, head: tie(head), why: tie(why), loose: [], look: [], ...more });
  const { bulbs, pins, faults } = sol;
  const fault = code => faults.find(f => f.code === code);
  const loose = looseEnds(s.parts);

  if (!s.parts.length) return say("empty", "info", "Ngôi nhà chưa có điện.", "Kéo pin và bóng đèn từ khay lên nhà, rồi kéo từ chốt này sang chốt kia để nối dây.");
  if (fault("ammeter-short")) return say("ammeter-short", "bad", "Đoản mạch qua ampe kế!", "Ampe kế gần như không có điện trở: nối thẳng vào hai cực pin thì dòng điện rất lớn, hỏng cả hai. Hãy mắc nối tiếp với đèn.");
  if (sol.short) return say("short", "bad", "Đoản mạch! Dòng điện không đi qua đèn.", "Dây đỏ rực nối thẳng hai cực pin: dòng điện rất lớn, pin và dây nóng, dễ cháy. Gỡ một đoạn dây đỏ. Không bao giờ thử với ổ cắm điện!");
  if (!pins.length) return say("no-battery", "info", "Chưa có pin nên chưa có dòng điện.", "Pin là nguồn điện của ngôi nhà. Kéo một hộp pin từ khay lên.");
  if (fault("ammeter-parallel")) return say("ammeter-parallel", "bad", `Ampe kế mắc song song: ${fault("ammeter-parallel").name} không sáng.`, "Dòng điện đi tắt qua ampe kế vì ampe kế gần như không có điện trở. Hãy mắc ampe kế nối tiếp với đèn.", { look: [fault("ammeter-parallel").e] });
  if (fault("ammeter-voltmeter")) return say("ammeter-voltmeter", "bad", "Ampe kế mắc song song với vôn kế.", "Dòng điện đi tắt qua ampe kế nên vôn kế chỉ 0. Mắc ampe kế nối tiếp với đèn, vôn kế song song với đèn.", { look: [fault("ammeter-voltmeter").e] });
  if (fault("voltmeter-series")) return say("voltmeter-series", "bad", "Vôn kế mắc nối tiếp: đèn không sáng.", "Vôn kế có điện trở rất lớn, gần như chặn hết dòng điện. Hãy nối hai chốt vôn kế vào hai đầu đèn.", { look: [fault("voltmeter-series").e] });

  if (!sol.closed) {
    const off = s.parts.filter(p => p.t === "switch" && !p.on);
    const out = bulbs.filter(b => b.out);
    const live = parts => { const t = solve({ ...s, parts }); return t.closed || t.short; };
    const closedAll = s.parts.map(p => (p.t === "switch" ? { ...p, on: true } : p));
    if (off.length && live(closedAll)) return say("switch-open", "info", "Công tắc đang mở: chưa có dòng điện.", "Mạch hở ở công tắc. Dòng điện chỉ chạy khi đường đi từ cực + về cực − khép kín. Chạm vào công tắc để đóng.", { look: off.map(p => p.e) });
    if (out.length && live(restored(s).parts)) return say("bulb-out", "info", `Đã tháo ${list(out.map(b => b.name))}: mạch hở, đèn tắt hết.`, "Đường đi bị đứt ở đui đèn nên dòng điện dừng ở mọi chỗ. Chạm vào bóng để lắp lại.", { look: out.map(b => b.e) });
    if (out.length && live(restored({ parts: closedAll }).parts)) return say("switch-open", "info", "Công tắc đang mở và có bóng đèn đã tháo.", "Đóng công tắc và lắp lại bóng thì dòng điện mới có đường đi.", { look: [...off, ...out].map(p => p.e) });
    if (!bulbs.length) return say("no-bulb", "info", "Chưa có bóng đèn nào.", "Kéo bóng đèn từ khay vào phòng cần sáng. Đừng nối thẳng hai cực pin bằng dây dẫn.");
    const opposed = pins.some(b => { const [a, c] = ends(b.e).map(nodeId); return groups(s.parts, p => p.e !== b.e && conducts(p) && p.t !== "voltmeter").same(a, c); });
    if (opposed && pins.length > 1) return say("opposed", "info", "Hai pin ngược cực nhau: không có dòng điện.", "Hai pin đẩy dòng điện về hai phía ngược nhau. Chạm vào một pin để đổi chiều.", { look: pins.map(p => p.e) });
    if (loose.length) return say("open", "info", "Mạch hở: chưa có đường đi trọn vòng.", "Chốt nhấp nháy là đầu chưa nối. Kéo từ chốt đó sang chốt cần nối, hoặc chạm lần lượt hai chốt.", { loose });
    return say("apart", "info", "Đèn chưa nằm chung một vòng với pin.", "Phải đi được một vòng từ cực + qua đèn rồi về cực − mà không bị đứt chỗ nào.");
  }

  const dark = bulbs.filter(b => !b.lit && !b.out && !sol.bypassed.includes(b.name));
  if (sol.bypassed.length) return say("bypassed", "warn", `${list(sol.bypassed)} bị nối tắt nên không sáng.`, "Dây dẫn nối liền hai đầu đèn, dòng điện đi theo dây chứ không qua đèn. Gỡ đoạn dây đó.", { look: bulbs.filter(b => sol.bypassed.includes(b.name)).map(b => b.e) });
  const I = `${num(sol.total)} A`;
  const out = bulbs.filter(b => b.out);
  if (out.length && sol.lit) {
    const lit = list(bulbs.filter(b => b.lit).map(b => b.name));
    return say("one-out", "good", `Đã tháo ${list(out.map(b => b.name))}, ${lit} vẫn sáng.`, `${lit} có đường đi riêng về pin nên không bị đứt. Chạm vào bóng đã tháo để lắp lại.`);
  }
  if (dark.length) {
    // a bulb whose two ends both reach the battery and still stays dark sits between equal potentials
    const level = dark.every(b => {
      const rest = groups(s.parts, p => p.e !== b.e && conducts(p));
      return ends(b.e).map(nodeId).every(n => pins.some(p => rest.same(n, nodeId(ends(p.e)[0]))));
    });
    return say("dark", "warn", `${list(dark.map(b => b.name))} không có dòng điện đi qua.`,
      level ? "Hiệu điện thế giữa hai đầu đèn bằng 0 nên không có gì đẩy dòng điện qua đèn." : "Hai đầu của đèn phải nối được với hai cực của pin.", { loose, look: dark.map(b => b.e) });
  }
  const kind = arrangement(sol);
  const [b1] = bulbs;
  if (kind === "series") return say("series", "good", `Hai đèn nối tiếp: cùng dòng điện ${I}.`, `Hai đèn chia nhau ${num(b1.u * 2)} V, mỗi đèn chỉ được ${num(b1.u)} V nên sáng yếu.`);
  if (kind === "parallel") return say("parallel", "good", `Hai đèn song song: mỗi đèn đủ ${num(b1.u)} V.`, `Mỗi đèn có dòng điện ${num(b1.i)} A, pin phải cấp tổng cộng ${I}.`);
  if (bulbs.length === 1) return say("one", "good", `Mạch kín, đèn sáng! I = ${I}.`, "Dòng điện đi một vòng: từ cực + của pin, qua đèn, rồi về cực −.");
  if (!bulbs.length) return say("no-bulb", "info", "Chưa có bóng đèn nào.", "Kéo bóng đèn từ khay vào phòng cần sáng.");
  const top = Math.max(...bulbs.map(b => b.p));
  const best = bulbs.filter(b => close(b.p, top));
  return best.length === bulbs.length
    ? say("many", "good", `${bulbs.length} đèn sáng như nhau, I qua pin là ${I}.`, `Mỗi đèn có dòng điện ${num(b1.i)} A và hiệu điện thế ${num(b1.u)} V.`)
    : say("many", "good", `${list(best.map(b => b.name))} sáng nhất: dòng điện lớn nhất, ${num(best[0].i)} A.`, `Các đèn giống nhau: dòng điện qua đèn càng lớn thì đèn càng sáng. I qua pin là ${I}.`);
}
