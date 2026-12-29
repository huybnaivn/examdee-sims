import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as m from "./model.js";

const {
  initialState, sanitize, begin, act, actions, message, readout, heat, afterLog, measure, points, reading, evidence, guessedRight, stepOf, lastStep,
  ENZYMES, T_OPT, T_DENATURE, K_CAT, JOBS, JOB_IDS, BATHS, FRUITS, POWDERS, RANGE, STARCH, ASSAY, TRUE_FLAG, MAX_S, SCOOP, START_E, MORE_E, MORE_I, FLAT_S,
  rate, vmax, saturation, blocked, kmNow, tempFactor, pHFactor, activity, lossRate, survive, assay, digest, tube, iodine, planProblem, waitProblem, jelly, powdersOf, vn, pct,
} = m;
const manifest = JSON.parse(readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));

const at = extra => ({ ...initialState(), ...extra });
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} vs ${b}`);
const argmax = (xs, f) => xs.reduce((best, x) => (f(x) > f(best) ? x : best));
const grid = (lo, hi, h) => Array.from({ length: Math.round((hi - lo) / h) + 1 }, (_, i) => +(lo + i * h).toFixed(6));
const clone = s => JSON.parse(JSON.stringify(s));

// ---------- playing the sim ----------
/** Let the tube of job 2 stand until it has the temperature of its bath and is logged. */
const stand = (s, seconds = 7) => { const ev = []; for (let i = 0; i < seconds * 60; i++) if (heat(s, 1 / 60)) ev.push(...afterLog(s)); return ev; };
const put = (key, v) => s => { s[key] = v; return measure(s); };
const plan = (a, b, c, d) => s => { s.bath1 = a; s.bath2 = b; s.bath3 = c; s.bath4 = d; return []; };
/** Play a list of action ids and functions; returns every event. A step that is not possible is a failure. */
function play(s, ...ids) {
  const ev = [];
  for (const id of ids) { const e = typeof id === "function" ? id(s) : act(s, id); assert.notEqual(e, null, `${id} in ${s.job}.${s.step}`); ev.push(...e); }
  return ev;
}
const start = job => { const s = initialState(); begin(s, job); return s; };
const names = ev => ev.map(e => e.name);
const goals = ev => ev.filter(e => e.kind === "goal").map(e => e.name);
/** One full way through every job, with the guess of each step given by g(job, step). */
const answer = (job, step) => `g${JOBS[job].steps[step].answer}`;
const WAYS = {
  1: g => [g(1, 0), "try-S", "try-C", "try-P", "next", g(1, 1), "feed", "feed", "auto"],
  2: g => [g(2, 0), "ice", stand, "warm", stand, "next", g(2, 1), "boil", stand, "warm", stand, "next", g(2, 2), put("setT", 20), put("setT", 50)],
  3: g => [g(3, 0), put("pH", 2), "next", put("pH", 2), "g2", "next", put("pH", 8), "g3"],
  4: g => ["g1", "scoop", "scoop", "scoop", "scoop", "next", g(4, 1), "jar", "next", g(4, 2), "inhibit", "scoop", "scoop", "scoop"],
  5: g => [plan("ice", "warm", "boil", "warm"), "fill-water", "wait", g(5, 1), "drop1", "drop2", "drop3", "drop4", "next", g(5, 2), plan("warm", "warm", "warm", "warm"), "wait", "drop1", "drop3"],
  6: g => [g(6, 0), "fruit-boiled", "powder-gelatin", "chill", "next", g(6, 1), "fruit-fresh", "powder-agar", "chill"],
};

// ---------- kinetics ----------
test("v = V_max·[S]/(K_m + [S])", () => {
  for (const enzyme of Object.keys(ENZYMES)) for (const S of [0, 0.5, 1, 4, 10, 20, 40]) {
    const s = at({ enzyme, S, pH: ENZYMES[enzyme].pH });
    close(rate(s), (vmax(s) * S) / (ENZYMES[enzyme].Km + S));
    close(saturation(s), rate(s) / vmax(s) || 0);
  }
  // at the optimum one molecule of fresh enzyme cuts at most K_CAT chains a minute
  close(vmax(at({ E: 1 })), K_CAT);
  assert.equal(rate(at({ S: 0 })), 0);
  assert.ok(rate(at({ S: 20 })) < vmax(at({})));
});

test("half of V_max at [S] = K_m", () => {
  for (const [enzyme, e] of Object.entries(ENZYMES)) {
    const s = at({ enzyme, S: e.Km, pH: e.pH });
    close(rate(s), vmax(s) / 2);
    close(saturation(s), 0.5);
  }
});

test("rate is proportional to the amount of enzyme", () => {
  const one = rate(at({ E: 1 }));
  for (const E of [0, 0.5, 2, 5, 6, 12]) close(rate(at({ E })), E * one);
});

test("temperature optimum at 37 °C for fresh enzyme", () => {
  const fresh = T => rate(at({ temp: T, alive: 1 }));
  assert.equal(argmax(grid(0, 100, 0.5), fresh), T_OPT);
  assert.equal(argmax(grid(0, 80, 0.5), assay), T_OPT);
  close(tempFactor(T_OPT - 10), 0.5); // Q10 = 2 below the optimum
  assert.equal(fresh(67), 0);
  // rises all the way to the optimum, falls all the way after it
  for (const T of grid(0, 36, 1)) assert.ok(assay(T + 1) > assay(T));
  for (const T of grid(37, 66, 1)) assert.ok(assay(T + 1) < assay(T));
});

test("denaturation is irreversible and depends on both temperature and time", () => {
  assert.ok(T_DENATURE > T_OPT);
  for (const T of [0, 37, 45]) assert.equal(survive(T, 60), 1); // nothing is lost up to the threshold, however long
  for (const T of [46, 52, 60, 100]) for (const t of [0.5, 2, 10]) {
    assert.ok(survive(T, t) < 1);
    assert.ok(survive(T, 2 * t) < survive(T, t) || survive(T, t) === 0); // longer is worse
    assert.ok(survive(T + 3, t) <= survive(T, t)); // hotter is worse
    close(survive(T, 2 * t), survive(T, t) ** 2); // first order
  }
  close(survive(52, 5), Math.exp(-5 * lossRate(52)));
  // a tube heated a little keeps only its surviving share when it is back at 37 °C
  const s = start(2); play(s, "g1", "ice", stand, "warm", stand, "next", "g3", "boil");
  for (let i = 0; i < 20; i++) heat(s, 1 / 60);
  play(s, "warm", stand);
  assert.ok(s.alive > 0.01 && s.alive < 0.99, `${s.alive}`);
  close(activity(s), s.alive);
  assert.equal(evidence(s), false); // it never boiled: the question is not answered
  // boiled through: nothing comes back, however long it stands at 37 °C
  play(s, "boil", stand, "warm", stand, stand);
  assert.equal(s.alive, 0);
  assert.equal(rate({ ...s, S: 4, E: 6 }), 0);
  // cold does nothing to it
  const c = start(2); play(c, "g1", "ice", stand, stand, "warm", stand);
  assert.equal(c.alive, 1);
  close(activity(c), 1);
});

test("the assay is the mean activity over its five minutes", () => {
  for (const T of [10, 37, 44, 48, 50, 55, 60, 70]) {
    let sum = 0; const n = 4000;
    for (let i = 0; i < n; i++) sum += tempFactor(T) * survive(T, ((i + 0.5) / n) * ASSAY);
    close(assay(T), sum / n, 1e-5);
  }
});

test("each enzyme works best at its own pH", () => {
  const ph = grid(0, 14, 0.1);
  for (const [enzyme, e] of Object.entries(ENZYMES)) assert.equal(argmax(ph, pH => rate(at({ enzyme, pH }))), e.pH);
  assert.equal(ENZYMES.pepsin.pH, 2);
  assert.ok(ENZYMES.trypsin.pH > 7 && ENZYMES.amylase.pH < 7);
  // pepsin in the neutral mouth or the gut does almost nothing
  assert.ok(rate(at({ enzyme: "pepsin", pH: 7 })) < 0.01 * rate(at({ enzyme: "pepsin", pH: 2 })));
});

test("a competitive inhibitor raises the apparent K_m and leaves V_max alone", () => {
  const free = at({ S: 20 }), held = at({ S: 20, I: MORE_I });
  close(kmNow(held), ENZYMES.amylase.Km * (1 + MORE_I));
  close(vmax(held), vmax(free));
  close(rate(held), (vmax(free) * 20) / (ENZYMES.amylase.Km * 5 + 20));
  assert.ok(rate({ ...held, S: 1e6 }) > 0.999 * vmax(free)); // enough substrate wins the place back
  for (const S of [0, 4, 20, 40]) for (const I of [0, 1, 4]) { // busy, blocked and free enzymes add up to one
    const c = at({ S, I }), idle = ENZYMES.amylase.Km / (kmNow(c) + S);
    close(saturation(c) + blocked(c) + idle, 1);
  }
  assert.equal(blocked(free), 0);
});

test("substrate left in a closed tube follows the integrated Michaelis–Menten equation", () => {
  const Km = ENZYMES.amylase.Km;
  for (const V of [0.3, 1, 3]) for (const t of [1, 5, 10]) {
    const left = digest(10, V * t, Km);
    close(Km * Math.log(10 / left) + (10 - left), V * t, 1e-6);
    let S = 10; const n = 4000, h = t / n, f = x => (-V * x) / (Km + x); // the same thing by Runge–Kutta
    for (let i = 0; i < n; i++) { const a = f(S), b = f(S + (h * a) / 2), c = f(S + (h * b) / 2), d = f(S + h * c); S += (h * (a + 2 * b + 2 * c + d)) / 6; }
    close(left, S, 1e-7);
  }
  assert.equal(digest(10, 0, Km), 10);
  assert.equal(digest(0, 5, Km), 0);
  assert.ok(digest(10, 1e4, Km) >= 0);
  // the initial slope is the initial rate
  close((10 - digest(10, 1e-4, Km)) / 1e-4, 10 / (Km + 10), 1e-4);
});

test("forged values are clamped", () => {
  assert.ok(Number.isFinite(rate(at({ E: 1e9, S: -3, temp: NaN }))));
  assert.equal(rate(at({ S: -3 })), 0);
  close(rate(at({ enzyme: "x" })), rate(at({ enzyme: "amylase" })));
  close(rate(at({ enzyme: "constructor" })), rate(at({ enzyme: "amylase" })));
  assert.ok(activity(at({ alive: 7 })) <= 1);
});

// ---------- the experiments ----------
test("iodine: only starch gives blue-black", () => {
  assert.equal(iodine(1), "xanh đen"); assert.equal(iodine(0.1), "tím nâu"); assert.equal(iodine(0), "vàng nâu");
  const s = start(5);
  play(s, plan("ice", "warm", "boil", "warm"), "fill-water", "wait");
  assert.deepEqual([1, 2, 3, 4].map(i => iodine(tube(s, i).starch)), ["xanh đen", "vàng nâu", "xanh đen", "xanh đen"]);
  assert.equal(tube(s, 4).starch, 1); // no enzyme, no loss
  assert.ok(tube(s, 1).starch < 1); // the cold tube has started, slowly
  assert.equal(tube(s, 3).alive, 0);
  play(s, "g2", "drop1", "drop2", "drop3", "drop4", "next", "g2", plan("warm", "warm", "warm", "warm"), "wait");
  assert.deepEqual([1, 2, 3, 4].map(i => iodine(tube(s, i).starch)), ["vàng nâu", "vàng nâu", "xanh đen", "xanh đen"]);
});

test("job 5 takes only a fair plan", () => {
  const ids = ["rack", "ice", "warm", "boil"];
  let fair = 0;
  for (const a of ids) for (const b of ids) for (const c of ids) for (const d of ids) for (const fill of ["none", "water", "amylase"]) {
    const s = at({ job: 5, bath1: a, bath2: b, bath3: c, bath4: d, fill });
    const want = new Set([a, b, c]).size === 3 && ![a, b, c].includes("rack") && d === "warm" && fill === "water";
    assert.equal(planProblem(s) === "", want, `${a} ${b} ${c} ${d} ${fill}: ${planProblem(s)}`);
    const ev = act(s, "wait");
    assert.deepEqual(ev.map(e => [e.name, e.data.fair]), [["plan-checked", want ? 1 : 0]]);
    assert.equal(s.step, want ? 1 : 0);
    if (!want) { assert.equal(message(s).tone, "warn"); assert.equal(s.runs, ""); }
    fair += want;
  }
  assert.equal(fair, 6);
});

test("job 5, second wait: only with the cold and the boiled tube back in the warm bath", () => {
  const s = start(5);
  play(s, plan("boil", "ice", "warm", "warm"), "fill-water", "wait", "g2", "drop1", "drop2", "drop3", "drop4", "next", "g1");
  for (const [a, b] of [["boil", "ice"], ["warm", "ice"], ["ice", "warm"], ["warm", "boil"], ["rack", "warm"]]) {
    s.bath1 = a; s.bath2 = b;
    assert.notEqual(waitProblem(s), "");
    assert.deepEqual(act(s, "wait"), []);
    assert.equal(s.runs, "BIWW");
  }
  s.bath1 = "warm"; s.bath2 = "warm";
  play(s, "wait");
  assert.equal(s.runs, "BIWW,WWWW");
  assert.equal(act(s, "wait"), null);
});

test("jelly: gelatin sets only when bromelain is gone, agar always", () => {
  for (const f of Object.keys(FRUITS)) for (const p of Object.keys(POWDERS)) assert.equal(jelly(f, p).set, p === "agar" || f === "boiled", `${f} ${p}`);
  assert.equal(jelly("none", "agar"), null);
  assert.ok(FRUITS.boiled.active < 1e-6);
  assert.deepEqual(powdersOf({ step: 0 }), ["gelatin", "double"]); // agar is the answer of the second step: not on the table before
});

// ---------- the jobs ----------
test("every job reaches its goal once, right or wrong guesses alike", () => {
  for (const wrong of [false, true]) {
    const s = initialState(), done = [];
    for (const job of JOB_IDS) {
      begin(s, job);
      const g = (j, st) => { const a = JOBS[j].steps[st].answer; return `g${wrong ? (a % 3) + 1 : a}`; };
      const ev = play(s, ...WAYS[job](g));
      const checks = ev.filter(e => e.name === "guess-checked" && !JOBS[job].steps[e.data.step - 1].puzzle);
      for (const c of checks) if (!JOBS[job].steps[c.data.step - 1].flag) assert.equal(c.data.correct, wrong ? 0 : 1, `${job}.${c.data.step}`);
      assert.equal(ev.filter(e => e.name === "job-done").length, 1, `job ${job}`);
      done.push(...goals(ev));
      assert.equal(s.judged, true);
    }
    assert.equal(done.filter(n => n === "job-done").length, 6);
    assert.deepEqual(done.filter(n => n === "all-done"), ["all-done"]);
    assert.equal(done.at(-1), "all-done");
    // a second time through brings no goal
    for (const job of JOB_IDS) { begin(s, job); assert.deepEqual(goals(play(s, ...WAYS[job](answer))), []); }
  }
});

test("the goal needs the whole experiment: every step before the last one leaves it open", () => {
  for (const job of JOB_IDS) {
    const way = WAYS[job](answer), s = start(job);
    way.forEach((id, i) => {
      const ev = play(s, id);
      if (i < way.length - 1) { assert.deepEqual(goals(ev), [], `job ${job} after ${i}`); assert.equal(s.finished, ""); }
    });
    assert.equal(s.finished, String(job));
  }
});

test("nothing can be tried before the guess, and no answer is on screen before it", () => {
  for (const job of JOB_IDS) JOBS[job].steps.forEach((step, k) => {
    if (!step.options.length || step.puzzle) return;
    const s = sanitize(job === 5 ? { job, step: k, runs: "IWBW", fill: "water" } : { job, step: k });
    assert.equal(s.step, k);
    assert.ok(actions(s).every(a => a.group === "guess"), `${job}.${k}`);
    assert.equal(message(s).text, step.ask);
    assert.equal(s.judged, false);
    if (!step.flag) assert.equal(actions(s).length, 3);
  });
  // the bar of 4.0 does not name its own answer
  assert.ok(!JOBS[4].steps[0].ask.includes(String(TRUE_FLAG)));
  assert.equal(TRUE_FLAG, 160);
  assert.equal(guessedRight(start(4)), false); // the flag starts on a wrong value
});

test("the flag of job 4 counts as right within 15", () => {
  for (let flag = 0; flag <= 300; flag += 10) { const s = start(4); s.flag = flag; play(s, "g1"); assert.equal(guessedRight(s), flag >= 150 && flag <= 170); }
});

test("the two unknown enzymes are found by measuring, not by guessing", () => {
  const s = start(3); play(s, "g2", put("pH", 2), "next");
  assert.equal(actions(s).length, 3);
  const early = play(s, "g2"); // no reading yet
  assert.deepEqual(early, []);
  assert.equal(s.judged, false); assert.match(message(s).text, /Chưa đủ số đo/);
  play(s, put("pH", 2)); play(s, "g1");
  assert.equal(s.judged, false); assert.match(message(s).text, /Chưa đúng/);
  assert.deepEqual(names(play(s, "g2")), ["guess-checked"]);
  assert.equal(s.judged, true);
});

test("the inhibitor step: slower, then faster again with more substrate", () => {
  const s = start(4);
  play(s, "g1", "scoop", "scoop", "scoop", "scoop", "next", "g2", "jar", "next", "g2");
  assert.equal(act(s, "scoop"), null); // first the inhibitor
  const ev = play(s, "inhibit", "scoop", "scoop", "scoop");
  assert.deepEqual(ev.filter(e => e.name === "rate-measured").map(e => e.data.rate), [120, 130.9, 140, 147.7]);
  assert.ok(ev.filter(e => e.name === "rate-measured").every(e => e.data.inhibitor === 1));
  assert.deepEqual(goals(ev), ["job-done"]);
});

// ---------- words against numbers ----------
const num = t => Number(t.replace(",", "."));
test("percentages never round something to nothing or almost all to all", () => {
  assert.equal(pct(0), "0 %"); assert.equal(pct(1e-5), "dưới 1 %"); assert.equal(pct(0.9999), "gần 100 %"); assert.equal(pct(1), "100 %"); assert.equal(pct(0.524), "52 %");
  assert.equal(vn(-0.2), "0"); assert.equal(vn(-1.5, 1), "−1,5");
});

test("sentences about temperature hold at every reading", () => {
  for (let T = 45; T <= 55; T++) {
    const s = start(2); s.step = 2; Object.assign(s, sanitize({ job: 2, step: 2, guess: 3 }));
    play(s, put("setT", 25), put("setT", T));
    const t = message(s).text;
    assert.ok(t.includes(`Ở ${T} °C chỉ được ${pct(assay(T))}`), t);
    assert.ok(assay(T) < 0.9); // "chỉ được", slower than at 37 °C
  }
  for (let T = 0; T <= 80; T++) {
    const s = sanitize({ job: 2, step: 2, guess: 1 });
    play(s, put("setT", T));
    const t = message(s).text;
    assert.ok(t.startsWith(`${T} °C: ${pct(assay(T))}.`), t);
    assert.equal(t.includes("nguyên dạng"), T > T_DENATURE);
    assert.equal(t.includes("dưới 30 °C"), T > 30); assert.equal(t.includes("quanh 50 °C"), T < 45 || T > 55);
  }
});

test("sentences about pH hold at every reading", () => {
  for (const pH of grid(1, 3, 0.2)) {
    const s = start(3); play(s, "g2", put("pH", pH));
    assert.ok(message(s).text.includes(`Ở pH ${vn(pH, 1)}, hoạt tính ${pct(pHFactor(pH, 6.8))}`));
    assert.ok(pHFactor(pH, 6.8) < 0.01); // "gần như ngừng"
  }
  for (const step of [1, 2]) for (const pH of grid(1, 12, 0.2)) {
    const s = sanitize({ job: 3, step });
    play(s, put("pH", pH));
    const v = reading(s, pH), t = message(s).text;
    assert.equal(t.includes("nhanh đấy"), v >= 0.8);
    assert.equal(t.includes("rất chậm"), v < 0.2);
    assert.equal(t.includes("Còn nơi nhanh hơn"), v >= 0.2 && v < 0.8);
  }
  // the right home is the fastest of the three for both unknown enzymes
  for (const [e, home] of [["pepsin", 2], ["trypsin", 8]]) assert.equal(argmax([6.8, 2, 8], pH => pHFactor(pH, ENZYMES[e].pH)), home);
  assert.ok(pHFactor(6.8, 2) < 0.01 && pHFactor(2, 6.8) < 0.01); // "cả hai đều gần như ngừng"
});

test("sentences about substrate and enzyme hold at every amount", () => {
  const s = start(4);
  play(s, "g1", "scoop", "scoop", "scoop", "scoop");
  let last = Infinity;
  const gains = message(s).text.match(/\+\d+/g).map(Number);
  assert.deepEqual(gains, [40, 20, 12, 8]);
  for (const g of gains) { assert.ok(g < last); last = g; } // "tăng ít dần"
  play(s, "next", "g1");
  while (s.S < MAX_S) { play(s, "scoop"); assert.ok(rate({ ...s, enzyme: "amylase" }) < 1.2 * 200); assert.match(message(s).text, /còn xa mới gấp đôi/); }
  for (let S = FLAT_S; S <= MAX_S; S += SCOOP) {
    const q = sanitize({ job: 4, step: 1, guess: 2, S, E: MORE_E }), [a, b] = message(q).text.match(/[\d,]+(?= lên|(?= chuỗi))/g).map(num);
    assert.ok(Math.abs(b - 2 * a) <= 0.11, `${a} ${b}`);
    assert.ok(rate({ ...q, E: START_E }) < K_CAT * START_E);
  }
  for (let S = 32; S <= MAX_S; S += SCOOP) {
    const q = sanitize({ job: 4, step: 2, guess: 1, S, I: MORE_I }), t = message(q).text;
    assert.ok(q.judged); assert.ok(t.includes("Từ 200 tụt còn 120"));
    const back = Number(t.match(/lên lại (\d+)/)[1]);
    assert.ok(back > 120 && back < 200);
  }
});

test("sentences about the drops and the jelly say what the model says", () => {
  const s = start(5); play(s, plan("warm", "boil", "ice", "warm"), "fill-water", "wait", "g1");
  for (const i of [1, 2, 3]) { play(s, `drop${i}`); assert.ok(message(s).text.includes(`ống ${i}: ${iodine(tube(s, i).starch)}`)); }
  for (const step of [0, 1]) for (const f of Object.keys(FRUITS)) for (const p of powdersOf({ step })) {
    const q = sanitize({ job: 6, step, guess: 1 });
    play(q, `fruit-${f}`, `powder-${p}`, "chill");
    const t = message(q);
    assert.equal(/Đông rồi/.test(t.text), jelly(f, p).set, `${f} ${p}: ${t.text}`);
    assert.equal(/lỏng|Lỏng/.test(t.text), !jelly(f, p).set);
    assert.equal(q.judged, step ? p === "agar" && f !== "boiled" : f === "boiled");
    if (step && f === "boiled" ) assert.match(t.text, /không đun/);
  }
});

// ---------- state from the host ----------
test("the initial state asks a question, has won nothing and survives its own round trip", () => {
  const s = initialState();
  assert.equal(message(s).tone, "ask"); assert.equal(s.finished, "");
  assert.deepEqual(sanitize(clone(s)), s);
  assert.deepEqual(Object.keys(manifest.state).sort(), Object.keys(s).sort());
});

test("every state on the way through comes back unchanged, and a restored finish gives no goal", () => {
  for (const job of JOB_IDS) {
    const s = start(job);
    for (const id of WAYS[job](answer)) {
      play(s, id);
      const back = sanitize(clone(s));
      for (const k of Object.keys(s)) if (k !== "last") assert.deepEqual(back[k], s[k], `job ${job} step ${s.step} after ${id}: ${k}`);
    }
    const back = sanitize(clone(s));
    assert.equal(back.finished, String(job)); assert.equal(back.judged, true);
    for (const a of actions(back)) { const c = clone(back), ev = act(c, a.id); assert.ok(ev, a.id); if (c.job === job) assert.deepEqual(goals(ev), []); }
  }
});

test("forged state falls back to something that fits together", () => {
  for (const bad of [{}, { job: 99, step: -4 }, { job: "5", runs: 3 }, { job: 5, step: 2, runs: "IWBW,BBBB,WWWW", guess: 1, read: "11299x" }, { job: 5, step: 1, runs: "WWWW" }, { job: 6, tested: "fresh+agar,__proto__+x,boiled+gelatin", guess: 1, served: true, fruit: "constructor" }, { job: 2, step: 1, guess: 1, log: "100:50,0:900,37:-1" }, { job: 3, step: 1, guess: 2, pts: "" }, { job: 4, step: 1, S: 1e9, E: 1e9, guess: 2, flag: NaN }, { finished: "99999912", dough: "toString", last: "<img>" }, { job: 1, step: 1, guess: 1, fed: 1e6 }]) {
    const s = sanitize(bad);
    assert.ok(JOBS[s.job].steps[s.step]);
    assert.ok(Object.hasOwn(m.DOUGH, s.dough));
    assert.ok(typeof message(s).text === "string" && !/undefined|NaN|null/.test(message(s).text + readout(s)));
    assert.deepEqual(sanitize(clone(s)), s, JSON.stringify(bad));
  }
  assert.equal(sanitize({ finished: "99999912" }).finished, "12");
  assert.equal(sanitize({ job: 3, step: 1, guess: 2, pts: "" }).guess, 0); // no reading, no answer
  assert.equal(sanitize({ job: 5, step: 2, runs: "IWBW,BBBB", fill: "water", guess: 1 }).runs, "IWBW");
});

test("the manifest declares exactly the events the model sends, with the same kind", () => {
  const seen = new Map(), note = ev => ev.forEach(e => { seen.set(e.name, e.kind); const said = Object.keys(manifest.events[e.name]?.data ?? {}), sent = Object.keys(e.data); // a rate is a percentage in jobs 2 and 3, chains a minute in job 4
    assert.deepEqual(sent.sort(), (e.name !== "rate-measured" ? said : "activity" in e.data ? ["activity", "temperature", "pH"] : ["rate", "substrate", "enzyme", "inhibitor"]).sort(), e.name); assert.ok(sent.every(k => said.includes(k))); for (const v of Object.values(e.data)) assert.ok(Number.isFinite(v), e.name); });
  const s = initialState();
  for (const job of JOB_IDS) { begin(s, job); note(play(s, ...WAYS[job](answer))); }
  const t = start(2); note(play(t, "g1", "ice", stand, "warm", stand, "next", "g1", "boil", stand, "fresh"));
  seen.set("tube-placed", "action"); // sent by the scene when a tube is set down
  assert.deepEqual([...seen].sort(), Object.entries(manifest.events).map(([k, v]) => [k, v.kind]).sort());
});

test("seeded fuzz: no throw, no NaN, no lost rule on random play", () => {
  let seed = 20240607;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), pick = a => a[Math.floor(rnd() * a.length)];
  for (let game = 0; game < 60; game++) {
    let s = initialState(); s.job = pick(JOB_IDS); begin(s, s.job);
    let won = "";
    for (let i = 0; i < 90; i++) {
      const was = s.alive, r = rnd(), list = actions(s), ev = [];
      if (r < 0.55 && list.length) ev.push(...act(s, pick(list).id));
      else if (r < 0.7) { const k = s.job === 3 ? "pH" : "setT"; s[k] = RANGE[k].min + rnd() * (RANGE[k].max - RANGE[k].min); ev.push(...(measure(s) ?? [])); }
      else if (r < 0.85) { const n = Math.floor(rnd() * 300); for (let j = 0; j < n; j++) if (heat(s, 1 / 60)) ev.push(...afterLog(s)); if (s.job === 2) assert.ok(s.alive <= was + 1e-12); }
      else if (r < 0.95 && m.canMove(s)) s[`bath${1 + Math.floor(rnd() * 4)}`] = pick(["rack", ...Object.keys(BATHS)]);
      else if (rnd() < 0.3) { const back = sanitize(clone(s)); assert.equal(back.finished, s.finished); assert.equal(back.judged, s.judged, JSON.stringify(s)); s = back; }
      for (const e of ev) { assert.ok(manifest.events[e.name], e.name); for (const v of Object.values(e.data)) assert.ok(Number.isFinite(v), `${e.name} ${JSON.stringify(e.data)}`); if (e.name === "job-done") { assert.ok(!won.includes(e.data.job)); won += e.data.job; } }
      const text = message(s).text + readout(s);
      assert.ok(text && !/undefined|NaN|null|Infinity/.test(text), text);
      assert.ok(actions(s).length > 0 || s.job === 6 || !stepOf(s).options.length || m.canMeasure(s) || s.judged, `stuck ${JSON.stringify(s)}`);
      assert.ok(points(s).every(p => Number.isFinite(p.y)));
      if (s.judged) assert.ok(evidence(s));
      for (const j of [1, 2, 3, 4]) { const q = tube(s, j); assert.ok(q.starch >= 0 && q.starch <= 1 && q.alive >= 0 && q.alive <= 1); }
      assert.equal(new Set(s.finished).size, s.finished.length);
    }
  }
  assert.equal(STARCH.S0, 10);
});
