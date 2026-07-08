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
- Template labels (`Edit ${item.description}`): split into `translateUiString('Edit') + ' ' + item.description` and add fragment keys.
- Interpolated/server error strings pass through untranslated by design.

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
