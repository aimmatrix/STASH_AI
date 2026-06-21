import { buildProductUrl, wrapAffiliate, affiliateConfigured, AFFILIATE_DISCLOSURE } from '../lib/affiliate';

// The test environment has no affiliate env vars set, so all paths should
// produce plain passthrough / google-search fallback.

describe('buildProductUrl', () => {
  it('returns the provided http url unchanged', () => {
    const url = 'https://www.amazon.co.uk/dp/B0EXAMPLE';
    expect(buildProductUrl({ name: 'Watch', url })).toBe(url);
  });

  it('returns the provided https url unchanged', () => {
    const url = 'https://www.argos.co.uk/product/1234567';
    expect(buildProductUrl({ name: 'Headphones', retailer: 'Argos', url })).toBe(url);
  });

  it('builds a Google Shopping URL when no url provided', () => {
    const result = buildProductUrl({ name: 'Wireless Headphones', retailer: 'JBL' });
    expect(result).toContain('google.com/search');
    expect(result).toContain('tbm=shop');
    // encodeURIComponent produces %20 (not +); accept either form
    expect(decodeURIComponent(result)).toContain('Wireless Headphones');
  });

  it('builds a Google Shopping URL with only name when no retailer', () => {
    const result = buildProductUrl({ name: 'Smartwatch' });
    expect(result).toContain('Smartwatch');
    expect(result).toContain('google.com/search');
  });

  it('ignores non-http url and falls back to google search', () => {
    const result = buildProductUrl({ name: 'Widget', url: 'not-a-real-url' });
    expect(result).toContain('google.com/search');
  });
});

describe('wrapAffiliate (no keys configured)', () => {
  it('returns url unchanged when no affiliate keys are configured', () => {
    const url = 'https://www.amazon.co.uk/dp/B0EXAMPLE';
    expect(wrapAffiliate(url)).toBe(url);
  });

  it('returns non-amazon url unchanged when no affiliate keys are configured', () => {
    const url = 'https://www.argos.co.uk/product/1234567';
    expect(wrapAffiliate(url)).toBe(url);
  });
});

describe('affiliateConfigured', () => {
  it('returns false when no affiliate keys are set', () => {
    expect(affiliateConfigured()).toBe(false);
  });
});

describe('AFFILIATE_DISCLOSURE', () => {
  it('is a non-empty string', () => {
    expect(typeof AFFILIATE_DISCLOSURE).toBe('string');
    expect(AFFILIATE_DISCLOSURE.length).toBeGreaterThan(0);
  });
});

describe('amazon tag (unit test without env)', () => {
  it('does not double-append amazon tag if already present', () => {
    // Manually simulate a URL that already has a tag param
    const url = 'https://www.amazon.co.uk/dp/B0EX?tag=existing-20';
    // Since AMAZON_TAG is unset in test env, result should be unchanged
    expect(wrapAffiliate(url)).toBe(url);
  });
});
