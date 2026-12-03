import { Instant } from '@pf/shared-kernel';
import { describe, expect, it } from 'vitest';
import { ForecastRun, type FlowRow } from '../domain/index.js';
import { EvaluateEndedPeriods } from './evaluate-ended-periods.js';
import { ForecastAccuracyQueries } from './forecast-accuracy-queries.js';
import { ForecastQueries } from './forecast-queries.js';
import type { StoredPoint, StoredSeries } from './ports.js';
import { ScheduleForecastRuns } from './schedule-forecast-runs.js';
import { buildWorld, type TestWorld } from './testing/in-memory.js';

const WS = 'w1';

const expense = (date: string, amount: string, categoryId = 'rest'): FlowRow => ({
  businessDate: date,
  nature: 'EXPENSE',
  categoryId,
  amount: { amount, currency: 'BOB' },
});

const point = (period: string, monthsAhead: number, prediction = '4350.00'): StoredPoint => ({
  period,
  monthsAhead,
  prediction,
  lower80: '3980.00',
  upper80: '4790.00',
  lower95: '3700.00',
  upper95: '5000.00',
  baselineValue: prediction,
  knownFuture: null,
  predictedVariable: null,
  variableLower80: null,
  variableUpper80: null,
  knownBlankCount: 0,
  drivers: null,
});

const series = (
  runId: string,
  over: Partial<StoredSeries> & Pick<StoredSeries, 'scope' | 'status' | 'points'>,
  workspaceId = WS,
): StoredSeries => ({
  id: `${runId}-${over.scope}-${over.scopeRef ?? 'x'}`,
  runId,
  workspaceId,
  opaqueRef: 'x1',
  scopeRef: null,
  name: over.scope,
  currency: 'BOB',
  scale: 2,
  readiness: over.status === 'INSUFFICIENT' ? 'INSUFFICIENT' : 'MODEL',
  readinessReasons: [],
  historyFrom: null,
  historyTo: null,
  historyPeriods: 8,
  groupedCategoryIds: [],
  modelName: over.status === 'PUBLISHED' ? 'ets' : null,
  modelVersion: over.status === 'PUBLISHED' ? '1.2' : null,
  baselineMethod: null,
  baselineN: null,
  selectedBy: null,
  mase: null,
  baselineMase: null,
  coverage80: null,
  confidence: null,
  ...over,
});

/** Corrida completada en `completedAt` con las series dadas (y reemplazada si hay otra posterior). */
const addRun = (
  w: TestWorld,
  id: string,
  completedAt: string,
  list: readonly StoredSeries[],
  status: 'COMPLETED' | 'INSUFFICIENT_DATA' = 'COMPLETED',
  workspaceId = WS,
): void => {
  const run = ForecastRun.request({
    id,
    workspaceId,
    trigger: 'SCHEDULED',
    requestedBy: null,
    at: completedAt,
    reportingCurrency: 'BOB',
  });
  run.start(completedAt);
  if (status === 'COMPLETED') {
    run.complete({
      at: completedAt,
      asOfPeriod: '2026-10',
      datasetSnapshotId: 'sha256:x',
      serviceVersion: '0.1.0',
      seriesPublished: 1,
      seriesInsufficient: 0,
      seriesInvalid: 0,
    });
  } else {
    run.noData({ at: completedAt, asOfPeriod: '2026-10', seriesInsufficient: 1 });
  }
  w.runs.rows.set(id, run);
  w.series.rows.push(...list);
};

const NOV = '2026-11';
const novFlows = (): FlowRow[] => [
  expense('2026-10-10', '4000.00'),
  expense('2026-11-05', '4000.00'),
  expense('2026-11-20', '512.40'),
];

/** Mundo con la corrida del 2026-11-01 que esperaba 4350.00 para el gasto total de 2026-11 y "Gimnasio" sin datos. */
const worldWithRun = (now: string): TestWorld => {
  const w = buildWorld(now);
  w.flows = novFlows();
  w.categories = {
    groups: [{ groupId: 'g1', name: 'Vida diaria' }],
    categories: [{ categoryId: 'rest', groupId: 'g1', name: 'Restaurantes', uncategorized: false }],
  };
  addRun(w, 'r-nov01', '2026-11-01T09:15:00.000Z', [
    series('r-nov01', { scope: 'TOTAL_EXPENSE', status: 'PUBLISHED', points: [point(NOV, 1)] }),
    series('r-nov01', { scope: 'CATEGORY', scopeRef: 'gym', status: 'INSUFFICIENT', points: [] }),
  ]);
  return w;
};

const evaluate = (w: TestWorld) => new EvaluateEndedPeriods(w.deps).run();

describe('EvaluateEndedPeriods', () => {
  it('[TC-FORECAST-ACCURACY-001] la evaluación de 2026-11 a 1 periodo registra el real 4512.40 contra el esperado 4350.00', async () => {
    const w = worldWithRun('2026-12-06T15:00:00.000Z');
    await evaluate(w);
    const row = w.evaluations.rows.find((r) => r.period === NOV && r.monthsAhead === 1);
    expect(row).toMatchObject({
      scope: 'TOTAL_EXPENSE',
      prediction: '4350.00',
      actual: '4512.40',
      naiveValue: '4000.00',
      forecastRunId: 'r-nov01',
      modelName: 'ets',
      modelVersion: '1.2',
    });
    const dto = await new ForecastAccuracyQueries(w.deps).listEvaluations({
      workspaceId: WS,
      scope: 'TOTAL_EXPENSE',
      monthsAhead: 1,
    });
    expect(dto.rows[0]).toMatchObject({
      error: { amount: '162.40', currency: 'BOB' },
      absError: { amount: '162.40', currency: 'BOB' },
      inInterval80: true,
    });
  });

  it('[TC-FORECAST-ACCURACY-002] una serie no publicada no tiene filas de evaluación', async () => {
    const w = worldWithRun('2026-12-06T15:00:00.000Z');
    await evaluate(w);
    expect(w.evaluations.rows.filter((r) => r.scopeRef === 'gym')).toEqual([]);
  });

  it('[TC-FORECAST-ACCURACY-004] el trabajo del 2026-12-05 no evalúa 2026-11 y el del 2026-12-06 sí', async () => {
    const w = worldWithRun('2026-12-05T15:00:00.000Z');
    await evaluate(w);
    expect(w.evaluations.rows).toEqual([]);
    w.clock.set(Instant.parse('2026-12-06T15:00:00.000Z'));
    const summary = await evaluate(w);
    expect(summary.evaluated).toBe(1);
    expect(w.evaluations.rows).toHaveLength(1);
  });

  it('[TC-FORECAST-ACCURACY-005] un import tardío reevalúa 2026-11 con real 4592.40 y error +242.40; sin cambios no se reescribe', async () => {
    const w = worldWithRun('2026-12-06T15:00:00.000Z');
    await evaluate(w);
    const first = w.evaluations.rows[0];
    expect(first?.evaluatedAt).toBe('2026-12-06T15:00:00.000Z');
    w.clock.set(Instant.parse('2026-12-10T15:00:00.000Z'));
    const unchanged = await evaluate(w);
    expect(unchanged.evaluated).toBe(0);
    expect(w.evaluations.rows[0]?.evaluatedAt).toBe('2026-12-06T15:00:00.000Z');
    w.flows = [...w.flows, expense('2026-11-25', '80.00')];
    w.clock.set(Instant.parse('2026-12-21T15:00:00.000Z'));
    await evaluate(w);
    const row = w.evaluations.rows[0];
    expect(row).toMatchObject({
      actual: '4592.40',
      evaluatedAt: '2026-12-21T15:00:00.000Z',
      firstEvaluatedAt: '2026-12-06T15:00:00.000Z',
    });
    const dto = await new ForecastAccuracyQueries(w.deps).listEvaluations({
      workspaceId: WS,
      scope: 'TOTAL_EXPENSE',
      monthsAhead: 1,
    });
    expect(dto.rows[0]?.error.amount).toBe('242.40');
  });

  it('[TC-FORECAST-ACCURACY-006] un periodo fuera de los 3 últimos no se reevalúa', async () => {
    const w = worldWithRun('2026-12-06T15:00:00.000Z');
    await evaluate(w);
    expect(w.evaluations.rows[0]?.actual).toBe('4512.40');
    w.flows = [
      ...w.flows,
      expense('2026-11-25', '80.00'),
      expense('2027-01-10', '100.00'),
      expense('2027-02-10', '100.00'),
      expense('2027-03-10', '100.00'),
    ];
    w.clock.set(Instant.parse('2027-04-10T15:00:00.000Z'));
    await evaluate(w);
    expect(w.evaluations.rows.find((r) => r.period === NOV)).toMatchObject({
      actual: '4512.40',
      evaluatedAt: '2026-12-06T15:00:00.000Z',
    });
  });

  it('[TC-FORECAST-ACCURACY-009] la corrida del 2026-11-01 sin datos suficientes no aporta filas: se evalúa la del 2026-10-20 a 2 periodos', async () => {
    const w = buildWorld('2026-12-06T15:00:00.000Z');
    w.flows = novFlows();
    addRun(w, 'r-oct20', '2026-10-20T15:00:00.000Z', [
      series('r-oct20', {
        scope: 'TOTAL_EXPENSE',
        status: 'PUBLISHED',
        points: [point('2026-10', 1, '3900.00'), point(NOV, 2, '4200.00')],
      }),
    ]);
    addRun(w, 'r-nov01', '2026-11-01T09:15:00.000Z', [], 'INSUFFICIENT_DATA');
    await evaluate(w);
    const novRows = w.evaluations.rows.filter((r) => r.period === NOV);
    expect(novRows.map((r) => [r.monthsAhead, r.forecastRunId, r.prediction])).toEqual([
      [2, 'r-oct20', '4200.00'],
    ]);
  });

  it('[TC-FORECAST-ACCURACY-009] si dos corridas conservadas pronosticaron el mismo punto se evalúa la completada más tarde', async () => {
    const w = buildWorld('2026-12-06T15:00:00.000Z');
    w.flows = novFlows();
    // La corrida del 2026-09-20 es la conservada para 2026-10 y la del 2026-10-20 para 2026-11 (misma cantidad de periodos).
    addRun(w, 'r-sep20', '2026-09-20T15:00:00.000Z', [
      series('r-sep20', { scope: 'TOTAL_EXPENSE', status: 'PUBLISHED', points: [point(NOV, 2, '4100.00')] }),
    ]);
    addRun(w, 'r-oct20', '2026-10-20T15:00:00.000Z', [
      series('r-oct20', { scope: 'TOTAL_EXPENSE', status: 'PUBLISHED', points: [point(NOV, 2, '4200.00')] }),
    ]);
    await evaluate(w);
    const novRows = w.evaluations.rows.filter((r) => r.period === NOV);
    expect(novRows).toHaveLength(1);
    expect(novRows[0]).toMatchObject({ forecastRunId: 'r-oct20', prediction: '4200.00' });
  });

  it('[TC-FORECAST-ACCURACY-010] un periodo sin ninguna transacción no se evalúa hasta que recibe transacciones', async () => {
    const w = worldWithRun('2026-12-06T15:00:00.000Z');
    w.flows = [expense('2026-09-10', '4000.00'), expense('2026-10-10', '4000.00')];
    await evaluate(w);
    expect(w.evaluations.rows.filter((r) => r.period === NOV)).toEqual([]);
    w.flows = novFlows();
    w.clock.set(Instant.parse('2026-12-21T15:00:00.000Z'));
    await evaluate(w);
    expect(w.evaluations.rows.filter((r) => r.period === NOV)).toHaveLength(1);
    expect(w.evaluations.rows[0]?.firstEvaluatedAt).toBe('2026-12-21T15:00:00.000Z');
  });

  it('[TC-FORECAST-ACCURACY-004] sin FORECASTING_ENABLED no se evalúa nada', async () => {
    const w = worldWithRun('2026-12-06T15:00:00.000Z');
    const off = buildWorld('2026-12-06T15:00:00.000Z', { enabled: false });
    expect(await new EvaluateEndedPeriods(off.deps).run()).toMatchObject({ workspaces: 0, evaluated: 0 });
    expect(w.evaluations.rows).toEqual([]);
  });

  it('[TC-FORECAST-ACCURACY-004] la evaluación corre dentro de forecasting.schedule y se informa en su resumen', async () => {
    const w = worldWithRun('2026-12-06T15:00:00.000Z');
    const summary = await new ScheduleForecastRuns(w.deps).run();
    expect(summary.evaluated).toBe(1);
    expect(w.evaluations.rows).toHaveLength(1);
  });

  it('[TC-FORECAST-ACCURACY-008] las métricas se publican por tipo de serie, promediadas entre workspaces, sin identificadores ni montos', async () => {
    const w = worldWithRun('2026-12-06T15:00:00.000Z');
    w.workspaces = ['w1', 'w2'];
    addRun(
      w,
      'r2-nov01',
      '2026-11-01T09:15:00.000Z',
      [series('r2-nov01', { scope: 'TOTAL_EXPENSE', status: 'PUBLISHED', points: [point(NOV, 1)] }, 'w2')],
      'COMPLETED',
      'w2',
    );
    await evaluate(w);
    expect(w.metrics.accuracy).toHaveLength(1);
    const metric = w.metrics.accuracy[0];
    expect(Object.keys(metric ?? {}).sort()).toEqual(['coverage80', 'mase', 'scopeType']);
    expect(metric?.scopeType).toBe('total');
    expect(metric?.coverage80).toBe(100);
    expect(JSON.stringify(metric)).not.toMatch(/w1|w2|BOB|4512|4350/);
  });

  it('[TC-FORECAST-ACCURACY-004] la evaluación de un workspace no escribe filas de otro', async () => {
    const w = worldWithRun('2026-12-06T15:00:00.000Z');
    w.workspaces = ['w1', 'w2'];
    await evaluate(w);
    expect(new Set(w.evaluations.rows.map((r) => r.workspaceId))).toEqual(new Set(['w1']));
  });
});

describe('ForecastAccuracyQueries', () => {
  it('[TC-FORECAST-ACCURACY-003] cuatro periodos evaluados: MAE 192.00, cobertura 75.00 %, sesgo +63.00 y 4 periodos', async () => {
    const w = buildWorld('2027-03-10T15:00:00.000Z');
    const diffs: [string, string, boolean][] = [
      ['2026-08', '-162.40', true],
      ['2026-09', '210.00', true],
      ['2026-10', '-95.60', true],
      ['2026-11', '300.00', false],
    ];
    for (const [period, diff, inside] of diffs) {
      const actual = 4000;
      const prediction = (actual + Number(diff)).toFixed(2);
      w.evaluations.rows.push({
        workspaceId: WS,
        period,
        scope: 'TOTAL_EXPENSE',
        scopeRef: null,
        currency: 'BOB',
        monthsAhead: 1,
        forecastRunId: 'r',
        modelName: 'ets',
        modelVersion: '1',
        prediction,
        lower80: inside ? (actual - 1000).toFixed(2) : '1.00',
        upper80: inside ? (actual + 1000).toFixed(2) : '2.00',
        lower95: '0.00',
        upper95: '9000.00',
        actual: actual.toFixed(2),
        naiveValue: null,
        evaluatedAt: '2026-12-06T15:00:00.000Z',
        firstEvaluatedAt: '2026-12-06T15:00:00.000Z',
      });
    }
    const q = new ForecastAccuracyQueries(w.deps);
    const dto = await q.listEvaluations({ workspaceId: WS, scope: 'TOTAL_EXPENSE', monthsAhead: 1 });
    expect(dto.indicators).toMatchObject({
      mae: { amount: '192.00', currency: 'BOB' },
      coverage80: '75.00',
      bias: { amount: '63.00', currency: 'BOB' },
      periods: 4,
    });
    const all = await q.indicators({ workspaceId: WS });
    expect(all.series[0]?.byMonthsAhead[0]).toMatchObject({
      monthsAhead: 1,
      periods: 4,
      coverage80: '75.00',
    });
  });

  it('[TC-FORECAST-ACCURACY-007] la serie con error escalado alto tres periodos seguidos aparece degradada en el pronóstico vigente y sin notificar', async () => {
    const w = buildWorld('2027-03-10T15:00:00.000Z');
    addRun(w, 'r-latest', '2027-03-01T09:15:00.000Z', [
      series('r-latest', { scope: 'TOTAL_EXPENSE', status: 'PUBLISHED', points: [point('2027-03', 1)] }),
    ]);
    // Reales 1000 → 900 → 1100 → 1000: el ingenuo se equivoca 100, 200 y 100 (MAE 133.33); errores del modelo > 1.2 × MAE.
    const reals = ['1000.00', '900.00', '1100.00', '1000.00'];
    const errs = ['200.00', '200.00', '200.00'];
    ['2026-11', '2026-12', '2027-01', '2027-02'].forEach((period, i) => {
      const actual = reals[i] as string;
      const prediction = i === 0 ? '1000.00' : (Number(actual) + Number(errs[i - 1])).toFixed(2);
      w.evaluations.rows.push({
        workspaceId: WS,
        period,
        scope: 'TOTAL_EXPENSE',
        scopeRef: null,
        currency: 'BOB',
        monthsAhead: 1,
        forecastRunId: 'r',
        modelName: 'ets',
        modelVersion: '1',
        prediction,
        lower80: '0.00',
        upper80: '5000.00',
        lower95: '0.00',
        upper95: '9000.00',
        actual,
        naiveValue: i === 0 ? null : (reals[i - 1] as string),
        evaluatedAt: '2027-03-06T15:00:00.000Z',
        firstEvaluatedAt: '2027-03-06T15:00:00.000Z',
      });
    });
    const latest = await new ForecastQueries(w.deps).getLatest({ workspaceId: WS });
    expect(latest.series[0]?.accuracy).toMatchObject({ periods: 4, degraded: true });
    expect(w.outbox).toEqual([]);
  });

  it('[TC-REPORTING-ACCURACY-004] sin periodos evaluados indica el primer periodo y desde cuándo (2026-12 desde 2027-01-06)', async () => {
    const w = buildWorld('2026-12-03T15:00:00.000Z');
    addRun(w, 'r-dic01', '2026-12-01T09:15:00.000Z', [
      series('r-dic01', { scope: 'TOTAL_EXPENSE', status: 'PUBLISHED', points: [point('2026-12', 1)] }),
    ]);
    const dto = await new ForecastAccuracyQueries(w.deps).listEvaluations({
      workspaceId: WS,
      scope: 'TOTAL_EXPENSE',
      monthsAhead: 1,
    });
    expect(dto).toMatchObject({
      status: 'NO_EVALUATIONS',
      firstEvaluation: { period: '2026-12', from: '2027-01-06' },
      rows: [],
    });
  });

  it('[TC-REPORTING-ACCURACY-007] sin ninguna corrida completada no hay primer periodo', async () => {
    const w = buildWorld('2026-12-03T15:00:00.000Z');
    addRun(w, 'r-nov01', '2026-11-01T09:15:00.000Z', [], 'INSUFFICIENT_DATA');
    addRun(w, 'r-dic01', '2026-12-01T09:15:00.000Z', [], 'INSUFFICIENT_DATA');
    const dto = await new ForecastAccuracyQueries(w.deps).listEvaluations({
      workspaceId: WS,
      scope: 'TOTAL_EXPENSE',
      monthsAhead: 1,
    });
    expect(dto).toMatchObject({ status: 'NO_EVALUATIONS', firstEvaluation: null, rows: [] });
  });

  it('[TC-REPORTING-ACCURACY-006] con la función deshabilitada el resultado es DISABLED, sin cifras', async () => {
    const w = buildWorld('2026-12-03T15:00:00.000Z', { enabled: false });
    const dto = await new ForecastAccuracyQueries(w.deps).listEvaluations({
      workspaceId: WS,
      scope: 'TOTAL_EXPENSE',
      monthsAhead: 1,
    });
    expect(dto).toMatchObject({ status: 'DISABLED', rows: [], indicators: { mae: null, periods: 0 } });
  });

  it('[TC-FORECAST-ACCURACY-003] un alcance desconocido o monthsAhead fuera de 1–12 se rechaza con INVALID_FILTER', async () => {
    const w = buildWorld('2026-12-03T15:00:00.000Z');
    const q = new ForecastAccuracyQueries(w.deps);
    await expect(
      q.listEvaluations({ workspaceId: WS, scope: 'NOPE' as never, monthsAhead: 1 }),
    ).rejects.toMatchObject({
      code: 'INVALID_FILTER',
    });
    await expect(
      q.listEvaluations({ workspaceId: WS, scope: 'TOTAL_EXPENSE', monthsAhead: 13 }),
    ).rejects.toMatchObject({
      code: 'INVALID_FILTER',
    });
  });
});
