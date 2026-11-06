// Founder-tunable feature flags for Feature A monetization.
export const FEATURE_FLAGS = {
  affordabilityEngine: true,   // affordability check (FREE)
  productDiscovery: true,      // AI product discovery (FREE)
  shoppingSearchV1: false,     // verified shopping-search edge function (range-enforced offers); off = legacy product_discovery. Turn on only after the launch gates pass
  sponsoredProducts: false,    // Thrad sponsored slot — OFF; when ON, free-tier only
  complaintAssistant: true,    // AI Complaint Assistant (Pro; 1 free draft/user)
  potLocking: true,            // Phase 2 — lock a pot until a date (FREE)
  stashBotRoomForEveryone: false, // Stash Bot room layout for existing bots too; off = only bots first opened on this build
} as const;
