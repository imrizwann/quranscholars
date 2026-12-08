import { Ban, ExternalLink } from "lucide-react";
import "./agreement.css";

const capitalise = (text) =>
  text ? text[0].toUpperCase() + text.slice(1) : "";

/**
 * The Instructor Agreement where it is accepted: the content that is never allowed first,
 * then the whole agreement in a scrollable box. The text is the exact version being accepted.
 */
export default function InstructorAgreementBox({ agreement, id }) {
  const prohibited = agreement.sections.find(
    (section) => section.id === "prohibited",
  );
  return (
    <div className="agreement-box">
      <div className="agreement-box-head">
        <div>
          <strong>{capitalise(agreement.title)}</strong>
          <span>
            Version {agreement.version} · effective {agreement.effectiveDate}
          </span>
        </div>
        <a href="/instructor-agreement" target="_blank" rel="noopener">
          Open in a new tab to print or save
          <ExternalLink size={14} aria-hidden="true" />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
      {prohibited && (
        <div className="agreement-never">
          <h3>
            <Ban size={17} aria-hidden="true" />
            Never allowed on DarsLearn
          </h3>
          <ul>
            {prohibited.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {/* Focusable, so the agreement can be scrolled with the keyboard. */}
      <div
        id={id}
        className="agreement-scroll"
        tabIndex={0}
        role="region"
        aria-label="Full Instructor Agreement"
      >
        <p className="agreement-scroll-intro">{agreement.introduction}</p>
        {agreement.sections.map((section, index) => (
          <section key={section.id}>
            <h4>
              {index + 1}. {section.title}
            </h4>
            {section.paragraphs?.map((text) => (
              <p key={text}>{text}</p>
            ))}
            {section.items?.length > 0 && (
              <ul data-tone={section.itemTone || undefined}>
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
            {section.note && (
              <p className="agreement-scroll-note">{section.note}</p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
