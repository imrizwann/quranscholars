import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { writeFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHmac, randomUUID } from "node:crypto";
import process from "node:process";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";
import { GET as visitorRegion } from "../api/visitor-region.js";

function installDom() {
  const dom = new JSDOM(
    "<!doctype html><html><head></head><body><div id='root'></div></body></html>",
    { url: "https://www.example.test/courses", pretendToBeVisual: true },
  );
  for (const key of [
    "window",
    "document",
    "navigator",
    "localStorage",
    "Node",
    "Element",
    "HTMLElement",
    "HTMLInputElement",
    "HTMLButtonElement",
    "Document",
    "ShadowRoot",
    "MutationObserver",
    "Event",
    "MouseEvent",
    "KeyboardEvent",
  ])
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value: key === "window" ? dom.window : dom.window[key],
    });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(
    dom.window,
  );
  globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(
    dom.window,
  );
  globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
  dom.window.matchMedia = (query) => ({
    matches: false,
    media: query,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  });
  return dom;
}

async function bundle(contents) {
  const output = resolve("tests", `meta-tracking-fixture-${randomUUID()}.mjs`);
  const compiled = await build({
    stdin: { contents, resolveDir: process.cwd() },
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    packages: "external",
    jsx: "automatic",
    alias: { "@": resolve("src") },
    loader: { ".css": "empty" },
    define: {
      "import.meta.env": JSON.stringify({
        VITE_API_URL: "https://api.example.test",
        PROD: false,
      }),
    },
  });
  await writeFile(output, compiled.outputFiles[0].text);
  try {
    return await import(pathToFileURL(output));
  } finally {
    await unlink(output).catch(() => {});
  }
}

test("the Pixel runs only on public pages, never on lessons, dashboards, admin, certificates or token links", async () => {
  installDom();
  const { isTrackablePath } = await bundle(
    "export * from './src/features/marketing/ad-tracking.js';",
  );
  for (const path of [
    "/",
    "/courses",
    "/courses/quran-recitation",
    "/instructors",
    "/instructors/teacher",
    "/about",
    "/contact",
    "/login",
    "/register",
    "/get-started/student",
    "/privacy",
  ])
    assert.equal(isTrackablePath(path), true, path);
  for (const path of [
    "/learn/quran-recitation",
    "/learn/quran-recitation/lesson1",
    "/dashboard",
    "/dashboard/learning",
    "/my-learning",
    "/admin/marketing",
    "/instructor/courses",
    "/profile",
    "/verify",
    "/verify/ABC123",
    "/reset-password",
    "/verify-email",
    "/share/courses/x",
    "/ad-choices",
    "/email-preferences",
    "/courses/a/b",
    undefined,
  ])
    assert.equal(isTrackablePath(path), false, String(path));
});

test("ad source: UTM and Meta click ID are captured, limited, expire after 90 days and are forgotten after sign-up", async () => {
  installDom();
  const { rememberAdSource, readAdSource, forgetAdSource, sourceFromUrl } =
    await bundle("export * from './src/features/marketing/ad-tracking.js';");
  const now = Date.UTC(2026, 11, 14);
  assert.equal(
    sourceFromUrl({ pathname: "/courses", search: "?ref=friend" }),
    null,
  );
  const saved = rememberAdSource(
    {
      pathname: "/courses/quran-recitation",
      search: `?utm_source=facebook&utm_medium=paid_social&utm_campaign=${"x".repeat(200)}&fbclid=IwAR1testClickId_abc&email=a@b.c`,
    },
    now,
  );
  assert.equal(saved.utmSource, "facebook");
  assert.equal(saved.utmCampaign.length, 150);
  assert.equal(saved.fbclid, "IwAR1testClickId_abc");
  assert.equal(saved.landingPath, "/courses/quran-recitation");
  assert.equal("email" in saved, false);
  assert.deepEqual(readAdSource(now + 1000), saved);
  assert.equal(readAdSource(now + 91 * 864e5), undefined);
  rememberAdSource({ pathname: "/", search: "?fbclid=<script>bad" }, now);
  assert.equal(readAdSource(now), undefined, "invalid click IDs are ignored");
  rememberAdSource({ pathname: "/", search: "?utm_source=ig" }, now);
  forgetAdSource();
  assert.equal(readAdSource(now), undefined);
});

test("Pixel: no automatic form tracking, matching event IDs, Purchase once, and opt-out stops sending", async () => {
  installDom();
  const tracking = await bundle(
    "export * from './src/features/marketing/ad-tracking.js';",
  );
  tracking.trackPageView();
  assert.equal(window.fbq, undefined, "nothing loads before the API allows it");
  tracking.setPixel("not-a-pixel");
  assert.equal(window.fbq, undefined);
  tracking.setPixel("123456789012345");
  const script = document.querySelector("script");
  assert.equal(script.src, "https://connect.facebook.net/en_US/fbevents.js");
  assert.equal(window.fbq.disablePushState, true);
  tracking.trackPageView();
  tracking.trackPixelEvent(
    "InitiateCheckout",
    tracking.pixelEventId.checkout("order1"),
    tracking.orderValue({ amountMinor: 9950, currency: "INR" }),
  );
  tracking.trackPurchaseOnce("order1", { value: 99.5, currency: "INR" });
  tracking.trackPurchaseOnce("order1", { value: 99.5, currency: "INR" });
  const calls = window.fbq.queue.map((args) => [...args]);
  assert.deepEqual(calls.slice(0, 4), [
    ["consent", "grant"],
    ["set", "autoConfig", false, "123456789012345"],
    ["init", "123456789012345"],
    ["track", "PageView"],
  ]);
  assert.deepEqual(calls[4], [
    "track",
    "InitiateCheckout",
    { value: 99.5, currency: "INR" },
    { eventID: "ic_order1" },
  ]);
  assert.equal(
    calls.filter((call) => call[1] === "Purchase").length,
    1,
    "Purchase is sent once per order",
  );
  assert.deepEqual(calls.at(-1)[3], { eventID: "pur_order1" });
  assert.equal(
    JSON.stringify(calls).includes("@"),
    false,
    "no email or personal data",
  );
  tracking.setPixel(null);
  const before = window.fbq.queue.length;
  tracking.trackPageView();
  tracking.trackPixelEvent("Purchase", "pur_order2", {});
  assert.deepEqual([...window.fbq.queue.at(-1)], ["consent", "revoke"]);
  assert.equal(window.fbq.queue.length, before);
  assert.equal(tracking.orderValue({ amountMinor: 1, currency: 5 }), undefined);
  assert.deepEqual(
    tracking.orderValue({ amountMinor: 1500, currency: "JPY" }),
    {
      value: 1500,
      currency: "JPY",
    },
  );
});

test("ViewContent: once per course visit, whichever loads first, without the course name", async () => {
  installDom();
  const tracking = await bundle(
    "export * from './src/features/marketing/ad-tracking.js';",
  );
  const views = () =>
    (window.fbq?.queue || [])
      .map((args) => [...args])
      .filter((call) => call[1] === "ViewContent");
  const course = {
    id: "course1",
    title: "Learn Quran with Tajweed",
    price: { original: 1499, sale: 599, current: 599, currency: "INR" },
  };

  // The course loads before the API's decision: the view waits for it.
  const view = tracking.courseView(course);
  let leave = tracking.openCourseView(view);
  assert.equal(window.fbq, undefined);
  tracking.setPixel("123456789012345");
  tracking.sendCourseView();
  assert.deepEqual(views(), [
    [
      "track",
      "ViewContent",
      {
        content_ids: ["course1"],
        content_type: "product",
        value: 599,
        currency: "INR",
      },
    ],
  ]);

  // Strict Mode remounts and the re-check after login must not repeat it.
  leave();
  leave = tracking.openCourseView(view);
  tracking.setPixel(null);
  tracking.setPixel("123456789012345");
  tracking.sendCourseView();
  assert.equal(views().length, 1);
  leave();

  // The decision is already known: a new visit is sent straight away.
  leave = tracking.openCourseView(tracking.courseView(course));
  assert.equal(views().length, 2);
  leave();

  // Opted out: nothing is sent, and a view left behind is never sent later.
  tracking.setPixel(null);
  leave = tracking.openCourseView(tracking.courseView(course));
  leave();
  tracking.setPixel("123456789012345");
  tracking.sendCourseView();
  assert.equal(views().length, 2);

  assert.deepEqual(tracking.courseView({ id: "free", price: {} }).data, {
    content_ids: ["free"],
    content_type: "product",
  });
  assert.deepEqual(tracking.courseView(undefined).data, {});
});

test("Vercel region function signs the visitor's country in the API's format", async () => {
  const secret = "region-secret-for-tests-with-32-characters";
  const previous = { ...process.env };
  try {
    process.env.GEO_COOKIE_SECRET = secret;
    process.env.GEO_COOKIE_DOMAIN = "darslearn.com";
    const call = (host, country) =>
      visitorRegion(
        new Request(`https://${host}/api/visitor-region`, {
          headers: {
            host,
            ...(country !== undefined && { "x-vercel-ip-country": country }),
          },
        }),
      );
    const response = call("www.darslearn.com", "in");
    const cookie = response.headers.get("set-cookie");
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    const [, value] = /^dl_region=([^;]+)/.exec(cookie);
    const [version, country, expiry, signature] = value.split(".");
    assert.equal(version, "v1");
    assert.equal(country, "IN");
    assert.ok(Number(expiry) > Date.now() / 1000);
    assert.equal(
      signature,
      createHmac("sha256", secret)
        .update(`v1.${country}.${expiry}`)
        .digest("base64url"),
    );
    assert.match(cookie, /; Secure; Domain=darslearn\.com$/);
    assert.doesNotMatch(cookie, /HttpOnly/);
    assert.match(
      call("www.darslearn.com", "<x>").headers.get("set-cookie"),
      /^dl_region=v1\.XX\./,
    );
    assert.match(
      call("www.darslearn.com").headers.get("set-cookie"),
      /^dl_region=v1\.XX\./,
    );
    assert.doesNotMatch(
      call("darslearn-preview.vercel.app", "IN").headers.get("set-cookie"),
      /Domain=/,
    );
    process.env.GEO_COOKIE_SECRET = "short";
    const unset = call("www.darslearn.com", "IN");
    assert.equal(unset.headers.get("set-cookie"), null);
    assert.deepEqual(await unset.json(), { ready: false });
  } finally {
    process.env = previous;
  }
});

test(
  "admin Marketing page shows setup, delivery, learner sources as plain text, and toggles opt-out",
  { timeout: 30_000 },
  async () => {
    const dom = installDom();
    const previousFetch = globalThis.fetch;
    const { AdminMarketing, revenueApi } = await bundle(
      "export {default as AdminMarketing} from './src/pages/instructor/AdminMarketing.jsx'; export {default as revenueApi} from './src/services/api/revenueApi.js';",
    );
    const puts = [];
    const reads = [];
    let optedOut = false;
    let refuse = false;
    globalThis.fetch = async (request) => {
      const url = new URL(request.url);
      assert.equal(url.origin, "https://api.example.test");
      if (request.method === "PUT") {
        assert.equal(request.headers.get("X-CSRF-Protection"), "1");
        const body = await request.json();
        puts.push({ path: url.pathname, body });
        optedOut = body.optOut;
        return Response.json({ success: true, data: { optOut: body.optOut } });
      }
      reads.push(url.pathname);
      if (refuse) return Response.json({}, { status: 503 });
      if (url.pathname === "/api/admin/marketing")
        return Response.json({
          success: true,
          data: {
            switch: { enabled: false, updatedAt: null },
            setup: {
              pixel: true,
              conversionsApi: false,
              regionCheck: false,
              testEventCode: true,
              database: false,
              graphApiVersion: "v26.0",
            },
            yourBrowser: {
              country: null,
              verified: false,
              cookiePresent: true,
            },
            events: {
              CompleteRegistration: { sent: 3, pending: 1, failed: 0 },
              InitiateCheckout: { sent: 2 },
              Purchase: { sent: 1, failed: 2 },
            },
            retentionDays: 14,
            recentFailures: [
              {
                name: "Purchase",
                reason: "http_400_100",
                at: new Date().toISOString(),
              },
            ],
          },
        });
      assert.equal(url.pathname, "/api/admin/marketing/learners");
      return Response.json({
        success: true,
        data: {
          learners: [
            {
              _id: "a".repeat(24),
              name: "Aisha",
              email: "aisha@example.test",
              joinedAt: "2026-12-10T00:00:00.000Z",
              adTrackingOptOut: optedOut,
              source: {
                source: "<img src=x onerror=alert(1)>",
                medium: "paid_social",
                campaign: "launch",
                landingPath: "/courses/quran",
                metaClick: true,
              },
            },
          ],
          page: 1,
          pageSize: 20,
          total: 1,
          pages: 1,
        },
      });
    };
    const store = configureStore({
      reducer: {
        user: () => ({ user: { _id: "admin1", role: "admin" } }),
        [revenueApi.reducerPath]: revenueApi.reducer,
      },
      middleware: (defaults) => defaults().concat(revenueApi.middleware),
    });
    const { createRoot } = await import("react-dom/client");
    const root = createRoot(document.getElementById("root"));
    try {
      await act(async () =>
        root.render(
          React.createElement(
            Provider,
            { store },
            React.createElement(
              MemoryRouter,
              null,
              React.createElement(AdminMarketing),
            ),
          ),
        ),
      );
      const settle = async () => {
        for (let i = 0; i < 20; i++)
          await act(() => new Promise((r) => setTimeout(r, 10)));
      };
      await settle();
      const text = document.body.textContent;
      assert.match(text, /Conversions API token is missing/);
      assert.match(text, /Visitor region check is missing/);
      assert.match(text, /META_TEST_EVENT_CODE is set/);
      assert.match(text, /Database indexes are missing/);
      assert.match(
        text,
        /GEO_COOKIE_SECRET differs between Vercel and the API/,
      );
      assert.match(text, /Meta rejected it \(400_100\)/);
      const master = document.querySelector('[aria-label="Meta tracking"]');
      assert.equal(master.getAttribute("aria-checked"), "false");
      assert.equal(master.disabled, true, "cannot turn on before setup");
      assert.match(text, /<img src=x onerror=alert\(1\)> \/ paid_social/);
      assert.equal(
        document.querySelector("img"),
        null,
        "campaign values are rendered as text, never HTML",
      );
      assert.match(text, /Campaign: launch/);
      assert.match(text, /Showing 1-1 of 1 person/);
      assert.equal(
        document.querySelector('[aria-label="Registered user pages"]'),
        null,
        "no page buttons when everyone fits on one page",
      );
      assert.match(text, /Meta ad click/);
      const toggle = document.querySelector(
        '[aria-label="Ad measurement for Aisha"]',
      );
      assert.equal(toggle.getAttribute("aria-checked"), "true");
      await act(async () => toggle.click());
      await settle();
      assert.deepEqual(puts, [
        {
          path: `/api/admin/marketing/learners/${"a".repeat(24)}/ad-tracking`,
          body: { optOut: true },
        },
      ]);
      assert.equal(
        document
          .querySelector('[aria-label="Ad measurement for Aisha"]')
          .getAttribute("aria-checked"),
        "false",
      );
      // Each refresh button asks only for its own section.
      for (const [label, path] of [
        ["Refresh server events", "/api/admin/marketing"],
        ["Refresh registered users", "/api/admin/marketing/learners"],
      ]) {
        const button = document.querySelector(`[aria-label="${label}"]`);
        reads.length = 0;
        await act(async () => {
          button.click();
          button.click();
        });
        await settle();
        assert.deepEqual(reads, [path]);
        assert.equal(button.disabled, false);
      }
      // A failed refresh keeps what was already on the page.
      refuse = true;
      await act(async () =>
        document
          .querySelector('[aria-label="Refresh registered users"]')
          .click(),
      );
      await settle();
      assert.match(document.body.textContent, /aisha@example\.test/);
    } finally {
      await act(async () => root.unmount());
      globalThis.fetch = previousFetch;
      dom.window.close();
    }
  },
);

test(
  "registered users: 20 per page, page buttons, and the count of who is shown",
  { timeout: 30_000 },
  async () => {
    const dom = installDom();
    const previousFetch = globalThis.fetch;
    const { AdminMarketing, revenueApi, pageButtons } = await bundle(
      "export {default as AdminMarketing} from './src/pages/instructor/AdminMarketing.jsx'; export {pageButtons} from './src/lib/page-buttons.js'; export {default as revenueApi} from './src/services/api/revenueApi.js';",
    );
    assert.deepEqual(pageButtons(1, 1), [1]);
    assert.deepEqual(pageButtons(1, 3), [1, 2, 3]);
    assert.deepEqual(pageButtons(1, 9), [1, 2, "gap-9", 9]);
    assert.deepEqual(pageButtons(5, 9), [1, "gap-4", 4, 5, 6, "gap-9", 9]);
    assert.deepEqual(pageButtons(3, 9), [1, 2, 3, 4, "gap-9", 9]);
    assert.deepEqual(pageButtons(9, 9), [1, "gap-8", 8, 9]);
    const asked = [];
    globalThis.fetch = async (request) => {
      const url = new URL(request.url);
      if (url.pathname === "/api/admin/marketing")
        return Response.json({}, { status: 503 });
      const page = Number(url.searchParams.get("page"));
      const pageSize = Number(url.searchParams.get("pageSize"));
      asked.push([page, pageSize]);
      const total = 45;
      const first = (page - 1) * pageSize;
      return Response.json({
        success: true,
        data: {
          learners: Array.from(
            { length: Math.max(0, Math.min(pageSize, total - first)) },
            (_, index) => ({
              _id: String(first + index + 1).padStart(24, "0"),
              name: `Person ${first + index + 1}`,
              email: `person${first + index + 1}@example.test`,
              joinedAt: "2026-12-10T00:00:00.000Z",
              adTrackingOptOut: false,
              source: null,
            }),
          ),
          page,
          pageSize,
          total,
          pages: Math.ceil(total / pageSize),
        },
      });
    };
    const store = configureStore({
      reducer: {
        user: () => ({ user: { _id: "admin1", role: "admin" } }),
        [revenueApi.reducerPath]: revenueApi.reducer,
      },
      middleware: (defaults) => defaults().concat(revenueApi.middleware),
    });
    const { createRoot } = await import("react-dom/client");
    const root = createRoot(document.getElementById("root"));
    const settle = async () => {
      for (let i = 0; i < 20; i++)
        await act(() => new Promise((r) => setTimeout(r, 10)));
    };
    const rows = () =>
      [...document.querySelectorAll(".mk-learners tbody th")].map(
        (cell) => cell.textContent,
      );
    const button = (label) =>
      document.querySelector(`.mk-page-nav [aria-label="${label}"]`);
    try {
      await act(async () =>
        root.render(
          React.createElement(
            Provider,
            { store },
            React.createElement(
              MemoryRouter,
              null,
              React.createElement(AdminMarketing),
            ),
          ),
        ),
      );
      await settle();
      assert.deepEqual(asked, [[1, 20]]);
      assert.equal(rows().length, 20);
      assert.equal(rows()[0], "Person 1");
      assert.match(document.body.textContent, /Showing 1-20 of 45 people/);
      assert.equal(button("Page 1").getAttribute("aria-current"), "page");
      assert.ok(button("Page 3"), "the last page has a button");
      assert.equal(button("Previous page").disabled, true);
      await act(async () => button("Next page").click());
      await settle();
      assert.deepEqual(asked.at(-1), [2, 20]);
      assert.equal(rows()[0], "Person 21");
      assert.match(document.body.textContent, /Showing 21-40 of 45 people/);
      await act(async () => button("Page 3").click());
      await settle();
      assert.equal(rows().length, 5);
      assert.match(document.body.textContent, /Showing 41-45 of 45 people/);
      assert.equal(button("Next page").disabled, true);
      assert.equal(button("Page 3").getAttribute("aria-current"), "page");
      assert.match(
        document.querySelector('[aria-label^="Rows per page"]').textContent,
        /20/,
      );
    } finally {
      await act(async () => root.unmount());
      globalThis.fetch = previousFetch;
      dom.window.close();
    }
  },
);
