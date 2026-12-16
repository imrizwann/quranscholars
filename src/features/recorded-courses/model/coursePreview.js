// What a visitor can watch before enrolling: the introduction video first, then
// the instructor's free preview lessons in curriculum order.
export const INTRODUCTION_ID = "introduction";

export function coursePreviewItems(course) {
  const items = [];
  if (course?.trailerVideo)
    items.push({
      id: INTRODUCTION_ID,
      kind: "introduction",
      title: "Course introduction",
      detail: "Meet the course and your teacher",
      durationLabel: null,
    });
  for (const section of course?.sections || [])
    for (const lesson of section.lessons || [])
      if (lesson.previewable)
        items.push({
          id: lesson.id,
          kind: "lesson",
          title: lesson.title,
          detail: section.title,
          durationLabel:
            lesson.durationSeconds > 0 ? lesson.durationLabel : null,
        });
  return items;
}

export const freeLessonCount = (course) =>
  coursePreviewItems(course).filter((item) => item.kind === "lesson").length;
