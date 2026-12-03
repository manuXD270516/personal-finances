import { dec } from '@pf/shared-kernel';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { AccuracyAggregator, type EvaluatedPeriod } from './accuracy-aggregator.js';

/** Fila con esperado − real = `diff` sobre un real de `actual`. */
const row = (
  period: string,
  diff: string,
  inside: boolean,
  actual = '4000.00',
  naive: string | null = null,
): EvaluatedPeriod => ({
  period,
  actual,
  prediction: dec(actual).plus(dec(diff)).toFixed(2),
  inInterval80: inside,
  naiveValue: naive,
});

describe('AccuracyAggregator.aggregate', () => {
  it('[TC-FORECAST-ACCURACY-003] cuatro periodos: MAE 192.00, cobertura 75.00 %, sesgo +63.00 y 4 periodos', () => {
    const r = AccuracyAggregator.aggregate(
      [
        row('2026-08', '-162.40', true),
        row('2026-09', '210.00', true),
        row('2026-10', '-95.60', true),
        row('2026-11', '300.00', false),
      ],
      { scale: 2 },
    );
    expect(r).toMatchObject({
      mae: '192.00',
      coverage80: '75.00',
      bias: '63.00',
      periods: 4,
      degraded: false,
    });
    expect(r.mase).toBeNull();
  });

  it('[TC-FORECAST-ACCURACY-003] sin periodos evaluados no hay indicadores', () => {
    expect(AccuracyAggregator.aggregate([], { scale: 2 })).toEqual({
      mae: null,
      coverage80: null,
      bias: null,
      mase: null,
      periods: 0,
      degraded: false,
    });
  });

  it('[TC-FORECAST-ACCURACY-003] la ventana toma los últimos 12 periodos evaluados', () => {
    const rows = Array.from({ length: 14 }, (_, i) =>
      row(`${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, '10.00', true),
    );
    expect(AccuracyAggregator.aggregate(rows, { scale: 2 }).periods).toBe(12);
  });

  it('[TC-FORECAST-ACCURACY-003] el MASE divide el MAE por el del ingenuo de la ventana (4 decimales) y es nulo si el ingenuo no se equivoca', () => {
    // reales 1000 → 1100 → 1000: el ingenuo se equivoca 100 y 100 (MAE 100); el modelo, 50 y 150 (MAE 100).
    const rows = [
      row('2026-09', '50.00', true, '1100.00', '1000.00'),
      row('2026-10', '-150.00', true, '1000.00', '1100.00'),
    ];
    expect(AccuracyAggregator.aggregate(rows, { scale: 2 }).mase).toBe('1.0000');
    const flat = [
      row('2026-09', '50.00', true, '1000.00', '1000.00'),
      row('2026-10', '50.00', true, '1000.00', '1000.00'),
    ];
    expect(AccuracyAggregator.aggregate(flat, { scale: 2 }).mase).toBeNull();
  });

  it('[TC-FORECAST-ACCURACY-007] tres periodos con error escalado 1.35, 1.28 y 1.41 marcan pérdida de precisión', () => {
    // El ingenuo del periodo más antiguo se equivoca 100 (MAE del ingenuo 100): errores absolutos 135, 128 y 141.
    const rows = [
      row('2026-08', '135.00', true, '1000.00', '900.00'),
      row('2026-09', '128.00', true, '1000.00', '1100.00'),
      row('2026-10', '-141.00', true, '1000.00', '1100.00'),
    ];
    expect(AccuracyAggregator.aggregate(rows, { scale: 2 }).degraded).toBe(true);
  });

  it('[TC-FORECAST-ACCURACY-007] con un periodo por debajo de 1.2 o con menos de 3 periodos no hay pérdida de precisión', () => {
    const high = (p: string) => row(p, '135.00', true, '1000.00', '900.00');
    expect(AccuracyAggregator.aggregate([high('2026-08'), high('2026-09')], { scale: 2 }).degraded).toBe(
      false,
    );
    const rows = [high('2026-08'), row('2026-09', '10.00', true, '1000.00', '900.00'), high('2026-10')];
    expect(AccuracyAggregator.aggregate(rows, { scale: 2 }).degraded).toBe(false);
  });

  it('[TC-FORECAST-ACCURACY-007] el indicador desaparece cuando deja de cumplirse', () => {
    const high = (p: string) => row(p, '135.00', true, '1000.00', '900.00');
    const base = [high('2026-08'), high('2026-09'), high('2026-10')];
    expect(AccuracyAggregator.aggregate(base, { scale: 2 }).degraded).toBe(true);
    const better = [...base, row('2026-11', '5.00', true, '1000.00', '900.00')];
    expect(AccuracyAggregator.aggregate(better, { scale: 2 }).degraded).toBe(false);
  });

  it('[TC-FORECAST-ACCURACY-003] PBT: la cobertura está en [0, 100], el MAE es no negativo y los errores simétricos dan sesgo 0', () => {
    const diffs = fc.array(fc.integer({ min: -100_000, max: 100_000 }), { minLength: 1, maxLength: 30 });
    fc.assert(
      fc.property(diffs, fc.array(fc.boolean(), { minLength: 30, maxLength: 30 }), (list, flags) => {
        const rows = list.map((d, i) =>
          row(
            `2024-${String(i + 1).padStart(2, '0')}`,
            dec(String(d)).div(100).toFixed(2),
            flags[i] ?? true,
            '5000.00',
          ),
        );
        const r = AccuracyAggregator.aggregate(rows, { scale: 2, window: 100 });
        expect(dec(r.coverage80 as string).gte(0)).toBe(true);
        expect(dec(r.coverage80 as string).lte(100)).toBe(true);
        expect(dec(r.mae as string).gte(0)).toBe(true);
        const symmetric = [...list, ...list.map((d) => -d)].map((d, i) =>
          row(`2020-${String(i + 1).padStart(3, '0')}`, dec(String(d)).div(100).toFixed(2), true, '5000.00'),
        );
        const s = AccuracyAggregator.aggregate(symmetric, { scale: 2, window: 200 });
        expect(dec(s.bias as string).isZero()).toBe(true);
      }),
      { numRuns: 100 },
    );
  }, 30_000);
});
