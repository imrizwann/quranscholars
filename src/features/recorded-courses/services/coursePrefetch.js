// index.html starts loading the course details on a course page while the app
// code downloads. The answer is used once, only for the same course and only
// while it is fresh; otherwise the app asks the API in the usual way.
const FRESH_MS = 60_000;

export function takePrefetchedCourse(slug, now = Date.now()) {
  const early = globalThis.__darslearnCourse;
  if (!early || early.slug !== slug) return null;
  delete globalThis.__darslearnCourse;
  if (
    !(now - early.startedAt < FRESH_MS) ||
    typeof early.result?.then !== "function"
  )
    return null;
  return early.result;
}
