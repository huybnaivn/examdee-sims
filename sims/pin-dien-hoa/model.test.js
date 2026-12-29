import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
const { initialState, sanitize, begin, cell, run, anodeHalf, cathodeHalf, overall, metal, metalIndex, METALS, BENCH, F, beat, charges, dip, DIP, led, LEMON, LED, voltage, flow, masses, roles, act, tick, message, actions, question, QUESTIONS, JOBS, JOB_IDS, doneJobs, enough, tray, vn } = M;

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(Math.abs(a), Math.abs(b), 1), `${a} ≠ ${b}`);
const at = over => ({ ...initialState(), ...over });
const names = ev => (ev ?? []).map(x => x[0]);
/** Play a list of actions from the start of a job; every one must apply. "wait" lets the beaker react. */
function play(job, ...ids) {
  const s = begin(initialState(), job), log = [];
  for (const id of ids) {
    if (id === "wait") { let ev = []; for (let i = 0; i < 120 * 10 && s.step === 2; i++) ev = ev.concat(tick(s, 1 / 120)); log.push(...ev); continue; }
    const ev = act(s, id);
    assert.ok(ev, `${job}: "${id}" did not apply at step ${s.step}`);
    log.push(...ev);
  }
  return { s, log, names: log.map(x => x[0]) };
}
const WIN = {
  dip: ["guess:heat", "dip", "wait", "guess:split"],
  bridge: ["guess:salt", "bridge:salt", "guess:toCu", "lift"],
  pole: ["guess:Zn", "put:R:Ag", "guess:Cu-"],
  radio: ["guess:swap", "put:R:Ag", "switch"],
  lemon: ["guess:2", "lemons:2", "guess:zinc", "nail:Cu"],
  weigh: ["guess:swap", "hours:8", "weigh:L", "weigh:R", "guess:2", "hours:8", "weigh:R"],
};

// ---------- the science ----------
test("E°pin = E°cathode − E°anode, the more negative metal is the anode", () => {
  const c = cell(at({ left: "Zn", right: "Cu" }));
  assert.equal(c.anode.id, "Zn");
  assert.equal(c.cathode.id, "Cu");
  near(c.emf, 0.34 - -0.763); // 1,103 V
  near(cell(at({ left: "Mg", right: "Ag" })).emf, 0.799 + 2.356);
  near(cell(at({ left: "Fe", right: "Cu" })).emf, 0.78);
  near(cell(at({ left: "Zn", right: "Fe" })).emf, 0.323);
  near(cell(at({ left: "Zn", right: "Ag" })).emf, 1.562);
  for (const a of METALS)
    for (const b of METALS) {
      const x = cell(at({ left: a.id, right: b.id }));
      assert.ok(x.emf >= 0);
      assert.ok(x.anode.E <= x.cathode.E);
    }
});

test("one consistent set of potentials, in the order of the electrochemical series", () => {
  assert.deepEqual(Object.fromEntries(METALS.map(m => [m.id, m.E])), { Mg: -2.356, Zn: -0.763, Fe: -0.44, Cu: 0.34, Ag: 0.799, Ni: -0.257 });
  const E = BENCH.map(id => metal(id).E);
  assert.deepEqual(E, [...E].sort((a, b) => a - b));
  assert.ok(!BENCH.includes("Mg")); // it reacts with water
  assert.equal(metal("Fe").ion, "Fe²⁺");
});

test("swapping the electrodes keeps E positive and swaps the sides of anode and cathode", () => {
  const a = cell(at({ left: "Zn", right: "Ag" }));
  const b = cell(at({ left: "Ag", right: "Zn" }));
  near(a.emf, b.emf);
  assert.equal(a.anode.id, b.anode.id);
  assert.equal(a.anodeSide, "left");
  assert.equal(b.anodeSide, "right");
});

test("the meter is signed: it turns the other way when the poles are swapped; electrons leave the anode", () => {
  for (const l of BENCH) for (const r of BENCH) {
    const s = at({ job: "free", left: l, right: r, bridge: "salt", closed: true });
    near(voltage(s), metal(r).E - metal(l).E);
    near(voltage(s), -voltage({ ...s, left: r, right: l }));
    assert.equal(flow(s), Math.sign(metal(r).E - metal(l).E));
    if (l !== r) assert.equal(flow(s) > 0, cell(s).anodeSide === "left");
    assert.equal(flow({ ...s, closed: false }), 0);
    assert.equal(flow({ ...s, bridge: "none" }), 0);
  }
});

test("identical electrodes give 0 V and no current, nothing changes", () => {
  for (const m of METALS) {
    const r = run(at({ left: m.id, right: m.id }), 3600);
    assert.equal(r.emf, 0);
    assert.equal(r.current, 0);
    assert.equal(r.q, 0);
    assert.equal(r.anodeLoss, 0);
    assert.equal(r.cathodeGain, 0);
    assert.ok(r.same);
  }
});

test("half-reaction and overall reaction strings", () => {
  assert.equal(anodeHalf(metal("Zn")), "Zn → Zn²⁺ + 2e");
  assert.equal(cathodeHalf(metal("Cu")), "Cu²⁺ + 2e → Cu");
  assert.equal(anodeHalf(metal("Ag")), "Ag → Ag⁺ + e");
  assert.equal(cathodeHalf(metal("Ag")), "Ag⁺ + e → Ag");
  assert.equal(overall(metal("Zn"), metal("Cu")), "Zn + Cu²⁺ → Zn²⁺ + Cu");
  assert.equal(overall(metal("Zn"), metal("Ag")), "Zn + 2Ag⁺ → Zn²⁺ + 2Ag");
  assert.equal(overall(metal("Mg"), metal("Fe")), "Mg + Fe²⁺ → Mg²⁺ + Fe");
});

test("I = E/R and Q = I·t", () => {
  const r = run(at({ R: 10 }), 3600);
  near(r.current, 1.103 / 10);
  near(r.q, (1.103 / 10) * 3600);
  near(r.ne, r.q / F);
});

test("mass changes follow the electron balance and Faraday's law", () => {
  // Daniell cell, 1 h through 10 Ω: n(e) = 397,08 / 96485 ≈ 4,115·10⁻³ mol
  const r = run(at({}), 3600);
  near(r.anodeLoss, (r.ne / 2) * 65);
  near(r.cathodeGain, (r.ne / 2) * 64);
  near(r.anodeLoss, 0.1338, 1e-3);
  // electrons given by the anode = electrons taken by the cathode, for every pair
  for (const a of METALS)
    for (const b of METALS) {
      if (a.id === b.id) continue;
      const x = run(at({ left: a.id, right: b.id, R: 5 }), 1000);
      near((x.anodeLoss / x.anode.M) * x.anode.z, (x.cathodeGain / x.cathode.M) * x.cathode.z);
      near((x.anodeLoss / x.anode.M) * x.anode.z, x.ne);
      near(x.anodeLoss, (x.anode.M * x.current * 1000) / (x.anode.z * F));
      near(x.cathodeGain, (x.cathode.M * x.current * 1000) / (x.cathode.z * F));
    }
  // Zn | Ag: one Zn gives two Ag
  const z = run(at({ left: "Zn", right: "Ag" }), 500);
  near(z.cathodeGain / 108, (2 * z.anodeLoss) / 65);
});

test("forged times do no harm", () => {
  assert.equal(run(at({}), -5).q, 0);
  assert.equal(run(at({}), NaN).q, 0);
  assert.ok(Number.isFinite(run(at({}), Infinity).q));
});

test("indices for events", () => {
  assert.equal(metalIndex("Mg"), 0);
  assert.equal(metalIndex("Ag"), 4);
  assert.equal(metalIndex("Ni"), 5);
});

test("two electrons per beat: with the bridge both beakers stay neutral, without it charge piles up", () => {
  for (const a of BENCH) for (const b of BENCH) {
    const c = cell({ left: a, right: b, R: 10 });
    if (c.same) continue;
    const q = beat(c.anode, c.cathode);
    assert.ok(Number.isInteger(q.anodeIons) && Number.isInteger(q.cathodeIons));
    near(q.anodeIons * c.anode.z, q.electrons);
    near(q.cathodeIons * c.cathode.z, q.electrons);
    for (const n of [0, 1, 7]) {
      assert.deepEqual(charges(c.anode, c.cathode, n, true), { anode: 0, cathode: 0 });
      const open = charges(c.anode, c.cathode, n, false);
      near(open.anode, 2 * n); // too positive: metal ions came in
      near(open.cathode, -2 * n); // too negative: metal ions went out
    }
  }
  assert.equal(beat(metal("Zn"), metal("Ag")).cathodeIons, 2);
});

test("zinc straight into copper sulfate: the heat warms the water by q/(m·c)", () => {
  assert.deepEqual([dip(0).T, dip(0).blue], [25, 1]);
  const d = dip(1);
  near(d.n, 0.02);
  near(DIP.dH, -153.9 - 64.8);
  near(d.T - 25, (218700 * 0.02) / (100 * 4.18));
  near(d.T, 35.464, 1e-4);
  near(d.zinc / 65, d.copper / 64); // one Zn for one Cu
  assert.equal(d.blue, 0);
  let last = 0;
  for (let x = 0; x <= 1; x += 0.05) { assert.ok(dip(x).T >= last); last = dip(x).T; }
  assert.equal(dip(9).T, dip(1).T);
});

test("lemon cells: emf adds up, the current stays tiny, copper on both sides gives nothing", () => {
  assert.deepEqual([1, 2, 3, 4].map(n => led(n).lit), [false, true, true, true]);
  for (let n = 1; n <= LEMON.max; n++) {
    near(led(n).emf, 0.95 * n);
    const mA = led(n).mA;
    if (mA) near((mA / 1000) * n * LEMON.r + LED, led(n).emf); // the voltages around the loop add up
    assert.ok(mA < 1);
    assert.deepEqual(led(n, "Cu"), { emf: 0, mA: 0, lit: false });
  }
  assert.ok(led(4).mA > led(3).mA && led(3).mA > led(2).mA);
});

test("only zinc with silver runs the radio, and only the right way round; size and level change nothing", () => {
  const ok = [];
  for (const left of BENCH) for (const right of BENCH) for (const big of [false, true]) for (const full of [false, true]) {
    const s = { ...play("radio", "guess:big").s, left, right, big, full, closed: true };
    near(voltage(s), voltage({ ...s, big: false, full: false }));
    if (enough(s)) ok.push(left + right);
  }
  assert.deepEqual([...new Set(ok)], ["ZnAg"]);
});

test("copper is the minus pole only with silver", () => {
  for (const id of ["Zn", "Fe", "Ni"]) assert.ok(voltage(at({ left: "Cu", right: id, bridge: "salt" })) < 0);
  assert.ok(voltage(at({ left: "Cu", right: "Ag", bridge: "salt" })) > 0);
});

test("a night on the bench: masses, and enough metal and ions for every free choice", () => {
  const s = play("weigh", "guess:swap", "hours:8").s, m = masses(s);
  near(m.q, 0.1103 * 28800);
  near(m.L, 20 - (65 * 0.1103 * 28800) / (2 * F));
  near(m.R, 20 + (64 * 0.1103 * 28800) / (2 * F));
  assert.deepEqual([vn(m.L), vn(m.R)], ["18,93", "21,05"]);
  const g = masses({ ...s, step: 5, right: "Ag" });
  assert.deepEqual([vn(g.L), vn(g.R)], ["18,48", "25,04"]);
  near((g.R - 20) / 108, (2 * (20 - g.L)) / 65);
  for (const left of BENCH) for (const right of BENCH) for (const big of [false, true]) {
    const f = masses({ ...begin(initialState(), "free"), left, right, big, closed: true, hours: 8, R: 5 });
    assert.ok(f.L > 0.6 * f.before && f.R > 0.6 * f.before);
    assert.ok(f.ne / f.cathode.z < 0.2); // 200 mL of 1 M
    if (left === right) assert.deepEqual([f.L, f.R], [f.before, f.before]);
  }
  const open = masses({ ...begin(initialState(), "free"), hours: 8 });
  assert.equal(open.L, 20);
});

// ---------- the jobs ----------
test("each job is won once, by the right steps, and all six light the island", () => {
  let s = initialState();
  const goals = [];
  for (const job of Object.keys(WIN)) {
    act(s, `job:${job}`);
    for (const id of WIN[job]) {
      const ev = id === "wait" ? (() => { const all = []; while (s.step === 2) all.push(...tick(s, 1 / 120)); return all; })() : act(s, id);
      assert.ok(ev, `${job} ${id}`);
      goals.push(...ev.filter(x => ["job-done", "prediction-correct", "storm-over"].includes(x[0])));
    }
    assert.equal(s.step, JOBS[job].last);
    assert.ok(actions(s).some(a => a.id === "next"));
  }
  assert.deepEqual(goals.filter(x => x[0] === "job-done").map(x => x[1].job), [1, 2, 3, 4, 5, 6]);
  assert.equal(goals.filter(x => x[0] === "prediction-correct").length, Object.keys(QUESTIONS).length);
  assert.equal(goals.filter(x => x[0] === "storm-over").length, 1);
  // a second time nothing is an achievement any more
  for (const job of Object.keys(WIN)) {
    act(s, `job:${job}`);
    for (const id of WIN[job]) {
      const ev = id === "wait" ? [] : act(s, id);
      if (id === "wait") while (s.step === 2) ev.push(...tick(s, 1 / 120));
      assert.ok(!names(ev).some(n => ["job-done", "prediction-correct", "storm-over"].includes(n)));
    }
  }
});

test("a wrong guess never counts as a correct prediction, but the job can still be finished", () => {
  for (const [id, q] of Object.entries(QUESTIONS)) for (const [option] of q.options) {
    if (option === q.right) continue;
    const job = id.slice(0, -1), n = id.at(-1);
    const ids = WIN[job].map(x => x), k = ids.map((x, i) => (x.startsWith("guess:") ? i : -1)).filter(i => i >= 0)[n - 1];
    ids[k] = `guess:${option}`;
    if (id === "dip2") ids.splice(k + 1, 0, "wait", "guess:split");
    const r = play(job, ...ids);
    assert.ok(!r.log.some(x => x[0] === "prediction-correct" && x[1].question === Number(n)), `${id} ${option}`);
    assert.ok(r.names.includes("job-done"), `${id} ${option}`);
  }
});

test("missions are not met by the wrong thing", () => {
  assert.ok(!play("bridge", "guess:wire", "bridge:wire", "bridge:glass").names.includes("job-done"));
  assert.equal(play("bridge", "guess:wire", "bridge:wire", "bridge:glass").s.step, 1);
  assert.equal(play("pole", "guess:Cu", "put:R:Fe", "put:R:Ni", "put:R:Zn").s.step, 1);
  assert.equal(play("radio", "guess:big", "big", "full", "switch").s.step, 1);
  assert.equal(play("radio", "guess:swap", "put:R:Zn", "put:L:Ag", "switch").s.step, 1); // right pair, wrong way round
  assert.equal(play("radio", "guess:swap", "put:R:Ag").s.step, 1); // the switch is still open
  assert.equal(play("weigh", "guess:swap", "hours:7.9").s.step, 1);
  assert.equal(play("weigh", "guess:swap", "hours:8", "weigh:R").s.step, 2);
  assert.equal(play("dip", "guess:on", "dip", "wait", "guess:more", "wait", "guess:stir", "wait").s.step, 3);
  for (const [job, id] of [["dip", "dip"], ["bridge", "bridge:salt"], ["pole", "put:R:Ag"], ["radio", "switch"], ["lemon", "lemons:3"], ["lemon", "nail:Cu"], ["weigh", "hours:8"], ["weigh", "weigh:L"], ["dip", "next"]])
    assert.equal(act(begin(initialState(), job), id), null, `${job} ${id} must wait for the guess`);
});

test("nothing gives an answer away before the guess", () => {
  for (const job of Object.keys(WIN)) {
    const s = begin(initialState(), job);
    assert.ok(question(s), job);
    if (job !== "radio") assert.ok(["", "sign"].includes(roles(s)), job); // the radio job starts from a known cell
  }
  assert.equal(roles(play("pole", "guess:Zn", "put:R:Ag").s), "sign"); // "anode is …" is still a question
  assert.equal(roles(play("pole", ...WIN.pole).s), "full");
  assert.equal(roles(begin(initialState(), "free")), "");
  assert.equal(roles(play("free", "switch").s), "full");
});

// ---------- words ----------
/** A seeded walk through the sim: real actions only. */
function rng(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pickAct = (s, r) => {
  const one = a => a[Math.floor(r() * a.length)];
  const list = [...actions(s).map(a => a.id), ...tray(s).flatMap(t => (BENCH.includes(t) ? [`put:L:${t}`, `put:R:${t}`] : [t === "salt" ? "bridge:salt" : t])), "lift", `lemons:${1 + Math.floor(r() * 5)}`, `hours:${(r() * 10).toFixed(2)}`, "switch", "redo", "bridge:salt"];
  return r() < 0.04 ? `job:${one(JOB_IDS)}` : one(list);
};
function walk(seed, n, visit) {
  const r = rng(seed), s = initialState();
  for (let i = 0; i < n; i++) {
    const id = pickAct(s, r), before = JSON.stringify(s), ev = act(s, id);
    if (ev === null) assert.equal(JSON.stringify(s), before, `refused "${id}" changed the state`);
    const more = r() < 0.5 ? tick(s, r() * 3) : [];
    visit(s, [...(ev ?? []), ...more], id);
  }
}

test("random play: no throw, no NaN, the electron balance holds, each goal at most once", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const goals = new Set();
    walk(seed, 1500, (s, ev) => {
      for (const [name, data] of ev) {
        for (const v of Object.values(data)) assert.ok(Number.isFinite(v), `${name} ${JSON.stringify(data)}`);
        if (["job-done", "prediction-correct", "storm-over"].includes(name)) { const key = name + JSON.stringify(data); assert.ok(!goals.has(key), key); goals.add(key); }
      }
      assert.ok(s.step >= 0 && s.step <= JOBS[s.job].last);
      const m = masses(s);
      for (const v of [m.L, m.R, voltage(s), flow(s), M.ampere(s)]) assert.ok(Number.isFinite(v));
      if (!m.same) near((m.anodeLoss / m.anode.M) * m.anode.z, (m.cathodeGain / m.cathode.M) * m.cathode.z);
      const t = message(s);
      assert.ok(t?.text && !/undefined|NaN|null|Infinity/.test(t.text), JSON.stringify(s));
      assert.ok(t.text.length <= 172, `${t.text.length}: ${t.text}`);
      assert.equal(JSON.stringify(sanitize(JSON.parse(JSON.stringify(s)), initialState()).job), JSON.stringify(s.job));
    });
    assert.ok(goals.size > 4);
  }
});

test("every sentence is true of the cell on the bench", () => {
  const num = t => Number(t.replace("−", "-").replace(",", "."));
  for (let seed = 21; seed <= 32; seed++) walk(seed, 1500, s => {
    const { text } = message(s), c = cell(s), lit = flow(s) !== 0;
    if (/Đèn sáng|đèn lại sáng|LED sáng/.test(text)) assert.ok(lit, text);
    if (/^Đèn tối\.|Đèn tắt|LED tắt|LED tối|^0 V/.test(text)) assert.ok(!lit, text);
    if (/kim quay ngược/.test(text)) assert.ok(voltage(s) < 0);
    if (/Kim quay ngược!/.test(text)) assert.ok(voltage(s) > 0 && s.left === "Cu");
    for (const [, a, b, v] of text.matchAll(/(−?\d,\d{3}) − \(?(−?\d,\d{3})\)? = (\d,\d{3}) V/g)) near(num(a) - num(b), num(v));
    if (s.job === "radio" && s.closed && s.step) { const v = num(text.match(/(−?\d+(,\d+)?) V/)[1]); near(Math.abs(v), Number(c.emf.toFixed(2)), 0.0021); if (/chưa tới/.test(text)) assert.ok(v < 1.5); }
    if (/là anode \(cực âm\)/.test(text)) assert.ok(text.toLowerCase().startsWith(c.anode.name) && text.includes(`${c.cathode.name} là cathode`));
    for (const [, name, how, x] of text.matchAll(/(\w+) (nhẹ đi|nặng thêm) (\d+,\d\d) g/g)) {
      const m = masses(s), side = metal(s.left).name === name.toLowerCase() ? "L" : "R", d = m[side] - m.before;
      assert.equal(how === "nhẹ đi", d < 0, text);
      assert.equal(vn(Math.abs(d)), x);
      assert.ok(num(x) > 0);
    }
  });
});

test("every option and button fits its place and applies when it is offered", () => {
  for (const q of Object.values(QUESTIONS)) { assert.equal(q.options.length, 3 - (q.options.length === 2)); assert.ok(q.options.some(o => o[0] === q.right)); }
  for (let seed = 41; seed <= 46; seed++) walk(seed, 800, s => {
    const ids = actions(s).map(a => a.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.ok(act(JSON.parse(JSON.stringify(s)), id), `${s.job} ${s.step}: ${id}`);
  });
});

// ---------- host state ----------
test("a saved state comes back as it was, and restoring reports nothing", () => {
  for (let seed = 51; seed <= 56; seed++) walk(seed, 800, s => {
    const back = sanitize(JSON.parse(JSON.stringify(s)), initialState());
    if (s.job === "dip" && s.step === 2) { assert.equal(back.step, 3); assert.deepEqual(tick(back, 10), []); return; }
    if (s.job === "weigh" && s.hours > 7.75 && [1, 4].includes(s.step)) return; // held back so that dawn is the learner's
    assert.deepEqual(back, s);
    assert.deepEqual(tick(back, 10), []);
  });
});

test("forged state cannot crash or corrupt the sim", () => {
  const junk = [null, undefined, NaN, Infinity, -1, 1e9, "x", "", "__proto__", [], {}, true, "Zn,Cu", "dip,dip,pole,evil", { toString: null }];
  const r = rng(7), keys = Object.keys(initialState());
  for (let i = 0; i < 6000; i++) {
    const inc = {};
    for (const key of keys) if (r() < 0.7) inc[key] = junk[Math.floor(r() * junk.length)];
    if (r() < 0.8) inc.job = JOB_IDS[Math.floor(r() * JOB_IDS.length)];
    if (r() < 0.8) inc.step = Math.floor(r() * 9) - 1;
    if (r() < 0.5) { inc.left = BENCH[Math.floor(r() * 5)]; inc.right = BENCH[Math.floor(r() * 5)]; inc.closed = true; }
    if (r() < 0.6) for (const n of [1, 2]) { const q = typeof inc.job === "string" && QUESTIONS[inc.job + n]; if (q) inc[`g${n}`] = q.options[Math.floor(r() * q.options.length)][0]; }
    const s = sanitize(inc, initialState());
    assert.deepEqual(Object.keys(s).sort(), [...keys].sort());
    assert.ok(message(s).text);
    assert.ok(Number.isFinite(masses(s).L) && Number.isFinite(voltage(s)));
    assert.ok(!(s.job === "radio" && s.step === 1 && enough(s)));
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s)), initialState()), s);
    for (const a of actions(s)) assert.ok(act({ ...s }, a.id), `${s.job} ${s.step} ${a.id}`);
    assert.deepEqual(doneJobs(s).filter(j => !JOB_IDS.includes(j)), []);
  }
  assert.deepEqual(sanitize(null, initialState()), initialState());
});

test("Đặt lại is the first question of the first job", () => {
  const s = initialState();
  assert.equal(s.job, "dip");
  assert.equal(s.step, 0);
  assert.equal(question(s).id, "dip1");
  assert.equal(flow(s), 0);
});

test("free bench: a changed set-up starts a new night, so no strip gets its lost metal back", () => {
  for (const change of ["switch", "lift", "put:L:Zn", "big"]) {
    const s = begin(initialState(), "free");
    act(s, "switch");
    act(s, "hours:8");
    assert.ok(masses(s).L < M.STRIP);
    act(s, change);
    assert.equal(s.hours, 0, change);
  }
});
