# SPEC — Feature F (Phase 3): Aggregation-to-Action — make every insight tappable

> Builder = Sonnet. Build STRICTLY to spec. If reality differs from a stated path/signature/field, STOP and report to Opus. Branch `feat/affordability-split-receipt`; do NOT switch/commit/push/deploy. OpenWolf RETIRED — no `.wolf/*`.
> **Verification note:** live simulator tapping is BLOCKED this session (xcodebuild UI-automation off + computer-use held by another session). So verification = `tsc`+lint+jest gates + a code-level confirmation that each card's action is a real `Pressable` that routes into the app. Do NOT attempt deep-links/`simctl openurl` (forbidden).

## WHY (research §7 gap #4)
"Apps like Snoop provide data but lack in-app execution … Seamless aggregation-to-action is the next frontier." Today STASH's Strategic Audit `InsightCard` shows advice as **static text** with no tap. Make EVERY advice/insight card carry a one-tap action that routes into the app — zero dead-ends.

## CONFIRMED ANCHORS (Opus recon — do not re-investigate unless contradicted)
- `lib/gemini_v2.ts`: `AIInsight` interface (~L278) = `{ id; icon; title; summary; severity?: 'good'|'watch'|'risk'; metric?: string|null; action?: string|null }`.
- `components/AIAuditCarousel.tsx`: `InsightCard` memo (~L145–177). The action is rendered as STATIC text at ~L167–172: `{item.action ? (<View style={styles.actionRow}><Text style={[styles.actionArrow,...]}>→</Text><Text style={styles.actionText}>{item.action}</Text></View>) : null}`. `styles.actionRow` ~L308. Rendered from `app/(tabs)/audit.tsx` (~L294 `<AIAuditCarousel audit={audit} />`).
- `components/MerchantNudgeCard.tsx`: props include optional `onPress?` (~L84 `onPress={onPress ? handlePress : undefined}`) — no routing wired. Rendered in `app/(tabs)/audit.tsx`.
- Routing: expo-router. `const router = useRouter()` (from 'expo-router'); `router.push(path as any)`. Real existing routes: `/complaints/new` (accepts params issueType/merchant/amount/description), `/complaints`, `/auto-save`, `/assistant/atlas?ask=<encoded>` (seeded Atlas question — pattern in `app/(auth)/onboarding.tsx` ~L41), `/(tabs)/goals`, `/(tabs)/pots` (confirm exact paths via grep of existing `router.push` calls — if a path differs, use the real one), subscriptions list (grep for the route the dashboard "Subscriptions" card pushes to — use whatever exists; if none, fall back to ask_atlas).
- `lib/analytics.ts`: `track(event, props?)` + `Analytics` object — add a method.
- i18n: `constants/i18n/supplementalStrings.ts` (ar/de/fr/es/it/nl/tr) + `translateUiString`. Fabric wrappers: `components/Pressable.tsx`.

---

## F1. `lib/insightActions.ts` (NEW, PURE, tested)
```ts
export type InsightActionType =
  | 'ask_atlas' | 'draft_complaint' | 'open_auto_save'
  | 'open_subscriptions' | 'open_goals' | 'open_audit' | 'open_spending';
export interface InsightActionInput { title?: string|null; summary?: string|null; action?: string|null; category?: string|null; }
export interface InsightAction { type: InsightActionType; label: string; askSeed?: string; }
export function resolveInsightAction(input: InsightActionInput): InsightAction;
export const DEFAULT_ACTION_LABEL: Record<InsightActionType, string>;
```
Logic (deterministic keyword match on `${action} ${title} ${summary} ${category}`.toLowerCase()):
- `/refund|charged|charge twice|double charge|complain|dispute|unfair fee|unauthor|cancel.*(sub|charge)/` → `draft_complaint`
- else `/subscription|recurring|streaming|downgrade/` → `open_subscriptions`
- else `/round[- ]?up|auto[- ]?save|pay ?day|pot\b/` → `open_auto_save`
- else `/goal|saving|save up|sinking fund/` → `open_goals`
- else `/overspend|spending|budget|category|merchant|swap/` → `open_spending`
- else → `ask_atlas`
- `label`: use the insight's own `action` text if non-empty, else `DEFAULT_ACTION_LABEL[type]` (e.g. ask_atlas→"Ask Atlas about this", draft_complaint→"Draft a complaint", open_subscriptions→"Review subscriptions", open_auto_save→"Set up auto-save", open_goals→"Open goals", open_spending→"See spending", open_audit→"Open audit").
- `askSeed` (only for ask_atlas, and harmless to always set): a one-line question built from title/summary, e.g. `"About this insight: ${title} — ${summary}. What should I do?"` trimmed to ~200 chars.

### F1-TESTS `__tests__/insightActions.test.ts` (≥10 assertions)
Cover: each keyword family maps to the right type; complaint keywords beat subscription keywords (precedence order); empty/unknown → ask_atlas; label falls back to default when `action` empty and uses `action` text when present; askSeed present + truncated for ask_atlas.

## F2. `hooks/useInsightAction.ts` (NEW — dispatch via router)
```ts
export function useInsightAction(): (action: InsightAction, source?: string) => void;
```
- `const router = useRouter()`. Returns a stable `dispatch` (useCallback).
- Switch on `action.type` → `router.push(...)`:
  - `draft_complaint` → `router.push('/complaints/new' as any)`
  - `open_auto_save` → `router.push('/auto-save' as any)`
  - `open_subscriptions` → the real subscriptions route (grep; fallback ask_atlas if none)
  - `open_goals` → `/(tabs)/goals` (or real)
  - `open_spending` → `/(tabs)/spending` (or real)
  - `open_audit` → `/(tabs)/audit`
  - `ask_atlas` → `router.push(\`/assistant/atlas?ask=${encodeURIComponent(action.askSeed ?? action.label)}\` as any)`
- Always fire `Analytics.insightActionTapped({ type: action.type, source: source ?? 'unknown' })` first (best-effort try/catch).
- If a target route doesn't exist in this app, STOP-report which; do NOT invent routes.

## F3. Wire `components/AIAuditCarousel.tsx` InsightCard
- Import `Pressable` (from `components/Pressable.tsx`), `resolveInsightAction`, `useInsightAction`, `translateUiString`.
- The carousel/card is memoized — pass the dispatch down (call `useInsightAction()` in the carousel component, pass `onAction` to `InsightCard`, OR call the hook at the carousel level and give each card an `onPress`). Keep it simple: compute `const onAction = useInsightAction()` in `AIAuditCarousel`, pass to `InsightCard`.
- Replace the static action row (~L167–172): render it as a `Pressable` (only when `item.action` OR always — ALWAYS render an action now, because resolveInsightAction always yields one). On press: `const a = resolveInsightAction(item); onAction(a, 'audit_insight')`. Show `translateUiString(item.action || a.label)` + the `→` arrow + a subtle chevron affordance so it reads as tappable. Keep severity color.
- Do NOT change the card's existing visual identity beyond making the action tappable.

## F4. Wire `components/MerchantNudgeCard.tsx`
- Where it's rendered in `app/(tabs)/audit.tsx`, pass an `onPress` that dispatches `useInsightAction()` with `resolveInsightAction({ title:'spending', summary: <the nudge category>, category: candidate.category })` (→ `open_spending`) and source `'merchant_nudge'`. (If the card already routes somewhere, leave it; just ensure tapping does something useful.)

## F5. Analytics (EDIT `lib/analytics.ts`)
```ts
insightActionTapped: (p: { type: string; source: string }) => track('insight_action_tapped', p),
```

## F6. i18n ×7 (EDIT `constants/i18n/supplementalStrings.ts`)
Add genuine native translations (ar/de/fr/es/it/nl/tr) for the 7 `DEFAULT_ACTION_LABEL` strings: `Ask Atlas about this`, `Draft a complaint`, `Review subscriptions`, `Set up auto-save`, `Open goals`, `See spending`, `Open audit`.

## F-GATE
`npx tsc --noEmit` (grep changed files — 0 new vs the ~52 pre-existing). `npx jest __tests__/insightActions.test.ts` green + full suite green. `npx eslint lib/insightActions.ts hooks/useInsightAction.ts components/AIAuditCarousel.tsx`. 
REPORT to Opus: paste `lib/insightActions.ts`, the InsightCard action-row diff, the dispatch hook, the list of routes you targeted (and any that didn't exist → what you did), raw gate output, any STOP/deviation.
