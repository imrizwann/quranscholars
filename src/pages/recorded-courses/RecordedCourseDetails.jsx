import { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { useGetCourseAccessQuery } from "@/services/api/user/paymentApi.js";
import { useGetCourseProgressQuery } from "@/services/api/user/learnerApi.js";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, BookOpen } from "lucide-react";
import AppLoader from "@/components/feedback/AppLoader.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import CourseReviews from "@/features/recorded-courses/components/CourseReviews.jsx";
import PublicCourseCurriculum from "@/features/recorded-courses/components/PublicCourseCurriculum.jsx";
import RecordedCourseCard from "@/features/recorded-courses/components/RecordedCourseCard.jsx";
import { coursePreviewItems } from "@/features/recorded-courses/model/coursePreview.js";
import CourseDescription from "@/features/recorded-courses/components/CourseDescription.jsx";
import CoursePreviewDialog from "@/features/recorded-courses/components/CoursePreviewDialog.jsx";
import {
  useGetRecordedCourseBySlugQuery,
  useGetRecordedCoursesQuery,
} from "@/features/recorded-courses/services/recordedCoursesRepository.js";
import {
  courseView,
  openCourseView,
} from "@/features/marketing/ad-tracking.js";
import {
  cleanRequirements,
  descriptionWithoutRepeats,
  topicTags,
} from "@/features/recorded-courses/model/courseText.js";
import {
  CourseCertificateSection,
  CourseFaq,
  CourseFit,
  CourseHero,
  EnrollCard,
  InstructorSection,
  MobileEnrollBar,
  Outcomes,
  SectionNav,
} from "./CourseDetailParts.jsx";
import { courseSections } from "./courseDetailContent.js";
import "./course-detail.css";

function CourseDetailsContent({
  course,
  catalogUrl,
  catalogState,
  relatedCourses,
  relatedLoading,
  relatedError,
}) {
  const userId = useSelector((state) => state.user.user?._id);
  const access = useGetCourseAccessQuery(course.id, {
    skip: !userId || !course.id,
  });
  const enrolled = Boolean(
    userId && !access.error && access.currentData?.canAccessCourse === true,
  );
  const progress = useGetCourseProgressQuery(course.id, {
    skip: !enrolled || !course.lessons.length,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const completed = useMemo(
    () =>
      new Set(
        enrolled && !progress.error
          ? progress.currentData?.lessons
              ?.filter((item) => item.completed === true)
              .map((item) => item.lessonId)
          : [],
      ),
    [enrolled, progress.currentData, progress.error],
  );
  const trailerSource = useMemo(
    () =>
      course.trailerVideo
        ? { src: course.trailerVideo, type: "application/x-mpegurl" }
        : null,
    [course.trailerVideo],
  );
  const date = course.updatedAt ? new Date(course.updatedAt) : null;
  const updated =
    date && Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat("en", {
          month: "long",
          year: "numeric",
        }).format(date)
      : null;
  const hasOutcomes = course.outcomes.length > 0;
  const hasReviews = course.totalReviews > 0;
  const freeLessons = useMemo(
    () => coursePreviewItems(course).filter((item) => item.kind === "lesson"),
    [course],
  );
  // The page shows each fact once: the description leaves out what the
  // outcomes, the audience list and the purchase card already say.
  const requirements = useMemo(
    () => cleanRequirements(course.requirements, course.audience),
    [course.requirements, course.audience],
  );
  const description = useMemo(
    () =>
      descriptionWithoutRepeats(course.description, {
        outcomes: hasOutcomes,
        audience: course.audience.length > 0 || requirements.length > 0,
      }),
    [course.description, course.audience, hasOutcomes, requirements],
  );
  const topics = useMemo(() => topicTags(course.tags), [course.tags]);
  const hasFit = course.audience.length > 0 || requirements.length > 0;
  const sections = useMemo(
    () =>
      courseSections.filter(
        ({ id }) =>
          (id !== "course-reviews" || hasReviews) &&
          (id !== "course-fit" || hasFit),
      ),
    [hasReviews, hasFit],
  );
  // One "course viewed" ad event per visit, not again when the course refreshes.
  const [view] = useState(() => courseView(course));
  useEffect(() => openCourseView(view), [view]);
  // { startId, open } while the preview dialog is shown or closing.
  // Our emails link to #free-lesson, which opens the first free lesson.
  const { hash } = useLocation();
  const [preview, setPreview] = useState(() => {
    const lesson =
      hash === "#free-lesson" &&
      coursePreviewItems(course).find((item) => item.kind === "lesson");
    return lesson ? { startId: lesson.id, open: true } : null;
  });
  const openPreview = (startId) => {
    // Only one video plays at a time.
    document
      .querySelectorAll(".course-detail video")
      .forEach((video) => video.pause());
    setPreview({ startId, open: true });
  };

  return (
    <main className="course-detail">
      <div className="cd-page">
        <div className="cd-hero-bg" aria-hidden="true">
          <span className="cd-hero-pattern" />
        </div>
        <CourseHero
          enrolled={enrolled}
          course={course}
          catalogUrl={catalogUrl}
          catalogState={catalogState}
          updated={updated}
        />
        <EnrollCard
          enrolled={enrolled}
          course={course}
          trailerSource={trailerSource}
          freeLessons={freeLessons}
          onPreview={openPreview}
          previewOpen={Boolean(preview)}
        />

        <div className="cd-main">
          <SectionNav sections={sections} />
          <section
            id="course-overview"
            className="cd-section"
            aria-labelledby="overview-heading"
          >
            <p className="cd-eyebrow">Course overview</p>
            <h2 id="overview-heading">
              {hasOutcomes ? "What you will learn" : "About this course"}
            </h2>
            {hasOutcomes && <Outcomes outcomes={course.outcomes} />}
            <div className={hasOutcomes ? "cd-about" : undefined}>
              {hasOutcomes && <h3>About this course</h3>}
              <CourseDescription
                key={course.id || course.slug}
                stripHeading
                text={description}
              />
            </div>
            {topics.length > 0 && (
              <div className="cd-topics">
                <h3>Topics</h3>
                <ul className="cd-tags" aria-label="Course topics">
                  {topics.map((topic) => (
                    <li key={topic}>{topic}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
          <CourseFit
            enrolled={enrolled}
            course={course}
            requirements={requirements}
          />
          <PublicCourseCurriculum
            enrolled={enrolled}
            completed={completed}
            course={course}
            onPreview={openPreview}
          />
          <InstructorSection instructor={course.instructor} />
          <CourseCertificateSection />
          {/* Reviews appear once learners have written genuine ones. */}
          {hasReviews && (
            <section
              id="course-reviews"
              className="cd-section"
              aria-labelledby="reviews-heading"
            >
              <CourseReviews key={course.id} course={course} />
            </section>
          )}
          <CourseFaq
            enrolled={enrolled}
            course={course}
            freeLessons={freeLessons}
            requirements={requirements}
          />
        </div>

        {!relatedError && (relatedLoading || relatedCourses.length > 0) && (
          <section className="cd-related" aria-labelledby="related-heading">
            <div className="cd-section-heading">
              <div>
                <p className="cd-eyebrow">Keep exploring</p>
                <h2 id="related-heading">More courses you may like</h2>
              </div>
              <Link
                className="cd-text-button"
                to={catalogUrl}
                state={catalogState}
              >
                All courses
                <ArrowUpRight aria-hidden="true" />
              </Link>
            </div>
            {relatedLoading ? (
              <LoadingState
                variant="inline"
                label="Finding related courses..."
              />
            ) : (
              <div className="cd-related-grid">
                {relatedCourses.map((item) => (
                  <RecordedCourseCard key={item.id} course={item} />
                ))}
              </div>
            )}
          </section>
        )}
      </div>
      <MobileEnrollBar
        active={enrolled}
        course={course}
        suspended={Boolean(preview)}
      />
      {preview && (
        <CoursePreviewDialog
          enrolled={enrolled}
          key={preview.startId}
          course={course}
          startId={preview.startId}
          open={preview.open}
          onClose={() =>
            setPreview((current) => current && { ...current, open: false })
          }
          onClosed={() =>
            setPreview((current) => (current?.open ? current : null))
          }
        />
      )}
    </main>
  );
}

export default function RecordedCourseDetails() {
  const { slug } = useParams();
  const location = useLocation();
  const catalogReturn = location.state?.courseCatalog;
  const catalogUrl =
    catalogReturn?.url?.startsWith("/courses?") ||
    catalogReturn?.url === "/courses"
      ? catalogReturn.url
      : "/courses";
  const catalogState = catalogReturn
    ? { restoreScrollKey: catalogReturn.key }
    : undefined;
  const {
    currentData: course,
    isFetching,
    isError,
    error,
    refetch,
  } = useGetRecordedCourseBySlugQuery(slug);
  const {
    currentData: relatedData,
    isFetching: relatedLoading,
    isError: relatedError,
  } = useGetRecordedCoursesQuery(
    { category: course?.categorySlug || "All", limit: 4 },
    { skip: !course },
  );
  if (isFetching && !course)
    return <AppLoader label="Loading course details..." />;
  if (isError && error?.status !== 404)
    return (
      <main className="course-detail cd-page-state" role="alert">
        <BookOpen aria-hidden="true" />
        <h1>We could not load this course</h1>
        <p>Please check your connection and try again.</p>
        <button type="button" className="cd-text-button" onClick={refetch}>
          Try again
        </button>
        <Link to={catalogUrl} state={catalogState}>
          Back to courses
        </Link>
      </main>
    );
  if (!course)
    return (
      <main className="course-detail cd-page-state">
        <BookOpen aria-hidden="true" />
        <h1>Course not found</h1>
        <p>This course may have moved or is not currently published.</p>
        <Link to={catalogUrl} state={catalogState}>
          <ArrowLeft aria-hidden="true" />
          Back to courses
        </Link>
      </main>
    );
  return (
    <CourseDetailsContent
      key={course.id || slug}
      course={course}
      catalogUrl={catalogUrl}
      catalogState={catalogState}
      relatedCourses={(relatedData?.courses || [])
        .filter((item) => item.id !== course.id)
        .slice(0, 3)}
      relatedLoading={relatedLoading}
      relatedError={relatedError}
    />
  );
}
