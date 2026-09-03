// Multi-region tax registry — maps a resolved ISO country code to its tax model
// and groups the euro-area countries behind the app's single "Europe" region.
//
// Region gating resolves through lib/regionService.ts in priority order:
// user override → profiles.region_code → device-locale ISO code. The client now
// writes region_code whenever the user changes their region/currency (each region
// has a unique currency, so it's derived from the currency in context/CurrencyContext.tsx
// and components/onboarding/OnboardingFlow.tsx) — so the tax card follows the user's
// selection and falls back to device locale only when nothing is set. The UK is
// handled by its own bespoke calculator (components/UkTaxCard.tsx, app/uk-tax.tsx)
// and is intentionally excluded here ('GB' → kind 'uk').
//
// The CHAT is the one place GB is not excluded: app/region-tax-chat.tsx is now the
// single tax-chat screen for every region, so resolveTaxChatModel() maps the 'uk'
// jurisdiction onto GB_CHAT_MODEL. The calculator contract is unchanged.

import { AE_TAX } from './data/ae';
import { AU_TAX } from './data/au';
import { CA_TAX } from './data/ca';
import { DE_TAX } from './data/de';
import { ES_TAX } from './data/es';
import { FR_TAX } from './data/fr';
import { GB_CHAT_MODEL } from './data/gb';
import { IE_TAX } from './data/ie';
import { IT_TAX } from './data/it';
import { NG_TAX } from './data/ng';
import { NL_TAX } from './data/nl';
import { OM_TAX } from './data/om';
import { TR_TAX } from './data/tr';
import { US_TAX } from './data/us';
import type { RegionTaxModel } from './types';

/** Countries modelled as their own region (one model, no country picker). */
const DIRECT_MODELS: Record<string, RegionTaxModel> = {
  US: US_TAX,
  AU: AU_TAX,
  CA: CA_TAX,
  NG: NG_TAX,
  AE: AE_TAX,
  OM: OM_TAX,
  TR: TR_TAX,
};

/** Euro-area countries modelled individually behind the "Europe" region picker. */
export const EUROPE_MODELS: Record<string, RegionTaxModel> = {
  DE: DE_TAX,
  FR: FR_TAX,
  IE: IE_TAX,
  ES: ES_TAX,
  NL: NL_TAX,
  IT: IT_TAX,
};

/** Ordered list for the Europe country picker. */
export const EUROPE_PICKER: RegionTaxModel[] = [DE_TAX, FR_TAX, IE_TAX, ES_TAX, NL_TAX, IT_TAX];

/** Default country shown for a euro-area user whose exact country we don't model. */
const EUROPE_DEFAULT_CODE = 'DE';

/**
 * Euro-area ISO codes that route to the "Europe" region. Mirrors the EU euro set
 * used by lib/regionDetector.ts so currency and tax detection stay consistent.
 */
const EURO_AREA_CODES = new Set([
  'DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PT', 'IE',
  'FI', 'GR', 'SK', 'SI', 'LU', 'MT', 'EE', 'LV', 'LT', 'CY', 'HR',
]);

export type TaxJurisdiction =
  | { kind: 'uk' }
  | { kind: 'single'; model: RegionTaxModel }
  | { kind: 'europe'; model: RegionTaxModel; defaultCode: string; picker: RegionTaxModel[] }
  | { kind: 'unsupported' };

/** All ISO codes that get a dashboard tax card (excludes UK, which has its own). */
export const TAX_CARD_CODES = new Set<string>([
  ...Object.keys(DIRECT_MODELS),
  ...Object.keys(EUROPE_MODELS),
]);

/** Resolve a device/profile ISO code to the tax experience it should see. */
export function resolveTaxJurisdiction(code: string | null | undefined): TaxJurisdiction {
  const iso = code?.trim().toUpperCase();
  if (!iso) return { kind: 'unsupported' };
  if (iso === 'GB') return { kind: 'uk' };

  const direct = DIRECT_MODELS[iso];
  if (direct) return { kind: 'single', model: direct };

  const euExact = EUROPE_MODELS[iso];
  if (euExact) {
    return { kind: 'europe', model: euExact, defaultCode: iso, picker: EUROPE_PICKER };
  }
  // 'EU' is the sentinel written when a user picks the generic "Europe" region
  // (EUR currency) without a specific country — the screen's picker lets them choose.
  if (iso === 'EU' || EURO_AREA_CODES.has(iso)) {
    return {
      kind: 'europe',
      model: EUROPE_MODELS[EUROPE_DEFAULT_CODE],
      defaultCode: EUROPE_DEFAULT_CODE,
      picker: EUROPE_PICKER,
    };
  }
  return { kind: 'unsupported' };
}

/**
 * The model the TAX CHAT should use for a region. Unlike the calculator, the chat
 * covers GB too — the UK take-home maths still lives in the bespoke calculator, but
 * the conversation runs through the one shared client (lib/tax/regions/chat.ts).
 */
export function resolveTaxChatModel(code: string | null | undefined): RegionTaxModel | null {
  return taxChatModelFor(resolveTaxJurisdiction(code));
}

/** Same mapping, for a jurisdiction that has already been resolved. */
export function taxChatModelFor(jurisdiction: TaxJurisdiction): RegionTaxModel | null {
  if (jurisdiction.kind === 'uk') return GB_CHAT_MODEL;
  if (jurisdiction.kind === 'single' || jurisdiction.kind === 'europe') return jurisdiction.model;
  return null;
}

/** Every ISO code the tax CHAT can serve — the card codes plus the UK. */
export const TAX_CHAT_CODES = new Set<string>([...TAX_CARD_CODES, 'GB']);

/** Look up a single model by exact ISO code (used by the Europe picker). */
export function getTaxModel(code: string | null | undefined): RegionTaxModel | null {
  const iso = code?.trim().toUpperCase();
  if (!iso) return null;
  return DIRECT_MODELS[iso] ?? EUROPE_MODELS[iso] ?? null;
}

/** Does this ISO code get a (non-UK) regional tax card / screen? */
export function hasRegionTaxModel(code: string | null | undefined): boolean {
  const iso = code?.trim().toUpperCase();
  return !!iso && iso !== 'GB' && (iso === 'EU' || TAX_CARD_CODES.has(iso) || EURO_AREA_CODES.has(iso));
}

/** All models, for tests / knowledge generation. */
export const ALL_REGION_MODELS: RegionTaxModel[] = [
  US_TAX, CA_TAX, AU_TAX, NG_TAX, AE_TAX, OM_TAX, TR_TAX, DE_TAX, FR_TAX, IE_TAX, ES_TAX, NL_TAX, IT_TAX,
];
