import {
  certificateDate,
  certificateVerifyUrl,
  fitText,
  usesOtherScript,
} from "./certificate-format.js";
import "./certificate-preview.css";

// On-screen copy of PDF template 1. Every size is a multiple of --u, one unit of the
// A4 page, so it scales to any width. Keep it in step with the API template.
const size = (value) => ({ fontSize: `calc(${value} * var(--u))` });
function Star() {
  return (
    <svg viewBox="-32 -32 64 64" aria-hidden="true">
      <g fill="none" stroke="#c9a24a" strokeWidth="1.3">
        <rect x="-21" y="-21" width="42" height="42" />
        <rect x="-21" y="-21" width="42" height="42" transform="rotate(45)" />
        <circle r="13" />
      </g>
      <g fill="#0f766e">
        <rect x="-5" y="-5" width="10" height="10" />
        <rect x="-5" y="-5" width="10" height="10" transform="rotate(45)" />
      </g>
    </svg>
  );
}

// sample: marks a promotional example (watermark, no real ID), so it can never pass as
// a genuine certificate.
export default function CertificatePreview({ certificate, sample = false }) {
  const { learnerName, courseTitle, instructorName, code, completedAt } =
    certificate;
  const other = usesOtherScript(learnerName);
  return (
    <figure
      className={`certificate${sample ? " certificate--sample" : ""}`}
      aria-label={
        sample
          ? "Sample certificate of completion"
          : `Certificate of completion for ${learnerName}`
      }
    >
      <div className="certificate-page">
        <div className="certificate-pattern" aria-hidden="true" />
        {sample && (
          <span className="certificate-watermark" aria-hidden="true">
            Sample
          </span>
        )}
        <div className="certificate-sheet">
          <span className="certificate-lines" aria-hidden="true" />
          {["tl", "tr", "bl", "br"].map((corner) => (
            <span
              key={corner}
              className={`certificate-star certificate-star--${corner}`}
              aria-hidden="true"
            >
              <Star />
            </span>
          ))}
          <div className="certificate-content">
            <img
              className="certificate-logo"
              src="/Logo-teal.svg"
              alt="DarsLearn"
              width="1270"
              height="204"
            />
            <p className="certificate-title">Certificate of Completion</p>
            <span className="certificate-rule" aria-hidden="true">
              <i />
              <b />
              <i />
            </span>
            <div className="certificate-middle">
              <p className="certificate-text">This certifies that</p>
              <p
                className="certificate-name"
                dir="auto"
                style={{
                  ...size(fitText(learnerName, other ? 54 : 78, 36, 24)),
                  lineHeight: other ? 1.5 : 1.08,
                }}
              >
                {learnerName}
              </p>
              <p className="certificate-text">
                has successfully completed the online course
              </p>
              <p
                className="certificate-course"
                dir="auto"
                style={size(fitText(courseTitle, 31, 20, 50))}
              >
                {courseTitle}
              </p>
            </div>
            <dl className="certificate-facts">
              <div>
                <dt>Date of completion</dt>
                <dd>{certificateDate(completedAt)}</dd>
              </div>
              <div>
                <dt>Course instructor</dt>
                <dd dir="auto">{instructorName}</dd>
              </div>
              <div>
                <dt>Certificate ID</dt>
                <dd>{code}</dd>
              </div>
            </dl>
            <p className="certificate-verify">
              Verify at{" "}
              {(sample
                ? certificateVerifyUrl("").replace(/\/$/, "")
                : certificateVerifyUrl(code)
              ).replace(/^https?:\/\//, "")}
            </p>
          </div>
        </div>
      </div>
    </figure>
  );
}
