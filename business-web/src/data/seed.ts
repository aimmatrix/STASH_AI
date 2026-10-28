import type { BusinessInputs, Obligation } from '@business';
import { addDays } from '../dates';
import type { Business } from './types';

export const DEMO_BUSINESS_ID = 'demo-barber';

/**
 * The plan §4 barber, dated from today so the balance is never stale:
 * £8,000 cash, £2,000 tax reserve, £2,800 of bills in the next 30 days,
 * £1,000 buffer, and a possible £1,500 booking that is not confirmed.
 * Illustrative only — not a real customer.
 */
export function demoBusiness(createdAt: string): Business {
    return { id: DEMO_BUSINESS_ID, tradingName: 'Fade & Co. Barbers', entityType: 'sole_trader', currency: 'GBP', createdAt, isDemo: true };
}

export function demoInputs(today: string): BusinessInputs {
    const bill = (id: string, label: string, pounds: number, inDays: number, extra: Partial<Obligation> = {}): Obligation => ({
        id,
        direction: 'payment',
        label,
        amountPence: pounds * 100,
        currency: 'GBP',
        dueDate: addDays(today, inDays),
        repeat: 'none',
        nature: 'trading',
        confirmed: true,
        status: 'expected',
        reserveId: null,
        ...extra,
    });
    return {
        currency: 'GBP',
        balance: { id: 'demo-balance', amountPence: 800_000, currency: 'GBP', asOf: today },
        billsState: 'entered',
        obligations: [
            bill('demo-rent', 'Shop rent', 1200, 4),
            bill('demo-wages', 'Stylist wages', 900, 11),
            bill('demo-supplies', 'Products and supplies', 350, 15),
            bill('demo-utilities', 'Electricity and water', 200, 19),
            bill('demo-card', 'Card machine and booking app', 150, 24),
            bill('demo-wedding', 'Wedding party booking', 1500, 17, { direction: 'receipt', confirmed: false }),
        ],
        reservesState: 'entered',
        reserves: [{ id: 'demo-tax', label: 'Tax reserve', amountPence: 200_000, currency: 'GBP' }],
        bufferPence: 100_000,
    };
}
