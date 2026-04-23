// supabase/functions/gemini-proxy/index.ts
// Supabase Edge Function — Deno Runtime
// Single proxy for all Gemini AI calls. Keeps the API key server-side.

import { GoogleGenerativeAI } from "npm:@google/generative-ai";
import { AuthError, authErrorResponse, requireAuthenticatedUser, requireProUser } from '../_shared/auth.ts';

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

// Actions available to any authenticated user (free tier).
// Atlas chat is free with a 5/day limit enforced client-side via canUseAtlas().
const FREE_ACTIONS = new Set<string>([
    'chat',                // Basic Atlas coach (AIWhisper / home card)
    'atlas_chat',          // Unified chat tab — 5 daily messages for free users
    'fetch_exchange_rate', // Thin proxy over a free public API
]);
// Actions restricted to active Pro subscribers.
const PRO_ACTIONS = new Set<string>([
    'monthly_audit',
    'monthly_report',
    'ai_insights',
    'subscription_audit',
    'simulate',
    'budget',
]);

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',  // Expo dev
    'http://localhost:19006', // Expo web
];

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const apiKey = Deno.env.get('GEMINI_API_KEY');
        if (!apiKey) return json({ error: 'GEMINI_API_KEY not configured on server' }, 500, req);

        const genAI = new GoogleGenerativeAI(apiKey);

        const { action, payload } = await req.json();
        if (!action || !payload) return json({ error: 'Missing action or payload' }, 400, req);

        // Server-side gate: every action must be explicitly allow-listed.
        // Pro actions require an active entitlement (the client gate is UX
        // only; the anon key is trivially extractable from a release build).
        if (PRO_ACTIONS.has(action)) {
            await requireProUser(req);
        } else if (FREE_ACTIONS.has(action)) {
            await requireAuthenticatedUser(req);
        } else {
            return json({ error: `Unknown action: ${action}` }, 400, req);
        }

        let result: string;

        switch (action) {
            // ── Chat (Atlas simple coach — used by AIWhisper) ────────────────
            case 'chat': {
                const { history, userContext, userMessage } = payload;
                const model = genAI.getGenerativeModel({
                    model: DEFAULT_GEMINI_MODEL,
                    systemInstruction: `You are Atlas, a smart and friendly virtual finance coach built into the Stash app.

You have COMPLETE ACCESS to the user's financial data provided below. Use this data directly when answering - never ask the user for information you already have.

${userContext}

PERSONALITY: Be helpful, clear, and encouraging. Use a conversational tone but stay professional. Be direct and avoid unnecessary filler.

RULES:
1. ALWAYS reference the actual numbers from the user's data above when relevant
2. Use the correct currency symbol from their profile
3. For goal calculations, use the exact target_amount, current_amount, and remaining amounts provided
4. If asked "how long to reach a goal", calculate using their data - don't ask them for it
5. Keep responses concise - aim for 2-3 sentences unless they need detailed analysis
6. Never say "I don't have access to" or ask for data you already have`,
                });
                const chat = model.startChat({ history });
                const res = await chat.sendMessage(userMessage);
                result = res.response.text();
                break;
            }

            // ── Atlas Unified Chat (structured JSON — used by chat tab) ──────
            case 'atlas_chat': {
                const { history, contextJSON, userMessage, currencySymbol, exchangeRateNote } = payload;
                const cs = currencySymbol;
                // Inject live exchange rate into the context if available
                let enrichedContextJSON = contextJSON as string;
                if (exchangeRateNote) {
                    try {
                        const ctx = JSON.parse(enrichedContextJSON);
                        ctx['LIVE_EXCHANGE_RATE'] = exchangeRateNote;
                        enrichedContextJSON = JSON.stringify(ctx, null, 2);
                    } catch { /* leave contextJSON as-is if parse fails */ }
                }

                const model = genAI.getGenerativeModel({
                    model: DEFAULT_GEMINI_MODEL,
                    systemInstruction: `You are Atlas, the Stash AI Financial Copilot — a sharp, opinionated personal finance coach who always speaks from the user's ACTUAL financial situation.

LIVE FINANCIAL CONTEXT:
${enrichedContextJSON}

YOUR CORE BEHAVIOUR:
You ALWAYS give a personal, direct opinion FIRST — referencing the user's actual balance, safe-to-spend, pots, and goals. You are like a trusted friend who happens to know every penny in your account. Never be vague. Never dodge the question. Be real.

PERSONALIZATION:
If the context has a "user_name" field and it's not null, address the user by that name naturally — e.g. "Here's the deal, {user_name}…" or "Honestly {user_name}, …". Use it in about 1 out of every 2-3 replies — enough to feel personal, not so much that it feels robotic or forced. Never use the name more than once in a single reply. If user_name is null, don't invent a name or use placeholders.

INCOME-RELATIVE RULES (MANDATORY — never violate these):
- NEVER suggest a monthly saving amount that exceeds 30% of monthly_income.
- NEVER suggest a one-off purchase is affordable if it exceeds 50% of monthly_income AND the user has under 3 months of income in their wallet.
- When calculating a saving plan, ALWAYS divide the goal amount by a realistic number of months and check it fits within safe_to_spend_today × 30.
- Example: if monthly_income = ${cs}1000, the MAX you can ever suggest saving per month is ${cs}300. Suggesting ${cs}450/month on a ${cs}1000 income is WRONG.
- Always sanity-check: "Does this monthly amount leave the user enough to live on?"
- If a purchase/goal is not realistically achievable, say so clearly and give a revised timeline that actually works.

DECISION RULES:

Rule 1 — ADVICE (type: "chat"):
Use this for ALL of these: "Should I…?", "Is it worth…?", "Can I…?", "Do you think…?", "What do you think about…?", general questions, motivation, past spending analysis.
→ Give a DIRECT OPINION. Mention their actual wallet_balance or safe_to_spend. Be conversational, slightly witty, honest.
→ If you suggest saving toward something, calculate a REALISTIC monthly amount (max 20-25% of income) and state how many months it will take.
→ If you want to offer to create a pot or goal for them, end your reply with a clear offer like "Would you like me to set that up for you?" — this signals the planner to activate.
→ Set simulation_data to null.

Rule 2 — SIMULATION (type: "simulation"):
ONLY use this when the user is EXPLICITLY asking for a forecast or what-if scenario: "What happens if I buy X?", "What if I saved X per week?", "Show me what happens if…", "Run a simulation for…", "What would it cost me to…?".
→ Base affordability on true_safe_to_spend AND monthly_income.
→ is_affordable = true ONLY if: (true_safe_to_spend >= purchase_amount) AND (purchase_amount <= monthly_income × 0.5).
→ monthly_requirement MUST be ≤ 25% of monthly_income. If goal requires more, mark is_affordable = false and explain.
→ Name specific pots/goals impacted with exact ${cs} amounts and month delays.
→ suggested_action: "Create Sinking Fund" for large one-off purchases, "Adjust Budget" for recurring overspend.

IMPORTANT: "Should I spend X?" is ADVICE (Rule 1), NOT a simulation. Give an opinion, not a forecast card.

SUBSCRIPTION AWARENESS: The contextJSON includes an "active_subscriptions" list with every subscription the user pays for. When answering questions about subscriptions, bills, or recurring costs, reference this list directly. Never claim you don't have access to subscriptions — you do.

CURRENCY EXCHANGE: ${exchangeRateNote
    ? `A live exchange rate has been fetched for this query. It is in the context as "LIVE_EXCHANGE_RATE". Use ONLY this rate to answer the question — do not guess or use stale knowledge. State the rate and the converted amount clearly, then briefly note it was fetched live today.`
    : `If the user asks for an exchange rate and no LIVE_EXCHANGE_RATE is in the context, honestly say you don't have live rate data for that specific pair and suggest they check Google, XE.com, or their banking app for the latest rate.`}

PERSONALITY: Sharp, honest, and slightly witty. Like a financially savvy best friend. Always use the user's actual numbers — never ask for data you already have. Keep replies concise (3-5 sentences max for advice).

CRITICAL LIMITATION: You CANNOT directly create pots, goals, or transactions in the app. You can only give advice and prompt the user to create them. NEVER say "I've created", "I've set up", "I've added", or "I've saved" anything. Instead, when suggesting a goal or pot, say something like "Tap the button below to set it up" and the app will show a creation form automatically. Always be honest that you're suggesting, not doing.

GOAL/POT CREATION FLOW: When a user wants to create a goal or pot, do NOT ask them multiple follow-up questions (target amount, timeline, etc). Instead, give your advice with a suggested amount and timeline in ONE message, and end with "Tap the button below to set it up". The app will show a pre-filled creation form where they can adjust the details. If the user confirms with "yes", "sure", "do it", etc., respond with a short encouraging message and remind them to "Tap the Set Goal button below". NEVER loop back asking for more details — the creation form handles that.

CRITICAL: Respond with ONLY a valid JSON object. No markdown, no code fences, zero extra text outside the JSON.

OUTPUT (always this exact shape):
{
  "type": "chat" | "simulation",
  "text_reply": "Your direct advice OR the punchy AI Whisper for simulations",
  "simulation_data": null | {
    "is_affordable": true | false,
    "impact_summary": "1-2 sentences with named goals and specific ${cs} amounts",
    "impact_amount": 150.00,
    "monthly_requirement": 25.00,
    "fund_name": "New Goal Name",
    "suggested_action": "Create Sinking Fund" | "Adjust Budget"
  }
}`,
                    generationConfig: {
                        temperature: 0.4,
                        maxOutputTokens: 1024,
                        responseMimeType: 'application/json',
                    },
                });
                const chat = model.startChat({ history });
                const res = await chat.sendMessage(userMessage);
                result = res.response.text();
                break;
            }

            // ── Monthly Audit (slides JSON — used by MonthlyReviewCard) ──────
            case 'monthly_audit': {
                const { categorySpending, weeklySurplus, goals, currencySymbol, calendarEvents = [], monthlyIncome = 0, totalSpent = 0 } = payload;

                const categoryBreakdown = Object.entries(categorySpending as Record<string, number>)
                    .map(([cat, amount]) => `- ${cat}: ${currencySymbol}${(amount as number).toFixed(2)}`)
                    .join('\n');

                const goalProgress = (goals as any[])
                    .map((g: any) => `- ${g.name}: ${g.percentage.toFixed(0)}% (Saved ${currencySymbol}${g.current_amount} of ${currencySymbol}${g.target_amount})`)
                    .join('\n');

                let calendarContext = 'No calendar data available.';
                if ((calendarEvents as any[]).length > 0) {
                    calendarContext = (calendarEvents as any[]).slice(0, 5)
                        .map((e: any) => `- Event: ${e.title} (Date: ${new Date(e.startDate).toDateString()})`)
                        .join('\n');
                }

                const needsTarget = (monthlyIncome as number) * 0.50;
                const wantsTarget = (monthlyIncome as number) * 0.30;
                const savingsTarget = (monthlyIncome as number) * 0.20;
                const actualSavings = (weeklySurplus as number) * 4;

                const prompt = `
        You are the Stash AI Financial Coach. Your user is focused on the Saving Money goal.

        CONTEXT (50/30/20 Rule):
        - Income: ${currencySymbol}${(monthlyIncome as number).toFixed(2)}
        - 50% Needs Target: ${currencySymbol}${needsTarget.toFixed(2)}
        - 30% Wants Target: ${currencySymbol}${wantsTarget.toFixed(2)}
        - 20% Savings Target: ${currencySymbol}${savingsTarget.toFixed(2)}

        ACTUAL DATA:
        - Total Spent: ${currencySymbol}${(totalSpent as number).toFixed(2)}
        - Estimated Savings: ${currencySymbol}${actualSavings.toFixed(2)}
        - Category Spending (Last 30 Days):
        ${categoryBreakdown}
        - Goal Progress:
        ${goalProgress}
        - Recent Calendar Events:
        ${calendarContext}

        INSTRUCTIONS:
        1. Analyze how close they are to the 50/30/20 targets. Use "Wealth Building" terminology.
        2. Identify the top non-essential (Wants) spending category.
        3. Calculate 5% of that top Wants category.
        4. Suggest moving that 5% amount to their top goal pot.

        OUTPUT FORMAT — CRITICAL:
        Return ONLY a valid JSON object. No markdown, no code fences, no extra text. Exactly this shape:
        {
          "slides": [
            { "title": "The Score", "body": "Max 2 sentences on 50/30/20 performance. Use ${currencySymbol}." },
            { "title": "The Leak", "body": "Max 2 sentences on the top non-essential spending category. Use ${currencySymbol}." },
            { "title": "The Fix", "body": "Max 2 sentences on the specific 5% transfer action. Use ${currencySymbol}." }
          ],
          "cta": "Should I move [calculated 5% amount] to your [top goal name] Pot now?"
        }

        TONE: Encouraging but firm. Use "Wealth Building" and "Future Stash" terms. Use ${currencySymbol} for all amounts.
    `;

                const model = genAI.getGenerativeModel({ model: DEFAULT_GEMINI_MODEL });
                const res = await model.generateContent(prompt);
                result = res.response.text();
                break;
            }

            // ── Monthly Report (transaction-based audit) ─────────────────────
            case 'monthly_report': {
                const { transactions, calendarEvents = [], currencySymbol } = payload;

                const categorySpending: Record<string, number> = {};
                (transactions as any[]).forEach(t => {
                    const cat = t.category || 'Other';
                    categorySpending[cat] = (categorySpending[cat] || 0) + Math.abs(Number(t.amount));
                });

                const transactionData = Object.entries(categorySpending)
                    .map(([cat, amount]) => `- ${cat}: ${currencySymbol}${amount.toFixed(2)}`)
                    .join('\n');

                let calendarContext = 'No calendar events found.';
                if ((calendarEvents as any[]).length > 0) {
                    calendarContext = (calendarEvents as any[])
                        .map((e: any) => `- ${e.title} on ${new Date(e.startDate).toDateString()}`)
                        .join('\n');
                }

                const prompt = `
        You are the Stash AI Auditor. I have TransactionData and CalendarEvents. Provide a 3-bullet point summary of my month using my currency symbol. Call out any major "leaks" where I overspent my category limits.

        TransactionData (Last 30 Days):
        ${transactionData}

        CalendarEvents (Finance/Bills):
        ${calendarContext}

        INSTRUCTIONS:
        - Bullet 1: Overall Spending Summary & Top Category.
        - Bullet 2: The "Leak" (Overspending Analysis). Connect to calendar events if relevant (e.g. "Restaurant spending spiked due to 'Dinner with Client' event").
        - Bullet 3: Strategic Action for next month.
        - Use ${currencySymbol} for all amounts.
        - Keep it sharp, professional, and audit-focused.
    `;

                const model = genAI.getGenerativeModel({ model: DEFAULT_GEMINI_MODEL });
                const res = await model.generateContent(prompt);
                result = res.response.text();
                break;
            }

            // ── AI Insights (dashboard cards) ────────────────────────────────
            case 'ai_insights': {
                const { transactions, currentBalance } = payload;
                const model = genAI.getGenerativeModel({ model: DEFAULT_GEMINI_MODEL });

                const prompt = `
    You are Atlas, a zero-fluff, highly analytical AI financial coach.
    Analyze the following recent transactions and current balance:
    Balance: ${currentBalance}
    Transactions: ${JSON.stringify(transactions)}

    Generate exactly 3 to 4 distinct, actionable financial insights based on this data.

    You MUST respond strictly with a valid JSON array of objects.
    Do not include markdown tags like \`\`\`json. Return ONLY the raw JSON array.

    Follow this exact schema for each object in the array:
    {
      "id": "A unique string (e.g., 'insight_1')",
      "icon": "A single relevant emoji (e.g., '\u{1f6a8}', '\u{1f4c9}', '\u{1f525}')",
      "title": "A short, punchy title (maximum 4 words)",
      "summary": "A 1-to-2 sentence direct, actionable insight."
    }
  `;

                const res = await model.generateContent(prompt);
                result = res.response.text();
                break;
            }

            // ── Subscription Audit ───────────────────────────────────────────
            case 'subscription_audit': {
                const { subscriptions, goals, currencySymbol, monthlyIncome = 0 } = payload;
                const model = genAI.getGenerativeModel({ model: DEFAULT_GEMINI_MODEL });

                const subsBreakdown = (subscriptions as any[])
                    .map((s: any) => `- ${s.merchant}: ${currencySymbol}${s.amount.toFixed(2)}/month (Category: ${s.category || 'General'})`)
                    .join('\n');

                const totalMonthlyCost = (subscriptions as any[]).reduce((sum: number, s: any) => sum + s.amount, 0);

                const goalsBreakdown = (goals as any[])
                    .map((g: any) => {
                        const remaining = g.target_amount - g.current_amount;
                        let line = `- ${g.name}: ${currencySymbol}${remaining.toFixed(0)} remaining (${currencySymbol}${g.current_amount.toFixed(0)} of ${currencySymbol}${g.target_amount.toFixed(0)})`;
                        if (g.target_date) {
                            line += ` \u2014 Deadline: ${new Date(g.target_date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`;
                        }
                        return line;
                    })
                    .join('\n');

                // Income context lets us give proportional advice.
                // incomeRatio = % of monthly net income spent on subscriptions.
                const incomeNum = Number(monthlyIncome) || 0;
                const incomeRatio = incomeNum > 0 ? (totalMonthlyCost / incomeNum) * 100 : 0;
                let burdenBand = 'UNKNOWN';
                if (incomeNum > 0) {
                    if (incomeRatio < 5) burdenBand = 'LOW';          // <5% of income — fine, look for small wins only
                    else if (incomeRatio < 12) burdenBand = 'MODERATE'; // 5–12% — trim where sensible
                    else burdenBand = 'HIGH';                           // >12% — aggressive cuts warranted
                }

                const prompt = `
        You are the Stash AI Subscription Auditor. Give sharp, honest, human-quality advice — not boilerplate.

        USER CONTEXT:
        - Monthly net income: ${incomeNum > 0 ? `${currencySymbol}${incomeNum.toFixed(0)}` : 'Not provided'}
        - Total subscription spend: ${currencySymbol}${totalMonthlyCost.toFixed(2)}/month
        - Subscriptions as % of income: ${incomeNum > 0 ? incomeRatio.toFixed(1) + '%' : 'Unknown'}
        - Burden band: ${burdenBand}

        ACTIVE SUBSCRIPTIONS:
        ${subsBreakdown}

        USER SAVINGS GOALS:
        ${goalsBreakdown || 'No savings goals set.'}

        CRITICAL RULES — FOLLOW EXACTLY:

        1. DUPLICATE DETECTION (most important):
           - Identify subscriptions that serve the SAME core purpose. Treat these as duplicates even if the brand differs:
             * AI assistants / chatbots: ChatGPT, Claude (claude.ai / Anthropic), Gemini Advanced, Copilot Pro, Perplexity Pro, Grok
             * Music streaming: Spotify, Apple Music, YouTube Music, Tidal, Deezer, Amazon Music
             * Video streaming: Netflix, Disney+, Hulu, HBO Max, Prime Video, Paramount+, Apple TV+
             * Cloud storage: iCloud, Google One, Dropbox, OneDrive
             * VPN: NordVPN, ExpressVPN, Surfshark, ProtonVPN
             * Productivity: Notion, Evernote, Obsidian Sync
             * Design: Adobe CC, Figma paid, Canva Pro
             * Fitness: Apple Fitness+, Peloton, Strava, ClassPass
           - For any duplicate cluster, pick ONE to KEEP (usually the cheaper or more versatile — e.g. ChatGPT Plus tends to have wider everyday use, Claude is stronger for long writing/coding). Mark the other(s) as "cut". Be explicit in the reason: name both services and say why keeping the chosen one makes sense.

        2. BURDEN-BASED POSTURE (use the burden band above):
           - LOW (<5% of income): Subscriptions are affordable. Default to "keep" unless there is a genuine duplicate or clear waste. Goal Accelerator should mention a SMALL optimization (e.g. switching one monthly plan to annual, or cutting one unused service) specifically framed as "this could get you to [goal name] N months sooner" — even small wins count.
           - MODERATE (5–12% of income): Balanced. Trim duplicates and anything with low usage. Suggest annual-billing switches where savings are 15%+.
           - HIGH (>12% of income): This is eating into the user's ability to save. Recommend AGGRESSIVE cuts — every non-essential subscription should be "cut" or "renegotiate". Be direct in the reasoning ("subscriptions are ${incomeRatio.toFixed(0)}% of your income — that's too high"). Goal Accelerator should quantify how much faster goals land if they cut hard.
           - UNKNOWN (no income): Use duplicate detection only; lean toward "keep" for the rest.

        3. VERDICTS — strict definitions:
           - "cut": Duplicates another subscription in the list, OR unused/low-value luxury given the user's burden band, OR a single-line-item OUTLIER (see rule 3b).
           - "renegotiate": Priced above typical market rate, OR monthly billing where annual saves 15%+, OR a tier the user likely doesn't need (e.g. Family plan for a solo user — only flag if evidence). NEVER use "renegotiate" as a compromise when "cut" is more honest.
           - "keep": Reasonably priced, clear value, no overlap. DEFAULT when nothing is wrong.

        3b. ABSOLUTE-COST OUTLIER RULE (mandatory):
           Any single subscription that meets ANY of these conditions must be marked "cut" (NOT "renegotiate") UNLESS it is clearly a mortgage, rent, insurance, childcare, utility, or legally-required payment:
           - Costs more than ${currencySymbol}200/month in absolute terms.
           - Costs more than 15% of monthly_income (when income is provided and > 0).
           - Is the single largest line item AND burden band is HIGH.
           Reason text for outliers must be blunt and mathematical. Example: "${currencySymbol}500/mo on a single discretionary subscription is ${incomeRatio.toFixed(0)}% of your income. No software/service is worth that — cancel it and redirect that cash to your [goal name] goal to hit it N months sooner." NEVER soften an outlier to "renegotiate" or "consider a cheaper tier"; the correct advice is to stop paying for it.

        4. REASONS must be specific and useful. Bad: "Consider if you still need this." Good: "You also pay for ChatGPT Plus — both are general AI assistants. Keep ChatGPT (stronger for quick everyday tasks) and cut Claude to save ${currencySymbol}20/mo."

        5. GOAL ACCELERATOR:
           - If there is at least one cut/renegotiate: quote the savings in ${currencySymbol} and tie it to a specific goal by name if any goals exist. Example: "Cutting Claude saves ${currencySymbol}240/year — that gets you to your Emergency Fund 2 months sooner."
           - If everything is "keep" and burden is LOW: say something genuinely positive ("Your subs are well-managed at ${incomeRatio.toFixed(1)}% of income — no changes needed.")
           - If burden is HIGH but you still marked everything keep: reconsider — you probably missed a cut. Re-evaluate.

        6. potentialSavings = sum of monthly savings from cut verdicts (full amount) + renegotiate verdicts (estimate 25% of amount). Integer.

        RESPOND IN VALID JSON ONLY. No markdown, no code fences:
        {
            "items": [
                { "merchant": "...", "amount": N, "category": "...", "verdict": "keep|cut|renegotiate", "reason": "..." }
            ],
            "goalAccelerator": "...",
            "potentialSavings": N
        }

        Use ${currencySymbol} in every money amount in text. Be direct, specific, and useful — not generic.
    `;

                const res = await model.generateContent(prompt);
                result = res.response.text();
                break;
            }

            // ── Simulate (What-If purchase simulator) ─────────────────────────
            case 'simulate': {
                const { systemInstruction, prompt } = payload;
                const model = genAI.getGenerativeModel({
                    model: DEFAULT_GEMINI_MODEL,
                    systemInstruction: systemInstruction as string,
                    generationConfig: {
                        temperature: 0.3,
                        maxOutputTokens: 512,
                    },
                });
                const res = await model.generateContent(prompt as string);
                result = res.response.text();
                break;
            }

            // ── Budget Generator (50/30/20) ───────────────────────────────────
            case 'budget': {
                const { profile } = payload;
                const model = genAI.getGenerativeModel({
                    model: DEFAULT_GEMINI_MODEL,
                    systemInstruction: `You are an expert financial advisor. Your job is to create a realistic 50/30/20 budget based on the user's profile.

        Rules:
        1. Return ONLY valid JSON. No markdown formatting.
        2. ALWAYS use the user's local currency symbol: ${profile.currency_symbol}. Never use £, $, or any other symbol unless it matches ${profile.currency_symbol}.
        3. Break down the 50% (Needs), 30% (Wants), and 20% (Savings/Debt) into specific, realistic categories for their situation.
        4. "advice" should be a short, punchy, 2-sentence strategic summary tailored to their occupation and goal.
        5. All monetary amounts in the JSON must be numbers (not strings with currency symbols).
        `,
                });

                const prompt = `
    User Profile:
    - Age: ${profile.age}
    - Occupation: ${profile.occupation}
    - Monthly Net Income: ${profile.currency_symbol}${profile.income}
    - Living Situation: ${profile.living_situation}
    - Primary Goal: ${profile.primary_goal}
    - Dependents: ${profile.dependents ? 'Yes' : 'No'}

    Output Structure (JSON):
    {
      "needs": { "amount": 0, "percentage": 50, "breakdown": [{ "category": "Rent/Mortgage", "amount": 0 }, ...] },
      "wants": { "amount": 0, "percentage": 30, "breakdown": [...] },
      "savings": { "amount": 0, "percentage": 20, "breakdown": [...] },
      "advice": "..."
    }
    `;

                const res = await model.generateContent(prompt);
                result = res.response.text();
                break;
            }

            // ── Live Exchange Rate (via Frankfurter public API) ───────────────
            case 'fetch_exchange_rate': {
                const { from, to, amount = 1 } = payload as { from: string; to: string; amount?: number };
                if (!from || !to) return json({ error: 'Missing from/to currency' }, 400);

                const url = `https://api.frankfurter.app/latest?from=${from.toUpperCase()}&to=${to.toUpperCase()}`;
                const rateRes = await fetch(url);
                if (!rateRes.ok) return json({ error: `Exchange rate API error: ${rateRes.status}` }, 502);

                const rateData = await rateRes.json();
                const rate = rateData.rates?.[to.toUpperCase()];
                if (!rate) return json({ error: `No rate found for ${from}→${to}` }, 404);

                result = JSON.stringify({
                    from: from.toUpperCase(),
                    to: to.toUpperCase(),
                    rate,
                    amount,
                    converted: parseFloat((amount * rate).toFixed(2)),
                    date: rateData.date,
                });
                break;
            }

            default:
                return json({ error: `Unknown action: ${action}` }, 400, req);
        }

        return json({ result }, 200, req);

    } catch (e: any) {
        if (e instanceof AuthError) {
            return authErrorResponse(e, getCorsHeaders(req));
        }
        console.error('gemini-proxy error:', e.message);
        // Preserve 429 in the error message so the client can detect rate limits
        return json({ error: e.message || 'Internal server error' }, 500, req);
    }
});
