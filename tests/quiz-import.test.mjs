import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  parseQuizInput,
  parseCells,
  quizToText,
  aiInstructions,
  MAX_PASTE_LENGTH,
} from "../src/features/instructor-courses/quiz-import.js";
import {
  QUIZ_LIMITS,
  cleanQuizText,
  questionProblems,
} from "../src/features/instructor-courses/quiz-rules.js";
import { validateQuizDraft } from "../src/features/instructor-courses/quiz-draft.js";

// Characters are written as code points so this file stays plain ASCII.
const c = (...points) => String.fromCodePoint(...points);
const ALIF_MADDAH = c(0x627, 0x653),
  LAM_SHADDA_FATHA = c(0x644, 0x651, 0x64e),
  BOM = c(0xfeff);
const ready = (result) =>
  result.items
    .filter((item) => !item.problems.length)
    .map((item) => item.question);
const problems = (result) =>
  result.items.map((item) =>
    item.problems.map((problem) => problem.message).join(" | "),
  );

test("a typical AI reply is read, with its introduction and closing remark shown as ignored", () => {
  const result = parseQuizInput(`Sure! Here are your questions:

**1. Which letter is pronounced from the throat?**
A) Ha *
B) Ba
C) Mim
Explanation: Ha is one of the throat letters.

2. How many counts is a natural madd?
A. One
B. Two
C. Four
Answer: B

### 3. The Quran was revealed in Arabic.
Answer: True

4) Which are nasal sounds?
a) Ghunnah *
b) Qalqalah *

Let me know if you would like more questions!`);
  assert.equal(result.format, "text");
  assert.deepEqual(ready(result), [
    {
      prompt: "Which letter is pronounced from the throat?",
      options: ["Ha", "Ba", "Mim"],
      correctOption: 0,
      explanation: "Ha is one of the throat letters.",
    },
    {
      prompt: "How many counts is a natural madd?",
      options: ["One", "Two", "Four"],
      correctOption: 1,
      explanation: "",
    },
    {
      prompt: "The Quran was revealed in Arabic.",
      options: ["True", "False"],
      correctOption: 0,
      explanation: "",
    },
  ]);
  assert.match(problems(result)[3], /More than one option is marked correct/);
  assert.deepEqual(result.ignored, [
    "Sure! Here are your questions:",
    "Let me know if you would like more questions!",
  ]);
});

test("Arabic and Urdu text is kept exactly, with Arabic numbering, option letters and Windows line endings", () => {
  const [alif, ba, jim] = [c(0x623), c(0x628), c(0x62c)];
  const arabicOne = c(0x661);
  const text = `${BOM}${arabicOne}. ${ALIF_MADDAH} ${LAM_SHADDA_FATHA}?\r\n${alif}) ${ALIF_MADDAH} *\r\n${ba}) ${LAM_SHADDA_FATHA}\r\n${jim}) ${c(0x645)}\r\nExplanation: ${ALIF_MADDAH}\r\n`;
  const [question] = ready(parseQuizInput(text));
  assert.equal(question.prompt, `${ALIF_MADDAH} ${LAM_SHADDA_FATHA}?`);
  assert.deepEqual(question.options, [ALIF_MADDAH, LAM_SHADDA_FATHA, c(0x645)]);
  assert.equal(question.correctOption, 0);
  assert.notEqual(
    question.prompt,
    question.prompt.normalize("NFC"),
    "the text is not normalized",
  );
});

test("unnumbered questions separated by blank lines, bullets, multi-line text and answer forms are understood", () => {
  const result = parseQuizInput(`What is the first surah?
It opens the Quran.
- Al-Fatiha (correct)
- Al-Baqarah

Which is a heavy letter?
A) Qaf
B) Ta
Correct answer: A) Qaf
Explanation: Qaf is always heavy.
It never becomes light.`);
  assert.deepEqual(ready(result), [
    {
      prompt: "What is the first surah?\nIt opens the Quran.",
      options: ["Al-Fatiha", "Al-Baqarah"],
      correctOption: 0,
      explanation: "",
    },
    {
      prompt: "Which is a heavy letter?",
      options: ["Qaf", "Ta"],
      correctOption: 0,
      explanation: "Qaf is always heavy.\nIt never becomes light.",
    },
  ]);
});

test("each problem is reported on its own question without blocking the others", () => {
  const long = "x".repeat(QUIZ_LIMITS.prompt + 1);
  const result = parseQuizInput(`1. No answer marked
A) One
B) Two

2. Duplicate options
A) Same answer *
B) same  ANSWER

3. ${long}
A) One *
B) Two

4. Too many options
A) 1 *
B) 2
C) 3
D) 4
E) 5
F) 6
G) 7

5. Answer does not exist
A) One
B) Two
Answer: D

6. Marked and answer disagree
A) One *
B) Two
Answer: B

7. One option only
A) Lonely *

8. A fine question
A) Yes *
B) No`);
  const messages = problems(result);
  assert.match(messages[0], /Mark the correct option/);
  assert.match(messages[1], /repeats another option/);
  assert.match(messages[2], /between 3 and 1,000 characters/);
  assert.match(messages[3], /most 6 options|2 to 6 answer options/);
  assert.match(messages[4], /does not match any option/);
  assert.match(messages[5], /disagree/);
  assert.match(messages[6], /2 to 6 answer options/);
  assert.equal(messages[7], "");
  assert.equal(ready(result).length, 1);
});

test("spreadsheet cells are read by their headings, including quoted cells and true/false rows", () => {
  const rows = [
    ["Explanation", "Question", "Correct", "A", "B", "C"],
    ['Because "Ha" is deep', '"Line one\nline two"', "a", "Ha", "Ba", ""],
    ["", "Madd is two counts", "TRUE", "", "", ""],
    ["", "Pick the second", "2", "One", "Two", "Three"],
    ["", "Pick by text", "three", "One", "Two", "Three"],
    ["", "", "", "", "", ""],
    ["", "Broken", "Z", "One", "Two", ""],
  ];
  const tsv = rows
    .map((row) =>
      row
        .map((cell) =>
          cell.includes("\n") || cell.includes('"')
            ? cell.startsWith('"')
              ? cell
              : `"${cell.replace(/"/g, '""')}"`
            : cell,
        )
        .join("\t"),
    )
    .join("\r\n");
  const result = parseQuizInput(tsv);
  assert.equal(result.format, "spreadsheet");
  assert.deepEqual(ready(result), [
    {
      prompt: "Line one\nline two",
      options: ["Ha", "Ba"],
      correctOption: 0,
      explanation: 'Because "Ha" is deep',
    },
    {
      prompt: "Madd is two counts",
      options: ["True", "False"],
      correctOption: 0,
      explanation: "",
    },
    {
      prompt: "Pick the second",
      options: ["One", "Two", "Three"],
      correctOption: 1,
      explanation: "",
    },
    {
      prompt: "Pick by text",
      options: ["One", "Two", "Three"],
      correctOption: 2,
      explanation: "",
    },
  ]);
  assert.match(problems(result).at(-1), /does not match any option/);
  assert.deepEqual(parseCells('a\t"b""c"\n\t\n'), [["a", 'b"c']]);
});

test("the Excel template is served, and rows copied with the headings import cleanly, even with rows above them", () => {
  const file = readFileSync("public/templates/darslearn-quiz-template.xlsx");
  assert.equal(
    file.subarray(0, 2).toString("latin1"),
    "PK",
    "an .xlsx file is a zip archive",
  );
  const copied = [
    "DarsLearn quiz",
    "Question\tA\tB\tC\tD\tE\tF\tCorrect\tExplanation",
    "Which letter is from the throat?\tHa\tBa\t\t\t\t\tA\tBecause",
    "Madd is two counts.\t\t\t\t\t\t\tTRUE\t",
  ].join("\r\n");
  assert.deepEqual(
    ready(parseQuizInput(copied)).map((question) => [
      question.options.length,
      question.correctOption,
    ]),
    [
      [2, 0],
      [2, 0],
    ],
  );
});

test("a chat reply copied as displayed, without list numbers or blank lines, still splits into questions", () => {
  const copied = [
    "Here are your questions:",
    "Which letter is pronounced from the throat?",
    "A) Ha *",
    "B) Ba",
    "C) Mim",
    "Explanation: Ha is a throat letter.",
    "How many counts is a natural madd?",
    "A) One",
    "B) Two *",
    "C) Four",
    "Explanation: It lasts two counts.",
    "The Quran was revealed in Arabic.",
    "Answer: True",
    "Let me know if you need more!",
  ].join("\n");
  const result = parseQuizInput(copied);
  assert.deepEqual(
    ready(result).map((question) => [
      question.prompt,
      question.correctOption,
      question.explanation,
    ]),
    [
      [
        "Which letter is pronounced from the throat?",
        0,
        "Ha is a throat letter.",
      ],
      ["How many counts is a natural madd?", 1, "It lasts two counts."],
      ["The Quran was revealed in Arabic.", 0, ""],
    ],
  );
  assert.equal(
    result.items.length,
    3,
    "the opening and closing remarks are not questions",
  );
  assert.deepEqual(result.ignored, [
    "Here are your questions:",
    "Let me know if you need more!",
  ]);
  const fenced = [
    "```text",
    "Q1. First?",
    "A) Yes *",
    "B) No",
    "",
    "Q2. Second?",
    "A) Yes",
    "B) No *",
    "```",
  ].join("\n");
  assert.deepEqual(
    ready(parseQuizInput(fenced)).map((question) => question.correctOption),
    [0, 1],
  );
});

test("copied questions paste back unchanged", () => {
  const questions = [
    {
      prompt: "First line\nsecond line",
      options: ["Ha", "Ba", "Mim"],
      correctOption: 2,
      explanation: "Because\nit is.",
    },
    {
      prompt: `${ALIF_MADDAH}?`,
      options: ["True", "False"],
      correctOption: 1,
      explanation: "",
    },
    {
      prompt: "Six options",
      options: ["1", "2", "3", "4", "5", "6"],
      correctOption: 5,
      explanation: "",
    },
  ];
  assert.deepEqual(ready(parseQuizInput(quizToText(questions))), questions);
});

test("AI instructions are bounded, and the example they ask for is itself valid", () => {
  const text = aiInstructions({
    topic: `  Throat letters\n${c(0)}${"x".repeat(300)}`,
    count: 500,
    language: "Klingon",
  });
  assert.match(
    text,
    /^Write 50 multiple-choice quiz questions about: Throat letters x+$/m,
  );
  assert(text.split("\n")[0].length < 260, "the topic is capped");
  assert.match(text, /in English\./);
  assert.match(
    aiInstructions({ topic: "Madd", count: "7", language: "Urdu" }),
    /^Write 7 .*\n.*in Urdu\./,
  );
  assert.match(text, /inside ONE code block/);
  assert.match(text, /"Q1\."/);
  // The example reply, code fences included, reads as two valid questions.
  const example = text.slice(text.indexOf("```text"));
  assert.equal(ready(parseQuizInput(example)).length, 2);
});

test("shared rules match the API: control characters removed, limits and quiz size enforced", () => {
  assert.equal(
    cleanQuizText(`a${c(0)}b${c(0x7f)}c\r\n\r\n\r\nd`, { multiline: true }),
    "ab c\n\nd".replace(" ", ""),
  );
  assert.equal(cleanQuizText("one\ttwo\nthree"), "one two three");
  assert.deepEqual(
    questionProblems({
      prompt: "Fine question",
      options: ["Yes", "No"],
      correctOption: 1,
      explanation: "x".repeat(QUIZ_LIMITS.explanation + 1),
    }).map((problem) => problem.field),
    ["explanation"],
  );
  const question = {
    prompt: "Question",
    options: ["Yes", "No"],
    correctOption: 0,
    explanation: "",
  };
  const draft = (count) => ({
    title: "Quiz",
    passingPercent: 70,
    questions: Array.from({ length: count }, () => ({ ...question })),
  });
  assert.equal(validateQuizDraft(draft(QUIZ_LIMITS.questions)), null);
  assert.match(
    validateQuizDraft(draft(QUIZ_LIMITS.questions + 1)).message,
    /up to 50 questions/,
  );
  assert.equal(parseQuizInput("").items.length, 0);
  assert.equal(parseQuizInput("   \n\n ").items.length, 0);
  assert.equal(MAX_PASTE_LENGTH, 200_000);
});
