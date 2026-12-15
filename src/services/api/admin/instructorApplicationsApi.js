import { createApi } from "@reduxjs/toolkit/query/react";
import { apiBaseQuery } from "../base-query.js";

const root = "/api/admin/instructor-applications";
const instructorApplicationsApi = createApi({
  reducerPath: "adminInstructorApplicationsApi",
  baseQuery: apiBaseQuery,
  tagTypes: ["Applications", "TeachingProfile"],
  endpoints: (builder) => ({
    getAdminInstructorApplications: builder.query({
      query: (params) => ({ url: root, params }),
      providesTags: ["Applications"],
    }),
    getAdminInstructorApplication: builder.query({
      query: (id) => `${root}/${id}`,
      providesTags: ["Applications"],
    }),
    reviewInstructorApplication: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `${root}/${id}/decision`,
        method: "PATCH",
        body,
      }),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            instructorApplicationsApi.util.updateQueryData(
              "getAdminInstructorApplication",
              id,
              (draft) => {
                draft.application = data.application;
              },
            ),
          );
        } catch {
          /* Refetch reconciles the authoritative application after an error. */
        }
      },
      invalidatesTags: ["Applications"],
    }),
    // The instructor's live public profile and its earlier versions.
    getAdminTeachingProfile: builder.query({
      query: (id) => `${root}/${id}/profile`,
      transformResponse: (response) => {
        const data = response?.data;
        if (
          response?.success !== true ||
          !data?.profile ||
          !Number.isInteger(data.version) ||
          !Array.isArray(data.history)
        )
          throw new Error("Invalid teaching profile");
        return data;
      },
      providesTags: (_result, _error, id) => [{ type: "TeachingProfile", id }],
    }),
    restoreTeachingProfile: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `${root}/${id}/profile/restore`,
        method: "POST",
        body,
      }),
      transformResponse: (response) => {
        if (response?.success !== true || !response.data?.profile)
          throw new Error("Invalid teaching profile");
        return response.data;
      },
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            instructorApplicationsApi.util.upsertQueryData(
              "getAdminTeachingProfile",
              id,
              data,
            ),
          );
        } catch {
          /* The panel shows the error and can reload. */
        }
      },
    }),
    accessInstructorCertificate: builder.mutation({
      query: ({ id, index }) => ({
        url: `${root}/${id}/documents/${index}/access`,
        method: "POST",
      }),
    }),
  }),
});
export const {
  useGetAdminInstructorApplicationsQuery,
  useGetAdminInstructorApplicationQuery,
  useReviewInstructorApplicationMutation,
  useAccessInstructorCertificateMutation,
  useGetAdminTeachingProfileQuery,
  useRestoreTeachingProfileMutation,
} = instructorApplicationsApi;
export default instructorApplicationsApi;
