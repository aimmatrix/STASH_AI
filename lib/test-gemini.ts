
import { GoogleGenerativeAI } from "@google/generative-ai";
import * as fs from 'fs';
import * as path from 'path';

// Manual .env parsing
function loadEnv() {
    try {
        const envPath = path.resolve(process.cwd(), '.env');
        if (fs.existsSync(envPath)) {
            const envConfig = fs.readFileSync(envPath, 'utf8');
            envConfig.split('\n').forEach(line => {
                const parts = line.split('=');
                if (parts.length >= 2) {
                    const key = parts[0].trim();
                    const value = parts.slice(1).join('=').trim();
                    if (key && value) {
                        process.env[key] = value;
                    }
                }
            });
        }
    } catch (e) {
        console.error('Error loading .env:', e);
    }
}

loadEnv();

export const testGeminiConnection = async () => {
    try {
        const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;

        if (!apiKey) {
            console.error("❌ Key Missing: Check your .env file!");
            return;
        }

        console.log(`🔑 Key Loaded: ${apiKey.substring(0, 5)}...`);
        const genAI = new GoogleGenerativeAI(apiKey);

        // Test 1: gemini-1.5-flash
        try {
            console.log("📡 Testing: models/gemini-1.5-flash...");
            const model = genAI.getGenerativeModel({ model: "models/gemini-1.5-flash" });
            const result = await model.generateContent("Ping");
            const response = await result.response;
            console.log("✅ gemini-1.5-flash Response:", response.text());
            return; // Success
        } catch (error: any) {
            console.error("⚠️ gemini-1.5-flash Failed:", error.message);
        }

        // Test 2: gemini-pro (Fallback)
        try {
            console.log("📡 Testing: models/gemini-pro...");
            const model = genAI.getGenerativeModel({ model: "models/gemini-pro" });
            const result = await model.generateContent("Ping");
            const response = await result.response;
            console.log("✅ gemini-pro Response:", response.text());
            return; // Success
        } catch (error: any) {
            console.error("⚠️ gemini-pro Failed:", error.message);
        }

        // Test 4: gemini-1.5-flash-8b (Known alternative)
        try {
            console.log("📡 Testing: models/gemini-1.5-flash-8b...");
            const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash-8b" });
            const result = await model.generateContent("Ping");
            const response = await result.response;
            console.log("✅ gemini-1.5-flash-8b Response:", response.text());
            return; // Success
        } catch (error: any) {
            console.error("⚠️ gemini-1.5-flash-8b Failed:", error.message);
        }

        // Test 3: Raw REST API to list models
        try {
            console.log("📡 Testing: Raw REST API (List Models)...");
            const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
            const response = await fetch(url);
            const data = await response.json();

            if (response.ok) {
                console.log("✅ API Key Works! Filtering for 'flash' or 'pro' models:");
                const models = (data as any).models || [];
                models.forEach((m: any) => {
                    const name = m.name;
                    if (name.includes('flash') || name.includes('pro')) {
                        console.log(`   - ${name}`);
                    }
                });
                return;
            } else {
                console.error("❌ REST API Error:", JSON.stringify(data, null, 2));
            }
        } catch (error: any) {
            console.error("🛑 REST Request Failed:", error.message);
        }

    } catch (error: any) {
        console.error("🛑 Connection Failed:", error);
    }
};

testGeminiConnection();
