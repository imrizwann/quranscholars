import { motion, useReducedMotion } from "framer-motion";
import { easeOut } from "./homeUtils.js";

// Fades content in once as it scrolls into view. It starts just before the content reaches
// the screen and is short, so fast scrolling on phones never shows blank space. With reduced
// motion there is no animation at all: the content is simply there.
export function Reveal({
  as = "div",
  delay = 0,
  className,
  children,
  ...rest
}) {
  const reduce = useReducedMotion();
  if (reduce) {
    const Plain = as;
    return (
      <Plain className={className} {...rest}>
        {children}
      </Plain>
    );
  }
  const Component = motion[as];
  return (
    <Component
      className={className}
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0, margin: "0px 0px 20% 0px" }}
      transition={{
        duration: 0.35,
        ease: easeOut,
        delay: Math.min(delay, 0.3) / 2,
      }}
      {...rest}
    >
      {children}
    </Component>
  );
}

export function SectionIntro({
  id,
  eyebrow,
  title,
  children,
  align = "start",
  tone = "light",
}) {
  return (
    <div className={`home-intro home-intro--${align} home-intro--${tone}`}>
      {eyebrow && <p className="home-eyebrow">{eyebrow}</p>}
      <h2 id={id}>{title}</h2>
      {children && <p className="home-intro-text">{children}</p>}
    </div>
  );
}
