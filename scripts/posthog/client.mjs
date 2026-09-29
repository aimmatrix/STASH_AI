/**
 * Tiny PostHog HTTP client shared by setup.mjs and digest.mjs.
 *
 * `createClient` closes over host / project / key and never logs the key. Only
 * `runHogQL` is needed by read-only callers (the digest never calls the
 * mutating verbs).
 */

export function createClient({ host, projectId, apiKey }) {
  const base = String(host).replace(/\/+$/, '');
  const api = (suffix) => `${base}/api/projects/${projectId}${suffix}`;

  async function request(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* non-JSON body: surfaced verbatim below */
    }
    if (!res.ok) {
      throw new Error(
        `${method} ${url.replace(base, '')} → ${res.status} ${res.statusText}\n${text.slice(0, 2000)}`,
      );
    }
    return json;
  }

  /** Follow `next` links until exhausted. */
  async function getAll(url) {
    const results = [];
    let next = url;
    while (next) {
      const page = await request('GET', next);
      if (Array.isArray(page?.results)) results.push(...page.results);
      next = page?.next || null;
    }
    return results;
  }

  async function runHogQL(query) {
    const out = await request('POST', api('/query/'), {
      query: { kind: 'HogQLQuery', query },
    });
    return { columns: out?.columns || [], results: out?.results || [] };
  }

  return { host: base, projectId, api, request, getAll, runHogQL };
}
