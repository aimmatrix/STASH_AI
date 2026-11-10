import { LANGUAGE_REPAIR_TRANSLATIONS } from './languageRepairStrings';
// Source(English)-keyed translation tables for the global auto-translator.
//
// Built by reverse-mapping the curated key→value dictionary (strings.ts) into
// englishText→translation, then merging the bulk extracted translations
// (bulkStrings.ts) on top. The result is consumed by lib/i18n/translationStore.ts
// + lib/i18n/patchText.ts, which translate any <Text> whose string content
// exactly matches an English source here. Dynamic data (names, amounts, numbers)
// is never a key, so it always passes through untranslated.
//
// ── Why this is built PER LANGUAGE, ON DEMAND ────────────────────────────────
// Each language's table is ~3,650 entries (≈1,300 bulk + ≈2,150 supplemental +
// ≈190 dialog + curated), and there are 7 non-English languages. Building all of
// them eagerly at module scope meant ≈25,000 property insertions during bundle
// evaluation on every cold start — before the app drew a frame — to populate 7
// dictionaries when translateUiString() only ever reads ONE of them
// (translationStore.ts). For an English user it read none of them at all, since
// translateUiString() short-circuits on DEFAULT_LANGUAGE.
//
// So: build a language's table the first time it's actually asked for, and cache
// it. English never builds anything; a non-English user builds exactly one table
// on their first translated string. A language switch builds the new table once.
// This is a pure startup-cost change — the merge order, precedence and resulting
// contents are identical to the previous eager version.

import { RELEASE_CHECK_TRANSLATIONS } from './releaseCheckStrings';
import { AUTH_RECOVERY_TRANSLATIONS } from './authRecoveryStrings';
import { STASH_BOT_TRANSLATIONS } from './stashBotStrings';
import { STASH_BOT_NUDGE_TRANSLATIONS } from './stashBotNudgeStrings';
import { STASH_BOT_WIDGET_TRANSLATIONS } from './stashBotWidgetStrings';
import { STASH_BOT_WIDGET_LINE_TRANSLATIONS } from './stashBotWidgetLineStrings';
import { STASH_PET_TRANSLATIONS } from './stashPetStrings';
import { LANGUAGES, type LanguageCode } from './languages';
import { EN_STRINGS, STRINGS } from './strings';
import { BULK_TRANSLATIONS } from './bulkStrings';
import { SUPPLEMENTAL_TRANSLATIONS } from './supplementalStrings';
import { DIALOG_TRANSLATIONS } from './dialogStrings';
import { CHECKIN_TRANSLATIONS } from './checkinStrings';
import { STATEMENT_TRANSLATIONS } from './statementStrings';
import { SPLIT_BILL_TRANSLATIONS } from './splitBillStrings';
import { SHOPPING_TRANSLATIONS } from './shoppingStrings';
import { WALLET_NAME_TRANSLATIONS } from './walletNameStrings';
import { HERO_TRANSLATIONS } from './heroStrings';
import { SAFE_TO_SPEND_TRANSLATIONS } from './safeToSpendStrings';
import { SOLON_METHOD_TRANSLATIONS } from './solonMethodStrings';
import { WEEKLY_REPORT_TRANSLATIONS } from './weeklyReportStrings';
import { FEEDBACK_TRANSLATIONS } from './feedbackStrings';
import { RETENTION_TRANSLATIONS } from './retentionStrings';
import { GAPFILL_TRANSLATIONS } from './gapfillStrings';
import { SCAN_REVIEW_TRANSLATIONS } from './scanReviewStrings';
import { BUDGET_EDIT_TRANSLATIONS } from './budgetEditStrings';
import { SIMULATOR_TRANSLATIONS } from './simulatorStrings';
import { ONBOARDING_REWARD_TRANSLATIONS } from './onboardingRewardStrings';
import { ONBOARDING_CLARITY_TRANSLATIONS } from './onboardingClarityStrings';
import { ONBOARDING_STATEMENT_TRANSLATIONS } from './onboardingStatementStrings';
import { PROFILE_SCREENS_TRANSLATIONS } from './profileScreensStrings';
import { SPLIT_PAY_TRANSLATIONS } from './splitPayStrings';
import { SPLIT_PROOF_TRANSLATIONS } from './splitProofStrings';
import { CREATOR_PROMO_TRANSLATIONS } from './creatorPromoStrings';
import { REFERRAL_TRANSLATIONS } from './referralStrings';
import { ONBOARDING_SPEND_TRANSLATIONS } from './onboardingSpendStrings';
import { SWIPE_V3_TRANSLATIONS } from './onboardingSwipeV3Strings';
import { ONBOARDING_SWIPE_TRANSLATIONS } from './onboardingSwipeStrings';
import { ONBOARDING_WELCOME_TRANSLATIONS } from './onboardingWelcomeStrings';
import { SCAN_ACCESS_TRANSLATIONS } from './scanAccessStrings';
import { SCAN_ROUTE_TRANSLATIONS } from './scanRouteStrings';
import { SCAN_GIFT_TRANSLATIONS } from './scanGiftStrings';
import { THREE_FREE_SCANS_TRANSLATIONS } from './threeFreeScansStrings';
import { SOFT_UPDATE_TRANSLATIONS } from './softUpdateStrings';
import { TERMS_NOTICE_TRANSLATIONS } from './termsNoticeStrings';
import { STORE_BILLED_TRANSLATIONS } from './storeBilledStrings';
import { SIGN_OUT_QUEUE_TRANSLATIONS } from './signOutQueueStrings';
import { ATLAS_MEMORY_TRANSLATIONS } from './atlasMemoryStrings';
import { SCAN_BALANCE_MATCH_TRANSLATIONS } from './scanBalanceMatchStrings';
import { REMINDER_TRANSLATIONS } from './reminderStrings';
import { CATCH_UP_REMINDER_TRANSLATIONS } from './catchUpReminderStrings';
import { ONBOARDING_OFFER_TRANSLATIONS } from './onboardingOfferStrings';
import { BALANCE_CHECKIN_TRANSLATIONS } from './balanceCheckInStrings';
import { LOGGING_PASS_TRANSLATIONS } from './loggingPassStrings';
import { SUBSCRIPTION_POPUP_TRANSLATIONS } from './subscriptionPopupStrings';
import { BUDGET_NOTES_TRANSLATIONS } from './budgetNotesStrings';
import { PAYWALL_SIMPLE_TRANSLATIONS } from './paywallSimpleStrings';
import { PAYWALL_REASON_TRANSLATIONS } from './paywallReasonStrings';
import { HOME_ACTIVATION_TRANSLATIONS } from './homeActivationStrings';
import { TOUR_TRANSLATIONS } from './tourStrings';
import { OPEN_BANKING_HIDE_TRANSLATIONS } from './openBankingHideStrings';
import { ONBOARDING_BANK_INVITE_TRANSLATIONS } from './onboardingBankInviteStrings';
import { SCORE_V2_TRANSLATIONS } from './scoreV2Strings';
import { WEEKLY_SAFE_TO_SPEND_TRANSLATIONS } from './weeklySafeToSpendStrings';
import { WEEKLY_STS_INTRO_TRANSLATIONS } from './weeklyStsIntroStrings';
import { FOCUSED_HOME_TRANSLATIONS } from './focusedHomeStrings';
import { COMPLETED_GOALS_TRANSLATIONS } from './completedGoalsStrings';
import { GOAL_TARGET_TRANSLATIONS } from './goalTargetStrings';
import { GOAL_COACH_TRANSLATIONS } from './goalCoachStrings';
import { SHARED_GOAL_PLAN_TRANSLATIONS } from './sharedGoalPlanStrings';
import { STATEMENT_UPLOAD_TRANSLATIONS } from './statementUploadStrings';
import { WHISPER_TRANSLATIONS } from './whisperStrings';
import { ATLAS_ACTION_TRANSLATIONS } from './atlasActionStrings';
import { PRO_UPSELL_TRANSLATIONS } from './proUpsellStrings';
import { AUDIT_TRANSLATIONS } from './auditStrings';
import { ATLAS_WAIT_TRANSLATIONS } from './atlasWaitStrings';
import { ATLAS_STARTER_TRANSLATIONS } from './atlasStarterStrings';
import { GOAL_OPTIONS_TRANSLATIONS } from './goalOptionsStrings';
import { GOAL_SAVING_TRANSLATIONS } from './goalSavingStrings';
import { GOAL_PLAN_REMINDER_TRANSLATIONS } from './goalPlanReminderStrings';
import { GOAL_RECOVERY_TRANSLATIONS } from './goalRecoveryStrings';
import { GOAL_DETAIL_TRANSLATIONS } from './goalDetailStrings';
import { WEB_AUDIT_TRANSLATIONS } from './webAuditStrings';
import { STATEMENT_SCAN_TRANSLATIONS } from './statementScanStrings';
import { SPEND_PLAN_TRANSLATIONS } from './spendPlanStrings';
import { PAYDAY_CATCH_UP_TRANSLATIONS } from './paydayCatchUpStrings';
import { FEEDBACK_PROMPT_TRANSLATIONS } from './feedbackPromptStrings';
import { ONBOARDING_IDENTITY_TRANSLATIONS } from './onboardingIdentityStrings';
import { USERNAME_STEP_TRANSLATIONS } from './usernameStepStrings';
import { EDIT_TRANSACTION_ACCOUNT_TRANSLATIONS } from './editTransactionAccountStrings';
import { ONBOARDING_VNEXT_TRANSLATIONS } from './onboardingVNextStrings';
import { ACCESS_PILOT_TRANSLATIONS } from './accessPilotStrings';
import { STASH_BOT_ONBOARDING_TRANSLATIONS } from './stashBotOnboardingStrings';
import { SIGNUP_BASICS_TRANSLATIONS } from './signupBasicsStrings';
import { STASH_JOURNEY_TRANSLATIONS } from './stashJourneyStrings';
import { PAYWALL_COMPARE_TRANSLATIONS } from './paywallCompareStrings';
import { BILLS_LINE_TRANSLATIONS } from './billsLineStrings';
import { THEME_TRANSLATIONS } from './themeStrings';
import { KEPT_ASIDE_TRANSLATIONS } from './keptAsideStrings';
import { SHOPPING_REFINE_TRANSLATIONS } from './shoppingRefineStrings';
import { PRODUCT_OFFERS_TRANSLATIONS } from './productOffersStrings';
import { WIDE_GOALS_TRANSLATIONS } from './wideGoalsStrings';
import { PROFILE_CARD_TRANSLATIONS } from './profileCardStrings';
import { SCAN_FIRST_HOME_TRANSLATIONS } from './scanFirstHomeStrings';
import { CATCHUP_TRANSLATIONS } from './catchUpStrings';
import { EXPENSE_DRAFT_TRANSLATIONS } from './expenseDraftStrings';
import { MONEY_STRETCH_TRANSLATIONS } from './moneyStretchStrings';

/**
 * Build ONE language's source→translation table. Precedence, lowest to highest:
 * curated → bulk → supplemental → dialog (later Object.assign wins).
 *
 * The feature modules after step 4 may only ADD sources, and an English source
 * lives in at most one of them. There is one translation per English source,
 * so a generic source in a feature module would re-translate it app-wide, and
 * a source in two feature modules renders whichever merges last. A source that
 * more than one feature renders goes into the generic table instead
 * (__tests__/i18nFeatureModuleGenericKeys.test.ts).
 */
function buildLanguageTable(code: LanguageCode): Record<string, string> {
    // English is the source language: nothing to translate to.
    if (code === 'en') return {};

    const table: Record<string, string> = {};

    // 1. Curated dictionary, reverse-mapped from key→value to source→value.
    const curated = STRINGS[code] || {};
    for (const key of Object.keys(EN_STRINGS) as (keyof typeof EN_STRINGS)[]) {
        const src = EN_STRINGS[key];
        const translated = curated[key];
        if (src && translated) table[src] = translated;
    }

    // 2. Bulk extracted translations (extend / override curated).
    const bulk = BULK_TRANSLATIONS[code];
    if (bulk) Object.assign(table, bulk);

    // 3. Supplemental gap-fill translations (highest priority — win on conflict).
    // Budget categories, home-screen safe-to-spend/daily-budget labels, and the
    // interpolation fragments + UI strings the bulk extraction missed.
    const supp = SUPPLEMENTAL_TRANSLATIONS[code];
    if (supp) Object.assign(table, supp);

    // 4. Dialog & placeholder translations (Alert titles/messages/buttons +
    // TextInput placeholders) — same exact-match lookup, translated at the
    // Alert call site / placeholder prop instead of <Text>.
    const dialog = DIALOG_TRANSLATIONS[code];
    if (dialog) Object.assign(table, dialog);

    // 6. Atlas check-ins card copy (components/AtlasCheckinCard.tsx) — kept in
    // its own module so its copy stays greppable.
    const checkin = CHECKIN_TRANSLATIONS[code];
    if (checkin) Object.assign(table, checkin);

    // 8. Screenshot-statement-import copy (components/BankImportScreen.tsx) —
    // own module, same reason as the three above.
    const statement = STATEMENT_TRANSLATIONS[code];
    if (statement) Object.assign(table, statement);

    // 9. Split Bills hub copy (app/split-bill/index.tsx, components/
    // SplitBillCard.tsx) — own module, same reason as the four above.
    const splitBill = SPLIT_BILL_TRANSLATIONS[code];
    if (splitBill) Object.assign(table, splitBill);

    // 9b. Shopping lists copy (app/shopping-lists/*, components/shopping/*,
    // components/ShoppingListsCard.tsx) — own module, same reason as above.
    const shopping = SHOPPING_TRANSLATIONS[code];
    if (shopping) Object.assign(table, shopping);

    // 10. Solon contact-method sheet + Profile row copy (components/
    // SolonMethodSheet.tsx) — own module, same reason as the five above.
    const solonMethod = SOLON_METHOD_TRANSLATIONS[code];
    if (solonMethod) Object.assign(table, solonMethod);

    // Weekly report sheet (components/WeeklyRecapModal.tsx) — own module, same
    // reason as the modules above.
    const weeklyReport = WEEKLY_REPORT_TRANSLATIONS[code];
    if (weeklyReport) Object.assign(table, weeklyReport);

    // 11. "Name your bank" sheet copy (components/BankNameSheet.tsx) — own
    // module, same reason as the modules above.
    const walletName = WALLET_NAME_TRANSLATIONS[code];
    if (walletName) Object.assign(table, walletName);

    // 12. Safe-to-spend hero copy (components/BalanceHeader.tsx) — own module,
    // same reason as the modules above.
    const hero = HERO_TRANSLATIONS[code];
    if (hero) Object.assign(table, hero);

    // 12b. "Why this number" sheet, hero zero states, goal-hold footnote
    // (audit 2026-09-29) — own module, adds new sources only.
    const safeToSpend = SAFE_TO_SPEND_TRANSLATIONS[code];
    if (safeToSpend) Object.assign(table, safeToSpend);

    // 13. 16-item feedback-batch copy sweep (onboarding, signup, import, reveal) — own module, same reason as the modules above.
    const feedback = FEEDBACK_TRANSLATIONS[code];
    if (feedback) Object.assign(table, feedback);

    // 14. Retention save-step + exit-survey copy (ExitSurveyModal,
    // lib/retentionOffers.ts, customer-center) — own module, same reason as
    // the modules above. Also backfills the exit-survey reason labels.
    const retention = RETENTION_TRANSLATIONS[code];
    if (retention) Object.assign(table, retention);

    // 15. Gap-fill sweep (2026-08-28): the backlog the extractor still found
    // rendering in English — onboarding, goals, pots, split-bill, statement
    // scanning, family, confirm-email. Its sources that another feature
    // module already covered were removed on 2026-09-24.
    const gapfill = GAPFILL_TRANSLATIONS[code];
    if (gapfill) Object.assign(table, gapfill);

    // 16. Post-scan review + statement bank question + signup error copy
    // (onboarding batch 2026-08-29) — own module, same reason as the
    // hand-curated modules above.
    const scanReview = SCAN_REVIEW_TRANSLATIONS[code];
    if (scanReview) Object.assign(table, scanReview);

    // 17. Onboarding reward-arc polish (2026-09-01): reveal crunch beat,
    // header "Log in" exit, trust lines, notification soft-ask primer.
    const onboardingReward = ONBOARDING_REWARD_TRANSLATIONS[code];
    if (onboardingReward) Object.assign(table, onboardingReward);

    // 18. Onboarding next-step clarity pass (2026-09-01): footer "what's
    // missing" hints, labelled Continue button, question counter.
    const onboardingClarity = ONBOARDING_CLARITY_TRANSLATIONS[code];
    if (onboardingClarity) Object.assign(table, onboardingClarity);

    // 19. Onboarding statement-first pass (2026-09-02): pre-wall statement
    // step, shrunken standing step, "~"-free subscriptions meta line.
    const onboardingStatement = ONBOARDING_STATEMENT_TRANSLATIONS[code];
    if (onboardingStatement) Object.assign(table, onboardingStatement);

    // 22. Profile redesign gap-fill (2026-09-07): the flat-ledger Profile tab
    // plus the four screens it now pushes to (income, notifications,
    // app-security, achievements) — own module, same reason as the modules
    // above.
    const profileScreens = PROFILE_SCREENS_TRANSLATIONS[code];
    if (profileScreens) Object.assign(table, profileScreens);

    // 23. Split Pay screen copy (2026-09-10): the restaurant-receipt split
    // flow's item claiming, cost breakdown (Items/Tax/Service/Discount), the
    // "who pays whom" payment-method picker, and the preferred-rail setting —
    // own module, same reason as the modules above.
    const splitPay = SPLIT_PAY_TRANSLATIONS[code];
    if (splitPay) Object.assign(table, splitPay);

    // Creator promo program (2026-09-10): CreatorPromoCard, profile creator-offer screen, lib/creatorPromo errors.
    Object.assign(table, CREATOR_PROMO_TRANSLATIONS[code]);
    // Referral loop option A (2026-09-17): referrals screen, granted modal, split-bill banner.
    Object.assign(table, REFERRAL_TRANSLATIONS[code]);
    // AI brain v2 (2026-09-23): Whisper card action, and Atlas proposals v2 +
    // affordability card copy.
    Object.assign(table, WHISPER_TRANSLATIONS[code]);
    Object.assign(table, ATLAS_ACTION_TRANSLATIONS[code]);
    Object.assign(table, RELEASE_CHECK_TRANSLATIONS[code]);
    // UK student activation (2026-09-23, BUILD_SPEC §5.8). One module per work
    // item.
    // Onboarding spend step, daily-number reveal and save copy (W2).
    Object.assign(table, ONBOARDING_SPEND_TRANSLATIONS[code]);
    // Swipe variant of the plan onboarding (the default; the swipeOnboarding flag rolls it back).
    Object.assign(table, ONBOARDING_SWIPE_TRANSLATIONS[code]);
    Object.assign(table, SWIPE_V3_TRANSLATIONS[code]);
    // The polished plan-onboarding Welcome (goal pager).
    Object.assign(table, ONBOARDING_WELCOME_TRANSLATIONS[code]);
    // Free screenshot scan line and the Pro screenshot link (W3).
    Object.assign(table, SCAN_ACCESS_TRANSLATIONS[code]);
    // "Scan transactions" vs "Analyse statement": labels, landing copy and cross-links (2026-10-14).
    Object.assign(table, SCAN_ROUTE_TRANSLATIONS[code]);
    // The one-time "1 free scan" gift popup on Home.
    Object.assign(table, SCAN_GIFT_TRANSLATIONS[code]);
    // "3 free scans" (2026-10-14): paywall row, scan-used title, pending retry, guest preview lines.
    Object.assign(table, THREE_FREE_SCANS_TRANSLATIONS[code]);
    // The once-per-release "a new version is ready" prompt on Home.
    Object.assign(table, SOFT_UPDATE_TRANSLATIONS[code]);
    // The one-time "We've updated our Terms" notice on Home (28 Oct 2026).
    Object.assign(table, TERMS_NOTICE_TRANSLATIONS[code]);
    // "Which app is this?" for subscriptions billed as Apple / Google Play / PayPal.
    Object.assign(table, STORE_BILLED_TRANSLATIONS[code]);
    // Profile sign-out dialog when offline expenses have not synced yet.
    Object.assign(table, SIGN_OUT_QUEUE_TRANSLATIONS[code]);
    // Atlas memory V1 (2026-10-08): Profile -> Atlas memory, the chat memory
    // notice / opt-in / forget cards, and the planned-bill action card.
    Object.assign(table, ATLAS_MEMORY_TRANSLATIONS[code]);
    // Scanner balance match card and the nearby-day "similar" hint.
    Object.assign(table, SCAN_BALANCE_MATCH_TRANSLATIONS[code]);
    // Sign-up reminder step, reminder notification and settings screen (W4).
    Object.assign(table, REMINDER_TRANSLATIONS[code]);
    // The catch-up pilot's reminder words, daily / weekly / off choice and change notice (slice R).
    Object.assign(table, CATCH_UP_REMINDER_TRANSLATIONS[code]);
    // Onboarding Pro offer, its student check and the reminder step's
    // "Pro is on" card (2026-09-28).
    Object.assign(table, ONBOARDING_OFFER_TRANSLATIONS[code]);
    // Balance check-in modal, the plan card's "Update balance" action and
    // checked-in row, and the reminder notification's new balance wording
    // (2026-09-27).
    Object.assign(table, BALANCE_CHECKIN_TRANSLATIONS[code]);
    // Launch logging pass (2026-09-28): optional name + "When" row, the logged
    // toast, Atlas's "Can I afford…" starter, the plan card's week count.
    Object.assign(table, LOGGING_PASS_TRANSLATIONS[code]);
    // Subscription-detected banner and confirm sheet (2026-09-30).
    Object.assign(table, SUBSCRIPTION_POPUP_TRANSLATIONS[code]);
    // Budget editor "Build from spending" notes (2026-09-28): every sentence
    // the build can explain itself with, the confidence labels, the button hint.
    Object.assign(table, BUDGET_NOTES_TRANSLATIONS[code]);
    // Simple Stash Pro paywall (2026-09-28): benefit lines, plan rows, the
    // button and the one-line deal under it, the prices-didn't-load state.
    Object.assign(table, PAYWALL_SIMPLE_TRANSLATIONS[code]);
    // Pro paywall reasons (2026-10-14): the one-sentence "why you are here" and
    // the per-gate benefit lines (lib/paywallReasons.ts), plus the paywall's
    // student / restore / pending-purchase alerts.
    Object.assign(table, PAYWALL_REASON_TRANSLATIONS[code]);
    // Home first days: reminders-off banner and the daily plan card (W5).
    Object.assign(table, HOME_ACTIVATION_TRANSLATIONS[code]);
    // Open Banking hidden: Your accounts notes, FAQ and Cards tile (W6).
    Object.assign(table, OPEN_BANKING_HIDE_TRANSLATIONS[code]);
    // Onboarding bank-link invitation: the step, its linked/sync lines and failures.
    Object.assign(table, ONBOARDING_BANK_INVITE_TRANSLATIONS[code]);
    // Goals tab: hidden-completed row and the all-reached empty state.
    Object.assign(table, COMPLETED_GOALS_TRANSLATIONS[code]);
    // Goal detail › Edit target: the sheet, its preview and its one-line errors.
    Object.assign(table, GOAL_TARGET_TRANSLATIONS[code]);
    // Goal coach: the Atlas plan card, the plan sheet and its "Why this amount?" lines.
    Object.assign(table, GOAL_COACH_TRANSLATIONS[code]);
    // Shared goal planning: the group plan summary, the choose-my-contribution
    // sheet, the goal-chat draft banner and the goal card's "Group plan" row.
    Object.assign(table, SHARED_GOAL_PLAN_TRANSLATIONS[code]);
    // Unified Add statement flow on Money Scan: one door for PDF, CSV and photos.
    Object.assign(table, STATEMENT_UPLOAD_TRANSLATIONS[code]);
    // Payment-screenshot proof flow (2026-09-24): the full-screen viewer, the
    // person/bill screens' screenshot + cash self-report copy, the split-bill
    // notification opt-in row, and the dashboard/list "tap to check" nudges.
    Object.assign(table, SPLIT_PROOF_TRANSLATIONS[code]);
    // Shared Pro upsell copy (2026-09-28): the proOfferCopy button/price line,
    // the per-feature PRO_UPSELL_SHEETS title/body/fallback, and the
    // out-of-free-chats panel + "1 free chat left today" counter.
    Object.assign(table, PRO_UPSELL_TRANSLATIONS[code]);
    // Strategic Audit rebuild (2026-09-29): free-audit offer + confirmation,
    // upgrade card, score parts and their notes, grade/severity words, payday
    // banner amount templates, error-card messages.
    Object.assign(table, AUDIT_TRANSLATIONS[code]);
    // Atlas / Solon chat "Stop waiting" button, hint and stopped notice
    // (2026-09-30). Deliberately not the generic "Cancel request", which means
    // withdrawing a friend request.
    Object.assign(table, ATLAS_WAIT_TRANSLATIONS[code]);
    // Atlas / Solon starter questions, insight seeds, hand-off questions and the
    // suggested-questions disclosure (2026-10-14). Only sources with no existing
    // translation; the prefill starters keep their loggingPass/supplemental ones.
    Object.assign(table, ATLAS_STARTER_TRANSLATIONS[code]);
    // New goal form "More goal options" row and its Personal Goal summary word
    // (2026-09-30). "Shared Goal" is already a generic source.
    Object.assign(table, GOAL_OPTIONS_TRANSLATIONS[code]);
    Object.assign(table, GOAL_SAVING_TRANSLATIONS[code]);
    // Goal plan sheet phone reminders (2026-11-05): the on/off control, notifications-off line, Set up later, Skip this reminder.
    Object.assign(table, GOAL_PLAN_REMINDER_TRANSLATIONS[code]);
    // Overdue-goal recovery: suggested new date + its basis line (2026-11-05).
    Object.assign(table, GOAL_RECOVERY_TRANSLATIONS[code]);
    // Personal goal detail (2026-11-05): one primary per state, the More goal options summary, merged Activity.
    Object.assign(table, GOAL_DETAIL_TRANSLATIONS[code]);
    // Website money check -> app handoff (2026-09-30): the "From your money
    // check on stashai.co.uk" line, the save screen's code helper, and the
    // /web-audit/<code> landing route's states.
    Object.assign(table, WEB_AUDIT_TRANSLATIONS[code]);
    // Safe-to-spend plans (2026-10-01): "plan a bigger day", the comeback offer and
    // tracker, the one hero line, the Why-this-number plan row, the over-today toast.
    Object.assign(table, SPEND_PLAN_TRANSLATIONS[code]);
    // Payday modal, catch-up credit (2026-10-01): "Your {amount} from {date} has
    // been added" for pay from an earlier day, instead of announcing it as landed.
    Object.assign(table, PAYDAY_CATCH_UP_TRANSLATIONS[code]);
    // Animated swipe tour (2026-10-01): the new deck copy and the example
    // scenes drawn above each slide.
    Object.assign(table, TOUR_TRANSLATIONS[code]);
    // Money Scan result that survives leaving the screen (2026-10-05): the "Your
    // last scan" line, the coverage / estimate lines under the score, and the
    // statement-took-too-long advice.
    Object.assign(table, STATEMENT_SCAN_TRANSLATIONS[code]);
    // Stash Score v2 (2026-10-05): the pillar names, the evidence sentences
    // behind the number, the "Why it can't go higher" caps title and the three
    // no-score states. "Spending balance" is already a generic source.
    Object.assign(table, SCORE_V2_TRANSLATIONS[code]);
    // Weekly safe to spend (2026-10-06): the home hero's weekly headline, its
    // daily-average line, and the tour scene that shows it. "Why this number",
    // "Sunday" and "Monday" are already generic sources.
    Object.assign(table, WEEKLY_SAFE_TO_SPEND_TRANSLATIONS[code]);
    // "Goodbye daily, hello weekly" swipe deck (2026-10-06, lib/weeklyStsIntro.ts).
    // "Ask Atlas" is already a generic source.
    Object.assign(table, WEEKLY_STS_INTRO_TRANSLATIONS[code]);
    // Focused Home (2026-10-08, docs/design/home-focused-build-spec-2026-10-08.md):
    // today's tip, the runway/income empty states, the hero captions and offline
    // states, and the Your money pills and empty values. Only new sources.
    Object.assign(table, FOCUSED_HOME_TRANSLATIONS[code]);
    // Optional feedback card after a Quick Expense save (components/FeedbackPromptCard.tsx,
    // shipped dark). "Not now", "Something else" and "A friend" are already generic sources.
    Object.assign(table, FEEDBACK_PROMPT_TRANSLATIONS[code]);
    // Budget editor redesign (2026-10-14): Weekly Budgets "Edit budget" entry
    // and EditBudgetModal's period line, row consequences, errors and
    // suggestions. Only new sources.
    Object.assign(table, BUDGET_EDIT_TRANSLATIONS[code]);
    // What-if simulator discovery and guidance (2026-10-14): intro, example,
    // ledger, "How the forecast works", errors and actions. Only new sources.
    Object.assign(table, SIMULATOR_TRANSLATIONS[code]);
    Object.assign(table, LANGUAGE_REPAIR_TRANSLATIONS[code]);
    // Onboarding identity (2026-10-14): "What should we call you?" on the
    // Save screen and the optional username step after sign-up. Only new sources.
    Object.assign(table, ONBOARDING_IDENTITY_TRANSLATIONS[code]);
    Object.assign(table, USERNAME_STEP_TRANSLATIONS[code]);
    // Stash, the money pet (2026-10-16): screen, shop item names, Profile row. Only new sources.
    Object.assign(table, STASH_PET_TRANSLATIONS[code]);
    // Stash Bot's mind and gravestone (2026-10-17): fallback lines, memories, epitaphs, moods. Only new sources.
    Object.assign(table, STASH_BOT_TRANSLATIONS[code]);
    // Stash Bot's dashboard nudges (2026-10-18): its lines in three moods and the button labels. Only new sources.
    Object.assign(table, STASH_BOT_NUDGE_TRANSLATIONS[code]);
    // The Stash Bot dashboard card (2026-10-18): its editor entry and tap label. Only new sources.
    Object.assign(table, STASH_BOT_WIDGET_TRANSLATIONS[code]);
    // The Stash Bot Home Screen widget's own lines (2026-10-22): streak, goal, bill, outfit, time of day. Only new sources.
    Object.assign(table, STASH_BOT_WIDGET_LINE_TRANSLATIONS[code]);
    // Edit transaction › Paid from: the label and the move-summary line.
    Object.assign(table, EDIT_TRANSACTION_ACCOUNT_TRANSLATIONS[code]);
    // The vNext onboarding candidate, its Home first-use card and the scanner's first-use lines. Only new sources.
    Object.assign(table, ONBOARDING_VNEXT_TRANSLATIONS[code]);
    // Seven-day access pilot: offer, membership, recap, Home banner and first
    // finding, eligibility answers, store terms and the two local reminders.
    Object.assign(table, ACCESS_PILOT_TRANSLATIONS[code]);
    // The 25 Oct journey design pass: the weekly reveal, Home's ending-soon strip, the recap's plan comparison
    // and the expense form's locked link. Only new sources.
    Object.assign(table, STASH_JOURNEY_TRANSLATIONS[code]);
    // The paywall's Free / Pro switch (2026-10-25): headlines, tile labels and free limits. Only new sources.
    Object.assign(table, PAYWALL_COMPARE_TRANSLATIONS[code]);
    // The bills line under the daily ring and its bill list in "Why this number"
    // (2026-10-26, docs/design/bills-reserve-buffer/BUILD-PLAN.md). Only new sources.
    Object.assign(table, BILLS_LINE_TRANSLATIONS[code]);
    Object.assign(table, THEME_TRANSLATIONS[code]);
    // The kept-aside amount on the bills line, its sheet row and editor, and the hero's £0
    // reason (2026-11-03, BUILD-PLAN.md step 2). Only new sources.
    Object.assign(table, KEPT_ASIDE_TRANSLATIONS[code]);
    // The "Refine search" request dropped into the Atlas composer (2026-11-05). Only new sources.
    Object.assign(table, SHOPPING_REFINE_TRANSLATIONS[code]);
    // Goals on a wide screen (2026-10-26): the large goal's "to go", the New goal row and the list's empty lines.
    Object.assign(table, WIDE_GOALS_TRANSLATIONS[code]);
    // The Profile tab's split card (2026-10-26). Only new sources.
    Object.assign(table, PROFILE_CARD_TRANSLATIONS[code]);
    // Stash Bot leads sign-up (botOnboarding, 2026-10-27): meet, its lines, the reminder in its name, Today's asleep card. Only new sources.
    Object.assign(table, STASH_BOT_ONBOARDING_TRANSLATIONS[code]);
    // Sign-up basics (2026-10-27): the vNext budget step and the name step. Only new sources.
    Object.assign(table, SIGNUP_BASICS_TRANSLATIONS[code]);
    // Home's scan-first card for an empty new account (2026-11-02, stream F). Only new sources.
    Object.assign(table, SCAN_FIRST_HOME_TRANSLATIONS[code]);
    // Catch-up check-ins (catchUpPilot, 4 Nov 2026): Home's row, the sheet and the freshness line. Only new sources.
    Object.assign(table, CATCHUP_TRANSLATIONS[code]);
    // The expense form's kept draft line (2026-11-02, stream F). Only new sources.
    Object.assign(table, EXPENSE_DRAFT_TRANSLATIONS[code]);
    // Money Stretch (2026-11-05): the hero's "Lasts until" line and its ask for a date. Only new sources.
    Object.assign(table, MONEY_STRETCH_TRANSLATIONS[code]);
    // Product offers under the affordability card (2026-11-05, budget product recommendations): search line,
    // delivery/total/impact wording, limit badge, freshness and the empty/error/rate-limit lines. Only new sources.
    Object.assign(table, PRODUCT_OFFERS_TRANSLATIONS[code]);
    // Logged-out auth (2.3.6): plain sign-in errors, the Reset password wizard and reset-link screen. Only new sources.
    Object.assign(table, AUTH_RECOVERY_TRANSLATIONS[code]);
    return table;
}

const tableCache = new Map<LanguageCode, Record<string, string>>();

/**
 * The active language's translation table, built on first use and cached.
 * This is the accessor the app should use — see translationStore.ts.
 */
export function getAutoTranslations(code: LanguageCode): Record<string, string> {
    const cached = tableCache.get(code);
    if (cached) return cached;
    const built = buildLanguageTable(code);
    tableCache.set(code, built);
    return built;
}

/**
 * Back-compatible map view: `AUTO_TRANSLATIONS[code]` still returns that
 * language's full table, but each language is a lazy getter, so merely importing
 * this module builds nothing. Kept because the i18n coverage tests index it
 * directly; app code should call getAutoTranslations().
 */
export const AUTO_TRANSLATIONS = {} as Record<LanguageCode, Record<string, string>>;
for (const { code } of LANGUAGES) {
    Object.defineProperty(AUTO_TRANSLATIONS, code, {
        get: () => getAutoTranslations(code),
        enumerable: true,
        configurable: true,
    });
}
