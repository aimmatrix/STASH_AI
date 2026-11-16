# Phase 27: Plaid transfers (run 10)

Always on, Plaid only (27.5 constant `UK_OWN_WORDS_ARE_OWN = true`). Builder: Opus. Reviewer: fresh Opus.
Commits: 5af1e21d (27.2 ground truth), 993bb6cb (build), 3fbfee06 and 1cc3989b (review rounds 1-2), 14a7cfea and b8c44bcb (final review fixes 2 and 4).

- 27.1 Plaid ids are live bank payments in `resolveMoves`: done (B1 was a real bug; 41 new tests failed on the base).
- 27.2 sandbox ground truth: `npm run check:plaid -- transfers`, fixture `test/fixtures/plaid-sandbox-transfers.json`. Corrections to the brief in RUN10-STATE.md (`payment_meta.reference_number`, v2 categories, 10-row create limit).
- 27.3 no-code categories (ATM, card/loan payment, deposits, standing order/direct debit wording only on non-transfer categories): done.
- 27.4 counterparty and STASH reference: done; payee/payer names never reach a model.
- 27.5 own words: constant plus person/shop exclusion on top of #271's `saysOwnMove`.
- 27.6 official names: done for names; account mask not built (owner question 7).
- 27.7 acceptance table, 26 rows through createPlaid -> syncBank -> refresh, both shapes: done.

Review: round 1 CHANGES (standing order between own accounts counted as spending and income; payee name to the model; official name hid a fee), round 2 CHANGES (money in could not name an own account -> income), round 3 PASS.
Final review: one-word official names ("Monzo", "Nationwide") hid transfers to people -> two-word non-institution names, whole-word match; that then let own credits glued into a word read as income -> whole-word matching on money out only.
