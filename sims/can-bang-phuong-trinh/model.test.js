import test from "node:test";
import assert from "node:assert/strict";
import {
  REACTIONS, MAX, KEYS, SUBSTANCES, SHAPES, RADIUS, MISSIONS, MISSION_IDS, GUESSES, ALL_SOLVED,
  parseFormula, atomCounts, elements, species, status, reactionById, coefficients, initialState, pretty, gcdAll,
  assemble, outcome, guessRight, explain, hint, altered, whyNotAttach, whyNotSubscript, list, perUnit,
  setCount, setReaction, startMission, covered, missionResult, reactionBit, isSolved, solvedCount, sanitize,
} from "./model.js";

const put = (s, coeffs) => coeffs.forEach((n, i) => setCount(s, i, n));
/** Every way to fill the trays of a reaction. */
const everyFilling = r => species(r).reduce((all, _) => all.flatMap(c => Array.from({ length: MAX }, (_, k) => [...c, k + 1])), [[]]);

test("atom counting: subscripts, multi-letter elements, repeats and brackets", () => {
  assert.deepEqual(parseFormula("H2O"), { H: 2, O: 1 });
  assert.deepEqual(parseFormula("Fe3O4"), { Fe: 3, O: 4 });
  assert.deepEqual(parseFormula("AlCl3"), { Al: 1, Cl: 3 });
  assert.deepEqual(parseFormula("CO"), { C: 1, O: 1 });
  assert.deepEqual(parseFormula("C2H5OH"), { C: 2, H: 6, O: 1 });
  assert.deepEqual(parseFormula("Fe(OH)3"), { Fe: 1, O: 3, H: 3 });
  assert.deepEqual(parseFormula("Al2(SO4)3"), { Al: 2, S: 3, O: 12 });
  assert.deepEqual(parseFormula("C12H22O11"), { C: 12, H: 22, O: 11 });
  for (const bad of ["", "h2o", "H2O)", "(OH", "H2 O"]) assert.throws(() => parseFormula(bad));
});

test("every formula of the workshop has the right atoms, written out by hand", () => {
  const expected = {
    H2: { H: 2 }, O2: { O: 2 }, N2: { N: 2 }, H2O: { H: 2, O: 1 }, NH3: { N: 1, H: 3 }, CH4: { C: 1, H: 4 }, CO: { C: 1, O: 1 }, CO2: { C: 1, O: 2 },
    HCl: { H: 1, Cl: 1 }, C2H5OH: { C: 2, H: 6, O: 1 }, P2O5: { P: 2, O: 5 }, P: { P: 1 }, Fe: { Fe: 1 }, Al: { Al: 1 }, Zn: { Zn: 1 }, Na: { Na: 1 },
    Fe3O4: { Fe: 3, O: 4 }, Fe2O3: { Fe: 2, O: 3 }, "Fe(OH)3": { Fe: 1, O: 3, H: 3 }, Al2O3: { Al: 2, O: 3 }, AlCl3: { Al: 1, Cl: 3 }, ZnCl2: { Zn: 1, Cl: 2 },
    NaOH: { Na: 1, O: 1, H: 1 }, KClO3: { K: 1, Cl: 1, O: 3 }, KCl: { K: 1, Cl: 1 },
  };
  const used = [...new Set(REACTIONS.flatMap(species))].sort();
  assert.deepEqual(used, Object.keys(expected).sort());
  assert.deepEqual(used, Object.keys(SUBSTANCES).sort());
  for (const f of used) assert.deepEqual(parseFormula(f), expected[f], f);
});

test("the picture of a molecule holds exactly the atoms of its formula, none hidden behind another", () => {
  for (const f of Object.keys(SUBSTANCES)) {
    const drawn = {};
    for (const [el] of SHAPES[f]) drawn[el] = (drawn[el] ?? 0) + 1;
    assert.deepEqual(drawn, parseFormula(f), f);
    for (const [i, a] of SHAPES[f].entries()) for (const b of SHAPES[f].slice(i + 1)) {
      const d = Math.hypot(a[1] - b[1], a[2] - b[2]);
      assert.ok(d > 0.7 * Math.max(RADIUS[a[0]], RADIUS[b[0]]) + 0.3, `${f}: ${a[0]}–${b[0]} ${d}`); // symbols stay readable
    }
  }
});

test("shapes that show: water is bent at 104,5°, carbon dioxide is straight", () => {
  const angle = (f, mid) => {
    const c = SHAPES[f].find(a => a[0] === mid);
    const [p, q] = SHAPES[f].filter(a => a !== c).map(a => Math.atan2(a[2] - c[2], a[1] - c[1]));
    const d = Math.abs(p - q) * (180 / Math.PI);
    return Math.min(d, 360 - d);
  };
  assert.ok(Math.abs(angle("H2O", "O") - 104.5) < 0.01);
  assert.ok(Math.abs(angle("CO2", "C") - 180) < 1e-9);
});

test("metals and their compounds are marked as formula units or single atoms, not molecules", () => {
  const metals = ["Fe", "Al", "Zn", "Na", "K"];
  for (const [f, { kind }] of Object.entries(SUBSTANCES)) {
    const els = Object.keys(parseFormula(f));
    const metal = els.some(el => metals.includes(el));
    assert.equal(kind, SHAPES[f].length === 1 ? "atom" : metal ? "unit" : "molecule", f);
  }
});

test("coefficients multiply the atom counts on each side", () => {
  const r = reactionById("al-hcl");
  assert.deepEqual(atomCounts(r, [2, 6, 2, 3]), {
    left: { Al: 2, H: 6, Cl: 6 },
    right: { Al: 2, Cl: 6, H: 6 },
  });
  assert.deepEqual(atomCounts(reactionById("h2-o2"), [1, 1, 1]), { left: { H: 2, O: 2 }, right: { H: 2, O: 1 } });
});

test("at least eight reactions, and every stored solution is the smallest balanced one", () => {
  assert.ok(REACTIONS.length >= 8);
  assert.equal(new Set(REACTIONS.map(r => r.id)).size, REACTIONS.length);
  for (const r of REACTIONS) {
    assert.equal(r.solution.length, species(r).length, r.id);
    assert.ok(species(r).length <= 4 && Math.max(...r.solution) <= MAX, r.id);
    const { left, right } = atomCounts(r, r.solution);
    assert.deepEqual(Object.keys(left).sort(), Object.keys(right).sort(), r.id);
    for (const el of elements(r)) assert.equal(left[el], right[el], `${r.id}: ${el}`);
    assert.equal(status(r, r.solution), "balanced", r.id);
  }
});

test("textbook equations, written out by hand", () => {
  const known = {
    "h2-o2": [2, 1, 2], "zn-hcl": [1, 2, 1, 1], "n2-h2": [1, 3, 2], "ch4-o2": [1, 2, 1, 2], "fe-o2": [3, 2, 1], feoh3: [2, 1, 3], "na-h2o": [2, 2, 2, 1],
    kclo3: [2, 2, 3], "al-o2": [4, 3, 2], "fe2o3-co": [1, 3, 2, 3], "c2h5oh-o2": [1, 3, 2, 3], "p-o2": [4, 5, 2], "al-hcl": [2, 6, 2, 3],
  };
  assert.deepEqual(Object.fromEntries(REACTIONS.map(r => [r.id, r.solution])), known);
});

test("the stored solution is the only reduced one: every other fitting set is a multiple of it", () => {
  for (const r of REACTIONS) for (const c of everyFilling(r)) {
    if (status(r, c) === "unbalanced") continue;
    const k = c[0] / r.solution[0];
    assert.deepEqual(c, r.solution.map(n => n * k), `${r.id} ${c}`);
    assert.equal(gcdAll(c), k);
    assert.equal(status(r, c), k === 1 ? "balanced" : "multiple");
  }
});

test("reactions run from easy to hard by the number of molecules needed", () => {
  const size = REACTIONS.map(r => r.solution.reduce((a, b) => a + b, 0));
  assert.deepEqual(size, [...size].sort((a, b) => a - b));
  assert.equal(REACTIONS[0].id, "h2-o2");
});

test("non-minimal multiples are balanced but not simplest", () => {
  assert.equal(status(reactionById("h2-o2"), [4, 2, 4]), "multiple");
  for (const r of REACTIONS) {
    for (const k of [2, 3]) assert.equal(status(r, r.solution.map(c => c * k)), "multiple", r.id);
  }
});

test("wrong coefficients are rejected", () => {
  assert.equal(status(reactionById("h2-o2"), [1, 1, 1]), "unbalanced");
  assert.equal(status(reactionById("h2-o2"), [2, 2, 2]), "unbalanced");
  assert.equal(status(reactionById("h2-o2"), [2, 1]), "unbalanced");
  assert.equal(status(reactionById("h2-o2"), [1, 0.5, 1]), "unbalanced");
  assert.equal(status(reactionById("h2-o2"), [0, 0, 0]), "unbalanced");
  for (const r of REACTIONS) {
    for (let i = 0; i < r.solution.length; i++) {
      const wrong = r.solution.map((c, j) => (j === i ? c + 1 : c));
      assert.equal(status(r, wrong), "unbalanced", `${r.id} #${i}`);
    }
  }
});

test("atoms are never made or lost: what is assembled plus what is left over is what went in", () => {
  for (const r of REACTIONS) for (const c of everyFilling(r)) {
    if (c.reduce((a, b) => a + b, 0) % 3) continue; // a third of the fillings is plenty
    const { atoms, slots, extra, missing } = assemble(r, c);
    const { left, right } = atomCounts(r, c);
    const placed = slots.filter(q => q.atom >= 0);
    assert.equal(atoms.length, placed.length + atoms.filter(a => a.slot < 0).length);
    for (const el of elements(r)) {
      assert.equal(atoms.filter(a => a.el === el).length, left[el], `${r.id} ${c} ${el} before`);
      assert.equal(slots.filter(q => q.el === el).length, right[el], `${r.id} ${c} ${el} after`);
      assert.equal(extra[el] ?? 0, Math.max(0, left[el] - right[el]));
      assert.equal(missing[el] ?? 0, Math.max(0, right[el] - left[el]));
    }
    assert.equal(outcome(r, c).fits, status(r, c) !== "unbalanced", `${r.id} ${c}`);
  }
});

test("each atom goes to one place of its own element, and no place gets two", () => {
  const { atoms, slots } = assemble(reactionById("ch4-o2"), [1, 1, 1, 1]);
  const taken = new Set();
  atoms.forEach((a, k) => {
    if (a.slot < 0) return;
    assert.equal(slots[a.slot].el, a.el);
    assert.equal(slots[a.slot].atom, k);
    assert.ok(!taken.has(a.slot));
    taken.add(a.slot);
  });
  assert.equal(taken.size, slots.filter(q => q.atom >= 0).length);
});

test("the classic first try: 1 H2 + 1 O2 -> 1 H2O leaves one oxygen atom", () => {
  assert.deepEqual(assemble(reactionById("h2-o2"), [1, 1, 1]).extra, { O: 1 });
  assert.deepEqual(outcome(reactionById("h2-o2"), [1, 1, 1]), { extra: 1, missing: 0, fits: false });
  assert.deepEqual(assemble(reactionById("h2-o2"), [1, 1, 2]).missing, { H: 2 });
  assert.deepEqual(outcome(reactionById("ch4-o2"), [1, 1, 1, 1]), { extra: 2, missing: 1, fits: false });
});

test("a guess is right when that is what happens; left over and missing can both be true", () => {
  const [h, c] = [reactionById("h2-o2"), reactionById("ch4-o2")];
  assert.deepEqual(["fit", "extra", "short", "none"].map(g => guessRight(h, [1, 1, 1], g)), [false, true, false, false]);
  assert.deepEqual(["fit", "extra", "short"].map(g => guessRight(h, [2, 1, 2], g)), [true, false, false]);
  assert.deepEqual(["fit", "extra", "short"].map(g => guessRight(h, [4, 2, 4], g)), [true, false, false]);
  assert.deepEqual(["fit", "extra", "short"].map(g => guessRight(c, [1, 1, 1, 1], g)), [false, true, true]);
});

test("the words name exactly what is left over or missing", () => {
  const h = reactionById("h2-o2");
  assert.match(explain(h, [1, 1, 1]).text, /^Thừa 1 O\. Mỗi O₂ mang đến 2 O/);
  assert.match(explain(h, [1, 1, 2]).text, /^Thiếu 2 H\./);
  assert.match(explain(reactionById("ch4-o2"), [1, 1, 1, 1]).text, /^Thừa 2 H, lại thiếu 1 O\./);
  assert.equal(explain(h, [2, 1, 2]).tone, "good");
  assert.match(explain(h, [2, 1, 2]).text, /2 : 1 : 2 là bộ số nguyên nhỏ nhất/);
  assert.match(explain(h, [4, 2, 4]).text, /2 nhóm giống hệt nhau.*chia mọi hệ số cho 2/);
  assert.match(explain(h, [6, 3, 6]).text, /chia mọi hệ số cho 3/);
  assert.equal(list({ H: 2, O: 1, C: 3 }), "2 H, 1 O và 3 C");
});

test("hints are true and possible: divisibility holds, and nothing beyond the tray is asked for", () => {
  for (const r of REACTIONS) for (const c of everyFilling(r)) {
    const text = hint(r, c);
    if (status(r, c) !== "unbalanced") { assert.equal(text, ""); continue; }
    assert.ok(text, `${r.id} ${c}`);
    const { left, right } = atomCounts(r, c);
    let m;
    if ((m = text.match(/số (\w+) ở khay (Trước|Sau) phải chia hết cho (\d+)/))) {
      assert.notEqual((m[2] === "Sau" ? right : left)[m[1]] % Number(m[3]), 0);
      assert.equal(atomCounts(r, r.solution).left[m[1]] % Number(m[3]), 0); // and it does hold in the solution
    } else if ((m = text.match(/^Khay (Trước|Sau) (?:cần|có) (\d+) (\w+), mỗi .* (?:mang đến|nhận) (\d+)/))) {
      assert.equal((m[1] === "Sau" ? right : left)[m[3]], Number(m[2]));
      assert.ok(Number.isInteger(Number(m[2]) / Number(m[4])) && Number(m[2]) / Number(m[4]) <= MAX, `${r.id} ${c}: ${text}`);
    } else if ((m = text.match(/^(Thêm|Bớt) (.+?):/))) {
      const i = species(r).findIndex(f => pretty(f) === m[2]);
      assert.ok(m[1] === "Thêm" ? c[i] < MAX : c[i] > 1, `${r.id} ${c}: ${text}`);
    } else assert.ok(text === r.tip || /^(Khay|Đã đủ) .*: bớt /.test(text), `${r.id} ${c}: ${text}`);
  }
});

test("a left-over atom may not be stuck onto a molecule: that changes the subscript and the substance", () => {
  assert.equal(altered("H2O", "O"), "H2O2");
  assert.equal(altered("H2O", "H"), "H3O");
  assert.equal(altered("CO2", "O"), "CO3");
  assert.equal(altered("NH3", "H"), "NH4");
  assert.equal(altered("Fe2O3", "Fe"), "Fe3O3");
  assert.equal(altered("CO2", "H"), "CO2H");
  assert.match(whyNotAttach("H2O", "O"), /H₂O₂.*oxy già.*không đổi chỉ số/);
  assert.match(whyNotAttach("CO2", "O"), /CO₃.*không đổi chỉ số/);
  assert.match(whyNotSubscript("H2O"), /gồm 2 H và 1 O.*chất khác/);
  assert.match(whyNotSubscript("Fe"), /tăng hệ số/);
  assert.equal(perUnit("Fe(OH)3", "O"), 3);
});

test("changing a count clears the result and the guess, and stays between 1 and MAX", () => {
  const s = { ...initialState(), ran: true, guess: "extra" };
  assert.equal(setCount(s, 0, 2), true);
  assert.deepEqual([s.c1, s.ran, s.guess], [2, false, "none"]);
  assert.equal(setCount(s, 0, 2), false);
  setCount(s, 0, 99);
  assert.equal(s.c1, MAX);
  setCount(s, 0, -4);
  assert.equal(s.c1, 1);
  assert.equal(setCount(s, 3, 5), false); // H2 + O2 -> H2O has no fourth substance
  assert.equal(setCount(s, 0.5, 5), false);
  assert.equal(s.c4, 1);
});

test("mission 1: water without a rest, only the reduced set counts", () => {
  const s = initialState();
  startMission(s, "water");
  assert.equal(missionResult(s), "");
  put(s, [2, 1, 2]);
  assert.equal(missionResult(s), "done");
  put(s, [4, 2, 4]);
  assert.equal(missionResult(s), "");
});

test("mission 2: burn two CH4 completely, then reduce", () => {
  const s = initialState();
  startMission(s, "biogas");
  assert.deepEqual(coefficients(s), [2, 1, 1, 1]);
  assert.equal(missionResult(s), "");
  put(s, [1, 2, 1, 2]);
  assert.equal(missionResult(s), ""); // balanced, but two CH4 have not burnt yet
  put(s, [2, 4, 2, 4]);
  assert.equal(missionResult(s), "step");
  s.missionStep = 1;
  assert.equal(missionResult(s), "");
  put(s, [3, 6, 3, 6]);
  assert.equal(missionResult(s), "");
  put(s, [1, 2, 1, 2]);
  assert.equal(missionResult(s), "done");
});

test("mission 3: aluminium in acid with the counts covered until the run", () => {
  const s = initialState();
  startMission(s, "master");
  assert.equal(covered(s), true);
  put(s, [2, 6, 2, 3]);
  assert.equal(covered(s), true);
  assert.equal(missionResult(s), "done");
  s.ran = true;
  assert.equal(covered(s), false);
});

test("choosing another reaction leaves the mission; free play has none", () => {
  const s = initialState();
  startMission(s, "water");
  setReaction(s, "p-o2");
  assert.deepEqual([s.mission, s.reaction, ...KEYS.map(k => s[k])], ["none", "p-o2", 1, 1, 1, 1]);
  put(s, [4, 5, 2]);
  assert.equal(missionResult(s), "");
  startMission(s, "constructor");
  assert.equal(s.mission, "none");
  for (const id of MISSION_IDS) assert.ok(REACTIONS.some(r => r.id === MISSIONS[id].reaction));
});

test("one light bulb per solved reaction", () => {
  const s = initialState();
  assert.equal(solvedCount(s), 0);
  for (const r of REACTIONS) {
    assert.equal(isSolved(s, r.id), false);
    s.solved += reactionBit(r.id);
    assert.equal(isSolved(s, r.id), true);
  }
  assert.equal(s.solved, ALL_SOLVED);
  assert.equal(solvedCount(s), REACTIONS.length);
});

test("initial state is a real, not yet balanced reaction that has not been run", () => {
  const s = initialState();
  const r = reactionById(s.reaction);
  assert.equal(r.id, s.reaction);
  assert.deepEqual(coefficients(s, r), [1, 1, 1]);
  assert.equal(status(r, coefficients(s, r)), "unbalanced");
  assert.equal(s.ran, false);
  assert.equal(pretty("Fe3O4"), "Fe₃O₄");
});

test("forged host state cannot break the workshop", () => {
  const base = initialState();
  assert.deepEqual(sanitize(base), base);
  for (const junk of [null, undefined, 7, "x", [], {}]) assert.deepEqual(sanitize(junk), base);
  const s = sanitize({ reaction: "__proto__", c1: 1e9, c2: -5, c3: 2.4, c4: "6", guess: "toString", ran: "yes", hideCount: 1, mission: "hasOwnProperty", missionStep: 9, solved: -1, medals: 1e9, evil: 1 });
  assert.deepEqual(s, { ...base, c1: MAX, c2: 1, c3: 2 });
  assert.deepEqual(Object.keys(s).sort(), Object.keys(base).sort());
  assert.equal(sanitize({ reaction: "h2-o2", c4: 5 }).c4, 1); // unused coefficient
  assert.equal(sanitize({ reaction: "al-hcl", mission: "water" }).mission, "none");
  assert.equal(sanitize({ reaction: "h2-o2", mission: "water", missionStep: 1 }).missionStep, 0);
  assert.equal(sanitize({ solved: ALL_SOLVED + 1 }).solved, 0);
  for (const c of [NaN, Infinity, "3", null, {}]) assert.equal(sanitize({ c1: c }).c1, 1);
  const kept = { ...base, reaction: "ch4-o2", c1: 2, c2: 4, c3: 2, c4: 4, ran: true, mission: "biogas", missionStep: 1, solved: 5, medals: 1, guess: "fit" };
  assert.deepEqual(sanitize(kept), kept);
  assert.equal(Object.keys(GUESSES).length, 4);
});
