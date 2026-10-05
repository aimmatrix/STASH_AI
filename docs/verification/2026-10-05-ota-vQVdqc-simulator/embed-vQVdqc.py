"""Embed a sealed OTA candidate into a local Release iOS simulator host patched to 2.3.1 / 143.

The 2.3.0 (140) Release host at /private/tmp/stash-ota-EeiIPU-native was built from 9e5f4276.
Between 9e5f4276 and e36add18 (App Store 2.3.1 build 143) the only native-config delta is
app.json version 2.3.0 -> 2.3.1 and ios.buildNumber 140 -> 143 (package.json, lockfile,
app.config.js, plugins, ios/, android/ identical), so a clone with those plist values patched is a
faithful local stand-in for build 143. Usage: python3 embed-231.py <candidate dist dir> <commit>
"""
import hashlib, json, pathlib, plistlib, shutil, subprocess, sys, time, uuid

candidate = pathlib.Path(sys.argv[1])
commit = sys.argv[2]
src_app = pathlib.Path('/private/tmp/stash-ota-EeiIPU-native/Build/Products/Release-iphonesimulator/StashAI.app')
out_dir = pathlib.Path('/private/tmp/claude-501/-Users-ammad-Downloads-Projects-STASH-AI-main/d9a9a300-f91e-4c0a-bae7-a97e2a8b68c8/scratchpad/host-vQVdqc')
app = out_dir / 'StashAI.app'

metadata = json.loads((candidate / 'metadata.json').read_text())
receipt = json.loads((candidate / 'ota-verified.json').read_text())
for path, expected in receipt['files'].items():
    assert hashlib.sha256((candidate / path).read_bytes()).hexdigest() == expected, path

if out_dir.exists():
    shutil.rmtree(out_dir)
out_dir.mkdir(parents=True)
subprocess.run(['cp', '-cR', str(src_app), str(app)], check=True)  # APFS clone, no extra disk

bundle = metadata['fileMetadata']['ios']['bundle']
shutil.copyfile(candidate / bundle, app / 'main.jsbundle')
assets_dir = app / 'ota-assets'
if assets_dir.exists():
    shutil.rmtree(assets_dir)
assets_dir.mkdir()
assets, seen = [], set()
for asset in metadata['fileMetadata']['ios']['assets']:
    key = pathlib.Path(asset['path']).name
    if key in seen:
        continue
    seen.add(key)
    shutil.copyfile(candidate / asset['path'], assets_dir / f"{key}.{asset['ext']}")
    assets.append({'packagerHash': key, 'type': asset['ext'], 'nsBundleDir': 'ota-assets', 'nsBundleFilename': key})

config = json.loads(pathlib.Path('/private/tmp/stash-ota-EeiIPU-native-config.json').read_text())
config['version'] = '2.3.1'
config.setdefault('ios', {})['buildNumber'] = '143'
manifest = {**config, 'id': str(uuid.uuid4()), 'commitTime': int(time.time() * 1000), 'runtimeVersion': '2.3.1',
            'assets': assets, 'projectId': config['extra']['eas']['projectId']}
(app / 'EXUpdates.bundle' / 'app.manifest').write_text(json.dumps(manifest))

expo = plistlib.loads((app / 'Expo.plist').read_bytes())
expo['EXUpdatesRuntimeVersion'] = '2.3.1'
expo['EXUpdatesCheckOnLaunch'] = 'NEVER'  # isolated: production OTAs can never replace the candidate
expo['EXUpdatesRequestHeaders'] = {'expo-channel-name': 'local-ota-vQVdqc-simulator'}
(app / 'Expo.plist').write_bytes(plistlib.dumps(expo))

info = plistlib.loads((app / 'Info.plist').read_bytes())
info['CFBundleShortVersionString'] = '2.3.1'
info['CFBundleVersion'] = '143'
(app / 'Info.plist').write_bytes(plistlib.dumps(info))

subprocess.run(['codesign', '--force', '--deep', '--sign', '-', str(app)], check=True, capture_output=True)

actual = hashlib.sha256((app / 'main.jsbundle').read_bytes()).hexdigest()
assert actual == receipt['files'][bundle]
result = {'candidate': str(candidate), 'commit': commit, 'platform': 'ios simulator', 'nativeConfiguration': 'Release',
          'nativeHost': 'clone of 2.3.0/140 Release host (9e5f4276) with version plists patched to 2.3.1/143',
          'nativeVersion': info['CFBundleShortVersionString'], 'nativeBuild': info['CFBundleVersion'],
          'runtimeVersion': expo['EXUpdatesRuntimeVersion'], 'embeddedBundleSHA256': actual, 'copiedAssets': len(assets),
          'manifestId': manifest['id'],
          'limitations': ['Local simulator host, not the shipped App Store binary',
                          'Exact OTA launch bundle embedded; OTA fetch/apply path not exercised',
                          'Automatic update checks disabled and a local channel set in this test host only']}
(out_dir / 'embedded-candidate.json').write_text(json.dumps(result, indent=2))
print(json.dumps(result, indent=2))
