# Stash Bot: a soul, memories and a gravestone (2026-10-17)

Branch `feat/stash-bot-soul`, cut from `feat/stash-pet-calm-redesign` (the newest pet branch).
Screenshots from the simulator demo are in `stash-bot-soul-2026-10-17/`.

## What people see

- The pet is called **Stash Bot** everywhere (screen, Profile row, all 8 languages).
- **Every Stash Bot is different.** A random seed picks one of 10 voices (drama queen, little gremlin,
  posh butler, moody teen, ray of sunshine, sweet nan, influencer, detective, robot cat, tiny
  philosopher), one of 28 quirks, a catchphrase, a love and a hate, and sass / moodiness / cuteness /
  drama levels.
- **It reacts in its own voice.** A speech bubble at the top of Today shows its last line, its
  personality and mood, and 5 love hearts. The bot babbles and flaps its mouth when it speaks, then does
  a move (wave, dance, stomp, flex…).
- **It remembers how it's treated.** Logging, goals, good weeks, gifts, dressing up and the gym make it
  love you; poking it 6+ times in a row, waking it at night and letting the battery drain build a grudge
  that fades slowly (slower for a sassy bot). "What Stash Bot remembers" lists its memories.
- **Death is final.** After 7 days without a log it fades in a puff and a 3D gravestone rises (name,
  dates, epitaph, flowers, a candle, its coin), with its haloed ghost floating above (tap it for a
  raspberry). The panel shows its epitaph, last words, what it remembered, and what is gone for good.
  **Start a new Stash Bot** (always confirmed) wipes points, growth, every bought item, workout progress,
  the look, the personality and the memories. Only granted pieces nobody can buy (the founder set) stay.
- Warnings say it plainly: "At 7 days Stash Bot dies for good", "Log today or Stash Bot dies tomorrow".
- Older app builds without 3D draw a flat gravestone and ghost (`StashFlat`).

## How it thinks

| Piece | File |
|---|---|
| Soul from seed, feelings rules, memories, prompts, reply parsing, fallback lines (shared, pure) | `supabase/functions/_shared/stashBotMind.ts` |
| Server: one row per life, final stats, start-over wipe | `supabase/migrations/20261017150000_stash_bot_soul.sql` (+ `scripts/audit/stash-bot-soul-smoke.mjs`, 22 checks) |
| AI words (Gemini, then OpenAI if `OPENAI_API_KEY` is set, then a translated fallback) | `supabase/functions/stash-bot-mind/index.ts` |
| Phone: event queue, when to call, cache, gravestone | `hooks/useStashBot.ts`, `lib/stashBot/api.ts`, `lib/stashBot/words.ts` |
| Copy in 8 languages | `constants/i18n/stashBotStrings.ts` |
| 3D gravestone, ghost, talking | `stash-pet/scene.js`, section "Gravestone" |

- Feelings follow fixed rules on both the phone (instant, offline) and the server (truth); the AI never
  sets feelings, it only writes the line, picks a move and may add one memory.
- Calls happen only for something worth a reaction (a log, a gift, a poke spree, a night wake-up, a battery
  warning, growing up, coming back after 3+ hours). Pats and dressing up wait for the next call. At most one
  call per 10 s and 40 a day on the phone; the server limits 8 a minute and 80 a day per user. Offline
  events are sent with the next call.
- The prompt forbids teasing about the user's body, looks, health, family or money troubles, swearing and
  financial advice; replies are length-capped and links stripped.

## Shipping (none of this is done)

1. Apply the pet migrations by NAME in order, then `stash_bot_soul` (never `supabase db push`).
2. Deploy `stash-bot-mind` (new function; it does not touch `gemini-proxy`). It reuses `GEMINI_API_KEY`.
3. 3D still needs the new native build the pet already needs; OTA-only builds show the flat gravestone.
4. Until the function is live the bot still has its personality and memories, kept on the phone, and
   speaks its own translated lines.
