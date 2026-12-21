import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { Buffer } from "node:buffer";
import { resolve } from "node:path";
import process from "node:process";
import { JSDOM } from "jsdom";

const TOKEN = "0123456789abcdef0123456789abcdef";
const compiled = await build({
  stdin: {
    contents: "export * from './src/features/analytics/visitor-analytics.js';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  alias: { "@": resolve("src") },
  define: { "import.meta.env": JSON.stringify({ PROD: true }) },
});
let copies = 0;

// Each call gets a fresh page and a fresh copy of the module.
async function open(url, { navigationApi = true } = {}) {
  const { window } = new JSDOM("<!doctype html><head></head>", { url });
  globalThis.window = window;
  globalThis.document = window.document;
  if (navigationApi) window.navigation = new window.EventTarget();
  const code = `${compiled.outputFiles[0].text}\n// ${copies++}`;
  const module = await import(
    `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
  );
  return {
    window,
    start: module.startVisitorAnalytics,
    token: module.SITE_TOKEN,
    scripts: () => [...window.document.querySelectorAll("script")],
  };
}

test("the counter loads once, only on the live site and only on public pages", async () => {
  const live = await open("https://www.darslearn.com/reset-password?token=x");
  assert.match(live.token, /^[a-f0-9]{32}$/);
  for (const path of [
    "/reset-password",
    "/verify-email",
    "/email-preferences",
    "/dashboard/learning",
    "/learn/quran/lesson",
    "/admin/marketing",
    "/verify/ABC123",
  ])
    assert.equal(live.start(path, TOKEN), false, path);
  assert.equal(live.scripts().length, 0);
  assert.equal(live.start("/", TOKEN), true);
  assert.equal(live.start("/courses", TOKEN), true);
  const [script, ...others] = live.scripts();
  assert.equal(others.length, 0);
  assert.equal(
    script.src,
    "https://static.cloudflareinsights.com/beacon.min.js",
  );
  assert.deepEqual(JSON.parse(script.dataset.cfBeacon), {
    token: TOKEN,
    spa: true,
  });

  for (const url of [
    "http://localhost:5173/",
    "https://quranscholars-git-test.vercel.app/",
    "https://darslearn.com.example.test/",
  ]) {
    const page = await open(url);
    assert.equal(page.start("/", TOKEN), false, url);
    assert.equal(page.scripts().length, 0, url);
  }
  const unset = await open("https://www.darslearn.com/");
  assert.equal(unset.start("/", ""), false);
});

test("Cloudflare hears about public page changes only, and nothing is sent from private pages", async () => {
  const { window, start, scripts } = await open("https://www.darslearn.com/");
  start("/", TOKEN);
  const heard = [];
  // Cloudflare's own listener is added later, when its script has loaded.
  window.navigation.addEventListener("navigate", (event) =>
    heard.push(new URL(event.destination.url).pathname),
  );
  window.__cfBeacon = { token: TOKEN };
  const navigate = (path, sameDocument = true) => {
    const event = new window.Event("navigate");
    const url = new URL(path, window.location.href).href;
    event.destination = { url, sameDocument };
    window.navigation.dispatchEvent(event);
    if (sameDocument) window.history.pushState({}, "", path);
  };

  navigate("/courses");
  navigate("/courses?search=quran");
  navigate("/courses/quran");
  navigate("/courses/quran#free-lesson");
  assert.deepEqual(heard, ["/courses", "/courses/quran"]);

  navigate("/dashboard");
  navigate("/learn/quran/lesson");
  assert.equal(window.__cfBeacon, undefined);
  assert.equal(scripts()[0].dataset.cfBeacon, undefined);
  navigate("/about");
  assert.deepEqual(heard, ["/courses", "/courses/quran", "/about"]);
  assert.deepEqual(window.__cfBeacon, { token: TOKEN });
  assert.equal(JSON.parse(scripts()[0].dataset.cfBeacon).token, TOKEN);

  // Leaving the site is not a page change inside it.
  navigate("https://api.example.test/", false);
  assert.equal(heard.length, 4);
});

test("without the Navigation API only the first public page is counted", async () => {
  const { window, start, scripts } = await open("https://www.darslearn.com/", {
    navigationApi: false,
  });
  assert.equal(start("/", TOKEN), true);
  assert.equal(JSON.parse(scripts()[0].dataset.cfBeacon).spa, false);
  window.__cfBeacon = { token: TOKEN };
  start("/dashboard", TOKEN);
  assert.equal(window.__cfBeacon, undefined);
  start("/about", TOKEN);
  assert.deepEqual(window.__cfBeacon, { token: TOKEN });
});
