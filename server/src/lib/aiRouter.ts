// @ts-nocheck
/* ============================================================
   AI ROUTER — Groq (primary) → OpenRouter (fallback) → error
   Uses built-in fetch only. No openai package required.
   - 429-aware: waits once if retry-after ≤ 10s, else falls through
   - 55s hard timeout per provider so UI never hangs
   ============================================================ */

type Provider = {
  name: string;
  apiKey: string;
  url: string;
  model: string;
  maxTokens: number;
  timeoutMs: number;
};

function getProviders(): Provider[] {
  const list: Provider[] = [];

  if (process.env.GROQ_API_KEY) {
    list.push({
      name: "Groq",
      apiKey: process.env.GROQ_API_KEY,
      url: "https://api.groq.com/openai/v1/chat/completions",
      model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
      maxTokens: 4096,
      timeoutMs: 55000,
    });
  }

  if (process.env.OPENROUTER_API_KEY) {
    list.push({
      name: "OpenRouter",
      apiKey: process.env.OPENROUTER_API_KEY,
      url: "https://openrouter.ai/api/v1/chat/completions",
      model: process.env.OPENROUTER_MODEL || "meta-llama/llama-3.1-8b-instruct:free",
      maxTokens: 4096,
      timeoutMs: 55000,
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

async function callProvider(p: Provider, prompt: string, systemPrompt?: string): Promise<string> {
  const messages: any[] = [];
  if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
  messages.push({ role: "user", content: prompt });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), p.timeoutMs);

  try {
    const res = await fetch(p.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${p.apiKey}`,
        ...(p.name === "OpenRouter"
          ? {
              "HTTP-Referer": "https://learnova.app",
              "X-Title": "Learnova Vibe Learning",
            }
          : {}),
      },
      body: JSON.stringify({
        model: p.model,
        messages,
        temperature: 0.4,
        max_tokens: p.maxTokens,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });

    const bodyText = await res.text();

    if (!res.ok) {
      const retryAfter = parseRetryAfter(res.headers, bodyText);
      const err: any = new Error(
        `${p.name} HTTP ${res.status}: ${bodyText.slice(0, 300)}`
      );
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
      throw new Error(`${p.name} returned empty response`);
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

  let lastError: any = null;

  for (let i = 0; i < providers.length; i++) {
    const p = providers[i];
    console.log(`[AI ROUTER] Trying ${p.name}...`);
    try {
      const text = await callProvider(p, prompt, systemPrompt);
      console.log(`[AI ROUTER] ${p.name} succeeded.`);
      return text;
    } catch (err: any) {
      const status = err?.status;
      const retryAfter = err?.retryAfter ?? null;
      console.log(`[AI ROUTER] ${p.name} failed: ${err?.message || err}`);

      // 429 with short wait → wait once and retry same provider
      if (status === 429 && typeof retryAfter === "number" && retryAfter <= 10) {
        console.log(`[AI ROUTER] ${p.name} 429 — waiting ${retryAfter}s once...`);
        await sleep(Math.ceil(retryAfter * 1000) + 500);
        try {
          const text = await callProvider(p, prompt, systemPrompt);
          console.log(`[AI ROUTER] ${p.name} succeeded after wait.`);
          return text;
        } catch (err2: any) {
          console.log(`[AI ROUTER] ${p.name} failed after wait: ${err2?.message || err2}`);
          lastError = err2;
          continue;
        }
      }

      lastError = err;
      // otherwise fall through to next provider immediately
    }
  }

  throw new Error(
    `All AI providers failed. Last error: ${lastError?.message || "unknown"}`
  );
}