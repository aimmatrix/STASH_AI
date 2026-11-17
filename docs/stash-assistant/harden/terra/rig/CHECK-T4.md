1. | LEAVE-1 | P1 | `pause` | `Paused. I won't message you. Text RESUME to start again.` | no reply |
2. | LEAVE-2 | P1 | while paused send `hello` | `I'm paused. Text RESUME to start again.` | silent |
3. | LEAVE-4 | P1 | `resume` | `Welcome back 👋 £X to spend today…` | stays paused |
4. | LEAVE-5 | P1 | `billing` | `You can update or cancel your subscription here:\n<link>\nCancelling keeps your data; text STOP if you want my messages to stop.` (or founder/never-subscribed lines) | no link |
5. | LEAVE-6 | P1 | `cancel my subscription` | same as LEAVE-5 | not recognised |
6. | LEAVE-7 | P1 | bare `cancel` with nothing open | LEAVE-5 reply | deletes data/opts out |
7. | LEAVE-8 | P1 | bare `cancel` while a question is open (e.g. after `split £90 dinner`) | UX-5: should close the question, today opens billing | billing reply |
8. | LEAVE-10 | P1 | `delete my data` then `no` | `This deletes everything Stash knows about you and can't be undone… Reply DELETE to confirm.` (paying: `…cancels your subscription…`) then `Okay, nothing was deleted.` | deletes |
9. | LEAVE-11 | P1 | `delete my data` then `yes` | UX-15: request off, nothing deleted, `yes` read as normal (a bare `yes` gets `Okay. Text "help"…`) | deletes on `yes` |
10. | ONB-1 | P1 | sign up (web), send `Hi Stash` | held welcome released in order: `Hey <name> 👋 I'm Stash: I'll tell you what you can spend each week, send a recap every Sunday, and answer when you text me.` + `You get 7 days free, no card needed.` | nothing arrives |
11. | ONB-2 | P1 | answer the country question | link `Let's link your bank (read-only: no money ever moves without your OK in your bank):` + url (+ `I'll use…, or reply 2 if you bank in…`) | no link |
12. | ONB-3 | P1 | tap link, approve a sandbox bank | `✅ <bank> approved the link, and I can see N accounts.\nReading your last few months now, give me a moment.` then digest `Here's your last month:` + `Is there something you're saving for?…reply skip.` | digest > 7 lines; no figures |
13. | ONB-4 | P1 | `skip` | budget `you can spend about £X this week, roughly £Y a day.` (UX-4: this is message ~5) then subscriptions question | first value > 5 messages |
14. | ONB-5 | P1 | count messages and taps from "Hi Stash" to the first daily figure | record count (target ≤3 messages) | >5 |
15. | ONB-6 | P1 | out of order: at the link step send `what can I spend today` | UX-2: today `Tap the link above to connect your bank…` | dead end repeated |
16. | ONB-7 | P1 | out of order: at the goal question send `what can I spend today?` | UX-3: record actual (today starts a goal) | starts a goal |
17. | ONB-8 | P1 | link step: `is this safe`, `help`, `I don't want to link my bank`, `skip` | UX-2: record actual | same nudge each time |
18. | ONB-9 | P1 | abandon at the link step 7 days; return with `hi` | new link (link expired → `any text gets a new one`) | old dead link |
19. | ONB-10 | P1 | bank link fails (cancel at the bank, then a wrong consent) | web `That didn't link` + reason + `Try again`/chat gets `That didn't link: <reason>\nHere's a fresh link when you're ready:` | no retry path |
20. | ONB-11 | P1 | BANK_REQUIRED on: no bank, send `what can I spend today` | the link step + `Stash works once your bank is linked. Tap the link I sent, or reply LINK for a new one.\nReply STOP to stop messages, or "delete my data" to remove everything.` for `help` | answers with made-up figures |
21. | LEAVE-T1 | P1 | `stop` | `You're opted out. I won't message you again. Text START to turn me back on.` (STOP_BANK on adds the bank line) | more messages after |
22. | LEAVE-T2 | P1 | after STOP send `hello` / `help` | `hello` silent; `help` → `Stash is switched off for this number. Text START to turn it back on.` | replies to `hello` |
23. | LEAVE-T3 | P1 | `start` | `You're back on. I'll text you again from now.` no backlog | replays old messages |
24. | LEAVE-T4 | P1 | variants: `STOP!!`, `stop pls`, `unsubscribe`, `quit`, `end`, `stop it` | each opts out (one confirmation only, not two) | a variant ignored |
25. | LEAVE-T5 | P1 | `stop sending me daily texts`, `stop the reminders` | NOT STOP (sentence); daily off | opted out |
26. | LEAVE-T6 | P1 | split open, then `stop` then `start` | UX-8: friends' links now `This link isn't working`; record whether STOP warned | links dead with no warning |
27. | LEAVE-T7 | P1 | payment link pending (SEND-3), then `stop it` | UX-6: opted out; pending approval still open | |
28. | LEAVE-T8 | P1 | `delete my data` then `DELETE` | `Done, everything Stash knew about you is deleted.` (+ bank/subscription lines) and nothing more is ever sent | message after delete; record remains |
29. | LEAVE-T9 | P1 | `delete my data`, wait 11 min, `DELETE` | UX-15: not deleted; read as a normal message | deleted late, or no word |
30. | LEAVE-3 | P2 | while paused send `hello?` again | UX-14: today silent; note it | |
31. | LEAVE-9 | P2 | `how do I cancel` | LEAVE-5 reply | |
32. | LEAVE-12 | P2 | `delete my data` then `what can I spend today` | request ended, question answered, no deletion | deletes |
33. | LEAVE-13 | P2 | `my plans got cancelled` | NOT billing; normal routing | billing reply |
34. | LEAVE-14 | P2 | `stop sending me daily texts` | `daily off`-style reply (not an opt-out) | opted out of everything |
35. | ONB-12 | P2 | reminders question: `skip`, `later` | UX-16: today loops | |
36. | ONB-13 | P2 | sign up again with the same number | `You're already set up. Just text me anytime.` | second account |
37. | ONB-14 | P2 | photo during sign-up | `I'll read photos once you're set up. Let's finish that first.` | |
38. | ONB-15 | P2 | unknown number texts `hi` | `Hi, I'm Stash. Sign up here first and I'll be ready for you: <url>` once a day | replies every time |
39. | ONB-16 | P2 | iMessage-only: text before first `Hi Stash` is released | nothing sent before the person texts | message sent unprompted |
40. | ONB-17 | P2 | Canada/US number (+1) with NORTH_AMERICA on | country question lists Canada and US; money shows `$`; `no price there yet` lines | £ shown |
41. | LEAVE-T10 | P2 | delete with a bank linked, provider revoke fails | `I couldn't reach your bank, so please remove Stash in your banking app too.` | claims success |
42. | LEAVE-T11 | P2 | delete with a subscription | `…cancels your subscription…` ask, then `Your subscription is cancelled, so you won't be charged again.` | billing continues |
43. | LEAVE-T12 | P2 | STOP_BANK on: stopped person `REMOVE BANK` | works while stopped | |
44. | LEAVE-T13 | P2 | trial ended (day 8) text anything | pay link `Your free week has ended, so I've stopped your updates. Keep Stash for £…:\n<url>` | free access continues |
45. | LEAVE-T14 | P2 | `cancel` after trial, never paid | `There's nothing to cancel, you haven't subscribed to Stash.` + restart link | |
46. | WAIT-1 | P2 | WAITLIST_MODE on: any text | one holding reply ever, then nothing; `delete my data` still works | repeats |
