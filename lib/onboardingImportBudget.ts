/**
 * Income + scaling decision for the onboarding statement-import budget.
 *
 * History: the inline version fell back to a placeholder income of 1 when
 * neither the user nor the statement analysis provided an income figure, then
 * capped the AI budget to "income" — scaling every category down to £0
 * (reported live 2026-08-27: a lump-funded student who skipped the optional
 * income field got £0/£0/£0 recommendations). With no income signal the AI
 * split must stand on its own: no cap, percentages read against the budget's
 * own total.
 */
export type ImportBudgetBasis = {
    /** Resolved income: user's figure first, else AI estimate, else 0. */
    income: number;
    /** Multiplier to apply to every budget amount/category (1 = no cap). */
    scale: number;
    /** Denominator for percentage displays; never 0 unless the budget is empty. */
    pctBase: number;
};

export function resolveImportBudgetBasis(
    userIncomeRaw: string | number | null | undefined,
    aiIncomeEstimate: number | null | undefined,
    budgetTotal: number,
): ImportBudgetBasis {
    const userIncome = typeof userIncomeRaw === 'number'
        ? (Number.isFinite(userIncomeRaw) ? userIncomeRaw : 0)
        : parseFloat(String(userIncomeRaw ?? '')) || 0;
    const aiIncome = Number(aiIncomeEstimate) || 0;
    const income = userIncome > 0 ? userIncome : (aiIncome > 0 ? aiIncome : 0);

    const scale = income > 0 && budgetTotal > income ? income / budgetTotal : 1;
    const pctBase = income > 0 ? income : budgetTotal;
    return { income, scale, pctBase };
}
