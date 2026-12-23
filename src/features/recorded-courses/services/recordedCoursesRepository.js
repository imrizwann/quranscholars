import courseApi from "@/services/api/courses/courses.api.js";
import {
  buildRecordedCourseQuery,
  normalizeRecordedCourseList,
  normalizeRecordedCourseDetail,
} from "./recordedCourseContract.js";
import { takePrefetchedCourse } from "./coursePrefetch.js";

// Public retrievals only. Legacy course endpoints remain available to admissions.
const recordedCoursesApi = courseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCoursePolicy: builder.query({
      query: () => "/api/public/course-policy",
      transformResponse: (response) => {
        const data = response?.data;
        if (
          typeof data?.version !== "string" ||
          typeof data?.effectiveDate !== "string" ||
          !Array.isArray(data?.sections) ||
          data.sections.some(
            (section) =>
              typeof section.id !== "string" ||
              typeof section.title !== "string" ||
              !Array.isArray(section.paragraphs) ||
              section.paragraphs.some((text) => typeof text !== "string"),
          )
        )
          throw new Error("Invalid course policy response");
        return data;
      },
      keepUnusedDataFor: 300,
    }),
    getRecordedCourses: builder.query({
      extraOptions: { retryTransientRead: true },
      query: (args = {}) => ({
        url: "/api/public/recorded-courses",
        params: buildRecordedCourseQuery(args),
      }),
      transformResponse: normalizeRecordedCourseList,
      providesTags: ["Courses"],
      keepUnusedDataFor: 60,
    }),
    getRecordedCourseBySlug: builder.query({
      extraOptions: { retryTransientRead: true },
      async queryFn(slug, _api, _extraOptions, baseQuery) {
        const early = await takePrefetchedCourse(slug);
        if (early) {
          try {
            return { data: normalizeRecordedCourseDetail(early) };
          } catch {
            // An unexpected early answer: ask the API in the usual way.
          }
        }
        const result = await baseQuery(
          `/api/public/recorded-courses/${encodeURIComponent(slug)}`,
        );
        if (result.error) return result;
        return { data: normalizeRecordedCourseDetail(result.data) };
      },
      providesTags: ["Courses"],
      keepUnusedDataFor: 60,
    }),
    // A free preview lesson's short-lived playback grant, open to every visitor.
    getPreviewPlayback: builder.query({
      query: ({ slug, lessonId }) =>
        `/api/public/recorded-courses/${encodeURIComponent(slug)}/previews/${encodeURIComponent(lessonId)}/playback`,
      transformResponse: (response) => {
        const data = response?.data;
        if (
          response?.success !== true ||
          typeof data?.playbackUrl !== "string" ||
          typeof data.playbackToken !== "string" ||
          typeof data.expiresAt !== "string"
        )
          throw new Error("Invalid preview playback response");
        return data;
      },
      // Grants expire within minutes; never serve one from an old cache.
      keepUnusedDataFor: 0,
    }),
  }),
});

export const {
  useGetRecordedCoursesQuery,
  useGetRecordedCourseBySlugQuery,
  useGetCoursePolicyQuery,
  useGetPreviewPlaybackQuery,
} = recordedCoursesApi;
