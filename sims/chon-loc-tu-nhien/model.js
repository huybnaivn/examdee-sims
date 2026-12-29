// Natural selection as six jobs done by hand. Pure logic: no DOM, no drawing.
//
// One question runs through all of them: how can a population change although no single animal ever changes?
//
// The learner's actions of the current step are kept as a short log. Everything on screen follows from (job, step, seed, log),
// so a saved state is restored by playing the log again: a forged state can only ever become a state that can really be reached.
//
// Inheritance, simplified on purpose and said on screen:
//   mice      a survivor has young of its own coat colour (one gene, no mixing); only job 3 step 2 has mutation
//   cabbages  size is set by many genes: a seedling is near the mean of its two parents, plus or minus a random difference
//   bacteria  they divide in two; a daughter is like its mother
// Nothing in here ever changes the colour of a living mouse: only which mice are left, and who their young are.

export const JOBS = {
  1: { name: "Em là cú", grade: "Lớp 9", steps: 2 },
  2: { name: "Ai đã đổi màu?", grade: "Lớp 9", steps: 2 },
  3: { name: "Khi đất đổi màu", grade: "Lớp 9 và 12", steps: 2 },
  4: { name: "Viên kháng sinh", grade: "Lớp 9 và 12", steps: 3 },
  5: { name: "Vườn cải ba làng", grade: "Lớp 9 và 12", steps: 2 },
  6: { name: "May rủi hay chọn lọc?", grade: "Lớp 12", steps: 2 },
};
export const JOB_IDS = [1, 2, 3, 4, 5, 6];
export const PAPERS = { diep: "Giấy điệp trắng ngà", dieu: "Giấy hồng điều", hoe: "Giấy vàng hoè", cham: "Giấy xanh chàm nhạt" };
export const COAT = { L: "sáng", D: "sẫm" };
export const VILLAGES = [
  { want: "Làng Đông: thân thật to", part: "thân", veg: "su hào" },
  { want: "Làng Đoài: búp lá thật to", part: "búp", veg: "cải bắp" },
  { want: "Làng Nam: cụm hoa thật to", part: "cụm hoa", veg: "súp lơ" },
];
export const REGIONS = ["X", "Y", "Z"];

// ---------- the numbers of the model (all illustrative) ----------
export const HERD = 12, MEAL = 6, NIGHTS = 3; // job 1: mice on the field, mice the owl eats per night, nights
export const TREE = 8, TREE_ROWS = 4, PEEKS = 3; // job 2
export const ROOM = 8, SAND_GENS = 5; // job 3: the ground on each side feeds 8 mice
export const RISK = { plain: 0.65, hidden: 0.25 }; // job 3: chance of being caught in a night, off colour or matching
export const NOTICE = { plain: 5, hidden: 1 }; // how readily the owl notices a mouse first, off colour or matching
export const LITTER = 100, MUTANT = 0.05, ROUNDS = 3, MAX_ROUNDS = 8; // job 3 step 2
export const COLONIES = 20, RESISTANT = 3; // job 4
export const EASY_LEFT = 0.3, HARD_LEFT = 0.85, THROAT = 40, COURSE = 7, WELL = 3; // job 4: share that survives one day of the drug
export const BED = 8, GOAL_SIZE = 7.5, MAX_SEASONS = 12, WILD_SEASONS = 3, RABBIT_MEAL = 4, DROP = 1.2; // job 5
export const ISLANDS = 5, ISLAND = 10, DRIFT_GENS = 15, REGION_GENS = 10, OWL_EDGE = 1.5, MIN_ISLES = 3, MAX_ISLES = 6; // job 6

const whole = (v, lo, hi, or) => (Number.isInteger(v) && v >= lo && v <= hi ? v : or);
/** Vietnamese decimal comma, at most one decimal. */
export const vn = v => String(Math.round(v * 10) / 10).replace(".", ",").replace("-", "−");
export const pct = (part, all) => (all ? Math.round((100 * part) / all) : 0);

// ---------- chance: one mulberry32 stream per step, started from the seed ----------
export function roll(m) {
  let a = (m.r = ((m.r >>> 0) + 0x6d2b79f5) >>> 0);
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}
export const nextSeed = seed => ((Math.imul(seed >>> 0, 1664525) + 1013904223) >>> 0) || 1;
function shuffle(m, list) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(roll(m) * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
/** Index into `weights`, drawn in proportion to them. */
export function drawOne(m, weights) {
  let x = roll(m) * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) if ((x -= weights[i]) < 0) return i;
  return weights.findLastIndex(w => w > 0);
}
const hidden = (coat, ground) => (coat === "D") === (ground === "lava");
const count = (list, c) => list.filter(q => (q.c ?? q) === c && !q.out).length;

// ---------- biology ----------
/** The mouse the owl notices first: any living one can be it, one that stands out five times as readily. */
export function spotted(m, herd, ground) {
  return drawOne(m, herd.map(q => (q.out ? 0 : hidden(q.c, ground) ? NOTICE.hidden : NOTICE.plain)));
}
/** Two young of its own colour from every survivor, in random places. */
const litter = (m, herd) => shuffle(m, herd.filter(q => !q.out).flatMap(q => [{ c: q.c }, { c: q.c }]));
/** One night and one litter for a herd given as a list of coats. The ground feeds only `room` of the young. */
export function season(m, coats, ground, room = ROOM, gone = []) {
  const left = coats.filter((c, i) => roll(m) >= (hidden(c, ground) ? RISK.hidden : RISK.plain) || !gone.push(i));
  return shuffle(m, left.flatMap(c => [c, c])).slice(0, room);
}
/** One day with the drug. White cells help from day 4 on. */
export function drugDay(easy, hard, day) {
  let e = Math.round(easy * EASY_LEFT), h = Math.round(hard * HARD_LEFT);
  if (day > WELL) { if (e > h) e--; else if (h) h--; }
  return [e, h];
}
/** One day without it: every one divides in two, white cells take one, the throat has room for 40. */
export function restDay(easy, hard, day) {
  let e = easy * 2, h = hard * 2;
  if (day > WELL) { if (e > h) e--; else if (h) h--; }
  if (e + h > THROAT) { h = Math.round((h * THROAT) / (e + h)); e = THROAT - h; }
  return [e, h];
}
const SPREAD = [-2, -1, -1, 0, 0, 0, 1, 1, 2]; // how far a seedling lies from the mean of its parents
export function seedling(m, a, b) {
  return a.map((v, t) => {
    const mid = (v + b[t]) / 2, base = Number.isInteger(mid) ? mid : roll(m) < 0.5 ? Math.floor(mid) : Math.ceil(mid);
    return Math.min(10, Math.max(0, base + SPREAD[Math.floor(roll(m) * SPREAD.length)]));
  });
}
export const mean = (beds, part) => beds.reduce((a, q) => a + q.v[part], 0) / (beds.length || 1);
const biggest = (beds, part) => beds.map((q, i) => [q.v[part], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(q => q[1]);
/** A small island: every young mouse has a random mother; with an owl, dark mothers count OWL_EDGE times. */
export function islandGen(m, dark, n, edge = 1) {
  const p = (dark * edge) / (dark * edge + n - dark);
  let d = 0;
  for (let i = 0; i < n; i++) if (roll(m) < p) d++;
  return d;
}
/** Is the difference of two counts of the size that chance alone gives? (about two standard deviations) */
export const byChance = (a, b) => Math.abs(a - b) <= 2 * Math.sqrt(a + b);

// ---------- the steps ----------
const herdOf = (m, L, D) => shuffle(m, [...Array(L).fill("L"), ...Array(D).fill("D")]).map(c => ({ c }));
const plural = { L: "con sáng", D: "con sẫm" };
const list = (l, d) => `${l} sáng, ${d} sẫm`;
const none = (n, what) => (n ? `còn ${n} ${what}` : `không còn ${what} nào`);

/** Hunting by hand, shared by both steps of job 1. */
const HUNT = {
  actions(s, m) {
    if (m.dead) return [again("Cho đàn làm lại từ đầu")];
    if (m.dawn) return [{ id: "breed", label: "Cho chuột sinh con", primary: true }];
    const a = [{ id: "owl", label: "Để cú tự bắt con nó thấy trước", short: "Cú tự bắt 1 con", primary: true }];
    for (const c of ["L", "D"]) if (count(m.herd, c)) a.push({ id: c, label: `Bắt một con lông ${COAT[c]}`, panel: true });
    return a;
  },
  resolve(s, m, id) {
    if (m.dawn || m.dead) return id;
    if (id === "owl") return `c${spotted(m, m.herd, m.ground)}`;
    if (id === "L" || id === "D") { const i = m.herd.findIndex(q => q.c === id && !q.out); return i < 0 ? id : `c${i}`; }
    return id;
  },
  can: (s, m, id) => !m.dawn && !m.dead && /^c\d{1,2}$/.test(id) && !!m.herd[+id.slice(1)] && !m.herd[+id.slice(1)].out,
};
const again = label => ({ id: "again", label, primary: true });

const STEPS = {
  "1.0": {
    ask: "Em là cú. Trên bãi đá đen có 12 con chuột: 10 con lông sáng, 2 con lông sẫm. Sau ba đêm em săn và ba lứa chuột con, đàn sẽ thế nào?",
    guess: ["Vẫn 2 con sẫm", "Nhiều con sẫm hơn", "Không còn con sẫm"],
    right: 2,
    setup: m => ({ ground: "lava", herd: herdOf(m, 10, 2), night: 1, nights: [{ L: 0, D: 0 }], dawn: false, dead: false, hist: [[10, 2]] }),
    ...HUNT,
    do(s, m, id, out) {
      if (id === "breed") {
        m.herd = litter(m, m.herd); m.dawn = false;
        const L = count(m.herd, "L"), D = count(m.herd, "D");
        m.hist.push([L, D]);
        out.push(["generation", { generation: m.hist.length, dark: D, light: L }, "result"]);
        if (!D) m.dead = "lost";
        else if (!L || m.night === NIGHTS) { if (D > 2) return true; m.dead = "same"; }
        else { m.night++; m.nights.push({ L: 0, D: 0 }); }
        return false;
      }
      catchOne(m, +id.slice(1), out);
      return false;
    },
    say(s, m) {
      const n = m.nights.at(-1), k = n.L + n.D, L = count(m.herd, "L"), D = count(m.herd, "D");
      if (s.judged) return `Từ 2 con sẫm nay có ${D}, từ 10 con sáng nay ${none(L, "con")}. Trên đá đen, con sáng lộ rõ nên dễ bị bắt; con sẫm sống sót và sinh sản nhiều hơn. Đó là chọn lọc tự nhiên.`;
      if (m.dead === "lost") return "Cả hai con sẫm đều đã bị bắt nên lứa này toàn lông sáng, các lứa sau cũng vậy. Không còn biến dị về màu lông thì chọn lọc không còn gì để chọn. Cho đàn làm lại nhé.";
      if (m.dead) return "Sau ba đêm vẫn 2 con sẫm như lúc đầu: lần này con sẫm chưa sống sót tốt hơn con sáng. Săn lại nhé: thật nhanh, thấy con nào trước thì bắt con đó.";
      if (m.dawn) return `Trời sáng. Đêm qua cú bắt ${list(n.L, n.D)}. Sáu con sống sót (${list(L, D)}) sẽ sinh con: mỗi con sinh 2 chuột con cùng màu với nó.`;
      if (k) return `Đêm ${m.night}: được ${k} con rồi, còn ${MEAL - k} con nữa. Cứ thấy con nào trước thì bắt con đó.`;
      return m.night === 1 ? "Đêm 1. Cú cần 6 con mới no. Thấy con nào trước thì chạm con đó, càng nhanh càng tốt!" : `Lứa mới có 12 con: ${list(L, D)}. Đêm ${m.night}, săn tiếp 6 con nữa nào.`;
    },
    foot: ["Đơn giản hoá: chuột sống sót sinh 2 con cùng màu với nó rồi già và chết. Số liệu minh hoạ.", "Đơn giản hoá: chuột con cùng màu với mẹ"],
  },
  "1.1": {
    ask: "Gió thổi cát vàng phủ kín đá đen. Đàn bây giờ có 6 con sáng, 6 con sẫm. Vẫn em đi săn: đêm nay con nào dễ bị bắt hơn?",
    guess: ["Con lông sáng", "Con lông sẫm", "Con yếu nhất đàn"],
    right: 2,
    setup: m => ({ ground: "sand", herd: herdOf(m, 6, 6), night: 1, nights: [{ L: 0, D: 0 }], dawn: false, dead: false, hist: [[6, 6]] }),
    ...HUNT,
    actions: (s, m) => (m.dead ? [again("Săn lại một đêm")] : HUNT.actions(s, m)),
    do(s, m, id, out) {
      catchOne(m, +id.slice(1), out);
      if (!m.dawn) return false;
      if (m.nights[0].D > m.nights[0].L) return true;
      m.dead = "same";
      return false;
    },
    say(s, m) {
      const n = m.nights[0], k = n.L + n.D;
      if (s.judged) return `Đêm nay em bắt ${list(n.L, n.D)}. ${s.guess === 3 ? "Khoẻ hay yếu, con nào lộ màu thì bị thấy trước. " : ""}Chỉ mặt đất đổi mà màu có lợi trên đá đen lại thành bất lợi trên cát: không có màu nào tốt nhất ở mọi nơi.`;
      if (m.dead) return `Đêm nay em bắt ${list(n.L, n.D)}, chưa nghiêng về con sẫm. Săn lại nhé: thật nhanh, thấy con nào trước bắt con đó, hoặc để cú tự bắt.`;
      return k ? `Được ${k} con rồi, còn ${MEAL - k} con nữa.` : "Bãi cát sáng dưới trăng. Cú cần 6 con mới no: thấy con nào trước thì chạm con đó!";
    },
    foot: ["Trong mô hình, cú bắt bằng mắt nên màu lông là điều quyết định. Số liệu minh hoạ.", "Cú trong mô hình bắt bằng mắt"],
  },
  "2.0": {
    ask: "Trên đá đen, sau vài lứa thì đàn chuột thường sẫm đi. Theo em, chuyện gì xảy ra với từng con chuột trong đàn?",
    guess: ["Mỗi con sẫm dần để dễ trốn", "Không con nào đổi màu", "Vài con khôn thì đổi được màu"],
    right: 2,
    setup: m => ({ rows: [herdOf(m, TREE - 2, 2)], seen: [], look: "", wrong: 0, dead: false }),
    actions(s, m) {
      if (m.dead) return [again("Cho đàn làm lại từ lứa 1")];
      if (m.rows.length < TREE_ROWS) return [{ id: "grow", label: "Cho qua một thế hệ", primary: true }];
      const peek = { id: "peek", label: "Xem một con chuột khác", primary: m.seen.length < PEEKS, panel: true };
      if (m.seen.length < PEEKS) return [peek];
      return [
        { id: "k1", label: "Màu lông của từng con", group: "answer" }, { id: "k2", label: "Tỉ lệ con sẫm trong đàn", group: "answer" }, { id: "k3", label: "Cách con thừa hưởng màu của mẹ", group: "answer" },
        ...(m.seen.length < TREE * TREE_ROWS ? [peek] : []),
      ];
    },
    resolve(s, m, id) {
      if (id !== "peek") return id;
      for (let k = 0; k < TREE; k++) for (const r of [3, 0, 2, 1]) { const q = `${r}${(k * 3 + r) % TREE}`; if (m.rows[r]?.[+q[1]] && !m.seen.includes(q)) return `p${q}`; }
      return id;
    },
    can: (s, m, id) => m.rows.length === TREE_ROWS && !m.dead && /^p[0-3][0-7]$/.test(id),
    quiet: (s, m, id) => id[0] === "p" && m.seen.includes(id.slice(1)),
    do(s, m, id, out) {
      if (id === "grow") {
        const row = m.rows.at(-1);
        for (let k = 0; k < TREE / 2; k++) row[spotted(m, row, "lava")].out = true;
        m.rows.push(row.flatMap((q, i) => (q.out ? [] : [{ c: q.c, mom: i }, { c: q.c, mom: i }])));
        const L = count(m.rows.at(-1), "L"), D = TREE - L;
        out.push(["generation", { generation: m.rows.length, dark: D, light: L }, "result"]);
        if (!D) m.dead = "lost"; else if (m.rows.length === TREE_ROWS && D <= 2) m.dead = "same";
        return false;
      }
      if (id[0] === "p") {
        m.look = id.slice(1); m.wrong = 0;
        if (!m.seen.includes(m.look)) { m.seen.push(m.look); out.push(["mouse-inspected", { generation: +m.look[0] + 1, seen: m.seen.length }, "action"]); }
        return false;
      }
      if (id === "k2") { m.wrong = 0; return true; }
      m.wrong = +id[1];
      return false;
    },
    say(s, m) {
      const last = m.rows.at(-1), D = all(last, "D"), L = TREE - D, r = m.rows.length;
      if (s.judged) return `Không con nào đổi màu, chỉ có đàn đổi: từ 2/8 thành ${D}/8 con sẫm. Con bị bắt không để lại con, mà con sáng bị bắt nhiều hơn. Từng cá thể không tiến hoá, chỉ quần thể tiến hoá.`;
      if (m.dead === "lost") return "Lần này những con sẫm đều bị bắt: con có màu lợi vẫn có thể gặp rủi. Từ giờ đàn toàn lông sáng. Cho đàn làm lại từ lứa 1 nhé.";
      if (m.dead) return `Lần này lứa 4 chỉ có ${D} con sẫm, đàn chưa sẫm đi: may rủi cũng góp phần. Cho đàn làm lại từ lứa 1 nhé.`;
      if (r === 1) return "Đây là cây gia đình của đàn. Hàng trên cùng là lứa 1: 6 sáng, 2 sẫm. Cho cú săn một đêm rồi xem lứa sau.";
      if (r < TREE_ROWS) return `Lứa ${r}: ${list(L, D)}. Con bị cú bắt (dấu ×) không có nhánh đi tiếp. Mỗi con sống sót có 2 con.`;
      if (m.wrong === 1) return "Em vừa xem đấy: từng con giữ nguyên màu từ lúc sinh ra. Thử đếm con sẫm ở hàng trên cùng rồi ở hàng dưới cùng.";
      if (m.wrong === 3) return "Lứa nào cũng thế, chuột con cùng màu với mẹ. Thử đếm con sẫm ở hàng trên cùng rồi ở hàng dưới cùng.";
      const q = m.look && m.rows[+m.look[0]][+m.look[1]], one = q && `Con này sinh ra lông ${COAT[q.c]}, cuối đời vẫn lông ${COAT[q.c]}.`;
      if (m.seen.length >= PEEKS) return `${one} Đã xem ${m.seen.length} con, chưa con nào đổi màu. Vậy từ lứa 1 đến lứa 4, cái gì đã đổi?`;
      if (q) return `${one}${q.mom != null ? ` Mẹ nó cũng lông ${COAT[q.c]}.` : ""} Xem thêm ${PEEKS - m.seen.length} con nữa.`;
      return `Lứa 4: ${list(L, D)}. Giờ em làm thám tử: tìm con chuột đã đổi màu trong đời nó. Chạm một con để xem nó lúc mới sinh và lúc cuối đời.`;
    },
    foot: ["Đơn giản hoá: chuột sống sót sinh 2 con cùng màu với nó. Mỗi lứa cú bắt 4 con. Số liệu minh hoạ.", "Đơn giản hoá: mỗi con sống sót sinh 2 con"],
  },
  "2.1": {
    ask: "Một con lông sáng đứng giữa bãi đá đen. Nếu em bôi than đen lên lưng nó, nó sống sót rồi sinh 4 con, thì chuột con có màu gì?",
    guess: ["Sẫm như than", "Sáng", "Nửa sáng nửa sẫm"],
    right: 2,
    setup: () => ({ stage: 0 }),
    actions: (s, m) => [[{ id: "coal", label: "Bôi than lên lưng chuột", primary: true }], [{ id: "night", label: "Đợi qua một đêm", primary: true }], [{ id: "nest", label: "Mở ổ xem chuột con", primary: true }]][m.stage] ?? [],
    do(s, m, id, out) {
      m.stage = ["coal", "night", "nest"].indexOf(id) + 1;
      if (id === "coal") out.push(["charcoal-applied", {}, "action"]);
      return m.stage === 3;
    },
    say: (s, m) => [
      "Kéo thỏi than lên lưng chuột để bôi.",
      "Trông nó đen như đá rồi. Đợi qua một đêm xem cú có thấy nó không.",
      "Cú bay qua mà không thấy nó. Sáng ra trong ổ có 4 chuột con: mở ổ xem.",
      "Cả 4 chuột con đều lông sáng. Than chỉ dính ngoài lông, gene quy định màu lông vẫn như cũ, mà con nhận gene chứ không nhận than. Đặc điểm có được trong đời như thế không di truyền.",
    ][m.stage],
    foot: ["Hình minh hoạ. Than ở đây chỉ là lớp bột phủ ngoài lông.", "Hình minh hoạ"],
  },
  "3.0": {
    ask: "Hai đàn chuột trên đá đen. Đàn A có 5 con sẫm và 3 con sáng, đàn B cả 8 con đều sẫm. Nếu cát vàng phủ kín bãi, sau năm lứa đàn nào đông hơn?",
    guess: ["Đàn A", "Đàn B", "Như nhau, đàn nào cũng đổi sang sáng"],
    right: 1,
    setup: m => ({ sand: false, A: herdOf(m, 3, 5).map(q => q.c), B: Array(ROOM).fill("D"), gen: 1, hist: [[3, 5, 8]], goneA: [], goneB: [], dead: false }),
    actions(s, m) {
      if (m.dead) return [again("Cho cả hai đàn làm lại")];
      return [m.sand ? { id: "gen", label: "Cho qua một thế hệ", primary: true } : { id: "sand", label: "Phủ cát lên bãi đá", primary: true }];
    },
    do(s, m, id, out) {
      if (id === "sand") { m.sand = true; return false; }
      m.goneA = []; m.goneB = []; m.A = season(m, m.A, "sand", ROOM, m.goneA); m.B = season(m, m.B, "sand", ROOM, m.goneB); m.gen++;
      const L = count(m.A, "L"), D = count(m.A, "D");
      m.hist.push([L, D, m.B.length]);
      out.push(["generation", { generation: m.gen, dark: D, light: L, other: m.B.length }, "result"]);
      if (!L) m.dead = "lost";
      else if (m.gen === SAND_GENS + 1) { if (L > 3 && m.A.length > m.B.length) return true; m.dead = "close"; }
      return false;
    },
    say(s, m) {
      const L = count(m.A, "L"), a = m.A.length, b = m.B.length, B = b ? `còn ${b} con, vẫn toàn lông sẫm` : "không còn con nào";
      if (s.judged) return `Đàn A có ${a} con, ${L === a ? "đều sáng" : `trong đó ${L} con sáng`}. Đàn B ${B}. Trong đàn B con nào cũng như nhau nên chọn lọc không có gì để chọn: đất có đổi, chuột cũng không tự đổi màu theo.`;
      if (m.dead === "lost") return `Lần này đàn A mất hết con sáng: có màu lợi vẫn có thể gặp rủi. ${a ? "Đàn A cũng hết biến dị về màu như đàn B" : "Đàn A không còn con nào"}. Cho cả hai đàn làm lại nhé.`;
      if (m.dead) return `Đàn A có ${a} con (${L} sáng), đàn B ${b ? `có ${b} con` : "không còn con nào"}. Lần này may rủi làm lẫn kết quả. Một lần chạy chưa đủ để kết luận: cho cả hai đàn làm lại nhé.`;
      if (!m.sand) return "Kéo đụn cát phủ lên bãi đá.";
      if (m.gen === 1) return "Cát phủ kín rồi. Mỗi đêm cú bắt một số con, con lộ màu dễ bị bắt hơn. Đất mỗi bên chỉ nuôi được 8 con.";
      return `Lứa ${m.gen}: đàn A có ${a} con (${list(L, a - L)}), đàn B ${b ? `có ${b} con, đều sẫm` : "không còn con nào"}.`;
    },
    foot: ["Mỗi đêm con lộ màu bị bắt với xác suất 65 %, con trùng màu 25 %; đất mỗi bên nuôi được 8 con. Số liệu minh hoạ.", "Xác suất bị bắt: lộ màu 65 %, trùng màu 25 %"],
  },
  "3.1": {
    ask: "Trong đàn toàn lông sẫm, rất hiếm khi một chuột con sinh ra lông sáng do đột biến. Trên cát, lông sáng mới có lợi. Vậy chuột con sáng sinh ra ở đâu nhiều hơn?",
    guess: ["Trên cát, vì ở đó đang cần", "Trên đá đen", "Hai nơi xấp xỉ nhau"],
    right: 3,
    setup: () => ({ sand: [], lava: [] }),
    actions: (s, m) => ["sand", "lava"].filter(k => opens(m, k)).map(k => ({ id: k === "sand" ? "nS" : "nL", label: `Mở ổ trên ${k === "sand" ? "cát" : "đá đen"}: thêm 100 chuột con`, panel: true, primary: true })),
    do(s, m, id, out) {
      const k = id === "nS" ? "sand" : "lava", got = [];
      for (let i = 0; i < LITTER; i++) if (roll(m) < MUTANT) got.push(i);
      m[k].push(got);
      out.push(["nest-opened", { place: k === "sand" ? 1 : 2, births: m[k].length * LITTER, mutants: born(m, k) }, "result"]);
      const n = m.sand.length;
      return n === m.lava.length && n >= ROUNDS && (byChance(born(m, "sand"), born(m, "lava")) || n === MAX_ROUNDS);
    },
    say(s, m) {
      const a = born(m, "sand"), b = born(m, "lava"), n = m.sand.length, k = m.lava.length, d = Math.abs(a - b);
      if (s.judged) return `Trên cát ${a}/${n * LITTER}, trên đá đen ${b}/${k * LITTER}${d ? `: chênh ${d} con, ${byChance(a, b) ? "cỡ may rủi thôi" : "lần này may rủi chênh lớn hiếm thấy"}` : ": bằng nhau"}. Đột biến xuất hiện ngẫu nhiên, không phải vì con vật cần. Có lợi hay không chỉ quyết định nó có được giữ lại.`;
      if (!n && !k) return "Chạm vào từng ổ: mỗi lần mở là 100 chuột con mới sinh. Mở mỗi bên ít nhất 3 lần rồi so.";
      const of = (q, z) => (z ? `${q} trong ${z * LITTER} con` : "chưa mở ổ nào"), t = `Chuột con lông sáng: trên cát ${of(a, n)}, trên đá đen ${of(b, k)}.`;
      return n === k && n >= ROUNDS ? `${t} Chênh hơi nhiều, mở thêm mỗi bên 100 con nữa để chắc hơn.` : `${t} Mở mỗi bên ít nhất 3 lần.`;
    },
    foot: ["Tỉ lệ đột biến ở đây được phóng đại để dễ thấy: ngoài đời hiếm hơn rất nhiều.", "Tỉ lệ đột biến vẽ lớn hơn thật rất nhiều"],
  },
  "4.0": {
    ask: "Đĩa gốc có 20 cụm vi khuẩn chưa từng gặp thuốc. In chúng sang đĩa có kháng sinh thì vài cụm vẫn mọc. Những vi khuẩn kháng thuốc ấy từ đâu ra?",
    guess: ["Thuốc làm chúng thành kháng thuốc", "Đã có sẵn từ trước", "Chúng tự đổi để chống lại thuốc"],
    right: 2,
    setup: m => ({ tough: shuffle(m, [...Array(COLONIES).keys()]).slice(0, RESISTANT).sort((a, b) => a - b), plates: [false, false], tested: [] }),
    actions(s, m) {
      const a = [0, 1].filter(i => !m.plates[i]).map(i => ({ id: `s${i + 1}`, label: `In sang đĩa thuốc ${i + 1}`, short: `In sang đĩa ${i + 1}`, primary: true }));
      if (a.length) return a;
      const free = [...Array(COLONIES).keys()].filter(i => !m.tested.includes(i));
      return [{ id: "same", label: "Thử một cụm ở chỗ đã mọc trên hai đĩa thuốc", panel: true }, ...(free.some(i => !m.tough.includes(i)) ? [{ id: "other", label: "Thử một cụm ở chỗ khác", panel: true }] : [])];
    },
    resolve(s, m, id) {
      if (!m.plates.every(Boolean) || (id !== "same" && id !== "other")) return id;
      const i = [...Array(COLONIES).keys()].find(q => !m.tested.includes(q) && m.tough.includes(q) === (id === "same"));
      return i == null ? id : `p${i}`;
    },
    can: (s, m, id) => m.plates.every(Boolean) && /^p\d{1,2}$/.test(id) && +id.slice(1) < COLONIES && !m.tested.includes(+id.slice(1)),
    do(s, m, id, out) {
      if (id[0] === "s") { m.plates[+id[1] - 1] = true; out.push(["plate-printed", { plate: +id[1], grown: RESISTANT }, "action"]); return false; }
      const i = +id.slice(1), ok = m.tough.includes(i);
      m.tested.push(i);
      out.push(["colony-tested", { colony: i + 1, resistant: ok ? 1 : 0 }, "result"]);
      return ok;
    },
    say(s, m) {
      const n = m.plates.filter(Boolean).length;
      if (s.judged) return "Cụm này chưa gặp thuốc bao giờ mà đã kháng thuốc: có sẵn, do đột biến ngẫu nhiên. Thuốc không tạo ra vi khuẩn kháng thuốc. Thuốc chỉ diệt các cụm khác và để nó lại.";
      if (!n) return "Đĩa gốc không có thuốc. Kéo con dấu từ đĩa gốc in sang hai đĩa có thuốc: mỗi cụm nằm đúng chỗ như ở đĩa gốc.";
      if (n === 1) return "Đĩa này còn 3 cụm mọc. In tiếp đĩa kia: nếu chính thuốc tạo ra sự kháng thuốc thì lần này chúng có thể mọc ở chỗ khác.";
      if (m.tested.length) return "Cụm này chết khi gặp thuốc. So chỗ của nó với hai đĩa có thuốc rồi thử cụm khác trên đĩa gốc.";
      return "Hai đĩa đều mọc 3 cụm, ở đúng những chỗ giống nhau. Đĩa gốc vẫn chưa gặp thuốc. Chạm một cụm trên đĩa gốc mà em nghĩ sẽ sống khi nhỏ thuốc.";
    },
    foot: ["Cách in này do hai vợ chồng Lederberg dùng năm 1952. Số cụm kháng thuốc được phóng đại.", "Số cụm kháng thuốc được phóng đại"],
  },
  "4.1": {
    ask: "An viêm họng do vi khuẩn, bác sĩ kê đơn kháng sinh 7 ngày. Uống 3 ngày An đã thấy khoẻ. Nếu An ngừng thuốc luôn thì sao?",
    guess: ["Khỏi hẳn", "Vi khuẩn mọc lại y như cũ", "Mọc lại, phần lớn là loại khó diệt"],
    right: 3,
    setup: () => ({ day: 0, now: [34, 6], trail: [[34, 6]], ends: {}, paths: {}, path: "" }),
    actions(s, m) {
      if (m.day < WELL) return [{ id: "day", label: `Uống thuốc ngày ${m.day + 1}`, short: `Thuốc ngày ${m.day + 1}`, primary: true }];
      const back = m.path ? "Tua lại ngày 3: " : "";
      return [...(m.ends.stop ? [] : [{ id: "stop", label: `${back}${back ? "n" : "N"}gừng thuốc từ hôm nay` }]), ...(m.ends.full ? [] : [{ id: "full", label: `${back}${back ? "u" : "U"}ống tiếp cho đủ đơn` }])];
    },
    do(s, m, id, out) {
      if (id === "day") { m.day++; m.now = drugDay(...m.now, m.day); m.trail.push(m.now); out.push(["treatment-day", { day: m.day, drug: 1, easy: m.now[0], hardy: m.now[1] }, "result"]); return false; }
      m.path = id; m.trail = m.trail.slice(0, WELL + 1); m.now = m.trail[WELL];
      for (let d = WELL + 1; d <= COURSE; d++) { m.now = (id === "stop" ? restDay : drugDay)(...m.now, d); m.trail.push(m.now); }
      m.day = COURSE; m.ends[id] = m.now; m.paths[id] = m.trail;
      out.push(["treatment-day", { day: COURSE, drug: id === "stop" ? 0 : 1, easy: m.now[0], hardy: m.now[1] }, "result"]);
      return !!(m.ends.stop && m.ends.full);
    },
    say(s, m) {
      const [e, h] = m.now, stop = m.ends.stop;
      if (s.judged) return `Ngừng sớm: mọc lại ${stop[0] + stop[1]} con, ${stop[1]} con khó diệt, lúc đầu chỉ 6. Uống đủ đơn: hết. Thuốc không làm con nào mạnh lên, chỉ diệt con dễ diệt trước. Vì thế hãy dùng kháng sinh đúng đơn bác sĩ.`;
      if (m.path === "stop") return `Ngừng thuốc: đến ngày 7 vi khuẩn mọc lại ${e + h} con, trong đó ${h} con khó diệt, lúc đầu chỉ có 6. Giờ tua lại ngày 3 và uống đủ đơn xem sao.`;
      if (m.path === "full") return "Uống đủ đơn: đến ngày 7 không còn vi khuẩn gây bệnh nào. Giờ tua lại ngày 3 và ngừng thuốc sớm xem sao.";
      if (!m.day) return "Trong họng An có 40 vi khuẩn gây bệnh: 34 con dễ bị thuốc diệt, 6 con khó diệt hơn. Cho An uống thuốc ngày 1.";
      if (m.day < WELL) return `Hết ngày ${m.day}: còn ${e} con dễ diệt, ${h} con khó diệt.`;
      return `Hết ngày 3 chỉ còn ${e + h} con nên An thấy khoẻ. Nhưng ${h} trong ${e + h} con ấy là loại khó diệt. Em cho An ngừng thuốc hay uống tiếp?`;
    },
    foot: ["Mô hình minh hoạ, không phải lời khuyên chữa bệnh: hãy theo đơn của bác sĩ. Vi khuẩn vẽ to hơn thật rất nhiều.", "Mô hình minh hoạ. Hãy theo đơn của bác sĩ"],
  },
  "4.2": {
    ask: "Tháng sau An bị cảm do virus. Trong họng An còn có vi khuẩn sống chung vô hại. Nếu An tự ý uống kháng sinh thì chuyện gì xảy ra?",
    guess: ["Virus chết, An mau khỏi", "Virus còn nguyên, vi khuẩn chết bớt", "Không có gì thay đổi"],
    right: 2,
    setup: () => ({ day: 0, now: [24, 3], virus: 16 }),
    actions: (s, m) => (m.day < 2 ? [{ id: "pill", label: `Thử thuốc ngày ${m.day + 1}`, primary: true }] : []),
    do(s, m, id, out) {
      m.day++; m.now = drugDay(...m.now, m.day);
      out.push(["treatment-day", { day: m.day, drug: 1, easy: m.now[0], hardy: m.now[1], virus: m.virus }, "result"]);
      return m.day === 2;
    },
    say(s, m) {
      const [e, h] = m.now;
      if (s.judged) return `Virus vẫn đủ ${m.virus}: kháng sinh không diệt được virus. Vi khuẩn dễ diệt từ 24 còn ${e}, loại khó diệt vẫn ${h} nên nay chiếm phần đông. Vi khuẩn kháng thuốc, chứ không phải người. Chỉ dùng kháng sinh khi bác sĩ kê đơn.`;
      return m.day ? `Hết ngày ${m.day}: ${m.virus} virus, ${e} vi khuẩn dễ diệt, ${h} vi khuẩn khó diệt.` : `Trong họng có ${m.virus} virus, 24 vi khuẩn dễ diệt và 3 vi khuẩn khó diệt. Thử hai ngày thuốc trong mô hình xem.`;
    },
    foot: ["Mô hình minh hoạ, không phải lời khuyên chữa bệnh. Virus thật nhỏ hơn vi khuẩn rất nhiều.", "Mô hình minh hoạ. Hãy theo đơn của bác sĩ"],
  },
  "5.0": {
    ask: "Su hào, cải bắp và súp lơ trông khác hẳn nhau. Theo em, tổ tiên hoang dại của chúng là mấy loài?",
    guess: ["Ba loài khác nhau", "Cùng một loài", "Không có, do người chế ra"],
    right: 2,
    setup: m => ({ part: -1, season: 1, beds: Array.from({ length: BED }, () => ({ v: [0, 1, 2].map(() => 1 + Math.floor(roll(m) * 4)) })), means: [], wild: null, rivals: null, dead: false }),
    actions(s, m) {
      if (m.part < 0) return VILLAGES.map((v, i) => ({ id: `v${i + 1}`, label: v.want, group: "answer" }));
      if (m.dead) return [again("Bắt đầu lại từ vườn cải dại")];
      if (m.means.at(-1) >= GOAL_SIZE) return [{ id: "show", label: "Xem vườn của hai làng kia", primary: true }];
      return [
        ...(s.pick.length === 2 ? [{ id: "sow", label: "Gieo hạt của 2 cây đã chọn", primary: true }] : []),
        { id: "best", label: `Giữ giống 2 cây có ${VILLAGES[m.part].part} to nhất`, panel: true }, { id: "any", label: "Giữ giống 2 cây bất kì", panel: true },
        ...m.beds.map((q, i) => ({ id: `t${i}`, label: `Cây ${i + 1}: cỡ ${q.v[m.part]}`, small: true, panel: true, on: s.pick.includes(String(i)) })),
      ];
    },
    resolve(s, m, id) {
      if (m.part < 0 || m.dead || m.rivals || m.means.at(-1) >= GOAL_SIZE) return id;
      if (id === "best") return `b${biggest(m.beds, m.part).slice(0, 2).join("")}`;
      if (id === "any") { const a = Math.floor(roll(m) * BED), b = (a + 1 + Math.floor(roll(m) * (BED - 1))) % BED; return `b${a}${b}`; }
      return id === "sow" && s.pick.length === 2 ? `b${s.pick}` : id;
    },
    can(s, m, id) {
      const open = m.part >= 0 && !m.dead && !m.rivals && m.means.at(-1) < GOAL_SIZE;
      return open && (/^t[0-7]$/.test(id) || (/^b[0-7][0-7]$/.test(id) && id[1] !== id[2]));
    },
    quiet: (s, m, id) => id[0] === "t",
    do(s, m, id, out) {
      if (id[0] === "v") { m.part = +id[1] - 1; m.wild = m.beds.map(q => [...q.v]); m.means = [mean(m.beds, m.part)]; return false; }
      if (id[0] === "t") { s.pick = s.pick.includes(id[1]) ? s.pick.replace(id[1], "") : (s.pick + id[1]).slice(-2); return false; }
      if (id === "show") { // the other two villages start from the same wild garden and always keep the two biggest
        m.rivals = [0, 1, 2].map(p => (p === m.part ? m.beds : farm(m, m.wild, p)));
        return true;
      }
      const a = m.beds[+id[1]].v, b = m.beds[+id[2]].v;
      m.beds = Array.from({ length: BED }, () => ({ v: seedling(m, a, b) }));
      m.season++; m.means.push(mean(m.beds, m.part)); s.pick = "";
      out.push(["parents-chosen", { season: m.season, size: Math.round(m.means.at(-1) * 10) / 10 }, "action"]);
      if (m.means.at(-1) < GOAL_SIZE && m.season > MAX_SEASONS) m.dead = "slow";
      return false;
    },
    say(s, m) {
      if (m.part < 0) return "Cùng thử nhé. Đây là một vườn cải dại, cây nào cũng hơi khác cây bên cạnh. Ba làng muốn ba thứ khác nhau: em làm giống cho làng nào?";
      const v = VILLAGES[m.part], now = vn(m.means.at(-1)), first = vn(m.means[0]);
      if (s.judged) return "Su hào, cải bắp, súp lơ đều từ một loài cải dại. Mỗi làng giữ giống theo ý mình nên con cháu ngày càng khác nhau: đó là phân li tính trạng. Người là bên chọn nên gọi là chọn lọc nhân tạo.";
      if (m.dead) return `Đã ${MAX_SEASONS} vụ mà cỡ ${v.part} trung bình mới ${now}/10. Muốn ${v.part} to thì mỗi vụ phải giữ giống những cây ${v.part} to. Bắt đầu lại nhé.`;
      if (m.means.at(-1) >= GOAL_SIZE) return `Cỡ ${v.part} trung bình ${now}/10, vụ đầu mới ${first}. Nhìn kìa, đó là ${v.veg}! Hai làng kia cũng bắt đầu từ đúng vườn cải dại này. Xem họ được gì.`;
      if (m.season === 1) return `Vụ 1: cỡ ${v.part} trung bình ${now}/10. Chạm chọn 2 cây có ${v.part} to để giữ làm giống, rồi gieo hạt của chúng.`;
      const was = vn(m.means.at(-2));
      return `Vụ ${m.season}: cỡ ${v.part} trung bình ${now}/10${was === now ? ", như vụ trước" : `, vụ trước ${was}`}. Cây con quanh cỡ của hai cây giống, có cây hơn, có cây kém. Chọn tiếp 2 cây.`;
    },
    foot: ["Cỡ do nhiều gene quy định: cây con quanh mức trung bình của bố mẹ, lệch ngẫu nhiên. Thật ra phải mất hàng trăm năm.", "Cây con quanh cỡ trung bình của bố mẹ. Thật ra mất hàng trăm năm"],
  },
  "5.1": {
    ask: "Hạt su hào rơi ra bãi hoang, không ai chăm. Thỏ rừng thích ăn cây thân to, mọng nước. Sau ba vụ, thân su hào ở bãi hoang sẽ thế nào?",
    guess: ["Vẫn to, vì giống đã tốt", "Nhỏ dần qua các vụ", "Ngày càng to hơn"],
    right: 2,
    setup: m => { const beds = Array.from({ length: BED }, () => ({ v: [6 + Math.floor(roll(m) * 5), 1 + Math.floor(roll(m) * 3), 1 + Math.floor(roll(m) * 3)] })); return { part: 0, season: 1, beds, means: [mean(beds, 0)], gap: 0, dead: false }; },
    actions(s, m) {
      if (m.dead) return [again("Cho bãi hoang làm lại")];
      if (eaten(m) === RABBIT_MEAL) return [{ id: "seed", label: "Cho 4 cây còn lại kết hạt", primary: true }];
      return [{ id: "rabbit", label: "Để thỏ tự chọn một cây", short: "Thỏ tự ăn 1 cây", primary: true }, ...m.beds.flatMap((q, i) => (q.out ? [] : [{ id: `e${i}`, label: `Ăn cây ${i + 1}: cỡ ${q.v[0]}`, small: true, panel: true }]))];
    },
    resolve: (s, m, id) => (id === "rabbit" && !m.dead && eaten(m) < RABBIT_MEAL ? `e${drawOne(m, m.beds.map(q => (q.out ? 0 : (1 + q.v[0]) ** 8)))}` : id),
    can: (s, m, id) => !m.dead && eaten(m) < RABBIT_MEAL && /^e[0-7]$/.test(id) && !m.beds[+id[1]].out,
    do(s, m, id, out) {
      if (id[0] === "e") { m.beds[+id[1]].out = true; return false; }
      const left = m.beds.filter(q => !q.out);
      m.gap += mean(m.beds.filter(q => q.out), 0) - mean(left, 0); // were the eaten ones bigger than the ones left?
      m.beds = Array.from({ length: BED }, () => { const a = Math.floor(roll(m) * left.length), b = (a + 1 + Math.floor(roll(m) * (left.length - 1))) % left.length; return { v: seedling(m, left[a].v, left[b].v) }; });
      m.season++; m.means.push(mean(m.beds, 0));
      out.push(["wild-season", { season: m.season, size: Math.round(m.means.at(-1) * 10) / 10 }, "result"]);
      if (m.season <= WILD_SEASONS) return false;
      const small = m.means[0] - m.means.at(-1) >= DROP;
      if (small && m.gap > 0) return true;
      m.dead = small ? "luck" : "same";
      return false;
    },
    say(s, m) {
      const a = vn(m.means[0]), b = vn(m.means.at(-1)), k = eaten(m);
      if (s.judged) return `Cỡ thân trung bình từ ${a} còn ${b}. Trong vườn, người giữ cây thân to; ngoài bãi, thỏ lại ăn mất chúng. Cùng một quy luật, chỉ khác bên chọn. Không có giống nào hoàn hảo ở mọi nơi.`;
      if (m.dead) return `Cỡ thân trung bình lúc đầu ${a}, giờ ${b}: ${m.dead === "luck" ? "nhỏ đi, nhưng những cây bị ăn đâu có to hơn cây còn lại, nên lần này chỉ là may rủi" : "chưa nhỏ đi rõ. Có thể nhiều cây thân to còn sót lại, cũng có thể do may rủi"}. Cho bãi hoang làm lại, để thỏ ăn cây mọng trước.`;
      if (k === RABBIT_MEAL) return "Thỏ no rồi. Bốn cây còn lại ra hoa, thụ phấn cho nhau rồi kết hạt.";
      if (k) return `Thỏ đã ăn ${k} cây, còn ăn ${RABBIT_MEAL - k} cây nữa.`;
      return m.season === 1 ? "Em là thỏ. Mỗi vụ thỏ ăn 4 cây: chạm vào cây em thấy mọng nhất." : `Vụ ${m.season}: cỡ thân trung bình ${b}/10, vụ đầu ${a}. Thỏ lại đói, ăn tiếp 4 cây nào.`;
    },
    foot: ["Cỡ do nhiều gene quy định: cây con quanh mức trung bình của bố mẹ, lệch ngẫu nhiên. Số liệu minh hoạ.", "Cây con quanh cỡ trung bình của bố mẹ. Minh hoạ"],
  },
  "6.0": {
    ask: "Năm hòn đảo nhỏ không có cú, mỗi đảo 10 con chuột: 5 sẫm, 5 sáng. Ở đây màu lông không lợi cũng không hại. Sau 15 lứa, các đảo sẽ thế nào?",
    guess: ["Đảo nào cũng vẫn 5 sẫm, 5 sáng", "Mỗi đảo một kiểu", "Đảo nào cũng nhiều con sẫm hơn"],
    right: 2,
    setup: () => ({ isles: Array.from({ length: ISLANDS }, () => [5]), dead: false }),
    actions: (s, m) => (m.dead ? [again("Cho năm đảo chạy lại")] : [{ id: "run", label: "Cho qua 5 thế hệ", primary: true }]),
    do(s, m, id, out) {
      for (const q of m.isles) for (let k = 0; k < 5; k++) q.push(islandGen(m, q.at(-1), ISLAND));
      const g = m.isles[0].length - 1, [up, down] = tilt(m.isles.map(q => [q, ISLAND]));
      out.push(["islands-run", { generations: g, islands: ISLANDS, moreDark: up, moreLight: down }, "result"]);
      if (g < DRIFT_GENS) return false;
      if (up && down) return true;
      m.dead = "same";
      return false;
    },
    say(s, m) {
      const g = m.isles[0].length - 1, [up, down, even] = tilt(m.isles.map(q => [q, ISLAND])), all = m.isles.map(q => q.at(-1)).join(", ");
      if (s.judged) return `Không có cú mà tỉ lệ vẫn đổi, mỗi đảo một hướng: ${up} đảo nhiều con sẫm hơn, ${down} đảo nhiều con sáng hơn${even ? `, ${even} đảo vẫn 5 và 5` : ""}. Con nào sinh nhiều con là do may rủi. Đó là phiêu bạt di truyền, không phải chọn lọc.`;
      if (m.dead) return `Số con sẫm: ${all}. Lần này tình cờ không có đảo nào ngả về ${up ? "sáng" : down ? "sẫm" : "bên nào"}. Một lần chạy thì chưa chắc: cho chạy lại xem có lặp lại không.`;
      return g ? `Sau ${g} lứa, số con sẫm trên năm đảo: ${all}. Cho chạy tiếp.` : "Mỗi lứa có 10 chuột con, con nào cũng có mẹ là một con bất kì của lứa trước. Cho năm đảo chạy thử.";
    },
    foot: ["Mỗi chuột con có mẹ là một con bất kì của lứa trước và cùng màu với mẹ. Đảo luôn có 10 con.", "Chuột con cùng màu với mẹ, mẹ là một con bất kì"],
  },
  "6.1": {
    ask: "Ba vùng đảo đá đen X, Y, Z, đảo nào lúc đầu cũng nửa sẫm nửa sáng. Chỉ một vùng có cú. Thả chuột lên các đảo, xem sau 10 lứa rồi chỉ ra vùng có cú.",
    guess: null,
    right: 0,
    setup: m => ({ owl: Math.floor(roll(m) * 3), isles: [[], [], []], wrong: [], said: -1 }),
    actions(s, m) {
      const n = m.isles[0].length, a = [];
      if (n >= MIN_ISLES) for (let i = 0; i < 3; i++) if (!m.wrong.includes(i)) a.push({ id: `a${i + 1}`, label: `Vùng ${REGIONS[i]} có cú`, group: "answer" });
      if (n < MAX_ISLES) a.push({ id: "x10", label: "Thả thêm mỗi vùng 1 đảo, đàn 10 con", short: "+1 đảo, đàn 10", primary: !n }, { id: "x100", label: "Thả thêm mỗi vùng 1 đảo, đàn 100 con", short: "+1 đảo, đàn 100" });
      return a;
    },
    do(s, m, id, out) {
      if (id[0] === "a") { m.said = +id[1] - 1; if (m.said === m.owl) return true; m.wrong.push(m.said); return false; }
      const n = id === "x100" ? 100 : 10;
      m.said = -1;
      m.isles.forEach((r, i) => { const d = [n / 2]; for (let k = 0; k < REGION_GENS; k++) d.push(islandGen(m, d.at(-1), n, i === m.owl ? OWL_EDGE : 1)); r.push([d, n]); });
      const t = m.isles.map(tilt);
      out.push(["islands-added", { islands: m.isles[0].length, herd: n, upX: t[0][0], upY: t[1][0], upZ: t[2][0] }, "result"]);
      return false;
    },
    say(s, m) {
      const n = m.isles[0].length;
      if (!n) return STEPS["6.1"].ask;
      if (m.said >= 0) {
        const [up, down] = tilt(m.isles[m.said]), v = REGIONS[m.said];
        if (s.judged && up * 2 <= n) return `Đúng là vùng ${v}, nhưng mới ${up}/${n} đảo ngả về con sẫm nên lần này em đoán trúng nhờ may. May rủi thì mỗi đảo một hướng; chọn lọc kéo các đảo về một hướng, càng nhiều đảo và đàn càng đông càng thấy rõ.`;
        if (s.judged) return `Đúng rồi, vùng ${v}: ${up}/${n} đảo ngả về con sẫm. May rủi thì mỗi đảo một hướng, chọn lọc thì kéo các đảo về cùng một hướng. Theo Darwin: biến dị cá thể có sẵn, đấu tranh sinh tồn giữ lại con có lợi.`;
        const rest = REGIONS.filter((q, i) => !m.wrong.includes(i)), more = rest.length < 2 ? `Chỉ còn vùng ${rest[0]}: xem các đảo ở đó ngả về đâu.` : `${n < MAX_ISLES ? "Thả thêm đảo rồi so" : "So lại"} vùng ${rest.join(" và ")} nhé.`;
        return `Vùng ${v}: ${up} đảo ngả về sẫm, ${down} đảo ngả về sáng. ${up * 2 > n ? "Đó chỉ là may rủi, vùng này không có cú. Có cú thì ngay cả đàn 100 con cũng lệch hẳn về sẫm" : "Vùng này không có cú. Có cú thì trên đá đen, con sẫm được lợi ở hầu hết các đảo"}. ${more}`;
      }
      return n < MIN_ISLES ? `Mỗi vùng mới có ${n} đảo. Ít đảo thì khó biết là do cú hay do may rủi: thả ít nhất ${MIN_ISLES} đảo.` : `Mỗi vùng đã có ${n} đảo. Em thấy vùng nào có cú? Chưa chắc thì thả thêm, đàn đông thì may rủi bớt ảnh hưởng.`;
    },
    foot: ["Nơi có cú, một con sẫm để lại số con trung bình gấp 1,5 lần một con sáng. Số liệu minh hoạ.", "Nơi có cú: con sẫm để lại số con gấp 1,5 lần"],
  },
};

function catchOne(m, i, out) {
  const q = m.herd[i], n = m.nights.at(-1);
  q.out = true; n[q.c]++;
  if (n.L + n.D < MEAL) return;
  m.dawn = true;
  out.push(["night-over", { night: m.night, caughtLight: n.L, caughtDark: n.D, leftLight: count(m.herd, "L"), leftDark: count(m.herd, "D") }, "result"]);
}
const all = (row, c) => row.filter(q => q.c === c).length;
const born = (m, k) => m[k].reduce((a, q) => a + q.length, 0);
/** A side may be at most one litter ahead of the other; at least three each, more while the difference looks odd. */
const opens = (m, k) => { const o = k === "sand" ? "lava" : "sand"; return m[k].length <= m[o].length && m[k].length < MAX_ROUNDS; };
const eaten = m => m.beds.filter(q => q.out).length;
/** The same rule played by a neighbour: always keep the two biggest, until the size is reached. */
function farm(m, wild, part) {
  let beds = wild.map(v => ({ v }));
  for (let k = 0; k < 40 && mean(beds, part) < GOAL_SIZE; k++) { const [a, b] = biggest(beds, part); beds = Array.from({ length: BED }, () => ({ v: seedling(m, beds[a].v, beds[b].v) })); }
  return beds;
}
/** Islands with more dark mice than at the start, with more light ones, and unchanged. */
export const tilt = isles => [isles.filter(([d, n]) => d.at(-1) > n / 2).length, isles.filter(([d, n]) => d.at(-1) < n / 2).length, isles.filter(([d, n]) => d.at(-1) === n / 2).length];

// ---------- the learner's state ----------
export const stepOf = s => STEPS[`${s.job}.${s.step}`];
const FIRST = 20260; // used until the view draws a real seed

function start(s) {
  s.guess = 0; s.judged = false; s.log = ""; s.pick = "";
  s._m = { r: s.seed || FIRST };
  Object.assign(s._m, stepOf(s).setup(s._m));
  summary(s);
}
/** The keys the tutor reads: how the crowd stands now. They follow from the log and are never read back. */
function summary(s) {
  const m = s._m, herd = m.herd?.filter(q => !q.out) ?? m.rows?.at(-1) ?? m.A;
  s.generation = m.hist?.length ?? m.rows?.length ?? m.season ?? m.day ?? 0;
  s.light = herd ? herd.filter(q => (q.c ?? q) === "L").length : 0;
  s.dark = herd ? herd.length - s.light : 0;
}
export function begin(s, job, step = 0) {
  s.job = whole(job, 1, 6, 1); s.step = whole(step, 0, JOBS[s.job].steps - 1, 0); s.seed = 0;
  start(s);
  return s;
}
/** Start the present step again with another seed (the view draws a real one before the first guess). */
export function reseed(s, seed) { s.seed = whole(seed, 0, 4294967295, 0); start(s); return s; }
export const initialState = () => begin({ job: 1, step: 0, guess: 0, judged: false, finished: "", seed: 0, log: "", pick: "", generation: 1, light: 10, dark: 2, paper: "diep", timer: true }, 1);

/** What the learner can do now, in the order of the panel. `panel`: the scene has its own handle for it. */
export function actions(s) {
  const d = stepOf(s);
  if (d.guess && !s.guess) return d.guess.map((label, i) => ({ id: `g${i + 1}`, label, group: "guess" }));
  if (!s.judged) return d.actions(s, s._m);
  if (s.step < JOBS[s.job].steps - 1) return [{ id: "next", label: "Tiếp theo", primary: true }];
  const job = nextJob(s);
  return [{ id: "job", label: job ? `Việc ${job}: ${JOBS[job].name}` : "Làm lại từ việc 1", primary: true }];
}
/** The next job that has no seal yet, or 0. */
export const nextJob = s => [1, 2, 3, 4, 5, 6].map(k => ((s.job + k - 1) % 6) + 1).find(j => !s.finished.includes(String(j))) ?? 0;

/** Do one action. Returns null when it is not possible now, else the events to report: [name, data, kind]. */
export function act(s, id) {
  if (typeof id !== "string") return null;
  const d = stepOf(s), m = s._m, out = [], shown = actions(s).find(a => a.id === id);
  if (s.judged && s.job === 2 && d.can?.(s, m, id)) { m.look = id.slice(1); return out; }
  if (!shown && !(d.can && (!d.guess || s.guess > 0) && !s.judged && d.can(s, m, id))) return null;
  if (id === "next") { s.seed = nextSeed(s.seed || FIRST); s.step++; start(s); return out; }
  if (id === "job") { begin(s, nextJob(s) || 1); return out; }
  if (id === "again") { const g = s.guess; s.seed = nextSeed(s.seed || FIRST); start(s); if (g) { s.guess = g; s.log = `g${g}`; } return out; }
  if (d.guess && !s.guess) {
    s.guess = +id[1]; s.log = id;
    return [["guessed", { job: s.job, step: s.step + 1, choice: s.guess }, "action"]];
  }
  // "Let the owl choose" is kept in the log as the choice it made, so its draws must not move the stream of the step:
  // they come from a stream of their own, or a replayed log would go on with other numbers.
  const kept = m.r; m.r = (kept ^ Math.imul(s.log.length + 1, 0x9e3779b1)) >>> 0;
  const real = d.resolve ? d.resolve(s, m, id) : id;
  m.r = kept;
  const quiet = d.quiet?.(s, m, real);
  const won = d.do(s, m, real, out);
  if (!quiet) s.log += `${s.log ? " " : ""}${real}`;
  if (won) settle(s, d, out);
  summary(s);
  return out;
}
function settle(s, d, out) {
  s.judged = true;
  if (d.guess) out.push(["guess-checked", { job: s.job, step: s.step + 1, choice: s.guess, correct: s.guess === d.right ? 1 : 0 }, "result"]);
  if (s.step < JOBS[s.job].steps - 1 || s.finished.includes(String(s.job))) return;
  s.finished = [...s.finished, String(s.job)].sort().join("");
  out.push(["job-done", { job: s.job, finished: s.finished.length }, "goal"]);
  if (s.finished.length === JOB_IDS.length) out.push(["all-done", {}, "goal"]);
}

/** What the rooster says now. */
export function message(s) {
  const d = stepOf(s);
  if (d.guess && !s.guess) return { text: d.ask, tone: "ask" };
  const text = d.say(s, s._m);
  if (!s.judged) return { text, tone: s._m.dead || s._m.said >= 0 || (s.job === 2 && s._m.wrong > 0) ? "warn" : "play" };
  return { text: (d.guess ? (s.guess === d.right ? "Em đoán đúng. " : "Khác điều em đoán. ") : "") + text, tone: "good" };
}
/** The footnote: [long, short]. Before the guess it must not give anything away. */
export function foot(s) {
  if (!stepOf(s).guess || s.guess) return stepOf(s).foot;
  return s.job === 4 && s.step ? ["Mô hình minh hoạ, không phải lời khuyên chữa bệnh.", "Mô hình minh hoạ, không phải lời khuyên"] : ["Hình vẽ và số liệu minh hoạ.", "Hình vẽ và số liệu minh hoạ"];
}

/** What the learner guessed in this step, in the words of the choice. */
export const guessText = s => { const g = stepOf(s).guess; return !g ? "bước này không cần đoán" : s.guess ? g[s.guess - 1] : "chưa đoán"; };

/** One line for the panel: the crowd in numbers. Before the guess it only says what the question already says. */
export function readout(s) {
  const m = s._m, key = `${s.job}.${s.step}`;
  const herd = (L, D) => `${L} sáng, ${D} sẫm (${pct(D, L + D)} % sẫm)`;
  if (key === "1.0" || key === "1.1") return herd(count(m.herd, "L"), count(m.herd, "D"));
  if (key === "2.0") return `Lứa ${m.rows.length}: ${herd(all(m.rows.at(-1), "L"), all(m.rows.at(-1), "D"))}`;
  if (key === "2.1") return ["1 chuột lông sáng", "1 chuột bôi than", "1 chuột bôi than, ổ còn đậy", "1 chuột bôi than, 4 chuột con sáng"][m.stage];
  if (key === "3.0") return `A: ${m.A.length} con, B: ${m.B.length} con`;
  if (key === "3.1") return m.sand.length + m.lava.length ? `Cát ${born(m, "sand")}/${m.sand.length * LITTER}, đá ${born(m, "lava")}/${m.lava.length * LITTER}` : "Chưa mở ổ nào";
  if (key === "4.0") return `${m.plates.filter(Boolean).length} đĩa thuốc đã in`;
  if (key === "4.1") return `Ngày ${m.day}: ${m.now[0]} dễ diệt, ${m.now[1]} khó diệt`;
  if (key === "4.2") return `${m.virus} virus, ${m.now[0]} dễ diệt, ${m.now[1]} khó diệt`;
  if (key === "5.0" && m.part < 0) return "Chưa gieo vụ nào";
  if (s.job === 5) return `Vụ ${m.season}: ${VILLAGES[m.part].part} cỡ ${vn(m.means.at(-1))}/10`;
  if (key === "6.0") return `Số con sẫm: ${m.isles.map(q => q.at(-1)).join(", ")}`;
  return m.isles[0].length ? `Đảo ngả về sẫm: ${m.isles.map((r, i) => `${REGIONS[i]} ${tilt(r)[0]}/${r.length}`).join(", ")}` : "Chưa thả đảo nào";
}

/** Host state is untrusted: keep the choices, then play the log again and stop at the first impossible action. */
export function sanitize(incoming) {
  const s = initialState(), q = incoming && typeof incoming === "object" ? incoming : {};
  s.finished = typeof q.finished === "string" ? JOB_IDS.filter(j => q.finished.includes(String(j))).join("") : "";
  if (typeof q.paper === "string" && Object.hasOwn(PAPERS, q.paper)) s.paper = q.paper;
  if (typeof q.timer === "boolean") s.timer = q.timer;
  begin(s, q.job, q.step);
  s.seed = whole(q.seed, 0, 4294967295, 0);
  start(s);
  if (typeof q.log === "string" && q.log.length < 4000) for (const id of q.log.split(" ")) if (["next", "job", "again"].includes(id) || !act(s, id)) break;
  if (typeof q.pick === "string" && !s.judged) for (const c of q.pick.slice(0, 2)) if (!s.pick.includes(c)) act(s, `t${c}`);
  return s;
}
