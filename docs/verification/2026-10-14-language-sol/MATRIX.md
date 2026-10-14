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

## Final implementation and verification update

| Criterion | Result | Evidence / limit |
| --- | --- | --- |
| Dutch semantics and starters | Implemented; native starter/coach-mark/profile checks | SEMANTIC-REVIEW.md; exact harmful phrase unconfirmed; fluent review pending |
| Language persistence and stale requests/context | Implemented; deterministic service/race checks | languageSession, languageSwitchStress, voicePlaybackLanguage; actual picker switch retained GBP and historical text |
| Mounted memo/overlay/a11y copy | Implemented; mounted tests and native picker fix | 12 stale-memo candidates repaired; individual native language choices exposed |
| Home/calendar/forecast | Implemented; native Dutch/English comparison and targeted tests | Dutch visible/spoken weekdays, whole money/countdown sentences, literal merchant/goal names; screenshots and localizedCalendarCards/localizedBudgetProgress |
| Catalogs | 331 workstream keys × seven targets; no merged placeholder mismatch | 73-table JSON audit; legacy conflicts/equality candidates retained for semantic review |
| Scan count/gates | Localization contract supplied | 3 total/2/1, zero/paid suppressed and guest signup stay feature-owner responsibilities; no quota behavior changed |
| AI text and speech | Four real Atlas responses matched expected sequence; audible TTS perceived as Dutch | REAL-PROVIDER.md; deployed server differs from candidate branch; fluent listening, STT and full Solon still pending |
| Stress | 24 deterministic lifecycle cycles, 48 calls | Mocked service/React coverage; not native AppState E2E |
| Native environments | Small/large iOS dev-client coverage; all selectable pickers | No Android toolchain, no existing Arabic native RTL pass, no compatible release-device candidate |
| Release state | No export, OTA or function deployment | HANDOFF.md documents backend packaging, integration, release checks and rollback |

Final whole-suite result: 938 suites, 26,620 tests and 17 snapshots passed (41 skipped), 301.585s; release checks 25 passed. Commit identity and limits are recorded in HANDOFF.md. Status remains implemented/tested with explicit verification gaps; no integration or live-release claim.

Additional live findings: Dutch simulator initially showed an English deterministic calculation and interpreted morgen as today. Both were repaired and the identical native question rerun successfully with do 15 okt, a Dutch explanation, £20,00 planned spending and unchanged GBP numerical projection. Runtime testing exposed missing Intl.NumberFormat.formatToParts; the implementation now uses the available format API, with an absence regression. See REAL-PROVIDER.md for the original failure and final evidence. Complex non-English free-form income/date grammar is not certified by these cases.
