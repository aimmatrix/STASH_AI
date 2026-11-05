// Founder-tunable feature flags for Feature A monetization.
export const FEATURE_FLAGS = {
  affordabilityEngine: true,   // affordability check (FREE)
  productDiscovery: true,      // AI product discovery (FREE)
  shoppingSearchV1: true,      // tap-only Find options on the live verdict card (UK pilot), via the shopping-search edge function; off = legacy product_discovery. Server kill switch: SHOPPING_SEARCH_ENABLED
  sponsoredProducts: false,    // Thrad sponsored slot — OFF; when ON, free-tier only
  complaintAssistant: true,    // AI Complaint Assistant (Pro; 1 free draft/user)
  potLocking: true,            // Phase 2 — lock a pot until a date (FREE)
} as const;
