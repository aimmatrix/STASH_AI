# PRIVACY POLICY

Last updated March 12, 2026

This Privacy Notice for Stash AI ('we', 'us', or 'our') describes how and why we might access, collect, store, use, and/or share ('process') your personal information when you use our services ('Services'), including when you:

- Download and use our mobile application (Stash AI)
- Engage with us in other related ways, including support or feedback

**Questions or concerns?** Contact us at support@astraai.co.uk.

---

## SUMMARY OF KEY POINTS

**What personal information do we process?** We collect your email address, name, and the financial data you manually enter into the app — such as transactions, budgets, savings pots, and goals.

**Do we process sensitive personal information?** Yes — we process financial data that you voluntarily enter, plus (if you choose to link a bank account) read-only banking data we receive from your bank through TrueLayer, a UK FCA-regulated Open Banking provider. This includes balances, transactions, credit-card limits and statement information for accounts you explicitly authorise. We never see or store your online-banking credentials. All subscription payments to Stash AI are handled by RevenueCat and Apple In-App Purchases.

**Do we collect information from third parties?** Yes, with your explicit consent: if you link a bank account, we receive read-only account data from your bank via TrueLayer. We do not purchase or obtain data from marketing partners or data brokers. We receive crash and performance data via Sentry to keep the app stable.

**How do we process your information?** We use your data to provide the app's features, generate AI-powered insights, send notifications, and keep your account secure.

**Who do we share your data with?** We share data only with the essential service providers that power the app: Supabase (database and authentication), RevenueCat (subscription management), Apple (in-app purchases), Google Cloud AI / Gemini (AI insights), Sentry (crash reporting), and PostHog (analytics).

**How do we keep your data safe?** We use bank-grade encryption, biometric authentication (Face ID / Touch ID), and secure cloud infrastructure via Supabase.

**What are your rights?** Under UK GDPR, you have the right to access, correct, or delete your data at any time. Contact us at support@astraai.co.uk.

---

## TABLE OF CONTENTS

1. What Information Do We Collect?
2. How Do We Process Your Information?
3. What Legal Bases Do We Rely On?
4. When and With Whom Do We Share Your Information?
5. Do We Offer AI-Based Products?
6. How Long Do We Keep Your Information?
7. How Do We Keep Your Information Safe?
8. What Are Your Privacy Rights?
9. Do We Make Updates to This Notice?
10. How Can You Contact Us?
11. How Can You Review, Update, or Delete Your Data?

---

## 1. WHAT INFORMATION DO WE COLLECT?

**Personal information you provide to us:**

We collect personal information that you voluntarily provide when you register for and use the app. This includes:

- Email address
- Name
- Financial data you manually enter — including transactions, spending categories, budget limits, savings pots, and financial goals
- Subscription and bill information you add or that is detected from your own transaction history
- Payday and income details you configure

**Linked Bank Account Data (optional Pro feature):**

If you choose to connect a bank account or credit card via TrueLayer (an FCA-regulated Open Banking provider), TrueLayer obtains your explicit consent through your bank's secure authentication flow, then provides Stash AI with read-only access to:

- Institution and account / card identifiers and metadata
- Current and available balances, agreed overdraft, credit limit
- Transaction history (up to 90 days on initial connect, then ongoing)
- For credit cards: statement balance, last statement date, minimum payment, payment due date

We store daily snapshots of your account balances so you can see your net worth and utilization change over time. We never receive or store your online-banking username, password, or PIN. The OAuth tokens that let our edge functions refresh your data are encrypted at rest (AES-GCM, key held only in Supabase Edge Function environment variables). You can disconnect any linked bank at any time from Profile → Connected Accounts; past transactions stay in the app for your records but no new ones will sync.

**Payment Data:**
If you subscribe to Stash AI Premium, payment is processed through Apple In-App Purchases, managed by RevenueCat. We do not store your card number or bank details. All payment data is handled by Apple in accordance with their privacy policy: https://www.apple.com/legal/privacy/.

**Device and App Permissions:**

- **Calendar access** — used to track your payday cycle and upcoming bills. You can revoke this in your device settings at any time.
- **Push notifications** — used to alert you about budget limits, upcoming bills, and payday reminders. You can turn these off in your device settings at any time.
- **Face ID / Touch ID** — used for biometric login to keep your account secure. Biometric data is processed entirely on your device and never sent to our servers.

**Crash and Performance Data:**
We use Sentry to automatically collect anonymised crash reports and error logs to help us fix bugs and improve app stability. This data does not include your financial information.

---

## 2. HOW DO WE PROCESS YOUR INFORMATION?

We process your personal information for the following reasons:

- **Account management** — to create and maintain your account and keep it secure
- **App functionality** — to power your dashboard, budgets, transactions, savings pots, goals, subscription tracker, and payday calendar
- **AI insights** — to analyse your spending patterns and generate personalised financial insights via our AI assistant, Atlas
- **Notifications** — to send you relevant alerts about your finances (budget alerts, payday reminders, upcoming bills)
- **Payments** — to process your subscription via Apple In-App Purchases and RevenueCat
- **Crash reporting** — to identify and fix bugs using anonymised diagnostic data via Sentry
- **Legal compliance** — to meet our obligations under applicable law

---

## 3. WHAT LEGAL BASES DO WE RELY ON?

Under UK GDPR, we rely on the following legal bases:

- **Performance of a Contract** — processing your data is necessary to provide the app's features as agreed when you create an account
- **Consent** — for push notifications and optional features; you may withdraw consent at any time
- **Legitimate Interests** — for crash reporting and app improvement, where our interests do not override your rights
- **Legal Obligations** — where required by applicable law

---

## 4. WHEN AND WITH WHOM DO WE SHARE YOUR INFORMATION?

We do not sell your personal data. We share data only with the following essential service providers:

| Provider | Purpose | Privacy Policy |
|---|---|---|
| Supabase | Database, authentication, and secure data storage | https://supabase.com/privacy |
| TrueLayer | UK FCA-regulated Open Banking — read-only access to balances, transactions and credit-card data from accounts you explicitly link, plus payment initiation for Split Bill / shared-goal payouts | https://truelayer.com/privacy/ |
| RevenueCat | Subscription management and entitlement verification | https://www.revenuecat.com/privacy |
| Apple | In-app purchase payment processing | https://www.apple.com/legal/privacy/ |
| Google Cloud AI (Gemini) | Powers the Atlas AI assistant and spending insights | https://policies.google.com/privacy |
| Sentry | Anonymised crash reporting and error tracking | https://sentry.io/privacy/ |
| Expo / EAS | Push notification delivery and OTA update infrastructure | https://expo.dev/privacy |
| PostHog | Product analytics and feature usage tracking | https://posthog.com/privacy |

We may also share your information if required by law or in connection with a business transfer (e.g. merger or acquisition), in which case we will notify you in advance where possible.

---

## 5. DO WE OFFER AI-BASED PRODUCTS?

Yes. Stash AI includes Atlas, an AI-powered financial assistant. Atlas uses Google Cloud AI (Gemini) to analyse your spending patterns and generate personalised insights and recommendations.

When you use Atlas, your financial data (such as transaction history and budget information) is sent to Google Cloud AI for processing. This is done securely and in accordance with our agreement with Google. We do not use your data to train AI models. You must not input sensitive personal information unrelated to your finances (such as health or identity data) into the Atlas chat.

---

## 6. HOW LONG DO WE KEEP YOUR INFORMATION?

We retain your personal information for as long as your account is active. If you delete your account, we will delete or anonymise your data within 30 days, except where we are required by law to retain it longer (for example, for tax or fraud prevention purposes).

---

## 7. HOW DO WE KEEP YOUR INFORMATION SAFE?

We protect your data using:

- End-to-end encryption for data in transit (TLS)
- Encrypted data storage via Supabase
- Biometric authentication (Face ID / Touch ID) on your device
- Row-level security policies ensuring users can only access their own data
- Automated crash monitoring via Sentry to quickly identify and resolve vulnerabilities

No system is 100% secure. While we take every reasonable precaution, we cannot guarantee absolute security against all threats.

---

## 8. WHAT ARE YOUR PRIVACY RIGHTS?

Under UK GDPR, you have the right to:

- **Access** — request a copy of the personal data we hold about you
- **Rectification** — ask us to correct inaccurate data
- **Erasure** — ask us to delete your data ('right to be forgotten')
- **Restriction** — ask us to limit how we use your data
- **Data portability** — receive your data in a portable format
- **Object** — object to processing based on legitimate interests
- **Withdraw consent** — where processing is based on consent, you may withdraw it at any time

To exercise any of these rights, contact us at support@astraai.co.uk.

If you believe we are processing your data unlawfully, you have the right to complain to the **Information Commissioner's Office (ICO)**: https://ico.org.uk.

**Account deletion:** You can delete your account at any time from within the app settings. Upon deletion, your data will be removed from our active systems within 30 days.

---

## 9. DO WE MAKE UPDATES TO THIS NOTICE?

Yes. We may update this Privacy Notice from time to time to reflect changes in the law or our practices. The 'Last updated' date at the top will always reflect the most recent version. We will notify you of significant changes via the app or by email.

---

## 10. HOW CAN YOU CONTACT US?

**Stash AI**
Email: support@astraai.co.uk
United Kingdom

---

## 11. HOW CAN YOU REVIEW, UPDATE, OR DELETE YOUR DATA?

You can review and update your account information at any time from within the app. To request full data deletion or a copy of your data, email us at support@astraai.co.uk and we will respond within 30 days in accordance with UK GDPR.
