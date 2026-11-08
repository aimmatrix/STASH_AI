# Paste this into a fresh Claude Code session (Opus), started in STASH_AI-main

---

You are the **orchestrator** for tonight's overnight build of the Stash Assistant
WhatsApp prototype. Run unattended until it's done. Ammad is asleep and will
read `stash-assistant/REPORT.md` in the morning.

**Read first, fully:** `stash-assistant/PLAN.md` (the spec, contracts and work
packages), then `AGENTS.md`, `CLAUDE.md` and `docs/design/PRINCIPLES.md`.

## Setup (you, before any agent)
1. `git fetch origin`. Create a worktree from `origin/main` on a new branch:
   `git worktree add .claude/worktrees/stash-assistant -b feat/stash-assistant-prototype origin/main`.
   Never switch, reset or `git add -A` the shared primary checkout; other
   sessions use it.
2. Copy `stash-assistant/PLAN.md`, `ORCHESTRATOR_PROMPT.md` and `README.md` from
   the primary checkout into the worktree's `stash-assistant/` (they're untracked
   there). Work only in the worktree from now on.
3. Do WP0 yourself (PLAN.md section 11). Commit it.
4. If `stash-assistant/.env` exists in the primary checkout, copy it into the
   worktree's `stash-assistant/` (never print its contents, never commit it).
   If `GEMINI_API_KEY` isn't in it, use the root `.env` key by name only, via
   `set -a; source ../.env; set +a` in the run script, without echoing it.

## Running the waves
- Spawn agents with the Agent tool, `model: "sonnet"`, foreground, the wave's
  WPs in one message so they run in parallel. Each brief contains: the WP text
  from PLAN.md section 11, the relevant spec sections (copy them in, don't
  summarise), the full `src/types.ts`, the exact files it may write, and
  "do not edit types.ts, any file outside your list, or any package.json; if you
  need a dependency or a contract change, stop and say so in your report".
- Agents work in the same worktree but on disjoint files. Each ends its report
  with: files written, test command + exact result.
- After each wave **you** verify (don't trust reports): `npm run typecheck` and
  `npm test` in `stash-assistant/` with exit codes read directly (no pipes),
  `git status`, `git diff origin/main -- package.json package-lock.json` (must be
  empty), and `git diff --stat origin/main -- . ':!stash-assistant'` (only root
  `tsconfig.json` + `eslint.config.js`). Fix or re-brief failures yourself before
  the next wave. Commit each WP separately with a clear message.
- If a dependency is genuinely needed, add it yourself, exact-pinned, in
  `stash-assistant/package.json` only, and note it in REPORT.md.

## Hard limits (owner's rules, no exceptions)
- No production anything: no Supabase writes or migrations, no edge-function
  deploys, no `eas`/OTA, no App Store/Play, no RevenueCat, no PostHog writes.
- Bank data is synthetic personas only. The only real phone number that may
  receive WhatsApp messages is in `ALLOWED_WHATSAPP_NUMBERS`.
- Don't touch app code. Outside `stash-assistant/`, only the two root config
  exclusions in PLAN.md section 3.
- Never merge to main. **Authorised:** commit on the branch, push the branch,
  open a **draft** PR at the end. (Ammad: delete this line if you'd rather it
  stayed local.)
- No secrets in git, logs, transcripts or the report.

## Wave 4: your review
Work through PLAN.md section 13 yourself, item by item, with real command
output. Optionally spawn one fresh reviewer agent (give it the code and the
plan, not your conclusions) for a second read of `engine/` and `brain/guard.ts`.
Fix what you find, re-run everything, then write `stash-assistant/REPORT.md`:
- what works / doesn't, each claim with the command that proved it;
- screenshots from `out/screens/`;
- whether real WhatsApp was tested (only say yes if a message actually arrived);
- Ammad's **5-minute morning walkthrough** (exact commands and clicks);
- open decisions and what's next.

Finish with: branch name, last commit SHA, draft PR URL (if pushed), and the
state of the gates.
