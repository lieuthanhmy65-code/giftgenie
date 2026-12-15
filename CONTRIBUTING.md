# Contributing to GiftGenie

Thanks for stopping by! GiftGenie is a small hackathon project, and contributions of any size are welcome.

## Ways to help

- **Try the live demo** at https://giftgenie-7rv.pages.dev and open an issue for anything that looks broken, reads awkwardly in either language, or could feel better.
- **Gift ideas**: the Gift Finder prompts live in `api/src/index.ts`. Better prompt wording, more gift categories, and sharper budget handling are all fair game.
- **Card designs**: new tones or card layouts in `frontend/` are very welcome.
- **Translations**: the UI ships in English and Chinese; a third language would be lovely.

## Running it locally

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

You will need your own free-tier keys for at least one model provider (Dahl Inference, Runcomputer, or OpenRouter). Keys go in `.dev.vars` locally and in Worker secrets in production — never commit them.

## Pull requests

- Keep changes focused: one idea per PR.
- Match the existing style (vanilla TypeScript, no framework on the frontend).
- If you change a prompt, include a before/after example of the model output in the PR description.
- Test both languages if your change touches UI copy.

## Code of conduct

Be kind. This is a Christmas project, after all. 🎄
