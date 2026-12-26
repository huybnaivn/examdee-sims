import test from "node:test";
import assert from "node:assert/strict";
import * as m from "./model.js";
import {
  ATOMS, SUBSTANCES, HCO3, ITEMS, ORDER, JAR, BINS, STAGES, ORDERS, GASES, MAX_PUFFS, PER_PUFF, SEEN_AT, U, GAS, JAR_BOX,
  initialState, sanitize, classify, classOf, fits, itemsOf, stageItems, stageOf, placedIn, isRight, sort, score, claims, verdict, jarVerdict, jarFits, jarParts, jarCount,
  chooseStage, lift, toBelt, redo, probe, look, judge, burn, guessedRight, coach, picture, jarPicture, panX, shareAt, flyGas, reaction, heatCurve, heatWords, magnetPull, magnetWords,
} from "./model.js";

// The classification the textbook gives for each thing, typed in independently of the model.
const TABLE = {
  khongkhi: "dong-nhat", vang: "kim-loai", dongthau: "dong-nhat", nuoc: "hop-chat", nuockhoang: "dong-nhat",
  nuocbien: "dong-nhat", nuoccat: "khong-dong-nhat", sua: "khong-dong-nhat", nuocduong: "dong-nhat", catsat: "khong-dong-nhat",
  dong: "kim-loai", oxygen: "phi-kim", nuocda: "hop-chat", dakho: "hop-chat", muoi: "hop-chat", duong: "hop-chat",
  sat: "kim-loai", luuhuynh: "phi-kim", tron: "khong-dong-nhat", nung: "hop-chat",
};
const PURE = ["kim-loai", "phi-kim", "hop-chat"];
const mixed = id => TABLE[id].includes("dong-nhat");
const lottery = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const close = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ""} ${a} ≠ ${b}`);

/** Atoms of each element in the drawn picture, per substance. */
const census = parts => {
  const out = {};
  for (const p of parts) { out[p.sub] ??= {}; for (const [el] of p.atoms) out[p.sub][el] = (out[p.sub][el] ?? 0) + 1; }
  return out;
};
const atomsOf = parts => parts.flatMap(p => p.atoms.map(([el, dx, dy]) => ({ el, p, x: p.x + (dx * Math.cos(p.rot) - dy * Math.sin(p.rot)) * U, y: p.y + (dx * Math.sin(p.rot) + dy * Math.cos(p.rot)) * U })));

// ---------- classes ----------
test("classification table for every thing", () => {
  assert.deepEqual([...ORDER].sort(), Object.keys(TABLE).sort());
  for (const id of ORDER) assert.equal(classify(id), TABLE[id], id);
  assert.deepEqual([...new Set(Object.values(TABLE))].sort(), [...PURE, "dong-nhat", "khong-dong-nhat"].sort());
});

test("one kind of particle is not one kind of atom: O₂, O₃, S₈ are elements, H₂O is a compound, air a mixture", () => {
  assert.equal(classOf(["O2"]), "phi-kim");
  assert.equal(classOf(["S8"]), "phi-kim");
  assert.equal(classOf(["H2O"]), "hop-chat");
  assert.equal(classOf(["N2", "O2"]), "dong-nhat");
  assert.equal(classOf(["Cu", "Zn"]), "dong-nhat"); // an alloy is not a pure metal
  assert.equal(classOf(["Fe", "S8"], true), "khong-dong-nhat"); // mixed only
  assert.equal(classOf(["FeS"]), "hop-chat"); // reacted
});

test("every thing has exactly one right drawer in its shipment, and pure/mixture agree with the finer classes", () => {
  for (const id of ORDER) {
    const stage = STAGES[ITEMS[id].stage - 1];
    assert.equal(stage.bins.filter(b => fits(TABLE[id], b)).length, 1, id);
    assert.equal(fits(TABLE[id], "tinh-khiet"), PURE.includes(TABLE[id]), id);
    assert.equal(fits(TABLE[id], "hon-hop"), mixed(id), id);
  }
  for (const stage of STAGES) for (const b of stage.bins) assert.ok(BINS.some(q => q.id === b));
});

test("the owners' claims are marked true or false correctly", () => {
  const honest = ["vang", "nuoc", "nuocbien", "nuocduong", "dong", "muoi", "sat"];
  for (const id of ORDER) assert.equal(ITEMS[id].honest, honest.includes(id), id);
});

// ---------- particle pictures ----------
test("elements: the picture holds atoms of one element only", () => {
  for (const id of ORDER.filter(i => ["kim-loai", "phi-kim"].includes(TABLE[i]))) {
    assert.equal(new Set(picture(id).parts.flatMap(p => p.atoms.map(a => a[0]))).size, 1, id);
    assert.equal(ITEMS[id].parts.length, 1);
  }
  for (const id of ["vang", "dong", "sat"]) for (const p of picture(id).parts) assert.equal(p.atoms.length, 1, "a metal is drawn as single atoms");
  for (const p of picture("oxygen").parts) assert.equal(p.atoms.length, 2);
  for (const p of picture("luuhuynh").parts) assert.equal(p.atoms.length, 8);
});

test("compounds: one substance, several elements, in the fixed ratio of the formula", () => {
  for (const id of ORDER.filter(i => TABLE[i] === "hop-chat")) {
    const [sub] = ITEMS[id].parts;
    const counts = census(picture(id).parts);
    assert.deepEqual(Object.keys(counts), [sub], id);
    assert.ok(Object.keys(counts[sub]).length >= 2, id);
    if (SUBSTANCES[sub].simple) { assert.deepEqual(Object.keys(counts[sub]).sort(), Object.keys(SUBSTANCES[sub].atoms).sort()); continue; }
    const units = Object.entries(SUBSTANCES[sub].atoms).map(([el, n]) => counts[sub][el] / n);
    for (const u of units) assert.equal(u, units[0], `${id}: ${JSON.stringify(counts[sub])}`);
  }
  const salt = census(picture("muoi").parts).NaCl;
  assert.equal(salt.Na, salt.Cl);
  const ice = census(picture("nuocda").parts).H2O;
  assert.equal(ice.H, 2 * ice.O);
});

test("mixtures: several substances, each keeping its own formula", () => {
  for (const id of ORDER.filter(mixed)) {
    const c = census(picture(id).parts);
    assert.deepEqual(Object.keys(c).sort(), [...ITEMS[id].parts].sort(), id);
    for (const sub of ITEMS[id].parts.filter(p => !SUBSTANCES[p].simple)) {
      const units = Object.entries(SUBSTANCES[sub].atoms).map(([el, n]) => c[sub][el] / n);
      for (const u of units) assert.equal(u, units[0], `${id}: ${sub} ${JSON.stringify(c[sub])}`);
    }
  }
});

test("molecular substances: every drawn particle is one whole molecule", () => {
  for (const id of ORDER) for (const p of picture(id).parts) {
    const sub = SUBSTANCES[p.sub];
    if (sub.simple || sub.ions || sub.net) continue;
    assert.equal(p.atoms.length, Object.values(sub.atoms).reduce((a, b) => a + b), `${id}: ${p.sub}`);
  }
});

test("the drawn sea water is below saturation (26,4 % salt by mass at 20 °C)", () => {
  const parts = picture("nuocbien").parts;
  const salt = parts.filter(p => p.sub === "NaCl").length / 2, water = parts.filter(p => p.sub === "H2O").length; // one unit = two ions
  const massFraction = (salt * 58.44) / (salt * 58.44 + water * 18.015);
  assert.ok(massFraction > 0.035 && massFraction < 0.264, `${massFraction}`); // more than real (3,5 %), as the note under the lens says
});

test("dry air: 78 N₂, 21 O₂ and 1 Ar in every 100 particles; brass about 70 % Cu", () => {
  const air = picture("khongkhi").parts;
  const n = sub => air.filter(p => p.sub === sub).length;
  assert.deepEqual([air.length, n("N2"), n("O2"), n("Ar")], [100, 78, 21, 1]);
  assert.ok(air.filter(p => p.sub === "Ar").every(p => p.atoms.length === 1)); // a noble gas: single atoms
  const brass = picture("dongthau").parts;
  close(brass.filter(p => p.sub === "Cu").length / brass.length, 0.7, 0.01);
});

test("shapes: water bent at 104,5°, carbon dioxide straight, pairs for N₂ and O₂", () => {
  const [o, a, b] = SUBSTANCES.H2O.shape;
  const angle = Math.acos(((a[1] - o[1]) * (b[1] - o[1]) + (a[2] - o[2]) * (b[2] - o[2])) / (Math.hypot(a[1], a[2]) * Math.hypot(b[1], b[2]))) * (180 / Math.PI);
  close(angle, 104.5, 0.01);
  assert.deepEqual([o[0], a[0], b[0]], ["O", "H", "H"]);
  const co2 = SUBSTANCES.CO2.shape;
  assert.ok(co2.every(q => q[2] === 0));
  const at = el => co2.filter(q => q[0] === el).map(q => q[1]);
  assert.deepEqual(at("C"), [0]);
  assert.equal(at("O")[0], -at("O")[1]);
  for (const s of ["N2", "O2"]) assert.equal(new Set(SUBSTANCES[s].shape.map(q => q[0])).size, 1);
  assert.deepEqual(census([{ sub: "x", atoms: HCO3 }]).x, { C: 1, O: 3, H: 1 });
  assert.deepEqual(census([{ sub: "x", atoms: SUBSTANCES.S8.shape }]).x, { S: 8 });
});

test("salt and iron sulfide are lattices without molecules: every nearest neighbour is the other kind", () => {
  for (const [id, step] of [["muoi", (ATOMS.Na.r + ATOMS.Cl.r) * U], ["nung", (ATOMS.Fe.r + ATOMS.S.r) * U]]) {
    const parts = picture(id).parts;
    let pairs = 0;
    for (const a of parts) {
      assert.equal(a.atoms.length, 1);
      for (const b of parts) if (a !== b && Math.hypot(a.x - b.x, a.y - b.y) < step * 1.01) { pairs++; assert.notEqual(a.atoms[0][0], b.atoms[0][0]); }
    }
    assert.ok(pairs > parts.length * 3);
  }
  for (const p of picture("muoi").parts) assert.equal(p.charge, p.atoms[0][0] === "Na" ? "⁺" : "⁻");
  // sand: one endless net, four O around every Si inside a grain, never a loose SiO₂
  const sand = picture("nuoccat").parts.filter(p => p.sub === "SiO2");
  const si = sand.filter(p => p.atoms[0][0] === "Si"), o = sand.filter(p => p.atoms[0][0] === "O");
  const near = p => o.filter(q => Math.hypot(p.x - q.x, p.y - q.y) < (ATOMS.Si.r + ATOMS.O.r) * U).length;
  assert.ok(si.filter(p => near(p) === 4).length > si.length / 2);
  assert.equal(o.length, 2 * si.length);
});

test("dissolved ions are neutral together: Na⁺ with Cl⁻, one Ca²⁺ with two HCO₃⁻", () => {
  const sea = picture("nuocbien").parts.filter(p => p.sub === "NaCl");
  assert.equal(sea.filter(p => p.charge === "⁺").length, sea.filter(p => p.charge === "⁻").length);
  const spring = picture("nuockhoang").parts.filter(p => p.sub === "khoang");
  assert.equal(spring.filter(p => p.atoms.length === 5).length, 2 * spring.filter(p => p.atoms[0][0] === "Ca").length);
});

test("homogeneous: every substance is met wherever the lens looks, in much the same share", () => {
  for (const id of ORDER.filter(i => TABLE[i] === "dong-nhat")) {
    const parts = ITEMS[id].parts, shares = [];
    for (let pan = 0; pan <= 100; pan += 2) {
      const s = shareAt(id, pan), total = parts.reduce((n, p) => n + s[p], 0);
      for (const p of parts) assert.ok(s[p] > 0, `${id} at ${pan}: no ${p}`);
      shares.push(s[parts[0]] / total);
    }
    assert.ok(Math.max(...shares) - Math.min(...shares) < 0.25, `${id}: ${Math.min(...shares)}…${Math.max(...shares)}`);
  }
});

test("heterogeneous: some places are mostly one substance, others mostly the other", () => {
  for (const id of ORDER.filter(i => TABLE[i] === "khong-dong-nhat")) {
    const [a, b] = ITEMS[id].parts, shares = [];
    for (let pan = 0; pan <= 100; pan += 2) { const s = shareAt(id, pan); shares.push(s[a] / (s[a] + s[b])); }
    assert.ok(Math.max(...shares) - Math.min(...shares) > 0.45, `${id}: ${Math.min(...shares)}…${Math.max(...shares)}`);
  }
  assert.ok([...Array(101).keys()].some(pan => shareAt("nuoccat", pan).SiO2 === 0), "somewhere only water, as the text says");
});

test("solids are ordered and dense, liquids close, gases far apart; nothing overlaps", () => {
  const spacing = id => { // mean distance to the nearest neighbour
    const parts = picture(id).parts;
    return parts.reduce((n, a) => n + Math.min(...parts.filter(b => b !== a).map(b => Math.hypot(a.x - b.x, a.y - b.y))), 0) / parts.length;
  };
  assert.ok(spacing("khongkhi") > 1.4 * spacing("nuoc"));
  assert.ok(spacing("oxygen") > 1.4 * spacing("nuoc"));
  for (const id of ORDER) {
    const pic = picture(id);
    assert.deepEqual(pic.parts, picture(id).parts);
    const all = atomsOf(pic.parts);
    for (const p of all) {
      assert.ok(ATOMS[p.el], p.el);
      assert.ok(Number.isFinite(p.x + p.y) && p.x > -0.3 && p.x < pic.W + 0.3 && Math.abs(p.y) < pic.H / 2 + 0.35, `${id}: ${p.x} ${p.y}`);
    }
    // atoms of different particles may touch but hardly run into each other (a net or lattice is one body)
    if (pic.parts[0].move === "gas") continue;
    for (const a of all) for (const b of all) {
      if (a.p === b.p || (a.p.atoms.length === 1 && b.p.atoms.length === 1 && a.p.sub === b.p.sub)) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < 0.4) assert.ok(d > 0.6 * (ATOMS[a.el].r + ATOMS[b.el].r) * U, `${id}: ${a.el} on ${b.el}, ${(d / U).toFixed(2)}`);
    }
  }
  // metals: rows of touching atoms, always the same distance
  const gold = picture("vang").parts, d0 = 2 * ATOMS.Au.r * U;
  for (const a of gold) close(Math.min(...gold.filter(b => b !== a).map(b => Math.hypot(a.x - b.x, a.y - b.y))), d0, 0.002);
});

test("ice is drawn more open than water: it floats", () => {
  const water = picture("nuoc"), ice = picture("nuocda");
  const inside = pic => pic.parts.filter(p => p.x > 1 && p.x < 5 && Math.abs(p.y) < 0.9).length;
  assert.ok(inside(ice) < inside(water));
});

test("the lens always stays on the sheet", () => {
  for (const id of ORDER) for (const pan of [-5, 0, 50, 100, 300]) { const pic = picture(id), x = panX(pic, pan); assert.ok(x >= 1 && x <= pic.W - 1); }
  assert.equal(panX(jarPicture({ n2: 1, o2: 0, co2: 0 }), 80), JAR_BOX.W / 2);
});

// ---------- iron and sulfur ----------
test("heating iron with sulfur keeps every atom: 192 Fe and 192 S before and after", () => {
  const count = (id, el) => picture(id).parts.flatMap(p => p.atoms).filter(a => a[0] === el).length;
  for (const id of ["tron", "nung"]) for (const el of ["Fe", "S"]) assert.equal(count(id, el), 192, `${id} ${el}`);
  const moves = reaction();
  assert.equal(moves.length, 384);
  const after = atomsOf(picture("nung").parts);
  const key = q => `${q.el}${q.x.toFixed(4)},${q.y.toFixed(4)}`;
  assert.deepEqual(moves.map(a => key({ el: a.el, x: a.x1, y: a.y1 })).sort(), after.map(key).sort());
  for (const id of ["tron", "nung"]) assert.ok(ITEMS[id].note.includes("192"), "the number on screen is the number drawn");
});

test("the magnet: takes iron, takes iron out of a mixture, leaves everything else, also the compound", () => {
  const want = { sat: "all", catsat: "part", tron: "part" };
  for (const id of ORDER) {
    assert.equal(magnetPull(id), want[id] ?? "none", id);
    const w = magnetWords(id);
    assert.equal(/không hút/.test(w.head), magnetPull(id) === "none", id);
  }
  assert.match(magnetWords("tron").head, /để lại lưu huỳnh/);
  assert.match(magnetWords("catsat").head, /để lại cát/);
});

// ---------- heat ----------
test("real melting and boiling temperatures at 1 atm", () => {
  const T = { vang: 1064, dong: 1085, sat: 1538, muoi: 801, luuhuynh: 115, nuocda: 0, dakho: -78.5, oxygen: -183, nuoc: 100, nuoccat: 100 };
  for (const [id, t] of Object.entries(T)) { const c = heatCurve(id); assert.equal(c.from, t, id); assert.equal(c.to, t, id); assert.ok(c.flat); }
  const brass = heatCurve("dongthau");
  assert.deepEqual([brass.from, brass.to, brass.flat], [915, 955, false]);
});

test("sea water starts to boil a little above 100 °C and keeps rising", () => {
  const c = heatCurve("nuocbien");
  close(c.from, 100.6, 0.05);
  assert.ok(c.to > 102 && c.to < 103.5, `${c.to}`);
  close(m.brineRise(6.7), 8.7, 0.1); // saturated brine boils at about 108,7 °C
  close(m.brineRise(0.05), 2 * 0.512 * 0.05, 0.008); // dilute limit: two ions per unit
  close(m.sugarRise(2.92), 1.8, 0.1); // 50 % sugar
  close(m.sugarRise(0.1), 0.0512, 0.001);
  assert.ok(heatCurve("nuocduong").from > 100 && heatCurve("nuocduong").to > heatCurve("nuocduong").from + 0.3);
});

test("mineral water shows no difference on this thermometer, the residue does", () => {
  const c = heatCurve("nuockhoang");
  assert.ok(c.from > 100 && c.to < 100.05 && c.flat);
  assert.ok(c.left);
  assert.match(heatWords("nuockhoang").head, /còn lại/);
});

test("liquid air boils between nitrogen (−195,8 °C) and oxygen (−183,0 °C), and warms as nitrogen leaves first", () => {
  close(m.airBoil(1), -195.8, 0.1);
  close(m.airBoil(0), -183, 0.1);
  close(m.airBoil(0.79), -194.3, 0.4); // bubble point of air
  let last = 0.7901;
  for (let f = 0; f <= 0.95; f += 0.05) { const x = m.airLeft(f); assert.ok(x < last && x > 0, `${f}: ${x}`); last = x; }
  const c = heatCurve("khongkhi");
  assert.ok(c.to > c.from + 3 && c.to < -183);
});

test("curves never go backwards, stay on the chart, and are flat exactly while a pure substance changes state", () => {
  for (const id of ORDER) {
    const c = heatCurve(id);
    if (!c) { assert.ok(heatWords(id).head && heatWords(id).why, id); continue; }
    let last = -Infinity;
    for (let i = 0; i <= 200; i++) {
      const T = c.T(i / 200);
      assert.ok(T >= last - 1e-6 && T >= c.range[0] && T <= c.range[1], `${id} ${i} ${T}`);
      last = T;
    }
    const mid = c.T((c.begin + c.stop) / 2);
    assert.equal(Math.abs(mid - c.from) < 0.05, c.flat || mid - c.from < 0.05, id);
  }
});

test("what the heat test says follows from the curve and agrees with the true class", () => {
  for (const id of ORDER) {
    const w = heatWords(id), c = heatCurve(id);
    if (w.verdict === "none") { assert.equal(c, null); continue; }
    assert.equal(w.verdict === "mixed", mixed(id), id);
    if (c.flat) assert.doesNotMatch(w.head, /→/); else {
      const [, a, b] = w.head.match(/: (\S+) → (\S+) °C/);
      assert.notEqual(a, b, `${id}: a rise must be visible in the printed numbers`);
    }
    if (w.verdict === "pure") assert.match(w.head, /đứng yên/);
    assert.doesNotMatch(w.head + w.why, /undefined|NaN|-\d/);
  }
});

// ---------- words ----------
test("feedback for every thing in every drawer: right exactly when it fits, and always a reason", () => {
  for (const id of ORDER) for (const bin of BINS.map(b => b.id)) {
    const v = verdict(id, bin);
    assert.equal(v.ok, fits(TABLE[id], bin), `${id} ${bin}`);
    assert.ok(v.why.length > 30, `${id} ${bin}`);
    assert.doesNotMatch(v.head + v.why, /undefined|NaN|null/);
    if (v.ok) continue;
    assert.doesNotMatch(v.head, /sai/i);
    // the reason names what is really in the lens
    const facts = [...ITEMS[id].parts.map(p => SUBSTANCES[p].name), ...ITEMS[id].parts.flatMap(m.elementsOf)];
    assert.ok(facts.some(f => v.why.includes(f)), `${id} ${bin}: ${v.why}`);
  }
});

test("the reason for a right drop names the class it was put in", () => {
  const word = { "kim-loai": /đơn chất kim loại/i, "phi-kim": /phi kim/, "hop-chat": /hợp chất/, "dong-nhat": /hỗn hợp/i, "khong-dong-nhat": /không đồng nhất/ };
  for (const id of ORDER) {
    const stage = ITEMS[id].stage;
    if (stage === 1) assert.match(ITEMS[id].why, mixed(id) ? /hỗn hợp/ : /chất tinh khiết/, id);
    else assert.match(ITEMS[id].why, word[TABLE[id]], id);
  }
  for (const id of ["nuocbien", "nuocduong"]) assert.match(ITEMS[id].why, /hỗn hợp đồng nhất/);
});

// ---------- playing ----------
const solve = (s, no) => {
  chooseStage(s, no);
  let last;
  if (no === 4) { lift(s, "tron"); burn(s); }
  for (const id of stageItems(no)) last = sort(s, id, STAGES[no - 1].bins.find(b => fits(TABLE[id], b)));
  return last;
};

test("start: one thing is already under the lens, nothing is sorted or cleared", () => {
  const s = initialState();
  assert.deepEqual(score(s), { total: 5, placed: 0, right: 0, done: false });
  assert.equal(s.item, "khongkhi");
  assert.deepEqual(s.cleared, []);
  assert.deepEqual(sanitize(s, initialState()), s);
});

test("placing, scoring, moving a wrong one", () => {
  const s = initialState();
  assert.equal(sort(s, "khongkhi", "tinh-khiet").ok, false);
  assert.equal(placedIn(s, "khongkhi"), "tinh-khiet"); // it stays there, marked
  assert.equal(isRight(s, "khongkhi"), false);
  assert.equal(s.item, "none");
  assert.equal(sort(s, "khongkhi", "tinh-khiet"), null); // no change
  assert.equal(s.miss[1], 1);
  assert.equal(sort(s, "khongkhi", "hon-hop").ok, true);
  assert.deepEqual(score(s), { total: 5, placed: 1, right: 1, done: false });
  assert.equal(lift(s, "khongkhi"), true); // back to the stand
  assert.equal(score(s).placed, 0);
  toBelt(s, "khongkhi");
  assert.equal(s.item, "none");
});

test("each shipment is cleared when everything is right, once, and not before", () => {
  const s = initialState();
  for (const no of [1, 2, 3, 4]) {
    chooseStage(s, no);
    const ids = stageItems(no);
    if (no === 4) { lift(s, "tron"); assert.ok(burn(s)); }
    ids.forEach((id, k) => {
      const right = STAGES[no - 1].bins.find(b => fits(TABLE[id], b)), wrong = STAGES[no - 1].bins.find(b => b !== right);
      if (k === ids.length - 1) { const w = sort(s, id, wrong); assert.equal(w.done || w.fresh, false); assert.equal(score(s).placed, ids.length); } // all placed, one wrong
      const r = sort(s, id, right);
      assert.equal(r.done, k === ids.length - 1, id);
      assert.equal(r.fresh, k === ids.length - 1, id);
    });
    assert.ok(coach(s).next);
    // taking one out and putting it back does not clear it again
    lift(s, ids[0]);
    assert.equal(score(s).done, false);
    const again = sort(s, ids[0], STAGES[no - 1].bins.find(b => fits(TABLE[ids[0]], b)));
    assert.deepEqual([again.done, again.fresh], [true, false]);
  }
  assert.deepEqual(s.cleared, [1, 2, 3, 4]);
});

test("shipment 4 cannot be finished without heating the mixture", () => {
  const s = initialState();
  chooseStage(s, 4);
  assert.deepEqual(itemsOf(s), ["sat", "luuhuynh", "tron"]);
  assert.equal(sort(s, "nung", "hop-chat"), null);
  for (const id of itemsOf(s)) sort(s, id, TABLE[id]);
  assert.deepEqual([score(s).right, score(s).done], [3, false]);
  assert.match(coach(s).sub, /nung/);
  assert.equal(burn(s), false); // the mixture has to be on the stand
  lift(s, "tron");
  assert.equal(burn(s), true);
  assert.equal(s.item, "nung");
  assert.equal(burn(s), false);
  assert.equal(sort(s, "nung", "hop-chat").done, false);
  assert.equal(sort(s, "tron", "khong-dong-nhat").fresh, true);
});

test("guessing about the claim: only before looking or testing", () => {
  const s = initialState();
  assert.equal(judge(s, "khongkhi", true), false); // already under the lens at the start
  lift(s, "dongthau");
  assert.equal(coach(s).judge, true);
  assert.equal(judge(s, "dongthau", true), true);
  assert.equal(guessedRight(s, "dongthau"), false);
  assert.equal(judge(s, "dongthau", false), true); // may still change
  assert.equal(guessedRight(s, "dongthau"), true);
  assert.equal(look(s, SEEN_AT - 1), false);
  assert.equal(look(s, SEEN_AT), true);
  assert.equal(look(s, 100), false); // reported once
  assert.equal(judge(s, "dongthau", true), false);
  lift(s, "vang");
  probe(s, "nhiet");
  assert.equal(judge(s, "vang", true), false);
  assert.deepEqual(claims(s), { answered: 1, right: 1 });
  assert.equal(guessedRight(s, "vang"), null);
});

test("the gas workshop: three orders, and a mixture that must not hold a compound", () => {
  const s = initialState();
  chooseStage(s, 5);
  const fill = (n2, o2, co2) => Object.assign(s, { n2, o2, co2 });
  assert.equal(sort(s, JAR, "phi-kim").ok, false); // empty jar
  assert.equal(s.miss[5], undefined); // and that is not a wrong drop
  fill(1, 1, 0);
  assert.equal(sort(s, JAR, "hop-chat").ok, false); // N₂ mixed with O₂ is no compound
  assert.equal(jarCount(s), 2 * PER_PUFF); // the jar comes back as it was
  fill(0, 2, 0);
  assert.equal(sort(s, JAR, "phi-kim").ok, true);
  assert.equal(jarCount(s), 0);
  fill(0, 0, 1);
  assert.equal(sort(s, JAR, "phi-kim").ok, false);
  assert.equal(sort(s, JAR, "hop-chat").ok, true);
  fill(0, 1, 1);
  const v = sort(s, JAR, "dong-nhat");
  assert.equal(v.ok, false);
  assert.match(v.why, /CO₂ là hợp chất/);
  fill(2, 1, 0);
  const done = sort(s, JAR, "dong-nhat");
  assert.deepEqual([done.ok, done.done, done.fresh], [true, true, true]);
  assert.deepEqual(s.made, { "phi-kim": [0, 2, 0], "hop-chat": [0, 0, 1], "dong-nhat": [2, 1, 0] });
});

test("every possible jar against every order: accepted exactly when it should be, with a true reason", () => {
  for (let a = 0; a <= MAX_PUFFS; a++) for (let b = 0; b <= MAX_PUFFS; b++) for (let c = 0; c <= MAX_PUFFS; c++) {
    const jar = { n2: a, o2: b, co2: c }, parts = jarParts(jar);
    const count = census(jarPicture(jar).parts);
    assert.deepEqual([count.N2?.N ?? 0, count.O2?.O ?? 0, count.CO2?.C ?? 0, count.CO2?.O ?? 0], [2 * PER_PUFF * a, 2 * PER_PUFF * b, PER_PUFF * c, 2 * PER_PUFF * c]);
    for (const bin of Object.keys(ORDERS)) {
      const want = bin === "phi-kim" ? c === 0 && (a > 0) !== (b > 0) : bin === "hop-chat" ? c > 0 && a + b === 0 : a > 0 && b > 0 && c === 0;
      const v = jarVerdict(parts, bin);
      assert.equal(v.ok, want, JSON.stringify([jar, bin]));
      assert.equal(jarFits(parts, bin), want);
      assert.doesNotMatch(v.why, /undefined/);
      if (/Đúng là hỗn hợp/.test(v.why)) assert.ok(parts.length > 1 && c > 0);
    }
  }
});

test("flying gas: nothing is lost, everything stays in the box, energy is kept", () => {
  const energy = parts => parts.reduce((e, p) => e + 0.5 * m.MASS[p.sub] * (p.vx ** 2 + p.vy ** 2), 0);
  for (const [box, parts] of [[GAS, picture("khongkhi").parts.map(p => ({ ...p }))], [JAR_BOX, jarPicture({ n2: 4, o2: 4, co2: 4 }).parts]]) {
    const e = energy(parts), n = parts.length;
    for (let i = 0; i < 3000; i++) flyGas(parts, box, 1 / 60);
    assert.equal(parts.length, n);
    close(energy(parts) / e, 1, 1e-9);
    for (const p of parts) assert.ok(p.x > 0 && p.x < box.W && Math.abs(p.y) < box.H / 2, `${p.x} ${p.y}`);
  }
});

test("do a shipment again: its things come back, the clearance stays", () => {
  const s = initialState();
  solve(s, 1); solve(s, 4);
  assert.deepEqual(s.cleared, [1, 4]);
  redo(s);
  assert.deepEqual([score(s).placed, s.burnt, s.item], [0, false, "none"]);
  assert.ok(stageItems(4).every(id => !s.seen.includes(id)));
  chooseStage(s, 1);
  assert.equal(score(s).done, true);
  assert.equal(solve(s, 4).fresh, false);
});

// ---------- untrusted state ----------
const sound = (s, from) => {
  const why = `after ${from}: ${JSON.stringify(s)}`;
  assert.ok(STAGES.some(k => k.no === s.stage), why);
  assert.ok(s.item === "none" || (s.item === JAR) === (s.stage === 5), why);
  if (ITEMS[s.item]) assert.ok(itemsOf(s).includes(s.item) && !s.at[s.item], why); // on the stand, so in no drawer
  assert.ok(s.zoom >= 0 && s.zoom <= 100 && s.pan >= 0 && s.pan <= 100, why);
  const sc = score(s), c = claims(s), say = coach(s);
  assert.ok(sc.right <= sc.placed && sc.placed <= sc.total && c.right <= c.answered && c.answered <= sc.total, why);
  assert.doesNotMatch(`${say.head} ${say.sub}`, /undefined|NaN|null/, why);
  assert.ok(!say.judge || !s.seen.includes(s.item), why);
  assert.ok(new Set(s.cleared).size === s.cleared.length, why);
  for (const q of Object.values(s.made)) assert.ok(q.length === 3, why);
  assert.ok(!s.at.nung || s.burnt, why);
};

test("unknown things, unknown drawers and forged state are ignored", () => {
  const s = initialState();
  assert.equal(sort(s, "kim-cuong", "tinh-khiet"), null);
  assert.equal(sort(s, "vang", "kim-loai"), null); // not a drawer of this shipment
  assert.equal(sort(s, JAR, "hon-hop"), null);
  assert.equal(sort(s, "muoi", "hon-hop"), null); // another shipment's thing
  assert.equal(lift(s, "__proto__"), false);
  const bad = sanitize({ stage: 9, item: "constructor", zoom: "x", pan: -4, view: 3, at: { vang: "hop-chat", nuoc: "tinh-khiet", __proto__: { a: 1 }, toString: "hon-hop", nung: "hop-chat" },
    believe: { vang: "maybe", nuoc: "no" }, seen: ["vang", "vang", 4, "x"], miss: { 1: -3, 2: 4, 9: 1 }, burnt: "yes", cleared: [1, 1, 7, "2"], n2: 99, o2: NaN, co2: -1, made: { "phi-kim": [1, 1, 0], "hop-chat": [0, 0, 2], x: [1, 0, 0] }, sky: "hong", letters: 0, extra: 5 }, initialState());
  assert.deepEqual(bad, { stage: 5, item: JAR, zoom: 100, pan: 0, view: "hat", at: { nuoc: "tinh-khiet" }, believe: { nuoc: "no" }, seen: ["vang"], miss: { 2: 4 }, burnt: false, cleared: [1], n2: MAX_PUFFS, o2: 0, co2: 0, made: { "hop-chat": [0, 0, 2] }, sky: "sang", letters: true });
  for (const junk of [null, 5, "x", [], [1], { at: [] }, { at: null, seen: {}, cleared: "abc", made: 5, miss: [] }]) sound(sanitize(junk, initialState()), JSON.stringify(junk));
});

test("random play and random forged states keep the model sound", () => {
  const rnd = lottery(20261);
  const pick = a => a[Math.floor(rnd() * a.length)];
  const junk = () => pick([undefined, null, 0, 1, 3, 4, 5, -7, 1e9, NaN, "", "none", "nhiet", "nung", "tron", [], ["sat", "nung"], [1, 2, 3], {}, { nung: "hop-chat", vang: "hon-hop" }, { "hop-chat": [0, 0, 1] }, { 1: 2 }, true, pick(ORDER), pick(BINS).id]);
  for (let round = 0; round < 250; round++) {
    let s = initialState();
    for (let i = 0; i < 60; i++) {
      const id = pick([...ORDER, JAR]), before = s.cleared.length;
      const name = pick(["lift", "sort", "sort", "sort", "look", "judge", "probe", "burn", "belt", "stage", "gas", "redo", "save", "right"]);
      let r = null;
      if (name === "lift") lift(s, id);
      if (name === "sort") r = sort(s, pick([id, pick(itemsOf(s).concat(JAR))]), pick(stageOf(s).bins.concat("x")));
      if (name === "right" && s.stage < 5) { const q = pick(itemsOf(s)); r = sort(s, q, stageOf(s).bins.find(b => fits(TABLE[q], b))); }
      if (name === "look") look(s, pick([-5, 0, 40, 60, 100, NaN]));
      if (name === "judge") judge(s, pick([s.item, id]), rnd() < 0.5);
      if (name === "probe") { if (probe(s, pick(["nhiet", "nam-cham", "x"]))) { heatWords(s.item); magnetWords(s.item); } }
      if (name === "burn") burn(s);
      if (name === "belt") toBelt(s, id);
      if (name === "stage") chooseStage(s, pick([1, 2, 3, 4, 5, 8]));
      if (name === "gas") s[pick(GASES).key] = Math.floor(rnd() * (MAX_PUFFS + 1));
      if (name === "redo") redo(s);
      if (name === "save") { const back = sanitize(JSON.parse(JSON.stringify(s)), initialState()); assert.deepEqual(back, s); s = back; }
      assert.equal(s.cleared.length - before, r?.fresh ? 1 : 0, name);
      sound(s, name);
    }
    const forged = Object.fromEntries(Object.keys(initialState()).map(k => [k, junk()]));
    const f = sanitize(forged, initialState());
    sound(f, "forged");
    assert.deepEqual(sanitize(f, initialState()), f);
    for (const q of itemsOf(f)) shareAt(q, f.pan);
  }
});
