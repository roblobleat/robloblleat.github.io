import { motion } from "framer-motion";
import { BarChart3, Download, Home, Library, Music2, Search, Settings, type LucideIcon } from "lucide-react";
import { useLib, useRT, useUI } from "../lib/store";
import { nav } from "../lib/router";
import { tracksWord } from "../lib/format";
import { PlaylistCover } from "./Cover";

export const NAV: { path: string; label: string; icon: LucideIcon }[] = [
  { path: "/", label: "Главная", icon: Home },
  { path: "/search", label: "Поиск", icon: Search },
  { path: "/library", label: "Медиатека", icon: Library },
  { path: "/stats", label: "Статистика", icon: BarChart3 },
  { path: "/settings", label: "Настройки", icon: Settings },
];

const isActive = (cur: string, p: string) => {
  if (p === "/") return cur === "/";
  if (p === "/library") return cur.startsWith("/library") || cur.startsWith("/playlist") || cur === "/liked" || cur === "/history";
  return cur === p || cur.startsWith(p + "/");
};

export function Ambient() {
  return (
    <>
      <div className="ambient" aria-hidden>
        <i className="b1" />
        <i className="b2" />
        <i className="b3" />
      </div>
      <div className="grain" aria-hidden />
    </>
  );
}

export function Sidebar({ path }: { path: string }) {
  const playlists = useLib((s) => s.playlists);
  const source = useRT((s) => s.source);
  return (
    <aside className="glass fixed bottom-5 left-5 top-5 z-30 hidden w-[248px] flex-col rounded-[32px] p-3 lg:flex">
      <button className="mb-4 flex items-center gap-3 px-3 pt-3 text-left" onClick={() => nav("/")}>
        <span className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-gradient-to-br from-[color-mix(in_srgb,var(--accent)_70%,white)] to-[var(--accent)] shadow-[0_8px_20px_-6px_var(--accent),inset_0_1px_0.5px_rgba(255,255,255,0.6)]">
          <Music2 size={22} strokeWidth={2.4} />
        </span>
        <span className="leading-tight">
          <span className="block text-[17px] font-bold tracking-[-0.02em]">Glass Music</span>
          <span className="block text-[12px] text-white/45">клиент YouTube Music</span>
        </span>
      </button>

      <nav className="space-y-0.5">
        {NAV.map((n) => {
          const on = isActive(path, n.path);
          return (
            <button key={n.path} onClick={() => nav(n.path)} className={`relative flex h-11 w-full items-center gap-3 rounded-2xl px-3.5 text-[15px] font-semibold transition-colors ${on ? "text-white" : "text-white/60 hover:text-white"}`}>
              {on && <motion.span layoutId="side-active" className="glass-thin absolute inset-0 rounded-2xl !bg-white/[0.13]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <n.icon size={20} className={`relative ${on ? "text-[var(--accent)]" : ""}`} strokeWidth={on ? 2.4 : 2} />
              <span className="relative">{n.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="mx-3 my-3 h-px bg-white/10" />
      <div className="mb-1 flex items-center justify-between px-3.5 text-[12px] font-semibold uppercase tracking-wider text-white/40">Плейлисты</div>
      <div className="no-scrollbar -mx-1 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-1">
        {playlists.length === 0 && <div className="px-3 py-2 text-[13px] leading-snug text-white/35">Здесь появятся ваши плейлисты и импорт из YouTube Music</div>}
        {playlists.map((p) => {
          const on = path === `/playlist/${p.id}`;
          return (
            <button key={p.id} onClick={() => nav(`/playlist/${p.id}`)} className={`row flex w-full items-center gap-3 p-1.5 text-left ${on ? "active" : ""}`}>
              <PlaylistCover ids={p.ids} px={96} className="h-10 w-10" rounded="rounded-[11px]" />
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold">{p.name}</span>
                <span className="block text-[12px] text-white/40">{tracksWord(p.ids.length)}</span>
              </span>
            </button>
          );
        })}
      </div>

      <button className="btn btn-accent mt-3 !h-12 w-full" onClick={() => useUI.getState().openModal({ type: "import" })}>
        <Download size={18} /> Импорт плейлиста
      </button>
      <div className="mt-3 flex items-center gap-2 px-3 pb-1 text-[12px] text-white/40">
        <span className={`h-2 w-2 rounded-full ${source.kind === "none" ? "bg-red-400" : source.kind === "unknown" ? "bg-white/30" : "bg-emerald-400 shadow-[0_0_8px_#34d399]"}`} />
        {source.kind === "api" ? "YouTube Data API" : source.kind === "piped" ? "Источник: Piped" : source.kind === "none" ? "Поиск недоступен" : "Источник данных…"}
      </div>
    </aside>
  );
}

export function TabBar({ path }: { path: string }) {
  return (
    <nav className="glass fixed inset-x-2.5 bottom-[calc(10px+env(safe-area-inset-bottom))] z-40 flex h-[64px] items-center rounded-[32px] p-1.5 lg:hidden">
      {NAV.map((n) => {
        const on = isActive(path, n.path);
        return (
          <button key={n.path} onClick={() => nav(n.path)} aria-label={n.label} className="relative flex h-full flex-1 flex-col items-center justify-center gap-0.5">
            {on && <motion.span layoutId="tab-active" className="glass-thin absolute inset-0 rounded-[26px] !bg-white/[0.14]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            <n.icon size={22} strokeWidth={on ? 2.4 : 2} className={`relative transition-colors ${on ? "text-[var(--accent)]" : "text-white/65"}`} />
            <span className={`relative text-[10.5px] font-semibold tracking-wide transition-colors ${on ? "text-white" : "text-white/55"}`}>{n.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
