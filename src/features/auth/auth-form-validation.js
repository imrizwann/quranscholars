// The login and sign-up checks, shown under each field instead of the browser's bubble.
// The email pattern is the one the API's user model accepts.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function emailError(email) {
  if (!email.trim()) return "Enter your email address.";
  return EMAIL.test(email.trim())
    ? ""
    : "Enter a valid email address, like you@example.com.";
}

export function loginFieldErrors({ email, password }) {
  return {
    email: emailError(email),
    password: password ? "" : "Enter your password.",
  };
}

export function registerFieldErrors({ name, email, password }) {
  let passwordError = "";
  if (!password) passwordError = "Create a password.";
  else if (password.length < 8)
    passwordError = "Use at least 8 characters for your password.";
  else if (new TextEncoder().encode(password).length > 72)
    passwordError = "Your password is too long. Please use fewer characters.";
  return {
    name: name.trim() ? "" : "Enter your full name.",
    email: emailError(email),
    password: passwordError,
  };
}

// The id of the first field with a problem, in form order, so it can receive focus.
export const firstInvalidField = (errors, order) =>
  order.find((key) => errors[key]);
