import instructorCoursesApi from "@/services/api/instructor/recordedCoursesApi.js";
import SecureLessonVideo from "./SecureLessonVideo.jsx";
import { PLAYBACK_GRANT_OPTIONS } from "@/lib/lesson-playback.js";

export default function ProtectedLessonVideo(props) {
  const { courseId, sectionId, lessonId } = props.target;
  return (
    <LessonVideo key={`${courseId}/${sectionId}/${lessonId}`} {...props} />
  );
}

// An enrolled learner's or the instructor's own lesson.
function LessonVideo({ target, ...props }) {
  const query = instructorCoursesApi.endpoints.getLessonPlayback.useQuery(
    target,
    PLAYBACK_GRANT_OPTIONS,
  );
  return <SecureLessonVideo query={query} {...props} />;
}
