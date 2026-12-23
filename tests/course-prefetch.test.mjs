import test from "node:test";
import assert from "node:assert/strict";
import process from "node:process";
import vm from "node:vm";
import { build } from "esbuild";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { configureStore } from "@reduxjs/toolkit";

const course = (title) => ({
  success: true,
  data: {
    course: {
      _id: "course-1",
      slug: "example-course",
      title,
      category: { name: "Quran", slug: "quran" },
      instructor: { _id: "teacher-1" },
      price: { original: 299, sale: 0, currency: "INR" },
      stats: { totalSections: 0 },
      totalDuration: 0,
    },
  },
});

// Runs the early-loading script from index.html as a browser would.
async function runPageScript({ path, api }) {
  const html = await readFile("index.html", "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const requests = [];
  const window = {
    fetch: (url, options) => {
      requests.push(JSON.parse(JSON.stringify({ url, options })));
      return Promise.resolve({ ok: true, json: async () => ({ ok: 1 }) });
    },
  };
  window.window = window;
  window.location = { pathname: path };
  vm.runInNewContext(script.replace("%VITE_API_URL%", api), window);
  return { requests, early: window.__darslearnCourse };
}

test("a course page starts loading its details before the app code arrives", async () => {
  const api = "https://api.example.test";
  const { requests, early } = await runPageScript({
    path: "/courses/example-course",
    api,
  });
  assert.deepEqual(requests, [
    {
      url: `${api}/api/public/recorded-courses/example-course`,
      options: { credentials: "omit" },
    },
  ]);
  assert.equal(early.slug, "example-course");
  assert.equal(JSON.stringify(await early.result), JSON.stringify({ ok: 1 }));

  const encoded = await runPageScript({
    path: "/courses/qur%27an%20basics/",
    api: `${api}/`,
  });
  assert.equal(
    encoded.requests[0].url,
    `${api}/api/public/recorded-courses/qur'an%20basics`,
  );
  assert.equal(encoded.early.slug, "qur'an basics");

  const sameSite = await runPageScript({ path: "/courses/a", api: "/" });
  assert.equal(sameSite.requests[0].url, "/api/public/recorded-courses/a");

  for (const [path, apiUrl] of [
    ["/courses", api],
    ["/courses/", api],
    ["/courses/a/b", api],
    ["/courses/self-paced", api],
    ["/courses/live", api],
    ["/courses/%E0%A4%A", api],
    ["/admin/courses/a", api],
    ["/", api],
    ["/courses/a", "%VITE_API_URL%"],
    ["/courses/a", ""],
    ["/courses/a", "javascript:alert(1)"],
    ["/courses/a", "https://api.example.test/path"],
  ]) {
    const page = await runPageScript({ path, api: apiUrl });
    assert.deepEqual(page.requests, [], `${path} ${apiUrl}`);
    assert.equal(page.early, undefined);
  }

  // A failed or refused early request gives no answer, so the app asks again.
  const html = await readFile("index.html", "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  for (const fetch of [
    () => Promise.reject(new TypeError("offline")),
    () => Promise.resolve({ ok: false, status: 503 }),
  ]) {
    const window = { fetch, location: { pathname: "/courses/a" } };
    window.window = window;
    vm.runInNewContext(script.replace("%VITE_API_URL%", api), window);
    assert.equal(await window.__darslearnCourse.result, null);
  }
});

test("the course page uses the early answer once, and otherwise asks the API", async () => {
  const outputPath = resolve("tests", `prefetch-fixture-${randomUUID()}.mjs`);
  const compiled = await build({
    stdin: {
      contents: `
      import "./src/features/recorded-courses/services/recordedCoursesRepository.js";
      export { default as api } from "./src/services/api/courses/courses.api.js";
    `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    packages: "external",
    alias: { "@": resolve("src") },
    define: {
      "import.meta.env": JSON.stringify({
        VITE_API_URL: "https://api.example.test",
      }),
    },
  });
  await writeFile(outputPath, compiled.outputFiles[0].text);
  const originalFetch = globalThis.fetch;
  const requests = [];
  try {
    globalThis.fetch = async (request) => {
      requests.push(new URL(request.url).pathname);
      return Response.json(course("From the API"));
    };
    const { api } = await import(pathToFileURL(outputPath));
    const makeStore = () =>
      configureStore({
        reducer: { [api.reducerPath]: api.reducer, user: () => ({}) },
        middleware: (getDefault) => getDefault().concat(api.middleware),
      });
    const load = async (slug) => {
      const store = makeStore();
      const result = await store.dispatch(
        api.endpoints.getRecordedCourseBySlug.initiate(slug),
      );
      store.dispatch(api.util.resetApiState());
      return result;
    };

    globalThis.__darslearnCourse = {
      slug: "example-course",
      startedAt: Date.now(),
      result: Promise.resolve(course("Loaded early")),
    };
    // Another course on the page does not take the early answer.
    assert.equal((await load("other-course")).data.title, "From the API");
    assert.equal(requests.length, 1);
    const early = await load("example-course");
    assert.equal(early.data.title, "Loaded early");
    assert.equal(early.data.slug, "example-course");
    assert.equal(requests.length, 1, "no second request for the same course");
    assert.equal(globalThis.__darslearnCourse, undefined, "used only once");
    assert.equal((await load("example-course")).data.title, "From the API");
    assert.equal(requests.length, 2);

    for (const result of [
      Promise.resolve(null),
      Promise.resolve({ success: true, data: {} }),
    ]) {
      globalThis.__darslearnCourse = {
        slug: "example-course",
        startedAt: Date.now(),
        result,
      };
      const fallback = await load("example-course");
      assert.equal(fallback.data.title, "From the API");
    }
    globalThis.__darslearnCourse = {
      slug: "example-course",
      startedAt: Date.now() - 61_000,
      result: Promise.resolve(course("Too old")),
    };
    assert.equal((await load("example-course")).data.title, "From the API");
    assert.equal(globalThis.__darslearnCourse, undefined);
    assert.deepEqual(
      requests.slice(2),
      Array(3).fill("/api/public/recorded-courses/example-course"),
    );

    // API errors keep their status, so a missing course still says so.
    globalThis.fetch = async () =>
      Response.json({ message: "Not found" }, { status: 404 });
    assert.equal((await load("missing")).error.status, 404);
  } finally {
    delete globalThis.__darslearnCourse;
    globalThis.fetch = originalFetch;
    await unlink(outputPath);
  }
});
