# AGENTS.md

- If using XcodeBuildMCP, use the installed XcodeBuildMCP skill before calling XcodeBuildMCP tools.

## Production updates

- Before preparing or publishing an OTA, read `docs/deploy/ota-safety.md`.
- Use `npm run ota:prepare` and `npm run ota:publish`; never bypass a failed gate
  with bare `eas update`, local `.env` fallback, or a second export after verification.
- Run `npm run test:release`, review compatibility with the shipped native runtime,
  and test the candidate on a compatible release device before publishing.
- A request to review/fix code alone does not authorize publishing a production OTA.
