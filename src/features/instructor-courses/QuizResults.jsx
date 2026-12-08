import { useState } from "react";
import { useDispatch } from "react-redux";
import { AlertTriangle, RefreshCw } from "lucide-react";
import api from "@/services/api/instructor/recordedCoursesApi.js";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import { QueryMessage } from "./WorkspaceParts.jsx";
import {
  FEW_ANSWERS,
  orderQuestions,
  questionLevel,
  questionWarning,
} from "./quiz-results.js";
import "./quiz-results.css";

const letter = (index) => String.fromCharCode(65 + index);
const plural = (count, one, many = `${one}s`) =>
  `${count.toLocaleString()} ${count === 1 ? one : many}`;
const share = (count, total) => (total ? Math.round((count * 100) / total) : 0);
function countedAgo(iso) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 1) return "just now";
  return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(
    -minutes,
    "minute",
  );
}

/**
 * How learners did on the saved quiz: a summary, then each question with how often it was
 * answered correctly and which options were chosen. Counts only; no learner is named.
 */
export default function QuizResults({ courseId, sectionId, dirty }) {
  const dispatch = useDispatch();
  const query = api.endpoints.getSectionQuizResults.useQuery(
    { courseId, sectionId },
    { refetchOnMountOrArgChange: 30 },
  );
  const [refreshing, setRefreshing] = useState(false);
  const [order, setOrder] = useState("quiz");
  async function refresh() {
    setRefreshing(true);
    try {
      await dispatch(
        api.endpoints.getSectionQuizResults.initiate(
          { courseId, sectionId, fresh: true },
          { forceRefetch: true, subscribe: false },
        ),
      );
    } finally {
      setRefreshing(false);
    }
  }
  const data = query.currentData;
  if (!data)
    return (
      <QueryMessage
        query={{
          error: query.error,
          loading: query.isFetching,
          refresh: query.refetch,
        }}
        label="Loading learner results"
      />
    );
  const { summary } = data;
  const empty = !data.version
    ? "Save the quiz, then publish it, to start collecting learner results."
    : !summary && !data.published
      ? "This quiz is a draft, so learners cannot take it yet. Publish it to start collecting results."
      : !summary
        ? "No learner has submitted this quiz yet. Results appear here after the first submission."
        : null;
  return (
    <section className="qz-results" aria-labelledby="qz-results-title">
      <div className="qz-results-head">
        <div>
          <h3 id="qz-results-title">Learner results</h3>
          <p className="cw-field-hint">
            {data.countedAt
              ? `For the saved quiz. Counted ${countedAgo(data.countedAt)}.`
              : "For the saved quiz."}
          </p>
        </div>
        {data.version && (
          <AsyncButton
            type="button"
            className="cw-button cw-button-compact"
            loading={refreshing}
            loadingLabel="Refreshing results"
            disabled={refreshing}
            onClick={refresh}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </AsyncButton>
        )}
      </div>
      <QueryMessage query={{ error: query.error, refresh: query.refetch }} />
      {dirty && (
        <p className="cw-notice" role="status">
          These results are for the saved quiz. Your unsaved changes are not
          included.
        </p>
      )}
      {data.earlierVersionLearners > 0 && (
        <p className="cw-field-hint qz-results-earlier">
          {plural(data.earlierVersionLearners, "learner")} took an earlier
          version of this quiz. Their results are not included here, because its
          questions, answers or pass mark were different.
        </p>
      )}
      {empty ? (
        <p className="qz-results-empty">{empty}</p>
      ) : (
        <>
          <dl className="qz-results-stats">
            <div>
              <dt>Learners</dt>
              <dd>{summary.learners.toLocaleString()}</dd>
              <small>took this quiz</small>
            </div>
            <div>
              <dt>Passed</dt>
              <dd>{summary.passed.toLocaleString()}</dd>
              <small>{summary.passedPercent}% of learners</small>
            </div>
            <div>
              <dt>First-attempt average</dt>
              <dd>{summary.averageFirstScore}%</dd>
              <small>pass mark {data.passingPercent}%</small>
            </div>
            <div>
              <dt>Attempts per learner</dt>
              <dd>{summary.averageAttempts.toLocaleString()}</dd>
              <small>on average, of {data.maxAttempts}</small>
            </div>
            <div data-tone={summary.outOfAttempts ? "warning" : undefined}>
              <dt>Out of attempts</dt>
              <dd>{summary.outOfAttempts.toLocaleString()}</dd>
              <small>used all {data.maxAttempts} without passing</small>
            </div>
          </dl>
          <div className="qz-results-list-head">
            <h4>Questions</h4>
            <div
              className="qz-results-order"
              role="group"
              aria-label="Order questions"
            >
              <button
                type="button"
                aria-pressed={order === "quiz"}
                onClick={() => setOrder("quiz")}
              >
                Quiz order
              </button>
              <button
                type="button"
                aria-pressed={order === "hardest"}
                onClick={() => setOrder("hardest")}
              >
                Hardest first
              </button>
            </div>
          </div>
          <p className="cw-field-hint">
            Each question shows how many learners answered it correctly on their
            first attempt, before any feedback, and which options they chose.
            {summary.learners < FEW_ANSWERS * 2 &&
              ` With ${plural(summary.learners, "learner")} so far, these numbers can change a lot with each new attempt.`}
          </p>
          <ol className="qz-results-questions">
            {orderQuestions(data.questions, order).map((question) => (
              <QuestionResult key={question.id} question={question} />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function QuestionResult({ question }) {
  const level = questionLevel(question);
  const warning = questionWarning(question);
  const percent = question.firstTryPercent ?? 0;
  return (
    <li className="qz-result" data-level={level}>
      <div className="qz-result-head">
        <span className="qz-number" aria-hidden="true">
          {question.number}
        </span>
        <div className="qz-result-copy">
          <span className="sr-only">Question {question.number}: </span>
          <p className="qz-result-prompt" dir="auto">
            {question.prompt}
          </p>
          <p className="qz-result-meta">
            {question.answered ? (
              <>
                {question.correctFirstTry.toLocaleString()} of{" "}
                {plural(question.answered, "learner")} correct on their first
                attempt
                {question.latestAnswered > 0 &&
                  ` · ${question.latestPercent}% correct on their latest attempt`}
              </>
            ) : (
              "No answers recorded yet"
            )}
          </p>
        </div>
        <span className="qz-result-score">
          <strong>{question.answered ? `${percent}%` : "-"}</strong>
          <small>first attempt</small>
        </span>
      </div>
      <div className="qz-result-meter" aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </div>
      {warning && (
        <p className="qz-result-flag">
          <AlertTriangle size={15} aria-hidden="true" />
          {warning.kind === "answer"
            ? `More learners chose option ${letter(warning.option)} than the correct answer. Check that the question is clear and that the right option is marked correct.`
            : "Fewer than half of learners got this right on their first attempt. The question, or the lesson it tests, may need to be clearer."}
        </p>
      )}
      <ul
        className="qz-result-options"
        aria-label={`Answers chosen for question ${question.number}`}
      >
        {question.options.map((option, index) => {
          const correct = index === question.correctOption,
            chosen = share(option.firstTry, question.answered);
          return (
            <li
              key={index}
              data-correct={correct || undefined}
              data-flagged={warning?.option === index || undefined}
            >
              <span className="qz-letter" aria-hidden="true">
                {letter(index)}
              </span>
              <span className="qz-result-option" dir="auto">
                <span className="sr-only">
                  Option {letter(index)}
                  {correct ? ", the correct answer" : ""}:{" "}
                </span>
                {option.text}
              </span>
              {correct && (
                <span className="qz-correct-tag" aria-hidden="true">
                  Correct
                </span>
              )}
              <span className="qz-result-count">
                {plural(option.firstTry, "learner")} <span>({chosen}%)</span>
              </span>
              <span className="qz-result-bar" aria-hidden="true">
                <span style={{ width: `${chosen}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </li>
  );
}
