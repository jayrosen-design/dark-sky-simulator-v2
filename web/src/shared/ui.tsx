// Shared UI primitives for the apps (Dark Sky Simulator, WildSight planner, Public Art Policy Simulator; same night theme).
import type { KeyboardEvent, ReactNode } from "react";

/** Where an arrow, Home or End key moves in a row of n tabs or options; null for any other key. */
export function nextOption(key: string, i: number, n: number): number | null {
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  const step = key === "ArrowRight" || key === "ArrowDown" ? 1 : key === "ArrowLeft" || key === "ArrowUp" ? -1 : 0;
  return step ? (i + step + n) % n : null;
}
/** onKeyDown for a tablist or radiogroup: Tab reaches the chosen option, and the arrow keys choose another. */
export function arrowKeys(ev: KeyboardEvent<HTMLElement>) {
  if (ev.ctrlKey || ev.altKey || ev.metaKey) return;   // the browser's own shortcuts
  const all = [...ev.currentTarget.querySelectorAll<HTMLElement>("[role=tab], [role=radio]")];
  const i = all.indexOf(ev.target as HTMLElement), to = i < 0 ? null : nextOption(ev.key, i, all.length);
  if (to === null) return;
  ev.preventDefault();
  all[to].focus();
  all[to].click();
}

export function Card({ title, children, right, id, highlight }: { title?: ReactNode; children: ReactNode; right?: ReactNode; id?: string; highlight?: boolean }) {
  return (
    <section id={id} className={`rounded-xl border bg-ink-900/80 p-3 ${highlight ? "border-amber-400 ring-2 ring-amber-400/40" : "border-ink-700"}`}>
      {title && (
        <header className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-star-100">{title}</h2>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Slider({ label, value, min, max, step = 1, unit = "", format = (v) => `${v}${unit}`, onChange, hint }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string; format?: (v: number) => string; onChange: (v: number) => void; hint?: string;
}) {
  return (
    <label className="block py-1">
      <div className="flex justify-between text-xs text-star-300">
        <span>{label}</span>
        <span className="tabular-nums text-star-100">{format(value)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} aria-valuetext={format(value)}
        onChange={(ev) => onChange(Number(ev.target.value))} className="w-full accent-amber-400" />
      {hint && <p className="text-[11px] text-star-500">{hint}</p>}
    </label>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 py-1 text-sm">
      <input type="checkbox" checked={checked} onChange={(ev) => onChange(ev.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-400" />
      <span>
        {label}
        {hint && <span className="block text-[11px] text-star-500">{hint}</span>}
      </span>
    </label>
  );
}

export function Seg<T extends string | number>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string;
}) {
  const chosen = options.some((o) => o.value === value);
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={arrowKeys} className="flex flex-wrap gap-1">
      {options.map((o, i) => (
        <button key={String(o.value)} role="radio" aria-checked={o.value === value} tabIndex={o.value === value || (!chosen && i === 0) ? 0 : -1} onClick={() => onChange(o.value)}
          className={`rounded-md px-2 py-1 text-xs ${o.value === value ? "bg-amber-400 text-ink-950" : "bg-ink-800 text-star-300 hover:bg-ink-700"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub, id, highlight }: { label: string; value: ReactNode; sub?: ReactNode; id?: string; highlight?: boolean }) {
  return (
    <div id={id} className={`rounded-lg bg-ink-800/80 p-2 ${highlight ? "ring-2 ring-amber-400" : ""}`}>
      <div className="text-[11px] uppercase tracking-wide text-star-500">{label}</div>
      <div className="text-lg font-semibold tabular-nums text-star-100">{value}</div>
      {sub && <div className="text-[11px] text-star-500">{sub}</div>}
    </div>
  );
}

export const fmtInt = (n: number) => Math.round(n).toLocaleString("en-US");
export const fmtUsd = (n: number) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n).toLocaleString("en-US")}`);
export const fmtPct = (n: number, d = 1) => `${n >= 0 ? "+" : ""}${n.toFixed(d)}%`;
