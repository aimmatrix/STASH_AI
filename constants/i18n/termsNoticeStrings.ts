// constants/i18n/termsNoticeStrings.ts
//
// Copy for the one-time "We've updated our Terms" sheet on Home
// (components/TermsUpdatedNotice.tsx). "Got it" is a generic string that already exists
// elsewhere, so it is deliberately not redeclared here: a feature module may only add its
// own sources.
//
// English-source-keyed like every other module here (see autoStrings.ts for the merge
// order). The brand names Stash and Stash Pro are never translated.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const TERMS_NOTICE_UI_STRINGS = [
    "We've updated our Terms",
    "Here's what changed for you.",
    '14 days of Stash Pro, free',
    'No card. Nothing to pay.',
    'Then, adding new things needs Pro',
    'New expenses, scans, plans, bills and goals.',
    'Your records stay yours',
    'See, edit and export them any time.',
    'Read the Terms',
] as const;

export const TERMS_NOTICE_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        "We've updated our Terms": 'حدّثنا شروطنا',
        "Here's what changed for you.": 'إليك ما تغيّر بالنسبة لك.',
        '14 days of Stash Pro, free': '14 يومًا من Stash Pro مجانًا',
        'No card. Nothing to pay.': 'بلا بطاقة. لا شيء لتدفعه.',
        'Then, adding new things needs Pro': 'بعد ذلك، تحتاج إضافة أشياء جديدة إلى Pro',
        'New expenses, scans, plans, bills and goals.': 'المصروفات والمسوحات والخطط والفواتير والأهداف الجديدة.',
        'Your records stay yours': 'سجلاتك تبقى لك',
        'See, edit and export them any time.': 'اعرضها وعدّلها وصدّرها في أي وقت.',
        'Read the Terms': 'اقرأ الشروط',
    },
    de: {
        "We've updated our Terms": 'Wir haben unsere Nutzungsbedingungen aktualisiert',
        "Here's what changed for you.": 'Das ändert sich für dich.',
        '14 days of Stash Pro, free': '14 Tage Stash Pro, kostenlos',
        'No card. Nothing to pay.': 'Keine Karte. Nichts zu zahlen.',
        'Then, adding new things needs Pro': 'Danach brauchst du Pro, um Neues hinzuzufügen',
        'New expenses, scans, plans, bills and goals.': 'Neue Ausgaben, Scans, Pläne, Rechnungen und Ziele.',
        'Your records stay yours': 'Deine Einträge bleiben deine',
        'See, edit and export them any time.': 'Jederzeit ansehen, bearbeiten und exportieren.',
        'Read the Terms': 'Bedingungen lesen',
    },
    es: {
        "We've updated our Terms": 'Hemos actualizado nuestros Términos',
        "Here's what changed for you.": 'Esto es lo que cambia para ti.',
        '14 days of Stash Pro, free': '14 días de Stash Pro, gratis',
        'No card. Nothing to pay.': 'Sin tarjeta. Nada que pagar.',
        'Then, adding new things needs Pro': 'Después, añadir cosas nuevas requiere Pro',
        'New expenses, scans, plans, bills and goals.': 'Nuevos gastos, escaneos, planes, facturas y metas.',
        'Your records stay yours': 'Tus registros siguen siendo tuyos',
        'See, edit and export them any time.': 'Míralos, edítalos y expórtalos cuando quieras.',
        'Read the Terms': 'Leer los Términos',
    },
    fr: {
        "We've updated our Terms": 'Nous avons mis à jour nos Conditions',
        "Here's what changed for you.": 'Voici ce qui change pour toi.',
        '14 days of Stash Pro, free': '14 jours de Stash Pro, gratuits',
        'No card. Nothing to pay.': 'Pas de carte. Rien à payer.',
        'Then, adding new things needs Pro': 'Ensuite, ajouter du nouveau nécessite Pro',
        'New expenses, scans, plans, bills and goals.': 'Nouvelles dépenses, scans, plans, factures et objectifs.',
        'Your records stay yours': 'Tes données restent à toi',
        'See, edit and export them any time.': 'Consulte-les, modifie-les et exporte-les à tout moment.',
        'Read the Terms': 'Lire les Conditions',
    },
    it: {
        "We've updated our Terms": 'Abbiamo aggiornato i nostri Termini',
        "Here's what changed for you.": 'Ecco cosa cambia per te.',
        '14 days of Stash Pro, free': '14 giorni di Stash Pro, gratis',
        'No card. Nothing to pay.': 'Nessuna carta. Niente da pagare.',
        'Then, adding new things needs Pro': 'Poi, per aggiungere cose nuove serve Pro',
        'New expenses, scans, plans, bills and goals.': 'Nuove spese, scansioni, piani, bollette e obiettivi.',
        'Your records stay yours': 'I tuoi dati restano tuoi',
        'See, edit and export them any time.': 'Vedili, modificali ed esportali quando vuoi.',
        'Read the Terms': 'Leggi i Termini',
    },
    nl: {
        "We've updated our Terms": 'We hebben onze Voorwaarden bijgewerkt',
        "Here's what changed for you.": 'Dit verandert er voor jou.',
        '14 days of Stash Pro, free': '14 dagen Stash Pro, gratis',
        'No card. Nothing to pay.': 'Geen kaart. Niets te betalen.',
        'Then, adding new things needs Pro': 'Daarna heb je Pro nodig om nieuwe dingen toe te voegen',
        'New expenses, scans, plans, bills and goals.': 'Nieuwe uitgaven, scans, plannen, rekeningen en doelen.',
        'Your records stay yours': 'Je gegevens blijven van jou',
        'See, edit and export them any time.': 'Bekijk, bewerk en exporteer ze wanneer je wilt.',
        'Read the Terms': 'Lees de Voorwaarden',
    },
    tr: {
        "We've updated our Terms": 'Koşullarımızı güncelledik',
        "Here's what changed for you.": 'Senin için değişenler şunlar.',
        '14 days of Stash Pro, free': '14 gün Stash Pro, ücretsiz',
        'No card. Nothing to pay.': 'Kart yok. Ödeme yok.',
        'Then, adding new things needs Pro': 'Sonrasında yeni şeyler eklemek için Pro gerekir',
        'New expenses, scans, plans, bills and goals.': 'Yeni harcamalar, taramalar, planlar, faturalar ve hedefler.',
        'Your records stay yours': 'Kayıtların senin kalır',
        'See, edit and export them any time.': 'İstediğin zaman gör, düzenle ve dışa aktar.',
        'Read the Terms': 'Koşulları oku',
    },
};
