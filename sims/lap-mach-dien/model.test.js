import test from "node:test";
import assert from "node:assert/strict";
import {
  COLS, NODES, TASKS, PRESETS, TARGET, initialState, solve, taskMet, tap, put, move, sanitizeParts, sanitize, sortParts,
  allEdges, ends, nodeId, edgeBetween, route, extend, lay, gapsOn, looseEnds, suggest, startTask, arrangement, afterUnscrew, explain, glow, chargeSpeed,
} from "./model.js";

const near = (a, b, rel = 1e-3) => assert.ok(Math.abs(a - b) <= rel * Math.max(Math.abs(b), 1e-9), `${a} ≠ ${b}`);
const W = e => ({ e, t: "wire" });
const B = e => ({ e, t: "bulb" });
const pin = (e, flip = false) => ({ e, t: "battery", flip });
const make = (parts, extra = {}) => ({ ...initialState(), emf: 3, bulbR: 6, parts: sortParts(parts.map(p => ({ ...p }))), ...extra });

// pin on the left edge, + at the top: (0,0)–(0,1)
const SERIES = [pin("v-0-0"), B("h-0-0"), B("h-1-0"), W("v-2-0"), W("h-0-1"), W("h-1-1")];
const PARALLEL = [pin("v-0-0"), W("h-0-0"), W("h-0-1"), B("v-1-0"), W("h-1-0"), W("h-1-1"), B("v-2-0")];
const MIXED = [pin("v-0-0"), B("h-0-0"), B("v-1-0"), W("h-1-0"), W("h-1-1"), B("v-2-0"), W("h-0-1")];

test("series: I = E / (R₁ + R₂), voltages add up", () => {
  const sol = solve(make(SERIES));
  near(sol.total, 3 / 12);
  for (const b of sol.bulbs) {
    near(b.i, 0.25);
    near(b.u, 1.5);
  }
  assert.equal(sol.errors.length, 0);
  assert.equal(sol.lit, 2);
});

test("parallel: same voltage on each bulb, currents add up", () => {
  const sol = solve(make(PARALLEL));
  near(sol.total, 1);
  for (const b of sol.bulbs) {
    near(b.u, 3);
    near(b.i, 0.5);
  }
});

test("mixed network: one bulb in series with two in parallel (nodal analysis)", () => {
  const sol = solve(make(MIXED));
  near(sol.total, 3 / 9); // R = 6 + 6/2 = 9 Ω
  const [main, ...branch] = [...sol.bulbs].sort((a, b) => b.p - a.p);
  near(main.i, 1 / 3);
  near(main.u, 2);
  for (const b of branch) {
    near(b.i, 1 / 6);
    near(b.u, 1);
  }
  // brightness ordering: the series bulb gets 4× the power of each parallel bulb
  near(main.p, 4 * branch[0].p);
  assert.ok(main.level > branch[0].level);
  // two pins in series double the current
  const two = solve(make([pin("v-0-0"), pin("v-0-1"), B("h-0-0"), W("v-1-0"), W("v-1-1"), W("h-0-2")]));
  near(two.total, 1); // 6 V over 6 Ω
  // a reversed pin cancels
  const off = solve(make([pin("v-0-0"), pin("v-0-1", true), B("h-0-0"), W("v-1-0"), W("v-1-1"), W("h-0-2")]));
  near(off.total + 1, 1);
  assert.equal(off.lit, 0);
});

test("brighter bulbs in parallel than in series", () => {
  assert.ok(solve(make(PARALLEL)).bulbs[0].p > solve(make(SERIES)).bulbs[0].p);
});

test("an open switch breaks the current; tapping it closes the circuit", () => {
  const s = make([...SERIES.filter(p => p.e !== "v-2-0"), { e: "v-2-0", t: "switch", on: false }]);
  const open = solve(s);
  assert.ok(open.total < 1e-9);
  assert.equal(open.closed, false);
  assert.equal(open.lit, 0);
  assert.deepEqual(tap(s, "v-2-0", "bulb"), { did: "toggle", type: "switch", closed: true });
  near(solve(s).total, 0.25);
});

test("short circuit: a wire across the pin", () => {
  const sol = solve(make([...SERIES, W("v-1-0")])); // wire from (1,0) to (1,1) bypasses bulb 2 only
  assert.equal(sol.short, false);
  assert.ok(sol.notes.some(n => n.includes("nối tắt")));
  near(sol.total, 0.5);
  const short = solve(make([pin("v-0-0"), W("h-0-0"), W("v-1-0"), W("h-0-1"), B("h-1-0"), W("v-2-0"), W("h-1-1")]));
  assert.equal(short.short, true);
  assert.ok(short.errors[0].startsWith("Đoản mạch"));
  assert.equal(short.lit, 0);
});

test("ammeter in parallel is detected, in series it reads the current", () => {
  const good = solve(make([...SERIES.filter(p => p.e !== "v-2-0"), { e: "v-2-0", t: "ammeter" }]));
  assert.equal(good.errors.length, 0);
  near(good.items.find(p => p.t === "ammeter").value, 0.25);
  // ammeter across bulb 2: it bypasses the bulb
  const bad = solve(make([...SERIES, { e: "v-1-0", t: "ammeter" }]));
  assert.ok(bad.errors.some(e => e.startsWith("Ampe kế mắc song song với đèn")));
  assert.equal(bad.bulbs.filter(b => b.lit).length, 1);
  // ammeter straight across the pin
  const worse = solve(make([pin("v-0-0"), { e: "v-1-0", t: "ammeter" }, W("h-0-0"), W("h-0-1")]));
  assert.equal(worse.short, true);
  assert.ok(worse.errors.some(e => e.startsWith("Ampe kế mắc song song với pin")));
});

test("voltmeter in series is detected; across a bulb it reads its voltage", () => {
  const good = solve(make([...SERIES, { e: "v-1-0", t: "voltmeter" }])); // across... (1,0)-(1,1): bulb 2 + wires
  assert.equal(good.errors.length, 0);
  near(good.items.find(p => p.t === "voltmeter").value, 1.5);
  const bad = solve(make([...SERIES.filter(p => p.e !== "v-2-0"), { e: "v-2-0", t: "voltmeter" }]));
  assert.ok(bad.errors.some(e => e.startsWith("Vôn kế")));
  assert.equal(bad.lit, 0);
  near(bad.items.find(p => p.t === "voltmeter").value, 3, 1e-4); // it reads the whole source voltage
  // a voltmeter straight across the pin is a correct use
  const across = solve(make([pin("v-0-0"), W("h-0-0"), W("h-0-1"), { e: "v-1-0", t: "voltmeter" }]));
  assert.equal(across.errors.length, 0);
  near(across.items.find(p => p.t === "voltmeter").value, 3);
});

// one lamp with a switch, an ammeter in the loop and a voltmeter across the lamp (the first version started with it)
const METERS = [
  W("v-0-0"), pin("v-0-1"), { e: "h-0-0", t: "switch", on: true }, { e: "h-1-0", t: "ammeter" }, W("h-2-0"), B("v-3-0"), W("v-3-1"),
  W("h-0-2"), W("h-1-2"), W("h-2-2"), W("h-3-0"), { e: "v-4-0", t: "voltmeter" }, W("h-3-1"),
];
test("metered circuit: closed, the meters read the bulb's current and voltage", () => {
  const s = make(METERS, { task: "series1" });
  const sol = solve(s);
  assert.equal(sol.errors.length, 0);
  near(sol.total, 0.5);
  near(sol.items.find(p => p.t === "ammeter").value, 0.5);
  near(sol.items.find(p => p.t === "voltmeter").value, 3);
  assert.ok(taskMet(s));
  assert.ok(taskMet({ ...s, task: "measure" }));
});

test("tasks recognise the requested circuits", () => {
  assert.ok(taskMet(make(PRESETS.series, { task: "series2" })));
  assert.ok(!taskMet(make(PRESETS.series, { task: "parallel2" })));
  assert.ok(taskMet(make(PRESETS.parallel, { task: "parallel2" })));
  assert.ok(!taskMet(make(PRESETS.parallel, { task: "series2" })));
  assert.ok(taskMet(make(MIXED, { task: "mixed" })));
  assert.ok(!taskMet(make(SERIES, { task: "series1" }))); // two bulbs and no switch
});

test("tap places, replaces, flips and erases", () => {
  const s = make([]);
  assert.equal(tap(s, "h-0-0", "bulb").did, "place");
  assert.equal(tap(s, "h-0-0", "ammeter").did, "place");
  assert.equal(s.parts[0].t, "ammeter");
  tap(s, "v-0-0", "battery");
  assert.equal(tap(s, "v-0-0", "battery").did, "flip");
  assert.equal(s.parts.find(p => p.e === "v-0-0").flip, true);
  assert.equal(tap(s, "h-0-0", "erase").did, "remove");
  assert.equal(tap(s, "h-9-0", "wire"), null);
});

test("sanitize keeps only valid, unique parts", () => {
  const out = sanitizeParts([
    { e: "h-0-0", t: "bulb" },
    { e: "h-0-0", t: "wire" },
    { e: "h-5-0", t: "wire" }, // off the grid
    { e: "v-0-3", t: "wire" }, // off the grid
    { e: "v-1-1", t: "laser" },
    { e: "v-1-1", t: "switch", on: "yes", evil: 1 },
    null,
    "x",
  ]);
  assert.deepEqual(out, [{ e: "h-0-0", t: "bulb" }, { e: "v-1-1", t: "switch", on: false }]);
  assert.equal(sanitizeParts("nope"), null);
});

// ---------- the house: first picture, missions, unscrewing ----------
const at = (s, e) => s.parts.find(p => p.e === e);
const pinH = pin("h-1-3");
const LEFT = [W("h-0-3"), W("v-0-2"), W("v-0-1")];

test("first picture: two lamps in series on 6 V, no mission done yet", () => {
  const s = initialState();
  const sol = solve(s);
  assert.equal(arrangement(sol), "series");
  near(sol.total, 6 / 12);
  for (const b of sol.bulbs) near(b.p, 3 * 0.5);
  for (const t of TASKS) assert.equal(taskMet({ ...s, task: t.value }, sol), false);
  s.parts[0].out = true; // the presets are copied, never handed out
  assert.equal(initialState().parts[0].out, undefined);
});

test("unscrewing one bulb: in series the other goes dark, in parallel it shines as before", () => {
  for (const [name, outcome] of [["series", "off"], ["parallel", "same"]]) {
    for (const e of ["h-0-0", "h-3-1"]) {
      const s = make(PRESETS[name]);
      const before = solve(s);
      assert.deepEqual(tap(s, e, null), { did: "unscrew", type: "bulb" });
      const after = solve(s);
      assert.deepEqual(afterUnscrew(s, after), { kind: name, outcome, other: e === "h-0-0" ? "Đ2" : "Đ1" });
      assert.equal(after.lit, name === "series" ? 0 : 1);
      if (name === "parallel") near(after.total, before.total / 2);
      assert.deepEqual(tap(s, e, null), { did: "screw", type: "bulb" });
      near(solve(s).total, before.total);
    }
  }
  assert.equal(afterUnscrew(make(PRESETS.series)), null); // nothing is out
  assert.equal(afterUnscrew(make([pinH, { ...B("h-0-0"), out: true }])), null); // there is no other bulb
});

test("brightness ranks exactly like power", () => {
  let last = 0;
  for (let p = 0.01; p < 60; p *= 1.3) { assert.ok(glow(p) > last && glow(p) < 1); last = glow(p); }
  assert.equal(glow(0), 0);
  const sol = solve(make(MIXED));
  for (const a of sol.bulbs) for (const b of sol.bulbs) if (Math.abs(a.p - b.p) > 1e-9) assert.equal(Math.sign(a.level - b.level), Math.sign(a.p - b.p));
  // more volts, more light; a larger resistance on the same battery, less light
  assert.ok(solve(make(PARALLEL, { emf: 6 })).bulbs[0].level > solve(make(PARALLEL)).bulbs[0].level);
  assert.ok(solve(make(PARALLEL, { bulbR: 12 })).bulbs[0].level < solve(make(PARALLEL)).bulbs[0].level);
});

test("P = U·I on every bulb, over the whole range of the sliders", () => {
  for (const emf of [1.5, 6, 9]) for (const bulbR of [2, 6, 20]) {
    const sol = solve(make(MIXED, { emf, bulbR }));
    near(sol.total, emf / (1.5 * bulbR));
    for (const b of sol.bulbs) { near(b.p, b.u * b.i); near(b.u, b.i * bulbR); assert.ok(b.lit); }
  }
});

test("moving charges: speed proportional to current, and no current is lost at any terminal", () => {
  near(chargeSpeed(1), 2 * chargeSpeed(0.5));
  near(chargeSpeed(-0.7), chargeSpeed(0.7));
  assert.equal(chargeSpeed(50), chargeSpeed(5));
  assert.equal(chargeSpeed(0), 0);
  for (const parts of [PRESETS.series, PRESETS.parallel, MIXED, METERS, [...MIXED, W("v-0-1"), W("h-0-2"), W("v-1-1")]]) {
    const net = new Array(NODES).fill(0);
    for (const it of solve(make(parts)).items) { const [a, b] = ends(it.e).map(nodeId); net[a] -= it.flow; net[b] += it.flow; }
    for (const x of net) assert.ok(Math.abs(x) < 1e-6, `${x}`);
  }
});

test("conventional current leaves the + pole and comes back to the − pole", () => {
  const s = make([pinH, ...LEFT, B("h-0-1"), W("h-1-1"), W("v-2-1"), W("v-2-2")]); // + on the left
  const flow = e => solve(s).items.find(p => p.e === e).flow;
  near(flow("h-0-3"), -0.5); // from terminal (1,3) towards (0,3), away from +
  near(flow("h-0-1"), 0.5);
  near(flow("h-1-3"), -0.5); // inside the battery from − to +
  tap(s, "h-1-3", null); // turn the battery round
  near(flow("h-0-3"), 0.5);
  near(solve(s).bulbs[0].i, 0.5); // the lamp does not mind
});

test("short circuit: the loop from + to − is marked, lamps get nothing", () => {
  const s = make([pinH, W("v-1-2"), W("h-1-2"), W("v-2-2"), W("h-2-2"), B("v-3-1"), W("h-2-1"), W("v-2-1")]);
  const sol = solve(s);
  assert.ok(sol.short);
  assert.deepEqual(sol.items.filter(p => p.hot).map(p => p.e).sort(), ["h-1-2", "h-1-3", "v-1-2", "v-2-2"]);
  assert.equal(sol.lit, 0);
  assert.equal(explain(s, sol).code, "short");
  assert.match(explain(s, sol).why, /ổ cắm điện/);
  tap(s, "h-1-2", null); // taking off one glowing wire ends it
  assert.equal(solve(s).short, false);
});

test("batteries: side by side they share, back to back they cancel, head to tail in a bare loop they short", () => {
  const side = solve(make([pinH, W("v-1-2"), pin("h-1-2"), W("v-2-2"), W("v-1-1"), B("h-1-1"), W("v-2-1")]));
  near(side.bulbs[0].u, 3);
  near(side.pins[0].i, 0.25);
  near(side.pins[1].i, 0.25);
  const loop = solve(make([pinH, W("v-1-2"), pin("h-1-2", true), W("v-2-2")]));
  assert.ok(loop.short);
  assert.equal(loop.faults[0].code, "batteries-loop");
  const s = make([pinH, ...LEFT, B("h-0-1"), pin("h-1-1"), W("v-2-1"), W("v-2-2")]);
  assert.equal(explain(s).code, "opposed");
  tap(s, "h-1-1", null);
  near(solve(s).total, 1); // now 6 V over 6 Ω
});

test("a voltmeter that bridges an unscrewed bulb or an open switch is not blamed for the dark", () => {
  const s = make(METERS);
  tap(s, "v-3-0", null);
  assert.equal(solve(s).errors.length, 0);
  assert.equal(explain(s).code, "bulb-out");
  near(solve(s).items.find(p => p.t === "voltmeter").value, 3, 1e-4);
  const k = make([...METERS.filter(p => p.e !== "v-3-0" && p.e !== "v-4-0"), B("v-3-0"), { e: "h-1-1", t: "voltmeter" }].map(p => (p.t === "switch" ? { ...p, on: false } : p)));
  assert.equal(explain(k).code, "switch-open");
});

test("explain: each situation gets its own diagnosis, in words", () => {
  const loop = [...LEFT, W("v-2-1"), W("v-2-2")];
  const cases = {
    empty: [],
    "no-battery": [B("h-0-0")],
    "no-bulb": [pinH],
    open: [pinH, ...LEFT, B("h-0-1")],
    apart: [pinH, W("v-1-2"), W("v-2-2"), { e: "h-1-2", t: "voltmeter" }, B("h-0-0"), B("h-0-1"), W("v-0-0"), W("v-1-0")],
    "switch-open": [pinH, ...loop, B("h-0-1"), { e: "h-1-1", t: "switch", on: false }],
    "bulb-out": [pinH, ...loop, { ...B("h-0-1"), out: true }, B("h-1-1")],
    "ammeter-short": [pinH, W("v-1-2"), W("v-2-2"), { e: "h-1-2", t: "ammeter" }],
    "ammeter-parallel": [pinH, ...loop, B("h-0-1"), B("h-1-1"), W("v-0-0"), { e: "h-0-0", t: "ammeter" }, W("v-1-0")],
    "voltmeter-series": [pinH, ...loop, B("h-0-1"), { e: "h-1-1", t: "voltmeter" }],
    bypassed: [pinH, ...loop, B("h-0-1"), B("h-1-1"), W("v-0-0"), W("h-0-0"), W("v-1-0")],
    one: [pinH, ...loop, B("h-0-1"), W("h-1-1")],
    series: PRESETS.series,
    parallel: PRESETS.parallel,
    "one-out": PRESETS.parallel.map((p, i) => (p.e === "h-0-0" ? { ...p, out: true } : p)),
    dark: PRESETS.parallel.filter(p => p.e !== "h-0-1"),
    many: MIXED,
  };
  for (const [code, parts] of Object.entries(cases)) {
    const r = explain(make(parts));
    assert.equal(r.code, code);
    assert.ok(r.head.length > 5 && r.why.length > 10);
    assert.ok(!/undefined|NaN|\d\.\d/.test(r.head + r.why), r.head + r.why);
  }
  assert.match(explain(make(PRESETS.series)).head, /0,25/);
  assert.match(explain(make(MIXED)).head, /^Đ\d sáng nhất/);
});

test("a balanced bridge lamp is explained by equal potentials, not by a loose end", () => {
  const s = make([
    pinH, ...LEFT, W("h-2-3"), W("h-3-3"), W("v-4-2"), W("h-3-2"), W("v-3-1"),
    B("h-0-2"), W("h-1-2"), B("h-2-2"), // one way across: 6 Ω, then 6 Ω
    B("h-0-1"), W("h-1-1"), B("h-2-1"), // the other way: the same
    B("v-1-1"), // the bridge between the two middles
  ]);
  const r = explain(s);
  assert.equal(r.code, "dark");
  assert.match(r.why, /bằng 0/);
});

test("open circuit: loose ends point at the gap", () => {
  const parts = sortParts([pinH, ...LEFT, B("h-0-1")]);
  assert.deepEqual(looseEnds(parts), [nodeId([1, 1]), nodeId([2, 3])]);
  assert.deepEqual(explain(make(parts)).loose, looseEnds(parts));
  assert.deepEqual(looseEnds(PRESETS.series), []);
  // the ghost finger closes the gap of this loop…
  const path = suggest(parts);
  assert.deepEqual([path[0], path.at(-1)].sort((a, b) => a - b), looseEnds(parts));
  // …and never joins the two ends of a lone bulb or of a lone battery
  const lone = suggest(sortParts([pinH, B("h-0-0")]));
  assert.ok(lone[0] >= 15 && lone.at(-1) < 5);
  assert.equal(suggest([pinH]), null);
  assert.equal(suggest([B("h-0-0")]), null);
});

// ---------- wiring by hand ----------
test("neighbouring terminals have an edge, others do not", () => {
  for (const e of allEdges()) { const [a, b] = ends(e).map(nodeId); assert.equal(edgeBetween(a, b), e); assert.equal(edgeBetween(b, a), e); }
  assert.equal(allEdges().length, 31);
  assert.equal(edgeBetween(COLS - 1, COLS), null); // end of one row, start of the next
  assert.equal(edgeBetween(0, 0), null);
  assert.equal(edgeBetween(-1, 0), null);
  assert.equal(edgeBetween(NODES - 1, NODES), null);
});

test("drawing a wire: it follows the finger, takes back, and goes round corners", () => {
  let path = [0];
  for (const n of [1, 2, 7]) path = extend([], path, n);
  assert.deepEqual(path, [0, 1, 2, 7]);
  assert.deepEqual(extend([], path, 1), [0, 1]); // back again
  assert.deepEqual(extend([], path, 7), path);
  const jump = extend([], [0], 12); // a finger that moves fast skips terminals
  assert.equal(jump.length, 5);
  assert.equal(jump.at(-1), 12);
  const s = make([B("h-1-0")]);
  assert.deepEqual(lay(s, [0, 1, 2, 3]), ["h-0-0", "h-2-0"]); // a component on the way stays, wires join both its ends
  assert.equal(at(s, "h-1-0").t, "bulb");
  assert.deepEqual(gapsOn(s.parts, [0, 1, 2, 3]), []);
});

test("automatic wiring avoids components and terminals in use when it can", () => {
  const parts = [B("h-1-1")];
  const path = route(parts, nodeId([0, 1]), nodeId([3, 1]));
  assert.ok(!path.includes(nodeId([1, 1])) && !path.includes(nodeId([2, 1])));
  assert.equal(route(parts, 3, 3), null);
  assert.equal(route(parts, -1, 3), null);
  assert.deepEqual(route([], 0, 3), [0, 1, 2, 3]); // straight when nothing is in the way
});

test("moving a part: free place, onto a wire, swapping with another part", () => {
  const s = make([pinH, B("h-0-0"), W("h-1-0"), { e: "h-2-0", t: "switch", on: true }]);
  assert.equal(move(s, "h-0-0", "h-1-0").did, "move");
  assert.equal(at(s, "h-1-0").t, "bulb");
  assert.equal(at(s, "h-0-0"), undefined);
  move(s, "h-1-0", "h-2-0");
  assert.equal(at(s, "h-2-0").t, "bulb");
  assert.equal(at(s, "h-1-0").on, true); // the switch keeps its position
  assert.equal(move(s, "h-2-0", "h-9-9"), null);
  assert.equal(move(s, "v-0-0", "h-0-0"), null);
  assert.equal(put(s, "nope", { t: "wire" }), null);
  assert.equal(s.parts.length, 3);
});

// ---------- missions ----------
test("every mission starts unfinished, with its battery on the house", () => {
  for (const { value } of TASKS.slice(1)) {
    const s = initialState();
    startTask(s, value);
    assert.equal(s.task, value);
    assert.equal(taskMet(s), false);
    assert.ok(s.parts.some(p => p.t === "battery"));
  }
  const s = initialState();
  startTask(s, "hack");
  assert.equal(s.task, "free");
});

test("mission 1 needs a closed switch that really controls the only lamp", () => {
  const ok = [pinH, ...LEFT, B("h-0-1"), { e: "h-1-1", t: "switch", on: true }, W("v-2-1"), W("v-2-2")];
  assert.ok(taskMet(make(ok, { task: "series1" })));
  assert.ok(!taskMet(make(ok.map(p => (p.t === "switch" ? { ...p, on: false } : p)), { task: "series1" })));
  assert.ok(!taskMet(make(ok.map(p => (p.t === "switch" ? W(p.e) : p)), { task: "series1" })));
  // a switch beside the circuit controls nothing
  assert.ok(!taskMet(make([...ok.map(p => (p.t === "switch" ? W(p.e) : p)), { e: "h-3-0", t: "switch", on: true }], { task: "series1" })));
});

test("mission 2 asks for the proof: one bulb out, the other one still lit", () => {
  const out = name => PRESETS[name].map(p => (p.e === "h-0-0" ? { ...p, out: true } : p));
  assert.ok(taskMet(make(out("parallel"), { task: "independent" })));
  assert.ok(!taskMet(make(PRESETS.parallel, { task: "independent" })));
  assert.ok(!taskMet(make(out("series"), { task: "independent" })));
  // one lamp alone beside an unconnected, unscrewed bulb is no proof
  assert.ok(!taskMet(make([pinH, ...LEFT, B("h-0-1"), W("h-1-1"), W("v-2-1"), W("v-2-2"), { ...B("h-3-0"), out: true }], { task: "independent" })));
});

test("mission 3 needs both meters, each connected the right way", () => {
  const lamp = [pinH, ...LEFT, W("v-0-0"), B("h-0-0"), W("v-2-0"), W("v-2-1"), W("v-2-2")];
  const A = { e: "h-1-0", t: "ammeter" };
  const V = [{ e: "h-0-1", t: "voltmeter" }, W("v-1-0")];
  assert.ok(taskMet(make([...lamp, A, ...V], { task: "measure" })));
  assert.ok(!taskMet(make([...lamp, A], { task: "measure" })));
  assert.ok(!taskMet(make([...lamp, W("h-1-0"), ...V], { task: "measure" })));
  assert.ok(!taskMet(make([...lamp, { e: "h-1-0", t: "voltmeter" }, { e: "h-0-1", t: "ammeter" }, W("v-1-0")], { task: "measure" }))); // the meters swapped
});

test("mission 4: the diagram on the card is itself a solution, other lamp circuits are not", () => {
  assert.ok(taskMet(make(TARGET, { task: "mixed" })));
  const sol = solve(make(TARGET));
  assert.equal(explain(make(TARGET), sol).code, "many");
  assert.ok(!taskMet(make(PRESETS.parallel, { task: "mixed" })));
  assert.ok(!taskMet(make([...PARALLEL, W("h-2-0"), W("h-2-1"), B("v-3-0")], { task: "mixed" }))); // three in parallel
  assert.ok(!taskMet(make([pin("v-0-0"), B("h-0-0"), B("h-1-0"), B("v-2-0"), W("h-0-1"), W("h-1-1")], { task: "mixed" }))); // three in series
});

test("forged state: only known keys with possible values survive", () => {
  const base = initialState();
  const bad = {
    emf: 1e9, bulbR: -5, task: "hack", guess: 7, look: null, charges: "<b>", paint: "__proto__", tool: "laser", from: 99, to: 2.5,
    parts: [{ e: "h-0-0", t: "bulb", out: "yes" }, { e: "h-1-0", t: "bulb", out: true, p: 1e9 }, { e: "__proto__", t: "wire" }, { e: { x: 1 }, t: "wire" }, 7],
    evil: 1, _won: { series1: true },
  };
  const out = sanitize(bad, base);
  assert.deepEqual(Object.keys(out).sort(), Object.keys(base).sort());
  assert.equal(out.emf, 9);
  assert.equal(out.bulbR, 2);
  for (const k of ["task", "guess", "look", "charges", "paint", "tool", "from", "to"]) assert.equal(out[k], base[k]);
  assert.deepEqual(out.parts, [{ e: "h-0-0", t: "bulb" }, { e: "h-1-0", t: "bulb", out: true }]);
  for (const parts of [null, "x", 5, {}, { length: 9 }]) assert.deepEqual(sanitize({ parts }, base).parts, base.parts);
  assert.equal(sanitize({ emf: NaN, bulbR: "6" }, base).emf, base.emf);
});

test("every pile of parts can be solved and explained without falling over", () => {
  let seed = 7;
  const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  const types = ["wire", "wire", "battery", "switch", "bulb", "bulb", "ammeter", "voltmeter"];
  for (let k = 0; k < 1500; k++) {
    const parts = sanitizeParts(allEdges().filter(() => rnd(10) < 6).map(e => ({ e, t: types[rnd(types.length)], on: rnd(3) > 0, flip: rnd(2) > 0, out: rnd(6) === 0 })));
    const s = make(parts, { emf: 9, bulbR: 2, task: TASKS[rnd(TASKS.length)].value });
    const sol = solve(s);
    for (const p of sol.items) for (const v of [p.i, p.u, p.p, p.value, p.level, p.flow]) assert.ok(Number.isFinite(v));
    assert.ok(Number.isFinite(sol.total));
    assert.ok(explain(s, sol).head);
    taskMet(s, sol);
    suggest(parts);
    if (!sol.short) for (const b of sol.bulbs) assert.ok(b.i <= sol.pins.length * 9 / 2 + 1e-6);
  }
});

test("pieces without a battery are solved too: a ring of ammeters reads 0, whatever the bulbs' resistance", () => {
  const ring = [{ e: "h-3-2", t: "ammeter" }, { e: "v-3-2", t: "ammeter" }, { e: "v-4-2", t: "wire" }, { e: "h-3-3", t: "wire" }];
  const lamp = [{ e: "h-0-0", t: "battery", flip: false }, { e: "v-0-0", t: "wire" }, { e: "h-0-1", t: "bulb" }, { e: "v-1-0", t: "wire" }];
  for (let bulbR = 2; bulbR <= 20; bulbR++) {
    const alone = solve({ ...initialState(), parts: sortParts(ring), bulbR });
    assert.ok(!alone.short && alone.total === 0, `alone, ${bulbR} Ω`);
    // next to a working circuit it changes nothing there
    const both = solve({ ...initialState(), parts: sortParts([...ring, ...lamp]), bulbR });
    assert.ok(Math.abs(both.total - 6 / bulbR) < 1e-3, `beside a lamp, ${bulbR} Ω`);
    for (const a of both.items.filter(p => p.t === "ammeter")) assert.ok(Math.abs(a.value) < 1e-6);
  }
});
