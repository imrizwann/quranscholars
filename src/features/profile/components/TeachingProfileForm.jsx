import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Info } from "lucide-react";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import RichTextField from "@/components/rich-text/RichTextField.jsx";
import {
  useGetMyTeachingProfileQuery,
  useSaveMyTeachingProfileMutation,
} from "@/services/api/courses/instructorsApi.js";
import { userMessage } from "@/lib/user-messages.js";
import { RICH_TEXT_FORMATS } from "@/lib/rich-text/rich-text.js";
import "../teaching-profile.css";

const BIO = RICH_TEXT_FORMATS.instructorBio;
const FIELDS = ["specialization", "experienceYears", "languages", "biography"];

// The same limits the API applies, checked before sending.
function check(values) {
  const errors = {};
  const specialization = values.specialization.trim();
  if (specialization.length < 2 || specialization.length > 150)
    errors.specialization = "Enter your specialization in 2 to 150 characters.";
  const years = Number(values.experienceYears);
  if (
    String(values.experienceYears).trim() === "" ||
    !Number.isInteger(years) ||
    years < 0 ||
    years > 80
  )
    errors.experienceYears = "Enter whole years from 0 to 80.";
  const languages = values.languages.trim();
  if (languages.length < 2 || languages.length > 200)
    errors.languages = "Enter your teaching languages in 2 to 200 characters.";
  const bio = values.biography.trim().length;
  if (bio < BIO.min || bio > BIO.max)
    errors.biography = `Write a biography of ${BIO.min} to ${BIO.max.toLocaleString("en")} characters.`;
  return errors;
}

/**
 * The instructor's public teaching details: specialization, experience, languages and
 * bio. Saved changes are public at once; admins are told and can restore an earlier
 * version.
 */
export default function TeachingProfileForm({ userId }) {
  const query = useGetMyTeachingProfileQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [save, saving] = useSaveMyTeachingProfileMutation();
  // Unsaved edits survive a background refetch of the saved profile.
  const [edits, setEdits] = useState({});
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const lock = useRef(false);
  const messageRef = useRef(null);
  const saved = query.currentData;
  const loaded = Boolean(saved);
  // A notification links here with #teaching-profile; the form loads after the page.
  useEffect(() => {
    if (loaded && window.location.hash === "#teaching-profile")
      document.getElementById("teaching-profile")?.scrollIntoView?.();
  }, [loaded]);
  const values = { ...saved?.profile, ...edits };
  const dirty =
    Boolean(saved) &&
    FIELDS.some(
      (key) =>
        key in edits && String(edits[key]) !== String(saved.profile[key]),
    );

  function change(key, value) {
    setEdits((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: "" }));
    setMessage("");
    setError("");
  }
  function reset() {
    setEdits({});
    setErrors({});
    setError("");
    setStale(false);
  }
  async function loadLatest() {
    reset();
    setMessage("");
    await query.refetch();
  }
  async function submit(event) {
    event.preventDefault();
    if (lock.current || !dirty || saving.isLoading) return;
    const found = check(values);
    setErrors(found);
    const first = FIELDS.find((key) => found[key]);
    if (first) {
      setError("Check the highlighted details.");
      document.getElementById(`teaching-${first}`)?.focus();
      return;
    }
    lock.current = true;
    setError("");
    setMessage("");
    try {
      const result = await save({
        userId,
        specialization: values.specialization.trim(),
        experienceYears: Number(values.experienceYears),
        languages: values.languages.trim(),
        biography: values.biography.trim(),
        version: saved.version,
      }).unwrap();
      reset();
      setMessage(
        result.saved
          ? "Your teaching profile is saved and now shows on your public profile."
          : "No changes to save. Your public profile already shows these details.",
      );
      requestAnimationFrame(() => messageRef.current?.focus());
    } catch (failure) {
      if (failure?.data?.code === "PROFILE_CHANGED") {
        setStale(true);
        setError(userMessage(failure));
        return;
      }
      const fields =
        failure?.data?.code === "VALIDATION_ERROR" &&
        Array.isArray(failure.data.errors)
          ? failure.data.errors.filter(
              (item) =>
                FIELDS.includes(item?.field) &&
                typeof item.message === "string",
            )
          : [];
      setErrors(
        Object.fromEntries(fields.map((item) => [item.field, item.message])),
      );
      setError(
        fields.length
          ? "Check the highlighted details."
          : userMessage(
              failure,
              "We could not save your teaching profile. Please try again.",
            ),
      );
      if (fields[0])
        document.getElementById(`teaching-${fields[0].field}`)?.focus();
    } finally {
      lock.current = false;
    }
  }

  const input = (key, extra = {}) => ({
    id: `teaching-${key}`,
    name: key,
    className: "profile-input",
    value: values[key] ?? "",
    onChange: (event) => change(key, event.target.value),
    "aria-invalid": Boolean(errors[key]) || undefined,
    "aria-describedby": [
      `teaching-${key}-hint`,
      errors[key] && `teaching-${key}-error`,
    ]
      .filter(Boolean)
      .join(" "),
    ...extra,
  });
  const problem = (key) =>
    errors[key] ? (
      <span id={`teaching-${key}-error`} className="teaching-error">
        {errors[key]}
      </span>
    ) : null;

  return (
    <section
      id="teaching-profile"
      className="public-panel teaching-form"
      aria-labelledby="teaching-form-title"
      aria-busy={saving.isLoading || undefined}
    >
      <h2 id="teaching-form-title">Teaching profile</h2>
      <p className="profile-section-description">
        What learners see about your teaching on your public profile and course
        pages.
      </p>
      <p className="teaching-note">
        <Info size={15} aria-hidden="true" />
        <span>
          Changes show at once. Keep contact details out: learners reach you
          through DarsLearn, and your social profiles have their own section.
          Our team is told about changes and may restore an earlier version.
        </span>
      </p>
      {query.isLoading && (
        <LoadingState variant="inline" label="Loading your teaching profile" />
      )}
      {query.error && !saved && (
        <div className="profile-feedback profile-feedback-error" role="alert">
          <p>{userMessage(query.error)}</p>
          <AsyncButton
            className="cw-button"
            loading={query.isFetching}
            loadingLabel="Loading profile"
            onClick={query.refetch}
          >
            Try again
          </AsyncButton>
        </div>
      )}
      {saved && (
        <form onSubmit={submit} noValidate>
          <fieldset
            className="profile-preferences teaching-fields"
            disabled={saving.isLoading}
          >
            <legend className="sr-only">Public teaching details</legend>
            <label className="profile-field" htmlFor="teaching-specialization">
              Specialization
              <input
                {...input("specialization", {
                  maxLength: 150,
                  autoComplete: "off",
                  placeholder: "e.g. Tajweed and Quran recitation",
                })}
              />
              <span id="teaching-specialization-hint" className="teaching-hint">
                Shown under your name.
              </span>
              {problem("specialization")}
            </label>
            <label className="profile-field" htmlFor="teaching-experienceYears">
              Teaching experience (years)
              <input
                {...input("experienceYears", {
                  type: "number",
                  inputMode: "numeric",
                  min: 0,
                  max: 80,
                  step: 1,
                })}
              />
              <span
                id="teaching-experienceYears-hint"
                className="teaching-hint"
              >
                Whole years, from 0 to 80.
              </span>
              {problem("experienceYears")}
            </label>
            <label
              className="profile-field teaching-wide"
              htmlFor="teaching-languages"
            >
              Teaching languages
              <input
                {...input("languages", {
                  maxLength: 200,
                  autoComplete: "off",
                  placeholder: "e.g. English, Urdu, Arabic",
                })}
              />
              <span id="teaching-languages-hint" className="teaching-hint">
                Separate languages with commas.
              </span>
              {problem("languages")}
            </label>
            <div className="teaching-wide rte-group">
              <RichTextField
                id="teaching-biography"
                label="Biography"
                format="instructorBio"
                value={values.biography ?? ""}
                onChange={(next) => change("biography", next)}
                disabled={saving.isLoading}
                required
                invalid={Boolean(errors.biography)}
                minHeight="170px"
                describedBy={[
                  "teaching-biography-hint",
                  errors.biography && "teaching-biography-error",
                ]
                  .filter(Boolean)
                  .join(" ")}
                placeholder="Your background, how you teach, and the learners you support"
              />
              <span id="teaching-biography-hint" className="teaching-hint">
                Bold and lists help learners scan it.
              </span>
              {problem("biography")}
            </div>
          </fieldset>
          <div className="social-form-actions">
            <div className="profile-actions">
              <AsyncButton
                type="submit"
                className="cw-button cw-primary"
                loading={saving.isLoading}
                loadingLabel="Saving teaching profile"
                disabled={!dirty || stale}
              >
                Save teaching profile
              </AsyncButton>
              {dirty && (
                <button
                  type="button"
                  className="cw-button"
                  disabled={saving.isLoading}
                  onClick={reset}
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
        <div className="profile-feedback profile-feedback-error" role="alert">
          <p>{error}</p>
          {stale && (
            <AsyncButton
              className="cw-button mt-2"
              loading={query.isFetching}
              loadingLabel="Loading the latest version"
              onClick={loadLatest}
            >
              Load the latest version
            </AsyncButton>
          )}
        </div>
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
