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

// ---------- Less repetition on the public course page ----------
// The stored text is never changed; the page only leaves out what another
// section already shows.

const normalise = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// A line that works as a heading: "## Who can join?" or "**Course features:**".
const headingText = (line) => {
  const trimmed = line.trim();
  const markdown = /^#{1,6}\s+(.+)$/.exec(trimmed);
  if (markdown) return markdown[1].replace(/\*+/g, "").trim();
  const bold = /^\*\*([^*]+)\*\*\s*$/.exec(trimmed);
  if (bold && /[:?]\s*$/.test(bold[1])) return bold[1].trim();
  return null;
};

const REPEATED_HEADINGS = {
  outcomes:
    /^(?:what\s+you(?:'ll|\s+will)?\s+learn|what\s+will\s+you\s+learn|learning\s+outcomes|course\s+outcomes|topics\s+covered)\b/i,
  audience:
    /^(?:who\s+(?:can|should)\s+(?:join|pursue|take|enrol|enroll|attend)|who\s+(?:is\s+)?this\s+course\s+(?:is\s+)?for|who\s+is\s+it\s+for|target\s+audience|requirements|prerequisites)\b/i,
  features:
    /^(?:course\s+features|features|what(?:'s|\s+is)\s+included|this\s+course\s+includes)\b/i,
};

// Removes description sections that repeat the outcomes, the audience and
// requirements, or the purchase card's list of what is included.
export function descriptionWithoutRepeats(text, { outcomes, audience } = {}) {
  const skip = [
    outcomes && REPEATED_HEADINGS.outcomes,
    audience && REPEATED_HEADINGS.audience,
    REPEATED_HEADINGS.features,
  ].filter(Boolean);
  const lines = String(text ?? "").split(/\r?\n/);
  const kept = [];
  let skipping = false;
  for (const line of lines) {
    const heading = headingText(line);
    if (heading !== null) {
      skipping = skip.some((pattern) => pattern.test(heading));
      if (skipping) continue;
    } else if (skipping) {
      // A list and the blank lines around it belong to the skipped heading; the
      // next plain paragraph ends it.
      if (!line.trim() || /^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) continue;
      skipping = false;
    }
    kept.push(line);
  }
  const result = kept
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return result || String(text ?? "").trim();
}

// Requirements without the items that repeat the audience list, and without a
// heading such as "Who Can Pursue This Course?" typed into the list.
export function cleanRequirements(requirements = [], audience = []) {
  const audienceKeys = new Set(audience.map(normalise));
  const seen = new Set();
  const items = [];
  for (const raw of requirements) {
    let text = String(raw ?? "").trim();
    // "...regularWho Can Pursue This Course?" -> "...regular."
    text = text.replace(
      /([a-z])((?:Who|What|Why|How)\s[^?]{3,80}\?)\s*$/,
      "$1.",
    );
    const key = normalise(text);
    if (
      !key ||
      audienceKeys.has(key) ||
      seen.has(key) ||
      (/\?$/.test(text) && REPEATED_HEADINGS.audience.test(text))
    )
      continue;
    seen.add(key);
    items.push(text);
  }
  return items;
}

// Search keywords typed as "Learn Quran Online, Quran for Beginners," become
// separate, tidy topic labels. The brand name is not a topic.
export function topicTags(tags = [], limit = 8) {
  const seen = new Set();
  const topics = [];
  for (const tag of tags)
    for (const part of String(tag ?? "").split(/[,;|\n]+/)) {
      const text = part.replace(/\s+/g, " ").trim();
      const key = normalise(text);
      if (!key || key === "darslearn" || text.length > 40 || seen.has(key))
        continue;
      seen.add(key);
      topics.push(text);
    }
  return topics.slice(0, limit);
}
