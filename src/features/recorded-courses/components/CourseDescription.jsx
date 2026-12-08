import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { courseDescriptionText } from "../model/courseText.js";

// stripHeading leaves out a generic first line such as "Full Course Description" (course descriptions only).
export default function CourseDescription({
  text,
  textClassName = "cd-description",
  buttonClassName = "cd-text-button cd-description-toggle",
  stripHeading = false,
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  // Descriptions are plain text; drop Markdown heading markers ("## ") that instructors sometimes type.
  const plain = text?.replace(/^[ \t]*#{1,6}[ \t]+/gm, "").trim();
  const description =
    (stripHeading ? courseDescriptionText(plain) : plain) ||
    "A detailed course description has not been added yet.";
  const characters = Array.from(description);
  const lengthy = characters.length > 600;
  const preview = lengthy
    ? `${characters
        .slice(0, 600)
        .join("")
        .replace(/\s+\S*$/, "")
        .trimEnd()}…`
    : description;

  return (
    <div className="course-description">
      <p id={id} className={textClassName}>
        {expanded ? description : preview}
      </p>
      {lengthy && (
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
