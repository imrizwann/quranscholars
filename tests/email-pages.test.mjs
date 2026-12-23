import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { writeFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";

function installDom() {
  const dom = new JSDOM(
    "<!doctype html><html><head></head><body><div id='root'></div></body></html>",
    { url: "https://www.example.test/", pretendToBeVisual: true },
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
  for (const key of [
    "requestAnimationFrame",
    "cancelAnimationFrame",
    "getComputedStyle",
  ])
    globalThis[key] = dom.window[key].bind(dom.window);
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
  const output = resolve("tests", `email-pages-fixture-${randomUUID()}.mjs`);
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

async function mount(Page, api, path = "/") {
  const store = configureStore({
    reducer: {
      user: () => ({ user: null }),
      [api.reducerPath]: api.reducer,
    },
    middleware: (defaults) => defaults().concat(api.middleware),
  });
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(document.getElementById("root"));
  const settle = async () => {
    for (let i = 0; i < 20; i++)
      await act(() => new Promise((r) => setTimeout(r, 10)));
  };
  await act(async () =>
    root.render(
      React.createElement(
        Provider,
        { store },
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(Page),
        ),
      ),
    ),
  );
  await settle();
  return {
    text: () => document.body.textContent,
    button: (name) =>
      [...document.querySelectorAll("button")].find(
        (item) =>
          item.getAttribute("aria-label") === name ||
          item.textContent.trim() === name,
      ),
    async click(element) {
      await act(async () => element.click());
      await settle();
    },
    async close() {
      await act(async () => root.unmount());
      store.dispatch(api.util.resetApiState());
    },
  };
}

const failure = (status, message) =>
  Response.json({ success: false, message }, { status });

test(
  "unsubscribe page changes nothing until a button is pressed, and can be undone",
  { timeout: 30_000 },
  async () => {
    const dom = installDom();
    const previousFetch = globalThis.fetch;
    const { default: Page, api } = await bundle(
      "export {default} from './src/pages/legal/EmailPreferences.jsx'; export {default as api} from './src/services/api/user/userAuthApis.js';",
    );
    const calls = [];
    let broken = false;
    globalThis.fetch = async (request) => {
      const url = new URL(request.url);
      const body = await request.json();
      calls.push([request.method, url.pathname, body]);
      assert.equal(url.search, "", "the token never goes into an address");
      if (broken) return failure(500, "Internal details");
      return Response.json({
        success: true,
        data: {
          category: "reminders",
          label: "reminders",
          subscribed: body.subscribed ?? true,
        },
      });
    };
    let page;
    try {
      page = await mount(
        Page,
        api,
        "/email-preferences#token=user1.reminders.s",
      );
      assert.deepEqual(calls, [
        [
          "POST",
          "/api/public/email-preferences",
          { token: "user1.reminders.s" },
        ],
      ]);
      assert.match(page.text(), /You receive reminders/);

      broken = true;
      await page.click(page.button("Unsubscribe from reminders"));
      assert.ok(document.querySelector('[role="alert"]'));
      assert.match(page.text(), /You receive reminders/, "not shown as saved");
      assert.doesNotMatch(page.text(), /Internal details/);

      broken = false;
      await page.click(page.button("Unsubscribe from reminders"));
      assert.deepEqual(calls.at(-1), [
        "PUT",
        "/api/public/email-preferences",
        { token: "user1.reminders.s", subscribed: false },
      ]);
      assert.match(page.text(), /You are unsubscribed from reminders/);
      assert.equal(document.querySelector('[role="alert"]'), null);

      await page.click(page.button("Receive reminders again"));
      assert.equal(calls.at(-1)[2].subscribed, true);
      assert.match(page.text(), /You receive reminders/);
    } finally {
      await page?.close();
      globalThis.fetch = previousFetch;
      dom.window.close();
    }
  },
);

test(
  "unsubscribe page explains a link that is missing its token or is not valid",
  { timeout: 30_000 },
  async () => {
    const dom = installDom();
    const previousFetch = globalThis.fetch;
    const { default: Page, api } = await bundle(
      "export {default} from './src/pages/legal/EmailPreferences.jsx'; export {default as api} from './src/services/api/user/userAuthApis.js';",
    );
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      return failure(
        404,
        "This unsubscribe link is not valid. Open the link from your email again, or contact us.",
      );
    };
    let page;
    try {
      page = await mount(Page, api, "/email-preferences");
      assert.equal(calls, 0);
      assert.match(page.text(), /unsubscribe link is not valid/);
      assert.equal(document.querySelector("button"), null);
      await page.close();

      page = await mount(Page, api, "/email-preferences#token=wrong");
      assert.equal(calls, 1);
      assert.match(page.text(), /unsubscribe link is not valid/);
      assert.equal(document.querySelector("button"), null);
    } finally {
      await page?.close();
      globalThis.fetch = previousFetch;
      dom.window.close();
    }
  },
);

test(
  "admin Emails page: master switch waits for setup, each kind has its own switch, figures and test button",
  { timeout: 30_000 },
  async () => {
    const dom = installDom();
    const previousFetch = globalThis.fetch;
    const { default: Page, api } = await bundle(
      "export {default} from './src/pages/instructor/AdminEmails.jsx'; export {default as api} from './src/services/api/revenueApi.js';",
    );
    const at = "2026-12-20T09:00:00.000Z";
    const writes = [];
    const overview = {
      switch: { enabled: false, updatedAt: null },
      setup: {
        provider: "resend",
        sending: true,
        database: false,
        oneClickUnsubscribe: false,
        testMode: true,
        testRecipients: 1,
        testAddressAllowed: false,
      },
      limit: { perDay: 30, sentToday: 4 },
      retentionDays: 180,
      types: [
        {
          type: "checkout_reminder",
          label: "Unfinished checkout reminder",
          description: "One reminder.",
          enabled: false,
          updatedAt: null,
          counts: { pending: 2, sending: 1, sent: 9, failed: 5, cancelled: 7 },
          results: { label: "Bought afterwards", count: 6 },
        },
      ],
      recent: [
        {
          label: "Unfinished checkout reminder",
          status: "cancelled",
          reason: "already_paid",
          at,
        },
        {
          label: "Unfinished checkout reminder",
          status: "failed",
          reason: "http_422",
          at,
        },
        {
          label: "Unfinished checkout reminder",
          status: "failed",
          reason: "something_new",
          at,
        },
      ],
    };
    globalThis.fetch = async (request) => {
      const url = new URL(request.url);
      if (request.method === "GET") {
        assert.equal(url.pathname, "/api/admin/emails");
        return Response.json({ success: true, data: overview });
      }
      assert.equal(request.headers.get("X-CSRF-Protection"), "1");
      const body = await request.json();
      writes.push([request.method, url.pathname, body]);
      if (url.pathname.endsWith("/switch")) {
        const target =
          body.type === "email" ? overview.switch : overview.types[0];
        target.enabled = body.enabled;
      }
      return Response.json({ success: true, data: body });
    };
    let page;
    try {
      page = await mount(Page, api);
      assert.match(page.text(), /migrate:indexes/);
      assert.match(page.text(), /Set API_PUBLIC_URL/);
      assert.match(page.text(), /only to the 1 address in/);
      assert.match(page.text(), /4 of 30 sent in the last 24 hours/);
      assert.equal(
        page.button("All optional emails").disabled,
        true,
        "cannot turn on before setup",
      );
      assert.deepEqual(
        [...document.querySelectorAll("th")].map((item) => item.textContent),
        ["Sent", "Bought afterwards", "Waiting", "Failed", "Not needed"],
      );
      assert.deepEqual(
        [...document.querySelectorAll("td")].map((item) => item.textContent),
        ["9", "6", "3", "5", "7"],
      );
      assert.match(page.text(), /They had already bought a course/);
      assert.match(page.text(), /refused it \(422\)/);
      assert.match(page.text(), /Unknown reason/);

      await page.click(page.button("Unfinished checkout reminder"));
      assert.match(page.text(), /nothing is sent while the master switch is/);
      assert.equal(page.button("Send me a test").disabled, true);
      assert.match(page.text(), /Real reminders do not need it/);
      overview.setup.testAddressAllowed = true;
      await page.click(page.button("Unfinished checkout reminder"));
      await page.click(page.button("Unfinished checkout reminder"));
      assert.doesNotMatch(page.text(), /Real reminders do not need it/);
      writes.length = 1;
      await page.click(page.button("Send me a test"));
      overview.setup.database = true;
      await page.click(page.button("Unfinished checkout reminder"));
      assert.equal(page.button("All optional emails").disabled, false);
      await page.click(page.button("All optional emails"));
      assert.equal(
        page.button("All optional emails").getAttribute("aria-checked"),
        "true",
      );
      const type = "checkout_reminder";
      assert.deepEqual(writes, [
        ["PUT", "/api/admin/emails/switch", { type, enabled: true }],
        ["POST", "/api/admin/emails/test", { type }],
        ["PUT", "/api/admin/emails/switch", { type, enabled: false }],
        ["PUT", "/api/admin/emails/switch", { type: "email", enabled: true }],
      ]);

      overview.setup.database = false;
      await page.click(page.button("Unfinished checkout reminder"));
      assert.equal(
        page.button("All optional emails").disabled,
        false,
        "can always be turned off",
      );
    } finally {
      await page?.close();
      globalThis.fetch = previousFetch;
      dom.window.close();
    }
  },
);

test(
  "registered users table: status, filters, and one email to one person after a preview",
  { timeout: 30_000 },
  async () => {
    const dom = installDom();
    const previousFetch = globalThis.fetch;
    const { default: Page, api } = await bundle(
      "export {default} from './src/pages/instructor/AdminMarketing.jsx'; export {default as api} from './src/services/api/revenueApi.js';",
    );
    const person = (n, fields) => ({
      _id: String(n).repeat(24),
      name: `Person ${n}`,
      email: `p${n}@example.test`,
      joinedAt: "2026-12-10T00:00:00.000Z",
      adTrackingOptOut: false,
      source: null,
      status: "registered",
      lastEmail: null,
      emailBlocked: null,
      ...fields,
    });
    const emails = {
      on: true,
      types: [
        { type: "first_lesson", label: "Free lesson invitation" },
        { type: "any_questions", label: "Offer of help" },
      ],
    };
    const learners = [
      person(1),
      person(2, {
        status: "purchased",
        emailBlocked: "already_paid",
        lastEmail: { label: "Offer of help", at: "2026-12-11T00:00:00.000Z" },
      }),
      person(3, { status: "checkout", emailBlocked: "unsubscribed" }),
    ];
    const queries = [];
    const sends = [];
    let answer = { status: "refused", reason: "sent_recently" };
    globalThis.fetch = async (request) => {
      const url = new URL(request.url);
      const ok = (data) => Response.json({ success: true, data });
      if (url.pathname.endsWith("/preview"))
        return ok(
          url.searchParams.get("type") === "first_lesson"
            ? {
                allowed: true,
                subject: "Start with a free lesson",
                text: "Hello <b>Person</b>,\n\nWatch it.",
              }
            : { allowed: false, reason: "course_unavailable" },
        );
      if (url.pathname.endsWith("/send")) {
        assert.equal(request.headers.get("X-CSRF-Protection"), "1");
        sends.push([url.pathname, await request.json()]);
        return ok(answer);
      }
      if (url.pathname === "/api/admin/marketing")
        return failure(500, "not needed here");
      assert.equal(url.pathname, "/api/admin/marketing/learners");
      queries.push(url.search);
      return ok({ learners, emails, page: 1, total: 3, pages: 1 });
    };
    let page;
    try {
      page = await mount(Page, api);
      const text = page.text();
      assert.match(text, /Registered users and where they came from/);
      assert.match(text, /Showing 1-3 of 3 people/);
      assert.deepEqual(
        queries,
        ["?page=1&pageSize=20"],
        "default filters are left out",
      );
      const rows = [...document.querySelectorAll("tbody tr")];
      assert.match(rows[0].textContent, /Registered.*Send email/);
      assert.match(rows[1].textContent, /Purchased.*Offer of help, /);
      assert.doesNotMatch(rows[1].textContent, /Send email|already/);
      assert.match(
        rows[2].textContent,
        /Checkout not finished.*They unsubscribed/,
      );
      assert.deepEqual(
        [...document.querySelectorAll(".mk-filters button")].map((item) => [
          item.getAttribute("aria-label"),
          item.textContent.trim(),
        ]),
        [
          ["Status: Everyone", "Status"],
          ["Source: Any", "Source"],
          ["Emailed: Any", "Emailed"],
          ["Sort: Newest first", "Newest first"],
        ],
        "unused filters show their name, and there is nothing to clear",
      );

      await page.click(page.button("Send email to Person 1"));
      assert.match(page.text(), /It goes to p1@example\.test/);
      assert.match(page.text(), /Hello <b>Person<\/b>/, "shown as plain text");
      assert.equal(sends.length, 0, "opening the preview sends nothing");
      await page.click(page.button("Send"));
      assert.deepEqual(sends, [
        [
          `/api/admin/emails/people/${"1".repeat(24)}/send`,
          { type: "first_lesson" },
        ],
      ]);
      assert.ok(
        document.querySelector('[role="dialog"]'),
        "stays open if refused",
      );
      answer = { status: "sent" };
      await page.click(page.button("Send"));
      assert.equal(document.querySelector('[role="dialog"]'), null);

      emails.on = false;
      const search = document.querySelector('input[type="search"]');
      Object.getOwnPropertyDescriptor(
        dom.window.HTMLInputElement.prototype,
        "value",
      ).set.call(search, "person");
      await act(async () =>
        search.dispatchEvent(new dom.window.Event("input", { bubbles: true })),
      );
      await page.click(page.button("Search"));
      assert.equal(queries.at(-1), "?page=1&pageSize=20&search=person");
      assert.match(
        page.text(),
        /turn on All optional emails on the Emails page/,
      );
      assert.equal(page.button("Send email to Person 1"), undefined);
    } finally {
      await page?.close();
      globalThis.fetch = previousFetch;
      dom.window.close();
    }
  },
);

test(
  "a link from Operations opens the registered users table filtered to unfinished checkouts",
  { timeout: 30_000 },
  async () => {
    const dom = installDom();
    const previousFetch = globalThis.fetch;
    const { default: Page, api } = await bundle(
      "export {default} from './src/pages/instructor/AdminMarketing.jsx'; export {default as api} from './src/services/api/revenueApi.js';",
    );
    const queries = [];
    globalThis.fetch = async (request) => {
      const url = new URL(request.url);
      if (url.pathname === "/api/admin/marketing")
        return failure(500, "not needed here");
      queries.push(url.search);
      return Response.json({
        success: true,
        data: { learners: [], emails: {}, page: 1, total: 0, pages: 1 },
      });
    };
    let page;
    try {
      page = await mount(Page, api, "/admin/marketing?status=checkout");
      assert.deepEqual(queries, ["?page=1&pageSize=20&status=checkout"]);
      assert.ok(
        document.querySelector(
          '.mk-filters button[aria-label="Status: Checkout not finished"]',
        ),
      );
      await page.close();
      queries.length = 0;
      page = await mount(Page, api, "/admin/marketing?status=unknown");
      assert.deepEqual(queries, ["?page=1&pageSize=20"], "unknown is ignored");
    } finally {
      await page?.close();
      globalThis.fetch = previousFetch;
      dom.window.close();
    }
  },
);
