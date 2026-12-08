import { courseMetadataLists } from "./course-metadata-lists.js";
import { outcomeLeadIns } from "@/features/recorded-courses/model/courseText.js";

export default function CourseMetadataLists({
  values,
  onChange,
  disabled,
  errors = {},
  fields = courseMetadataLists,
  idPrefix = "metadata",
  wideFields = [],
}) {
  return (
    <div className="cw-form-grid">
      {fields.map(
        ({ key, label, limit, placeholder, requiredForPublish = false }) => {
          const id = `${idPrefix}-${key}`;
          return (
            <label
              key={key}
              htmlFor={id}
              className={wideFields.includes(key) ? "cw-field-wide" : undefined}
            >
              {label}
              <textarea
                id={id}
                name={key}
                value={values[key] || ""}
                onChange={(event) => onChange(key, event.target.value)}
                disabled={disabled}
                rows={3}
                maxLength={20 * (limit + 2)}
                placeholder={placeholder}
                aria-invalid={Boolean(errors[key])}
                aria-describedby={`${id}-help${errors[key] ? ` ${id}-error` : ""}`}
              />
              <span id={`${id}-help`} className="cw-field-hint">
                {requiredForPublish
                  ? "Required before publishing; you can leave this blank in a draft."
                  : "Optional."}{" "}
                One item per line. Up to 20 items, {limit} characters each.
                {key === "outcomes" &&
                  " Write each line as a skill learners gain, without an introduction line."}
              </span>
              {key === "outcomes" && outcomeLeadIns(values[key]).length > 0 && (
                <span className="cw-field-warning" role="status">
                  Lines ending with a colon, such as{" "}
                  {`“${outcomeLeadIns(values[key])[0].slice(0, 60)}”`}, are
                  shown as an introduction rather than a learning outcome.
                </span>
              )}
              {errors[key] && (
                <span
                  id={`${id}-error`}
                  className="cw-field-error"
                  role="alert"
                >
                  {errors[key]}
                </span>
              )}
            </label>
          );
        },
      )}
    </div>
  );
}
