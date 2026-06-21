// Founder-tunable feature flags for Feature A monetization.
export const FEATURE_FLAGS = {
  affordabilityEngine: true,   // affordability check (FREE)
  productDiscovery: true,      // AI product discovery (FREE)
  sponsoredProducts: false,    // Thrad sponsored slot — OFF; when ON, free-tier only
} as const;
