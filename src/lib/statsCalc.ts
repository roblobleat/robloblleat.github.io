import type { StatsState } from "./store";
import { dayKey } from "./format";

export type Range = "week" | "month" | "year" | "all";

export interface Bar {
  key: string;
  label: string;
  sub: string;
  v: number;
  current?: boolean;
}

export interface TopTrack {
  id: string;
  s: number;
  p: number;
}
export interface TopArtist {
  name: string;
  s: number;
  p: number;
  topId: string;
}

export interface Summary {
  seconds: number;
  plays: number;
  unique: number;
  artistCount: number;
  activeDays: number;
  avgPerDay: number;
  bars: Bar[];
  topTracks: TopTrack[];
  topArtists: TopArtist[];
  hours: number[];
  wdays: number[];
  rangeDays: number;
}

const MONTHS = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const MONTHS_FULL = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
export const WD = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export function summarize(st: StatsState, range: Range, now = new Date()): Summary {
  const today = startOfDay(now);
  let start: Date;
  if (range === "week") start = addDays(today, -6);
  else if (range === "month") start = addDays(today, -29);
  else if (range === "year") start = new Date(today.getFullYear(), today.getMonth() - 11, 1);
  else start = st.first ? startOfDay(new Date(st.first)) : today;
  const startTs = start.getTime();

  // totals
  let seconds = 0;
  let plays = 0;
  let activeDays = 0;
  const monthly = new Map<string, number>();
  for (const [k, [s, p]] of Object.entries(st.days)) {
    const [y, m, d] = k.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    if (dt.getTime() < startTs) continue;
    seconds += s;
    plays += p;
    if (s >= 30) activeDays++;
    const mk = `${y}-${m - 1}`;
    monthly.set(mk, (monthly.get(mk) || 0) + s);
  }

  // bars
  const bars: Bar[] = [];
  if (range === "week" || range === "month") {
    const n = range === "week" ? 7 : 30;
    for (let i = 0; i < n; i++) {
      const d = addDays(start, i);
      const v = st.days[dayKey(d)]?.[0] || 0;
      bars.push({
        key: dayKey(d),
        label: range === "week" ? WD[(d.getDay() + 6) % 7] : String(d.getDate()),
        sub: `${d.getDate()} ${MONTHS[d.getMonth()]}`,
        v,
        current: i === n - 1,
      });
    }
  } else {
    let first = range === "year" ? new Date(start) : new Date(start.getFullYear(), start.getMonth(), 1);
    const nowM = new Date(today.getFullYear(), today.getMonth(), 1);
    if (range === "all") {
      const monthsBetween = (nowM.getFullYear() - first.getFullYear()) * 12 + nowM.getMonth() - first.getMonth() + 1;
      const want = Math.min(36, Math.max(6, monthsBetween));
      first = new Date(nowM.getFullYear(), nowM.getMonth() - (want - 1), 1);
    }
    for (let d = new Date(first); d <= nowM; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      bars.push({
        key: `${d.getFullYear()}-${d.getMonth()}`,
        label: MONTHS[d.getMonth()],
        sub: `${MONTHS_FULL[d.getMonth()]} ${d.getFullYear()}`,
        v: monthly.get(`${d.getFullYear()}-${d.getMonth()}`) || 0,
        current: d.getTime() === nowM.getTime(),
      });
    }
  }

  // top lists + distributions
  const trackAgg = new Map<string, { s: number; p: number }>();
  const hours = new Array(24).fill(0) as number[];
  const wdays = new Array(7).fill(0) as number[];
  if (range === "all") {
    for (const [id, t] of Object.entries(st.tracks)) if (t.s > 0 || t.p > 0) trackAgg.set(id, { s: t.s, p: t.p });
    st.hours.forEach((v, i) => (hours[i] = v));
    st.wdays.forEach((v, i) => (wdays[i] = v));
  } else {
    for (const [ts, id, sec, q] of st.events) {
      if (ts < startTs) continue;
      const a = trackAgg.get(id) || { s: 0, p: 0 };
      a.s += sec;
      a.p += q;
      trackAgg.set(id, a);
      const d = new Date(ts);
      hours[d.getHours()] += sec;
      wdays[(d.getDay() + 6) % 7] += sec;
    }
  }
  const topTracks = Array.from(trackAgg, ([id, v]) => ({ id, ...v }))
    .sort((a, b) => b.p - a.p || b.s - a.s)
    .slice(0, 12);

  const artists = new Map<string, TopArtist & { best: number }>();
  trackAgg.forEach((v, id) => {
    const name = st.tracks[id]?.a;
    if (!name) return;
    const a = artists.get(name) || { name, s: 0, p: 0, topId: id, best: 0 };
    a.s += v.s;
    a.p += v.p;
    if (v.s > a.best) {
      a.best = v.s;
      a.topId = id;
    }
    artists.set(name, a);
  });
  const topArtists = Array.from(artists.values())
    .sort((a, b) => b.s - a.s)
    .slice(0, 10)
    .map(({ best: _b, ...r }) => {
      void _b;
      return r;
    });

  const rangeDays = Math.max(1, Math.round((today.getTime() - startTs) / 86400000) + 1);
  return {
    seconds,
    plays,
    unique: trackAgg.size,
    artistCount: artists.size,
    activeDays,
    avgPerDay: seconds / rangeDays,
    bars,
    topTracks,
    topArtists,
    hours,
    wdays,
    rangeDays,
  };
}

const dnum = (k: string) => {
  const [y, m, d] = k.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};

export function streaks(st: StatsState, now = new Date()): { current: number; best: number } {
  const keys = Object.entries(st.days)
    .filter(([, v]) => v[0] >= 60)
    .map(([k]) => dnum(k))
    .sort((a, b) => a - b);
  if (!keys.length) return { current: 0, best: 0 };
  let best = 1;
  let run = 1;
  for (let i = 1; i < keys.length; i++) {
    run = keys[i] === keys[i - 1] + 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  const set = new Set(keys);
  let cur = 0;
  let d = dnum(dayKey(now));
  if (!set.has(d)) d -= 1;
  while (set.has(d)) {
    cur++;
    d--;
  }
  return { current: cur, best };
}

export interface HeatCell {
  key: string;
  v: number;
  future: boolean;
  label: string;
}

export function heatmap(st: StatsState, weeks = 26, now = new Date()): HeatCell[][] {
  const today = startOfDay(now);
  const mondayOffset = (today.getDay() + 6) % 7;
  const firstMonday = addDays(today, -mondayOffset - (weeks - 1) * 7);
  const cols: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const dt = addDays(firstMonday, w * 7 + d);
      col.push({ key: dayKey(dt), v: st.days[dayKey(dt)]?.[0] || 0, future: dt > today, label: `${dt.getDate()} ${MONTHS[dt.getMonth()]}` });
    }
    cols.push(col);
  }
  return cols;
}

export function bestDay(st: StatsState): { key: string; s: number } | null {
  let best: { key: string; s: number } | null = null;
  for (const [k, v] of Object.entries(st.days)) if (!best || v[0] > best.s) best = { key: k, s: v[0] };
  return best && best.s > 0 ? best : null;
}

export function listenerType(hours: number[]): { id: "night" | "morning" | "day" | "evening"; title: string; text: string } | null {
  const sum = (a: number, b: number) => hours.slice(a, b).reduce((x, y) => x + y, 0);
  const parts = {
    night: sum(0, 5),
    morning: sum(5, 12),
    day: sum(12, 18),
    evening: sum(18, 24),
  };
  const total = parts.night + parts.morning + parts.day + parts.evening;
  if (total < 600) return null;
  const top = (Object.entries(parts).sort((a, b) => b[1] - a[1])[0][0] as keyof typeof parts) || "day";
  const share = Math.round((parts[top] / total) * 100);
  const map = {
    night: { title: "Ночная сова", text: `${share}% музыки — с полуночи до 5 утра` },
    morning: { title: "Жаворонок", text: `${share}% музыки — утром и до полудня` },
    day: { title: "Дневной слушатель", text: `${share}% музыки — между 12 и 18 часами` },
    evening: { title: "Вечерний слушатель", text: `${share}% музыки — после 18:00` },
  } as const;
  return { id: top, ...map[top] };
}
