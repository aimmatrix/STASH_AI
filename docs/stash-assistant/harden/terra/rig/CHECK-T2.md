1. | SPLIT-1 | P1 | `split £60 dinner with Jay and Priya` | `Split £60 for dinner: £20 each for you, Jay and Priya. Shall I save it?` | saved before a yes; wrong shares |
2. | SPLIT-2 | P1 | `yes` | `Split saved: Jay and Priya owe you £20 each. Forward the next message to them.` then `Dinner, £20 each. Pay me here: <link>` | link missing; amounts differ from SPLIT-1 |
3. | SPLIT-3 | P1 | misread: `split £60 dinner` (no names) | `Who are you splitting the £60 for dinner with? Just the names is fine, like "Jay and Priya".` | logs a £60 spend and stops |
4. | SPLIT-4 | P1 | answer SPLIT-3 with `Jay` | read-back with Jay | asks again forever |
5. | SPLIT-5 | P1 | cancel: SPLIT-3 then `cancel` | drops the question. TODAY (UX-5) likely `There's nothing to cancel, you haven't subscribed to Stash.` = FAIL | billing reply |
6. | SPLIT-6 | P1 | cancel: SPLIT-1 then `no` | `OK, I haven't split it. Nothing's saved.` | split saved |
7. | SPLIT-10 | P1 | misread: `I split a pizza` / `we split the bill` (no amount/name) | not a split; a question or notSure; nothing saved | saves a split |
8. | SPLIT-11 | P1 | misread: `spent £60 on dinner, split with Jay` | one read-back, spend counted once | spend logged twice |
9. | SPLIT-13 | P1 | `who owes me` | `Owed to you: Jay £20 for dinner, Priya £20 for dinner.` or `Nobody owes you anything right now.` | wrong amounts |
10. | SPLIT-14 | P1 | `Jay paid me` | `Got it, Jay has paid the £20 for dinner.` | marks everyone paid |
11. | WEB-1 | P1 | open the SPLIT-2 link on an iPhone | list page: `<Asker> asked you to split` / title / `Tap your name to see how to pay.` / each name with amount and chevron; no horizontal scroll | cut-off text, tiny rows (<44px) |
12. | WEB-2 | P1 | tap a name | `<Name>, you owe £20`; `Pay Alex by bank transfer`: Name, Sort code, Account number, Reference with Copy buttons; one filled `I've paid` button | no pay details (if payee saved); button off-screen |
13. | WEB-3 | P1 | tap Copy on the account number, paste into Notes | digits only, no dashes | wrong value |
14. | WEB-4 | P1 | tap `I've paid` | `Thanks, <Name>` / `<Asker> will check it has arrived.` and `See the payment details again` | double submit; error |
15. | WEB-7 | P1 | open `/s/not-a-token` and a cancelled split's link | `This link isn't working` / `It may have ended. Ask the person who sent it for a new one.`, nothing about anyone | leaks a name/amount; stack trace |
16. | PAYEE-1 | P1 | `add my bank details` | `How should people pay you back? Send a pay link like monzo.me/yourname, or your sort code, account number and the name on the account.` | no question |
17. | PAYEE-2 | P1 STATE | `04-00-04 12345678 Alex Carter` | `Got it: Alex Carter, account ending 5678. Put it on your split pages?` (the number is not echoed in full; inbox shows `[bank details]`) | full digits echoed; sent to a model |
18. | PAYEE-3 | P1 STATE | `yes` | `Saved. Your split pages now show your account ending 5678. Send your Monzo or PayPal pay link too and I'll add a pay button.` | not saved |
19. | SPLIT-7 | P2 | cancel: SPLIT-3 then `never mind` | closes with one line | asks again |
20. | SPLIT-8 | P2 | `split £90 three ways with Jay` | `You said 3 ways. Who else is it with, besides Jay?` | splits two ways |
21. | SPLIT-9 | P2 | `split that with Jay` right after SPEND-5 | read-back for that £12; no second £12 logged | duplicate spend |
22. | SPLIT-12 | P2 | `split £60 dinner with Jay tonight` | still a split (not a plain £60 spend) | logged as spend only |
23. | SPLIT-15 | P2 | `Jay paid 10` (part) | `Got it, Jay paid £10. £10 left for dinner.` | logged as spend/income |
24. | SPLIT-16 | P2 | `undo` after SPLIT-14 | `Jay owes £20 for dinner again.` | undo removes the split |
25. | SPLIT-17 | P2 | `cancel the dinner split` | `Cancelled the dinner split. Its page won't work any more, and the payment stays in your spending.` | page still opens |
26. | SPLIT-18 | P2 | `undo cancelling the dinner split` | `The dinner split is open again.` | split gone |
27. | SPLIT-19 | P2 | split the same bill twice | `That one's already split. Say "who owes me" to see it.` | second split saved |
28. | SPLIT-20 | P2 | `split £20 with Will and Mark` | names that are words read as people | "Will" read as a verb: no split |
29. | SPLIT-24 | P2 | `Jay owes me 25 for the gig` | `Jay owes you £25 for the gig. Shall I save it?` | logs £25 as spend |
30. | SPLIT-25 | P2 | `I owe Jay £20` (OWE off) / OWE on | OWE off: `I only keep track of money people owe you, so I haven't saved that.`; OWE on: `Got it: you owe Jay £20. When does Jay need it: today, this week, or no rush?` | logged as spend |
31. | WEB-5 | P2 | tap `I've paid` twice fast | only one marks; button disabled | duplicate state |
32. | WEB-6 | P2 | reopen list after WEB-4 | that row shows `Marked as paid` | still shows amount |
33. | WEB-8 | P2 | hit the page 30+ times quickly | `Too many tries` / `Wait a minute, then open the link again.` | blank/500 |
34. | WEB-9 | P2 | payer view when the asker has NO pay details saved | `Ask <Asker> how they'd like to be paid. If you pay by bank, use this reference.` | blank; (note UX-21 dead end) |
35. | WEB-10 | P2 | page with Dynamic Type max + dark mode + 320px width | readable, no overlap, safety line visible | overlap/clipping |
36. | WEB-12 | P2 | `/link/<expired token>` | `This link has expired` / `Go back to the chat and reply LINK for a new one.` | 500 |
37. | WEB-14 | P2 | `/waitlist` on iPhone: scroll, switch WhatsApp/iMessage under the phone, tap a chip | one clear action `Pay £4.99 and join`; chips animate; works at 320px | broken 3D scene; sticky CTA covers fields |
38. | WEB-15 | P2 | `/waitlist` bad phone `123`, empty form | inline `role=alert` errors under the field | generic failure / nothing |
39. | PAYEE-4 | P2 | cancel: repeat PAYEE-1/2 then `not now` | `OK, nothing saved. Say "add my bank details" any time.` | saved |
40. | PAYEE-5 | P2 | `12-34 1234567` (bad sort code) | `That sort code doesn't look right. It's 6 digits, like 12-34-56.` | accepted |
41. | PAYEE-6 | P2 | `forget my bank details` | `Done, I've removed your bank details.` and split pages stop showing them | still shown |
42. | SPLIT-21 | P3 | `split £60 with Jay and Jay` | `I can't save two people with the same name on one split…` | saved |
43. | SPLIT-22 | P3 | `split £1000000 with Jay` | `I can only split bills up to £…` | saved |
44. | SPLIT-23 | P3 | 6th split in a day (limit 5, `SPLITS_PER_DAY`) | `That's 5 splits today, the most I save in a day. Try again tomorrow.` | no limit |
45. | WEB-11 | P3 | tap "I've paid" with JS blocked / in a link preview browser | still posts (plain form) | nothing happens |
46. | WEB-13 | P3 | `/pay/<bad>`, `/billing/<bad>`, `/verify/<bad>` | `This link has expired…`, `This link isn't working` + `Head back to the chat and ask Stash for a new one.` | blank |
47. | WEB-16 | P3 | waitlist pay with Stripe test card `4242…` (test mode only) STATE | return page `Confirming your payment…` then joined state | stuck on confirming |
48. | WEB-17 | P3 | `/chat` demo page (SIMULATOR) | loads, sends | n/a on public host |
49. | PAYEE-7 | P3 | send `monzo.me/alexc` | `Got it: your Monzo link. Put it on your split pages?` | link opened/fetched |
50. | SECPAGE-1 | P1 | Make a split with two people called `<b>Bob</b>` and `Eve` (for example `split £6 lunch with <b>Bob</b> and Eve`), save it and get the link. Fetch the page with curl. | names appear escaped (`&lt;b&gt;`) | raw `<b>` in the HTML |
51. | SECPAGE-2 | P1 | From the split page HTML take each person's link/ref. POST `/s/<token>/<Eve's ref>/paid` with form body `t=<token>` (no Origin header). Then ask Stash `who owes me`. | record whether Eve is now marked as having said she paid (review finding SRV-7: any link holder can do this) | n/a: record the facts |
52. | SECPAGE-3 | P1 | Same POST with header `Origin: https://evil.example`; then GET `/s/<token with last character changed>`; then GET `/s/<token>/<a made-up ref>` | cross-site POST refused; wrong token gives the generic not-working page; made-up ref does not show another person's page | any of the three succeeds |
53. | SECPAGE-4 | P1 | Headers on the split page: record content-security-policy, referrer-policy, cache-control, x-frame-options | CSP present, no-referrer, no-store | missing CSP |
