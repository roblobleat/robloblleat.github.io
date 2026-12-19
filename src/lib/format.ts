export const pad = (n: number) => String(n).padStart(2, "0");

export function fmtTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

export function plural(n: number, f: [string, string, string]): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return f[2];
  if (b > 1 && b < 5) return f[1];
  if (b === 1) return f[0];
  return f[2];
}

export const tracksWord = (n: number) => `${n} ${plural(n, ["трек", "трека", "треков"])}`;

/** "2 ч 14 мин" */
export function fmtDur(sec: number, short = false): string {
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return `${sec} ${short ? "с" : "сек"}`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h === 0) return `${m} мин`;
  if (m === 0) return `${h} ч`;
  return `${h} ч ${m} мин`;
}

export function dayKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDur(s: string): number | undefined {
  const m = s.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (!m) return undefined;
  return (m[1] ? +m[1] * 3600 : 0) + +m[2] * 60 + +m[3];
}

export function primaryArtist(a: string): string {
  const p = a.split(/\s*(?:,|&|;|\sfeat\.?\s|\sft\.?\s)\s*/i)[0].trim();
  return p || a || "Неизвестный артист";
}

export function cleanArtist(s: string): string {
  return s
    .replace(/\s*-\s*Topic$/i, "")
    .replace(/VEVO$/i, "")
    .trim();
}

export function hueOf(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 360;
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "Доброй ночи";
  if (h < 12) return "Доброе утро";
  if (h < 18) return "Добрый день";
  return "Добрый вечер";
}

export function clamp(n: number, a: number, b: number) {
  return Math.min(b, Math.max(a, n));
}

export function timeAgo(ts: number): string {
  const d = Date.now() - ts;
  const m = Math.floor(d / 60000);
  if (m < 1) return "только что";
  if (m < 60) return `${m} мин назад`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ч назад`;
  const days = Math.floor(h / 24);
  if (days < 30) return `${days} ${plural(days, ["день", "дня", "дней"])} назад`;
  return new Date(ts).toLocaleDateString("ru-RU");
}

/** Remove typical YouTube noise from a title: (Official Video), [Lyrics] ... */
export function cleanTitle(t: string): string {
  return t
    .replace(/\s*[([](?:official|lyrics?|lyric video|audio|video|music video|visuali[sz]er|hd|hq|4k|remaster(?:ed)?|clip|клип|премьера)[^)\]]*[)\]]/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
