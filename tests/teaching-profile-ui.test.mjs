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
import { notificationPresentation } from "../src/realtime/notification-presentation.js";

const INSTRUCTOR = "b".repeat(24);
const BIO =
  "I teach **Tajweed** to adult beginners.\n\n- Patient, steady practice\n- Clear makharij";

function installDom() {
  const dom = new JSDOM(
    "<!doctype html><html><head></head><body><div id='root'></div></body></html>",
    {
      url: "https://www.example.test/instructor/profile",
      pretendToBeVisual: true,
    },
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
    "Document",
    "ShadowRoot",
    "Text",
    "Range",
    "DocumentFragment",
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
  globalThis.ClipboardEvent = class extends dom.window.Event {};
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
  // JSDOM has no layout; the editor measures the caret when the bio gets focus.
  for (const type of [dom.window.Range, dom.window.Text])
    type.prototype.getClientRects = () => [];
  dom.window.Range.prototype.getBoundingClientRect = () => ({
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
  });
  return dom;
}

async function bundle(contents) {
  const output = resolve(
    "tests",
    `teaching-profile-fixture-${randomUUID()}.mjs`,
  );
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

const settle = async (condition, what = "UI") => {
  for (let attempt = 0; attempt < 150; attempt++) {
    await act(async () => {
      await new Promise((done) => setTimeout(done, 10));
    });
    if (condition()) return;
  }
  assert.fail(`${what} did not settle: ${document.body.textContent}`);
};
const click = async (node) => {
  assert(node, "element exists");
  assert.notEqual(node.disabled, true, "element is enabled");
  await act(async () => node.click());
};
const type = async (node, value) => {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  ).set;
  await act(async () => {
    setter.call(node, value);
    node.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
};
const button = (text) =>
  [...document.querySelectorAll("button")].find(
    (node) => node.textContent.trim() === text,
  );
const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

async function mount(api, element) {
  const store = configureStore({
    reducer: { [api.reducerPath]: api.reducer },
    middleware: (defaults) => defaults().concat(api.middleware),
  });
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(document.getElementById("root"));
  await act(async () =>
    root.render(
      React.createElement(
        Provider,
        { store },
        React.createElement(MemoryRouter, null, element),
      ),
    ),
  );
  return {
    unmount: async () => {
      await act(async () => root.unmount());
      store.dispatch(api.util.resetApiState());
    },
  };
}

test("profile notifications open the right page, and an unknown id never builds a link", () => {
  assert.equal(
    notificationPresentation({
      kind: "instructor.profile_updated",
      instructorId: INSTRUCTOR,
    }).to,
    `/admin/instructor-applications/${INSTRUCTOR}#public-profile`,
  );
  assert.equal(
    notificationPresentation({
      kind: "instructor.profile_updated",
      instructorId: "../../evil",
    }).to,
    "/admin/instructor-applications",
  );
  const restored = notificationPresentation({
    kind: "instructor.profile_restored",
  });
  assert.equal(restored.to, "/instructor/profile#teaching-profile");
  assert.equal(restored.attention, true);
});

test(
  "instructors edit their teaching profile with field errors, stale-version recovery and a clear save message",
  { timeout: 40_000 },
  async () => {
    installDom();
    const previousFetch = globalThis.fetch;
    const { Form, api } = await bundle(
      "export {default as Form} from './src/features/profile/components/TeachingProfileForm.jsx'; export {default as api} from './src/services/api/courses/instructorsApi.js';",
    );
    let server = {
      version: 2,
      profile: {
        specialization: "Tajweed",
        experienceYears: 6,
        languages: "English, Urdu",
        biography: BIO,
      },
    };
    const puts = [];
    const replies = [];
    globalThis.fetch = async (request) => {
      const url = new URL(request.url);
      assert.equal(url.origin, "https://api.example.test");
      assert.equal(url.pathname, "/api/instructor/profile/teaching");
      if (request.method === "GET")
        return json(200, { success: true, data: server });
      assert.equal(request.method, "PUT");
      assert.equal(request.headers.get("X-CSRF-Protection"), "1");
      puts.push(await request.json());
      return replies.shift()();
    };
    let root;
    try {
      root = await mount(
        api,
        React.createElement(Form, { userId: INSTRUCTOR }),
      );
      const field = (name) => document.getElementById(`teaching-${name}`);
      await settle(() => field("specialization")?.value === "Tajweed");
      assert.equal(field("experienceYears").value, "6");
      assert.equal(field("languages").value, "English, Urdu");
      assert.equal(
        button("Save teaching profile").disabled,
        true,
        "nothing to save before an edit",
      );
      assert.match(document.body.textContent, /Keep contact details out/);
      assert.equal(
        document.querySelector(".social-form-preview").getAttribute("href"),
        `/instructors/${INSTRUCTOR}`,
      );

      // The browser checks the same limits before sending anything.
      await type(field("specialization"), "T");
      await click(button("Save teaching profile"));
      assert.equal(puts.length, 0);
      assert.equal(
        field("specialization").getAttribute("aria-invalid"),
        "true",
      );
      assert.match(
        document.body.textContent,
        /Enter your specialization in 2 to 150 characters/,
      );

      // The server's field errors show next to the field.
      await type(field("specialization"), "Tajweed and recitation");
      replies.push(() =>
        json(400, {
          success: false,
          code: "VALIDATION_ERROR",
          userMessage: "Check the highlighted details.",
          errors: [
            {
              field: "biography",
              message: "Remove a phone number.",
            },
            { field: "role", message: "ignored" },
          ],
        }),
      );
      await click(button("Save teaching profile"));
      await settle(() => document.getElementById("teaching-biography-error"));
      assert.deepEqual(puts[0], {
        specialization: "Tajweed and recitation",
        experienceYears: 6,
        languages: "English, Urdu",
        biography: BIO,
        version: 2,
      });
      assert.equal(
        document.getElementById("teaching-biography-error").textContent,
        "Remove a phone number.",
      );
      assert.doesNotMatch(document.body.textContent, /ignored/);

      // Another tab saved first: the form says so and reloads on request.
      replies.push(() =>
        json(409, {
          success: false,
          code: "PROFILE_CHANGED",
          userMessage:
            "Your teaching profile was changed in another tab or by our team. Reload it to see the latest version before saving.",
        }),
      );
      await click(button("Save teaching profile"));
      await settle(() => button("Load the latest version"));
      assert.match(document.body.textContent, /changed in another tab/);
      assert.equal(button("Save teaching profile").disabled, true);
      server = {
        version: 3,
        profile: { ...server.profile, specialization: "Hifz" },
      };
      await click(button("Load the latest version"));
      await settle(() => field("specialization").value === "Hifz");
      assert.equal(button("Load the latest version"), undefined);

      // A successful save confirms that the public profile changed.
      await type(field("languages"), "English, Urdu, Arabic");
      replies.push(() => {
        server = {
          version: 4,
          profile: { ...server.profile, languages: "English, Urdu, Arabic" },
        };
        return json(200, { success: true, data: { ...server, saved: true } });
      });
      await click(button("Save teaching profile"));
      await settle(() =>
        /now shows on your public profile/.test(document.body.textContent),
      );
      assert.equal(puts.at(-1).version, 3);
      assert.equal(puts.at(-1).languages, "English, Urdu, Arabic");
      assert.equal("userId" in puts.at(-1), false, "userId is never sent");
      assert.equal(field("languages").value, "English, Urdu, Arabic");
      assert.equal(button("Save teaching profile").disabled, true);
    } finally {
      await root?.unmount();
      globalThis.fetch = previousFetch;
    }
  },
);

test(
  "admins see the live profile as text, restore an earlier version with the expected version, and recover from a stale view",
  { timeout: 40_000 },
  async () => {
    installDom();
    const previousFetch = globalThis.fetch;
    const { Panel, api } = await bundle(
      "export {default as Panel} from './src/pages/instructor/AdminTeachingProfile.jsx'; export {default as api} from './src/services/api/admin/instructorApplicationsApi.js';",
    );
    const entry = (version, source, specialization, extra = {}) => ({
      version,
      source,
      specialization,
      experienceYears: 6,
      languages: "English",
      biography: BIO,
      editedAt: "2026-12-14T10:00:00.000Z",
      editedBy:
        source === "application" ? null : { name: "Amina", role: "instructor" },
      current: false,
      ...extra,
    });
    const state = (version, specialization, history) => ({
      profile: {
        specialization,
        experienceYears: 6,
        languages: "English",
        biography: `${BIO}\n\n<img src=x onerror=alert(1)>`,
      },
      version,
      updatedAt: "2026-12-14T10:00:00.000Z",
      edited: true,
      instructorActive: true,
      applicationAvailable: true,
      history,
    });
    let server = state(3, "Hifz <b>and</b> Tajweed", [
      entry(3, "instructor", "Hifz", { current: true }),
      entry(2, "instructor", "Tajweed and recitation"),
      entry(1, "application", "Tajweed"),
    ]);
    const posts = [];
    const replies = [];
    let gets = 0;
    globalThis.fetch = async (request) => {
      const url = new URL(request.url);
      assert.equal(url.origin, "https://api.example.test");
      if (request.method === "GET") {
        assert.equal(
          url.pathname,
          `/api/admin/instructor-applications/${INSTRUCTOR}/profile`,
        );
        gets++;
        return json(200, { success: true, data: server });
      }
      assert.equal(request.method, "POST");
      assert.equal(
        url.pathname,
        `/api/admin/instructor-applications/${INSTRUCTOR}/profile/restore`,
      );
      assert.equal(request.headers.get("X-CSRF-Protection"), "1");
      posts.push(await request.json());
      return replies.shift()();
    };
    let root;
    try {
      root = await mount(api, React.createElement(Panel, { id: INSTRUCTOR }));
      await settle(() => button("Restore version 2"));
      const text = () => document.getElementById("public-profile").textContent;
      assert.match(text(), /edited their profile since approval\. Version 3/);
      assert.match(text(), /Hifz <b>and<\/b> Tajweed/);
      assert.match(text(), /<img src=x onerror=alert\(1\)>/);
      assert.equal(document.querySelector("#public-profile img"), null);
      assert.equal(
        document.querySelector("#public-profile b"),
        null,
        "profile text is never HTML",
      );
      assert.equal(
        document.querySelector(".review-biography strong")?.textContent,
        "Tajweed",
        "the bio's bold formatting is kept",
      );
      assert.match(text(), /Earlier versions \(2\)/);
      assert.match(text(), /Approved at review/);
      assert.equal(
        button("Restore version 3"),
        undefined,
        "current is not offered",
      );

      // Opening the confirmation changes nothing.
      await click(button("Restore version 2"));
      await settle(() => document.querySelector('[role="dialog"]'));
      assert.equal(posts.length, 0);
      assert.match(
        document.querySelector('[role="dialog"]').textContent,
        /Restore version 2\?/,
      );
      replies.push(() => {
        server = state(4, "Tajweed and recitation", [
          entry(4, "restore", "Tajweed and recitation", {
            current: true,
            restoredFrom: 2,
            editedBy: { name: "Admin", role: "admin" },
          }),
          ...server.history.map((item) => ({ ...item, current: false })),
        ]);
        return json(200, {
          success: true,
          data: { ...server, restored: true },
        });
      });
      const confirm = () =>
        [...document.querySelectorAll(".qs-confirm-actions button")].find(
          (node) => node.textContent.trim() === "Restore",
        );
      await click(confirm());
      await settle(() => /Version 2 is now the public profile/.test(text()));
      assert.deepEqual(posts[0], { target: 2, expectedVersion: 3 });
      assert.match(text(), /Version 4/);
      assert.equal(button("Restore version 4"), undefined);
      await click(button("Restore version 3"));
      await settle(() => document.querySelector('[role="dialog"]'));
      await click(
        [...document.querySelectorAll(".qs-confirm-actions button")].find(
          (node) => node.textContent.trim() === "Cancel",
        ),
      );
      await settle(() => !document.querySelector('[role="dialog"]'));
      assert.equal(posts.length, 1, "cancelling restores nothing");

      // Someone else changed it meanwhile: the error shows and the panel reloads.
      const before = gets;
      replies.push(() =>
        json(409, {
          success: false,
          code: "PROFILE_CHANGED",
          userMessage:
            "This profile changed while you were reviewing it. Reload to see the latest version.",
        }),
      );
      await click(button("Restore the approved application"));
      await settle(() => confirm());
      await click(confirm());
      await settle(() => /changed while you were reviewing/.test(text()));
      assert.deepEqual(posts[1], { target: "application", expectedVersion: 4 });
      await settle(() => gets > before, "reload after a stale restore");
    } finally {
      await root?.unmount();
      globalThis.fetch = previousFetch;
    }
  },
);

test(
  "social profiles show rows only for links in use, add from chips, and keep a pending removal visible",
  { timeout: 40_000 },
  async () => {
    installDom();
    const previousFetch = globalThis.fetch;
    const { Form, api } = await bundle(
      "export {default as Form} from './src/features/profile/components/SocialLinksForm.jsx'; export {default as api} from './src/services/api/courses/instructorsApi.js';",
    );
    const none = {
      website: null,
      youtube: null,
      instagram: null,
      facebook: null,
      linkedin: null,
      x: null,
      tiktok: null,
      telegram: null,
      whatsapp: null,
      github: null,
    };
    let server = { ...none, youtube: "https://www.youtube.com/@darsquran" };
    const puts = [];
    globalThis.fetch = async (request) => {
      const url = new URL(request.url);
      assert.equal(url.pathname, "/api/instructor/profile/social-links");
      if (request.method === "PUT") {
        assert.equal(request.headers.get("X-CSRF-Protection"), "1");
        const body = await request.json();
        puts.push(body);
        server = { ...none, ...body.links };
      }
      return json(200, { success: true, data: { links: server } });
    };
    let root;
    try {
      root = await mount(
        api,
        React.createElement(Form, { userId: INSTRUCTOR }),
      );
      const row = (key) => document.getElementById(`social-${key}`);
      const chip = (key) => document.getElementById(`social-add-${key}`);
      const note = (key) => document.getElementById(`social-${key}-note`);
      await settle(() => row("youtube"));

      // Only the saved link has a row; the other nine wait as chips.
      assert.equal(document.querySelectorAll(".social-fields input").length, 1);
      assert.equal(row("youtube").value, "https://www.youtube.com/@darsquran");
      assert.equal(chip("youtube"), null);
      assert.equal(document.querySelectorAll(".social-chip").length, 9);
      assert.match(document.body.textContent, /Add another profile/);
      assert.ok(
        note("youtube").classList.contains("sr-only"),
        "the hint is for screen readers until the field is used",
      );
      assert.equal(
        document.getElementById(row("youtube").getAttribute("aria-describedby"))
          .textContent,
        "Your channel link, or your @handle.",
      );
      assert.equal(button("Save social profiles").disabled, true);

      // A chip adds its row and moves the cursor there.
      await click(chip("instagram"));
      await settle(() => row("instagram"));
      assert.ok(document.activeElement === row("instagram"), "focus moved");
      assert.equal(chip("instagram"), null);
      await type(row("instagram"), "@darsquran");
      assert.ok(!note("instagram").classList.contains("sr-only"));
      assert.match(
        note("instagram").textContent,
        /Saves as https:\/\/www\.instagram\.com\/darsquran/,
      );
      // Leaving the field shows the exact link that will be saved.
      await act(async () => row("instagram").blur());
      assert.equal(
        row("instagram").value,
        "https://www.instagram.com/darsquran",
      );
      assert.ok(note("instagram").classList.contains("sr-only"));

      // A mistake shows at once once the field is left.
      await click(chip("github"));
      await settle(() => row("github"));
      await type(row("github"), "https://evil.example/me");
      await act(async () => row("github").blur());
      assert.equal(row("github").getAttribute("aria-invalid"), "true");
      assert.ok(!note("github").classList.contains("sr-only"));
      // Removing an unsaved row closes it and returns focus to its chip.
      await click(document.querySelector('[aria-label="Remove GitHub link"]'));
      await settle(() => !row("github") && chip("github"));
      assert.ok(document.activeElement === chip("github"), "focus moved");

      // Removing a saved link keeps its row until Save, so the change is visible.
      await click(document.querySelector('[aria-label="Remove YouTube link"]'));
      assert.equal(row("youtube").value, "");
      assert.equal(note("youtube").textContent, "Removed when you save.");
      assert.ok(!note("youtube").classList.contains("sr-only"));
      assert.ok(document.activeElement === row("youtube"), "focus moved");

      await click(button("Save social profiles"));
      await settle(() => !row("youtube"));
      assert.deepEqual(puts, [
        {
          links: {
            ...none,
            instagram: "https://www.instagram.com/darsquran",
          },
        },
      ]);
      assert.equal(document.querySelectorAll(".social-fields input").length, 1);
      assert.ok(row("instagram") && chip("youtube"));
      assert.match(document.body.textContent, /Your social profiles are saved/);

      // Cancel drops rows added but not saved.
      await click(chip("website"));
      await settle(() => row("website"));
      await click(button("Cancel"));
      await settle(() => !row("website"));
      assert.equal(puts.length, 1);
    } finally {
      await root?.unmount();
      globalThis.fetch = previousFetch;
    }
  },
);
