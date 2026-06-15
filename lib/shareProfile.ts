// Builds the add-friend invite links used by the referral share flow
// (lib/referral.ts). Both links carry the referral code (?ref=) so an install
// that activates credits both users a Pro window.
//
// - deepLink (stashai://add-friend/<u>?ref=): opens the app directly when it's
//   already installed (expo-router routes it to app/add-friend/[username].tsx).
// - webLink (https://stash.astraai.co.uk/add-friend/<u>?ref=): the human-tappable
//   link embedded in the share message. It uses the app's REGISTERED
//   universal-link host on the add-friend route path so it deep-links into the
//   app. For this to open the app, the marketing-site AASA
//   (/.well-known/apple-app-site-association) lists /add-friend/* and the Android
//   intentFilter (app.json) covers the /add-friend path — both wired alongside
//   this. A brand-new install still can't carry ?ref across the App Store
//   boundary without a deferred-deep-link provider; a manual invite-code entry is
//   the recommended airtight fallback.

export function buildAddFriendLinks(
  username: string,
  referralCode?: string | null,
): { deepLink: string; webLink: string } {
  const u = encodeURIComponent(username);
  const ref = referralCode ? `?ref=${encodeURIComponent(referralCode)}` : '';
  return {
    deepLink: `stashai://add-friend/${u}${ref}`,
    webLink: `https://stash.astraai.co.uk/add-friend/${u}${ref}`,
  };
}
