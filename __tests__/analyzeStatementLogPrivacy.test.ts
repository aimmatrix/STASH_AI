// The website money check (privacy notice section 13) says that when a result is
// not saved, none of the numbers extracted from a statement are kept. Function
// logs are retained by the platform, so they must never carry statement or model
// output: amounts, merchant names, descriptions, raw text.
//
// Guards for supabase/functions/analyze-bank-statement/index.ts:
//   - the raw Gemini text is never sliced into a log line,
//   - the Gemini response body is never stringified into a log line,
//   - error messages are logged through logSafeError, because V8's JSON.parse
//     SyntaxError messages quote a fragment of the text being parsed.
import * as fs from 'fs';
import * as path from 'path';

const FN_DIR = path.join(__dirname, '..', 'supabase', 'functions', 'analyze-bank-statement');
const source = fs.readFileSync(path.join(FN_DIR, 'index.ts'), 'utf8');

describe('analyze-bank-statement function logs carry no statement content', () => {
  it('never logs a slice of the raw Gemini response', () => {
    expect(source).not.toContain('rawResponse.substring(');
    expect(source).not.toMatch(/rawResponse\.(slice|substr)\(/);
  });

  it('never stringifies the Gemini response body', () => {
    expect(source).not.toContain('JSON.stringify(result.response)');
  });

  it('defines logSafeError and uses it at the error-message log sites', () => {
    expect(source).toMatch(/function logSafeError\(err: unknown\): string/);
    // The definition plus the itemized warn, the CSV-fallback warn, the retry
    // error, the upstream error and the handler's catch: at least six mentions.
    expect(source.split('logSafeError(').length - 1).toBeGreaterThanOrEqual(6);
    expect(source).toMatch(/Edge Function Error:', logSafeError\(err\)/);
    expect(source).toMatch(/Retry also failed:', logSafeError\(retryErr\)/);
  });

  it('never logs statement amounts from the balance reconciliation', () => {
    // The warn call spans several lines, hence the dotAll flag.
    expect(source).not.toMatch(/console\.\w+\([^;]*?reconciliation\.(net|expectedNet|delta)\b(?!Pct)/s);
    expect(source).toMatch(/balance reconciliation FAILED', \{\s*deltaPct: reconciliation\.deltaPct,\s*\}\)/);
  });

  it('logs Gemini upstream errors as allowlisted diagnostics, never the provider body or details', () => {
    // A provider error body or its errorDetails could echo part of the request.
    const start = source.indexOf("console.error('Gemini upstream error:'");
    expect(start).toBeGreaterThan(-1);
    const block = source.slice(start, source.indexOf('});', start) + 3);
    expect(block).not.toContain('errorDetails ??');
    expect(block).not.toMatch(/\bdetails:/);
    expect(block).toContain('/^[A-Z0-9_]{1,64}$/');
    expect(block).toMatch(/\breasons:/);
    // The message is only logged for a transport failure with no HTTP status.
    expect(block).toMatch(/message: upstreamStatus === null \? logSafeError\(error\) : null/);
  });

  it('does not log a raw error message at the parse-sensitive sites', () => {
    expect(source).not.toMatch(/console\.(warn|error)\([^\n]*err instanceof Error \? err\.message/);
    expect(source).not.toMatch(/console\.(warn|error)\([^\n]*providerErr instanceof Error \? providerErr\.message/);
    expect(source).not.toMatch(/console\.(warn|error)\([^\n]*retryErr instanceof Error \? retryErr\.message/);
    expect(source).not.toContain("console.error('Edge Function Error:', err?.message ?? err)");
  });
});
