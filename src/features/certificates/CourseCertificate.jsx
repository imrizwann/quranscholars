import { useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Award } from "lucide-react";
import learnerApi from "@/services/api/user/learnerApi.js";
import ConfirmationModal from "@/components/ui/ConfirmationModal.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import { userMessage } from "@/lib/user-messages.js";
import {
  certificateNameError,
  cleanCertificateName,
} from "./certificate-format.js";
import "./certificates.css";

function IssueDialog({ courseId, courseTitle, suggestedName, open, onClose }) {
  const [issue, state] = learnerApi.endpoints.issueCertificate.useMutation();
  const [name, setName] = useState(suggestedName || ""),
    [error, setError] = useState("");
  const id = useId(),
    pending = useRef(false),
    input = useRef(null);
  const navigate = useNavigate();
  async function confirm() {
    if (pending.current) return;
    const problem = certificateNameError(name);
    if (problem) {
      setError(problem);
      input.current?.focus();
      return;
    }
    pending.current = true;
    setError("");
    try {
      const certificate = await issue({
        courseId,
        name: cleanCertificateName(name),
      }).unwrap();
      onClose();
      navigate(
        `/dashboard/certificates/${encodeURIComponent(certificate.code)}`,
      );
    } catch (failure) {
      setError(userMessage(failure));
    } finally {
      pending.current = false;
    }
  }
  return (
    <ConfirmationModal
      open={open}
      title="Check your name"
      description="Your name is printed exactly as you type it. It cannot be changed after the certificate is created."
      confirmLabel="Create certificate"
      busyLabel="Creating certificate"
      busy={state.isLoading}
      onConfirm={confirm}
      onCancel={onClose}
    >
      <form
        className="certificate-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          confirm();
        }}
      >
        <label htmlFor={id}>Name on certificate</label>
        <input
          ref={input}
          id={id}
          name="name"
          dir="auto"
          autoComplete="name"
          maxLength={120}
          value={name}
          disabled={state.isLoading}
          onChange={(event) => {
            setName(event.target.value);
            setError("");
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
        />
        {error ? (
          <p id={`${id}-error`} className="qs-confirm-error" role="alert">
            {error}
          </p>
        ) : (
          <p id={`${id}-hint`}>
            {courseTitle ? `For ${courseTitle}. ` : ""}Anyone with the
            certificate link can see this name.
          </p>
        )}
        <button type="submit" hidden tabIndex={-1}>
          Create certificate
        </button>
      </form>
    </ConfirmationModal>
  );
}

// Offers, or links to, the learner's certificate for one course. Renders nothing while
// there is nothing to offer, unless `explain` asks for a reason.
export default function CourseCertificate({ courseId, explain = false }) {
  const query = learnerApi.endpoints.getCourseCertificate.useQuery(courseId, {
    refetchOnMountOrArgChange: true,
    refetchOnReconnect: true,
  });
  const [open, setOpen] = useState(false);
  const data = query.currentData;
  if (!data) {
    if (!query.error)
      return explain ? (
        <LoadingState variant="inline" label="Checking your certificate" />
      ) : null;
    return explain ? (
      <div className="cw-error" role="alert">
        {userMessage(query.error)}{" "}
        <AsyncButton
          className="cw-button"
          loading={query.isFetching}
          onClick={query.refetch}
        >
          Try again
        </AsyncButton>
      </div>
    ) : null;
  }
  const certificate = data.certificate;
  const valid = certificate?.status === "valid";
  const courseTitle = certificate?.courseTitle || data.courseTitle;
  if (!valid && !data.canIssue) {
    if (!explain) return null;
    return (
      <p className="certificate-note" role="status">
        {certificate
          ? "This certificate was withdrawn. Contact our team if you think this is a mistake."
          : "Finish every lesson in this course to get your certificate."}
      </p>
    );
  }
  return (
    <section className="certificate-offer" aria-label="Course certificate">
      <span className="certificate-offer-icon" aria-hidden="true">
        <Award size={22} />
      </span>
      <div>
        <strong>
          {valid ? "Your certificate is ready" : "You’ve completed this course"}
        </strong>
        <p>
          {courseTitle && <span dir="auto">{courseTitle}. </span>}
          {valid
            ? "View it, download the PDF or share its link."
            : "Create your certificate of completion."}
        </p>
      </div>
      {valid ? (
        <Link
          className="cw-button cw-primary"
          to={`/dashboard/certificates/${encodeURIComponent(certificate.code)}`}
        >
          View certificate
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      ) : (
        <button
          type="button"
          className="cw-button cw-primary"
          onClick={() => setOpen(true)}
        >
          Get your certificate
        </button>
      )}
      {!valid && (
        <IssueDialog
          key={String(open)}
          courseId={courseId}
          courseTitle={courseTitle}
          suggestedName={data.suggestedName}
          open={open}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}
