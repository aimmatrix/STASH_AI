# Legal wording drafts — seven-day access pilot (held back)

**Status: DRAFT, not on any page.** These paragraphs were written on 23 Oct 2026 for the pilot cohort and are kept
here, out of `marketing-site/`, so that merging this branch cannot publish them. Before use they need legal review
(RELEASE-HANDOFF R2). Publish them only together with pilot enrollment, and give each page a new "Last updated" date.
The legacy "Free trial" and subscription wording on both pages stays as it is.

## Terms — `marketing-site/terms/index.html`

Insert at the end of section **5. Free trial**, directly before the `6. AI features (Atlas)` heading:

```html
<p><strong>Seven-day free access (selected new accounts):</strong> Some new accounts in the United Kingdom may instead be offered seven days of Stash Pro at no cost. This is not a store free trial. You start it yourself in the App; it lasts exactly 7 days (168 hours) from the moment it starts, needs no payment details and creates no subscription. When it ends, nothing is charged and nothing renews. Each account can receive this free access once.</p>
<p>During the free access period you can use the personal Pro features available in your country, within the fair-use allowances shown in the App. After it ends, adding or scanning new spending, using Atlas and Solon, and creating new plans, bills and goals require a paid subscription. Without paying you can still view and export your existing records, restore purchases, manage billing, contact support, sign out, delete your account, and record settlement of a shared expense that already exists.</p>
<p>If you choose to subscribe, the price, any introductory price, the billing period and the renewal terms are those shown by the App Store or Google Play when you subscribe. The subscription starts when you buy it; any free days remaining are not added on. We may stop offering free access to new accounts at any time; this does not shorten a free access period that has already started.</p>
```

Points for the reviewer: section 4 still says payments are processed by Apple only and that the free tier exists;
the pilot cohort has no free tier for new records after its week (DECISIONS D2/D3).

## Privacy — `marketing-site/privacy/index.html`

Insert at the end of section **6. How long do we keep your information?**, directly before the
`7. How do we keep your information safe?` heading:

```html
<p><strong>Seven-day free access.</strong> If you start a seven-day free access period, we record when it started and ended. To make sure each person receives it once, we also keep a one-way hash of your email address (not the address itself) for up to 400 days after the period started, including after you delete your account; after that the hash is erased. We rely on our legitimate interest in preventing misuse of the offer.</p>
<p><strong>Price tests.</strong> New accounts offered free access may be placed at random in one of two groups that are offered different prices for the first paid month of the same subscription. We record your group on your account so that you always see the same terms, and we use it to measure which prices work, in aggregate. The price you are charged is always the one the App Store or Google Play shows you before you subscribe.</p>
```

Points for the reviewer: the hash is keyed with a server-side secret (DECISIONS D9), and the 400-day erasure depends
on scheduling `prune_access_pilot_evidence()` (RELEASE-HANDOFF R12). The existing sentence "we will delete or
anonymise your data within 30 days" sits right above this paragraph and needs to read consistently with it.
