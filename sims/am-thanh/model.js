// The mouse band plays for the old cat. One idea runs through all of it: a sound is something that shakes, and the shaking
// is handed on. How FAST the source shakes (tần số) decides how high the sound is, how WIDE it shakes (biên độ) how loud.
// Pure model, SI units unless said otherwise. No DOM.
//
// Everything that shakes is shown as a slowed-down film; SLOW says by how much, scene by scene, and the screen says so too.
// Amplitudes are given in squares of the oscilloscope screen (ô), whole numbers 1…5.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** Vietnamese textbook style: decimal comma, thousands apart by a narrow gap (20 000 Hz). */
export const num = (n, digits = 2) => n.toLocaleString("vi-VN", { maximumFractionDigits: digits }).replaceAll(".", "\u00a0");
const cap = t => t[0].toUpperCase() + t.slice(1);

// ---------- media, frequency, wavelength, level (the open bench; λ and dB are an extension) ----------
export const MEDIA = {
  air: { name: "Không khí", speed: 340 },
  water: { name: "Nước", speed: 1500 },
  steel: { name: "Thép", speed: 6000 },
};
export const I0 = 1e-12; // W/m², reference intensity (cường độ âm chuẩn)
export const I_UNIT = 1e-6; // W/m², intensity at the listener when the amplitude A = 1 (a convention of this bench)
export const LOW = 20; // Hz, below: hạ âm (the grade 7 textbook's "khoảng 20 Hz")
export const HIGH = 20000; // Hz, above: siêu âm

/** The slider is logarithmic; the frequency is rounded to two significant figures so 20 Hz and 20 000 Hz can be hit exactly. */
export const frequency = s => Number((10 ** s.logFrequency).toPrecision(2));
export const speed = s => (Object.hasOwn(MEDIA, s.medium) ? MEDIA[s.medium] : MEDIA.air).speed;
/** λ = v/f */
export const wavelength = s => speed(s) / frequency(s);
/** I ∝ A²: I = I_UNIT·A² */
export const intensityOf = amplitude => I_UNIT * amplitude * amplitude;
export const intensity = s => intensityOf(s.amplitude);
/** L = 10·log₁₀(I/I₀) in dB */
export const levelOf = I => 10 * Math.log10(I / I0);
export const level = s => levelOf(intensity(s));
/** 0 = hạ âm (f < 20 Hz), 1 = âm nghe được (20 Hz ≤ f ≤ 20 000 Hz), 2 = siêu âm (f > 20 000 Hz) */
export const soundClass = f => (f < LOW ? 0 : f > HIGH ? 2 : 1);
export const CLASS_NAMES = ["Hạ âm", "Âm nghe được", "Siêu âm"];

/**
 * Particle displacement ξ and excess pressure p, both as fractions of their amplitudes, at
 * position x (in wavelengths) and phase φ = ωt: ξ = sin(φ − 2πx), p = −∂ξ/∂x ∝ cos(φ − 2πx).
 * Pressure is highest where neighbouring particles crowd together.
 */
export const displacement = (x, phase) => Math.sin(phase - 2 * Math.PI * x);
export const pressure = (x, phase) => Math.cos(phase - 2 * Math.PI * x);

/** Who hears what, Hz. Round figures: sources differ by tens of percent. */
export const EARS = {
  elephant: { name: "Voi", low: 16, high: 12000 },
  human: { name: "Người", low: LOW, high: HIGH },
  dog: { name: "Chó", low: 65, high: 45000 },
  cat: { name: "Mèo", low: 45, high: 64000 },
  bat: { name: "Dơi", low: 2000, high: 110000 },
};
export const EAR_IDS = Object.keys(EARS);
export const hears = (id, f) => f >= EARS[id].low && f <= EARS[id].high;
/** Only these are ever sent to the loudspeaker. */
export const PLAYABLE = { low: 100, high: 2000 };
export const playable = f => f >= PLAYABLE.low && f <= PLAYABLE.high;
/** On the open bench one swing always takes the same time on screen, so the film speed depends on f. */
export const BENCH_HZ = 0.6;
export const benchSlow = f => f / BENCH_HZ;

// ---------- the slowed-down film ----------
export const SLOW = { source: 400, carry: 400, pitch: 250, loud: 250, match: 250, path: 600, free: 0 };
export const TAPE = 0.01; // s, what the oscilloscope screen shows from edge to edge: 10 squares of 0,001 s
export const SQUARES = 5; // squares above and below the middle line
/** Swings made in t seconds: this is what the learner counts. */
export const swings = (f, t = TAPE) => f * t;
export const wave = (f, amp, t) => amp * Math.sin(2 * Math.PI * f * t);

// ---------- job 1: what is shaking? Places carry the letter of the answer that names them ----------
export const GONG = 300; // Hz
export const FLUTE = { closed: 400, open: 600 }; // Hz, holes covered / one lifted (a shorter air column)
export const PLACES = {
  source0: { a: "dây treo", b: "mặt chiêng", c: "dùi gõ" },
  source1: { a: "không khí trong ống", b: "ngón tay", c: "thân sáo" },
};
export const TOUCHES = ["none", "a", "b", "c"];
/** Does the instrument still sound with the hand where it is? */
export const sounding = s => s.job === "source" && s.touch !== partOf(s).right;
export const sourceHz = s => (s.part === 0 ? GONG : s.touch === "b" ? FLUTE.open : FLUTE.closed);

// ---------- job 2: one short drum beat runs through 3,4 m of air ----------
export const LANE = 3.4; // m from the drum to the cat's ear
export const BEAT = { f: 300, n: 3 }; // three swings, then a hand on the drumhead
export const BIT = { min: 0.3, max: 3, step: 0.1 }; // m, where the painted bit of air is
/** The drumhead: n whole swings with a soft beginning and end, exactly 0 before and after. Between −1 and 1. */
export function beat(t, { f, n } = BEAT) {
  const u = f * t; // swings since the start
  if (!(u > 0 && u < n)) return 0;
  const edge = Math.min(1, u * 2, (n - u) * 2);
  return Math.sin(2 * Math.PI * u) * Math.sin((Math.PI / 2) * edge) ** 2;
}
/** How far the bit of air whose own place is x metres from the drum is pushed at time t: the same beat, x/v later. */
export const airShift = (x, t) => beat(t - x / MEDIA.air.speed);
/** Squeeze (positive) or stretch (negative) at x: −∂ξ/∂x, as a fraction of the largest possible for this tone. */
export function squeeze(x, t) {
  const h = 1e-4;
  return (-(airShift(x + h, t) - airShift(x - h, t)) / (2 * h)) * (MEDIA.air.speed / (2 * Math.PI * BEAT.f));
}
export const travelTime = (distance, v) => distance / v;
export const ARRIVE = travelTime(LANE, MEDIA.air.speed); // s
/** Everything the question needs has happened: the beat has reached the ear and the painted bit is at rest again. */
export const carryEnd = s => (s.part === 1 ? ARRIVE + 0.0012 : Math.max(ARRIVE, s.bit / MEDIA.air.speed + BEAT.n / BEAT.f) + 0.0005);

// ---------- jobs 3 and 5: a moon lute with one string ----------
export const FRETS = [60, 48, 40, 30, 24, 20]; // cm of string left free to shake
export const OPEN_HZ = 200; // the whole string, 60 cm
export const TIGHTER = 1.5; // turning the peg makes every note 1.5 times as fast (2.25 times the pull)
export const fretOf = s => (Number.isInteger(s.fret) && s.fret >= 0 && s.fret < FRETS.length ? s.fret : 0);
/** Same string, same pull: f is inversely proportional to the length. */
export const stringHz = (cm, tight = false) => ((OPEN_HZ * FRETS[0]) / cm) * (tight ? TIGHTER : 1);
export const pluckOf = s => ({ len: FRETS[fretOf(s)], tight: s.tight === true, f: stringHz(FRETS[fretOf(s)], s.tight === true), amp: s.pull });
export const NOTE = 600; // Hz, the note to be matched in job 3

/** Job 5: [fret, amplitude] of the learner's own first sound and of the one to copy. */
export const SONGS = [
  [{ mine: [2, 3], goal: [4, 3] }, { mine: [0, 4], goal: [3, 4] }, { mine: [1, 2], goal: [5, 2] }], // only higher
  [{ mine: [3, 2], goal: [3, 5] }, { mine: [4, 1], goal: [4, 3] }, { mine: [1, 3], goal: [1, 5] }], // only louder
  [{ mine: [4, 2], goal: [1, 4] }, { mine: [5, 1], goal: [2, 5] }, { mine: [3, 3], goal: [0, 5] }], // lower and louder
];
export const songOf = s => SONGS[s.part]?.[s.songNo - 1] ?? SONGS[0][0];
const soundAt = ([fret, amp]) => ({ len: FRETS[fret], tight: false, f: stringHz(FRETS[fret]), amp });
export const goalSound = s => soundAt(songOf(s).goal);
export const firstSound = s => soundAt(songOf(s).mine);

// ---------- job 4: drums ----------
export const DRUMS = { small: { name: "trống con", f: 300 }, big: { name: "trống cái", f: 100 } };
export const drumOf = s => (s.drum === "big" ? "big" : "small");
export const hitOf = s => ({ drum: drumOf(s), f: DRUMS[drumOf(s)].f, amp: s.power });
export const FORCE = { min: 1, max: SQUARES, step: 1 };

// ---------- job 6: the jar and the race ----------
export const STROKES = { min: 0, max: 6, step: 1 };
/** The pump is as big as the jar, so every pull leaves half of the air. */
export const airLeft = strokes => 0.5 ** strokes;
export const SILENT = 0.04; // share of the air below which the cat hears nothing any more
export const heard = strokes => (airLeft(strokes) >= 0.9 ? 3 : airLeft(strokes) >= 0.2 ? 2 : airLeft(strokes) >= SILENT ? 1 : 0);
export const HEARD = ["không nghe thấy", "rất nhỏ", "nhỏ hơn", "rõ"];
export const RACERS = ["air", "water", "steel"];
export const raceTime = id => travelTime(LANE, MEDIA[id].speed); // s
export const raceAt = (id, t) => clamp(MEDIA[id].speed * t, 0, LANE); // m
export const RACE_END = Math.max(...RACERS.map(raceTime));

// ---------- the jobs ----------
export const JOBS = {
  source: {
    n: 1, title: "Cái gì đang kêu?",
    parts: [
      { ask: "Chiêng đang ngân. Muốn nó im ngay, phải chạm tay vào đâu?", options: ["Dây treo", "Mặt chiêng", "Dùi gõ"], right: "b", open: ["touch"], set: {} },
      { ask: "Chuột đang thổi sáo. Cái gì dao động mà thành tiếng?", options: ["Không khí trong ống sáo", "Ngón tay bấm lỗ", "Thân sáo bằng trúc"], right: "a", open: ["touch"], set: {} },
    ],
  },
  carry: {
    n: 2, title: "Ai đem tiếng trống đi?",
    parts: [
      { ask: "Đánh trống một tiếng ngắn. Hạt không khí tô đỏ cạnh mặt trống sẽ đi đâu?", options: ["Bay tới tai Mèo", "Đứng yên một chỗ", "Lắc tới lắc lui quanh chỗ cũ"], right: "c", open: ["power", "bit"], set: { power: 4 } },
      { ask: "Đánh trống mạnh hơn thì tiếng trống tới tai Mèo có sớm hơn không?", options: ["Tới sớm hơn", "Vẫn mất chừng ấy thời gian", "Tới muộn hơn"], right: "b", open: ["power"], set: { power: 2, bit: 1 } },
    ],
  },
  pitch: {
    n: 3, title: "Cao hay thấp?",
    parts: [
      { ask: "Bấm phím để đoạn dây dao động ngắn còn một nửa, rồi gảy mạnh như trước. Tiếng đàn sẽ thế nào?", options: ["Cao hơn, dao động nhanh hơn", "Thấp hơn, dao động chậm hơn", "Cao như cũ, chỉ nhỏ đi"], right: "a", open: ["fret"], set: {} },
      { ask: "Nốt của Chuột Cống có 6 dao động trong 0,01 giây. Tần số của nốt ấy là bao nhiêu?", options: ["6 Hz", "60 Hz", "600 Hz"], right: "c", open: ["fret", "tight"], set: {} },
    ],
  },
  loud: {
    n: 4, title: "To hay nhỏ?",
    parts: [
      { ask: "Đánh cùng một cái trống, nhưng mạnh hơn. Tiếng trống thay đổi thế nào?", options: ["To hơn, vẫn cao như cũ", "Cao hơn, vẫn to như cũ", "Vừa to hơn vừa cao hơn"], right: "a", open: ["power"], set: { power: 2 } },
      { ask: "Trống cái to đùng, trống con bé tí. Tiếng trống cái khác tiếng trống con ở chỗ nào?", options: ["Lúc nào cũng to hơn", "Thấp (trầm) hơn", "Cao (bổng) hơn"], right: "b", open: ["power", "drum"], set: { power: 3, drum: "big" } },
    ],
  },
  match: {
    n: 5, title: "Nhìn hình, chép tiếng",
    parts: [
      { ask: "Nét liền: tiếng đàn của em. Nét đứt: tiếng đàn của Chuột Nhắt. Tiếng của Nhắt thế nào?", options: ["To hơn, cao bằng nhau", "Cao hơn, to bằng nhau", "Vừa cao hơn vừa to hơn"], right: "b", open: ["fret", "pull"], set: {} },
      { ask: "Hai đường này khác nhau ở chỗ nào? Tiếng của Nhắt (nét đứt) thế nào so với tiếng của em?", options: ["To hơn, cao bằng nhau", "Cao hơn, to bằng nhau", "Vừa cao hơn vừa to hơn"], right: "a", open: ["fret", "pull"], set: {} },
      { ask: "Lần này khác cả hai thứ. Tiếng của Nhắt (nét đứt) thế nào so với tiếng của em?", options: ["Cao hơn và to hơn", "Thấp hơn và nhỏ hơn", "Thấp hơn và to hơn"], right: "c", open: ["fret", "pull"], set: {} },
    ],
  },
  path: {
    n: 6, title: "Âm đi được qua đâu?",
    parts: [
      { ask: "Hút không khí ra khỏi lọ, trong khi búa vẫn gõ chuông. Mèo ngồi ngoài sẽ nghe thế nào?", options: ["To hơn, vì hết vật cản", "Vẫn như cũ", "Nhỏ dần rồi không nghe thấy"], right: "c", open: ["strokes"], set: {} },
      { ask: "Gõ một cái vào tấm sắt. Tiếng gõ chạy qua đâu thì tới tai chuột trước nhất?", options: ["Ống không khí", "Thanh thép", "Ống nước"], right: "b", open: [], set: {} },
    ],
  },
  free: { n: 0, title: "Thang tần số: ai nghe được?", extra: true, parts: [{ ask: "", options: [], right: "", open: ["logFrequency", "amplitude", "medium"], set: {} }] },
};
export const JOB_IDS = Object.keys(JOBS).filter(id => id !== "free");
export const GUESSES = ["none", "a", "b", "c"];
const COMMON = { touch: "none", bit: 0.3, power: 3, drum: "small", fret: 0, tight: false, pull: 3, songNo: 1, strokes: 0, logFrequency: 3, amplitude: 5, medium: "air" };

const has = (table, key) => typeof key === "string" && Object.hasOwn(table, key);
const jobOf = s => (has(JOBS, s.job) ? JOBS[s.job] : JOBS.free);
export const partOf = s => jobOf(s).parts[s.part] ?? jobOf(s).parts[0];
export const snap = (v, { min, max, step }) => clamp(Number((min + Math.round(((Number.isFinite(v) ? v : min) - min) / step) * step).toFixed(4)), min, max);

export function startJob(s, id, part = 0) {
  s.job = has(JOBS, id) ? id : "free";
  s.part = jobOf(s).parts[part] ? part : 0;
  Object.assign(s, COMMON, partOf(s).set, { guess: "none" });
  if (s.job === "match") [s.fret, s.pull] = songOf(s).mine;
  return s;
}
/** Job 5 with other notes: the same question, a new picture. */
export function nextSong(s) {
  const n = (s.songNo % SONGS[0].length) + 1;
  s.songNo = n;
  [s.fret, s.pull] = songOf(s).mine;
}
export const initialState = () => startJob({ job: "source", part: 0, guess: "none", ...COMMON, done: "" }, "source");
export const locked = s => s.job !== "free" && s.guess === "none";
export const canChange = (s, key) => partOf(s).open.includes(key) && !locked(s);
export function choose(s, letter) {
  if (GUESSES.includes(letter) && s.job !== "free") s.guess = letter;
}

// ---------- what happened, and why ----------
/** What the learner has done since the guess. Kept by the view, never saved, never restored. */
export const freshTries = () => ({ sounds: [], beats: [], raced: false });
const yes = text => ({ met: true, decides: true, text });
const no = (text, decides = false) => ({ met: false, decides, text });
/** "3 dao động"; the frequencies used give at most two decimals, so this always agrees with the hertz printed beside it. */
export const count = f => num(swings(f));

/** Judge what the learner has done. met: the question is solved; decides: the guess can be compared with what was seen. */
export function outcome(s, tries = freshTries()) {
  if (locked(s)) return no("");
  const run = JUDGE[`${s.job}${s.part}`];
  return run ? run(s, tries) : no("");
}

const JUDGE = {
  source0(s) {
    if (s.touch === "a") return no("Giữ dây treo mà chiêng vẫn ngân: mặt chiêng vẫn rung, tua đỏ vẫn đung đưa.", s.guess === "a");
    if (s.touch === "c") return no("Giữ dùi mà chiêng vẫn ngân. Dùi gõ xong là hết việc; mặt chiêng thì vẫn còn dao động.", s.guess === "c");
    if (s.touch === "b") return yes("Im bặt! Mặt chiêng ngừng dao động thì hết tiếng. Vật dao động phát ra âm gọi là nguồn âm: ở đây là mặt chiêng.");
    return no("Kéo bàn tay chạm thử từng chỗ. Chạm vào đâu thì chiêng im?");
  },
  source1(s) {
    if (s.touch === "b") return no("Nhấc ngón tay ra, sáo vẫn kêu, chỉ đổi sang nốt cao hơn. Không khí trong ống vẫn dao động.", s.guess === "b");
    if (s.touch === "c") return no("Giữ chặt thân sáo, sáo vẫn kêu y như cũ. Không khí trong ống vẫn dao động.", s.guess === "c");
    if (s.touch === "a") return yes("Nhét đầy bông thì không khí trong ống hết dao động được: sáo im, dù Chuột vẫn thổi. Nguồn âm của sáo là cột không khí trong ống.");
    return no("Kéo bàn tay thử từng chỗ: giữ thân sáo, nhấc ngón tay, nhét bông đầy ống.");
  },
  carry0(s, t) {
    if (!t.beats.length) return no("Kéo dùi ra rồi thả tay để đánh trống. Nhớ nhìn theo hạt đỏ.");
    return yes(`Hạt đỏ lắc tới lắc lui rồi về đúng chỗ cũ, cách trống ${num(s.bit)} m. Hạt này xô hạt kia, nên chỗ nén chạy đi: cái tới tai Mèo là dao động, không phải hạt đỏ.`);
  },
  carry1(s, t) {
    const [lo, hi] = ends(t.beats.map(b => b.power));
    if (lo === undefined) return no("Đánh một tiếng nhẹ trước, xem đồng hồ lúc âm tới tai Mèo.");
    if (lo === hi) return no(`Đánh mức ${lo}: âm tới tai Mèo sau ${num(ARRIVE)} giây. Giờ đánh ${lo > 3 ? "nhẹ" : "mạnh"} hơn hẳn rồi so hai lần.`);
    return yes(`Mức ${lo} hay mức ${hi}, âm vẫn mất ${num(ARRIVE)} giây để đi ${num(LANE)} m: khoảng ${MEDIA.air.speed} m mỗi giây. Đánh mạnh chỉ làm các hạt lắc rộng hơn.`);
  },
  pitch0(s, t) {
    const [short, long] = ends(t.sounds.map(r => r.len));
    if (long === undefined) return no("Gảy dây cả 60 cm trước: kéo dây xuống rồi thả, hoặc bấm Gảy.");
    const say = cm => `Dây ${cm} cm: ${count(stringHz(cm))} dao động trong 0,01 giây`;
    if (long === short) return no(`${say(long)}. Giờ kéo ngón tay tới phím ${long > 30 ? "cho dây ngắn còn một nửa" : "ngoài cùng cho dây dài 60 cm"} rồi gảy lại.`);
    if (short * 2 > long) return no(`${say(long)}. ${say(short)}: đã nhanh hơn. Thử hẳn dây dài gấp đôi nhau xem sao.`);
    return yes(`Trong 0,01 giây, dây ${long} cm có ${count(stringHz(long))} dao động, dây ${short} cm có ${count(stringHz(short))}. Dây ngắn dao động nhanh hơn nên tiếng cao (bổng) hơn. ${s.guess === "c" ? `Biên độ vẫn ${s.pull} ô nên không nhỏ đi.` : "Số dao động trong 1 giây là tần số, đo bằng héc (Hz)."}`);
  },
  pitch1(s, t) {
    const r = t.sounds.at(-1);
    if (!r) return no("Chỉnh phím hoặc vặn căng dây để đàn phát đúng nốt ấy, rồi gảy: hai đường phải trùng nhau.");
    if (r.f === NOTE) return yes(`Đúng nốt! 6 dao động trong 0,01 giây thì 1 giây có 600 dao động: tần số ${NOTE} Hz. ${r.tight ? "Dây căng hơn cũng dao động nhanh hơn." : "Còn cách khác: vặn căng dây rồi bấm phím khác. Em thử xem!"}`);
    const mine = `Đàn của em: ${count(r.f)} dao động trong 0,01 giây, tức ${num(r.f)} Hz`;
    if (r.f < NOTE) return no(`${mine}, thấp hơn nốt mẫu. Làm cho dây ngắn hơn${r.tight ? "" : " hoặc căng hơn"}.`);
    return no(`${mine}, cao hơn nốt mẫu. Để dây dài hơn hoặc chùng hơn.`);
  },
  loud0(s, t) {
    const [lo, hi] = ends(t.sounds.map(r => r.amp)), n = count(DRUMS.small.f);
    if (lo === undefined) return no("Kéo dùi lên rồi thả để đánh. Đánh nhẹ một tiếng, mạnh một tiếng rồi so hai đường.");
    if (lo === hi) return no(`Biên độ ${lo} ô, ${n} dao động trong 0,01 giây. Giờ đánh ${lo > 3 ? "nhẹ" : "mạnh"} hơn hẳn rồi so hai đường.`);
    return yes(`Đánh mạnh hơn thì biên độ lớn hơn (${lo} ô thành ${hi} ô), nên tiếng to hơn. Cả hai lần đều ${n} dao động trong 0,01 giây (${DRUMS.small.f} Hz), nên tiếng không cao lên.`);
  },
  loud1(s, t) {
    const last = id => t.sounds.filter(r => r.drum === id).at(-1), big = last("big"), small = last("small");
    if (!big && !small) return no("Đánh cả hai trống. Kéo dùi lên càng cao thì đánh càng mạnh.");
    if (!big || !small) { const r = big ?? small; return no(`${cap(DRUMS[r.drum].name)}: ${count(r.f)} dao động trong 0,01 giây, biên độ ${r.amp} ô. Giờ đánh ${DRUMS[big ? "small" : "big"].name}.`); }
    const low = `${count(big.f)} dao động so với ${count(small.f)} trong 0,01 giây`;
    if (small.amp <= big.amp) return no(`Trống cái thấp hơn: ${low}. Giờ đánh trống cái thật nhẹ, trống con thật mạnh: trống nào to hơn?`, s.guess === "c");
    return yes(`Trống cái thấp (trầm) hơn: ${low}. Còn to hay nhỏ là do đánh: lần này trống con to hơn, biên độ ${small.amp} ô so với ${big.amp} ô.`);
  },
  match0: (s, t) => copy(s, t, (me, he) => `Cùng biên độ ${he.amp} ô nên to bằng nhau. Trong 0,01 giây, Nhắt có ${count(he.f)} dao động, em lúc đầu ${count(me.f)}: tần số lớn hơn nên cao hơn.`),
  match1: (s, t) => copy(s, t, (me, he) => `Cùng ${count(he.f)} dao động trong 0,01 giây nên cao bằng nhau. Biên độ của Nhắt ${he.amp} ô, của em lúc đầu ${me.amp} ô: biên độ lớn hơn nên to hơn.`),
  match2: (s, t) => copy(s, t, (me, he) => `So với em lúc đầu, Nhắt có ít dao động hơn (${count(he.f)} so với ${count(me.f)}) nên thấp hơn, biên độ lớn hơn (${he.amp} ô so với ${me.amp} ô) nên to hơn.`),
  path0(s) {
    const left = `Còn ${num(airLeft(s.strokes) * 100, 1)}% không khí`;
    if (heard(s.strokes) === 0) return yes(`${left}, gần như chân không: búa vẫn gõ mà Mèo không nghe thấy. Không có hạt nào chuyền dao động thì âm không truyền được. Âm không đi qua chân không.`);
    if (!s.strokes) return no("Kéo cần bơm lên rồi thả. Mỗi lần kéo, không khí trong lọ còn một nửa.");
    return no(`${left}, tiếng chuông nghe ${s.strokes > 2 ? "rất nhỏ" : "nhỏ đi"}, dù búa vẫn gõ đều. Hút tiếp xem sao.`, s.guess !== "c" && s.strokes > 2);
  },
  path1(s, t) {
    if (!t.raced) return no("Kéo búa ra rồi thả để gõ vào tấm sắt. Ba đường cùng dài 3,4 m.");
    const sec = id => num(raceTime(id), 4);
    return yes(`Thép về nhất (${sec("steel")} giây), rồi nước (${sec("water")} giây), sau cùng là không khí (${sec("air")} giây). Hạt trong chất rắn gắn chặt với nhau nên chuyền dao động nhanh nhất.`);
  },
};
const ends = list => (list.length ? [Math.min(...list), Math.max(...list)] : [undefined, undefined]);

function copy(s, t, why) {
  const r = t.sounds.at(-1), he = goalSound(s);
  if (!r) return no("Giờ chép lại tiếng của Nhắt: chọn phím, kéo dây rồi thả, sao cho nét liền trùng nét đứt.");
  if (r.f === he.f && r.amp === he.amp) return yes(`Trùng khít! ${why(firstSound(s), he)}`);
  const parts = [];
  if (r.f !== he.f) parts.push(`Em có ${count(r.f)} dao động, Nhắt có ${count(he.f)}: ${r.f < he.f ? "bấm cho dây ngắn hơn" : "để dây dài hơn"}.`);
  if (r.amp !== he.amp) parts.push(`Biên độ của em ${r.amp} ô, của Nhắt ${he.amp} ô: kéo dây ${r.amp < he.amp ? "mạnh" : "nhẹ"} tay hơn.`);
  return no(parts.join(" "));
}

/** One sentence for the open bench. */
export function describe(s) {
  const f = frequency(s), who = EAR_IDS.filter(id => hears(id, f)).map(id => EARS[id].name.toLowerCase());
  const range = ["dưới khoảng 20 Hz: hạ âm, người không nghe được", "người nghe được", "trên khoảng 20 000 Hz: siêu âm, người không nghe được"][soundClass(f)];
  return `${num(f)} Hz, ${range}. ${who.length ? `Nghe được: ${who.join(", ")}.` : "Trong năm loài này, không ai nghe được."}`;
}

// ---------- progress and state from outside ----------
const ALL = JOB_IDS.flatMap(id => JOBS[id].parts.map((_, i) => `${id}${i}`));
export const doneList = s => (typeof s.done === "string" ? s.done.split(" ").filter(Boolean) : []);
export const jobDone = (s, id) => JOBS[id].parts.every((_, i) => doneList(s).includes(`${id}${i}`));
/** Remember a solved question; true when that finishes the whole job for the first time. */
export function markDone(s) {
  const key = `${s.job}${s.part}`, list = doneList(s);
  if (!ALL.includes(key) || list.includes(key)) return false;
  s.done = ALL.filter(k => k === key || list.includes(k)).join(" ");
  return jobDone(s, s.job);
}

const NUMBERS = {
  bit: BIT, power: FORCE, pull: FORCE, fret: { min: 0, max: FRETS.length - 1, step: 1 }, strokes: STROKES,
  logFrequency: { min: 0.5, max: 5, step: 0.01 }, amplitude: { min: 0.1, max: 10, step: 0.1 },
};
const CHOICES = { touch: TOUCHES, drum: Object.keys(DRUMS), medium: Object.keys(MEDIA) };

/** Only what a learner could have reached: a known question, and only the things that question lets one change. */
export function sanitize(incoming, base = initialState()) {
  const src = incoming && typeof incoming === "object" ? incoming : {}, out = { ...base };
  if (typeof src.done === "string") { const list = src.done.slice(0, 400).split(" "); out.done = ALL.filter(k => list.includes(k)).join(" "); }
  startJob(out, has(JOBS, src.job) ? src.job : "source", [1, 2].includes(src.part) ? src.part : 0);
  if (out.job === "match" && [2, 3].includes(src.songNo)) { out.songNo = src.songNo; [out.fret, out.pull] = songOf(out).mine; }
  choose(out, src.guess);
  if (locked(out)) return out;
  for (const [key, range] of Object.entries(NUMBERS)) if (canChange(out, key) && Number.isFinite(src[key])) out[key] = snap(src[key], range);
  for (const [key, list] of Object.entries(CHOICES)) if (canChange(out, key) && list.includes(src[key])) out[key] = src[key];
  if (canChange(out, "tight") && typeof src.tight === "boolean") out.tight = src.tight;
  return out;
}
