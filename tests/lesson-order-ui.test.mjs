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
  changeSummary,
  formatDuration,
  moveLesson,
  movedCount,
  sameOrder,
} from "../src/features/instructor-courses/lesson-order.js";

const lesson = (id, title = id) => ({ _id: id, title });

test("lesson order helpers move, compare and describe changes without mutating", () => {
  const list = ["a", "b", "c", "d"].map((id) => lesson(id));
  const moved = moveLesson(list, 3, 0);
  assert.deepEqual(
    moved.map((item) => item._id),
    ["d", "a", "b", "c"],
  );
  assert.deepEqual(
    list.map((item) => item._id),
    ["a", "b", "c", "d"],
  );
  for (const [from, to] of [
    [0, 0],
    [-1, 2],
    [0, 4],
    [1.5, 2],
  ])
    assert.equal(moveLesson(list, from, to), list);
  assert.equal(sameOrder(list, [...list]), true);
  assert.equal(sameOrder(list, moved), false);
  assert.equal(sameOrder(list, list.slice(0, 3)), false);
  assert.equal(movedCount(list, moved), 4);
  assert.equal(movedCount(list, moveLesson(list, 0, 1)), 2);
  assert.equal(changeSummary(list, list), "No changes yet");
  assert.equal(
    changeSummary(list, moveLesson(list, 0, 1)),
    "2 lessons in a new position",
  );
  assert.equal(formatDuration(0), "");
  assert.equal(formatDuration(undefined), "");
  assert.equal(formatDuration(512.4), "8:32");
  assert.equal(formatDuration(59.6), "1:00");
  assert.equal(formatDuration(3729), "1:02:09");
});

const ORDER_CHANGED =
  "The lessons in this section changed while you were arranging them. Reload the list and try again.";

test(
  "the reorder dialog arranges lessons with buttons, saves the whole order once, recovers from a stale list and protects unsaved changes",
  { timeout: 30_000 },
  async () => {
    const dom = new JSDOM(
      "<!doctype html><html><body><div id='root'></div></body></html>",
      { url: "https://frontend.example.test", pretendToBeVisual: true },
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
    dom.window.HTMLElement.prototype.getAnimations = () => [];
    const output = resolve("tests", `lesson-order-fixture-${randomUUID()}.mjs`);
    const previousFetch = globalThis.fetch;
    let root, store, api;
    try {
      const compiled = await build({
        stdin: {
          contents: `export {default as LessonOrderDialog} from './src/features/instructor-courses/LessonOrderDialog.jsx'; export {default as api} from './src/services/api/instructor/recordedCoursesApi.js';`,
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
      });
      await writeFile(output, compiled.outputFiles[0].text);
      const mod = await import(pathToFileURL(output));
      api = mod.api;
      store = configureStore({
        reducer: {
          user: () => ({ user: { _id: "teacher1", role: "instructor" } }),
          [api.reducerPath]: api.reducer,
        },
        middleware: (defaults) => defaults().concat(api.middleware),
      });

      const throat = {
          _id: "lesson1",
          title: "Throat letters",
          position: 1,
          published: true,
          video: { status: "COMPLETED", duration: 512.4 },
        },
        tongue = {
          _id: "lesson2",
          title: "Tongue letters",
          position: 2,
          published: false,
          video: { status: "PROCESSING", duration: 0 },
        },
        lips = {
          _id: "lesson3",
          title: "Lip letters",
          position: 3,
          published: false,
          video: { status: "NOT_UPLOADED", duration: 0 },
        };
      let serverLessons = [throat, tongue, lips];
      let nextSave = "conflict";
      const reads = [],
        saves = [],
        busy = [],
        openChanges = [];
      const path =
        "/api/instructor/recorded-courses/course1/sections/section1/lessons/order";
      globalThis.fetch = async (request) => {
        const url = new URL(request.url);
        assert.equal(url.pathname, path);
        assert.equal(request.credentials, "include");
        if (request.method === "GET") {
          reads.push(serverLessons.map((item) => item._id));
          return Response.json({
            success: true,
            data: { lessons: serverLessons },
          });
        }
        assert.equal(request.method, "PUT");
        assert.equal(request.headers.get("X-CSRF-Protection"), "1");
        const body = await request.json();
        saves.push(body);
        if (nextSave === "conflict") {
          // Another tab saved a different order meanwhile.
          serverLessons = [lips, throat, tongue];
          return Response.json(
            {
              success: false,
              message: ORDER_CHANGED,
              userMessage: ORDER_CHANGED,
            },
            { status: 409 },
          );
        }
        const byId = new Map(serverLessons.map((item) => [item._id, item]));
        serverLessons = body.lessonIds.map((id, index) => ({
          ...byId.get(id),
          position: index + 1,
        }));
        return Response.json({
          success: true,
          data: { changed: true, lessons: serverLessons },
        });
      };

      const { createRoot } = await import("react-dom/client");
      root = createRoot(document.getElementById("root"));
      const render = (open, key = "first", live = true) =>
        act(async () =>
          root.render(
            React.createElement(
              Provider,
              { store },
              React.createElement(mod.LessonOrderDialog, {
                key,
                open,
                onOpenChange: (value) => openChanges.push(value),
                courseId: "course1",
                sectionId: "section1",
                sectionTitle: "Makharij",
                live,
                onBusy: (value) => busy.push(value),
              }),
            ),
          ),
        );
      const settle = async (condition) => {
        for (let i = 0; i < 150; i++) {
          await act(async () => {
            await new Promise((done) => setTimeout(done, 10));
          });
          if (condition()) return;
        }
        assert.fail(`UI did not settle: ${document.body.textContent}`);
      };
      const titles = () =>
        [...document.querySelectorAll(".lo-row .lo-lesson-title")].map(
          (node) => node.lastChild.textContent,
        );
      const byLabel = (label) =>
        document.querySelector(`button[aria-label="${label}"]`);
      const byText = (text) =>
        [...document.querySelectorAll("button")].find(
          (node) => node.textContent.trim() === text,
        );
      const click = (node) => act(async () => node.click());
      const summary = () => document.querySelector(".lo-summary").textContent;
      const saveButton = () => document.querySelector(".lo-save");

      await render(true);
      await settle(() => titles().length === 3);
      assert.deepEqual(reads, [["lesson1", "lesson2", "lesson3"]]);
      assert.equal(
        document.querySelector(".lo-title").textContent,
        "Reorder lessons",
      );
      assert.match(document.body.textContent, /This course is live/);
      assert.match(document.body.textContent, /Video ready/);
      assert.match(document.body.textContent, /8:32/);
      assert.match(document.body.textContent, /Preparing video/);
      assert.match(document.body.textContent, /No video/);
      assert.equal(summary(), "No changes yet");
      assert.equal(saveButton().disabled, true);
      assert.equal(byLabel("Move Throat letters up").disabled, true);
      assert.equal(byLabel("Move Lip letters down").disabled, true);
      // Each handle is a labelled keyboard target for dragging.
      const handle = byLabel("Drag to move Tongue letters");
      assert.equal(handle.getAttribute("aria-roledescription"), "sortable");

      // Move up twice: focus stays on the moved lesson, switching buttons at the top.
      await click(byLabel("Move Lip letters up"));
      assert.deepEqual(titles(), [
        "Throat letters",
        "Lip letters",
        "Tongue letters",
      ]);
      assert.equal(
        document.activeElement.getAttribute("aria-label"),
        "Move Lip letters up",
      );
      assert.equal(summary(), "2 lessons in a new position");
      assert.match(document.body.textContent, /Was 3/);
      assert.match(
        document.body.textContent,
        /Lip letters moved to position 2 of 3\./,
      );
      await click(byLabel("Move Lip letters up"));
      assert.deepEqual(titles(), [
        "Lip letters",
        "Throat letters",
        "Tongue letters",
      ]);
      assert.equal(
        document.activeElement.getAttribute("aria-label"),
        "Move Lip letters down",
      );
      assert.equal(saveButton().disabled, false);

      await click(byText("Undo changes"));
      assert.deepEqual(titles(), [
        "Throat letters",
        "Tongue letters",
        "Lip letters",
      ]);
      assert.equal(saveButton().disabled, true);
      assert.equal(byText("Undo changes"), undefined);

      // A stale list: the save is refused and the dialog offers a fresh list.
      await click(byLabel("Move Tongue letters down"));
      await click(saveButton());
      await settle(() => document.querySelector(".lo-error"));
      assert.deepEqual(saves, [
        {
          lessonIds: ["lesson1", "lesson3", "lesson2"],
          previousLessonIds: ["lesson1", "lesson2", "lesson3"],
        },
      ]);
      assert.match(
        document.querySelector(".lo-error").textContent,
        /changed while you were arranging/,
      );
      assert.deepEqual(busy, [true, false]);
      assert.deepEqual(openChanges, []);
      await click(byText("Reload lessons"));
      await settle(
        () => titles()[0] === "Lip letters" && summary() === "No changes yet",
      );
      assert.deepEqual(titles(), [
        "Lip letters",
        "Throat letters",
        "Tongue letters",
      ]);
      assert.equal(document.querySelector(".lo-error"), null);

      // Saving from the fresh list sends it as the starting point, then closes.
      nextSave = "ok";
      await click(byLabel("Move Lip letters down"));
      await click(byLabel("Move Lip letters down"));
      assert.deepEqual(titles(), [
        "Throat letters",
        "Tongue letters",
        "Lip letters",
      ]);
      await click(saveButton());
      await settle(() => openChanges.length === 1);
      assert.deepEqual(saves[1], {
        lessonIds: ["lesson1", "lesson2", "lesson3"],
        previousLessonIds: ["lesson3", "lesson1", "lesson2"],
      });
      assert.deepEqual(openChanges, [false]);
      assert.deepEqual(busy, [true, false, true, false]);

      // Closing with unsaved changes asks first; keeping changes leaves them in place.
      await render(false);
      await render(true, "second", false);
      await settle(() => titles().length === 3);
      assert.match(document.body.textContent, /once the course is published/);
      await click(byLabel("Move Throat letters down"));
      await click(byLabel("Close reorder lessons"));
      await settle(() =>
        document.body.textContent.includes("Discard the new lesson order?"),
      );
      assert.deepEqual(openChanges, [false]);
      await click(byText("Keep arranging"));
      await settle(
        () =>
          !document.body.textContent.includes("Discard the new lesson order?"),
      );
      assert.equal(titles()[0], "Tongue letters");
      await click(byLabel("Close reorder lessons"));
      await settle(() => byText("Discard changes"));
      await click(byText("Discard changes"));
      assert.deepEqual(openChanges, [false, false]);
      assert.equal(saves.length, 2);

      // A section with a single lesson explains why there is nothing to arrange.
      serverLessons = [throat];
      await render(false, "second");
      await render(true, "third");
      await settle(() =>
        document.body.textContent.includes("This section has one lesson"),
      );
      assert.equal(document.querySelector(".lo-row"), null);
      assert.equal(saveButton().disabled, true);
    } finally {
      if (root) await act(async () => root.unmount());
      if (store && api) {
        const running = [
          ...store.dispatch(api.util.getRunningQueriesThunk()),
          ...store.dispatch(api.util.getRunningMutationsThunk()),
        ];
        running.forEach((item) => item.abort());
        await Promise.allSettled(running);
        store.dispatch(api.util.resetApiState());
      }
      await new Promise((done) => setTimeout(done, 100));
      globalThis.fetch = previousFetch;
      await unlink(output).catch(() => {});
      dom.window.close();
    }
  },
);
