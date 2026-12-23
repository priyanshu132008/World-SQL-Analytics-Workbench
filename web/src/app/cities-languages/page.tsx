"use client";

import { useEffect, useMemo, useState } from "react";
import { api, downloadCsv } from "@/lib/client";
import { Badge, Card, DataTable, PageHeader, RunButton, ShareBar } from "@/components/ui";
import { fmt, fmtPop } from "@/lib/format";
import type { ResultSet } from "@/lib/client";

type Country = { code: string; name: string };

export default function CitiesLanguagesPage() {
  const [countries, setCountries] = useState<Country[]>([]);
  const [countryCode, setCountryCode] = useState("IND");
  const [countryQuery, setCountryQuery] = useState("");
  const [cities5, setCities5] = useState<ResultSet | null>(null);
  const [running5, setRunning5] = useState(false);

  const [langMode, setLangMode] = useState<"ALL" | "ONE">("ALL");
  const [langCountry, setLangCountry] = useState("CHE");
  const [langData, setLangData] = useState<ResultSet | null>(null);
  const [langRunning, setLangRunning] = useState(false);

  const [capitals, setCapitals] = useState<ResultSet | null>(null);
  const [dedup, setDedup] = useState<ResultSet | null>(null);
  const [dedupPage, setDedupPage] = useState(0);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"capitals" | "citylanguage">("capitals");

  useEffect(() => {
    api("run_task", { taskId: "1.1", pageSize: 500 })
      .then((r: ResultSet) =>
        setCountries(
          (r.rows as [string, string][]).map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name)),
        ),
      )
      .catch(() => {});
    api("run_task", { taskId: "2.2", pageSize: 500 }).then(setCapitals).catch(() => {});
    api("run_task", { taskId: "2.3_dedup" }).then(setDedup).catch(() => {});
  }, []);

  async function runCities() {
    setRunning5(true);
    try {
      setCities5(await api("call_procedure", { name: "sp_top_cities_by_country", params: { countryCode } }));
    } catch {
      setCities5(null);
    } finally {
      setRunning5(false);
    }
  }
  useEffect(() => {
    runCities();
  }, [countryCode]); // eslint-disable-line react-hooks/exhaustive-deps

  async function runLang() {
    setLangRunning(true);
    try {
      setLangData(
        await api("call_procedure", {
          name: "sp_official_languages_per_country",
          params: { countryCode: langMode === "ALL" ? "ALL" : langCountry },
        }),
      );
    } catch {
      setLangData(null);
    } finally {
      setLangRunning(false);
    }
  }
  useEffect(() => {
    runLang();
  }, [langMode, langCountry]); // eslint-disable-line react-hooks/exhaustive-deps

  const countryMatches = useMemo(() => {
    const q = countryQuery.trim().toLowerCase();
    const base = q
      ? countries.filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
      : countries;
    return base.slice(0, 40);
  }, [countries, countryQuery]);
  const label = (c: string) => {
    const found = countries.find((x) => x.code === c);
    return found ? `${found.name} (${c})` : c;
  };

  const zeroCount = langData?.rows.filter((r) => Number(r[2]) === 0).length;
  const leaderRow = langData?.rows.filter((r) => Number(r[2]) > 0).sort((a, b) => Number(b[2]) - Number(a[2]))[0];

  const noCapital = (capitals?.rows ?? []).filter((r) => r[3] === "No Capital Listed");

  const dedupAll = dedup?.rows ?? [];
  const dedupShown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? dedupAll.filter((r) => r.some((c) => String(c ?? "").toLowerCase().includes(q)))
      : dedupAll;
    return filtered;
  }, [dedupAll, search]);
  const PAGE = 40;
  const pageRows = dedupShown.slice(dedupPage * PAGE, dedupPage * PAGE + PAGE);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cities & Languages"
        subtitle="The urban giants, language coverage, and the register's blind spots — the territories with no capital and no cities."
      />

      <Card
        title="A country's five largest cities"
        desc="Every listed city's share of the national urban population."
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <input
            value={countryQuery}
            onChange={(e) => setCountryQuery(e.target.value)}
            placeholder="Find a country…"
            className="w-44 min-w-0 rounded-md border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#1E40AF]"
          />
          <select
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            className="max-w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#1E40AF]"
          >
            {countryMatches.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
          <RunButton small running={running5} onClick={runCities} />
        </div>

        {cities5 && cities5.rows.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[...cities5.rows]
              .sort((a, b) => Number(b[3]) - Number(a[3]))
              .map((r, i) => {
                const share = Number(r[4] ?? 0);
                return (
                  <div key={i} className="min-w-0 rounded-lg border border-[#E2E8F0] bg-slate-50 p-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate text-sm font-semibold">{String(r[1])}</span>
                      <span className="shrink-0 text-xs tabular-nums text-slate-500">{fmtPop(Number(r[3]))}</span>
                    </div>
                    <div className="mt-1.5">
                      <ShareBar pct={share} strong={i === 0} />
                    </div>
                    <div className="mt-1 truncate text-[11px] text-slate-400">{String(r[2])}</div>
                  </div>
                );
              })}
          </div>
        ) : (
          <p className="text-sm text-slate-400">
            {cities5 ? "No cities recorded for this country." : "Loading…"}
          </p>
        )}
      </Card>

      <Card
        title="Official-language coverage"
        desc="How many official languages each of the 239 register entries records."
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {(
            [
              ["ALL", "All 239 entries"],
              ["ONE", "One country"],
            ] as const
          ).map(([mode, lab]) => (
            <button
              key={mode}
              onClick={() => setLangMode(mode)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors duration-200 ${
                langMode === mode ? "bg-[#1E40AF] text-white" : "bg-slate-100 text-slate-600 hover:bg-[#DBEAFE] hover:text-[#1E40AF]"
              }`}
            >
              {lab}
            </button>
          ))}
          {langMode === "ONE" && (
            <select
              value={langCountry}
              onChange={(e) => setLangCountry(e.target.value)}
              className="max-w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#1E40AF]"
            >
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          )}
          <RunButton small running={langRunning} onClick={runLang} />
          {langMode === "ALL" && zeroCount !== undefined && (
            <div className="flex flex-wrap gap-2">
              <Badge tone="amber">{zeroCount} territories list 0 official languages</Badge>
              {leaderRow && (
                <Badge tone="green">
                  {String(leaderRow[1])} leads with {fmt(leaderRow[2])}
                </Badge>
              )}
            </div>
          )}
        </div>

        {langData && (
          <DataTable
            cols={[
              { key: "code", label: "Code" },
              { key: "country", label: "Country" },
              { key: "count", label: "Official languages", align: "right" },
              { key: "flag", label: "Status" },
            ]}
            rows={langData.rows
              .slice(0, langMode === "ALL" ? 100 : undefined)
              .map((r) => {
                const n = Number(r[2]);
                return [
                  <span key="c" className="font-mono text-xs">{String(r[0])}</span>,
                  String(r[1]),
                  n,
                  n === 0 ? <Badge key="b" tone="amber">None recorded</Badge> : n >= 4 ? <Badge key="b" tone="green">Multilingual leader</Badge> : <Badge key="b" tone="gray">—</Badge>,
                ];
              })}
          />
        )}
        {langMode === "ALL" && langData && langData.rows.length > 100 && (
          <p className="mt-2 text-xs text-slate-400">
            Showing the first 100 of 239 entries —
            <button
              onClick={() => downloadCsv(langData.columns, langData.rows, "worldscope_language_coverage.csv")}
              className="ml-1 font-semibold text-[#1E40AF] hover:underline"
            >
              download the full CSV
            </button>
          </p>
        )}
      </Card>

      <Card
        title="Capitals & uninhabited territories"
        right={
          <div className="flex gap-1">
            {(
              [
                ["capitals", "Capitals directory"],
                ["citylanguage", "Country · city · language"],
              ] as const
            ).map(([key, lab]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === key ? "bg-[#1E40AF] text-white" : "bg-slate-100 text-slate-600 hover:bg-[#DBEAFE] hover:text-[#1E40AF]"
                }`}
              >
                {lab}
              </button>
            ))}
          </div>
        }
        desc={
          tab === "capitals"
            ? "Every register entry and its capital. Seven territories record no capital and no cities."
            : "One row per country: its recorded cities and spoken languages, deduplicated."
        }
      >
        {tab === "capitals" && capitals && (
          <>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge tone="red">{noCapital.length} territories with no capital &amp; no cities</Badge>
            </div>
            <DataTable
              cols={[
                { key: "code", label: "Code" },
                { key: "country", label: "Country" },
                { key: "continent", label: "Continent" },
                { key: "capital", label: "Capital" },
                { key: "population", label: "Population", align: "right" },
              ]}
              rows={(capitals.rows as (string | number | null)[][])
                .slice()
                .sort((a, b) => {
                  const aBlank = a[3] === "No Capital Listed" ? 1 : 0;
                  const bBlank = b[3] === "No Capital Listed" ? 1 : 0;
                  if (aBlank !== bBlank) return bBlank - aBlank;
                  return String(a[1]).localeCompare(String(b[1]));
                })
                .slice(0, 120)
                .map((r) => [
                  <span key="c" className="font-mono text-xs">{String(r[0])}</span>,
                  r[3] === "No Capital Listed" ? (
                    <span className="font-medium">{String(r[1])}</span>
                  ) : (
                    String(r[1])
                  ),
                  String(r[2]),
                  r[3] === "No Capital Listed" ? <Badge key="f" tone="red">Not recorded</Badge> : String(r[3]),
                  fmt(r[4]),
                ])}
            />
            <p className="mt-2 text-xs text-slate-400">
              Showing the register's largest 120 entries sorted with the unrecorded first —
              <button
                onClick={() => downloadCsv(capitals.columns, capitals.rows, "worldscope_capitals.csv")}
                className="ml-1 font-semibold text-[#1E40AF] hover:underline"
              >
                download the full 239-entry CSV
              </button>
            </p>
          </>
        )}

        {tab === "citylanguage" && dedup && (
          <>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge tone="blue">{dedupShown.length} countries listed</Badge>
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setDedupPage(0);
                }}
                placeholder="Search countries, cities or languages…"
                className="ml-auto w-56 min-w-0 rounded-md border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#1E40AF]"
              />
            </div>
            <DataTable
              cols={[
                { key: "code", label: "Code" },
                { key: "country", label: "Country" },
                { key: "cities", label: "Recorded cities", align: "right" },
                { key: "langs", label: "Languages spoken", align: "right" },
                { key: "list", label: "Languages spoken (list)" },
              ]}
              rows={pageRows.map((r) => [
                <span key="c" className="font-mono text-xs">{String(r[0])}</span>,
                String(r[1]),
                fmt(r[2]),
                fmt(r[3]),
                <span key="l">{String(r[5] ?? "—")}</span>,
              ])}
            />
            <div className="mt-2 flex items-center gap-3">
              <button
                disabled={dedupPage === 0}
                onClick={() => setDedupPage(dedupPage - 1)}
                className="cursor-pointer rounded border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:border-[#1E40AF] disabled:opacity-40"
              >
                ← Previous
              </button>
              <span className="text-xs text-slate-500">
                Page {dedupPage + 1} of {Math.max(1, Math.ceil(dedupShown.length / PAGE))}
              </span>
              <button
                disabled={(dedupPage + 1) * PAGE >= dedupShown.length}
                onClick={() => setDedupPage(dedupPage + 1)}
                className="cursor-pointer rounded border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:border-[#1E40AF] disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
