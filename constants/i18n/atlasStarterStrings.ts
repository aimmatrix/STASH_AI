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
    // Atlas send chips: wording + translations live in languageRepairStrings.ts.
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
    // Composer placeholder + the Subscription-audit / Smart-swap "Ask Atlas" seeds
    "Ask Atlas...",
    "I pay {amount}/mo for {merchant}.",
    "I pay for {merchant}, but I am not sure how much per month.",
    "Category: {category}.",
    "The audit reason was: \"{reason}\".",
    "I may be paying for overlapping or duplicate access too.",
    "Start with these options and confirm current prices: {options}.",
    "Suggested next step: {nextStep}",
    "Help me cancel it cleanly, check whether I'm owed a refund, tell me what evidence to keep, and suggest a cheaper substitute only if I still need the same benefit.",
    "Help me lower this cost. Compare downgrade, annual, student, bundle, family, ad-supported, and competitor options. Tell me the likely monthly savings, trade-offs, and the exact next step I should take.",
    "Sanity-check whether it's worth keeping, then suggest any meaningfully cheaper alternatives, bundles, or plan changes with estimated monthly savings and the biggest trade-offs.",
    "this subscription",
    "Help me assess this Smart Swap: {summary} Explain how the estimate was calculated, whether different basket sizes could explain it, and suggest a realistic one-week experiment with an estimated saving. Do not assume these are like-for-like prices.",
] as const;

export const ATLAS_STARTER_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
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
    // Composer placeholder + card seeds
        "Ask Atlas...": "اسأل Atlas...",
        "I pay {amount}/mo for {merchant}.": "أدفع {amount} شهريًا مقابل {merchant}.",
        "I pay for {merchant}, but I am not sure how much per month.": "أدفع مقابل {merchant}، لكنني لست متأكدًا من المبلغ الشهري.",
        "Category: {category}.": "الفئة: {category}.",
        "The audit reason was: \"{reason}\".": "سبب التدقيق كان: \"{reason}\".",
        "I may be paying for overlapping or duplicate access too.": "ربما أدفع أيضًا مقابل وصول مكرر أو متداخل.",
        "Start with these options and confirm current prices: {options}.": "ابدأ بهذه الخيارات وتأكد من الأسعار الحالية: {options}.",
        "Suggested next step: {nextStep}": "الخطوة التالية المقترحة: {nextStep}",
        "Help me cancel it cleanly, check whether I'm owed a refund, tell me what evidence to keep, and suggest a cheaper substitute only if I still need the same benefit.": "ساعدني في إلغائه بشكل سليم، وتحقق مما إذا كان لي حق في استرداد المبلغ، وأخبرني بالأدلة التي يجب أن أحتفظ بها، واقترح بديلًا أرخص فقط إذا كنت ما زلت بحاجة إلى الفائدة نفسها.",
        "Help me lower this cost. Compare downgrade, annual, student, bundle, family, ad-supported, and competitor options. Tell me the likely monthly savings, trade-offs, and the exact next step I should take.": "ساعدني في خفض هذه التكلفة. قارن بين خيارات التخفيض إلى باقة أدنى والاشتراك السنوي وخصم الطلاب والباقات المجمّعة والعائلية والنسخة المدعومة بالإعلانات وبدائل المنافسين. أخبرني بالتوفير الشهري المحتمل والمفاضلات والخطوة التالية بالضبط التي يجب أن أتخذها.",
        "Sanity-check whether it's worth keeping, then suggest any meaningfully cheaper alternatives, bundles, or plan changes with estimated monthly savings and the biggest trade-offs.": "تحقق بواقعية مما إذا كان يستحق الإبقاء عليه، ثم اقترح أي بدائل أو باقات أو تغييرات في الخطة تكون أرخص بشكل ملموس مع تقدير التوفير الشهري وأبرز المفاضلات.",
        "this subscription": "هذا الاشتراك",
        "Help me assess this Smart Swap: {summary} Explain how the estimate was calculated, whether different basket sizes could explain it, and suggest a realistic one-week experiment with an estimated saving. Do not assume these are like-for-like prices.": "ساعدني في تقييم هذا التبديل الذكي: {summary} اشرح كيف حُسب التقدير، وهل يمكن أن تفسّره أحجام سلال تسوّق مختلفة، واقترح تجربة واقعية لمدة أسبوع مع تقدير للتوفير. لا تفترض أن هذه الأسعار لسلع متطابقة.",
    },
    de: {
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
    // Composer placeholder + card seeds
        "Ask Atlas...": "Frag Atlas...",
        "I pay {amount}/mo for {merchant}.": "Ich zahle {amount}/Monat für {merchant}.",
        "I pay for {merchant}, but I am not sure how much per month.": "Ich zahle für {merchant}, bin mir aber nicht sicher, wie viel pro Monat.",
        "Category: {category}.": "Kategorie: {category}.",
        "The audit reason was: \"{reason}\".": "Der Grund aus dem Check war: „{reason}“.",
        "I may be paying for overlapping or duplicate access too.": "Möglicherweise zahle ich außerdem für überlappenden oder doppelten Zugang.",
        "Start with these options and confirm current prices: {options}.": "Fang mit diesen Optionen an und prüfe die aktuellen Preise: {options}.",
        "Suggested next step: {nextStep}": "Vorgeschlagener nächster Schritt: {nextStep}",
        "Help me cancel it cleanly, check whether I'm owed a refund, tell me what evidence to keep, and suggest a cheaper substitute only if I still need the same benefit.": "Hilf mir, sauber zu kündigen, prüfe, ob mir eine Erstattung zusteht, sag mir, welche Belege ich aufheben soll, und schlag nur dann einen günstigeren Ersatz vor, wenn ich denselben Nutzen weiterhin brauche.",
        "Help me lower this cost. Compare downgrade, annual, student, bundle, family, ad-supported, and competitor options. Tell me the likely monthly savings, trade-offs, and the exact next step I should take.": "Hilf mir, diese Kosten zu senken. Vergleiche Downgrade, Jahresabo, Studententarif, Bundle, Familientarif, werbefinanzierte Tarife und Konkurrenzangebote. Nenn mir die voraussichtliche monatliche Ersparnis, die Abstriche und den genauen nächsten Schritt, den ich gehen sollte.",
        "Sanity-check whether it's worth keeping, then suggest any meaningfully cheaper alternatives, bundles, or plan changes with estimated monthly savings and the biggest trade-offs.": "Prüfe nüchtern, ob es sich lohnt, es zu behalten, und schlag dann spürbar günstigere Alternativen, Bundles oder Tarifwechsel vor, mit geschätzter monatlicher Ersparnis und den größten Abstrichen.",
        "this subscription": "dieses Abo",
        "Help me assess this Smart Swap: {summary} Explain how the estimate was calculated, whether different basket sizes could explain it, and suggest a realistic one-week experiment with an estimated saving. Do not assume these are like-for-like prices.": "Hilf mir, diesen Cleveren Wechsel einzuschätzen: {summary} Erkläre, wie die Schätzung berechnet wurde, ob unterschiedlich große Einkäufe sie erklären könnten, und schlag ein realistisches Ein-Wochen-Experiment mit geschätzter Ersparnis vor. Nimm nicht an, dass es sich um gleichwertige Preise handelt.",
    },
    fr: {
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
    // Composer placeholder + card seeds
        "Ask Atlas...": "Demande à Atlas...",
        "I pay {amount}/mo for {merchant}.": "Je paie {amount}/mois pour {merchant}.",
        "I pay for {merchant}, but I am not sure how much per month.": "Je paie pour {merchant}, mais je ne sais pas exactement combien par mois.",
        "Category: {category}.": "Catégorie : {category}.",
        "The audit reason was: \"{reason}\".": "La raison donnée par l’audit était : « {reason} ».",
        "I may be paying for overlapping or duplicate access too.": "Je paie peut-être aussi pour un accès en double ou qui fait doublon.",
        "Start with these options and confirm current prices: {options}.": "Commence par ces options et vérifie les prix actuels : {options}.",
        "Suggested next step: {nextStep}": "Prochaine étape suggérée : {nextStep}",
        "Help me cancel it cleanly, check whether I'm owed a refund, tell me what evidence to keep, and suggest a cheaper substitute only if I still need the same benefit.": "Aide-moi à résilier proprement, vérifie si j’ai droit à un remboursement, dis-moi quelles preuves conserver, et ne propose un substitut moins cher que si j’ai encore besoin du même avantage.",
        "Help me lower this cost. Compare downgrade, annual, student, bundle, family, ad-supported, and competitor options. Tell me the likely monthly savings, trade-offs, and the exact next step I should take.": "Aide-moi à réduire ce coût. Compare le passage à une offre inférieure, l’abonnement annuel, l’offre étudiante, les packs, l’offre famille, l’offre avec publicité et les concurrents. Dis-moi les économies mensuelles probables, les compromis et la prochaine étape précise à suivre.",
        "Sanity-check whether it's worth keeping, then suggest any meaningfully cheaper alternatives, bundles, or plan changes with estimated monthly savings and the biggest trade-offs.": "Vérifie si cela vaut la peine de le garder, puis propose des alternatives, des packs ou des changements d’offre nettement moins chers, avec les économies mensuelles estimées et les principaux compromis.",
        "this subscription": "cet abonnement",
        "Help me assess this Smart Swap: {summary} Explain how the estimate was calculated, whether different basket sizes could explain it, and suggest a realistic one-week experiment with an estimated saving. Do not assume these are like-for-like prices.": "Aide-moi à évaluer cet échange malin : {summary} Explique comment l’estimation a été calculée, si des paniers de taille différente pourraient l’expliquer, et propose une expérience réaliste d’une semaine avec une économie estimée. Ne suppose pas que ces prix sont strictement comparables.",
    },
    es: {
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
    // Composer placeholder + card seeds
        "Ask Atlas...": "Pregúntale a Atlas...",
        "I pay {amount}/mo for {merchant}.": "Pago {amount}/mes por {merchant}.",
        "I pay for {merchant}, but I am not sure how much per month.": "Pago por {merchant}, pero no estoy seguro de cuánto al mes.",
        "Category: {category}.": "Categoría: {category}.",
        "The audit reason was: \"{reason}\".": "El motivo de la auditoría fue: «{reason}».",
        "I may be paying for overlapping or duplicate access too.": "Puede que también esté pagando por un acceso duplicado o que se solape.",
        "Start with these options and confirm current prices: {options}.": "Empieza con estas opciones y confirma los precios actuales: {options}.",
        "Suggested next step: {nextStep}": "Siguiente paso sugerido: {nextStep}",
        "Help me cancel it cleanly, check whether I'm owed a refund, tell me what evidence to keep, and suggest a cheaper substitute only if I still need the same benefit.": "Ayúdame a cancelarlo bien, comprueba si me corresponde un reembolso, dime qué pruebas debo guardar y sugiere un sustituto más barato solo si sigo necesitando el mismo beneficio.",
        "Help me lower this cost. Compare downgrade, annual, student, bundle, family, ad-supported, and competitor options. Tell me the likely monthly savings, trade-offs, and the exact next step I should take.": "Ayúdame a reducir este coste. Compara bajar de plan, el plan anual, el de estudiantes, los paquetes, el plan familiar, el plan con anuncios y las opciones de la competencia. Dime el ahorro mensual probable, las contrapartidas y el siguiente paso exacto que debo dar.",
        "Sanity-check whether it's worth keeping, then suggest any meaningfully cheaper alternatives, bundles, or plan changes with estimated monthly savings and the biggest trade-offs.": "Comprueba con sentido común si merece la pena mantenerlo y luego sugiere alternativas, paquetes o cambios de plan claramente más baratos, con el ahorro mensual estimado y las principales contrapartidas.",
        "this subscription": "esta suscripción",
        "Help me assess this Smart Swap: {summary} Explain how the estimate was calculated, whether different basket sizes could explain it, and suggest a realistic one-week experiment with an estimated saving. Do not assume these are like-for-like prices.": "Ayúdame a evaluar este cambio inteligente: {summary} Explica cómo se calculó la estimación, si cestas de distinto tamaño podrían explicarla y sugiere un experimento realista de una semana con un ahorro estimado. No asumas que son precios comparables uno a uno.",
    },
    it: {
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
    // Composer placeholder + card seeds
        "Ask Atlas...": "Chiedi ad Atlas...",
        "I pay {amount}/mo for {merchant}.": "Pago {amount}/mese per {merchant}.",
        "I pay for {merchant}, but I am not sure how much per month.": "Pago per {merchant}, ma non sono sicuro di quanto al mese.",
        "Category: {category}.": "Categoria: {category}.",
        "The audit reason was: \"{reason}\".": "Il motivo dell’analisi era: «{reason}».",
        "I may be paying for overlapping or duplicate access too.": "Forse pago anche per un accesso doppio o sovrapposto.",
        "Start with these options and confirm current prices: {options}.": "Parti da queste opzioni e verifica i prezzi attuali: {options}.",
        "Suggested next step: {nextStep}": "Prossimo passo suggerito: {nextStep}",
        "Help me cancel it cleanly, check whether I'm owed a refund, tell me what evidence to keep, and suggest a cheaper substitute only if I still need the same benefit.": "Aiutami a disdire nel modo giusto, controlla se ho diritto a un rimborso, dimmi quali prove conservare e suggerisci un’alternativa più economica solo se ho ancora bisogno dello stesso vantaggio.",
        "Help me lower this cost. Compare downgrade, annual, student, bundle, family, ad-supported, and competitor options. Tell me the likely monthly savings, trade-offs, and the exact next step I should take.": "Aiutami a ridurre questo costo. Confronta downgrade, piano annuale, piano studenti, pacchetti, piano famiglia, piano con pubblicità e offerte della concorrenza. Dimmi il risparmio mensile probabile, i compromessi e il prossimo passo esatto da fare.",
        "Sanity-check whether it's worth keeping, then suggest any meaningfully cheaper alternatives, bundles, or plan changes with estimated monthly savings and the biggest trade-offs.": "Valuta con realismo se vale la pena tenerlo, poi suggerisci alternative, pacchetti o cambi di piano nettamente più economici, con il risparmio mensile stimato e i principali compromessi.",
        "this subscription": "questo abbonamento",
        "Help me assess this Smart Swap: {summary} Explain how the estimate was calculated, whether different basket sizes could explain it, and suggest a realistic one-week experiment with an estimated saving. Do not assume these are like-for-like prices.": "Aiutami a valutare questo scambio intelligente: {summary} Spiega come è stata calcolata la stima, se carrelli di dimensioni diverse potrebbero spiegarla e suggerisci un esperimento realistico di una settimana con un risparmio stimato. Non dare per scontato che siano prezzi confrontabili alla pari.",
    },
    nl: {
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
    // Composer placeholder + card seeds
        "Ask Atlas...": "Vraag het Atlas...",
        "I pay {amount}/mo for {merchant}.": "Ik betaal {amount}/maand voor {merchant}.",
        "I pay for {merchant}, but I am not sure how much per month.": "Ik betaal voor {merchant}, maar ik weet niet zeker hoeveel per maand.",
        "Category: {category}.": "Categorie: {category}.",
        "The audit reason was: \"{reason}\".": "De reden uit de controle was: \"{reason}\".",
        "I may be paying for overlapping or duplicate access too.": "Misschien betaal ik ook voor dubbele of overlappende toegang.",
        "Start with these options and confirm current prices: {options}.": "Begin met deze opties en controleer de huidige prijzen: {options}.",
        "Suggested next step: {nextStep}": "Voorgestelde volgende stap: {nextStep}",
        "Help me cancel it cleanly, check whether I'm owed a refund, tell me what evidence to keep, and suggest a cheaper substitute only if I still need the same benefit.": "Help me netjes op te zeggen, kijk of ik recht heb op terugbetaling, vertel me welk bewijs ik moet bewaren en stel alleen een goedkoper alternatief voor als ik hetzelfde voordeel nog nodig heb.",
        "Help me lower this cost. Compare downgrade, annual, student, bundle, family, ad-supported, and competitor options. Tell me the likely monthly savings, trade-offs, and the exact next step I should take.": "Help me deze kosten te verlagen. Vergelijk downgraden, jaarabonnement, studentenkorting, bundels, gezinsabonnement, abonnement met reclame en alternatieven van concurrenten. Vertel me de waarschijnlijke maandelijkse besparing, de afwegingen en de precieze volgende stap die ik moet zetten.",
        "Sanity-check whether it's worth keeping, then suggest any meaningfully cheaper alternatives, bundles, or plan changes with estimated monthly savings and the biggest trade-offs.": "Check nuchter of het de moeite waard is om te houden en stel dan echt goedkopere alternatieven, bundels of abonnementswijzigingen voor, met geschatte maandelijkse besparing en de grootste afwegingen.",
        "this subscription": "dit abonnement",
        "Help me assess this Smart Swap: {summary} Explain how the estimate was calculated, whether different basket sizes could explain it, and suggest a realistic one-week experiment with an estimated saving. Do not assume these are like-for-like prices.": "Help me deze slimme wissel te beoordelen: {summary} Leg uit hoe de schatting is berekend, of een verschil in boodschappenmand het kan verklaren en stel een realistisch experiment van een week voor met een geschatte besparing. Ga er niet van uit dat dit prijzen van gelijkwaardige producten zijn.",
    },
    tr: {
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
    // Composer placeholder + card seeds
        "Ask Atlas...": "Atlas'a sor...",
        "I pay {amount}/mo for {merchant}.": "{merchant} için ayda {amount} ödüyorum.",
        "I pay for {merchant}, but I am not sure how much per month.": "{merchant} için ödeme yapıyorum ama ayda ne kadar olduğundan emin değilim.",
        "Category: {category}.": "Kategori: {category}.",
        "The audit reason was: \"{reason}\".": "Denetimdeki gerekçe şuydu: \"{reason}\".",
        "I may be paying for overlapping or duplicate access too.": "Üst üste binen ya da yinelenen bir erişim için de ödüyor olabilirim.",
        "Start with these options and confirm current prices: {options}.": "Bu seçeneklerle başla ve güncel fiyatları doğrula: {options}.",
        "Suggested next step: {nextStep}": "Önerilen sonraki adım: {nextStep}",
        "Help me cancel it cleanly, check whether I'm owed a refund, tell me what evidence to keep, and suggest a cheaper substitute only if I still need the same benefit.": "Aboneliği düzgünce iptal etmeme yardım et, geri ödeme hakkım olup olmadığını kontrol et, hangi kanıtları saklamam gerektiğini söyle ve aynı faydaya hâlâ ihtiyacım varsa daha ucuz bir alternatif öner.",
        "Help me lower this cost. Compare downgrade, annual, student, bundle, family, ad-supported, and competitor options. Tell me the likely monthly savings, trade-offs, and the exact next step I should take.": "Bu maliyeti düşürmeme yardım et. Alt pakete geçmeyi, yıllık planı, öğrenci planını, paketleri, aile planını, reklamlı planı ve rakip seçenekleri karşılaştır. Olası aylık tasarrufu, ödünleşimleri ve atmam gereken tam sonraki adımı söyle.",
        "Sanity-check whether it's worth keeping, then suggest any meaningfully cheaper alternatives, bundles, or plan changes with estimated monthly savings and the biggest trade-offs.": "Tutmaya değip değmeyeceğini gerçekçi biçimde değerlendir, sonra tahmini aylık tasarruf ve en büyük ödünleşimlerle birlikte belirgin şekilde daha ucuz alternatifler, paketler ya da plan değişiklikleri öner.",
        "this subscription": "bu abonelik",
        "Help me assess this Smart Swap: {summary} Explain how the estimate was calculated, whether different basket sizes could explain it, and suggest a realistic one-week experiment with an estimated saving. Do not assume these are like-for-like prices.": "Bu akıllı değişimi değerlendirmeme yardım et: {summary} Tahminin nasıl hesaplandığını, farklı sepet büyüklüklerinin bunu açıklayıp açıklamayacağını anlat ve tahmini tasarrufla birlikte gerçekçi, bir haftalık bir deneme öner. Bunların birebir aynı ürünlerin fiyatları olduğunu varsayma.",
    },
};
