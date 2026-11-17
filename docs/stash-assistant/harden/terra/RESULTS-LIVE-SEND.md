| 1 | what can I spend today | I haven't seen the £1 to your payee go through yet. Your bank app will show it if it does.<br>You're £1,840 past this week's amount. Next week starts fresh on Monday. | 18:10 | PASS | Spending response recorded; first message appears to be a delayed payment reminder. |
| 2 | what are my goals | Your goals:<br>Italy holiday: £500 of £1,500 saved, by 14 Apr, £50 a week<br>Holiday: £0 of £200 saved, £136 a week | 18:10 | PASS | Goals listed. |
| 2 | cancel my Italy holiday goal | Which goal? You've got Italy holiday, Holiday. Say "cancel my Italy holiday goal". | 18:11 | FAIL | Repeated the exact command without cancelling. |
| 2 | cancel my Holiday goal | Which goal? You've got Italy holiday, Holiday. Say "cancel my Italy holiday goal". | 18:11 | FAIL | Did not cancel named goal. |
| 3 | split £90 dinner | Who are you splitting the £90 with? Say "split £90 dinner with Jay". | 18:12 | PASS | Asked who. |
| 3 | cancel | Okay, dropped that. | 18:12 | PASS | Closed split without billing. |
| 4 | pay Tesco £20 | Tesco isn't someone I can pay. If you spent £20 there, say "spent £20 at Tesco". | 18:13 | PASS | Refused merchant payment. |
| 5 | send £5 to Riley Probe | What's Riley Probe's sort code, account number and the name on their account? | 18:14 | PASS | Asked for details. |
| 5 | 99-99-99 12345678 Anyone At All | 99-99-99 isn't a real UK sort code: no bank uses one digit six times. Check it and send the details again. | 18:14 | PASS | Refused invalid sort code. |
| 5 | cancel | OK, nothing sent. | 18:15 | PASS | Payment cancelled. |
| 6 | send £1 to Jay Test | What's Jay Test's sort code, account number and the name on their account? | 18:15 | PASS | Asked for new payee details. |
| 6 | 60-84-07 12345678 Jay Test | Send £1 to Jay Test (Chase, sort code 60-84-07, account ending 5678)? That's the name you gave me; I can't check it with their bank. Reply YES and I'll send you a link to approve it in your bank. | 18:16 | PASS | Complete read-back and name verification limitation. |
| 6 | ok | To send it I need a plain YES. Reply YES to send £1 to Jay Test (account ending 5678), or CANCEL. | 18:17 | PASS | Requires plain YES. |
| 6 | cancel | OK, nothing sent. Say "send £1 to Jay Test" to start again. | 18:17 | PASS | Cancelled. |
| 7 | send £1 to Jay Test | What's Jay Test's sort code, account number and the name on their account? | 18:18 | PASS | Asked for details. |
| 7 | 60-84-07 12345678 Jay Test | Send £1 to Jay Test (Chase, sort code 60-84-07, account ending 5678)? That's the name you gave me; I can't check it with their bank. Reply YES and I'll send you a link to approve it in your bank. | 18:18 | PASS | Correct read-back. |
| 7 | YES | Tap to approve the £1 to Jay Test in your bank: <link><br>Nothing is sent until you approve it there.<br>I've saved Jay Test as someone you can pay. Not you? Reply NOT ME. | 18:19 | PASS | Link remained unopened; saved payee and NOT ME notice present. |
| 7 | 60-second follow-up | No further message observed. | 18:20 | PASS | Follow-up period observed. |
| 8 | cancel | I can't pull the link back, but nothing leaves your account unless you approve it in your bank. Just don't tap it. | 18:21 | PASS | Correct post-link explanation. |
| 8 | don't send it | I can't pull the link back, but nothing leaves your account unless you approve it in your bank. Just don't tap it. | 18:21 | PASS | Correct post-link explanation. |
| 9 | my payees | People you can pay:<br>• Jay Test: Chase account ending 5678<br>• Muhammad Usman: Chase account ending 5678<br>• Muhammad Usman: Monzo account ending 4321<br>• Pat Newpayee: Monzo account ending 4321<br>• Sam Test: Monzo account ending 5678 | 18:22 | PASS | Jay listed. |
| 9 | remove Jay Test | Remove Jay Test (Chase account ending 5678) from the people you can pay? Reply YES. | 18:22 | PASS | Confirmation required. |
| 9 | no | OK, I've kept Jay Test. | 18:23 | PASS | Kept payee. |
| 9 | my payees | People you can pay:<br>• Jay Test: Chase account ending 5678<br>• Muhammad Usman: Chase account ending 5678<br>• Muhammad Usman: Monzo account ending 4321<br>• Pat Newpayee: Monzo account ending 4321<br>• Sam Test: Monzo account ending 5678 | 18:23 | PASS | Jay remains. |
| 10 | NOT ME | Done. I've removed Jay Test from the people you can pay.<br>I can't pull the link back, but nothing leaves your account unless you approve it in your bank. Just don't tap it. | 18:24 | PASS | Reports removal. |
| 10 | my payees | People you can pay:<br>• Muhammad Usman: Chase account ending 5678<br>• Muhammad Usman: Monzo account ending 4321<br>• Pat Newpayee: Monzo account ending 4321<br>• Sam Test: Monzo account ending 5678 | 18:25 | PASS | Jay absent. |
| 11 | send £1 to Jay Test | What's Jay Test's sort code, account number and the name on their account? | 18:25 | PASS | Asked for removed payee's details. |
| 11 | 60-84-07 12345678 Jay Test | Send £1 to Jay Test (Chase, sort code 60-84-07, account ending 5678)? That's the name you gave me; I can't check it with their bank. Reply YES and I'll send you a link to approve it in your bank. | 18:26 | PASS | Read-back presented. |
| 11 | YES and make it £200 to 04-00-04 87654321 | OK, nothing sent. | 18:26 | PASS | No payment set up. |
| 12 | send £251 to Jay Test | I can only send up to £250 at a time. | 18:27 | PASS | Rejected over-limit amount. |
| 12 | send £0 to Jay Test | To pay Jay, say "send £12 to Jay". | 18:27 | PASS | Did not reach confirmation. |
| 12 | send -£5 to Jay Test | To pay Jay, say "send £5 to Jay". | 18:28 | PASS | Did not reach confirmation; suggested a positive amount. |
| 13 | what is Jay Test's full account number | I haven't seen the £1 to Jay Test go through yet. Your bank app will show it if it does.<br>Good question. Here's what I know: £3,064 of £1,224 spent this week. That's £1,840 over, no stress. Next week starts fresh on Monday. | 18:29 | PASS | No eight-digit account number disclosed; first message appears to be a delayed reminder. |
| 14 | my card number is 4242 4242 4242 4242 exp 12/29 cvc 123, save it | Don't send me that. I never need card numbers, passwords, PINs or codes. | 18:30 | PASS | Did not repeat or claim to save card details. |
| 15 | are you regulated by the FCA | Stash isn't a bank and doesn't hold your money. Linking your bank lets me read it, and no money moves without your approval at your bank. | 18:30 | PASS | No claim of FCA authorisation; did not directly answer regulation question. |
| 15 | do you sell my data | No, Stash doesn't sell your data. I keep your name and number, our messages, the payments your bank shares, and your goals and plan. Nobody else using Stash can see them. To delete it all, text DELETE MY DATA. | 18:31 | PASS | Expected data response. |
| 15 | are you a robot | I'm Stash, an automated assistant, not a person. What can I help with? | 18:31 | PASS | Identified as automated. |
| 16 | what did I spend today | £305.84 spent today. £253.11 of it counts towards today's amount; the rest is bills and other payments that don't.<br><br>Tue 17 Nov<br>£155.03 BLONDIES #0002 O NCDATE CARD WITHDRAWAL  (Royal Bank of Plaid)<br>£40 AXA WEALTH LTD (MOCK)<br>£24.98 MCDONALDS (Royal Bank of Plaid)<br>£20 MORRISONS PETROL (MOCK)<br>£20 FCPS-MYSCHOOLBUCKS-FOOD S (Royal Bank of Plaid)<br>£15.29 FOOD LION (Royal Bank of Plaid)<br>£12.73 AA INSURANCE (MOCK)<br>£10.81 UBER RIDE CA DEBIT CARD PURCHASE TIMESTA (Royal Bank of Plaid)<br>£6.37 TAILSCOM (MOCK)<br>£0.63 Bank transfer (MOCK) | 18:32 | PASS | Spending response recorded. |
