import {
  FinancialPeriodCalendar,
  FlowValuation,
  LocalDate,
  Money,
  PeriodCalendar,
  currency,
  dec,
  shiftLabel,
  type FlowRates,
  type PeriodLabel,
} from '@pf/shared-kernel';
import {
  AccuracyAggregator,
  ForecastEvaluator,
  PeriodSeriesBuilder,
  VariableLiquidOutflowBuilder,
  type PeriodAggregate,
  type PeriodHistory,
  type SeriesRule,
} from '../domain/index.js';
import { withMergedCategories } from './merge-history.js';
import {
  DEFAULT_ACCURACY_GRACE_DAYS,
  type AccuracyScopeType,
  type ForecastingDeps,
  type StoredEvaluation,
  type StoredSeries,
} from './ports.js';
import { KEPT_PERIODS, completedLocalDate, keptRunIds } from './retention.js';

export interface EvaluationSummary {
  readonly workspaces: number;
  /** Filas de evaluación escritas (nuevas o reevaluadas con un real distinto). */
  readonly evaluated: number;
  readonly failed: number;
  /** Solo el nombre del error. */
  readonly errors: readonly string[];
}

/** Cantidad de periodos terminados que se (re)evalúan en cada trabajo diario (D440). */
export const REEVALUATED_PERIODS = 3;
/** Los reales de más de un periodo antes del primero evaluado no se piden: solo el anterior, para el ingenuo. */
const LOOKBACK_FOR_NAIVE = 1;

const scaleOfText = (amount: string): number => {
  const dot = amount.indexOf('.');
  return dot < 0 ? 0 : amount.length - dot - 1;
};

const monthIndex = (label: string): number => {
  const [y, m] = label.split('-').map(Number) as [number, number];
  return y * 12 + (m - 1);
};

export const seriesKeyOf = (s: {
  readonly scope: string;
  readonly scopeRef: string | null;
  readonly currency: string;
}): string => `${s.scope}|${s.scopeRef ?? ''}|${s.currency}`;

/** Tipo de serie para las métricas (sin identificadores). */
export const scopeTypeOf = (scope: string): AccuracyScopeType => {
  switch (scope) {
    case 'TOTAL_EXPENSE':
      return 'total';
    case 'TOTAL_INCOME':
      return 'income';
    case 'CATEGORY_GROUP':
      return 'group';
    case 'LIQUID_VARIABLE_OUTFLOW':
      return 'liquid';
    default:
      return 'category';
  }
};

interface Candidate {
  readonly period: string;
  readonly series: StoredSeries;
  readonly monthsAhead: number;
  readonly runId: string;
  readonly point: StoredSeries['points'][number];
}

/**
 * `EvaluateEndedPeriods` (openspec add-forecast-accuracy, decisiones 2, 3 y 8; D440): paso diario de `forecasting.schedule`.
 * Por workspace y UNO a UNO evalúa los 3 últimos periodos terminados que ya pasaron la gracia (por omisión 5 días): cada
 * punto publicado por las corridas conservadas que lo pronosticaron (hasta el día en que el periodo empezó; la completada
 * más tarde si dos pronosticaron el mismo punto) se compara con el real calculado con la regla de la historia. Un periodo
 * sin ninguna transacción no se evalúa; una evaluación ya guardada solo se reescribe si cambió el real. Lecturas en serie
 * dentro de la unidad de trabajo del workspace; sin consumidores ni conexiones nuevas.
 */
export class EvaluateEndedPeriods {
  constructor(private readonly deps: ForecastingDeps) {}

  async run(): Promise<EvaluationSummary> {
    const { deps } = this;
    if (!deps.settings.enabled || !deps.evaluations) {
      return { workspaces: 0, evaluated: 0, failed: 0, errors: [] };
    }
    let workspaces = 0;
    let evaluated = 0;
    const errors: string[] = [];
    // Promedio entre series y workspaces por tipo de serie (sin identificadores).
    const mase = new Map<AccuracyScopeType, number[]>();
    const coverage = new Map<AccuracyScopeType, number[]>();
    for (const { workspaceId } of await deps.workspaces.list()) {
      try {
        const result = await deps.uow.run(workspaceId, () => this.evaluateWorkspace(workspaceId));
        evaluated += result.written;
        workspaces += 1;
        for (const m of result.metrics) {
          if (m.mase !== null) mase.set(m.scopeType, [...(mase.get(m.scopeType) ?? []), m.mase]);
          if (m.coverage80 !== null) {
            coverage.set(m.scopeType, [...(coverage.get(m.scopeType) ?? []), m.coverage80]);
          }
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.name : typeof err);
      }
    }
    const mean = (list: readonly number[] | undefined): number | null =>
      list && list.length > 0 ? list.reduce((a, v) => a + v, 0) / list.length : null;
    for (const scopeType of new Set([...mase.keys(), ...coverage.keys()])) {
      deps.metrics.accuracy?.({
        scopeType,
        mase: mean(mase.get(scopeType)),
        coverage80: mean(coverage.get(scopeType)),
      });
    }
    return { workspaces, evaluated, failed: errors.length, errors };
  }

  /** Dentro de la unidad de trabajo del workspace. */
  async evaluateWorkspace(workspaceId: string): Promise<{
    readonly written: number;
    readonly metrics: readonly {
      readonly scopeType: AccuracyScopeType;
      readonly mase: number | null;
      readonly coverage80: number | null;
    }[];
  }> {
    const { deps } = this;
    const evaluations = deps.evaluations;
    if (!evaluations) return { written: 0, metrics: [] };
    const ws = await deps.settingsOf.settingsOf(workspaceId);
    const now = deps.clock.now();
    const today = LocalDate.ofInstant(now, ws.timeZone);
    const todayText = today.toString();
    const graceDays = deps.settings.accuracyGraceDays ?? DEFAULT_ACCURACY_GRACE_DAYS;
    const current = FinancialPeriodCalendar.periodOf(ws.startDay, today).label;

    // Los 3 últimos periodos terminados que ya pasaron la gracia: fin + gracia + 1 ≤ hoy.
    const eligible: PeriodLabel[] = [];
    for (let k = 1; k <= REEVALUATED_PERIODS + 2 && eligible.length < REEVALUATED_PERIODS; k += 1) {
      const label = shiftLabel(current, -k);
      const end = PeriodCalendar.rangeFor(label, ws.startDay).end;
      if (end.plusDays(graceDays + 1).toString() <= todayText) eligible.push(label);
    }
    let written = 0;
    if (eligible.length > 0) {
      written = await this.evaluatePeriods(workspaceId, ws, today, current, eligible, now.toString());
    }
    // Retención: las evaluaciones viven 24 meses.
    await evaluations.purgeBefore(workspaceId, shiftLabel(current, -KEPT_PERIODS));
    return { written, metrics: await this.metricsOf(workspaceId, current) };
  }

  private async evaluatePeriods(
    workspaceId: string,
    ws: Awaited<ReturnType<ForecastingDeps['settingsOf']['settingsOf']>>,
    today: LocalDate,
    current: PeriodLabel,
    eligible: readonly PeriodLabel[],
    nowIso: string,
  ): Promise<number> {
    const { deps } = this;
    const evaluations = deps.evaluations;
    if (!evaluations) return 0;
    const target = currency(ws.reportingCurrency, ws.reportingScale);

    // Corridas conservadas por la retención y la fecha local de su fin.
    const history = await deps.runs.list(workspaceId, { statuses: ['COMPLETED', 'SUPERSEDED'], limit: 500 });
    const kept = keptRunIds({
      history,
      timeZone: ws.timeZone,
      startDay: ws.startDay,
      currentPeriod: current,
    });
    const latest = await deps.runs.latestCompleted(workspaceId);
    if (latest) kept.add(latest.id);
    const retained = history.filter((r) => kept.has(r.id));

    // Candidatos por periodo: lo pronosticado por las corridas hasta el día en que el periodo empezó.
    const seriesCache = new Map<string, readonly StoredSeries[]>();
    const candidates: Candidate[] = [];
    for (const period of eligible) {
      const start = PeriodCalendar.rangeFor(period, ws.startDay).start.toString();
      const runs = retained
        .filter((r) => {
          const date = completedLocalDate(r, ws.timeZone);
          return date !== null && date <= start;
        })
        .sort((a, b) => Date.parse(b.snapshot.completedAt ?? '') - Date.parse(a.snapshot.completedAt ?? ''));
      const taken = new Set<string>();
      for (const run of runs) {
        let rows = seriesCache.get(run.id);
        if (!rows) {
          rows = await deps.series.listByRun(workspaceId, run.id);
          seriesCache.set(run.id, rows);
        }
        for (const series of rows) {
          if (!ForecastEvaluator.isEvaluable(series.status)) continue;
          for (const point of series.points) {
            if (point.period !== period) continue;
            const key = `${seriesKeyOf(series)}|${point.monthsAhead}`;
            if (taken.has(key)) continue;
            taken.add(key);
            candidates.push({ period, series, monthsAhead: point.monthsAhead, runId: run.id, point });
          }
        }
      }
    }
    if (candidates.length === 0) return 0;

    // Real: la historia del periodo y del anterior (para el ingenuo), valorada con la tasa de la fecha de cada flujo.
    const oldest = eligible.reduce((m, l) => (l < m ? l : m));
    const maxPeriods = monthIndex(current) - monthIndex(oldest) + LOOKBACK_FOR_NAIVE;
    const range = PeriodSeriesBuilder.queryRange(today, ws.startDay, maxPeriods);
    if (!range) return 0;
    // Lecturas en serie: nunca consultas en paralelo sobre el mismo cliente.
    const rows = await withMergedCategories(
      deps.categoryMerge,
      workspaceId,
      await deps.flows.loadFlows(workspaceId, range.dateFrom, range.dateTo),
    );
    const foreign = rows.filter((r) => r.amount.currency !== target.code);
    const rates: FlowRates<unknown> = await FlowValuation.resolveRates({
      flows: foreign.map((r) => ({
        date: r.businessDate,
        amount: Money.parse(r.amount.amount, r.amount.currency, scaleOfText(r.amount.amount)),
      })),
      target,
      timeZone: ws.timeZone,
      now: deps.clock.now(),
      windowDays: deps.settings.rateValidityWindowDays,
      resolve: (input) => deps.rates.resolve(workspaceId, input),
      keyOf: (r) => JSON.stringify(r),
    });
    const periodsHistory: PeriodHistory = PeriodSeriesBuilder.build({
      rows,
      today,
      startDay: ws.startDay,
      maxPeriods,
      target,
      rateFor: (code, date) => rates.rateFor(code, date),
    });
    const aggregates = new Map<string, PeriodAggregate>(periodsHistory.periods.map((p) => [p.label, p]));

    const catalog = await deps.categories.catalog(workspaceId);
    const liquid = candidates.some((c) => c.series.scope === 'LIQUID_VARIABLE_OUTFLOW')
      ? await this.liquidHistory(workspaceId, ws.startDay, range)
      : null;

    const existing = new Map<string, StoredEvaluation>();
    for (const e of await evaluations.listByPeriods(workspaceId, [...eligible])) {
      existing.set(`${seriesKeyOf(e)}|${e.monthsAhead}|${e.period}`, e);
    }

    const toWrite: StoredEvaluation[] = [];
    for (const c of candidates) {
      const aggregate = aggregates.get(c.period);
      // Un periodo sin ninguna transacción no se evalúa (hueco; supuesto 1): su real 0 sería casi siempre un import pendiente.
      if (!aggregate || !aggregate.active) continue;
      const previous = aggregates.get(shiftLabel(c.period as PeriodLabel, -1)) ?? null;
      const scale = c.series.scale;
      let actual: string | null;
      let naive: string | null;
      if (c.series.scope === 'LIQUID_VARIABLE_OUTFLOW') {
        const h = liquid?.byCurrency.get(c.series.currency);
        actual = (h?.periods.get(c.period as PeriodLabel)?.value ?? dec('0')).toFixed(scale);
        const prev = h?.periods.get(shiftLabel(c.period as PeriodLabel, -1));
        naive = previous === null ? null : (prev?.value ?? dec('0')).toFixed(scale);
      } else {
        const rule: SeriesRule = {
          scope: c.series.scope,
          scopeRef: c.series.scopeRef,
          groupedCategoryIds: c.series.groupedCategoryIds,
          groupCategoryIds:
            c.series.scope === 'CATEGORY_GROUP'
              ? catalog.categories.filter((k) => k.groupId === c.series.scopeRef).map((k) => k.categoryId)
              : [],
        };
        const value = ForecastEvaluator.actualOf(rule, aggregate);
        if (value === null) continue;
        actual = value.toFixed(scale);
        const prevValue = previous === null ? null : ForecastEvaluator.actualOf(rule, previous);
        naive = prevValue === null ? null : prevValue.toFixed(scale);
      }
      const found = existing.get(`${seriesKeyOf(c.series)}|${c.monthsAhead}|${c.period}`);
      const row: StoredEvaluation = {
        workspaceId,
        period: c.period,
        scope: c.series.scope,
        scopeRef: c.series.scopeRef,
        currency: c.series.currency,
        monthsAhead: c.monthsAhead,
        forecastRunId: c.runId,
        modelName: c.series.modelName ?? '',
        modelVersion: c.series.modelVersion ?? '',
        prediction: c.point.prediction,
        lower80: c.point.lower80,
        upper80: c.point.upper80,
        lower95: c.point.lower95,
        upper95: c.point.upper95,
        actual,
        naiveValue: naive,
        evaluatedAt: found && !changed(found, actual, naive, c) ? found.evaluatedAt : nowIso,
        firstEvaluatedAt: found?.firstEvaluatedAt ?? nowIso,
      };
      if (found && !changed(found, actual, naive, c)) continue;
      toWrite.push(row);
    }
    if (toWrite.length > 0) await evaluations.upsertAll(toWrite);
    return toWrite.length;
  }

  private async liquidHistory(
    workspaceId: string,
    startDay: number,
    range: { readonly dateFrom: string; readonly dateTo: string },
  ) {
    const { deps } = this;
    if (!deps.liquidAccounts || !deps.flows.loadLiquidFlows) return null;
    const accounts = await deps.liquidAccounts.liquidAccounts(workspaceId);
    if (accounts.length === 0) return null;
    const flows = await deps.flows.loadLiquidFlows(workspaceId, range.dateFrom, range.dateTo);
    const resolved = await deps.known.listResolved(workspaceId, range.dateFrom, range.dateTo, 'OUTFLOW');
    return VariableLiquidOutflowBuilder.build({
      accounts,
      flows,
      resolved: resolved.map((r) => ({
        kind: r.kind,
        managedBy: r.managedBy,
        transactionDate: r.transactionDate,
        accountId: r.accountId ?? null,
        amount: r.amount,
      })),
      startDay,
    });
  }

  /** Indicadores a 1 periodo por serie, para las métricas por tipo de serie. */
  private async metricsOf(workspaceId: string, current: PeriodLabel) {
    const { deps } = this;
    const evaluations = deps.evaluations;
    if (!evaluations) return [];
    const rows = await evaluations.list(workspaceId, {
      monthsAhead: 1,
      fromPeriod: shiftLabel(current, -(deps.settings.accuracyWindow ?? 12) - 3),
    });
    const bySeries = new Map<string, StoredEvaluation[]>();
    for (const r of rows) bySeries.set(seriesKeyOf(r), [...(bySeries.get(seriesKeyOf(r)) ?? []), r]);
    const out: { scopeType: AccuracyScopeType; mase: number | null; coverage80: number | null }[] = [];
    for (const list of bySeries.values()) {
      const first = list[0];
      if (!first) continue;
      const indicators = AccuracyAggregator.aggregate(
        list.map((r) => ({
          period: r.period,
          prediction: r.prediction,
          actual: r.actual,
          inInterval80: ForecastEvaluator.evaluate(r, r.actual, scaleOfText(r.actual)).inInterval80,
          naiveValue: r.naiveValue,
        })),
        { scale: scaleOfText(first.actual), window: deps.settings.accuracyWindow ?? 12 },
      );
      out.push({
        scopeType: scopeTypeOf(first.scope),
        mase: indicators.mase === null ? null : Number.parseFloat(indicators.mase),
        coverage80: indicators.coverage80 === null ? null : Number.parseFloat(indicators.coverage80),
      });
    }
    return out;
  }
}

const same = (a: string, b: string): boolean => dec(a).eq(dec(b));

/** ¿Cambió algo de lo guardado? (el real, el ingenuo, el punto o la corrida evaluada). */
function changed(found: StoredEvaluation, actual: string, naive: string | null, c: Candidate): boolean {
  if (!same(found.actual, actual)) return true;
  if ((found.naiveValue === null) !== (naive === null)) return true;
  if (found.naiveValue !== null && naive !== null && !same(found.naiveValue, naive)) return true;
  return (
    found.forecastRunId !== c.runId ||
    !same(found.prediction, c.point.prediction) ||
    !same(found.lower80, c.point.lower80) ||
    !same(found.upper80, c.point.upper80) ||
    !same(found.lower95, c.point.lower95) ||
    !same(found.upper95, c.point.upper95)
  );
}
