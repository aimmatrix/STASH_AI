---
title: Sub-goals + Group Chat — Design Decisions
date: 2026-05-16
context: Exploration session for Pro feature — sub-goals on existing/shared goals and group chat for shared-goal members.
---

# Sub-goals + Group Chat — Design Decisions

## 1. Sub-goal contribution model: **flexible earmarks**

Parent goal target is the source of truth. Sub-goals are optional planning buckets with their own *advisory* targets that do **not** have to sum to the parent.

- Contributions can be earmarked to a specific sub-goal OR go to the parent unallocated.
- Sub-goals can be added at any time without rebalancing the parent.
- Direct contributions to the parent goal remain a first-class flow.

**Rejected alternative:** "sub-goals must sum to parent." Breaks the add-sub-goal-later requirement, creates awkward UI for direct parent contributions, makes shared-goal reallocation painful.

## 2. Pro gating

| Surface | Pro-gated? | Notes |
|---|---|---|
| Sub-goal creation | ✅ Yes | Only Pro users can create sub-goals. |
| Sub-goal view + contribute (shared goals) | ❌ No | Any member of a shared goal can view and earmark contributions to existing sub-goals. |
| Group chat (shared goals) | ❌ No | All shared-goal members can chat. Chat is the inclusive social loop. |
| Chat journal / scroll-back history | ✅ Yes | Pro users get full message history; non-Pro see recent only (exact threshold TBD). |
| Shared goal creation | ✅ Yes (existing behavior) | One Pro user in the group is enough to unlock the shared goal. |

## 3. Chat content: pure text only

Contributions, joins, sub-goal completions do **not** auto-post into chat as system messages. Chat stays pure free-form text.

**Activity events fire push notifications to other members instead.** No persistent activity stream rendered inside chat.

Tradeoff accepted: the "journal" value-prop is narrower (text-chat archive, not a rich what-happened-and-what-was-said-about-it timeline). Simpler chat infra, no system-message rendering, no archive cost for activity events.

## 4. UX placement (open — needs sketch)

- Chat icon: in the shared-goal header. Tap opens group chat screen.
- Sub-goals: rendered inline under the parent goal's progress bar as a list of named rows with their own mini progress indicators.

## Open / deferred

- Chat infra choice (Supabase Realtime postgres_changes vs Broadcast) — see research question.
- Non-Pro history cutoff (last N messages? last 30 days?) — needs product call.
- Notification deduplication when many small contributions land in a short window.
- Sub-goal completion celebrations — same DebtPaidCelebration treatment, or distinct?
