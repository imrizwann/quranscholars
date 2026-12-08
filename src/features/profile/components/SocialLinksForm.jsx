import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ExternalLink, X } from "lucide-react";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import {
  useGetMySocialLinksQuery,
  useSaveMySocialLinksMutation,
} from "@/services/api/courses/instructorsApi.js";
import { userMessage } from "@/lib/user-messages.js";
import {
  SOCIAL_LINK_INPUT_MAX,
  SOCIAL_PLATFORMS,
  normalizeSocialLink,
} from "../social-links.js";
import SocialIcon from "./SocialIcon.jsx";
import "../social-links.css";

const hints = {
  website: "Your own website or blog.",
  youtube: "Your channel link, or your @handle.",
  instagram: "Your profile link, or your @username.",
  facebook: "Your page or profile link, or its username.",
  linkedin: "Your profile or company page link, or your profile name.",
  x: "Your profile link, or your @username.",
  tiktok: "Your profile link, or your @username.",
  telegram: "A public channel or profile link, or its @username.",
  whatsapp: "A WhatsApp channel link. Personal numbers are not shown.",
  github: "Your profile link, or your username.",
};

/**
 * The instructor's social profiles, shown on their public profile and course pages.
 * Each link is checked while typing with the same rules the API applies on save.
 */
export default function SocialLinksForm({ userId }) {
  const query = useGetMySocialLinksQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [save, saving] = useSaveMySocialLinksMutation();
  // Unsaved edits survive a background refetch of the saved links.
  const [edits, setEdits] = useState({});
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);
  const messageRef = useRef(null);
  const saved = query.currentData;
  const value = (key) => edits[key] ?? saved?.[key] ?? "";
  const results = Object.fromEntries(
    SOCIAL_PLATFORMS.map(({ key }) => [
      key,
      normalizeSocialLink(key, value(key)),
    ]),
  );
  const dirty =
    Boolean(saved) &&
    Object.entries(edits).some(
      ([key, text]) => (results[key].url ?? text.trim()) !== (saved[key] ?? ""),
    );
  const added = SOCIAL_PLATFORMS.filter(({ key }) => results[key].url).length;

  function change(key, text) {
    setEdits((previous) => ({ ...previous, [key]: text }));
    setServerErrors((previous) => ({ ...previous, [key]: "" }));
    setMessage("");
    setError("");
  }
  function cancel() {
    setEdits({});
    setTouched({});
    setServerErrors({});
    setMessage("");
    setError("");
  }
  async function submit(event) {
    event.preventDefault();
    if (lock.current || !dirty || saving.isLoading) return;
    const invalid = SOCIAL_PLATFORMS.filter(({ key }) => results[key].error);
    if (invalid.length) {
      setTouched(Object.fromEntries(invalid.map(({ key }) => [key, true])));
      setError(
        invalid.length === 1
          ? `Check the ${invalid[0].label} link.`
          : "Check the highlighted links.",
      );
      document.getElementById(`social-${invalid[0].key}`)?.focus();
      return;
    }
    lock.current = true;
    setError("");
    setMessage("");
    try {
      await save({
        userId,
        links: Object.fromEntries(
          SOCIAL_PLATFORMS.map(({ key }) => [key, results[key].url]),
        ),
      }).unwrap();
      cancel();
      setMessage(
        "Your social profiles are saved. Learners can now find them on your public profile and course pages.",
      );
      // The Save button is disabled now, so keyboard focus moves to the confirmation.
      requestAnimationFrame(() => messageRef.current?.focus());
    } catch (failure) {
      // The API names each refused link as links.<platform>.
      const fields =
        failure?.data?.code === "VALIDATION_ERROR" &&
        Array.isArray(failure.data.errors)
          ? failure.data.errors
          : [];
      const mapped = Object.fromEntries(
        fields
          .filter(
            (item) =>
              typeof item?.field === "string" &&
              item.field.startsWith("links.") &&
              typeof item.message === "string",
          )
          .map((item) => {
            const key = item.field.slice(6);
            const label = SOCIAL_PLATFORMS.find(
              (platform) => platform.key === key,
            )?.label;
            return [
              key,
              label && item.message.startsWith(`${label}: `)
                ? item.message.slice(label.length + 2)
                : item.message,
            ];
          }),
      );
      setServerErrors(mapped);
      setError(
        Object.keys(mapped).length
          ? "Check the highlighted links."
          : userMessage(
              failure,
              "We could not save your social profiles. Please try again.",
            ),
      );
    } finally {
      lock.current = false;
    }
  }

  return (
    <section
      className="public-panel social-form"
      aria-labelledby="social-form-title"
      aria-busy={saving.isLoading || undefined}
    >
      <div className="social-form-head">
        <div>
          <h2 id="social-form-title">Social profiles</h2>
          <p className="profile-section-description">
            Help learners follow your teaching. These links appear on your
            public instructor profile and on your course pages. Paste a link, or
            type a username where shown.
          </p>
        </div>
        {saved && (
          <span className="social-count" aria-live="polite">
            {added} of {SOCIAL_PLATFORMS.length} added
          </span>
        )}
      </div>
      {query.isLoading && (
        <LoadingState variant="inline" label="Loading your social profiles" />
      )}
      {query.error && !saved && (
        <div className="profile-feedback profile-feedback-error" role="alert">
          <p>{userMessage(query.error)}</p>
          <AsyncButton
            className="cw-button"
            loading={query.isFetching}
            loadingLabel="Loading links"
            onClick={query.refetch}
          >
            Try again
          </AsyncButton>
        </div>
      )}
      {saved && (
        <form onSubmit={submit} noValidate>
          <fieldset className="social-fields" disabled={saving.isLoading}>
            <legend className="sr-only">Social profile links</legend>
            {SOCIAL_PLATFORMS.map((platform) => {
              const { key, label, example } = platform;
              const text = value(key),
                result = results[key];
              const problem =
                serverErrors[key] || (touched[key] && result.error) || "";
              const rewritten = result.url && result.url !== text.trim();
              return (
                <div
                  key={key}
                  className="social-field"
                  data-state={problem ? "error" : result.url ? "set" : "empty"}
                >
                  <label
                    htmlFor={`social-${key}`}
                    className="social-field-label"
                  >
                    <span className="social-field-icon" data-platform={key}>
                      <SocialIcon platform={key} size={16} />
                    </span>
                    {label}
                  </label>
                  <div className="social-field-control">
                    <input
                      id={`social-${key}`}
                      name={key}
                      type="text"
                      inputMode="url"
                      dir="ltr"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      className="profile-input"
                      maxLength={SOCIAL_LINK_INPUT_MAX}
                      placeholder={example}
                      value={text}
                      onChange={(event) => change(key, event.target.value)}
                      onBlur={() =>
                        setTouched((previous) => ({ ...previous, [key]: true }))
                      }
                      aria-invalid={Boolean(problem) || undefined}
                      aria-describedby={`social-${key}-note`}
                    />
                    {text && (
                      <button
                        type="button"
                        className="social-field-clear"
                        aria-label={`Remove ${label} link`}
                        title="Remove"
                        onClick={() => change(key, "")}
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <p
                    id={`social-${key}-note`}
                    className="social-field-note"
                    data-tone={problem ? "error" : undefined}
                  >
                    {problem ||
                      (rewritten ? (
                        <>
                          Saves as <span dir="ltr">{result.url}</span>
                        </>
                      ) : result.url ? (
                        <a
                          href={result.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          referrerPolicy="no-referrer"
                        >
                          Check this link
                          <ExternalLink size={13} aria-hidden="true" />
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      ) : (
                        hints[key]
                      ))}
                  </p>
                </div>
              );
            })}
          </fieldset>
          <div className="social-form-actions">
            <div className="profile-actions">
              <AsyncButton
                type="submit"
                className="cw-button cw-primary"
                loading={saving.isLoading}
                loadingLabel="Saving social profiles"
                disabled={!dirty}
              >
                Save social profiles
              </AsyncButton>
              {dirty && (
                <button
                  type="button"
                  className="cw-button"
                  disabled={saving.isLoading}
                  onClick={cancel}
                >
                  Cancel
                </button>
              )}
            </div>
            {userId && (
              <Link
                className="social-form-preview"
                to={`/instructors/${userId}`}
              >
                View your public profile
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            )}
          </div>
        </form>
      )}
      {error && (
        <p className="profile-feedback profile-feedback-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p
          ref={messageRef}
          tabIndex={-1}
          className="profile-feedback"
          role="status"
        >
          {message}
        </p>
      )}
    </section>
  );
}
