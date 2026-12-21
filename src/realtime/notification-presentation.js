const id = (value) => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
export function notificationPresentation(item) {
  if (item.kind === "payout.paid")
    return {
      to: "/instructor/earnings",
      category: "Instructor payout",
      attention: false,
    };
  if (item.kind === "instructor.profile_updated")
    return {
      to: id(item.instructorId)
        ? `/admin/instructor-applications/${item.instructorId}#public-profile`
        : "/admin/instructor-applications",
      category: "Instructor profile",
      attention: false,
    };
  if (item.kind === "instructor.profile_restored")
    return {
      to: "/instructor/profile#teaching-profile",
      category: "Your teaching profile",
      attention: true,
    };
  if (["instructor.approved", "instructor.rejected"].includes(item.kind))
    return {
      to: "/instructor/application",
      category: "Instructor application",
      attention: item.kind === "instructor.rejected",
    };
  if (["question.asked", "question.answered"].includes(item.kind)) {
    const page =
      item.kind === "question.asked"
        ? "/instructor/questions"
        : "/dashboard/questions";
    return {
      to: id(item.questionId) ? `${page}?question=${item.questionId}` : page,
      category: "Questions",
      attention: false,
    };
  }
  if (item.kind === "enrollment.active")
    return {
      to:
        typeof item.courseSlug === "string" &&
        /^[a-z\d_-]{1,200}$/i.test(item.courseSlug)
          ? `/learn/${encodeURIComponent(item.courseSlug)}`
          : "/dashboard/learning",
      category: "Your learning",
      attention: false,
    };
  if (["video.ready", "video.failed", "course.published"].includes(item.kind))
    return {
      to: id(item.courseId)
        ? `/instructor/courses/${item.courseId}`
        : "/instructor/courses",
      category: item.kind.startsWith("video.")
        ? "Video preparation"
        : "Course publication",
      attention: item.kind === "video.failed",
    };
  return {
    to: "/dashboard/learning",
    category: "Account update",
    attention: false,
  };
}
export function notificationDate(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date)
    : "Recent update";
}
