const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '.env');
const envContent = fs.readFileSync(envPath, 'utf8');
const envConfig = {};
envContent.split('\n').forEach(line => {
    const [key, value] = line.split('=');
    if (key && value) {
        envConfig[key.trim()] = value.trim();
    }
});
process.env = { ...process.env, ...envConfig };

async function listModels() {
    const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
    if (!apiKey) {
        console.error("No API key found in .env");
        return;
    }

    console.log("Using API Key ending in:", apiKey.slice(-4));

    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
        const data = await response.json();

        if (data.models) {
            const output = data.models
                .filter(m => m.name.includes("gemini"))
                .map(m => `- ${m.name} (${m.supportedGenerationMethods.join(', ')})`)
                .join('\n');

            fs.writeFileSync(path.join(__dirname, 'models_list.txt'), output);
            console.log("Wrote models to models_list.txt");
        } else {
            console.log("Error listing models:", JSON.stringify(data, null, 2));
        }

    } catch (error) {
        console.error("Error:", error);
    }
}

listModels();
