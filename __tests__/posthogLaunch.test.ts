/**
 * Guards the launch-dashboard SQL builders (scripts/posthog/launchQueries.cjs):
 * every query excludes internal people, screen paths and tap labels normalise
 * the way the JS mirrors say, and every insight description fits PostHog's
 * 400-character limit (an over-long one is a 400 mid-apply).
 */

import { normalizeScreenPath } from '../lib/screenTimer';

/* eslint-disable @typescript-eslint/no-var-requires */
const lib = require('../scripts/posthog/lib.cjs') as {
  notInternalSql: () => string;
  featureReachSql: (registry: unknown, notInternal?: string, days?: number) => string;
  retentionByFirstFeatureSql: (registry: unknown, notInternal?: string) => string;
};
const launch = require('../scripts/posthog/launchQueries.cjs') as {
  MAX_DESCRIPTION: number;
  LAUNCH_DASHBOARD_NAME: string;
  normalizeScreen: (raw: string) => string;
  normalizeScreenSql: (expr: string) => string;
  elementLabelFromChain: (chain: string) => string;
  elementLabelSql: (expr?: string) => string;
  routeRules: (registry: unknown) => Array<[string, string]>;
  registeredRoutes: (registry: unknown) => Array<[string, string]>;
  screenPrefixExpr: (registry: unknown, sn: string) => string;
  launchDashboardPlan: (p: { registry: unknown; notInternal: string }) => {
    name: string;
    pinned: boolean;
    items: Array<{ text?: string; name?: string; description?: string; hogql?: string }>;
  };
  timeOnScreenSql: (p: { notInternal: string; days?: number }) => string;
  rageTapsSql: (p: { notInternal: string }) => string;
};

const registry = require('../lib/analyticsFeatures.json') as {
  screens: Array<[string, string]>;
  screensIgnored: string[];
};

describe('normalizeScreen', () => {
  it('replaces uuid and numeric segments with :id', () => {
    expect(launch.normalizeScreen('/goals/3f2b8c1e-9d4a-4b7e-8a1c-0123456789ab')).toBe('/goals/:id');
    expect(launch.normalizeScreen('/split-bill/42')).toBe('/split-bill/:id');
    expect(launch.normalizeScreen('/a/1/b/22/c')).toBe('/a/:id/b/:id/c');
    expect(launch.normalizeScreen('/a/1/2')).toBe('/a/:id/:id');
  });

  it('keeps plain paths, drops the query string, names an empty path', () => {
    expect(launch.normalizeScreen('/assistant/atlas')).toBe('/assistant/atlas');
    expect(launch.normalizeScreen('/profile?tab=1')).toBe('/profile');
    expect(launch.normalizeScreen('/')).toBe('/');
    expect(launch.normalizeScreen('')).toBe('(none)');
    expect(launch.normalizeScreen('/goals/new')).toBe('/goals/new');
  });

  it('has a SQL twin that uses the same patterns', () => {
    const sql = launch.normalizeScreenSql('properties.$screen_name');
    expect(sql).toContain('arrayMap');
    expect(sql).toContain('[0-9a-fA-F]{8}');
    expect(sql).toContain("'(none)'");
    for (const parent of ['add-friend', 'join', 'join-challenge', 'join-goal', 'join-split']) {
      expect(sql).toContain(`'${parent}'`);
    }
    expect(sql).toContain("':code'");
    expect(sql).toContain('{4}'); // digit run of 4+
  });

  it('turns historical handles and invite codes into :code / :id', () => {
    expect(launch.normalizeScreen('/add-friend/alice.smith')).toBe('/add-friend/:code');
    expect(launch.normalizeScreen('/add-friend/alice')).toBe('/add-friend/:code');
    expect(launch.normalizeScreen('/join/AB12CD')).toBe('/join/:code');
    expect(launch.normalizeScreen('/join-challenge/xyz')).toBe('/join-challenge/:code');
    expect(launch.normalizeScreen('/join-goal/xyz?x=1')).toBe('/join-goal/:code');
    expect(launch.normalizeScreen('/join-split/abc')).toBe('/join-split/:code');
    expect(launch.normalizeScreen('/%61dd-friend/alice')).toBe('/:id/:code'); // never emits the encoded segment; the child is still a code
    expect(launch.normalizeScreen('/profile/alice.smith')).toBe('/profile/:id');
    expect(launch.normalizeScreen('/profile/me@x.com')).toBe('/profile/:id');
    expect(launch.normalizeScreen('/x/50%25')).toBe('/x/:id');
    expect(launch.normalizeScreen('/x/order2026')).toBe('/x/:id');
    expect(launch.normalizeScreen('/x/deadbeefcafe')).toBe('/x/:id');
    expect(launch.normalizeScreen('/x/ab12cd')).toBe('/x/:id');
    expect(launch.normalizeScreen('/x/abcde')).toBe('/x/abcde');
  });

  it('agrees with the client normalizeScreenPath on every path (they must not drift)', () => {
    const paths = [
      '/',
      '/goals/new',
      '/goals/3f2b8c1e-9d4a-4b7e-8a1c-0123456789ab',
      '/split-bill/42',
      '/add-friend/alice.smith',
      '/add-friend/bob',
      '/join/AB12CD',
      '/join-challenge/x',
      '/join-goal/x',
      '/join-split/x',
      '/JOIN/abc',
      '/assistant/atlas',
      '/profile/alice.smith',
      '/profile/me@x.com',
      '/verify-email/a%40b.co',
      '/x/order2026',
      '/x/deadbeefcafe',
      '/x/ab12cd',
      '/x/abcde',
      '/a/1/b/22/c',
      '/(tabs)/goals/7',
      '/profile?tab=1',
      '/join/AB12CD?ref=z#frag',
    ];
    for (const p of paths) expect(launch.normalizeScreen(p)).toBe(normalizeScreenPath(p));
  });
});

describe('elementLabelFromChain', () => {
  it('prefers a ph-label (lowercase, dotted) anywhere in the chain', () => {
    const chain =
      'Text:nth-child="0";View:nth-child="0";home.add-expense:nth-child="0";Pressable:nth-child="0";Card:nth-child="0"';
    expect(launch.elementLabelFromChain(chain)).toBe('home.add-expense');
    expect(launch.elementLabelFromChain('tab.home:nth-child="1";View;Route')).toBe('tab.home');
  });

  it('falls back to the first non-generic component name', () => {
    const chain =
      'Text:nth-child="0";CssInterop-Text:nth-child="0";View:nth-child="0";Pressable:nth-child="0";PlanButton:nth-child="0";PlanFooter:nth-child="0"';
    expect(launch.elementLabelFromChain(chain)).toBe('PlanButton');
    expect(launch.elementLabelFromChain('View;CssInterop-View;Pressable;Chip;Row')).toBe('Chip');
  });

  it('skips animation wrappers, providers and Screen components', () => {
    expect(
      launch.elementLabelFromChain('View;Animated-View-;AnimatedComponent-Pressable-;GoalsProvider;DashboardScreen;MonthGrid'),
    ).toBe('MonthGrid');
  });

  it('does not treat a lowercase word without a dot as a ph-label', () => {
    expect(launch.elementLabelFromChain('home:nth-child="0";Chip')).toBe('home');
    // "home" is not generic and not a ph-label, so it is the component fallback.
    expect(launch.elementLabelFromChain('View;Pressable')).toBe('(unlabelled)');
  });

  it('names a chain of only layout components (unlabelled)', () => {
    expect(launch.elementLabelFromChain('View;CssInterop-View;ScrollView;Route;SceneView')).toBe('(unlabelled)');
    expect(launch.elementLabelFromChain('')).toBe('(unlabelled)');
  });

  it('uses the attr__ph-label value in elements_chain first (real serialisation)', () => {
    const chain =
      'Text:nth-child="0"nth-of-type="0";View:attr__ph-label="home.add-expense"attr__testID="add"nth-child="0"nth-of-type="0";Pressable:attr__ph-label="home.add-expense"nth-child="0"nth-of-type="0";PostHogProvider:nth-child="0"nth-of-type="0"';
    expect(launch.elementLabelFromChain(chain)).toBe('home.add-expense');
  });

  it('takes the innermost (first) attr__ph-label and ignores a provider label', () => {
    const chain =
      'View:attr__ph-label="tab.home"nth-child="0";View:attr__ph-label="PostHogProvider"nth-child="0"';
    expect(launch.elementLabelFromChain(chain)).toBe('tab.home');
    expect(launch.elementLabelFromChain('Chip:attr__ph-label="PostHogProvider"nth-child="0"')).toBe('Chip');
  });

  it('accepts the sanitised tag alone when the attr is missing', () => {
    // sanitiseLabel turns dots into dashes, so a dashed tag with no dot is a plain component name.
    expect(launch.elementLabelFromChain('home-add-expense:nth-child="0";View;Route')).toBe('home-add-expense');
    // With the attr present the dotted original wins over the sanitised tag.
    expect(
      launch.elementLabelFromChain('home-add-expense:attr__ph-label="home.add-expense"nth-child="0";View'),
    ).toBe('home.add-expense');
  });

  it('falls to the first non-generic component for an unlabelled chain', () => {
    expect(
      launch.elementLabelFromChain(
        'Text:nth-child="0";Pressable:attr__testID="x"nth-child="0";PlanButton:nth-child="0";PostHogProvider:nth-child="0"',
      ),
    ).toBe('PlanButton');
  });

  it('SQL twin extracts the attr first', () => {
    const sql = launch.elementLabelSql('elements_chain');
    expect(sql).toContain('attr__ph-label=');
    expect(sql.indexOf('attr__ph-label=')).toBeLessThan(sql.indexOf('splitByChar'));
  });

  it('has a SQL twin that carries the same two regexes', () => {
    const sql = launch.elementLabelSql('elements_chain');
    expect(sql).toContain('splitByChar');
    expect(sql).toContain("position(t, '.') > 0");
    expect(sql).toContain('CssInterop-');
    expect(sql).toContain("'(unlabelled)'");
  });
});

describe('route rules', () => {
  it('rewrites [id] segments to :id and stays longest-first', () => {
    const rules = launch.routeRules(registry);
    expect(rules.some(([p]) => p.includes('['))).toBe(false);
    for (let i = 1; i < rules.length; i += 1) {
      expect(rules[i - 1][0].length).toBeGreaterThanOrEqual(rules[i][0].length);
    }
  });

  it('drops ignored screens from the "nobody opened" list but keeps them as match rules', () => {
    const ignored = registry.screensIgnored[0];
    const listed = launch.registeredRoutes(registry).map(([p]) => p);
    expect(listed).not.toContain(ignored);
    const fixture = { screens: [['/x', 'a'], ['/x/y', 'b']], screensIgnored: ['/x/y'] };
    expect(launch.registeredRoutes(fixture).map(([p]) => p)).toEqual(['/x']);
    expect(launch.screenPrefixExpr(fixture, 'sn')).toContain("'/x/y'");
  });
});

describe('the launch dashboard plan', () => {
  const notInternal = lib.notInternalSql();
  const plan = launch.launchDashboardPlan({ registry, notInternal });
  const insights = plan.items.filter((i) => !i.text);
  const texts = plan.items.filter((i) => i.text);

  it('is pinned, named, and has a text heading for each of the six questions', () => {
    expect(plan.name).toBe(launch.LAUNCH_DASHBOARD_NAME);
    expect(plan.pinned).toBe(true);
    expect(texts).toHaveLength(6);
    expect(texts.map((t) => (t.text as string).slice(0, 4))).toEqual(['## A', '## B', '## C', '## D', '## E', '## F']);
    // Each heading is immediately followed by at least one insight.
    plan.items.forEach((item, i) => {
      if (item.text) expect(plan.items[i + 1]?.text).toBeUndefined();
    });
  });

  it('has 14 insights with unique names and a description within the limit', () => {
    expect(insights).toHaveLength(14);
    const names = insights.map((i) => i.name);
    expect(new Set(names).size).toBe(names.length);
    for (const i of insights) {
      expect((i.description ?? '').length).toBeGreaterThan(0);
      expect((i.description ?? '').length).toBeLessThanOrEqual(launch.MAX_DESCRIPTION);
    }
  });

  it('excludes internal people in every query', () => {
    for (const i of insights) {
      expect(i.hogql).toContain('is_internal');
      expect(i.hogql).toContain(notInternal);
    }
  });

  it('never scans $-lifecycle noise except as a session boundary', () => {
    for (const i of insights) {
      const sql = i.hogql as string;
      // No blanket read of every `$`-event: anything on $screen/$autocapture is explicit.
      expect(sql).not.toMatch(/event LIKE '\$%'/);
    }
    const time = launch.timeOnScreenSql({ notInternal });
    expect(time).toContain("'Application Backgrounded'");
    expect(time).toContain('leadInFrame');
    expect(time).toContain('screen_time');
  });

  it('caps a screen view at 10 minutes and drops open-ended rows', () => {
    const time = launch.timeOnScreenSql({ notInternal });
    expect(time).toContain('least(');
    expect(time).toContain(', 600)');
    expect(time).toContain('next_ts > ts');
  });

  it('counts a run of rapid taps once, at the tap where the run starts', () => {
    const sql = launch.rageTapsSql({ notInternal });
    expect(sql).toContain('lagInFrame(ts, 2)');
    expect(sql).toContain('<= 2000');
    expect(sql).toContain('in_burst = 1 AND prev_in_burst = 0');
  });

  it('empty-until-release tile says so in its description', () => {
    const touch = insights.find((i) => (i.name ?? '').includes('Push, email'));
    expect(touch?.description).toMatch(/empty|Nearly empty/i);
  });
});

describe('shared reach and retention SQL', () => {
  it('keeps the 30d column name the reach dashboard already uses', () => {
    const sql = lib.featureReachSql(registry, lib.notInternalSql(), 30);
    expect(sql).toContain('AS unique_users_prev_30d');
    expect(sql).toContain('INTERVAL 60 DAY');
  });

  it('maps features only over the first-week cohort, not every event', () => {
    const sql = lib.retentionByFirstFeatureSql(registry, lib.notInternalSql());
    expect(sql).toContain('person_id IN (SELECT pid FROM firsts)');
    expect(sql).toContain("'ALL' AS feature");
  });
});
