import { createHmac } from "node:crypto";

// Vercel Function (server-side, never bundled into the website).
// Reads the visitor's country from Vercel's edge header and stores it in a short,
// signed cookie on the shared parent domain, so the API (api.darslearn.com) can
// decide whether Meta ad tracking is allowed. The API verifies the signature with
// the same GEO_COOKIE_SECRET; see quranscholars-apis/services/marketing/region.js.
// Format: v1.<country>.<expiry in seconds>.<base64url HMAC-SHA256>, "XX" = unknown.
const COOKIE = "dl_region";
const LIFETIME_SECONDS = 24 * 60 * 60;

function cookieDomain(request) {
  const domain = (process.env.GEO_COOKIE_DOMAIN || "").trim().toLowerCase();
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) return "";
  // Only for our own domain; preview hosts (*.vercel.app) keep a host-only cookie.
  return host === domain || host.endsWith(`.${domain}`)
    ? `; Domain=${domain}`
    : "";
}

export function GET(request) {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Type": "application/json",
  });
  const secret = process.env.GEO_COOKIE_SECRET || "";
  if (secret.length < 32)
    return new Response('{"ready":false}', { status: 200, headers });
  const header = (request.headers.get("x-vercel-ip-country") || "")
    .trim()
    .toUpperCase();
  const country = /^[A-Z]{2}$/.test(header) ? header : "XX";
  const expiry = Math.floor(Date.now() / 1000) + LIFETIME_SECONDS;
  const payload = `v1.${country}.${expiry}`;
  const signature = createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  headers.append(
    "Set-Cookie",
    `${COOKIE}=${payload}.${signature}; Path=/; Max-Age=${LIFETIME_SECONDS}; SameSite=Lax; Secure${cookieDomain(request)}`,
  );
  return new Response('{"ready":true}', { status: 200, headers });
}
