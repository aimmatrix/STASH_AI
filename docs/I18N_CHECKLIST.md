# i18n release checklist

Run this before every EAS build.

## 1. Find new user-facing strings

```bash
# Static UI in JSX/TS (adjust paths to surfaces touched this release)
rg "'[A-Za-z][^']{3,}'" app/ components/ --glob '*.tsx' | rg -v 'translateUiString|styles\.|http|expo-|react-native'

# Alert / placeholder strings
rg 'Alert\.alert\(|placeholder=' app/ components/ --glob '*.tsx'

# Accessibility labels (static ones auto-translate via components/Pressable.tsx;
# template labels like `Edit ${name}` still need translateUiString fragments)
rg 'accessibilityLabel=' app/ components/ --glob '*.tsx'
```

## 2. Regenerate dictionary entries

- Add **exact English source keys** to `constants/i18n/supplementalStrings.ts` (one entry per language: `ar`, `de`, `fr`, `es`, `it`, `nl`, `tr`).
- Keys must match rendered English **byte-for-byte** (curly apostrophes, ellipsis characters, trailing spaces). See `lib/i18n/translationStore.ts`.
- Dialog copy can go in `constants/i18n/dialogStrings.ts`; bulk extraction lives in `constants/i18n/bulkStrings.ts`.
- Do **not** duplicate keys already present in `bulkStrings.ts` / `dialogStrings.ts` unless intentionally overriding.

## 3. Verify `translateUiString` coverage

- Visible copy: prefer `components/Text` (auto-translates static children) or explicit `translateUiString(...)`.
- Alerts: covered by `lib/i18n/alertTranslator.ts` (installed from `app/_layout.tsx`).
- Pressables: `components/Pressable.tsx` runs static `accessibilityLabel` through `translateUiString`.
- Dynamic sentences: translate the whole exact template, then use `fillTokens`; keep user names, merchants, handles and amounts literal. Avoid fragment grammar.
- Use `translate={false}` for historical/user-authored content and translated sentences containing literal user data. Mark generated forecast labels with `labelIsUiKey`; never infer provenance from matching dictionary text.

## 4. RTL honesty

- Arabic (`ar`) stays in `LanguageContext` for existing users.
- Language pickers filter `LANGUAGES.filter(l => !l.rtl)` until the dedicated RTL layout pass ships.

## 5. Smoke test

1. Switch profile language to each non-English locale.
2. Spot-check: home dashboard, chat list, scan review, edit-transaction sheet, goals alerts.
3. VoiceOver/TalkBack: confirm static button labels localize; dynamic names/amounts stay in source language.

## 6. CI bar (same as agent verification)

```bash
npx tsc --noEmit
npx eslint constants/i18n/ components/Pressable.tsx components/onboarding/OnboardingFlow.tsx app/(tabs)/profile.tsx <other changed files>
npx jest
```

## 7. Account and AI contract

See [language contract](verification/2026-10-14-language-sol/LANGUAGE-CONTRACT.md) and [evidence handoff](verification/2026-10-14-language-sol/HANDOFF.md).

- Bind auth events synchronously through `setLanguageAccount`; defer asynchronous profile reads outside the auth callback.
- Resolve explicit account choice → saved profile → account cache → supported device locale → English. Unowned legacy overrides are not migrated.
- Use `captureLanguageRequest` / `assertLanguageRequestCurrent` around asynchronous work. Use `withLanguageRequest` around context construction and validate account identity before installing it. Cancel and invalidate pending work on session changes, even when the language code is unchanged.
- `invokeAuthedFunction` supplies `payload.language`; do not derive it from currency or region. Preserve numeric values, currency codes, enums and identifiers.
- Keep optional `reply_language` with new history envelopes and speech playback. Explicit reply-language requests affect one turn; subsequent turns use the app preference.
- A memo that translates copy must subscribe via `useUiLanguage`, pass its language explicitly to `translateUiString(source, language)`, and include that language in dependencies. Do not pass `translateUiString` directly as an array callback: its second argument is a language.
- Both onboarding and profile pickers continue hiding Arabic pending native RTL verification; existing Arabic profiles remain supported.

```bash
node scripts/i18n/audit-language-contract.cjs docs/verification/2026-10-14-language-sol/catalog-audit.json
npx jest --runInBand __tests__/languageContract.test.ts __tests__/languageSession.test.ts __tests__/languageSwitchStress.test.tsx __tests__/localizedFinancialFallback.test.ts
npm run test:release
```

The audit inventories candidates and merge conflicts; it does not certify semantic quality or native/provider behavior. Review equality, punctuation, ownership and plural meaning. Native full journeys and fluent review are separate release gates.
