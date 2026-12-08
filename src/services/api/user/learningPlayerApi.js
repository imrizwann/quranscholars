import learnerApi, { learningCourseResponse } from "./learnerApi.js";
import paymentApi from "./paymentApi.js";
import instructorCoursesApi from "../instructor/recordedCoursesApi.js";

const HOLD_MS = 30_000;
const isPlayback = (data) =>
  typeof data?.playbackUrl === "string" &&
  typeof data?.playbackToken === "string" &&
  typeof data?.expiresAt === "string";

// The learning page's opening data in one request. Each part is written into the cache of
// the query that normally loads it, so the page and the player work exactly as before,
// only without waiting for four requests in a row. A missing part is simply not cached,
// and its own query then loads it as usual.
const learningPlayerApi = learnerApi.injectEndpoints({
  endpoints: (builder) => ({
    getLearningPlayer: builder.query({
      query: ({ slug, lessonId }) => ({
        url: `/api/learner/courses/by-slug/${encodeURIComponent(slug)}/player`,
        params: lessonId ? { lessonId } : undefined,
        timeout: 15_000,
      }),
      transformResponse: (response) => {
        if (response?.success !== true || !response.data?.course)
          throw new Error("Invalid learning page response");
        // Normalized here, so a malformed course fails this request and the page falls
        // back to its own queries, instead of throwing later where nothing catches it.
        return {
          ...response.data,
          course: learningCourseResponse({
            success: true,
            data: response.data.course,
          }),
        };
      },
      async onQueryStarted({ slug }, { dispatch, queryFulfilled }) {
        let data;
        try {
          ({ data } = await queryFulfilled);
        } catch {
          return;
        }
        // These APIs keep no unused data, so each filled entry is held briefly until the
        // page's own query subscribes to it. Holding cached data does not request it again.
        const fill = (api, endpoint, arg, value) => {
          dispatch(api.util.upsertQueryData(endpoint, arg, value));
          const hold = dispatch(api.endpoints[endpoint].initiate(arg));
          setTimeout(() => hold.unsubscribe(), HOLD_MS);
        };
        const { course } = data;
        fill(learnerApi, "getLearningCourse", slug, course);
        if (data.access)
          fill(paymentApi, "getCourseAccess", course.id, data.access);
        if (data.progress)
          fill(learnerApi, "getCourseProgress", course.id, data.progress);
        if (data.playback?.target && isPlayback(data.playback)) {
          const { target, ...playback } = data.playback;
          fill(
            instructorCoursesApi,
            "getLessonPlayback",
            {
              courseId: target.courseId,
              sectionId: target.sectionId,
              lessonId: target.lessonId,
            },
            playback,
          );
        }
      },
      keepUnusedDataFor: 0,
    }),
  }),
});

export const { useGetLearningPlayerQuery } = learningPlayerApi;
