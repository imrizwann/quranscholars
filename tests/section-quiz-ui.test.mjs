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

async function fixture(run) {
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
  const output = resolve("tests", `section-quiz-fixture-${randomUUID()}.mjs`);
  const previousFetch = globalThis.fetch;
  let root, store, apis;
  try {
    const compiled = await build({
      stdin: {
        contents: `export {default as Curriculum} from './src/features/recorded-courses/components/LearningCurriculum.jsx'; export {default as Quiz} from './src/features/recorded-courses/components/SectionQuizPanel.jsx'; export {default as useWatch} from './src/features/recorded-courses/useLessonWatch.js'; export {default as Editor} from './src/features/instructor-courses/SectionQuizEditor.jsx'; export {default as Publishing} from './src/features/instructor-courses/CoursePublishing.jsx'; export {default as learnerApi, useGetCourseProgressQuery} from './src/services/api/user/learnerApi.js'; export {default as instructorApi} from './src/services/api/instructor/recordedCoursesApi.js';`,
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
    apis = [mod.learnerApi, mod.instructorApi];
    store = configureStore({
      reducer: {
        user: () => ({ user: { _id: "account1", role: "instructor" } }),
        ...Object.fromEntries(
          apis.map((api) => [api.reducerPath, api.reducer]),
        ),
      },
      middleware: (defaults) =>
        defaults().concat(...apis.map((api) => api.middleware)),
    });
    const { createRoot } = await import("react-dom/client");
    const { MemoryRouter } = await import("react-router-dom");
    root = createRoot(document.getElementById("root"));
    const render = (component) =>
      act(async () =>
        root.render(
          React.createElement(
            Provider,
            { store },
            React.createElement(MemoryRouter, null, component),
          ),
        ),
      );
    const settle = async (condition) => {
      for (let i = 0; i < 150; i++) {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
        });
        if (condition()) return;
      }
      assert.fail(`UI did not settle: ${document.body.textContent}`);
    };
    await run({ mod, store, render, settle });
  } finally {
    if (root) await act(async () => root.unmount());
    if (store && apis)
      for (const api of apis) {
        const requests = [
          ...store.dispatch(api.util.getRunningQueriesThunk()),
          ...store.dispatch(api.util.getRunningMutationsThunk()),
        ];
        requests.forEach((item) => item.abort());
        await Promise.allSettled(requests);
        store.dispatch(api.util.resetApiState());
      }
    await new Promise((resolve) => setTimeout(resolve, 100));
    globalThis.fetch = previousFetch;
    await unlink(output).catch(() => {});
    dom.window.close();
  }
}
const button = (label) =>
  [...document.querySelectorAll("button")].find((item) =>
    item.textContent.includes(label),
  );
const click = (element) => act(async () => element.click());
const response = (data) => Response.json({ success: true, data });

test("server-confirmed lesson completion immediately unlocks an optional quiz; skipping and failing preserve completion", async () =>
  fixture(async ({ mod, store, render, settle }) => {
    const lesson = {
      id: "lesson1",
      sectionId: "section1",
      title: "Your first lesson",
      durationLabel: "2 min",
    };
    const section = { id: "section1", title: "Foundations", lessons: [lesson] };
    let complete = false,
      attempts = 5;
    const state = () => ({
      completed: complete,
      completedLessons: complete ? 1 : 0,
      totalLessons: 1,
      lessons: [
        { lessonId: lesson.id, sectionId: section.id, completed: complete },
      ],
      sections: [
        {
          sectionId: section.id,
          completed: complete,
          completedLessons: complete ? 1 : 0,
          totalLessons: 1,
          quiz: {
            title: "Check your understanding",
            required: false,
            questionCount: 1,
            passingPercent: 70,
            unlocked: complete,
            passed: false,
          },
        },
      ],
    });
    globalThis.fetch = async (request) => {
      const path = new URL(request.url).pathname;
      assert.equal(request.credentials, "include");
      if (path.endsWith("/progress")) return response(state());
      if (path.endsWith("/watch")) {
        complete = true;
        return response({
          watchId: randomUUID(),
          sequence: 0,
          lesson: state().lessons[0],
        });
      }
      if (path.endsWith("/quiz/attempts")) {
        attempts--;
        return response({
          scorePercent: 0,
          correctCount: 0,
          passed: false,
          attemptsRemaining: attempts,
        });
      }
      assert(path.endsWith("/quiz"));
      assert.equal(complete, true);
      return response({
        title: "Check your understanding",
        version: "v1",
        required: false,
        passingPercent: 70,
        attemptsRemaining: attempts,
        passed: false,
        questions: [
          { id: "q1", prompt: "Choose a sound", options: ["First", "Second"] },
        ],
      });
    };
    function Harness() {
      const progress = mod.useGetCourseProgressQuery("course1");
      const watch = mod.useWatch({
        courseId: "course1",
        sectionId: section.id,
        lessonId: lesson.id,
      });
      const [quiz, setQuiz] = React.useState(false);
      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          "button",
          { onClick: () => watch.play({ currentTime: 100 }) },
          "Save lesson progress",
        ),
        React.createElement(mod.Curriculum, {
          course: { slug: "foundations" },
          sections: [section],
          lesson,
          lessons: [lesson],
          learningState: progress.currentData,
          progressLoading: progress.isLoading,
          onQuiz: () => setQuiz(true),
        }),
        quiz &&
          React.createElement(mod.Quiz, {
            courseId: "course1",
            sectionId: section.id,
            onDone: () => setQuiz(false),
          }),
      );
    }
    await render(React.createElement(Harness));
    await settle(() => document.querySelector(".learning-quiz-link"));
    assert.equal(document.querySelector(".learning-quiz-link").disabled, true);
    assert.match(
      document.querySelector(".learning-quiz-link").textContent,
      /Optional/,
    );
    await click(button("Save lesson progress"));
    await settle(
      () => document.querySelector(".learning-quiz-link").disabled === false,
    );
    assert.match(document.body.textContent, /Section complete/);
    assert.equal(
      mod.learnerApi.endpoints.getCourseProgress.select("course1")(
        store.getState(),
      ).data.progressPercent,
      100,
    );
    assert.equal(
      mod.learnerApi.endpoints.getCourseProgress.select("course1")(
        store.getState(),
      ).data.sections[0].progressPercent,
      100,
    );
    await click(document.querySelector(".learning-quiz-link"));
    await settle(() => document.querySelector(".learning-quiz-note"));
    assert.match(
      document.querySelector(".learning-quiz-note").textContent,
      /without taking or passing/,
    );
    await click(button("Skip quiz"));
    await settle(() => !document.querySelector(".learning-quiz-note"));
    assert.equal(
      mod.learnerApi.endpoints.getCourseProgress.select("course1")(
        store.getState(),
      ).data.completed,
      true,
    );
    await click(document.querySelector(".learning-quiz-link"));
    await settle(() => document.querySelector('input[type="radio"]'));
    await click(document.querySelector('input[type="radio"]'));
    await click(button("Submit answers"));
    await settle(() => document.body.textContent.includes("Keep practicing"));
    assert.match(
      document.body.textContent,
      /section and course completion are unchanged/,
    );
    assert.equal(
      mod.learnerApi.endpoints.getCourseProgress.select("course1")(
        store.getState(),
      ).data.completed,
      true,
    );
  }));

test("curriculum reserves 100% for all lessons and labels instructor drafts as previews", async () =>
  fixture(async ({ mod, render }) => {
    const lessons = Array.from({ length: 200 }, (_, i) => ({
      id: `lesson${i}`,
      sectionId: "section1",
      title: `Lesson ${i + 1}`,
      durationLabel: "2 min",
    }));
    const section = { id: "section1", title: "Foundations", lessons };
    const learning = {
      completed: false,
      completedLessons: 199,
      totalLessons: 200,
      lessons: lessons.map((lesson, i) => ({
        lessonId: lesson.id,
        sectionId: section.id,
        completed: i < 199,
      })),
      sections: [{ sectionId: section.id, completed: false, quiz: null }],
    };
    const show = (course, state) =>
      render(
        React.createElement(mod.Curriculum, {
          course,
          sections: [section],
          lesson: lessons[199],
          lessons,
          learningState: state,
          onQuiz() {},
        }),
      );
    await show({ slug: "foundations" }, learning);
    assert.match(
      document.querySelector(".learning-course-progress").textContent,
      /99%/,
    );
    assert.doesNotMatch(
      document.querySelector(".learning-course-progress").textContent,
      /100%|Course complete/,
    );
    assert.match(
      document.querySelector(".learning-course-progress").textContent,
      /Quizzes are optional/,
    );
    await show(
      { slug: "foundations" },
      { ...learning, completed: true, completedLessons: 200 },
    );
    assert.match(
      document.querySelector(".learning-course-progress").textContent,
      /100%/,
    );
    assert.match(
      document.querySelector(".learning-course-progress").textContent,
      /Course complete/,
    );
    await show(
      { slug: "foundations", canManage: true },
      {
        ...learning,
        completed: true,
        totalLessons: 199,
        lessons: learning.lessons.slice(0, 199),
      },
    );
    const preview = [...document.querySelectorAll(".learning-section li")].find(
      (row) => row.textContent.includes("Lesson 200"),
    );
    assert.match(preview.textContent, /Preview/);
    assert.equal(
      preview.querySelector('[role="checkbox"]'),
      null,
      "an ungraded draft cannot appear incomplete or affect course completion",
    );
  }));

test("one-question quiz navigation preserves answers, reviews skipped questions and safely retries the same submission", async () =>
  fixture(async ({ mod, render, settle }) => {
    const questions = [1, 2, 3].map((number) => ({
      id: `q${number}`,
      prompt: `Question prompt ${number}`,
      options: ["First answer", "Second answer"],
    }));
    const writes = [];
    let resolveFirst,
      passed = false,
      skipped = false;
    globalThis.fetch = async (request) => {
      if (request.method === "POST") {
        writes.push(await request.json());
        if (writes.length === 1)
          return new Promise((resolve) => {
            resolveFirst = () =>
              resolve(
                Response.json(
                  { userMessage: "Please try again." },
                  { status: 500 },
                ),
              );
          });
        passed = true;
        return response({
          scorePercent: 100,
          correctCount: 3,
          passed: true,
          attemptsRemaining: 4,
        });
      }
      return response({
        title: "Practice quiz",
        version: "v1",
        passingPercent: 70,
        attemptsRemaining: 5,
        passed,
        questions,
      });
    };
    await render(
      React.createElement(mod.Quiz, {
        courseId: "course1",
        sectionId: "section1",
        onDone: () => {
          skipped = true;
        },
      }),
    );
    await settle(() => document.querySelector(".learning-quiz-question"));
    const choose = (option) =>
      click(
        document.querySelectorAll(
          '.learning-quiz-question input[type="radio"]',
        )[option],
      );
    const next = () => button("Next question");
    const back = () =>
      document.querySelector(".learning-quiz-navigation button");
    assert.equal(
      document.querySelectorAll("fieldset").length,
      1,
      "one question at a time",
    );
    assert.match(document.body.textContent, /Question 1 of 3/);
    assert.match(document.body.textContent, /0 of 3 answered/);
    assert.equal(back().disabled, true);
    assert.equal(
      next().disabled,
      true,
      "Next unlocks once the question is answered",
    );
    await click(button("Skip quiz"));
    assert.equal(skipped, true);
    assert.equal(writes.length, 0);
    await act(async () =>
      document
        .querySelector("form.learning-quiz")
        .dispatchEvent(
          new window.Event("submit", { bubbles: true, cancelable: true }),
        ),
    );
    assert.equal(writes.length, 0, "Enter cannot submit an incomplete quiz");
    await choose(1);
    await click(next());
    assert.match(document.body.textContent, /Question 2 of 3/);
    assert.equal(
      document.activeElement,
      document.querySelector("legend"),
      "moving focuses the new question",
    );
    assert.equal(
      document.querySelector('button[aria-label="Question 3"]').disabled,
      true,
      "questions cannot be skipped",
    );
    await click(back());
    assert.equal(
      document.querySelectorAll('input[type="radio"]')[1].checked,
      true,
      "answers are kept when going back",
    );
    await click(next());
    await choose(0);
    await click(next());
    assert.match(document.body.textContent, /Question 3 of 3/);
    assert.equal(
      button("Submit answers").disabled,
      true,
      "submit waits for the last answer",
    );
    await click(
      document.querySelector('button[aria-label="Question 1, answered"]'),
    );
    assert.match(document.body.textContent, /Question 1 of 3/);
    await click(next());
    await click(next());
    await choose(0);
    assert.match(document.body.textContent, /3 of 3 answered/);
    await click(button("Submit answers"));
    await settle(() => resolveFirst);
    assert.equal(back().disabled, true);
    assert.equal(button("Checking answers").disabled, true);
    assert.equal(button("Back to lessons").disabled, true);
    assert.equal(
      document.querySelector("fieldset").disabled,
      true,
      "answers cannot change while a submission is pending",
    );
    await click(button("Checking answers"));
    assert.equal(writes.length, 1);
    await act(async () => resolveFirst());
    await settle(
      () => button("Retry submission") && !button("Retry submission").disabled,
    );
    await click(button("Retry submission"));
    await settle(() =>
      document.body.textContent.includes("Section quiz passed"),
    );
    assert.equal(writes.length, 2);
    assert.deepEqual(writes[0], writes[1]);
    assert.deepEqual(writes[0].answers, [
      { questionId: "q1", optionIndex: 1 },
      { questionId: "q2", optionIndex: 0 },
      { questionId: "q3", optionIndex: 0 },
    ]);
  }));

test("submitted answers and scores restore on reopen, remain read-only and restart only through an explicit retake", async () =>
  fixture(async ({ mod, render, settle }) => {
    const questions = [1, 2].map((number) => ({
      id: `q${number}`,
      prompt: `Saved question ${number}`,
      options: ["First answer", "Second answer"],
    }));
    let latestAttempt = {
      scorePercent: 50,
      correctCount: 1,
      passed: false,
      submittedAt: "2026-11-05T09:30:00.000Z",
      attemptsRemaining: 4,
      answers: [
        { questionId: "q1", optionIndex: 1 },
        { questionId: "q2", optionIndex: 0 },
      ],
      results: [
        { questionId: "q1", correct: false },
        { questionId: "q2", correct: true },
      ],
    };
    const writes = [];
    globalThis.fetch = async (request) => {
      if (request.method === "POST") {
        const body = await request.json();
        writes.push(body);
        latestAttempt = {
          scorePercent: 100,
          correctCount: 2,
          passed: true,
          submittedAt: "2026-11-05T10:00:00.000Z",
          attemptsRemaining: 3,
          answers: body.answers,
        };
        return response(latestAttempt);
      }
      return response({
        title: "Saved practice",
        version: "v1",
        passingPercent: 70,
        attemptsRemaining: latestAttempt.attemptsRemaining,
        passed: latestAttempt.passed,
        latestAttempt,
        questions,
      });
    };
    function Harness() {
      const [open, setOpen] = React.useState(true);
      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          "button",
          { onClick: () => setOpen(true) },
          "Open saved quiz",
        ),
        open &&
          React.createElement(mod.Quiz, {
            courseId: "course1",
            sectionId: "section1",
            onDone: () => setOpen(false),
          }),
      );
    }
    await render(React.createElement(Harness));
    const submitted = () =>
      document.querySelector('section[aria-label="Submitted answers"]');
    await settle(
      () =>
        submitted() && button("Retake quiz") && !button("Retake quiz").disabled,
    );
    assert.match(document.body.textContent, /50%/);
    assert.equal(document.querySelector('input[value="1"]').checked, true);
    assert.equal(document.querySelector("fieldset").disabled, true);
    assert.equal(button("Submit answers"), undefined);
    await click(document.querySelector('input[value="0"]'));
    assert.equal(
      document.querySelector('input[value="1"]').checked,
      true,
      "submitted answers are read-only",
    );
    assert.match(
      document.body.textContent,
      /Saved question 2/,
      "every submitted answer is shown at once",
    );
    assert.equal(
      document.querySelectorAll("fieldset")[1].querySelector('input[value="0"]')
        .checked,
      true,
    );
    assert.equal(document.querySelectorAll(".learning-quiz-chosen").length, 2);
    assert.equal(
      document.querySelector(
        '[data-result="incorrect"] [data-tone="incorrect"] input',
      ).checked,
      true,
      "a wrong answer is marked incorrect",
    );
    assert.equal(
      document.querySelectorAll('[data-result="correct"]').length,
      1,
    );
    assert.match(document.body.textContent, /1 correct.*1 incorrect/);
    assert.match(
      document.querySelector(".learning-quiz-reveal").textContent,
      /once you pass/,
      "hidden correct answers are explained",
    );
    await click(button("Back to lessons"));
    await click(button("Open saved quiz"));
    await settle(() => submitted() && !button("Retake quiz").disabled);
    assert.match(document.body.textContent, /50%/);
    assert.equal(
      writes.length,
      0,
      "viewing a submission never spends an attempt",
    );
    await click(button("Retake quiz"));
    assert.equal(submitted(), null);
    assert.equal(document.querySelector("fieldset").disabled, false);
    assert.equal(document.querySelector("input:checked"), null);
    assert.match(document.body.textContent, /Question 1 of 2/);
    assert.equal(
      writes.length,
      0,
      "retake starts an empty form but spends no attempt until submission",
    );
    await click(document.querySelector('input[value="0"]'));
    await click(button("Next question"));
    await click(document.querySelector('input[value="1"]'));
    await click(button("Submit answers"));
    await settle(
      () =>
        submitted() &&
        document.body.textContent.includes("100%") &&
        !button("Retake quiz").disabled,
    );
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0].answers, [
      { questionId: "q1", optionIndex: 0 },
      { questionId: "q2", optionIndex: 1 },
    ]);
    await click(button("Back to lessons"));
    await click(button("Open saved quiz"));
    await settle(
      () =>
        submitted() &&
        document.body.textContent.includes("100%") &&
        !button("Retake quiz").disabled,
    );
    assert.equal(document.querySelector('input[value="0"]').checked, true);
    assert.equal(writes.length, 1);
    await click(button("Retake quiz"));
    assert.equal(
      document.querySelector("fieldset").disabled,
      false,
      "a passed quiz may be retaken while attempts remain",
    );
  }));

test("older submissions and exhausted attempts show the saved result without inventing answers or offering another attempt", async () =>
  fixture(async ({ mod, render, settle }) => {
    globalThis.fetch = async (request) => {
      assert.equal(request.method, "GET");
      return response({
        title: "Earlier practice",
        version: "v1",
        passingPercent: 70,
        attemptsRemaining: 0,
        passed: true,
        latestAttempt: {
          scorePercent: 0,
          correctCount: 0,
          passed: false,
          answers: null,
          attemptsRemaining: 0,
        },
        questions: [
          {
            id: "q1",
            prompt: "Earlier question",
            options: ["First", "Second"],
          },
        ],
      });
    };
    await render(
      React.createElement(mod.Quiz, {
        courseId: "course1",
        sectionId: "section1",
        onDone() {},
      }),
    );
    await settle(() =>
      document.body.textContent.includes("earlier submission"),
    );
    assert.match(document.body.textContent, /0%/);
    assert.match(document.body.textContent, /Your passed status is kept/);
    assert.match(document.body.textContent, /All five attempts have been used/);
    assert.equal(document.querySelector('input[type="radio"]'), null);
    assert.equal(button("Retake quiz"), undefined);
    assert.equal(button("Submit answers"), undefined);
  }));

test("publishing review exposes hidden draft quizzes and saving a published quiz refreshes readiness", async () =>
  fixture(async ({ mod, render, settle }) => {
    let published = false,
      readinessReads = 0;
    const writes = [];
    const quiz = () => ({
      title: "Section check",
      version: "v1",
      published,
      passingPercent: 70,
      questions: [
        {
          prompt: "Choose a sound",
          options: ["First", "Second"],
          correctOption: 1,
        },
      ],
    });
    globalThis.fetch = async (request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/readiness")) {
        readinessReads++;
        return response({
          ready: true,
          checks: [],
          quizCounts: {
            published: published ? 1 : 0,
            draft: published ? 0 : 1,
          },
        });
      }
      assert(path.endsWith("/quiz"));
      if (request.method === "PUT") {
        const body = await request.json();
        writes.push(body);
        published = body.published;
      }
      return response(quiz());
    };
    await render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(mod.Editor, {
          courseId: "course1",
          sectionId: "section1",
          open: true,
          onOpenChange() {},
          onEditing() {},
          onBusy() {},
        }),
        React.createElement(mod.Publishing, {
          course: { _id: "course1", status: "Draft", published: false },
          active: true,
          onBusy() {},
          onReview() {},
        }),
      ),
    );
    await settle(
      () =>
        button("Save draft") && document.body.textContent.includes("1 draft"),
    );
    assert.match(
      document.body.textContent,
      /Publishing the course does not publish draft quizzes/,
    );
    assert.match(
      document.body.textContent,
      /Quizzes do not block course publication or learner completion/,
    );
    assert.equal(
      [...document.querySelectorAll("button")].find(
        (item) => item.textContent === "Publish course",
      ).disabled,
      false,
    );
    await click(document.querySelector('input[name="published"]'));
    await click(button("Save and publish quiz"));
    await settle(
      () =>
        document.body.textContent.includes("1 published") &&
        document.body.textContent.includes("0 draft"),
    );
    assert.equal(writes.length, 1);
    assert.equal(writes[0].published, true);
    assert(readinessReads >= 2);
    assert.match(document.body.textContent, /Quiz published/);
  }));

test("instructor questions survive a failed refresh, validate clearly, save and reopen", async () =>
  fixture(async ({ mod, store, render, settle }) => {
    let stored = {
      title: "Practice quiz",
      version: null,
      published: false,
      passingPercent: 70,
      questions: [],
    };
    let failRead = false,
      failWrite = false;
    const writes = [];
    globalThis.fetch = async (request) => {
      if (request.method === "PUT") {
        const body = await request.json();
        writes.push(body);
        if (failWrite)
          return Response.json(
            { userMessage: "Save temporarily unavailable." },
            { status: 503 },
          );
        stored = { ...body, version: randomUUID() };
        return response(stored);
      }
      if (failRead)
        return Response.json(
          { userMessage: "Read temporarily unavailable." },
          { status: 503 },
        );
      return response(stored);
    };
    function Harness() {
      const [busy, setBusy] = React.useState(false),
        [editing, setEditing] = React.useState(false),
        [open, setOpen] = React.useState(true);
      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          "button",
          { onClick: () => setOpen(true) },
          "Reopen editor",
        ),
        React.createElement(
          "span",
          { "data-editing": editing },
          editing ? "Unsaved changes" : "No unsaved changes",
        ),
        React.createElement(mod.Editor, {
          courseId: "course1",
          sectionId: "section1",
          open,
          disabled: busy,
          onOpenChange: setOpen,
          onEditing: setEditing,
          onBusy: setBusy,
        }),
      );
    }
    await render(React.createElement(Harness));
    await settle(() => button("Save draft"));
    const input = (name) => document.getElementsByName(name)[0];
    const fill = async (name, value) =>
      act(async () => {
        const element = input(name);
        Object.getOwnPropertyDescriptor(
          Object.getPrototypeOf(element),
          "value",
        ).set.call(element, value);
        element.dispatchEvent(new window.Event("input", { bubbles: true }));
      });
    await fill("questions[0][prompt]", "Which answer is correct?");
    await click(button("Save draft"));
    assert.match(
      document.querySelector('[role="alert"]').textContent,
      /option A/,
    );
    assert.equal(document.activeElement, input("questions[0][options][0]"));
    assert.equal(writes.length, 0);
    await fill("questions[0][options][0]", "First answer");
    await fill("questions[0][options][1]", "first ANSWER");
    await click(button("Save draft"));
    assert.match(
      document.querySelector('[role="alert"]').textContent,
      /must be different/,
    );
    await fill("questions[0][options][1]", "Second answer");
    await click(
      document.querySelector('[aria-label="Remove option 4 from question 1"]'),
    );
    await click(
      document.querySelector('[aria-label="Remove option 3 from question 1"]'),
    );
    failRead = true;
    await act(async () => {
      await store.dispatch(
        mod.instructorApi.endpoints.getSectionQuiz.initiate(
          { courseId: "course1", sectionId: "section1" },
          { forceRefetch: true, subscribe: false },
        ),
      );
    });
    assert.equal(
      input("questions[0][prompt]").value,
      "Which answer is correct?",
      "background errors must keep the editor mounted",
    );
    assert.match(document.body.textContent, /Unsaved changes/);
    failRead = false;
    failWrite = true;
    await click(button("Save draft"));
    await settle(() => document.querySelector('.cw-quiz-form [role="alert"]'));
    assert.equal(input("questions[0][options][1]").value, "Second answer");
    assert.equal(button("Save draft").disabled, false);
    failWrite = false;
    await click(button("Save draft"));
    await settle(() => document.body.textContent.includes("Draft saved."));
    assert.equal(stored.questions.length, 1);
    assert.deepEqual(stored.questions[0].options, [
      "First answer",
      "Second answer",
    ]);
    assert.equal(stored.questions[0].correctOption, 0);
    const close = () =>
      document.querySelector('[aria-label="Close quiz editor"]');
    await fill("questions[0][prompt]", "Not saved yet?");
    await click(close());
    await settle(() =>
      document.body.textContent.includes("Discard your quiz changes?"),
    );
    await click(button("Keep editing"));
    assert.equal(
      input("questions[0][prompt]").value,
      "Not saved yet?",
      "keeping the dialog keeps unsaved changes",
    );
    await click(close());
    await settle(() => button("Discard changes"));
    await click(button("Discard changes"));
    await settle(() => !input("questions[0][prompt]"));
    assert.match(
      document.body.textContent,
      /No unsaved changes/,
      "discarding clears the unsaved state",
    );
    await click(button("Reopen editor"));
    await settle(() => input("questions[0][prompt]"));
    assert.equal(
      input("questions[0][prompt]").value,
      stored.questions[0].prompt,
    );
    await fill("questions[0][prompt]", "An updated question?");
    await click(button("Save draft"));
    await settle(() => stored.questions[0].prompt === "An updated question?");
    assert.notEqual(
      writes.at(-1).version,
      null,
      "editing uses the saved version instead of creating a second quiz",
    );
  }));

// Bulk entry: pasted questions are checked, shown as plain text, added only after review,
// and saved through the normal quiz save.
function quizServer(initial) {
  let stored = initial;
  const writes = [];
  globalThis.fetch = async (request) => {
    if (request.method === "PUT") {
      const body = await request.json();
      writes.push(body);
      stored = { ...body, version: randomUUID() };
      return response(stored);
    }
    return response(stored);
  };
  return { writes, stored: () => stored };
}
async function setText(element, value) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(element),
      "value",
    ).set.call(element, value);
    element.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}
const existingQuiz = () => ({
  title: "Practice quiz",
  version: randomUUID(),
  published: false,
  passingPercent: 70,
  questions: [
    {
      prompt: "Existing question?",
      options: ["Yes", "No"],
      correctOption: 0,
      explanation: "",
    },
  ],
});
const editor = (mod) =>
  React.createElement(mod.Editor, {
    courseId: "course1",
    sectionId: "section1",
    open: true,
    onOpenChange() {},
    onEditing() {},
    onBusy() {},
  });

test("pasted questions are checked, shown as plain text, added after review and saved with explanations", async () =>
  fixture(async ({ mod, render, settle }) => {
    const server = quizServer(existingQuiz());
    await render(editor(mod));
    await settle(() => button("Save draft"));
    await click(button("Add questions in bulk"));
    const paste = document.querySelector(
      ".qz-import textarea[aria-describedby]",
    );
    assert.equal(paste.getAttribute("dir"), "auto");
    await setText(
      paste,
      [
        "Here are the questions:",
        '1. Which letter is a throat letter? <img src=x onerror="globalThis.quizInjected=true">',
        "A) Ha *",
        "B) Ba",
        "Explanation: Ha comes from the throat.",
        "",
        "2. Natural madd counts?",
        "A) Two",
        "B) Four",
        "Answer: A",
        "",
        "3. Nothing is marked",
        "A) One",
        "B) Two",
      ].join("\n"),
    );
    await click(button("Check questions"));
    await settle(() => document.querySelector(".qz-import-summary"));
    assert.match(
      document.querySelector(".qz-import-summary").textContent,
      /2 of 3 questions are ready, 1 needs changes/,
    );
    assert.equal(
      document.querySelector(".qz-import img"),
      null,
      "pasted markup is shown as text, never as HTML",
    );
    assert.match(
      document.querySelector(".qz-import-list").textContent,
      /<img src=x/,
    );
    assert.equal(globalThis.quizInjected, undefined);
    assert.match(
      document.querySelector(".qz-import-ignored").textContent,
      /Here are the questions:/,
    );
    assert.match(
      document.querySelector(".qz-import-problems").textContent,
      /Mark the correct option/,
    );
    const add = button("Add 2 questions");
    assert.equal(
      add.disabled,
      true,
      "nothing is added before the instructor confirms the review",
    );
    await click([...document.querySelectorAll(".qz-import-confirm input")][0]);
    assert.equal(button("Add 2 questions").disabled, false);
    await click(button("Add 2 questions"));
    assert.equal(document.querySelector(".qz-import"), null);
    assert.match(
      document.body.textContent,
      /2 questions added\. Check them below, then save the quiz\./,
    );
    assert.equal(
      document.getElementsByName("questions[0][prompt]")[0].value,
      "Existing question?",
    );
    assert.equal(
      document.getElementsByName("questions[2][prompt]")[0].value,
      "Natural madd counts?",
    );
    assert.equal(server.writes.length, 0, "importing does not save");
    await click(button("Save draft"));
    await settle(() => server.writes.length === 1);
    assert.deepEqual(
      server.writes[0].questions.map((question) => [
        question.prompt.slice(0, 20),
        question.correctOption,
        question.explanation,
      ]),
      [
        ["Existing question?", 0, ""],
        ["Which letter is a th", 0, "Ha comes from the throat."],
        ["Natural madd counts?", 0, ""],
      ],
    );
  }));

test("replacing questions asks for confirmation, and copied questions use the paste format", async () =>
  fixture(async ({ mod, render, settle }) => {
    quizServer(existingQuiz());
    let clipboard = "";
    Object.defineProperty(window.navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text) => {
          clipboard = text;
        },
      },
    });
    await render(editor(mod));
    await settle(() => button("Save draft"));
    await click(button("Copy questions"));
    await settle(() => clipboard);
    assert.equal(clipboard, "1. Existing question?\nA) Yes *\nB) No");
    await click(button("Add questions in bulk"));
    await setText(
      document.querySelector(".qz-import textarea[aria-describedby]"),
      "1. Replacement question?\nA) First *\nB) Second\nExplanation: Because.",
    );
    await click(button("Check questions"));
    await settle(() => document.querySelector(".qz-import-summary"));
    await click([...document.querySelectorAll(".qz-import-mode input")][1]);
    await click(document.querySelector(".qz-import-confirm input"));
    await click(button("Replace with 1 question"));
    await settle(() =>
      document.body.textContent.includes("Replace 1 existing question?"),
    );
    assert.equal(
      document.getElementsByName("questions[0][prompt]")[0].value,
      "Existing question?",
      "nothing changes before confirming",
    );
    await click(button("Replace questions"));
    await settle(
      () =>
        document.getElementsByName("questions[0][prompt]")[0]?.value ===
        "Replacement question?",
    );
    assert.equal(document.getElementsByName("questions[1][prompt]").length, 0);
    assert.equal(
      document.getElementsByName("questions[0][explanation]")[0].value,
      "Because.",
    );
  }));

test("learners see an explanation with a revealed answer, as plain text in its own direction", async () =>
  fixture(async ({ mod, render, settle }) => {
    const results = [
      {
        questionId: "q1",
        correct: true,
        correctOption: 1,
        explanation: "Because <b>it</b> is.",
      },
      { questionId: "q2", correct: false },
    ];
    const latestAttempt = {
      scorePercent: 50,
      correctCount: 1,
      passed: false,
      submittedAt: new Date().toISOString(),
      attemptsRemaining: 3,
      answers: [
        { questionId: "q1", optionIndex: 1 },
        { questionId: "q2", optionIndex: 0 },
      ],
      results,
    };
    globalThis.fetch = async () =>
      response({
        title: "Practice",
        version: "v1",
        passingPercent: 70,
        attemptsRemaining: 3,
        passed: false,
        latestAttempt,
        questions: [
          {
            id: "q1",
            prompt: ["Line one", "Line two"].join(String.fromCharCode(10)),
            options: ["First", "Second"],
          },
          { id: "q2", prompt: "Hidden answer", options: ["A", "B"] },
        ],
      });
    await render(
      React.createElement(mod.Quiz, {
        courseId: "course1",
        sectionId: "section1",
        onDone() {},
      }),
    );
    await settle(() => document.body.textContent.includes("Your answers"));
    const explanations = document.querySelectorAll(
      ".learning-quiz-explanation",
    );
    assert.equal(
      explanations.length,
      1,
      "only the question whose answer is revealed shows an explanation",
    );
    assert.equal(
      explanations[0].querySelector("p").textContent,
      "Because <b>it</b> is.",
    );
    assert.equal(explanations[0].querySelector("b"), null);
    assert.equal(
      explanations[0].querySelector("p").getAttribute("dir"),
      "auto",
      "the label does not decide the direction of the text",
    );
    assert.equal(
      document
        .querySelector(".learning-quiz-answers .learning-quiz-prompt")
        .getAttribute("dir"),
      "auto",
    );
  }));
