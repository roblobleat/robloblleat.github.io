import { useMemo, useState, type ReactNode } from "react";
import { Calendar, CalendarCheck, Clock, Crown, Disc3, Film, Flame, Moon, Music, Plane, Play, Sun, Sunrise, Sunset, TrendingUp, Users } from "lucide-react";
import { useLib, useSettings, useStats } from "../lib/store";
import { artistRadio, playTracks } from "../lib/engine";
import { dayKey, fmtDur, plural, primaryArtist } from "../lib/format";
import { bestDay, heatmap, listenerType, streaks, summarize, type Range } from "../lib/statsCalc";
import { BarChart, Heatmap, HourChart, Ring, useCountUp, WeekdayBars } from "../components/Charts";
import { Cover } from "../components/Cover";
import { PageHeader, Segmented } from "../components/ui";

const RANGE_LABEL: Record<Range, string> = { week: "за 7 дней", month: "за 30 дней", year: "за год", all: "за всё время" };

function Card({ title, icon, right, children, className = "" }: { title?: string; icon?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`glass fade-up rounded-[32px] p-5 sm:p-6 ${className}`}>
      {title && (
        <div className="mb-5 flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2.5 text-[17px] font-bold tracking-[-0.02em]">
            {icon && <span className="flex h-8 w-8 items-center justify-center rounded-[11px] bg-white/10 text-white/85">{icon}</span>}
            {title}
          </h3>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

function Kpi({ icon, label, value, sub }: { icon: ReactNode; label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="glass-thin fade-up rounded-[26px] p-4 sm:p-5">
      <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-[var(--accent)]">{icon}</div>
      <div className="text-[26px] font-bold leading-none tracking-[-0.035em] tabular-nums sm:text-[30px]">{value}</div>
      <div className="mt-1.5 text-[13px] font-medium text-white/55">{label}</div>
      {sub && <div className="mt-0.5 text-[12px] text-white/35">{sub}</div>}
    </div>
  );
}

function BigTime({ seconds }: { seconds: number }) {
  const v = useCountUp(seconds);
  const s = Math.floor(v);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const unit = "ml-1.5 mr-3 text-[0.38em] font-semibold tracking-normal text-white/50";
  return (
    <div className="flex flex-wrap items-baseline text-[64px] font-extrabold leading-[0.95] tracking-[-0.05em] tabular-nums sm:text-[96px]">
      {h > 0 && (
        <>
          <span className="text-grad">{h}</span>
          <span className={unit}>ч</span>
        </>
      )}
      {(h > 0 || m > 0) && (
        <>
          <span className="text-grad">{m}</span>
          <span className={unit}>мин</span>
        </>
      )}
      {h === 0 && (
        <>
          <span className="text-grad">{r}</span>
          <span className={unit}>сек</span>
        </>
      )}
    </div>
  );
}

export function Stats() {
  const st = useStats();
  const tracks = useLib((s) => s.tracks);
  const goal = useSettings((s) => s.dailyGoal);
  const [range, setRange] = useState<Range>("week");

  const sum = useMemo(() => summarize(st, range), [st, range]);
  const streak = useMemo(() => streaks(st), [st.days]); // eslint-disable-line react-hooks/exhaustive-deps
  const cols = useMemo(() => heatmap(st), [st.days]); // eslint-disable-line react-hooks/exhaustive-deps
  const best = useMemo(() => bestDay(st), [st.days]); // eslint-disable-line react-hooks/exhaustive-deps
  const type = useMemo(() => listenerType(sum.hours), [sum.hours]);

  const todaySec = st.days[dayKey()]?.[0] || 0;
  const goalPct = todaySec / (goal * 60);
  const empty = st.total < 5;

  const topTrackIds = sum.topTracks.filter((t) => tracks[t.id]).map((t) => t.id);
  const topT = sum.topTracks.find((t) => tracks[t.id]);
  const topA = sum.topArtists[0];
  const maxP = Math.max(1, ...sum.topTracks.map((t) => t.p || 1));
  const maxA = Math.max(1, ...sum.topArtists.map((a) => a.s));

  const TypeIcon = type?.id === "night" ? Moon : type?.id === "morning" ? Sunrise : type?.id === "day" ? Sun : Sunset;
  const facts = [
    { icon: Film, n: sum.seconds / 7200, text: (n: number) => `${plural(Math.floor(n), ["фильм", "фильма", "фильмов"])} длиной по 2 часа`, min: 1 },
    { icon: Plane, n: sum.seconds / (9.5 * 3600), text: (n: number) => `${plural(Math.floor(n), ["перелёт", "перелёта", "перелётов"])} Москва — Нью-Йорк`, min: 1 },
    { icon: Disc3, n: sum.seconds / 2700, text: (n: number) => `${plural(Math.floor(n), ["альбом", "альбома", "альбомов"])} по 45 минут`, min: 2 },
  ].filter((f) => f.n >= f.min);

  return (
    <div className="page space-y-5">
      <PageHeader
        title="Статистика"
        subtitle="Ваша музыка в цифрах"
        actions={<Segmented id="range" value={range} onChange={setRange} options={[{ value: "week", label: "7 дн" }, { value: "month", label: "30 дн" }, { value: "year", label: "Год" }, { value: "all", label: "Всё" }]} className="hidden sm:inline-flex" />}
      />
      <div className="sm:hidden">
        <Segmented id="range-m" className="flex w-full" value={range} onChange={setRange} options={[{ value: "week", label: "7 дней" }, { value: "month", label: "30 дней" }, { value: "year", label: "Год" }, { value: "all", label: "Всё" }]} />
      </div>

      {/* hero */}
      <section className="glass fade-up relative overflow-hidden rounded-[40px] p-6 sm:p-9">
        <div className="pointer-events-none absolute -right-24 -top-28 h-[420px] w-[420px] rounded-full opacity-45 blur-[90px]" style={{ background: "var(--c1)" }} />
        <div className="pointer-events-none absolute -bottom-32 left-1/4 h-[320px] w-[320px] rounded-full opacity-30 blur-[90px]" style={{ background: "var(--c2)" }} />
        <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.14em] text-white/50">
              <Clock size={15} /> Время прослушивания · {RANGE_LABEL[range]}
            </div>
            <BigTime seconds={sum.seconds} />
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="chip !h-9">
                <Play size={13} fill="currentColor" /> {sum.plays} {plural(sum.plays, ["прослушивание", "прослушивания", "прослушиваний"])}
              </span>
              <span className="chip !h-9">
                <Music size={14} /> {sum.unique} {plural(sum.unique, ["трек", "трека", "треков"])}
              </span>
              <span className="chip !h-9">
                <Users size={14} /> {sum.artistCount} {plural(sum.artistCount, ["артист", "артиста", "артистов"])}
              </span>
            </div>
          </div>
          <div className="glass-thin flex items-center gap-5 self-start rounded-[30px] p-4 pr-6 lg:self-center">
            <Ring value={goalPct} size={104} stroke={11}>
              <div className="text-center">
                <div className="text-[22px] font-bold leading-none tabular-nums">{Math.round(Math.min(goalPct, 9.99) * 100)}%</div>
              </div>
            </Ring>
            <div>
              <div className="text-[12.5px] font-semibold uppercase tracking-[0.12em] text-white/45">Цель на сегодня</div>
              <div className="mt-1 text-[22px] font-bold tracking-tight">{todaySec > 0 ? fmtDur(todaySec) : "0 мин"}</div>
              <div className="text-[13px] text-white/50">из {goal} мин</div>
            </div>
          </div>
        </div>
        {empty && <div className="relative mt-7 rounded-2xl bg-white/[0.07] px-4 py-3 text-[14px] text-white/60">Статистика начнёт копиться, как только вы включите первый трек. Всё хранится только в вашем браузере.</div>}
      </section>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={<TrendingUp size={19} />} label="В среднем за день" value={fmtDur(sum.avgPerDay, true)} sub={`${sum.rangeDays} ${plural(sum.rangeDays, ["день", "дня", "дней"])} в периоде`} />
        <Kpi icon={<CalendarCheck size={19} />} label="Активных дней" value={sum.activeDays} sub={`из ${sum.rangeDays}`} />
        <Kpi icon={<Flame size={19} />} label="Серия дней подряд" value={streak.current} sub={`рекорд: ${streak.best}`} />
        <Kpi
          icon={<Calendar size={19} />}
          label="Лучший день"
          value={best ? fmtDur(best.s, true) : "—"}
          sub={best ? new Date(best.key.replace(/-/g, "/")).toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) : undefined}
        />
      </div>

      <Card title="Активность" icon={<TrendingUp size={17} />} right={<span className="text-[13px] text-white/45">всего {fmtDur(sum.seconds, true)}</span>}>
        <BarChart key={range} bars={sum.bars} />
      </Card>

      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="Время суток" icon={<Sun size={17} />} right={type && <span className="chip !h-8 !bg-white/10"><TypeIcon size={14} /> {type.title}</span>}>
          <HourChart hours={sum.hours} />
          {type && <p className="mt-3 text-[13.5px] text-white/50">{type.text}</p>}
        </Card>
        <Card className="lg:col-span-2" title="Дни недели" icon={<Calendar size={17} />}>
          <WeekdayBars wdays={sum.wdays} />
        </Card>
      </div>

      <Card title="Календарь прослушиваний" icon={<CalendarCheck size={17} />} right={<span className="text-[13px] text-white/45">26 недель</span>}>
        <Heatmap cols={cols} />
        <div className="mt-4 flex items-center justify-end gap-2 text-[12px] text-white/40">
          меньше
          {[0, 1, 2, 3, 4].map((l) => (
            <span key={l} className="h-3.5 w-3.5 rounded-[4px]" style={{ background: l === 0 ? "rgba(255,255,255,0.065)" : `color-mix(in srgb, var(--accent) ${18 + l * 20}%, transparent)` }} />
          ))}
          больше
        </div>
      </Card>

      {(topA || topT) && (
        <div className="grid gap-5 md:grid-cols-2">
          {topA && tracks[topA.topId] && (
            <button className="glass fade-up group relative overflow-hidden rounded-[36px] p-6 text-left" onClick={() => void artistRadio(primaryArtist(topA.name))}>
              <div className="pointer-events-none absolute inset-0 opacity-50 blur-3xl saturate-150">
                <Cover track={tracks[topA.topId]} px={120} className="h-full w-full" rounded="rounded-none" />
              </div>
              <div className="relative flex items-center gap-5">
                <Cover track={tracks[topA.topId]} px={400} className="h-[112px] w-[112px] shrink-0 shadow-2xl sm:h-[132px] sm:w-[132px]" rounded="rounded-full" />
                <div className="min-w-0">
                  <div className="mb-1 flex items-center gap-1.5 text-[12.5px] font-semibold uppercase tracking-[0.12em] text-amber-200"><Crown size={14} /> Артист №1</div>
                  <div className="truncate text-[26px] font-bold leading-tight tracking-[-0.03em] sm:text-[30px]">{topA.name}</div>
                  <div className="mt-1 text-[14px] text-white/60">{fmtDur(topA.s)} · {topA.p} {plural(topA.p, ["прослушивание", "прослушивания", "прослушиваний"])}</div>
                  <span className="mt-3 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-white/80 transition-colors group-hover:text-white"><Play size={13} fill="currentColor" /> Включить радио</span>
                </div>
              </div>
            </button>
          )}
          {topT && (
            <button className="glass fade-up group relative overflow-hidden rounded-[36px] p-6 text-left" onClick={() => playTracks(topTrackIds, topTrackIds.indexOf(topT.id))}>
              <div className="pointer-events-none absolute inset-0 opacity-50 blur-3xl saturate-150">
                <Cover track={tracks[topT.id]} px={120} className="h-full w-full" rounded="rounded-none" />
              </div>
              <div className="relative flex items-center gap-5">
                <Cover track={tracks[topT.id]} px={400} className="h-[112px] w-[112px] shrink-0 shadow-2xl sm:h-[132px] sm:w-[132px]" rounded="rounded-[28px]" />
                <div className="min-w-0">
                  <div className="mb-1 flex items-center gap-1.5 text-[12.5px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]"><Crown size={14} /> Трек №1</div>
                  <div className="line-clamp-2 text-[24px] font-bold leading-tight tracking-[-0.03em] sm:text-[28px]">{tracks[topT.id].title}</div>
                  <div className="mt-1 truncate text-[14px] text-white/60">{tracks[topT.id].artist}</div>
                  <div className="mt-1 text-[13.5px] text-white/45">{topT.p} {plural(topT.p, ["раз", "раза", "раз"])} · {fmtDur(topT.s, true)}</div>
                </div>
              </div>
            </button>
          )}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Топ треков" icon={<Music size={17} />} right={topTrackIds.length > 0 && <button className="chip !h-8 on" onClick={() => playTracks(topTrackIds, 0)}><Play size={12} fill="currentColor" /> Слушать</button>}>
          {topTrackIds.length === 0 ? (
            <p className="py-6 text-center text-[14px] text-white/40">Пока нет данных за этот период</p>
          ) : (
            <div className="-mx-2 space-y-0.5">
              {sum.topTracks.filter((t) => tracks[t.id]).slice(0, 10).map((t, i) => (
                <button key={t.id} onClick={() => playTracks(topTrackIds, topTrackIds.indexOf(t.id))} className="row group relative flex w-full items-center gap-3 overflow-hidden p-2 text-left">
                  <div className="absolute inset-y-1 left-1 rounded-[14px] opacity-[0.16]" style={{ width: `calc(${((t.p || 1) / maxP) * 100}% - 8px)`, background: "linear-gradient(90deg, var(--accent), transparent)", transition: "width 1s" }} />
                  <span className={`relative w-6 text-center text-[15px] font-bold tabular-nums ${i < 3 ? "text-[var(--accent)]" : "text-white/35"}`}>{i + 1}</span>
                  <Cover track={tracks[t.id]} px={96} className="relative h-11 w-11" rounded="rounded-[12px]" />
                  <div className="relative min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{tracks[t.id].title}</div>
                    <div className="truncate text-[13px] text-white/50">{tracks[t.id].artist}</div>
                  </div>
                  <div className="relative text-right">
                    <div className="text-[14px] font-semibold tabular-nums">{t.p}×</div>
                    <div className="text-[12px] tabular-nums text-white/40">{fmtDur(t.s, true)}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card title="Топ артистов" icon={<Users size={17} />}>
          {sum.topArtists.length === 0 ? (
            <p className="py-6 text-center text-[14px] text-white/40">Пока нет данных за этот период</p>
          ) : (
            <div className="-mx-2 space-y-0.5">
              {sum.topArtists.slice(0, 8).map((a, i) => (
                <button key={a.name} onClick={() => void artistRadio(primaryArtist(a.name))} className="row relative flex w-full items-center gap-3 overflow-hidden p-2 text-left">
                  <div className="absolute inset-y-1 left-1 rounded-[14px] opacity-[0.16]" style={{ width: `calc(${(a.s / maxA) * 100}% - 8px)`, background: "linear-gradient(90deg, var(--c2), transparent)" }} />
                  <span className={`relative w-6 text-center text-[15px] font-bold tabular-nums ${i < 3 ? "text-amber-300" : "text-white/35"}`}>{i + 1}</span>
                  <Cover track={tracks[a.topId]} px={96} className="relative h-11 w-11" rounded="rounded-full" />
                  <div className="relative min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{a.name}</div>
                    <div className="text-[13px] text-white/50">{a.p} {plural(a.p, ["прослушивание", "прослушивания", "прослушиваний"])}</div>
                  </div>
                  <div className="relative text-[14px] font-semibold tabular-nums">{fmtDur(a.s, true)}</div>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>

      {facts.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {facts.map((f, i) => (
            <div key={i} className="glass-thin fade-up flex items-center gap-4 rounded-[26px] p-5" style={{ animationDelay: `${i * 80}ms` }}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-[var(--accent)]">
                <f.icon size={24} />
              </span>
              <div>
                <div className="text-[13px] text-white/45">Это примерно</div>
                <div className="text-[15.5px] font-semibold leading-snug">
                  <span className="text-[22px] font-bold tabular-nums">{Math.floor(f.n)}</span> {f.text(f.n)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="px-2 pb-2 text-center text-[12.5px] text-white/30">Прослушиванием считается ≥ 30 секунд (или половина короткого трека). Данные хранятся локально; резервную копию можно сделать в настройках.</p>
    </div>
  );
}
