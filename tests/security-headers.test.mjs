import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { POST } from "../api/csp-report.js";

const config = JSON.parse(await readFile("vercel.json", "utf8"));
const endpoint = "https://www.darslearn.com/api/csp-report";
const policyName = "content-security-policy-report-only";

function headersFor(path) {
  const headers = new Map();
  for (const rule of config.headers) {
    if (!new RegExp("^" + rule.source + "$").test(path)) continue;
    for (const { key, value } of rule.headers) {
      const name = key.toLowerCase();
      assert(!headers.has(name), "duplicate header " + key);
      headers.set(name, value);
    }
  }
  return headers;
}

test("protect documents and direct course previews without enforcing resource or popup policies", () => {
  for (const path of [
    "/",
    "/index.html",
    "/courses",
    "/courses/example",
    "/login",
    "/register",
    "/learn/example/lesson",
    "/admin",
    "/instructor/courses",
    "/api/course-page",
    "/api/course-page/",
  ]) {
    const h = headersFor(path);
    assert.equal(h.get("x-content-type-options"), "nosniff");
    assert.equal(h.get("x-frame-options"), "DENY");
    assert.equal(h.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.equal(
      h.get("permissions-policy"),
      "camera=(), microphone=(), geolocation=(), usb=(), serial=(), hid=(), accelerometer=(), gyroscope=(), magnetometer=()",
    );
    assert.equal(h.get("reporting-endpoints"), 'security="/api/csp-report"');
    assert.equal(
      h.get("cross-origin-opener-policy-report-only"),
      'same-origin-allow-popups; report-to="security"',
    );
    assert(h.has(policyName), path);
    for (const header of [
      "content-security-policy",
      "cross-origin-opener-policy",
      "cross-origin-embedder-policy",
      "cross-origin-resource-policy",
      "strict-transport-security",
    ])
      assert(!h.has(header), header);
  }
});

test("do not override asset caching, API response policies or credential handling", () => {
  for (const path of [
    "/assets/chunk.js",
    "/assets/styles.css",
    "/api",
    "/api/visitor-region",
    "/api/csp-report",
    "/api/sitemap",
    "/api/course-page-preview",
  ]) {
    assert.deepEqual(
      [...headersFor(path)],
      [["x-content-type-options", "nosniff"]],
      path,
    );
  }
});

const directives = new Map();
for (const item of headersFor("/").get(policyName).split(";")) {
  const [name, ...values] = item.trim().split(/\s+/);
  assert(!directives.has(name), "duplicate CSP directive " + name);
  directives.set(name, values);
}

test("report-only CSP models sign-in, checkout, analytics, HLS, uploads and local previews", () => {
  for (const name of [
    "default-src",
    "base-uri",
    "form-action",
    "manifest-src",
    "font-src",
  ])
    assert.deepEqual(directives.get(name), ["'self'"]);
  for (const name of ["frame-ancestors", "object-src", "script-src-attr"])
    assert.deepEqual(directives.get(name), ["'none'"]);
  assert.deepEqual(directives.get("report-to"), ["security"]);
  assert.deepEqual(directives.get("report-uri"), ["/api/csp-report"]);
  assert(!directives.has("script-src-elem"));
  const expected = {
    "script-src": [
      "'self'",
      "https://accounts.google.com/gsi/client",
      "https://checkout.razorpay.com/v1/checkout.js",
      "https://connect.facebook.net",
      "https://static.cloudflareinsights.com/beacon.min.js",
    ],
    "frame-src": [
      "https://accounts.google.com/gsi/",
      "https://api.razorpay.com",
    ],
    "style-src": ["'self'", "https://accounts.google.com/gsi/style"],
    "connect-src": [
      "'self'",
      "https://api.darslearn.com",
      "wss://api.darslearn.com",
      "https://video.darslearn.com",
      "https://accounts.google.com/gsi/",
      "https://www.facebook.com",
      "https://cloudflareinsights.com/cdn-cgi/rum",
    ],
    "img-src": [
      "'self'",
      "blob:",
      "data:",
      "https://video.darslearn.com",
      "https://www.facebook.com",
    ],
    "media-src": ["'self'", "blob:", "https://video.darslearn.com"],
    "worker-src": ["'self'", "blob:"],
  };
  for (const [directive, values] of Object.entries(expected)) {
    for (const value of values)
      assert(
        directives.get(directive)?.includes(value),
        directive + " needs " + value,
      );
  }
  const storage = directives
    .get("img-src")
    .find((s) =>
      /^https:\/\/[a-z0-9-]+\.[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/.test(
        s,
      ),
    );
  assert(storage && directives.get("connect-src").includes(storage));
  for (const [directive, sources] of directives) {
    for (const source of sources) {
      assert(
        !source.includes("*") &&
          !source.includes("?") &&
          !["https:", "http:", "'unsafe-eval'", "'report-sample'"].includes(
            source,
          ),
        directive,
      );
      if (directive !== "style-src") assert.notEqual(source, "'unsafe-inline'");
    }
  }
});

function checkPrefetch(html) {
  const scripts = [
    ...html.replace(/\r\n?/g, "\n").matchAll(/<script>([\s\S]*?)<\/script>/gi),
  ];
  assert.equal(scripts.length, 1);
  const [, script] = scripts[0];
  assert.match(script, /__darslearnCourse/);
  const hash = createHash("sha256").update(script).digest("base64");
  assert(
    directives.get("script-src").includes("'sha256-" + hash + "'"),
    "Review the new course prefetch hash before rollout",
  );
}

test("prefetch hashes match builds with both supported production API URL spellings", async () => {
  const html = await readFile("index.html", "utf8");
  for (const suffix of ["", "/"])
    checkPrefetch(
      html.replaceAll("%VITE_API_URL%", "https://api.darslearn.com" + suffix),
    );
  if (process.env.CHECK_BUILT_CSP === "1")
    checkPrefetch(await readFile("dist/index.html", "utf8"));
});

const legacy = "application/csp-report";
const modern = "application/reports+json";
function submit(data, type = modern, headers = {}) {
  return POST(
    new Request(endpoint, {
      method: "POST",
      headers: { "content-type": type, ...headers },
      body: typeof data === "string" ? data : JSON.stringify(data),
    }),
  );
}

test("report collector only emits fixed, deduplicated categories and never student or URL data", async (t) => {
  const log = t.mock.method(console, "info", () => {});
  const url = "https://www.darslearn.com/reset/private?code=private";
  const response = await submit(
    {
      "csp-report": {
        "document-uri": url,
        "effective-directive": "script-src-elem",
        "blocked-uri": "inline",
        "script-sample": "private",
      },
    },
    legacy,
  );
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(await response.text(), "");
  const report = {
    type: "csp-violation",
    url,
    body: {
      effectiveDirective: "connect-src",
      blockedURL: "https://private.razorpay.com/anything?private",
      sample: "private",
    },
  };
  const batch = [
    report,
    report,
    { type: "coop", url, body: { property: "private" } },
    {
      ...report,
      url: "https://different.example/private",
      body: { effectiveDirective: "media-src", blockedURL: "inline" },
    },
    { ...report, body: { effectiveDirective: "private" } },
    {
      ...report,
      body: {
        effectiveDirective: "img-src",
        blockedURL: "https://private.example/signed?key=private",
      },
    },
  ];
  assert.equal((await submit(batch, modern + "; charset=utf-8")).status, 204);
  assert.deepEqual(
    log.mock.calls.map((call) => call.arguments),
    [
      ["browser-policy", "script-src-elem inline"],
      ["browser-policy", "connect-src razorpay"],
      ["browser-policy", "coop"],
      ["browser-policy", "img-src other"],
    ],
  );
});

test("report handler rejects foreign submissions, invalid formats and oversized streams", async () => {
  assert.equal((await submit({}, "application/json")).status, 415);
  assert.equal(
    (await submit([], modern, { "sec-fetch-site": "cross-site" })).status,
    403,
  );
  assert.equal((await submit("{")).status, 400);
  assert.equal((await submit(null)).status, 400);
  assert.equal((await submit({})).status, 400);
  assert.equal((await submit(Array(21).fill({}))).status, 400);
  assert.equal(
    (await submit([], modern, { "content-length": "1000000" })).status,
    413,
  );
  assert.equal((await submit("x".repeat(32769))).status, 413);
});

test("per-instance intake budget caps work and resets after a minute", async (t) => {
  const now = Date.now() + 120000;
  const time = t.mock.method(Date, "now", () => now);
  for (let i = 0; i < 120; i++) assert.equal((await submit([])).status, 204);
  assert.equal((await submit([])).status, 429);
  time.mock.mockImplementation(() => now + 60000);
  assert.equal((await submit([])).status, 204);
});
