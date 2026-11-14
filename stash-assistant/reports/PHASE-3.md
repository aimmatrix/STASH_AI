# Phase 3 report: lock it down
Branch and commit: feat/stash-assistant-product @ a9359d99 (this report is committed on top). Phase start 504864d5 (2,670 passed, 1 skipped).
Gates on a9359d99 (keys unset, each run alone, no pipe): typecheck exit 0; vitest exit 0, 61 files, 2,876 passed, 1 skipped; e2e exit 0, sam/priya/jay/alex 0 problems each, guard.log 4 rejected replies; `out/` byte-identical to the phase start.

## Failed, parked
None.

## Tasks
| Task | Commits | Rounds | Final verdict |
|---|---|---|---|
| 3.1 admin routes, webhooks, inbound hygiene | b3d1b77d | builder, first review | PASS, no findings |
| 3.2 identity, tokens, re-sign-up, trusted numbers | ccd6d5f6, f0458742 | 1 rework round | PASS, no findings |
| 3.3 logs and lock-down leftovers | a9359d99 | builder, first review | PASS, no findings |

### Task 3.1 (b3d1b77d)
- **New:** `src/server/adminAuth.ts` (SIMULATOR switch, `ADMIN_SECRET`, constant-time compare, panel cookie = HMAC of the secret, 10 wrong tries a minute → 429), `src/server/rateLimit.ts`, `src/server/replayGuard.ts`; `test/lockdown.spec.ts`, `test/support/admin.ts`.
- **Changed:** `src/server/routes.ts` (route table comment; admin block), `linkRoutes.ts` (`/pay/:token/test` gated), `index.ts` (refuses to start with `SIMULATOR=1` and no secret of 16+ characters), `transport/loopmessage.ts` (`message_id`), `types.ts` (`seenWebhookIds`), `.env.example`, `README.md`.
- **Behaviour:** without `SIMULATOR=1` the panel, its scripts and every admin `/api/*` route return 404 for every method and spelling; with it they need the secret (header, bearer or the panel cookie; never a URL). Twilio checks `X-Twilio-Signature` against `PUBLIC_BASE_URL` (live mode never trusts Host headers); LoopMessage a shared secret (scheme UNVERIFIED); Stripe the existing HMAC (raw body, 5-minute tolerance). Replays by MessageSid / message id / event.id return 200 and do nothing; ids are kept in the store (5,000, 7 days) and recorded only after the signature passes. Rate limits: sign-up 10/h per IP and 3/h per phone; waitlist 10/h per IP and 5/h per phone; inbound 30/min per sender, dropped silently.
- **Tests:** 94; 61 fail on 504864d5 (the 33 that pass guard existing signature checks). Existing specs (server, imessage, e2e, sse, linkRoutes) only gained admin setup; the reviewer re-ran them on the old code: 126 pass.

### Task 3.2 (ccd6d5f6, f0458742)
- **New:** `src/brain/identity.ts` (ids, token lifetimes, `removeUser` / `removeAllUsers` → `forgetUser`), `src/transport/trust.ts`; `test/identity.spec.ts` (57 tests).
- **Behaviour:**
  - New user ids are `u_` + 128 random bits; phone lookups only through `store.findByPhone`. Stored users keep their old phone-derived ids (credentials are sealed to the id; renaming would orphan them).
  - Link tokens expire after `LINK_TTL_MS` (24 h), re-link after 7 days, pay after 14 days (a text always carries one with 7+ days left). Tokens are claimed before the bank is asked, so a reused or raced token attaches nothing. A held link released after 24 h is re-made.
  - `?demo=1` / `?persona=` do nothing without `SIMULATOR=1`. A callback whose `state` is not this link's token changes nothing. Mono no longer falls back to the newest account of any customer when the customer id is missing (a real cross-user hole, closed).
  - Re-sign-up with a known number never removes or re-welcomes: every stored field survives (one test per field group, plus paidAt and trial dates). A trusted number gets one "You're already set up" line (not in quiet hours, not paused, not twice in 24 h); a pending one changes only consent time and app.
  - A number is trusted only after a real inbound on that channel. Until then sign-up messages are held and released once at the first text; every other kind is recorded as `unverified` and never sent. Held messages are claimed (`sending`) before the first await and inbound is handled one at a time per user, so two first texts at once send each message once (the same race existed on base for iMessage; fixed too).
- **Rounds:** first review CHANGES (welcome and question sent twice when two first texts arrive together); one rework; PASS.
- **Existing tests edited** (the reviewer judged each forced by the task, none weakening): `onboard.spec.ts` ("same phone replaces the user" reversed to "keeps everything"; `userIdForPhone` test replaced), `router.spec.ts`, `bankSyncRound2.spec.ts`, `bankSyncHardening.spec.ts`, `sender.spec.ts` (stamps a first inbound), `server.spec.ts`, `linkRoutes.spec.ts`, `timezone.spec.ts`.

### Task 3.3 (a9359d99)
- **New:** `src/log.ts` (`maskPhone`, `maskUserId`, `errorName`, `safeError`, `safeText`, `redactLine`, log sinks; the call table is a comment there and a test checks it is complete), `src/server/proxy.ts`, `src/transport/timeout.ts`; `test/logs.spec.ts`.
- **Behaviour:** the `LLM_PROVIDERS` warning echoes only plain names of 20 characters or fewer, otherwise "an unrecognised value", and warns when the listed providers have no key. Every log line masks phones and legacy ids (`u_•••123`), prints error name/code/status only, never Stripe's message, session ids, amounts, bodies or tokens. A live server no longer writes `out/guard.log` (it wrote full rejected replies with raw user ids before); it prints a safe line to stdout; the file is written only with `SIMULATOR=1`. `TRUST_PROXY=<n>` is a hop count (1–5; `true` = 1; anything else = none). The panel HTML shells are admin-only. Twilio and LoopMessage sends time out after `SEND_TIMEOUT_MS` = 10 s; a timed-out send is recorded as failed and never re-sent by any path.
- **Tests:** 55 new; 36 fail on f0458742 by assertion (with the three new modules shimmed in so the files load).

## Acceptance checklist
- Control panel, simulator and every admin `/api/*` route off unless `SIMULATOR=1`, and need an admin secret even then: **done** (3.1; one test per route for 404 without SIMULATOR and 401 without the secret).
- Webhooks check provider signatures: **done** (3.1; Twilio, LoopMessage (scheme UNVERIFIED), Stripe).
- Random user ids: **done** (3.2, `identity.spec.ts` §1).
- Unguessable, expiring tokens; `LINK_TTL_MS` real; `?demo=1` only in the simulator: **done** (3.2 §2–3).
- Re-sign-up never deletes the user or restarts the trial; every store field since Phase 0 handled: **done** (3.2 §5, incl. "re-sign-up keeps paidAt and trial dates").
- A number trusted only once the person has texted first: **done** (3.2 §6).
- Rate limits on sign-up and inbound; duplicate inbound dropped by provider message id: **done** (3.1).
- Mono callback attaches only to the user who started the link: **done** (3.2 §4).
- Logs never carry secrets or bodies; `LLM_PROVIDERS` warning fixed: **done** (3.3).
- Replayed webhook ignored: **done** (3.1).

## Not done or not verified
- LoopMessage's webhook auth scheme and inbound `message_id` field, and whether Mono's redirect adds a `state` parameter: UNVERIFIED (no live calls).
- Rate limits and the replay memory are per process (they reset on restart; one process only).
- A server was found listening on port 4410 (PID 20267, started 15:02 on 10 Nov from the product worktree's own folder, `src/server/index.ts`). No task in this run is recorded as leaving it running; it was left alone. It is not the live server (4400/4401, PIDs 79226/79149, unchanged).

## Dependency changes
`git diff 504864d5 -- stash-assistant/package.json stash-assistant/package-lock.json`: none.

## Questions for the owner
1. **Live server config before this code runs anywhere:** `PUBLIC_BASE_URL` is now required for Twilio webhooks (without it every Twilio message is refused); `ADMIN_SECRET` (16+ characters) is required with `SIMULATOR=1`; `TRUST_PROXY` should be the real proxy count (1 for cloudflared).
2. Local dev now needs `SIMULATOR=1` and `ADMIN_SECRET` in `.env` to see the panel. OK?
3. Rate-limit numbers: sign-up 3 an hour per phone (testing one phone more often will hit it), waitlist 5, inbound 30 a minute.
4. A bad Stripe signature returns 400 (Stripe's convention), not 401/403. Keep?
5. Text-first line: `Text Stash "Hi Stash" first: I can only reply once you have messaged me.` (`TEXT_FIRST_LINE`).
6. "You're already set up. Just text me anytime." on re-sign-up (`alreadySetUp`): wording, and send it at all?
7. Token lifetimes: link 24 h, re-link 7 days, pay 14 days.
8. Should a re-sign-up be allowed to fix a mistyped name or email on a pending (never-texted) account? Today it cannot; that email goes to Stripe and Mono.
9. WhatsApp users from before this change who never texted Stash now get nothing until they text (Twilio's 24-hour window already blocked most of it). OK?
10. Send timeout 10 s (`SEND_TIMEOUT_MS`), not 15 s. OK?
11. Live logs now go to stdout. Right for the host?

## Accepted limits in the unsafe direction
1. A restart between claiming a held welcome and sending it loses that welcome (never sent twice by design).
2. Released sign-up messages go out at the time the person first texts, even in quiet hours (a reply to their own text; iMessage already did this).
3. Kept legacy ids contain phone digits; logs mask them, but the store and admin views still show them.
4. `delivery.error` (store, admin panel) can still hold provider error text; `state.guardLog` keeps rejected replies (store, not logs).
5. An old Twilio delivery can be replayed after the replay memory forgets it (7 days or 5,000 newer ids); Twilio signatures carry no timestamp.
6. The admin cookie is fixed by the secret: a stolen cookie works until the secret is rotated.
7. The Welcome replay in the panel deletes before it validates (admin-only).

## Risks the next phase should know about
- **Phase 4:** `src/server/inbound.ts` now queues texts per user; the router runs inside that queue. The first text from an untrusted number is not routed to the brain (it releases held messages). `normaliseText` keeps "&" (2.4).
- **Phase 5:** STOP/START must work for pending (untrusted) accounts too, and before the trust check. "Delete my data" must go through `removeUser` (it calls `forgetUser`); a guard test forbids calling `store.remove` elsewhere. `/pay/:token/test` is already gated (3.1). The pay-link timing default must respect the trust rule (no pay text to an untrusted number).
- **Phase 6:** the replay memory and rate limits live in the store meta / process memory; the SQLite move should keep `seenWebhookIds` and make "record id + handle" one transaction. Logs go through `src/log.ts`; analytics events must use its masking.
- **Test runtime:** 61 files; about 15 s wall.
