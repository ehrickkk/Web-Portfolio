import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Keeps scroll position correct on route changes:
 * - a URL with a hash (for example "/#about") scrolls to that section;
 * - any other route change starts at the top of the page.
 */
export function ScrollManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (target) {
        target.scrollIntoView();
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash]);

  return null;
}
