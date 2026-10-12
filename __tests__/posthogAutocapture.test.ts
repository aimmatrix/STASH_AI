// The package `exports` map hides dist/autocapture from bare specifiers; the
// relative path still loads the exact SDK function that runs in the app.
import { autocaptureFromTouchEvent } from '../node_modules/posthog-react-native/dist/autocapture';
import { POSTHOG_AUTOCAPTURE_OPTIONS, scrubLifecycleUrls } from '../lib/posthogAutocapture';

type Fiber = {
  memoizedProps: Record<string, unknown> | null;
  elementType?: { displayName?: string; name?: string };
  return: Fiber | null;
};

/** Build a fiber chain from innermost to outermost. */
function chain(nodes: Omit<Fiber, 'return'>[]): Fiber {
  let parent: Fiber | null = null;
  for (let i = nodes.length - 1; i >= 0; i -= 1) parent = { ...nodes[i], return: parent };
  return parent as Fiber;
}

function tap(target: Fiber) {
  const posthog = { autocapture: jest.fn() };
  autocaptureFromTouchEvent(
    { _targetInst: target, nativeEvent: { pageX: 1, pageY: 2 } } as never,
    posthog as never,
    POSTHOG_AUTOCAPTURE_OPTIONS,
  );
  expect(posthog.autocapture).toHaveBeenCalledTimes(1);
  return posthog.autocapture.mock.calls[0][1] as Record<string, unknown>[];
}

const provider = { memoizedProps: { 'ph-label': 'PostHogProvider' }, elementType: { name: 'View' } };

describe('POSTHOG_AUTOCAPTURE_OPTIONS', () => {
  it('never names an element PostHogProvider and keeps the component name', () => {
    const els = tap(
      chain([{ memoizedProps: {}, elementType: { displayName: 'FeatureTourModal' } }, provider]),
    );
    expect(els.map((e) => e.tag_name)).toEqual(['FeatureTourModal']);
    expect(JSON.stringify(els)).not.toContain('PostHogProvider');
  });

  it('propagates an inner ph-label to its unlabelled children only', () => {
    const els = tap(
      chain([
        { memoizedProps: {}, elementType: { displayName: 'Icon' } },
        { memoizedProps: { 'ph-label': 'home.add-expense' }, elementType: { displayName: 'Pressable' } },
        { memoizedProps: {}, elementType: { displayName: 'Card' } },
        provider,
      ]),
    );
    expect(els.map((e) => e.tag_name)).toEqual(['home.add-expense', 'home.add-expense', 'Card']);
    expect(els[1]['attr__ph-label']).toBe('home.add-expense');
    expect(JSON.stringify(els)).not.toContain('PostHogProvider');
  });

  it('captures ph-label only: never testID (built from ids, e.g. family-add-friend-${user_id})', () => {
    expect(POSTHOG_AUTOCAPTURE_OPTIONS.propsToCapture).toEqual(['ph-label']);
    const els = tap(
      chain([
        {
          memoizedProps: { testID: 'family-add-friend-3f2b8c1e-9d4a-4b7e-8a1c-0123456789ab', 'ph-label': 'family.add' },
          elementType: { displayName: 'Pressable' },
        },
        { memoizedProps: { testID: 'row-42' }, elementType: { displayName: 'Row' } },
        provider,
      ]),
    );
    expect(els[0]['attr__ph-label']).toBe('family.add');
    const payload = JSON.stringify(els);
    expect(payload).not.toContain('testID');
    expect(payload).not.toContain('3f2b8c1e');
    expect(payload).not.toContain('row-42');
  });

  it('without ignoreLabels the provider name would leak (documents the bug)', () => {
    const posthog = { autocapture: jest.fn() };
    autocaptureFromTouchEvent(
      {
        _targetInst: chain([{ memoizedProps: {}, elementType: { displayName: 'FeatureTourModal' } }, provider]),
        nativeEvent: { pageX: 0, pageY: 0 },
      } as never,
      posthog as never,
      { ...POSTHOG_AUTOCAPTURE_OPTIONS, ignoreLabels: [] },
    );
    const els = posthog.autocapture.mock.calls[0][1] as Record<string, unknown>[];
    expect(els[0].tag_name).toBe('PostHogProvider');
  });
});

describe('scrubLifecycleUrls', () => {
  it('drops the launch url from Application Opened and keeps other props', () => {
    const out = scrubLifecycleUrls({
      event: 'Application Opened',
      properties: { url: 'stash://invite?code=SECRET', version: '2.3.0', $deeplink: 'x' },
    });
    expect(out?.properties).toEqual({ version: '2.3.0' });
  });

  it('does not mutate the input event', () => {
    const input = { event: 'Application Opened', properties: { url: 'u' } };
    scrubLifecycleUrls(input);
    expect(input.properties.url).toBe('u');
  });

  it('leaves non-lifecycle events and null untouched', () => {
    const custom = { event: 'share_clicked', properties: { url: 'https://stashai.co.uk' } };
    expect(scrubLifecycleUrls(custom)).toBe(custom);
    expect(scrubLifecycleUrls(null)).toBeNull();
  });

  it('returns the event unchanged when it cannot be processed', () => {
    const evt = { event: 'Application Opened', properties: 5 as never };
    expect(scrubLifecycleUrls(evt)).toBe(evt);
    const bad = {
      event: 'Application Opened',
      get properties(): never {
        throw new Error('boom');
      },
    };
    expect(scrubLifecycleUrls(bad as never)).toBe(bad);
  });
});
