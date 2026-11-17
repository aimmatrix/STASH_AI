# Human replies: memory, reply preferences and voice (test note, 17 Nov 2026)

Branch `feat/ahr-memory-voice` (one of three parallel parts of the "human replies" push; the others own understanding and transport).
Nothing here is deployed. All of it is in `stash-assistant/`.

## What to try on a phone (demo switches on)

1. Ask "what's coming out this week?", then "can you go more in detail". Expect the same list again with more (the next bill after
   this week, what is set aside), then one line: "I'll keep going into detail like this. Say "shorter replies" to change it back."
2. The next day, ask "how am I doing?" or "what's my biggest bill?". Expect a longer answer without asking again.
3. "keep it short", then "what can I spend today?": one line.
4. "call me Sam", then "hi": "Hi Sam …". "no emojis": no emoji anywhere after.
5. "remember that I get paid on the 25th"; the next day "when do I get paid?": the 25th is mentioned (the bank's payday too).
6. "what did we talk about yesterday?": a list of what you asked that day (or "We didn't talk yesterday. On Thu 19 Nov…").
7. "what do you remember about me": a list of what Stash keeps, then "How you like replies:" as a second list.
8. "normal replies again" / "forget how I like replies" / "forget that I get paid on the 25th".
9. "can you help me with something?": the answer and "What is it?" arrive as two messages.
10. "remember that I have asthma": declined in one kind line. "remember my card is 4111 …": declined.

## Limits

| Length (their wish) | Prompt asks for | Guard: characters / sentences / words |
|---|---|---|
| short | one line | 300 / 3 / 40 (the old fixed rule) |
| normal (default) | up to about 60 words | 600 / 6 / 70 |
| detailed | up to about 140 words | 1000 / 12 / 150 |

An afford answer stays short at the default length. Every figure, date, meaning, link, advice and leak check is unchanged at every length.

## Measured (17 Nov 2026, xAI grok-4.20-0309-non-reasoning)

- Reply prompt on a 30-message, two-day chat: 11,926 -> 16,086 characters (about 2,980 -> 4,020 tokens); the thread went from 8 to 30 turns.
- `npm run eval:replies`: guard passed 7 of 8 before and 7 of 8 after (the one refusal each time is the model working out its own figure).
- 20 open questions through the real router: 6 guard refusals before, 3 after.
