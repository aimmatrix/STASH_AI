# 01 — RevenueCat webhook fail-open (CRITICAL)

**File:** `supabase/functions/revenuecat-webhook/index.ts`

**Problem.** The auth check trusts a possibly-undefined secret:

```ts
const expectedSecret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET'); // UNSET in prod
if (!authHeader || authHeader !== `Bearer ${expectedSecret}`) {
    return new Response('Unauthorized', { status: 401 });
}
```

`REVENUECAT_WEBHOOK_SECRET` is **not set** in the live project (verified via
`supabase secrets list` on `inilmwnucqhxdnznlidt`), so the comparison becomes
`authHeader !== "Bearer undefined"` and `Authorization: Bearer undefined`
authenticates any caller. The body's `app_user_id` is then trusted directly
(no call back to RevenueCat's API), so an attacker can POST
`{event:{type:"INITIAL_PURCHASE", app_user_id:"<any-uuid>"}}` to grant Pro, or
`EXPIRATION` to revoke Pro for any user whose Supabase UUID they know.

## Code fix (fail closed when the secret is missing — mirrors `_shared/cronAuth.ts`)

Replace the `Deno.serve` auth block with:

```ts
Deno.serve(async (req) => {
    const authHeader = req.headers.get('Authorization');
    const expectedSecret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET');

    // Fail CLOSED when the secret is unset — otherwise the comparison reduces to
    // `authHeader !== "Bearer undefined"` and `Authorization: Bearer undefined`
    // authenticates anyone, letting them forge/revoke Pro for any user id.
    if (!expectedSecret) {
        console.error('[revenuecat-webhook] REVENUECAT_WEBHOOK_SECRET not set — rejecting all calls.');
        return new Response('Unauthorized', { status: 401 });
    }

    if (!authHeader || authHeader !== `Bearer ${expectedSecret}`) {
        return new Response('Unauthorized', { status: 401 });
    }
    // ...unchanged below...
```

Optional hardening (recommended): use a constant-time compare instead of `!==`,
and cross-check the event against RevenueCat's REST API before writing `is_pro`,
so a leaked/guessed shared secret alone can't forge entitlement.

## Rollout runbook (order matters — avoids breaking live webhooks)

The forgery hole is closed by **setting the secret**, not by the code change.
The code change only prevents a future regression to the unset state.

1. Pick a strong random secret `S` (e.g. `openssl rand -hex 32`).
2. In the **RevenueCat dashboard** → Integrations → Webhooks, set the
   Authorization header to `Bearer S`. (If a webhook is configured, check
   whether it currently sends any Authorization header — that tells you if it's
   been silently failing or fail-open.)
3. Set the Supabase secret so it matches:
   `supabase secrets set REVENUECAT_WEBHOOK_SECRET=S`
   (Do steps 2 and 3 close together — between them, legit webhooks may 401.)
4. Deploy the guarded function:
   `supabase functions deploy revenuecat-webhook`
5. Verify: replay a RevenueCat test event from the dashboard → expect 200;
   `curl -X POST -H "Authorization: Bearer undefined" <fn-url>` → expect 401.
