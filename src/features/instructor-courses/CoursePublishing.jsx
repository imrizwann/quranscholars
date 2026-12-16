import { useState } from "react";
import { Check, ChevronRight, Circle, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import api from "@/services/api/instructor/recordedCoursesApi.js";
import { QueryMessage } from "./WorkspaceParts.jsx";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import ConfirmationModal from "@/components/ui/ConfirmationModal.jsx";
import { userMessage } from "@/lib/user-messages.js";
import "@/features/legal/agreement.css";

export default function CoursePublishing({
  course,
  disabled,
  active,
  onBusy,
  onReview,
}) {
  const query = api.endpoints.getReadiness.useQuery(
    { courseId: course._id },
    { skip: !active, refetchOnMountOrArgChange: true },
  );
  const [publish, { isLoading }] = api.endpoints.publishCourse.useMutation();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  // Each publish is a moment to confirm the course follows the content guidelines.
  const [followsGuidelines, setFollowsGuidelines] = useState(false);
  const data = query.currentData;
  if (course.status === "Archived")
    return (
      <section className="cw-card">
        <h2>Archived course</h2>
        <p className="cw-muted">
          Your enrolled learners retain access to their published lessons and
          saved progress. Restore the course above before publishing updates.
        </p>
        <Link className="cw-text-link" to={`/learn/${course.slug}`}>
          Preview the learning experience
        </Link>
      </section>
    );
  return (
    <section id="course-publish-checklist" tabIndex={-1} className="cw-card">
      <div className="cw-row cw-between">
        <h2>
          {course.published
            ? "Review your published course"
            : "Ready to share your course?"}
        </h2>
        <button
          type="button"
          className="cw-button cw-button-compact"
          disabled={disabled || query.isFetching || !active}
          onClick={query.refetch}
        >
          <RefreshCw size={15} />
          Check again
        </button>
      </div>
      <p className="cw-muted">
        Complete the checklist, preview your lessons, and publish when you are
        ready. Lesson videos stay available only to you and enrolled learners.
      </p>
      <QueryMessage
        query={{
          data,
          loading: query.isFetching,
          error: query.error,
          refresh: query.refetch,
        }}
        label="Checking your course"
      />
      {data?.checks?.length > 0 && (
        <div className="cw-readiness-progress">
          <div>
            <strong>
              {data.checks.filter((check) => check.ready).length} of{" "}
              {data.checks.length} ready
            </strong>
            <span>
              {data.ready
                ? "Everything required is in place."
                : "Complete the remaining items to publish."}
            </span>
          </div>
          <progress
            max={data.checks.length}
            value={data.checks.filter((check) => check.ready).length}
            aria-label="Publishing checklist progress"
          />
        </div>
      )}
      <ul className="cw-readiness-list">
        {data?.checks.map((check) => (
          <li key={check.id} data-ready={check.ready || undefined}>
            <span className="cw-readiness-mark">
              {check.ready ? (
                <Check size={14} strokeWidth={3} aria-label="Ready" />
              ) : (
                <Circle size={14} aria-label="Not ready yet" />
              )}
            </span>
            <div>
              <strong>{check.label}</strong>
              <p className="cw-muted">{check.detail}</p>
            </div>
            {check.id !== "playback" && (
              <button
                type="button"
                className="cw-button cw-button-compact"
                onClick={() => onReview(check.tab || check.id)}
              >
                Review
                <ChevronRight size={15} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {data?.quizCounts &&
        data.quizCounts.published + data.quizCounts.draft > 0 && (
          <div className="cw-notice">
            <div className="cw-row cw-between">
              <strong>Section quizzes (optional)</strong>
              <button
                type="button"
                className="cw-button cw-button-compact"
                onClick={() => onReview("curriculum")}
              >
                Review quizzes
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            </div>
            <p>
              {data.quizCounts.published} published · {data.quizCounts.draft}{" "}
              draft
            </p>
            <p>
              {data.quizCounts.draft > 0
                ? "Draft quizzes stay hidden when you publish the course. Open each quiz in Curriculum, select Publish quiz, and save to make it available."
                : "Published quizzes unlock after their section’s lessons."}{" "}
              Quizzes do not block course publication or learner completion.
            </p>
          </div>
        )}
      {error && (
        <p className="cw-error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="cw-notice" role="status">
          Your course is published. Learners can now explore it in the
          catalogue.
        </p>
      )}
      <div className="cw-row cw-between">
        {course.published ? (
          <Link className="cw-text-link" to={`/courses/${course.slug}`}>
            View course page
          </Link>
        ) : (
          <span className="cw-muted">Your introduction video is optional.</span>
        )}
        <AsyncButton
          className="cw-button cw-primary"
          disabled={
            disabled || !data?.ready || Boolean(query.error) || query.isFetching
          }
          loading={isLoading}
          onClick={() => {
            setFollowsGuidelines(false);
            setConfirm(true);
          }}
        >
          {course.published ? "Publish course updates" : "Publish course"}
        </AsyncButton>
      </div>
      <ConfirmationModal
        open={confirm}
        title={
          course.published ? "Publish course updates?" : "Publish this course?"
        }
        description="Your course details, introduction video and free preview lessons will be visible in the catalogue. New lessons will become available to enrolled learners. Saved lesson progress is retained; adding lessons can change overall course completion. Preview each video before continuing."
        confirmLabel="Publish course"
        busy={isLoading}
        confirmDisabled={!followsGuidelines}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          if (isLoading) return;
          setError("");
          onBusy(true);
          try {
            await publish({ courseId: course._id }).unwrap();
            setSaved(true);
            setConfirm(false);
          } catch (failure) {
            setError(userMessage(failure));
            setConfirm(false);
          } finally {
            onBusy(false);
          }
        }}
      >
        <label
          className="agreement-consent agreement-consent-label publish-guidelines"
          htmlFor={`publish-guidelines-${course._id}`}
        >
          <input
            id={`publish-guidelines-${course._id}`}
            type="checkbox"
            checked={followsGuidelines}
            disabled={isLoading}
            onChange={(event) => setFollowsGuidelines(event.target.checked)}
          />
          <span>
            I confirm this course is educational and follows the{" "}
            <a
              href="/instructor-agreement#prohibited"
              target="_blank"
              rel="noopener"
              className="cw-text-link"
            >
              Content Guidelines
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            : nothing violent, sexual, hateful, harmful or unrelated, and only
            material I have the right to share.
          </span>
        </label>
      </ConfirmationModal>
    </section>
  );
}
