import { Link, useSearchParams } from "react-router-dom";
import { MessageCircleQuestionMark } from "lucide-react";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import SelectField from "@/components/ui/SelectField.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import { userMessage } from "@/lib/user-messages.js";
import {
  useGetQuestionsInfiniteQuery,
  useGetQuestionSummaryQuery,
} from "@/services/api/questionsApi.js";
import QuestionThread, { QuestionStatus } from "./QuestionThread.jsx";
import { listTime } from "./question-text.js";
import "./questions.css";

const isId = (value) => /^[a-f\d]{24}$/i.test(value || "");
const VIEWS = [
  ["waiting", "Waiting"],
  ["answered", "Answered"],
  ["all", "All"],
];
const NOTHING = {
  waiting: [
    "No questions are waiting",
    "New questions from your learners appear here.",
  ],
  answered: ["Nothing here yet", "Questions you have answered appear here."],
  all: [
    "No questions yet",
    "Learners can ask you a question on every lesson page.",
  ],
};

export function QuestionRow({ question, role, selected, onOpen }) {
  return (
    <li>
      <button
        type="button"
        className="qa-row"
        aria-current={selected || undefined}
        data-unread={question.unread || undefined}
        onClick={() => onOpen(question.id)}
      >
        <span className="qa-row-top">
          <strong>
            {role === "learner" ? question.lesson.title : question.learnerName}
          </strong>
          <time dateTime={question.lastMessageAt}>
            {listTime(question.lastMessageAt)}
          </time>
        </span>
        {role !== "learner" && (
          <span className="qa-row-lesson">{question.lesson.title}</span>
        )}
        <span className="qa-row-text" dir="auto">
          {question.excerpt}
        </span>
        <span className="qa-row-foot">
          <QuestionStatus question={question} role={role} />
          {question.shared && <span className="qa-muted">Shared</span>}
          {question.unread && (
            <span className="qa-new">
              {role === "learner" ? "New reply" : "New"}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

// The loaded pages of a list with its loading, error and "show more" states.
export function QuestionList({ query, empty, children }) {
  const items = query.currentData?.pages.flatMap((page) => page.items);
  if (!items)
    return query.isError ? (
      <div className="qa-empty" role="alert">
        <p>{userMessage(query.error)}</p>
        <AsyncButton
          className="cw-button qa-quiet"
          loading={query.isFetching}
          loadingLabel="Loading"
          onClick={query.refetch}
        >
          Try again
        </AsyncButton>
      </div>
    ) : (
      <div className="qa-empty">
        <LoadingState variant="inline" label="Loading questions" />
      </div>
    );
  if (!items.length) return empty;
  return (
    <>
      <ul className="qa-list">{items.map(children)}</ul>
      {query.hasNextPage && (
        <div className="qa-more">
          <AsyncButton
            className="cw-button qa-quiet"
            loading={query.isFetchingNextPage}
            loadingLabel="Loading"
            onClick={() => void query.fetchNextPage()}
          >
            Show more
          </AsyncButton>
          {query.isFetchNextPageError && (
            <p className="qa-error" role="alert">
              {userMessage(query.error)}
            </p>
          )}
        </div>
      )}
    </>
  );
}

function InstructorFilters({ status, courseId, onChange }) {
  const summary = useGetQuestionSummaryQuery("instructor").currentData;
  const courses = summary?.courses || [];
  return (
    <div className="qa-filters">
      <div className="qa-segments" role="group" aria-label="Show questions">
        {VIEWS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            onClick={() => onChange({ show: value === "waiting" ? "" : value })}
          >
            {label}
            {value === "waiting" && summary?.waiting > 0 && (
              <span className="qa-count">
                {summary.waiting > 99 ? "99+" : summary.waiting}
              </span>
            )}
          </button>
        ))}
      </div>
      {courses.length > 1 && (
        <SelectField
          aria-label="Course"
          className="qa-course"
          value={courseId || "all"}
          onChange={(value) =>
            onChange({ course: value === "all" ? "" : value })
          }
          options={[
            { value: "all", label: "All courses" },
            ...courses.map(({ id, title }) => ({ value: id, label: title })),
          ]}
        />
      )}
    </div>
  );
}

// The list and the open question side by side; on phones one at a time. The address
// holds the open question, so a link in an email or notification opens it directly.
export default function QuestionInbox({ role }) {
  const [params, setParams] = useSearchParams();
  const instructor = role === "instructor";
  const status = ["answered", "all"].includes(params.get("show"))
    ? params.get("show")
    : "waiting";
  const courseId = isId(params.get("course")) ? params.get("course") : "";
  const open = isId(params.get("question")) ? params.get("question") : null;
  const query = useGetQuestionsInfiniteQuery(
    {
      role,
      ...(instructor && { status, ...(courseId && { courseId }) }),
    },
    { refetchOnMountOrArgChange: true, refetchOnReconnect: true },
  );
  const change = (values, options) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      for (const [name, value] of Object.entries(values))
        if (value) next.set(name, value);
        else next.delete(name);
      return next;
    }, options);
  const close = () => change({ question: "" }, { replace: true });
  const nothing =
    role === "learner"
      ? [
          "You have not asked a question yet",
          "Open a lesson and choose Questions to ask your instructor.",
        ]
      : role === "admin"
        ? ["No questions yet", "Questions learners ask appear here."]
        : NOTHING[status];
  return (
    <div className="qa-inbox" data-open={open ? "" : undefined}>
      <section className="qa-side" aria-label="Questions">
        {instructor && (
          <InstructorFilters
            status={status}
            courseId={courseId}
            onChange={(values) =>
              change({ ...values, question: "" }, { replace: true })
            }
          />
        )}
        <div className="qa-side-list">
          <QuestionList
            query={query}
            empty={
              <div className="qa-empty">
                <MessageCircleQuestionMark size={24} aria-hidden="true" />
                <strong>{nothing[0]}</strong>
                <p>{nothing[1]}</p>
                {role === "learner" && (
                  <Link className="cw-button" to="/dashboard/learning">
                    My learning
                  </Link>
                )}
              </div>
            }
          >
            {(question) => (
              <QuestionRow
                key={question.id}
                question={question}
                role={role}
                selected={question.id === open}
                onOpen={(id) => change({ question: id })}
              />
            )}
          </QuestionList>
        </div>
      </section>
      <section className="qa-main" aria-label="Conversation">
        {open ? (
          <QuestionThread
            key={open}
            role={role}
            id={open}
            onBack={close}
            onRemoved={close}
          />
        ) : (
          <div className="qa-empty">
            <MessageCircleQuestionMark size={24} aria-hidden="true" />
            <p>Choose a question to read it.</p>
          </div>
        )}
      </section>
    </div>
  );
}
