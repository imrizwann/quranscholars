import { useGetPreviewPlaybackQuery } from "../services/recordedCoursesRepository.js";
import SecureLessonVideo from "./SecureLessonVideo.jsx";
import { PLAYBACK_GRANT_OPTIONS } from "@/lib/lesson-playback.js";

// A free preview lesson, open to every visitor. The grant works only while the
// instructor keeps the lesson as a free preview.
export default function PreviewLessonVideo({ slug, lessonId, ...props }) {
  return (
    <PreviewVideo
      key={`${slug}/${lessonId}`}
      slug={slug}
      lessonId={lessonId}
      {...props}
    />
  );
}

function PreviewVideo({ slug, lessonId, ...props }) {
  const query = useGetPreviewPlaybackQuery(
    { slug, lessonId },
    PLAYBACK_GRANT_OPTIONS,
  );
  return (
    <SecureLessonVideo
      query={query}
      deniedTitle="Preview unavailable"
      {...props}
    />
  );
}
