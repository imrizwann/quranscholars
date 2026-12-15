import { useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ListItem } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import { Slice } from "@tiptap/pm/model";
import {
  Bold,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Undo2,
} from "lucide-react";
import {
  fromEditorDoc,
  parseRichText,
  richTextFormat,
  serializeRichText,
  toEditorDoc,
} from "@/lib/rich-text/rich-text.js";

// One paragraph per list item, no nesting. Tab is left to the browser, so keyboard users
// move on to the next field as they would from a text box.
const FlatListItem = ListItem.extend({
  content: "paragraph",
  addKeyboardShortcuts() {
    return { Enter: () => this.editor.commands.splitListItem(this.name) };
  },
});

const mac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
const keys = (shortcut) =>
  shortcut.replace("Mod", mac ? "⌘" : "Ctrl").replace(/\+/g, mac ? "" : "+");

const TOOLS = [
  {
    key: "bold",
    label: "Bold",
    shortcut: "Mod+B",
    icon: Bold,
    run: (chain) => chain.toggleBold(),
    active: (editor) => editor.isActive("bold"),
  },
  {
    key: "italic",
    label: "Italic",
    shortcut: "Mod+I",
    icon: Italic,
    run: (chain) => chain.toggleItalic(),
    active: (editor) => editor.isActive("italic"),
  },
  {
    key: "heading",
    label: "Heading",
    shortcut: "Mod+Alt+3",
    icon: Heading3,
    run: (chain) => chain.toggleHeading({ level: 3 }),
    active: (editor) => editor.isActive("heading"),
    block: true,
  },
  {
    key: "bulletList",
    label: "Bulleted list",
    shortcut: "Mod+Shift+8",
    icon: List,
    run: (chain) => chain.toggleBulletList(),
    active: (editor) => editor.isActive("bulletList"),
    block: true,
  },
  {
    key: "orderedList",
    label: "Numbered list",
    shortcut: "Mod+Shift+7",
    icon: ListOrdered,
    run: (chain) => chain.toggleOrderedList(),
    active: (editor) => editor.isActive("orderedList"),
    block: true,
  },
];
const HISTORY = [
  {
    key: "undo",
    label: "Undo",
    shortcut: "Mod+Z",
    icon: Undo2,
    run: (chain) => chain.undo(),
    enabled: (editor) => editor.can().undo(),
  },
  {
    key: "redo",
    label: "Redo",
    shortcut: mac ? "Mod+Shift+Z" : "Mod+Y",
    icon: Redo2,
    run: (chain) => chain.redo(),
    enabled: (editor) => editor.can().redo(),
  },
];

function extensionsFor(settings, placeholder) {
  const lists = settings.bulletList || settings.orderedList;
  return [
    StarterKit.configure({
      blockquote: false,
      code: false,
      codeBlock: false,
      horizontalRule: false,
      strike: false,
      underline: false,
      link: false,
      dropcursor: false,
      trailingNode: false,
      listKeymap: false,
      listItem: false,
      bold: settings.bold ? {} : false,
      italic: settings.italic ? {} : false,
      heading: settings.heading ? { levels: [3] } : false,
      bulletList: settings.bulletList ? {} : false,
      orderedList: settings.orderedList ? {} : false,
    }),
    ...(lists ? [FlatListItem] : []),
    Placeholder.configure({ placeholder: placeholder || "" }),
  ];
}

// Counts the stored text, which is what the API checks.
function Counter({ id, length, settings }) {
  const short = length > 0 && length < settings.min;
  const over = length > settings.max;
  return (
    <span
      id={id}
      className="rte-count"
      data-state={over ? "over" : short ? "short" : undefined}
      aria-live="polite"
    >
      {length < settings.min
        ? `${length} / ${settings.min} minimum`
        : `${length.toLocaleString("en")} / ${settings.max.toLocaleString("en")}`}
      {over &&
        ` - shorten by ${(length - settings.max).toLocaleString("en")} characters`}
    </span>
  );
}

/**
 * A visual editor that reads and writes the stored rich-text format (rich-text.js).
 * `format` names a field in RICH_TEXT_FORMATS: it decides the toolbar and the limits.
 * `value` and `onChange` carry the stored text. With `name`, a hidden input carries it
 * for forms that read FormData.
 */
export default function RichTextEditor({
  id,
  label,
  value = "",
  onChange,
  format = "courseDescription",
  name,
  placeholder,
  describedBy,
  invalid = false,
  disabled = false,
  required = false,
  minHeight,
}) {
  const settings = richTextFormat(format);
  const labelId = `${id}-label`;
  const countId = `${id}-count`;
  const lastValue = useRef(value);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const extensions = useMemo(
    () => extensionsFor(settings, placeholder),
    [settings, placeholder],
  );
  const attributes = {
    id,
    role: "textbox",
    "aria-multiline": "true",
    "aria-labelledby": labelId,
    "aria-describedby": [countId, describedBy].filter(Boolean).join(" "),
    "aria-invalid": invalid ? "true" : "false",
    ...(required && { "aria-required": "true" }),
    class: "rte-content",
    spellcheck: "true",
  };
  const attributesRef = useRef(attributes);
  attributesRef.current = attributes;

  // Read once when the editor is created; later values arrive through the effect below.
  const initialContent = useMemo(
    () => toEditorDoc(parseRichText(lastValue.current, settings)),
    [settings],
  );
  const editor = useEditor(
    {
      extensions,
      content: initialContent,
      editable: !disabled,
      textDirection: "auto",
      shouldRerenderOnTransaction: false,
      editorProps: {
        attributes: () => attributesRef.current,
        // Plain text keeps its paragraphs, lists and **bold**; text copied from a web
        // page or a document is cleaned by the editor's own rules instead.
        clipboardTextParser(text, _context, _plain, view) {
          const doc = view.state.schema.nodeFromJSON(
            toEditorDoc(parseRichText(text, settings)),
          );
          return Slice.maxOpen(doc.content);
        },
      },
      onUpdate({ editor: current }) {
        const next = serializeRichText(fromEditorDoc(current.getJSON()));
        if (next === lastValue.current) return;
        lastValue.current = next;
        onChangeRef.current?.(next);
      },
    },
    [extensions],
  );

  // A new value from outside (such as Cancel or a reset) replaces the content.
  useEffect(() => {
    if (!editor || value === lastValue.current) return;
    lastValue.current = value;
    editor.commands.setContent(toEditorDoc(parseRichText(value, settings)), {
      emitUpdate: false,
    });
  }, [editor, value, settings]);
  useEffect(() => {
    if (editor && editor.isEditable === disabled)
      editor.setEditable(!disabled, false);
  }, [editor, disabled]);
  // Keeps aria-invalid and aria-describedby current without recreating the editor.
  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.view.setProps({});
  }, [editor, invalid, describedBy, required, id]);

  const state = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current
        ? Object.fromEntries([
            ...TOOLS.map((tool) => [
              tool.key,
              settings[tool.key] ? tool.active(current) : false,
            ]),
            ...HISTORY.map((tool) => [tool.key, tool.enabled(current)]),
          ])
        : {},
  });

  const tools = TOOLS.filter((tool) => settings[tool.key]);
  const buttons = [...tools, ...HISTORY];
  const [focusIndex, setFocusIndex] = useState(0);
  const toolbarRef = useRef(null);
  function moveFocus(event) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const all = [...toolbarRef.current.querySelectorAll("button")];
    const current = all.indexOf(document.activeElement);
    if (current < 0) return;
    let next;
    if (step) {
      const rtl = getComputedStyle(toolbarRef.current).direction === "rtl";
      next = (current + (rtl ? -step : step) + all.length) % all.length;
    } else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = all.length - 1;
    else return;
    event.preventDefault();
    setFocusIndex(next);
    all[next].focus();
  }

  const length = value.trim().length;
  return (
    <div className="rte-field" data-disabled={disabled || undefined}>
      <span
        id={labelId}
        className="rte-label"
        onClick={() => !disabled && editor?.commands.focus()}
      >
        {label}
      </span>
      <div className="rte" data-invalid={invalid || undefined}>
        <div
          ref={toolbarRef}
          className="rte-toolbar"
          role="toolbar"
          aria-label={`${label} formatting`}
          aria-controls={id}
          onKeyDown={moveFocus}
        >
          {buttons.map((tool, index) => {
            const Icon = tool.icon;
            const pressable = !tool.enabled;
            const unavailable =
              disabled || !editor || (tool.enabled && !state?.[tool.key]);
            return (
              <span key={tool.key} className="rte-tool-slot">
                {((tool.block && !buttons[index - 1]?.block) ||
                  tool.key === "undo") && (
                  <span className="rte-separator" aria-hidden="true" />
                )}
                <button
                  type="button"
                  className="rte-tool"
                  tabIndex={index === focusIndex ? 0 : -1}
                  aria-label={tool.label}
                  title={`${tool.label} (${keys(tool.shortcut)})`}
                  aria-keyshortcuts={tool.shortcut.replace(
                    "Mod",
                    mac ? "Meta" : "Control",
                  )}
                  {...(pressable && {
                    "aria-pressed": Boolean(state?.[tool.key]),
                  })}
                  aria-disabled={unavailable || undefined}
                  // Keeps the text selection while the toolbar is clicked.
                  onMouseDown={(event) => event.preventDefault()}
                  onFocus={() => setFocusIndex(index)}
                  onClick={() => {
                    if (unavailable) return;
                    tool.run(editor.chain().focus()).run();
                  }}
                >
                  <Icon size={17} strokeWidth={2.2} aria-hidden="true" />
                </button>
              </span>
            );
          })}
        </div>
        <EditorContent
          editor={editor}
          className="rte-body"
          style={minHeight ? { "--rte-min-height": minHeight } : undefined}
        />
        <div className="rte-footer">
          <span className="rte-tip" aria-hidden="true">
            Shift+Enter for a line break
          </span>
          <Counter id={countId} length={length} settings={settings} />
        </div>
      </div>
      {name && <input type="hidden" name={name} value={value} />}
    </div>
  );
}
