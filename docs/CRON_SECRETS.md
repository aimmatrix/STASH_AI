# Cron authentication

Current source uses a database master and a derived bearer per endpoint. This supersedes the old per-function environment-secret rollout. See [the 8 September audit](reviews/release-audit-2026-09-08.md) for deployment status: the stricter verifier still needs deploying to every consumer.

The source of truth is `public.system_config_secrets`, row `name = 'cron_master'`. SQL `public.cron_bearer('<deployed function name>')` returns the complete Authorization value, including `Bearer `. It derives HMAC-SHA256 over the function name. `_shared/cronAuth.ts` reads that same database master, caches it for 60 seconds, and verifies the endpoint-specific derived token.

```sql
headers := jsonb_build_object(
  'Content-Type', 'application/json',
  'Authorization', public.cron_bearer('promo-expiry')
)
```

Do not prepend `Bearer ` again, extract credentials from cron commands, or send the raw master. The updated verifier rejects raw masters and legacy environment secrets, even during a database outage. Before deploying it, confirm all scheduled and operational callers use the derived bearer for their actual endpoint.

Rotation stays inside the database:

```sql
update public.system_config_secrets
set value = encode(extensions.gen_random_bytes(32), 'hex')
where name = 'cron_master';
```

Allow up to 60 seconds for verifier caches to refresh. Verify actual HTTP responses, not just successful cron enqueues:

```sql
select status_code, count(*), max(created)
from net._http_response
group by 1 order by 2 desc;
```

Signed email links are a separate use of credentials. Win-back now uses `LIFECYCLE_UNSUB_SECRET` when configured, otherwise the database master, with domain-separated expiring tokens. Rotating the signing key invalidates outstanding links. Existing lifecycle-unsubscribe code still has its own legacy fallback: do not delete that environment value without migrating unsubscribe signing/verification and accounting for already-sent links.
