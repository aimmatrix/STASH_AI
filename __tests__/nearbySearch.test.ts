import { executeNearbyFoodSearch } from '../supabase/functions/gemini-proxy/nearby';

const place = (id: string, open: boolean | null, extra: Record<string, unknown> = {}) => ({
    id, displayName: { text: id }, location: { latitude: 51.5, longitude: -0.1 },
    currentOpeningHours: open == null ? {} : { openNow: open },
    priceRange: { startPrice: { units: '10', currencyCode: 'GBP' } },
    businessStatus: 'OPERATIONAL', googleMapsUri: 'https://maps.google.com/?q=test',
    ...extra,
});
const fetchMock = jest.fn();
const originalFetch = global.fetch;
let sequence = 0;
const search = (args: Record<string, unknown> = {}, options: { halalOnly?: boolean } = {}) => executeNearbyFoodSearch(
    { query: `lunch test ${++sequence}`, ...args }, 51.5, -0.1, 'test-key', { askerCurrencyCode: 'GBP', ...options },
);
beforeEach(() => {
    global.fetch = fetchMock;
    fetchMock.mockReset();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { global.fetch = originalFetch; jest.restoreAllMocks(); });
const returns = (places: unknown[]) => fetchMock.mockResolvedValue({ ok: true, json: async () => ({ places }) });

it('ranks open venues before unknown and closed, without exceeding the budget', async () => {
    returns([
        place('closed-cheap', false, { priceRange: { startPrice: { units: '5', currencyCode: 'GBP' } } }),
        place('unknown', null), place('open', true),
        place('open-expensive', true, { priceRange: { startPrice: { units: '50', currencyCode: 'GBP' } } }),
    ]);
    const result = await search({ max_price: 15 });
    expect(result.places_data?.venues.map(v => v.id)).toEqual(['open', 'unknown', 'closed-cheap']);
    expect((result.model_payload.venues as any[]).map(v => v.open_now)).toEqual([true, null, false]);
    const request = fetchMock.mock.calls[0][1];
    expect(request.headers['X-Goog-FieldMask']).toContain('places.currentOpeningHours.nextCloseTime');
    expect(request.headers['X-Goog-FieldMask']).toContain('places.businessStatus');
});

it('does not let five cheaper closed venues push an open option off the card', async () => {
    returns([...Array.from({ length: 6 }, (_, i) => place(`closed-${i}`, false)), place('open', true)]);
    expect((await search()).places_data?.venues[0].id).toBe('open');
});

it('excludes permanently/temporarily closed and future-opening businesses', async () => {
    returns([
        place('permanent', true, { businessStatus: 'CLOSED_PERMANENTLY' }),
        place('temporary', true, { businessStatus: 'CLOSED_TEMPORARILY' }),
        place('future', null, { businessStatus: 'FUTURE_OPENING' }),
        place('operational', true),
    ]);
    expect((await search()).places_data?.venues.map(v => v.id)).toEqual(['operational']);
});

it('keeps an explicit open-now filter during the wider retry and reports no match honestly', async () => {
    returns([place('closed', false), place('unknown', null)]);
    const result = await search({ open_now: true });
    expect(result.places_data).toBeNull();
    expect(result.model_payload.note).toContain('No confirmed open venues');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [, request] of fetchMock.mock.calls) expect(JSON.parse(request.body).openNow).toBe(true);
});

it('retains the original hours timestamp when a search uses cached data', async () => {
    returns([place('open', true)]);
    const args = { query: `cached lunch ${++sequence}` };
    const first = await search(args);
    const second = await search(args);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(second.places_data?.fetched_at).toBe(first.places_data?.fetched_at);
});

it('carries known closing times into both the card and model response', async () => {
    const nextCloseTime = '2026-09-06T23:00:00Z';
    returns([place('open', true, { currentOpeningHours: { openNow: true, nextCloseTime } })]);
    const result = await search();
    expect(result.places_data?.venues[0].next_close_at).toBe(nextCloseTime);
    expect((result.model_payload.venues as any[])[0].next_close_at).toBe(nextCloseTime);
});

it('refreshes cached hours once the next known opening/closing time has passed', async () => {
    const now = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(now);
    returns([place('open', true, { currentOpeningHours: { openNow: true, nextCloseTime: new Date(now + 60_000).toISOString() } })]);
    const args = { query: `transition lunch ${++sequence}` };
    await search(args);
    (Date.now as jest.Mock).mockReturnValue(now + 61_000);
    returns([place('closed', false)]);
    expect((await search(args)).places_data?.venues[0].open_now).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
});

it.each(['coffee', 'bakery', 'dessert', 'chicken sandwich and coffee', 'burger restaurant'])(
    'keeps the halal constraint for %s, including a relaxed retry', async category => {
        fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ places: [] }) });
        returns([place('match', true)]);
        const result = await search({ query: `${category} dietary-test-${++sequence}` }, { halalOnly: true });
        expect(fetchMock).toHaveBeenCalledTimes(2);
        for (const [, request] of fetchMock.mock.calls) {
            expect(JSON.parse(request.body).textQuery).toMatch(/halal/i);
        }
        expect(result.places_data?.halal_filter).toBe(true);
        expect(result.model_payload.note).toContain('not verified halal venues');
    },
);

it('preserves halal and open-now constraints together when nothing matches', async () => {
    returns([]);
    const result = await search({ query: `burger dietary-empty-${++sequence}`, open_now: true, max_price: 10 }, { halalOnly: true });
    expect(result.places_data).toBeNull();
    for (const [, request] of fetchMock.mock.calls) {
        const body = JSON.parse(request.body);
        expect(body.textQuery).toMatch(/halal/i);
        expect(body.openNow).toBe(true);
    }
    expect(result.model_payload.note).toContain('never suggest non-halal venues');
});

it('never reuses an unrestricted cached search after halal is enabled', async () => {
    returns([place('match', true)]);
    const args = { query: `coffee cache-policy-${++sequence}` };
    const unrestricted = await search(args);
    const constrained = await search(args, { halalOnly: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(unrestricted.places_data?.halal_filter).toBe(false);
    expect(constrained.places_data?.halal_filter).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).textQuery).toMatch(/^halal /);
});
