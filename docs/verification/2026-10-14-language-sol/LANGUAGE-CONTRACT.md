# Locale and AI language contract

Owner: Sol. Branch: `codex/language-repair-sol`, base `3a9cca3999014eec90a5ac0dda3bf5c9472beb43`. This is an implementation contract; see HANDOFF.md for verification limits and integration status.

## Resolution, storage and identity

Supported codes: en, ar, de, fr, es, it, nl, tr. Normalization accepts supported primary subtags such as nl-NL. Resolution order is explicit account choice, saved profile language, account profile cache, first supported device locale, English. Currency, region, account currency and billing storefront do not select language.

Storage keys are `@stashai:language:v2:<accountId|guest>:choice`, `:profile` and `:pending`. A device-wide legacy override has no provable owner and is not imported. Guest preferences remain guest preferences; signing into an existing account resolves that account. Returning to a previously selected account restores its scoped choice. No database migration or native dependency is required.

Auth changes synchronously invalidate the language revision; asynchronous profile reads are deferred outside the Supabase auth callback. A new sign-in session invalidates work even for the same account and unchanged language. Resolution tickets prevent slow reads from replacing a newer explicit selection. Ordinary unchanged resolution does not invalidate current work. Local writes are serialized, so the last rapid selection wins.

Selection updates mounted copy optimistically. Device-storage failure says the choice is only temporary. Account-save failure retains the local choice and pending marker and explains retry. Foreground, reconnect and auth resolution retry pending profile saves for their captured account. Profile/session network work is bounded to ten seconds; pending saves remain retryable. These are honest local guarantees, not an assertion that an unavailable backend saved anything.

## Async ownership and mounted UI

`captureLanguageRequest` produces `{code, accountId, revision}`; `assertLanguageRequestCurrent` rejects superseded work with AbortError. `withLanguageRequest` protects asynchronous context construction before installation. Validate the fetched identity against the captured account as well. Request guards do not replace database RLS.

Atlas invalidates installed context, goal references and entitlement displays on language/session changes, aborts the active send and starts a new context read. Its independent entitlement reads and final context installation check revision, account, mount and load generation. Sending checks the context snapshot before chat preparation and again before the provider request. Solon builds context inside the same request guard and closes a superseded call. No previous account's context is deliberately reused under a new request snapshot.

Text, Pressable and TextInput subscribe to the translation store for static copy and accessibility metadata. Memoized translation must use `useUiLanguage`, explicit `translateUiString(source, language)` and a language dependency. Existing default callers remain compatible. Never pass that translator as an array callback (the second argument means language).

Translate whole templates before inserting literal data with `fillTokens`. Historical messages, user-authored text, personal names and merchant labels use `translate={false}`. Forecast events carry explicit `labelIsUiKey` provenance; a merchant named Save must not become Opslaan. Machine ISO dates, numeric payloads, currencies and calculations remain canonical. Visible calendar dates and selected money displays use Intl with the requested language and actual currency code; this does not convert money.

## AI, history and speech

`invokeAuthedFunction` resolves and injects `payload.language` for gemini-proxy after caller fields. It checks the actual authenticated user and rechecks the snapshot before applying the result. The direct Gemini path has the same boundary. Cancellation propagates through Atlas, simulator, speech recognition and TTS instead of displaying an old fallback.

Server resolution is validated request language, then profile, then English. All eight receive an explicit output-language directive; JSON keys/enums/IDs/currency codes/numeric values remain unchanged. Stable chat/roast intents drive routing, never translated chip text. Shared deterministic financial verdicts, manual directions, empty-provider replies and selected finalizer notices use the same catalog through `_shared/localizedCopy.ts`. Existing arithmetic and English safety/finalizer behavior remain covered by regression tests.

An explicit latest-message reply-language instruction overrides that reply only. The next turn returns to app language. `resolveReplyLanguage` deterministically recognizes tested direct sentence-initial commands, including eight tested forms asking for English; quoted mentions and negative requests do not count. It is not a universal natural-language parser. Provider adherence and unsupported wording require real-provider review; no claim that every generated response obeys every instruction is made.

New replies have optional validated `reply_language`, persisted inside the existing JSON history envelope with memory metadata stripped as before. Old history is untouched. TTS uses the reply override, including the single-blob path; STT stays in app language. Old rows without metadata retain the existing current-language speech fallback. Switching language stops playback and discards stale speech work before saving audio. Actual spoken quality needs listening evidence, separately from payload tests.

## Shared ownership and compatibility

- `languageService`, LanguageContext, translationStore and languageRepairStrings: language workstream shared foundation.
- Atlas owners: reconcile assistant screen, gemini_v2, gemini-proxy, atlasPrompt/atlasResponse, purchaseCheck and history envelopes.
- Solon/currency owner: reconcile solon-call, solonCall, voice helpers and optional reply-language metadata. Preserve canonical monetary calculations; server prose still uses the existing canonical money formatter.
- Onboarding owner: preserve answer scoring, plan drafts and preferred-name/public-username distinction. Language and currency are separate selections. Large-text changes are limited to the balance-entry screen and optional footer/font props.
- Scan/quota owner: consume the exact allowance strings in SEMANTIC-REVIEW.md and retain actual remaining-count/account gates. No quota logic is changed here.
- Session09: integration, compatible release-device verification, deployment and final combined release candidate.

Arabic remains valid for existing profiles but hidden from both pickers until a full RTL pass. This work does not certify native Arabic layouts. No production function, migration or OTA has been deployed. New optional fields default compatibly for older callers; a coherent client/function test rollout and rollback are required. See HANDOFF.md.


## Simulator-specific boundary

The simulator captures the account/language before financial context construction and validates it before invoking/applying a provider reply. Its screen generation is invalidated on session/language change and unmount; a cancelled older request cannot stop a newer request's loading state. The visible deterministic calculation is translated from complete sentence templates using the captured locale. The prompt keeps canonical currency tokens and the original user question; arithmetic uses the same numeric projection inputs.

`SimulationResult.affordability_status` is an optional internal yes/yes_but/no enum. The client derives it from the legacy server verdict before removing the English Yes/Yes-but/No wire prefix from the visible model tip. Visible translation never controls status selection. Default, missing-price, rate-limit, unavailable, loading and result copy have seven targets; the goal action says savings goal instead of unexplained sinking fund jargon.

Relative-date recognition now includes tested tomorrow/next-week/next-month forms in all supported languages; it does not implement unrestricted natural-language date or conditional-income parsing. ISO dates remain canonical. More complex non-English income clauses and date grammar require separate scenario coverage before claiming full multilingual free-form understanding. The resolved date, assumed income and calculated consequence remain visible. Number parsing handles local decimal commas, unambiguous mixed grouping, and Arabic digit/separator fixtures without converting currency. It uses `Intl.NumberFormat.format`, which was verified on the installed native runtime; `formatToParts` was unavailable there and is not required.
