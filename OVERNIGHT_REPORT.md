# Overnight report — 2026-09-03 (evening)

Handoff: add a Stash option that helps people improve their credit score, because a lot of people do not know how.

## Tasks

| # | Task | Status |
|---|------|--------|
| 1 | Credit Health coach | ✅ done — commit pending below |

### 1 — Credit Health coach

**Done means:** a user can open a screen that explains what actually moves a credit file, get a personalised plan from cards already in Stash, tick actions, optionally log a score they already have, and jump to official checkers. Stash never invents a bureau score.

**What shipped (free, no Pro gate, no migration):**
- New screen `app/credit-health.tsx` — Profile → Money Tools → **Credit health**, plus a slide on the “What Stash can do” tour.
- Pure engine `lib/creditHealth.ts`: utilisation, overdue/due-soon, mix, UK electoral roll. Action plan is deterministic.
- Official checkers from **code**, not an LLM: UK MoneyHelper + Experian/Equifax/TransUnion + GOV.UK register-to-vote; US AnnualCreditReport.com only; other regions get guidance and no invented orgs.
- Optional self-reported score (UK 0–999 / US 300–850) stored on-device. Labelled as “you entered this from your report”.
- Ask Atlas CTA with a seed that still refuses to pick which debt to repay first.
- Overdue path links to existing Free money support.
- i18n: 116 keys × 7 locales in `constants/i18n/creditHealthStrings.ts`.

**Gate:** tsc 0 · lint 0 errors (97 pre-existing warnings) · jest 5516 pass.

**Not built (on purpose):**
- No partnership with Experian/ClearScore/Credit Karma — that is a licensed product, not an overnight feature.
- No fake FICO/Experian number derived from Stash data.
- No new DB table / migration. Checklist + score log are AsyncStorage.
- Dashboard Cards tile still opens Connected Accounts (did not steal that tap).

### ⏸ Needs your eyes
1. **Sim-check the screen** before merge — this is React Native; I could not tap through it on a device. Path: Profile → Money Tools → Credit health.
2. **Legal copy review** of the disclaimer translations (especially ar / tr) — flagged in the i18n pass. English source: “Stash is not a credit bureau. We never invent a score. This is education, not a rating and not financial advice.”
3. Push `main` when you want it in a build (not pushed per overnight rules).

### Follow-ups noticed (not built)
- Atlas / gemini-proxy still does not know this screen exists. A one-line “open Credit health” tool or grounding mention would help people who ask in chat.
- Dashboard Cards tile could grow a “Credit health” chip without changing the existing tap-to-manage-cards behaviour.
- If you ever want a real bureau score in-app, that is a partnership + consent + App Store review piece, not more UI.
- Working tree still holds the other session’s uncommitted AppsFlyer / Solon / giveaway work — untouched.
