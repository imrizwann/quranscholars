import {
  QUIZ_LIMITS,
  cleanQuestion,
  cleanQuizText,
  optionKey,
  questionProblems,
} from "./quiz-rules.js";

// Reads questions pasted as text (typed, or from an AI assistant) or as cells copied from a
// spreadsheet. Nothing here is trusted: every question is checked with the same rules as the
// editor, and the API checks again on save.
export const MAX_PASTE_LENGTH = 200_000;
// Characters are written as code points so this file stays plain ASCII.
const c = (...points) => String.fromCodePoint(...points);
const BOM = c(0xfeff);
const letterIndex = (value) => "ABCDEF".indexOf(value.toUpperCase());

// Arabic option markers in abjad order (alif-hamza, ba, jim, dal, ha, waw), and Arabic-Indic digits.
const ARABIC_LETTERS = [
  c(0x623),
  c(0x628),
  c(0x62c),
  c(0x62f),
  c(0x647),
  c(0x648),
];
const DIGITS = `0-9${c(0x660)}-${c(0x669)}${c(0x6f0)}-${c(0x6f9)}`;
const QUESTION = new RegExp(
  `^(?:q(?:uestion)?\\s*)?[${DIGITS}]{1,3}\\s*[).:-]\\s*(.*)$`,
  "i",
);
const QUESTION_LABEL = new RegExp(
  `^q(?:uestion)?\\s*[${DIGITS}]{1,3}\\s*$`,
  "i",
);
// Letters beyond F are read too, so a seventh option is reported rather than ignored.
const OPTION = new RegExp(
  `^\\(?([A-Ja-j]|[${ARABIC_LETTERS.join("")}])\\s*[).:-]\\s+(.+)$`,
);
const BULLET = new RegExp(`^[-${c(0x2022)}]\\s+(.+)$`);
const ANSWER = /^(?:correct\s+)?answers?\s*[:-]\s*(.+)$/i;
const EXPLANATION = /^(?:explanation|reason)\s*[:-]\s*(.*)$/i;
const MARKED = new RegExp(
  `\\s*(?:\\*|\\(correct\\)|${c(0x2713)}|${c(0x2714)})\\s*$`,
  "i",
);
const TRUE_FALSE = { true: 0, false: 1 };
const PREAMBLE =
  /^(?:sure|certainly|of course|absolutely|okay|ok|great|here (?:are|is)|below (?:are|is))\b.*[:.!]$/i;

// AI replies often add markdown emphasis, headings or quotes; they carry no meaning here.
const tidy = (line) =>
  line
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/^#{1,6}\s+/, "")
    .replace(/^\s*>\s?/, "")
    .trim();
const optionPosition = (marker) => {
  const latin = letterIndex(marker);
  return latin >= 0 ? latin : ARABIC_LETTERS.indexOf(marker);
};

// Applies the shared rules. Problems found while reading (such as two answers marked
// correct) come first and replace the generic "choose the correct answer" message.
function finishQuestion(raw, parsedProblems = []) {
  const question = cleanQuestion({
    ...raw,
    options: raw.options.slice(0, QUIZ_LIMITS.options),
  });
  const problems = [...parsedProblems];
  for (const problem of questionProblems(question)) {
    if (
      problem.field === "correctOption" &&
      problems.some((item) => item.field === "correctOption")
    )
      continue;
    problems.push(
      problem.field === "correctOption" &&
        question.options.length >= QUIZ_LIMITS.minOptions
        ? {
            field: "correctOption",
            message:
              'Mark the correct option with " *" at the end of its line, or add a line such as "Answer: B".',
          }
        : problem,
    );
  }
  return { question, problems };
}

function answerIndex(item, options) {
  const answer = cleanQuizText(item.answer).replace(/\.$/, "");
  const trueFalse = TRUE_FALSE[answer.toLowerCase()];
  if (!options.length && trueFalse !== undefined) {
    options.push("True", "False");
    return { index: trueFalse };
  }
  if (/^\(?[A-Fa-f]\)?\s*(?:,|&|and)\s*\(?[A-Fa-f]\)?/i.test(answer))
    return { problem: "Only one answer can be correct. Mark a single option." };
  // "B", "(B)", "B)" or "B) the option text".
  const marker = /^\(?(\S)\)?(?:[).:]?\s.*)?$/u.exec(answer)?.[1] || "";
  const byMarker = item.markers.findIndex(
    (value) => value && value.toUpperCase() === marker.toUpperCase(),
  );
  if (byMarker >= 0) return { index: byMarker };
  const byText = options.findIndex(
    (option) => optionKey(option) === optionKey(answer),
  );
  if (byText >= 0) return { index: byText };
  const position = answer.length === 1 ? optionPosition(answer) : -1;
  if (position >= 0 && position < options.length) return { index: position };
  return {
    problem: `The answer "${answer.slice(0, 40)}" does not match any option.`,
  };
}

function finishText(item) {
  const options = item.options.map((option) => cleanQuizText(option));
  const problems = [];
  let correctOption = -1;
  if (item.answer !== null) {
    const found = answerIndex(item, options);
    if (found.problem)
      problems.push({ field: "correctOption", message: found.problem });
    else correctOption = found.index;
  }
  const marked = item.marked.flatMap((value, index) => (value ? [index] : []));
  if (marked.length > 1)
    problems.push({
      field: "correctOption",
      message: "More than one option is marked correct. Mark a single option.",
    });
  else if (marked.length === 1) {
    if (correctOption >= 0 && correctOption !== marked[0])
      problems.push({
        field: "correctOption",
        message: "The marked option and the Answer line disagree.",
      });
    correctOption = marked[0];
  }
  if (options.length > QUIZ_LIMITS.options)
    problems.push({
      field: "options",
      message: `Use at most ${QUIZ_LIMITS.options} options.`,
    });
  return finishQuestion(
    {
      prompt: item.prompt.join("\n"),
      options,
      correctOption,
      explanation: item.explanation ?? "",
    },
    problems,
  );
}

function parseText(text) {
  const lines = text.split("\n");
  // With numbered questions, a question starts only at a number; text before the first
  // number (an AI's introduction, for example) is ignored.
  const numbered = lines.some(
    (line) => QUESTION.test(tidy(line)) || QUESTION_LABEL.test(tidy(line)),
  );
  const items = [],
    ignored = [];
  // Code fences (an AI's copyable block) and horizontal rules are treated as blank lines.
  const tidied = lines
    .map((line) => (/^\s*(?:`{3,}|~{3,})/.test(line) ? "" : tidy(line)))
    .map((line) => (/^(?:-{3,}|_{3,}|\*{3,})$/.test(line) ? "" : line));
  // Copying a chat reply often drops list numbers and blank lines. A line directly followed by
  // an option or an Answer line, once the previous question has its options, starts a question.
  const opensQuestion = (index) => {
    const next = tidied.slice(index + 1).find(Boolean);
    return Boolean(next) && (OPTION.test(next) || ANSWER.test(next));
  };
  let current = null,
    blank = false,
    section = "prompt",
    started = !numbered;
  // Without numbers, a lone line with no options or answer (an AI's opening or closing
  // remark) is listed as ignored instead of becoming a broken question.
  const settle = () => {
    if (
      numbered ||
      !current ||
      current.options.length ||
      current.answer !== null ||
      current.explanation !== null
    )
      return;
    items.pop();
    ignored.push(...current.prompt);
  };
  const start = (prompt) => {
    settle();
    current = {
      prompt: prompt ? [prompt] : [],
      options: [],
      markers: [],
      marked: [],
      answer: null,
      explanation: null,
    };
    items.push(current);
    section = "prompt";
  };
  for (const [index, line] of tidied.entries()) {
    if (!line) {
      blank = true;
      continue;
    }
    const question = QUESTION.exec(line);
    const option = OPTION.exec(line),
      bullet = !option && BULLET.exec(line);
    const answer = ANSWER.exec(line),
      explanation = EXPLANATION.exec(line);
    if (question || QUESTION_LABEL.test(line)) {
      started = true;
      start(question ? question[1] : "");
    }
    // A typical AI opening before the first question, such as "Here are your questions:".
    else if (!items.length && PREAMBLE.test(line)) ignored.push(line);
    else if (
      started &&
      current &&
      section !== "prompt" &&
      !option &&
      !bullet &&
      !answer &&
      !explanation &&
      opensQuestion(index)
    )
      start(line);
    else if (!started) ignored.push(line);
    else if (current && answer) {
      current.answer = answer[1];
      section = "answer";
    } else if (current && explanation) {
      current.explanation = explanation[1];
      section = "explanation";
    } else if (
      current &&
      (option || bullet) &&
      ["prompt", "options"].includes(section)
    ) {
      const value = option ? option[2] : bullet[1];
      current.marked.push(MARKED.test(value));
      current.options.push(value.replace(MARKED, ""));
      current.markers.push(option ? option[1] : null);
      section = "options";
    } else if (current && section === "prompt" && (!blank || numbered))
      current.prompt.push(line);
    else if (current && section === "explanation" && !blank)
      current.explanation += `\n${line}`;
    // Numbered text outside a question, such as an AI's closing remark, is shown to the
    // instructor as ignored rather than silently added to a question.
    else if (numbered) ignored.push(line);
    else start(line);
    blank = false;
  }
  settle();
  return { items: items.map(finishText), ignored };
}

// Cells copied from Excel or Google Sheets arrive as tab-separated text; cells containing
// tabs, quotes or line breaks are quoted, with quotes doubled.
export function parseCells(text) {
  const rows = [[]];
  let cell = "",
    quoted = false,
    atStart = true;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && atStart) {
      quoted = true;
      atStart = false;
    } else if (char === "\t") {
      rows.at(-1).push(cell);
      cell = "";
      atStart = true;
    } else if (char === "\n") {
      rows.at(-1).push(cell);
      rows.push([]);
      cell = "";
      atStart = true;
    } else {
      cell += char;
      atStart = false;
    }
  }
  rows.at(-1).push(cell);
  return rows.filter((row) => row.some((value) => value.trim()));
}

const HEADINGS = {
  question: /^(question|prompt)$/i,
  explanation: /^(explanation|reason)$/i,
  correct: /^(correct|correct answer|answer)$/i,
  option: /^(?:option\s*)?([a-f])$/i,
};
function parseSpreadsheet(text) {
  let rows = parseCells(text);
  let columns = {
    question: 0,
    options: [1, 2, 3, 4, 5, 6],
    correct: 7,
    explanation: 8,
  };
  // Instructors may copy a few rows above the headings; the heading row starts the data.
  const headingIndex = rows
    .slice(0, 5)
    .findIndex((row) =>
      row.some((value) => HEADINGS.question.test(value.trim())),
    );
  if (headingIndex > 0) rows = rows.slice(headingIndex);
  const headings = rows[0]?.map((value) => value.trim());
  if (headingIndex >= 0) {
    rows.shift();
    const find = (pattern) =>
      headings.findIndex((value) => pattern.test(value));
    columns = {
      question: find(HEADINGS.question),
      correct: find(HEADINGS.correct),
      explanation: find(HEADINGS.explanation),
      options: headings.flatMap((value, index) =>
        HEADINGS.option.test(value) ? [index] : [],
      ),
    };
  }
  return rows.map((row) => {
    const cell = (index, multiline = false) =>
      index >= 0 ? cleanQuizText(row[index] ?? "", { multiline }) : "";
    const options = columns.options.map((index) => cell(index)).filter(Boolean);
    const correct = cell(columns.correct);
    const problems = [];
    let correctOption = -1;
    const trueFalse = TRUE_FALSE[correct.toLowerCase()];
    if (!options.length && trueFalse !== undefined) {
      options.push("True", "False");
      correctOption = trueFalse;
    } else if (/^[A-Fa-f]$/.test(correct)) correctOption = letterIndex(correct);
    else if (/^[1-6]$/.test(correct)) correctOption = Number(correct) - 1;
    else if (correct)
      correctOption = options.findIndex(
        (option) => optionKey(option) === optionKey(correct),
      );
    if (!correct)
      problems.push({
        field: "correctOption",
        message: "Add the correct answer as a letter, such as B.",
      });
    else if (correctOption < 0 || correctOption >= options.length)
      problems.push({
        field: "correctOption",
        message: `The correct answer "${correct.slice(0, 40)}" does not match any option. Use a letter, such as B.`,
      });
    return finishQuestion(
      {
        prompt: cell(columns.question, true),
        options,
        correctOption,
        explanation: cell(columns.explanation, true),
      },
      problems,
    );
  });
}

// Returns one entry per question found, each with the cleaned question and its problems, and
// any lines that were not part of a question.
export function parseQuizInput(input) {
  const text = String(input ?? "")
    .replace(new RegExp(`^${BOM}`), "")
    .replace(/\r\n?/g, "\n");
  if (!text.trim()) return { format: "text", items: [], ignored: [] };
  const lines = text.split("\n").filter((line) => line.trim());
  const spreadsheet =
    lines.filter((line) => line.includes("\t")).length >=
    Math.ceil(lines.length / 2);
  return spreadsheet
    ? { format: "spreadsheet", items: parseSpreadsheet(text), ignored: [] }
    : { format: "text", ...parseText(text) };
}

// The paste format, so questions can be copied out, edited anywhere and pasted back.
export function quizToText(questions) {
  return questions
    .map((question, index) =>
      [
        `${index + 1}. ${cleanQuizText(question.prompt, { multiline: true })}`,
        ...question.options.map(
          (option, optionIndex) =>
            `${"ABCDEF"[optionIndex]}) ${cleanQuizText(option)}${optionIndex === Number(question.correctOption) ? " *" : ""}`,
        ),
        ...(cleanQuizText(question.explanation)
          ? [
              `Explanation: ${cleanQuizText(question.explanation, { multiline: true })}`,
            ]
          : []),
      ].join("\n"),
    )
    .join("\n\n");
}

export const AI_LANGUAGES = [
  "English",
  "Urdu",
  "Hindi",
  "Arabic",
  "Roman Urdu",
];
// Instructions an instructor copies into their own AI assistant. DarsLearn never sends
// course content to an AI service.
export function aiInstructions({ topic, count, language }) {
  const subject = cleanQuizText(topic).slice(0, 200);
  const total = Math.min(
    QUIZ_LIMITS.questions,
    Math.max(1, Math.trunc(Number(count)) || 10),
  );
  // Chat apps render "1." lines as lists and drop the numbers when the reply is copied, so the
  // reply uses "Q1." and comes in one code block, whose Copy button copies it exactly.
  return [
    `Write ${total} multiple-choice quiz questions about: ${subject}`,
    `Write the questions, options and explanations in ${AI_LANGUAGES.includes(language) ? language : "English"}.`,
    "",
    "Rules:",
    "- Put your whole answer inside ONE code block marked as text, with nothing before or after it, so it can be copied exactly with the code block's Copy button.",
    '- Start every question with "Q" and its number, for example "Q1.", "Q2.", "Q3.". Never use a numbered list.',
    "- Each question has 3 or 4 answer options and exactly one correct answer.",
    '- Label the options "A)", "B)", "C)", "D)" in English letters, whatever the language of the text.',
    '- True/False questions are allowed, with the options "A) True" and "B) False".',
    '- Mark the correct option by ending its line with " *".',
    '- After the options, add one line starting with "Explanation:" giving a short reason.',
    '- Keep the words "Q", "Explanation:" and the option letters in English exactly as shown.',
    "- Quote the Quran only when you are certain of the exact text, and give the surah and ayah number.",
    "- Inside the code block, use plain text only: no bold, headings or tables.",
    "- Leave one blank line between questions.",
    "",
    "Use exactly this format:",
    "",
    "```text",
    "Q1. Question text?",
    "A) First option",
    "B) Second option, the correct one *",
    "C) Third option",
    "D) Fourth option",
    "Explanation: A short reason.",
    "",
    "Q2. Next question?",
    "A) First option *",
    "B) Second option",
    "C) Third option",
    "Explanation: A short reason.",
    "```",
  ].join("\n");
}

export async function copyToClipboard(text) {
  if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
  await navigator.clipboard.writeText(text);
}
