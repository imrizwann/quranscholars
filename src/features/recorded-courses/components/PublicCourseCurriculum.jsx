import { useId, useState } from "react";
import { Link } from "react-router-dom";
import {
  CircleCheck,
  ChevronDown,
  Layers3,
  LockKeyhole,
  PlayCircle,
} from "lucide-react";
import { formatDuration } from "../model/recordedCourseAdapter.js";
import { INTRODUCTION_ID, freeLessonCount } from "../model/coursePreview.js";

function EnrolledLesson({ lesson, lessonBase, completed }) {
  const Icon = completed ? CircleCheck : PlayCircle;
  return (
    <li>
      <Link
        className="cd-lesson-link"
        to={lessonBase + encodeURIComponent(lesson.id)}
      >
        <Icon aria-hidden="true" />
        <span className="cd-lesson-name">
          {lesson.title}
          {completed && <span className="cd-lesson-access">Completed</span>}
        </span>
        <span className="cd-lesson-preview">Play</span>
        {lesson.durationSeconds > 0 && (
          <span className="cd-lesson-duration">{lesson.durationLabel}</span>
        )}
      </Link>
    </li>
  );
}

function SyllabusSection({
  lessonBase,
  completed,
  section,
  index,
  open,
  onToggle,
  onPreview,
}) {
  const panelId = useId();
  const duration = section.lessons.reduce(
    (total, lesson) => total + (lesson.durationSeconds || 0),
    0,
  );
  const hasAllDurations =
    section.lessons.length > 0 &&
    section.lessons.every((lesson) => lesson.durationSeconds > 0);
  const previews = section.lessons.filter((lesson) => lesson.previewable);
  return (
    <section className="cd-syllabus-section">
      <h3>
        <button
          type="button"
          className="cd-section-toggle"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
        >
          <span className="cd-section-number">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span className="cd-section-name">
            <strong>{section.title}</strong>
            <span>
              {section.lessons.length}{" "}
              {section.lessons.length === 1 ? "lesson" : "lessons"}
              {hasAllDurations && ` · ${formatDuration(duration)}`}
              {!lessonBase &&
                previews.length > 0 &&
                ` · ${previews.length} free ${previews.length === 1 ? "preview" : "previews"}`}
            </span>
          </span>
          <ChevronDown
            className={open ? "cd-chevron-open" : ""}
            aria-hidden="true"
          />
        </button>
      </h3>
      <div id={panelId} hidden={!open}>
        {section.description && (
          <p className="cd-section-description">{section.description}</p>
        )}
        {section.lessons.length ? (
          <ol className="cd-lessons">
            {section.lessons.map((lesson) =>
              lessonBase ? (
                <EnrolledLesson
                  key={lesson.id}
                  lesson={lesson}
                  lessonBase={lessonBase}
                  completed={completed.has(lesson.id)}
                />
              ) : (
                <li
                  key={lesson.id}
                  data-preview={lesson.previewable || undefined}
                >
                  {lesson.previewable ? (
                    <PlayCircle aria-hidden="true" />
                  ) : (
                    <LockKeyhole aria-hidden="true" />
                  )}
                  <span className="cd-lesson-name">
                    {lesson.title}
                    {!lesson.previewable && (
                      <span className="cd-lesson-access">Locked lesson</span>
                    )}
                  </span>
                  {lesson.previewable && (
                    <button
                      type="button"
                      className="cd-lesson-preview"
                      aria-label={`Preview free lesson: ${lesson.title}`}
                      onClick={() => onPreview(lesson.id)}
                    >
                      Preview
                    </button>
                  )}
                  {lesson.durationSeconds > 0 && (
                    <span className="cd-lesson-duration">
                      {lesson.durationLabel}
                    </span>
                  )}
                </li>
              ),
            )}
          </ol>
        ) : (
          <p className="cd-section-description">
            Lessons for this section have not been listed yet.
          </p>
        )}
      </div>
    </section>
  );
}

export default function PublicCourseCurriculum({
  course,
  onPreview,
  enrolled,
  completed,
}) {
  const lessonBase = enrolled
    ? `/learn/${encodeURIComponent(course.slug)}/`
    : null;
  // The first section, and every section with a free preview, start open.
  const [expanded, setExpanded] = useState(
    () =>
      new Set(
        course.sections
          .filter(
            (section, index) =>
              index === 0 ||
              section.lessons.some((lesson) => lesson.previewable),
          )
          .map((section) => section.id),
      ),
  );
  const allExpanded =
    course.sections.length > 0 &&
    course.sections.every((section) => expanded.has(section.id));
  const toggleSection = (id) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const freeLessons = freeLessonCount(course);
  return (
    <section
      id="course-curriculum"
      className="cd-section"
      aria-labelledby="curriculum-heading"
    >
      <div className="cd-section-heading">
        <div>
          <p className="cd-eyebrow">Your learning path</p>
          <h2 id="curriculum-heading">Course curriculum</h2>
        </div>
        {course.sections.length > 0 && (
          <button
            type="button"
            className="cd-text-button"
            onClick={() =>
              setExpanded(
                allExpanded
                  ? new Set()
                  : new Set(course.sections.map((section) => section.id)),
              )
            }
          >
            {allExpanded ? "Collapse all" : "Expand all"}
          </button>
        )}
      </div>
      <p className="cd-muted cd-curriculum-summary">
        {course.totalSections == null
          ? "Section count not listed"
          : `${course.totalSections} sections`}{" "}
        ·{" "}
        {course.totalLessons == null
          ? "Lesson count not listed"
          : `${course.totalLessons} lessons`}
        {course.totalDurationSeconds > 0 && ` · ${course.durationLabel} total`}
      </p>
      <div className="cd-syllabus">
        {course.trailerVideo && (
          <button
            type="button"
            className="cd-trailer-lesson"
            onClick={() => onPreview(INTRODUCTION_ID)}
          >
            <PlayCircle aria-hidden="true" />
            <span>
              <strong>Course introduction</strong>
              <span>Meet the course before you begin</span>
            </span>
            <span className="cd-preview-label">Free</span>
          </button>
        )}
        {course.sections.length ? (
          course.sections.map((section, index) => (
            <SyllabusSection
              key={section.id}
              section={section}
              lessonBase={lessonBase}
              completed={completed}
              index={index}
              open={expanded.has(section.id)}
              onToggle={() => toggleSection(section.id)}
              onPreview={onPreview}
            />
          ))
        ) : (
          <div className="cd-empty-curriculum">
            <Layers3 aria-hidden="true" />
            <strong>The lesson outline is not available yet.</strong>
            <p>
              You can explore the course overview
              {course.trailerVideo
                ? " and watch the introduction video"
                : " above"}{" "}
              in the meantime.
            </p>
          </div>
        )}
      </div>
      {!enrolled && course.lessons.length > 0 && (
        <p className="cd-access-note">
          <LockKeyhole aria-hidden="true" />
          {freeLessons > 0
            ? `${freeLessons === 1 ? "One lesson is" : `${freeLessons} lessons are`} free to preview. Enroll to unlock the rest.`
            : course.trailerVideo
              ? "Lesson videos unlock when you enroll. Watch the free introduction video to get a feel for the course."
              : "Lesson videos unlock when you enroll. Explore the overview to learn more about this course."}
        </p>
      )}
    </section>
  );
}
