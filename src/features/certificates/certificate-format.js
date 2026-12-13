import { cleanPersonName, personNameError } from "../profile/person-name.js";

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

export const cleanCertificateName = cleanPersonName;
export const certificateNameError = (value) =>
  personNameError(
    value,
    "Enter your name as it should appear on the certificate.",
  );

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
