import test, { before, afterEach } from "node:test";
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

const ID = "a".repeat(24);
const OTHER = "b".repeat(24);
let ui, unmount, requests, reply;

function installDom() {
  const dom = new JSDOM("<!doctype html><body><div id='root'></div></body>", {
    url: "https://www.example.test/",
    pretendToBeVisual: true,
  });
  for (const key of [
    "window",
    "document",
    "navigator",
    "localStorage",
    "Node",
    "Element",
    "HTMLElement",
    "HTMLInputElement",
    "HTMLTextAreaElement",
    "HTMLButtonElement",
    "Document",
    "ShadowRoot",
    "MutationObserver",
    "Event",
    "MouseEvent",
    "KeyboardEvent",
    "FocusEvent",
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
  dom.window.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
}

before(async () => {
  installDom();
  const output = resolve("tests", `questions-fixture-${randomUUID()}.mjs`);
  const compiled = await build({
    stdin: {
      contents: `export { default as Inbox } from "@/features/questions/QuestionInbox.jsx";
        export { default as LessonQuestions } from "@/features/questions/LessonQuestions.jsx";
        export { default as api } from "@/services/api/user/notificationsApi.js";
        export { notificationPresentation } from "@/realtime/notification-presentation.js";
        export * from "@/features/questions/question-text.js";`,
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
        PROD: false,
      }),
    },
  });
  await writeFile(output, compiled.outputFiles[0].text);
  try {
    ui = await import(pathToFileURL(output));
  } finally {
    await unlink(output).catch(() => {});
  }
});
afterEach(async () => {
  await unmount?.();
  unmount = null;
});

const question = (values = {}) => ({
  id: ID,
  course: { id: OTHER, title: "Recitation", slug: "recitation" },
  lesson: { id: "c".repeat(24), title: "First lesson" },
  excerpt: "<img src=x onerror=alert(1)> why?",
  status: "waiting",
  messageCount: 1,
  lastMessageAt: "2026-12-20T10:00:00.000Z",
  lastMessageBy: "learner",
  shareAllowed: false,
  shared: false,
  unread: false,
  learnerName: "Aisha Khan",
  messages: [
    {
      number: 1,
      from: "learner",
      kind: "text",
      text: "<img src=x onerror=alert(1)> why?",
      createdAt: "2026-12-20T10:00:00.000Z",
    },
  ],
  hasEarlier: false,
  full: false,
  sharedCopy: null,
  canReply: true,
  canShare: false,
  ...values,
});
const ok = (data) => Response.json({ success: true, data });

async function mount(element, path = "/") {
  requests = [];
  globalThis.fetch = async (input) => {
    const url = new URL(input.url);
    const text = await input.text();
    const request = {
      method: input.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      body: text ? JSON.parse(text) : null,
    };
    requests.push(request);
    return reply(request);
  };
  const store = configureStore({
    reducer: {
      user: () => ({ user: { _id: "u1", name: "Test Person" } }),
      [ui.api.reducerPath]: ui.api.reducer,
    },
    middleware: (defaults) => defaults().concat(ui.api.middleware),
  });
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(document.getElementById("root"));
  await act(async () =>
    root.render(
      React.createElement(
        Provider,
        { store },
        React.createElement(MemoryRouter, { initialEntries: [path] }, element),
      ),
    ),
  );
  unmount = async () => {
    await act(async () => root.unmount());
    store.dispatch(ui.api.util.resetApiState());
  };
  await settle();
}
const settle = async () => {
  for (let i = 0; i < 12; i++)
    await act(() => new Promise((done) => setTimeout(done, 10)));
};
const text = () => document.body.textContent;
const button = (name) =>
  [...document.querySelectorAll("button")].find(
    (item) =>
      item.getAttribute("aria-label") === name ||
      item.textContent.trim() === name,
  );
const click = async (element) => {
  await act(async () => element.click());
  await settle();
};
const write = async (value) => {
  const box = document.querySelector("textarea");
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype,
      "value",
    ).set.call(box, value);
    box.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
};
const inbox = (role) => React.createElement(ui.Inbox, { role });
const sent = (method, end) =>
  requests.filter((item) => item.method === method && item.path.endsWith(end));

test("an instructor reads a question as plain text, and it is marked as read once", async () => {
  const item = question({ unread: true });
  reply = ({ path, method }) =>
    path.endsWith("/summary")
      ? ok({ waiting: 1, courses: [{ id: OTHER, title: "Recitation" }] })
      : path.endsWith("/seen")
        ? ok({ seen: true })
        : path.endsWith(ID)
          ? ok(item)
          : method === "GET" && ok({ items: [item], nextCursor: null });
  await mount(
    inbox("instructor"),
    `/instructor/questions?question=${ID}&show=nonsense`,
  );
  assert.equal(document.querySelectorAll("img").length, 0);
  assert.match(text(), /<img src=x onerror=alert\(1\)> why\?/);
  assert.match(text(), /Aisha Khan/);
  const seen = sent("POST", "/seen");
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0].body, { through: 1 });
  assert.equal(document.querySelectorAll("[data-unread]").length, 0);
  // The list was changed on the page, not loaded again.
  assert.equal(sent("GET", "/questions").length, 1);
  assert.equal(sent("GET", "/questions")[0].query.status, "waiting");
  assert.ok(button("No reply needed"));
  assert.equal(button("Share"), undefined);
  assert.equal(button("Delete question"), undefined);
});

test("sending again after a lost connection keeps the text and the request id", async () => {
  const item = question({ learnerName: undefined });
  let lost = true;
  reply = ({ method, path }) => {
    if (method === "POST") {
      if (lost) throw new TypeError("Failed to fetch");
      return ok({
        ...item,
        messageCount: 2,
        messages: [
          ...item.messages,
          { ...item.messages[0], number: 2, text: "And one more thing" },
        ],
      });
    }
    return path.endsWith(ID)
      ? ok(item)
      : ok({ items: [item], nextCursor: null });
  };
  await mount(inbox("learner"), `/dashboard/questions?question=${ID}`);
  assert.equal(button("No reply needed"), undefined);
  await write("And one more thing");
  await click(button("Send"));
  assert.match(text(), /could not reach the server/);
  assert.equal(document.querySelector("textarea").value, "And one more thing");
  lost = false;
  await click(button("Send"));
  const posts = sent("POST", "/messages");
  assert.equal(posts.length, 2);
  assert.match(posts[0].body.requestId, /^[a-f\d-]{36}$/);
  assert.equal(posts[0].body.requestId, posts[1].body.requestId);
  assert.equal(document.querySelector("textarea").value, "");
  assert.equal(document.querySelectorAll(".qa-message").length, 2);
  // A new message has a new id.
  await write("Another one");
  await click(button("Send"));
  assert.notEqual(
    sent("POST", "/messages")[2].body.requestId,
    posts[0].body.requestId,
  );
});

test("a question that ended stays readable, and an admin can only read or delete", async () => {
  let item = question({ canReply: false });
  reply = ({ path }) =>
    path.endsWith(ID) ? ok(item) : ok({ items: [item], nextCursor: null });
  await mount(inbox("learner"), `/?question=${ID}`);
  assert.equal(document.querySelector("textarea"), null);
  assert.match(text(), /writing needs active access/);
  await unmount();

  item = question({ unread: undefined });
  await mount(inbox("admin"), `/?question=${ID}`);
  assert.equal(document.querySelector("textarea"), null);
  assert.ok(button("Delete question"));
  assert.ok(requests.every(({ method }) => method === "GET"));
  assert.ok(requests.every(({ path }) => path.startsWith("/api/admin/")));
});

test("asking in a lesson is private unless the learner ticks the box", async () => {
  reply = ({ method, path }) =>
    method === "POST"
      ? ok(question())
      : path.endsWith("/shared")
        ? ok({
            items: [{ id: OTHER, question: "How long?", answer: "Two counts" }],
            nextCursor: null,
          })
        : path.endsWith(ID)
          ? ok(question())
          : ok({ items: [], nextCursor: null });
  const element = (owner) =>
    React.createElement(ui.LessonQuestions, {
      userId: "u1",
      courseId: OTHER,
      lesson: { id: "c".repeat(24), sectionId: "d".repeat(24) },
      owner,
    });
  await mount(element(false));
  assert.match(text(), /Shared with the class.*How long\?.*Two counts/);
  assert.equal(button("Send question").disabled, true);
  const box = document.querySelector("input[type=checkbox]");
  assert.equal(box.checked, false);
  await write("Why is it so?");
  await click(button("Send question"));
  const [post] = sent("POST", "/api/learner/questions");
  assert.equal(post.body.shareAllowed, false);
  assert.equal(post.body.text, "Why is it so?");
  await unmount();

  await mount(element(true));
  assert.equal(document.querySelector("textarea"), null);
  assert.ok(document.querySelector('a[href="/instructor/questions"]'));
  assert.equal(
    sent("GET", "/questions").length,
    0,
    "the owner's page does not ask for a learner's questions",
  );
});

test("notifications open the right question, and texts promise no reply time", () => {
  const to = (kind, questionId) =>
    ui.notificationPresentation({ kind, questionId }).to;
  assert.equal(
    to("question.asked", ID),
    `/instructor/questions?question=${ID}`,
  );
  assert.equal(
    to("question.answered", ID),
    `/dashboard/questions?question=${ID}`,
  );
  assert.equal(to("question.answered", "//evil"), "/dashboard/questions");
  assert.equal(
    ui.questionStatus({ status: "waiting" }, "learner"),
    "Waiting for a reply",
  );
  assert.equal(
    ui.questionStatus(
      { status: "answered", lastMessageBy: "learner" },
      "instructor",
    ),
    "Done",
  );
  assert.equal(ui.messageTime("nonsense"), "");
});
