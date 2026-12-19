import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ComponentType } from "react";
import type { Playlist, Repeat, Track } from "./types";
import { debouncedStorage } from "./persist";
import { dayKey, primaryArtist, uid } from "./format";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const storage = createJSONStorage<any>(() => debouncedStorage);

/* ───────────────────────── Library ───────────────────────── */

function mergeTrack(old: Track | undefined, n: Track): Track {
  if (!old) return n;
  if (n.meta && !old.meta) return { ...old, dur: old.dur ?? n.dur, art: old.art ?? n.art };
  return { ...old, ...n, art: n.art ?? old.art, dur: n.dur ?? old.dur, album: n.album ?? old.album };
}

export interface LibState {
  tracks: Record<string, Track>;
  playlists: Playlist[];
  liked: string[];
  recent: { id: string; ts: number }[];
  searches: string[];
  upsert: (t: Track | Track[]) => void;
  markBad: (id: string, bad: boolean) => void;
  createPlaylist: (name: string, ids?: string[], listId?: string) => string;
  addToPlaylist: (pid: string, ids: string[]) => number;
  removeFromPlaylist: (pid: string, id: string) => void;
  renamePlaylist: (pid: string, name: string) => void;
  deletePlaylist: (pid: string) => void;
  markSynced: (pid: string) => void;
  toggleLike: (id: string) => boolean;
  pushRecent: (id: string) => void;
  clearRecent: () => void;
  addSearch: (q: string) => void;
  clearSearches: () => void;
}

export const useLib = create<LibState>()(
  persist(
    (set, get) => ({
      tracks: {},
      playlists: [],
      liked: [],
      recent: [],
      searches: [],
      upsert: (t) => {
        const list = Array.isArray(t) ? t : [t];
        if (!list.length) return;
        set((s) => {
          const tracks = { ...s.tracks };
          for (const x of list) tracks[x.id] = mergeTrack(tracks[x.id], x);
          return { tracks };
        });
      },
      markBad: (id, bad) =>
        set((s) => (s.tracks[id] ? { tracks: { ...s.tracks, [id]: { ...s.tracks[id], bad: bad || undefined } } } : s)),
      createPlaylist: (name, ids = [], listId) => {
        const id = uid();
        const now = Date.now();
        const uniq = Array.from(new Set(ids));
        set((s) => ({
          playlists: [
            { id, name: name.trim() || "Новый плейлист", ids: uniq, created: now, updated: now, listId, syncedAt: listId ? now : undefined },
            ...s.playlists,
          ],
        }));
        return id;
      },
      addToPlaylist: (pid, ids) => {
        let added = 0;
        set((s) => ({
          playlists: s.playlists.map((p) => {
            if (p.id !== pid) return p;
            const have = new Set(p.ids);
            const fresh = ids.filter((i) => !have.has(i) && (have.add(i), true));
            added = fresh.length;
            return fresh.length ? { ...p, ids: [...p.ids, ...fresh], updated: Date.now() } : p;
          }),
        }));
        return added;
      },
      removeFromPlaylist: (pid, id) =>
        set((s) => ({
          playlists: s.playlists.map((p) => (p.id === pid ? { ...p, ids: p.ids.filter((x) => x !== id), updated: Date.now() } : p)),
        })),
      renamePlaylist: (pid, name) =>
        set((s) => ({ playlists: s.playlists.map((p) => (p.id === pid ? { ...p, name: name.trim() || p.name, updated: Date.now() } : p)) })),
      deletePlaylist: (pid) => set((s) => ({ playlists: s.playlists.filter((p) => p.id !== pid) })),
      markSynced: (pid) => set((s) => ({ playlists: s.playlists.map((p) => (p.id === pid ? { ...p, syncedAt: Date.now() } : p)) })),
      toggleLike: (id) => {
        const has = get().liked.includes(id);
        set((s) => ({ liked: has ? s.liked.filter((x) => x !== id) : [id, ...s.liked] }));
        return !has;
      },
      pushRecent: (id) =>
        set((s) => {
          const last = s.recent[0];
          if (last && last.id === id && Date.now() - last.ts < 30000) return s;
          return { recent: [{ id, ts: Date.now() }, ...s.recent].slice(0, 400) };
        }),
      clearRecent: () => set({ recent: [] }),
      addSearch: (q) => set((s) => ({ searches: [q, ...s.searches.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 12) })),
      clearSearches: () => set({ searches: [] }),
    }),
    { name: "ym.lib.v1", storage, version: 1 }
  )
);

/* ───────────────────────── Settings ───────────────────────── */

export interface Settings {
  volume: number; // 0..1 slider position
  muted: boolean;
  curve: boolean; // perceptual volume curve
  fade: boolean;
  fadeIn: number;
  fadeOut: number;
  autoplaySimilar: boolean;
  skipBroken: boolean;
  dynamicColors: boolean;
  accent: string;
  reduceGlass: boolean;
  reduceMotion: boolean;
  showVideo: boolean;
  dailyGoal: number; // minutes
  apiKey: string;
  hotkeys: boolean;
}

export const useSettings = create<Settings & { set: (p: Partial<Settings>) => void }>()(
  persist(
    (set) => ({
      volume: 0.85,
      muted: false,
      curve: true,
      fade: true,
      fadeIn: 1.2,
      fadeOut: 2.5,
      autoplaySimilar: true,
      skipBroken: true,
      dynamicColors: true,
      accent: "#ff375f",
      reduceGlass: false,
      reduceMotion: false,
      showVideo: false,
      dailyGoal: 60,
      apiKey: "",
      hotkeys: true,
      set: (p) => set(p),
    }),
    { name: "ym.settings.v1", storage, version: 1 }
  )
);

/* ───────────────────────── Player queue ───────────────────────── */

export interface PlayerState {
  queue: string[];
  orig: string[];
  index: number;
  shuffle: boolean;
  repeat: Repeat;
  pos: number;
}

export const usePlayer = create<PlayerState>()(
  persist<PlayerState>(() => ({ queue: [], orig: [], index: 0, shuffle: false, repeat: "off", pos: 0 }), {
    name: "ym.player.v1",
    storage,
    version: 1,
  })
);

/* ───────────────────────── Runtime (not persisted) ───────────────────────── */

export type PlayState = "idle" | "loading" | "playing" | "paused" | "buffering";

export interface RT {
  state: PlayState;
  time: number;
  duration: number;
  ready: boolean;
  engineError: boolean;
  source: { kind: "api" | "piped" | "none" | "unknown"; host?: string };
  sleep: { at?: number; endOfTrack?: boolean } | null;
}

export const useRT = create<RT>(() => ({
  state: "idle",
  time: 0,
  duration: 0,
  ready: false,
  engineError: false,
  source: { kind: "unknown" },
  sleep: null,
}));

/* ───────────────────────── Stats ───────────────────────── */

export type StatEvent = [ts: number, id: string, sec: number, qualified: 0 | 1];

export interface StatsState {
  total: number;
  plays: number;
  skips: number;
  first: number;
  days: Record<string, [number, number]>; // seconds, plays
  hours: number[];
  wdays: number[];
  tracks: Record<string, { s: number; p: number; l: number; a: string }>;
  events: StatEvent[];
  addTime: (id: string, artist: string, sec: number, ts: number) => void;
  addPlay: (id: string, artist: string, ts: number) => void;
  addSkip: () => void;
  pushEvent: (e: StatEvent) => void;
  reset: () => void;
}

const EVENT_CAP = 14000;

const emptyStats = () => ({
  total: 0,
  plays: 0,
  skips: 0,
  first: 0,
  days: {} as StatsState["days"],
  hours: new Array(24).fill(0) as number[],
  wdays: new Array(7).fill(0) as number[],
  tracks: {} as StatsState["tracks"],
  events: [] as StatEvent[],
});

export const useStats = create<StatsState>()(
  persist(
    (set) => ({
      ...emptyStats(),
      addTime: (id, artist, sec, ts) =>
        set((s) => {
          if (sec <= 0) return s;
          const d = new Date(ts);
          const k = dayKey(d);
          const day = s.days[k] || [0, 0];
          const hours = s.hours.slice();
          hours[d.getHours()] += sec;
          const wdays = s.wdays.slice();
          wdays[(d.getDay() + 6) % 7] += sec;
          const old = s.tracks[id] || { s: 0, p: 0, l: ts, a: primaryArtist(artist) };
          return {
            total: s.total + sec,
            first: s.first || ts,
            days: { ...s.days, [k]: [day[0] + sec, day[1]] },
            hours,
            wdays,
            tracks: { ...s.tracks, [id]: { ...old, s: old.s + sec, l: ts, a: primaryArtist(artist) } },
          };
        }),
      addPlay: (id, artist, ts) =>
        set((s) => {
          const k = dayKey(new Date(ts));
          const day = s.days[k] || [0, 0];
          const old = s.tracks[id] || { s: 0, p: 0, l: ts, a: primaryArtist(artist) };
          return {
            plays: s.plays + 1,
            first: s.first || ts,
            days: { ...s.days, [k]: [day[0], day[1] + 1] },
            tracks: { ...s.tracks, [id]: { ...old, p: old.p + 1, l: ts } },
          };
        }),
      addSkip: () => set((s) => ({ skips: s.skips + 1 })),
      pushEvent: (e) =>
        set((s) => {
          const events = s.events.length >= EVENT_CAP ? s.events.slice(s.events.length - EVENT_CAP + 200) : s.events.slice();
          events.push(e);
          return { events };
        }),
      reset: () => set(emptyStats()),
    }),
    {
      name: "ym.stats.v1",
      storage,
      version: 1,
      partialize: (s) => ({ total: s.total, plays: s.plays, skips: s.skips, first: s.first, days: s.days, hours: s.hours, wdays: s.wdays, tracks: s.tracks, events: s.events }) as StatsState,
    }
  )
);

/* ───────────────────────── UI ───────────────────────── */

export type MenuEntry =
  | "sep"
  | { label: string; icon?: ComponentType<{ size?: number; strokeWidth?: number }>; onClick: () => void; danger?: boolean; hint?: string };

export type ModalState =
  | { type: "import"; url?: string }
  | { type: "picker"; ids: string[] }
  | { type: "name"; mode: "create" | "rename"; id?: string; ids?: string[]; value?: string }
  | { type: "confirm"; title: string; text: string; label: string; danger?: boolean; onConfirm: () => void }
  | { type: "sleep" };

export interface Toast {
  id: number;
  text: string;
  kind: "info" | "ok" | "warn";
}

interface UIState {
  nowPlaying: boolean;
  npQueue: boolean;
  modal: ModalState | null;
  menu: { x: number; y: number; items: MenuEntry[]; anchor?: DOMRect } | null;
  toasts: Toast[];
  setNP: (v: boolean) => void;
  setNPQueue: (v: boolean) => void;
  openModal: (m: ModalState) => void;
  closeModal: () => void;
  openMenu: (m: NonNullable<UIState["menu"]>) => void;
  closeMenu: () => void;
  toast: (text: string, kind?: Toast["kind"]) => void;
}

let toastId = 1;
export const useUI = create<UIState>((set) => ({
  nowPlaying: false,
  npQueue: false,
  modal: null,
  menu: null,
  toasts: [],
  setNP: (v) => set({ nowPlaying: v }),
  setNPQueue: (v) => set({ npQueue: v }),
  openModal: (m) => set({ modal: m, menu: null }),
  closeModal: () => set({ modal: null }),
  openMenu: (m) => set({ menu: m }),
  closeMenu: () => set({ menu: null }),
  toast: (text, kind = "info") => {
    const id = toastId++;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, kind }] }));
    window.setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3400);
  },
}));

export const toast = (t: string, k?: Toast["kind"]) => useUI.getState().toast(t, k);

/* ───────────────────────── helpers ───────────────────────── */

export function getTrack(id: string): Track {
  return useLib.getState().tracks[id] || { id, title: "Трек " + id, artist: "", meta: true };
}

export function useTrack(id: string | undefined): Track | undefined {
  return useLib((s) => (id ? s.tracks[id] : undefined));
}

export function exportBackup(): string {
  const lib = useLib.getState();
  const st = useStats.getState();
  const se = useSettings.getState();
  const pl = usePlayer.getState();
  return JSON.stringify(
    {
      app: "ytm-glass-backup",
      version: 1,
      date: new Date().toISOString(),
      lib: { tracks: lib.tracks, playlists: lib.playlists, liked: lib.liked, recent: lib.recent, searches: lib.searches },
      stats: { total: st.total, plays: st.plays, skips: st.skips, first: st.first, days: st.days, hours: st.hours, wdays: st.wdays, tracks: st.tracks, events: st.events },
      settings: { ...se, set: undefined, apiKey: "" },
      player: { queue: pl.queue, orig: pl.orig, index: pl.index, shuffle: pl.shuffle, repeat: pl.repeat, pos: pl.pos },
    },
    null,
    0
  );
}

export function importBackup(text: string): boolean {
  try {
    const j = JSON.parse(text);
    if (j.app !== "ytm-glass-backup") return false;
    if (j.lib) useLib.setState(j.lib);
    if (j.stats) useStats.setState(j.stats);
    if (j.settings) {
      const { apiKey: _k, ...rest } = j.settings;
      void _k;
      useSettings.setState(rest);
    }
    if (j.player) usePlayer.setState(j.player);
    return true;
  } catch {
    return false;
  }
}
