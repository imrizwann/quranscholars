import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileText,
  Info,
  Loader2,
  Presentation,
  Trash2,
  UploadCloud,
  XCircle,
} from "lucide-react";
import {
  useGetMyInstructorApplicationQuery,
  useSubmitInstructorApplicationMutation,
} from "../../services/api/user/instructorApplicationApi.js";
import {
  LEGAL_DOCUMENTS,
  useGetLegalDocumentQuery,
} from "../../services/api/legal/legalApi.js";
import InstructorAgreementConsent from "../../features/legal/InstructorAgreementConsent.jsx";
import InstructorAgreementBox from "../../features/legal/InstructorAgreementBox.jsx";
import { userMessage } from "../../lib/user-messages.js";

import FileTypeIcon, {
  FileTypeLabel,
} from "@/components/files/FileTypeIcon.jsx";
import { filePresentation } from "@/components/files/file-types.js";
import RichTextField from "@/components/rich-text/RichTextField.jsx";
import CourseDescription from "@/features/recorded-courses/components/CourseDescription.jsx";
import { RICH_TEXT_FORMATS } from "@/lib/rich-text/rich-text.js";
import "../onboarding/onboarding.css";
import "./instructor-application.css";

const applicationReturn = { from: "/instructor/application" };
const allowedTypes = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
];
const fileSize = (bytes) => (bytes / 1024 / 1024).toFixed(1) + " MB";
const { min: BIO_MIN, max: BIO_MAX } = RICH_TEXT_FORMATS.instructorBio;

export default function InstructorApplication() {
  const user = useSelector((state) => state.user.user);
  // Clear local form state if another account signs in on this tab.
  return <ApplicationPage key={user?._id || "guest"} user={user} />;
}

function Hero({ title, text }) {
  return (
    <section className="start-hero" aria-labelledby="application-title">
      <span className="start-hero-pattern" aria-hidden="true" />
      <div className="start-shell">
        <nav className="start-breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span className="start-breadcrumb-item">
            <ChevronRight size={14} aria-hidden="true" />
            <Link to="/get-started/instructor">Teaching</Link>
          </span>
          <span className="start-breadcrumb-item">
            <ChevronRight size={14} aria-hidden="true" />
            <span aria-current="page">Application</span>
          </span>
        </nav>
        <p className="start-eyebrow start-eyebrow--hero">
          Instructor application
        </p>
        <h1 id="application-title">{title}</h1>
        <p className="start-lead">{text}</p>
      </div>
    </section>
  );
}

function ApplicationPage({ user }) {
  const instructor = user?.role === "instructor";
  const eligible = user?.role === "user";
  const query = useGetMyInstructorApplicationQuery(undefined, {
    skip: !eligible,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
  });
  const [submit, submission] = useSubmitInstructorApplicationMutation();
  // Applying means accepting this exact version of the Instructor Agreement.
  const agreement = useGetLegalDocumentQuery(
    LEGAL_DOCUMENTS.instructorAgreement,
    { skip: !eligible },
  );
  const [agreed, setAgreed] = useState(false);
  const application = query.currentData?.application;
  const inProgress = query.currentData?.submissionInProgress;
  const available =
    eligible &&
    query.currentData?.submissionEnabled &&
    !query.isError &&
    !inProgress;
  const [files, setFiles] = useState([]);
  const [editingRevision, setEditingRevision] = useState(null);
  const [retainedDocuments, setRetainedDocuments] = useState([]);
  const revising =
    application?.status === "rejected" &&
    editingRevision === (application.revision || 1);
  const [formError, setFormError] = useState("");
  const [biography, setBiography] = useState("");
  const [dragging, setDragging] = useState(false);
  const errorRef = useRef(null);
  const fileRef = useRef(null);
  const busy = submission.isLoading;
  const documentCount = files.length + retainedDocuments.length;
  const canAddFiles = available && !busy && documentCount < 3;

  function showError(message) {
    setFormError(message);
    requestAnimationFrame(() => errorRef.current?.focus());
  }
  function addFiles(selected) {
    const combined = [...files, ...selected];
    if (
      combined.length + retainedDocuments.length > 3 ||
      combined.some(
        (file) =>
          !allowedTypes.includes(file.type) ||
          !file.size ||
          file.size > 5 * 1024 * 1024,
      )
    ) {
      showError(
        "Choose up to 3 PDF, JPG, PNG or WebP certificates, no larger than 5 MB each.",
      );
      return;
    }
    setFiles(combined);
    setFormError("");
  }
  function selectFiles(event) {
    const selected = [...event.target.files];
    event.target.value = "";
    addFiles(selected);
  }
  function dropFiles(event) {
    event.preventDefault();
    setDragging(false);
    if (canAddFiles) addFiles([...event.dataTransfer.files]);
  }
  async function handleSubmit(event) {
    event.preventDefault();
    if (!available || busy) return;
    const bioLength = biography.trim().length;
    if (bioLength < BIO_MIN || bioLength > BIO_MAX) {
      showError(
        bioLength < BIO_MIN
          ? `Write a teaching biography of at least ${BIO_MIN} characters.`
          : `Keep your teaching biography within ${BIO_MAX.toLocaleString("en")} characters.`,
      );
      return;
    }
    if (!files.length && !retainedDocuments.length) {
      showError("Add at least one certificate to support your application.");
      return;
    }
    if (!agreement.currentData) {
      showError(
        "The Instructor Agreement could not be loaded. Refresh the page and try again.",
      );
      return;
    }
    if (!agreed) {
      showError(
        "Please read and accept the Instructor Agreement and Content Guidelines to apply.",
      );
      return;
    }
    setFormError("");
    const body = new FormData(event.currentTarget);
    body.append("agreementVersion", agreement.currentData.version);
    if (revising) {
      body.append("revision", String(editingRevision));
      body.append("retainedDocuments", JSON.stringify(retainedDocuments));
    }
    files.forEach((file) => body.append("documents", file));
    try {
      await submit(body).unwrap();
      setEditingRevision(null);
      setFiles([]);
      setRetainedDocuments([]);
      setAgreed(false);
    } catch (error) {
      // The agreement changed while this page was open: load the new version and ask again.
      if (error?.data?.code === "INSTRUCTOR_AGREEMENT_CHANGED") {
        setAgreed(false);
        agreement.refetch();
      }
      // The connection dropped during the upload. The page reloads the saved
      // application, so it updates by itself if the upload did go through.
      showError(
        error?.status === "FETCH_ERROR"
          ? "Your upload was interrupted. Check your connection and try again. If your application already went through, this page will update to show it."
          : userMessage(error),
      );
    }
  }

  if (!user)
    return (
      <main className="start-page apply-page">
        <Hero
          title="Start your teaching journey."
          text="Log in or create an account to share your teaching background and submit your qualifications for review."
        />
        <div className="start-shell apply-body">
          <section
            className="public-panel apply-signin"
            aria-labelledby="application-signin"
          >
            <span className="public-icon">
              <Presentation size={22} aria-hidden="true" />
            </span>
            <h2 id="application-signin" className="mt-4">
              One account for learning and teaching
            </h2>
            <p className="mt-3">
              Your application and certificates are saved securely to your
              account. You can continue learning while the team reviews your
              application.
            </p>
            <div className="public-actions">
              <Link
                to="/register"
                state={applicationReturn}
                className="cw-button cw-primary"
              >
                Create an account
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link to="/login" state={applicationReturn} className="cw-button">
                Log in
              </Link>
            </div>
          </section>
        </div>
      </main>
    );

  const heroTitle = instructor
    ? "Your teaching workspace is ready."
    : revising
      ? "Revise your instructor application."
      : application
        ? application.status === "pending"
          ? "Your application is submitted."
          : "Your application has been reviewed."
        : "Share your knowledge. Help others grow.";
  const heroText = instructor
    ? "Open Course Studio to manage your courses and lessons."
    : revising
      ? "Update your teaching details and certificates using the team's feedback, then submit your application for another review."
      : application
        ? application.status === "pending"
          ? "Your teaching background and certificates have been saved for review. You can continue learning with the same account."
          : "See the team's decision and feedback below. Your access to learning remains available."
        : "Tell us about your teaching background, the subjects you teach, and the experience you bring to your learners.";

  return (
    <main className="start-page apply-page">
      <Hero title={heroTitle} text={heroText} />
      <div className="start-shell apply-body">
        {instructor ? (
          <section className="public-panel" aria-label="Instructor access">
            <span className="public-icon">
              <CheckCircle2 size={22} aria-hidden="true" />
            </span>
            <h2 className="mt-4">You already have instructor access</h2>
            <p className="mt-2">
              You do not need to complete another application.
            </p>
            <div className="public-actions">
              <Link to="/instructor/courses" className="cw-button cw-primary">
                Open Course Studio
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link to="/dashboard/learning" className="cw-button">
                My learning
              </Link>
            </div>
          </section>
        ) : user && !eligible ? (
          <section className="public-panel">
            <h2>This application is for learner accounts</h2>
            <p className="mt-2">
              Your current account does not need an instructor application.
            </p>
            <div className="public-actions">
              <Link to="/courses" className="cw-button">
                Explore courses
              </Link>
            </div>
          </section>
        ) : application && !revising ? (
          <>
            <ApplicationSummary
              application={application}
              canRevise={available && !query.isFetching}
              onRevise={() => {
                setFiles([]);
                setFormError("");
                setRetainedDocuments(
                  application.documents.map((_, index) => index),
                );
                setBiography(application.biography || "");
                setEditingRevision(application.revision || 1);
                requestAnimationFrame(() =>
                  document.getElementById("application-name")?.focus(),
                );
              }}
            />
            {application.status === "rejected" &&
              (query.isError ||
                inProgress ||
                !query.currentData?.submissionEnabled) && (
                <section className="application-notice" role="status">
                  <p>
                    {query.isError
                      ? userMessage(query.error)
                      : inProgress
                        ? "A submission is already in progress. Check its status before trying again."
                        : "Applications are temporarily unavailable. Please check back later."}
                  </p>
                  <button
                    type="button"
                    className="cw-button"
                    disabled={query.isFetching}
                    onClick={query.refetch}
                  >
                    Check status
                  </button>
                </section>
              )}
          </>
        ) : (
          <>
            {revising && (
              <section
                className="application-notice apply-feedback"
                aria-label="Previous review feedback"
              >
                <div>
                  <h2>Review feedback</h2>
                  <p className="whitespace-pre-wrap">
                    {application.review?.reason ||
                      "Review your teaching details and certificates before submitting again."}
                  </p>
                </div>
              </section>
            )}
            {query.isLoading ? (
              <p className="mb-6" role="status">
                Checking your application...
              </p>
            ) : query.isError ? (
              <section className="application-notice" role="alert">
                <div>
                  <h2>We could not check your application</h2>
                  <p>{userMessage(query.error)}</p>
                </div>
                <button
                  type="button"
                  className="cw-button"
                  disabled={query.isFetching}
                  onClick={query.refetch}
                >
                  Try again
                </button>
              </section>
            ) : inProgress ? (
              <section className="application-notice" role="status">
                <Clock3 size={20} aria-hidden="true" />
                <div>
                  <h2>Your submission is being resolved</h2>
                  <p>
                    An upload is already in progress or recovering from an
                    interruption. Check its status before submitting again. If
                    an interrupted upload does not clear within an hour, contact
                    the team.
                  </p>
                </div>
                <button
                  type="button"
                  className="cw-button"
                  disabled={query.isFetching}
                  onClick={query.refetch}
                >
                  Check status
                </button>
              </section>
            ) : !available ? (
              <section className="application-notice">
                <Info size={20} aria-hidden="true" />
                <div>
                  <h2>Applications are temporarily unavailable</h2>
                  <p>
                    Secure document uploads are being prepared. Please check
                    back later or contact our team.
                  </p>
                </div>
                <Link to="/contact" className="cw-button">
                  Contact the team
                </Link>
              </section>
            ) : null}
            <div className="application-layout">
              <form
                className="public-panel application-form"
                aria-label="Instructor application"
                aria-busy={busy}
                onSubmit={handleSubmit}
              >
                <fieldset disabled={!available || busy}>
                  <legend className="application-section-title">
                    <span className="apply-step-number" aria-hidden="true">
                      1
                    </span>
                    Your details
                  </legend>
                  <div className="application-fields">
                    <label htmlFor="application-name">
                      Full name
                      <input
                        id="application-name"
                        name="fullName"
                        required
                        minLength={2}
                        maxLength={100}
                        autoComplete="name"
                        defaultValue={
                          revising ? application.fullName : user?.name || ""
                        }
                        placeholder="Your full name"
                      />
                    </label>
                    <label htmlFor="application-email">
                      Account email
                      <input
                        id="application-email"
                        type="email"
                        autoComplete="email"
                        value={user?.email || ""}
                        readOnly
                        placeholder="Your account email"
                      />
                    </label>
                  </div>
                </fieldset>
                <fieldset
                  disabled={!available || busy}
                  aria-describedby="application-public-profile-help"
                >
                  <legend className="application-section-title">
                    <span className="apply-step-number" aria-hidden="true">
                      2
                    </span>
                    Teaching background
                  </legend>
                  <p
                    id="application-public-profile-help"
                    className="apply-note"
                  >
                    After approval, your account name and photo, teaching
                    biography, specialization, languages, and experience appear
                    on your public instructor profile and course pages. Your
                    account email, certificates, and review feedback stay
                    private.
                  </p>
                  <div className="application-fields">
                    <label htmlFor="application-subject">
                      Primary specialization
                      <input
                        id="application-subject"
                        name="specialization"
                        defaultValue={
                          revising ? application.specialization : ""
                        }
                        required
                        minLength={2}
                        maxLength={150}
                        placeholder="For example, Tajweed or Quran reading"
                      />
                    </label>
                    <label htmlFor="application-experience">
                      Years of teaching experience
                      <input
                        id="application-experience"
                        name="experienceYears"
                        defaultValue={
                          revising ? application.experienceYears : ""
                        }
                        type="number"
                        required
                        min="0"
                        max="80"
                        step="1"
                        placeholder="Years of experience"
                      />
                    </label>
                    <label
                      htmlFor="application-languages"
                      className="application-wide"
                    >
                      Teaching languages
                      <input
                        id="application-languages"
                        name="languages"
                        defaultValue={revising ? application.languages : ""}
                        required
                        minLength={2}
                        maxLength={200}
                        placeholder="Languages you can teach in"
                      />
                    </label>
                    <div className="application-wide rte-group">
                      <RichTextField
                        id="application-bio"
                        label="Public teaching biography"
                        name="biography"
                        format="instructorBio"
                        value={biography}
                        onChange={setBiography}
                        required
                        disabled={!available || busy}
                        minHeight="150px"
                        describedBy="biography-help application-public-profile-help"
                        placeholder="Your background, teaching approach, and the learners you support"
                      />
                      <span id="biography-help" className="application-help">
                        Share your teaching background without personal contact
                        details, home addresses, or document numbers. Bold and
                        lists are available.
                      </span>
                    </div>
                  </div>
                </fieldset>
                <fieldset disabled={!available || busy}>
                  <legend className="application-section-title">
                    <span className="apply-step-number" aria-hidden="true">
                      3
                    </span>
                    Qualifications
                  </legend>
                  <p id="application-document-help" className="apply-note">
                    Add 1 to 3 relevant certificates. PDF, JPG, PNG or WebP, up
                    to 5 MB each. Documents are stored privately for application
                    review. Please do not upload identity documents.
                  </p>
                  <input
                    id="application-certificates"
                    ref={fileRef}
                    className="sr-only"
                    tabIndex={-1}
                    aria-label="Choose supporting certificates"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    multiple
                    onChange={selectFiles}
                  />
                  {revising && (
                    <>
                      <p className="application-help">
                        Keep certificates that are still relevant, or remove
                        them and add revised copies. Removed certificates are
                        deleted after your new application is saved.
                      </p>
                      <ul
                        className="application-documents"
                        aria-label="Certificates to keep"
                      >
                        {retainedDocuments.map((index) => {
                          const file = application.documents[index];
                          return (
                            <li
                              key={index}
                              className="qs-file-surface"
                              data-file-kind={filePresentation(file).kind}
                            >
                              <FileTypeIcon
                                name={file.name}
                                contentType={file.contentType || file.type}
                              />
                              <div>
                                <span>{file.name}</span>
                                <small>
                                  <FileTypeLabel
                                    name={file.name}
                                    contentType={file.contentType || file.type}
                                  />{" "}
                                  &middot; {fileSize(file.size)} &middot;
                                  Previously submitted
                                </small>
                              </div>
                              <button
                                type="button"
                                className="cw-button cw-icon-button cw-danger"
                                aria-label={"Remove " + file.name}
                                onClick={() =>
                                  setRetainedDocuments((indices) =>
                                    indices.filter((item) => item !== index),
                                  )
                                }
                              >
                                <Trash2 size={16} aria-hidden="true" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                  <div
                    className="apply-dropzone"
                    data-dragging={dragging || undefined}
                    data-full={documentCount >= 3 || undefined}
                    onDragOver={(event) => {
                      event.preventDefault();
                      if (canAddFiles) setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={dropFiles}
                  >
                    <span className="apply-dropzone-icon">
                      <UploadCloud size={24} aria-hidden="true" />
                    </span>
                    <p className="apply-dropzone-title">
                      {documentCount >= 3
                        ? "You have added the maximum of 3 certificates"
                        : "Drag and drop your certificates here"}
                    </p>
                    <p className="apply-dropzone-text">
                      PDF, JPG, PNG or WebP · up to 5 MB each
                    </p>
                    <div className="apply-dropzone-actions">
                      <button
                        type="button"
                        className="cw-button"
                        disabled={!canAddFiles}
                        aria-describedby="application-document-help"
                        onClick={() => fileRef.current?.click()}
                      >
                        <FileText size={16} aria-hidden="true" />
                        Choose files
                      </button>
                      <span className="application-help">
                        {documentCount} of 3 added
                      </span>
                    </div>
                  </div>
                  {files.length > 0 && (
                    <ul
                      className="application-documents"
                      aria-label="Selected certificates"
                    >
                      {files.map((file, index) => (
                        <li
                          key={index}
                          className="qs-file-surface"
                          data-file-kind={filePresentation(file).kind}
                        >
                          <FileTypeIcon
                            name={file.name}
                            contentType={file.contentType || file.type}
                          />
                          <div>
                            <span>{file.name}</span>
                            <small>
                              <FileTypeLabel
                                name={file.name}
                                contentType={file.contentType || file.type}
                              />{" "}
                              &middot; {fileSize(file.size)}
                            </small>
                          </div>
                          <button
                            type="button"
                            className="cw-button cw-icon-button cw-danger"
                            aria-label={"Remove " + file.name}
                            onClick={() =>
                              setFiles(
                                files.filter(
                                  (_, position) => position !== index,
                                ),
                              )
                            }
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </fieldset>
                <fieldset disabled={!available || busy}>
                  <legend className="application-section-title">
                    <span className="apply-step-number" aria-hidden="true">
                      4
                    </span>
                    Instructor agreement
                  </legend>
                  {agreement.currentData ? (
                    <>
                      <InstructorAgreementBox
                        agreement={agreement.currentData}
                        id="application-agreement-text"
                      />
                      <InstructorAgreementConsent
                        id="application-agreement"
                        statement={
                          agreement.currentData.acceptanceStatement ||
                          "I have read and agree to the Instructor Agreement and Content Guidelines."
                        }
                        checked={agreed}
                        describedBy="application-agreement-text"
                        onChange={setAgreed}
                      />
                    </>
                  ) : (
                    <p className="application-help" role="status">
                      {agreement.isError ? (
                        <>
                          The Instructor Agreement could not be loaded.{" "}
                          <button
                            type="button"
                            className="cw-text-link"
                            onClick={agreement.refetch}
                          >
                            Try again
                          </button>
                        </>
                      ) : (
                        "Loading the Instructor Agreement..."
                      )}
                    </p>
                  )}
                </fieldset>
                {formError && (
                  <p
                    ref={errorRef}
                    tabIndex={-1}
                    className="application-error"
                    role="alert"
                  >
                    {formError}
                  </p>
                )}
                <div className="apply-submit">
                  <div className="public-actions">
                    <button
                      type="submit"
                      className="cw-button cw-primary"
                      disabled={
                        !available || busy || !agreed || !agreement.currentData
                      }
                      aria-describedby={
                        agreed ? undefined : "application-agreement-hint"
                      }
                    >
                      {busy ? (
                        <Loader2
                          size={16}
                          className="animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <ArrowRight size={16} aria-hidden="true" />
                      )}
                      {busy
                        ? "Submitting application..."
                        : revising
                          ? "Resubmit application"
                          : "Submit application"}
                    </button>
                    {revising && (
                      <button
                        type="button"
                        className="cw-button"
                        disabled={busy}
                        onClick={() => {
                          setEditingRevision(null);
                          setRetainedDocuments([]);
                          setFiles([]);
                          setFormError("");
                        }}
                      >
                        Cancel changes
                      </button>
                    )}
                    {!agreed && (
                      <span
                        id="application-agreement-hint"
                        className="agreement-hint"
                      >
                        Tick the agreement in step 4 to submit.
                      </span>
                    )}
                  </div>
                  <p role={busy ? "status" : undefined}>
                    {busy
                      ? "Keep this page open until your application is submitted."
                      : "Submitting an application does not grant instructor access or change your access to learning."}
                  </p>
                </div>
              </form>
              <aside
                className="apply-guide"
                aria-labelledby="application-guide-title"
              >
                <section className="public-panel">
                  <h2 id="application-guide-title">
                    Prepare your introduction
                  </h2>
                  <ul className="apply-tips">
                    <li>
                      <CheckCircle2 size={18} aria-hidden="true" />
                      <div>
                        <h3>Your strengths</h3>
                        <p>
                          Choose the subjects and learner levels you teach
                          confidently.
                        </p>
                      </div>
                    </li>
                    <li>
                      <CheckCircle2 size={18} aria-hidden="true" />
                      <div>
                        <h3>Your experience</h3>
                        <p>
                          Describe how you help learners understand and
                          practise.
                        </p>
                      </div>
                    </li>
                    <li>
                      <CheckCircle2 size={18} aria-hidden="true" />
                      <div>
                        <h3>Your qualifications</h3>
                        <p>
                          Provide readable certificates that support your
                          teaching background.
                        </p>
                      </div>
                    </li>
                  </ul>
                </section>
                <section
                  className="public-panel apply-next"
                  aria-labelledby="application-next-title"
                >
                  <h2 id="application-next-title">What happens next</h2>
                  <ol>
                    <li>
                      <span aria-hidden="true">1</span>
                      <p>Our team reviews your background and certificates.</p>
                    </li>
                    <li>
                      <span aria-hidden="true">2</span>
                      <p>You see the decision and any feedback on this page.</p>
                    </li>
                    <li>
                      <span aria-hidden="true">3</span>
                      <p>
                        Once approved, you open Course Studio and create your
                        first course.
                      </p>
                    </li>
                  </ol>
                  <p className="apply-next-note">
                    You can keep learning while you wait.{" "}
                    <Link to="/dashboard">Back to my dashboard</Link>
                  </p>
                </section>
              </aside>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

// Submitted → Under review → Decision, with the current stage highlighted.
function StatusTracker({ status }) {
  const decision =
    status === "approved"
      ? "Approved"
      : status === "rejected"
        ? "Changes requested"
        : "Decision";
  const stages = [
    { label: "Submitted", state: "done" },
    { label: "Under review", state: status === "pending" ? "current" : "done" },
    {
      label: decision,
      state:
        status === "approved"
          ? "done"
          : status === "rejected"
            ? "attention"
            : "upcoming",
    },
  ];
  return (
    <ol className="apply-tracker" aria-label="Application progress">
      {stages.map(({ label, state }) => (
        <li key={label} data-state={state}>
          <span className="apply-tracker-dot" aria-hidden="true">
            {state === "done" ? (
              <Check size={14} strokeWidth={3} />
            ) : state === "current" ? (
              <Clock3 size={14} />
            ) : null}
          </span>
          <span>{label}</span>
        </li>
      ))}
    </ol>
  );
}

function ApplicationSummary({ application, canRevise, onRevise }) {
  return (
    <section
      className="public-panel application-summary"
      aria-label="Submitted application"
    >
      <div
        className="application-notice apply-status"
        data-status={application.status}
        role="status"
      >
        {application.status === "approved" ? (
          <CheckCircle2 size={20} aria-hidden="true" />
        ) : application.status === "rejected" ? (
          <XCircle size={20} aria-hidden="true" />
        ) : (
          <Clock3 size={20} aria-hidden="true" />
        )}
        <div>
          <h2>
            {
              {
                pending: "Pending review",
                approved: "Application approved",
                rejected: "Changes requested",
              }[application.status]
            }
          </h2>
          <p>
            Submitted on{" "}
            {new Date(application.submittedAt).toLocaleDateString(undefined, {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
            .{" "}
            {application.status === "approved"
              ? "You can now open Course Studio."
              : application.status === "rejected"
                ? "Instructor access has not been granted yet. Use the feedback below to update your application."
                : "Instructor access is granted only after approval."}
          </p>
        </div>
      </div>
      <StatusTracker status={application.status} />
      {application.review?.reason && (
        <div className="application-notice apply-feedback">
          <div>
            <h2>Review feedback</h2>
            <p className="whitespace-pre-wrap">{application.review.reason}</p>
          </div>
        </div>
      )}
      {application.status === "approved" && (
        <div className="public-actions mb-6">
          <Link to="/instructor/courses" className="cw-button cw-primary">
            Open Course Studio
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      )}
      <h2>Your teaching background</h2>
      <dl className="application-summary-grid">
        <div>
          <dt>Full name</dt>
          <dd>{application.fullName}</dd>
        </div>
        <div>
          <dt>Account email</dt>
          <dd>{application.email}</dd>
        </div>
        <div>
          <dt>Specialization</dt>
          <dd>{application.specialization}</dd>
        </div>
        <div>
          <dt>Teaching experience</dt>
          <dd>
            {application.experienceYears}{" "}
            {Number(application.experienceYears) === 1 ? "year" : "years"}
          </dd>
        </div>
        <div>
          <dt>Teaching languages</dt>
          <dd>{application.languages}</dd>
        </div>
        <div className="application-wide">
          <dt>Biography</dt>
          <dd>
            <CourseDescription
              text={application.biography}
              format="instructorBio"
              textClassName="application-biography"
              buttonClassName="cw-button cw-button-compact mt-2"
            />
          </dd>
        </div>
      </dl>
      <h2 className="mt-6">Submitted certificates</h2>
      <ul className="application-documents">
        {application.documents.map((file, index) => (
          <li
            key={index}
            className="qs-file-surface"
            data-file-kind={filePresentation(file).kind}
          >
            <FileTypeIcon
              name={file.name}
              contentType={file.contentType || file.type}
            />
            <div>
              <span>{file.name}</span>
              <small>
                <FileTypeLabel
                  name={file.name}
                  contentType={file.contentType || file.type}
                />{" "}
                &middot; {fileSize(file.size)} &middot; Stored privately
              </small>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-5">
        {application.status === "rejected"
          ? "You can update your details and certificates, then submit your application for a fresh review."
          : "Need to correct something in your submitted application? Contact our team."}
      </p>
      <div className="public-actions">
        {application.status === "rejected" ? (
          <button
            type="button"
            className="cw-button cw-primary"
            disabled={!canRevise}
            onClick={onRevise}
          >
            Revise application
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        ) : application.status === "approved" ? null : (
          <Link to="/courses" className="cw-button cw-primary">
            Explore courses
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
        <Link to="/contact" className="cw-button">
          Contact the team
        </Link>
        <Link to="/dashboard/learning" className="cw-button">
          My learning
        </Link>
      </div>
    </section>
  );
}
