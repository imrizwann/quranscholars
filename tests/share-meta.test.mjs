import test from "node:test";
import assert from "node:assert/strict";
import {
  createCoursePageHandler,
  createSitemapHandler,
  injectMeta,
  courseMeta,
  STATIC_PATHS,
} from "../api/_lib/share-meta.js";

const env = {
  VITE_PUBLIC_SITE_URL: "https://www.darslearn.example",
  VITE_API_URL: "https://api.darslearn.example",
};
const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <title>DarsLearn | Online courses</title>
    <meta
      name="description"
      content="Generic description"
    />
    <meta property="og:title" content="DarsLearn | Online courses" />
    <meta
      property="og:image"
      content="https://www.darslearn.example/og-darslearn.png"
    />
    <meta property="og:image:width" content="1200" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="module" crossorigin src="/assets/index-abc.js"></script>
  </head>
  <body><div id="root"></div></body>
</html>`;
const course = {
  slug: "recitation-foundations",
  title: 'Recite "with" <confidence> & care',
  shortDescription: "",
  description: "### About\n\nLearn **Tajweed** step by step.",
  shareImagePath:
    "/api/public/recorded-courses/recitation-foundations/share-image?v=0123456789abcdef",
  price: { original: 100, sale: 80, currency: "INR" },
  totalDuration: 5400,
  instructor: { name: "A Teacher" },
  averageRating: 4.5,
  totalReviews: 2,
  level: " Beginner ",
  outcomes: ["Read <with> care", "", 7, " Apply Tajweed rules "],
};

function fakeFetch(routes) {
  const calls = [];
  const fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    const route = routes(url);
    if (route instanceof Error) throw route;
    return route;
  };
  return { fetch, calls };
}
const json = (body, status = 200) => Response.json(body, { status });
const tag = (html, attribute, key) =>
  new RegExp(`<meta ${attribute}="${key}" content="([^"]*)"`).exec(html)?.[1];

test("course pages carry the course's own preview tags and structured data", async () => {
  const { fetch, calls } = fakeFetch((url) =>
    url.endsWith("/index.html")
      ? new Response(indexHtml)
      : json({ success: true, data: { course } }),
  );
  const handler = createCoursePageHandler({ fetch, env });
  const response = await handler(
    new Request(
      "https://www.darslearn.example/api/course-page?slug=recitation-foundations",
    ),
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-cache");
  assert.equal(response.headers.get("cdn-cache-control"), "no-store");
  const html = await response.text();
  const title =
    "Recite &quot;with&quot; &lt;confidence&gt; &amp; care | DarsLearn";
  assert.match(html, new RegExp(`<title>${title}</title>`));
  assert.equal(tag(html, "property", "og:title"), title);
  assert.equal(
    tag(html, "name", "description"),
    "About Learn Tajweed step by step.",
  );
  assert.equal(
    tag(html, "property", "og:url"),
    "https://www.darslearn.example/courses/recitation-foundations",
  );
  assert.equal(
    tag(html, "property", "og:image"),
    `https://api.darslearn.example${course.shareImagePath}`,
  );
  assert.equal(tag(html, "property", "og:image:type"), "image/jpeg");
  assert.match(
    html,
    /<link rel="canonical" href="https:\/\/www\.darslearn\.example\/courses\/recitation-foundations" \/>/,
  );
  // Each tag appears once: the generic ones were replaced, not duplicated.
  for (const key of ["og:title", "og:image", "og:image:width", "description"])
    assert.equal(html.match(new RegExp(`="${key}"`, "g")).length, 1, key);
  assert.equal(html.match(/<title>/g).length, 1);
  assert.doesNotMatch(html, /Generic description|<confidence>/);
  // The app itself still loads.
  assert.match(html, /src="\/assets\/index-abc\.js"/);
  assert.match(html, /<div id="root"><\/div>/);

  const data = JSON.parse(
    /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)[1],
  );
  assert.equal(data["@type"], "Course");
  assert.equal(data.name, course.title);
  assert.deepEqual(data.offers, {
    "@type": "Offer",
    category: "Paid",
    price: "80",
    priceCurrency: "INR",
    url: "https://www.darslearn.example/courses/recitation-foundations",
  });
  assert.equal(data.hasCourseInstance.courseWorkload, "PT1H30M");
  assert.equal(data.educationalLevel, "Beginner");
  assert.deepEqual(data.teaches, ["Read <with> care", "Apply Tajweed rules"]);
  assert.equal(data.hasCourseInstance.instructor.name, "A Teacher");
  assert.deepEqual(data.aggregateRating, {
    "@type": "AggregateRating",
    ratingValue: 4.5,
    reviewCount: 2,
  });
  assert.doesNotMatch(
    /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)[1],
    /<|>/,
  );

  // index.html and the course are reused for the next request.
  await handler(
    new Request(
      "https://www.darslearn.example/api/course-page?slug=recitation-foundations",
    ),
  );
  assert.equal(calls.length, 2);
});

test("unknown courses, bad slugs and API outages fall back to the generic page", async () => {
  let api = "missing";
  const { fetch, calls } = fakeFetch((url) => {
    if (url.endsWith("/index.html")) return new Response(indexHtml);
    if (api === "missing") return json({ message: "Course not found" }, 404);
    if (api === "limited") return json({ message: "Too many" }, 429);
    return new Error("network down");
  });
  const handler = createCoursePageHandler({ fetch, env });
  const page = (slug) =>
    handler(
      new Request(
        `https://www.darslearn.example/api/course-page?slug=${encodeURIComponent(slug)}`,
      ),
    );
  for (const outcome of ["missing", "limited", "down"]) {
    api = outcome;
    const response = await page(`course-${outcome}`);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), indexHtml);
  }
  const before = calls.length;
  for (const slug of ["Bad_Slug", "../secret", "a".repeat(181)])
    assert.equal(await (await page(slug)).text(), indexHtml);
  assert.equal(calls.length, before, "invalid slugs never reach the API");
  // Without a configured API the page is still served.
  const offline = createCoursePageHandler({
    fetch,
    env: { VITE_PUBLIC_SITE_URL: env.VITE_PUBLIC_SITE_URL },
  });
  assert.equal(
    await (
      await offline(
        new Request("https://www.darslearn.example/courses/anything"),
      )
    ).text(),
    indexHtml,
  );
});

test("a missing index.html is a temporary error, not an empty page", async (t) => {
  t.mock.method(console, "error", () => {});
  const { fetch } = fakeFetch(() => new Response("missing", { status: 404 }));
  const response = await createCoursePageHandler({ fetch, env })(
    new Request("https://www.darslearn.example/api/course-page?slug=x"),
  );
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("retry-after"), "5");
});

test("courses without a share image use the site's default image", () => {
  const meta = courseMeta(
    { slug: "a", title: "A", shortDescription: "Short", price: {} },
    { site: env.VITE_PUBLIC_SITE_URL, api: env.VITE_API_URL },
  );
  assert.equal(meta.image, "https://www.darslearn.example/og-darslearn.png");
  assert.equal(meta.imageType, "image/png");
  assert.equal(meta.description, "Short");
  assert.equal("offers" in meta.structured, false);
  // Unexpected paths are never turned into image addresses.
  assert.equal(
    courseMeta(
      { slug: "a", title: "A", shareImagePath: "https://evil.example/x.jpg" },
      { site: env.VITE_PUBLIC_SITE_URL, api: env.VITE_API_URL },
    ).image,
    "https://www.darslearn.example/og-darslearn.png",
  );
  assert.match(injectMeta("<head></head>", meta), /<\/script>\n  <\/head>/);
});

test("the sitemap lists public pages, published courses and teachers", async () => {
  const { fetch, calls } = fakeFetch((url) => {
    const page = Number(new URL(url).searchParams.get("page"));
    if (url.includes("/recorded-courses"))
      return json({
        data: {
          courses:
            page === 1
              ? [{ slug: "first-course" }, { slug: "Bad Slug" }]
              : [{ slug: "second-course" }],
          pagination: { totalPages: 2 },
        },
      });
    return json({
      data: {
        items: [
          { profileUrl: "/instructors/6b1e4b25ed58d794a417fc14" },
          { profileUrl: "https://elsewhere.example/x" },
        ],
        pagination: { totalPages: 1 },
      },
    });
  });
  const handler = createSitemapHandler({ fetch, env });
  const response = await handler(
    new Request("https://www.darslearn.example/api/sitemap"),
  );
  assert.equal(
    response.headers.get("content-type"),
    "application/xml; charset=utf-8",
  );
  const xml = await response.text();
  const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
  assert.deepEqual(locs, [
    ...STATIC_PATHS.map((path) => `https://www.darslearn.example${path}`),
    "https://www.darslearn.example/courses/first-course",
    "https://www.darslearn.example/courses/second-course",
    "https://www.darslearn.example/instructors/6b1e4b25ed58d794a417fc14",
  ]);
  assert.equal(
    locs.some((loc) => /dashboard|learn\/|admin|login/.test(loc)),
    false,
  );
  assert.equal(calls.length, 3);
  await handler(new Request("https://www.darslearn.example/api/sitemap"));
  assert.equal(calls.length, 3, "the list is reused for a few minutes");
});

test("an API outage still returns the static sitemap, never cached", async (t) => {
  t.mock.method(console, "error", () => {});
  const { fetch } = fakeFetch(() => new Error("down"));
  const response = await createSitemapHandler({ fetch, env })(
    new Request("https://www.darslearn.example/api/sitemap"),
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const xml = await response.text();
  assert.equal([...xml.matchAll(/<loc>/g)].length, STATIC_PATHS.length);
});
