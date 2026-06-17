// Web entry for the design-sync RN→react-native-web bundle.
// Re-exports the scoped presentational atoms from the app's real source.
// Built by .design-sync/rnw/build.mjs (react-native → react-native-web,
// lucide-react-native → lucide-react, ProStatusContext → local stub).
export { Skeleton } from '../../components/Skeleton';
export { HiddenAmount } from '../../components/HiddenAmount';
export { VerifiedBadge } from '../../components/VerifiedBadge';
export { ProBadge } from '../../components/ProBadge';
export { GoalCard } from '../../components/GoalCard';
export { MonoText } from '../../components/StyledText';

// --- design-sync render-check shim (browser only) ---
// react-native-web injects <style id="react-native-stylesheet"> into <head>.
// The design-sync validate render check selects preview roots with the CSS
// selector `[id^="r"]`, which matches that (empty) style element first and
// falsely reports "root empty". Rename it so it can't collide. RNW keeps a JS
// reference to the sheet node, so changing its DOM id is safe.
if (typeof document !== 'undefined') {
  const RNW_ID = 'react-native-stylesheet';
  const rename = () => {
    const el = document.getElementById(RNW_ID);
    if (el) {
      el.id = 'ds-rnw-stylesheet';
      return true;
    }
    return false;
  };
  if (!rename()) {
    const obs = new MutationObserver(() => {
      if (rename()) obs.disconnect();
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
  }
}
