// constants/i18n/atlasStarterStrings.ts
//
// Atlas / Solon starter questions, the insight "Ask Atlas" seed questions, the
// Solon hand-off questions and the new suggested-questions UI copy
// (lib/atlasStarters.ts, lib/atlasHandoffSeeds.ts, lib/insightActions.ts,
// app/assistant/[id].tsx).
//
// English-source-keyed like every other module (see autoStrings.ts for the
// merge order). Feature modules only ADD sources: sources that already have a
// translation elsewhere ('Could not load your money details.', 'Retry',
// 'Keep as draft', 'Your question is queued until you reconnect.', 'Preparing
// your question with your latest money details…', the prefill starters) are
// deliberately NOT repeated here. Placeholders ({item}, {amount}, {category},
// {merchant}, {title}) are filled AFTER translation, so they must survive
// verbatim. Pinned by __tests__/atlasStarterI18n.test.ts.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const ATLAS_STARTER_UI_STRINGS = [
    // Atlas send chips
    'What can I spend today without breaking anything?',
    'Give me one money win I can do this week.',
    // Suggested-questions disclosure
    'Suggested questions',
    'Hide suggested questions',
    'Shows questions you can ask Atlas',
    'Still loading your money details. Try again in a moment.',
    // Insight "Ask Atlas" seeds
    'Analyse my food and dining spending over the last 3 months. Where am I overspending and what are 2-3 concrete cuts?',
    "Review my savings goals — am I on track given what's coming in and going out? Suggest monthly contribution adjustments.",
    'Break down my last 30 days by category, find the biggest leak, and tell me exactly how to fix it.',
    'Audit my subscriptions — which cost more than I realise and which to cancel or renegotiate?',
    "What's my financial health and the single highest-leverage move to improve it this month?",
    '{title}. Give me a specific, actionable plan.',
    // Solon hand-off questions
    "I'm thinking of buying {item} for {amount}. What do you reckon?",
    "I'm thinking of an impulse purchase: {amount} on {category}. What do you reckon?",
    'Solon flagged {merchant} for {amount}. Was that a good call, and what should I do next time?',
    // Audit insight "Ask Atlas" discussion wrapper
    '{seed}\n\nI opened this spending-review recommendation: {detail}\n{instructions}',
    "Explain this specific recommendation using my actual transactions. For a spending breakdown, give each category's amount and share, inspect the merchants within Other rather than only telling me to recategorise, identify a realistic saving opportunity, and suggest a concrete next step with an estimated weekly saving. Distinguish estimates from facts and tell me what data is missing. Do not change my budget without asking.",
] as const;

export const ATLAS_STARTER_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'What can I spend today without breaking anything?': 'كم يمكنني أن أنفق اليوم دون أن أخلّ بأي شيء؟',
        'Give me one money win I can do this week.': 'أعطني إنجازًا ماليًا واحدًا يمكنني تحقيقه هذا الأسبوع.',
        'Suggested questions': 'أسئلة مقترحة',
        'Hide suggested questions': 'إخفاء الأسئلة المقترحة',
        'Shows questions you can ask Atlas': 'يعرض أسئلة يمكنك طرحها على أطلس',
        'Still loading your money details. Try again in a moment.': 'ما زلنا نحمّل تفاصيل أموالك. حاول مرة أخرى بعد قليل.',
        'Analyse my food and dining spending over the last 3 months. Where am I overspending and what are 2-3 concrete cuts?':
            'حلّل إنفاقي على الطعام والمطاعم خلال آخر 3 أشهر. أين أبالغ في الإنفاق، وما هي 2-3 تخفيضات عملية؟',
        "Review my savings goals — am I on track given what's coming in and going out? Suggest monthly contribution adjustments.":
            'راجع أهداف ادخاري: هل أنا على المسار الصحيح بالنظر إلى دخلي ومصروفاتي؟ اقترح تعديلات على مساهمتي الشهرية.',
        'Break down my last 30 days by category, find the biggest leak, and tell me exactly how to fix it.':
            'قسّم آخر 30 يومًا من إنفاقي حسب الفئة، وحدّد أكبر تسرّب للمال، وأخبرني بالضبط كيف أعالجه.',
        'Audit my subscriptions — which cost more than I realise and which to cancel or renegotiate?':
            'دقّق في اشتراكاتي: أيها يكلّفني أكثر مما أظن، وأيها أُلغيه أو أعيد التفاوض عليه؟',
        "What's my financial health and the single highest-leverage move to improve it this month?":
            'كيف هي حالتي المالية، وما أفضل خطوة واحدة لتحسينها هذا الشهر؟',
        '{title}. Give me a specific, actionable plan.': '{title}. أعطني خطة محددة وقابلة للتنفيذ.',
        "I'm thinking of buying {item} for {amount}. What do you reckon?": 'أفكّر في شراء {item} مقابل {amount}. ما رأيك؟',
        "I'm thinking of an impulse purchase: {amount} on {category}. What do you reckon?":
            'أفكّر في عملية شراء اندفاعية: {amount} على {category}. ما رأيك؟',
        'Solon flagged {merchant} for {amount}. Was that a good call, and what should I do next time?':
            'نبّهني سولون إلى {merchant} بمبلغ {amount}. هل كان تنبيهًا في محلّه، وماذا أفعل في المرة القادمة؟',
        '{seed}\n\nI opened this spending-review recommendation: {detail}\n{instructions}': '{seed}\n\nفتحت توصية مراجعة الإنفاق هذه: {detail}\n{instructions}',
        "Explain this specific recommendation using my actual transactions. For a spending breakdown, give each category's amount and share, inspect the merchants within Other rather than only telling me to recategorise, identify a realistic saving opportunity, and suggest a concrete next step with an estimated weekly saving. Distinguish estimates from facts and tell me what data is missing. Do not change my budget without asking.": 'اشرح هذه التوصية تحديدًا باستخدام معاملاتي الفعلية. بالنسبة لتفصيل الإنفاق، اذكر مبلغ كل فئة ونسبتها، وافحص التجار ضمن «أخرى» بدل الاكتفاء بقول إعادة التصنيف، وحدّد فرصة توفير واقعية، واقترح خطوة تالية ملموسة مع تقدير للتوفير الأسبوعي. ميّز بين التقديرات والحقائق وأخبرني ما البيانات الناقصة. لا تغيّر ميزانيتي دون أن تسألني.',
    },
    de: {
        'What can I spend today without breaking anything?': 'Was kann ich heute ausgeben, ohne dass etwas aus dem Ruder läuft?',
        'Give me one money win I can do this week.': 'Gib mir einen Geld-Erfolg, den ich diese Woche schaffen kann.',
        'Suggested questions': 'Vorgeschlagene Fragen',
        'Hide suggested questions': 'Vorgeschlagene Fragen ausblenden',
        'Shows questions you can ask Atlas': 'Zeigt Fragen, die du Atlas stellen kannst',
        'Still loading your money details. Try again in a moment.': 'Deine Geld-Details laden noch. Versuch es gleich noch einmal.',
        'Analyse my food and dining spending over the last 3 months. Where am I overspending and what are 2-3 concrete cuts?':
            'Analysiere meine Ausgaben für Essen und Restaurants der letzten 3 Monate. Wo gebe ich zu viel aus, und welche 2-3 konkreten Kürzungen gibt es?',
        "Review my savings goals — am I on track given what's coming in and going out? Suggest monthly contribution adjustments.":
            'Prüfe meine Sparziele: Liege ich bei meinen Einnahmen und Ausgaben im Plan? Schlag mir Anpassungen der monatlichen Beiträge vor.',
        'Break down my last 30 days by category, find the biggest leak, and tell me exactly how to fix it.':
            'Schlüssle meine letzten 30 Tage nach Kategorien auf, finde das größte Geldleck und sag mir genau, wie ich es stopfe.',
        'Audit my subscriptions — which cost more than I realise and which to cancel or renegotiate?':
            'Check meine Abos: Welche kosten mehr, als mir bewusst ist, und welche sollte ich kündigen oder neu verhandeln?',
        "What's my financial health and the single highest-leverage move to improve it this month?":
            'Wie steht es um meine Finanzen, und was ist der eine wirkungsvollste Schritt, sie diesen Monat zu verbessern?',
        '{title}. Give me a specific, actionable plan.': '{title}. Gib mir einen konkreten Plan, den ich umsetzen kann.',
        "I'm thinking of buying {item} for {amount}. What do you reckon?": 'Ich überlege, {item} für {amount} zu kaufen. Was meinst du?',
        "I'm thinking of an impulse purchase: {amount} on {category}. What do you reckon?":
            'Ich überlege einen Spontankauf: {amount} für {category}. Was meinst du?',
        'Solon flagged {merchant} for {amount}. Was that a good call, and what should I do next time?':
            'Solon hat {merchant} über {amount} markiert. War das berechtigt, und was sollte ich nächstes Mal tun?',
        '{seed}\n\nI opened this spending-review recommendation: {detail}\n{instructions}': '{seed}\n\nIch habe diese Empfehlung aus der Ausgabenprüfung geöffnet: {detail}\n{instructions}',
        "Explain this specific recommendation using my actual transactions. For a spending breakdown, give each category's amount and share, inspect the merchants within Other rather than only telling me to recategorise, identify a realistic saving opportunity, and suggest a concrete next step with an estimated weekly saving. Distinguish estimates from facts and tell me what data is missing. Do not change my budget without asking.": 'Erkläre genau diese Empfehlung anhand meiner tatsächlichen Transaktionen. Nenne bei einer Ausgabenaufschlüsselung Betrag und Anteil jeder Kategorie, sieh dir die Händler unter „Sonstiges“ an, statt mir nur zu raten, sie neu zu kategorisieren, finde eine realistische Sparmöglichkeit und schlag einen konkreten nächsten Schritt mit geschätzter wöchentlicher Ersparnis vor. Trenne Schätzungen von Fakten und sag mir, welche Daten fehlen. Ändere mein Budget nicht, ohne vorher zu fragen.',
    },
    fr: {
        'What can I spend today without breaking anything?': 'Combien puis-je dépenser aujourd’hui sans rien dérégler ?',
        'Give me one money win I can do this week.': 'Donne-moi une victoire d’argent que je peux obtenir cette semaine.',
        'Suggested questions': 'Questions suggérées',
        'Hide suggested questions': 'Masquer les questions suggérées',
        'Shows questions you can ask Atlas': 'Affiche des questions que tu peux poser à Atlas',
        'Still loading your money details. Try again in a moment.': 'Tes infos financières chargent encore. Réessaie dans un instant.',
        'Analyse my food and dining spending over the last 3 months. Where am I overspending and what are 2-3 concrete cuts?':
            'Analyse mes dépenses de nourriture et de restaurants sur les 3 derniers mois. Où est-ce que je dépense trop, et quelles sont 2 ou 3 coupes concrètes ?',
        "Review my savings goals — am I on track given what's coming in and going out? Suggest monthly contribution adjustments.":
            'Passe en revue mes objectifs d’épargne : suis-je dans les temps vu mes entrées et mes sorties ? Propose-moi des ajustements de ma contribution mensuelle.',
        'Break down my last 30 days by category, find the biggest leak, and tell me exactly how to fix it.':
            'Détaille mes 30 derniers jours par catégorie, trouve la plus grosse fuite et dis-moi exactement comment la boucher.',
        'Audit my subscriptions — which cost more than I realise and which to cancel or renegotiate?':
            'Passe mes abonnements au crible : lesquels coûtent plus que je ne le pense, et lesquels résilier ou renégocier ?',
        "What's my financial health and the single highest-leverage move to improve it this month?":
            'Où en est ma santé financière, et quelle est l’action la plus efficace pour l’améliorer ce mois-ci ?',
        '{title}. Give me a specific, actionable plan.': '{title}. Donne-moi un plan précis et concret.',
        "I'm thinking of buying {item} for {amount}. What do you reckon?": 'Je pense acheter {item} pour {amount}. Tu en penses quoi ?',
        "I'm thinking of an impulse purchase: {amount} on {category}. What do you reckon?":
            'Je pense à un achat impulsif : {amount} pour {category}. Tu en penses quoi ?',
        'Solon flagged {merchant} for {amount}. Was that a good call, and what should I do next time?':
            'Solon a signalé {merchant} pour {amount}. Était-ce justifié, et que dois-je faire la prochaine fois ?',
        '{seed}\n\nI opened this spending-review recommendation: {detail}\n{instructions}': '{seed}\n\nJ’ai ouvert cette recommandation de l’analyse de mes dépenses : {detail}\n{instructions}',
        "Explain this specific recommendation using my actual transactions. For a spending breakdown, give each category's amount and share, inspect the merchants within Other rather than only telling me to recategorise, identify a realistic saving opportunity, and suggest a concrete next step with an estimated weekly saving. Distinguish estimates from facts and tell me what data is missing. Do not change my budget without asking.": 'Explique cette recommandation précise à partir de mes vraies transactions. Pour une répartition des dépenses, donne le montant et la part de chaque catégorie, examine les commerçants classés dans « Autre » au lieu de simplement me dire de les recatégoriser, repère une économie réaliste et propose une prochaine étape concrète avec une économie hebdomadaire estimée. Distingue les estimations des faits et dis-moi quelles données manquent. Ne modifie pas mon budget sans me demander.',
    },
    es: {
        'What can I spend today without breaking anything?': '¿Cuánto puedo gastar hoy sin romper nada?',
        'Give me one money win I can do this week.': 'Dame un logro de dinero que pueda conseguir esta semana.',
        'Suggested questions': 'Preguntas sugeridas',
        'Hide suggested questions': 'Ocultar preguntas sugeridas',
        'Shows questions you can ask Atlas': 'Muestra preguntas que puedes hacerle a Atlas',
        'Still loading your money details. Try again in a moment.': 'Aún estamos cargando los datos de tu dinero. Inténtalo de nuevo en un momento.',
        'Analyse my food and dining spending over the last 3 months. Where am I overspending and what are 2-3 concrete cuts?':
            'Analiza mi gasto en comida y restaurantes de los últimos 3 meses. ¿Dónde me estoy pasando y cuáles son 2 o 3 recortes concretos?',
        "Review my savings goals — am I on track given what's coming in and going out? Suggest monthly contribution adjustments.":
            'Revisa mis metas de ahorro: ¿voy bien con lo que entra y lo que sale? Sugiéreme ajustes en mi aportación mensual.',
        'Break down my last 30 days by category, find the biggest leak, and tell me exactly how to fix it.':
            'Desglosa mis últimos 30 días por categoría, encuentra la mayor fuga y dime exactamente cómo arreglarla.',
        'Audit my subscriptions — which cost more than I realise and which to cancel or renegotiate?':
            'Revisa mis suscripciones: ¿cuáles cuestan más de lo que creo y cuáles debería cancelar o renegociar?',
        "What's my financial health and the single highest-leverage move to improve it this month?":
            '¿Cómo está mi salud financiera y cuál es el movimiento más eficaz para mejorarla este mes?',
        '{title}. Give me a specific, actionable plan.': '{title}. Dame un plan concreto que pueda llevar a cabo.',
        "I'm thinking of buying {item} for {amount}. What do you reckon?": 'Estoy pensando en comprar {item} por {amount}. ¿Qué opinas?',
        "I'm thinking of an impulse purchase: {amount} on {category}. What do you reckon?":
            'Estoy pensando en una compra impulsiva: {amount} en {category}. ¿Qué opinas?',
        'Solon flagged {merchant} for {amount}. Was that a good call, and what should I do next time?':
            'Solon marcó {merchant} por {amount}. ¿Tenía razón, y qué debería hacer la próxima vez?',
        '{seed}\n\nI opened this spending-review recommendation: {detail}\n{instructions}': '{seed}\n\nHe abierto esta recomendación de la revisión de gastos: {detail}\n{instructions}',
        "Explain this specific recommendation using my actual transactions. For a spending breakdown, give each category's amount and share, inspect the merchants within Other rather than only telling me to recategorise, identify a realistic saving opportunity, and suggest a concrete next step with an estimated weekly saving. Distinguish estimates from facts and tell me what data is missing. Do not change my budget without asking.": 'Explícame esta recomendación concreta usando mis transacciones reales. Si es un desglose de gastos, da el importe y el porcentaje de cada categoría, revisa los comercios dentro de «Otros» en lugar de limitarte a decirme que los recategorice, identifica un ahorro realista y propón un siguiente paso concreto con un ahorro semanal estimado. Distingue las estimaciones de los hechos y dime qué datos faltan. No cambies mi presupuesto sin preguntarme.',
    },
    it: {
        'What can I spend today without breaking anything?': 'Quanto posso spendere oggi senza mandare all’aria niente?',
        'Give me one money win I can do this week.': 'Dammi una vittoria con i soldi che posso ottenere questa settimana.',
        'Suggested questions': 'Domande suggerite',
        'Hide suggested questions': 'Nascondi le domande suggerite',
        'Shows questions you can ask Atlas': 'Mostra domande che puoi fare ad Atlas',
        'Still loading your money details. Try again in a moment.': 'Sto ancora caricando i dati dei tuoi soldi. Riprova tra un attimo.',
        'Analyse my food and dining spending over the last 3 months. Where am I overspending and what are 2-3 concrete cuts?':
            'Analizza le mie spese per cibo e ristoranti degli ultimi 3 mesi. Dove spendo troppo e quali sono 2-3 tagli concreti?',
        "Review my savings goals — am I on track given what's coming in and going out? Suggest monthly contribution adjustments.":
            'Controlla i miei obiettivi di risparmio: sono in linea considerando entrate e uscite? Suggeriscimi come ritoccare il contributo mensile.',
        'Break down my last 30 days by category, find the biggest leak, and tell me exactly how to fix it.':
            'Dividi i miei ultimi 30 giorni per categoria, trova la perdita più grande e dimmi esattamente come sistemarla.',
        'Audit my subscriptions — which cost more than I realise and which to cancel or renegotiate?':
            'Passa in rassegna i miei abbonamenti: quali costano più di quanto penso e quali disdire o rinegoziare?',
        "What's my financial health and the single highest-leverage move to improve it this month?":
            'Com’è la mia salute finanziaria e qual è la mossa singola più efficace per migliorarla questo mese?',
        '{title}. Give me a specific, actionable plan.': '{title}. Dammi un piano preciso e concreto.',
        "I'm thinking of buying {item} for {amount}. What do you reckon?": 'Sto pensando di comprare {item} per {amount}. Cosa ne pensi?',
        "I'm thinking of an impulse purchase: {amount} on {category}. What do you reckon?":
            'Sto pensando a un acquisto d’impulso: {amount} per {category}. Cosa ne pensi?',
        'Solon flagged {merchant} for {amount}. Was that a good call, and what should I do next time?':
            'Solon ha segnalato {merchant} per {amount}. Aveva ragione, e cosa dovrei fare la prossima volta?',
        '{seed}\n\nI opened this spending-review recommendation: {detail}\n{instructions}': '{seed}\n\nHo aperto questo consiglio della revisione delle spese: {detail}\n{instructions}',
        "Explain this specific recommendation using my actual transactions. For a spending breakdown, give each category's amount and share, inspect the merchants within Other rather than only telling me to recategorise, identify a realistic saving opportunity, and suggest a concrete next step with an estimated weekly saving. Distinguish estimates from facts and tell me what data is missing. Do not change my budget without asking.": 'Spiegami questo consiglio specifico usando le mie transazioni reali. Per una ripartizione delle spese, indica importo e quota di ogni categoria, controlla i commercianti dentro «Altro» invece di dirmi solo di ricategorizzare, individua un risparmio realistico e suggerisci un prossimo passo concreto con un risparmio settimanale stimato. Distingui le stime dai fatti e dimmi quali dati mancano. Non cambiare il mio budget senza chiedermelo.',
    },
    nl: {
        'What can I spend today without breaking anything?': 'Wat kan ik vandaag uitgeven zonder dat er iets misgaat?',
        'Give me one money win I can do this week.': 'Geef me één geldwinst die ik deze week kan behalen.',
        'Suggested questions': 'Voorgestelde vragen',
        'Hide suggested questions': 'Voorgestelde vragen verbergen',
        'Shows questions you can ask Atlas': 'Toont vragen die je aan Atlas kunt stellen',
        'Still loading your money details. Try again in a moment.': 'Je geldgegevens worden nog geladen. Probeer het zo meteen opnieuw.',
        'Analyse my food and dining spending over the last 3 months. Where am I overspending and what are 2-3 concrete cuts?':
            'Analyseer mijn uitgaven aan eten en uit eten van de afgelopen 3 maanden. Waar geef ik te veel uit en wat zijn 2-3 concrete besparingen?',
        "Review my savings goals — am I on track given what's coming in and going out? Suggest monthly contribution adjustments.":
            'Bekijk mijn spaardoelen: lig ik op schema, gezien wat er binnenkomt en uitgaat? Stel aanpassingen voor in mijn maandelijkse bijdrage.',
        'Break down my last 30 days by category, find the biggest leak, and tell me exactly how to fix it.':
            'Splits mijn laatste 30 dagen op per categorie, vind het grootste lek en vertel me precies hoe ik dat dicht.',
        'Audit my subscriptions — which cost more than I realise and which to cancel or renegotiate?':
            'Doorloop mijn abonnementen: welke kosten meer dan ik denk en welke moet ik opzeggen of heronderhandelen?',
        "What's my financial health and the single highest-leverage move to improve it this month?":
            'Hoe staat het met mijn financiële gezondheid en wat is de ene slimste zet om die deze maand te verbeteren?',
        '{title}. Give me a specific, actionable plan.': '{title}. Geef me een concreet plan dat ik kan uitvoeren.',
        "I'm thinking of buying {item} for {amount}. What do you reckon?": 'Ik overweeg {item} te kopen voor {amount}. Wat denk je?',
        "I'm thinking of an impulse purchase: {amount} on {category}. What do you reckon?":
            'Ik overweeg een impulsaankoop: {amount} aan {category}. Wat denk je?',
        'Solon flagged {merchant} for {amount}. Was that a good call, and what should I do next time?':
            'Solon markeerde {merchant} voor {amount}. Was dat terecht en wat moet ik de volgende keer doen?',
        '{seed}\n\nI opened this spending-review recommendation: {detail}\n{instructions}': '{seed}\n\nIk heb deze aanbeveling uit de uitgavencontrole geopend: {detail}\n{instructions}',
        "Explain this specific recommendation using my actual transactions. For a spending breakdown, give each category's amount and share, inspect the merchants within Other rather than only telling me to recategorise, identify a realistic saving opportunity, and suggest a concrete next step with an estimated weekly saving. Distinguish estimates from facts and tell me what data is missing. Do not change my budget without asking.": 'Leg deze specifieke aanbeveling uit aan de hand van mijn echte transacties. Geef bij een uitgavenoverzicht het bedrag en het aandeel per categorie, bekijk de winkels binnen ‘Overig’ in plaats van me alleen te zeggen dat ik ze opnieuw moet indelen, vind een realistische besparing en stel een concrete volgende stap voor met een geschatte wekelijkse besparing. Maak onderscheid tussen schattingen en feiten en vertel me welke gegevens ontbreken. Pas mijn budget niet aan zonder het te vragen.',
    },
    tr: {
        'What can I spend today without breaking anything?': 'Bugün hiçbir şeyi aksatmadan ne kadar harcayabilirim?',
        'Give me one money win I can do this week.': 'Bana bu hafta yapabileceğim bir para kazanımı ver.',
        'Suggested questions': 'Önerilen sorular',
        'Hide suggested questions': 'Önerilen soruları gizle',
        'Shows questions you can ask Atlas': 'Atlas’a sorabileceğin soruları gösterir',
        'Still loading your money details. Try again in a moment.': 'Para bilgilerin hâlâ yükleniyor. Birazdan tekrar dene.',
        'Analyse my food and dining spending over the last 3 months. Where am I overspending and what are 2-3 concrete cuts?':
            'Son 3 aydaki yemek ve restoran harcamamı analiz et. Nerede fazla harcıyorum ve 2-3 somut kesinti neler?',
        "Review my savings goals — am I on track given what's coming in and going out? Suggest monthly contribution adjustments.":
            'Birikim hedeflerime bak: gelir ve giderlerime göre yolunda mıyım? Aylık katkımda yapabileceğim ayarlamaları öner.',
        'Break down my last 30 days by category, find the biggest leak, and tell me exactly how to fix it.':
            'Son 30 günümü kategoriye göre ayır, en büyük kaçağı bul ve onu nasıl kapatacağımı tam olarak söyle.',
        'Audit my subscriptions — which cost more than I realise and which to cancel or renegotiate?':
            'Aboneliklerimi incele: hangileri sandığımdan pahalı, hangilerini iptal etmeli ya da yeniden pazarlık etmeliyim?',
        "What's my financial health and the single highest-leverage move to improve it this month?":
            'Mali durumum nasıl ve bu ay onu iyileştirmek için yapabileceğim en etkili tek hamle ne?',
        '{title}. Give me a specific, actionable plan.': '{title}. Bana somut, uygulanabilir bir plan ver.',
        "I'm thinking of buying {item} for {amount}. What do you reckon?": '{amount} karşılığında {item} almayı düşünüyorum. Sen ne dersin?',
        "I'm thinking of an impulse purchase: {amount} on {category}. What do you reckon?":
            'Anlık bir alışveriş düşünüyorum: {category} için {amount}. Sen ne dersin?',
        'Solon flagged {merchant} for {amount}. Was that a good call, and what should I do next time?':
            'Solon {merchant} için {amount} harcamasını işaretledi. Haklı mıydı, bir dahaki sefere ne yapmalıyım?',
        '{seed}\n\nI opened this spending-review recommendation: {detail}\n{instructions}': '{seed}\n\nBu harcama incelemesi önerisini açtım: {detail}\n{instructions}',
        "Explain this specific recommendation using my actual transactions. For a spending breakdown, give each category's amount and share, inspect the merchants within Other rather than only telling me to recategorise, identify a realistic saving opportunity, and suggest a concrete next step with an estimated weekly saving. Distinguish estimates from facts and tell me what data is missing. Do not change my budget without asking.": 'Bu öneriyi gerçek işlemlerimi kullanarak açıkla. Harcama dökümünde her kategorinin tutarını ve payını ver, bana sadece yeniden kategorilendirmemi söylemek yerine “Diğer” içindeki işyerlerine bak, gerçekçi bir tasarruf fırsatı bul ve tahmini haftalık tasarrufla somut bir sonraki adım öner. Tahminleri gerçeklerden ayır ve hangi verilerin eksik olduğunu söyle. Bütçemi sormadan değiştirme.',
    },
};
