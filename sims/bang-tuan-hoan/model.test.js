import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
const { ELEMENTS, element, filling, configuration, shortConfiguration, period, position, lineElements, lineSummary, value, TABLE, el, bySymbol, shells, hands, num, fixed, initialState, startJob, phase, answer, question, talk, facts, sanitize, listOf } = M;

test("data table lookups", () => {
  assert.equal(ELEMENTS.length, 36);
  assert.deepEqual([element(26).symbol, element(26).en, element(26).ie, element(26).radius], ["Fe", 1.83, 763, 156]);
  assert.equal(element(11).ie, 496);
  assert.equal(element(17).radius, 79);
  assert.equal(element(9).en, 3.98);
  assert.equal(element(36).en, null);
  assert.equal(element(99).symbol, "Kr"); // clamped
  assert.equal(element(0).symbol, "H");
});

test("electron configuration follows the filling order", () => {
  for (const e of ELEMENTS) assert.equal(filling(e.z).reduce((a, [, n]) => a + n, 0), e.z);
  assert.equal(configuration(1), "1s¹");
  assert.equal(configuration(11), "1s²2s²2p⁶3s¹");
  assert.equal(configuration(19), "1s²2s²2p⁶3s²3p⁶4s¹");
  assert.equal(configuration(21), "1s²2s²2p⁶3s²3p⁶3d¹4s²"); // 4s fills before 3d, written by shell
  assert.equal(configuration(26), "1s²2s²2p⁶3s²3p⁶3d⁶4s²");
  assert.equal(configuration(35), "1s²2s²2p⁶3s²3p⁶3d¹⁰4s²4p⁵");
  assert.deepEqual(filling(26).map(([s]) => s), ["1s", "2s", "2p", "3s", "3p", "4s", "3d"]);
  assert.equal(shortConfiguration(26), "[Ar]3d⁶4s²");
  assert.equal(shortConfiguration(31), "[Ar]3d¹⁰4s²4p¹");
  assert.equal(shortConfiguration(3), "[He]2s¹");
});

test("Cr and Cu are exceptions: half-filled and filled 3d", () => {
  assert.equal(configuration(24), "1s²2s²2p⁶3s²3p⁶3d⁵4s¹");
  assert.equal(configuration(29), "1s²2s²2p⁶3s²3p⁶3d¹⁰4s¹");
  assert.equal(shortConfiguration(24), "[Ar]3d⁵4s¹");
  assert.equal(shortConfiguration(29), "[Ar]3d¹⁰4s¹");
  assert.equal(configuration(25), "1s²2s²2p⁶3s²3p⁶3d⁵4s²");
  assert.equal(configuration(30), "1s²2s²2p⁶3s²3p⁶3d¹⁰4s²");
});

test("period and group from Z", () => {
  const where = z => [period(z), position(z).group, position(z).column];
  assert.deepEqual(where(1), [1, "IA", 1]);
  assert.deepEqual(where(2), [1, "VIIIA", 18]);
  assert.deepEqual(where(8), [2, "VIA", 16]);
  assert.deepEqual(where(13), [3, "IIIA", 13]);
  assert.deepEqual(where(19), [4, "IA", 1]);
  assert.deepEqual(where(21), [4, "IIIB", 3]);
  assert.deepEqual(where(24), [4, "VIB", 6]);
  assert.deepEqual(where(26), [4, "VIIIB", 8]);
  assert.deepEqual(where(28), [4, "VIIIB", 10]);
  assert.deepEqual(where(29), [4, "IB", 11]);
  assert.deepEqual(where(30), [4, "IIB", 12]);
  assert.deepEqual(where(31), [4, "IIIA", 13]);
  assert.deepEqual(where(36), [4, "VIIIA", 18]);
  // every cell of the 4-row grid is used once
  assert.equal(new Set(ELEMENTS.map(e => `${e.period}-${e.column}`)).size, 36);
});

const mainGroupRow = p => ELEMENTS.filter(e => e.period === p && e.type === "A" && e.category !== "noble");
const decreasing = xs => xs.every((x, i) => i === 0 || x < xs[i - 1]);
const increasing = xs => xs.every((x, i) => i === 0 || x > xs[i - 1]);

test("radius decreases across a period and increases down a group (main groups)", () => {
  for (const p of [2, 3, 4]) assert.ok(decreasing(mainGroupRow(p).map(e => e.radius)), `period ${p}`);
  for (let g = 1; g <= 8; g++) assert.ok(increasing(lineElements(`g${g}`).map(e => e.radius)), `group ${g}`);
});

test("electronegativity increases across a period and decreases down a group (main groups)", () => {
  for (const p of [2, 3, 4]) assert.ok(increasing(mainGroupRow(p).map(e => e.en)), `period ${p}`);
  for (const g of [1, 2, 5, 6, 7]) { // IA, IIA, VA, VIA, VIIA
    const els = lineElements(`g${g}`).filter(e => e.symbol !== "H"); // H stands apart from the alkali metals
    assert.ok(decreasing(els.map(e => e.en)), `group ${g}`);
  }
  // Known exceptions in the data, from the filled 3d shell: Ga > Al and Ge > Si.
  assert.ok(element(31).en > element(13).en && element(32).en > element(14).en);
  // but the top of each group is still the most electronegative
  for (const g of [3, 4]) assert.equal(lineSummary("en", `g${g}`).first, Math.max(...lineElements(`g${g}`).map(e => e.en)));
});

test("first ionisation energy: lower down a group, higher at the end of a period", () => {
  for (const g of [1, 2, 4, 5, 6, 7, 8]) {
    const els = lineElements(`g${g}`).filter(e => e.symbol !== "H");
    assert.ok(decreasing(els.map(e => e.ie)), `group ${g}`);
  }
  for (const p of [2, 3, 4]) {
    const row = lineElements(`p${p}`);
    assert.equal(Math.max(...row.map(e => e.ie)), row.at(-1).ie); // noble gas highest
    assert.equal(Math.min(...row.map(e => e.ie)), row[0].ie); // alkali metal lowest
  }
  // the textbook exceptions are in the data: Be > B, N > O, Mg > Al, P > S
  assert.ok(element(4).ie > element(5).ie && element(7).ie > element(8).ie);
  assert.ok(element(12).ie > element(13).ie && element(15).ie > element(16).ie);
});

test("line summary skips undefined values", () => {
  assert.deepEqual(lineSummary("en", "p2"), { first: 0.98, last: 3.98, count: 7 });
  assert.deepEqual(lineSummary("radius", "g1"), { first: 53, last: 243, count: 4 });
  assert.equal(value(element(26), "metal"), 1.83);
  assert.equal(lineElements("p4").length, 18);
});

// ---------- the whole table ----------
test("118 elements: symbols, names, masses and places", () => {
  assert.equal(TABLE.length, 118);
  assert.equal(new Set(TABLE.map(e => e.symbol)).size, 118);
  assert.equal(new Set(TABLE.map(e => e.name)).size, 118);
  assert.ok(TABLE.every((e, i) => e.z === i + 1 && e.mass > 0));
  assert.deepEqual([1, 26, 47, 60, 79, 92, 118].map(z => el(z).symbol), ["H", "Fe", "Ag", "Nd", "Au", "U", "Og"]);
  // rows of 2, 8, 8, 18, 18, 32, 32
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(p => TABLE.filter(e => e.period === p).length), [2, 8, 8, 18, 18, 32, 32]);
  // each cell of the 18-column grid is used once; the two rows below hold 15 each
  const placed = TABLE.filter(e => e.column);
  assert.equal(new Set(placed.map(e => `${e.period}-${e.column}`)).size, placed.length);
  assert.deepEqual(TABLE.filter(e => !e.column).map(e => e.z), [...Array.from({ length: 15 }, (_, i) => 57 + i), ...Array.from({ length: 15 }, (_, i) => 89 + i)]);
  assert.ok(TABLE.filter(e => e.category === "noble").every(e => e.column === 18));
  assert.deepEqual([bySymbol("H").category, bySymbol("H").column, bySymbol("He").group], ["nonmetal", 1, "VIIIA"]);
});

test("shells: they add up to Z, their number is the period, the outer one is the A group", () => {
  for (const e of TABLE) {
    assert.equal(shells(e.z).reduce((a, b) => a + b, 0), e.z, e.symbol);
    if (e.symbol !== "Pd") assert.equal(shells(e.z).length, e.period, e.symbol); // palladium has an empty fifth shell
    if (e.type === "A" && e.symbol !== "He") assert.equal(shells(e.z).at(-1), e.number, e.symbol);
  }
  assert.deepEqual(shells(2), [2]); // helium: two outer electrons, yet group VIIIA
  assert.deepEqual(shells(20), [2, 8, 8, 2]);
  assert.deepEqual(shells(26), [2, 8, 14, 2]);
});

test("missing values are missing, never zero", () => {
  for (const e of TABLE) for (const p of ["radius", "en", "ie"]) assert.ok(value(e, p) === null || value(e, p) > 0, `${e.symbol} ${p}`);
  for (const z of [2, 10, 18]) assert.equal(el(z).en, null);
  assert.equal(M.range("en").max, 3.98);
  assert.equal(TABLE.filter(e => e.en === 3.98).length, 1);
});

test("mass goes the wrong way at Ar–K, Co–Ni and Te–I only, among the stable ones", () => {
  const lighter = TABLE.filter(e => e.z > 1 && !e.radioactive && e.mass < el(e.z - 1).mass).map(e => e.symbol);
  assert.deepEqual(lighter, ["K", "Ni", "I"]);
});

test("numbers are written with a comma", () => {
  assert.deepEqual([num(39.9), num(5), num(-1.25, 2), fixed(1.9, 2)], ["39,9", "5", "−1,25", "1,90"]);
  assert.ok(num(el(18).mass) > num(el(19).mass)); // Ar and K stay different after rounding
  assert.ok(TABLE.every(e => !M.massText(e).includes(".")));
});

// ---------- the jobs ----------
const job = (id, extra = {}) => { const s = initialState(); startJob(s, id); return Object.assign(s, extra); };
const say = (s, ...list) => { for (const v of list) assert.ok(answer(s, v), `${s.job}: ${v}`); return s; };

test("1. hands towards H run 1 2 3 4 3 2 1 0 and only rows of 8 line them up", () => {
  assert.deepEqual(M.DECK.map(hands), [1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2]);
  const s = say(job("sort"), "6");
  assert.deepEqual([6, 7, 8, 9, 10].map(n => { M.setRow(s, n); const t = M.tidyColumns(s); return [t.tidy, t.total]; }), [[0, 6], [0, 7], [6, 8], [2, 9], [1, 8]]);
  M.setRow(s, 8);
  assert.deepEqual(M.tidyColumns(s).odd, [0, 7]);
  s.order = M.DECK.join(",");
  for (const n of [6, 7, 9, 10]) { M.setRow(s, n); assert.ok(M.tidyColumns(s).odd.length, `row ${n}`); }
  M.setRow(s, 8);
  assert.deepEqual(M.tidyColumns(s).odd, []);
});

test("1. the job is done only with rows of 8, Ar before K, and the proton number named", () => {
  const s = job("sort");
  assert.equal(M.setRow(s, 8), false); // guess first
  assert.equal(M.swapCards(s, 18, 19), false);
  say(s, "8");
  assert.equal(M.swapCards(s, 18, 19), false); // rows first
  M.setRow(s, 8);
  assert.equal(phase(s), "swap");
  M.swapCards(s, 3, 4);
  assert.equal(phase(s), "swap");
  assert.ok(M.dealAgain(s));
  assert.equal(M.dealAgain(s), false);
  M.swapCards(s, 18, 19);
  assert.equal(phase(s), "why");
  for (const v of ["neutron", "hands"]) { say(s, v); assert.equal(phase(s), "why"); assert.equal(talk(s).tone, "warn"); }
  assert.equal(M.markDone(s), false);
  say(s, "proton");
  assert.equal(phase(s), "won");
  assert.ok(M.markDone(s));
  assert.equal(M.markDone(s), false); // only once
  assert.equal(s.done, "1");
});

test("2. every passenger has exactly one seat, and the hint names what is wrong", () => {
  for (let trip = 1; trip <= 3; trip++) {
    const s = job("seat", { trip });
    for (let i = 0; i < 5; i++) {
      const e = el(M.passenger(s)), right = [];
      assert.ok(!M.SEATED.includes(e.z));
      for (let car = 1; car <= 4; car++) for (let chair = 1; chair <= 8; chair++) {
        const q = { ...s }, ok = M.seatAt(q, car, chair);
        if (ok) { right.push([car, chair]); continue; }
        assert.equal(q.slips, s.slips + 1);
        const t = talk(q).text;
        if (t.startsWith("Toa đúng")) assert.equal(car, e.period);
        if (t.startsWith("Ghế đúng")) assert.equal(chair, e.number);
        if (t.startsWith("Chưa đúng toa")) assert.ok(car !== e.period && chair !== e.number);
        if (t.startsWith("Có 2 electron")) assert.deepEqual([e.z, car], [2, 1]);
      }
      assert.deepEqual(right, [[e.period, e.number]]);
      M.seatAt(s, ...right[0]);
    }
    assert.equal(phase(s), "won");
    assert.equal(M.seatAt(s, 1, 1), null);
  }
});

test("3. lamp and hammer agree with the kind of element; the verdict is true for every sample", () => {
  assert.equal(M.SAMPLES.length, 28);
  const s = say(job("lamp"), "right");
  for (const z of M.SAMPLES) {
    const e = el(z), q = M.sampleOf(z);
    assert.equal(M.looksMetal(z), e.category === "metal", e.symbol);
    if (e.category === "nonmetal" && z !== 6) assert.equal(q.light, 0, e.symbol);
    M.testSample(s, z);
    const t = talk(s).text;
    assert.equal(t.includes("Đó là kim loại"), e.category === "metal", e.symbol);
    assert.equal(t.includes("á kim"), e.category === "metalloid", e.symbol);
    assert.equal(t.includes("khí hiếm"), e.category === "noble", e.symbol);
    assert.equal(t.includes("đèn sáng"), q.light === 2, e.symbol);
    assert.ok(!t.includes("undefined"));
  }
});

test("3. the border counts only when no metal and no non-metal is on the wrong side", () => {
  const s = say(job("lamp"), "left");
  assert.equal(M.checkBorder(s), false);
  assert.equal(phase(s), "test");
  const good = [];
  for (let a = 0; a < 8 ** 4; a++) {
    Object.assign(s, { l2: a % 8, l3: (a >> 3) % 8, l4: (a >> 6) % 8, l5: a >> 9, checked: true });
    const bad = M.misplaced(s);
    if (!bad.length) good.push([s.l2, s.l3, s.l4, s.l5].join(""));
    else {
      const warn = talk(s), named = /chu kì (\d)/i.exec(warn.text);
      if (named) assert.ok(bad.some(z => el(z).period === Number(named[1])));
    }
  }
  // boron and the other metalloids may stand on either side
  assert.deepEqual(good.sort(), ["1", "2"].flatMap(a => ["2", "3"].flatMap(b => ["2", "3", "4"].flatMap(c => ["3", "4", "5"].map(d => a + b + c + d)))).sort());
  Object.assign(s, { l2: 1, l3: 2, l4: 2, l5: 3, checked: false });
  assert.ok(M.checkBorder(s));
  assert.equal(phase(s), "ask2");
  say(s, "few"); assert.equal(phase(s), "ask2");
  say(s, "most"); assert.equal(phase(s), "won");
  assert.ok(M.metalCount() / 118 > 2 / 3);
  assert.equal(M.metalCount(), 84);
});

test("4. the gap: arsenic goes under P; averages of the neighbours land close to the real thing", () => {
  const s = job("gap");
  for (const v of ["al", "si"]) { say(s, v); assert.equal(phase(s), "place"); assert.equal(M.openDrawer(s), null); }
  say(s, "p");
  assert.equal(M.openDrawer(s), null); // nothing foretold yet
  for (const hole of ["Ge", "Ga"]) {
    M.chooseHole(s, hole);
    assert.equal(phase(s), "predict");
    const av = M.gapAverage(s), real = M.holeOf(s).real;
    Object.assign(s, { mass: Math.round(av.mass), dens: Math.round(av.dens * 10) / 10, arms: hands(M.holeOf(s).z) });
    assert.equal(M.openDrawer(s), true, hole); // the tip on screen really works
    assert.equal(phase(s), "won");
    assert.ok(Math.abs(M.holeOf(s).said.mass - real.mass) < 2 && Math.abs(M.holeOf(s).said.dens - real.dens) < 0.3);
    assert.equal(num(el(M.holeOf(s).z).mass), num(real.mass));
  }
  M.chooseHole(s, "Ge");
  assert.ok(Math.abs(M.gapAverage(s).mass - 71.775) < 0.05 && Math.abs(M.gapAverage(s).dens - 5.6) < 1e-9);
});

test("4. each forecast is judged by itself, at the edges too, and the text names what is off", () => {
  const s = say(job("gap"), "p");
  for (const hole of ["Ge", "Ga"]) for (let mass = 21; mass <= 130; mass++) for (const dens of [1.1, 4.2, 4.3, 4.9, 6.3, 6.4, 6.9, 7, 9]) for (const arms of [2, 3, 4]) {
    M.chooseHole(s, hole);
    Object.assign(s, { mass, dens, arms });
    const { real } = M.holeOf(s), want = { mass: Math.abs(mass - real.mass) <= 5, dens: Math.round(Math.abs(dens - real.dens) * 10) <= 10, arms: arms === real.arms };
    assert.deepEqual(M.gapHits(s), want, `${hole} ${mass} ${dens} ${arms}`);
    const all = want.mass && want.dens && want.arms;
    assert.equal(M.openDrawer(s), all);
    const t = talk(s);
    assert.equal(t.tone, all ? "good" : "warn");
    if (!all) { const off = t.text.split("Mẹo")[0]; assert.deepEqual([off.includes("khối lượng nguyên tử"), off.includes("khối lượng riêng"), off.includes("số tay")], [!want.mass, !want.dens, !want.arms]); }
  }
});

test("5. walking the row and the column, then ranking four atoms", () => {
  assert.ok(decreasing(M.WALK.map(z => el(z).radius)));
  assert.ok(increasing(M.DOWN.map(z => el(z).radius)));
  const s = job("size");
  assert.equal(M.lookAt(s, 12), false); // guess first
  say(s, "cl");
  assert.equal(M.lookAt(s, 3), false); // not this row
  for (const z of M.WALK) { assert.ok(["walk"].includes(phase(s))); M.lookAt(s, z); }
  assert.equal(phase(s), "ask2");
  assert.equal(M.lookAt(s, 3), false);
  say(s, "up");
  assert.equal(M.rankNext(s, 9), null);
  M.lookAt(s, 3); M.lookAt(s, 19);
  assert.equal(phase(s), "rank");
  const orders = list => (list.length < 2 ? [list] : list.flatMap((z, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map(r => [z, ...r])));
  for (let set = 1; set <= 3; set++) {
    s.set = set;
    const right = [...M.SETS[set - 1]].sort((a, b) => el(a).radius - el(b).radius).join(",");
    for (const list of orders(M.SETS[set - 1])) {
      s.rank = "";
      const out = list.map(z => M.rankNext(s, z)).at(-1);
      assert.equal(out, list.join(",") === right);
      assert.equal(phase(s), out ? "won" : "misrank");
      if (out) continue;
      const [a, b] = M.rankSlip(s).map(el), t = talk(s).text;
      assert.ok(a.radius > b.radius);
      if (t.includes("cùng chu kì")) assert.ok(a.period === b.period && a.column < b.column);
      else if (t.includes("cùng nhóm")) assert.ok(a.number === b.number && a.period > b.period);
      else assert.ok(shells(a.z).length > shells(b.z).length); // "more shells first" is a true rule for this pair
      assert.ok(M.rankOut(s, list[0]));
      assert.equal(phase(s), "rank");
    }
  }
});

test("6. metals: the fourth is foretold before it can be dropped, and liveliness follows the trend", () => {
  const f = z => M.METALS[el(z).symbol].force;
  assert.ok(increasing(M.BATCHES.IA.items.map(f)));
  assert.ok(decreasing(M.BATCHES.P3.items.slice(0, 3).map(f)));
  assert.ok(f(20) > f(12)); // Ca below Mg
  for (const batch of ["IA", "P3"]) {
    const s = job("water", { batch });
    assert.equal(M.dropMetal(s, 1), false);
    say(s, question(s).options[0].value);
    assert.equal(M.dropMetal(s, 4), false);
    for (const n of [2, 1, 3]) { assert.ok(M.dropMetal(s, n)); assert.equal(M.dropMetal(s, n), false); }
    assert.equal(phase(s), "ask2");
    assert.equal(M.dropMetal(s, 4), false);
    say(s, "less");
    assert.equal(phase(s), "last");
    assert.ok(M.dropMetal(s, 4));
    assert.equal(phase(s), "won");
    const strongest = M.BATCHES[batch].items.slice(0, 3).reduce((a, z) => (f(z) > f(a) ? z : a));
    assert.equal(M.rightAnswer(s, "g1"), el(strongest).symbol);
  }
  // the equations are balanced
  const count = side => { const out = {}; for (const part of side.replace("↑", "").split(" + ")) { const [, k, body] = /^(\d*)(.*)$/.exec(part.trim()); const flat = body.replace(/[₀-₉]/g, c => "₀₁₂₃₄₅₆₇₈₉".indexOf(c)).replace(/\((\w+)\)(\d)/g, (_, x, n) => x.replace(/[A-Z][a-z]?/g, a => a + n)); for (const [, a, n] of flat.matchAll(/([A-Z][a-z]?)(\d*)/g)) out[a] = (out[a] ?? 0) + (Number(k) || 1) * (Number(n) || 1); } return Object.fromEntries(Object.entries(out).sort()); };
  for (const [sym, m] of Object.entries(M.METALS)) if (m.eq.includes("→")) { const [a, b] = m.eq.replace(/ \(.*\)$/, "").split(" → "); assert.deepEqual(count(a), count(b), sym); }
});

test("7. tug of war: the higher electronegativity wins and every reason given is true", () => {
  const team = M.TEAM.filter(z => el(z).en != null);
  assert.equal(team.reduce((a, z) => (el(z).en > el(a).en ? z : a)), M.STRONGEST);
  assert.equal(team.reduce((a, z) => (el(z).en < el(a).en ? z : a)), M.WEAKEST);
  assert.equal(team.filter(z => el(z).en === el(M.WEAKEST).en).length, 1);
  for (const a of team) for (const b of team) {
    if (a === b) continue;
    const why = M.tugWhy(a, b), [w, l] = el(a).en >= el(b).en ? [el(a), el(b)] : [el(b), el(a)];
    if (why.includes("Cùng chu kì")) assert.ok(w.period === l.period && w.column > l.column && w.z > l.z, why);
    else if (why.includes("Cùng nhóm")) assert.ok(w.number === l.number && w.period < l.period, why);
    else if (why) assert.ok(w.number === l.number && w.period > l.period && ["Ga", "Ge"].includes(w.symbol), why);
    if (why) assert.ok(why.includes(w.symbol));
    const s = job("tug", { top: a });
    if (a === M.STRONGEST) continue;
    const out = M.tug(s, b);
    assert.equal(out, el(b).en > el(a).en ? "win" : el(b).en < el(a).en ? "lose" : "tie");
    assert.equal(s.top, out === "win" ? b : a);
    const t = talk(s).text;
    if (out === "tie") assert.ok(t.includes("hòa") || s.top === M.STRONGEST, t);
    else if (phase(s) === "strong") assert.ok(t.includes(`${w.symbol} (${fixed(w.en, 2)}) kéo thắng ${l.symbol} (${fixed(l.en, 2)})`), t);
  }
});

test("7. noble gases sit it out; first the champion, then the weakest", () => {
  const s = job("tug");
  assert.equal(M.tug(s, 10), null);
  assert.equal(M.tug(s, 14), null); // against itself
  assert.equal(M.tug(s, 19), "lose");
  assert.equal(phase(s), "strong"); // K cannot be judged weakest yet
  M.tug(s, 9);
  assert.equal(phase(s), "weak");
  assert.ok(talk(s).text.includes("Si"));
  M.tug(s, 11);
  assert.equal(s.low, 11);
  M.tug(s, 9);
  assert.equal(s.low, 11);
  M.tug(s, 19);
  assert.equal(phase(s), "won");
  assert.equal(M.tug(s, 3), null);
});

test("8. riddles: the stated answers, and nothing else", () => {
  const answers = M.RIDDLES.map(r => TABLE.filter(r.ok).map(e => e.symbol).join(" "));
  assert.deepEqual(answers, ["Fe", "Ar", "Cl", "H", "Nd", "Rb", "K Ni I", "F"]);
  const s = job("board");
  for (let n = 1; n <= 8; n++) {
    M.takeRiddle(s, n);
    for (const e of TABLE) {
      M.pickCell(s, e.z);
      assert.equal(phase(s), "ask");
      const q = { ...s }, ok = M.answerRiddle(q);
      assert.equal(ok, M.RIDDLES[n - 1].ok(e));
      assert.equal(phase(q), ok ? "won" : "ask");
      assert.ok(talk(q).text.includes(e.symbol));
    }
    s.pick = bySymbol(answers[n - 1].split(" ")[0]).z;
    assert.ok(M.answerRiddle(s));
    assert.equal(M.answerRiddle(s), null); // once is enough
  }
  assert.equal(s.solved, "1,2,3,4,5,6,7,8");
  assert.equal(M.pickCell(s, 119), false);
  assert.equal(M.layerOf(Object.assign(s, { layer: "en", riddle: 8 })), "class"); // no colouring that gives the riddle away
  assert.equal(M.layerOf(Object.assign(s, { riddle: 0 })), "en");
});

// ---------- words ----------
test("nothing gives the answer away before the guess", () => {
  const shown = s => `${talk(s).text} ${M.footnote(s)} ${facts(s).place} ${facts(s).value} ${M.actions(s).map(a => a.label).join(" ")}`;
  assert.ok(!/(^|\D)8( lá|\D|$)/.test(shown(job("sort")).replace("18 lá", "")));
  assert.ok(!/trái|phải/.test(shown(job("lamp")).replace("Đoán trước", "")));
  assert.ok(!/cột V|dưới P/i.test(shown(job("gap"))));
  assert.ok(!/pm|co lại|to dần|nhỏ dần/.test(shown(job("size"))));
  for (const batch of ["IA", "P3"]) assert.ok(!/bùng|nổ|xèo|tăng dần/.test(shown(job("water", { batch }))));
  const why = say(job("sort"), "8"); M.setRow(why, 8); M.swapCards(why, 18, 19);
  assert.ok(!/proton|số hiệu/.test(shown(why)));
  const predict = say(job("gap"), "p");
  assert.ok(!/72|5,3|Ge|germanium/i.test(shown(predict)));
  const tug = job("tug");
  assert.ok(!/3,98|fluorine|\bF\b/i.test(shown(tug)));
  for (let n = 1; n <= 8; n++) { const s = job("board"); M.takeRiddle(s, n); for (const e of TABLE.filter(M.RIDDLES[n - 1].ok)) { assert.ok(!shown(s).toLowerCase().includes(e.name), `${n} ${e.name}`); } }
});

test("guesses are reported only when the outcome is on the table", () => {
  const s = say(job("size"), "na");
  assert.deepEqual(M.settled(s), []);
  for (const z of M.WALK) M.lookAt(s, z);
  assert.deepEqual(M.settled(s), [{ q: 1, right: true }]);
  const w = say(job("water"), "Li");
  assert.deepEqual(M.settled(w), []);
  for (const n of [1, 2, 3]) M.dropMetal(w, n);
  assert.deepEqual(M.settled(w), [{ q: 1, right: false }]);
  assert.deepEqual(M.settled(say(job("sort"), "8")), []);
});

// ---------- untrusted state ----------
test("forged state is cleaned", () => {
  assert.deepEqual(sanitize(null), initialState());
  assert.deepEqual(sanitize("x"), initialState());
  const s = sanitize({ job: "evil", g1: "8", row: 1e9, order: "3,3,3", cardA: 99, trip: "2", seated: -4, miss: 95, slips: NaN, tested: "1,2,3,999,abc", l2: 88, probe: 1, hole: "__proto__", mass: Infinity, dens: 1e9, arms: 7, opened: "yes", look: 50, seen: "50,11", set: 9, rank: "9,9,1", batch: "constructor", dropped: "7,1", top: 10, low: 200, left: 9, right: 9, rival: 2, riddle: 99, pick: 500, answered: -1, solved: "99,2", layer: "x", done: "9871", extra: 1 });
  assert.equal(s.job, "sort"); assert.equal(s.row, 10); assert.equal(s.order, initialState().order); assert.equal(s.miss, 0); assert.equal(s.tested, "3"); assert.equal(s.hole, "Ge"); assert.equal(s.batch, "IA"); assert.equal(s.done, "17"); assert.equal(s.pick, 118); assert.equal(s.top, 14); assert.equal(s.solved, "2"); assert.equal(s.left, 0);
  assert.ok(!("extra" in s));
  assert.equal(phase(sanitize({ job: "gap", opened: true, mass: 72, dens: 5, arms: 4 })), "place"); // no opened drawer without the guess
  assert.equal(phase(sanitize({ job: "gap", g1: "p", opened: true })), "predict");
  assert.equal(phase(sanitize({ job: "water", dropped: "1,2,3,4", g2: "more" })), "ask");
  assert.equal(phase(sanitize({ job: "size", g1: "na", g2: "up", rank: "9,17,11,19" })), "walk");
});

const mulberry32 = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sound = s => {
  const t = talk(s), text = [t.text, M.footnote(s), ...Object.values(facts(s)), ...M.actions(s).map(a => a.label), ...(question(s)?.options.map(o => o.label) ?? [])].join(" | ");
  assert.ok(!/undefined|NaN|null|Infinity|\d\.\d/.test(text), text);
  assert.ok(["M", "owl"].includes(t.who) && ["", "good", "warn"].includes(t.tone));
  assert.ok(t.text.length <= 175, `${t.text.length}: ${t.text}`); // must fit the speech bubble
  assert.ok(!(question(s) && M.actions(s).length));
  if (M.isWon(s)) assert.equal(t.tone, "good");
};

test("random play: no crash, sound words, and every reachable state survives the round trip to the host", () => {
  const rnd = mulberry32(20260101), pick = list => list[Math.floor(rnd() * list.length)], any = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const s = initialState(), won = new Set();
  for (let i = 0; i < 40000; i++) {
    if (rnd() < 0.02) startJob(s, pick(M.JOB_IDS));
    if (rnd() < 0.01) Object.assign(s, { trip: any(1, 3) }) && s.job === "seat" && startJob(s, "seat");
    if (rnd() < 0.01) { s.batch = pick(["IA", "P3"]); if (s.job === "water") startJob(s, "water"); }
    const q = question(s);
    if (q && rnd() < 0.5) answer(s, rnd() < 0.7 ? M.rightAnswer(s, q.key) : pick(q.options).value);
    if (s.job === "sort") { if (rnd() < 0.3) M.setRow(s, rnd() < 0.6 ? 8 : any(4, 12)); if (rnd() < 0.3) rnd() < 0.5 ? M.swapCards(s, 18, 19) : M.swapCards(s, any(2, 21), any(2, 21)); if (rnd() < 0.2) M.dealAgain(s); }
    if (s.job === "seat") { const e = M.passenger(s) && el(M.passenger(s)); if (e && rnd() < 0.4) M.seatAt(s, e.period, e.number); else M.seatAt(s, any(0, 5), any(0, 9)); }
    if (s.job === "lamp") { if (rnd() < 0.5) M.testSample(s, pick(M.SAMPLES)); if (s.g1 !== "none" && phase(s) === "test") { const good = { l2: 1, l3: 3, l4: 3, l5: 4 }, k = pick(Object.keys(good)); s[k] = rnd() < 0.8 ? good[k] : any(0, 7); s.checked = false; if (rnd() < 0.4) M.checkBorder(s); } }
    if (s.job === "gap") { if (phase(s) === "predict") Object.assign(s, { mass: rnd() < 0.4 ? 71 : any(20, 130), dens: rnd() < 0.4 ? 5.6 : any(10, 90) / 10, arms: pick([0, 2, 3, 4]) }); if (rnd() < 0.5) M.openDrawer(s); else if (rnd() < 0.2 && s.g1 === "p") M.chooseHole(s, pick(["Ge", "Ga"])); }
    if (s.job === "size") { M.lookAt(s, any(1, 22)); if (rnd() < 0.05 && ["rank", "misrank", "won"].includes(phase(s))) { s.set = any(1, 3); s.rank = ""; } M.rankNext(s, rnd() < 0.7 ? [...M.setOf(s)].sort((a, b) => el(a).radius - el(b).radius)[listOf(s.rank).length] ?? 9 : pick(M.setOf(s))); if (phase(s) === "misrank") M.rankOut(s, pick(M.setOf(s))); }
    if (s.job === "water") M.dropMetal(s, any(0, 5));
    if (s.job === "tug") M.tug(s, any(1, 36));
    if (s.job === "board") { M.pickCell(s, any(-3, 125)); if (rnd() < 0.5) M.answerRiddle(s); if (rnd() < 0.1) M.takeRiddle(s, any(0, 8)); if (rnd() < 0.1) s.layer = pick(M.PROPERTIES).id; }
    if (rnd() < 0.3) M.markDone(s);
    sound(s);
    if (M.isWon(s)) won.add(s.job);
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s);
  }
  assert.equal(won.size, 8, [...won].join()); // the walk really reached every finish
});

test("random forged states: cleaning is stable and nothing breaks", () => {
  const rnd = mulberry32(7), pick = list => list[Math.floor(rnd() * list.length)], keys = Object.keys(initialState());
  const junk = [null, undefined, NaN, Infinity, -1, 0, 1, 2, 3.7, 9, 14, 118, 1e12, "", "3", "1,2,3,4", "11,12,13,14,15,16,17,3,19", "9,17,11,19", "p", "na", "up", "8", "proton", "IA", "Ga", "left", "most", true, false, {}, [], [3, 4], "constructor", "toString"];
  for (let i = 0; i < 6000; i++) {
    const raw = { job: pick(M.JOB_IDS) };
    for (const k of keys) if (rnd() < 0.6) raw[k] = k === "job" ? raw.job : pick(junk);
    const s = sanitize(raw);
    assert.deepEqual(Object.keys(s).sort(), [...keys].sort());
    for (const k of keys) assert.equal(typeof s[k], typeof initialState()[k], k);
    assert.deepEqual(sanitize(s), s);
    sound(s);
    for (const z of [3, 18, 19]) { M.tug({ ...s }, z); M.lookAt({ ...s }, z); M.testSample({ ...s }, z); M.swapCards({ ...s }, z, 5); }
    M.openDrawer({ ...s }); M.checkBorder({ ...s }); M.answerRiddle({ ...s }); M.markDone({ ...s });
  }
});
