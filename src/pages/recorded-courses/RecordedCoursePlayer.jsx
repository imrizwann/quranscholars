import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Tabs } from "@base-ui/react/tabs";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  ClipboardCheck,
  Globe2,
  GraduationCap,
  ListVideo,
  MessageCircleQuestionMark,
  LockKeyhole,
  NotebookPen,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  Signal,
} from "lucide-react";
import Brand from "@/components/branding/Brand.jsx";
import { useGetCourseAccessQuery } from "@/services/api/user/paymentApi.js";
import ProtectedLessonVideo from "@/features/recorded-courses/components/ProtectedLessonVideo.jsx";
import { CourseReviewEditor } from "@/features/recorded-courses/components/CourseReviews.jsx";
import LearningCurriculum from "@/features/recorded-courses/components/LearningCurriculum.jsx";
import LessonNotes from "@/features/recorded-courses/components/LessonNotes.jsx";
import LessonQuestions from "@/features/questions/LessonQuestions.jsx";
import SectionQuizPanel from "@/features/recorded-courses/components/SectionQuizPanel.jsx";
import LessonResources from "@/features/recorded-courses/components/LessonResources.jsx";
import CourseDescription from "@/features/recorded-courses/components/CourseDescription.jsx";
import CourseCertificate from "@/features/certificates/CourseCertificate.jsx";
import useLessonWatch from "@/features/recorded-courses/useLessonWatch.js";
import { useGetCourseProgressQuery } from "@/services/api/user/learnerApi.js";
import learnerApi from "@/services/api/user/learnerApi.js";
import { useGetLearningPlayerQuery } from "@/services/api/user/learningPlayerApi.js";
import {
  lessonResumePosition,
  orderedLearningSections,
  readLastLesson,
  saveLastLesson,
  saveLessonStudy,
} from "@/features/recorded-courses/services/lessonStudyStorage.js";
import { WorkspaceEmpty } from "@/components/lms/WorkspaceUI.jsx";
import WorkspaceAccountMenu from "@/layouts/WorkspaceAccountMenu.jsx";
import { QueryMessage } from "@/features/instructor-courses/WorkspaceParts.jsx";
import "@/layouts/workspace.css";
import "./course-learning.css";
import { instructorProfileUrl } from "@/features/profile/instructor-link.js";
import { splitOutcomes } from "@/features/recorded-courses/model/courseText.js";

function ClassroomSkeleton({ label }) {
  return (
    <div className="learning-skeleton" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div className="learning-skeleton-stage">
        <div className="learning-skeleton-line" />
        <div className="learning-skeleton-video" />
        <div className="learning-skeleton-line" />
      </div>
      <div className="learning-skeleton-content">
        {Array.from({ length: 7 }, (_, index) => (
          <div className="learning-skeleton-line" key={index} />
        ))}
      </div>
    </div>
  );
}

// Lesson first (what to do now), then the course context a learner may want to revisit.
// The Overview tab is about the lesson being watched; course information has its own tab.
function LessonOverview({ lesson, section, resources, onCourse }) {
  const described = Boolean(lesson.description || section.description);
  return (
    <div className="learning-overview">
      {lesson.description && (
        <section>
          <h2>About this lesson</h2>
          <p className="learning-description">{lesson.description}</p>
        </section>
      )}
      {resources}
      {section.description && (
        <section>
          <h2>In this section</h2>
          <p className="learning-description">{section.description}</p>
        </section>
      )}
      {!described && (
        <section className="learning-overview-empty">
          <h2>About this lesson</h2>
          <p className="learning-description">
            Watch the lesson, then use My notes to keep your own notes. The
            course description and what you’ll learn are under{" "}
            <button
              type="button"
              className="learning-inline-link"
              onClick={onCourse}
            >
              About course
            </button>
            .
          </p>
        </section>
      )}
    </div>
  );
}

function CourseAbout({ course }) {
  const outcomes = splitOutcomes(course.outcomes);
  return (
    <div className="learning-overview">
      <section>
        <h2>About this course</h2>
        <CourseDescription
          key={course.id}
          stripHeading
          text={
            course.description ||
            "Work through the lessons in order and return to any topic whenever you need to practice."
          }
          textClassName="learning-description"
          buttonClassName="cw-button mt-2"
        />
        <dl className="learning-course-facts">
          <div>
            <dt>
              <Globe2 size={16} aria-hidden="true" />
              Language
            </dt>
            <dd>{course.language}</dd>
          </div>
          <div>
            <dt>
              <Signal size={16} aria-hidden="true" />
              Level
            </dt>
            <dd>{course.level}</dd>
          </div>
          {course.totalDurationSeconds > 0 && (
            <div>
              <dt>
                <Clock3 size={16} aria-hidden="true" />
                Duration
              </dt>
              <dd>{course.durationLabel}</dd>
            </div>
          )}
        </dl>
      </section>
      {outcomes.items.length > 0 && (
        <section>
          <h2>What you’ll learn</h2>
          {outcomes.lead.map((text, index) => (
            <p key={index} className="learning-outcomes-lead">
              {text}
            </p>
          ))}
          <ul className="learning-outcomes">
            {outcomes.items.map((outcome, index) => (
              <li key={index}>
                <Check size={16} aria-hidden="true" />
                <span>{outcome}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {course.requirements.length > 0 && (
        <section>
          <h2>Before you begin</h2>
          <ul className="learning-requirements">
            {course.requirements.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </section>
      )}
      <section className="learning-instructor">
        <span className="learning-instructor-icon">
          <GraduationCap size={23} aria-hidden="true" />
        </span>
        <div>
          <span className="studio-label">Your instructor</span>
          <h2>{course.instructor.name}</h2>
          {course.instructor.bio && (
            <CourseDescription
              key={course.instructor.id || course.instructor.name}
              text={course.instructor.bio}
              format="instructorBio"
              textClassName="learning-instructor-bio"
              buttonClassName="cw-button cw-button-compact mt-2"
            />
          )}
          <Link
            to={
              instructorProfileUrl(course.instructor) ||
              `/courses/${encodeURIComponent(course.slug)}#course-instructor`
            }
          >
            View instructor
            <ChevronRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}

function LearningWorkspace({
  course,
  userId,
  lessonId,
  contentOpen,
  progressOpened = false,
}) {
  const progress = useGetCourseProgressQuery(course.id, {
    refetchOnMountOrArgChange: progressOpened ? 30 : true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  // Progress that arrived with this visit's opening request moments ago is already fresh.
  const [seeded] = useState(() =>
    progressOpened &&
    progress.currentData &&
    Date.now() - (progress.fulfilledTimeStamp || 0) < 30_000
      ? {
          data: progress.currentData,
          fulfilledTimeStamp: progress.fulfilledTimeStamp,
        }
      : null,
  );
  const [restored, setRestored] = useState(seeded);
  const refresh = progress.refetch;
  useEffect(() => {
    if (seeded) return undefined;
    let active = true;
    // RTK deduplicates this with the mount request. Await its result rather than
    // briefly accepting a cached result before the subscription starts fetching.
    refresh().then((result) => {
      if (active) setRestored(result);
    });
    return () => {
      active = false;
    };
  }, [refresh, seeded]);
  // The protected player reads its starting position when mounted. Wait for the
  // fresh account response, including when an older RTK result is cached. Later
  // background refreshes must not remount or seek a player already in use.
  if (!restored)
    return <ClassroomSkeleton label="Restoring your lesson and progress" />;
  const current =
    (progress.fulfilledTimeStamp || 0) >= (restored.fulfilledTimeStamp || 0)
      ? progress
      : { ...progress, currentData: restored.data, error: restored.error };
  return (
    <LearningWorkspaceBody
      course={course}
      userId={userId}
      lessonId={lessonId}
      progress={current}
      contentOpen={contentOpen}
    />
  );
}

function LearningWorkspaceBody({
  course,
  userId,
  lessonId,
  progress,
  contentOpen,
}) {
  const sections = useMemo(
    () => orderedLearningSections(course.sections),
    [course.sections],
  );
  const lessons = useMemo(
    () => sections.flatMap((section) => section.lessons),
    [sections],
  );
  const [lastLesson] = useState(() =>
    !progress.error && progress.currentData
      ? progress.currentData.continueLessonId ||
        progress.currentData.lastLessonId
      : readLastLesson(userId, course.id, lessons),
  );
  const lesson = lessonId
    ? lessons.find((item) => item.id === lessonId)
    : lessons.find((item) => item.id === lastLesson) || lessons[0];
  const [finished, setFinished] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab") || "overview";
  const tab =
    ["overview", "notes", "questions", "course", "reviews", "quiz"].includes(
      requestedTab,
    ) && !(requestedTab === "reviews" && course.canManage)
      ? requestedTab
      : "overview";
  const setTab = useCallback(
    (value) =>
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (value === "overview") next.delete("tab");
          else next.set("tab", value);
          return next;
        },
        { replace: true },
      ),
    [setSearchParams],
  );
  // URL tab changes must not restart the lesson's playback/progress effect.
  const changeTab = useRef(setTab);
  changeTab.current = setTab;
  const [quizSectionId, setQuizSectionId] = useState(null);
  const details = useRef(null);
  const heading = useRef(null);
  const lastViewed = useRef(lesson?.id);
  const playback = useRef({ lessonId: lesson?.id, time: 0, saved: 0 });
  const section = sections.find((item) => item.id === lesson?.sectionId);
  const index = lessons.findIndex((item) => item.id === lesson?.id);
  const previous = lessons[index - 1],
    next = lessons[index + 1];
  const startTime = lessonResumePosition(
    userId,
    course.id,
    lesson?.id,
    progress.error ? undefined : progress.currentData,
  );
  const resume = useRef(startTime);
  resume.current = startTime;
  const activeLessonId = lesson?.id;
  const activeLessonTitle = lesson?.title;
  const learningState = !progress.error ? progress.currentData : undefined;
  const sectionProgress = learningState?.sections.find(
    (item) => item.sectionId === section?.id,
  );
  const quizTarget = learningState?.sections.find(
    (item) => item.sectionId === (quizSectionId || section?.id),
  );
  useEffect(() => {
    if (tab === "quiz" && !quizTarget?.quiz?.unlocked) setTab("overview");
  }, [tab, quizTarget?.quiz?.unlocked, setTab]);
  useEffect(() => {
    if (tab !== "reviews") return;
    const frame = requestAnimationFrame(() => {
      details.current?.scrollIntoView({
        behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)")
          ?.matches
          ? "instant"
          : "smooth",
        block: "start",
      });
      details.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [tab]);
  const watch = useLessonWatch({
    courseId: course.id,
    sectionId: lesson?.sectionId,
    lessonId: lesson?.id,
  });
  const { update: updateWatch, pause: pauseWatch } = watch;
  const lessonCompleted =
    watch.status === "complete" ||
    learningState?.lessons?.find((item) => item.lessonId === lesson?.id)
      ?.completed === true;
  useEffect(() => {
    if (!activeLessonId) return;
    saveLastLesson(userId, course.id, activeLessonId);
    setFinished(false);
    if (lastViewed.current !== activeLessonId) changeTab.current("overview");
    setQuizSectionId(null);
    const time = resume.current;
    playback.current = { lessonId: activeLessonId, time, saved: time };
    if (lastViewed.current !== activeLessonId)
      heading.current?.focus({ preventScroll: true });
    lastViewed.current = activeLessonId;
  }, [activeLessonId, userId, course.id]);
  useEffect(() => {
    if (!activeLessonTitle) return;
    const title = document.title;
    document.title = `${activeLessonTitle} · ${course.title} | DarsLearn`;
    return () => {
      document.title = title;
    };
  }, [activeLessonTitle, course.title]);
  const remember = useCallback(
    ({ currentTime }) => {
      if (
        playback.current.lessonId !== lesson?.id ||
        !Number.isFinite(currentTime)
      )
        return;
      playback.current.time = currentTime;
      updateWatch({ currentTime });
      if (Math.abs(currentTime - playback.current.saved) >= 15) {
        saveLessonStudy(userId, course.id, lesson?.id, {
          position: currentTime,
        });
        playback.current.saved = currentTime;
      }
    },
    [userId, course.id, lesson?.id, updateWatch],
  );
  const flush = useCallback(() => {
    if (playback.current.lessonId === lesson?.id)
      saveLessonStudy(userId, course.id, lesson?.id, {
        position: playback.current.time,
      });
  }, [userId, course.id, lesson?.id]);
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const position = playback.current;
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
      saveLessonStudy(userId, course.id, lesson?.id, {
        position: position.time,
      });
    };
  }, [flush, userId, course.id, lesson?.id]);
  const end = useCallback(
    (data) => {
      pauseWatch(data);
      playback.current.time = 0;
      flush();
      setFinished(true);
    },
    [flush, pauseWatch],
  );
  function openQuiz(sectionId) {
    document.querySelector(".learning-video video")?.pause();
    setQuizSectionId(sectionId);
    setTab("quiz");
    requestAnimationFrame(() => {
      details.current?.scrollIntoView({ behavior: "instant", block: "start" });
      details.current?.focus({ preventScroll: true });
    });
  }
  if (!lesson)
    return (
      <WorkspaceEmpty
        icon={BookOpen}
        title={lessonId ? "Lesson not found" : "Lessons are being prepared"}
        description={
          lessonId
            ? "This lesson may have moved. Return to the course to find the current lessons."
            : "Your course lessons will appear here when they are available."
        }
        to={
          lessonId
            ? `/learn/${encodeURIComponent(course.slug)}`
            : `/courses/${encodeURIComponent(course.slug)}`
        }
        action={lessonId ? "Open course" : "View course details"}
      />
    );
  return (
    <>
      <div className={`learning-grid${contentOpen ? "" : " learning-focus"}`}>
        <section
          className="learning-stage"
          aria-labelledby="learning-lesson-title"
        >
          <div className="learning-video">
            <ProtectedLessonVideo
              key={`${course.id}/${lesson.id}`}
              target={{
                courseId: course.id,
                sectionId: lesson.sectionId,
                lessonId: lesson.id,
              }}
              title={lesson.title}
              poster={course.thumbnail}
              startTime={startTime}
              onPlaybackProgress={remember}
              onPlaybackPlay={watch.play}
              onPlaybackPause={(data) => {
                flush();
                watch.pause(data);
              }}
              onPlaybackSeeking={watch.seeking}
              onPlaybackSeek={watch.seek}
              onEnded={end}
            />
          </div>
          <div className="learning-lesson-heading">
            <p className="learning-lesson-section">
              <span className="learning-lesson-section-number">
                Section {sections.indexOf(section) + 1}
              </span>
              {section.title}
            </p>
            <h2 id="learning-lesson-title" tabIndex={-1} ref={heading}>
              {lesson.title}
            </h2>
            <div className="learning-lesson-meta">
              <span>
                <ListVideo size={15} aria-hidden="true" />
                Lesson {index + 1} of {lessons.length}
              </span>
              {lesson.durationSeconds > 0 && (
                <span>
                  <Clock3 size={15} aria-hidden="true" />
                  {lesson.durationLabel}
                </span>
              )}
              {lessonCompleted && (
                <span className="learning-lesson-done">
                  <Check size={15} strokeWidth={2.5} aria-hidden="true" />
                  Completed
                </span>
              )}
            </div>
          </div>
          <nav
            className="learning-lesson-navigation"
            aria-label="Lesson navigation"
          >
            {previous ? (
              <Link
                className="learning-step learning-step-previous"
                aria-label={`Previous lesson: ${previous.title}`}
                to={`/learn/${encodeURIComponent(course.slug)}/${encodeURIComponent(previous.id)}`}
              >
                <ArrowLeft size={18} aria-hidden="true" />
                <span>
                  <small>Previous</small>
                  <strong>{previous.title}</strong>
                </span>
              </Link>
            ) : (
              <span className="learning-first-lesson">
                This is the first lesson
              </span>
            )}
            {next ? (
              <Link
                className="learning-step learning-step-next"
                aria-label={`Next lesson: ${next.title}`}
                to={`/learn/${encodeURIComponent(course.slug)}/${encodeURIComponent(next.id)}`}
              >
                <span>
                  <small>Up next</small>
                  <strong>{next.title}</strong>
                </span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            ) : (
              <Link
                className="learning-step learning-step-next"
                to="/dashboard/learning"
              >
                <span>
                  <small>Last lesson</small>
                  <strong>Back to My learning</strong>
                </span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            )}
          </nav>
          <p className="learning-save-status" role="status" aria-live="polite">
            {watch.status === "error"
              ? "Progress has not synced. Retry to save it."
              : watch.status === "complete"
                ? "Lesson complete. Your progress is saved."
                : "Your progress saves automatically."}
          </p>
          {finished && (
            <div className="learning-finished" role="status">
              <Check size={18} aria-hidden="true" />
              <p>
                {next
                  ? "You’ve reached the end of this lesson. Continue when you’re ready."
                  : "You’ve reached the end of the final lesson. You can revisit any lesson to keep practicing."}
              </p>
            </div>
          )}
          {learningState?.completed && !course.canManage && (
            <CourseCertificate courseId={course.id} />
          )}
          {sectionProgress?.quiz?.unlocked && (
            <div className="learning-section-checkpoint">
              <ClipboardCheck size={20} aria-hidden="true" />
              <div>
                <strong>Section complete</strong>
                <p>
                  {sectionProgress.quiz.passed
                    ? "You’ve also passed this section’s optional quiz."
                    : "Check your understanding with an optional quiz. Your lesson progress is complete."}
                </p>
              </div>
              <button
                type="button"
                className="cw-button"
                onClick={() => openQuiz(section.id)}
              >
                {sectionProgress.quiz.passed
                  ? "Review quiz"
                  : "Take optional quiz"}
              </button>
            </div>
          )}
          {(watch.status === "error" || progress.error) && (
            <div className="learning-progress-error" role="alert">
              <p>
                {watch.error ||
                  "We could not load your saved progress. You can still watch this lesson."}
              </p>
              <button
                type="button"
                className="cw-button"
                onClick={() => {
                  watch.retry();
                  progress.refetch();
                }}
              >
                Retry progress
              </button>
            </div>
          )}
        </section>
        <aside
          id="learning-course-content"
          className="learning-curriculum"
          aria-labelledby="learning-content-title"
          hidden={!contentOpen}
        >
          <LearningCurriculum
            course={course}
            sections={sections}
            lesson={lesson}
            lessons={lessons}
            learningState={learningState}
            progressLoading={progress.isLoading}
            onQuiz={openQuiz}
          />
        </aside>
        <section
          className="learning-details"
          aria-label="Lesson information and notes"
          ref={details}
          tabIndex={-1}
        >
          <Tabs.Root value={tab} onValueChange={setTab}>
            <Tabs.List className="learning-tabs" aria-label="Lesson tools">
              <Tabs.Tab value="overview">
                <BookOpen size={16} aria-hidden="true" />
                Overview
              </Tabs.Tab>
              <Tabs.Tab value="notes">
                <NotebookPen size={16} aria-hidden="true" />
                My notes
              </Tabs.Tab>
              <Tabs.Tab value="questions">
                <MessageCircleQuestionMark size={16} aria-hidden="true" />
                Questions
              </Tabs.Tab>
              <Tabs.Tab value="course">
                <GraduationCap size={16} aria-hidden="true" />
                <span className="learning-tab-full">About course</span>
                <span className="learning-tab-short">Course</span>
              </Tabs.Tab>
              {!course.canManage && (
                <Tabs.Tab value="reviews">
                  <MessageSquare size={16} aria-hidden="true" />
                  Reviews
                </Tabs.Tab>
              )}
              {quizTarget?.quiz && (
                <Tabs.Tab
                  value="quiz"
                  disabled={!quizTarget.quiz.unlocked}
                  title={
                    quizTarget.quiz.unlocked
                      ? "Optional knowledge check"
                      : "Complete this section’s lessons to unlock"
                  }
                >
                  <ClipboardCheck size={16} aria-hidden="true" />
                  <span className="learning-tab-full">Quiz (optional)</span>
                  <span className="learning-tab-short">Quiz</span>
                </Tabs.Tab>
              )}
            </Tabs.List>
            <Tabs.Panel value="overview">
              <LessonOverview
                lesson={lesson}
                section={section}
                onCourse={() => setTab("course")}
                resources={
                  <LessonResources
                    key={lesson.id}
                    target={{
                      courseId: course.id,
                      sectionId: lesson.sectionId,
                      lessonId: lesson.id,
                    }}
                  />
                }
              />
            </Tabs.Panel>
            <Tabs.Panel value="questions">
              <LessonQuestions
                key={`${userId}/${course.id}/${lesson.id}`}
                userId={userId}
                courseId={course.id}
                lesson={lesson}
                owner={course.canManage}
              />
            </Tabs.Panel>
            <Tabs.Panel value="course">
              <CourseAbout course={course} />
            </Tabs.Panel>
            {!course.canManage && (
              <Tabs.Panel value="reviews">
                <CourseReviewEditor key={course.id} courseId={course.id} />
              </Tabs.Panel>
            )}
            <Tabs.Panel value="notes" keepMounted>
              <LessonNotes
                key={`${userId}/${course.id}/${lesson.id}`}
                userId={userId}
                courseId={course.id}
                lesson={lesson}
                active={tab === "notes"}
                getTime={() => playback.current.time}
              />
            </Tabs.Panel>
            {quizTarget?.quiz?.unlocked && (
              <Tabs.Panel value="quiz">
                <SectionQuizPanel
                  key={quizTarget.sectionId}
                  courseId={course.id}
                  sectionId={quizTarget.sectionId}
                  onDone={() => setTab("overview")}
                />
              </Tabs.Panel>
            )}
          </Tabs.Root>
        </section>
      </div>
      <footer className="learning-footer">
        <p>Your playback position and personal notes sync with your account.</p>
        <Link to="/contact">
          <CircleHelp size={16} aria-hidden="true" />
          Get help with this course
        </Link>
      </footer>
    </>
  );
}

export default function RecordedCoursePlayer() {
  const { courseSlug, lessonId } = useParams();
  const user = useSelector((state) => state.user.user);
  // One request loads the course, access, progress and the opening lesson's playback into the
  // caches below; their own queries then read them, and still refresh on focus and reconnect.
  const [openingLesson] = useState(lessonId);
  const opening = useGetLearningPlayerQuery({
    slug: courseSlug,
    lessonId: openingLesson,
  });
  const openingDone = !opening.isUninitialized && !opening.isFetching;
  // Only data this visit's opening request delivered skips the usual refresh on mount.
  const opened = opening.currentData;
  const query = learnerApi.endpoints.getLearningCourse.useQuery(courseSlug, {
    skip: !openingDone,
    refetchOnMountOrArgChange: opened?.course ? 30 : true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const course = query.currentData;
  const access = useGetCourseAccessQuery(course?.id, {
    skip: !course?.id,
    refetchOnMountOrArgChange: opened?.access ? 30 : true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
    pollingInterval: 60_000,
    skipPollingIfUnfocused: true,
  });
  const owner = course?.canManage === true;
  const allowed =
    !access.error && (access.currentData?.canAccessCourse === true || owner);
  const pending =
    (!query.error && !course) ||
    (course && !access.currentData && !access.error);
  const [contentOpen, setContentOpen] = useState(true);
  return (
    <div className="learning-room">
      <a href="#learning-main" className="workspace-skip-link">
        Skip to lesson
      </a>
      {/* Player top bar: course identity and the content toggle live here so the video starts right below it. */}
      <header className="learning-topbar">
        <div className="learning-topbar-start">
          <Link
            to="/dashboard/learning"
            className="learning-back"
            aria-label="Back to My learning"
            title="Back to My learning"
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <Link className="learning-brand" to="/" aria-label="DarsLearn home">
            <Brand />
          </Link>
          {course && (
            <>
              <span className="learning-topbar-divider" aria-hidden="true" />
              <div className="learning-topbar-title">
                <h1>{course.title}</h1>
                <p>{course.instructor.name}</p>
              </div>
            </>
          )}
        </div>
        <div className="learning-topbar-end">
          {course && allowed && (
            <button
              type="button"
              className="learning-content-toggle"
              onClick={() => {
                if (!window.matchMedia("(max-width: 1000px)").matches) {
                  setContentOpen((value) => !value);
                  return;
                }
                setContentOpen(true);
                const smooth = !window.matchMedia(
                  "(prefers-reduced-motion: reduce)",
                ).matches;
                requestAnimationFrame(() =>
                  document
                    .getElementById("learning-course-content")
                    ?.scrollIntoView({
                      behavior: smooth ? "smooth" : "auto",
                      block: "start",
                    }),
                );
              }}
              aria-expanded={contentOpen}
              aria-controls="learning-course-content"
              title={
                contentOpen ? "Hide course content" : "Show course content"
              }
            >
              {contentOpen ? (
                <PanelRightClose size={18} aria-hidden="true" />
              ) : (
                <PanelRightOpen size={18} aria-hidden="true" />
              )}
              <span>Course content</span>
            </button>
          )}
          <WorkspaceAccountMenu
            type={
              user?.role === "instructor"
                ? "instructor"
                : user?.role === "admin"
                  ? "admin"
                  : "student"
            }
          />
        </div>
      </header>
      <main id="learning-main" className="learning-main" tabIndex={-1}>
        {pending ? (
          <ClassroomSkeleton
            label={course ? "Checking course access" : "Loading your classroom"}
          />
        ) : query.error ? (
          <div className="learning-page-state">
            <QueryMessage
              query={{ error: query.error, refresh: query.refetch }}
            />
            <Link className="cw-button" to="/dashboard/learning">
              Return to My learning
            </Link>
          </div>
        ) : access.error ? (
          <div className="learning-page-state">
            <QueryMessage
              query={{ error: access.error, refresh: access.refetch }}
            />
            <Link className="cw-button" to="/dashboard/learning">
              Return to My learning
            </Link>
          </div>
        ) : course && !allowed ? (
          <WorkspaceEmpty
            icon={LockKeyhole}
            title="Course access required"
            description="Enroll in this course to watch its lessons. You can review the course outline and watch the free previews before joining."
            to={`/courses/${encodeURIComponent(course.slug)}`}
            action="View course details"
          />
        ) : course && allowed ? (
          <LearningWorkspace
            key={`${user?._id}/${course.id}`}
            course={course}
            userId={user?._id}
            lessonId={lessonId}
            contentOpen={contentOpen}
            progressOpened={Boolean(opened?.progress)}
          />
        ) : (
          <WorkspaceEmpty
            title="Course not found"
            description="This course may have moved or is no longer available."
            to="/dashboard/learning"
            action="My learning"
          />
        )}
      </main>
    </div>
  );
}
