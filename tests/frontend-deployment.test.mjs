import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";

test("direct API requests preserve cookies, CSRF and playback while Vercel only serves the frontend", async () => {
  const output = resolve("tests", `deployment-fixture-${randomUUID()}.mjs`);
  const compiled = await build({
    entryPoints: ["src/services/api/base-query.js"],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    packages: "external",
    define: {
      "import.meta.env": JSON.stringify({
        VITE_API_URL: "https://api.darslearn.com",
      }),
    },
  });
  await writeFile(output, compiled.outputFiles[0].text);
  const originalFetch = globalThis.fetch,
    OriginalRequest = globalThis.Request;
  const origin = "https://darslearn.com",
    apiOrigin = "https://api.darslearn.com";
  const requests = [];
  try {
    // Browser Request resolves relative URLs against the current page's origin.
    globalThis.Request = class extends OriginalRequest {
      constructor(input, init) {
        super(typeof input === "string" ? new URL(input, origin) : input, init);
      }
    };
    globalThis.fetch = async (req) => {
      requests.push(req);
      return Response.json({ success: true });
    };
    const { apiBaseQuery } = await import(pathToFileURL(output));
    const api = { signal: new AbortController().signal, getState: () => ({}) };
    await apiBaseQuery(
      {
        url: "api/auth/login",
        method: "POST",
        body: { email: "test@example.com", password: "test-password" },
      },
      api,
      {},
    );
    await apiBaseQuery({ url: "/api/auth/refresh", method: "POST" }, api, {});
    await apiBaseQuery(
      "/api/learning/courses/course/sections/section/lessons/lesson/playback",
      api,
      {},
    );
    assert.equal(requests[0].url, `${apiOrigin}/api/auth/login`);
    assert.equal(requests[1].url, `${apiOrigin}/api/auth/refresh`);
    assert.equal(
      requests[2].url,
      `${apiOrigin}/api/learning/courses/course/sections/section/lessons/lesson/playback`,
    );
    for (const req of requests) {
      assert.equal(req.credentials, "include");
      assert.equal(
        req.headers.get("x-playback-service"),
        null,
        "server secret is never a browser header",
      );
    }
    assert.equal(requests[0].headers.get("x-csrf-protection"), "1");
    assert.equal(requests[1].headers.get("x-csrf-protection"), "1");
    const config = JSON.parse(await readFile("vercel.json", "utf8"));
    // No API proxy on the frontend host: besides the app fallback, rewrites only
    // reach this project's own Vercel Functions (link previews and sitemap).
    assert.deepEqual(
      config.rewrites.map((rule) => [rule.source, rule.destination]),
      [
        ["/sitemap.xml", "/api/sitemap"],
        ["/courses/:slug", "/api/course-page?slug=:slug"],
        [config.rewrites.at(-1).source, "/index.html"],
      ],
      "no API or sharing proxy remains on the frontend host",
    );
    assert(!config.headers.some((rule) => rule.source === "/api/:path*"));
    // People get the same fast, cached page as the rest of the site; only link
    // previews and search engines get the course page with its title and image.
    const coursePage = config.rewrites[1];
    assert.equal(coursePage.has.length, 1);
    assert.equal(coursePage.has[0].type, "header");
    assert.equal(coursePage.has[0].key, "user-agent");
    const readsPreviews = new RegExp(`^${coursePage.has[0].value}$`);
    for (const agent of [
      "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      "Mozilla/5.0 (compatible; Facebot/1.0)",
      "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
      "WhatsApp/2.23.20.0 A",
      "Twitterbot/1.0",
      "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)",
      "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
      "TelegramBot (like TwitterBot)",
      "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
      "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0",
    ])
      assert(readsPreviews.test(agent), agent);
    for (const agent of [
      "Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      // Facebook and Instagram open ad links in their own browser.
      "Mozilla/5.0 (Linux; Android 13; RMX3511 Build/TP1A.220905.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.48.79;]",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/490.0.0.39.106;FBBV/680000000;FBDV/iPhone14,7;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBCR/;FBID/phone;FBLC/en_GB;FBOP/5]",
      "Mozilla/5.0 (Linux; Android 14; 23106RN0DA Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 Instagram 357.0.0.25.101 Android",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      "Mozilla/5.0 (Linux; Android 12; CUBOT_X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    ])
      assert.equal(readsPreviews.test(agent), false, agent);
    const fallback = config.rewrites.at(-1);
    const spaPath = new RegExp(`^${fallback.source}$`);
    for (const path of [
      "/",
      "/profile",
      "/instructor/courses/course-id",
      "/learn/course/lesson",
      "/api-help",
    ])
      assert(spaPath.test(path), path);
    for (const path of [
      "/assets",
      "/assets/Profile-old.js",
      "/assets/missing.css",
      "/api",
      "/api/auth/me",
      "/api/learning/course/playback",
    ])
      assert.equal(spaPath.test(path), false, `Do not return HTML for ${path}`);
    const documentHeaders = Object.fromEntries(
      config.headers
        .find((rule) => rule.source === fallback.source)
        .headers.map(({ key, value }) => [key, value]),
    );
    assert.equal(documentHeaders["Cache-Control"], "no-cache");
    assert.equal(documentHeaders["CDN-Cache-Control"], "no-store");
    assert.equal(documentHeaders["Vercel-CDN-Cache-Control"], "no-store");
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.Request = OriginalRequest;
    await unlink(output);
  }
});
