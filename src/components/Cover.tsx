import { memo, useEffect, useMemo, useState } from "react";
import { Music2 } from "lucide-react";
import type { Track } from "../lib/types";
import { hueOf } from "../lib/format";
import { useLib } from "../lib/store";

function urlsFor(t: Pick<Track, "id" | "art">, px: number): string[] {
  const list: string[] = [];
  if (t.art) {
    const s = px <= 120 ? 120 : px <= 240 ? 240 : px <= 480 ? 480 : 800;
    list.push(`${t.art}=w${s}-h${s}-l90-rw`);
  }
  const b = `https://i.ytimg.com/vi/${t.id}/`;
  if (px <= 140) list.push(b + "mqdefault.jpg");
  else if (px <= 320) list.push(b + "hqdefault.jpg", b + "mqdefault.jpg");
  else list.push(b + "maxresdefault.jpg", b + "hqdefault.jpg", b + "mqdefault.jpg");
  return list;
}

function Img({ track, px }: { track: Pick<Track, "id" | "art">; px: number }) {
  const urls = useMemo(() => urlsFor(track, px), [track.id, track.art, px]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [urls]);
  if (i >= urls.length) return null;
  return (
    <img
      src={urls[i]}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setI((n) => n + 1)}
      onLoad={(e) => {
        // YouTube serves a 120×90 grey placeholder for missing maxres thumbnails
        if (e.currentTarget.naturalWidth <= 120 && px > 140 && i < urls.length - 1) setI((n) => n + 1);
      }}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

export const Cover = memo(function Cover({ track, px = 96, className = "", rounded = "rounded-xl" }: { track?: Pick<Track, "id" | "art">; px?: number; className?: string; rounded?: string }) {
  const h = hueOf(track?.id || "x");
  return (
    <div
      className={`relative shrink-0 overflow-hidden ${rounded} ${className}`}
      style={{ background: `linear-gradient(135deg, hsl(${h} 55% 38%), hsl(${(h + 50) % 360} 60% 20%))` }}
    >
      <Music2 className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/30" size={Math.max(14, Math.min(40, px / 3))} />
      {track && <Img key={track.id} track={track} px={px} />}
      <div className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]" />
    </div>
  );
});

export function PlaylistCover({ ids, className = "", px = 240, rounded = "rounded-2xl" }: { ids: string[]; className?: string; px?: number; rounded?: string }) {
  const tracks = useLib((s) => s.tracks);
  const first = ids.slice(0, 4).map((id) => tracks[id]).filter(Boolean);
  if (first.length < 4) return <Cover track={first[0]} px={px} className={className} rounded={rounded} />;
  return (
    <div className={`relative grid shrink-0 grid-cols-2 grid-rows-2 gap-px overflow-hidden bg-black/40 ${rounded} ${className}`}>
      {first.map((t) => (
        <Cover key={t.id} track={t} px={px / 2} rounded="rounded-none" className="h-full w-full" />
      ))}
      <div className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]" />
    </div>
  );
}

export function Eq({ paused }: { paused?: boolean }) {
  return (
    <span className={`eq ${paused ? "paused" : ""}`}>
      <span />
      <span />
      <span />
    </span>
  );
}
