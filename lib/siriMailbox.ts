import { ExtensionStorage } from '@bacons/apple-targets';
import { Platform } from 'react-native';

export interface SiriRequest {
    id: string;
    action: 'expense' | 'subscription' | 'safe-to-spend' | 'call-solon' | 'dictate-expense';
    text: string;
    expiresAt: number;
    /**
     * 2 = native writes a one-use acknowledgement once it has consumed the reply.
     * Missing on builds up to 2.2.8 (135), including the App Store's 2.2.6: this
     * JavaScript can reach those by OTA, so their handoff must keep working.
     */
    protocol?: number;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const storage = () => new ExtensionStorage('group.com.ammadd04.stashai');

export function readSiriRequest(id: string): SiriRequest | null {
    if (Platform.OS !== 'ios' || !UUID.test(id)) return null;
    try {
        const raw = storage().get(`siri_request_${id}`);
        if (!raw) return null;
        const request = JSON.parse(raw);
        if (request.id !== id || !['expense', 'subscription', 'safe-to-spend', 'call-solon', 'dictate-expense'].includes(request.action)
            || typeof request.text !== 'string' || request.text.length > 500
            || !Number.isFinite(request.expiresAt) || request.expiresAt <= Date.now()
            || request.expiresAt > Date.now() + 60_000
            || (request.protocol !== undefined && !Number.isInteger(request.protocol))) return null;
        return request;
    } catch { return null; }
}

export function completeSiriRequest(id: string, reply: string): boolean {
    if (!readSiriRequest(id)) return false;
    try {
        storage().set(`siri_result_${id}`, reply);
        return true;
    } catch { return false; }
}

/** One-use proof that native consumed the result, rather than cancelled. */
export function consumeSiriAcknowledgement(id: string): boolean {
    if (Platform.OS !== 'ios' || !UUID.test(id)) return false;
    try {
        const store = storage();
        const key = `siri_ack_${id}`;
        const raw = store.get(key);
        if (!raw) return false;
        store.remove(key);
        const expiresAt = Number(raw);
        const now = Date.now();
        return Number.isFinite(expiresAt) && expiresAt > now && expiresAt <= now + 60_000;
    } catch { return false; }
}
