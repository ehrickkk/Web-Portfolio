import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const STORAGE_KEY = "portfolio-scroll-positions";
const PERSIST_DELAY_MS = 150;
// Identifies this page load. A position saved by an earlier page load is only
// trusted when this load is a reload or a Back/Forward (see loadKeepsPosition).
const DOCUMENT_ID = Math.random().toString(36).slice(2);
// React Router gives every page load without history state this key, so it
// cannot identify an entry on its own (see entryId).
const INITIAL_ENTRY_KEY = "default";

interface SavedPosition {
  path: string; // pathname + hash the position belongs to
  y: number;
  doc: string; // DOCUMENT_ID of the page load that saved it
}

type Positions = Record<string, SavedPosition>;

function isSavedPosition(value: unknown): value is SavedPosition {
  if (typeof value !== "object" || value === null) return false;
  const { path, y, doc } = value as Partial<SavedPosition>;
  return (
    typeof path === "string" &&
    typeof doc === "string" &&
    typeof y === "number" &&
    Number.isFinite(y)
  );
}

function readPositions(): Positions {
  try {
    const parsed: unknown = JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) ?? "{}",
    );
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    const positions: Positions = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (isSavedPosition(value)) positions[key] = value;
    }
    return positions;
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
 * Storage id of a history entry. Page loads that all carry the key "default"
 * are told apart by their path, so loading another URL in the same tab does
 * not overwrite the position kept for the first one.
 */
function entryId(key: string, path: string): string {
  return key === INITIAL_ENTRY_KEY ? `${key}|${path}` : key;
}

/** A malformed hash such as "#%E0%A4%A" must not crash the app. */
function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Every page load without history state gets the history key "default", so a
 * page the visitor typed or followed a link to ("navigate") must not inherit
 * an older load's position; only a reload or a Back/Forward into the page may.
 */
function loadKeepsPosition(): boolean {
  const entry = performance.getEntriesByType("navigation")[0] as
    | PerformanceNavigationTiming
    | undefined;
  return entry?.type === "reload" || entry?.type === "back_forward";
}

/**
 * Keeps scroll position correct on route changes:
 * - Back/Forward (POP) restores the position the visitor had on that entry,
 *   if the entry still shows the same pathname and hash;
 * - a URL with a hash (for example "/#about") scrolls to that section;
 * - any other navigation starts at the top of the page.
 *
 * BrowserRouter has no built-in ScrollRestoration, so positions are kept in
 * memory and mirrored to sessionStorage (so a reload keeps them), keyed by
 * the history entry (see entryId). A rejected position is deleted, so it
 * cannot be trusted by a later reload.
 */
export function ScrollManager() {
  const { pathname, hash, key } = useLocation();
  const navigationType = useNavigationType();
  const currentEntry = useRef(entryId(key, pathname + hash));
  const currentPath = useRef(pathname + hash);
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
      saved[currentEntry.current] = {
        path: currentPath.current,
        y: window.scrollY,
        doc: DOCUMENT_ID,
      };
      if (!timer) timer = setTimeout(persist, PERSIST_DELAY_MS);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", persist);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", persist);
      // Keep a pending position instead of dropping it with the timer.
      if (timer) persist();
    };
  }, []);

  useLayoutEffect(() => {
    const path = pathname + hash;
    const id = entryId(key, path);
    currentEntry.current = id;
    currentPath.current = path;

    if (navigationType === "POP") {
      const saved = positions.current?.[id];
      const trusted = saved?.doc === DOCUMENT_ID || loadKeepsPosition();
      if (saved && saved.path === path && trusted) {
        window.scrollTo({ top: saved.y, left: 0, behavior: "instant" });
        return;
      }
      // Not restored: forget it so a later reload cannot pick up a stale value.
      if (saved && positions.current) delete positions.current[id];
    }

    if (hash) {
      const target = document.getElementById(safeDecode(hash.slice(1)));
      if (target) {
        target.scrollIntoView();
        return;
      }
    }

    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash, key, navigationType]);

  return null;
}
