import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const PRODUCTION_SUPABASE_REF = 'inilmwnucqhxdnznlidt';

export default defineConfig(({ mode }) => {
    // Hard rule: the business slice never talks to the live personal-app project.
    const url = process.env.VITE_SUPABASE_URL ?? '';
    if (url.includes(PRODUCTION_SUPABASE_REF)) {
        throw new Error(`business-web refuses to run against the production Supabase project (${mode}).`);
    }
    return {
        plugins: [react()],
        resolve: {
            alias: {
                '@business': fileURLToPath(new URL('../lib/business', import.meta.url)),
            },
        },
        server: {
            // The engine lives one level up (lib/business, utils/calendarDays).
            fs: { allow: ['..'] },
        },
    };
});
