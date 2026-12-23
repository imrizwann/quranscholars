// Why the API did not send an optional email, for the admin pages.
const REASONS = {
  already_paid: "They had already bought a course",
  checkout_started: "They started a checkout in the last 24 hours",
  newer_checkout: "They started a newer checkout",
  sent_recently: "They had this email recently",
  another_email_today: "They already got an email in the last 24 hours",
  already_waiting: "An email to them is already waiting to be sent",
  unsubscribed: "They unsubscribed",
  not_verified: "They have not confirmed their email address",
  account_deleted: "The account was deleted",
  course_unavailable: "No course is open for enrollment",
  no_free_lesson: "No free preview lesson is published",
  checkout_missing: "The checkout no longer exists",
  test_checkout: "It was a test payment",
  already_read: "It was already read on the website",
  newer_reply: "A newer reply has its own email",
  question_removed: "The question was deleted",
  no_access: "They no longer have access to the course",
  reminded_this_week: "They got a learning reminder in the last 7 days",
  course_removed: "The course no longer exists",
  no_lessons: "The course has no published lessons",
  already_started: "They already started the course",
  course_completed: "They completed the course",
  came_back: "They came back to learn",
  switched_off: "Emails are switched off",
  daily_limit: "Today's limit is reached",
  too_late: "It was too late to be useful",
  too_many_attempts: "Gave up after 4 attempts",
  not_a_test_address: "Not in the list of test addresses",
  unclear_result: "Stopped, so nobody gets it twice",
  could_not_check: "It could not be checked",
  timeout: "The email provider did not answer in time",
  network: "Network error",
};
export const emailReason = (code) =>
  REASONS[code] ||
  (/^http_\d+$/.test(code)
    ? `The email provider refused it (${code.slice(5)})`
    : "Unknown reason");
