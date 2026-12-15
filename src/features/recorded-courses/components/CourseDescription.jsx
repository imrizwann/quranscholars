import { useId, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import RichText from "@/components/rich-text/RichText.jsx";
import { parseRichText, shortenRichText } from "@/lib/rich-text/rich-text.js";
import { courseDescriptionText } from "../model/courseText.js";

const PREVIEW_CHARACTERS = 600;

// Formatted text (course descriptions and instructor bios) with "Read more" for long text.
// stripHeading leaves out a generic first line such as "Full Course Description".
export default function CourseDescription({
  text,
  format = "courseDescription",
  headingLevel = 3,
  textClassName = "cd-description",
  buttonClassName = "cd-text-button cd-description-toggle",
  stripHeading = false,
  emptyText = "A detailed course description has not been added yet.",
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const { blocks, preview } = useMemo(() => {
    const source = stripHeading ? courseDescriptionText(text) : text;
    const parsed = parseRichText(source, format);
    const all = parsed.length
      ? parsed
      : [{ type: "paragraph", content: [{ type: "text", text: emptyText }] }];
    return { blocks: all, preview: shortenRichText(all, PREVIEW_CHARACTERS) };
  }, [text, format, stripHeading, emptyText]);

  return (
    <div className="course-description">
      <RichText
        id={id}
        className={textClassName}
        headingLevel={headingLevel}
        blocks={expanded || !preview.shortened ? blocks : preview.blocks}
      />
      {preview.shortened && (
        <button
          type="button"
          className={buttonClassName}
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Read less" : "Read more"}
          <ChevronDown
            size={16}
            className={expanded ? "rotate-180" : undefined}
            aria-hidden="true"
          />
        </button>
      )}
    </div>
  );
}
