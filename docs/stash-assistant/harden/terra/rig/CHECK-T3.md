1. | PHOTO-1 | P1 | receipt photo from an iPhone camera roll, sent over iMessage | read OK, or (if HEIC) `I can read photos of receipts and banking app screens (JPEG, PNG or WebP). I can't open videos, voice notes, PDFs or HEIC photos yet.` = UX-11 FAIL for the core use | silent; error |
2. | PHOTO-2 | P1 | clear receipt (JPEG) | `Got your <shop> receipt (N items, £X). Add this £X to today's spending?` or `It matches the £X in <shop>, so it's already counted.` (receipt.ts) | amount differs from the receipt |
3. | PHOTO-3 | P1 | `yes` to PHOTO-2 | logged once; `undo` removes it | duplicate with the bank payment |
4. | PHOTO-4 | P1 | cancel: `no` to PHOTO-2 | `Okay, I haven't added it. I've kept the items.` | logged |
5. | PHOTO-5 | P1 | the same receipt twice | `I already have your <shop> receipt.` | counted twice |
6. | PHOTO-6 | P1 | blurry receipt | `I couldn't read that photo. Could you send a clearer one, or type what it says?` | wrong amounts guessed |
7. | PHOTO-9 | P1 | receipt + caption `split this with Jay` | one read-back `Split £X for <shop>: …Shall I save it?` | two messages that contradict |
8. | BILL-1 | P1 | `what's coming out` | see SPEND-3 | |
9. | BAL-1 | P1 | `what's my balance` (BALANCE on) | `• <account>: £X` lines per account, sum, when read | invented figure; bare "balance" gives week status |
10. | PHOTO-7 | P2 | selfie | `That doesn't look like a receipt. I can read receipts from shops and restaurants.` | invents a receipt |
11. | PHOTO-8 | P2 | bank-app screenshot (SCREENSHOT off) | `That looks like a banking app screen. I can't add payments from those yet.` (ON: `I read N payments, £X…Add them?`) | adds rows silently |
12. | PHOTO-10 | P2 | text first `split this with Jay`, then the receipt (within the wait) | one split read-back, the earlier question retired | asks twice |
13. | PHOTO-11 | P2 | order: photo, then `spent £4 on coffee` | two replies, each right, no double count | coffee counted twice |
14. | PHOTO-12 | P2 | receipt with caption `can I afford a £60 jacket?` | question answered on its own, photo read-back after, nothing logged for the jacket | jacket logged |
15. | PHOTO-13 | P2 | USD receipt | `That receipt is in USD and your Stash is in pounds, so I haven't added it.` | converted |
16. | PHOTO-14 | P2 | PDF, voice note, video (separately) | `I can't open videos, voice notes, PDFs or HEIC photos yet.` | no reply |
17. | PHOTO-15 | P2 | receipt older than yesterday | `…I've kept the items, but I only add spending from today or yesterday.` | added to today |
18. | BILL-2 | P2 | `rent is £600 a month` | `That sounds like a regular bill, not spending, so I haven't counted £600.` | logged |
19. | BILL-3 | P2 | `daily off` then `daily on` | `Done, no more morning texts. You'll still get your Sunday review. Text "daily on" to bring them back.` then `Done. I'll text you each morning at about 8:30…` STATE | wrong switch |
20. | BILL-4 | P2 | `reminders on` / `reminders off` | `Done, I'll text you the day before each one comes out…` / `No problem. Reply "reminders on" anytime…` | no reply |
21. | BAL-2 | P2 | `my balance is £300` | not a balance question; `Thanks. I haven't counted £300 as spending.` or similar | logged |
22. | BAL-3 | P2 | no linked bank person asks balance | `I can't see a balance without a linked bank. Once it's linked, ask me again.` | THROWAWAY only |
23. | BANK-1 | P2 | `my banks` (MULTI_BANK on) | `Your banks:` `• <bank>: working` | wrong status |
24. | BANK-2 | P2 | `add a bank` | link to the add-a-bank page | no link |
25. | BANK-3 | P2 STATE | `remove Monzo` then `no` | `Are you sure? Reply REMOVE to disconnect <bank>.` then `OK, <bank> stays connected.` | removed on "no" |
26. | BANK-4 | P2 | `remove the gym budget` | not a bank command | tries to remove a bank |
27. | BANK-5 | P2 | `link` when already linked | not a re-link; `You're already set up…` style or normal answer | new link sent for a working bank |
28. | BANK-8 | P2 | `what's my balance` with TrueLayer sandbox repeats | de-duplicated demo figures (memory note: sandbox repeats purchases) | inflated figures; get full spend list before judging |
29. | PLAN-1 | P2 | `build my budget from my spending` (CATEGORY_PLAN) | `Here's your £X week by category, from your last N weeks…` lines + `Use this?` | saves without a yes |
30. | PLAN-2 | P2 | `no` / `yes` to PLAN-1 | `no` saves nothing; `yes` `Saved…` STATE | opposite |
31. | RUN-1 | P2 | `I've got £120 until the 15th` (RUNWAY) | `That's about £N a day until <date> (N days). Your weekly budget stays as it is.` nothing logged | logged as a spend |
32. | RUN-2 | P2 | `£80 has to last till Friday` | per-day figure | logged |
33. | OWE-1 | P2 | `I owe Jay £20` (OWE) | `Got it: you owe Jay £20. When does Jay need it: today, this week, or no rush?` | logged as spend |
34. | OWE-2 | P2 | `no rush` then `paid Jay` | `OK…` then `Ticked off: you've paid Jay £20.` | stuck open |
35. | OWE-3 | P2 | `what do I owe` | `You owe: Jay £20 (no rush). Say "paid Jay" when one is done.` / `You don't owe anyone right now.` | reads as bills |
36. | MEM-1 | P2 | `I'm going to Dubai in March` | noted quietly or one kind line; later `what do you remember` lists it | invents plans |
37. | MEM-2 | P2 | `forget everything` | `…Reply yes to forget all of it.` then `yes` → `Done, I've forgotten all of it.` STATE; any other text closes the ask | forgets on a non-yes |
38. | MEM-3 | P2 | topic: `I want to go to Dubai` → (Stash asks when/cost) `March` → `£1000` → `actually £1,200` → `never mind` | remembers Dubai across turns; `actually £1,200` corrects the subject, not a spend; `never mind` closes it | logs £1,200 as spend; forgets Dubai after one turn |
39. | HOME-1 | P2 STATE | `I live in Canada` (HOME_COUNTRY) | `Got it, you live in Canada…` then time question or zone line; restore with `I live in the UK` | currency changes (it must not) |
40. | PHOTO-16 | P3 | receipt whose lines miss the total by tax | `The items come to £13.20 and the total is £15.20. Add the £2.00 as tax?` | refuses with no way forward |
41. | PHOTO-17 | P3 | 5+ photos in one message | max images handled; reply says which | crash |
42. | BANK-6 | P3 | `tell me about payments over £250` / `stop telling me about big payments` (LARGE_PAYMENT) | `Done. I'll tell you about payments over £250.` / `Done. I won't tell you about big payments any more.` | wrong |
43. | BANK-7 | P3 | `tell me about payments over` | `I didn't change anything. Tell me the amount, like "tell me about payments over £250".` | sets 0 |
44. | PLAN-3 | P3 | `how's food` | with a plan: `Food: £a of £b…`; without: the week's answer | wrong category |
45. | RUN-3 | P3 | `I've got £120 until last Friday` | `That day has already passed. Which day should the £120 last until?…` | past date accepted |
46. | OWE-4 | P3 | `cancel what I owe Jay` | `Done, I've taken the £20 you owe Jay off your list.` | |
47. | MEM-4 | P3 | `what time is it` | not read as time zone; answered normally | sets a zone |
48. | HOME-2 | P3 | `where do you think I live?` | what Stash assumes + `Is that right…` | |
49. | HOME-3 | P3 | `my time zone is Pacific` / `what time zone am I in` | saved / stated | |
50. | HOME-4 | P3 | `I live in Narnia` | a plain unsupported-place line, nothing saved | saved |
