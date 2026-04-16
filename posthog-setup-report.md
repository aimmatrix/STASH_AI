<wizard-report>
# PostHog post-wizard report

The wizard has completed a deep integration of PostHog analytics into Stash AI (Expo / React Native). The existing hand-rolled HTTP analytics wrapper has been replaced with the official `posthog-react-native` SDK, giving the app autocapture, session persistence, feature flags, and a first-class identify/reset lifecycle.

## Summary of changes

| File | Change |
|---|---|
| `package.json` | Added `posthog-react-native ^4.41.1` |
| `.env` | Added `POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST` |
| `app.config.js` *(new)* | Exposes PostHog env vars via `Constants.expoConfig.extra` |
| `lib/posthog.ts` *(new)* | Singleton PostHog client; reads token/host from `app.config.js` extras |
| `app/_layout.tsx` | Wraps tree with `PostHogProvider`; adds manual screen tracking via `usePathname` |
| `lib/analytics.ts` | Replaced custom HTTP `fetch` wrapper with `posthog.capture()` / `posthog.identify()` calls; added `potDeposited`, `potWithdrawn`, richer `goalCreated`, `goalInviteShared` events |
| `context/AuthContext.tsx` | Calls `posthog.identify()` on session restore and every auth-state change; calls `posthog.reset()` on sign-out |
| `app/(tabs)/goals/new.tsx` | Tracks `goal_created` (with `is_shared`, `has_target_date`, `target_amount`) and `goal_invite_shared` |
| `app/(tabs)/spending.tsx` | Tracks `pot_deposited` and `pot_withdrawn` after each successful transaction |
| `components/ProPaywallModal.tsx` | Tracks `paywall_viewed` on modal open; `subscription_started` (with `product_id`, `price`) on successful purchase |

## Events tracked

| Event | Description | File |
|---|---|---|
| `sign_up` | User creates a new account via email/password | `app/(auth)/signup.tsx` |
| `sign_in` | User signs in (email, Google, or Apple) | `lib/analytics.ts` |
| `sign_out` | User signs out; PostHog session reset | `context/AuthContext.tsx` |
| `onboarding_started` | User begins the onboarding flow | `components/onboarding/OnboardingFlow.tsx` |
| `onboarding_completed` | User finishes onboarding (`living_situation`, `primary_goal`) | `components/onboarding/OnboardingFlow.tsx` |
| `goal_created` | Savings goal created (`is_shared`, `has_target_date`, `target_amount`) | `app/(tabs)/goals/new.tsx` |
| `goal_invite_shared` | User taps Share Invite on a shared goal | `app/(tabs)/goals/new.tsx` |
| `pot_created` | New spending pot created | `components/PotBottomSheet.tsx` |
| `pot_deposited` | Funds deposited into a pot (`amount`, `pot_name`) | `app/(tabs)/spending.tsx` |
| `pot_withdrawn` | Funds withdrawn from a pot (`amount`, `pot_name`) | `app/(tabs)/spending.tsx` |
| `atlas_message_sent` | Atlas AI message sent (`isPro`) | `app/(tabs)/chat.tsx` |
| `atlas_limit_reached` | Free user hits monthly Atlas limit | `app/(tabs)/chat.tsx` |
| `paywall_viewed` | Pro paywall modal shown (optional `trigger`) | `components/ProPaywallModal.tsx` |
| `subscription_started` | Pro subscription purchased (`product_id`, `price`) | `components/ProPaywallModal.tsx` |
| `transaction_logged` | Manual transaction logged (`category`, `amount`, `currency`) | `lib/analytics.ts` |
| `smart_import_started` | Bank statement import initiated | `lib/analytics.ts` |
| `smart_import_completed` | Import finished (`transaction_count`) | `lib/analytics.ts` |
| `dashboard_viewed` | User opens the dashboard tab | `app/(tabs)/index.tsx` |

## Next steps

We've built a dashboard and five insights to keep an eye on user behavior, based on the events just instrumented:

### Dashboard
- **Analytics basics** — https://eu.posthog.com/project/156279/dashboard/612738

### Insights
1. **Signup → Onboarding → First Goal (7-day funnel)** — https://eu.posthog.com/project/156279/insights/GZxvXIDe
2. **Paywall → Subscription Conversion** — https://eu.posthog.com/project/156279/insights/yWfHYwBp
3. **Daily Active Users** — https://eu.posthog.com/project/156279/insights/6Exctr1b
4. **Atlas AI Usage (Daily)** — https://eu.posthog.com/project/156279/insights/yN2OR5gp
5. **Core Feature Engagement (Weekly)** — https://eu.posthog.com/project/156279/insights/BgLiMRDu

### Agent skill

We've left an agent skill folder in your project at `.claude/skills/integration-expo/`. You can use this context for further agent development when using Claude Code. This will help ensure the model provides the most up-to-date approaches for integrating PostHog.

</wizard-report>
