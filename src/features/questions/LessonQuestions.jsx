import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Lock, UsersRound } from "lucide-react";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import { userMessage } from "@/lib/user-messages.js";
import {
  useAskQuestionMutation,
  useGetQuestionsInfiniteQuery,
  useGetSharedAnswersInfiniteQuery,
} from "@/services/api/questionsApi.js";
import { QuestionList } from "./QuestionInbox.jsx";
import QuestionThread, {
  MessageBox,
  QuestionStatus,
} from "./QuestionThread.jsx";
import useDraft from "./useDraft.js";
import { listTime } from "./question-text.js";
import "./questions.css";

const fresh = { refetchOnMountOrArgChange: true, refetchOnReconnect: true };

function AskForm({ userId, target, onAsked }) {
  const draft = useDraft(`${userId}:lesson:${target.lessonId}`);
  const [shareAllowed, setShareAllowed] = useState(false);
  const [ask, asking] = useAskQuestionMutation();
  return (
    <section className="qa-ask">
      <h2>Ask your instructor</h2>
      <p className="qa-private">
        <Lock size={14} aria-hidden="true" />
        Private between you and your instructor. The class cannot see it.
      </p>
      <MessageBox
        label="Your question about this lesson"
        hideLabel
        placeholder="What would you like to ask about this lesson?"
        draft={draft}
        minLength={3}
        sending={asking.isLoading}
        error={asking.isError && userMessage(asking.error)}
        sendLabel="Send question"
        onSend={async () => {
          try {
            const question = await ask({
              ...target,
              text: draft.text,
              shareAllowed,
              requestId: draft.requestId(),
            }).unwrap();
            draft.clear();
            setShareAllowed(false);
            onAsked(question.id);
          } catch {
            // The text stays in the box and the reason is shown under it.
          }
        }}
      >
        <label className="qa-check">
          <input
            type="checkbox"
            checked={shareAllowed}
            disabled={asking.isLoading}
            onChange={(event) => setShareAllowed(event.target.checked)}
          />
          <span>
            My instructor may share this with the class, without my name
          </span>
        </label>
      </MessageBox>
    </section>
  );
}

function OwnQuestions({ lessonId, open, setOpen }) {
  const query = useGetQuestionsInfiniteQuery(
    { role: "learner", lessonId },
    fresh,
  );
  return (
    <section className="qa-own" aria-labelledby="qa-own-title">
      <div className="qa-section-head">
        <h2 id="qa-own-title">Your questions about this lesson</h2>
        <Link to="/dashboard/questions">All my questions</Link>
      </div>
      <QuestionList
        query={query}
        empty={
          <p className="qa-muted">You have not asked about this lesson yet.</p>
        }
      >
        {(question) => {
          const expanded = open === question.id;
          return (
            <li key={question.id} className="qa-item">
              <button
                type="button"
                className="qa-item-head"
                aria-expanded={expanded}
                data-unread={question.unread || undefined}
                onClick={() => setOpen(expanded ? null : question.id)}
              >
                <span className="qa-row-text" dir="auto">
                  {question.excerpt}
                </span>
                <span className="qa-row-foot">
                  {!expanded && (
                    <QuestionStatus question={question} role="learner" />
                  )}
                  {question.unread && <span className="qa-new">New reply</span>}
                  <time className="qa-muted" dateTime={question.lastMessageAt}>
                    {listTime(question.lastMessageAt)}
                  </time>
                </span>
                <ChevronDown size={16} aria-hidden="true" />
              </button>
              {expanded && (
                <QuestionThread
                  role="learner"
                  id={question.id}
                  embedded
                  onRemoved={() => setOpen(null)}
                />
              )}
            </li>
          );
        }}
      </QuestionList>
    </section>
  );
}

// Answers the instructor chose to share. They never say who asked.
function SharedAnswers({ target, owner }) {
  const query = useGetSharedAnswersInfiniteQuery(target, fresh);
  const items = query.currentData?.pages.flatMap((page) => page.items);
  if (!items?.length && !owner) return null;
  return (
    <section className="qa-class" aria-labelledby="qa-class-title">
      <h2 id="qa-class-title">
        <UsersRound size={17} aria-hidden="true" />
        Shared with the class
      </h2>
      {items?.length ? (
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              <details>
                <summary dir="auto">
                  <span>{item.question}</span>
                  <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <p dir="auto">{item.answer}</p>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <p className="qa-muted">
          {query.isError
            ? userMessage(query.error)
            : query.isFetching
              ? "Loading"
              : "Nothing is shared for this lesson yet."}
        </p>
      )}
      {query.hasNextPage && (
        <AsyncButton
          className="cw-button qa-quiet"
          loading={query.isFetchingNextPage}
          loadingLabel="Loading"
          onClick={() => void query.fetchNextPage()}
        >
          Show more
        </AsyncButton>
      )}
    </section>
  );
}

// The Questions tab under a lesson video.
export default function LessonQuestions({ userId, courseId, lesson, owner }) {
  const [open, setOpen] = useState(null);
  const target = {
    courseId,
    sectionId: lesson.sectionId,
    lessonId: lesson.id,
  };
  return (
    <div className="qa-lesson">
      {owner ? (
        <section className="qa-ask">
          <h2>Questions from your learners</h2>
          <p className="qa-muted">
            Learners ask you privately here. You read and answer everything on
            your Questions page.
          </p>
          <Link className="cw-button" to="/instructor/questions">
            Open questions
          </Link>
        </section>
      ) : (
        <>
          <AskForm userId={userId} target={target} onAsked={setOpen} />
          <OwnQuestions lessonId={lesson.id} open={open} setOpen={setOpen} />
        </>
      )}
      <SharedAnswers target={target} owner={owner} />
    </div>
  );
}
