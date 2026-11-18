// Review fix 5 (18 Nov 2026): the XR4 reviewer's fixture (their scratch `rx.ts`), kept for the review-fix-5 tests and sweeps. Refunds of an
// earlier purchase, an in-week part refund, a refund bigger than any purchase, two refunds for one purchase, a refund from a shop never
// bought from, H&M/Zara, PayPal and Square processor refunds, a Tesco Bank refund, interest, own-account and card transfers, cash, two banks,
// and the look-alikes: Tesco / Express / PFS / Petrol / Bank / Mobile, Boots / Opticians / Pharmacy, Amazon / Prime / Fresh / AMZN Mktp,
// Uber Eats / Trip / One, Apple Store / Apple.com/bill / Applebee's, Sainsbury's / Bank, M&S / Bank, John Lewis / Finance, Shell / Shell
// Energy, Sky / Skyscanner, Co-op / Bank / Funeralcare, O2, 7-Eleven. "Today" is Tue 10 Nov 2026; the week starts Mon 9 Nov.
import { person, t } from './reviewX4';
import type { IsoDay, UserState } from '../../src/types';

export { person, t };

/** `mon` is the week's first counted day, `tue` today. */
export function looksAlike(st: Pick<UserState, 'txns'>, mon: IsoDay, tue: IsoDay): void {
  st.txns.push(
    // refunds
    t('x_argos', '2026-10-20', -4500, 'ARGOS LTD', { category: 'Shopping' }),
    t('x_argos_r', mon, 4500, 'ARGOS REFUND', { type: 'refund', category: 'Shopping' }), // earlier purchase
    t('x_next', mon, -6000, 'NEXT RETAIL', { category: 'Shopping' }),
    t('x_next_r', tue, 2000, 'NEXT REFUND', { type: 'refund', category: 'Shopping' }), // in-period part refund
    t('x_jl', '2026-10-30', -1000, 'JOHN LEWIS', { category: 'Shopping' }),
    t('x_jl_r', tue, 5000, 'JOHN LEWIS REFUND', { type: 'refund', category: 'Shopping' }), // larger than any purchase
    t('x_jlf', mon, -2000, 'JOHN LEWIS FINANCE', { category: 'Bills' }),
    t('x_asos', mon, -8000, 'ASOS.COM', { category: 'Shopping' }),
    t('x_asos_r1', mon, 3000, 'ASOS REFUND', { type: 'refund', category: 'Shopping' }),
    t('x_asos_r2', tue, 2000, 'ASOS REFUND', { type: 'refund', category: 'Shopping' }), // two refunds for one purchase
    t('x_self_r', mon, 2500, 'SELFRIDGES REFUND', { type: 'refund', category: 'Shopping' }), // never bought from
    t('x_hm', '2026-10-25', -3000, 'H&M', { category: 'Shopping' }),
    t('x_zara', mon, -2000, 'ZARA UK', { category: 'Shopping' }),
    t('x_hm_r', tue, 2000, 'H&M REFUND', { type: 'refund', category: 'Shopping' }),
    // processors (one first word, different shops)
    t('x_pp_ebay', mon, -2500, 'PAYPAL *EBAY', { category: 'Shopping' }),
    t('x_pp_depop_r', tue, 2500, 'PAYPAL *DEPOP REFUND', { type: 'refund', category: 'Shopping' }),
    t('x_sq_cafe', mon, -450, 'SQ *CAFE BLUE', { category: 'Food' }),
    t('x_sq_bak_r', tue, 450, 'SQ *BAKERY BROWN REFUND', { type: 'refund', category: 'Food' }),
    t('x_tbank_r', tue, 1500, 'TESCO BANK REFUND', { type: 'refund', category: 'Bills' }),
    // unmatched credit, transfers, cash, card payment
    t('x_int', mon, 112, 'CREDIT INTEREST', { type: 'bacs' }),
    t('x_so', mon, -10000, 'TO SAVER', { type: 'transfer_own' }),
    t('x_si', mon, 10000, 'FROM CURRENT', { type: 'transfer_own', account: 'acc_chase_sav' }),
    t('x_cc_o', tue, -5000, 'PLAID CREDIT CARD PAYMENT', { type: 'transfer_own', account: 'acc_plaid_chk' }),
    t('x_cc_i', tue, 5000, 'PAYMENT RECEIVED THANK YOU', { type: 'transfer_own', account: 'acc_plaid_cc', onCard: true }),
    t('x_cash', tue, -1500, 'cash lunch', { type: 'cash_manual', category: 'Food' }),
    // look-alikes
    t('x_tesco', mon, -3249, 'TESCO STORES 3317', { category: 'Food' }),
    t('x_texp', tue, -650, 'TESCO EXPRESS 2231', { category: 'Food' }),
    t('x_tpfs', mon, -4500, 'TESCO PFS 4421', { category: 'Transport' }),
    t('x_tpet', tue, -3000, 'TESCO PETROL', { category: 'Transport' }),
    t('x_tbank', mon, -15000, 'TESCO BANK LOAN', { category: 'Bills' }),
    t('x_tmob', mon, -1200, 'TESCO MOBILE', { category: 'Bills' }),
    t('x_boots', tue, -650, 'BOOTS', { category: 'Health' }),
    t('x_bootsopt', tue, -12000, 'BOOTS OPTICIANS', { category: 'Health' }),
    t('x_bootsph', mon, -899, 'BOOTS PHARMACY', { category: 'Health' }),
    t('x_amz', mon, -1999, 'AMAZON.CO.UK*2H7KL', { category: 'Shopping' }),
    t('x_prime', mon, -899, 'AMAZON PRIME', { category: 'Subscriptions' }),
    t('x_fresh', tue, -3500, 'AMAZON FRESH', { category: 'Food' }),
    t('x_amzn', tue, -1250, 'AMZN MKTP UK*AB12C', { category: 'Shopping' }),
    t('x_ubereats', mon, -2350, 'UBER *EATS', { category: 'Food' }),
    t('x_ubertrip', tue, -1275, 'UBER *TRIP', { category: 'Transport' }),
    t('x_uberone', mon, -499, 'UBER ONE', { category: 'Subscriptions' }),
    t('x_applebill', mon, -299, 'APPLE.COM/BILL', { category: 'Subscriptions' }),
    t('x_applestore', tue, -9900, 'APPLE STORE R245', { category: 'Shopping' }),
    t('x_applebees', mon, -2500, "APPLEBEE'S", { category: 'Food' }),
    t('x_sains', mon, -2100, 'SAINSBURYS S/MKTS', { category: 'Food' }),
    t('x_sainsbank', mon, -5000, 'SAINSBURYS BANK', { category: 'Bills' }),
    t('x_ms', tue, -1200, 'M&S SIMPLY FOOD', { category: 'Food' }),
    t('x_msbank', mon, -3000, 'M&S BANK', { category: 'Bills' }),
    t('x_shell', mon, -5000, 'SHELL 1234', { category: 'Transport' }),
    t('x_shellen', mon, -6000, 'SHELL ENERGY', { category: 'Bills' }),
    t('x_sky', mon, -4500, 'SKY DIGITAL', { category: 'Bills' }),
    t('x_skysc', tue, -300, 'SKYSCANNER', { category: 'Other' }),
    t('x_coop', mon, -899, 'CO-OP GROUP FOOD', { category: 'Food' }),
    t('x_coopbank', mon, -1000, 'CO-OP BANK', { category: 'Bills' }),
    t('x_coopfun', mon, -50000, 'CO-OP FUNERALCARE', { category: 'Other' }),
    t('x_o2', mon, -1500, 'O2 UK', { category: 'Bills' }),
    t('x_7e', tue, -320, '7-ELEVEN', { category: 'Food' }),
  );
}

/** A person with the look-alikes fixture in place of this week's seeded payments. */
export async function lookAlikes(o: Parameters<typeof person>[0] = {}) {
  const w = await person(o);
  const s0 = w.snap();
  w.edit((st) => { st.txns = st.txns.filter((x) => x.date < s0.plan.countFrom && !x.id.startsWith('x_')); looksAlike(st, s0.plan.countFrom, s0.today); });
  return w;
}
