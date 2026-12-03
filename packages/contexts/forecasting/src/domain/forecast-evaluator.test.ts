import { dec } from '@pf/shared-kernel';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ForecastEvaluator, type SeriesRule } from './forecast-evaluator.js';
import type { PeriodAggregate } from './period-series-builder.js';

const point = {
  prediction: '4350.00',
  lower80: '3980.00',
  upper80: '4790.00',
  lower95: '3700.00',
  upper95: '5000.00',
};

describe('ForecastEvaluator.evaluate', () => {
  it('[TC-FORECAST-ACCURACY-001] 4350.00 esperado y 4512.40 real: error +162.40, error absoluto 162.40 y dentro del 80 %', () => {
    const e = ForecastEvaluator.evaluate(point, '4512.40', 2);
    expect(e).toEqual({ error: '162.40', absError: '162.40', inInterval80: true, inInterval95: true });
  });

  it('[TC-FORECAST-ACCURACY-001] un real por debajo de lo esperado da error negativo y los límites son inclusivos', () => {
    expect(ForecastEvaluator.evaluate(point, '3980.00', 2)).toMatchObject({
      error: '-370.00',
      absError: '370.00',
      inInterval80: true,
      inInterval95: true,
    });
    expect(ForecastEvaluator.evaluate(point, '4790.01', 2).inInterval80).toBe(false);
    expect(ForecastEvaluator.evaluate(point, '5000.01', 2).inInterval95).toBe(false);
  });

  it('[TC-FORECAST-ACCURACY-002] solo las series publicadas se evalúan', () => {
    expect(ForecastEvaluator.isEvaluable('PUBLISHED')).toBe(true);
    expect(ForecastEvaluator.isEvaluable('INSUFFICIENT')).toBe(false);
    expect(ForecastEvaluator.isEvaluable('INVALID')).toBe(false);
  });

  it('[TC-FORECAST-ACCURACY-001] PBT: el error absoluto es el valor absoluto del error y el 80 % implica el 95 %', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        (pred, real, half) => {
          const p = {
            prediction: dec(String(pred)).div(100).toFixed(2),
            lower80: dec(String(pred))
              .div(100)
              .minus(dec(String(half)).div(100))
              .toFixed(2),
            upper80: dec(String(pred))
              .div(100)
              .plus(dec(String(half)).div(100))
              .toFixed(2),
            lower95: dec(String(pred))
              .div(100)
              .minus(dec(String(half)).div(50))
              .toFixed(2),
            upper95: dec(String(pred))
              .div(100)
              .plus(dec(String(half)).div(50))
              .toFixed(2),
          };
          const e = ForecastEvaluator.evaluate(p, dec(String(real)).div(100).toFixed(2), 2);
          expect(e.absError).toBe(dec(e.error).abs().toFixed(2));
          if (e.inInterval80) expect(e.inInterval95).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  }, 30_000);
});

const period = (over: Partial<PeriodAggregate> = {}): PeriodAggregate => ({
  label: '2026-11',
  start: '2026-11-01',
  end: '2026-11-30',
  expenseTotal: dec('4512.40'),
  incomeTotal: dec('9000.00'),
  expenseTx: 10,
  incomeTx: 1,
  expenseByCategory: new Map([
    ['c1', { value: dec('300.00'), txCount: 3 }],
    ['c2', { value: dec('200.00'), txCount: 2 }],
    ['c3', { value: dec('50.00'), txCount: 1 }],
  ]),
  unvaluedCount: 0,
  active: true,
  ...over,
});

const rule = (over: Partial<SeriesRule>): SeriesRule => ({
  scope: 'TOTAL_EXPENSE',
  scopeRef: null,
  groupedCategoryIds: [],
  groupCategoryIds: [],
  ...over,
});

describe('ForecastEvaluator.actualOf', () => {
  it('[TC-FORECAST-ACCURACY-001] el real usa la regla de la serie: total, ingreso, categoría, grupo y otras categorías', () => {
    const p = period();
    expect(ForecastEvaluator.actualOf(rule({}), p)?.toFixed(2)).toBe('4512.40');
    expect(ForecastEvaluator.actualOf(rule({ scope: 'TOTAL_INCOME' }), p)?.toFixed(2)).toBe('9000.00');
    expect(ForecastEvaluator.actualOf(rule({ scope: 'CATEGORY', scopeRef: 'c1' }), p)?.toFixed(2)).toBe(
      '300.00',
    );
    expect(ForecastEvaluator.actualOf(rule({ scope: 'CATEGORY', scopeRef: 'zz' }), p)?.toFixed(2)).toBe(
      '0.00',
    );
    expect(
      ForecastEvaluator.actualOf(
        rule({ scope: 'CATEGORY_GROUP', groupCategoryIds: ['c1', 'c2'] }),
        p,
      )?.toFixed(2),
    ).toBe('500.00');
    expect(
      ForecastEvaluator.actualOf(
        rule({ scope: 'OTHER_CATEGORIES', groupedCategoryIds: ['c2', 'c3'] }),
        p,
      )?.toFixed(2),
    ).toBe('250.00');
    expect(ForecastEvaluator.actualOf(rule({ scope: 'LIQUID_VARIABLE_OUTFLOW' }), p)).toBeNull();
  });
});
