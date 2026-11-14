# Phase 17 — split requests and money owed

Status recovered from `RUN8-STATE.md` on 14 November 2026.

- 17.1: “did they pay”, PASS after rework (`f537e98f`, `d04162ba`,
  `2850d5d8`) and follow-ups (`4772e266`, `45d314c0`).
- 17.2: request pages and pay links, PASS after rework (`f0f65ba0`,
  `96f7a6c4`, `ea984392`).
- 17.3: money owed, PASS after rework and follow-ups (`b169d754`,
  `b86e3455`, `fb5f8577`, `8d2e753e`, `c763be84`).

These features record obligations and payment information; Stash does not
move money. Owe reminders require `OWE_ENABLED=1`. Cash repayment is not a
new spend; “no rush” moves the reminder to next week; there is no same-day
reminder; checks are limited to the messaging window.

Earlier review limits still requiring owner awareness: an unlisted business
with a person-shaped name sending exactly one share by faster payment can be
marked paid; accented bank payer names such as JOSÉ GARCIA are not recognised
as people. Name parsing also has documented limits around family words and
trailing text (see `RUN8-STATE.md`).

The three new WhatsApp templates have not been submitted. Submission must
wait for the final phase 19 review. No real messages were sent in this resume.
