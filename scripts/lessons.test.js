import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gradesOf, lessonProblems, loadBooks, resolveLesson } from "./lessons.mjs";

const root = resolve(import.meta.dirname, "..");
const books = loadBooks();
const demo = { x: { name: "X", books: { "khtn-8": { subject: "Khoa học tự nhiên", grade: 8 }, "hoa-hoc-10": { subject: "Hóa học", grade: 10 } }, lessons: { "khtn-8/3": { title: "A", volume: null, checked: true }, "hoa-hoc-10/1": { title: "B", volume: null, checked: false } } } };

test("a reference resolves to series, subject, grade, volume, number and title", () => {
  assert.deepEqual(resolveLesson(demo, "x/khtn-8/3"), { ref: "x/khtn-8/3", series: "x", seriesName: "X", subject: "Khoa học tự nhiên", grade: 8, module: false, volume: null, lesson: 3, title: "A", checked: true });
  assert.equal(resolveLesson({ x: { ...demo.x, books: { "khtn-8": { ...demo.x.books["khtn-8"], module: true } } } }, "x/khtn-8/3").module, true); // Chuyên đề học tập
  for (const bad of ["x/khtn-8/4", "y/khtn-8/3", "x/khtn-8", "x/khtn-8/3/1", "__proto__/a/b", "x/constructor/3", undefined]) assert.equal(resolveLesson(demo, bad), null);
});

test("grades come from the main lessons, or from the related ones when there is no main one", () => {
  const main = grade => ({ grade, fit: "main" }), related = grade => ({ grade, fit: "related" });
  assert.deepEqual(gradesOf([main(10), main(8), related(4), main(10)]), [8, 10]);
  assert.deepEqual(gradesOf([related(11), related(9)]), [9, 11]);
});

test("a manifest without lessons, with a wrong reference or other grades is reported", () => {
  const ok = { status: "needs-rework", grades: [8], lessons: [{ ref: "x/khtn-8/3", fit: "main" }, { ref: "x/hoa-hoc-10/1", fit: "related" }] };
  assert.deepEqual(lessonProblems(demo, ok), []);
  assert.equal(lessonProblems(demo, { ...ok, lessons: undefined }).length, 1);
  assert.equal(lessonProblems(demo, { ...ok, lessons: [] }).length, 1);
  assert.equal(lessonProblems(demo, { ...ok, lessons: [], lessonsNote: "not in the programme" }).length, 0);
  assert.equal(lessonProblems(demo, { ...ok, grades: [8, 10] }).length, 1);
  assert.equal(lessonProblems(demo, { ...ok, lessons: [...ok.lessons, { ref: "x/khtn-8/99", fit: "main" }] }).length, 1);
  assert.equal(lessonProblems(demo, { ...ok, lessons: [ok.lessons[0], ok.lessons[0]] }).length, 1);
  assert.equal(lessonProblems(demo, { ...ok, status: "approved" }).length, 1); // hoa-hoc-10/1 is not checked
});

test("books: every lesson belongs to a book, maths names its volume, checked means two sites", () => {
  for (const [id, series] of Object.entries(books)) {
    assert.ok(series.name && series.publisher, id);
    for (const [key, l] of Object.entries(series.lessons)) {
      const [book, number] = key.split("/");
      assert.ok(series.books[book], `${id}/${key}`);
      assert.match(number, /^[1-9]\d*$/, `${id}/${key}`);
      assert.ok(l.title && !/^Bài \d/.test(l.title) && l.title === l.title.trim(), `${id}/${key}`);
      if (/^toan-/.test(book)) assert.ok([1, 2].includes(l.volume), `${id}/${key} needs a volume`);
      else assert.equal(l.volume, null, `${id}/${key}`);
      if (l.checked) assert.ok(new Set(l.sources.map(u => new URL(u).hostname.replace(/^www\./, ""))).size >= 2, `${id}/${key} needs two sites`);
    }
  }
});

test("every sim names its lessons, and its grades follow from them", () => {
  for (const slug of readdirSync(join(root, "sims"))) {
    const manifest = JSON.parse(readFileSync(join(root, "sims", slug, "manifest.json"), "utf8"));
    assert.deepEqual(lessonProblems(books, manifest), [], slug);
  }
});
