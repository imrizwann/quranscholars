// Ordering helpers for the lesson order dialog. Lessons are { _id, title, ... }.

/** A copy of the list with one item moved from one index to another. */
export function moveLesson(lessons, from, to) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    from >= lessons.length ||
    to < 0 ||
    to >= lessons.length ||
    from === to
  )
    return lessons;
  const next = [...lessons];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export const sameOrder = (left, right) =>
  left.length === right.length &&
  left.every((lesson, index) => lesson._id === right[index]?._id);

/** Each lesson id mapped to its 1-based position in the list. */
export const positionsOf = (lessons) =>
  new Map(lessons.map((lesson, index) => [lesson._id, index + 1]));

/** How many lessons sit at a different position than they started at. */
export function movedCount(original, current) {
  const before = positionsOf(original);
  return current.filter((lesson, index) => before.get(lesson._id) !== index + 1)
    .length;
}

export function changeSummary(original, current) {
  const moved = movedCount(original, current);
  if (!moved) return "No changes yet";
  return `${moved} ${moved === 1 ? "lesson" : "lessons"} in a new position`;
}

/** "4:05" or "1:02:09"; empty when there is no duration. */
export function formatDuration(seconds) {
  const total = Math.round(Number(seconds) || 0);
  if (total <= 0) return "";
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours
    ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
    : `${minutes}:${rest}`;
}

const videoLabels = {
  NOT_UPLOADED: "No video",
  UPLOADING: "Uploading",
  UPLOADED: "Ready to prepare",
  QUEUED: "Waiting to prepare",
  PROCESSING: "Preparing video",
  PROCESSED: "Finalizing",
  COMPLETED: "Video ready",
  FAILED: "Video needs attention",
  DELETING: "Removing video",
};
export const videoLabel = (status) => videoLabels[status] || "Video updating";
