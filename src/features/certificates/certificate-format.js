// Matches the PDF: issued dates use the business time zone, not the viewer's.
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
export function certificateDate(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? dateFormat.format(date)
    : "Date unavailable";
}

// The API applies the same rules and has the final say. This only gives quick feedback.
const NAME =
  /^\p{L}(?:[\p{L}\p{M} .'\u2019-]|[\u200C\u200D](?=[\p{L}\p{M}]))*$/u;
export const cleanCertificateName = (value) =>
  value.normalize("NFC").replace(/\s+/gu, " ").trim();
export function certificateNameError(value) {
  const name = cleanCertificateName(value);
  if (!name) return "Enter your name as it should appear on the certificate.";
  if (name.length < 2 || (name.match(/\p{L}/gu) || []).length < 2)
    return "Enter your full name.";
  if (name.length > 80) return "Use 80 characters or fewer.";
  if (!NAME.test(name) || /\p{M}{5}/u.test(name))
    return "Use letters, spaces, hyphens, apostrophes and full stops only.";
  return "";
}

export function certificateVerifyUrl(
  code,
  site = import.meta.env?.VITE_PUBLIC_SITE_URL,
) {
  // No window when pages are rendered outside a browser (tests): use a relative link.
  let origin = typeof window === "undefined" ? "" : window.location.origin;
  try {
    const url = new URL(site);
    if (url.protocol === "https:") origin = url.origin;
  } catch {
    /* Development uses the current origin. */
  }
  return `${origin}/verify/${encodeURIComponent(code)}`;
}

// Largest size that keeps ordinary text on its intended number of lines (same as the PDF).
export const fitText = (text, max, min, ideal) =>
  Math.max(
    min,
    Math.min(
      max,
      Math.round(max * Math.min(1, ideal / [...text].length) * 10) / 10,
    ),
  );
export const usesOtherScript = (text) =>
  /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(text);
