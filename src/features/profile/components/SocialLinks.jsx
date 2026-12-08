import { safeSocialLinks, websiteName } from "../public-social-links.js";
import SocialIcon from "./SocialIcon.jsx";
import "../social-links.css";

/**
 * An instructor's social profiles. "full" shows the platform name beside each mark (profile
 * page); "compact" shows marks only (course page). Links open in a new tab without passing
 * this page as the referrer, and are marked as user-provided for search engines.
 */
export default function SocialLinks({
  name,
  links,
  variant = "full",
  className = "",
}) {
  const items = safeSocialLinks(links);
  if (!items.length) return null;
  return (
    <ul
      className={`social-links social-links-${variant} ${className}`.trim()}
      aria-label={`${name} on the web`}
    >
      {items.map(({ platform, url, label }) => {
        const text = platform === "website" ? websiteName(url) : label;
        return (
          <li key={platform}>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              referrerPolicy="no-referrer"
              data-platform={platform}
              aria-label={`${name} on ${text} (opens in a new tab)`}
              title={variant === "compact" ? text : undefined}
            >
              <SocialIcon
                platform={platform}
                size={variant === "compact" ? 16 : 17}
              />
              {variant === "full" && <span dir="ltr">{text}</span>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
