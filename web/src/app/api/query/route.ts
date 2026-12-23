/**
 * /api/query — the ONLY data interface the client talks to.
 *
 * Strictly whitelisted, structured actions. No raw SQL is ever accepted or
 * executed; every statement lives in src/lib/tasks.ts / procedures.ts and is
 * authored server-side. Rate limit: 60 requests/minute per IP.
 */
import { NextResponse } from "next/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { TASK_IDS } from "@/lib/tasks";
import { PROCEDURE_NAMES, PROCEDURES } from "@/lib/procedures";
import { CONTINENTS, runTask, callProcedure, updateCityPopulation, resetAuditBaseline, getAudit, getBackendLabel } from "@/lib/world-engine";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CODE_RE = /^[A-Za-z]{3}$/;

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(req: Request) {
  const limit = checkRateLimit(clientIp(req), "query", 60);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many requests — try again in ${limit.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return bad("Request body must be JSON.");
  }
  const { action } = (body ?? {}) as { action?: string };

  try {
    switch (action) {
      case "backend": {
        return NextResponse.json({ backend: await getBackendLabel() });
      }

      case "get_audit": {
        return NextResponse.json({ audit: await getAudit() });
      }

      case "run_task": {
        const { taskId, page, pageSize } = body as { taskId?: string; page?: number; pageSize?: number };
        if (!taskId || !TASK_IDS.has(taskId)) return bad("Unknown taskId.");
        if (page !== undefined && (!Number.isInteger(page) || page < 0)) return bad("Invalid page.");
        if (pageSize !== undefined && (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 500))
          return bad("Invalid pageSize (1-500).");
        return NextResponse.json(
          await runTask(taskId, page ?? 0, Math.min(pageSize ?? 250, 500)),
        );
      }

      case "call_procedure": {
        const { name, params } = body as {
          name?: string; params?: { continent?: string; countryCode?: string };
        };
        if (!name || !PROCEDURE_NAMES.has(name)) return bad("Unknown procedure.");
        const def = PROCEDURES[name];
        const p = params ?? {};
        if (name === "sp_continent_kpi_summary") {
          return NextResponse.json(await callProcedure(name, {}));
        }
        if (def.param === "continent") {
          if (!p.continent || !CONTINENTS.includes(p.continent as (typeof CONTINENTS)[number]))
            return bad(`continent must be one of: ${CONTINENTS.join(", ")}.`);
          return NextResponse.json(await callProcedure(name, { continent: p.continent }));
        }
        // countryCode-typed procedures
        const code = p.countryCode;
        if (!code) return bad("countryCode ('ALL' or 3-letter country code) is required.");
        if (code !== "ALL" && !CODE_RE.test(code)) return bad("countryCode must be 'ALL' or exactly 3 letters.");
        return NextResponse.json(await callProcedure(name, { countryCode: code.toUpperCase() }));
      }

      case "update_city_population": {
        const { cityId, newPopulation } = body as { cityId?: number; newPopulation?: number };
        if (typeof cityId !== "number" || !Number.isInteger(cityId) || cityId < 1)
          return bad("cityId must be a positive integer.");
        if (typeof newPopulation !== "number" || !Number.isInteger(newPopulation) || newPopulation < 0)
          return bad("newPopulation must be a non-negative integer.");
        return NextResponse.json(await updateCityPopulation(cityId, newPopulation));
      }

      case "reset_audit": {
        if (typeof body === "object" && body !== null && "confirm" in body && (body as { confirm?: unknown }).confirm !== true)
          return bad("Pass confirm: true to reset the baseline.");
        return NextResponse.json(await resetAuditBaseline());
      }

      default:
        return bad('action must be one of: backend, run_task, call_procedure, update_city_population, reset_audit.');
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Engine failure.";
    return bad(message, 500);
  }
}
