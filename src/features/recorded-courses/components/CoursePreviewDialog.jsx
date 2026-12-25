import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowRight, PlayCircle, Volume2, X } from "lucide-react";
import CourseVideo from "./CourseVideo.jsx";
import PreviewLessonVideo from "./PreviewLessonVideo.jsx";
import { coursePreviewItems } from "../model/coursePreview.js";
import "./course-preview.css";

/**
 * "Preview this course": the introduction video and the free preview lessons in
 * one player, with a list to switch between them. The page mounts it when a
 * preview is requested and removes it once the closing transition ends, so
 * closing always stops playback.
 */
export default function CoursePreviewDialog({
  course,
  enrolled,
  startId,
  open,
  onClose,
  onClosed,
}) {
  const items = coursePreviewItems(course);
  const [activeId, setActiveId] = useState(() =>
    items.some((item) => item.id === startId) ? startId : items[0]?.id,
  );
  const active = items.find((item) => item.id === activeId) || items[0];
  // "Enroll" moves focus to the enrollment card instead of back to the trigger.
  const focusAfter = useRef(null);
  const lessons = course.totalLessons;

  function enroll() {
    focusAfter.current = document.getElementById("course-enrollment");
    onClose();
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => !next && onClose()}
      onOpenChangeComplete={(next) => !next && onClosed()}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="cpv-backdrop qs-backdrop-motion" />
        <Dialog.Popup
          className="cpv-dialog qs-dialog-motion"
          finalFocus={() => focusAfter.current || true}
        >
          <header className="cpv-header">
            <div>
              <p className="cpv-eyebrow">Course preview</p>
              <Dialog.Title className="cpv-title">{course.title}</Dialog.Title>
            </div>
            <Dialog.Close className="cpv-close" aria-label="Close preview">
              <X aria-hidden="true" />
            </Dialog.Close>
          </header>
          <Dialog.Description className="sr-only">
            {enrolled
              ? "Watch the free videos from this course."
              : "Watch the free videos from this course before you enroll."}
          </Dialog.Description>
          <div className="cpv-layout">
            <div className="cpv-stage">
              {active?.kind === "introduction" ? (
                <CourseVideo
                  src={{
                    src: course.trailerVideo,
                    type: "application/x-mpegurl",
                  }}
                  poster={course.thumbnail}
                  title={`${course.title} - introduction`}
                />
              ) : active ? (
                <PreviewLessonVideo
                  slug={course.slug}
                  lessonId={active.id}
                  title={active.title}
                  poster={course.thumbnail}
                />
              ) : null}
            </div>
            <div className="cpv-side">
              <h3 id="cpv-list-title" className="cpv-list-title">
                Free videos
                <span>{items.length}</span>
              </h3>
              <ol className="cpv-list" aria-labelledby="cpv-list-title">
                {items.map((item) => {
                  const current = item.id === active?.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="cpv-item"
                        aria-current={current || undefined}
                        onClick={() => setActiveId(item.id)}
                      >
                        {current ? (
                          <Volume2 aria-hidden="true" />
                        ) : (
                          <PlayCircle aria-hidden="true" />
                        )}
                        <span className="cpv-item-text">
                          <strong>{item.title}</strong>
                          <span>{item.detail}</span>
                        </span>
                        {item.durationLabel && (
                          <span className="cpv-item-duration">
                            {item.durationLabel}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ol>
              <div className="cpv-cta">
                {enrolled ? (
                  <Link
                    className="cw-button cw-primary"
                    to={
                      active?.kind === "lesson"
                        ? `/learn/${encodeURIComponent(course.slug)}/${encodeURIComponent(active.id)}`
                        : `/learn/${encodeURIComponent(course.slug)}`
                    }
                  >
                    {active?.kind === "lesson"
                      ? "Open lesson"
                      : "Continue learning"}
                    <ArrowRight aria-hidden="true" />
                  </Link>
                ) : (
                  <>
                    <p>
                      {lessons > 0
                        ? `Enroll to unlock all ${lessons} ${lessons === 1 ? "lesson" : "lessons"}.`
                        : "Enroll to unlock the full course."}
                    </p>
                    <button
                      type="button"
                      className="cw-button cw-primary"
                      onClick={enroll}
                    >
                      Enroll in this course
                      <ArrowRight aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
