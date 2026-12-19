import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useDragControls } from "framer-motion";
import { ChevronDown, ExternalLink, ListMusic, MoreHorizontal, Moon, Trash2, Video, X } from "lucide-react";
import { useLib, usePlayer, useRT, useSettings, useTrack, useUI } from "../lib/store";
import { artistRadio, clearUpcoming, jump, removeFromQueue } from "../lib/engine";
import { primaryArtist } from "../lib/format";
import { openTrackMenu } from "../lib/menus";
import { Cover, Eq } from "./Cover";
import { LikeButton, Seek, Transport, Volume } from "./PlayerBits";

function SleepChip() {
  const sleep = useRT((s) => s.sleep);
  const [, force] = useState(0);
  useEffect(() => {
    if (!sleep?.at) return;
    const t = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [sleep]);
  let label = "Таймер сна";
  if (sleep?.endOfTrack) label = "До конца трека";
  else if (sleep?.at) {
    const m = Math.max(0, Math.ceil((sleep.at - Date.now()) / 60000));
    label = `Сон: ${m} мин`;
  }
  return (
    <button className={`chip ${sleep ? "on" : ""}`} onClick={() => useUI.getState().openModal({ type: "sleep" })}>
      <Moon size={15} /> {label}
    </button>
  );
}

function QueuePanel({ onClose }: { onClose?: () => void }) {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const tracks = useLib((s) => s.tracks);
  const state = useRT((s) => s.state);
  const curRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // scroll only the list itself (scrollIntoView would also shift the whole sheet)
    const box = boxRef.current;
    const el = curRef.current;
    if (box && el) box.scrollTop = Math.max(0, el.offsetTop - box.offsetTop - 8);
  }, []);
  const from = Math.max(0, index - 2);
  const to = Math.min(queue.length, index + 150);
  return (
    <div className="glass glass-deep flex h-full min-h-0 flex-col rounded-[32px]">
      <div className="flex items-center justify-between px-5 pb-2 pt-4">
        <div>
          <div className="text-[18px] font-bold tracking-tight">Очередь</div>
          <div className="text-[13px] text-white/50">
            {Math.max(0, queue.length - index - 1)} далее · всего {queue.length}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button className="chip" onClick={clearUpcoming}>
            <Trash2 size={14} /> Очистить
          </button>
          {onClose && (
            <button className="icon-btn lg:hidden" onClick={onClose} aria-label="Закрыть очередь">
              <X size={20} />
            </button>
          )}
        </div>
      </div>
      <div ref={boxRef} className="relative min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {queue.slice(from, to).map((id, k) => {
          const i = from + k;
          const t = tracks[id];
          if (!t) return null;
          const cur = i === index;
          return (
            <div key={id + i} ref={cur ? curRef : undefined} className={`row group flex items-center gap-3 p-2 ${cur ? "active" : ""} ${i < index ? "opacity-45" : ""}`}>
              <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => !cur && jump(i)}>
                <div className="relative">
                  <Cover track={t} px={96} className="h-11 w-11" rounded="rounded-[12px]" />
                  {cur && (
                    <div className="absolute inset-0 flex items-center justify-center rounded-[12px] bg-black/45">
                      <Eq paused={state !== "playing"} />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className={`truncate text-[15px] font-semibold ${cur ? "text-[var(--accent)]" : ""}`}>{t.title}</div>
                  <div className="truncate text-[13px] text-white/50">{t.artist}</div>
                </div>
              </button>
              {!cur && (
                <button className="icon-btn h-9 w-9 shrink-0 text-white/50 lg:opacity-0 lg:group-hover:opacity-100" aria-label="Убрать из очереди" onClick={() => removeFromQueue(i)}>
                  <X size={17} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function NowPlaying() {
  const open = useUI((s) => s.nowPlaying);
  const setNP = useUI((s) => s.setNP);
  const npQueue = useUI((s) => s.npQueue);
  const setNPQueue = useUI((s) => s.setNPQueue);
  const id = usePlayer((s) => s.queue[s.index]);
  const track = useTrack(id);
  const state = useRT((s) => s.state);
  const showVideo = useSettings((s) => s.showVideo);
  const setS = useSettings((s) => s.set);
  const controls = useDragControls();

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setNP(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, setNP]);

  const playing = state === "playing" || state === "buffering";

  return (
    <AnimatePresence>
      {open && track && (
        <motion.div
          key="np"
          className="fixed inset-0 z-[60] overflow-hidden"
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", stiffness: 300, damping: 34, mass: 0.9 }}
          drag="y"
          dragControls={controls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.7 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 140 || info.velocity.y > 700) setNP(false);
          }}
          style={{ background: "linear-gradient(180deg, color-mix(in srgb, var(--c1) 38%, #08080b) 0%, color-mix(in srgb, var(--c2) 18%, #060608) 70%, #050507 100%)" }}
        >
          {/* blurred artwork wash */}
          <div className="pointer-events-none absolute inset-[-15%] opacity-60 blur-[70px] saturate-[1.7]">
            <Cover track={track} px={240} className="h-full w-full" rounded="rounded-none" />
          </div>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-black/25 to-black/60" />

          <div className="relative mx-auto flex h-full w-full max-w-[1240px] flex-col px-5 pb-[calc(18px+env(safe-area-inset-bottom))] pt-[calc(8px+env(safe-area-inset-top))] lg:flex-row lg:gap-12 lg:px-12 lg:pb-10 lg:pt-8">
            {/* main column */}
            <div className={`${npQueue ? "hidden lg:flex" : "flex"} min-h-0 flex-1 flex-col`}>
              <div className="flex shrink-0 cursor-grab touch-none items-center justify-between py-1 active:cursor-grabbing" onPointerDown={(e) => controls.start(e)}>
                <button className="icon-btn" aria-label="Свернуть" onClick={() => setNP(false)}>
                  <ChevronDown size={28} />
                </button>
                <div className="h-[5px] w-10 rounded-full bg-white/30" />
                <button
                  className="icon-btn"
                  aria-label="Ещё"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    openTrackMenu(r.right, r.bottom, track, undefined, r);
                  }}
                >
                  <MoreHorizontal size={24} />
                </button>
              </div>

              <div className="flex min-h-0 flex-1 items-center justify-center py-2 lg:py-4">
                {showVideo ? (
                  <div id="video-slot" className="aspect-video w-full max-w-[760px] rounded-[24px] bg-black/50 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.8)]" />
                ) : (
                  <motion.div
                    animate={{ scale: playing ? 1 : 0.86 }}
                    transition={{ type: "spring", stiffness: 220, damping: 20 }}
                    className="aspect-square"
                    style={{ width: "max(150px, min(100%, 500px, calc(100dvh - 450px)))", filter: "drop-shadow(0 40px 60px color-mix(in srgb, var(--c1) 45%, transparent))" }}
                  >
                    <Cover track={track} px={800} className="h-full w-full" rounded="rounded-[28px] lg:rounded-[36px]" />
                  </motion.div>
                )}
              </div>

              <div className="shrink-0 space-y-4 lg:mx-auto lg:w-full lg:max-w-[560px]">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-[24px] font-bold leading-tight tracking-[-0.025em] lg:text-[28px]">{track.title}</h2>
                    <button
                      className="mt-0.5 block max-w-full truncate text-left text-[17px] text-white/60 transition-colors hover:text-white"
                      onClick={() => track.artist && void artistRadio(primaryArtist(track.artist))}
                      title="Включить радио артиста"
                    >
                      {track.artist || "—"}
                    </button>
                  </div>
                  <LikeButton track={track} size={26} className="!h-12 !w-12 glass-thin" />
                </div>
                <Seek />
                <div className="flex justify-center">
                  <Transport big />
                </div>
                <div className="hidden lg:block">
                  <Volume />
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button className={`chip ${showVideo ? "on" : ""}`} onClick={() => setS({ showVideo: !showVideo })}>
                    <Video size={15} /> Видео
                  </button>
                  <SleepChip />
                  <button className="chip lg:hidden" onClick={() => setNPQueue(true)}>
                    <ListMusic size={15} /> Очередь
                  </button>
                  <button className="chip" onClick={() => window.open(`https://music.youtube.com/watch?v=${track.id}`, "_blank", "noopener")}>
                    <ExternalLink size={15} /> YouTube Music
                  </button>
                </div>
              </div>
            </div>

            {/* queue column */}
            <div className={`${npQueue ? "flex" : "hidden lg:flex"} mt-2 min-h-0 flex-1 flex-col lg:mt-0 lg:max-w-[440px]`}>
              <QueuePanel onClose={() => setNPQueue(false)} />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
