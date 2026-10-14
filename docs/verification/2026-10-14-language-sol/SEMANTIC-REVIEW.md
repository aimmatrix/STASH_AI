# Semantic review and glossary

Feedback was supplied in text; no video was available or watched. The tester's harmful interpretation is a mistranslation report, not evidence of the exact displayed words or personal intent. No identifying details from the report are used. The located Dutch sources below support the repairs; the exact reported self-harm interpretation could not be reproduced.

These are engineering semantic reviews and machine back-translations, **not fluent-speaker certification**. A fluent Dutch reviewer and reviewers for the other seven languages are still required for sensitive/financial wording and plural naturalness.

| English intent | Located old Dutch | Replacement | Back-translation | Reason |
| --- | --- | --- | --- | --- |
| Occasional dining out | Eet je buiten de deur? | Ga je weleens uit eten? | Do you ever go out to eat? | Clearly occasional; existing yes/no scoring unchanged. The old wording did not literally say always. |
| Dining out or delivery | Eet je buiten de deur of bestel je eten? | Ga je weleens uit eten of bestel je eten? | Do you ever dine out or order food? | Same answer semantics, explicit frequency. |
| Find ways to retain money | Vind geld voor me | Zoek manieren om geld over te houden | Look for ways to have money left over | Concrete financial help, avoids suggesting a windfall or guarantee. |
| Optional humorous review | Kraak mijn uitgaven af | Bekijk mijn uitgaven met een knipoog | Review my spending with a wink | Removes insulting/shaming imperative; roast intent and adjustable heat remain optional. |
| Reconsider a purchase | Praat me uit… | Help me deze aankoop te heroverwegen… | Help me reconsider this purchase… | Completes the referent and removes ambiguous fragment. |
| Reconsider spending an amount | Praat me uit het uitgeven van [space] | Help me te bedenken of ik dit bedrag wil uitgeven: [space] | Help me decide whether I want to spend this amount: | Clear decision, literal amount retained. |
| Today's available spend | English source: What can I spend today without breaking anything?; Dutch missing | Hoeveel kan ik vandaag uitgeven? (source: How much can I spend today?) | How much can I spend today? | Removes idiom and fallback. No promise that all spending is safe. |
| One practical saving suggestion | English source: Give me one money win I can do this week.; Dutch missing | Geef me één tip om deze week geld te besparen. (source: Suggest one way I can save money this week.) | Give me one tip to save money this week. | Meaning-based, concrete action. |
| Goal date | Missing exact source Goal deadline | Einddatum spaardoel | End date for savings goal | Avoids unexplained deadline jargon. |
| Honest scheduled forecast | Missing Scheduled payments only. Everyday spending is not included. | Alleen geplande betalingen. Dagelijkse uitgaven zijn niet meegerekend. | Scheduled payments only; daily spending not included. | Keeps the forecast limitation visible. |

Check exact final catalog text in `constants/i18n/languageRepairStrings.ts`, `supplementalStrings.ts` and `onboardingSwipeV3Strings.ts`; this table records intent, not a second runtime dictionary.

## Product glossary

- **Preferred name**: how the app addresses the person. **Public username**: handle other users can find/see. Never interchange them; service usernames stay literal inside whole translated templates.
- **Safe to spend**: derived spending amount after the included commitments, not a guarantee. Unknown values remain unknown rather than zero.
- **Forecast**: estimate with its scheduled-payment limitation visible; future income is separately labeled.
- **Goal / pot**: goal is a savings target; a pot is money set aside. Do not translate a user's goal/pot name.
- **Atlas / Solon / Stash Pro**: product names; preserve spelling. Currency codes, bank names, handles and merchant descriptions remain data.
- **Roast**: optional humorous spending review with user-selected heat; never infer intent from its translated label.
- **Find money**: find opportunities to save or retain money, not income guarantees.
- **Hypothetical income / planned spending**: simulator inputs; do not imply real posted transactions.

## Exact scan-owner contract

| State supplied by quota owner | Exact English key | Rendering rule |
| --- | --- | --- |
| Eligible signed-in user, three remaining | 3 free scans available | Three total, never three additional. |
| Two remaining | 2 free scans left | Use remaining count. |
| One remaining | 1 free scan left | Existing scanAccessStrings owner, singular. |
| Zero remaining or paid entitlement | No unlock announcement | Do not show the three/two/one announcement. |
| Explain total allowance | Your free allowance is 3 scans in total. Scans you have already used count towards this total. | No invented renewal/reset period. |
| Guest | Create an account to use your free scans. | Signup remains required; translation cannot grant access. |

Three/two/explanation/guest keys have all seven targets in languageRepairStrings; singular remains in its existing catalog. Feature owners retain all actual quota, paid eligibility, signup and CTA behavior.

## Catalog inventory and remaining review

`catalog-audit.json` inventories 73 catalog tables, curated completeness, duplicate object keys, cross-catalog ownership/conflicts, equality, punctuation-near-matches, interpolation and static UI candidates. No duplicate object keys or merged placeholder mismatches remain in the audit; all 331 language-workstream source keys have seven target translations. Twelve stale-memo candidates were repaired; the current static memo candidate list is empty.

The 15 remaining missing static candidates are two email examples, three @assistant handles, six product/brand labels and four developer-preview strings (including pro-welcome-preview). They are explicitly triaged as literal examples/identifiers or developer surfaces; this is not a claim that dynamic production strings are complete. Static extraction does not cover every template or native-provided button. Apple sign-in button language follows system localization in this simulator; the app's auth footer was separately repaired.

Dutch equality inventory includes legitimate cognates/loanwords (Bank, Budget, Start), brands (Atlas, Solon, Stash, GOV.UK), ISO/example tokens and review candidates (GOAL ACCELERATOR, Money Form, Time Travel Simulator 🔮, Recap, Challenges, Help & feedback). The complete equality list remains in JSON for fluent review and context triage; it is not blanket approved or hidden. Legacy cross-catalog conflicts remain: ar43, de34, fr29, es35, it32, nl32, tr32. Merge precedence remains explicit; tests prevent new feature-layer generic conflicts. Completeness is distinct from linguistic quality and runtime reachability.


## Additional native findings repaired

| Intent | Old Dutch / observed gap | Replacement or behavior | Back-translation / reason |
| --- | --- | --- | --- |
| Optional coach style | Roast me → Kraak me af | Met een knipoog | With a wink; optional humor without an insulting imperative. |
| Tour roast title | Get roasted → Laat je afkraken | Je uitgaven met een knipoog | Your spending with a wink; consistent with the starter. |
| Tour action | Roast me now → Kraak me nu af | Bekijk mijn uitgaven met een knipoog | Review my spending with a wink. |
| Tour explanation | …Meedogenloos. | Atlas bekijkt je uitgaven met je eigen cijfers en een knipoog. Jij kiest hoe scherp de humor is. | Atlas reviews spending with your figures and a wink; you choose the humor's intensity. Same optional heat controls, no new product behavior. |
| Weekly budget dates and balance | Mon / Sun and “£112.28 left this week” in Dutch UI | ma / zo and “£ 112,28 over deze week” | Visible calendar/amount templates now follow locale; actual currency and numeric inputs unchanged. |
| Calendar weekday row | Visible Sun/Mon while accessibility spoke Dutch | Intl short and full weekday names | Both visible and spoken dates follow the same language. |
| Calendar countdown/billing | percent saved, weeks left, per mo, next Oct… | Whole translated sentences, singular/plural week keys, localized dates, explicit cadence and money | Financial dates, amounts, source accounts, names and urgency remain available; names are literal. |

The Dutch equality inventory now contains 120 candidates, including the legitimate whole template `{amount} per week` (identical Dutch wording). No equality inventory was removed to make completeness appear better.


| Intent | Old / observed gap | Replacement | Back-translation / reason |
| --- | --- | --- | --- |
| Simulator calculation | English deterministic text replaced a Dutch model reply | Dutch whole-sentence equation, bill reserve, assumptions and scope explanation | Monetary operands stay numeric/canonical; visible values use the actual currency with Dutch punctuation. |
| Simulator date | “morgen” was treated as today | Tested relative-date normalization maps morgen to tomorrow, displayed do 15 okt in the native retest | This fixes the observed off-by-one-day interpretation; it is not a universal NLU claim. |
| Savings-goal action | Maak hier een aflossingsreserve voor (sinking-fund jargon) | Maak een spaardoel voor deze aankoop | Create a savings goal for this purchase; visible and accessibility actions now agree. |
