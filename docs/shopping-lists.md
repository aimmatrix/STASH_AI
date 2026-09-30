# Shopping lists

Shopping lists help students plan everyday purchases separately from long-term savings goals. Users can open them from the dashboard widget or the basket button in Atlas.

## What users can do

- Create multiple named lists, such as a Tesco shop or back-to-school supplies.
- Set a list name and budget. New manual lists have no price buffer; existing and Atlas-proposed buffers are preserved and explained in the total.
- Add items individually or paste a comma-separated / multiline list. Quick add understands quantities such as `2 milk`, `2x milk`, `eggs x12` and `bread (3)`, while preserving pack sizes and product names such as `500ml milk`, `6 pack of coke` and `Xbox360`.
- Tap an item row to edit its name, quantity, optional unit price and priority: Essential, Important, Could wait. Categories are retained internally without adding another field to the form.
- See the projected total and budget headroom. Missing prices, estimated purchases and any price buffer remain visible on list cards as well as in the editor.
- Items appear in priority order with purchases last. Unknown prices are explicitly incomplete; an unpriced essential prevents lower-priority items from appearing safely allocated.
- Discuss a list with Atlas. Atlas receives a fresh saved snapshot each turn, can estimate prices, discuss swaps and propose a complete revised pending list.
- Review and edit Atlas proposals before saving. Existing bought items and actual totals survive a revision. An outdated or invalid suggestion opens the latest saved list with an explanation and a direct action to ask Atlas for a fresh plan, without applying the suggestion. Archived and completed lists keep their normal restore/reuse actions. If the original list no longer exists, users can explicitly review the suggestion as a new draft with a new ID.
- Tick items bought with one tap; optionally enter the actual total paid for all units from the item editor. An actual total replaces the estimate in the list calculation without adding a transaction or moving money.
- Mark a shopping trip as done. The completion sheet asks which items were bought, requires the amount paid for each one and optionally records the loyalty or membership card used.
- Reuse a completed list as a fresh active list. Paid unit prices become the new estimates, while bought marks and paid totals reset.
- Opt in to sharing item prices with Atlas. This is off by default and shares item, store, price, broad region and loyalty-card use without the user's name or list name.
- Archive and restore lists, or delete any saved list directly from the top of its editor. Deletion is available for active, completed and archived lists, including while editing, and requires confirmation.
- Use one main bottom action: Save list while editing, then Estimate prices with Atlas while any price is missing, otherwise Mark list as done. A list Atlas already priced is never sent back to Atlas to plan again, and an empty list has no bottom action. Editing an archived list saves it in the archive before offering Restore list.
- Save items still typed in the add box without needing to tap + first. Failed saves retain that text, and navigating back asks before discarding it.
- Review Atlas revisions with plan-level changes (budget, name, shop, buffer) called out explicitly, since a revision may change more than the pending items.

For example, a £200 budget with a 10% buffer leaves £180 for items. If actual purchases plus pending estimates reach £195, the list shows a £15 shortfall against that plan. Prices from Atlas are approximate, not live Tesco prices. Missing prices never become free items.

## Persistence and boundaries

Lists sync through `shopping_lists`, with owner-only row-level security and deletion when the account is deleted. Completion uses a revision-checked database function so the completed plan, loyalty details and opted-in price observations commit together. Raw observations cannot be read by app users. The backend only receives one-year median prices after at least three distinct users have contributed to the matching item, currency, region and store; loyalty and regular medians each need their own three-user group. Updates use revision checks to prevent one screen/device silently replacing another's changes. Stable IDs and content checks make retried saves safe after a lost response; a create whose response was lost and then edited becomes the row's first update rather than a dead end. Unreadable rows are skipped, not fatal. The editor keys its loader on the user id, so token refreshes and a late-resolving currency never discard unsaved edits. Failed saves retain the editor contents and show an error. Editing requires a connection to save; this release does not provide an offline write queue.

Each list retains its original currency. Lists do not change wallets, monthly category budgets, pots, savings goals or bank transactions. A list budget describes the user's intended spending and does not reserve those funds. Normal Atlas access limits still apply; the list editor itself has no Pro gate.

Atlas revision proposals use the version of the list actually read for that request, overriding model-generated revision numbers. The editor and database still reject changes made after that snapshot. Without a saved-list context, model-supplied list IDs become new drafts rather than revisions to nonexistent or historical lists. Reloading a saved list after a failed proposal save discards the suggestion instead of applying it again.

## Release steps

1. Apply `supabase/migrations/20260915172404_shopping_lists.sql`, then `supabase/migrations/20260915172456_shopping_completion_price_learning.sql`, through the normal database release process. Review pending migrations before running a general database push.
2. Deploy the updated `gemini-proxy` function (including `_shared/shoppingPlan.ts` and `_shared/personaCore.ts`). The fresh-list context, shopping proposal type and privacy-thresholded price estimates require this backend update. A completed, archived or removed list degrades to an `unavailable` note in context rather than failing the chat turn.
3. Release the client build containing the dashboard widget, editor and Atlas card.
4. In staging, create a £200 list, ask Atlas for estimates, review/save its proposal, finish it with paid prices and a loyalty card, then reuse it. Verify the reused list carries the paid unit prices as estimates and resets all purchase marks. Complete opted-in matching lists from three test accounts, confirm Atlas receives only the aggregate median, and verify a different account cannot read either the list or raw observations.

## Completion check — 2026-09-15

Claude's interrupted session identified a missing live `shopping_lists` table and an older deployed `gemini-proxy` as the causes of the list-loading error and Atlas replies without a shopping card. The resumed session could not independently inspect or update that deployment: both `supabase migration list --linked` and `supabase functions list --project-ref inilmwnucqhxdnznlidt` stopped because the CLI has no access token. Run `supabase login` before completing the release steps above. Inspect the remote migration history first and apply only the shopping migration; this checkout also contains unrelated pending work. No database migration, function deployment or app release was performed during the resumed session.

Local validation covers shopping maths, proposal parsing, stale revisions, save retries, unsent quick-add text, archived edits, completion prices, loyalty details, reuse and the three-user privacy threshold. The latest shopping run passes **84 tests across 11 suites**, and the complete suite passes **7,939 tests across 400 suites**. Focused ESLint has no errors, and production web and iOS JavaScript exports pass. The full TypeScript check currently reaches one unrelated concurrent error in `app/profile/notifications.tsx`; no shopping file errors are reported.

The iPhone simulator walkthrough verified quantity quick add, item editing with blank prices, quantity changes, bought-item controls, optional purchase totals and the unsaved-changes prompt. A follow-up fix distinguishes missing shopping storage (`42P01` / `PGRST205`) from normal empty results and other load failures. Development builds now fall back to account-scoped AsyncStorage only when the table is missing, show “Testing locally,” and support create, edit, archive, restore and delete without blocking simulator testing. Release builds keep the quiet “Shopping lists are not available yet” state. Successful empty remote reads show “No lists yet. Tap New list to start one.” Local test lists are deliberately not synced; after deployment, the app automatically uses Supabase and new lists should be used for the Atlas staging check. This follow-up passed 73 shopping tests across nine suites and focused ESLint. The latest full TypeScript run reported only unrelated concurrent changes in `lastActive.test.ts` and `app/profile/notifications.tsx`; no shopping file errors were reported. A complete local create-and-save flow was verified in the iPhone simulator, leaving a list named “Local test shop” ready for manual testing.
