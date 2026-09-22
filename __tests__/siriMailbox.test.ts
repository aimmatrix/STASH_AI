import { readSiriRequest, completeSiriRequest, consumeSiriAcknowledgement } from '../lib/siriMailbox';
const mockStore = new Map<string, string>();
jest.mock('@bacons/apple-targets', () => ({ ExtensionStorage: class {
    get(key: string) { return mockStore.get(key) ?? null; }
    set(key: string, value: string) { mockStore.set(key, value); }
    remove(key: string) { mockStore.delete(key); }
} }));
const id = '12345678-1234-1234-1234-123456789012';
const key = `siri_request_${id}`;
const request = () => ({ id, action: 'expense', text: '£10 at Tesco', expiresAt: Date.now() + 55000 });
beforeEach(() => mockStore.clear());
it('requires the native mailbox entry rather than trusting a URL', () => {
    expect(readSiriRequest(id)).toBeNull();
    expect(readSiriRequest('../../expense')).toBeNull();
    expect(completeSiriRequest(id, 'Logged')).toBe(false);
});
it('accepts a live request and returns its spoken result', () => {
    mockStore.set(key, JSON.stringify(request()));
    expect(readSiriRequest(id)?.action).toBe('expense');
    expect(completeSiriRequest(id, 'Logged')).toBe(true);
    expect(mockStore.get(`siri_result_${id}`)).toBe('Logged');
});
it('returns false when the result mailbox cannot be written', () => {
    mockStore.set(key, JSON.stringify(request()));
    const write = jest.spyOn(mockStore, 'set').mockImplementation(() => { throw new Error('disk full'); });
    expect(completeSiriRequest(id, 'Logged')).toBe(false);
    write.mockRestore();
});
it.each([
    { expiresAt: Date.now() - 1 }, { expiresAt: Date.now() + 1000000 },
    { action: 'delete-account' }, { id: 'wrong' }, { text: 1 }, { text: 'a'.repeat(501) },
    { protocol: 'two' }, { protocol: 1.5 },
])('rejects malformed or expired payloads: %p', override => {
    mockStore.set(key, JSON.stringify({ ...request(), ...override }));
    expect(readSiriRequest(id)).toBeNull();
});
it('rejects invalid JSON without breaking navigation', () => {
    mockStore.set(key, '{');
    expect(readSiriRequest(id)).toBeNull();
});

it('requires an explicit native acknowledgement and consumes it only once', () => {
    expect(consumeSiriAcknowledgement(id)).toBe(false);
    mockStore.set(`siri_ack_${id}`, String(Date.now() + 55000));
    expect(consumeSiriAcknowledgement(id)).toBe(true);
    expect(consumeSiriAcknowledgement(id)).toBe(false);
});
it.each(['invalid', 'Infinity', '', String(Date.now() - 1000), String(Date.now() + 1000000)])('rejects invalid acknowledgement expiry %s', value => {
    mockStore.set(`siri_ack_${id}`, value);
    expect(consumeSiriAcknowledgement(id)).toBe(false);
});
it('carries the native handoff protocol, defaulting older builds to none', () => {
    mockStore.set(key, JSON.stringify({ ...request(), protocol: 2 }));
    expect(readSiriRequest(id)?.protocol).toBe(2);
    mockStore.set(key, JSON.stringify(request()));
    expect(readSiriRequest(id)?.protocol).toBeUndefined();
});
