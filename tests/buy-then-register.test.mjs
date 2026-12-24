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
  afterSignInState,
  authLinkState,
  buyReturnState,
  buyingCourseTitle,
  isSessionUser,
} from "../src/features/auth/checkout-return.js";

test("the buy marker lives only in router state and survives switching auth pages", () => {
  const state = buyReturnState("/courses/tajweed?ref=ad", "  Learn Tajweed  ");
  assert.deepEqual(state, {
    from: "/courses/tajweed?ref=ad",
    checkout: true,
    buying: "Learn Tajweed",
  });
  assert.deepEqual(authLinkState(state), state);
  assert.deepEqual(afterSignInState(state), { startCheckout: true });
  assert.equal(buyingCourseTitle(state), "Learn Tajweed");
  assert.equal(
    buyingCourseTitle(buyReturnState("/courses/x", "x".repeat(400))).length,
    160,
  );
  // A plain sign-in (not from Buy) never opens checkout or shows a course name.
  assert.equal(afterSignInState({ from: "/dashboard" }), undefined);
  assert.equal(buyingCourseTitle({ from: "/", buying: "Course" }), undefined);
  assert.deepEqual(authLinkState({ from: "/dashboard" }), {
    from: "/dashboard",
  });
  for (const bad of [undefined, null, {}, { from: 42, checkout: true }])
    assert.equal(authLinkState(bad), undefined);
  assert.equal(afterSignInState({ checkout: "true" }), undefined);
  const user = { _id: "u1", role: "user", expires: Date.now() + 1000 };
  assert.equal(isSessionUser(user), true);
  for (const bad of [
    null,
    { ...user, _id: "" },
    { ...user, role: "owner" },
    { ...user, expires: "soon" },
  ])
    assert.equal(isSessionUser(bad), false);
});

function installDom(url) {
  const dom = new JSDOM(
    "<!doctype html><html style='--primary: #0f766e'><body><div id='root'></div></body></html>",
    { url, pretendToBeVisual: true },
  );
  for (const key of [
    "window",
    "document",
    "navigator",
    "Node",
    "Element",
    "HTMLElement",
    "HTMLInputElement",
    "HTMLFormElement",
    "Event",
    "MouseEvent",
    "localStorage",
  ])
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value: key === "window" ? dom.window : dom.window[key],
    });
  globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(
    dom.window,
  );
  globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(
    dom.window,
  );
  return dom;
}

async function compile(contents) {
  const output = resolve("tests", `buy-flow-fixture-${randomUUID()}.mjs`);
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
        PROD: true,
      }),
    },
  });
  await writeFile(output, compiled.outputFiles[0].text);
  try {
    return { output, mod: await import(pathToFileURL(output)) };
  } catch (error) {
    // Never leave a compiled fixture behind when the import itself fails.
    await unlink(output).catch(() => {});
    throw error;
  }
}

const settleWith = (document) => async (condition) => {
  for (let attempt = 0; attempt < 150; attempt++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    if (condition()) return;
  }
  assert.fail(`UI did not settle: ${document.body.textContent}`);
};

async function cleanUp({ root, store, apis, output, dom, previousFetch }) {
  if (root) await act(async () => root.unmount());
  if (store)
    for (const api of apis) {
      const running = [
        ...store.dispatch(api.util.getRunningQueriesThunk()),
        ...store.dispatch(api.util.getRunningMutationsThunk()),
      ];
      running.forEach((item) => item.abort());
      await Promise.allSettled(running);
      store.dispatch(api.util.resetApiState());
    }
  globalThis.fetch = previousFetch;
  if (output) await unlink(output).catch(() => {});
  dom.window.close();
}

test(
  "Buy leads to sign-up, which signs the learner in and returns to the course to pay",
  { timeout: 20_000 },
  async () => {
    const dom = installDom("https://frontend.example.test/register");
    const { createRoot } = await import("react-dom/client");
    const { MemoryRouter, Routes, Route, useLocation } =
      await import("react-router-dom");
    const previousFetch = globalThis.fetch;
    const context = { dom, previousFetch, apis: [] };
    try {
      const { output, mod } = await compile(
        `export {default as Login} from './src/pages/auth/Login.jsx'; export {default as Register} from './src/pages/auth/Register.jsx'; export {default as api} from './src/services/api/user/userAuthApis.js'; export {default as userReducer} from './src/store/slices/userSlice.js';`,
      );
      context.output = output;
      context.apis = [mod.api];
      const session = {
        _id: "learner1",
        name: "Noor Fatima",
        email: "student@example.test",
        role: "user",
        emailVerified: false,
        expires: Date.now() + 3600_000,
      };
      const requests = [];
      globalThis.fetch = async (request) => {
        const path = new URL(request.url).pathname;
        requests.push({ path, body: await request.json() });
        assert.equal(path, "/api/auth/register");
        return Response.json(
          {
            message: "Your account has been created.",
            verificationEmailSent: true,
            user: { _id: session._id, role: "user" },
            session,
          },
          { status: 201 },
        );
      };
      const store = (context.store = configureStore({
        reducer: {
          user: mod.userReducer,
          [mod.api.reducerPath]: mod.api.reducer,
        },
        preloadedState: { user: { user: null } },
        middleware: (defaults) => defaults().concat(mod.api.middleware),
      }));
      await store.dispatch(mod.api.util.upsertQueryData("me", undefined, null));
      const Capture = () => {
        const location = useLocation();
        return React.createElement(
          "output",
          {
            "data-location": true,
            "data-state": JSON.stringify(location.state),
          },
          location.pathname + location.search,
        );
      };
      const root = (context.root = createRoot(document.getElementById("root")));
      await act(async () =>
        root.render(
          React.createElement(
            Provider,
            { store },
            React.createElement(
              MemoryRouter,
              {
                initialEntries: [
                  {
                    pathname: "/register",
                    state: buyReturnState("/courses/tajweed", "Learn Tajweed"),
                  },
                ],
              },
              React.createElement(Capture),
              React.createElement(
                Routes,
                null,
                React.createElement(Route, {
                  path: "/register",
                  element: React.createElement(mod.Register),
                }),
                React.createElement(Route, {
                  path: "/login",
                  element: React.createElement(mod.Login),
                }),
                React.createElement(Route, {
                  path: "*",
                  element: React.createElement("p", null, "Course page"),
                }),
              ),
            ),
          ),
        ),
      );
      const settle = settleWith(document);
      const where = () => document.querySelector("[data-location]");
      const link = (text) =>
        [...document.querySelectorAll("a")].find(
          (a) => a.textContent.trim() === text,
        );
      assert.match(
        document.body.textContent,
        /Create your account to buy Learn Tajweed/,
      );
      // Switching to Log in and back keeps the destination and the buy marker.
      await act(async () => link("Log in").click());
      await settle(() => where().textContent === "/login");
      assert.match(document.body.textContent, /Log in to buy Learn Tajweed/);
      assert.deepEqual(JSON.parse(where().dataset.state), {
        from: "/courses/tajweed",
        checkout: true,
        buying: "Learn Tajweed",
      });
      await act(async () => link("Create an account").click());
      await settle(() => where().textContent === "/register");
      assert.equal(JSON.parse(where().dataset.state).checkout, true);
      const enter = async (name, value) =>
        act(async () => {
          const input = document.querySelector(`input[name="${name}"]`);
          Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            "value",
          ).set.call(input, value);
          input.dispatchEvent(new window.Event("input", { bubbles: true }));
        });
      await enter("name", "Noor Fatima");
      await enter("email", "student@example.test");
      await enter("password", "secret123");
      await act(async () =>
        document
          .querySelector("form")
          .dispatchEvent(
            new window.Event("submit", { bubbles: true, cancelable: true }),
          ),
      );
      await settle(() => where().textContent === "/courses/tajweed");
      // Signed in without a second log-in, and told the course page to open checkout.
      assert.equal(requests.length, 1);
      assert.equal(store.getState().user.user._id, session._id);
      assert.equal(
        mod.api.endpoints.me.select()(store.getState()).data._id,
        session._id,
      );
      assert.deepEqual(JSON.parse(where().dataset.state), {
        startCheckout: true,
      });
      assert.doesNotMatch(where().dataset.state, /secret123|password/);
    } finally {
      await cleanUp(context);
    }
  },
);

// The real routes sit behind NotLoggedIn, which also redirects as soon as a user is
// stored, but without the buy marker. The page's own redirect has to be the last one.
for (const page of ["register", "login"])
  test(`the signed-in redirect on /${page} does not lose the buy marker`, async () => {
    const dom = installDom(`https://frontend.example.test/${page}`);
    const { createRoot } = await import("react-dom/client");
    const { createMemoryRouter, RouterProvider } =
      await import("react-router-dom");
    const previousFetch = globalThis.fetch;
    const context = { dom, previousFetch, apis: [] };
    try {
      const { output, mod } = await compile(
        `export {default as login} from './src/pages/auth/Login.jsx'; export {default as register} from './src/pages/auth/Register.jsx'; export {default as Guard} from './src/components/guards/NotLoggedIn.jsx'; export {default as api} from './src/services/api/user/userAuthApis.js'; export {default as userReducer} from './src/store/slices/userSlice.js';`,
      );
      context.output = output;
      context.apis = [mod.api];
      const session = {
        _id: "learner1",
        role: "user",
        expires: Date.now() + 3600_000,
      };
      globalThis.fetch = async () =>
        page === "login"
          ? Response.json(session)
          : Response.json({ user: session, session }, { status: 201 });
      const store = (context.store = configureStore({
        reducer: {
          user: mod.userReducer,
          [mod.api.reducerPath]: mod.api.reducer,
        },
        preloadedState: { user: { user: null } },
        middleware: (defaults) => defaults().concat(mod.api.middleware),
      }));
      const router = createMemoryRouter(
        [
          {
            path: `/${page}`,
            element: React.createElement(
              mod.Guard,
              null,
              React.createElement(mod[page]),
            ),
          },
          { path: "*", element: React.createElement("p", null, "Course page") },
        ],
        {
          initialEntries: [
            {
              pathname: `/${page}`,
              state: buyReturnState("/courses/tajweed", "Learn Tajweed"),
            },
          ],
        },
      );
      const redirects = [];
      router.subscribe(({ location }) => {
        if (location.pathname !== `/${page}`) redirects.push(location.state);
      });
      const root = (context.root = createRoot(document.getElementById("root")));
      await act(async () =>
        root.render(
          React.createElement(
            Provider,
            { store },
            React.createElement(RouterProvider, { router }),
          ),
        ),
      );
      for (const [name, value] of [
        ["name", "Noor Fatima"],
        ["email", "student@example.test"],
        ["password", "secret123"],
      ])
        await act(async () => {
          const input = document.querySelector(`input[name="${name}"]`);
          if (!input) return;
          Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            "value",
          ).set.call(input, value);
          input.dispatchEvent(new window.Event("input", { bubbles: true }));
        });
      await act(async () =>
        document
          .querySelector("form")
          .dispatchEvent(
            new window.Event("submit", { bubbles: true, cancelable: true }),
          ),
      );
      const settle = settleWith(document);
      await settle(() => document.body.textContent.includes("Course page"));
      await settle(() => true);
      assert.equal(router.state.location.pathname, "/courses/tajweed");
      assert.deepEqual(redirects.at(-1), { startCheckout: true });
      router.dispose();
    } finally {
      await cleanUp(context);
    }
  });

for (const scenario of [
  "opens checkout once",
  "already owns the course",
  "no buy marker",
  "online purchase unavailable",
]) {
  test(`after sign-in the course page ${scenario === "opens checkout once" ? "opens checkout exactly once" : `does not open checkout: ${scenario}`}`, async () => {
    const dom = installDom("https://frontend.example.test/courses/tajweed");
    const { createRoot } = await import("react-dom/client");
    const { MemoryRouter, useLocation } = await import("react-router-dom");
    const previousFetch = globalThis.fetch;
    const context = { dom, previousFetch, apis: [] };
    try {
      const { output, mod } = await compile(
        `export {default as Enrollment} from './src/features/recorded-courses/components/CourseEnrollment.jsx'; export {default as paymentApi} from './src/services/api/user/paymentApi.js'; export {default as learnerApi} from './src/services/api/user/learnerApi.js';`,
      );
      context.output = output;
      context.apis = [mod.paymentApi, mod.learnerApi];
      const user = { _id: "buyer1", name: "Learner", role: "user" };
      const course = {
        id: "course1",
        title: "Tajweed foundations",
        slug: "tajweed",
        enrollmentOpen: true,
        instructor: { id: "teacher1" },
        price: { current: 599 },
      };
      let opened = 0;
      const checkouts = [];
      window.Razorpay = class {
        open() {
          opened++;
        }
        close() {}
      };
      globalThis.fetch = async (request) => {
        const path = new URL(request.url).pathname;
        if (path === "/api/purchases/course1/access")
          return Response.json({
            success: true,
            data: {
              canAccessCourse: scenario === "already owns the course",
              checkoutAvailable: scenario !== "online purchase unavailable",
              enrollmentOpen: true,
            },
          });
        if (path === "/api/payments/checkout") {
          checkouts.push(await request.json());
          return Response.json({
            success: true,
            data: {
              intentId: "a".repeat(24),
              courseId: course.id,
              state: "pending",
              amountMinor: 59900,
              currency: "INR",
              checkout: {
                provider: "razorpay",
                orderId: "order_one",
                publicKey: "rzp_live_public",
              },
            },
          });
        }
        return Response.json({
          success: true,
          data: {
            intentId: "a".repeat(24),
            courseId: course.id,
            state: "pending",
            amountMinor: 59900,
            currency: "INR",
          },
        });
      };
      const store = (context.store = configureStore({
        reducer: {
          user: () => ({ user }),
          ...Object.fromEntries(
            context.apis.map((api) => [api.reducerPath, api.reducer]),
          ),
        },
        middleware: (defaults) =>
          defaults().concat(...context.apis.map((api) => api.middleware)),
      }));
      const Capture = () => {
        const location = useLocation();
        return React.createElement("output", {
          "data-state": JSON.stringify(location.state),
        });
      };
      const root = (context.root = createRoot(document.getElementById("root")));
      await act(async () =>
        root.render(
          React.createElement(
            Provider,
            { store },
            React.createElement(
              MemoryRouter,
              {
                initialEntries: [
                  {
                    pathname: "/courses/tajweed",
                    state:
                      scenario === "no buy marker"
                        ? null
                        : { startCheckout: true },
                  },
                ],
              },
              React.createElement(Capture),
              React.createElement(mod.Enrollment, { course }),
            ),
          ),
        ),
      );
      const settle = settleWith(document);
      const state = () => document.querySelector("[data-state]").dataset.state;
      if (scenario === "opens checkout once") {
        await settle(() => opened === 1);
        assert.equal(checkouts.length, 1);
        assert.equal(state(), "null", "the marker is cleared once used");
        // Re-rendering the same page never starts a second checkout.
        await settle(() => true);
        await new Promise((resolve) => setTimeout(resolve, 100));
        assert.equal(checkouts.length, 1);
        assert.equal(opened, 1);
        return;
      }
      if (scenario === "already owns the course")
        await settle(() => document.querySelector('a[href="/learn/tajweed"]'));
      else if (scenario === "online purchase unavailable")
        await settle(() =>
          document.body.textContent.includes(
            "Online purchases are not available",
          ),
        );
      else
        await settle(() =>
          [...document.querySelectorAll("button")].some((b) =>
            b.textContent.includes("Enroll Now for"),
          ),
        );
      await new Promise((resolve) => setTimeout(resolve, 100));
      assert.equal(checkouts.length, 0);
      assert.equal(opened, 0);
      assert.equal(state(), "null");
    } finally {
      await cleanUp(context);
    }
  });
}

test("visitors who are not signed in see Enroll Now with the price, which starts sign-up with the course remembered", async () => {
  const dom = installDom("https://frontend.example.test/courses/tajweed");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { MemoryRouter } = await import("react-router-dom");
  const { output, mod } = await compile(
    `export {default as Enrollment} from './src/features/recorded-courses/components/CourseEnrollment.jsx';`,
  );
  try {
    const render = (price) =>
      renderToStaticMarkup(
        React.createElement(
          Provider,
          {
            store: configureStore({
              reducer: { user: () => ({ user: null }) },
            }),
          },
          React.createElement(
            MemoryRouter,
            null,
            React.createElement(mod.Enrollment, {
              course: {
                id: "course1",
                title: "Tajweed foundations",
                slug: "tajweed",
                enrollmentOpen: true,
                instructor: { id: "teacher1" },
                price: { current: price },
              },
            }),
          ),
        ),
      );
    const paid = render(599);
    assert.match(paid, /href="\/register"[^>]*>Enroll Now for ₹599</);
    assert.match(
      paid,
      /Create your free account, complete your payment and start learning\./,
    );
    assert.match(paid, /href="\/login"/);
    assert.doesNotMatch(paid, /Log in to enroll/);
    assert.match(render(0), /href="\/register"[^>]*>Enroll for free/);
  } finally {
    await unlink(output).catch(() => {});
    dom.window.close();
  }
});

test("on a phone, the bottom bar's Enroll Now starts sign-up for visitors who are not signed in", async () => {
  const dom = installDom("https://frontend.example.test/courses/tajweed");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { MemoryRouter } = await import("react-router-dom");
  const { output, mod } = await compile(
    `export {MobileEnrollBar} from './src/pages/recorded-courses/CourseDetailParts.jsx'; export {default as paymentApi} from './src/services/api/user/paymentApi.js';`,
  );
  try {
    const render = (price) =>
      renderToStaticMarkup(
        React.createElement(
          Provider,
          {
            store: configureStore({
              reducer: {
                user: () => ({ user: null }),
                [mod.paymentApi.reducerPath]: mod.paymentApi.reducer,
              },
              middleware: (defaults) =>
                defaults().concat(mod.paymentApi.middleware),
            }),
          },
          React.createElement(
            MemoryRouter,
            { initialEntries: ["/courses/tajweed?ref=ad"] },
            React.createElement(mod.MobileEnrollBar, {
              course: {
                id: "course1",
                title: "Tajweed foundations",
                slug: "tajweed",
                enrollmentOpen: true,
                instructor: { id: "teacher1" },
                price: { current: price },
              },
            }),
          ),
        ),
      );
    const paid = render(599);
    assert.match(paid, /href="\/register"[^>]*>Enroll Now</);
    assert.doesNotMatch(paid, /#course-enrollment/);
    assert.match(render(0), /href="\/register"[^>]*>Enroll for free/);
  } finally {
    await unlink(output).catch(() => {});
    dom.window.close();
  }
});

for (const scenario of [
  "opens checkout once",
  "free course",
  "online purchase unavailable",
  "tap while the card is still checking",
]) {
  test(`on a phone, the bottom bar for a signed-in learner: ${scenario}`, async () => {
    const dom = installDom("https://frontend.example.test/courses/tajweed");
    const { createRoot } = await import("react-dom/client");
    const { MemoryRouter } = await import("react-router-dom");
    const previousFetch = globalThis.fetch;
    const context = { dom, previousFetch, apis: [] };
    try {
      const { output, mod } = await compile(
        `export {default as Enrollment} from './src/features/recorded-courses/components/CourseEnrollment.jsx'; export {MobileEnrollBar} from './src/pages/recorded-courses/CourseDetailParts.jsx'; export {default as paymentApi} from './src/services/api/user/paymentApi.js'; export {default as learnerApi} from './src/services/api/user/learnerApi.js';`,
      );
      context.output = output;
      context.apis = [mod.paymentApi, mod.learnerApi];
      const user = { _id: "buyer1", name: "Learner", role: "user" };
      const course = {
        id: "course1",
        title: "Tajweed foundations",
        slug: "tajweed",
        enrollmentOpen: true,
        instructor: { id: "teacher1" },
        price: { current: scenario === "free course" ? 0 : 599 },
      };
      const scrolled = [];
      window.HTMLElement.prototype.scrollIntoView = function (options) {
        scrolled.push([this.id, options]);
      };
      let opened = 0,
        dismiss;
      window.Razorpay = class {
        constructor(options) {
          dismiss = options.modal.ondismiss;
        }
        open() {
          opened++;
        }
        close() {}
      };
      const checkouts = [],
        enrollments = [];
      const pending = {
        intentId: "a".repeat(24),
        courseId: course.id,
        state: "pending",
        amountMinor: 59900,
        currency: "INR",
      };
      let releaseAccess;
      const accessGate =
        scenario === "tap while the card is still checking"
          ? new Promise((resolve) => (releaseAccess = resolve))
          : null;
      globalThis.fetch = async (request) => {
        const path = new URL(request.url).pathname;
        if (path === "/api/purchases/course1/access") {
          await accessGate;
          return Response.json({
            success: true,
            data: {
              canAccessCourse: false,
              checkoutAvailable: scenario !== "online purchase unavailable",
              enrollmentOpen: true,
            },
          });
        }
        if (path === "/api/payments/checkout") {
          checkouts.push(await request.json());
          return Response.json({
            success: true,
            data: {
              ...pending,
              checkout: {
                provider: "razorpay",
                orderId: "order_one",
                publicKey: "rzp_live_public",
              },
            },
          });
        }
        if (path === "/api/learner/enrollments/free") {
          enrollments.push(await request.json());
          return Response.json({ success: true, data: {} });
        }
        return Response.json({ success: true, data: pending });
      };
      const store = (context.store = configureStore({
        reducer: {
          user: () => ({ user }),
          ...Object.fromEntries(
            context.apis.map((api) => [api.reducerPath, api.reducer]),
          ),
        },
        middleware: (defaults) =>
          defaults().concat(...context.apis.map((api) => api.middleware)),
      }));
      const root = (context.root = createRoot(document.getElementById("root")));
      await act(async () =>
        root.render(
          React.createElement(
            Provider,
            { store },
            React.createElement(
              MemoryRouter,
              { initialEntries: ["/courses/tajweed"] },
              React.createElement(
                "div",
                { id: "course-enrollment" },
                React.createElement(mod.Enrollment, { course }),
              ),
              React.createElement(mod.MobileEnrollBar, { course }),
            ),
          ),
        ),
      );
      const settle = settleWith(document);
      const bar = () => document.querySelector(".cd-mobile-bar button");
      const press = async () => {
        await act(async () => bar().click());
      };
      if (scenario === "tap while the card is still checking") {
        await settle(() =>
          document.body.textContent.includes("Checking course access"),
        );
        await press();
        assert.equal(checkouts.length, 0, "nothing starts before the check");
        await act(async () => releaseAccess());
        await settle(() => opened === 1);
        assert.equal(checkouts.length, 1, "the held tap is used once");
        assert.deepEqual(scrolled, [["course-enrollment", { block: "start" }]]);
        return;
      }
      if (scenario === "online purchase unavailable") {
        await settle(() =>
          document.body.textContent.includes(
            "Online purchases are not available",
          ),
        );
        await press();
        await new Promise((resolve) => setTimeout(resolve, 100));
        assert.equal(checkouts.length, 0);
        assert.equal(opened, 0);
        assert.deepEqual(scrolled, [["course-enrollment", { block: "start" }]]);
        return;
      }
      const label =
        scenario === "free course" ? "Enroll for free" : "Enroll Now for";
      await settle(() =>
        [...document.querySelectorAll("#course-enrollment button")].some((b) =>
          b.textContent.includes(label),
        ),
      );
      // The bar keeps a short label; the card shows the price.
      assert.equal(
        bar().textContent,
        scenario === "free course" ? "Enroll for free" : "Enroll Now",
      );
      await press();
      assert.deepEqual(scrolled, [["course-enrollment", { block: "start" }]]);
      if (scenario === "free course") {
        await settle(() => enrollments.length === 1);
        assert.deepEqual(enrollments, [{ courseId: "course1" }]);
        assert.equal(checkouts.length, 0);
        return;
      }
      await settle(() => opened === 1);
      assert.equal(checkouts.length, 1);
      // A second press while checkout is open does nothing more.
      await press();
      await new Promise((resolve) => setTimeout(resolve, 100));
      assert.equal(checkouts.length, 1);
      assert.equal(opened, 1);
      // After closing checkout without paying, the card offers Continue
      // payment, and one tap on the bar reopens the same order.
      await act(async () => dismiss());
      await settle(() =>
        [...document.querySelectorAll("#course-enrollment button")].some((b) =>
          b.textContent.includes("Continue payment"),
        ),
      );
      await press();
      await settle(() => opened === 2);
      assert.equal(checkouts.length, 2);
      assert.equal(
        checkouts[1].idempotencyKey,
        checkouts[0].idempotencyKey,
        "continuing uses the same order, so it can never charge twice",
      );
      assert.equal(scrolled.length, 3);
    } finally {
      await cleanUp(context);
    }
  });
}

// A learner who comes back with an older checkout saved in this browser.
for (const earlier of ["failed", "review_required"]) {
  test(`on a phone, the bottom bar after an earlier payment that is ${earlier}`, async () => {
    const dom = installDom("https://frontend.example.test/courses/tajweed");
    const { createRoot } = await import("react-dom/client");
    const { MemoryRouter } = await import("react-router-dom");
    const previousFetch = globalThis.fetch;
    const context = { dom, previousFetch, apis: [] };
    try {
      const { output, mod } = await compile(
        `export {default as Enrollment} from './src/features/recorded-courses/components/CourseEnrollment.jsx'; export {MobileEnrollBar} from './src/pages/recorded-courses/CourseDetailParts.jsx'; export {default as paymentApi} from './src/services/api/user/paymentApi.js'; export {default as learnerApi} from './src/services/api/user/learnerApi.js';`,
      );
      context.output = output;
      context.apis = [mod.paymentApi, mod.learnerApi];
      const user = { _id: "buyer1", name: "Learner", role: "user" };
      const course = {
        id: "course1",
        title: "Tajweed foundations",
        slug: "tajweed",
        enrollmentOpen: true,
        instructor: { id: "teacher1" },
        price: { current: 599 },
      };
      const oldKey = randomUUID();
      const oldIntent = "b".repeat(24);
      localStorage.setItem(
        "qs:checkout:buyer1:course1",
        JSON.stringify({ idempotencyKey: oldKey, intentId: oldIntent }),
      );
      const scrolled = [];
      window.HTMLElement.prototype.scrollIntoView = function (options) {
        scrolled.push([this.id, options]);
      };
      let opened = 0;
      window.Razorpay = class {
        constructor() {}
        open() {
          opened++;
        }
        close() {}
      };
      const checkouts = [];
      const base = {
        courseId: course.id,
        amountMinor: 59900,
        currency: "INR",
      };
      globalThis.fetch = async (request) => {
        const path = new URL(request.url).pathname;
        if (path === "/api/purchases/course1/access")
          return Response.json({
            success: true,
            data: {
              canAccessCourse: false,
              checkoutAvailable: true,
              enrollmentOpen: true,
            },
          });
        if (path === "/api/payments/checkout") {
          checkouts.push(await request.json());
          return Response.json({
            success: true,
            data: {
              ...base,
              intentId: "c".repeat(24),
              state: "pending",
              checkout: {
                provider: "razorpay",
                orderId: "order_new",
                publicKey: "rzp_live_public",
              },
            },
          });
        }
        if (path.includes(oldIntent))
          return Response.json({
            success: true,
            data: { ...base, intentId: oldIntent, state: earlier },
          });
        return Response.json({
          success: true,
          data: { ...base, intentId: "c".repeat(24), state: "pending" },
        });
      };
      const store = (context.store = configureStore({
        reducer: {
          user: () => ({ user }),
          ...Object.fromEntries(
            context.apis.map((api) => [api.reducerPath, api.reducer]),
          ),
        },
        middleware: (defaults) =>
          defaults().concat(...context.apis.map((api) => api.middleware)),
      }));
      const root = (context.root = createRoot(document.getElementById("root")));
      await act(async () =>
        root.render(
          React.createElement(
            Provider,
            { store },
            React.createElement(
              MemoryRouter,
              { initialEntries: ["/courses/tajweed"] },
              React.createElement(
                "div",
                { id: "course-enrollment" },
                React.createElement(mod.Enrollment, { course }),
              ),
              React.createElement(mod.MobileEnrollBar, { course }),
            ),
          ),
        ),
      );
      const settle = settleWith(document);
      const press = async () => {
        await act(async () =>
          document.querySelector(".cd-mobile-bar button").click(),
        );
      };
      if (earlier === "review_required") {
        await settle(() =>
          document.body.textContent.includes("Your payment needs review"),
        );
        await press();
        await new Promise((resolve) => setTimeout(resolve, 100));
        assert.equal(checkouts.length, 0, "never pay again during a review");
        assert.equal(opened, 0);
        assert.deepEqual(scrolled, [["course-enrollment", { block: "start" }]]);
        return;
      }
      // The card shows Enroll Now again after a failed payment, so one tap buys.
      await settle(() =>
        document.body.textContent.includes("The payment was not completed."),
      );
      await press();
      await settle(() => opened === 1);
      assert.equal(checkouts.length, 1);
      assert.notEqual(
        checkouts[0].idempotencyKey,
        oldKey,
        "a failed order is never reused",
      );
      assert.deepEqual(scrolled, [["course-enrollment", { block: "start" }]]);
    } finally {
      await cleanUp(context);
    }
  });
}
