import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { writeFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";

test(
  "course creation and editing preserve subtitle and long paragraphs; descriptions expand safely",
  { timeout: 40_000 },
  async () => {
    const dom = new JSDOM(
      "<!doctype html><html><body><div id='root'></div></body></html>",
      { url: "https://frontend.example.test", pretendToBeVisual: true },
    );
    const nativeFormData = globalThis.FormData;
    for (const key of [
      "window",
      "document",
      "navigator",
      "Node",
      "Element",
      "HTMLElement",
      "HTMLInputElement",
      "HTMLTextAreaElement",
      "HTMLButtonElement",
      "HTMLFormElement",
      "MutationObserver",
      "Document",
      "ShadowRoot",
      "Text",
      "Range",
      "DocumentFragment",
      "KeyboardEvent",
      "getSelection",
      "Event",
      "MouseEvent",
      "FormData",
    ])
      Object.defineProperty(globalThis, key, {
        configurable: true,
        writable: true,
        value: key === "window" ? dom.window : dom.window[key],
      });
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
    globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(
      dom.window,
    );
    globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(
      dom.window,
    );
    dom.window.matchMedia = (query) => ({
      matches: true,
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    });
    dom.window.HTMLElement.prototype.getAnimations = () => [];
    const output = resolve("tests", `course-copy-fixture-${randomUUID()}.mjs`);
    const previousFetch = globalThis.fetch;
    let root, store, api;
    try {
      const compiled = await build({
        stdin: {
          contents: `export {parseRichText, toEditorDoc} from './src/lib/rich-text/rich-text.js'; export {default as Create} from './src/pages/instructor/CreateRecordedCourse.jsx'; export {default as Editor} from './src/features/instructor-courses/CourseMetadataEditor.jsx'; export {default as Description} from './src/features/recorded-courses/components/CourseDescription.jsx'; export {default as api} from './src/services/api/instructor/recordedCoursesApi.js';`,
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
      const writes = [],
        category = { _id: "category1", name: "Quran" };
      let categorySearchFailed = false;
      const course = {
        _id: "course1",
        title: "Tajweed foundations",
        description: "A complete introduction to Quran recitation.",
        shortDescription: "Original subtitle",
        language: "English",
        level: "Beginner",
        category,
        tags: [],
        outcomes: [],
        requirements: [],
        audience: [],
      };
      globalThis.fetch = async (request) => {
        if (new URL(request.url).pathname.endsWith("/categories")) {
          const params = new URL(request.url).searchParams;
          assert.equal(params.get("page"), "1");
          assert.equal(params.get("limit"), "50");
          const search = params.get("search");
          if (search === "Quran" && !categorySearchFailed) {
            categorySearchFailed = true;
            return Response.json(
              { userMessage: "Categories are temporarily unavailable." },
              { status: 503 },
            );
          }
          return Response.json({
            success: true,
            data: {
              items:
                search === "missing"
                  ? []
                  : search === "Quran"
                    ? [category]
                    : [{ _id: "category2", name: "Arabic" }],
              pagination: { page: 1, hasNextPage: !search },
            },
          });
        }
        const body = await request.json();
        writes.push({ method: request.method, body });
        assert.equal(request.credentials, "include");
        assert.equal(request.headers.get("x-csrf-protection"), "1");
        return Response.json({
          success: true,
          data:
            request.method === "POST"
              ? { courseId: course._id }
              : { course: { ...course, ...body } },
        });
      };
      store = configureStore({
        reducer: {
          [api.reducerPath]: api.reducer,
          user: () => ({ user: { _id: "teacher", role: "instructor" } }),
        },
        middleware: (defaults) => defaults().concat(api.middleware),
      });
      const { createRoot } = await import("react-dom/client");
      const { createMemoryRouter, RouterProvider, MemoryRouter } =
        await import("react-router-dom");
      root = createRoot(document.getElementById("root"));
      const settle = async (condition) => {
        for (let n = 0; n < 100; n++) {
          await act(async () => {
            await new Promise((done) => setTimeout(done, 15));
          });
          if (condition()) return;
        }
        assert.fail("Course UI did not settle");
      };
      const fill = async (name, value) => {
        const field = document.querySelector(`[name="${name}"]`);
        assert(field);
        await act(async () => {
          Object.getOwnPropertyDescriptor(
            field.tagName === "TEXTAREA"
              ? window.HTMLTextAreaElement.prototype
              : window.HTMLInputElement.prototype,
            "value",
          ).set.call(field, value);
          field.dispatchEvent(new window.Event("input", { bubbles: true }));
        });
      };
      // The description is a visual editor: set its content as an instructor would see it.
      const write = async (id, value) => {
        await settle(() => document.getElementById(id)?.editor);
        const { editor } = document.getElementById(id);
        await act(async () =>
          editor.commands.setContent(mod.toEditorDoc(mod.parseRichText(value))),
        );
      };
      const click = async (element) => {
        assert(element);
        await act(async () => element.click());
      };
      const router = createMemoryRouter(
        [
          { path: "/new", element: React.createElement(mod.Create) },
          {
            path: "/instructor/courses/:courseId",
            element: React.createElement("p", null, "Created workspace"),
          },
        ],
        { initialEntries: ["/new"] },
      );
      await act(async () =>
        root.render(
          React.createElement(
            Provider,
            { store },
            React.createElement(RouterProvider, { router }),
          ),
        ),
      );
      await click(
        [...document.querySelectorAll("button")].find((item) =>
          item.textContent.includes("Choose a category"),
        ),
      );
      await settle(() => document.querySelector('[role="option"]'));
      assert.match(document.body.textContent, /More categories are available/);
      assert.equal(document.querySelector(".cw-pages"), null);
      await fill("category-search", "Quran");
      assert.equal(
        document.querySelector('[role="option"]'),
        null,
        "old results disappear while search is pending",
      );
      await settle(() =>
        document.body.textContent.includes(
          "Categories are temporarily unavailable.",
        ),
      );
      await click(
        [...document.querySelectorAll("button")].find(
          (item) => item.textContent === "Try again",
        ),
      );
      await settle(() =>
        [...document.querySelectorAll('[role="option"]')].some(
          (item) => item.textContent === "Quran",
        ),
      );
      await click(
        [...document.querySelectorAll('[role="option"]')].find(
          (item) => item.textContent === "Quran",
        ),
      );
      assert.equal(
        new FormData(document.querySelector("form")).get("category"),
        category._id,
      );
      const subtitle = "s".repeat(200),
        description =
          `${"First paragraph about this course.\n\n".repeat(400)}`.slice(
            0,
            9999,
          ) + "x";
      await fill("title", course.title);
      await fill("shortDescription", subtitle);
      await write("create-course-description", description);
      await fill("price", "100");
      assert.equal(
        document.querySelector('[name="shortDescription"]').maxLength,
        200,
      );
      assert.equal(
        document.querySelector('[name="description"]').value,
        description,
        "the form carries the stored text",
      );
      assert.match(
        document.getElementById("create-course-description-count").textContent,
        /^10,000 \/ 10,000$/,
      );
      await act(async () =>
        document
          .querySelector("form")
          .dispatchEvent(
            new window.Event("submit", { bubbles: true, cancelable: true }),
          ),
      );
      await settle(() =>
        document.body.textContent.includes("Created workspace"),
      );
      assert.equal(writes[0].body.shortDescription, subtitle);
      assert.equal(writes[0].body.description, description);
      assert.equal(writes[0].body.instructor, undefined);
      let saved = 0;
      await act(async () =>
        root.render(
          React.createElement(
            Provider,
            { store },
            React.createElement(
              MemoryRouter,
              null,
              React.createElement(mod.Editor, {
                course,
                onBusy() {},
                onCancel() {},
                onSaved() {
                  saved++;
                },
              }),
            ),
          ),
        ),
      );
      const categoryButton = [...document.querySelectorAll("button")].find(
        (item) => item.textContent === "Quran",
      );
      assert(
        categoryButton,
        "an existing category remains named before opening the dropdown",
      );
      await click(categoryButton);
      await fill("category-search", "missing");
      await settle(() =>
        document.body.textContent.includes("No categories match your search."),
      );
      assert.equal(
        categoryButton.textContent,
        "Quran",
        "searching does not replace the saved category",
      );
      await act(async () =>
        document.querySelector('[name="category-search"]').dispatchEvent(
          new window.KeyboardEvent("keydown", {
            key: "Escape",
            bubbles: true,
          }),
        ),
      );
      await settle(() => !document.querySelector('[name="category-search"]'));
      await fill("shortDescription", subtitle);
      await write("metadata-description", description);
      await act(async () =>
        document
          .querySelector("form")
          .dispatchEvent(
            new window.Event("submit", { bubbles: true, cancelable: true }),
          ),
      );
      await settle(() => saved === 1);
      assert.deepEqual(writes[1], {
        method: "PATCH",
        body: { shortDescription: subtitle, description },
      });
      const unsafeText = `<script>alert('untrusted')</script>\n\n${description}`;
      await act(async () =>
        root.render(React.createElement(mod.Description, { text: unsafeText })),
      );
      const toggle = () => document.querySelector("button");
      assert.equal(toggle().getAttribute("aria-expanded"), "false");
      assert(document.getElementById(toggle().getAttribute("aria-controls")));
      assert.equal(document.querySelector("script"), null);
      await click(toggle());
      assert.equal(toggle().textContent, "Read less");
      assert.equal(toggle().getAttribute("aria-expanded"), "true");
      const paragraphs = () =>
        document.querySelectorAll(".course-description p");
      assert.equal(
        paragraphs()[0].textContent,
        "<script>alert('untrusted')</script>",
        "markup typed as text is shown as text",
      );
      assert.equal(paragraphs().length, 279);
      assert.equal(document.querySelector("script"), null);
      await click(toggle());
      assert(paragraphs().length < 279);
      assert.match(paragraphs()[paragraphs().length - 1].textContent, /…$/);
      await act(async () =>
        root.render(
          React.createElement(mod.Description, {
            text: "A concise course description.",
          }),
        ),
      );
      assert.equal(toggle(), null);
    } finally {
      if (root) await act(async () => root.unmount());
      if (store && api)
        await act(async () => store.dispatch(api.util.resetApiState()));
      globalThis.fetch = previousFetch;
      globalThis.FormData = nativeFormData;
      await unlink(output).catch(() => {});
      dom.window.close();
    }
  },
);
