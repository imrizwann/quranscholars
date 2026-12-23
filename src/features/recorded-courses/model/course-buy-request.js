// The buy bar at the bottom of a phone screen asks the course's price card to
// buy, so both buttons run exactly the same checkout.
const BUY_REQUEST = "darslearn:buy-course";

export function requestCourseBuy(courseId) {
  window.dispatchEvent(
    new window.CustomEvent(BUY_REQUEST, { detail: { courseId } }),
  );
}

export function onCourseBuyRequest(courseId, handler) {
  const listener = (event) => {
    if (event.detail?.courseId === courseId) handler();
  };
  window.addEventListener(BUY_REQUEST, listener);
  return () => window.removeEventListener(BUY_REQUEST, listener);
}
