/**
 * Sliding-window per-IP rate limiter (in-memory), namespaced per endpoint:
 *   /api/query   → 60 requests/minute
 *   /api/analyst → 10 requests/minute
 */

const WINDOW_MS = 60_000;

type Hit = { timestamps: number[] };
const hits = new Map<string, Hit>();

export function checkRateLimit(
  ip: string,
  key: string,
  limit: number,
): { ok: boolean; remaining: number; retryAfterSeconds: number } {
  const bucket = `${key}:${ip}`;
  const now = Date.now();
  const entry = hits.get(bucket) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => now - t < WINDOW_MS);
  if (entry.timestamps.length >= limit) {
    const oldest = entry.timestamps[0];
    hits.set(bucket, entry);
    return { ok: false, remaining: 0, retryAfterSeconds: Math.ceil((oldest + WINDOW_MS - now) / 1000) };
  }
  entry.timestamps.push(now);
  hits.set(bucket, entry);
  if (hits.size > 5000) {
    // ponytail: single-process cache; swap for a shared store if the app scales out
    for (const [k, v] of hits) {
      if (now - v.timestamps[v.timestamps.length - 1] > WINDOW_MS) hits.delete(k);
    }
  }
  return { ok: true, remaining: limit - entry.timestamps.length, retryAfterSeconds: 0 };
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}
