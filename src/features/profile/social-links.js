// Mirrors the API rules in quranscholars-apis/utils/instructor/social-links.js, so an instructor
// sees a problem while typing. The API is the authority and re-checks every link; keep the two
// files identical apart from this comment.

export const SOCIAL_LINK_MAX = 300;
// Raw input may be a little longer, because spaces and tracking parameters are removed.
export const SOCIAL_LINK_INPUT_MAX = 500;

// Path segments that are site pages, not profiles.
const common = [
  "about",
  "help",
  "login",
  "logout",
  "signup",
  "settings",
  "share",
  "search",
  "explore",
  "home",
  "privacy",
  "terms",
  "policies",
  "legal",
];

export const SOCIAL_PLATFORMS = Object.freeze([
  { key: "website", label: "Website", example: "https://yourwebsite.com" },
  {
    key: "youtube",
    label: "YouTube",
    example: "https://www.youtube.com/@yourchannel",
    hosts: ["youtube.com"],
    canonical: "www.youtube.com",
    handle: /^[A-Za-z0-9._-]{3,30}$/,
    fromHandle: (name) => `/@${name}`,
    paths: [
      /^\/@[A-Za-z0-9._-]{3,30}$/,
      /^\/channel\/UC[A-Za-z0-9_-]{22}$/,
      /^\/(c|user)\/[A-Za-z0-9._-]{1,100}$/,
    ],
  },
  {
    key: "instagram",
    label: "Instagram",
    example: "https://www.instagram.com/yourname",
    hosts: ["instagram.com"],
    canonical: "www.instagram.com",
    handle: /^[A-Za-z0-9._]{1,30}$/,
    paths: [/^\/[A-Za-z0-9._]{1,30}$/],
    reserved: [
      "p",
      "reel",
      "reels",
      "tv",
      "stories",
      "accounts",
      "direct",
      "developer",
    ],
  },
  {
    key: "facebook",
    label: "Facebook",
    example: "https://www.facebook.com/yourpage",
    hosts: ["facebook.com", "fb.com"],
    canonical: "www.facebook.com",
    handle: /^[A-Za-z0-9.]{5,50}$/,
    paths: [/^\/[A-Za-z0-9.-]{5,100}$/],
    reserved: [
      "groups",
      "watch",
      "events",
      "marketplace",
      "gaming",
      "photo.php",
      "sharer",
      "sharer.php",
      "dialog",
      "plugins",
      "permalink.php",
      "story.php",
      "messages",
      "notifications",
      "pages",
      "people",
    ],
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    example: "https://www.linkedin.com/in/yourname",
    hosts: ["linkedin.com"],
    canonical: "www.linkedin.com",
    handle: /^[A-Za-z0-9-]{3,100}$/,
    fromHandle: (name) => `/in/${name}`,
    paths: [/^\/(in|company|school)\/[A-Za-z0-9_%-]{2,100}$/],
  },
  {
    key: "x",
    label: "X (Twitter)",
    example: "https://x.com/yourname",
    hosts: ["x.com", "twitter.com"],
    canonical: "x.com",
    handle: /^[A-Za-z0-9_]{1,15}$/,
    paths: [/^\/[A-Za-z0-9_]{1,15}$/],
    reserved: [
      "i",
      "intent",
      "messages",
      "notifications",
      "compose",
      "tos",
      "hashtag",
    ],
  },
  {
    key: "tiktok",
    label: "TikTok",
    example: "https://www.tiktok.com/@yourname",
    hosts: ["tiktok.com"],
    canonical: "www.tiktok.com",
    handle: /^[A-Za-z0-9._]{2,24}$/,
    fromHandle: (name) => `/@${name}`,
    paths: [/^\/@[A-Za-z0-9._]{2,24}$/],
  },
  {
    key: "telegram",
    label: "Telegram",
    example: "https://t.me/yourchannel",
    hosts: ["t.me", "telegram.me"],
    canonical: "t.me",
    handle: /^[A-Za-z][A-Za-z0-9_]{4,31}$/,
    paths: [/^\/[A-Za-z][A-Za-z0-9_]{4,31}$/],
    reserved: [
      "joinchat",
      "addstickers",
      "addemoji",
      "proxy",
      "socks",
      "iv",
      "setlanguage",
      "contact",
    ],
  },
  // Channels only: a wa.me link would publish a personal phone number.
  {
    key: "whatsapp",
    label: "WhatsApp channel",
    example: "https://www.whatsapp.com/channel/0029Va...",
    hosts: ["whatsapp.com"],
    canonical: "www.whatsapp.com",
    paths: [/^\/channel\/[A-Za-z0-9]{10,40}$/],
  },
  {
    key: "github",
    label: "GitHub",
    example: "https://github.com/yourname",
    hosts: ["github.com"],
    canonical: "github.com",
    handle: /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/,
    paths: [/^\/[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/],
    reserved: [
      "orgs",
      "features",
      "pricing",
      "marketplace",
      "topics",
      "trending",
      "collections",
      "sponsors",
      "notifications",
      "new",
      "organizations",
      "enterprise",
      "team",
      "readme",
      "apps",
    ],
  },
]);
export const SOCIAL_PLATFORM_KEYS = SOCIAL_PLATFORMS.map(
  (platform) => platform.key,
);
const byKey = new Map(
  SOCIAL_PLATFORMS.map((platform) => [platform.key, platform]),
);

// Characters never valid in a link: whitespace, quotes, angle brackets, backslash and control characters.
const UNSAFE = /[\s"'`<>\\]/;
const hasControl = (text) =>
  [...text].some((character) => {
    const code = character.codePointAt(0);
    return code < 32 || (code >= 127 && code < 160);
  });
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
// "youtube.com/@name" or "www.site.org" without a scheme.
const BARE_HOST = /^[^/@:]+\.[a-z]{2,63}(?:[/?#]|$)/i;
// A public domain name: letters, digits and hyphens, with an alphabetic (or punycode) top-level domain.
// This refuses IP addresses, localhost and single-label hosts.
const DOMAIN =
  /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;
const PREFIXES = /^(?:www|m|mobile|web)\./;

const fail = (message) => ({ url: null, error: message });

export function normalizeSocialLink(key, raw) {
  const platform = byKey.get(key);
  if (!platform) return fail("This platform is not supported.");
  const value = String(raw ?? "").trim();
  if (!value) return { url: null, error: null };
  if (value.length > SOCIAL_LINK_INPUT_MAX)
    return fail(`Keep this link under ${SOCIAL_LINK_MAX} characters.`);
  if (UNSAFE.test(value) || hasControl(value))
    return fail(
      "This link contains spaces or characters that are not allowed.",
    );
  const { label, example } = platform;

  if (!SCHEME.test(value) && !BARE_HOST.test(value)) {
    if (!platform.handle)
      return fail(
        `Paste the full link to your ${label}, for example ${example}.`,
      );
    const name = value.replace(/^@/, "");
    if (
      !platform.handle.test(name) ||
      platform.reserved?.includes(name.toLowerCase()) ||
      common.includes(name.toLowerCase())
    )
      return fail(
        `Enter a valid ${label} username, or paste the link to your profile.`,
      );
    return {
      url: `https://${platform.canonical}${platform.fromHandle ? platform.fromHandle(name) : `/${name}`}`,
      error: null,
    };
  }

  let url;
  try {
    url = new URL(SCHEME.test(value) ? value : `https://${value}`);
  } catch {
    return fail(`Enter a valid link, for example ${example}.`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    return fail("Only web links (https) are allowed.");
  if (url.username || url.password || url.port)
    return fail("Remove the user name, password or port from this link.");
  const host = url.hostname.toLowerCase().replace(/\.$/, "");

  if (key === "website") {
    if (!DOMAIN.test(host))
      return fail(
        "Enter a website address with a public domain name, for example https://yourwebsite.com.",
      );
    const path = url.pathname === "/" ? "" : url.pathname.replace(/\/+$/, "");
    const result = `https://${host}${path}`;
    return result.length > SOCIAL_LINK_MAX
      ? fail(`Keep this link under ${SOCIAL_LINK_MAX} characters.`)
      : { url: result, error: null };
  }

  if (!platform.hosts.includes(host.replace(PREFIXES, "")))
    return fail(
      `This is not a ${label} link. Paste the link to your ${label} profile, for example ${example}.`,
    );
  const path = url.pathname.replace(/\/+$/, "");
  if (key === "facebook" && path.toLowerCase() === "/profile.php") {
    const id = url.searchParams.get("id") || "";
    return /^\d{5,20}$/.test(id)
      ? {
          url: `https://${platform.canonical}/profile.php?id=${id}`,
          error: null,
        }
      : fail(
          `Paste the link to your ${label} profile, for example ${example}.`,
        );
  }
  const first = (path.split("/")[1] || "").toLowerCase();
  if (
    !platform.paths.some((pattern) => pattern.test(path)) ||
    platform.reserved?.includes(first) ||
    common.includes(first)
  )
    return fail(
      `Paste the link to your ${label} profile, for example ${example}.`,
    );
  return { url: `https://${platform.canonical}${path}`, error: null };
}

// Checks a whole set. Unknown platforms are refused; empty values remove a link.
export function normalizeSocialLinks(input = {}) {
  const links = {},
    errors = [];
  for (const [key, raw] of Object.entries(input || {})) {
    const { url, error } = normalizeSocialLink(key, raw);
    if (error)
      errors.push({
        field: `links.${key}`,
        message: `${byKey.get(key)?.label || "Link"}: ${error}`,
      });
    else if (url) links[key] = url;
  }
  return { links, errors };
}

// Stored links in platform order, re-checked so a link saved under older rules is never shown unchecked.
export function publicSocialLinks(stored) {
  if (!stored) return [];
  return SOCIAL_PLATFORMS.flatMap(({ key }) => {
    const { url } = normalizeSocialLink(key, stored[key]);
    return url ? [{ platform: key, url }] : [];
  });
}
