# SPEC — Feature A: Affordability Engine + Product Discovery (Atlas)

> Builder = Sonnet. Build STRICTLY to this spec. If reality differs from a stated path/signature, or a field named below does not exist, **STOP and report to Opus** — do not improvise architecture. Mechanical fixes (imports, types) within spec are fine.
> Branch: `feat/affordability-split-receipt` (already checked out). OpenWolf: append a line to `.wolf/memory.md` after each unit; log any fix to `.wolf/buglog.json`.
> Gotchas (MANDATORY): Gemini JSON calls use `...({ thinkingConfig: { thinkingBudget: 0 } } as any)` in generationConfig + `responseMimeType:'application/json'` + generous maxOutputTokens. Import `Pressable` from `components/Pressable.tsx`, `TextInput` from `components/TextInput.tsx`. All new user-facing English strings → add to `constants/i18n/supplementalStrings.ts` for ALL 7 langs (ar/de/es/fr/ja/pt/zh) and render via `translateUiString(...)` from `lib/i18n/translationStore.ts`.

This spec is split into A-BACKEND (build first) and A-UI (build second). This file covers BOTH; you will be told which part to build.

---

## CONFIRMED ANCHORS (verified by Opus recon — do not re-investigate unless contradicted)
- `lib/gemini_v2.ts`: `AtlasResponse` interface = `{ type: 'chat'|'simulation'|'cascade'; text_reply: string; simulation_data: {...}|null; cascade_data?: ...|null }`. `getAtlasResponse(history, context, userMessage, persona, opts)` returns `Promise<AtlasResponse>`. `AtlasFinancialContext` has fields incl. `wallet_balance`, `monthly_income`, `currency_symbol`, `currency_code`, `region`, `safe_to_spend_today`, `upcoming_obligations: {name,total_amount,next_due_date}[]`, `upcoming_obligations_total`, `is_irregular_income?`, `cycle_days_remaining?`.
- `lib/gemini_v2.ts`: `invokeGeminiProxy(action: string, payload: object): Promise<string>` — returns the `result` string from the edge fn.
- `supabase/functions/gemini-proxy/index.ts`: `FREE_ACTIONS` set (~line 62), `PRO_ACTIONS` set (~line 77), action dispatch `switch` (~line 252), default case (~line 1305). Gemini client: `const genAI = new GoogleGenerativeAI(Deno.env.get('GEMINI_API_KEY'))`. Model const `DEFAULT_GEMINI_MODEL` ('gemini-2.5-flash'). Success = `return json({ result }, 200, req)`. Truncation repair pattern (slice between first `{` and last `}`).
- `app/assistant/[id].tsx`: THE conversation screen. `renderMessage` switches on `safeParseGeminiResponse(item.content).type` rendering `<SimulationCard>` / `<CascadeCard>` (grep `parsed?.type ===` to find the exact branch). `safeParseGeminiResponse` from `lib/api/geminiWrapper.ts`. The send handler calls `getAtlasResponse(...)` — grep `getAtlasResponse(` in this file to find it.
- `lib/analytics.ts`: `track(event, props?)` + an `Analytics` object of named methods. Add new methods to `Analytics`.
- `lib/i18n/translationStore.ts`: `translateUiString(text)`. Strings file: `constants/i18n/supplementalStrings.ts` → `SUPPLEMENTAL_TRANSLATIONS: Partial<Record<LanguageCode, Record<string,string>>>` keyed by english source string.
- Profiles columns available: `currency_code`, `currency_symbol`, `region`, `monthly_income`, `pay_day`, `next_payday`, `working_days_only`, `pay_frequency`, `stretch_horizon_days`. `utils/payCycle.ts::getPayCycle(profile, now)` → `{cycleStart, nextPayday, daysRemaining}`.
- `expo-web-browser` is installed (use `WebBrowser.openBrowserAsync(url)` for product links).

---

# A-BACKEND

## A0. `constants/featureFlags.ts` (NEW)
```ts
// Founder-tunable feature flags for Feature A monetization.
export const FEATURE_FLAGS = {
  affordabilityEngine: true,   // affordability check (FREE)
  productDiscovery: true,      // AI product discovery (FREE)
  sponsoredProducts: false,    // Thrad sponsored slot — OFF; when ON, free-tier only
} as const;
```

## A1. `lib/affordability.ts` (NEW, PURE — no Date.now(), no I/O)
Export exactly these. Use a local `round2(n)=Math.round(n*100)/100`.
```ts
export type AffordabilityVerdict = 'green' | 'amber' | 'red';
export interface AffordabilityInput {
  price: number | null;            // P (one-off major units). null = open-ended.
  balance: number;                 // current wallet/account balance (major units)
  safeToSpendDaily: number;        // existing daily safe-to-spend figure
  daysUntilPayday: number;         // payCycle.daysRemaining
  committedBeforePayday: number;   // sum of bills/subs due before nextPayday (>=0)
  expectedIncome?: number;         // income landing at payday (major units)
  safetyBuffer?: number;           // default DEFAULT_SAFETY_BUFFER
  comfortFactor?: number;          // default DEFAULT_COMFORT_FACTOR
  isIrregularIncome?: boolean;
  nextPaydayISO?: string | null;
}
export interface AffordabilityPlan { weeklyAmount: number; weeks: number; }
export interface AffordabilityResult {
  verdict: AffordabilityVerdict;
  price: number | null;
  discretionaryPool: number;       // safeToSpendDaily * daysUntilPayday
  greenCeiling: number;            // pool * comfortFactor
  amberCeiling: number;            // pool
  currentDailySafeToSpend: number; // = safeToSpendDaily
  newDailySafeToSpend: number;     // max(0,(pool - P)/days); = current when price null
  daysUntilPayday: number;
  balanceAfter: number | null;     // balance - P; null when price null
  breachesCommitted?: boolean;     // (balance - P) < committed + buffer
  shortfall?: number;              // RED: how far over (>=0)
  waitUntilPayday?: { days: number; availableAfter: number };
  savePlan?: AffordabilityPlan;
}
export const DEFAULT_SAFETY_BUFFER = 20;
export const DEFAULT_COMFORT_FACTOR = 0.6;
export const SAVE_PLAN_RATE = 0.25;       // % of weekly safe-to-spend earmarked to save
export const SAVE_PLAN_MIN_WEEKLY = 5;
export function evaluateAffordability(input: AffordabilityInput): AffordabilityResult;
```
Logic:
- `days = Math.max(1, Math.round(daysUntilPayday))`. `buffer = safetyBuffer ?? DEFAULT_SAFETY_BUFFER`. `comfort = comfortFactor ?? DEFAULT_COMFORT_FACTOR`.
- `pool = Math.max(0, safeToSpendDaily * days)`. `greenCeiling = round2(pool*comfort)`. `amberCeiling = round2(pool)`. `committed = Math.max(0, committedBeforePayday)`.
- **Open-ended (price == null):** return `{verdict:'green', price:null, discretionaryPool:round2(pool), greenCeiling, amberCeiling, currentDailySafeToSpend:round2(safeToSpendDaily), newDailySafeToSpend:round2(safeToSpendDaily), daysUntilPayday:days, balanceAfter:null}`.
- **Price present:**
  - `balanceAfter = round2(balance - price)`. `newDaily = round2(Math.max(0,(pool - price)/days))`. `solvencyOk = balanceAfter >= committed + buffer`.
  - GREEN if `price <= greenCeiling && solvencyOk`.
  - else AMBER if `price <= amberCeiling && solvencyOk`.
  - else RED. For RED set: `breachesCommitted = !solvencyOk`; `shortfall = round2(Math.max(price - amberCeiling, !solvencyOk ? (committed + buffer) - balanceAfter : 0))`; if `expectedIncome != null` set `waitUntilPayday = { days, availableAfter: round2(balance + expectedIncome - committed) }`; `savePlan = { weeklyAmount: Math.max(SAVE_PLAN_MIN_WEEKLY, round2(safeToSpendDaily*7*SAVE_PLAN_RATE)), weeks: Math.max(1, Math.ceil(price / weeklyAmount)) }`.
  - Always include `discretionaryPool:round2(pool), greenCeiling, amberCeiling, currentDailySafeToSpend:round2(safeToSpendDaily), newDailySafeToSpend:newDaily, daysUntilPayday:days, balanceAfter, price`.
- **No double-count rationale (comment this in the file):** `pool` is the flow measure (already net of locked pots/goals/cycle spend via `safeToSpendDaily`); the `solvencyOk` check is the independent stock guard (balance vs future committed bills + buffer). They are complementary, not additive.

## A1-TESTS `__tests__/affordability.test.ts` (NEW)
Cover: green (low price, solvent), amber (above green ceiling, ≤ pool, solvent), red by pool overflow, red by committed breach (high balance not enough vs committed), open-ended ceilings, price=0 green, days clamp (days=0 → uses 1), safeToSpendDaily=0 → all red, savePlan weeks math, waitUntilPayday present only when expectedIncome given, "no double count" scenario (high balance + low daily ⇒ amber/red driven by pool; low balance + high daily ⇒ red driven by solvency). ≥12 assertions.

## A2a. `lib/affiliate.ts` (NEW)
```ts
const SKIMLINKS_ID = process.env.EXPO_PUBLIC_SKIMLINKS_ID ?? '';
const AMAZON_TAG = process.env.EXPO_PUBLIC_AMAZON_ASSOC_TAG ?? '';
export const AFFILIATE_DISCLOSURE = 'STASH may earn a small commission, at no extra cost to you.';
export function buildProductUrl(p: { name: string; retailer?: string; url?: string }): string; // if p.url is http(s) use it; else google shopping search url from name+retailer
export function wrapAffiliate(url: string): string; // skimlinks redirect if SKIMLINKS_ID; else append amazon tag if AMAZON_TAG && /amazon\./; else return url unchanged
export function affiliateConfigured(): boolean; // !!(SKIMLINKS_ID || AMAZON_TAG)
```
Tests `__tests__/affiliate.test.ts`: no keys → plain url; google fallback when no url; amazon tag appended only on amazon urls (and not double-appended if tag present). (Skimlinks branch can be skipped since env unset; assert plain passthrough.)

## A2b. `lib/productSuggestions.ts` (NEW)
```ts
export interface ProductPick { name: string; estPrice: number; retailer: string; whyItFits: string; fitTag: 'green'|'amber'; url: string; sponsored?: boolean; }
export interface ProductDiscoveryParams { query: string; greenCeiling: number; amberCeiling: number; currencyCode: string; region?: string; }
export async function getAffiliateProducts(p: ProductDiscoveryParams): Promise<ProductPick[]>;
export async function getSponsoredProducts(p: ProductDiscoveryParams, opts: { isFreeTier: boolean }): Promise<ProductPick[]>;
export async function getProductSuggestions(p: ProductDiscoveryParams, opts: { isFreeTier: boolean }): Promise<{ products: ProductPick[]; sponsored: ProductPick[]; disclosure: string }>;
```
- `getAffiliateProducts`: if `!FEATURE_FLAGS.productDiscovery` return []. Call `invokeGeminiProxy('product_discovery', { query, greenCeiling, amberCeiling, currencyCode: p.currencyCode, region: p.region ?? '' })`. Parse JSON `{products:[{name,est_price,retailer,why_it_fits,fit_tag}]}` (tolerate stringified). Map each: `estPrice=Number(est_price)||0`; drop if `estPrice > amberCeiling*1.05` (safety); `fitTag = estPrice <= greenCeiling ? 'green' : 'amber'`; `url = wrapAffiliate(buildProductUrl({name, retailer}))`. Return up to 4.
- `getSponsoredProducts`: if `!FEATURE_FLAGS.sponsoredProducts || !opts.isFreeTier` return []. (Integration point only — no keys → return []. Leave a `// TODO Thrad keys` and post-filter `estPrice <= amberCeiling` + exclude names matching `/loan|credit|bnpl|finance|klarna|clearpay/i`.)
- `getProductSuggestions`: run affiliate (+sponsored when applicable), return `{ products, sponsored, disclosure: AFFILIATE_DISCLOSURE }`. Never throw — catch and return empties on error.

## A2c. gemini-proxy `product_discovery` action (EDIT `supabase/functions/gemini-proxy/index.ts`)
- Add `'product_discovery'` to `FREE_ACTIONS`.
- Add `case 'product_discovery': { ... break; }` before `default:`. Payload `{ query, greenCeiling, amberCeiling, currencyCode='GBP', region='' }`. Build prompt (approximate, refine wording):
  > "You are a shopping research assistant for a budgeting app. Suggest 2–4 REAL, currently-purchasable products matching the user's request, suited to their budget and region. USER REQUEST: {query}. BUDGET: comfortable up to {currencySymbol-ish: use currencyCode}{greenCeiling}, stretch up to {currencyCode}{amberCeiling}. REGION: {region|global}. Rules: prices are APPROXIMATE; never exceed the stretch budget; exclude ANY financial product (loans, credit, BNPL, insurance); prefer well-known retailers available in the region. Return ONLY JSON: {\"products\":[{\"name\":string,\"est_price\":number,\"retailer\":string,\"why_it_fits\":string(≤15 words),\"fit_tag\":\"green\"|\"amber\"}]}"
- Model `DEFAULT_GEMINI_MODEL`, generationConfig `{ temperature:0.5, maxOutputTokens:2048, responseMimeType:'application/json', ...({thinkingConfig:{thinkingBudget:0}} as any) }`. Generate, slice first `{`..last `}`, fallback `'{"products":[]}'`, `return json({ result }, 200, req)`.

## A2d. AtlasResponse type + atlas_chat prompt (EDIT)
- `lib/gemini_v2.ts`: extend `AtlasResponse.type` union to include `'affordability'`; add optional field `affordability_data?: { price: number | null; item_query: string | null; item_label: string | null } | null;`. Ensure `getAtlasResponse`/parse passes it through (it returns the parsed object; just widen the type).
- `supabase/functions/gemini-proxy/index.ts` `atlas_chat` system prompt: add a response-type option **affordability** to the JSON schema the prompt documents. Add a rules block:
  > "If the user asks whether they can afford a specific one-off purchase (e.g. 'can I afford a £400 watch', 'can I buy these £89 trainers') OR asks what they can afford in a product category ('what watch can I afford', 'show me headphones I can afford'), respond with type 'affordability'. Set affordability_data.price to the numeric price if the user stated one, else null. Set affordability_data.item_query to a short product search query (e.g. 'watch', 'wireless headphones') if they named a category/item, else null. Set affordability_data.item_label to a human label (e.g. 'a watch'). Keep text_reply to ONE short framing sentence — DO NOT state numbers or a verdict; the app computes the actual affordability. simulation_data and cascade_data must be null."
  - Keep all existing types working (additive). Document the new type in the same JSON example block where chat/simulation/cascade are described.

## A3. Analytics (EDIT `lib/analytics.ts`)
Add to the `Analytics` object:
```ts
affordabilityCheck: (p: { verdict: string; has_price: boolean; is_pro: boolean }) => track('affordability_check', p),
productDiscoveryView: (p: { query: string; count: number }) => track('product_discovery_view', p),
productCardTap: (p: { retailer: string; fit_tag: string; sponsored: boolean }) => track('product_card_tap', p),
affiliateLinkClick: (p: { retailer: string }) => track('affiliate_link_click', p),
savePlanCreated: (p: { amount: number; weeks: number }) => track('save_plan_created', p),
```

## A-BACKEND i18n
No NEW user-facing strings in backend except none (edge fn prompts are not user copy). Skip i18n here.

## A-BACKEND GATE
Run `npx tsc --noEmit` and `npx jest __tests__/affordability.test.ts __tests__/affiliate.test.ts` and `npx eslint lib/affordability.ts lib/affiliate.ts lib/productSuggestions.ts constants/featureFlags.ts`. Report RAW output. Do NOT deploy the edge function (Opus deploys after review).

---

# A-UI  (build after A-BACKEND review passes)

## A4. `components/AffordabilityCard.tsx` (NEW)
Props:
```ts
interface AffordabilityCardProps {
  result: AffordabilityResult;       // from lib/affordability
  currencySymbol: string;
  itemLabel?: string | null;
  products?: ProductPick[];
  sponsored?: ProductPick[];
  disclosure?: string;
  onProductPress: (p: ProductPick) => void;
  onSavePlanPress?: (r: AffordabilityResult) => void;
  onRemindPress?: () => void;
  onAddPlannedExpense?: () => void;
}
```
Render (match the visual language of `components/SimulationCard.tsx` — read it first for styling tokens, colors, radii):
- Verdict pill + color: green `#10B981`/emerald, amber `#F59E0B`, red `#EF4444`.
- Headline sentence per verdict (use `translateUiString` with `{...}` interpolation done in JS — fetch the template string, then `.replace('{x}', value)`):
  - GREEN: `Yes — you'll still have about {symbol}{newDaily}/day until payday.`
  - AMBER: `Doable, but it tightens things. Your daily safe-to-spend drops from {symbol}{current} to {symbol}{newDaily} for the next {days} days.` + two `Pressable` buttons "Go ahead" / "Maybe later" (advisory — "Go ahead" calls `onAddPlannedExpense?.()` if provided else collapses; "Maybe later" collapses). Show a subtle "Remind me" link → `onRemindPress`.
  - RED: `Not right now — that's about {symbol}{shortfall} more than you can comfortably spare before payday.` Then an options list:
    1. If `waitUntilPayday`: `Wait {days} days — at payday you'll have about {symbol}{availableAfter}.`
    2. If `savePlan`: row with `Save {symbol}{weeklyAmount}/week — ready in {weeks} weeks.` + button "Start a Save Plan" → `onSavePlanPress?.(result)`.
    3. If products present: header "Cheaper options" then product cards.
- Product cards (when `products?.length`): each card = name, `~{symbol}{estPrice}` (prefix `~` to mark approximate), retailer, a fitTag chip (green/amber), whyItFits (1 line), tap → `onProductPress(p)`. Sponsored cards (from `sponsored`) render below with a clear "Sponsored" chip.
- Disclosure line at bottom (small, muted) when any products shown: `disclosure` text.
- All copy via `translateUiString`. Use `components/Pressable.tsx`.

## A5. Wire into `app/assistant/[id].tsx`
- Import `evaluateAffordability` + types, `getProductSuggestions`, `AffordabilityCard`, `Analytics`, `WebBrowser`, `getPayCycle`.
- **Message shape:** the screen stores assistant message content as a JSON string parsed by `safeParseGeminiResponse`. For affordability we need extra computed data not in the raw model reply. Store it in component state keyed by message id: `const [affordabilityById, setAffordabilityById] = useState<Record<string,{result:AffordabilityResult; products:ProductPick[]; sponsored:ProductPick[]; disclosure:string; itemLabel:string|null}>>({})`.
- **In the send/receive handler** (where `getAtlasResponse` result is appended): after obtaining the parsed response, if `parsed.type === 'affordability'`:
  1. Build `AffordabilityInput` from the in-memory Atlas context object used for this send (the same `context: AtlasFinancialContext` passed to `getAtlasResponse`). Map: `balance = context.wallet_balance`; `safeToSpendDaily = context.safe_to_spend_today`; `committedBeforePayday = sum(context.upcoming_obligations.filter(o => !context... )`. **daysUntilPayday + committed:** compute `daysUntilPayday` from `context.cycle_days_remaining` if present and >0; ELSE fetch the profile (`pay_day,next_payday,working_days_only,pay_frequency,stretch_horizon_days,monthly_income`) and `getPayCycle(profile).daysRemaining` and `nextPayday`. `committedBeforePayday = sum of context.upcoming_obligations where new Date(o.next_due_date) <= nextPayday` (if nextPayday unknown, sum all upcoming_obligations). `expectedIncome = context.is_irregular_income ? undefined : context.monthly_income`.
  2. `const result = evaluateAffordability({ price: parsed.affordability_data?.price ?? null, balance, safeToSpendDaily, daysUntilPayday, committedBeforePayday, expectedIncome, nextPaydayISO })`.
  3. If `parsed.affordability_data?.item_query` OR `result.verdict==='red'` OR `result.price==null`: `const sug = await getProductSuggestions({ query: parsed.affordability_data?.item_query || parsed.affordability_data?.item_label || 'gift', greenCeiling: result.greenCeiling, amberCeiling: result.amberCeiling, currencyCode: context.currency_code, region: context.region }, { isFreeTier: !isPro })`. (Skip product fetch when GREEN/AMBER with a specific stated price and NO item_query.) Track `Analytics.productDiscoveryView({query, count: sug.products.length})` when fetched.
  4. `setAffordabilityById(prev => ({...prev, [assistantMsgId]: { result, products: sug?.products ?? [], sponsored: sug?.sponsored ?? [], disclosure: sug?.disclosure ?? '', itemLabel: parsed.affordability_data?.item_label ?? null }}))`.
  5. `Analytics.affordabilityCheck({ verdict: result.verdict, has_price: result.price != null, is_pro: !!isPro })`.
  - If anything needed (e.g. context fields) is missing at runtime, fall back to rendering the plain `text_reply` bubble (do not crash).
- **In `renderMessage`** add a branch BEFORE the default text bubble: when `parsed?.type === 'affordability'` and `affordabilityById[item.id]` exists, render the `text_reply` bubble (if any) THEN `<AffordabilityCard result=... currencySymbol={context.currency_symbol or screen currency} products=... sponsored=... disclosure=... itemLabel=... onProductPress={p => { Analytics.productCardTap({retailer:p.retailer, fit_tag:p.fitTag, sponsored:!!p.sponsored}); Analytics.affiliateLinkClick({retailer:p.retailer}); WebBrowser.openBrowserAsync(p.url); }} onSavePlanPress={r => { /* navigate to goal/pot create prefilled "Save for {itemLabel}" target {price} — reuse existing goal-create route; if unsure of route, call router.push('/goals/create') and STOP-report the exact prefill wiring */ Analytics.savePlanCreated({amount: r.price ?? 0, weeks: r.savePlan?.weeks ?? 0}); }} />`.
  - If `affordabilityById[item.id]` not yet set (async product fetch pending), render the text bubble alone (it will re-render when state updates).

## A6. i18n (EDIT `constants/i18n/supplementalStrings.ts`)
Add for ALL 7 langs (ar/de/es/fr/ja/pt/zh) the English template strings introduced in AffordabilityCard (the verdict templates with `{...}` placeholders kept verbatim, plus button/labels):
`Yes — you'll still have about {symbol}{newDaily}/day until payday.`, `Doable, but it tightens things. Your daily safe-to-spend drops from {symbol}{current} to {symbol}{newDaily} for the next {days} days.`, `Go ahead`, `Maybe later`, `Remind me`, `Not right now — that's about {symbol}{shortfall} more than you can comfortably spare before payday.`, `Wait {days} days — at payday you'll have about {symbol}{availableAfter}.`, `Save {symbol}{weeklyAmount}/week — ready in {weeks} weeks.`, `Start a Save Plan`, `Cheaper options`, `Sponsored`, `Add as planned expense`. (Translate naturally; keep placeholders `{...}` unchanged. If unsure of a translation, provide a best-effort native translation — do NOT leave English.)

## A-UI GATE
`npx tsc --noEmit`; `npx eslint app/assistant/[id].tsx components/AffordabilityCard.tsx`. Report RAW output. Simulator build done separately by the verification dispatch.
