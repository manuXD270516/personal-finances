import { seriesKey, sortSeries } from './logic';
import type { ForecastScope, ForecastSeries } from './types';

/** Ruta de la vista (sin prefijo de locale) del reporte 16 y su parámetro de URL. */
export const FORECAST_VS_ACTUAL_PATH = '/reportes/pronostico-vs-real';

/** Periodos hacia adelante que ofrece el selector (la API admite de 1 a 12). */
export const ACCURACY_HORIZONS = [1, 2, 3, 6, 12] as const;
export type AccuracyHorizon = (typeof ACCURACY_HORIZONS)[number];
export const DEFAULT_ACCURACY_HORIZON: AccuracyHorizon = 1;

export const isAccuracyHorizon = (value: number): value is AccuracyHorizon =>
  (ACCURACY_HORIZONS as readonly number[]).includes(value);

export function parseAccuracyHorizon(raw: string | null | undefined): AccuracyHorizon {
  const n = raw && /^\d{1,2}$/.test(raw) ? Number(raw) : Number.NaN;
  return isAccuracyHorizon(n) ? n : DEFAULT_ACCURACY_HORIZON;
}

export interface AccuracySelection {
  readonly horizon: AccuracyHorizon;
  /** `TOTAL_EXPENSE`, `CATEGORY:<id>`… (misma clave que el selector de `/pronosticos`). */
  readonly series: string | undefined;
}

/** Selección a partir de la URL (`?horizonte=3&serie=CATEGORY:<id>`). */
export function accuracySelectionFromSearch(search: URLSearchParams): AccuracySelection {
  const series = search.get('serie')?.trim();
  return {
    horizon: parseAccuracyHorizon(search.get('horizonte')),
    series: series && /^[A-Z_]+(:[0-9a-fA-F-]{8,40})?$/.test(series) ? series : undefined,
  };
}

export function accuracySelectionToSearch(sel: AccuracySelection): URLSearchParams {
  const q = new URLSearchParams();
  if (sel.horizon !== DEFAULT_ACCURACY_HORIZON) q.set('horizonte', String(sel.horizon));
  if (sel.series && sel.series !== 'TOTAL_EXPENSE') q.set('serie', sel.series);
  return q;
}

/** Alcance y referencia de la serie elegida (`CATEGORY:<id>` → `{scope, scopeRef}`); por omisión el gasto total. */
export function seriesParams(key: string | undefined): { scope: string; scopeRef: string | null } {
  if (!key) return { scope: 'TOTAL_EXPENSE', scopeRef: null };
  const [scope = 'TOTAL_EXPENSE', ref] = key.split(':');
  return { scope, scopeRef: ref ?? null };
}

/** Ruta de la API del reporte 16 (`format=csv` para la exportación). */
export function forecastVsActualApiPath(base: string, sel: AccuracySelection, format?: 'csv'): string {
  const { scope, scopeRef } = seriesParams(sel.series);
  const q = new URLSearchParams({ scope, monthsAhead: String(sel.horizon) });
  if (scopeRef) q.set('scopeRef', scopeRef);
  if (format) q.set('format', format);
  return `${base}/reports/forecast-vs-actual?${q.toString()}`;
}

/** Series que ofrece el selector: las del pronóstico vigente (sin la serie líquida) o, sin él, el gasto total. */
export function accuracySeriesOptions(
  series: readonly ForecastSeries[] | undefined,
): readonly { key: string; scope: ForecastScope; name: string }[] {
  const usable = sortSeries((series ?? []).filter((s) => (s.scope as string) !== 'LIQUID_VARIABLE_OUTFLOW'));
  if (usable.length === 0) return [{ key: 'TOTAL_EXPENSE', scope: 'TOTAL_EXPENSE', name: 'TOTAL_EXPENSE' }];
  return usable.map((s) => ({ key: seriesKey(s), scope: s.scope, name: s.name }));
}

/** Primer y último día del mes calendario de una etiqueta de periodo `YYYY-MM`. */
export function periodBounds(period: string): { from: string; to: string } {
  const [y = 0, m = 1] = period.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${period}-01`, to: `${period}-${String(last).padStart(2, '0')}` };
}

/**
 * Detalle de un periodo (Could, FR-REPORTING-010): el reporte de gastos por categoría del periodo, o el de ingresos y
 * gastos para el ingreso total. Los periodos se identifican por su mes (día de inicio 1).
 */
export function drillHref(
  href: (path: string) => string,
  scope: string,
  scopeRef: string | null,
  period: string,
): string {
  const { from, to } = periodBounds(period);
  const q = new URLSearchParams({ from, to });
  if (scope === 'TOTAL_INCOME') return href(`/reportes/ingresos-gastos?${q.toString()}`);
  if (scope === 'CATEGORY' && scopeRef) q.set('categoryId', scopeRef);
  return href(`/reportes/gastos-por-categoria?${q.toString()}`);
}
