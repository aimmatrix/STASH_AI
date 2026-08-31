#!/usr/bin/env node
/**
 * scripts/probe_places_price_coverage.mjs — how often does Google actually have
 * a real price for a food venue?
 *
 * WHY THIS EXISTS
 * ---------------
 * The Atlas Nearby card renders price from two Google fields (see
 * supabase/functions/gemini-proxy/nearby.ts):
 *   - `priceRange`  → real money, e.g. "£6–9 typical". The accurate path, and
 *                     the only one budgetGroup() can fit against exactly.
 *   - `priceLevel`  → a 0–4 tier, rendered as "££" glyphs, with the coarse
 *                     priceLevelCeiling() heuristic deciding budget fit.
 * A venue with neither shows "Price unavailable".
 *
 * Before adding a SECOND price source (a web search to fill or check those
 * gaps) the size of the gap has to be a measured number, not a hunch. The
 * production log line in nearby.ts measures it on real traffic but needs traffic
 * and a log window; this script answers the same question today, against a fixed
 * matrix of cities and queries, for a couple of dollars.
 *
 * IT COSTS REAL MONEY. `priceLevel`/`priceRange` in the field mask bill the call
 * at the Places Enterprise SKU (~$35 per 1,000 requests). The script therefore
 * prints its plan and the estimated spend and exits; it only fires with --run.
 *
 *   node scripts/probe_places_price_coverage.mjs               # plan + cost, spends nothing
 *   GOOGLE_PLACES_API_KEY=... node scripts/probe_places_price_coverage.mjs --run
 *   ... --run --json          # also dump per-venue rows for your own slicing
 *
 * FIDELITY NOTE: this mirrors the real request's field mask, radius and page
 * size, but sends no `includedType`. That matches the RELAXED retry in
 * nearby.ts, not the first category-typed attempt. The question here is what
 * fraction of food venues Google prices at all — deliberately not a measurement
 * of our own category inference.
 */

// Overridable so the counting and the table can be verified against a local
// stub without spending a penny — see the fixture run in the header docs.
const API = process.env.PLACES_API_URL ?? 'https://places.googleapis.com/v1/places:searchText';

/** Enterprise SKU, USD per 1,000 requests — for the cost estimate only. */
const USD_PER_1K = 35;

/** Mirrors SEARCH_RADIUS_M in supabase/functions/gemini-proxy/nearby.ts. */
const RADIUS_M = 3000;
const PAGE_SIZE = 15;

/**
 * A spread wide enough that one bad market can't carry the average. UK first
 * (the actual user base), then the destination-search cases and the markets
 * where Google's commercial data is thinnest — those are the ones that decide
 * whether a fallback source is worth building.
 */
const CITIES = [
    { name: 'London',     cc: 'GB', lat: 51.5074, lng: -0.1278 },
    { name: 'Manchester', cc: 'GB', lat: 53.4808, lng: -2.2426 },
    { name: 'Birmingham', cc: 'GB', lat: 52.4862, lng: -1.8904 },
    { name: 'New York',   cc: 'US', lat: 40.7128, lng: -74.0060 },
    { name: 'Paris',      cc: 'FR', lat: 48.8566, lng: 2.3522 },
    { name: 'Dubai',      cc: 'AE', lat: 25.2048, lng: 55.2708 },
    { name: 'Karachi',    cc: 'PK', lat: 24.8607, lng: 67.0011 },
    { name: 'Lagos',      cc: 'NG', lat: 6.5244,  lng: 3.3792 },
];

/** The shapes users actually type at Atlas, not a synthetic keyword list. */
const QUERIES = ['cheap lunch', 'coffee', 'dinner', 'sushi', 'halal food', 'breakfast'];

const FIELD_MASK = [
    'places.id',
    'places.displayName',
    'places.priceLevel',
    'places.priceRange',
].join(',');

/**
 * Classify ONE raw Google place. Deliberately reads the raw response rather
 * than importing nearby.ts's normalizer: that module is Deno, and counting the
 * raw fields separately is what surfaces `range_no_currency` below.
 */
function classify(p) {
    const startUnits = p?.priceRange?.startPrice?.units;
    const hasRange = startUnits != null;
    const hasCurrency = typeof p?.priceRange?.startPrice?.currencyCode === 'string';
    if (hasRange && hasCurrency) return 'range';
    // A range Google returns WITHOUT a currency code. nearby.ts drops these to
    // null on purpose ("? 6–9" can't be rendered honestly), so they land in the
    // card's glyph/unknown fallback even though Google did have a number. If
    // this bucket is large, that is a free fix — no second data source needed.
    if (hasRange) return 'range_no_currency';
    if (p?.priceLevel != null) return 'level_only';
    return 'none';
}

const EMPTY = () => ({ total: 0, range: 0, range_no_currency: 0, level_only: 0, none: 0 });

function tally(into, kind) {
    into.total++;
    into[kind]++;
}

function pct(n, total) {
    if (!total) return '  — ';
    return `${((n / total) * 100).toFixed(1).padStart(4)}%`;
}

function row(label, c) {
    return [
        label.padEnd(12),
        String(c.total).padStart(5),
        pct(c.range, c.total),
        pct(c.range_no_currency, c.total),
        pct(c.level_only, c.total),
        pct(c.none, c.total),
    ].join('  ');
}

async function search(apiKey, city, query) {
    const resp = await fetch(API, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': FIELD_MASK,
        },
        body: JSON.stringify({
            textQuery: query,
            pageSize: PAGE_SIZE,
            locationBias: {
                circle: { center: { latitude: city.lat, longitude: city.lng }, radius: RADIUS_M },
            },
        }),
    });
    if (!resp.ok) {
        const body = await resp.text().catch(() => '');
        // Google returns the useful part nested in JSON; slicing the raw body
        // truncated it mid-object and printed 200 characters of braces.
        let message = body.slice(0, 200);
        try {
            const parsed = JSON.parse(body);
            if (parsed?.error?.message) message = parsed.error.message;
        } catch { /* not JSON — keep the raw slice */ }
        const err = new Error(`HTTP ${resp.status} — ${message}`);
        // 400/401/403 mean the key itself is wrong, disabled, or restricted.
        // That will not fix itself on the next city, so it aborts the run
        // rather than repeating the same failure once per search.
        err.fatal = resp.status === 400 || resp.status === 401 || resp.status === 403;
        throw err;
    }
    const data = await resp.json();
    return Array.isArray(data?.places) ? data.places : [];
}

/**
 * Google API keys are 39 chars, "AIza"-prefixed. Checked BEFORE the first call
 * so an unset-but-present value (the classic: pasting the literal `...` out of
 * a command example) is caught in front of the API instead of by it.
 */
function looksLikeGoogleKey(k) {
    return /^AIza[0-9A-Za-z_-]{35}$/.test(k);
}

async function main() {
    const args = process.argv.slice(2);
    const run = args.includes('--run');
    const wantJson = args.includes('--json');
    const calls = CITIES.length * QUERIES.length;

    if (!run) {
        console.log(`\nPlaces price-coverage probe — PLAN ONLY (nothing spent)\n`);
        console.log(`  cities   ${CITIES.length}  (${CITIES.map((c) => c.name).join(', ')})`);
        console.log(`  queries  ${QUERIES.length}  (${QUERIES.join(', ')})`);
        console.log(`  calls    ${calls}  x up to ${PAGE_SIZE} venues each`);
        console.log(`  cost     ~$${((calls / 1000) * USD_PER_1K).toFixed(2)} at the Enterprise SKU ($${USD_PER_1K}/1k)\n`);
        console.log(`Re-run with --run to execute:\n`);
        console.log(`  GOOGLE_PLACES_API_KEY=... node scripts/probe_places_price_coverage.mjs --run\n`);
        return;
    }

    const apiKey = process.env.GOOGLE_PLACES_API_KEY;
    if (!apiKey) {
        console.error('GOOGLE_PLACES_API_KEY is not set. It is the same key the gemini-proxy edge function uses.');
        process.exit(1);
    }
    if (!looksLikeGoogleKey(apiKey) && !args.includes('--skip-key-check')) {
        console.error(`\nGOOGLE_PLACES_API_KEY is set, but does not look like a Google API key.`);
        console.error(`  got: ${apiKey.length} chars starting "${apiKey.slice(0, 4)}"`);
        console.error(`  expected: 39 chars starting "AIza"\n`);
        console.error(`If you copied the example command literally, the "..." came with it.`);
        console.error(`Get the real key from Google Cloud Console > APIs & Services > Credentials`);
        console.error(`(it is the same key set as GOOGLE_PLACES_API_KEY in the Supabase edge`);
        console.error(`function secrets; "supabase secrets list" shows only a hash, not the value).\n`);
        console.error(`Pass --skip-key-check to try anyway.\n`);
        process.exit(1);
    }

    const byCity = new Map(CITIES.map((c) => [c.name, EMPTY()]));
    const byQuery = new Map(QUERIES.map((q) => [q, EMPTY()]));
    const overall = EMPTY();
    const rows = [];
    const failures = [];

    for (const city of CITIES) {
        for (const query of QUERIES) {
            process.stderr.write(`  ${city.name} / ${query} ... `);
            let places;
            try {
                places = await search(apiKey, city, query);
            } catch (e) {
                process.stderr.write('FAILED\n');
                if (e.fatal) {
                    console.error(`\nAborting after the first fatal error — every remaining`);
                    console.error(`search would fail the same way.\n`);
                    console.error(`  ${e.message}\n`);
                    process.exit(1);
                }
                failures.push(`${city.name} / ${query}: ${e.message}`);
                continue;
            }
            for (const p of places) {
                const kind = classify(p);
                tally(byCity.get(city.name), kind);
                tally(byQuery.get(query), kind);
                tally(overall, kind);
                if (wantJson) {
                    rows.push({
                        city: city.name,
                        cc: city.cc,
                        query,
                        name: p?.displayName?.text ?? null,
                        kind,
                        price_level: p?.priceLevel ?? null,
                        currency: p?.priceRange?.startPrice?.currencyCode ?? null,
                    });
                }
            }
            process.stderr.write(`${places.length} venues\n`);
        }
    }

    const head = ['', 'venues', ' range', 'no-cur', ' level', '  none'];
    console.log(`\n${head[0].padEnd(12)}  ${head[1].padStart(5)}  ${head.slice(2).join('  ')}`);
    console.log('-'.repeat(52));
    for (const c of CITIES) console.log(row(c.name, byCity.get(c.name)));
    console.log('-'.repeat(52));
    for (const q of QUERIES) console.log(row(q, byQuery.get(q)));
    console.log('-'.repeat(52));
    console.log(row('ALL', overall));

    const gap = overall.level_only + overall.none + overall.range_no_currency;
    console.log(`\nVenues with NO usable money figure: ${gap}/${overall.total} (${pct(gap, overall.total).trim()})`);
    console.log(`  of which Google DID have a range but no currency code: ${overall.range_no_currency}`);
    console.log(`  (that sub-bucket is a fix in nearby.ts, not a missing data source)\n`);

    if (failures.length) {
        console.log(`${failures.length} search(es) failed:`);
        for (const f of failures) console.log(`  ${f}`);
        console.log('');
    }
    if (wantJson) console.log(JSON.stringify(rows, null, 2));
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
