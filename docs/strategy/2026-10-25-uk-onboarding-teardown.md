# UK money-app onboarding and first-session teardown (25 Oct 2026)

Produced by a Sonnet research agent for the 14-day free Pro + onboarding vNext build (branch feat/stash-experience-onboarding). Public pages, store listings and public web bundles only; no accounts were created. OBSERVED = seen on 25 Oct 2026; INFERRED = derived from names, code or secondary sources. Not legal advice.

## Competitors

### Emma (UK)

- [OBSERVED] Bank link is the gate. Help article: you need at least one linked account 'to get started'; read-only Open Banking; 90-day consent then auto-disconnect. A second help article (page dated 18/07/2024, so older) says: if your bank is not supported 'you will not be able to use the app'. No manual-only route is documented. The Basic plan allows 2 bank logins.
- [INFERRED from screen and flag names in Emma's public web-app bundle, our 20 Oct teardown; order not established] Long, profiled onboarding: EmailVerification, PhoneVerification, Attribution, then ProfilingQuestions with AnnualGrossIncome, EmploymentStatus, MaritalStatus, Dependents, RentOrOwn, SavingFrequency, PaydayConcern, FinancialFeeling, MoneyManagementStyle and ResonanceSelection screens. Some are followed by 'PositiveReinforcement' interstitials. Then CustomizingExperienceLoading, ChooseBankIntro, AskAnotherBankAccount, ProcessAutoSetUpBudget and SetupBudgetReady. By my count that is 10+ screens before the first budget. Flags: onboarding_emma_profiling_questions, ab_onboarding_setup.
- [OBSERVED strings in the same bundle] Aha = a budget with zero typing: 'We've set up a budget based on your past spending. You can track your spending or edit your limits.' While accounts connect: 'Connecting your accounts may take a little while. Want us to send a push notification when everything is ready?' (push asked at a real waiting moment). There is also a DummyAccount* import path (INFERRED to be an offline or no-bank account route).
- [INFERRED names plus OBSERVED copy] Paywall sits inside onboarding: OnboardingHowFreeTrialWorksScreen, OnboardingPremiumFreeWelcomeScreen, ReverseTrialIntro/Ended, StarterPlan. Copy: 'Your free trial starts today.' and 'Get reminded that your free trial is about to end'. The plans page says '7-day free trial, cancel anytime' on paid plans (card-backed per our earlier teardown; referral raises it to 30 days).
- [OBSERVED, help article updated 28/04/2026] 'Emma Quests' guide new users through key features; progress is opened from the profile icon top-left of the Feed tab. This is a checklist-style activation device, not a single card.
- [OBSERVED, App Store GB v6.3.4 of 12 Oct 2026, 4.66 from 27,032 ratings] At least nine screenshot captions: 'Trusted by 3 million people', credit score, 'Find and cancel unwanted subscriptions', 'Save automatically as you spend', 'Know what you have left to spend', 'Stay ahead of upcoming payments', invest from £1, net worth, and last 'Connect your accounts with confidence' (Open Banking). None shows onboarding; the last one sells trust in the bank link.
- [OBSERVED] Prices: Basic free; Plus £4.99 / £41.99 yr; Pro £9.99 / £83.99; Ultimate £14.99 (store IAP list). Copy tone is friendly and mascot-led ('Get started for free!', a bear emoji in help articles).
- [OBSERVED, low weight] A Trustpilot reviewer in search snippets complains of an £83.99 charge a week after signing up. This is the surprise-charge risk of card-backed trials.

Sources: https://help.emma-app.com/en-us/article/why-do-i-need-to-connect-a-bank-account-to-emma-5t0dgm/; https://help.emma-app.com/en/article/can-i-still-use-emma-if-i-dont-have-a-bank-account-t6yva9/; https://help.emma-app.com/en/article/emma-quests-1jfgk5x/; https://help.emma-app.com/en/article/is-the-emma-app-free-1nycww3/; https://emma-app.com/plans/emma-basic/; https://apps.apple.com/gb/app/emma-budget-planner-tracker/id1270062373; https://itunes.apple.com/search?term=emma+budget+planner&country=gb&entity=software; /Users/ammad/Downloads/Projects/STASH_AI-main/docs/research/emma-teardown-2026-10-20/screens-and-routes.md; /Users/ammad/Downloads/Projects/STASH_AI-main/docs/research/emma-teardown-2026-10-20/in-app-copy-by-theme.md; https://ch.trustpilot.com/review/emma-app.com

### Cleo (UK relaunch June 2026)

- [OBSERVED, UK help article 'How do I set up a budget', 9 Dec 2025] 'Setting up your budget only takes 2 minutes. You'll need to sign up, log in and connect your bank first.' Bank link is required; no manual path is documented.
- [OBSERVED, same article] After connecting, the budget needs three 'Next steps': Add income (pick your latest paycheques) -> Confirm bills -> Set spending limit (own figure, or one suggested from recent spending). Cleo says that doing them 'will unlock your left to spend and left per day amounts'. So even with a bank feed, the headline daily number sits behind 3 more steps and about 2 minutes.
- [OBSERVED, App Store GB v3.84.0 of 22 Oct 2026, 4.52 from 3,278 ratings] About eight captions: 'Everything your bank can't do' (Forbes), 'Join thousands of Cleo users', 'Access up to £300* early', 'Get roasted for bad money habits'. The 'How does Cleo help?' caption shows a 3-step promise: Connect your bank account -> Cleo analyses your spending -> Cleo roasts your bad money habits. Also 'A smarter budgeting app' (comparison table) and 'Your data: on lock'. The aha sold is a roast within seconds of connecting, not a budget.
- [OBSERVED, UK help 18 Jun 2026] Live in the UK: chat, budget, roast, voice, Cleo Pro, Early Income, personalised spending roadmap. Not yet: Plus/Builder, credit scores, savings, Money IQ, Cleo Card. The product is deliberately narrow.
- [OBSERVED, help 24 Jul 2026] Cleo Pro £12.99/month, monthly only. 14-day cooling-off with full refund; 7-day grace on a failed payment; no free trial documented. Early Income £50-£300 with a £0.99 fee (not FCA regulated).
- [OBSERVED, web.meetcleo.com/uk] Landing copy: 'Re-United Kingdom, and it feels so good.', 'Money talks, Cleo talks back.', 'No more bank-speak.', 'Get Cleo for free now.' Sassy personality is the product. No onboarding steps are shown on the site.
- [INFERRED, flag names from the Android bundle in our 20 Oct teardown] budget_onboarding_order, bank_connect_screen_redesign, better_login_ux, two_factor_mandatory_onboarding_checkbox, AUTO_DEFINE_MAIN_ACCOUNT. Cleo is testing the order of its budget onboarding. Per Cleo engineering (our teardown), background agents profile the user while accounts connect so the first chat opens with one specific observation.

Sources: https://intercom-help.meetcleo.com/en/articles/12984131-how-do-i-set-up-a-budget-and-how-does-it-work-uk; https://intercom-help.meetcleo.com/en/articles/12992410-what-s-available-for-cleo-customers-in-the-uk; https://intercom-help.meetcleo.com/en/articles/15377584-what-is-cleo-pro; https://intercom-help.meetcleo.com/en/collections/17206859-uk-faqs; https://web.meetcleo.com/uk; https://apps.apple.com/gb/app/cleo-ai-manage-your-money/id1447274646; /Users/ammad/Downloads/Projects/STASH_AI-main/docs/strategy/2026-10-20-competitor-teardown-cleo.md

### Snoop (UK, Vanquis-owned)

- [OBSERVED] Setup is 'under 3 minutes' (snoop.app, repeated twice): enter a few personal details, then link at least one bank or credit card via Open Banking (Vanquis help page). Bank link is required; the site says Snoop never sees your bank login.
- [OBSERVED, App Store listing text] After connecting you confirm which bills are paid from the connected accounts and confirm income. Snoop then builds a timeline of bills against your balance and warns if a bill may not be covered. The aha is 'will I have enough after bills', plus a 'personalised budget in two taps'.
- [OBSERVED, App Store GB v11.5.0 of 30 Sep 2026, 4.63 from 7,315 ratings] Nine captions: 'Join 250,000+ customers. Save £1,500/year', 'All your money in one place', 'Grow your savings', 'Credit Score', 'Budget in just two taps', 'Track Progress month on month', 'Save Money when you switch services', 'Bill Warnings: Never get caught out', 'Money-saving ideas personalised'. Its first caption is social proof plus a £ outcome.
- [From our 20 Oct review analysis of 500 UK reviews, OBSERVED then] Reviewers complain of intrusive onboarding: full name, phone, address and date of birth before seeing anything. v11.5.0 has a 1-star bug where the Continue button sits behind the numeric keypad. No 'mark bill as paid' and bills accuracy are the top complaints.
- [OBSERVED] Plus £5.99/month or £47.99/year on snoop.app; the plus page mentions no free trial. The store IAP list is inconsistent (£3.99 promo, £4.99/£31.99 in description, £39.99, £47.99), which is a known price-confusion complaint.
- [From earlier teardown] Activation device: a £2,000 prize draw for completing three steps (savings goal, budget, Bill Protector).
- [OBSERVED] Tone is friendly and casual with a robot mascot and FCA/'bank-level security' reassurance. No AI assistant.

Sources: https://www.snoop.app/; https://www.snoop.app/plus; https://www.vanquis.com/help/snoop/snoop-features/how-do-i-get-snoop/; https://apps.apple.com/gb/app/budget-planner-l-snoop-money/id1495077102; /Users/ammad/Downloads/Projects/STASH_AI-main/docs/strategy/2026-10-20-competitor-teardown-snoop.md

### Plum (UK savings and investing)

- [OBSERVED, Plum help 'How do I sign up'] Seven steps, all before any value: download -> open and tap sign-up -> mobile number plus one-time code -> email -> first and last name, date of birth, full home address with postcode -> link bank via Open Banking (needs your banking app) -> done. No ID document is requested at this point.
- [OBSERVED, Plum help 'What happens after I sign up'] A Direct Debit mandate is set up on the linked account and the bank must approve it, which 'can take up to 4 working days' before Plum can start setting money aside. Plum then reviews balance and transaction history (read-only) and you switch on Automations. The first money movement can be days away, so time-to-first-value is long.
- [OBSERVED, App Store GB v3.94.0 of 19 Oct 2026, 4.68 from 70,952 ratings] Captions: Lifetime ISA bonus, 'Invest in 3,000 global stocks and funds', 'Get all your pensions together', 'Get on track with a Plum Plan: Hey Jack, what are we building towards?' with four goal tiles (Dream holiday / Everyday savings / New home / Retirement), and 'Downloaded by 2m+ people'. This is goal-first personalisation using the user's first name.
- Not a budgeting rival. It matters here as the clearest UK example of heavy identity data before value, and of a goal-tile question done in one tap. Bank link is required.

Sources: https://help.withplum.com/en/articles/8286838-how-do-i-sign-up; https://help.withplum.com/en/articles/8529991-what-happens-after-i-sign-up; https://apps.apple.com/gb/app/plum-smart-saving-investing/id1456139507

### Chip (UK savings)

- [OBSERVED, Chip help] Bank connection uses TrueLayer. Go to Profile, pick your bank and debit card, and complete the bank's own portal. Only personal current accounts tied to your Chip debit card can be linked, and banks not on the supported list cannot be linked.
- [THIRD-PARTY, Finder review, undated and possibly outdated] Sign-up asks for name, date of birth and address (identity check), then a current-account debit card, then Open Banking, with a £1.01 validation charge refunded in about 3 days. Autosaves run about every 4 days (Money to the Masses).
- [OBSERVED, App Store GB v5.24.0 of 22 Oct 2026, 4.66 from 39,465 ratings] Captions: pension that knows when you want to retire; smarter home for your ISA allowance; 'Win prizes just for saving'; 'Autosaves that do the work for you'; FSCS protection up to £120k. The aha is an autosave rule plus a prize draw.
- Savings product, not budgeting. Bank link and identity checks are mandatory. Calm, premium tone.

Sources: https://help.getchip.uk/help-article/connecting-your-bank-account-to-chip; https://help.getchip.uk/help-article/having-trouble-linking-your-bank-account-to-chip; https://www.finder.com/uk/digital-banking/chip-app-review; https://apps.apple.com/gb/app/chip-savings-and-investments/id1141297472

### Monzo (UK bank: Trends, Targets, Pots)

- [OBSERVED via Monzo help, from search snippets; the direct help URLs returned 404 for me] Opening an account is a 6-step flow: get ID ready -> download app -> personal details -> confirm identity (photo of ID plus a short selfie video) -> choose an account -> activate card. 'Less than 10 minutes', card in a couple of days. It is the heaviest sign-up in the set, but it creates a real bank account.
- [OBSERVED via help and community snippets] Budgeting arrives only after you bank with Monzo. Trends tab: Spending, Balance (estimate of what you have left to spend after upcoming payments) and Targets (one overall monthly target plus category targets; you choose accounts, categories and the month start day). Graphs and time periods are free for all customers. Suggested targets from past behaviour, connected external accounts and custom categories are Plus/Premium.
- [OBSERVED, App Store GB v8.6.0 of 22 Oct 2026, 4.86 from 364,714 ratings] I captured five captions (joint accounts, security tools, save and invest, Flex credit card, pay abroad). None is about budgeting, so budgeting is not what Monzo sells at first contact.
- Bank link: n/a (it is the bank). Tone is conversational and low-pressure ('tap and try').

Sources: https://monzo.com/en-es/help/getting-started/help-open-account; https://monzo.com/help/budgeting-overdrafts-savings/targets-in-trends-web; https://community.monzo.com/t/introducing-trends-the-future-of-money-management-with-monzo/141761; https://apps.apple.com/gb/app/monzo-bank-mobile-banking/id1052238659

### Moneyhub (UK) - consumer app closed

- [OBSERVED via search snippets quoting Moneyhub's end-of-service page and FinTech Futures; the announcement URL returned 404 for me] The direct-to-consumer app was shut: announced Feb 2025, new sign-ups stopped, remaining accounts closed on the target date of 14 Aug 2026. Users could export CSV first. Moneyhub is now B2B only.
- [OBSERVED, emma-app.com footer 'Resources'] Emma runs an 'Emma vs Moneyhub' page, so Emma is already harvesting the switchers.
- Implication: there is no live Moneyhub onboarding to benchmark. The UK paid-budgeting slot is open, and former users hold CSV exports (STASH would need CSV import to use that; not verified).

Sources: https://moneytothemasses.com/news/best-moneyhub-alternatives; https://fintechfutures.com/job-cuts-new-hires/exclusive-moneyhub-shutters-d2c-business-lays-off-around-30-of-uk-workforce; https://emma-app.com/

### Copilot Money (US benchmark)

- [OBSERVED 25 Oct 2026, public web-app bundle https://app.copilot.money/assets/index-814HNxQD.js and its onboarding-* chunks; read in-page, not executed beyond page load] Step order in code: security (2FA, only if MFA on) -> accounts -> notifications (disabled in code) -> transactions explainer -> subscription (only if not already a member) -> review -> survey -> experience (mobile only: 'Try our iPhone app'). A CP_EXPERIMENT_ONBOARDING_ACCOUNT_EMPTY_STATE experiment exists. Sign-up (email or Apple) comes before all of it.
- [OBSERVED strings] Accounts step: 'Link accounts: Securely give Copilot read-only access...'. Skipping is allowed, with a dialog: 'Skip adding accounts? Copilot works best when it can automatically track your credit cards and bank accounts.' [Skip for now].
- [OBSERVED strings] The paywall comes after connecting accounts and before the budget review: 'Today, your free trial begins.', 'Get notified 7 days before your trial ends.', 'Cancel your subscription anytime.', with a referral-code entry and a payment-method form. Copy: 'You'll have a day to add a payment method and start your free trial. After that, new data won't sync.' So skipping costs data sync after 1 day. Trial length is not in the bundle or help (third-party sites say 30 days; unverified).
- [OBSERVED strings] The 'Review' step is the budget moment: 'Based on your current spending habits, here are a few categories we're suggesting', 'Drag the line to adjust your initial budgets. This is how much you typically spend in each category.', and a check of subscriptions and bills ('Make sure all of your upcoming recurring expenses this month are listed here'). Aha = a budget drafted from history, then confirmed by the user.
- [OBSERVED strings] Survey step: 'How did you hear about us?' with Instagram or Facebook / Friend or Family / Podcast or Radio / Google or Bing / 'ChatGPT, Claude, Gemini, etc.' / Article or Blog / Billboard or Subway Ad.
- [OBSERVED, help] The quick-start guide describes 3 parts: connect accounts, start trial, first budget. Copilot Intelligence starts suggesting after you review at least 30 transactions. After onboarding it points you to the Categories tab and the Dashboard 'To Review' list.
- [OBSERVED, App Store US v8.6.0, 4.75 from 30,708 ratings; copilot.money] Tone is polished and calm: 'Your money, beautifully organized.'; a daily 'spending line' with figures like '$125 under'.

Sources: https://app.copilot.money/login; https://app.copilot.money/assets/index-814HNxQD.js; https://help.copilot.money/en/articles/11157550-quick-start-guide; https://www.copilot.money/; https://apps.apple.com/us/app/copilot-track-budget-money/id1447330651

### Monarch (US benchmark)

- [OBSERVED 25 Oct 2026, live page] The sign-up page at app.monarch.com/signup/onboarding-welcome shows Continue with Apple / Continue with Google / OR / 'Your email address' [Sign up with email], a 'Forbes - Best Mint Replacement' badge and a testimonial ('I tried YNAB, I tried Mint, I use Monarch'). The account is created before anything else; the route name implies an onboarding series after it (INFERRED).
- [OBSERVED, help 'Getting Started', last updated 2 Jul 2026] The Basics: Connect your accounts -> Review your categories -> Create a budget -> Set a goal -> Make it yours. 'You don't have to do everything at once.' Step 1 is 'the most important step', and a partial connection is fine. A manual add-account fallback exists. Plaid, Finicity and MX are used. An optional AI Assistant offers help.
- [From earlier teardown] 7-day trial with a card required; $99.99/yr or $14.99/mo; a financial-goals questionnaire ('Monarch Method'); a 'how did you hear about us' question; cancel-save and trial-extension modals (INFERRED from Android operation names).
- [OBSERVED via help-centre search snippet, medium confidence] After the first connection a checklist of setup tasks appears.
- [OBSERVED, App Store US v2.0.123, 4.89 from 115,369 ratings] Premium, professional tone. The product is paid-only, which is why it can afford a card-first trial.

Sources: https://app.monarch.com/signup/onboarding-welcome; https://help.monarch.com/hc/en-us/articles/360048393272-Getting-Started-Guide; https://apps.apple.com/us/app/monarch-budget-track-money/id1459319842; /Users/ammad/Downloads/Projects/STASH_AI-main/docs/strategy/2026-10-20-competitor-teardown-monarch.md

### YNAB (US benchmark; the only manual-friendly app here)

- [OBSERVED 25 Oct 2026, live page https://app.ynab.com/users/sign_up] 'Try YNAB free for 34 days'; 'The average YNABer saves $600 in their first two months (and you seem above average, honestly).'; email plus password, or Apple/Google. Sign-up and the trial offer are the first screen.
- [OBSERVED, ynab.com/our-free-34-day-trial] 34 days, no credit card needed (email only) for direct sign-ups, full features, bank sync OR manual entry. The 34 days is explained as covering a full month rollover. Apple/Google trials need a store cancellation and are 30 or 34 days (YNAB support article). $14.99/mo or $109/yr. Reminder email one week before the end (per search snippet of ynab.com; not seen on the fetched page).
- [OBSERVED event names in the public bundle https://app.ynab.com/ ... 953-11b8ef405fc1d742753b.js; order INFERRED] Onboarding_StartedWebFtueOnboarding, SelectedOnboardingPath (incl. Mint importer and 'ClickedMigrateFrom'), StartedAddAccountStep / CompletedAddAccountStep / SkippedAddingOnBudgetAccount, StartedAssignMoneyStep, LaunchedCategoryWizard, DoneEstimatingExpenses, AssignedSavingsToExpenses, SkippedSettingTargetsOnboarding, RatedFeeling, OpenedOutro/ClosedOutro. So: pick a path, add an account (skippable, manual allowed), assign money, an estimate-your-expenses wizard, a 'how do you feel' rating, then an outro.
- The closest model to STASH's typed-numbers approach: balance first ('Ready to Assign'), expenses estimated by the user, bank link optional. Tone is playful and human ('Man, adulthood can be a real bummer sometimes'). App Store GB 4.74 from 3,002; US 4.79 from 61,961.

Sources: https://app.ynab.com/users/sign_up; https://www.ynab.com/our-free-34-day-trial; https://support.ynab.com/en_us/your-ynab-trial-ry87vWAc.md; https://www.ynab.com/next-steps; https://apps.apple.com/gb/app/ynab/id1010865877

### Rocket Money (US benchmark)

- [OBSERVED 25 Oct 2026, rocketmoney.com] Freemium. Free: account linking, balance alerts, subscription finder, spend tracking. Premium: cancellation assistant, automated savings plan, unlimited budgets, net worth. 'Join 10 million+ members'. A new AI assistant, 'Rowan', is promoted at the top of the page.
- [OBSERVED, 2022 archived snapshot from an EPIC exhibit; current flow NOT verified] Onboarding was: choose your goals -> link your accounts ('to automatically find your subscriptions') -> become a member (choose what to pay, $6-$12, with $0 keeping the free plan) -> download the app. Plaid was the linking provider.
- [OBSERVED, help] Linking later: Settings -> Linked Accounts -> Add Institution; transactions usually appear at once but can take 24-48 hours.
- [THIRD-PARTY, 2026, low weight] A review analysis (unstar.app) says the biggest complaint cluster is the first screen after sign-up, where the bank connection reports success and the app asks again.
- [OBSERVED] App Store US v16.6.0, 4.47 from about 402k ratings. The aha is 'subscriptions found'. The public web app redirected to Rocket's single sign-on, so no bundle analysis was possible.

Sources: https://www.rocketmoney.com/; https://help.rocketmoney.com/en/articles/934328-linking-account-s; https://epic.org/wp-content/uploads/2022/12/in-re-rocket-exhibits.pdf; https://unstar.app/blog/rocket-money-wont-link-bank-account-loop-reviews-2026; https://apps.apple.com/us/app/rocket-money-bills-budgets/id1130616675

### STASH vNext (baseline for the comparison)

- [OBSERVED, clean-01..07 simulator screenshots and DESIGN.md/HANDOFF.md/DECISIONS.md D16] Flow: Welcome -> Money -> Date -> Bills -> Your plan -> Save -> Home. That is 6 screens, 3 answers (balance, next-money date, bills) and a first number on screen 5. The account is created on screen 6, after the number. No bank link, phone, address or date of birth is asked. The minimum path is about 7 taps plus the Apple/Google sheet.
- Welcome: 'Know what you can spend.' / 'A simple plan until your next payday, loan or allowance.' / [Build my plan] / tick 'No bank connection needed.' / Log in. Art is an unlabelled money bar plus timeline. Money: 'How much do you have available now?' with the helper 'The money this plan covers. Leave out unused overdraft or credit.' Date: calendar plus 'I don't know yet'. Bills: Rent / Bills / Subscriptions / Other, plus a text link 'Find bills from a statement'. Plan: 'Estimated daily spending £33.28 a day until Friday 6 November' with an 'Includes estimated bills' note and a Bills/Left to spend bar.
- Save: summary card ('Not saved yet'), 'Keep your plan.', a 'Have a code?' row above Apple (white), Google and email buttons, terms and 'Under 13?'. When the pilot is open it adds 'New accounts get 14 days of Stash Pro free. No card needed.' (accessPilotStrings.ts).
- Home day 1: the number plus a first-use card ('Plan saved.' / 'Add what you've spent' / [Scan bank screenshot] / 'Enter an expense instead' / '3 free scans left'). Per D15-D17 a one-screen '14 days of Stash Pro, free' notice with [Let's go] starts the trial automatically; there is no price until the last 3 days.
- Tone: plain and neutral, with no personality, social proof, time promise or goal question anywhere in the flow. Measurement: analytics has onboarding_step_viewed, onboarding_drop_off and screenTime, but no total time-to-plan metric, and 'Have a code?' is the only attribution path (0 of 441 events carried a source in the 10 Oct audit).

Sources: /Users/ammad/Downloads/Projects/stash-wt-integration/docs/verification/onboarding-vnext/DESIGN.md; /Users/ammad/Downloads/Projects/stash-wt-integration/docs/verification/onboarding-vnext/HANDOFF.md; /Users/ammad/Downloads/Projects/stash-wt-integration/docs/verification/onboarding-vnext/DECISIONS.md; /Users/ammad/Downloads/Projects/stash-wt-integration/docs/verification/onboarding-vnext/screenshots/clean-01-welcome.png; /Users/ammad/Downloads/Projects/stash-wt-integration/docs/verification/onboarding-vnext/screenshots/clean-05-plan.png; /Users/ammad/Downloads/Projects/stash-wt-integration/docs/verification/onboarding-vnext/screenshots/clean-06-save.png; /Users/ammad/Downloads/Projects/stash-wt-integration/docs/verification/onboarding-vnext/screenshots/clean-07-home-card.png; /Users/ammad/Downloads/Projects/stash-wt-integration/docs/implementation/stash-experience/DECISIONS.md

## Recommendations for Stash

### [must / S] Measure time-to-plan, activation and source before anyone sees vNext (onboarding)

**What to build.** Add three things to the vNext funnel and the analytics catalogue. (1) time_to_plan_seconds, from Welcome viewed to Plan viewed, as a total (screenTime only gives per-screen time). (2) An activation event: first logged expense within 24 hours of saving the plan, plus D1/D2 return. (3) Use the existing onboarding_drop_off and step events with flow_version v9_vnext. Run 5 moderated sessions using the HANDOFF script and compare before/after on the old flow, because about 12 installs a week cannot power an A/B test.

**Why.** Cleo claims '2 minutes' (UK help) and Snoop 'under 3 minutes' (snoop.app). STASH cannot make or beat a time claim it has not measured. The 10 Oct audit found 0 of 441 events with a source. HANDOFF already says analytics catalogue rows are undecided. Every recommendation below is a guess without this. Cleo's teardown shows its edge is funnel instrumentation (AppsFlyer, event stream, 38 named tests).

### [must / S] Show the plan moving after the first scan or expense (the Day-1 aha) (first-use)

**What to build.** On the scanner 'done' state and on Home after the first saved expense, show the daily number before and after, with one reason: for example '£33.28 -> £30.10 a day. 3 expenses saved.' then [Back to my plan]. Keep the existing balance-neutral history logic (D10). Also pulse the hero number once on return to Home.

**Why.** STASH's first number comes from typed estimates, while Emma ('We've set up a budget based on your past spending'), Cleo ('see where you're overspending in seconds'), Snoop (bills timeline) and Copilot (budgets drafted from history) all show a number derived from real transactions within minutes. The scan is STASH's no-bank answer, and the done state currently reports only 'N expenses saved' plus a balance consequence (HANDOFF). Making the number visibly more true is the second aha and the best retention lever. This is built on logic already in the branch.

### [must / S] Give the app a reason to be opened tomorrow without a bank feed: offer the morning number at plan-saved, and never lose it if the card is dismissed (reminders)

**What to build.** Offer 'Tell me my number each morning' (default 8:00, time visible, one Set reminder / Not now choice) as the next single card as soon as the plan is saved. This is not only after the first logged expense. If the first-use card is dismissed or 24 hours pass with no action, show the reminder card instead (one card at a time). The text is the user's own plan number, so no feed is needed. Reuse the local-notification scheduling the 14-day pilot already uses.

**Why.** Emma and Snoop retain through bank-fed daily balance notifications and bill warnings (Snoop caption 'Bill Warnings: Never get caught out'). Emma asks for push at a waiting moment ('Want us to send a push notification when everything is ready?'). Cleo asks at success moments (earlier teardown). STASH currently asks only after a first expense (D9), so a user who never logs never gets the permission or the reason to return. The pilot also stays silent from day 1 to day 11, when the first reminder fires.

### [should / S] Lead Welcome with a worked example number and a measured time promise (onboarding)

**What to build.** Replace the unlabelled money bar with one worked example in the hero (e.g. '£1,200 · payday in 14 days = £33 a day', clearly marked as an example). Once time_to_plan has a median, add 'About a minute' under the button next to the existing 'No bank connection needed' tick. Do not claim user counts.

**Why.** Every competitor's first store caption sells a concrete outcome or proof: Snoop 'Join 250,000+ customers. Save £1,500/year', Cleo 'Access up to £300 early', Emma 'Trusted by 3 million people', Plum 'Downloaded by 2m+'. Cleo and Snoop also promise 2 and 3 minutes. STASH has 267 users, so it cannot use scale, but it can show the outcome and the speed. The current art (clean-01) is abstract and the headline 'Know what you can spend.' has no number.

### [should / S] When the pilot is open, say 'No card' on Welcome as well as on Save (onboarding)

**What to build.** Server-gated, like the Save line: add 'No bank. No card. 14 days of Pro free.' (days from grant_hours) as the small line under Build my plan. Show no price (D16). Test Welcome-to-plan-start with and without it.

**Why.** YNAB leads its sign-up page with 'Try YNAB free for 34 days' and 'no credit card needed'. Emma, Monarch and Copilot lead with card-backed trials, and card-backed trials attract surprise-charge complaints (Emma Trustpilot snippet; Monarch reviews in the 20 Oct teardown). No card is rare in this set (only YNAB's direct sign-up matches it), but STASH hides it until screen 6. This is not a price, so it does not break D16.

### [should / S] Replace jargon on Money with permission to estimate (onboarding)

**What to build.** Change the helper 'The money this plan covers. Leave out unused overdraft or credit.' to 'A rough number is fine.' Keep the overdraft and several-accounts options inside More options. Consider showing a quiet 'Check your bank app' hint only when the field is empty after 5 seconds.

**Why.** The biggest no-bank risk is a user leaving to look up a balance. Competitors avoid asking for numbers by reading them from a bank. YNAB lets users skip account setup (SkippedAddingOnBudgetAccount) and estimate expenses (DoneEstimatingExpenses). PRINCIPLES.md rule 4 bans jargon, and 'unused overdraft or credit' reads as jargon. The plan is labelled Estimated, so an approximate balance is safe.

### [should / S] Make 'Find bills from a statement' the primary row on Bills; manual rows become the fallback (onboarding)

**What to build.** Put the statement/screenshot reader first on the Bills screen as a button-like row ('Find my bills from a screenshot'), with Rent / Bills / Subscriptions / Other below as manual entry. Keep 'Reads a statement and lists regular payments for you to check. It doesn't log your spending.' Add UK bill names as quick labels (Council tax, Energy, Water, Broadband, Mobile, TV licence, Car insurance) before adding any new estimates. Verify with usability sessions that the estimate defaults (rent £529, bills £84, based on a 'typical UK student') do not mislead non-students.

**Why.** Bill detection is how rivals earn trust in the plan: Cleo 'Confirm bills', Snoop 'confirm which bills are paid', Copilot 'Review your subscriptions & bills'. STASH's equivalent is a tertiary text link that sits below four rows (clean-04). The estimate source is student-based (D3), which is a risk for the general UK audience.

### [should / S] Add a one-tap 'How did you hear about Stash?' after the first logged expense (first-use)

**What to build.** A single skippable chip card shown once, after the first saved expense (never before the number, never blocking). Options mirror Copilot's, adding AI assistant, TikTok, Instagram, Friend or family, App Store search, Other. Store it on the profile and as an analytics property.

**Why.** Copilot's survey step offers 'ChatGPT, Claude, Gemini, etc.' alongside Instagram, Friend or Family, Google, Podcast, Billboard (OBSERVED in its public bundle). Emma has an Attribution screen and Monarch a 'how did you hear' question (both INFERRED from names). STASH has 0 of 441 attributed events, and 'Have a code?' is the only path. Asking after value keeps the sign-up path short.

### [should / M] Turn the first-use card into a next-step ladder, one card at a time, with visible progress (first-use)

**What to build.** After the first action, use the existing homeNextStep slot to show one next card at a time: set the morning number -> add a bill due this week -> set a goal or pot -> review your first week. Show 'Step 2 of 4' on the card. Keep the one-filled-button rule. Check legal before any prize mechanic; use feature unlocks or streaks instead.

**Why.** Emma Quests (help updated 28/04/2026), Monarch's post-connect checklist (help snippet) and Snoop's three-step activation challenge all guide the second and third action. STASH currently has one card and then nothing scheduled. PRINCIPLES.md allows this if only one card shows at a time.

### [should / M] Give Solon one deterministic, plan-derived line on Day 1 (first-use)

**What to build.** Under the number or on the first-use card, show one rule-computed sentence from the user's plan (for example 'Rent is 55% of the money in this plan.'). Tapping it opens Solon pre-filled with a matching question. Compute it with plain code, not a model call, so it is always correct.

**Why.** Cleo's differentiator is a first message built on one specific observation, produced by tool-computed numbers (earlier teardown) and sold as 'Get roasted for bad money habits' and 'A smarter budgeting app'. Monarch has Insights. Emma and Snoop have no assistant at all. STASH's Solon is a stronger asset than anything in the onboarding or Day-1 Home, which does not mention it.

### [should / S] Put the reminder dates on the 14-day notice and say 'Nothing to cancel' (trial-notice)

**What to build.** On the one-screen notice keep the exact end date, add 'No card. Nothing to cancel.' as the first line, and add 'We'll remind you on {date}' only when a notification can be delivered (otherwise 'We'll show a banner on {date}'). Keep the price off (D16).

**Why.** Copilot's subscription step says 'Get notified 7 days before your trial ends.' and 'Cancel your subscription anytime.' (OBSERVED). Emma offers 'Get reminded that your free trial is about to end'. YNAB emails a week before. STASH sends reminders at end-3d, 24h and the end, but the notice does not say so. The 20 Oct plan (2.2) already asked for reminders that never fail silently.

### [should / M] Add a day-7 'your first week' recap inside the trial, before the price appears at day 11 (reminders)

**What to build.** Schedule a local notification and a Home card at day 7 of the trial: expenses saved, days kept on plan, and one thing Stash found. Target: a user who reaches day 11 has already seen the value story once.

**Why.** With no price until the last 3 days (D16), days 2-10 have no touch except the daily number. Competitors fill the gap with value touches: Emma weekly reports and Quests, Cleo's weekly review, Monarch's Weekly Recap, and YNAB's one-week-before-end reminder. D15 argues two recaps fit inside 14 days; this makes one land mid-trial.

### [could / S] Save screen: providers first, 'Have a code?' as a quiet link below, one reason to create an account (onboarding)

**What to build.** Move 'Have a code?' under the provider buttons as a text link. Under 'Keep your plan.' use one line: 'So it's still here tomorrow, and on a new phone.' Keep Apple, Google and email as equal buttons, with Apple first on iOS.

**Why.** Monarch's sign-up is provider buttons, OR, then email. Copilot puts the referral entry after sign-up in the subscription step. STASH's Save screen has two competing focal points (code row and providers), and D16 kept the row deliberately, so this is a trade-off to test, not a fix. 'Create an account to keep your plan.' repeats the heading.

### [could / M] One optional goal question after the number, never before it (first-use)

**What to build.** After Save (not before the plan), offer a single skippable tap: 'What's this plan for?' with four tiles (Get to payday / Save for something / Stop overspending / Pay off debt). The answer only changes Solon's first line and the next-step ladder order. Do not add screens before the number.

**Why.** Personalisation is a gap against Plum ('what are we building towards?' tiles), Monarch (goals questionnaire), YNAB (RatedFeeling) and Emma (10+ profiling screens with reinforcement interstitials). But Emma's length is tolerated only because a bank-built budget follows, and Snoop is criticised for intrusive onboarding. STASH's speed is its weapon, so personalise after the aha.

### [could / M] UK payday presets and a monthly repeat on the Date screen (onboarding)

**What to build.** Under the calendar add one row of presets (Last working day / 25th / 28th / 1st) that select the next occurrence, plus 'Repeat every month'. Check what happens to the plan at payday today, since the Date screen otherwise treats payday as a single date.

**Why.** Emma's copy treats period reset as a rule, e.g. 'Your period will reset on the penultimate working day of the month' and 'First day of the month' (OBSERVED in its strings). Cleo infers pay from your latest paycheques. Many UK users are paid on a rule, not a date. UNVERIFIED how STASH behaves after the first payday; confirm before building.

### [could / L] Test a payday-aligned trial end (trial-notice)

**What to build.** Experiment arm: end the free window at the user's plan end date plus 2 days, clamped to 10-30 days, instead of a flat 14. This needs per-user logic, because grant_hours is global config today (D15).

**Why.** YNAB chose 34 days explicitly 'to cover a full month rollover' (OBSERVED on its trial page). STASH's own first aha at payday ('I made it to payday on plan') is the strongest conversion moment, and a 14-day flat window misses it for monthly-paid users whose payday is 3-4 weeks away.

### [could / S] Write the expiry screen around 'everything you added stays' (expiry)

**What to build.** On expiry lead with 'Everything you added is still here. View, edit and export it free.' then one [Keep Pro] button and a quiet 'See what's included'. Also review whether new-record limits after day 14 are too harsh. An experiment arm could keep today's number visible and allow a few quick adds a week.

**Why.** Copilot stops syncing data after a 1-day grace without a payment method (OBSERVED), and Emma hides premium data until resubscribing. STASH's rule (view, edit, delete, export, billing free) is kinder than both, but nothing says so. UK competitors Snoop (free budgeting and bills), Emma Basic (2 logins) and Monzo Trends (free graphs) keep a free core, so STASH's no-new-records wall is the harshest in its market.

## How Stash can beat them

- STRONGER, keep and protect: value before account. Every other app asks for an account or identity first. Plum asks phone plus code, email, name, date of birth and home address before any value; Chip and Monzo add ID checks; Copilot, Monarch and YNAB create the account first. STASH shows a number on screen 5 and asks for Apple, Google or email on screen 6. Never move sign-up earlier.
- STRONGER, the open lane: STASH is the only UK app in this set whose first session works with no bank link. Emma says 'you will not be able to use the app' without a supported bank; Cleo, Snoop, Plum and Chip all require Open Banking; Monzo is the bank. Open Banking friction is documented: Emma's forced 90-day consent renewal, Cleo help articles on unsupported banks and disconnects, Chip's supported-bank list. Say it in plain words ('No bank connection needed') and make the manual route feel like five seconds.
- STRONGER: the number comes sooner. Cleo, with a bank link, needs sign up, log in, connect, then Add income, Confirm bills and Set spending limit to unlock 'left per day' (its own 2-minute claim). STASH needs 3 answers. Measure it and say it.
- STRONGER: no-card 14-day Pro. Emma (7 days, card-backed), Monarch (7 days, card) and Copilot (payment method at the trial step) are card-backed; Cleo has no trial. Only YNAB's direct sign-up (34 days, no card) matches it. The 'No card. Nothing to cancel.' message is a trust advantage, so state it.
- WEAKER: the first number is the user's own estimate, while competitors derive theirs from transactions (Emma's auto-budget, Copilot's budget from history, Snoop's bills timeline, Cleo's roast). The fix is the Day-1 'plan moves' moment (recommendation 2) and a first scan that reads like Cleo's 'Confirm bills', not a chore.
- WEAKER: Day-1 Home is a to-do card, while rivals are populated (Emma Feed and Quests, Cleo Spend and chat, Snoop bills timeline, Copilot 'To Review'). Use a one-card-at-a-time ladder and one Solon line instead of adding widgets.
- WEAKER: no return trigger without a feed. Emma and Snoop push daily balances and bill warnings. STASH must offer its own morning number at the plan-saved moment, because the current ask comes only after a first expense.
- WEAKER: no personality, social proof, time promise, goal question or attribution. Cleo, Snoop, YNAB and Emma all have a voice, and Plum asks 'what are we building towards?'. STASH's Solon, roast and voice are rivals' main differentiators (Cleo) but are invisible during onboarding and Day 1.
- WEAKER on trust marks: 267 users cannot be a headline, so lead with 'no bank, no card, about a minute' (all measurable) rather than scale.
- RISK: after day 14 STASH is harsher than UK free tiers (Snoop free, Emma Basic, Monzo Trends graphs free) because new records need Pro. This is protected by the no-bank niche and by data staying free, but test a softer floor arm and say 'everything you added stays' on expiry.
- OPPORTUNITY: Moneyhub's consumer app closed (target 14 Aug 2026) and Emma already runs 'Emma vs Moneyhub'. A UK 'bring your history' route (CSV or statement import) is a possible acquisition hook. UNVERIFIED whether STASH imports CSV today.
- TONE: STASH is the plainest voice in the set (calm, neutral), which suits PRINCIPLES.md. The way to out-charm Cleo without a mascot is to use Solon's first line and plain claims, not jokes.

## Caveats

- No sign-ups were made and no accounts created, per the research rules. The step order, timings and screens of Emma, Cleo, Snoop, Plum, Chip and Monzo were NOT walked through live. They come from help centres, store listings and screen/flag names in the 20 Oct bundles. A flag or screen name proves code exists, not that it is live, to whom, or in what order. Items marked INFERRED are of this kind.
- Dated or thin sources: Emma 'bank not supported' article is dated 18/07/2024; Chip's sign-up detail is from an undated Finder review; Rocket Money's onboarding is a 2022 snapshot (current flow unverified); Monzo and Moneyhub facts are from search snippets because the direct help URLs returned 404; Snoop's help host did not resolve, so Snoop steps come from snoop.app, Vanquis help and the App Store text.
- REA limits hit in this run: the headless-Chrome analyze_web_bundle call on Monarch returned only 4 trivial scripts, and on Copilot (a 2 MB bundle) the REA connection closed twice. The Copilot and YNAB bundle evidence therefore comes from fetching the same public scripts in-page and string-matching, with nothing executed beyond loading the public page. Monarch's app bundle did not load pre-auth, and Rocket Money redirected to Rocket SSO. No APK or IPA analysis was done this pass; Cleo and Monarch Android detail is reused from the 20 Oct teardowns. The REA process used a throwaway Chrome profile that I stopped afterwards.
- Company-reported numbers (Snoop 250,000+, Emma 3 million, Plum 2m+) are marketing claims, not audited. Store ratings were read from Apple's iTunes lookup API on 25 Oct 2026. Snoop's store in-app price list contradicts its own site (£3.99/£4.99/£5.99, £31.99/£39.99/£47.99).
- App Store screenshots: I saw at least nine for Emma, eight for Cleo, nine for Snoop, and only the right-hand five for Plum, Chip and Monzo (the first screenshots lazy-loaded). Captions describe positioning, not the actual onboarding.
- Copilot's trial length and price are not in its bundle or help (third-party sites say 30 days; unverified). YNAB's page says 34 days, while its support article mentions 30-day Apple and 34-day Google store trials. The one-week-before-end YNAB reminder comes from a search snippet.
- STASH evidence is from dev simulator screenshots with 'Dev flow' chips and a synthetic Home preview. Signed-in Home, a real scan, Google/email sign-up and Android were never verified natively (HANDOFF). Whether STASH repeats or rolls the plan after the first payday was not checked and is flagged UNVERIFIED in recommendation 15.
- Statistical power: about 12 real installs a week means no A/B test on onboarding can reach significance this quarter. Use the 5-session script plus before/after comparison, and treat all conversion expectations in this note as hypotheses.
- Out of scope and unchanged: nothing was edited, pushed, published or applied. The only files touched were local temporary browser data in the scratchpad, which was left to the session.
