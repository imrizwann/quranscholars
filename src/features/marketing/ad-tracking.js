// Meta Pixel helpers. The API decides whether tracking is allowed (admin switch,
// country, opt-out); this file only loads the Pixel when told to and keeps it to
// public pages. Nothing here ever sends names, emails or course progress.

// Public pages only. Lessons, dashboards, admin, certificates (they show names)
// and links that carry tokens (password reset, email verification) never load it.
const TRACKABLE_PATHS = [
  /^\/$/,
  /^\/courses\/?$/,
  /^\/courses\/[^/]+\/?$/,
  /^\/instructors(\/[^/]+)?\/?$/,
  /^\/(about|mission|contact|donate)\/?$/,
  /^\/get-started(\/(student|instructor))?\/?$/,
  /^\/(login|register)\/?$/,
  /^\/(privacy|course-policy|terms)\/?$/,
  /^\/services(\/[a-z-]+)?\/?$/,
];

export function isTrackablePath(pathname) {
  return (
    typeof pathname === "string" &&
    TRACKABLE_PATHS.some((pattern) => pattern.test(pathname))
  );
}

// Deterministic event IDs, shared with the API's Conversions API events so Meta
// counts each action once.
export const pixelEventId = {
  registration: (userId) => `reg_${userId}`,
  checkout: (intentId) => `ic_${intentId}`,
  purchase: (intentId) => `pur_${intentId}`,
};

// ---------- Ad source (UTM parameters and Meta click ID) ----------

const SOURCE_KEY = "darslearn:ad-source";
const SOURCE_DAYS = 90;
const UTM_FIELDS = {
  utm_source: "utmSource",
  utm_medium: "utmMedium",
  utm_campaign: "utmCampaign",
  utm_content: "utmContent",
  utm_term: "utmTerm",
};
// Read once at start-up, before any navigation removes the ad link's parameters.
const landing =
  typeof window === "undefined"
    ? null
    : { pathname: window.location.pathname, search: window.location.search };

const clip = (value, max) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : "";

export function sourceFromUrl(location, now = Date.now()) {
  if (!location) return null;
  const params = new URLSearchParams(location.search || "");
  const source = {};
  for (const [param, field] of Object.entries(UTM_FIELDS)) {
    const value = clip(params.get(param), 150);
    if (value) source[field] = value;
  }
  const fbclid = params.get("fbclid") || "";
  if (/^[A-Za-z0-9_-]{10,500}$/.test(fbclid)) source.fbclid = fbclid;
  if (!Object.keys(source).length) return null;
  return {
    ...source,
    landingPath: clip(location.pathname, 300) || "/",
    firstSeenAt: now,
  };
}

// Called only after the API allowed tracking. The latest ad visit wins, so a
// learner who clicks a newer campaign is credited to it.
export function rememberAdSource(location = landing, now = Date.now()) {
  const source = sourceFromUrl(location, now);
  if (!source) return null;
  try {
    localStorage.setItem(
      SOURCE_KEY,
      JSON.stringify({ ...source, expiresAt: now + SOURCE_DAYS * 864e5 }),
    );
  } catch {
    /* Private mode or storage disabled: nothing to remember. */
  }
  return source;
}

// Sent with sign-up. Returns undefined when there is nothing (or it expired).
export function readAdSource(now = Date.now()) {
  try {
    const stored = JSON.parse(localStorage.getItem(SOURCE_KEY) || "null");
    if (!stored || typeof stored !== "object" || !(stored.expiresAt > now)) {
      localStorage.removeItem(SOURCE_KEY);
      return undefined;
    }
    const source = { ...stored };
    delete source.expiresAt;
    return source;
  } catch {
    return undefined;
  }
}

export function forgetAdSource() {
  try {
    localStorage.removeItem(SOURCE_KEY);
  } catch {
    /* Nothing stored. */
  }
}

// ---------- Visitor region (Vercel function) ----------

let regionRequest;
// Makes sure the signed region cookie exists before the API is asked. Only the
// deployed site has the Vercel function; locally the API uses META_DEV_COUNTRY.
export function ensureRegion() {
  if (!import.meta.env.PROD || typeof document === "undefined")
    return Promise.resolve();
  if (/(?:^|;\s*)dl_region=/.test(document.cookie)) return Promise.resolve();
  regionRequest ??= fetch("/api/visitor-region", {
    credentials: "same-origin",
    cache: "no-store",
  })
    .catch(() => {})
    .then(() => {});
  return regionRequest;
}

// ---------- Meta Pixel ----------

let activePixel = null;

function installPixel(pixelId) {
  const w = window;
  if (!w.fbq) {
    // Meta's standard loader, written out so nothing is evaluated from a string.
    const fbq = function (...args) {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    };
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    w.fbq = fbq;
    if (!w._fbq) w._fbq = fbq;
    // A single-page app sends its own PageView on route changes.
    fbq.disablePushState = true;
    fbq.allowDuplicatePageViews = true;
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(script);
  }
  w.fbq("consent", "grant");
  if (w.fbq.initialisedFor !== pixelId) {
    // No automatic button or form tracking, and no automatic advanced matching:
    // identifiers go to Meta only from our server, hashed.
    w.fbq("set", "autoConfig", false, pixelId);
    w.fbq("init", pixelId);
    w.fbq.initialisedFor = pixelId;
  }
}

// Called by MetaPixel with the API's decision. null stops all further sending.
export function setPixel(pixelId) {
  if (typeof window === "undefined") return;
  if (pixelId && /^\d{5,20}$/.test(pixelId)) {
    installPixel(pixelId);
    activePixel = pixelId;
  } else if (activePixel) {
    window.fbq?.("consent", "revoke");
    activePixel = null;
  }
}

export function pixelActive() {
  return Boolean(activePixel && typeof window !== "undefined" && window.fbq);
}

export function trackPageView() {
  if (pixelActive()) window.fbq("track", "PageView");
}

// Standard events with the event ID the server uses for the same action.
// data holds only the order amount and currency, taken from the API's response.
export function trackPixelEvent(name, eventId, data) {
  if (!pixelActive() || !eventId) return;
  window.fbq("track", name, data || {}, { eventID: eventId });
}

// "Course viewed" lets Meta find people interested in a course who did not buy.
// Only the course ID and its public price are sent, never its name.
export function courseView(course) {
  const { current, currency } = course?.price || {};
  return {
    sent: false,
    data: {
      ...(course?.id && { content_ids: [course.id], content_type: "product" }),
      ...(Number.isFinite(current) && currency && { value: current, currency }),
    },
  };
}

// The course and the API's decision load separately, in either order. The view
// waits here until both are ready and is dropped when the visitor leaves.
let currentView = null;

export function sendCourseView() {
  if (!pixelActive() || !currentView || currentView.sent) return;
  currentView.sent = true;
  window.fbq("track", "ViewContent", currentView.data);
}

export function openCourseView(view) {
  currentView = view;
  sendCourseView();
  return () => {
    if (currentView === view) currentView = null;
  };
}

// Purchase must be counted once even if the payment page re-renders or reloads.
export function trackPurchaseOnce(intentId, data) {
  if (!pixelActive() || !intentId) return;
  const key = `darslearn:pixel-purchase:${intentId}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
  } catch {
    /* Meta also removes duplicates by event ID. */
  }
  trackPixelEvent("Purchase", pixelEventId.purchase(intentId), data);
}

export function orderValue(payment) {
  if (
    !payment ||
    !Number.isSafeInteger(payment.amountMinor) ||
    typeof payment.currency !== "string"
  )
    return undefined;
  const exponent = { JPY: 0, KWD: 3 }[payment.currency] ?? 2;
  return {
    value: Number((payment.amountMinor / 10 ** exponent).toFixed(exponent)),
    currency: payment.currency,
  };
}
