// Pages Functions proxy: /api/* -> the merry-shipmas-api Worker, so the
// site is same-origin (no CORS, no workers.dev URL in the browser).
// Injects the shared proxy secret so the Worker can reject direct
// workers.dev calls that bypass the site.
const WORKER_ORIGIN = 'https://merry-shipmas-api.lieuthanhmy65.workers.dev';

interface Env {
  PROXY_SECRET?: string;
}

export async function onRequest(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  const url = new URL(context.request.url);
  const target = `${WORKER_ORIGIN}${url.pathname}${url.search}`;
  try {
    const headers: Record<string, string> = {
      'Content-Type':
        context.request.headers.get('content-type') ?? 'application/json',
    };
    if (context.env.PROXY_SECRET) {
      headers['x-giftgenie-proxy'] = context.env.PROXY_SECRET;
    }
    // Forward the visitor IP so the Worker's per-IP rate limit keys on the
    // real client, not on Cloudflare's proxy hop. (Direct callers who
    // could spoof this header are already rejected by the proxy secret.)
    const clientIp = context.request.headers.get('cf-connecting-ip');
    if (clientIp) headers['x-client-ip'] = clientIp;
    const init: RequestInit = {
      method: context.request.method,
      headers,
    };
    if (context.request.method !== 'GET' && context.request.method !== 'HEAD') {
      init.body = await context.request.text();
    }
    return await fetch(target, init);
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'proxy_error' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
