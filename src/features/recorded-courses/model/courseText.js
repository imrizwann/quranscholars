// Course text as learners see it. Instructors sometimes start a description with a heading
// such as "Full Course Description", or begin the learning outcomes with a lead-in such as
// "By the end of this course, you will be able to:". The stored text is never changed: pages
// add their own headings, show lead-ins as plain text, and tick only real outcomes.

const GENERIC_HEADING =
  /^\s*(?:(?:full|complete)\s+)?(?:course\s+)?(?:description|overview|introduction|details)\s*:?\s*$|^\s*about\s+(?:this|the)\s+course\s*:?\s*$/i;

// The words of a line, without heading or bold/italic markers ("### About this course").
const lineWords = (line) =>
  line
    .replace(/^\s*#{1,6}\s+/, "")
    .replace(/\*+/g, "")
    .trim();
const isGenericHeading = (line) => GENERIC_HEADING.test(lineWords(line));

// Removes a generic heading on the first line when real text follows it.
export function courseDescriptionText(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  const first = lines.findIndex((line) => line.trim());
  if (
    first >= 0 &&
    isGenericHeading(lines[first]) &&
    lines.slice(first + 1).some((line) => line.trim())
  )
    lines.splice(0, first + 1);
  return lines.join("\n").trim();
}

// A line ending with a colon introduces the outcomes rather than being one.
export function splitOutcomes(outcomes = []) {
  const lead = [],
    items = [];
  for (const outcome of outcomes) {
    const text = String(outcome ?? "").trim();
    if (text) (text.endsWith(":") ? lead : items).push(text);
  }
  return { lead, items };
}

// Gentle guidance while an instructor edits: both cases still save.
export function descriptionStartsWithHeading(text) {
  const first = String(text ?? "")
    .split(/\r?\n/)
    .find((line) => line.trim());
  return Boolean(
    first &&
    isGenericHeading(first) &&
    courseDescriptionText(text) !== String(text ?? "").trim(),
  );
}
export const outcomeLeadIns = (value) =>
  String(value ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.endsWith(":"));
