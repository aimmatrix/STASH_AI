# Solon and Atlas review — 18 September 2026

Implemented call captions driven by audio playback position, interruption-safe caption updates, immediate display of completed speech recognition, microphone pickup feedback, longer natural-pause tolerance, and tutorial instructions for choosing a personality. Word timing is proportional to clip playback: the audio API does not supply word timestamps. Whisper returns text after a completed recording, so this does not add streaming interim transcription.

Shopping screens explain that estimates are optional and offer Atlas estimation directly. Unknown prices no longer imply the entire budget is left over. Navigation dismisses to the list hub and then the dashboard. Atlas requests use concise user-facing language. Development-only local lists can send fresh account-scoped snapshots; the server accepts those only when an explicit missing-schema error prevents canonical list lookup.

The server changes improve estimate proposals, dietary constraints, food-query routing, and useful food-plan fallback responses. Review also found a concrete server bug: the saved-list price lookup read `regionCode` before its `const` initialization, which throws on active nonempty lists. Region lookup now precedes shopping context construction. The updated `gemini-proxy` was deployed and verified in the iOS simulator on 18 September 2026.

## Verification

- TypeScript: `npx tsc --noEmit` passed.
- The app TypeScript configuration excludes server functions. A separate TypeScript invocation against `gemini-proxy/index.ts` identified the region initialization error; Deno-specific imports/globals cannot be fully checked without the Deno runtime.
- Full Jest run before concurrent group-chat edits: 415 suites / 8,167 tests passed. After final server corrections, a repeat passed 8,188 tests and failed one unrelated `groupChatMentions` expectation because concurrent changes added Grok to the options. That concurrent work was left untouched. See the task response for the final focused test result.
- Final focused run: all 30 suites / 481 tests passed across shopping, budget meals, nearby food, Solon calls, voice helpers, TTS playback and tutorial coverage.
- Targeted ESLint and `git diff --check` passed.
- iPhone 17 Pro simulator: created “Atlas estimate check” with a GBP 30 budget and milk, bread and cream without prices; verified missing-estimate guidance and CTA.
- Simulator: one Back from the editor returned to the list hub; one more returned to the dashboard.
- Simulator: short Solon call played the greeting, recognized a user turn, displayed it and progressively displayed the reply. The call was ended and its transcript saved.
- Simulator after deployment: Atlas estimated milk at £1.20, bread at £1.10 and cream at £1.50; returned a review proposal; calculated £3.80 total; and saved the reviewed list successfully.
- Simulator after deployment: a £12 halal food plan avoiding peanuts returned an £11.90 own-brand basket, meal suggestions, £0.10 remaining, estimate disclosure and label-check guidance.
- Simulator after deployment: Solon connected, transcribed a turn, generated and progressively displayed a grounded reply, then resumed listening without crashing.

## Release note

The deployed function passed the tested client flows. Supabase CLI authentication is still absent in this workspace, so authenticated production logs and deployment metadata could not be inspected here. Do not blindly run all pending migrations; confirm the shopping schema against the release requirements in `shopping-lists.md` first.

The simulator test list and short call transcript remain available for review. No expense or purchase was created by these tests.
