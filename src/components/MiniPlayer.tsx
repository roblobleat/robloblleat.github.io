import { ChevronUp, ListMusic } from "lucide-react";
import { motion } from "framer-motion";
import { usePlayer, useRT, useTrack, useUI } from "../lib/store";
import { next } from "../lib/engine";
import { SkipForward } from "lucide-react";
import { Cover } from "./Cover";
import { LikeButton, MiniProgress, PlayPause, Seek, Transport, Volume } from "./PlayerBits";

export function MiniPlayer() {
  const id = usePlayer((s) => s.queue[s.index]);
  const track = useTrack(id);
  const state = useRT((s) => s.state);
  const setNP = useUI((s) => s.setNP);
  const nowPlaying = useUI((s) => s.nowPlaying);
  if (!track) return null;
  const playing = state === "playing";
  return (
    <motion.div
      initial={{ y: 80, opacity: 0, scale: 0.94 }}
      animate={{ y: nowPlaying ? 120 : 0, opacity: nowPlaying ? 0 : 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className="glass fixed inset-x-2.5 bottom-[calc(80px+env(safe-area-inset-bottom))] z-40 rounded-[28px] lg:inset-x-auto lg:bottom-5 lg:left-[284px] lg:right-5 lg:rounded-[32px]"
      style={{ pointerEvents: nowPlaying ? "none" : "auto" }}
    >
      <div className="flex items-center gap-3 p-2 pr-3 lg:gap-6 lg:p-2.5 lg:pr-5">
        <div className="flex min-w-0 flex-1 items-center gap-3 lg:w-[30%] lg:flex-none">
          <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setNP(true)} aria-label="Открыть плеер">
            <motion.div animate={{ scale: playing ? 1 : 0.92 }} transition={{ type: "spring", stiffness: 300, damping: 22 }} className="shrink-0">
              <Cover track={track} px={120} className="h-[50px] w-[50px] lg:h-[58px] lg:w-[58px]" rounded="rounded-[16px]" />
            </motion.div>
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold tracking-[-0.01em]">{track.title}</div>
              <div className="truncate text-[13px] text-white/55">{track.artist || "—"}</div>
            </div>
          </button>
          <LikeButton track={track} size={20} className="hidden lg:inline-flex" />
        </div>

        <div className="hidden min-w-0 flex-1 flex-col items-center gap-0.5 lg:flex">
          <Transport />
          <div className="w-full max-w-[560px]">
            <Seek compact />
          </div>
        </div>

        <div className="hidden w-[26%] items-center justify-end gap-1 lg:flex">
          <Volume className="w-[140px]" />
          <button className="icon-btn" aria-label="Очередь" onClick={() => (useUI.getState().setNPQueue(true), setNP(true))}>
            <ListMusic size={20} />
          </button>
          <button className="icon-btn" aria-label="Развернуть" onClick={() => setNP(true)}>
            <ChevronUp size={22} />
          </button>
        </div>

        <div className="flex items-center gap-1 lg:hidden">
          <PlayPause size={44} icon={20} />
          <button className="icon-btn" aria-label="Следующий" onClick={() => next()}>
            <SkipForward size={22} fill="currentColor" strokeWidth={1.5} />
          </button>
        </div>
      </div>
      <div className="lg:hidden">
        <MiniProgress />
      </div>
    </motion.div>
  );
}
