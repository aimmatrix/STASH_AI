// Fixes local iOS builds under Xcode 26.x, whose stricter C++20 `consteval`
// enforcement rejects the `fmt` pod that RN 0.81 pins (5 errors of the shape
// "call to consteval function 'fmt::basic_format_string<…>' is not a constant
// expression" in fmt/format-inl.h). fmt compiles because
// withBuildReactNativeFromSource builds RN from source EVERYWHERE — EAS
// included — but EAS's pinned older Xcode accepts the consteval as-is; only
// newer local Xcode rejects it. The patch applies on both and is benign where
// consteval worked: RN's fmt call sites use literal format strings, and the
// non-consteval path still constexpr-checks them via check_format_string.
//
// The fix patches Pods/fmt/include/fmt/base.h directly in post_install,
// flipping `#define FMT_USE_CONSTEVAL 1` → 0 so fmt's format-string checks
// demote to runtime. A -D define CANNOT work — verified the hard way:
// base.h unconditionally `#define`s BOTH FMT_CONSTEVAL and its
// FMT_USE_CONSTEVAL guard (no #ifndef on either in fmt 11.0.2), so any
// command-line value is clobbered by the header's own toolchain detection
// (`__cpp_consteval` is 202211L under Xcode 26 clang, confirmed via -dM -E).
// Patching in post_install is deterministic: CocoaPods has already fetched
// the pod when the hook runs, and re-fetches re-patch on the next install.
// fmt itself ships `consteval is broken in Apple clang < 14` carve-outs in
// the same block — this is the same class of carve-out for a clang newer
// than the pin understands.
//
// Podfile surgery (not withPodfileProperties) because the knob lives inside
// the existing `post_install` block, and /ios is regenerated on every
// prebuild — a hand edit would not survive. Delete this plugin when the app
// moves to an RN release whose fmt pin supports the current Xcode.

const { withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const MARKER = '# @generated withFmtXcodeConstevalFix';
const INJECTION = `    ${MARKER}
    fmt_base_h = File.join(installer.sandbox.root.to_s, 'fmt', 'include', 'fmt', 'base.h')
    if File.exist?(fmt_base_h)
      fmt_src = File.read(fmt_base_h)
      fmt_patched = fmt_src.gsub('#  define FMT_USE_CONSTEVAL 1', '#  define FMT_USE_CONSTEVAL 0')
      if fmt_patched != fmt_src
        File.write(fmt_base_h, fmt_patched)
        Pod::UI.puts '[withFmtXcodeConstevalFix] patched fmt base.h (FMT_USE_CONSTEVAL -> 0)'
      end
    end
`;

module.exports = function withFmtXcodeConstevalFix(config) {
    return withDangerousMod(config, [
        'ios',
        (cfg) => {
            const podfilePath = path.join(cfg.modRequest.platformProjectRoot, 'Podfile');
            let podfile = fs.readFileSync(podfilePath, 'utf8');
            if (!podfile.includes(MARKER)) {
                const anchor = /post_install do \|installer\|\n/;
                if (!anchor.test(podfile)) {
                    throw new Error(
                        '[withFmtXcodeConstevalFix] Podfile has no `post_install do |installer|` block to inject into — template changed, update this plugin.',
                    );
                }
                podfile = podfile.replace(anchor, (m) => m + INJECTION);
                fs.writeFileSync(podfilePath, podfile);
            }
            return cfg;
        },
    ]);
};
