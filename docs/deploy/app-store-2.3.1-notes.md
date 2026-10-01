# App Store 2.3.1: listing copy and App Review notes (build 142, 2026-09-30)

Paste into App Store Connect, on the version page for 2.3.1
(`appstoreconnect.apple.com/apps/6760971684/distribution/ios/version/inflight`).

Build 141 was submitted on 30 Sep and removed from review the same day, so that
2.3.1 could carry the safe-to-spend/Strategic Audit overhaul, the goal-priority
fix, the two budget fixes and the Atlas "Stop waiting" control. Build 142 comes
from branch `release/2.3.1-all`: `release/2.3.1-b142` (54ff34ff) plus the five
pieces that were finished but unshipped on 30 Sep (web money-check app handoff,
Activity row edit with the review queue removed, overdraft tile tap, username
gate in-tree, invite link fixes) and the two Codex pass-1 fixes (a914b380).

Server state when it was submitted (1 Oct, ~00:30 BST): gemini-proxy v172
deployed from the b142 tree by the owner (booted clean, anon probe = own 401).
cashflow-summary is still v50, held until the owner presses Release, because
its pay-cycle rules change 2.3.0 users' server tile the moment it deploys.
Migration `20260930150000_web_audits` and the `analyze-bank-statement` change
are NOT applied/deployed; the app's "Have a code?" handoff stays dormant until
the web-audit runbook (`docs/deploy/web-audit-2026-09-30.md`) is run.
Plan from 1 Oct (branch `site/web-audit-live`): the function and the site go first,
and the migration is applied only once 2.3.1 is live in the App Store. See the go-live
plan at the top of that runbook.

Submitted build is **143** (bc070f42 + the buildNumber bump): 142 plus the
Codex pass-2 fixes (web-audit claim bounded at 15 s, no Money Scan from a screen
the person has left) and a date-pinned giveaway test. Build 142 exists on EAS
but was never submitted.

**Must fix before the website money check goes live** (Codex pass 3, the loop's
last pass; unreachable until web-audit codes exist): if a split invite and a web
audit are both pending when onboarding finishes, the dashboard's two handoff
effects race; Money Scan can be pushed over the join-split screen after the
split code was already erased, so closing the app from Money Scan loses the
invite. Fix: serialise dashboard handoff destinations and keep each invite code
until its join screen has handled it. Ship it (OTA) before the site step.
(1 Oct: the site goes live first with codes switched off, because the
`web_audits` migration is held. This fix therefore gates the migration, not the site;
see the go-live plan in `docs/deploy/web-audit-2026-09-30.md`.)

**Fix written 1 Oct (not shipped):** branch `fix/dashboard-handoff-race` (66529ec6, on top of
`site/web-audit-live`). JS-only, so it ships by OTA to runtime 2.3.1 once build 143 is live:
- Home hands off one destination per run: split invite, challenge invite, then the web
  audit; it runs on every Home focus, not just mount.
- The dashboard never erases an invite key; the join screens do, when the invite is
  accepted, declined, already joined or unknown to the server.
- Each stored invite is offered once per session per account (a back-out is offered
  again on the next cold start), and the audit then proceeds.
- Audit claim attempts back off per account (30/60/120/240/480/600 s), at most 10 an
  hour against the server's 20; a claim that lands after Home lost focus is refused and
  the pending code kept.
- The challenge invite now also waits for an onboarded real account.
- Gates: tsc 0, eslint 0 errors, full jest 692/692, `package.json`/`app.json` untouched.
  Codex reviewed three passes and every finding but one is fixed.

**Known residual (Codex pass 3, left as is):** if an audit claim finishes while Home is out
of focus, the audit backs off 30 s; if the user returns to Home inside that window and
stays there, it opens on the next Home focus or app launch instead of at once. Nothing is
lost (the code stays pending for its 7 days). A one-shot retry timer at backoff expiry
would close it.

**Before this OTA is published** (docs/deploy/ota-safety.md): `npm run test:release`,
`npm run ota:prepare` from the SAME checkout that will publish, a test on a device running
build 143, then `npm run ota:publish`, then the served-manifest check. Check
`df -h /System/Volumes/Data` first: jest hit ENOSPC once at 99% disk.
Also open: `lib/webAudit` `consumeInFlight` stays latched for the session
during a truly stalled claim (next cold start recovers).

## What's New in This Version

```
Roast Me. Tell Solon how to talk to you: Gentle, Balanced, or Roast Me, where he calls out your spending and doesn't hold back. Switch any time in Profile or in Solon's chat.

Logging is faster: one simple expense form, amount first, "Yesterday" in one tap, and Undo if you slip.

A safe-to-spend number you can trust: it now handles weekend paydays, clock changes and days you didn't log, and one tap shows why it's that number.

Try the Strategic Audit free once, plus a free try of Nearby, Money Scan and a Solon call. And a simpler Stash Pro page.

New daily balance check-in: tell Stash what's in your account and your safe-to-spend stays honest.

Goal priority now means the same thing everywhere, new goals are quicker to set up, and Build from spending keeps the budget you already set.

Tap any transaction in Activity to edit it, and the overdraft tile now opens the account it belongs to. Invite links work even if you open them signed out.

Friends now live on Home, Atlas gives shorter answer-first replies, you can stop waiting on a slow reply, and lots of fixes.
```

## App Review Information: Notes

```
Roast Me is an optional, opt-in comedy style for Solon, the app's spending coach. The default style is Balanced.

Users choose it themselves from a card that says "Brutal. Solon calls you out and insults you. For laughs." They can switch back at any time in Profile > Solon's style, or from the style switch in Solon's chat.

In Roast Me, Solon teases the user about their spending decisions. It uses no profanity or slurs, and nothing sexual. It never comments on appearance, body, health, identity, family, religion or background. It stops at once if the user asks it to stop, and whenever the user mentions money hardship. The financial figures and advice are the same in every style; only the tone changes.

To see it: open Solon (the second assistant in the chat screen), tap the character button under the title, choose Roast Me in "Solon's style", then ask "Should I buy a £180 hoodie?"
```

## Server first: deploy before this build can reach users

Build 142 needs the server side of Roast Me and of the Strategic Audit free try.
Live gemini-proxy v171 has neither (it predates both), and live cashflow-summary
v50 predates the pay-cycle fixes. Deploy `gemini-proxy` and `cashflow-summary`
from the `release/2.3.1-b142` tree (live v171 is strictly older than this branch
in every file, so nothing live-only is lost), then smoke one Atlas chat, one Solon
Roast Me turn, one Pro Strategic Audit, one free audit on a throwaway account,
and a dashboard load. Both STS migrations are already applied (30 Sep).
The older 2.3.0 build is compatible with the new server (it never sends the new
audit fields).

## Before pressing Submit for Review

- **Build:** the version holds build 142, not 141 (removed) or a stale build.
- **App Store Version Release:** *Manually release this version* until the two
  functions above are deployed and smoked; switch to automatic (or press
  Release) only after that.
- **Screenshots:** the 2.3.0 set carries over. Only replace it if the UI in the frames changed.
- **Age rating:** Roast Me has no profanity and no crude or sexual humour, so the existing answers should stand. If the questionnaire asks about "Infrequent/Mild Profanity or Crude Humor", the answer stays None.
