## notify-goal-contribution NOT redeployed

The D-21 change (include sub-goal name in push body when contribution has `sub_goal_id`)
is written to `supabase/functions/notify-goal-contribution/index.ts` but Supabase MCP
`deploy_edge_function` returned `InternalServerErrorException` on three attempts
(with and without shared deps, with inlined helpers).

The existing v10 deployment is still active and FUNCTIONS CORRECTLY for sub-goal-less
contributions. Earmarked contributions will currently push "Sarah added £50 to the
group goal!" instead of "Sarah added £50 to Activities".

To finish: deploy via Supabase CLI from project root:
    npx supabase functions deploy notify-goal-contribution --project-ref inilmwnucqhxdnznlidt

The CLI handles `_shared/auth.ts` correctly via its own import map resolution.
