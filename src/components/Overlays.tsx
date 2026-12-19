import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Info, TriangleAlert } from "lucide-react";
import { useUI } from "../lib/store";

/* ───────────── context menu ───────────── */
export function MenuHost() {
  const menu = useUI((s) => s.menu);
  const close = useUI((s) => s.closeMenu);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [mobile, setMobile] = useState(false);

  useLayoutEffect(() => {
    if (!menu) {
      setPos(null);
      return;
    }
    const isMobile = window.innerWidth < 640;
    setMobile(isMobile);
    const el = ref.current;
    if (!el || isMobile) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let left = menu.x - w;
    if (!menu.anchor) left = menu.x;
    let top = menu.y + 6;
    if (left + w > window.innerWidth - 12) left = window.innerWidth - w - 12;
    if (left < 12) left = 12;
    if (top + h > window.innerHeight - 12) top = Math.max(12, (menu.anchor ? menu.anchor.top : menu.y) - h - 6);
    setPos({ left, top });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    const sc = () => close();
    window.addEventListener("keydown", esc);
    window.addEventListener("resize", sc);
    return () => {
      window.removeEventListener("keydown", esc);
      window.removeEventListener("resize", sc);
    };
  }, [menu, close]);

  return (
    <AnimatePresence>
      {menu && (
        <motion.div key="menu" className="fixed inset-0 z-[90]" initial={{ opacity: 1 }} exit={{ opacity: 1 }} onPointerDown={close} onContextMenu={(e) => (e.preventDefault(), close())}>
          {mobile && <motion.div className="absolute inset-0 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />}
          <motion.div
            ref={ref}
            onPointerDown={(e) => e.stopPropagation()}
            initial={mobile ? { y: 80, opacity: 0 } : { opacity: 0, scale: 0.92 }}
            animate={mobile ? { y: 0, opacity: 1 } : { opacity: pos ? 1 : 0, scale: 1 }}
            exit={mobile ? { y: 80, opacity: 0 } : { opacity: 0, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 520, damping: 36 }}
            style={mobile ? { left: 10, right: 10, bottom: "calc(10px + env(safe-area-inset-bottom))" } : { left: pos?.left ?? -999, top: pos?.top ?? -999, transformOrigin: "top right" }}
            className={`glass glass-deep absolute max-h-[80vh] overflow-y-auto p-1.5 ${mobile ? "rounded-[28px]" : "w-[250px] rounded-[22px]"}`}
          >
            {menu.items.map((it, i) =>
              it === "sep" ? (
                <div key={i} className="mx-3 my-1 h-px bg-white/10" />
              ) : (
                <button
                  key={i}
                  className={`flex w-full items-center gap-3 rounded-[14px] px-3 text-left text-[15px] font-medium transition-colors hover:bg-white/10 active:bg-white/15 ${mobile ? "h-12" : "h-10"} ${it.danger ? "text-[#ff6b6b]" : ""}`}
                  onClick={() => {
                    close();
                    it.onClick();
                  }}
                >
                  {it.icon && <it.icon size={18} strokeWidth={2} />}
                  <span className="flex-1 truncate">{it.label}</span>
                </button>
              )
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ───────────── toasts ───────────── */
export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[120] flex flex-col items-center gap-2 px-4 pt-[calc(14px+env(safe-area-inset-top))]">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: -28, scale: 0.9, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -16, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 500, damping: 34 }}
            className="glass glass-deep flex max-w-[min(92vw,460px)] items-center gap-3 rounded-full py-2.5 pl-3 pr-5 text-[14.5px] font-medium"
          >
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${t.kind === "ok" ? "bg-emerald-400/25 text-emerald-300" : t.kind === "warn" ? "bg-amber-400/25 text-amber-300" : "bg-white/15 text-white"}`}
            >
              {t.kind === "ok" ? <Check size={16} strokeWidth={3} /> : t.kind === "warn" ? <TriangleAlert size={15} /> : <Info size={15} />}
            </span>
            <span className="leading-snug">{t.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
