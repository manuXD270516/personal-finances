import type { ForecastAccuracyQuery, ForecastEvaluationsDto } from '@pf/forecasting/contracts';
import { FixedClock, Instant } from '@pf/shared-kernel';
import { describe, expect, it } from 'vitest';
import { ForecastVsActualQueries } from './forecast-vs-actual.queries.js';

const WS = '01928c4e-0000-7000-8000-000000000001';
const bob = (amount: string) => ({ amount, currency: 'BOB' });

const evaluations = (over: Partial<ForecastEvaluationsDto> = {}): ForecastEvaluationsDto => ({
  status: 'AVAILABLE',
  firstEvaluation: null,
  scope: 'TOTAL_EXPENSE',
  scopeRef: null,
  currency: 'BOB',
  monthsAhead: 1,
  rows: [
    {
      period: '2026-11',
      actual: bob('4512.40'),
      prediction: bob('4350.00'),
      interval80: { lower: bob('3980.00'), upper: bob('4790.00') },
      error: bob('162.40'),
      absError: bob('162.40'),
      inInterval80: true,
      inInterval95: true,
      model: { name: 'ETS', version: '1' },
      forecastRunId: '01928c4e-0000-7000-8000-0000000000f1',
      evaluatedAt: '2026-12-06T10:00:00.000Z',
    },
  ],
  indicators: {
    mae: bob('162.40'),
    coverage80: '100.00',
    bias: bob('-162.40'),
    mase: '0.8100',
    periods: 1,
    degraded: false,
  },
  ...over,
});

function build(result: ForecastEvaluationsDto) {
  const calls: unknown[] = [];
  const audited: { reportId: string; filters: string; rowCount: number }[] = [];
  const accuracy: ForecastAccuracyQuery = {
    listEvaluations: async (input) => {
      calls.push(input);
      return result;
    },
    indicators: async () => ({ series: [] }),
  };
  const queries = new ForecastVsActualQueries({
    uow: { run: (_ctx, fn) => fn(), join: (_ws, fn) => fn() },
    accuracy: () => accuracy,
    audit: {
      exported: async (e) => {
        audited.push({ reportId: e.reportId, filters: e.filters, rowCount: e.rowCount });
      },
    },
    clock: new FixedClock(Instant.parse('2026-12-07T12:00:00Z')),
  });
  return { queries, calls, audited };
}

describe('ForecastVsActualQueries (reporte 16)', () => {
  it('[TC-REPORTING-ACCURACY-001] muestra real, esperado, intervalo y error por periodo', async () => {
    const { queries, calls } = build(evaluations());
    const report = await queries.get({ userId: null, workspaceId: WS });
    expect(calls[0]).toMatchObject({ scope: 'TOTAL_EXPENSE', monthsAhead: 1, workspaceId: WS });
    expect(report.status).toBe('AVAILABLE');
    expect(report.rows[0]).toMatchObject({
      period: '2026-11',
      actual: bob('4512.40'),
      prediction: bob('4350.00'),
      error: bob('162.40'),
      inInterval80: true,
    });
    expect(report.rows[0]?.interval80).toEqual({ lower: bob('3980.00'), upper: bob('4790.00') });
    expect(report.meta.generatedAt).toBe('2026-12-07T12:00:00.000Z');
  });

  it('[TC-REPORTING-ACCURACY-002] exporta CSV con BOM, una fila por periodo, límites del 80 % y punto decimal, y lo audita', async () => {
    const { queries, audited } = build(evaluations());
    const file = await queries.exportCsv({ userId: null, workspaceId: WS });
    const text = file.body.toString('utf8');
    expect(text.startsWith('﻿')).toBe(true);
    const lines = text.slice(1).trim().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('period');
    expect(lines[1]).toContain('4512.40');
    expect(lines[1]).toContain('4350.00');
    expect(lines[1]).toContain('3980.00');
    expect(lines[1]).toContain('4790.00');
    expect(lines[1]).toContain('162.40');
    expect(file.contentType).toBe('text/csv; charset=utf-8');
    expect(file.fileName).toMatch(/^forecast-vs-actual-total-expense-1m\.csv$/u);
    expect(audited).toHaveLength(1);
    expect(audited[0]).toMatchObject({ reportId: 'FORECAST_VS_ACTUAL', rowCount: 1 });
    expect(audited[0]?.filters).not.toContain('4512.40');
  });

  it('[TC-REPORTING-ACCURACY-004] sin periodos evaluados indica el primero y desde cuándo, sin cifras', async () => {
    const { queries } = build(
      evaluations({
        status: 'NO_EVALUATIONS',
        firstEvaluation: { period: '2026-12', from: '2027-01-06' },
        rows: [],
        indicators: { mae: null, coverage80: null, bias: null, mase: null, periods: 0, degraded: false },
      }),
    );
    const report = await queries.get({ userId: null, workspaceId: WS });
    expect(report.status).toBe('NO_EVALUATIONS');
    expect(report.firstEvaluation).toEqual({ period: '2026-12', from: '2027-01-06' });
    expect(report.rows).toEqual([]);
  });

  it('[TC-REPORTING-ACCURACY-007] sin ninguna corrida completada no informa primer periodo', async () => {
    const { queries } = build(
      evaluations({
        status: 'NO_EVALUATIONS',
        firstEvaluation: null,
        rows: [],
        indicators: { mae: null, coverage80: null, bias: null, mase: null, periods: 0, degraded: false },
      }),
    );
    const report = await queries.get({ userId: null, workspaceId: WS });
    expect(report.status).toBe('NO_EVALUATIONS');
    expect(report.firstEvaluation).toBeNull();
    expect(report.rows).toEqual([]);
  });

  it('[TC-REPORTING-ACCURACY-006] con la función deshabilitada responde DISABLED sin cifras', async () => {
    const { queries } = build(
      evaluations({
        status: 'DISABLED',
        rows: [],
        indicators: { mae: null, coverage80: null, bias: null, mase: null, periods: 0, degraded: false },
      }),
    );
    const report = await queries.get({ userId: null, workspaceId: WS });
    expect(report.status).toBe('DISABLED');
    expect(report.rows).toEqual([]);
    expect(report.indicators.mae).toBeNull();
  });

  it('[TC-REPORTING-ACCURACY-006] sin el módulo de pronóstico compuesto responde DISABLED', async () => {
    const queries = new ForecastVsActualQueries({
      uow: { run: (_ctx, fn) => fn(), join: (_ws, fn) => fn() },
      accuracy: () => undefined,
      clock: new FixedClock(Instant.parse('2026-12-07T12:00:00Z')),
    });
    const report = await queries.get({
      userId: null,
      workspaceId: WS,
      scope: 'TOTAL_INCOME',
      monthsAhead: 3,
    });
    expect(report).toMatchObject({ status: 'DISABLED', scope: 'TOTAL_INCOME', monthsAhead: 3, rows: [] });
  });

  it('pasa scope, scopeRef, monthsAhead, currency y rango a la consulta', async () => {
    const { queries, calls } = build(evaluations());
    await queries.get({
      userId: null,
      workspaceId: WS,
      scope: 'CATEGORY',
      scopeRef: '01928c4e-0000-7000-8000-0000000000c1',
      monthsAhead: 2,
      from: '2026-06',
      to: '2026-11',
      currency: 'USD',
    });
    expect(calls[0]).toMatchObject({
      scope: 'CATEGORY',
      scopeRef: '01928c4e-0000-7000-8000-0000000000c1',
      monthsAhead: 2,
      from: '2026-06',
      to: '2026-11',
      currency: 'USD',
    });
  });
});
