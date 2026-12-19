import { memo, useEffect, useRef, useState } from "react";
import { Heart, MoreHorizontal, Play, AlertCircle } from "lucide-react";
import type { Track } from "../lib/types";
import { useLib, usePlayer, useRT } from "../lib/store";
import { fmtTime } from "../lib/format";
import { playTracks, toggle } from "../lib/engine";
import { openTrackMenu } from "../lib/menus";
import { Cover, Eq } from "./Cover";

function ActiveEq() {
  const st = useRT((s) => s.state);
  return <Eq paused={st === "paused" || st === "idle"} />;
}

export const TrackRow = memo(function TrackRow({
  track,
  index,
  active,
  liked,
  onPlay,
  ctx,
  showArtist = true,
}: {
  track: Track;
  index?: number;
  active: boolean;
  liked: boolean;
  onPlay: () => void;
  ctx?: { playlistId?: string };
  showArtist?: boolean;
}) {
  return (
    <div
      className={`row group flex items-center gap-3 p-2 pr-1.5 ${active ? "active" : ""} ${track.bad ? "opacity-50" : ""}`}
      onContextMenu={(e) => {
        e.preventDefault();
        openTrackMenu(e.clientX, e.clientY, track, ctx);
      }}
    >
      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => (active ? toggle() : onPlay())} aria-label={`Играть: ${track.title}`}>
        {index != null && <span className="hidden w-6 shrink-0 text-center text-[13px] tabular-nums text-white/35 sm:block">{active ? "" : index + 1}</span>}
        <div className="relative">
          <Cover track={track} px={96} className="h-12 w-12" />
          <div className={`absolute inset-0 flex items-center justify-center rounded-xl bg-black/45 transition-opacity ${active ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
            {active ? <ActiveEq /> : <Play size={18} fill="currentColor" strokeWidth={1.5} />}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className={`truncate text-[15.5px] font-semibold tracking-[-0.01em] ${active ? "text-[var(--accent)]" : ""}`}>{track.title}</div>
          <div className="flex items-center gap-1.5 truncate text-[13.5px] text-white/55">
            {track.bad && <AlertCircle size={13} className="shrink-0 text-amber-300" />}
            <span className="truncate">{showArtist ? track.artist || "—" : ""}</span>
          </div>
        </div>
      </button>
      {liked && <Heart size={15} className="hidden shrink-0 fill-[var(--accent)] text-[var(--accent)] sm:block" />}
      <span className="hidden w-12 shrink-0 text-right text-[13px] tabular-nums text-white/45 sm:block">{track.dur ? fmtTime(track.dur) : ""}</span>
      <button
        className="icon-btn shrink-0 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100"
        aria-label="Ещё"
        onClick={(e) => {
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          openTrackMenu(r.right, r.bottom, track, ctx, r);
        }}
      >
        <MoreHorizontal size={20} />
      </button>
    </div>
  );
});

/** Incrementally rendered list – handles playlists with thousands of tracks smoothly. */
export function TrackList({
  ids,
  playlistId,
  numbered = true,
  onPlayIndex,
}: {
  ids: string[];
  playlistId?: string;
  numbered?: boolean;
  onPlayIndex?: (i: number) => void;
}) {
  const tracks = useLib((s) => s.tracks);
  const liked = useLib((s) => s.liked);
  const current = usePlayer((s) => s.queue[s.index]);
  const [limit, setLimit] = useState(60);
  const sentinel = useRef<HTMLDivElement>(null);
  const likedSet = new Set(liked);

  useEffect(() => setLimit(60), [ids.length === 0 ? 0 : ids[0], playlistId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = sentinel.current;
    if (!el || limit >= ids.length) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) setLimit((l) => l + 80);
      },
      { rootMargin: "600px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [limit, ids.length]);

  const ctx = playlistId ? { playlistId } : undefined;
  return (
    <div className="flex flex-col">
      {ids.slice(0, limit).map((id, i) => {
        const t = tracks[id];
        if (!t) return null;
        return (
          <TrackRow
            key={id + ":" + i}
            track={t}
            index={numbered ? i : undefined}
            active={current === id}
            liked={likedSet.has(id)}
            ctx={ctx}
            onPlay={() => (onPlayIndex ? onPlayIndex(i) : playTracks(ids, i))}
          />
        );
      })}
      {limit < ids.length && <div ref={sentinel} className="h-10" />}
    </div>
  );
}
