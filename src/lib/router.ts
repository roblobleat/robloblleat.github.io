import { useEffect, useState } from "react";

function read(): string {
  const h = window.location.hash.replace(/^#/, "");
  return h.startsWith("/") ? h : "/";
}

export function useRoute(): { path: string; parts: string[] } {
  const [path, setPath] = useState(read);
  useEffect(() => {
    const f = () => setPath(read());
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return { path, parts: path.split("/").filter(Boolean).map(decodeURIComponent) };
}

export function nav(path: string) {
  if (read() !== path) window.location.hash = path;
}

export function back(fallback = "/") {
  if (window.history.length > 1) window.history.back();
  else nav(fallback);
}
