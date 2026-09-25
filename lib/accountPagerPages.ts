import { MAIN_ACCOUNT_ID } from './statementAccountSelection';

/** A combined view only makes sense when there is more than one account.
 * Also normalises cached dashboard data created before this rule existed.
 */
export function accountPagerPages<T extends { kind?: string }>(pages?: T[]): T[] | undefined {
    if (!pages?.length) return undefined;
    const accounts = pages.filter(page => page.kind === 'account');
    return accounts.length === 1 ? accounts : pages;
}

/** Pager id of the main account (the manual wallet). UI-only, never a UUID. */
export const MAIN_ACCOUNT_PAGE_ID = MAIN_ACCOUNT_ID;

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
