// Mirrors the API rules in quranscholars-apis/utils/recorded-course/quiz-text.js. The API
// is the authority; these give instructors the same answer before they save.
export const QUIZ_LIMITS = Object.freeze({
  questions: 50,
  minOptions: 2,
  options: 6,
  prompt: 1000,
  option: 400,
  explanation: 1000,
  title: 150,
});

// Character ranges are built from code points so this file stays plain ASCII.
const range = (from, to) =>
  `${String.fromCodePoint(from)}-${String.fromCodePoint(to)}`;
// C0 controls except tab and line feed, plus DEL and C1 controls.
const CONTROLS = new RegExp(
  `[${range(0x00, 0x08)}${range(0x0b, 0x0c)}${range(0x0e, 0x1f)}${range(0x7f, 0x9f)}]`,
  "g",
);
const LINE_BREAKS = new RegExp(`\r\n?|[${range(0x2028, 0x2029)}]`, "g");

// Removes control characters only. Letters, combining marks and joiners are kept exactly:
// Unicode normalization would change Quranic spelling (alef + maddah above becomes U+0622).
export function cleanQuizText(value, { multiline = false } = {}) {
  const text = String(value ?? "")
    .toWellFormed()
    .replace(LINE_BREAKS, "\n")
    .replace(CONTROLS, "");
  return (
    multiline
      ? text.replace(/\t/g, " ").replace(/\n{3,}/g, "\n\n")
      : text.replace(/[\t\n]+/g, " ")
  ).trim();
}

// Comparison only, never stored.
export const optionKey = (value) =>
  cleanQuizText(value).normalize("NFC").replace(/\s+/g, " ").toLowerCase();
const letter = (index) => String.fromCharCode(65 + index);

// Problems with one question, in the order an instructor would fix them. Each problem
// names the field it belongs to: "prompt", "options", "options.N", "correctOption" or "explanation".
export function questionProblems(question) {
  const problems = [];
  const prompt = cleanQuizText(question.prompt, { multiline: true });
  if (prompt.length < 3 || prompt.length > QUIZ_LIMITS.prompt)
    problems.push({
      field: "prompt",
      message: `Enter a question between 3 and ${QUIZ_LIMITS.prompt.toLocaleString("en-US")} characters.`,
    });
  const options = question.options || [];
  if (
    options.length < QUIZ_LIMITS.minOptions ||
    options.length > QUIZ_LIMITS.options
  )
    problems.push({
      field: "options",
      message: `Give ${QUIZ_LIMITS.minOptions} to ${QUIZ_LIMITS.options} answer options.`,
    });
  const seen = new Set();
  for (const [index, option] of options
    .slice(0, QUIZ_LIMITS.options)
    .entries()) {
    const text = cleanQuizText(option);
    if (!text || text.length > QUIZ_LIMITS.option) {
      problems.push({
        field: `options.${index}`,
        message: `Enter option ${letter(index)} (up to ${QUIZ_LIMITS.option} characters), or remove the unused option.`,
      });
      continue;
    }
    if (seen.has(optionKey(text)))
      problems.push({
        field: `options.${index}`,
        message: `Option ${letter(index)} repeats another option. Each answer option must be different.`,
      });
    seen.add(optionKey(text));
  }
  if (
    !Number.isInteger(question.correctOption) ||
    question.correctOption < 0 ||
    question.correctOption >= options.length
  )
    problems.push({
      field: "correctOption",
      message: "Choose the one correct answer.",
    });
  if (
    cleanQuizText(question.explanation, { multiline: true }).length >
    QUIZ_LIMITS.explanation
  )
    problems.push({
      field: "explanation",
      message: `Keep the explanation under ${QUIZ_LIMITS.explanation.toLocaleString("en-US")} characters.`,
    });
  return problems;
}

// The exact values the API stores.
export const cleanQuestion = (question) => ({
  prompt: cleanQuizText(question.prompt, { multiline: true }),
  options: question.options.map((option) => cleanQuizText(option)),
  correctOption: Number(question.correctOption),
  explanation: cleanQuizText(question.explanation, { multiline: true }),
});
export const isBlankQuestion = (question) =>
  !cleanQuizText(question.prompt) &&
  question.options.every((option) => !cleanQuizText(option)) &&
  !cleanQuizText(question.explanation);
