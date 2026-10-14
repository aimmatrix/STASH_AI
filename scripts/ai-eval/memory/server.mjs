// Loads the REAL server modules the memory pipeline runs through, and says
// plainly which of them are real and which are harness stand-ins.
//
//   _shared/atlasPrompt.ts, atlasResponse.ts, atlasMemory.ts, atlasMemoryV2.ts   always the real files
//   _shared/atlasMemoryExtract.ts (package P2)   real once merged; until then a throwing placeholder
//   _shared/atlasMemoryRecall.ts  (package P3)   real once merged; until then a throwing placeholder
//
// A module that still throws is replaced by a test double (stubs/*.mjs) in a
// SCRATCH COPY of the server code (never in the repo), and every report says so.
// `forceStubs` replaces both, which is what --selftest uses: the self-test must
// prove the harness and the labels, so it may not depend on whichever ranking or
// extractor happens to be merged.

import './quiet.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../../..');
const FN = path.join(REPO, 'supabase/functions');
const I18N_FILES = ['languageRepairStrings.ts', 'atlasActionStrings.ts', 'strings.ts', 'languages.ts'];
const importTs = (file) => import(pathToFileURL(file).href);

/** True when the module's functions work (a placeholder throws "package P2/P3 not merged"). */
async function probe(file, call) {
    try {
        const m = await importTs(file);
        call(m);
        return { real: true, error: null };
    } catch (e) {
        return { real: false, error: String(e?.message ?? e).slice(0, 160) };
    }
}

export async function detectModules() {
    const extract = await probe(path.join(FN, '_shared/atlasMemoryExtract.ts'), (m) => m.noSaveRequested('probe'));
    const recall = await probe(path.join(FN, '_shared/atlasMemoryRecall.ts'), (m) => m.selectMemoriesV2([], {
        userMessage: 'probe', recentUserText: '', todayIso: '2026-10-10', affordability: false, nowIso: '2026-10-10T12:00:00.000Z',
    }));
    return { extract, recall };
}

function copyShared(dest) {
    // Preserve real relative imports from edge modules into the shared UI catalog.
    const catalogs = path.resolve(dest, '../../constants/i18n');
    fs.mkdirSync(catalogs, { recursive: true });
    for (const file of I18N_FILES) fs.copyFileSync(path.join(REPO, 'constants/i18n', file), path.join(catalogs, file));
    fs.mkdirSync(path.join(dest, '_shared'), { recursive: true });
    fs.mkdirSync(path.join(dest, 'gemini-proxy'), { recursive: true });
    for (const f of fs.readdirSync(path.join(FN, '_shared'))) {
        const src = path.join(FN, '_shared', f);
        if (fs.statSync(src).isFile()) fs.copyFileSync(src, path.join(dest, '_shared', f));
    }
    // Everything the prompt builder imports from the proxy folder, but not the 4,000-line handler itself.
    for (const f of fs.readdirSync(path.join(FN, 'gemini-proxy'))) {
        if (f.endsWith('.ts') && f !== 'index.ts') fs.copyFileSync(path.join(FN, 'gemini-proxy', f), path.join(dest, 'gemini-proxy', f));
    }
}

/**
 * @param {{ forceStubs?: boolean, baseDir?: string }} o
 * @returns the loaded server plus `status` = which modules are real.
 */
export async function loadServer({ forceStubs = false, baseDir = path.join(os.tmpdir(), 'amv2-eval-stub') } = {}) {
    const detected = await detectModules();
    const stubExtract = forceStubs || !detected.extract.real;
    const stubRecall = forceStubs || !detected.recall.real;
    let root = FN;
    if (stubExtract || stubRecall) {
        const stubDir = path.join(HERE, 'stubs');
        const parts = [
            stubExtract ? fs.readFileSync(path.join(stubDir, 'extract.stub.mjs'), 'utf8') : 'real-extract',
            stubRecall ? fs.readFileSync(path.join(stubDir, 'recall.stub.mjs'), 'utf8') : 'real-recall',
            ...I18N_FILES.map(file => fs.readFileSync(path.join(REPO, 'constants/i18n', file), 'utf8')),
            // The scratch copy goes stale when a real server file changes.
            ...fs.readdirSync(path.join(FN, '_shared')).sort().map((f) => `${f}:${fs.statSync(path.join(FN, '_shared', f)).mtimeMs}:${fs.statSync(path.join(FN, '_shared', f)).size}`),
        ];
        const hash = crypto.createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 12);
        root = path.join(baseDir, hash, 'supabase/functions');
        if (!fs.existsSync(path.join(root, '.complete'))) {
            fs.rmSync(root, { recursive: true, force: true });
            copyShared(root);
            if (stubExtract) fs.copyFileSync(path.join(stubDir, 'extract.stub.mjs'), path.join(root, '_shared/atlasMemoryExtract.ts'));
            if (stubRecall) fs.copyFileSync(path.join(stubDir, 'recall.stub.mjs'), path.join(root, '_shared/atlasMemoryRecall.ts'));
            fs.writeFileSync(path.join(root, '.complete'), `${hash}\n`);
        }
    }
    const mod = (f) => importTs(path.join(root, f));
    const [P, R, BM, MEM, V2, EXT, REC, CAPS, TYPES] = await Promise.all([
        mod('_shared/atlasPrompt.ts'), mod('_shared/atlasResponse.ts'), mod('gemini-proxy/budgetMeals.ts'), mod('_shared/atlasMemory.ts'),
        mod('_shared/atlasMemoryV2.ts'), mod('_shared/atlasMemoryExtract.ts'), mod('_shared/atlasMemoryRecall.ts'), mod('_shared/clientCaps.ts'),
        mod('_shared/atlasMemoryV2Types.ts'),
    ]);
    let normalizeCoachIntensity = null;
    try {
        normalizeCoachIntensity = (await mod('_shared/conversationStyle.ts')).normalizeCoachIntensity ?? null;
    } catch { /* buildTurn's default */ }
    const builder = {
        ref: 'worktree', sha: null, short: 'worktree', note: null, root, worktree: true,
        buildAtlasRequest: P.buildAtlasRequest,
        deriveAtlasTurn: P.deriveAtlasTurn,
        toGeminiRestBody: P.toGeminiRestBody,
        finalizeAtlasResponse: R.finalizeAtlasResponse,
        sliceJsonEnvelope: R.sliceJsonEnvelope,
        serverFallbackSentences: R.BRAIN_FALLBACK_SENTENCES ?? null,
        executeBudgetMeals: BM.executeBudgetMeals,
        budgetMealsFallbackText: BM.budgetMealsFallbackText,
        normalizeCoachIntensity,
    };
    for (const [name, v] of Object.entries({ buildAtlasRequest: builder.buildAtlasRequest, deriveAtlasTurn: builder.deriveAtlasTurn, finalizeAtlasResponse: builder.finalizeAtlasResponse })) {
        if (typeof v !== 'function') throw new Error(`server does not export ${name}`);
    }
    return {
        root,
        builder,
        mem: MEM,
        v2: V2,
        extract: EXT,
        recall: REC,
        caps: CAPS,
        types: TYPES,
        status: {
            extract: stubExtract ? (forceStubs ? 'STUB (forced for the self-test)' : `STUB (P2 not merged: ${detected.extract.error})`) : 'real',
            recall: stubRecall ? (forceStubs ? 'STUB (forced for the self-test)' : `STUB (P3 not merged: ${detected.recall.error})`) : 'real',
            extractReal: !stubExtract,
            recallReal: !stubRecall,
            allReal: !stubExtract && !stubRecall,
        },
    };
}
