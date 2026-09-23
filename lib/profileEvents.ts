// lib/profileEvents.ts
//
// CurrencyProvider and IncomeModeProvider are mounted once at the app root and
// keep their own copy of profile fields (currency_code, income_mode). A write to
// those fields from anywhere else has to tell them, or the app keeps the old
// value until the next launch. The onboarding plan save (lib/plan/planPersist.ts)
// is that write: it runs after sign-in, when both providers have already read
// the column defaults (GBP, 'unset'), so a new NGN student saw £ and payday copy.
//
// Same shape as lib/subscriptionEvents.ts on purpose: one module-level set of
// listeners, fired after the write lands.

type ProfileChangeListener = () => void;

const listeners = new Set<ProfileChangeListener>();

export function subscribeToProfileChanges(listener: ProfileChangeListener) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** Call after writing profile fields a root provider keeps, from outside that provider. */
export function notifyProfileChanged() {
    for (const listener of Array.from(listeners)) {
        listener();
    }
}
