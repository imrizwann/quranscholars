import { splitOutcomes } from "@/features/recorded-courses/model/courseText.js";
import { Link } from "react-router-dom";
import { ArrowRight, Check, CirclePlay } from "lucide-react";
import { useGetRecordedCourseBySlugQuery } from "@/features/recorded-courses/services/recordedCoursesRepository.js";
import { Reveal } from "./HomeShared.jsx";
import { plural } from "./homeUtils.js";

const MAX_OUTCOMES = 6;
// The summary names the first few sections; the course page has every lesson.
const SECTIONS_SHOWN = 5;

// The featured course's outcomes and a short summary of its curriculum.
// Hidden while loading or when the course has no published lessons.
export default function HomeCourseOutline({ course }) {
  const { data: details } = useGetRecordedCourseBySlugQuery(course?.slug, {
    skip: !course?.slug,
  });
  const sections =
    details?.sections?.filter((section) => section.lessons.length) || [];
  if (!details || !sections.length) return null;

  const outcomes = splitOutcomes(details.outcomes).items.slice(0, MAX_OUTCOMES);
  const totalLessons = sections.reduce(
    (sum, section) => sum + section.lessons.length,
    0,
  );
  const previewCount = sections.reduce(
    (sum, section) =>
      sum + section.lessons.filter((lesson) => lesson.previewable).length,
    0,
  );
  const courseLink = `/courses/${encodeURIComponent(details.slug)}`;
  const summary = [
    plural(sections.length, "section"),
    plural(totalLessons, "lesson"),
    details.totalDurationSeconds > 0 && `${details.durationLabel} of video`,
  ].filter(Boolean);
  const shown = sections.slice(0, SECTIONS_SHOWN);
  const more = sections.length - shown.length;

  return (
    <section
      className="home-section home-outline"
      aria-labelledby="home-outline-title"
    >
      <div className="home-shell home-outline-grid">
        <Reveal className="home-outline-copy">
          <p className="home-eyebrow">Course outline</p>
          <h2 id="home-outline-title">
            {outcomes.length ? "What you will learn" : "What the course covers"}
          </h2>
          <p className="home-outline-course">{details.title}</p>
          {outcomes.length > 0 ? (
            <ul className="home-outcomes">
              {outcomes.map((outcome) => (
                <li key={outcome}>
                  <span aria-hidden="true">
                    <Check size={13} strokeWidth={3} />
                  </span>
                  {outcome}
                </li>
              ))}
            </ul>
          ) : (
            details.shortDescription && (
              <p className="home-outline-description">
                {details.shortDescription}
              </p>
            )
          )}
          <Link to={courseLink} className="home-btn home-btn--primary">
            Explore the complete course
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Reveal>

        <Reveal
          delay={0.08}
          className="home-outline-side home-outline-side--summary"
        >
          <div className="home-curriculum home-curriculum--summary">
            <div className="home-curriculum-head">
              <h3 id="home-curriculum-title">Course content</h3>
              <p>{summary.join(" · ")}</p>
            </div>
            <ol
              className="home-curriculum-sections"
              aria-labelledby="home-curriculum-title"
            >
              {shown.map((section, index) => (
                <li key={section.id}>
                  <div className="home-curriculum-section">
                    <span className="home-curriculum-index" aria-hidden="true">
                      {index + 1}
                    </span>
                    <div>
                      <h4>{section.title}</h4>
                      <p>{plural(section.lessons.length, "lesson")}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            {more > 0 && (
              <p className="home-curriculum-more">
                and {plural(more, "more section")}
              </p>
            )}
            <div className="home-curriculum-foot">
              <p>
                {previewCount > 0 ? (
                  <>
                    <CirclePlay size={16} aria-hidden="true" />
                    {plural(previewCount, "free preview lesson")}
                  </>
                ) : (
                  "Enroll to unlock every lesson"
                )}
              </p>
              <Link to={courseLink} className="home-text-link">
                See all {plural(totalLessons, "lesson")}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
