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

## Review fix 1 (17 Nov 2026, branch `feat/ahr-memory-voice-fix1`)

What changed after the independent review (tests: `stash-assistant/test/replyStyleFix1.spec.ts`):

1. **Dates.** The guard no longer treats the turn labels ("today 14:37") or the person's notes as dates Stash may state, reads days
   only from the last 8 thread turns, and skips "remember that …" / "what do you remember" talk. A note's day may be said only in its
   own sentence that starts "You told me" / "You said" and does nothing else ("Your next pay is Mon 30 Nov. You told me you get paid on
   the 25th."). The prompt says so; it no longer says "allowedDates or recent".
2. **Names.** "call me Bob" never rewrites a finished text. The name goes in only where code addresses the person (`addressName`):
   smalltalk, the morning text and its templates, the over-yesterday template, and the `name` the model is given.
3. **Preferences are a closed set.** detail (short / normal / detailed), emoji off, callMe (one first name), pence, bullets, tone
   (casual / blunt / formal / gentle), simple. No free-text notes; old ones are dropped when read. A wish outside the set ("always reply
   in French") gets one line saying what Stash can change. The classifier's `style_pref` schema holds only these fields and values.
4. **Notes are default-deny**: no long numbers or number words, contact details, other people's names, or special-category words.
   Kept notes are masked like a turn before a model sees them; an old note that fails the screens now is left out.
5. **Private mode**: notes are left out of the model context (and the "remember that" messages with them); "what do you remember"
   (and the "forget everything" ask) go behind the verify link when notes exist.
6. **No accidental style changes**: bare "too much", "short", "deeper", "the answer", "more info" are gone; while a flow or Stash's
   question is open only a text naming replies / answers / messages / texts / detail / emoji / you is read.
7. **Verse**: three or more short lines must each carry a figure or money word (or be a list under a heading).
8. Help is 7 grouped lines at most; detailed goals no longer repeat; "call me" refuses organisations; "no emojis" reaches proactive
   messages (one place: `transport/outbox.ts recordOutbound`); a failed second bubble never adds the "went wrong" line; no plan offer
   on bubble 1 when the reply ends on its own question; "the second list" only when there are two.

Phone check additions: "remember that I get paid on the 25th" then "when do I get paid?" (the engine's day first; "You told me…" at
most); "call me Bob" then "split £60 dinner with Jay and Sam Jones" (Sam stays Sam); "always reply in French" (one line, nothing kept).
