import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, ClipboardPaste, Clock, Copy, FileUp, Link2, ListMusic, Moon, Plus, Sparkles, Terminal, X } from "lucide-react";
import { toast, useLib, useUI, type ModalState } from "../lib/store";
import { playTracks } from "../lib/engine";
import { fetchMeta, fetchPlaylist, parseInput, SourceError } from "../lib/providers";
import { CONSOLE_SCRIPT, parseImportText, resolveItems } from "../lib/importers";
import { fmtDur, tracksWord } from "../lib/format";
import { nav } from "../lib/router";
import type { Track } from "../lib/types";
import { Cover, PlaylistCover } from "./Cover";
import { Spinner } from "./ui";
import { setSleep } from "../lib/engine";

function Frame({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <motion.div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-black/55 backdrop-blur-[6px]" onClick={onClose} />
      <motion.div
        role="dialog"
        aria-label={title}
        className={`glass glass-deep relative flex max-h-[92dvh] w-full flex-col rounded-t-[36px] sm:rounded-[36px] ${wide ? "sm:max-w-[640px]" : "sm:max-w-[440px]"}`}
        initial={{ y: 60, scale: 0.96, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: 40, scale: 0.97, opacity: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 34 }}
      >
        <div className="flex items-center justify-between px-6 pb-2 pt-5">
          <h3 className="text-[20px] font-bold tracking-[-0.02em]">{title}</h3>
          <button className="icon-btn glass-thin !h-9 !w-9" onClick={onClose} aria-label="Закрыть">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-[calc(24px+env(safe-area-inset-bottom))] pt-2">{children}</div>
      </motion.div>
    </motion.div>
  );
}

/* ───────────── import ───────────── */

interface Preview {
  name: string;
  tracks: Track[];
  listId?: string;
  missed?: number;
}

function ImportModal({ initialUrl, onClose }: { initialUrl?: string; onClose: () => void }) {
  const [tab, setTab] = useState<"link" | "file">("link");
  const [url, setUrl] = useState(initialUrl || "");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | undefined>();
  const [phase, setPhase] = useState<"idle" | "loading" | "preview" | "error">("idle");
  const [progress, setProgress] = useState<{ label: string; done: number; total: number } | null>(null);
  const [res, setRes] = useState<Preview | null>(null);
  const [name, setName] = useState("");
  const [err, setErr] = useState<{ title: string; text: string; code?: string } | null>(null);
  const [showScript, setShowScript] = useState(false);
  const [drag, setDrag] = useState(false);
  const run = useRef(0);
  const playlists = useLib((s) => s.playlists);

  useEffect(() => () => void (run.current = -1), []);

  const finish = (p: Preview) => {
    setRes(p);
    setName(p.name);
    setPhase("preview");
  };

  const runLink = async () => {
    const p = parseInput(url);
    if (!p.listId && !p.videoId) {
      setErr({ title: "Не похоже на ссылку YouTube", text: "Вставьте ссылку на плейлист или альбом из YouTube Music, например music.youtube.com/playlist?list=…" });
      setPhase("error");
      return;
    }
    const my = ++run.current;
    const stale = () => run.current !== my;
    setPhase("loading");
    setErr(null);
    try {
      if (p.listId) {
        setProgress({ label: "Ищу плейлист и загружаю треки…", done: 0, total: 0 });
        const r = await fetchPlaylist(p.listId, (n) => !stale() && setProgress({ label: "Загружаю треки…", done: n, total: 0 }));
        if (stale()) return;
        finish({ name: r.name, tracks: r.tracks, listId: p.listId });
      } else if (p.videoId) {
        const m = await fetchMeta(p.videoId);
        if (stale()) return;
        finish({ name: m ? m.title : "Трек", tracks: [{ id: p.videoId, title: m?.title || "Трек " + p.videoId, artist: m?.artist || "" }] });
      }
    } catch (e) {
      if (stale()) return;
      const code = e instanceof SourceError ? e.code : "none";
      if (code === "private")
        setErr({ code, title: "Плейлист приватный или пуст", text: "Приватные списки (и «Понравившиеся») нельзя прочитать по ссылке. Используйте вкладку «Скрипт / файл» — она работает с любыми плейлистами." });
      else if (code === "quota")
        setErr({ code, title: "Квота API исчерпана", text: "Дневной лимит вашего ключа YouTube Data API закончился. Попробуйте завтра или используйте вкладку «Скрипт / файл»." });
      else if (code === "notfound") setErr({ code, title: "Плейлист не найден", text: "Проверьте ссылку: плейлист удалён или ссылка неполная." });
      else
        setErr({
          code: "none",
          title: "Не удалось связаться с источниками",
          text: "Публичные серверы сейчас недоступны. Добавьте бесплатный ключ YouTube Data API в настройках или импортируйте через «Скрипт / файл» — это работает без серверов.",
        });
      setPhase("error");
    }
  };

  const runFile = async () => {
    const parsed = parseImportText(text, fileName);
    if (!parsed.items.length) {
      setErr({ title: "Ничего не распознано", text: "Вставьте данные из скрипта, ссылки на треки (по одной в строке), CSV из Google Takeout или список «Артист — Название»." });
      setPhase("error");
      return;
    }
    const my = ++run.current;
    const stale = () => run.current !== my;
    setPhase("loading");
    setErr(null);
    setProgress({ label: "Дополняю данные о треках…", done: 0, total: parsed.items.length });
    const r = await resolveItems(parsed.items, (done, total) => !stale() && setProgress({ label: "Дополняю данные о треках…", done, total }), stale);
    if (stale()) return;
    if (!r.tracks.length) {
      setErr({ title: "Не удалось найти треки", text: "Не получилось определить ни одного трека. Проверьте формат данных или подключение источников." });
      setPhase("error");
      return;
    }
    finish({ name: parsed.name || "Импортированный плейлист", tracks: r.tracks, missed: r.missed });
  };

  useEffect(() => {
    if (initialUrl && parseInput(initialUrl).listId) void runLink();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const readFile = async (f: File) => {
    setFileName(f.name);
    const t = await f.text();
    setText(t);
    toast(`Файл «${f.name}» загружен`, "ok");
  };

  const existing = res?.listId ? playlists.find((p) => p.listId === res.listId) : undefined;
  const fresh = existing && res ? res.tracks.filter((t) => !existing.ids.includes(t.id)).length : 0;
  const totalDur = res ? res.tracks.reduce((a, t) => a + (t.dur || 0), 0) : 0;

  const save = (play: boolean) => {
    if (!res) return;
    const ids = res.tracks.map((t) => t.id);
    useLib.getState().upsert(res.tracks);
    let pid: string;
    if (existing) {
      const added = useLib.getState().addToPlaylist(existing.id, ids);
      useLib.getState().markSynced(existing.id);
      pid = existing.id;
      toast(added ? `Обновлено: +${tracksWord(added)}` : "Плейлист уже актуален", "ok");
    } else {
      pid = useLib.getState().createPlaylist(name, ids, res.listId);
      toast(`Импортировано: ${tracksWord(ids.length)}`, "ok");
    }
    onClose();
    nav(`/playlist/${pid}`);
    if (play) playTracks(ids, 0);
  };

  return (
    <Frame title="Импорт плейлиста" onClose={onClose} wide>
      {phase !== "preview" && (
        <>
          <div className="glass-thin mb-5 grid grid-cols-2 rounded-full p-1">
            {(
              [
                ["link", "По ссылке", Link2],
                ["file", "Скрипт / файл", Terminal],
              ] as const
            ).map(([k, label, Icon]) => (
              <button
                key={k}
                onClick={() => {
                  setTab(k);
                  setPhase("idle");
                }}
                className={`flex h-10 items-center justify-center gap-2 rounded-full text-[14px] font-semibold transition-all ${tab === k ? "bg-white text-black shadow-lg" : "text-white/65 hover:text-white"}`}
              >
                <Icon size={16} /> {label}
              </button>
            ))}
          </div>

          {tab === "link" && phase !== "loading" && (
            <div className="space-y-4">
              <p className="text-[14.5px] leading-relaxed text-white/60">
                Откройте плейлист или альбом в YouTube Music → «Поделиться» → скопируйте ссылку и вставьте сюда. Подходят и обычные ссылки YouTube.
              </p>
              <div className="flex gap-2">
                <input
                  className="field"
                  placeholder="https://music.youtube.com/playlist?list=…"
                  value={url}
                  autoFocus
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && url.trim() && void runLink()}
                />
                <button
                  className="icon-btn glass-thin !h-[50px] !w-[50px] shrink-0"
                  aria-label="Вставить из буфера"
                  onClick={async () => {
                    try {
                      setUrl(await navigator.clipboard.readText());
                    } catch {
                      toast("Нет доступа к буферу обмена", "warn");
                    }
                  }}
                >
                  <ClipboardPaste size={20} />
                </button>
              </div>
              <button className="btn btn-accent w-full" disabled={!url.trim()} onClick={() => void runLink()}>
                <Sparkles size={18} /> Найти плейлист
              </button>
              <p className="text-center text-[12.5px] text-white/40">Приватные плейлисты и «Понравившиеся» импортируются через вкладку «Скрипт / файл».</p>
            </div>
          )}

          {tab === "file" && phase !== "loading" && (
            <div className="space-y-4">
              <div className="glass-thin rounded-3xl p-4">
                <button className="flex w-full items-center justify-between text-left" onClick={() => setShowScript((v) => !v)}>
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/12">
                      <Terminal size={18} />
                    </span>
                    <span>
                      <span className="block text-[15px] font-semibold">Скрипт для music.youtube.com</span>
                      <span className="block text-[12.5px] text-white/50">Работает с любыми плейлистами, включая приватные</span>
                    </span>
                  </span>
                  <span className="text-[13px] font-semibold text-[var(--accent)]">{showScript ? "Скрыть" : "Показать"}</span>
                </button>
                {showScript && (
                  <div className="mt-4 space-y-3 text-[14px] leading-relaxed text-white/70">
                    <ol className="list-decimal space-y-1.5 pl-5">
                      <li>Откройте нужный плейлист на music.youtube.com (в браузере на компьютере).</li>
                      <li>
                        Нажмите <b>F12</b> → вкладка <b>Console</b>. В Chrome сначала впишите <code className="rounded bg-white/10 px-1">allow pasting</code> и Enter.
                      </li>
                      <li>Вставьте скрипт и нажмите Enter — он сам прокрутит список и скопирует данные.</li>
                      <li>Вернитесь сюда и вставьте результат в поле ниже.</li>
                    </ol>
                    <div className="relative rounded-2xl bg-black/40 p-3 pr-12">
                      <pre className="code max-h-28 overflow-auto text-white/60">{CONSOLE_SCRIPT}</pre>
                      <button
                        className="icon-btn glass-thin absolute right-2 top-2 !h-9 !w-9"
                        aria-label="Скопировать скрипт"
                        onClick={() => navigator.clipboard.writeText(CONSOLE_SCRIPT).then(() => toast("Скрипт скопирован", "ok"), () => toast("Не удалось скопировать", "warn"))}
                      >
                        <Copy size={16} />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div
                onDragOver={(e) => (e.preventDefault(), setDrag(true))}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(false);
                  const f = e.dataTransfer.files[0];
                  if (f) void readFile(f);
                }}
                className={`rounded-3xl transition-all ${drag ? "ring-2 ring-[var(--accent)]" : ""}`}
              >
                <textarea
                  className="field !h-40 resize-none !py-3 !text-[14px]"
                  placeholder={"Вставьте сюда данные скрипта, ссылки на треки (по одной в строке), CSV из Google Takeout или список «Артист — Название»…"}
                  value={text}
                  onChange={(e) => (setText(e.target.value), setFileName(undefined))}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="chip cursor-pointer">
                  <FileUp size={15} /> Выбрать файл
                  <input type="file" accept=".csv,.json,.txt,text/*,application/json" className="hidden" onChange={(e) => e.target.files?.[0] && void readFile(e.target.files[0])} />
                </label>
                {fileName && <span className="chip !bg-transparent text-white/50">{fileName}</span>}
              </div>
              <button className="btn btn-accent w-full" disabled={!text.trim()} onClick={() => void runFile()}>
                <Sparkles size={18} /> Распознать
              </button>
            </div>
          )}

          {phase === "loading" && (
            <div className="flex flex-col items-center gap-4 py-10 text-center">
              <Spinner size={34} />
              <div className="text-[16px] font-semibold">{progress?.label}</div>
              {progress && progress.total > 0 ? (
                <div className="w-full max-w-xs">
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
                  </div>
                  <div className="mt-2 text-[13px] tabular-nums text-white/50">
                    {progress.done} из {progress.total}
                  </div>
                </div>
              ) : (
                progress &&
                progress.done > 0 && <div className="text-[13px] tabular-nums text-white/50">Найдено: {progress.done}</div>
              )}
              <button className="btn btn-ghost !h-9 text-white/60" onClick={() => (run.current++, setPhase("idle"))}>
                Отмена
              </button>
            </div>
          )}

          {phase === "error" && err && (
            <div className="mt-5 rounded-3xl border border-amber-300/20 bg-amber-300/[0.07] p-5">
              <div className="text-[16px] font-bold text-amber-200">{err.title}</div>
              <p className="mt-1.5 text-[14px] leading-relaxed text-white/65">{err.text}</p>
              {tab === "link" && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className="chip on" onClick={() => (setTab("file"), setPhase("idle"))}>
                    Скрипт / файл
                  </button>
                  <button
                    className="chip"
                    onClick={() => {
                      onClose();
                      nav("/settings");
                    }}
                  >
                    Настройки источников
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {phase === "preview" && res && (
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <div className="flex -space-x-5">
              {res.tracks.slice(0, 3).map((t) => (
                <Cover key={t.id} track={t} px={160} className="h-[72px] w-[72px] ring-2 ring-black/30" rounded="rounded-2xl" />
              )).reverse()}
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold uppercase tracking-wider text-emerald-300">Найдено</div>
              <div className="text-[19px] font-bold tracking-tight">{tracksWord(res.tracks.length)}</div>
              {totalDur > 0 && <div className="text-[13.5px] text-white/50">≈ {fmtDur(totalDur)}</div>}
            </div>
          </div>
          {!existing && (
            <div>
              <label className="mb-1.5 block px-1 text-[13px] font-medium text-white/50">Название плейлиста</label>
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          {existing && (
            <div className="rounded-2xl bg-white/[0.06] p-4 text-[14px] text-white/75">
              <div className="mb-1 flex items-center gap-2 font-semibold text-white">
                <Check size={16} className="text-emerald-300" /> Этот плейлист уже в медиатеке: «{existing.name}»
              </div>
              {fresh > 0 ? `Будет добавлено новых треков: ${fresh}` : "Новых треков нет — всё актуально."}
            </div>
          )}
          {!!res.missed && <div className="rounded-2xl bg-amber-300/10 p-3 text-[13.5px] text-amber-100/80">Не удалось найти {tracksWord(res.missed)} — они пропущены.</div>}
          <div className="max-h-52 overflow-y-auto rounded-2xl bg-black/20 p-1.5">
            {res.tracks.slice(0, 40).map((t) => (
              <div key={t.id} className="flex items-center gap-3 rounded-xl p-1.5">
                <Cover track={t} px={96} className="h-9 w-9" rounded="rounded-lg" />
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-medium">{t.title}</div>
                  <div className="truncate text-[12.5px] text-white/45">{t.artist}</div>
                </div>
              </div>
            ))}
            {res.tracks.length > 40 && <div className="px-3 py-2 text-[13px] text-white/40">и ещё {res.tracks.length - 40}…</div>}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button className="btn glass-thin sm:w-auto" onClick={() => setPhase("idle")}>
              <ArrowLeft size={17} /> Назад
            </button>
            <button className="btn glass-thin flex-1" onClick={() => save(false)}>
              {existing ? "Обновить" : "Сохранить"}
            </button>
            <button className="btn btn-accent flex-1" onClick={() => save(true)}>
              {existing ? "Обновить и слушать" : "Сохранить и слушать"}
            </button>
          </div>
        </div>
      )}
    </Frame>
  );
}

/* ───────────── playlist picker ───────────── */
function PickerModal({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const playlists = useLib((s) => s.playlists);
  const liked = useLib((s) => s.liked);
  return (
    <Frame title="Добавить в плейлист" onClose={onClose}>
      <div className="space-y-1">
        <button className="row flex w-full items-center gap-3 p-2 text-left" onClick={() => useUI.getState().openModal({ type: "name", mode: "create", ids })}>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--accent)]/90 text-white shadow-lg">
            <Plus size={24} />
          </div>
          <span className="text-[15.5px] font-semibold">Новый плейлист</span>
        </button>
        {ids.length === 1 && (
          <button
            className="row flex w-full items-center gap-3 p-2 text-left"
            onClick={() => {
              if (!liked.includes(ids[0])) useLib.getState().toggleLike(ids[0]);
              toast("В любимых", "ok");
              onClose();
            }}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-700 text-white">♥</div>
            <span className="text-[15.5px] font-semibold">Любимые треки</span>
          </button>
        )}
        {playlists.map((p) => (
          <button
            key={p.id}
            className="row flex w-full items-center gap-3 p-2 text-left"
            onClick={() => {
              const n = useLib.getState().addToPlaylist(p.id, ids);
              toast(n ? `Добавлено в «${p.name}»` : `Уже есть в «${p.name}»`, n ? "ok" : "info");
              onClose();
            }}
          >
            <PlaylistCover ids={p.ids} px={96} className="h-12 w-12" rounded="rounded-xl" />
            <div className="min-w-0">
              <div className="truncate text-[15.5px] font-semibold">{p.name}</div>
              <div className="text-[13px] text-white/50">{tracksWord(p.ids.length)}</div>
            </div>
          </button>
        ))}
      </div>
    </Frame>
  );
}

function NameModal({ m, onClose }: { m: Extract<ModalState, { type: "name" }>; onClose: () => void }) {
  const [v, setV] = useState(m.value || "");
  const submit = () => {
    const n = v.trim();
    if (!n) return;
    if (m.mode === "rename" && m.id) useLib.getState().renamePlaylist(m.id, n);
    else {
      const pid = useLib.getState().createPlaylist(n, m.ids || []);
      toast(m.ids?.length ? `Создан «${n}» и добавлен трек` : `Плейлист «${n}» создан`, "ok");
      if (!m.ids?.length) nav(`/playlist/${pid}`);
    }
    onClose();
  };
  return (
    <Frame title={m.mode === "rename" ? "Переименовать" : "Новый плейлист"} onClose={onClose}>
      <div className="space-y-4">
        <input className="field" autoFocus placeholder="Название" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
        <button className="btn btn-accent w-full" disabled={!v.trim()} onClick={submit}>
          {m.mode === "rename" ? "Сохранить" : "Создать"}
        </button>
      </div>
    </Frame>
  );
}

function ConfirmModal({ m, onClose }: { m: Extract<ModalState, { type: "confirm" }>; onClose: () => void }) {
  return (
    <Frame title={m.title} onClose={onClose}>
      <p className="mb-5 text-[15px] leading-relaxed text-white/65">{m.text}</p>
      <div className="flex gap-2">
        <button className="btn glass-thin flex-1" onClick={onClose}>
          Отмена
        </button>
        <button
          className={`btn flex-1 ${m.danger ? "bg-[#ff453a] text-white shadow-[0_8px_24px_-6px_rgba(255,69,58,0.7)]" : "btn-accent"}`}
          onClick={() => {
            onClose();
            m.onConfirm();
          }}
        >
          {m.label}
        </button>
      </div>
    </Frame>
  );
}

function SleepModal({ onClose }: { onClose: () => void }) {
  const opts: [string, number | "end" | null, typeof Clock][] = [
    ["15 минут", 15, Clock],
    ["30 минут", 30, Clock],
    ["45 минут", 45, Clock],
    ["1 час", 60, Clock],
    ["2 часа", 120, Clock],
    ["До конца трека", "end", ListMusic],
    ["Выключить таймер", null, X],
  ];
  return (
    <Frame title="Таймер сна" onClose={onClose}>
      <div className="mb-3 flex items-center gap-3 text-[14px] text-white/55">
        <Moon size={18} /> Музыка плавно затихнет и остановится.
      </div>
      <div className="space-y-1">
        {opts.map(([label, val, Icon]) => (
          <button
            key={label}
            className="row flex h-[52px] w-full items-center gap-3 px-3 text-left text-[16px] font-semibold"
            onClick={() => {
              setSleep(val);
              toast(val === null ? "Таймер выключен" : `Таймер сна: ${label.toLowerCase()}`, "ok");
              onClose();
            }}
          >
            <Icon size={19} className="text-white/60" /> {label}
          </button>
        ))}
      </div>
    </Frame>
  );
}

export function ModalHost() {
  const modal = useUI((s) => s.modal);
  const close = useUI((s) => s.closeModal);
  return (
    <AnimatePresence mode="wait">
      {modal && (
        <div key={modal.type + (modal.type === "name" ? modal.mode : "")}>
          {modal.type === "import" && <ImportModal initialUrl={modal.url} onClose={close} />}
          {modal.type === "picker" && <PickerModal ids={modal.ids} onClose={close} />}
          {modal.type === "name" && <NameModal m={modal} onClose={close} />}
          {modal.type === "confirm" && <ConfirmModal m={modal} onClose={close} />}
          {modal.type === "sleep" && <SleepModal onClose={close} />}
        </div>
      )}
    </AnimatePresence>
  );
}
