// The living cell as a place to dive into. No DOM here.
// 1. dive:  a mystery slide, clues found with a lamp, and what those clues can and cannot prove.
// 2. fix:   switch one part off (or find the broken one) and follow cause to effect on the cell's gauges.
// 3. build: put the right parts into an empty bacterium, animal cell or plant cell.
// 4. scale: real sizes in micrometres, everything drawn from the same numbers.
// Cell maps use schematic units: x 0..140 to the right, y 0..84 downwards.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, lo, hi, or) => (typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : or);
const one = (v, list, or) => (list.includes(v) ? v : or);

export const CELLS = {
  prokaryote: { index: 0, name: "Tế bào nhân sơ (vi khuẩn)", short: "Nhân sơ", say: "vi khuẩn" },
  animal: { index: 1, name: "Tế bào động vật", short: "Động vật", say: "tế bào động vật" },
  plant: { index: 2, name: "Tế bào thực vật", short: "Thực vật", say: "tế bào thực vật" },
};
export const KINDS = Object.keys(CELLS);
const EUKARYOTES = ["animal", "plant"];

// `membrane` marks the membrane-bound organelles (bào quan có màng bao bọc).
// Presence follows the typical cells of the school textbook (a bacterium, an animal cell, a leaf cell).
// `basic` marks what the grade 6 level shows. `tip` is the one-line version of `fn`.
export const ORGANELLES = {
  "thanh-te-bao": {
    name: "Thành tế bào", cells: ["prokaryote", "plant"], membrane: false, basic: true,
    tip: "Vỏ cứng ngoài cùng: nâng đỡ, giữ hình dạng và bảo vệ tế bào.",
    fn: "Lớp vỏ cứng nằm ngoài màng sinh chất; quy định hình dạng và bảo vệ tế bào.",
    notes: {
      prokaryote: "Ở vi khuẩn, thành tế bào cấu tạo từ peptidoglycan.",
      plant: "Ở thực vật, thành tế bào cấu tạo chủ yếu từ cellulose.",
    },
  },
  "mang-sinh-chat": {
    name: "Màng sinh chất", simple: "Màng tế bào", cells: KINDS, membrane: false, basic: true,
    tip: "Lớp màng mỏng bao quanh: kiểm soát các chất ra, vào tế bào.",
    fn: "Lớp kép phospholipid cùng các protein bao bọc tế bào; kiểm soát sự trao đổi chất giữa tế bào với môi trường (thấm chọn lọc).",
  },
  "te-bao-chat": {
    name: "Tế bào chất", cells: KINDS, membrane: false, basic: true,
    tip: "Chất keo lỏng bên trong: nơi diễn ra phần lớn hoạt động sống.",
    fn: "Gồm bào tương và các bào quan; là nơi diễn ra phần lớn các hoạt động sống của tế bào.",
    notes: { prokaryote: "Tế bào chất của tế bào nhân sơ không có bào quan có màng bao bọc." },
  },
  ribosome: {
    name: "Ribosome", cells: KINDS, membrane: false, basic: false,
    tip: "Hạt rất nhỏ, không có màng: nơi tổng hợp protein.",
    fn: "Bào quan không có màng bao bọc; là nơi tổng hợp protein.",
    notes: { prokaryote: "Ribosome của tế bào nhân sơ (70S) nhỏ hơn ribosome của tế bào nhân thực (80S)." },
  },
  "vung-nhan": {
    name: "Vùng nhân", cells: ["prokaryote"], membrane: false, basic: true,
    tip: "DNA nằm thẳng trong tế bào chất, không có màng bao bọc.",
    fn: "Chứa một phân tử DNA dạng vòng, không có màng bao bọc; mang thông tin di truyền của tế bào nhân sơ.",
  },
  plasmid: {
    name: "Plasmid", cells: ["prokaryote"], membrane: false, basic: false,
    tip: "Vòng DNA nhỏ nằm ngoài vùng nhân, có ở nhiều vi khuẩn.",
    fn: "Phân tử DNA vòng nhỏ nằm ngoài vùng nhân, có ở nhiều vi khuẩn; có thể mang gene có lợi như gene kháng thuốc kháng sinh.",
  },
  roi: {
    name: "Roi", cells: ["prokaryote"], membrane: false, basic: false,
    tip: "Sợi dài mọc ra ngoài, quay để đẩy vi khuẩn bơi đi.",
    fn: "Sợi dài mọc ra ngoài tế bào; giúp vi khuẩn di chuyển.",
  },
  nhan: {
    name: "Nhân", cells: EUKARYOTES, membrane: true, basic: true,
    tip: "Có màng bao bọc, chứa DNA: trung tâm điều khiển của tế bào.",
    fn: "Có màng kép bao bọc, bên trong chứa chất nhiễm sắc (DNA) và nhân con; là trung tâm điều khiển mọi hoạt động sống của tế bào.",
  },
  "luoi-noi-chat": {
    name: "Lưới nội chất", cells: EUKARYOTES, membrane: true, basic: false,
    tip: "Hệ thống túi và ống: phần có hạt làm protein, phần trơn làm lipid.",
    fn: "Hệ thống ống và túi dẹp thông với nhau. Lưới nội chất hạt (có ribosome) tổng hợp protein; lưới nội chất trơn tổng hợp lipid và khử độc.",
  },
  "bo-may-golgi": {
    name: "Bộ máy Golgi", cells: EUKARYOTES, membrane: true, basic: false,
    tip: "Chồng túi dẹp: đóng gói protein, lipid rồi gửi đến nơi cần.",
    fn: "Chồng túi dẹp; biến đổi, đóng gói và phân phối các sản phẩm (protein, lipid) đến nơi sử dụng.",
  },
  "ti-the": {
    name: "Ti thể", cells: EUKARYOTES, membrane: true, basic: true,
    tip: "Nơi hô hấp tế bào: lấy năng lượng trong đường để tạo ATP.",
    fn: "Có màng kép, màng trong gấp nếp thành các mào; là nơi hô hấp tế bào, tạo ATP cung cấp năng lượng cho tế bào.",
  },
  "luc-lap": {
    name: "Lục lạp", cells: ["plant"], membrane: true, basic: true,
    tip: "Nơi quang hợp: dùng ánh sáng để làm ra đường.",
    fn: "Có màng kép, chứa diệp lục trên các thylakoid; là nơi quang hợp, chuyển năng lượng ánh sáng thành năng lượng hoá học trong chất hữu cơ.",
  },
  "khong-bao": {
    name: "Không bào trung tâm", cells: ["plant"], membrane: true, basic: true,
    tip: "Túi nước lớn: dự trữ nước và các chất, giữ cho tế bào căng.",
    fn: "Túi lớn có màng đơn, chứa dịch bào; dự trữ nước và các chất, tạo áp suất giúp tế bào căng và cứng.",
  },
  lysosome: {
    name: "Lysosome", cells: ["animal"], membrane: true, basic: false,
    tip: "Túi chứa enzyme: tiêu hoá thức ăn và bào quan già, hỏng.",
    fn: "Túi có màng đơn chứa enzyme thuỷ phân; tiêu hoá nội bào, phân huỷ bào quan và tế bào già, hỏng.",
  },
  "trung-the": {
    name: "Trung thể", cells: ["animal"], membrane: false, basic: false,
    tip: "Hai ống nhỏ vuông góc: giúp tạo thoi phân bào khi tế bào phân chia.",
    fn: "Gồm hai trung tử xếp vuông góc, không có màng bao bọc; hình thành thoi phân bào khi tế bào phân chia.",
  },
};
export const IDS = Object.keys(ORGANELLES);
export const LEVELS = ["basic", "full"];

export const has = (cell, id) => ORGANELLES[id]?.cells.includes(cell) ?? false;
/** Ids of the structures a cell type has, in table order. */
export const present = cell => IDS.filter(id => has(cell, id));
/** The parts a level talks about: grade 6 keeps the eight big ideas, grade 10 has all fifteen. */
export const partsAt = level => (level === "basic" ? IDS.filter(id => ORGANELLES[id].basic) : IDS);
export const nameOf = (id, level = "full") => (id === NO_WALL ? "Không có thành" : ((level === "basic" && ORGANELLES[id]?.simple) || ORGANELLES[id]?.name || ""));
const low = text => text[0].toLowerCase() + text.slice(1);
/** The name inside a sentence; proper names keep their capital. */
export const midName = (id, level) => (id === NO_WALL ? "không có thành tế bào" : low(nameOf(id, level)));

// ---------- maps of the cells ----------
// An ellipse: centre, radii, rotation (radians, clockwise on screen).
const E = (x, y, rx, ry = rx, rot = 0) => ({ x, y, rx, ry, rot });
const RIBO = 2.6; // a cluster of ribosomes, drawn much larger than life
const clusters = (...xy) => xy.map(([x, y]) => E(x, y, RIBO));

// body: the cell outline. layers: [id, depth of its inner edge], outside in; the cytoplasm fills the rest.
// parts: [id, ellipses], drawn in this order (later ones lie on top). free: a point of bare cytoplasm.
export const LAYOUT = {
  prokaryote: {
    body: { kind: "rrect", cx: 62, cy: 42, a: 53, b: 28, r: 28 },
    layers: [["thanh-te-bao", 4], ["mang-sinh-chat", 7]],
    free: [27, 34],
    parts: [
      ["roi", [E(126, 43, 12, 5)]],
      ["vung-nhan", [E(56, 41, 21, 11.5)]],
      ["plasmid", [E(92, 33, 4.6), E(30, 54, 4.2)]],
      ["ribosome", clusters([20, 41], [38, 26.5], [70, 25.5], [47, 58], [74, 58], [98, 47])],
    ],
  },
  animal: {
    body: { kind: "ellipse", cx: 70, cy: 42, a: 66, b: 39 },
    layers: [["mang-sinh-chat", 3]],
    free: [44, 17],
    parts: [
      ["nhan", [E(58, 40, 14)]],
      ["luoi-noi-chat", [E(82, 38, 9, 14)]],
      ["bo-may-golgi", [E(104, 44, 9, 9.5)]],
      ["ti-the", [E(30, 30, 9, 4.8, -0.6), E(36, 60, 9, 4.8, 0.45), E(98, 21.5, 9, 4.8, 0.35), E(89, 65, 9, 4.8, -0.25)]],
      ["lysosome", [E(63, 65.5, 4.6), E(119, 31, 4.4)]],
      ["trung-the", [E(24.5, 45, 5)]],
      ["ribosome", clusters([62, 15], [80, 13], [16, 34], [48, 68], [107, 62], [122, 50])],
    ],
  },
  plant: {
    body: { kind: "rrect", cx: 70, cy: 42, a: 67, b: 40, r: 9 },
    layers: [["thanh-te-bao", 4], ["mang-sinh-chat", 7]],
    free: [76, 28],
    parts: [
      ["khong-bao", [E(66, 46, 30, 16)]],
      ["nhan", [E(23.5, 29, 11)]],
      ["luoi-noi-chat", [E(43, 20, 7, 9)]],
      ["bo-may-golgi", [E(61.5, 19, 7, 7.5)]],
      ["luc-lap", [E(86, 18, 9.5, 5, -0.1), E(113, 22, 9.5, 5, 0.45), E(121, 45, 9.5, 5, 1.45), E(92, 68, 9.5, 5, -0.05), E(31, 66, 9.5, 5, 0.2)]],
      ["ti-the", [E(105, 40, 8, 4.4, 1.2), E(18.5, 50, 8, 4.4, 1.5), E(113.5, 65, 8, 4.4, -0.3), E(61.5, 69, 8, 4.4, 0.05)]],
      ["ribosome", clusters([99, 29], [46.5, 70.5], [77, 70.5], [31, 46], [126, 60])],
    ],
  },
  onion: {
    body: { kind: "rrect", cx: 70, cy: 42, a: 68, b: 36, r: 12 },
    layers: [["thanh-te-bao", 4], ["mang-sinh-chat", 7]],
    free: [66, 19],
    parts: [
      ["khong-bao", [E(82, 44, 35, 17.5)]],
      ["nhan", [E(26, 50, 11)]],
      ["luoi-noi-chat", [E(25, 27, 7, 9)]],
      ["bo-may-golgi", [E(43, 22, 7, 7.5)]],
      ["ti-the", [E(82, 18.5, 8, 4.4, 0.05), E(124, 34, 8, 4.4, 1.4), E(48, 65.5, 8, 4.4, 0.12)]],
      ["ribosome", clusters([102, 20], [123, 56], [84, 67.5], [31, 66.5], [58, 27.5])],
    ],
  },
};

// The four mystery slides. `kind` is the true answer.
export const SLIDES = [
  { id: "leaf", map: "plant", kind: "plant", name: "Tế bào lá cây", start: [55, 28.5], fact: "Để ý nhé: tế bào lá có cả lục lạp lẫn ti thể." },
  { id: "bacterium", map: "prokaryote", kind: "prokaryote", name: "Vi khuẩn", start: [27, 34], fact: "Không có nhân, nhưng vẫn có DNA ở vùng nhân và vẫn có ribosome." },
  { id: "onion", map: "onion", kind: "plant", name: "Tế bào vảy hành", start: [66, 19], fact: "Thực vật mà không xanh: vảy hành không nhận ánh sáng nên không có lục lạp." },
  { id: "liver", map: "animal", kind: "animal", name: "Tế bào gan (động vật)", start: [44, 17], fact: "Lớp ngoài cùng là màng, không có thành tế bào." },
];
export const mapParts = (map, level = "full") => LAYOUT[map].parts.filter(([id]) => level !== "basic" || ORGANELLES[id].basic);

/** Is (x, y) inside the cell outline shrunk by depth d (negative d grows it)? */
export function insideBody(body, d, x, y) {
  const a = body.a - d;
  const h = body.b - d;
  if (a <= 0 || h <= 0) return false;
  if (body.kind === "ellipse") return ((x - body.cx) / a) ** 2 + ((y - body.cy) / h) ** 2 <= 1;
  const r = clamp(body.r - d, 0, Math.min(a, h));
  const qx = Math.abs(x - body.cx) - (a - r);
  const qy = Math.abs(y - body.cy) - (h - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) <= r;
}

/** 1 on the edge of the ellipse grown by `slack`, less inside. */
function reach(p, x, y, slack) {
  const c = Math.cos(p.rot);
  const s = Math.sin(p.rot);
  const dx = x - p.x;
  const dy = y - p.y;
  return Math.hypot((dx * c + dy * s) / (p.rx + slack), (dy * c - dx * s) / (p.ry + slack));
}

/**
 * The id of the structure under point (x, y) of a map, or "" outside the cell.
 * `pad` widens small targets for fingers and for the lamp: an exact hit still wins, then the nearest part.
 */
export function hitTest(map, x, y, pad = 0, level = "full") {
  const layout = LAYOUT[map];
  if (!layout || !Number.isFinite(x) || !Number.isFinite(y)) return "";
  const parts = mapParts(map, level);
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i][1].some(p => reach(p, x, y, 0.5) <= 1)) return parts[i][0];
  if (pad > 0) {
    let best = "", near = 1;
    for (const [id, list] of parts) for (const p of list) {
      const q = reach(p, x, y, pad * clamp(1.6 - p.ry / 9, 0.25, 1.2));
      if (q < near) { near = q; best = id; }
    }
    // the thin layers keep their own ground: a padded part never swallows them
    if (best && (best === "roi" || insideBody(layout.body, layout.layers.at(-1)[1], x, y))) return best;
  }
  if (!insideBody(layout.body, -1 - pad * 0.5, x, y)) return "";
  for (const [i, [id, depth]] of layout.layers.entries()) if (!insideBody(layout.body, depth + (i === layout.layers.length - 1 ? pad * 0.4 : 0), x, y)) return id;
  return "te-bao-chat";
}

/** A point of a layer: from the centre in direction `angle`, halfway through the layer. */
export function rim(map, layer, angle) {
  const { body, layers } = LAYOUT[map];
  const depth = layer < 0 ? -4 : ((layers[layer - 1]?.[1] ?? 0) + layers[layer][1]) / 2;
  let lo = 0, hi = 200;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (insideBody(body, depth, body.cx + m * Math.cos(angle), body.cy + m * Math.sin(angle))) lo = m;
    else hi = m;
  }
  return [body.cx + lo * Math.cos(angle), body.cy + lo * Math.sin(angle)];
}

// ---------- comparison ----------
/** Structures that at least one of the two cell types has, and how many of them only one has. */
export function compare(a, b, level = "full") {
  const rows = partsAt(level)
    .filter(id => has(a, id) || has(b, id))
    .map(id => ({ id, a: has(a, id), b: has(b, id) }));
  const differences = rows.filter(r => r.a !== r.b).length;
  return { rows, differences, shared: rows.length - differences };
}

// ---------- 1. the mystery slide ----------
export const NO_WALL = "khong-thanh"; // looked past the membrane and met no wall: an absence that can be checked
export const CLUES = [...IDS, NO_WALL];
export const WORLD = { x0: -5, x1: 145, y0: -4, y1: 88 };
export const LAMP_PAD = 2.4;
const bit = id => 1 << CLUES.indexOf(id);
const list = mask => CLUES.filter(id => mask & bit(id));
export const slideOf = s => SLIDES[s.slide];
export const isSolved = (s, i = s.slide) => !!(s.solved & (1 << i));

/** What the lamp shows when its centre is at (x, y). */
export function lampSees(slide, x, y, level = "full") {
  const { map } = SLIDES[slide];
  const id = hitTest(map, x, y, LAMP_PAD, level);
  const { body, layers } = LAYOUT[map];
  if (layers.length === 1 && !insideBody(body, -1 - LAMP_PAD * 0.5, x, y)) return NO_WALL;
  return id;
}
/** Every clue a slide can give at this level. */
export const cluesOf = (slide, level = "full") => {
  const { map } = SLIDES[slide];
  const ids = new Set(["te-bao-chat", ...LAYOUT[map].layers.map(l => l[0]), ...mapParts(map, level).map(p => p[0])]);
  if (LAYOUT[map].layers.length === 1) ids.add(NO_WALL);
  return CLUES.filter(id => ids.has(id));
};
export const found = (s, i = s.slide) => { const ok = cluesOf(i, s.level); return list(s.clues[i]).filter(id => ok.includes(id)); };

/** Does a cell of this kind agree with the clue? */
export const fits = (kind, clue) => (clue === NO_WALL ? !has(kind, "thanh-te-bao") : has(kind, clue));
export const candidates = clues => KINDS.filter(kind => clues.every(c => fits(kind, c)));
/** Clues every cell gives: they prove nothing. */
export const useless = clues => clues.filter(c => KINDS.every(kind => fits(kind, c)));
/** The shortest proof hidden in the clues: one clue, else two, else none. */
export function proof(clues) {
  for (const c of clues) if (candidates([c]).length === 1) return [c];
  for (const [i, a] of clues.entries()) for (const b of clues.slice(i + 1)) if (candidates([a, b]).length === 1) return [a, b];
  return [];
}
const or = kinds => kinds.map(k => CELLS[k].say).join(" hoặc ");

/** Judge "this is a ... cell" by the clues found so far. It never leaks the answer when the clues do not settle it. */
export function conclude(s, kind) {
  if (!CELLS[kind] || isSolved(s)) return null;
  const clues = found(s), left = candidates(clues);
  if (!left.includes(kind)) {
    const bad = clues.find(c => !fits(kind, c));
    return {
      status: "no", clue: bad,
      text: bad === NO_WALL
        ? `Không thể: em đã ra khỏi màng mà không gặp thành, trong khi ${CELLS[kind].say} có thành tế bào.`
        : `Không thể: em đã gặp ${midName(bad, s.level)}, mà ${CELLS[kind].say} không có bộ phận này.`,
    };
  }
  if (left.length > 1) {
    const vain = useless(clues);
    return {
      status: "unsure", left,
      text: left.length === KINDS.length
        ? `Chưa đủ bằng chứng! ${vain.length > 1 ? "Những thứ" : "Thứ"} em gặp thì cả ba loại tế bào đều có. Tìm tiếp nhé.`
        : `Chưa chắc! Theo manh mối này thì vẫn có thể là ${or(left)}. Tìm thêm một manh mối nữa.`,
    };
  }
  s.solved |= 1 << s.slide;
  const key = proof(clues);
  return {
    status: "yes", key, text: `Đúng rồi! ${proofText(key, s.level)}`,
    guess: s.guesses[s.slide] === kind,
  };
}
export const proofText = (key, level) =>
  key.length === 1 ? `Chỉ một manh mối đã đủ kết luận: ${midName(key[0], level)}.`
    : key.length === 2 ? `Ghép hai manh mối là đủ: ${midName(key[0], level)} và ${midName(key[1], level)}.` : "";

/** Which kinds have the clue: the look-up the learner can ask for. */
export const whoHas = clue => KINDS.filter(kind => fits(kind, clue));

/** All the places where a clue can be met on a slide. */
export function spots(slide, clue, level = "full") {
  const { map } = SLIDES[slide], layout = LAYOUT[map];
  if (clue === "te-bao-chat") return [layout.free];
  const layer = clue === NO_WALL ? -1 : layout.layers.findIndex(l => l[0] === clue);
  if (clue === NO_WALL || layer >= 0) {
    return Array.from({ length: 24 }, (_, i) => rim(map, layer, (i / 24) * Math.PI * 2))
      .filter(([x, y]) => x > WORLD.x0 && x < WORLD.x1 && y > WORLD.y0 && y < WORLD.y1 && lampSees(slide, x, y, level) === clue);
  }
  return (mapParts(map, level).find(p => p[0] === clue)?.[1] ?? []).map(p => [p.x, p.y]);
}
/** The nearest thing not in the log yet: where the sonar sends the submarine. */
export function sonar(s) {
  const seen = found(s);
  let best = null, near = Infinity;
  for (const clue of cluesOf(s.slide, s.level)) {
    if (seen.includes(clue)) continue;
    for (const [x, y] of spots(s.slide, clue, s.level)) {
      const d = Math.hypot(x - s.x, y - s.y);
      if (d < near) { near = d; best = { clue, x, y }; }
    }
  }
  return best;
}
/** Move the lamp towards (x, y); true once it is there. */
export function steer(s, x, y, dt) {
  x = clamp(x, WORLD.x0, WORLD.x1);
  y = clamp(y, WORLD.y0, WORLD.y1);
  const dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy);
  const go = Math.min(d, Math.max(d * 5, 14) * dt, 95 * dt);
  if (d > 0) { s.x += (dx / d) * go; s.y += (dy / d) * go; }
  return d - go < 0.15;
}
/** Write a clue in the log. True if it is new. */
export function note(s, clue) {
  if (!cluesOf(s.slide, s.level).includes(clue) || found(s).includes(clue)) return false;
  s.clues[s.slide] |= bit(clue);
  return true;
}
export function openSlide(s, i) {
  s.slide = clamp(Math.round(i) || 0, 0, SLIDES.length - 1);
  [s.x, s.y] = slideOf(s).start;
  note(s, "te-bao-chat"); // the submarine starts in it
  s.look = "te-bao-chat";
}

// ---------- 2. switch a part off, or find the broken one ----------
export const GAUGES = {
  energy: { name: "Năng lượng", long: "Năng lượng (ATP)" },
  sugar: { name: "Làm đường", long: "Làm đường nhờ ánh sáng" },
  protein: { name: "Làm protein", long: "Làm protein" },
  export: { name: "Gửi protein", long: "Gửi protein ra ngoài" },
  clean: { name: "Dọn rác", long: "Dọn rác trong tế bào" },
  shape: { name: "Dáng vững", long: "Giữ dáng căng và vững" },
  gate: { name: "Canh cửa", long: "Canh cửa: chọn chất ra, vào" },
};
export const GAUGES_OF = {
  animal: ["energy", "protein", "export", "clean", "gate"],
  plant: ["sugar", "energy", "protein", "export", "shape", "gate"],
};
export const LEVEL_WORD = { ok: "tốt", weak: "yếu", stop: "ngừng" };
export const levelOf = v => (v >= 0.75 ? "ok" : v >= 0.06 ? "weak" : "stop");
/** Parts that can be switched off: everything but the cytoplasm, where all of it happens. */
export const switches = cell => (EUKARYOTES.includes(cell) ? present(cell).filter(id => id !== "te-bao-chat") : []);

/**
 * What each gauge is heading for, given what the others read right now, so a fault runs down the chain by itself.
 * Without mitochondria a little ATP is still made in the cytoplasm; without the nucleus old mRNA lasts a while.
 */
function heading(cell, off, v) {
  const leak = off === "mang-sinh-chat";
  const power = 0.15 + 0.85 * v.energy;
  const out = {
    energy: off === "ti-the" ? 0.1 : leak ? 0.4 : 1,
    protein: off === "ribosome" ? 0 : Math.min(power, off === "nhan" ? 0.2 : 1, off === "luoi-noi-chat" ? 0.5 : 1),
    export: off === "luoi-noi-chat" || off === "bo-may-golgi" ? 0 : Math.min(power, v.protein),
    gate: leak ? 0 : power,
    bags: off === "bo-may-golgi" ? v.protein : 0, // parcels waiting in front of the Golgi
  };
  if (cell === "animal") { out.clean = off === "lysosome" ? 0 : power; out.trash = 1 - v.clean; }
  else {
    out.sugar = off === "luc-lap" ? 0 : leak ? 0.4 : 1;
    out.shape = off === "thanh-te-bao" ? 0.1 : off === "khong-bao" ? 0.2 : leak ? 0.3 : 1;
  }
  return out;
}
export const healthy = cell => ({ energy: 1, protein: 1, export: 1, gate: 1, bags: 0, ...(cell === "animal" ? { clean: 1, trash: 0 } : { sugar: 1, shape: 1 }) });
/** One time step of the gauges. */
export function flow(v, cell, off, dt) {
  const to = heading(cell, off, v), k = 1 - Math.exp(-dt * 1.5);
  for (const key of Object.keys(to)) v[key] += (to[key] - v[key]) * k;
  return v;
}
const cacheHealth = new Map();
/** Where the gauges come to rest. */
export function health(cell, off) {
  const key = `${cell}|${off}`;
  if (!cacheHealth.has(key)) {
    const v = healthy(cell);
    for (let i = 0; i < 60; i++) Object.assign(v, heading(cell, off, v));
    cacheHealth.set(key, v);
  }
  return cacheHealth.get(key);
}
export const signs = (cell, off) => Object.fromEntries(GAUGES_OF[cell].map(g => [g, levelOf(health(cell, off)[g])]));
export const hurt = (cell, off) => GAUGES_OF[cell].filter(g => signs(cell, off)[g] !== "ok");

// Cause to effect, link by link. Each link claims a level for its gauges; the tests hold it to the model.
const L = (g, is, t) => ({ g, is, t });
const LEAK = [L(["gate"], "stop", "Màng thủng: các chất ra vào lộn xộn, không còn được chọn lọc.")];
export const CHAINS = {
  animal: {
    "ti-the": [L(["energy"], "weak", "Không có ti thể: gần cạn ATP, chỉ còn chút ít tạo ở tế bào chất."), L(["protein", "export", "clean", "gate"], "weak", "Các việc khác đều cần ATP nên yếu theo.")],
    nhan: [L(["protein"], "weak", "Không có nhân: hết chỉ dẫn mới, ribosome chỉ dùng nốt bản sao cũ."), L(["export"], "weak", "Protein ít dần nên gói gửi đi cũng ít dần."), L(["energy"], "ok", "Ti thể vẫn chạy nên năng lượng chưa thiếu.")],
    ribosome: [L(["protein"], "stop", "Không có ribosome: không nơi nào làm được protein."), L(["export"], "stop", "Không có protein mới thì không có gì để gửi đi.")],
    "luoi-noi-chat": [L(["protein"], "weak", "Mất lưới nội chất hạt: chỉ còn ribosome tự do làm protein cho riêng tế bào."), L(["export"], "stop", "Protein để gửi ra ngoài phải đi qua lưới, nên việc gửi ngừng.")],
    "bo-may-golgi": [L(["protein"], "ok", "Protein vẫn được làm ra đều."), L(["export"], "stop", "Nhưng không ai đóng gói và gửi đi: các túi dồn đống trước bộ máy Golgi.")],
    lysosome: [L(["clean"], "stop", "Không có enzyme của lysosome: bào quan già, hỏng không được phân huỷ."), L(["energy"], "ok", "Năng lượng vẫn đủ, nhưng rác cứ dồn lại.")],
    "trung-the": [L(["energy", "protein", "export", "clean", "gate"], "ok", "Lúc này chưa việc nào ngừng. Trung thể chỉ cần khi tế bào phân chia, để tạo thoi phân bào.")],
    "mang-sinh-chat": [...LEAK, L(["energy", "protein", "export", "clean"], "weak", "Tế bào không giữ được chất cần dùng nên mọi việc bên trong yếu dần.")],
  },
  plant: {
    "ti-the": [L(["sugar"], "ok", "Lục lạp vẫn làm ra đường."), L(["energy"], "weak", "Nhưng thiếu ti thể thì gần như không lấy được năng lượng trong đường: ATP gần cạn."), L(["protein", "export", "gate"], "weak", "Các việc cần ATP đều yếu theo.")],
    "luc-lap": [L(["sugar"], "stop", "Không có lục lạp: không quang hợp, không làm ra đường."), L(["energy"], "ok", "Ti thể còn dùng đường dự trữ nên chưa thiếu năng lượng ngay. Hết dự trữ thì sẽ thiếu.")],
    nhan: [L(["protein"], "weak", "Không có nhân: hết chỉ dẫn mới, ribosome chỉ dùng nốt bản sao cũ."), L(["export"], "weak", "Protein ít dần nên gói gửi đi cũng ít dần.")],
    ribosome: [L(["protein"], "stop", "Không có ribosome: không nơi nào làm được protein."), L(["export"], "stop", "Không có protein mới thì không có gì để gửi đi.")],
    "luoi-noi-chat": [L(["protein"], "weak", "Mất lưới nội chất hạt: chỉ còn ribosome tự do làm protein cho riêng tế bào."), L(["export"], "stop", "Protein để gửi ra ngoài phải đi qua lưới, nên việc gửi ngừng.")],
    "bo-may-golgi": [L(["protein"], "ok", "Protein vẫn được làm ra đều."), L(["export"], "stop", "Nhưng không ai đóng gói và gửi đi: các túi dồn đống trước bộ máy Golgi.")],
    "khong-bao": [L(["shape"], "weak", "Không bào mất nước: hết sức căng, tế bào mềm đi. Nhiều tế bào như vậy thì lá héo."), L(["energy"], "ok", "Các việc khác chưa bị ảnh hưởng ngay.")],
    "thanh-te-bao": [L(["shape"], "weak", "Mất thành: ở trong nước loãng, tế bào phồng tròn và dễ vỡ vì không còn vỏ chống đỡ.")],
    "mang-sinh-chat": [...LEAK, L(["sugar", "energy", "protein", "export", "shape"], "weak", "Tế bào không giữ được nước và chất cần dùng nên mọi việc yếu dần.")],
  },
};
export const explain = (cell, off) => CHAINS[cell]?.[off] ?? [];
export const NOTHING = "nothing";
/** Was "this job will suffer" right for the part that was switched off? */
export const guessedRight = (cell, off, g) => (g === NOTHING ? hurt(cell, off).length === 0 : hurt(cell, off).includes(g));

export const CASES = [
  { cell: "animal", off: "ti-the", text: "Mọi việc trong tế bào này đều chậm lại. Bộ phận nào hỏng?", why: "Không có ti thể thì gần cạn ATP, mà việc nào cũng cần ATP." },
  { cell: "animal", off: "bo-may-golgi", text: "Protein vẫn làm ra đều mà không gói nào ra khỏi tế bào. Bộ phận nào hỏng?", why: "Protein làm ra mà không được đóng gói thì không ra khỏi tế bào được." },
  { cell: "animal", off: "lysosome", text: "Rác và bào quan cũ chất đống trong tế bào. Bộ phận nào hỏng?", why: "Enzyme trong lysosome phân huỷ bào quan già, hỏng; thiếu nó thì rác dồn lại." },
  { cell: "plant", off: "ti-the", text: "Nắng đủ, đường làm ra nhiều, mà tế bào lá vẫn kiệt sức. Bộ phận nào hỏng?", why: "Lục lạp làm ra đường, nhưng phải có ti thể mới lấy được năng lượng trong đường để tạo ATP." },
];
export const caseOf = s => (s.ward > 0 ? CASES[s.ward - 1] : null);
export const isCured = (s, i = s.ward) => i > 0 && !!(s.cured & (1 << (i - 1)));
export const cellNow = s => caseOf(s)?.cell ?? s.cell;
/** The part that is not working at the moment, "" if none. */
export const offNow = s => (s.ward > 0 ? (isCured(s) ? "" : caseOf(s).off) : s.off);

/** Why a suspect cannot be the broken part: it would have left other signs. */
export function refute(i, part) {
  const { cell, off } = CASES[i - 1], here = signs(cell, off), would = signs(cell, part);
  const g = GAUGES_OF[cell].find(k => here[k] !== would[k]);
  if (!g) return "";
  const must = would[g] === "ok" ? "vẫn tốt" : `phải ${LEVEL_WORD[would[g]]}`;
  const now = here[g] === "ok" ? "vẫn tốt" : here[g] === "stop" ? "đã ngừng" : would[g] === "ok" ? "lại yếu" : "chỉ yếu";
  return `Không phải: nếu ${midName(part)} hỏng thì “${GAUGES[g].name}” ${must}, mà kim ở đây ${now}.`;
}
/** Replace a suspected part. */
export function replace(s, part) {
  const c = caseOf(s);
  if (!c || isCured(s) || !switches(c.cell).includes(part)) return null;
  s.tries += 1;
  if (part !== c.off) return { ok: false, text: refute(s.ward, part) };
  s.cured |= 1 << (s.ward - 1);
  s.pick = "";
  return { ok: true, text: `Đúng, ${midName(part)} hỏng! ${c.why} Đã thay cái mới.`, tries: s.tries };
}
export function openCase(s, i) {
  s.ward = clamp(Math.round(i) || 0, 0, CASES.length);
  s.pick = ""; s.off = ""; s.guessGauge = "none"; s.tries = 0;
}
/** Switch a part off in the healthy cell (one at a time); "" switches everything back on. */
export function switchOff(s, part) {
  if (s.ward > 0) return false;
  if (part && !switches(s.cell).includes(part)) return false;
  s.off = part;
  return true;
}

// ---------- 3. build a cell ----------
const NO_MEMBRANE_BOUND = "Vi khuẩn không có bào quan nào có màng bao bọc.";
export const REJECT = {
  prokaryote: {
    nhan: "Vi khuẩn không có nhân: DNA nằm thẳng trong tế bào chất, gọi là vùng nhân.",
    "ti-the": `${NO_MEMBRANE_BOUND} Việc lấy năng lượng do màng sinh chất và tế bào chất lo.`,
    "luc-lap": `${NO_MEMBRANE_BOUND} Lục lạp chỉ có ở tế bào thực vật.`,
    "khong-bao": `${NO_MEMBRANE_BOUND} Không bào lớn là của tế bào thực vật.`,
    "luoi-noi-chat": `${NO_MEMBRANE_BOUND} Ribosome của nó nằm tự do trong tế bào chất.`,
    "bo-may-golgi": `${NO_MEMBRANE_BOUND} Protein không đi qua bộ máy Golgi.`,
    lysosome: `${NO_MEMBRANE_BOUND} Lysosome cũng là túi có màng.`,
    "trung-the": "Trung thể là của tế bào động vật. Vi khuẩn chia đôi mà không cần thoi phân bào.",
  },
  animal: {
    "thanh-te-bao": "Tế bào động vật không có thành: lớp ngoài cùng là màng, nên tế bào mềm và đổi hình được.",
    "luc-lap": "Động vật không quang hợp: lấy đường từ thức ăn nên không có lục lạp.",
    "khong-bao": "Không bào trung tâm lớn chỉ có ở tế bào thực vật. Tế bào động vật nếu có không bào thì rất nhỏ.",
    "vung-nhan": "Tế bào này có nhân hẳn hoi, có màng bao bọc. Vùng nhân là của vi khuẩn.",
    plasmid: "Plasmid là vòng DNA nhỏ của vi khuẩn. DNA của tế bào động vật nằm chủ yếu trong nhân.",
    roi: "Tế bào động vật điển hình không có roi. Có ngoại lệ: tinh trùng bơi bằng roi.",
  },
  plant: {
    "vung-nhan": "Tế bào này có nhân hẳn hoi, có màng bao bọc. Vùng nhân là của vi khuẩn.",
    plasmid: "Plasmid là vòng DNA nhỏ của vi khuẩn, không vẽ trong tế bào thực vật.",
    roi: "Tế bào thực vật điển hình không có roi và không tự bơi đi được.",
    lysosome: "Theo sách giáo khoa, lysosome là của tế bào động vật. Ở thực vật, không bào làm việc tương tự.",
    "trung-the": "Trung thể có ở tế bào động vật. Tế bào thực vật vẫn phân chia được mà không cần trung thể.",
  },
};
export const needed = (cell, level = "full") => partsAt(level).filter(id => has(cell, id));
const pbit = id => 1 << IDS.indexOf(id);
export const placed = (s, cell = s.build) => needed(cell, s.level).filter(id => s.placed[CELLS[cell].index] & pbit(id));
export const isBuilt = (s, cell = s.build) => placed(s, cell).length === needed(cell, s.level).length;
/** Put a part into the cell being built. */
export function place(s, id) {
  if (!partsAt(s.level).includes(id)) return null;
  const cell = s.build;
  if (!has(cell, id)) {
    s.slips[CELLS[cell].index] += 1;
    return { ok: false, text: REJECT[cell][id] };
  }
  if (placed(s).includes(id)) return { ok: false, again: true, text: `${nameOf(id, s.level)} đã lắp rồi.` };
  s.placed[CELLS[cell].index] |= pbit(id);
  const o = ORGANELLES[id];
  return { ok: true, done: isBuilt(s), text: `${nameOf(id, s.level)}. ${o.tip}` };
}
export function takeApart(s, cell = s.build) {
  s.placed[CELLS[cell].index] = 0;
  s.slips[CELLS[cell].index] = 0;
}
export const BUILD_ASK = {
  prokaryote: { i: 0, text: "Vi khuẩn không có nhân. Vậy nó có DNA không?", opts: [["yes", "Có DNA"], ["no", "Không có DNA"]], answer: "yes", id: "vung-nhan" },
  animal: { i: 1, text: "Tế bào động vật có thành tế bào không?", opts: [["yes", "Có thành"], ["no", "Không có thành"]], answer: "no", id: "thanh-te-bao" },
  plant: { i: 2, text: "Tế bào thực vật đã có lục lạp. Nó có cần ti thể nữa không?", opts: [["yes", "Vẫn cần ti thể"], ["no", "Không cần"]], answer: "yes", id: "ti-the" },
};
export const FLAT_ASK = { text: "Hình trên lam kính trông phẳng. Tế bào thật thì sao?", opts: [["flat", "Dẹt như tờ giấy"], ["solid", "Là một khối có bề dày"]], answer: "solid" };
export const TURN = 62; // degrees either way

/** Depth of the body at right angles to the slide (half of it). */
export const bodyDepth = body => (body.kind === "ellipse" || body.r === body.b ? body.b : body.b * 0.8);
/** Where point (x, y, z) of a cell is seen after turning it about its vertical axis; z points at the viewer. */
export function turned(body, x, y, z, degrees) {
  const t = (degrees * Math.PI) / 180, dx = x - body.cx;
  return { x: body.cx + dx * Math.cos(t) + z * Math.sin(t), y, z: z * Math.cos(t) - dx * Math.sin(t) };
}
/** Half width of the outline after the turn. */
export function turnedHalf(body, degrees) {
  const t = (degrees * Math.PI) / 180, c = Math.abs(Math.cos(t)), n = Math.abs(Math.sin(t)), z = bodyDepth(body);
  if (body.kind === "ellipse") return Math.hypot(body.a * c, z * n);
  if (body.r === body.b) return (body.a - body.b) * c + body.b; // a rod with round ends
  return body.a * c + z * n; // a box
}
/** A depth for every copy of a part, always inside the body. The big central ones sit in the middle. */
export function depthOf(map, id, i) {
  const { body, parts } = LAYOUT[map], p = parts.find(q => q[0] === id)?.[1][i];
  if (!p || id === "khong-bao" || id === "nhan" || id === "vung-nhan" || id === "roi") return 0;
  const room = body.kind === "ellipse" ? Math.sqrt(Math.max(0, 1 - ((p.x - body.cx) / body.a) ** 2 - ((p.y - body.cy) / body.b) ** 2))
    : body.r === body.b ? Math.sqrt(Math.max(0, 1 - ((p.y - body.cy) / body.b) ** 2)) : 1;
  const sway = [0.72, -0.72, 0.4, -0.45, 0.62, -0.6][(i + IDS.indexOf(id)) % 6];
  return bodyDepth(body) * 0.8 * room * sway;
}

// ---------- 4. real sizes ----------
// micrometres; [length, width]. One typical value from inside each usual range.
export const SIZE = {
  bacterium: { l: 2, w: 1, name: "Vi khuẩn E. coli", range: "vi khuẩn: khoảng 1–5 µm" },
  mito: { l: 2.5, w: 0.8, name: "Ti thể", range: "dài 1–10 µm, rộng 0,5–1 µm" },
  chloroplast: { l: 5, w: 2.5, name: "Lục lạp", range: "khoảng 5 µm" },
  nucleus: { l: 6, w: 6, name: "Nhân", range: "5–10 µm" },
  ribosome: { l: 0.025, w: 0.025, name: "Ribosome", range: "20–30 nm" },
  virus: { l: 0.1, w: 0.1, name: "Virus", range: "khoảng 0,1 µm" },
};
export const ANIMAL = { min: 10, max: 30, step: 2 };
export const PLANT = { min: 20, max: 100, step: 5 };
export const FIELD = { min: 1.3, max: 170 }; // width of the picture in µm
export const SPOT_AT = 4; // the picture must be narrower than this to make out a ribosome
export const GAP = 4; // µm between the plant cell and the animal cell

export const fieldOf = s => clamp(10 ** s.zoom, FIELD.min, FIELD.max);
/** How many bacteria, end to end, span the animal cell. */
export const rowNeed = s => Math.round(s.animal / SIZE.bacterium.l);
export const rowFull = s => s.row >= rowNeed(s);
/** Lay n more bacteria along the cell. Returns how many were laid. */
export function lay(s, n = 1) {
  const before = clamp(s.row, 0, rowNeed(s));
  s.row = clamp(before + n, 0, rowNeed(s));
  return s.row - before;
}
export const taskField = (s, task) => (task === 1 ? s.animal * 2.2 : task === 2 ? 9 : s.animal * 2.2);
/** Centre of the picture for a given width: the whole pair when far, the left rim of the animal cell when near. */
export function lookAt(s, field) {
  const D = s.animal, stops = [[2, -D / 2 + 0.4, -0.55], [9, -D / 2 + 2.4, -0.7], [2.2 * D, 0, 0], [Math.max(3.2 * D, 1.15 * (D + GAP + s.plant)), -(GAP + s.plant) / 2, 0]];
  if (field <= stops[0][0]) return { x: stops[0][1], y: stops[0][2] };
  for (let i = 1; i < stops.length; i++) {
    const [a, b] = [stops[i - 1], stops[i]];
    if (field <= b[0]) { const t = Math.log(field / a[0]) / Math.log(b[0] / a[0]); return { x: a[1] + (b[1] - a[1]) * t, y: a[2] + (b[2] - a[2]) * t }; }
  }
  return { x: stops.at(-1)[1], y: stops.at(-1)[2] };
}
/** How large a ribosome would be if the animal cell were a football pitch 100 m long, in cm. */
export const pitchCm = s => (SIZE.ribosome.l / s.animal) * 100 * 100;
export const timesSmaller = s => s.animal / SIZE.ribosome.l;
export const spot = s => { if (s.spotted || fieldOf(s) > SPOT_AT) return false; s.spotted = true; return true; };

export const ROW_ASK = { text: "Tế bào động vật này rộng 20 µm. Bao nhiêu con vi khuẩn nối đuôi nhau thì dài bằng nó?", opts: [["2", "2 con"], ["10", "10 con"], ["100", "100 con"]], answer: "10" };
export const MITO_ASK = { text: "Ti thể trong tế bào này so với con vi khuẩn thì thế nào?", opts: [["small", "Nhỏ hơn hẳn"], ["same", "Cỡ gần bằng nhau"], ["big", "To hơn hẳn"]], answer: "same" };
export const RIBO_ASK = { text: "Phóng tế bào to bằng sân bóng dài 100 m thì ribosome chỉ to bằng:", opts: [["fruit", "Quả bưởi"], ["car", "Ô tô"], ["house", "Toà nhà"]], answer: "fruit" };

// ---------- missions and state ----------
export const JOBS = ["dive", "fix", "build", "scale"];
export const jobDone = (s, job) => ({
  dive: s.solved === 15,
  fix: s.cured === 15,
  build: KINDS.every(kind => isBuilt(s, kind)),
  scale: rowFull(s) && s.matched && s.spotted,
})[job];

/** A question waiting for a guess before the tools of a job work; null when there is none. */
export function pending(s) {
  if (s.job === "build") {
    const ask = BUILD_ASK[s.build];
    if (!isBuilt(s)) return s.guessBuild[ask.i] === "none" ? { key: "guessBuild", ...ask } : null;
    return s.guessFlat === "none" ? { key: "guessFlat", ...FLAT_ASK } : null;
  }
  if (s.job === "scale") {
    if (s.task === 1 && s.guessRow === "none" && !rowFull(s)) return { key: "guessRow", ...ROW_ASK };
    if (s.task === 2 && s.guessMito === "none" && !s.matched) return { key: "guessMito", ...MITO_ASK };
    if (s.task === 3 && s.guessRibo === "none" && !s.spotted) return { key: "guessRibo", ...RIBO_ASK };
  }
  return null;
}

export const SUBS = ["coral", "mint", "violet"];
export function initialState() {
  const s = {
    job: "dive", level: "full", paint: "coral",
    slide: 0, guesses: ["none", "none", "none", "none"], clues: [0, 0, 0, 0], solved: 0, look: "te-bao-chat", x: 0, y: 0,
    cell: "animal", off: "", guessGauge: "none", ward: 0, pick: "", cured: 0, tries: 0,
    build: "plant", placed: [0, 0, 0], slips: [0, 0, 0], guessBuild: ["none", "none", "none"], guessFlat: "none", other: "none", turn: 0,
    task: 1, animal: 20, plant: 50, zoom: Math.log10(44), row: 0, matched: false, spotted: false, guessRow: "none", guessMito: "none", guessRibo: "none",
  };
  s.clues[0] = bit("te-bao-chat");
  [s.x, s.y] = SLIDES[0].start;
  return s;
}

/** Host state is untrusted: keep only values the sim itself could have produced. */
export function sanitize(raw, base = initialState()) {
  const s = { ...base };
  const arr = v => (Array.isArray(v) ? v : []);
  const int = (v, hi, or = 0) => Math.round(num(v, 0, hi, or));
  s.job = one(raw.job, JOBS, base.job);
  s.level = one(raw.level, LEVELS, base.level);
  s.paint = one(raw.paint, SUBS, base.paint);
  s.slide = int(raw.slide, SLIDES.length - 1);
  s.guesses = SLIDES.map((_, i) => one(arr(raw.guesses)[i], KINDS, "none"));
  s.clues = SLIDES.map((_, i) => cluesOf(i).reduce((m, id) => m | (int(arr(raw.clues)[i], 0xffff) & bit(id)), 0));
  s.solved = int(raw.solved, 15);
  s.x = num(raw.x, WORLD.x0, WORLD.x1, SLIDES[s.slide].start[0]);
  s.y = num(raw.y, WORLD.y0, WORLD.y1, SLIDES[s.slide].start[1]);
  s.look = one(raw.look, found(s), "");
  s.cell = one(raw.cell, EUKARYOTES, base.cell);
  s.ward = int(raw.ward, CASES.length);
  s.cured = int(raw.cured, 15);
  s.tries = int(raw.tries, 999);
  s.off = s.ward ? "" : one(raw.off, switches(s.cell), "");
  s.guessGauge = one(raw.guessGauge, [...GAUGES_OF[s.cell], NOTHING], "none");
  s.pick = one(raw.pick, switches(cellNow(s)), "");
  s.build = one(raw.build, KINDS, base.build);
  s.placed = KINDS.map((kind, i) => present(kind).reduce((m, id) => m | (int(arr(raw.placed)[i], 0x7fff) & pbit(id)), 0));
  s.slips = KINDS.map((_, i) => int(arr(raw.slips)[i], 999));
  s.guessBuild = KINDS.map((_, i) => one(arr(raw.guessBuild)[i], ["yes", "no"], "none"));
  s.guessFlat = one(raw.guessFlat, ["flat", "solid"], "none");
  s.other = one(raw.other, KINDS.filter(k => k !== s.build), "none");
  s.turn = num(raw.turn, -TURN, TURN, 0);
  s.task = clamp(int(raw.task, 3, 1), 1, 3);
  s.animal = clamp(Math.round(num(raw.animal, ANIMAL.min, ANIMAL.max, base.animal) / 2) * 2, ANIMAL.min, ANIMAL.max);
  s.plant = clamp(Math.round(num(raw.plant, PLANT.min, PLANT.max, base.plant) / 5) * 5, PLANT.min, PLANT.max);
  s.zoom = num(raw.zoom, Math.log10(FIELD.min), Math.log10(FIELD.max), base.zoom);
  s.row = Math.min(int(raw.row, 99), rowNeed(s));
  s.matched = raw.matched === true;
  s.spotted = raw.spotted === true;
  s.guessRow = one(raw.guessRow, ROW_ASK.opts.map(o => o[0]), "none");
  if (s.guessRow === "none") { s.row = 0; s.animal = base.animal; } // nothing is laid before the guess, and the question speaks of a 20 µm cell
  s.guessMito = one(raw.guessMito, MITO_ASK.opts.map(o => o[0]), "none");
  s.guessRibo = one(raw.guessRibo, RIBO_ASK.opts.map(o => o[0]), "none");
  return s;
}
