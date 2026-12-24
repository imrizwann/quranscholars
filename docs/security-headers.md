# DarsLearn frontend security headers

[The header rules in vercel.json](../vercel.json) contain the exact values, hashes and hostnames. They apply on Vercel. Vite dev and preview do not install these rules. The Express API and video Worker keep their own policies.

## Change from the production baseline

| Header | Before on frontend HTML | Candidate behavior |
| --- | --- | --- |
| Strict-Transport-Security | `max-age=63072000` | Keep platform policy. No preload or subdomain expansion. |
| X-Content-Type-Options | Absent | `nosniff` on every frontend response. Verify JavaScript and CSS MIME types. |
| X-Frame-Options | Absent | `DENY` prevents embedding DarsLearn documents, including same-origin embeds. It still lets checkout open its own frame. Confirm no partner needs to embed a course page. |
| Referrer-Policy | Absent | `strict-origin-when-cross-origin` keeps full same-origin referrers and limits cross-origin disclosure. |
| Permissions-Policy | Absent | Deny camera, microphone, geolocation, USB, serial, HID and motion sensors. The app has no direct use of them. Leave payment, fullscreen, sharing and clipboard defaults intact. Reassess before adding recording or location features. |
| Reporting-Endpoints | Absent | `security="/api/csp-report"` keeps browser reports on the page's origin, including previews. |
| Cross-Origin-Opener-Policy-Report-Only | Absent | `same-origin-allow-popups; report-to="security"` monitors window separation. Test Google and payment popups independently before considering enforcement. |
| Content-Security-Policy-Report-Only | Absent | Collect diagnostics without blocking resources. No enforced CSP, COOP, COEP or CORP added. |

The document rule covers SPA routes, public paths outside `/assets/` and `/api/`, and the direct course preview function. Existing cache headers and routing stay in place. Confirm the final headers on the deployed response since redirects and platform-generated errors can differ.

## CSP decisions

- Default to the frontend origin for app resources, fonts, manifest, base URLs and form targets. Disallow plugins, inline event handlers and framing in the candidate policy.
- Two script hashes cover the inline course prefetch with and without the production API's trailing slash. A static nonce would be reusable. Review any changed script before replacing its hashes. React styles and third-party widget styling still require inline CSS. Restrict that exception to styles and revisit it separately.
- Allow Google Identity Services under `accounts.google.com/gsi/` for the sign-in client, style, frames and requests. Allow Razorpay's checkout script and API frame. Review payment methods and bank redirects before enforcement.
- Meta loads scripts from `connect.facebook.net` and sends pixel events to `www.facebook.com`. Cloudflare uses `static.cloudflareinsights.com` for its beacon and `cloudflareinsights.com` for measurements. Existing consent rules still control when integrations run.
- The API host supports HTTPS, WebSockets and images. The video host supports posters, manifests, segments and playback. The specific R2 bucket host supports signed transfers and images. Check actual upload hosts in staging. Local object URLs support previews, media and HLS workers. Data URLs are limited to images.
- Use both `report-to` and the legacy `report-uri` for [report-only CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy-Report-Only). Treat reports as untrusted and incomplete.

## Verification before release

In a fresh PowerShell session with the intended production build inputs, run the following from the frontend worktree.

```powershell
npm.cmd run build
$env:CHECK_BUILT_CSP = '1'
node --test tests/security-headers.test.mjs
npm.cmd run lint
node --test --test-force-exit tests/*.test.mjs
```

Preview hosts, a different API URL or injected tooling can produce different hashes or reports. Investigate separately. Keep production permissions narrow. Obtain approval before pushing, deploying or changing service settings.

On an approved HTTPS preview with authorized test accounts and isolated services, repeat the following on desktop Chrome and Safari, Android Chrome and iOS Safari.

- [ ] Inspect the final document response for one copy of each header. Check the apex redirect, homepage, direct course links, login, dashboard refreshes, sitemap, social preview, asset MIME types and caching. Confirm a test iframe cannot embed a protected page.
- [ ] Check console and network activity for blocked resources and report-only warnings. Confirm a controlled test violation reaches `/api/csp-report` with HTTP 204. Delivery can be delayed. Verify platform access-log privacy and retention.
- [ ] Register, sign in with password and Google popup, refresh, verify session persistence across API requests, then sign out.
- [ ] Exercise authorized sandbox checkout including UPI, cancellation, verification, enrollment and return navigation. If the build refuses test keys, leave the test pending. Never substitute a live payment. Check consent gating and Meta registration and purchase events in test mode.
- [ ] Play a trailer, free preview and protected HLS lesson. Seek, switch quality, enter fullscreen, save and resume progress. Verify resource downloads and private caching.
- [ ] Load instructor and admin dashboards. Test signed thumbnail, video and resource uploads with disposable files. Confirm sharing still works.

## Monitoring and rollback

Review Vercel function logs for `browser-policy` categories and response status trends. The handler discards raw report contents after processing and logs only fixed categories. Never log signed URLs, cookies, reset links or payloads. Each instance processes up to 120 accepted-format requests per minute, caps bodies at 32 KiB and batches at 20 reports, and suppresses repeated categories for that window. Logs indicate presence, not counts. Check traffic costs and consider an approved edge limit if needed. Reproduce unknown categories in a controlled browser.

After approval and rollout, observe representative traffic for at least 7–14 days and through a full payment and learning cycle. Resolve legitimate violations, distinguish extensions and preview tooling, and repeat the matrix. A quiet log alone is insufficient. Propose enforcement separately, starting with validated directives in preview, retaining report-only monitoring for the rest. Review popup isolation separately.

If regressions appear, pause rollout. With deployment approval, restore the previous known-good frontend deployment. Alternatively revert the affected header rules in a reviewed patch. Remove reporting directives before retiring the collector. Recheck response headers, navigation, login, checkout and playback. No API migration, Worker rollback or environment change is required.
