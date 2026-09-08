// Hidden during the early-user rollout. Existing challenge routes and data
// remain available; restore schema discovery when the group trial resumes.
export function useChallengesAvailable(): boolean { return false; }
