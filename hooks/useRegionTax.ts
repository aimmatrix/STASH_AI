import { useMemo } from 'react';
import { resolveTaxJurisdiction, type TaxJurisdiction } from '../lib/tax/regions/registry';
import { useUserRegion } from './useUserRegion';

export interface UseRegionTaxResult {
  /** Resolved ISO country code (device locale / profile / override). */
  code: string | null;
  regionResolved: boolean;
  isUk: boolean;
  /** The tax experience this region should see (single country, Europe picker, UK, or unsupported). */
  jurisdiction: TaxJurisdiction;
}

/**
 * Resolves the user's tax jurisdiction from their region code. UK returns
 * { kind: 'uk' } — callers should defer to the bespoke UK calculator for that.
 */
export function useRegionTax(): UseRegionTaxResult {
  const { region, regionResolved, isUk } = useUserRegion();
  const jurisdiction = useMemo(() => resolveTaxJurisdiction(region), [region]);
  return { code: region, regionResolved, isUk, jurisdiction };
}
