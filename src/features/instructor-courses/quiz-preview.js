// Mirrors the API's attempt limit and marking in quranscholars-apis/services/learner/section-quiz.service.js,
// so a preview scores exactly as a real attempt would.
export const MAX_QUIZ_ATTEMPTS = 5;

// Marks a preview attempt in the browser. Unlike a learner's attempt, every correct answer
// and explanation is revealed at once, so the instructor can check them.
export function markPreviewAttempt(questions, quiz, attempt) {
  const chosen = new Map(
    attempt.answers.map((answer) => [answer.questionId, answer.optionIndex]),
  );
  const results = quiz.questions.map((item, index) => {
    const { correctOption, explanation } = questions[index];
    return {
      questionId: item.id,
      correct: chosen.get(item.id) === correctOption,
      correctOption,
      ...(explanation && { explanation }),
    };
  });
  const correctCount = results.filter((item) => item.correct).length;
  const scorePercent = Math.floor((correctCount * 100) / quiz.questions.length);
  return {
    scorePercent,
    correctCount,
    passed: scorePercent >= quiz.passingPercent,
    submittedAt: new Date().toISOString(),
    attemptsRemaining: MAX_QUIZ_ATTEMPTS,
    answers: attempt.answers.map(({ questionId, optionIndex }) => ({
      questionId,
      optionIndex,
    })),
    results,
  };
}
