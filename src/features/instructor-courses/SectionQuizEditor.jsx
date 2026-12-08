import { useEffect, useId, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Tabs } from "@base-ui/react/tabs";
import {
  ChartColumn,
  Check,
  ClipboardCheck,
  ClipboardCopy,
  Eye,
  ListPlus,
  PencilLine,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import api from "@/services/api/instructor/recordedCoursesApi.js";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import ConfirmationModal from "@/components/ui/ConfirmationModal.jsx";
import { QueryMessage } from "./WorkspaceParts.jsx";
import { userMessage } from "@/lib/user-messages.js";
import { validateQuizDraft } from "./quiz-draft.js";
import { QUIZ_LIMITS, isBlankQuestion } from "./quiz-rules.js";
import { copyToClipboard, quizToText } from "./quiz-import.js";
import QuizImport from "./QuizImport.jsx";
import QuizPreview from "./QuizPreview.jsx";
import QuizResults from "./QuizResults.jsx";
import "./section-quiz.css";

const MAX_QUESTIONS = QUIZ_LIMITS.questions,
  MAX_OPTIONS = QUIZ_LIMITS.options;
const letter = (index) => String.fromCharCode(65 + index);
const question = () => ({
  prompt: "",
  options: ["", "", "", ""],
  correctOption: 0,
  explanation: "",
});

/**
 * The section quiz editor in a large dialog, separate from the section and lesson forms.
 * Clicking outside never closes it; closing with unsaved changes asks first, and nothing
 * closes while a save is in progress. Tabs: Questions (the editor), Preview (the quiz as
 * learners take it, from the current questions) and Results (learner results for the saved quiz).
 */
export default function SectionQuizEditor({
  courseId,
  sectionId,
  sectionTitle,
  open,
  onOpenChange,
  disabled,
  onEditing,
  onBusy,
  returnFocus,
  quranContent = false,
}) {
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  function requestClose() {
    if (saving) return;
    if (dirty) setConfirming(true);
    else onOpenChange(false);
  }
  function discard() {
    setConfirming(false);
    setDirty(false);
    onEditing(false);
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
        {/* The workspace layout is itself inside a dialog (its mobile menu), which would make this
          one count as nested and hide its backdrop. */}
        <Dialog.Backdrop forceRender className="qz-dialog-backdrop" />
        <Dialog.Popup
          className="qz-dialog"
          finalFocus={returnFocus}
          aria-busy={saving || undefined}
        >
          <header className="qz-dialog-head">
            <span className="qz-head-icon">
              <ClipboardCheck size={20} aria-hidden="true" />
            </span>
            <div className="qz-head-copy">
              <Dialog.Title className="qz-dialog-title">
                Section quiz
              </Dialog.Title>
              <Dialog.Description className="cw-field-hint">
                {sectionTitle ? (
                  <>
                    <strong dir="auto">{sectionTitle}</strong>.{" "}
                  </>
                ) : null}
                An optional knowledge check that unlocks after this section’s
                lessons.
              </Dialog.Description>
            </div>
            <button
              type="button"
              className="cw-button cw-icon-button qz-dialog-close"
              aria-label="Close quiz editor"
              title="Close"
              disabled={saving}
              onClick={requestClose}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          <QuizEditor
            courseId={courseId}
            sectionId={sectionId}
            disabled={disabled}
            quranContent={quranContent}
            onBusy={(value) => {
              setSaving(value);
              onBusy(value);
            }}
            onEditing={(value) => {
              setDirty(value);
              onEditing(value);
            }}
          />
        </Dialog.Popup>
      </Dialog.Portal>
      <ConfirmationModal
        open={confirming}
        danger
        title="Discard your quiz changes?"
        description="Your unsaved questions and settings will be lost. Saved questions are not affected."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        onCancel={() => setConfirming(false)}
        onConfirm={discard}
      />
    </Dialog.Root>
  );
}

function QuizEditor({
  courseId,
  sectionId,
  disabled,
  onEditing,
  onBusy,
  quranContent,
}) {
  const query = api.endpoints.getSectionQuiz.useQuery(
    { courseId, sectionId },
    { refetchOnMountOrArgChange: true },
  );
  if (!query.currentData)
    return (
      <div className="course-workspace qz-dialog-body">
        <QueryMessage
          query={{
            error: query.error,
            loading: query.isFetching,
            refresh: query.refetch,
          }}
          label="Loading section quiz"
        />
      </div>
    );
  // A background read failure must not unmount an instructor's unsaved questions.
  return (
    <QuizFields
      initial={query.currentData}
      courseId={courseId}
      sectionId={sectionId}
      disabled={disabled}
      quranContent={quranContent}
      onEditing={onEditing}
      onBusy={onBusy}
      readError={
        <QueryMessage query={{ error: query.error, refresh: query.refetch }} />
      }
    />
  );
}

function QuizFields({
  initial,
  courseId,
  sectionId,
  disabled,
  onEditing,
  onBusy,
  readError,
  quranContent,
}) {
  const [tab, setTab] = useState("edit");
  const initialDraft = (value) => ({
    ...value,
    questions: value.questions?.length
      ? value.questions.map((item) => ({
          ...item,
          options: [...item.options],
          explanation: item.explanation || "",
        }))
      : [question()],
  });
  const [draft, setDraft] = useState(() => initialDraft(initial));
  const [error, setError] = useState("");
  const [invalidField, setInvalidField] = useState("");
  const errorId = useId(),
    formId = useId();
  const pending = useRef(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState("");
  const noticeRef = useRef(null);
  const [save, saving] = api.endpoints.saveSectionQuiz.useMutation();
  const editing = useRef(onEditing);
  const baseline = useRef(initial);
  editing.current = onEditing;
  useEffect(() => () => editing.current(false), []);
  function change(update) {
    setDraft((previous) =>
      typeof update === "function"
        ? update(previous)
        : { ...previous, ...update },
    );
    setError("");
    setInvalidField("");
    setSaved(false);
    setDirty(true);
    setNotice("");
    setCopied("");
    onEditing(true);
  }
  const filled = draft.questions.filter((item) => !isBlankQuestion(item));
  function addImported(questions, mode) {
    // A new quiz starts with one empty question; it is replaced rather than kept.
    change((previous) => ({
      ...previous,
      questions:
        mode === "replace"
          ? questions
          : [
              ...previous.questions.filter((item) => !isBlankQuestion(item)),
              ...questions,
            ],
    }));
    setImporting(false);
    setNotice(
      `${questions.length} ${questions.length === 1 ? "question" : "questions"} added. Check them below, then save the quiz.`,
    );
    requestAnimationFrame(() => noticeRef.current?.focus());
  }
  async function copyQuestions() {
    try {
      await copyToClipboard(quizToText(filled));
      setCopied(
        `${filled.length} ${filled.length === 1 ? "question" : "questions"} copied as text. You can edit them anywhere and paste them back.`,
      );
    } catch {
      setCopied(
        "Your browser blocked copying. Allow clipboard access and try again.",
      );
    }
  }
  function changeQuestion(index, field, value) {
    change((previous) => ({
      ...previous,
      questions: previous.questions.map((item, i) =>
        i === index ? { ...item, [field]: value } : item,
      ),
    }));
  }
  function removeOption(index, optionIndex) {
    change((previous) => ({
      ...previous,
      questions: previous.questions.map((value, i) =>
        i !== index
          ? value
          : {
              ...value,
              options: value.options.filter((_, n) => n !== optionIndex),
              correctOption:
                value.correctOption === optionIndex
                  ? 0
                  : value.correctOption > optionIndex
                    ? value.correctOption - 1
                    : value.correctOption,
            },
      ),
    }));
  }
  async function submit(event) {
    event.preventDefault();
    if (pending.current || saving.isLoading || disabled) return;
    const invalid = validateQuizDraft(draft);
    if (invalid) {
      setError(invalid.message);
      setInvalidField(invalid.field);
      event.currentTarget.elements.namedItem(invalid.field)?.focus();
      return;
    }
    pending.current = true;
    onBusy(true);
    setError("");
    try {
      const quiz = {
        version: draft.version,
        title: draft.title,
        passingPercent: Number(draft.passingPercent),
        published: draft.published,
        questions: draft.questions.map((item) => ({
          prompt: item.prompt,
          options: item.options,
          correctOption: Number(item.correctOption),
          explanation: item.explanation || "",
        })),
      };
      const result = await save({ courseId, sectionId, quiz }).unwrap();
      baseline.current = result;
      setDraft(initialDraft(result));
      setDirty(false);
      onEditing(false);
      setSaved(true);
    } catch (failure) {
      setError(userMessage(failure));
    } finally {
      pending.current = false;
      onBusy(false);
    }
  }
  function cancel() {
    baseline.current = initial;
    setDraft(initialDraft(initial));
    setError("");
    setInvalidField("");
    setSaved(false);
    setDirty(false);
    setNotice("");
    onEditing(false);
  }
  const blocked = disabled || saving.isLoading;
  const inputError = (name) => ({
    "aria-invalid": invalidField === name || undefined,
    "aria-describedby": invalidField === name ? errorId : undefined,
  });
  const live = baseline.current.published;

  // The import panel sits outside the form, so Enter in its fields cannot save the quiz.
  // The Questions panel stays mounted, so switching tabs keeps unsaved edits. The studio class
  // gives the editor and results their usual field and button styles outside the page; the
  // preview is left without it so it looks exactly like the learner's page.
  return (
    <Tabs.Root className="qz-tabs-root" value={tab} onValueChange={setTab}>
      <Tabs.List className="qz-tabs" aria-label="Quiz">
        <Tabs.Tab value="edit" disabled={saving.isLoading}>
          <PencilLine size={16} aria-hidden="true" />
          Questions
        </Tabs.Tab>
        <Tabs.Tab value="preview" disabled={saving.isLoading}>
          <Eye size={16} aria-hidden="true" />
          Preview
        </Tabs.Tab>
        <Tabs.Tab value="results" disabled={saving.isLoading}>
          <ChartColumn size={16} aria-hidden="true" />
          Results
        </Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel
        value="edit"
        keepMounted
        className="course-workspace qz-dialog-body"
      >
        <section className="qz" aria-label="Quiz editor">
          {readError}
          <div className="qz-bulk-bar">
            <button
              type="button"
              className="cw-button cw-button-compact"
              aria-expanded={importing}
              disabled={blocked}
              onClick={() => setImporting((value) => !value)}
            >
              <ListPlus size={15} aria-hidden="true" />
              Add questions in bulk
            </button>
            <button
              type="button"
              className="cw-button cw-button-compact"
              disabled={blocked || !filled.length}
              onClick={copyQuestions}
            >
              <ClipboardCopy size={15} aria-hidden="true" />
              Copy questions
            </button>
          </div>
          {copied && (
            <p className="cw-notice" role="status">
              {copied}
            </p>
          )}
          {importing && (
            <QuizImport
              existingCount={filled.length}
              disabled={blocked}
              quranContent={quranContent}
              onAdd={addImported}
              onClose={() => setImporting(false)}
            />
          )}
          <form
            id={formId}
            className="cw-quiz-form qz-form"
            onSubmit={submit}
            noValidate
          >
            <div className="qz-summary">
              <span
                className="qz-badge"
                data-state={live ? "published" : "draft"}
              >
                {live ? "Published" : "Draft"}
              </span>
              <span>
                {draft.questions.length}{" "}
                {draft.questions.length === 1 ? "question" : "questions"}
              </span>
              <span aria-hidden="true">·</span>
              <span>Pass mark {draft.passingPercent || "-"}%</span>
            </div>
            <p
              className={live ? "cw-notice" : "cw-field-hint qz-visibility"}
              role="status"
            >
              {live
                ? "Published quiz. Enrolled learners can find it in their learning path."
                : "Draft quiz - hidden from learners. Select Publish quiz and save when it is ready. Publishing the course does not publish draft quizzes."}
            </p>
            {error && (
              <p id={errorId} className="cw-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p
                ref={noticeRef}
                tabIndex={-1}
                className="cw-notice"
                role="status"
              >
                {notice}
              </p>
            )}

            <fieldset className="qz-settings" disabled={blocked}>
              <legend className="sr-only">Quiz settings</legend>
              <label className="qz-title">
                Quiz title
                <input
                  name="title"
                  dir="auto"
                  {...inputError("title")}
                  required
                  minLength={3}
                  maxLength={QUIZ_LIMITS.title}
                  value={draft.title}
                  onChange={(event) => change({ title: event.target.value })}
                />
              </label>
              <label className="qz-pass">
                Pass mark (%)
                <input
                  name="passingPercent"
                  {...inputError("passingPercent")}
                  type="number"
                  inputMode="numeric"
                  required
                  min={1}
                  max={100}
                  step={1}
                  value={draft.passingPercent}
                  onChange={(event) =>
                    change({ passingPercent: event.target.value })
                  }
                />
              </label>
              <label className="cw-quiz-checkbox qz-switch">
                <input
                  name="published"
                  type="checkbox"
                  role="switch"
                  checked={draft.published}
                  onChange={(event) =>
                    change({ published: event.target.checked })
                  }
                />
                <span className="qz-switch-track" aria-hidden="true" />
                <span>
                  <strong>Publish quiz to enrolled learners</strong>
                  <small>
                    {draft.published
                      ? "Learners will see it after this section’s lessons."
                      : "Hidden from learners while it is a draft."}
                  </small>
                </span>
              </label>
            </fieldset>

            <ol className="qz-questions">
              {draft.questions.map((item, index) => (
                <li key={index}>
                  <fieldset
                    className="cw-quiz-question qz-question"
                    disabled={blocked}
                  >
                    <legend className="sr-only">Question {index + 1}</legend>
                    <div className="qz-question-head">
                      <span className="qz-number" aria-hidden="true">
                        {index + 1}
                      </span>
                      <label className="qz-prompt">
                        Question {index + 1}
                        <textarea
                          name={`questions[${index}][prompt]`}
                          dir="auto"
                          rows={1}
                          {...inputError(`questions[${index}][prompt]`)}
                          required
                          minLength={3}
                          maxLength={QUIZ_LIMITS.prompt}
                          value={item.prompt}
                          placeholder="Type the question learners will answer"
                          onChange={(event) =>
                            changeQuestion(index, "prompt", event.target.value)
                          }
                        />
                      </label>
                      {draft.questions.length > 1 && (
                        <button
                          type="button"
                          className="cw-button cw-danger cw-icon-button"
                          aria-label={`Remove question ${index + 1}`}
                          title="Remove question"
                          onClick={() =>
                            change((previous) => ({
                              ...previous,
                              questions: previous.questions.filter(
                                (_, i) => i !== index,
                              ),
                            }))
                          }
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <div
                      className="qz-options"
                      role="group"
                      aria-label={`Answer options for question ${index + 1}`}
                    >
                      <p className="qz-options-hint">
                        Answer options · select the correct one
                      </p>
                      {item.options.map((option, optionIndex) => {
                        const correct =
                          Number(item.correctOption) === optionIndex;
                        return (
                          <div
                            className="cw-quiz-option qz-option"
                            data-correct={correct || undefined}
                            key={optionIndex}
                          >
                            <label
                              className="qz-correct"
                              title="Mark as the correct answer"
                            >
                              <input
                                type="radio"
                                name={`questions[${index}][correct]`}
                                {...inputError(`questions[${index}][correct]`)}
                                checked={correct}
                                onChange={() =>
                                  changeQuestion(
                                    index,
                                    "correctOption",
                                    optionIndex,
                                  )
                                }
                                aria-label={`Option ${letter(optionIndex)} is the correct answer for question ${index + 1}`}
                              />
                              <span aria-hidden="true">
                                {correct ? (
                                  <Check size={13} strokeWidth={3} />
                                ) : null}
                              </span>
                            </label>
                            <span className="qz-letter" aria-hidden="true">
                              {letter(optionIndex)}
                            </span>
                            <label className="qz-option-input">
                              <span className="sr-only">
                                Option {optionIndex + 1}
                              </span>
                              <input
                                name={`questions[${index}][options][${optionIndex}]`}
                                dir="auto"
                                {...inputError(
                                  `questions[${index}][options][${optionIndex}]`,
                                )}
                                required
                                maxLength={QUIZ_LIMITS.option}
                                value={option}
                                placeholder={`Option ${letter(optionIndex)}`}
                                onChange={(event) =>
                                  changeQuestion(
                                    index,
                                    "options",
                                    item.options.map((value, i) =>
                                      i === optionIndex
                                        ? event.target.value
                                        : value,
                                    ),
                                  )
                                }
                              />
                            </label>
                            {correct && (
                              <span className="qz-correct-tag">Correct</span>
                            )}
                            {item.options.length > 2 && (
                              <button
                                type="button"
                                className="cw-button cw-icon-button cw-danger qz-remove-option"
                                aria-label={`Remove option ${optionIndex + 1} from question ${index + 1}`}
                                title="Remove option"
                                onClick={() => removeOption(index, optionIndex)}
                              >
                                <Trash2 size={15} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        className="cw-button cw-button-compact qz-add-option"
                        disabled={blocked || item.options.length >= MAX_OPTIONS}
                        onClick={() =>
                          changeQuestion(index, "options", [
                            ...item.options,
                            "",
                          ])
                        }
                      >
                        <Plus size={15} aria-hidden="true" />
                        Add option
                      </button>
                    </div>
                    <label className="qz-explanation">
                      <span className="qz-explanation-head">
                        Explanation
                        <small>
                          Optional. Learners see it with the correct answer.
                        </small>
                      </span>
                      <textarea
                        name={`questions[${index}][explanation]`}
                        dir="auto"
                        rows={1}
                        {...inputError(`questions[${index}][explanation]`)}
                        maxLength={QUIZ_LIMITS.explanation}
                        value={item.explanation}
                        placeholder="Why this answer is correct"
                        onChange={(event) =>
                          changeQuestion(
                            index,
                            "explanation",
                            event.target.value,
                          )
                        }
                      />
                    </label>
                  </fieldset>
                </li>
              ))}
            </ol>

            <div className="qz-add-question">
              <button
                type="button"
                className="cw-button"
                disabled={blocked || draft.questions.length >= MAX_QUESTIONS}
                onClick={() =>
                  change((previous) => ({
                    ...previous,
                    questions: [...previous.questions, question()],
                  }))
                }
              >
                <Plus size={15} aria-hidden="true" />
                Add question
              </button>
              <span className="cw-field-hint">
                {draft.questions.length} of {MAX_QUESTIONS} questions. One
                correct answer per question, 2 to {MAX_OPTIONS} options.
              </span>
            </div>

            {saved && (
              <p className="cw-notice" role="status">
                {draft.published
                  ? "Quiz published. It unlocks after the section’s lessons and does not affect course completion."
                  : "Draft saved. This quiz is not visible to learners."}
              </p>
            )}
            <div className="qz-savebar">
              <p className="qz-save-state" data-dirty={dirty || undefined}>
                {dirty ? "Unsaved changes" : "All changes saved"}
                <small>
                  Changing questions, answers or the pass mark gives learners
                  five fresh attempts. Other changes keep their results.
                </small>
              </p>
              <div className="qz-save-actions">
                <button
                  type="button"
                  className="cw-button"
                  disabled={blocked || !dirty}
                  onClick={cancel}
                >
                  Cancel changes
                </button>
                <AsyncButton
                  type="submit"
                  className="cw-button cw-primary"
                  loading={saving.isLoading}
                  loadingLabel="Saving quiz"
                  disabled={blocked || !dirty}
                >
                  {draft.published ? "Save and publish quiz" : "Save draft"}
                </AsyncButton>
              </div>
            </div>
          </form>
        </section>
      </Tabs.Panel>
      <Tabs.Panel value="preview" className="qz-dialog-body qz-preview-body">
        <QuizPreview
          draft={draft}
          dirty={dirty}
          onBack={() => setTab("edit")}
        />
      </Tabs.Panel>
      <Tabs.Panel value="results" className="course-workspace qz-dialog-body">
        <QuizResults courseId={courseId} sectionId={sectionId} dirty={dirty} />
      </Tabs.Panel>
    </Tabs.Root>
  );
}
