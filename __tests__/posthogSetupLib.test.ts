/**
 * Guards the pure helpers behind scripts/posthog/setup.mjs.
 *
 * The script generates its HogQL feature mapping from lib/analyticsFeatures.json
 * at runtime, so these tests check the generated SQL keeps the same semantics as
 * lib/analyticsFeatures.ts: longest screen prefix wins, every feature is
 * represented, and the .env fallback reads real-world files.
 */

/* eslint-disable @typescript-eslint/no-var-requires */
const lib = require('../scripts/posthog/lib.cjs') as {
  screenExpr: (registry: unknown, snExpr?: string) => string;
  screenRuleCondition: (prefix: string, snExpr: string) => string;
  sortedScreenRules: (registry: unknown) => Array<[string, string]>;
  featureListArray: (registry: unknown) => string;
  featureIds: (registry: unknown) => string[];
  eventExpr: (registry: unknown) => string;
  areaExpr: (registry: unknown, featureExpression: string) => string;
  featureExpr: (registry: unknown) => string;
  propertyFeatureExpr: (registry: unknown) => string;
  baseEventFilterSql: () => string;
  matchesBaseEventFilter: (event: string | null | undefined) => boolean;
  parseEnvFile: (text: string) => Record<string, string>;
  notInternalSql: (regex?: string) => string;
  INTERNAL_EMAIL_REGEX: string;
};

const registry = require('../lib/analyticsFeatures.json') as {
  areas: Record<string, string>;
  features: Record<string, string>;
  events: Record<string, string>;
  screens: Array<[string, string]>;
};

describe('screen expression', () => {
  const sql = lib.screenExpr(registry, 'sn');

  it('orders rules longest-prefix-first', () => {
    const rules = lib.sortedScreenRules(registry);
    for (let i = 1; i < rules.length; i += 1) {
      expect(rules[i - 1][0].length).toBeGreaterThanOrEqual(rules[i][0].length);
    }
    const lengths = rules.map((r) => r[0].length);
    expect(lengths[0]).toBe(Math.max(...lengths));
  });

  it('places /join-goal before /join so the longer prefix wins', () => {
    // Synthetic registry: the real screens list is re-keyed as routes change,
    // so the ordering guarantee is tested against fixed rules, not the JSON.
    const fixture = {
      screens: [
        ['/join', 'referral'],
        ['/join-goal', 'goals'],
        ['/', 'dashboard'],
      ],
    };
    const generated = lib.screenExpr(fixture, 'sn');
    const joinGoal = generated.indexOf("sn = '/join-goal'");
    const join = generated.indexOf("sn = '/join'");
    expect(joinGoal).toBeGreaterThanOrEqual(0);
    expect(join).toBeGreaterThanOrEqual(0);
    expect(joinGoal).toBeLessThan(join);
    // root is the shortest rule, so it sorts last
    expect(generated.indexOf("sn = '/'")).toBeGreaterThan(join);
  });

  it('treats /join as a closed prefix so /join-goal cannot match it', () => {
    const cond = lib.screenRuleCondition('/join', 'sn');
    expect(cond).toBe("(sn = '/join' or startsWith(sn, '/join/'))");
    expect(cond).not.toContain("startsWith(sn, '/join')");
  });

  it('treats trailing - and / rules as open prefixes', () => {
    expect(lib.screenRuleCondition('/plaid-', 'sn')).toBe("startsWith(sn, '/plaid-')");
    expect(lib.screenRuleCondition('/onboarding/', 'sn')).toBe("startsWith(sn, '/onboarding/')");
  });

  it('matches the root route exactly only', () => {
    expect(lib.screenRuleCondition('/', 'sn')).toBe("sn = '/'");
  });

  it('emits one branch per screen rule plus an empty default', () => {
    // Each rule contributes exactly one `, 'feature',`-style tail; count commas
    // at branch boundaries via the rule count instead.
    for (const [prefix] of registry.screens) {
      expect(sql).toContain(lib.screenRuleCondition(prefix, 'sn'));
    }
    expect(sql.trimEnd().endsWith(')')).toBe(true);
  });
});

describe('feature list + mapping', () => {
  it('includes every registry feature in the literal array', () => {
    const array = lib.featureListArray(registry);
    for (const id of Object.keys(registry.features)) {
      expect(array).toContain(`'${id}'`);
    }
    // and nothing extra
    const found = array.replace(/^\[|\]$/g, '').split(', ').map((s) => s.replace(/'/g, ''));
    expect(found.sort()).toEqual(Object.keys(registry.features).sort());
  });

  it('maps every registry event in the transform() call', () => {
    const sql = lib.eventExpr(registry);
    for (const name of Object.keys(registry.events)) {
      expect(sql).toContain(`'${name}'`);
    }
  });

  it('maps every feature to an area', () => {
    const sql = lib.areaExpr(registry, 'f');
    for (const area of new Set(Object.values(registry.features))) {
      expect(sql).toContain(`'${area}'`);
    }
  });

  it('gates properties.feature through the registry rather than trusting it raw', () => {
    // Historical rows carry free text in `feature` (pro_gate_viewed sent 'Solon
    // call'), so the raw property must never reach the coalesce result.
    const gated = lib.propertyFeatureExpr(registry);
    expect(gated).toContain('transform(coalesce(toString(properties.feature)');
    expect(gated.startsWith('nullIf(transform(')).toBe(true);

    const sql = lib.featureExpr(registry);
    expect(sql).toContain(gated);
    // the un-gated form must be gone
    expect(sql).not.toContain("nullIf(coalesce(toString(properties.feature), ''), '')");

    // transform maps each known id to itself, so unknown text falls through.
    const list = lib.featureListArray(registry);
    expect(gated.split(list).length - 1).toBe(2);
  });

  it('prefers the feature property, then event name, then screen, then other', () => {
    const sql = lib.featureExpr(registry);
    const propIdx = sql.indexOf('properties.feature');
    const eventIdx = sql.indexOf('transform(event');
    const screenIdx = sql.indexOf("event = '$screen'");
    expect(propIdx).toBeLessThan(eventIdx);
    expect(eventIdx).toBeLessThan(screenIdx);
    expect(sql.trimEnd().endsWith(')')).toBe(true);
    expect(sql).toContain("'other'");
  });
});

describe('base event filter', () => {
  it('keeps $screen but drops other PostHog system events', () => {
    expect(lib.baseEventFilterSql()).toBe("(not startsWith(event, '$') or event = '$screen')");
    expect(lib.matchesBaseEventFilter('$screen')).toBe(true);
    expect(lib.matchesBaseEventFilter('$app_opened')).toBe(false);
    expect(lib.matchesBaseEventFilter('$identify')).toBe(false);
    expect(lib.matchesBaseEventFilter('$feature_flag_called')).toBe(false);
    expect(lib.matchesBaseEventFilter('goal_created')).toBe(true);
  });

  it('keeps every registry event', () => {
    for (const name of Object.keys(registry.events)) {
      expect(lib.matchesBaseEventFilter(name)).toBe(true);
    }
  });
});

describe('internal account filter', () => {
  it('escapes backslashes for the SQL literal', () => {
    const sql = lib.notInternalSql();
    expect(sql).toContain('not match(coalesce(person.properties.email');
    expect(sql).toContain('matrixm\\\\.u123');
    expect(lib.INTERNAL_EMAIL_REGEX).toContain('@example');
  });
});

describe('parseEnvFile', () => {
  it('handles quotes, comments, export and blank lines', () => {
    const parsed = lib.parseEnvFile(
      [
        '# a comment',
        '',
        'PLAIN=abc123',
        'DOUBLE="with spaces"',
        "SINGLE='sq value'",
        'export EXPORTED=exp',
        'TRAILING=value # not part of it',
        'QUOTED_HASH="keep # this"',
        'EQUALS=a=b=c',
        'NOEQ',
        '  SPACED  =  padded  ',
      ].join('\n'),
    );
    expect(parsed).toEqual({
      PLAIN: 'abc123',
      DOUBLE: 'with spaces',
      SINGLE: 'sq value',
      EXPORTED: 'exp',
      TRAILING: 'value',
      QUOTED_HASH: 'keep # this',
      EQUALS: 'a=b=c',
      SPACED: 'padded',
    });
    expect(parsed.NOEQ).toBeUndefined();
  });

  it('returns an empty object for empty input', () => {
    expect(lib.parseEnvFile('')).toEqual({});
  });
});
