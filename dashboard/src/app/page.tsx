import { getOverview, DATASET_COUNTS } from "@/lib/world-engine";
import { Badge, Card, DataTable, KpiCard, PageHeader, ShareBar } from "@/components/ui";
import { fmt, fmtPop } from "@/lib/format";

export const dynamic = "force-static";

export default async function GlobalOverviewPage() {
  const data = await getOverview();
  const world = data.worldPopulation;

  const kpis: [string, string, string][] = [
    ["Countries & Territories", fmt(DATASET_COUNTS.country), "States, territories & dependencies"],
    ["Cities", fmt(DATASET_COUNTS.city), "Urban centres on record"],
    ["Language Records", fmt(DATASET_COUNTS.countrylanguage), "Spoken-language entries"],
    ["Global Population", fmtPop(world), "Across every territory"],
    ["Megacities over 5M", String(data.megacitiesCount), "Largest urban giants"],
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Global Overview"
        subtitle="One screen of plain-English takeaways from the complete world dataset — where the world's people live, who leads, and how urban the planet is."
      />

      <div className="grid min-w-0 max-w-full grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map(([label, value, hint]) => (
          <KpiCard key={label} label={label} value={value} hint={hint} />
        ))}
      </div>

      <Card
        title="Continent population & average size"
        desc="Share of world population, with each continent's average country beside it. The three continents above half a billion people are highlighted."
      >
        <DataTable
          cols={[
            { key: "continent", label: "Continent" },
            { key: "countries", label: "Countries", align: "right" },
            { key: "total", label: "Total population", align: "right" },
            { key: "share", label: "Share of world" },
          ]}
          rows={data.continents.map((row) => {
            const [continent, countries, total, avg] = row as [string, number, number, number, number, number];
            const share = (row[4] as number) ?? 0;
            const big = Number(total) > 500_000_000;
            return [
              <span key="c" className="flex items-center gap-2">
                <span className="font-medium">{continent}</span>
                {big && <Badge tone="blue">Over 500M</Badge>}
              </span>,
              fmt(countries),
              fmt(total),
              <div key="s" className="min-w-0">
                <ShareBar pct={share} strong={big} />
                <div className="text-[11px] text-slate-400">
                  avg country {fmtPop(avg)}
                </div>
              </div>,
            ];
          })}
        />
      </Card>

      <Card
        title="Top 10 countries above 100 million"
        desc="Each bar shows the country's share of its own continent — regional dominance, not global."
      >
        <DataTable
          cols={[
            { key: "rank", label: "#", align: "right" },
            { key: "country", label: "Country" },
            { key: "continent", label: "Continent" },
            { key: "population", label: "Population", align: "right" },
            { key: "share", label: "Share of continent" },
          ]}
          rows={data.top10.map((row, i) => {
            const [name, continent, population, share] = row as [string, string, number, string, string];
            return [
              i + 1,
              <span key="n" className="font-medium">{name}</span>,
              continent,
              fmtPop(population),
              <ShareBar key="s" pct={Number(share ?? 0)} strong={i < 2} />,
            ];
          })}
        />
      </Card>

      <Card
        title="Top megacities above 5 million"
        desc="The eight largest urban centres, led by Mumbai (Bombay)."
      >
        <DataTable
          cols={[
            { key: "city", label: "City" },
            { key: "country", label: "Country" },
            { key: "continent", label: "Continent" },
            { key: "population", label: "Population", align: "right" },
          ]}
          rows={data.megacities.map((row) => {
            const [city, country, continent, population] = row as [string, string, string, number];
            return [
              <span key="c" className="font-medium">{city}</span>,
              country,
              continent,
              fmt(population),
            ];
          })}
        />
      </Card>
    </div>
  );
}
