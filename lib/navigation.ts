let currentPath: string | null = null;
let previousPath: string | null = null;

/**
 * Records a client-side route visit. Only called from `useEffect` on the client
 * so server-rendered HTML is never affected.
 */
export function recordNavigation(pathname: string): void {
  if (currentPath === pathname) return;
  previousPath = currentPath;
  currentPath = pathname;
}

/**
 * Returns the previous in-app pathname for `pathname`, or `null` on SSR,
 * initial load, or reload.
 */
export function getPreviousPath(pathname: string | null): string | null {
  if (!pathname) return null;
  return currentPath === pathname ? previousPath : currentPath;
}

/** Resets tracked navigation state (used by tests). */
export function resetNavigation(): void {
  currentPath = null;
  previousPath = null;
}
