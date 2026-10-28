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

## Remaining (updated as work lands)

- Priority 3: prompt consolidation (40% heuristic vs computed check, duplicate
  structure rules).
- Priority 4: character perspectives.
- Priority 5: Solon memory eligibility (existing atlasMemory).
- Priority 6: call context freshness, heard vs generated history.
- Priority 7: model comparison: needs an authorized live budget (not done).
