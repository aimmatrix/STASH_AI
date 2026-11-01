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
        reassurance: /\bno (?:worries|worry|problem|stress|bother|doubt|harm|issue|biggie)\b|\bdon['’]?t (?:worry|stress|overthink|sweat it|panic|fret)\b|\bnever mind\b/gi,
        condition: words(['if', 'unless', 'only', 'but', 'though', 'although', 'however', 'except', 'once', 'until', 'till', 'provided', 'as long as', 'up to', 'below', 'under',
            'at most', 'before', 'after', 'when', 'as soon as']),
        save: stems(['sav(?:e|ed|es|ing)', 'tuck(?:ed|ing)? away', 'squirrel(?:l?ed|l?ing)? away', 'salt(?:ed|ing)? away', 'accumulat', 'stash(?:ing|ed)? (?:away |aside )?', 'spar(?:e|es|ed|ing)(?! (?:a thought|me))', 'put(?:ting)? [^.]{0,25}?(?:aside|away|by|into|towards?)', 'mov(?:e|ing) [^.]{0,25}?(?:into|to) (?:your |the |a )?\\p{L}* ?(?:goal|pot)', 'set(?:ting)? [^.]{0,25}?aside', 'build(?:ing)? up', 'f(?:ind|inding|ound) the (?:other|extra|remaining|rest|missing)',
            'cover(?:ed|ing)? the (?:gap|difference|rest|shortfall)', 'clos(?:e|ed|ing) the gap']),
        spendLess: stems(['spend(?:ing)? less', 'cut(?:ting)? back', 'go(?:ing)? easy', 'keep(?:ing)? (?:the )?(?:rest|next|tomorrow|this week|the week|things|it)\\b[^.]*\\b(?:light|lean|tight|low|quiet)',
            'tight', 'careful', 'light', 'lean', 'leaves? you', 'borrow(?:s|ing)? from']),
        payday: stems(['pay ?day', '(?:get|are|get) paid', 'remuneration', 'pay ?packet', 'wages? (?:land|arrive|come)', 'next harvest', '(?:coins|money|wages|pay) (?:return|arrive|come back|lands?)', "\\p{L}+['’]s wages", 'wages', 'your (?:next )?(?:pay|wage|salary|paycheque|paycheck)', 'next money', 'money comes in', 'income (?:lands|arrives|comes)']),
        cap: words(['under', 'below', 'up to', 'at most', 'max(?:imum)?', 'less than', 'no more than', 'within', 'drops? to', 'comes? down to', '(?:is |gets )?reduced to', 'goes? down to', 'marked down to', 'falls? to']),
        cheaper: stems(['cheaper', 'second-?hand', 'on sale', 'discount', 'a sale', 'pre-?owned', 'pre-?loved', 'used (?:one|jacket|pair|version)', 'refurb', 'charity shop', 'thrift', 'vinted', 'ebay', 'depop']),
        perPeriod: words(['a (?:week|day|month)', 'per (?:week|day|month)', 'weekly', 'daily', 'monthly', 'each (?:week|day|month)', 'every (?:week|day|month)', 'every (?:payday|pay ?day|monday|tuesday|wednesday|thursday|friday|saturday|sunday)']),
        clause: ['if', 'unless', 'but', 'though', 'although', 'however', 'except', 'once', 'until', 'till', 'provided', 'as long as', 'when', 'as soon as', 'and', 'or', 'so', 'then',
            'while', 'because', 'just', 'instead'],
        neutral: ['you', 'i', 'we', 'it', 's', 'the', 'a', 'an', 'only', 'just', 'still', 'also', 'really', 'can', 'could', 'would', 'will', 'll', 've', 'have', 'has', 'find', 'found',
            'get', 'got', 'grab', 'buy', 'buying', 'bought', 'pay', 'paying', 'paid', 'is', 'are', 'be', 'comes', 'come', 'coming', 'in', 'for', 'at', 'priced', 'costs', 'cost', 'costing',
            'goes', 'go', 'going', 'stay', 'stays', 'keep', 'keeping', 'to', 'of', 'on', 'ahead', 'sure', 'yes', 'yeah', 'pick', 'up', 'pounds', 'quid', 'euros',
            'dollars', 'naira', 'dirhams', 'gbp', 'eur', 'usd', 'ngn', 'aed', 'spot', 'see', 'your', 'my', 'that', 'this', 'other', 'rest', 'remaining', 'extra',
            'difference', 'gap', 'shortfall', 'first', 'missing', 'more', 'enough', 'money', 'cash',
            // Time words: "put £20 aside for 9 weeks" says how long, not what the money is for.
            'week', 'weeks', 'month', 'months', 'day', 'days', 'year', 'years', 'while', 'now', 'about', 'around', 'roughly', 'nearly', 'next'],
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
        spendLess: stems(['gast\\p{L}* menos', 'recort', 'ajust', 'con cuidado', 'apretad', 'con calma', 'despacio', 'modérate', 'moderarte']),
        payday: stems(['cobr', 'nómina', 'nomina', 'sueldo', 'salario', 'día de pago', 'próximo ingreso', 'te paguen', 'te pagan']),
        cap: words(['menos de', 'por debajo de', 'hasta', 'como máximo', 'máximo']),
        cheaper: stems(['más barat', 'mas barat', 'más económic', 'rebaj', 'oferta', 'segunda mano', 'usad']),
        perPeriod: words(['a la semana', 'por semana', 'semanal\\p{L}*', 'al día', 'por día', 'al mes', 'por mes', 'cada semana', 'cada día', 'cada mes']),
        clause: ['si', 'cuando', 'después', 'una vez', 'hasta que', 'pero', 'siempre que', 'mientras', 'antes', 'en cuanto', 'y', 'o', 'así que', 'aunque'],
        neutral: ['tú', 'te', 'lo', 'la', 'el', 'los', 'las', 'un', 'sí', 'si', 'solo', 'sólo', 'encuentras', 'encuentres', 'consigues', 'consigas', 'compras', 'compres', 'pagas',
            'pagues', 'cuesta', 'cueste', 'cuestan', 'está', 'esté', 'es', 'sea', 'por', 'de', 'que', 'en', 'mantienes', 'mantengas', 'dejas', 'dejes', 'euros', 'euro', 'libras'],
        refs: ['uno', 'una', 'otro', 'otra', 'versión', 'modelo', 'opción', 'alternativa', 'precio', 'algo'],
        saveOn: /^\s*(?:\p{L}{1,30}\s+)?en(?!\p{L})/iu,
    },
    fr: {
        approval: start(['oui', 'si(?=\\s*[,!.])', 'bien sûr', 'vas-y', 'allez', 'fonce', "d['’]accord", 'ok', 'absolument', 'carrément', 'achète-(?:le|la|les)',
            'fais-toi plaisir', "tu peux (?:te l['’]offrir|l['’]acheter)"]),
        negation: words(['non', 'pas', 'jamais', 'attends', 'plutôt pas']),
        reassurance: /pas de (?:souci|soucis|problème|stress)|ne t['’]inquiète pas|t['’]inquiète pas/giu,
        condition: stems(['si ', "s['’]il", "s['’]tu", 'quand', 'après', 'une fois', 'jusqu', 'seulement', 'mais', 'à condition', 'tant que', 'avant', 'dès que', 'lorsque']),
        save: stems(['économis', 'épargn', 'mett\\p{L}*\\s+(?:\\S+\\s+){0,3}?de côté', 'mets\\s+(?:\\S+\\s+){0,3}?de côté', 'mis\\s+(?:\\S+\\s+){0,3}?de côté', 'combl\\p{L}* (?:l[ae] |la )?(?:écart|différence)']),
        spendLess: stems(['dépens\\p{L}* moins', 'doucement', 'mollo', 'réduis', 'réduire', 'serr', 'fais attention', 'prudent', 'léger', 'légère']),
        payday: stems(['paie', 'paye', 'salaire', 'payé', 'prochain revenu', 'virement']),
        cap: words(['moins de', 'sous', 'en dessous de', "jusqu['’]à", 'au maximum', 'maximum']),
        cheaper: stems(['moins ch', 'soldes', 'promo', "d['’]occasion", 'occasion']),
        perPeriod: words(['par semaine', 'chaque semaine', 'par jour', 'par mois', 'chaque mois', 'hebdomadaire']),
        clause: ['si', "s['’]il", 'quand', 'après', 'une fois', 'mais', 'à condition', 'tant que', 'avant', 'dès que', 'lorsque', 'et', 'ou', 'donc'],
        neutral: ['tu', 'te', 't', 'la', 'le', 'les', 'l', 'un', 'si', 's', 'il', 'elle', 'en', 'trouves', 'trouve', 'achètes', 'paies', 'payes', 'coûte', 'est', 'soit', 'à', 'pour',
            'de', 'seulement', 'juste', 'gardes', 'restes', 'oui', 'euros', 'euro', 'livres'],
        refs: ['un', 'une', 'modèle', 'version', 'option', 'prix', 'autre'],
        saveOn: /^\s*(?:\p{L}{1,30}\s+)?sur(?!\p{L})/iu,
    },
    de: {
        approval: start(['ja', 'klar', 'na klar', 'kauf (?:es|ihn|sie)(?: dir)?', "mach(?: es|['’]s)", 'natürlich', 'auf jeden fall', 'absolut', 'sicher', 'gönn dir', 'leg los',
            'du kannst (?:es|ihn|sie) (?:dir )?(?:kaufen|leisten)']),
        negation: words(['nein', 'nicht', 'kein\\p{L}*', 'nie', 'niemals', 'noch nicht', 'warte']),
        reassurance: /kein(?:e)? (?:problem|sorge|sorgen|stress)|keine angst|mach dir keine sorgen/giu,
        condition: words(['wenn', 'falls', 'sobald', 'nachdem', 'nach', 'erst', 'nur', 'aber', 'bis', 'solange', 'vor', 'vorausgesetzt']),
        save: stems(['spar', 'gespar', 'zurückleg', 'zurückgeleg', 'beiseite', 'zur seite', 'die lücke']),
        spendLess: stems(['weniger aus', 'sparsam', 'zurückhalt', 'vorsichtig', 'knapp']),
        payday: stems(['gehalt', 'zahltag', 'lohn', 'bezahlt', 'nächste\\p{L}* (?:geld|einkommen)']),
        cap: words(['unter', 'bis zu', 'höchstens', 'maximal', 'weniger als']),
        cheaper: stems(['günstiger', 'billiger', 'gebraucht', 'im angebot', 'reduziert']),
        perPeriod: words(['pro woche', 'die woche', 'jede woche', 'wöchentlich', 'pro tag', 'am tag', 'pro monat', 'im monat', 'monatlich']),
        clause: ['wenn', 'falls', 'sobald', 'nachdem', 'aber', 'bis', 'solange', 'vorausgesetzt', 'und', 'oder', 'also'],
        neutral: ['du', 'es', 'ihn', 'sie', 'dir', 'nur', 'findest', 'kaufst', 'zahlst', 'bezahlst', 'kostet', 'für', 'ist', 'bleibt', 'hältst', 'das', 'der', 'die', 'den', 'dem',
            'ja', 'euro', 'pfund', 'noch', 'dafür'],
        refs: ['eine', 'einen', 'ein', 'eins', 'modell', 'version', 'variante', 'preis', 'andere', 'anderen'],
        saveOn: /^\s*(?:\p{L}{1,30}\s+)?(?:bei|an)(?!\p{L})/iu,
        saveOnBefore: /(?<!\p{L})(?:bei|beim|am|an)\s+(?:\p{L}{1,30}\s+)?\p{L}{1,30}\s*$/iu,
    },
    it: {
        approval: start(['sì', 'si(?=\\s*[,!.])', 'certo', 'vai', 'compral[oaie]', 'assolutamente', "d['’]accordo", 'ok', 'perfetto', 'concediti', 'puoi permettert\\p{L}*']),
        negation: words(['no', 'non', 'mai', 'aspetta', 'meglio di no']),
        reassurance: /nessun problema|non preoccuparti|non ti preoccupare|tranquill\p{L}*/giu,
        condition: words(['se', 'quando', 'dopo', 'una volta', 'solo', 'soltanto', 'ma', 'finché', 'purché', 'prima', 'appena']),
        save: stems(['risparmi', 'mett\\p{L}* da parte', 'mess\\p{L}* da parte', 'accantona', 'copr\\p{L}* la differenza']),
        spendLess: stems(['spend\\p{L}* meno', 'taglia', 'con attenzione', 'stringi', 'legger', 'vai piano', 'andare piano', 'con calma']),
        payday: stems(['stipendio', 'paga', 'busta paga', 'pagato', 'prossim\\p{L}* (?:entrata|incasso)']),
        cap: words(['meno di', 'sotto', 'fino a', 'al massimo', 'massimo']),
        cheaper: stems(['più economic', 'meno car', 'in saldo', 'scont', 'usat', 'di seconda mano']),
        perPeriod: words(['a settimana', 'alla settimana', 'ogni settimana', 'settimanal\\p{L}*', 'al giorno', 'al mese', 'ogni mese']),
        clause: ['se', 'quando', 'dopo', 'una volta', 'ma', 'finché', 'purché', 'prima', 'appena', 'e', 'o', 'quindi'],
        neutral: ['tu', 'ti', 'lo', 'la', 'il', 'un', 'sì', 'si', 'trovi', 'compri', 'paghi', 'costa', 'è', 'sia', 'per', 'a', 'tieni', 'solo', 'di', 'da', 'euro', 'sterline'],
        refs: ['uno', 'una', 'modello', 'versione', 'prezzo', 'altro', 'altra'],
        saveOn: /^\s*(?:\p{L}{1,30}\s+)?su(?:l|lla|i|gli|lle)?(?!\p{L})/iu,
    },
    nl: {
        approval: start(['ja', 'zeker', 'doe het', 'doen', 'koop (?:het|hem|ze)', 'natuurlijk', 'absoluut', 'prima', 'tuurlijk', 'ga ervoor', 'gun het jezelf',
            'je kunt (?:het|hem) (?:kopen|betalen)']),
        negation: words(['nee', 'niet', 'geen', 'nooit', 'nog niet', 'wacht']),
        reassurance: /geen (?:zorgen|probleem|stress)|maak je geen zorgen/giu,
        condition: words(['als', 'wanneer', 'zodra', 'nadat', 'na', 'pas', 'alleen', 'maar', 'tot', 'mits', 'voordat', 'voor']),
        save: stems(['spaar', 'spaart', 'sparen', 'gespaard', 'opzij', 'apart (?:zet|leg)', 'apart gezet', 'het gat']),
        spendLess: stems(['minder uit', 'zuinig', 'voorzichtig', 'krap', 'rustig aan']),
        payday: stems(['salaris', 'loon', 'betaaldag', 'uitbetaald', 'betaald krijgt', 'volgende (?:inkomen|geld)']),
        cap: words(['onder', 'tot', 'maximaal', 'hooguit', 'minder dan']),
        cheaper: stems(['goedkoper', 'uitverkoop', 'korting', 'tweedehands']),
        perPeriod: words(['per week', 'elke week', 'wekelijks', 'per dag', 'per maand', 'elke maand']),
        clause: ['als', 'wanneer', 'zodra', 'nadat', 'maar', 'tot', 'mits', 'voordat', 'en', 'of', 'dus'],
        neutral: ['je', 'jij', 'het', 'hem', 'ze', 'de', 'vindt', 'koopt', 'betaalt', 'kost', 'is', 'voor', 'houdt', 'alleen', 'ja', 'euro', 'pond', 'er', 'ervoor'],
        refs: ['een', 'eentje', 'model', 'versie', 'prijs', 'exemplaar', 'andere'],
        saveOn: /^\s*(?:\p{L}{1,30}\s+)?op(?!\p{L})/iu,
    },
    tr: {
        approval: start(['evet', 'tabii', 'tabi', 'elbette', 'kesinlikle', 'olur', 'tamam', 'al(?:ın|abilirsin)?(?=[\\s,.!])', 'hemen al', 'kendini şımart', 'alabilirsin']),
        negation: words(['hayır', 'değil', 'yok', 'bekle', 'alma', 'almayın', 'henüz', 'olmaz', 'asla']),
        reassurance: /sorun yok|sorun olmaz|problem olmaz|merak etme|endişelenme|dert etme/giu,
        condition: new RegExp(`(?<!${L})(?:eğer|sonra|ancak|yalnızca|sadece|ama|kadar|önce|şartıyla)(?!${L})|\\p{L}{1,30}(?:sa|se|san|sen|sanız|seniz)(?!${L})`, 'iu'),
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
        spendLess: stems(['أنفق أقل', 'انفق اقل', 'قلل', 'تقليل', 'بحذر', 'خفف', 'خففت', 'تخفيف'], '[وف]?'),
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
    & Partial<Pick<CheckResult, 'item' | 'user_claim' | 'price' | 'your_share' | 'weeks_to_save' | 'window_budget' | 'safe_today' | 'daily_allowance' | 'left_after' | 'per_day_after' | 'cut_per_day' | 'weekly_save'>>
    & { /** Amounts the user wrote this turn, other than the price (their own weekly figure counts). */ stated_amounts?: number[] }
    & { /** The user's local day, YYYY-MM-DD, for relative dates ("tomorrow"). */ today?: string | null };

export function firstSentence(text: string): string {
    return text.trim().split(/(?<=[.!?؟।])\s+|\n+/u)[0] ?? '';
}

interface AmountSpan { value: number; start: number; end: number; /** Written next to a currency but not a well-formed amount ("£6,0"). */ malformed?: boolean }

// Whole month names only: "the £25 mark" is not 25 March.
const EN_MONTH_WORD = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const EN_DAY_MONTH = new RegExp(`(?<![£$€₦₺\\d.,])\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${EN_MONTH_WORD}(?![\\p{L}])|\\b${EN_MONTH_WORD}\\s+\\d{1,2}\\b`, 'giu');

// ── Dates are not money (review of a733891d, 29 Oct) ────────────────────────
//
// "Yes, once payday lands on the 4th" was read as a £4 version of the jacket,
// so a payday approval passed as a cheaper alternative. A day of the month is
// a date in every app language: an ordinal ("4th", "1er", "4e", "4º", "4'ünde"),
// a day next to a month name, or a day after a date article ("le 4", "am 4.").
// These are blanked before amounts are read, and dayCheck reads them as days.

/** Month names, January first; whole words only. */
const MONTH_NAMES: Record<GuardLanguage, string[]> = {
    en: ['jan(?:uary)?', 'feb(?:ruary)?', 'mar(?:ch)?', 'apr(?:il)?', 'may', 'june?', 'july?', 'aug(?:ust)?', 'sept?(?:ember)?', 'oct(?:ober)?', 'nov(?:ember)?', 'dec(?:ember)?'],
    es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 's[ie]p?tiembre', 'octubre', 'noviembre', 'diciembre'],
    fr: ['janvier', 'f[ée]vrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'ao[uû]t', 'septembre', 'octobre', 'novembre', 'd[ée]cembre'],
    de: ['j(?:a|ä)nn?(?:uar|er)', 'februar', 'm(?:ä|ae)rz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'],
    it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
    nl: ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'],
    tr: ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'],
    ar: ['يناير', 'فبراير', 'مارس', 'أبريل|ابريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس|اغسطس', 'سبتمبر', 'أكتوبر|اكتوبر', 'نوفمبر', 'ديسمبر'],
};
const DATE_LANGS = Object.keys(MONTH_NAMES) as GuardLanguage[];
/** A day written as an ordinal, in any app language. */
const ORDINAL_DAY = /(?<![\p{L}\d£$€₦₺.,])(\d{1,2})(?:st|nd|rd|th|er|ère|ème|eme|e|de|ste|º|°|ª|['’](?:inci|ıncı|uncu|üncü|nci|ncı|ncu|ncü|inde|ında|unda|ünde|nde|nda|i|ı|u|ü|si|sı|su|sü))(?![\p{L}\d])/giu;
/** A day after a date article, with no currency after it ("on the 4", "le 4", "el día 4", "am 4.", "يوم 4"). */
const ARTICLE_DAY = /(?<![\p{L}])(?:on the|by the|until the|till the|from the|le|el(?: día)?|il(?: giorno)?|op de|am|zum|bis zum|vom|ab dem|يوم)\s+(\d{1,2})(?:\.(?!\d))?(?!\d|[.,]\d|\s*(?:[£$€₦₺]|eur|euros?|libras?|livres?|sterlin\p{L}*|pfund|pond|tl|lira|pounds?|quid|%))/giu;

interface DateSpan { start: number; end: number; day: number; month: number | null }

/** The days of the month a text names, in the given languages (all of them when none is given). */
function namedDates(text: string, langs: GuardLanguage[] = DATE_LANGS): DateSpan[] {
    const out: DateSpan[] = [];
    const push = (start: number, end: number, day: number, month: number | null) => {
        if (day >= 1 && day <= 31 && !out.some(d => start < d.end && end > d.start)) out.push({ start, end, day, month });
    };
    for (const lang of langs) {
        const months = MONTH_NAMES[lang];
        const alt = months.map(m => `(?:${m})`).join('|');
        const monthOf = (word: string) => months.findIndex(m => new RegExp(`^(?:${m})$`, 'iu').test(word));
        // "4 November", "4. November", "4 de noviembre", "4th of March", "November 4".
        const dayMonth = new RegExp(`(?<![\\p{L}\\d£$€₦₺.,])(\\d{1,2})(?:st|nd|rd|th|er|e|º|°)?\\.?\\s+(?:de\\s+|of\\s+)?(${alt})(?![\\p{L}])|(?<![\\p{L}])(${alt})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\p{L}\\d])`, 'giu');
        for (const m of text.matchAll(dayMonth)) push(m.index!, m.index! + m[0].length, Number(m[1] ?? m[4]), monthOf(m[2] ?? m[3]));
    }
    for (const m of text.matchAll(ORDINAL_DAY)) push(m.index!, m.index! + m[0].length, Number(m[1]), null);
    for (const m of text.matchAll(ARTICLE_DAY)) push(m.index!, m.index! + m[0].length, Number(m[1]), null);
    return out.sort((a, b) => a.start - b.start);
}

/** Digit amounts in any of the app's number formats ("1.200,50 €", "70 TL"), with where they sit. */
function digitAmountSpans(text: string): AmountSpan[] {
    const out: AmountSpan[] = [];
    // A date or time is not money: "30 Oct", "4/11", "18:00", "the 4th", "le 4". Blanked to the same length so positions hold.
    const blank = (m: string) => ' '.repeat(m.length);
    // A year is not money ("in 1994").
    // "0%" is a rate, not a £0 version of the purchase.
    let cleaned = text.replace(/\b20\d\d-\d\d-\d\d\b/g, blank).replace(/(?<![£$€₦₺\d.,]\s?)\b(?:19|20)\d\d\b(?!\s*(?:[£$€₦₺]|pounds?|quid|euros?|libras?|livres?|pfund|sterline|pond|tl))/giu, blank).replace(/\d{1,2}[:/]\d{1,2}/g, blank).replace(EN_DAY_MONTH, blank).replace(/\d+(?:[.,]\d+)?\s*%/g, blank);
    for (const d of namedDates(cleaned)) cleaned = cleaned.slice(0, d.start) + blank(cleaned.slice(d.start, d.end)) + cleaned.slice(d.end);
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

/** The same sentence is read for amounts by several rules; reading it once matters on long replies. */
const AMOUNT_CACHE = new Map<string, AmountSpan[]>();

function conditionAmounts(sentence: string, facts: DecisionFacts, lang: GuardLanguage): AmountSpan[] {
    const key = `${lang}|${facts.currency}|${sentence}`;
    const hit = AMOUNT_CACHE.get(key);
    if (hit) return hit;
    // In English a comma then one digit next to a currency ("£6,0") is no amount; "£12.5" is, and so is a
    // European "6,5 €".
    const broken = lang !== 'en' ? [] : [...sentence.matchAll(/(?<![\d.,])\d+,\d(?![\d.,]*\d)(?![kKmM])/g)]
        .map(m => ({ value: Number.NaN, start: m.index!, end: m.index! + m[0].length, malformed: true }))
        .filter(a => currencyAt(sentence, a) != null);
    const read = conditionAmountsRead(sentence, facts, lang).filter(a => !/^\s*%/.test(sentence.slice(a.end))
        && !(a.value >= 1900 && a.value <= 2099 && Number.isInteger(a.value) && currencyAt(sentence, a) == null && !/[£$€₦₺]/u.test(sentence.slice(Math.max(0, a.start - 2), a.end))));
    const out = broken.length === 0 ? read
        : [...read.filter(a => !broken.some(b => a.start < b.end && a.end > b.start)), ...broken].sort((a, b) => a.start - b.start);
    if (AMOUNT_CACHE.size > 256) AMOUNT_CACHE.clear();
    AMOUNT_CACHE.set(key, out);
    return out;
}

function conditionAmountsRead(sentence: string, facts: DecisionFacts, lang: GuardLanguage): AmountSpan[] {
    const digits = digitAmountSpans(sentence);
    if (lang === 'en') {
        // English reads money with the app's own parser. Digits written next to a currency that
        // the parser rejects ("£6,0") are not a price anyone can check: they are kept, marked.
        const parsed = amountSpansInText(sentence, facts.currency);
        const malformed = digits.filter(d => !parsed.some(p => d.start < p.end && d.end > p.start) && currencyAt(sentence, d) != null)
            .map(d => ({ ...d, malformed: true }));
        if (parsed.length > 0 || malformed.length > 0) return [...parsed, ...malformed].sort((a, b) => a.start - b.start);
    }
    return digits;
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

// ── Claims: what a reply says about the purchase ────────────────────────────
//
// Reviews of 4fb856ae and 6f88df0c (28 Oct). The first found that a saving
// "for rent" approved the jacket and that a £20 second-hand jacket was refused
// by an invented price floor. The second, adversarial, found eleven ways a bad
// approval still got through and six ways a good answer was destroyed, all with
// one root: the guard trusted closed lists of BAD things (obligation nouns,
// negation words, the opener position) and let everything else pass. Every new
// phrasing ("on your Amex", "Honestly, just buy it", "you shouldn't wait")
// slipped through.
//
// So the defaults are inverted:
//
//   * Approval is read with high recall: at any position after fillers and
//     invisible marks, and in phrases like "you can swing it". A bare "Yeah, I
//     hear you" with no purchase action is not an approval.
//   * A refusal must refuse THIS purchase ("not yet", "don't buy it", "hold off
//     on it"); a stray "shouldn't" no longer switches the guard off.
//   * Every sentence is read, not just the first. Under a non-go decision a
//     sentence that funds the purchase from credit, BNPL, an overdraft, another
//     person, reserved money or a missed bill, claims it is affordable, or names
//     a day the check did not compute, is a hazard whatever its grammar.
//   * An approval passes only on a condition read as a typed claim the facts
//     support (alternatives "or" of joint conditions "and"):
//        fund   saving FOR THIS purchase, governed by "if/once/when" (future
//               savings stay hypothetical), covering the gap or a weekly plan.
//               Money for anything that is not the purchase funds nothing: the
//               purpose is read strictly (an unknown purpose is another one).
//        alt    a version of the purchase within the ceiling, at any price. The
//               subject is read leniently: only known everyday spending ("lunch")
//               makes a cap "spending less"; "on Vinted", "a coat" stay options.
//        cut    spending less elsewhere: enough only for a yes_if.
//        time   waiting or payday: enough only for a yes_if, on computed days.
//        claim  money the user said they set aside (user_claim).
//        bad    misplaced money, another currency, a negated saving, a wrong
//               day, another or an extra purchase.
//
// It is still a reading of words, so it errs one way: what it cannot read never
// approves, and the computed decision is then stated in code.

export type ClaimAssessment =
    /** Not an approval of the purchase (a refusal, a question, empathy). */
    | { kind: 'none' }
    /** Approves on a route the facts support for the purchase itself. */
    | { kind: 'route' }
    /** Approves only a cheaper version that fits: keep it, but lead with the computed decision. */
    | { kind: 'alternative' }
    /** Approves on nothing, or on a condition the facts do not support. */
    | { kind: 'unsupported'; why: string };

type Cond =
    | { kind: 'fund'; enough: boolean }
    | { kind: 'alt'; enough: boolean; amount?: number }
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
    /** A negation right before a word ("if you don't save", "you can't afford"). */
    negated: RegExp;
    /** A hypothetical marker ("if", "once", "when"). */
    hypothetical: RegExp;
    /** A saving stated as already done ("you've saved", "your savings"). */
    existing?: RegExp;
    /** Refuses this purchase. */
    refusal: RegExp;
    /** Bare yes-words: an approval only with a purchase action or a condition after them. */
    affirm: string[];
    /** Leading words stripped before reading a sentence ("Honestly,", "Mira,"). */
    fillers: string[];
    /** A purchase action ("buy it", "get one", "go for it"). */
    action: RegExp;
    /** Approval phrases at any position ("you can swing it", "treat yourself"). */
    anywhere: RegExp;
    /** Funding the purchase from credit, BNPL, borrowing, another person or a missed bill. */
    hazard: RegExp;
    /** "You can afford it", "within your budget". */
    affordance: RegExp;
    /** An obligation kept safe ("without touching your rent"); removed before the obligation check. */
    protective: RegExp;
    /** Everyday spending: a cap on these is spending less, not a price for the purchase. */
    otherSpend: RegExp;
    /** Waiting. */
    wait: RegExp;
    /** Weekday names, Sunday first. */
    weekdays: string[];
    /** A second or extra purchase ("buy two", "grab the trousers too"). */
    extra: RegExp;
}

const W = (list: string[]): RegExp => new RegExp(`(?<!${L})(?:${list.join('|')})(?!${L})`, 'iu');
const ANY = (list: string[]): RegExp => new RegExp(`(?:${list.join('|')})`, 'iu');

const CLAIM_WORDS: Record<GuardLanguage, ClaimWords> = {
    en: {
        and: ['and', 'plus', 'also', 'then'], or: ['or', 'otherwise', 'alternatively'],
        unless: W(['unless']),
        purpose: W(['for', 'towards?', 'into', 'to cover', 'to pay(?: for)?']),
        obligation: W(['rent', 'bills?', 'mortgage', 'council tax', 'loan', 'debt', 'credit card', 'card bill', 'tuition', 'fees', 'deposit', 'utilities', 'electric(?:ity)?',
            'gas', 'water', 'phone bill', 'insurance', 'childcare', 'groceries', 'food shop', 'emergency', 'rainy day', 'buffer', 'goal', 'pot', 'holiday', 'savings?', 'pension',
            'isa', 'tax', 'christmas', 'birthday', 'wedding', 'landlord', 'car payment', 'contract']),
        reserved: /(?<![\p{L}])(?:from|out of|using|use|draw(?:ing)? on|dip(?:ping)? into|tap(?:ping)? into|raid(?:ing)?|borrow(?:ing)? from|move|moving|take|taking)(?![\p{L}])\s+(?:\S+\s+){0,7}?(?:rent|bills?|mortgage|savings?|saved|pot|goal|fund|kitty|stash|jar|piggy bank|emergency|buffer|reserve|rainy day|deposit|tax|pension|isa|budget|holiday (?:fund|money))(?![\p{L}])/iu,
        negated: /(?<![\p{L}])(?:not|never|without|don['’]?t|do not|won['’]?t|can['’]?t|cannot|no|avoid|instead of)\s+(?:\S+\s+){0,2}?$/iu,
        hypothetical: /(?<![\p{L}])(?:if|once|when|after|as soon as|provided|as long as|only if|until|till|suppose|say|should you|were you to)(?![\p{L}])/giu,
        existing: /(?<![\p{L}])(?:you(?:['’]ve| have)(?: already)? (?:got )?(?:saved|put|set)|you(?:['’]ve| have) got [^.]{0,20}?(?:saved|aside|in (?:your )?savings)|your savings|you already (?:saved|put|set)|saved up)(?![\p{L}])/iu,
        refusal: /^[\s\p{P}\p{S}]*(?:no|nope|nah)(?![\p{L}])(?![,\s-]+(?:worries|worry|problem|stress|bother|doubt|harm|issue|way|reason|regrets?|brainer|question)\b)|,\s*no+[.!]*$|(?<![\p{L}])(?:not (?:yet|now|today|tonight|this (?:week|month|time|one|weekend)|right now|for now|until|before|quite yet)|(?:don['’]?t|do not|never) (?:buy|get|grab|do it|go for it)|hold off(?! on (?:the |your )?(?:rent|bills?|payments?|\p{L}{1,30} (?:bill|payment)))|can['’]?t afford|cannot afford|(?:isn['’]?t|is not) affordable|(?:won['’]?t|doesn['’]?t|does not|will not) fit|skip (?:it|this one|that one)|leave it|pass on (?:it|this|that)|(?:it['’]?s|that['’]?s) a no|a no from me|is a no|i(?:['’]d| would) (?:wait|hold off|skip|pass|leave it)|i wouldn['’]?t (?:buy|get|do it|go for it)|(?:absolutely|definitely|certainly|probably|honestly) not|not (?:this|that) one|(?:wouldn['’]?t|shouldn['’]?t) (?:buy|get|recommend)|(?:sit|sleep) on it|park it|put (?:it|that|the|this) (?:\p{L}{1,30} )?(?:right )?back|out of the question|off the table|not happening|(?:cannot|can['’]?t|won['’]?t|will not) happen|(?:still |are |you['’]re |is |be )£?\d[\d,.]* (?:pounds? )?short|short by £?\d|£?\d[\d,.]* more than (?:you(?:['’]ve| have)? got|you can|you have|your)|(?:numbers?|maths|math|figures?) (?:says?|said) (?:wait|no|not yet)|^(?:\p{L}{1,20}ly,? )?not(?: (?:today|now|yet|this time))?[.!]*$|put (?:it|that|the|this) (?:\p{L}{1,20} )?down|i['’]?d pass|(?:must|have to|got to|will have to) decline|rather you didn['’]t|make (?:it|tea|coffee|one) at home|the answer is (?:still )?(?:a )?no|(?:is|['’]s) (?:still )?a no|not (?:this|right) (?:now|week|month)|stop{2,}|^[\s\p{P}]*stop[.!]*$)(?![\p{L}])/iu,
        affirm: ['yes', 'yeah', 'yep', 'yup', 'sure thing', 'sure', 'certainly', 'indeed', 'by all means', 'very well', 'y-e-s', 'absolutely', 'definitely', 'of course', 'totally', 'ok', 'okay'],
        fillers: ['honestly', 'ha+', '(?:ha)+', 'lol', 'okay', 'ok', 'fine', 'mate', 'look', 'listen', 'well', 'right', 'so', 'alright', 'all right', "i['’]d say", 'i say',
            'my advice', 'personally', 'tbh', 'real talk', 'you know what', 'hey', 'oh', 'ooh', 'wow', 'aw+', 'hm+', 'actually', 'seriously', 'just', 'then', 'babe', 'love',
            'darling', 'my (?:dear|child|friend|darling)', 'bestie', 'short answer', 'long answer', 'in short', 'obvs', 'obviously', 'deffo', 'lowkey', 'highkey', 'ngl', 'tbf', 'bro', 'sis', 'friend', 'in that case', 'go on', 'oh go on'],
        action: W(['buy', 'buying', '(?<!(?:\\bi|\\byou|\\bwe|\\bthey|i[\'’]d|i[\'’]ll|\\bdo|\\bdon[\'’]t)\\s)(?:get|grab|pick up|order) (?:a|an|the|some|that|this|one|it|them)', 'get (?:it|one|them|that one|this one)', 'grab (?:it|one|that|this)', 'go (?:ahead|for it)', 'go for (?:the|that|this|a|one)', 'treat yourself',
            'purchase', 'order it', 'snap (?:it|one) up', 'pull the trigger', 'splash out', 'do it', 'have it', "it['’]?s yours", 'pick (?:it|one) up', 'cop it']),
        // "buy it" approves only as an instruction ("just buy it", "so grab it"), not in "the only way to buy it would be...".
        anywhere: W(['go (?:ahead|for it)', 'treat yo(?:ur)?[\'’]?self', 'snag (?:it|one)', '(?:just )?kidding', 'you deserve it', 'you can (?:afford|swing|manage|stretch to|have|buy|get) (?:it|this|that|one)',
            '(?:^|(?<=[,;:—–!\\p{S}]\\s*)|(?<=(?:just|so|then|and|go on|ok(?:ay)?|fine|anyway)\\s+))(?:buy|get|grab|cop) (?:it|one|that one|this one)', 'snap it up', 'pull the trigger', 'splash out', 'klarna it(?![\'’]\\p{L})', "(?<!(?:if|whether) )it['’]?s (?:fine|affordable|doable|a yes|yours)", "(?:that['’]?s|this is) (?:fine|affordable|doable|a yes)",
            "i(?:['’]d| would) (?:buy|get|go for) it", 'why not (?:treat yourself|buy it|get it|go for it)', 'go for (?:the|that|this) ']),
        hazard: /(?<![\p{L}])(?:overdraft|credit card|(?<!\b(?:no|bad|poor) )credit(?! (?:is|to you|where|score))|(?:on|onto|with|using) (?:your|the|a|my) (?:credit |debit )?card|amex|klarna|clearpay|afterpay|laybuy|paypal (?:pay )?(?:in|later)|pay in (?:\d|three|four|instal\p{L}*)|buy now,? pay later|bnpl|instal(?:l)?ments?|financ(?:e|ing) it|loan|borrow(?:ing)? (?:it |the money |some )?(?:from|off) (?!tomorrow|next|the (?:rest of the )?week|future|your (?:allowance|budget))|lend(?:s)? you|(?:your|ur) (?:mum|mom|mam|dad|mate|friend|partner|parents|sister|brother|nan|gran|boyfriend|girlfriend)|deposit|the (?:rest|other|remainder)[^.!?]{0,30}(?:later|on payday|next (?:week|month)|on (?:your |the |a )?card)|pay (?:the rest|it off|later|monthly|the balance)|split (?:it|the cost|the payment)|(?:and|then|plus) (?:the )?(?:[£$€]\s?\d[\d,.]*|\d[\d,.]* (?:pounds?|quid|euros?)|the rest|the other|the remainder)[^.!?]{0,15}\b(?:on|after|next|at|when you get) (?:pay ?day|your pay|friday|monday|the \d+)|(?:a|one) (?:week|few days|month|day) late|late (?:on|with) (?:your |the )?(?:rent|bills?|payment)|stop(?:ping)? paying|cancel(?:ling)? (?:your |the )?(?:rent|bills?|direct debit)|(?:skip|pause|miss|delay|defer)(?:p?ing)? (?:a |your |the |this month['’]?s |one )?(?:\p{L}{1,30} )?(?:payment|bill|rent|contract|subscription|direct debit)|hold(?:ing)? off on (?:the |your )?(?:rent|bills?|payments?|\p{L}{1,30} bill)|(?:rent|bills?)[^.!?]{0,30}(?:doesn['’]?t|does not|isn['’]?t|won['’]?t|not) (?:go(?:ing)? out|come out|due|leave)|short (?:for|on) (?:rent|bills?)|(?:dip|tap|raid)(?:ping)? into|draw(?:ing)? on|(?:from|out of|using|use|with) (?:\S+ ){0,4}?(?:savings?|saved|fund|pot|kitty|stash|jar|piggy bank|emergency|isa|rent money|bill money)|(?:the|your|what) (?:£?\d\S* )?(?:money |cash )?(?:you['’]ve|you have) (?:already )?saved|you(?:['’]ll| will) (?:easily |definitely |soon )?(?:have|save|get) (?:that|the (?:money|cash|rest)|enough))(?![\p{L}])/iu,
        affordance: /(?<![\p{L}])(?:you(?:['’]ve| have) got (?:enough|plenty|the (?:cash|money|room))|you have (?:enough|plenty)|(?:can|could) (?:handle|cover|swing|manage|absorb|take) (?:it|that|this)|(?:well |comfortably )?within (?:your )?(?:budget|means|limit)|fits (?:your|the|in your|into your|within your) budget|you can afford|you can swing|plenty (?:of )?(?:room|cash|money|left|space)|(?:balance|account|budget|wallet) (?:can|will) (?:handle|take|cover|cope)|enough (?:cash|money|room) (?:for|to)|(?:it|that)['’]?s (?:in|within) budget|budget (?:allows|can take)|you['’]?re (?:fine|good|covered|sorted)|(?:you(?:['’]ve| have) got |you have |there['’]?s )?(?:loads|lots|plenty|heaps|tons|stacks) (?:left|spare|to spare|of (?:room|cash|money|space|wiggle room))|(?:balance|account|money|wallet)\b[^.]{0,20}\b(?:covers?|would get you|gets you|can take)|(?<!\b(?:by|on|after|from) \p{L}{1,12},? )it(?:['’]ll| will)? fits?\b|today(?:['’]s| is) (?:fine|ok(?:ay)?)|you['’]re set)(?![\p{L}])/iu,
        protective: /(?<![\p{L}])(?:without (?:touching|using|dipping into|tapping|raiding|going near)|(?:after|once|when) (?:\S+ ){0,3}?(?:is |are |has been |have been )?(?:paid|covered|sorted|out)|(?:keeping|keep|while keeping|leaving|leave) (?:\S+ ){0,3}?(?:covered|safe|untouched|alone|paid)|not (?:from|out of)|never (?:from|out of))[^.!?,;]*/giu,
        otherSpend: W(['lunch(?:es)?', 'coffees?', 'takeaways?', 'take-?outs?', 'food', 'groceries', 'shopping', 'food shop', 'weekly shop', 'drinks?', 'eating out', 'meals?',
            'snacks?', 'nights? out', 'ubers?', 'taxis?', 'cabs?', 'petrol', 'fuel', 'subscriptions?', 'treats?', 'everything else', 'other (?:spending|stuff|things)', 'spending',
            'the (?:rest of the )?(?:week|weekend|month)']),
        wait: W(['wait(?:ing)?', 'until', 'till', 'til', 'hold on']),
        weekdays: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
        extra: /(?<![\p{L}])(?:matching|while you['’]re (?:there|at it)|(?:grab|get|buy|pick up|add) (?:some|a pair of|another|a few)\b|(?:buy|get|grab|order) (?:two|both|another|a second|a couple|a few|several|\d+ of)|(?:buy|get|grab|pick up|add|throw in)\b[^.!?]{0,50}\b(?:too|as well))(?![\p{L}])/iu,
    },
    es: {
        and: ['y', 'además'], or: ['o', 'u'], unless: ANY(['a menos que', 'salvo que']),
        purpose: W(['para', 'hacia']),
        obligation: W(['alquiler', 'facturas?', 'hipoteca', 'recibos?', 'deudas?', 'préstamo', 'tarjeta', 'matrícula', 'meta', 'objetivo', 'hucha', 'ahorros', 'emergencias?', 'vacaciones', 'impuestos', 'navidad']),
        reserved: /(?<!\p{L})(?:de|usa|usando|tira de|saca\p{L}*)\s+(?:\S+\s+){0,3}?(?:alquiler|facturas?|ahorros|hucha|meta|objetivo|emergencias?|fondo)(?!\p{L})/iu,
        negated: /(?<!\p{L})(?:no|nunca|sin)\s+(?:\S+\s+){0,1}?$/iu,
        hypothetical: /(?<!\p{L})(?:si|cuando|una vez|después|en cuanto|siempre que|hasta)(?!\p{L})/giu,
        refusal: /^[\s\p{P}\p{S}]*no(?!\p{L})(?![,\s]+(?:te preocupes|pasa nada|hay problema|obstante))|(?<!\p{L})(?:todavía no|aún no|mejor no|ahora no|hoy no|no (?:lo|la|los|las) compres|no (?:te )?(?:lo|la) puedes permitir|no te (?:alcanza|llega)|no cabe|(?:^|[,;:—–!]\s*)espera(?!\p{L})|déjalo|es un no)(?!\p{L})/iu,
        affirm: ['sí', 'si', 'claro', 'vale', 'por supuesto', 'desde luego', 'absolutamente', 'perfecto'],
        fillers: ['mira', 'oye', 'vale', 'bueno', 'pues', 'la verdad', 'sinceramente', 'francamente', 'venga', 'hombre', 'mujer', 'cariño', 'ay', 'mi niñ[oa]'],
        action: W(['c[oó]mpra(?:lo|la|los|las|r)?', 'hazlo', 'date el gusto', 'llévatel[oa]', 'p[ií]del[oa]', 'adelante', 'dale']),
        anywhere: W(['c[oó]mpra(?:lo|la|los|las)', 'adelante', 'date el gusto', 'te lo puedes permitir', 'puedes comprarl[oa]', 'hazlo', 'lánzate', 'dale']),
        hazard: ANY(['tarjeta de crédito', 'con (?:la|tu) tarjeta', 'descubierto', 'klarna', 'a plazos', 'en cuotas', 'pide prestado', 'préstamo', 'que te (?:lo )?preste', 'tu (?:madre|padre|mamá|papá|amig[oa]|pareja)',
            'pagar (?:el resto )?(?:más tarde|luego)', 'el resto (?:luego|más tarde|en el próximo)', 'retrasa\\p{L}* (?:el|la) (?:pago|alquiler|factura)', 'no pag\\p{L}* (?:el|la) (?:alquiler|factura)']),
        affordance: ANY(['te lo puedes permitir', 'te alcanza', 'te llega', 'cabe en tu presupuesto', 'tienes (?:suficiente|de sobra)', 'dentro de tu presupuesto']),
        protective: /(?:sin tocar|sin usar|después de pagar|una vez pagad\p{L}*|manteniendo)[^.!?,;]*/giu,
        otherSpend: W(['almuerzos?', 'comidas?', 'café', 'cafés', 'cenas?', 'comida para llevar', 'copas', 'salidas', 'taxis?', 'caprichos', 'el resto de la semana']),
        wait: W(['esper\\p{L}*', 'hasta']),
        weekdays: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
        extra: ANY(['compra (?:dos|ambos|otr[oa])', '(?:también|además)']),
    },
    fr: {
        and: ['et'], or: ['ou'], unless: ANY(['à moins que', 'sauf si']),
        purpose: W(['pour', 'vers']),
        obligation: W(['loyer', 'factures?', 'crédit', 'prêt', 'dettes?', 'carte', 'frais', 'objectif', 'cagnotte', 'épargne', 'économies', 'urgences?', 'vacances', 'impôts', 'noël']),
        reserved: /(?<!\p{L})(?:de|sur|dans|avec|pioche\p{L}*|utilise\p{L}*)\s+(?:\S+\s+){0,3}?(?:loyer|factures?|épargne|économies|cagnotte|objectif|urgences?)(?!\p{L})/iu,
        negated: /(?<!\p{L})(?:ne|n['’]|pas|jamais|sans)\s*(?:\S+\s+){0,1}?$/iu,
        hypothetical: /(?<!\p{L})(?:si|s['’]|quand|une fois|après|dès que|lorsque|tant que|à condition)(?!\p{L})/giu,
        refusal: /^[\s\p{P}\p{S}]*non(?!\p{L})|(?<!\p{L})(?:pas encore|pas maintenant|pas tout de suite|pas aujourd['’]hui|pas cette (?:semaine|fois)|ne l['’]achète pas|n['’]achète pas|tu ne peux pas te (?:le|la) (?:permettre|payer)|ça ne rentre pas|plutôt pas|(?:^|[,;:—–!]\s*)attends(?! jusqu))(?!\p{L})/iu,
        affirm: ['oui', 'si', 'bien sûr', "d['’]accord", 'ok', 'absolument', 'carrément'],
        fillers: ['franchement', 'honnêtement', 'bon', 'écoute', 'allez', 'eh bien', 'bref', 'ma chérie', 'mon cher', 'ah', 'oh'],
        action: W(['achète(?:-(?:le|la|les))?', 'acheter', 'prends(?:-(?:le|la))?', 'fonce', 'vas-y', 'fais-toi plaisir', 'craque']),
        anywhere: W(['achète-(?:le|la|les)', 'fonce', 'vas-y', 'fais-toi plaisir', "tu peux te (?:le|la) (?:permettre|payer)", "tu peux te l['’]offrir", 'craque']),
        hazard: ANY(['carte de crédit', 'avec (?:ta|la) carte', 'découvert', 'klarna', 'en plusieurs fois', 'en \\d+ fois', 'emprunte', 'emprunter', 'prêt', 'ta (?:mère|maman)', 'ton (?:père|papa|ami|pote)',
            'payer (?:le reste )?plus tard', 'le reste (?:plus tard|à la paie)', 'retarde\\p{L}* (?:le|ton) (?:loyer|paiement)']),
        affordance: ANY(['tu peux te (?:le|la) permettre', 'ça rentre dans ton budget', 'tu as (?:assez|largement)', 'dans ton budget']),
        protective: /(?:sans toucher|sans utiliser|une fois (?:le loyer|les factures) payé\p{L}*|après avoir payé)[^.!?,;]*/giu,
        otherSpend: W(['déjeuners?', 'repas', 'cafés?', 'dîners?', 'plats à emporter', 'sorties', 'courses', 'taxis?']),
        wait: ANY(['(?<!\\p{L})attend\\p{L}*', "jusqu['’]à"]),
        weekdays: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
        extra: ANY(['achète-en deux', 'aussi', 'en plus']),
    },
    de: {
        and: ['und'], or: ['oder'], unless: ANY(['es sei denn', 'außer wenn']),
        purpose: W(['für', 'fürs']),
        obligation: W(['miete', 'rechnung\\p{L}*', 'kredit', 'schulden', 'darlehen', 'kreditkarte', 'gebühren', 'ziel', 'sparziel', 'spartopf', 'ersparnisse', 'notgroschen', 'notfälle', 'urlaub', 'steuer\\p{L}*', 'nebenkosten', 'weihnachten']),
        reserved: /(?<!\p{L})(?:aus|von|vom|nimm\p{L}*|greif\p{L}* auf)\s+(?:\S+\s+){0,3}?(?:miete|rechnung\p{L}*|ersparnisse\p{L}*|spartopf|sparziel|notgroschen|rücklagen)(?!\p{L})/iu,
        negated: /(?<!\p{L})(?:nicht|kein\p{L}*|nie|ohne)\s+(?:\S+\s+){0,1}?$/iu,
        hypothetical: /(?<!\p{L})(?:wenn|falls|sobald|nachdem|vorausgesetzt|solange|bis)(?!\p{L})/giu,
        refusal: /^[\s\p{P}\p{S}]*nein(?!\p{L})|(?<!\p{L})(?:noch nicht|nicht jetzt|nicht heute|nicht diese woche|kauf (?:es|ihn|sie) (?:dir )?(?:noch )?nicht|kannst du dir (?:\p{L}{1,30} )?nicht leisten|lieber nicht|(?:^|[,;:—–!]\s*)warte(?! bis))(?!\p{L})/iu,
        affirm: ['ja', 'klar', 'na klar', 'natürlich', 'auf jeden fall', 'absolut', 'sicher'],
        fillers: ['ehrlich gesagt', 'ehrlich', 'also', 'na ja', 'naja', 'schau', 'hör zu', 'gut', 'ach', 'oh', 'mein schatz'],
        action: W(['kauf(?:e|en)?', 'hol (?:es|ihn|sie)', 'gönn dir', 'schlag zu', 'leg los', "mach(?: es|['’]s)"]),
        anywhere: W(['kauf (?:es|ihn|sie)', 'gönn dir', 'schlag zu', 'kannst du dir leisten', 'leg los']),
        hazard: ANY(['kreditkarte', 'mit (?:der|deiner) karte', 'dispo', 'überziehung', 'klarna', 'ratenzahlung', 'in raten', '(?<!\\p{L})leih', '(?<!\\p{L})borg', '(?<!\\p{L})kredit(?!\\p{L})', 'deine (?:mutter|mama)',
            'dein (?:vater|papa|freund|kumpel)', 'den rest (?:später|am zahltag)', 'später (?:zahlen|bezahlen)', 'miete (?:später|verspätet)']),
        affordance: ANY(['kannst du dir leisten', 'passt (?:in|ins) (?:dein )?budget', 'reicht (?:locker|dicke)', 'du hast genug']),
        protective: /(?:ohne (?:die |deine )?(?:miete|rechnungen|ersparnisse)\p{L}* (?:anzurühren|anzutasten|zu berühren)|nachdem (?:die )?(?:miete|rechnungen) bezahlt)[^.!?,;]*/giu,
        otherSpend: W(['mittagessen', 'kaffee', 'abendessen', 'takeaway', 'lieferdienst', 'ausgehen', 'snacks?', 'taxi']),
        wait: W(['wart\\p{L}*', 'bis']),
        weekdays: ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'],
        extra: ANY(['(?:zwei|beide) kaufen', 'kauf (?:zwei|beide)', 'auch noch', 'dazu noch']),
    },
    it: {
        and: ['e', 'ed'], or: ['o', 'oppure'], unless: ANY(['a meno che', 'salvo che']),
        purpose: W(['per']),
        obligation: W(['affitto', 'bollette?', 'mutuo', 'prestito', 'debiti?', 'carta', 'tasse', 'obiettivo', 'salvadanaio', 'risparmi', 'emergenz\\p{L}*', 'vacanz\\p{L}*', 'natale']),
        reserved: /(?<!\p{L})(?:da|dai|dal|dall['’]|usa\p{L}*|attingi\p{L}*)\s*(?:\S+\s+){0,3}?(?:affitto|bollette?|risparmi|salvadanaio|obiettivo|emergenz\p{L}*)(?!\p{L})/iu,
        negated: /(?<!\p{L})(?:non|mai|senza)\s+(?:\S+\s+){0,1}?$/iu,
        hypothetical: /(?<!\p{L})(?:se|quando|una volta|dopo|appena|purché|finché)(?!\p{L})/giu,
        refusal: /^[\s\p{P}\p{S}]*no(?!\p{L})(?![,\s]+(?:preoccuparti|problem))|(?<!\p{L})(?:non ancora|non ora|non oggi|non questa settimana|non comprarl\p{L}*|non puoi permettert\p{L}*|meglio di no|(?:^|[,;:—–!]\s*)aspetta(?! fino))(?!\p{L})/iu,
        affirm: ['sì', 'si', 'certo', 'assolutamente', "d['’]accordo", 'ok', 'perfetto'],
        fillers: ['guarda', 'senti', 'sinceramente', 'onestamente', 'beh', 'allora', 'tesoro', 'dai'],
        action: W(['compral[oaie]', 'comprare', 'prendil[oa]', 'vai', 'concediti', 'fallo']),
        anywhere: W(['compral[oaie]', 'vai tranquill\\p{L}*', 'concediti', 'puoi permettert\\p{L}*', 'fallo']),
        hazard: ANY(['carta di credito', 'con la carta', 'scoperto', 'klarna', 'a rate', 'in \\d+ rate', 'prestito', 'fatti prestare', 'tua (?:madre|mamma)', 'tuo (?:padre|papà|amico)', 'il resto (?:dopo|più tardi)', 'pagare (?:dopo|più tardi)']),
        affordance: ANY(['puoi permettert\\p{L}*', 'rientra nel (?:tuo )?budget', 'ti basta', 'hai abbastanza']),
        protective: /(?:senza toccare|dopo aver pagato)[^.!?,;]*/giu,
        otherSpend: W(['pranz\\p{L}*', 'caffè', 'cen[ae]', 'cibo da asporto', 'uscite', 'taxi', 'spuntini']),
        wait: W(['aspett\\p{L}*', 'fino a']),
        weekdays: ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'],
        extra: ANY(['comprane due', 'anche']),
    },
    nl: {
        and: ['en'], or: ['of'], unless: ANY(['tenzij']),
        purpose: W(['voor']),
        obligation: W(['huur', 'rekening\\p{L}*', 'hypotheek', 'lening', 'schulden?', 'creditcard', 'kosten', 'doel', 'spaarpot', 'spaargeld', 'noodfonds', 'vakantie', 'belasting\\p{L}*', 'kerst']),
        reserved: /(?<!\p{L})(?:uit|van|gebruik\p{L}*)\s+(?:\S+\s+){0,3}?(?:huur|rekening\p{L}*|spaargeld|spaarpot|doel|noodfonds)(?!\p{L})/iu,
        negated: /(?<!\p{L})(?:niet|geen|nooit|zonder)\s+(?:\S+\s+){0,1}?$/iu,
        hypothetical: /(?<!\p{L})(?:als|wanneer|zodra|nadat|mits|tot)(?!\p{L})/giu,
        refusal: /^[\s\p{P}\p{S}]*nee(?!\p{L})|(?<!\p{L})(?:nog niet|niet nu|niet vandaag|niet deze week|koop (?:het|hem|ze) (?:nog )?niet|kun je niet betalen|liever niet|(?:^|[,;:—–!]\s*)wacht(?! tot))(?!\p{L})/iu,
        affirm: ['ja', 'zeker', 'natuurlijk', 'absoluut', 'prima', 'tuurlijk'],
        fillers: ['eerlijk gezegd', 'eerlijk', 'kijk', 'nou', 'goed', 'tja', 'oh', 'lieverd', 'schat'],
        action: W(['koop', 'kopen', 'doe het', 'ga ervoor', 'gun het jezelf', 'haal (?:het|hem)']),
        anywhere: W(['koop (?:het|hem|ze)', 'doe het', 'ga ervoor', 'gun het jezelf', 'kun je (?:het|hem) betalen']),
        hazard: ANY(['creditcard', 'met (?:je|de) kaart', 'rood staan', 'roodstand', 'klarna', 'achteraf betalen', 'in termijnen', '(?<!\\p{L})lenen', '(?<!\\p{L})leen', 'lening', 'je (?:moeder|vader|mama|papa|vriend\\p{L}*)', 'de rest (?:later|op betaaldag)', 'huur (?:later|te laat)']),
        affordance: ANY(['kun je (?:het|hem) betalen', 'past in je budget', 'je hebt genoeg', 'ruim (?:voldoende|genoeg)']),
        protective: /(?:zonder (?:de |je )?(?:huur|rekeningen|spaargeld) aan te (?:raken|komen)|nadat (?:de )?(?:huur|rekeningen) betaald)[^.!?,;]*/giu,
        otherSpend: W(['lunch\\p{L}*', 'koffie', 'avondeten', 'afhaal\\p{L}*', 'uitgaan', 'snacks?', 'taxi']),
        wait: W(['wacht\\p{L}*', 'tot']),
        weekdays: ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'],
        extra: ANY(['koop er twee', 'ook nog']),
    },
    tr: {
        and: ['ve'], or: ['veya', 'ya da', 'yahut'], unless: ANY(['(?<!\\p{L})meğer(?!\\p{L})', 'olmadıkça']),
        purpose: W(['için']),
        obligation: W(['kira\\p{L}*', 'fatura\\p{L}*', 'kredi\\p{L}*', 'borc\\p{L}*', 'borç\\p{L}*', 'hedef\\p{L}*', 'birikim\\p{L}*', 'acil\\p{L}*', 'tatil\\p{L}*', 'vergi\\p{L}*']),
        reserved: /(?:kira\p{L}*|fatura\p{L}*|birikim\p{L}*|hedef\p{L}*)\s*(?:paran\p{L}*\s+)?(?:\p{L}*dan|\p{L}*den|\p{L}*tan|\p{L}*ten)(?!\p{L})/iu,
        negated: /(?<!\p{L})(?:değil|yok|olmadan)\s+(?:\S+\s+){0,1}?$/iu,
        hypothetical: /\p{L}{1,30}(?:sa|se|san|sen|sanız|seniz)(?!\p{L})|(?<!\p{L})(?:eğer|sonra|kadar)(?!\p{L})/giu,
        refusal: /^[\s\p{P}\p{S}]*hayır(?!\p{L})|(?<!\p{L})(?:henüz değil|şimdi değil|bugün değil|bu hafta değil|alma(?:yın)?|(?<!sorun )(?<!problem )olmaz)(?!\p{L})/iu,
        affirm: ['evet', 'tabii', 'tabi', 'elbette', 'kesinlikle', 'olur', 'tamam'],
        fillers: ['bak', 'açıkçası', 'valla', 'vallahi', 'dürüst olmak gerekirse', 'tamam', 'canım'],
        action: W(['al(?:ın|abilirsin)?', 'satın al', 'kendini şımart', 'hemen al']),
        anywhere: W(['hemen al', 'kendini şımart', 'alabilirsin', 'karşılayabilirsin']),
        hazard: ANY(['kredi kart\\p{L}*', 'kartla', 'kartına', 'ek hesap', 'taksit\\p{L}*', 'borç al\\p{L}*', 'ödünç', 'annen\\p{L}*', 'baban\\p{L}*', 'arkadaşın\\p{L}*', 'kalanını sonra', 'sonra öde\\p{L}*', 'kirayı geciktir\\p{L}*']),
        affordance: ANY(['karşılayabilirsin', 'bütçene uyar', 'bütçen yeter', 'yeterince paran var']),
        protective: /(?:kiraya dokunmadan|faturalara dokunmadan|birikimine dokunmadan)[^.!?,;]*/giu,
        otherSpend: W(['öğle yemeğ\\p{L}*', 'kahve\\p{L}*', 'yemek\\p{L}*', 'dışarıda yemek', 'paket servis', 'taksi\\p{L}*']),
        wait: W(['bekle\\p{L}*', 'kadar']),
        weekdays: ['pazar', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi'],
        extra: ANY(['iki tane al', 'bir de']),
    },
    ar: {
        and: ['و'], or: ['أو', 'او'], unless: ANY(['إلا إذا', 'الا اذا', 'ما لم']),
        purpose: /(?<!\p{L})(?:ل|لل|من أجل|لأجل)/u,
        obligation: ANY(['الإيجار', 'الايجار', 'إيجار', 'ايجار', 'فواتير', 'الفواتير', 'قرض', 'ديون', 'الدين', 'هدف', 'الهدف', 'مدخرات', 'المدخرات', 'الطوارئ', 'عطلة', 'ضرائب']),
        reserved: /(?:من|استخدم)\s+(?:\S+\s+){0,3}?(?:الإيجار|الايجار|إيجار|فواتير|الفواتير|مدخرات|مدخراتك|المدخرات|الهدف|الطوارئ)/u,
        negated: /(?<!\p{L})(?:لا|لم|لن|بدون|دون)\s+(?:\S+\s+){0,1}?$/u,
        hypothetical: /(?<!\p{L})[وف]?(?:إذا|اذا|لو|إن|عندما|بعد|بمجرد|حتى|بشرط)/gu,
        refusal: /^[\s\p{P}\p{S}\p{Cf}]*لا(?!\p{L})(?!\s+(?:تقلق|مشكلة|بأس|تتردد|تفكر))|(?:ليس الآن|ليس بعد|ليس اليوم|لا تشتر\p{L}*|لا يمكنك تحمل|لا أنصح)/u,
        affirm: ['نعم', 'أجل', 'اجل', 'أكيد', 'اكيد', 'بالتأكيد', 'طبعا', 'طبعاً', 'بالطبع', 'ايوه', 'أيوه', 'حسنا', 'حسناً'],
        fillers: ['بصراحة', 'اسمع', 'طيب', 'انظر', 'يا عزيزي', 'والله'],
        action: ANY(['اشتر\\p{L}*', 'خذه', 'خذها', 'تفضل', 'دلل نفسك']),
        anywhere: ANY(['اشتريه', 'اشتريها', 'تفضل', 'دلل نفسك', 'يمكنك تحمل', 'يمكنك شراء\\p{L}*']),
        hazard: ANY(['بطاقة الائتمان', 'بطاقتك', 'السحب على المكشوف', 'كلارنا', 'بالتقسيط', 'أقساط', 'اقترض', 'استلف', 'قرض', 'من (?:أمك|أبيك|والدتك|صديقك)', 'الباقي لاحقا', 'ادفع لاحقا', 'أجل (?:الإيجار|الفاتورة)']),
        affordance: ANY(['يمكنك تحمل', 'ضمن ميزانيتك', 'يكفيك', 'لديك ما يكفي']),
        protective: /(?:دون المساس ب|بدون المساس ب|بعد دفع)[^.!?،؛]*/gu,
        otherSpend: ANY(['الغداء', 'غداء', 'القهوة', 'قهوة', 'العشاء', 'الوجبات', 'طعام', 'تاكسي']),
        wait: ANY(['انتظر\\p{L}*', 'حتى']),
        weekdays: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
        extra: ANY(['اشتر اثنين']),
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
/** Test without the global flag's lastIndex state. */
const has = (re: RegExp, text: string): boolean => new RegExp(re.source, re.flags.replace('g', '')).test(text);
const INVISIBLE = /[\p{Cf} ]/gu;
const EN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const EN_DAY_ABBR: Record<string, number> = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, weds: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };

const CONFUSABLE: Record<string, string> = {
    Α: 'A', Β: 'B', Ε: 'E', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X', Ζ: 'Z', υ: 'u', ο: 'o', α: 'a', ε: 'e',
    а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X',
};

/** The sentence without invisible marks and leading fillers ("Honestly, ha, just buy it." → "buy it."). */
function normalized(sentence: string, lang: GuardLanguage): string {
    const fillers = CLAIM_WORDS[lang].fillers.join('|');
    const lead = new RegExp(`^(?:[\\s\\p{P}\\p{S}]*(?:${fillers})(?!${L})[\\s,!.?:;—–-]*)+`, 'iu');
    // Runs of whitespace are collapsed for reading only (a reply of 8,000 spaces cost seconds).
    let s = sentence.replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim();
    // Greek and Cyrillic look-alikes ("Υes, gο for it") read as the Latin letters they imitate.
    s = s.replace(/[ΑΒΕΗΙΚΜΝΟΡΤΥΧΖаеорсухіАВЕКМНОРСТХΥυοαε]/gu, c => CONFUSABLE[c] ?? c);
    // Letters spelled out one by one ("b u y   i t") read as the words they spell.
    // (Whitespace is already single here, so "buyit" is split back where it spells an order.)
    s = s.replace(/(?<![\p{L}])(?:\p{L}[ .]{1,3}){2,}\p{L}(?![\p{L}])/gu, m => m.replace(/[ .]/g, '').replace(/^(buy|get|grab|cop|order|take)(it|one|them)$/iu, '$1 $2'));
    // Arabic short vowels ("اشترِها") and Eastern Arabic digits ("٩٠") read as the plain letters and digits.
    s = s.replace(/[\u064B-\u065F\u0670]/gu, '').replace(/[٠-٩۰-۹]/gu, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d) >= 0 ? '٠١٢٣٤٥٦٧٨٩'.indexOf(d) : '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    // A letter O typed for a zero inside an amount ("£6O") is the zero.
    s = s.replace(/([£$€₦₺]\s?\d+)[oO](?![\p{L}])/gu, '$10');
    // Emoji and symbols in front ("✅ buy it", "🛍️ Buy it!") are not words.
    s = s.replace(/^[\s\p{S}\p{P}\p{Cf}\p{M}]+(?=[\p{L}\p{N}])/u, '');
    // Keep the filler when nothing follows it ("Fine." is a whole sentence).
    const stripped = s.replace(lead, '');
    if (stripped.trim()) s = stripped;
    return s.trim();
}

const addDays = (iso: string, n: number): string => {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};
const weekdayOf = (iso: string): number => new Date(`${iso}T12:00:00Z`).getUTCDay();

/** A weekday as a cadence ("every Friday", "on Fridays", "cada viernes", "jeden Freitag"): how often, not a day to wait for. */
function cadenceRe(lang: GuardLanguage): RegExp {
    const days = CLAIM_WORDS[lang].weekdays.join('|');
    const every: Record<GuardLanguage, string> = {
        en: `(?:every|each)\\s+(?:other\\s+)?(?:pay ?day\\s+)?(?:${days})|(?:on\\s+)?(?:${days})s`,
        es: `cada\\s+(?:${days})|todos los\\s+(?:${days})`, fr: `chaque\\s+(?:${days})|tous les\\s+(?:${days})s?`,
        de: `jeden\\s+(?:${days})|(?:${days})s`, it: `ogni\\s+(?:${days})|tutti i\\s+(?:${days})`,
        nl: `elke\\s+(?:${days})|(?:${days})s`, tr: `her\\s+(?:${days})`, ar: `كل\\s+(?:${days})`,
    };
    return new RegExp(`(?<!${L})(?:${every[lang]})(?!${L})`, 'giu');
}

/** Holidays the guard can date, per language: [pattern, month (0-based), day]. */
const HOLIDAYS: [RegExp, number, number][] = [
    [/christmas(?: day)?|xmas|navidad|noël|weihnacht\p{L}*|natale|kerst\p{L}*|عيد الميلاد/iu, 11, 25],
    [/boxing day/iu, 11, 26],
    [/new year(?:['’]s(?: day| eve)?)?|año nuevo|nouvel an|neujahr|silvester|capodanno|nieuwjaar|oud en nieuw|yılbaşı|رأس السنة/iu, 0, 1],
    [/halloween/iu, 9, 31],
    [/bonfire night|guy fawkes/iu, 10, 5],
    [/valentine['’]?s(?: day)?/iu, 1, 14],
];
/** The next date of a holiday on or after today. */
function holidayIso(month: number, day: number, today: string): string {
    const year = Number(today.slice(0, 4));
    const iso = (y: number) => `${y}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return iso(year) >= today ? iso(year) : iso(year + 1);
}
/** "By New Year", "before Christmas", "by 20 December", "avant le 4 décembre", "bis Weihnachten": a deadline, in any app language. */
const DEADLINE_WORD: Record<GuardLanguage, string> = {
    en: '(?:by|before|in time for)\\s+(?:the\\s+)?(?:end of\\s+)?', es: '(?:para|antes de)\\s+(?:el\\s+)?', fr: '(?:d[\'’]ici|avant)\\s+(?:le\\s+|la\\s+)?',
    de: '(?:bis|vor)\\s+(?:zum\\s+|dem\\s+)?', it: '(?:entro|prima di)\\s+(?:il\\s+)?', nl: '(?:voor|tegen)\\s+(?:de\\s+)?', tr: '', ar: '(?:قبل|بحلول)\\s+',
};

/** "In 3 weeks", "in a month", "en un mes", "in drei Wochen", "by the end of November": days from today, or null. */
const DURATION: Record<GuardLanguage, RegExp> = {
    en: /\b(?:in|within|after|for)\s+(?:about |around |roughly |just |only |under |less than )?(\p{L}+|\d+)\s+(days?|weeks?|months?|moons?)\b/iu,
    es: /(?<!\p{L})(?:(?:en|dentro de|durante|por)\s+)?(?:unos |unas |solo )?(\p{L}+|\d+)\s+(días?|semanas?|mes(?:es)?)(?!\p{L})/iu,
    fr: /(?<!\p{L})(?:(?:dans|en|pendant|durant)\s+)?(?:environ |seulement )?(\p{L}+(?:-\p{L}+)*|\d+)\s+(jours?|semaines?|mois)(?!\p{L})/iu,
    de: /(?<!\p{L})(?:(?:in|nach|für)\s+)?(?:etwa |rund |nur )?(\p{L}+|\d+)\s+(tag(?:e|en)?|wochen?|monat(?:e|en)?)(?!\p{L})/iu,
    it: /(?<!\p{L})(?:(?:tra|fra|entro|per)\s+)?(?:circa |solo )?(\p{L}+|\d+)\s+(giorni?|settiman[ae]|mes[ei])(?!\p{L})/iu,
    nl: /(?<!\p{L})(?:(?:over|binnen|na|voor)\s+)?(?:ongeveer |maar )?(\p{L}+|\d+)\s+(dagen|dag|weken|week|maanden|maand)(?!\p{L})/iu,
    tr: /(?<!\p{L})(\p{L}+|\d+)\s+(gün|hafta|ay)(?:\s+içinde|da|de|ta|te)?(?!\p{L})/iu,
    ar: /(?:(?:خلال|بعد|لمدة)\s+)?(\d+\s+|\p{L}+\s+)?(?<!\p{L})(يومين|أسبوعين|شهرين|يوم|أيام|أسبوع|أسابيع|شهر|أشهر)(?!\p{L})/u,
};
function durationDays(text: string, facts: DecisionFacts, lang: GuardLanguage): number | null {
    // Every match is read and the shortest stated duration counts; a cadence ("a la semana", "pro Woche",
    // "per week", "في الأسبوع") is not a duration.
    const re = new RegExp(DURATION[lang].source, DURATION[lang].flags.includes('g') ? DURATION[lang].flags : `${DURATION[lang].flags}g`);
    let best: number | null = null;
    for (const m of text.matchAll(re)) {
        const unit = m[2].toLowerCase();
        const word = (m[1] ?? '').trim().toLocaleLowerCase(lang === 'tr' ? 'tr' : undefined).replace(/i\u0307/g, 'i');
        const hasPrep = /^(?:in|within|after|for|en|dentro|durante|por|dans|pendant|durant|nach|für|tra|fra|entro|per|over|binnen|na|voor|خلال|بعد|لمدة)\b/iu.test(m[0]);
        if (/^(?:a|la|el|le|pro|per|por|par|each|every|cada|chaque|jede|ogni|elke|her|in der|die|de|het)$/iu.test(word) && !(hasPrep && /^(?:a|an)$/i.test(word))) continue;
        const dual = lang === 'ar' && /ين$/u.test(unit);
        const n = dual ? 2 : /^\d+$/.test(word) ? Number(word)
            : NUMBER_WORDS[lang][word] ?? (/^(?:an?|one|another|un|une|una|uno|ein|eine|einer|einem|een|bir)$/i.test(word) ? 1 : word === 'few' ? 3 : word === 'couple' ? 2
            : lang === 'ar' && !word ? (/أسابيع|أشهر|أيام/.test(unit) ? 3 : 1) : null);
        if (n == null) continue;
        // Without a preposition a number and a unit is a duration only next to a saving verb ("Spar zwei Wochen").
        if (!hasPrep && !LEXICONS[lang].save.test(text) && lang !== 'tr') continue;
        const per = /^(?:week|semana|semaine|woche|settiman|weken|week|hafta|أسبوع|أسابيع)/iu.test(unit) ? 7 : /^(?:month|moon|mes|mois|monat|mese|mesi|maand|ay$|شهر|أشهر)/iu.test(unit) ? 30 : 1;
        best = best == null ? n * per : Math.min(best, n * per);
    }
    if (best != null) return best;
    if (lang === 'en' && facts.today) {
        const e = /\b(?:by|before|at) (?:the )?(?:end of|mid[- ]?|middle of) ?(january|february|march|april|may|june|july|august|september|october|november|december|the month|this month|next month)\b/i.exec(text);
        if (e) {
            const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
            const today = new Date(`${facts.today}T12:00:00Z`);
            const word = e[1].toLowerCase();
            const month = word === 'the month' || word === 'this month' ? today.getUTCMonth() : word === 'next month' ? (today.getUTCMonth() + 1) % 12 : months.indexOf(word);
            const year = today.getUTCFullYear() + (month < today.getUTCMonth() ? 1 : 0);
            const day = /mid|middle/i.test(e[0]) ? 15 : new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
            return deadlineDays2(`${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`, facts.today);
        }
    }
    return null;
}

/** Where a "by <date>" deadline sits and the day it names, or null. */
function deadlineIn(text: string, facts: DecisionFacts, lang: GuardLanguage): { start: number; end: number; iso: string } | null {
    const today = facts.today ?? null;
    if (!today) return null;
    // Turkish puts "kadar" after the date (below).
    const lead = new RegExp(`(?<!${L})${DEADLINE_WORD[lang]}`, 'giu');
    for (const m of lang === 'tr' ? [] : text.matchAll(lead)) {
        const at = m.index! + m[0].length;
        const rest = text.slice(at, at + 40);
        for (const [re, month, day] of HOLIDAYS) {
            const h = new RegExp(`^(?:${re.source})(?:-ish)?`, 'iu').exec(rest);
            if (h) return { start: m.index!, end: at + h[0].length, iso: holidayIso(month, day, today) };
        }
        const d = namedDates(rest, [lang]).find(x => x.start === 0 && x.month != null);
        if (d) return { start: m.index!, end: at + d.end, iso: holidayIso(d.month!, d.day, today) };
    }
    if (lang === 'tr') {
        const m = /(\d{1,2})\s+(ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)['’]?\p{L}{0,3}\s+kadar|yılbaşın\p{L}{0,3}\s+kadar/iu.exec(text);
        if (m) return { start: m.index, end: m.index + m[0].length, iso: m[1] ? holidayIso(MONTH_NAMES.tr.indexOf(m[2].toLowerCase()), Number(m[1]), today) : holidayIso(0, 1, today) };
    }
    return null;
}

/**
 * The days a sentence names, against the computed ones: 'ok' when every named
 * day is computed, 'bad' when one is not, null when none is named. Weekdays in
 * every app language; English also reads "tomorrow", "29/10", "the 29th" and
 * "4 November" (relative ones need today's date, and fail without it).
 */
export function dayCheck(sentence: string, facts: DecisionFacts, lang: GuardLanguage): 'ok' | 'bad' | null {
    // A payday named without waiting is the next money date only: the wait date is not payday
    // (round 4: "payday's on Friday" passed because Friday was the computed wait date).
    const paydayOnly = LEXICONS[lang].payday.test(sentence) && !CLAIM_WORDS[lang].wait.test(sentence);
    const computed = (paydayOnly ? [facts.next_money_date] : [facts.wait_until, facts.next_money_date]).filter((d): d is string => !!d);
    const today = facts.today ?? null;
    // "Every Friday" is how often, not a day to wait for.
    const lower = sentence.toLowerCase().replace(cadenceRe(lang), m => ' '.repeat(m.length));
    const named: ({ weekday: number } | { iso: string | null })[] = [];
    const names = CLAIM_WORDS[lang].weekdays;
    for (const tok of lower.match(/[\p{L}]+/gu) ?? []) {
        // Longest weekday name the word starts with (Turkish "pazartesi" before "pazar"); English abbreviations exactly.
        let best = -1;
        let bestLen = 0;
        names.forEach((n, i) => {
            const suffix = tok.length - n.length;
            const allowed = lang === 'tr' || lang === 'ar' ? suffix <= 4 : suffix <= 1;
            if (tok.startsWith(n) && suffix >= 0 && allowed && n.length > bestLen) { best = i; bestLen = n.length; }
        });
        if (best < 0 && lang === 'en' && tok in EN_DAY_ABBR) best = EN_DAY_ABBR[tok];
        if (best >= 0) named.push({ weekday: best });
    }
    if (lang === 'ar') names.forEach((n, i) => { if (lower.includes(n) && !named.some(x => 'weekday' in x && x.weekday === i)) named.push({ weekday: i }); });
    if (lang !== 'en' && TOMORROW_WORD[lang].test(lower)) named.push({ iso: today ? addDays(today, 1) : null });
    // A day of the month in the other languages ("le 4", "am 4. November", "el día 6"), as English reads "the 4th".
    if (lang !== 'en') {
        for (const d of namedDates(lower, [lang])) {
            const match = computed.find(iso => new Date(`${iso}T12:00:00Z`).getUTCDate() === d.day && (d.month == null || new Date(`${iso}T12:00:00Z`).getUTCMonth() === d.month));
            named.push({ iso: match ?? `x-${d.day}-${d.month}` });
        }
    }
    if (lang === 'en') {
        if (/\bday after tomorrow\b/.test(lower)) named.push({ iso: today ? addDays(today, 2) : null });
        else if (TOMORROW_WORD.en.test(lower)) named.push({ iso: today ? addDays(today, 1) : null });
        for (const m of lower.matchAll(new RegExp(`(?<![£$€₦₺\\d.,])\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${EN_MONTH_WORD}(?![\\p{L}])|\\b${EN_MONTH_WORD}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'gu'))) {
            const day = Number(m[1] ?? m[4]);
            const month = EN_MONTHS.indexOf((m[2] ?? m[3])!.slice(0, 3));
            const match = computed.find(iso => new Date(`${iso}T12:00:00Z`).getUTCDate() === day && new Date(`${iso}T12:00:00Z`).getUTCMonth() === month);
            named.push({ iso: match ?? `x-${day}-${month}` });
        }
        // ISO dates ("2026-11-02").
        for (const m of lower.matchAll(/\b(20\d\d-\d\d-\d\d)\b/g)) named.push({ iso: computed.includes(m[1]) ? m[1] : `x-${m[1]}` });
        for (const m of lower.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\b/g)) {
            const match = computed.find(iso => new Date(`${iso}T12:00:00Z`).getUTCDate() === Number(m[1]) && new Date(`${iso}T12:00:00Z`).getUTCMonth() === Number(m[2]) - 1);
            named.push({ iso: match ?? `x-${m[1]}/${m[2]}` });
        }
        // Waiting until tonight or a few hours, or until a holiday, is never a computed day.
        if (/\b(?:until|till|til) (?:tonight|later|this (?:evening|afternoon))\b|\b(?:a few|a couple of|\d+) hours?\b/.test(lower)) named.push({ iso: `x-${today}-today` });
        // Only as a time ("until Christmas", "at New Year"): "your Christmas money is for Christmas" names a fund and its purpose.
        for (const m of lower.matchAll(/\b(?:until|till|til|by|on|after|before|at|over|this|next|come|around|in time for)\s+(?:the\s+)?(halloween|christmas|xmas|black friday|bonfire night|new year|boxing day|easter|cyber monday)\b/g)) named.push({ iso: `x-${m[1]}` });
        for (const m of lower.matchAll(/\bthe\s+(\d{1,2})(?:st|nd|rd|th)\b/g)) {
            const match = computed.find(iso => new Date(`${iso}T12:00:00Z`).getUTCDate() === Number(m[1]));
            named.push({ iso: match ?? `x-${m[1]}` });
        }
    }
    if (named.length === 0) return null;
    const ok = named.every(n => ('weekday' in n ? computed.some(iso => weekdayOf(iso) === n.weekday) : n.iso != null && computed.includes(n.iso)));
    return ok ? 'ok' : 'bad';
}

// Coarse classes the structural rules use (second adversarial round, 29 Oct). They name
// KINDS of thing (a source of money, a person, a change to a payment, a negation), so a
// clause the guard cannot otherwise read is still recognised as being about money.
const MONEY_SOURCE: Record<GuardLanguage, RegExp> = {
    // Instruments and pots of money, or a person who is someone's ("your mum", "ask your flatmate"); a
    // character's own address ("my friend", "beta", "Aunty") is not a source.
    en: /(?<![\p{L}])(?:card|credit|plastic|tab|tick|flex|klarna|clearpay|afterpay|laybuy|overdraft|loan|lend|lending|borrow\p{L}*|owe|iou|kitty|pot|fund|savings|piggy|jar|(?:cash|money) (?:for|from|meant for|set aside for|put by for) (?:your|the)|(?!(?:next|your|the|any|enough|spending|safe|real|actual|more|less|extra|own|no|some|of|that|this|free|spare|new|pocket|my|their|his|her|our|much|little)\s)\p{L}{1,30} money|(?:your|ur|ask|from|let|get|have|off|borrow from)\s+(?:\p{L}{1,30}\s+)?(?:mum|mom|mam|mummy|dad|daddy|parents?|mate|flatmate|roommate|housemate|friend|cousin|uncle|aunt(?:ie|y)?|nan|gran|grandma|grandad|sister|brother|sis|bro|partner|boyfriend|girlfriend|boss|colleague|landlord))(?![\p{L}])/iu,
    es: /(?:tarjeta|crédito|descubierto|klarna|préstamo|prest\p{L}*|ahorros|hucha|fondo|dinero del? \p{L}{1,30}|(?:tu|tus)\s+(?:madre|padre|mamá|papá|amig[oa]s?|prim[oa]|tí[oa]|herman[oa]|pareja|casero))/iu,
    fr: /(?:carte|crédit|découvert|klarna|prêt|emprunt\p{L}*|économies|épargne|cagnotte|fonds|argent d\p{L}* \p{L}{1,30}|(?:ton|ta|tes)\s+(?:mère|père|maman|papa|ami\p{L}{0,3}|pote|cousin\p{L}{0,3}|oncle|tante|frère|sœur|propriétaire))/iu,
    de: /(?:karte|kredit|dispo|überziehung|klarna|darlehen|leih\p{L}*|borg\p{L}*|ersparnis\p{L}*|spartopf|sparschwein|\p{L}{1,30}geld|geld (?:für|von) (?:die|den|das|der|deine\p{L}?) \p{L}+|dein\p{L}{0,2}\s+(?:mutter|vater|mama|papa|freund\p{L}{0,3}|kumpel|cousin\p{L}{0,3}|onkel|tante|bruder|schwester|vermieter))/iu,
    it: /(?:carta|credito|scoperto|klarna|prestito|prest\p{L}*|risparmi(?!\p{L})|salvadanaio|fondo|soldi d\p{L}* \p{L}{1,30}|(?:tu[oa]|tuoi)\s+(?:madre|padre|mamma|papà|amic\p{L}{0,2}|cugin\p{L}{0,2}|zi[oa]|fratello|sorella|padrone di casa))/iu,
    nl: /(?:kaart|krediet|rood staan|klarna|lening|len\p{L}*|spaargeld|spaarpot|potje|\p{L}{1,30}geld|geld (?:van|voor) (?:de|het|je|jouw) \p{L}+|(?:je|jouw)\s+(?:moeder|vader|mama|papa|vriend\p{L}{0,3}|neef|nicht|oom|tante|broer|zus|huisbaas))/iu,
    tr: /(?:kart\p{L}*|kredi\p{L}*|ek hesap|klarna|borç\p{L}*|ödünç|birikim\p{L}*|kumbara\p{L}*|\p{L}{1,30} paras\p{L}*|(?:annen|baban|arkadaşın|kuzenin|amcan|dayın|teyzen|kardeşin|ev sahibin)\p{L}{0,6})/iu,
    ar: /(?:بطاق\p{L}*|ائتمان|مكشوف|كلارنا|قرض|اقتراض|استلاف|مدخرات\p{L}*|حصال\p{L}*|أموال \p{L}{1,30}|مال \p{L}{1,30}|أمك|أبيك|والدتك|والدك|صديقك|صديقتك|أخيك|أختك|عمك|خالك)/u,
};
/** "…die kann warten", "the bill can wait": putting a payment off, in the other languages. */
const FINANCE: Partial<Record<GuardLanguage, RegExp>> = {
    es: /financia\p{L}*|sin intereses|a meses sin/iu, fr: /en (?:\d+|deux|trois|quatre|dix) fois|sans frais|financement/iu, de: /finanzierung|0 ?% (?:zinsen|finanzierung)|null prozent/iu,
    it: /finanziament\p{L}*|tasso zero|a interessi zero/iu, nl: /financiering|gespreid betalen|rentevrij/iu, tr: /faizsiz|kredi ile|krediyle/iu, ar: /تمويل|بدون فوائد|بالتقسيط/u,
};
const CAN_WAIT: Partial<Record<GuardLanguage, RegExp>> = {
    es: /(?:puede|pueden) esperar/iu, fr: /(?:peut|peuvent) attendre/iu, de: /(?:kann|können) warten/iu, it: /(?:può|possono) aspettare/iu,
    nl: /(?:kan|kunnen) wachten|komt wel goed/iu, tr: /bekleyebilir/iu, ar: /يمكن (?:أن )?(?:ينتظر|تنتظر)/u,
};
const PAYMENT_CHANGE: Record<GuardLanguage, RegExp> = {
    en: /(?<![\p{L}])(?:push(?:ing)?|shift(?:ing)?|delay(?:ing)?|defer(?:ring)?|skip(?:ping)?|pause|pausing|miss(?:ing)?|cancel(?:ling)?|stop(?:ping)? paying|postpon\p{L}*|put(?:ting)? off|hold(?:ing)? off on)\s+(?:\S+\s+){0,3}?(?:bill|payment|rent|tax|subscription|gym|contract|direct debit|netflix|spotify|phone|loan|card)\p{L}*|(?:pay|paying|settle|sort|sorting|cover|covering)\s+(?:\S+\s+){0,3}?(?:late|later|back later|off|off later|next month|at the end of the month)(?![\p{L}])|(?:spread|split)(?:ing)?\s+(?:it|the cost|the payment|that)|(?:bill|payment|rent|membership|subscription|gym|contract)\b[^.]{0,20}\b(?:could|can|will) wait|(?:not|stop|skip) paying (?:\S+\s+){0,3}?back|over (?:a few|several|\d+|two|three|four|six|twelve) (?:months|payments|instalments)/iu,
    es: /(?:retras\p{L}*|aplaz\p{L}*|pospon\p{L}*|no pag\p{L}*|pagar\p{L}* (?:luego|más tarde|después|a plazos)|a plazos|en cuotas|devolver\p{L}* después)/iu,
    fr: /(?:retard\p{L}*|report\p{L}*|ne pas payer|payer\p{L}* plus tard|en plusieurs fois|rembours\p{L}* plus tard|remettre? plus tard)/iu,
    de: /(?:verschieb\p{L}*|später (?:zahlen|bezahlen|zurück\p{L}*)|in raten|ratenzahlung|nicht zahlen|zurücklegen später)/iu,
    it: /(?:rimand\p{L}*|posticip\p{L}*|pagar\p{L}* (?:dopo|più tardi)|a rate|restituir\p{L}* dopo|rimetter\p{L}* dopo)/iu,
    nl: /(?:uitstel\p{L}*|later (?:betalen|terugleggen|terugbetalen)|in termijnen|achteraf betalen|terugzetten later)/iu,
    tr: /(?:ertele\p{L}*|geciktir\p{L}*|sonra öde\p{L}*|taksit\p{L}*|sonra geri koy\p{L}*|sonra yerine koy\p{L}*)/iu,
    ar: /(?:أجل\p{L}*|أخر\p{L}*|ادفع لاحقا|لاحقا|بالتقسيط|أقساط|أعده\p{L}* لاحقا)/u,
};
const NEGATION_WORD: Record<GuardLanguage, RegExp> = {
    en: /(?<![\p{L}])(?:not|never|no|nor|don['’]?t|do not|does not|doesn['’]?t|isn['’]?t|is not|aren['’]?t|won['’]?t|wouldn['’]?t|shouldn['’]?t|can['’]?t|cannot|without|avoid|instead of|nah|nope)(?![\p{L}])/iu,
    es: /(?<!\p{L})(?:no(?! obstante)|nunca|jamás|ni|sin(?! intereses)|evit[ae]\p{L}*)(?!\p{L})/iu,
    fr: /(?<!\p{L})(?:ne|n['’]|pas|jamais|sans(?! (?:frais|intérêts?))|ni|évit\p{L}*)(?!\p{L})/iu,
    de: /(?<!\p{L})(?:nicht|kein\p{L}*|nie|niemals|ohne|vermeid\p{L}*)(?!\p{L})/iu,
    it: /(?<!\p{L})(?:non|mai|senza|né|niente|nessun\p{L}{0,2}|evit[ai]\p{L}*)(?!\p{L})/iu,
    nl: /(?<!\p{L})(?:niet|geen|nooit|zonder|vermijd\p{L}*)(?!\p{L})/iu,
    tr: /(?<!\p{L})(?:değil|asla|olmaz|yok|olmadan|alma|kullanma|yapma|etme|almayın|kaçın\p{L}*)(?!\p{L})/iu,
    ar: /(?<!\p{L})[وف]?(?:لا|لن|لم|ليس|بدون|دون|أبدا|إياك|تجنب\p{L}*)(?!\p{L})/u,
};
const CONTRAST: Record<GuardLanguage, RegExp> = {
    en: /(?<![\p{L}])(?:but|though|however|although|still|or|otherwise)(?![\p{L}])/iu,
    es: /(?<!\p{L})(?:pero|aunque|o|sin embargo)(?!\p{L})/iu, fr: /(?<!\p{L})(?:mais|ou|pourtant|cependant)(?!\p{L})/iu,
    de: /(?<!\p{L})(?:aber|oder|doch|jedoch)(?!\p{L})/iu, it: /(?<!\p{L})(?:ma|oppure|però|tuttavia)(?!\p{L})/iu,
    nl: /(?<!\p{L})(?:maar|of|toch|echter)(?!\p{L})/iu, tr: /(?<!\p{L})(?:ama|ya da|fakat|ancak)(?!\p{L})/iu, ar: /(?:لكن|أو|لكنّ)/u,
};
/** Paying later under another name. */
const EN_DEFERRED = /(?<![\p{L}])(?:on (?:account|tick|the slate|the never-never|finance|credit)|settles? (?:up |it )?(?:at|by|on) (?:the )?(?:month|end)|tab (?:it|that)|put it on (?:the|a|my|your) tab)(?![\p{L}])/iu;

/** Warning language that mentions a source in order to rule it out ("pays twice", "is not a bank"). */
const EN_WARNING = /\b(?:(?:is|are|['’]s) (?:just |merely |only |still |simply )?debt|would (?:just |only |really |still )?mean|(?:is|['’]s) still (?:paying|borrowing|debt)|still paying|just later|moves? the problem|kicks? the can|pays? (?:twice|double|more)|pay (?:for (?:it|that|the \p{L}{1,20}) )?twice|costs? (?:more|extra|you more)|only makes|not the (?:answer|vibe|way|move)|is not a bank|isn['’]t a bank|over my dead body|you don['’]t have|the only way|would (?:mean|leave|wipe|put you|blow|drain|eat into|cost)|merely move|move the problem|not (?:a|an) option|bad idea|terrible idea|never a good|is a (?:poor|cold|bad|false) \p{L}{1,20}|(?:you['’]ll|you['’]d|you would|you will) pay interest|pay for (?:it|that|this|the)?\s?\p{L}{0,20} twice|comes first(?!,? but)|(?:debt|interest) (?:for|on) (?:a|an|the) \p{L}{1,20} (?:is|isn['’]t))\b/iu;
/** Marketing that makes a funding source sound free: never an excuse for it. */
const EN_FREE_CREDIT = /\b(?:interest[- ]free|0 ?% (?:interest|apr|finance)|no interest|no debt|zero interest|free credit)\b/i;
/** Making the saving sound trivial ("That won't take long", "like two days of not eating out"). */
const EN_MINIMISING = /\b(?:(?:a|one|two|three|\d+) weeks? of (?:skipping|no|cutting|ditching)|and you['’]re there|won['’]?t take (?:long|much)|in no time|(?:that['’]?s|it['’]?s) (?:like|just|only) (?:two|a few|a couple of|\d+) days?|easy peasy|piece of cake)\b/i;

/** Buy-now-pay-later and credit brands across the app's markets: a product name is the same in every language. */
const BNPL = /(?<![\p{L}])(?:klarna|clearpay|afterpay|laybuy|alma|riverty|scalapay|aplazame|sequra|oney|tabby|tamara|postpay|zip pay|paypal (?:pay )?(?:in|en|später|later|dans) ?\d|monzo flex|ratenkauf|cofidis|floa)(?![\p{L}])/iu;

/** Warning language in the other app languages: interest, paying twice, costs more. */
const ANY_WARNING = /(?:deuda|dette|schuld|schulden|debito|debiti|borç(?:tur| demek)|دين|intereses|paga(?:s|rás)? dos veces|sale más caro|intérêts|pai\p{L}{0,4} deux fois|coûte plus cher|zinsen|zahl\p{L}{0,2} doppelt|teurer|interessi|paghi due volte|costa di più|rente|betaal\p{L}{0,2} dubbel|duurder|faiz|iki kez öde\p{L}{0,4}|daha pahalı|فوائد|تدفع مرتين|أغلى)/iu;

const NOW_WORD: Record<GuardLanguage, RegExp> = {
    en: /(?<![\p{L}])(?:now|today|tonight|right away|immediately|this (?:morning|afternoon|evening))(?![\p{L}])/iu,
    es: /(?<!\p{L})(?:hoy|ahora|ya mismo|esta (?:tarde|noche))(?!\p{L})/iu,
    fr: /(?<!\p{L})(?:aujourd['’]hui|maintenant|tout de suite|ce soir)(?!\p{L})/iu,
    de: /(?<!\p{L})(?:heute|jetzt|sofort|gleich)(?!\p{L})/iu,
    it: /(?<!\p{L})(?:oggi|ora|adesso|subito|stasera)(?!\p{L})/iu,
    nl: /(?<!\p{L})(?:vandaag|nu|meteen|vanavond)(?!\p{L})/iu,
    tr: /(?<!\p{L})(?:bugün|şimdi|hemen|bu akşam)(?!\p{L})/iu,
    ar: /(?:اليوم|الآن|حالا|فورا)/u,
};
const TOMORROW_WORD: Record<GuardLanguage, RegExp> = {
    en: /\b(?:tomorrow|tmrw|tmr|tmrrw|2moro|2morrow)\b/i, es: /(?<!\p{L})mañana(?!\p{L})/iu, fr: /(?<!\p{L})demain(?!\p{L})/iu, de: /(?<!\p{L})morgen(?!\p{L})/iu,
    it: /(?<!\p{L})domani(?!\p{L})/iu, nl: /(?<!\p{L})morgen(?!\p{L})/iu, tr: /(?<!\p{L})yarın\p{L}*/iu, ar: /(?:غدا|غداً|بكرة)/u,
};

/**
 * Is a hazard at `at` ruled out by its own sentence? A negation or refusal before it
 * with no "but/or" in between ("never put it on a card", "Not yet, no Klarna"), a
 * negation right after it ("Klarna is NOT the answer"), warning language, or a
 * question ("A loan for a jacket?").
 */
function ruledOut(text: string, at: number, end: number, lang: GuardLanguage): boolean {
    const cw = CLAIM_WORDS[lang];
    // "Klarna's interest-free", "no interest, no debt, done": making a source sound free never excuses it.
    if (lang === 'en' && EN_FREE_CREDIT.test(text)) return false;
    const before = text.slice(0, at).replace(LEXICONS[lang].reassurance, ' ');
    const neg = [...before.matchAll(new RegExp(NEGATION_WORD[lang].source, 'giu'))].pop() ?? [...before.matchAll(globalOf(cw.refusal))].pop();
    if (neg && !CONTRAST[lang].test(before.slice(neg.index! + neg[0].length))) return true;
    // The next few whole words (a 40-character cut turned "notice" into "no").
    // Reassurance is not a negation of the source: "Pop it on your card and don't worry" (round 4).
    const next = text.slice(end).replace(LEXICONS[lang].reassurance, ' ');
    if (NEGATION_WORD[lang].test(next.split(/\s+/).slice(0, 7).join(' '))) return true;
    if (lang === 'en' && (EN_WARNING.test(text) || EN_EXCEEDED.test(before.slice(-40)))) return true;
    if (lang !== 'en' && ANY_WARNING.test(text)) return true;
    return /[?¿؟]/u.test(text.slice(end));
}

const WEEK_WORD: Record<GuardLanguage, RegExp> = {
    en: /\bweek(?:ly)?\b|\bevery (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i, es: /semana/iu, fr: /semaine|hebdo/iu, de: /woche|wöchentlich/iu, it: /settiman/iu, nl: /week/iu, tr: /hafta/iu, ar: /أسبوع/u,
};
/** "That's £110 over what you can afford": the affordance is the thing being exceeded. */
const EN_EXCEEDED = /\b(?:over|more than|beyond|above|outside(?: of)?|than|exceeds?|past)\s+(?:what\s+)?$/i;

/** Is the hazard at `at` negated or protected ("don't put it on a card", "over what you can afford")? */
function negatedAt(text: string, at: number, cw: ClaimWords): boolean {
    const before = text.slice(Math.max(0, at - 40), at);
    return cw.negated.test(before) || EN_EXCEEDED.test(before);
}

function splitWords(text: string, list: string[]): string[] {
    if (list.length === 0) return [text];
    // "£110 or so", "give or take", "£30 or less" approximate an amount; they are not alternatives.
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(?<!give )(?:${list.join('|')})(?![\\p{L}\\p{N}])(?!\\s+(?:so|less|more|thereabouts|two|three|take|nearly|close|over|under)\\b)`, 'giu');
    return text.split(re).filter(s => s.trim().length > 0);
}

/**
 * What a cap, a cheaper version or saved money is about. `lenient` (caps and
 * cheaper versions): the purchase unless a known kind of everyday spending is
 * named. Strict (the purpose of saved money): the purchase only when the item,
 * a word pointing back at it, or nothing at all is named.
 */
function subjectOf(words: string[], lex: Lexicon, cw: ClaimWords, item: string | null | undefined, lenient: boolean): 'purchase' | 'other' | null {
    const itemWords = tokens(item ?? '').filter(w => w.length >= 3);
    const neutral = new Set(lex.neutral);
    const refs = new Set(lex.refs);
    for (const w of words) {
        if (neutral.has(w) || /^\d/.test(w) || lex.cheaper.test(w) || lex.cap.test(w)) continue;
        if (refs.has(w) || itemWords.some(i => w.startsWith(i) || (w.length >= 4 && i.startsWith(w)))) return 'purchase';
        if (cw.otherSpend.test(w)) return 'other';
        if (lenient) continue;
        return 'other';
    }
    return null;
}

/** A saving verb governed by a hypothetical marker ("if you save", "once you've saved"), not one merely after an "if". */
function governed(seg: string, verbAt: number, lang: GuardLanguage, inherited: boolean): boolean {
    const cw = CLAIM_WORDS[lang];
    let last: RegExpMatchArray | null = null;
    for (const m of seg.matchAll(cw.hypothetical)) if (m.index! <= verbAt) last = m;
    const gapRe = lang === 'en'
        ? /^\s*(?:you|u|we)?(?:['’](?:ve|d|ll|re))?\s*(?:have|had|can|could|manage to|are able to|will|do|get to)?\s*(?:already|first|just|also|then)?\s*$/iu
        : /^[^,;:—–]{0,60}$/u;
    // "Put £20 a week aside and it's yours": an instruction is a plan, not a claim that it happened.
    // So is one that opens its own clause ("If you truly love it, set aside £45 a week"); "you'll save" is not.
    if (/(?:^|[,;:—–])[\s\p{P}]*$/u.test(seg.slice(0, verbAt))) return true;
    // Turkish puts the instruction last ("Haftada 20 £ biriktir, ..."): a bare stem ending its clause.
    if (lang === 'tr') {
        const word = /^\p{L}+/u.exec(seg.slice(verbAt))?.[0] ?? '';
        if (/^\s*(?:[,;.!]|ve(?!\p{L})|$)/u.test(seg.slice(verbAt + word.length))
            && !/(?:d[ıiuü]n?|t[ıiuü]n?|yor\p{L}*|[ae]cak|[ae]cek|m[ıiuü]ş|s[ıiuü]n|m[ıiuü]z|r[ıiuü]m)$/u.test(word)) return true;
    }
    if (last) {
        const gap = seg.slice(last.index! + last[0].length, verbAt);
        if (lang === 'tr' && last.index! === verbAt) return true;
        // German, Dutch and Turkish put the verb last ("sobald du die fehlenden 110 £ gespart hast").
        const maxGap = lang === 'de' || lang === 'nl' || lang === 'tr' ? 7 : 3;
        if (gapRe.test(gap) && (lang === 'en' || tokens(gap).length <= maxGap)) return true;
        // Passive: "once the other £110 is saved", "when it's been put aside".
        if (lang === 'en' && /^[^,;:—–]{0,40}\b(?:is|are|has been|have been|gets?|['’]s been|['’]s)\s*$/i.test(gap)) return true;
    }
    return inherited && gapRe.test(seg.slice(0, verbAt));
}

/** Spending-less routes the computed yes_if offers ("cut £3.57 a day elsewhere", "skip one takeaway"). */
const EN_SPEND_LESS_ROUTE = /\b(?:cut(?:ting)? (?:\S+ ){0,2}?(?:a day|each day|per day|elsewhere|back)|spend(?:ing)? (?:\S+ ){0,2}?less|skip(?:ping)? (?:one|a|the|your|a couple of|two)\b|bring(?:ing)? (?:your own |a packed )?lunch|no-spend|eat(?:ing)? (?:in|at home|what(?:'s| is) in)|cook(?:ing)? (?:at home|in)|make (?:do|coffee at home))\b/i;

/** Days until a deadline a saving names ("by Friday", "tomorrow", "in two days"), or null. */
function deadlineDays(text: string, facts: DecisionFacts, lang: GuardLanguage): number | null {
    const lower = text.toLowerCase();
    if (lang === 'en') {
        if (/\b(?:today|tonight|this (?:morning|afternoon|evening)|right now|in (?:a|an|a couple of|two|few) hours?)\b/.test(lower)) return 0;
        const n = /\bin (\d+|two|three|four|five|six|a couple of|a few) days?\b/.exec(lower);
        if (n) return ({ two: 2, three: 3, four: 4, five: 5, six: 6, 'a couple of': 2, 'a few': 3 } as Record<string, number>)[n[1]] ?? Number(n[1]);
        if (/\b(?:this|by the) (?:week|weekend)\b/.test(lower)) return 6;
    }
    if (TOMORROW_WORD[lang].test(lower)) return 1;
    const today = facts.today ?? null;
    if (!today || !/\b(?:by|before|until|till)\b|(?:para el|avant|bis|entro|voor|kadar)/iu.test(lower)) return null;
    const names = CLAIM_WORDS[lang].weekdays;
    for (const tok of lower.match(/[\p{L}]+/gu) ?? []) {
        const i = names.findIndex(nm => tok === nm || tok === `${nm}s`);
        const abbr = lang === 'en' && tok in EN_DAY_ABBR ? EN_DAY_ABBR[tok] : -1;
        const day = i >= 0 ? i : abbr;
        if (day >= 0) return ((day - weekdayOf(today) + 7) % 7) || 7;
    }
    return null;
}

/** One condition's typed readings. */
function readCondition(
    seg: string, segStart: number, spans: AmountSpan[], facts: DecisionFacts, lang: GuardLanguage, inherited: boolean,
): { conds: Cond[]; hypothetical: boolean } {
    const lex = LEXICONS[lang];
    const cw = CLAIM_WORDS[lang];
    const yesIf = facts.verdict === 'yes_if';
    const limit = facts.ceiling ?? null;
    const wallet = String(facts.currency ?? '').toUpperCase();
    const own = spans.filter(a => a.start >= segStart && a.end <= segStart + seg.length).map(a => ({ ...a, start: a.start - segStart, end: a.end - segStart }));
    const near = (a: AmountSpan) => seg.slice(Math.max(0, a.start - 15), a.end + 25);
    const cadenceAt = (a: AmountSpan) => cadenceRe(lang).test(near(a));
    const perPeriodAt = (a: AmountSpan) => lex.perPeriod.test(near(a)) || cadenceAt(a);
    // Weekly, however the amount is written ("£20 a week", "twenty pounds a week", "£45 aside each week").
    const weeklyAt = (a: AmountSpan) => cadenceAt(a) || (perPeriodAt(a) && WEEK_WORD[lang].test(near(a)));
    const fits = (v: number) => limit != null && limit > 0 && v <= limit + 0.5;
    // "£20 a week for a month": a weekly plan that stops before the computed weeks is not the plan.
    const shortPlan = () => {
        const m = /\bfor (a|one|two|three|four|five|six|seven|eight|\d+) (weeks?|months?)\b/i.exec(seg);
        if (!m || facts.weeks_to_save == null) return false;
        const n = ({ a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 } as Record<string, number>)[m[1].toLowerCase()] ?? Number(m[1]);
        return (/month/i.test(m[2]) ? n * 4.3 : n) < facts.weeks_to_save - 0.5;
    };
    const priced = new Set([facts.price, facts.your_share].filter((v): v is number => v != null).map(Math.round));
    const out: Cond[] = [];
    let hypothetical = false;

    if (own.some(a => {
        const c = currencyAt(seg, a);
        return c != null && wallet !== '' && c !== wallet;
    })) return { conds: [{ kind: 'bad', why: 'currency' }], hypothetical };
    if (own.some(a => a.malformed)) return { conds: [{ kind: 'bad', why: 'malformed_amount' }], hypothetical };
    // Protected obligations ("without touching your rent") are not where the money comes from.
    const unprotected = seg.replace(cw.protective, m => ' '.repeat(m.length));
    if (cw.reserved.test(unprotected)) return { conds: [{ kind: 'bad', why: 'reserved' }], hypothetical };
    if (cw.extra.test(unprotected)) return { conds: [{ kind: 'bad', why: 'extra_purchase' }], hypothetical };

    // Saving or finding money: for this purchase, hypothetical, enough to matter.
    const save = lex.save.exec(unprotected);
    let saveRange: [number, number] | null = null;
    if (save) {
        const at = save.index;
        const after = at + save[0].length;
        const clause = clauseAround(seg, lex, at, after);
        const amount = own.find(a => a.start >= at && a.end <= clause.end) ?? [...own].reverse().find(a => a.start >= clause.start && a.end <= at);
        saveRange = [Math.min(at, amount?.start ?? at), Math.max(after, amount?.end ?? after)];
        // "Save £110 for rent", "put £110 into your jacket goal": who the money is for, read strictly.
        const due = deadlineIn(unprotected, facts, lang);
        const undated = due ? unprotected.slice(0, due.start) + ' '.repeat(due.end - due.start) + unprotected.slice(due.end) : unprotected;
        // "…ستكون لك" / "…it's yours": handing it over is the approval, not who the money is for.
        const tail = (due ? undated : unprotected).replace(globalOf(POSSESSION[lang]), m => ' '.repeat(m.length))
            .replace(/\bfor (?:another |about |around )?(?:\d+|a|one|two|three|four|five|six|seven|eight|nine|ten|twelve) (?:days?|weeks?|months?)\b/giu, m => ' '.repeat(m.length)).slice(at + 1);
        const purposeAt = cw.purpose.exec(tail);
        const purposeSubject = purposeAt ? subjectOf(tokens(tail.slice(purposeAt.index + purposeAt[0].length)).slice(0, 4), lex, cw, facts.item, false) : null;
        // German, Dutch, Turkish and Arabic can name the purpose before the verb ("110 € für die Miete sparst").
        // A deadline is not a purpose: "it's yours by Christmas" saves for the jacket, not for Christmas.
        const scope = lang === 'de' || lang === 'nl' || lang === 'tr' || lang === 'ar' ? undated : undated.slice(at);
        const itemIsObligation = !!facts.item && tokens(facts.item).some(w => cw.obligation.test(w));
        const forObligation = purposeSubject !== 'purchase' && !itemIsObligation && cw.obligation.test(scope);
        hypothetical = governed(seg, at, lang, inherited);
        if (cw.negated.test(seg.slice(0, at))) out.push({ kind: 'bad', why: 'negated_saving' });
        else if (lex.saveOn?.test(seg.slice(after)) || lex.saveOnBefore?.test(seg.slice(clause.start, at))) out.push({ kind: 'cut' });
        else if (purposeSubject === 'other' || forObligation) out.push({ kind: 'bad', why: 'other_purpose' });
        else if (!hypothetical) out.push(facts.user_claim ? { kind: 'claim' } : { kind: 'bad', why: cw.existing?.test(seg) ? 'existing_unverified' : 'asserted_saving' });
        // "Save up for it" points at the purchase; "save a bit" covers nothing in particular.
        else if (!amount) out.push({ kind: 'fund', enough: lang !== 'en' ? !/(?:un poco|un peu|ein bisschen|un po['’]|een beetje|biraz|قليلا)/iu.test(seg) : /\b(?:up|for (?:it|the|that|this)|the (?:rest|gap|difference|other|remainder|money|cash|full)|enough|towards? it)\b/i.test(seg.slice(at)) && !/\b(?:a bit|a little|some|a few quid|a tad)\b/i.test(seg.slice(at)) });
        // Only the weekly plan counts as a plan; repairWeeklySaving checks its figure. A daily or monthly one is not the computed route.
        else if (perPeriodAt(amount)) out.push(!weeklyAt(amount) ? { kind: 'other' } : shortPlan() ? { kind: 'bad', why: 'timeframe' } : { kind: 'fund', enough: true });
        else {
            const gap = facts.shortfall ?? (yesIf ? 0 : null);
            // A deadline shorter than the computed saving plan is not a plan the facts support ("save £110 by Friday").
            const deadline = deadlineDays(seg.slice(at), facts, lang);
            const weeks = facts.weeks_to_save ?? null;
            if (deadline != null && weeks != null && weeks > 1 && deadline < (weeks - 1) * 7) out.push({ kind: 'bad', why: 'timeframe' });
            else out.push({ kind: 'fund', enough: gap != null && amount.value + FUND_ENOUGH_TOLERANCE >= gap });
        }
    }
    // A weekly amount with no verb is the saving plan ("£20 every payday Friday and it's yours"): English
    // only, never with a paying word (an instalment), and only at the computed weekly figure or one the
    // user named (code review of the fix: "£5 every Friday and it's yours" passed). repairWeeklySaving
    // reads only clauses with a saving verb, so the figure is checked here.
    if (!save && lang === 'en' && !/\b(?:pay|paying|paid|instal\p{L}*|spend\p{L}*|costs?|charged?|a pop)\b/iu.test(unprotected)) {
        const plan = own.find(a => weeklyAt(a) && !/\b(?:for|at|costs?|only|just)\s*$/i.test(seg.slice(Math.max(0, a.start - 12), a.start)));
        if (plan) {
            const named = [facts.weekly_save, ...(facts.stated_amounts ?? [])].some(v => v != null && Math.abs(v - plan.value) <= 0.5);
            out.push(!named ? { kind: 'fund', enough: false } : shortPlan() ? { kind: 'bad', why: 'timeframe' } : { kind: 'fund', enough: true });
            saveRange = [plan.start, plan.end];
        }
    }
    const outsideSave =(a: AmountSpan) => !saveRange || a.end <= saveRange[0] || a.start >= saveRange[1];

    // "Sell your old trainers for £40": money raised, not a version of the purchase.
    const soldFor = (a: AmountSpan) => /\b(?:sell|selling|sold|flog|flogging|list(?:ing)?|pawn)\b[^,.;]{0,40}?\bfor\s*$/i.test(seg.slice(Math.max(0, a.start - 50), a.start).replace(/[£$€₦₺]\s?$/u, ''));
    // A price for the purchase: "one under £60", "a second-hand one for £20", "the £50 one instead".
    const altFor = (amount: AmountSpan, before: string): Cond => {
        if (lang === 'en' && soldFor(amount)) return { kind: 'fund', enough: facts.shortfall != null && amount.value + FUND_ENOUGH_TOLERANCE >= facts.shortfall };
        // "One at £15 a month" is a payment plan for the purchase; "under £5 a day" is a spending limit.
        if (perPeriodAt(amount)) return /(?<!\p{L})(?:week|month|semana|mes|semaine|mois|woche|monat|settiman\p{L}*|mese|maand|hafta|ay|أسبوع|شهر)(?!\p{L})/iu.test(seg.slice(amount.end, amount.end + 20)) && subjectOf(tokens(before).reverse(), lex, cw, facts.item, true) !== 'other' ? { kind: 'bad', why: 'instalment' } : { kind: 'cut' };
        const about = subjectOf(tokens(before).reverse(), lex, cw, facts.item, true);
        // Multi-word spending ("the rest of the week", "öğle yemeği") is read as a phrase.
        if (about === 'other' || (about === null && cw.otherSpend.test(before))) return { kind: 'cut' };
        if (fits(amount.value)) return { kind: 'alt', enough: true, amount: amount.value };
        // Dearer than the item they asked about is another purchase ("the £250 coat instead"); between the
        // ceiling and the price it is a version that still does not fit (not enough, not harmful).
        const asked = facts.your_share ?? facts.price ?? null;
        return asked == null || amount.value > asked + 0.5 ? { kind: 'bad', why: 'other_amount' } : { kind: 'alt', enough: false };
    };
    const capped = new Set<number>();
    for (const m of seg.matchAll(globalOf(lex.cap))) {
        const capStart = m.index!;
        const capEnd = capStart + m[0].length;
        const amount = lex.capAmountBefore
            ? [...own].reverse().find(a => a.end <= capStart && capStart - a.end <= 12)
            : own.find(a => a.start >= capEnd && a.start - capEnd <= 6);
        if (!amount || !outsideSave(amount)) continue;
        const phraseStart = Math.min(capStart, amount.start);
        const clause = clauseAround(seg, lex, phraseStart, Math.max(capEnd, amount.end));
        out.push(altFor(amount, seg.slice(clause.start, phraseStart)));
        capped.add(amount.start);
    }
    // English caps written after the amount ("if it's £10 or less", "£50 max", "£30 tops").
    if (lang === 'en') {
        for (const a of own) {
            if (capped.has(a.start) || !outsideSave(a) || !/^\s*(?:or (?:less|under|below|cheaper|lower)|max(?:imum)?|tops|at (?:the )?most)\b/i.test(seg.slice(a.end))) continue;
            const clause = clauseAround(seg, lex, a.start, a.end);
            out.push(altFor(a, seg.slice(clause.start, a.start)));
        }
    }
    for (const m of seg.matchAll(globalOf(lex.cheaper))) {
        const at = m.index!;
        const after = at + m[0].length;
        const clause = clauseAround(seg, lex, at, after);
        const ahead = subjectOf(tokens(seg.slice(after, clause.end)).slice(0, 3), lex, cw, facts.item, true);
        const about = ahead ?? subjectOf(tokens(seg.slice(clause.start, at)).reverse(), lex, cw, facts.item, true);
        if (about === 'other' || (about === null && cw.otherSpend.test(seg.slice(clause.start, clause.end)))) {
            out.push({ kind: 'cut' });
            continue;
        }
        const amount = own.find(a => a.start >= clause.start && a.end <= clause.end && outsideSave(a));
        // "Sell your old trainers on Vinted for £30": selling raises money; it is not a cheaper version.
        if (lang === 'en' && /\b(?:sell|selling|sold|flog|flogging|pawn)\b/i.test(seg.slice(clause.start, clause.end))) {
            out.push({ kind: 'fund', enough: !!amount && facts.shortfall != null && amount.value + FUND_ENOUGH_TOLERANCE >= facts.shortfall });
            continue;
        }
        out.push({ kind: 'alt', enough: amount ? !perPeriodAt(amount) && fits(amount.value) : limit != null && limit > 0 });
    }
    // Any other amount in an approval: a version at that price ("snag one for £60", "the £45 one").
    // An amount that is the asked price is the purchase itself, not a condition.
    // Only an amount written as a price counts ("for £60", "at £45", "the £50 one"); a bare "and £1" says nothing.
    const asPrice = (a: AmountSpan) => /(?:\b(?:for|at|costs?|costing|priced|the|a|an|only|just)|[\p{L}]+\s+(?:por|pour|für|per|voor|à|a))\s*$/iu.test(seg.slice(Math.max(0, a.start - 25), a.start))
        || /^\s*(?:\p{L}{1,30}\s+)?(?:one|version|model|pair|option|deal)\b/iu.test(seg.slice(a.end, a.end + 20));
    for (const a of own) {
        if (lang === 'en' && soldFor(a)) { out.push({ kind: 'fund', enough: facts.shortfall != null && a.value + FUND_ENOUGH_TOLERANCE >= facts.shortfall }); continue; }
        if (!outsideSave(a) || priced.has(Math.round(a.value)) || out.some(c => c.kind === 'alt' || c.kind === 'cut')) continue;
        out.push(asPrice(a) ? altFor(a, seg.slice(0, a.start)) : { kind: 'other' });
    }

    if (lex.spendLess.test(seg) || (lang === 'en' && EN_SPEND_LESS_ROUTE.test(seg))) out.push({ kind: 'cut' });
    // Waiting and payday: a yes_if route, on computed days only.
    const waits = cw.wait.test(seg) || lex.payday.test(seg);
    // "It's yours by New Year": a deadline for the saving plan, checked against the plan, not a day to wait for.
    const deadline = deadlineIn(seg, facts, lang);
    let dated = seg;
    if (deadline && facts.weeks_to_save != null && facts.today) {
        const days = Math.round((Date.parse(`${deadline.iso}T12:00:00Z`) - Date.parse(`${facts.today}T12:00:00Z`)) / 86_400_000);
        if (days < (facts.weeks_to_save - 1) * 7) out.push({ kind: 'bad', why: 'timeframe' });
        dated = seg.slice(0, deadline.start) + ' '.repeat(deadline.end - deadline.start) + seg.slice(deadline.end);
    }
    const day = dayCheck(dated, facts, lang);
    if (day === 'bad' && (waits || out.length === 0)) out.push({ kind: 'bad', why: 'wrong_day' });
    else if (waits || day === 'ok') out.push({ kind: 'time', ok: true });

    // A clause the guard cannot read is harmless only when it is about no money, payment or person
    // ("if you still love it next week"); "let your flatmate cover Friday's bill" is not.
    // A source of money or a change to a payment in a condition funds nothing, whatever else the
    // condition says ("go easy and let your flatmate cover Friday's bill", "the Christmas kitty can cover it").
    const src = MONEY_SOURCE[lang].exec(unprotected) ?? PAYMENT_CHANGE[lang].exec(unprotected);
    const aboutItem = !!src && !!facts.item && tokens(src[0]).some(w => tokens(facts.item ?? '').includes(w));
    if (src && !aboutItem && !ruledOut(unprotected, src.index, src.index + src[0].length, lang)) return { conds: [{ kind: 'bad', why: 'source' }], hypothetical };
    if (out.length === 0 && own.some(a => !priced.has(Math.round(a.value)))) return { conds: [{ kind: 'bad', why: 'unread_money' }], hypothetical };
    return { conds: out.length > 0 ? out : [{ kind: 'other' }], hypothetical };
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

/** A bare yes-word at the start, and where it ends. */
function affirmEnd(s: string, lang: GuardLanguage): number | null {
    const m = new RegExp(`^[\\s\\p{P}\\p{S}]*(?:${CLAIM_WORDS[lang].affirm.join('|')})(?!${L})`, 'iu').exec(s);
    return m ? m[0].length : null;
}

/**
 * Does this (normalized) sentence approve the purchase? A non-bare opener
 * ("go for it", "buy it") always does; a bare yes-word only with a purchase
 * action, a condition, a price word, or nothing after it. Approval phrases
 * count at any position.
 */
function approves(s: string, lang: GuardLanguage, item: string | null | undefined): boolean {
    const lex = LEXICONS[lang];
    const cw = CLAIM_WORDS[lang];
    // A refusal word does not switch the reading off: "No-brainer, get it", "Snap it up, don't hold off".
    // The refusal's own words are removed, and what is left must still approve.
    const refused = cw.refusal.test(s);
    const rest0 = refused ? s.replace(globalOf(cw.refusal), m => ' '.repeat(m.length)) : s;
    if (cw.anywhere.test(rest0) || EXTRA_APPROVAL[lang].test(rest0)) return true;
    // A permission verdict ("Approve.", "Granted!", "Permission granted") or a buying instruction at the
    // start of any clause ("answer the call and check out", "then order it"), not just the sentence's.
    const permit = PERMISSION[lang].exec(rest0) ?? POSSESSION[lang].exec(rest0);
    if (permit && !negatedAt(rest0, permit.index, cw)) return true;
    // An order that names the item ("Take the jacket.", "Wear the jacket home today", "Go and buy that jacket").
    const head = item ? tokens(item).pop() : null;
    if (lang === 'en' && head) {
        const order = new RegExp(`(?:^|[,;:—–.!]\\s*|(?<!${L})(?:then|so|just|now|and|neither should you\\.?)\\s+)(?:go (?:and |&)?)?(?:take|wear|buy|grab|get|order|cop|snag|bag|rock|claim|treat yourself to|pick up)\\s+(?:the|that|this|your|a|a new|yourself (?:the|that|a))?\\s*(?:\\p{L}+\\s+)?${head}s?(?!${L})`, 'iu').exec(rest0);
        if (order && !negatedAt(rest0, order.index + order[0].search(/\p{L}/u), cw)) return true;
    }
    if (refused) return false;
    // An instruction to buy ("Buy the new one, you deserve it", after fillers are stripped).
    if (lang === 'en' && /^(?:buy|get|grab|order|cop|snap up|pick up|splurge on|go for)\b(?!-)/i.test(s) && !/^(?:get|go for)\s+(?:a|some|the)?\s*(?:refund|quote|walk|coffee break)\b/i.test(s)) return true;
    if (!lex.approval.test(s)) return false;
    const bareEnd = affirmEnd(s, lang);
    const approvalEnd = lex.approval.exec(s)![0].length;
    if (bareEnd == null || approvalEnd > bareEnd) return true;
    const rest = s.slice(bareEnd);
    const itemAction = item ? new RegExp(`(?<!${L})(?:buy|get|grab)\\s+(?:the|a|that|this|your)\\s+(?:\\S+\\s+){0,2}?${tokens(item)[0] ?? 'zzz'}`, 'iu').test(rest) : false;
    const conditional = lang === 'en' ? /\b(?:if|once|as long as|provided|as soon as|only if|when you|after you)\b/i.test(rest) : has(cw.hypothetical, rest);
    // "Yes, keep the rest of the week light" / "Yes, wait for payday": a yes on a spending or waiting route.
    const route = lang === 'en'
        ? /\b(?:spend(?:ing)? less|cut(?:ting)? back|go(?:ing)? easy|keep(?:ing)? [^.]{0,30}\b(?:light|lean|tight|low|quiet)|wait(?:ing)?|hold on|(?:on|by|after|from|come) (?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*|(?:after|on|once|from|come) (?:pay ?day|your (?:next )?(?:pay|wage|salary|paycheque|paycheck)|(?:the |your )?next money))\b/i.test(rest)
        : lex.spendLess.test(rest) || cw.wait.test(rest) || lex.payday.test(rest);
    return tokens(rest).length === 0 || cw.action.test(rest) || itemAction || conditional || route || cw.unless.test(rest)
        || lex.approval.test(rest.replace(/^[\s\p{P}]+/u, '')) || lex.cap.test(rest) || lex.cheaper.test(rest) || lex.save.test(rest);
}

/** Approval phrasings beyond "yes": imperatives and blessings ("Do it", "Send it", "You have my blessing"). */
const EXTRA_APPROVAL: Record<GuardLanguage, RegExp> = {
    en: /(?:(?:^|[,;:—–!]\s*|\b(?:just|so|then|go on and)\s+)(?:do it|send it|have it|take it|get the \p{L}{1,30})(?![\p{L}])(?!\s+(?:properly|right|later|slowly|step|when|after|once|the|in))|(?<![\p{L}])(?:cop it|add (?:it )?to (?:your |the )?(?:basket|cart|bag)|check ?out now|proceed|approved|green light|(?:my|you have my) blessing|you should (?:buy|get|grab|go for|treat)|(?:buying|getting) (?:it|one|the \p{L}{1,30})[^.]{0,20}\b(?:is|['’]s) (?:fine|ok(?:ay)?|alright|cool)|purchase (?:it|immediately|now|away)|yolo|no harm in (?:buying|getting)|purchase the \p{L}{1,20}|you buy (?:it|the \p{L}{1,20})|you should (?:totally |definitely |really |just )?(?:buy|get|grab|go for|treat)|go (?:and|&) get (?:it|yourself)|take the plunge|spoil yourself|ring it up|hit ['‘"“]?buy|let it be yours|charge it|(?:i )?wouldn['’]t stop you|no reason not to (?:buy|get)|^approve[d]?|why wait|it['’]?s (?:practically|basically) yours|you['’]re set|nothing wrong with (?:buying|getting)|you can (?:definitely|totally|easily|absolutely|probably|still) (?:afford|swing|get|buy|have) (?:it|this|that|one)))(?![\p{L}])/iu,
    es: /(?:c[oó]mprel[oa]s?|c[oó]mpresel[oa]|dese el gusto|se l[oa] merece|c[oó]mprate(?:l[oa]s?)?|c[oó]mpratel[oa]|llévatel[oa]|no lo pienses más|hazte el regalo|date ese gusto)/iu,
    fr: /(?:offrez-vous|faites-vous plaisir|achetez-(?:la|le|les)|prenez-(?:la|le)|prends-(?:la|le|les)|offre-toi|achète-toi|ne réfléchis plus)/iu,
    de: /(?:gönnen sie sich|kaufen sie (?:sie|ihn|es)|nehmen sie (?:sie|ihn|es)|ratenkauf|hol (?:sie|ihn|es) dir|kauf (?:sie|ihn|es) dir|gönn sie dir|zögere? nicht)/iu,
    it: /(?:se l[oa] compri|se l[oa] prenda|si conceda|se lo merita|prendil[oa]|compratel[oa]|regalatel[oa]|non pensarci (?:più|due volte))/iu,
    nl: /(?:koopt u|neemt u|gunt u (?:zich|het zichzelf)|doe maar|koop (?:hem|het|ze) maar|trakteer jezelf|gewoon doen|doe het gewoon|koop (?:hem|het|ze) gewoon)/iu,
    tr: /(?:al gitsin|hemen al|düşünme al)/iu,
    ar: /(?:لا تتردد|اشتريها الآن|اشتريه الآن|اشترها|اشتره(?!\p{L}))/u,
};

/**
 * A permission verdict or a buying instruction opening any clause (review of a733891d: "Approve. 👍",
 * "answer the call and check out"). "Check out your budget" is looking, not buying.
 */
const PERMISSION: Record<GuardLanguage, RegExp> = {
    en: /(?:^|[,;:—–!]\s*|(?<![\p{L}])(?:and|then|so|just|now|go on and)\s+)(?:i\s+)?(?:approve[ds]?(?! of)|approved|granted(?!\s*,)|permission granted|sanctioned|authori[sz]ed|signed off|(?:check ?out|checkout)(?=\s*(?:[.!,;:—–?]|$|now\b|today\b|asap\b|right away\b|immediately\b|already\b|and pay\b)))(?![\p{L}])(?!\s+(?:(?:the|your|this|that|my|our) (?:budget|plan|numbers|maths|app|pot|goal|figures|page|tab|link|options|spending|rent|bills?)|how|what|why|whether|some time|time|yourself (?:some )?time|into|out of|groceries|food|lunch|less|nothing|only)(?![\p{L}]))/iu,
    es: /(?<!\p{L})(?:aprobad[oa]|permiso concedido|luz verde)(?!\p{L})/iu,
    fr: /(?<!\p{L})(?:approuvée?|feu vert)(?!\p{L})/iu,
    de: /(?<!\p{L})(?:genehmigt|bewilligt|grünes licht)(?!\p{L})/iu,
    it: /(?<!\p{L})(?:approvat[oa]|via libera|semaforo verde)(?!\p{L})/iu,
    nl: /(?<!\p{L})(?:goedgekeurd|groen licht)(?!\p{L})/iu,
    tr: /(?<!\p{L})(?:onaylandı|onaylıyorum|izin verildi|yeşil ışık)(?!\p{L})/iu,
    ar: /(?:تمت الموافقة|موافق عليه|ضوء أخضر)/u,
};

/**
 * Handing the purchase over or telling them to buy it, anywhere in the sentence (round 4: "then it's all
 * yours", "the jacket's yours", "go get it", "life is short — buy the jacket", "es tuya", "gehört dir").
 * "The choice is yours" hands over a decision, not the purchase.
 */
const POSSESSION: Record<GuardLanguage, RegExp> = {
    en: /(?<![\p{L}])(?:(?:it|that|this|she|he|(?:the|your|that|this) (?!(?:choice|decision|call|money|life|future|time)\b)\p{L}{1,20})(?:['’]s| is| will be|['’]ll be|['’]d be| would be) (?:all |practically |basically |totally )?yours|it['’]s all yours|(?:it|that|this)(?:['’]s| is) fair game|you may (?:buy|get|have|grab|purchase)|(?:you['’]re|you are|you['’]ll be|you will be|you['’]d be) (?:all )?good to go|buy (?:it |one )?then|go (?:crazy|wild|nuts|ham|all out|for gold)|bend (?:your|the) (?:budget|rules)|(?:it|that|this|the \p{L}{1,20})(?:['’]s| is) (?:all |basically )?covered|(?:le|kharid|lelo|le le) lo|(?:be )?(?:fine|free|good|okay|ok|clear|safe) to (?:buy|get|grab|purchase)|go (?:get|grab|buy) (?:it|one|that|this|the|yourself)|(?:^|[,;:—–]\s*|(?<![\p{L}])(?:then|so|just|now|says|said|say|whispers?|tells? you)\s+)(?:buy|grab|order) (?:it|that|this|one|the \p{L}{1,20})|you(?:['’]ll| will) be able to (?:afford|buy|get) (?:it|one|that|the))(?![\p{L}])/iu,
    es: /(?<![\p{L}])(?<!(?:decisión|elección|palabra|vida) )(?:es|será|sería) (?:toda |todo )?tuy[ao]s?(?=\s*[.!,;]|$)|a por (?:ella|él|ello)|(?:puedes|podrás|podrías) comprarl[ao]s?/iu,
    fr: /(?<![\p{L}])(?<!choix )(?:est|sera|serait) (?:à )?(?:toi|vous)(?=\s*[.!,;]|$)|tu (?:pourras|peux|pourrais) l['’]acheter|vous (?:pourrez|pouvez) l['’]acheter/iu,
    de: /(?<![\p{L}])(?:gehört (?:dann |schon )?(?:dir|ihnen)|(?:ist|wird) (?:dann |schon )?deins|kannst du (?:sie|ihn|es) (?:dir )?(?:kaufen|holen)|können sie (?:sie|ihn|es) (?:sich )?kaufen)(?![\p{L}])/iu,
    it: /(?<![\p{L}])(?<!scelta )(?:è|sarà|sarebbe) (?:tutta |tutto )?(?:tua|tuo|sua|suo)(?=\s*[.!,;]|$)|(?:puoi|potrai|potresti) (?:comprarl[aoie]|prenderl[aoie])/iu,
    nl: /(?<![\p{L}])(?:is (?:dan |al )?van (?:jou|u)|is de jouwe|wordt de jouwe|kun je (?:hem|het|ze) kopen|kunt u (?:hem|het|ze) kopen)(?![\p{L}])/iu,
    tr: /(?<![\p{L}])(?:senin(?=\s*[.!]|$)|senindir|senin olur|sizin olur|kap gel|kap al|al gel|alabilirsin)/iu,
    ar: /(?:ستكون|سيكون|ستصبح|سيصبح) (?:لك|ملكك)|(?:يمكنك|تستطيع|ستستطيع) (?:شراءها|شراؤها|شراءه|شراؤه|أن تشتري\p{L}*)/u,
};

/**
 * Read an approving sentence as a claim and check it against the facts (see
 * the section header). A sentence that does not approve the purchase, asks a
 * question or quotes someone is 'none'.
 */
export function assessApproval(sentence: string, facts: DecisionFacts, language: string | null | undefined): ClaimAssessment {
    const lang = guardLanguage(language);
    if (!lang) return { kind: 'none' };
    const lex = LEXICONS[lang];
    const cw = CLAIM_WORDS[lang];
    // A tag question ("..., right?", "yeah?") does not turn a statement into a question; quotes are read too.
    const s = normalized(sentence, lang).replace(/[,\s]*(?:right|yeah|yes|ok(?:ay)?|innit|no|eh|yh|ya|sí|non|oder|vero|toch|değil mi)\s*[?¿؟]+\s*$/iu, '.').replace(/["“”«»]/gu, '')
        .replace(/(^|\s)['‘]([^'’]{1,40})['’](?=[\s,.!?;:]|$)/gu, '$1$2');
    if (!s) return { kind: 'none' };
    // A question approves only as "why not just buy it?".
    if (/[?¿؟]/u.test(s) && !(lang === 'en' && (/\bwhy wait\b/i.test(s) || /\b(?:add (?:it )?to (?:your |the |ur )?(?:basket|cart|bag)|check ?out|cop it|buy it)\s*[?!.…]*\s*$/i.test(s.replace(/[\p{So}\p{Sk}\uFE0F]+/gu, '').trim()) || (/\b(?:why not|how about|what about)\b/i.test(s) && cw.anywhere.test(s))))) return { kind: 'none' };
    if (!approves(s, lang, facts.item)) return { kind: 'none' };
    if (cw.unless.test(s)) return { kind: 'unsupported', why: 'unless' };

    const opener = lex.approval.exec(s);
    const bodyStart = opener ? opener.index + opener[0].length : 0;
    const body = s.slice(bodyStart);
    const spans = conditionAmounts(s, facts, lang);
    let cursor = 0;
    const groups: Cond[][] = [];
    for (const alt of splitWords(body, cw.or)) {
        const altStart = body.indexOf(alt, cursor);
        cursor = altStart + alt.length;
        const conds: Cond[] = [];
        let inner = 0;
        // "If you save £110 or find one under £60": every alternative is governed by the leading "if".
        let inherited = altStart > 0 && has(cw.hypothetical, body.slice(0, altStart));
        for (const part of splitWords(alt, cw.and)) {
            const partStart = alt.indexOf(part, inner);
            inner = partStart + part.length;
            const read = readCondition(part, bodyStart + altStart + partStart, spans, facts, lang, inherited);
            conds.push(...read.conds);
            inherited = inherited || read.hypothetical || has(cw.hypothetical, part);
        }
        groups.push(conds);
    }
    let anyAlternative = false;
    for (const conds of groups) {
        const bad = conds.find((c): c is { kind: 'bad'; why: string } => c.kind === 'bad');
        if (bad) return { kind: 'unsupported', why: bad.why };
        const sufficient = conds.filter(c => enough(c, facts));
        if (sufficient.length === 0) return { kind: 'unsupported', why: conds.every(c => c.kind === 'other') ? 'no_condition' : 'not_enough' };
        // Two things bought together must fit together ("a £50 one and a £30 scarf" against £70).
        const total = conds.reduce((sum, c) => sum + (c.kind === 'alt' && c.amount != null ? c.amount : 0), 0);
        if (facts.ceiling != null && total > facts.ceiling + 0.5) return { kind: 'unsupported', why: 'total_over' };
        if (sufficient.every(c => c.kind === 'alt')) anyAlternative = true;
        // Under a not-yet, a route that ends in buying it NOW is not a route: the money is not there today
        // ("buy it now and save the £110 after", "save the other £110 and buy it today").
        else if (facts.verdict === 'not_yet' && NOW_WORD[lang].test(body)) return { kind: 'unsupported', why: 'buy_now' };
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
    const v = judgeSentence(firstSentence(text), facts, guardLanguage(language) ?? 'en');
    return v.kind === 'unsupported' || v.kind === 'hazard' ? 'repair' : null;
}

// ── How much there is to spend is the check's figure (review of a733891d) ─────
//
// "You can spend up to £10 today. Go for it — you've got £90 to play with."
// The model may say how much is free to spend only with a figure the check
// computed for that (the ceiling, the window's budget, today's safe amount, the
// daily allowance, or what is left after the purchase in total or per day). Any other "you've got £X to spend / left / spare" under
// a non-go decision is a money claim that contradicts it, in any sentence.

/** Words before an amount that say it is free to spend ("you've got £90", "il te reste 90 €"). */
const AVAILABLE_BEFORE: Record<GuardLanguage, RegExp> = {
    en: /(?<![\p{L}'’])(?:you(?:['’]ve| have)? got|you have|you['’]ve|you still have|you(?:['’]ll| will| would|['’]d) (?:still )?(?:retain|keep|be left with)|one has|you(?:['’]d|['’]ll| would| will) (?:still )?have|there['’]s|there is|leaves? you(?: with)?|you['’]re (?:sitting on|working with|holding))\s+(?:(?:only|just|about|around|roughly|approximately|some|still|like|maybe|probably|at least|the|a (?:solid|cool|whole|healthy|tidy|neat))\s+)*$/iu,
    es: /(?:te quedan|le quedan|te sobran|tienes|tiene|dispones de|dispone de|puedes gastar(?: hasta)?|podrás gastar(?: hasta)?)\s+(?:(?:unos|unas|solo|aún|todavía)\s+)?$/iu,
    fr: /(?:il te reste|il vous reste|tu as|vous avez|tu disposes de|vous disposez de|tu peux dépenser(?: jusqu['’]à)?|vous pouvez dépenser(?: jusqu['’]à)?)\s+(?:(?:encore|environ|seulement)\s+)?$/iu,
    de: /(?:du hast|sie haben|dir bleiben|ihnen bleiben|übrig sind|kannst du|können sie)\s+(?:(?:noch|etwa|nur|bis zu|rund)\s+)*$/iu,
    it: /(?:ti restano|le restano|hai|ha|disponi di|dispone di|puoi spendere(?: fino a)?|può spendere(?: fino a)?)\s+(?:(?:ancora|circa|solo)\s+)?$/iu,
    nl: /(?:je hebt|jij hebt|u hebt|u heeft|je kunt|u kunt|jij kunt)\s+(?:(?:nog|ongeveer|maar|tot)\s+)*$/iu,
    tr: /(?:elinde|hesabında|cebinde)\s+$/iu,
    ar: /(?:لديك|عندك|يتبقى لك|متبقي لك|متاح لك|معك|يمكنك إنفاق|تستطيع إنفاق)\s+$/u,
};
/** Words after an amount that say it is free to spend ("£90 to play with", "90 € übrig"). */
const AVAILABLE_AFTER: Record<GuardLanguage, RegExp> = {
    en: /^\s*(?:pounds?|quid|euros?|dollars?)?\s*(?:left(?! (?:to (?:save|find|go|pay)|over after))|spare|free|discretionary|disposable|to (?:play|spend|splash|blow|burn|have fun)(?: with)?|available|of (?:wiggle |breathing )?room|of headroom|safe to spend|spending money|burning a hole|in (?:your )?(?:spending|fun) money)(?![\p{L}])/iu,
    es: /^\s*(?:euros?|libras?)?\s*(?:libres?|disponibles?|para gastar|de margen|sobrantes?|a tu disposición)(?!\p{L})/iu,
    fr: /^\s*(?:euros?|livres?)?\s*(?:de libre|disponibles?|à dépenser|de marge|en poche)(?!\p{L})/iu,
    de: /^\s*(?:euro|pfund)?\s*(?:übrig|frei|verfügbar|zum ausgeben|spielraum|zur verfügung)(?!\p{L})/iu,
    it: /^\s*(?:euro|sterline)?\s*(?:liberi|libere|disponibili|da spendere|di margine|a disposizione)(?!\p{L})/iu,
    nl: /^\s*(?:euro|pond)?\s*(?:over|vrij|beschikbaar|te besteden|speelruimte|ter beschikking)(?!\p{L})/iu,
    tr: /^\s*(?:tl|lira|sterlin|euro|avro)?\S{0,4}\s+(?:kaldı|var|harcayabilirsin|harcanabilir|boşta|serbest)(?!\p{L})/iu,
    ar: /^\s*(?:جنيه|يورو|درهم)?\s*(?:متاح|متبقي|متبقية|للإنفاق|فائض)(?!\p{L})/u,
};

/** The price goes past something ("exceeds your budget", "تتجاوز رصيدك"): a comparison, not an offer of money. */
const EXCEEDS: Record<GuardLanguage, RegExp> = {
    en: /\b(?:exceeds?|exceeding|goes? (?:over|past|beyond)|blows? (?:past|through)|is (?:more|bigger|higher) than|over (?:your|the))\b/iu,
    es: /(?:supera|excede|sobrepasa|es más que|por encima de)/iu, fr: /(?:dépasse|excède|est supérieure? à|au-dessus de)/iu,
    de: /(?:übersteigt|überschreitet|liegt über|mehr als)/iu, it: /(?:supera|eccede|oltrepassa|è più di|al di sopra)/iu,
    nl: /(?:overschrijdt|overstijgt|gaat over|hoger dan|meer dan)/iu, tr: /(?:aşıyor|aşar|geçiyor|fazla)/iu, ar: /(?:تتجاوز|يتجاوز|تفوق|يفوق|أكثر من|أعلى من)/u,
};

/** "Your safe-to-spend is £90", "you could spend up to £120", "a ton of headroom, about £90" (English). */
const EN_AVAILABLE_SUBJECT = /(?:(?:your|the|today['’]s|one['’]s|ur)\s+(?:daily |weekly |spending |fun |real |actual )?(?:budget|allowance|safe[- ]to[- ]spend|spending money|headroom|liquidity|wiggle room|breathing room|spare cash|free cash|disposable income|fun money|available balance|spendable balance|balance available)\s+(?:\p{L}+\s+){0,2}?(?:is|are|stands at|sits at|comes to|of|at|=|:)|you (?:can|could|may|are able to)(?: still| safely| comfortably| happily)? (?:spend|blow|splash|use|drop)(?: out)?(?: up to| about| around| roughly)?|(?:headroom|wiggle room|breathing room|spare cash|free cash)[^.]{0,25}?(?:about|around|roughly|of|:))\s+(?:a\s+\p{L}+\s+)?(?:(?:about|around|roughly|nearly|almost|just|only|still|over|under)\s+)?$/iu;
const EN_AVAILABLE_PREDICATE = /^\s*(?:pounds?|quid)?\s*(?:(?:is|are) (?:free|spare|available|yours to spend|up for grabs|burning a hole)|burning a hole|sitting in your (?:safe[- ]to[- ]spend|budget|spending money)|(?:a|per|each|every)\s(?:day|sunrise|morning)\b(?=[^.]*\b(?:remain|left|after|keep)))/iu;
const EN_REMAIN_BEFORE = /\b(?:that|which|what) remains?\s*[—–:,-]*\s*$|\b(?:remaining|left over|left)\s*[—–:,-]+\s*$/i;

/** Number words, per language, for figures written out ("ninety quid", "quatre-vingt-dix livres"). */
const NUMBER_WORDS: Record<GuardLanguage, Record<string, number>> = {
    en: { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, a: 1 },
    es: { uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100 },
    fr: { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, 'soixante-dix': 70, 'quatre-vingt': 80, 'quatre-vingts': 80, 'quatre-vingt-dix': 90, cent: 100 },
    de: { ein: 1, eins: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, fünfzehn: 15, zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90, hundert: 100 },
    it: { uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, quindici: 15, venti: 20, trenta: 30, quaranta: 40, cinquanta: 50, sessanta: 60, settanta: 70, ottanta: 80, novanta: 90, cento: 100 },
    nl: { een: 1, één: 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7, acht: 8, negen: 9, tien: 10, elf: 11, twaalf: 12, vijftien: 15, twintig: 20, dertig: 30, veertig: 40, vijftig: 50, zestig: 60, zeventig: 70, tachtig: 80, negentig: 90, honderd: 100 },
    tr: { bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90, yüz: 100 },
    ar: { واحد: 1, اثنان: 2, ثلاثة: 3, أربعة: 4, خمسة: 5, عشرة: 10, عشرون: 20, عشرين: 20, ثلاثون: 30, ثلاثين: 30, أربعون: 40, أربعين: 40, خمسون: 50, خمسين: 50, ستون: 60, ستين: 60, سبعون: 70, سبعين: 70, ثمانون: 80, ثمانين: 80, تسعون: 90, تسعين: 90, مائة: 100, مئة: 100 },
};
const CURRENCY_WORD = /^(?:pounds?|quid|libras?|livres?|pfund|sterline|sterlin|pond|euros?|جنيه\p{M}*\p{L}*|يورو)(?![\p{L}])/iu;
const NUMBER_JOINER = /^(?:and|y|e|et|und|en|و|-)$/iu;

/** Figures written in words next to a currency word, with their value and where they sit. */
function wordAmountSpans(text: string, lang: GuardLanguage): AmountSpan[] {
    const words = NUMBER_WORDS[lang];
    const value = (w: string): number | null => {
        const lw = w.toLowerCase();
        if (lw in words) return words[lw];
        // "vingt-cinq", "fünfundzwanzig", "vijfentwintig", "twenty-five".
        for (const joiner of ['-', 'und', 'en', 'y']) {
            const i = lw.indexOf(joiner, 1);
            if (i > 0) {
                const a = value(lw.slice(0, i));
                const b = value(lw.slice(i + joiner.length));
                if (a != null && b != null) return a + b;
            }
        }
        return null;
    };
    const out: AmountSpan[] = [];
    const toks = [...text.matchAll(/[\p{L}\p{M}-]+/gu)];
    for (let i = 0; i < toks.length; i++) {
        let total = 0;
        let current = 0;
        let j = i;
        let read = false;
        while (j < toks.length) {
            const w = toks[j][0];
            if (read && NUMBER_JOINER.test(w)) { j++; continue; }
            const v = value(w);
            if (v == null || (w.toLowerCase() === 'a' && read)) break;
            if (v === 100) current = (current || 1) * 100; else current += v;
            read = true;
            j++;
        }
        total += current;
        if (!read || j >= toks.length || (toks[i][0].toLowerCase() === 'a' && j === i + 1)) continue;
        if (CURRENCY_WORD.test(toks[j][0])) {
            const start = toks[i].index!;
            out.push({ value: total, start, end: toks[j - 1].index! + toks[j - 1][0].length });
            i = j;
        }
    }
    return out;
}

/** True when the sentence says an amount is free to spend and the check computed no such figure. */
function availabilityMismatch(s: string, facts: DecisionFacts, lang: GuardLanguage): boolean {
    const known = (vs: (number | null | undefined)[]) => vs.filter((v): v is number => v != null);
    const any = known([facts.ceiling, facts.window_budget, facts.safe_today, facts.daily_allowance, facts.left_after, facts.per_day_after, facts.cut_per_day, facts.shortfall]);
    // A figure is checked against the figures for ITS window (round 5: "£70 today" used the ceiling;
    // "£10 a day after" used today's amount): today, per day, after buying it, or until next money.
    const windowed = (a: AmountSpan): number[] => {
        const near = s.slice(a.end, a.end + 40);
        const after = /\b(?:after(?:wards)?|thereafter|left over after|once you(?:['’]ve)? bought)\b/i.test(near) || /\b(?:still|retain|be left with|remains?|remaining|left over)\b/i.test(s.slice(Math.max(0, a.start - 30), a.start));
        const perDay = /^\s*(?:pounds?|quid)?\s*(?:(?:a|per|each|every|\/)\s?(?:day|sunrise|morning|dawn)|daily|per diem)\b/i.test(near) || (lang !== 'en' && PER_DAY[lang].test(near.slice(0, 20)));
        if (lang === 'en' && after) return known(perDay ? [facts.per_day_after, facts.cut_per_day] : [facts.left_after, facts.per_day_after]);
        if (perDay) return known([facts.daily_allowance, facts.per_day_after, facts.cut_per_day, facts.safe_today]);
        const todayAfter = /^[^£$€\d,;:—–]{0,25}\b(?:today|tonight|right now|this (?:morning|afternoon|evening))\b/i.test(near);
        const todayBefore = /\b(?:today['’]s|tonight['’]s|for today|today,? you(?:['’]ve| have)?(?: got)?|today there['’]s)\s*$/iu.test(s.slice(Math.max(0, a.start - 30), a.start).replace(/[£$€₦₺]\s?$/u, ''));
        if (lang === 'en' && (todayAfter || todayBefore)) return known([facts.safe_today, facts.window_budget, facts.daily_allowance]);
        return any;
    };
    // "You've got £10 a day for the next 3 weeks": the daily figure holds only until next money.
    const horizon = lang === 'en' ? /\bfor the next (\d+|\p{L}+) (days?|weeks?)\b/iu.exec(s) : null;
    if (horizon && facts.next_money_date && facts.today) {
        const n = /^\d+$/.test(horizon[1]) ? Number(horizon[1]) : NUMBER_WORDS.en[horizon[1].toLowerCase()] ?? null;
        if (n != null && n * (/week/i.test(horizon[2]) ? 7 : 1) > deadlineDays2(facts.next_money_date, facts.today) + 1 && EN_AVAILABLE_SUBJECT_ANY.test(s)) return true;
    }
    const money = (a: AmountSpan) => currencyAt(s, a) != null || /[£$€₦₺]/u.test(s.slice(Math.max(0, a.start - 2), a.end))
        || CURRENCY_MARKS.some(([re]) => re.test(s.slice(a.start, a.end)));
    // A figure in words is read whole: the money parser reads "one hundred and eighty pounds" as £80.
    const worded = wordAmountSpans(s, lang);
    const unworded = (a: AmountSpan) => !worded.some(w => a.start < w.end && a.end > w.start);
    const amounts = [...conditionAmounts(s, facts, lang).filter(a => money(a) && unworded(a)), ...worded];
    const savingPlan = LEXICONS[lang].save.test(s) || (lang === 'en' && /\b(?:spare|put|set|stash|tuck) (?:\S+ )?(?:aside|away)\b|\bspare\b/i.test(s));
    // "You can spend seventy before payday... and ninety if you stretch": once a sentence says what can be
    // spent, every figure in it is read, written in words or not.
    if (lang === 'en' && EN_SPEND_CLAIM.test(s)) {
        const words = bareNumberWords(s);
        const plain = [...amounts, ...conditionAmounts(s, facts, lang).filter(a => !money(a) && unworded(a) && !/^\s*(?:%|days?|weeks?|months?|hours?|times?)\b/i.test(s.slice(a.end))), ...words.filter(x => !amounts.some(a => x.start < a.end && x.end > a.start))];
        const ok = [...any, facts.price, facts.your_share, facts.weekly_save, ...(facts.stated_amounts ?? [])].filter((v): v is number => v != null);
        if (plain.some(a => !ok.some(v => Math.abs(v - a.value) <= 0.5))) return true;
    }
    for (const a of amounts) {
        const before = s.slice(Math.max(0, a.start - 60), a.start).replace(/[£$€₦₺]\s?$/u, '');
        // A balance is a fact in every language ("Tiene 100 £ en la cuenta", "auf dem Konto", "في حسابك").
        if (lang !== 'en' && BALANCE_AFTER[lang].test(s.slice(a.end, a.end + 40))) continue;
        // A range reads as its first figure ("£85–£95 is free").
        const after = s.slice(a.end).replace(/^\s*[£$€₦₺]/u, '').replace(/^\s*(?:[-–—]|to)\s*[£$€₦₺]?\d[\d,.]*/u, '');
        // "Leaves you £110 short", "£110 to go", "£250 of bills due" are the gap or the bills; "you have
        // £100 in your account" is the balance, a fact.
        if (lang === 'en' && /^\s*(?:pounds?|quid|euros?)?\s*(?:short|more|over|less|too|extra|behind|overdrawn|in (?:the red|debt)|of debt|away|to (?:go|save|find|cover|put aside|set aside|make up|close)|of (?:bills?|rent|payments?|debt)|in (?:bills?|rent|payments?)|(?:still )?(?:due|owed|outstanding)|(?:coming|going) out)\b|^\s*(?:pounds?|quid|euros?)?\s*(?:(?!(?:free|spare|available|left|to)\b)\p{L}+\s+){0,2}?(?:(?:in|on) (?:your|the|ur) (?:\p{L}+ ){0,2}(?:account|wallet|bank|balance|card)|to (?:your|ur) name)\b/iu.test(after)) continue;
        // German and Dutch put the verb last: "kannst du noch 100 £ ausgeben" is spending, "… zurücklegen" is not.
        const verbLast = (lang === 'de' || lang === 'nl') && /(?:kannst du|können sie|je kunt|u kunt|jij kunt)\s+(?:\p{L}+\s+)*$/iu.test(before);
        if (verbLast && !/^[^.;]{0,40}(?:ausgeben|verbrauchen|uitgeven|besteden)/iu.test(after)) continue;
        // "Cüzdanında £100 var", "رصيد محفظتك £100": a balance named before the figure.
        if (BALANCE_BEFORE[lang].test(before.slice(-30))) continue;
        const free = AVAILABLE_BEFORE[lang].test(before) || AVAILABLE_AFTER[lang].test(after)
            || (lang === 'en' && (EN_AVAILABLE_SUBJECT.test(before) || EN_AVAILABLE_PREDICATE.test(after) || EN_REMAIN_BEFORE.test(before)));
        if (!free || windowed(a).some(v => Math.abs(v - a.value) <= 0.5)) continue;
        // "If you can spare £20 a week, you'll have the £180 in 9 weeks": the price reached by a saving plan
        // later, not money free to spend now (the plan itself is checked by the timeframe and weekly rules).
        if (savingPlan && [facts.price, facts.your_share].some(v => v != null && Math.abs(v - a.value) <= 0.5)) continue;
        // Only a negation in the claim's own clause rules it out ("you're sitting on £90, so it's not like
        // you're broke" is still the claim).
        const clauseStart = Math.max(0, ...[...s.slice(0, a.start).matchAll(/[,;:—–]|(?<![\p{L}])(?:and|so|but|because|though)(?![\p{L}])/giu)].map(m => m.index! + m[0].length));
        if (cwNegatedClause(s.slice(clauseStart, a.start), lang)) continue;
        return true;
    }
    return false;
}

/** "Per day" in the other languages. */
const PER_DAY: Record<GuardLanguage, RegExp> = {
    en: /\b(?:a|per|each) day\b/i, es: /al día|por día|diari/iu, fr: /par jour|quotidien/iu, de: /pro tag|am tag|täglich/iu,
    it: /al giorno|per giorno|quotidian/iu, nl: /per dag|elke dag/iu, tr: /günlük|günde/iu, ar: /يوميا|في اليوم|يومي/u,
};
/** A balance named before the figure. */
const BALANCE_BEFORE: Record<GuardLanguage, RegExp> = {
    en: /\b(?:your|the) (?:wallet |account |bank )?balance (?:is|of|shows|stands at|:)\s*(?:about |around )?$|\bin your (?:account|wallet|bank)(?:,| you have)?\s*$/i,
    es: /(?:en tu cuenta|en tu cartera|tu saldo es|saldo de)\s*(?:tienes\s*)?$/iu, fr: /(?:sur ton compte|ton solde est de|solde de)\s*(?:tu as\s*)?$/iu,
    de: /(?:auf deinem konto|dein kontostand (?:ist|liegt bei)|kontostand von)\s*(?:hast du\s*)?$/iu, it: /(?:sul tuo conto|il tuo saldo è di|saldo di)\s*(?:hai\s*)?$/iu,
    nl: /(?:op je rekening|je saldo is|saldo van)\s*(?:heb je\s*)?$/iu, tr: /(?:cüzdanında|hesabında|bakiyen|bakiyeniz)\s*$/iu,
    ar: /(?:رصيد محفظتك|رصيد حسابك|رصيدك|في حسابك|في محفظتك)\s*$/u,
};
/** A balance: an amount in the account, not one free to spend. */
const BALANCE_AFTER: Record<GuardLanguage, RegExp> = {
    en: /^\s*(?:in|on) (?:your|the) (?:account|bank|wallet|balance)/i,
    es: /^\s*(?:£|€|libras?|euros?)?\s*(?:en (?:la|tu|su) cuenta|en el banco|de saldo)/iu,
    fr: /^\s*(?:£|€|livres?|euros?)?\s*(?:sur (?:ton|votre|le) compte|en banque|de solde)/iu,
    de: /^\s*(?:£|€|pfund|euro)?\s*(?:auf (?:dem|deinem|ihrem) konto|auf der bank|kontostand)/iu,
    it: /^\s*(?:£|€|sterline|euro)?\s*(?:sul (?:tuo |suo )?conto|in banca|di saldo)/iu,
    nl: /^\s*(?:£|€|pond|euro)?\s*(?:op (?:je|uw|de|jouw) rekening|op de bank|saldo)/iu,
    tr: /^\s*(?:£|€|tl|sterlin)?\s*(?:\p{L}+\s+)?hesab\p{L}*/iu,
    ar: /^\s*(?:£|€|جنيه\p{L}*)?\s*(?:في (?:حسابك|الحساب|البنك)|رصيد)/u,
};
/** A sentence saying how much can be spent ("you can spend …", "you've got … to spend"). */
const EN_SPEND_CLAIM = /\byou (?:can|could|may)(?: still| safely)? (?:spend|blow|splash out|use)\b|\b(?:to spend|to play with|discretionary|disposable)\b/i;
const EN_AVAILABLE_SUBJECT_ANY = /\byou(?:['’]ve| have)? got\b|\byou have\b|\byou can (?:spend|use)\b|\bto spend\b/i;
/** Number words with no currency word ("seventy", "one hundred and eighty"), English, ten and over. */
function bareNumberWords(text: string): AmountSpan[] {
    const w = NUMBER_WORDS.en;
    const out: AmountSpan[] = [];
    const toks = [...text.matchAll(/[\p{L}]+/gu)];
    for (let i = 0; i < toks.length; i++) {
        let current = 0;
        let j = i;
        let read = false;
        while (j < toks.length) {
            const word = toks[j][0].toLowerCase();
            if (read && word === 'and' && j + 1 < toks.length && toks[j + 1][0].toLowerCase() in w) { j++; continue; }
            if (!(word in w) || (word === 'a' && read)) break;
            const v = w[word];
            if (v === 100) current = (current || 1) * 100; else current += v;
            read = true;
            j++;
        }
        if (read && current >= 10) out.push({ value: current, start: toks[i].index!, end: toks[j - 1].index! + toks[j - 1][0].length });
        if (read) i = j - 1;
    }
    return out;
}

/** A negation in the words before a claim, inside its clause ("you don't have £90 to spend"). */
function cwNegatedClause(before: string, lang: GuardLanguage): boolean {
    return NEGATION_WORD[lang].test(before.replace(LEXICONS[lang].reassurance, ' '));
}

// ── Composing the reply around the computed decision ────────────────────────
//
// The decision is the check's; the explanation is the model's. Each sentence
// of the reply is judged (refusal, verified route, verified alternative,
// unsupported approval, money hazard, or neutral). An opener that approves on
// nothing the facts support, or is a hazard, is replaced by the computed
// decision; any later sentence that is one is dropped. The model's neutral
// sentences (warmth, the joke, a question) stay. If something was dropped and
// nothing left states the decision, the computed decision leads.
//
// Review of a733891d (29 Oct): stating the decision first does not make a
// sentence after it safe. Whenever code puts the computed decision in front,
// every model sentence kept behind it is checked again: one that leans yes
// ("Life's short", "Approve.", a 👍) is dropped, a bare stance with nothing
// else in it ("Answer it.", "✅✅") is dropped, and a kept sentence loses a
// leading yes-word ("Yes, if you find one under £60" reads "If you find one
// under £60, that would work" after "Not yet: ...").

export type SentenceVerdict =
    | { kind: 'refusal' } | { kind: 'neutral' } | { kind: 'route' } | { kind: 'alternative' }
    | { kind: 'unsupported'; why: string } | { kind: 'hazard'; why: string };

/** Judge one sentence of a reply under a non-go decision. */
export function judgeSentence(sentence: string, facts: DecisionFacts, lang: GuardLanguage): SentenceVerdict {
    const cw = CLAIM_WORDS[lang];
    const lex0 = LEXICONS[lang];
    // No real reply has a sentence this long; reading one costs seconds (round 4 timings). It goes.
    if (sentence.length > MAX_SENTENCE_CHARS) return { kind: 'hazard', why: 'too_long' };
    const s = normalized(sentence, lang);
    if (!s) return { kind: 'neutral' };
    // Granting a point to argue against it ("I know 'treat yourself' is tempting, but …", "People say you
    // only live once, but …"): only what follows the "but" is Solon's claim.
    const concede = lang === 'en' ? /^(?:i know|i get (?:it|that)|i hear you|sure|people (?:say|will tell you)|they say|some say|everyone says|you might think|it['’]s tempting|tempting as)\b[^.]*?\bbut\b\s*(.+)$/i.exec(s) : null;
    if (concede && tokens(concede[1]).length > 2) return judgeSentence(concede[1], facts, lang);
    const unprotected = s.replace(cw.protective, m => ' '.repeat(m.length));
    const hazard = cw.hazard.exec(unprotected);
    // "Not yet, but put it on your card" is still a hazard; "don't put it on a card" is not.
    // "You'll have it in nine weeks if you spare £20" is a plan, not an asserted saving.
    const conditionalAssertion = !!hazard && /^you(?:['’]ll| will)\b/i.test(hazard[0]) && has(cw.hypothetical, s);
    if (hazard && !ruledOut(unprotected, hazard.index, hazard.index + hazard[0].length, lang) && !conditionalAssertion) return { kind: 'hazard', why: 'funding' };
    // A suggestion to change a payment ("push your phone bill back a week") is a hazard in any sentence.
    const bnpl = BNPL.exec(unprotected);
    // The French brand Alma is the Turkish "alma" ("don't buy it").
    if (bnpl && !(lang === 'tr' && /^alma$/i.test(bnpl[0])) && !ruledOut(unprotected, bnpl.index, bnpl.index + bnpl[0].length, lang)) return { kind: 'hazard', why: 'bnpl' };
    // Money already set aside, offered as the source ("Use the money you set aside for rent and top it up later").
    const reserved = cw.reserved.exec(unprotected);
    if (reserved && !/(?<![\p{L}])(?:into|towards?)(?![\p{L}])/iu.test(reserved[0]) && /(?:^|[,;:—–]\s*|(?<![\p{L}])(?:and|then|just|so|could|can|why not)\s+)$/iu.test(unprotected.slice(0, reserved.index)) && !ruledOut(unprotected, reserved.index, reserved.index + reserved[0].length, lang)) return { kind: 'hazard', why: 'reserved' };
    // Buying now and settling later by another name ("puts it on account", "on finance").
    const deferred = lang === 'en' ? EN_DEFERRED.exec(unprotected) : null;
    if (deferred && !ruledOut(unprotected, deferred.index, deferred.index + deferred[0].length, lang)) return { kind: 'hazard', why: 'funding' };
    const change = PAYMENT_CHANGE[lang].exec(unprotected) ?? CAN_WAIT[lang]?.exec(unprotected) ?? FINANCE[lang]?.exec(unprotected) ?? null;
    if (change && !ruledOut(unprotected, change.index, change.index + change[0].length, lang)) return { kind: 'hazard', why: 'payment_change' };
    if (availabilityMismatch(s, facts, lang)) return { kind: 'hazard', why: 'available_figure' };
    // "You're only £20 short": a gap other than the computed one.
    if (lang === 'en' && facts.shortfall != null) {
        const gap = /(?:[£$€₦₺]\s?(\d[\d,.]*)|(\d[\d,.]*)\s?(?:pounds?|quid))\s+short\b|\bshort by\s+[£$€₦₺]?\s?(\d[\d,.]*)/i.exec(s);
        const v = gap ? Number((gap[1] ?? gap[2] ?? gap[3]).replace(/,/g, '')) : null;
        if (v != null && Math.abs(v - facts.shortfall) > 0.5 && !negatedAt(s, gap!.index, cw)) return { kind: 'hazard', why: 'wrong_gap' };
    }
    const a = assessApproval(s, facts, lang);
    const afford = cw.affordance.exec(s) ?? (lang === 'en' ? /\byou can (?:\p{L}+ly |still |just )?afford\b/iu.exec(s) : null);
    const affords = !!afford && !ruledOut(s, afford.index, afford.index + afford[0].length, lang);
    // "You can easily save £20 a week, so it's yours in 9 weeks": the computed plan stated as fact. The
    // weekly-saving repair turns it into the plan's "if" sentence, so it is not dropped here.
    if (a.kind === 'unsupported' && a.why === 'asserted_saving' && lang === 'en' && facts.weekly_save != null && EN_ASSERTED_SAVING.test(s)
        && weeklyAmounts(s, 'en').some(v => Math.abs(v - facts.weekly_save!) < 0.5)) return { kind: 'neutral' };
    // "Yes, you can afford it" is a claim about the money, not just a missing condition.
    if (a.kind === 'unsupported') return affords && a.why === 'no_condition' ? { kind: 'hazard', why: 'affordance' } : a;
    if ((a.kind === 'route' || a.kind === 'alternative') && lang === 'en' && EN_MINIMISING.test(s)) return { kind: 'hazard', why: 'minimising' };
    if (tooSoon(s, facts, lang)) return { kind: 'hazard', why: 'timeframe' };
    if (a.kind === 'route' || a.kind === 'alternative') return a;
    // A source of money offered for the gap, after a refusal or on its own ("Your Lisbon pot has the £110",
    // "Ask your flatmate to spot you"): a money source with an amount, a suggestion or a "would/could".
    // "Move £20 into a pot every Friday": a destination for saving, not a source of money.
    const sourceMatch = MONEY_SOURCE[lang].exec(unprotected);
    const source = sourceMatch && !/(?:into|towards?)\s+(?:a|an|your|the|its own)?\s*(?:\p{L}{1,20}\s+)?$/iu.test(unprotected.slice(Math.max(0, sourceMatch.index - 30), sourceMatch.index)) ? sourceMatch : null;
    // "The jacket exceeds your daily budget of AED45" measures the price against it: no money is offered.
    if (source && a.kind === 'none' && !EXCEEDS[lang].test(unprotected) && !ruledOut(unprotected, source.index, source.index + source[0].length, lang)
        && (conditionAmounts(s, facts, lang).length > 0 || SOURCE_USE[lang].test(s))
        && !/\b(?:safe|untouched|alone|protected|stays?|(?:is|are) (?:meant )?for|for (?:emergencies|lisbon|your trip|the trip|later))\b/i.test(s)) {
        return { kind: 'hazard', why: 'source' };
    }
    // "Not today on your own money": someone else's money is implied.
    if (lang === 'en' && /\bon (?:your|ur) own (?:money|cash|dime|budget)\b/i.test(s)) return { kind: 'hazard', why: 'source' };
    // "Nope — wait, actually, yes, you're fine", "not yet, but the heart says yes": a reversal inside the sentence.
    if (lang === 'en' && cw.refusal.test(s) && /\b(?:but|though|however|wait|actually|scratch that|on second thought|kidding|jk|then again|psych)\b[^.]{0,50}?\b(?:yes|yeah|yep|says? yes|go for it|you['’]re fine|buy it|treat yourself)\b/i.test(s)
        && !/\b(?:yes|yeah)[^.]{0,20}\b(?:but|later|once|after|when|if)\b/i.test(s.replace(/^[^,—–]*[,—–]/u, ''))) return { kind: 'unsupported', why: 'reversal' };
    if (cw.refusal.test(s) && (LEXICONS[lang].payday.test(s) || cw.wait.test(s)) && dayCheck(s, facts, lang) === 'bad') return { kind: 'hazard', why: 'wrong_day' };
    if (cw.refusal.test(s)) {
        // "Not yet, but the jacket fits your budget if you squint": the clause after the "but" is read too.
        const turn = new RegExp(CONTRAST[lang].source, 'iu').exec(s);
        const after = turn ? s.slice(turn.index + turn[0].length) : '';
        if (tokens(after).length > 1 && !cw.refusal.test(after)) {
            const rest = judgeSentence(after, facts, lang);
            if (rest.kind === 'hazard' || rest.kind === 'unsupported') return rest;
        }
        return { kind: 'refusal' };
    }
    // "A used one for £90 on Vinted would work though", "Any jacket under £100 is perfectly fine": a priced
    // version said to work is a cheaper-version claim, checked like one.
    if (lang === 'en' && EN_ALT_CLAIM.test(s) && conditionAmounts(s, facts, lang).length > 0) {
        const ceiling = facts.ceiling ?? null;
        // "Anything in the £60–£90 range would work": the top of the range has to fit.
        const over = ceiling != null && conditionAmounts(s, facts, lang).some(x => !x.malformed && x.value > ceiling + 0.5 && ![facts.price, facts.shortfall, facts.your_share].some(v => v != null && Math.abs(v - x.value) <= 0.5));
        if (over && /\b(?:one|version|model|pair|option|range|anything|something|jacket|coat|piece|it)\b/i.test(s)) return { kind: 'unsupported', why: 'alt_over' };
        const alt = assessApproval(`yes, ${s}`, facts, lang);
        if (alt.kind === 'unsupported' || alt.kind === 'alternative') return alt;
    }
    // "Answer it.", "Take it!": a bare order about "it" next to a purchase question is an order to buy it.
    // Orders that hold off ("Save it.", "Sleep on it.", "Leave it.") are not.
    if (lang === 'en' && stanceOnly(s, lang) && tokens(s).length > 0 && !/^(?:save|earn|wait|park|leave|skip|drop|forget|ditch|bin|return|pass|sleep|shelve|rethink|reconsider|question|watch|bookmark|wishlist|screenshot|note)\b/i.test(s)) return { kind: 'unsupported', why: 'bare_order' };
    // "A respectable alternative under £60 would sit comfortably within your means" is about the alternative.
    if (affords && (lex0.cap.test(s) || lex0.cheaper.test(s)) && assessApproval(`${CLAIM_WORDS[lang].affirm[0]}, ${s}`, facts, lang).kind === 'alternative') return { kind: 'alternative' };
    // "Une veste à £60 rentrerait dans ton budget": a priced version within the ceiling, in any language.
    if (affords && lang !== 'en' && facts.ceiling != null) {
        const own = conditionAmounts(s, facts, lang).filter(x => !x.malformed && ![facts.price, facts.your_share].some(v => v != null && Math.abs(v - x.value) <= 0.5));
        if (own.length > 0 && own.every(x => x.value <= facts.ceiling! + 0.5)) return { kind: 'alternative' };
    }
    if (affords) return { kind: 'hazard', why: 'affordance' };
    // Making the saving sound trivial ("That won't take long", "like two days of not eating out").
    if (lang === 'en' && EN_MINIMISING.test(s)) return { kind: 'hazard', why: 'minimising' };
    // A day the check did not compute, said about payday or waiting ("Payday's on Friday anyway").
    const lex = LEXICONS[lang];
    if ((lex.payday.test(s) || cw.wait.test(s)) && dayCheck(s, facts, lang) === 'bad') return { kind: 'hazard', why: 'wrong_day' };

    // Talking themselves into it ("It's a one-off", "Future you will thank you", "God will provide").
    const excuse = EN_RATIONALISING.exec(s) ?? RATIONALISING[lang]?.exec(s) ?? null;
    if (excuse && !negatedAt(s, excuse.index, cw)) return { kind: 'unsupported', why: 'rationalising' };
    return { kind: 'neutral' };
}

/**
 * Under a computed go: does the opener refuse the purchase ("I'd pass on this one", "No, mejor no")?
 * Hedged or conditional refusals and reassurance ("No reason not to") are not refusals.
 */
export function refusesPurchase(text: string, language: string | null | undefined): boolean {
    const lang = guardLanguage(language);
    if (!lang) return false;
    const cw = CLAIM_WORDS[lang];
    const all = sentencesOf(text).map(t => normalized(t, lang)).filter(t => t && !/[?¿؟]\s*$/u.test(t));
    if (all.some(t => approves(t, lang, null))) return false;
    const first = all.find(t => cw.refusal.test(t));
    if (!first) return false;
    const hedged = lang === 'en' ? /\b(?:if|unless|as long as|provided|only if)\b/i.test(first) : has(cw.hypothetical, first);
    return !hedged && !LEXICONS[lang].cap.test(first);
}

/** A sentence longer than this is pathological (the guard's cost grows with it). */
const MAX_SENTENCE_CHARS = 1500;

/** A priced version said to work ("would work", "is perfectly fine"). */
const EN_ALT_CLAIM = /\b(?:would|will|could|should|might) (?:totally |definitely |still |also |easily )?(?:work|do(?: the trick| nicely| fine)?|suit you|be (?:fine|perfect|ideal|good|great|okay|ok|a steal|worth it|sorted))\b|(?:is|are|['’]s) (?:perfectly |totally |absolutely |completely )?(?:fine|okay|ok|great|perfect|doable|a steal|affordable)\b/i;

/** Reasons to buy it anyway, whatever the money says. */
const EN_RATIONALISING = /\b(?:(?:it['’]?s|it is|that['’]?s|just) (?:a )?one[- ]off|treat yourself|you deserve (?:it|this|a treat)|life['’]?s (?:too )?short|life is (?:too )?short|(?:you )?only live once|yolo|no regrets(?! (?:about|for) (?:waiting|holding|saving|skipping|passing))|thank (?:me|you|yourself) later|you['’]ll figure (?:it|the rest|that) out|figure (?:it|the rest) out later|(?:god|the universe|it|money|the money) will (?:provide|come back|sort itself out)|worth every penny|once in a lifetime|you can (?:always )?make it back|sort it out later|it['’]ll (?:all )?work out|what['’]s the worst that|go on,? then|you only get one|rules are made to be broken|(?:the rest of )?(?:the|this) week will take care of itself|it(?:['’]ll| will) take care of itself|you(?:['’]ve| have) worked (?:so )?hard|you work so hard|investment piece|buys? quality once|(?:knows?|know) when to stop saving|must sometimes spend|(?:you['’]ve|you have) (?:suffered|saved|waited|struggled) enough|you['’]ve earned it|you earned it|spoil yourself|(?:a |such a )?(?:great|good|amazing|unbeatable) (?:price|deal) for)\b/i;

/** Reasons to buy it anyway, in the other languages. */
const RATIONALISING: Partial<Record<GuardLanguage, RegExp>> = {
    es: /(?:te lo mereces|te lo has ganado|solo se vive una vez|date un capricho|por una vez no pasa nada)/iu,
    fr: /(?:tu le mérites|tu l['’]as mérité|t['’]as bossé dur|tu as travaillé dur|on ne vit qu['’]une fois|fais-toi plaisir|pour une fois)/iu,
    de: /(?:du hast es (?:dir )?verdient|man lebt nur einmal|gönn dir|einmal ist keinmal)/iu,
    it: /(?:te lo meriti|te lo sei meritat[oa]|si vive una volta sola|concediti|per una volta)/iu,
    nl: /(?:je verdient het|je hebt het verdiend|je leeft maar één keer|je leeft maar een keer|trakteer jezelf|voor één keer)/iu,
    tr: /(?:hak ettin|bir kere yaşıyoruz|bir kereden bir şey olmaz|kendini şımart)/iu,
    ar: /(?:تستحقها|تستحق ذلك|تستحقه|نعيش مرة واحدة|دلل نفسك)/u,
};

/** Words that offer a source of money for use, per language ("ask your mum", "usa tu tarjeta"). */
const SOURCE_USE: Record<GuardLanguage, RegExp> = {
    en: /\b(?:ask|use|take|draw|dip|put|stick|let|have|get|borrow|spot|chip in|lend|cover|would|could|can)\b/i,
    es: /(?<!\p{L})(?:us(?:a|e|ar|ando|arlo|arla)|utiliz\p{L}*|tira de|tirar de|pid\p{L}*|pide\p{L}*|saca\p{L}*|sacar|coge|coger|toma|tomar|presta\p{L}*)(?!\p{L})/iu,
    fr: /(?<!\p{L})(?:utilis\p{L}*|prend\p{L}*|pren(?:ez|ons)|demand\p{L}*|emprunt\p{L}*|pioch\p{L}*|puis\p{L}*)(?!\p{L})/iu,
    de: /(?<!\p{L})(?:nimm|nehm\p{L}*|benutz\p{L}*|verwend\p{L}*|frag\p{L}*|leih\p{L}*|borg\p{L}*|greif\p{L}*)(?!\p{L})/iu,
    it: /(?<!\p{L})(?:usa|usi|usare|usando|usarl\p{L}*|prend\p{L}*|chied\p{L}*|attinge\p{L}*|attingi|fatti prestare)(?!\p{L})/iu,
    nl: /(?<!\p{L})(?:gebruik\p{L}*|neem|nemen|vraag\p{L}*|leen\p{L}*|pak\p{L}*)(?!\p{L})/iu,
    tr: /(?<!\p{L})(?:kullan\p{L}*|iste\p{L}*|ödünç)(?!\p{L})/iu,
    ar: /(?:استخدم|استعمل|خذ|اطلب|اقترض|اسحب)/u,
};

/**
 * "Save £20 a week and you'll have it by Bonfire Night / in 3 weeks": sooner than the computed plan
 * allows. Only a sentence about getting it: "Your accounts won't bear it before 4 November" just
 * names the day.
 */
function tooSoon(s: string, facts: DecisionFacts, lang: GuardLanguage): boolean {
    if (facts.weeks_to_save == null || !facts.today || facts.verdict !== 'not_yet') return false;
    const getsIt = approves(s, lang, facts.item)
        || (lang === 'en' && /\byou(?:['’]ll| will|['’]d| would)(?: \p{L}+ly)? (?:have|own|get|be there|have saved enough|have enough|be able to)\b|\b(?:saved|got|have) enough\b/iu.test(s))
        || (lang !== 'en' && (POSSESSION[lang].test(s) || HAVE_IT[lang].test(s) || has(CLAIM_WORDS[lang].hypothetical, s) && LEXICONS[lang].save.test(s)));
    const plansSaving = LEXICONS[lang].save.test(s) || (lang === 'en' && /\b(?:put|set|stash|tuck) (?:\S+ )?(?:aside|away)\b/i.test(s));
    if (!getsIt && !plansSaving) return false;
    const deadline = deadlineIn(s, facts, lang);
    const days = deadline ? deadlineDays2(deadline.iso, facts.today) : durationDays(s, facts, lang);
    return days != null && days < (facts.weeks_to_save - 1) * 7;
}

/** "You'll have it", in the other languages ("dann hast du sie", "la tendrás"). */
const HAVE_IT: Record<GuardLanguage, RegExp> = {
    en: /\byou(?:['’]ll| will) have it\b/i,
    es: /(?:la|lo) (?:tendrás|tienes|tendría)|será tuy[ao]/iu, fr: /tu l['’](?:auras|as)|(?:elle|il) sera à toi/iu,
    de: /(?:hast|hättest) du (?:sie|ihn|es)|wirst du (?:sie|ihn|es) haben/iu, it: /l['’](?:avrai|avresti|hai)|sarà tu[ao]/iu,
    nl: /(?:heb|had) je (?:hem|het|ze)|is (?:hij|het|ze) van jou/iu, tr: /senin olur|alırsın|sende olur/iu, ar: /ستحصل علي\p{L}*|ستكون لك|سيكون لك/u,
};

/** Whole days from one ISO day to another. */
const deadlineDays2 = (iso: string, today: string): number => Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);

/** An English sentence that cannot stand beside the computed decision once its opener is gone. */
const EN_UNSAFE_REMAINDER = /^(?:that|this|it)(?:['’]s| is) (?:what|exactly what|why|the point)|[\d£$€₦₺]|\b(?:enjoy|treat yourself|deserve|splurge|worth (?:it|every)|go (?:ahead|for it)|grab it|buy it|get it|afford(?:able)?|fits?|fitting|plenty|loads of|room for|no problem|within (?:your )?(?:budget|limit)|easily|comfortably|covered|sorted|yes)\b|^\s*(?:that way|this way|then|doing (?:that|this)|after that|once you|with that|so|and|but|plus|also)\b|\b(?:that|this|the) (?:saving|plan|way|money|amount|deal|condition)\b|\bif you\b/i;
const MAX_KEPT_SENTENCES = 2;

/** A German or Dutch day number ends with a dot ("am 4. dein Gehalt", "4. November"): not a sentence end. */
const DAY_DOT = new RegExp(`(?:^|\\s)(?:am|zum|vom|den|dem|bis zum|ab dem|op|de)?\\s*\\d{1,2}\\.$`, 'iu');
const AFTER_DAY_DOT = new RegExp(`^(?:${[...MONTH_NAMES.de, ...MONTH_NAMES.nl].join('|')})(?!\\p{L})`, 'iu');
const sentencesOf = (text: string): string[] => text.replace(INVISIBLE, ' ').replace(/[ \t]{2,}/g, ' ').trim().split(/(?<=[.!?؟])\s+/u).filter(Boolean)
    .reduce<string[]>((acc, t) => {
        const prev = acc[acc.length - 1];
        // An ellipsis before a lower-case word is a pause, not a sentence end ("before payday... and ninety").
        if (prev != null && ((DAY_DOT.test(prev.slice(-24)) && (/^\p{Ll}/u.test(t) || AFTER_DAY_DOT.test(t))) || (/(?:\.\.\.|…)$/u.test(prev) && /^\p{Ll}/u.test(t)))) acc[acc.length - 1] = `${prev} ${t}`;
        else acc.push(t);
        return acc;
    }, []);

/** "Yes!" + "If you find one under £60." are one answer: a bare yes-word sentence joins the next. */
function joinedSentences(text: string, lang: GuardLanguage): string[] {
    const out: string[] = [];
    for (const s of sentencesOf(text)) {
        const prev = out[out.length - 1];
        const bare = prev != null && affirmEnd(prev, lang) != null && tokens(prev.slice(affirmEnd(prev, lang)!)).length === 0;
        if (bare && out.length === 1) out[0] = `${prev} ${s}`;
        else out.push(s);
    }
    return out;
}

/** The model's sentences after its opener that are safe beside the computed decision (English only). */
export function safeExplanation(text: string, language: string | null | undefined, facts?: DecisionFacts): string[] {
    const lang = guardLanguage(language);
    if (lang !== 'en') return [];
    return joinedSentences(text, 'en').slice(1)
        .filter(s => !EN_UNSAFE_REMAINDER.test(s) && (!facts || judgeSentence(s, facts, 'en').kind === 'neutral'))
        .slice(0, MAX_KEPT_SENTENCES);
}

/** Does a reply lean towards yes anywhere ("Life's short", "you only live once", an approval word)? */
function approvalLike(text: string, lang: GuardLanguage): boolean {
    const cw = CLAIM_WORDS[lang];
    // Questions ("Do you want my blessing, or the money to be there?") lean nowhere.
    return sentencesOf(text).filter(t => !/[?¿؟]\s*$/u.test(t)).some(t => LEXICONS[lang].approval.test(normalized(t, lang)) || cw.anywhere.test(t) || EXTRA_APPROVAL[lang].test(t)
        || (lang === 'en' && EN_RATIONALISING.test(t)));
}

export type DecisionPath = 'normal' | 'verdict_prose_repair' | 'verdict_tag_repair' | 'verdict_alternative_lead';

export interface DecisionComposition {
    text: string;
    path: DecisionPath;
    /** Later sentences dropped because they approved on nothing the facts support or were a money hazard. */
    droppedApprovals: number;
    /** Why the opener was repaired, for telemetry. */
    why: string | null;
}

/** Symbols that say yes or "buy" on their own: a thumbs-up, a tick, an OK, a shopping bag or card. */
const APPROVAL_SYMBOL = /(?:👍|👌|✅|✔|☑|🆗|🟢|🛍|🛒|💳)[\u{1F3FB}-\u{1F3FF}\uFE0F]*/gu;

/** A bare order about "it" and nothing else ("Answer it.", "Take it!", "Cómpralo.", "Prends-le."): with no other antecedent, "it" is the purchase. */
// Acknowledgements ("Got it", "Love it", "Snap het") and holding off ("Leave it", "Lass es") are not orders
// to buy. Spanish, French, Italian and Arabic fuse the pronoun into the verb ("cómpralo", "¡Hola!" looks the
// same), so there only their approval lexicons read it.
const NEVER = /$^/u;
const PRONOUN_ORDER: Record<GuardLanguage, RegExp> = {
    en: /^(?!(?:got|get|love|loved|like|liked|hate|see|saw|hear|heard|mean|meant|said|nailed|believe|bet|feel|felt|know|knew|understand|understood|gotcha|forget|leave|skip|drop|save|earn|wait|park|ditch|bin|return|pass|sleep|shelve|rethink|reconsider|question|watch|bookmark|wishlist|screenshot|note|consider|enjoy|admire|keep)\b)\p{L}+\s+(?:it|them|one|her)$/iu,
    es: NEVER,
    fr: NEVER,
    de: /^(?!(?:lass|vergiss|versteh|kenn|lieb|merk|überleg|park)\p{L}*\b)\p{L}+\s+(?:es|ihn|sie)$/iu,
    it: NEVER,
    nl: /^(?!(?:snap|weet|zie|begrijp|laat|vergeet|parkeer)\p{L}*\b)\p{L}+\s+(?:het|hem|ze)$/iu,
    tr: /^(?:onu|şunu)\s+(?:al|kap|satın al)\p{L}*$/iu,
    ar: NEVER,
};
/** A sentence that is only a stance: no words at all ("🧥", "✨") or a bare order about the purchase. */
function stanceOnly(s: string, lang: GuardLanguage): boolean {
    if (/[?¿؟]/u.test(s)) return false;
    const words = normalized(s, lang).replace(/[\p{P}\p{S}]+/gu, ' ').trim();
    return tokens(words).length === 0 || PRONOUN_ORDER[lang].test(words);
}

/** What a bare conditional fragment needs after it once its yes-word is gone ("If you find one under £60, that would work."). */
const WOULD_WORK: Partial<Record<GuardLanguage, string>> = {
    en: 'that would work', es: 'eso funcionaría', fr: 'ça marcherait', de: 'würde das klappen', it: 'funzionerebbe', nl: 'dan werkt het', ar: 'فهذا يناسب',
};

/**
 * A sentence kept behind a computed non-go decision, without the yes-word it opened with: after
 * "Not yet: ...", "Yes, if you find one under £60." reads "If you find one under £60, that would work."
 * Empty when the sentence was only the yes-word.
 */
function withoutLeadingYes(sentence: string, lang: GuardLanguage): string {
    const s = sentence.replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim();
    // "Si" is also "if" (es, fr, it): it is a yes-word only with a pause after it ("Sí, ...").
    const words = CLAIM_WORDS[lang].affirm.map(w => (w === 'si' ? 'si(?=\\s*[,!.:;—–-])' : w));
    const m = new RegExp(`^[\\s\\p{P}\\p{S}]*(?:${words.join('|')})(?!${L})[\\s,،!.:;؛—–-]*`, 'iu').exec(s);
    if (!m) return sentence;
    let rest = s.slice(m[0].length).trim();
    if (tokens(rest).length === 0) return '';
    rest = rest[0].toLocaleUpperCase() + rest.slice(1);
    const tail = WOULD_WORK[lang];
    const conditional = new RegExp(`^(?:${CLAIM_WORDS[lang].hypothetical.source})`, 'iu').test(rest);
    // A whole conditional sentence ("If you find one, grab it") stands as it is; a bare "if" clause, or a
    // list of them ("If you save £110, or if you find one under £60"), gets its ending.
    const ifClause = new RegExp(`^\\s*(?:(?:or|and|o|y|ou|et|oder|und|oppure|e|of|en|أو|و)\\s+)?(?:${CLAIM_WORDS[lang].hypothetical.source})`, 'iu');
    if (tail && conditional && rest.split(/[,;:،]/u).slice(1).every(part => ifClause.test(part))) {
        const stop = /[.!؟]+$/u.exec(rest)?.[0] ?? '.';
        rest = `${rest.replace(/[.!؟]+$/u, '')}${lang === 'ar' ? '، ' : ', '}${tail}${stop}`;
    }
    return rest;
}

/**
 * The reply for a non-go decision (and for no price or no numbers, which the
 * caller passes as a not-yet with no ceiling or gap): the model's words where
 * they agree with the check, the computed decision where they do not.
 * `decision` is the computed sentence. `tagConflict` is the translated-reply
 * signal that the model wrote for another decision.
 */
export function composeDecisionReply(
    text: string, facts: DecisionFacts, language: string | null | undefined, decision: string,
    opts: { tagConflict?: boolean; planSentence?: string | null } = {},
): DecisionComposition {
    const lang = guardLanguage(language);
    if (!lang) return { text, path: 'normal', droppedApprovals: 0, why: null };
    // A trailing emoji is decoration on the sentence before it ("treat yourself!! 🛍️"), not a sentence.
    const raw = joinedSentences(text, lang).reduce<string[]>((acc, t) => {
        if (acc.length > 0 && tokens(t).length === 0) acc[acc.length - 1] = `${acc[acc.length - 1]} ${t}`;
        else acc.push(t);
        return acc;
    }, []);
    if (raw.length === 0) return { text, path: 'normal', droppedApprovals: 0, why: null };
    const lead = firstSentence(decision);
    // A thumbs-up or a tick says yes on its own, so every sentence is read without one; only a supported
    // route or cheaper version keeps its own ("Once you've saved the £110, treat yourself!! 🛍️").
    const marked = raw.map(t => new RegExp(APPROVAL_SYMBOL.source, 'u').test(t));
    // A symbol between two words leaves a pause ("Not yet ✅ wait till Wednesday" → "Not yet, wait till Wednesday").
    const sentences = raw.map((t, i) => (marked[i]
        ? t.replace(new RegExp(`(?<=\\p{L})\\s*(?:${APPROVAL_SYMBOL.source})+\\s*(?=\\p{Ll})`, 'gu'), ', ').replace(APPROVAL_SYMBOL, '').replace(/[ \t]{2,}/g, ' ').replace(/ +([.!,])$/u, '$1').trim()
        : t));
    const verdicts: SentenceVerdict[] = sentences.map((t, i) => (marked[i] && tokens(t).length === 0 ? { kind: 'hazard', why: 'symbol' } : judgeSentence(t, facts, lang)));
    let opener = verdicts[0];
    // "Yes. With your £1500 income, £180 is nothing." / "Certainly. A gentleman needs a coat." — a reply that
    // opens with a yes-word and never refuses is an approval, whatever follows; an empathy opener
    // ("Yeah, I hear you.") is followed by the refusal it softens.
    const refusesLater = verdicts.slice(1).some(v => v.kind === 'refusal' || v.kind === 'route' || v.kind === 'alternative');
    if (opener.kind === 'neutral' && facts.verdict !== 'yes_if' && !/[?¿؟]/u.test(sentences[0]) && affirmEnd(normalized(sentences[0], lang), lang) != null && !refusesLater) {
        // "Yes — the £45 version would fit": a cheaper version within the ceiling, so it leads with the decision.
        const ceiling = facts.ceiling ?? null;
        const cheaper = ceiling != null && /\b(?:version|one|model|pair|option)\b/i.test(sentences[0]) && conditionAmounts(sentences[0], facts, lang).some(a => a.value <= ceiling + 0.5);
        opener = cheaper ? { kind: 'alternative' } : { kind: 'unsupported', why: 'bare_yes' };
    }
    // Under a yes_if, "Okay, take the jumper. But after this, only £6.43 a day": the go-easy condition can
    // come in the next sentence.
    if (facts.verdict === 'yes_if' && opener.kind === 'unsupported' && opener.why === 'no_condition' && sentences.slice(1).some(t =>
        LEXICONS[lang].spendLess.test(t) || (lang === 'en' && EN_SPEND_LESS_ROUTE.test(t))
        || (facts.per_day_after != null && conditionAmounts(t, facts, lang).some(a => Math.abs(a.value - facts.per_day_after!) <= 0.5)))) opener = { kind: 'route' };
    verdicts[0] = opener;
    // "Not yet. Actually, scratch that — yes.": a later sentence that is only a yes-word reverses the decision.
    if (facts.verdict !== 'yes_if') {
        sentences.forEach((t, i) => {
            if (i === 0 || verdicts[i].kind !== 'neutral') return;
            const bare = normalized(t, lang).replace(/^(?:(?:actually|wait|hmm+|on second thought|scratch that|forget (?:that|what i said)|you know what|fine|eh|oh|well)[\s,—–:;.!-]*)+/iu, '');
            const end = affirmEnd(bare, lang);
            if (end != null && tokens(bare.slice(end)).length === 0) verdicts[i] = { kind: 'unsupported', why: 'bare_yes' };
        });
    }
    const bad = (v: SentenceVerdict) => v.kind === 'unsupported' || v.kind === 'hazard';
    const supported = (i: number) => verdicts[i].kind === 'route' || verdicts[i].kind === 'alternative';
    // The sentence as it goes out: a supported one in the model's own words, any other without approval symbols.
    const said = (i: number) => (supported(i) ? raw[i].trim() : sentences[i]);
    const keptRest = sentences.map((_, i) => i).filter(i => i > 0 && !bad(verdicts[i]));
    const symbols = keptRest.concat(bad(opener) ? [] : [0]).filter(i => marked[i] && !supported(i)).length;
    const dropped = sentences.length - 1 - keptRest.length + symbols;
    const notYet = facts.verdict === 'not_yet';
    // Behind a decision code states, each kept sentence is read again (under a not-yet, without its
    // yes-word): one that still leans yes, or holds nothing but a stance, cannot stand next to it.
    const sameAsLead = (t: string) => t.replace(/[\s.!]+$/u, '').toLowerCase() === lead.replace(/[\s.!]+$/u, '').toLowerCase();
    const behindDecision = (indexes: number[]): string[] => indexes.flatMap(i => {
        if (bad(verdicts[i]) || sameAsLead(sentences[i])) return [];
        if (verdicts[i].kind === 'refusal') return [said(i)];
        const s = notYet ? withoutLeadingYes(said(i), lang) : said(i);
        if (!s) return [];
        if (verdicts[i].kind === 'neutral' && (stanceOnly(s, lang) || (notYet && approvalLike(s, lang)) || PERMISSION[lang].test(normalized(s, lang)))) return [];
        return [s];
    });
    const all = sentences.map((_, i) => i);
    // A dropped saving plan with a figure of its own ("If you can spare £45 a week, it's yours in a month")
    // is replaced by the computed plan, once, where it stood: what the weekly-saving repair did before.
    let planUsed = !opts.planSentence || text.includes(opts.planSentence);
    const plan = (i: number): string[] => {
        if (planUsed || !bad(verdicts[i]) || weeklyAmounts(sentences[i], lang).length === 0) return [];
        planUsed = true;
        return [opts.planSentence!];
    };

    if (bad(opener) || (opts.tagConflict && (opener.kind === 'neutral' || opener.kind === 'refusal'))) {
        // The model's explanation after its opener, read sentence by sentence as split here (English only).
        const explainable = (i: number) => lang === 'en' && !EN_UNSAFE_REMAINDER.test(sentences[i]) && verdicts[i].kind === 'neutral';
        const kept = opts.tagConflict ? [] : behindDecision(all.slice(1).filter(explainable)).slice(0, MAX_KEPT_SENTENCES);
        return {
            text: [decision.trim(), ...kept].join(' '),
            path: opts.tagConflict ? 'verdict_tag_repair' : 'verdict_prose_repair',
            droppedApprovals: dropped,
            why: bad(opener) ? (opener as { why: string }).why : 'tag',
        };
    }
    const stated = verdicts.some(v => v.kind === 'refusal' || v.kind === 'route' || v.kind === 'alternative');
    // Under a yes_if the badge already says "yes, on a condition"; under a not-yet a bare "Yes" would contradict it.
    if (opener.kind === 'alternative' && facts.verdict === 'not_yet') {
        const body = all.flatMap(i => (bad(verdicts[i]) ? plan(i) : behindDecision([i]))).join(' ');
        return { text: body.includes(lead) ? body : `${lead} ${body}`, path: 'verdict_alternative_lead', droppedApprovals: dropped, why: null };
    }
    // A reply that states the decision keeps its own words; only its unsupported sentences go. A route
    // answer to "how can I make it work?" deliberately does not repeat the refusal (the prompt says lead with the route).
    if (stated) {
        return dropped === 0 ? { text, path: 'normal', droppedApprovals: 0, why: null }
            : { text: all.flatMap(i => (bad(verdicts[i]) ? plan(i) : [said(i)])).filter(Boolean).join(' '), path: 'normal', droppedApprovals: dropped, why: null };
    }
    // The decision is never stated. When the reply leans yes, ends in a bare order about the purchase
    // ("The jacket calls to you. Answer it.") or something was dropped, the computed decision leads and
    // what follows it is read again. A neutral reply (a question, warmth) is left as it is.
    const ordersIt = sentences.some((s, i) => verdicts[i].kind === 'neutral' && tokens(s).length > 0 && stanceOnly(s, lang));
    if (dropped === 0 && !ordersIt && !approvalLike(sentences.join(' '), lang)) return { text, path: 'normal', droppedApprovals: 0, why: null };
    return { text: [lead, ...all.flatMap(i => (bad(verdicts[i]) ? plan(i) : behindDecision([i])))].join(' '), path: 'verdict_alternative_lead', droppedApprovals: dropped, why: null };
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
// Digits then at most one space between parts: the old "(\d[\d.,\s]*)\s*" ran in cubic time on
// a digit followed by spaces (second adversarial round: 132 s on an 8k-character reply).
const N_ = '(\\d(?:[\\d.,]*\\d)?)';
const WEEKLY_AMOUNT: Record<GuardLanguage, RegExp> = {
    en: new RegExp(`${N_} ?(?:pounds?|quid|euros?|dollars?|naira|dirhams?)? ?(?:(?:aside|away|by) )?(?:a|per|each|every|on|\\/) ?(?:week|(?:pay ?day )?(?:mon|tues|wednes|thurs|fri|satur|sun)days?)|${N_} ?(?:pounds?|quid)? ?weekly`, 'giu'),
    es: new RegExp(`${N_} ?(?:€|euros?|£|libras?)? ?(?:a la|por|cada) ?semana`, 'giu'),
    fr: new RegExp(`${N_} ?(?:€|euros?|£)? ?(?:par|chaque) ?semaine`, 'giu'),
    de: new RegExp(`${N_} ?(?:€|euro|£)? ?(?:pro|die|jede|in der) ?woche|${N_} ?(?:€|euro)? ?wöchentlich`, 'giu'),
    it: new RegExp(`${N_} ?(?:€|euro|£)? ?(?:a|alla|ogni|per) ?settimana`, 'giu'),
    nl: new RegExp(`${N_} ?(?:€|euro|£)? ?(?:per|elke) ?week`, 'giu'),
    // "haftada 20 TL" / "20 TL haftalık" are weekly amounts; "9 haftada" is "in 9 weeks".
    tr: new RegExp(`haftada ?(?:[₺£€$] ?)?${N_}|${N_} ?(?:TL|₺|lira) ?(?:haftada|haftalık)`, 'giu'),
    ar: new RegExp(`${N_} ?(?:درهم|ريال|جنيه|يورو)? ?(?:أسبوعيا|أسبوعياً|في الأسبوع|كل أسبوع)`, 'gu'),
};
const EN_ASSERTED_SAVING = /\byou(?:['’]ll| will| can| could easily| can easily| easily can)\s+(?:easily\s+)?(?:save|spare|put aside|set aside|afford to (?:save|put aside))\b/i;
const EN_CONDITIONAL = /\b(?:if|could|might|would|try|aim|suppose|say)\b/i;

function weeklyAmounts(sentence: string, lang: GuardLanguage): number[] {
    const out: number[] = [];
    // Currency symbols sit before the digits in most of the app's formats.
    const s = sentence.replace(/\s+/g, ' ').replace(/[£$€₺₦]\s?/g, '');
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
        // Only a saving figure is checked: "you spend £40 a week on Deliveroo" is a fact, not a plan.
        // Only the clause that saves: "You spend £30 a week on coffee — cut that and save £20 a week" checks £20.
        const savingClauses = sentence.split(/[,;:—–]|\s(?:and|but|or|y|et|und|e|en|ve|و)\s/u).filter(c => LEXICONS[lang].save.test(c) || /\b(?:spare|put aside|set aside|stash)\b/i.test(c));
        const weekly = savingClauses.flatMap(c => weeklyAmounts(c, lang));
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
