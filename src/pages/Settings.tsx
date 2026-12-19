import { useState, type ReactNode } from "react";
import { Check, Download, ExternalLink, KeyRound, Keyboard, Palette, RefreshCw, Rocket, Trash2, Upload, Volume2, Wand2, Waves, Database, Target } from "lucide-react";
import { exportBackup, importBackup, toast, useLib, usePlayer, useRT, useSettings, useStats, useUI } from "../lib/store";
import { probeSource } from "../lib/providers";
import { dayKey } from "../lib/format";
import { PageHeader, Slider, Spinner, Switch } from "../components/ui";

function Group({ title, icon, children, desc }: { title: string; icon: ReactNode; children: ReactNode; desc?: string }) {
  return (
    <section className="fade-up">
      <div className="mb-2.5 flex items-center gap-2 px-3 text-[13px] font-semibold uppercase tracking-[0.12em] text-white/45">
        {icon} {title}
      </div>
      <div className="glass divide-y divide-white/[0.07] rounded-[30px] px-5 py-1.5 sm:px-6">{children}</div>
      {desc && <p className="mt-2.5 px-4 text-[13px] leading-relaxed text-white/40">{desc}</p>}
    </section>
  );
}

function Row({ title, desc, children, stack }: { title: string; desc?: string; children: ReactNode; stack?: boolean }) {
  return (
    <div className={`py-4 ${stack ? "space-y-3" : "flex items-center justify-between gap-4"}`}>
      <div className="min-w-0">
        <div className="text-[15.5px] font-semibold tracking-[-0.01em]">{title}</div>
        {desc && <div className="mt-0.5 text-[13.5px] leading-snug text-white/50">{desc}</div>}
      </div>
      {children}
    </div>
  );
}

const ACCENTS = ["#ff375f", "#ff9f0a", "#ffd60a", "#30d158", "#40c8e0", "#0a84ff", "#bf5af2", "#ff6482"];

export function Settings() {
  const s = useSettings();
  const source = useRT((r) => r.source);
  const [checking, setChecking] = useState(false);
  const [key, setKey] = useState(s.apiKey);
  const [help, setHelp] = useState(false);

  const check = async () => {
    setChecking(true);
    const r = await probeSource();
    setChecking(false);
    if (r.kind === "none") toast("Источники недоступны. Попробуйте API-ключ.", "warn");
    else toast(r.kind === "api" ? "YouTube Data API работает" : `Подключено: ${r.host}`, "ok");
  };

  const saveKey = async () => {
    s.set({ apiKey: key.trim() });
    await new Promise((r) => setTimeout(r, 30));
    await check();
  };

  const download = () => {
    const blob = new Blob([exportBackup()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `glass-music-backup-${dayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast("Резервная копия сохранена", "ok");
  };

  const fmtSec = (v: number) => (v === 0 ? "выкл." : `${v.toFixed(1).replace(".0", "")} с`);

  return (
    <div className="page space-y-8">
      <PageHeader title="Настройки" subtitle="Звук, автоматизация, внешний вид и данные" />

      <Group
        title="Источник данных"
        icon={<KeyRound size={15} />}
        desc="Сайт работает без сервера, поэтому поиск и импорт идут через публичные Piped-серверы (подбираются автоматически) или через ваш собственный бесплатный ключ YouTube Data API — он надёжнее. Ключ хранится только в вашем браузере."
      >
        <Row title="Текущий источник" desc={source.kind === "api" ? "YouTube Data API (ваш ключ)" : source.kind === "piped" ? `Piped · ${source.host}` : source.kind === "none" ? "Нет доступных источников" : "Ещё не проверялся"}>
          <button className="btn glass-thin !h-10" onClick={() => void check()} disabled={checking}>
            {checking ? <Spinner size={16} /> : <RefreshCw size={16} />} Проверить
          </button>
        </Row>
        <Row stack title="API-ключ YouTube Data API v3" desc="Необязательно. Лимит бесплатной квоты — около 100 поисков в сутки; импорт плейлистов почти ничего не стоит.">
          <div className="flex gap-2">
            <input className="field !h-12" type="password" autoComplete="off" placeholder="AIza…" value={key} onChange={(e) => setKey(e.target.value)} />
            <button className="btn btn-accent !h-12" onClick={() => void saveKey()} disabled={key.trim() === s.apiKey}>
              <Check size={17} /> Сохранить
            </button>
          </div>
          <button className="text-[13.5px] font-semibold text-[var(--accent)]" onClick={() => setHelp((v) => !v)}>
            {help ? "Скрыть инструкцию" : "Как получить ключ за 2 минуты?"}
          </button>
          {help && (
            <ol className="list-decimal space-y-1.5 rounded-2xl bg-black/25 p-4 pl-8 text-[13.5px] leading-relaxed text-white/65">
              <li>
                Откройте{" "}
                <a className="inline-flex items-center gap-1 font-semibold text-white underline decoration-white/30" href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer">
                  Google Cloud Console <ExternalLink size={12} />
                </a>{" "}
                и создайте проект.
              </li>
              <li>Нажмите «Включить» (Enable) для YouTube Data API v3.</li>
              <li>«Credentials» → «Create credentials» → «API key».</li>
              <li>Рекомендуется ограничить ключ по HTTP-referrer адресом вашего сайта на github.io.</li>
              <li>Вставьте ключ выше и нажмите «Сохранить».</li>
            </ol>
          )}
        </Row>
      </Group>

      <Group
        title="Звук"
        icon={<Volume2 size={15} />}
        desc="Звук воспроизводит официальный плеер YouTube — клиент не пережимает и не обрабатывает его (никаких лишних эквалайзеров и компрессоров), а только плавно регулирует громкость. Качество потока определяет сам YouTube (до ~160 кбит/с Opus / 128 кбит/с AAC)."
      >
        <Row title="Плавные переходы" desc="Мягкое появление и затухание звука — без щелчков и резких стыков">
          <Switch label="Плавные переходы" checked={s.fade} onChange={(v) => s.set({ fade: v })} />
        </Row>
        {s.fade && (
          <>
            <Row stack title={`Появление: ${fmtSec(s.fadeIn)}`}>
              <Slider label="Длительность появления" accent value={s.fadeIn / 5} onChange={(v) => s.set({ fadeIn: Math.round(v * 5 * 4) / 4 })} />
            </Row>
            <Row stack title={`Затухание в конце трека: ${fmtSec(s.fadeOut)}`}>
              <Slider label="Длительность затухания" accent value={s.fadeOut / 10} onChange={(v) => s.set({ fadeOut: Math.round(v * 10 * 2) / 2 })} />
            </Row>
          </>
        )}
        <Row title="Психоакустическая кривая громкости" desc="Ползунок громкости ощущается равномерно: тонкая подстройка на тихих уровнях">
          <Switch label="Кривая громкости" checked={s.curve} onChange={(v) => s.set({ curve: v })} />
        </Row>
        <Row title="Экономия трафика" desc="Видео скрыто и отрисовывается в минимальном окне — YouTube выбирает самый лёгкий видеопоток, звук не страдает. Включите «Видео» на экране плеера, если хотите смотреть клип.">
          <span className="chip !bg-emerald-400/15 !text-emerald-200">
            <Waves size={14} /> Авто
          </span>
        </Row>
      </Group>

      <Group title="Автоматизация" icon={<Wand2 size={15} />}>
        <Row title="Автомикс" desc="Когда очередь закончилась, добавить похожие треки того же артиста и продолжить">
          <Switch label="Автомикс" checked={s.autoplaySimilar} onChange={(v) => s.set({ autoplaySimilar: v })} />
        </Row>
        <Row title="Умная замена недоступных треков" desc="Если правообладатель запретил встраивание — найти другую версию или пропустить трек">
          <Switch label="Замена недоступных" checked={s.skipBroken} onChange={(v) => s.set({ skipBroken: v })} />
        </Row>
        <Row title="Горячие клавиши" desc="Пробел, ←/→, N/P, L, M, / и другие — см. ниже">
          <Switch label="Горячие клавиши" checked={s.hotkeys} onChange={(v) => s.set({ hotkeys: v })} />
        </Row>
        <Row title="Прочее" desc="Автоматически: возобновление сессии, подбор цветов по обложке, дозагрузка названий импортированных треков, подбор рабочего сервера, учёт статистики, управление с экрана блокировки.">
          <span />
        </Row>
      </Group>

      <Group title="Внешний вид" icon={<Palette size={15} />}>
        <Row title="Цвета по обложке" desc="Фон плавно подстраивается под играющий трек">
          <Switch label="Цвета по обложке" checked={s.dynamicColors} onChange={(v) => s.set({ dynamicColors: v })} />
        </Row>
        <Row stack title="Акцентный цвет">
          <div className="flex flex-wrap gap-3">
            {ACCENTS.map((c) => (
              <button
                key={c}
                aria-label={`Цвет ${c}`}
                onClick={() => s.set({ accent: c })}
                className="relative h-10 w-10 rounded-full transition-transform duration-300 [transition-timing-function:cubic-bezier(0.3,1.7,0.5,1)] hover:scale-110 active:scale-90"
                style={{ background: `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${c} 60%, white), ${c} 60%)`, boxShadow: `0 6px 18px -4px ${c}, inset 0 1px 1px rgba(255,255,255,0.5)` }}
              >
                {s.accent === c && <Check size={18} strokeWidth={3} className="absolute inset-0 m-auto" />}
              </button>
            ))}
          </div>
        </Row>
        <Row title="Упрощённое стекло" desc="Отключает размытие — для слабых устройств и экономии батареи">
          <Switch label="Упрощённое стекло" checked={s.reduceGlass} onChange={(v) => s.set({ reduceGlass: v })} />
        </Row>
        <Row title="Меньше анимации">
          <Switch label="Меньше анимации" checked={s.reduceMotion} onChange={(v) => s.set({ reduceMotion: v })} />
        </Row>
      </Group>

      <Group title="Статистика" icon={<Target size={15} />}>
        <Row stack title={`Дневная цель: ${s.dailyGoal} мин`} desc="Кольцо на главной и в статистике показывает прогресс">
          <Slider label="Дневная цель" accent value={(s.dailyGoal - 15) / 285} onChange={(v) => s.set({ dailyGoal: Math.round((15 + v * 285) / 15) * 15 })} />
        </Row>
      </Group>

      <Group title="Данные" icon={<Database size={15} />} desc="Всё хранится локально в браузере (localStorage). Если вы откроете сайт с другого устройства или адреса — перенесите данные через резервную копию.">
        <Row title="Резервная копия" desc="Плейлисты, любимые, статистика и настройки (без API-ключа)">
          <div className="flex gap-2">
            <button className="btn glass-thin !h-10" onClick={download}>
              <Download size={16} /> Экспорт
            </button>
            <label className="btn glass-thin !h-10 cursor-pointer">
              <Upload size={16} /> Импорт
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const ok = importBackup(await f.text());
                  toast(ok ? "Данные восстановлены" : "Файл не похож на резервную копию", ok ? "ok" : "warn");
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </Row>
        <Row title="Сбросить статистику" desc="Удалит всю историю прослушивания">
          <button
            className="btn glass-thin !h-10 text-[#ff6b6b]"
            onClick={() =>
              useUI.getState().openModal({ type: "confirm", title: "Сбросить статистику?", text: "Вся история и графики прослушивания будут удалены без возможности восстановления.", label: "Сбросить", danger: true, onConfirm: () => (useStats.getState().reset(), toast("Статистика сброшена")) })
            }
          >
            <Trash2 size={16} /> Сбросить
          </button>
        </Row>
        <Row title="Удалить все данные" desc="Плейлисты, любимые, историю, очередь и статистику">
          <button
            className="btn glass-thin !h-10 text-[#ff6b6b]"
            onClick={() =>
              useUI.getState().openModal({
                type: "confirm",
                title: "Удалить всё?",
                text: "Будут удалены все плейлисты, любимые треки, история, очередь и статистика.",
                label: "Удалить всё",
                danger: true,
                onConfirm: () => {
                  useLib.setState({ tracks: {}, playlists: [], liked: [], recent: [], searches: [] });
                  usePlayer.setState({ queue: [], orig: [], index: 0, pos: 0 });
                  useStats.getState().reset();
                  toast("Все данные удалены");
                },
              })
            }
          >
            <Trash2 size={16} /> Удалить
          </button>
        </Row>
      </Group>

      <Group title="Горячие клавиши" icon={<Keyboard size={15} />}>
        <div className="grid grid-cols-1 gap-x-8 py-3 sm:grid-cols-2">
          {[
            ["Пробел / K", "Играть / пауза"],
            ["N / P", "Следующий / предыдущий"],
            ["← / →", "Перемотка ±10 с"],
            ["↑ / ↓", "Громкость"],
            ["M", "Без звука"],
            ["L", "В любимые"],
            ["S / R", "Перемешать / повтор"],
            ["/", "Поиск"],
            ["Q", "Очередь и плеер"],
          ].map(([k, d]) => (
            <div key={k} className="flex items-center justify-between py-2 text-[14px]">
              <span className="text-white/60">{d}</span>
              <kbd className="rounded-lg bg-white/10 px-2 py-0.5 text-[12.5px] font-semibold shadow-[inset_0_-1px_0_rgba(255,255,255,0.12)]">{k}</kbd>
            </div>
          ))}
        </div>
      </Group>

      <Group title="Публикация на GitHub Pages" icon={<Rocket size={15} />}>
        <div className="space-y-2 py-4 text-[14px] leading-relaxed text-white/60">
          <p>Сборка (<code className="rounded bg-white/10 px-1">npm run build</code>) даёт единственный файл <code className="rounded bg-white/10 px-1">dist/index.html</code> — без серверной части и путей к ресурсам. Положите его в репозиторий (ветка <code className="rounded bg-white/10 px-1">gh-pages</code> или папка <code className="rounded bg-white/10 px-1">/docs</code>) и включите Pages.</p>
          <p>Навигация построена на hash-адресах (<code className="rounded bg-white/10 px-1">#/stats</code>), поэтому обновление страницы и кнопка «Назад» работают без настроек сервера.</p>
        </div>
      </Group>
    </div>
  );
}
