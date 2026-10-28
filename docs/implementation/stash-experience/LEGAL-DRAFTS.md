# Legal wording drafts — free-access pilot, 14 days (held back)

**Status: new-accounts Terms paragraphs and the Privacy "Free access" paragraph PUBLISHED on stashai.co.uk 27 Oct 2026 (Vercel dpl_HcEKkpVjzUbY3hCtsCJxG9odmCPk), owner-approved, not yet counsel-reviewed; Terms §4 also gained one sentence saying these accounts have no free tier after free access ends. The allowance variant and the "Price tests" paragraph are NOT published (both switches off).** Original status: DRAFT. These paragraphs were written on 23 Oct 2026 for the pilot cohort (updated the same day for 14 days, started automatically on the first Home visit — DECISIONS D15) and are kept
here, out of `marketing-site/`, so that merging this branch cannot publish them. Before use they need legal review
(RELEASE-HANDOFF R2). Publish them only together with pilot enrollment, and give each page a new "Last updated" date.
The legacy "Free trial" and subscription wording on both pages stays as it is.

## Terms — `marketing-site/terms/index.html`

Insert at the end of section **5. Free trial**, directly before the `6. AI features (Atlas)` heading:

```html
<p><strong>Free access (selected new accounts):</strong> Some new accounts in the United Kingdom may instead receive 14 days of Stash Pro at no cost. This is not a store free trial. It starts automatically the first time you open the App's home screen after creating your account, and the App tells you when it starts and when it ends. It lasts exactly 14 days (336 hours) from that moment, needs no payment details and creates no subscription. When it ends, nothing is charged and nothing renews. Each account can receive this free access once.</p>
<p>During the free access period you can use the personal Pro features available in your country, within the fair-use allowances shown in the App. After it ends, adding or scanning new spending, using Atlas and Solon, and creating new plans, bills and goals require a paid subscription. Without paying you can still view and export your existing records, restore purchases, manage billing, contact support, sign out, delete your account, and record settlement of a shared expense that already exists.</p>
<p>If you choose to subscribe, the price, any introductory price, the billing period and the renewal terms are those shown by the App Store or Google Play when you subscribe. The subscription starts when you buy it; any free days remaining are not added on. We may stop offering free access to new accounts at any time; this does not shorten a free access period that has already started.</p>
```

**If the free weekly allowance is switched on (DECISIONS D26; `access_pilot_config.expired_allowance_enabled`, off by
default)**, replace the second paragraph above with the following, using the configured number (`expired_allowance_per_week`,
default 5) and publish it only together with the switch:

```html
<p>During the free access period you can use the personal Pro features available in your country, within the fair-use allowances shown in the App. After it ends, using Atlas and Solon, scanning or importing spending, adding income, and creating new plans, bills and goals require a paid subscription. Without paying you can still add up to 5 manual expenses each week; the week starts on Monday at 00:00 UK time, and deleting an expense does not give that week's allowance back, except that if you undo an expense within 10 minutes of adding it you get that free expense back. You can also still view and export your existing records, restore purchases, manage billing, contact support, sign out, delete your account, and record settlement of a shared expense that already exists.</p>
```

Points for the reviewer (allowance): the number in the sentence must equal the configured value, so change the page and
the switch together; the 10-minute Undo window is fixed in the database trigger (`release_allowance_slot_on_delete`), so
change the sentence and the trigger together; the allowance applies to the free access cohort only, never to a subscriber; "UK time" is
Europe/London, so the reset moves with the clock changes; no new category of personal data is collected (the weekly
count is derived from the account's own expense records, held in a service-only table that is deleted with the
account); check that the Start notice and membership screens in the App agree with this wording.

Points for the reviewer: section 4 still says payments are processed by Apple only and that the free tier exists;
the pilot cohort has no free tier for new records after its 14 days (DECISIONS D2/D3), unless the weekly allowance
(D26, above) is switched on. The start is automatic
(D15): check that telling the person on the screen that opens, before they use anything, is enough notice of the
end-of-period rule, or whether the Save screen line ("New accounts get 14 days of Stash Pro free") should also
mention it. The price is first shown in the last 3 days (D16); it is always shown by the store before any purchase.

## Privacy — `marketing-site/privacy/index.html`

Insert at the end of section **6. How long do we keep your information?**, directly before the
`7. How do we keep your information safe?` heading:

```html
<p><strong>Free access.</strong> If you receive a free access period, we record when it started and ended. To make sure each person receives it once, we also keep a one-way hash of your email address (not the address itself) for up to 400 days after the period started, including after you delete your account; after that the hash is erased. We rely on our legitimate interest in preventing misuse of the offer.</p>
<p><strong>Price tests.</strong> New accounts offered free access may be placed at random in one of two groups that are offered different prices for the first paid month of the same subscription. We record your group on your account so that you always see the same terms, and we use it to measure which prices work, in aggregate. The price you are charged is always the one the App Store or Google Play shows you before you subscribe.</p>
```

Points for the reviewer: the hash is keyed with a server-side secret (DECISIONS D9), and the 400-day erasure depends
on scheduling `prune_access_pilot_evidence()` (RELEASE-HANDOFF R12). The existing sentence "we will delete or
anonymise your data within 30 days" sits right above this paragraph and needs to read consistently with it.

## Existing accounts (D27; held back, needs review R15)

**Status: on the Terms page (section 5, "Last updated October 28, 2026") from 28 Oct 2026, with the switch on; the app shows a one-time "We've updated our Terms" notice (components/TermsUpdatedNotice.tsx).** For accounts that already exist and are on the free tier (`access_pilot_config.include_existing_accounts`,
off by default; `EXISTING-ACCOUNTS.md`). Publish only together with that switch, and give each page a new "Last updated" date.

### Terms — `marketing-site/terms/index.html`

Insert at the end of section **5. Free trial**, after the "Free access (selected new accounts)" paragraph above:

```html
<p><strong>Free access (existing accounts):</strong> If you already have a Stash account on the free tier, you may receive 14 days of Stash Pro at no cost. This is not a store free trial. It starts automatically the first time you open a version of the App that offers it, and the App shows you the day it ends. When it ends, you can still see, correct, delete and export everything you have recorded, and manage billing and delete your account. Adding or scanning new spending, using Atlas and Solon, and creating new plans, bills and goals will need a Stash Pro subscription. We tell you by email and in the App before this applies to you. Nothing is charged unless you choose to subscribe.</p>
```

If the free weekly allowance is switched on (D26), end the paragraph's fourth sentence with the same allowance wording as the new-accounts paragraph, using the configured number.

Points for the reviewer:

- Section 4 says "Stash AI offers a free tier" and the page has no clause allowing the free tier to change. This paragraph narrows what an existing account gets free; check it is permitted under the Terms as they stand, and under UK consumer law on changes to a service and the fairness of terms, and decide the notice period (the owner's email, then the in-app notice, then 14 days of full Pro before anything is refused: the earliest an existing account can be locked is 14 days after it opened an updated build).
- Whether the owner's email is a service notice or marketing under PECR (free-tier users are not purchasers, so the soft opt-in may not apply), and what the email must carry (sender identity, unsubscribe).
- The in-app notice says "You've been using Stash free. Now every Pro feature is yours too. No card, nothing to pay." and, on its last timeline row, "Pro ends. Nothing is charged. Your records stay. Adding new things needs Pro." Check the wording is enough notice on the screen that opens, before the person uses anything.
- Privacy: no new category of personal data. `access_pilot_members.eligibility` records, as for new accounts, the account's creation time, reported store, platform and app version, plus whether the account was an existing one; the one-way email hash and 400-day retention in the Privacy paragraph above apply unchanged.
