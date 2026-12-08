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
import {
  certificateDate,
  certificateNameError,
  certificateVerifyUrl,
  cleanCertificateName,
  fitText,
  usesOtherScript,
} from "../src/features/certificates/certificate-format.js";

test("certificate names allow real spellings and refuse links, digits and hidden characters", () => {
  for (const name of [
    "Sara Khan",
    "Mohd. Rizwan",
    "Aisha O'Neil",
    "Al-Hashimi",
    "محمد رضوان",
    "सारा ख़ान",
    "José",
  ])
    assert.equal(certificateNameError(name), "", name);
  for (const name of [
    "",
    "  ",
    "S",
    "Sara1",
    "www.example.com/x",
    "a@b.com",
    "<b>Sara</b>",
    "Sara‮Khan",
    "-Sara",
    "a".repeat(81),
  ])
    assert.notEqual(certificateNameError(name), "", JSON.stringify(name));
  assert.equal(cleanCertificateName("  Sara   Khan "), "Sara Khan");
});

test("certificate dates, links and text sizes match the PDF", () => {
  assert.equal(
    certificateDate("2026-11-29T20:00:00Z"),
    "30 November 2026",
    "the business time zone decides the date",
  );
  assert.equal(certificateDate("not a date"), "Date unavailable");
  globalThis.window = { location: { origin: "http://localhost:3001" } };
  assert.equal(
    certificateVerifyUrl("DL-1", "https://www.darslearn.com"),
    "https://www.darslearn.com/verify/DL-1",
  );
  for (const site of [undefined, "", "http://insecure.example", "not a url"])
    assert.equal(
      certificateVerifyUrl("DL-1", site),
      "http://localhost:3001/verify/DL-1",
    );
  assert.equal(fitText("Sara Khan", 78, 36, 24), 78);
  assert.equal(fitText("x".repeat(80), 78, 36, 24), 36);
  assert.equal(usesOtherScript("Şükrü O'Neil-Smith"), false);
  assert.equal(usesOtherScript("محمد"), true);
});

const CODE = "DL-7K3M-9QXT-2HFB",
  COURSE = "6b099b1cce806d44d64e10d0";
const certificate = {
  code: CODE,
  status: "valid",
  learnerName: "Sara Khan",
  courseTitle: "Learn to Recite",
  instructorName: "Teacher",
  completedAt: "2026-11-29T10:00:00Z",
  issuedAt: "2026-12-01T10:00:00Z",
  templateVersion: 1,
  courseId: COURSE,
};

test(
  "certificate screens offer, issue, download and verify only what the API confirms",
  { timeout: 30_000 },
  async () => {
    const dom = new JSDOM(
      "<!doctype html><html><body><div id='root'></div></body></html>",
      { url: "https://www.example.test/", pretendToBeVisual: true },
    );
    for (const key of [
      "window",
      "document",
      "navigator",
      "Node",
      "Element",
      "HTMLElement",
      "HTMLInputElement",
      "HTMLButtonElement",
      "HTMLAnchorElement",
      "Document",
      "ShadowRoot",
      "MutationObserver",
      "Event",
      "MouseEvent",
      "localStorage",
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
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
    });
    dom.window.HTMLElement.prototype.getAnimations = () => [];
    const opened = [];
    dom.window.HTMLAnchorElement.prototype.click = function () {
      opened.push(this.href);
    };
    const { createRoot } = await import("react-dom/client");
    const { MemoryRouter, Routes, Route, useLocation } =
      await import("react-router-dom");
    const output = resolve("tests", `certificates-fixture-${randomUUID()}.mjs`),
      previousFetch = globalThis.fetch,
      previousTimeout = globalThis.setTimeout;
    // Long request timeouts must not keep the finished test process open.
    globalThis.setTimeout = (work, ms, ...args) => {
      const timer = previousTimeout(work, ms, ...args);
      if (ms > 5000) timer.unref?.();
      return timer;
    };
    let root;
    try {
      const compiled = await build({
        stdin: {
          contents:
            "export {default as Offer} from './src/features/certificates/CourseCertificate.jsx'; export {default as List} from './src/pages/certificates/Certificates.jsx'; export {default as View} from './src/pages/certificates/CertificateView.jsx'; export {default as Verify} from './src/pages/certificates/VerifyCertificate.jsx'; export {default as api} from './src/services/api/user/learnerApi.js'; export {default as paymentApi} from './src/services/api/user/paymentApi.js'; export {default as courseApi} from './src/services/api/courses/courses.api.js';",
          resolveDir: process.cwd(),
        },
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
            VITE_PUBLIC_SITE_URL: "https://www.example.test",
          }),
        },
      });
      await writeFile(output, compiled.outputFiles[0].text);
      const mod = await import(pathToFileURL(output));
      const slices = [mod.api, mod.paymentApi, mod.courseApi];
      let status, handlers, calls;
      globalThis.fetch = async (request) => {
        const { pathname } = new URL(request.url);
        calls.push(`${request.method} ${pathname}`);
        const handler = handlers[`${request.method} ${pathname}`];
        if (!handler)
          return Response.json(
            { success: false, userMessage: "Not found" },
            { status: 404 },
          );
        const result = handler(
          request.method === "POST" ? await request.text() : "",
        );
        return result instanceof Response
          ? result
          : Response.json({ success: true, data: result });
      };
      let location;
      const Where = () => {
        location = useLocation().pathname;
        return null;
      };
      const show = async (path, element, route = path) => {
        if (root) await act(async () => root.unmount());
        calls = [];
        root = createRoot(document.getElementById("root"));
        const store = configureStore({
          reducer: {
            user: () => ({ user: { _id: "account1", role: "user" } }),
            ...Object.fromEntries(
              slices.map((slice) => [slice.reducerPath, slice.reducer]),
            ),
          },
          middleware: (defaults) =>
            defaults().concat(...slices.map((slice) => slice.middleware)),
        });
        await act(async () =>
          root.render(
            React.createElement(
              Provider,
              { store },
              React.createElement(
                MemoryRouter,
                { initialEntries: [path] },
                React.createElement(Where),
                React.createElement(
                  Routes,
                  null,
                  React.createElement(Route, { path: route, element }),
                  React.createElement(Route, {
                    path: "*",
                    element: React.createElement("p", null, "other page"),
                  }),
                ),
              ),
            ),
          ),
        );
      };
      const text = () => document.body.textContent;
      const settle = async (condition) => {
        for (let i = 0; i < 300; i++) {
          await act(async () => {
            await new Promise((done) => setTimeout(done, 10));
          });
          if (condition()) return;
        }
        assert.fail(`UI did not settle: ${text()}`);
      };
      const button = (label) =>
        [...document.querySelectorAll("button")].find(
          (item) => item.textContent.trim() === label,
        );
      const press = (label) => act(async () => button(label).click());

      // Nothing is offered until the API says so, and an error never offers one.
      const statusPath = `/api/learner/courses/${COURSE}/certificate`;
      status = {
        certificate: null,
        courseTitle: "Learn to Recite",
        canIssue: false,
        suggestedName: "Sara Khan",
      };
      handlers = { [`GET ${statusPath}`]: () => status };
      await show("/", React.createElement(mod.Offer, { courseId: COURSE }));
      await settle(() => calls.length === 1);
      assert.equal(document.getElementById("root").textContent, "");
      await show(
        "/",
        React.createElement(mod.Offer, { courseId: COURSE, explain: true }),
      );
      await settle(() => /Finish every lesson/.test(text()));
      handlers = {};
      await show("/", React.createElement(mod.Offer, { courseId: COURSE }));
      await settle(() => calls.length === 1);
      assert.equal(button("Get your certificate"), undefined);

      // Issuing validates first, sends only the cleaned name, once, and opens the certificate.
      const bodies = [];
      status = { ...status, canIssue: true };
      handlers = {
        [`GET ${statusPath}`]: () => status,
        [`POST ${statusPath}`]: (body) => {
          bodies.push(JSON.parse(body));
          return bodies.length === 1
            ? Response.json(
                {
                  success: false,
                  userMessage:
                    "Complete every lesson in this course to get your certificate.",
                },
                { status: 403 },
              )
            : certificate;
        },
      };
      await show("/", React.createElement(mod.Offer, { courseId: COURSE }));
      await settle(() => button("Get your certificate"));
      await press("Get your certificate");
      await settle(() => document.querySelector("input[name=name]"));
      const input = document.querySelector("input[name=name]");
      assert.equal(input.value, "Sara Khan");
      const type = (value) =>
        act(async () => {
          Object.getOwnPropertyDescriptor(
            dom.window.HTMLInputElement.prototype,
            "value",
          ).set.call(input, value);
          input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
        });
      await type("Sara1");
      await press("Create certificate");
      assert.match(
        document.querySelector("[role=alert]").textContent,
        /letters/,
      );
      assert.equal(bodies.length, 0);
      await type("  Sara   Khan ");
      await press("Create certificate");
      await settle(() => /Complete every lesson/.test(text()));
      assert.equal(location, "/", "a refusal keeps the learner's typed name");
      assert.equal(input.value, "  Sara   Khan ");
      await act(async () => {
        button("Create certificate").click();
        button("Create certificate").click();
      });
      await settle(() => location === `/dashboard/certificates/${CODE}`);
      assert.deepEqual(bodies, [{ name: "Sara Khan" }, { name: "Sara Khan" }]);

      // The list links valid certificates only; a withdrawn one points to support.
      handlers = {
        "GET /api/learner/certificates": () => ({
          items: [
            certificate,
            {
              ...certificate,
              code: "DL-0000-1111-2222",
              courseTitle: "Second",
              status: "revoked",
            },
          ],
          pagination: { limit: 12, hasNextPage: false, nextCursor: null },
        }),
      };
      await show("/dashboard/certificates", React.createElement(mod.List));
      await settle(() => /Second/.test(text()));
      assert.ok(
        document.querySelector(`a[href="/dashboard/certificates/${CODE}"]`),
      );
      assert.equal(
        document.querySelector(
          'a[href="/dashboard/certificates/DL-0000-1111-2222"]',
        ),
        null,
      );
      assert.match(text(), /Withdrawn/);
      await show(
        "/dashboard/certificates?course=not-an-id",
        React.createElement(mod.List),
        "/dashboard/certificates",
      );
      await settle(() => /Second/.test(text()));
      assert.deepEqual(
        calls,
        ["GET /api/learner/certificates"],
        "an invalid course is never requested",
      );

      // Download repeats while preparing, then opens only an HTTPS link.
      const own = `/api/learner/certificates/${CODE}`;
      let downloads = 0,
        reply;
      handlers = {
        [`GET ${own}`]: () => certificate,
        [`POST ${own}/download`]: () => {
          downloads++;
          return reply();
        },
      };
      await show(
        `/dashboard/certificates/${CODE}`,
        React.createElement(mod.View),
        "/dashboard/certificates/:code",
      );
      await settle(() => button("Download PDF"));
      reply = () =>
        downloads < 2
          ? { state: "preparing", retryAfterSeconds: 1 }
          : { state: "ready", url: "https://files.example.test/a.pdf" };
      await press("Download PDF");
      await settle(() => button("Preparing your certificate"));
      assert.deepEqual(opened, []);
      await settle(() => opened.length === 1);
      assert.deepEqual(opened, ["https://files.example.test/a.pdf"]);
      assert.equal(downloads, 2);
      await settle(() => button("Download PDF"));
      reply = () => ({ state: "ready", url: "javascript:alert(1)" });
      await press("Download PDF");
      await settle(() => document.querySelector("[role=alert]"));
      assert.equal(opened.length, 1, "an unsafe link is never opened");
      reply = () =>
        Response.json(
          {
            success: false,
            code: "PDF_UNAVAILABLE",
            userMessage:
              "Your certificate is safe, but PDF downloads are not available right now. Please try again later.",
          },
          { status: 503 },
        );
      await press("Download PDF");
      await settle(() => /Your certificate is safe/.test(text()));
      reply = () => ({ state: "preparing", retryAfterSeconds: 1 });
      downloads = 0;
      await press("Download PDF");
      await settle(() => button("Preparing your certificate"));
      await act(async () => root.unmount());
      root = null;
      await new Promise((done) => setTimeout(done, 1300));
      assert.equal(downloads, 1, "leaving the page stops waiting");
      handlers = {
        [`GET ${own}`]: () => ({ ...certificate, status: "revoked" }),
      };
      await show(
        `/dashboard/certificates/${CODE}`,
        React.createElement(mod.View),
        "/dashboard/certificates/:code",
      );
      await settle(() => /withdrawn/.test(text()));
      assert.equal(button("Download PDF"), undefined);

      // Public verification never shows details for withdrawn or unknown certificates.
      const verify = async (code, result) => {
        handlers = { [`GET /api/public/certificates/${code}`]: () => result };
        await show(
          `/verify/${code}`,
          React.createElement(mod.Verify),
          "/verify/:code",
        );
      };
      await verify(CODE, certificate);
      await settle(() => /This certificate is genuine/.test(text()));
      assert.match(text(), /not a degree, licence or ijazah/);
      await verify("DL-0000-1111-2222", {
        code: "DL-0000-1111-2222",
        status: "revoked",
      });
      await settle(() => /no longer valid/.test(text()));
      assert.doesNotMatch(text(), /Sara|This certificate is genuine/);
      handlers = {};
      await show(
        "/verify/DL-AAAA-AAAA-AAAA",
        React.createElement(mod.Verify),
        "/verify/:code",
      );
      await settle(() => /Certificate not found/.test(text()));
      assert.doesNotMatch(text(), /This certificate is genuine/);
      await verify(
        CODE,
        Response.json(
          {
            success: false,
            userMessage: "Please wait a few minutes before trying again.",
          },
          { status: 429 },
        ),
      );
      await settle(() => /Please wait a few minutes/.test(text()));
      assert.doesNotMatch(text(), /not found|This certificate is genuine/);
    } finally {
      if (root) await act(async () => root.unmount());
      globalThis.fetch = previousFetch;
      globalThis.setTimeout = previousTimeout;
      await unlink(output).catch(() => {});
      dom.window.close();
    }
  },
);
