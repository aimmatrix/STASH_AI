import { MAIN_ACCOUNT_ID } from './statementAccountSelection';
import { isCountableSpend } from './transactionFilters';

/**
 * A lone account's page can stand in for the combined page only when it
 * shows money to spend. A savings page shows a balance (safe-to-spend leaves
 * savings out), so on its own it would leave Home with no daily figure.
 */
export function accountPageStandsAlone(page: { accountType?: string } | undefined): boolean {
    return !!page && page.accountType !== 'SAVINGS';
}

/**
 * The pages the home-screen widget offers. A savings page shows a balance,
 * not money to spend, so it stays off a widget whose gauge reads "Safe to
 * spend".
 */
export function widgetAccountPages<T extends { accountType?: string }>(pages: T[] | undefined): T[] | undefined {
    return pages?.filter(page => page.accountType !== 'SAVINGS');
}

/** A combined view only makes sense when there is more than one account.
 * Also normalises cached dashboard data created before this rule existed.
 */
export function accountPagerPages<T extends { kind?: string; accountType?: string }>(pages?: T[]): T[] | undefined {
    if (!pages?.length) return undefined;
    const accounts = pages.filter(page => page.kind === 'account');
    return accounts.length === 1 && accountPageStandsAlone(accounts[0]) ? accounts : pages;
}

/** Pager id of the main account (the manual wallet). UI-only, never a UUID. */
export const MAIN_ACCOUNT_PAGE_ID = MAIN_ACCOUNT_ID;

/**
 * The screen an account page opens: a card's own screen, or the bank account
 * screen (current and savings, manual or linked), where a manual account's
 * balance is changed. The main account and the combined page have no screen
 * of their own (the main account is updated by the check-in).
 */
export function accountPageHref(page: { id: string; kind?: string; accountType?: string }): string | null {
    if (page.kind !== 'account' || page.id === MAIN_ACCOUNT_PAGE_ID) return null;
    return page.accountType === 'CREDIT_CARD' ? `/credit-card/${page.id}` : `/bank-account/${page.id}`;
}

/**
 * The main account is an account too. It gets its own page only when the
 * user also has a bank account: a main account alone keeps the plain
 * safe-to-spend hero. Without this page, a main account plus one bank
 * account collapsed to the bank page and the main account could not be
 * reached (user report 2026-09-25). A zero wallet is not a signal (both
 * wallet columns default to 0), so it adds no page.
 */
export function withMainAccountPage<P>(
    bankPages: P[],
    walletBalance: number,
    makeMainPage: () => P,
): P[] {
    if (!bankPages.length || walletBalance === 0) return bankPages;
    return [makeMainPage(), ...bankPages];
}

/**
 * An account page's figure. A credit card's available credit and a savings
 * balance are shown as they are: borrowing headroom and savings are not
 * spending money (safe-to-spend leaves savings out of spendable cash), so
 * dividing them into "£X a day" contradicted the Total page. A current
 * account's balance is spread over the days left, and spreadDays drives the
 * footnote that says so.
 */
export function accountPageFigure(
    accountType: string | null | undefined,
    figureMajor: number,
    days: number,
): { amount: number; spreadDays?: number } {
    if (accountType === 'CREDIT_CARD' || accountType === 'SAVINGS') return { amount: Math.max(0, figureMajor) };
    return { amount: Math.max(0, figureMajor / days), spreadDays: days };
}

type LabelledPage = { kind?: string; label: string; accountType?: string; currency?: string };

/**
 * Identical account pages (same name + type + currency) get a 1-based
 * ordinal, e.g. the S-Pankki sandbox's three "Customer A" EUR current
 * accounts. Accounts that differ by type or currency stay unsuffixed (the
 * chip separates them). Runs over the main account page too, so a bank
 * row named like the main account no longer shows two identical pages.
 * Returns new page objects; the input is left untouched so the dashboard
 * can re-run it after a live rename of the main account.
 */
export function disambiguateAccountLabels<T extends LabelledPage>(pages: T[]): T[];
export function disambiguateAccountLabels<T extends LabelledPage>(pages: T[] | undefined): T[] | undefined;
export function disambiguateAccountLabels<T extends LabelledPage>(pages: T[] | undefined): T[] | undefined {
    if (!pages) return pages;
    const key = (page: T) => `${page.label}|${page.accountType}|${page.currency}`;
    const counts = new Map<string, number>();
    for (const page of pages) {
        if (page.kind === 'account') counts.set(key(page), (counts.get(key(page)) ?? 0) + 1);
    }
    const seen = new Map<string, number>();
    return pages.map(page => {
        if (page.kind !== 'account' || (counts.get(key(page)) ?? 0) < 2) return page;
        const n = (seen.get(key(page)) ?? 0) + 1;
        seen.set(key(page), n);
        return { ...page, label: `${page.label} ${n}` };
    });
}

/**
 * How the combined pager page is named. Its figure is deriveSafeToSpend's:
 * the stricter of the budget pace and the cash pace. When the budget is the
 * limit that figure can sit below any one account page (balance ÷ days), so
 * calling it "All accounts" read as broken maths (user report 2026-09-26:
 * £8.85 beside £37.54 and £27.40). It is "Your budget" then. With no budget
 * set there is no budget to name, so it stays "All accounts" and says it is
 * cash after bills.
 */
export function totalPageNaming(
    limitingConstraint: 'budget' | 'cash' | null | undefined,
    days: number,
    hasBudget: boolean,
): { label: string; basis: 'budget' | 'cash'; spreadDays: number } | { label: string } {
    if (limitingConstraint === 'cash') return { label: 'All accounts', basis: 'cash', spreadDays: days };
    if (!hasBudget) return { label: 'All accounts' };
    return { label: 'Your budget', basis: 'budget', spreadDays: days };
}

/**
 * Each account's countable spend this week, for its weekly allowance
 * (lib/weeklySafeToSpend.ts accountWeekFigure): split into before today and today,
 * keyed by bank account id. Rows with no account are the main account's (an expense
 * comes off its balance). The same countable-spend rule as the budget, and no FX: a
 * linked account's rows are in its own currency.
 */
export function weekSpendByAccount(
    rows: readonly { amount: number | string; created_at: string; bank_account_id?: string | null; category?: string | null }[],
    weekStart: Date,
    now: Date,
): Map<string, { before: number; today: number }> {
    const start = weekStart.getTime();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const out = new Map<string, { before: number; today: number }>();
    for (const t of rows) {
        if (!isCountableSpend(t as Parameters<typeof isCountableSpend>[0])) continue;
        const at = new Date(t.created_at).getTime();
        if (!(at >= start)) continue;
        const key = t.bank_account_id ?? MAIN_ACCOUNT_PAGE_ID;
        const bucket = out.get(key) ?? { before: 0, today: 0 };
        if (at >= todayStart) bucket.today += Math.abs(Number(t.amount));
        else bucket.before += Math.abs(Number(t.amount));
        out.set(key, bucket);
    }
    return out;
}
