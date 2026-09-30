// lib/heroFigureLoader.ts
//
// IO wrapper around lib/heroFigure.ts for the surfaces that build their own
// safe-to-spend figure OUTSIDE the dashboard (the Money Profile pulse, the PDF
// export): they must quote what the hero shows. An active Runway ("make your
// money last") outranks the budget engine, and a Runway read that FAILS makes
// the figure unavailable — never the budget number a Runway user would not
// recognise (the same strict rule as Atlas, Solon and the audit).

import { loadActiveRunwayState } from './runwayStore';
import type { RunwayState } from './runway';
import { resolveHeroFigure, type HeroFigure, type HeroFigureData } from './heroFigure';

export interface LoadedHeroFigure {
    figure: HeroFigure;
    /** The active Runway, when one is what the hero shows (else null). */
    runway: RunwayState | null;
}

export async function loadHeroFigure(userId: string, data: HeroFigureData): Promise<LoadedHeroFigure> {
    let runway: RunwayState | null = null;
    let runwayUnavailable = false;
    try {
        runway = await loadActiveRunwayState(userId, true);
    } catch {
        runwayUnavailable = true;
    }
    return { figure: resolveHeroFigure({ runway, runwayUnavailable, data }), runway };
}
