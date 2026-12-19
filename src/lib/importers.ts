import type { Track } from "./types";
import { parseDur } from "./format";
import { fetchMeta, parseInput, searchTracks } from "./providers";

export interface ImportItem {
  id?: string;
  title?: string;
  artist?: string;
  dur?: number;
  q?: string;
}

export interface ImportParsed {
  name?: string;
  items: ImportItem[];
}

const VID = /(?:[?&]v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/;

/** Understands: JSON from our console script, Google Takeout CSV, plain lists of links / IDs / "Artist - Title" lines. */
export function parseImportText(text: string, fileName?: string): ImportParsed {
  const t = text.trim().replace(/^\uFEFF/, "");
  const nameFromFile = fileName
    ? fileName
        .replace(/\.[^.]+$/, "")
        .replace(/[-_ ]videos?$/i, "")
        .trim() || undefined
    : undefined;
  const items: ImportItem[] = [];
  const seen = new Set<string>();
  const add = (it: ImportItem) => {
    if (it.id) {
      if (seen.has(it.id)) return;
      seen.add(it.id);
    }
    items.push(it);
  };

  if (t.startsWith("{") || t.startsWith("[")) {
    try {
      const j = JSON.parse(t);
      const arr: unknown[] = Array.isArray(j) ? j : Array.isArray(j.tracks) ? j.tracks : Array.isArray(j.items) ? j.items : [];
      for (const x of arr) {
        if (typeof x === "string") {
          const p = parseInput(x);
          if (p.videoId) add({ id: p.videoId });
          else if (x.trim()) add({ q: x.trim() });
        } else if (x && typeof x === "object") {
          const o = x as Record<string, unknown>;
          const id = String(o.id || o.videoId || o.video_id || "");
          const dur = typeof o.dur === "number" ? o.dur : typeof o.dur === "string" ? parseDur(o.dur) : typeof o.duration === "number" ? o.duration : undefined;
          const title = o.title ? String(o.title) : undefined;
          const artist = o.artist ? String(o.artist) : o.author ? String(o.author) : undefined;
          if (/^[\w-]{11}$/.test(id)) add({ id, title, artist, dur });
          else if (title) add({ q: `${artist || ""} ${title}`.trim() });
        }
      }
      return { name: (!Array.isArray(j) && typeof j.name === "string" && j.name) || nameFromFile, items };
    } catch {
      /* not JSON – fall through to text */
    }
  }

  const lines = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length && /video\s*id/i.test(lines[0])) {
    const head = lines[0].split(",").map((c) => c.replace(/"/g, "").trim().toLowerCase());
    const idx = Math.max(0, head.findIndex((c) => c === "video id" || c === "videoid" || c === "video id (youtube)"));
    for (const l of lines.slice(1)) {
      const v = (l.split(",")[idx] || "").replace(/"/g, "").trim();
      if (/^[\w-]{11}$/.test(v)) add({ id: v });
    }
    return { name: nameFromFile, items };
  }

  for (const raw of lines) {
    if (raw.startsWith("#")) continue;
    const m = VID.exec(raw);
    if (m) {
      add({ id: m[1] });
      continue;
    }
    if (/^[\w-]{11}$/.test(raw)) {
      add({ id: raw });
      continue;
    }
    const q = raw.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, "").trim();
    if (q.length >= 3 && !/^https?:\/\//i.test(q)) add({ q });
  }
  return { name: nameFromFile, items };
}

export interface ResolveResult {
  tracks: Track[];
  missed: number;
}

/** Turn loosely described items into full tracks (oEmbed for IDs, search for text lines). */
export async function resolveItems(items: ImportItem[], onProgress: (done: number, total: number) => void, isCancelled: () => boolean): Promise<ResolveResult> {
  const out: (Track | null)[] = new Array(items.length).fill(null);
  let done = 0;
  let cursor = 0;
  const total = items.length;
  const worker = async (limit: number) => {
    void limit;
    while (cursor < items.length && !isCancelled()) {
      const i = cursor++;
      const it = items[i];
      try {
        if (it.id) {
          if (it.title && it.artist) out[i] = { id: it.id, title: it.title, artist: it.artist, dur: it.dur };
          else {
            const m = await fetchMeta(it.id);
            out[i] = {
              id: it.id,
              title: it.title || m?.title || "Трек " + it.id,
              artist: it.artist || m?.artist || "",
              dur: it.dur,
              meta: !m && !it.title ? true : undefined,
            };
          }
        } else if (it.q) {
          const r = await searchTracks(it.q, "songs");
          if (r[0]) out[i] = r[0];
        }
      } catch {
        if (it.id) out[i] = { id: it.id, title: it.title || "Трек " + it.id, artist: it.artist || "", dur: it.dur, meta: !it.title ? true : undefined };
      }
      onProgress(++done, total);
    }
  };
  const needNet = items.filter((i) => !(i.id && i.title && i.artist)).length;
  if (!needNet) {
    items.forEach((it, i) => (out[i] = { id: it.id!, title: it.title!, artist: it.artist!, dur: it.dur }));
    onProgress(total, total);
  } else {
    await Promise.all(Array.from({ length: 5 }, (_, k) => worker(k)));
  }
  const seen = new Set<string>();
  const tracks = out.filter((t): t is Track => !!t && !seen.has(t.id) && (seen.add(t.id), true));
  return { tracks, missed: total - out.filter(Boolean).length };
}

/** Pasted into the DevTools console on music.youtube.com – collects the open playlist and copies JSON. */
export const CONSOLE_SCRIPT = String.raw`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const txt = (el) => ((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
  const sel = 'ytmusic-responsive-list-item-renderer';
  let prev = -1, same = 0;
  while (same < 4) {
    const rows = document.querySelectorAll(sel);
    if (rows.length === prev) same++; else { same = 0; prev = rows.length; }
    if (rows.length) rows[rows.length - 1].scrollIntoView({ block: 'end' });
    window.scrollTo(0, 1e9);
    await sleep(900);
  }
  const out = [], seen = new Set();
  document.querySelectorAll(sel).forEach((r) => {
    const a = r.querySelector('a[href*="watch?v="]');
    const m = a && a.href.match(/[?&]v=([\w-]{11})/);
    if (!m || seen.has(m[1])) return;
    seen.add(m[1]);
    const cols = r.querySelectorAll('.secondary-flex-columns yt-formatted-string');
    out.push({
      id: m[1],
      title: txt(r.querySelector('yt-formatted-string.title')) || txt(a),
      artist: cols[0] ? txt(cols[0]) : '',
      dur: txt(r.querySelector('.fixed-columns yt-formatted-string')),
    });
  });
  const h = document.querySelector('ytmusic-responsive-header-renderer h1, ytmusic-detail-header-renderer h1, h1');
  const name = txt(h) || document.title.replace(/ - YouTube Music$/, '');
  const json = JSON.stringify({ app: 'ytm-glass', name: name, tracks: out });
  try { if (typeof copy === 'function') copy(json); else await navigator.clipboard.writeText(json); }
  catch (e) { console.log(json); }
  console.log('Готово! Треков: ' + out.length + '. Данные в буфере обмена — вставьте их в приложение.');
})();`;
