// Merry Shipmas — GiftGenie API (Cloudflare Worker, free tier).
//
// POST /api/generate
//   gift: { mode:'gift', lang, recipient, relationship, budget, interests, notes? }
//   card: { mode:'card', lang, to, from?, tone, details? }
//   -> { ok:true, mode, route, model, gifts:[{name,reason,price}] }
//   -> { ok:true, mode, route, model, card:{ headline, message } }
//   -> { ok:false, error:'busy' } (503) when every route is unavailable
//
// Model routes, tried in order with automatic fall-through on failure
// (429 concurrency, 402 balance, 5xx, network, timeout):
//   1. Dahl Inference      (DAHL_API_KEY)        — free tier, contended
//   2. Runcomputer         (RUNCOMPUTER_API_KEY) — free models only
//   3. OpenRouter free     (OPENROUTER_API_KEY)  — 50 free req/day key
// All keys are Worker secrets / .dev.vars. Never commit a key.

export interface Env {
  DAHL_API_KEY?: string;
  RUNCOMPUTER_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  // Shared secret injected by the Pages Functions proxy. When set, direct
  // calls to the workers.dev URL (bypassing the site) are rejected, so the
  // free model quotas can't be drained by scripted third-party POSTs.
  PROXY_SECRET?: string;
  RATE_LIMITER?: { limit: (opts: { key: string }) => Promise<{ success: boolean }> };
}

// Same-origin only (Pages Functions proxy): no CORS headers needed.
function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// ---------------------------------------------------------------------------
// Upstream chat calls
// ---------------------------------------------------------------------------

interface Route {
  name: 'dahl' | 'runcomputer' | 'openrouter';
  baseUrl: string;
  apiKey: string | undefined;
  models: string[];
  rounds: number; // how many passes over the model list
  budgetMs: number; // per-route slice of the overall latency budget
  extraHeaders?: Record<string, string>;
}

function routes(env: Env): Route[] {
  return [
    {
      name: 'dahl',
      baseUrl: 'https://inference.dahl.global/v1',
      apiKey: env.DAHL_API_KEY,
      // Order by observed free-tier availability (2026-12-13): MiniMax
      // admitted most often, then DeepSeek; GLM was concurrency-full but
      // is kept in the rotation because capacity frees up minute to minute.
      models: [
        'MiniMaxAI/MiniMax-M2.7',
        'deepseek-ai/DeepSeek-V4-Flash-0731',
        'zai-org/GLM-5.3-Flash',
      ],
      // 429s return in ~100ms, so polling several rounds inside one
      // request is cheap and catches capacity as it frees up. The route
      // budget keeps slow timeouts from starving the fallback routes.
      rounds: 6,
      budgetMs: 30_000,
    },
    {
      name: 'runcomputer',
      baseUrl: 'https://api.runcomputer.id/v1',
      apiKey: env.RUNCOMPUTER_API_KEY,
      models: ['subq-savant-1.4-free', 'deepseek-v4.1-flash-1017'],
      rounds: 1,
      budgetMs: 15_000,
    },
    {
      name: 'openrouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: env.OPENROUTER_API_KEY,
      models: [
        'meta/muse-ember-1.1:free',
        '~recursive/flint-latest:free',
        'openrouter/free',
      ],
      rounds: 1,
      budgetMs: 20_000,
      extraHeaders: {
        'HTTP-Referer': 'https://giftgenie-7rv.pages.dev',
        'X-Title': 'GiftGenie - Merry Shipmas',
      },
    },
  ];
}

interface ChatResult {
  route: string;
  model: string;
  content: string;
}

type ChatOutcome =
  | { ok: true; result: ChatResult }
  | { ok: false; status: number; ms: number }; // status 0 = network/timeout

interface AttemptLog {
  route: string;
  model: string;
  status: number;
  ms: number;
}

async function chatOnce(
  route: Route,
  model: string,
  system: string,
  user: string,
  maxTokens: number,
  temperature: number,
): Promise<ChatOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  const started = Date.now();
  try {
    const res = await fetch(`${route.baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${route.apiKey}`,
        'Content-Type': 'application/json',
        ...(route.extraHeaders ?? {}),
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        max_tokens: maxTokens,
        temperature,
      }),
    });
    if (!res.ok) {
      return { ok: false, status: res.status, ms: Date.now() - started };
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content ?? '';
    if (!content.trim()) return { ok: false, status: 502, ms: Date.now() - started };
    return { ok: true, result: { route: route.name, model, content } };
  } catch {
    return { ok: false, status: 0, ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function chatWithFallback(
  env: Env,
  system: string,
  user: string,
  maxTokens: number,
  temperature: number,
): Promise<{ result: ChatResult | null; attempts: AttemptLog[] }> {
  // Hard latency budget: never keep a visitor waiting minutes. The
  // frontend retries once on "busy", which re-rolls free-tier capacity.
  const deadline = Date.now() + 55_000;
  const attempts: AttemptLog[] = [];
  for (const route of routes(env)) {
    if (!route.apiKey) continue;
    const routeDeadline = Math.min(deadline, Date.now() + route.budgetMs);
    let routeDead = false;
    const deadModels = new Set<string>();
    for (let round = 0; round < route.rounds && !routeDead; round++) {
      for (const model of route.models) {
        if (deadModels.has(model)) continue;
        if (Date.now() > routeDeadline) {
          routeDead = true;
          break;
        }
        const outcome = await chatOnce(route, model, system, user, maxTokens, temperature);
        if (outcome.ok) return { result: outcome.result, attempts };
        attempts.push({ route: route.name, model, status: outcome.status, ms: outcome.ms });
        // Balance/auth failures affect the whole route; a 404 means this
        // model id is gone but siblings may still work.
        if ([401, 402, 403].includes(outcome.status)) {
          routeDead = true;
          break;
        }
        if (outcome.status === 404) deadModels.add(model);
        // Brief pause on contention/rate limits before the next model.
        if (outcome.status === 429 || outcome.status === 503) await sleep(500);
      }
      if (round + 1 < route.rounds && !routeDead) await sleep(1500);
    }
  }
  return { result: null, attempts };
}

// ---------------------------------------------------------------------------
// Response shaping: strip reasoning traces, extract JSON leniently
// ---------------------------------------------------------------------------

function cleanContent(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<thinking>[\s\S]*?<\/thinking>/gi, '')
    .trim();
}

function extractJson(raw: string): unknown | null {
  const text = cleanContent(raw).replace(/```(?:json)?/gi, '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

interface Gift {
  name: string;
  reason: string;
  price: string;
}

function parseGifts(raw: string): Gift[] | null {
  const parsed = extractJson(raw) as { gifts?: unknown } | null;
  if (!parsed || !Array.isArray(parsed.gifts)) return null;
  const gifts: Gift[] = [];
  for (const g of parsed.gifts.slice(0, 3)) {
    const item = g as Record<string, unknown>;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!name) continue;
    gifts.push({
      name,
      reason: typeof item.reason === 'string' ? item.reason.trim() : '',
      price: typeof item.price === 'string' ? item.price.trim() : '',
    });
  }
  return gifts.length > 0 ? gifts : null;
}

// The page renders its own greeting ("Dear {to},") and sign-off
// ("With love, {from}") around the message, so strip the model's own
// greeting/sign-off lines to avoid duplicates like "Dear X," twice.
function stripCardFrame(message: string): string {
  let text = message.trim();
  text = text.replace(/^(dear|hi|hello)\s+[^,\n]{1,40},\s*/i, '');
  text = text.replace(/^(亲爱的|敬爱的)[^，,：:\n]{1,30}[，,：:]\s*/, '');
  text = text.replace(/\n+\s*(with love|best wishes|warm wishes|warmly|yours|sincerely|merry christmas)[^\n]*$/i, '');
  text = text.replace(/\n+\s*(祝好|爱你的|你的朋友|此致)[^\n]*$/, '');
  return text.trim();
}

function parseCard(raw: string): { headline: string; message: string } {
  const parsed = extractJson(raw) as { headline?: unknown; message?: unknown } | null;
  if (parsed && typeof parsed.message === 'string' && parsed.message.trim()) {
    return {
      headline: typeof parsed.headline === 'string' ? parsed.headline.trim() : '',
      message: stripCardFrame(parsed.message),
    };
  }
  return { headline: '', message: stripCardFrame(cleanContent(raw)) };
}

// ---------------------------------------------------------------------------
// Prompts
// ---------------------------------------------------------------------------

function str(v: unknown, max = 200): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function giftPrompt(body: Record<string, unknown>): { system: string; user: string } | null {
  const recipient = str(body.recipient, 80);
  if (!recipient) return null;
  const relationship = str(body.relationship, 60);
  const budget = str(body.budget, 40);
  const interests = str(body.interests, 200);
  const notes = str(body.notes, 300);
  const lang = body.lang === 'zh' ? 'Simplified Chinese' : 'English';
  const system =
    'You are GiftGenie, a Christmas gift advisor for students and friends. ' +
    'Suggest exactly 3 specific, buyable gifts that fit the budget. ' +
    'Each gift: a concrete product name (not a vague category), one warm ' +
    'sentence on why it fits this person, and an approximate price. ' +
    `Reply in ${lang}. Reply with ONLY a JSON object, no markdown fences, ` +
    'in this exact shape: {"gifts":[{"name":"...","reason":"...","price":"..."}]}';
  const user = [
    `Recipient: ${recipient}`,
    relationship && `Relationship: ${relationship}`,
    budget && `Budget: ${budget}`,
    interests && `Interests: ${interests}`,
    notes && `Extra notes: ${notes}`,
  ]
    .filter(Boolean)
    .join('\n');
  return { system, user };
}

function cardPrompt(body: Record<string, unknown>): { system: string; user: string } | null {
  const to = str(body.to, 80);
  if (!to) return null;
  const from = str(body.from, 80);
  const tone = str(body.tone, 40) || 'warm';
  const details = str(body.details, 400);
  const lang = body.lang === 'zh' ? 'Simplified Chinese' : 'English';
  const system =
    'You are GiftGenie, a Christmas card writer. Write one personal card: ' +
    'a short festive headline (max 8 words) and a message of 60-110 words ' +
    'that sounds like a real person wrote it, not a template. ' +
    'Do not start the message with a greeting line (no "Dear ...") and ' +
    'do not end it with a sign-off; the page adds both. ' +
    `Tone: ${tone}. Reply in ${lang}. ` +
    'Reply with ONLY a JSON object, no markdown fences, in this exact ' +
    'shape: {"headline":"...","message":"..."}';
  const user = [
    `Card for: ${to}`,
    from && `From: ${from}`,
    details && `Include / mention: ${details}`,
  ]
    .filter(Boolean)
    .join('\n');
  return { system, user };
}

// ---------------------------------------------------------------------------
// Worker entry
// ---------------------------------------------------------------------------

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204 });
    }

    if (url.pathname === '/' || url.pathname === '/api/health') {
      return json({
        ok: true,
        service: 'giftgenie-api',
        routes: {
          dahl: Boolean(env.DAHL_API_KEY),
          runcomputer: Boolean(env.RUNCOMPUTER_API_KEY),
          openrouter: Boolean(env.OPENROUTER_API_KEY),
        },
      });
    }

    if (url.pathname === '/api/generate' && request.method === 'POST') {
      // Only the site's own Pages proxy may spend model quota.
      if (env.PROXY_SECRET && request.headers.get('x-giftgenie-proxy') !== env.PROXY_SECRET) {
        return json({ ok: false, error: 'forbidden' }, 403);
      }
      const contentLength = Number(request.headers.get('content-length') ?? 0);
      if (contentLength > 8192) {
        return json({ ok: false, error: 'payload too large' }, 413);
      }
      if (env.RATE_LIMITER) {
        const ip =
          request.headers.get('x-client-ip') ??
          request.headers.get('cf-connecting-ip') ??
          'unknown';
        const { success } = await env.RATE_LIMITER.limit({ key: ip });
        if (!success) {
          return json({ ok: false, error: 'rate_limited' }, 429);
        }
      }
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const mode = body.mode === 'card' ? 'card' : 'gift';
      const prompt = mode === 'gift' ? giftPrompt(body) : cardPrompt(body);
      if (!prompt) {
        return json(
          { ok: false, error: mode === 'gift' ? 'recipient is required' : 'to is required' },
          400,
        );
      }

      const { result, attempts } = await chatWithFallback(
        env,
        prompt.system,
        prompt.user,
        mode === 'gift' ? 1400 : 1000,
        mode === 'gift' ? 0.8 : 0.9,
      );
      if (!result) {
        // attempts carry only route/model/status/timing — safe to expose,
        // and it makes free-tier outages diagnosable from the browser.
        return json({ ok: false, error: 'busy', attempts }, 503);
      }

      if (mode === 'gift') {
        const gifts = parseGifts(result.content);
        if (gifts) {
          return json({ ok: true, mode, route: result.route, model: result.model, gifts });
        }
        // Model ignored the JSON shape; still give the user the text.
        return json({
          ok: true,
          mode,
          route: result.route,
          model: result.model,
          text: cleanContent(result.content),
        });
      }

      return json({
        ok: true,
        mode,
        route: result.route,
        model: result.model,
        card: parseCard(result.content),
      });
    }

    return json({ ok: false, error: 'not found' }, 404);
  },
};
