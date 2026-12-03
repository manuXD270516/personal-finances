import { Instant, LocalDate, PeriodCalendar, shiftLabel, type PeriodLabel } from '@pf/shared-kernel';
import type { ForecastRun } from '../domain/index.js';

/** Periodos terminados cuya corrida pronosticadora se conserva (decisión 16 del change 64). */
export const KEPT_PERIODS = 24;

/** Fecha local (en la zona del workspace) en que terminó la corrida, o `null` si no terminó. */
export const completedLocalDate = (run: ForecastRun, timeZone: string): string | null =>
  run.snapshot.completedAt === null
    ? null
    : LocalDate.ofInstant(Instant.parse(run.snapshot.completedAt), timeZone).toString();

/**
 * Corridas conservadas por la retención (decisión 16): por cada uno de los últimos `KEPT_PERIODS` periodos terminados, la
 * última corrida `COMPLETED` o `SUPERSEDED` cuya fecha local de fin es igual o anterior al primer día de ese periodo (la
 * que lo pronosticó). Compartida con la evaluación de la precisión (add-forecast-accuracy, decisión 2).
 */
export function keptRunIds(input: {
  readonly history: readonly ForecastRun[];
  readonly timeZone: string;
  readonly startDay: number;
  readonly currentPeriod: PeriodLabel;
}): Set<string> {
  const kept = new Set<string>();
  for (let i = 1; i <= KEPT_PERIODS; i += 1) {
    const start = PeriodCalendar.rangeFor(
      shiftLabel(input.currentPeriod, -i),
      input.startDay,
    ).start.toString();
    const forecasters = input.history
      .filter((r) => {
        const date = completedLocalDate(r, input.timeZone);
        return date !== null && date <= start;
      })
      .sort((a, b) => Date.parse(b.snapshot.completedAt ?? '') - Date.parse(a.snapshot.completedAt ?? ''));
    if (forecasters[0]) kept.add(forecasters[0].id);
  }
  return kept;
}
