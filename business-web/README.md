# Stash for Business — website slice

The first Stash for Business website: sign in, create a business, confirm a dated
balance, add bills, money coming in, reserves and a buffer, see the 30-day forecast,
ask "Can the business afford this?", read the explanation and save the decision.

Draft product copy. Not deployed anywhere. See `../MORNING.md` for the overnight handoff.

## Run

```sh
cd business-web
npm install
npm run dev            # http://localhost:5317  (demo: http://localhost:5317/demo)
```

With no Supabase settings the site runs in **local mode**: accounts and figures stay in
the browser (passwords only hashed locally; not real security).

To use real accounts on a **local** Supabase stack (separate from the personal app's):

```sh
supabase start --workdir .                     # project_id stash-business-local, API on :55621
supabase status --workdir . -o env             # copy API_URL and ANON_KEY
printf 'VITE_SUPABASE_URL=%s\nVITE_SUPABASE_ANON_KEY=%s\n' "<API_URL>" "<ANON_KEY>" > .env.local
npm run dev
```

The app and the isolation test refuse to run against the personal-app production project.
Never `supabase db push` this schema to `inilmwnucqhxdnznlidt`.

## Code map

- `../lib/business/` — the pure cash engine (`cashEngine.ts`), duplicates, fingerprint,
  formatting, the template explainer, purchase-date comparison (`compareDates.ts`), the weekly
  briefing (`briefing.ts`, `briefingText.ts`) and the CSV exports (`exportCsv.ts`). Tested by
  `../__tests__/businessCashEngine.test.ts`, `businessExplain.test.ts` and
  `businessBriefingExport.test.ts` (root `npx jest`).
- `src/data/` — `BusinessRepository` with a browser-storage adapter and a Supabase adapter.
- `src/auth.ts` — sign-in behind one interface (Supabase or local mode).
- `src/screens/` — one file per screen.
- `supabase/migrations/` — tables, row-level security, `create_business`,
  `save_business_inputs`, `export_business`, and `weekly_reviews` (second migration).

## Checks

```sh
npx tsc --noEmit                 # web type-check
npm run build                    # production bundle (~274 KB JS, 82 KB gzipped)
npm run test:isolation           # needs the local stack running
```

Browser checks (headless Chrome) live in `scripts/browser-checks/`: `e2e-demo.mjs`, `e2e-accounts.mjs`,
`e2e-finish.mjs` (briefing, edit, mark paid, compare dates, export, focus, 320px reflow) and `shoot.mjs`.
See the header of each file.
