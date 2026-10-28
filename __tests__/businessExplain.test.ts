import {
    assessAffordability,
    engineFigures,
    figuresNotFromEngine,
    forecastCash,
    templateExplainer,
    type AffordabilityResult,
    type BusinessInputs,
    type CompleteForecast,
    type Obligation,
} from '../lib/business';

const TODAY = '2026-10-28';

const bill = (id: string, label: string, pounds: number, dueDate: string, extra: Partial<Obligation> = {}): Obligation => ({
    id,
    direction: 'payment',
    label,
    amountPence: pounds * 100,
    currency: 'GBP',
    dueDate,
    repeat: 'none',
    nature: 'trading',
    confirmed: true,
    status: 'expected',
    ...extra,
});

const barber = (): BusinessInputs => ({
    currency: 'GBP',
    balance: { id: 'b', amountPence: 800_000, currency: 'GBP', asOf: TODAY },
    billsState: 'entered',
    obligations: [
        bill('rent', 'Shop rent', 1200, '2026-11-01'),
        bill('wages', 'Stylist wages', 900, '2026-11-08'),
        bill('supplies', 'Products and supplies', 350, '2026-11-12'),
        bill('utilities', 'Utilities', 200, '2026-11-16'),
        bill('card', 'Card machine', 150, '2026-11-21'),
        bill('wedding', 'Wedding party booking', 1500, '2026-11-14', { direction: 'receipt', confirmed: false }),
    ],
    reservesState: 'entered',
    reserves: [{ id: 'tax', label: 'Tax reserve', amountPence: 200_000, currency: 'GBP' }],
    bufferPence: 100_000,
});

const assess = (inputs: BusinessInputs, amount: number, date: string) =>
    assessAffordability(inputs, TODAY, { label: 'Chair', amountPence: amount * 100, date, repeat: 'none' }) as AffordabilityResult;

describe('template explainer (Atlas, no LLM)', () => {
    it('explains the £1,800 chair from the engine figures only', () => {
        const r = assess(barber(), 1800, '2026-11-04');
        const e = templateExplainer.explainAffordability(r);
        expect(e.headline).toBe('Yes. It leaves £400 above your protections.');
        expect(e.paragraphs[0]).toBe('Paying £1,800 for Chair on Wed 4 Nov leaves £400 above your protections at the lowest point, on Sat 21 Nov.');
        expect(e.paragraphs.join(' ')).toContain('£1,500 you might receive isn\'t counted');
        expect(e.figures).toContainEqual({ label: 'Free before this', value: '£2,200' });
        expect(e.source).toBe('template');
        expect(figuresNotFromEngine([e.headline, ...e.paragraphs].join(' '), engineFigures(r))).toEqual([]);
    });

    it('explains a gap with the first short day and the most that fits', () => {
        const withChair = barber();
        withChair.obligations.push(bill('chair', 'Chair', 1800, '2026-11-04'));
        const r = assess(withChair, 600, '2026-11-06');
        const e = templateExplainer.explainAffordability(r);
        expect(e.headline).toBe('Not yet. It would leave you £200 short.');
        expect(e.paragraphs[0]).toContain('The first short day is Mon 16 Nov.');
        expect(e.paragraphs[1]).toBe('The most you could spend on Fri 6 Nov and stay within them is £400.');
        expect(figuresNotFromEngine([e.headline, ...e.paragraphs].join(' '), engineFigures(r))).toEqual([]);
    });

    it('explains the overview from the same forecast', () => {
        const f = forecastCash(barber(), TODAY) as CompleteForecast;
        const e = templateExplainer.explainForecast(f);
        expect(e.headline).toBe('£2,200 is free after your bills and protections.');
        expect(figuresNotFromEngine([e.headline, ...e.paragraphs].join(' '), engineFigures(f))).toEqual([]);
    });

    it('never gives a verdict for incomplete figures', () => {
        const stale = { ...barber(), balance: { id: 'b', amountPence: 800_000, currency: 'GBP', asOf: '2026-10-01' } };
        const r = forecastCash(stale, TODAY);
        expect(r.status).toBe('incomplete');
        if (r.status !== 'incomplete') return;
        const e = templateExplainer.explainIncomplete(r);
        expect(e.headline).toBe("We can't answer yet.");
        expect(e.paragraphs).toContain('Your balance is from Thu 1 Oct, 27 days ago. Check your bank and update it.');
        expect(e.figures).toEqual([]);
    });

    it('catches a figure an LLM rephrasing invented', () => {
        const r = assess(barber(), 1800, '2026-11-04');
        const invented = 'You can afford the chair and still have £950 spare, plus your £400 headroom.';
        expect(figuresNotFromEngine(invented, engineFigures(r))).toEqual(['£950']);
    });
});
