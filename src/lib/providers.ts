import type { RemoteList, Track } from "./types";
import { cleanArtist, cleanTitle } from "./format";
import { useRT, useSettings } from "./store";

/**
 * Data sources for a 100 % static site (GitHub Pages, no backend):
 *  1. YouTube Data API v3 – if the user supplied their own free key (most reliable)
 *  2. Piped public instances – keyless, CORS enabled, YouTube Music search ("music_songs").
 *     The instance list is discovered at runtime, probed in parallel and the
 *     last working one is remembered.
 *  3. oEmbed – metadata for single links (always works, CORS enabled)
 */

export class SourceError extends Error {
  code: "none" | "private" | "quota" | "notfound";
  constructor(code: SourceError["code"], msg: string) {
    super(msg);
    this.code = code;
  }
}

/* ───────────── input parsing ───────────── */

export interface Parsed {
  videoId?: string;
  listId?: string;
}

export function parseInput(raw: string): Parsed {
  const s = raw.trim();
  if (!s) return {};
  if (/^(?:https?:\/\/)?(?:[\w-]+\.)?(?:youtube\.com|youtu\.be)/i.test(s)) {
    try {
      const url = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s);
      const out: Parsed = {};
      const host = url.hostname.replace(/^www\./, "");
      const v = url.searchParams.get("v");
      const l = url.searchParams.get("list");
      if (host === "youtu.be") out.videoId = url.pathname.slice(1, 12);
      else if (v) out.videoId = v.slice(0, 11);
      const sm = /\/(?:shorts|embed|live)\/([\w-]{11})/.exec(url.pathname);
      if (sm) out.videoId = sm[1];
      if (l) out.listId = l;
      const br = /\/browse\/(?:VL)?((?:PL|OLAK5uy_|RDCLAK5uy_)[\w-]+)/.exec(url.pathname);
      if (br) out.listId = br[1];
      return out;
    } catch {
      return {};
    }
  }
  if (/^(?:VL)?(?:PL|OLAK5uy_|RDCLAK5uy_|RD|UU|FL)[\w-]{12,}$/.test(s)) return { listId: s.replace(/^VL/, "") };
  if (/^[\w-]{11}$/.test(s)) return { videoId: s };
  return {};
}

/* ───────────── helpers ───────────── */

async function getJSON(url: string, ms = 8000, signal?: AbortSignal): Promise<unknown> {
  const ctrl = new AbortController();
  const t = window.setTimeout(() => ctrl.abort(), ms);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener("abort", onAbort);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
    signal?.removeEventListener("abort", onAbort);
  }
}

function firstSuccess<T>(ps: Promise<T>[]): Promise<T> {
  return new Promise((res, rej) => {
    let fails = 0;
    if (!ps.length) rej(new Error("empty"));
    ps.forEach((p) => p.then(res, () => ++fails === ps.length && rej(new Error("all failed"))));
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = any;

function artFromThumb(t?: string): string | undefined {
  if (!t) return undefined;
  try {
    const u = new URL(t);
    const host = u.searchParams.get("host") || u.hostname;
    if (/googleusercontent\.com$/.test(host)) {
      const base = decodeURIComponent(u.pathname.slice(1)).split("=")[0];
      if (base.length > 20) return `https://${host}/${base}`;
    }
  } catch {
    /* ignore */
  }
  return undefined;
}

function isoDur(s: string): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(s || "");
  if (!m) return 0;
  return (+(m[1] || 0)) * 86400 + (+(m[2] || 0)) * 3600 + (+(m[3] || 0)) * 60 + +(m[4] || 0);
}

/* ───────────── Piped ───────────── */

const SEED = [
  "https://pipedapi.ducks.party",
  "https://api.piped.private.coffee",
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.leptons.xyz",
  "https://pipedapi.nosebs.ru",
  "https://piped-api.privacy.com.de",
  "https://pipedapi.adminforge.de",
  "https://api.piped.yt",
  "https://pipedapi.drgns.space",
  "https://pipedapi.owo.si",
  "https://pipedapi-libre.kavin.rocks",
  "https://piped-api.codespace.cz",
  "https://pipedapi.reallyaweso.me",
  "https://pipedapi.darkness.services",
  "https://pipedapi.orangenet.cc",
];

let instances = SEED.slice();
let good: string | undefined = (() => {
  try {
    return localStorage.getItem("ym.piped.good") || undefined;
  } catch {
    return undefined;
  }
})();
let discovered = false;

async function discover() {
  if (discovered) return;
  discovered = true;
  try {
    const r = await fetch("https://raw.githubusercontent.com/TeamPiped/documentation/refs/heads/main/content/docs/public-instances/index.md");
    if (!r.ok) return;
    const md = await r.text();
    const found = Array.from(md.matchAll(/\|\s*(https:\/\/[a-z0-9.\-]+)\s*\|/gi)).map((m) => m[1]);
    instances = Array.from(new Set([...SEED.slice(0, 2), ...found, ...SEED]));
  } catch {
    /* offline or blocked – seeds are enough */
  }
}

async function pipedGet(path: string, ok: (j: J) => boolean): Promise<{ base: string; j: J }> {
  void discover();
  const tryOne = async (base: string, signal: AbortSignal) => {
    const j = await getJSON(base + path, 8000, signal);
    if (!ok(j)) throw new Error("bad payload");
    return { base, j };
  };
  const remember = (base: string) => {
    good = base;
    try {
      localStorage.setItem("ym.piped.good", base);
    } catch {
      /* ignore */
    }
    useRT.setState({ source: { kind: "piped", host: base.replace("https://", "") } });
  };
  if (good) {
    try {
      const r = await tryOne(good, new AbortController().signal);
      return r;
    } catch {
      /* fall through to the race */
    }
  }
  const rest = instances.filter((b) => b !== good).slice(0, 16);
  for (let i = 0; i < rest.length; i += 4) {
    const ctrl = new AbortController();
    try {
      const r = await firstSuccess(rest.slice(i, i + 4).map((b) => tryOne(b, ctrl.signal)));
      ctrl.abort();
      remember(r.base);
      return r;
    } catch {
      /* next batch */
    }
  }
  throw new SourceError("none", "Нет доступных источников");
}

function fromPiped(it: J): Track | null {
  const m = /[?&]v=([\w-]{11})/.exec(it?.url || "");
  if (!m || it.isShort || it.type === "playlist") return null;
  return {
    id: m[1],
    title: it.title || "Без названия",
    artist: cleanArtist(it.uploaderName || ""),
    dur: it.duration > 0 ? it.duration : undefined,
    art: artFromThumb(it.thumbnail),
  };
}

/* ───────────── YouTube Data API ───────────── */

const key = () => useSettings.getState().apiKey.trim();

async function api(path: string, params: Record<string, string>): Promise<J> {
  const qs = new URLSearchParams({ ...params, key: key() });
  try {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${qs}`);
    if (!r.ok) {
      let reason = "";
      try {
        reason = (await r.json())?.error?.errors?.[0]?.reason || "";
      } catch {
        /* ignore */
      }
      if (reason === "quotaExceeded" || reason === "rateLimitExceeded") throw new SourceError("quota", "Квота API исчерпана");
      if (r.status === 404 || reason === "playlistNotFound") throw new SourceError("notfound", "Плейлист не найден");
      if (reason === "playlistForbidden" || r.status === 403) throw new SourceError("private", "Плейлист приватный или ключ не подходит");
      throw new Error("api " + r.status);
    }
    return await r.json();
  } catch (e) {
    if (e instanceof SourceError) throw e;
    throw new Error("api failed");
  }
}

async function apiDurations(ids: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (let i = 0; i < ids.length; i += 50) {
    try {
      const j = await api("videos", { part: "contentDetails", id: ids.slice(i, i + 50).join(","), maxResults: "50" });
      for (const v of j.items || []) out[v.id] = isoDur(v.contentDetails?.duration);
    } catch {
      /* durations are optional */
    }
  }
  return out;
}

const decode = (s: string) => {
  const t = document.createElement("textarea");
  t.innerHTML = s;
  return t.value;
};

/* ───────────── public API ───────────── */

const cache = new Map<string, { t: number; v: unknown }>();
function cached<T>(k: string): T | undefined {
  const c = cache.get(k);
  return c && Date.now() - c.t < 10 * 60000 ? (c.v as T) : undefined;
}

export async function searchTracks(q: string, kind: "songs" | "videos" = "songs"): Promise<Track[]> {
  q = q.trim();
  const ck = `t|${kind}|${q.toLowerCase()}`;
  const hit = cached<Track[]>(ck);
  if (hit) return hit;
  let res: Track[] | undefined;
  if (key()) {
    try {
      const p: Record<string, string> = { part: "snippet", type: "video", maxResults: "25", q, videoEmbeddable: "true" };
      if (kind === "songs") p.videoCategoryId = "10";
      const j = await api("search", p);
      const items = (j.items || []).filter((i: J) => i.id?.videoId);
      const durs = await apiDurations(items.map((i: J) => i.id.videoId));
      res = items.map((i: J) => ({
        id: i.id.videoId,
        title: decode(i.snippet.title),
        artist: cleanArtist(decode(i.snippet.channelTitle || "")),
        dur: durs[i.id.videoId] || undefined,
      }));
      useRT.setState({ source: { kind: "api" } });
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      // quota / network → try keyless sources
    }
  }
  if (!res) {
    const filter = kind === "songs" ? "music_songs" : "music_videos";
    const { j } = await pipedGet(`/search?q=${encodeURIComponent(q)}&filter=${filter}`, (x) => Array.isArray(x?.items));
    res = (j.items as J[]).map(fromPiped).filter((x): x is Track => !!x);
    if (!res.length && kind === "songs") {
      try {
        const r2 = await pipedGet(`/search?q=${encodeURIComponent(q)}&filter=videos`, (x) => Array.isArray(x?.items));
        res = (r2.j.items as J[]).map(fromPiped).filter((x): x is Track => !!x);
      } catch {
        /* keep empty */
      }
    }
  }
  cache.set(ck, { t: Date.now(), v: res });
  return res;
}

export async function searchLists(q: string, kind: "albums" | "playlists"): Promise<RemoteList[]> {
  q = q.trim();
  const ck = `l|${kind}|${q.toLowerCase()}`;
  const hit = cached<RemoteList[]>(ck);
  if (hit) return hit;
  let res: RemoteList[] | undefined;
  if (key() && kind === "playlists") {
    try {
      const j = await api("search", { part: "snippet", type: "playlist", maxResults: "20", q });
      res = (j.items || []).map((i: J) => ({
        id: i.id.playlistId,
        name: decode(i.snippet.title),
        by: decode(i.snippet.channelTitle || ""),
        thumb: i.snippet.thumbnails?.medium?.url,
      }));
    } catch {
      /* fallback */
    }
  }
  if (!res) {
    const { j } = await pipedGet(`/search?q=${encodeURIComponent(q)}&filter=music_${kind}`, (x) => Array.isArray(x?.items));
    res = (j.items as J[])
      .map((it): RemoteList | null => {
        const m = /[?&]list=([\w-]+)/.exec(it.url || "");
        if (!m) return null;
        return { id: m[1], name: it.name || it.title || "Без названия", by: cleanArtist(it.uploaderName || ""), count: it.videos > 0 ? it.videos : undefined, art: artFromThumb(it.thumbnail), thumb: it.thumbnail };
      })
      .filter((x): x is RemoteList => !!x);
  }
  cache.set(ck, { t: Date.now(), v: res });
  return res;
}

export interface FetchedList {
  name: string;
  author?: string;
  tracks: Track[];
}

export async function fetchPlaylist(listId: string, onProgress?: (n: number) => void): Promise<FetchedList> {
  if (/^(LM|LL|WL)$/.test(listId)) throw new SourceError("private", "Этот список приватный");
  if (key()) {
    try {
      let name = "Плейлист";
      let author = "";
      try {
        const m = await api("playlists", { part: "snippet", id: listId });
        name = decode(m.items?.[0]?.snippet?.title || name);
        author = decode(m.items?.[0]?.snippet?.channelTitle || "");
      } catch (e) {
        if (e instanceof SourceError && e.code !== "private") throw e;
        if (e instanceof SourceError && e.code === "private") throw e;
      }
      const tracks: Track[] = [];
      let token = "";
      do {
        const j = await api("playlistItems", { part: "snippet", maxResults: "50", playlistId: listId, ...(token ? { pageToken: token } : {}) });
        for (const i of j.items || []) {
          const id = i.snippet?.resourceId?.videoId;
          const title = i.snippet?.title;
          if (!id || /^(Deleted|Private) video$/i.test(title) || title === "Удалённое видео" || title === "Закрытое видео") continue;
          tracks.push({ id, title: decode(title), artist: cleanArtist(decode(i.snippet.videoOwnerChannelTitle || i.snippet.channelTitle || "")), art: undefined });
        }
        onProgress?.(tracks.length);
        token = j.nextPageToken || "";
      } while (token && tracks.length < 5000);
      const durs = await apiDurations(tracks.map((t) => t.id));
      tracks.forEach((t) => {
        if (durs[t.id]) t.dur = durs[t.id];
      });
      useRT.setState({ source: { kind: "api" } });
      return { name, author, tracks };
    } catch (e) {
      if (e instanceof SourceError && (e.code === "private" || e.code === "notfound")) throw e;
      // quota/network → keyless
    }
  }
  const first = await pipedGet(`/playlists/${encodeURIComponent(listId)}`, (x) => Array.isArray(x?.relatedStreams) && (x.relatedStreams.length > 0 || x.videos === 0) && typeof x.name === "string");
  const tracks: Track[] = [];
  const push = (arr: J[]) => {
    for (const it of arr) {
      const t = fromPiped(it);
      if (t) tracks.push(t);
    }
    onProgress?.(tracks.length);
  };
  push(first.j.relatedStreams);
  let next: string | null = first.j.nextpage || null;
  let guard = 0;
  while (next && guard++ < 60 && tracks.length < 5000) {
    try {
      const j = (await getJSON(`${first.base}/nextpage/playlists/${encodeURIComponent(listId)}?nextpage=${encodeURIComponent(next)}`, 12000)) as J;
      if (!Array.isArray(j?.relatedStreams)) break;
      push(j.relatedStreams);
      next = j.nextpage || null;
    } catch {
      break;
    }
  }
  const seen = new Set<string>();
  const uniq = tracks.filter((t) => !seen.has(t.id) && (seen.add(t.id), true));
  if (!uniq.length) throw new SourceError("private", "Плейлист пуст или приватный");
  return { name: first.j.name, author: cleanArtist(first.j.uploader || ""), tracks: uniq };
}

export async function fetchMeta(id: string): Promise<{ title: string; artist: string } | null> {
  try {
    const j = (await getJSON(`https://www.youtube.com/oembed?url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}&format=json`, 7000)) as J;
    const channel = cleanArtist(String(j.author_name || ""));
    let title = String(j.title || "");
    let artist = channel;
    const m = /^(.{2,60}?)\s[-–—]\s(.+)$/.exec(title);
    if (m) {
      artist = m[1].trim();
      title = m[2].trim();
    }
    return { title: cleanTitle(title) || title, artist };
  } catch {
    return null;
  }
}

export async function probeSource(): Promise<RemoteStatus> {
  if (key()) {
    try {
      await api("videos", { part: "id", id: "dQw4w9WgXcQ" });
      const s = { kind: "api" as const };
      useRT.setState({ source: s });
      return s;
    } catch {
      /* try keyless */
    }
  }
  try {
    const { base } = await pipedGet(`/search?q=music&filter=music_songs`, (x) => Array.isArray(x?.items) && x.items.length > 0);
    const s = { kind: "piped" as const, host: base.replace("https://", "") };
    useRT.setState({ source: s });
    return s;
  } catch {
    const s = { kind: "none" as const };
    useRT.setState({ source: s });
    return s;
  }
}

export type RemoteStatus = { kind: "api" | "piped" | "none"; host?: string };
