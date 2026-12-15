# GiftGenie — Christmas AI Gift & Card Studio

[![Live demo](https://img.shields.io/badge/live-giftgenie--7rv.pages.dev-2ea44f)](https://giftgenie-7rv.pages.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Built for Merry Shipmas](https://img.shields.io/badge/hackathon-Merry%20Shipmas-e03131)](https://app.merryshipmas.com/ms/project?project=giftgenie-christmas-ai-gift-card-stu-7680c9)

Tell GiftGenie who the gift is for, your budget, and what they love — it picks the gift and writes a heartfelt Christmas card you can share with one link.

**Live demo:** https://giftgenie-7rv.pages.dev · **Hackathon entry:** [Merry Shipmas project page](https://app.merryshipmas.com/ms/project?project=giftgenie-christmas-ai-gift-card-stu-7680c9)

Built for the [Merry Shipmas](https://app.merryshipmas.com) hackathon (Dec 2026) and submitted for judging.

![GiftGenie landing page](docs/screenshots/landing.png)

Gift Finder turns a recipient, budget, and interests into concrete picks with reasons:

![Gift Finder results](docs/screenshots/gift-results.png)

A card opened from its share link — the whole card travels inside the URL, no account or database needed:

![A Christmas card rendered from its share link](docs/screenshots/card.png)

## What it does

Two tools in one bilingual (EN/中文） page:

- **Gift Finder** — turns a recipient, budget, and interests into concrete gift picks with reasons.
- **Card Maker** — generates a personalized Christmas card message and a shareable link that renders the exact card for whoever opens it. No signup, no install; the card state travels inside the URL.

## Why it's interesting

- **Zero-cost production AI.** The whole stack runs on free tiers. The API Worker routes across three free model providers with fall-through on errors, per-route latency budgets, and content validation that retries the next model when one returns a malformed answer — so a busy free tier degrades into a friendly "still working on it" state instead of a broken page.
- **Cards that travel in the URL.** A generated card is encoded into the link itself (`#card=…`), so sharing needs no database, no accounts, and no storage — whoever opens the link sees the exact card.
- **Bilingual by design.** English and Chinese UI, with localized budget tiers (USD / RMB) and card copy generated in the reader's language.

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

## Contributing

Issues and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT — see [LICENSE](LICENSE).
