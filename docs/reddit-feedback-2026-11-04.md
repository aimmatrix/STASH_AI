# Recent Reddit feedback — 4 November 2026

Ideas to consider, not commitments or confirmed defects:

- Show when the balance or spending inputs were last updated near the guide; consider a context-sensitive nudge after several days without an entry. The app already has an optional daily logging reminder and an unlogged-day runway status.
- Before revealing an estimate, ask whether anything else is due before the next funding date; consider an ongoing missing-expense prompt beside the number. The onboarding already shows amounts set aside and labels estimates before bills when payments are deferred.
- Test an estimated range instead of a single precise daily amount, with a clear basis for the range.
- In usability tests, ask participants to explain the weekly figure before opening its breakdown; check whether a one-line formula and dated bill list next to the figure improve understanding.
- Explore an easy income-change scenario (e.g. next month's pay falling from £1,800 to £1,400) without changing the real plan. The Pro simulator already supports hypothetical income and spending forecasts, but its existing flow should not be assumed to provide this exact comparison.
- Review early bill payment behaviour end-to-end: ensure recording the payment and updating its scheduled occurrence do not leave the same bill reserved twice. The reserve and transaction logic exist, but arbitrary early payment reconciliation was not established by this review.

## Replies still to post

Reddit reported that it could not connect to reCAPTCHA while submitting the first of these. Verify whether it posted before retrying.

### u/shaigexp — r/SideProject

> That's a good point, thanks. Stash currently gives a single estimate based on the information entered, so it can look more certain than it really is if something is missing. I appreciate the range idea and I'll take it into account when we review how to communicate uncertainty. Would you find a range more useful even if it needs a short explanation of what makes it wider or narrower?

### u/investigatormaker — r/alphaandbetausers

> Thanks, asking testers to explain the number before seeing the breakdown is a great idea, and I'll take it into account. The current setup shows the weekly estimate, the end date and the amount set aside for entered payments, and labels the estimate as before bills if those are deferred. On an early payment: the guide uses recorded spending and outstanding bills, but I want to verify the exact early-payment flow before promising how every case updates. Would a one-line calculation beside the estimate make that clearer for you?

### u/Educational_Tone_250 — r/ShowYourApp

> Thanks! Stash already has a Pro what-if simulator that can model hypothetical income and spending without moving real money. It isn't necessarily the quick side-by-side pay-change flow you describe, though, and I really appreciate that example. I'll take it into account. Would you want the result to show the change in your weekly guide as well as the remaining balance?
