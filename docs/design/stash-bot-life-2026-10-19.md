# Stash Bot: a little robot with a life of his own (19 Oct 2026)

Design and build notes for the "life" layer: attention, intentions, routines,
memory of shared moments, and a director that decides what he does. Read with
`docs/design/stash-bot-soul-2026-10-17.md` (his mind and voice) and
`docs/design/PRINCIPLES.md` (the simplicity bar).

## 1. Audit and integration base

| Where | What it is | Status |
|---|---|---|
| `origin/main` 190fd0f4 | Whole Stash Bot stack (#144): pet, soul/mind, widget, Pro wardrobe | Merged |
| `feat/stash-bot-feel` (PR #148) | Personality that forms, daily/weekly goals, Stash Bucks, night dress-up, "Stop!" | Open, newest |
| `STASH_AI-pet-calm` 14a7d70b | Burger eating at the mouth, steady torso (verified 17 Oct) | **Never merged**; ported here as commit f8af8410 |
| `STASH_AI-bot-soul` (PR #138) | Soul layer | Superseded by #144's squash |
| `STASH_AI-stashbot-dock` | Another live session: tab-bar dock with a bot face | Unrelated files; not touched |

**Base chosen:** `feat/stash-bot-feel` (#148). It holds the newest scene,
screen and mind; building on `main` would collide with its 120-line scene diff.
If #148 is rejected, this branch must be rebased onto `main`.

What already existed, and is reused rather than duplicated:

- **Renderer**: `stash-pet/scene.js` (three.js in a WebView, offline bundle,
  flat fallback for builds without RNCWebView). It has an action system
  (`startAction`/`endAction` with cleanup), springs for arms, eye/head gaze,
  bedtime, widget reactions with acknowledgements (`react` → `reactionDone`).
- **Mind**: `supabase/functions/_shared/stashBotMind.ts` + `hooks/useStashBot.ts`:
  personality (soul), feelings, memories, AI lines via `stash-bot-mind`, offline
  fallback lines, call budget (10 s gap, 40/day).
- **Domain truth**: points, stage, battery, ownership come from the server
  (`useStashPet`), goals from `lib/stashPet/goals.ts`, confirmed expenses from
  `lib/expenseLoggedEvents.ts`.

What was missing: a single authority deciding *what he does next*; intentions
that survive interruption; attention that reads as notice → orient → act →
settle; learning visible across visits; event de-duplication; a tone policy;
a replayable (seeded, clocked) engine; a director playground.

## 2. Character bible

**Who he is.** A tiny robot learning how to live, with a surprisingly capable
mind. Baby-like in his body (tentative, physical, occasionally clumsy),
adult in his facts (accurate, plain, brief).

**Signature traits** (recur with variation, so users recognise *their* Stash):

1. **He straightens things.** Hat a little crooked? He fixes it, steps back,
   fixes it again by a millimetre. Tidiness is how he shows care.
2. **His antenna light fascinates him.** He watches it, tries to catch sparks
   that land on it, goes cross-eyed looking up at it.
3. **He checks whether you saw.** After any small success he glances at you,
   then pretends he meant it all along.

**Traits.** Curious (a coin is a ten-second experiment), warm (acknowledges,
never demands), earnest (tiny jobs taken seriously), capable (one useful next
step), playful (games with props already there), resilient (a failed try is
funny, never hostile), distinctive (stable quirks, not new moods every visit).

**Rules of voice.** Speech is seasoning: most reactions are visual. One short
line, specific to the moment. No guilt, no invented loneliness, no shame about
spending, food, debt or body. Never claims a fact the app cannot support. Never
pretends to be conscious or to watch the user outside the app.

**Motion grammar.** Eyes lead, head follows ~150 ms later, body last.
Anticipation before effort (crouch before a hop, glance before a reach).
Props stay in hands through interruptions. Stillness is allowed and common.

**Strongest three signature moments**

1. *Coin balance.* He sets a Stash Buck on his head, arms out, wobbles; it
   slides off, he looks under where it fell, tries again. Success: a held
   breath, a glance at you, a tiny bow. He gets better over days.
2. *Right, where was I?* Tap him mid-balance: he catches the coin, looks at
   you, answers, and later picks the project back up from where he left it.
3. *Antenna spark.* A mote drifts down; his eyes track it; he grabs and
   misses; it lands on his antenna, which glows; he goes cross-eyed with delight.

## 3. Architecture

```
app events (confirmed only)        scene taps / acks
   │ expense:logged, pet sync,       │ tap, did{id,outcome,progress}
   │ purchase ok, goal milestone     │
   ▼                                 ▼
lib/stashBot/life/inbox.ts ─► director.ts ◄─ state.ts (energy, curiosity, tone + hysteresis)
 de-dupe, expire, coalesce    │  single authority     memory.ts (tricks, preferences, milestones,
                              │  eligibility → score    provenance, per-account, reset)
                              │  → seeded weighted pick catalogue.ts (behaviours: cooldowns,
                              ▼  (do-nothing wins often) interrupt rules, reduced-motion twin)
                     bounded commands                 policy.ts (tone, speech budget,
                     {do,id,name,params}/{cancel,id}   decision validation)
                              ▼
                 components/stashPet/StashScene.tsx ─► stash-pet/scene.js "Life mode"
```

- **Pure engine** (`lib/stashBot/life/`): no React Native imports, a seeded
  random source and an injected clock, so every run replays exactly in tests and
  in the playground.
- **One authority**: in life mode the scene stops choosing its own idle
  actions; the director sends at most one behaviour at a time and every command
  is acknowledged (`done`, `interrupted`, `cancelled`, `skipped`). A watchdog
  settles a command whose acknowledgement is lost.
- **No background simulation**: the director ticks only while the scene is
  visible. On resume, transient state decays analytically for the time away.
- **Local first**: taps answer in the scene's own frame (no bridge round trip).
  The AI is never on the critical path; late AI lines are dropped when the user
  has interacted since the request, or the account changed.
- **Money stays server-authoritative**: every behaviour is `cosmetic: true` by
  type. Nothing in this layer spends points, saves expenses or edits budgets.
- **Persistence**: `AsyncStorage` key `stash_bot_life_v1:<userId>`, with the
  owner id stored inside and checked on load. Bounded (tricks, ≤ 24 memories,
  ≤ 200 celebrated ids). Reset from the Stash screen. No new server table, so
  no migration is required for this layer.

## 4. Five more ideas, ranked

| # | Idea | Emotional impact | Complexity | Privacy / cost | When |
|---|---|---|---|---|---|
| 1 | **A visible learning curve**: each trick has a skill level that rises with practice across days; users see the wave go from stiff to smooth | Very high: "he learned that" is the strongest attachment signal | Medium (done for wave and coin balance) | None; local | **Now** |
| 2 | **His own small collection**: things he finds in the app's world (a receipt curl, a spark, a coin he balanced 10 times) kept on a tiny shelf | High: ownership and continuity without spending | Medium | None | Later |
| 3 | **Shared rituals**: if the user often visits at a similar time, he has a small routine ready (coffee in the morning, stretch at lunch), never a reminder | High | Medium | Local time only; no notifications | Later |
| 4 | **"Show me" teaching**: the user drags his arm through a pose once; he practises it and performs it back days later | Very high, but needs a gesture surface that will not fight scrolling | High | None | Later, behind an explicit button |
| 5 | **Quiet companion mode**: while the user scans or reviews, he sits in the corner of the sheet and only blinks | Medium; strongest in reducing friction | Low | None | Next |

Each beats "more animations" because it creates *continuity*: something the
user caused, that he keeps, that changes what he does later.

## 5. Conflicts with the brief (documented, not silently changed)

These are existing product rules owned elsewhere. The life layer does not
rewrite them; each needs a product decision.

1. **Death and the gravestone** (`stash_pet` migration, `useStashBot`): after 7
   days without a log he dies for good and the user loses points, clothes and
   memories. The brief asks for no emotional pressure to keep him alive.
   Proposal: replace death with a deep sleep that a log wakes from, keeping
   everything. Needs a migration and copy change.
2. **Guilt and grudges in the mind** (`stashBotMind.ts`): grudge, sulking,
   "Oh, NOW you remember me?", "You left. I counted every minute.", and an AI
   prompt that tells him he will die. On the phone, the life layer swaps the
   guilt fallback lines for warm ones (character copy, in scope). The server
   prompt and moods need a redeploy of `stash-bot-mind` (not done).
3. **Personality from money handling** (PR #148): "careless with money makes a
   caring mum". Mild, but it ties personality to spending. Proposal: form the
   personality from play only.
4. **Over budget shows him cross** (`moodFromHabits`, `fx('cross')` on open):
   the life layer replaces the on-open stomp with a calm, attentive look. The
   base mood mapping (angry face while over budget) is unchanged and listed
   here for a decision.
5. **Body rounder from eating out** (`habits.ts`): reads as body/food shame.
   Proposal: keep the habit reflections as props (a takeaway bag) rather than
   body size.
6. **"Stop!" after many taps** (PR #148): kept (a boundary, not a reaction to a
   mistake), but softened if a decision on 4 removes hostility generally.

## 6. Handoff (19 Oct 2026, branch `feat/stash-bot-life`, on top of PR #148)

### What is built

| Area | Files | State |
|---|---|---|
| Engine: director, inbox, state, catalogue, memory, policy | `lib/stashBot/life/*` | Built, 32 tests |
| App event adapter (confirmed goal contributions, committed expenses) | `lib/stashBot/lifeEvents.ts`, `hooks/useGoals.tsx` | Built, 4 tests |
| Scene Life mode (16 behaviours, coin prop, spark, gaze, acks) | `stash-pet/scene.js` (+ rebuilt bundles) | Built, 6 protocol tests, visually checked in the playground |
| Bridge | `components/stashPet/StashScene.tsx` | Built (flat fallback skips; reload restores life mode) |
| App hook (one director per account, visible-only ticking) | `hooks/useStashBotLife.ts` | Built, 3 tests |
| Stash screen wiring, calm budget response, one celebration per payout | `app/stash.tsx` | Built; existing screen tests pass |
| AI line safety (stale, invented numbers, guilt) | `hooks/useStashBot.ts` | Built (phone side only) |
| Settings: what it is learning, Chat less, reset | `components/stashBot/LifeSettings.tsx` | Built |
| Strings, 8 languages incl. Arabic, informal register | `constants/i18n/stashBotLifeStrings.ts` | Built, guards pass |
| Burger eating fix from 17 Oct | `stash-pet/scene.js` | Ported (commit f8af8410) |
| Dev playground | `stash-pet/life-check.html`, `scripts/build-stash-bot-life-playground.mjs` | Built |

### The six signature moments

| Moment | Where it is shown | How |
|---|---|---|
| 1. He notices you | Playground reel, app | Greets a first visit; a glance only when reopened within 5 min; a nod after a short break; a wave with a warm line after 3 h; never twice in 20 min |
| 2. He has intentions | Playground reel, app | Coin project; a tap makes him catch the coin and keep it; 7–14 s later "Right. Where was I?" and he carries on from the attempts he made |
| 3. He understands an outcome | Playground reel (fixtures), app (Goals screen contribution) | 25/50/75 % cheers sized to the step, 100 % its own sequence; duplicate deliveries and retries stay quiet; a failed contribution sends nothing |
| 4. He remembers | Playground reel, tests | Wave and coin skills grow a little each day (capped by stage) and change later visits; preferences need repeated evidence over two visits; another account gets a fresh bot |
| 5. He surprises you | Playground reel, app (rare idle, 5 min cooldown) | Antenna spark: tracked, grabbed, missed, lands on his antenna, cross-eyed delight |
| 6. He knows when to be quiet | Playground reel, tests | A form error, purchase, reveal or workout stops routines and holds celebrations until it closes; screen reader triples stillness; Reduce Motion plays face-only versions |

### How to run the demo

```
node scripts/build-stash-pet-scene.mjs            # only after editing stash-pet/scene.js
node scripts/build-stash-bot-life-playground.mjs  # the director for the browser
```

Then start the `stash-bot-life-check` launch configuration (port 8918) and press
**Play the demo reel** (about 70 s, every money event captioned as a fixture).
**Simulate 3 hours idle** gives the long observation. `lifeDev.setup(...)` and
`lifeDev.sheet([...])` in the console step a behaviour on the scene's own clock
for frame review.

### Verification

- Jest: 54 new tests (engine 32, events 4, hook 3, scene protocol 6, i18n 9), plus the
  updated screen test; all Stash tests pass; `tsc` clean; lint clean on
  changed files except one warning that exists on the base branch.
- Full suite: 4 failing suites (store billing strings, TextInput patch, iOS widget
  snapshot) fail identically on the untouched base commit dc41f4ee.
- Playground (Chrome on this Mac, not a phone): tap to changed state is
  synchronous, visible on the next frame in 13–17 ms (one first sample of about
  1 s while the pane was throttled); 120 fps, p95 frame 10.2 ms, 0 frames over
  33 ms with life mode on. 3 simulated hours, three seeds: stillness 22–33,
  each routine 1–4, no loops.
- Visually checked frame by frame: coin fetch, place, wobble, fall, search,
  retry, success, bow, put away; spark; hat check; goal cheer and completion;
  Reduce Motion (no root movement, no bounce).
- **Not done:** no simulator or release-device run of the app build (the
  WebView bridge is tested in Jest only); no production OTA, migration, or edge
  function deploy. A new native dependency is not needed (OTA-compatible with
  builds that have react-native-webview; older builds get the flat fallback,
  where commands are skipped and lines still show).

### Remaining risks and conflicts

- Section 5's conflicts stand (death, grudges and guilt in the server mind,
  personality from money, the angry base mood when over budget, body size).
  The server prompt still asks for drama about dying; the phone now replaces
  such lines with its own.
- The dashboard card (`StashBotWidget`) is not driven by the director yet; it
  keeps its own nudge reactions. The engine supports a quiet `card` placement.
- Scan events (`scan` processing, review, done) are supported by the director,
  but the scan flow does not emit them yet.
- Another session (`STASH_AI-stashbot-dock`) is building a tab-bar dock with a
  bot face; no file overlap, but both touch the bot's presence in the app.
- `react()` in the scene ends a life routine on any tap; repeated poking still
  leads to the existing "Stop!" (PR #148), which the brief would soften.

### Next three improvements

1. Drive the dashboard card from the same director (card placement: events only,
   a nod for a logged expense, the goal cheer when the card is next seen).
2. Emit scan state from the bank-screenshot flow, so he watches a real scan and
   steps back for its review.
3. Decide the section 5 conflicts, then update `stash-bot-mind` (prompt and moods)
   in one reviewed deploy, so the phone and server speak the same calm voice.
