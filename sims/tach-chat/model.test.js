import test from "node:test";
import assert from "node:assert/strict";
import {
  COMPONENTS, BOILING, JOBS, METHODS, AMOUNTS, PLACES, RECOMMENDED, CHALLENGE_ID, VESSELS, VESSEL_OF, HELD, RICH, TOLERANCE, SALT_LIMIT, SPLASH, CARRY, STOP_AT, SPIRIT_TOTAL,
  initialState, sanitize, recipe, apply, works, outcome, runSequence, afterStep1, canDo, analyse, layers, fill, crystals, volumeOf, volumeBelow, levelFor, capacity, topOf,
  boilTemp, vapourShare, percent, sum, chooseJob, setTool, newBatch, stepNo, readyForStep2, begun, canPour, canPourBack, pour, toggleHeat, sweep, advance, danger,
  gets, alone, markSolved, tapVerdict, verdict, coach, ledger, totalNow, atEnd,
} from "./model.js";

const M = METHODS.map(m => m.id); // loc, co-can, chiet, nam-cham, chung-cat
const TWO = JOBS.filter(j => j.id !== CHALLENGE_ID).map(j => j.id);
const DT = 1 / 120;
const near = (a, b, eps = 1e-6, msg = "") => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} ≠ ${b}`);
const total = (fractions, id) => fractions.reduce((m, f) => m + (f.comps[id] ?? 0), 0);
const at = (fractions, place) => Object.keys(fractions.find(f => f.place === place)?.comps ?? {}).sort();

/** Every substance is somewhere, in full. */
function conserved(s, msg = "") {
  const all = recipe(s);
  for (const id of Object.keys(COMPONENTS)) near(HELD.reduce((m, p) => m + (s[p][id] ?? 0), 0), all[id] ?? 0, 1e-6, `${msg} ${id}`);
  near(totalNow(s), sum(all), 1e-6, msg);
}
const run = (s, stop, limit = 60) => {
  const seen = [];
  for (let t = 0; t < limit && !stop(s); t += DT) { seen.push(...advance(s, DT)); conserved(s, `${s.mix}/${s.tool}`); }
  return seen;
};
const pourAll = s => { for (let i = 0; i < 6000 && sum(s.jar); i++) { pour(s, "jar", 42 * DT); advance(s, DT); conserved(s); } };
const start = (mix, tool, more = {}) => { const s = { ...initialState(), ...more }; chooseJob(s, mix); setTool(s, tool); return s; };
/** Use the tool on the bench the way a learner would, to its end. */
function use(s) {
  pourAll(s);
  if (["co-can", "chung-cat"].includes(s.tool)) {
    toggleHeat(s);
    if (s.mix === "ruou-nuoc" && s.flame) { run(s, q => q._boiled && boilTemp(q.work) >= STOP_AT); toggleHeat(s); advance(s, 0); }
  }
  if (s.tool === "nam-cham") for (let i = 0; i < 1200 && !s.done; i++) { sweep(s, 0.5 - 0.6 * Math.cos(i / 50), 0.6, DT); advance(s, DT); conserved(s); }
  if (s.tool === "chiet" && s.mix === "dau-nuoc") { run(s, q => q.settle === 1); s.tap = 100; run(s, q => (q.work.nuoc ?? 0) < 1); s.tap = 0; advance(s, DT); }
  run(s, q => q.done, 40);
  return s;
}

// ---------- what a method can do: a consequence of the properties ----------
//                      lọc  cô cạn chiết nam châm chưng cất   (at least one substance collected on its own)
const TABLE = {
  "cat-nuoc":     [1, 1, 0, 0, 1],
  "muoi-nuoc":    [0, 1, 0, 0, 1],
  "dau-nuoc":     [0, 1, 1, 0, 1],
  "sat-luuhuynh": [0, 0, 0, 1, 0],
  "ruou-nuoc":    [0, 0, 0, 0, 0], // distilling alcohol and water gives a richer mixture, never a pure one
};
test("method–mixture suitability table", () => {
  assert.deepEqual(TWO, Object.keys(TABLE));
  for (const mix of TWO) M.forEach((method, k) => assert.equal(outcome(mix, method).works ? 1 : 0, TABLE[mix][k], `${mix} / ${method}`));
});

//                 lọc  cô cạn chiết nam châm chưng cất   (the job done: what cô Lam asked for is back)
const JOB_DONE = {
  "cat-nuoc":      [1, 0, 0, 0, 1], // she wants the water, and cô cạn loses it
  "muoi-nuoc":     [0, 1, 0, 0, 1],
  "dau-nuoc":      [0, 0, 1, 0, 0], // boiling throws oil about: no two clean liquids
  "sat-luuhuynh":  [0, 0, 0, 1, 0],
  "ruou-nuoc":     [0, 0, 0, 0, 1],
  "cat-muoi-nuoc": [0, 0, 0, 0, 0], // no single tool is enough
};
test("which tool does which job, at once and when played out in time", () => {
  for (const job of JOBS) {
    M.forEach((tool, k) => {
      const want = JOB_DONE[job.id][k] === 1;
      assert.equal(canDo(job.id, tool), want, `${job.id} / ${tool}`);
      const s = use(start(job.id, tool));
      assert.equal(s.done, true, `${job.id} / ${tool} comes to an end`);
      assert.equal(gets(s), want, `${job.id} / ${tool} played out`);
      assert.equal(verdict(s).ok, want);
    });
  }
});
test("the textbook method for each mixture is the recommended one and does the job", () => {
  assert.deepEqual(RECOMMENDED, { "cat-nuoc": "loc", "muoi-nuoc": "co-can", "dau-nuoc": "chiet", "sat-luuhuynh": "nam-cham", "ruou-nuoc": "chung-cat" });
  for (const mix of TWO) for (const method of M) {
    assert.equal(outcome(mix, method).recommended, RECOMMENDED[mix] === method);
    if (RECOMMENDED[mix] === method) assert.ok(canDo(mix, method), mix);
  }
});

test("what ends up where", () => {
  const f = (mix, method) => outcome(mix, method).fractions;
  assert.deepEqual(at(f("cat-nuoc", "loc"), "giay-loc"), ["cat"]);
  assert.deepEqual(at(f("cat-nuoc", "loc"), "nuoc-loc"), ["nuoc"]);
  assert.deepEqual(at(f("muoi-nuoc", "loc"), "nuoc-loc"), ["muoi", "nuoc"]); // a solution passes through the paper
  assert.deepEqual(at(f("muoi-nuoc", "co-can"), "bat"), ["muoi"]);
  assert.deepEqual(at(f("muoi-nuoc", "co-can"), "hoi"), ["nuoc"]);
  assert.deepEqual(at(f("muoi-nuoc", "chung-cat"), "binh-hung"), ["nuoc"]);
  assert.deepEqual(at(f("muoi-nuoc", "chung-cat"), "binh-cau"), ["muoi"]);
  assert.deepEqual(at(f("dau-nuoc", "chiet"), "lop-duoi"), ["nuoc"]); // water is denser than oil
  assert.deepEqual(at(f("dau-nuoc", "chiet"), "lop-tren"), ["dau"]);
  assert.ok(COMPONENTS.dau.density < COMPONENTS.nuoc.density);
  assert.deepEqual(at(f("sat-luuhuynh", "nam-cham"), "nam-cham"), ["sat"]);
  assert.deepEqual(at(f("sat-luuhuynh", "nam-cham"), "giay"), ["luuhuynh"]);
  assert.deepEqual(at(f("ruou-nuoc", "co-can"), "hoi"), ["ethanol", "nuoc"]); // both boil away: nothing collected
  assert.deepEqual(at(f("ruou-nuoc", "chiet"), "pheu"), ["ethanol", "nuoc"]); // one layer
  assert.deepEqual(at(f("ruou-nuoc", "chung-cat"), "binh-hung"), ["ethanol", "nuoc"]); // richer, not pure
  for (const mix of TWO) for (const method of M) for (const fr of f(mix, method)) assert.ok(PLACES[fr.place], fr.place);
});

test("boiling points come from the documented table", () => {
  assert.equal(BOILING.nuoc, 100); // °C at 1 atm
  assert.equal(BOILING.ethanol, 78.3);
  assert.equal(BOILING.luuhuynh, 444.6);
  assert.equal(BOILING.sat, 2862);
  assert.equal(BOILING.muoi, 1465);
  for (const [id, c] of Object.entries(COMPONENTS)) assert.equal(BOILING[id], c.bp);
  assert.equal(boilTemp(recipe({ ...initialState(), mix: "muoi-nuoc" })), 100);
  assert.equal(boilTemp(recipe({ ...initialState(), mix: "dau-nuoc" })), 100);
  assert.equal(boilTemp(recipe({ ...initialState(), mix: "sat-luuhuynh" })), null);
  assert.equal(boilTemp({ dau: 40 }), null); // oil alone does not boil here
});

test("mass of every substance is conserved by every method", () => {
  // Real boiling leaves a substance in two places in exactly these cases; everywhere else it is in one.
  const spread = ["dau-nuoc/co-can", "dau-nuoc/chung-cat", "ruou-nuoc/chung-cat"];
  for (const job of JOBS) for (const method of M) {
    const input = recipe({ ...initialState(), mix: job.id });
    const { fractions } = apply(method, input);
    for (const [id, mass] of Object.entries(input)) near(total(fractions, id), mass, 1e-6, `${job.id} / ${method} / ${id}`);
    if (!spread.includes(`${job.id}/${method}`)) assert.equal(fractions.reduce((n, f) => n + Object.keys(f.comps).length, 0), Object.keys(input).length, "no substance in two places");
  }
  for (const a of M) for (const b of M) {
    const { final } = runSequence(a, b);
    for (const [id, mass] of Object.entries(recipe({ ...initialState(), mix: CHALLENGE_ID }))) near(total(final, id), mass, 1e-6, `${a} → ${b} / ${id}`);
  }
});

test("playing a method out in time ends where apply() says", () => {
  const where = { "giay-loc": "work", "nuoc-loc": "out", hoi: "air", bat: "work", "van-ra": "spill", pheu: "work", "nam-cham": "out", giay: "work", "binh-hung": "out", "binh-cau": "work" };
  for (const job of JOBS) for (const tool of M) {
    const s = start(job.id, tool);
    if (s.tool === "chiet" && job.id === "dau-nuoc") continue; // depends on the hand: tested below
    if (tool === "co-can" && danger({ ...s })) continue; // refused: nothing happens
    if (tool === "chung-cat" && danger({ ...s })) continue;
    use(s);
    for (const f of apply(tool, recipe(s)).fractions) for (const [id, g] of Object.entries(f.comps)) near(s[where[f.place]][id] ?? 0, g, job.id === "ruou-nuoc" ? 0.4 : 0.05, `${job.id}/${tool}/${f.place}/${id}`);
  }
});

test("works() needs two fractions and one pure collected fraction", () => {
  assert.equal(works([{ place: "bat", comps: { cat: 1 } }]), false);
  assert.equal(works([{ place: "hoi", comps: { nuoc: 1 } }, { place: "bat", comps: { cat: 1, muoi: 1 } }]), false);
  assert.equal(works([{ place: "hoi", comps: { nuoc: 1 } }, { place: "bat", comps: { muoi: 1 } }]), true);
  assert.equal(works([{ place: "van-ra", comps: { dau: 1 } }, { place: "bat", comps: { dau: 1, nuoc: 1 } }]), false); // splashed is not collected
});

// ---------- vessels: the picture and the numbers ----------
test("levels drawn in the vessels match the volumes", () => {
  near(volumeBelow(VESSELS.beaker, 8), Math.PI * 9 * 8, 1e-9); // cylinder πr²h
  near(volumeBelow(VESSELS.funnel, 7.5), (Math.PI / 3) * 7.5 ** 3 * Math.tan(Math.PI / 6) ** 2, 1); // cone
  near(volumeBelow(VESSELS.flask, 7.75), Math.PI * 7.75 ** 2 * (4 - 7.75 / 3), 2); // part of a sphere of radius 4 cm
  for (const [id, profile] of Object.entries(VESSELS)) {
    let last = -1;
    for (const ml of [5, 20, 60, 100, 140]) { const y = levelFor(profile, ml); near(volumeBelow(profile, y), ml, 0.01, id); assert.ok(y > last); last = y; }
    assert.equal(levelFor(profile, 0), 0);
    assert.equal(levelFor(profile, 1e9), topOf(profile));
  }
  const f = fill("separator", { nuoc: 100, dau: 46 }); // 100 mL of water under 50 mL of oil
  assert.deepEqual(f.levels.map(l => l.ids[0]), ["nuoc", "dau"]);
  near(volumeBelow(VESSELS.separator, f.levels[0].to), 100, 0.01);
  near(volumeBelow(VESSELS.separator, f.levels[1].to), 150, 0.01);
});
test("every mixture the learner can make fits every tool, and all its salt dissolves", () => {
  for (const job of JOBS) for (const pickEnd of ["min", "max"]) {
    const s = { ...initialState(), mix: job.id };
    for (const key of Object.values(job.parts)) s[key] = AMOUNTS[key][pickEnd];
    assert.ok(volumeOf(recipe(s)) < capacity("beaker"), job.id);
    for (const tool of M) if (tool !== "loc") assert.ok(volumeOf(recipe(s)) < 0.985 * capacity(VESSEL_OF[tool]), `${job.id} in ${tool}`); // the filter drains while it is filled
  }
  assert.ok(AMOUNTS.gMuoi.max <= SALT_LIMIT * AMOUNTS.gNuoc.min);
  for (const tool of M) { const s = start("dau-nuoc", tool, { gNuoc: 120, gDau: 60 }); pourAll(s); assert.equal(sum(s.jar), 0, tool); }
});
test("salt crystals appear only once the water can no longer hold the salt", () => {
  assert.equal(crystals({ muoi: 10, nuoc: 100 }), 0);
  near(crystals({ muoi: 10, nuoc: 10 }), 10 - 3.6);
  assert.equal(crystals({ muoi: 10 }), 10);
});

// ---------- separating funnel ----------
test("the tap must be closed at the right moment", () => {
  const ready = () => { const s = start("dau-nuoc", "chiet"); pourAll(s); run(s, q => q.settle === 1); return s; };
  // too early: water stays under the oil, the job is not done, and it can be mended by opening again
  const s = ready();
  s.tap = 100;
  run(s, q => q.work.nuoc < 20);
  near(s.out.dau ?? 0, 0);
  s.tap = 0;
  assert.deepEqual(advance(s, DT), ["tap-closed"]);
  assert.equal(tapVerdict(s).verdict, "early");
  near(tapVerdict(s).waterLeft, 100 - s.out.nuoc);
  assert.equal(s.done, false);
  assert.match(coach(s).head, /sớm/);
  s.tap = 30;
  run(s, q => q.work.nuoc < 1.5);
  s.tap = 0;
  assert.deepEqual(advance(s, DT), ["tap-closed", "done"]);
  assert.equal(tapVerdict(s).verdict, "clean");
  assert.ok(gets(s) && s.out.nuoc > 98);
  near(s.work.dau, 40);

  // too late: oil runs into the water; pouring the receiver back mends it
  const l = ready();
  l.tap = 100;
  run(l, q => q.out.dau > 8);
  assert.ok(!(l.work.nuoc > 0), "all the water leaves before any oil");
  assert.equal(l.done, false, "an open tap is never a finished job");
  l.tap = 0;
  advance(l, DT);
  assert.equal(tapVerdict(l).verdict, "late");
  assert.equal(l.done, false);
  assert.match(coach(l).head, /muộn/);
  assert.equal(canPourBack(l), true);
  while (sum(l.out)) pour(l, "out", 1);
  conserved(l);
  assert.equal(l.settle, 0);
  use(l);
  assert.ok(l.done && gets(l));
});
test("tolerance of the tap: 3 g either way", () => {
  const s = start("dau-nuoc", "chiet");
  const set = (water, oil) => { s.jar = {}; s.work = { nuoc: water, dau: 40 - oil }; s.out = { nuoc: 100 - water, dau: oil }; for (const p of ["work", "out"]) for (const id in s[p]) if (!s[p][id]) delete s[p][id]; return gets(s); };
  assert.equal(TOLERANCE, 3);
  assert.equal(set(2.9, 0), true);
  assert.equal(set(3.1, 0), false);
  assert.equal(set(0, 2.9), true);
  assert.equal(set(0, 3.1), false);
  assert.equal(set(0, 40), false);
});
test("opened before the layers part, the funnel lets a mixture out", () => {
  const s = start("dau-nuoc", "chiet");
  pourAll(s);
  s.settle = 0.2;
  s.tap = 100;
  for (let i = 0; i < 30; i++) advance(s, DT);
  near(s.out.dau / s.out.nuoc, 0.4, 1e-6);
  assert.equal(coach(s).tone, "bad");
});
test("sand clogs the tap; a solution drains unchanged", () => {
  const c = start("cat-nuoc", "chiet");
  pourAll(c); run(c, q => q.done); c.tap = 100;
  for (let i = 0; i < 200; i++) advance(c, DT);
  assert.equal(sum(c.out), 0);
  const w = start("muoi-nuoc", "chiet");
  pourAll(w); run(w, q => q.done); w.tap = 100;
  for (let i = 0; i < 200; i++) advance(w, DT);
  assert.ok(w.out.nuoc > 10);
  near(w.out.muoi / w.out.nuoc, 0.1, 1e-9);
  assert.equal(gets(w), false);
});
test("layers: denser below, and liquids that mix share a layer", () => {
  assert.deepEqual(layers({ dau: 40, nuoc: 100 }).map(l => l.ids), [["nuoc"], ["dau"]]);
  assert.deepEqual(layers({ dau: 40, nuoc: 100, muoi: 5 }).map(l => l.ids), [["nuoc", "muoi"], ["dau"]]);
  assert.equal(layers({ ethanol: 40, nuoc: 60 }).length, 1);
  assert.deepEqual(analyse({ cat: 1, muoi: 1, nuoc: 9 }).undissolved, ["cat"]);
  assert.deepEqual(analyse({ cat: 1, muoi: 1 }).undissolved, ["cat", "muoi"]); // without water salt is a solid again
});

// ---------- heating ----------
test("boiled water is lost in cô cạn and collected in chưng cất", () => {
  const a = use(start("muoi-nuoc", "co-can"));
  near(a.air.nuoc, 100); assert.equal(sum(a.out), 0); near(a.work.muoi, 10);
  const b = use(start("muoi-nuoc", "chung-cat"));
  near(b.out.nuoc, 100); assert.equal(sum(b.air), 0); near(b.work.muoi, 10);
  const s = start("muoi-nuoc", "co-can");
  pourAll(s);
  assert.equal(toggleHeat(s), "on");
  run(s, q => q.temp >= 99);
  assert.equal(sum(s.air), 0); // nothing boils off below 100 °C
  assert.deepEqual(run(s, q => q.air.nuoc > 5).slice(0, 1), ["boiling"]);
  assert.ok(s.temp <= 100);
  assert.equal(toggleHeat(s), "off");
  const kept = s.work.nuoc;
  run(s, () => false, 1);
  assert.equal(s.work.nuoc, kept);
});
test("oil and water: boiling gives no two clean liquids", () => {
  const dish = use(start("dau-nuoc", "co-can"));
  near(dish.spill.dau, SPLASH * 100, 0.01); near(dish.air.nuoc, 100);
  const still = use(start("dau-nuoc", "chung-cat"));
  near(still.out.dau, CARRY * 100, 0.01);
  assert.ok(still.out.dau > TOLERANCE && !alone(still, "nuoc"));
  for (const gNuoc of [80, 120]) for (const gDau of [20, 60]) for (const tool of ["co-can", "chung-cat"]) assert.equal(gets(use(start("dau-nuoc", tool, { gNuoc, gDau }))), false);
});
test("alcohol and water: the distillate is richer but never pure", () => {
  near(vapourShare({ ethanol: 40, nuoc: 60 }), 0.74, 0.02); // mole fraction 0,207 in the liquid gives about 0,53 in the vapour
  near(boilTemp({ ethanol: 40, nuoc: 60 }), 83.3, 0.4); // between 78,3 and 100 °C, not at 78,3
  assert.equal(boilTemp({ nuoc: 50 }), 100);
  for (let e = 5; e <= 90; e += 5) {
    const c = { ethanol: e, nuoc: 100 - e };
    assert.ok(100 * vapourShare(c) > e && vapourShare(c) < 0.96, `${e} %`); // richer than the liquid, below the azeotrope
    assert.ok(boilTemp(c) > 78 && boilTemp(c) < 100);
  }
  for (const gRuou of [35, 40, 50, 60]) {
    const s = use(start("ruou-nuoc", "chung-cat", { gRuou }));
    assert.ok(s.done && gets(s), `${gRuou} %`);
    assert.ok(percent(s.out) > percent(recipe(s)) + 5 && percent(s.out) < 90);
    assert.ok(percent(s.work) < percent(recipe(s))); // what stays behind is weaker
  }
});
test("distilling too little or too long does not do the job, and can be mended", () => {
  const s = start("ruou-nuoc", "chung-cat");
  pourAll(s); toggleHeat(s);
  run(s, q => sum(q.out) > 10); toggleHeat(s); advance(s, 0);
  assert.equal(s.done, false);
  assert.match(coach(s).head, /Mới được/);
  toggleHeat(s);
  let hottest = 0, richest = 0;
  run(s, q => { hottest = Math.max(hottest, q.temp); if (sum(q.out) > 12) richest = Math.max(richest, percent(q.out)); return !q.flame; });
  assert.ok(richest > 70 && hottest > 99, "the thermometer climbs to 100 °C as the alcohol runs out");
  near(percent(s.out), 40, 0.1); // everything boiled over: back where it began
  assert.equal(s.done, false);
  assert.match(coach(s).head, /lâu quá/);
  assert.equal(canPourBack(s), true);
  while (sum(s.out)) pour(s, "out", 1);
  conserved(s);
  use(s);
  assert.ok(s.done && gets(s));
  assert.ok(RICH.percent > AMOUNTS.gRuou.max, "no starting mixture is already rich enough");
});
test("iron with sulfur, and alcohol over a flame, are never heated", () => {
  for (const tool of ["co-can", "chung-cat"]) {
    const s = start("sat-luuhuynh", tool);
    pourAll(s);
    assert.equal(toggleHeat(s), "react");
    assert.equal(s.flame, false);
    assert.equal(s.done, true);
    assert.match(verdict(s).why, /phản ứng/);
  }
  const a = start("ruou-nuoc", "co-can");
  pourAll(a);
  assert.equal(toggleHeat(a), "fire");
  assert.equal(a.flame, false);
  assert.equal(sum(a.air), 0);
  assert.match(verdict(a).head, /dễ cháy/);
  assert.equal(danger(start("muoi-nuoc", "co-can")), null);
});
test("nothing to heat, nothing to pour", () => {
  const s = start("muoi-nuoc", "co-can");
  assert.equal(toggleHeat(s), "empty");
  chooseJob(s, "muoi-nuoc");
  assert.equal(canPour(s, "jar"), false); // no tool on the bench
  assert.equal(pour(s, "jar", 10), 0);
  setTool(s, "co-can");
  pour(s, "jar", 50); toggleHeat(s);
  assert.equal(canPour(s, "jar"), false); // not over a flame
});

// ---------- magnet ----------
test("the magnet takes iron only, only from where it passes, only from close by", () => {
  const s = start("sat-luuhuynh", "nam-cham");
  pourAll(s);
  assert.equal(sweep(s, 0.5, 9, 0.1), 0); // too high
  assert.equal(sweep(s, 3, 0.6, 0.1), 0); // beside the tray
  for (let i = 0; i < 240; i++) sweep(s, 0.05, 0.6, DT); // only at one end
  assert.ok(s.out.sat > 1 && s.out.sat < 4);
  near(s.work.luuhuynh, 10);
  conserved(s);
  advance(s, DT);
  assert.equal(s.done, false);
  use(s);
  assert.ok(s.done);
  near(s.out.sat, 10); assert.equal(s.out.luuhuynh, undefined);
  const w = start("cat-nuoc", "nam-cham");
  use(w);
  assert.equal(sum(w.out), 0);
});

// ---------- the challenge ----------
test("challenge: filter first, then evaporate (or distil)", () => {
  const ok = [];
  for (const a of M) for (const b of M) if (runSequence(a, b).success) ok.push(`${a} > ${b}`);
  assert.deepEqual(ok, ["loc > co-can", "loc > chung-cat"]);
  const r = runSequence("loc", "co-can");
  assert.deepEqual(at(r.final, "giay-loc"), ["cat"]);
  assert.deepEqual(at(r.final, "bat"), ["muoi"]);
  assert.deepEqual(at(r.final, "hoi"), ["nuoc"]);
  assert.deepEqual(r.input2, { muoi: 10, nuoc: 100 }); // step 2 works on the filtrate
  // the reverse order leaves sand and salt mixed in the dish, and a dry solid cannot be filtered
  const wrong = runSequence("co-can", "loc");
  assert.equal(wrong.success, false);
  assert.deepEqual(Object.keys(wrong.input2).sort(), ["cat", "muoi"]);
  assert.deepEqual(at(wrong.final, "giay-loc"), ["cat", "muoi"]);
  assert.deepEqual(at(runSequence("loc", "chung-cat").final, "binh-hung"), ["nuoc"]); // distilling also recovers the water
});
test("challenge played out: every pair of tools agrees with runSequence and says why", () => {
  for (const a of M) for (const b of M) {
    const s = start(CHALLENGE_ID, a);
    use(s);
    assert.ok(s.done && stepNo(s) === 1 && readyForStep2(s), a);
    assert.equal(gets(s), false);
    const before = totalNow(s);
    const first = Object.fromEntries(HELD.map(p => [p, { ...s[p] }]));
    setTool(s, b);
    assert.equal(stepNo(s), 2);
    conserved(s, `${a} > ${b}`);
    near(totalNow(s), before);
    near(s.air.nuoc ?? 0, first.air.nuoc ?? 0, 0.01, "what was boiled off stays lost");
    use(s);
    assert.equal(gets(s), runSequence(a, b).success, `${a} > ${b}`);
    assert.equal(markSolved(s), runSequence(a, b).success);
    assert.equal(markSolved(s), false); // only once
    assert.ok(verdict(s).why.length > 20);
    setTool(s, "loc"); // after two tools a new batch starts
    assert.equal(stepNo(s), 1);
    assert.deepEqual(s.jar, recipe(s));
  }
  const s = use(start(CHALLENGE_ID, "co-can"));
  setTool(s, "loc"); use(s);
  assert.match(verdict(s).tag, /Sai thứ tự/);
  assert.equal(afterStep1("loc", recipe(s)).aside.cat, 20);
});

// ---------- jobs, words, ledger ----------
test("a job is done once, and only with what was asked for", () => {
  const s = start("cat-nuoc", "loc");
  assert.equal(markSolved(s), false); // nothing has been done yet
  use(s);
  assert.equal(markSolved(s), true);
  assert.deepEqual(s.solved, ["cat-nuoc"]);
  newBatch(s);
  assert.deepEqual([s.tool, s.jar, s.done], ["loc", { cat: 20, nuoc: 100 }, false]);
  use(s);
  assert.equal(markSolved(s), false);
  const lost = use(start("cat-nuoc", "co-can"));
  assert.equal(markSolved(lost), false);
  assert.equal(alone(lost, "cat"), true); // the sand is there, but the water she wanted is gone
});
test("the first picture: nothing poured, nothing solved, a tool ready", () => {
  const s = initialState();
  assert.deepEqual(s.jar, recipe(s));
  assert.equal(begun(s), false);
  assert.equal(s.done || gets(s) || s.solved.length > 0, false);
  assert.deepEqual(advance(s, DT), []);
  conserved(s);
});
test("the winning methods name their difference; the wording stays short", () => {
  const key = { "cat-nuoc": /kích thước hạt/, "muoi-nuoc": /nhiệt độ sôi/, "dau-nuoc": /khối lượng riêng/, "sat-luuhuynh": /từ tính/, "ruou-nuoc": /nhiệt độ sôi/ };
  for (const mix of TWO) assert.match(verdict(use(start(mix, RECOMMENDED[mix]))).tag, key[mix]);
  assert.match(verdict(use(start("muoi-nuoc", "loc"))).tag, /tan trong nước/);
  assert.match(verdict(use(start("ruou-nuoc", "chung-cat"))).why, /chưa phải rượu nguyên chất/);
  for (const job of JOBS) for (const tool of M) { const v = verdict(use(start(job.id, tool))); assert.ok(v.head.length <= 56 && v.why.length <= 165, `${v.head} ${v.head.length} ${v.why.length}`); }
});
test("the mass bar adds up to the mixture at every moment", () => {
  for (const [mix, tool] of [["muoi-nuoc", "co-can"], ["dau-nuoc", "co-can"], ["cat-nuoc", "loc"], ["ruou-nuoc", "chung-cat"]]) {
    const s = start(mix, tool);
    for (let i = 0; i < 1500; i++) {
      if (sum(s.jar)) pour(s, "jar", 0.4); else if (!s.flame && !s.done && VESSEL_OF[tool] !== "funnel" && i < 700) toggleHeat(s);
      advance(s, DT);
      near(ledger(s).reduce((m, e) => m + e.mass, 0), sum(recipe(s)), 0.2, `${mix} ${i}`);
    }
  }
});
test("amounts chosen by the learner change the batch", () => {
  const s = start("muoi-nuoc", "co-can", { gMuoi: 25, gNuoc: 80 });
  use(s);
  near(s.work.muoi, 25); near(s.air.nuoc, 80);
  assert.equal(sum(recipe({ ...initialState(), mix: "ruou-nuoc", gRuou: 55 })), SPIRIT_TOTAL);
});

// ---------- untrusted state ----------
test("a saved state comes back as it was, with the flame out and the tap shut", () => {
  const s = start("muoi-nuoc", "co-can");
  pourAll(s); toggleHeat(s); run(s, q => q.air.nuoc > 40);
  const saved = JSON.parse(JSON.stringify(s, (k, v) => (k.startsWith("_") ? undefined : v)));
  const back = sanitize(saved);
  assert.equal(back.flame, false);
  for (const p of HELD) for (const id of Object.keys(COMPONENTS)) near(back[p][id] ?? 0, s[p][id] ?? 0, 1e-9);
  const done = use(start(CHALLENGE_ID, "loc"));
  setTool(done, "co-can"); use(done); markSolved(done);
  const again = sanitize(JSON.parse(JSON.stringify(done)));
  assert.deepEqual([again.done, again.step1, again.solved, gets(again)], [true, "loc", [CHALLENGE_ID], true]);
  assert.equal(markSolved(again), false);
});
test("forged state cannot break the sim or the mass balance", () => {
  const junk = [
    {}, { mix: "__proto__", tool: "constructor", step1: 5 }, { jar: null, work: "x", out: [], air: 7 },
    { mix: "muoi-nuoc", tool: "co-can", jar: { muoi: -5, nuoc: NaN }, work: { muoi: 1e9, nuoc: Infinity } },
    { mix: "dau-nuoc", tool: "chiet", work: { dau: 1000, nuoc: 3 }, out: { nuoc: 1, vang: 500 }, tap: 1e9, settle: -4 },
    { mix: "ruou-nuoc", tool: "chung-cat", out: { ethanol: 999 }, work: { nuoc: 1 }, done: true, temp: 1e6 },
    { gCat: -1, gNuoc: 1e9, gMuoi: "9", gRuou: NaN, solved: ["loc", "cat-nuoc", 4], guess: {}, focus: "hop", sky: 3, flame: true },
    { mix: CHALLENGE_ID, tool: "none", step1: "loc", done: true }, { mix: CHALLENGE_ID, tool: "co-can", step1: "loc", aside: { cat: 5 }, work: { muoi: 2 } },
    { done: true }, { jar: { cat: { a: 1 } } },
  ];
  for (const incoming of junk) {
    const s = { ...initialState(), ...sanitize(incoming, initialState()) };
    conserved(s, JSON.stringify(incoming));
    assert.ok(JOBS.some(j => j.id === s.mix) && (s.tool === "none" || M.includes(s.tool)));
    assert.equal(s.flame, false);
    assert.equal(s.tap, 0);
    assert.ok(coach(s).head && ledger(s).length);
    assert.equal(s.done && !atEnd(s), false);
    for (let i = 0; i < 600; i++) advance(s, DT);
    conserved(s);
  }
  assert.equal(sanitize({ done: true }).done, false); // nothing has been poured
  assert.deepEqual(sanitize({ solved: ["cat-nuoc", "x", "cat-nuoc"] }).solved, ["cat-nuoc"]);
  assert.equal(sanitize({ mix: "muoi-nuoc" }).tool, "none"); // the ready-made filter belongs to the first job only
});
