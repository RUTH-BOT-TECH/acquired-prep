# Deploying ACQUIRED PREP

## Where it lives

| | |
|---|---|
| **Live site** | https://acquired-prep-ng.vercel.app |
| **Vercel project** | `acquired-prep-ng` — `prj_AQrPRhsYNgk8uRx1Zy7LqBgnCfuN` |
| **GitHub repo** | https://github.com/RUTH-BOT-TECH/acquired-prep (`main`) |
| **Database** | Supabase Postgres — 18 users, 19 answers, 3 mock exams |

14 routes verified 200, question bank 7,059 questions across 25 subjects,
diagrams, fonts and offline packs all served, signup → question → answer →
leaderboard all working against Postgres.

## How a deploy works

The app is one Vercel Node function. `api/index.js` re-exports `server/`,
the Express app that serves the API, the React build (`dist/`), the question
bank (`data/`) and the assets (`public/`). `vercel.json` routes every path
to that function and tells Vercel to bundle `data/`, `dist/` and `public/`
alongside it.

```
git add -A && git commit -m "..." && git push origin main
```

Then trigger a production deployment from the `main` branch. Prefer doing
that from the Vercel dashboard (Deployments → ⋯ → Redeploy, or let the Git
integration build on push). Auto-deploy on push is currently **disabled**
for this project (`createDeployments: "disabled"`), so a push alone will not
start a build.

## Environment variables

Only two are needed in production:

| Key | Value |
|---|---|
| `STORAGE_DRIVER` | `postgres` |
| `DATABASE_URL` | Supabase pooler URL (session mode, port 5432) |

Optional: `BOT_API_KEY`, `PAYSTACK_*`, `WHATSAPP_*`, `EXAM_DATE`,
`FREE_QUESTIONS_PER_DAY`, `PREMIUM_*`. See `server/config.js` for all of them.

The Supabase connection must use the **pooler host on port 5432**
(`aws-1-eu-west-1.pooler.supabase.com`). Port 6543 uses transaction-mode
pooling and rejects the `acquired_app` role.

## Local development

```
npm install
npm start          # API + built React app on http://localhost:3000
npm test           # 28 API tests (uses the JSON store, no database needed)
```

The client is prebuilt into `dist/`. To rebuild it after changing `src/`:

```
npx vite build     # needs the devDependencies installed
```

## Gotchas

- **Never re-add `better-sqlite3` to `dependencies`.** It is a native module
  and breaks the Vercel build. `server/store/sqliteStore.js` already handles
  its absence and the store factory falls back to the JSON store locally.
- `public/` and `dist/` contain some legacy files from the pre-React version of
  the site (`public/js`, `public/css`, `public/sw.js`). The React app does not
  use them, but a few routes still serve them, so leave them alone unless you
  are cleaning up deliberately.
- `db/*.sqlite` is git-ignored. Production data lives in Supabase only.
