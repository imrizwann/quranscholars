import { richTextExcerpt } from "../../src/lib/rich-text/rich-text.js";

// Server-side link previews and sitemap for Vercel Functions. Files in api/_lib
// are shared code, not endpoints. Link crawlers (WhatsApp, Facebook, LinkedIn,
// X) do not run JavaScript, so course pages need their title, description and
// image in the HTML itself. Visitors get the same page as before.

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const INDEX_TTL = 5 * 60_000;
const COURSE_TTL = 60_000;
const CACHE_ENTRIES = 200;
const DEFAULT_IMAGE = "/og-darslearn.png";
const DEFAULT_IMAGE_ALT = "DarsLearn: a clear path to meaningful learning";
const SITE_NAME = "DarsLearn";

// Same browser and CDN rules as every other HTML page (vercel.json): HTML is
// revalidated so a deployment never serves an index.html with missing assets.
const HTML_HEADERS = Object.freeze({
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-cache",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
});

export function httpsOrigin(value) {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}

export const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );

// JSON inside <script> must not be able to close the tag.
const scriptJson = (value) =>
  JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replaceAll(String.fromCharCode(0x2028), "\\u2028")
    .replaceAll(String.fromCharCode(0x2029), "\\u2029");

const isoDuration = (seconds) => {
  const minutes = Math.round(Number(seconds) / 60);
  if (!(minutes > 0)) return null;
  const hours = Math.floor(minutes / 60);
  return `PT${hours ? `${hours}H` : ""}${minutes % 60 ? `${minutes % 60}M` : ""}`;
};

// Title, description, image and structured data for one public course.
export function courseMeta(course, { site, api }) {
  const url = `${site}/courses/${encodeURIComponent(course.slug)}`;
  const description =
    String(course.shortDescription || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 220) ||
    richTextExcerpt(course.description, 200) ||
    "Explore the curriculum, instructor and learning outcomes on DarsLearn.";
  const shareImage =
    api &&
    typeof course.shareImagePath === "string" &&
    /^\/api\/\S+$/.test(course.shareImagePath)
      ? `${api}${course.shareImagePath}`
      : null;
  const price = Number(course.price?.sale ?? course.price?.original);
  const workload = isoDuration(course.totalDuration);
  const instructor = course.instructor?.name;
  const rating = Number(course.averageRating);
  const reviews = Number(course.totalReviews);
  const level = typeof course.level === "string" ? course.level.trim() : "";
  const teaches = (Array.isArray(course.outcomes) ? course.outcomes : [])
    .filter((item) => typeof item === "string" && item.trim())
    .map((item) => item.trim().slice(0, 200))
    .slice(0, 12);
  const structured = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: course.title,
    description,
    url,
    ...(shareImage && { image: shareImage }),
    provider: { "@type": "Organization", name: SITE_NAME, sameAs: site },
    ...(level && { educationalLevel: level }),
    ...(teaches.length && { teaches }),
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: "Online",
      ...(workload && { courseWorkload: workload }),
      ...(instructor && {
        instructor: { "@type": "Person", name: instructor },
      }),
    },
    ...(Number.isFinite(price) &&
      price >= 0 && {
        offers: {
          "@type": "Offer",
          category: price > 0 ? "Paid" : "Free",
          price: String(price),
          priceCurrency: course.price?.currency || "INR",
          url,
        },
      }),
    ...(reviews > 0 &&
      rating > 0 && {
        aggregateRating: {
          "@type": "AggregateRating",
          ratingValue: rating,
          reviewCount: reviews,
        },
      }),
  };
  return {
    title: `${course.title} | ${SITE_NAME}`,
    description,
    url,
    image: shareImage || `${site}${DEFAULT_IMAGE}`,
    imageType: shareImage ? "image/jpeg" : "image/png",
    imageAlt: shareImage ? course.title : DEFAULT_IMAGE_ALT,
    structured,
  };
}

// Replaces the page's generic title and preview tags with the course's.
export function injectMeta(html, meta) {
  const e = escapeHtml;
  const tags = [
    `<title>${e(meta.title)}</title>`,
    `<meta name="description" content="${e(meta.description)}" />`,
    `<link rel="canonical" href="${e(meta.url)}" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${e(meta.title)}" />`,
    `<meta property="og:description" content="${e(meta.description)}" />`,
    `<meta property="og:url" content="${e(meta.url)}" />`,
    `<meta property="og:image" content="${e(meta.image)}" />`,
    `<meta property="og:image:type" content="${e(meta.imageType)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${e(meta.imageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${e(meta.title)}" />`,
    `<meta name="twitter:description" content="${e(meta.description)}" />`,
    `<meta name="twitter:image" content="${e(meta.image)}" />`,
    `<script type="application/ld+json">${scriptJson(meta.structured)}</script>`,
  ];
  const stripped = html
    .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    .replace(
      /<meta\s[^>]*?\b(?:name|property)="(?:description|og:[^"]*|twitter:[^"]*)"[^>]*>\s*/gi,
      "",
    )
    .replace(/<link\s[^>]*?\brel="canonical"[^>]*>\s*/gi, "");
  return stripped.replace(/<\/head>/i, `    ${tags.join("\n    ")}\n  </head>`);
}

function remember(cache, key, value) {
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > CACHE_ENTRIES) cache.delete(cache.keys().next().value);
}

const logFailure = (event, error) =>
  console.error(
    JSON.stringify({ level: "error", event, message: String(error?.message) }),
  );

// GET /courses/:slug (rewritten in vercel.json). Any failure to read the course
// falls back to the generic page, so the course page itself never breaks.
export function createCoursePageHandler({
  fetch: fetchImpl = (...args) => fetch(...args),
  env = process.env,
  now = () => Date.now(),
} = {}) {
  let index = null;
  const courses = new Map();

  async function readIndex(origin) {
    if (index && now() - index.at < INDEX_TTL) return index.html;
    const response = await fetchImpl(new URL("/index.html", origin), {
      headers: { accept: "text/html" },
      signal: AbortSignal.timeout(3000),
    });
    const html = response.ok ? await response.text() : "";
    if (!/<\/head>/i.test(html))
      throw new Error(`index.html unavailable (${response.status})`);
    index = { html, at: now() };
    return html;
  }

  async function readCourse(api, slug) {
    const hit = courses.get(slug);
    if (hit && now() - hit.at < COURSE_TTL) return hit.course;
    try {
      const response = await fetchImpl(
        `${api}/api/public/recorded-courses/${slug}`,
        {
          headers: { accept: "application/json" },
          signal: AbortSignal.timeout(2000),
        },
      );
      // Only a definite answer is cached; outages and rate limits retry soon.
      if (response.status === 404) {
        remember(courses, slug, { course: null, at: now() });
        return null;
      }
      if (!response.ok) return null;
      const course = (await response.json())?.data?.course;
      if (course?.slug !== slug || typeof course.title !== "string")
        return null;
      remember(courses, slug, { course, at: now() });
      return course;
    } catch (error) {
      logFailure("course_page.course_unavailable", error);
      return null;
    }
  }

  return async function coursePage(request) {
    const url = new URL(request.url);
    const slug =
      url.searchParams.get("slug") ??
      /^\/courses\/([^/]+)\/?$/.exec(url.pathname)?.[1] ??
      "";
    let html;
    try {
      html = await readIndex(url.origin);
    } catch (error) {
      logFailure("course_page.index_unavailable", error);
      return new Response(
        "<!doctype html><title>DarsLearn</title><p>Please refresh the page.</p>",
        {
          status: 503,
          headers: { ...HTML_HEADERS, "Retry-After": "5" },
        },
      );
    }
    const site = httpsOrigin(env.VITE_PUBLIC_SITE_URL) || url.origin;
    const api = httpsOrigin(env.VITE_API_URL);
    const course =
      api && slug.length <= 180 && SLUG.test(slug)
        ? await readCourse(api, slug)
        : null;
    return new Response(
      course ? injectMeta(html, courseMeta(course, { site, api })) : html,
      { status: 200, headers: HTML_HEADERS },
    );
  };
}

// Public pages that should appear in search results. Private areas are
// excluded here and in robots.txt.
export const STATIC_PATHS = Object.freeze([
  "/",
  "/courses",
  "/instructors",
  "/get-started",
  "/get-started/instructor",
  "/about",
  "/mission",
  "/contact",
  "/donate",
  "/verify",
  "/course-policy",
  "/privacy",
  "/terms",
  "/instructor-agreement",
  "/ad-choices",
]);

export function sitemapXml(site, paths) {
  const unique = [...new Set(paths)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${unique
    .map((path) => `  <url><loc>${escapeHtml(`${site}${path}`)}</loc></url>`)
    .join("\n")}\n</urlset>\n`;
}

// GET /sitemap.xml (rewritten in vercel.json): the static pages plus every
// published course and public teacher profile, read from the API.
export function createSitemapHandler({
  fetch: fetchImpl = (...args) => fetch(...args),
  env = process.env,
  now = () => Date.now(),
  ttl = 10 * 60_000,
} = {}) {
  let cached = null;

  async function readAll(api, path, pick) {
    const found = [];
    for (let page = 1; page <= 20; page++) {
      const response = await fetchImpl(`${api}${path}?page=${page}&limit=50`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) throw new Error(`${path} returned ${response.status}`);
      const { items, totalPages } = pick((await response.json())?.data);
      found.push(...items);
      if (!items.length || page >= totalPages) break;
    }
    return found;
  }

  return async function sitemap(request) {
    const site =
      httpsOrigin(env.VITE_PUBLIC_SITE_URL) || new URL(request.url).origin;
    const api = httpsOrigin(env.VITE_API_URL);
    let paths = [...STATIC_PATHS];
    let complete = false;
    if (cached && now() - cached.at < ttl) {
      paths = cached.paths;
      complete = true;
    } else if (api) {
      try {
        const [courses, teachers] = await Promise.all([
          readAll(api, "/api/public/recorded-courses", (data) => ({
            items: (data?.courses || [])
              .map((course) => course?.slug)
              .filter((slug) => typeof slug === "string" && SLUG.test(slug))
              .map((slug) => `/courses/${slug}`),
            totalPages: Number(data?.pagination?.totalPages) || 1,
          })),
          readAll(api, "/api/public/instructors", (data) => ({
            items: (data?.items || [])
              .map((teacher) => teacher?.profileUrl)
              .filter(
                (path) =>
                  typeof path === "string" &&
                  /^\/instructors\/[A-Za-z0-9_-]+$/.test(path),
              ),
            totalPages: Number(data?.pagination?.totalPages) || 1,
          })),
        ]);
        paths = [...STATIC_PATHS, ...courses, ...teachers];
        cached = { paths, at: now() };
        complete = true;
      } catch (error) {
        logFailure("sitemap.api_unavailable", error);
      }
    }
    return new Response(sitemapXml(site, paths), {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        // A partial sitemap (API outage) is never kept by caches.
        "Cache-Control": complete
          ? "public, max-age=0, must-revalidate"
          : "no-store",
        "CDN-Cache-Control": complete
          ? "public, s-maxage=600, stale-while-revalidate=3600"
          : "no-store",
      },
    });
  };
}
