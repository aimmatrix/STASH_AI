// constants/i18n/termsNoticeStrings.ts
//
// Copy for the one-time "We've updated our Terms" notice on Home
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
    'Free accounts now get 14 days of Stash Pro. After that, adding new things needs Pro.',
    "Everything you've recorded stays yours to see, edit and export. Nothing is charged unless you subscribe.",
    'Read the Terms',
] as const;

export const TERMS_NOTICE_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        "We've updated our Terms": 'حدّثنا شروطنا',
        'Free accounts now get 14 days of Stash Pro. After that, adding new things needs Pro.': 'تحصل الحسابات المجانية الآن على 14 يومًا من Stash Pro. بعد ذلك، تحتاج إضافة أشياء جديدة إلى Pro.',
        "Everything you've recorded stays yours to see, edit and export. Nothing is charged unless you subscribe.": 'كل ما سجّلته يبقى لك لتراه وتعدّله وتصدّره. لا يُخصم أي مبلغ إلا إذا اشتركت.',
        'Read the Terms': 'اقرأ الشروط',
    },
    de: {
        "We've updated our Terms": 'Wir haben unsere Nutzungsbedingungen aktualisiert',
        'Free accounts now get 14 days of Stash Pro. After that, adding new things needs Pro.': 'Kostenlose Konten erhalten jetzt 14 Tage Stash Pro. Danach brauchst du Pro, um Neues hinzuzufügen.',
        "Everything you've recorded stays yours to see, edit and export. Nothing is charged unless you subscribe.": 'Alles, was du erfasst hast, kannst du weiter ansehen, bearbeiten und exportieren. Es wird nichts berechnet, außer du abonnierst.',
        'Read the Terms': 'Bedingungen lesen',
    },
    es: {
        "We've updated our Terms": 'Hemos actualizado nuestros Términos',
        'Free accounts now get 14 days of Stash Pro. After that, adding new things needs Pro.': 'Las cuentas gratuitas ahora tienen 14 días de Stash Pro. Después, para añadir cosas nuevas necesitas Pro.',
        "Everything you've recorded stays yours to see, edit and export. Nothing is charged unless you subscribe.": 'Todo lo que has registrado sigue siendo tuyo para ver, editar y exportar. No se cobra nada a menos que te suscribas.',
        'Read the Terms': 'Leer los Términos',
    },
    fr: {
        "We've updated our Terms": 'Nous avons mis à jour nos Conditions',
        'Free accounts now get 14 days of Stash Pro. After that, adding new things needs Pro.': 'Les comptes gratuits bénéficient désormais de 14 jours de Stash Pro. Ensuite, ajouter de nouveaux éléments nécessite Pro.',
        "Everything you've recorded stays yours to see, edit and export. Nothing is charged unless you subscribe.": 'Tout ce que tu as enregistré reste à toi : tu peux le voir, le modifier et l’exporter. Rien n’est facturé sauf si tu t’abonnes.',
        'Read the Terms': 'Lire les Conditions',
    },
    it: {
        "We've updated our Terms": 'Abbiamo aggiornato i nostri Termini',
        'Free accounts now get 14 days of Stash Pro. After that, adding new things needs Pro.': 'Gli account gratuiti ora ricevono 14 giorni di Stash Pro. Dopo, per aggiungere cose nuove serve Pro.',
        "Everything you've recorded stays yours to see, edit and export. Nothing is charged unless you subscribe.": 'Tutto ciò che hai registrato resta tuo da vedere, modificare ed esportare. Non viene addebitato nulla se non ti abboni.',
        'Read the Terms': 'Leggi i Termini',
    },
    nl: {
        "We've updated our Terms": 'We hebben onze Voorwaarden bijgewerkt',
        'Free accounts now get 14 days of Stash Pro. After that, adding new things needs Pro.': 'Gratis accounts krijgen nu 14 dagen Stash Pro. Daarna heb je Pro nodig om nieuwe dingen toe te voegen.',
        "Everything you've recorded stays yours to see, edit and export. Nothing is charged unless you subscribe.": 'Alles wat je hebt vastgelegd blijft van jou om te bekijken, te bewerken en te exporteren. Er wordt niets in rekening gebracht tenzij je een abonnement neemt.',
        'Read the Terms': 'Lees de Voorwaarden',
    },
    tr: {
        "We've updated our Terms": 'Koşullarımızı güncelledik',
        'Free accounts now get 14 days of Stash Pro. After that, adding new things needs Pro.': 'Ücretsiz hesaplar artık 14 gün Stash Pro alıyor. Sonrasında yeni şeyler eklemek için Pro gerekir.',
        "Everything you've recorded stays yours to see, edit and export. Nothing is charged unless you subscribe.": 'Kaydettiğin her şey görmen, düzenlemen ve dışa aktarman için senin kalır. Abone olmadıkça hiçbir ücret alınmaz.',
        'Read the Terms': 'Koşulları oku',
    },
};
