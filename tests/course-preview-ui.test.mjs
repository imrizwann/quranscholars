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

const settle = () =>
  act(async () => {
    for (let index = 0; index < 6; index++)
      await new Promise((done) => setTimeout(done, 0));
  });

test(
  "visitors preview the introduction and free lessons, and instructors choose up to three free previews",
  { timeout: 20_000 },
  async () => {
    const dom = new JSDOM(
      "<!doctype html><html><body><div id='root'></div></body></html>",
      {
        url: "https://frontend.example.test/courses/recitation",
        pretendToBeVisual: true,
      },
    );
    const expose = (key, value) =>
      Object.defineProperty(globalThis, key, {
        configurable: true,
        writable: true,
        value,
      });
    for (const key of [
      "window",
      "document",
      "navigator",
      "Node",
      "Element",
      "HTMLElement",
      "HTMLButtonElement",
      "HTMLInputElement",
      "Document",
      "DocumentFragment",
      "ShadowRoot",
      "Text",
      "Range",
      "MutationObserver",
      "Event",
      "KeyboardEvent",
      "MouseEvent",
      "localStorage",
    ])
      expose(key, key === "window" ? dom.window : dom.window[key]);
    expose("IS_REACT_ACT_ENVIRONMENT", true);
    expose("getComputedStyle", dom.window.getComputedStyle.bind(dom.window));
    expose(
      "requestAnimationFrame",
      dom.window.requestAnimationFrame.bind(dom.window),
    );
    expose(
      "cancelAnimationFrame",
      dom.window.cancelAnimationFrame.bind(dom.window),
    );
    dom.window.matchMedia = (query) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
    });
    dom.window.HTMLElement.prototype.getAnimations = () => [];
    dom.window.HTMLMediaElement.prototype.pause = () => {};
    const output = resolve(
      "tests",
      `course-preview-fixture-${randomUUID()}.mjs`,
    );
    const previousFetch = globalThis.fetch;
    let root, store, apis;
    try {
      const compiled = await build({
        stdin: {
          contents: `
          export {default as CoursePreviewDialog} from './src/features/recorded-courses/components/CoursePreviewDialog.jsx';
          export {default as Curriculum} from './src/features/recorded-courses/components/PublicCourseCurriculum.jsx';
          export {default as LessonPreviewToggle} from './src/features/instructor-courses/LessonPreviewToggle.jsx';
          export {default as PreviewLessonsSummary} from './src/features/instructor-courses/PreviewLessonsSummary.jsx';
          export {default as courseApi} from './src/services/api/courses/courses.api.js';
          export {default as instructorApi} from './src/services/api/instructor/recordedCoursesApi.js';
          export {normalizeRecordedCourseDetail} from './src/features/recorded-courses/services/recordedCourseContract.js';
          import './src/features/recorded-courses/services/recordedCoursesRepository.js';
        `,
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
          }),
        },
        plugins: [
          {
            name: "preview-player-boundary",
            setup(builder) {
              builder.onLoad(
                {
                  filter: /components[\\/]video-player[\\/]VideoPlayer\.jsx$/,
                },
                () => ({
                  loader: "jsx",
                  contents: `export default function Player({src,title}){return <div data-player data-src={typeof src==='string'?src:src?.src} data-title={title}/>;}`,
                }),
              );
            },
          },
        ],
      });
      await writeFile(output, compiled.outputFiles[0].text);
      const mod = await import(pathToFileURL(output));
      apis = [mod.courseApi, mod.instructorApi];
      store = configureStore({
        reducer: {
          user: () => ({ user: null }),
          ...Object.fromEntries(
            apis.map((api) => [api.reducerPath, api.reducer]),
          ),
        },
        middleware: (defaults) =>
          defaults().concat(...apis.map((api) => api.middleware)),
      });

      const requests = [];
      let previews = [];
      let failNextSave = false;
      globalThis.fetch = async (input, init) => {
        const request =
          input instanceof Request ? input : new Request(input, init);
        const url = new URL(request.url);
        const body =
          request.method === "GET" ? null : await request.clone().json();
        requests.push({ method: request.method, path: url.pathname, body });
        const preview = url.pathname.match(
          /^\/api\/public\/recorded-courses\/recitation\/previews\/(\w+)\/playback$/,
        );
        if (preview)
          return Response.json({
            success: true,
            data: {
              playbackUrl: `https://video.example.test/courses/course1/lessons/${preview[1]}/master.m3u8`,
              playbackToken: "header.payload.signature",
              expiresAt: new Date(Date.now() + 300_000).toISOString(),
              title: "Free lesson",
              type: "application/x-mpegurl",
            },
          });
        if (
          url.pathname === "/api/instructor/recorded-courses/course1/previews"
        )
          return Response.json({
            success: true,
            data: { limit: 3, lessons: previews },
          });
        const toggle = url.pathname.match(
          /^\/api\/instructor\/recorded-courses\/course1\/sections\/section1\/lessons\/(\w+)\/preview$/,
        );
        if (toggle && request.method === "PUT") {
          if (failNextSave) {
            failNextSave = false;
            return Response.json(
              {
                success: false,
                message:
                  "You can offer up to 3 free preview lessons. Remove one before adding another.",
                userMessage:
                  "You can offer up to 3 free preview lessons. Remove one before adding another.",
              },
              { status: 409 },
            );
          }
          previews = body.preview
            ? [
                ...previews,
                {
                  _id: toggle[1],
                  sectionId: "section1",
                  sectionTitle: "Foundations",
                  title: `Lesson ${toggle[1]}`,
                  live: true,
                },
              ]
            : previews.filter((lesson) => lesson._id !== toggle[1]);
          return Response.json({
            success: true,
            data: {
              lesson: { _id: toggle[1], isPreview: body.preview },
              previews: { limit: 3, lessons: previews },
            },
          });
        }
        throw new Error(`Unexpected request ${request.method} ${url.pathname}`);
      };

      const course = mod.normalizeRecordedCourseDetail({
        data: {
          course: {
            _id: "course1",
            slug: "recitation",
            title: "Recitation foundations",
            category: { name: "Quran", slug: "quran" },
            instructor: { _id: "teacher1", name: "Teacher" },
            price: { original: 100, sale: 0, currency: "INR" },
            stats: { totalSections: 2, totalLessons: 3 },
            sections: [
              {
                _id: "section1",
                title: "Foundations",
                lessons: [
                  {
                    _id: "lesson1",
                    title: "Meet your teacher",
                    durationSeconds: 120,
                    previewable: true,
                  },
                  {
                    _id: "lesson2",
                    title: "The alphabet",
                    durationSeconds: 300,
                    previewable: false,
                  },
                ],
              },
              {
                _id: "section2",
                title: "Later",
                lessons: [
                  {
                    _id: "lesson3",
                    title: "Joining letters",
                    durationSeconds: 300,
                    previewable: true,
                  },
                ],
              },
            ],
          },
          trailerPlaybackUrl: "https://video.example.test/intro/master.m3u8",
        },
      });
      assert.ok(course.trailerVideo, "fixture course has an introduction");

      // The same open/close flow the course page uses.
      const Page = () => {
        const [preview, setPreview] = React.useState(null);
        return React.createElement(
          React.Fragment,
          null,
          React.createElement("div", {
            id: "course-enrollment",
            tabIndex: -1,
          }),
          React.createElement(mod.Curriculum, {
            course,
            onPreview: (startId) => setPreview({ startId, open: true }),
          }),
          preview &&
            React.createElement(mod.CoursePreviewDialog, {
              key: preview.startId,
              course,
              startId: preview.startId,
              open: preview.open,
              onClose: () =>
                setPreview((current) => current && { ...current, open: false }),
              onClosed: () =>
                setPreview((current) => (current?.open ? current : null)),
            }),
        );
      };
      root = (await import("react-dom/client")).createRoot(
        document.getElementById("root"),
      );
      await act(async () =>
        root.render(
          React.createElement(Provider, { store }, React.createElement(Page)),
        ),
      );
      const click = (element) =>
        act(async () =>
          element.dispatchEvent(
            new window.MouseEvent("click", { bubbles: true, cancelable: true }),
          ),
        );
      const dialog = () => document.querySelector('[role="dialog"]');

      // Curriculum: free lessons get a Preview button, locked lessons stay locked.
      const previewButtons = [
        ...document.querySelectorAll("button.cd-lesson-preview"),
      ];
      assert.deepEqual(
        previewButtons.map((button) => button.getAttribute("aria-label")),
        [
          "Preview free lesson: Meet your teacher",
          "Preview free lesson: Joining letters",
        ],
      );
      assert.equal(
        document.querySelectorAll(".cd-lesson-access").length,
        1,
        "only the locked lesson says Locked lesson",
      );
      assert.match(document.body.textContent, /1 free preview/);
      assert.match(
        document.body.textContent,
        /2 lessons are free to preview\. Enroll to unlock the rest\./,
      );
      // A section with a free preview starts open, even when it is not first.
      assert.deepEqual(
        [...document.querySelectorAll(".cd-section-toggle")].map((toggle) =>
          toggle.getAttribute("aria-expanded"),
        ),
        ["true", "true"],
      );
      assert.equal(dialog(), null);

      // Preview a lesson: the dialog opens on it and asks for a visitor grant.
      await click(previewButtons[1]);
      await settle();
      assert.ok(dialog(), "the preview dialog opens");
      assert.match(dialog().textContent, /Recitation foundations/);
      const current = () =>
        dialog().querySelector('.cpv-item[aria-current="true"]');
      assert.match(current().textContent, /Joining letters/);
      assert.deepEqual(
        requests.filter((request) => request.path.includes("/previews/")),
        [
          {
            method: "GET",
            path: "/api/public/recorded-courses/recitation/previews/lesson3/playback",
            body: null,
          },
        ],
      );
      assert.equal(
        dialog().querySelector("[data-player]")?.getAttribute("data-src"),
        "https://video.example.test/courses/course1/lessons/lesson3/master.m3u8",
      );
      assert.deepEqual(
        [...dialog().querySelectorAll(".cpv-item strong")].map(
          (item) => item.textContent,
        ),
        ["Course introduction", "Meet your teacher", "Joining letters"],
      );
      assert.match(dialog().textContent, /Enroll to unlock all 3 lessons\./);

      // Switching to the introduction plays the public video, with no grant.
      await click(dialog().querySelectorAll(".cpv-item")[0]);
      await settle();
      assert.match(current().textContent, /Course introduction/);
      assert.equal(
        dialog().querySelector("[data-player]").getAttribute("data-src"),
        course.trailerVideo,
      );

      // Enroll closes the dialog and moves focus to the enrollment card.
      const enroll = [...dialog().querySelectorAll("button")].find(
        (button) => button.textContent.trim() === "Enroll in this course",
      );
      await click(enroll);
      await settle();
      assert.equal(dialog(), null, "the dialog is removed after closing");
      assert.equal(document.activeElement?.id, "course-enrollment");

      // The introduction row opens the dialog on the introduction.
      await click(document.querySelector("button.cd-trailer-lesson"));
      await settle();
      assert.match(current().textContent, /Course introduction/);
      await act(async () =>
        dialog().dispatchEvent(
          new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        ),
      );
      await settle();
      assert.equal(dialog(), null, "Escape closes the preview");

      // Studio: the switch needs a finished video and respects the limit.
      await act(async () => root.unmount());
      root = (await import("react-dom/client")).createRoot(
        document.getElementById("root"),
      );
      const Studio = ({ status }) =>
        React.createElement(
          React.Fragment,
          null,
          ...["a1", "a2", "a3", "a4"].map((lessonId) =>
            React.createElement(
              "div",
              { key: lessonId, "data-lesson": lessonId },
              React.createElement(mod.LessonPreviewToggle, {
                target: {
                  courseId: "course1",
                  sectionId: "section1",
                  lessonId,
                },
                video: { status: lessonId === "a4" ? status : "COMPLETED" },
              }),
            ),
          ),
          React.createElement(mod.PreviewLessonsSummary, {
            courseId: "course1",
          }),
        );
      const renderStudio = (status) =>
        act(async () =>
          root.render(
            React.createElement(
              Provider,
              { store },
              React.createElement(Studio, { status }),
            ),
          ),
        );
      await renderStudio("PROCESSING");
      await settle();
      const toggle = (lessonId) =>
        document.querySelector(
          `[data-lesson="${lessonId}"] button[role="switch"]`,
        );
      assert.equal(toggle("a1").getAttribute("aria-checked"), "false");
      assert.equal(toggle("a1").disabled, false);
      assert.equal(
        toggle("a4").disabled,
        true,
        "an unfinished video cannot be a preview",
      );
      assert.match(
        document.querySelector('[data-lesson="a4"]').textContent,
        /wait for it to finish processing/,
      );
      assert.match(document.body.textContent, /No free preview lessons yet\./);

      for (const lessonId of ["a1", "a2", "a3"]) {
        await click(toggle(lessonId));
        await settle();
        assert.equal(toggle(lessonId).getAttribute("aria-checked"), "true");
      }
      assert.deepEqual(
        requests
          .filter((request) => request.method === "PUT")
          .map((request) => [request.path.split("/").at(-2), request.body]),
        [
          ["a1", { preview: true }],
          ["a2", { preview: true }],
          ["a3", { preview: true }],
        ],
      );
      await renderStudio("COMPLETED");
      await settle();
      assert.equal(toggle("a4").disabled, true, "the limit is three");
      assert.match(
        document.querySelector('[data-lesson="a4"]').textContent,
        /already offering 3 free preview lessons/,
      );
      assert.match(document.body.textContent, /3 of 3 used/);
      assert.equal(document.querySelectorAll(".lp-summary-list li").length, 3);

      // Turning one off frees a place; a refused save shows the API message.
      await click(toggle("a2"));
      await settle();
      assert.equal(toggle("a2").getAttribute("aria-checked"), "false");
      assert.equal(toggle("a4").disabled, false);
      failNextSave = true;
      await click(toggle("a4"));
      await settle();
      assert.equal(toggle("a4").getAttribute("aria-checked"), "false");
      assert.match(
        document.querySelector('[data-lesson="a4"] [role="alert"]').textContent,
        /up to 3 free preview lessons/,
      );
    } finally {
      if (root) await act(async () => root.unmount());
      if (store && apis)
        for (const api of apis) {
          const pending = [
            ...store.dispatch(api.util.getRunningQueriesThunk()),
            ...store.dispatch(api.util.getRunningMutationsThunk()),
          ];
          pending.forEach((item) => item.abort());
          await Promise.allSettled(pending);
          store.dispatch(api.util.resetApiState());
        }
      await new Promise((done) => setTimeout(done, 100));
      globalThis.fetch = previousFetch;
      await unlink(output).catch(() => {});
      dom.window.close();
    }
  },
);
