import { useMemo } from "react";
import { BarChart3, Download, Flame, Heart, Play, Search, Sparkles, TriangleAlert } from "lucide-react";
import { useLib, usePlayer, useRT, useStats, useUI } from "../lib/store";
import { artistRadio, playTracks, shufflePlay } from "../lib/engine";
import { dayKey, fmtDur, greeting, primaryArtist, tracksWord } from "../lib/format";
import { summarize, streaks } from "../lib/statsCalc";
import { nav } from "../lib/router";
import { Cover, PlaylistCover } from "../components/Cover";
import { PageHeader, SectionTitle } from "../components/ui";
import { Shelf, TrackCard } from "../components/Shelf";
import { Ring } from "../components/Charts";
import { useSettings } from "../lib/store";

function timeWord() {
  const h = new Date().getHours();
  return h < 5 ? "ночной" : h < 12 ? "утренний" : h < 18 ? "дневной" : "вечерний";
}

export function Home() {
  const playlists = useLib((s) => s.playlists);
  const liked = useLib((s) => s.liked);
  const recent = useLib((s) => s.recent);
  const tracks = useLib((s) => s.tracks);
  const st = useStats();
  const source = useRT((s) => s.source);
  const goal = useSettings((s) => s.dailyGoal);
  const current = usePlayer((s) => s.queue[s.index]);
  const openModal = useUI((s) => s.openModal);

  const todaySec = st.days[dayKey()]?.[0] || 0;
  const streak = useMemo(() => streaks(st).current, [st.days]); // eslint-disable-line react-hooks/exhaustive-deps

  const recentIds = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const r of recent) {
      if (!seen.has(r.id) && tracks[r.id]) {
        seen.add(r.id);
        out.push(r.id);
      }
      if (out.length >= 16) break;
    }
    return out;
  }, [recent, tracks]);

  const mix = useMemo(() => {
    const h = new Date().getHours();
    const cnt = new Map<string, number>();
    for (const r of recent) {
      const rh = new Date(r.ts).getHours();
      const d = Math.min(Math.abs(rh - h), 24 - Math.abs(rh - h));
      if (d <= 2) cnt.set(r.id, (cnt.get(r.id) || 0) + 1);
    }
    return Array.from(cnt.entries())
      .sort((a, b) => b[1] - a[1])
      .map((x) => x[0])
      .filter((id) => tracks[id])
      .slice(0, 30);
  }, [recent, tracks]);

  const forgotten = useMemo(() => {
    const limit = Date.now() - 14 * 864e5;
    return liked.filter((id) => tracks[id] && (st.tracks[id]?.l ?? 0) < limit).slice(0, 14);
  }, [liked, tracks, st.tracks]);

  const artists = useMemo(() => summarize(st, "all").topArtists.slice(0, 10), [st.tracks]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasAnything = playlists.length > 0 || liked.length > 0 || recent.length > 0;
  const pct = Math.min(1, todaySec / (goal * 60));

  return (
    <div className="page space-y-9">
      <PageHeader title={greeting()} subtitle={todaySec > 0 ? `Сегодня вы слушали ${fmtDur(todaySec)}` : "Что послушаем сегодня?"} />

      {source.kind === "none" && (
        <div className="glass flex items-start gap-4 rounded-[28px] p-5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-300/15 text-amber-300">
            <TriangleAlert size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-bold">Поиск и импорт по ссылке сейчас недоступны</div>
            <p className="mt-1 text-[14px] leading-relaxed text-white/60">Публичные серверы не отвечают. Подключите бесплатный ключ YouTube Data API в настройках — это занимает минуту. Импорт через «Скрипт / файл» и воспроизведение сохранённых треков работают без серверов.</p>
            <button className="chip on mt-3" onClick={() => nav("/settings")}>
              Открыть настройки
            </button>
          </div>
        </div>
      )}

      <button onClick={() => nav("/stats")} className="glass group relative block w-full overflow-hidden rounded-[32px] p-5 text-left sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full opacity-40 blur-3xl" style={{ background: "var(--accent)" }} />
        <div className="relative flex items-center gap-5 sm:gap-7">
          <Ring value={pct} size={92} stroke={10}>
            <span className="text-[18px] font-bold tabular-nums">{Math.round(pct * 100)}%</span>
          </Ring>
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-semibold uppercase tracking-[0.12em] text-white/45">Цель дня</div>
            <div className="mt-0.5 text-[26px] font-bold leading-tight tracking-[-0.03em] sm:text-[30px]">{todaySec > 0 ? fmtDur(todaySec) : "0 мин"}</div>
            <div className="text-[14px] text-white/55">из {goal} мин · {st.plays > 0 ? `${st.plays} прослушиваний всего` : "начните слушать — и появится статистика"}</div>
          </div>
          <div className="hidden flex-col items-end gap-2 sm:flex">
            {streak > 0 && (
              <span className="chip !bg-orange-400/15 !text-orange-200">
                <Flame size={15} /> {streak} {streak === 1 ? "день" : streak < 5 ? "дня" : "дней"} подряд
              </span>
            )}
            <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-white/55 transition-colors group-hover:text-white">
              <BarChart3 size={16} /> Вся статистика
            </span>
          </div>
        </div>
      </button>

      {!hasAnything && (
        <div className="glass relative overflow-hidden rounded-[36px] p-7 sm:p-10">
          <div className="pointer-events-none absolute -left-10 -top-10 h-72 w-72 rounded-full opacity-30 blur-3xl" style={{ background: "var(--c2)" }} />
          <div className="relative max-w-xl">
            <h2 className="text-[30px] font-bold leading-[1.1] tracking-[-0.035em] sm:text-[38px]">Ваша музыка из YouTube Music — в новом свете</h2>
            <p className="mt-3 text-[16px] leading-relaxed text-white/60">Импортируйте плейлисты по ссылке, найдите любимые треки и слушайте с плавными переходами. Статистика прослушивания копится автоматически.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button className="btn btn-accent !h-12" onClick={() => openModal({ type: "import" })}>
                <Download size={18} /> Импортировать плейлист
              </button>
              <button className="btn glass-thin !h-12" onClick={() => nav("/search")}>
                <Search size={18} /> Найти музыку
              </button>
            </div>
          </div>
        </div>
      )}

      {(playlists.length > 0 || liked.length > 0) && (
        <section className="fade-up">
          <SectionTitle>Быстрый доступ</SectionTitle>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="glass-thin group flex items-center gap-3.5 rounded-[22px] p-2.5 pr-3 transition-colors hover:bg-white/[0.11]">
              <button className="flex min-w-0 flex-1 items-center gap-3.5 text-left" onClick={() => nav("/liked")}>
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] bg-gradient-to-br from-pink-400 to-rose-700 shadow-lg">
                  <Heart size={24} fill="white" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[15.5px] font-semibold">Любимые треки</span>
                  <span className="block text-[13px] text-white/50">{tracksWord(liked.length)}</span>
                </span>
              </button>
              {liked.length > 0 && (
                <button className="icon-btn !h-11 !w-11 bg-white text-black opacity-0 transition-opacity group-hover:opacity-100" aria-label="Слушать любимые" onClick={() => shufflePlay(liked)}>
                  <Play size={18} fill="currentColor" strokeWidth={1.5} />
                </button>
              )}
            </div>
            {playlists.slice(0, 5).map((p) => (
              <div key={p.id} className="glass-thin group flex items-center gap-3.5 rounded-[22px] p-2.5 pr-3 transition-colors hover:bg-white/[0.11]">
                <button className="flex min-w-0 flex-1 items-center gap-3.5 text-left" onClick={() => nav(`/playlist/${p.id}`)}>
                  <PlaylistCover ids={p.ids} px={120} className="h-14 w-14" rounded="rounded-[16px]" />
                  <span className="min-w-0">
                    <span className="block truncate text-[15.5px] font-semibold">{p.name}</span>
                    <span className="block text-[13px] text-white/50">{tracksWord(p.ids.length)}</span>
                  </span>
                </button>
                {p.ids.length > 0 && (
                  <button className="icon-btn !h-11 !w-11 bg-white text-black opacity-0 transition-opacity group-hover:opacity-100" aria-label={`Слушать ${p.name}`} onClick={() => playTracks(p.ids, 0)}>
                    <Play size={18} fill="currentColor" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {mix.length >= 4 && (
        <section className="fade-up">
          <div className="glass relative flex items-center gap-5 overflow-hidden rounded-[32px] p-5 sm:p-6">
            <div className="pointer-events-none absolute inset-0 opacity-40" style={{ background: "linear-gradient(110deg, var(--c1), transparent 60%)" }} />
            <div className="relative flex -space-x-8">
              {mix.slice(0, 3).map((id) => (
                <Cover key={id} track={tracks[id]} px={200} className="h-[84px] w-[84px] ring-2 ring-black/30 sm:h-24 sm:w-24" rounded="rounded-[22px]" />
              )).reverse()}
            </div>
            <div className="relative min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold uppercase tracking-[0.12em] text-white/55">
                <Sparkles size={14} /> Автоподборка
              </div>
              <div className="mt-0.5 truncate text-[22px] font-bold tracking-[-0.025em] sm:text-[26px]">Ваш {timeWord()} микс</div>
              <div className="text-[13.5px] text-white/55">То, что вы обычно слушаете в это время · {tracksWord(mix.length)}</div>
            </div>
            <button className="btn btn-accent relative hidden !h-12 sm:inline-flex" onClick={() => shufflePlay(mix)}>
              <Play size={18} fill="currentColor" strokeWidth={1.5} /> Запустить
            </button>
            <button className="icon-btn relative !h-12 !w-12 bg-white text-black sm:hidden" aria-label="Запустить микс" onClick={() => shufflePlay(mix)}>
              <Play size={20} fill="currentColor" strokeWidth={1.5} />
            </button>
          </div>
        </section>
      )}

      {recentIds.length > 0 && (
        <Shelf title="Недавно слушали">
          {recentIds.map((id) => (
            <TrackCard key={id} track={tracks[id]} active={current === id} onPlay={() => playTracks(recentIds, recentIds.indexOf(id))} />
          ))}
        </Shelf>
      )}

      {artists.length >= 2 && (
        <Shelf title="Ваши артисты">
          {artists.map((a) => (
            <button key={a.name} className="group w-[112px] shrink-0 snap-start text-center sm:w-[128px]" onClick={() => void artistRadio(primaryArtist(a.name))}>
              <div className="relative mx-auto transition-transform duration-500 [transition-timing-function:cubic-bezier(0.3,1.5,0.5,1)] group-hover:scale-105 group-active:scale-95">
                <Cover track={tracks[a.topId]} px={240} className="aspect-square w-full shadow-[0_16px_36px_-14px_rgba(0,0,0,0.7)]" rounded="rounded-full" />
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                  <Play size={26} fill="white" strokeWidth={1.5} />
                </span>
              </div>
              <div className="mt-2.5 truncate text-[14px] font-semibold">{a.name}</div>
              <div className="text-[12.5px] text-white/45">{fmtDur(a.s, true)}</div>
            </button>
          ))}
        </Shelf>
      )}

      {forgotten.length >= 3 && (
        <Shelf
          title="Давно не слушали"
          action={
            <button className="chip" onClick={() => shufflePlay(forgotten)}>
              <Play size={13} fill="currentColor" /> Всё подряд
            </button>
          }
        >
          {forgotten.map((id) => (
            <TrackCard key={id} track={tracks[id]} active={current === id} onPlay={() => playTracks(forgotten, forgotten.indexOf(id))} />
          ))}
        </Shelf>
      )}
    </div>
  );
}
