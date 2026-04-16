# Stash AI — V2 Roadmap

## 🏦 Live Bank Sync (Deferred to V2)

### Why it's deferred
Live bank sync requires a regulated Open Banking provider. The estimated cost to get this running properly is **£2,000+**, covering:
- Yapily or TrueLayer API commercial plan
- PSD2 / Open Banking compliance setup
- UK FCA considerations for handling financial data in-flight
- End-to-end testing across major UK/EU institutions

V1 ships with **Smart Statement Import** (CSV/PDF upload → AI analysis) as the bridge solution — users get budget auto-generation and subscription detection without requiring live bank access.

---

### V2 Feature Scope

#### Core Flow
- User taps "Connect Bank" in settings or onboarding
- Yapily and TrueLayer open-banking work has been removed from the app and repo
- Current import path is manual CSV/PDF, with Stripe Financial Connections the only live-sync candidate if bank linking returns

#### Auto-Sync
- Background sync is currently out of scope until a supported bank-linking provider is reintroduced

#### UI Entry Points
- **Onboarding**: Optional "Connect your bank" step after Smart Import (for users who want live sync from day one)
- **Profile / Settings**: "Connected Accounts" section — shows linked bank, last sync time, disconnect button
- **Dashboard**: "Bank connected" badge on balance header; import button replaced by "Syncing…" indicator
- **Drawer**: "Connected Accounts" menu item (replaces the removed "Link Bank" item)

#### Supported Regions (V2 Launch)
| Region | Provider | Coverage |
|--------|----------|----------|
| United States | Stripe Financial Connections | Future candidate only |
| Rest of World | — | Manual entry + CSV/PDF import only |

#### Error Handling
- Token expiry → prompt user to re-authorise (deep link back to consent screen)
- Institution unavailable → graceful fallback to CSV import
- Sync failure → show last-synced timestamp, retry button

---

### Backend
The retired Yapily / TrueLayer Edge Functions have been removed from the repo.

| Function | Purpose |
|---|---|
| `stripe-bank-connect` | Stripe Financial Connections (US market — future) |

---

### What needs to be built for V2
- [ ] "Connected Accounts" settings screen
- [ ] Onboarding bank-connect step if Stripe Financial Connections is reintroduced
- [ ] Background sync scheduler (cron or webhook-driven)
- [ ] Re-consent flow if live bank sync returns
- [ ] Disconnect bank account flow
- [ ] "Link Bank" restored in navigation drawer
- [ ] End-to-end testing on at least 5 UK institutions
