import { QUIZ_LIMITS, cleanQuizText, questionProblems } from "./quiz-rules.js";

const fieldName = (index, field) => {
  const [name, option] = field.split(".");
  if (name === "options") return `questions[${index}][options][${option ?? 0}]`;
  return `questions[${index}][${name === "correctOption" ? "correct" : name}]`;
};

// Match the instructor API's constraints and identify the field to correct.
export function validateQuizDraft(draft) {
  const title = cleanQuizText(draft.title);
  if (title.length < 3 || title.length > QUIZ_LIMITS.title)
    return {
      field: "title",
      message: `Enter a quiz title between 3 and ${QUIZ_LIMITS.title} characters.`,
    };
  const pass = Number(draft.passingPercent);
  if (!Number.isInteger(pass) || pass < 1 || pass > 100)
    return {
      field: "passingPercent",
      message: "Enter a whole-number pass mark from 1 to 100.",
    };
  if (draft.questions.length > QUIZ_LIMITS.questions)
    return {
      field: "questions[0][prompt]",
      message: `A quiz can have up to ${QUIZ_LIMITS.questions} questions. Remove ${draft.questions.length - QUIZ_LIMITS.questions} to save.`,
    };
  for (const [index, question] of draft.questions.entries()) {
    const [problem] = questionProblems({
      ...question,
      correctOption: Number(question.correctOption),
    });
    if (problem)
      return {
        field: fieldName(index, problem.field),
        message: `Question ${index + 1}: ${problem.message.charAt(0).toLowerCase()}${problem.message.slice(1)}`,
      };
  }
  return null;
}
