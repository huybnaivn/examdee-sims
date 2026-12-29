import test from "node:test";
import assert from "node:assert/strict";
import { ELEMENTS, SYMBOLS, COMPOUNDS, TYPES, deltaChi, classify, formulaOf, bondFor, structure, octet, unsupported, initialState } from "./model.js";

const pairs = SYMBOLS.flatMap((a, i) => SYMBOLS.slice(i).map(b => [a, b]));

test("formula from valences (cross rule)", () => {
  const want = [["Na", "Cl", "NaCl"], ["Mg", "Cl", "MgCl2"], ["Ca", "O", "CaO"], ["H", "O", "H2O"], ["N", "H", "NH3"], ["C", "H", "CH4"], ["C", "O", "CO2"], ["N", "N", "N2"], ["O", "O", "O2"], ["Cl", "Cl", "Cl2"],
    ["Na", "O", "Na2O"], ["Ca", "F", "CaF2"], ["K", "Cl", "KCl"], ["O", "F", "OF2"], ["Cl", "O", "Cl2O"], ["Cl", "F", "ClF"], ["C", "Cl", "CCl4"], ["H", "F", "HF"]];
  for (const [a, b, id] of want) {
    assert.equal(formulaOf(a, b).id, id, `${a}+${b}`);
    assert.equal(formulaOf(b, a).id, id, `${b}+${a} (order of choice does not matter)`);
  }
  // the subscripts balance the valences: x·v(A) = y·v(B)
  for (const [a, b] of pairs) {
    const f = formulaOf(a, b);
    if (!f || f.parts.length < 2) continue;
    const [[p, x], [q, y]] = f.parts;
    assert.equal(x * ELEMENTS[p].valence, y * ELEMENTS[q].valence, f.id);
  }
});

test("bond type by Δχ with the textbook thresholds 0,4 and 1,7", () => {
  assert.equal(classify(0), "nonpolar");
  assert.equal(classify(0.39), "nonpolar");
  assert.equal(classify(0.4), "polar");
  assert.equal(classify(1.69), "polar");
  assert.equal(classify(1.7), "ionic");
  assert.equal(deltaChi("H", "Cl"), 0.96);
  assert.equal(deltaChi("Na", "Cl"), 2.23);
  assert.equal(deltaChi("C", "H"), 0.35);
  const want = { NaCl: "ionic", MgCl2: "ionic", CaO: "ionic", H2O: "polar", NH3: "polar", CH4: "nonpolar", CO2: "polar", N2: "nonpolar", O2: "nonpolar", Cl2: "nonpolar", HCl: "polar", NCl3: "nonpolar", Cl2O: "nonpolar", HF: "polar" };
  for (const [a, b] of pairs) {
    const bond = bondFor(a, b);
    if (bond.formula && want[bond.formula.id]) assert.equal(bond.type, want[bond.formula.id], bond.formula.id);
    // every metal–non-metal compound here is ionic by Δχ, every non-metal pair is not
    if (bond.formula) assert.equal(bond.rule === "ionic", ELEMENTS[a].metal || ELEMENTS[b].metal || bond.formula.id === "HF", bond.formula.id);
  }
  // HF: Δχ = 1,78 reaches the ionic threshold but the bond is polar covalent; flagged, not hidden
  const hf = bondFor("H", "F");
  assert.equal(hf.deltaChi, 1.78);
  assert.deepEqual([hf.rule, hf.type, hf.exception], ["ionic", "polar", true]);
  assert.equal(bondFor("Na", "Cl").exception, false);
});

test("shared pairs: single, double and triple bonds", () => {
  const orders = id => {
    const [a, b] = id;
    return structure(bondFor(a, b)).bonds.map(x => x.order);
  };
  assert.deepEqual(structure(bondFor("H", "H")).bonds.map(x => x.order), [1]);
  assert.deepEqual(structure(bondFor("Cl", "Cl")).bonds.map(x => x.order), [1]);
  assert.deepEqual(structure(bondFor("O", "O")).bonds.map(x => x.order), [2]);
  assert.deepEqual(structure(bondFor("N", "N")).bonds.map(x => x.order), [3]);
  assert.deepEqual(structure(bondFor("C", "O")).bonds.map(x => x.order), [2, 2]);
  assert.deepEqual(structure(bondFor("C", "H")).bonds.map(x => x.order), [1, 1, 1, 1]);
  assert.deepEqual(structure(bondFor("H", "O")).bonds.map(x => x.order), [1, 1]);
  assert.deepEqual(orders(["N", "H"]), [1, 1, 1]);
  const nh3 = structure(bondFor("N", "H"));
  assert.deepEqual(nh3.atoms.map(a => [a.el, a.lone]), [["N", 1], ["H", 0], ["H", 0], ["H", 0]]);
  const h2o = structure(bondFor("O", "H"));
  assert.equal(h2o.atoms[0].el, "O");
  assert.equal(h2o.atoms[0].lone, 2);
  // every valence electron is placed once: Σ valence electrons = 2·(shared pairs) + 2·(lone pairs)
  for (const [a, b] of pairs) {
    const bond = bondFor(a, b);
    if (bond.type === null || bond.type === "ionic") continue;
    const st = structure(bond);
    const total = st.atoms.reduce((s, x) => s + ELEMENTS[x.el].valenceE, 0);
    const placed = 2 * st.bonds.reduce((s, x) => s + x.order, 0) + 2 * st.atoms.reduce((s, x) => s + x.lone, 0);
    assert.equal(placed, total, bond.formula.id);
  }
});

test("ionic bonds: electrons lost equal electrons gained, the compound is neutral", () => {
  for (const [a, b] of pairs) {
    const bond = bondFor(a, b);
    if (bond.type !== "ionic") continue;
    const { ions } = structure(bond);
    assert.equal(ions.reduce((s, x) => s + x.charge, 0), 0, bond.formula.id);
    const lost = ions.filter(x => x.charge > 0).reduce((s, x) => s + x.given, 0);
    const gained = ions.filter(x => x.charge < 0).reduce((s, x) => s + x.given, 0);
    assert.equal(lost, gained, bond.formula.id);
    for (const x of ions) if (x.charge > 0) assert.equal(x.given, ELEMENTS[x.el].valenceE);
  }
  assert.deepEqual(structure(bondFor("Mg", "Cl")).ions.map(x => [x.el, x.charge]), [["Cl", -1], ["Mg", 2], ["Cl", -1]]);
  assert.deepEqual(structure(bondFor("O", "Na")).ions.map(x => [x.el, x.charge]), [["Na", 1], ["O", -2], ["Na", 1]]);
});

test("octet (duet for H) is satisfied in every built-in compound", () => {
  let n = 0;
  const seen = new Set();
  for (const [a, b] of pairs) {
    const bond = bondFor(a, b);
    if (!bond.formula) continue;
    n++;
    seen.add(bond.formula.id);
    assert.ok(bond.compound, `${bond.formula.id} has a name`);
    for (const o of octet(structure(bond))) assert.ok(o.ok, `${bond.formula.id}: ${o.el} has ${o.around}`);
  }
  assert.equal(n, COMPOUNDS.length);
  assert.deepEqual([...seen].sort(), COMPOUNDS.map(c => c.id).sort());
});

test("unsupported pairs are reported with a reason", () => {
  assert.equal(unsupported("Na", "K"), "metallic");
  assert.equal(unsupported("Mg", "Mg"), "metallic");
  assert.equal(unsupported("Na", "H"), "hydride");
  assert.equal(unsupported("Ca", "N"), "other");
  assert.equal(unsupported("C", "C"), "other");
  assert.equal(unsupported("N", "O"), "other");
  assert.equal(unsupported("Xx", "H"), "unknown");
  const nk = bondFor("Na", "K");
  assert.equal(nk.formula, null);
  assert.equal(nk.type, null);
  assert.equal(nk.deltaChi, 0.11); // Δχ is still shown
  const supported = pairs.filter(([a, b]) => !unsupported(a, b)).length;
  assert.equal(supported, COMPOUNDS.length);
  assert.equal(pairs.length, 55);
});

test("initial state is NaCl and type codes are stable", () => {
  const s = initialState();
  assert.equal(bondFor(s.a, s.b).formula.id, "NaCl");
  assert.deepEqual(TYPES, ["nonpolar", "polar", "ionic"]);
});

// ================= the bench =================
import {
  JOB_IDS, GIVE_ORDERS, SHARE_ORDERS, MEDALS, OWN, SAMPLES, HEAT, NEIGHBOURS, MAX_IONS, WATERS,
  chargeText, ionText, target, giveTable, shareTable, give, takeBack, passOn, addIon, removeIon, tryShare, tryBack, share, unshare, addPartner, removePartner, tryGive,
  piece, startJob, question, answer, talk, actions, verdict, revealed, isWon, jobWon, markMade, markDone, nextOrder, facts, footnote, sanitize,
  hang, hangRight, hungCount, hungAs, medalOf, setOwn, pairShift, deltaText, placed, putIon, hitGrain, facing, latticeCharge, ionsInGrain, grainText,
  warm, waterPhase, saltPhase, waterBonds, conducts, takeCup, testLamp, tested, testedCount, lampScore, sampleOf, two,
} from "./model.js";

const clone = s => JSON.parse(JSON.stringify(s, (k, v) => (k.startsWith("_") ? undefined : v)));
const at = (job, more = {}) => { const s = initialState(); Object.assign(s, more); startJob(s, job); return s; };
const order = (job, id) => { const s = at(job, { [job]: id }); answer(s, (job === "give" ? GIVE_ORDERS : SHARE_ORDERS).find(o => o.id === id).right); return s; };
const lcg = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;

test("electronegativities are the Pauling values, aluminium included", () => {
  const want = { H: 2.2, C: 2.55, N: 3.04, O: 3.44, F: 3.98, Na: 0.93, Mg: 1.31, Al: 1.61, Cl: 3.16, K: 0.82, Ca: 1 };
  for (const [el, chi] of Object.entries(want)) assert.equal(ELEMENTS[el].chi, chi);
  assert.equal(bondFor("Al", "O").formula.id, "Al2O3");
  assert.equal(bondFor("Al", "O").type, "ionic");
  // the outermost shell of every element agrees with its shells, and the shell beneath a metal's outer one holds 8
  for (const [el, e] of Object.entries(ELEMENTS)) { assert.equal(e.shells.at(-1), e.valenceE, el); if (e.metal) assert.equal(e.shells.at(-2), 8, el); }
});

test("charges are written 2+ and 2−, never +2", () => {
  assert.deepEqual([1, 2, 3, -1, -2, 0].map(chargeText), ["+", "2+", "3+", "−", "2−", ""]);
  assert.deepEqual([ionText("Na", 1), ionText("Mg", 2), ionText("Al", 3), ionText("Cl", -1), ionText("O", -2), ionText("C", 0)], ["Na⁺", "Mg²⁺", "Al³⁺", "Cl⁻", "O²⁻", "C"]);
});

test("job 1: Na gives, both count 8, and nothing is possible before the guess", () => {
  const s = at("give");
  assert.equal(give(s, 0, 0), false);
  assert.equal(addIon(s, "x"), false);
  assert.ok(answer(s, "share"));
  assert.equal(piece(s), null);
  assert.equal(give(s, 0, 0), true);
  const t = giveTable(s);
  assert.deepEqual([t.metals[0].outer, t.metals[0].charge, t.nons[0].outer, t.nons[0].charge, t.charge, t.electrons], [8, 1, 8, -1, 0, 8]);
  assert.equal(piece(s).id, "NaCl");
  assert.deepEqual(revealed(s), [{ q: 1, right: false }]);
  assert.equal(give(s, 0, 0), false); // nothing left to give
  assert.ok(takeBack(s, 0, 0));
  assert.equal(piece(s), null);
});

test("job 1: tries that cannot work say so with the right counts, and leave the electrons where they were", () => {
  for (const o of GIVE_ORDERS) {
    const s = order("give", o.id), before = s.given, v = ELEMENTS[o.m].valenceE, w = ELEMENTS[o.x].valenceE;
    const a = tryShare(s, 0, 0);
    assert.deepEqual([a.m, a.x], [v + 1, w + 1]);
    assert.ok(a.m < 8, "a metal does not reach 8 by sharing one pair");
    assert.match(talk(s).text, new RegExp(`${o.x} đếm được ${w + 1}, còn ${o.m} chỉ đếm được ${v + 1}`));
    const b = tryBack(s, 0, 0);
    assert.deepEqual([b.x, b.m], [w - 1, v + 1]);
    assert.equal(s.given, before);
  }
});

test("job 1: every way to fill all shells gives the textbook formula, a neutral piece and the same ratio", () => {
  for (const o of GIVE_ORDERS) {
    let done = 0;
    for (let nM = 1; nM <= MAX_IONS; nM++) for (let nX = 1; nX <= MAX_IONS; nX++) {
      const s = order("give", o.id);
      while (s.nM < nM) addIon(s, "m");
      while (s.nX < nX) addIon(s, "x");
      for (let i = 0; i < nM; i++) for (let k = 0; k < 9; k++) { const j = giveTable(s).nons.findIndex(a => a.lack); if (j >= 0) give(s, i, j); }
      const t = giveTable(s), p = piece(s), text = talk(s).text;
      assert.equal(t.charge, 0);
      assert.equal(t.complete, nM * ELEMENTS[o.m].valence === nX * ELEMENTS[o.x].valence);
      if (!p) { assert.match(text, /Kéo (thêm|bớt)/); assert.ok(!/Kéo thêm (\w+) từ khay/.test(text) || (text.includes(`thêm ${o.m}`) ? s.nM : s.nX) < MAX_IONS, "never asks for more than the velvet holds"); continue; }
      done++;
      assert.equal(p.id, o.id);
      assert.equal(p.parts[0][1] * p.times, nM);
      assert.equal(p.parts[1][1] * p.times, nX);
      assert.ok(t.metals.every(a => a.outer === 8) && t.nons.every(a => a.outer === 8));
      assert.ok(text.includes(p.times > 1 || o.id !== "NaCl" ? "= 0" : "liên kết ion"));
    }
    assert.ok(done >= 1, o.id);
  }
});

test("job 1: passing an electron on and removing atoms keep the books right", () => {
  const s = order("give", "Al2O3");
  addIon(s, "x"); addIon(s, "x");
  give(s, 0, 0); give(s, 0, 0); give(s, 0, 2);
  assert.equal(give(s, 0, 1), false); // Al has none left
  assert.ok(passOn(s, 2, 1));
  assert.equal(s.given, "001");
  assert.ok(removeIon(s, "x", 0)); // its two electrons go home, the other index moves up
  assert.equal(s.given, "--0");
  assert.equal(removeIon(s, "m"), false); // one metal atom always stays
});

test("job 2: single, double and triple bonds, and the piece equals the Lewis structure", () => {
  const want = { Cl2: "1", H2: "1", O2: "2", H2O: "11", N2: "3", HCl: "1", NH3: "111", CH4: "1111", CO2: "22" };
  assert.deepEqual(SHARE_ORDERS.map(o => o.id).sort(), Object.keys(want).sort());
  for (const o of SHARE_ORDERS) {
    const s = order("share", o.id), start = shareTable(s);
    // the start: single electrons only, nobody full
    assert.ok(start.atoms.every(a => !a.full && a.single === ELEMENTS[a.el].valence && 2 * a.lone + a.single === ELEMENTS[a.el].valenceE), o.id);
    while (s.pairs.length < want[o.id].length) assert.ok(addPartner(s));
    for (let k = 0; k < s.pairs.length; k++) while (Number(s.pairs[k]) < Number(want[o.id][k])) assert.ok(share(s, k));
    const t = shareTable(s), p = piece(s), st = structure(bondFor(o.c, o.p));
    assert.equal(p.id, o.id);
    assert.ok(t.atoms.every(a => a.around === target(a.el) && a.single === 0));
    // pairs and lone pairs agree with the Lewis structure of part 1 (atom order may differ)
    assert.deepEqual(t.orders.slice().sort(), st.bonds.map(b => b.order).sort());
    assert.deepEqual(t.atoms.map(a => `${a.el}${a.lone}`).sort(), st.atoms.map(a => `${a.el}${a.lone}`).sort());
    // electrons: every valence electron is on the velvet exactly once
    assert.equal(t.electrons, t.atoms.reduce((n, a) => n + ELEMENTS[a.el].valenceE, 0));
    assert.equal(share(s, 0), false); // nobody has a single electron left
    assert.equal(talk(s).text, o.end);
    assert.deepEqual(revealed(s), [{ q: 1, right: true }]);
  }
});

test("job 2: a double bond counts pairs, not atoms; fewer pairs leave both sides short", () => {
  const s = order("share", "N2");
  for (const [n, around] of [[1, 6], [2, 7], [3, 8]]) { share(s, 0); const t = shareTable(s); assert.deepEqual([t.pairs, t.atoms.length, t.atoms[0].around, t.atoms[1].around], [n, 2, around, around]); }
  assert.ok(unshare(s, 0));
  assert.equal(isWon(s), false);
});

test("job 2: handing an electron over never helps the giver", () => {
  for (const o of SHARE_ORDERS) for (const dir of [1, -1]) {
    const s = order("share", o.id), n = tryGive(s, 0, dir), pairs = s.pairs;
    assert.ok(n.from < n.goal, `${o.id}: the giver is short`);
    assert.equal(n.from, ELEMENTS[n.el].valenceE - 1);
    assert.equal(n.got, ELEMENTS[n.to].valenceE + 1);
    assert.match(talk(s).text, new RegExp(`còn ${n.from}, .* có ${n.got}`));
    assert.equal(s.pairs, pairs);
  }
});

test("job 2: too many atoms: one H too many stays alone and can go back", () => {
  const s = order("share", "NH3");
  addPartner(s); addPartner(s); addPartner(s);
  assert.equal(addPartner(s), false);
  share(s, 0); share(s, 1); share(s, 2);
  assert.equal(share(s, 3), false);
  assert.equal(isWon(s), false);
  s._note = null;
  assert.match(talk(s).text, /N đã đủ 8.*kéo bớt/);
  assert.ok(removePartner(s, 3));
  assert.ok(isWon(s));
  assert.equal(addPartner(order("share", "O2")), false);
});

test("job 3: medals land in the box of the bond, HF accepts both honest answers", () => {
  const s = at("ruler");
  const types = MEDALS.map(m => TYPES.indexOf(bondFor(...m).type));
  assert.deepEqual(types, [0, 1, 0, 2, 1, 1]);
  assert.deepEqual(MEDALS.map(m => deltaChi(...m)), [0, 0.96, 0.35, 2.23, 1.24, 1.78]);
  assert.equal(hang(s, 1, 2).right, false);
  assert.equal(hang(s, 1, 1), null); // once hung it stays
  const hf = bondFor("H", "F");
  assert.deepEqual([0, 1, 2].map(c => hangRight(hf, c)), [false, true, true]);
  assert.match((hang(s, 5, 2), talk(s).text), /1,78.*phân tử/);
  for (const i of [0, 2, 3, 4]) hang(s, i, types[i]);
  assert.equal(hungCount(s), OWN);
  assert.ok(isWon(s));
  assert.equal(deltaText("H", "Cl"), "Δχ = |2,20 − 3,16| = 0,96");
});

test("job 3: for all 55 pairs the words agree with the number", () => {
  for (const [a, b] of pairs) for (const [p, q] of [[a, b], [b, a]]) {
    const s = at("ruler", { a: p, b: q }), bond = bondFor(p, q), d = bond.deltaChi;
    s.medal = OWN;
    const r = hang(s, OWN, 0), text = talk(s).text, more = ELEMENTS[p].chi > ELEMENTS[q].chi ? p : q;
    if (bond.reason) { assert.equal(r, null); assert.equal(s.hung[OWN], "-"); assert.match(text, /Đổi nguyên tố khác/); continue; }
    assert.ok(text.includes(two(d)) || d === 0, text);
    if (bond.exception) assert.match(text, /ngoại|gần đúng/);
    else if (d >= 1.7) assert.ok(text.includes(`sang hẳn ${more}`));
    else if (d >= 0.4) assert.ok(text.includes(`lệch về ${more}`));
    else assert.match(text, /không phân cực/);
    // the drawn pair leans to the more electronegative side, more so the bigger Δχ is
    const x = pairShift(p, q);
    assert.equal(Math.sign(x), Math.sign(ELEMENTS[q].chi - ELEMENTS[p].chi));
    assert.ok(Math.abs(x) <= 1 && (bond.type === "ionic") === (Math.abs(x) === 1));
  }
  const s = at("ruler");
  assert.equal(setOwn(s, "a", "Xx"), false);
  assert.ok(setOwn(s, "a", "K"));
  assert.deepEqual(medalOf(s), ["K", "Cl"]);
});

test("job 4: six Cl⁻ around one Na⁺, Na⁺ is pushed away, the shifted layer splits", () => {
  const s = at("salt");
  assert.equal(putIon(s, "Cl", 0), false); // guess first
  assert.ok(answer(s, "one"));
  assert.equal(putIon(s, "Na", 0), false);
  assert.match(talk(s).text, /cùng dấu nên đẩy nhau/);
  for (let k = 0; k < NEIGHBOURS; k++) { assert.equal(question(s), null); assert.ok(putIon(s, "Cl", k)); assert.equal(putIon(s, "Cl", k), false); }
  assert.equal(placed(s), 6);
  assert.deepEqual(revealed(s), [{ q: 1, right: false }]);
  assert.equal(question(s).n, 2);
  assert.equal(hitGrain(s), false);
  answer(s, "split");
  assert.ok(hitGrain(s));
  assert.ok(isWon(s));
  // neighbours in the lattice always differ, and moving a layer by one ion makes every facing pair alike
  for (let r = -3; r < 4; r++) for (let c = -3; c < 4; c++) { assert.equal(latticeCharge(r, c), -latticeCharge(r + 1, c)); assert.equal(latticeCharge(r, c), -latticeCharge(r, c + 1)); }
  assert.deepEqual([facing(0, 8), facing(1, 8), facing(2, 8)], [{ like: 0, unlike: 8 }, { like: 8, unlike: 0 }, { like: 0, unlike: 8 }]);
  // 0,3 mm cube: 2,7·10⁻⁵ cm³ · 2,17 g/cm³ / 58,5 g/mol · 6,022·10²³
  assert.ok(Math.abs(ionsInGrain(0.3) / 6.03e17 - 1) < 0.01);
  assert.equal(grainText(), "6·10¹⁷");
});

const heat = (s, lever, seconds) => { s.lever = lever; for (let i = 0; i < seconds * 120; i++) warm(s, 1 / 120); };
test("job 5: ice melts at 0 °C, salt only at 801 °C, and no O–H bond is lost", () => {
  const s = at("melt");
  assert.equal(question(s).n, 1); answer(s, "ice");
  assert.equal(question(s).n, 2); answer(s, "OH");
  heat(s, -10, 5);
  assert.equal(s.ice, 0);
  assert.match(talk(s).text, /−10 °C chưa có gì chảy/);
  heat(s, 50, 1.2);
  let held = 0; // the thermometer waits at 0 °C while the ice melts
  for (let i = 0; i < 600 && s.ice < 1; i++) { warm(s, 1 / 120); if (s.temp === 0) held++; }
  assert.ok(held > 60);
  heat(s, 50, 8);
  assert.deepEqual([s.temp, s.ice, s.salt, waterPhase(s), saltPhase(s), s.seen], [50, 1, 0, "water", "solid", 1]);
  assert.deepEqual(revealed(s), [{ q: 1, right: true }, { q: 2, right: false }]);
  assert.deepEqual(verdict(s), { right: 1, of: 2 });
  heat(s, 800, 20);
  assert.deepEqual([s.temp, s.salt, waterPhase(s), isWon(s)], [800, 0, "steam", false]);
  heat(s, 810, 5);
  assert.deepEqual([s.temp, saltPhase(s), isWon(s)], [810, "melt", true]);
  assert.deepEqual(waterBonds(), { molecules: WATERS, OH: 2 * WATERS });
  // and back: salt freezes at 801 °C, water at 0 °C; the job stays done
  heat(s, 790, 5);
  assert.deepEqual([s.temp, s.salt], [790, 0]);
  assert.ok(isWon(s));
  heat(s, -20, 40);
  assert.deepEqual([s.temp, waterPhase(s)], [-20, "ice"]);
});

test("job 6: ions that move conduct, nothing else does", () => {
  assert.deepEqual(SAMPLES.map(x => [x.id, conducts(x)]), [["salt", false], ["melt", true], ["brine", true], ["sugar", false], ["hcl", true]]);
  for (const x of SAMPLES) assert.equal(/Đèn sáng/.test(x.why), conducts(x), x.id);
  const s = at("lamp");
  assert.equal(testLamp(s, 1), null); // no cup yet
  SAMPLES.forEach((x, i) => { assert.ok(takeCup(s, i)); assert.equal(question(s).n, i + 1); assert.ok(!/không đi đâu|không có ion|tách/.test(talk(s).text)); answer(s, "1"); assert.equal(tested(s), 1); });
  assert.equal(testedCount(s), 5);
  assert.equal(lampScore(s), 3);
  assert.ok(isWon(s));
  assert.match(talk(s).text, /phải có ion, và ion phải chạy được/);
});

test("no answer is on show before the guess", () => {
  for (const o of GIVE_ORDERS) { const s = at("give", { give: o.id }), q = question(s); assert.ok(q.options.some(x => x.value === o.right)); assert.equal(verdict(s), null); assert.equal(facts(s).made, "chưa xong"); assert.equal(facts(s).type, "chưa rõ"); }
  for (const o of SHARE_ORDERS) { const s = at("share", { share: o.id }), q = question(s); assert.ok(q.options.some(x => x.value === o.right)); assert.equal(facts(s).made, "chưa xong"); }
  for (let i = 0; i <= OWN; i++) { const s = at("ruler"); s.medal = i; assert.equal(verdict(s), null); assert.equal(facts(s).type, "chưa rõ"); assert.ok(!talk(s).text.includes(two(deltaChi(...medalOf(s))))); }
});

test("jobs 1 and 2 ask for two different pieces; every order comes round", () => {
  for (const job of ["give", "share"]) {
    const s = at(job), list = job === "give" ? GIVE_ORDERS : SHARE_ORDERS, seen = new Set();
    markMade(s, s[job]);
    assert.equal(jobWon(s), false);
    for (let i = 0; i < list.length; i++) { seen.add(s[job]); markMade(s, s[job]); s[job] = nextOrder(s); startJob(s, job); }
    assert.equal(seen.size, list.length);
  }
});

test("a forged or damaged state is put right", () => {
  const bad = [null, 7, "x", [], { job: "nope" }, { job: "give", g1: "give", nM: 1e9, nX: -4, given: "9999" }, { job: "give", give: "Al2O3", g1: "one", nM: 3, nX: 1, given: "000000000" }, { job: "give", nM: 3, given: "0" },
    { job: "share", share: "CO2", g1: "two", pairs: "3333333" }, { job: "share", share: "N2", g1: "two", pairs: "x" }, { job: "ruler", hung: "0123456", medal: 99, a: "Zz" }, { job: "ruler", a: "Na", b: "K", hung: "------2" },
    { job: "salt", g1: "none", slots: "111111", g2: "split", split: true }, { job: "salt", g1: "six", slots: "111011", g2: "split", split: true }, { job: "melt", temp: 900, g1: "none" }, { job: "melt", g1: "ice", g2: "OH", temp: NaN, lever: 1e99 },
    { job: "lamp", cup: 77, lamp: "11111111" }, { made: "NaCl NaCl Zz <b>", done: "9991321" }, { g1: { a: 1 }, made: ["NaCl"], done: 5 }, { job: "__proto__", give: "constructor" }];
  for (const q of bad) check(sanitize(q));
  assert.equal(sanitize({ made: "NaCl NaCl Zz" }).made, "NaCl");
  assert.equal(sanitize({ done: "9991321" }).done, "123");
  assert.equal(sanitize({ job: "give", nM: 3 }).nM, 1); // nothing moves before the guess
  assert.equal(sanitize({ job: "salt", g1: "six", slots: "111011", g2: "split", split: true }).split, false);
  assert.equal(giveTable(sanitize({ job: "give", give: "Al2O3", g1: "one", nM: 3, nX: 1, given: "000000000" })).nons[0].outer, 8);
  // a dish caught in the middle of melting does not finish by itself after loading
  for (const [temp, more] of [[0, { ice: 0.7 }], [801, { salt: 0.9 }], [799, {}], [-3, {}]]) { const s = sanitize({ job: "melt", g1: "ice", g2: "OH", temp, lever: 900, ...more }), seen = s.seen; for (let i = 0; i < 2400; i++) warm(s, 1 / 120); assert.equal(s.seen, seen, `${temp}`); }
});

/** What must hold for every state that can be reached or loaded. */
function check(s) {
  assert.deepEqual(Object.keys(clone(s)).sort(), Object.keys(initialState()).sort());
  const g = giveTable(s), h = shareTable(s);
  assert.equal(s.given.length, s.nM * ELEMENTS[g.o.m].valenceE);
  assert.ok(g.nons.every(a => a.outer <= 8 && a.lack >= 0));
  assert.equal(g.charge, 0);
  assert.equal(g.electrons, s.nM * ELEMENTS[g.o.m].valenceE + s.nX * ELEMENTS[g.o.x].valenceE);
  assert.ok(h.atoms.every(a => a.single >= 0 && a.around <= a.target));
  assert.equal(h.electrons, h.atoms.reduce((n, a) => n + ELEMENTS[a.el].valenceE, 0));
  assert.ok(s.temp >= HEAT.min && s.temp <= HEAT.max && s.ice >= 0 && s.ice <= 1 && s.salt >= 0 && s.salt <= 1);
  const words = [talk(s).text, footnote(s, true), footnote(s, false), ...Object.values(facts(s)), ...actions(s).map(a => a.label), question(s)?.text ?? ""];
  for (const w of words) assert.ok(typeof w === "string" && !/undefined|NaN|null|Infinity|\d\.\d/.test(w), w);
  assert.ok(talk(s).text.length > 10 && talk(s).text.length < 190, `${talk(s).text.length}: ${talk(s).text}`);
  verdict(s); revealed(s); isWon(s); piece(s); medalOf(s); hungAs(s); sampleOf(s);
  assert.ok(JOB_IDS.includes(s.job));
}

test("fuzz: random hands on the bench keep every rule, and saving and loading changes nothing", () => {
  const rnd = lcg(20261229), int = n => Math.floor(rnd() * n), any = list => list[int(list.length)];
  let won = 0;
  for (let round = 0; round < 260; round++) {
    const s = at(any(JOB_IDS), { give: any(GIVE_ORDERS).id, share: any(SHARE_ORDERS).id, a: any(SYMBOLS), b: any(SYMBOLS) });
    for (let i = 0; i < 45; i++) {
      const q = question(s);
      if (q && rnd() < 0.7) answer(s, any(q.options).value);
      if (s.job === "give") any([() => give(s, int(4), int(4)), () => give(s, int(3), int(3)), () => give(s, 0, int(2)), () => takeBack(s, int(3), int(3)), () => passOn(s, int(3), int(3)), () => addIon(s, any(["m", "x"])), () => removeIon(s, any(["m", "x"]), int(3)), () => tryShare(s, int(3), int(3)), () => tryBack(s, int(3), int(3))])();
      if (s.job === "share") any([() => share(s, int(5)), () => share(s, int(2)), () => share(s, 0), () => unshare(s, int(4)), () => addPartner(s), () => removePartner(s, int(4)), () => tryGive(s, int(4), any([1, -1]))])();
      if (s.job === "ruler") any([() => hang(s, int(8), int(4)), () => setOwn(s, any(["a", "b"]), any(SYMBOLS)), () => { s.medal = int(OWN + 1); s._note = null; }])();
      if (s.job === "salt") any([() => putIon(s, any(["Na", "Cl", "Cl"]), int(7)), () => hitGrain(s)])();
      if (s.job === "melt" && !question(s)) heat(s, any([-20, 0, 90, 300, 800, 900]), rnd() * 6);
      if (s.job === "lamp") takeCup(s, int(6));
      if (isWon(s)) { won++; const p = piece(s); if (p) markMade(s, p.id); markDone(s); }
      check(s);
      const back = sanitize(clone(s));
      check(back);
      if (s.job !== "melt") { assert.deepEqual(clone(back), clone(s)); assert.deepEqual(revealed(back), revealed(s)); }
      else assert.equal(back.seen, Math.max(s.seen, back.seen));
      // loading never leaves anything to be announced: a finished job is already marked
      assert.equal(markDone(back), false);
    }
  }
  assert.ok(won > 100, `finished states met: ${won}`);
});
