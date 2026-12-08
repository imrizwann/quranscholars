import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BadgeCheck, CircleAlert, SearchX } from "lucide-react";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import learnerApi from "@/services/api/user/learnerApi.js";
import CertificatePreview from "@/features/certificates/CertificatePreview.jsx";
import { certificateDate } from "@/features/certificates/certificate-format.js";
import { userMessage } from "@/lib/user-messages.js";
import "@/features/certificates/certificates.css";

function Banner({ tone, icon: Icon, title, children }) {
  return (
    <div className="verify-banner" data-tone={tone} role="status">
      <Icon size={26} aria-hidden="true" />
      <div>
        <h2>{title}</h2>
        <p>{children}</p>
      </div>
    </div>
  );
}

function Result({ code }) {
  const query = learnerApi.endpoints.verifyCertificate.useQuery(code, {
    refetchOnMountOrArgChange: true,
  });
  const certificate = query.currentData;
  if (query.error) {
    if ([400, 404].includes(query.error.status))
      return (
        <Banner tone="warning" icon={SearchX} title="Certificate not found">
          No certificate matches this ID. Check that every character is correct.
        </Banner>
      );
    return (
      <div className="cw-error" role="alert">
        {userMessage(query.error)}{" "}
        <AsyncButton
          className="cw-button"
          loading={query.isFetching}
          onClick={query.refetch}
        >
          Try again
        </AsyncButton>
      </div>
    );
  }
  if (!certificate) return <LoadingState label="Checking this certificate" />;
  if (certificate.status !== "valid")
    return (
      <Banner
        tone="warning"
        icon={CircleAlert}
        title="This certificate is no longer valid"
      >
        Certificate {certificate.code} was withdrawn.
      </Banner>
    );
  return (
    <>
      <Banner
        tone="valid"
        icon={BadgeCheck}
        title="This certificate is genuine"
      >
        DarsLearn issued it to{" "}
        <strong dir="auto">{certificate.learnerName}</strong>.
      </Banner>
      <dl className="verify-facts">
        <div>
          <dt>Course</dt>
          <dd dir="auto">{certificate.courseTitle}</dd>
        </div>
        <div>
          <dt>Instructor</dt>
          <dd dir="auto">{certificate.instructorName}</dd>
        </div>
        <div>
          <dt>Completed</dt>
          <dd>{certificateDate(certificate.completedAt)}</dd>
        </div>
        <div>
          <dt>Issued</dt>
          <dd>{certificateDate(certificate.issuedAt)}</dd>
        </div>
        <div>
          <dt>Certificate ID</dt>
          <dd>{certificate.code}</dd>
        </div>
      </dl>
      <CertificatePreview certificate={certificate} />
      <p className="verify-note">
        This confirms that the learner completed every lesson of the online
        course. It is not a degree, licence or ijazah.
      </p>
    </>
  );
}

function VerifyForm({ code }) {
  const [value, setValue] = useState(code || "");
  const navigate = useNavigate();
  const submit = (event) => {
    event.preventDefault();
    const entered = value.trim();
    if (entered)
      navigate(`/verify/${encodeURIComponent(entered.toUpperCase())}`);
  };
  return (
    <form className="verify-form" role="search" onSubmit={submit}>
      <div>
        <label htmlFor="verify-code">Certificate ID</label>
        <input
          id="verify-code"
          name="code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          placeholder="DL-0000-0000-0000"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          required
        />
      </div>
      <button type="submit" className="cw-button cw-primary">
        Check certificate
      </button>
    </form>
  );
}

// Public: the certificate's printed link opens this page.
export default function VerifyCertificate() {
  const { code } = useParams();
  return (
    <main className="public-page verify-page">
      <header className="public-heading">
        <p className="public-eyebrow">Certificates</p>
        <h1>Verify a certificate</h1>
        <p>
          Enter the ID printed on a DarsLearn certificate to check that it is
          genuine.
        </p>
      </header>
      <VerifyForm key={code || "new"} code={code} />
      <div className="verify-result" aria-live="polite">
        {code && <Result key={code} code={code} />}
      </div>
      <p className="verify-note">
        Question about a certificate?{" "}
        <Link className="cw-text-link" to="/contact">
          Contact our team
        </Link>
      </p>
    </main>
  );
}
