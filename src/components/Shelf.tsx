import type { ReactNode } from "react";
import { Play } from "lucide-react";
import type { Track } from "../lib/types";
import { Cover } from "./Cover";
import { SectionTitle } from "./ui";
import { openTrackMenu } from "../lib/menus";

export function Shelf({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="fade-up">
      <SectionTitle action={action}>{title}</SectionTitle>
      <div className="no-scrollbar -mx-5 flex snap-x gap-4 overflow-x-auto px-5 pb-2 lg:-mx-2 lg:px-2">{children}</div>
    </section>
  );
}

export function TrackCard({ track, onPlay, active }: { track: Track; onPlay: () => void; active?: boolean }) {
  return (
    <div
      className="group w-[148px] shrink-0 snap-start text-left sm:w-[168px]"
      onContextMenu={(e) => {
        e.preventDefault();
        openTrackMenu(e.clientX, e.clientY, track);
      }}
    >
      <button className="block w-full text-left" onClick={onPlay} aria-label={`Играть: ${track.title}`}>
        <div className="relative transition-transform duration-500 [transition-timing-function:cubic-bezier(0.3,1.5,0.5,1)] group-hover:-translate-y-1 group-active:scale-95">
          <Cover track={track} px={240} className="aspect-square w-full shadow-[0_18px_40px_-16px_rgba(0,0,0,0.7)]" rounded="rounded-[22px]" />
          <span className="absolute bottom-2.5 right-2.5 flex h-11 w-11 translate-y-2 items-center justify-center rounded-full bg-white/95 text-black opacity-0 shadow-xl transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
            <Play size={19} fill="currentColor" strokeWidth={1.5} className="translate-x-[1px]" />
          </span>
        </div>
        <div className={`mt-2.5 truncate px-1 text-[14.5px] font-semibold tracking-[-0.01em] ${active ? "text-[var(--accent)]" : ""}`}>{track.title}</div>
        <div className="truncate px-1 text-[13px] text-white/50">{track.artist || "—"}</div>
      </button>
    </div>
  );
}
