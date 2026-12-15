import courseApi from "./courses.api.js";
import { SOCIAL_PLATFORM_KEYS } from "@/features/profile/social-links.js";

const unwrap = (response) => {
  if (response?.success !== true || !response.data)
    throw new Error("Invalid instructor response");
  return response.data;
};
const isInstructor = (item) =>
  typeof item?.id === "string" &&
  /^[a-f\d]{24}$/i.test(item.id) &&
  typeof item.name === "string" &&
  Array.isArray(item.languages) &&
  Number.isInteger(item.courseCount) &&
  item.courseCount >= 0;
// The editor's links: every platform, a string or null.
const isLinkSet = (links) =>
  links &&
  SOCIAL_PLATFORM_KEYS.every(
    (key) => links[key] === null || typeof links[key] === "string",
  );
// The editor's teaching details, checked before the form uses them.
const isTeachingProfile = (data) =>
  data &&
  Number.isInteger(data.version) &&
  data.version >= 0 &&
  data.profile &&
  ["specialization", "languages", "biography"].every(
    (key) => typeof data.profile[key] === "string",
  ) &&
  Number.isInteger(data.profile.experienceYears);
const instructorsApi = courseApi
  .enhanceEndpoints({
    addTagTypes: [
      "PublicInstructor",
      "InstructorSocialLinks",
      "InstructorTeachingProfile",
    ],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getPublicInstructors: builder.query({
        query: ({ page = 1, search = "" } = {}) => ({
          url: "/api/public/instructors",
          params: { page, limit: 12, ...(search && { search }) },
        }),
        transformResponse: (response) => {
          const data = unwrap(response);
          if (
            !Array.isArray(data.items) ||
            !data.items.every(isInstructor) ||
            !data.pagination
          )
            throw new Error("Invalid instructor list");
          return data;
        },
        keepUnusedDataFor: 60,
      }),
      getPublicInstructor: builder.query({
        query: (id) => `/api/public/instructors/${encodeURIComponent(id)}`,
        transformResponse: (response) => {
          const data = unwrap(response);
          if (!isInstructor(data.instructor))
            throw new Error("Invalid instructor profile");
          return data.instructor;
        },
        providesTags: (_result, _error, id) => [
          { type: "PublicInstructor", id },
        ],
        keepUnusedDataFor: 60,
      }),
      // The signed-in instructor's own social profile links.
      getMySocialLinks: builder.query({
        query: () => ({
          url: "/api/instructor/profile/social-links",
          timeout: 15_000,
        }),
        transformResponse: (response) => {
          const data = unwrap(response);
          if (!isLinkSet(data.links)) throw new Error("Invalid social links");
          return data.links;
        },
        providesTags: ["InstructorSocialLinks"],
        keepUnusedDataFor: 0,
      }),
      saveMySocialLinks: builder.mutation({
        query: ({ links }) => ({
          url: "/api/instructor/profile/social-links",
          method: "PUT",
          body: { links },
          timeout: 15_000,
        }),
        transformResponse: (response) => {
          const data = unwrap(response);
          if (!isLinkSet(data.links)) throw new Error("Invalid social links");
          return data.links;
        },
        // The editor shows the saved links at once, and the public profile is read again.
        async onQueryStarted(_args, { dispatch, queryFulfilled }) {
          try {
            const { data } = await queryFulfilled;
            dispatch(
              instructorsApi.util.upsertQueryData(
                "getMySocialLinks",
                undefined,
                data,
              ),
            );
          } catch {
            /* The form shows the error. */
          }
        },
        invalidatesTags: (result, _error, { userId }) =>
          result ? [{ type: "PublicInstructor", id: userId }] : [],
      }),
      // The signed-in instructor's public teaching details.
      getMyTeachingProfile: builder.query({
        query: () => ({
          url: "/api/instructor/profile/teaching",
          timeout: 15_000,
        }),
        transformResponse: (response) => {
          const data = unwrap(response);
          if (!isTeachingProfile(data))
            throw new Error("Invalid teaching profile");
          return data;
        },
        providesTags: ["InstructorTeachingProfile"],
        keepUnusedDataFor: 0,
      }),
      saveMyTeachingProfile: builder.mutation({
        // userId only names the public profile to refresh; it is not sent.
        query: (args) => {
          const body = { ...args };
          delete body.userId;
          return {
            url: "/api/instructor/profile/teaching",
            method: "PUT",
            body,
            timeout: 15_000,
          };
        },
        transformResponse: (response) => {
          const data = unwrap(response);
          if (!isTeachingProfile(data))
            throw new Error("Invalid teaching profile");
          return data;
        },
        async onQueryStarted(_args, { dispatch, queryFulfilled }) {
          try {
            const { data } = await queryFulfilled;
            dispatch(
              instructorsApi.util.upsertQueryData(
                "getMyTeachingProfile",
                undefined,
                data,
              ),
            );
          } catch {
            /* The form shows the error. */
          }
        },
        invalidatesTags: (result, _error, { userId }) =>
          result ? [{ type: "PublicInstructor", id: userId }] : [],
      }),
    }),
  });
export const {
  useGetPublicInstructorsQuery,
  useGetPublicInstructorQuery,
  useGetMySocialLinksQuery,
  useSaveMySocialLinksMutation,
  useGetMyTeachingProfileQuery,
  useSaveMyTeachingProfileMutation,
} = instructorsApi;
export default instructorsApi;
