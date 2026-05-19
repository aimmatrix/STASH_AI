# Open Research Questions

## Q1: Chat infra for goal group chat — Supabase Realtime `postgres_changes` vs `Broadcast`

**Date raised:** 2026-05-16
**For phase:** Sub-goals + Group Chat for Goals
**Decision needed by:** before chat spec is finalized

### Context

Group chats are scoped to a shared goal. Expected size: 2–10 members per chat. Need real-time delivery, persistent history (Pro can scroll back full archive, non-Pro sees recent window), and RLS so members only see their own goals' chats.

### Specific questions

1. **Persistence model:**
   - `postgres_changes`: messages are rows in a `goal_chat_messages` table; subscribers receive INSERT events. Persistence is free (it's just a Postgres table) and RLS enforces access. Latency is acceptable for chat but slightly higher than Broadcast.
   - `Broadcast`: ephemeral channel events, no built-in persistence. Lower latency, but we'd need to write to a table separately for the Pro journal. Two paths means more failure modes.

2. **RLS feasibility:**
   - Can `postgres_changes` enforce RLS such that a user only receives events for goals they're a member of?
   - For `Broadcast`, channel auth is per-channel — does that scale cleanly to "one channel per shared goal" with member-set churn (people leaving/joining)?

3. **Cost model:**
   - For 2–10 member chats with bursty activity (likely <100 messages/day per goal), which is cheaper — postgres replication slot usage or Broadcast message volume?

4. **Existing project precedent:**
   - The app already uses Supabase Realtime elsewhere (check `lib/` and `hooks/` for existing usage) — what pattern is already established? Reuse > new.

### Recommended next step

30-second research pass against Supabase docs + scan codebase for existing Realtime usage. Then a short ADR (architecture decision record) in `.planning/notes/`.
