# SPEC — Feature B: Merchant Savings Nudge (own-data, deterministic)

> Builder = Sonnet. Build STRICTLY to spec. The NUMBERS come from code (deterministic), NEVER from an LLM. Gentle, non-presumptuous tone (observation + question, never a scold). If reality differs from a stated path/signature/field, STOP and report. Do NOT commit/push/switch branches.
> Gotchas: import `Pressable` from `components/Pressable.tsx`. New English UI strings → `constants/i18n/supplementalStrings.ts` for ALL 7 langs (ar/de/es/fr/it/nl/tr) rendered via `translateUiString` from `lib/i18n/translationStore.ts`. Analytics via `Analytics.*`/`track` in `lib/analytics.ts`. After each unit append to `.wolf/memory.md`; log fixes to `.wolf/buglog.json`.

## CONFIRMED ANCHORS (Opus recon)
- `transactions` columns: `merchant` (text), `amount` (numeric, signed — negative for expense), `category` (text), `type` (text 'expense'|'income'), `created_at` (timestamptz), `currency`, `user_id`. Example client query in `lib/scanTransactions.ts`.
- `AIInsight` shape (in `lib/gemini_v2.ts`): `{ id:string; icon:string; title:string; summary:string; severity?:'good'|'watch'|'risk'; metric?:string|null; action?:string|null }`. Rendered by `InsightCard` inside `components/AIAuditCarousel.tsx`; the audit screen is `app/(tabs)/audit.tsx`.
- `lib/analytics.ts`: `track(event, props?)` + `Analytics` object.

---

## B1. `lib/merchantNormalize.ts` (NEW, PURE, tested)
```ts
export function normalizeMerchant(raw: string): string;     // canonical brand
export const MERCHANT_PRICE_TIER: Record<string, 'premium'|'mid'|'value'>; // soft grocery price ranking
```
- `normalizeMerchant`: uppercase + trim, strip diacritics, remove trailing store numbers / long digit runs / ref codes / tokens `POS`,`DD`,`CARD`,`PURCHASE`,`*`, collapse whitespace; then match against an internal `CANONICAL_MAP` (alias→canonical). On hit return canonical; else return a clean Title-Cased version of the cleaned string. Empty/garbage → `'Unknown'`.
- `CANONICAL_MAP` covers (aliases each): Tesco (TESCO, TESCO STORES, TESCO EXPRESS, TESCO METRO), Sainsbury's (SAINSBURYS, SAINSBURY), Asda, Aldi, Lidl, Waitrose (WAITROSE, WAITROSE & PARTNERS), Morrisons (MORRISON), Co-op (COOP, CO OP, THE CO-OPERATIVE), Marks & Spencer (M&S, MARKS AND SPENCER, MARKS SPENCER, M AND S), Iceland, Amazon (AMZN, AMAZON.CO.UK, AMAZON MKTPLACE), Uber, Uber Eats (UBER EATS, UBEREATS), Deliveroo, Just Eat (JUSTEAT), Costa, Starbucks, Pret (PRET A MANGER), McDonald's (MCDONALDS), Greggs, Boots, Superdrug.
- `MERCHANT_PRICE_TIER`: Waitrose/Marks & Spencer = 'premium'; Tesco/Sainsbury's/Morrisons/Co-op = 'mid'; Asda/Aldi/Lidl/Iceland = 'value'.
- Tests `__tests__/merchantNormalize.test.ts`: alias collapsing (TESCO EXPRESS 3492 → Tesco), unknown title-casing, ref-code stripping, empty→Unknown. ≥8 assertions.

## B2. `lib/merchantInsights.ts` (NEW, PURE, tested)
```ts
export interface MerchantTxn { merchant: string; category: string; amount: number; date: string | Date; }
export interface MerchantStat { merchant: string; category: string; avgBasket: number; visits: number; total: number; lastDate: string; }
export interface MerchantNudgeCandidate {
  category: string; pricier: string; cheaper: string;
  avgPricier: number; avgCheaper: number; visitsPricier: number; visitsCheaper: number;
  estMonthlySaving: number; softerHint: boolean;
}
export interface MerchantInsightOptions {
  windowDays?: number; minVisits?: number; minPctGap?: number; minAbsGap?: number; minMonthlySaving?: number; now?: Date;
}
export const MERCHANT_NUDGE_DEFAULTS = { windowDays: 90, minVisits: 3, minPctGap: 0.15, minAbsGap: 5, minMonthlySaving: 5 };
export function computeMerchantStats(txns: MerchantTxn[], opts?: MerchantInsightOptions): MerchantStat[];
export function findMerchantNudges(txns: MerchantTxn[], opts?: MerchantInsightOptions): MerchantNudgeCandidate[];
```
- `computeMerchantStats`: `now = opts.now ?? new Date()`; keep txns with `date >= now - windowDays`; normalize merchant via `normalizeMerchant`; treat amount as `Math.abs(amount)`; group by `(category, normMerchant)`: visits, total, avgBasket=round2(total/visits), lastDate=ISO max. Return all groups (no min filter here).
- `findMerchantNudges`: from stats, keep groups with `visits >= minVisits`. For each category with ≥2 kept merchants: `cheaper`=min avgBasket, `pricier`=max avgBasket. Emit candidate iff `pricier!==cheaper` AND `avgPricier >= avgCheaper*(1+minPctGap)` AND `(avgPricier-avgCheaper) >= minAbsGap` AND `estMonthlySaving >= minMonthlySaving`, where `monthlyVisitsPricier = visitsPricier/(windowDays/30)`, `estMonthlySaving = round2((avgPricier-avgCheaper)*monthlyVisitsPricier)`. `softerHint=false` (own-data). One (top) candidate per category. Return sorted by `estMonthlySaving` desc.
- Tests `__tests__/merchantInsights.test.ts`: emits when gap ≥15% & ≥£5 & ≥3 visits each; NO candidate when <2 merchants, <3 visits, gap <15%, abs <£5, or saving <£5; est-monthly-saving math; window filter excludes old txns; picks correct cheaper/pricier. ≥10 assertions.

## B3. `lib/merchantNudgeState.ts` (NEW — AsyncStorage cooldown/opt-out)
```ts
export const NUDGE_COOLDOWN_MS = 28 * 24 * 60 * 60 * 1000;
export async function isCategoryOptedOut(category: string): Promise<boolean>;
export async function optOutCategory(category: string): Promise<void>;
export async function isInCooldown(category: string, now?: number): Promise<boolean>; // true if dismissed < 28d ago
export async function dismissCategory(category: string, now?: number): Promise<void>;
export async function canShowNudgeToday(now?: number): Promise<boolean>;  // global frequency cap: ≤1 shown/day
export async function markNudgeShown(now?: number): Promise<void>;
```
Keys: `@stashai:merchant_nudge:optout:{category}`, `@stashai:merchant_nudge:dismissed:{category}`, `@stashai:merchant_nudge:last_shown`. Use the project's AsyncStorage import (`@react-native-async-storage/async-storage`). All best-effort (try/catch → safe defaults).

## B4. `hooks/useMerchantNudge.ts` (NEW)
```ts
export function useMerchantNudge(userId: string | null | undefined): {
  candidate: MerchantNudgeCandidate | null; loading: boolean;
  dismiss: () => void; optOut: () => void;
};
```
- On `userId` change: query `supabase.from('transactions').select('merchant,category,amount,type,created_at').eq('user_id',userId).eq('type','expense').gte('created_at', <now-90d ISO>).limit(1000)`. Map rows → `MerchantTxn{merchant, category: category ?? 'Other', amount: Math.abs(Number(amount)), date: created_at}`. Call `findMerchantNudges`. Filter out candidates whose category `isCategoryOptedOut` OR `isInCooldown`. If `!canShowNudgeToday()` return null. Pick top remaining → `candidate`. When a candidate is set for display, call `markNudgeShown()`.
- `dismiss()`: `dismissCategory(candidate.category)` then clear candidate. `optOut()`: `optOutCategory(candidate.category)` then clear.
- Never throw; on any error return `{candidate:null, loading:false}`.

## B5. `components/MerchantNudgeCard.tsx` (NEW)
- READ `components/AIAuditCarousel.tsx` InsightCard first; mirror its card tokens (rail color, title, metric, summary, action row).
- Props: `{ candidate: MerchantNudgeCandidate; currencySymbol: string; onDismiss: () => void; onOptOut: () => void; onPress?: () => void; }`.
- Visual: severity-style amber rail; title `translateUiString('SMART SWAP')`; icon 🛒; metric `~{symbol}{estMonthlySaving}/mo`.
- Summary (gentle, observation+question), template via `translateUiString` + JS interpolation:
  `Your average {category} trip is {symbol}{avgPricier} at {pricier} vs {symbol}{avgCheaper} at {cheaper}. Shopping more at {cheaper} could save about {symbol}{saving}/month — though there may be good reasons you prefer {pricier}.`
- Action row: a small "Dismiss" (X) Pressable → `onDismiss`; a "Not helpful" text Pressable → `onOptOut`. Optional whole-card `onPress`.
- Fire analytics: `Analytics.merchantNudgeShown({category, est_saving})` once when the card mounts (useEffect); `onDismiss`→`Analytics.merchantNudgeDismissed({category, reason:'dismiss'})`; `onOptOut`→`Analytics.merchantNudgeDismissed({category, reason:'optout'})`; `onPress`→`Analytics.merchantNudgeClicked({category})`.
- Use `components/Pressable.tsx`. All copy via `translateUiString`.

## B6. Render in `app/(tabs)/audit.tsx`
- Use `useMerchantNudge(userId)`; render `<MerchantNudgeCard candidate=... currencySymbol=... onDismiss=... onOptOut=... />` only when `candidate != null`. Place it within the audit content — after the score ring / above the insights carousel is ideal. If the layout/scroll structure makes the right injection point unclear, place it directly above the `<AIAuditCarousel>` usage and STOP-report the exact location you chose. Get `userId` and `currencySymbol` from the existing screen state/hooks (grep how audit.tsx currently sources user + currency — reuse, don't add new fetches).

## B7. Analytics (EDIT `lib/analytics.ts`)
```ts
merchantNudgeShown: (p: { category: string; est_saving: number }) => track('merchant_nudge_shown', p),
merchantNudgeClicked: (p: { category: string }) => track('merchant_nudge_clicked', p),
merchantNudgeDismissed: (p: { category: string; reason: 'dismiss'|'optout' }) => track('merchant_nudge_dismissed', p),
```

## B8. i18n (EDIT `constants/i18n/supplementalStrings.ts`)
Add for ALL 7 langs: `SMART SWAP`, `Dismiss`, `Not helpful`, and the summary template (placeholders `{...}` verbatim): `Your average {category} trip is {symbol}{avgPricier} at {pricier} vs {symbol}{avgCheaper} at {cheaper}. Shopping more at {cheaper} could save about {symbol}{saving}/month — though there may be good reasons you prefer {pricier}.` Genuine native translations.

## B9. WEEKLY PUSH — DEFERRED (do NOT build)
The optional server-side weekly push (pg_cron + edge fn + dedup table) is OUT OF SCOPE for this dispatch — note it as a founder follow-up. The in-app audit card is the deliverable.

## B GATE
`npx tsc --noEmit > /tmp/tsc_B.log 2>&1; grep -E 'merchantNormalize|merchantInsights|merchantNudge|MerchantNudgeCard|audit\.tsx' /tmp/tsc_B.log` (MUST be empty = no new errors; project has ~52 pre-existing errors unrelated — ignore). `npx jest __tests__/merchantNormalize.test.ts __tests__/merchantInsights.test.ts`. `npx eslint lib/merchantNormalize.ts lib/merchantInsights.ts lib/merchantNudgeState.ts hooks/useMerchantNudge.ts components/MerchantNudgeCard.tsx`. Report RAW output + the two pure files pasted + the audit.tsx injection snippet + any STOP/deviation.
