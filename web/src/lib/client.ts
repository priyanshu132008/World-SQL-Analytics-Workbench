/**
 * Shared fetch helper for the four workspaces.
 * POSTs whitelisted actions to /api/query and returns typed JSON.
 */

export type ResultSet = {
  columns: string[];
  rows: (string | number | null)[][];
  total?: number;
  page?: number;
  pageSize?: number;
};

export async function api(action: string, payload: Record<string, unknown> = {}) {
  const res = await fetch("/api/query", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...payload }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json;
}

/** Build a CSV file from a result set and trigger a download. */
export function downloadCsv(columns: string[], rows: (string | number | null)[][], filename: string) {
  const esc = (v: string | number | null) => {
    const s = v === null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [columns.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** 6,078,749,450 -> "6.08B"; 482,993,000 -> "482.99M" */
export function fmtPop(n: number): string {
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return n.toLocaleString("en-US");
}
