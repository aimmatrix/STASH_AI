import { halalSearchQuery, queryRequestsHalal, resolveNearbyHalal } from '../supabase/functions/_shared/nearbyHalal';

const reader = (data: { dietary_halal?: unknown } | null, error: unknown = null) => {
    const maybeSingle = jest.fn().mockResolvedValue({ data, error });
    const eq = jest.fn().mockReturnValue({ maybeSingle });
    const select = jest.fn().mockReturnValue({ eq });
    return { from: jest.fn().mockReturnValue({ select }), eq, maybeSingle };
};

it('enforces the saved preference even if the client has not loaded it', async () => {
    const client = reader({ dietary_halal: true });
    expect(await resolveNearbyHalal(client, 'asker', undefined, 'fast food')).toBe(true);
    expect(client.eq).toHaveBeenCalledWith('id', 'asker');
});
it('respects a confirmed off preference', async () => {
    expect(await resolveNearbyHalal(reader({ dietary_halal: false }), 'asker', false, 'coffee')).toBe(false);
});
it.each([null, {}, { dietary_halal: 'true' }])('does not convert unknown profile %p to unfiltered search', async data => {
    expect(await resolveNearbyHalal(reader(data), 'asker', false, 'food')).toBeNull();
});
it('does not drop the setting after a profile lookup error', async () => {
    expect(await resolveNearbyHalal(reader(null, new Error('offline')), 'asker', false, 'food')).toBeNull();
});
it('keeps a just-selected opt-in during a profile save or outage', async () => {
    const client = reader(null, new Error('offline'));
    expect(await resolveNearbyHalal(client, 'asker', true, 'coffee')).toBe(true);
    expect(client.from).not.toHaveBeenCalled();
});
it.each(['halal burgers', 'halaal coffee', 'halāl food', 'مطعم حلال'])(
    'preserves the typed requirement independently of model arguments: %s', async text => {
        expect(queryRequestsHalal(text)).toBe(true);
        expect(await resolveNearbyHalal(reader(null), 'asker', false, text)).toBe(true);
    },
);
it.each(['non-halal burgers', "I don't need halal", 'nonhalal food', 'not halal'])(
    'does not label a negative request as a halal constraint: %s', text => expect(queryRequestsHalal(text)).toBe(false),
);
it.each(['coffee', 'bakery', 'chicken sandwich and coffee', 'dessert', 'ice cream', 'burger restaurant'])(
    'applies the saved constraint to %s', query => expect(halalSearchQuery(query, true)).toEqual({ query: `halal ${query}`, filtered: true }),
);
it('keeps one halal keyword and removes contradictory model wording', () => {
    expect(halalSearchQuery('halal burgers', true).query).toBe('halal burgers');
    expect(halalSearchQuery('non-halal burgers', true).query).toBe('halal burgers');
});
