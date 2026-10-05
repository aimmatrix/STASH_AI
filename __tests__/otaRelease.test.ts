/* eslint-disable @typescript-eslint/no-require-imports */
import fs from 'fs';
import os from 'os';
import path from 'path';
const { seal, verifyReceipt, publish, checkEnvironment, quote, envCommand } = require('../scripts/ota-release');
const { deriveRequiredPublicNames } = require('../scripts/ota-verify-bundle');

describe('OTA release gate', () => {
  let dir: string;
  let env: Record<string, string>;
  const bundle = '_expo/static/js/ios/index-test.hbc';
  const debugId = '4458290b-c15a-49a4-8341-9607b2f079fe';
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ota-release-test-'));
    env = Object.fromEntries([...deriveRequiredPublicNames(), 'POSTHOG_PROJECT_TOKEN', 'POSTHOG_HOST',
      'APPSFLYER_DEV_KEY', 'APPSFLYER_APP_ID'].map(n => [n, `value-for-${n}`]));
    fs.mkdirSync(path.dirname(path.join(dir, bundle)), { recursive: true });
    fs.writeFileSync(path.join(dir, bundle), Buffer.from([...Object.values(env), debugId].join('\0')));
    fs.writeFileSync(path.join(dir, `${bundle}.map`), JSON.stringify({ debugId }));
    fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({ fileMetadata: { ios: { bundle, assets: [] } } }));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('blocks the recorded crash even when the export command succeeded', () => {
    fs.writeFileSync(path.join(dir, bundle), Buffer.from(Object.entries(env)
      .filter(([n]) => n !== 'EXPO_PUBLIC_SUPABASE_ANON_KEY').map(([, v]) => v).join('\0')));
    expect(() => seal(dir, env)).toThrow('EXPO_PUBLIC_SUPABASE_ANON_KEY');
    expect(fs.existsSync(path.join(dir, 'ota-verified.json'))).toBe(false);
  });
  it('blocks missing EAS configuration and disabled production crash reporting', () => {
    delete env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    delete env.EXPO_PUBLIC_SENTRY_DSN;
    expect(() => checkEnvironment(env)).toThrow('EXPO_PUBLIC_SUPABASE_ANON_KEY');
    expect(() => checkEnvironment(env)).toThrow('EXPO_PUBLIC_SENTRY_DSN');
  });
  it('publishes only the sealed platform and bundle with the bundler disabled', () => {
    seal(dir, env);
    const execute = jest.fn();
    publish(dir, 'Fix startup', env, execute);
    expect(execute).toHaveBeenCalledWith('eas', expect.arrayContaining([
      '--skip-bundler', '--input-dir', dir, '--platform', 'ios', '--message', 'Fix startup',
    ]), env);
    expect(execute).toHaveBeenCalledTimes(1);
  });
  it.each(['bundle', 'source map', 'metadata', 'asset', 'environment'])('never calls EAS after %s changes', (change) => {
    seal(dir, env);
    if (change === 'bundle') fs.appendFileSync(path.join(dir, bundle), 'changed');
    if (change === 'source map') fs.appendFileSync(path.join(dir, `${bundle}.map`), '\n');
    if (change === 'metadata') fs.appendFileSync(path.join(dir, 'metadata.json'), '\n');
    if (change === 'asset') fs.writeFileSync(path.join(dir, 'new-asset.png'), 'changed');
    if (change === 'environment') env.POSTHOG_HOST = 'changed';
    const execute = jest.fn();
    expect(() => publish(dir, 'Fix', env, execute)).toThrow('changed');
    expect(execute).not.toHaveBeenCalled();
  });
  it.each(['1', undefined])('blocks changing or removing the tested rollback switch: %s', next => {
    env.STASH_SWIPE_ONBOARDING = '0';
    seal(dir, env);
    if (next === undefined) delete env.STASH_SWIPE_ONBOARDING;
    else env.STASH_SWIPE_ONBOARDING = next;
    const execute = jest.fn();
    expect(() => publish(dir, 'Rollback', env, execute)).toThrow('changed');
    expect(execute).not.toHaveBeenCalled();
  });
  it('the optional swipe switch is not a required production secret', () => {
    delete env.STASH_SWIPE_ONBOARDING;
    expect(() => seal(dir, env)).not.toThrow();
    expect(() => verifyReceipt(dir, env)).not.toThrow();
  });
  it('rejects an unverified export and a missing launch bundle', () => {
    expect(() => verifyReceipt(dir, env)).toThrow();
    fs.unlinkSync(path.join(dir, bundle));
    expect(() => seal(dir, env)).toThrow();
  });
  it('rejects source maps that cannot identify the device bundle', () => {
    fs.writeFileSync(path.join(dir, `${bundle}.map`), JSON.stringify({ debugId: 'wrong-id' }));
    expect(() => seal(dir, env)).toThrow('matching Sentry debug ID');
  });
  it('quotes shell metacharacters literally for the EAS env wrapper', () => {
    const { execFileSync } = require('child_process');
    const message = "a 'quote' $(echo unsafe) `echo unsafe` $HOME\nsecond line";
    expect(execFileSync('/bin/sh', ['-c', `printf %s ${quote(message)}`], { encoding: 'utf8' })).toBe(message);
  });
  it('keeps the command executable outside quotes for EAS CLI 18 env:exec', () => {
    expect(envCommand(['_prepare', '--platform', 'ios']))
      .toBe("node 'scripts/ota-release.js' '_prepare' '--platform' 'ios'");
  });
});
