# Phase 28: follow-ups and conversation memory (run 10)

Switch: `CONVO_TOPIC_ENABLED`. Builder: Opus. Reviewer: fresh Opus.
Commits: e7684d27 (build), 957e189e and 225d7b81 (review rounds 1-2), c2039fd2 (final review fix 3).

- 28.1 kept subject (`UserState.topic`, `brain/topicTurn.ts`): 30 min live, 24 h by name, then deleted; closed by never mind, a new subject, STOP, forget everything, delete my data.
- 28.2 replies read against the subject: cost, when (calendar-day helpers, DST probed), corrections; deterministic afford answer; one goal offer; Stash asks the missing thing itself; no-model line instead of the "Did you mean" menu.
- 28.3 model context: topic block after the cached prefix, figures with meanings, thread window 6 h / 8 messages, proactive messages left out.
- 28.4 wider follow-ups; 28.5 `test/conversationTopic.spec.ts` (75 tests), Dubai conversations in `scripts/eval-replies.ts` (not run live), CONVERSATION-USE-CASES.md.
- The owner's case: "about £1000" after the cost question was "I haven't counted £1,000 as spending"; now the trip's cost.

Review: round 1 CHANGES (a live subject swallowed spends, goals, splits and balance questions), round 2 CHANGES (the fix logged "about £1000 for flights and hotel" as spending), round 3 PASS.
Final review fix 3 (from the combined journeys): a receipt question opened mid-subject swallowed "about £1000" and offered "Log £1,000 you spent"; now the subject is filled and the receipt question asked again.
Accepted: right after the cost question, "£20 lunch" (no spending word) is read as the trip's cost; nothing logged, the reply shows it.
