import { useId, useState } from "react";
import { Eye } from "lucide-react";
import {
  useGetPreviewLessonsQuery,
  useSetLessonPreviewMutation,
} from "@/services/api/instructor/recordedCoursesApi.js";
import { userMessage } from "@/lib/user-messages.js";
import "./lesson-preview.css";

// Lets the instructor offer this lesson free to every visitor on the course page.
export default function LessonPreviewToggle({ target, video, disabled }) {
  const hintId = useId();
  const [error, setError] = useState("");
  const summary = useGetPreviewLessonsQuery({ courseId: target.courseId });
  const [save, saving] = useSetLessonPreviewMutation();
  const data = summary.currentData;
  const marked = data?.lessons.find((lesson) => lesson._id === target.lessonId);
  const on = Boolean(marked);
  const limit = data?.limit ?? 3;
  const used = data?.lessons.length ?? 0;
  const ready = video?.status === "COMPLETED";
  const full = !on && used >= limit;
  const hint = !data
    ? summary.isError
      ? "Free preview settings could not be loaded."
      : "Loading free preview settings..."
    : on
      ? marked.live
        ? `Anyone can watch this lesson on the course page before enrolling. ${used} of ${limit} free previews used.`
        : `Visitors can watch it once this lesson is published and its video is ready. ${used} of ${limit} free previews used.`
      : !ready
        ? "Upload a video and wait for it to finish processing to offer this lesson as a free preview."
        : full
          ? `You are already offering ${limit} free preview lessons. Turn one off to choose this lesson.`
          : `Let anyone watch this lesson before enrolling. ${used} of ${limit} free previews used.`;

  async function toggle() {
    setError("");
    try {
      await save({ ...target, preview: !on }).unwrap();
    } catch (failure) {
      setError(userMessage(failure, "The free preview could not be changed."));
    }
  }

  return (
    <div className="lp-toggle" data-on={on || undefined}>
      <Eye size={18} aria-hidden="true" />
      <div className="lp-copy">
        <strong>Free preview</strong>
        <p id={hintId}>{hint}</p>
        {error && (
          <p className="lp-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Free preview"
        aria-describedby={hintId}
        className="lp-switch"
        data-on={on || undefined}
        disabled={
          disabled || !data || saving.isLoading || (!on && (!ready || full))
        }
        onClick={toggle}
      >
        <span className="lp-switch-track" aria-hidden="true">
          <span />
        </span>
        {on ? "On" : "Off"}
      </button>
    </div>
  );
}
