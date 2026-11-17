# Security phase S7: documents, the claims test, review

## Built (S7.1 documents, S7.2 claims test; uncommitted at the time of writing)
- `PLAN.md`: section 11 (Lock-down) gains the security run's always-on guards, the verify page, the emergency tools and the watch;
  new section 17 lists every switch and constant with its default, what it does and the test that pins it (17.1 always on, 17.2
  switches and constants, 17.3 the order to turn them on, 17.4 accepted limits); owner questions 203 to 229 in 14.1.
- `docs/security-page.md` (DRAFT): the public page in plain words. Every promise carries `<!-- claim: <id> -->`, with
  `switch=NAME` when it is true only while that switch is on. The honest limits from brief section 0 have their own section. The short
  provider table is a placeholder for the orchestrator.
- `docs/security-runbook.md`: emergency stop, rekey, each provider's key and where to change it, restoring, who must be told and by
  when (the ICO within 72 hours, affected people without undue delay), first switch-on of retention, sealing side files and rolling it
  back, losing a key, a person locked out, the final web address, the turn-on order, the owner actions of brief section 6.
- `docs/privacy-additions.md`: "Security run additions (draft)": Face ID (only a public key stored), the payback hold, notices, private
  mode, quiet numbers, keeping times, sealed lists, the data view and export, secrets typed in chat, checked providers, and the heading
  "Outside providers: what each keeps" with the orchestrator's placeholder.
- `.env.example`: every new switch and override with one comment line each; code-only constants named in one comment block.
- `docs/whatsapp-templates.md`: the S6.4 notices, the payback hold line and the verify-link lines recorded as replies inside the window
  (no template needed); the four hidden-form templates from S4.4 checked present.
- `test/securityClaims.spec.ts`: one table (`CLAIMS`) from claim id to guard specs and switches. Fails when the page names an unknown
  claim, a claim has no guard or its guard file is missing or empty, the table keeps a claim the page dropped, a switch on the page
  differs from the table or is not read by `src/`, the published page uses a banned phrase ("end-to-end encrypted" unless "not ...",
  "bank-level"/"bank-grade", "we don't store your data", "zero risk" and similar), or the honest limits are missing. The checker is
  tested against pages that break each rule.

## Tests run (this task)
`npx tsc --noEmit -p .` exit 0. `npx vitest run test/securityClaims.spec.ts test/features.spec.ts test/whatsappWindow.spec.ts
test/onboardingTrim.spec.ts test/waitlistHolding.spec.ts test/foundersRefresh.spec.ts test/billing.spec.ts` exit 0, 7 files, 467 passed
(the specs that read `.env.example` or `docs/whatsapp-templates.md`).

## Decisions taken
- Turn-on order (PLAN 17.3): the brief's order, with `SECRET_GUARD_ENABLED` and `SECURITY_WATCH_ENABLED` early (invisible, no
  dependency; the watch then counts Face ID failures from the first day), `SAFETY_ANSWERS_ENABLED` after `DATA_VIEW_ENABLED`,
  `SEAL_SIDE_FILES` just before `RECORD_RETENTION`.
- Owner questions numbered from 203, not 184: 184 to 191 are already used in `reports/OWNER-QUESTIONS.md`, and 192 to 202 hold the owner's run 10 answers (this run first numbered its questions from 192; each moved up by 11 when it was merged with run 10, 16 Nov 2026).
- Claims with no test that can prove them ("never sold", "we never ask for your card number") are left off the page.

## S7.3 (orchestrator, not done here)
The sweep with every switch on and all off, the reviewer's break-it probes, the four gates with `out/` compared to the base, the
`package.json` / `package-lock.json` diff, the provider table, and the PR into `feat/stash-assistant-product`. No deploy, no switch on.

## Owner questions
All of 203 to 229 (PLAN 14.1); new from writing the runbook: 229 (no support reset for a locked-out person).
