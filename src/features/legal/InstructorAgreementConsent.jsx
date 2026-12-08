import "./agreement.css";

/**
 * The checkbox an instructor ticks to accept the Instructor Agreement shown above it. The
 * statement comes from the version being accepted. The checkbox has no name, so it is never
 * sent as a form field; the version is sent explicitly instead.
 */
export default function InstructorAgreementConsent({
  id,
  statement,
  checked,
  onChange,
  disabled,
  describedBy,
}) {
  return (
    <label
      htmlFor={id}
      className="agreement-consent agreement-consent-label"
      data-checked={checked || undefined}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{statement}</span>
    </label>
  );
}
