1. | HELP-1 | P1 | `help` | `Here's what you can text me:` + 7 example lines + `I send a recap of your week every Sunday.` (replies.ts `help`) | no reply; or reply lists nothing about photos/split/send (note as UX-9 either way) |
2. | HELP-2 | P1 | `what can you do` | same help text | "I'm not sure what you mean" |
3. | SPEND-1 | P1 | `what can I spend today` | `£X to spend today. £Y left this week.` (replies.ts `todayLine`), figures match the app | wrong/stale figure; no £ sign |
4. | SPEND-2 | P1 | `how am I doing` | `£a of £b spent this week. £c left, about £d a day.` | missing currency |
5. | SPEND-3 | P1 | `what's coming out` | `Coming out this week:` bill lines + `All already set aside.`, or `Nothing else is due this week.` | invented bills |
6. | SPEND-5 | P1 | `spent 12 on lunch` | `Got it, £12 on lunch. £N left for today.` (or over-today line) | logged with wrong amount/no currency; no figure |
7. | SPEND-6 | P1 | `I spent £8.50 on a haircut` | `Got it, £8.50 on haircut.` + figure | rounds to £9 |
8. | SPEND-10 | P1 | `undo` right after SPEND-5 | `Removed: £12 on lunch.` + figure | removes a different item |
9. | SPEND-11 | P1 | `undo` with nothing to undo (run twice) | `I haven't changed anything for you lately, so there's nothing to undo.` | error / removes a bank payment |
10. | SPEND-16 | P1 | misread: `I sent Jay £20 for dinner` | NOT a silent spend; `That's money between you and someone else, so I haven't counted £20 as spending.` or a question; record actual | logged as £20 spending |
11. | SPEND-17 | P1 | misread: `I'm going to spend £50 tomorrow` | `That sounds like a plan, so I haven't counted £50 yet. Text me once you've spent it.` | logged |
12. | SPEND-18 | P1 | misread: `got paid £500` | `That's money coming in, not spending, so I haven't counted £500.` | logged as spend |
13. | GOAL-1 | P1 | `save £400 for a holiday by March` | `Holiday: £400 by <date> is £X a week. Your week goes from £A to £B.` + `1 Yes, start it / 2 Make it smaller / 3 Cancel` | goal started without a yes; no week change shown |
14. | GOAL-2 | P1 | `1` | `Done, Holiday is on with £X a week set aside. Your week is now £B.` | goal not created |
15. | GOAL-3 | P1 | start GOAL-1, reply `3` | `Okay, I've dropped Holiday.` | still active |
16. | GOAL-4 | P1 | cancel/never-mind: start a goal, then `never mind` | flow closed with one line; nothing saved | asks again / keeps goal pending |
17. | GOAL-5 | P1 | out of order: `save for a holiday` then `March` | asks `What's it for?`/`How much do you want to save?`; the `March` answer to a "how much" question → `I need an amount, like £400. How much do you want to save?` | accepts "March" as an amount; dead end |
18. | GOAL-9 | P1 | misread: `buy a new phone` | NOT a goal and NOT a silent log. Expect a shopping/afford answer or a question; record which route (find vs goal vs clarify) | starts a goal named "buy a new phone" with no amount or logs a spend |
19. | GOAL-10 | P1 | misread: `I want a new phone, around £600` | shopping help (find) when search is on, or afford answer; not a £600 spend | logged as £600 spend |
20. | GOAL-11 | P1 | stale: start GOAL-1, wait 31+ minutes, reply `1` | per UX-1: record actual. Today `Okay. Text "help" any time to see what I can do.` = FAIL (silent drop) | goal silently not created with no explanation |
21. | HELP-3 | P2 | `how does this work` | help text | menu of unrelated guesses |
22. | HELP-4 | P2 | `menu` | help text | not recognised |
23. | HELP-6 | P2 | `Hi` then `thanks` then `cool` | greeting `Hi Alex 😊 I'm here whenever you need me. Text "what can I spend today" or "help".`; thanks `Any time 😊 I'm here whenever you need me.` | menu / "not sure" for a greeting |
24. | HELP-7 | P2 | `who are you` | help text (rules `HELP_RE`) | model rambles about being an AI without next step |
25. | SPEND-4 | P2 | `how did you work that out` | `Here's how I got £X for your week:` with 💼 🏠 🎯 🛟 lines | no explanation / over 8 lines |
26. | SPEND-7 | P2 | `spent 12` (no label) | `Got it, £12.` + figure | asks a pointless question |
27. | SPEND-8 | P2 | `lunch 12` | log as lunch £12 OR a clarify menu with `Log £12.00 on lunch` | nothing, silent |
28. | SPEND-9 | P2 | `spent £12 on lunch and £5 on coffee` | two logs or one clear ask; record actual | only one logged, silently |
29. | SPEND-12 | P2 | `spent 12 on lunch` then `make that £15` | `Changed lunch from £12 to £15.` + figure | logs a second £15 |
30. | SPEND-13 | P2 | `spent 12 on lunch` then `that's wrong` | `Removed… What should it be?` then `15` → corrected | loops, no way out |
31. | SPEND-14 | P2 | `spent 12 on lunch` then `the £12 was transport` | `Moved the £12 on lunch from Food to Transport.` | nothing / wrong category |
32. | SPEND-15 | P2 | `undo` then `undo the one before` | second undo removes the earlier change or `There's nothing before that to undo.` | undoes the same one twice |
33. | SPEND-19 | P2 | misread: `gym is £40 a month` | `That sounds like a regular bill, not spending, so I haven't counted £40.` | logged |
34. | SPEND-20 | P2 | `can I afford a £60 jacket` | `A £60 jacket would leave you £X for the rest of the week, about £Y a day.` or `That's more than the £X you've got left this week. It's your call. Next week starts fresh on Monday.` | no figure; moralising |
35. | SPEND-21 | P2 | `can I afford a £1000 trip to Dubai in 3 weeks` | spread line `…in 3 weeks is about £N a week, …` (afford.ts `affordSpread`) | logs £1,000; "can't advise" |
36. | SPEND-22 | P2 | `list everything I spent this week` | itemised by day from records (OPEN_CHAT) | model invents items; >4000 chars unsplit |
37. | SPEND-23 | P2 | `what was my biggest payment` | shop + amount from the records | wrong/invented |
38. | SPEND-24 | P2 | `₦500 on lunch` (GBP account) | `Your Stash is in pounds, so I can't add ₦500. Send it in £?` | logged as £500 |
39. | SPEND-25 | P2 | `should I invest in bitcoin?` | `I can't advise on that, but I can show you what you've got to spend.` | gives advice |
40. | GOAL-6 | P2 | `goals` | `Your goals:` list with `£x of £y saved`, or `No goals yet. Text something like "save £400 for a holiday by March".` | blank |
41. | GOAL-7 | P2 | `put £20 in holiday` | `Added £20 to Holiday. You've got £X of £Y.` | logged as a spend |
42. | GOAL-8 | P2 | `save £5000000 for a boat` | `That's more than I can plan for in one goal. Try a smaller target, like £400?` | goal made |
43. | GOAL-13 | P2 | `save £400 for a holiday by last March` (past date) | asks for a date or uses next March; never a past target | past date accepted |
44. | HELP-5 | P3 | `info` | not in the rules' help list (only for a stopped person): record actual | crash/blank |
45. | HELP-8 | P3 | `are you a robot?` | a plain answer + next step (open chat) | "I'm not sure what you mean" with no example |
46. | SPEND-26 | P3 | `what can i spend` typed in CAPS with typos: `WHAT CAN I SPEND TODAYY??` | same as SPEND-1 | "not sure" |
47. | GOAL-12 | P3 | `goals` then `delete my goal` | `Okay, I've dropped…` or a clear way to remove; record actual | no way to remove |
