import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Lock,
  Send,
  Trash2,
  UsersRound,
} from "lucide-react";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import ConfirmationModal from "@/components/ui/ConfirmationModal.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import ProfileAvatar from "@/features/profile/components/ProfileAvatar.jsx";
import { userMessage } from "@/lib/user-messages.js";
import {
  useDeleteQuestionMutation,
  useGetQuestionQuery,
  useLazyGetEarlierMessagesQuery,
  useMarkQuestionDoneMutation,
  useMarkQuestionSeenMutation,
  useSendQuestionMessageMutation,
  useSetQuestionSharingMutation,
  useShareAnswerMutation,
  useStopSharingAnswerMutation,
} from "@/services/api/questionsApi.js";
import useDraft from "./useDraft.js";
import {
  authorName,
  MESSAGE_LIMIT,
  messageTime,
  questionStatus,
  REASON_LIMIT,
} from "./question-text.js";
import "./questions.css";

export function QuestionStatus({ question, role }) {
  return (
    <span className="qa-status" data-status={question.status}>
      {questionStatus(question, role)}
    </span>
  );
}

// A growing text box with its label, limit and send button.
export function MessageBox({
  label,
  hideLabel = false,
  placeholder,
  draft,
  onSend,
  sending,
  error,
  minLength = 1,
  sendLabel = "Send",
  children,
}) {
  const id = useId();
  const input = useRef(null);
  const left = MESSAGE_LIMIT - draft.text.length;
  const ready = draft.text.trim().length >= minLength;
  return (
    <form
      className="qa-box"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !sending) onSend();
        else input.current?.focus();
      }}
    >
      <label htmlFor={id} className={hideLabel ? "sr-only" : "qa-box-label"}>
        {label}
      </label>
      <textarea
        ref={input}
        id={id}
        dir="auto"
        rows={3}
        value={draft.text}
        maxLength={MESSAGE_LIMIT}
        placeholder={placeholder}
        disabled={sending}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => draft.setText(event.target.value)}
      />
      {children}
      {error && (
        <p id={`${id}-error`} className="qa-error" role="alert">
          {error}
        </p>
      )}
      <div className="qa-box-foot">
        <span className="qa-muted" aria-live="polite">
          {left <= 200 ? `${left} characters left` : ""}
        </span>
        <AsyncButton
          type="submit"
          className="cw-button cw-primary qa-send"
          loading={sending}
          loadingLabel="Sending"
          disabled={!ready}
        >
          <Send size={14} aria-hidden="true" />
          {sendLabel}
        </AsyncButton>
      </div>
    </form>
  );
}

function Messages({ question, role, embedded }) {
  const [load, loading] = useLazyGetEarlierMessagesQuery();
  const ownName = useSelector((state) => state.user.user?.name);
  const [earlier, setEarlier] = useState([]);
  const [error, setError] = useState("");
  const list = useRef(null);
  const [first] = question.messages;
  const messages = [
    ...earlier.filter((message) => message.number < (first?.number || 0)),
    ...question.messages,
  ];
  const hasEarlier = messages[0]?.number > 1;
  // In the inbox the messages scroll in their own area: start at the newest one.
  useEffect(() => {
    if (!embedded && list.current)
      list.current.scrollTop = list.current.scrollHeight;
  }, [embedded, question.messageCount]);
  async function showEarlier() {
    setError("");
    const area = list.current;
    const fromBottom = area.scrollHeight - area.scrollTop;
    try {
      const older = await load({
        role,
        id: question.id,
        before: messages[0].number,
      }).unwrap();
      setEarlier((current) => [...older.messages, ...current]);
      // Keep the message somebody was reading in place.
      requestAnimationFrame(() => {
        area.scrollTop = area.scrollHeight - fromBottom;
      });
    } catch (failure) {
      setError(userMessage(failure));
    }
  }
  return (
    <div className="qa-messages" ref={list}>
      {hasEarlier && (
        <div className="qa-earlier">
          <AsyncButton
            className="cw-button qa-quiet"
            loading={loading.isFetching}
            loadingLabel="Loading"
            onClick={showEarlier}
          >
            Show earlier messages
          </AsyncButton>
          {error && (
            <p className="qa-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
      <ol aria-label="Messages">
        {messages.map((message) => {
          const name = authorName(message.from, role, question);
          return (
            <li
              key={message.number}
              className="qa-message"
              data-from={message.from}
            >
              <ProfileAvatar
                name={
                  name === "You"
                    ? ownName
                    : name === "Your instructor"
                      ? "Instructor"
                      : name
                }
                size={30}
              />
              <div>
                <p className="qa-message-head">
                  <strong>{name}</strong>
                  <time dateTime={message.createdAt}>
                    {messageTime(message.createdAt)}
                  </time>
                </p>
                {/* Text only: whatever somebody typed is never read as HTML. */}
                <p className="qa-message-text" dir="auto">
                  {message.kind === "text"
                    ? message.text
                    : "Refresh the page to see this message."}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function SharedCopy({ copy }) {
  return (
    <details className="qa-shared-copy">
      <summary>See what the class can read</summary>
      <p dir="auto">
        <strong>Question:</strong> {copy.question}
      </p>
      <p dir="auto">
        <strong>Answer:</strong> {copy.answer}
      </p>
    </details>
  );
}

// The learner decides whether the instructor may show this to the class.
function LearnerSharing({ question }) {
  const [save, saving] = useSetQuestionSharingMutation();
  return (
    <section className="qa-sharing" aria-label="Sharing">
      <label className="qa-check">
        <input
          type="checkbox"
          checked={
            saving.isLoading
              ? saving.originalArgs.shareAllowed
              : question.shareAllowed
          }
          disabled={saving.isLoading}
          onChange={(event) =>
            void save({ id: question.id, shareAllowed: event.target.checked })
          }
        />
        <span>
          My instructor may share this with the class, without my name
          {question.shared && (
            <small>
              Shared now. Untick to remove it from the class right away.
            </small>
          )}
        </span>
      </label>
      {saving.isError && (
        <p className="qa-error" role="alert">
          {userMessage(saving.error)}
        </p>
      )}
      {question.sharedCopy && <SharedCopy copy={question.sharedCopy} />}
    </section>
  );
}

function ShareDialog({ question, open, onClose }) {
  const id = useId();
  const [share, sharing] = useShareAnswerMutation();
  const [text, setText] = useState({ question: "", answer: "" });
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      const [first] = question.messages;
      setText(
        question.sharedCopy || {
          question: first?.number === 1 ? first.text : question.excerpt,
          answer:
            question.messages.findLast((item) => item.from === "instructor")
              ?.text || "",
        },
      );
      sharing.reset();
    }
    wasOpen.current = open;
  }, [open, question, sharing]);
  const field = (name, label, rows) => (
    <div className="qa-field">
      <label htmlFor={`${id}-${name}`}>{label}</label>
      <textarea
        id={`${id}-${name}`}
        dir="auto"
        rows={rows}
        maxLength={MESSAGE_LIMIT}
        value={text[name]}
        onChange={(event) =>
          setText((current) => ({ ...current, [name]: event.target.value }))
        }
      />
    </div>
  );
  return (
    <ConfirmationModal
      open={open}
      title={
        question.shared ? "Edit the shared answer" : "Share with the class"
      }
      description="Everyone learning this course can read this in the lesson. The learner's name is not shown. Please also remove names and personal details from the text."
      confirmLabel={question.shared ? "Save changes" : "Share with the class"}
      busy={sharing.isLoading}
      busyLabel="Saving"
      confirmDisabled={text.question.trim().length < 3 || !text.answer.trim()}
      onCancel={onClose}
      onConfirm={async () => {
        try {
          await share({ id: question.id, ...text }).unwrap();
          onClose();
        } catch {
          // Shown below the text.
        }
      }}
    >
      <div className="qa-dialog">
        {field("question", "Question", 3)}
        {field("answer", "Answer", 5)}
        {sharing.isError && (
          <p className="qa-error" role="alert">
            {userMessage(sharing.error)}
          </p>
        )}
      </div>
    </ConfirmationModal>
  );
}

function InstructorSharing({ question }) {
  const [open, setOpen] = useState(false);
  const [stop, stopping] = useStopSharingAnswerMutation();
  if (!question.canShare) return null;
  return (
    <section className="qa-sharing" aria-label="Sharing">
      <div className="qa-share-row">
        <UsersRound size={16} aria-hidden="true" />
        <p>
          {question.shared
            ? "Shared with the class, without the learner's name."
            : "The learner allows you to share this with the class, without their name."}
        </p>
        <button
          type="button"
          className="cw-button qa-quiet"
          onClick={() => setOpen(true)}
        >
          {question.shared ? "Edit" : "Share"}
        </button>
        {question.shared && (
          <AsyncButton
            className="cw-button qa-quiet"
            loading={stopping.isLoading}
            loadingLabel="Removing"
            onClick={() => void stop({ id: question.id })}
          >
            Stop sharing
          </AsyncButton>
        )}
      </div>
      {stopping.isError && (
        <p className="qa-error" role="alert">
          {userMessage(stopping.error)}
        </p>
      )}
      {question.sharedCopy && <SharedCopy copy={question.sharedCopy} />}
      <ShareDialog
        question={question}
        open={open}
        onClose={() => setOpen(false)}
      />
    </section>
  );
}

function RemoveButton({ question, role, onRemoved }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [remove, removing] = useDeleteQuestionMutation();
  const admin = role === "admin";
  return (
    <>
      <button
        type="button"
        className="qa-icon-button"
        aria-label="Delete question"
        title="Delete question"
        onClick={() => {
          removing.reset();
          setOpen(true);
        }}
      >
        <Trash2 size={16} aria-hidden="true" />
      </button>
      <ConfirmationModal
        open={open}
        danger
        title="Delete this question?"
        description={
          admin
            ? "The whole conversation is removed for the learner and the instructor. This cannot be undone."
            : `The whole conversation is removed for you and your instructor${question.shared ? ", and the class can no longer read it" : ""}. This cannot be undone.`
        }
        confirmLabel="Delete question"
        busy={removing.isLoading}
        busyLabel="Deleting"
        confirmDisabled={admin && reason.trim().length < 5}
        onCancel={() => setOpen(false)}
        onConfirm={async () => {
          try {
            await remove({
              role,
              id: question.id,
              ...(admin && { reason: reason.trim() }),
            }).unwrap();
            setOpen(false);
            onRemoved?.();
          } catch {
            // Shown in the dialog.
          }
        }}
      >
        <div className="qa-dialog">
          {admin && (
            <div className="qa-field">
              <label htmlFor={id}>Reason (for our records)</label>
              <textarea
                id={id}
                rows={2}
                maxLength={REASON_LIMIT}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
          )}
          {removing.isError && (
            <p className="qa-error" role="alert">
              {userMessage(removing.error)}
            </p>
          )}
        </div>
      </ConfirmationModal>
    </>
  );
}

function Reply({ question, role }) {
  const userId = useSelector((state) => state.user.user?._id);
  const draft = useDraft(`${userId}:question:${question.id}`);
  const [send, sending] = useSendQuestionMessageMutation();
  const [done, finishing] = useMarkQuestionDoneMutation();
  const instructor = role === "instructor";
  if (question.full)
    return (
      <p className="qa-note">
        This conversation has reached its limit.
        {!instructor && " Please ask a new question in the lesson."}
      </p>
    );
  if (!instructor && !question.canReply)
    return (
      <p className="qa-note">
        <Lock size={14} aria-hidden="true" />
        You can read this conversation, but writing needs active access to the
        lesson.
      </p>
    );
  const error = sending.error || finishing.error;
  return (
    <div className="qa-reply">
      <MessageBox
        label={instructor ? "Your reply" : "Add a message"}
        hideLabel
        placeholder={
          instructor ? "Write your reply..." : "Add to your question..."
        }
        draft={draft}
        sending={sending.isLoading}
        error={error && userMessage(error)}
        sendLabel={instructor ? "Send reply" : "Send"}
        onSend={async () => {
          finishing.reset();
          try {
            await send({
              role,
              id: question.id,
              text: draft.text,
              requestId: draft.requestId(),
            }).unwrap();
            draft.clear();
          } catch {
            // The text stays in the box and the reason is shown under it.
          }
        }}
      />
      {instructor && question.status === "waiting" && (
        <AsyncButton
          className="cw-button qa-quiet qa-done"
          loading={finishing.isLoading}
          loadingLabel="Saving"
          title="For a message that needs no reply, such as a thank you"
          onClick={() => {
            sending.reset();
            void done({ id: question.id, through: question.messageCount });
          }}
        >
          <Check size={14} aria-hidden="true" />
          No reply needed
        </AsyncButton>
      )}
    </div>
  );
}

// One question with its messages. embedded: inside the lesson page, where the lesson
// and course are already shown.
export default function QuestionThread({
  role,
  id,
  embedded = false,
  onBack,
  onRemoved,
}) {
  const query = useGetQuestionQuery(
    { role, id },
    { refetchOnMountOrArgChange: true, refetchOnReconnect: true },
  );
  const question = query.currentData;
  const [markSeen] = useMarkQuestionSeenMutation();
  const unread = question?.unread;
  const messageCount = question?.messageCount;
  useEffect(() => {
    if (!unread) return;
    let marked = false;
    // Only when the page is really in front of somebody.
    const mark = () => {
      if (marked || document.visibilityState !== "visible") return;
      marked = true;
      void markSeen({ role, id, through: messageCount });
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [unread, messageCount, role, id, markSeen]);

  const back = onBack && (
    <button type="button" className="qa-back" onClick={onBack}>
      <ArrowLeft size={16} aria-hidden="true" />
      All questions
    </button>
  );
  if (!question)
    return (
      <div className="qa-thread" data-embedded={embedded || undefined}>
        {back}
        {query.isError ? (
          <div className="qa-empty" role="alert">
            <p>{userMessage(query.error)}</p>
            {query.error?.status !== 404 && (
              <AsyncButton
                className="cw-button qa-quiet"
                loading={query.isFetching}
                loadingLabel="Loading"
                onClick={query.refetch}
              >
                Try again
              </AsyncButton>
            )}
          </div>
        ) : (
          <div className="qa-empty">
            <LoadingState variant="inline" label="Loading the question" />
          </div>
        )}
      </div>
    );
  const lessonLink =
    !embedded &&
    question.course.slug &&
    (role === "instructor" || question.canReply) &&
    `/learn/${encodeURIComponent(question.course.slug)}/${encodeURIComponent(question.lesson.id)}`;
  return (
    <article
      className="qa-thread"
      data-embedded={embedded || undefined}
      aria-label={`Question about ${question.lesson.title}`}
    >
      {back}
      <header className="qa-thread-head">
        {!embedded && (
          <div>
            <h2>{question.lesson.title}</h2>
            <p>
              {role === "learner" ? "" : `${question.learnerName} - `}
              {question.course.title}
            </p>
          </div>
        )}
        <div className="qa-thread-actions">
          <QuestionStatus question={question} role={role} />
          {lessonLink && (
            <Link
              className="qa-icon-button"
              to={lessonLink}
              aria-label="Open the lesson"
              title="Open the lesson"
            >
              <BookOpen size={16} aria-hidden="true" />
            </Link>
          )}
          {role !== "instructor" && (
            <RemoveButton
              question={question}
              role={role}
              onRemoved={onRemoved}
            />
          )}
        </div>
      </header>
      <Messages question={question} role={role} embedded={embedded} />
      {role !== "admin" && (
        <footer className="qa-thread-foot">
          {role === "instructor" ? (
            <InstructorSharing question={question} />
          ) : (
            <LearnerSharing question={question} />
          )}
          <Reply question={question} role={role} />
        </footer>
      )}
    </article>
  );
}
