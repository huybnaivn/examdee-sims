import test from "node:test";
import assert from "node:assert/strict";
import * as M from "./model.js";
import {
  MAX, side, product, sentence, addends, running, divisions, turned, isEasy, cutParts, smartCut, mistakeOf, explainWrong, tally,
  choices, sumChoices, ORDERS, TURNS, CUTS, HIDES, MORES, ROUNDS, TABLES, pool, pairKey, GAP, pickNext, tileOf, litPairs, litTiles, LAMP_PAIRS, wallCells,
  initialState, sanitize, open, act, moves, picks, settle, trayChanged, cutChanged, setTable, canSet, canCut, partsOf, known, isSecret, askedPair, guessRight,
  note, talk, rowCounts, partCounts, MODES, JOBS,
} from "./model.js";

const all = function* (lo = 0) {
  for (let a = lo; a <= MAX; a++) for (let b = lo; b <= MAX; b++) yield [a, b];
};
const seeded = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const names = events => events.map(e => e.name);
const start = (mode, round = 1, more = {}) => { const s = Object.assign(initialState(), more); open(s, mode, round); return s; };
const can = (s, id) => { const out = act(s, id); assert.ok(out.length, `${id} should be possible in ${s.mode} ${s.round} ${s.step}`); return out; };

// ---------- multiplication (kept from the first version, now with 0 as well) ----------

test("products and the textbook order of the sentence", () => {
  assert.equal(product(5, 3), 15);
  assert.equal(product(10, 10), 100);
  assert.equal(product(7, 1), 7);
  assert.equal(product(0, 5), 0);
  // 3 rows of 5: "5 được lấy 3 lần", 5 × 3 = 15
  assert.deepEqual(sentence(5, 3), { a: 5, b: 3, p: 15 });
  for (const [a, b] of all()) assert.equal(product(a, b), a * b);
});

test("repeated addition and counting in groups equal the product", () => {
  assert.deepEqual(addends(5, 3), [5, 5, 5]);
  assert.deepEqual(addends(2, 5), [2, 2, 2, 2, 2]); // 2 × 5 is 2 taken 5 times, not 5 + 5
  assert.deepEqual(running(2, 5), [2, 4, 6, 8, 10]);
  for (const [a, b] of all()) {
    const terms = addends(a, b);
    assert.equal(terms.length, b);
    assert.equal(terms.reduce((x, y) => x + y, 0), product(a, b));
    if (b) assert.equal(running(a, b).at(-1), product(a, b));
  }
});

test("turning swaps the factors and keeps the product (commutativity)", () => {
  assert.deepEqual(turned(5, 3), { a: 3, b: 5 });
  for (const [a, b] of all()) {
    const t = turned(a, b);
    assert.equal(product(t.a, t.b), product(a, b));
    assert.deepEqual(turned(t.a, t.b), { a, b });
  }
});

test("division undoes multiplication and never divides by 0", () => {
  assert.deepEqual(divisions(5, 3), [{ dividend: 15, divisor: 5, quotient: 3 }, { dividend: 15, divisor: 3, quotient: 5 }]);
  for (const [a, b] of all()) for (const d of divisions(a, b)) {
    assert.ok(d.divisor > 0);
    assert.equal(d.quotient * d.divisor, d.dividend);
    assert.equal(d.dividend, a * b);
  }
  assert.equal(divisions(0, 5).length, 1);
  assert.equal(divisions(0, 0).length, 0);
});

test("forged sides are clamped to whole numbers 0..10", () => {
  for (const [v, want] of [[0, 0], [-4, 0], [11, 10], [2.6, 3], [NaN, 0], ["x", 0], [1e9, 10], [null, 0], [Infinity, 0]]) assert.equal(side(v), want);
});

test("every cut of every tray gives two parts with the same total", () => {
  for (const [a, b] of all(1)) {
    for (let at = 1; at < b; at++) {
      const [x, y] = cutParts(a, b, "row", at);
      assert.deepEqual([x.a, y.a, x.b + y.b], [a, a, b]);
      assert.equal(x.p + y.p, a * b);
      assert.equal(x.p, x.a * x.b);
    }
    for (let at = 1; at < a; at++) {
      const [x, y] = cutParts(a, b, "col", at);
      assert.deepEqual([x.b, y.b, x.a + y.a], [b, b, a]);
      assert.equal(x.p + y.p, a * b);
      assert.equal(y.p, y.a * y.b);
    }
    assert.equal(cutParts(a, b, "row", b), null);
    assert.equal(cutParts(a, b, "col", 0), null);
  }
  for (const at of [undefined, 1.5, "2", NaN, -1]) assert.equal(cutParts(7, 8, "row", at), null);
  assert.equal(cutParts(7, 8, "none", 3), null);
});

test("cutting rebuilds every fact: some cut always leaves an easy part and smaller parts, down to easy ones", () => {
  const memo = new Map();
  const cuts = (a, b) => ["row", "col"].flatMap(dir => Array.from({ length: 9 }, (_, i) => cutParts(a, b, dir, i + 1))).filter(Boolean);
  const steps = (a, b) => { // how many times a tray must be cut until every part is an easy fact
    const key = `${a}x${b}`;
    if (!memo.has(key)) memo.set(key, isEasy(a, b) ? 0 : 1 + Math.min(...cuts(a, b).map(ps => Math.max(...ps.map(q => steps(q.a, q.b))))));
    return memo.get(key);
  };
  for (const [a, b] of all(1)) {
    const c = smartCut(a, b);
    if (a === 1 && b === 1) { assert.equal(c, null); continue; }
    assert.ok(cutParts(a, b, c.dir, c.at).some(q => q.easy), `${a} × ${b}`);
    assert.ok(steps(a, b) <= 2);
  }
});

// ---------- wrong answers ----------

test("the classic mistakes are recognised", () => {
  assert.equal(mistakeOf(3, 4, 7), "sum");
  assert.equal(mistakeOf(0, 5, 5), "zero");
  assert.equal(mistakeOf(1, 6, 7), "sum");
  assert.equal(mistakeOf(6, 8, 42), "fewRow"); // 6 × 7
  assert.equal(mistakeOf(6, 8, 54), "moreRow"); // 6 × 9
  assert.equal(mistakeOf(6, 8, 40), "fewCol"); // 5 × 8
  assert.equal(mistakeOf(6, 8, 56), "moreCol"); // 7 × 8
  assert.equal(mistakeOf(6, 7, 42), "right");
});

test("why a number is wrong: true for every tray and every number, and the product is never given away", () => {
  const n0 = t => t.match(/\d+/g)?.map(Number) ?? [];
  for (const [a, b] of all()) for (let n = 0; n <= 110; n++) {
    const p = a * b;
    const text = explainWrong(a, b, n);
    const kind = mistakeOf(a, b, n);
    if (n === p) { assert.equal(text, ""); continue; }
    assert.ok(text.length > 10 && !/NaN|undefined|-\d/.test(text), text);
    if (p > 0) assert.ok(!n0(text).includes(p) || [a, b, n, a + 1, b + 1, a - 1, b - 1].includes(p), `${a}×${b}, ${n}: ${text}`);
    if (kind === "sum") assert.equal(n, a + b);
    if (kind === "fewRow") assert.equal(n, a * (b - 1));
    if (kind === "moreRow") assert.equal(n, a * (b + 1));
    if (kind === "fewCol") assert.equal(n, (a - 1) * b);
    if (kind === "moreCol") assert.equal(n, (a + 1) * b);
    if (kind === "less") { assert.ok(n < p); const m = /được (\d+) hàng(?: và (\d+) cái lẻ)?/.exec(text); if (m) { assert.equal(Number(m[1]) * a + Number(m[2] ?? 0), n); assert.ok(Number(m[2] ?? 0) < a); } else assert.ok(n < a); }
    if (kind === "more") assert.ok(n > p);
  }
});

test("the picture of a wrong number covers exactly that many cakes", () => {
  for (const [a, b] of all(1)) for (let n = 0; n <= 110; n++) {
    const t = tally(a, b, n);
    const covered = t.by === "col" ? t.full * b + t.extraCols * b : t.full * a + t.rest + t.extraRows * a;
    assert.equal(covered + t.over, n, `${a} × ${b}, ${n}`);
    assert.ok(t.full <= (t.by === "col" ? a : b) && t.rest < a);
  }
});

test("practice buttons: four different numbers, one right, classic mistakes among them", () => {
  const place = [0, 0, 0, 0];
  for (const [a, b] of all()) {
    const c = choices(a, b);
    assert.equal(c.length, 4);
    assert.equal(new Set(c).size, 4);
    assert.ok(c.every(v => Number.isInteger(v) && v >= 0));
    assert.deepEqual(c, [...c].sort((x, y) => x - y));
    assert.equal(c.filter(v => v === a * b).length, 1);
    assert.deepEqual(c, choices(a, b)); // the same question always has the same buttons
    if (a * b <= 24) assert.ok(c.includes(a + b));
    if (a >= 2 && b >= 2) {
      place[c.indexOf(a * b)]++;
      assert.ok(c.some(v => [a, b].includes(Math.abs(v - a * b))), `${a} × ${b} needs an answer one group off`);
    }
  }
  assert.ok(choices(3, 4).includes(7) && choices(0, 5).includes(5) && choices(1, 6).includes(7));
  for (const n of place) assert.ok(n >= 8, `the place of the right button must not be a clue: ${place}`);
});

test("adding the parts: three different numbers with one right", () => {
  for (const [a, b] of all(1)) for (const dir of ["row", "col"]) for (let at = 1; at < 10; at++) {
    const parts = cutParts(a, b, dir, at);
    if (!parts) continue;
    const c = sumChoices(parts[0].p, parts[1].p);
    assert.equal(new Set(c).size, 3);
    assert.ok(c.includes(a * b) && c.every(v => v > 0));
  }
});

// ---------- the jobs ----------

test("job 1, orders: wrong trays are explained, the right one finishes, the last one lights the lantern once", () => {
  const s = initialState();
  assert.deepEqual([s.a, s.b, s.step], [5, 2, "guess"]);
  assert.equal(act(s, "deliver").length, 0); // guess first
  assert.deepEqual(names(can(s, "pick:9")), ["guess-made"]);
  assert.equal(guessRight(s), false);
  can(s, "deliver");
  assert.match(talk(s).say, /Mới có 2 hộp/);
  can(s, "add-row"); can(s, "add-row"); can(s, "add-row");
  can(s, "deliver");
  assert.match(talk(s).say, /nhiều hơn 4 hộp/);
  can(s, "set-a:4");
  can(s, "deliver"); // the same total, but another story
  assert.match(talk(s).say, /Cũng 20 cái, nhưng đây là 5 hộp, mỗi hộp 4 cái/);
  assert.equal(s.step, "act");
  can(s, "set-a:5"); can(s, "set-b:4");
  assert.deepEqual(names(can(s, "deliver")), ["order-checked", "round-done"]);
  assert.match(talk(s).sub, /9 là 5 \+ 4/);
  for (let i = 2; i <= ORDERS.length; i++) {
    can(s, "next");
    const r = ORDERS[i - 1];
    can(s, `pick:${r.a * r.b}`);
    assert.equal(guessRight(s), true);
    act(s, `set-a:${r.a}`); act(s, `set-b:${r.b}`);
    const done = names(can(s, "deliver"));
    assert.equal(done.includes("job-done"), i === ORDERS.length);
  }
  assert.equal(s.lamps, "100000");
  // the same job again: finished, but the lantern is lit already
  open(s, "order", ORDERS.length);
  can(s, "pick:0"); act(s, "set-a:0"); act(s, "set-b:5");
  assert.deepEqual(names(can(s, "deliver")), ["order-checked", "round-done"]);
});

test("job 2, turning: nothing can be finished without turning, and the total stays", () => {
  const s = start("turn");
  for (const r of TURNS) {
    assert.equal(act(s, "turn").length, 0);
    can(s, moves(s)[0].id);
    const out = can(s, "turn");
    assert.deepEqual([s.a, s.b], [r.b, r.a]);
    assert.equal(out[0].data.product, r.a * r.b);
    if (s.round < TURNS.length) can(s, "next");
  }
  assert.equal(s.lamps, "010000");
  const read = start("turn", 2);
  assert.deepEqual(picks(read).map(p => p.value), ["2 × 6", "6 × 2", "2 + 6"]);
  can(read, "pick:2 × 6");
  assert.equal(guessRight(read), true);
});

test("job 3, cutting: parts first, then the sum; another place gives the same total", () => {
  const s = start("cut");
  can(s, "pick:forgot");
  assert.equal(guessRight(s), null);
  assert.equal(act(s, "sum:56").length, 0);
  can(s, "cut:row:5");
  assert.deepEqual(known(s), [true, false]); // 7 × 5 is an easy fact, 7 × 3 has to be counted
  assert.equal(act(s, "sum:56").length, 0);
  can(s, "tally:2");
  const wrong = picksOf(s).find(n => n !== 56);
  assert.deepEqual(names(can(s, `sum:${wrong}`)), ["sum-answered"]);
  assert.equal(act(s, `sum:${wrong}`).length, 0); // a wrong button works once
  assert.deepEqual(names(can(s, "sum:56")), ["sum-answered", "round-done"]);
  can(s, "next");
  assert.equal(s.oldCut, "row5");
  can(s, "pick:keep");
  can(s, "cut:row:5"); // the same place does not count
  assert.equal(s.step, "act");
  assert.match(talk(s).say, /lần trước cắt rồi/);
  assert.ok(can(s, "cut:col:5").some(e => e.name === "round-done")); // 5 × 8 and 2 × 8 are both easy
  can(s, "next");
  can(s, "pick:54");
  can(s, "cut:row:3"); can(s, "tally:1"); can(s, "tally:2");
  assert.ok(names(can(s, "sum:54")).includes("job-done"));
  assert.equal(s.lamps, "001000");
});
const picksOf = s => moves(s).filter(m => m.id.startsWith("sum:")).map(m => Number(m.text));

test("job 3, second round finishes after every different cut and for no equal one", () => {
  for (const dir of ["row", "col"]) for (let at = 1; at < (dir === "row" ? 8 : 7); at++) {
    const s = start("cut", 2);
    can(s, "pick:keep");
    can(s, `cut:${dir}:${at}`);
    for (const i of [1, 2]) act(s, `tally:${i}`);
    assert.equal(s.step, dir === "row" && at === 5 ? "act" : "done", `${dir}${at}`);
  }
});

test("job 4, hidden cakes: only the missing factor opens the cloth", () => {
  const s = start("hide");
  for (const r of HIDES) {
    const key = r.ask;
    assert.ok(canSet(s, key) && !canSet(s, key === "a" ? "b" : "a"));
    for (let n = 1; n <= MAX; n++) {
      if (n === r[key]) continue;
      act(s, `set-${key}:${n}`);
      assert.deepEqual(names(can(s, "reveal")), ["cloth-checked"]);
      const now = key === "a" ? n * r.b : r.a * n;
      assert.match(talk(s).say, now < r.a * r.b ? /chưa đủ/ : /nhiều hơn/);
      assert.match(talk(s).sub, new RegExp(`${Math.abs(r.a * r.b - now)} cái`));
    }
    can(s, `set-${key}:${r[key]}`);
    assert.ok(names(can(s, "reveal")).includes("round-done"));
    if (s.round < HIDES.length) can(s, "next");
  }
  assert.equal(s.lamps, "000100");
});

test("job 5, one row more or fewer changes the product by one group", () => {
  const s = start("more");
  for (const r of MORES) {
    assert.ok(r.picks.includes(r.a * r.to));
    assert.equal(r.a * r.to - r.a * r.b, (r.to - r.b) * r.a);
    can(s, `pick:${r.picks[0]}`);
    assert.equal(canSet(s, "a"), false);
    while (s.step !== "done") can(s, r.to > r.b ? "add-row" : "drop-row");
    assert.equal(s.b, r.to);
    if (s.round < MORES.length) can(s, "next");
  }
  assert.equal(s.lamps, "000010");
});

// ---------- the wall and practice ----------

test("81 facts, folded 45, without tables 1, 2 and 5 only 21, and each of those can be cut to an easy part", () => {
  assert.deepEqual([0, 1, 2].map(w => wallCells(w).length), [81, 45, 21]);
  const folded = new Set(wallCells(1).map(([a, b]) => pairKey(a, b)));
  for (const [a, b] of wallCells(0)) assert.ok(folded.has(pairKey(a, b)));
  for (const [a, b] of wallCells(2)) { assert.ok(!isEasy(a, b)); const c = smartCut(a, b); assert.ok(cutParts(a, b, c.dir, c.at).some(q => q.easy)); }
  const s = start("drill");
  can(s, "pick:all"); can(s, "fold");
  assert.equal(s.wall, 1);
  can(s, "next"); assert.equal(s.wall, 2);
  can(s, "next"); assert.equal(s.wall, 3);
  assert.equal(s.step, "guess");
});

const practise = (table, answerer, n) => {
  const s = start("drill", 1, { wall: 3, table });
  const asked = [];
  for (let i = 0; i < n; i++) {
    const key = pairKey(s.a, s.b);
    asked.push(key);
    const right = answerer(key, i, s);
    if (!right) can(s, `pick:${choices(s.a, s.b).find(v => v !== s.a * s.b)}`);
    can(s, `pick:${s.a * s.b}`);
    can(s, "next");
  }
  return { s, asked };
};

test("tables follow the programme, and a set holds exactly its own facts", () => {
  assert.deepEqual(TABLES.g2, [2, 5]);
  assert.deepEqual(TABLES.t34.concat(TABLES.t67, TABLES.t89), [3, 4, 6, 7, 8, 9]);
  assert.equal(pool("g2").length, 19);
  assert.equal(pool("all").length, new Set([2, 3, 4, 5, 6, 7, 8, 9].flatMap(t => Array.from({ length: 10 }, (_, i) => pairKey(t, i + 1)))).size);
  for (const t of Object.keys(TABLES)) for (const { a, b } of [...Array(40)].map((_, i) => { const s = start("drill", 1, { wall: 3, table: t, asked: i }); return s; })) assert.ok(TABLES[t].includes(a) || TABLES[t].includes(b));
});

test("a fact answered wrong comes back after three others, one known well comes back rarely", () => {
  const { asked } = practise("all", (key, i) => i !== 6, 30);
  const missed = asked[6];
  assert.equal(asked.indexOf(missed, 7), 10);
  // four right answers in a row: then at least 40 questions pass while others are waiting
  const sure = practise("all", () => true, 400).asked;
  const seen = {};
  sure.forEach((key, i) => (seen[key] ??= []).push(i));
  for (const list of Object.values(seen)) {
    const gaps = list.slice(1).map((v, i) => v - list[i]);
    if (gaps.length >= 3) assert.ok(gaps[2] >= GAP[4] - 1, `${gaps}`);
    assert.ok(gaps.every(g => g >= 3));
  }
  assert.equal(Object.keys(seen).length, pool("all").length); // nothing is forgotten
});

test("a missed fact keeps its distance also when all the others are well known", () => {
  for (const table of ["g2", "t67"]) {
    const { asked } = practise(table, (key, i) => i < 120 || i % 20 !== 0, 200);
    for (let i = 120; i + 4 < 200; i += 20) assert.equal(asked.indexOf(asked[i], i + 1), i + 4, `${table} ${i}`);
  }
});

test("never the same fact twice running, and a weak fact is asked more often than a sure one", () => {
  const weak = "6x7";
  const { asked } = practise("t67", key => key !== weak, 80);
  for (let i = 1; i < asked.length; i++) assert.notEqual(asked[i], asked[i - 1]);
  const count = key => asked.filter(k => k === key).length;
  const others = pool("t67").filter(k => k !== weak).map(count);
  assert.ok(count(weak) > 2 * Math.max(...others), `${count(weak)} against ${Math.max(...others)}`);
});

test("a right answer lights the pair and its partner together; a wrong or helped one lights nothing yet", () => {
  const s = start("drill", 1, { wall: 3, table: "t67" });
  can(s, "tile:6x7");
  assert.deepEqual([s.a, s.b], [6, 7]);
  can(s, "pick:36");
  assert.deepEqual([tileOf(s, 6, 7), s.step], [0, "act"]);
  assert.match(talk(s).say, /36 cái mới đủ 6 hàng/);
  can(s, "pick:42");
  assert.equal(litTiles(s), 0);
  can(s, "tile:7x6"); can(s, "see"); can(s, "pick:42");
  assert.equal(litTiles(s), 0);
  can(s, "tile:7x6");
  const out = can(s, "pick:42");
  assert.deepEqual(names(out), ["fact-answered", "pair-lit"]);
  assert.deepEqual([tileOf(s, 6, 7), tileOf(s, 7, 6), litTiles(s), litPairs(s)], [1, 1, 2, 1]);
  can(s, "tile:6x7"); can(s, "pick:42");
  assert.equal(tileOf(s, 6, 7), 2);
  can(s, "tile:6x7"); can(s, "pick:36"); // a later slip never puts a tile out
  assert.equal(tileOf(s, 7, 6), 2);
});

test("the practice lantern lights at ten pairs, a full set is reported once", () => {
  const s = start("drill", 1, { wall: 3, table: "g2" });
  let lamps = 0;
  let full = 0;
  for (let i = 0; i < 120; i++) {
    const out = can(s, `pick:${s.a * s.b}`);
    if (names(out).includes("job-done")) { lamps++; assert.equal(litPairs(s), LAMP_PAIRS); }
    if (names(out).includes("table-full")) { full++; assert.ok(pool("g2").every(k => s.cards[k].best)); }
    can(s, "next");
  }
  assert.deepEqual([lamps, full, s.lamps, s.full], [1, 1, "000001", "g2"]);
});

// ---------- one state, one picture: numbers on the paper, beside the rows and in the bubble ----------

/** Every "x op y = z" in a text must be true; "?" stands for an open number and is skipped. */
const checkSums = (text, where) => {
  for (const m of text.matchAll(/(\d+(?:\s*[×+−:]\s*\d+)+)\s*=\s*(\d+(?:\s*\+\s*\d+)*)/g)) {
    const value = side => { const t = side.replace(/−/g, "-").split(/\s+/); let v = Number(t[0]); for (let i = 1; i < t.length; i += 2) v = t[i] === "×" ? v * Number(t[i + 1]) : t[i] === ":" ? v / Number(t[i + 1]) : t[i] === "+" ? v + Number(t[i + 1]) : v - Number(t[i + 1]); return v; };
    assert.equal(value(m[1]), value(m[2]), `${where}: ${m[0]}`);
  }
};
const lines = s => note(s).map(l => l.tokens.map(t => t[0]).join(" "));

function checkPicture(s) {
  const where = JSON.stringify(s);
  const t = talk(s);
  assert.ok(t.say && ["ask", "tell", "hmm", "ok"].includes(t.mood), where);
  const said = `${t.say} ${t.sub}`;
  const paper = lines(s);
  for (const text of [said, ...paper]) {
    assert.ok(!/undefined|NaN|null|Infinity|\[object/.test(text), `${text} ${where}`);
    checkSums(text, where);
  }
  assert.ok(t.say.length <= 75 && t.sub.length <= 80, `too long for a phone: ${said}`);
  // "x được lấy y lần là p"
  for (const m of said.matchAll(/(\d+) được lấy (\d+) lần (?:là|vẫn là) (\d+)/g)) assert.equal(Number(m[1]) * Number(m[2]), Number(m[3]), said);
  // the counting beside the rows belongs to the tray
  const counts = rowCounts(s);
  assert.equal(counts.length, s.b);
  counts.forEach((v, i) => v && v !== "?" && assert.equal(Number(v), s.a * (i + 1), where));
  const parts = partsOf(s);
  if (parts) {
    assert.equal(parts[0].p + parts[1].p, s.a * s.b);
    for (const i of [0, 1]) partCounts(s, i).forEach((v, r) => v && assert.equal(Number(v), parts[i].a * (r + 1)));
    assert.ok(counts.every(v => v === ""));
  }
  // while a product is asked for, nothing on the screen says it
  if (isSecret(s)) {
    const [a, b] = askedPair(s);
    const p = String(a * b);
    if (s.mode !== "hide") {
      if (Number(p) > MAX) assert.ok(!counts.includes(p), `the counting gives ${p} away: ${where}`);
      const told = [...paper, said].some(x => new RegExp(`(^|\\D)${a} × ${b} = ${p}(\\D|$)`).test(x));
      assert.ok(!told, `${p} is given away: ${where}`);
      if (s.mode === "drill") assert.ok(!paper.some(x => new RegExp(`${b} × ${a} = ${p}`).test(x)));
    } else assert.ok(counts.every(v => v === "") && !paper.some(x => x.startsWith(`${s.a} × ${s.b} =`)));
  }
  const list = moves(s);
  assert.equal(new Set(list.map(m => m.id)).size, list.length);
  assert.ok(list.some(m => !m.off), `a dead end: ${where}`);
  assert.ok(s.a >= 0 && s.a <= MAX && s.b >= 0 && s.b <= MAX && Number.isInteger(s.a) && Number.isInteger(s.b));
}

test("fuzz: thousands of random actions never throw, never contradict themselves and never lose progress", () => {
  const rand = seeded(20261226);
  const pick = list => list[Math.floor(rand() * list.length)];
  const free = () => pick([`set-a:${Math.floor(rand() * 12) - 1}`, `set-b:${Math.floor(rand() * 12) - 1}`, "add-row", "drop-row", `cut:row:${Math.floor(rand() * 11)}`, `cut:col:${Math.floor(rand() * 11)}`, `tile:${1 + Math.floor(rand() * 9)}x${1 + Math.floor(rand() * 9)}`, "refold", "turn", "nonsense", "pick:7", ""]);
  const s = initialState();
  const done = {};
  for (let i = 0; i < 12000; i++) {
    const roll = rand();
    const before = s.lamps;
    const lit = litTiles(s);
    if (roll < 0.62) { const m = pick(moves(s)); const out = act(s, m.id); if (!m.off) assert.ok(out.length, `${m.id} does nothing in ${JSON.stringify(s)}`); else assert.equal(out.length, 0); for (const e of out) done[e.name] = (done[e.name] ?? 0) + 1; }
    else if (roll < 0.9) act(s, free());
    else if (roll < 0.93) act(s, `mode:${pick(MODES)}`);
    else if (roll < 0.95) { s.table = pick(Object.keys(TABLES)); setTable(s); }
    else if (roll < 0.975) { const key = pick(["a", "b"]); if (canSet(s, key)) { s[key] = Math.floor(rand() * 11); trayChanged(s); } }
    else if (canCut(s)) { s.cutDir = pick(["none", "row", "col"]); s.cutAt = 1 + Math.floor(rand() * 9); cutChanged(s); }
    checkPicture(s);
    for (let k = 0; k < 6; k++) assert.ok(s.lamps[k] >= before[k]);
    if (roll < 0.62) assert.ok(litTiles(s) >= lit);
    if (i % 7 === 0) { const again = sanitize(JSON.parse(JSON.stringify(s))); assert.deepEqual(again, s, "a saved state comes back unchanged"); }
  }
  for (const name of ["round-done", "job-done", "pair-lit", "fact-answered", "tray-cut", "tray-turned", "wall-folded", "sum-answered", "cloth-checked", "order-checked"]) assert.ok(done[name], `${name} never happened`);
});

test("every pair as a practice question: every wrong button explains itself, help and cuts agree", () => {
  for (const [a, b] of all()) {
    if (!a && !b) continue;
    for (const n of choices(a, b)) {
      const s = sanitize({ mode: "drill", wall: 3, table: [0, 1, 10].some(t => [a, b].includes(t)) ? "rule" : "all", q: `${a}x${b}` });
      assert.deepEqual([s.a, s.b, s.step], [a, b, "guess"]);
      checkPicture(s);
      can(s, `pick:${n}`);
      checkPicture(s);
      assert.equal(s.step, n === a * b ? "done" : "act");
    }
    const s = sanitize({ mode: "drill", wall: 3, table: [0, 1, 10].some(t => [a, b].includes(t)) ? "rule" : "all", q: `${a}x${b}` });
    can(s, "see");
    checkPicture(s);
    for (const dir of ["row", "col"]) for (let at = 1; at < (dir === "row" ? b : a); at++) { can(s, `cut:${dir}:${at}`); checkPicture(s); act(s, "tally:1"); act(s, "tally:2"); checkPicture(s); assert.deepEqual(known(s), [true, true]); }
    can(s, `pick:${a * b}`);
    checkPicture(s);
  }
});

test("free play: every tray, turned and cut everywhere, keeps numbers and picture together", () => {
  for (const [a, b] of all()) {
    const s = start("free");
    act(s, `set-a:${a}`); act(s, `set-b:${b}`);
    assert.deepEqual([s.a, s.b], [a, b]);
    checkPicture(s);
    for (const dir of ["row", "col"]) for (let at = 1; at < (dir === "row" ? b : a); at++) {
      act(s, `cut:${dir}:${at}`);
      assert.deepEqual([s.cutDir, s.cutAt], [dir, at]);
      checkPicture(s);
      const parts = partsOf(s).map(q => q.p);
      can(s, "turn");
      assert.deepEqual(partsOf(s).map(q => q.p), parts);
      can(s, "turn");
    }
  }
});

test("the panel's steppers and selects end in the same states as the scene", () => {
  const s = start("cut");
  can(s, "pick:forgot");
  Object.assign(s, { cutDir: "row", cutAt: 9 }); // 9 is past the edge of 8 rows
  cutChanged(s);
  assert.deepEqual([s.cutDir, s.cutAt], ["row", 7]);
  const h = start("hide");
  h.b = 0;
  trayChanged(h);
  assert.equal(h.b, 1);
  const m = start("more");
  can(m, "pick:42");
  m.b = 7;
  assert.deepEqual(names(trayChanged(m)), ["tray-changed", "round-done"]);
});

// ---------- state from the host ----------

test("restored states report nothing by themselves and forged ones are repaired", () => {
  assert.deepEqual(sanitize(undefined), initialState());
  assert.deepEqual(sanitize({}), initialState());
  assert.deepEqual(sanitize([1, 2]), initialState());
  for (const mode of MODES) for (let round = 1; round <= ROUNDS[mode]; round++) for (const step of ["guess", "act", "done"]) {
    const s = sanitize({ mode, round, step, wall: 3 });
    checkPicture(s);
    assert.equal(s.lamps, "000000"); // a finished round from outside is not an achievement
    assert.equal(settle(s).length, 0);
  }
  const s = sanitize({ mode: "drill", wall: 99, q: "77x99", cards: { "3x2": { level: 9 }, "2x3": { level: 2, due: 1e9, best: 7 }, __proto__: 1, "0x0": { level: 1 }, "4x4": null, "5x6": "x" }, asked: -3, tried: "no", lamps: "1111", full: "g2,evil", table: "__proto__" });
  assert.deepEqual([s.wall, s.asked, s.lamps, s.full, s.table, Object.keys(s.cards)], [0, 0, "000000", "g2", "g2", ["2x3"]]);
  assert.ok(s.cards["2x3"].due <= GAP[2] && s.cards["2x3"].best <= 2);
});

test("fuzz: garbage from the host never throws and always gives a playable state", () => {
  const rand = seeded(77);
  const junk = [undefined, null, NaN, Infinity, -1, 0, 1, 2, 3, 5, 7, 8, 1e12, 2.5, "", "x", "56", "row", "col", "keep", "order", "cut", "drill", "hide", "more", "free", "turn", "act", "done", "guess", "7x8", "6x7", "row5", "col3", "colx", true, false, [], [56, 42, "a"], {}, { a: 1 }];
  const pick = () => junk[Math.floor(rand() * junk.length)];
  for (let i = 0; i < 6000; i++) {
    const v = {};
    for (const key of Object.keys(initialState())) if (rand() < 0.75) v[key] = pick();
    if (rand() < 0.8) v.mode = MODES[Math.floor(rand() * MODES.length)];
    if (rand() < 0.5) v.wall = 3;
    if (rand() < 0.4) v.cards = { "7x8": { level: pick(), due: pick(), best: pick() }, [pick()]: pick() };
    const s = sanitize(v);
    checkPicture(s);
    assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort());
    assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s);
    const m = moves(s).find(x => !x.off);
    assert.ok(act(s, m.id).length);
    checkPicture(s);
  }
  assert.equal(JOBS.length, 6);
  assert.equal(CUTS[1].again, true);
  assert.equal(typeof M.TABLE_NAMES.g2, "string");
});
