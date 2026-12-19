import { useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { clamp } from "../lib/format";

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)} />;
}

export function Slider({
  value,
  onChange,
  onCommit,
  buffer,
  accent,
  className = "",
  label,
}: {
  value: number;
  onChange?: (v: number) => void;
  onCommit?: (v: number) => void;
  buffer?: number;
  accent?: boolean;
  className?: string;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);
  const [local, setLocal] = useState<number | null>(null);
  const calc = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width, 0, 1);
  };
  const v = clamp(local ?? value, 0, 1);
  return (
    <div
      ref={ref}
      role="slider"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      tabIndex={0}
      className={`slider ${drag ? "drag" : ""} ${accent ? "accent" : ""} ${className}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(true);
        const x = calc(e);
        setLocal(x);
        onChange?.(x);
      }}
      onPointerMove={(e) => {
        if (!drag) return;
        const x = calc(e);
        setLocal(x);
        onChange?.(x);
      }}
      onPointerUp={(e) => {
        if (!drag) return;
        setDrag(false);
        const x = calc(e);
        setLocal(null);
        onCommit?.(x);
      }}
      onPointerCancel={() => {
        setDrag(false);
        setLocal(null);
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 0.1 : 0.03;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") {
          e.preventDefault();
          const x = clamp(v + step, 0, 1);
          onChange?.(x);
          onCommit?.(x);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
          e.preventDefault();
          const x = clamp(v - step, 0, 1);
          onChange?.(x);
          onCommit?.(x);
        }
      }}
    >
      <div className="trk">
        {buffer != null && <div className="buf" style={{ width: `${buffer * 100}%` }} />}
        <div className="fill" style={{ width: `${v * 100}%` }} />
      </div>
      <div className="thumb" style={{ left: `${v * 100}%` }} />
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  id,
  className = "",
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  id: string;
  className?: string;
}) {
  return (
    <div className={`glass-thin relative inline-flex rounded-full p-1 ${className}`}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`relative z-10 h-8 flex-1 whitespace-nowrap rounded-full px-4 text-[13.5px] font-semibold transition-colors ${value === o.value ? "text-black" : "text-white/70 hover:text-white"}`}
        >
          {value === o.value && (
            <motion.span
              layoutId={`seg-${id}`}
              className="absolute inset-0 -z-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(255,255,255,0.5)]"
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
            />
          )}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Spinner({ size = 18 }: { size?: number }) {
  return (
    <svg className="spin" width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between px-1">
      <h2 className="text-[22px] font-bold tracking-[-0.025em]">{children}</h2>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4 pt-2">
      <div className="min-w-0">
        <h1 className="title-xl text-grad">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[15px] text-white/55">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="glass mx-auto flex max-w-xl flex-col items-center rounded-[32px] px-8 py-12 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-[22px] bg-white/10 text-white/90 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.4)]">{icon}</div>
      <h3 className="text-xl font-bold tracking-tight">{title}</h3>
      <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-white/55">{text}</p>
      {children && <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
  );
}
