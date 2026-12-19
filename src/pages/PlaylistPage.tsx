import { useMemo, useState } from "react";
import { ArrowLeft, Clock, Download, Heart, ListEnd, ListPlus, MoreHorizontal, Pencil, Play, RefreshCw, Search, Shuffle, Trash2 } from "lucide-react";
import { toast, useLib, useUI, type MenuEntry } from "../lib/store";
import { enqueueEnd, playTracks, shufflePlay } from "../lib/engine";
import { back, nav } from "../lib/router";
import { fmtDur, timeAgo, tracksWord } from "../lib/format";
import { fetchPlaylist, SourceError } from "../lib/providers";
import { PlaylistCover } from "../components/Cover";
import { TrackList } from "../components/TrackList";
import { Spinner, EmptyState } from "../components/ui";

export function PlaylistPage({ id }: { id: string }) {
  const playlists = useLib((s) => s.playlists);
  const liked = useLib((s) => s.liked);
  const recent = useLib((s) => s.recent);
  const tracks = useLib((s) => s.tracks);
  const [filter, setFilter] = useState("");
  const [syncing, setSyncing] = useState(false);

  const pl = playlists.find((p) => p.id === id);
  const kind = id === "liked" ? "liked" : id === "history" ? "history" : "playlist";

  const allIds = useMemo(() => {
    if (kind === "liked") return liked;
    if (kind === "history") {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const r of recent) if (!seen.has(r.id) && (seen.add(r.id), true)) out.push(r.id);
      return out.slice(0, 300);
    }
    return pl?.ids || [];
  }, [kind, liked, recent, pl]);

  const ids = useMemo(() => {
    const f = filter.trim().toLowerCase();
    if (!f) return allIds;
    return allIds.filter((i) => {
      const t = tracks[i];
      return t && (t.title.toLowerCase().includes(f) || t.artist.toLowerCase().includes(f));
    });
  }, [allIds, filter, tracks]);

  if (kind === "playlist" && !pl) {
    return (
      <div className="page pt-10">
        <EmptyState icon={<ListPlus size={30} />} title="Плейлист не найден" text="Возможно, он был удалён.">
          <button className="btn btn-accent" onClick={() => nav("/library")}>
            В медиатеку
          </button>
        </EmptyState>
      </div>
    );
  }

  const name = kind === "liked" ? "Любимые треки" : kind === "history" ? "История" : pl!.name;
  const total = allIds.reduce((a, i) => a + (tracks[i]?.dur || 0), 0);

  const sync = async () => {
    if (!pl?.listId || syncing) return;
    setSyncing(true);
    try {
      const r = await fetchPlaylist(pl.listId);
      useLib.getState().upsert(r.tracks);
      const n = useLib.getState().addToPlaylist(pl.id, r.tracks.map((t) => t.id));
      useLib.getState().markSynced(pl.id);
      toast(n ? `Синхронизировано: +${tracksWord(n)}` : "Плейлист уже актуален", "ok");
    } catch (e) {
      toast(e instanceof SourceError && e.code === "private" ? "Плейлист стал приватным или пуст" : "Не удалось синхронизировать — источники недоступны", "warn");
    } finally {
      setSyncing(false);
    }
  };

  const menu = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const items: MenuEntry[] = [
      { label: "В конец очереди", icon: ListEnd, onClick: () => (enqueueEnd(allIds), toast("Плейлист добавлен в очередь", "ok")) },
    ];
    if (kind === "playlist" && pl) {
      items.push(
        { label: "Переименовать", icon: Pencil, onClick: () => useUI.getState().openModal({ type: "name", mode: "rename", id: pl.id, value: pl.name }) },
        {
          label: "Скопировать ссылки на треки",
          icon: Download,
          onClick: () => navigator.clipboard.writeText(allIds.map((i) => `https://music.youtube.com/watch?v=${i}`).join("\n")).then(() => toast("Ссылки скопированы", "ok"), () => toast("Не удалось скопировать", "warn")),
        },
        "sep",
        {
          label: "Удалить плейлист",
          icon: Trash2,
          danger: true,
          onClick: () =>
            useUI.getState().openModal({
              type: "confirm",
              title: "Удалить плейлист?",
              text: `«${pl.name}» будет удалён. Треки останутся в каталоге, статистика не изменится.`,
              label: "Удалить",
              danger: true,
              onConfirm: () => {
                useLib.getState().deletePlaylist(pl.id);
                nav("/library");
                toast("Плейлист удалён");
              },
            }),
        }
      );
    }
    if (kind === "history") items.push("sep", { label: "Очистить историю", icon: Trash2, danger: true, onClick: () => (useLib.getState().clearRecent(), toast("История очищена")) });
    useUI.getState().openMenu({ x: r.right, y: r.bottom, items, anchor: r });
  };

  return (
    <div className="page">
      <button className="chip glass-thin mb-4 !h-10" onClick={() => back("/library")}>
        <ArrowLeft size={16} /> Назад
      </button>

      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:gap-8">
        {kind === "liked" ? (
          <div className="flex aspect-square w-[200px] shrink-0 items-center justify-center rounded-[32px] bg-gradient-to-br from-pink-400 via-rose-500 to-red-800 shadow-[0_30px_60px_-20px_rgba(244,63,94,0.7)] sm:w-[232px]">
            <Heart size={84} fill="white" strokeWidth={0} />
          </div>
        ) : kind === "history" ? (
          <div className="glass flex aspect-square w-[200px] shrink-0 items-center justify-center rounded-[32px] sm:w-[232px]">
            <Clock size={80} strokeWidth={1.3} />
          </div>
        ) : (
          <PlaylistCover ids={allIds} px={480} className="aspect-square w-[200px] shrink-0 shadow-[0_30px_60px_-20px_rgba(0,0,0,0.8)] sm:w-[232px]" rounded="rounded-[32px]" />
        )}
        <div className="min-w-0">
          <div className="text-[12.5px] font-semibold uppercase tracking-[0.14em] text-white/45">{kind === "playlist" ? (pl?.listId ? "Импортированный плейлист" : "Плейлист") : kind === "liked" ? "Автоматически" : "Недавнее"}</div>
          <h1 className="title-xl mt-1 break-words text-grad">{name}</h1>
          <p className="mt-2 text-[14.5px] text-white/55">
            {tracksWord(allIds.length)}
            {total > 0 && ` · ${fmtDur(total)}`}
            {pl?.syncedAt && ` · синхронизирован ${timeAgo(pl.syncedAt)}`}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button className="btn btn-accent !h-12 !px-7" disabled={!allIds.length} onClick={() => playTracks(ids.length ? ids : allIds, 0, { shuffle: false })}>
              <Play size={19} fill="currentColor" strokeWidth={1.5} /> Слушать
            </button>
            <button className="btn glass-thin !h-12" disabled={!allIds.length} onClick={() => shufflePlay(ids.length ? ids : allIds)}>
              <Shuffle size={18} /> Вперемешку
            </button>
            {pl?.listId && (
              <button className="btn glass-thin !h-12 !w-12 !px-0" aria-label="Синхронизировать с YouTube Music" title="Синхронизировать с YouTube Music" onClick={() => void sync()}>
                {syncing ? <Spinner size={18} /> : <RefreshCw size={18} />}
              </button>
            )}
            <button className="btn glass-thin !h-12 !w-12 !px-0" aria-label="Ещё" onClick={menu}>
              <MoreHorizontal size={20} />
            </button>
          </div>
        </div>
      </div>

      {allIds.length > 8 && (
        <div className="glass-thin relative mt-8 flex h-12 items-center gap-3 rounded-full px-4">
          <Search size={18} className="text-white/45" />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={`Искать в «${name}»`} className="h-full flex-1 bg-transparent text-[15.5px] outline-none placeholder:text-white/35" />
        </div>
      )}

      <div className="mt-5">
        {allIds.length === 0 ? (
          <EmptyState
            icon={kind === "liked" ? <Heart size={30} /> : <ListPlus size={30} />}
            title={kind === "liked" ? "Пока пусто" : kind === "history" ? "История пуста" : "В плейлисте нет треков"}
            text={kind === "liked" ? "Нажмите на сердечко у трека — и он появится здесь." : "Найдите треки в поиске и добавьте их через меню «⋯»."}
          >
            <button className="btn btn-accent" onClick={() => nav("/search")}>
              Перейти к поиску
            </button>
          </EmptyState>
        ) : ids.length === 0 ? (
          <div className="py-12 text-center text-white/45">Ничего не найдено</div>
        ) : (
          <TrackList ids={ids} playlistId={kind === "playlist" ? pl!.id : id} />
        )}
      </div>
    </div>
  );
}
