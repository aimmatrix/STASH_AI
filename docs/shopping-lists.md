# Shopping lists

Shopping lists help students plan everyday purchases separately from long-term savings goals. Users can open them from the dashboard widget or the basket button in Atlas.

## What users can do

- Create multiple named lists, such as a Tesco shop or back-to-school supplies.
- Set a list budget and an adjustable price buffer (10% by default).
- Add items individually or paste a comma-separated / multiline list.
- Set quantities, estimated unit prices, categories and priorities: Essential, Important, Could wait.
- See the projected total, category splits, bought total, remaining estimates and budget headroom after the buffer.
- Review an essentials-first suggested order. Unknown prices are explicitly incomplete; an unpriced essential prevents lower-priority items from appearing safely allocated.
- Discuss a list with Atlas. Atlas receives a fresh saved snapshot each turn, can estimate prices, discuss swaps and propose a complete revised pending list.
- Review and edit Atlas proposals before saving. Existing bought items and actual totals survive a revision. Stale proposals are rejected.
- Tick items bought with one tap; optionally enter the actual total paid for all units from the item editor. An actual total replaces the estimate in the list calculation without adding a transaction or moving money.
- Archive, restore and (from the archived tab) delete lists.
- Review Atlas revisions with plan-level changes (budget, name, shop, buffer) called out explicitly, since a revision may change more than the pending items.

For example, a £200 budget with a 10% buffer leaves £180 for items. If actual purchases plus pending estimates reach £195, the list shows a £15 shortfall against that plan. Prices from Atlas are approximate, not live Tesco prices. Missing prices never become free items.

## Persistence and boundaries

Lists sync through `shopping_lists`, with owner-only row-level security and deletion when the account is deleted. Updates use revision checks to prevent one screen/device silently replacing another's changes. Stable IDs and content checks make retried saves safe after a lost response; a create whose response was lost and then edited becomes the row's first update rather than a dead end. Unreadable rows are skipped, not fatal. The editor keys its loader on the user id, so token refreshes and a late-resolving currency never discard unsaved edits. Failed saves retain the editor contents and show an error. Editing requires a connection to save; this release does not provide an offline write queue.

Each list retains its original currency. Lists do not change wallets, monthly category budgets, pots, savings goals or bank transactions. A list budget describes the user's intended spending and does not reserve those funds. Normal Atlas access limits still apply; the list editor itself has no Pro gate.

## Release steps

1. Apply `supabase/migrations/20260915130000_shopping_lists.sql` through the normal database release process. Review pending migrations before running a general database push.
2. Deploy the updated `gemini-proxy` function (including `_shared/shoppingPlan.ts` and `_shared/personaCore.ts`). The fresh-list context and shopping proposal type require this backend update. An archived or removed list degrades to an `unavailable` note in context rather than failing the chat turn.
3. Release the client build containing the dashboard widget, editor and Atlas card.
4. In staging, create a £200 list, ask Atlas for estimates, review/save its proposal, mark an item bought at a higher actual total, then revisit the list from Atlas and a second device. Verify a different account cannot read the list.

The migration and function have not been deployed from this workspace. Production AI calls and database policies still need the staging smoke check above. Local validation covers shopping maths, proposal parsing, stale revisions, save retries, editor workflows, existing Atlas action cards and dashboard layout compatibility. Validation: 116 targeted tests pass across eight suites; TypeScript and focused ESLint checks pass; production web and iOS JavaScript exports pass. A native simulator walkthrough was not run.
