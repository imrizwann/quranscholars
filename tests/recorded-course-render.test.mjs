import test from "node:test";
import assert from "node:assert/strict";
import process from "node:process";
import { build } from "esbuild";
import { writeFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";

test("API-backed catalog and detail render real DTO shapes, counts, errors and missing data", async () => {
  const outputPath = resolve("tests", `render-fixture-${randomUUID()}.mjs`);
  const compiled = await build({
    stdin: {
      contents: `
      import "./src/features/recorded-courses/services/recordedCoursesRepository.js";
      export { default as api } from "./src/services/api/courses/courses.api.js";
      export { default as learner } from "./src/services/api/user/learnerApi.js";
      export { default as payment } from "./src/services/api/user/paymentApi.js";
      export { default as Catalog } from "./src/pages/recorded-courses/RecordedCourses.jsx";
      export { default as Detail } from "./src/pages/recorded-courses/RecordedCourseDetails.jsx";
      export { default as LoadingState } from "./src/components/feedback/LoadingState.jsx";
      export { default as CourseVideo } from "./src/features/recorded-courses/components/CourseVideo.jsx";
      export { default as VideoPreview } from "./src/features/instructor-courses/VideoPreview.jsx";
      export { default as CardMedia } from "./src/features/recorded-courses/components/CourseCardMedia.jsx";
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
        VITE_API_URL: "http://localhost:3000",
      }),
    },
  });
  await writeFile(outputPath, compiled.outputFiles[0].text);
  const originalFetch = globalThis.fetch;
  let store, learner;
  const requests = [];
  const record = {
    _id: "course-1",
    slug: "example-course",
    title: "Example course",
    category: { name: "Quran", slug: "quran" },
    instructor: { _id: "teacher-1" },
    price: { original: 299.5, sale: 0, currency: "INR" },
    stats: { totalSections: 0 },
    totalDuration: 0,
  };
  try {
    globalThis.fetch = async (request) => {
      const url = new URL(request.url || request);
      requests.push(url);
      if (url.pathname.endsWith("/reviews"))
        return Response.json({
          success: true,
          data: {
            summary: { count: 0, average: 0 },
            reviews: [],
            pagination: { page: 1, limit: 10, totalPages: 0 },
          },
        });
      if (url.pathname.endsWith("/missing"))
        return Response.json({ message: "Course not found" }, { status: 404 });
      if (url.pathname.endsWith("/unavailable"))
        return Response.json({ message: "Unavailable" }, { status: 500 });
      if (url.pathname.endsWith("/example-course"))
        return Response.json({ success: true, data: { course: record } });
      if (url.pathname.endsWith("/with-trailer"))
        return Response.json({
          success: true,
          data: {
            course: {
              ...record,
              slug: "with-trailer",
              updatedAt: "invalid-date",
              outcomes: ["Read with confidence"],
              requirements: ["A willingness to learn"],
              audience: ["New learners"],
              sections: [
                {
                  _id: "section-1",
                  title: "Foundations",
                  description: "Start here",
                  lessons: [
                    {
                      _id: "lesson-1",
                      title: "Understanding the alphabet",
                      durationSeconds: 180,
                      previewable: false,
                    },
                    {
                      _id: "lesson-2",
                      title: "Practice recitation",
                      durationSeconds: null,
                      previewable: true,
                    },
                  ],
                },
                { _id: "section-2", title: "Next steps", lessons: [] },
              ],
            },
            trailerPlaybackUrl: "https://video.example.test/master.m3u8",
          },
        });
      return Response.json({
        success: true,
        data: {
          courses: [record],
          pagination: { page: 2, limit: 8, totalCourses: 33, totalPages: 5 },
          filters: {},
        },
      });
    };
    const mod = await import(pathToFileURL(outputPath));
    const {
      api,
      Catalog,
      Detail,
      CourseVideo,
      VideoPreview,
      LoadingState,
      CardMedia,
    } = mod;
    learner = mod.learner;
    store = configureStore({
      reducer: {
        [api.reducerPath]: api.reducer,
        [learner.reducerPath]: learner.reducer,
        [mod.payment.reducerPath]: mod.payment.reducer,
        user: (state = { user: null }, action) =>
          action.type === "setUser" ? { user: action.payload } : state,
      },
      middleware: (getDefault) =>
        getDefault().concat(
          api.middleware,
          learner.middleware,
          mod.payment.middleware,
        ),
    });
    const render = (Component, url, path) =>
      renderToStaticMarkup(
        React.createElement(
          Provider,
          { store },
          React.createElement(
            MemoryRouter,
            { initialEntries: [url] },
            React.createElement(
              Routes,
              null,
              React.createElement(Route, {
                path,
                element: React.createElement(Component),
              }),
            ),
          ),
        ),
      );
    const args = {
      page: 2,
      limit: 8,
      search: "faith",
      category: "quran",
      level: "Beginner",
      language: "Urdu",
    };
    await store.dispatch(api.endpoints.getRecordedCourses.initiate(args));
    const catalog = render(
      Catalog,
      "/courses?page=2&search=faith&subject=quran&level=Beginner&language=Urdu",
      "/courses",
    );
    assert.match(catalog, /Example course/);
    assert.match(catalog, /Showing 1 of 33/);
    assert.match(catalog, /Page 2 of 5/);
    assert.match(catalog, /Free/);
    assert.equal(requests[0].pathname, "/api/public/recorded-courses");
    assert.equal(requests[0].searchParams.get("search"), "faith");
    assert.equal(requests[0].searchParams.get("page"), "2");
    assert.equal(requests[0].searchParams.get("sort"), null);
    await store.dispatch(
      api.endpoints.getRecordedCourseBySlug.initiate("example-course"),
    );
    await store.dispatch(
      learner.endpoints.getCourseReviews.initiate({
        slug: "example-course",
        page: 1,
      }),
    );
    const detail = render(Detail, "/courses/example-course", "/courses/:slug");
    assert.match(detail, /Instructor not listed/);
    assert.match(detail, /Lesson count not listed/);
    assert.match(detail, /The lesson outline is not available yet/);
    assert.match(
      detail,
      /href="\/register"[^>]*>(?:Enroll Now for|Enroll for free)/,
    );
    assert.match(detail, /This course includes/);
    assert.match(detail, /where your instructor provides them/);
    assert.match(detail, /Have questions before enrolling\?/);
    assert.match(detail, /href="https:\/\/wa\.me\/\d+\?text=/);
    assert.match(detail, /Still have a question\?/);
    assert.match(detail, /href="\/contact"/);
    assert.doesNotMatch(
      detail,
      /Lifetime access|money.back guarantee|refund guaranteed/i,
    );
    assert.match(detail, /No introduction video yet/);
    // A course without reviews shows no empty reviews section.
    assert.doesNotMatch(detail, /Learner reviews|No reviews yet/);
    assert.doesNotMatch(
      detail,
      /aria-label="Preview course trailer"|Preview this course/,
    );
    assert.doesNotMatch(detail, /Verified learner|undefined|\[object Object\]/);
    const withTrailer = await store.dispatch(
      api.endpoints.getRecordedCourseBySlug.initiate("with-trailer"),
    );
    assert.equal(
      withTrailer.data.trailerVideo,
      "https://video.example.test/master.m3u8",
    );
    const availableDetail = render(
      Detail,
      "/courses/with-trailer",
      "/courses/:slug",
    );
    // Vidstack attaches data-media-player on the client; SSR emits our player class.
    assert.match(availableDetail, /class="qs-video-player/);
    assert.match(availableDetail, /Watch the introduction/);
    assert.match(availableDetail, /Watch 1 free lesson</);
    assert.match(
      availableDetail,
      /aria-label="Preview free lesson: Practice recitation"/,
    );
    assert.match(availableDetail, /1 free preview/);
    assert.match(availableDetail, /One lesson is free to preview/);
    // Learners never see the old "trailer" wording (class names may keep it).
    assert.doesNotMatch(
      availableDetail,
      />[^<]*trailer|(?:label|title)="[^"]*trailer/i,
    );
    assert.match(availableDetail, /Understanding the alphabet/);
    assert.match(availableDetail, /Locked lesson/);
    assert.match(availableDetail, /Expand all/);
    assert.match(availableDetail, /aria-expanded="true"/);
    assert.match(availableDetail, /aria-expanded="false"/);
    assert.match(availableDetail, /Read with confidence/);
    assert.match(availableDetail, /A willingness to learn/);
    assert.match(availableDetail, /New learners/);
    assert.doesNotMatch(availableDetail, /role="dialog"|Invalid Date|NaN/);
    assert.doesNotMatch(availableDetail, /No introduction video yet/);
    for (const [status, message] of [
      ["NOT_UPLOADED", "Choose a video"],
      ["PROCESSING", "Video is not ready yet"],
      ["FAILED", "Video preparation failed"],
      ["DELETING", "Video is being removed"],
      ["COMPLETED", "Playback is temporarily unavailable"],
    ]) {
      const preview = renderToStaticMarkup(
        React.createElement(VideoPreview, {
          status,
          hasUploadedVideo: status !== "NOT_UPLOADED",
        }),
      );
      assert.match(preview, new RegExp(message));
      assert.doesNotMatch(preview, /data-media-player/);
    }
    await store.dispatch(
      api.endpoints.getRecordedCourseBySlug.initiate("missing"),
    );
    assert.match(
      render(Detail, "/courses/missing", "/courses/:slug"),
      /Course not found/,
    );
    await store.dispatch(
      api.endpoints.getRecordedCourseBySlug.initiate("unavailable"),
    );
    assert.match(
      render(Detail, "/courses/unavailable", "/courses/:slug"),
      /We could not load this course/,
    );
    assert.match(
      renderToStaticMarkup(
        React.createElement(CourseVideo, { title: "Preview" }),
      ),
      /Video preview is not available yet/,
    );
    const returned = render(
      Detail,
      {
        pathname: "/courses/example-course",
        state: {
          courseCatalog: {
            url: "/courses?subject=quran&page=2",
            key: "catalog-entry",
          },
        },
      },
      "/courses/:slug",
    );
    assert.match(returned, /href="\/courses\?subject=quran&amp;page=2"/);
    const loader = renderToStaticMarkup(
      React.createElement(LoadingState, {
        variant: "inline",
        label: "Updating courses...",
      }),
    );
    assert.match(loader, /role="status"/);
    assert.match(loader, /aria-live="polite"/);
    assert.match(loader, /Updating courses/);
    assert.equal((loader.match(/role="status"/g) || []).length, 1);
    const media = (values) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          null,
          React.createElement(CardMedia, {
            course: { id: "course-1", title: "Example course", ...values },
            to: "/courses/example-course",
          }),
        ),
      );
    const thumbnail = "https://images.example.test/cover.webp?signature=cover";
    const trailerVideo = "https://video.example.test/master.m3u8";
    const both = media({ thumbnail, trailerVideo });
    assert.match(both, /href="\/courses\/example-course"/);
    assert.match(both, /cover.webp\?signature=cover/);
    assert.doesNotMatch(
      both,
      /<button|<video|Loading trailer|Watch trailer|qs-video-player/,
    );
    const trailerOnly = media({ trailerVideo });
    assert.match(trailerOnly, /catalogue-cover-placeholder/);
    assert.doesNotMatch(trailerOnly, /<video|qs-video-player|Loading trailer/);
    const thumbnailOnly = media({ thumbnail });
    assert.match(thumbnailOnly, /href="\/courses\/example-course"/);
    assert.doesNotMatch(thumbnailOnly, /Play trailer for|Loading trailer/);
    assert.match(media({}), /Explore this course/);
    const syllabus = () =>
      render(Detail, "/courses/with-trailer", "/courses/:slug");
    store.dispatch({
      type: "setUser",
      payload: { _id: "student-1", role: "student" },
    });
    const setAccess = (canAccessCourse) =>
      store.dispatch(
        mod.payment.util.upsertQueryData("getCourseAccess", record._id, {
          canAccessCourse,
        }),
      );
    assert.doesNotMatch(syllabus(), /href="\/learn\/with-trailer\/lesson-/);
    await setAccess(false);
    assert.match(syllabus(), /Locked lesson/);
    await setAccess(true);
    const enrolled = syllabus();
    assert.match(enrolled, /href="\/learn\/with-trailer\/lesson-1"/);
    assert.match(enrolled, /href="\/learn\/with-trailer\/lesson-2"/);
    assert.match(enrolled, /Continue learning/);
    assert.doesNotMatch(
      enrolled,
      /Locked lesson|Preview free lesson|Enroll to unlock|before enrolling|Watch 1 free lesson|>Completed</i,
    );
    await store.dispatch(
      learner.util.upsertQueryData("getCourseProgress", record._id, {
        lessons: [
          { lessonId: "lesson-1", completed: true },
          { lessonId: "lesson-2", completed: false },
        ],
      }),
    );
    const progressed = syllabus();
    assert.match(
      progressed,
      /Understanding the alphabet<span class="cd-lesson-access">Completed/,
    );
    assert.equal(progressed.match(/>Completed</g)?.length, 1);
    await setAccess(false);
    const revoked = syllabus();
    assert.match(revoked, /Locked lesson/);
    assert.match(revoked, /Preview free lesson: Practice recitation/);
    assert.doesNotMatch(
      revoked,
      /href="\/learn\/with-trailer\/lesson-|>Completed</,
    );
    await setAccess(true);
    store.dispatch({ type: "setUser", payload: null });
    assert.match(syllabus(), /Locked lesson/);
    store.dispatch(mod.payment.util.resetApiState());
    store.dispatch(api.util.resetApiState());
  } finally {
    if (store && learner) store.dispatch(learner.util.resetApiState());
    globalThis.fetch = originalFetch;
    await unlink(outputPath);
  }
});
