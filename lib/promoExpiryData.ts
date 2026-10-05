// Data for the promo-expiry banner (components/PromoBanner.tsx, countdown and
// expired phases): the user's own "what you lose" numbers plus the App Store
// intro price to advertise. Every lookup is best-effort and independent — a
// failed signal or offering lookup degrades to the generic copy, never to an
// error state. The two account facts fail closed instead: an unreadable
// account is treated as "not known to have had the promo" (hides the expired
// banner) and "not known to be comped" (shows the countdown). Pure decisions
// live in lib/promo.ts; this file only fetches.

import { PACKAGE_TYPE } from 'react-native-purchases';
import { supabase } from './supabase';
import { getCurrentOffering } from './subscription';
import { readServerGrantedProWindow } from './serverGrant';
import { confirmedPaidIntroPriceString } from './introOffer';
import type { PromoLossSignals } from './promo';
import { eligibleTrialProducts } from './trialEligibility';

export interface PromoExpiryData {
    /** auth.users.created_at — null when unauthenticated or unreadable. */
    accountCreatedAt: Date | null;
    /** Server-granted Pro with no period end (lifetime / comped) — never had the promo. */
    openEndedPro: boolean;
    /**
     * End of the server-granted Pro window, when there is one. A creator gift
     * claimed during the promo pushes this past the promo end, which is how
     * lib/promo.ts knows not to warn that free Pro is stopping.
     */
    grantedProUntil: Date | null;
    signals: PromoLossSignals;
    /**
     * e.g. "£3.99" only when the store confirms THIS user is eligible for the paid first
     * month (lib/introOffer.confirmedPaidIntroPriceString); null when ineligible, unknown
     * or not configured, and the banner then says plain "Keep Pro".
     */
    introPriceString: string | null;
}

const IMPORT_SOURCES = ['statement_import', 'statement_scan'];

export async function loadPromoExpiryData(): Promise<PromoExpiryData> {
    let userId: string | null = null;
    let accountCreatedAt: Date | null = null;
    try {
        const { data } = await supabase.auth.getUser();
        userId = data.user?.id ?? null;
        accountCreatedAt = data.user?.created_at ? new Date(data.user.created_at) : null;
    } catch {
        // Unauthenticated / offline: fall through with nulls.
    }

    const [atlas, imports, offering, grant] = await Promise.allSettled([
        userId
            ? supabase
                .from('conversations')
                .select('id', { count: 'exact', head: true })
                .eq('user_id', userId)
                .gte('updated_at', new Date(Date.now() - 30 * 86_400_000).toISOString())
            : Promise.resolve({ count: null }),
        userId
            ? supabase
                .from('transactions')
                .select('id', { count: 'exact', head: true })
                .eq('user_id', userId)
                .in('source', IMPORT_SOURCES)
            : Promise.resolve({ count: null }),
        getCurrentOffering(),
        readServerGrantedProWindow(userId),
    ]);

    const atlasChatsThisMonth =
        atlas.status === 'fulfilled' ? Number((atlas.value as { count?: number | null }).count ?? 0) : 0;
    const importedTransactions =
        imports.status === 'fulfilled' ? Number((imports.value as { count?: number | null }).count ?? 0) : 0;
    // Only the packages the paywall opens on: individual monthly / annual.
    // A weekly or student intro price would advertise a product the Keep Pro
    // tap does not land on (components/ProPaywallModal.tsx defaults likewise).
    const eligiblePackages =
        offering.status === 'fulfilled'
            ? (offering.value?.availablePackages ?? []).filter(
                p => p.packageType === PACKAGE_TYPE.MONTHLY || p.packageType === PACKAGE_TYPE.ANNUAL,
            )
            : [];
    // Eligibility is the store's answer, never the mere presence of an intro price: a user who
    // already used it would be told "from £3.99" and charged the regular price. An unreadable
    // answer (offline, SDK error, timeout) is "unknown", which advertises nothing.
    const confirmedEligible = eligiblePackages.length
        ? await eligibleTrialProducts(eligiblePackages).catch(() => new Set<string>())
        : new Set<string>();
    const introPriceString = confirmedPaidIntroPriceString(eligiblePackages, confirmedEligible);
    const openEndedPro = grant.status === 'fulfilled' && grant.value.isPro && grant.value.expiresAt === null;
    // Fails closed like the two account facts above: an unreadable grant reads
    // as "no window", which shows the countdown rather than silently hiding it.
    const grantedProUntil = grant.status === 'fulfilled' && grant.value.isPro ? grant.value.expiresAt : null;

    return {
        accountCreatedAt,
        openEndedPro,
        grantedProUntil,
        signals: {
            atlasChatsThisMonth: Number.isFinite(atlasChatsThisMonth) ? atlasChatsThisMonth : 0,
            importedTransactions: Number.isFinite(importedTransactions) ? importedTransactions : 0,
        },
        introPriceString,
    };
}
