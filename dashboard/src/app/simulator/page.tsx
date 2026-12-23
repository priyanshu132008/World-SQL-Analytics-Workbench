"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { Badge, Card, DataTable, PageHeader } from "@/components/ui";
import { fmt } from "@/lib/format";
import type { ResultSet } from "@/lib/client";

type CityRow = [number, string, string, string, string, number];

type AuditEntry = {
  audit_id: number; city_name: string; country: string; country_code: string;
  old_population: number; new_population: number; population_delta: number;
  changed_by: string; changed_at: string;
};

export default function SimulatorPage() {
  const [cities, setCities] = useState<CityRow[]>([]);
  const [cityQuery, setCityQuery] = useState("");
  const [selected, setSelected] = useState<{ id: number; name: string; population: number } | null>(null);
  const [newPop, setNewPop] = useState("");
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadCities = useCallback(async () => {
    try {
      const r: ResultSet = await api("run_task", { taskId: "2.1", pageSize: 500 });
      const all = r.rows as CityRow[];
      setCities(all);
      selectCity(all.find((c) => c[1] === "Mumbai (Bombay)") ?? all.find((c) => c[1] === "Kabul") ?? all[0]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  function selectCity(row: CityRow) {
    setSelected({ id: Number(row[0]), name: String(row[1]), population: Number(row[5]) });
    setNewPop(String(row[5]));
  }

  async function refreshAudit() {
    try {
      const r = await api("get_audit");
      setAudit((r as { audit: AuditEntry[] }).audit);
    } catch {
      /* first paint without ledger is fine */
    }
  }

  useEffect(() => {
    loadCities().then(refreshAudit);
  }, [loadCities]);

  async function apply() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await api("update_city_population", { cityId: selected.id, newPopulation: Number(newPop) });
      setAudit(res.audit ?? []);
      setMessage(
        res.changed
          ? `Update applied — ${res.city.name} is now at ${fmt(res.city.population)}.`
          : res.message ?? "No change to audit.",
      );
      setCities((prev) =>
        prev.map((c) => (Number(c[0]) === res.city.id ? ([c[0], c[1], c[2], c[3], c[4], res.city.population] as CityRow) : c)),
      );
      setSelected({ id: res.city.id, name: res.city.name, population: res.city.population });
      setNewPop(String(res.city.population));
      refreshAudit();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function resetBaseline() {
    setBusy(true);
    setError(null);
    try {
      const res = await api("reset_audit", { confirm: true });
      setMessage(res.message);
      setAudit(res.audit ?? []);
      loadCities();
      refreshAudit();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const matches = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    if (!q) return cities.slice(0, 40);
    return cities.filter((c) => c[1].toLowerCase().includes(q) || c[2].toLowerCase().includes(q)).slice(0, 40);
  }, [cities, cityQuery]);

  const delta = selected && newPop !== "" ? Number(newPop) - selected.population : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Population Change Simulator"
        subtitle="Move a city's population and the register records every change in an audit log — who changed what, when, and by how much."
      />

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>
      )}

      <div className="grid min-w-0 max-w-full items-start gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        {/* Left — editor */}
        <Card title="Edit a city's population" desc="Search the urban register, set a new figure, apply.">
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pick a city</label>
          <input
            value={cityQuery}
            onChange={(e) => setCityQuery(e.target.value)}
            placeholder="Search by city or country…"
            className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1E40AF]"
          />
          <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-[#E2E8F0]">
            {matches.map((c, i) => (
              <button
                key={`${c[0]}-${i}`}
                onClick={() => selectCity(c)}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-[#F0F6FF] ${
                  selected && Number(c[0]) === selected.id ? "bg-[#DBEAFE]" : ""
                }`}
              >
                <span className="min-w-0 truncate">
                  <span className="font-medium">{c[1]}</span>
                  <span className="ml-2 text-xs text-slate-500">{c[2]}</span>
                </span>
                <span className="shrink-0 text-xs tabular-nums text-slate-500">{fmt(c[5])}</span>
              </button>
            ))}
          </div>

          <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-slate-50 p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Current population</div>
            <div className="mt-0.5 text-2xl font-bold tabular-nums">
              {selected ? selected.population.toLocaleString("en-US") : "—"}
            </div>
            <div className="text-sm text-slate-500">{selected ? selected.name : ""}</div>

            <div className="mt-4 flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">New population</label>
                <input
                  type="number"
                  min={0}
                  value={newPop}
                  onChange={(e) => setNewPop(e.target.value)}
                  className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1E40AF]"
                />
              </div>
              <span
                className={`mt-6 shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${
                  delta > 0
                    ? "bg-emerald-100 text-emerald-800"
                    : delta < 0
                      ? "bg-red-100 text-red-700"
                      : "bg-slate-100 text-slate-500"
                }`}
              >
                {delta > 0 ? "+" : ""}
                {delta.toLocaleString("en-US")}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-2">
              {([
                { label: "+100,000", fn: () => selected && setNewPop(String(selected.population + 100000)) },
                { label: "+5%", fn: () => selected && setNewPop(String(Math.round(selected.population * 1.05))) },
                { label: "−100,000", fn: () => selected && setNewPop(String(Math.max(0, selected.population - 100000))) },
              ]).map(({ label, fn }) => (
                <button
                  key={label}
                  onClick={fn}
                  disabled={!selected}
                  className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 transition-colors hover:border-[#1E40AF] hover:text-[#1E40AF] disabled:opacity-40"
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              onClick={apply}
              disabled={busy || !selected}
              className="mt-4 w-full cursor-pointer rounded-lg bg-[#1E40AF] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1e3a8a] disabled:opacity-50"
            >
              {busy ? "Applying…" : "Apply Population Update"}
            </button>
          </div>
        </Card>

        {/* Right — audit log */}
        <Card
          title="Population Change Audit Log"
          desc="Every applied change, newest first — recorded the moment it happens."
          right={
            <button
              onClick={resetBaseline}
              disabled={busy}
              className="cursor-pointer rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:opacity-40"
            >
              Reset baseline
            </button>
          }
        >
          {audit.length === 0 ? (
            <p className="rounded-lg bg-[#F0F6FF] px-3 py-6 text-center text-sm text-slate-500">
              No population changes yet — apply an update on the left and it will appear here
              instantly, recorded by the live audit trigger.
            </p>
          ) : (
            <div className="min-w-0 max-w-full overflow-x-auto">
              <DataTable
                cols={[
                  { key: "id", label: "Audit ID", align: "right" },
                  { key: "city", label: "City" },
                  { key: "country", label: "Country" },
                  { key: "old", label: "Previous", align: "right" },
                  { key: "new", label: "New", align: "right" },
                  { key: "delta", label: "Net change", align: "right" },
                  { key: "by", label: "Updated by" },
                  { key: "at", label: "Timestamp" },
                ]}
                rows={audit.map((a) => [
                  a.audit_id,
                  <span key="c" className="font-medium">{a.city_name}</span>,
                  a.country ?? a.country_code,
                  fmt(a.old_population),
                  fmt(a.new_population),
                  <Badge key="d" tone={a.population_delta > 0 ? "green" : "red"}>
                    {a.population_delta > 0 ? "+" : ""}
                    {a.population_delta.toLocaleString("en-US")}
                  </Badge>,
                  <span key="b" className="text-xs">{a.changed_by}</span>,
                  <span key="t" className="text-xs">{a.changed_at}</span>,
                ])}
              />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
