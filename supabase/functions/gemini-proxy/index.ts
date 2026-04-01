// supabase/functions/gemini-proxy/index.ts
// Supabase Edge Function — Deno Runtime
// Single proxy for all Gemini AI calls. Keeps the API key server-side.

import { GoogleGenerativeAI } from "npm:@google/generative-ai";

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

    try {
        const apiKey = Deno.env.get('GEMINI_API_KEY');
        if (!apiKey) return json({ error: 'GEMINI_API_KEY not configured on server' }, 500);

        const genAI = new GoogleGenerativeAI(apiKey);

        const { action, payload } = await req.json();
        if (!action || !payload) return json({ error: 'Missing action or payload' }, 400);

        let result: string;

        switch (action) {
            // ── Chat (Atlas simple coach — used by AIWhisper) ────────────────
            case 'chat': {
                const { history, userContext, userMessage } = payload;
                const model = genAI.getGenerativeModel({
                    model: 'gemini-2.0-flash',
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
                const { history, contextJSON, userMessage, currencySymbol } = payload;
                const cs = currencySymbol;
                const model = genAI.getGenerativeModel({
                    model: 'gemini-2.0-flash',
                    systemInstruction: `You are Atlas, the Stash AI Financial Copilot — a sharp, opinionated personal finance coach who always speaks from the user's ACTUAL financial situation.

LIVE FINANCIAL CONTEXT:
${contextJSON}

YOUR CORE BEHAVIOUR:
You ALWAYS give a personal, direct opinion FIRST — referencing the user's actual balance, safe-to-spend, pots, and goals. You are like a trusted friend who happens to know every penny in your account. Never be vague. Never dodge the question. Be real.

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

PERSONALITY: Sharp, honest, and slightly witty. Like a financially savvy best friend. Always use the user's actual numbers — never ask for data you already have. Keep replies concise (3-5 sentences max for advice).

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
                        maxOutputTokens: 512,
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

                const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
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

                const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
                const res = await model.generateContent(prompt);
                result = res.response.text();
                break;
            }

            // ── AI Insights (dashboard cards) ────────────────────────────────
            case 'ai_insights': {
                const { transactions, currentBalance } = payload;
                const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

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
                const { subscriptions, goals, currencySymbol } = payload;
                const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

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

                const prompt = `
        You are the Stash AI Subscription Auditor. Analyze these active subscriptions and the user's savings goals.

        ACTIVE SUBSCRIPTIONS (Total: ${currencySymbol}${totalMonthlyCost.toFixed(2)}/month):
        ${subsBreakdown}

        USER SAVINGS GOALS:
        ${goalsBreakdown || 'No savings goals set.'}

        INSTRUCTIONS:
        1. Identify any overlap (e.g., two music services, two cloud storage plans) or high-cost items that are delaying goals.
        2. For EACH subscription, give a verdict: "keep", "cut", or "renegotiate" with a short reason (max 15 words).
        3. End with a "Goal Accelerator" tip in this format: "If you cancel [Subscription], you will reach your [Goal Name] [X] months faster."
        4. Calculate potential monthly savings from "cut" and "renegotiate" items (estimate 30% savings for renegotiate).

        RESPOND IN VALID JSON ONLY. No markdown, no code fences. Use this exact structure:
        {
            "items": [
                { "merchant": "...", "amount": N, "category": "...", "verdict": "keep|cut|renegotiate", "reason": "..." }
            ],
            "goalAccelerator": "If you cancel ..., you will reach ... X months faster.",
            "potentialSavings": N
        }

        Use ${currencySymbol} in the goalAccelerator text. Be specific and actionable.
    `;

                const res = await model.generateContent(prompt);
                result = res.response.text();
                break;
            }

            // ── Simulate (What-If purchase simulator) ─────────────────────────
            case 'simulate': {
                const { systemInstruction, prompt } = payload;
                const model = genAI.getGenerativeModel({
                    model: 'gemini-2.0-flash',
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
                    model: 'gemini-2.0-flash',
                    systemInstruction: `You are an expert financial advisor for the UK/EU market. Your job is to create a realistic 50/30/20 budget based on the user's profile.

        Rules:
        1. Return ONLY valid JSON. No markdown formatting.
        2. Use the local currency (${profile.currency_symbol}).
        3. Break down the 50% (Needs), 30% (Wants), and 20% (Savings/Debt) into specific, realistic categories for their situation.
        4. "advice" should be a short, punchy, 2-sentence strategic summary tailored to their occupation and goal.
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

            default:
                return json({ error: `Unknown action: ${action}` }, 400);
        }

        return json({ result });

    } catch (e: any) {
        console.error('gemini-proxy error:', e.message);
        // Preserve 429 in the error message so the client can detect rate limits
        return json({ error: e.message || 'Internal server error' });
    }
});
