import { SOCIAL_PLATFORMS, normalizeSocialLink } from "./social-links.js";

const labels = new Map(
  SOCIAL_PLATFORMS.map((platform) => [platform.key, platform.label]),
);

// Public links from the API, kept only when they are exactly what the shared rules would
// save. The API already checks them; this second check means a page never renders a link
// it would not accept, whatever a response contains. One link per platform, in platform order.
export function safeSocialLinks(list) {
  if (!Array.isArray(list)) return [];
  const byPlatform = new Map();
  for (const item of list) {
    if (
      !item ||
      typeof item.platform !== "string" ||
      typeof item.url !== "string" ||
      byPlatform.has(item.platform)
    )
      continue;
    if (normalizeSocialLink(item.platform, item.url).url === item.url)
      byPlatform.set(item.platform, item.url);
  }
  return SOCIAL_PLATFORMS.filter(({ key }) => byPlatform.has(key)).map(
    ({ key }) => ({
      platform: key,
      url: byPlatform.get(key),
      label: labels.get(key),
    }),
  );
}

// The visible name of a website link: its host without "www.".
export const websiteName = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Website";
  }
};
