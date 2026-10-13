# HANDOFF — next EAS build (13 Oct 2026)

Active release checkout: `/Users/ammad/Downloads/Projects/STASH_AI-next-eas`, branch
`release/next-eas-2026-10-13`, built on `origin/main` `4b6ba0cf`. Local only: not pushed, no build started.
`.claude/HANDOFF.md` is an old August handoff and is not the release state.

**Build plan:** [`docs/deploy/next-eas-build-plan-2026-10-13.md`](../docs/deploy/next-eas-build-plan-2026-10-13.md)
(version **2.3.4**; build numbers are assigned by EAS autoIncrement; platforms iOS + Android).

In the plan so far:
- Solon conversation improvements — merged as `92a5c295`, queued for next build, not deployed. Needs a
  `gemini-proxy` deploy first, and that bundle must also keep the two deployed-only changes
  (group shared-plan guard, English lock). Details and rollback snapshot are in the plan.

Do not start a build, push, publish an OTA or deploy a function from this handoff alone; each needs the
owner's go and the gates listed in the plan.
