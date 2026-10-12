#!/usr/bin/env node
/**
 * Builds the three browser helpers the marketing site loads:
 *
 *   marketing-site/js/money-score.js  window.StashMoneyScore  (the app's own score)
 *   marketing-site/js/qr.js           window.StashQR          (QR encoder, level M)
 *   marketing-site/js/solon-orb.js    window.StashSolonOrb    (the app's Solon orb geometry)
 *
 * No bundler and no new dependency: the money score is the app's TypeScript
 * (lib/statementAnalysis.ts and what it imports) transpiled file by file with
 * the `typescript` package that is already installed, then joined into one
 * self-contained IIFE with a tiny module registry. The QR encoder is the MIT
 * licensed Kazuhiko Arase code vendored inside qrcode-terminal, wrapped the same
 * way (untouched).
 *
 *   node scripts/site/build-site-bundles.js           write both files
 *   node scripts/site/build-site-bundles.js --check   exit 1 if a committed file is stale
 *
 * Deterministic: same inputs, byte-identical output (sorted module ids, no
 * timestamps, LF only). __tests__/siteBundles.test.ts runs the same comparison
 * as --check, so editing any file in the graph without regenerating fails CI.
 *
 * The output also depends on the installed `typescript` version (its
 * transpiler), and the QR half on `qrcode-terminal`, which is only a transitive
 * dependency (@expo/cli). The bundles are committed, so the SITE needs neither;
 * only regenerating and --check do.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..', '..');
const OUT_DIR = path.join(ROOT, 'marketing-site', 'js');
const REGENERATE = 'node scripts/site/build-site-bundles.js';

// ---------------------------------------------------------------------------
// Money score
// ---------------------------------------------------------------------------

const MONEY_SCORE_ENTRY = 'lib/statementAnalysis';

/**
 * Modules that must NOT be bundled as-is. The key is the repo-relative,
 * extensionless id; `exports` is what the stub provides. The build fails if a
 * file in the graph imports a name the stub does not provide, so a future
 * import can never silently become `undefined` in the browser.
 *
 * lib/i18n/translationStore pulls in constants/i18n/autoStrings (every
 * translation for every language). The site is English only, and in English the
 * real translateUiString(text) is the identity function (it returns its single
 * argument untouched when the active language is the default). Placeholder
 * substitution is NOT done by it: lib/statementScore.ts does that itself, in
 * tpl(), after the call. So the stub is deliberately a plain identity.
 */
const STUBS = {
    'lib/i18n/translationStore': {
        exports: ['translateUiString'],
        source: [
            '"use strict";',
            'Object.defineProperty(exports, "__esModule", { value: true });',
            '// Identity: the site is English-only, where the app\'s translateUiString(text) returns text.',
            'exports.translateUiString = function translateUiString(text) { return text; };',
        ].join('\n'),
    },
};

/** Only app code that is pure TypeScript/JS data and arithmetic may be bundled. */
const ALLOWED_PREFIXES = ['lib/', 'constants/'];

/** Heavy or app-runtime modules that must never be dragged in by a stray import. */
const DENIED_IDS = [
    'lib/aiService',
    'lib/supabase',
    'lib/analytics',
    'constants/i18n/autoStrings',
    'constants/i18n/languages',
];

/** A graph that balloons is a signal something unexpected got imported. */
const MAX_MODULES = 16;

/**
 * Globals that mean "this only runs in React Native / Node". Flagged by the AST
 * so strings and comments cannot trip it. `Intl` and `Math` etc. are fine.
 */
const FORBIDDEN_GLOBALS = new Set([
    'process', '__DEV__', 'global', 'globalThis', 'window', 'document', 'navigator',
    'localStorage', 'sessionStorage', 'Buffer', 'fetch', 'XMLHttpRequest', 'setImmediate',
]);

const TRANSPILE_OPTIONS = {
    module: ts.ModuleKind.CommonJS,
    // ES2019 downlevels `?.` and `??`, which Safari < 13.1 cannot parse.
    target: ts.ScriptTarget.ES2019,
    removeComments: true,
    esModuleInterop: false,
    importHelpers: false,
    sourceMap: false,
    inlineSourceMap: false,
};

const RUNTIME_REQUIRE_RE = /\brequire\(\s*(["'])([^"']+)\1\s*\)/g;

function toLf(text) {
    return text.replace(/\r\n?/g, '\n');
}

function resolveSpec(fromId, spec) {
    if (!spec.startsWith('.')) {
        throw new Error(
            `${fromId} requires "${spec}", a package import. The browser bundle only takes relative imports of app code.`,
        );
    }
    return path.posix.normalize(path.posix.join(path.posix.dirname(fromId), spec));
}

function findSourceFile(id) {
    const candidates = [`${id}.ts`, `${id}.tsx`, `${id}.js`, `${id}/index.ts`, `${id}/index.tsx`];
    for (const candidate of candidates) {
        const abs = path.join(ROOT, candidate);
        if (fs.existsSync(abs)) return candidate;
    }
    throw new Error(`Cannot find a source file for module "${id}" (tried ${candidates.join(', ')})`);
}

function assertAllowed(id, importedFrom) {
    if (DENIED_IDS.includes(id)) {
        throw new Error(`${importedFrom} pulls "${id}" into the browser bundle. That module is denied; do not bundle it.`);
    }
    if (!ALLOWED_PREFIXES.some((prefix) => id.startsWith(prefix))) {
        throw new Error(`${importedFrom} pulls "${id}" into the browser bundle, outside ${ALLOWED_PREFIXES.join(', ')}.`);
    }
}

function assertBrowserSafe(id, js) {
    const sf = ts.createSourceFile(`${id}.js`, js, ts.ScriptTarget.ES2019, true, ts.ScriptKind.JS);
    const problems = [];
    (function visit(node) {
        if (ts.isIdentifier(node) && FORBIDDEN_GLOBALS.has(node.text)) {
            const parent = node.parent;
            const isMemberName = parent && ts.isPropertyAccessExpression(parent) && parent.name === node;
            const isKey = parent && ts.isPropertyAssignment(parent) && parent.name === node;
            if (!isMemberName && !isKey) problems.push(node.text);
        }
        if (
            ts.isCallExpression(node) &&
            ts.isIdentifier(node.expression) &&
            node.expression.text === 'require' &&
            !(node.arguments.length === 1 && ts.isStringLiteralLike(node.arguments[0]))
        ) {
            problems.push('require(<non-literal>)');
        }
        ts.forEachChild(node, visit);
    })(sf);
    if (problems.length > 0) {
        throw new Error(
            `${id} references ${[...new Set(problems)].join(', ')}, which does not exist in a plain browser page. ` +
                `Provide a shim in the build script (and report it) or keep it out of the graph.`,
        );
    }
}

/** Non-type named imports of a stubbed module must all be things the stub provides. */
function assertStubCovers(id, sourceText, specToId) {
    const sf = ts.createSourceFile(`${id}.ts`, sourceText, ts.ScriptTarget.ES2019, true, ts.ScriptKind.TS);
    for (const statement of sf.statements) {
        if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
        const spec = statement.moduleSpecifier.text;
        if (!spec.startsWith('.')) continue;
        const target = specToId(spec);
        const stub = STUBS[target];
        if (!stub) continue;
        const clause = statement.importClause;
        if (!clause || clause.isTypeOnly) continue;
        if (clause.name) throw new Error(`${id} default-imports the stubbed module ${target}`);
        const bindings = clause.namedBindings;
        if (bindings && ts.isNamespaceImport(bindings)) {
            throw new Error(`${id} namespace-imports the stubbed module ${target}`);
        }
        if (bindings && ts.isNamedImports(bindings)) {
            for (const element of bindings.elements) {
                if (element.isTypeOnly) continue;
                const name = (element.propertyName || element.name).text;
                if (!stub.exports.includes(name)) {
                    throw new Error(
                        `${id} imports "${name}" from ${target}, but the build stub only provides ${stub.exports.join(', ')}. ` +
                            `Extend STUBS in ${path.relative(ROOT, __filename)}.`,
                    );
                }
            }
        }
    }
}

/**
 * Walks the app's import graph from `entryId` and returns
 * `{ modules: { id: commonJsSource }, files: [repo-relative source paths] }`.
 *
 * Edges are read from the TRANSPILED output, so a type-only import (erased by
 * transpileModule) never becomes an edge; that is what keeps
 * `import type { StashBudgetResponse } from './aiService'` out of the bundle.
 */
function collectMoneyScoreGraph(entryId) {
    const modules = {};
    const files = {};
    const queue = [[entryId, '<entry>']];

    while (queue.length > 0) {
        const [id, importedFrom] = queue.shift();
        if (Object.prototype.hasOwnProperty.call(modules, id)) continue;

        if (STUBS[id]) {
            modules[id] = STUBS[id].source;
            files[id] = `${id} (stub: identity, site is English-only)`;
            continue;
        }

        assertAllowed(id, importedFrom);
        const file = findSourceFile(id);
        const sourceText = toLf(fs.readFileSync(path.join(ROOT, file), 'utf8'));
        const result = ts.transpileModule(sourceText, {
            compilerOptions: TRANSPILE_OPTIONS,
            fileName: file,
            reportDiagnostics: true,
        });
        const errors = (result.diagnostics || []).filter((d) => d.category === ts.DiagnosticCategory.Error);
        if (errors.length > 0) {
            throw new Error(
                `${file}: ${errors.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n')).join('; ')}`,
            );
        }
        const js = toLf(result.outputText);

        assertBrowserSafe(id, js);
        assertStubCovers(id, sourceText, (spec) => resolveSpec(id, spec));

        modules[id] = js;
        files[id] = file;
        if (Object.keys(modules).length > MAX_MODULES) {
            throw new Error(`The money-score graph grew past ${MAX_MODULES} modules at ${id}; an unexpected import came in.`);
        }

        const seen = new Set();
        let match;
        RUNTIME_REQUIRE_RE.lastIndex = 0;
        while ((match = RUNTIME_REQUIRE_RE.exec(js)) !== null) {
            const dep = resolveSpec(id, match[2]);
            if (seen.has(dep)) continue;
            seen.add(dep);
            queue.push([dep, file]);
        }
    }

    return { modules, files };
}

// ---------------------------------------------------------------------------
// QR
// ---------------------------------------------------------------------------

const QR_VENDOR_DIR = path.join(ROOT, 'node_modules', 'qrcode-terminal', 'vendor', 'QRCode');
const QR_ENTRY = 'QRCode/index';

function readQrSource(id) {
    const file = path.join(QR_VENDOR_DIR, `${id.replace(/^QRCode\//, '')}.js`);
    if (!fs.existsSync(file)) {
        throw new Error(
            `Missing ${path.relative(ROOT, file)}. qrcode-terminal is a transitive dependency (@expo/cli); run npm install.`,
        );
    }
    return toLf(fs.readFileSync(file, 'utf8'));
}

function collectQrGraph(entryId) {
    const modules = {};
    const queue = [entryId];
    while (queue.length > 0) {
        const id = queue.shift();
        if (Object.prototype.hasOwnProperty.call(modules, id)) continue;
        const source = readQrSource(id);
        assertBrowserSafe(id, source);
        modules[id] = source;
        const seen = new Set();
        let match;
        RUNTIME_REQUIRE_RE.lastIndex = 0;
        while ((match = RUNTIME_REQUIRE_RE.exec(source)) !== null) {
            const dep = resolveSpec(id, match[2]);
            if (!seen.has(dep)) {
                seen.add(dep);
                queue.push(dep);
            }
        }
    }
    return modules;
}

/** The leading `//` comment block of the vendored entry: its MIT notice, verbatim. */
function qrLicenceHeader(entrySource) {
    const lines = [];
    for (const line of entrySource.split('\n')) {
        if (!line.startsWith('//')) break;
        lines.push(line.replace(/\s+$/, ''));
    }
    if (!lines.some((line) => /MIT license/i.test(line))) {
        throw new Error('vendor/QRCode/index.js no longer starts with its MIT licence header; refusing to bundle without it.');
    }
    return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Bundle emitter
// ---------------------------------------------------------------------------

/**
 * Escapes every non-ASCII character as \uXXXX (per UTF-16 unit). Inside string,
 * template and regex literals that is the same value, so behaviour is unchanged,
 * but the file no longer depends on how the host serves its charset, and the
 * invisible bidi marks in lib/currencyBidi.ts become visible in review.
 */
function asciiOnly(text) {
    return text.replace(/[^\x00-\x7f]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function emitBundle({ preamble, licence, modules, entry }) {
    const ids = Object.keys(modules).sort();
    const defs = ids
        .map((id) => `${JSON.stringify(id)}: function (module, exports, require) {\n${modules[id].trim()}\n}`)
        .join(',\n');

    const parts = [`/*\n${preamble}\n */`];
    if (licence) parts.push(licence);
    parts.push(
        [
            '(function (root) {',
            '"use strict";',
            'var defs = {',
            defs,
            '};',
            'var cache = {};',
            'function resolve(fromId, spec) {',
            '    if (spec.charAt(0) !== ".") throw new Error("Only relative requires are bundled: " + spec);',
            '    var parts = fromId.split("/");',
            '    parts.pop();',
            '    spec.split("/").forEach(function (seg) {',
            '        if (seg === "" || seg === ".") return;',
            '        if (seg === "..") parts.pop(); else parts.push(seg);',
            '    });',
            '    return parts.join("/");',
            '}',
            'function load(id) {',
            '    var hit = cache[id];',
            '    if (hit) return hit.exports;',
            '    var def = defs[id];',
            '    if (!def) throw new Error("Module not bundled: " + id);',
            '    var mod = { exports: {} };',
            '    cache[id] = mod;',
            '    def.call(mod.exports, mod, mod.exports, function (spec) { return load(resolve(id, spec)); });',
            '    return mod.exports;',
            '}',
            entry.trim(),
            '})(typeof window !== "undefined" ? window : globalThis);',
        ].join('\n'),
    );
    return `${asciiOnly(parts.join('\n'))}\n`;
}

const MONEY_SCORE_API = `
var analysis = load("lib/statementAnalysis");
var bands = load("lib/scoreBands");

// Mirrors how components/BankImportScreen.tsx calls the score for a user with no
// profile: studentContext is false, and the income is the statement's own estimate
// (effectiveIncome = aiIncomeEstimate) or undefined when that is 0. The currency is
// the caller's (the site is GBP).
function scoringOptions(response, opts) {
    var options = opts || {};
    var estimate = Number(response.analysis.monthly_income_estimate) || 0;
    return {
        studentContext: false,
        income: estimate > 0 ? estimate : undefined,
        currencySymbol: options.currencySymbol || "\\u00a3",
        currencyCode: options.currencyCode || "GBP"
    };
}

function hasAnalysis(response) {
    return !!response && !!response.analysis && typeof response.analysis === "object";
}

// Wraps a computation over an analyze-bank-statement response. A response that is
// missing or malformed means "nothing scorable", never an exception in the page.
function fromResponse(compute, makeEmpty) {
    return function (response, opts) {
        if (!hasAnalysis(response)) return makeEmpty();
        try {
            return compute(response, opts);
        } catch (error) {
            return makeEmpty();
        }
    };
}

root.StashMoneyScore = {
    // The app's StatementScore for an analyze-bank-statement response, or null.
    scoreFromResponse: fromResponse(function (response, opts) {
        return analysis.statementScoreFromAnalysis(response.analysis, scoringOptions(response, opts));
    }, function () { return null; }),
    // The grounded SpendingAudit the score reads from (totals, savings rate, per-category rows).
    auditFromResponse: fromResponse(function (response, opts) {
        return analysis.auditFromAnalysis(response.analysis, scoringOptions(response, opts));
    }, function () { return null; }),
    // Average monthly spend per canonical category, one row each, sorted by name.
    observedSpendingFromResponse: fromResponse(function (response, opts) {
        var options = opts || {};
        return analysis.observedSpendingFromAnalysis(response.analysis, options.currencyCode || "GBP");
    }, function () { return []; }),
    // Band helpers, exactly the app's (lib/scoreBands.ts). The app shows the word
    // and colour with allowRed = true.
    scoreBand: bands.scoreBand,
    scoreBandWord: bands.scoreBandWord,
    scoreBandColor: bands.scoreBandColor,
    scoreWord: bands.scoreWord,
    scoreColor: bands.scoreColor
};
`;

function buildMoneyScore() {
    const { modules, files } = collectMoneyScoreGraph(MONEY_SCORE_ENTRY);
    const sources = Object.keys(files)
        .sort()
        .map((id) => ` *   ${files[id]}`)
        .join('\n');
    const preamble = [
        ' * GENERATED FILE. DO NOT EDIT.',
        ` * Regenerate with: ${REGENERATE}`,
        ' *',
        ' * The Stash app\'s own money score for the website: window.StashMoneyScore.',
        ' * It is the app\'s TypeScript (same lib files the Money Scan screen uses),',
        ' * transpiled with no changes to the maths, so the site and the app score the',
        ' * same statement identically. Edit the lib files, then regenerate.',
        ' *',
        ' * Sources:',
        sources,
    ].join('\n');
    return emitBundle({ preamble, modules, entry: MONEY_SCORE_API });
}

const QR_API = `
var QRCode = load("QRCode/index");
var QRErrorCorrectLevel = load("QRCode/QRErrorCorrectLevel");

// matrix(text) -> boolean[][] (true = dark module), error correction level M,
// smallest QR version that fits. The encoder writes one byte per character, so
// the text is converted to UTF-8 bytes first (a no-op for an ASCII URL).
root.StashQR = {
    matrix: function (text) {
        var qr = new QRCode(-1, QRErrorCorrectLevel.M);
        qr.addData(unescape(encodeURIComponent(String(text))));
        qr.make();
        var size = qr.getModuleCount();
        var rows = [];
        for (var r = 0; r < size; r++) {
            var row = [];
            for (var c = 0; c < size; c++) row.push(qr.isDark(r, c) === true);
            rows.push(row);
        }
        return rows;
    }
};
`;

function buildQr() {
    const modules = collectQrGraph(QR_ENTRY);
    const sources = Object.keys(modules)
        .sort()
        .map((id) => ` *   node_modules/qrcode-terminal/vendor/${id}.js`)
        .join('\n');
    const preamble = [
        ' * GENERATED FILE. DO NOT EDIT.',
        ` * Regenerate with: ${REGENERATE}`,
        ' *',
        ' * QR code encoder for the website: window.StashQR.matrix(text) returns a',
        ' * boolean[][] (true = dark), error correction level M, smallest version that fits.',
        ' * The vendored encoder below is bundled unmodified.',
        ' *',
        ' * Sources:',
        sources,
        ' *',
        ' * Third-party notice (QRCode for JavaScript, MIT), copied verbatim from the',
        ' * header of vendor/QRCode/index.js, follows this comment.',
    ].join('\n');
    return emitBundle({
        preamble,
        licence: qrLicenceHeader(modules[QR_ENTRY]),
        modules,
        entry: QR_API,
    });
}

// ---------------------------------------------------------------------------
// Solon orb
// ---------------------------------------------------------------------------

/**
 * Only the geometry is bundled: lib/solonSculptureCanvas.ts (the WebGL draw)
 * reads window/document, so the site carries its own small renderer and feeds
 * it the same mesh the app's call screen draws.
 */
const SOLON_ORB_ENTRY = 'lib/solonSculpture';

const SOLON_ORB_API = `
var sculpture = load("lib/solonSculpture");

root.StashSolonOrb = {
    // buildSculptureMesh(size, time, turn, pose, energy) -> { vertices, colors, indices }
    buildSculptureMesh: sculpture.buildSculptureMesh,
    // Per-state pose targets (connecting, listening, processing, speaking, idle, error).
    POSES: sculpture.SCULPTURE_POSES
};
`;

function buildSolonOrb() {
    const { modules, files } = collectMoneyScoreGraph(SOLON_ORB_ENTRY);
    const sources = Object.keys(files)
        .sort()
        .map((id) => ` *   ${files[id]}`)
        .join('\n');
    const preamble = [
        ' * GENERATED FILE. DO NOT EDIT.',
        ` * Regenerate with: ${REGENERATE}`,
        ' *',
        ' * The Stash app\'s Solon orb geometry for the website: window.StashSolonOrb.',
        ' * Same lib file the call screen draws from, transpiled unchanged, so the',
        ' * site\'s orb is the app\'s orb. Edit the lib file, then regenerate.',
        ' *',
        ' * Sources:',
        sources,
    ].join('\n');
    return emitBundle({ preamble, modules, entry: SOLON_ORB_API });
}

// ---------------------------------------------------------------------------

function build() {
    return {
        'money-score.js': buildMoneyScore(),
        'qr.js': buildQr(),
        'solon-orb.js': buildSolonOrb(),
    };
}

function main(argv) {
    const check = argv.includes('--check');
    const outputs = build();
    const stale = [];

    for (const [name, contents] of Object.entries(outputs)) {
        const target = path.join(OUT_DIR, name);
        const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
        if (current === contents) continue;
        if (check) {
            stale.push(path.relative(ROOT, target));
        } else {
            fs.mkdirSync(OUT_DIR, { recursive: true });
            fs.writeFileSync(target, contents);
            console.log(`wrote ${path.relative(ROOT, target)} (${contents.length} bytes)`);
        }
    }

    if (check) {
        if (stale.length > 0) {
            console.error(`Stale site bundle(s): ${stale.join(', ')}\nRegenerate with: ${REGENERATE}`);
            return 1;
        }
        console.log('site bundles are up to date');
    }
    return 0;
}

module.exports = { build, OUT_DIR };

if (require.main === module) {
    try {
        process.exitCode = main(process.argv.slice(2));
    } catch (error) {
        console.error(error && error.message ? error.message : error);
        process.exitCode = 1;
    }
}
