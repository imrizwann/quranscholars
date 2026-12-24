// Vercel-only, same-origin browser diagnostics. Reports are untrusted and can
// contain reset links, signed media URLs, CSP source text and student data.
// Only emit fixed categories. Never record the payload or forward it to the LMS.
const MAX_BYTES = 32 * 1024;
const MAX_BATCH = 20;
const directives = new Set([
  "default-src",
  "script-src",
  "script-src-elem",
  "script-src-attr",
  "style-src",
  "style-src-elem",
  "style-src-attr",
  "img-src",
  "font-src",
  "connect-src",
  "media-src",
  "frame-src",
  "frame-ancestors",
  "worker-src",
  "object-src",
  "base-uri",
  "form-action",
  "manifest-src",
]);
const providers = new Map([
  ["accounts.google.com", "google"],
  ["api.darslearn.com", "api"],
  ["video.darslearn.com", "video"],
  ["www.facebook.com", "meta"],
  ["connect.facebook.net", "meta"],
  ["cloudflareinsights.com", "analytics"],
  ["static.cloudflareinsights.com", "analytics"],
]);

function category(value, origin) {
  if (typeof value !== "string") return "unknown";
  if (["inline", "eval", "wasm-eval", "data", "blob"].includes(value))
    return value;
  if (!URL.canParse(value)) return "other";
  const url = new URL(value);
  if (url.protocol === "blob:") return "blob";
  if (url.protocol === "data:") return "data";
  if (url.origin === origin) return "self";
  if (url.hostname.endsWith(".r2.cloudflarestorage.com")) return "storage";
  if (url.hostname.endsWith(".razorpay.com")) return "razorpay";
  return providers.get(url.hostname) || "other";
}

function response(status) {
  return new Response(null, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

// A per-instance budget bounds parsing and suppresses repeated messages.
// This is not a substitute for a deployment-wide edge rate limit.
let resetAt = 0;
let remaining = 0;
const seen = new Set();

async function readReports(request, legacy) {
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  while (bytes <= MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_BYTES) {
      await reader.cancel();
      return undefined;
    }
    text += decoder.decode(value, { stream: true });
  }
  const data = JSON.parse(text + decoder.decode());
  if (!legacy) return data;
  const body = data?.["csp-report"];
  return [{ type: "csp-violation", url: body?.["document-uri"], body }];
}

export async function POST(request) {
  const type = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  const legacy = type === "application/csp-report";
  if (!legacy && type !== "application/reports+json") return response(415);
  if (request.headers.get("sec-fetch-site") === "cross-site")
    return response(403);
  if (!request.body) return response(400);
  if (Number(request.headers.get("content-length")) > MAX_BYTES)
    return response(413);

  const now = Date.now();
  if (now >= resetAt) {
    resetAt = now + 60_000;
    remaining = 120;
    seen.clear();
  }
  if (remaining <= 0) return response(429);
  remaining--;

  let reports;
  try {
    reports = await readReports(request, legacy);
  } catch {
    return response(400);
  }
  if (reports === undefined) return response(413);
  if (!Array.isArray(reports) || reports.length > MAX_BATCH)
    return response(400);
  const origin = new URL(request.url).origin;
  for (const report of reports) {
    if (
      typeof report?.url !== "string" ||
      !URL.canParse(report.url) ||
      new URL(report.url).origin !== origin ||
      !report.body
    )
      continue;
    const { body } = report;
    let label;
    if (report.type === "coop") {
      label = "coop";
    } else if (report.type === "csp-violation") {
      const directive = body.effectiveDirective ?? body["effective-directive"];
      if (!directives.has(directive)) continue;
      const source = category(body.blockedURL ?? body["blocked-uri"], origin);
      label = `${directive} ${source}`;
    } else continue;
    if (!seen.has(label)) {
      seen.add(label);
      console.info("browser-policy", label);
    }
  }
  return response(204);
}
