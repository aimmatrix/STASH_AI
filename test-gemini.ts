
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
            console.log('✅ Loaded .env file');
        } else {
            console.warn('⚠️ .env file not found at:', envPath);
        }
    } catch (e) {
        console.error('Error loading .env:', e);
    }
}

loadEnv();

async function testGemini() {
    const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;

    if (!apiKey) {
        console.error('❌ Error: EXPO_PUBLIC_GEMINI_API_KEY not found or empty.');
        return;
    }

    // Mask key for safety in logs
    console.log(`🔑 Using API Key: ${apiKey.substring(0, 8)}...`);

    try {
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

        console.log('📡 Sending message to Gemini: "Are you there?"...');
        const result = await model.generateContent("Are you there?");
        const response = await result.response;
        const text = response.text();

        console.log('\n✨ Gemini Response:');
        console.log(text);
        console.log('\n✅ TEST PASSED: API Key is working!');
    } catch (error: any) {
        console.error('\n❌ TEST FAILED:');
        console.error('Error details:', error.message);
    }
}

testGemini();
