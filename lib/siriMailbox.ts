import { ExtensionStorage } from '@bacons/apple-targets';
import { Platform } from 'react-native';

export interface SiriRequest {
    id: string;
    action: 'expense' | 'subscription' | 'safe-to-spend' | 'call-solon';
    text: string;
    expiresAt: number;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const storage = () => new ExtensionStorage('group.com.ammadd04.stashai');

export function readSiriRequest(id: string): SiriRequest | null {
    if (Platform.OS !== 'ios' || !UUID.test(id)) return null;
    try {
        const raw = storage().get(`siri_request_${id}`);
        if (!raw) return null;
        const request = JSON.parse(raw);
        if (request.id !== id || !['expense', 'subscription', 'safe-to-spend', 'call-solon'].includes(request.action)
            || typeof request.text !== 'string' || request.text.length > 500
            || !Number.isFinite(request.expiresAt) || request.expiresAt <= Date.now()
            || request.expiresAt > Date.now() + 60_000) return null;
        return request;
    } catch { return null; }
}

export function completeSiriRequest(id: string, reply: string): boolean {
    if (!readSiriRequest(id)) return false;
    storage().set(`siri_result_${id}`, reply);
    return true;
}
