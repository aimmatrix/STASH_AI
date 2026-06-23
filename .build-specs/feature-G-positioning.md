# SPEC — Feature G (Phase 4): Positioning — Compare card + Trust + Student referral

> Builder = Sonnet. STRICTLY to spec; STOP+report on any path/signature mismatch. Branch `feat/affordability-split-receipt`; no switch/commit/push/deploy. OpenWolf RETIRED. Live-sim verification BLOCKED this session → gates + code only; NO deep-links.
> Fabric wrappers mandatory (`components/Pressable.tsx`, `components/TextInput.tsx`). New strings → `supplementalStrings.ts` ×7 (ar/de/fr/es/it/nl/tr) via `translateUiString`. Analytics via `lib/analytics.ts`.

## WHY (research §4 app-landscape, §5 trust, §9 insights)
Competitors paywall basic features at ~£14.99/mo (YNAB/Monarch/Emma) and NONE offer STASH's AI voice (Solon), Complaint Assistant, or affordability engine. Digital-bank trust is only 21% (§5) → lean on "we never touch your money". "Empower is the last major free budgeting app" + "YNAB free year for students" (§9) → a student/Gen-Z acquisition framing on the existing referral loop.

## CONFIRMED ANCHORS (Opus recon)
- Paywall: `components/ProPaywallModal.tsx` (modal; fetches RevenueCat offering ~L58–77; `selectedPkg.priceString` is STASH's real price). Presented via `useProStatus().openPaywall(featureKey?)` (`context/ProStatusContext.tsx`).
- Profile: `app/(tabs)/profile.tsx` — `CollapsibleCard` accordion (~L133–150); a "Money Tools" card holds rows (Complaint Assistant ~L1009 region, Auto-save ~L1784, Tax, Split Bills). `useRouter().push('/x' as any)`.
- Referral: `lib/referral.ts` + `shareInvite()` called from profile (~L73). Reuse `shareInvite()` for the invite CTA — do NOT build new referral backend.
- Routing: real routes incl. `/auto-save`, `/complaints`, `/obligations`, `/goals`, `/spending`, `/assistant/atlas?ask=`. Add a new `/compare` route (Stack screen) — confirm how other non-tab screens are registered (`app/_layout.tsx` ~L232 lists Stack.Screen entries; mirror for `compare`). If registration differs, STOP-report.
- i18n/analytics/wrappers as in Feature F.

## RESEARCH DATA (hard-code these in `lib/compareData.ts`; cite §4/§9 — figures are approximate, label them so)
Competitor rows (name, price, oneLiner, hasAIVoice, hasComplaintHelp, hasAffordability):
- YNAB — "£14.99/mo" — "Zero-based budgeting" — voice:no, complaint:no, afford:no
- Monarch — "£14.99/mo" — "Multi-account aggregation" — no/no/no
- Emma — "Up to £14.99/mo" — "Aggregation & subscriptions" — no/no/no
- Plum — "Up to £9.99/mo" — "Automated savings" — no/no/no
- Snoop — "Up to £4.99/mo" — "Money-saving tips" — no/no/no
STASH row: price = the live RevenueCat priceString if available else "Free + Pro"; oneLiner "Your AI money team — text + voice"; voice:yes, complaint:yes, afford:yes.
TRUST line (constant): `STASH is read-only. We never move, hold, or have access to your money — we only help you understand it.`
STUDENT line (constant): `Student? Invite friends and you each get STASH Pro free — built for getting money-smart early.`

---

## G1. `lib/compareData.ts` (NEW, pure, lightly tested)
```ts
export interface CompareRow { name: string; price: string; oneLiner: string; aiVoice: boolean; complaintHelp: boolean; affordability: boolean; isStash?: boolean; }
export const COMPETITORS: CompareRow[];            // the 5 above
export const STASH_TRUST_LINE: string;
export const STASH_STUDENT_LINE: string;
export function buildCompareRows(stashPrice: string | null): CompareRow[]; // returns [...COMPETITORS, stashRow] with stashRow.price = stashPrice ?? 'Free + Pro'
```
Test `__tests__/compareData.test.ts` (≥5): COMPETITORS length+shape; buildCompareRows appends STASH last with isStash; uses provided price; falls back to 'Free + Pro' when null; STASH row has all three differentiators true while every competitor has them false.

## G2. `components/CompareCard.tsx` (NEW)
- Props `{ stashPrice?: string | null; compact?: boolean }`.
- Renders a titled comparison ("How STASH compares") table from `buildCompareRows(stashPrice)`: each row = name, price, oneLiner, and ✓/— for the 3 differentiator columns (AI voice / Complaint help / Affordability). Highlight the STASH row (accent border/bg). Below the table render `STASH_TRUST_LINE` (with a 🔒 affordance). All copy via `translateUiString`. Use `components/Pressable.tsx` only if interactive (table can be static). Match dark card tokens used by `AIAuditCarousel`/`AffordabilityCard`.

## G3. `app/compare.tsx` (NEW screen) — always-reachable entry point
- Stack screen titled `translateUiString('Why STASH')`. Body: `<CompareCard stashPrice={price}/>` (fetch the RevenueCat offering price like ProPaywallModal does — reuse the same `getCurrentOffering()`/offering accessor; if unavailable, pass null), then the trust block, then a "Invite a friend" `Pressable` → `shareInvite()` (with `STASH_STUDENT_LINE` shown above it), then a "See Pro" `Pressable` → `useProStatus().openPaywall('compare')`. Analytics: `Analytics.compareViewed()` on mount; `Analytics.compareInviteTapped()` on invite.
- Register the `/compare` route in `app/_layout.tsx` (mirror an existing non-tab Stack.Screen entry).

## G4. Wire entry points (DISCOVERABILITY — required)
- **Profile:** add a row to the Money Tools (or an "About"/"Why STASH" CollapsibleCard) in `app/(tabs)/profile.tsx` → `router.push('/compare' as any)`. Title `translateUiString('Why STASH')`, an icon (e.g. a trophy/scale), one-line summary. Mirror the existing complaint/auto-save row structure exactly. STOP-report where you placed it.
- **Paywall:** in `components/ProPaywallModal.tsx`, render `<CompareCard stashPrice={selectedPkg?.priceString ?? null} compact />` inside the modal body (e.g. above or below the package list, wherever it fits the existing layout) so free users hitting the paywall see the comparison + trust line. Keep existing paywall behavior intact.

## G5. Analytics (EDIT `lib/analytics.ts`)
```ts
compareViewed: () => track('compare_viewed'),
compareInviteTapped: () => track('compare_invite_tapped'),
```

## G6. i18n ×7 (EDIT `supplementalStrings.ts`)
Add genuine native translations for new UI strings: `Why STASH`, `How STASH compares`, `AI voice`, `Complaint help`, `Can I afford it?`, `Invite a friend`, `See Pro`, the trust line, the student line, and the competitor one-liners (`Zero-based budgeting`, `Multi-account aggregation`, `Aggregation & subscriptions`, `Automated savings`, `Money-saving tips`, `Your AI money team — text + voice`). Brand NAMES (YNAB/Monarch/Emma/Plum/Snoop/STASH) are NOT translated. Keep placeholders verbatim.

## G-GATE
`npx tsc --noEmit` (grep changed files — 0 new). `npx jest __tests__/compareData.test.ts` + full suite green. `npx eslint lib/compareData.ts components/CompareCard.tsx app/compare.tsx`.
REPORT to Opus: files touched; paste `lib/compareData.ts` + `app/compare.tsx`; where you put the Profile entry row + how `/compare` was registered; how you sourced the RevenueCat price; raw gate output; any STOP/deviation.
