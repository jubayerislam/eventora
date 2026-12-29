/**
 * C9 PWA helpers (browser only). The service worker itself lives in public/sw.js.
 */

/** Removes the e-tickets and pages saved for offline use (called on logout, so a shared phone keeps nothing). */
export const clearOfflineUserData = async () => {
  if (typeof window === "undefined") return;
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_USER_CACHE" });
    if ("caches" in window) {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith("cw-tickets-") || n.startsWith("cw-pages-")).map((n) => caches.delete(n)));
    }
  } catch {
    // Storage can be unavailable (private mode); nothing to clear then.
  }
};
