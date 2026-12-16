// The public website origin used in canonical links and shared course links.
// Production builds validate VITE_PUBLIC_SITE_URL; development uses the current origin.
export function siteOrigin(value = import.meta.env.VITE_PUBLIC_SITE_URL) {
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash
    )
      return url.origin;
  } catch {
    /* Fall back to the current origin below. */
  }
  return window.location.origin;
}
