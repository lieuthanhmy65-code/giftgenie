# GiftGenie — Christmas AI Gift & Card Studio

Tell GiftGenie who the gift is for, your budget, and what they love — it picks the gift and writes a heartfelt Christmas card you can share with one link.

**Live demo:** https://giftgenie-7rv.pages.dev

Built for the [Merry Shipmas](https://app.merryshipmas.com) hackathon (Dec 2026) and submitted for judging.

## What it does

Two tools in one bilingual (EN/中文) page:

- **Gift Finder** — turns a recipient, budget, and interests into concrete gift picks with reasons.
- **Card Maker** — generates a personalized Christmas card message and a shareable link that renders the exact card for whoever opens it. No signup, no install; the card state travels inside the URL.

## How it's built

- **Frontend:** Vite + vanilla TypeScript on Cloudflare Pages, with a Pages Function proxying `/api/*` to the API Worker (same-origin, shared-secret protected).
- **API:** a Cloudflare Worker that routes across three free-tier model providers with fall-through on 429/402/5xx:
  1. Dahl Inference (multi-model polling: DeepSeek-V4-Flash, MiniMax-M2.7, GLM-5.3-Flash)
  2. Runcomputer (free models)
  3. OpenRouter (free models)
  
  Each route has a latency budget, and the UI degrades gracefully with an "AI is busy" fallback. Per-IP rate limiting protects the free-tier quotas.
- Everything runs on free tiers; API keys exist only as Worker secrets.

## Run it yourself

```bash
# API Worker
cd api
npm install
cp ../.env.example .dev.vars   # fill in your own provider keys
npx wrangler dev

# Frontend
cd ../frontend
npm install
npm run dev
```

Deploy with `npx wrangler deploy` (api/) and `npx wrangler pages deploy dist` (frontend/), then set the secrets listed in `api/wrangler.toml` with `wrangler secret put`.

## License

MIT — see [LICENSE](LICENSE).
