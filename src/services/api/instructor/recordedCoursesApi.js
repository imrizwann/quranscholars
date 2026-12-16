import { createApi, retry } from "@reduxjs/toolkit/query/react";
import { apiBaseQuery } from "../base-query.js";
import { transientRetryOptions } from "../transient-retry.js";

const root = "/api/instructor/recorded-courses";

const courseUrl = ({ courseId }) => `${root}/${encodeURIComponent(courseId)}`;

const sectionsUrl = (args) => `${courseUrl(args)}/sections`;

const sectionUrl = (args) =>
  `${sectionsUrl(args)}/${encodeURIComponent(args.sectionId)}`;

const lessonsUrl = (args) => `${sectionUrl(args)}/lessons`;

const lessonUrl = (args) =>
  `${lessonsUrl(args)}/${encodeURIComponent(args.lessonId)}`;
const resourcesUrl = ({ courseId, sectionId, lessonId }) =>
  `/api/learning/courses/${encodeURIComponent(courseId)}/sections/${encodeURIComponent(sectionId)}/lessons/${encodeURIComponent(lessonId)}/resources`;
const resourceTag = (args) => ({
  type: "LessonResources",
  id: `${args.courseId}/${args.sectionId}/${args.lessonId}`,
});

const videoUrl = (args) =>
  args.lessonId ? `${lessonUrl(args)}/video` : `${courseUrl(args)}/trailer`;

const courseTag = ({ courseId }) => ({
  type: "InstructorCourse",
  id: courseId,
});

const sectionTag = ({ courseId }) => ({
  type: "InstructorSections",
  id: courseId,
});

const lessonTag = ({ courseId, sectionId }) => ({
  type: "InstructorLessons",
  id: `${courseId}/${sectionId}`,
});

const listTag = { type: "InstructorCourse", id: "LIST" };

const previewTag = ({ courseId }) => ({
  type: "InstructorPreviews",
  id: courseId,
});

// The course's free preview lessons, as the API reports them.
const isPreviewSummary = (data) =>
  Number.isInteger(data?.limit) &&
  data.limit > 0 &&
  Array.isArray(data.lessons) &&
  data.lessons.every(
    (lesson) =>
      hasId(lesson?._id) &&
      hasId(lesson.sectionId) &&
      typeof lesson.title === "string" &&
      typeof lesson.live === "boolean",
  );

const videoTags = (args) =>
  args.lessonId ? [lessonTag(args), courseTag(args)] : [courseTag(args)];

const onSuccess = (tags) => (_result, error, args) => (error ? [] : tags(args));

const hasId = (value) => typeof value === "string" && value.length > 0;

const isPage =
  (key, titleKey = "title") =>
  (data) =>
    Array.isArray(data?.[key]) &&
    data[key].every(
      (item) => hasId(item?._id) && typeof item?.[titleKey] === "string",
    ) &&
    Number.isInteger(data.pagination?.page) &&
    typeof data.pagination?.hasNextPage === "boolean";

const deletionResult = { validate: (data) => hasId(data?.deletionId) };

// Processing is idempotent for an uploadId, including when its response is lost.
// Never retry upload reservations, creation or deletion automatically.
const processRequest = retry(apiBaseQuery, transientRetryOptions);

const instructorCoursesApi = createApi({
  reducerPath: "instructorCoursesApi",
  // Unwrap the API envelope once; preserve structured RTK Query errors for the UI.
  baseQuery: async (args, api, extraOptions) => {
    const request = extraOptions?.retryProcessing
      ? processRequest
      : apiBaseQuery;
    const result = await request(
      { ...args, timeout: 30_000 },
      api,
      extraOptions,
    );
    if (result.error) return result;
    // Older trailer upload responses placed the reservation outside `data`.
    const data =
      result.data?.data ??
      (extraOptions?.allowFlatResponse ? result.data : undefined);
    if (
      result.data?.success === false ||
      data == null ||
      (extraOptions?.validate && !extraOptions.validate(data))
    ) {
      return {
        error: {
          status: "CUSTOM_ERROR",
          error:
            "The server returned an unexpected response. Refresh to check the latest status.",
        },
      };
    }
    return { data, meta: result.meta };
  },
  tagTypes: [
    "InstructorCourse",
    "InstructorSections",
    "InstructorLessons",
    "InstructorQuiz",
    "InstructorQuizResults",
    "LessonResources",
    "InstructorPreviews",
  ],
  // Private workspace data is retained only while a screen subscribes to it.
  keepUnusedDataFor: 0,
  endpoints: (builder) => ({
    getLessonResources: builder.query({
      query: (args) => ({ url: resourcesUrl(args) }),
      extraOptions: {
        validate: (data) =>
          Array.isArray(data.items) &&
          typeof data.canManage === "boolean" &&
          typeof data.available === "boolean",
      },
      providesTags: (_result, _error, args) => [resourceTag(args)],
    }),
    uploadLessonResource: builder.mutation({
      query: ({ file, title, ...target }) => {
        const body = new FormData();
        body.append("file", file);
        if (title?.trim()) body.append("title", title.trim());
        return { url: resourcesUrl(target), method: "POST", body };
      },
      invalidatesTags: onSuccess((args) => [resourceTag(args)]),
    }),
    removeLessonResource: builder.mutation({
      query: ({ resourceId, ...target }) => ({
        url: `${resourcesUrl(target)}/${encodeURIComponent(resourceId)}`,
        method: "DELETE",
        body: {},
      }),
      invalidatesTags: onSuccess((args) => [resourceTag(args)]),
    }),
    downloadLessonResource: builder.mutation({
      async queryFn({ resourceId, ...target }, api, extraOptions) {
        const result = await apiBaseQuery(
          {
            url: `${resourcesUrl(target)}/${encodeURIComponent(resourceId)}/download`,
            timeout: 20_000,
            responseHandler: (response) =>
              response.ok ? response.blob() : response.json(),
          },
          api,
          extraOptions,
        );
        if (result.error) return result;
        if (
          result.data?.type !== "application/pdf" ||
          !result.data.size ||
          result.data.size > 3 * 1024 * 1024
        )
          return {
            error: {
              status: "CUSTOM_ERROR",
              error:
                "The lesson file could not be downloaded. Please try again.",
            },
          };
        const url = URL.createObjectURL(result.data);
        const timer = setTimeout(() => URL.revokeObjectURL(url), 60_000);
        timer.unref?.();
        return { data: { url } };
      },
    }),
    updateAvailability: builder.mutation({
      query: ({ courseId, action }) => ({
        url: `${courseUrl({ courseId })}/availability`,
        method: "PATCH",
        body: { action },
      }),
      invalidatesTags: onSuccess((args) => [courseTag(args), listTag]),
    }),
    getAnalytics: builder.query({
      query: ({ page = 1, limit = 10 } = {}) => ({
        url: `${root}/analytics`,
        params: { page, limit },
      }),
      extraOptions: {
        validate: (data) =>
          Number.isInteger(data?.summary?.totalCourses) &&
          Array.isArray(data.courses) &&
          Array.isArray(data.revenue) &&
          Number.isInteger(data.pagination?.total),
      },
      providesTags: [listTag],
    }),
    getSectionQuiz: builder.query({
      query: (args) => ({ url: `${sectionUrl(args)}/quiz` }),
      providesTags: (_result, _error, args) => [
        { type: "InstructorQuiz", id: `${args.courseId}/${args.sectionId}` },
      ],
    }),
    saveSectionQuiz: builder.mutation({
      query: ({ courseId, sectionId, quiz }) => ({
        url: `${sectionUrl({ courseId, sectionId })}/quiz`,
        method: "PUT",
        body: quiz,
      }),
      invalidatesTags: onSuccess((args) => [
        { type: "InstructorQuiz", id: `${args.courseId}/${args.sectionId}` },
        {
          type: "InstructorQuizResults",
          id: `${args.courseId}/${args.sectionId}`,
        },
        courseTag(args),
      ]),
    }),
    // Learner results for the saved quiz, as counts. fresh asks the API to recount instead of
    // sharing its recent counts; it is left out of the cache key, so a refresh updates the same entry.
    getSectionQuizResults: builder.query({
      query: ({ courseId, sectionId, fresh }) => ({
        url: `${sectionUrl({ courseId, sectionId })}/quiz/results`,
        params: fresh ? { fresh: "1" } : undefined,
      }),
      serializeQueryArgs: ({ endpointName, queryArgs }) =>
        `${endpointName}(${queryArgs.courseId}/${queryArgs.sectionId})`,
      extraOptions: {
        validate: (data) =>
          Array.isArray(data?.questions) &&
          Number.isInteger(data?.earlierVersionLearners) &&
          (data.summary === null || Number.isInteger(data.summary?.learners)),
      },
      providesTags: (_result, _error, args) => [
        {
          type: "InstructorQuizResults",
          id: `${args.courseId}/${args.sectionId}`,
        },
      ],
    }),
    getStudents: builder.query({
      query: (params) => ({ url: `${root}/students`, params }),
      extraOptions: {
        validate: (data) =>
          Array.isArray(data?.items) &&
          Number.isInteger(data?.pagination?.total),
      },
      providesTags: [listTag],
    }),
    getReadiness: builder.query({
      query: (args) => ({ url: `${courseUrl(args)}/readiness` }),
      extraOptions: {
        validate: (data) =>
          typeof data?.ready === "boolean" && Array.isArray(data.checks),
      },
      providesTags: (_result, _error, args) => [
        courseTag(args),
        sectionTag(args),
      ],
    }),
    updatePricing: builder.mutation({
      query: ({ courseId, price }) => ({
        url: `${courseUrl({ courseId })}/pricing`,
        method: "PATCH",
        body: price,
      }),
      invalidatesTags: onSuccess((args) => [courseTag(args), listTag]),
    }),
    publishCourse: builder.mutation({
      query: (args) => ({
        url: `${courseUrl(args)}/publish`,
        method: "POST",
        body: { confirm: true },
      }),
      invalidatesTags: onSuccess((args) => [
        courseTag(args),
        sectionTag(args),
        listTag,
        { type: "InstructorLessons" },
      ]),
    }),
    updateLesson: builder.mutation({
      query: (args) => ({
        url: lessonUrl(args),
        method: "PATCH",
        body: {
          title: args.title,
          ...(args.description !== undefined && {
            description: args.description,
          }),
        },
      }),
      invalidatesTags: onSuccess((args) => [lessonTag(args), courseTag(args)]),
    }),
    getLessonPlayback: builder.query({
      query: ({ courseId, sectionId, lessonId }) => ({
        url: `/api/learning/courses/${encodeURIComponent(courseId)}/sections/${encodeURIComponent(sectionId)}/lessons/${encodeURIComponent(lessonId)}/playback`,
      }),
      extraOptions: {
        retryTransientRead: true,
        validate: (data) =>
          typeof data.playbackUrl === "string" &&
          typeof data.playbackToken === "string" &&
          typeof data.expiresAt === "string",
      },
      providesTags: (_result, _error, args) => [
        lessonTag(args),
        courseTag(args),
      ],
    }),
    // Free preview lessons: visitors watch these before enrolling.
    getPreviewLessons: builder.query({
      query: (args) => ({ url: `${courseUrl(args)}/previews` }),
      extraOptions: { validate: isPreviewSummary },
      // Video and lesson changes invalidate the course, which can change `live`.
      providesTags: (_result, _error, args) => [
        previewTag(args),
        courseTag(args),
      ],
    }),
    setLessonPreview: builder.mutation({
      query: ({ preview, ...args }) => ({
        url: `${lessonUrl(args)}/preview`,
        method: "PUT",
        body: { preview },
      }),
      extraOptions: {
        validate: (data) =>
          hasId(data?.lesson?._id) &&
          typeof data.lesson.isPreview === "boolean" &&
          isPreviewSummary(data.previews),
      },
      async onQueryStarted(args, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            instructorCoursesApi.util.upsertQueryData(
              "getPreviewLessons",
              { courseId: args.courseId },
              data.previews,
            ),
          );
        } catch {
          /* The toggle shows the error. */
        }
      },
      invalidatesTags: onSuccess((args) => [lessonTag(args)]),
    }),
    getCategories: builder.query({
      query: ({ page = 1, limit = 50, search = "" } = {}) => ({
        url: `${root}/categories`,
        params: {
          page,
          limit,
          ...(search.trim() && { search: search.trim() }),
        },
      }),
      extraOptions: { validate: isPage("items", "name") },
    }),
    getCourses: builder.query({
      query: ({ page = 1, limit = 12, search = "", status = "" } = {}) => ({
        url: root,
        params: {
          page,
          limit,
          sort: "updated",
          ...(search && { search }),
          ...(status && { status }),
        },
      }),
      extraOptions: { validate: isPage("courses") },
      providesTags: (result) => [
        listTag,
        ...(result?.courses || []).map((course) =>
          courseTag({ courseId: course._id }),
        ),
      ],
    }),
    getCourse: builder.query({
      query: (args) => ({ url: courseUrl(args) }),
      extraOptions: {
        validate: (data) =>
          hasId(data?.course?._id) && typeof data.course.title === "string",
      },
      providesTags: (_result, _error, args) => [courseTag(args)],
    }),
    getSections: builder.query({
      query: (args) => ({
        url: sectionsUrl(args),
        params: { page: args.page || 1, limit: 20 },
      }),
      extraOptions: { validate: isPage("items") },
      providesTags: (_result, _error, args) => [sectionTag(args)],
    }),
    getLessons: builder.query({
      query: (args) => ({
        url: lessonsUrl(args),
        params: { page: args.page || 1, limit: 10 },
      }),
      extraOptions: { validate: isPage("items") },
      providesTags: (_result, _error, args) => [lessonTag(args)],
    }),
    // Every lesson in the section, in order, for arranging. Not paginated: a
    // new order must cover the whole section.
    getLessonOrder: builder.query({
      query: (args) => ({ url: `${lessonsUrl(args)}/order` }),
      extraOptions: {
        validate: (data) =>
          Array.isArray(data?.lessons) &&
          data.lessons.every(
            (lesson) => hasId(lesson?._id) && typeof lesson.title === "string",
          ),
      },
      providesTags: (_result, _error, args) => [lessonTag(args)],
    }),
    // previousLessonIds is the order the instructor started from; the API
    // refuses the save if the section changed since, instead of overwriting it.
    reorderLessons: builder.mutation({
      query: ({ lessonIds, previousLessonIds, ...args }) => ({
        url: `${lessonsUrl(args)}/order`,
        method: "PUT",
        body: { lessonIds, previousLessonIds },
      }),
      extraOptions: {
        validate: (data) =>
          typeof data?.changed === "boolean" && Array.isArray(data.lessons),
      },
      invalidatesTags: onSuccess((args) => [lessonTag(args)]),
    }),
    getDeletion: builder.query({
      query: ({ deletionId }) => ({
        url: `${root}/deletions/${encodeURIComponent(deletionId)}`,
      }),
      extraOptions: {
        validate: (data) =>
          hasId(data?.deletionId) &&
          typeof data.storageCleanupPending === "boolean",
      },
    }),
    createCourse: builder.mutation({
      query: (body) => ({ url: root, method: "POST", body }),
      extraOptions: { validate: (data) => hasId(data?.courseId) },
      invalidatesTags: onSuccess(() => [listTag]),
    }),
    updateCourse: builder.mutation({
      query: ({ courseId, changes }) => ({
        url: courseUrl({ courseId }),
        method: "PATCH",
        body: changes,
      }),
      extraOptions: {
        validate: (data) =>
          hasId(data?.course?._id) && typeof data.course.title === "string",
      },
      async onQueryStarted({ courseId }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            instructorCoursesApi.util.updateQueryData(
              "getCourse",
              { courseId },
              (draft) => {
                Object.assign(draft.course, data.course);
              },
            ),
          );
        } catch {
          /* The form handles errors; keep saved data unchanged. */
        }
      },
      invalidatesTags: onSuccess((args) => [listTag, courseTag(args)]),
    }),
    uploadThumbnail: builder.mutation({
      query: ({ courseId, file }) => {
        const body = new FormData();
        body.append("thumbnail", file);
        return {
          url: `/api/recorded-course/${encodeURIComponent(courseId)}/thumbnail`,
          method: "POST",
          body,
        };
      },
      extraOptions: {
        validate: (data) => typeof data.thumbnailKey === "string",
      },
      invalidatesTags: onSuccess((args) => [listTag, courseTag(args)]),
    }),
    createSection: builder.mutation({
      query: (args) => ({
        url: sectionsUrl(args),
        method: "POST",
        body: {
          title: args.title,
          ...(args.description !== undefined && {
            description: args.description,
          }),
        },
      }),
      invalidatesTags: onSuccess((args) => [sectionTag(args), courseTag(args)]),
    }),
    createLesson: builder.mutation({
      query: (args) => ({
        url: lessonsUrl(args),
        method: "POST",
        body: {
          title: args.title,
          ...(args.description !== undefined && {
            description: args.description,
          }),
        },
      }),
      invalidatesTags: onSuccess((args) => [lessonTag(args), courseTag(args)]),
    }),
    updateSection: builder.mutation({
      query: (args) => ({
        url: sectionUrl(args),
        method: "PATCH",
        body: { title: args.title, description: args.description },
      }),
      invalidatesTags: onSuccess((args) => [sectionTag(args), courseTag(args)]),
    }),
    deleteCourse: builder.mutation({
      query: (args) => ({
        url: courseUrl(args),
        method: "DELETE",
        body: { confirmationTitle: args.confirmationTitle },
      }),
      extraOptions: deletionResult,
      // The detail screen leaves after success; do not refetch a deleted resource.
      invalidatesTags: onSuccess(() => [listTag]),
    }),
    deleteSection: builder.mutation({
      query: (args) => ({ url: sectionUrl(args), method: "DELETE" }),
      extraOptions: deletionResult,
      invalidatesTags: onSuccess((args) => [sectionTag(args), courseTag(args)]),
    }),
    deleteLesson: builder.mutation({
      query: (args) => ({ url: lessonUrl(args), method: "DELETE" }),
      extraOptions: deletionResult,
      invalidatesTags: onSuccess((args) => [lessonTag(args), courseTag(args)]),
    }),
    deleteVideo: builder.mutation({
      query: (args) => ({ url: videoUrl(args), method: "DELETE" }),
      extraOptions: deletionResult,
      invalidatesTags: onSuccess(videoTags),
    }),
    prepareVideoUpload: builder.mutation({
      query: (args) => ({
        url: `${videoUrl(args)}/upload`,
        method: "POST",
        body: args.metadata,
      }),
      extraOptions: {
        allowFlatResponse: true,
        validate: (data) =>
          hasId(data?.uploadId) && typeof data.uploadUrl === "string",
      },
      invalidatesTags: onSuccess(videoTags),
    }),
    processVideo: builder.mutation({
      query: (args) => ({
        url: `${videoUrl(args)}/process`,
        method: "POST",
        body: { uploadId: args.uploadId },
      }),
      extraOptions: { retryProcessing: true },
      invalidatesTags: onSuccess(videoTags),
    }),
  }),
});

export const {
  useCreateCourseMutation,
  useUpdateCourseMutation,
  useCreateSectionMutation,
  useCreateLessonMutation,
  useUpdateSectionMutation,
  useDeleteCourseMutation,
  useDeleteSectionMutation,
  useDeleteLessonMutation,
  useDeleteVideoMutation,
  usePrepareVideoUploadMutation,
  useProcessVideoMutation,
  useGetLessonOrderQuery,
  useReorderLessonsMutation,
  useGetPreviewLessonsQuery,
  useSetLessonPreviewMutation,
} = instructorCoursesApi;
export default instructorCoursesApi;
