// A sign-up or log-in that starts from a course's Buy button carries a marker in
// router state. After signing in, the course page opens checkout once and then
// drops the marker. It is never put in the URL, so a shared or bookmarked link
// cannot open a payment window by itself.

const MAX_TITLE_LENGTH = 160;

const courseTitle = (value) =>
  typeof value === "string" && value.trim()
    ? value.trim().slice(0, MAX_TITLE_LENGTH)
    : undefined;

// State for the Buy button's link to Create account (or Log in).
export function buyReturnState(from, title) {
  const buying = courseTitle(title);
  return { from, checkout: true, ...(buying && { buying }) };
}

// Keeps the return path and purchase marker when moving between Log in and
// Create account, so switching pages never loses where the buyer was going.
export function authLinkState(state) {
  if (typeof state?.from !== "string") return undefined;
  const buying = courseTitle(state.buying);
  return {
    from: state.from,
    ...(state.checkout === true && { checkout: true }),
    ...(buying && { buying }),
  };
}

// Router state for the page reached after signing in.
export function afterSignInState(state) {
  return state?.checkout === true ? { startCheckout: true } : undefined;
}

// The course being bought, for the sign-in page's heading.
export function buyingCourseTitle(state) {
  return state?.checkout === true ? courseTitle(state.buying) : undefined;
}

// Login and sign-up responses must be a real signed-in user before the app trusts them.
export function isSessionUser(user) {
  return Boolean(
    user?._id &&
    ["user", "instructor", "admin"].includes(user.role) &&
    Number.isFinite(user.expires),
  );
}
