// @ts-nocheck
/* ============================================================
   AI ROUTER — Groq (gpt-oss-20b) → Groq (gpt-oss-120b) → OpenRouter (gemma-4)
   Fixes:
   - No stop list on Groq (was causing empty responses)
   - Groq fallback = openai/gpt-oss-120b (exists on org)
   - OpenRouter fallback = google/gemma-4-26b-a4b-it:free (live)
   - Empty response retried once before fallthrough
   - Respects full Groq retry-after (up to 30s)
   ============================================================ */

type CallType =
  | "outline" | "unit" | "exam" | "addunit" | "addto"
  | "expand" | "chat" | "general" | "test" | "lesson";

type Provider = {
  name: string;
  apiKey: string;
  url: string;
  model: string;
  timeoutMs: number;
  sendResponseFormat: boolean;
  useStop: boolean;
};

function maxTokensFor(callType: CallType): number {
  switch (callType) {
    case "outline": return 1000;
    case "unit": return 1600;
    case "exam": return 1800;
    case "addunit": return 300;
    case "addto": return 500;
    case "expand": return 1200;
    case "chat": return 700;
    case "general": return 600;
    case "test": return 1400;
    case "lesson": return 900;
    default: return 800;
  }
}

function callTypeFromLabel(label: string): CallType {
  const l = (label || "").toLowerCase();
  if (l.includes("outline")) return "outline";
  if (l.includes("addunit") || l.includes("add unit")) return "addunit";
  if (l.includes("addto") || l.includes("add to")) return "addto";
  if (l.includes("exam")) return "exam";
  if (l.includes("unit")) return "unit";
  if (l.includes("deep") || l.includes("expand")) return "expand";
  if (l.includes("general")) return "general";
  if (l.includes("test")) return "test";
  if (l.includes("lesson")) return "lesson";
  return "chat";
}

function getProviders(): Provider[] {
  const list: Provider[] = [];

  if (process.env.GROQ_API_KEY) {
    list.push({
      name: "Groq",
      apiKey: process.env.GROQ_API_KEY,
      url: "https://api.groq.com/openai/v1/chat/completions",
      model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
      timeoutMs: 55000,
      sendResponseFormat: false,
      useStop: false, // CRITICAL: stop list caused empty responses
    });
    list.push({
      name: "Groq-120b",
      apiKey: process.env.GROQ_API_KEY,
      url: "https://api.groq.com/openai/v1/chat/completions",
      model: process.env.GROQ_MODEL_FALLBACK || "openai/gpt-oss-120b",
      timeoutMs: 55000,
      sendResponseFormat: false,
      useStop: false,
    });
  }

  if (process.env.OPENROUTER_API_KEY) {
    list.push({
      name: "OpenRouter",
      apiKey: process.env.OPENROUTER_API_KEY,
      url: "https://openrouter.ai/api/v1/chat/completions",
      model: process.env.OPENROUTER_MODEL || "google/gemma-4-26b-a4b-it:free",
      timeoutMs: 55000,
      sendResponseFormat: true,
      useStop: false,
    });
  }

  return list;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function parseRetryAfter(headers: Headers, bodyText: string): number | null {
  const ra = headers.get("retry-after");
  if (ra) {
    const n = Number(ra);
    if (Number.isFinite(n)) return n;
  }
  const m = bodyText.match(/try again in\s+([\d.]+)\s*s/i);
  if (m) {
    const n = Number(m[1]);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

async function callProvider(
  p: Provider,
  prompt: string,
  systemPrompt: string | undefined,
  maxTokens: number
): Promise<string> {
  const messages: any[] = [];
  if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
  messages.push({ role: "user", content: prompt });

  const body: any = {
    model: p.model,
    messages,
    temperature: 0.3,
    max_tokens: maxTokens,
  };
  if (p.sendResponseFormat) {
    body.response_format = { type: "json_object" };
  }
  // useStop is false for all — stop list caused empty responses on Groq

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), p.timeoutMs);

  try {
    const res = await fetch(p.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${p.apiKey}`,
        ...(p.name === "OpenRouter"
          ? { "HTTP-Referer": "https://learnova.app", "X-Title": "Learnova Vibe Learning" }
          : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const bodyText = await res.text();

    if (!res.ok) {
      const retryAfter = parseRetryAfter(res.headers, bodyText);
      const err: any = new Error(`${p.name} HTTP ${res.status}: ${bodyText.slice(0, 300)}`);
      err.status = res.status;
      err.retryAfter = retryAfter;
      throw err;
    }

    let json: any;
    try {
      json = JSON.parse(bodyText);
    } catch {
      throw new Error(`${p.name} returned non-JSON response: ${bodyText.slice(0, 200)}`);
    }

    const text = json?.choices?.[0]?.message?.content ?? "";
    if (!text || !String(text).trim()) {
      const err: any = new Error(`${p.name} returned empty response`);
      err.status = 204;
      throw err;
    }
    return String(text);
  } catch (e: any) {
    if (e?.name === "AbortError") {
      throw new Error(`${p.name} timed out after ${p.timeoutMs}ms`);
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateAIResponse(
  label: string,
  prompt: string,
  systemPrompt?: string
): Promise<string> {
  const providers = getProviders();
  if (providers.length === 0) {
    throw new Error("No AI provider API keys configured (GROQ_API_KEY / OPENROUTER_API_KEY).");
  }

  const callType = callTypeFromLabel(label);
  const maxTokens = maxTokensFor(callType);
  const expectsJson =
    callType === "outline" || callType === "unit" || callType === "exam" ||
    callType === "addunit" || callType === "addto" || callType === "expand" ||
    callType === "test" || callType === "lesson";

  let lastError: any = null;

  for (let i = 0; i < providers.length; i++) {
    const p = providers[i];
    console.log(`[AI ROUTER] Trying ${p.name} (${callType}, max_tokens=${maxTokens})...`);

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const text = await callProvider(p, prompt, systemPrompt, maxTokens);

        if (expectsJson) {
          const trimmed = text.trim();
          const looksJson =
            trimmed.startsWith("{") || trimmed.startsWith("[") || trimmed.includes("```json");
          if (!looksJson) {
            console.log(`[AI ROUTER] ${p.name} returned prose for JSON call (attempt ${attempt + 1})`);
            if (attempt === 0) {
              await sleep(700);
              continue;
            }
            throw new Error(`${p.name} returned prose instead of JSON`);
          }
        }

        console.log(`[AI ROUTER] ${p.name} succeeded.`);
        return text;
      } catch (err: any) {
        const status = err?.status;
        const retryAfter = err?.retryAfter ?? null;
        console.log(`[AI ROUTER] ${p.name} failed: ${err?.message || err}`);

        const isGroqJsonFail =
          p.name === "Groq" &&
          status === 400 &&
          String(err?.message || "").includes("json_validate_failed");
        const is429 = status === 429;
        const isEmpty = status === 204;

        // Empty response — retry once with a short wait (could be transient)
        if (isEmpty && attempt === 0) {
          console.log(`[AI ROUTER] ${p.name} empty — retrying once...`);
          await sleep(1200);
          continue;
        }

        // 429 — wait full retry-after up to 30s
        if (is429 && attempt === 0) {
          const waitSec = Math.min(retryAfter ?? 15, 30);
          const waitMs = Math.ceil(waitSec * 1000) + 500;
          console.log(`[AI ROUTER] ${p.name} 429 — waiting ${waitSec}s once...`);
          await sleep(waitMs);
          continue;
        }

        if (isGroqJsonFail && attempt === 0) {
          console.log(`[AI ROUTER] ${p.name} json_validate_failed — retrying once...`);
          await sleep(1500);
          continue;
        }

        lastError = err;
        break;
      }
    }
  }

  throw new Error(`All AI providers failed. Last error: ${lastError?.message || "unknown"}`);
}