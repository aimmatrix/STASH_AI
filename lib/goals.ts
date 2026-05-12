import { DeviceEventEmitter } from 'react-native';

export const GOALS_CHANGED_EVENT = 'goals:changed';
const INVITE_CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

type GoalsChangedReason =
    | 'created'
    | 'joined'
    | 'updated'
    | 'deleted'
    | 'contribution_changed'
    | 'membership_changed';

interface GoalsChangedPayload {
    goalId?: string;
    reason: GoalsChangedReason;
}

export function emitGoalsChanged(payload: GoalsChangedPayload) {
    DeviceEventEmitter.emit(GOALS_CHANGED_EVENT, payload);
}

export function generateInviteCodeFallback(length = 6) {
    let code = '';

    for (let i = 0; i < length; i += 1) {
        code += INVITE_CODE_CHARS[Math.floor(Math.random() * INVITE_CODE_CHARS.length)];
    }

    return code;
}
