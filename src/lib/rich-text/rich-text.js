// Formatted text for course descriptions and instructor bios.
//
// It is stored as a small, fixed subset of Markdown, so plain text written before the
// editor existed is still valid and nothing is ever stored or rendered as HTML:
//   blank line        new paragraph
//   single newline    line break
//   ### Heading       sub-heading (only where the field allows headings)
//   - item / 1. item  bulleted and numbered lists (one level)
//   **bold** *italic*
// A backslash keeps a marker as plain text, for example \* or 1\. .
// This module has no editor code, so public pages can render text without loading the editor.

// Per-field settings: which formatting each field offers, and its length limits.
// Lengths count the stored text, exactly as the API validates it.
export const RICH_TEXT_FORMATS = Object.freeze({
  courseDescription: Object.freeze({
    heading: true,
    bulletList: true,
    orderedList: true,
    bold: true,
    italic: true,
    min: 30,
    max: 10000,
  }),
  instructorBio: Object.freeze({
    heading: false,
    bulletList: true,
    orderedList: true,
    bold: true,
    italic: true,
    min: 50,
    max: 3000,
  }),
});

export function richTextFormat(format) {
  if (format && typeof format === "object") return format;
  return RICH_TEXT_FORMATS[format] || RICH_TEXT_FORMATS.courseDescription;
}

const HEADING = /^[ \t]{0,3}#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const BULLET = /^[ \t]*[-*+•][ \t]+(.*\S.*)$/;
const NUMBERED = /^[ \t]*\d{1,9}[.)][ \t]+(.*\S.*)$/;
const CONTINUATION = /^[ \t]{2,}\S/;
const ESCAPABLE = /[!-/:-@[-`{-~•]/;
const SPACE = /\s/;

// ---------- Reading ----------

// Inline text: **bold** and *italic* switch on and off. A marker that cannot switch
// (such as "5 * 3", or one never closed) stays as literal text.
function parseInline(text) {
  const tokens = [];
  let buffer = "";
  for (let i = 0; i < text.length; ) {
    const char = text[i];
    if (char === "\\" && ESCAPABLE.test(text[i + 1] || "")) {
      buffer += text[i + 1];
      i += 2;
      continue;
    }
    if (char === "*") {
      let end = i;
      while (text[end] === "*") end++;
      if (buffer) tokens.push({ text: buffer });
      buffer = "";
      tokens.push({
        size: end - i,
        before: i > 0 ? text[i - 1] : "",
        after: text[end] || "",
      });
      i = end;
      continue;
    }
    buffer += char;
    i++;
  }
  if (buffer) tokens.push({ text: buffer });

  for (let pass = 0; pass <= tokens.length; pass++) {
    const marks = { bold: false, italic: false };
    const openedBy = { bold: null, italic: null };
    const out = [];
    const push = (value) => {
      const last = out.at(-1);
      if (last && last.bold === marks.bold && last.italic === marks.italic)
        last.text += value;
      else out.push({ type: "text", text: value, ...marks });
    };
    for (const token of tokens) {
      if (token.text !== undefined) {
        push(token.text);
        continue;
      }
      const toggles =
        token.literal || token.size > 3
          ? null
          : token.size === 1
            ? ["italic"]
            : token.size === 2
              ? ["bold"]
              : ["bold", "italic"];
      const valid =
        toggles &&
        toggles.every((mark) =>
          marks[mark]
            ? token.before && !SPACE.test(token.before)
            : token.after && !SPACE.test(token.after),
        );
      if (!valid) {
        push("*".repeat(token.size));
        continue;
      }
      for (const mark of toggles) {
        marks[mark] = !marks[mark];
        if (marks[mark]) openedBy[mark] = token;
      }
    }
    const unclosed = ["bold", "italic"].filter((mark) => marks[mark]);
    if (!unclosed.length)
      return out.map(({ type, text: value, bold, italic }) => ({
        type,
        text: value,
        ...(bold && { bold: true }),
        ...(italic && { italic: true }),
      }));
    for (const mark of unclosed) openedBy[mark].literal = true;
  }
  return [{ type: "text", text }];
}

const inlineLines = (lines) =>
  lines.flatMap((line, index) =>
    index ? [{ type: "break" }, ...parseInline(line)] : parseInline(line),
  );

// Turns stored text into blocks. Formatting a field does not allow is shown in a
// simpler form: a heading becomes a bold line, a list item a plain line.
export function parseRichText(source, format) {
  const allowed = richTextFormat(format);
  const lines = String(source ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n");
  const blocks = [];
  let paragraph = null;
  let list = null;
  const endParagraph = () => {
    if (paragraph)
      blocks.push({ type: "paragraph", content: inlineLines(paragraph) });
    paragraph = null;
  };
  const endList = () => {
    if (list)
      blocks.push({ type: list.type, items: list.items.map(inlineLines) });
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      endParagraph();
      endList();
      continue;
    }
    const heading = HEADING.exec(raw);
    if (heading) {
      endParagraph();
      endList();
      const content = parseInline(heading[1]);
      if (allowed.heading) blocks.push({ type: "heading", content });
      else
        blocks.push({
          type: "paragraph",
          content: content.map((item) => ({ ...item, bold: true })),
        });
      continue;
    }
    const bullet = allowed.bulletList && BULLET.exec(raw);
    const numbered = !bullet && allowed.orderedList && NUMBERED.exec(raw);
    if (bullet || numbered) {
      endParagraph();
      const type = bullet ? "bulletList" : "orderedList";
      if (list && list.type !== type) endList();
      list ??= { type, items: [] };
      list.items.push([(bullet || numbered)[1].trim()]);
      continue;
    }
    if (list && CONTINUATION.test(raw)) {
      list.items.at(-1).push(line);
      continue;
    }
    endList();
    paragraph ??= [];
    paragraph.push(line);
  }
  endParagraph();
  endList();
  return blocks.filter((block) =>
    block.items ? block.items.length : block.content.length,
  );
}

// ---------- Writing ----------

const escapeText = (text) =>
  text.replace(/\n/g, " ").replace(/[\\*]/g, (char) => `\\${char}`);

// Keeps a line that starts with "#", "- " or "1. " from turning into formatting.
function escapeLineStart(line) {
  return line
    .replace(/^([ \t]{0,3})(#{1,6}(?:[ \t]|$))/, "$1\\$2")
    .replace(/^([ \t]*)([-+•])(?=[ \t])/, "$1\\$2")
    .replace(/^([ \t]*\d{1,9})([.)])(?=[ \t])/, "$1\\$2");
}

const marksOf = (item) => ({
  bold: Boolean(item?.bold),
  italic: Boolean(item?.italic),
});

// One line of inline text. Markers must sit against a visible character, never a space,
// or they would read back as plain text. So every space takes only the formatting shared
// by the visible characters on both sides of it (none at the start or end of the line):
// formatting then switches off right after a character and on right before one.
function writeLine(items) {
  const characters = [];
  for (const item of items)
    for (const char of Array.from(item.text))
      characters.push({ char, ...marksOf(item) });
  const visible = (index) => index >= 0 && !SPACE.test(characters[index].char);
  let previous = marksOf(null);
  for (let index = 0; index < characters.length; index++) {
    const character = characters[index];
    if (visible(index)) {
      previous = marksOf(character);
      continue;
    }
    let next = index + 1;
    while (next < characters.length && !visible(next)) next++;
    const following =
      next < characters.length ? marksOf(characters[next]) : marksOf(null);
    character.bold = previous.bold && following.bold;
    character.italic = previous.italic && following.italic;
  }
  let open = marksOf(null);
  let out = "";
  const toggle = (next) => {
    const bold = open.bold !== next.bold;
    const italic = open.italic !== next.italic;
    out += bold && italic ? "***" : bold ? "**" : italic ? "*" : "";
    open = next;
  };
  for (const character of characters) {
    toggle(marksOf(character));
    out += escapeText(character.char);
  }
  toggle(marksOf(null));
  return escapeLineStart(out.trim());
}

function writeInline(content) {
  const lines = [[]];
  for (const item of content || []) {
    if (item.type === "break") lines.push([]);
    else if (item.text) lines.at(-1).push(item);
  }
  return lines.map(writeLine);
}

export function serializeRichText(blocks) {
  return (blocks || [])
    .map((block) => {
      if (block.type === "heading") {
        // A heading is one line: a line break inside it becomes a space.
        const text = writeLine(
          (block.content || []).map((item) =>
            item.type === "break" ? { type: "text", text: " " } : item,
          ),
        );
        // A heading's own text ending in " ##" would read as an optional closing mark.
        return text ? `### ${text.replace(/([ \t])(#+)$/, "$1\\$2")}` : "";
      }
      if (block.type === "bulletList" || block.type === "orderedList") {
        let number = 0;
        return block.items
          .map((item) => writeInline(item).filter(Boolean))
          .filter((lines) => lines.length)
          .map((lines) => {
            const marker = block.type === "bulletList" ? "-" : `${++number}.`;
            const indent = " ".repeat(marker.length + 1);
            return `${marker} ${lines.join(`\n${indent}`)}`;
          })
          .join("\n");
      }
      return writeInline(block.content)
        .join("\n")
        .replace(/^\n+|\n+$/g, "")
        .replace(/\n{2,}/g, "\n");
    })
    .filter((text) => text.trim())
    .join("\n\n");
}

// Rewrites stored text in its canonical form, keeping only the formatting a field allows.
export const normalizeRichText = (source, format) =>
  serializeRichText(parseRichText(source, format));

// ---------- Plain text ----------

const inlinePlain = (content) =>
  (content || [])
    .map((item) => (item.type === "break" ? "\n" : item.text))
    .join("");

// Text without formatting markers, one line per paragraph or list item. For cards,
// summaries and link previews.
export function richTextToPlain(source, format) {
  return parseRichText(source, format)
    .flatMap((block) =>
      block.items ? block.items.map(inlinePlain) : [inlinePlain(block.content)],
    )
    .join("\n");
}

// A single-line excerpt that ends at a word, for cards.
export function richTextExcerpt(source, length = 220, format) {
  const text = richTextToPlain(source, format).replace(/\s+/g, " ").trim();
  const characters = Array.from(text);
  if (characters.length <= length) return text;
  return `${endAtWord(characters.slice(0, length).join(""), characters[length])}…`;
}

// Drops a word cut in half (the next character is not a space), and trailing spaces.
function endAtWord(cut, nextCharacter) {
  const whole = !nextCharacter || SPACE.test(nextCharacter);
  return (whole ? cut : cut.replace(/\s+\S*$/, "") || cut).trimEnd();
}

// ---------- Shortening for "Read more" ----------

const blockLength = (block) =>
  block.items
    ? block.items.reduce((sum, item) => sum + inlinePlain(item).length, 0)
    : inlinePlain(block.content).length;

// Cuts inline content after about `limit` characters, at a word, and adds "…".
function cutInline(content, limit) {
  const out = [];
  let left = limit;
  let nextCharacter = "";
  for (const item of content) {
    if (left <= 0) break;
    if (item.type === "break") {
      out.push(item);
      left -= 1;
      continue;
    }
    const characters = Array.from(item.text);
    if (characters.length <= left) {
      out.push(item);
      left -= characters.length;
      continue;
    }
    out.push({ ...item, text: characters.slice(0, left).join("") });
    nextCharacter = characters[left];
    left = 0;
  }
  while (out.length && out.at(-1).type === "break") out.pop();
  const last = out.at(-1);
  if (last)
    out[out.length - 1] = {
      ...last,
      text: endAtWord(last.text, nextCharacter),
    };
  out.push({ type: "text", text: "…" });
  return out;
}

// The first `limit` characters of the blocks, ending cleanly inside the block that
// crosses the limit. Returns whether anything was left out.
export function shortenRichText(blocks, limit) {
  const total = blocks.reduce((sum, block) => sum + blockLength(block), 0);
  if (total <= limit) return { blocks, shortened: false };
  const out = [];
  let left = limit;
  for (const block of blocks) {
    if (left <= 0) break;
    const length = blockLength(block);
    if (length <= left) {
      out.push(block);
      left -= length;
      continue;
    }
    if (block.items) {
      const items = [];
      for (const item of block.items) {
        if (left <= 0) break;
        const itemLength = inlinePlain(item).length;
        items.push(itemLength <= left ? item : cutInline(item, left));
        left -= itemLength;
      }
      out.push({ ...block, items });
    } else out.push({ ...block, content: cutInline(block.content, left) });
    left = 0;
  }
  return { blocks: out, shortened: true };
}

// ---------- Editor documents (TipTap JSON), kept here so they are tested with the rest ----------

const editorInline = (content) =>
  (content || [])
    .filter((item) => item.type === "break" || item.text)
    .map((item) =>
      item.type === "break"
        ? { type: "hardBreak" }
        : {
            type: "text",
            text: item.text,
            ...((item.bold || item.italic) && {
              marks: [
                ...(item.bold ? [{ type: "bold" }] : []),
                ...(item.italic ? [{ type: "italic" }] : []),
              ],
            }),
          },
    );

const withContent = (node, content) =>
  content.length ? { ...node, content } : node;

export function toEditorDoc(blocks) {
  const content = (blocks || []).map((block) => {
    if (block.type === "heading")
      return withContent(
        { type: "heading", attrs: { level: 3 } },
        editorInline(block.content),
      );
    if (block.items)
      return {
        type: block.type,
        content: block.items.map((item) => ({
          type: "listItem",
          content: [withContent({ type: "paragraph" }, editorInline(item))],
        })),
      };
    return withContent({ type: "paragraph" }, editorInline(block.content));
  });
  return {
    type: "doc",
    content: content.length ? content : [{ type: "paragraph" }],
  };
}

function readInline(node, out = []) {
  for (const child of node?.content || []) {
    if (child.type === "text") {
      const marks = new Set((child.marks || []).map((mark) => mark.type));
      out.push({
        type: "text",
        text: child.text || "",
        ...(marks.has("bold") && { bold: true }),
        ...(marks.has("italic") && { italic: true }),
      });
    } else if (child.type === "hardBreak") out.push({ type: "break" });
    else readInline(child, out);
  }
  return out;
}

// List items hold one paragraph; pasted nested lists are flattened into the same list.
function readListItems(list, items = []) {
  for (const item of list.content || []) {
    const lines = [];
    for (const child of item.content || []) {
      if (child.type === "bulletList" || child.type === "orderedList") {
        if (lines.length) items.push(lines.splice(0));
        readListItems(child, items);
      } else {
        if (lines.length) lines.push({ type: "break" });
        lines.push(...readInline(child));
      }
    }
    if (lines.length) items.push(lines);
  }
  return items;
}

// Lists of the same kind next to each other (as pasting a nested list leaves them)
// become one list.
export function fromEditorDoc(doc) {
  const blocks = [];
  for (const node of doc?.content || []) {
    if (node.type === "bulletList" || node.type === "orderedList") {
      const items = readListItems(node);
      const previous = blocks.at(-1);
      if (previous?.type === node.type) previous.items.push(...items);
      else blocks.push({ type: node.type, items });
    } else
      blocks.push({
        type: node.type === "heading" ? "heading" : "paragraph",
        content: readInline(node),
      });
  }
  return blocks;
}
