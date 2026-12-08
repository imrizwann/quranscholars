// Whether a course's category is about the Quran, so Quran-specific reminders show only there.
const QURAN_SUBJECT =
  /\b(quran|qur'?an|tajw[ie]e?d|hifz|hifdh|qaidah?|noorani)\b/i;

export const isQuranCourse = (course) =>
  QURAN_SUBJECT.test(
    `${course?.category?.name || ""} ${course?.category?.slug || ""}`,
  );
