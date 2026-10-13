# HANDOFF — next EAS build (13 Oct 2026)

Active release checkout: `/Users/ammad/Downloads/Projects/STASH_AI-next-eas`, branch
`release/next-eas-2026-10-13`, built on `origin/main` `4b6ba0cf`. Local only: not pushed, no build started.
`.claude/HANDOFF.md` is an old August handoff and is not the release state.

**Build plan:** [`docs/deploy/next-eas-build-plan-2026-10-13.md`](../docs/deploy/next-eas-build-plan-2026-10-13.md)
(version **2.3.4**; build numbers are assigned by EAS autoIncrement; platforms iOS + Android).

In the plan so far (branch HEAD `6217d2c5`, local only):
- Solon conversation improvements — merged as `92a5c295`, queued for next build, not deployed.
- `fix/solon-voice-language` (Shifu speaking Chinese) — merged as `59db5ac7`; its server half is already live.
- `origin/main` PR #105 (finger follows the server's swearing state) — merged as `6217d2c5`.
- Needs a `gemini-proxy` deploy first, and that bundle must also keep the deployed-only group shared-plan
  guard (`feat/group-goal-plan`, not in 2.3.4). The voice-language change alters the evaluated Solon prompt
  for English users, so the quality evidence needs revalidation. Details and rollback snapshot are in the plan.

Do not start a build, push, publish an OTA or deploy a function from this handoff alone; each needs the
owner's go and the gates listed in the plan.
