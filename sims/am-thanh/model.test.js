import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
import {
  MEDIA, I0, initialState, frequency, speed, wavelength, intensity, intensityOf, levelOf, level, soundClass, displacement, pressure,
} from "./model.js";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);
const make = over => ({ ...initialState(), ...over });
/** A question, answered. */
const ask = (job, part, guess = "a", over = {}) => { const s = M.startJob(initialState(), job, part); M.choose(s, guess); return Object.assign(s, over); };
const tries = over => ({ ...M.freshTries(), ...over });
const pluck = (len, amp = 3, tight = false) => ({ len, tight, f: M.stringHz(len, tight), amp });
const hit = (drum, amp) => ({ drum, f: M.DRUMS[drum].f, amp });
const right = (job, part) => M.JOBS[job].parts[part].right;

// ---------- the open bench ----------
test("λ = v/f in each medium", () => {
  assert.deepEqual(Object.values(MEDIA).map(m => m.speed), [340, 1500, 6000]);
  close(wavelength(make({ logFrequency: 3, medium: "air" })), 0.34);
  close(wavelength(make({ logFrequency: 3, medium: "water" })), 1.5);
  close(wavelength(make({ logFrequency: 3, medium: "steel" })), 6);
  for (const logFrequency of [0.5, 1.2, 2.64, 4.3, 5]) {
    for (const medium of Object.keys(MEDIA)) {
      const s = make({ logFrequency, medium });
      close(wavelength(s) * frequency(s), speed(s), 1e-9);
    }
  }
  assert.equal(speed(make({ medium: "nonsense" })), 340);
  assert.equal(speed(make({ medium: "constructor" })), 340);
});

test("slider frequency is rounded to 2 significant figures and reaches the boundaries", () => {
  assert.equal(frequency(make({ logFrequency: 3 })), 1000);
  assert.equal(frequency(make({ logFrequency: 1.2 })), 16);
  assert.equal(frequency(make({ logFrequency: 1.3 })), 20);
  assert.equal(frequency(make({ logFrequency: 4.3 })), 20000);
  assert.equal(frequency(make({ logFrequency: 0.5 })), 3.2);
  assert.equal(frequency(make({ logFrequency: 5 })), 100000);
});

test("intensity grows as amplitude squared", () => {
  close(intensityOf(1), 1e-6, 1e-18);
  for (const a of [0.1, 0.7, 3, 10]) close(intensityOf(2 * a) / intensityOf(a), 4, 1e-12);
  close(intensity(make({ amplitude: 5 })), 25e-6, 1e-15);
});

test("L = 10·log₁₀(I/I₀): reference, ×2 adds ≈ 3 dB, ×10 adds 10 dB", () => {
  close(levelOf(I0), 0);
  close(levelOf(1e-6), 60, 1e-9);
  close(levelOf(1), 120, 1e-9);
  for (const I of [1e-11, 3e-7, 1e-4, 0.5]) {
    close(levelOf(2 * I) - levelOf(I), 3.0103, 1e-4);
    close(levelOf(10 * I) - levelOf(I), 10, 1e-9);
  }
  // doubling the amplitude quadruples I: +6 dB
  close(level(make({ amplitude: 4 })) - level(make({ amplitude: 2 })), 6.0206, 1e-4);
  close(level(make({ amplitude: 1 })), 60, 1e-9);
  close(level(make({ amplitude: 10 })), 80, 1e-9);
});

// The old limit was 16 Hz; the grade 7 textbook says about 20 Hz.
test("classification boundaries at 20 Hz and 20 kHz", () => {
  assert.equal(soundClass(19.9), 0);
  assert.equal(soundClass(20), 1);
  assert.equal(soundClass(1000), 1);
  assert.equal(soundClass(20000), 1);
  assert.equal(soundClass(20001), 2);
  assert.equal(soundClass(frequency(make({ logFrequency: 1.27 }))), 0); // 19 Hz
  assert.equal(soundClass(frequency(make({ logFrequency: 1.3 }))), 1); // 20 Hz
  assert.equal(soundClass(frequency(make({ logFrequency: 4.32 }))), 2); // 21 000 Hz
});

test("pressure is highest where particles are compressed, and repeats every wavelength", () => {
  for (const phase of [0, 0.7, 2]) {
    for (const x of [0, 0.13, 0.5, 0.81]) {
      const h = 1e-6;
      // p ∝ −∂ξ/∂x, with x in wavelengths
      close(pressure(x, phase), -(displacement(x + h, phase) - displacement(x - h, phase)) / (2 * h) / (2 * Math.PI), 1e-6);
      close(pressure(x + 1, phase), pressure(x, phase), 1e-9);
      close(displacement(x + 1, phase), displacement(x, phase), 1e-9);
    }
  }
});

test("the sentence on the open bench names exactly those who hear it, at every slider position", () => {
  for (let i = 50; i <= 500; i++) {
    const s = make({ job: "free", logFrequency: i / 100 }), f = frequency(s), text = M.describe(s);
    assert.ok(text.startsWith(`${M.num(f)} Hz`), text);
    const heard = text.split("Nghe được:")[1] ?? "";
    for (const id of M.EAR_IDS) assert.equal(heard.includes(M.EARS[id].name.toLowerCase()), f >= M.EARS[id].low && f <= M.EARS[id].high, `${f} ${id}`);
    assert.equal(text.includes("hạ âm"), f < 20); assert.equal(text.includes("siêu âm"), f > 20000);
    assert.equal(heard === "", M.EAR_IDS.every(id => !M.hears(id, f)));
  }
  assert.equal(M.EARS.human.low, M.LOW); assert.equal(M.EARS.human.high, M.HIGH);
});

test("only 100 to 2 000 Hz goes to the loudspeaker, and every sound of the six jobs is inside", () => {
  assert.ok(!M.playable(99) && M.playable(100) && M.playable(2000) && !M.playable(2001));
  const all = [M.GONG, ...Object.values(M.FLUTE), M.BEAT.f, M.NOTE, ...Object.values(M.DRUMS).map(d => d.f), ...M.FRETS.flatMap(c => [M.stringHz(c), M.stringHz(c, true)])];
  for (const f of all) assert.ok(M.playable(f), `${f}`);
});

test("numbers use a decimal comma and a gap between thousands", () => {
  assert.equal(M.num(20000), "20\u00a0000"); assert.equal(M.num(0.0023, 4), "0,0023"); assert.equal(M.num(2.5), "2,5");
});

// ---------- slow film and counting ----------
test("the count shown in 0,01 s times 100 is the frequency printed, for every sound", () => {
  const all = [M.GONG, M.NOTE, ...Object.values(M.DRUMS).map(d => d.f), ...M.FRETS.flatMap(c => [M.stringHz(c), M.stringHz(c, true)])];
  for (const f of all) {
    close(M.swings(f) * 100, f, 1e-9);
    close(Number(M.count(f).replace(",", ".")) * 100, f, 1e-9); // the printed text itself is exact
    // counted on the curve: upward zero crossings after the start
    let n = 0; const steps = 20000; for (let i = 1; i <= steps; i++) if (M.wave(f, 3, ((i - 1) / steps) * M.TAPE + 1e-9) < 0 && M.wave(f, 3, (i / steps) * M.TAPE + 1e-9) >= 0) n++;
    assert.equal(n, Math.floor(M.swings(f) + 1e-6), `${f} Hz`);
    let top = 0; for (let i = 0; i <= steps; i++) top = Math.max(top, M.wave(f, 3, (i / steps) * M.TAPE)); close(top, 3, 1e-3);
  }
});

test("slowed down, no swing is faster than about 3 a second except the tightest strings", () => {
  close(M.GONG / M.SLOW.source, 0.75); close(M.BEAT.f / M.SLOW.carry, 0.75); close(M.FLUTE.open / M.SLOW.source, 1.5);
  for (const c of M.FRETS) assert.ok(M.stringHz(c) / M.SLOW.pitch <= 3);
  close(M.benchSlow(600), 1000);
});

// ---------- job 1 ----------
test("job 1: only touching what shakes silences it", () => {
  for (const part of [0, 1]) for (const guess of ["a", "b", "c"]) for (const touch of M.TOUCHES) {
    const s = ask("source", part, guess, { touch }), r = M.outcome(s), good = touch === right("source", part);
    assert.equal(M.sounding(s), !good); assert.equal(r.met, good);
    assert.equal(r.decides, good || (touch !== "none" && touch === guess)); // a wrong guess is settled by trying it
    if (touch !== "none") assert.equal(/(vẫn ngân|vẫn kêu)/.test(r.text), !good, r.text);
  }
  assert.equal(M.sourceHz(ask("source", 1, "a", { touch: "b" })), 600); assert.equal(M.sourceHz(ask("source", 1, "a", { touch: "c" })), 400);
});

// ---------- job 2 ----------
test("the beat is three whole swings and nothing before or after", () => {
  const T = M.BEAT.n / M.BEAT.f; close(T, 0.01);
  for (const t of [-1, 0, T, T + 1e-6, 5, NaN]) assert.equal(M.beat(t), 0);
  let max = 0, sum = 0; const n = 6000; for (let i = 0; i < n; i++) { const v = M.beat((i / n) * T); max = Math.max(max, Math.abs(v)); sum += v / n; }
  assert.ok(max > 0.99 && max <= 1); close(sum, 0, 1e-3); // as much forward as back
});

test("the air swings about its place: it starts x/v later, comes back exactly, and never travels to the ear", () => {
  for (let x = 0.3; x <= 3.4; x += 0.1) {
    const start = x / 340;
    assert.equal(M.airShift(x, start - 1e-7), 0); assert.equal(M.airShift(x, start + M.BEAT.n / M.BEAT.f + 1e-7), 0);
    for (const u of [0.001, 0.0042, 0.0081]) close(M.airShift(x, start + u), M.beat(u), 1e-9);
  }
  close(M.ARRIVE, 0.01); assert.equal(M.num(M.ARRIVE), "0,01");
  // seen from the picture: neighbours never overtake each other (7,6 units on 168 units for 3,4 m)
  const swing = (7.6 / 168) * 3.4; for (let t = 0; t < 0.025; t += 0.0004) for (let x = 0; x < 3.3; x += 0.03) assert.ok(x + 0.03 + M.airShift(x + 0.03, t) * swing > x + M.airShift(x, t) * swing);
});

test("the squeezes marked on screen are squeezes, the stretches stretches, and both run at 340 m/s", () => {
  for (const t of [0.0045, 0.006, 0.0075, 0.009]) {
    const at = q => 340 * (t - q / M.BEAT.f);
    assert.ok(M.squeeze(at(1), t) > 0.9); assert.ok(M.squeeze(at(1.5), t) < -0.9);
    close((at(1) - 340 * (t - 0.001 - 1 / M.BEAT.f)) / 0.001, 340, 1e-6);
  }
});

test("job 2: one beat answers the first question, two different ones the second", () => {
  assert.equal(M.outcome(ask("carry", 0)).met, false);
  for (const bit of [0.3, 1.7, 3]) { const s = ask("carry", 0, "c", { bit }), r = M.outcome(s, tries({ beats: [{ power: 4 }] })); assert.ok(r.met && r.text.includes(`${M.num(bit)} m`)); assert.ok(M.carryEnd(s) >= Math.max(M.ARRIVE, bit / 340 + 0.01)); }
  const s = ask("carry", 1, "b");
  assert.ok(!M.outcome(s).met);
  for (let a = 1; a <= 5; a++) for (let b = 1; b <= 5; b++) {
    const r = M.outcome(s, tries({ beats: [{ power: a }, { power: b }] })); assert.equal(r.met, a !== b); assert.equal(r.decides, a !== b);
    if (a === b) assert.ok(r.text.includes(a > 3 ? "đánh nhẹ hơn" : "đánh mạnh hơn"), r.text);
  }
});

// ---------- jobs 3 and 5 ----------
test("string: half the length doubles the frequency, a tighter string shakes 1,5 times as fast", () => {
  assert.deepEqual(M.FRETS.map(c => M.stringHz(c)), [200, 250, 300, 400, 500, 600]);
  for (const c of M.FRETS) { close(M.stringHz(c / 2), 2 * M.stringHz(c)); close(M.stringHz(c, true), 1.5 * M.stringHz(c)); }
});

test("job 3, question 1: needs two strings of which one is at most half as long", () => {
  const s = ask("pitch", 0);
  for (const a of M.FRETS) for (const b of M.FRETS) {
    const r = M.outcome(s, tries({ sounds: [pluck(a), pluck(b)] })), want = Math.min(a, b) * 2 <= Math.max(a, b);
    assert.equal(r.met, want, `${a} ${b}`);
    if (want) assert.ok(r.text.includes(`dây ${Math.max(a, b)} cm có ${M.count(M.stringHz(Math.max(a, b)))}`) && r.text.includes(`dây ${Math.min(a, b)} cm có ${M.count(M.stringHz(Math.min(a, b)))}`));
  }
  for (const a of M.FRETS) { const r = M.outcome(s, tries({ sounds: [pluck(a)] })); assert.equal(r.met, false); assert.equal(r.text.includes("ngắn còn một nửa"), a > 30); } // what it asks for can be done
});

test("job 3, question 2: only 600 Hz is the note, by finger or by finger and peg", () => {
  const s = ask("pitch", 1), hits = [];
  for (const c of M.FRETS) for (const tight of [false, true]) {
    const r = pluck(c, 3, tight), o = M.outcome(s, tries({ sounds: [r] })); if (o.met) hits.push([c, tight]);
    assert.equal(o.met, r.f === 600);
    if (!o.met) { assert.equal(o.text.includes("thấp hơn nốt mẫu"), r.f < 600); assert.equal(o.text.includes("cao hơn nốt mẫu"), r.f > 600); assert.ok(o.text.includes(`${M.num(r.f)} Hz`)); if (r.f < 600 && tight) assert.ok(!o.text.includes("căng hơn")); if (r.f > 600) assert.ok(tight); }
  }
  assert.deepEqual(hits, [[30, true], [20, false]]);
  assert.equal(M.partOf(s).options["abc".indexOf(M.partOf(s).right)], `${M.num(M.NOTE)} Hz`);
});

test("job 5: the right answer describes the picture, and only an exact copy counts", () => {
  M.SONGS.forEach((songs, part) => songs.forEach((_, i) => {
    const s = M.startJob(initialState(), "match", part); s.songNo = i + 1; const me = M.firstSound(s), he = M.goalSound(s); M.choose(s, right("match", part));
    assert.equal(Math.sign(he.f - me.f), [1, 0, -1][part]); assert.equal(Math.sign(he.amp - me.amp), [0, 1, 1][part]);
    const words = M.partOf(s).options["abc".indexOf(M.partOf(s).right)].toLowerCase();
    assert.equal(words.includes("cao hơn"), he.f > me.f); assert.equal(words.includes("thấp hơn"), he.f < me.f); assert.equal(words.includes("to hơn"), he.amp > me.amp);
    for (const c of M.FRETS) for (let amp = 1; amp <= 5; amp++) {
      const r = pluck(c, amp), o = M.outcome(s, tries({ sounds: [r] })); assert.equal(o.met, r.f === he.f && amp === he.amp);
      if (!o.met) { assert.equal(o.text.includes("dây ngắn hơn"), r.f < he.f); assert.equal(o.text.includes("dây dài hơn"), r.f > he.f); assert.equal(o.text.includes("mạnh tay"), amp < he.amp); assert.equal(o.text.includes("nhẹ tay"), amp > he.amp); }
    }
    assert.equal(M.outcome(s, tries({ sounds: [he, pluck(48, 1)] })).met, false); // the last sound is the one that counts
  }));
  const s = M.startJob(initialState(), "match", 0); for (const n of [2, 3, 1]) { M.nextSong(s); assert.equal(s.songNo, n); assert.deepEqual([s.fret, s.pull], M.songOf(s).mine); }
});

// ---------- job 4 ----------
test("striking harder changes the amplitude, never the frequency", () => {
  for (const drum of ["big", "small"]) { const f = new Set(); for (let power = 1; power <= 5; power++) { const r = M.hitOf(make({ drum, power })); f.add(r.f); assert.equal(r.amp, power); } assert.equal(f.size, 1); }
  const s = ask("loud", 0);
  for (let a = 1; a <= 5; a++) for (let b = 1; b <= 5; b++) { const r = M.outcome(s, tries({ sounds: [hit("small", a), hit("small", b)] })); assert.equal(r.met, a !== b); if (a === b) assert.ok(r.text.includes(a > 3 ? "nhẹ hơn" : "mạnh hơn")); else assert.ok(r.text.includes(`${Math.min(a, b)} ô thành ${Math.max(a, b)} ô`)); }
});

test("job 4, question 2: solved when the small drum has been the louder one", () => {
  const s = ask("loud", 1, "b"); assert.ok(M.DRUMS.big.f < M.DRUMS.small.f);
  assert.ok(!M.outcome(s, tries({ sounds: [hit("big", 5)] })).met); assert.ok(M.outcome(s, tries({ sounds: [hit("big", 5)] })).text.includes("đánh trống con")); assert.ok(M.outcome(s, tries({ sounds: [hit("small", 5)] })).text.includes("đánh trống cái"));
  for (let a = 1; a <= 5; a++) for (let b = 1; b <= 5; b++) for (const g of ["a", "b", "c"]) { const r = M.outcome({ ...s, guess: g }, tries({ sounds: [hit("big", a), hit("small", b)] })); assert.equal(r.met, b > a); assert.equal(r.decides, b > a || g === "c"); }
  assert.ok(!M.outcome(s, tries({ sounds: [hit("big", 1), hit("small", 5), hit("small", 1)] })).met); // the last beat of each drum
});

// ---------- job 6 ----------
test("job 6: every pull halves the air, the cat hears less and less, then nothing", () => {
  const s = ask("path", 0, "b"); let before = 4;
  for (let n = 0; n <= 6; n++) {
    close(M.airLeft(n), 1 / 2 ** n); s.strokes = n; const r = M.outcome(s); assert.equal(r.met, M.airLeft(n) < M.SILENT); assert.equal(r.met, n >= 5); assert.ok(M.heard(n) <= before); before = M.heard(n);
    if (n) assert.ok(r.text.includes(`${M.num(100 / 2 ** n, 1)}%`)); if (r.text.includes("rất nhỏ")) assert.equal(M.HEARD[M.heard(n)], "rất nhỏ"); if (r.text.includes("nhỏ đi")) assert.equal(M.HEARD[M.heard(n)], "nhỏ hơn");
  }
});

test("job 6: steel first, then water, then air, over the same 3,4 m", () => {
  close(M.raceTime("air"), 0.01); close(M.raceTime("water"), 3.4 / 1500); close(M.raceTime("steel"), 3.4 / 6000);
  assert.ok(M.raceTime("steel") < M.raceTime("water") && M.raceTime("water") < M.raceTime("air")); assert.equal(M.RACE_END, M.raceTime("air"));
  for (const id of M.RACERS) { assert.equal(M.raceAt(id, -1), 0); close(M.raceAt(id, M.raceTime(id) / 2), M.LANE / 2); assert.equal(M.raceAt(id, 9), M.LANE); }
  const s = ask("path", 1, "b"); assert.ok(!M.outcome(s).met); const r = M.outcome(s, tries({ raced: true })); assert.ok(r.met); for (const v of ["0,0006", "0,0023", "0,01 giây"]) assert.ok(r.text.includes(v));
  assert.equal(M.partOf(s).options[1], "Thanh thép");
});

// ---------- progress, words, forged state ----------
test("nothing is judged before the guess; nothing is solved when a job starts; a restored state is never a solved one", () => {
  for (const id of M.JOB_IDS) M.JOBS[id].parts.forEach((p, i) => {
    const s = M.startJob(initialState(), id, i); assert.ok(M.locked(s)); assert.deepEqual(M.outcome(s, tries({ beats: [{ power: 1 }, { power: 5 }], raced: true, sounds: [pluck(60), pluck(30)] })), { met: false, decides: false, text: "" });
    for (const g of ["a", "b", "c"]) { const o = M.outcome(ask(id, i, g)); assert.ok(!o.met && !o.decides && o.text); }
    assert.equal(p.options.length, 3); assert.ok(["a", "b", "c"].includes(p.right)); assert.equal(new Set(p.options).size, 3);
  });
  const s = initialState(); assert.ok(!M.canChange(s, "touch")); M.choose(s, "b"); assert.ok(M.canChange(s, "touch") && !M.canChange(s, "power")); M.choose(s, "x"); assert.equal(s.guess, "b");
});

test("loud and high are never mixed up in the words", () => {
  const texts = M.JOB_IDS.flatMap(id => M.JOBS[id].parts.flatMap(p => [p.ask, ...p.options]));
  for (const t of texts) assert.ok(!/(giọng|âm|tiếng) cao (nghĩa là|tức là) to/.test(t));
  for (const [job, part, more] of [["loud", 0, { sounds: [hit("small", 1), hit("small", 5)] }], ["match", 1, { sounds: [M.goalSound(ask("match", 1))] }]]) { const t = M.outcome(ask(job, part), tries(more)).text; assert.ok(/biên độ lớn hơn.*to hơn/i.test(t), t); assert.ok(!/nên cao hơn/.test(t)); }
  const t = M.outcome(ask("match", 0), tries({ sounds: [M.goalSound(ask("match", 0))] })).text; assert.ok(/tần số lớn hơn nên cao hơn/.test(t));
});

test("a job is finished once, with its last question", () => {
  const s = initialState();
  for (const id of M.JOB_IDS) { const n = M.JOBS[id].parts.length; for (let i = n - 1; i >= 0; i--) { M.startJob(s, id, i); assert.equal(M.markDone(s), i === 0); assert.equal(M.markDone(s), false); } assert.ok(M.jobDone(s, id)); }
  M.startJob(s, "free"); assert.equal(M.markDone(s), false); assert.equal(M.doneList(s).length, 13);
});

const ODD = [undefined, null, NaN, Infinity, -1, 1e9, 2.5, "", "a", "b", "free", "constructor", "__proto__", "toString", [], {}, true, () => 1];
const valid = s => {
  assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort());
  assert.ok(Object.hasOwn(M.JOBS, s.job) && M.JOBS[s.job].parts[s.part] && M.GUESSES.includes(s.guess) && M.TOUCHES.includes(s.touch));
  assert.ok(M.FRETS[s.fret] && [1, 2, 3].includes(s.songNo) && typeof s.tight === "boolean" && Object.hasOwn(MEDIA, s.medium) && Object.hasOwn(M.DRUMS, s.drum));
  for (const k of ["power", "pull"]) assert.ok(Number.isInteger(s[k]) && s[k] >= 1 && s[k] <= 5); assert.ok(Number.isInteger(s.strokes) && s.strokes >= 0 && s.strokes <= 6);
  assert.ok(s.bit >= 0.3 && s.bit <= 3 && s.logFrequency >= 0.5 && s.logFrequency <= 5 && s.amplitude >= 0.1 && s.amplitude <= 10);
};
test("forged states become reachable ones", () => {
  for (const v of ODD) valid(M.sanitize(v));
  for (const key of Object.keys(initialState())) for (const v of ODD) for (const job of Object.keys(M.JOBS)) valid(M.sanitize({ job, part: 1, guess: "a", [key]: v }));
  const s = M.sanitize({ job: "match", part: 2, songNo: 3, guess: "c", fret: 0, pull: 5, done: "source0 match2 evil source0", strokes: 6, touch: "b" });
  assert.deepEqual([s.job, s.part, s.songNo, s.fret, s.pull, s.strokes, s.touch, s.done], ["match", 2, 3, 0, 5, 0, "none", "source0 match2"]);
  assert.equal(M.sanitize({ job: "source", part: 0, guess: "none", touch: "b" }).touch, "none"); // no answer given: nothing may have been touched
  const back = M.sanitize(JSON.parse(JSON.stringify(s))); assert.deepEqual(back, s);
});

test("fuzz: thousands of random but reachable states: no throw, no NaN, no empty message, same words twice", () => {
  let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); }, one = a => a[rnd(a.length)];
  for (let i = 0; i < 6000; i++) {
    const s = M.sanitize({ job: one(Object.keys(M.JOBS)), part: rnd(3), guess: one(M.GUESSES), touch: one(M.TOUCHES), bit: rnd(400) / 100, power: rnd(7), drum: one(["big", "small"]), fret: rnd(7), tight: !!rnd(2), pull: rnd(7), songNo: rnd(4), strokes: rnd(8), logFrequency: rnd(60) / 10, amplitude: rnd(120) / 10, medium: one(Object.keys(MEDIA)) });
    valid(s);
    const t = tries({ raced: !!rnd(2), beats: Array.from({ length: rnd(4) }, () => ({ power: 1 + rnd(5) })), sounds: Array.from({ length: rnd(5) }, () => (s.job === "loud" ? hit(s.part ? one(["big", "small"]) : "small", 1 + rnd(5)) : pluck(one(M.FRETS), 1 + rnd(5), s.job === "pitch" && s.part === 1 && !!rnd(2)))) });
    const r = M.outcome(s, t); assert.equal(typeof r.text, "string"); assert.ok(!/NaN|undefined|null|Infinity/.test(r.text + M.describe(s)), r.text); if (r.met) assert.ok(r.decides); if (!M.locked(s) && s.job !== "free") assert.ok(r.text.length > 10);
    assert.deepEqual(M.outcome(s, t), r);
    for (const f of [M.sourceHz(s), M.stringHz(M.FRETS[M.fretOf(s)], s.tight), M.hitOf(s).f, M.carryEnd(s), M.goalSound(s).f, wavelength(s), level(s)]) assert.ok(Number.isFinite(f) && f > 0);
  }
});
