// Cloudflare Web Analytics: visit counts without cookies or browser storage.
// It runs only on the live site and only for the public pages that the Meta
// Pixel is also limited to. Lessons, dashboards, admin, certificates and links
// that carry tokens are never reported.
import { isTrackablePath } from "@/features/marketing/ad-tracking.js";

// Public by design: it is visible in the page and only identifies the site.
export const SITE_TOKEN = "0f11ea96246e4931bde883f4394723e7";

const SCRIPT_URL = "https://static.cloudflareinsights.com/beacon.min.js";
const LIVE_HOSTS = new Set(["darslearn.com", "www.darslearn.com"]);

let script = null;
let settings;

// Cloudflare's script reads these when it starts, and its global whenever it
// sends. Taking both away on a private page stops it from reporting anything
// there, such as page speed when the visitor switches to another tab.
function pause() {
  if (!script?.dataset.cfBeacon) return;
  settings = { tag: script.dataset.cfBeacon, global: window.__cfBeacon };
  delete script.dataset.cfBeacon;
  window.__cfBeacon = undefined;
}

function resume() {
  if (!settings) return;
  script.dataset.cfBeacon = settings.tag;
  window.__cfBeacon = settings.global;
  settings = undefined;
}

// Cloudflare counts each address change inside the site as a page view by
// listening to the browser's Navigation API. This listener is added first, so
// it can keep private pages, and changes that stay on the same page (filters
// and # links), from reaching Cloudflare. The navigation itself is unaffected.
function onNavigate(event) {
  if (!event.destination?.sameDocument) return;
  const { pathname } = new URL(event.destination.url);
  if (!isTrackablePath(pathname)) {
    pause();
    event.stopImmediatePropagation();
    return;
  }
  resume();
  if (pathname === window.location.pathname) event.stopImmediatePropagation();
}

// Called on every route change; it loads the counter once, on the first public
// page, and keeps it quiet on private ones. Returns whether it has loaded.
export function startVisitorAnalytics(pathname, token = SITE_TOKEN) {
  if (script) {
    if (isTrackablePath(pathname)) resume();
    else pause();
    return true;
  }
  if (
    !/^[a-f0-9]{32}$/.test(token) ||
    !LIVE_HOSTS.has(window.location.hostname) ||
    !isTrackablePath(pathname)
  )
    return false;
  // Older browsers without the Navigation API count only the first page, since
  // private pages could not be kept out there.
  const followsPages = Boolean(window.navigation?.addEventListener);
  if (followsPages) window.navigation.addEventListener("navigate", onNavigate);
  script = document.createElement("script");
  script.type = "module";
  script.src = SCRIPT_URL;
  script.dataset.cfBeacon = JSON.stringify({ token, spa: followsPages });
  document.head.appendChild(script);
  return true;
}
