import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
import CourseLearningLink from "@/features/recorded-courses/components/CourseLearningLink.jsx";
import {
  CertificateBenefits,
  CertificateNote,
  CertificateSampleStage,
} from "@/features/certificates/CertificateShowcase.jsx";
import { Reveal, SectionIntro } from "./HomeShared.jsx";

export default function HomeCertificate({ course }) {
  return (
    <section
      id="certificate"
      className="home-section home-certificate"
      aria-labelledby="home-certificate-title"
    >
      <div className="home-shell home-certificate-grid">
        <Reveal className="home-certificate-visual">
          <CertificateSampleStage />
        </Reveal>
        <Reveal delay={0.1} className="home-certificate-copy">
          <SectionIntro
            id="home-certificate-title"
            eyebrow="Certificate of completion"
            title="Finish your course. Earn a certificate to be proud of."
          >
            When you complete every lesson, create a certificate with your name,
            your course and your teacher, ready to download, print and share.
          </SectionIntro>
          <CertificateBenefits />
          <div className="home-certificate-actions">
            {course ? (
              <CourseLearningLink
                course={course}
                label="Explore the course"
                className="home-btn home-btn--primary"
              />
            ) : (
              <Link to="/courses" className="home-btn home-btn--primary">
                Browse courses
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
            <Link to="/verify" className="home-text-link">
              <ShieldCheck size={16} aria-hidden="true" />
              Check a certificate
            </Link>
          </div>
          <CertificateNote />
        </Reveal>
      </div>
    </section>
  );
}
