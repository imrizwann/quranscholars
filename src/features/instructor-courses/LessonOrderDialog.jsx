import { useEffect, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Clock,
  GripVertical,
  Info,
  ListOrdered,
  RotateCcw,
  X,
} from "lucide-react";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import ConfirmationModal from "@/components/ui/ConfirmationModal.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import {
  useGetLessonOrderQuery,
  useReorderLessonsMutation,
} from "@/services/api/instructor/recordedCoursesApi.js";
import { readableError } from "./courseApi.js";
import {
  changeSummary,
  formatDuration,
  moveLesson,
  positionsOf,
  sameOrder,
  videoLabel,
} from "./lesson-order.js";
import "./lesson-order.css";

// Lessons only move up and down.
const verticalOnly = ({ transform }) => ({ ...transform, x: 0 });

/**
 * Reorder the lessons of one section in a dialog. The whole section is loaded,
 * arranged locally (drag by the handle, keyboard, or the arrow buttons) and
 * saved in one request, so nothing changes for learners until "Save order".
 * Clicking outside never closes it; closing with unsaved changes asks first.
 */
export default function LessonOrderDialog({
  open,
  onOpenChange,
  courseId,
  sectionId,
  sectionTitle,
  live = false,
  onBusy,
  returnFocus,
}) {
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  function requestClose() {
    if (saving) return;
    if (dirty) setConfirming(true);
    else onOpenChange(false);
  }
  function close() {
    setConfirming(false);
    setDirty(false);
    onOpenChange(false);
  }
  return (
    <Dialog.Root
      open={open}
      disablePointerDismissal
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else requestClose();
      }}
    >
      <Dialog.Portal>
        {/* The workspace layout is itself a dialog (its mobile menu), which would make this
          one count as nested and hide its backdrop. */}
        <Dialog.Backdrop forceRender className="lo-backdrop" />
        <Dialog.Popup
          className="lo-dialog"
          finalFocus={returnFocus}
          aria-busy={saving || undefined}
        >
          {open && (
            <LessonOrderEditor
              courseId={courseId}
              sectionId={sectionId}
              sectionTitle={sectionTitle}
              live={live}
              saving={saving}
              onDirty={setDirty}
              onSaving={(value) => {
                setSaving(value);
                onBusy?.(value);
              }}
              onClose={requestClose}
              onSaved={close}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
      <ConfirmationModal
        open={confirming}
        danger
        title="Discard the new lesson order?"
        description="The lessons stay in their saved order. Nothing changes for learners."
        confirmLabel="Discard changes"
        cancelLabel="Keep arranging"
        onCancel={() => setConfirming(false)}
        onConfirm={close}
      />
    </Dialog.Root>
  );
}

function LessonOrderEditor({
  courseId,
  sectionId,
  sectionTitle,
  live,
  saving,
  onDirty,
  onSaving,
  onClose,
  onSaved,
}) {
  const query = useGetLessonOrderQuery(
    { courseId, sectionId },
    { refetchOnMountOrArgChange: true },
  );
  const [reorderLessons] = useReorderLessonsMutation();
  // The list as loaded (what is saved now) and the list being arranged.
  const [original, setOriginal] = useState(null);
  const [lessons, setLessons] = useState(null);
  // Only data fetched after this moment is used, so a reload never starts
  // from an older copy of the list.
  const [loadedAfter, setLoadedAfter] = useState(() => Date.now());
  const [error, setError] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  const moveButtons = useRef(new Map());
  const pendingFocus = useRef(null);

  useEffect(() => {
    if (
      original === null &&
      query.data &&
      !query.isFetching &&
      (query.fulfilledTimeStamp ?? 0) >= loadedAfter
    ) {
      setOriginal(query.data.lessons);
      setLessons(query.data.lessons);
    }
  }, [
    original,
    query.data,
    query.isFetching,
    query.fulfilledTimeStamp,
    loadedAfter,
  ]);

  const dirty = Boolean(original && lessons && !sameOrder(original, lessons));
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  // After a move with the arrow buttons, keep focus on the moved lesson: the
  // same button if it can still be used, otherwise the other one.
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    const buttons = moveButtons.current.get(target.id);
    const preferred = buttons?.[target.direction];
    const other = buttons?.[target.direction === "up" ? "down" : "up"];
    (preferred && !preferred.disabled ? preferred : other)?.focus();
  }, [lessons]);

  const sensors = useSensors(
    // A few pixels of movement before a drag starts, so a click on the handle never moves a lesson.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const total = lessons?.length ?? 0;
  const titleOf = (id) =>
    lessons?.find((lesson) => lesson._id === id)?.title || "Lesson";
  const positionOf = (id) =>
    (lessons?.findIndex((lesson) => lesson._id === id) ?? -1) + 1;
  const startingPositions = positionsOf(original || []);

  function move(from, to, direction) {
    if (saving) return;
    const lesson = lessons[from];
    setError(null);
    setLessons((current) => moveLesson(current, from, to));
    if (direction) pendingFocus.current = { id: lesson._id, direction };
    setAnnouncement(
      `${lesson.title} moved to position ${to + 1} of ${lessons.length}.`,
    );
  }

  function undo() {
    setError(null);
    setLessons(original);
    setAnnouncement(
      "Changes undone. The lessons are back in their saved order.",
    );
  }

  function reload() {
    setError(null);
    setOriginal(null);
    setLessons(null);
    setLoadedAfter(Date.now());
    query.refetch();
  }

  async function save() {
    if (!dirty || saving) return;
    setError(null);
    onSaving(true);
    try {
      await reorderLessons({
        courseId,
        sectionId,
        lessonIds: lessons.map((lesson) => lesson._id),
        previousLessonIds: original.map((lesson) => lesson._id),
      }).unwrap();
      onSaved();
    } catch (failure) {
      setError({
        message: readableError(failure),
        // Someone changed the section meanwhile: offer a fresh list.
        stale: failure?.status === 409,
      });
    } finally {
      onSaving(false);
    }
  }

  const announcements = {
    onDragStart: ({ active }) =>
      `Picked up ${titleOf(active.id)}. It is in position ${positionOf(active.id)} of ${total}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${titleOf(active.id)} is over position ${positionOf(over.id)} of ${total}.`
        : `${titleOf(active.id)} is no longer over the list.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `${titleOf(active.id)} dropped at position ${positionOf(over.id)} of ${total}.`
        : `${titleOf(active.id)} dropped. Its position did not change.`,
    onDragCancel: ({ active }) =>
      `Moving cancelled. ${titleOf(active.id)} stays at position ${positionOf(active.id)} of ${total}.`,
  };

  const loading = !lessons && !query.error;
  return (
    <>
      <header className="lo-head">
        <span className="lo-head-icon">
          <ArrowUpDown size={20} aria-hidden="true" />
        </span>
        <div className="lo-head-copy">
          <Dialog.Title className="lo-title">Reorder lessons</Dialog.Title>
          <Dialog.Description className="lo-subtitle">
            {sectionTitle ? (
              <>
                <strong dir="auto">{sectionTitle}</strong>.{" "}
              </>
            ) : null}
            Drag a lesson by its handle, or use the arrows. Nothing changes
            until you save.
          </Dialog.Description>
        </div>
        <button
          type="button"
          className="cw-button cw-icon-button lo-close"
          aria-label="Close reorder lessons"
          title="Close"
          disabled={saving}
          onClick={onClose}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="lo-body">
        <p className="lo-note" data-live={live || undefined}>
          <Info size={16} aria-hidden="true" />
          <span>
            {live
              ? "This course is live. Learners see the new order as soon as you save. Their progress, notes and quiz results stay as they are."
              : "Learners will follow the lessons in this order once the course is published."}
          </span>
        </p>

        {loading && (
          <LoadingState label="Loading lessons" className="lo-loading" />
        )}
        {query.error && !lessons && (
          <div className="cw-error" role="alert">
            {readableError(query.error)}{" "}
            <AsyncButton className="cw-button" onClick={reload}>
              Try again
            </AsyncButton>
          </div>
        )}
        {lessons && total < 2 && (
          <div className="lo-empty">
            <ListOrdered size={28} aria-hidden="true" />
            <p>
              {total === 0
                ? "This section has no lessons yet."
                : "This section has one lesson. Add another to change the order."}
            </p>
          </div>
        )}
        {lessons && total >= 2 && (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            modifiers={[verticalOnly]}
            accessibility={{
              announcements,
              screenReaderInstructions: {
                draggable:
                  "To pick up a lesson, press Space or Enter. Use the up and down arrow keys to move it, then press Space or Enter to drop it, or Escape to cancel.",
              },
            }}
            onDragStart={() => setError(null)}
            onDragEnd={({ active, over }) => {
              if (!over || active.id === over.id) return;
              move(positionOf(active.id) - 1, positionOf(over.id) - 1);
            }}
          >
            <SortableContext
              items={lessons.map((lesson) => lesson._id)}
              strategy={verticalListSortingStrategy}
              disabled={saving}
            >
              <ol
                className="lo-list"
                aria-label={`Lessons in ${sectionTitle || "this section"}`}
              >
                {lessons.map((lesson, index) => (
                  <LessonRow
                    key={lesson._id}
                    lesson={lesson}
                    index={index}
                    total={total}
                    startedAt={startingPositions.get(lesson._id)}
                    disabled={saving}
                    onMove={move}
                    buttonRef={(direction, node) => {
                      const buttons = moveButtons.current.get(lesson._id) || {};
                      buttons[direction] = node;
                      moveButtons.current.set(lesson._id, buttons);
                    }}
                  />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        )}

        {error && (
          <div className="cw-error lo-error" role="alert">
            <span>{error.message}</span>
            {error.stale && (
              <button
                type="button"
                className="cw-button cw-button-compact"
                onClick={reload}
              >
                <RotateCcw size={15} aria-hidden="true" />
                Reload lessons
              </button>
            )}
          </div>
        )}
      </div>

      <footer className="lo-foot">
        <p className="lo-summary" data-changed={dirty || undefined}>
          {lessons ? changeSummary(original, lessons) : ""}
        </p>
        <div className="lo-actions">
          {dirty && (
            <button
              type="button"
              className="cw-button"
              disabled={saving}
              onClick={undo}
            >
              <RotateCcw size={15} aria-hidden="true" />
              Undo changes
            </button>
          )}
          <button
            type="button"
            className="cw-button"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </button>
          <AsyncButton
            className="cw-button cw-primary lo-save"
            loading={saving}
            loadingLabel="Saving order"
            disabled={!dirty}
            onClick={save}
          >
            Save order
          </AsyncButton>
        </div>
      </footer>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
    </>
  );
}

function LessonRow({
  lesson,
  index,
  total,
  startedAt,
  disabled,
  onMove,
  buttonRef,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: lesson._id, disabled });
  const position = index + 1;
  const moved = startedAt !== undefined && startedAt !== position;
  const status = lesson.video?.status || "NOT_UPLOADED";
  const duration = formatDuration(lesson.video?.duration);
  return (
    <li
      ref={setNodeRef}
      className="lo-row"
      data-dragging={isDragging || undefined}
      data-moved={moved || undefined}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        className="lo-handle"
        aria-label={`Drag to move ${lesson.title}`}
        title="Drag to move"
        disabled={disabled}
        {...attributes}
        {...listeners}
      >
        <GripVertical size={18} aria-hidden="true" />
      </button>
      <span className="lo-position" aria-hidden="true">
        {position}
      </span>
      <div className="lo-copy">
        <span className="lo-lesson-title" dir="auto">
          <span className="sr-only">
            Position {position} of {total}:{" "}
          </span>
          {lesson.title}
        </span>
        <span className="lo-meta">
          <span className="lo-chip" data-status={status}>
            {videoLabel(status)}
          </span>
          {duration && (
            <span className="lo-chip lo-duration">
              <Clock size={12} aria-hidden="true" />
              {duration}
            </span>
          )}
          <span
            className="lo-chip"
            data-published={lesson.published || undefined}
          >
            {lesson.published ? "Published" : "Draft"}
          </span>
          {moved && (
            <span className="lo-chip lo-was">
              {startedAt > position ? (
                <ArrowUp size={12} aria-hidden="true" />
              ) : (
                <ArrowDown size={12} aria-hidden="true" />
              )}
              Was {startedAt}
            </span>
          )}
        </span>
      </div>
      <div className="lo-moves">
        <button
          type="button"
          ref={(node) => buttonRef("up", node)}
          className="cw-button cw-icon-button lo-move"
          aria-label={`Move ${lesson.title} up`}
          title="Move up"
          disabled={disabled || index === 0}
          onClick={() => onMove(index, index - 1, "up")}
        >
          <ChevronUp size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          ref={(node) => buttonRef("down", node)}
          className="cw-button cw-icon-button lo-move"
          aria-label={`Move ${lesson.title} down`}
          title="Move down"
          disabled={disabled || index === total - 1}
          onClick={() => onMove(index, index + 1, "down")}
        >
          <ChevronDown size={18} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}
