// One rule for every name a person chooses: profile names and certificate names.
// The API applies the same rules and has the final say. This only gives quick feedback.
const NAME =
  /^\p{L}(?:[\p{L}\p{M} .'\u2019-]|[\u200C\u200D](?=[\p{L}\p{M}]))*$/u;
export const cleanPersonName = (value) =>
  value.normalize("NFC").replace(/\s+/gu, " ").trim();
export function personNameError(value, emptyMessage = "Enter your name.") {
  const name = cleanPersonName(value);
  if (!name) return emptyMessage;
  if (name.length < 2 || (name.match(/\p{L}/gu) || []).length < 2)
    return "Enter your full name.";
  if (name.length > 80) return "Use 80 characters or fewer.";
  if (!NAME.test(name) || /\p{M}{5}/u.test(name))
    return "Use letters, spaces, hyphens, apostrophes and full stops only.";
  return "";
}
