// Textbook lessons. books/<series>.json is the only place that holds lesson numbers and titles;
// a manifest names a lesson by reference: "<series>/<book>/<lesson>", e.g. "kntt/khtn-8/3".
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const dir = join(resolve(import.meta.dirname, ".."), "books");
export const FITS = ["main", "related"]; // main: the lesson teaches this. related: a teacher could open the sim there.

/** { kntt: { name, books, lessons }, ... } */
export const loadBooks = (from = dir) =>
  Object.fromEntries(readdirSync(from).filter(f => f.endsWith(".json")).sort().map(f => [f.slice(0, -5), JSON.parse(readFileSync(join(from, f), "utf8"))]));

/** Everything a filter needs about one lesson, or null when the reference points nowhere. */
export function resolveLesson(books, ref) {
  const [series, book, number, ...rest] = String(ref).split("/");
  if (rest.length || !Object.hasOwn(books, series)) return null;
  const s = books[series];
  const key = `${book}/${number}`;
  if (!Object.hasOwn(s.books, book) || !Object.hasOwn(s.lessons, key)) return null;
  const b = s.books[book], l = s.lessons[key];
  return { ref, series, seriesName: s.name, subject: b.subject, grade: b.grade, module: b.module === true, volume: l.volume, lesson: Number(number), title: l.title, checked: l.checked };
}

/** Grades follow from the main lessons; related ones count only when there is no main one. */
export function gradesOf(lessons) {
  const main = lessons.filter(l => l.fit === "main");
  return [...new Set((main.length ? main : lessons).map(l => l.grade))].sort((a, b) => a - b);
}

/** Problems with one manifest's `lessons`, as text. */
export function lessonProblems(books, manifest) {
  const list = manifest.lessons;
  if (!Array.isArray(list)) return ["manifest.lessons is missing"];
  if (!list.length) return manifest.status === "approved" ? ["an approved sim needs at least one textbook lesson"] : manifest.lessonsNote ? [] : ["no lesson: say why in manifest.lessonsNote"];
  const problems = [];
  const found = list.map(l => ({ ...resolveLesson(books, l?.ref), ref: l?.ref, fit: l?.fit }));
  for (const l of found) {
    if (!l.title) problems.push(`lesson "${l.ref}" is not in books/`);
    if (!FITS.includes(l.fit)) problems.push(`lesson "${l.ref}" needs fit ${FITS.join(" | ")}`);
    if (manifest.status === "approved" && l.title && !l.checked) problems.push(`lesson "${l.ref}" is not checked, an approved sim needs checked lessons`);
  }
  if (new Set(found.map(l => l.ref)).size !== found.length) problems.push("the same lesson is listed twice");
  const known = found.filter(l => l.title);
  if (known.length && JSON.stringify(gradesOf(known)) !== JSON.stringify(manifest.grades)) problems.push(`grades ${JSON.stringify(manifest.grades)} differ from the lessons' grades ${JSON.stringify(gradesOf(known))}`);
  return problems;
}
