/** Local evaluation only. The Finexer API key never enters the app bundle. */
const endpoint = process.env.EXPO_PUBLIC_FINEXER_LAB_URL;
export const finexerLabEnabled = __DEV__ && endpoint === 'http://127.0.0.1:8787';
export type LabAccount = { id: string; name: string; provider: string; class: string; currency: string; masked: string; balances: {type:string;current:number;available:number;currency:string}[]; transactions: {id:string;description?:string;amount:number;currency:string;status:string}[]; sync: {status:string;synced_to:string}; };
export type LabStatus = { sandbox: boolean; expiryDate: string; historyFrom: string; providers: {id:string;name:string}[]; accounts: LabAccount[]; pending: {consent:string;provider:string;used:boolean}[] };
export async function finexerLabRequest<T>(path:string, body?: unknown): Promise<T> {
  if (!finexerLabEnabled) throw new Error('Finexer lab is available only in a configured development build.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
  const response = await fetch(`${endpoint}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: {'Content-Type':'application/json'}, ...(body !== undefined ? {body:JSON.stringify(body)} : {}), signal: controller.signal });
  const data = await response.json();
  if (!response.ok) throw new Error(`${data.error?.message || 'Sandbox request failed'}${data.error?.retryAfter ? ` Retry after ${data.error.retryAfter} seconds.` : ''}`);
  return data;
  } catch (error) {
    if (error instanceof TypeError) throw new Error('Cannot reach the local sandbox service. Start it again, then retry. Imported test data is retained.');
    if (error instanceof Error && error.name === 'AbortError') throw new Error('Sandbox request timed out. Retry when the service is available.');
    throw error;
  } finally { clearTimeout(timer); }
}
// AuthSession and the router can both observe one native URL event. Share that
// event's in-flight verification so it cannot trigger two imports.
let callbackAttempt: {url:string; promise:Promise<unknown>} | undefined;
export function finishFinexerLabCallback(url:string) {
  // Denied callbacks may be unsigned. They can report cancellation, but can
  // never establish a trusted connection or import data.
  if (new URL(url).searchParams.has('error')) return Promise.reject(new Error('Bank connection was declined or cancelled. No data was imported.'));
  if (callbackAttempt?.url === url) return callbackAttempt.promise;
  const promise = finexerLabRequest('/callback',{url});
  callbackAttempt = {url,promise};
  return promise;
}
