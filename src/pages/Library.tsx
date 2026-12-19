import { Clock, Download, Heart, ListPlus, Play, Plus } from "lucide-react";
import { useLib, useUI } from "../lib/store";
import { playTracks } from "../lib/engine";
import { nav } from "../lib/router";
import { fmtDur, tracksWord } from "../lib/format";
import { PlaylistCover } from "../components/Cover";
import { EmptyState, PageHeader } from "../components/ui";

export function Library() {
  const playlists = useLib((s) => s.playlists);
  const liked = useLib((s) => s.liked);
  const recent = useLib((s) => s.recent);
  const tracks = useLib((s) => s.tracks);
  const openModal = useUI((s) => s.openModal);

  return (
    <div className="page">
      <PageHeader
        title="Медиатека"
        subtitle={`${playlists.length} плейлистов · ${tracksWord(Object.keys(tracks).length)} в каталоге`}
        actions={
          <>
            <button className="btn glass-thin !h-11 !px-3.5 sm:!px-5" onClick={() => openModal({ type: "name", mode: "create" })} aria-label="Новый плейлист">
              <Plus size={18} /> <span className="hidden sm:inline">Новый</span>
            </button>
            <button className="btn btn-accent !h-11 !px-3.5 sm:!px-5" onClick={() => openModal({ type: "import" })} aria-label="Импорт">
              <Download size={18} /> <span className="hidden sm:inline">Импорт</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        <button className="group text-left" onClick={() => nav("/liked")}>
          <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-[24px] bg-gradient-to-br from-pink-400 via-rose-500 to-red-800 shadow-[0_18px_40px_-16px_rgba(244,63,94,0.7)] transition-transform duration-500 [transition-timing-function:cubic-bezier(0.3,1.5,0.5,1)] group-hover:-translate-y-1 group-active:scale-95">
            <Heart size={64} fill="white" strokeWidth={0} className="drop-shadow-lg" />
            <div className="pointer-events-none absolute inset-0 rounded-[24px] shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)]" />
          </div>
          <div className="mt-2.5 px-1 text-[15px] font-semibold">Любимые треки</div>
          <div className="px-1 text-[13px] text-white/50">{tracksWord(liked.length)}</div>
        </button>
        <button className="group text-left" onClick={() => nav("/history")}>
          <div className="glass relative flex aspect-square items-center justify-center rounded-[24px] transition-transform duration-500 [transition-timing-function:cubic-bezier(0.3,1.5,0.5,1)] group-hover:-translate-y-1 group-active:scale-95">
            <Clock size={60} strokeWidth={1.4} className="text-white/80" />
          </div>
          <div className="mt-2.5 px-1 text-[15px] font-semibold">История</div>
          <div className="px-1 text-[13px] text-white/50">{recent.length} прослушиваний</div>
        </button>
        {playlists.map((p) => {
          const dur = p.ids.reduce((a, id) => a + (tracks[id]?.dur || 0), 0);
          return (
            <div key={p.id} className="group text-left">
              <div className="relative transition-transform duration-500 [transition-timing-function:cubic-bezier(0.3,1.5,0.5,1)] group-hover:-translate-y-1 group-active:scale-95">
                <button className="block w-full" onClick={() => nav(`/playlist/${p.id}`)} aria-label={p.name}>
                  <PlaylistCover ids={p.ids} px={400} className="aspect-square w-full shadow-[0_18px_40px_-16px_rgba(0,0,0,0.7)]" rounded="rounded-[24px]" />
                </button>
                {p.ids.length > 0 && (
                  <button
                    className="absolute bottom-3 right-3 flex h-11 w-11 translate-y-2 items-center justify-center rounded-full bg-white text-black opacity-0 shadow-xl transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 max-sm:hidden"
                    aria-label={`Слушать ${p.name}`}
                    onClick={() => playTracks(p.ids, 0)}
                  >
                    <Play size={19} fill="currentColor" strokeWidth={1.5} className="translate-x-[1px]" />
                  </button>
                )}
              </div>
              <button className="block w-full text-left" onClick={() => nav(`/playlist/${p.id}`)}>
                <div className="mt-2.5 truncate px-1 text-[15px] font-semibold">{p.name}</div>
                <div className="px-1 text-[13px] text-white/50">
                  {tracksWord(p.ids.length)}
                  {dur > 0 ? ` · ${fmtDur(dur, true)}` : ""}
                </div>
              </button>
            </div>
          );
        })}
      </div>

      {playlists.length === 0 && (
        <div className="mt-10">
          <EmptyState icon={<ListPlus size={30} />} title="Плейлистов пока нет" text="Импортируйте свои плейлисты из YouTube Music по ссылке или создайте новый и добавляйте в него треки из поиска.">
            <button className="btn btn-accent" onClick={() => openModal({ type: "import" })}>
              <Download size={18} /> Импортировать
            </button>
            <button className="btn glass-thin" onClick={() => openModal({ type: "name", mode: "create" })}>
              <Plus size={18} /> Создать
            </button>
          </EmptyState>
        </div>
      )}
    </div>
  );
}
