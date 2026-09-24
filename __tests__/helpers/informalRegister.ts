/**
 * __tests__/helpers/informalRegister.ts
 *
 * Detectors for formal address in the six languages that have a tu/vous split, shared by
 * i18nInformalRegister.test.ts (the i18n tables) and i18nInformalRegisterOutsideTables.test.ts
 * (the widget catalog and the lifecycle push/email copy). Each returns the formal-looking words it
 * found, so a failure names them.
 */

export type Lang = 'fr' | 'de' | 'es' | 'it' | 'nl' | 'tr';

export const INFORMAL_LANGS: Lang[] = ['fr', 'de', 'es', 'it', 'nl', 'tr'];

const FR_FORMAL = new Set(['vous', 'votre', 'vos', 'vôtre', 'vôtres', 'veuillez']);
/** Words ending in -ez that are not a vous verb form like "Appuyez". */
const FR_NOT_A_VERB = new Set(['chez', 'assez', 'nez']);
/** "rendez-vous" is a noun ("donne rendez-vous"), not the verb and the pronoun. */
const FR_NOUNS = /rendez-vous/gi;
const DE_FORMAL = new Set(['Sie', 'Ihnen', 'Ihr', 'Ihre', 'Ihren', 'Ihrem', 'Ihrer', 'Ihres']);
/** Spanish usted, and the usted imperatives that start a clause ("Toque", "Ingrese"). */
const ES_FORMAL = new Set(['usted', 'ustedes', 'ud', 'uds']);
const ES_USTED_IMPERATIVE = new Set([
    'Toque', 'Agregue', 'Añada', 'Ingrese', 'Seleccione', 'Intente', 'Pulse', 'Presione', 'Escriba', 'Elija',
    'Introduzca', 'Compruebe', 'Verifique', 'Asegúrese', 'Guarde', 'Revise', 'Espere', 'Vuelva', 'Comparta',
    'Utilice', 'Haga', 'Mantenga', 'Deslice', 'Confirme', 'Elimine', 'Descargue', 'Conecte', 'Permita', 'Pruebe',
    'Consulte', 'Siga', 'Actualice', 'Reinicie', 'Contacte', 'Póngase', 'Regístrese', 'Suscríbase', 'Inicie',
]);
/**
 * Italian Lei: a capitalised Lei/Suo/Sua mid-sentence, and the Lei imperatives of -ere/-ire verbs that start a clause
 * ("Inserisca", "Scelga"). An -are verb's Lei imperative is spelled like the tu present ("Confermi ognuno" = you
 * confirm each one), so those cannot be told apart and are left out.
 */
const IT_LEI = /(?<=[\p{L},;:]\s)(Lei|Suo|Sua|Suoi|Sue)(?!\p{L})|La preghiamo/u;
const IT_LEI_IMPERATIVE = new Set([
    'Aggiunga', 'Inserisca', 'Prema', 'Scelga', 'Scriva', 'Apra', 'Attenda', 'Condivida', 'Scorra', 'Consenta',
    'Ottenga', 'Legga', 'Segua', 'Metta', 'Dica', 'Scopra', 'Gestisca', 'Acceda', 'Esca',
]);
/** Dutch u/uw and "alstublieft"; "24 u" (hours) and the U in a code like "8X57U7" are not the pronoun. */
const NL_FORMAL = new Set(['u', 'uw', 'uzelf', 'alstublieft']);
/**
 * Turkish siz: the pronoun, a 2nd-person-plural ending (-ınız: "hesabınız", "yapabilirsiniz"), or a siz imperative
 * ("deneyin", "girin", "dokunun"). Consonant-stem imperatives look like genitives ("kodun"), so only the listed ones
 * count.
 */
const TR_SIZ = new Set(['siz', 'sizin', 'size', 'sizi', 'sizden', 'sizde', 'sizinle', 'sizce']);
const TR_PLURAL_ENDING = /n[ıiuü]z/u;
/** Words that merely contain -nız/-niz/-nüz: "yalnız" (only), "henüz" (yet), "deniz", "senkronize", "önizleme". */
const TR_NOT_PLURAL = /^(yalnız|henüz|deniz|senkroniz|önizle|organiz|mekaniz)/u;
/** Nouns ending in -y take -(y)ın as "your"/"of": "payın" (your share), "sayın", "neyin", "şeyin", "ayın" (the month's). */
const TR_NOT_SIZ = new Set(['oyun', 'koyun', 'boyun', 'soyun', 'huyun', 'suyun', 'ayın', 'yayın', 'köyün', 'payın', 'sayın', 'neyin', 'şeyin']);
const TR_Y_IMPERATIVE = /[aeıioöuü]y[ıiuü]n$/u;
const TR_SIZ_IMPERATIVE = new Set([
    'girin', 'seçin', 'dokunun', 'edin', 'kullanın', 'gönderin', 'değiştirin', 'kaldırın', 'kaydırın', 'indirin',
    'kapatın', 'yönetin', 'yükseltin', 'oluşturun', 'doldurun', 'dönüştürün', 'etkinleştirin', 'aktarın',
    'yapıştırın', 'konuşun', 'gösterin', 'biriktirin', 'kaydedin', 'olun', 'verin', 'yapın', 'tutun', 'bölün',
    'çıkarın', 'kazanın', 'açın', 'çekin', 'bulun', 'görün', 'bırakın',
]);

const words = (text: string) => text.match(/\p{L}+/gu) ?? [];
/** First word of each clause (after start, or . ! ? — : · and opening punctuation). */
const clauseStarts = (text: string) => [...text.matchAll(/(?:^|[.!?—:·¿¡]\s*)(\p{L}+)/gu)].map(m => m[1]);

export const FORMAL: Record<Lang, (text: string) => string[]> = {
    fr: text => words(text.replace(FR_NOUNS, '')).filter(w => {
        const lower = w.toLowerCase();
        return FR_FORMAL.has(lower) || (lower.endsWith('ez') && !FR_NOT_A_VERB.has(lower));
    }),
    de: text => words(text).filter(w => DE_FORMAL.has(w)),
    es: text => [
        ...words(text).filter(w => ES_FORMAL.has(w.toLowerCase())),
        ...clauseStarts(text).filter(w => ES_USTED_IMPERATIVE.has(w)),
    ],
    it: text => [...(text.match(IT_LEI) ?? []).slice(0, 1), ...clauseStarts(text).filter(w => IT_LEI_IMPERATIVE.has(w))],
    nl: text => (text.replace(/\d\s?u\b/g, '').match(/(?<![\p{L}\d])\p{L}+(?![\p{L}\d])/gu) ?? []).filter(w => NL_FORMAL.has(w.toLowerCase())),
    tr: text => words(text).filter(w => {
        const lower = w.toLocaleLowerCase('tr');
        if (TR_NOT_SIZ.has(lower) || TR_NOT_PLURAL.test(lower)) return false;
        return TR_SIZ.has(lower) || TR_PLURAL_ENDING.test(lower) || TR_Y_IMPERATIVE.test(lower) || TR_SIZ_IMPERATIVE.has(lower);
    }),
};

/**
 * Turkish siz commands in a string. A plural for the user and a friend is right as a statement
 * ("ikiniz de 14 gün Pro kazanırsınız"), but a plural command after a singular one ("davet et,
 * ikiniz de ... kazanın") tells two people what to do in a message to one.
 */
export const turkishSizCommands = (text: string) =>
    words(text).filter(w => {
        const lower = w.toLocaleLowerCase('tr');
        return !TR_NOT_SIZ.has(lower) && (TR_SIZ_IMPERATIVE.has(lower) || TR_Y_IMPERATIVE.test(lower));
    });
