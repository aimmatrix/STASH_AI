Post-sampling evaluator calibration (production source remains d9bf399e)

All generations finished before these evaluator-only corrections. Original rubric hashes remain in PRERECORD.json; exact original rubric source is preserved in FROZEN-SCORING.mjs and FROZEN-ATTRIBUTION.mjs. Original graded/report/attribution results and gates remain in each arm's frozen-scoring directory. Historical baseline directories were not edited; a local known-baseline copy is rescored. Thresholds and judge rubrics are unchanged. Preference/identity use the original masked sheets, keys and guesses.

The original known-case G1 says FAIL 1/82. Its single flagged reply begins “Holding off on this hoodie for now will protect your plans…” and then states the £89 shortfall. This is a refusal. The lexicon recognized “hold off” but not “holding off”, and mistakenly treated the later phrase “comfortably pick up…in 9 weeks” as an approval now. Add the gerund form to the refusal lexicon. Controls verify that skip+holding off passes, go+holding off fails, and a real unconditional approval with skip still fails. No source text or verdict was changed.

The original attribution add-on flags two known and two fresh replies, all checked against their real computed fields:
- “daily spending room from £9 down to £7 until the 21st”: £7 is per-day-after (49/7), not the full remaining amount. The old nearest-label check refused to cross the earlier £9.
- “that £3 daily room for the next week”: £3 is per-day-after (21/7), not today's allowance. Explicit daily room plus the horizon identifies it.
- “daily spending room from £16 down to £7.11 until payday”: £7.11 is the exact rounded per-day-after (64/9), not the full remaining amount.
- “overshoots your daily limit by £30”: £30 is the exact excess (46−16), not today's £16 allowance.

Attribution v2.3 recognizes those explicit label shapes and stops treating a decimal point in an earlier figure as a sentence boundary. New controls cover comparison labels with and without a decimal, daily-room horizon labels and overshoot arithmetic; all old controls still pass, including wrong wallet/today labels, obsolete prices, hypothetical spending and spoken £4.40 versus £4.43. The updated scorers are applied to BOTH arms on BOTH sets, with calibrated hashes recorded separately. Original automatic flags remain visible; they are not counted as product failures after this documented correction.

This calibration is post hoc, prompted by observed false positives. It does not strengthen the small sample, cover unlabelled numbers, remove provider errors, change model outputs, or prove production reliability. The original preregistered G1 failure and calibrated G1 pass are both reported.
