import courseApi from "@/services/api/courses/courses.api.js";

export const LEGAL_DOCUMENTS = Object.freeze({
  terms: "terms",
  instructorAgreement: "instructor-agreement",
});

const isText = (value) => typeof value === "string" && value.trim().length > 0;
const isTextList = (list) =>
  list === undefined || (Array.isArray(list) && list.every(isText));
// The page renders every field, so a response is accepted only when it has the expected shape.
const isLegalDocument = (data) =>
  isText(data?.version) &&
  isText(data?.effectiveDate) &&
  isText(data?.title) &&
  isText(data?.introduction) &&
  Array.isArray(data.summary) &&
  data.summary.every((item) => isText(item?.title) && isText(item?.text)) &&
  Array.isArray(data.sections) &&
  data.sections.length > 0 &&
  data.sections.every(
    (section) =>
      isText(section?.id) &&
      isText(section?.title) &&
      isTextList(section.paragraphs) &&
      isTextList(section.items) &&
      (section.note === undefined || isText(section.note)),
  );
const isStatus = (data) =>
  isText(data?.version) && typeof data?.accepted === "boolean";
const unwrap = (response, valid, message) => {
  if (response?.success !== true || !valid(response.data))
    throw new Error(message);
  return response.data;
};

const legalApi = courseApi
  .enhanceEndpoints({ addTagTypes: ["InstructorAgreement"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // Terms and the Instructor Agreement, with their versions, from the API.
      getLegalDocument: builder.query({
        query: (document) =>
          `/api/public/legal/${encodeURIComponent(document)}`,
        transformResponse: (response) =>
          unwrap(response, isLegalDocument, "Invalid legal document"),
        keepUnusedDataFor: 300,
      }),
      // Whether the signed-in instructor has accepted the current Instructor Agreement.
      getInstructorAgreementStatus: builder.query({
        query: () => ({ url: "/api/instructor/agreement", timeout: 15_000 }),
        transformResponse: (response) =>
          unwrap(response, isStatus, "Invalid agreement status"),
        providesTags: ["InstructorAgreement"],
        keepUnusedDataFor: 60,
      }),
      acceptInstructorAgreement: builder.mutation({
        query: ({ version }) => ({
          url: "/api/instructor/agreement/accept",
          method: "POST",
          body: { version, accepted: true },
          timeout: 15_000,
        }),
        transformResponse: (response) =>
          unwrap(response, isStatus, "Invalid agreement status"),
        async onQueryStarted(_args, { dispatch, queryFulfilled }) {
          try {
            const { data } = await queryFulfilled;
            dispatch(
              legalApi.util.upsertQueryData(
                "getInstructorAgreementStatus",
                undefined,
                data,
              ),
            );
          } catch {
            /* The prompt shows the error. */
          }
        },
      }),
    }),
  });

export const {
  useGetLegalDocumentQuery,
  useGetInstructorAgreementStatusQuery,
  useAcceptInstructorAgreementMutation,
} = legalApi;
export default legalApi;
