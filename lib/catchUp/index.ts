// lib/catchUp — durable catch-up check-in foundation. Contract:
// docs/implementation/catch-up/CONTRACT.md. Import from here, not the internals.
//
// Pure (safe anywhere, no supabase import): types, ids, days, derive, storeModel.
// IO: controller (explicit deps), sync, storage. The hook
// (`lib/catchUp/useCatchUpStatus`) and `runtime.ts` pull in the real supabase
// client and AuthContext, so they are imported from their own files, not here.

export * from './types';
export { mintCatchUpOperationId, isValidCatchUpOperationId, CATCHUP_OPERATION_ID_PREFIX } from './ids';
export { localDayKey, deviceTimeZone, weekDayKeys, weekStartKey, addDaysToKey, isDayKey } from './days';
export {
    creditedDays,
    creditedDayCount,
    weekProgress,
    todayState,
    declaredNoSpendDates,
    isNoSpendOfferable,
    classifyReviewOutcome,
    claimsEndedBySpending,
    isCreditingFact,
    isActiveNoSpendClaim,
} from './derive';
export {
    recordCatchUp,
    undoCatchUp,
    supersedeNoSpendForDate,
    getCatchUpSnapshot,
    syncCatchUp,
    type CatchUpDeps,
    type CatchUpSnapshot,
    type RecordCatchUpInput,
    type RecordCatchUpResult,
    type UndoCatchUpResult,
} from './controller';
