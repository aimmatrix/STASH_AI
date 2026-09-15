// ============================================================================
// App-version comparison + "should we nudge this install" decision.
// ============================================================================
// PURE, dependency-free TypeScript — NO Deno globals, NO remote imports — so
// `notify-app-update` and the jest suite can share it. Keep it that way.
//
// Numeric rules are the same as lib/appUpdate.compareVersions: missing trailing
// segments count as 0, garbage input compares equal (fail closed — never nudge
// on a bad version string).

export const APP_STORE_ID = '6760971684';
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

function parseVersionSegments(input: string): number[] | null {
    const trimmed = input.trim().replace(/^v/i, '');
    if (!trimmed) return null;
    const parts = trimmed.split('.');
    const segments: number[] = [];
    for (const part of parts) {
        if (!/^\d+$/.test(part)) return null;
        segments.push(parseInt(part, 10));
    }
    return segments.length > 0 ? segments : null;
}

export function compareVersions(a: string, b: string): -1 | 0 | 1 {
    const segmentsA = parseVersionSegments(a);
    const segmentsB = parseVersionSegments(b);
    if (!segmentsA || !segmentsB) return 0;

    const len = Math.max(segmentsA.length, segmentsB.length);
    for (let i = 0; i < len; i++) {
        const na = segmentsA[i] ?? 0;
        const nb = segmentsB[i] ?? 0;
        if (na > nb) return 1;
        if (na < nb) return -1;
    }
    return 0;
}

export function isInstallBehindStore(installedVersion: string, storeVersion: string): boolean {
    if (!installedVersion || !storeVersion) return false;
    return compareVersions(installedVersion, storeVersion) < 0;
}

export interface AppUpdateProfile {
    userId: string;
    version: string | null;
    platform: string | null;
}

/**
 * Users who should get the "update available" push this run. Once per
 * store version (the unique key lives in app_update_nudge_log). iOS only —
 * there is no public unauthenticated Play Store version lookup.
 */
export function planAppUpdateNudges(input: {
    profiles: AppUpdateProfile[];
    storeVersion: string;
    alreadyNudged: Set<string>;
    optedOut: Set<string>;
    tokenUserIds: Set<string>;
}): string[] {
    const { storeVersion } = input;
    if (!storeVersion) return [];

    const out: string[] = [];
    for (const p of input.profiles) {
        if (p.platform !== 'ios') continue;
        if (!p.version) continue;
        if (!input.tokenUserIds.has(p.userId)) continue;
        if (input.optedOut.has(p.userId)) continue;
        if (input.alreadyNudged.has(p.userId)) continue;
        if (!isInstallBehindStore(p.version, storeVersion)) continue;
        out.push(p.userId);
    }
    return out;
}

export interface UpdatePushCopy { title: string; body: string }

export const APP_UPDATE_PUSH_COPY: Record<string, UpdatePushCopy> = {
    en: { title: 'Update available', body: 'A new version of Stash AI is ready. Update to get the latest fixes.' },
    ar: { title: 'يتوفر تحديث', body: 'إصدار جديد من Stash AI جاهز. حدّث للحصول على أحدث الإصلاحات.' },
    de: { title: 'Update verfügbar', body: 'Eine neue Version von Stash AI ist bereit. Aktualisiere für die neuesten Fixes.' },
    es: { title: 'Actualización disponible', body: 'Hay una nueva versión de Stash AI. Actualiza para obtener las últimas correcciones.' },
    fr: { title: 'Mise à jour disponible', body: 'Une nouvelle version de Stash AI est prête. Mets à jour pour les derniers correctifs.' },
    it: { title: 'Aggiornamento disponibile', body: 'È pronta una nuova versione di Stash AI. Aggiorna per le ultime correzioni.' },
    nl: { title: 'Update beschikbaar', body: 'Er is een nieuwe versie van Stash AI klaar. Update voor de laatste fixes.' },
    tr: { title: 'Güncelleme mevcut', body: 'Stash AI’nin yeni sürümü hazır. Son düzeltmeler için güncelle.' },
};

export function pickLang(language: string | null | undefined, available: Record<string, unknown>): string {
    const lang = (language || 'en').trim().toLowerCase().slice(0, 2);
    return lang && lang in available ? lang : 'en';
}

export function renderAppUpdatePush(language: string | null | undefined): UpdatePushCopy {
    const lang = pickLang(language, APP_UPDATE_PUSH_COPY);
    return APP_UPDATE_PUSH_COPY[lang] ?? APP_UPDATE_PUSH_COPY.en;
}
