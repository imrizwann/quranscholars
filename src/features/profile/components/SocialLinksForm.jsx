import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ExternalLink, Plus, X } from "lucide-react";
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
 * Only the platforms in use get a row; the rest wait as "add" chips. Each link is
 * checked while typing with the same rules the API applies on save.
 */
export default function SocialLinksForm({ userId }) {
  const query = useGetMySocialLinksQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [save, saving] = useSaveMySocialLinksMutation();
  // Unsaved edits survive a background refetch of the saved links.
  const [edits, setEdits] = useState({});
  // Platforms added from the chips in this session, shown even while empty.
  const [opened, setOpened] = useState([]);
  const [touched, setTouched] = useState({});
  const [focused, setFocused] = useState("");
  const [serverErrors, setServerErrors] = useState({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);
  const messageRef = useRef(null);
  // The element to focus once a row or chip appears or disappears.
  const focusNext = useRef("");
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
  // A saved link keeps its row while cleared, so the pending removal stays visible.
  const shown = SOCIAL_PLATFORMS.filter(
    ({ key }) => opened.includes(key) || saved?.[key] || value(key),
  );
  const available = SOCIAL_PLATFORMS.filter(
    (platform) => !shown.includes(platform),
  );

  useEffect(() => {
    if (!focusNext.current) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = "";
  });

  function change(key, text) {
    setEdits((previous) => ({ ...previous, [key]: text }));
    setServerErrors((previous) => ({ ...previous, [key]: "" }));
    setMessage("");
    setError("");
  }
  function add(key) {
    setOpened((previous) => [...previous, key]);
    setMessage("");
    focusNext.current = `social-${key}`;
  }
  function remove(key) {
    change(key, "");
    setTouched((previous) => ({ ...previous, [key]: false }));
    setOpened((previous) => previous.filter((item) => item !== key));
    // An unsaved row closes and its chip returns; a saved one stays until Save.
    focusNext.current = saved?.[key] ? `social-${key}` : `social-add-${key}`;
  }
  function leave(key) {
    setFocused("");
    setTouched((previous) => ({ ...previous, [key]: true }));
    // A handle or a tracking link is shown as the link that will be saved.
    const { url } = results[key];
    if (url && url !== value(key)) change(key, url);
  }
  function cancel() {
    setEdits({});
    setOpened([]);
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
      <h2 id="social-form-title">Social profiles</h2>
      <p className="profile-section-description">
        Help learners follow your teaching. These links appear on your public
        profile and course pages. Paste a link, or type a username.
      </p>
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
            {shown.map(({ key, label, example }) => {
              const text = value(key),
                result = results[key];
              const problem =
                serverErrors[key] || (touched[key] && result.error) || "";
              const rewritten = result.url && result.url !== text.trim();
              const removing = !text && Boolean(saved[key]);
              const note =
                problem ||
                (removing && "Removed when you save.") ||
                (rewritten && focused === key && (
                  <>
                    Saves as <span dir="ltr">{result.url}</span>
                  </>
                )) ||
                hints[key];
              // The hint is read by screen readers; it shows on screen only while typing.
              const visible =
                Boolean(problem) ||
                removing ||
                focused === key ||
                (Boolean(result.error) && Boolean(text));
              return (
                <div
                  key={key}
                  className="social-field"
                  data-state={problem ? "error" : result.url ? "set" : "empty"}
                >
                  <div className="social-field-control" data-platform={key}>
                    <label
                      htmlFor={`social-${key}`}
                      className="social-field-label"
                    >
                      <SocialIcon platform={key} size={16} />
                      <span className="social-field-name">{label}</span>
                    </label>
                    <input
                      id={`social-${key}`}
                      name={key}
                      type="text"
                      inputMode="url"
                      dir="ltr"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      maxLength={SOCIAL_LINK_INPUT_MAX}
                      placeholder={example.replace(/^https:\/\/(www\.)?/, "")}
                      value={text}
                      onChange={(event) => change(key, event.target.value)}
                      onFocus={() => setFocused(key)}
                      onBlur={() => leave(key)}
                      aria-invalid={Boolean(problem) || undefined}
                      aria-describedby={`social-${key}-note`}
                    />
                    {result.url && !problem && (
                      <a
                        className="social-field-action"
                        href={result.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        referrerPolicy="no-referrer"
                        aria-label={`Open your ${label} link in a new tab`}
                        title="Check this link"
                      >
                        <ExternalLink size={15} aria-hidden="true" />
                      </a>
                    )}
                    <button
                      type="button"
                      className="social-field-action"
                      aria-label={`Remove ${label} link`}
                      title="Remove"
                      disabled={removing}
                      onClick={() => remove(key)}
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  </div>
                  <p
                    id={`social-${key}-note`}
                    className={`social-field-note${visible ? "" : " sr-only"}`}
                    data-tone={problem ? "error" : undefined}
                  >
                    {note}
                  </p>
                </div>
              );
            })}
          </fieldset>
          {available.length > 0 && (
            <div
              className="social-add"
              role="group"
              aria-labelledby="social-add-title"
            >
              <p id="social-add-title" className="social-add-title">
                {shown.length ? "Add another profile" : "Add a profile"}
              </p>
              <ul>
                {available.map(({ key, label }) => (
                  <li key={key}>
                    <button
                      id={`social-add-${key}`}
                      type="button"
                      className="social-chip"
                      data-platform={key}
                      disabled={saving.isLoading}
                      onClick={() => add(key)}
                    >
                      <Plus
                        className="social-chip-plus"
                        size={14}
                        aria-hidden="true"
                      />
                      <SocialIcon platform={key} size={15} />
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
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
              {(dirty || opened.length > 0) && (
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
