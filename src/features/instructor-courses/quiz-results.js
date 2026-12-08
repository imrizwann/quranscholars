// Below this many first-attempt answers, a question is not flagged: one or two
// learners are not enough to call a question unclear.
export const FEW_ANSWERS = 5;

// "low" is under half correct on the first attempt, "mid" under 80%, "high" otherwise.
export function questionLevel(question) {
  if (!question.answered) return "none";
  if (question.firstTryPercent < 50) return "low";
  return question.firstTryPercent < 80 ? "mid" : "high";
}

// A wrong option chosen more often than the correct one usually means an unclear
// question or a wrong answer key; otherwise, a low first-attempt score is flagged.
export function questionWarning(question) {
  if (question.answered < FEW_ANSWERS) return null;
  const correct = question.options[question.correctOption]?.firstTry ?? 0;
  let option = -1;
  question.options.forEach((item, index) => {
    if (
      index !== question.correctOption &&
      item.firstTry > correct &&
      (option < 0 || item.firstTry > question.options[option].firstTry)
    )
      option = index;
  });
  if (option >= 0) return { kind: "answer", option };
  return question.firstTryPercent < 50 ? { kind: "low" } : null;
}

// "hardest" puts the lowest first-attempt score first; questions without answers go last.
export function orderQuestions(questions, order) {
  if (order !== "hardest") return questions;
  const score = (question) =>
    question.answered ? question.firstTryPercent : Infinity;
  return [...questions].sort(
    (a, b) => score(a) - score(b) || a.number - b.number,
  );
}
