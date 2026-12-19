import type { StateStorage } from "zustand/middleware";

// localStorage with write coalescing: the stats store changes several times a
// second while music is playing, we don't want to serialise megabytes each time.
const pending = new Map<string, string>();
let timer: number | undefined;

export function flushStorage() {
  if (timer) {
    clearTimeout(timer);
    timer = undefined;
  }
  pending.forEach((v, k) => {
    try {
      localStorage.setItem(k, v);
    } catch (e) {
      console.warn("[storage] write failed", k, e);
    }
  });
  pending.clear();
}

export const debouncedStorage: StateStorage = {
  getItem: (k) => {
    try {
      return pending.get(k) ?? localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    pending.set(k, v);
    if (!timer) timer = window.setTimeout(flushStorage, 1200);
  },
  removeItem: (k) => {
    pending.delete(k);
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushStorage);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushStorage();
  });
}
