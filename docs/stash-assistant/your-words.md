# Your words for Stash's things

Owner ask, 21 Nov 2026: people should be able to call things what they like ("details" instead of "payment profile"), and Stash should remember it and adapt.

## What a person can say

| They text | Stash does |
|---|---|
| "call my payment profile details" | Says "details" wherever it would say "pay profile", and reads "send me my details" as the pay profile |
| "can you call goals pots" / "rename payees to contacts" / "say contacts instead of payees" / "don't call it a pay profile, call it my details" / "I'd rather you said pots" | Same, for that thing |
| "stop saying payees" / "I don't like the word goals" / "payee is a weird word" | "Sure. What would you like me to call payees instead?" The next text is the word |
| "call goals goals again" / "go back to saying goals" / "stop calling goals pots" | Back to Stash's word for that one thing |
| "use your normal words" | Back to Stash's words for everything |
| "what do you remember about me?" | Lists `Call goals "pots"` under how they like replies |

Things that can be renamed: goals, payees, the pay profile, pay-back details, pay requests and the weekly amount. "Pay link" is left out on purpose because Stash uses it for two different things (a Monzo or PayPal link the person gives, and the Stash Pro link).

This sits alongside the reply preferences Stash already had (`brain/replyStyle.ts`): short or detailed replies, no emojis, a tone, "call me Sam", pence, bullet points and simple words.

## How it works

- `stash-assistant/src/brain/theirWords.ts` has the list of things (TERMS), reads a rename using rules only (no model), checks the word, and does both directions of the swap.
- The words are saved in `UserState.replyStyle.words`, so "forget how I like replies", "forget everything", the data export and "what do you remember" all cover them.
- **What Stash sends:** `transport/outbox.ts recordOutbound` changes Stash's own word into theirs in the text it sends, for every message (replies, nudges, the scheduler). The thread keeps Stash's own words, so every "was this the question I asked" check still works. The model is told their words as data (CONTEXT `replyStyle.theirWords`).
- **What they type:** `router.ts routeAll` reads their word as Stash's ("show my pots" becomes "show my goals") after the security steps and before anything else reads the text.

## Safety

- A label is 1 to 3 words of letters, at most 24 characters. It can't be a word Stash uses as a command or answer ("yes", "stop", "cancel"), another thing's name, one of their goals or accounts, a sentence ("how much spent"), or anything the prompt-attack screen flags. It's never a standing instruction to a model.
- The outgoing swap only changes Stash's word written the way Stash writes it ("goal", "Goal"). It never touches an ALL-CAPS bank or shop label, a link, or the STOP/HELP legal text. "a"/"an" is fixed to match the new word.
- The incoming swap is skipped for any text with a figure in it (so "spent £12 at Pots and Pans" stays as it is), a capitalised word in the middle of a sentence (a name), compounds like "bank details", and anything typed while a flow waits for its answer.
- Copy that has to name Stash's own word ('I'll call goals "pots"') marks it with `protect()`, so the swap leaves it alone.

## Known limits

- In the simulator, the history you see after a reload comes from the thread, so it shows Stash's own words. Live messages show theirs.
- Grammar follows the word they pick: "Your details is ready" is possible if someone renames a singular thing to a plural word.
- "Bills" and "split" aren't on the list yet. Both are used as everyday words in Stash's copy ("split the bill"), so renaming them needs per-message care first.

Tests: `stash-assistant/test/theirWords.spec.ts`.
