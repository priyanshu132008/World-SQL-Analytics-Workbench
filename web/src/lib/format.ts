/** Pure number formatters — safe to import from server AND client modules. */

export const fmt = (n: number | string | null | undefined): string =>
  n === null || n === undefined ? "—" : Number(n).toLocaleString("en-US");

export const fmtPop = (n: number | string | null | undefined): string => {
  if (n === null || n === undefined) return "—";
  const v = Number(n);
  if (Math.abs(v) >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (Math.abs(v) >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toLocaleString("en-US");
};
