import { motion } from "framer-motion";
import { Heart, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from "lucide-react";
import { toast, useLib, usePlayer, useRT, useSettings } from "../lib/store";
import { cycleRepeat, next, prev, seek, setShuffle, toggle } from "../lib/engine";
import { fmtTime } from "../lib/format";
import { Slider, Spinner } from "./ui";
import type { Track } from "../lib/types";

export function PlayPause({ size = 56, icon = 26, className = "" }: { size?: number; icon?: number; className?: string }) {
  const st = useRT((s) => s.state);
  const loading = st === "loading";
  const playing = st === "playing" || st === "buffering" || loading;
  return (
    <button
      onClick={toggle}
      aria-label={playing ? "Пауза" : "Играть"}
      style={{ width: size, height: size }}
      className={`relative flex shrink-0 items-center justify-center rounded-full bg-white text-black shadow-[0_10px_30px_-8px_rgba(255,255,255,0.55),inset_0_-2px_4px_rgba(0,0,0,0.12)] transition-transform duration-300 [transition-timing-function:cubic-bezier(0.3,1.7,0.5,1)] hover:scale-105 active:scale-90 ${className}`}
    >
      {loading ? <Spinner size={icon} /> : playing ? <Pause size={icon} fill="currentColor" strokeWidth={1.5} /> : <Play size={icon} fill="currentColor" strokeWidth={1.5} className="translate-x-[1px]" />}
    </button>
  );
}

export function Transport({ big = false, compact = false }: { big?: boolean; compact?: boolean }) {
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const sz = big ? 30 : 22;
  return (
    <div className={`flex items-center ${big ? "gap-3 sm:gap-6" : "gap-1.5"}`}>
      {!compact && (
        <button className={`icon-btn ${shuffle ? "on" : "text-white/60"}`} aria-label="Перемешать" aria-pressed={shuffle} onClick={() => setShuffle(!shuffle)}>
          <Shuffle size={big ? 22 : 18} />
        </button>
      )}
      <button className="icon-btn" style={big ? { width: 56, height: 56 } : undefined} aria-label="Предыдущий" onClick={prev}>
        <SkipBack size={sz} fill="currentColor" strokeWidth={1.5} />
      </button>
      <PlayPause size={big ? 76 : 48} icon={big ? 32 : 22} />
      <button className="icon-btn" style={big ? { width: 56, height: 56 } : undefined} aria-label="Следующий" onClick={() => next()}>
        <SkipForward size={sz} fill="currentColor" strokeWidth={1.5} />
      </button>
      {!compact && (
        <button className={`icon-btn ${repeat !== "off" ? "on" : "text-white/60"}`} aria-label="Повтор" onClick={cycleRepeat}>
          {repeat === "one" ? <Repeat1 size={big ? 22 : 18} /> : <Repeat size={big ? 22 : 18} />}
        </button>
      )}
    </div>
  );
}

export function Seek({ showTimes = true, compact = false }: { showTimes?: boolean; compact?: boolean }) {
  const time = useRT((s) => s.time);
  const dur = useRT((s) => s.duration);
  const v = dur > 0 ? time / dur : 0;
  return (
    <div className={`flex w-full items-center gap-3 ${compact ? "" : "flex-col gap-1"}`}>
      {compact && showTimes && <span className="w-10 text-right text-[12px] tabular-nums text-white/55">{fmtTime(time)}</span>}
      <Slider className="w-full" label="Перемотка" value={v} onCommit={(x) => dur > 0 && seek(x * dur)} />
      {compact && showTimes && <span className="w-10 text-[12px] tabular-nums text-white/55">{fmtTime(dur)}</span>}
      {!compact && showTimes && (
        <div className="-mt-0.5 flex w-full justify-between text-[12.5px] tabular-nums text-white/50">
          <span>{fmtTime(time)}</span>
          <span>-{fmtTime(Math.max(0, dur - time))}</span>
        </div>
      )}
    </div>
  );
}

export function MiniProgress() {
  const time = useRT((s) => s.time);
  const dur = useRT((s) => s.duration);
  return (
    <div className="pointer-events-none absolute inset-x-6 bottom-[5px] h-[3px] overflow-hidden rounded-full bg-white/10">
      <div className="h-full rounded-full bg-white/80 transition-[width] duration-300 ease-linear" style={{ width: `${dur > 0 ? Math.min(100, (time / dur) * 100) : 0}%` }} />
    </div>
  );
}

export function Volume({ className = "" }: { className?: string }) {
  const volume = useSettings((s) => s.volume);
  const muted = useSettings((s) => s.muted);
  const set = useSettings((s) => s.set);
  const eff = muted ? 0 : volume;
  const Icon = eff === 0 ? VolumeX : eff < 0.5 ? Volume1 : Volume2;
  return (
    <div className={`flex items-center gap-1 ${className}`}>
      <button className="icon-btn text-white/70" aria-label={muted ? "Включить звук" : "Выключить звук"} onClick={() => set({ muted: !muted })}>
        <Icon size={19} />
      </button>
      <Slider className="w-full" label="Громкость" value={eff} onChange={(v) => set({ volume: v, muted: false })} />
    </div>
  );
}

export function LikeButton({ track, size = 22, className = "" }: { track: Track; size?: number; className?: string }) {
  const liked = useLib((s) => s.liked.includes(track.id));
  return (
    <motion.button
      whileTap={{ scale: 0.7 }}
      transition={{ type: "spring", stiffness: 600, damping: 14 }}
      className={`icon-btn ${liked ? "on" : "text-white/70"} ${className}`}
      aria-label={liked ? "Убрать из любимых" : "В любимые"}
      aria-pressed={liked}
      onClick={(e) => {
        e.stopPropagation();
        useLib.getState().upsert(track);
        const on = useLib.getState().toggleLike(track.id);
        toast(on ? "Добавлено в любимые" : "Убрано из любимых", on ? "ok" : "info");
      }}
    >
      <Heart size={size} fill={liked ? "currentColor" : "none"} />
    </motion.button>
  );
}
