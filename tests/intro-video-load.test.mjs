import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { JSDOM } from "jsdom";

// The course page is where ads land. Its introduction video must not download
// anything until the visitor presses play.
test(
  "the introduction video shows its play button and gives the browser no address before play",
  { timeout: 30_000 },
  async () => {
    const dom = new JSDOM("<!doctype html><body><div id='root'></div></body>", {
      url: "https://frontend.example.test/courses/recitation",
      pretendToBeVisual: true,
    });
    const { window } = dom;
    window.matchMedia = () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    });
    for (const name of ["IntersectionObserver", "ResizeObserver"])
      window[name] = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    window.VTTCue = class {};
    window.MediaSource = class {
      static isTypeSupported() {
        return true;
      }
    };
    // Pretend to be a browser with built-in HLS, such as Safari or new Chrome.
    window.HTMLMediaElement.prototype.canPlayType = () => "maybe";
    window.HTMLMediaElement.prototype.load = () => {};
    window.HTMLMediaElement.prototype.pause = () => {};
    for (const key of Object.getOwnPropertyNames(window)) {
      if (key in globalThis && key !== "navigator" && !/Event|^Abort/.test(key))
        continue;
      Object.defineProperty(globalThis, key, {
        configurable: true,
        writable: true,
        value: window[key],
      });
    }
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: window,
    });

    const output = resolve("tests", `intro-video-fixture-${randomUUID()}.mjs`);
    const compiled = await build({
      stdin: {
        contents: `
          import { createRoot } from "react-dom/client";
          import { createElement } from "react";
          import CourseVideo from "./src/features/recorded-courses/components/CourseVideo.jsx";
          export const show = (node, props) => {
            const root = createRoot(node);
            root.render(createElement(CourseVideo, props));
            return () => root.unmount();
          };`,
        resolveDir: process.cwd(),
      },
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      external: ["hls.js"],
      jsx: "automatic",
      alias: { "@": resolve("src") },
      loader: { ".css": "empty" },
      define: { "process.env.NODE_ENV": '"production"' },
    });
    await writeFile(output, compiled.outputFiles[0].text);
    try {
      const { show } = await import(pathToFileURL(output));
      const node = document.getElementById("root");
      const given = [];
      new window.MutationObserver((records) => {
        for (const record of records)
          // React takes the address away again in the same step.
          for (const changed of [...record.addedNodes, ...record.removedNodes])
            for (const element of [
              changed,
              ...(changed.querySelectorAll?.("video, source") || []),
            ])
              if (element.getAttribute?.("src")?.includes(".m3u8"))
                given.push(element.tagName);
      }).observe(node, { childList: true, subtree: true });
      const render = async (props) => {
        const remove = show(node, {
          src: {
            src: "https://video.example.test/intro/master.m3u8",
            type: "application/x-mpegurl",
          },
          title: "Introduction",
          ...props,
        });
        for (let i = 0; i < 100 && !node.querySelector("video"); i++)
          await new Promise((done) => setTimeout(done, 50));
        await new Promise((done) => setTimeout(done, 100));
        return remove;
      };

      let remove = await render({ loadOnPlay: true });
      const player = node.querySelector(".qs-video-player");
      assert.ok(player.hasAttribute("data-load-on-play"));
      assert.equal(player.hasAttribute("data-can-load"), false);
      assert.ok(node.querySelector("video"), "the player is ready for a tap");
      assert.ok(
        node.querySelector('.player-center-button[aria-label="Play video"]'),
      );
      assert.equal(node.querySelector(".player-buffering"), null);
      assert.deepEqual(given, []);
      remove();

      // Lessons and other videos keep loading as before.
      remove = await render({});
      assert.equal(
        node
          .querySelector(".qs-video-player")
          .hasAttribute("data-load-on-play"),
        false,
      );
      assert.equal(node.querySelector(".player-center-button"), null);
      assert.ok(node.querySelector(".player-buffering"));
      assert.ok(given.length, "the check above can detect an address");
      remove();
    } finally {
      await unlink(output).catch(() => {});
      window.close();
    }
  },
);
