# Map search audit — 6 September 2026

Implemented locally for Atlas and group chat.

## Findings and fixes

- **Missed searches:** tool selection was entirely automatic. Clear food/venue requests now require `find_nearby_food` on the initial model response, then return to automatic mode for the reply. This preserves model interpretation of cuisines, budgets, dietary needs and destinations. Casual phrasing, missing location words, the reported “cna” typo, and accented café are covered. Cooking, grocery planning and past-spending questions stay on the existing automatic path. Other languages and ambiguous phrasing still depend on model interpretation.
- **Pin/location mismatch:** a rejected fresh GPS request skipped the OS cache; only timeouts used it. Both now fall back to a recent OS fix. Concurrent pin/send requests share the same lookup, coordinate values are validated, and the cached lookup is bounded. Sending is disabled during initial acquisition, preserving the draft. Group chat reads the current pin ref when routing a send. Session-old coordinate fallback was removed because it could survive movement or permission revocation.
- **Incorrect recovery instructions:** clients now send pin state separately from coordinates. A GPS lookup failure with the pin on is distinguished from a pin that was never enabled. Missing Places configuration also gets an unavailable-search instruction. GPS failure alerts distinguish permission denial from inability to acquire a fix.
- **Opening status:** every card displays Open now, Closed now, Closing soon, Hours unavailable, or Check current hours. Open results rank first within the eligible budget results. Permanently closed, temporarily closed and future-opening businesses are removed. An explicit open-now tool filter remains enabled during the wider retry and excludes unknown hours. Opening status and transitions also reach the model's response payload.
- **Stale hours:** cached searches retain their actual fetch timestamp and are invalidated at known opening/closing transitions. Cards expire their live status after five minutes or a known transition; missing timestamps never become “now.” Addresses and a Google-hours disclosure are shown.

## Validation

- 209 tests passed across 11 suites, including real search execution against mocked Places responses, required-tool turn/history handling, GPS rejection and concurrency, pin-to-send routing, card rendering, stale hours, destination FX and group budgets.
- `npx tsc --noEmit` passed.
- Focused ESLint checks passed. The edge entrypoint passed with the Node resolver disabled for its existing Deno `npm:` import; its pre-existing unused `issueType` warning remains. The existing Atlas screen also has unrelated array-style warnings.
- `git diff --check` passed.

## Release and verification

The changes have not been deployed. Release the updated `gemini-proxy` function and app together to enable the complete behavior. No database migration is required. Live Google API responses and device GPS were not exercised; server tests use mocked provider data. Google opening information may be missing or out of date, so unknown hours remain explicit and venue links allow checking before travel. Current status does not confirm hours for a future visit.

On a device, verify: type “places where I cna go and eat,” tap the pin, wait for the fix, send, and confirm a venue card without another location/cuisine prompt. Repeat with a GPS failure after the pin is on, an explicit open-now request, and a future destination query. Reopen an older card and confirm it no longer claims live opening status.

## Provider references

- [Gemini function calling modes](https://ai.google.dev/gemini-api/docs/generate-content/function-calling): required initial function calling and allowed function names.
- [Google Places resource](https://developers.google.com/maps/documentation/places/web-service/reference/rest/v1/places): current opening hours, next opening/closing times, and business status.

## Screenshot follow-up

The supplied screenshot shows two replies asking for the location pin while the map-mode banner is already on. Both exact requests (“Where can we get fast food now” and “Where can we get fast food”) now have regression coverage, including a conversation history containing the old location instruction.

An additional response guard checks server-observed location availability, tool execution and results before the reply leaves the proxy. It replaces contradictory pin/share-location instructions after a search, distinguishes GPS failure from Places failure, and prevents a missing tool call from claiming results. Ordinary grounded prose is retained. This guard covers recognized food requests with map mode enabled or valid coordinates; it does not override unrelated conversations.

Follow-up validation: 108 tests passed across five affected suites; TypeScript passed. These changes remain local and require deployment before they affect the installed app. No claim of live-device verification is made.

## Halal option review

Fixed the preference path for Atlas and group chat:

- Unknown/failed client reads remain unknown or retain the last confirmed value for that account. They never silently become false. Reads that finish during a save cannot overwrite the newer choice, including rejected reads.
- Preference saves are serialized and require the updated database row to be returned. Settings prevent overlapping toggles and show loading, save progress, and a retry when the initial preference is unavailable. Returning from a chat reloads the setting.
- The opt-in immediately enables the client constraint while saving, rolls back visibly on failure, and can be offered again after a failed save. Concurrent pin taps cannot duplicate the offer; an already enabled user is not asked again.
- The server reads the authenticated asker's saved preference when the client does not already require halal. A stale/missing client flag cannot disable a saved true. If the server cannot determine the preference, it does not run an unrestricted search. A new client opt-in or an explicit typed halal request can constrain the search even while the profile is unavailable.
- Removed the cafe/bakery/dessert exemptions. The constraint stays on across food categories, destination searches, the wider retry, and open-now searches. An earlier unrestricted cache entry cannot be reused as a halal search.
- Cards say “Halal search” and “Halal search matches · confirm menu and certification with the venue.” Model instructions no longer call cafe/pastry offerings halal by default or treat returned matches as verified halal venues.

This is a constrained text search, not venue certification. The [Google Places resource schema](https://developers.google.com/maps/documentation/places/web-service/reference/rest/v1/places) supplies no structured halal-certification field. A result matching the query does not establish that its entire menu, preparation, or certification meets the user's requirements.

Validation: 204 tests passed across 10 suites, covering preference races/failures, per-account isolation, first-message opt-in, server enforcement, actual Places request bodies, retries, cache separation and honest card labels. TypeScript passed. Focused ESLint checks found no errors; the existing unused `UserPlus` and `issueType` warnings remain. No additional migration is needed, but the existing `dietary_halal` migration must be present. The changes are local and still need app/backend deployment and a device check.
