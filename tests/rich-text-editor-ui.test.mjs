import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { writeFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { JSDOM } from "jsdom";
import React, { act } from "react";

test(
  "the visual editor offers each field's formatting, saves clean text, and stays accessible",
  { timeout: 40_000 },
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
      "Text",
      "Range",
      "DocumentFragment",
      "MutationObserver",
      "Event",
      "KeyboardEvent",
      "MouseEvent",
    ])
      Object.defineProperty(globalThis, key, {
        configurable: true,
        writable: true,
        value: key === "window" ? dom.window : dom.window[key],
      });
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    // JSDOM has no ClipboardEvent; ProseMirror's paste helpers only need a paste event.
    globalThis.ClipboardEvent = class extends dom.window.Event {
      constructor(type, init = {}) {
        super(type, init);
        this.clipboardData = init.clipboardData ?? null;
      }
    };
    globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
    globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(
      dom.window,
    );
    globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(
      dom.window,
    );
    const output = resolve("tests", `rich-text-editor-${randomUUID()}.mjs`);
    let root;
    try {
      const compiled = await build({
        stdin: {
          contents: `export {default as Field} from './src/components/rich-text/RichTextField.jsx';`,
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
      });
      await writeFile(output, compiled.outputFiles[0].text);
      const { Field } = await import(pathToFileURL(output));
      const { createRoot } = await import("react-dom/client");
      root = createRoot(document.getElementById("root"));
      const settle = async (condition) => {
        for (let n = 0; n < 100; n++) {
          await act(async () => {
            await new Promise((done) => setTimeout(done, 10));
          });
          if (condition()) return;
        }
        assert.fail("Editor did not settle");
      };

      const changes = [];
      const render = (props) =>
        act(async () =>
          root.render(
            React.createElement(
              React.Fragment,
              null,
              React.createElement(Field, {
                id: "description",
                label: "Description",
                name: "description",
                describedBy: "description-help",
                required: true,
                onChange: (value) => changes.push(value),
                ...props,
              }),
              React.createElement("p", { id: "description-help" }, "Help"),
            ),
          ),
        );

      // ---------- Course description: every tool, accessible names and state ----------
      await render({
        value: "### Aims\nRead **well** daily.\n\n- One\n- Two",
        format: "courseDescription",
      });
      // The plain text shows while the editor loads.
      await settle(() => document.getElementById("description")?.editor);
      const area = () => document.getElementById("description");
      const editor = area().editor;
      const tools = () =>
        [...document.querySelectorAll(".rte-toolbar button")].map((button) =>
          button.getAttribute("aria-label"),
        );
      assert.deepEqual(tools(), [
        "Bold",
        "Italic",
        "Heading",
        "Bulleted list",
        "Numbered list",
        "Undo",
        "Redo",
      ]);
      assert.equal(area().getAttribute("role"), "textbox");
      assert.equal(area().getAttribute("aria-multiline"), "true");
      assert.equal(area().getAttribute("aria-required"), "true");
      assert.equal(
        document.getElementById(area().getAttribute("aria-labelledby"))
          .textContent,
        "Description",
      );
      assert.deepEqual(area().getAttribute("aria-describedby").split(" "), [
        "description-count",
        "description-help",
      ]);
      assert.equal(area().querySelector("h3").textContent, "Aims");
      assert.equal(area().querySelector("strong").textContent, "well");
      assert.equal(area().querySelectorAll("li").length, 2);
      assert.equal(
        document.querySelector('input[name="description"]').value,
        "### Aims\nRead **well** daily.\n\n- One\n- Two",
      );
      assert.equal(changes.length, 0, "opening the editor changes nothing");
      const toolbar = document.querySelector('[role="toolbar"]');
      assert.equal(
        toolbar.getAttribute("aria-label"),
        "Description formatting",
      );
      assert.equal(
        [...toolbar.querySelectorAll("button")].filter(
          (button) => button.tabIndex === 0,
        ).length,
        1,
        "the toolbar is one tab stop",
      );

      // Bold from the toolbar.
      await act(async () => {
        editor.commands.setContent({
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Recite" }] },
          ],
        });
        editor.commands.selectAll();
      });
      const button = (name) =>
        document.querySelector(`.rte-toolbar button[aria-label="${name}"]`);
      await act(async () => button("Bold").click());
      assert.equal(changes.at(-1), "**Recite**");
      assert.equal(button("Bold").getAttribute("aria-pressed"), "true");
      await act(async () => button("Numbered list").click());
      assert.equal(changes.at(-1), "1. **Recite**");
      await act(async () => button("Undo").click());
      assert.equal(changes.at(-1), "**Recite**");

      // Toolbar clicks return focus to the text on the next frame; let those finish.
      await act(
        () => new Promise((done) => requestAnimationFrame(() => done())),
      );
      // Arrow keys move along the toolbar.
      await act(async () => button("Bold").focus());
      await act(async () =>
        toolbar.dispatchEvent(
          new window.KeyboardEvent("keydown", {
            key: "ArrowRight",
            bubbles: true,
          }),
        ),
      );
      // Compared by identity: diffing two DOM nodes in a failure message exhausts memory.
      assert.ok(
        document.activeElement === button("Italic"),
        `focus is on ${document.activeElement?.getAttribute("aria-label") || document.activeElement?.tagName}`,
      );
      assert.equal(button("Italic").tabIndex, 0);

      // Tab is left to the browser inside a list, so keyboard users can leave the field.
      await act(async () => {
        editor.commands.setContent(
          {
            type: "doc",
            content: [
              {
                type: "bulletList",
                content: [
                  {
                    type: "listItem",
                    content: [
                      {
                        type: "paragraph",
                        content: [{ type: "text", text: "Item" }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
          { emitUpdate: false },
        );
        editor.commands.setTextSelection(3);
      });
      const tab = new window.KeyboardEvent("keydown", {
        key: "Tab",
        bubbles: true,
        cancelable: true,
      });
      area().dispatchEvent(tab);
      assert.equal(tab.defaultPrevented, false);

      // Copied from a web page or a document: styles, links and images are dropped,
      // bold and italic stay, a large heading becomes the field's heading or a paragraph.
      await act(async () => {
        editor.commands.clearContent();
        editor.view.pasteHTML(
          `<h1 style="color:red">Big title</h1><p><span style="font-family:Comic Sans;color:red">Styled</span> <b>bold</b> <i>italic</i> <a href="https://spam.example">link text</a><img src="x" onerror="alert(1)"></p><h3>Week 1</h3><ul><li>One<ul><li>Nested</li></ul></li></ul><table><tr><td>Cell</td></tr></table><script>alert(1)</script>`,
        );
      });
      const pasted = changes.at(-1);
      assert.equal(
        pasted,
        "Big title\n\nStyled **bold** *italic* link text\n\n### Week 1\n\n- One\n- Nested\n\nCell",
      );
      assert.equal(
        area().querySelector("img, a, script, table, span[style]"),
        null,
      );

      // Plain text keeps its paragraphs and lists, and **bold**.
      await act(async () => {
        editor.commands.clearContent();
        editor.view.pasteText(
          "Welcome to the course.\nSecond line.\n\n• First point\n• Second point\n\nThis is **important**.",
        );
      });
      assert.equal(
        changes.at(-1),
        "Welcome to the course.\nSecond line.\n\n- First point\n- Second point\n\nThis is **important**.",
      );

      // A new value from the form (Cancel, reset) replaces the content without a change.
      const count = changes.length;
      await render({ value: "Fresh *start*", format: "courseDescription" });
      assert.equal(area().querySelector("em").textContent, "start");
      assert.equal(changes.length, count);

      // Counter: the stored length, with a clear message over the limit.
      await render({
        value: "x".repeat(10_005),
        format: "courseDescription",
      });
      const counter = document.getElementById("description-count");
      assert.equal(
        counter.textContent,
        "10,005 / 10,000 - shorten by 5 characters",
      );
      assert.equal(counter.dataset.state, "over");
      await render({ value: "Short", format: "courseDescription" });
      assert.equal(counter.textContent, "5 / 30 minimum");
      assert.equal(counter.dataset.state, "short");

      // Disabled while saving.
      await render({
        value: "Short",
        format: "courseDescription",
        disabled: true,
      });
      assert.equal(area().getAttribute("contenteditable"), "false");
      assert.equal(button("Bold").getAttribute("aria-disabled"), "true");

      // ---------- Instructor bio: no headings ----------
      await act(async () => root.render(null));
      await render({
        id: "bio",
        value: "## Background\nI teach *Tajweed*.",
        format: "instructorBio",
      });
      await settle(() => document.getElementById("bio")?.editor);
      assert.deepEqual(tools(), [
        "Bold",
        "Italic",
        "Bulleted list",
        "Numbered list",
        "Undo",
        "Redo",
      ]);
      const bio = document.getElementById("bio");
      assert.equal(bio.querySelector("h1, h2, h3"), null);
      assert.equal(bio.querySelector("strong").textContent, "Background");
      await act(async () =>
        bio.editor.view.pasteHTML("<h2>Pasted heading</h2><p>Text</p>"),
      );
      assert.equal(bio.querySelector("h1, h2, h3"), null);
      assert.doesNotMatch(changes.at(-1), /#/);
    } finally {
      if (root) await act(async () => root.unmount());
      await unlink(output).catch(() => {});
      dom.window.close();
    }
  },
);
