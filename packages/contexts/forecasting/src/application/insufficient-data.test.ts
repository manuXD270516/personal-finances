import { dec } from '@pf/shared-kernel';
import { describe, expect, it } from 'vitest';
import type { FlowRow, ForecastRequestV1, ForecastResponseV1 } from '../domain/index.js';
import { ExecuteForecastRun } from './execute-forecast-run.js';
import { ForecastQueries } from './forecast-queries.js';
import { RequestForecastRun } from './request-forecast-run.js';
import { buildWorld, type TestWorld } from './testing/in-memory.js';

const WS = 'w1';
/** Reloj del escenario: 2026-11-05 (periodo en curso 2026-11; último terminado 2026-10). */
const T0 = '2026-11-05T15:00:00.000Z';

const shift = (period: string, months: number): string => {
  const [y, m] = period.split('-').map(Number) as [number, number];
  const i = y * 12 + (m - 1) + months;
  return `${String(Math.floor(i / 12)).padStart(4, '0')}-${String((i % 12) + 1).padStart(2, '0')}`;
};
const months = (from: number, to: number): string[] =>
  Array.from({ length: to - from + 1 }, (_, i) => `2026-${String(from + i).padStart(2, '0')}`);

/** Responde cada serie con su último valor; con `corrupt`, el intervalo del 80 % queda desordenado en las series cuyo horizonte no es 4. */
const respond =
  (corrupt = false) =>
  (request: ForecastRequestV1): ForecastResponseV1 => ({
    schemaVersion: '1',
    requestId: request.requestId,
    serviceVersion: '1.0.0',
    durationMs: 7,
    results: request.series.map((s) => {
      const last = dec(s.points.at(-1)?.value ?? '0');
      const f = (v: ReturnType<typeof dec>) => v.toFixed(s.scale);
      const broken = corrupt && s.horizon !== 4;
      return {
        ref: s.ref,
        status: 'OK' as const,
        error: null,
        model: { name: 'ETS_DAMPED', version: '1', selectedBy: 'BACKTEST' },
        baseline: { method: 'MEAN_LAST_N', n: 6 },
        points: Array.from({ length: s.horizon }, (_, i) => ({
          period: shift(s.points.at(-1)?.period ?? '2026-10', i + 1),
          monthsAhead: i + 1,
          prediction: f(last),
          lower80: broken ? f(last.times('1.1')) : f(last.times('0.9')),
          upper80: f(last.times('1.2')),
          lower95: f(last.times('0.8')),
          upper95: f(last.times('1.3')),
          baselineValue: f(last),
          drivers: { historicalAverage: f(last), seasonality: null, trendAndLevel: f(dec('0')) },
        })),
        outliers: [],
      };
    }),
  });

const expenseRow = (date: string, amount: string, currency = 'BOB'): FlowRow => ({
  businessDate: date,
  nature: 'EXPENSE',
  categoryId: 'rest',
  amount: { amount, currency },
});
const incomeRow = (date: string): FlowRow => ({
  businessDate: date,
  nature: 'INCOME',
  categoryId: 'salary',
  amount: { amount: '9000.00', currency: 'BOB' },
});

const liquidBob = (month: string) => ({
  businessDate: `${month}-03`,
  accountId: 'efectivo',
  amount: { amount: '3900.00', currency: 'BOB' },
  loanComponent: false,
});

/** Cuenta líquida en BOB y gasto líquido de 3900.00 BOB al mes en `liquidMonths`; transacciones del workspace en `flowMonths`. */
const world = (flowMonths: string[], liquidMonths: string[]): TestWorld => {
  const w = buildWorld(T0);
  w.service.steps = [respond()];
  w.liquidAccounts = [{ accountId: 'efectivo', currency: 'BOB', scale: 2 }];
  w.categories = {
    groups: [{ groupId: 'g1', name: 'Vida diaria' }],
    categories: [{ categoryId: 'rest', groupId: 'g1', name: 'Restaurantes', uncategorized: false }],
  };
  w.flows = flowMonths.flatMap((m) => [expenseRow(`${m}-03`, '3900.00'), incomeRow(`${m}-05`)]);
  w.liquidFlows = liquidMonths.map(liquidBob);
  return w;
};

const requestRun = (w: TestWorld) =>
  new RequestForecastRun(w.deps).execute({ workspaceId: WS, userId: 'u-editor' });
const runner = (w: TestWorld) => new ExecuteForecastRun(w.deps);

/** R2 completada con la historia completa; después el workspace queda sin registros en 2026-09 y 2026-10 y se pide R3. */
const afterGap = async (): Promise<{ w: TestWorld; r2: string; r3: string }> => {
  const w = world(months(3, 10), months(3, 10));
  const { runId: r2 } = await requestRun(w);
  expect(await runner(w).runOnce()).toEqual({ kind: 'COMPLETED', runId: r2 });
  w.flows = w.flows.filter((f) => f.businessDate < '2026-09');
  w.clock.advance(3_600_000);
  w.service.requests.length = 0;
  const { runId: r3 } = await requestRun(w);
  return { w, r2, r3 };
};

describe('Corrida de pronóstico sin series principales con datos (fix-forecast-run-insufficient-data)', () => {
  it('[TC-FORECAST-SERVICE-041] sin registros en los dos últimos periodos la corrida termina sin datos suficientes y sin llamar al servicio', async () => {
    const { w, r2, r3 } = await afterGap();
    expect(await runner(w).runOnce()).toEqual({ kind: 'INSUFFICIENT_DATA', runId: r3 });
    expect(w.service.requests).toHaveLength(0);
    expect(w.runs.rows.get(r3)?.snapshot).toMatchObject({
      status: 'INSUFFICIENT_DATA',
      failureReason: null,
      seriesPublished: 0,
      seriesInsufficient: 2,
      seriesInvalid: 0,
    });
    expect(w.runs.rows.get(r2)?.status).toBe('COMPLETED');
    const latest = await new ForecastQueries(w.deps).getLatest({ workspaceId: WS });
    expect(latest.run?.id).toBe(r2);
  });

  it('[TC-FORECAST-SERVICE-042] con solo series líquidas con datos la corrida termina sin datos suficientes y no guarda las líquidas', async () => {
    const w = world([], months(7, 10));
    // Transacciones en una moneda sin cotización: los periodos están activos pero ninguna serie principal tiene datos.
    w.flows = months(3, 10).map((m) => expenseRow(`${m}-03`, '10.00', 'EUR'));
    const { runId } = await requestRun(w);
    expect(await runner(w).runOnce()).toEqual({ kind: 'INSUFFICIENT_DATA', runId });
    expect(w.service.requests).toHaveLength(0);
    const stored = w.series.rows.filter((s) => s.runId === runId);
    expect(stored.map((s) => s.scope).sort()).toEqual(['TOTAL_EXPENSE', 'TOTAL_INCOME']);
    expect(stored.every((s) => s.status === 'INSUFFICIENT')).toBe(true);
    expect(w.runs.rows.get(runId)?.snapshot).toMatchObject({
      failureReason: null,
      seriesPublished: 0,
      seriesInsufficient: 2,
      seriesInvalid: 0,
    });
  });

  it('[TC-FORECAST-SERVICE-043] con series principales enviadas y ninguna válida la corrida sigue fallando con INVALID_OUTPUT', async () => {
    const w = world(months(3, 10), months(3, 10));
    w.service.steps = [respond(true)];
    const { runId } = await requestRun(w);
    expect(await runner(w).runOnce()).toEqual({ kind: 'FAILED', runId });
    expect(w.service.requests).toHaveLength(1);
    expect(w.runs.rows.get(runId)?.snapshot).toMatchObject({
      status: 'FAILED',
      failureReason: 'INVALID_OUTPUT',
    });
    const liquid = w.series.rows.find((s) => s.runId === runId && s.scope === 'LIQUID_VARIABLE_OUTFLOW');
    expect(liquid?.status).toBe('PUBLISHED');
    expect(w.metrics.failures).toEqual(['invalid_output']);
  });

  it('[TC-FORECAST-SERVICE-044] el hueco de dos periodos recorta también la historia del gasto líquido', async () => {
    const recent = months(5, 10);
    const w = world(['2026-02', ...recent], ['2026-02', ...recent]);
    const { runId } = await requestRun(w);
    expect(await runner(w).runOnce()).toEqual({ kind: 'COMPLETED', runId });
    const sent = (w.service.requests[0] as ForecastRequestV1).series.find((s) => s.horizon === 4);
    expect(sent?.points.map((p) => p.period)).toEqual(recent);
    expect(sent?.points.at(-1)?.value).toBe('3900.00');
    const stored = w.series.rows.find((s) => s.runId === runId && s.scope === 'LIQUID_VARIABLE_OUTFLOW');
    expect(stored?.historyFrom).toBe('2026-05');
    expect(stored?.readinessReasons.map((r) => r.code)).toContain('GAP_TRUNCATED');
    // Sin hueco la historia del gasto líquido no cambia.
    const plain = world(months(3, 10), months(3, 10));
    const { runId: other } = await requestRun(plain);
    await runner(plain).runOnce();
    const full = (plain.service.requests[0] as ForecastRequestV1).series.find((s) => s.horizon === 4);
    expect(full?.points).toHaveLength(8);
    expect(
      plain.series.rows
        .find((s) => s.runId === other && s.scope === 'LIQUID_VARIABLE_OUTFLOW')
        ?.readinessReasons.map((r) => r.code),
    ).not.toContain('GAP_TRUNCATED');
  });

  it('[TC-FORECAST-SERVICE-045] sin registros en 2026-09 ni 2026-10 la serie líquida queda insuficiente, sin puntos y con GAP_TRUNCATED', async () => {
    const { w, r3 } = await afterGap();
    await runner(w).runOnce();
    const all = w.series.rows.filter((s) => s.runId === r3);
    const liquid = all.find((s) => s.scope === 'LIQUID_VARIABLE_OUTFLOW');
    expect(liquid).toMatchObject({ status: 'INSUFFICIENT', historyPeriods: 0, points: [], currency: 'BOB' });
    expect(liquid?.readinessReasons.map((r) => r.code)).toEqual(['TOO_FEW_PERIODS', 'GAP_TRUNCATED']);
    expect(all.filter((s) => s.scope !== 'LIQUID_VARIABLE_OUTFLOW')).toHaveLength(2);
  });

  it('[TC-FORECAST-SERVICE-046] la corrida sin datos queda SUCCEEDED, con recorrido sin eventos, sin hecho en el outbox y sin error de métrica', async () => {
    const { w, r3 } = await afterGap();
    const outboxBefore = w.outbox.length;
    const recordsBefore = w.records.length;
    await runner(w).runOnce();
    expect(w.operations.rows.get(r3)).toEqual({ status: 'SUCCEEDED', error: undefined });
    const added = w.records.slice(recordsBefore);
    expect(added.map((r) => r.entry.action)).toEqual([
      'forecasting.forecast_run.started',
      'forecasting.forecast_run.no_data',
    ]);
    expect(added.at(-1)?.steps[0]).toMatchObject({
      kind: 'TRANSITION',
      transition: 'NO_DATA',
      toState: 'INSUFFICIENT_DATA',
    });
    expect(w.outbox).toHaveLength(outboxBefore);
    expect(w.metrics.failures).toEqual([]);
    expect(w.metrics.insufficient.at(-1)).toBe(2);
    expect(w.metrics.durations.at(-1)).toBe('insufficient_data');
  });

  it('[TC-FORECAST-SERVICE-048] con una corrida vigente, el último intento sin datos no la marca desactualizada ni muestra motivo', async () => {
    const { w, r2 } = await afterGap();
    await runner(w).runOnce();
    const latest = await new ForecastQueries(w.deps).getLatest({ workspaceId: WS });
    expect(latest.status).toBe('AVAILABLE');
    expect(latest.run?.id).toBe(r2);
    expect(latest.stale).toBe(false);
    expect(latest.lastAttempt).toMatchObject({ status: 'INSUFFICIENT_DATA', failureReason: null });
  });
});
