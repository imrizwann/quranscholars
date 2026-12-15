import { lazy, Suspense } from "react";
import { richTextToPlain } from "@/lib/rich-text/rich-text.js";
import "./rich-text-editor.css";

// The editor loads on its own, only on pages that edit formatted text.
const RichTextEditor = lazy(() => import("./RichTextEditor.jsx"));

// Same size and label while the editor loads, so the form does not jump.
function Loading({ label, value, minHeight, name }) {
  return (
    <div className="rte-field" aria-busy="true">
      <span className="rte-label">{label}</span>
      <div className="rte" data-loading>
        <div className="rte-toolbar" aria-hidden="true" />
        <div
          className="rte-body"
          style={minHeight ? { "--rte-min-height": minHeight } : undefined}
        >
          <div className="rte-content rte-content-loading">
            {richTextToPlain(value)}
          </div>
        </div>
      </div>
      {name && <input type="hidden" name={name} value={value || ""} />}
    </div>
  );
}

export default function RichTextField(props) {
  return (
    <Suspense fallback={<Loading {...props} />}>
      <RichTextEditor {...props} />
    </Suspense>
  );
}
