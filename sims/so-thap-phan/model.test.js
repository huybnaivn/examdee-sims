import test from "node:test";
import assert from "node:assert/strict";
import {
  ONE, PLACES, MAX, LANE, MODES, JOBS, ROUNDS, ROUND_TO, SHELLS, TIMES, DEEP, SIGN, PIECES, RACERS,
  initialState, sanitize, setFree, open, act, moves, talk, board, solve, picks,
  text, digits, deepText, num, regroup, valueOf, compare, firstDifference, round, placesFor, roundName, readInt, read, words, byPlace,
  roundOf, flagAt, flagText, deepDigits, laneValue, trayValue, cardsValue, cardsText, commaValue, commaText, shelters, guessRight, guessText, judged, wrongGap,
} from "./model.js";

const at = (mode, n = 1) => { const s = initialState(); open(s, mode, n); return s; };
const rightPick = s => roundOf(s).picks.find(o => o.right).value;
const wrongPicks = s => roundOf(s).picks.filter(o => !o.right).map(o => o.value);
/** Open a round and make the right guess. */
const begin = (mode, n) => { const s = at(mode, n); act(s, `pick:${rightPick(s)}`); return s; };
const names = events => events.map(e => e.name);
const every = f => { for (const mode of JOBS) for (let n = 1; n <= ROUNDS[mode]; n++) f(mode, n); };

// ---------- numbers ----------

test("each place is ten times smaller than the one on its left", () => {
  for (let i = 1; i < PLACES.length; i++) assert.equal(10 * PLACES[i].unit, PLACES[i - 1].unit);
  assert.equal(10 * PIECES.c.unit, PIECES.d.unit);
  assert.equal(text(PIECES.d.unit), "0,1");
  assert.equal(text(PIECES.c.unit), "0,01");
});

test("writing a number with a comma, in whole thousandths", () => {
  assert.equal(text(500), "0,5");
  assert.equal(text(500, 2), "0,50");
  assert.equal(text(50), "0,05");
  assert.equal(text(60, 3), "0,060");
  assert.equal(text(450), "0,45");
  assert.equal(text(1000), "1");
  assert.equal(text(1000, 1), "1,0");
  assert.equal(text(12500), "12,5");
  assert.equal(text(7), "0,007");
  assert.equal(text(0), "0");
  assert.equal(text(MAX), "9,999");
  for (let v = 0; v <= MAX; v++) {
    assert.equal(Math.round(num(text(v)) * ONE), v);
    assert.equal(num(text(v, 3)), num(text(v))); // zeros at the end change nothing
    assert.equal(valueOf(digits(v)), v);
  }
  assert.equal(deepText(45, 2), "0,45");
  assert.equal(deepText(50, 2), "0,50");
  assert.equal(deepText(453, 3), "0,453");
  assert.equal(deepText(10, 1), "1,0");
  assert.equal(deepText(1, 0), "1");
});

test("sums are exact, unlike in floating point", () => {
  assert.notEqual(0.1 + 0.2, 0.3);
  assert.equal(text(100 + 200), "0,3");
  assert.equal(text(90 + 10), "0,1");
  assert.equal(text(900 + 100), "1");
  assert.equal(text(950 + 50), "1");
});

test("ten of a place make one of the next, and the value stays", () => {
  assert.deepEqual(regroup({ u: 0, d: 0, c: 10, m: 0 }), { counts: { u: 0, d: 1, c: 0, m: 0 }, into: ["d"] });
  const c = regroup({ u: 0, d: 9, c: 10, m: 0 }); // 0,95 + 0,05
  assert.deepEqual(c.counts, { u: 1, d: 0, c: 0, m: 0 });
  assert.deepEqual(c.into, ["d", "u"]);
  assert.deepEqual(regroup({ u: 9, d: 9, c: 9, m: 10 }).counts, { u: 10, d: 0, c: 0, m: 0 });
  for (let k = 0; k < 2000; k++) {
    const b = Object.fromEntries(PLACES.map(p => [p.key, (k * ((p.unit % 7) + 3)) % 23]));
    const { counts } = regroup(b);
    assert.equal(valueOf(counts), valueOf(b));
    for (const p of PLACES.slice(1)) assert.ok(counts[p.key] <= 9);
  }
});

test("comparing: place by place from the left, however many digits", () => {
  assert.equal(compare(500, 450), 1); // 0,5 > 0,45 although 5 < 45
  assert.equal(compare(300, 380), -1); // and fewer digits is not larger either
  assert.equal(compare(90, 100), -1);
  assert.equal(compare(500, 500), 0);
  assert.equal(firstDifference(500, 450).key, "d");
  assert.equal(firstDifference(300, 380).key, "c");
  assert.equal(firstDifference(90, 100).key, "d");
  assert.equal(firstDifference(1090, 1100).key, "d");
  assert.equal(firstDifference(10000, 9990).key, "u");
  assert.equal(firstDifference(77, 77), null);
  for (let a = 0; a < 3000; a += 37) for (let b = 0; b < 3000; b += 41) {
    assert.equal(compare(a, b), Math.sign(a - b));
    const p = firstDifference(a, b);
    if (p) assert.equal(compare(a, b), Math.sign(digits(a)[p.key] - digits(b)[p.key]));
    else assert.equal(a, b);
  }
});

test("rounding to ones, tenths and hundredths, half up", () => {
  assert.equal(text(round(2345, 100), 1), "2,3");
  assert.equal(text(round(2350, 100), 1), "2,4");
  assert.equal(round(2450, 1000), 2000);
  assert.equal(round(2500, 1000), 3000);
  assert.equal(text(round(950, 100), 1), "1,0");
  assert.equal(round(9999, 10), 10000);
  assert.equal(text(round(1234, 10), 2), "1,23");
  for (const unit of ROUND_TO) for (let v = 0; v <= MAX; v += 7) {
    const r = round(v, unit);
    assert.equal(r % unit, 0);
    assert.ok(Math.abs(r - v) <= unit / 2);
    assert.equal(r, Math.round(v / unit) * unit);
    assert.equal(placesFor(unit), { 1000: 0, 100: 1, 10: 2 }[unit]);
  }
  assert.equal(roundName(100), "hàng phần mười");
});

// ---------- reading aloud ----------

test("reading whole numbers", () => {
  const cases = { 0: "không", 5: "năm", 10: "mười", 11: "mười một", 15: "mười lăm", 21: "hai mươi mốt", 25: "hai mươi lăm", 34: "ba mươi bốn", 100: "một trăm", 105: "một trăm linh năm", 110: "một trăm mười", 251: "hai trăm năm mươi mốt", 1000: "một nghìn", 1005: "một nghìn không trăm linh năm", 1050: "một nghìn không trăm năm mươi", 1234: "một nghìn hai trăm ba mươi bốn", 2015: "hai nghìn không trăm mười lăm", 9999: "chín nghìn chín trăm chín mươi chín" };
  for (const [n, w] of Object.entries(cases)) assert.equal(readInt(Number(n)), w, n);
});

test("reading decimals: phẩy, không năm, mốt, lăm, linh", () => {
  const cases = {
    "0,05": "không phẩy không năm", "0,5": "không phẩy năm", "0,45": "không phẩy bốn mươi lăm", "12,5": "mười hai phẩy năm", "12,15": "mười hai phẩy mười lăm", "3,21": "ba phẩy hai mươi mốt", "7": "bảy",
    "1234,05": "một nghìn hai trăm ba mươi bốn phẩy không năm", "0,50": "không phẩy năm mươi", "0,10": "không phẩy mười",
    "0,001": "không phẩy không không một", "0,005": "không phẩy không không năm", "0,035": "không phẩy không trăm ba mươi lăm", "0,405": "không phẩy bốn trăm linh năm", "0,453": "không phẩy bốn trăm năm mươi ba", "206,075": "hai trăm linh sáu phẩy không trăm bảy mươi lăm", "0,400": "không phẩy bốn trăm", "1,35": "một phẩy ba mươi lăm",
  };
  for (const [t, w] of Object.entries(cases)) assert.equal(read(t), w, t);
  assert.equal(words(500, 2), "không phẩy năm mươi");
  const seen = new Set();
  for (let v = 0; v <= MAX; v++) { const w = words(v); assert.doesNotMatch(w, /undefined|NaN| {2}/); assert.ok(!seen.has(w), w); seen.add(w); }
  assert.equal(byPlace(2045), "2 đơn vị, 4 phần trăm, 5 phần nghìn");
  assert.equal(byPlace(0), "0 đơn vị");
});

// ---------- the rounds ----------

test("every round has one right guess, and a reason for every wrong one", () => {
  every((mode, n) => {
    const r = roundOf(at(mode, n));
    assert.equal(r.picks.filter(o => o.right).length, 1, `${mode} ${n}`);
    for (const o of r.picks) assert.equal(!!o.why, !o.right);
    assert.equal(new Set(r.picks.map(o => o.text)).size, r.picks.length);
  });
});

test("before the guess nothing on screen gives the answer away", () => {
  const answer = { cut: ["0,1 m", null, "0,001"], ten: ["= 0,1", "= 1", "= 1"], race: ["xa hơn!", "xa hơn!", "xa hơn!"] };
  every((mode, n) => {
    const s = at(mode, n);
    const shown = JSON.stringify([talk(s), board(s)]);
    const a = answer[mode]?.[n - 1];
    if (a) assert.ok(!shown.includes(a), `${mode} ${n}: ${shown}`);
    assert.doesNotMatch(shown, /[<>]| = \d/); // no finished comparison or sum
    assert.equal(guessRight(s), null);
    assert.equal(guessText(s), "");
    assert.deepEqual(moves(s).map(m => m.id), roundOf(s).picks.map(o => `pick:${o.value}`)); // nothing to do but guess
    // a guess alone does not tell either, except where the picture has shown it (the comma)
    act(s, `pick:${wrongPicks(s)[0]}`);
    assert.equal(judged(s), mode === "comma");
    if (mode !== "comma") assert.ok(!Object.values(talk(s)).includes(roundOf(s).picks.find(o => o.value === s.guess).why));
  });
  assert.ok(!JSON.stringify([talk(at("zoom", 1)), board(at("zoom", 1))]).includes("0,45"));
  assert.ok(!JSON.stringify([talk(at("zoom", 3)), board(at("zoom", 3))]).includes("0,453"));
});

test("cutting: 9 cuts make 10 pieces, three times over", () => {
  for (let n = 1; n <= 3; n++) {
    const s = begin("cut", n);
    assert.deepEqual(names(act(s, "cut")), ["cut-made"]);
    assert.deepEqual(act(s, "cuts:5"), [{ name: "cut-made", data: { cuts: 5, pieces: 6 } }]);
    assert.deepEqual(act(s, "cuts:3"), []); // a cut cannot be undone
    assert.equal(s.step, "act");
    assert.ok(names(act(s, "cuts:9")).includes("round-done"));
    assert.equal(roundOf(s).size * 10 ** n, ONE); // 10 pieces, 100 pieces, 1000 pieces make 1 m
    assert.ok(board(s).big.endsWith(`${text(roundOf(s).size)} m`));
  }
});

test("zoom: the flag's number is the glass's step and the tick on it", () => {
  const s = begin("zoom", 1);
  assert.deepEqual(act(s, "flag:5"), []); // nothing is open yet
  act(s, "look:5");
  act(s, "flag:4");
  assert.equal(flagText(s), "0,54");
  assert.deepEqual(names(act(s, "check")), ["flag-checked"]);
  assert.match(talk(s).say, /0,54.*0,45/);
  assert.ok(wrongGap(s));
  act(s, "look:4"); assert.equal(s.told, "");
  act(s, "check"); assert.ok(!wrongGap(s)); assert.match(talk(s).say, /0,44/);
  act(s, "flag+");
  assert.deepEqual(names(act(s, "check")), ["flag-checked", "round-done"]);
  // the last tick of a step is the first of the next one
  const e = begin("zoom", 1); act(e, "look:3"); act(e, "flag:10"); assert.equal(flagText(e), "0,40");
  // 0,07 is not 0,7
  const z = begin("zoom", 2); act(z, "look"); assert.equal(z.at, 7); assert.equal(flagText(z), "0,70"); act(z, "check"); assert.equal(z.step, "act");
  act(z, "look:0"); act(z, "flag:7"); act(z, "check"); assert.equal(z.step, "done");
  const t = begin("zoom", 3); act(t, "look:5"); act(t, "flag:3"); assert.deepEqual(flagAt(t), { k: 453, n: 3 }); act(t, "check"); assert.equal(t.step, "done");
});

test("there is always another number in between, as far as the picture goes", () => {
  const s = begin("zoom", 3); act(s, "look:5"); act(s, "flag:3"); act(s, "check");
  let last = "453";
  while (act(s, "deeper").length) {
    const now = deepDigits(s);
    assert.equal(now.length, last.length + 1);
    const n = now.length;
    assert.ok(Number(now) > Number(last) * 10 && Number(now) < (Number(last) + 1) * 10); // strictly inside
    const [a, b, c] = talk(s).say.match(/0,\d+/g);
    assert.deepEqual([a, b, c], [`0,${last}`, `0,${String(Number(last) + 1).padStart(n - 1, "0")}`, `0,${now}`]);
    last = now;
  }
  assert.equal(s.deep, DEEP.length);
  assert.ok(!/0/.test(DEEP)); // a zero at the end would be the number we already had
});

test("the race: sticks must be as long as the number, in any mixture", () => {
  const s = begin("race", 1);
  assert.deepEqual(act(s, "send"), []); // nothing laid yet
  for (let i = 0; i < 5; i++) act(s, "lay:0:c"); // 0,5 taken for five hundredths
  act(s, "send");
  assert.equal(s.told, "lane0");
  assert.match(talk(s).say, /Ốc Tí mới dài 0,05 m, phải là 0,5 m/);
  for (let i = 0; i < 5; i++) act(s, "lift:0:c");
  for (let i = 0; i < 4; i++) act(s, "lay:0:d");
  for (let i = 0; i < 10; i++) act(s, "lay:0:c"); // 4 long ones and 10 short ones are 0,5 too
  assert.equal(laneValue(s, 0), 500);
  assert.deepEqual(act(s, "lay:0:c"), []); // no more than ten short ones
  for (let i = 0; i < 5; i++) act(s, "lay:1:d");
  for (let i = 0; i < 4; i++) act(s, "lay:1:c"); // 0,54 instead of 0,45
  act(s, "send"); assert.equal(s.told, "lane1"); assert.match(talk(s).say, /0,54/);
  act(s, "lift:1:d"); act(s, "lay:1:c");
  assert.ok(names(act(s, "send")).includes("round-done"));
  // the lane is 0,6 m long: 45 long sticks do not fit
  const f = begin("race", 1); let n = 0; while (act(f, "lay:1:d").length) n++; assert.equal(n * 100, LANE);
});

test("the race: words, sign and winner agree with the numbers", () => {
  for (let n = 1; n <= 3; n++) {
    const s = begin("race", n); solve(s);
    const [a, b] = roundOf(s).goal;
    assert.equal(rightPick(s), a > b ? "a" : "b");
    assert.ok(talk(s).say.includes(`${text(a)} m ${SIGN[compare(a, b)]} ${text(b)} m: ${RACERS[a > b ? 0 : 1]}`));
    assert.equal(board(s).note, `hơn nhau ${text(Math.abs(a - b))} m`);
    const da = digits(a); const db = digits(b); const p = firstDifference(a, b).key;
    const sub = talk(s).sub;
    assert.ok(sub.includes(`${da[p]} ${SIGN[compare(da[p], db[p])]} ${db[p]}`), sub);
  }
});

test("ten make one: pieces are exchanged, never lost", () => {
  for (let n = 1; n <= 3; n++) {
    const s = begin("ten", n);
    const r = roundOf(s);
    const whole = valueOf(r.start) + r.add * (r.unit === "c" ? 10 : 100);
    const left = () => s.left * (r.unit === "c" ? 10 : 100);
    while (s.left) { assert.ok(act(s, "put").length); assert.equal(trayValue(s) + left(), whole); }
    assert.equal(s.step, "act"); // ten in one place is not a digit: not finished
    assert.ok(s.c === 10 || s.d === 10);
    if (s.c === 10) { act(s, "trade:c"); assert.equal(trayValue(s), whole); }
    if (n > 1) { assert.equal(s.step, "act"); act(s, "trade:d"); assert.equal(trayValue(s), whole); }
    assert.equal(s.step, "done");
    assert.ok(board(s).big.endsWith(`= ${text(whole)}`));
    assert.equal(rightPick(s), text(whole));
    assert.ok(talk(s).say.startsWith(board(s).big));
  }
});

test("zeros: at the end nothing changes, after the comma everything does", () => {
  const s = begin("zero", 1);
  act(s, "ins:0"); assert.equal(cardsText(s), "0,05"); assert.equal(s.step, "act"); assert.match(talk(s).say, /0,05/);
  act(s, "undo"); act(s, "ins:1");
  assert.equal(cardsText(s), "0,50"); assert.equal(cardsValue(s), 500); assert.equal(s.step, "done"); assert.equal(board(s).big, "0,5 = 0,50");
  const b = begin("zero", 2);
  act(b, "ins:1"); assert.equal(b.step, "act"); act(b, "undo"); act(b, "ins:0");
  assert.equal(cardsValue(b) * 10, 500); assert.equal(board(b).big, "0,5 > 0,05");
  const c = begin("zero", 3);
  assert.equal(cardsValue(c), 60);
  act(c, "del:whole"); assert.equal(cardsText(c), "0,060"); assert.equal(c.told, "whole");
  act(c, "del:0"); assert.equal(cardsText(c), "0,60"); assert.equal(cardsValue(c), 600); assert.match(talk(c).say, /0,60.*gấp 10/);
  act(c, "undo"); assert.ok(names(act(c, "del:2")).includes("round-done")); assert.equal(cardsText(c), "0,06"); assert.equal(cardsValue(c), 60);
  assert.equal(guessText(c), "Số 0 cuối cùng");
});

test("the comma: one digit to the left is ten times smaller", () => {
  for (let n = 1; n <= 3; n++) {
    const s = begin("comma", n);
    for (let p = 1; p < 4; p++) assert.equal(commaValue(s, p + 1), 10 * commaValue(s, p));
    const r = roundOf(s);
    assert.notEqual(r.at, r.to);
    act(s, "check"); assert.equal(s.told, "size"); assert.equal(s.step, "act");
    act(s, `comma:${r.to}`);
    assert.equal(s.told, r.to < r.at ? "left" : "right");
    assert.match(talk(s).sub, r.to < r.at ? /trái.*bé đi 10 lần/ : /phải.*lớn lên 10 lần/);
    assert.doesNotMatch(talk(s).say, /Đúng/); // not told before the learner decides
    assert.ok(names(act(s, "check")).includes("round-done"));
  }
  assert.deepEqual([1, 2, 3, 4].map(p => commaText(at("comma", 1), p)), ["0,135", "1,35", "13,5", "135"]);
  assert.deepEqual([1, 2, 3, 4].map(p => commaText(at("comma", 3), p)), ["0,035", "0,35", "3,5", "35"]);
  const j = begin("comma", 1); act(j, "comma:1"); assert.equal(j.told, "lefts"); assert.match(talk(j).sub, /bấy nhiêu lần 10/);
});

test("a wrong size is compared with things of about that size", () => {
  // storeys of 3,3 m, a pencil 0,175 m, a cat 0,4 m, a car 4 m, a bus 12 m
  const about = { "cây bút chì": 0.175, "nhà 4 tầng": 13.2, "nhà 40 tầng": 132, "nhà 5 tầng": 16.5, "nhà 50 tầng": 165, "con mèo": 0.4, "ô tô": 4, "ba chiếc xe buýt": 36 };
  for (let n = 1; n <= 3; n++) for (let p = 1; p <= 4; p++) {
    const s = begin("comma", n);
    const like = roundOf(s).like[p - 1];
    if (p === roundOf(s).to) { assert.equal(like, ""); continue; }
    const size = Object.entries(about).find(([k]) => like.includes(k))?.[1];
    const ratio = commaValue(s, p) / ONE / size;
    assert.ok(ratio > 0.7 && ratio < 1.4, `${like} ${ratio}`);
    act(s, `comma:${p}`); act(s, "check");
    assert.match(talk(s).sub, p > roundOf(s).to ? /To quá.*trái/ : /Bé quá.*phải/);
  }
});

test("free part: the snail runs to the nearer mushroom, and the words say why", () => {
  const s = at("free");
  for (const place of ROUND_TO) for (let v = 0; v <= MAX; v += 5) for (const g of ["lo", "hi"]) {
    Object.assign(s, { v, place }); setFree(s);
    const { lo, hi, home } = shelters(s);
    assert.ok(lo <= v && v < hi && hi - lo === place);
    assert.deepEqual(names(act(s, "rain")), ["rain-started"]);
    assert.equal(s.step, home ? "done" : "guess");
    if (home) { assert.match(talk(s).say, /ngay dưới nấm/); assert.equal(round(v, place), v); continue; }
    assert.ok(!talk(s).say.includes("làm tròn đến"));
    assert.deepEqual(picks(s).map(o => o.value), ["lo", "hi"]);
    const out = act(s, `pick:${g}`);
    assert.equal(out[1].data.right, Number((g === "hi" ? hi : lo) === round(v, place)));
    const { say, sub } = talk(s);
    assert.ok(say.endsWith(`là ${text(round(v, place), placesFor(place))}.`));
    if ((v - lo) * 2 === place) assert.match(sub, /chính giữa/);
    else {
      const [, a, , b] = sub.match(/[\d,]+\d|\d/g).map(num);
      assert.equal(a < b, round(v, place) === lo);
      assert.notEqual(a, b);
    }
    act(s, "dry"); assert.equal(s.step, "act");
  }
});

test("free part: wheels carry over like an odometer and stop at both ends", () => {
  const s = at("free"); s.v = 990;
  act(s, "add:10"); assert.equal(text(s.v), "1");
  act(s, "sub:1"); assert.equal(text(s.v), "0,999");
  s.v = 9950; assert.deepEqual(act(s, "add:100"), []); assert.deepEqual(act(s, "add:1000"), []); assert.equal(act(s, "add:10").length, 1);
  s.v = 5; assert.deepEqual(act(s, "sub:10"), []);
  for (let i = 0; i < 50; i++) { const v = s.v; act(s, "random"); assert.ok(s.v !== v && s.v >= 0 && s.v <= MAX && Number.isInteger(s.v)); }
});

// ---------- missions ----------

/** Finish the round that is open, only with buttons the panel has. */
function finish(s, guess = rightPick(s)) {
  const out = [];
  const press = id => { const m = moves(s).find(q => q.id === id); assert.ok(m && !m.off, `${s.mode} ${s.round}: no button ${id}`); out.push(...act(s, id)); };
  press(`pick:${guess}`);
  const r = roundOf(s);
  if (s.mode === "cut") while (s.step === "act") press("cut");
  if (s.mode === "zoom") {
    press("look"); press("check"); // a miss first
    while (String(s.at) !== r.want.at(-2)) press(s.at > Number(r.want.at(-2)) ? "lens-" : "lens+");
    while (String(s.flag) !== r.want.at(-1)) press("flag+");
    press("check");
  }
  if (s.mode === "race") {
    press("lay:1:d"); press("send"); press("lift:1:d");
    r.goal.forEach((g, i) => { for (const k of ["d", "c"]) for (let j = 0; j < digits(g)[k]; j++) press(`lay:${i}:${k}`); });
    press("send");
  }
  if (s.mode === "ten") while (s.step === "act") press(moves(s)[0].id);
  if (s.mode === "zero") { const ids = moves(s).filter(m => m.quiet).map(m => m.id); for (const id of [...ids].reverse()) { if (s.step !== "act") break; press(id); if (s.cards !== r.from && s.step === "act") press("undo"); } }
  if (s.mode === "comma") { press("check"); press(r.to < r.at ? "comma-" : "comma+"); press("check"); }
  assert.equal(s.step, "done", `${s.mode} ${s.round}`);
  return out;
}

test("every job can be finished from the panel, after a miss, and reports its goal once", () => {
  for (const first of [0, 1]) {
    const s = initialState();
    const goals = [];
    for (const mode of JOBS) {
      for (let n = 1; n <= ROUNDS[mode]; n++) {
        assert.deepEqual([s.mode, s.round, s.step], [mode, n, "guess"]);
        const out = finish(s, first ? wrongPicks(s)[0] : rightPick(s));
        const done = out.filter(e => e.name === "round-done");
        assert.equal(done.length, 1);
        assert.equal(done[0].data.guessRight, 1 - first);
        assert.equal(names(out).includes("job-done"), n === ROUNDS[mode]);
        goals.push(...out.filter(e => e.name === "job-done").map(e => e.data.job));
        if (first) assert.equal(guessText(s), roundOf(s).picks.find(o => o.value === s.guess).text);
        act(s, "next");
      }
    }
    assert.equal(s.mode, "free");
    assert.deepEqual(goals, [1, 2, 3, 4, 5, 6]);
    assert.equal(s.lamps, "111111");
    open(s, "cut", 3); assert.ok(!names(finish(s)).includes("job-done")); // a second time is no new achievement
  }
});

test("a guess is final, and nothing works before it", () => {
  every((mode, n) => {
    const s = at(mode, n);
    for (const id of ["cuts:9", "cut", "look:4", "flag:5", "check", "send", "put", "trade:c", "ins:1", "del:2", "comma:2", "deeper", "next"]) assert.deepEqual(act(s, id), [], id);
    act(s, `pick:${wrongPicks(s)[0]}`);
    assert.deepEqual(act(s, `pick:${rightPick(s)}`), []);
  });
});

// ---------- anything a learner or a host can do ----------

const rand = seed => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

function look(s) {
  const t = talk(s); const b = board(s);
  for (const x of [t.say, t.sub, b.title, b.big, b.note, guessText(s), ...moves(s).map(m => m.text)]) { assert.equal(typeof x, "string"); assert.doesNotMatch(x, /undefined|NaN|null|Infinity/, x); }
  assert.ok(t.say && b.big);
  assert.ok(moves(s).length, `${s.mode} ${s.step}: nothing to do`);
  assert.equal(new Set(moves(s).map(m => m.id)).size, moves(s).length);
  assert.ok(MODES.includes(s.mode) && s.round >= 1 && s.round <= ROUNDS[s.mode]);
  for (const k of ["cuts", "at", "flag", "deep", "u", "d", "c", "left", "comma", "v", ...s.laid.keys()]) { const v = typeof k === "number" ? s.laid[k] : s[k]; assert.ok(Number.isInteger(v) && v >= 0, `${k} ${v}`); }
  assert.ok(s.cuts <= 9 && s.at <= 9 && s.flag <= 10 && s.d <= 10 && s.c <= 10 && s.comma >= 1 && s.comma <= 4 && s.v <= MAX && /^\d{1,3}$/.test(s.cards));
  if (s.mode === "race") for (const i of [0, 1]) assert.ok(laneValue(s, i) <= LANE);
  if (s.mode === "ten") assert.equal(trayValue(s) + s.left * (roundOf(s).unit === "c" ? 10 : 100), valueOf(roundOf(s).start) + roundOf(s).add * (roundOf(s).unit === "c" ? 10 : 100));
  // the picture and the words of a finished round are the same thing
  if (s.step === "done" && s.mode !== "free") {
    const r = roundOf(s);
    if (s.mode === "cut") assert.equal(s.cuts, 9);
    if (s.mode === "zoom") assert.equal(flagText(s), `0,${r.want}`);
    if (s.mode === "race") assert.deepEqual([laneValue(s, 0), laneValue(s, 1)], r.goal);
    if (s.mode === "ten") assert.ok(!s.left && s.c < 10 && s.d < 10);
    if (s.mode === "zero") assert.equal(s.cards, r.to);
    if (s.mode === "comma") assert.equal(s.comma, r.to);
  }
}

test("thousands of random but possible sessions never break", () => {
  const r = rand(7);
  for (let run = 0; run < 250; run++) {
    const s = at(MODES[Math.floor(r() * MODES.length)]);
    for (let i = 0; i < 60; i++) {
      const list = moves(s).filter(m => !m.off);
      const extra = [`cuts:${Math.floor(r() * 11)}`, `look:${Math.floor(r() * 10)}`, `flag:${Math.floor(r() * 11)}`, `comma:${Math.floor(r() * 6)}`, `mode:${MODES[Math.floor(r() * 7)]}`, "nonsense", "pick:nothing", "lay:7:d"];
      const id = r() < 0.12 ? extra[Math.floor(r() * extra.length)] : list[Math.floor(r() * list.length)].id;
      for (const e of act(s, id)) for (const v of Object.values(e.data)) assert.ok(typeof v === "string" || Number.isFinite(v), `${e.name} ${JSON.stringify(e.data)}`);
      look(s);
      // what was saved comes back the same
      const back = sanitize(JSON.parse(JSON.stringify(s)), initialState());
      assert.deepEqual(back, s, `${id} ${JSON.stringify(s)}`);
    }
  }
});

test("forged state cannot crash the sim, finish a job or invent numbers", () => {
  const r = rand(99);
  const junk = [undefined, null, NaN, Infinity, -1, 3.7, 1e12, "", "x", "7", true, [], [1, 2], [9, 9, 9, 9], ["a", {}, null, -4], {}, "done", "act", "guess", "flag", "lane1", "size", "whole", "lo", "hi", "60", "050", "000000", "1111111", "111111"];
  for (let run = 0; run < 6000; run++) {
    const v = {};
    for (const key of Object.keys(initialState())) if (r() < 0.6) v[key] = junk[Math.floor(r() * junk.length)];
    if (r() < 0.8) v.mode = MODES[Math.floor(r() * MODES.length)];
    if (r() < 0.8) v.round = 1 + Math.floor(r() * 3);
    if (r() < 0.8) v.step = ["guess", "act", "done"][Math.floor(r() * 3)];
    if (r() < 0.7 && JOBS.includes(v.mode)) { const p = roundOf(at(v.mode, v.round ?? 1)).picks; v.guess = p[Math.floor(r() * p.length)].value; }
    const s = sanitize(v, initialState());
    assert.deepEqual(Object.keys(s).sort(), Object.keys(initialState()).sort());
    assert.ok(SHELLS.includes(s.shell) && TIMES.includes(s.time) && ROUND_TO.includes(s.place) && /^[01]{6}$/.test(s.lamps));
    if (v.lamps !== "111111") assert.equal(s.lamps, "000000");
    look(s);
    if (s.mode !== "free" && s.step !== "guess") assert.ok(s.guess); // no work and no answer without a guess
  }
  for (const v of [null, undefined, 5, "x", [], {}]) assert.deepEqual(sanitize(v, initialState()), initialState());
});
