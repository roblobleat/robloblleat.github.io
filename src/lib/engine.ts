import { loadYT, YTS, type YTPlayer } from "./yt";
import { getTrack, toast, useLib, usePlayer, useRT, useSettings, useStats } from "./store";
import { searchTracks } from "./providers";
import { cleanArtist, cleanTitle, clamp, primaryArtist, shuffle } from "./format";
import { artUrl } from "./color";
import type { Track } from "./types";

/* ────────────────────────── state ────────────────────────── */

let player: YTPlayer | null = null;
let ready = false;
let started = false;
let curId: string | null = null;
let pending: { id: string; autoplay: boolean; start: number } | null = null;

// volume pipeline: master (settings) × manual (user-triggered fades) × endFactor (auto fade-out)
let manual = 1;
let endFactor = 1;
let lastSent = -1;
let needFadeIn = false;
let fadeMs = 1200;
let tween: { from: number; to: number; start: number; dur: number; done?: () => void } | null = null;
let tweenTimer: number | undefined;

let lastTick = 0;
let lastT = 0;
let lastPosSave = 0;
let lastMS = 0;
let errStreak = 0;
let watchdog: number | undefined;
let curAutoplay = false;
let cueFailed: string | null = null;
const altTried = new Set<string>();
const retried = new Set<string>();

interface Session {
  id: string;
  artist: string;
  start: number;
  sec: number;
  flushed: number;
  counted: boolean;
  dur: number;
}
let sess: Session | null = null;

const ease = (x: number) => Math.sin((clamp(x, 0, 1) * Math.PI) / 2);

/* ────────────────────────── volume ────────────────────────── */

function applyVolume() {
  if (!player || !ready) return;
  const s = useSettings.getState();
  const master = s.curve ? Math.pow(s.volume, 1.8) : s.volume;
  const v = clamp(Math.round(100 * master * manual * endFactor), 0, 100);
  if (v !== lastSent) {
    lastSent = v;
    try {
      player.setVolume(v);
    } catch {
      /* ignore */
    }
  }
}

function applyMute() {
  if (!player || !ready) return;
  try {
    if (useSettings.getState().muted) player.mute();
    else player.unMute();
  } catch {
    /* ignore */
  }
}

function stopTween() {
  if (tweenTimer) clearInterval(tweenTimer);
  tweenTimer = undefined;
  tween = null;
}

function tweenTo(to: number, ms: number, done?: () => void) {
  stopTween();
  if (ms <= 0) {
    manual = to;
    applyVolume();
    done?.();
    return;
  }
  tween = { from: manual, to, start: performance.now(), dur: ms, done };
  tweenTimer = window.setInterval(() => {
    if (!tween) return;
    const k = clamp((performance.now() - tween.start) / tween.dur, 0, 1);
    manual = tween.from + (tween.to - tween.from) * ease(k);
    applyVolume();
    if (k >= 1) {
      const d = tween.done;
      stopTween();
      d?.();
    }
  }, 40);
}

/* ────────────────────────── stats session ────────────────────────── */

function startSession(id: string) {
  endSession("switch");
  const t = getTrack(id);
  sess = { id, artist: t.artist, start: Date.now(), sec: 0, flushed: 0, counted: false, dur: t.dur || 0 };
  useLib.getState().pushRecent(id);
}

function flushTime() {
  if (!sess) return;
  const d = sess.sec - sess.flushed;
  if (d > 0.01) {
    useStats.getState().addTime(sess.id, sess.artist, d, Date.now());
    sess.flushed = sess.sec;
  }
}

function endSession(reason: "skip" | "end" | "switch") {
  if (!sess) return;
  flushTime();
  const st = useStats.getState();
  if (sess.sec >= 3) st.pushEvent([sess.start, sess.id, Math.round(sess.sec), sess.counted ? 1 : 0]);
  if (reason === "skip" && !sess.counted && sess.sec < 12) st.addSkip();
  sess = null;
}

/* ────────────────────────── media session ────────────────────────── */

function setMedia(t: Track) {
  if (!("mediaSession" in navigator)) return;
  try {
    const artwork = t.art
      ? [120, 240, 480, 800].map((s) => ({ src: `${t.art}=w${s}-h${s}-l90-rw`, sizes: `${s}x${s}`, type: "image/jpeg" }))
      : [
          { src: `https://i.ytimg.com/vi/${t.id}/mqdefault.jpg`, sizes: "320x180", type: "image/jpeg" },
          { src: `https://i.ytimg.com/vi/${t.id}/hqdefault.jpg`, sizes: "480x360", type: "image/jpeg" },
        ];
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album || "", artwork });
  } catch {
    /* ignore */
  }
}

function initMediaSession() {
  if (!("mediaSession" in navigator)) return;
  const set = (a: MediaSessionAction, f: MediaSessionActionHandler) => {
    try {
      navigator.mediaSession.setActionHandler(a, f);
    } catch {
      /* unsupported */
    }
  };
  set("play", () => play());
  set("pause", () => pause());
  set("previoustrack", () => prev());
  set("nexttrack", () => next());
  set("seekto", (d) => d.seekTime != null && seek(d.seekTime));
  set("seekbackward", (d) => seekRel(-(d.seekOffset || 10)));
  set("seekforward", (d) => seekRel(d.seekOffset || 10));
}

/* ────────────────────────── core loading ────────────────────────── */

function loadTrack(id: string, autoplay = true, start = 0) {
  endSession("switch");
  const s = useSettings.getState();
  const t = getTrack(id);
  curId = id;
  curAutoplay = autoplay;
  cueFailed = null;
  endFactor = 1;
  stopTween();
  manual = autoplay && s.fade ? 0 : 1;
  needFadeIn = autoplay && s.fade;
  fadeMs = Math.max(150, s.fadeIn * 1000);
  useRT.setState({ state: autoplay ? "loading" : "paused", time: start, duration: t.dur || 0 });
  usePlayer.setState({ pos: start });
  setMedia(t);
  if (!ready || !player) {
    pending = { id, autoplay, start };
    return;
  }
  pending = null;
  lastSent = -1;
  applyVolume();
  lastT = start;
  lastTick = performance.now();
  try {
    if (autoplay) player.loadVideoById({ videoId: id, startSeconds: start });
    else player.cueVideoById({ videoId: id, startSeconds: start });
  } catch {
    /* handled by error event */
  }
  if (autoplay) {
    clearTimeout(watchdog);
    watchdog = window.setTimeout(() => {
      // autoplay blocked by the browser: show a paused state instead of an endless spinner
      if (curId === id && player) {
        const st = player.getPlayerState();
        if (st !== YTS.PLAYING && st !== YTS.BUFFERING && useRT.getState().state === "loading") useRT.setState({ state: "paused" });
      }
    }, 5000);
  }
}

function goto(i: number, autoplay = true) {
  const q = usePlayer.getState();
  if (i < 0 || i >= q.queue.length) return;
  usePlayer.setState({ index: i });
  loadTrack(q.queue[i], autoplay, 0);
}

/* ────────────────────────── events ────────────────────────── */

function onState(code: number) {
  if (code === YTS.PLAYING) {
    clearTimeout(watchdog);
    errStreak = 0;
    useRT.setState({ state: "playing" });
    if (curId && (!sess || sess.id !== curId)) startSession(curId);
    if (curId) {
      const t = getTrack(curId);
      try {
        const d = player!.getDuration();
        const patch: Partial<Track> = {};
        if (t.meta && player) {
          const vd = player.getVideoData();
          if (vd?.title) {
            patch.title = cleanTitle(vd.title);
            patch.artist = cleanArtist(vd.author || "");
            patch.meta = undefined;
          }
        }
        if (!t.dur && d > 0) patch.dur = Math.round(d);
        if (t.bad) useLib.getState().markBad(t.id, false);
        if (Object.keys(patch).length) {
          useLib.getState().upsert({ ...t, ...patch });
          if (patch.title) setMedia({ ...t, ...patch });
        }
      } catch {
        /* ignore */
      }
    }
    lastSent = -1;
    applyVolume();
    if (needFadeIn) {
      needFadeIn = false;
      tweenTo(1, fadeMs);
    }
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing";
  } else if (code === YTS.PAUSED) {
    useRT.setState({ state: "paused" });
    flushTime();
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused";
  } else if (code === YTS.BUFFERING) {
    if (useRT.getState().state !== "idle") useRT.setState({ state: "buffering" });
  } else if (code === YTS.CUED) {
    if (useRT.getState().state !== "loading") useRT.setState({ state: "paused" });
  } else if (code === YTS.ENDED) {
    handleEnded();
  }
}

function handleEnded() {
  endSession("end");
  const rt = useRT.getState();
  if (rt.sleep?.endOfTrack) {
    useRT.setState({ sleep: null, state: "paused" });
    toast("Таймер сна: воспроизведение остановлено");
    return;
  }
  next(true);
}

async function findAlternative(t: Track): Promise<Track | null> {
  try {
    const res = await searchTracks(`${t.artist} ${t.title}`.trim(), "songs");
    return (
      res.find((r) => r.id !== t.id && !getTrack(r.id).bad && (!t.dur || !r.dur || Math.abs(r.dur - t.dur) <= 10)) || null
    );
  } catch {
    return null;
  }
}

async function onError(code: number) {
  const id = curId;
  if (!id) return;
  if (code === 152 || code === 153) {
    // embedding refused because of the page origin (e.g. opened as a local file) – not a track problem
    useRT.setState({ state: "paused" });
    if (curAutoplay) toast("YouTube не принимает запросы с этого адреса. Откройте сайт по https:// (например, GitHub Pages).", "warn");
    else cueFailed = id;
    return;
  }
  if (!curAutoplay) {
    // the track was only cued (session restore) – don't skip anything until the user presses play
    cueFailed = id;
    useRT.setState({ state: "paused" });
    return;
  }
  if (code === 5 && !retried.has(id)) {
    retried.add(id);
    loadTrack(id, true, 0);
    return;
  }
  const t = getTrack(id);
  useLib.getState().markBad(id, true);
  const s = useSettings.getState();
  if (s.skipBroken && (code === 101 || code === 150 || code === 100) && !altTried.has(id)) {
    altTried.add(id);
    const alt = await findAlternative(t);
    if (alt && curId === id) {
      useLib.getState().upsert(alt);
      const q = usePlayer.getState();
      const queue = q.queue.slice();
      if (queue[q.index] === id) queue[q.index] = alt.id;
      usePlayer.setState({ queue, orig: q.orig.map((x) => (x === id ? alt.id : x)) });
      toast(`«${t.title}» недоступен — нашёл другую версию`, "ok");
      loadTrack(alt.id, true, 0);
      return;
    }
  }
  if (curId !== id) return;
  errStreak++;
  if (errStreak >= 4) {
    useRT.setState({ state: "paused" });
    toast("Несколько треков подряд недоступны — остановился", "warn");
    return;
  }
  toast(`«${t.title}» недоступен для воспроизведения — пропускаю`, "warn");
  next(true);
}

/* ────────────────────────── tick ────────────────────────── */

function tick() {
  if (!player || !ready) return;
  let st = -2;
  let t = 0;
  let d = 0;
  try {
    st = player.getPlayerState();
    t = player.getCurrentTime() || 0;
    d = player.getDuration() || 0;
  } catch {
    return;
  }
  const now = performance.now();
  const wall = (now - lastTick) / 1000;
  lastTick = now;
  const media = t - lastT;
  lastT = t;
  const rt = useRT.getState();

  if (st === YTS.PLAYING && sess) {
    // count only real, continuous playback (seeks produce a media jump and are ignored)
    const dt = media >= 0 && media <= wall * 2 + 0.5 ? Math.min(media, wall + 0.5) : 0;
    sess.sec += dt;
    if (d > 0) sess.dur = d;
    if (!sess.counted) {
      const need = sess.dur > 0 ? Math.min(30, sess.dur * 0.5) : 30;
      if (sess.sec >= need) {
        sess.counted = true;
        useStats.getState().addPlay(sess.id, sess.artist, Date.now());
      }
    }
    if (sess.sec - sess.flushed >= 5) flushTime();
  }

  const patch: Partial<typeof rt> = {};
  if (Math.abs(t - rt.time) >= 0.2 && (st === YTS.PLAYING || st === YTS.BUFFERING || Math.abs(t - rt.time) > 1)) patch.time = t;
  if (d > 0 && Math.abs(d - rt.duration) > 0.5) patch.duration = d;
  if (Object.keys(patch).length) useRT.setState(patch);

  // automatic fade-out near the end of a track
  const s = useSettings.getState();
  let ef = 1;
  if (s.fade && d > 20 && st === YTS.PLAYING && s.fadeOut > 0) {
    const rem = d - t;
    if (rem < s.fadeOut) ef = ease(rem / s.fadeOut);
  }
  if (Math.abs(ef - endFactor) > 0.004) {
    endFactor = ef;
    applyVolume();
  }

  // sleep timer
  if (rt.sleep?.at && Date.now() >= rt.sleep.at) {
    useRT.setState({ sleep: null });
    toast("Таймер сна: спокойной ночи");
    tweenTo(0, 3500, () => {
      try {
        player?.pauseVideo();
      } catch {
        /* ignore */
      }
    });
  }

  if (st === YTS.PLAYING && now - lastPosSave > 5000) {
    lastPosSave = now;
    usePlayer.setState({ pos: t });
  }
  if (st === YTS.PLAYING && "mediaSession" in navigator && now - lastMS > 1000 && d > 0 && isFinite(d)) {
    lastMS = now;
    try {
      navigator.mediaSession.setPositionState({ duration: d, position: clamp(t, 0, d), playbackRate: 1 });
    } catch {
      /* ignore */
    }
  }
}

/* ────────────────────────── init ────────────────────────── */

export function initEngine(host: HTMLElement) {
  if (started) return;
  started = true;
  initMediaSession();

  const q = usePlayer.getState();
  const rid = q.queue[q.index];
  if (rid) {
    curId = rid;
    pending = { id: rid, autoplay: false, start: q.pos || 0 };
    const t = getTrack(rid);
    useRT.setState({ state: "paused", time: q.pos || 0, duration: t.dur || 0 });
    setMedia(t);
  }

  useSettings.subscribe((s, p) => {
    if (s.volume !== p.volume || s.curve !== p.curve) applyVolume();
    if (s.muted !== p.muted) applyMute();
  });

  loadYT()
    .then((YT) => {
      const mount = document.createElement("div");
      host.appendChild(mount);
      const playerVars: Record<string, string | number> = {
        autoplay: 0,
        controls: 0,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        modestbranding: 1,
        playsinline: 1,
        rel: 0,
        enablejsapi: 1,
      };
      if (/^https?:$/.test(location.protocol)) playerVars.origin = location.origin;
      player = new YT.Player(mount, {
        width: "100%",
        height: "100%",
        playerVars,
        events: {
          onReady: () => {
            ready = true;
            useRT.setState({ ready: true });
            try {
              player!.getIframe().setAttribute("allow", "autoplay; encrypted-media; picture-in-picture");
              player!.setPlaybackQuality("small");
            } catch {
              /* ignore */
            }
            applyVolume();
            applyMute();
            lastTick = performance.now();
            window.setInterval(tick, 250);
            if (pending) loadTrack(pending.id, pending.autoplay, pending.start);
          },
          onStateChange: (e) => onState(e.data),
          onError: (e) => void onError(e.data),
        },
      });
    })
    .catch(() => {
      useRT.setState({ engineError: true });
      toast("Не удалось загрузить плеер YouTube — проверьте соединение / блокировщики", "warn");
    });

  window.addEventListener("pagehide", () => {
    flushTime();
    if (sess) endSession("switch");
  });
}

/* ────────────────────────── public API ────────────────────────── */

export function currentId(): string | undefined {
  const q = usePlayer.getState();
  return q.queue[q.index];
}

export function play() {
  const s = useSettings.getState();
  if (!ready || !player) {
    if (pending) {
      pending.autoplay = true;
      needFadeIn = s.fade;
      manual = s.fade ? 0 : 1;
      useRT.setState({ state: "loading" });
    }
    return;
  }
  if (!curId) {
    const id = currentId();
    if (id) loadTrack(id, true, 0);
    return;
  }
  if (cueFailed && cueFailed === curId) {
    const id = cueFailed;
    loadTrack(id, true, useRT.getState().time);
    return;
  }
  try {
    if (player.getPlayerState() === YTS.ENDED) player.seekTo(0, true);
    stopTween();
    manual = s.fade ? 0 : 1;
    needFadeIn = s.fade;
    fadeMs = 380;
    applyVolume();
    player.playVideo();
    useRT.setState({ state: useRT.getState().state === "paused" ? "buffering" : useRT.getState().state });
  } catch {
    /* ignore */
  }
}

export function pause() {
  if (!ready || !player) {
    if (pending) pending.autoplay = false;
    useRT.setState({ state: "paused" });
    return;
  }
  const s = useSettings.getState();
  needFadeIn = false;
  clearTimeout(watchdog);
  if (s.fade && useRT.getState().state === "playing") {
    useRT.setState({ state: "paused" });
    tweenTo(0, 180, () => {
      try {
        player?.pauseVideo();
      } catch {
        /* ignore */
      }
    });
  } else {
    try {
      player.pauseVideo();
    } catch {
      /* ignore */
    }
    useRT.setState({ state: "paused" });
  }
}

export function toggle() {
  const st = useRT.getState().state;
  if (st === "playing" || st === "buffering" || st === "loading") pause();
  else play();
}

export function playTracks(ids: string[], start = 0, opts: { shuffle?: boolean } = {}) {
  if (!ids.length) return;
  const sh = opts.shuffle ?? usePlayer.getState().shuffle;
  let list = ids.slice();
  let idx = clamp(start, 0, ids.length - 1);
  if (sh) {
    const first = list[idx];
    const rest = list.filter((_, i) => i !== idx);
    list = [first, ...shuffle(rest)];
    idx = 0;
  }
  usePlayer.setState({ queue: list, orig: ids.slice(), index: idx, shuffle: sh });
  errStreak = 0;
  loadTrack(list[idx], true, 0);
}

export function shufflePlay(ids: string[]) {
  if (!ids.length) return;
  playTracks(ids, Math.floor(Math.random() * ids.length), { shuffle: true });
}

export function playOne(id: string) {
  playTracks([id], 0);
}

async function extendSimilar(): Promise<number> {
  const q = usePlayer.getState();
  const cur = getTrack(q.queue[q.index]);
  if (!cur.artist) return 0;
  try {
    const res = await searchTracks(primaryArtist(cur.artist), "songs");
    const have = new Set(q.queue);
    const recent = new Set(useLib.getState().recent.slice(0, 25).map((r) => r.id));
    let fresh = res.filter((t) => !have.has(t.id) && !recent.has(t.id) && !getTrack(t.id).bad);
    if (fresh.length < 4) fresh = res.filter((t) => !have.has(t.id));
    fresh = shuffle(fresh).slice(0, 14);
    if (!fresh.length) return 0;
    useLib.getState().upsert(fresh);
    const cq = usePlayer.getState();
    usePlayer.setState({ queue: [...cq.queue, ...fresh.map((t) => t.id)], orig: [...cq.orig, ...fresh.map((t) => t.id)] });
    toast(`Автомикс: добавил ${fresh.length} похожих треков`, "ok");
    return fresh.length;
  } catch {
    return 0;
  }
}

export function next(auto = false) {
  const q = usePlayer.getState();
  if (!q.queue.length) return;
  if (!auto) endSession("skip");
  if (auto && q.repeat === "one") {
    try {
      player?.seekTo(0, true);
      player?.playVideo();
      sess = null;
      if (curId) startSession(curId);
      lastT = 0;
    } catch {
      /* ignore */
    }
    return;
  }
  if (q.index + 1 < q.queue.length) return goto(q.index + 1);
  if (q.repeat === "all") return goto(0);
  if (useSettings.getState().autoplaySimilar) {
    useRT.setState({ state: "loading" });
    void extendSimilar().then((n) => {
      const c = usePlayer.getState();
      if (n > 0) goto(c.queue.length - n);
      else {
        useRT.setState({ state: "paused" });
        if (!auto) toast("Это последний трек в очереди");
      }
    });
    return;
  }
  if (!auto) toast("Это последний трек в очереди");
  else useRT.setState({ state: "paused", time: 0 });
}

export function prev() {
  const q = usePlayer.getState();
  const t = useRT.getState().time;
  if (t > 3 || q.index === 0) {
    seek(0);
    return;
  }
  endSession("switch");
  goto(q.index - 1);
}

export function jump(i: number) {
  endSession("skip");
  goto(i);
}

export function seek(sec: number) {
  if (!player || !ready) return;
  const d = useRT.getState().duration;
  const t = clamp(sec, 0, d > 0 ? d - 0.3 : sec);
  try {
    player.seekTo(t, true);
  } catch {
    /* ignore */
  }
  lastT = t;
  useRT.setState({ time: t });
}

export function seekRel(delta: number) {
  seek(useRT.getState().time + delta);
}

export function setShuffle(on: boolean) {
  const p = usePlayer.getState();
  if (on === p.shuffle) return;
  if (on) {
    const queue = [...p.queue.slice(0, p.index + 1), ...shuffle(p.queue.slice(p.index + 1))];
    usePlayer.setState({ shuffle: true, orig: p.queue.slice(), queue });
  } else {
    const cur = p.queue[p.index];
    const inQ = new Set(p.queue);
    const queue = p.orig.filter((id) => inQ.has(id));
    for (const id of p.queue) if (!queue.includes(id)) queue.push(id);
    const idx = Math.max(0, queue.indexOf(cur));
    usePlayer.setState({ shuffle: false, queue, index: idx });
  }
}

export function cycleRepeat() {
  const r = usePlayer.getState().repeat;
  usePlayer.setState({ repeat: r === "off" ? "all" : r === "all" ? "one" : "off" });
}

export function enqueueNext(ids: string[]) {
  const q = usePlayer.getState();
  if (!q.queue.length) return playTracks(ids, 0, { shuffle: false });
  const queue = q.queue.slice();
  queue.splice(q.index + 1, 0, ...ids);
  usePlayer.setState({ queue, orig: [...q.orig, ...ids] });
}

export function enqueueEnd(ids: string[]) {
  const q = usePlayer.getState();
  if (!q.queue.length) return playTracks(ids, 0, { shuffle: false });
  usePlayer.setState({ queue: [...q.queue, ...ids], orig: [...q.orig, ...ids] });
}

export function removeFromQueue(i: number) {
  const q = usePlayer.getState();
  if (i === q.index || i < 0 || i >= q.queue.length) return;
  const id = q.queue[i];
  const queue = q.queue.slice();
  queue.splice(i, 1);
  const oi = q.orig.indexOf(id);
  const orig = q.orig.slice();
  if (oi >= 0) orig.splice(oi, 1);
  usePlayer.setState({ queue, orig, index: i < q.index ? q.index - 1 : q.index });
}

export function clearUpcoming() {
  const q = usePlayer.getState();
  const queue = q.queue.slice(0, q.index + 1);
  usePlayer.setState({ queue, orig: q.orig.filter((id) => queue.includes(id)) });
}

export function setSleep(v: number | "end" | null) {
  if (v === null) useRT.setState({ sleep: null });
  else if (v === "end") useRT.setState({ sleep: { endOfTrack: true } });
  else useRT.setState({ sleep: { at: Date.now() + v * 60000 } });
}

export async function artistRadio(artist: string) {
  try {
    toast(`Запускаю радио: ${artist}`);
    const res = await searchTracks(artist, "songs");
    if (!res.length) return toast("Ничего не найдено", "warn");
    useLib.getState().upsert(res);
    shufflePlay(res.map((t) => t.id));
  } catch {
    toast("Не удалось найти треки — проверьте источник данных в настройках", "warn");
  }
}

export function coverUrlFor(t: Track, px: number) {
  return artUrl(t, px);
}
