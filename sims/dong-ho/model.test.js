import test from "node:test";
import assert from "node:assert/strict";
import {
  minuteAngle, hourAngle, words, to12, to24, elapsed, duration, matches, dragMinute, dragHour, total, split, newTarget,
  DAY, at, now, setTime, period, periodAt, PERIODS, spoken, digital, sweep, parts, explainSpan, between, shortest, holdAfter, settle, faceNumber,
  LEVELS, ACTS, life, stops, actAt, compareTime, sayDay, READS, readQuestion, sayReading, spanQuestion, saySpan,
  MISSIONS, GAMES, tasks, finished, bitOf, task, begin, advance, solvedByClock, countFrom, initialState, sanitize,
} from "./model.js";

const levels = Object.keys(LEVELS).map(Number);

test("hand angles: 3:00, 6:00, 9:30, 12:00", () => {
  assert.equal(hourAngle(3, 0), 90);
  assert.equal(minuteAngle(0), 0);
  assert.equal(hourAngle(6, 0), 180);
  assert.equal(minuteAngle(30), 180);
  assert.equal(hourAngle(21, 30), 285); // 9:30 pm, same face as 9:30 am
  assert.equal(hourAngle(0, 0), 0);
  assert.equal(hourAngle(12, 0), 0);
  assert.equal(minuteAngle(15), 90);
});

test("the hour hand sits between hours: half way at the half hour, a quarter past at :15", () => {
  assert.equal(hourAngle(7, 30), (7 * 30 + 8 * 30) / 2);
  assert.equal(hourAngle(7, 15), 7 * 30 + 30 / 4);
  for (let m = 0; m < 60; m++) {
    assert.ok(hourAngle(4, m) >= 120 && hourAngle(4, m) < 150);
  }
});

test("reading in words, with giờ kém past the half hour", () => {
  assert.deepEqual(words(7, 15), { main: "7 giờ 15 phút", alt: null });
  assert.deepEqual(words(7, 0), { main: "7 giờ", alt: null });
  assert.deepEqual(words(7, 30), { main: "7 giờ 30 phút", alt: "7 giờ rưỡi" });
  assert.deepEqual(words(6, 45), { main: "6 giờ 45 phút", alt: "7 giờ kém 15 phút" });
  assert.deepEqual(words(19, 50), { main: "7 giờ 50 phút", alt: "8 giờ kém 10 phút" });
  assert.equal(words(12, 55).alt, "1 giờ kém 5 phút");
  assert.equal(words(11, 40).alt, "12 giờ kém 20 phút");
  assert.equal(words(0, 5).main, "12 giờ 5 phút");
});

test("12/24-hour conversion round-trips every hour", () => {
  assert.deepEqual(to12(19), { hour: 7, period: "tối" });
  assert.deepEqual(to12(13), { hour: 1, period: "chiều" });
  assert.deepEqual(to12(0), { hour: 12, period: "đêm" });
  assert.deepEqual(to12(12), { hour: 12, period: "trưa" });
  assert.deepEqual(to12(8), { hour: 8, period: "sáng" });
  assert.equal(to24(7, "tối"), 19);
  assert.equal(to24(3, "chiều"), 15);
  assert.equal(to24(10, "đêm"), 22);
  for (let h = 0; h < 24; h++) {
    const { hour, period } = to12(h);
    assert.equal(to24(hour, period), h);
  }
});

test("elapsed time, also across noon and midnight", () => {
  assert.equal(elapsed(7, 30, 9, 15), 105);
  assert.equal(duration(105), "1 giờ 45 phút");
  assert.equal(elapsed(11, 0, 14, 30), 210); // across noon
  assert.equal(elapsed(22, 15, 1, 0), 165); // across midnight
  assert.equal(duration(165), "2 giờ 45 phút");
  assert.equal(elapsed(8, 0, 8, 0), 0);
  assert.equal(duration(40), "40 phút");
  assert.equal(duration(120), "2 giờ");
});

test("target checking compares on the 12-hour face, minute exact", () => {
  assert.ok(matches(8, 45, 8, 45));
  assert.ok(matches(20, 45, 8, 45));
  assert.ok(matches(0, 0, 12, 0));
  assert.ok(!matches(8, 44, 8, 45));
  assert.ok(!matches(9, 45, 8, 45));
  const seq = [0.5, 0.5, 0.1, 0.2];
  const t = newTarget(() => seq.shift(), { hour: 7, minute: 30 });
  assert.deepEqual(t, { hour: 2, minute: 10 }); // the first draw (7:30) is skipped
});

test("moving the minute hand past 12 carries the hour; the hour hand carries the minutes", () => {
  assert.deepEqual(split(dragMinute(total(7, 55), 6 * 5)), { hour: 8, minute: 5 });
  assert.deepEqual(split(dragMinute(total(8, 5), 6 * 50)), { hour: 7, minute: 50 });
  assert.deepEqual(split(dragMinute(total(23, 58), 0)), { hour: 0, minute: 0 }); // midnight
  assert.deepEqual(split(dragHour(total(7, 0), 7.5 * 30)), { hour: 7, minute: 30 });
  assert.deepEqual(split(dragHour(total(11, 50), 15)), { hour: 12, minute: 30 }); // across noon
  assert.deepEqual(split(dragHour(total(0, 10), 355)), { hour: 23, minute: 50 }); // back across midnight
  // after any drag the hands agree with each other
  for (const deg of [0, 47, 133, 359]) {
    const { hour, minute } = split(dragHour(total(5, 0), deg));
    assert.ok(Math.abs(hourAngle(hour, minute) - deg) <= 0.25);
  }
});

test("a full turn of the minute hand, in small steps, is exactly one hour either way, from any time", () => {
  for (const from of [at(6), at(11, 40), at(12, 30), at(23, 20)]) {
    let t = from;
    for (let i = 1; i <= 24; i++) t = dragMinute(t, minuteAngle(from % 60) + i * 15);
    assert.equal(t, (from + 60) % DAY);
    for (let i = 1; i <= 24; i++) t = dragMinute(t, minuteAngle(from % 60) - i * 15);
    assert.equal(t, from);
  }
  let t = at(18); // two turns of the hour hand are one day
  for (let i = 1; i <= 72; i++) t = dragHour(t, 180 + i * 10);
  assert.equal(t, at(18));
});

test("a hand let go rests on 5 minutes at levels 1 and 2, on the minute at level 3", () => {
  assert.equal(settle(at(7, 13), 1), at(7, 15));
  assert.equal(settle(at(7, 12), 2), at(7, 10));
  assert.equal(settle(at(7, 58), 1), at(8)); // the hour is carried
  assert.equal(settle(at(23, 58), 2), 0); // and so is the day
  assert.equal(settle(at(7, 13), 3), at(7, 13));
  for (let t = 0; t < DAY; t++) for (const level of levels) {
    const u = settle(t, level);
    assert.ok(Number.isInteger(u) && u >= 0 && u < DAY && Math.abs(shortest(t, u)) <= 2);
  }
});

test("parts of the day change exactly at 1, 11, 13, 19 and 22 giờ, in words and on the ribbon", () => {
  const cases = [
    [at(0), "12 giờ đêm"], [at(0, 59), "12 giờ 59 phút đêm"], [at(1), "1 giờ sáng"],
    [at(10, 59), "10 giờ 59 phút sáng"], [at(11), "11 giờ trưa"], [at(12), "12 giờ trưa"], [at(12, 59), "12 giờ 59 phút trưa"],
    [at(13), "1 giờ chiều"], [at(18, 59), "6 giờ 59 phút chiều"], [at(19), "7 giờ tối"],
    [at(21, 59), "9 giờ 59 phút tối"], [at(22), "10 giờ đêm"], [at(23, 59), "11 giờ 59 phút đêm"],
  ];
  for (const [t, text] of cases) assert.equal(spoken(t), text);
  assert.equal(PERIODS[0].from, 0);
  assert.equal(PERIODS.at(-1).to, DAY);
  assert.deepEqual(PERIODS.map(p => p.from), [0, 60, 11 * 60, 13 * 60, 19 * 60, 22 * 60]);
  for (let t = 0; t < DAY; t++) assert.equal(PERIODS.find(p => t >= p.from && t < p.to).name, periodAt(t));
});

test("the same time said four ways", () => {
  assert.equal(spoken(at(19)), "7 giờ tối");
  assert.equal(spoken(at(19), "h24"), "19 giờ");
  assert.equal(spoken(at(19, 45), "alt"), "8 giờ kém 15 phút tối");
  assert.equal(spoken(at(19, 45), "h24"), "19 giờ 45 phút");
  assert.equal(spoken(at(19, 45), "digital"), "19:45");
  assert.equal(spoken(at(6, 30), "alt"), "6 giờ rưỡi sáng");
  assert.equal(spoken(at(6, 20), "alt"), "6 giờ 20 phút sáng"); // no other way to say it
  assert.equal(digital(at(0, 5)), "00:05");
  // "giờ kém" across a boundary: no part of the day, because the two hours do not share one
  for (const h of [0, 10, 12, 18, 21]) assert.ok(!/(sáng|trưa|chiều|tối|đêm)$/.test(spoken(at(h, 45), "alt")), String(h));
  assert.equal(spoken(at(10, 45), "alt"), "11 giờ kém 15 phút");
  assert.equal(spoken(at(23, 45), "alt"), "12 giờ kém 15 phút đêm");
  // every wording leads back to the same minute
  for (let t = 0; t < DAY; t++) {
    const w = words(split(t).hour, split(t).minute);
    const [, h, m = 0] = w.main.match(/^(\d+) giờ(?: (\d+) phút)?$/);
    assert.equal(at(Number(h) % 12, Number(m)), t % 720);
    const k = w.alt?.match(/^(\d+) giờ kém (\d+) phút$/);
    if (k) assert.equal((at(Number(k[1]) % 12) - Number(k[2]) + 720) % 720, t % 720);
  }
});

test("the swept arcs, the hands and the words always agree", () => {
  for (const start of [0, at(6, 18), at(11, 30), at(21, 8), at(23, 59)]) {
    for (let d = 0; d < DAY; d += 7) {
      const w = sweep(start, d);
      const end = split(start + d);
      const near = (a, b) => assert.ok(Math.abs(((((a - b) % 360) + 540) % 360) - 180) < 1e-9);
      near(w.minuteFrom + w.minuteSweep, minuteAngle(end.minute));
      near(w.hourFrom + w.hourSweep, hourAngle(end.hour, end.minute));
      assert.equal(w.rounds * 60 + w.minuteSweep / 6, d);
      const text = duration(d);
      assert.equal(Number(text.match(/(\d+) giờ/)?.[1] ?? 0), w.rounds);
      assert.equal(Number(text.match(/(\d+) phút/)?.[1] ?? 0), w.minuteSweep / 6);
      assert.equal(between(start, start + d), d);
    }
  }
});

test("splitting a duration at 12 giờ or at the full hour adds up", () => {
  assert.deepEqual(parts(at(11, 30), 90), { via: "12 giờ trưa", a: 30, b: 60 });
  assert.deepEqual(parts(at(21), 540), { via: "12 giờ đêm", a: 180, b: 360 });
  assert.deepEqual(parts(at(17, 50), 25), { via: "6 giờ", a: 10, b: 15 });
  assert.equal(parts(at(6, 30), 30), null); // ends on the hour: nothing to split
  assert.equal(parts(at(16, 30), 60), null);
  assert.equal(explainSpan(at(21), 540), "3 giờ thì tới 12 giờ đêm, thêm 6 giờ nữa: tất cả 9 giờ.");
  assert.equal(explainSpan(at(16, 30), 60), "Kim dài quay 1 vòng là 1 giờ.");
  for (let from = 0; from < DAY; from += 13) for (let d = 1; d < DAY; d += 11) {
    const p = parts(from, d);
    if (p) assert.ok(p.a > 0 && p.b > 0 && p.a + p.b === d);
  }
});

test("while measuring, the clock stays between the start and one day on", () => {
  const start = at(21);
  assert.equal(holdAfter(start, at(21, 10), at(20, 50)), start); // pulled back past the start
  assert.equal(holdAfter(start, at(23, 50), at(0, 10)), at(0, 10)); // across midnight
  assert.equal(holdAfter(start, at(20, 50), at(21, 20)), at(20, 59)); // cannot lap itself
  let t = start;
  for (let i = 1; i <= 27; i++) t = holdAfter(start, t, dragHour(t, 270 + i * 10)); // 9 hours by the short hand
  assert.equal(between(start, t), 540);
});

test("each level's day: in order, whole minutes, and only the readings of that level", () => {
  const minutesOf = level => stops(level).map(a => a.t % 60);
  assert.ok(minutesOf(1).every(m => [0, 15, 30].includes(m)));
  assert.ok(minutesOf(1).includes(15) && minutesOf(1).includes(30));
  assert.ok(minutesOf(2).every(m => m % 5 === 0) && stops(2).some(a => a.form === "alt"));
  assert.ok(minutesOf(3).every(m => m % 5 !== 0) && stops(3).some(a => a.form === "h24") && stops(3).some(a => a.form === "digital"));
  for (const level of levels) {
    const day = life(level);
    day.forEach((a, i) => {
      assert.ok(Number.isInteger(a.t) && a.t < DAY && ACTS[a.act], `${level} ${a.act}`);
      if (i) assert.ok(a.t > day[i - 1].t);
      if (a.form === "alt") assert.match(spoken(a.t, "alt"), /kém \d+ phút (sáng|trưa|chiều|tối|đêm)$/);
    });
    assert.equal(day[0].act, "wake");
    assert.equal(stops(level).at(-1).act, "sleep");
    assert.ok(stops(level)[0].t > day[0].t); // the clock starts at waking up, before the first task
  }
});

test("what the child is doing follows the clock", () => {
  assert.equal(actAt(1, at(3)), "sleep");
  assert.equal(actAt(1, at(5, 59)), "sleep");
  assert.equal(actAt(1, at(6)), "wake");
  assert.equal(actAt(1, at(6, 30)), "breakfast");
  assert.equal(actAt(1, at(12, 30)), "nap");
  assert.equal(actAt(1, at(23)), "sleep");
  for (const level of levels) for (const a of life(level)) assert.equal(actAt(level, a.t), a.act);
});

test("the feedback names the real mistake", () => {
  const stop = (level, act) => stops(level).find(a => a.act === act);
  const school = stop(1, "school"); // 7 giờ 15 phút sáng
  assert.equal(compareTime(at(7, 15), school), "ok");
  assert.equal(sayDay(at(7, 15), school, "Bin"), "Đúng rồi! 7 giờ 15 phút sáng: Bin vào lớp.");
  assert.equal(compareTime(at(19, 15), school), "half");
  assert.match(sayDay(at(19, 15), school), /buổi tối.*lùi.*buổi sáng/);
  assert.equal(compareTime(at(7, 30), school), "minute");
  assert.match(sayDay(at(7, 30), school), /số 3, là 15 phút/);
  assert.equal(compareTime(at(3, 35), school), "swap");
  assert.equal(compareTime(at(6, 45), school), "early");
  assert.equal(compareTime(at(8), school), "late");
  const dinner = stop(1, "dinner"); // 7 giờ tối
  assert.match(sayDay(at(7), dinner), /buổi sáng.*thêm một vòng.*buổi tối/);
  assert.match(sayDay(at(19, 30), dinner), /số 12/);
  const early = stop(2, "school"); // 6:55, "7 giờ kém 5 phút"
  assert.equal(compareTime(at(7, 55), early), "kem");
  assert.match(sayDay(at(7, 55), early), /chưa tới 7 giờ/);
  assert.match(sayDay(at(6, 40), early), /số 11: còn 5 phút nữa là 7 giờ/);
  assert.match(sayDay(at(16, 20), stop(3, "play")), /qua số 5 thêm 1 vạch nhỏ, là 26 phút/);
  assert.equal(faceNumber(0), 12);
  assert.equal(faceNumber(15), 3);
  // whatever the time, exactly the target is right
  for (const level of levels) for (const a of stops(level)) for (let t = 0; t < DAY; t++) {
    assert.equal(compareTime(t, a) === "ok", t === a.t);
  }
});

test("reading questions: one right answer, two different wrong ones, minutes that suit the level", () => {
  const seen = { 1: new Set(), 2: new Set(), 3: new Set() };
  for (const level of levels) for (let round = 0; round < 300; round++) {
    for (let step = 0; step < READS; step++) {
      const q = readQuestion(level, round, step);
      const { hour, minute } = split(q.t);
      seen[level].add(minute);
      assert.equal(q.options.length, 3);
      assert.equal(q.options.filter(o => matches(o.hour, o.minute, hour, minute)).length, 1);
      assert.ok(matches(q.options[q.right].hour, q.options[q.right].minute, hour, minute));
      assert.equal(new Set(q.options.map(o => o.text)).size, 3);
      assert.equal(new Set(q.options.map(o => (o.hour % 12) * 60 + o.minute)).size, 3);
      q.options.forEach((o, i) => assert.equal(o.why === "", i === q.right));
      assert.ok(q.t >= at(6) && q.t < at(22));
      assert.ok(q.options[q.right].text === words(hour, minute)[q.form]);
    }
    assert.equal(new Set(Array.from({ length: READS }, (_, i) => readQuestion(level, round, i).t % 720)).size, READS); // no time twice
    assert.deepEqual(readQuestion(level, round, 3), readQuestion(level, round, 3)); // a saved question comes back
  }
  assert.deepEqual([...seen[1]].sort((a, b) => a - b), [0, 15, 30]);
  assert.ok([...seen[2]].every(m => m % 5 === 0) && seen[2].size >= 9);
  assert.ok([...seen[3]].every(m => m % 5 !== 0) && seen[3].size > 40);
});

test("a wrong answer says the time it would be: the text and the time of every option agree", () => {
  for (const level of levels) for (let round = 0; round < 100; round++) for (let step = 0; step < READS; step++) {
    for (const o of readQuestion(level, round, step).options) {
      const kem = o.text.match(/^(\d+) giờ kém (\d+) phút$/);
      const plain = o.text.match(/^(\d+) giờ(?: (\d+) phút)?$/);
      const said = kem ? at(Number(kem[1])) - Number(kem[2]) : at(Number(plain[1]), Number(plain[2] ?? 0));
      assert.equal((said + 720) % 720, at(o.hour % 12, o.minute));
    }
  }
  assert.equal(sayReading(at(7, 15)), "Kim ngắn đã qua số 7, kim dài chỉ số 3: 7 giờ 15 phút.");
  assert.equal(sayReading(at(19)), "Kim ngắn chỉ số 7, kim dài chỉ số 12: đúng 7 giờ.");
  assert.equal(sayReading(at(7, 45), "alt"), "Còn 15 phút nữa là 8 giờ, nên nói 8 giờ kém 15 phút.");
  assert.equal(sayReading(at(12, 3)), "Kim ngắn đã qua số 12, kim dài qua số 12 thêm 3 vạch: 12 giờ 3 phút.");
});

test("duration questions: right answer from the clock, one across noon and one across midnight per level", () => {
  const right = { 1: [30, 60, 90, 540], 2: [25, 45, 160, 560], 3: [23, 47, 153, 534] };
  for (const level of levels) {
    let noon = 0;
    let midnight = 0;
    for (let i = 0; i < tasks("span", level); i++) {
      const q = spanQuestion(level, i);
      assert.equal(q.d, right[level][i]);
      assert.equal(q.options[q.right], q.d);
      assert.equal(q.options.length, 3);
      assert.equal(new Set(q.options).size, 3);
      assert.ok(q.options.every(d => Number.isInteger(d) && d > 0 && d < DAY));
      if (q.from < 720 && q.from + q.d > 720) noon++;
      if (q.from + q.d > DAY) midnight++;
      assert.equal(saySpan(q.to, q), "ok");
      assert.match(saySpan(q.from, q), /^Quay kim từ/);
      if (level === 1) assert.ok(q.from % 30 === 0 && q.to % 30 === 0);
      if (level === 2) assert.ok(q.from % 5 === 0 && q.to % 5 === 0);
    }
    assert.ok(noon === 1 && midnight === 1);
  }
  const nap = spanQuestion(1, 2); // 11:30 → 13:00
  assert.equal(saySpan(at(12, 30), nap), "Đã qua 1 giờ. Chưa tới 1 giờ chiều, quay tiếp nhé!");
  assert.match(saySpan(at(13, 30), nap), /^Đã qua 2 giờ\. Quá 1 giờ chiều/);
  assert.match(saySpan(at(1), nap), /buổi sáng/); // the face is right, the part of the day is not
});

test("missions: met only by the exact time, and finished after the last task", () => {
  for (const level of levels) {
    const s = initialState();
    begin(s, "day", level);
    assert.equal(now(s), life(level)[0].t);
    for (const a of stops(level)) {
      assert.equal(solvedByClock(s), false);
      setTime(s, a.t + 720); // right face, wrong half of the day
      assert.equal(solvedByClock(s), false);
      setTime(s, a.t);
      assert.equal(solvedByClock(s), true);
      advance(s);
    }
    assert.ok(finished(s) && task(s) === null && !solvedByClock(s));
    advance(s);
    assert.equal(s.step, tasks("day", level)); // no running past the end

    begin(s, "read", level);
    for (let i = 0; i < READS; i++) {
      assert.equal(now(s), task(s).t);
      assert.equal(solvedByClock(s), false); // only an answer solves it
      assert.ok(!finished(s));
      advance(s);
    }
    assert.ok(finished(s));

    begin(s, "span", level);
    for (let i = 0; i < 4; i++) {
      const q = task(s);
      assert.equal(now(s), q.from);
      assert.equal(countFrom(s), q.from);
      assert.equal(solvedByClock(s), false);
      setTime(s, q.to);
      assert.equal(solvedByClock(s), true);
      s.ok = true;
      assert.equal(solvedByClock(s), false); // once
      advance(s);
    }
    assert.ok(finished(s) && countFrom(s) === null);
  }
  const bits = GAMES.flatMap(g => levels.map(l => bitOf(g, l)));
  assert.equal(new Set(bits).size, 9);
  assert.equal(bits.reduce((a, b) => a | b), 511);
  assert.equal(bitOf("free", 1), 0);
  const s = initialState();
  begin(s, "read");
  const first = task(s).t;
  begin(s, "read");
  assert.equal(s.round, 2); // another go brings other questions
  assert.ok(Number.isInteger(first));
});

test("free play measures time only when asked", () => {
  const s = initialState();
  begin(s, "free");
  assert.equal(countFrom(s), null);
  s.counting = true;
  s.start = at(22);
  assert.equal(countFrom(s), at(22));
  assert.equal(finished(s), false);
  assert.equal(now(s), at(6)); // the clock was left alone
});

test("a good state survives the host, a forged one is made harmless", () => {
  const s = initialState();
  assert.deepEqual(sanitize({ ...s }), s);
  begin(s, "span", 2);
  setTime(s, at(18));
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s);
  begin(s, "read", 3);
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s);

  const junk = [null, NaN, Infinity, -1e9, 1e9, 2.5, "7", "__proto__", "constructor", [], {}, true];
  for (const v of junk) {
    const f = sanitize(Object.fromEntries(Object.keys(initialState()).map(k => [k, v])));
    assert.deepEqual(Object.keys(f).sort(), Object.keys(initialState()).sort());
    assert.ok(Object.hasOwn(MISSIONS, f.mission) && levels.includes(f.level));
    for (const k of ["level", "round", "step", "hour", "minute", "start", "done", "guess"]) assert.ok(Number.isInteger(f[k]), k);
    assert.ok(f.hour >= 0 && f.hour < 24 && f.minute >= 0 && f.minute < 60 && f.start >= 0 && f.start < DAY);
    assert.ok(f.step <= tasks(f.mission, f.level));
  }
  // the clock of a reading question is the question, whatever the host says
  const r = sanitize({ ...s, mission: "read", level: 2, step: 1, hour: 3, minute: 33, ok: true, guess: 0 });
  assert.equal(now(r), readQuestion(2, r.round, 1).t);
  assert.equal(r.guess, readQuestion(2, r.round, 1).right);
  // "solved" without the clock at the end time is not solved
  assert.equal(sanitize({ ...initialState(), mission: "span", ok: true, hour: 6, minute: 40 }).ok, false);
  assert.equal(sanitize({ ...initialState(), mission: "day", step: 99, ok: true }).step, stops(1).length);
  assert.equal(period(split(now(sanitize({ hour: 99, minute: -4 }))).hour), "đêm");
});
