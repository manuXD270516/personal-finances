import {
  DomainError,
  FinancialPeriodCalendar,
  LocalDate,
  PeriodCalendar,
  shiftLabel,
} from '@pf/shared-kernel';
import type {
  ForecastAccuracyDto,
  ForecastAccuracyIndicatorsDto,
  ForecastAccuracyQuery,
  ForecastEvaluationRowDto,
  ForecastEvaluationsDto,
  ForecastScopeDto,
  ForecastSeriesAccuracyDto,
} from '../contracts/index.js';
import {
  AccuracyAggregator,
  DEFAULT_ACCURACY_WINDOW,
  DEFAULT_DEGRADED_MASE,
  ForecastEvaluator,
  SERIES_SCOPES,
  type AccuracyIndicators,
} from '../domain/index.js';
import { seriesKeyOf } from './evaluate-ended-periods.js';
import { DEFAULT_ACCURACY_GRACE_DAYS, type ForecastingDeps, type StoredEvaluation } from './ports.js';
import { completedLocalDate } from './retention.js';

const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;

const scaleOfText = (amount: string): number => {
  const dot = amount.indexOf('.');
  return dot < 0 ? 0 : amount.length - dot - 1;
};

const money = (amount: string | null, currency: string) => (amount === null ? null : { amount, currency });

/** Indicadores de una serie y una cantidad de periodos hacia adelante a partir de sus evaluaciones. */
export function indicatorsOfRows(
  rows: readonly StoredEvaluation[],
  deps: Pick<ForecastingDeps, 'settings'>,
): AccuracyIndicators {
  const first = rows[0];
  return AccuracyAggregator.aggregate(
    rows.map((r) => ({
      period: r.period,
      prediction: r.prediction,
      actual: r.actual,
      inInterval80: ForecastEvaluator.evaluate(r, r.actual, scaleOfText(r.actual)).inInterval80,
      naiveValue: r.naiveValue,
    })),
    {
      scale: first ? scaleOfText(first.actual) : 2,
      window: deps.settings.accuracyWindow ?? DEFAULT_ACCURACY_WINDOW,
      degradedMase: deps.settings.degradedMase ?? DEFAULT_DEGRADED_MASE,
    },
  );
}

const indicatorsDto = (i: AccuracyIndicators, currency: string): ForecastAccuracyIndicatorsDto => ({
  mae: money(i.mae, currency),
  coverage80: i.coverage80,
  bias: money(i.bias, currency),
  mase: i.mase,
  periods: i.periods,
});

/** Precisión a 1 periodo por serie (clave `scope|scopeRef|currency`), para `ForecastSeries.accuracy`. */
export async function accuracyBySeries(
  deps: Pick<ForecastingDeps, 'settings' | 'evaluations'>,
  workspaceId: string,
): Promise<Map<string, ForecastSeriesAccuracyDto>> {
  const out = new Map<string, ForecastSeriesAccuracyDto>();
  if (!deps.evaluations) return out;
  const rows = await deps.evaluations.list(workspaceId, { monthsAhead: 1 });
  const bySeries = new Map<string, StoredEvaluation[]>();
  for (const r of rows) bySeries.set(seriesKeyOf(r), [...(bySeries.get(seriesKeyOf(r)) ?? []), r]);
  for (const [key, list] of bySeries) {
    const first = list[0];
    if (!first) continue;
    const i = indicatorsOfRows(list, deps);
    out.set(key, { ...indicatorsDto(i, first.currency), degraded: i.degraded });
  }
  return out;
}

/** Consultas de la precisión (openspec add-forecast-accuracy): lectura en la transacción del llamador. */
export class ForecastAccuracyQueries implements ForecastAccuracyQuery {
  constructor(private readonly deps: ForecastingDeps) {}

  async listEvaluations(
    input: Parameters<ForecastAccuracyQuery['listEvaluations']>[0],
  ): Promise<ForecastEvaluationsDto> {
    const { deps } = this;
    if (!(SERIES_SCOPES as readonly string[]).includes(input.scope)) {
      throw new DomainError('INVALID_FILTER', 'unknown scope').at('/scope');
    }
    if (!Number.isInteger(input.monthsAhead) || input.monthsAhead < 1 || input.monthsAhead > 12) {
      throw new DomainError('INVALID_FILTER', 'monthsAhead must be between 1 and 12').at('/monthsAhead');
    }
    for (const [pointer, value] of [
      ['/from', input.from],
      ['/to', input.to],
    ] as const) {
      if (value !== undefined && !PERIOD.test(value)) {
        throw new DomainError('INVALID_FILTER', 'period must be YYYY-MM').at(pointer);
      }
    }
    return deps.uow.run(input.workspaceId, async () => {
      const ws = await deps.settingsOf.settingsOf(input.workspaceId);
      const scope = input.scope;
      const scopeRef = input.scopeRef ?? null;
      const base = {
        scope,
        scopeRef,
        currency: input.currency ?? ws.reportingCurrency,
        monthsAhead: input.monthsAhead,
      };
      const empty = (
        status: 'NO_EVALUATIONS' | 'DISABLED',
        firstEvaluation: ForecastEvaluationsDto['firstEvaluation'],
      ) => ({
        status,
        firstEvaluation,
        ...base,
        rows: [],
        indicators: { ...indicatorsDto(indicatorsOfRows([], deps), base.currency), degraded: false },
      });
      if (!deps.settings.enabled || !deps.evaluations) return empty('DISABLED', null);
      const found = await deps.evaluations.list(input.workspaceId, {
        scope,
        scopeRef,
        ...(input.currency ? { currency: input.currency } : {}),
        monthsAhead: input.monthsAhead,
        ...(input.from ? { fromPeriod: input.from } : {}),
        ...(input.to ? { toPeriod: input.to } : {}),
      });
      // Una serie del gasto variable líquido es por moneda: sin moneda pedida, la de reporte o la primera.
      const currencies = [...new Set(found.map((r) => r.currency))].sort();
      const currency =
        input.currency ??
        (currencies.includes(ws.reportingCurrency)
          ? ws.reportingCurrency
          : (currencies[0] ?? ws.reportingCurrency));
      const rows = found.filter((r) => r.currency === currency);
      if (rows.length === 0)
        return { ...empty('NO_EVALUATIONS', await this.firstEvaluation(input, ws)), currency };
      const i = indicatorsOfRows(rows, deps);
      const rowDtos: ForecastEvaluationRowDto[] = rows.map((r) => {
        const scale = scaleOfText(r.actual);
        const e = ForecastEvaluator.evaluate(r, r.actual, scale);
        const m = (amount: string) => ({ amount, currency: r.currency });
        return {
          period: r.period,
          actual: m(r.actual),
          prediction: m(r.prediction),
          interval80: { lower: m(r.lower80), upper: m(r.upper80) },
          error: m(e.error),
          absError: m(e.absError),
          inInterval80: e.inInterval80,
          inInterval95: e.inInterval95,
          model: { name: r.modelName, version: r.modelVersion },
          forecastRunId: r.forecastRunId,
          evaluatedAt: r.evaluatedAt,
        };
      });
      return {
        status: 'AVAILABLE',
        firstEvaluation: null,
        ...base,
        currency,
        rows: rowDtos,
        indicators: { ...indicatorsDto(i, currency), degraded: input.monthsAhead === 1 && i.degraded },
      };
    });
  }

  async indicators(input: { readonly workspaceId: string }): Promise<ForecastAccuracyDto> {
    const { deps } = this;
    return deps.uow.run(input.workspaceId, async () => {
      if (!deps.settings.enabled || !deps.evaluations) return { series: [] };
      const rows = await deps.evaluations.list(input.workspaceId, {});
      const bySeries = new Map<string, StoredEvaluation[]>();
      for (const r of rows) bySeries.set(seriesKeyOf(r), [...(bySeries.get(seriesKeyOf(r)) ?? []), r]);
      const series = [...bySeries.values()].flatMap((list) => {
        const first = list[0];
        if (!first) return [];
        const horizons = [...new Set(list.map((r) => r.monthsAhead))].sort((a, b) => a - b);
        const byMonthsAhead = horizons.map((m) => ({
          monthsAhead: m,
          ...indicatorsDto(
            indicatorsOfRows(
              list.filter((r) => r.monthsAhead === m),
              deps,
            ),
            first.currency,
          ),
        }));
        const one = list.filter((r) => r.monthsAhead === 1);
        return [
          {
            scope: first.scope as ForecastScopeDto,
            scopeRef: first.scopeRef,
            currency: first.currency,
            byMonthsAhead,
            degraded: one.length > 0 && indicatorsOfRows(one, deps).degraded,
          },
        ];
      });
      return { series };
    });
  }

  /**
   * Primer periodo que se evaluará a `monthsAhead` periodos y desde cuándo (reporte sin periodos evaluados): el periodo
   * que la primera corrida completada pronostica a esa distancia (un periodo más tarde si la corrida terminó después de
   * su primer día), y `fin + gracia + 1`. Sin ninguna corrida completada, `null`.
   */
  private async firstEvaluation(
    input: { readonly workspaceId: string; readonly monthsAhead: number },
    ws: { readonly timeZone: string; readonly startDay: number },
  ): Promise<ForecastEvaluationsDto['firstEvaluation']> {
    const { deps } = this;
    const history = await deps.runs.list(input.workspaceId, {
      statuses: ['COMPLETED', 'SUPERSEDED'],
      limit: 500,
    });
    const dated = history
      .map((r) => ({ run: r, date: completedLocalDate(r, ws.timeZone) }))
      .filter((x): x is { run: (typeof history)[number]; date: string } => x.date !== null)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const first = dated[0];
    if (!first) return null;
    const startedIn = FinancialPeriodCalendar.periodOf(ws.startDay, LocalDate.parse(first.date)).label;
    let period = shiftLabel(startedIn, input.monthsAhead - 1);
    if (PeriodCalendar.rangeFor(period, ws.startDay).start.toString() < first.date)
      period = shiftLabel(period, 1);
    const grace = deps.settings.accuracyGraceDays ?? DEFAULT_ACCURACY_GRACE_DAYS;
    return {
      period,
      from: PeriodCalendar.rangeFor(period, ws.startDay)
        .end.plusDays(grace + 1)
        .toString(),
    };
  }
}
