import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  FileDown,
  ListChecks,
  PenLine,
  ShieldCheck,
} from "lucide-react";
import CertificatePreview from "./CertificatePreview.jsx";
import "./certificate-showcase.css";

// Promotion of the certificate of completion, built from the real certificate design so
// it never goes out of date. Claims follow the certificate rules in the API and the Terms.
const certificateBenefits = [
  {
    icon: ListChecks,
    title: "Earned by finishing the course",
    text: "Complete every published lesson to unlock it. Section quizzes are optional and help you review.",
  },
  {
    icon: PenLine,
    title: "Your name, as you want it",
    text: "Choose exactly how your name appears before you create your certificate.",
  },
  {
    icon: FileDown,
    title: "A print-ready PDF",
    text: "Download a high-quality A4 copy to save, print or share.",
  },
  {
    icon: ShieldCheck,
    title: "Verifiable online",
    text: "Each certificate has a unique ID that anyone can check on DarsLearn.",
  },
];

// Fixed sample details. The names are fictional on purpose, so the sample never shows a
// real learner or instructor. Only the date follows today.
const SAMPLE = {
  learnerName: "Aisha Rahman",
  courseTitle: "Learn to Recite the Quran with Confidence",
  instructorName: "Abdullah Karim",
  code: "DL-0000-0000-0000",
};

export function CertificateSampleStage({ compact = false }) {
  const completedAt = useMemo(() => new Date().toISOString(), []);
  const certificate = { ...SAMPLE, completedAt };
  return (
    <div className={`cert-stage${compact ? " cert-stage--compact" : ""}`}>
      <div className="cert-stage-frame">
        <span className="cert-stage-glow" aria-hidden="true" />
        <span className="cert-stage-sheet" aria-hidden="true" />
        <CertificatePreview certificate={certificate} sample />
        <span className="cert-stage-tag">
          <Award size={14} aria-hidden="true" />
          Sample certificate
        </span>
      </div>
      <ul className="cert-stage-badges" aria-label="Certificate features">
        <li className="cert-badge cert-badge--pdf">
          <span className="cert-badge-icon">
            <FileDown size={18} aria-hidden="true" />
          </span>
          <span>
            <strong>Print-ready PDF</strong>
            <small>A4 landscape</small>
          </span>
        </li>
        <li className="cert-badge cert-badge--verify">
          <span className="cert-badge-icon cert-badge-icon--gold">
            <ShieldCheck size={18} aria-hidden="true" />
          </span>
          <span>
            <strong>Verifiable online</strong>
            <small>Unique certificate ID</small>
          </span>
        </li>
      </ul>
    </div>
  );
}

export function CertificateBenefits({ compact = false }) {
  return (
    <ul className={`cert-benefits${compact ? " cert-benefits--compact" : ""}`}>
      {certificateBenefits.map(({ icon: Icon, title, text }) => (
        <li key={title}>
          <span className="cert-benefit-icon">
            <Icon size={compact ? 18 : 20} aria-hidden="true" />
          </span>
          <div>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

// Same wording as the Terms, so the promotion never overstates what a certificate is.
export function CertificateNote() {
  return (
    <p className="cert-note">
      A certificate of completion confirms that you completed a course on
      DarsLearn. It is not a degree, diploma, accredited qualification or ijazah
      unless a course clearly states otherwise. See our{" "}
      <Link to="/terms">Terms</Link>.
    </p>
  );
}
