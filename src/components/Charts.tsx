import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { fmtDur } from "../lib/format";
import type { Bar, HeatCell } from "../lib/statsCalc";
import { WD } from "../lib/statsCalc";

export function useCountUp(target: number, ms = 1100): number {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const loop = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - k, 4);
      const val = a + (target - a) * e;
      from.current = val;
      setV(val);
      if (k < 1) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

export function Ring({ value, size = 96, stroke = 10, children }: { value: number; size?: number; stroke?: number; children?: ReactNode }) {
  const id = useId().replace(/:/g, "");
  const [m, setM] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setM(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = m ? Math.min(1, Math.max(0, value)) : 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="color-mix(in srgb, var(--accent) 55%, white)" />
            <stop offset="100%" stopColor="var(--accent)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: "stroke-dashoffset 1.4s cubic-bezier(.2,.9,.2,1)", filter: "drop-shadow(0 0 7px color-mix(in srgb, var(--accent) 70%, transparent))" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export function BarChart({ bars }: { bars: Bar[] }) {
  const max = Math.max(1, ...bars.map((b) => b.v));
  const many = bars.length > 14;
  const stepLabel = bars.length > 24 ? 5 : bars.length > 14 ? 3 : 1;
  return (
    <div>
      <div className="flex h-48 items-end gap-[3px] sm:gap-1.5">
        {bars.map((b, i) => (
          <div key={b.key} className="group relative flex h-full flex-1 flex-col justify-end">
            <div
              className="bar-grow w-full rounded-t-[7px]"
              style={{
                height: b.v > 0 ? `max(5px, ${(b.v / max) * 100}%)` : "4px",
                animationDelay: `${i * 22}ms`,
                background:
                  b.v === 0
                    ? "rgba(255,255,255,0.07)"
                    : b.current
                      ? "linear-gradient(180deg, color-mix(in srgb, var(--accent) 60%, white), var(--accent))"
                      : "linear-gradient(180deg, color-mix(in srgb, var(--accent) 75%, white 10%) 0%, color-mix(in srgb, var(--accent) 28%, transparent) 100%)",
                boxShadow: b.current && b.v > 0 ? "0 0 22px -4px var(--accent)" : undefined,
                borderRadius: b.v === 0 ? 4 : undefined,
              }}
            />
            <div className="glass glass-deep pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-xl px-3 py-1.5 text-[12px] font-semibold opacity-0 transition-opacity group-hover:opacity-100">
              <div className="text-white/50">{b.sub}</div>
              {b.v > 0 ? fmtDur(b.v) : "—"}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2.5 flex gap-[3px] sm:gap-1.5">
        {bars.map((b, i) => (
          <div key={b.key} className={`flex-1 text-center text-[11px] font-medium ${b.current ? "text-white" : "text-white/40"}`}>
            {!many || i % stepLabel === 0 || b.current ? <span className={many ? "inline-block -translate-x-[0px]" : ""}>{b.label}</span> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

const MONTHS = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

export function Heatmap({ cols }: { cols: HeatCell[][] }) {
  const max = Math.max(1, ...cols.flat().map((c) => c.v));
  const level = (v: number) => (v <= 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)));
  return (
    <div className="overflow-x-auto no-scrollbar">
      <div className="min-w-[520px]">
        <div className="mb-1.5 grid gap-[3px]" style={{ gridTemplateColumns: `22px repeat(${cols.length}, minmax(0,1fr))` }}>
          <span />
          {cols.map((c, i) => {
            const d = Number(c[0].key.slice(8));
            const m = Number(c[0].key.slice(5, 7)) - 1;
            return (
              <span key={i} className="whitespace-nowrap text-[10.5px] font-medium text-white/40">
                {d <= 7 ? MONTHS[m] : ""}
              </span>
            );
          })}
        </div>
        <div className="grid gap-[3px]" style={{ gridTemplateColumns: `22px repeat(${cols.length}, minmax(0,1fr))` }}>
          <div className="grid grid-rows-7 gap-[3px] text-[10px] font-medium text-white/35">
            {WD.map((d, i) => (
              <span key={d} className="flex items-center">
                {i % 2 === 0 ? d : ""}
              </span>
            ))}
          </div>
          {cols.map((col, ci) => (
            <div key={ci} className="grid grid-rows-7 gap-[3px]">
              {col.map((c) => {
                const l = level(c.v);
                return (
                  <div
                    key={c.key}
                    title={c.future ? "" : `${c.label}: ${c.v > 0 ? fmtDur(c.v) : "тишина"}`}
                    className="aspect-square rounded-[5px] transition-transform duration-200 hover:z-10 hover:scale-150"
                    style={{
                      background: c.future ? "transparent" : l === 0 ? "rgba(255,255,255,0.065)" : `color-mix(in srgb, var(--accent) ${18 + l * 20}%, transparent)`,
                      boxShadow: l === 4 ? "0 0 10px -1px var(--accent), inset 0 1px 0.5px rgba(255,255,255,0.4)" : l > 0 ? "inset 0 1px 0.5px rgba(255,255,255,0.18)" : "inset 0 0 0 1px rgba(255,255,255,0.04)",
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function HourChart({ hours }: { hours: number[] }) {
  const id = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const W = 480;
  const H = 150;
  const base = 124;
  const top = 18;
  const max = Math.max(1, ...hours);
  const pts = hours.map((v, i) => [(i / 23) * W, base - (v / max) * (base - top)] as const);
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = Math.min(base, p1[1] + (p2[1] - p0[1]) / 6);
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = Math.min(base, p2[1] - (p3[1] - p1[1]) / 6);
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2[0]} ${p2[1]}`;
  }
  const area = `${d} L ${W} ${base} L 0 ${base} Z`;
  const peak = hours.indexOf(max);
  const active = hover ?? (max > 1 ? peak : null);
  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none overflow-visible"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setHover(Math.max(0, Math.min(23, Math.round(((e.clientX - r.left) / r.width) * 23))));
        }}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((k) => (
          <line key={k} x1="0" x2={W} y1={base - k * (base - top)} y2={base - k * (base - top)} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 5" />
        ))}
        <path d={area} fill={`url(#${id})`} />
        <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 6px var(--accent))" }} />
        {active != null && max > 1 && (
          <g>
            <line x1={pts[active][0]} x2={pts[active][0]} y1={pts[active][1]} y2={base} stroke="rgba(255,255,255,0.35)" strokeDasharray="2 3" />
            <circle cx={pts[active][0]} cy={pts[active][1]} r="5.5" fill="#fff" stroke="var(--accent)" strokeWidth="3" />
            <g transform={`translate(${Math.min(W - 50, Math.max(50, pts[active][0]))}, ${Math.max(12, pts[active][1] - 22)})`}>
              <rect x="-48" y="-13" width="96" height="24" rx="12" fill="rgba(20,20,26,0.85)" stroke="rgba(255,255,255,0.2)" />
              <text textAnchor="middle" y="3" fontSize="11.5" fontWeight="600" fill="#fff">
                {String(active).padStart(2, "0")}:00 · {fmtDur(hours[active], true)}
              </text>
            </g>
          </g>
        )}
        {[0, 6, 12, 18, 23].map((h) => (
          <text key={h} x={(h / 23) * W} y={H - 6} textAnchor={h === 0 ? "start" : h === 23 ? "end" : "middle"} fontSize="11" fill="rgba(255,255,255,0.4)" fontWeight="500">
            {String(h).padStart(2, "0")}:00
          </text>
        ))}
      </svg>
    </div>
  );
}

export function WeekdayBars({ wdays }: { wdays: number[] }) {
  const max = Math.max(1, ...wdays);
  const top = wdays.indexOf(Math.max(...wdays));
  return (
    <div className="space-y-2.5">
      {WD.map((d, i) => (
        <div key={d} className="flex items-center gap-3">
          <span className={`w-6 text-[13px] font-semibold ${i === top && max > 1 ? "text-white" : "text-white/50"}`}>{d}</span>
          <div className="h-[10px] flex-1 overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="h-full rounded-full"
              style={{
                width: `${(wdays[i] / max) * 100}%`,
                background: i === top && max > 1 ? "linear-gradient(90deg, color-mix(in srgb, var(--accent) 60%, white), var(--accent))" : "rgba(255,255,255,0.35)",
                transition: "width 1s cubic-bezier(.2,.9,.2,1)",
              }}
            />
          </div>
          <span className="w-[72px] text-right text-[12.5px] tabular-nums text-white/45">{wdays[i] > 0 ? fmtDur(wdays[i], true) : "—"}</span>
        </div>
      ))}
    </div>
  );
}
