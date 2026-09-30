# Stash AI: UK real-money wallet provider review

Research date: 28 September 2026. Decision brief, not an approved financial programme or implementation specification.

## Recommendation

Qualify Paynetics first and Modulr alongside it for an adult, UK-resident, GBP-only consumer wallet pilot. Keep Mangopay as a third enquiry. Obtain written use-case acceptance and an all-in pilot quote before selecting or integrating a provider. None has confirmed Stash's eligibility; public product capability is not underwriting approval.

The user reports approximately 350 downloads, prioritises the UK, wants pot money available to withdraw whenever users choose, and has a provider budget below £250 per month before transaction fees. Downloads are not verified wallet customers or monthly active users. Setup budget, active-user count, expected balances and payment volumes remain unknown.

No production provider was verified as both accepting this exact use case and fitting that monthly budget. The practical recommendation is to seek a negotiated startup pilot, not commit to integration on the assumption that the budget will work.

The proposed arrangement is a regulated partner holding/issuing the customer balance, with Stash supplying the app experience and operating under the partner-approved contractual and regulatory model. Do not receive customer wallet funds into Stash's ordinary operating bank account. If an EMI agent arrangement is required, the principal applies for agent registration; the precise role must be agreed before launch. [FCA guidance](https://handbook.fca.org.uk/handbook/perg3a/perg3as4?timeline=true).

## Provider comparison

| Provider | Evidence of product fit | Eligibility and commercial status | Decision |
| --- | --- | --- | --- |
| Paynetics | Documents UK consumer payment accounts, APIs/SDKs and Faster Payments; programme documentation includes consumer GBP balances and UK account details. | No suitable public fixed-price startup tariff established in this review. Requires an approved programme and risk review. Stash's acceptance, minimum spend and precise payment flows are unconfirmed. | First qualification enquiry; strongest explicit consumer-product documentation among the primary candidates reviewed. |
| Modulr | API-issued accounts, UK account details, pay-ins and payouts; custom partner packages. | Consumer budgeting, retained balances and bill-repayment flows need explicit acceptance and custom pricing. Its small-business payroll/AP tariffs are not evidence of a consumer-wallet price or permission. | Parallel quote and qualification enquiry. |
| Mangopay | Wallet infrastructure includes wallet transfers and retained balances. Financial services and money transfer appear in restricted categories requiring additional review. | Custom quotes; no public fixed tiers/free plan. Do not assume a marketplace integration approves personal money storage or P2P reimbursements. | Third enquiry if primary candidates are unavailable or too expensive. |
| Griffin | Bank platform offering accounts, payments and onboarding. | Published platform starting setup fee £15,000; monthly package minimum £3,500. Eligibility criteria apply. | Expensive benchmark at current scale; reconsider with funding or a negotiated pilot. |

Sources: [Paynetics integration](https://www.documentation.paynetics.digital/docs/api-integration-2), [Paynetics programmes](https://www.documentation.paynetics.digital/docs/programs), [Paynetics payment capabilities](https://www.paynetics.digital/embedded-finance-2/), [Modulr accounts](https://www.modulrfinance.com/product/account-services), [Modulr custom pricing](https://www.modulrfinance.com/pricing-custom), [Modulr business pricing and permitted usage](https://www.modulrfinance.com/pricing-for-business), [Mangopay pricing](https://mangopay.com/pricing), [Mangopay restrictions](https://mangopay.com/prohibited-businesses), [Griffin pricing](https://griffin.com/pricing).

No published minimum-download qualification rule was identified in the reviewed material. That does not establish that a provider has no minimum commercial requirements. Modulr explicitly requires incorporation and appropriate registrations/supervisory status and says meeting its minimum criteria does not guarantee service. Stash's existing terms suggest incorporation; its regulatory arrangement remains unresolved. [Modulr eligibility criteria](https://www.modulrfinance.com/eligibility-criteria).

## Proposed first product

1. A verified adult user activates a GBP wallet and accepts the partner's account terms.
2. They add money by bank transfer to provider-issued customer account details. Add Open Banking initiation if the chosen programme supports it economically.
3. Settled funds appear in the wallet; pending funds remain visibly pending.
4. Moving £20 into a pot allocates £20 of the same user's existing money. Goals work the same way. A pot allocation does not create additional money.
5. A soft lock requires an explicit unlock action, with no maturity date, penalty or interest promise in this initial proposal.
6. A verified Stash user can repay another user through a provider-confirmed transfer if approved. External payers can pay into the recipient's wallet only if third-party inbound transfers are approved; this must be explicit because some programmes restrict funding to the account holder.
7. The recipient keeps the money in their wallet, allocates it to a pot/goal, or withdraws it to a verified bank account.

Faster Payments is the target for UK funding and withdrawals. Pay.UK says funds between direct participants are usually available almost immediately but can take up to two hours. This is a scheme description, not Stash's service guarantee; provider processing, checks and exceptions may add delay. [Pay.UK](https://www.wearepay.uk/what-we-do/payment-systems/faster-payment-system/how-faster-payments-work/).

Initial scope recommendation: personal pots/goals, GBP, adults, bank transfers and no issued cards. Shared goals require an explicit decision about who owns contributions and who may withdraw them; do not treat them as joint accounts by default.

E-money balances use safeguarding rather than FSCS deposit protection. Customer copy must identify the provider and explain the actual protection. [FCA explanation](https://www.fca.org.uk/consumers/using-payment-service-providers). A future interest-bearing bank savings product is a separate decision.

## Existing app implications

- `lib/wallet.ts` works with Supabase manual/legacy wallet balances and pot transfer RPCs. Existing recorded balances must never become redeemable money through migration or relabelling.
- `lib/potLock.ts` supports unlockable pot locks. Real-money withdrawal permissions and balance reservations must be enforced on the server.
- `lib/splitBill.ts` and `supabase/functions/_shared/splitLedger.ts` support proof/confirmation settlement and tracking balance changes. Screenshots, OCR and “I've paid” must never credit a redeemable wallet. Only authenticated provider-confirmed money movement can do that.
- A split bill paid directly to someone's external bank must stay an external settlement. It cannot also increase their in-app real balance.
- Keep tracking balances and real available/pending/reserved money separate. Implement a server-controlled double-entry ledger using integer pence, idempotent requests, authenticated provider events, reconciliation, failed/reversed payment handling, and reservation against concurrent withdrawals.
- Existing terms identify Stash AI Ltd, England and Wales company number 17428170, and permit users aged 13+. They describe a tracking tool. This review has not independently verified company registration. A proposed 18+ wallet requires its own eligibility gate, provider-approved disclosures, account terms, complaints process and appropriate retention/deletion handling.
- Provider reviews can include security testing and strong authentication assessments. Paynetics explicitly documents these alongside UK Consumer Duty review. Confirm the scope and cost for an account-only integration. [Paynetics onboarding requirements](https://www.documentation.paynetics.digital/docs/risk-and-monitoring-onboarding-phase).

No app changes, live accounts, deployments or provider messages were made for this review.

## Commercial decision

### Chrome verification of signup routes

- **Paynetics:** its [authentication guide](https://developers.paynetics.digital/docs/authentication) says Paynetics supplies the API key and secret, and requests a public PGP key for exchange. Its [onboarding guide](https://developers.paynetics.digital/docs/onboarding) says the customer profile and mandatory fields are configured around an initial agreement. Public documentation is available, but a self-service partner signup was not established.
- **Modulr:** the [sandbox guide](https://modulr.readme.io/docs/gaining-use-of-the-api) describes registration with a default Direct Customer configuration, API/admin credentials and £50,000 in fictitious funds. Managing multiple customers requires Partner configuration enabled by Modulr. The linked signup page rendered blank in this Chrome session. A default sandbox does not demonstrate production consumer-wallet approval.
- **Mangopay:** its [onboarding guide](https://docs.mangopay.com/onboarding) specifies Sales alignment on scope/pricing before a Sales Manager initiates Dashboard access by email. Compliance review and contract signature precede production setup. The login screen is therefore not a self-service route for a new prospective partner. The existing enquiry form contains saved Astra AI company details and language about pooled escrow; those need review against the actual Stash AI Ltd, personal-wallet proposal before any submission. No form was submitted.
- **Griffin:** the [registration page](https://app.griffin.com/register) explicitly offers sandbox access without a credit card, including simulated account opening and payments. It says to contact the team for live access. This is the clearest self-service testing route reviewed, but the published production pricing remains outside the user's budget. No registration or terms acceptance was performed.

Compare setup, minimum monthly spend, per-open/per-active account fees, identity checks, inbound/outbound/internal transfers, Open Banking initiation, support, required audits, reserves, fraud reimbursement allocation, VAT treatment, contract duration and exit/export costs.

Model 50, 100 and 350 active wallets separately. These are scenarios, not forecasts. For illustration, a £500 fixed monthly fee costs £10 per active wallet at 50 users, before variable costs. Griffin's published £3,500 minimum alone equals £10 per month even if all 350 downloads became active wallets; setup and additional costs remain.

If an affordable pilot cannot be agreed, retain tracking pots and external split-bill payments while building demand. That fallback does not deliver real custody and must not be presented as doing so.

## Provider enquiry draft — not sent

Subject: UK consumer wallet pilot for Stash AI Ltd — eligibility and pricing

Hello,

We operate Stash AI, a UK personal-finance app with approximately 350 downloads. We are evaluating a small UK/GBP consumer wallet pilot, initially for verified adult UK residents.

We want users to fund an account, retain a balance, allocate their own money to budgeting pots and personal goals, receive personal split-bill reimbursements, and withdraw to their bank whenever they choose. Pot locks would be user-reversible. We initially seek an account-only API integration into our existing app, without interest, credit or issued cards.

Our recurring provider budget is below £250 per month before transaction fees. Please indicate whether a pilot at this level is possible and quote any one-off setup and mandatory audit costs separately.

Can you confirm whether you would consider our company at this stage and approve this specific consumer use case? In particular, please confirm retained balances, consumer-to-consumer transfers and payments from external third-party payers, rather than only own-name top-ups or merchant payments.

Please provide:

1. Any minimum scale, funding, revenue, balance or payment-volume requirements, and whether a limited pilot is available.
2. Setup costs, minimum monthly commitment, contract term and fees for accounts, KYC, incoming/outgoing/internal payments and optional Open Banking funding.
3. The regulated entity and proposed relationship with Stash, including any agent registration and our ongoing compliance, fraud, reimbursement and customer-support responsibilities.
4. Typical and exceptional funding/withdrawal times, weekend availability, holds, limits and restrictions on withdrawing to verified bank accounts.
5. Required security/SCA assessments, external audit costs, reserves, programme approval steps and expected timeline.
6. Customer-fund protection, account ownership, reconciliation tools, failure/return events and customer exit arrangements.

Please distinguish sandbox access from eligibility for production approval. We can provide incorporation documents, ownership information, a demo, and realistic active-user and transaction forecasts for assessment.

Thank you,
Stash AI Ltd
