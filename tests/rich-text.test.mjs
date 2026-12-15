import test from "node:test";
import assert from "node:assert/strict";
import {
  fromEditorDoc,
  normalizeRichText,
  parseRichText,
  richTextExcerpt,
  richTextToPlain,
  serializeRichText,
  shortenRichText,
  toEditorDoc,
} from "../src/lib/rich-text/rich-text.js";

const text = (value, marks = {}) => ({ type: "text", text: value, ...marks });
const br = { type: "break" };

test("plain text written before the editor keeps its paragraphs and line breaks", () => {
  assert.deepEqual(
    parseRichText("Line one\nLine two\n\n\nSecond paragraph  "),
    [
      { type: "paragraph", content: [text("Line one"), br, text("Line two")] },
      { type: "paragraph", content: [text("Second paragraph")] },
    ],
  );
  assert.deepEqual(parseRichText(""), []);
  assert.deepEqual(parseRichText(null), []);
  assert.equal(
    richTextToPlain("Plain text, 5 * 3 = 15, C# and #hashtags."),
    "Plain text, 5 * 3 = 15, C# and #hashtags.",
  );
});

test("headings, lists, bold and italic are read from the stored text", () => {
  assert.deepEqual(
    parseRichText(
      "## What you will learn ##\nIntro **bold** and *italic* and ***both***.\n- One\n* Two\n• Three\n1. First\n2) Second\n   continued",
    ),
    [
      { type: "heading", content: [text("What you will learn")] },
      {
        type: "paragraph",
        content: [
          text("Intro "),
          text("bold", { bold: true }),
          text(" and "),
          text("italic", { italic: true }),
          text(" and "),
          text("both", { bold: true, italic: true }),
          text("."),
        ],
      },
      {
        type: "bulletList",
        items: [[text("One")], [text("Two")], [text("Three")]],
      },
      {
        type: "orderedList",
        items: [[text("First")], [text("Second"), br, text("continued")]],
      },
    ],
  );
});

test("stray or unclosed markers stay as text", () => {
  for (const source of [
    "5 * 3 * 2",
    "**not closed",
    "closed only**",
    "** spaced **",
    "a **** b",
    "-not a list",
    "1.5 is a number",
    "#hashtag",
  ])
    assert.equal(richTextToPlain(source), source, source);
  assert.deepEqual(parseRichText("**open *italic*"), [
    {
      type: "paragraph",
      content: [text("**open "), text("italic", { italic: true })],
    },
  ]);
});

test("each field shows only the formatting it allows", () => {
  assert.deepEqual(parseRichText("### Background\n- Item", "instructorBio"), [
    { type: "paragraph", content: [text("Background", { bold: true })] },
    { type: "bulletList", items: [[text("Item")]] },
  ]);
  assert.equal(
    normalizeRichText("## Background\nI teach.", "instructorBio"),
    "**Background**\n\nI teach.",
  );
  assert.deepEqual(
    parseRichText("- Item", {
      heading: false,
      bulletList: false,
      orderedList: false,
    }),
    [{ type: "paragraph", content: [text("- Item")] }],
  );
});

test("text the editor saves reads back exactly, including markers typed as text", () => {
  const documents = [
    [
      {
        type: "heading",
        content: [text("Course "), text("aims", { italic: true })],
      },
      {
        type: "paragraph",
        content: [
          text("Learn "),
          text("Tajweed", { bold: true }),
          text(" with "),
          text("care", { bold: true, italic: true }),
          br,
          text("Line two costs 5 * 3 \\ ** # - 1. stars*"),
        ],
      },
      {
        type: "bulletList",
        items: [[text("- dash first")], [text("1. number first")]],
      },
      {
        type: "orderedList",
        items: [[text("# hash"), br, text("- next line")]],
      },
      { type: "paragraph", content: [text("- starts like a list")] },
      { type: "paragraph", content: [text("12. starts like a number")] },
      { type: "paragraph", content: [text("### starts like a heading")] },
      { type: "paragraph", content: [text("• bullet character")] },
      { type: "heading", content: [text("Learn C# in week 2 ##")] },
    ],
    // Overlapping bold and italic, and formatting that ends or starts at a space.
    [
      {
        type: "paragraph",
        content: [
          text("ab", { bold: true }),
          text("cd", { bold: true, italic: true }),
          text("ef", { italic: true }),
          text(" spaced ", { bold: true }),
          text("x"),
        ],
      },
    ],
  ];
  for (const blocks of documents) {
    const stored = serializeRichText(blocks);
    assert.deepEqual(
      parseRichText(stored),
      parseRichText(serializeRichText(parseRichText(stored))),
      "stable",
    );
    assert.equal(richTextToPlain(stored), plainOf(blocks), stored);
    assert.deepEqual(
      marksByCharacter(parseRichText(stored)),
      marksByCharacter(blocks),
    );
  }
  assert.equal(serializeRichText(documents[1]), "**ab*cd**ef* **spaced** x");
});

// Every visible character keeps its bold and italic (spaces may lose them).
function marksByCharacter(blocks) {
  const out = [];
  for (const block of blocks)
    for (const line of block.items || [block.content])
      for (const item of line)
        if (item.type !== "break")
          for (const char of item.text)
            if (/\S/.test(char))
              out.push(
                `${char}${item.bold ? "B" : ""}${item.italic ? "I" : ""}`,
              );
  return out.join("");
}
const plainOf = (blocks) =>
  blocks
    .flatMap((block) => block.items || [block.content])
    .map((line) =>
      line
        .map((item) => (item.type === "break" ? "\n" : item.text))
        .join("")
        .split("\n")
        .map((part) => part.trim())
        .join("\n"),
    )
    .join("\n");

test("random formatted text survives saving and reading back", () => {
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const pick = (items) => items[Math.floor(random() * items.length)];
  const words = [
    "Quran",
    "تجويد",
    "5",
    "*",
    "**",
    "\\",
    "#",
    "-",
    "1.",
    "a_b",
    "•",
    " ",
    "  ",
    "x*y",
    "end.",
  ];
  for (let round = 0; round < 3000; round++) {
    const line = () =>
      Array.from({ length: 1 + Math.floor(random() * 6) }, () =>
        text(
          Array.from({ length: 1 + Math.floor(random() * 3) }, () =>
            pick(words),
          ).join(pick(["", " "])),
          {
            ...(random() < 0.4 && { bold: true }),
            ...(random() < 0.4 && { italic: true }),
          },
        ),
      );
    const block = () => {
      const kind = pick(["paragraph", "heading", "bulletList", "orderedList"]);
      if (kind === "bulletList" || kind === "orderedList")
        return {
          type: kind,
          items: Array.from({ length: 1 + Math.floor(random() * 3) }, line),
        };
      return {
        type: kind,
        content: random() < 0.3 ? [...line(), br, ...line()] : line(),
      };
    };
    const blocks = Array.from({ length: 1 + Math.floor(random() * 4) }, block);
    const stored = serializeRichText(blocks);
    const read = parseRichText(stored);
    assert.equal(
      marksByCharacter(read),
      marksByCharacter(blocks.filter((b) => plainOf([b]).trim())),
      stored,
    );
    assert.equal(serializeRichText(read), stored, `stable: ${stored}`);
  }
});

test("editor documents convert both ways, and pasted nested lists are flattened", () => {
  const blocks = parseRichText(
    "### Aims\nRead **well**\nand *often*\n\n- One\n- Two\n\n1. First",
  );
  assert.deepEqual(fromEditorDoc(toEditorDoc(blocks)), blocks);
  assert.deepEqual(toEditorDoc([]), {
    type: "doc",
    content: [{ type: "paragraph" }],
  });
  const pasted = {
    type: "doc",
    content: [
      {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [
              { type: "paragraph", content: [{ type: "text", text: "Outer" }] },
              {
                type: "orderedList",
                content: [
                  {
                    type: "listItem",
                    content: [
                      {
                        type: "paragraph",
                        content: [{ type: "text", text: "Inner" }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
  assert.equal(serializeRichText(fromEditorDoc(pasted)), "- Outer\n- Inner");
});

test("long text is shortened at a word inside the block that crosses the limit", () => {
  const blocks = parseRichText(
    "First paragraph here.\n\n- Alpha item\n- Beta item that is long\n- Gamma",
  );
  const short = shortenRichText(blocks, 30);
  assert.equal(short.shortened, true);
  assert.equal(
    richTextToPlain(serializeRichText(short.blocks)),
    "First paragraph here.\nAlpha…",
  );
  assert.equal(shortenRichText(blocks, 1000).shortened, false);
  assert.equal(
    richTextExcerpt("### Hello\n\n**Bold** words and more words", 16),
    "Hello Bold words…",
  );
  assert.equal(richTextExcerpt("Short", 16), "Short");
});
