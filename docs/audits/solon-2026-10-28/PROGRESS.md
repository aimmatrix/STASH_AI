> **Superseded (29 Oct 2026).** Kept as the record of its date. Current status, results and open items are in [COMPLETION-2026-10-29.md](COMPLETION-2026-10-29.md); claims below about the decision guard, card persistence, the evaluation harness and readiness are out of date.

# Solon audit implementation: progress note

Worktree `../stash-wt-solon-audit`, branch `feat/solon-audit-improvements`, based on
`origin/main` ad044b6e (fetched 28 Oct 2026). Local commits only: nothing pushed,
merged, deployed or published.

## Done

| # | Commit | What |
|---|---|---|
| 0 | 2c650315 | Audit report, probes and baseline results added unchanged |
| 1 | 9a3c2ec8 | Integration branch (bc987cb3, merge base 5ea9200f) Solon source and tests ported by three-way apply. Main's newer work kept: Recap removed, spoken money rule, localized purchase sentences, Atlas wait-until wording, verdict and swearing signals from brainTurn |
| 2 | 970e0145 | Translated badge/prose conflicts repaired using the model's own tag; saving route offered as "If you can spare…" in all 7 languages; "No nicknames" then "call me bestie again" allows bestie only, survives trimming, kept by the reply strip; new suite `__tests__/solonAudit20261028.test.ts` |
| 3 | 634fe650 | Solon text chat proposes log/goal/pot/contribute/plan_day cards (declared-caps builds only), answers app how-tos from shared APP KNOWLEDGE, broader useful scope, honest food limit |
| 4 | d8778d57 | One purchase policy, help not repeated refusals, route-finding characters |
| 5 | 4cfe4611 | Call heard-versus-generated history, background context refresh |
| 6 | 9e5692f1 | Scripted six-character conversation test; preference turns carry no badge |
| 7 | e3878b59 | Independent review fixes (English-lock directive, heard record lifetime, advice not an action, re-ban) |

## Decisions

- Integration evidence (`docs/verification/2026-10-13-solon-finish`, 2026-10-12 report,
  eval harness) was not copied: it stays on `codex/solon-conv-a1-integration` as the
  historical record. Its automated-judge results describe that branch, not this one.
- English badge repair still reads the prose (openerConflict). The model-tag repair
  runs only on translated replies, so a mis-tagged but correct English reply is kept.
- Food tools stay with Atlas. The proxy's tool loop is tied to the nearby free-try
  ledger, location, halal resolution and a roast retry that assumes Solon has no
  tools. Enabling it needs a live tool-loop test, which needs a paid model budget.
- Solon cards are limited to kinds whose confirm card already works the same in any
  conversation. Edit/delete/budget/shopping are left out until reviewed for Solon.
- Cards need declared caps. The 2.3.5 client at 14a45527 (memory: current iOS 2.3.5
  OTA head; not re-verified against the served manifest) declares them on Solon text
  turns and renders `ActionProposalCard` for any persona.

Final status and verification: [IMPLEMENTATION.md](IMPLEMENTATION.md).

## Remaining

- Live evaluation with an authorized budget (Priority 7); device/audio checks.
- Solon memory (needs a product decision), Solon food tools, more card kinds.
- Prompt length reduction, measured against an evaluation.
- Deploy and OTA: not authorized by this work.

## Review pass (28 Oct evening)

Independent review of 5f7570c9 resolved: commits 7e9afbf4 → 0a3391b7 (see
IMPLEMENTATION.md §Review pass and REVIEW.md §6). Final evaluation pre-registered
(eval/FINAL-PLAN.md, a6a2acff) and not run: it needs a new budget. Smoke
diagnostic records in eval/final-smoke*. Device checklist: DEVICE-CHECKLIST.md.

## Follow-up (28 Oct late)

The completion check of b005fd35 is resolved in commits ad342ca6 → d13ed1f1; see
[followup/RESPONSE.md](followup/RESPONSE.md).

- **Guard:** an unrelated amount no longer approves a purchase.
- **Real-database card tests** and **real-playback interruption tests** added.
- **Harness:** the data-loss crash is fixed.
- **Baseline:** the pre-registered one is not production; deployed v197 is
  uncommitted source.

Remaining:
- The paid evaluation (needs authorization and a baseline choice).
- Human ratings.
- The device checklist.
- Reconciling v197 into the deploy folder before any deploy.
