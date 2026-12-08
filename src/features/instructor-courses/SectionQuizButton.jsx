import { forwardRef } from "react";
import { ClipboardCheck } from "lucide-react";
import api from "@/services/api/instructor/recordedCoursesApi.js";

// Opens the section quiz dialog and shows the quiz state at a glance.
function quizStatus(quiz) {
  const count = quiz?.questions?.length || 0;
  if (!quiz?.version || !count) return { state: "none", label: "Not set up" };
  return {
    state: quiz.published ? "published" : "draft",
    label: `${quiz.published ? "Published" : "Draft"} · ${count}`,
  };
}

const SectionQuizButton = forwardRef(function SectionQuizButton(
  { courseId, sectionId, disabled, onOpen },
  ref,
) {
  const quiz = api.endpoints.getSectionQuiz.useQuery({ courseId, sectionId });
  const status = quiz.currentData ? quizStatus(quiz.currentData) : null;
  return (
    <button
      ref={ref}
      type="button"
      className="cw-button cw-button-compact studio-quiz-open"
      disabled={disabled}
      onClick={onOpen}
      aria-label={`Manage quiz${status ? `, ${status.label}` : ""}`}
    >
      <ClipboardCheck size={15} aria-hidden="true" />
      <span>Manage quiz</span>
      {status && (
        <span
          className="studio-quiz-status"
          data-state={status.state}
          aria-hidden="true"
        >
          {status.label}
        </span>
      )}
    </button>
  );
});
export default SectionQuizButton;
