// The API has the same limits (models/question/lesson-question.model.js).
export const MESSAGE_LIMIT = 2000;
export const REASON_LIMIT = 300;

const time = { hour: "numeric", minute: "2-digit" };
const day = { day: "numeric", month: "short" };

// "14:05" today, "3 Dec, 14:05" this year, and with the year before that.
export function messageTime(value, now = new Date()) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const sameYear = date.getFullYear() === now.getFullYear();
  const today = date.toDateString() === now.toDateString();
  return new Intl.DateTimeFormat(undefined, {
    ...time,
    ...(!today && day),
    ...(!sameYear && { year: "numeric" }),
  }).format(date);
}

// For lists: the time today, otherwise only the date.
export function listTime(value, now = new Date()) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  if (date.toDateString() === now.toDateString())
    return new Intl.DateTimeFormat(undefined, time).format(date);
  return new Intl.DateTimeFormat(undefined, {
    ...day,
    ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  }).format(date);
}

export const questionStatus = (question, role) =>
  question.status === "waiting"
    ? role === "learner"
      ? "Waiting for a reply"
      : "Waiting"
    : question.lastMessageBy === "instructor"
      ? "Answered"
      : "Done";

export const authorName = (from, role, question) =>
  from === "learner"
    ? role === "learner"
      ? "You"
      : question.learnerName || "Learner"
    : role === "instructor"
      ? "You"
      : role === "learner"
        ? "Your instructor"
        : "Instructor";
