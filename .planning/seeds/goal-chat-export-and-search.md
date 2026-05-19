---
title: Goal chat — export, search, and AI summarization
trigger_condition: After goal completion, or when a goal chat accumulates 100+ messages, Pro users will want to (a) export the journal as PDF/markdown, (b) search across long chat histories, and (c) get an AI-generated summary of the goal's story ("how we planned our Spain trip").
planted_date: 2026-05-16
---

# Goal chat — export, search, and AI summarization

## The seed

Once group goal chats start accumulating real history (especially for long-running goals like a 12-month trip fund or wedding savings), the value of the "stored journal" goes from "scroll back" to "rediscover and share." That's a richer Pro upsell than just history access.

## Why not now

- Out of scope for the initial sub-goals + chat phase. Ship the foundation first.
- Search and AI summarization need actual user chat data to validate (no point optimizing search across messages that don't exist yet).
- Export format depends on what users actually do with the data — wait for signal.

## Trigger conditions to revisit

- **Time-based:** 3 months after sub-goals + chat phase ships.
- **Usage-based:** First shared goal completes with 100+ chat messages.
- **Signal-based:** Pro users explicitly request export or search (support tickets, churn-survey responses).

## Possible scope when activated

1. **Export to PDF or markdown:** "Trip to Spain — Our Story." Includes chat transcript, contribution timeline, sub-goal breakdown, and a hero stat block. Shareable artifact.
2. **Full-text search inside a goal's chat:** Find that one message where someone mentioned the Airbnb link.
3. **AI summary on goal completion:** Gemini-generated narrative of how the group planned and saved. Lands as the first message of a completion celebration screen.
4. **Cross-goal journal view:** Pro user's lifetime "Stash story" across all completed goals.

## Risks / things to think about later

- PII in chat exports — friend X said something they regret, now it's in a PDF forever. Need delete-message support before export ships.
- AI summarization cost — long chats hit token limits; need chunked summarization or a smaller model.
- Search index cost in Supabase (pgvector? Postgres FTS?) — depends on volume.
