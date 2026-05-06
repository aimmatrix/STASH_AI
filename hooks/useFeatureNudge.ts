import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { hasSeenNudge, markNudgeSeen, trackNudgeShown, NudgeKey } from '../lib/featureNudges';

type Options = {
    enabled?: boolean;
    surface?: string;
};

type Result = {
    visible: boolean;
    dismiss: () => void;
    markActed: () => void;
};

export function useFeatureNudge(key: NudgeKey, opts: Options = {}): Result {
    const { user } = useAuth();
    const userId = user?.id ?? '';
    const enabled = opts.enabled !== false;

    // tri-state: null = checking, true = show, false = hide
    const [visible, setVisible] = useState<boolean>(false);
    const [checked, setChecked] = useState<boolean>(false);

    useEffect(() => {
        if (!userId || !enabled) {
            setVisible(false);
            setChecked(true);
            return;
        }
        let cancelled = false;
        (async () => {
            const seen = await hasSeenNudge(userId, key);
            if (cancelled) return;
            setVisible(!seen);
            setChecked(true);
            if (!seen) {
                trackNudgeShown(key, opts.surface ?? 'unknown');
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [userId, enabled, key, opts.surface]);

    const dismiss = useCallback(() => {
        setVisible(false);
        if (userId) {
            markNudgeSeen(userId, key, 'dismissed').catch(() => {});
        }
    }, [userId, key]);

    const markActed = useCallback(() => {
        setVisible(false);
        if (userId) {
            markNudgeSeen(userId, key, 'acted').catch(() => {});
        }
    }, [userId, key]);

    return { visible: checked && visible, dismiss, markActed };
}
