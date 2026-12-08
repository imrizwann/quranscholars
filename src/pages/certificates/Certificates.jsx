import { useState } from "react";
import { useSelector } from "react-redux";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Award, RefreshCw } from "lucide-react";
import {
  WorkspaceEmpty,
  WorkspacePage,
} from "@/components/lms/WorkspaceUI.jsx";
import {
  Pagination,
  QueryMessage,
} from "@/features/instructor-courses/WorkspaceParts.jsx";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import learnerApi from "@/services/api/user/learnerApi.js";
import CourseCertificate from "@/features/certificates/CourseCertificate.jsx";
import { certificateDate } from "@/features/certificates/certificate-format.js";
import "@/features/certificates/certificates.css";

function CertificateCard({ certificate }) {
  const revoked = certificate.status !== "valid";
  return (
    <article className="studio-panel certificate-card">
      <div className="certificate-card-head">
        <span className="certificate-offer-icon" aria-hidden="true">
          <Award size={21} />
        </span>
        <div>
          <h2>{certificate.courseTitle}</h2>
          {revoked && (
            <span className="certificate-badge" data-status="revoked">
              Withdrawn
            </span>
          )}
        </div>
      </div>
      <dl>
        <div>
          <dt>Name</dt>
          <dd dir="auto">{certificate.learnerName}</dd>
        </div>
        <div>
          <dt>Completed</dt>
          <dd>{certificateDate(certificate.completedAt)}</dd>
        </div>
        <div>
          <dt>Certificate ID</dt>
          <dd>{certificate.code}</dd>
        </div>
      </dl>
      <div className="certificate-card-foot">
        {revoked ? (
          <Link className="cw-text-link" to="/contact">
            Contact our team
          </Link>
        ) : (
          <Link
            className="cw-button cw-primary"
            to={`/dashboard/certificates/${encodeURIComponent(certificate.code)}`}
            aria-label={`View certificate: ${certificate.courseTitle}`}
          >
            View certificate
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
      </div>
    </article>
  );
}

function CertificateList() {
  const [params] = useSearchParams();
  const requested = params.get("course");
  const courseId = /^[a-f\d]{24}$/i.test(requested || "") ? requested : null;
  const [cursors, setCursors] = useState([null]),
    [index, setIndex] = useState(0);
  const query = learnerApi.endpoints.getMyCertificates.useQuery(
    { ...(cursors[index] && { before: cursors[index] }) },
    { refetchOnMountOrArgChange: true, refetchOnReconnect: true },
  );
  const data = query.isError ? null : query.currentData;
  const refresh = () => {
    if (index) {
      setCursors([null]);
      setIndex(0);
    } else query.refetch();
  };
  const changePage = (page) => {
    if (page === index + 2 && data?.pagination.nextCursor) {
      setCursors((previous) => [
        ...previous.slice(0, index + 1),
        data.pagination.nextCursor,
      ]);
      setIndex(index + 1);
    } else if (page === index && index > 0) setIndex(index - 1);
  };
  return (
    <WorkspacePage
      eyebrow="Learner workspace"
      title="Certificates"
      description="Certificates for the courses you have completed."
      action={
        <AsyncButton
          className="cw-button"
          loading={query.isFetching}
          loadingLabel="Updating"
          onClick={refresh}
        >
          <RefreshCw size={16} aria-hidden="true" />
          Refresh
        </AsyncButton>
      }
    >
      <div className="certificate-stack">
        {courseId && <CourseCertificate courseId={courseId} explain />}
        <QueryMessage
          query={{
            error: query.error,
            loading: !data && !query.isError,
            data,
            refresh,
          }}
          label="Loading your certificates"
        />
        {data &&
          (data.items.length ? (
            <ul
              className="certificate-list"
              aria-label="Your certificates"
              aria-busy={query.isFetching}
            >
              {data.items.map((item) => (
                <li key={item.code}>
                  <CertificateCard certificate={item} />
                </li>
              ))}
            </ul>
          ) : (
            !courseId && (
              <WorkspaceEmpty
                icon={Award}
                title="Your certificates will appear here"
                description="Finish every lesson in a course to get its certificate of completion."
                to="/dashboard/learning"
                action="Go to My learning"
              />
            )
          ))}
        <Pagination
          pagination={data?.pagination}
          page={index + 1}
          onPage={changePage}
          loading={query.isFetching}
        />
      </div>
    </WorkspacePage>
  );
}

export default function Certificates() {
  const userId = useSelector((state) => state.user.user?._id);
  return userId ? <CertificateList key={userId} /> : null;
}
