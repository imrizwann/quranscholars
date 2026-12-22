import userAuthApi from "./user/userAuthApis.js";
import revenueApi from "./revenueApi.js";

const validStatus = (data) =>
  data &&
  typeof data.enabled === "boolean" &&
  typeof data.optedOut === "boolean" &&
  (data.pixelId === null || /^\d{5,20}$/.test(data.pixelId));

function status(response) {
  const data = response?.data;
  if (!validStatus(data)) throw new Error("Invalid ad tracking response");
  return data;
}

// Public: the website asks the API before loading the Meta Pixel.
const adTrackingApi = userAuthApi
  .enhanceEndpoints({ addTagTypes: ["AdTracking"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // The argument (signed-in user ID or "guest") only separates cache entries,
      // so the decision is fetched again after logging in or out.
      getAdTracking: builder.query({
        query: () => ({ url: "api/public/ad-tracking", timeout: 10_000 }),
        transformResponse: status,
        providesTags: ["AdTracking"],
        keepUnusedDataFor: 600,
      }),
      setAdTrackingPreference: builder.mutation({
        query: (optOut) => ({
          url: "api/public/ad-tracking/preference",
          method: "PUT",
          body: { optOut: optOut === true },
          timeout: 10_000,
        }),
        transformResponse: status,
        invalidatesTags: ["AdTracking"],
      }),
    }),
  });

export const { useGetAdTrackingQuery, useSetAdTrackingPreferenceMutation } =
  adTrackingApi;

// Admin Marketing page. Admin-only on the server.
const marketingAdminApi = revenueApi
  .enhanceEndpoints({ addTagTypes: ["Marketing"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      getMarketingOverview: builder.query({
        query: () => ({ url: "/api/admin/marketing", timeout: 15_000 }),
        transformResponse: (response) => {
          const data = response?.data;
          if (
            typeof data?.switch?.enabled !== "boolean" ||
            typeof data?.setup?.pixel !== "boolean" ||
            !data?.events ||
            !Array.isArray(data?.recentFailures)
          )
            throw new Error("Invalid marketing response");
          return data;
        },
        providesTags: ["Marketing"],
      }),
      getMarketingLearners: builder.query({
        // Filters set to "all" and the default order are left out.
        query: ({
          page = 1,
          pageSize,
          search = "",
          sort,
          ...filters
        } = {}) => ({
          url: "/api/admin/marketing/learners",
          params: {
            page,
            ...(pageSize && { pageSize }),
            ...(search.trim() && { search: search.trim() }),
            ...(sort === "oldest" && { sort }),
            ...Object.fromEntries(
              ["status", "source", "emailed"]
                .filter((name) => filters[name] && filters[name] !== "all")
                .map((name) => [name, filters[name]]),
            ),
          },
          timeout: 15_000,
        }),
        transformResponse: (response) => {
          const data = response?.data;
          if (!Array.isArray(data?.learners) || !Number.isInteger(data?.total))
            throw new Error("Invalid learners response");
          return data;
        },
        providesTags: ["Marketing"],
      }),
      setMetaTrackingSwitch: builder.mutation({
        query: (enabled) => ({
          url: "/api/admin/marketing/switch",
          method: "PUT",
          body: { enabled: enabled === true },
        }),
        transformResponse: (response) => response.data,
        invalidatesTags: ["Marketing"],
      }),
      setLearnerAdTracking: builder.mutation({
        query: ({ id, optOut }) => ({
          url: `/api/admin/marketing/learners/${encodeURIComponent(id)}/ad-tracking`,
          method: "PUT",
          body: { optOut: optOut === true },
        }),
        transformResponse: (response) => response.data,
        invalidatesTags: ["Marketing"],
      }),
    }),
  });

export const {
  useGetMarketingOverviewQuery,
  useGetMarketingLearnersQuery,
  useSetMetaTrackingSwitchMutation,
  useSetLearnerAdTrackingMutation,
} = marketingAdminApi;
