import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { writeFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";

test("shared API requests include cookies and CSRF headers without breaking multipart uploads", async () => {
  const output = resolve("tests", `api-fixture-${randomUUID()}.mjs`);
  const compiled = await build({
    entryPoints: ["src/services/api/base-query.js"],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    packages: "external",
    define: {
      "import.meta.env": JSON.stringify({
        VITE_API_URL: "https://api.example",
      }),
    },
  });
  await writeFile(output, compiled.outputFiles[0].text);
  const originalFetch = globalThis.fetch;
  const requests = [];
  try {
    globalThis.fetch = async (req) => {
      requests.push(req);
      if (new URL(req.url).pathname === "/api/auth/me")
        return Response.json({ _id: "user", expires: Date.now() + 3_600_000 });
      return Response.json({ ok: true });
    };
    const { apiBaseQuery } = await import(pathToFileURL(output));
    const api = {
      signal: new AbortController().signal,
      getState: () => ({}),
      dispatch: () => {},
    };
    await apiBaseQuery("/api/auth/me", api, {});
    await apiBaseQuery(
      {
        url: "/api/auth/login",
        method: "POST",
        body: { email: "test@example.com", password: "example-password" },
      },
      api,
      {},
    );
    const form = new FormData();
    form.append(
      "file",
      new Blob(["image"], { type: "image/png" }),
      "avatar.png",
    );
    await apiBaseQuery(
      { url: "/api/upload/avatar", method: "POST", body: form },
      api,
      {},
    );
    // The upload confirms the login first (requests[2]), then sends the files.
    assert.equal(requests.length, 4);
    for (const req of requests) {
      assert.equal(req.credentials, "include");
      assert.equal(new URL(req.url).origin, "https://api.example");
    }
    assert.equal(requests[0].headers.get("x-csrf-protection"), null);
    assert.equal(requests[1].headers.get("x-csrf-protection"), "1");
    assert.equal(new URL(requests[2].url).pathname, "/api/auth/me");
    assert.equal(requests[3].headers.get("x-csrf-protection"), "1");
    assert.match(
      requests[3].headers.get("content-type"),
      /^multipart\/form-data; boundary=/,
    );
  } finally {
    globalThis.fetch = originalFetch;
    await unlink(output);
  }
});

test("uploads renew an expired login before sending files, and never send them signed out", async () => {
  const output = resolve("tests", `upload-auth-fixture-${randomUUID()}.mjs`);
  const compiled = await build({
    entryPoints: ["src/services/api/base-query.js"],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    packages: "external",
    define: {
      "import.meta.env": JSON.stringify({
        VITE_API_URL: "https://api.example",
      }),
    },
  });
  await writeFile(output, compiled.outputFiles[0].text);
  const originalFetch = globalThis.fetch;
  const calls = [];
  let refreshWorks = true;
  try {
    globalThis.fetch = async (req) => {
      const path = new URL(req.url).pathname;
      calls.push(`${req.method} ${path}`);
      if (path === "/api/auth/me")
        return Response.json({ message: "Expired" }, { status: 401 });
      if (path === "/api/auth/refresh")
        return refreshWorks
          ? Response.json({ _id: "user", expires: Date.now() + 3_600_000 })
          : Response.json({ message: "Expired" }, { status: 401 });
      return Response.json({ ok: true });
    };
    const { apiBaseQuery } = await import(pathToFileURL(output));
    const dispatched = [];
    const api = {
      signal: new AbortController().signal,
      getState: () => ({}),
      dispatch: (action) => dispatched.push(action),
    };
    const upload = () => {
      const form = new FormData();
      form.append("documents", new Blob(["pdf"]), "certificate.pdf");
      return apiBaseQuery(
        { url: "/api/instructor-applications/me", method: "POST", body: form },
        api,
        {},
      );
    };

    const sent = await upload();
    assert.deepEqual(sent.data, { ok: true });
    assert.deepEqual(calls, [
      "GET /api/auth/me",
      "POST /api/auth/refresh",
      "POST /api/instructor-applications/me",
    ]);
    assert.equal(dispatched.at(-1).payload._id, "user");

    calls.length = 0;
    refreshWorks = false;
    const refused = await upload();
    assert.equal(refused.error.status, 401);
    assert.deepEqual(calls, ["GET /api/auth/me", "POST /api/auth/refresh"]);
    assert.equal(dispatched.at(-1).payload, null);
  } finally {
    globalThis.fetch = originalFetch;
    await unlink(output);
  }
});

test("temporary course/playback reads retry, while failed writes and permission denials are never replayed", async () => {
  const output = resolve("tests", `retry-fixture-${randomUUID()}.mjs`);
  const compiled = await build({
    entryPoints: ["src/services/api/base-query.js"],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    packages: "external",
    define: {
      "import.meta.env": JSON.stringify({
        VITE_API_URL: "https://api.example",
      }),
    },
  });
  await writeFile(output, compiled.outputFiles[0].text);
  const previousFetch = globalThis.fetch;
  try {
    const { apiBaseQuery } = await import(pathToFileURL(output));
    const api = {
      signal: new AbortController().signal,
      getState: () => ({}),
      dispatch() {},
    };
    for (const url of [
      "/api/public/recorded-courses",
      "/api/recorded-courses/course/sections/section/lessons/lesson/playback",
    ]) {
      let attempts = 0;
      globalThis.fetch = async () =>
        ++attempts === 1
          ? Response.json({ code: "DATABASE_UNAVAILABLE" }, { status: 503 })
          : Response.json({ success: true, data: {} });
      const result = await apiBaseQuery(url, api, { retryTransientRead: true });
      assert(result.data);
      assert.equal(attempts, 2);
    }
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      let attempts = 0;
      globalThis.fetch = async () => {
        attempts++;
        return Response.json({ code: "DATABASE_UNAVAILABLE" }, { status: 503 });
      };
      const result = await apiBaseQuery(
        { url: "/api/payments/checkout", method, body: {} },
        api,
        { retryTransientRead: true },
      );
      assert.equal(result.error.status, 503);
      assert.equal(attempts, 1);
    }
    for (const status of [403, 404]) {
      let attempts = 0;
      globalThis.fetch = async () => {
        attempts++;
        return Response.json({}, { status });
      };
      assert.equal(
        (
          await apiBaseQuery("/api/learner/courses/course", api, {
            retryTransientRead: true,
          })
        ).error.status,
        status,
      );
      assert.equal(attempts, 1);
    }
    let attempts = 0;
    globalThis.fetch = async () => {
      attempts++;
      return Response.json({}, { status: 503 });
    };
    assert.equal(
      (
        await apiBaseQuery("/api/public/recorded-courses", api, {
          retryTransientRead: true,
        })
      ).error.status,
      503,
    );
    assert.equal(
      attempts,
      3,
      "an ongoing outage is surfaced after bounded retries",
    );
  } finally {
    globalThis.fetch = previousFetch;
    await unlink(output);
  }
});

test("a page waits when the API asks for a short pause, and never repeats a write", async (t) => {
  const output = resolve("tests", `pause-fixture-${randomUUID()}.mjs`);
  const compiled = await build({
    entryPoints: ["src/services/api/base-query.js"],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    packages: "external",
    define: {
      "import.meta.env": JSON.stringify({
        VITE_API_URL: "https://api.example",
      }),
    },
  });
  await writeFile(output, compiled.outputFiles[0].text);
  const originalFetch = globalThis.fetch;
  const originalTimeout = globalThis.setTimeout;
  const waits = [];
  let calls, refusals, retryAfter;
  t.after(async () => {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalTimeout;
    await unlink(output);
  });
  globalThis.fetch = async () => {
    calls++;
    if (refusals-- > 0)
      return Response.json(
        { message: "Please wait" },
        { status: 429, headers: { "Retry-After": retryAfter } },
      );
    return Response.json({ ok: true });
  };
  globalThis.setTimeout = (work, ms, ...rest) => {
    waits.push(ms);
    return originalTimeout(work, 0, ...rest);
  };
  const { apiBaseQuery } = await import(pathToFileURL(output));
  const ask = async (args, wait, times = 1) => {
    calls = 0;
    waits.length = 0;
    refusals = times;
    retryAfter = wait;
    const controller = new AbortController();
    return apiBaseQuery(
      args,
      { signal: controller.signal, getState: () => ({}), dispatch() {} },
      {},
    );
  };
  const page = await ask("/api/courses", "7");
  assert.deepEqual([page.data, calls], [{ ok: true }, 2]);
  assert(waits.some((ms) => ms >= 7000 && ms < 8000));
  // Only one more try, no long waits, and no repeated writes.
  const busy = await ask("/api/courses", "7", 5);
  assert.deepEqual([busy.error.status, calls], [429, 2]);
  const long = await ask("/api/courses", "600");
  assert.deepEqual([long.error.status, calls], [429, 1]);
  const write = await ask({ url: "/api/questions", method: "POST" }, "7");
  assert.deepEqual([write.error.status, calls], [429, 1]);
});
