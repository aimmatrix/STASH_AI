import { readSiriRequest, completeSiriRequest } from '../lib/siriMailbox';
const mockStore = new Map<string, string>();
jest.mock('@bacons/apple-targets', () => ({ ExtensionStorage: class {
    get(key: string) { return mockStore.get(key) ?? null; }
    set(key: string, value: string) { mockStore.set(key, value); }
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
it.each([
    { expiresAt: Date.now() - 1 }, { expiresAt: Date.now() + 1000000 },
    { action: 'delete-account' }, { id: 'wrong' }, { text: 1 }, { text: 'a'.repeat(501) },
])('rejects malformed or expired payloads: %p', override => {
    mockStore.set(key, JSON.stringify({ ...request(), ...override }));
    expect(readSiriRequest(id)).toBeNull();
});
it('rejects invalid JSON without breaking navigation', () => {
    mockStore.set(key, '{');
    expect(readSiriRequest(id)).toBeNull();
});
