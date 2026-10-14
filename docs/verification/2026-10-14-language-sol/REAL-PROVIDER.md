# Real backend and speech observations

2026-10-14. User explicitly approved the existing STASH backend with a synthetic test account and manually signed in. No credentials are recorded here. Development binary 2.3.3(146), worktree JS through Metro8197; tests began at ae620901 and continued through 455a859b. **The branch's function changes were not deployed**; these observations exercise the current deployed backend plus this client, not a candidate-server certification. Prompts below are synthetic test inputs; no identifying profile fields are included.

| Case | App language | Synthetic input | Observed response / result |
| --- | --- | --- | --- |
| Default Dutch starter | nl | Hoeveel kan ik vandaag uitgeven? | Vandaag heb je nog £3.21 te besteden. Je hebt vandaag al £11.90 uitgegeven, dus hou het hierbij om binnen je dagbudget te blijven. |
| One-turn English instruction | nl | Reply in English, please. Give me one short budgeting tip without using my personal details. | Wait 48 hours before buying anything non-essential to kill impulse purchases. |
| Ordinary follow-up | nl | Geef nog een korte budgettip, zonder persoonlijke gegevens. | Doe boodschappen altijd met een vaste lijst en ga nooit met honger naar de winkel. |
| Default English after picker change | en | Give one short budgeting tip without personal details. | Unsubscribe from marketing emails so you never see the sales you were not looking for. |

Four observed replies matched the expected language in this sequence. App controls remained Dutch during the explicit English turn; old English and Dutch history stayed verbatim when the app later switched to English. One sequence is not a universal provider guarantee. The numeric provider response retained canonical decimal dots; this is not proof that every AI amount uses local number conventions. Deterministic calculation/currency and fallback cases have separate tests.

`ios-large-nl-atlas-live.png` and `ios-large-en-atlas-live.png` retain visual proof. The first request completed across a development refresh and was confirmed from persisted history; no claim that its full loading animation was observed uninterrupted.

## Speech

Read-aloud was requested on the Dutch follow-up twice. The user was away for the first attempt. For the replay the user reported: “souds like dutch I dont speak it so I dont knwo”. This confirms audible playback perceived as Dutch. **Intelligibility, pronunciation, accent and fluent-language quality are unverified.** No independent listening claim is made. No audio recording or credentials were retained. Speech request/session/reply-language behavior is additionally tested deterministically; those tests are not listening evidence.

Native speech recognition and a full Solon microphone conversation were not exercised. They require a deliberate speaker/input and listening review; do not infer STT accuracy from the successful TTS playback.

## Remaining provider cases

Candidate-server Deno packaging and non-production deployment, en/nl follow-up/retry repetition, all other languages, provider outages/timeouts, mixed-language history speech, Solon live context/STT/TTS, one-turn override pronunciation and native background cancellation remain release verification items. Automated coverage of those contracts does not constitute live-provider evidence.


## Simulator and cold-launch observations

English scenario, selected app language en: “What if I spend GBP 20 on food tomorrow?” returned an English result for Thu 15 Oct, £20.00 purchase, £1,083.12 cash after the scenario and £169.77 after reserving £913.35 for bills. No money moved.

The matching Dutch question “Wat als ik morgen GBP 20 aan eten uitgeef?” first exposed a **failure**: English deterministic calculation text/status/accessibility labels, a mixed English Yes-but prefix, English loading captions and a Today horizon. A follow-up native run found the installed runtime lacked NumberFormat.formatToParts. These were repaired rather than recorded as passes.

Final retest on 5718a6eb (plus the native-verified visible goal-action copy in a74516c1): loading displayed Nu/nov/dec and Rekeningen controleren…; result displayed **Prognose voor do 15 okt**, **Aankoop £20,00**, **Geld over na dit scenario £1.083,12**, a Dutch equation and bill/assumption explanation, and a Dutch model tip without the English wire prefix. Numbers matched the English scenario. `ios-large-nl-simulator-final.png` records the final result and clear savings-goal CTA. The tip was “Je hebt nog genoeg geld, maar je hebt een aanzienlijk deel van je resterende budget voor de maand gebruikt.” This is provider prose, not an independent assessment of financial advice quality.

A full terminate/relaunch of the isolated app retained Dutch, GBP and the synthetic home fixture values; `ios-large-nl-cold-home.png` records it. Switching the signed-in account to English updated the mounted profile/home and preserved the original English/Dutch chat words and GBP. The account's original English preference was restored at the end; currency remained GBP throughout signed-in tests.

Native calendar retest showed visible zo/ma/di/wo/do/vr/za, Dutch dates and forecast copy. Accessibility observations confirmed translated goal countdowns/subscription billing details, with literal goal and merchant names. `ios-large-nl-calendar-final.png` shows the calendar/forecast. The below-fold cards were checked through accessibility, not visually scrolled into view; do not claim a completed large-text layout pass for those cards.

Real provider sample sizes: four Atlas text responses (nl → explicit en → nl; then default en), one English simulator result and one final Dutch simulator result, plus the recorded failed Dutch attempt; two read-aloud triggers, one user-confirmed audible replay. More variance/retry, full Solon/STT, other languages and candidate-backend tests remain pending.
