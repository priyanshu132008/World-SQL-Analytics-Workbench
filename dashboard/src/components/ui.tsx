"use client";

import { api, type ResultSet } from "@/lib/client";

export function PageHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className="min-w-0 max-w-full">
      <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
      <p className="mt-1 max-w-3xl min-w-0 text-sm text-slate-500">{subtitle}</p>
    </header>
  );
}

export function KpiCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
      <div className="truncate text-2xl font-bold tabular-nums">{value}</div>
      <div className="mt-1 truncate text-xs font-medium text-slate-500">{label}</div>
      {hint && <div className="mt-0.5 truncate text-[11px] text-slate-400">{hint}</div>}
    </div>
  );
}

export function Card({ title, desc, children, right }: {
  title: string; desc?: string; children: React.ReactNode; right?: React.ReactNode;
}) {
  return (
    <section className="min-w-0 max-w-full rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold sm:text-base">{title}</h2>
          {desc && <p className="mt-0.5 text-xs text-slate-500">{desc}</p>}
        </div>
        {right && <div className="min-w-0 max-w-full">{right}</div>}
      </div>
      <div className="min-w-0 max-w-full p-4">{children}</div>
    </section>
  );
}

/** Horizontal share bar (identity via row label, value labeled at the end). */
export function ShareBar({ pct, strong, tone = "blue" }: { pct: number; strong?: boolean; tone?: "blue" | "amber" }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-200 ${
            tone === "amber" ? "bg-[#D97706]" : strong ? "bg-[#1E40AF]" : "bg-[#3B82F6]"
          }`}
          style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
        />
      </div>
      <span className="w-14 shrink-0 text-right text-xs tabular-nums text-slate-500">{pct.toFixed(2)}%</span>
    </div>
  );
}

export function Badge({ children, tone }: { children: React.ReactNode; tone: "blue" | "amber" | "green" | "red" | "gray" }) {
  const tones = {
    blue: "bg-[#DBEAFE] text-[#1E40AF]",
    amber: "bg-[#FEF3C7] text-[#B45309]",
    green: "bg-emerald-100 text-emerald-800",
    red: "bg-red-100 text-red-700",
    gray: "bg-slate-100 text-slate-600",
  } as const;
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function DataTable({ cols, rows, empty = "No rows." }: { cols: { key: string; label: string; align?: "left" | "right" }[]; rows: React.ReactNode[][]; empty?: string }) {
  return (
    <div className="min-w-0 max-w-full overflow-x-auto">
      <table className="w-full min-w-0 text-sm">
        <thead>
          <tr className="border-b border-[#E2E8F0] text-left text-xs uppercase tracking-wide text-slate-500">
            {cols.map((c) => (
              <th key={c.key} className={`px-3 py-2 font-semibold ${c.align === "right" ? "text-right" : "text-left"}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={`border-b border-[#F1F5F9] transition-colors duration-150 hover:bg-[#F0F6FF]`}>
              {r.map((cell, j) => (
                <td key={j} className={`min-w-0 max-w-full px-3 py-2 ${cols[j]?.align === "right" ? "text-right tabular-nums" : ""} ${cell === "" ? "" : ""}`}>
                  <div className="truncate" title={typeof cell === "string" && cell.length > 40 ? cell : undefined}>
                    {cell}
                  </div>
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td className="px-3 py-8 text-center text-slate-400" colSpan={cols.length}>{empty}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function RunButton({ onClick, running, label = "Run", small }: {
  onClick: () => void; running?: boolean; label?: string; small?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={running}
      className={`cursor-pointer rounded-lg bg-[#1E40AF] font-semibold text-white transition-colors duration-200 hover:bg-[#1e3a8a] disabled:opacity-50 ${
        small ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"
      }`}
    >
      {running ? "Running…" : label}
    </button>
  );
}

export type { ResultSet };
export { api };
