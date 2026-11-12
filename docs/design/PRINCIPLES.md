# Design principles — STASH

Read this before designing or building any screen, card, sheet, or flow.
The bar is the one Steve Jobs set: **simplicity is the ultimate sophistication.**
We do not know how people use the app. We only know they glance at a screen and
either get it or leave. So every screen must be understood at a glance by
someone who has never seen it, is in a hurry, and is not going to read.

The test for every screen: **could a child use it without being told how?**

## The five rules

1. **Show only what the user needs to decide the next thing.**
   Not everything we know. Not everything the data model has. If a number,
   label, or hint does not change what the user does next, it is not on the
   screen. Status text like "provisional until confirmed" is for us, not them.

2. **One primary action per screen, and it is where the eye lands last.**
   The main button sits at the bottom, under everything the user fills in,
   and it says what happens when tapped ("Save list", not "Continue"). It
   changes with the state: while there are edits it saves; once saved it
   offers the next step. Never two green buttons. Secondary actions are quiet
   text links, and they hide while the primary one is pending.

3. **Tappable things look tappable. Nothing else does.**
   A row that opens something ends in a chevron. A checkbox looks like a
   checkbox. A chip that does nothing is not a chip; delete it. If we have to
   explain that something can be tapped, the design failed.

4. **Say one thing, in the user's words, and only when it helps.**
   Empty states are one line that names the next tap ("No lists yet. Tap
   New list to start one."). Errors name the one thing to fix ("Enter the
   price as a number, like 2.50"), never a checklist of every rule at once.
   A field that is optional is never later refused as required. No jargon:
   "no price yet", not "unpriced"; "what you paid", not "actual total".

5. **Delete before you add. Then delete again.**
   Every field must earn its place with a concrete user need. Defaults do
   the work quietly (a buffer, a category) and stay out of the form.
   Configuration the user did not ask for is a decision we failed to make.
   If removing something is scary, that is usually the thing to remove.

## Unseen states are held to the same bar

Loading, empty, error, offline, first-run, and the eight app languages
(including Arabic, right to left) are part of the design, not an afterthought.
An error screen when nothing is wrong (a missing table shown as "check your
connection") tells users the app is broken. Show an error only for an error,
and make it say what to do.

## Other companies' logos (banks, partners, payment providers)

- **Use the company's real logo file.** Never a coloured tile with an initial,
  a made-up mark, or the name typed in our font. A stand-in looks cheap and
  takes away the trust the logo was there to add. If we cannot get the real
  logo, leave that company out.
- **Keep the logo's own colours and shape.** Logos drawn for white paper sit
  on a white tile; do not recolour, stretch, or crop them.
- **A set of logos is one strip that loops across the screen**, not a grid of
  cards with supporting bullet points. One heading, one line, the strip.
  With reduced motion on, the strip stops and can be swiped by hand.

Worked example: waitlist banks (2026-11-12). Before: a two-column block with
three trust bullets and twelve tiles, each a tinted square holding the bank's
first letter. The owner called it ugly. After: "Link your trusted bank", one
line, and the banks' real logos looping in a single strip.

## How to check a design

Before calling a screen done, put it in front of someone who has not seen it
(or imagine your least patient relative) and ask:

- What is this screen for? They should answer in five words.
- What would you tap first? It should be the thing we want.
- What does that button do? They should be right.
- Is there anything you would not understand? Remove or reword it.

If any answer needs an explanation from us, the screen is not finished.

## Worked example: shopping lists (2026-09-15)

Before: a form with name, shop, budget, buffer %, an essentials chip card
that did nothing, an "Items · {0}/{1}" header, rows with priority · status
lines, a separate quick-add card, "Save & plan with Atlas" above the list,
then four buttons at the bottom, and an item sheet with a five-rule error.

After: name, budget, one summary card, tappable rows with a chevron, one
add box that understands "2 milk", one button at the bottom that says
"Save list" and then "Get prices from Atlas". Fewer things, and each one
obvious.

This file is the reference for the Jobs bar named in `agentic-os/DOCTRINE.md`.
When a build or refine pass touches UI, read it first and hold the work to it.
