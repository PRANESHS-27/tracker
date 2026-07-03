import { NextResponse } from "next/server";
import { createHash } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TxIn = {
  date: string;
  type: "income" | "expense";
  amount: number; // in MAJOR units
  categoryId: string;
  note?: string;
};
type BudgetIn = { categoryId: string; monthly: number };
type Body = {
  month: string; // e.g. "2026-07"
  currency: string;
  transactions: TxIn[];
  budgets: BudgetIn[];
};

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

type CacheEntry = { ts: number; data: AISummaryPayload };
const cache = new Map<string, CacheEntry>();
const TTL_MS = 10 * 60 * 1000;

// JSON shape the AI must return and the UI consumes. Keeping it strict
// (no prose, just structured fields) lets the UI render rich cards
// without parsing free text.
type AISummaryPayload = {
  // Short, punchy headline — e.g. "Steady saver, watch the food budget"
  headline: string;
  // Single emoji that matches the vibe (1-3 chars). E.g. "🌟", "⚠️", "🎯"
  emoji: string;
  // Overall sentiment: "good" = saving well, "watch" = neutral, "warn" = over budget
  vibe: "good" | "watch" | "warn";
  // 2-3 short observations about what stands out in the data
  observations: { emoji: string; text: string }[];
  // 2 concrete, actionable tips specific to the data
  tips: { emoji: string; text: string }[];
  // One short sentence the user can paste in a journal / save
  takeaway: string;
};

function hashBody(b: Body): string {
  return createHash("sha256")
    .update(
      JSON.stringify({ m: b.month, c: b.currency, t: b.transactions, b: b.budgets })
    )
    .digest("hex");
}

function buildPrompt(b: Body): string {
  const summary = {
    month: b.month,
    currency: b.currency,
    totalTransactions: b.transactions.length,
    income: b.transactions
      .filter((t) => t.type === "income")
      .reduce((s, t) => s + t.amount, 0),
    expense: b.transactions
      .filter((t) => t.type === "expense")
      .reduce((s, t) => s + t.amount, 0),
    topExpenseCategories: (() => {
      const map = new Map<string, number>();
      for (const t of b.transactions) {
        if (t.type !== "expense") continue;
        map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amount);
      }
      return Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([k, v]) => ({ category: k, amount: v }));
    })(),
    budgets: b.budgets,
    largestTransactions: [...b.transactions]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
      .map((t) => ({
        date: t.date,
        type: t.type,
        amount: t.amount,
        categoryId: t.categoryId,
        note: t.note,
      })),
  };

  return `You are a friendly personal finance coach. Look at the user's transactions and budgets for ${b.month} and return a STRICT JSON object (no markdown fences, no prose outside the JSON). The UI will render the result as rich cards with emojis, so each field matters.

Currency: ${b.currency} (use thousands separators).

JSON shape (all fields required, EXACTLY these keys):
{
  "headline": "string, max 8 words, punchy and specific",
  "emoji": "single emoji that captures the overall vibe",
  "vibe": "one of: good | watch | warn",
  "observations": [
    { "emoji": "emoji", "text": "1 short sentence, max 18 words, with a number or category" }
  ],
  "tips": [
    { "emoji": "emoji", "text": "1 concrete actionable tip, max 18 words, mention category and amount" }
  ],
  "takeaway": "1 sentence, max 18 words, that summarizes the month in one breath"
}

Rules:
- 3 observations and 2 tips. EXACTLY.
- Use the currency code ${b.currency} for amounts and format with thousands separators (e.g. 12,500).
- Be specific — name categories, percentages, or amounts. No filler like "good job".
- Pick the vibe by: 'good' if net savings > 20% of income, 'warn' if any budget is exceeded by > 20%, otherwise 'watch'.
- Do NOT make up data. Only use what is provided.

Data (JSON):
${JSON.stringify(summary)}`;
}

// Strict JSON extraction. The model occasionally wraps output in
// ```json fences or adds leading prose — strip both, then parse. If it
// still won't parse, fall back to a default "watch" payload so the UI
// doesn't go blank.
function parseSummaryPayload(raw: string): AISummaryPayload {
  // Strip ```json fences if present
  let s = raw.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fence) s = fence[1].trim();
  // If the response still has prose around the JSON, grab the first {...} block
  const firstBrace = s.indexOf("{");
  const lastBrace = s.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    s = s.slice(firstBrace, lastBrace + 1);
  }
  const parsed = JSON.parse(s) as Partial<AISummaryPayload>;
  // Shape-coerce: trim, clamp arrays, fall back on missing fields.
  const headline = String(parsed.headline ?? "Here's how the month looks").slice(0, 120);
  const emoji = String(parsed.emoji ?? "📊").slice(0, 4);
  const vibe: AISummaryPayload["vibe"] =
    parsed.vibe === "good" || parsed.vibe === "warn" ? parsed.vibe : "watch";
  const observations = Array.isArray(parsed.observations)
    ? parsed.observations
        .slice(0, 3)
        .map((o) => ({
          emoji: String((o as { emoji?: string })?.emoji ?? "•").slice(0, 4),
          text: String((o as { text?: string })?.text ?? "").slice(0, 240),
        }))
    : [];
  const tips = Array.isArray(parsed.tips)
    ? parsed.tips
        .slice(0, 2)
        .map((t) => ({
          emoji: String((t as { emoji?: string })?.emoji ?? "•").slice(0, 4),
          text: String((t as { text?: string })?.text ?? "").slice(0, 240),
        }))
    : [];
  const takeaway = String(parsed.takeaway ?? "").slice(0, 240);
  return { headline, emoji, vibe, observations, tips, takeaway };
}

export async function POST(req: Request) {
  const key = process.env.GROQ_API_KEY;
  if (!key || key === "gsk_replace_me") {
    return NextResponse.json(
      {
        error:
          "GROQ_API_KEY is not set. Add it to .env.local (server-side only) and restart the dev server.",
      },
      { status: 503 }
    );
  }

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body || !Array.isArray(body.transactions)) {
    return NextResponse.json(
      { error: "Body must include transactions[] and budgets[]" },
      { status: 400 }
    );
  }

  const hash = hashBody(body);
  const cached = cache.get(hash);
  if (cached && Date.now() - cached.ts < TTL_MS) {
    return NextResponse.json({ summary: cached.data, cached: true });
  }

  const prompt = buildPrompt(body);

  try {
    const r = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          {
            role: "system",
            content:
              "You reply with a single JSON object only. No prose, no markdown fences, no commentary.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.5,
        max_tokens: 700,
        response_format: { type: "json_object" },
      }),
    });

    if (!r.ok) {
      const text = await r.text();
      return NextResponse.json(
        { error: `Groq API error: ${r.status} ${text.slice(0, 200)}` },
        { status: 502 }
      );
    }
    const data = (await r.json()) as {
      choices: { message: { content: string } }[];
    };
    const raw = data.choices?.[0]?.message?.content ?? "";
    if (!raw) {
      return NextResponse.json({ error: "Empty response from Groq" }, { status: 502 });
    }
    let payload: AISummaryPayload;
    try {
      payload = parseSummaryPayload(raw);
    } catch {
      return NextResponse.json(
        { error: "Could not parse AI response. Try again." },
        { status: 502 }
      );
    }
    cache.set(hash, { ts: Date.now(), data: payload });
    return NextResponse.json({ summary: payload, cached: false });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
