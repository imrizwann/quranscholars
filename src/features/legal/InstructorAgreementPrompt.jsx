import { useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import { userMessage } from "@/lib/user-messages.js";
import {
  LEGAL_DOCUMENTS,
  useAcceptInstructorAgreementMutation,
  useGetInstructorAgreementStatusQuery,
  useGetLegalDocumentQuery,
} from "@/services/api/legal/legalApi.js";
import InstructorAgreementConsent from "./InstructorAgreementConsent.jsx";
import InstructorAgreementBox from "./InstructorAgreementBox.jsx";
import "./agreement.css";

/**
 * Shown at the top of every instructor page until the current Instructor Agreement is
 * accepted. Reading stays possible without it; the API refuses to create or change course
 * content until it is accepted, so this prompt explains why and lets the instructor accept.
 */
export default function InstructorAgreementPrompt() {
  const status = useGetInstructorAgreementStatusQuery(undefined, {
    refetchOnMountOrArgChange: 60,
    refetchOnFocus: true,
  });
  const needed = status.currentData?.accepted === false;
  const agreement = useGetLegalDocumentQuery(
    LEGAL_DOCUMENTS.instructorAgreement,
    { skip: !needed },
  );
  const [accept, accepting] = useAcceptInstructorAgreementMutation();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const doneRef = useRef(null);
  const agreementText = agreement.currentData;

  if (done)
    return (
      <p ref={doneRef} tabIndex={-1} className="agreement-done" role="status">
        <ShieldCheck size={17} aria-hidden="true" />
        Thank you. You can now create and change your course content.
      </p>
    );
  // The API enforces the agreement either way, so a failed status check never blocks reading.
  if (!needed) return null;

  async function submit(event) {
    event.preventDefault();
    if (!checked || !agreementText || accepting.isLoading) {
      if (!checked) setError("Tick the box to confirm you agree.");
      return;
    }
    setError("");
    try {
      await accept({ version: agreementText.version }).unwrap();
      setDone(true);
      requestAnimationFrame(() => doneRef.current?.focus());
    } catch (failure) {
      // A newer version was published while this page was open: show it before asking again.
      if (failure?.data?.code === "INSTRUCTOR_AGREEMENT_CHANGED") {
        setChecked(false);
        agreement.refetch();
        status.refetch();
      }
      setError(
        userMessage(
          failure,
          "We could not record your agreement. Please try again.",
        ),
      );
    }
  }

  const statusVersion = status.currentData.version;
  return (
    <section
      className="agreement-prompt"
      aria-labelledby="agreement-prompt-title"
    >
      <span className="agreement-prompt-icon" aria-hidden="true">
        <ShieldCheck size={22} />
      </span>
      <div className="agreement-prompt-body">
        <h2 id="agreement-prompt-title">
          Accept the Instructor Agreement to keep teaching
        </h2>
        <p>
          You can still view your courses, learners and earnings. To create or
          change course content, please accept the current Instructor Agreement
          and Content Guidelines
          {statusVersion ? ` (version ${statusVersion})` : ""}. It keeps
          DarsLearn educational and safe for every learner: no violent, sexual,
          hateful, harmful or unrelated content, and only material you have the
          right to share.
        </p>
        {agreement.isError && !agreementText && (
          <p className="agreement-error" role="alert">
            The agreement could not be loaded.{" "}
            <button
              type="button"
              className="cw-text-link"
              onClick={agreement.refetch}
            >
              Try again
            </button>
          </p>
        )}
        {agreementText && (
          <form onSubmit={submit} noValidate>
            <InstructorAgreementBox
              agreement={agreementText}
              id="workspace-agreement-text"
            />
            <InstructorAgreementConsent
              id="workspace-agreement"
              statement={
                agreementText.acceptanceStatement ||
                "I have read and agree to the Instructor Agreement and Content Guidelines."
              }
              checked={checked}
              disabled={accepting.isLoading}
              describedBy="workspace-agreement-text"
              onChange={(value) => {
                setChecked(value);
                setError("");
              }}
            />
            <div className="agreement-prompt-actions">
              <AsyncButton
                type="submit"
                className="cw-button cw-primary"
                loading={accepting.isLoading}
                loadingLabel="Recording your agreement"
                disabled={!checked}
              >
                Accept and continue
              </AsyncButton>
            </div>
          </form>
        )}
        {error && (
          <p className="agreement-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
