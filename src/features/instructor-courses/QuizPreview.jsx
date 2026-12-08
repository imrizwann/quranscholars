import { useState } from "react";
import { Eye, RotateCcw } from "lucide-react";
import { QuizForm } from "@/features/recorded-courses/components/SectionQuizPanel.jsx";
import { validateQuizDraft } from "./quiz-draft.js";
import { cleanQuestion, cleanQuizText } from "./quiz-rules.js";
import { MAX_QUIZ_ATTEMPTS, markPreviewAttempt } from "./quiz-preview.js";

/**
 * The quiz as learners take it, built from the editor's current questions, saved or not.
 * Answers are marked in the browser and never sent, so a preview is not an attempt and
 * never appears in learner results.
 */
export default function QuizPreview({ draft, dirty, onBack }) {
  const [run, setRun] = useState(0);
  const problem = validateQuizDraft(draft);
  if (problem)
    return (
      <div className="qz-preview-blocked" role="status">
        <p>
          <strong>Fix this question to preview the quiz.</strong>{" "}
          {problem.message}
        </p>
        <button
          type="button"
          className="cw-button cw-button-compact"
          onClick={onBack}
        >
          Back to questions
        </button>
      </div>
    );
  const questions = draft.questions.map(cleanQuestion);
  const quiz = {
    title: cleanQuizText(draft.title),
    passingPercent: Number(draft.passingPercent),
    attemptsRemaining: MAX_QUIZ_ATTEMPTS,
    passed: false,
    latestAttempt: null,
    questions: questions.map(({ prompt, options }, index) => ({
      id: `preview-${index}`,
      prompt,
      options,
    })),
  };
  return (
    <>
      <div className="qz-preview-banner" role="note">
        <Eye size={17} aria-hidden="true" />
        <p>
          <strong>
            Learner preview{dirty ? ", including unsaved changes" : ""}.
          </strong>{" "}
          Your answers are not saved and never count in results. Here, correct
          answers and explanations show straight after you submit; learners see
          them once they pass or have used all {MAX_QUIZ_ATTEMPTS} attempts.
        </p>
        <button
          type="button"
          className="cw-button cw-button-compact"
          onClick={() => setRun((value) => value + 1)}
        >
          <RotateCcw size={15} aria-hidden="true" />
          Start over
        </button>
      </div>
      <div className="qz-preview-frame">
        <QuizForm
          key={run}
          preview
          quiz={quiz}
          onDone={onBack}
          submitAttempt={(attempt) =>
            Promise.resolve(markPreviewAttempt(questions, quiz, attempt))
          }
        />
      </div>
    </>
  );
}
