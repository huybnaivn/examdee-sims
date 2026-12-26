import test from "node:test";
import assert from "node:assert/strict";
import {
  CELLS, KINDS, ORGANELLES, IDS, LAYOUT, SLIDES, WORLD, NO_WALL, CLUES, GAUGES, GAUGES_OF, LEVELS, LEVEL_WORD, CASES, CHAINS, NOTHING, REJECT, BUILD_ASK, FLAT_ASK,
  ROW_ASK, MITO_ASK, RIBO_ASK, SIZE, ANIMAL, PLANT, FIELD, SPOT_AT, TURN, JOBS, SUBS,
  initialState, sanitize, has, present, partsAt, nameOf, midName, mapParts, insideBody, hitTest, rim, compare, slideOf, isSolved, lampSees, cluesOf, found, fits, whoHas, candidates, useless, proof,
  conclude, spots, sonar, steer, note, openSlide, levelOf, switches, healthy, flow, health, signs, hurt, explain, guessedRight, caseOf, isCured, cellNow, offNow, refute, replace, openCase, switchOff,
  needed, placed, isBuilt, place, takeApart, turned, turnedHalf, bodyDepth, depthOf, fieldOf, rowNeed, rowFull, lay, taskField, lookAt, pitchCm, timesSmaller, spot, jobDone, pending,
} from "./model.js";

const only = id => KINDS.filter(cell => has(cell, id));
const MAPS = Object.keys(LAYOUT);
const KIND_OF_MAP = { prokaryote: "prokaryote", animal: "animal", plant: "plant", onion: "plant" };
const mapHas = map => present(KIND_OF_MAP[map]).filter(id => !(map === "onion" && id === "luc-lap"));
/** Small seeded generator (mulberry32) for the fuzz tests. */
const seeded = a => () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- which cell has what ----------
test("among eukaryotes, only the plant cell has a cell wall, chloroplasts and a large vacuole", () => {
  for (const id of ["thanh-te-bao", "luc-lap", "khong-bao"]) {
    assert.equal(has("plant", id), true, id);
    assert.equal(has("animal", id), false, id);
  }
  assert.deepEqual(only("luc-lap"), ["plant"]);
  assert.deepEqual(only("khong-bao"), ["plant"]);
});

test("a prokaryote has a cell wall and ribosomes but no nucleus and no membrane-bound organelle", () => {
  assert.equal(has("prokaryote", "thanh-te-bao"), true);
  assert.equal(has("prokaryote", "ribosome"), true);
  assert.equal(has("prokaryote", "nhan"), false);
  assert.equal(has("prokaryote", "vung-nhan"), true);
  assert.deepEqual(present("prokaryote").filter(id => ORGANELLES[id].membrane), []);
  assert.deepEqual(only("vung-nhan"), ["prokaryote"]);
  assert.match(ORGANELLES["thanh-te-bao"].notes.prokaryote, /peptidoglycan/);
  assert.match(ORGANELLES["thanh-te-bao"].notes.plant, /cellulose/);
});

test("every cell has a plasma membrane, cytoplasm and ribosomes; eukaryotes share the membrane-bound organelles", () => {
  for (const id of ["mang-sinh-chat", "te-bao-chat", "ribosome"]) assert.equal(only(id).length, 3, id);
  for (const id of ["nhan", "luoi-noi-chat", "bo-may-golgi", "ti-the"]) assert.deepEqual(only(id), ["animal", "plant"], id);
  assert.deepEqual(only("lysosome"), ["animal"]);
  assert.deepEqual(only("trung-the"), ["animal"]);
  // ribosomes and centrosomes have no membrane; the others listed here do
  assert.equal(ORGANELLES.ribosome.membrane, false);
  assert.equal(ORGANELLES["trung-the"].membrane, false);
  for (const id of ["nhan", "luoi-noi-chat", "bo-may-golgi", "ti-the", "luc-lap", "khong-bao", "lysosome"]) assert.equal(ORGANELLES[id].membrane, true, id);
});

test("grade 6 keeps the big parts and still tells the three cells apart", () => {
  assert.deepEqual(partsAt("full"), IDS);
  assert.deepEqual(partsAt("basic").sort(), ["khong-bao", "luc-lap", "mang-sinh-chat", "nhan", "te-bao-chat", "thanh-te-bao", "ti-the", "vung-nhan"].sort());
  assert.equal(nameOf("mang-sinh-chat", "basic"), "Màng tế bào");
  assert.equal(nameOf("mang-sinh-chat", "full"), "Màng sinh chất");
  assert.deepEqual(compare("animal", "plant", "basic").rows.filter(r => r.a !== r.b).map(r => r.id).sort(), ["khong-bao", "luc-lap", "thanh-te-bao"]);
});

test("comparison counts the structures only one of the two cells has", () => {
  const ap = compare("animal", "plant");
  assert.deepEqual(ap.rows.filter(r => r.a !== r.b).map(r => r.id).sort(), ["khong-bao", "luc-lap", "lysosome", "thanh-te-bao", "trung-the"]);
  assert.equal(ap.differences, 5);
  assert.equal(ap.shared, 7);
  assert.equal(compare("prokaryote", "animal").differences, 10);
  assert.equal(compare("prokaryote", "animal").shared, 3);
  assert.equal(compare("prokaryote", "plant").differences, 9);
  assert.equal(compare("prokaryote", "plant").shared, 4);
  // symmetric, and a cell does not differ from itself
  assert.equal(compare("plant", "animal").differences, 5);
  assert.equal(compare("plant", "plant").differences, 0);
  assert.equal(compare("plant", "plant").shared, present("plant").length);
});

// ---------- the maps ----------
test("each map draws exactly the structures its cell type has (the onion cell: all but chloroplasts)", () => {
  for (const map of MAPS) {
    const drawn = [...LAYOUT[map].layers.map(l => l[0]), "te-bao-chat", ...LAYOUT[map].parts.map(p => p[0])];
    assert.deepEqual([...drawn].sort(), mapHas(map).sort(), map);
    assert.equal(new Set(drawn).size, drawn.length, map);
  }
});

test("every organelle lies inside the cytoplasm, its centre can be tapped and it covers no other organelle", () => {
  for (const map of MAPS) {
    const { body, layers, parts, free } = LAYOUT[map];
    const inner = layers.at(-1)[1];
    for (const [id, ellipses] of parts) {
      for (const p of ellipses) {
        assert.equal(hitTest(map, p.x, p.y), id, `${map} ${id} at ${p.x}, ${p.y}`);
        assert.equal(hitTest(map, p.x, p.y, 5), id, `${map} ${id} with a finger`);
        if (id === "roi") continue;
        for (let i = 0; i < 24; i++) {
          const u = (i / 24) * Math.PI * 2, a = p.rx * 0.94 * Math.cos(u), b = p.ry * 0.94 * Math.sin(u);
          const x = p.x + a * Math.cos(p.rot) - b * Math.sin(p.rot), y = p.y + a * Math.sin(p.rot) + b * Math.cos(p.rot);
          assert.equal(insideBody(body, inner, x, y), true, `${map} ${id} sticks out at ${x.toFixed(1)}, ${y.toFixed(1)}`);
          assert.equal(hitTest(map, x, y), id, `${map} ${id} is covered at ${x.toFixed(1)}, ${y.toFixed(1)}`);
        }
      }
    }
    for (const pad of [0, 2.4, 5]) assert.equal(hitTest(map, ...free, pad), "te-bao-chat", `${map} ${pad}`);
  }
});

test("hit-testing maps taps to the layers of the cell boundary", () => {
  // plant: top edge at y = 2; wall 4 thick, then the membrane down to 7
  assert.equal(hitTest("plant", 70, 4), "thanh-te-bao");
  assert.equal(hitTest("plant", 70, 7.5), "mang-sinh-chat");
  assert.equal(hitTest("plant", 76, 28), "te-bao-chat");
  assert.equal(hitTest("plant", 5, 42), "thanh-te-bao");
  // animal: no wall, the membrane is the outermost layer
  assert.equal(hitTest("animal", 70, 4.5), "mang-sinh-chat");
  assert.equal(hitTest("animal", 5.5, 42), "mang-sinh-chat");
  assert.equal(hitTest("animal", 70, 8), "te-bao-chat");
  // prokaryote: wall, membrane, then cytoplasm; the flagellum is outside the body
  assert.equal(hitTest("prokaryote", 62, 16), "thanh-te-bao");
  assert.equal(hitTest("prokaryote", 62, 19.5), "mang-sinh-chat");
  assert.equal(hitTest("prokaryote", 55, 23), "te-bao-chat");
  assert.equal(hitTest("prokaryote", 56, 41), "vung-nhan");
  assert.equal(hitTest("prokaryote", 128, 43), "roi");
});

test("hit-testing: specific organelles, small targets, levels and misses", () => {
  assert.equal(hitTest("plant", 66, 46), "khong-bao");
  assert.equal(hitTest("plant", 23, 29), "nhan");
  assert.equal(hitTest("plant", 113, 22), "luc-lap");
  assert.equal(hitTest("animal", 58, 40), "nhan");
  assert.equal(hitTest("animal", 24.5, 45), "trung-the");
  // the same point means different things in different cells
  assert.equal(hitTest("animal", 86, 18), "te-bao-chat");
  assert.equal(hitTest("plant", 86, 18), "luc-lap");
  // a finger next to a ribosome finds it, an exact tap there does not
  assert.equal(hitTest("animal", 80, 18), "te-bao-chat");
  assert.equal(hitTest("animal", 80, 18, 5), "ribosome");
  // grade 6 does not show the small organelles
  assert.equal(hitTest("animal", 80, 13, 0, "basic"), "te-bao-chat");
  assert.equal(hitTest("animal", 58, 40, 0, "basic"), "nhan");
  // outside the cell, and nonsense input
  assert.equal(hitTest("plant", -4, -3), "");
  assert.equal(hitTest("animal", 12, 8), "");
  assert.equal(hitTest("prokaryote", 62, 80), "");
  assert.equal(hitTest("plant", NaN, 10), "");
  assert.equal(hitTest("fungus", 50, 40), "");
});

test("on a 360 px phone every part of every map gives a finger at least 22 px each way", () => {
  const k = 360 / 147; // px per map unit in the narrowest stage
  for (const map of MAPS) for (const [id, list] of LAYOUT[map].parts) for (const [i, p] of list.entries()) {
    for (const [ux, uy] of [[1, 0], [0, 1]]) {
      let span = 0;
      for (let d = -20; d <= 20; d += 0.1) if (hitTest(map, p.x + ux * d, p.y + uy * d, 5) === id) span += 0.1;
      assert.ok(span * k >= 22, `${map} ${id} ${i}: ${(span * k).toFixed(1)} px`);
    }
  }
});

test("the middle of each layer is where rim() says", () => {
  for (const map of MAPS) for (const [i, [id]] of LAYOUT[map].layers.entries()) for (const u of [0.3, 1.6, 2.5, 4, 5.5]) assert.equal(hitTest(map, ...rim(map, i, u)), id, `${map} ${id}`);
});

// ---------- 1. the mystery slide ----------
test("the slides: a leaf and an onion cell are both plants, only one is green", () => {
  assert.deepEqual(SLIDES.map(s => s.kind).sort(), ["animal", "plant", "plant", "prokaryote"]);
  assert.equal(cluesOf(0).includes("luc-lap"), true);
  assert.equal(cluesOf(2).includes("luc-lap"), false);
  for (const i of [0, 2]) assert.equal(cluesOf(i).includes("ti-the"), true); // plants have mitochondria
  assert.equal(cluesOf(1).includes("vung-nhan") && cluesOf(1).includes("ribosome") && !cluesOf(1).includes("nhan"), true);
});

test("clues are always true for the slide, and all of them together settle it, at both levels", () => {
  for (const level of LEVELS) for (const [i, slide] of SLIDES.entries()) {
    const clues = cluesOf(i, level);
    for (const c of clues) assert.equal(fits(slide.kind, c), true, `${slide.id} ${c}`);
    assert.deepEqual(candidates(clues), [slide.kind], `${slide.id} ${level}`);
  }
});

test("membrane, cytoplasm and ribosomes prove nothing; a wall alone leaves two; chloroplast, nucleoid or centriole settle it", () => {
  assert.deepEqual(candidates(["mang-sinh-chat", "te-bao-chat", "ribosome"]), KINDS);
  assert.deepEqual(useless([...IDS, NO_WALL]), ["mang-sinh-chat", "te-bao-chat", "ribosome"]);
  assert.deepEqual(candidates(["thanh-te-bao"]), ["prokaryote", "plant"]);
  assert.deepEqual(candidates(["nhan"]), ["animal", "plant"]);
  assert.deepEqual(candidates(["ti-the"]), ["animal", "plant"]);
  assert.deepEqual(proof(["ribosome", "thanh-te-bao", "nhan"]), ["thanh-te-bao", "nhan"]);
  assert.deepEqual(candidates(["thanh-te-bao", "nhan"]), ["plant"]);
  for (const [c, kind] of [["luc-lap", "plant"], ["khong-bao", "plant"], ["vung-nhan", "prokaryote"], ["trung-the", "animal"], ["lysosome", "animal"], [NO_WALL, "animal"]]) {
    assert.deepEqual(candidates([c]), [kind], c);
    assert.deepEqual(proof(["ribosome", c]), [c]);
    assert.deepEqual(whoHas(c), [kind]);
  }
  assert.deepEqual(proof(["ribosome", "te-bao-chat"]), []);
});

test("the verdict for every set of clues, every answer, every slide: true, never leaking, solved only when proved", () => {
  for (const level of LEVELS) for (const [i, slide] of SLIDES.entries()) {
    const all = cluesOf(i, level);
    for (let m = 0; m < 1 << all.length; m++) {
      const clues = all.filter((_, j) => m & (1 << j)), left = candidates(clues);
      for (const kind of KINDS) {
        const s = { ...initialState(), level, slide: i, clues: [0, 0, 0, 0], solved: 0 };
        for (const c of clues) note(s, c);
        const r = conclude(s, kind);
        assert.equal(r.text.includes("undefined"), false, r.text);
        if (r.status === "yes") {
          assert.equal(kind, slide.kind); assert.equal(s.solved, 1 << i);
          assert.deepEqual(candidates(r.key), [slide.kind]);
          assert.ok(r.key.length === 1 || r.key.length === 2);
        } else {
          assert.equal(s.solved, 0);
          assert.ok(left.length > 1 || kind !== slide.kind);
          if (r.status === "no") { assert.equal(fits(kind, r.clue), false); assert.ok(clues.includes(r.clue)); }
          else {
            // the same words whichever of the remaining cells was named: no hint about who is right
            assert.ok(left.length > 1);
            for (const other of left) assert.equal(conclude({ ...s, solved: 0 }, other).text, r.text);
            if (left.length === 2) for (const k of left) assert.ok(r.text.includes(CELLS[k].say));
          }
        }
      }
    }
  }
});

test("solving: the leaf by its chloroplast; the onion needs a pair or the vacuole; a solved slide is not judged again", () => {
  const s = initialState();
  s.guesses[0] = "plant";
  assert.equal(conclude(s, "plant").status, "unsure"); // only cytoplasm so far
  note(s, "ti-the");
  assert.equal(conclude(s, "prokaryote").status, "no");
  assert.equal(conclude(s, "plant").status, "unsure");
  note(s, "luc-lap");
  const r = conclude(s, "plant");
  assert.deepEqual([r.status, r.key, r.guess], ["yes", ["luc-lap"], true]);
  assert.equal(isSolved(s), true);
  assert.equal(conclude(s, "animal"), null);
  openSlide(s, 2);
  assert.equal(slideOf(s).id, "onion");
  for (const c of ["thanh-te-bao", "nhan"]) assert.equal(note(s, c), true);
  assert.equal(note(s, "nhan"), false); // already there
  assert.equal(note(s, "luc-lap"), false); // not in this cell
  assert.deepEqual(conclude(s, "plant").key, ["thanh-te-bao", "nhan"]);
  assert.equal(conclude({ ...s, slide: 1 }, "fungus"), null);
});

test("the lamp finds every clue of every slide, and following the sonar collects them all", () => {
  for (const level of LEVELS) for (let i = 0; i < SLIDES.length; i++) {
    for (const c of cluesOf(i, level)) {
      const at = spots(i, c, level);
      assert.ok(at.length > 0, `${SLIDES[i].id} ${c}`);
      for (const [x, y] of at) { assert.equal(lampSees(i, x, y, level), c, `${SLIDES[i].id} ${c} at ${x}, ${y}`); assert.ok(x >= WORLD.x0 && x <= WORLD.x1 && y >= WORLD.y0 && y <= WORLD.y1); }
    }
    const s = { ...initialState(), level, clues: [0, 0, 0, 0] };
    openSlide(s, i);
    assert.deepEqual([found(s), s.look], [["te-bao-chat"], "te-bao-chat"]);
    assert.equal(lampSees(i, s.x, s.y, level), "te-bao-chat"); // it starts in bare cytoplasm, which proves nothing
    let n = 0;
    for (let to = sonar(s); to; to = sonar(s)) {
      let t = 0;
      while (!steer(s, to.x, to.y, 1 / 120)) assert.ok((t += 1 / 120) < 6, "arrives");
      assert.equal(lampSees(i, s.x, s.y, level), to.clue);
      assert.equal(note(s, to.clue), true);
      assert.ok(++n <= CLUES.length);
    }
    assert.deepEqual(found(s), cluesOf(i, level));
  }
});

test("steering stays in the water and does not overshoot", () => {
  const s = initialState();
  for (let i = 0; i < 2000; i++) steer(s, 1e6, -1e6, 1 / 120);
  assert.deepEqual([s.x, s.y], [WORLD.x1, WORLD.y0]);
  assert.equal(steer(s, WORLD.x1, WORLD.y0, 1 / 120), true);
});

// ---------- 2. broken parts ----------
test("the gauges run down the chain to the resting values", () => {
  for (const cell of ["animal", "plant"]) for (const off of ["", ...switches(cell)]) {
    const v = healthy(cell);
    for (let t = 0; t < 14; t += 1 / 120) flow(v, cell, off, 1 / 120);
    for (const [key, x] of Object.entries(health(cell, off))) { assert.ok(Math.abs(v[key] - x) < 0.01, `${cell} ${off} ${key}`); assert.ok(x >= 0 && x <= 1); }
    for (const g of GAUGES_OF[cell]) assert.ok(Number.isFinite(v[g]) && GAUGES[g], g);
  }
  assert.deepEqual(hurt("animal", ""), []);
  assert.deepEqual(hurt("plant", ""), []);
});

test("what each part is for, seen from what stops without it", () => {
  assert.deepEqual(signs("animal", "ti-the"), { energy: "weak", protein: "weak", export: "weak", clean: "weak", gate: "weak" });
  assert.deepEqual(signs("animal", "ribosome"), { energy: "ok", protein: "stop", export: "stop", clean: "ok", gate: "ok" });
  assert.deepEqual(hurt("animal", "lysosome"), ["clean"]);
  assert.deepEqual(hurt("animal", "bo-may-golgi"), ["export"]);
  assert.deepEqual(hurt("animal", "trung-the"), []); // it matters only when the cell divides
  assert.deepEqual(hurt("plant", "luc-lap"), ["sugar"]); // mitochondria go on with stored sugar
  assert.equal(signs("plant", "ti-the").sugar, "ok"); // sugar is made, but its energy cannot be used
  assert.equal(signs("plant", "ti-the").energy, "weak");
  assert.deepEqual(hurt("plant", "khong-bao"), ["shape"]);
  assert.deepEqual(hurt("plant", "thanh-te-bao"), ["shape"]);
  assert.equal(signs("animal", "mang-sinh-chat").gate, "stop");
  assert.ok(health("animal", "bo-may-golgi").bags > 0.9 && health("animal", "").bags === 0 && health("animal", "luoi-noi-chat").bags === 0);
  assert.ok(health("animal", "lysosome").trash === 1 && health("animal", "").trash === 0);
  assert.equal(switches("animal").includes("te-bao-chat"), false);
  assert.deepEqual(switches("prokaryote"), []);
});

test("the cause-to-effect text of every part agrees with the gauges and leaves nothing out", () => {
  for (const cell of ["animal", "plant"]) {
    assert.deepEqual(Object.keys(CHAINS[cell]).sort(), switches(cell).sort());
    for (const off of switches(cell)) {
      const now = signs(cell, off), told = new Set();
      for (const link of explain(cell, off)) for (const g of link.g) { assert.equal(now[g], link.is, `${cell} ${off} ${g}`); told.add(g); }
      for (const g of GAUGES_OF[cell]) if (now[g] !== "ok") assert.ok(told.has(g), `${cell} ${off}: ${g} is ${now[g]} but not explained`);
      for (const link of explain(cell, off)) assert.doesNotMatch(link.t, /chết ngay|bệnh/);
    }
  }
});

test("a guess is right exactly when that job suffers; “nothing” only for the centrioles", () => {
  for (const cell of ["animal", "plant"]) for (const off of switches(cell)) {
    for (const g of GAUGES_OF[cell]) assert.equal(guessedRight(cell, off, g), signs(cell, off)[g] !== "ok");
    assert.equal(guessedRight(cell, off, NOTHING), off === "trung-the");
  }
});

test("each case has one culprit, and every other suspect is refuted by a gauge that really differs", () => {
  CASES.forEach((c, i) => {
    assert.ok(switches(c.cell).includes(c.off));
    for (const part of switches(c.cell)) {
      const s = initialState();
      openCase(s, i + 1);
      assert.equal(offNow(s), c.off);
      const r = replace(s, part);
      assert.equal(r.ok, part === c.off);
      assert.equal(isCured(s), part === c.off);
      assert.equal(offNow(s), part === c.off ? "" : c.off);
      if (!r.ok) {
        const here = signs(c.cell, c.off), would = signs(c.cell, part), g = GAUGES_OF[c.cell].find(k => here[k] !== would[k]);
        assert.ok(g, `${c.off} and ${part} look the same`);
        assert.ok(r.text.includes(GAUGES[g].name) && r.text.endsWith(`${{ ok: "vẫn", weak: would[g] === "ok" ? "lại" : "chỉ", stop: "đã" }[here[g]]} ${LEVEL_WORD[here[g]]}.`), r.text);
        assert.equal(refute(i + 1, part), r.text);
      } else { assert.ok(r.text.includes(c.why)); assert.equal(s.pick, ""); }
    }
  });
  // two mitochondria cases: the plant one shows that chloroplasts do not replace them
  assert.deepEqual(CASES.filter(c => c.off === "ti-the").map(c => c.cell), ["animal", "plant"]);
});

test("cases and switches keep out of each other's way", () => {
  const s = initialState();
  assert.equal(replace(s, "ti-the"), null); // no case open
  assert.equal(switchOff(s, "luc-lap"), false); // an animal cell has none
  assert.equal(switchOff(s, "ti-the"), true);
  assert.equal(offNow(s), "ti-the");
  openCase(s, 4);
  assert.equal(cellNow(s), "plant");
  assert.equal(switchOff(s, "nhan"), false);
  assert.equal(replace(s, "te-bao-chat"), null);
  replace(s, "luc-lap"); replace(s, "ti-the");
  assert.deepEqual([s.tries, s.cured], [2, 8]);
  assert.equal(replace(s, "ti-the"), null); // already repaired
  assert.equal(caseOf({ ...s, ward: 0 }), null);
});

// ---------- 3. building ----------
test("every wrong part has its own explanation, and right parts have none", () => {
  for (const cell of KINDS) {
    assert.deepEqual(Object.keys(REJECT[cell]).sort(), IDS.filter(id => !has(cell, id)).sort(), cell);
    for (const id of Object.keys(REJECT[cell])) {
      const s = { ...initialState(), build: cell, placed: [0, 0, 0], slips: [0, 0, 0] };
      const r = place(s, id);
      assert.deepEqual([r.ok, r.text], [false, REJECT[cell][id]]);
      assert.deepEqual([s.placed, s.slips[CELLS[cell].index]], [[0, 0, 0], 1]);
    }
  }
  for (const id of IDS.filter(i => ORGANELLES[i].membrane)) assert.match(REJECT.prokaryote[id], /không có/);
});

test("a cell is finished exactly when it has all its parts, at both levels", () => {
  for (const level of LEVELS) for (const cell of KINDS) {
    const s = { ...initialState(), level, build: cell, placed: [0, 0, 0], slips: [0, 0, 0] };
    const need = needed(cell, level);
    need.forEach((id, i) => {
      assert.equal(isBuilt(s), false);
      const r = place(s, id);
      assert.deepEqual([r.ok, r.done], [true, i === need.length - 1]);
      assert.equal(place(s, id).again, true);
    });
    assert.equal(isBuilt(s), true);
    assert.equal(s.slips[CELLS[cell].index], 0);
    takeApart(s);
    assert.equal(isBuilt(s), false);
  }
  assert.deepEqual(KINDS.map(k => needed(k).length), [7, 9, 10]);
  assert.deepEqual(KINDS.map(k => needed(k, "basic").length), [4, 4, 7]);
  assert.equal(place({ ...initialState(), level: "basic" }, "ribosome"), null);
});

test("the three guesses before building match the presence table", () => {
  for (const cell of KINDS) assert.equal(BUILD_ASK[cell].answer === "yes", has(cell, BUILD_ASK[cell].id), cell);
  assert.equal(BUILD_ASK.plant.id, "ti-the");
  assert.equal(BUILD_ASK.prokaryote.id, "vung-nhan");
});

test("a turned cell is a solid: parts keep their distance from the axis and stay inside the outline", () => {
  for (const map of KINDS) {
    const { body, parts } = LAYOUT[map];
    assert.ok(Math.abs(turnedHalf(body, 0) - body.a) < 1e-9);
    assert.ok(turnedHalf(body, 60) < body.a);
    for (const [id, list] of parts) for (const [i, p] of list.entries()) {
      const z = depthOf(map, id, i);
      assert.ok(Math.abs(z) <= bodyDepth(body), `${map} ${id}`);
      if (id === "roi") continue;
      for (let t = -TURN; t <= TURN; t += 4) {
        const q = turned(body, p.x, p.y, z, t);
        assert.ok(Math.abs(Math.hypot(q.x - body.cx, q.z) - Math.hypot(p.x - body.cx, z)) < 1e-9);
        assert.ok(Math.abs(q.x - body.cx) <= turnedHalf(body, t), `${map} ${id} ${i} leaves the cell at ${t}°`);
      }
    }
    assert.ok(new Set(parts.flatMap(([id, list]) => list.map((_, i) => Math.round(depthOf(map, id, i))))).size > 3, "parts lie at several depths");
  }
});

// ---------- 4. real sizes ----------
test("the drawn sizes lie inside the usual ranges", () => {
  const inside = (v, lo, hi) => assert.ok(v >= lo && v <= hi, `${v} not in ${lo}–${hi}`);
  inside(SIZE.bacterium.l, 1, 5); assert.deepEqual([SIZE.bacterium.w, SIZE.bacterium.l], [1, 2]);
  inside(SIZE.mito.l, 1, 10); inside(SIZE.mito.w, 0.5, 1);
  inside(SIZE.chloroplast.l, 4, 6); inside(SIZE.nucleus.l, 5, 10);
  inside(SIZE.ribosome.l, 0.02, 0.03); inside(SIZE.virus.l, 0.05, 0.2);
  inside(ANIMAL.min, 10, 30); inside(ANIMAL.max, 10, 30); inside(PLANT.min, 10, 100); inside(PLANT.max, 10, 100);
  inside(initialState().animal, ANIMAL.min, ANIMAL.max); inside(initialState().plant, PLANT.min, PLANT.max);
});

test("bacteria end to end: count × 2 µm is the width of the cell for every setting", () => {
  assert.equal(rowNeed(initialState()), Number(ROW_ASK.answer));
  for (let animal = ANIMAL.min; animal <= ANIMAL.max; animal += ANIMAL.step) {
    const s = { ...initialState(), animal, row: 0 };
    assert.equal(rowNeed(s) * SIZE.bacterium.l, animal);
    for (let i = 1; i <= rowNeed(s); i++) { assert.equal(rowFull(s), false); assert.equal(lay(s), 1); assert.equal(s.row, i); }
    assert.equal(rowFull(s), true);
    assert.equal(lay(s), 0);
    assert.equal(lay({ ...s, row: 1 }, 99), rowNeed(s) - 1);
    // the comparison with a football pitch stays the size of a grapefruit, never of a car
    assert.ok(Math.abs(pitchCm(s) - (0.025 / animal) * 10000) < 1e-9);
    assert.ok(pitchCm(s) >= 8 && pitchCm(s) <= 25);
    assert.equal(Math.round(timesSmaller(s) * 1e6) / 1e6, Math.round((animal / 0.025) * 1e6) / 1e6);
  }
  assert.equal(pitchCm(initialState()), 12.5);
  assert.equal(Math.round(timesSmaller(initialState())), 800);
});

test("a mitochondrion and a bacterium are about the same size", () => {
  const ratio = SIZE.mito.l / SIZE.bacterium.l;
  assert.ok(ratio > 0.5 && ratio < 2);
  assert.equal(MITO_ASK.answer, "same");
  assert.equal(RIBO_ASK.answer, "fruit");
  assert.equal(FLAT_ASK.answer, "solid");
});

test("the view: tasks open at a field that shows their subject, the ribosome needs a real zoom", () => {
  for (let animal = ANIMAL.min; animal <= ANIMAL.max; animal += 2) for (let plant = PLANT.min; plant <= PLANT.max; plant += 5) {
    const s = { ...initialState(), animal, plant };
    let last = null;
    for (let z = Math.log10(FIELD.min); z <= Math.log10(FIELD.max); z += 0.02) {
      const c = lookAt(s, 10 ** z);
      assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y));
      if (last) assert.ok(Math.hypot(c.x - last.x, c.y - last.y) < 0.12 * 10 ** z, `the picture jumps at ${10 ** z} µm`);
      last = c;
    }
    const at = lookAt(s, taskField(s, 1));
    assert.ok(Math.abs(at.x) < 0.01 && taskField(s, 1) > animal);
    assert.ok(taskField(s, 3) > SPOT_AT);
  }
  const s = initialState();
  assert.equal(spot(s), false);
  s.zoom = Math.log10(SPOT_AT * 1.01);
  assert.equal(spot(s), false);
  s.zoom = Math.log10(SPOT_AT * 0.99);
  assert.equal(spot(s), true);
  assert.equal(spot(s), false); // once
  assert.equal(fieldOf({ zoom: 99 }), FIELD.max);
});

// ---------- missions ----------
test("each mission is done by its own condition only", () => {
  const s = initialState();
  assert.deepEqual(JOBS.map(j => jobDone(s, j)), [false, false, false, false]);
  assert.equal(jobDone({ ...s, solved: 7 }, "dive"), false);
  assert.equal(jobDone({ ...s, solved: 15 }, "dive"), true);
  assert.equal(jobDone({ ...s, cured: 14 }, "fix"), false);
  assert.equal(jobDone({ ...s, cured: 15 }, "fix"), true);
  const all = { ...s, placed: [0x7fff, 0x7fff, 0x7fff] };
  assert.equal(jobDone(all, "build"), true);
  assert.equal(jobDone({ ...all, placed: [0x7fff, 0, 0x7fff] }, "build"), false);
  const m = { ...s, row: 10, matched: true, spotted: true };
  assert.equal(jobDone(m, "scale"), true);
  for (const x of [{ row: 9 }, { matched: false }, { spotted: false }]) assert.equal(jobDone({ ...m, ...x }, "scale"), false);
});

test("a question waits before the tools of a job, once", () => {
  const s = initialState();
  assert.equal(pending(s), null);
  s.job = "build";
  assert.equal(pending(s).key, "guessBuild");
  s.guessBuild[2] = "no";
  assert.equal(pending(s), null);
  for (const id of needed("plant")) place(s, id);
  assert.equal(pending(s).key, "guessFlat");
  s.guessFlat = "flat";
  assert.equal(pending(s), null);
  s.job = "scale";
  for (const [task, key] of [[1, "guessRow"], [2, "guessMito"], [3, "guessRibo"]]) {
    s.task = task;
    const ask = pending(s);
    assert.equal(ask.key, key);
    assert.ok(ask.opts.some(o => o[0] === ask.answer));
    s[key] = ask.opts[0][0];
    assert.equal(pending(s), null);
  }
});

test("initial state: the leaf slide, lamp in bare cytoplasm, one clue that proves nothing, nothing achieved", () => {
  const s = initialState();
  assert.equal(s.job, "dive");
  assert.deepEqual(found(s), ["te-bao-chat"]);
  assert.equal(lampSees(0, s.x, s.y), "te-bao-chat");
  assert.equal(candidates(found(s)).length, 3);
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s))), s); // survives a round trip
});

// ---------- forged state ----------
const check = s => {
  assert.ok(JOBS.includes(s.job) && LEVELS.includes(s.level) && SUBS.includes(s.paint) && SLIDES[s.slide]);
  assert.ok(s.clues.length === 4 && s.guesses.length === 4 && s.placed.length === 3 && s.slips.length === 3 && s.guessBuild.length === 3);
  for (let i = 0; i < 4; i++) { const f = found(s, i); assert.ok(f.every(c => cluesOf(i, s.level).includes(c))); assert.ok(candidates(f).includes(SLIDES[i].kind)); }
  assert.ok(insideBody({ kind: "rrect", cx: 70, cy: 42, a: 75.01, b: 46.01, r: 0 }, 0, s.x, s.y));
  if (s.look) assert.ok(nameOf(s.look, s.level));
  sonar(s);
  assert.ok(cellNow(s) !== "prokaryote" && s.ward >= 0 && s.ward <= 4);
  assert.ok(s.off === "" || switches(s.cell).includes(s.off));
  assert.ok(s.pick === "" || switches(cellNow(s)).includes(s.pick));
  for (const v of Object.values(health(cellNow(s), offNow(s)))) assert.ok(v >= 0 && v <= 1);
  for (const k of KINDS) assert.ok(placed(s, k).every(id => has(k, id)) && typeof isBuilt(s, k) === "boolean");
  assert.notEqual(s.other, s.build);
  assert.ok(Math.abs(s.turn) <= TURN);
  assert.ok(s.row >= 0 && s.row <= rowNeed(s) && Number.isInteger(s.row));
  const f = fieldOf(s), c = lookAt(s, f);
  assert.ok(f >= FIELD.min && f <= FIELD.max && Number.isFinite(c.x + c.y));
  for (const j of JOBS) assert.equal(typeof jobDone(s, j), "boolean");
  const ask = pending(s);
  if (ask) assert.ok(ask.text && ask.opts.length >= 2);
  if (ask?.key === "guessRow") assert.ok(ask.text.includes(`rộng ${s.animal} µm`) && Number(ask.answer) === rowNeed(s));
  for (const [k, v] of Object.entries(s)) if (typeof v === "number") assert.ok(Number.isFinite(v), k);
};

test("forged states are cleaned", () => {
  const junk = [NaN, Infinity, -1e9, 1e9, 3.7, -1, "", "nhan", "plant", "__proto__", null, undefined, true, [], [1e9, "x", null, {}], {}, { length: 4 }];
  const base = initialState();
  check(sanitize({}));
  for (const key of Object.keys(base)) for (const v of junk) check(sanitize({ ...base, [key]: v }));
  const r = seeded(7);
  for (let i = 0; i < 1500; i++) check(sanitize(Object.fromEntries(Object.keys(base).map(k => [k, junk[Math.floor(r() * junk.length)]]))));
  // unknown keys never get through, and a plant part cannot be smuggled into a bacterium
  assert.equal("evil" in sanitize({ ...base, evil: 1 }), false);
  assert.deepEqual(placed(sanitize({ ...base, build: "prokaryote", placed: [0x7fff, 0, 0] })), needed("prokaryote"));
  assert.deepEqual(found(sanitize({ ...base, slide: 2, clues: [0, 0, 0xffff, 0] })).includes("luc-lap"), false);
});

test("fuzz: thousands of random but reachable moves never break the rules", () => {
  const r = seeded(42), pick = list => list[Math.floor(r() * list.length)];
  for (let game = 0; game < 40; game++) {
    let s = initialState(), solvedBefore = 0, curedBefore = 0, filled = false;
    const v = healthy("animal");
    for (let n = 0; n < 220; n++) {
      const move = Math.floor(r() * 18);
      if (move === 0) s.job = pick(JOBS);
      else if (move === 1) s.level = pick(LEVELS);
      else if (move === 2) openSlide(s, Math.floor(r() * 4));
      else if (move === 3) { const to = sonar(s); if (to) { s.x = to.x; s.y = to.y; note(s, lampSees(s.slide, s.x, s.y, s.level)); } }
      else if (move === 4) { for (let i = 0; i < 40; i++) steer(s, r() * 200 - 30, r() * 140 - 30, 1 / 60); note(s, lampSees(s.slide, s.x, s.y, s.level)); }
      else if (move === 5) conclude(s, pick(KINDS));
      else if (move === 6) openCase(s, Math.floor(r() * 5));
      else if (move === 7) { s.pick = pick(switches(cellNow(s))); replace(s, s.pick); }
      else if (move === 8) { if (!s.ward) { s.off = ""; s.pick = ""; s.guessGauge = "none"; s.cell = pick(["animal", "plant"]); } }
      else if (move === 9) switchOff(s, pick(["", ...IDS]));
      else if (move === 10) { s.build = pick(KINDS); s.other = "none"; }
      else if (move <= 13) place(s, pick(IDS));
      else if (move === 14) { if (r() < 0.2) takeApart(s); }
      else if (move === 15) { if (s.guessRow === "none") s.guessRow = pick(["2", "10", "100"]); lay(s, 1 + Math.floor(r() * 4)); filled ||= rowFull(s); } // the guess comes first
      else if (move === 16) { if (!filled) continue; s.animal = 10 + 2 * Math.floor(r() * 11); s.row = Math.min(s.row, rowNeed(s)); s.plant = 20 + 5 * Math.floor(r() * 17); }
      else { s.zoom = r() * 3 - 0.2; s.zoom = Math.min(Math.log10(FIELD.max), Math.max(Math.log10(FIELD.min), s.zoom)); if (s.job === "scale") spot(s); }
      check(s);
      assert.equal(s.solved & solvedBefore, solvedBefore); solvedBefore = s.solved; // what is won stays won
      assert.equal(s.cured & curedBefore, curedBefore); curedBefore = s.cured;
      if (cellNow(s) === "animal") { flow(v, "animal", offNow(s), 0.3); for (const x of Object.values(v)) assert.ok(x >= -1e-9 && x <= 1 + 1e-9); }
      if (n % 40 === 0) { const back = sanitize(JSON.parse(JSON.stringify(s))); assert.deepEqual({ ...back, look: "" }, { ...s, look: "" }); s = back; }
    }
  }
});

test("texts on screen are whole sentences without holes", () => {
  for (const id of IDS) { assert.ok(ORGANELLES[id].tip.length <= 75, `${id}: ${ORGANELLES[id].tip.length}`); assert.match(ORGANELLES[id].tip, /\.$/); assert.ok(midName(id).length); }
  assert.equal(midName("ti-the"), "ti thể");
  assert.equal(midName(NO_WALL), "không có thành tế bào");
  for (const s of SLIDES) assert.match(s.fact, /\.$/);
});
