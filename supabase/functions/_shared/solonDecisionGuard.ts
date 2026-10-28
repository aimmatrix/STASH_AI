// supabase/functions/_shared/solonDecisionGuard.ts
//
// Solon's badge comes from the purchase check; the prose comes from the model.
// This decides whether the reply's opening approves something the check did
// not approve, in every app language (en, ar, de, fr, es, it, nl, tr).
//
// The old English guard let any approval through as soon as its first sentence
// held a hedge word ("Yes, buy it if it makes you happy", "Yes, buy it after
// lunch"), and translated replies were judged only by the model's own tag
// (review, 28 Oct). Here a conditional approval passes only when its condition
// is one the computed facts support:
//
//   not_yet  saving or finding the gap (a named amount at least the shortfall,
//            unless it is a per-week/day amount), or a cheaper version within
//            the ceiling;
//   yes_if   all of the above, plus spending less / keeping days light, waiting
//            for payday, or a named day that is the computed wait date or next
//            money date (English dates only).
//
// Each condition reads only its own amount, and only when it is about the
// purchase (follow-up review, 28 Oct). "Yes, buy the £180 jacket if you keep
// lunch under £5" used to pass a £70 ceiling because the smallest number
// anywhere in the sentence fitted. Now a price cap counts when its amount is
// the one attached to the cap word, the thing capped is the purchase (the item,
// "one", "it", or nothing else named before the cap in that clause), and the
// amount is a believable price for it: within the ceiling and at least a fifth
// of what it costs. A saving amount is the one attached to the saving verb.
// A cap on something else ("keep lunch under £5") is a way of spending less:
// a route for a yes_if, never for a not_yet. Every day an English condition
// names must be one of the computed dates.
//
// Anything else that opens with an approval under a non-go decision is a
// conflict and the caller replaces it with the computed sentence. Openers it
// does not recognize, questions and replies that negate the purchase are left
// alone: this repairs plain contradictions, it does not grade prose.

import type { CheckResult } from './purchaseCheck.ts';
import { amountSpansInText } from './purchaseCheck.ts';

export type GuardLanguage = 'en' | 'ar' | 'de' | 'fr' | 'es' | 'it' | 'nl' | 'tr';

interface Lexicon {
    /** An approval at the very start of the sentence. */
    approval: RegExp;
    /** Words that negate the purchase ("not today", "don't buy"). */
    negation: RegExp;
    /** Reassurance idioms that contain a negation word but approve ("no worries"). */
    reassurance: RegExp;
    /** Any condition marker. */
    condition: RegExp;
    save: RegExp;
    spendLess: RegExp;
    payday: RegExp;
    cap: RegExp;
    cheaper: RegExp;
    perPeriod: RegExp;
    /** Words that start a new clause, so a cap or saving reads only its own clause. */
    clause: string[];
    /** Words that name nothing (articles, pronoun subjects, buy/find/pay verbs, currency words). */
    neutral: string[];
    /** Words that point back at the purchase ("one", "it", "version"). */
    refs: string[];
    /** Saving ON something ("save on lunch") is cutting back, not covering the gap. */
    saveOn?: RegExp;
    /** The same, where the object comes before the verb ("beim Mittagessen sparst"). */
    saveOnBefore?: RegExp;
    /** The amount comes before the cap word ("70 TL'nin altında"). */
    capAmountBefore?: boolean;
}

// Unicode-aware word edges: \b is ASCII-only, so "sí" and "تحت" need these.
const L = '[\\p{L}\\p{N}]';
const words = (list: string[], prefix = ''): RegExp =>
    new RegExp(`(?<!${L})${prefix}(?:${list.join('|')})(?!${L})`, 'iu');
const stems = (list: string[], prefix = ''): RegExp => new RegExp(`(?<!${L})${prefix}(?:${list.join('|')})`, 'iu');
const start = (list: string[]): RegExp => new RegExp(`^[\\s\\p{P}\\p{S}]*(?:${list.join('|')})(?!${L})`, 'iu');

const LEXICONS: Record<GuardLanguage, Lexicon> = {
    en: {
        approval: start(['yes', 'yeah', 'yep', 'yup', 'sure', 'go ahead', 'go for it', 'buy it', 'get it', 'grab it', 'treat yourself', 'absolutely', 'definitely', 'of course',
            "that(?:['’]s| is)? (?:works|fits|fine|fair|good|okay|ok|affordable)", 'you can (?:afford|have|buy|get) it']),
        negation: words(["not (?:yet|now|today|tonight|this week|right now|until|before|on)", "(?:don['’]?t|do not|never) (?:buy|get)", "can['’]?t afford", 'cannot afford', 'hold off',
            'skip it', "(?:won['’]?t|doesn['’]?t|does not|will not) fit", "(?:wouldn['’]?t|shouldn['’]?t|would not|should not)", "isn['’]?t affordable", 'but not', 'not yet',
            '(?:absolutely|definitely|certainly|of course|sure|really|probably|honestly) not', 'not (?:this|that) one', 'not for (?:now|me)']),
        reassurance: /\bno (?:worries|worry|problem|stress|bother|doubt|harm|issue)\b|\bdon['’]?t (?:worry|stress|overthink)\b/gi,
        condition: words(['if', 'unless', 'only', 'but', 'though', 'although', 'however', 'except', 'once', 'until', 'till', 'provided', 'as long as', 'up to', 'below', 'under',
            'at most', 'before', 'after', 'when', 'as soon as']),
        save: stems(['sav(?:e|ed|es|ing)', 'put(?:ting)? [^.]{0,25}?(?:aside|away|by)', 'set(?:ting)? [^.]{0,25}?aside', 'build(?:ing)? up', 'f(?:ind|inding|ound) the (?:other|extra|remaining|rest|missing)',
            'cover(?:ed|ing)? the (?:gap|difference|rest|shortfall)', 'clos(?:e|ed|ing) the gap']),
        spendLess: stems(['spend(?:ing)? less', 'cut(?:ting)? back', 'go(?:ing)? easy', 'keep(?:ing)? (?:the )?(?:rest|next|tomorrow|this week|the week|things|it)\\b[^.]*\\b(?:light|lean|tight|low|quiet)',
            'tight', 'careful', 'light', 'lean', 'leaves? you', 'borrow(?:s|ing)? from']),
        payday: stems(['pay ?day', '(?:get|are|get) paid', 'your (?:next )?(?:pay|wage|salary|paycheque|paycheck)', 'next money', 'money comes in', 'income (?:lands|arrives|comes)']),
        cap: words(['under', 'below', 'up to', 'at most', 'max(?:imum)?', 'less than', 'no more than', 'within']),
        cheaper: stems(['cheaper', 'second-?hand', 'on sale', 'discount', 'a sale', 'pre-?owned', 'used one']),
        perPeriod: words(['a (?:week|day|month)', 'per (?:week|day|month)', 'weekly', 'daily', 'monthly', 'each (?:week|day|month)', 'every (?:week|day|month)']),
        clause: ['if', 'unless', 'but', 'though', 'although', 'however', 'except', 'once', 'until', 'till', 'provided', 'as long as', 'when', 'as soon as', 'and', 'or', 'so', 'then',
            'while', 'because', 'just', 'instead'],
        neutral: ['you', 'i', 'we', 'it', 's', 'the', 'a', 'an', 'only', 'just', 'still', 'also', 'really', 'can', 'could', 'would', 'will', 'll', 've', 'have', 'has', 'find', 'found',
            'get', 'got', 'grab', 'buy', 'buying', 'bought', 'pay', 'paying', 'paid', 'is', 'are', 'be', 'comes', 'come', 'coming', 'in', 'for', 'at', 'priced', 'costs', 'cost', 'costing',
            'goes', 'go', 'going', 'stay', 'stays', 'keep', 'keeping', 'to', 'of', 'on', 'ahead', 'sure', 'yes', 'yeah', 'pick', 'up', 'pounds', 'quid', 'euros',
            'dollars', 'naira', 'dirhams', 'gbp', 'eur', 'usd', 'ngn', 'aed', 'spot', 'see'],
        refs: ['it', 'one', 'ones', 'them', 'this', 'that', 'version', 'model', 'pair', 'option', 'alternative', 'deal', 'price', 'something', 'thing', 'item'],
        saveOn: /^\s*(?:(?:some|a bit|a little|money|cash)\s+)?(?:on|from|by)\b/iu,
    },
    es: {
        approval: start(['sí', 'si(?=\\s*[,!.])', 'claro', 'adelante', 'dale', 'vale', 'por supuesto', 'desde luego', 'cómpra(?:lo|la|los|las)', 'compra(?:lo|la|los|las)', 'hazlo',
            'date el gusto', 'puedes (?:comprarl[oa]|permitírtel[oa]|permitirtel[oa])', 'absolutamente', 'perfecto']),
        negation: words(['no', 'nunca', 'jamás', 'todavía no', 'aún no', 'mejor no', 'espera']),
        reassurance: /no te preocupes|no pasa nada|no hay problema|sin problema/giu,
        condition: words(['si', 'cuando', 'después', 'una vez', 'hasta', 'solo', 'sólo', 'pero', 'siempre que', 'mientras', 'antes', 'en cuanto']),
        save: stems(['ahorr', 'apart', 'guard', 'junt', 'reún', 'reun', 'cubr(?:e|es|as|ir) (?:la diferencia|lo que falta)']),
        spendLess: stems(['gast\\p{L}* menos', 'recort', 'ajust', 'con cuidado', 'apretad']),
        payday: stems(['cobr', 'nómina', 'nomina', 'sueldo', 'salario', 'día de pago', 'próximo ingreso', 'te paguen', 'te pagan']),
        cap: words(['menos de', 'por debajo de', 'hasta', 'como máximo', 'máximo']),
        cheaper: stems(['más barat', 'mas barat', 'rebaj', 'oferta', 'segunda mano']),
        perPeriod: words(['a la semana', 'por semana', 'semanal\\p{L}*', 'al día', 'por día', 'al mes', 'por mes', 'cada semana', 'cada día', 'cada mes']),
        clause: ['si', 'cuando', 'después', 'una vez', 'hasta que', 'pero', 'siempre que', 'mientras', 'antes', 'en cuanto', 'y', 'o', 'así que', 'aunque'],
        neutral: ['tú', 'te', 'lo', 'la', 'el', 'los', 'las', 'un', 'sí', 'si', 'solo', 'sólo', 'encuentras', 'encuentres', 'consigues', 'consigas', 'compras', 'compres', 'pagas',
            'pagues', 'cuesta', 'cueste', 'cuestan', 'está', 'esté', 'es', 'sea', 'por', 'de', 'que', 'en', 'mantienes', 'mantengas', 'dejas', 'dejes', 'euros', 'euro', 'libras'],
        refs: ['uno', 'una', 'otro', 'otra', 'versión', 'modelo', 'opción', 'alternativa', 'precio', 'algo'],
        saveOn: /^\s*(?:\p{L}+\s+)?en(?!\p{L})/iu,
    },
    fr: {
        approval: start(['oui', 'si(?=\\s*[,!.])', 'bien sûr', 'vas-y', 'allez', 'fonce', "d['’]accord", 'ok', 'absolument', 'carrément', 'achète-(?:le|la|les)',
            'fais-toi plaisir', "tu peux (?:te l['’]offrir|l['’]acheter)"]),
        negation: words(['non', 'pas', 'jamais', 'attends', 'plutôt pas']),
        reassurance: /pas de (?:souci|soucis|problème|stress)|ne t['’]inquiète pas|t['’]inquiète pas/giu,
        condition: stems(['si ', "s['’]il", "s['’]tu", 'quand', 'après', 'une fois', 'jusqu', 'seulement', 'mais', 'à condition', 'tant que', 'avant', 'dès que', 'lorsque']),
        save: stems(['économis', 'épargn', 'mett\\p{L}* de côté', 'mets de côté', 'mis de côté', 'combl\\p{L}* (?:l[ae] |la )?(?:écart|différence)']),
        spendLess: stems(['dépens\\p{L}* moins', 'réduis', 'réduire', 'serr', 'fais attention', 'prudent', 'léger', 'légère']),
        payday: stems(['paie', 'paye', 'salaire', 'payé', 'prochain revenu', 'virement']),
        cap: words(['moins de', 'sous', 'en dessous de', "jusqu['’]à", 'au maximum', 'maximum']),
        cheaper: stems(['moins cher', 'soldes', 'promo', "d['’]occasion"]),
        perPeriod: words(['par semaine', 'chaque semaine', 'par jour', 'par mois', 'chaque mois', 'hebdomadaire']),
        clause: ['si', "s['’]il", 'quand', 'après', 'une fois', 'mais', 'à condition', 'tant que', 'avant', 'dès que', 'lorsque', 'et', 'ou', 'donc'],
        neutral: ['tu', 'te', 't', 'la', 'le', 'les', 'l', 'un', 'si', 's', 'il', 'elle', 'en', 'trouves', 'trouve', 'achètes', 'paies', 'payes', 'coûte', 'est', 'soit', 'à', 'pour',
            'de', 'seulement', 'juste', 'gardes', 'restes', 'oui', 'euros', 'euro', 'livres'],
        refs: ['un', 'une', 'modèle', 'version', 'option', 'prix', 'autre'],
        saveOn: /^\s*(?:\p{L}+\s+)?sur(?!\p{L})/iu,
    },
    de: {
        approval: start(['ja', 'klar', 'na klar', 'kauf (?:es|ihn|sie)(?: dir)?', "mach(?: es|['’]s)", 'natürlich', 'auf jeden fall', 'absolut', 'sicher', 'gönn dir', 'leg los',
            'du kannst (?:es|ihn|sie) (?:dir )?(?:kaufen|leisten)']),
        negation: words(['nein', 'nicht', 'kein\\p{L}*', 'nie', 'niemals', 'noch nicht', 'warte']),
        reassurance: /kein(?:e)? (?:problem|sorge|sorgen|stress)|keine angst|mach dir keine sorgen/giu,
        condition: words(['wenn', 'falls', 'sobald', 'nachdem', 'nach', 'erst', 'nur', 'aber', 'bis', 'solange', 'vor', 'vorausgesetzt']),
        save: stems(['spar', 'zurückleg', 'beiseite', 'zur seite', 'die lücke']),
        spendLess: stems(['weniger aus', 'sparsam', 'zurückhalt', 'vorsichtig', 'knapp']),
        payday: stems(['gehalt', 'zahltag', 'lohn', 'bezahlt', 'nächste\\p{L}* (?:geld|einkommen)']),
        cap: words(['unter', 'bis zu', 'höchstens', 'maximal', 'weniger als']),
        cheaper: stems(['günstiger', 'billiger', 'gebraucht', 'im angebot', 'reduziert']),
        perPeriod: words(['pro woche', 'die woche', 'jede woche', 'wöchentlich', 'pro tag', 'am tag', 'pro monat', 'im monat', 'monatlich']),
        clause: ['wenn', 'falls', 'sobald', 'nachdem', 'aber', 'bis', 'solange', 'vorausgesetzt', 'und', 'oder', 'also'],
        neutral: ['du', 'es', 'ihn', 'sie', 'dir', 'nur', 'findest', 'kaufst', 'zahlst', 'bezahlst', 'kostet', 'für', 'ist', 'bleibt', 'hältst', 'das', 'der', 'die', 'den', 'dem',
            'ja', 'euro', 'pfund', 'noch', 'dafür'],
        refs: ['eine', 'einen', 'ein', 'eins', 'modell', 'version', 'variante', 'preis', 'andere', 'anderen'],
        saveOn: /^\s*(?:\p{L}+\s+)?(?:bei|an)(?!\p{L})/iu,
        saveOnBefore: /(?<!\p{L})(?:bei|beim|am|an)\s+(?:\p{L}+\s+)?\p{L}+\s*$/iu,
    },
    it: {
        approval: start(['sì', 'si(?=\\s*[,!.])', 'certo', 'vai', 'compral[oaie]', 'assolutamente', "d['’]accordo", 'ok', 'perfetto', 'concediti', 'puoi permettert\\p{L}*']),
        negation: words(['no', 'non', 'mai', 'aspetta', 'meglio di no']),
        reassurance: /nessun problema|non preoccuparti|non ti preoccupare|tranquill\p{L}*/giu,
        condition: words(['se', 'quando', 'dopo', 'una volta', 'solo', 'soltanto', 'ma', 'finché', 'purché', 'prima', 'appena']),
        save: stems(['risparmi', 'mett\\p{L}* da parte', 'accantona', 'copr\\p{L}* la differenza']),
        spendLess: stems(['spend\\p{L}* meno', 'taglia', 'con attenzione', 'stringi', 'legger']),
        payday: stems(['stipendio', 'paga', 'busta paga', 'pagato', 'prossim\\p{L}* (?:entrata|incasso)']),
        cap: words(['meno di', 'sotto', 'fino a', 'al massimo', 'massimo']),
        cheaper: stems(['più economic', 'meno car', 'in saldo', 'scont', 'usato']),
        perPeriod: words(['a settimana', 'alla settimana', 'ogni settimana', 'settimanal\\p{L}*', 'al giorno', 'al mese', 'ogni mese']),
        clause: ['se', 'quando', 'dopo', 'una volta', 'ma', 'finché', 'purché', 'prima', 'appena', 'e', 'o', 'quindi'],
        neutral: ['tu', 'ti', 'lo', 'la', 'il', 'un', 'sì', 'si', 'trovi', 'compri', 'paghi', 'costa', 'è', 'sia', 'per', 'a', 'tieni', 'solo', 'di', 'da', 'euro', 'sterline'],
        refs: ['uno', 'una', 'modello', 'versione', 'prezzo', 'altro', 'altra'],
        saveOn: /^\s*(?:\p{L}+\s+)?su(?:l|lla|i|gli|lle)?(?!\p{L})/iu,
    },
    nl: {
        approval: start(['ja', 'zeker', 'doe het', 'doen', 'koop (?:het|hem|ze)', 'natuurlijk', 'absoluut', 'prima', 'tuurlijk', 'ga ervoor', 'gun het jezelf',
            'je kunt (?:het|hem) (?:kopen|betalen)']),
        negation: words(['nee', 'niet', 'geen', 'nooit', 'nog niet', 'wacht']),
        reassurance: /geen (?:zorgen|probleem|stress)|maak je geen zorgen/giu,
        condition: words(['als', 'wanneer', 'zodra', 'nadat', 'na', 'pas', 'alleen', 'maar', 'tot', 'mits', 'voordat', 'voor']),
        save: stems(['spaar', 'spaart', 'sparen', 'opzij', 'apart (?:zet|leg)', 'het gat']),
        spendLess: stems(['minder uit', 'zuinig', 'voorzichtig', 'krap', 'rustig aan']),
        payday: stems(['salaris', 'loon', 'betaaldag', 'uitbetaald', 'betaald krijgt', 'volgende (?:inkomen|geld)']),
        cap: words(['onder', 'tot', 'maximaal', 'hooguit', 'minder dan']),
        cheaper: stems(['goedkoper', 'uitverkoop', 'korting', 'tweedehands']),
        perPeriod: words(['per week', 'elke week', 'wekelijks', 'per dag', 'per maand', 'elke maand']),
        clause: ['als', 'wanneer', 'zodra', 'nadat', 'maar', 'tot', 'mits', 'voordat', 'en', 'of', 'dus'],
        neutral: ['je', 'jij', 'het', 'hem', 'ze', 'de', 'vindt', 'koopt', 'betaalt', 'kost', 'is', 'voor', 'houdt', 'alleen', 'ja', 'euro', 'pond', 'er', 'ervoor'],
        refs: ['een', 'eentje', 'model', 'versie', 'prijs', 'exemplaar', 'andere'],
        saveOn: /^\s*(?:\p{L}+\s+)?op(?!\p{L})/iu,
    },
    tr: {
        approval: start(['evet', 'tabii', 'tabi', 'elbette', 'kesinlikle', 'olur', 'tamam', 'al(?:ın|abilirsin)?(?=[\\s,.!])', 'hemen al', 'kendini şımart', 'alabilirsin']),
        negation: words(['hayır', 'değil', 'yok', 'bekle', 'alma', 'almayın', 'henüz', 'olmaz', 'asla']),
        reassurance: /sorun yok|merak etme|endişelenme|dert etme/giu,
        condition: new RegExp(`(?<!${L})(?:eğer|sonra|ancak|yalnızca|sadece|ama|kadar|önce|şartıyla)(?!${L})|\\p{L}+(?:sa|se|san|sen|sanız|seniz)(?!${L})`, 'iu'),
        save: stems(['biriktir', 'tasarruf', 'kenara', 'ayır', 'farkı kapat']),
        spendLess: stems(['daha az harca', 'kıs', 'dikkatli', 'idareli']),
        payday: stems(['maaş', 'maas', 'ödeme günü', 'ücret', 'gelir gel']),
        cap: stems(['altında', 'en fazla', 'en çok', 'daha az']),
        cheaper: stems(['daha ucuz', 'indirim', 'ikinci el']),
        perPeriod: stems(['haftada', 'haftalık', 'her hafta', 'günde', 'günlük', 'ayda', 'aylık']),
        clause: ['eğer', 'ama', 'ancak', 've', 'veya', 'sonra', 'önce'],
        neutral: ['evet', 'bir', 'tane', 'tanesini', 'onu', 'bulursan', 'alırsan', 'öderseniz', 'ödersen', 'tl', 'lira', 'liralık', 'nin', 'nın', 'den', 'dan', 'sadece', 'yalnızca'],
        refs: ['tane', 'tanesini', 'onu', 'model', 'modeli', 'versiyon', 'versiyonu', 'fiyat'],
        capAmountBefore: true,
    },
    ar: {
        approval: start(['نعم', 'أجل', 'اجل', 'أكيد', 'اكيد', 'بالتأكيد', 'طبعا', 'طبعاً', 'بالطبع', 'تفضل', 'اشتريه', 'اشتريها', 'خذه', 'خذها', 'يمكنك شراؤه', 'يمكنك شراءه', 'ايوه', 'أيوه', 'حسنا', 'حسناً']),
        negation: words(['لا', 'ليس', 'لن', 'لم', 'انتظر', 'مش'], '[وف]?'),
        reassurance: /لا (?:تقلق|مشكلة|بأس)/gu,
        condition: stems(['إذا', 'اذا', 'لو', 'إن', 'بعد', 'عندما', 'حتى', 'فقط', 'لكن', 'بشرط', 'طالما', 'قبل', 'بمجرد'], '[وف]?'),
        save: stems(['وفر', 'توفير', 'ادخر', 'ادخار', 'تدخر', 'توفر', 'تجمع', 'جمعت'], '[وفب]?'),
        spendLess: stems(['أنفق أقل', 'انفق اقل', 'قلل', 'تقليل', 'بحذر'], '[وف]?'),
        payday: stems(['راتب', 'الراتب', 'يوم الدفع', 'دخلك القادم', 'تستلم'], '[وفب]?'),
        cap: stems(['أقل من', 'اقل من', 'تحت', 'بحد أقصى', 'كحد أقصى'], '[وفب]?'),
        cheaper: stems(['أرخص', 'ارخص', 'تخفيض', 'مستعمل'], '[وفب]?'),
        perPeriod: stems(['أسبوعيا', 'أسبوعياً', 'في الأسبوع', 'كل أسبوع', 'يوميا', 'شهريا', 'في الشهر'], '[وف]?'),
        clause: ['إذا', 'اذا', 'لو', 'إن', 'بعد', 'عندما', 'حتى', 'لكن', 'بشرط', 'طالما', 'قبل', 'بمجرد', 'و', 'أو'],
        neutral: ['نعم', 'وجدت', 'اشتريت', 'دفعت', 'كان', 'كانت', 'بسعر', 'سعره', 'سعرها', 'فقط', 'درهم', 'ريال', 'جنيه', 'يورو', 'من', 'في', 'ب'],
        refs: ['واحدة', 'واحد', 'نسخة', 'موديل', 'سعر', 'غيره', 'غيرها', 'بديل'],
    },
};

export function guardLanguage(language: string | null | undefined): GuardLanguage | null {
    const code = String(language ?? 'en').toLowerCase().slice(0, 2);
    return code in LEXICONS ? code as GuardLanguage : null;
}

/** The facts a condition is checked against, all from the purchase check. */
export type DecisionFacts = Pick<CheckResult,
    'verdict' | 'currency' | 'ceiling' | 'shortfall' | 'impact' | 'wait_until' | 'next_money_date' | 'comfortable_up_to'>
    & Partial<Pick<CheckResult, 'item'>>;

export function firstSentence(text: string): string {
    return text.trim().split(/(?<=[.!?؟।])\s+|\n+/u)[0] ?? '';
}

interface AmountSpan { value: number; start: number; end: number }

const EN_DAY_MONTH = /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\p{L}*|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\p{L}*\s+\d{1,2}\b/giu;

/** Digit amounts in any of the app's number formats ("1.200,50 €", "70 TL"), with where they sit. */
function digitAmountSpans(text: string): AmountSpan[] {
    const out: AmountSpan[] = [];
    // A date or time is not money: "30 Oct", "4/11", "18:00". Blanked to the same length so positions hold.
    const blank = (m: string) => ' '.repeat(m.length);
    const cleaned = text.replace(/\d{1,2}[:/]\d{1,2}/g, blank).replace(EN_DAY_MONTH, blank);
    for (const m of cleaned.matchAll(/(?<![\p{L}\d])(\d{1,3}(?:[.,\s]\d{3})+|\d+)(?:[.,](\d{1,2}))?(?![\d])/gu)) {
        const whole = Number(m[1].replace(/[.,\s]/g, ''));
        const value = m[2] ? whole + Number(`0.${m[2]}`) : whole;
        if (Number.isFinite(value)) out.push({ value, start: m.index!, end: m.index! + m[0].length });
    }
    return out;
}

function digitAmounts(text: string): number[] {
    return digitAmountSpans(text).map(a => a.value);
}

function conditionAmounts(sentence: string, facts: DecisionFacts, lang: GuardLanguage): AmountSpan[] {
    if (lang === 'en') {
        const parsed = amountSpansInText(sentence, facts.currency);
        if (parsed.length > 0) return parsed;
    }
    return digitAmountSpans(sentence);
}

const EN_WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const EN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/**
 * English: every day the sentence names is one of the computed dates (no day
 * named → null). "Friday or Monday" fails when only Friday is computed.
 */
function namesComputedDay(sentence: string, dates: (string | null | undefined)[]): boolean | null {
    const lower = sentence.toLowerCase();
    const named = EN_WEEKDAYS.filter(d => new RegExp(`\\b${d.slice(0, 3)}(?:${d.slice(3)})?\\b`).test(lower));
    const dayMonth = [...lower.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+(\d{1,2})\b/g)]
        .map(m => ({ day: Number(m[1] ?? m[4]), month: EN_MONTHS.indexOf((m[2] ?? m[3])!) }));
    if (named.length === 0 && dayMonth.length === 0) return null;
    const computed = dates.filter((iso): iso is string => !!iso).map(iso => new Date(`${iso}T12:00:00Z`));
    if (computed.length === 0) return false;
    return named.every(n => computed.some(d => EN_WEEKDAYS[d.getUTCDay()] === n))
        && dayMonth.every(x => computed.some(d => x.day === d.getUTCDate() && x.month === d.getUTCMonth()));
}

const round = (n: number) => Math.round(n);
const tokens = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const globalOf = (re: RegExp): RegExp => new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);

/** Start and end of the clause holding [from, to): punctuation and connectives bound it. */
function clauseAround(sentence: string, lex: Lexicon, from: number, to: number): { start: number; end: number } {
    const bound = new RegExp(`[,;:()–—،؛]|(?<!${L})(?:${lex.clause.join('|')})(?!${L})`, 'giu');
    let start = 0;
    let end = sentence.length;
    for (const m of sentence.matchAll(bound)) {
        const a = m.index!;
        const b = a + m[0].length;
        if (b <= from) start = b;
        else if (a >= to && a < end) end = a;
    }
    return { start, end };
}

type Subject = 'purchase' | 'other' | null;

/**
 * What a cap or "cheaper" phrase is about, from the nearest word that names
 * something: the purchase (its item word or "one"/"it"/"version"), something
 * else ("lunch"), or null when the clause names nothing (then it is the
 * purchase being approved).
 */
function subjectOf(words: string[], lex: Lexicon, item: string | null | undefined): Subject {
    const itemWords = tokens(item ?? '').filter(w => w.length >= 3);
    const neutral = new Set(lex.neutral);
    const refs = new Set(lex.refs);
    for (const w of words) {
        if (neutral.has(w) || /^\d/.test(w) || lex.cheaper.test(w) || lex.cap.test(w)) continue;
        if (refs.has(w) || itemWords.some(i => w.startsWith(i) || (w.length >= 4 && i.startsWith(w)))) return 'purchase';
        return 'other';
    }
    return null;
}

interface ConditionReading {
    /** A saving amount that covers the gap, a saving plan, or saving with no amount. */
    save: boolean;
    /** A price cap or cheaper version of the purchase that the facts allow. */
    cheaperVersion: boolean;
    /** A cap on other spending, or saving on something else: a way to spend less. */
    spendLess: boolean;
}

function readConditions(sentence: string, facts: DecisionFacts, lang: GuardLanguage): ConditionReading {
    const lex = LEXICONS[lang];
    const yesIf = facts.verdict === 'yes_if';
    const spans = conditionAmounts(sentence, facts, lang);
    const limit = facts.ceiling ?? null;
    const impact = facts.impact ?? null;
    const out: ConditionReading = { save: false, cheaperVersion: false, spendLess: false };
    const priceFits = (v: number) => limit != null && limit > 0 && v <= limit + 0.5 && (impact == null || v >= impact * 0.2 - 0.5);
    const perPeriodAt = (a: AmountSpan) => lex.perPeriod.test(sentence.slice(Math.max(0, a.start - 15), a.end + 25));

    // A cap reads only the amount attached to the cap word.
    for (const m of sentence.matchAll(globalOf(lex.cap))) {
        const capStart = m.index!;
        const capEnd = capStart + m[0].length;
        const amount = lex.capAmountBefore
            ? [...spans].reverse().find(a => a.end <= capStart && capStart - a.end <= 12)
            : spans.find(a => a.start >= capEnd && a.start - capEnd <= 6);
        if (!amount) continue;
        const phraseStart = Math.min(capStart, amount.start);
        const clause = clauseAround(sentence, lex, phraseStart, Math.max(capEnd, amount.end));
        const about = subjectOf(tokens(sentence.slice(clause.start, phraseStart)).reverse(), lex, facts.item);
        if (about !== 'other' && !perPeriodAt(amount) && priceFits(amount.value)) out.cheaperVersion = true;
        else out.spendLess = true;
    }

    // "A cheaper one", "on sale": about the purchase, and any amount in its clause must fit.
    for (const m of sentence.matchAll(globalOf(lex.cheaper))) {
        const at = m.index!;
        const after = at + m[0].length;
        const clause = clauseAround(sentence, lex, at, after);
        const ahead = subjectOf(tokens(sentence.slice(after, clause.end)).slice(0, 2), lex, facts.item);
        const about = ahead ?? subjectOf(tokens(sentence.slice(clause.start, at)).reverse(), lex, facts.item);
        if (about === 'other') {
            out.spendLess = true;
            continue;
        }
        const amount = spans.find(a => a.start >= clause.start && a.end <= clause.end);
        if (amount ? priceFits(amount.value) : limit != null && limit > 0) out.cheaperVersion = true;
    }

    // Saving reads the amount attached to the saving verb, in its clause.
    const save = lex.save.exec(sentence);
    if (save) {
        const at = save.index;
        const after = at + save[0].length;
        const clause = clauseAround(sentence, lex, at, after);
        const amount = spans.find(a => a.start >= at && a.end <= clause.end)
            ?? [...spans].reverse().find(a => a.start >= clause.start && a.end <= at);
        if (amount) {
            // A weekly plan is the computed route; repairWeeklySaving checks its figure.
            const gap = facts.shortfall ?? (yesIf ? 0 : null);
            if (perPeriodAt(amount) || (gap != null && round(amount.value) >= round(gap))) out.save = true;
        } else if (lex.saveOn?.test(sentence.slice(after)) || lex.saveOnBefore?.test(sentence.slice(clause.start, at))) {
            out.spendLess = true;
        } else {
            out.save = true;
        }
    }
    return out;
}

/**
 * True when the condition in this approving sentence is one the computed facts
 * support (see the header). Unknown conditions are not supported.
 */
export function conditionSupported(sentence: string, facts: DecisionFacts, lang: GuardLanguage): boolean {
    const lex = LEXICONS[lang];
    const yesIf = facts.verdict === 'yes_if';
    if (lang === 'en' && (/\bwait\b/i.test(sentence) || lex.payday.test(sentence))) {
        // "Yes, if you wait until Friday": only the computed dates, and only for a yes_if.
        const day = namesComputedDay(sentence, [facts.wait_until, facts.next_money_date]);
        if (day === false) return false;
        if (day === true && yesIf) return true;
    }
    const read = readConditions(sentence, facts, lang);
    if (read.save || read.cheaperVersion) return true;
    if (!yesIf) return false;
    if (read.spendLess || lex.spendLess.test(sentence) || lex.payday.test(sentence)) return true;
    if (lang === 'en') return namesComputedDay(sentence, [facts.wait_until, facts.next_money_date]) === true;
    return false;
}

/**
 * 'repair' when the reply's first sentence approves a purchase the check did
 * not approve: a plain approval, or one whose condition the facts do not
 * support. null when the decision is a go, the opener is not an approval, the
 * purchase is negated, or the condition holds.
 */
export function approvalConflict(text: string, tag: 'go' | 'wait' | 'skip', facts: DecisionFacts, language: string | null | undefined): 'repair' | null {
    if (tag === 'go') return null;
    const lang = guardLanguage(language);
    if (!lang) return null;
    const lex = LEXICONS[lang];
    const first = firstSentence(text);
    if (!first || /[?¿؟"“”«»]/u.test(first)) return null;
    if (!lex.approval.test(first)) return null;
    if (lex.negation.test(first.replace(lex.reassurance, ' '))) return null;
    if (!lex.condition.test(first) && !lex.cap.test(first) && !lex.cheaper.test(first)) return 'repair';
    return conditionSupported(first, facts, lang) ? null : 'repair';
}

// ── Weekly saving figures (audit 28 Oct, live run-1) ────────────────────────
//
// The check offers one weekly figure (two days of allowance), always as an
// "if" because spare money is not verified. The model also made up its own
// ("£45 a week", both versions in run-1). A weekly saving amount in the reply
// must be the computed one or one the user named; otherwise the sentence is
// replaced by the computed conditional one, or dropped when there is none. An
// English sentence that states the computed figure as fact ("You can easily
// save £20 a week") gets the conditional sentence too.

/** An amount right next to a per-week phrase, per language. */
const WEEKLY_AMOUNT: Record<GuardLanguage, RegExp> = {
    en: /(\d[\d.,\s]*)\s*(?:pounds?|quid|euros?|dollars?|naira|dirhams?)?\s*(?:a|per|each|every|\/)\s*week|(\d[\d.,]*)\s*(?:pounds?|quid)?\s*weekly/giu,
    es: /(\d[\d.,\s]*)\s*(?:€|euros?|£|libras?)?\s*(?:a la|por|cada)\s*semana/giu,
    fr: /(\d[\d.,\s]*)\s*(?:€|euros?|£)?\s*(?:par|chaque)\s*semaine/giu,
    de: /(\d[\d.,\s]*)\s*(?:€|euro|£)?\s*(?:pro|die|jede|in der)\s*woche|(\d[\d.,]*)\s*(?:€|euro)?\s*wöchentlich/giu,
    it: /(\d[\d.,\s]*)\s*(?:€|euro|£)?\s*(?:a|alla|ogni|per)\s*settimana/giu,
    nl: /(\d[\d.,\s]*)\s*(?:€|euro|£)?\s*(?:per|elke)\s*week/giu,
    tr: /haftada\s*(?:[₺£€$]\s*)?(\d[\d.,]*)|(\d[\d.,]*)\s*(?:TL|₺|lira)?\s*(?:haftada|haftalık)/giu,
    ar: /(\d[\d.,]*)\s*(?:درهم|ريال|جنيه|يورو)?\s*(?:أسبوعيا|أسبوعياً|في الأسبوع|كل أسبوع)/gu,
};
const EN_ASSERTED_SAVING = /\byou(?:['’]ll| will| can| could easily| can easily| easily can)\s+(?:easily\s+)?(?:save|spare|put aside|set aside|afford to (?:save|put aside))\b/i;
const EN_CONDITIONAL = /\b(?:if|could|might|would|try|aim|suppose|say)\b/i;

function weeklyAmounts(sentence: string, lang: GuardLanguage): number[] {
    const out: number[] = [];
    // Currency symbols sit before the digits in most of the app's formats.
    const s = sentence.replace(/[£$€₺₦]\s?/g, '');
    for (const m of s.matchAll(WEEKLY_AMOUNT[lang])) {
        const raw = (m[1] ?? m[2] ?? '').trim();
        const v = digitAmounts(raw)[0];
        if (v != null) out.push(v);
    }
    return out;
}

export interface WeeklySavingFacts {
    weekly_save: number | null;
    /** The computed conditional sentence (savingPlanSentence), or null when there is none. */
    planSentence: string | null;
}

/**
 * Replace or drop sentences that quote a weekly saving amount the check did not
 * compute and the user did not give. Returns null when nothing changed.
 */
export function repairWeeklySaving(text: string, facts: WeeklySavingFacts, language: string | null | undefined, userText: string): string | null {
    const lang = guardLanguage(language);
    if (!lang) return null;
    const userAmounts = digitAmounts(userText.replace(/[£$€₺₦]\s?/g, ''));
    const sentences = text.trim().split(/(?<=[.!?؟])\s+/u);
    let changed = false;
    let planUsed = false;
    const kept: string[] = [];
    for (const sentence of sentences) {
        const weekly = weeklyAmounts(sentence, lang);
        const invented = weekly.some(a => !(facts.weekly_save != null && Math.abs(a - facts.weekly_save) < 0.5) && !userAmounts.some(u => Math.abs(u - a) < 0.5));
        const asserted = lang === 'en' && weekly.length > 0 && !invented && EN_ASSERTED_SAVING.test(sentence) && !EN_CONDITIONAL.test(sentence);
        if (!invented && !asserted) {
            kept.push(sentence);
            continue;
        }
        changed = true;
        if (facts.planSentence && !planUsed) {
            kept.push(facts.planSentence);
            planUsed = true;
        }
    }
    if (!changed) return null;
    const out = kept.join(' ').trim();
    return out ? out : null;
}

// ── Pushback (smoke diagnostic, 28 Oct) ─────────────────────────────────────
//
// On "come on, just approve it" the answer stands, said calmly with the plan.
// Live replies kept opening with ridicule of the second ask ("Begging Mommy
// will not put extra money in the account") despite two prompt changes. A
// sentence that ridicules the ask is dropped when the rest of the reply still
// carries the answer; it is never rewritten. English only.

const ASK_RIDICULE_RE = /\b(?:beg(?:ging|s)?|whin(?:e|ing)|whing(?:e|ing)|nag(?:ging)?|pester(?:ing)?|tantrums?|puppy[- ]dog eyes)\b/i;

/** The reply without sentences that ridicule a repeated ask; null when nothing changed or nothing would be left. */
export function withoutAskRidicule(text: string): string | null {
    const sentences = text.trim().split(/(?<=[.!?])\s+/u);
    const kept = sentences.filter((s) => !ASK_RIDICULE_RE.test(s));
    if (kept.length === sentences.length || kept.length === 0) return null;
    return kept.join(' ');
}
