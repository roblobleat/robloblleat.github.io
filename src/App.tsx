import { useEffect, useRef } from "react";
import { useLib, usePlayer, useRT, useSettings, useTrack, useUI } from "./lib/store";
import { useRoute, nav } from "./lib/router";
import { applyPalette, paletteFor } from "./lib/color";
import { cycleRepeat, next, prev, seekRel, setShuffle, toggle } from "./lib/engine";
import { fetchMeta, probeSource } from "./lib/providers";
import { toast } from "./lib/store";
import { Ambient, Sidebar, TabBar } from "./components/Shell";
import { MiniPlayer } from "./components/MiniPlayer";
import { NowPlaying } from "./components/NowPlaying";
import { PlayerHost } from "./components/PlayerHost";
import { ModalHost } from "./components/Modals";
import { MenuHost, Toasts } from "./components/Overlays";
import { Home } from "./pages/Home";
import { Search } from "./pages/Search";
import { Library } from "./pages/Library";
import { Stats } from "./pages/Stats";
import { Settings } from "./pages/Settings";
import { PlaylistPage } from "./pages/PlaylistPage";

function Page({ parts }: { parts: string[] }) {
  const [a, b] = parts;
  switch (a) {
    case "search":
      return <Search />;
    case "library":
      return <Library />;
    case "stats":
      return <Stats />;
    case "settings":
      return <Settings />;
    case "playlist":
      return <PlaylistPage id={b || ""} />;
    case "liked":
      return <PlaylistPage id="liked" />;
    case "history":
      return <PlaylistPage id="history" />;
    default:
      return <Home />;
  }
}

function useAppEffects() {
  const settings = useSettings();
  const id = usePlayer((s) => s.queue[s.index]);
  const track = useTrack(id);
  const state = useRT((s) => s.state);

  // theme flags
  useEffect(() => {
    const el = document.documentElement;
    el.style.setProperty("--accent", settings.accent);
    el.classList.toggle("reduce-glass", settings.reduceGlass);
    el.classList.toggle("reduce-motion", settings.reduceMotion);
  }, [settings.accent, settings.reduceGlass, settings.reduceMotion]);

  // artwork-driven ambient colours
  useEffect(() => {
    if (!track || !settings.dynamicColors) {
      applyPalette(null);
      return;
    }
    let cancel = false;
    void paletteFor(track).then((p) => !cancel && applyPalette(p));
    return () => {
      cancel = true;
    };
  }, [track?.id, track?.art, settings.dynamicColors]); // eslint-disable-line react-hooks/exhaustive-deps

  // tab title
  useEffect(() => {
    document.title = track && state !== "idle" ? `${state === "playing" ? "▶ " : ""}${track.title} — ${track.artist || "Glass Music"}` : "Glass Music — клиент YouTube Music";
  }, [track?.title, track?.artist, state]); // eslint-disable-line react-hooks/exhaustive-deps

  // liquid-glass specular highlight follows the pointer
  useEffect(() => {
    let raf = 0;
    const h = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.(".glass") as HTMLElement | null;
      if (!el) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", e.clientX - r.left + "px");
        el.style.setProperty("--my", e.clientY - r.top + "px");
      });
    };
    window.addEventListener("pointermove", h, { passive: true });
    return () => window.removeEventListener("pointermove", h);
  }, []);

  // probe data sources once, silently
  useEffect(() => {
    const t = setTimeout(() => void probeSource(), 1500);
    return () => clearTimeout(t);
  }, []);

  // resolve placeholder titles of imported tracks in the background
  useEffect(() => {
    const tried = new Set<string>();
    let busy = false;
    const timer = setInterval(async () => {
      if (busy) return;
      const pending = Object.values(useLib.getState().tracks)
        .filter((t) => t.meta && !tried.has(t.id))
        .slice(0, 4);
      if (!pending.length) return;
      busy = true;
      await Promise.all(
        pending.map(async (t) => {
          tried.add(t.id);
          const m = await fetchMeta(t.id);
          if (m) useLib.getState().upsert({ ...t, title: m.title, artist: m.artist, meta: undefined });
        })
      );
      busy = false;
    }, 3000);
    return () => clearInterval(timer);
  }, []);
}

function useHotkeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useSettings.getState();
      if (!s.hotkeys || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t) {
        const tag = t.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable) return;
        if (t.getAttribute("role") === "slider") return;
        if (tag === "BUTTON" && (e.key === " " || e.key === "Enter")) return;
      }
      if (useUI.getState().modal) return;
      const cur = usePlayer.getState().queue[usePlayer.getState().index];
      switch (e.key) {
        case " ":
        case "k":
          e.preventDefault();
          toggle();
          break;
        case "ArrowRight":
          e.preventDefault();
          seekRel(10);
          break;
        case "ArrowLeft":
          e.preventDefault();
          seekRel(-10);
          break;
        case "ArrowUp":
          e.preventDefault();
          s.set({ volume: Math.min(1, s.volume + 0.05), muted: false });
          break;
        case "ArrowDown":
          e.preventDefault();
          s.set({ volume: Math.max(0, s.volume - 0.05) });
          break;
        case "n":
          next();
          break;
        case "p":
          prev();
          break;
        case "m":
          s.set({ muted: !s.muted });
          break;
        case "s":
          setShuffle(!usePlayer.getState().shuffle);
          toast(usePlayer.getState().shuffle ? "Перемешивание включено" : "Перемешивание выключено");
          break;
        case "r":
          cycleRepeat();
          break;
        case "l":
          if (cur) {
            const on = useLib.getState().toggleLike(cur);
            toast(on ? "Добавлено в любимые" : "Убрано из любимых", on ? "ok" : "info");
          }
          break;
        case "/":
          e.preventDefault();
          useUI.getState().setNP(false);
          nav("/search");
          setTimeout(() => window.dispatchEvent(new Event("focus-search")), 60);
          break;
        case "q":
          if (cur) {
            const ui = useUI.getState();
            ui.setNPQueue(true);
            ui.setNP(!ui.nowPlaying);
          }
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export default function App() {
  const { path, parts } = useRoute();
  const main = useRef<HTMLElement>(null);
  useAppEffects();
  useHotkeys();

  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
    useUI.getState().closeMenu();
  }, [path]);

  return (
    <>
      <Ambient />
      <PlayerHost />
      <Sidebar path={path} />
      <main ref={main} className="fixed inset-0 z-10 overflow-y-auto overflow-x-hidden lg:left-[288px]">
        <div className="mx-auto w-full max-w-[1120px] px-5 pb-[210px] pt-[calc(16px+env(safe-area-inset-top))] lg:px-8 lg:pb-[150px] lg:pt-9">
          <Page key={parts[0] === "playlist" ? path : parts[0] || "home"} parts={parts} />
        </div>
      </main>
      <MiniPlayer />
      <TabBar path={path} />
      <NowPlaying />
      <ModalHost />
      <MenuHost />
      <Toasts />
    </>
  );
}
