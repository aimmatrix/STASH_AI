// "All Pro features free" promo — 2026-07-31 to 2026-10-01 (extended twice:
// 2026-08-07 from the original 2026-08-15 end, then 2026-08-23 to run free
// through the end of September).
//
// Pure module: no React, no side effects, no imports from the rest of the
// app. Every user's profile got a server-granted Pro window for the promo
// (see lib/subscription.ts / lib/serverGrant.ts), so there's nothing for the
// client to opt into — this module only decides whether to ANNOUNCE it.
//
// Promo-granted Pro is tagged source 'profile' by lib/subscription.ts and
// never carries a RevenueCat entitlement, so the entitlement check below is
// the discriminator between "real subscriber" (hide the banner — they're not
// missing anything the promo would give them) and "promo user" (show it).

// Must stay in lockstep with the server grant
// (supabase/migrations/20260823120000_promo_extend_all_pro_to_sep30.sql).
export const PROMO_ALL_PRO_END = new Date('2026-10-01T00:00:00Z');

/** True strictly before the promo end instant. */
export function isPromoWindowActive(now: Date = new Date()): boolean {
  return now.getTime() < PROMO_ALL_PRO_END.getTime();
}

/** Whole days remaining until the promo ends, floored at 0. */
export function promoDaysLeft(now: Date = new Date()): number {
  const diffMs = PROMO_ALL_PRO_END.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diffMs / 86_400_000));
}

export function shouldShowPromoBanner(args: {
  now?: Date;
  customerInfo: { entitlements?: { active?: Record<string, unknown> } } | null;
}): boolean {
  if (!isPromoWindowActive(args.now)) return false;
  // A null customerInfo (RevenueCat unavailable / fallback path) counts as
  // "no real subscription" — show the promo rather than hide it.
  const hasRealEntitlement = !!args.customerInfo?.entitlements?.active?.['stash_ai_pro'];
  return !hasRealEntitlement;
}

// ─── Promo-expiry conversion sequence (2026-09-05) ────────────────────────────
//
// The promo ends 2026-10-01 00:00 UTC. The dashboard banner moves through
// three phases around that instant; the pushes (supabase/functions/promo-expiry)
// fire at T-3 and T-1 and are human-fired. Everything below is pure so the
// phase boundaries and copy are unit-tested against fixed clocks.

/** Days before the end at which the banner switches to the countdown. */
export const PROMO_COUNTDOWN_DAYS = 7;
/**
 * Days after the end during which the soft-landing banner is shown. 15, not
 * 14, so the banner is still up for the whole of 15 October, the last day of
 * the promo-end offer (it ends 23:59 UK time).
 */
export const PROMO_EXPIRED_GRACE_DAYS = 15;

export type PromoPhase = 'quiet' | 'countdown' | 'expired' | 'over';

/**
 * quiet     — promo running, more than PROMO_COUNTDOWN_DAYS to go (generic banner)
 * countdown — promo running, PROMO_COUNTDOWN_DAYS or fewer days left
 * expired   — promo over, within PROMO_EXPIRED_GRACE_DAYS after the end
 * over      — nothing to show
 */
export function promoPhase(now: Date = new Date()): PromoPhase {
  const t = now.getTime();
  const end = PROMO_ALL_PRO_END.getTime();
  if (t < end) {
    return promoDaysLeft(now) <= PROMO_COUNTDOWN_DAYS ? 'countdown' : 'quiet';
  }
  const sinceEndDays = (t - end) / 86_400_000;
  return sinceEndDays < PROMO_EXPIRED_GRACE_DAYS ? 'expired' : 'over';
}

/**
 * Countdown headline, as an untranslated source string plus template vars.
 * promoDaysLeft() ceils, so the final 24h reads "tomorrow" — which is also
 * right in UK terms, since 00:00 UTC on 1 Oct is 01:00 BST: for the whole of
 * 30 September the promo genuinely ends tomorrow. There is deliberately no
 * "today" variant.
 */
export function promoCountdownTitle(now: Date = new Date()): { template: string; vars: Record<string, string> } {
  const days = promoDaysLeft(now);
  if (days <= 1) return { template: 'Your free Pro ends tomorrow', vars: {} };
  return { template: 'Your free Pro ends in {days} days', vars: { '{days}': String(days) } };
}

export interface PromoLossSignals {
  /** conversations touched in the last 30 days (updated_at) */
  atlasChatsThisMonth: number;
  /** transactions with source statement_import / statement_scan */
  importedTransactions: number;
}

/**
 * The personalised "what you lose" lines. Each is a source string + vars for
 * translateUiString, chosen only when the user's own number makes the point:
 * more than one Atlas chat this month (the free tier caps messages at 5 a
 * day), or any imported statement rows at all. Generic copy covers the rest.
 */
export function promoLossLines(signals: PromoLossSignals): { template: string; vars: Record<string, string> }[] {
  const lines: { template: string; vars: Record<string, string> }[] = [];
  if (signals.atlasChatsThisMonth >= 2) {
    lines.push({
      template: '{count} Atlas chats this month — free drops to 5 messages a day.',
      vars: { '{count}': String(signals.atlasChatsThisMonth) },
    });
  }
  if (signals.importedTransactions > 0) {
    lines.push({
      template: '{count} transactions imported from screenshots — that stays Pro.',
      vars: { '{count}': String(signals.importedTransactions) },
    });
  }
  return lines;
}

/** The minimal slice of a RevenueCat package the offer label needs. */
export interface OfferPackageLike {
  product: {
    price: number;
    introPrice?: { price: number; priceString: string } | null;
  };
}

/**
 * The App Store introductory price to advertise, if one is configured on a
 * package passed in (ASC-side; the client only reads it). The caller passes
 * only the packages the paywall actually opens on — the individual monthly /
 * annual ones, never Family (lib/promoExpiryData.ts) — so the advertised
 * price is always one the user can tap through to. Returns the cheapest paid
 * intro price string, or null when there is none; free trials
 * (introPrice.price === 0) are not a "price to start" and are not returned.
 */
export function promoIntroPriceString(packages: OfferPackageLike[] | null | undefined): string | null {
  let best: { price: number; priceString: string } | null = null;
  for (const p of packages ?? []) {
    const ip = p.product?.introPrice;
    if (!ip || !(ip.price > 0) || !(p.product.price > 0) || ip.price >= p.product.price) continue;
    if (!best || ip.price < best.price) best = { price: ip.price, priceString: ip.priceString };
  }
  return best?.priceString ?? null;
}

/**
 * Whether the banner should show at all in a given phase. Real RevenueCat
 * subscribers never see it (they are not losing anything), and neither do
 * open-ended comped accounts (is_pro with no period end — the promo grant
 * skipped them, so nothing of theirs ends). The expired phase additionally
 * requires the account to predate the promo end — someone who signed up after
 * 1 Oct never had free Pro to lose.
 *
 * Nor does anyone whose server-granted Pro outlasts the promo. A creator gift
 * claimed during the promo (JSMCC) is written as a window running to a month
 * AFTER the promo ends, and the card that granted it says so in as many words:
 * telling the same person seven days out that their free Pro is about to stop,
 * and again on the very morning their gifted month begins, contradicts the
 * promise and walks them into a paywall for something they already hold. The
 * test is the window, not the reason for it, so a referral month or any other
 * comped extension is covered by the same rule.
 */
export function shouldShowPromoExpiryBanner(args: {
  now?: Date;
  customerInfo: { entitlements?: { active?: Record<string, unknown> } } | null;
  accountCreatedAt: Date | null;
  /** Server-granted Pro with no expiry (lifetime / comped). */
  openEndedPro?: boolean;
  /** End of the user's server-granted Pro window, when they have one. */
  grantedProUntil?: Date | null;
}): boolean {
  const phase = promoPhase(args.now);
  if (phase === 'over') return false;
  if (args.customerInfo?.entitlements?.active?.['stash_ai_pro']) return false;
  if (args.openEndedPro) return false;
  if (args.grantedProUntil && args.grantedProUntil.getTime() > PROMO_ALL_PRO_END.getTime()) return false;
  if (phase === 'expired') {
    return !!args.accountCreatedAt && args.accountCreatedAt.getTime() < PROMO_ALL_PRO_END.getTime();
  }
  return true;
}

// ─── Promo-end offer (2026-09-28) ─────────────────────────────────────────────
//
// One App Store offer code on the monthly plan: the first month at the student
// price, then the normal monthly price. The code is created in App Store
// Connect; the app only advertises it once the code is written into the
// RevenueCat `default` offering's metadata under PROMO_OFFER_METADATA_KEY, so
// no surface can point at a code that does not exist yet, and deleting the key
// switches every surface off without a build:
//
//   { "promo_offer": { "code": "STAYWITHSTASH",
//                      "ends_at": "2026-10-15T23:59:59+01:00",
//                      "prices": { "GBP": "£3.99", "USD": "$3.99" } } }
//
// StoreKit does not expose an offer code's price before redemption, so the
// first-month price comes from `prices`, keyed by the storefront currency of
// the monthly plan. A storefront with no listed price gets no offer at all
// (the banner and paywall behave exactly as before) rather than a vague line.

export const PROMO_OFFER_METADATA_KEY = 'promo_offer';

const APP_STORE_ID = '6760971684';

export interface PromoOffer {
    code: string;
    endsAt: Date;
    /** First-month price in the user's storefront currency, e.g. "£3.99". */
    priceString: string;
    /** The monthly plan's normal price the offer renews into, e.g. "£6.99". */
    renewalPriceString: string;
}

export function parsePromoOffer(args: {
    metadata: unknown;
    currencyCode: string | null | undefined;
    renewalPriceString: string | null | undefined;
    now?: Date;
}): PromoOffer | null {
    const meta = args.metadata && typeof args.metadata === 'object' ? (args.metadata as Record<string, unknown>) : null;
    const raw = meta?.[PROMO_OFFER_METADATA_KEY];
    if (!raw || typeof raw !== 'object') return null;
    const { code, ends_at, prices } = raw as { code?: unknown; ends_at?: unknown; prices?: unknown };

    if (typeof code !== 'string' || !/^[A-Z0-9]{4,64}$/.test(code)) return null;
    if (typeof ends_at !== 'string') return null;
    const endsAt = new Date(ends_at);
    const now = args.now ?? new Date();
    if (!Number.isFinite(endsAt.getTime()) || endsAt.getTime() <= now.getTime()) return null;

    const currency = (args.currencyCode ?? '').trim().toUpperCase();
    if (!currency || !prices || typeof prices !== 'object') return null;
    const price = (prices as Record<string, unknown>)[currency];
    if (typeof price !== 'string' || !price.trim() || price.trim().length > 16) return null;

    const renewal = (args.renewalPriceString ?? '').trim();
    if (!renewal) return null;

    return { code, endsAt, priceString: price.trim(), renewalPriceString: renewal };
}

/** The App Store redemption page with the code filled in. */
export function promoOfferUrl(code: string): string {
    return `https://apps.apple.com/redeem?ctx=offercodes&id=${APP_STORE_ID}&code=${encodeURIComponent(code)}`;
}

/**
 * Who sees the offer: accounts that had the free-Pro promo (created before it
 * ended), on iOS, with no real subscription, no open-ended comp and no other
 * server grant still running (a creator gift, a referral month, a win-back
 * month) — the expiry banner's cohort. Only after the promo has ended:
 * redeeming earlier would start the paid month on top of free days. An
 * unknown subscription state (RevenueCat unreachable) hides it, so a payer
 * whose status could not be read is never offered a discount they cannot use.
 */
export function shouldShowPromoOffer(args: {
    now?: Date;
    offer: PromoOffer | null;
    platformOS: string;
    customerInfo: { entitlements?: { active?: Record<string, unknown> } } | null;
    accountCreatedAt: Date | null;
    openEndedPro?: boolean;
    grantedProUntil?: Date | null;
}): boolean {
    const now = (args.now ?? new Date()).getTime();
    if (!args.offer || args.platformOS !== 'ios') return false;
    if (now < PROMO_ALL_PRO_END.getTime() || now >= args.offer.endsAt.getTime()) return false;
    if (!args.customerInfo || args.customerInfo.entitlements?.active?.['stash_ai_pro']) return false;
    if (args.openEndedPro) return false;
    if (args.grantedProUntil && args.grantedProUntil.getTime() > now) return false;
    return !!args.accountCreatedAt && args.accountCreatedAt.getTime() < PROMO_ALL_PRO_END.getTime();
}

/** "15 October" in the app language, read on the UK calendar the offer runs on. */
export function promoOfferEndLabel(endsAt: Date, language: string): string {
    const locale = language === 'en' ? 'en-GB' : language;
    try {
        return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'Europe/London' }).format(endsAt);
    } catch {
        try {
            return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(endsAt);
        } catch {
            return endsAt.toISOString().slice(0, 10);
        }
    }
}
