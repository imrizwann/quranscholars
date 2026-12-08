// Builds public/templates/darslearn-quiz-template.xlsx, the spreadsheet instructors download
// from the quiz editor. Run only when the template needs to change; the generated file is
// committed. exceljs is deliberately not a project dependency, so install it in a temporary
// folder and point NODE_PATH at it:
//   mkdir /tmp/quiz-template && npm i --prefix /tmp/quiz-template exceljs@4.4.0
//   NODE_PATH=/tmp/quiz-template/node_modules node scripts/generate-quiz-template.mjs
// Column headings must match src/features/instructor-courses/quiz-import.js.
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";

const require = createRequire(resolve(process.env.NODE_PATH || ".", "noop.js"));
const ExcelJS = require("exceljs");
const output = resolve("public/templates/darslearn-quiz-template.xlsx");

const TEAL = "FF0F766E",
  TEAL_SOFT = "FFE7F1F0",
  INK = "FF18201D",
  MUTED = "FF68726D",
  LINE = "FFD9E1DD",
  ZEBRA = "FFF7FAF9",
  AMBER = "FFFDF3D8";
const LIMITS = { questions: 50, prompt: 1000, option: 400, explanation: 1000 };
const c = (...points) => String.fromCodePoint(...points);
const columns = [
  {
    header: "Question",
    key: "question",
    width: 52,
    note: `The question learners answer. Up to ${LIMITS.prompt} characters. Press Alt+Enter for a new line.`,
  },
  ...["A", "B", "C", "D", "E", "F"].map((letter, index) => ({
    header: letter,
    key: letter,
    width: 22,
    note:
      index < 2
        ? `Answer option ${letter}. Every question needs at least options A and B.`
        : `Answer option ${letter}. Optional: leave empty if not needed.`,
  })),
  {
    header: "Correct",
    key: "correct",
    width: 12,
    note: "The letter of the right option (A to F). For a true/false question, leave the options empty and choose TRUE or FALSE.",
  },
  {
    header: "Explanation",
    key: "explanation",
    width: 46,
    note: "Optional. Learners see it with the correct answer, after they pass or use all attempts.",
  },
];
const thin = { style: "thin", color: { argb: LINE } };
const border = { top: thin, left: thin, bottom: thin, right: thin };

function headingRow(sheet) {
  const row = sheet.getRow(1);
  row.height = 26;
  columns.forEach((column, index) => {
    const cell = row.getCell(index + 1);
    cell.value = column.header;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: TEAL } };
    cell.alignment = {
      vertical: "middle",
      horizontal: index === 0 || index === 8 ? "left" : "center",
      indent: index === 0 || index === 8 ? 1 : 0,
    };
    cell.border = border;
    cell.note = {
      texts: [{ text: column.note }],
      margins: { insetmode: "auto" },
    };
  });
}
function bodyRows(sheet, count, { validate }) {
  for (let r = 2; r <= count + 1; r++) {
    const row = sheet.getRow(r);
    row.height = 30;
    columns.forEach((column, index) => {
      const cell = row.getCell(index + 1);
      // Text format stops Excel turning answers such as 1/2 or 3-4 into dates or numbers.
      cell.numFmt = "@";
      cell.alignment = {
        vertical: "top",
        wrapText: true,
        horizontal: index === 7 ? "center" : undefined,
      };
      cell.border = border;
      if (r % 2 === 1)
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: ZEBRA },
        };
      if (!validate) return;
      const limit =
        index === 0
          ? LIMITS.prompt
          : index === 8
            ? LIMITS.explanation
            : index === 7
              ? null
              : LIMITS.option;
      cell.dataValidation =
        index === 7
          ? {
              type: "list",
              allowBlank: true,
              formulae: ['"A,B,C,D,E,F,TRUE,FALSE"'],
              showErrorMessage: true,
              errorStyle: "stop",
              errorTitle: "Choose the correct answer",
              error:
                "Choose a letter from A to F, or TRUE or FALSE for a true/false question.",
              showInputMessage: true,
              promptTitle: "Correct answer",
              prompt: "The letter of the right option, or TRUE / FALSE.",
            }
          : {
              type: "textLength",
              operator: "lessThanOrEqual",
              allowBlank: true,
              formulae: [limit],
              showErrorMessage: true,
              errorStyle: "warning",
              errorTitle: "Text is too long",
              error: `Keep this under ${limit} characters, or DarsLearn will ask you to shorten it.`,
            };
    });
  }
}
function setup(sheet) {
  sheet.columns = columns.map(({ key, width }) => ({ key, width }));
  sheet.views = [
    { state: "frozen", ySplit: 1, activeCell: "A2", showGridLines: false },
  ];
  headingRow(sheet);
}

const book = new ExcelJS.Workbook();
book.creator = "DarsLearn";
book.title = "DarsLearn quiz template";
book.created = book.modified = new Date("2026-12-02T00:00:00Z");

const questions = book.addWorksheet("Questions", {
  properties: { tabColor: { argb: TEAL } },
});
setup(questions);
bodyRows(questions, LIMITS.questions, { validate: true });

const example = book.addWorksheet("Example", {
  properties: { tabColor: { argb: "FFC98A10" } },
});
setup(example);
const arabicQuestion = c(
  0x645,
  0x627,
  0x20,
  0x62d,
  0x631,
  0x641,
  0x20,
  0x627,
  0x644,
  0x62d,
  0x644,
  0x642,
  0x61f,
);
[
  [
    "Which letter is pronounced from the throat?",
    "Ha",
    "Ba",
    "Mim",
    "",
    "",
    "",
    "A",
    "Ha is one of the six throat letters.",
  ],
  [
    "Natural madd is held for two counts.",
    "",
    "",
    "",
    "",
    "",
    "",
    "TRUE",
    "A natural madd lasts two counts.",
  ],
  [arabicQuestion, c(0x62d), c(0x628), c(0x645), "", "", "", "A", ""],
].forEach((values, index) => {
  const row = example.getRow(index + 2);
  values.forEach((value, column) => {
    row.getCell(column + 1).value = value;
  });
});
bodyRows(example, 3, { validate: false });
for (let column = 1; column <= 9; column++) {
  const cell = example.getRow(4).getCell(column);
  if (column !== 8)
    cell.alignment = {
      ...cell.alignment,
      horizontal: "right",
      readingOrder: "rtl",
    };
}
example.getCell("A6").value =
  "This sheet is an example. Write your questions on the Questions sheet.";
example.getCell("A6").font = { italic: true, color: { argb: MUTED } };

const guide = book.addWorksheet("How to use", {
  properties: { tabColor: { argb: MUTED } },
});
guide.columns = [{ width: 4 }, { width: 100 }];
guide.views = [{ showGridLines: false }];
guide.getCell("B2").value = "How to add questions to your DarsLearn quiz";
guide.getCell("B2").font = { bold: true, size: 16, color: { argb: TEAL } };
const steps = [
  "On the Questions sheet, write one question per row, starting under the teal headings.",
  "Put the answer options in columns A to F. Two options are the minimum and six the maximum.",
  "In the Correct column, choose the letter of the right option.",
  "For a true/false question, leave the options empty and choose TRUE or FALSE as the correct answer.",
  "Add an explanation if you like. Learners see it with the correct answer.",
  `A quiz holds up to ${LIMITS.questions} questions. Each question has exactly one correct answer.`,
  "When you are done, select the filled rows together with the headings, and copy them (Ctrl+C, or Cmd+C on a Mac).",
  "In DarsLearn, open Manage quiz, choose Add questions in bulk, paste into Paste questions, and select Check questions.",
  "Review every question and answer, especially any Quran text, before adding them and saving the quiz.",
];
steps.forEach((text, index) => {
  const row = guide.getRow(index + 4);
  row.getCell(1).value = index + 1;
  row.getCell(1).font = { bold: true, color: { argb: TEAL } };
  row.getCell(1).alignment = { vertical: "top", horizontal: "center" };
  row.getCell(2).value = text;
  row.getCell(2).font = { color: { argb: INK } };
  row.getCell(2).alignment = { vertical: "top", wrapText: true };
  row.height = 22;
});
guide.getCell("B14").value =
  "Tip: Google Sheets works too. Open this file there, fill it in the same way, then copy and paste.";
guide.getCell("B14").font = { italic: true, color: { argb: MUTED } };
guide.getCell("B14").fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: AMBER },
};
guide.getCell("B2").fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: TEAL_SOFT },
};

book.views = [{ activeTab: 0 }];
await mkdir(resolve("public/templates"), { recursive: true });
await book.xlsx.writeFile(output);
console.log(`Wrote ${output}`);
