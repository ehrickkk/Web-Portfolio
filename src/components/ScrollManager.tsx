import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const STORAGE_KEY = "portfolio-scroll-positions";
const PERSIST_DELAY_MS = 150;

type Positions = Record<string, number>;

function readPositions(): Positions {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}") as Positions;
  } catch {
    return {};
  }
}

function writePositions(positions: Positions) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(positions));
  } catch {
    // Storage can be unavailable (private mode, quota); restoring is optional.
  }
}

/**
 * Keeps scroll position correct on route changes:
 * - Back/Forward (POP) restores the position the visitor had on that entry;
 * - a URL with a hash (for example "/#about") scrolls to that section;
 * - any other navigation starts at the top of the page.
 *
 * BrowserRouter has no built-in ScrollRestoration, so positions are kept in
 * memory and mirrored to sessionStorage (so a reload keeps them), keyed by
 * the history entry (location.key).
 */
export function ScrollManager() {
  const { pathname, hash, key } = useLocation();
  const navigationType = useNavigationType();
  const currentKey = useRef(key);
  const positions = useRef<Positions | null>(null);

  if (positions.current === null) positions.current = readPositions();

  // Take over from the browser, which restores scroll before React has rendered.
  useEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);

  // Remember the scroll position of the current history entry.
  useEffect(() => {
    const saved = positions.current;
    if (!saved) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const persist = () => {
      if (timer) clearTimeout(timer);
      timer = undefined;
      writePositions(saved);
    };
    const onScroll = () => {
      saved[currentKey.current] = window.scrollY;
      if (!timer) timer = setTimeout(persist, PERSIST_DELAY_MS);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", persist);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", persist);
      if (timer) clearTimeout(timer);
    };
  }, []);

  useLayoutEffect(() => {
    currentKey.current = key;

    if (navigationType === "POP") {
      const saved = positions.current?.[key];
      if (saved !== undefined) {
        window.scrollTo({ top: saved, left: 0, behavior: "instant" });
        return;
      }
    }

    if (hash) {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (target) {
        target.scrollIntoView();
        return;
      }
    }

    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash, key, navigationType]);

  return null;
}
