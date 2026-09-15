# Student verification hardening — 14 September 2026

Builds on `docs/deploy/student-atlas-split-fixes-2026-09-13.md`. Nothing in this note is deployed; the code is committed and pushed only.

## What changed and why

The 13 September flow already proved inbox ownership on a `.ac.uk` / `.edu` address, one address per account, expiring each 1 September. Four gaps remained that let a non-student or ex-student keep the price:

1. **Institution was unknown.** A typed university name would add friction without adding proof, so it is not asked for. The server resolves the institution from the email domain (`public.student_institutions`, 2,818 `.ac.uk`/`.edu` domains from the MIT-licensed Hipo list, parent-domain walk so `cs.ucl.ac.uk` resolves to UCL) and shows it back before sending the code. It is stored on the verification row for support and analytics.
2. **No graduation year.** Required now. It must fall between the earliest year a current student can graduate (calendar year, or next year from 1 September) and seven years after. Eligibility never outlives 1 September of that year, and the year can be changed once; a second change returns "contact support". A false year is now an explicit false statement rather than a gap in the flow.
3. **Plus-addressing.** `me+1@uni.ac.uk` and `me+2@uni.ac.uk` reach one inbox but were two distinct addresses. Uniqueness is now on a normalised key (local part with `+tag` removed, lowercased), so one inbox verifies one account. Dots are kept: not every institution runs Google Workspace.
4. **Purchases outside the gate.** The app hides student packages without a live verification, but a store purchase can still arrive (scripted client, or a lapsed student whose subscription keeps renewing at the student price). The RevenueCat webhook now writes a row to `public.student_pricing_flags` with `never_verified` or `verification_expired` for any student-SKU purchase, renewal, product change or uncancellation without a valid verification. Nothing is revoked; the paid period is honoured.

Eligibility rules are unchanged: still `.ac.uk` and `.edu` via `student_email_domains`. The institution table only names domains, it does not widen who qualifies. To accept another country's universities, add its suffix to `student_email_domains` and regenerate the seed with the matching suffix (`scripts/student/build-institutions-seed.mjs`).

## Deploy order

1. Apply `supabase/migrations/20260914200000_student_verification_hardening.sql` (drops and recreates `student_start_challenge` with a fifth argument, so the old edge function build must not stay live afterwards).
2. Deploy `student-verification` and `revenuecat-webhook`:

```bash
supabase functions deploy student-verification --project-ref inilmwnucqhxdnznlidt --no-verify-jwt
```

```bash
supabase functions deploy revenuecat-webhook --project-ref inilmwnucqhxdnznlidt --no-verify-jwt
```

3. Set the two secrets that were still missing on 14 September (the function returns 503 "not available yet" without them):

```bash
supabase secrets set --project-ref inilmwnucqhxdnznlidt STUDENT_OTP_SECRET="$(openssl rand -hex 32)" STUDENT_EMAIL_FROM="Stash <verification@stashai.co.uk>"
```

Use a sender on the Resend-verified domain. `RESEND_API_KEY` is already set.

4. Ship the client (JS only, so an OTA reaches builds 2.2.4+ once `app.json` matches the live store version).

`student_pricing_settings.enabled` stays **false**. The store-side handoff in the 13 September note (time-limited offers that return to full price, offer signing) is still required before enabling discounted checkout.

## Reading the flags

```sql
select f.created_at, f.reason, f.event_type, f.product_id, f.environment, v.email, v.valid_until
from student_pricing_flags f left join student_verifications v on v.user_id = f.user_id
order by f.created_at desc limit 50;
```

`verification_expired` at a September renewal is the case to act on: email the user to re-verify, and if they cannot, the next renewal should move to the standard product.

## Verification

- `node scripts/verification/student-hardening-db.mjs node_modules/@electric-sql/pglite/dist/index.js` — 33 checks: subdomain resolution, year bounds, alias collision, single year change, expiry cap, role denials.
- Jest: `studentVerificationPanel`, `studentGraduationYear`, `paywallLifetime`.
- Not done: a Deno type-check of the two edge functions (no Deno on this machine) and a device run of the panel. Translations for the new panel strings are owed to the next `/i18n-sweep`; the 13 September strings were never translated either.

## Enabling student pricing — readiness check, 15 September 2026

Asked to enable student pricing "when the store offers are ready". They are not, and the flag would not have done what it looks like it does.

**The flag cannot turn student pricing on by itself.** `getCurrentOffering()` in `lib/subscription.ts` only ever *filters student packages out* of an offering that already contains them. It never adds them. So `student_pricing_settings.enabled = true` is a no-op unless the packages are already in the offering the app selects.

**They are not.** Live RevenueCat configuration, read 15 September:

| Offering | Student packages |
|---|---|
| `default` (legacy) | `stash_ai_pro_student_monthly`, `stash_ai_pro_student_annual` |
| `default_redesign` (the current offering) | none |
| `lifetime` | none |
| `default_family` | none |

The app does not read `default`. It takes the `lifetime` offering whenever that has packages, and otherwise the current offering — neither has a student package. The student SKUs are stranded in an offering nothing reads.

**The second problem is the SKU shape.** Both student products are standalone auto-renewing SKUs, not promotional offers on a base product. A standalone cheap SKU renews at its own price indefinitely. The app cannot reprice a live subscription, and removing the product after September does not change an existing subscriber's renewal. A student who verifies once keeps the student price for as long as they let it renew. This is the same handoff item the 13 September note raised; it is still open.

**Gate before enabling:**

```bash
node scripts/student/check-student-pricing-ready.mjs
```

Read-only, no secrets. It mirrors the app's offering selection, fails when the selected offering has no student package, and fails when a student package points at a standalone SKU rather than a base product. It prints the enable statement only when both are satisfied. It currently exits 1.

**To make it ready**, in RevenueCat and App Store Connect:

1. Decide the mechanism. A time-limited introductory or promotional offer on `stash_ai_pro_yearly` is the shape that reverts to full price on its own. Keeping separate student SKUs means accepting a permanent discount, or building offer signing plus a renewal-time downgrade path.
2. Put the resulting student package into the offering the app actually selects, not `default`.
3. Test both a new subscriber and a repeat subscriber in sandbox across the 1 September boundary; store offer eligibility differs between them.
4. Re-run the gate, then apply the statement it prints.

**Unrelated observation, worth a device check.** Because a non-empty `lifetime` offering wins, and that offering holds only monthly and lifetime, a current build may be showing a paywall without the annual plan. Whether it does depends on whether `stash_ai_pro_lifetime` resolves from StoreKit on device, which cannot be checked from here. Worth confirming on a real device, since annual is the intended default.
