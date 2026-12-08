import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_QUIZ_ATTEMPTS,
  markPreviewAttempt,
} from "../src/features/instructor-courses/quiz-preview.js";
import {
  FEW_ANSWERS,
  orderQuestions,
  questionLevel,
  questionWarning,
} from "../src/features/instructor-courses/quiz-results.js";

const questions = [
  {
    prompt: "One",
    options: ["a", "b", "c"],
    correctOption: 0,
    explanation: "Because a.",
  },
  { prompt: "Two", options: ["a", "b"], correctOption: 1, explanation: "" },
  { prompt: "Three", options: ["a", "b"], correctOption: 1, explanation: "" },
];
const quiz = {
  passingPercent: 67,
  questions: questions.map((question, index) => ({
    id: `preview-${index}`,
    prompt: question.prompt,
    options: question.options,
  })),
};
const answer = (choices) => ({
  idempotencyKey: "k",
  answers: choices.map((optionIndex, index) => ({
    questionId: `preview-${index}`,
    optionIndex,
  })),
});

test("a preview attempt is marked like a real one and shows every answer and explanation", () => {
  const result = markPreviewAttempt(questions, quiz, answer([0, 0, 1]));
  assert.equal(result.correctCount, 2);
  assert.equal(result.scorePercent, 66, "scores round down, as the API does");
  assert.equal(result.passed, false);
  assert.equal(result.attemptsRemaining, MAX_QUIZ_ATTEMPTS);
  assert.deepEqual(result.results, [
    {
      questionId: "preview-0",
      correct: true,
      correctOption: 0,
      explanation: "Because a.",
    },
    { questionId: "preview-1", correct: false, correctOption: 1 },
    { questionId: "preview-2", correct: true, correctOption: 1 },
  ]);
  assert.equal(
    markPreviewAttempt(questions, quiz, answer([0, 1, 1])).passed,
    true,
  );
});

const resultFor = (firstTry, correctOption = 0) => {
  const answered = firstTry.reduce((sum, count) => sum + count, 0);
  return {
    number: 1,
    correctOption,
    answered,
    firstTryPercent: answered
      ? Math.round((firstTry[correctOption] * 100) / answered)
      : null,
    options: firstTry.map((count) => ({ firstTry: count })),
  };
};

test("questions are flagged only with enough answers, and a popular wrong option is named", () => {
  assert.equal(
    questionWarning(resultFor([0, FEW_ANSWERS - 1])),
    null,
    "too few answers to judge",
  );
  assert.deepEqual(questionWarning(resultFor([2, 1, 4])), {
    kind: "answer",
    option: 2,
  });
  assert.deepEqual(
    questionWarning(resultFor([2, 2, 2])),
    { kind: "low" },
    "no single wrong option beats the answer",
  );
  assert.equal(questionWarning(resultFor([8, 1, 1])), null);
  assert.deepEqual(
    [
      [0, 0],
      [1, 3],
      [3, 1],
      [9, 1],
    ].map((counts) => questionLevel(resultFor(counts))),
    ["none", "low", "mid", "high"],
  );
});

test("hardest first sorts by first-attempt score and puts unanswered questions last", () => {
  const list = [
    { number: 1, answered: 4, firstTryPercent: 75 },
    { number: 2, answered: 0, firstTryPercent: null },
    { number: 3, answered: 4, firstTryPercent: 25 },
    { number: 4, answered: 4, firstTryPercent: 25 },
  ];
  assert.deepEqual(
    orderQuestions(list, "hardest").map((item) => item.number),
    [3, 4, 1, 2],
  );
  assert.equal(orderQuestions(list, "quiz"), list);
});
