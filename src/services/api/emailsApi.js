import userAuthApi from "./user/userAuthApis.js";
import revenueApi from "./revenueApi.js";

function preference(response) {
  const data = response?.data;
  if (typeof data?.subscribed !== "boolean" || typeof data.label !== "string")
    throw new Error("Invalid email preference response");
  return data;
}

// The page opened from the Unsubscribe link in an email. The signed token names
// the person and the kind of email, so no login is needed.
const emailPreferencesApi = userAuthApi.injectEndpoints({
  endpoints: (builder) => ({
    getEmailPreference: builder.query({
      query: (token) => ({
        url: "api/public/email-preferences",
        method: "POST",
        body: { token },
        timeout: 15_000,
      }),
      transformResponse: preference,
      keepUnusedDataFor: 0,
    }),
    setEmailPreference: builder.mutation({
      query: ({ token, subscribed }) => ({
        url: "api/public/email-preferences",
        method: "PUT",
        body: { token, subscribed },
        timeout: 15_000,
      }),
      transformResponse: preference,
    }),
  }),
});

export const { useGetEmailPreferenceQuery, useSetEmailPreferenceMutation } =
  emailPreferencesApi;

// Admin Emails page. Admin-only on the server.
const adminEmailsApi = revenueApi
  .enhanceEndpoints({ addTagTypes: ["Emails", "Marketing"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      getEmailOverview: builder.query({
        query: () => ({ url: "/api/admin/emails", timeout: 15_000 }),
        transformResponse: (response) => {
          const data = response?.data;
          if (
            typeof data?.switch?.enabled !== "boolean" ||
            typeof data?.setup?.sending !== "boolean" ||
            !Array.isArray(data?.types) ||
            !Array.isArray(data?.recent)
          )
            throw new Error("Invalid emails response");
          return data;
        },
        providesTags: ["Emails"],
      }),
      // type "email" is the master switch; any other type is one kind of email.
      setEmailSwitch: builder.mutation({
        query: ({ type, enabled }) => ({
          url: "/api/admin/emails/switch",
          method: "PUT",
          body: { type, enabled: enabled === true },
        }),
        transformResponse: (response) => response.data,
        // The Marketing page shows whether emails are on.
        invalidatesTags: ["Emails", "Marketing"],
      }),
      // One email to one person, from the table on the Marketing page.
      getPersonEmail: builder.query({
        query: ({ id, type }) => ({
          url: `/api/admin/emails/people/${encodeURIComponent(id)}/preview`,
          params: { type },
          timeout: 15_000,
        }),
        transformResponse: (response) => {
          if (typeof response?.data?.allowed !== "boolean")
            throw new Error("Invalid email preview response");
          return response.data;
        },
        keepUnusedDataFor: 0,
      }),
      sendPersonEmail: builder.mutation({
        query: ({ id, type }) => ({
          url: `/api/admin/emails/people/${encodeURIComponent(id)}/send`,
          method: "POST",
          body: { type },
        }),
        transformResponse: (response) => {
          if (typeof response?.data?.status !== "string")
            throw new Error("Invalid email response");
          return response.data;
        },
        invalidatesTags: ["Emails", "Marketing"],
      }),
      sendTestEmail: builder.mutation({
        query: (type) => ({
          url: "/api/admin/emails/test",
          method: "POST",
          body: { type },
        }),
        transformResponse: (response) => response.data,
      }),
    }),
  });

export const {
  useGetEmailOverviewQuery,
  useSetEmailSwitchMutation,
  useSendTestEmailMutation,
  useGetPersonEmailQuery,
  useSendPersonEmailMutation,
} = adminEmailsApi;
