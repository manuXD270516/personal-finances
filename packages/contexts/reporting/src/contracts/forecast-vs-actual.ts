/**
 * Reporte 16 «Pronóstico vs real» (add-forecast-accuracy, FR-REPORTING-008): la evaluación viene de FORECAST
 * (`ForecastAccuracyQuery`); REPORTING solo agrega `meta`.
 */
import type { ForecastEvaluationsDto } from '@pf/forecasting/contracts';

export interface ForecastVsActualReportDto extends ForecastEvaluationsDto {
  readonly meta: { readonly generatedAt: string };
}
