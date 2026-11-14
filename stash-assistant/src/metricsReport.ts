// `npm run metrics`, as a function: the report for a database file. Reads the events only, read-only, with no key (store/sqlite.ts readEventsFromFile).
import { computeMetrics, formatMetrics } from './metrics';
import { readEventsFromFile } from './store/sqlite';

export function metricsReport(file: string, now: Date = new Date()): string {
  return formatMetrics(computeMetrics(readEventsFromFile(file), now));
}
