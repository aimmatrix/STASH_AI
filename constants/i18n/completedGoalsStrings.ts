// constants/i18n/completedGoalsStrings.ts
//
// Goals tab: reached goals are hidden behind one quiet "Completed (N)" row
// (app/(tabs)/goals/index.tsx). "Completed" itself is a generic source that
// already lives in feedbackStrings, so it is deliberately NOT repeated here.
// English-source-keyed like every other module (see autoStrings.ts).

import type { LanguageCode } from './languages';

export const COMPLETED_GOALS_UI_STRINGS = [
    'Hide completed',
    'Reached goals are kept until their auto-archive date. Tap one to change that.',
    'Every goal reached',
    'Set your next one.',
] as const;

export const COMPLETED_GOALS_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Hide completed': 'إخفاء المكتملة',
        'Reached goals are kept until their auto-archive date. Tap one to change that.': 'تبقى الأهداف المحققة حتى تاريخ أرشفتها التلقائية. اضغط على أحدها لتغيير ذلك.',
        'Every goal reached': 'حققت كل أهدافك',
        'Set your next one.': 'حدد هدفك التالي.',
    },
    de: {
        'Hide completed': 'Abgeschlossene ausblenden',
        'Reached goals are kept until their auto-archive date. Tap one to change that.': 'Erreichte Ziele bleiben bis zu ihrem automatischen Archivierungsdatum erhalten. Tippe auf eines, um das zu ändern.',
        'Every goal reached': 'Alle Ziele erreicht',
        'Set your next one.': 'Setz dir das nächste.',
    },
    fr: {
        'Hide completed': 'Masquer les terminés',
        'Reached goals are kept until their auto-archive date. Tap one to change that.': "Les objectifs atteints sont conservés jusqu'à leur date d'archivage automatique. Touche-en un pour changer ça.",
        'Every goal reached': 'Tous tes objectifs sont atteints',
        'Set your next one.': 'Fixe-toi le prochain.',
    },
    es: {
        'Hide completed': 'Ocultar completados',
        'Reached goals are kept until their auto-archive date. Tap one to change that.': 'Los objetivos alcanzados se conservan hasta su fecha de archivo automático. Toca uno para cambiarlo.',
        'Every goal reached': 'Todos los objetivos alcanzados',
        'Set your next one.': 'Fija el siguiente.',
    },
    it: {
        'Hide completed': 'Nascondi completati',
        'Reached goals are kept until their auto-archive date. Tap one to change that.': 'Gli obiettivi raggiunti restano fino alla data di archiviazione automatica. Toccane uno per cambiarla.',
        'Every goal reached': 'Tutti gli obiettivi raggiunti',
        'Set your next one.': 'Imposta il prossimo.',
    },
    nl: {
        'Hide completed': 'Voltooide verbergen',
        'Reached goals are kept until their auto-archive date. Tap one to change that.': 'Behaalde doelen blijven bewaard tot hun automatische archiefdatum. Tik op een doel om dat te wijzigen.',
        'Every goal reached': 'Alle doelen behaald',
        'Set your next one.': 'Stel je volgende in.',
    },
    tr: {
        'Hide completed': 'Tamamlananları gizle',
        'Reached goals are kept until their auto-archive date. Tap one to change that.': 'Ulaşılan hedefler otomatik arşiv tarihine kadar saklanır. Değiştirmek için birine dokun.',
        'Every goal reached': 'Tüm hedeflerine ulaştın',
        'Set your next one.': 'Sıradakini belirle.',
    },
};
