import { Eye, PlayCircle } from "lucide-react";
import { useGetPreviewLessonsQuery } from "@/services/api/instructor/recordedCoursesApi.js";
import "./lesson-preview.css";

// The lessons this course offers free on its public page, on the studio Media tab.
export default function PreviewLessonsSummary({ courseId }) {
  const summary = useGetPreviewLessonsQuery({ courseId });
  const data = summary.currentData;
  return (
    <section className="cw-card" aria-labelledby="free-preview-heading">
      <div className="cw-card-heading">
        <span className="cw-heading-icon">
          <Eye size={21} aria-hidden="true" />
        </span>
        <div>
          <h2 id="free-preview-heading">Free preview lessons</h2>
          <p className="cw-muted">
            Visitors can watch up to {data?.limit ?? 3} lessons before they
            enroll, together with your introduction video. A short lesson
            introducing yourself works well here.
          </p>
        </div>
      </div>
      {!data ? (
        <p
          className="lp-summary-note"
          role={summary.isError ? "alert" : "status"}
        >
          {summary.isError
            ? "Free preview lessons could not be loaded."
            : "Loading free preview lessons..."}
        </p>
      ) : data.lessons.length ? (
        <ul className="lp-summary-list">
          {data.lessons.map((lesson) => (
            <li key={lesson._id}>
              <PlayCircle size={18} aria-hidden="true" />
              <span className="lp-copy">
                <strong>{lesson.title}</strong>
                {lesson.sectionTitle && <span>{lesson.sectionTitle}</span>}
              </span>
              <span
                className="lp-badge"
                data-tone={lesson.live ? undefined : "waiting"}
              >
                {lesson.live ? "Free to watch" : "Not visible yet"}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="lp-summary-note">No free preview lessons yet.</p>
      )}
      {data && (
        <p className="lp-summary-note">
          {data.lessons.length} of {data.limit} used. To choose a lesson, open
          it on the Curriculum tab and turn on Free preview.
          {data.lessons.some((lesson) => !lesson.live) &&
            " A lesson becomes visible once it is published and its video has finished processing."}
        </p>
      )}
    </section>
  );
}
