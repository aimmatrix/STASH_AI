// The four synthetic personas (PLAN.md section 1.1). Persona code lives in ./personas/*.
import type { Persona, PersonaId } from '../types';
import { sam } from './personas/sam';
import { priya } from './personas/priya';
import { jay } from './personas/jay';
import { alex } from './personas/alex';

export const PERSONAS: Record<PersonaId, Persona> = { sam, priya, jay, alex };

export const PERSONA_LIST: Persona[] = [sam, priya, jay, alex];

export function getPersona(id: string): Persona | undefined {
  return Object.prototype.hasOwnProperty.call(PERSONAS, id) ? PERSONAS[id as PersonaId] : undefined;
}
