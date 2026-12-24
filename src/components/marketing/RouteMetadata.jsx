import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useGetRecordedCourseBySlugQuery } from "@/features/recorded-courses/services/recordedCoursesRepository.js";
import { isFeaturedCatalogue } from "@/lib/course-presentation.js";
import { siteOrigin } from "@/lib/site-origin.js";

// The home page title and description follow the home hero (homeContent.js).
const homeName = isFeaturedCatalogue
  ? "Learn to Recite the Quran with Tajweed Online"
  : "Online courses";
const homeDescription = isFeaturedCatalogue
  ? "Learn to recite the Quran with Tajweed through clear, step-by-step recorded lessons for beginners. Watch a free lesson, learn at your own pace on any device and earn a certificate."
  : null;
const defaultDescription =
  "Learn through structured recorded courses on DarsLearn. Explore lessons, meet your instructor, and continue your learning at your pace.";

const names = {
  "/": homeName,
  "/courses": "Recorded courses",
  "/about": "About",
  "/contact": "Contact",
  "/course-policy": "Refund & cancellation policy",
  "/privacy": "Privacy policy",
  "/ad-choices": "Ad choices",
  "/email-preferences": "Email preferences",
  "/get-started": "Get started",
  "/login": "Log in",
  "/register": "Create your account",
  "/forgot-password": "Forgot password",
  "/reset-password": "Reset password",
  "/instructors": "Our teachers",
  // Signed-in pages; a course or certificate page sets its own title once it loads.
  "/dashboard": "Dashboard",
  "/dashboard/learning": "My learning",
  "/dashboard/questions": "Questions",
  "/dashboard/purchases": "Purchases",
  "/dashboard/certificates": "Certificates",
  "/instructor/dashboard": "Instructor dashboard",
  "/instructor/courses": "My courses",
  "/instructor/students": "Students",
  "/instructor/questions": "Questions",
  "/instructor/earnings": "Earnings",
  "/instructor/analytics": "Analytics",
  "/instructor/profile": "Profile",
  "/instructor/settings": "Settings",
};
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
    /^\/(?:learn|dashboard|admin|instructor|profile|login|register|forgot-password|reset-password|verify-email|email-preferences|account-deleted)(?:\/|$)/.test(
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
      (pathname === "/" && homeDescription) ||
      defaultDescription
    )
      .replace(/\s+/g, " ")
      .slice(0, 220);
    // Both share images are 1200x630: the course's JPEG or the site default.
    // The Vercel course-page function serves the same tags to link crawlers.
    const image = course?.shareImage || `${origin}/og-darslearn.png`;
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
      [
        "property",
        "og:image:type",
        course?.shareImage ? "image/jpeg" : "image/png",
      ],
      ["property", "og:image:width", "1200"],
      ["property", "og:image:height", "630"],
      [
        "property",
        "og:image:alt",
        course?.title || "DarsLearn: a clear path to meaningful learning",
      ],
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
