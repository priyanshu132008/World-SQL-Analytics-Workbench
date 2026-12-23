/**
 * /api/analyst — Plain-English Q&A over the verified world dataset.
 *
 * POST /api/analyst  { prompt: string (≤500 chars) }
 * → { reply: string, configured: boolean }
 *
 * Model: NVIDIA NIM (nemotron) via OpenAI-compatible chat completions.
 * Grounded in the verified ground-truth metrics; instructed to answer in
 * plain, jargon-free English for business & policy readers.
 * Rate limit: 10 requests/minute per IP. Server-only key.
 */
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_PROMPT = 500;

const SYSTEM_PROMPT = `You are the Data Analyst for WorldScope Analytics — Global Demographic & Urban Intelligence.

Answer ONLY in clear, plain, jargon-free English for business and policy readers. No SQL, no table names, no code. Keep answers under 180 words. If a figure is not in this list, say you do not have that exact figure.

VERIFIED WORLD DATASET FACTS (from world.sql, checked 33/33):
- 239 countries & territories; 4,079 cities; 984 language records.
- Global population: 6,078,749,450 (6.08B).
- Continents (countries / total population / average country):
  Asia 51 / 3,705,025,700 (60.95% of world) / 72,647,563;
  Africa 58 / 784,475,000 / 13,525,431;
  Europe 46 / 730,074,600 / 15,871,187;
  North America 37 / 482,993,000 / 13,053,865;
  South America 14 / 345,780,000 / 24,698,571;
  Oceania 28 / 30,401,150 / 1,085,755;
  Antarctica 5 / 0 / 0.
- The 3 continents above 500M: Asia, Africa, Europe.
- Ten countries above 100M, in order: China 1,277,558,000; India 1,013,662,000;
  United States 278,357,000; Indonesia 212,107,000; Brazil 170,115,000;
  Pakistan 156,483,000; Russian Federation 146,934,000; Bangladesh 129,155,000;
  Japan 126,714,000; Nigeria 111,506,000.
- 43 countries are above their own continent's average.
- 24 cities above 5M residents ("megacities"). Largest: Mumbai (Bombay) 10,500,000;
  Seoul 9,981,619; São Paulo 9,968,485; Shanghai 9,696,300; Jakarta 9,604,900;
  Karachi 9,269,265; Istanbul 8,787,958; Ciudad de México 8,591,309.
- 49 territories list no official language; Switzerland has the most official languages (4).
- 7 uninhabited territories with no capital and no cities (ATA, ATF, BVT, HMD, IOT, SGS, UMI).
- Antarctica's five territories hold zero population; all percentage math is guarded
  against dividing by zero.`;

const DEFAULT_CONFIGURED_MSG =
  "I'm ready to answer questions about the world dataset, but the AI engine isn't configured yet. " +
  "Add NVIDIA_API_KEY (plus NVIDIA_MODEL and NVIDIA_BASE_URL) to web/.env.local and restart the app. " +
  "Meanwhile: Asia holds 60.95% of the world's 6.08B people, and 24 cities top the 5-million mark.";

export async function POST(req: Request) {
  const limit = checkRateLimit(clientIp(req), "analyst", 10);
  if (!limit.ok) {
    return Response.json(
      { error: `You're sending questions a bit too quickly — try again in ${limit.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: { prompt?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt || prompt.length > MAX_PROMPT) {
    return Response.json(
      { error: `Please ask a question of 1–${MAX_PROMPT} characters.` },
      { status: 400 },
    );
  }

  const apiKey = process.env.NVIDIA_API_KEY;
  const baseUrl = (process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1").replace(/\/$/, "");
  const model = process.env.NVIDIA_MODEL || "nvidia/nemotron-3.5-super-vl-120b-a12b";

  if (!apiKey) {
    return Response.json({ reply: DEFAULT_CONFIGURED_MSG, configured: false });
  }

  try {
    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: prompt },
        ],
        max_tokens: 1024,
        temperature: 0.4,
        top_p: 0.9,
        stream: false,
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!upstream.ok) {
      const detail = await upstream.text();
      console.error(`NIM ${upstream.status}: ${detail.slice(0, 500)}`);
      return Response.json(
        {
          reply:
            "The AI service returned an error just now. Please try again in a moment — the underlying " +
            "numbers and charts on this dashboard are unaffected.",
          configured: true,
        },
        { status: 200 },
      );
    }

    const data = (await upstream.json()) as { choices?: { message?: { content?: string } }[] };
    const reply = data.choices?.[0]?.message?.content?.trim();
    return Response.json({
      reply: reply || "I didn't get an answer from the service — please ask again.",
      configured: true,
    });
  } catch (err) {
    console.error("analyst error:", err instanceof Error ? err.message : err);
    return Response.json(
      {
        reply: "I couldn't reach the AI service just now. Please try again in a moment.",
        configured: true,
      },
      { status: 200 },
    );
  }
}
