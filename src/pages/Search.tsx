import { useEffect, useMemo, useRef, useState } from "react";
import { Clock, Disc3, Download, Link2, ListMusic, Music, Play, Search as SearchIcon, TriangleAlert, Video, X } from "lucide-react";
import { toast, useLib, useUI } from "../lib/store";
import { fetchMeta, parseInput, searchLists, searchTracks } from "../lib/providers";
import { playOne, playTracks, shufflePlay } from "../lib/engine";
import { nav } from "../lib/router";
import type { RemoteList, Track } from "../lib/types";
import { TrackList } from "../components/TrackList";
import { Cover } from "../components/Cover";
import { PageHeader, SectionTitle, Spinner } from "../components/ui";

type Kind = "songs" | "videos" | "albums" | "playlists";
const KINDS: { k: Kind; label: string; icon: typeof Music }[] = [
  { k: "songs", label: "Песни", icon: Music },
  { k: "videos", label: "Видео", icon: Video },
  { k: "albums", label: "Альбомы", icon: Disc3 },
  { k: "playlists", label: "Плейлисты", icon: ListMusic },
];
const GENRES = ["Поп", "Рок", "Хип-хоп", "Электроника", "Lo-fi", "Джаз", "Классика", "Русский рэп", "Инди", "Саундтреки", "Метал", "R&B"];

export function Search() {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<Kind>("songs");
  const [ids, setIds] = useState<string[]>([]);
  const [lists, setLists] = useState<RemoteList[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [done, setDone] = useState(false);
  const searches = useLib((s) => s.searches);
  const input = useRef<HTMLInputElement>(null);
  const reqId = useRef(0);

  const parsed = useMemo(() => parseInput(q), [q]);
  const isLink = !!(parsed.listId || parsed.videoId) && /youtu/i.test(q);

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
    const f = () => input.current?.focus();
    window.addEventListener("focus-search", f);
    return () => window.removeEventListener("focus-search", f);
  }, []);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2 || isLink) {
      setIds([]);
      setLists([]);
      setLoading(false);
      setError(false);
      setDone(false);
      return;
    }
    const my = ++reqId.current;
    setLoading(true);
    setError(false);
    const t = setTimeout(async () => {
      try {
        if (kind === "songs" || kind === "videos") {
          const r = await searchTracks(query, kind);
          if (my !== reqId.current) return;
          useLib.getState().upsert(r);
          setIds(r.map((x) => x.id));
          setLists([]);
        } else {
          const r = await searchLists(query, kind);
          if (my !== reqId.current) return;
          setLists(r);
          setIds([]);
        }
        useLib.getState().addSearch(query);
        setDone(true);
      } catch {
        if (my !== reqId.current) return;
        setError(true);
        setIds([]);
        setLists([]);
      } finally {
        if (my === reqId.current) setLoading(false);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [q, kind, isLink]);

  const playLink = async () => {
    if (!parsed.videoId) return;
    const id = parsed.videoId;
    let t: Track = useLib.getState().tracks[id];
    if (!t) {
      const m = await fetchMeta(id);
      t = { id, title: m?.title || "Трек " + id, artist: m?.artist || "", meta: m ? undefined : true };
      useLib.getState().upsert(t);
    }
    playOne(id);
    toast(`Играет: ${t.title}`, "ok");
  };

  return (
    <div className="page">
      <PageHeader title="Поиск" />
      <div className="sticky top-0 z-20 -mx-5 mb-5 bg-gradient-to-b from-[#050507]/90 via-[#050507]/75 to-transparent px-5 pb-6 pt-2 lg:-mx-2 lg:px-2">
        <div className="glass relative flex h-[58px] items-center gap-3 rounded-full pl-5 pr-2">
          {loading ? <Spinner size={20} /> : <SearchIcon size={20} className="text-white/55" />}
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Треки, артисты, альбомы или ссылка YouTube"
            className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-white/35"
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
          />
          {q && (
            <button className="icon-btn" aria-label="Очистить" onClick={() => (setQ(""), input.current?.focus())}>
              <X size={19} />
            </button>
          )}
        </div>
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
          {KINDS.map((k) => (
            <button key={k.k} className={`chip ${kind === k.k ? "on" : ""}`} onClick={() => setKind(k.k)}>
              <k.icon size={14} /> {k.label}
            </button>
          ))}
        </div>
      </div>

      {isLink && (
        <div className="glass fade-up mb-6 flex items-center gap-4 rounded-[28px] p-5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/12">
            <Link2 size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-bold">Ссылка распознана</div>
            <div className="text-[13.5px] text-white/55">{parsed.listId ? "Плейлист или альбом — можно импортировать в медиатеку" : "Отдельный трек — можно сразу включить"}</div>
          </div>
          {parsed.listId ? (
            <button className="btn btn-accent" onClick={() => useUI.getState().openModal({ type: "import", url: q })}>
              <Download size={17} /> Импорт
            </button>
          ) : (
            <button className="btn btn-accent" onClick={() => void playLink()}>
              <Play size={17} fill="currentColor" /> Слушать
            </button>
          )}
        </div>
      )}

      {!q.trim() && (
        <div className="space-y-9">
          {searches.length > 0 && (
            <section>
              <SectionTitle action={<button className="text-[13.5px] font-semibold text-[var(--accent)]" onClick={() => useLib.getState().clearSearches()}>Очистить</button>}>Недавние запросы</SectionTitle>
              <div className="flex flex-wrap gap-2">
                {searches.map((s) => (
                  <button key={s} className="chip !h-10" onClick={() => setQ(s)}>
                    <Clock size={14} className="text-white/45" /> {s}
                  </button>
                ))}
              </div>
            </section>
          )}
          <section>
            <SectionTitle>Жанры и настроения</SectionTitle>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {GENRES.map((g, i) => (
                <button
                  key={g}
                  onClick={() => setQ(g + " музыка")}
                  className="glass-thin relative h-[84px] overflow-hidden rounded-[22px] p-4 text-left text-[17px] font-bold tracking-[-0.02em] transition-transform duration-300 [transition-timing-function:cubic-bezier(0.3,1.6,0.5,1)] hover:scale-[1.03] active:scale-95"
                >
                  <span className="pointer-events-none absolute -bottom-6 -right-6 h-24 w-24 rounded-full opacity-60 blur-2xl" style={{ background: `hsl(${(i * 47 + 340) % 360} 85% 55%)` }} />
                  <span className="relative">{g}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {error && (
        <div className="glass rounded-[28px] p-6 text-center">
          <TriangleAlert className="mx-auto mb-3 text-amber-300" size={28} />
          <div className="text-[17px] font-bold">Источник данных не отвечает</div>
          <p className="mx-auto mt-1.5 max-w-md text-[14px] leading-relaxed text-white/55">Публичные серверы поиска сейчас недоступны. Подключите бесплатный ключ YouTube Data API — и поиск будет работать стабильно. Вставка ссылок YouTube работает всегда.</p>
          <button className="chip on mt-4" onClick={() => nav("/settings")}>
            Настроить источник
          </button>
        </div>
      )}

      {!error && !loading && done && q.trim().length >= 2 && ids.length === 0 && lists.length === 0 && !isLink && <div className="py-16 text-center text-white/45">Ничего не найдено по запросу «{q}»</div>}

      {ids.length > 0 && (
        <div className="fade-up">
          <div className="mb-3 flex items-center justify-between px-1">
            <SectionTitle>Результаты</SectionTitle>
            <div className="flex gap-2">
              <button className="chip" onClick={() => shufflePlay(ids)}>
                Вперемешку
              </button>
              <button className="chip on" onClick={() => playTracks(ids, 0)}>
                <Play size={13} fill="currentColor" /> Слушать
              </button>
            </div>
          </div>
          <TrackList ids={ids} numbered={false} />
        </div>
      )}

      {lists.length > 0 && (
        <div className="fade-up grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {lists.map((l) => (
            <button key={l.id} className="group text-left" onClick={() => useUI.getState().openModal({ type: "import", url: `https://music.youtube.com/playlist?list=${l.id}` })}>
              <div className="relative aspect-square overflow-hidden rounded-[22px] bg-white/10 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.7)] transition-transform duration-500 [transition-timing-function:cubic-bezier(0.3,1.5,0.5,1)] group-hover:-translate-y-1 group-active:scale-95">
                {l.art || l.thumb ? <img src={l.art ? `${l.art}=w400-h400-l90-rw` : l.thumb} alt="" loading="lazy" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : <Cover className="h-full w-full" />}
                <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="chip on">
                    <Download size={14} /> Открыть
                  </span>
                </span>
              </div>
              <div className="mt-2.5 truncate px-1 text-[14.5px] font-semibold">{l.name}</div>
              <div className="truncate px-1 text-[13px] text-white/50">
                {l.by}
                {l.count ? ` · ${l.count} тр.` : ""}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
