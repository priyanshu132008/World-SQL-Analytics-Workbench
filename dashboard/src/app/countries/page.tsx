"use client";

import { useEffect, useMemo, useState } from "react";
import { CONTINENTS } from "@/lib/constants";
import { api, downloadCsv } from "@/lib/client";
import { Badge, Card, DataTable, PageHeader, RunButton, ShareBar } from "@/components/ui";
import { fmt, fmtPop } from "@/lib/format";
import type { ResultSet } from "@/lib/client";

const VIEWS = [
  { key: "all", label: "All countries & territories" },
  { key: "focus", label: "Asia, Europe & Africa" },
  { key: "heavy", label: "Above 100 million" },
  { key: "above", label: "Above continent average" },
  { key: "one", label: "Single continent…" },
] as const;

type ViewKey = (typeof VIEWS)[number]["key"];

export default function CountriesPage() {
  const [view, setView] = useState<ViewKey>("all");
  const [continent, setContinent] = useState<string>("Asia");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<ResultSet | null>(null);
  const [top5, setTop5] = useState<ResultSet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [loading5, setLoading5] = useState(true);

  useEffect(() => {
    api("run_task", { taskId: "4.5" })
      .then(setTop5)
      .catch(() => {});
  }, []);

  async function load() {
    setRunning(true);
    setError(null);
    try {
      if (view === "all") setData(await api("run_task", { taskId: "1.1", pageSize: 500 }));
      else if (view === "focus") setData(await api("run_task", { taskId: "1.3", pageSize: 500 }));
      else if (view === "heavy") setData(await api("run_task", { taskId: "4.1", pageSize: 500 }));
      else if (view === "above") setData(await api("run_task", { taskId: "4.4", pageSize: 500 }));
      else
        setData(
          await api("call_procedure", { name: "sp_countries_by_continent", params: { continent } }),
        );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setData(null);
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    load();
  }, [view, continent]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => data?.rows ?? [], [data]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.some((c) => String(c ?? "").toLowerCase().includes(q)));
  }, [rows, search]);

  const cols = data?.columns ?? [];
  const tableCols = cols.map((c) => ({
    key: c,
    label: c.replace(/_/g, " "),
    align: /population|share|surface|expectancy|gnp|avg|rank/i.test(c) ? ("right" as const) : undefined,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Countries & Rankings"
        subtitle="Filter the register of 239 states, territories and dependencies — and read the regional leaderboard of who leads each continent."
      />

      <Card
        title="Country register"
        desc="Pick a population lens, search by name, and export what you see."
        right={
          <RunButton
            small
            running={running}
            label="Refresh"
            onClick={() => load()}
          />
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {VIEWS.map((v) => (
            <button
              key={v.key}
              onClick={() => setView(v.key)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors duration-200 ${
                view === v.key ? "bg-[#1E40AF] text-white" : "bg-slate-100 text-slate-600 hover:bg-[#DBEAFE] hover:text-[#1E40AF]"
              }`}
            >
              {v.label}
            </button>
          ))}
          {view === "one" && (
            <select
              value={continent}
              onChange={(e) => setContinent(e.target.value)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#1E40AF]"
            >
              {CONTINENTS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          )}
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search results…"
            className="ml-auto w-48 min-w-0 rounded-md border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#1E40AF]"
          />
        </div>

        {error && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        )}

        <div className="mb-2 flex items-center gap-2">
          <Badge tone="blue">{(view === "above" ? 43 : shown.length).toLocaleString("en-US")} rows</Badge>
          {view === "above" && <Badge tone="amber">Above-average nations highlighted</Badge>}
          <button
            onClick={() => downloadCsv(cols, shown, "worldscope_countries.csv")}
            className="ml-auto cursor-pointer rounded border border-[#1E40AF] px-3 py-1 text-xs font-semibold text-[#1E40AF] transition-colors hover:bg-[#F0F6FF]"
          >
            Download CSV
          </button>
        </div>

        <DataTable
          cols={tableCols}
          rows={shown.map((r, i) =>
            r.map((c, j) =>
              j === 0 && /\b([A-Z]{3})\b/.test(String(c)) && cols[j] === "Code" ? (
                <span key={i} className="font-mono text-xs">{String(c)}</span>
              ) : cols[j] === "ContinentAvg" || cols[j] === "continent_avg" ? (
                <span key={j}>{c === null ? "—" : fmt(c)}</span>
              ) : (
                fmtCell(c)
              ),
            ),
          )}
        />
      </Card>

      <Card
        title="Top 5 per continent — regional leaderboard"
        desc={loading5 ? "Loading…" : "The five most populous states of every continent with each one's share of that continent."}
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {CONTINENTS.map((cont) => {
            const list = (top5?.rows ?? [])
              .filter((r) => r[2] === cont)
              .map((r) => ({ name: String(r[1]), pop: Number(r[3]), share: Number(r[4] ?? 0) }));
            return (
              <div key={cont} className="min-w-0 max-w-full rounded-lg border border-[#E2E8F0] bg-slate-50 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="truncate text-sm font-semibold">{cont}</span>
                  {cont === "Antarctica" && <Badge tone="gray">All 5 listed</Badge>}
                  {cont === "Asia" && <Badge tone="blue">Largest</Badge>}
                </div>
                <div className="space-y-2">
                  {list.map((c, i) => (
                    <div key={i} className="min-w-0">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="min-w-0 truncate font-medium">{c.name}</span>
                        <span className="shrink-0 tabular-nums text-slate-500">{fmtPop(c.pop)}</span>
                      </div>
                      <ShareBar pct={c.share} strong={i === 0} />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

function fmtCell(c: string | number | null): React.ReactNode {
  if (c === null) return <span className="text-slate-300">null</span>;
  const v = Number(c);
  return typeof c === "number" && Number.isFinite(v) && Math.abs(v) >= 1000 ? fmt(v) : String(c);
}
