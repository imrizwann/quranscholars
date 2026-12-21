import notificationsApi from "./user/notificationsApi.js";

// Lesson questions share the notifications cache: both change at the same moment,
// and it is already cleared when somebody else logs in.
// role: "learner" | "instructor" | "admin". The server decides again for each request.
const base = (role) => `/api/${role}/questions`;
const one = ({ role, id }) => `${base(role)}/${encodeURIComponent(id)}`;

const invalid = () => {
  throw new Error("Invalid questions response");
};
const thread = (response) =>
  typeof response?.data?.id === "string" &&
  Array.isArray(response.data.messages)
    ? response.data
    : invalid();
const page = (response) =>
  Array.isArray(response?.data?.items) ? response.data : invalid();
const pages = {
  initialPageParam: null,
  getNextPageParam: (last) => last.nextCursor || undefined,
};

const LISTS = ["QuestionList", "QuestionSummary"];
const timeout = 15_000;

// A write answers with the whole question, so it is shown without a second request.
const showResult = async ({ role, id }, { dispatch, queryFulfilled }) => {
  try {
    const { data } = await queryFulfilled;
    void dispatch(
      questionsApi.util.upsertQueryData(
        "getQuestion",
        { role, id: id || data.id },
        data,
      ),
    );
  } catch {
    // The page that sent it shows the error.
  }
};

const questionsApi = notificationsApi
  .enhanceEndpoints({
    addTagTypes: [
      "Question",
      "QuestionList",
      "QuestionSummary",
      "SharedAnswers",
    ],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getQuestions: builder.infiniteQuery({
        query: ({ queryArg: { role, ...filters }, pageParam }) => ({
          url: base(role),
          params: { ...filters, ...(pageParam && { cursor: pageParam }) },
          timeout,
        }),
        infiniteQueryOptions: pages,
        transformResponse: page,
        providesTags: ["QuestionList"],
        keepUnusedDataFor: 60,
      }),
      getQuestionSummary: builder.query({
        query: (role) => ({ url: `${base(role)}/summary`, timeout }),
        transformResponse: (response) => response?.data || invalid(),
        providesTags: ["QuestionSummary"],
        keepUnusedDataFor: 60,
      }),
      getQuestion: builder.query({
        query: (args) => ({ url: one(args), timeout }),
        transformResponse: thread,
        providesTags: ["Question"],
        keepUnusedDataFor: 60,
      }),
      // Messages before a number, for a long conversation.
      getEarlierMessages: builder.query({
        query: ({ before, ...args }) => ({
          url: one(args),
          params: { before },
          timeout,
        }),
        transformResponse: thread,
        keepUnusedDataFor: 0,
      }),
      askQuestion: builder.mutation({
        query: (body) => ({ url: base("learner"), method: "POST", body }),
        transformResponse: thread,
        onQueryStarted: (_body, api) => showResult({ role: "learner" }, api),
        invalidatesTags: (_data, error) => (error ? [] : LISTS),
      }),
      sendQuestionMessage: builder.mutation({
        query: ({ text, requestId, ...args }) => ({
          url: `${one(args)}/messages`,
          method: "POST",
          body: { text, requestId },
        }),
        transformResponse: thread,
        onQueryStarted: showResult,
        invalidatesTags: (_data, error) => (error ? [] : LISTS),
      }),
      // Runs by itself when a question is open. Updates what is on the page
      // instead of loading every list again.
      markQuestionSeen: builder.mutation({
        query: ({ through, ...args }) => ({
          url: `${one(args)}/seen`,
          method: "POST",
          body: { through },
        }),
        transformResponse: (response) => response?.data || invalid(),
        async onQueryStarted(args, { dispatch, getState, queryFulfilled }) {
          try {
            if (!(await queryFulfilled).data.seen) return;
          } catch {
            return; // It stays unread and is tried again on the next visit.
          }
          const { role, id } = args;
          const { util } = questionsApi;
          dispatch(
            util.updateQueryData("getQuestion", { role, id }, (draft) => {
              draft.unread = false;
            }),
          );
          for (const { originalArgs } of util.selectInvalidatedBy(getState(), [
            "QuestionList",
          ]))
            dispatch(
              util.updateQueryData("getQuestions", originalArgs, (draft) => {
                for (const item of draft.pages.flatMap((list) => list.items))
                  if (item.id === id) item.unread = false;
              }),
            );
          const inbox =
            notificationsApi.endpoints.getNotifications.select()(getState())
              .data?.items;
          dispatch(
            util.invalidateTags([
              ...(role === "learner" ? ["QuestionSummary"] : []),
              ...(inbox?.some((item) => item.questionId === id && !item.readAt)
                ? ["Notifications"]
                : []),
            ]),
          );
        },
      }),
      setQuestionSharing: builder.mutation({
        query: ({ id, shareAllowed }) => ({
          url: one({ role: "learner", id }),
          method: "PATCH",
          body: { shareAllowed },
        }),
        transformResponse: thread,
        onQueryStarted: ({ id }, api) =>
          showResult({ role: "learner", id }, api),
        invalidatesTags: (_data, error) =>
          error ? [] : ["QuestionList", "SharedAnswers"],
      }),
      markQuestionDone: builder.mutation({
        query: ({ id, through }) => ({
          url: `${one({ role: "instructor", id })}/done`,
          method: "POST",
          body: { through },
        }),
        transformResponse: thread,
        onQueryStarted: ({ id }, api) =>
          showResult({ role: "instructor", id }, api),
        // After "there is a new message" the page shows that message.
        invalidatesTags: (_data, error) => (error ? ["Question"] : LISTS),
      }),
      shareAnswer: builder.mutation({
        query: ({ id, question, answer }) => ({
          url: `${one({ role: "instructor", id })}/shared`,
          method: "PUT",
          body: { question, answer },
        }),
        transformResponse: thread,
        onQueryStarted: ({ id }, api) =>
          showResult({ role: "instructor", id }, api),
        invalidatesTags: (_data, error) =>
          error ? ["Question"] : ["QuestionList", "SharedAnswers"],
      }),
      stopSharingAnswer: builder.mutation({
        query: ({ id }) => ({
          url: `${one({ role: "instructor", id })}/shared`,
          method: "DELETE",
        }),
        transformResponse: thread,
        onQueryStarted: ({ id }, api) =>
          showResult({ role: "instructor", id }, api),
        invalidatesTags: (_data, error) =>
          error ? [] : ["QuestionList", "SharedAnswers"],
      }),
      // reason: only when an admin removes somebody's question.
      deleteQuestion: builder.mutation({
        query: ({ reason, ...args }) => ({
          url: one(args),
          method: "DELETE",
          ...(reason && { body: { reason } }),
        }),
        transformResponse: (response) => response?.data || invalid(),
        invalidatesTags: (_data, error) =>
          error ? [] : [...LISTS, "SharedAnswers", "Notifications"],
      }),
      getSharedAnswers: builder.infiniteQuery({
        query: ({ queryArg, pageParam }) => ({
          url: `${base("learner")}/shared`,
          params: { ...queryArg, ...(pageParam && { cursor: pageParam }) },
          timeout,
        }),
        infiniteQueryOptions: pages,
        transformResponse: page,
        providesTags: ["SharedAnswers"],
        keepUnusedDataFor: 60,
      }),
    }),
  });

export const {
  useGetQuestionsInfiniteQuery,
  useGetQuestionSummaryQuery,
  useGetQuestionQuery,
  useLazyGetEarlierMessagesQuery,
  useAskQuestionMutation,
  useSendQuestionMessageMutation,
  useMarkQuestionSeenMutation,
  useSetQuestionSharingMutation,
  useMarkQuestionDoneMutation,
  useShareAnswerMutation,
  useStopSharingAnswerMutation,
  useDeleteQuestionMutation,
  useGetSharedAnswersInfiniteQuery,
} = questionsApi;
export default questionsApi;
