/** A combined view only makes sense when there is more than one account.
 * Also normalises cached dashboard data created before this rule existed.
 */
export function accountPagerPages<T extends { kind?: string }>(pages?: T[]): T[] | undefined {
    if (!pages?.length) return undefined;
    const accounts = pages.filter(page => page.kind === 'account');
    return accounts.length === 1 ? accounts : pages;
}
