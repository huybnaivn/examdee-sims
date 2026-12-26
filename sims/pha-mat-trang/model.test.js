import test from "node:test";
import assert from "node:assert/strict";
import {
  PERIOD, PHASES, MISSIONS, LANTERNS, SPEED, FULL_MOONS, MOON_R, SHADOW_R, TILT, PHOTO_ROOM,
  angleOf, dayOf, turn, litFraction, seenLit, phaseIndex, phaseOf, litSide, lunarDate, lunarLabel, wrapDay, step, newQuestion, initialState,
  targetOf, matches, moonDir, angleAt, sharedArc, sunOn, moonRise, moonTop, moonSet, viewHour, skyAngle, altitude, moonUp, DUSK, DAWN,
  latitude, eclipseAt, shadowOnDisc, behindEarth, inEclipse, isFull, shiftMonth, setShadow, monthOf, asking, guessOf, choicesFor, collect, hasSeen, seenBits,
  photoOf, nextPhoto, startMission, missionMet, percent, clock, whenUp, whereUp, explain, afterGuess, advise, praise, scaleModel, sanitize,
} from "./model.js";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const at = (deg, more = {}) => ({ ...initialState(), quiz: false, day: dayOf(deg), ...more });

test("day to angle: θ = 360°·day / 29,5", () => {
  close(angleOf(0), 0);
  close(angleOf(PERIOD / 4), 90);
  close(angleOf(PERIOD / 2), 180);
  close(angleOf(7.375), 90);
  close(angleOf(PERIOD), 0); // one month later: new moon again
  close(angleOf(-PERIOD / 4), 270);
  close(dayOf(180), 14.75);
  close(dayOf(angleOf(20.3)), 20.3);
  assert.equal(wrapDay(NaN), 0);
});

test("lit fraction (1 − cos θ) / 2", () => {
  close(litFraction(0), 0);
  close(litFraction(90), 0.5);
  close(litFraction(180), 1);
  close(litFraction(270), 0.5);
  close(litFraction(60), 0.25);
  close(litFraction(120), 0.75);
  close(litFraction(300), 0.25);
});

test("new moon at 0°, full moon at 180°", () => {
  assert.equal(PHASES[phaseIndex(0)], "Không trăng (trăng non)");
  assert.equal(PHASES[phaseIndex(180)], "Trăng tròn");
  assert.equal(phaseIndex(angleOf(0)), 0);
  assert.equal(phaseIndex(angleOf(14.75)), 4);
});

test("eight names, 45° each, centred on multiples of 45°", () => {
  const expected = [0, 1, 2, 3, 4, 5, 6, 7];
  expected.forEach(i => {
    assert.equal(phaseIndex(45 * i), i);
    assert.equal(phaseIndex(45 * i - 22.4), i);
    assert.equal(phaseIndex(45 * i + 22.4), i);
  });
  assert.equal(phaseIndex(22.5), 1);
  assert.equal(phaseIndex(22.49), 0);
  assert.equal(phaseIndex(350), 0);
  assert.equal(phaseIndex(337.5), 0);
  assert.equal(phaseIndex(337.4), 7);
  assert.equal(PHASES[phaseIndex(90)], "Trăng bán nguyệt đầu tháng");
  assert.equal(PHASES[phaseIndex(270)], "Trăng bán nguyệt cuối tháng");
  assert.equal(PHASES[phaseIndex(30)], "Trăng lưỡi liềm đầu tháng");
  assert.equal(PHASES[phaseIndex(320)], "Trăng lưỡi liềm cuối tháng");
  assert.equal(PHASES[phaseIndex(140)], "Trăng khuyết đầu tháng");
  assert.equal(PHASES[phaseIndex(220)], "Trăng khuyết cuối tháng");
});

test("waxing Moon lit on its right, waning on its left (northern hemisphere)", () => {
  assert.equal(litSide(0), "none");
  assert.equal(litSide(180), "all");
  for (const a of [10, 45, 90, 135, 179]) assert.equal(litSide(a), "right");
  for (const a of [181, 225, 270, 315, 359]) assert.equal(litSide(a), "left");
  assert.equal(litSide(360), "none");
});

test("lunar date: mùng 1 at new moon, full moon on ngày 15", () => {
  assert.equal(lunarDate(0), 1);
  assert.equal(lunarDate(0.99), 1);
  assert.equal(lunarDate(14.75), 15);
  assert.equal(lunarDate(29.4), 30);
  assert.equal(lunarLabel(0), "mùng 1");
  assert.equal(lunarLabel(9.5), "mùng 10");
  assert.equal(lunarLabel(14.75), "ngày 15");
  assert.deepEqual([0, 90, 180, 270].map(a => lunarDate(dayOf(a))), [1, 8, 15, 23]);
});

test("playing advances the day and wraps after one month", () => {
  const s = { ...initialState(), day: 29, speed: 2 };
  step(s, 0.5);
  close(s.day, 0.5);
});

test("quiz: new question differs from the old one, forged target is clamped", () => {
  const s = initialState();
  for (const r of [0, 0.5, 0.99]) {
    const before = s.target;
    newQuestion(s, () => r);
    assert.notEqual(s.target, before);
    assert.ok(s.target >= 0 && s.target <= 7);
    assert.equal(s.solved, false);
    assert.equal(s.guess, "none");
    assert.ok(asking(s));
  }
  assert.equal(targetOf({ target: 99 }), 7);
  assert.equal(targetOf({ target: -3 }), 0);
  assert.ok(matches({ day: 22.125, target: 6 }));
  assert.ok(!matches({ day: 0, target: 6 }));
});

test("the choices offered hold the right answer and its mirror image, each once", () => {
  for (let i = 0; i < 8; i++) {
    const c = choicesFor(i);
    assert.equal(c.length, 4);
    assert.equal(new Set(c).size, 4);
    assert.ok(c.includes(i) && c.includes((8 - i) % 8), `question ${i}: ${c}`);
    assert.deepEqual(c, [...c].sort((a, b) => a - b)); // the order gives nothing away
  }
});

// ---------- both views are one situation ----------
test("the disc seen from the yard is what the picture from space implies, point by point", () => {
  for (let deg = 0; deg < 360; deg += 7.5) {
    // space picture: x right, y up, z towards us (north). The Sun is far to the left.
    const m = moonDir(deg);
    const d = [m.x, -m.y, 0]; // from the Earth to the Moon
    const sun = [-1, 0, 0]; // from the Moon to the Sun
    const right = [d[1], -d[0], 0]; // d × north: the right hand of somebody looking at the Moon, north up
    for (let x = -0.9; x <= 0.9; x += 0.15) for (let y = -0.9; y <= 0.9; y += 0.15) {
      if (x * x + y * y >= 0.98) continue;
      const z = Math.sqrt(1 - x * x - y * y);
      const n = [0, 1, 2].map(i => x * right[i] + y * (i === 2 ? 1 : 0) - z * d[i]); // outward normal of that spot
      close(sunOn(x, y, deg), n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2], 1e-12);
    }
  }
});

test("the terminator is half an ellipse with half axis |cos θ|", () => {
  for (const deg of [20, 60, 90, 130, 200, 290]) for (const y of [-0.8, -0.3, 0, 0.5, 0.9]) {
    const c = Math.cos((deg * Math.PI) / 180) * Math.sqrt(1 - y * y) * (deg < 180 ? 1 : -1);
    close(sunOn(c, y, deg), 0, 1e-12);
    const side = deg < 180 ? 1 : -1; // towards the Sun it is lit, on the other side dark
    assert.ok(sunOn(c + side * 0.02, y, deg) > 0 && sunOn(c - side * 0.02, y, deg) < 0);
  }
});

test("the lit area of the disc is k = (1 − cos θ) / 2, and it lies on the side litSide() says", () => {
  for (const deg of [0, 30, 45, 90, 120, 180, 225, 270, 330]) {
    let lit = 0, all = 0;
    for (let x = -0.9975; x < 1; x += 0.005) for (let y = -0.9975; y < 1; y += 0.005) if (x * x + y * y < 1) { all++; if (sunOn(x, y, deg) > 0) lit++; }
    close(lit / all, litFraction(deg), 0.003);
    const right = sunOn(0.999, 0, deg) > 0, left = sunOn(-0.999, 0, deg) > 0;
    const side = litSide(deg);
    if (side === "right") assert.ok(right && !left);
    if (side === "left") assert.ok(left && !right);
  }
});

test("half of the Moon is always lit; the part we share grows from 0° to 180° and back", () => {
  assert.deepEqual([0, 90, 180, 270].map(sharedArc), [0, 90, 180, 90]);
  for (let deg = 0; deg < 360; deg += 11) close(litFraction(sharedArc(deg)), litFraction(deg), 1e-12);
});

test("dragging: the angle read from a point is the angle of the Moon drawn there", () => {
  for (let deg = 0; deg < 360; deg += 13) { const d = moonDir(deg); close(angleAt(70 * d.x, 70 * d.y), deg, 1e-9); }
  assert.ok(moonDir(0).x < 0); // new moon stands between the Sun (left) and the Earth
  assert.ok(moonDir(180).x > 0);
  assert.ok(moonDir(90).y > 0); // anticlockwise on a canvas: from the left down to the bottom
  close(turn(350, 10), -20);
  close(turn(10, 350), 20);
  close(turn(180, 0), 180);
});

// ---------- when the Moon can be seen ----------
test("rising and setting: quarter high at sunset, full rises at sunset, last quarter at midnight, new moon up by day", () => {
  close(moonTop(90), 18); close(moonRise(90), 12); close(moonSet(90), 0);
  close(moonRise(180), 18); close(moonTop(180), 0); close(moonSet(180), 6);
  close(moonRise(270), 0); close(moonTop(270), 6); close(moonSet(270), 12);
  close(moonRise(0), 6); close(moonSet(0), 18);
  assert.equal(whenUp(180), "Trăng mọc khoảng 18 giờ, lặn khoảng 6 giờ.");
  assert.match(whenUp(0), /ban đêm không thấy/);
  assert.equal(clock(23.7), "0 giờ");
});

test("the yard is always shown in the dark, at an hour when the Moon is really up", () => {
  let last = viewHour(359.9);
  for (let deg = 0; deg < 360; deg += 0.5) {
    const h = viewHour(deg);
    assert.ok(h >= DUSK && h <= DAWN);
    assert.ok(Math.abs(h - last) < 0.2, `jump at ${deg}`); // no jumps while dragging, not even at new moon
    last = h;
    // the same thing from the rising and setting times
    const since = (((h - moonRise(deg)) % 24) + 24) % 24;
    assert.equal(moonUp(deg), since > 1e-9 && since < 12 - 1e-9, `deg ${deg}`);
    if (deg >= 22.5 && deg <= 337.5) assert.ok(altitude(deg) > 10, `phase with a name but no Moon at ${deg}`);
  }
  assert.ok(!moonUp(0) && !moonUp(10) && !moonUp(350));
  assert.equal(viewHour(180), 24);
});

test("evening crescent in the west, morning crescent in the east, both lit on the side of the hidden Sun", () => {
  assert.ok(skyAngle(40) > 40); // west = right, facing south; the Sun has just set there
  assert.equal(litSide(40), "right");
  assert.ok(skyAngle(320) < -40);
  assert.equal(litSide(320), "left");
  close(skyAngle(180), 0);
  assert.match(whereUp(40), /Chập tối, trăng ở phía tây/);
  assert.match(whereUp(320), /Gần sáng, trăng ở phía đông/);
  assert.match(whereUp(180), /Nửa đêm, trăng ở trên cao/);
  assert.match(whereUp(0), /không thấy trăng/);
});

// ---------- two mistakes, tested ----------
test("the Earth's shadow: only near full moon, and only in 2 of the 12 months", () => {
  const months = Array.from({ length: FULL_MOONS }, (_, i) => i + 1);
  assert.deepEqual(months.filter(m => eclipseAt(m) > 0), [4, 10]);
  for (const m of months) {
    assert.ok(Math.abs(latitude(m)) <= TILT + 1e-9);
    assert.equal(eclipseAt(m) > 0, Math.abs(latitude(m)) < SHADOW_R + MOON_R);
    // the side view draws the bodies twice as big: that must not turn a miss into a hit
    if (!eclipseAt(m)) assert.ok(Math.abs(latitude(m)) > 2 * (SHADOW_R + MOON_R));
    for (let deg = 0; deg < 360; deg += 3) {
      const bite = shadowOnDisc(at(deg, { shadow: true, month: m }));
      if (bite) assert.ok(eclipseAt(m) > 0 && behindEarth(deg) && litFraction(deg) > 0.97, `month ${m} at ${deg}`);
    }
  }
  assert.ok(shadowOnDisc(at(180, { shadow: true, month: 4 })).total);
  assert.equal(shadowOnDisc(at(180, { shadow: true, month: 1 })), null);
  assert.equal(shadowOnDisc(at(90, { shadow: true, month: 4 })), null); // half Moon, no shadow anywhere near
  assert.equal(shadowOnDisc(at(180, { shadow: false, month: 4 })), null); // never outside the experiment
});

test("the Moon enters the shadow with its eastern (left) edge and leaves it with that edge first", () => {
  assert.ok(shadowOnDisc(at(166, { shadow: true, month: 4 })).x < 0);
  assert.ok(shadowOnDisc(at(194, { shadow: true, month: 4 })).x > 0);
});

test("month counter goes round; switching the shadow off puts it back", () => {
  const s = at(180, { shadow: true, month: 12 });
  assert.equal(shiftMonth(s, 1), 1);
  assert.equal(shiftMonth(s, -1), 12);
  assert.equal(monthOf({ month: 99 }), 12);
  assert.equal(monthOf({ month: NaN }), 1);
  setShadow(s, false);
  assert.equal(s.month, 1);
});

test("without the Sun nothing is lit: the Moon has no light of its own", () => {
  for (const deg of [0, 45, 180, 300]) assert.equal(seenLit(at(deg, { sun: false })), 0);
  close(seenLit(at(180)), 1);
  assert.match(explain(at(180, { sun: false })), /không tự phát sáng/);
  assert.equal(missionMet(at(180, { sun: false }), "lantern"), false);
});

// ---------- missions ----------
test("mission 1: the 15th or 16th, with at least 98 % lit", () => {
  for (const d of [14, 14.75, 15.5, 15.99]) { assert.ok(isFull({ day: d })); assert.ok(missionMet(at(angleOf(d)), "lantern")); assert.ok(litFraction(angleOf(d)) > 0.98); }
  for (const deg of [0, 90, 165, 200, 270]) assert.ok(!missionMet(at(deg), "lantern"));
  assert.ok(!missionMet(at(180, { shadow: true, month: 4 }), "lantern")); // eclipsed
});

test("mission 2: the whole night without a Moon", () => {
  for (const deg of [0, 12, 348]) assert.ok(missionMet(at(deg), "boat"));
  for (const deg of [25, 90, 180, 300, 335]) assert.ok(!missionMet(at(deg), "boat"));
});

test("mission 3: same side and nearly the same shape as the photo", () => {
  let s = at(270, { photo: 6 });
  assert.ok(missionMet(s, "photo"));
  assert.ok(missionMet(at(270 - PHOTO_ROOM + 0.5, { photo: 6 }), "photo"));
  assert.ok(!missionMet(at(90, { photo: 6 }), "photo")); // the mirror image
  assert.ok(!missionMet(at(270 - PHOTO_ROOM - 1, { photo: 6 }), "photo"));
  const seen = new Set();
  for (let i = 0; i < 6; i++) seen.add(nextPhoto(s));
  assert.deepEqual([...seen].sort(), [1, 2, 3, 5, 6, 7]);
  assert.equal(photoOf({ photo: 0 }), 6); // a photo of nothing is no question
  assert.match(advise(at(90, { mission: "photo", photo: 6 })), /bên phải, còn trong ảnh sáng bên trái/);
  assert.match(advise(at(290, { mission: "photo", photo: 6 })), /sáng nhiều hơn/);
  assert.match(advise(at(240, { mission: "photo", photo: 6 })), /sáng ít hơn/);
});

test("mission 4: full moon in a month when the shadow is met", () => {
  assert.ok(missionMet(at(180, { shadow: true, month: 4 }), "shadow"));
  assert.ok(missionMet(at(180, { shadow: true, month: 10 }), "shadow"));
  assert.ok(!missionMet(at(180, { shadow: true, month: 1 }), "shadow"));
  assert.ok(!missionMet(at(90, { shadow: true, month: 4 }), "shadow"));
  assert.ok(!missionMet(at(180, { shadow: false, month: 4 }), "shadow"));
  assert.match(explain(at(90, { shadow: true })), /ngoài bóng Trái Đất mà ta vẫn chỉ thấy sáng 50 %/);
});

test("no mission starts already solved, and starting one closes the question", () => {
  for (const id of Object.keys(MISSIONS)) if (id !== "none") for (const photo of [1, 2, 3, 5, 6, 7]) {
    const s = { ...initialState(), photo, sun: false, shadow: true, month: 4 };
    startMission(s, id);
    assert.equal(s.mission, id);
    assert.equal(missionMet(s, id), false, id);
    assert.equal(asking(s), false);
    assert.equal(s.sun, true);
  }
  assert.equal(missionMet(initialState(), "none"), false);
});

test("the calendar collects every phase on the way, in both directions", () => {
  const s = at(0, { seen: 0 });
  collect(s, 0, 180);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(i => hasSeen(s, i)), [true, true, true, true, true, false, false, false]);
  collect(s, 180, 180);
  assert.equal(seenBits(s), 255);
  const b = at(0, { seen: 0 });
  collect(b, 0, -90);
  assert.deepEqual([0, 7, 6, 5].map(i => hasSeen(b, i)), [true, true, true, false]);
});

test("true sizes: a basketball Earth has a tennis ball Moon about 7 m away", () => {
  const q = scaleModel(24);
  close(q.moon, 6.54, 0.01);
  close(q.distance, 7.24, 0.01);
});

test("percentages and words fit the picture", () => {
  assert.equal(percent(0.5), "50 %");
  assert.match(explain(at(45)), /lưỡi liềm.*bên phải/);
  assert.match(explain(at(315)), /lưỡi liềm.*bên trái/);
  assert.match(explain(at(180)), /cả nửa sáng/);
  assert.match(explain(at(0)), /nửa tối/);
  assert.match(afterGuess(at(180, { target: 4, guess: "0" })), /Trái Đất không che/);
});

// ---------- untrusted state ----------
test("forged state is cut down to usable values", () => {
  const s = sanitize({ day: 1e9, speed: -5, quiz: "x", target: 4.4, guess: "9", mission: "__proto__", photo: 0, shadow: true, month: 1e6, sun: null, seen: -3, lantern: "constructor", evil: 1, _won: { lantern: true } });
  assert.ok(s.day >= 0 && s.day < PERIOD);
  assert.equal(s.speed, SPEED.min);
  assert.equal(s.quiz, true);
  assert.equal(s.target, 4);
  assert.equal(s.guess, "none");
  assert.equal(s.mission, "none");
  assert.equal(s.photo, 6);
  assert.equal(s.month, FULL_MOONS);
  assert.equal(s.sun, true);
  assert.equal(s.seen, 0);
  assert.equal(s.lantern, "star");
  assert.ok(!("evil" in s) && !("_won" in s));
  assert.equal(sanitize({ month: 4 }).month, 1); // no hidden eclipse without the shadow
  assert.equal(sanitize({ mission: "boat", quiz: true, guess: "3" }).quiz, false);
  assert.deepEqual(sanitize({}), initialState());
  assert.deepEqual(Object.keys(sanitize({})).sort(), Object.keys(initialState()).sort());
});

test("seeded fuzz: any mix of actions keeps the state clean, the words whole and the two views equal", () => {
  let seed = 20261;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const pick = list => list[Math.floor(rnd() * list.length)];
  const junk = [NaN, Infinity, -1, 3.7, 1e12, "4", "", null, undefined, true, {}, [], "lantern", "shadow", "paper", 4];
  for (let n = 0; n < 4000; n++) {
    const forged = {};
    for (const key of Object.keys(initialState())) if (rnd() < 0.4) forged[key] = pick(junk);
    let s = rnd() < 0.5 ? { ...initialState(), ...sanitize(forged) } : { ...initialState(), day: rnd() * PERIOD };
    for (let k = 0; k < 5; k++) {
      const a = Math.floor(rnd() * 9);
      if (a === 0) s.day = dayOf(rnd() * 720 - 360);
      if (a === 1) startMission(s, pick(Object.keys(MISSIONS)));
      if (a === 2) newQuestion(s, rnd);
      if (a === 3) setShadow(s, rnd() < 0.7);
      if (a === 4) shiftMonth(s, pick([-1, 1]));
      if (a === 5) s.sun = rnd() < 0.5;
      if (a === 6) nextPhoto(s);
      if (a === 7) step(s, rnd());
      if (a === 8) collect(s, angleOf(s.day), rnd() * 360 - 180);
    }
    const deg = angleOf(s.day);
    assert.ok(deg >= 0 && deg < 360);
    assert.equal(litFraction(deg) > 0.5, sunOn(0, 0, deg) > 0); // the middle of the disc is lit exactly when more than half is
    assert.ok(seenLit(s) >= 0 && seenLit(s) <= 1);
    assert.ok(phaseOf(s) >= 0 && phaseOf(s) <= 7);
    assert.ok(monthOf(s) >= 1 && monthOf(s) <= FULL_MOONS);
    if (inEclipse(s)) assert.ok(s.shadow && isFull(s) && shadowOnDisc(s));
    for (const text of [explain(s), afterGuess(s), advise(s), praise(s), whenUp(deg), whereUp(deg)]) {
      assert.ok(typeof text === "string" && text.length > 8 && text.length < 170, text);
      assert.ok(!/NaN|undefined|null|Infinity/.test(text), text);
    }
    for (const id of Object.keys(MISSIONS)) assert.equal(typeof missionMet(s, id), "boolean");
    assert.ok(guessOf(s) >= -1 && guessOf(s) <= 7);
    assert.ok(Object.hasOwn(LANTERNS, s.lantern));
    assert.deepEqual(sanitize(s), sanitize(sanitize(s))); // cleaning twice changes nothing
  }
});
