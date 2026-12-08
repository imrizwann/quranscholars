import { Link } from "react-router-dom";
import {
  BadgeCheck,
  BookOpenCheck,
  FileText,
  GraduationCap,
  HeartHandshake,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import MarketingHero from "@/components/marketing/MarketingHero.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import LegalDocument from "@/components/legal/LegalDocument.jsx";
import {
  LEGAL_DOCUMENTS,
  useGetLegalDocumentQuery,
} from "@/services/api/legal/legalApi.js";
import "@/components/lms/workspace-ui.css";

const pages = {
  [LEGAL_DOCUMENTS.terms]: {
    eyebrow: "Using DarsLearn",
    fallbackTitle: "Terms and conditions",
    icon: FileText,
    summaryIcons: [UserCheck, BookOpenCheck, ShieldCheck],
    primaryAction: { to: "/courses", label: "Explore courses" },
    contact: {
      title: "Questions about these terms?",
      text: "Email us and we will help. To report content or make a complaint, contact our Grievance Officer at the same address.",
    },
  },
  [LEGAL_DOCUMENTS.instructorAgreement]: {
    eyebrow: "Teaching on DarsLearn",
    fallbackTitle: "Instructor agreement and content guidelines",
    icon: GraduationCap,
    summaryIcons: [BookOpenCheck, BadgeCheck, HeartHandshake],
    primaryAction: {
      to: "/get-started/instructor",
      label: "How teaching works",
    },
    contact: {
      title: "Questions about teaching on DarsLearn?",
      text: "Email us before you publish if you are unsure whether content is allowed. We would rather help early.",
    },
  },
};

// The text comes from the API, so every acceptance records the exact version shown here.
export default function LegalPolicyPage({ document }) {
  const page = pages[document];
  const query = useGetLegalDocumentQuery(document);
  const policy = query.currentData;
  const email = policy?.contactEmail || "contact@darslearn.com";
  const title = policy?.title
    ? policy.title[0].toUpperCase() + policy.title.slice(1)
    : page.fallbackTitle;
  return (
    <main className="bg-[#fbfcfa]">
      <MarketingHero
        eyebrow={page.eyebrow}
        title={title}
        description={policy?.introduction || ""}
        icon={page.icon}
        primaryAction={page.primaryAction}
        secondaryAction={{ to: "/contact", label: "Contact our team" }}
        highlights={
          policy
            ? [
                { label: "Effective date", value: policy.effectiveDate },
                { label: "Version", value: policy.version },
                { label: "Questions", value: email },
              ]
            : []
        }
        labelledBy={`${document}-title`}
      />
      {!policy && !query.isError ? (
        <div className="page-container py-14">
          <LoadingState label={`Loading ${page.fallbackTitle.toLowerCase()}`} />
        </div>
      ) : query.isError && !policy ? (
        <div className="page-container py-14">
          <div className="studio-panel mx-auto max-w-2xl" role="alert">
            <h2 className="text-xl font-semibold">
              This page is temporarily unavailable
            </h2>
            <p className="mt-2 text-muted-foreground">
              Please try again in a moment, or contact our team for help.
            </p>
            <button
              type="button"
              className="cw-button mt-4"
              disabled={query.isFetching}
              onClick={query.refetch}
            >
              Try again
            </button>
          </div>
        </div>
      ) : (
        <LegalDocument
          summary={(policy.summary || []).map((item, index) => ({
            ...item,
            icon: page.summaryIcons[index],
          }))}
          sections={policy.sections}
          contact={{ ...page.contact, email }}
        >
          <p className="text-sm text-muted-foreground">
            Version {policy.version} · See also our{" "}
            <Link to="/privacy" className="cw-text-link">
              privacy policy
            </Link>
            {document === LEGAL_DOCUMENTS.terms ? (
              <>
                ,{" "}
                <Link to="/course-policy" className="cw-text-link">
                  refund policy
                </Link>{" "}
                and{" "}
                <Link to="/instructor-agreement" className="cw-text-link">
                  instructor agreement
                </Link>
              </>
            ) : (
              <>
                {" "}
                and{" "}
                <Link to="/terms" className="cw-text-link">
                  terms and conditions
                </Link>
              </>
            )}
          </p>
        </LegalDocument>
      )}
    </main>
  );
}
