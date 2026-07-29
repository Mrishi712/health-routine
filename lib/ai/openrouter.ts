/**
 * Minimal OpenRouter client.
 *
 * Server-only: OPENROUTER_API_KEY must never reach the browser. Callers get a
 * typed result rather than an exception, because a failed AI call should
 * degrade the page, not break it.
 */

import "server-only";

const BASE_URL = process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";
const MODEL = process.env.OPENROUTER_MODEL ?? "anthropic/claude-3.5-sonnet";
const TIMEOUT_MS = 30_000;

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export type AiResult<T> =
  | { ok: true; data: T; model: string }
  | { ok: false; error: string; reason: "unconfigured" | "http" | "parse" | "timeout" };

export function isConfigured(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY);
}

/**
 * Calls the model and parses a JSON object out of the reply.
 *
 * `response_format: json_object` is requested, but not every OpenRouter model
 * honours it, so the response is also defensively unwrapped from markdown
 * fences before parsing.
 */
export async function chatJson<T>(messages: ChatMessage[], maxTokens = 900): Promise<AiResult<T>> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return { ok: false, error: "OPENROUTER_API_KEY is not set", reason: "unconfigured" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        // Optional OpenRouter attribution headers.
        "HTTP-Referer": process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
        "X-Title": "Vitalis AI",
      },
      body: JSON.stringify({
        model: MODEL,
        messages,
        max_tokens: maxTokens,
        temperature: 0.6,
        response_format: { type: "json_object" },
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { ok: false, error: `OpenRouter ${res.status}: ${body.slice(0, 300)}`, reason: "http" };
    }

    const payload = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      return { ok: false, error: "Empty completion", reason: "parse" };
    }

    return { ok: true, data: extractJson<T>(content), model: MODEL };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, error: "AI request timed out", reason: "timeout" };
    }
    return { ok: false, error: err instanceof Error ? err.message : String(err), reason: "parse" };
  } finally {
    clearTimeout(timer);
  }
}

/** Pulls a JSON object out of a reply that may be fenced or prose-wrapped. */
function extractJson<T>(raw: string): T {
  const trimmed = raw.trim();

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate) as T;
  } catch {
    // Last resort: grab the outermost brace pair.
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as T;
    }
    throw new Error("Model did not return JSON");
  }
}

export { MODEL as ACTIVE_MODEL };
