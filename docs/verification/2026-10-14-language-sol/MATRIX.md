# Language repair: issue-to-evidence matrix (before implementation)

Base: freshly fetched origin/main 3a9cca3999014eec90a5ac0dda3bf5c9472beb43; branch codex/language-repair-sol. Shared primary checkout preserved. Owner: Sol. No orchestrator supplied. No dependency on uncommitted quota/onboarding/Solon branches.

| Report / criterion | Reproduction / code path | Cause / status before build | Acceptance | Dependencies |
| --- | --- | --- | --- | --- |
| Dutch dining implies always | SwipeV3Screens and onboardingSwipeV3Strings | Source/target review pending | Occasional dining question, unchanged boolean answer meaning | Onboarding owns scoring |
| Atlas intro English paragraphs | assistant/[id], autoStrings | Exact-source coverage suspected | All intro paragraphs translated in seven non-English catalogs | Atlas owns quota |
| Calendar/forecast English | calendar, BalanceForecastCard, runway | Confirmed missing sources in translation tables | All reported sources translated, amounts unchanged | None |
| Alarming Atlas starters | assistant/[id], supplementalStrings | Dutch roast = “Kraak mijn uitgaven af”; exact reported harmful phrase not known | Meaning-based labels; stable intent routing | No screenshots/video available |
| Inconsistent switching / English AI | languageService, LanguageContext, gemini_v2, gemini-proxy, STT/TTS | Confirmed global unowned override; profile-only server resolution; further reproduction pending | Account-scoped persistence, stale result rejection, explicit request language | Shared AI interface; minimal patch only |
| All catalogs / interpolation / punctuation | constants/i18n, Text, Pressable, alertTranslator | Audit pending | Automated inventory, complete added strings, placeholder parity | Existing exact-source framework retained |
| Scan allowance / Pro / simulator | Existing gates and scan gift tables | Other sessions own feature behavior | Exact remaining-count contract supplied in all languages; no quota changes | Three-free-scan owner integrates contract |
| Currency / names / RTL | CurrencyContext + existing Arabic restriction | Separation exists; verify regressions | nl/en × EUR/GBP unchanged; ar retained, not exposed | No full RTL rollout |
| Stress / native / real provider | Jest + simulators/test backend | Simulator inventory initially sandbox denied; test backend not supplied | 20 deterministic cycles; small/large native, Android, real AI/speech recorded honestly | Safe synthetic test environment/device access |

Status vocabulary: implemented ≠ tested ≠ integrated ≠ prepared ≠ deployed ≠ live. No OTA/export or backend deployment in this session. Automated evidence does not substitute for native or fluent-human review.
