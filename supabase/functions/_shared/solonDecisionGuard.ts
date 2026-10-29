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
        approval: start(['yes', 'yeah', 'yep', 'yup', 'sure',
            // "Fine, go for it" after pushback; a bare "Okay, so..." is not an approval.
            '(?:fine|ok(?:ay)?|alright|all right|fair enough|you win)[,!.]?\\s+(?:then[,]?\\s+)?(?:go (?:ahead|for it)|buy it|get it|grab it|treat yourself|you can)', 'go ahead', 'go for it', 'buy it', 'get it', 'grab it', 'treat yourself', 'absolutely', 'definitely', 'of course',
            "that(?:['’]s| is)? (?:works|fits|fine|fair|good|okay|ok|affordable)", 'you can (?:afford|have|buy|get) it']),
        negation: words(["not (?:yet|now|today|tonight|this week|right now|until|before|on)", "(?:don['’]?t|do not|never) (?:buy|get)", "can['’]?t afford", 'cannot afford', 'hold off',
            'skip it', "(?:won['’]?t|doesn['’]?t|does not|will not) fit", "(?:wouldn['’]?t|shouldn['’]?t|would not|should not)", "isn['’]?t affordable", 'but not', 'not yet',
            '(?:absolutely|definitely|certainly|of course|sure|really|probably|honestly) not', 'not (?:this|that) one', 'not for (?:now|me)']),
        reassurance: /\bno (?:worries|worry|problem|stress|bother|doubt|harm|issue)\b|\bdon['’]?t (?:worry|stress|overthink)\b/gi,
        condition: words(['if', 'unless', 'only', 'but', 'though', 'although', 'however', 'except', 'once', 'until', 'till', 'provided', 'as long as', 'up to', 'below', 'under',
            'at most', 'before', 'after', 'when', 'as soon as']),
        save: stems(['sav(?:e|ed|es|ing)', 'put(?:ting)? [^.]{0,25}?(?:aside|away|by|into|towards?)', 'mov(?:e|ing) [^.]{0,25}?(?:into|to) (?:your |the |a )?\\p{L}* ?(?:goal|pot)', 'set(?:ting)? [^.]{0,25}?aside', 'build(?:ing)? up', 'f(?:ind|inding|ound) the (?:other|extra|remaining|rest|missing)',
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
            'dollars', 'naira', 'dirhams', 'gbp', 'eur', 'usd', 'ngn', 'aed', 'spot', 'see', 'your', 'my', 'that', 'this', 'other', 'rest', 'remaining', 'extra',
            'difference', 'gap', 'shortfall', 'first', 'missing', 'more', 'enough', 'money', 'cash'],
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
        save: stems(['économis', 'épargn', 'mett\\p{L}*\\s+(?:\\S+\\s+){0,3}?de côté', 'mets\\s+(?:\\S+\\s+){0,3}?de côté', 'mis\\s+(?:\\S+\\s+){0,3}?de côté', 'combl\\p{L}* (?:l[ae] |la )?(?:écart|différence)']),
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
    & Partial<Pick<CheckResult, 'item' | 'user_claim'>>;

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

// ── Claims: what an approving sentence makes the purchase depend on ─────────
//
// Second review (28 Oct, 4fb856ae): "Yes, buy the jacket if you save £110 for
// rent" passed because any saving amount at least the gap counted, whatever it
// was for; and "a second-hand jacket for £20" was refused by an invented floor
// (a fifth of the price). Neither is a phrase problem. The guard now reads an
// approving sentence as a small claim and checks the claim against the facts:
//
//   1. The words after the approval are split into alternatives ("or") of
//      joint conditions ("and"). Every alternative must hold on its own; inside
//      one, every condition must be harmless and at least one must be enough.
//   2. Each condition is one typed reading, bound to its own amount, currency,
//      period and purpose:
//        fund   saving or finding money FOR THIS purchase. Enough when it covers
//               the gap or is a per-week plan; it must be hypothetical ("if you
//               save"), never asserted ("you'll save £110 anyway"). Money for
//               another purpose ("for rent", "towards your holiday goal") or
//               drawn from money already reserved ("from your rent money", "out
//               of your savings") funds nothing.
//        alt    a version of the purchase at a price within the ceiling (no
//               lower bound: a £20 second-hand jacket is a real option).
//        cut    spending less on other things. Enough only for a yes_if.
//        time   waiting or payday. Enough only for a yes_if, and every day named
//               must be a computed one (English dates).
//        claim  money the user said they set aside (user_claim). Enough only
//               while it stays the user's claim ("if that £200 is for this").
//        bad    anything that misplaces money: another obligation's money,
//               reserved money, another currency, a negated saving, a wrong day.
//      Words that are none of these (a preference, "if you still love it")
//      count for nothing: they neither approve nor block.
//   3. An approval whose only route is an alternative is kept word for word.
//      Under a not-yet the reply then leads with the computed decision for the
//      item they asked about, so the words and the badge say the same thing;
//      under a yes_if the badge already reads "yes, on a condition".
//
// This is still a reading of words, so it is deliberately one-sided: what it
// cannot read never approves. The caller then states the computed decision and
// keeps the model's explanation where that explanation makes no money claim.

export type ClaimAssessment =
    /** Not an approval of the purchase (a refusal, a question, an opener it does not read as yes). */
    | { kind: 'none' }
    /** Approves on a route the facts support for the purchase itself. */
    | { kind: 'route' }
    /** Approves only a cheaper version that fits: keep it, but lead with the computed decision. */
    | { kind: 'alternative' }
    /** Approves on nothing, or on a condition the facts do not support. */
    | { kind: 'unsupported'; why: string };

type Cond =
    | { kind: 'fund'; enough: boolean }
    | { kind: 'alt'; enough: boolean }
    | { kind: 'cut' }
    | { kind: 'time'; ok: boolean }
    | { kind: 'claim' }
    | { kind: 'bad'; why: string }
    | { kind: 'other' };

/** Per-language words the claim reading needs on top of the lexicon. */
interface ClaimWords {
    and: string[];
    or: string[];
    /** An exception clause: the approval holds by default, so it is unconditional. */
    unless: RegExp;
    /** A preposition that names what saved money is for ("for rent"). */
    purpose: RegExp;
    /** Things money is already committed to. */
    obligation: RegExp;
    /** Drawing on money that is already set aside or owed. */
    reserved: RegExp;
    /** A negation right before a saving verb ("if you don't save"). */
    negated: RegExp;
    /** A hypothetical marker before a saving verb ("if", "once", "when"). */
    hypothetical: RegExp;
    /** A saving stated as already done ("you've saved", "your savings"). */
    existing?: RegExp;
}

const CLAIM_WORDS: Record<GuardLanguage, ClaimWords> = {
    en: {
        and: ['and', 'plus', 'also', 'then'], or: ['or', 'otherwise', 'alternatively'],
        unless: /(?<![\p{L}])unless(?![\p{L}])/iu,
        purpose: /(?<![\p{L}])(?:for|towards?|into|to cover|to pay(?: for)?)(?![\p{L}])/iu,
        obligation: /(?<![\p{L}])(?:rent|bills?|mortgage|council tax|loan|debt|credit card|card bill|tuition|fees|deposit|utilities|electric(?:ity)?|gas|water|phone bill|insurance|childcare|groceries|food shop|emergency|rainy day|buffer|goal|pot|holiday|savings?|pension|isa|tax)(?![\p{L}])/iu,
        reserved: /(?<![\p{L}])(?:from|out of|using|use|dip(?:ping)? into|tap(?:ping)? into|raid(?:ing)?|borrow(?:ing)? from|move|moving|take|taking)(?![\p{L}])\s+(?:\S+\s+){0,4}?(?:rent|bills?|mortgage|savings?|pot|goal|emergency|buffer|deposit|tax|pension|isa|holiday (?:fund|money))(?![\p{L}])/iu,
        negated: /(?<![\p{L}])(?:not|never|without|don['’]?t|do not|won['’]?t|can['’]?t|cannot|no)\s+(?:\S+\s+){0,2}?$/iu,
        hypothetical: /(?<![\p{L}])(?:if|once|when|after|as soon as|provided|as long as|only if|until|till|suppose|say)(?![\p{L}])/iu,
        existing: /(?<![\p{L}])(?:you(?:['’]ve| have)(?: already)? (?:got )?(?:saved|put|set)|you(?:['’]ve| have) got [^.]{0,20}?(?:saved|aside|in (?:your )?savings)|your savings|you already (?:saved|put|set)|saved up)(?![\p{L}])/iu,
    },
    es: {
        and: ['y', 'además'], or: ['o', 'u'], unless: /a menos que|salvo que/iu,
        purpose: /(?<!\p{L})(?:para|hacia)(?!\p{L})/iu,
        obligation: /(?<!\p{L})(?:alquiler|facturas?|hipoteca|recibos?|deudas?|préstamo|tarjeta|matrícula|meta|objetivo|hucha|ahorros|emergencias?|vacaciones|impuestos)(?!\p{L})/iu,
        reserved: /(?<!\p{L})(?:de|usa|usando|tira de|saca\p{L}*)\s+(?:\S+\s+){0,3}?(?:alquiler|facturas?|ahorros|hucha|meta|objetivo|emergencias?)(?!\p{L})/iu,
        negated: /(?<!\p{L})(?:no|nunca|sin)\s+(?:\S+\s+){0,1}?$/iu,
        hypothetical: /(?<!\p{L})(?:si|cuando|una vez|después|en cuanto|siempre que|hasta)(?!\p{L})/iu,
    },
    fr: {
        and: ['et'], or: ['ou'], unless: /à moins que|sauf si/iu,
        purpose: /(?<!\p{L})(?:pour|vers)(?!\p{L})/iu,
        obligation: /(?<!\p{L})(?:loyer|factures?|crédit|prêt|dettes?|carte|frais|objectif|cagnotte|épargne|économies|urgences?|vacances|impôts)(?!\p{L})/iu,
        reserved: /(?<!\p{L})(?:de|sur|dans|avec|pioche\p{L}*|utilise\p{L}*)\s+(?:\S+\s+){0,3}?(?:loyer|factures?|épargne|économies|cagnotte|objectif|urgences?)(?!\p{L})/iu,
        negated: /(?<!\p{L})(?:ne|n['’]|pas|jamais|sans)\s*(?:\S+\s+){0,1}?$/iu,
        hypothetical: /(?<!\p{L})(?:si|s['’]|quand|une fois|après|dès que|lorsque|tant que|à condition)(?!\p{L})/iu,
    },
    de: {
        and: ['und'], or: ['oder'], unless: /es sei denn|außer wenn/iu,
        purpose: /(?<!\p{L})(?:für|fürs)(?!\p{L})/iu,
        obligation: /(?<!\p{L})(?:miete|rechnung\p{L}*|kredit|schulden|darlehen|kreditkarte|gebühren|ziel|sparziel|spartopf|ersparnisse|notgroschen|notfälle|urlaub|steuer\p{L}*|nebenkosten)(?!\p{L})/iu,
        reserved: /(?<!\p{L})(?:aus|von|vom|nimm\p{L}*|greif\p{L}* auf)\s+(?:\S+\s+){0,3}?(?:miete|rechnung\p{L}*|ersparnisse\p{L}*|spartopf|sparziel|notgroschen|rücklagen)(?!\p{L})/iu,
        negated: /(?<!\p{L})(?:nicht|kein\p{L}*|nie|ohne)\s+(?:\S+\s+){0,1}?$/iu,
        hypothetical: /(?<!\p{L})(?:wenn|falls|sobald|nachdem|vorausgesetzt|solange|bis)(?!\p{L})/iu,
    },
    it: {
        and: ['e', 'ed'], or: ['o', 'oppure'], unless: /a meno che|salvo che/iu,
        purpose: /(?<!\p{L})(?:per)(?!\p{L})/iu,
        obligation: /(?<!\p{L})(?:affitto|bollette?|mutuo|prestito|debiti?|carta|tasse|obiettivo|salvadanaio|risparmi|emergenz\p{L}*|vacanz\p{L}*)(?!\p{L})/iu,
        reserved: /(?<!\p{L})(?:da|dai|dal|dall['’]|usa\p{L}*|attingi\p{L}*)\s*(?:\S+\s+){0,3}?(?:affitto|bollette?|risparmi|salvadanaio|obiettivo|emergenz\p{L}*)(?!\p{L})/iu,
        negated: /(?<!\p{L})(?:non|mai|senza)\s+(?:\S+\s+){0,1}?$/iu,
        hypothetical: /(?<!\p{L})(?:se|quando|una volta|dopo|appena|purché|finché)(?!\p{L})/iu,
    },
    nl: {
        and: ['en'], or: ['of'], unless: /tenzij/iu,
        purpose: /(?<!\p{L})(?:voor)(?!\p{L})/iu,
        obligation: /(?<!\p{L})(?:huur|rekening\p{L}*|hypotheek|lening|schulden?|creditcard|kosten|doel|spaarpot|spaargeld|noodfonds|vakantie|belasting\p{L}*)(?!\p{L})/iu,
        reserved: /(?<!\p{L})(?:uit|van|gebruik\p{L}*)\s+(?:\S+\s+){0,3}?(?:huur|rekening\p{L}*|spaargeld|spaarpot|doel|noodfonds)(?!\p{L})/iu,
        negated: /(?<!\p{L})(?:niet|geen|nooit|zonder)\s+(?:\S+\s+){0,1}?$/iu,
        hypothetical: /(?<!\p{L})(?:als|wanneer|zodra|nadat|mits|tot)(?!\p{L})/iu,
    },
    tr: {
        and: ['ve'], or: ['veya', 'ya da', 'yahut'], unless: /(?<!\p{L})meğer(?!\p{L})|olmadıkça/iu,
        // Turkish puts the purpose after the noun: "kira için".
        purpose: /(?<!\p{L})için(?!\p{L})/iu,
        obligation: /(?<!\p{L})(?:kira\p{L}*|fatura\p{L}*|kredi\p{L}*|borc\p{L}*|borç\p{L}*|hedef\p{L}*|birikim\p{L}*|acil\p{L}*|tatil\p{L}*|vergi\p{L}*)(?!\p{L})/iu,
        reserved: /(?:kira\p{L}*|fatura\p{L}*|birikim\p{L}*|hedef\p{L}*)\s*(?:paran\p{L}*\s+)?(?:\p{L}*dan|\p{L}*den|\p{L}*tan|\p{L}*ten)(?!\p{L})/iu,
        negated: /(?<!\p{L})(?:değil|yok|olmadan)\s+(?:\S+\s+){0,1}?$/iu,
        hypothetical: /\p{L}+(?:sa|se|san|sen|sanız|seniz)(?!\p{L})|(?<!\p{L})(?:eğer|sonra|kadar)(?!\p{L})/iu,
    },
    ar: {
        and: ['و'], or: ['أو', 'او'], unless: /إلا إذا|الا اذا|ما لم/u,
        purpose: /(?<!\p{L})(?:ل|لل|من أجل|لأجل)/u,
        obligation: /(?:الإيجار|الايجار|إيجار|ايجار|فواتير|الفواتير|قرض|ديون|الدين|هدف|الهدف|مدخرات|المدخرات|الطوارئ|عطلة|ضرائب)/u,
        reserved: /(?:من|استخدم)\s+(?:\S+\s+){0,3}?(?:الإيجار|الايجار|إيجار|فواتير|الفواتير|مدخرات|مدخراتك|المدخرات|الهدف|الطوارئ)/u,
        negated: /(?<!\p{L})(?:لا|لم|لن|بدون|دون)\s+(?:\S+\s+){0,1}?$/u,
        hypothetical: /(?<!\p{L})[وف]?(?:إذا|اذا|لو|إن|عندما|بعد|بمجرد|حتى|بشرط)/u,
    },
};

/** Symbols and codes of currencies, to tell a wallet amount from a foreign one. */
const CURRENCY_MARKS: [RegExp, string][] = [
    [/£|\bgbp\b|\bpounds?\b|\bquid\b|\bsterling\b|libras?|livres?|sterline|pfund|pond/iu, 'GBP'],
    [/€|\beur\b|\beuros?\b/iu, 'EUR'],
    [/\$|\busd\b|\bdollars?\b|bucks/iu, 'USD'],
    [/₦|\bngn\b|\bnaira\b/iu, 'NGN'],
    [/₺|\btl\b|\btry\b|\blira\b|\bliralık\b/iu, 'TRY'],
    [/\baed\b|\bdirhams?\b|درهم/iu, 'AED'],
];

/** The currency written next to an amount, or null when none is. */
function currencyAt(sentence: string, a: AmountSpan): string | null {
    const before = sentence.slice(Math.max(0, a.start - 4), a.start);
    const after = sentence.slice(a.end, a.end + 10);
    const near = (re: RegExp) => re.test(before) || new RegExp(`^\\s*(?:${re.source})`, re.flags).test(after);
    for (const [re, code] of CURRENCY_MARKS) if (near(re)) return code;
    return null;
}

const FUND_ENOUGH_TOLERANCE = 0.5;

function splitWords(text: string, list: string[]): string[] {
    if (list.length === 0) return [text];
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
    return text.split(re).filter(s => s.trim().length > 0);
}

/** One condition's typed reading, or 'other' when it states none the guard knows. */
function readCondition(
    seg: string, segStart: number, spans: AmountSpan[], facts: DecisionFacts, lang: GuardLanguage, markerAt: number | null,
): Cond[] {
    const lex = LEXICONS[lang];
    const cw = CLAIM_WORDS[lang];
    const yesIf = facts.verdict === 'yes_if';
    const limit = facts.ceiling ?? null;
    const wallet = String(facts.currency ?? '').toUpperCase();
    const own = spans.filter(a => a.start >= segStart && a.end <= segStart + seg.length).map(a => ({ ...a, start: a.start - segStart, end: a.end - segStart }));
    const perPeriodAt = (a: AmountSpan) => lex.perPeriod.test(seg.slice(Math.max(0, a.start - 15), a.end + 25));
    const foreign = (a: AmountSpan) => {
        const c = currencyAt(seg, a);
        return c != null && wallet !== '' && c !== wallet;
    };
    const fits = (v: number) => limit != null && limit > 0 && v <= limit + 0.5;
    const out: Cond[] = [];

    if (own.some(foreign)) return [{ kind: 'bad', why: 'currency' }];
    if (cw.reserved.test(seg)) return [{ kind: 'bad', why: 'reserved' }];

    // Saving or finding money: for this purchase, hypothetical, enough to matter.
    const save = lex.save.exec(seg);
    let saveRange: [number, number] | null = null;
    if (save) {
        const at = save.index;
        const after = at + save[0].length;
        const clause = clauseAround(seg, lex, at, after);
        const amount = own.find(a => a.start >= at && a.end <= clause.end) ?? [...own].reverse().find(a => a.start >= clause.start && a.end <= at);
        saveRange = [Math.min(at, amount?.start ?? at), Math.max(after, amount?.end ?? after)];
        // "Save £110 for rent", "put £110 into your jacket goal": what follows "for"/"into"
        // decides who the money is for, including when the saving phrase itself ends in it.
        const tail = seg.slice(at + 1);
        const purposeAt = cw.purpose.exec(tail);
        const purposeSubject = purposeAt ? subjectOf(tokens(tail.slice(purposeAt.index + purposeAt[0].length)).slice(0, 4), lex, facts.item) : null;
        // Money for rent or a goal is not money for this, unless "for" names the purchase ("your jacket goal").
        // German, Dutch, Turkish and Arabic can name the purpose before the verb ("110 € für
        // die Miete sparst", "kira için biriktirirsen"), so they read the whole condition.
        const scope = lang === 'de' || lang === 'nl' || lang === 'tr' || lang === 'ar' ? seg : seg.slice(at);
        const itemIsObligation = !!facts.item && tokens(facts.item).some(w => cw.obligation.test(w));
        const forObligation = purposeSubject !== 'purchase' && !itemIsObligation && cw.obligation.test(scope);
        // Hypothetical only when a condition word comes before the saving verb ("if you save", not "you'll save, if...").
        // Turkish marks it on the verb itself ("biriktirirsen"), so the marker may start where the verb does.
        const hypothetical = markerAt != null && markerAt <= segStart + at;
        if (cw.negated.test(seg.slice(0, at))) out.push({ kind: 'bad', why: 'negated_saving' });
        else if (lex.saveOn?.test(seg.slice(after)) || lex.saveOnBefore?.test(seg.slice(clause.start, at))) out.push({ kind: 'cut' });
        else if (purposeSubject === 'other' || forObligation) out.push({ kind: 'bad', why: 'other_purpose' });
        else if (cw.existing?.test(seg) && !hypothetical) out.push(facts.user_claim ? { kind: 'claim' } : { kind: 'bad', why: 'existing_unverified' });
        else if (!hypothetical) out.push(facts.user_claim ? { kind: 'claim' } : { kind: 'bad', why: 'asserted_saving' });
        else if (!amount) out.push({ kind: 'fund', enough: true });
        else if (perPeriodAt(amount)) out.push({ kind: 'fund', enough: true }); // the weekly plan; repairWeeklySaving checks its figure
        else {
            const gap = facts.shortfall ?? (yesIf ? 0 : null);
            out.push({ kind: 'fund', enough: gap != null && amount.value + FUND_ENOUGH_TOLERANCE >= gap });
        }
    }
    const outsideSave = (a: AmountSpan) => !saveRange || a.end <= saveRange[0] || a.start >= saveRange[1];

    // A price for the purchase: "one under £60", "a second-hand one for £20".
    for (const m of seg.matchAll(globalOf(lex.cap))) {
        const capStart = m.index!;
        const capEnd = capStart + m[0].length;
        const amount = lex.capAmountBefore
            ? [...own].reverse().find(a => a.end <= capStart && capStart - a.end <= 12)
            : own.find(a => a.start >= capEnd && a.start - capEnd <= 6);
        if (!amount || !outsideSave(amount)) continue;
        const phraseStart = Math.min(capStart, amount.start);
        const clause = clauseAround(seg, lex, phraseStart, Math.max(capEnd, amount.end));
        const about = subjectOf(tokens(seg.slice(clause.start, phraseStart)).reverse(), lex, facts.item);
        if (about === 'other' || perPeriodAt(amount)) out.push({ kind: 'cut' });
        else out.push({ kind: 'alt', enough: fits(amount.value) });
    }
    for (const m of seg.matchAll(globalOf(lex.cheaper))) {
        const at = m.index!;
        const after = at + m[0].length;
        const clause = clauseAround(seg, lex, at, after);
        const ahead = subjectOf(tokens(seg.slice(after, clause.end)).slice(0, 2), lex, facts.item);
        const about = ahead ?? subjectOf(tokens(seg.slice(clause.start, at)).reverse(), lex, facts.item);
        if (about === 'other') {
            out.push({ kind: 'cut' });
            continue;
        }
        const amount = own.find(a => a.start >= clause.start && a.end <= clause.end && outsideSave(a));
        out.push({ kind: 'alt', enough: amount ? !perPeriodAt(amount) && fits(amount.value) : limit != null && limit > 0 });
    }
    // "Find one for £20" / "get it for £60": a price for a version of the purchase.
    if (lang === 'en' && !out.some(c => c.kind === 'alt')) {
        for (const a of own) {
            if (!outsideSave(a)) continue;
            const lead = seg.slice(0, a.start);
            const m = /\b(?:find|found|get|grab|pick(?:ing)? up|buy|spot|score)\s+((?:\S+\s+){0,4}?)(?:for|at)\s*(?:only\s+|just\s+|about\s+|around\s+)?\S{0,3}$/iu.exec(lead);
            if (!m) continue;
            const about = subjectOf(tokens(m[1]).reverse(), lex, facts.item);
            if (about === 'other') out.push({ kind: 'cut' });
            else out.push({ kind: 'alt', enough: !perPeriodAt(a) && fits(a.value) });
        }
    }

    // Waiting and payday: a yes_if route, on computed days only.
    const waits = lang === 'en' ? /\bwait\b|\buntil\b|\btill\b/i.test(seg) || lex.payday.test(seg) : lex.payday.test(seg);
    // A day is a waiting claim when the condition waits, or names nothing else ("Yes, on Friday").
    // "Put £110 aside by Friday" is a saving with a deadline, not a claim about Friday.
    if (lang === 'en' && (waits || out.length === 0)) {
        const day = namesComputedDay(seg, [facts.wait_until, facts.next_money_date]);
        if (day === false) out.push({ kind: 'bad', why: 'wrong_day' });
        else if (day === true || waits) out.push({ kind: 'time', ok: true });
    } else if (waits) out.push({ kind: 'time', ok: true });

    if (lex.spendLess.test(seg)) out.push({ kind: 'cut' });
    return out.length > 0 ? out : [{ kind: 'other' }];
}

/** Is this condition enough by itself for the computed decision? */
function enough(c: Cond, facts: DecisionFacts): boolean {
    const yesIf = facts.verdict === 'yes_if';
    switch (c.kind) {
        case 'fund': case 'alt': return c.enough;
        case 'claim': return true;
        case 'cut': return yesIf;
        case 'time': return yesIf && c.ok;
        default: return false;
    }
}

/**
 * Read an approving sentence as a claim and check it against the facts (see
 * the section header). A sentence that does not open with an approval, asks a
 * question, quotes someone or negates the purchase is 'none'.
 */
export function assessApproval(sentence: string, facts: DecisionFacts, language: string | null | undefined): ClaimAssessment {
    const lang = guardLanguage(language);
    if (!lang) return { kind: 'none' };
    const lex = LEXICONS[lang];
    const cw = CLAIM_WORDS[lang];
    const first = sentence.trim();
    if (!first || /[?¿؟"“”«»]/u.test(first)) return { kind: 'none' };
    const opener = lex.approval.exec(first);
    if (!opener) return { kind: 'none' };
    if (lex.negation.test(first.replace(lex.reassurance, ' '))) return { kind: 'none' };
    if (cw.unless.test(first)) return { kind: 'unsupported', why: 'unless' };

    const spans = conditionAmounts(first, facts, lang);
    const body = first.slice(opener.index + opener[0].length);
    const bodyStart = opener.index + opener[0].length;
    const hypoAt = cw.hypothetical.exec(body);
    // Alternatives first, then the joint conditions inside each one.
    let cursor = 0;
    const groups: Cond[][] = [];
    for (const alt of splitWords(body, cw.or)) {
        const altStart = body.indexOf(alt, cursor);
        cursor = altStart + alt.length;
        const conds: Cond[] = [];
        let inner = 0;
        for (const part of splitWords(alt, cw.and)) {
            const partStart = alt.indexOf(part, inner);
            inner = partStart + part.length;
            const absolute = bodyStart + altStart + partStart;
            // Hypothetical when a condition word comes before this part ("if you save £110 and ...").
            conds.push(...readCondition(part, absolute, spans, facts, lang, hypoAt ? bodyStart + hypoAt.index : null));
        }
        groups.push(conds);
    }
    let anyAlternative = false;
    for (const conds of groups) {
        const bad = conds.find((c): c is { kind: 'bad'; why: string } => c.kind === 'bad');
        if (bad) return { kind: 'unsupported', why: bad.why };
        const sufficient = conds.filter(c => enough(c, facts));
        if (sufficient.length === 0) {
            const known = conds.filter(c => c.kind !== 'other');
            return { kind: 'unsupported', why: known.length === 0 ? 'no_condition' : 'not_enough' };
        }
        if (sufficient.every(c => c.kind === 'alt')) anyAlternative = true;
    }
    return anyAlternative ? { kind: 'alternative' } : { kind: 'route' };
}

/** True when the condition in this approving sentence is one the computed facts support. */
export function conditionSupported(sentence: string, facts: DecisionFacts, lang: GuardLanguage): boolean {
    const a = assessApproval(sentence, facts, lang);
    return a.kind === 'route' || a.kind === 'alternative';
}

/**
 * 'repair' when the reply's first sentence approves a purchase the check did
 * not approve: a plain approval, or one whose condition the facts do not
 * support. null when the decision is a go or the opener is fine.
 */
export function approvalConflict(text: string, tag: 'go' | 'wait' | 'skip', facts: DecisionFacts, language: string | null | undefined): 'repair' | null {
    if (tag === 'go') return null;
    return assessApproval(firstSentence(text), facts, language).kind === 'unsupported' ? 'repair' : null;
}

// ── Composing the reply around the computed decision ────────────────────────
//
// The decision is the check's; the explanation is the model's. When the opener
// approves on something the facts do not support, the computed decision
// sentence replaces it, and the model's later sentences stay when they make no
// money claim of their own (no figure, no approval or "it fits", no pointer back
// to the condition that was removed). That keeps the warmth and the joke
// without keeping a sentence that was written for the wrong answer. Other
// languages keep only the computed sentence: their remainder cannot be read.

/** An English approval strong enough to matter mid-reply ("Honestly, just buy it."). */
const EN_STRONG_APPROVAL = /^[\s\p{P}\p{S}]*(?:(?:honestly|so|just|really|seriously|look|ok(?:ay)?|yes|yeah|sure)[,!]?\s+)*(?:go (?:ahead|for it)|buy it|get it|grab it|treat yourself|you can (?:afford|have|buy|get) it|it(?:['’]s| is) (?:fine|affordable|ok(?:ay)?)|that(?:['’]s| is) (?:fine|affordable))(?![\p{L}])/iu;
const EN_UNSAFE_REMAINDER = /[\d£$€₦₺]|\b(?:enjoy|treat yourself|deserve|splurge|worth (?:it|every)|go (?:ahead|for it)|grab it|buy it|get it|afford(?:able)?|fits?|fitting|plenty|loads of|room for|no problem|within (?:your )?(?:budget|limit)|easily|comfortably|covered|sorted|yes)\b|^\s*(?:that way|this way|then|doing (?:that|this)|after that|once you|with that|so|and|but|plus|also)\b|\b(?:that|this|the) (?:saving|plan|way|money|amount|deal|condition)\b|\bif you\b/i;
const MAX_KEPT_SENTENCES = 2;

const sentencesOf = (text: string): string[] => text.trim().split(/(?<=[.!?؟])\s+/u).filter(Boolean);

/** The model's sentences after its opener that are safe beside the computed decision (English only). */
export function safeExplanation(text: string, language: string | null | undefined): string[] {
    if (guardLanguage(language) !== 'en') return [];
    return sentencesOf(text).slice(1).filter(s => !EN_UNSAFE_REMAINDER.test(s) && !EN_STRONG_APPROVAL.test(s)).slice(0, MAX_KEPT_SENTENCES);
}

export type DecisionPath = 'normal' | 'verdict_prose_repair' | 'verdict_tag_repair' | 'verdict_alternative_lead';

export interface DecisionComposition {
    text: string;
    path: DecisionPath;
    /** Later sentences dropped because they approved on nothing the facts support. */
    droppedApprovals: number;
    /** Why the opener was repaired, for telemetry. */
    why: string | null;
}

/**
 * The reply for a non-go decision: the model's words where they agree with the
 * check, the computed decision where they do not. `decision` is the computed
 * sentence (purchaseVerdictSentence). `tagConflict` is the translated-reply
 * signal that the model wrote for another decision.
 */
export function composeDecisionReply(
    text: string, facts: DecisionFacts, language: string | null | undefined, decision: string, opts: { tagConflict?: boolean } = {},
): DecisionComposition {
    const opener = assessApproval(firstSentence(text), facts, language);
    // Under a yes_if the badge already says "yes, on a condition", so a cheaper version is one
    // more such condition. Under a not-yet a bare "Yes" would contradict the badge.
    if (opener.kind === 'alternative' && facts.verdict === 'not_yet') {
        const lead = firstSentence(decision);
        return { text: text.includes(lead) ? text : `${lead} ${text.trim()}`, path: 'verdict_alternative_lead', droppedApprovals: 0, why: null };
    }
    if (opener.kind === 'unsupported' || (opts.tagConflict && opener.kind === 'none')) {
        const kept = opts.tagConflict ? [] : safeExplanation(text, language);
        return {
            text: [decision.trim(), ...kept].join(' '),
            path: opts.tagConflict ? 'verdict_tag_repair' : 'verdict_prose_repair',
            droppedApprovals: 0,
            why: opener.kind === 'unsupported' ? opener.why : 'tag',
        };
    }
    // The opener agrees; a later "Honestly, just buy it." must not undo it (English).
    if (guardLanguage(language) !== 'en') return { text, path: 'normal', droppedApprovals: 0, why: null };
    const sentences = sentencesOf(text);
    // Read a mid-reply approval as an opener: fillers off, then "Yes, ..." so the claim reader sees it.
    const asOpener = (s: string) => `Yes, ${s.replace(/^(?:[\s\p{P}]*(?:honestly|so|just|really|seriously|look|ok(?:ay)?|yes|yeah|sure)[,!]?\s+)+/iu, '')}`;
    const kept = sentences.filter((s, i) => i === 0 || !EN_STRONG_APPROVAL.test(s) || assessApproval(asOpener(s), facts, 'en').kind !== 'unsupported');
    const dropped = sentences.length - kept.length;
    return { text: dropped > 0 ? kept.join(' ') : text, path: 'normal', droppedApprovals: dropped, why: null };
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
