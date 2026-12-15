import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Globe2, History, RotateCcw } from "lucide-react";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import ConfirmationModal from "@/components/ui/ConfirmationModal.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import RichText from "@/components/rich-text/RichText.jsx";
import { parseRichText } from "@/lib/rich-text/rich-text.js";
import {
  useGetAdminTeachingProfileQuery,
  useRestoreTeachingProfileMutation,
} from "@/services/api/admin/instructorApplicationsApi.js";
import { userMessage } from "@/lib/user-messages.js";
import { reviewDate, yearsLabel } from "./review-format.js";

function Details({ profile }) {
  return (
    <dl className="application-summary-grid">
      <div>
        <dt>Specialization</dt>
        <dd>{profile.specialization}</dd>
      </div>
      <div>
        <dt>Teaching experience</dt>
        <dd>{yearsLabel(profile.experienceYears)}</dd>
      </div>
      <div className="application-wide">
        <dt>Teaching languages</dt>
        <dd>{profile.languages}</dd>
      </div>
      <div className="application-wide">
        <dt>Biography</dt>
        <dd>
          <RichText
            className="review-biography"
            blocks={parseRichText(profile.biography, "instructorBio")}
          />
        </dd>
      </div>
    </dl>
  );
}

const who = (item) =>
  item.source === "application"
    ? "Approved at review"
    : item.source === "restore"
      ? `Restored by ${item.editedBy?.name || "an admin"}${item.restoredFrom ? ` from version ${item.restoredFrom}` : ""}`
      : `Saved by ${item.editedBy?.name || "the instructor"}`;

/**
 * The instructor's live public teaching profile, every kept version, and restore.
 * Instructors publish edits at once; this is how admins review and undo them.
 */
export default function AdminTeachingProfile({ id }) {
  const query = useGetAdminTeachingProfileQuery(id, {
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
  });
  const [restore, restoring] = useRestoreTeachingProfileMutation();
  const [target, setTarget] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const data = query.currentData;
  const loaded = Boolean(data);
  // A notification links here with #public-profile; the panel loads after the page.
  useEffect(() => {
    if (loaded && window.location.hash === "#public-profile")
      document.getElementById("public-profile")?.scrollIntoView?.();
  }, [loaded]);

  async function confirm() {
    if (!target || restoring.isLoading) return;
    setError("");
    setMessage("");
    try {
      const result = await restore({
        id,
        target: target.target,
        expectedVersion: data.version,
      }).unwrap();
      setMessage(
        result.restored
          ? `${target.label} is now the public profile. The instructor has been told.`
          : "The public profile already shows these details.",
      );
    } catch (failure) {
      setError(userMessage(failure));
      if (failure?.data?.code === "PROFILE_CHANGED") query.refetch();
    } finally {
      setTarget(null);
    }
  }

  return (
    <section
      id="public-profile"
      className="studio-panel teaching-admin"
      aria-labelledby="public-profile-title"
    >
      <div className="studio-section-title">
        <Globe2 size={20} />
        <h2 id="public-profile-title">Public profile</h2>
      </div>
      {query.isLoading && (
        <LoadingState variant="inline" label="Loading the public profile" />
      )}
      {query.error && !data && (
        <div className="review-error-text" role="alert">
          <p>{userMessage(query.error)}</p>
          <AsyncButton
            className="cw-button mt-2"
            loading={query.isFetching}
            loadingLabel="Loading profile"
            onClick={query.refetch}
          >
            Try again
          </AsyncButton>
        </div>
      )}
      {data && (
        <>
          <p className="review-public-note">
            {data.edited
              ? `The instructor has edited their profile since approval. Version ${data.version}, saved ${reviewDate(data.updatedAt)}.`
              : "The instructor has not edited their profile since approval, so it shows the approved details above."}
          </p>
          {!data.instructorActive && (
            <p className="review-public-note">
              This account is not an instructor now, so the profile is not
              public.
            </p>
          )}
          {data.edited && <Details profile={data.profile} />}
          {data.instructorActive && (
            <Link className="teaching-admin-link" to={`/instructors/${id}`}>
              View the public profile
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          )}
          {error && (
            <p className="review-error-text" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="review-public-note" role="status">
              {message}
            </p>
          )}
          {data.edited && (
            <details className="teaching-admin-history">
              <summary>
                <History size={16} aria-hidden="true" />
                Earlier versions ({data.history.length - 1})
              </summary>
              <p className="review-public-note">
                The most recent versions are kept. Restoring publishes that
                version again as a new version and tells the instructor.
              </p>
              {data.applicationAvailable && (
                <AsyncButton
                  className="cw-button"
                  onClick={() =>
                    setTarget({
                      target: "application",
                      label: "The approved application",
                    })
                  }
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Restore the approved application
                </AsyncButton>
              )}
              <ol className="teaching-admin-versions">
                {data.history
                  .filter((item) => !item.current)
                  .map((item) => (
                    <li key={item.version}>
                      <details>
                        <summary>
                          <strong>Version {item.version}</strong>
                          <span>
                            {who(item)} · {reviewDate(item.editedAt)}
                          </span>
                        </summary>
                        <Details profile={item} />
                        <AsyncButton
                          className="cw-button mt-2"
                          onClick={() =>
                            setTarget({
                              target: item.version,
                              label: `Version ${item.version}`,
                            })
                          }
                        >
                          <RotateCcw size={15} aria-hidden="true" />
                          Restore version {item.version}
                        </AsyncButton>
                      </details>
                    </li>
                  ))}
              </ol>
            </details>
          )}
        </>
      )}
      <ConfirmationModal
        open={Boolean(target)}
        title={`Restore ${target?.label.toLowerCase() || "this version"}?`}
        description="It replaces the instructor's current public profile straight away. The current version stays in the history, and the instructor is told."
        confirmLabel="Restore"
        busy={restoring.isLoading}
        busyLabel="Restoring"
        onConfirm={confirm}
        onCancel={() => setTarget(null)}
      />
    </section>
  );
}
