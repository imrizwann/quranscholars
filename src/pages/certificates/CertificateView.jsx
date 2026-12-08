import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import usePageTitle from "@/lib/use-page-title.js";
import { ArrowLeft, Check, Copy, Download, Share2 } from "lucide-react";
import { toast } from "sonner";
import {
  WorkspaceEmpty,
  WorkspacePage,
} from "@/components/lms/WorkspaceUI.jsx";
import { QueryMessage } from "@/features/instructor-courses/WorkspaceParts.jsx";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import learnerApi from "@/services/api/user/learnerApi.js";
import CertificatePreview from "@/features/certificates/CertificatePreview.jsx";
import useCertificateDownload from "@/features/certificates/useCertificateDownload.js";
import { certificateVerifyUrl } from "@/features/certificates/certificate-format.js";
import "@/features/certificates/certificates.css";

function ShareCertificate({ certificate }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const url = certificateVerifyUrl(certificate.code);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Copy is not available", {
        description: "Select the link and copy it manually.",
      });
    }
  };
  const share = async () => {
    try {
      await navigator.share({
        title: "My DarsLearn certificate",
        text: `I completed ${certificate.courseTitle} on DarsLearn.`,
        url,
      });
    } catch (error) {
      if (error?.name !== "AbortError") copy();
    }
  };
  return (
    <section
      className="certificate-share"
      aria-labelledby="certificate-share-title"
    >
      <h2 id="certificate-share-title">Share your certificate</h2>
      <p>
        Anyone with this link can see your name and check that the certificate
        is genuine.
      </p>
      <code>{url}</code>
      <div className="certificate-actions">
        <button type="button" className="cw-button" onClick={copy}>
          {copied ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <Copy size={16} aria-hidden="true" />
          )}
          <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
        </button>
        {typeof navigator.share === "function" && (
          <button type="button" className="cw-button" onClick={share}>
            <Share2 size={16} aria-hidden="true" />
            Share
          </button>
        )}
      </div>
    </section>
  );
}

function Certificate({ code }) {
  const query = learnerApi.endpoints.getMyCertificate.useQuery(code, {
    refetchOnMountOrArgChange: true,
  });
  const download = useCertificateDownload(code);
  const certificate = query.currentData;
  usePageTitle(
    certificate?.courseTitle && `Certificate - ${certificate.courseTitle}`,
  );
  const missing = [400, 404].includes(query.error?.status);
  return (
    <WorkspacePage
      eyebrow="Certificate"
      title={certificate?.courseTitle || "Your certificate"}
      description={
        certificate ? `Certificate ID ${certificate.code}` : undefined
      }
      action={
        <Link className="cw-button" to="/dashboard/certificates">
          <ArrowLeft size={16} aria-hidden="true" />
          All certificates
        </Link>
      }
    >
      {missing ? (
        <WorkspaceEmpty
          title="Certificate not found"
          description="Check the link, or open it from your certificates."
          to="/dashboard/certificates"
          action="My certificates"
        />
      ) : (
        <QueryMessage
          query={{
            error: query.error,
            loading: !certificate && !query.error,
            data: certificate,
            refresh: query.refetch,
          }}
          label="Loading your certificate"
        />
      )}
      {!query.error && certificate?.status === "revoked" && (
        <p className="certificate-note" role="status">
          This certificate was withdrawn.{" "}
          <Link className="cw-text-link" to="/contact">
            Contact our team
          </Link>{" "}
          if you think this is a mistake.
        </p>
      )}
      {!query.error && certificate?.status === "valid" && (
        <div className="certificate-view">
          <CertificatePreview certificate={certificate} />
          <div className="certificate-stack">
            <div>
              <AsyncButton
                className="cw-button cw-primary"
                loading={download.busy}
                loadingLabel={
                  download.preparing
                    ? "Preparing your certificate"
                    : "Starting download"
                }
                onClick={download.download}
              >
                <Download size={16} aria-hidden="true" />
                Download PDF
              </AsyncButton>
              <p className="certificate-status" role="status">
                {download.preparing
                  ? "This can take up to a minute the first time. Please keep this page open."
                  : ""}
              </p>
              {download.error && (
                <p className="qs-confirm-error" role="alert">
                  {download.error}
                </p>
              )}
            </div>
            <ShareCertificate certificate={certificate} />
          </div>
        </div>
      )}
    </WorkspacePage>
  );
}

export default function CertificateView() {
  const { code } = useParams();
  const userId = useSelector((state) => state.user.user?._id);
  return userId ? <Certificate key={`${userId}/${code}`} code={code} /> : null;
}
