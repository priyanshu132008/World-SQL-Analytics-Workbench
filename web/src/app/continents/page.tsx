"use client";

import { useEffect, useState } from "react";
import { CONTINENTS } from "@/lib/constants";
import { api } from "@/lib/client";
import { Badge, Card, DataTable, PageHeader, RunButton } from "@/components/ui";
import { fmt, fmtPop } from "@/lib/format";
import type { ResultSet } from "@/lib/client";

export default function ContinentsPage() {
  const [continent, setContinent] = useState<string>("Asia");
  const [roster, setRoster] = useState<ResultSet | null>(null);
  const [running, setRunning] = useState(false);
  const [kpis, setKpis] = useState<ResultSet | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runRoster() {
    setRunning(true);
    setError(null);
    try {
      setRoster(await api("call_procedure", { name: "sp_countries_by_continent", params: { continent } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setRoster(null);
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    runRoster();
  }, [continent]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api("call_procedure", { name: "sp_continent_kpi_summary" })
      .then(setKpis)
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Continent Reports"
        subtitle="One roster per continent and a full scorecard of seven — country counts, totals, averages and the extremes on either end."
      />

      <Card
        title="Continent roster"
        desc="Every state & territory of one continent, largest population first."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={continent}
              onChange={(e) => setContinent(e.target.value)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#1E40AF]"
            >
              {CONTINENTS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <RunButton small running={running} onClick={runRoster} />
          </div>
        }
      >
        {error && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        )}
        {roster && (
          <DataTable
            cols={[
              { key: "code", label: "Code" },
              { key: "name", label: "Name" },
              { key: "region", label: "Region" },
              { key: "population", label: "Population", align: "right" },
              { key: "life", label: "Life expectancy", align: "right" },
              { key: "gnp", label: "GNP ($M)", align: "right" },
            ]}
            rows={roster.rows.map((r) => [
              <span key="c" className="font-mono text-xs">{String(r[0])}</span>,
              <span key="n" className="font-medium">{String(r[1])}</span>,
              String(r[2]),
              fmt(r[3]),
              r[4] === null ? "—" : String(r[4]),
              r[5] === null ? "—" : Number(r[5]).toFixed(1),
            ])}
          />
        )}
      </Card>

      <Card
        title="Seven-continent scorecard"
        desc="Countries, total and average population, and the largest & smallest single entries on each continent."
        right={<RunButton small running={false} label="Refresh" onClick={async () => setKpis(await api("call_procedure", { name: "sp_continent_kpi_summary" }))} />}
      >
        {kpis ? (
          <DataTable
            cols={[
              { key: "continent", label: "Continent" },
              { key: "countries", label: "Countries", align: "right" },
              { key: "total", label: "Total population", align: "right" },
              { key: "avg", label: "Avg population", align: "right" },
              { key: "largest", label: "Largest country" },
              { key: "smallest", label: "Smallest country" },
            ]}
            rows={kpis.rows.map((r) => {
              const total = Number(r[2]);
              return [
                <span key="c" className="flex items-center gap-2">
                  <span className="font-medium">{String(r[0])}</span>
                  {total > 500_000_000 && <Badge tone="blue">Over 500M</Badge>}
                  {total === 0 && <Badge tone="gray">Uninhabited</Badge>}
                </span>,
                fmt(r[1]),
                fmtPop(total),
                fmt(r[3]),
                String(r[6]),
                String(r[7]),
              ];
            })}
          />
        ) : (
          <p className="text-sm text-slate-400">Loading…</p>
        )}
      </Card>
    </div>
  );
}
