import { useEffect, useRef, useState } from "react";
import { splitOutcomes } from "@/features/recorded-courses/model/courseText.js";
import CourseDescription from "@/features/recorded-courses/components/CourseDescription.jsx";
import { Link, useLocation } from "react-router-dom";
import { buyReturnState } from "@/features/auth/checkout-return.js";
import { requestCourseBuy } from "@/features/recorded-courses/model/course-buy-request.js";
import { useSelector } from "react-redux";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Clock3,
  Globe2,
  Headset,
  InfinityIcon,
  Languages,
  Layers3,
  MessageCircle,
  MonitorPlay,
  MonitorSmartphone,
  PlayCircle,
  ShieldCheck,
  Signal,
  Users,
  VideoOff,
  Wallet,
} from "lucide-react";
import CoursePrice from "@/features/recorded-courses/components/CoursePrice.jsx";
import CourseEnrollment from "@/features/recorded-courses/components/CourseEnrollment.jsx";
import CourseShareButton from "@/features/recorded-courses/components/CourseShareButton.jsx";
import CourseRating from "@/features/recorded-courses/components/CourseRating.jsx";
import CourseVideo from "@/features/recorded-courses/components/CourseVideo.jsx";
import ProfileAvatar from "@/features/profile/components/ProfileAvatar.jsx";
import { instructorProfileUrl } from "@/features/profile/instructor-link.js";
import SocialLinks from "@/features/profile/components/SocialLinks.jsx";
import {
  CertificateBenefits,
  CertificateNote,
  CertificateSampleStage,
} from "@/features/certificates/CertificateShowcase.jsx";
import { whatsappHelpLink } from "@/features/recorded-courses/model/course-help.js";
import { courseFaqs, OUTCOME_PREVIEW } from "./courseDetailContent.js";

const number = new Intl.NumberFormat("en-IN");
const plural = (count, word) =>
  `${number.format(count)} ${count === 1 ? word : `${word}s`}`;

function savingPercent(price) {
  if (!price.discounted || !(price.original > 0)) return 0;
  return Math.round((1 - price.current / price.original) * 100);
}

// The course's facts, shown in the hero: only the ones the course has.
function courseFacts(course) {
  return [
    course.totalLessons > 0 && {
      icon: Layers3,
      label: plural(course.totalLessons, "lesson"),
    },
    course.totalDurationSeconds > 0 && {
      icon: Clock3,
      label: `${course.durationLabel} of video`,
    },
    course.level !== "Not specified" && { icon: Signal, label: course.level },
    course.language !== "Not specified" && {
      icon: Globe2,
      label: course.language,
    },
  ].filter(Boolean);
}

/* ---------- Hero ---------- */

export function CourseHero({
  course,
  enrolled,
  catalogUrl,
  catalogState,
  updated,
}) {
  const facts = courseFacts(course);
  const benefits = splitOutcomes(course.outcomes).items.slice(0, 3);
  const paid = course.price.current > 0;
  const trust = [
    !enrolled && paid && { icon: ShieldCheck, label: "Secure payment" },
    enrolled
      ? { icon: CircleCheck, label: "Enrolled" }
      : paid
        ? { icon: Wallet, label: "One-time payment" }
        : { icon: Wallet, label: "Free to enroll" },
    { icon: MonitorSmartphone, label: "Learn at your own pace" },
    { icon: Headset, label: "Student support" },
  ].filter(Boolean);
  return (
    <header className="cd-hero">
      <nav className="cd-breadcrumbs" aria-label="Breadcrumb">
        <Link to={catalogUrl} state={catalogState}>
          <ArrowLeft aria-hidden="true" />
          All courses
        </Link>
        <ChevronRight aria-hidden="true" />
        <span>{course.category}</span>
      </nav>
      <div className="cd-badges">
        <span className="cd-badge">
          <MonitorPlay aria-hidden="true" />
          Self-paced recorded course
        </span>
      </div>
      <h1>{course.title}</h1>
      {course.shortDescription && (
        <p className="cd-intro">{course.shortDescription}</p>
      )}
      {benefits.length > 0 && (
        <ul
          className="cd-hero-benefits"
          aria-label="What you will be able to do"
        >
          {benefits.map((benefit) => (
            <li key={benefit}>
              <CircleCheck aria-hidden="true" />
              {benefit}
            </li>
          ))}
        </ul>
      )}
      {facts.length > 0 && (
        <ul className="cd-hero-facts" aria-label="Course at a glance">
          {facts.map(({ icon: Icon, label }) => (
            <li key={label}>
              <Icon aria-hidden="true" />
              {label}
            </li>
          ))}
        </ul>
      )}
      {(course.totalReviews > 0 || course.totalStudents > 0) && (
        <div className="cd-hero-proof">
          {course.totalReviews > 0 && (
            <a href="#course-reviews" className="course-rating-link">
              <CourseRating
                rating={course.rating}
                reviews={course.totalReviews}
                light
              />
            </a>
          )}
          {course.totalStudents > 0 && (
            <span>
              <Users aria-hidden="true" />
              {plural(course.totalStudents, "learner")} enrolled
            </span>
          )}
        </div>
      )}
      <div className="cd-hero-meta">
        <a href="#course-instructor" className="cd-instructor-link">
          <ProfileAvatar
            name={course.instructor.name}
            src={course.instructor.avatar}
            size={30}
          />
          <span>
            Taught by <strong>{course.instructor.name}</strong>
          </span>
        </a>
        {updated && <span className="cd-hero-updated">Updated {updated}</span>}
        <span className="cd-hero-share">
          <CourseShareButton course={course} />
        </span>
      </div>
      <ul className="cd-trust" aria-label="Why learners trust DarsLearn">
        {trust.map(({ icon: Icon, label }) => (
          <li key={label}>
            <Icon aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
    </header>
  );
}

/* ---------- Enrollment card ---------- */

// On desktop the card stays in view. Once the hero has scrolled away it drops the
// preview so the price, button and terms always fit below the navbar.
const DESKTOP = "(min-width: 1024px)";
function useCompactCard() {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const hero = document.querySelector(".cd-hero");
    if (
      !hero ||
      typeof IntersectionObserver === "undefined" ||
      !window.matchMedia
    )
      return;
    const desktop = window.matchMedia(DESKTOP);
    let pastHero = false;
    const apply = () => setCompact(desktop.matches && pastHero);
    const observer = new IntersectionObserver(
      ([entry]) => {
        pastHero = !entry.isIntersecting && entry.boundingClientRect.top < 0;
        apply();
      },
      { rootMargin: "-92px 0px 0px 0px" },
    );
    observer.observe(hero);
    desktop.addEventListener("change", apply);
    return () => {
      observer.disconnect();
      desktop.removeEventListener("change", apply);
    };
  }, []);
  useEffect(() => {
    // A hidden introduction video must not keep playing.
    if (compact)
      document
        .querySelectorAll("#course-preview video")
        .forEach((video) => video.pause());
  }, [compact]);
  return compact;
}

function FreeLessonsButton({ lessons, onPreview }) {
  if (!lessons.length) return null;
  return (
    <button
      type="button"
      className="cd-preview-button"
      onClick={() => onPreview(lessons[0].id)}
    >
      <PlayCircle aria-hidden="true" />
      <span>
        <strong>Watch {plural(lessons.length, "free lesson")}</strong>
        <small>{lessons[0].title}</small>
      </span>
      <span className="cd-preview-tag">Free</span>
    </button>
  );
}

// What the price buys, in the order learners ask about it.
function purchaseIncludes(course) {
  return [
    {
      icon: Layers3,
      label:
        course.totalLessons > 0
          ? plural(course.totalLessons, "recorded lesson")
          : "Recorded video lessons",
    },
    course.totalDurationSeconds > 0 && {
      icon: Clock3,
      label: `${course.durationLabel} of video in total`,
    },
    { icon: InfinityIcon, label: "Access with no fixed expiry" },
    {
      icon: MonitorSmartphone,
      label: "Learn on phone, tablet or computer",
    },
    { icon: Award, label: "Certificate of completion" },
  ].filter(Boolean);
}

export function EnrollCard({
  enrolled,
  course,
  trailerSource,
  freeLessons,
  onPreview,
  previewOpen = false,
}) {
  const saving = savingPercent(course.price);
  const paid = course.price.current > 0;
  const includes = purchaseIncludes(course);
  const compact = useCompactCard();
  const introduction = useRef(null);

  return (
    <aside className="cd-sidebar" aria-label="Course enrollment and details">
      <div className="cd-card" data-compact={compact || undefined}>
        <div
          className="cd-collapse cd-card-title"
          data-open={compact || undefined}
          aria-hidden="true"
        >
          <div>
            <p className="cd-card-heading">{course.title}</p>
          </div>
        </div>
        <div
          className="cd-collapse cd-card-media-wrap"
          data-open={!compact || undefined}
          inert={compact || undefined}
        >
          <div>
            <section
              id="course-preview"
              className="cd-card-media"
              aria-labelledby="preview-heading"
              tabIndex={-1}
            >
              {trailerSource ? (
                <>
                  <div className="cd-video-stage">
                    <CourseVideo
                      src={trailerSource}
                      poster={course.thumbnail}
                      title={`${course.title} - introduction`}
                      showTitle={false}
                      loadOnPlay
                      playerRef={introduction}
                      onPlay={() => {
                        // It was still loading when the card collapsed or a
                        // free lesson opened, so it must not start now.
                        if (compact || previewOpen)
                          introduction.current?.pause();
                      }}
                    />
                  </div>
                  <div className="cd-media-caption">
                    <PlayCircle aria-hidden="true" />
                    <div>
                      <h2 id="preview-heading">Watch the introduction</h2>
                      {!enrolled && <p>Free. No account needed.</p>}
                    </div>
                  </div>
                  {!enrolled && (
                    <FreeLessonsButton
                      lessons={freeLessons}
                      onPreview={onPreview}
                    />
                  )}
                </>
              ) : (
                <>
                  <div className="cd-card-cover">
                    {course.thumbnail && (
                      <img
                        src={course.thumbnail}
                        alt=""
                        decoding="async"
                        onError={(event) => {
                          event.currentTarget.hidden = true;
                        }}
                      />
                    )}
                    <span className="cd-card-cover-title" aria-hidden="true">
                      {course.title}
                    </span>
                  </div>
                  {!enrolled && freeLessons.length ? (
                    <>
                      <div className="cd-media-caption">
                        <PlayCircle aria-hidden="true" />
                        <div>
                          <h2 id="preview-heading">Free preview lessons</h2>
                          <p>Watch them before you enroll.</p>
                        </div>
                      </div>
                      <FreeLessonsButton
                        lessons={freeLessons}
                        onPreview={onPreview}
                      />
                    </>
                  ) : (
                    <div className="cd-media-caption">
                      <VideoOff aria-hidden="true" />
                      <div>
                        <h2 id="preview-heading">No introduction video yet</h2>
                        <p>
                          <a href="#course-curriculum">
                            See the full lesson outline
                          </a>
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        </div>

        <div className="cd-card-buy" id="course-enrollment" tabIndex={-1}>
          {!enrolled && (
            <>
              <div className="cd-price">
                <CoursePrice price={course.price} size="large" />
                {saving > 0 && <span className="cd-save">Save {saving}%</span>}
              </div>
              {paid && (
                <p className="cd-price-terms">
                  <span>
                    <Check aria-hidden="true" />
                    One-time payment
                  </span>
                  <span>
                    <Check aria-hidden="true" />
                    No monthly subscription
                  </span>
                </p>
              )}
            </>
          )}
          <CourseEnrollment course={course} />
          {!enrolled && (
            <ul className="cd-assurance">
              {paid && (
                <li>
                  <ShieldCheck aria-hidden="true" />
                  Secure payment via Razorpay
                </li>
              )}
              <li>
                <MessageCircle aria-hidden="true" />
                <span>
                  Have questions before enrolling?{" "}
                  <a
                    href={whatsappHelpLink(course)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Chat on WhatsApp
                    <span className="sr-only"> (opens WhatsApp)</span>
                  </a>
                </span>
              </li>
            </ul>
          )}
        </div>

        <div className="cd-card-includes">
          <h3>This course includes</h3>
          <ul>
            {includes.map(({ icon: Icon, label }) => (
              <li key={label}>
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </li>
            ))}
          </ul>
          <p>
            Downloadable materials are available on lessons where your
            instructor provides them.
          </p>
          <p className="cd-purchase-terms">
            {enrolled ? "Review our " : "Before enrolling, review our "}
            <Link to="/course-policy">course access and refund policy</Link>.
          </p>
        </div>
      </div>
    </aside>
  );
}

/* ---------- Section navigation with scroll spy ---------- */

export function SectionNav({ sections }) {
  const [active, setActive] = useState(sections[0]?.id);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = sections[0]?.id;
      for (const { id } of sections) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= 160) current = id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [sections]);
  return (
    <nav className="cd-section-nav" aria-label="Course sections">
      {sections.map((section) => (
        <a
          key={section.id}
          href={`#${section.id}`}
          aria-current={active === section.id ? "true" : undefined}
        >
          {section.label}
        </a>
      ))}
    </nav>
  );
}

/* ---------- Learning outcomes ---------- */

export function Outcomes({ outcomes: all }) {
  const [showAll, setShowAll] = useState(false);
  // A lead-in such as "By the end of this course, you will be able to:" is text, not an outcome.
  const { lead, items: outcomes } = splitOutcomes(all);
  const visible = showAll ? outcomes : outcomes.slice(0, OUTCOME_PREVIEW);
  const hidden = outcomes.length - OUTCOME_PREVIEW;
  return (
    <div className="cd-outcomes">
      {lead.map((text, index) => (
        <p key={index} className="cd-outcomes-lead">
          {text}
        </p>
      ))}
      <ul>
        {visible.map((outcome, index) => (
          <li key={index}>
            <span>
              <Check aria-hidden="true" />
            </span>
            {outcome}
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          className="cd-text-button"
          aria-expanded={showAll}
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll ? "Show fewer" : `Show all ${outcomes.length} outcomes`}
          <ChevronDown
            size={16}
            className={showAll ? "rotate-180" : undefined}
            aria-hidden="true"
          />
        </button>
      )}
    </div>
  );
}

/* ---------- Is this course right for you? ---------- */

export function CourseFit({ course, enrolled, requirements }) {
  const audience = course.audience
    .map((item) => String(item ?? "").trim())
    .filter(Boolean);
  if (!audience.length && !requirements.length) return null;
  const facts = [
    course.level !== "Not specified" && { label: "Level", value: course.level },
    course.language !== "Not specified" && {
      label: "Language",
      value: course.language,
    },
    { label: "Format", value: "Recorded, self-paced" },
  ].filter(Boolean);
  return (
    <section
      id="course-fit"
      className="cd-section cd-fit"
      aria-labelledby="fit-heading"
    >
      <p className="cd-eyebrow">
        {enrolled ? "Course requirements" : "Before you enroll"}
      </p>
      <h2 id="fit-heading">Is This Course Right for You?</h2>
      <dl className="cd-fit-facts">
        {facts.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="cd-fit-grid">
        {audience.length > 0 && (
          <div className="cd-fit-card cd-fit-card--for">
            <h3>
              <Users aria-hidden="true" />
              This course is for you if you are
            </h3>
            <ul>
              {audience.map((item, index) => (
                <li key={index}>
                  <CircleCheck aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {requirements.length > 0 && (
          <div className="cd-fit-card">
            <h3>
              <BookOpen aria-hidden="true" />
              What you need to begin
            </h3>
            <ul>
              {requirements.map((item, index) => (
                <li key={index}>
                  <Check aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------- Certificate ---------- */

export function CourseCertificateSection() {
  return (
    <section
      id="course-certificate"
      className="cd-section cd-certificate"
      aria-labelledby="certificate-heading"
    >
      <p className="cd-eyebrow">Certificate of completion</p>
      <h2 id="certificate-heading">Earn a certificate when you finish</h2>
      <div className="cd-certificate-body">
        <div className="cd-certificate-copy">
          <p className="cd-description">
            Complete every lesson in this course to create your certificate,
            with your name, the course title and your instructor.
          </p>
          <CertificateBenefits compact />
        </div>
        <CertificateSampleStage compact />
      </div>
      <CertificateNote />
    </section>
  );
}

/* ---------- Instructor ---------- */

export function InstructorSection({ instructor }) {
  const profile = instructorProfileUrl(instructor);
  const credentials = [
    instructor.experienceYears > 0 && {
      icon: BriefcaseBusiness,
      label: `${plural(instructor.experienceYears, "year")} of teaching experience`,
    },
    instructor.languages?.length > 0 && {
      icon: Languages,
      label: `Teaches in ${instructor.languages.join(", ")}`,
    },
  ].filter(Boolean);
  return (
    <section
      id="course-instructor"
      className="cd-section"
      aria-labelledby="instructor-heading"
    >
      <p className="cd-eyebrow">Learn with guidance</p>
      <h2 id="instructor-heading">Meet your instructor</h2>
      <div className="cd-instructor-card">
        <div className="cd-instructor-head">
          <div className="cd-instructor-photo">
            <ProfileAvatar
              name={instructor.name}
              src={instructor.avatar}
              size={104}
            />
          </div>
          <div>
            <h3>{instructor.name}</h3>
            {instructor.title && instructor.title !== "Instructor" && (
              <p className="cd-instructor-role">{instructor.title}</p>
            )}
            {credentials.length > 0 && (
              <ul className="cd-instructor-credentials">
                {credentials.map(({ icon: Icon, label }) => (
                  <li key={label}>
                    <Icon aria-hidden="true" />
                    {label}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {instructor.bio && (
          <CourseDescription
            key={instructor.id || instructor.name}
            text={instructor.bio}
            format="instructorBio"
          />
        )}
        <div className="cd-instructor-actions">
          {profile && (
            <Link className="cw-button cd-instructor-profile" to={profile}>
              View instructor profile
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          )}
          <SocialLinks
            name={instructor.name}
            links={instructor.socialLinks}
            variant="compact"
            className="cd-instructor-social"
          />
        </div>
      </div>
    </section>
  );
}

/* ---------- FAQ ---------- */

export function CourseFaq({ course, enrolled, freeLessons, requirements }) {
  const items = courseFaqs(course, {
    enrolled,
    freeLessons: freeLessons.length,
    requirements,
  });
  return (
    <section
      id="course-faq"
      className="cd-section"
      aria-labelledby="faq-heading"
    >
      <p className="cd-eyebrow">Good to know</p>
      <h2 id="faq-heading">Frequently asked questions</h2>
      <div className="cd-faq">
        {items.map((item) => (
          <details key={item.question}>
            <summary>
              {item.question}
              <ChevronDown aria-hidden="true" />
            </summary>
            <p>
              {item.answer}
              {item.whatsapp && (
                <>
                  {" "}
                  <a
                    href={whatsappHelpLink(course)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Chat on WhatsApp
                  </a>
                  .
                </>
              )}
              {item.link && (
                <>
                  {" "}
                  <Link to={item.link.to}>{item.link.label}</Link>.
                </>
              )}
            </p>
          </details>
        ))}
      </div>
      <p className="cd-faq-more">
        Still have a question?{" "}
        <a
          href={whatsappHelpLink(course)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Chat on WhatsApp
        </a>{" "}
        or <Link to="/contact">contact our team</Link>, and we will help you
        decide.
      </p>
    </section>
  );
}

/* ---------- Mobile enroll bar ---------- */

// Hidden while a video is full screen, so it never covers the player.
function useFullscreen() {
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const update = () =>
      setFullscreen(
        Boolean(document.fullscreenElement || document.webkitFullscreenElement),
      );
    document.addEventListener("fullscreenchange", update);
    document.addEventListener("webkitfullscreenchange", update);
    return () => {
      document.removeEventListener("fullscreenchange", update);
      document.removeEventListener("webkitfullscreenchange", update);
    };
  }, []);
  return fullscreen;
}

export function MobileEnrollBar({ course, active, suspended = false }) {
  const user = useSelector((state) => state.user.user);
  const [cardInView, setCardInView] = useState(true);
  const fullscreen = useFullscreen();
  const owner =
    user?.role === "instructor" &&
    String(course.instructor.id) === String(user._id);
  const free = course.price.current === 0;
  const label = free ? "Enroll for free" : "Enroll Now";
  const location = useLocation();
  // Shown only once the price and button in the card have scrolled away, and
  // never over the free lesson player or a full-screen video.
  const visible = !cardInView && !suspended && !fullscreen;

  useEffect(() => {
    const card = document.getElementById("course-enrollment");
    if (!card || typeof IntersectionObserver === "undefined") {
      setCardInView(false);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setCardInView(entry.isIntersecting),
      { threshold: 0 },
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  if (owner || (course.enrollmentOpen === false && !active)) return null;
  return (
    <div
      className="cd-mobile-bar"
      data-visible={visible || undefined}
      aria-hidden={!visible || undefined}
      inert={!visible || undefined}
    >
      <div className="cd-mobile-bar-price">
        {!active && <CoursePrice price={course.price} />}
        <span>{course.title}</span>
      </div>
      {active ? (
        <Link
          className="cw-button cw-primary"
          to={`/learn/${encodeURIComponent(course.slug)}`}
        >
          Continue learning
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      ) : !user?._id ? (
        // The same sign-up step as the card's button; checkout opens after it.
        <Link
          className="cw-button cw-primary"
          to="/register"
          state={buyReturnState(
            `/courses/${encodeURIComponent(course.slug)}${location.search}`,
            course.title,
          )}
        >
          {label}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      ) : (
        <button
          type="button"
          className="cw-button cw-primary"
          onClick={() => {
            // The card shows the checkout's progress and any message.
            document
              .getElementById("course-enrollment")
              ?.scrollIntoView({ block: "start" });
            requestCourseBuy(course.id);
          }}
        >
          {label}
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
