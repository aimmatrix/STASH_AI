/**
 * Guards the pure rules + formatting behind scripts/posthog/digest.mjs: the
 * thresholds (low reach / fix / improve / double down), feature availability
 * (a feature that is not live is never judged), the small-sample flag sized by
 * the feature's own people, and that a digest never prints ids or emails.
 */

/* eslint-disable @typescript-eslint/no-var-requires */
type Finding = { verdict: string; n: number; text: string };
const d = require('../scripts/posthog/digestRules.cjs') as {
  RULES: Record<string, number>;
  people: (n: number) => string;
  smallSample: (n: number) => boolean;
  sampleTag: (n: number) => string;
  fmt: (x: number, digits?: number) => string;
  weekOverWeek: (cur: number, prev: number, unit?: string) => string;
  toObjects: (columns: string[], results: unknown[][]) => Record<string, unknown>[];
  classifyUnused: (a: { reachPct: number; daysSinceFirstSeen: number | null; availability?: string }) => string | null;
  classifyRage: (a: { people: number }) => string | null;
  classifyExit: (a: { exitRatio: number; sessionsEnded: number }) => string | null;
  classifyOneAndDone: (a: { feature: string; reachPct: number; pctOneAndDone: number }) => string | null;
  classifyLift: (a: { feature: string; vsBaseline: number }) => string | null;
  regionLine: (rows: { weeks_ago: number; region: string; people: number }[] | undefined) => string | null;
  biggestOnboardingDrop: (rows: Array<{ step: string; users: number }>) => {
    from: string;
    to: string;
    lost: number;
  } | null;
  unusedFinding: (row: Record<string, unknown>, days: number | null, active: number, availability?: string) => Finding | null;
  rageFinding: (row: Record<string, unknown>) => Finding | null;
  exitFinding: (row: Record<string, unknown>) => Finding | null;
  oneAndDoneFinding: (row: Record<string, unknown>) => Finding | null;
  liftFinding: (row: Record<string, unknown>) => Finding | null;
  findingLines: (findings: Finding[], limit?: number) => string[];
  buildDigest: (data: Record<string, unknown>, opts: { date: string; failures?: string[] }) => string;
};

describe('small sample', () => {
  it('flags fewer than 10 people', () => {
    expect(d.smallSample(9)).toBe(true);
    expect(d.smallSample(10)).toBe(false);
    expect(d.smallSample(0)).toBe(true);
    expect(d.sampleTag(3)).toBe(' (small sample)');
    expect(d.sampleTag(40)).toBe('');
  });

  it('treats junk as zero', () => {
    expect(d.smallSample(Number.NaN)).toBe(true);
    expect(d.people(1)).toBe('1 person');
    expect(d.people(2)).toBe('2 people');
  });
});

describe('weekOverWeek', () => {
  it('says up, down, flat, and handles no earlier data', () => {
    expect(d.weekOverWeek(30, 75)).toBe('down 60% (30 vs 75)');
    expect(d.weekOverWeek(33, 30)).toBe('up 10% (33 vs 30)');
    expect(d.weekOverWeek(30, 30)).toBe('flat (30 vs 30)');
    expect(d.weekOverWeek(5, 0)).toBe('new this week (5 vs 0)');
    expect(d.weekOverWeek(0, 0)).toBe('no activity in either week');
    expect(d.weekOverWeek(0.95, 0.84, ' min')).toContain('min');
  });
});

describe('classifyUnused (low reach = under 5% reach and not new; never a removal verdict)', () => {
  it('flags an old feature under 5% as low reach, never "remove"', () => {
    expect(d.classifyUnused({ reachPct: 1.3, daysSinceFirstSeen: 140 })).toBe('low_reach');
    expect(d.classifyUnused({ reachPct: 0, daysSinceFirstSeen: 30 })).toBe('low_reach');
    expect(d.classifyUnused({ reachPct: 0, daysSinceFirstSeen: 30, availability: 'live' })).toBe('low_reach');
  });

  it('only ever says unavailable for a feature that is not live', () => {
    for (const availability of ['off', 'unavailable']) {
      for (const reachPct of [0, 1.3, 5, 40]) {
        for (const daysSinceFirstSeen of [null, 0, 12, 30, 140]) {
          expect(d.classifyUnused({ reachPct, daysSinceFirstSeen, availability })).toBe('unavailable');
        }
      }
    }
  });

  it('does not flag at or above 5%', () => {
    expect(d.classifyUnused({ reachPct: 5, daysSinceFirstSeen: 200 })).toBeNull();
    expect(d.classifyUnused({ reachPct: 40, daysSinceFirstSeen: 200 })).toBeNull();
  });

  it('gives a new feature time, and asks about one nobody has ever used', () => {
    expect(d.classifyUnused({ reachPct: 1, daysSinceFirstSeen: 12 })).toBe('too_new');
    expect(d.classifyUnused({ reachPct: 0, daysSinceFirstSeen: null })).toBe('never_seen');
  });
});

describe('classifyRage / classifyExit', () => {
  it('needs 3 different people for a rage-tap fix', () => {
    expect(d.classifyRage({ people: 3 })).toBe('fix');
    expect(d.classifyRage({ people: 2 })).toBeNull();
  });

  it('needs 2x for an exit fix', () => {
    expect(d.classifyExit({ exitRatio: 2, sessionsEnded: 5 })).toBe('fix');
    expect(d.classifyExit({ exitRatio: 1.99, sessionsEnded: 5 })).toBeNull();
    expect(d.classifyExit({ exitRatio: 3, sessionsEnded: 0 })).toBeNull();
  });
});

describe('classifyOneAndDone / classifyLift', () => {
  it('improves a high-reach feature people do not return to', () => {
    expect(d.classifyOneAndDone({ feature: 'roast', reachPct: 27, pctOneAndDone: 91 })).toBe('improve');
    expect(d.classifyOneAndDone({ feature: 'roast', reachPct: 19, pctOneAndDone: 91 })).toBeNull();
    expect(d.classifyOneAndDone({ feature: 'roast', reachPct: 27, pctOneAndDone: 69 })).toBeNull();
  });

  it('ignores features that are one-and-done by design', () => {
    expect(d.classifyOneAndDone({ feature: 'onboarding', reachPct: 72, pctOneAndDone: 87 })).toBeNull();
    expect(d.classifyOneAndDone({ feature: 'auth', reachPct: 49, pctOneAndDone: 91 })).toBeNull();
    expect(d.classifyOneAndDone({ feature: 'pro_paywall', reachPct: 37, pctOneAndDone: 91 })).toBeNull();
  });

  it('doubles down at 2x baseline, notes 1.5x, ignores the baseline row itself', () => {
    expect(d.classifyLift({ feature: 'coach', vsBaseline: 3.9 })).toBe('double_down');
    expect(d.classifyLift({ feature: 'coach', vsBaseline: 2 })).toBe('double_down');
    expect(d.classifyLift({ feature: 'budgets', vsBaseline: 1.68 })).toBe('notable');
    expect(d.classifyLift({ feature: 'auth', vsBaseline: 1.1 })).toBeNull();
    expect(d.classifyLift({ feature: 'ALL', vsBaseline: 1 })).toBeNull();
    expect(d.classifyLift({ feature: 'platform', vsBaseline: 5 })).toBeNull();
  });
});

describe('biggestOnboardingDrop', () => {
  it('finds the largest step-to-step loss', () => {
    const drop = d.biggestOnboardingDrop([
      { step: 'welcome', users: 20 },
      { step: 'date', users: 18 },
      { step: 'score_intro', users: 6 },
      { step: 'reveal', users: 5 },
    ]);
    expect(drop).toMatchObject({ from: 'date', to: 'score_intro', lost: 12 });
  });

  it('is null when nobody drops', () => {
    expect(d.biggestOnboardingDrop([{ step: 'a', users: 3 }, { step: 'b', users: 3 }])).toBeNull();
    expect(d.biggestOnboardingDrop([])).toBeNull();
  });
});

describe('findings', () => {
  it('build one plain-English line with the number and a suggestion', () => {
    const f = d.unusedFinding(
      { feature: 'budgets', unique_users: 2, pct_of_active_users: 1.3 },
      140,
      158,
    ) as Finding;
    expect(f.verdict).toBe('low_reach');
    expect(f.text).toContain('2 people');
    expect(f.text).toContain('low reach in 30 days. Suggestion: check it is reachable and visible before any decision.');
    expect(f.text).not.toMatch(/remove/i);
    expect(f.text).not.toContain('\n');
  });

  it('sizes the small-sample tag by the feature\'s own people, not every active person', () => {
    const f = d.unusedFinding({ feature: 'budgets', unique_users: 2, pct_of_active_users: 1.3 }, 140, 158) as Finding;
    expect(f.n).toBe(2);
    expect(d.findingLines([f])[0]).toMatch(/^- \*\*Low reach \(not a removal signal\):\*\* .* \(small sample\)$/);
    const big = d.unusedFinding({ feature: 'budgets', unique_users: 40, pct_of_active_users: 4.9 }, 140, 900) as Finding;
    expect(big.n).toBe(40);
    expect(d.findingLines([big])[0]).not.toContain('(small sample)');
  });

  it('never judges a feature that is not live, and says why', () => {
    const f = d.unusedFinding({ feature: 'tax', unique_users: 2, pct_of_active_users: 1.3 }, 140, 158, 'off') as Finding;
    expect(f.verdict).toBe('unavailable');
    expect(f.text).toContain('not live for users (off)');
    expect(d.findingLines([f])).toEqual([`- **Not live:** ${f.text}`]);
  });

  it('explains an unlabelled tap instead of printing a placeholder', () => {
    const f = d.rageFinding({ element: '(unlabelled)', screen: '/', people: 15, bursts: 74 }) as Finding;
    expect(f.text).toContain('an unlabelled control on Home (/)');
    expect(f.text).toContain('tap labels');
    expect(d.rageFinding({ element: 'Chip', screen: '/x', people: 2, bursts: 4 })).toBeNull();
  });

  it('exit and one-and-done and lift findings carry their own counts', () => {
    const exit = d.exitFinding({ screen: '/onboarding', sessions_ended_here: 54, exit_ratio: 3.1, users: 55 }) as Finding;
    expect(exit.text).toContain('54 sessions');
    expect(exit.text).toContain('3.1x');
    const oad = d.oneAndDoneFinding({
      feature: 'roast', users: 43, pct_of_active_users: 27, pct_one_and_done: 91,
    }) as Finding;
    expect(oad.verdict).toBe('improve');
    const lift = d.liftFinding({ feature: 'coach', users: 10, vs_baseline: 3.9, returned_pct: 40 }) as Finding;
    expect(lift.verdict).toBe('double_down');
    expect(lift.text).toContain('not proof');
  });

  it('marks small-n findings and orders each group by sample size', () => {
    const lines = d.findingLines([
      { verdict: 'double_down', n: 4, text: 'small one.' },
      { verdict: 'double_down', n: 60, text: 'big one.' },
      { verdict: 'fix', n: 12, text: 'fix one.' },
    ]);
    expect(lines[0]).toBe('- **Fix:** fix one.');
    expect(lines[1]).toBe('- **Double down:** big one.');
    expect(lines[2]).toBe('- **Double down:** small one. (small sample)');
  });

  it('caps each group', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ verdict: 'low_reach', n: 100, text: `f${i}.` }));
    expect(d.findingLines(many, 4)).toHaveLength(4);
  });
});

describe('toObjects + buildDigest', () => {
  it('turns rows into objects', () => {
    expect(d.toObjects(['a', 'b'], [[1, 'x'], [2, 'y']])).toEqual([{ a: 1, b: 'x' }, { a: 2, b: 'y' }]);
  });

  const data = {
    headline: { active_users_7d: 30, active_users_prev_7d: 75, active_users_30d: 158 },
    sessions: [
      { weeks_ago: 0, sessions: 55, sessions_per_user: 1.83, median_session_minutes: 0.95 },
      { weeks_ago: 1, sessions: 134, sessions_per_user: 1.81, median_session_minutes: 0.84 },
    ],
    topScreens: [{ screen: '/', users: 76, delta: -3 }],
    unusedFeatures: [{ feature: 'tax', unique_users: 2, pct_of_active_users: 1.3 }],
    firstSeenDays: { tax: 140 },
    rage: [{ element: 'Chip', screen: '/onboarding', people: 4, bursts: 5 }],
    lift: [{ feature: 'ALL', users: 77, returned_pct: 10.4, vs_baseline: 1 }],
    touchpoints: [],
  };

  it('writes the headline and the five sections, in order', () => {
    const md = d.buildDigest(data, { date: '2026-09-29' });
    const order = ['## Headlines', '## Doing', '## Not doing', '## Clicking / rage taps', '## Helping', '## Fix / Improve / Low reach'];
    let at = -1;
    for (const h of order) {
      const i = md.indexOf(h);
      expect(i).toBeGreaterThan(at);
      at = i;
    }
    expect(md).toContain('Active people, last 7 days: **30**');
    expect(md).toContain('down 60%');
    expect(md).toContain('Home (/)');
  });

  it('says attribution is empty until the release when there are no touchpoints', () => {
    expect(d.buildDigest(data, { date: '2026-09-29' })).toContain('arrives with the next release');
  });

  it('survives a missing query and lists what could not load', () => {
    const md = d.buildDigest({}, { date: '2026-09-29', failures: ['exits: timeout'] });
    expect(md).toContain('## Could not load');
    expect(md).toContain('exits: timeout');
    expect(md).toContain('## Fix / Improve / Low reach');
  });

  it('never prints a handle or invite code, even from raw historical screen rows', () => {
    const launch = require('../scripts/posthog/launchQueries.cjs') as { normalizeScreen: (raw: string) => string };
    const raw = ['/add-friend/alice.smith', '/join/AB12CD', '/join-goal/zz9', '/profile/bob@x.com'];
    // Rows as the SQL returns them (normalised through the JS mirror), plus the same
    // rows un-normalised to prove the Markdown layer normalises on its own.
    for (const rows of [raw.map((s) => launch.normalizeScreen(s)), raw]) {
      const screens = rows.map((screen, i) => ({ screen, users: 9 - i, delta: 1 }));
      const md = d.buildDigest(
        {
          ...data,
          topScreens: screens,
          timeOnScreen: screens.map((r) => ({ screen: r.screen, pct_of_total_time: 5, total_minutes: 12 })),
          rage: screens.map((r) => ({ element: 'Chip', screen: r.screen, people: 4, bursts: 5 })),
          exits: screens.map((r) => ({ screen: r.screen, sessions_ended_here: 54, exit_ratio: 3.1, users: 55 })),
          hotspots: screens.map((r) => ({ screen: r.screen, element: 'x', taps: 9, users: 4 })),
          tapsPerView: screens.map((r) => ({ screen: r.screen, taps_per_view: 2, users: 4, views: 9 })),
        },
        { date: '2026-09-29' },
      );
      expect(md).not.toMatch(/alice|smith|AB12CD|zz9|bob@x/i);
      expect(md).toContain('/add-friend/:code');
      expect(md).toContain('/join/:code');
    }
  });

  it('never prints an email or a uuid', () => {
    const md = d.buildDigest(data, { date: '2026-09-29' });
    expect(md).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(md).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  });
});

describe('regions and store test devices', () => {
  const regions = [
    { weeks_ago: 0, region: 'GB', people: 22 },
    { weeks_ago: 0, region: 'NG', people: 19 },
    { weeks_ago: 0, region: 'US', people: 10 },
    { weeks_ago: 1, region: 'GB', people: 35 },
    { weeks_ago: 1, region: 'NG', people: 19 },
    { weeks_ago: 1, region: 'US', people: 28 },
    { weeks_ago: 1, region: 'other', people: 8 },
  ];

  it('compares each region week over week, naming a missing region as zero', () => {
    expect(d.regionLine(regions)).toBe(
      '- By region, last 7 days vs the 7 before: UK down 37% (22 vs 35); Nigeria flat (19 vs 19); US down 64% (10 vs 28); other down 100% (0 vs 8).',
    );
    expect(d.regionLine([])).toBeNull();
    expect(d.regionLine(undefined)).toBeNull();
  });

  it('puts the region split and the excluded test devices under Headlines', () => {
    const md = d.buildDigest(
      {
        headline: { active_users_7d: 57, active_users_prev_7d: 90, active_users_30d: 200 },
        regions,
        testDevices: { test_devices_7d: 3, test_devices_prev_7d: 25 },
      },
      { date: '2026-10-15' },
    );
    const head = md.slice(md.indexOf('## Headlines'), md.indexOf('## Doing'));
    expect(head).toContain('UK down 37% (22 vs 35)');
    expect(head).toContain('Store test devices left out: 3 this week, 25 the week before');
    expect(md).toContain('store test devices, development builds and the web Lab excluded');
  });

  it('leaves both lines out when their queries did not load', () => {
    const md = d.buildDigest({}, { date: '2026-10-15' });
    expect(md).not.toContain('By region');
    expect(md).not.toContain('Store test devices');
  });
});

describe('digest population SQL (scripts/posthog/lib.cjs)', () => {
  const lib = require('../scripts/posthog/lib.cjs') as Record<string, () => string>;

  it('keeps app events from production builds and drops internal people and store test devices', () => {
    const sql = lib.digestPopulationSql();
    expect(sql).toContain("properties.$lib = 'posthog-react-native'");
    expect(sql).toContain('app_environment');
    expect(sql).toContain('$is_emulator');
    expect(sql).toContain(lib.notInternalSql());
    expect(sql).toContain(lib.notStoreTestDeviceSql());
  });

  it('only calls a person a test device if never signed in, US only and active one day', () => {
    const sql = lib.storeTestDeviceSql();
    expect(sql.startsWith('person_id IN (SELECT person_id FROM events')).toBe(true);
    expect(sql).toContain("countIf(event IN ('$identify', '$set')) = 0");
    expect(sql).toMatch(/min\(coalesce\(toString\(properties\.\$geoip_country_code\), ''\)\) = 'US'/);
    expect(sql).toMatch(/max\(coalesce\(toString\(properties\.\$geoip_country_code\), ''\)\) = 'US'/);
    expect(sql).toContain('uniq(toDate(timestamp)) = 1');
    expect(lib.notStoreTestDeviceSql()).toBe(sql.replace('person_id IN', 'person_id NOT IN'));
  });

  it('buckets regions as GB / NG / US / other', () => {
    const expr = lib.regionExpr();
    for (const r of ["'GB'", "'NG'", "'US'", "'other'"]) expect(expr).toContain(r);
  });
});

describe('feature availability (scripts/posthog/featureAvailability.json)', () => {
  const availability = require('../scripts/posthog/featureAvailability.json') as Record<string, string>;
  const registry = require('../lib/analyticsFeatures.json') as { features: Record<string, string> };

  it('covers every registry feature with live, off or unavailable', () => {
    expect(Object.keys(availability).sort()).toEqual(Object.keys(registry.features).sort());
    for (const value of Object.values(availability)) expect(['live', 'off', 'unavailable']).toContain(value);
  });

  it('marks the switched-off features off and everything else live', () => {
    const off = Object.keys(availability).filter((k) => availability[k] !== 'live').sort();
    expect(off).toEqual(['access_pilot', 'bank_linking', 'complaints', 'credit_health', 'debt_help', 'giveaway', 'summer_challenge', 'tax']);
  });

  it('keeps an off feature out of the low-reach list in the digest', () => {
    const md = d.buildDigest(
      {
        headline: { active_users_7d: 30, active_users_prev_7d: 30, active_users_30d: 158 },
        unusedFeatures: [
          { feature: 'tax', unique_users: 2, pct_of_active_users: 1.3 },
          { feature: 'budgets', unique_users: 3, pct_of_active_users: 1.9 },
        ],
        firstSeenDays: { tax: 140, budgets: 140 },
        availability,
      },
      { date: '2026-10-12' },
    );
    expect(md).toContain('2 features reached under 5% of active people in 30 days (0 nobody at all; 1 not live for users, so not judged).');
    expect(md).toContain('- Low reach, not new (check they are reachable and visible; not a removal signal): budgets.');
    expect(md).toContain('- **Not live:** "tax" is not live for users (off), so its reach is not judged.');
    expect(md).toContain('- **Low reach (not a removal signal):** "budgets" reached 3 people');
    expect(md).not.toMatch(/Suggestion: remove/);
  });
});
