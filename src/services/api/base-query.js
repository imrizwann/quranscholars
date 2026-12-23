import { fetchBaseQuery, retry } from "@reduxjs/toolkit/query/react";
import { transientRetryOptions } from "./transient-retry.js";

// Shared by API slices only; direct storage uploads must use their own request.
const send = fetchBaseQuery({
  baseUrl:
    import.meta.env.VITE_API_URL ||
    (import.meta.env.PROD ? "/" : "http://localhost:3000"),
  credentials: "include",
  prepareHeaders(headers, { arg }) {
    const method = (
      typeof arg === "string" ? "GET" : arg.method || "GET"
    ).toUpperCase();
    if (!["GET", "HEAD", "OPTIONS"].includes(method))
      headers.set("X-CSRF-Protection", "1");
    return headers;
  },
});

// Longer waits show a message instead: a page that loads for a minute looks broken.
const LONGEST_WAIT_SECONDS = 20;
const pause = (ms, signal) =>
  new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish);
  });

// When the API asks for a short wait, a page that is loading waits and asks once more.
// Never repeats a write by itself: the person decides that.
async function rawBaseQuery(args, api, extraOptions) {
  const result = await send(args, api, extraOptions);
  if (result.error?.status !== 429) return result;
  const method = (typeof args === "string" ? "GET" : args.method) || "GET";
  const seconds = Number(result.meta?.response?.headers.get("Retry-After"));
  if (
    method.toUpperCase() !== "GET" ||
    !(seconds > 0 && seconds <= LONGEST_WAIT_SECONDS) ||
    api.signal.aborted
  )
    return result;
  // A little extra time, different for each request, so they do not all return at once.
  await pause(seconds * 1000 + Math.random() * 1000, api.signal);
  return api.signal.aborted ? result : send(args, api, extraOptions);
}

const accountQuery = retry(rawBaseQuery, transientRetryOptions);

let refreshPromise;
let refreshRevision = 0;
let authChange = 0;
let authChanging = false;
let authQueue = Promise.resolve();

export function invalidateAuthRequests() {
  authChange++;
}

// Browser locks coordinate cookies across tabs. The local queue covers older
// browsers; the server also tolerates a brief simultaneous rotation overlap.
function authLock(work) {
  const run = () =>
    globalThis.navigator?.locks?.request
      ? navigator.locks.request("quranscholar-auth", work)
      : work();
  const task = authQueue.then(run, run);
  authQueue = task.catch(() => {});
  return task;
}

// accountChecked: the caller's own /api/auth/me request was just refused, so asking again
// would only repeat that refusal; renewal goes straight to the refresh request.
export function renewSession(
  api,
  extraOptions,
  { accountChecked = false } = {},
) {
  if (refreshPromise) return refreshPromise;
  const version = authChange;
  // One cancelled query must not cancel renewal shared by other requests.
  const refreshApi = { ...api, signal: new AbortController().signal };
  refreshPromise = authLock(async () => {
    if (version !== authChange || authChanging)
      return { error: { status: 401, data: {} } };
    // Another tab may already have refreshed while this one waited for the lock.
    let result = accountChecked
      ? { error: { status: 401, data: {} } }
      : await accountQuery(
          { url: "/api/auth/me", timeout: 10_000 },
          refreshApi,
          extraOptions,
        );
    if (result.error && result.error.status !== 401) return result;
    if (!result.data?.expires || result.data.expires <= Date.now() + 60_000) {
      result = await rawBaseQuery(
        { url: "/api/auth/refresh", method: "POST", timeout: 10_000 },
        refreshApi,
        extraOptions,
      );
    }
    if (version !== authChange) return { error: { status: 401, data: {} } };
    if (result.data?._id && Number.isFinite(result.data.expires)) {
      refreshRevision++;
      api.dispatch({ type: "user/setUser", payload: result.data });
    } else if (result.error?.status === 401) {
      api.dispatch({ type: "user/setUser", payload: null });
    } else if (!result.error) {
      return {
        error: { status: "CUSTOM_ERROR", error: "Invalid session response" },
      };
    }
    return result;
  }).finally(() => {
    refreshPromise = undefined;
  });
  return refreshPromise;
}

export async function apiBaseQuery(args, api, extraOptions) {
  const path = (typeof args === "string" ? args : args.url)
    .replace(/^\//, "")
    .split("?")[0];
  if (
    [
      "api/auth/login",
      "api/auth/google",
      "api/auth/google/link",
      "api/auth/logout",
      "api/auth/delete_profile",
      "api/auth/reset-password",
    ].includes(path)
  ) {
    authChange++;
    authChanging = true;
    try {
      return await authLock(() => rawBaseQuery(args, api, extraOptions));
    } finally {
      authChanging = false;
    }
  }
  const revision = refreshRevision;
  const version = authChange;
  const checkAccount = path === "api/auth/me";
  const method = (
    typeof args === "string" ? "GET" : args.method || "GET"
  ).toUpperCase();
  // Safe reads can recover from a short database/proxy interruption. Never
  // replay writes on a temporary failure: their outcome may be ambiguous.
  const request =
    method === "GET" && (checkAccount || extraOptions?.retryTransientRead)
      ? accountQuery
      : rawBaseQuery;
  const requestArgs = checkAccount
    ? { ...(typeof args === "string" ? { url: args } : args), timeout: 10_000 }
    : args;
  // An expired login is refused before the server reads an upload. On a slow
  // connection the browser then reports a network error instead of 401, so the
  // renewal below never runs. Confirm the login (renewing it if needed) first.
  if (typeof args !== "string" && args.body instanceof FormData) {
    const session = await renewSession(api, extraOptions);
    if (api.signal.aborted || version !== authChange)
      return { error: { status: 401, data: {} } };
    if (session.error) return session;
  }
  let result = await request(requestArgs, api, extraOptions);
  if (version !== authChange) return { error: { status: 401, data: {} } };
  if (
    result.error?.status !== 401 ||
    api.signal.aborted ||
    authChanging ||
    version !== authChange ||
    (path.startsWith("api/auth/") && path !== "api/auth/me")
  )
    return result;
  const renewed =
    revision === refreshRevision
      ? await renewSession(api, extraOptions, { accountChecked: checkAccount })
      : { data: true };
  if (api.signal.aborted || version !== authChange) return result;
  if (renewed.error) return renewed;
  // Authentication middleware rejected the first request before its handler ran.
  // Retry it once; never replay other failures or storage uploads.
  result = await request(requestArgs, api, extraOptions);
  return result;
}
