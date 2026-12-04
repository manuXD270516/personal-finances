import type {
  ForecastAccuracyQuery,
  ForecastEvaluationsDto,
  ForecastScopeDto,
} from '@pf/forecasting/contracts';
import { DomainError, type Clock } from '@pf/shared-kernel';
import { MAX_REPORT_EXPORT_ROWS } from '../contracts/financial-reports.js';
import type { ForecastVsActualReportDto } from '../contracts/forecast-vs-actual.js';
import { csvCell, UTF8_BOM } from './csv.js';
import type { ReportAuditPort } from './ports/financial-reports.js';
import type { ReportingUnitOfWork } from './ports/index.js';

export interface ForecastVsActualParams {
  readonly userId: string | null;
  readonly workspaceId: string;
  /** Por omisión `TOTAL_EXPENSE`. */
  readonly scope?: ForecastScopeDto;
  readonly scopeRef?: string;
  /** Moneda de la serie líquida (`LIQUID_VARIABLE_OUTFLOW`); por omisión la moneda de reporte. */
  readonly currency?: string;
  /** 1–12; por omisión 1. */
  readonly monthsAhead?: number;
  /** Etiquetas de periodo `YYYY-MM`; por omisión los últimos 12 evaluados. */
  readonly from?: string;
  readonly to?: string;
}

export interface ForecastVsActualExport {
  readonly fileName: string;
  readonly contentType: 'text/csv; charset=utf-8';
  readonly body: Buffer;
  readonly rowCount: number;
}

export interface ForecastVsActualDeps {
  readonly uow: ReportingUnitOfWork;
  /** FORECAST se compone después de REPORTING: resolución tardía; sin él el reporte responde `DISABLED`. */
  readonly accuracy: () => ForecastAccuracyQuery | undefined;
  readonly audit?: ReportAuditPort;
  readonly clock: Clock;
}

const CSV_COLUMNS = [
  'period',
  'scope',
  'scope_ref',
  'months_ahead',
  'currency',
  'actual',
  'expected',
  'lower_80',
  'upper_80',
  'error',
  'abs_error',
  'in_interval_80',
  'in_interval_95',
  'model',
  'model_version',
] as const;

const disabled = (
  p: ForecastVsActualParams,
  scope: ForecastScopeDto,
  monthsAhead: number,
): ForecastEvaluationsDto => ({
  status: 'DISABLED',
  firstEvaluation: null,
  scope,
  scopeRef: p.scopeRef ?? null,
  currency: p.currency ?? '',
  monthsAhead,
  rows: [],
  indicators: { mae: null, coverage80: null, bias: null, mase: null, periods: 0, degraded: false },
});

/**
 * Reporte 16 «Pronóstico vs real» (add-forecast-accuracy, FR-REPORTING-008, decisión 6): REPORTING solo lee
 * `ForecastAccuracyQuery` (la evaluación vive en FORECAST; sin consumidor ni proyección propios, D249). Solo lectura salvo
 * la auditoría de la exportación, que va sin contenido.
 */
export class ForecastVsActualQueries {
  constructor(private readonly deps: ForecastVsActualDeps) {}

  get(p: ForecastVsActualParams): Promise<ForecastVsActualReportDto> {
    return this.deps.uow.run({ userId: p.userId, workspaceId: p.workspaceId }, () => this.compute(p));
  }

  /** CSV UTF-8 con BOM, coma y punto decimal (D366), una fila por periodo; la exportación se audita (D365). */
  async exportCsv(p: ForecastVsActualParams): Promise<ForecastVsActualExport> {
    const report = await this.get(p);
    const rows = report.rows;
    if (rows.length > MAX_REPORT_EXPORT_ROWS) {
      throw new DomainError(
        'REPORT_EXPORT_TOO_LARGE',
        `the export would have ${rows.length} rows and the limit is ${MAX_REPORT_EXPORT_ROWS}`,
      );
    }
    if (this.deps.audit) {
      const audit = this.deps.audit;
      await this.deps.uow.run({ userId: p.userId, workspaceId: p.workspaceId }, () =>
        audit.exported({
          workspaceId: p.workspaceId,
          userId: p.userId,
          reportId: 'FORECAST_VS_ACTUAL',
          filters: JSON.stringify({
            scope: report.scope,
            scopeRef: report.scopeRef,
            monthsAhead: report.monthsAhead,
            currency: report.currency,
            ...(p.from ? { from: p.from } : {}),
            ...(p.to ? { to: p.to } : {}),
          }),
          rowCount: rows.length,
        }),
      );
    }
    const lines = [
      [...CSV_COLUMNS],
      ...rows.map((r) => [
        r.period,
        report.scope,
        report.scopeRef ?? '',
        String(report.monthsAhead),
        r.actual.currency,
        r.actual.amount,
        r.prediction.amount,
        r.interval80.lower.amount,
        r.interval80.upper.amount,
        r.error.amount,
        r.absError.amount,
        String(r.inInterval80),
        String(r.inInterval95),
        r.model.name,
        r.model.version,
      ]),
    ].map((row) => row.map(csvCell).join(','));
    const slug = report.scope.toLowerCase().replace(/_/gu, '-');
    return {
      fileName: `forecast-vs-actual-${slug}-${report.monthsAhead}m.csv`,
      contentType: 'text/csv; charset=utf-8',
      body: Buffer.from(`${UTF8_BOM}${lines.join('\r\n')}\r\n`, 'utf8'),
      rowCount: rows.length,
    };
  }

  private async compute(p: ForecastVsActualParams): Promise<ForecastVsActualReportDto> {
    const scope = p.scope ?? 'TOTAL_EXPENSE';
    const monthsAhead = p.monthsAhead ?? 1;
    const query = this.deps.accuracy();
    const result = query
      ? await query.listEvaluations({
          workspaceId: p.workspaceId,
          scope,
          ...(p.scopeRef ? { scopeRef: p.scopeRef } : {}),
          ...(p.currency ? { currency: p.currency } : {}),
          monthsAhead,
          ...(p.from ? { from: p.from } : {}),
          ...(p.to ? { to: p.to } : {}),
        })
      : disabled(p, scope, monthsAhead);
    return { ...result, meta: { generatedAt: this.deps.clock.now().toString() } };
  }
}
