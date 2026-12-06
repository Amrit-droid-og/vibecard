"use client";

import { useEffect } from "react";

/**
 * Reveals gallery items as they scroll into view: 300ms fade and 8px rise, no bounce. Items
 * are visible without JavaScript; only items still below the fold get hidden, and nothing
 * is hidden when the visitor prefers reduced motion.
 */
export function GalleryReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof IntersectionObserver === "undefined") return;
    // The observer's first report says which items start below the fold, with no layout
    // read on this thread; only those are hidden, then shown as they come into view.
    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const first = seen.has(e.target) === false;
          seen.add(e.target);
          if (e.isIntersecting) {
            e.target.classList.remove("reveal-hidden");
            io.unobserve(e.target);
          } else if (first && e.boundingClientRect.top > 0) {
            e.target.classList.add("reveal-hidden");
          }
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    for (const el of document.querySelectorAll(".reveal")) io.observe(el);
    return () => io.disconnect();
  }, []);
  return null;
}

export default GalleryReveal;
