// lib/dashboardFirstVisit.ts
// AsyncStorage key stamping a user's first Home visit. The name is the retired
// DashboardTutorial's key and must stay byte-identical: existing installs are
// already stamped with it, and a new name would treat every one of them as a
// first visit again.
export const dashboardTutorialSeenKey = (userId: string) => `stash_dashboard_tutorial_v2_${userId}`;
