import { useEffect, useRef } from "react";
import { useSettings, useUI } from "../lib/store";
import { initEngine } from "../lib/engine";

/**
 * Hosts the YouTube iframe. In audio mode it is a 200×200 (the minimum YouTube
 * allows) transparent box behind the UI – small viewport = YouTube picks the
 * lowest video rendition, so almost all traffic is audio. In video mode the
 * box follows the #video-slot element inside the Now Playing sheet.
 */
export function PlayerHost() {
  const ref = useRef<HTMLDivElement>(null);
  const np = useUI((s) => s.nowPlaying);
  const showVideo = useSettings((s) => s.showVideo);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const start = () => initEngine(el);
    if ("requestIdleCallback" in window) (window as unknown as { requestIdleCallback: (f: () => void) => void }).requestIdleCallback(start);
    else setTimeout(start, 300);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const hide = () =>
      Object.assign(el.style, { position: "fixed", left: "0px", top: "0px", width: "200px", height: "200px", opacity: "0.01", pointerEvents: "none", zIndex: "-1", borderRadius: "0px" });
    if (!(np && showVideo)) {
      hide();
      return;
    }
    let raf = 0;
    const loop = () => {
      const slot = document.getElementById("video-slot");
      if (slot) {
        const r = slot.getBoundingClientRect();
        Object.assign(el.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", opacity: "1", pointerEvents: "auto", zIndex: "70", borderRadius: "24px" });
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      hide();
    };
  }, [np, showVideo]);

  return <div ref={ref} className="overflow-hidden bg-black" aria-hidden style={{ position: "fixed", left: 0, top: 0, width: 200, height: 200, opacity: 0.01, zIndex: -1, pointerEvents: "none" }} />;
}
