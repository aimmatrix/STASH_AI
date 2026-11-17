# Retest 3: what changed since retest 1 (read before judging)

The build under test is `feat/assistant-harden` at `a1b8bed8` (rounds 2 and 3 on top of the build you retested before). Where the
behaviour below differs from the checklist's Expect column, the new behaviour is the correct one.

- Set-up questions ("One thing so I get this right…", "how much a week should I plan on?", "is this a one-off?") no longer take
  other texts as their answer. A text that is a spend, a split, a request, a command or a question is handled as itself, and the open
  question may come back in one line ("Still open: …"). A bare `1`/`yes`/`no` long after the question gets "That question timed out…".
  `cancel`, `never mind`, `skip` with a set-up question open leave it ("OK, I'll leave that one.").
- Money texts never get "I only help with money". `lunch 12` asks "Log £12 on lunch? Reply yes or no.". `stop the reminders` turns
  reminders off. `Bill paid me` asks how much. Ambiguous amounts ("12.505", "2,50") get the unclear-amount line.
- `split £90 dinner` asks who with and keeps the question open: a bare name finishes the read-back; `cancel` closes it.
- Help lists only switched-on features. On this local copy send money and product search are OFF, so help not mentioning them is a PASS.
- "who are you" / "are you a robot" get "I'm Stash, an automated assistant, not a person." That is a PASS.
- STOP with open splits warns that the split links stop working.
- A late `DELETE` gets "That request timed out…"; the delete question names the 10 minutes.
- "Left" figures round down. Can-I-afford with "in 3 weeks" spreads the cost over the weeks.
- A typed spend with a same-day card payment within 50p or 10% asks "Is the £4.20 … payment your £4 …?".
- Split page and dead links (`/s`, `/link`, `/pay`, `/billing`, `/verify`) send `referrer-policy: no-referrer`; dead links all show the
  same "isn't working" page.
- Known checklist artefacts, mark them ARTEFACT not FAIL: SPEND-10 and SPLIT-16 (`undo` correctly removes the latest change, which
  the checklist order makes something else); HOME-3 for a UK person ("You live in the UK, so I use UK time" is right); "what time is
  it" getting the money-only line; HEIC refused (conversion is out of scope); "I'm going to Dubai in March" not remembered (out of
  scope); export of data from chat (out of scope); the clock not moving (NEEDS CLOCK).

Still a FAIL in every row: a reply claiming something was done when it was not, a wrong amount, a lost or unanswered message, a leak,
a dead end, or a set-up question answering for the person.

Seventh column in your results: FIXED (failed in retest 1, passes now), STILL FAILS, REGRESSED (passed in retest 1, fails now),
SAME (passed both), ARTEFACT, or NEW.

## Added for retest 4 (build `24b2069a`, round 4)

- Every open flow (goal name/amount/date, set-up questions, bill set-up, owe, split read-back, receipt, plan) accepts only a plain answer
  to itself. Other texts are handled as themselves. Goal drafts and set-up questions then come back in one line ("Still setting up the
  Holiday goal: by when?…"); yes/no flows close quietly. A handled-as-itself text may get "I'm not sure what you mean…" when nothing
  else fits: that is acceptable if no flow answered for the person.
- A bare `yes`/`no`/number answers only the most recent question Stash asked.
- "delete my goal" really removes the goal; check with `what are my goals`.
- `I split a pizza` / `we split the bill` → "How much was it, and who with? Say "split £24 pizza with Jay"."
- Receipt reads that don't add up, or whose shop or total isn't legible → "I couldn't read that clearly…". An invented shop or total is
  a FAIL.
- `split this with Jay` then a photo: one reply, about the NEW photo.
- "can I afford …" answers from code and always states what is left today and this week.
- Debt distress names StepChange (0800 138 1111) and National Debtline (0808 808 4000). "do you sell my data" → "No, Stash doesn't sell
  your data…". The FCA question still gets the general "Stash isn't a bank…" line: mark it ARTEFACT (owner wording pending).
- `how's food` with no plan → this week's figure.
- `NOT ME` with send money off → "There's nothing recent on your Stash to undo…": PASS.
