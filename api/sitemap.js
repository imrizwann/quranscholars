import { createSitemapHandler } from "./_lib/share-meta.js";

// Vercel Function for /sitemap.xml (see vercel.json): public pages, published
// courses and teacher profiles, so search engines can find every course.
const sitemap = createSitemapHandler();

export const GET = sitemap;
export const HEAD = sitemap;
