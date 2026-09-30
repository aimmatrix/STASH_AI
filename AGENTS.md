# AGENTS.md

- If using XcodeBuildMCP, use the installed XcodeBuildMCP skill before calling XcodeBuildMCP tools.

## UX: one clear next step

- Follow `docs/design/interaction-principles.md` for every new or changed screen, sheet, and modal.
- Give each task one visually dominant primary action with a clear verb and outcome. Never place equally prominent competing actions together.
- Show essential information first. Put optional configuration behind a clearly named disclosure; show context-specific options only when relevant.
- Expense logging leads with scanning bank-app screenshots; manual typing is secondary and remains available offline. Keep the Pro promotion/expiry subscription CTA visible near the top of the dashboard for eligible users.
- Keep selected values, costs, consequences, errors, and account/balance information visible before the user commits. Simplification must not hide information needed for an informed decision.
- Review the default, empty, loading, error, and expanded states, including accessibility and large text. Explain any remaining hierarchy conflicts in the handoff.

## Production updates

- Before preparing or publishing an OTA, read `docs/deploy/ota-safety.md`.
- Use `npm run ota:prepare` and `npm run ota:publish`; never bypass a failed gate
  with bare `eas update`, local `.env` fallback, or a second export after verification.
- Run `npm run test:release`, review compatibility with the shipped native runtime,
  and test the candidate on a compatible release device before publishing.
- A request to review/fix code alone does not authorize publishing a production OTA.
