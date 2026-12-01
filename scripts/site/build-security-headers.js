#!/usr/bin/env node
/**
 * Writes the security headers for stashai.co.uk into the `headers` list of
 * marketing-site/vercel.json. This script owns that whole list.
 *
 *   node scripts/site/build-security-headers.js           write vercel.json
 *   node scripts/site/build-security-headers.js --check   exit 1 if it is stale
 *
 * What every page of the site gets: no MIME sniffing, no framing by other sites,
 * no camera / microphone / location / payment APIs, its own browsing group, and a
 * Content-Security-Policy that names every place the page may load from or send to.
 *
 * Two pages handle secrets, so only their exact scripts may run there (a SHA-256
 * of each inline script, computed here):
 *   /reset-password   carries a password-recovery token in the URL
 *   /audit            holds a session token and reads a bank statement
 * /audit also loads a few script files; it may load exactly those files from
 * stashai.co.uk and nothing else from this domain (other paths here, like the
 * pay server's /assets/split.*, are answered by another server). On a preview
 * or vercel.app address those files are blocked, so test /audit on the live domain.
 * EDITING AN INLINE SCRIPT ON EITHER PAGE CHANGES ITS HASH. Run this script again
 * afterwards, or the browser will refuse to run the edited script on the live
 * site. __tests__/siteSecurityHeaders.test.ts fails until you do.
 *
 * The other pages change often, so they allow their own inline scripts but still
 * only load scripts from this site. A new outside host (a font, an API, an
 * analytics script) must be added to the lists below or the browser blocks it;
 * the same test catches a host that is used in a page but missing here.
 *
 * Paths that vercel.json forwards to another server (the pay and request pages)
 * are left alone: that server sends its own, stricter headers.
 *
 * Strict-Transport-Security is NOT set here on purpose. Vercel already sends it
 * for this domain. Adding includeSubDomains or preload would break
 * links.stashai.co.uk (Resend click tracking), which has no HTTPS certificate.
 */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SITE_DIR = path.join(__dirname, '..', '..', 'marketing-site');
const VERCEL_JSON = path.join(SITE_DIR, 'vercel.json');

/** The addresses the site is served at; exact script files on /audit are allowed from these. */
const SITE_ORIGINS = ['https://stashai.co.uk', 'https://www.stashai.co.uk'];
const SUPABASE = 'https://inilmwnucqhxdnznlidt.supabase.co';
const SIGNUP_API = 'https://stash-assistant-production.up.railway.app';
const FONT_CSS = ['https://fonts.googleapis.com', 'https://api.fontshare.com'];
const FONT_FILES = ['https://fonts.gstatic.com', 'https://cdn.fontshare.com'];

/** Pages where only hashed inline scripts may run: URL prefix -> the file served there. */
const STRICT_PAGES = {
    'reset-password': 'reset-password.html',
    audit: 'audit.html',
};

function sha256(text) {
    return `'sha256-${crypto.createHash('sha256').update(text, 'utf8').digest('base64')}'`;
}

/** Every inline script the browser would run (JSON-LD and other data blocks are not run). */
function inlineScripts(html) {
    const out = [];
    const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = re.exec(html))) {
        const attrs = m[1];
        if (/\bsrc\s*=/i.test(attrs)) continue;
        const type = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs) || [])[1] || '';
        if (type && !/^(module|importmap|text\/javascript|application\/javascript)$/i.test(type)) continue;
        out.push(m[2]);
    }
    return out;
}

function scriptHashes(file) {
    const html = fs.readFileSync(path.join(SITE_DIR, file), 'utf8');
    if (html.includes('\r')) throw new Error(`${file} has CRLF line endings; hashes would not match what the browser sees`);
    return inlineScripts(html).map(sha256);
}

/** Each same-site script file a page loads, as a full URL on every site address. */
function scriptFiles(file) {
    const html = fs.readFileSync(path.join(SITE_DIR, file), 'utf8');
    const out = [];
    for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) {
        const src = m[1];
        if (/^https?:\/\//i.test(src)) continue; // outside hosts are checked by the test
        if (!src.startsWith('/')) throw new Error(`${file} loads ${src}; use an absolute path (/js/...) so the policy can name it`);
        for (const origin of SITE_ORIGINS) out.push(origin + src.split(/[?#]/)[0]);
    }
    return out;
}

function csp(directives) {
    return Object.entries(directives)
        .map(([name, values]) => (values.length ? `${name} ${values.join(' ')}` : name))
        .join('; ');
}

const COMMON = {
    'default-src': ["'none'"],
    'style-src': ["'self'", "'unsafe-inline'", ...FONT_CSS],
    'font-src': ["'self'", ...FONT_FILES],
    'manifest-src': ["'self'"],
    'frame-ancestors': ["'none'"],
    'base-uri': ["'none'"],
    'upgrade-insecure-requests': [],
};

function policies() {
    return {
        // Marketing, invite, sign-up and legal pages.
        site: csp({
            ...COMMON,
            'script-src': ["'self'", "'unsafe-inline'"],
            'img-src': ["'self'", 'data:', 'blob:', SUPABASE],
            'media-src': ["'self'"],
            'connect-src': ["'self'", SUPABASE, 'https://itunes.apple.com', SIGNUP_API],
            'form-action': ["'self'", 'https://buy.stripe.com'],
        }),
        // The 3D pet: a WebAssembly mesh decoder in a worker, and PostHog page analytics.
        pet: csp({
            ...COMMON,
            'script-src': ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'", 'https://eu-assets.i.posthog.com'],
            'worker-src': ['blob:'],
            'img-src': ["'self'", 'data:', 'blob:'],
            'media-src': ["'self'"],
            'connect-src': ["'self'", 'https://eu.i.posthog.com', 'https://eu-assets.i.posthog.com'],
            'form-action': ["'none'"],
        }),
        'reset-password': csp({
            ...COMMON,
            'script-src': scriptHashes(STRICT_PAGES['reset-password']),
            'img-src': ["'self'", 'data:'],
            'form-action': ["'none'"],
        }),
        audit: csp({
            ...COMMON,
            'script-src': [...scriptFiles(STRICT_PAGES.audit), ...scriptHashes(STRICT_PAGES.audit)],
            'img-src': ["'self'", 'data:', 'blob:'],
            'connect-src': ["'self'", SUPABASE, 'https://itunes.apple.com'],
            'form-action': ["'self'"],
        }),
    };
}

/** The fixed start of each rewrite that goes to another server, as a regex fragment. */
function forwardedPrefixes(config) {
    return (config.rewrites || [])
        .filter((r) => /^https?:\/\//.test(r.destination))
        .map((r) => r.source.replace(/^\//, '').split(/[:(*]/)[0].replace(/[.+?^${}|[\]\\]/g, '\\$&'))
        .filter((prefix, i, all) => prefix && all.indexOf(prefix) === i);
}

function header(key, value) {
    return { key, value };
}

function build(config = JSON.parse(fs.readFileSync(VERCEL_JSON, 'utf8'))) {
    const forwarded = forwardedPrefixes(config);
    const p = policies();
    const not = (prefixes) => `/((?!${prefixes.join('|')}).*)`;
    // Each path matches exactly one Content-Security-Policy rule.
    const special = [...Object.keys(STRICT_PAGES), 'pet'];
    return [
        {
            source: not(forwarded),
            headers: [
                header('X-Content-Type-Options', 'nosniff'),
                header('X-Frame-Options', 'DENY'),
                header('Cross-Origin-Opener-Policy', 'same-origin'),
                header('Permissions-Policy', 'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), browsing-topics=()'),
            ],
        },
        {
            source: not([...forwarded, ...special]),
            headers: [
                header('Content-Security-Policy', p.site),
                header('Referrer-Policy', 'strict-origin-when-cross-origin'),
            ],
        },
        {
            source: '/reset-password(.*)',
            headers: [
                header('Content-Security-Policy', p['reset-password']),
                header('Referrer-Policy', 'no-referrer'),
                header('X-Robots-Tag', 'noindex, nofollow'),
                header('Cache-Control', 'no-store'),
            ],
        },
        {
            source: '/audit(.*)',
            headers: [
                header('Content-Security-Policy', p.audit),
                header('Referrer-Policy', 'no-referrer'),
            ],
        },
        {
            source: '/audit/(.*)',
            headers: [header('X-Robots-Tag', 'noindex, nofollow')],
        },
        {
            source: '/pet(.*)',
            headers: [
                header('Content-Security-Policy', p.pet),
                header('Referrer-Policy', 'strict-origin-when-cross-origin'),
                header('X-Robots-Tag', 'noindex, nofollow'),
            ],
        },
        ...['apple-app-site-association', 'assetlinks.json'].map((name) => ({
            source: `/.well-known/${name}`,
            headers: [header('Content-Type', 'application/json'), header('Cache-Control', 'public, max-age=3600')],
        })),
    ];
}

function render(config, headers) {
    return `${JSON.stringify({ ...config, headers }, null, 2)}\n`;
}

module.exports = { build, inlineScripts, scriptFiles, forwardedPrefixes, STRICT_PAGES, SITE_DIR, VERCEL_JSON };

if (require.main === module) {
    const current = fs.readFileSync(VERCEL_JSON, 'utf8');
    const config = JSON.parse(current);
    const next = render(config, build(config));
    if (process.argv.includes('--check')) {
        if (next !== current) {
            console.error('marketing-site/vercel.json headers are stale. Run: node scripts/site/build-security-headers.js');
            process.exit(1);
        }
        console.log('marketing-site/vercel.json headers are up to date.');
    } else {
        fs.writeFileSync(VERCEL_JSON, next);
        console.log('Wrote the headers list in marketing-site/vercel.json');
    }
}
