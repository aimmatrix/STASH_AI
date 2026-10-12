/**
 * Every property a dashboard or scorecard query reads must be a name the
 * analytics catalogue knows (final_design §F.2): a prop of some canonical
 * event, an app / occurrence property, or a frozen legacy name in
 * scripts/posthog/legacyPropertyKeys.json. A query that reads a misspelt or
 * deleted property returns an honest-looking zero, so this fails with the file
 * and the property instead.
 *
 * Runs against the frozen sample (__tests__/fixtures/catalogue.sample.json) so
 * it works before the generated catalogue exists, and again against
 * docs/analytics/catalogue.json when that file is present.
 */

import fs from 'node:fs';
import path from 'node:path';

/* eslint-disable @typescript-eslint/no-var-requires */
type Catalogue = {
  canonical_events: Record<string, { props: Record<string, unknown> }>;
  app_properties: string[];
  occurrence_properties: string[];
  [key: string]: unknown;
};
const ROOT = path.join(__dirname, '..');
const H = require('../scripts/posthog/lib.cjs') as Record<string, (...args: unknown[]) => string>;
const L = require('../scripts/posthog/launchQueries.cjs') as {
  launchDashboardPlan: (p: unknown) => { items: Array<{ hogql?: string }> };
};
const EJ = require('../scripts/posthog/expenseJourneyQueries.cjs') as {
  CHARTS: Record<string, () => string>;
  privacyGuardSql: (catalogue: unknown) => string;
  scorecardExpenseJourneysSql: () => string;
  scorecardCoverageSql: () => string;
};
const LEGACY_KEYS = require('../scripts/posthog/legacyPropertyKeys.json') as string[];
const SAMPLE = require('./fixtures/catalogue.sample.json') as Catalogue;
const registry = require('../lib/analyticsFeatures.json');
const REAL_CATALOGUE = path.join(ROOT, 'docs', 'analytics', 'catalogue.json');

const PROP_RE = /(?:person\.)?properties\.(\$?[A-Za-z_][A-Za-z0-9_]*)/g;
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const SCORECARD = 'scripts/ops/scorecard';
const HOGQL_FILES = fs.readdirSync(path.join(ROOT, SCORECARD)).filter((f) => f.endsWith('.hogql')).sort().map((f) => `${SCORECARD}/${f}`);

/** Query sources: the files themselves and the SQL their builders generate. */
function sources(catalogue: Catalogue): Array<{ file: string; text: string }> {
  const notInternal = H.notInternalSql();
  const files = [
    'scripts/posthog/lib.cjs',
    'scripts/posthog/launchQueries.cjs',
    'scripts/posthog/expenseJourneyQueries.cjs',
    'scripts/posthog/setup.mjs',
    ...HOGQL_FILES,
  ].map((file) => ({ file, text: read(file) }));
  const generated = [
    { file: 'lib.cjs (generated)', text: [
      H.featureExpr(registry), H.sellFunnelSql(), H.sellFunnelSqlV2(), H.featureReachSql(registry), H.retentionByFirstFeatureSql(registry),
      H.appSql(), H.realSql(), H.signedInSql(), H.populationExpr(), H.v2Sql(), H.prodV2Sql(), H.prodAnySql(), H.localTimeExpr(),
      H.clockOkSql(), H.rcProdSql(), H.canonicalFilterSql(), H.osExpr(),
    ].join('\n') },
    { file: 'launchQueries.cjs (generated)', text: L.launchDashboardPlan({ registry, notInternal }).items.map((i) => i.hogql ?? '').join('\n') },
    ...Object.entries(EJ.CHARTS).map(([id, fn]) => ({ file: `expenseJourneyQueries.cjs ${id} (generated)`, text: fn() })),
    { file: 'expenseJourneyQueries.cjs H3 (generated)', text: EJ.privacyGuardSql(catalogue) },
    { file: 'expenseJourneyQueries.cjs scorecard (generated)', text: `${EJ.scorecardExpenseJourneysSql()}\n${EJ.scorecardCoverageSql()}` },
  ];
  return [...files, ...generated];
}

/** Names a query may read. `$`-prefixed SDK names are allowed only when listed explicitly (no `$*` wildcard). */
function allowedNames(catalogue: Catalogue): Set<string> {
  return new Set([
    ...Object.values(catalogue.canonical_events).flatMap((e) => Object.keys(e.props)),
    ...catalogue.app_properties,
    ...catalogue.occurrence_properties,
    ...LEGACY_KEYS,
  ]);
}

/** `<file>: properties.<name>` for every name the catalogue does not know. */
function unknownProperties(catalogue: Catalogue, list = sources(catalogue)): string[] {
  const allowed = allowedNames(catalogue);
  const out = new Set<string>();
  for (const { file, text } of list) {
    for (const m of text.matchAll(PROP_RE)) if (!allowed.has(m[1])) out.add(`${file}: properties.${m[1]}`);
  }
  return [...out].sort();
}

describe('legacyPropertyKeys.json', () => {
  it('is a sorted list of unique property names', () => {
    expect(Array.isArray(LEGACY_KEYS)).toBe(true);
    expect(LEGACY_KEYS.every((k) => typeof k === 'string' && /^\$?[A-Za-z_][A-Za-z0-9_]*$/.test(k))).toBe(true);
    expect([...new Set(LEGACY_KEYS)].sort()).toEqual(LEGACY_KEYS);
  });

  it('lists every $-prefixed SDK property the queries read (no wildcard)', () => {
    const sdk = new Set<string>();
    for (const { text } of sources(SAMPLE)) for (const m of text.matchAll(PROP_RE)) if (m[1].startsWith('$')) sdk.add(m[1]);
    const explicit = new Set([...LEGACY_KEYS, ...SAMPLE.app_properties]);
    expect([...sdk].filter((k) => !explicit.has(k))).toEqual([]);
    for (const k of ['$lib', '$screen_name', '$app_build', '$timezone', '$geoip_country_code']) expect(LEGACY_KEYS).toContain(k);
  });
});

describe('every property a query reads is in the catalogue or the frozen legacy list', () => {
  it('against the sample catalogue', () => {
    expect(unknownProperties(SAMPLE)).toEqual([]);
  });

  const realExists = fs.existsSync(REAL_CATALOGUE);
  (realExists ? it : it.skip)('against docs/analytics/catalogue.json', () => {
    const real = JSON.parse(fs.readFileSync(REAL_CATALOGUE, 'utf8')) as Catalogue;
    expect(unknownProperties(real)).toEqual([]);
  });

  (realExists ? it : it.skip)('the sample is a faithful subset of the generated catalogue', () => {
    const real = JSON.parse(fs.readFileSync(REAL_CATALOGUE, 'utf8')) as Catalogue;
    for (const [name, spec] of Object.entries(SAMPLE.canonical_events)) {
      expect({ name, props: Object.keys(spec.props).sort() }).toEqual({ name, props: Object.keys(real.canonical_events[name]?.props ?? {}).sort() });
    }
    expect(SAMPLE.app_properties).toEqual(real.app_properties);
    expect(SAMPLE.occurrence_properties).toEqual(real.occurrence_properties);
  });

  it('names the file and the property when a query reads an unknown name', () => {
    const fake = [{ file: 'scripts/posthog/fake.cjs', text: "SELECT toString(properties.merchant_name), person.properties.email_addr FROM events" }];
    expect(unknownProperties(SAMPLE, fake)).toEqual([
      'scripts/posthog/fake.cjs: properties.email_addr',
      'scripts/posthog/fake.cjs: properties.merchant_name',
    ]);
  });
});

describe('no query reads a name the design deleted', () => {
  // Names the earlier metrics design proposed and final_design removed. `method`
  // is allowed only in acquisition_first_opens.hogql, where it is the live legacy
  // `attribution_recorded.method` property, not the deleted expense one.
  const DELETED_PROPS = ['schema_v', 'env', 'platform', 'flow_id', 'method', 'failure_class', 'logging_delay_band'];
  const EXEMPT: Record<string, string[]> = { [`${SCORECARD}/acquisition_first_opens.hogql`]: ['method'] };

  it.each(sources(SAMPLE).map((s) => [s.file, s.text]))('%s', (file, text) => {
    const hits = [...text.matchAll(PROP_RE)]
      .map((m) => m[1])
      .filter((name) => DELETED_PROPS.includes(name) && !(EXEMPT[file] ?? []).includes(name));
    expect(hits).toEqual([]);
    expect(text).not.toMatch(/\bmoney_task_completed\b/);
  });
});
