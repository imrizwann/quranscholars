import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useGetRecordedCourseBySlugQuery } from "@/features/recorded-courses/services/recordedCoursesRepository.js";

const names = {
  "/": "Quran & Islamic learning",
  "/courses": "Recorded courses",
  "/about": "About",
  "/contact": "Contact",
  "/course-policy": "Refund & cancellation policy",
  "/privacy": "Privacy policy",
  "/ad-choices": "Ad choices",
  "/get-started": "Get started",
  "/login": "Log in",
  "/register": "Create your account",
  "/forgot-password": "Forgot password",
  "/reset-password": "Reset password",
  "/instructors": "Our teachers",
  // Signed-in pages; a course or certificate page sets its own title once it loads.
  "/dashboard": "Dashboard",
  "/dashboard/learning": "My learning",
  "/dashboard/purchases": "Purchases",
  "/dashboard/certificates": "Certificates",
  "/instructor/dashboard": "Instructor dashboard",
  "/instructor/courses": "My courses",
  "/instructor/students": "Students",
  "/instructor/earnings": "Earnings",
  "/instructor/analytics": "Analytics",
  "/instructor/profile": "Profile",
  "/instructor/settings": "Settings",
};
function siteOrigin(value = import.meta.env.VITE_PUBLIC_SITE_URL) {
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
    /* Development uses the current origin; production builds validate this value. */
  }
  return window.location.origin;
}
export default function RouteMetadata() {
  const { pathname } = useLocation();
  const match = /^\/courses\/([^/]+)\/?$/.exec(pathname);
  let slug;
  try {
    slug = match ? decodeURIComponent(match[1]) : null;
  } catch {
    slug = null;
  }
  const query = useGetRecordedCourseBySlugQuery(slug, { skip: !slug });
  const course = !query.error ? query.currentData : null;
  // Learner names on certificate pages must stay out of search engines.
  const verifyPage = /^\/verify(?:\/|$)/.test(pathname);
  const privatePage =
    /^\/(?:learn|dashboard|admin|instructor|profile|login|register|forgot-password|reset-password|verify-email|account-deleted)(?:\/|$)/.test(
      pathname,
    );
  useEffect(() => {
    const origin = siteOrigin();
    const heading =
      course?.title ||
      names[pathname] ||
      (verifyPage ? "Verify a certificate" : null) ||
      (slug
        ? query.isError
          ? "Course unavailable"
          : "Course details"
        : privatePage
          ? "Your account"
          : "DarsLearn");
    const title = heading === "DarsLearn" ? heading : `${heading} | DarsLearn`;
    const description = (
      course?.shortDescription ||
      "Learn through structured recorded courses on DarsLearn. Explore lessons, meet your instructor, and continue your learning at your pace."
    )
      .replace(/\s+/g, " ")
      .slice(0, 220);
    const image = course?.thumbnail || `${origin}/og-darslearn.png`;
    const canonical = new URL(pathname, origin).href;
    document.title = title;
    for (const [attribute, key, content] of [
      ["name", "description", description],
      [
        "name",
        "robots",
        privatePage || (verifyPage && pathname !== "/verify") || query.isError
          ? "noindex, nofollow"
          : "index, follow",
      ],
      ["property", "og:title", title],
      ["property", "og:description", description],
      ["property", "og:type", "website"],
      ["property", "og:site_name", "DarsLearn"],
      ["property", "og:url", canonical],
      ["property", "og:image", image],
      ["name", "twitter:card", "summary_large_image"],
      ["name", "twitter:title", title],
      ["name", "twitter:description", description],
      ["name", "twitter:image", image],
    ]) {
      let tag = document.head.querySelector(`meta[${attribute}="${key}"]`);
      if (!tag) {
        tag = document.createElement("meta");
        tag.setAttribute(attribute, key);
        document.head.appendChild(tag);
      }
      tag.setAttribute("content", content);
    }
    // index.html describes the default share image (size, type, alt). Those
    // details are wrong for a course thumbnail, so drop them when it is shown.
    if (course?.thumbnail)
      document.head
        .querySelectorAll('meta[property^="og:image:"]')
        .forEach((tag) => tag.remove());
    let link = document.head.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    link.href = canonical;
  }, [pathname, slug, course, query.isError, privatePage, verifyPage]);
  return null;
}
