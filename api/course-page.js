import { createCoursePageHandler } from "./_lib/share-meta.js";

// Vercel Function for /courses/:slug (see vercel.json). Serves the normal app
// page with the course's own title, description and image in the HTML, so
// shared course links show a proper preview. Falls back to the generic page.
const coursePage = createCoursePageHandler();

export const GET = coursePage;
export const HEAD = coursePage;
