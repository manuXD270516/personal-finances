import { dec, type Decimal } from '@pf/shared-kernel';
import type { PeriodAggregate } from './period-series-builder.js';
import type { SeriesScope } from './readiness-gate.js';

/** Punto pronosticado tal como lo guarda la corrida (valor total: conocidos + variable). */
export interface EvaluablePoint {
  readonly prediction: string;
  readonly lower80: string;
  readonly upper80: string;
  readonly lower95: string;
  readonly upper95: string;
}

export interface Evaluation {
  /** Real menos esperado, con signo (positivo si el real superó lo esperado). */
  readonly error: string;
  readonly absError: string;
  readonly inInterval80: boolean;
  readonly inInterval95: boolean;
}

/** Cómo se arma el real de una serie del gasto o ingreso en moneda de reporte (la misma regla que su historia). */
export interface SeriesRule {
  readonly scope: SeriesScope;
  readonly scopeRef: string | null;
  /** Categorías agrupadas en «Otras categorías» (según la corrida que pronosticó). */
  readonly groupedCategoryIds: readonly string[];
  /** Categorías de gasto del grupo (para `CATEGORY_GROUP`). */
  readonly groupCategoryIds: readonly string[];
}

/**
 * `ForecastEvaluator` (openspec add-forecast-accuracy, decisión 2; FR-FORECAST-009). Puro: compara un punto publicado con
 * el real. El error es real − esperado; el intervalo incluye sus límites. Solo se evalúan series publicadas.
 */
export const ForecastEvaluator = {
  /** Solo las series `PUBLISHED` se evalúan (una con datos insuficientes o descartada no tiene puntos que comparar). */
  isEvaluable(status: string): boolean {
    return status === 'PUBLISHED';
  },

  evaluate(point: EvaluablePoint, actual: string | Decimal, scale: number): Evaluation {
    const real = dec(actual);
    const error = real.minus(dec(point.prediction));
    return {
      error: error.toFixed(scale),
      absError: error.abs().toFixed(scale),
      inInterval80: real.gte(dec(point.lower80)) && real.lte(dec(point.upper80)),
      inInterval95: real.gte(dec(point.lower95)) && real.lte(dec(point.upper95)),
    };
  },

  /**
   * Real del periodo para una serie de gasto o ingreso en moneda de reporte: el total, el ingreso, la categoría, el grupo
   * (suma de sus categorías) o «Otras categorías» (suma de las agrupadas por la corrida). `LIQUID_VARIABLE_OUTFLOW` tiene
   * su propia regla (por moneda y sin conversión) y no se resuelve aquí.
   */
  actualOf(rule: SeriesRule, period: PeriodAggregate): Decimal | null {
    const sum = (ids: readonly string[]): Decimal =>
      ids.reduce((acc, id) => acc.plus(period.expenseByCategory.get(id)?.value ?? dec('0')), dec('0'));
    switch (rule.scope) {
      case 'TOTAL_EXPENSE':
        return period.expenseTotal;
      case 'TOTAL_INCOME':
        return period.incomeTotal;
      case 'CATEGORY':
        return rule.scopeRef === null
          ? null
          : (period.expenseByCategory.get(rule.scopeRef)?.value ?? dec('0'));
      case 'CATEGORY_GROUP':
        return sum(rule.groupCategoryIds);
      case 'OTHER_CATEGORIES':
        return sum(rule.groupedCategoryIds);
      case 'LIQUID_VARIABLE_OUTFLOW':
        return null;
    }
  },
} as const;
